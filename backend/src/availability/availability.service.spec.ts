import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { FakeRepository, fakeRepositoryProvider } from '../testing/fake.repository';
import { AvailabilityService } from './availability.service';
import { hotelToday } from '../common/hotel-date';

describe('AvailabilityService', () => {
  let service: AvailabilityService;
  let roomTypesService: RoomTypesService;
  let roomsService: RoomsService;
  let reservationsRepo: FakeRepository<Reservation>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomTypesService,
        RoomsService,
        AvailabilityService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
        fakeRepositoryProvider(Reservation),
      ],
    }).compile();

    service = module.get(AvailabilityService);
    roomTypesService = module.get(RoomTypesService);
    roomsService = module.get(RoomsService);
    reservationsRepo = module.get(getRepositoryToken(Reservation));
  });

  async function seedSampleRooms() {
    const single = await roomTypesService.create({
      name: 'Sencilla',
      description: 'Individual',
      capacity: 1,
      basePrice: 120000,
      amenities: ['WiFi'],
      images: ['/img/1.jpg'],
    });
    const suite = await roomTypesService.create({
      name: 'Suite',
      capacity: 4,
      basePrice: 350000,
      amenities: ['WiFi', 'Jacuzzi'],
    });

    const room101 = await roomsService.create({ number: '101', floor: 1, typeId: single.id });
    const room201 = await roomsService.create({ number: '201', floor: 2, typeId: suite.id });
    const room202 = await roomsService.create({
      number: '202',
      floor: 2,
      typeId: suite.id,
      status: RoomStatus.MAINTENANCE,
    });
    const room102 = await roomsService.create({
      number: '102',
      floor: 1,
      typeId: single.id,
      status: RoomStatus.OCCUPIED,
    });

    return { single, suite, room101, room102, room201, room202 };
  }

  it('consulta habitaciones libres por rango de fechas, calcula noches y filtra por huéspedes y tipo', async () => {
    const { suite, room101, room201 } = await seedSampleRooms();

    const allFuture = await service.findAvailableRooms({
      checkIn: '2099-05-10',
      checkOut: '2099-05-13',
    });

    // Excluye room202 (EN_MANTENIMIENTO); en fechas futuras room102 sin reserva queda libre
    expect(allFuture.nights).toBe(3);
    expect(allFuture.totalAvailable).toBe(3);
    expect(allFuture.rooms.map((r) => r.number)).toEqual(['101', '102', '201']);

    const suiteFiltered = await service.findAvailableRooms({
      checkIn: '2099-05-10',
      checkOut: '2099-05-13',
      guests: 2,
      typeId: suite.id,
    });
    expect(suiteFiltered.totalAvailable).toBe(1);
    expect(suiteFiltered.rooms[0]).toMatchObject({
      id: room201.id,
      number: '201',
      nights: 3,
      estimatedBaseTotal: 1050000,
      amenities: ['WiFi', 'Jacuzzi'],
    });

    // Hoy o pasado excluye habitaciones en estado OCUPADA
    const today = hotelToday();
    const tomorrow = hotelToday(new Date(Date.now() + 86_400_000));
    const todayResult = await service.findAvailableRooms({
      checkIn: today,
      checkOut: tomorrow,
    });
    expect(todayResult.rooms.map((r) => r.id)).toContain(room101.id);
    expect(todayResult.rooms.some((r) => r.number === '102')).toBe(false);
  });

  it('excluye habitaciones con reservas activas solapadas y permite check-out igual a check-in o canceladas', async () => {
    const { room101, room201 } = await seedSampleRooms();

    await reservationsRepo.save(
      reservationsRepo.create({
        code: 'RES-001',
        roomId: room101.id,
        checkIn: '2099-06-10',
        checkOut: '2099-06-15',
        guests: 1,
        status: ReservationStatus.CONFIRMED,
        totalAmount: 600000,
      }),
    );

    await reservationsRepo.save(
      reservationsRepo.create({
        code: 'RES-002',
        roomId: room201.id,
        checkIn: '2099-06-10',
        checkOut: '2099-06-15',
        guests: 2,
        status: ReservationStatus.CANCELLED,
        totalAmount: 0,
      }),
    );

    // Rango solapado con RES-001 -> room101 no disponible, room201 sí (porque RES-002 fue CANCELADA)
    const overlapping = await service.findAvailableRooms({
      checkIn: '2099-06-12',
      checkOut: '2099-06-14',
    });
    expect(overlapping.rooms.map((r) => r.id)).not.toContain(room101.id);
    expect(overlapping.rooms.map((r) => r.id)).toContain(room201.id);

    // Mismo día de check-out de RES-001 (2099-06-15) -> room101 ya está libre
    const backToBack = await service.findAvailableRooms({
      checkIn: '2099-06-15',
      checkOut: '2099-06-17',
    });
    expect(backToBack.rooms.map((r) => r.id)).toContain(room101.id);
  });

  it('rechaza fechas inválidas o rangos donde checkOut no es posterior a checkIn', async () => {
    await expect(
      service.findAvailableRooms({ checkIn: '2026-12-15', checkOut: '2026-12-15' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.findAvailableRooms({ checkIn: '2026-12-15', checkOut: '2026-12-10' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.findAvailableRooms({ checkIn: 'fecha-mala', checkOut: '2026-12-10' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.findAvailableRooms({ checkIn: '2026-02-30', checkOut: '2026-03-02' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('genera el calendario mensual de ocupación para recepción con métricas y filtros', async () => {
    const { single, room101, room201 } = await seedSampleRooms();

    await reservationsRepo.save(
      reservationsRepo.create({
        code: 'RES-101',
        roomId: room101.id,
        guestName: 'Carlos Pérez',
        checkIn: '2026-12-02',
        checkOut: '2026-12-05',
        guests: 1,
        status: ReservationStatus.CHECKED_IN,
        totalAmount: 360000,
      }),
    );

    await reservationsRepo.save(
      reservationsRepo.create({
        code: 'RES-201',
        roomId: room201.id,
        guestName: 'Laura Gómez',
        checkIn: '2026-12-30',
        checkOut: '2027-01-03',
        guests: 3,
        status: ReservationStatus.PENDING,
        totalAmount: 1400000,
      }),
    );

    // Reserva cancelada no debe aparecer como ocupada en el calendario
    await reservationsRepo.save(
      reservationsRepo.create({
        code: 'RES-CANC',
        roomId: room201.id,
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
        guests: 2,
        status: ReservationStatus.CANCELLED,
        totalAmount: 0,
      }),
    );

    const calendar = await service.getMonthlyCalendar({ year: 2026, month: 12 });

    expect(calendar.days).toHaveLength(31);
    expect(calendar.summary.totalRooms).toBe(4);
    expect(calendar.summary.daysInMonth).toBe(31);
    expect(calendar.summary.totalRoomNights).toBe(124);
    // 3 noches de RES-101 (dic 2,3,4) + 2 noches en dic de RES-201 (dic 30,31) = 5
    expect(calendar.summary.occupiedRoomNights).toBe(5);
    // room202 en mantenimiento los 31 días = 31
    expect(calendar.summary.maintenanceRoomNights).toBe(31);
    expect(calendar.summary.availableRoomNights).toBe(88);
    expect(calendar.summary.occupancyRate).toBe(4.03);

    const row101 = calendar.rooms.find((r) => r.number === '101');
    expect(row101?.cells[0].state).toBe('LIBRE');
    expect(row101?.cells[1]).toMatchObject({
      date: '2026-12-02',
      state: ReservationStatus.CHECKED_IN,
      reservationCode: 'RES-101',
      guestName: 'Carlos Pérez',
    });
    expect(row101?.cells[4].state).toBe('LIBRE'); // check-out dic 5

    const row202 = calendar.rooms.find((r) => r.number === '202');
    expect(row202?.cells[0].state).toBe('MANTENIMIENTO');

    // Filtro por piso y tipo + cambio de año (diciembre -> enero siguiente)
    const filtered = await service.getMonthlyCalendar({
      year: 2026,
      month: 12,
      typeId: single.id,
      floor: 1,
    });
    expect(filtered.rooms).toHaveLength(2);

    // Febrero bisiesto vs no bisiesto y calendario sin habitaciones
    const leapFeb = await service.getMonthlyCalendar({ year: 2024, month: 2, floor: 99 });
    expect(leapFeb.days).toHaveLength(29);
    expect(leapFeb.summary.occupancyRate).toBe(0);
  });
});
