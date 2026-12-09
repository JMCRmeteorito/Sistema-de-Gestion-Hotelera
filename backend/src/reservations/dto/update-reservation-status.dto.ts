import { IsEnum } from 'class-validator';
import { ReservationStatus } from '../reservation-status.enum';

export class UpdateReservationStatusDto {
  @IsEnum(ReservationStatus)
  status!: ReservationStatus;
}

