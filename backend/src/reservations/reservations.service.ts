import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types';
import { Role } from '../auth/role.enum';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { FilterReservationsDto } from './dto/filter-reservations.dto';
import { QuoteReservationDto } from './dto/quote-reservation.dto';
import { ReservationStatus } from './reservation-status.enum';
import { Reservation } from './reservation.entity';
import { hotelToday } from '../common/hotel-date';

const MS_PER_DAY = 86_400_000;
const MS_PER_HOUR = 3_600_000;
export const HIGH_SEASON_SURCHARGE_RATE = 0.25;
export const FREE_CANCELLATION_HOURS = 48;
export const LATE_CANCELLATION_RATE = 0.3;

const BLOCKING_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.CHECKED_IN,
]);

const ALLOWED_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  [ReservationStatus.PENDING]: [ReservationStatus.CONFIRMED, ReservationStatus.CANCELLED],
  [ReservationStatus.CONFIRMED]: [ReservationStatus.CHECKED_IN, ReservationStatus.CANCELLED],
  [ReservationStatus.CHECKED_IN]: [ReservationStatus.COMPLETED],
  [ReservationStatus.COMPLETED]: [],
  [ReservationStatus.CANCELLED]: [],
};

export interface ReservationQuote {
  roomId: string;
  roomNumber: string;
  typeName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  highSeasonNights: number;
  nightlyRate: number;
  surchargeRate: number;
  baseAmount: number;
  surchargeAmount: number;
  totalAmount: number;
}

export interface CancellationResult {
  reservation: Reservation;
  freeCancellation: boolean;
  cancellationFee: number;
}

