import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import type { Reservation } from '../reservations/reservation.entity';
import { AccountService } from './account.service';
import type { StayAccount } from './account.types';
import { renderAccountPdf } from './account-pdf';
import { ChangeRoomDto } from './dto/change-room.dto';
import {
  type ChangeRoomResult,
  type CheckOutResult,
  ReceptionService,
} from './reception.service';

@Controller('reservations')
export class ReceptionController {
  constructor(
    private readonly reception: ReceptionService,
    private readonly accounts: AccountService,
  ) {}

  @Post(':id/check-in')
  @HttpCode(200)
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  checkIn(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<Reservation> {
    return this.reception.checkIn(id, actor);
  }

  @Post(':id/check-out')
  @HttpCode(200)
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  checkOut(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<CheckOutResult> {
    return this.reception.checkOut(id, actor);
  }

  @Post(':id/change-room')
  @HttpCode(200)
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  changeRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeRoomDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<ChangeRoomResult> {
    return this.reception.changeRoom(id, dto, actor);
  }

  /** Cuenta en JSON. El huésped solo ve la suya; recepción y administración ven cualquiera. */
  @Get(':id/account')
  account(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<StayAccount> {
    return this.accounts.build(id, actor);
  }

  @Get(':id/account/pdf')
  async accountPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const account = await this.accounts.build(id, actor);
    const pdf = await renderAccountPdf(account);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="cuenta-${account.reservationCode}.pdf"`,
    });
    return new StreamableFile(pdf);
  }
}
