import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RoomType } from './room-type.entity';
import { CreateRoomTypeDto } from './dto/create-room-type.dto';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto';

@Injectable()
export class RoomTypesService {
  private readonly items = new Map<string, RoomType>();

  create(dto: CreateRoomTypeDto): RoomType {
    const type: RoomType = {
      id: randomUUID(),
      name: dto.name,
      description: dto.description,
      capacity: dto.capacity,
      basePrice: dto.basePrice,
    };
    this.items.set(type.id, type);
    return type;
  }

  findAll(): RoomType[] {
    return [...this.items.values()];
  }

  findOne(id: string): RoomType {
    const type = this.items.get(id);
    if (!type) throw new NotFoundException(`Tipo de habitación ${id} no existe`);
    return type;
  }

  update(id: string, dto: UpdateRoomTypeDto): RoomType {
    const type = this.findOne(id);
    Object.assign(type, dto);
    return type;
  }

  remove(id: string): void {
    this.findOne(id);
    this.items.delete(id);
  }
}