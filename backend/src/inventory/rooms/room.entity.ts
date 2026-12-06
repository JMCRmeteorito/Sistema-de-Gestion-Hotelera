import { RoomStatus } from './room-status.enum';

export class Room {
  id: string;
  number: string;
  floor: number;
  typeId: string;
  status: RoomStatus;
}