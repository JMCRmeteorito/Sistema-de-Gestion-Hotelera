import { Controller, Get, Query, ValidationPipe } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import {
  type DailyOccupancyReport,
  type MonthlyIncomeReport,
  type ReservationsByStatusReport,
  AdminService,
} from './admin.service';
import { DailyOccupancyQueryDto, MonthlyIncomeQueryDto } from './dto/admin-metrics.dto';

@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  /** Ocupación por día de un mes: habitaciones con reserva / habitaciones totales. */
  @Get('daily-occupancy')
  @Roles(Role.ADMIN)
  dailyOccupancy(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: DailyOccupancyQueryDto,
  ): Promise<DailyOccupancyReport> {
    return this.admin.dailyOccupancy(query.year, query.month);
  }

  /** Ingresos del año por mes: hospedaje (finalizadas), consumos y cuotas de cancelación. */
  @Get('monthly-income')
  @Roles(Role.ADMIN)
  monthlyIncome(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: MonthlyIncomeQueryDto,
  ): Promise<MonthlyIncomeReport> {
    return this.admin.monthlyIncome(query.year);
  }

  /** Cantidad de reservas por estado (histórico completo). */
  @Get('reservations-by-status')
  @Roles(Role.ADMIN)
  reservationsByStatus(): Promise<ReservationsByStatusReport> {
    return this.admin.reservationsByStatus();
  }
}
