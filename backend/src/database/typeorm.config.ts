import type { DataSourceOptions } from 'typeorm';
import { Room } from '../inventory/rooms/room.entity';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { InitSchema1766000000000 } from './migrations/1766000000000-InitSchema';
import { SeedInitialInventory1766000000001 } from './migrations/1766000000001-SeedInitialInventory';
import { AddReservationsTable1766000000002 } from './migrations/1766000000002-AddReservationsTable';
import { AddReservationPricingAndCancellation1766000000003 } from './migrations/1766000000003-AddReservationPricingAndCancellation';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import { RoomSupply } from '../supplies/room-supply.entity';
import { SupplyItem } from '../supplies/supply-item.entity';
import { AddSuppliesAndCharges1766000000004 } from './migrations/1766000000004-AddSuppliesAndCharges';
import { SeedInitialSupplies1766000000005 } from './migrations/1766000000005-SeedInitialSupplies';
import { RoomChange } from '../reception/room-change.entity';
import { AddRoomChanges1766000000010 } from './migrations/1766000000010-AddRoomChanges';

export function buildTypeOrmOptions(env: {
  DATABASE_URL: string;
  DATABASE_SSL?: string;
}): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    ssl: env.DATABASE_SSL === 'true',
    extra: {
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 20_000,
      keepAlive: true,
    },
    entities: [RoomType, Room, User, Reservation, SupplyItem, RoomSupply, ReservationCharge, RoomChange],
    migrations: [
      InitSchema1766000000000,
      SeedInitialInventory1766000000001,
      AddReservationsTable1766000000002,
      AddReservationPricingAndCancellation1766000000003,
      AddSuppliesAndCharges1766000000004,
      SeedInitialSupplies1766000000005,
      AddRoomChanges1766000000010,
    ],
    // El esquema solo cambia mediante migraciones, nunca con synchronize.
    synchronize: false,
    migrationsRun: true,
  };
}
