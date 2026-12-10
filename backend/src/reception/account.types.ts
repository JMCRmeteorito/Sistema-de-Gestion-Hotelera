import { ReservationStatus } from '../reservations/reservation-status.enum';

export interface AccountLine {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface AccountRoomChange {
  fromRoom: string;
  toRoom: string;
  reason: string | null;
  changedAt: Date;
}

/** Cuenta de una estadía: hospedaje + consumos. Es provisional mientras la estadía siga en curso. */
export interface StayAccount {
  reservationId: string;
  reservationCode: string;
  status: ReservationStatus;
  provisional: boolean;
  guestName: string;
  room: { number: string; typeName: string };
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  lodging: { lines: AccountLine[]; subtotal: number };
  consumption: { lines: AccountLine[]; subtotal: number };
  roomChanges: AccountRoomChange[];
  total: number;
  issuedAt: string;
}
