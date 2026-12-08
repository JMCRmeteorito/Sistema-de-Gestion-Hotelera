import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  ValidationPipe,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { FilterReservationsDto } from './dto/filter-reservations.dto';
import { QuoteReservationDto } from './dto/quote-reservation.dto';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto';
import type { Reservation } from './reservation.entity';
import {
  type CancellationResult,
  type ReservationQuote,
  ReservationsService,
} from './reservations.service';

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /** Cotiza noches, recargo de temporada alta y total antes de reservar. */
  @Public()
  @Get('quote')
  quote(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: QuoteReservationDto,
  ): Promise<ReservationQuote> {
    return this.reservations.quote(query);
  }

  @Post()
  create(
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Reservation> {
    return this.reservations.create(dto, user);
  }

  @Get()
  findAll(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    filter: FilterReservationsDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Reservation[]> {
    return this.reservations.findAll(filter, user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<Reservation> {
    return this.reservations.findOne(id, user);
  }

  @Patch(':id/status')
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationStatusDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Reservation> {
    return this.reservations.updateStatus(id, dto.status, user);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<CancellationResult> {
    return this.reservations.cancel(id, user);
  }
}

