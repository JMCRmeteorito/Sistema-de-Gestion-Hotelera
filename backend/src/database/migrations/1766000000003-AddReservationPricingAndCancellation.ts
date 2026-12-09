import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración aditiva para desglose de recargo por temporada alta y cargo por cancelación.
 * Compatible hacia atrás con versiones anteriores que no leen estas columnas.
 */
export class AddReservationPricingAndCancellation1766000000003 implements MigrationInterface {
  name = 'AddReservationPricingAndCancellation1766000000003';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "reservations"
        ADD COLUMN IF NOT EXISTS "base_amount" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "surcharge_amount" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "cancellation_fee" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "cancelled_at" timestamptz
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "reservations"
        DROP COLUMN IF EXISTS "cancelled_at",
        DROP COLUMN IF EXISTS "cancellation_fee",
        DROP COLUMN IF EXISTS "surcharge_amount",
        DROP COLUMN IF EXISTS "base_amount"
    `);
  }
}

