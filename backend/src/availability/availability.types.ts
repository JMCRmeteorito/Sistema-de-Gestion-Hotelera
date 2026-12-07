import type { RoomStatus } from '../inventory/rooms/room-status.enum';
import type { ReservationStatus } from '../reservations/reservation-status.enum';

export interface AvailableRoomItem {
  id: string;
  number: string;
  floor: number;
  status: RoomStatus;
  typeId: string;
  typeName: string;
  description?: string;
  capacity: number;
  basePrice: number;
  amenities: string[];
  images: string[];
  nights: number;
  estimatedBaseTotal: number;
}

export interface AvailableRoomsResult {
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAvailable: number;
  rooms: AvailableRoomItem[];
}

export type CalendarCellState =
  | 'LIBRE'
  | 'MANTENIMIENTO'
  | ReservationStatus.PENDING
  | ReservationStatus.CONFIRMED
  | ReservationStatus.CHECKED_IN
  | ReservationStatus.COMPLETED;

export interface CalendarDayCell {
  date: string;
  state: CalendarCellState;
  reservationId?: string;
  reservationCode?: string;
  guestName?: string | null;
}

export interface CalendarRoomRow {
  id: string;
  number: string;
  floor: number;
  status: RoomStatus;
  typeId: string;
  typeName: string;
  capacity: number;
  basePrice: number;
  cells: CalendarDayCell[];
}

export interface DailyOccupancySummary {
  date: string;
  occupied: number;
  maintenance: number;
  available: number;
}

export interface MonthlyCalendarSummary {
  totalRooms: number;
  daysInMonth: number;
  totalRoomNights: number;
  occupiedRoomNights: number;
  maintenanceRoomNights: number;
  availableRoomNights: number;
  occupancyRate: number;
}

export interface MonthlyOccupancyCalendar {
  year: number;
  month: number;
  days: string[];
  summary: MonthlyCalendarSummary;
  dailySummary: DailyOccupancySummary[];
  rooms: CalendarRoomRow[];
}
