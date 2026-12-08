import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth.types';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { ReservationStatus } from './reservation-status.enum';
import { Reservation } from './reservation.entity';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';

describe('ReservationsController', () => {
  let controller: ReservationsController;
  let roomTypesService: RoomTypesService;
  let roomsService: RoomsService;

  const guest: AuthUser = { id: 'guest-1', email: 'ana@hotel.com', role: Role.GUEST };
  const receptionist: AuthUser = {
    id: 'recep-1',
    email: 'recep@hotel.com',
    role: Role.RECEPTIONIST,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReservationsController],
      providers: [
        RoomTypesService,
        RoomsService,
        ReservationsService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
        fakeRepositoryProvider(Reservation),
      ],
    }).compile();

    controller = module.get(ReservationsController);
    roomTypesService = module.get(RoomTypesService);
    roomsService = module.get(RoomsService);
  });

  it('expone cotización pública y protege actualización de estado para recepción/admin', async () => {
    const quoteHandler = Object.getOwnPropertyDescriptor(
      ReservationsController.prototype,
      'quote',
    )?.value as object;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, quoteHandler)).toBe(true);

    const statusHandler = Object.getOwnPropertyDescriptor(
      ReservationsController.prototype,
      'updateStatus',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, statusHandler)).toEqual([
      Role.RECEPTIONIST,
      Role.ADMIN,
    ]);

    const type = await roomTypesService.create({ name: 'Suite', capacity: 4, basePrice: 350000 });
    const room = await roomsService.create({ number: '301', floor: 3, typeId: type.id });

    const quote = await controller.quote({
      roomId: room.id,
      checkIn: '2099-05-01',
      checkOut: '2099-05-03',
    });
    expect(quote.totalAmount).toBe(700000);

    const created = await controller.create(
      { roomId: room.id, checkIn: '2099-05-01', checkOut: '2099-05-03', guests: 2 },
      guest,
    );
    expect(await controller.findAll({}, guest)).toHaveLength(1);
    expect((await controller.findOne(created.id, guest)).id).toBe(created.id);

    const updated = await controller.updateStatus(
      created.id,
      { status: ReservationStatus.CONFIRMED },
      receptionist,
    );
    expect(updated.status).toBe(ReservationStatus.CONFIRMED);

    const cancelled = await controller.cancel(created.id, guest);
    expect(cancelled.reservation.status).toBe(ReservationStatus.CANCELLED);
  });
});

