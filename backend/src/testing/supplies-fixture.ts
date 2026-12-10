import { Test } from '@nestjs/testing';
import { Role } from '../auth/role.enum';
import type { AuthUser } from '../auth/auth.types';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { ChargesService } from '../supplies/charges.service';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import { RoomSuppliesService } from '../supplies/room-supplies.service';
import { RoomSupply } from '../supplies/room-supply.entity';
import { SupplyCategory } from '../supplies/supply-category.enum';
import { SupplyItem } from '../supplies/supply-item.entity';
import { SupplyItemsService } from '../supplies/supply-items.service';
import { createFakeDatabase } from './fake-database';

export const actor: AuthUser = { id: 'user-1', email: 'recepcion@hotel.com', role: Role.RECEPTIONIST };

/** Módulo de pruebas con toda la dotación sobre una base en memoria, con datos básicos creados. */
export async function buildSuppliesFixture(extraProviders: unknown[] = [], controllers: unknown[] = []) {
  const db = createFakeDatabase([
    RoomType,
    Room,
    SupplyItem,
    RoomSupply,
    ReservationCharge,
    Reservation,
  ]);
  const module = await Test.createTestingModule({
    controllers: controllers as never[],
    providers: [
      RoomTypesService,
      RoomsService,
      SupplyItemsService,
      RoomSuppliesService,
      ChargesService,
      ...db.providers,
      ...(extraProviders as never[]),
    ],
  }).compile();

  const types = module.get(RoomTypesService);
  const rooms = module.get(RoomsService);
  const items = module.get(SupplyItemsService);

  const type = await types.create({ name: 'Sencilla', capacity: 2, basePrice: 100000 });
  const room = await rooms.create({ number: '101', floor: 1, typeId: type.id });
  const towel = await items.create({ name: 'Toalla de baño', category: SupplyCategory.TOWELS });
  const water = await items.create({
    name: 'Agua 500 ml',
    category: SupplyCategory.MINIBAR,
    unitPrice: 3000,
  });

  /** Registra una estadía EN_CURSO en la habitación (necesaria para cargar el minibar). */
  async function startStay(roomId = room.id): Promise<Reservation> {
    const repo = db.repo(Reservation);
    return repo.save(
      repo.create({ code: 'BAH-1', roomId, status: ReservationStatus.CHECKED_IN }),
    );
  }

  return { module, db, types, rooms, items, type, room, towel, water, startStay };
}
