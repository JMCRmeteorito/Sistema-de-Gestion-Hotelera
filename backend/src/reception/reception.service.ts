import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { AuthUser } from '../auth/auth.types';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { hotelToday } from '../common/hotel-date';
import { AccountService } from './account.service';
import type { StayAccount } from './account.types';
import { ChangeRoomDto } from './dto/change-room.dto';
import { RoomChange } from './room-change.entity';

const OCCUPYING_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.CHECKED_IN,
]);

export interface CheckOutResult {
  reservation: Reservation;
  account: StayAccount;
}

export interface ChangeRoomResult {
  reservation: Reservation;
  change: RoomChange;
}

/**
 * Flujos de recepción. Cada operación corre en una transacción y bloquea (SELECT ... FOR UPDATE)
 * la reserva y las habitaciones implicadas, así dos recepcionistas no pueden asignar la misma
 * habitación a la vez ni dejar una reserva y una habitación en estados incoherentes.
 */
@Injectable()
export class ReceptionService {
  private readonly logger = new Logger(ReceptionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly roomTypes: RoomTypesService,
    private readonly accounts: AccountService,
  ) {}

  async checkIn(id: string, actor: AuthUser, now = new Date()): Promise<Reservation> {
    const today = hotelToday(now);

    const reservation = await this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, id);
      this.assertStatus(reservation, ReservationStatus.CONFIRMED, 'registrar el check-in');
      if (today < reservation.checkIn) {
        throw new BadRequestException(
          `La llegada de ${reservation.code} es el ${reservation.checkIn}: aún no se puede registrar el check-in`,
        );
      }
      if (today >= reservation.checkOut) {
        throw new BadRequestException(
          `La reserva ${reservation.code} ya venció: su fecha de salida (${reservation.checkOut}) ya pasó`,
        );
      }

      const [room] = await this.lockRooms(manager, [reservation.roomId]);
      this.assertRoomAvailable(room);

      room.status = RoomStatus.OCCUPIED;
      reservation.status = ReservationStatus.CHECKED_IN;
      await manager.getRepository(Room).save(room);
      return manager.getRepository(Reservation).save(reservation);
    });

    this.logger.log({ event: 'check_in', reservation: reservation.code, by: actor.id });
    return reservation;
  }

  async checkOut(id: string, actor: AuthUser, now = new Date()): Promise<CheckOutResult> {
    const reservation = await this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, id);
      this.assertStatus(reservation, ReservationStatus.CHECKED_IN, 'registrar el check-out');

      const [room] = await this.lockRooms(manager, [reservation.roomId]);
      room.status = RoomStatus.CLEANING;
      reservation.status = ReservationStatus.COMPLETED;
      await manager.getRepository(Room).save(room);
      return manager.getRepository(Reservation).save(reservation);
    });

    this.logger.log({ event: 'check_out', reservation: reservation.code, by: actor.id });
    return { reservation, account: await this.accounts.build(id, actor, now) };
  }

  /**
   * Cambia al huésped de habitación durante la estadía. Se conserva la tarifa contratada (el
   * cambio es operativo: ruido, falla, etc.). La habitación que se deja pasa a limpieza o
   * mantenimiento y la nueva queda ocupada; el cambio se guarda en el historial.
   */
  async changeRoom(
    id: string,
    dto: ChangeRoomDto,
    actor: AuthUser,
    now = new Date(),
  ): Promise<ChangeRoomResult> {
    const today = hotelToday(now);

    const result = await this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, id);
      this.assertStatus(reservation, ReservationStatus.CHECKED_IN, 'cambiar de habitación');
      if (dto.newRoomId === reservation.roomId) {
        throw new BadRequestException('El huésped ya está en esa habitación');
      }

      const rooms = await this.lockRooms(manager, [reservation.roomId, dto.newRoomId]);
      const current = rooms.find((room) => room.id === reservation.roomId) as Room;
      const target = rooms.find((room) => room.id === dto.newRoomId) as Room;
      this.assertRoomAvailable(target);

      const type = await this.roomTypes.findOne(target.typeId);
      if (reservation.guests > type.capacity) {
        throw new BadRequestException(
          `La habitación ${target.number} tiene capacidad para ${type.capacity} ${type.capacity === 1 ? 'huésped' : 'huéspedes'} y la reserva es para ${reservation.guests}`,
        );
      }

      const others = await manager.getRepository(Reservation).find({ where: { roomId: target.id } });
      const clash = others.some(
        (other) =>
          OCCUPYING_STATUSES.has(other.status) &&
          other.checkIn < reservation.checkOut &&
          other.checkOut > today,
      );
      if (clash) {
        throw new ConflictException(
          `La habitación ${target.number} tiene otra reserva en las fechas restantes de la estadía`,
        );
      }

      const oldRoomStatus = dto.oldRoomStatus ?? RoomStatus.CLEANING;
      current.status = oldRoomStatus;
      target.status = RoomStatus.OCCUPIED;
      reservation.roomId = target.id;

      const roomRepo = manager.getRepository(Room);
      await roomRepo.save(current);
      await roomRepo.save(target);
      const savedReservation = await manager.getRepository(Reservation).save(reservation);

      const changes = manager.getRepository(RoomChange);
      const change = await changes.save(
        changes.create({
          reservationId: reservation.id,
          fromRoomId: current.id,
          toRoomId: target.id,
          fromRoomNumber: current.number,
          toRoomNumber: target.number,
          reason: dto.reason?.trim() || null,
          oldRoomStatus,
          changedBy: actor.id,
        }),
      );
      return { reservation: savedReservation, change };
    });

    this.logger.log({
      event: 'room_change',
      reservation: result.reservation.code,
      from: result.change.fromRoomNumber,
      to: result.change.toRoomNumber,
      by: actor.id,
    });
    return result;
  }

  private async lockReservation(manager: EntityManager, id: string): Promise<Reservation> {
    const reservation = await manager
      .getRepository(Reservation)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!reservation) throw new NotFoundException(`Reserva ${id} no existe`);
    return reservation;
  }

  /** Bloquea las habitaciones en orden de id (evita interbloqueos entre operaciones simultáneas). */
  private async lockRooms(manager: EntityManager, ids: string[]): Promise<Room[]> {
    const repo = manager.getRepository(Room);
    const rooms: Room[] = [];
    for (const id of [...ids].sort()) {
      const room = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!room) throw new NotFoundException(`Habitación ${id} no existe`);
      rooms.push(room);
    }
    return rooms;
  }

  private assertStatus(reservation: Reservation, expected: ReservationStatus, action: string): void {
    if (reservation.status !== expected) {
      throw new ConflictException(
        `Para ${action}, la reserva ${reservation.code} debe estar ${expected} (hoy está ${reservation.status})`,
      );
    }
  }

  private assertRoomAvailable(room: Room): void {
    if (room.status !== RoomStatus.AVAILABLE) {
      throw new ConflictException(
        `La habitación ${room.number} no está disponible (estado: ${room.status})`,
      );
    }
  }
}
