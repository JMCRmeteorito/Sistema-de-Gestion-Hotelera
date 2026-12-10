import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RoomStatus } from '../../inventory/rooms/room-status.enum';

export class ChangeRoomDto {
  @IsUUID() newRoomId: string;

  @IsOptional() @IsString() @MaxLength(200) reason?: string;

  /** En qué estado queda la habitación que se deja. Por defecto, EN_LIMPIEZA. */
  @IsOptional()
  @IsIn([RoomStatus.CLEANING, RoomStatus.MAINTENANCE])
  oldRoomStatus?: RoomStatus.CLEANING | RoomStatus.MAINTENANCE;
}
