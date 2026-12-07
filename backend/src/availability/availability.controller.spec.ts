import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { Reservation } from '../reservations/reservation.entity';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { AvailabilityController } from './availability.controller';
import { AvailabilityService } from './availability.service';

describe('AvailabilityController', () => {
  let controller: AvailabilityController;
  let roomTypesService: RoomTypesService;
  let roomsService: RoomsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AvailabilityController],
      providers: [
        RoomTypesService,
        RoomsService,
        AvailabilityService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
        fakeRepositoryProvider(Reservation),
      ],
    }).compile();

    controller = module.get(AvailabilityController);
    roomTypesService = module.get(RoomTypesService);
    roomsService = module.get(RoomsService);
  });

  it('expone habitaciones libres como ruta pública y calendario mensual solo para recepción/admin', async () => {
    const findRoomsHandler = Object.getOwnPropertyDescriptor(
      AvailabilityController.prototype,
      'findAvailableRooms',
    )?.value as object;
    const isRoomsPublic = Reflect.getMetadata(IS_PUBLIC_KEY, findRoomsHandler) as
      | boolean
      | undefined;
    expect(isRoomsPublic).toBe(true);

    const calendarHandler = Object.getOwnPropertyDescriptor(
      AvailabilityController.prototype,
      'getMonthlyCalendar',
    )?.value as object;
    const calendarRoles = Reflect.getMetadata(ROLES_KEY, calendarHandler) as Role[] | undefined;
    expect(calendarRoles).toEqual([Role.RECEPTIONIST, Role.ADMIN]);

    const type = await roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 180000 });
    await roomsService.create({ number: '201', floor: 2, typeId: type.id });

    const available = await controller.findAvailableRooms({
      checkIn: '2099-07-01',
      checkOut: '2099-07-04',
    });
    expect(available.totalAvailable).toBe(1);
    expect(available.rooms[0].estimatedBaseTotal).toBe(540000);

    const calendar = await controller.getMonthlyCalendar({ year: 2026, month: 12 });
    expect(calendar.days).toHaveLength(31);
    expect(calendar.rooms).toHaveLength(1);
  });
});
