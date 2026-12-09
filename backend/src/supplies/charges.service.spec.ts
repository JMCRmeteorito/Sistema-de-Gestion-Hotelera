import { NotFoundException } from '@nestjs/common';
import { buildSuppliesFixture } from '../testing/supplies-fixture';
import { ChargesService } from './charges.service';
import { ReservationCharge } from './reservation-charge.entity';

describe('ChargesService', () => {
  it('devuelve los cargos de la estadía en orden cronológico con su total', async () => {
    const f = await buildSuppliesFixture();
    const service = f.module.get(ChargesService);
    const stay = await f.startStay();
    const repo = f.db.repo(ReservationCharge);
    const base = { reservationId: stay.id, itemId: f.water.id, quantity: 1, unitPrice: 3000 };

    await repo.save(repo.create({ ...base, description: 'segundo', amount: 3000.1, createdAt: new Date('2026-12-02') }));
    await repo.save(repo.create({ ...base, description: 'primero', amount: 4500.2, createdAt: new Date('2026-12-01') }));
    await repo.save(repo.create({ ...base, reservationId: 'otra-reserva', description: 'ajeno', amount: 999, createdAt: new Date() }));

    const result = await service.listForReservation(stay.id);
    expect(result.reservationCode).toBe('BAH-1');
    expect(result.charges.map((c) => c.description)).toEqual(['primero', 'segundo']);
    expect(result.consumptionTotal).toBe(7500.3);
  });

  it('devuelve total 0 si no hay consumos', async () => {
    const f = await buildSuppliesFixture();
    const stay = await f.startStay();
    const result = await f.module.get(ChargesService).listForReservation(stay.id);
    expect(result).toMatchObject({ charges: [], consumptionTotal: 0 });
  });

  it('lanza 404 si la reserva no existe', async () => {
    const f = await buildSuppliesFixture();
    await expect(f.module.get(ChargesService).listForReservation('no-existe')).rejects.toThrow(
      NotFoundException,
    );
  });
});
