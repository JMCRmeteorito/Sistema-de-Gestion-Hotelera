import type { DataSourceOptions } from 'typeorm';
import { Room } from '../inventory/rooms/room.entity';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { InitSchema1766000000000 } from './migrations/1766000000000-InitSchema';
import { SeedInitialInventory1766000000001 } from './migrations/1766000000001-SeedInitialInventory';
import { AddReservationsTable1766000000002 } from './migrations/1766000000002-AddReservationsTable';
import { AddReservationPricingAndCancellation1766000000003 } from './migrations/1766000000003-AddReservationPricingAndCancellation';

export function buildTypeOrmOptions(env: {
  DATABASE_URL: string;
  DATABASE_SSL?: string;
}): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    ssl: env.DATABASE_SSL === 'true',
    entities: [RoomType, Room, User, Reservation],
    migrations: [
      InitSchema1766000000000,
      SeedInitialInventory1766000000001,
      AddReservationsTable1766000000002,
      AddReservationPricingAndCancellation1766000000003,
    ],
    // El esquema solo cambia mediante migraciones, nunca con synchronize.
    synchronize: false,
    migrationsRun: true,
  };
}
