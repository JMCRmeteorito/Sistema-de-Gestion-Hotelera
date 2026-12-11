import { Test } from '@nestjs/testing';
import { Room } from '../inventory/rooms/room.entity';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import { createFakeDatabase } from '../testing/fake-database';
import { AdminService } from './admin.service';

async function buildAdminFixture() {
  const db = createFakeDatabase([Room, Reservation, ReservationCharge]);
  const module = await Test.createTestingModule({
    providers: [AdminService, ...db.providers],
  }).compile();

  const rooms = db.repo(Room);
  for (const number of ['101', '102', '103']) {
    await rooms.save(
      rooms.create({ number, floor: 1, typeId: 'type-1', status: RoomStatus.AVAILABLE }),
    );
  }

  const reservations = db.repo(Reservation);
  const saveReservation = (data: Partial<Reservation>) =>
    reservations.save(
      reservations.create({
        code: `BAH-${Math.random().toString(36).slice(2, 8)}`,
        roomId: 'room-1',
        checkIn: '2026-12-10',
        checkOut: '2026-12-13',
        guests: 1,
        status: ReservationStatus.CONFIRMED,
        baseAmount: 0,
        surchargeAmount: 0,
        totalAmount: 0,
        cancellationFee: 0,
        ...data,
      }),
    );

  return { admin: module.get(AdminService), db, rooms, saveReservation };
}

describe('AdminService', () => {
  describe('dailyOccupancy', () => {
    it('cuenta por día las habitaciones con reserva vigente', async () => {
      const f = await buildAdminFixture();
      await f.saveReservation({ checkIn: '2026-12-10', checkOut: '2026-12-13' });

      const report = await f.admin.dailyOccupancy(2026, 12);

      expect(report.totalRooms).toBe(3);
      expect(report.daily).toHaveLength(31);
      const byDate = new Map(report.daily.map((day) => [day.date, day]));
      expect(byDate.get('2026-12-09')?.occupied).toBe(0);
      expect(byDate.get('2026-12-10')?.occupied).toBe(1);
      expect(byDate.get('2026-12-12')?.occupied).toBe(1);
      // checkOut es exclusivo: el 13 ya está libre.
      expect(byDate.get('2026-12-13')?.occupied).toBe(0);
      expect(byDate.get('2026-12-10')?.free).toBe(2);
      expect(byDate.get('2026-12-10')?.occupancyRate).toBeCloseTo(33.33, 1);
      expect(report.summary.occupiedRoomNights).toBe(3);
      expect(report.summary.occupancyRate).toBeCloseTo(3.23, 2);
    });

    it('no cuenta reservas pendientes ni canceladas como ocupación', async () => {
      const f = await buildAdminFixture();
      await f.saveReservation({ status: ReservationStatus.PENDING });
      await f.saveReservation({ status: ReservationStatus.CANCELLED });

      const report = await f.admin.dailyOccupancy(2026, 12);
      const occupied = report.daily.reduce((sum, day) => sum + day.occupied, 0);
      expect(occupied).toBe(0);
    });
  });

  describe('monthlyIncome', () => {
    it('imputa hospedaje a la noche de salida, consumos por fecha del cargo y cuotas de cancelación', async () => {
      const f = await buildAdminFixture();
      const charges = f.db.repo(ReservationCharge);

      // Sale el 13 de dic: la última noche es el 12 → diciembre.
      await f.saveReservation({
        status: ReservationStatus.COMPLETED,
        checkOut: '2026-12-13',
        totalAmount: 300000,
      });
      // Sale el 1 de enero: la última noche es el 31 de diciembre → diciembre.
      await f.saveReservation({
        status: ReservationStatus.COMPLETED,
        checkIn: '2026-12-28',
        checkOut: '2027-01-01',
        totalAmount: 400000,
      });
      // Hospedaje de otro año no entra en el reporte 2026.
      await f.saveReservation({
        status: ReservationStatus.COMPLETED,
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        totalAmount: 999999,
      });
      await f.saveReservation({
        status: ReservationStatus.CANCELLED,
        cancelledAt: new Date('2026-12-20T15:00:00Z'),
        cancellationFee: 50000,
      });
      // Cancelada sin cargo y pendiente no aportan ingresos.
      await f.saveReservation({ status: ReservationStatus.CANCELLED, cancellationFee: 0 });

      await charges.save(
        charges.create({
          reservationId: 'res-1',
          description: 'Minibar',
          quantity: 1,
          unitPrice: 25000,
          amount: 25000,
          createdAt: new Date('2026-12-05T15:00:00Z'),
        }),
      );
      await charges.save(
        charges.create({
          reservationId: 'res-2',
          description: 'Minibar',
          quantity: 1,
          unitPrice: 10000,
          amount: 10000,
          createdAt: new Date('2027-01-05T15:00:00Z'),
        }),
      );

      const report = await f.admin.monthlyIncome(2026);

      expect(report.months).toHaveLength(12);
      const december = report.months[11];
      expect(december.lodging).toBe(700000);
      expect(december.charges).toBe(25000);
      expect(december.cancellationFees).toBe(50000);
      expect(december.total).toBe(775000);
      expect(report.months[0].total).toBe(0);
      expect(report.total).toBe(775000);
    });
  });

  describe('reservationsByStatus', () => {
    it('devuelve el total y un conteo por cada estado, con ceros incluidos', async () => {
      const f = await buildAdminFixture();
      await f.saveReservation({ status: ReservationStatus.CONFIRMED });
      await f.saveReservation({ status: ReservationStatus.CONFIRMED });
      await f.saveReservation({ status: ReservationStatus.CANCELLED });

      const report = await f.admin.reservationsByStatus();

      expect(report.total).toBe(3);
      expect(report.byStatus[ReservationStatus.CONFIRMED]).toBe(2);
      expect(report.byStatus[ReservationStatus.CANCELLED]).toBe(1);
      expect(report.byStatus[ReservationStatus.PENDING]).toBe(0);
      expect(report.byStatus[ReservationStatus.COMPLETED]).toBe(0);
    });
  });
});
