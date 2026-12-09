import type { MigrationInterface, QueryRunner } from 'typeorm';

// quantity / minQuantity son las existencias iniciales por habitación.
const ITEMS = [
  { id: 'a1111111-1111-4111-8111-111111111111', name: 'Toalla de baño', category: 'TOALLAS', price: 0, quantity: 4, min: 2 },
  { id: 'a2222222-2222-4222-8222-222222222222', name: 'Toalla de mano', category: 'TOALLAS', price: 0, quantity: 4, min: 2 },
  { id: 'a3333333-3333-4333-8333-333333333333', name: 'Kit de aseo', category: 'KITS', price: 0, quantity: 6, min: 2 },
  { id: 'a4444444-4444-4444-8444-444444444444', name: 'Agua 500 ml', category: 'MINIBAR', price: 3000, quantity: 4, min: 2 },
  { id: 'a5555555-5555-4555-8555-555555555555', name: 'Gaseosa', category: 'MINIBAR', price: 4500, quantity: 3, min: 1 },
  { id: 'a6666666-6666-4666-8666-666666666666', name: 'Cerveza', category: 'MINIBAR', price: 7000, quantity: 3, min: 1 },
  { id: 'a7777777-7777-4777-8777-777777777777', name: 'Snack', category: 'MINIBAR', price: 5500, quantity: 4, min: 2 },
];

/**
 * Datos semilla de dotación: catálogo de artículos y existencias iniciales en las
 * habitaciones que ya existen. Idempotente (ON CONFLICT DO NOTHING).
 */
export class SeedInitialSupplies1766000000005 implements MigrationInterface {
  name = 'SeedInitialSupplies1766000000005';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const item of ITEMS) {
      await queryRunner.query(
        `INSERT INTO "supply_items" ("id","name","category","unit_price")
         VALUES ($1,$2,$3,$4)
         ON CONFLICT DO NOTHING`,
        [item.id, item.name, item.category, item.price],
      );
      await queryRunner.query(
        `INSERT INTO "room_supplies" ("room_id","item_id","quantity","min_quantity")
         SELECT r."id", $1::uuid, $2::int, $3::int FROM "rooms" r
         ON CONFLICT DO NOTHING`,
        [item.id, item.quantity, item.min],
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const ids = ITEMS.map((item) => item.id);
    await queryRunner.query(`DELETE FROM "room_supplies" WHERE "item_id" = ANY($1)`, [ids]);
    await queryRunner.query(`DELETE FROM "supply_items" WHERE "id" = ANY($1)`, [ids]);
  }
}
