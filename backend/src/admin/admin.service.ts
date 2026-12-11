import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hotelYearMonth } from '../common/hotel-date';
import { Room } from '../inventory/rooms/room.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { roundMoney } from '../supplies/room-supplies.service';
import { ReservationCharge } from '../supplies/reservation-charge.entity';

/** Estados que representan una reserva real ocupando habitación (sin pendientes ni canceladas). */
const OCCUPYING_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.CONFIRMED,
  ReservationStatus.CHECKED_IN,
  ReservationStatus.COMPLETED,
]);

export interface DailyOccupancyDay {
  date: string;
  occupied: number;
  free: number;
  occupancyRate: number;
}

export interface DailyOccupancyReport {
  year: number;
  month: number;
  totalRooms: number;
  daily: DailyOccupancyDay[];
  summary: {
    totalRoomNights: number;
    occupiedRoomNights: number;
    occupancyRate: number;
  };
}

export interface MonthlyIncomeMonth {
  month: number;
  /** Hospedaje de reservas FINALIZADAS, imputado a la noche de la salida (checkOut - 1 día). */
  lodging: number;
  /** Consumos del minibar cargados a cuentas (reservation_charges), por fecha del cargo. */
  charges: number;
  /** Cuotas de cancelación cobradas (reservas CANCELADAS con cargo). */
  cancellationFees: number;
  total: number;
}

export interface MonthlyIncomeReport {
  year: number;
  months: MonthlyIncomeMonth[];
  total: number;
}

export interface ReservationsByStatusReport {
  total: number;
  byStatus: Record<ReservationStatus, number>;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
    @InjectRepository(ReservationCharge)
    private readonly charges: Repository<ReservationCharge>,
  ) {}

  async dailyOccupancy(year: number, month: number): Promise<DailyOccupancyReport> {
    const days = this.monthDays(year, month);
    const monthStart = days[0];
    const nextMonthStart = this.nextMonthStart(year, month);

    const [rooms, reservations] = await Promise.all([
      this.rooms.find(),
      this.reservations.find(),
    ]);

    const occupying = reservations.filter(
      (res) =>
        OCCUPYING_STATUSES.has(res.status) &&
        this.dateOnly(res.checkIn) < nextMonthStart &&
        this.dateOnly(res.checkOut) > monthStart,
    );

    const totalRooms = rooms.length;
    const daily: DailyOccupancyDay[] = days.map((date) => {
      const occupied = occupying.filter(
        (res) => this.dateOnly(res.checkIn) <= date && date < this.dateOnly(res.checkOut),
      ).length;
      return {
        date,
        occupied,
        free: totalRooms - occupied,
        occupancyRate: totalRooms === 0 ? 0 : roundMoney((occupied / totalRooms) * 100),
      };
    });

    const occupiedRoomNights = daily.reduce((sum, day) => sum + day.occupied, 0);
    const totalRoomNights = totalRooms * days.length;

    return {
      year,
      month,
      totalRooms,
      daily,
      summary: {
        totalRoomNights,
        occupiedRoomNights,
        occupancyRate:
          totalRoomNights === 0 ? 0 : roundMoney((occupiedRoomNights / totalRoomNights) * 100),
      },
    };
  }

  async monthlyIncome(year: number): Promise<MonthlyIncomeReport> {
    const yearPrefix = `${year}-`;
    const [reservations, charges] = await Promise.all([
      this.reservations.find(),
      this.charges.find(),
    ]);

    const months: MonthlyIncomeMonth[] = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      lodging: 0,
      charges: 0,
      cancellationFees: 0,
      total: 0,
    }));

    for (const reservation of reservations) {
      if (reservation.status === ReservationStatus.COMPLETED) {
        const lastNight = this.lastNightMonth(reservation.checkOut);
        if (lastNight?.startsWith(yearPrefix)) {
          months[Number(lastNight.slice(5, 7)) - 1].lodging += reservation.totalAmount;
        }
      } else if (
        reservation.status === ReservationStatus.CANCELLED &&
        reservation.cancellationFee > 0 &&
        reservation.cancelledAt
      ) {
        const monthKey = hotelYearMonth(reservation.cancelledAt);
        if (monthKey.startsWith(yearPrefix)) {
          months[Number(monthKey.slice(5, 7)) - 1].cancellationFees += reservation.cancellationFee;
        }
      }
    }

    for (const charge of charges) {
      if (!charge.createdAt) continue;
      const monthKey = hotelYearMonth(charge.createdAt);
      if (monthKey.startsWith(yearPrefix)) {
        months[Number(monthKey.slice(5, 7)) - 1].charges += charge.amount;
      }
    }

    let total = 0;
    for (const entry of months) {
      entry.lodging = roundMoney(entry.lodging);
      entry.charges = roundMoney(entry.charges);
      entry.cancellationFees = roundMoney(entry.cancellationFees);
      entry.total = roundMoney(entry.lodging + entry.charges + entry.cancellationFees);
      total += entry.total;
    }

    return { year, months, total: roundMoney(total) };
  }

  async reservationsByStatus(): Promise<ReservationsByStatusReport> {
    const reservations = await this.reservations.find();
    const byStatus = Object.fromEntries(
      Object.values(ReservationStatus).map((status) => [status, 0]),
    ) as Record<ReservationStatus, number>;

    for (const reservation of reservations) {
      byStatus[reservation.status] = (byStatus[reservation.status] ?? 0) + 1;
    }

    return { total: reservations.length, byStatus };
  }

  /** "YYYY-MM" del último día de la estadía (checkOut es exclusivo: la noche facturada es checkOut - 1). */
  private lastNightMonth(checkOut: string): string | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(checkOut);
    if (!match) return null;
    const lastNight = new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) - 1),
    );
    const year = lastNight.getUTCFullYear();
    const month = String(lastNight.getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  /** Las columnas date llegan como string "YYYY-MM-DD"; esto las normaliza por si vienen con hora. */
  private dateOnly(raw: string): string {
    return raw.slice(0, 10);
  }

  private monthDays(year: number, month: number): string[] {
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const paddedMonth = String(month).padStart(2, '0');
    return Array.from(
      { length: totalDays },
      (_, index) => `${year}-${paddedMonth}-${String(index + 1).padStart(2, '0')}`,
    );
  }

  private nextMonthStart(year: number, month: number): string {
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  }
}
