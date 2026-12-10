import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * RF-06: historial de cambios de habitación durante una estadía.
 * Migración aditiva (solo crea una tabla nueva): compatible hacia atrás.
 * Usa el número 010 para dejar 006-009 a los demás issues en paralelo.
 */
export class AddRoomChanges1766000000010 implements MigrationInterface {
  name = 'AddRoomChanges1766000000010';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "room_changes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "reservation_id" uuid NOT NULL,
        "from_room_id" uuid,
        "to_room_id" uuid,
        "from_room_number" varchar(20) NOT NULL,
        "to_room_number" varchar(20) NOT NULL,
        "reason" varchar(200),
        "old_room_status" varchar(20) NOT NULL,
        "changed_by" uuid,
        "changed_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_room_changes_reservation" FOREIGN KEY ("reservation_id")
          REFERENCES "reservations" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_room_changes_from_room" FOREIGN KEY ("from_room_id")
          REFERENCES "rooms" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_room_changes_to_room" FOREIGN KEY ("to_room_id")
          REFERENCES "rooms" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_room_changes_user" FOREIGN KEY ("changed_by")
          REFERENCES "users" ("id") ON DELETE SET NULL,
        CONSTRAINT "CK_room_changes_old_status" CHECK (
          "old_room_status" IN ('EN_LIMPIEZA', 'EN_MANTENIMIENTO')
        )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_room_changes_reservation" ON "room_changes" ("reservation_id")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "room_changes"`);
  }
}
