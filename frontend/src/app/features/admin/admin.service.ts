import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/api.config';
import type { ReservationStatus } from '../availability/availability.service';

export interface DailyOccupancyDay {
  date: string;
  occupied: number;
  free: number;
  occupancyRate: number;
}

export interface DailyOccupancyReport {
  year: number;
  month: number;
  totalRooms: number;
  daily: DailyOccupancyDay[];
  summary: {
    totalRoomNights: number;
    occupiedRoomNights: number;
    occupancyRate: number;
  };
}

export interface MonthlyIncomeMonth {
  month: number;
  lodging: number;
  charges: number;
  cancellationFees: number;
  total: number;
}

export interface MonthlyIncomeReport {
  year: number;
  months: MonthlyIncomeMonth[];
  total: number;
}

export interface ReservationsByStatusReport {
  total: number;
  byStatus: Record<ReservationStatus, number>;
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getDailyOccupancy(year: number, month: number): Observable<DailyOccupancyReport> {
    const params = new HttpParams().set('year', String(year)).set('month', String(month));
    return this.http.get<DailyOccupancyReport>(`${this.apiBaseUrl}/admin/daily-occupancy`, {
      params,
    });
  }

  getMonthlyIncome(year: number): Observable<MonthlyIncomeReport> {
    const params = new HttpParams().set('year', String(year));
    return this.http.get<MonthlyIncomeReport>(`${this.apiBaseUrl}/admin/monthly-income`, {
      params,
    });
  }

  getReservationsByStatus(): Observable<ReservationsByStatusReport> {
    return this.http.get<ReservationsByStatusReport>(
      `${this.apiBaseUrl}/admin/reservations-by-status`,
    );
  }
}
