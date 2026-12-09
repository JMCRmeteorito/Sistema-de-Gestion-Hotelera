import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/api.config';
import type { ReservationStatus } from '../availability/availability.service';

export interface ReservationQuote {
  roomId: string;
  roomNumber: string;
  typeName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  highSeasonNights: number;
  nightlyRate: number;
  surchargeRate: number;
  baseAmount: number;
  surchargeAmount: number;
  totalAmount: number;
}

export interface ReservationRecord {
  id: string;
  code: string;
  roomId: string;
  userId?: string | null;
  guestName?: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  status: ReservationStatus;
  baseAmount: number;
  surchargeAmount: number;
  totalAmount: number;
  cancellationFee: number;
  cancelledAt?: string | null;
}

export interface CancellationResult {
  reservation: ReservationRecord;
  freeCancellation: boolean;
  cancellationFee: number;
}

@Injectable({ providedIn: 'root' })
export class ReservationsApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  quote(query: { roomId: string; checkIn: string; checkOut: string }): Observable<ReservationQuote> {
    const params = new HttpParams()
      .set('roomId', query.roomId)
      .set('checkIn', query.checkIn)
      .set('checkOut', query.checkOut);
    return this.http.get<ReservationQuote>(`${this.apiBaseUrl}/reservations/quote`, { params });
  }

  create(payload: {
    roomId: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    guestName?: string;
  }): Observable<ReservationRecord> {
    return this.http.post<ReservationRecord>(`${this.apiBaseUrl}/reservations`, payload);
  }

  findAll(filter: { status?: ReservationStatus; code?: string } = {}): Observable<ReservationRecord[]> {
    let params = new HttpParams();
    if (filter.status) params = params.set('status', filter.status);
    if (filter.code) params = params.set('code', filter.code);
    return this.http.get<ReservationRecord[]>(`${this.apiBaseUrl}/reservations`, { params });
  }

  updateStatus(id: string, status: ReservationStatus): Observable<ReservationRecord> {
    return this.http.patch<ReservationRecord>(`${this.apiBaseUrl}/reservations/${id}/status`, {
      status,
    });
  }

  cancel(id: string): Observable<CancellationResult> {
    return this.http.post<CancellationResult>(`${this.apiBaseUrl}/reservations/${id}/cancel`, {});
  }
}

