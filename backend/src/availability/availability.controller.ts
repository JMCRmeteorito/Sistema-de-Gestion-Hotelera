import { Controller, Get, Query, ValidationPipe } from '@nestjs/common';
import { Public, Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { AvailabilityService } from './availability.service';
import type { AvailableRoomsResult, MonthlyOccupancyCalendar } from './availability.types';
import { MonthlyCalendarQueryDto } from './dto/monthly-calendar-query.dto';
import { QueryAvailableRoomsDto } from './dto/query-available-rooms.dto';

@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  /** Consulta pública de habitaciones libres por rango de fechas. */
  @Public()
  @Get('rooms')
  findAvailableRooms(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: QueryAvailableRoomsDto,
  ): Promise<AvailableRoomsResult> {
    return this.availability.findAvailableRooms(query);
  }

  /** Calendario mensual de ocupación exclusivo para recepción y administración. */
  @Get('calendar')
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  getMonthlyCalendar(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: MonthlyCalendarQueryDto,
  ): Promise<MonthlyOccupancyCalendar> {
    return this.availability.getMonthlyCalendar(query);
  }
}
