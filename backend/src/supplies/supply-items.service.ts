import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateSupplyItemDto } from './dto/create-supply-item.dto';
import { UpdateSupplyItemDto } from './dto/update-supply-item.dto';
import { SupplyCategory } from './supply-category.enum';
import { SupplyItem } from './supply-item.entity';

@Injectable()
export class SupplyItemsService {
  constructor(@InjectRepository(SupplyItem) private readonly repo: Repository<SupplyItem>) {}

  async create(dto: CreateSupplyItemDto): Promise<SupplyItem> {
    await this.assertNameFree(dto.name);
    return this.repo.save(
      this.repo.create({
        name: dto.name,
        category: dto.category,
        unitPrice: this.resolvePrice(dto.category, dto.unitPrice),
      }),
    );
  }

  findAll(): Promise<SupplyItem[]> {
    return this.repo.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<SupplyItem> {
    const item = await this.repo.findOneBy({ id });
    if (!item) throw new NotFoundException(`Artículo ${id} no existe`);
    return item;
  }

  async update(id: string, dto: UpdateSupplyItemDto): Promise<SupplyItem> {
    const item = await this.findOne(id);
    if (dto.name && dto.name !== item.name) await this.assertNameFree(dto.name);

    const category = dto.category ?? item.category;
    item.name = dto.name ?? item.name;
    item.category = category;
    item.unitPrice = this.resolvePrice(category, dto.unitPrice ?? item.unitPrice);
    return this.repo.save(item);
  }

  /** Solo el minibar se vende: exige precio > 0. En las demás categorías el precio es 0. */
  private resolvePrice(category: SupplyCategory, unitPrice?: number): number {
    if (category !== SupplyCategory.MINIBAR) return 0;
    if (!unitPrice || unitPrice <= 0) {
      throw new BadRequestException('Los artículos de minibar requieren un precio mayor a 0');
    }
    return unitPrice;
  }

  private async assertNameFree(name: string): Promise<void> {
    if (await this.repo.existsBy({ name })) {
      throw new ConflictException(`El artículo "${name}" ya existe`);
    }
  }
}
