import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { buildSuppliesFixture } from '../testing/supplies-fixture';
import { SupplyCategory } from './supply-category.enum';
import { SupplyItemsService } from './supply-items.service';

describe('SupplyItemsService', () => {
  let service: SupplyItemsService;

  beforeEach(async () => {
    const { module } = await buildSuppliesFixture();
    service = module.get(SupplyItemsService);
  });

  it('crea artículos de minibar con su precio', async () => {
    const item = await service.create({
      name: 'Gaseosa',
      category: SupplyCategory.MINIBAR,
      unitPrice: 4500,
    });
    expect(item.unitPrice).toBe(4500);
  });

  it('exige precio mayor a 0 para el minibar', async () => {
    await expect(
      service.create({ name: 'Cerveza', category: SupplyCategory.MINIBAR }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create({ name: 'Cerveza', category: SupplyCategory.MINIBAR, unitPrice: 0 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('fuerza precio 0 en toallas y kits aunque se envíe uno', async () => {
    const kit = await service.create({ name: 'Kit dental', category: SupplyCategory.KITS, unitPrice: 999 });
    expect(kit.unitPrice).toBe(0);
  });

  it('rechaza nombres duplicados al crear y al renombrar', async () => {
    await expect(
      service.create({ name: 'Toalla de baño', category: SupplyCategory.TOWELS }),
    ).rejects.toThrow(ConflictException);
    const kit = await service.create({ name: 'Kit', category: SupplyCategory.KITS });
    await expect(service.update(kit.id, { name: 'Agua 500 ml' })).rejects.toThrow(ConflictException);
  });

  it('lista, busca y lanza 404 si no existe', async () => {
    expect((await service.findAll()).length).toBeGreaterThanOrEqual(2);
    await expect(service.findOne('no-existe')).rejects.toThrow(NotFoundException);
  });

  it('actualiza precio y nombre del minibar', async () => {
    const [water] = (await service.findAll()).filter((i) => i.name === 'Agua 500 ml');
    expect((await service.update(water.id, { unitPrice: 3500 })).unitPrice).toBe(3500);
    expect((await service.update(water.id, { name: 'Agua 500 ml' })).name).toBe('Agua 500 ml');
    expect((await service.update(water.id, { name: 'Agua grande' })).name).toBe('Agua grande');
  });

  it('no permite pasar a minibar sin precio, y al salir de minibar el precio vuelve a 0', async () => {
    const kit = await service.create({ name: 'Kit', category: SupplyCategory.KITS });
    await expect(service.update(kit.id, { category: SupplyCategory.MINIBAR })).rejects.toThrow(
      BadRequestException,
    );
    const asMinibar = await service.update(kit.id, {
      category: SupplyCategory.MINIBAR,
      unitPrice: 2000,
    });
    expect(asMinibar.unitPrice).toBe(2000);
    expect((await service.update(kit.id, { category: SupplyCategory.KITS })).unitPrice).toBe(0);
  });
});
