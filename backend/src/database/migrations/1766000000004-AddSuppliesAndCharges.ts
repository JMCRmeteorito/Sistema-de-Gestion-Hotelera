import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * RF-05: dotación por habitación y consumos cargados a la cuenta.
 * Migración aditiva (solo crea tablas nuevas): compatible hacia atrás con versiones
 * anteriores de la aplicación, que simplemente no las usan.
 */
export class AddSuppliesAndCharges1766000000004 implements MigrationInterface {
  name = 'AddSuppliesAndCharges1766000000004';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "supply_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(80) NOT NULL,
        "category" varchar(20) NOT NULL,
        "unit_price" numeric(12,2) NOT NULL DEFAULT 0,
        CONSTRAINT "UQ_supply_items_name" UNIQUE ("name"),
        CONSTRAINT "CK_supply_items_category" CHECK ("category" IN ('TOALLAS', 'KITS', 'MINIBAR')),
        CONSTRAINT "CK_supply_items_price" CHECK (
          "unit_price" >= 0 AND ("category" <> 'MINIBAR' OR "unit_price" > 0)
        )
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "room_supplies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "room_id" uuid NOT NULL,
        "item_id" uuid NOT NULL,
        "quantity" integer NOT NULL DEFAULT 0,
        "min_quantity" integer NOT NULL DEFAULT 0,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_room_supplies_room_item" UNIQUE ("room_id", "item_id"),
        CONSTRAINT "FK_room_supplies_room" FOREIGN KEY ("room_id")
          REFERENCES "rooms" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_room_supplies_item" FOREIGN KEY ("item_id")
          REFERENCES "supply_items" ("id") ON DELETE RESTRICT,
        CONSTRAINT "CK_room_supplies_quantity" CHECK ("quantity" >= 0),
        CONSTRAINT "CK_room_supplies_min_quantity" CHECK ("min_quantity" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reservation_charges" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "reservation_id" uuid NOT NULL,
        "item_id" uuid,
        "description" varchar(160) NOT NULL,
        "quantity" integer NOT NULL,
        "unit_price" numeric(12,2) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "created_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_reservation_charges_reservation" FOREIGN KEY ("reservation_id")
          REFERENCES "reservations" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_reservation_charges_item" FOREIGN KEY ("item_id")
          REFERENCES "supply_items" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_reservation_charges_user" FOREIGN KEY ("created_by")
          REFERENCES "users" ("id") ON DELETE SET NULL,
        CONSTRAINT "CK_reservation_charges_quantity" CHECK ("quantity" > 0),
        CONSTRAINT "CK_reservation_charges_amount" CHECK ("amount" >= 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reservation_charges_reservation" ON "reservation_charges" ("reservation_id")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reservation_charges"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "room_supplies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "supply_items"`);
  }
}
