import { Column, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

/** Existencias de un artículo en una habitación concreta. */
@Entity('room_supplies')
@Unique('UQ_room_supplies_room_item', ['roomId', 'itemId'])
export class RoomSupply {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'room_id', type: 'uuid' })
  roomId: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @Column({ type: 'integer', default: 0 })
  quantity: number;

  /** Umbral de alerta: si quantity <= minQuantity, hay existencias bajas. */
  @Column({ name: 'min_quantity', type: 'integer', default: 0 })
  minQuantity: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
