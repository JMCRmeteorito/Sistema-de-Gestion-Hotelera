import { Test } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth.types';
import { Role } from '../auth/role.enum';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { Room } from '../inventory/rooms/room.entity';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { AccountService } from '../reception/account.service';
import { ReceptionService } from '../reception/reception.service';
import { RoomChange } from '../reception/room-change.entity';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { ReservationsService } from '../reservations/reservations.service';
import { ChargesService } from '../supplies/charges.service';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import { createFakeDatabase } from './fake-database';

export const staff: AuthUser = { id: 'staff-1', email: 'recepcion@hotel.com', role: Role.RECEPTIONIST };
export const guestUser: AuthUser = { id: 'guest-1', email: 'ana@hotel.com', role: Role.GUEST };
export const otherGuest: AuthUser = { id: 'guest-2', email: 'otro@hotel.com', role: Role.GUEST };

/** 12:00 en Bogotá del 10 de diciembre de 2026. */
export const NOON = new Date('2026-12-10T17:00:00Z');

/** Recepción sobre una base en memoria: 2 tipos (cap. 1 y 2) y 3 habitaciones libres. */
export async function buildReceptionFixture(controllers: unknown[] = []) {
  const db = createFakeDatabase([RoomType, Room, Reservation, ReservationCharge, RoomChange]);
  const module = await Test.createTestingModule({
    controllers: controllers as never[],
    providers: [
      RoomTypesService,
      RoomsService,
      ReservationsService,
      ChargesService,
      AccountService,
      ReceptionService,
      ...db.providers,
    ],
  }).compile();

  const types = module.get(RoomTypesService);
  const rooms = module.get(RoomsService);
  const single = await types.create({ name: 'Sencilla', capacity: 1, basePrice: 100000 });
  const double = await types.create({ name: 'Doble', capacity: 2, basePrice: 150000 });
  const r101 = await rooms.create({ number: '101', floor: 1, typeId: single.id });
  const r102 = await rooms.create({ number: '102', floor: 1, typeId: single.id });
  const r201 = await rooms.create({ number: '201', floor: 2, typeId: double.id });

  let sequence = 0;
  /** Crea una reserva (por defecto CONFIRMADA en la 101, del 10 al 13 de dic, 3 noches a 100.000). */
  async function reserve(overrides: Partial<Reservation> = {}): Promise<Reservation> {
    sequence += 1;
    const repo = db.repo(Reservation);
    return repo.save(
      repo.create({
        code: `BAH-${sequence}`,
        roomId: r101.id,
        userId: guestUser.id,
        guestName: 'Ana Prueba',
        checkIn: '2026-12-10',
        checkOut: '2026-12-13',
        guests: 1,
        status: ReservationStatus.CONFIRMED,
        baseAmount: 300000,
        surchargeAmount: 0,
        totalAmount: 300000,
        ...overrides,
      }),
    );
  }

  const reload = (id: string) => db.repo(Reservation).findOne({ where: { id } });
  const roomStatus = async (id: string) => (await db.repo(Room).findOne({ where: { id } }))?.status;

  return {
    module,
    db,
    types,
    rooms,
    single,
    double,
    r101,
    r102,
    r201,
    reserve,
    reload,
    roomStatus,
    reception: module.get(ReceptionService),
    accounts: module.get(AccountService),
    reservations: module.get(ReservationsService),
  };
}
