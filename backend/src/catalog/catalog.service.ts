import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { FilterCatalogDto } from './dto/filter-catalog.dto';

export interface CatalogRoom {
  id: string;
  number: string;
  floor: number;
  status: RoomStatus;
  typeId: string;
  typeName: string;
  description?: string;
  capacity: number;
  basePrice: number;
  amenities: string[];
  images: string[];
}

interface DateRange {
  start: Date;
  end: Date;
}

const BLOCKING_RESERVATION_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.CHECKED_IN,
]);

@Injectable()
export class CatalogService {
  private readonly blockedRanges = new Map<string, DateRange[]>();

  constructor(
    private readonly roomsService: RoomsService,
    private readonly roomTypesService: RoomTypesService,
    @Optional()
    @InjectRepository(Reservation)
    private readonly reservationsRepo?: Repository<Reservation>,
  ) {}

  async findAll(filter: FilterCatalogDto = {}): Promise<CatalogRoom[]> {
    this.validateFilters(filter);

    const candidateRooms = await this.roomsService.findAll({
      status: RoomStatus.AVAILABLE,
      typeId: filter.typeId,
    });

    const typesById = new Map<string, RoomType>(
      (await this.roomTypesService.findAll()).map((type) => [type.id, type]),
    );

    const reservations =
      filter.checkIn && filter.checkOut && this.reservationsRepo
        ? await this.reservationsRepo.find()
        : [];

    const result: CatalogRoom[] = [];

    for (const room of candidateRooms) {
      const roomType = typesById.get(room.typeId);
      if (!roomType) {
        continue;
      }

      if (filter.guests !== undefined && roomType.capacity < filter.guests) {
        continue;
      }

      if (filter.minPrice !== undefined && roomType.basePrice < filter.minPrice) {
        continue;
      }

      if (filter.maxPrice !== undefined && roomType.basePrice > filter.maxPrice) {
        continue;
      }

      if (
        filter.checkIn &&
        filter.checkOut &&
        (!this.isAvailableForDates(room.id, filter.checkIn, filter.checkOut) ||
          this.hasOverlappingReservation(reservations, room.id, filter.checkIn, filter.checkOut))
      ) {
        continue;
      }

      result.push(this.toCatalogRoom(room, roomType));
    }

    return result;
  }

  async findOne(id: string): Promise<CatalogRoom> {
    const room = await this.roomsService.findOne(id);
    const roomType = await this.roomTypesService.findOne(room.typeId);
    return this.toCatalogRoom(room, roomType);
  }

  async registerBlockedRange(roomId: string, checkIn: string, checkOut: string): Promise<void> {
    await this.roomsService.findOne(roomId);
    const range = this.parseValidDateRange(checkIn, checkOut);
    const existing = this.blockedRanges.get(roomId) ?? [];
    existing.push(range);
    this.blockedRanges.set(roomId, existing);
  }

  private validateFilters(filter: FilterCatalogDto): void {
    if (
      filter.minPrice !== undefined &&
      filter.maxPrice !== undefined &&
      filter.minPrice > filter.maxPrice
    ) {
      throw new BadRequestException('minPrice no puede ser mayor que maxPrice');
    }

    if ((filter.checkIn && !filter.checkOut) || (!filter.checkIn && filter.checkOut)) {
      throw new BadRequestException('Debe enviar tanto checkIn como checkOut');
    }

    if (filter.checkIn && filter.checkOut) {
      this.parseValidDateRange(filter.checkIn, filter.checkOut);
    }
  }

  private parseValidDateRange(checkIn: string, checkOut: string): DateRange {
    const start = new Date(checkIn);
    const end = new Date(checkOut);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Rango de fechas inválido: checkOut debe ser posterior a checkIn');
    }

    return { start, end };
  }

  private isAvailableForDates(roomId: string, checkIn: string, checkOut: string): boolean {
    const ranges = this.blockedRanges.get(roomId) ?? [];
    const reqStart = new Date(checkIn);
    const reqEnd = new Date(checkOut);

    return !ranges.some((range) => reqStart < range.end && reqEnd > range.start);
  }

  private hasOverlappingReservation(
    reservations: Reservation[],
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): boolean {
    const reqStart = new Date(checkIn);
    const reqEnd = new Date(checkOut);

    return reservations.some(
      (res) =>
        res.roomId === roomId &&
        BLOCKING_RESERVATION_STATUSES.has(res.status) &&
        reqStart < new Date(res.checkOut) &&
        reqEnd > new Date(res.checkIn),
    );
  }

  private toCatalogRoom(room: Room, roomType: RoomType): CatalogRoom {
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
    };
  }
}