import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import {
  buildReceptionFixture,
  guestUser,
  NOON,
  otherGuest,
  staff,
} from '../testing/reception-fixture';
import { RoomChange } from './room-change.entity';

describe('AccountService', () => {
  it('arma la cuenta parcial con hospedaje, consumos y total', async () => {
    const f = await buildReceptionFixture();
    const stay = await f.reserve({ status: ReservationStatus.CHECKED_IN });
    const charges = f.db.repo(ReservationCharge);
    const base = { reservationId: stay.id, quantity: 1, createdAt: new Date('2026-12-10T10:00:00Z') };
    await charges.save(charges.create({ ...base, description: 'Agua', unitPrice: 3000, amount: 3000 }));
    await charges.save(charges.create({ ...base, description: 'Cerveza', quantity: 2, unitPrice: 7000, amount: 14000 }));

    const account = await f.accounts.build(stay.id, staff, NOON);

    expect(account).toMatchObject({
      reservationCode: stay.code,
      provisional: true,
      guestName: 'Ana Prueba',
      room: { number: '101', typeName: 'Sencilla' },
      nights: 3,
      issuedAt: NOON.toISOString(),
    });
    expect(account.lodging.lines).toEqual([
      { description: 'Hospedaje (3 noches)', quantity: 3, unitPrice: 100000, amount: 300000 },
    ]);
    expect(account.consumption.subtotal).toBe(17000);
    expect(account.consumption.lines.map((l) => l.description)).toEqual(['Agua', 'Cerveza']);
    expect(account.total).toBe(317000);
  });

  it('incluye el recargo de temporada alta y usa el singular con una noche', async () => {
    const f = await buildReceptionFixture();
    const stay = await f.reserve({
      status: ReservationStatus.COMPLETED,
      checkOut: '2026-12-11',
      baseAmount: 100000,
      surchargeAmount: 25000,
      totalAmount: 125000,
      guestName: null,
    });

    const account = await f.accounts.build(stay.id, staff);

    expect(account.provisional).toBe(false);
    expect(account.guestName).toBe('Huésped');
    expect(account.lodging.lines.map((l) => l.description)).toEqual([
      'Hospedaje (1 noche)',
      'Recargo de temporada alta (25 %)',
    ]);
    expect(account.lodging.subtotal).toBe(125000);
    expect(account.total).toBe(125000);
    expect(account.consumption).toEqual({ lines: [], subtotal: 0 });
  });

  it('lista los cambios de habitación en orden cronológico', async () => {
    const f = await buildReceptionFixture();
    const stay = await f.reserve({ status: ReservationStatus.CHECKED_IN });
    const changes = f.db.repo(RoomChange);
    const base = { reservationId: stay.id, oldRoomStatus: 'EN_LIMPIEZA' };
    await changes.save(changes.create({ ...base, fromRoomNumber: '102', toRoomNumber: '201', reason: null, changedAt: new Date('2026-12-11') }));
    await changes.save(changes.create({ ...base, fromRoomNumber: '101', toRoomNumber: '102', reason: 'Ruido', changedAt: new Date('2026-12-10') }));

    const { roomChanges } = await f.accounts.build(stay.id, staff);

    expect(roomChanges.map((c) => `${c.fromRoom}>${c.toRoom}`)).toEqual(['101>102', '102>201']);
    expect(roomChanges.map((c) => c.reason)).toEqual(['Ruido', null]);
  });

  it('solo está disponible para estadías en curso o finalizadas', async () => {
    const f = await buildReceptionFixture();
    const confirmed = await f.reserve();
    await expect(f.accounts.build(confirmed.id, staff)).rejects.toThrow(ConflictException);
  });

  it('un huésped ve su cuenta pero no la de otro; la reserva debe existir', async () => {
    const f = await buildReceptionFixture();
    const stay = await f.reserve({ status: ReservationStatus.CHECKED_IN });

    await expect(f.accounts.build(stay.id, guestUser)).resolves.toBeDefined();
    await expect(f.accounts.build(stay.id, otherGuest)).rejects.toThrow(ForbiddenException);
    await expect(
      f.accounts.build('00000000-0000-4000-8000-000000000000', staff),
    ).rejects.toThrow(NotFoundException);
  });
});
