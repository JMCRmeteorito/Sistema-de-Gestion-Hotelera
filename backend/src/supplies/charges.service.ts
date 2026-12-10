import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationCharge } from './reservation-charge.entity';
import { roundMoney } from './room-supplies.service';

export interface ReservationConsumption {
  reservationId: string;
  reservationCode: string;
  charges: ReservationCharge[];
  /** Suma de los consumos; el Issue #12 la suma al hospedaje para armar la cuenta. */
  consumptionTotal: number;
}

@Injectable()
export class ChargesService {
  constructor(
    @InjectRepository(ReservationCharge) private readonly charges: Repository<ReservationCharge>,
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
  ) {}

  async listForReservation(reservationId: string): Promise<ReservationConsumption> {
    const reservation = await this.reservations.findOneBy({ id: reservationId });
    if (!reservation) throw new NotFoundException(`Reserva ${reservationId} no existe`);

    const charges = (await this.charges.find({ where: { reservationId } })).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    return {
      reservationId,
      reservationCode: reservation.code,
      charges,
      consumptionTotal: roundMoney(charges.reduce((sum, charge) => sum + charge.amount, 0)),
    };
  }
}
