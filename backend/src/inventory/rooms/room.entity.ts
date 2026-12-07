import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { RoomType } from '../room-types/room-type.entity';
import { RoomStatus } from './room-status.enum';

@Entity('rooms')
export class Room {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  number: string;

  @Column({ type: 'integer' })
  floor: number;

  @Column({ name: 'type_id', type: 'uuid' })
  typeId: string;

  @ManyToOne(() => RoomType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'type_id' })
  type?: RoomType;

  @Column({ type: 'varchar', length: 20, default: RoomStatus.AVAILABLE })
  status: RoomStatus;
}
