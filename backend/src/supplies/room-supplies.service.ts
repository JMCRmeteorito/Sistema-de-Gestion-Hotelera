import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { SetStockDto } from './dto/set-stock.dto';
import { ReservationCharge } from './reservation-charge.entity';
import { RoomSupply } from './room-supply.entity';
import { SupplyCategory } from './supply-category.enum';
import { SupplyItem } from './supply-item.entity';
import { SupplyItemsService } from './supply-items.service';

export interface StockLevel {
  roomId: string;
  itemId: string;
  itemName: string;
  category: SupplyCategory;
  quantity: number;
  minQuantity: number;
  /** true cuando quantity <= minQuantity (alerta de existencias bajas). */
  low: boolean;
}

export interface LowStockAlert extends StockLevel {
  roomNumber: string;
}

export interface ConsumeResult {
  stock: StockLevel;
  /** Solo hay cargo cuando el artículo es de minibar. */
  charge: ReservationCharge | null;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class RoomSuppliesService {
  private readonly logger = new Logger(RoomSuppliesService.name);

  constructor(
    @InjectRepository(RoomSupply) private readonly repo: Repository<RoomSupply>,
    private readonly items: SupplyItemsService,
    private readonly rooms: RoomsService,
    private readonly dataSource: DataSource,
  ) {}

  /** Existencias de una habitación (solo artículos que tienen registro de stock en ella). */
  async listForRoom(roomId: string): Promise<StockLevel[]> {
    await this.rooms.findOne(roomId);
    const rows = await this.repo.find({ where: { roomId } });
    const rowsByItem = new Map(rows.map((row) => [row.itemId, row]));

    return (await this.items.findAll()).flatMap((item) => {
      const row = rowsByItem.get(item.id);
      return row ? [this.toLevel(row, item)] : [];
    });
  }

  /** Fija las existencias (conteo de inventario). Crea el registro si no existía. */
  async setStock(roomId: string, itemId: string, dto: SetStockDto): Promise<StockLevel> {
    await this.rooms.findOne(roomId);
    const item = await this.items.findOne(itemId);

    const existing = await this.repo.findOneBy({ roomId, itemId });
    const supply = existing ?? this.repo.create({ roomId, itemId, minQuantity: 0 });
    supply.quantity = dto.quantity;
    supply.minQuantity = dto.minQuantity ?? supply.minQuantity;

    return this.toLevel(await this.repo.save(supply), item);
  }

  /** Suma unidades de forma atómica (UPDATE quantity = quantity + n), segura ante concurrencia. */
  async restock(roomId: string, itemId: string, quantity: number): Promise<StockLevel> {
    await this.rooms.findOne(roomId);
    const item = await this.items.findOne(itemId);
    const supply = await this.findSupply(roomId, itemId, item.name);

    await this.repo.increment({ id: supply.id }, 'quantity', quantity);
    return this.toLevel(
      {
        roomId,
        itemId,
        minQuantity: supply.minQuantity,
        quantity: supply.quantity + quantity,
      },
      item,
    );
  }

  /**
   * Descuenta existencias. Si el artículo es de minibar, carga el consumo a la cuenta de la
   * estadía en curso. Todo ocurre en una transacción con la fila bloqueada, así dos consumos
   * simultáneos no pueden dejar el stock en negativo ni cargar de más.
   */
  async consume(
    roomId: string,
    itemId: string,
    quantity: number,
    actor: AuthUser,
  ): Promise<ConsumeResult> {
    await this.rooms.findOne(roomId);
    const item = await this.items.findOne(itemId);

    const { supply, charge } = await this.dataSource.transaction(async (manager) => {
      const supply = await manager
        .getRepository(RoomSupply)
        .findOne({ where: { roomId, itemId }, lock: { mode: 'pessimistic_write' } });
      if (!supply) throw this.missingSupply(item.name);
      if (supply.quantity < quantity) {
        throw new ConflictException(
          `Existencias insuficientes de ${item.name}: quedan ${supply.quantity}`,
        );
      }

      let charge: ReservationCharge | null = null;
      if (item.category === SupplyCategory.MINIBAR) {
        const stay = await manager
          .getRepository(Reservation)
          .findOneBy({ roomId, status: ReservationStatus.CHECKED_IN });
        if (!stay) {
          throw new ConflictException(
            'La habitación no tiene una estadía en curso a la que cargar el consumo',
          );
        }
        const charges = manager.getRepository(ReservationCharge);
        charge = await charges.save(
          charges.create({
            reservationId: stay.id,
            itemId: item.id,
            description: item.name,
            quantity,
            unitPrice: item.unitPrice,
            amount: roundMoney(item.unitPrice * quantity),
            createdBy: actor.id,
          }),
        );
      }

      supply.quantity -= quantity;
      await manager.getRepository(RoomSupply).save(supply);
      return { supply, charge };
    });

    const stock = this.toLevel(supply, item);
    if (stock.low) {
      this.logger.warn({
        event: 'low_stock',
        roomId,
        item: item.name,
        quantity: stock.quantity,
        minQuantity: stock.minQuantity,
      });
    }
    return { stock, charge };
  }

  /** Alerta de existencias bajas en todo el hotel, ordenada por habitación y artículo. */
  async lowStock(): Promise<LowStockAlert[]> {
    const low = (await this.repo.find()).filter((row) => row.quantity <= row.minQuantity);
    const itemsById = new Map((await this.items.findAll()).map((item) => [item.id, item]));
    const roomsById = new Map((await this.rooms.findAll()).map((room) => [room.id, room]));

    return low
      .flatMap((row) => {
        const item = itemsById.get(row.itemId);
        const room = roomsById.get(row.roomId);
        return item && room ? [{ ...this.toLevel(row, item), roomNumber: room.number }] : [];
      })
      .sort(
        (a, b) =>
          a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }) ||
          a.itemName.localeCompare(b.itemName),
      );
  }

  private async findSupply(roomId: string, itemId: string, itemName: string): Promise<RoomSupply> {
    const supply = await this.repo.findOneBy({ roomId, itemId });
    if (!supply) throw this.missingSupply(itemName);
    return supply;
  }

  private missingSupply(itemName: string): NotFoundException {
    return new NotFoundException(`La habitación no tiene existencias registradas de ${itemName}`);
  }

  private toLevel(
    supply: Pick<RoomSupply, 'roomId' | 'itemId' | 'quantity' | 'minQuantity'>,
    item: SupplyItem,
  ): StockLevel {
    return {
      roomId: supply.roomId,
      itemId: supply.itemId,
      itemName: item.name,
      category: item.category,
      quantity: supply.quantity,
      minQuantity: supply.minQuantity,
      low: supply.quantity <= supply.minQuantity,
    };
  }
}
