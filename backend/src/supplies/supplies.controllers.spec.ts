import { actor, buildSuppliesFixture } from '../testing/supplies-fixture';
import { ReservationChargesController } from './reservation-charges.controller';
import { RoomSuppliesController, SupplyAlertsController } from './room-supplies.controller';
import { SupplyCategory } from './supply-category.enum';
import { SupplyItemsController } from './supply-items.controller';

describe('Controladores de dotación', () => {
  it('SupplyItemsController: crea, lista y actualiza artículos', async () => {
    const f = await buildSuppliesFixture([], [SupplyItemsController]);
    const controller = f.module.get(SupplyItemsController);

    const item = await controller.create({ name: 'Kit', category: SupplyCategory.KITS });
    expect(await controller.findAll()).toHaveLength(3);
    expect((await controller.update(item.id, { name: 'Kit de costura' })).name).toBe('Kit de costura');
  });

  it('RoomSuppliesController + alertas + cuenta: flujo completo de minibar', async () => {
    const f = await buildSuppliesFixture(
      [],
      [RoomSuppliesController, SupplyAlertsController, ReservationChargesController],
    );
    const supplies = f.module.get(RoomSuppliesController);
    const alerts = f.module.get(SupplyAlertsController);
    const charges = f.module.get(ReservationChargesController);
    const stay = await f.startStay();

    await supplies.setStock(f.room.id, f.water.id, { quantity: 3, minQuantity: 2 });
    expect(await supplies.list(f.room.id)).toHaveLength(1);

    const { stock, charge } = await supplies.consume(f.room.id, f.water.id, { quantity: 2 }, actor);
    expect(stock).toMatchObject({ quantity: 1, low: true });
    expect(charge?.amount).toBe(6000);
    expect(await alerts.lowStock()).toHaveLength(1);

    expect((await supplies.restock(f.room.id, f.water.id, { quantity: 5 })).quantity).toBe(6);
    expect(await alerts.lowStock()).toHaveLength(0);

    const account = await charges.list(stay.id);
    expect(account.consumptionTotal).toBe(6000);
  });
});
