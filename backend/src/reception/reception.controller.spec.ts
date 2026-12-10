import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ROLES_KEY } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { buildReceptionFixture, staff } from '../testing/reception-fixture';
import { ReceptionController } from './reception.controller';

describe('ReceptionController', () => {
  it('recorre check-in, cambio de habitación, cuenta, PDF y check-out', async () => {
    const f = await buildReceptionFixture([ReceptionController]);
    const controller = f.module.get(ReceptionController);
    const res = await f.reserve({ checkIn: '2026-01-01', checkOut: '2099-01-01' });

    // El controlador usa la hora actual: la reserva cubre cualquier "hoy" razonable.
    const checkedIn = await controller.checkIn(res.id, staff);
    expect(checkedIn.status).toBe(ReservationStatus.CHECKED_IN);

    const moved = await controller.changeRoom(res.id, { newRoomId: f.r102.id, reason: 'Prueba' }, staff);
    expect(moved.change.toRoomNumber).toBe('102');
    expect(await f.roomStatus(f.r101.id)).toBe(RoomStatus.CLEANING);

    const account = await controller.account(res.id, staff);
    expect(account.provisional).toBe(true);
    expect(account.roomChanges).toHaveLength(1);

    const headers: Record<string, string> = {};
    const fakeResponse = { set: (h: Record<string, string>) => Object.assign(headers, h) } as unknown as Response;
    const file = await controller.accountPdf(res.id, staff, fakeResponse);
    expect(file).toBeInstanceOf(StreamableFile);
    expect(headers['Content-Type']).toBe('application/pdf');
    expect(headers['Content-Disposition']).toBe(`attachment; filename="cuenta-${res.code}.pdf"`);

    const out = await controller.checkOut(res.id, staff);
    expect(out.reservation.status).toBe(ReservationStatus.COMPLETED);
    expect(out.account.provisional).toBe(false);
  });

  it('restringe los flujos de recepción al personal y deja la cuenta abierta a su dueño', async () => {
    const roles = (method: keyof ReceptionController) =>
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(ReceptionController.prototype, method)?.value as object,
      ) as Role[] | undefined;

    for (const method of ['checkIn', 'checkOut', 'changeRoom'] as const) {
      expect(roles(method)).toEqual([Role.RECEPTIONIST, Role.ADMIN]);
    }
    expect(roles('account')).toBeUndefined();
    expect(roles('accountPdf')).toBeUndefined();
  });
});
