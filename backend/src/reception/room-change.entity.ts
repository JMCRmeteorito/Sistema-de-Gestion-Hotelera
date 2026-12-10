import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Historial de cambios de habitación durante una estadía (con copia del número, por si la habitación se elimina). */
@Entity('room_changes')
export class RoomChange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'reservation_id', type: 'uuid' })
  reservationId: string;

  @Column({ name: 'from_room_id', type: 'uuid', nullable: true })
  fromRoomId?: string | null;

  @Column({ name: 'to_room_id', type: 'uuid', nullable: true })
  toRoomId?: string | null;

  @Column({ name: 'from_room_number', type: 'varchar', length: 20 })
  fromRoomNumber: string;

  @Column({ name: 'to_room_number', type: 'varchar', length: 20 })
  toRoomNumber: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  reason?: string | null;

  /** Estado en que quedó la habitación que se dejó (EN_LIMPIEZA o EN_MANTENIMIENTO). */
  @Column({ name: 'old_room_status', type: 'varchar', length: 20 })
  oldRoomStatus: string;

  @Column({ name: 'changed_by', type: 'uuid', nullable: true })
  changedBy?: string | null;

  @CreateDateColumn({ name: 'changed_at', type: 'timestamptz' })
  changedAt: Date;
}
