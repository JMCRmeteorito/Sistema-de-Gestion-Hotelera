import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración inicial. Solo crea objetos nuevos (aditiva), por lo que es
 * compatible hacia atrás con cualquier versión anterior de la aplicación.
 */
export class InitSchema1766000000000 implements MigrationInterface {
  name = 'InitSchema1766000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "room_types" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(80) NOT NULL,
        "description" text,
        "capacity" integer NOT NULL,
        "base_price" numeric(12,2) NOT NULL,
        "amenities" text[] NOT NULL DEFAULT '{}',
        "images" text[] NOT NULL DEFAULT '{}',
        CONSTRAINT "UQ_room_types_name" UNIQUE ("name"),
        CONSTRAINT "CK_room_types_capacity" CHECK ("capacity" >= 1),
        CONSTRAINT "CK_room_types_base_price" CHECK ("base_price" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "rooms" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "number" varchar(20) NOT NULL,
        "floor" integer NOT NULL,
        "type_id" uuid NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'DISPONIBLE',
        CONSTRAINT "UQ_rooms_number" UNIQUE ("number"),
        CONSTRAINT "FK_rooms_type" FOREIGN KEY ("type_id")
          REFERENCES "room_types" ("id") ON DELETE RESTRICT,
        CONSTRAINT "CK_rooms_status" CHECK (
          "status" IN ('DISPONIBLE', 'OCUPADA', 'EN_LIMPIEZA', 'EN_MANTENIMIENTO')
        )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_rooms_type_id" ON "rooms" ("type_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_rooms_status" ON "rooms" ("status")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email" varchar(255) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "full_name" varchar(120) NOT NULL,
        "role" varchar(20) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "CK_users_role" CHECK (
          "role" IN ('HUESPED', 'RECEPCIONISTA', 'ADMINISTRADOR')
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "rooms"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "room_types"`);
  }
}
