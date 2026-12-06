import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Room } from './room.entity';
import { RoomStatus } from './room-status.enum';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RoomTypesService } from '../room-types/room-types.service';

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Room) private readonly repo: Repository<Room>,
    private readonly types: RoomTypesService,
  ) {}

  async create(dto: CreateRoomDto): Promise<Room> {
    await this.types.findOne(dto.typeId); // lanza 404 si el tipo no existe
    await this.assertNumberFree(dto.number);
    return this.repo.save(
      this.repo.create({
        number: dto.number,
        floor: dto.floor,
        typeId: dto.typeId,
        status: dto.status ?? RoomStatus.AVAILABLE,
      }),
    );
  }

  findAll(filter: { status?: RoomStatus; typeId?: string } = {}): Promise<Room[]> {
    return this.repo.find({
      where: { status: filter.status, typeId: filter.typeId },
      order: { number: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Room> {
    const room = await this.repo.findOneBy({ id });
    if (!room) throw new NotFoundException(`Habitación ${id} no existe`);
    return room;
  }

  async update(id: string, dto: UpdateRoomDto): Promise<Room> {
    const room = await this.findOne(id);
    if (dto.typeId) await this.types.findOne(dto.typeId);
    if (dto.number && dto.number !== room.number) await this.assertNumberFree(dto.number);
    Object.assign(room, dto);
    return this.repo.save(room);
  }

  async updateStatus(id: string, status: RoomStatus): Promise<Room> {
    const room = await this.findOne(id);
    room.status = status;
    return this.repo.save(room);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  countByType(typeId: string): Promise<number> {
    return this.repo.countBy({ typeId });
  }

  private async assertNumberFree(number: string): Promise<void> {
    if (await this.repo.existsBy({ number })) {
      throw new ConflictException(`La habitación ${number} ya existe`);
    }
  }
}
