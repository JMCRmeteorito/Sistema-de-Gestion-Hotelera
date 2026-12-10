import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import {
  type AvailableRoomItem,
  type AvailableRoomsResult,
  type CalendarCellState,
  type CalendarDayCell,
  type CalendarRoomRow,
  type DailyOccupancySummary,
  type MonthlyOccupancyCalendar,
} from './availability.types';
import { MonthlyCalendarQueryDto } from './dto/monthly-calendar-query.dto';
import { QueryAvailableRoomsDto } from './dto/query-available-rooms.dto';
import { hotelToday } from '../common/hotel-date';

const MS_PER_DAY = 86_400_000;

const BLOCKING_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.CHECKED_IN,
]);

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly roomsService: RoomsService,
    private readonly roomTypesService: RoomTypesService,
    @InjectRepository(Reservation)
    private readonly reservationsRepo: Repository<Reservation>,
  ) {}

  async findAvailableRooms(query: QueryAvailableRoomsDto): Promise<AvailableRoomsResult> {
    const checkIn = this.normalizeIsoDate(query.checkIn, 'checkIn');
    const checkOut = this.normalizeIsoDate(query.checkOut, 'checkOut');
    const nights = this.calculateNights(checkIn, checkOut);
    const todayIso = hotelToday();

    const [rooms, roomTypes, reservations] = await Promise.all([
      this.roomsService.findAll({ typeId: query.typeId }),
      this.roomTypesService.findAll(),
      this.reservationsRepo.find(),
    ]);

    const typesById = new Map<string, RoomType>(roomTypes.map((type) => [type.id, type]));
    const blockingByRoom = this.groupReservationsByRoom(
      reservations.filter(
        (res) =>
          BLOCKING_STATUSES.has(res.status) &&
          this.rangesOverlap(res.checkIn, res.checkOut, checkIn, checkOut),
      ),
    );

    const availableRooms: AvailableRoomItem[] = [];

    for (const room of rooms) {
      if (room.status === RoomStatus.MAINTENANCE) continue;
      if (room.status === RoomStatus.OCCUPIED && checkIn <= todayIso) continue;

      const roomType = typesById.get(room.typeId);
      if (!roomType) continue;
      if (query.guests !== undefined && roomType.capacity < query.guests) continue;
      if ((blockingByRoom.get(room.id)?.length ?? 0) > 0) continue;

      availableRooms.push(this.toAvailableRoomItem(room, roomType, nights));
    }

    availableRooms.sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number));

    return {
      checkIn,
      checkOut,
      nights,
      totalAvailable: availableRooms.length,
      rooms: availableRooms,
    };
  }

  async getMonthlyCalendar(query: MonthlyCalendarQueryDto): Promise<MonthlyOccupancyCalendar> {
    const days = this.buildMonthDays(query.year, query.month);
    const monthStart = days[0];
    const nextMonthStart = this.getNextMonthStart(query.year, query.month);

    const [allRooms, roomTypes, reservations] = await Promise.all([
      this.roomsService.findAll({ typeId: query.typeId }),
      this.roomTypesService.findAll(),
      this.reservationsRepo.find(),
    ]);

    const typesById = new Map<string, RoomType>(roomTypes.map((type) => [type.id, type]));
    const filteredRooms = allRooms
      .filter((room) => query.floor === undefined || room.floor === query.floor)
      .sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number));

    const monthReservations = this.groupReservationsByRoom(
      reservations.filter(
        (res) =>
          res.status !== ReservationStatus.CANCELLED &&
          this.rangesOverlap(res.checkIn, res.checkOut, monthStart, nextMonthStart),
      ),
    );

    const dailyCounters: DailyOccupancySummary[] = days.map((date) => ({
      date,
      occupied: 0,
      maintenance: 0,
      available: 0,
    }));

    let occupiedRoomNights = 0;
    let maintenanceRoomNights = 0;

    const roomRows: CalendarRoomRow[] = [];

    for (const room of filteredRooms) {
      const roomType = typesById.get(room.typeId);
      if (!roomType) continue;

      const roomReservations = monthReservations.get(room.id) ?? [];
      const cells: CalendarDayCell[] = [];

      for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
        const date = days[dayIndex];
        const cell = this.buildDayCell(date, room, roomReservations);
        cells.push(cell);

        if (cell.state === 'LIBRE') {
          dailyCounters[dayIndex].available++;
        } else if (cell.state === 'MANTENIMIENTO') {
          dailyCounters[dayIndex].maintenance++;
          maintenanceRoomNights++;
        } else {
          dailyCounters[dayIndex].occupied++;
          occupiedRoomNights++;
        }
      }

      roomRows.push({
        id: room.id,
        number: room.number,
        floor: room.floor,
        status: room.status,
        typeId: roomType.id,
        typeName: roomType.name,
        capacity: roomType.capacity,
        basePrice: roomType.basePrice,
        cells,
      });
    }

    const totalRooms = roomRows.length;
    const totalRoomNights = totalRooms * days.length;
    const availableRoomNights = totalRoomNights - occupiedRoomNights - maintenanceRoomNights;
    const occupancyRate =
      totalRoomNights === 0
        ? 0
        : Math.round((occupiedRoomNights / totalRoomNights) * 10000) / 100;

    return {
      year: query.year,
      month: query.month,
      days,
      summary: {
        totalRooms,
        daysInMonth: days.length,
        totalRoomNights,
        occupiedRoomNights,
        maintenanceRoomNights,
        availableRoomNights,
        occupancyRate,
      },
      dailySummary: dailyCounters,
      rooms: roomRows,
    };
  }

  private buildDayCell(
    date: string,
    room: Room,
    roomReservations: Reservation[],
  ): CalendarDayCell {
    const active = roomReservations.find(
      (res) => this.normalizeIsoDate(res.checkIn, 'checkIn') <= date &&
        date < this.normalizeIsoDate(res.checkOut, 'checkOut'),
    );

    if (active) {
      return {
        date,
        state: active.status as CalendarCellState,
        reservationId: active.id,
        reservationCode: active.code,
        guestName: active.guestName ?? null,
      };
    }

    if (room.status === RoomStatus.MAINTENANCE) {
      return { date, state: 'MANTENIMIENTO' };
    }

    return { date, state: 'LIBRE' };
  }

  private groupReservationsByRoom(reservations: Reservation[]): Map<string, Reservation[]> {
    const grouped = new Map<string, Reservation[]>();
    for (const reservation of reservations) {
      const list = grouped.get(reservation.roomId) ?? [];
      list.push(reservation);
      grouped.set(reservation.roomId, list);
    }
    return grouped;
  }

  private toAvailableRoomItem(
    room: Room,
    roomType: RoomType,
    nights: number,
  ): AvailableRoomItem {
    return {
      id: room.id,
      number: room.number,
      floor: room.floor,
      status: room.status,
      typeId: roomType.id,
      typeName: roomType.name,
      description: roomType.description ?? undefined,
      capacity: roomType.capacity,
      basePrice: roomType.basePrice,
      amenities: roomType.amenities ?? [],
      images: roomType.images ?? [],
      nights,
      estimatedBaseTotal: Math.round(nights * roomType.basePrice * 100) / 100,
    };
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

  private buildMonthDays(year: number, month: number): string[] {
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const paddedMonth = String(month).padStart(2, '0');
    return Array.from({ length: totalDays }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      return `${year}-${paddedMonth}-${day}`;
    });
  }

  private getNextMonthStart(year: number, month: number): string {
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  }
}