@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(Reservation)
    private readonly repo: Repository<Reservation>,
    private readonly roomsService: RoomsService,
    private readonly roomTypesService: RoomTypesService,
    private readonly dataSource: DataSource,
  ) {}

  async quote(dto: QuoteReservationDto): Promise<ReservationQuote> {
    const checkIn = this.normalizeIsoDate(dto.checkIn, 'checkIn');
    const checkOut = this.normalizeIsoDate(dto.checkOut, 'checkOut');
    const nights = this.calculateNights(checkIn, checkOut);

    const room = await this.roomsService.findOne(dto.roomId);
    const roomType = await this.roomTypesService.findOne(room.typeId);
    const pricing = this.calculatePricing(checkIn, nights, roomType.basePrice);

    return {
      roomId: room.id,
      roomNumber: room.number,
      typeName: roomType.name,
      checkIn,
      checkOut,
      nights,
      highSeasonNights: pricing.highSeasonNights,
      nightlyRate: roomType.basePrice,
      surchargeRate: HIGH_SEASON_SURCHARGE_RATE,
      baseAmount: pricing.baseAmount,
      surchargeAmount: pricing.surchargeAmount,
      totalAmount: pricing.totalAmount,
    };
  }

  async create(dto: CreateReservationDto, actor: AuthUser): Promise<Reservation> {
    const checkIn = this.normalizeIsoDate(dto.checkIn, 'checkIn');
    const checkOut = this.normalizeIsoDate(dto.checkOut, 'checkOut');
    const nights = this.calculateNights(checkIn, checkOut);

    const todayIso = hotelToday();
    if (checkIn < todayIso) {
      throw new BadRequestException('No se pueden crear reservas en fechas pasadas');
    }

    const room = await this.roomsService.findOne(dto.roomId);
    if (room.status === RoomStatus.MAINTENANCE) {
      throw new BadRequestException('La habitación está en mantenimiento y no se puede reservar');
    }

    const roomType = await this.roomTypesService.findOne(room.typeId);
    if (dto.guests > roomType.capacity) {
      throw new BadRequestException(
        `La habitación ${room.number} tiene capacidad máxima para ${roomType.capacity} huéspedes`,
      );
    }

    const pricing = this.calculatePricing(checkIn, nights, roomType.basePrice);
    const initialStatus =
      actor.role === Role.GUEST ? ReservationStatus.PENDING : ReservationStatus.CONFIRMED;

    return this.dataSource.transaction(async (manager) => {
      // RF-09: bloquea la fila de la habitación (SELECT ... FOR UPDATE). Dos reservas
      // simultáneas del mismo cuarto se serializan aquí: la segunda espera el commit
      // de la primera y luego ve su reserva al comprobar solapamientos.
      const lockedRoom = await manager.getRepository(Room).findOne({
        where: { id: room.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedRoom) {
        throw new NotFoundException(`Habitación ${room.id} no existe`);
      }
      if (lockedRoom.status === RoomStatus.MAINTENANCE) {
        throw new BadRequestException(
          'La habitación está en mantenimiento y no se puede reservar',
        );
      }

      const reservationRepo = manager.getRepository(Reservation);
      const existing = await reservationRepo.find({ where: { roomId: room.id } });
      const hasOverlap = existing.some(
        (res) =>
          BLOCKING_STATUSES.has(res.status) &&
          this.rangesOverlap(res.checkIn, res.checkOut, checkIn, checkOut),
      );
      if (hasOverlap) {
        throw new ConflictException(
          'La habitación ya tiene una reserva activa en ese rango de fechas',
        );
      }

      const code = await this.generateUniqueCode(reservationRepo);
      return reservationRepo.save(
        reservationRepo.create({
          code,
          roomId: room.id,
          userId: actor.id,
          guestName: dto.guestName?.trim() || actor.email,
          checkIn,
          checkOut,
          guests: dto.guests,
          status: initialStatus,
          baseAmount: pricing.baseAmount,
          surchargeAmount: pricing.surchargeAmount,
          totalAmount: pricing.totalAmount,
          cancellationFee: 0,
        }),
      );
    });
  }

  async findAll(filter: FilterReservationsDto, actor: AuthUser): Promise<Reservation[]> {
    const all = await this.repo.find();
    const codeNeedle = filter.code?.trim().toUpperCase();

    return all
      .filter((res) => {
        if (actor.role === Role.GUEST && res.userId !== actor.id) return false;
        if (filter.status && res.status !== filter.status) return false;
        if (codeNeedle && !res.code.toUpperCase().includes(codeNeedle)) return false;
        return true;
      })
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
  }

  async findOne(id: string, actor: AuthUser): Promise<Reservation> {
    const reservation = await this.repo.findOneBy({ id });
    if (!reservation) {
      throw new NotFoundException(`Reserva ${id} no existe`);
    }
    if (actor.role === Role.GUEST && reservation.userId !== actor.id) {
      throw new ForbiddenException('No tienes permisos para consultar esta reserva');
    }
    return reservation;
  }

  async updateStatus(
    id: string,
    nextStatus: ReservationStatus,
    actor: AuthUser,
  ): Promise<Reservation> {
    if (nextStatus === ReservationStatus.CANCELLED) {
      const result = await this.cancel(id, actor);
      return result.reservation;
    }

    // El check-in y el check-out cambian el estado de la habitacion
    if (nextStatus === ReservationStatus.CHECKED_IN || nextStatus === ReservationStatus.COMPLETED) {
      throw new BadRequestException(
        'El check-in y el check-out se registran con POST /reservations/:id/check-in y /check-out',
      );
    }

    const reservation = await this.findOne(id, actor);
    const allowed = ALLOWED_TRANSITIONS[reservation.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Transición de estado inválida: ${reservation.status} -> ${nextStatus}`,
      );
    }

    reservation.status = nextStatus;
    return this.repo.save(reservation);
  }

  async cancel(id: string, actor: AuthUser, now = new Date()): Promise<CancellationResult> {
    const reservation = await this.findOne(id, actor);

    if (
      reservation.status === ReservationStatus.CANCELLED ||
      reservation.status === ReservationStatus.COMPLETED ||
      reservation.status === ReservationStatus.CHECKED_IN
    ) {
      throw new BadRequestException(
        `No se puede cancelar una reserva en estado ${reservation.status}`,
      );
    }

    const checkInIso = this.normalizeIsoDate(reservation.checkIn, 'checkIn');
    const checkInMs = Date.parse(`${checkInIso}T00:00:00Z`);
    const hoursUntilCheckIn = (checkInMs - now.getTime()) / MS_PER_HOUR;
    const freeCancellation = hoursUntilCheckIn >= FREE_CANCELLATION_HOURS;
    const cancellationFee = freeCancellation
      ? 0
      : this.round2(reservation.totalAmount * LATE_CANCELLATION_RATE);

    reservation.status = ReservationStatus.CANCELLED;
    reservation.cancellationFee = cancellationFee;
    reservation.cancelledAt = now;

    const saved = await this.repo.save(reservation);
    return {
      reservation: saved,
      freeCancellation,
      cancellationFee,
    };
  }

  private calculatePricing(
    checkInIso: string,
    nights: number,
    nightlyRate: number,
  ): {
    highSeasonNights: number;
    baseAmount: number;
    surchargeAmount: number;
    totalAmount: number;
  } {
    let highSeasonNights = 0;
    const startMs = Date.parse(`${checkInIso}T00:00:00Z`);

    for (let i = 0; i < nights; i++) {
      const nightDate = new Date(startMs + i * MS_PER_DAY);
      if (this.isHighSeason(nightDate)) {
        highSeasonNights++;
      }
    }

    const baseAmount = this.round2(nights * nightlyRate);
    const surchargeAmount = this.round2(
      highSeasonNights * nightlyRate * HIGH_SEASON_SURCHARGE_RATE,
    );
    const totalAmount = this.round2(baseAmount + surchargeAmount);

    return { highSeasonNights, baseAmount, surchargeAmount, totalAmount };
  }

  /**
   * Temporada alta: 15 dic – 15 ene y 15 jun – 15 jul.
   */
  private isHighSeason(date: Date): boolean {
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const mmdd = month * 100 + day;
    return mmdd >= 1215 || mmdd <= 115 || (mmdd >= 615 && mmdd <= 715);
  }

  private async generateUniqueCode(
    repo: Repository<Reservation> = this.repo,
  ): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `BAH-${randomBytes(3).toString('hex').toUpperCase()}`;
      if (!(await repo.existsBy({ code }))) {
        return code;
      }
    }
    return `BAH-${Date.now().toString(36).toUpperCase()}`;
  }

  private rangesOverlap(
    startA: string,
    endA: string,
    startB: string,
    endB: string,
  ): boolean {
    const aStart = this.normalizeIsoDate(startA, 'checkIn');
    const aEnd = this.normalizeIsoDate(endA, 'checkOut');
    return aStart < endB && aEnd > startB;
  }

  private normalizeIsoDate(raw: string, field: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (!match) {
      throw new BadRequestException(`${field} debe tener formato YYYY-MM-DD`);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() + 1 !== month ||
      utc.getUTCDate() !== day
    ) {
      throw new BadRequestException(`${field} no es una fecha válida`);
    }
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  private calculateNights(checkInIso: string, checkOutIso: string): number {
    const startMs = Date.parse(`${checkInIso}T00:00:00Z`);
    const endMs = Date.parse(`${checkOutIso}T00:00:00Z`);
    const nights = Math.round((endMs - startMs) / MS_PER_DAY);
    if (nights < 1) {
      throw new BadRequestException('Rango de fechas inválido: checkOut debe ser posterior a checkIn');
    }
    return nights;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }
}

