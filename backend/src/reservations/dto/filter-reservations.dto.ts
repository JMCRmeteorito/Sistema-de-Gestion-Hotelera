import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ReservationStatus } from '../reservation-status.enum';

export class FilterReservationsDto {
  @IsOptional()
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @IsOptional()
  @IsString()
  code?: string;
}

