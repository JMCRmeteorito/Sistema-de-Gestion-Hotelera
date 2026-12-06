import type { MigrationInterface, QueryRunner } from 'typeorm';

const TYPES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Sencilla',
    description: 'Habitación individual con escritorio y baño privado.',
    capacity: 1,
    price: 120000,
    amenities: ['WiFi', 'TV', 'Aire acondicionado'],
    images: ['/images/rooms/sencilla-1.jpg'],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Doble',
    description: 'Habitación con cama doble o dos camas sencillas.',
    capacity: 2,
    price: 180000,
    amenities: ['WiFi', 'TV', 'Aire acondicionado', 'Minibar'],
    images: ['/images/rooms/doble-1.jpg'],
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Suite',
    description: 'Suite familiar con sala de estar y vista panorámica.',
    capacity: 4,
    price: 350000,
    amenities: ['WiFi', 'TV', 'Aire acondicionado', 'Minibar', 'Jacuzzi'],
    images: ['/images/rooms/suite-1.jpg'],
  },
];

// 15 habitaciones: 5 por tipo, un piso por tipo (101-105, 201-205, 301-305).
const ROOMS = TYPES.flatMap((type, index) =>
  Array.from({ length: 5 }, (_, i) => ({
    number: `${index + 1}0${i + 1}`,
    floor: index + 1,
    typeId: type.id,
  })),
);

/**
 * Datos semilla: 3 tipos y 15 habitaciones. Idempotente (ON CONFLICT DO NOTHING)
 * y con identificadores fijos para que se pueda revertir sin afectar datos reales.
 */
export class SeedInitialInventory1766000000001 implements MigrationInterface {
  name = 'SeedInitialInventory1766000000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const t of TYPES) {
      await queryRunner.query(
        `INSERT INTO "room_types" ("id","name","description","capacity","base_price","amenities","images")
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT DO NOTHING`,
        [t.id, t.name, t.description, t.capacity, t.price, t.amenities, t.images],
      );
    }
    for (const r of ROOMS) {
      await queryRunner.query(
        `INSERT INTO "rooms" ("number","floor","type_id","status")
         VALUES ($1,$2,$3,'DISPONIBLE')
         ON CONFLICT DO NOTHING`,
        [r.number, r.floor, r.typeId],
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "rooms" WHERE "number" = ANY($1)`, [
      ROOMS.map((r) => r.number),
    ]);
    await queryRunner.query(`DELETE FROM "room_types" WHERE "id" = ANY($1)`, [
      TYPES.map((t) => t.id),
    ]);
  }
}
