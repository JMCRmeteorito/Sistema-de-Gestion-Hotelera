import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { Room } from '../inventory/rooms/room.entity';
import { actor, buildSuppliesFixture } from '../testing/supplies-fixture';
import { ReservationCharge } from './reservation-charge.entity';
import { RoomSuppliesService } from './room-supplies.service';
import { RoomSupply } from './room-supply.entity';
import { SupplyCategory } from './supply-category.enum';

type Fixture = Awaited<ReturnType<typeof buildSuppliesFixture>>;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('RoomSuppliesService', () => {
  let f: Fixture;
  let service: RoomSuppliesService;
  let warnSpy: jest.SpyInstance;

  beforeEach(async () => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    f = await buildSuppliesFixture();
    service = f.module.get(RoomSuppliesService);
  });

  afterEach(() => jest.restoreAllMocks());

  const stockOf = async (itemId: string) =>
    (await f.db.repo(RoomSupply).findOne({ where: { roomId: f.room.id, itemId } }))?.quantity;

  describe('existencias', () => {
    it('lista solo los artículos con existencias en la habitación', async () => {
      await service.setStock(f.room.id, f.water.id, { quantity: 4, minQuantity: 2 });
      const levels = await service.listForRoom(f.room.id);
      expect(levels).toHaveLength(1);
      expect(levels[0]).toMatchObject({ itemName: 'Agua 500 ml', quantity: 4, low: false });
    });

    it('lanza 404 si la habitación o el artículo no existen', async () => {
      await expect(service.listForRoom(UNKNOWN_ID)).rejects.toThrow(NotFoundException);
      await expect(
        service.setStock(f.room.id, UNKNOWN_ID, { quantity: 1 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('crea el registro con umbral 0 por defecto y luego lo actualiza conservando el umbral', async () => {
      const created = await service.setStock(f.room.id, f.towel.id, { quantity: 6 });
      expect(created).toMatchObject({ quantity: 6, minQuantity: 0 });

      await service.setStock(f.room.id, f.towel.id, { quantity: 6, minQuantity: 3 });
      const kept = await service.setStock(f.room.id, f.towel.id, { quantity: 2 });
      expect(kept).toMatchObject({ quantity: 2, minQuantity: 3, low: true });
    });

    it('repone unidades y devuelve el nuevo total', async () => {
      await service.setStock(f.room.id, f.water.id, { quantity: 1, minQuantity: 2 });
      const level = await service.restock(f.room.id, f.water.id, 9);
      expect(level).toMatchObject({ quantity: 10, low: false });
      expect(await stockOf(f.water.id)).toBe(10);
    });

    it('no repone si la habitación no tiene registro del artículo', async () => {
      await expect(service.restock(f.room.id, f.water.id, 1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('consumo', () => {
    beforeEach(async () => {
      await service.setStock(f.room.id, f.towel.id, { quantity: 4, minQuantity: 2 });
      await service.setStock(f.room.id, f.water.id, { quantity: 4, minQuantity: 2 });
    });

    it('descuenta toallas y kits sin generar cargo ni exigir estadía', async () => {
      const result = await service.consume(f.room.id, f.towel.id, 1, actor);
      expect(result.charge).toBeNull();
      expect(result.stock.quantity).toBe(3);
      expect(await f.db.repo(ReservationCharge).find()).toHaveLength(0);
    });

    it('descuenta el minibar y lo carga a la estadía en curso', async () => {
      const stay = await f.startStay();
      const { stock, charge } = await service.consume(f.room.id, f.water.id, 2, actor);

      expect(stock.quantity).toBe(2);
      expect(charge).toMatchObject({
        reservationId: stay.id,
        itemId: f.water.id,
        description: 'Agua 500 ml',
        quantity: 2,
        unitPrice: 3000,
        amount: 6000,
        createdBy: actor.id,
      });
    });

    it('redondea el importe a 2 decimales', async () => {
      await f.startStay();
      await f.items.update(f.water.id, { unitPrice: 3333.33 });
      const { charge } = await service.consume(f.room.id, f.water.id, 3, actor);
      expect(charge?.amount).toBe(9999.99);
    });

    it('rechaza el minibar sin estadía en curso y no toca el stock', async () => {
      await expect(service.consume(f.room.id, f.water.id, 1, actor)).rejects.toThrow(
        'estadía en curso',
      );
      expect(await stockOf(f.water.id)).toBe(4);
      expect(await f.db.repo(ReservationCharge).find()).toHaveLength(0);
    });

    it('rechaza consumos mayores a las existencias y no genera cargos', async () => {
      await f.startStay();
      await expect(service.consume(f.room.id, f.water.id, 5, actor)).rejects.toThrow(
        ConflictException,
      );
      expect(await stockOf(f.water.id)).toBe(4);
      expect(await f.db.repo(ReservationCharge).find()).toHaveLength(0);
    });

    it('lanza 404 si la habitación no tiene registro del artículo', async () => {
      const kit = await f.items.create({ name: 'Kit de aseo', category: SupplyCategory.KITS });
      await expect(service.consume(f.room.id, kit.id, 1, actor)).rejects.toThrow(NotFoundException);
      await expect(service.consume(UNKNOWN_ID, f.towel.id, 1, actor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('registra una alerta estructurada cuando el stock queda en el umbral o por debajo', async () => {
      const ok = await service.consume(f.room.id, f.towel.id, 1, actor); // 3 > 2
      expect(ok.stock.low).toBe(false);
      expect(warnSpy).not.toHaveBeenCalled();

      const low = await service.consume(f.room.id, f.towel.id, 1, actor); // 2 <= 2
      expect(low.stock.low).toBe(true);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'low_stock', item: 'Toalla de baño', quantity: 2 }),
      );
    });
  });

  describe('alertas de existencias bajas', () => {
    it('lista habitaciones y artículos en o bajo el umbral, ordenados', async () => {
      const room2 = await f.rooms.create({ number: '20', floor: 2, typeId: f.type.id });
      await service.setStock(f.room.id, f.towel.id, { quantity: 5, minQuantity: 2 }); // ok
      await service.setStock(f.room.id, f.water.id, { quantity: 2, minQuantity: 2 }); // bajo
      await service.setStock(room2.id, f.water.id, { quantity: 0, minQuantity: 1 }); // bajo
      await service.setStock(room2.id, f.towel.id, { quantity: 1, minQuantity: 1 }); // bajo

      const alerts = await service.lowStock();
      expect(alerts.map((a) => `${a.roomNumber}:${a.itemName}`)).toEqual([
        '20:Agua 500 ml',
        '20:Toalla de baño',
        '101:Agua 500 ml',
      ]);
    });

    it('ignora registros de habitaciones que ya no existen', async () => {
      await service.setStock(f.room.id, f.water.id, { quantity: 0, minQuantity: 1 });
      await f.db.repo(Room).delete(f.room.id);
      expect(await service.lowStock()).toEqual([]);
    });
  });
});
