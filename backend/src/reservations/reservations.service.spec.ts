import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth.types';
import { Role } from '../auth/role.enum';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { ReservationStatus } from './reservation-status.enum';
import { Reservation } from './reservation.entity';
import { ReservationsService } from './reservations.service';

describe('ReservationsService', () => {
  let service: ReservationsService;
  let roomTypesService: RoomTypesService;
  let roomsService: RoomsService;

  const guest1: AuthUser = { id: 'guest-1', email: 'ana@hotel.com', role: Role.GUEST };
  const guest2: AuthUser = { id: 'guest-2', email: 'luis@hotel.com', role: Role.GUEST };
  const receptionist: AuthUser = {
    id: 'recep-1',
    email: 'recep@hotel.com',
    role: Role.RECEPTIONIST,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomTypesService,
        RoomsService,
        ReservationsService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
        fakeRepositoryProvider(Reservation),
      ],
    }).compile();

    service = module.get(ReservationsService);
    roomTypesService = module.get(RoomTypesService);
    roomsService = module.get(RoomsService);
  });

  async function seedRooms() {
    const doubleType = await roomTypesService.create({
      name: 'Doble',
      capacity: 2,
      basePrice: 200000,
    });
    const room201 = await roomsService.create({ number: '201', floor: 2, typeId: doubleType.id });
    const room202 = await roomsService.create({
      number: '202',
      floor: 2,
      typeId: doubleType.id,
      status: RoomStatus.MAINTENANCE,
    });
    return { doubleType, room201, room202 };
  }

  it('cotiza noches con recargo de temporada alta (+25 %)', async () => {
    const { room201 } = await seedRooms();

    // 2099-12-14 (baja) + 2099-12-15 (alta) + 2099-12-16 (alta) = 3 noches, 2 altas
    const quote = await service.quote({
      roomId: room201.id,
      checkIn: '2099-12-14',
      checkOut: '2099-12-17',
    });

    expect(quote.nights).toBe(3);
    expect(quote.highSeasonNights).toBe(2);
    expect(quote.baseAmount).toBe(600000);
    expect(quote.surchargeAmount).toBe(100000); // 2 * 200000 * 0.25
    expect(quote.totalAmount).toBe(700000);

    // Temporada alta de mitad de año (jun 20 - jun 22 = 2 noches altas)
    const midYear = await service.quote({
      roomId: room201.id,
      checkIn: '2099-06-20',
      checkOut: '2099-06-22',
    });
    expect(midYear.highSeasonNights).toBe(2);
    expect(midYear.totalAmount).toBe(500000);
  });

  it('crea reserva con código único, valida fechas, capacidad, mantenimiento y solapamiento', async () => {
    const { room201, room202 } = await seedRooms();

    const created = await service.create(
      {
        roomId: room201.id,
        checkIn: '2099-03-10',
        checkOut: '2099-03-12',
        guests: 2,
        guestName: 'Ana María',
      },
      guest1,
    );

    expect(created.code).toMatch(/^BAH-[A-F0-9]{6}$/);
    expect(created.status).toBe(ReservationStatus.PENDING);
    expect(created.totalAmount).toBe(400000);

    // Recepción crea directamente como CONFIRMADA y permite check-out == check-in
    const backToBack = await service.create(
      {
        roomId: room201.id,
        checkIn: '2099-03-12',
        checkOut: '2099-03-14',
        guests: 1,
      },
      receptionist,
    );
    expect(backToBack.status).toBe(ReservationStatus.CONFIRMED);
    expect(backToBack.code).not.toBe(created.code);

    // Solapamiento -> ConflictException
    await expect(
      service.create(
        { roomId: room201.id, checkIn: '2099-03-11', checkOut: '2099-03-13', guests: 1 },
        guest2,
      ),
    ).rejects.toThrow(ConflictException);

    // Habitación en mantenimiento -> BadRequestException
    await expect(
      service.create(
        { roomId: room202.id, checkIn: '2099-03-10', checkOut: '2099-03-12', guests: 1 },
        guest1,
      ),
    ).rejects.toThrow(BadRequestException);

    // Excede capacidad -> BadRequestException
    await expect(
      service.create(
        { roomId: room201.id, checkIn: '2099-04-01', checkOut: '2099-04-03', guests: 4 },
        guest1,
      ),
    ).rejects.toThrow(BadRequestException);

    // Fecha pasada o inválida -> BadRequestException
    await expect(
      service.create(
        { roomId: room201.id, checkIn: '2020-01-10', checkOut: '2020-01-12', guests: 1 },
        guest1,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create(
        { roomId: room201.id, checkIn: '2099-02-30', checkOut: '2099-03-02', guests: 1 },
        guest1,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('restringe consultas de huéspedes a sus propias reservas y permite filtros a recepción', async () => {
    const { room201 } = await seedRooms();

    const r1 = await service.create(
      { roomId: room201.id, checkIn: '2099-08-01', checkOut: '2099-08-03', guests: 1 },
      guest1,
    );
    const r2 = await service.create(
      { roomId: room201.id, checkIn: '2099-08-05', checkOut: '2099-08-07', guests: 1 },
      guest2,
    );

    expect((await service.findAll({}, guest1)).map((r) => r.id)).toEqual([r1.id]);
    expect(await service.findAll({}, receptionist)).toHaveLength(2);
    expect(await service.findAll({ code: r2.code }, receptionist)).toHaveLength(1);
    expect(await service.findAll({ status: ReservationStatus.PENDING }, receptionist)).toHaveLength(
      2,
    );

    await expect(service.findOne(r2.id, guest1)).rejects.toThrow(ForbiddenException);
    await expect(service.findOne('no-existe', receptionist)).rejects.toThrow(NotFoundException);
  });

  it('gestiona transiciones de estado y cancelación sin cargo hasta 48 h antes', async () => {
    const { room201 } = await seedRooms();

    const res1 = await service.create(
      { roomId: room201.id, checkIn: '2099-09-10', checkOut: '2099-09-12', guests: 2 },
      guest1,
    );

    // Transiciones válidas: PENDIENTE -> CONFIRMADA -> EN_CURSO -> FINALIZADA
    const confirmed = await service.updateStatus(
      res1.id,
      ReservationStatus.CONFIRMED,
      receptionist,
    );
    expect(confirmed.status).toBe(ReservationStatus.CONFIRMED);

    // Inválida: CONFIRMADA -> FINALIZADA sin pasar por EN_CURSO
    await expect(
      service.updateStatus(res1.id, ReservationStatus.COMPLETED, receptionist),
    ).rejects.toThrow(BadRequestException);

    // Cancelación con >= 48h de anticipación -> sin cargo
    const earlyCancel = await service.cancel(
      res1.id,
      guest1,
      new Date('2099-09-07T00:00:00Z'),
    );
    expect(earlyCancel.freeCancellation).toBe(true);
    expect(earlyCancel.cancellationFee).toBe(0);
    expect(earlyCancel.reservation.status).toBe(ReservationStatus.CANCELLED);

    // Cancelar ya cancelada -> BadRequestException
    await expect(service.cancel(res1.id, guest1)).rejects.toThrow(BadRequestException);

    // Cancelación con < 48h de anticipación -> cargo del 30%
    const res2 = await service.create(
      { roomId: room201.id, checkIn: '2099-09-20', checkOut: '2099-09-22', guests: 1 },
      guest1,
    );
    const lateCancel = await service.cancel(
      res2.id,
      guest1,
      new Date('2099-09-19T12:00:00Z'), // 12h antes
    );
    expect(lateCancel.freeCancellation).toBe(false);
    expect(lateCancel.cancellationFee).toBe(120000); // 30% de 400000

    // Otro huésped no puede cancelar
    const res3 = await service.create(
      { roomId: room201.id, checkIn: '2099-10-01', checkOut: '2099-10-03', guests: 1 },
      guest1,
    );
    await expect(service.cancel(res3.id, guest2)).rejects.toThrow(ForbiddenException);

    // updateStatus con CANCELADA aplica la misma lógica de cancelación
    const viaStatus = await service.updateStatus(
      res3.id,
      ReservationStatus.CANCELLED,
      receptionist,
    );
    expect(viaStatus.status).toBe(ReservationStatus.CANCELLED);
  });
});

