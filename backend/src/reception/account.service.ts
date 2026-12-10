import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomsService } from '../inventory/rooms/rooms.service';
import {
  HIGH_SEASON_SURCHARGE_RATE,
  ReservationsService,
} from '../reservations/reservations.service';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { ChargesService } from '../supplies/charges.service';
import { roundMoney } from '../supplies/room-supplies.service';
import type { AccountLine, StayAccount } from './account.types';
import { RoomChange } from './room-change.entity';

const MS_PER_DAY = 86_400_000;

@Injectable()
export class AccountService {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly rooms: RoomsService,
    private readonly roomTypes: RoomTypesService,
    private readonly charges: ChargesService,
    @InjectRepository(RoomChange) private readonly changes: Repository<RoomChange>,
  ) {}

  /**
   * Arma la cuenta de la estadía. Un huésped solo puede ver la suya (lo valida
   * ReservationsService.findOne); recepción y administración pueden ver cualquiera.
   */
  async build(reservationId: string, actor: AuthUser, now = new Date()): Promise<StayAccount> {
    const reservation = await this.reservations.findOne(reservationId, actor);
    if (
      reservation.status !== ReservationStatus.CHECKED_IN &&
      reservation.status !== ReservationStatus.COMPLETED
    ) {
      throw new ConflictException(
        'La cuenta solo está disponible para estadías en curso o finalizadas',
      );
    }

    const room = await this.rooms.findOne(reservation.roomId);
    const type = await this.roomTypes.findOne(room.typeId);
    const nights = Math.round(
      (Date.parse(`${reservation.checkOut}T00:00:00Z`) -
        Date.parse(`${reservation.checkIn}T00:00:00Z`)) /
        MS_PER_DAY,
    );

    const lodgingLines: AccountLine[] = [
      {
        description: `Hospedaje (${nights} ${nights === 1 ? 'noche' : 'noches'})`,
        quantity: nights,
        unitPrice: roundMoney(reservation.baseAmount / nights),
        amount: reservation.baseAmount,
      },
    ];
    if (reservation.surchargeAmount > 0) {
      lodgingLines.push({
        description: `Recargo de temporada alta (${Math.round(HIGH_SEASON_SURCHARGE_RATE * 100)} %)`,
        quantity: 1,
        unitPrice: reservation.surchargeAmount,
        amount: reservation.surchargeAmount,
      });
    }
    const lodgingSubtotal = roundMoney(reservation.baseAmount + reservation.surchargeAmount);

    const { charges, consumptionTotal } = await this.charges.listForReservation(reservation.id);
    const roomChanges = (await this.changes.find({ where: { reservationId: reservation.id } })).sort(
      (a, b) => a.changedAt.getTime() - b.changedAt.getTime(),
    );

    return {
      reservationId: reservation.id,
      reservationCode: reservation.code,
      status: reservation.status,
      provisional: reservation.status === ReservationStatus.CHECKED_IN,
      guestName: reservation.guestName ?? 'Huésped',
      room: { number: room.number, typeName: type.name },
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      nights,
      guests: reservation.guests,
      lodging: { lines: lodgingLines, subtotal: lodgingSubtotal },
      consumption: {
        lines: charges.map((charge) => ({
          description: charge.description,
          quantity: charge.quantity,
          unitPrice: charge.unitPrice,
          amount: charge.amount,
        })),
        subtotal: consumptionTotal,
      },
      roomChanges: roomChanges.map((change) => ({
        fromRoom: change.fromRoomNumber,
        toRoom: change.toRoomNumber,
        reason: change.reason ?? null,
        changedAt: change.changedAt,
      })),
      total: roundMoney(lodgingSubtotal + consumptionTotal),
      issuedAt: now.toISOString(),
    };
  }
}
