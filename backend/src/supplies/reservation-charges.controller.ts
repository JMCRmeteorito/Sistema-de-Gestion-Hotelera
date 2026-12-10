import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { ChargesService, type ReservationConsumption } from './charges.service';

@Controller('reservations/:reservationId/charges')
@Roles(Role.ADMIN, Role.RECEPTIONIST)
export class ReservationChargesController {
  constructor(private readonly charges: ChargesService) {}

  @Get()
  list(
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<ReservationConsumption> {
    return this.charges.listForReservation(reservationId);
  }
}
