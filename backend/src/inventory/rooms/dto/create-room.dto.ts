import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { RoomStatus } from '../room-status.enum';

export class CreateRoomDto {
  @IsString() number: string;
  @IsInt() @Min(0) floor: number;
  @IsUUID() typeId: string;
  @IsOptional() @IsEnum(RoomStatus) status?: RoomStatus;
}