import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración aditiva para la tabla de reservas. Compatible hacia atrás con
 * versiones anteriores de la aplicación que no consultan esta tabla.
 */
export class AddReservationsTable1766000000002 implements MigrationInterface {
  name = 'AddReservationsTable1766000000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reservations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" varchar(20) NOT NULL,
        "room_id" uuid NOT NULL,
        "user_id" uuid,
        "guest_name" varchar(120),
        "check_in" date NOT NULL,
        "check_out" date NOT NULL,
        "guests" integer NOT NULL DEFAULT 1,
        "status" varchar(20) NOT NULL DEFAULT 'CONFIRMADA',
        "total_amount" numeric(12,2) NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_reservations_code" UNIQUE ("code"),
        CONSTRAINT "FK_reservations_room" FOREIGN KEY ("room_id")
          REFERENCES "rooms" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_reservations_user" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE SET NULL,
        CONSTRAINT "CK_reservations_dates" CHECK ("check_out" > "check_in"),
        CONSTRAINT "CK_reservations_guests" CHECK ("guests" >= 1),
        CONSTRAINT "CK_reservations_status" CHECK (
          "status" IN ('PENDIENTE', 'CONFIRMADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA')
        )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reservations_room_dates" ON "reservations" ("room_id", "check_in", "check_out")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reservations_status" ON "reservations" ("status")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reservations"`);
  }
}
