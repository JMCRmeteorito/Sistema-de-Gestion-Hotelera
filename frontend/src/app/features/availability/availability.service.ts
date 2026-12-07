import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/api.config';

export type RoomStatus = 'DISPONIBLE' | 'OCUPADA' | 'EN_LIMPIEZA' | 'EN_MANTENIMIENTO';
export type ReservationStatus =
  | 'PENDIENTE'
  | 'CONFIRMADA'
  | 'EN_CURSO'
  | 'FINALIZADA'
  | 'CANCELADA';
export type CalendarCellState =
  | 'LIBRE'
  | 'MANTENIMIENTO'
  | 'PENDIENTE'
  | 'CONFIRMADA'
  | 'EN_CURSO'
  | 'FINALIZADA';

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

export interface RoomTypeOption {
  id: string;
  name: string;
}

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

@Injectable({ providedIn: 'root' })
export class AvailabilityApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getAvailableRooms(query: {
    checkIn: string;
    checkOut: string;
    guests?: number;
    typeId?: string;
  }): Observable<AvailableRoomsResult> {
    let params = new HttpParams().set('checkIn', query.checkIn).set('checkOut', query.checkOut);
    if (query.guests && query.guests > 0) {
      params = params.set('guests', String(query.guests));
    }
    if (query.typeId) {
      params = params.set('typeId', query.typeId);
    }
    return this.http.get<AvailableRoomsResult>(`${this.apiBaseUrl}/availability/rooms`, {
      params,
    });
  }

  getMonthlyCalendar(query: {
    year: number;
    month: number;
    typeId?: string;
    floor?: number;
  }): Observable<MonthlyOccupancyCalendar> {
    let params = new HttpParams()
      .set('year', String(query.year))
      .set('month', String(query.month));
    if (query.typeId) {
      params = params.set('typeId', query.typeId);
    }
    if (query.floor && query.floor > 0) {
      params = params.set('floor', String(query.floor));
    }
    return this.http.get<MonthlyOccupancyCalendar>(`${this.apiBaseUrl}/availability/calendar`, {
      params,
    });
  }

  getRoomTypeOptions(): Observable<RoomTypeOption[]> {
    return this.http
      .get<{ typeId: string; typeName: string }[]>(`${this.apiBaseUrl}/catalog`)
      .pipe(
        map((items) => {
          const seen = new Map<string, RoomTypeOption>();
          for (const item of items) {
            if (!seen.has(item.typeId)) {
              seen.set(item.typeId, { id: item.typeId, name: item.typeName });
            }
          }
          return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
        }),
      );
  }
}
