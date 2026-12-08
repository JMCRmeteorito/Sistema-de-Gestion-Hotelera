import { IsDateString, IsUUID } from 'class-validator';

export class QuoteReservationDto {
  @IsUUID()
  roomId!: string;

  @IsDateString()
  checkIn!: string;

  @IsDateString()
  checkOut!: string;
}

