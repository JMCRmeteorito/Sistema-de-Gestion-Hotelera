import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoomType } from './room-type.entity';
import { CreateRoomTypeDto } from './dto/create-room-type.dto';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto';

@Injectable()
export class RoomTypesService {
  constructor(
    @InjectRepository(RoomType) private readonly repo: Repository<RoomType>,
  ) {}

  async create(dto: CreateRoomTypeDto): Promise<RoomType> {
    await this.assertNameFree(dto.name);
    return this.repo.save(
      this.repo.create({
        name: dto.name,
        description: dto.description,
        capacity: dto.capacity,
        basePrice: dto.basePrice,
        amenities: dto.amenities ?? [],
        images: dto.images ?? [],
      }),
    );
  }

  findAll(): Promise<RoomType[]> {
    return this.repo.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<RoomType> {
    const type = await this.repo.findOneBy({ id });
    if (!type) throw new NotFoundException(`Tipo de habitación ${id} no existe`);
    return type;
  }

  async update(id: string, dto: UpdateRoomTypeDto): Promise<RoomType> {
    const type = await this.findOne(id);
    if (dto.name && dto.name !== type.name) await this.assertNameFree(dto.name);
    Object.assign(type, dto);
    return this.repo.save(type);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  private async assertNameFree(name: string): Promise<void> {
    if (await this.repo.existsBy({ name })) {
      throw new ConflictException(`El tipo de habitación "${name}" ya existe`);
    }
  }
}
