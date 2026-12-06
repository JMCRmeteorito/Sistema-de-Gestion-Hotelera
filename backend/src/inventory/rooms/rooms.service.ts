import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Room } from './room.entity';
import { RoomStatus } from './room-status.enum';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RoomTypesService } from '../room-types/room-types.service';

@Injectable()
export class RoomsService {
  private readonly items = new Map<string, Room>();

  constructor(private readonly types: RoomTypesService) {}

  create(dto: CreateRoomDto): Room {
    this.types.findOne(dto.typeId); // lanza 404 si el tipo no existe
    this.assertNumberFree(dto.number);
    const room: Room = {
      id: randomUUID(),
      number: dto.number,
      floor: dto.floor,
      typeId: dto.typeId,
      status: dto.status ?? RoomStatus.AVAILABLE,
    };
    this.items.set(room.id, room);
    return room;
  }

  findAll(filter: { status?: RoomStatus; typeId?: string } = {}): Room[] {
    return [...this.items.values()].filter(
      (r) =>
        (!filter.status || r.status === filter.status) &&
        (!filter.typeId || r.typeId === filter.typeId),
    );
  }

  findOne(id: string): Room {
    const room = this.items.get(id);
    if (!room) throw new NotFoundException(`Habitación ${id} no existe`);
    return room;
  }

  update(id: string, dto: UpdateRoomDto): Room {
    const room = this.findOne(id);
    if (dto.typeId) this.types.findOne(dto.typeId);
    if (dto.number && dto.number !== room.number) this.assertNumberFree(dto.number);
    Object.assign(room, dto);
    return room;
  }

  updateStatus(id: string, status: RoomStatus): Room {
    const room = this.findOne(id);
    room.status = status;
    return room;
  }

  remove(id: string): void {
    this.findOne(id);
    this.items.delete(id);
  }

  countByType(typeId: string): number {
    return this.findAll({ typeId }).length;
  }

  private assertNumberFree(number: string): void {
    const taken = [...this.items.values()].some((r) => r.number === number);
    if (taken) throw new ConflictException(`La habitación ${number} ya existe`);
  }
}