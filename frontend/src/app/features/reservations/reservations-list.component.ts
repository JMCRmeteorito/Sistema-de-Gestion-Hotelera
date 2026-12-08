import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import type { ReservationStatus } from '../availability/availability.service';
import { ReservationsApiService, type ReservationRecord } from './reservations.service';

@Component({
  selector: 'app-reservations-list',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, RouterLink],
  templateUrl: './reservations-list.component.html',
  styleUrl: './reservations-list.component.scss',
})
export class ReservationsListComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly reservationsApi = inject(ReservationsApiService);

  statusFilter: ReservationStatus | '' = '';
  codeFilter = '';

  loginEmail = '';
  loginPassword = '';
  readonly loginError = signal<string | null>(null);
  readonly loginLoading = signal(false);

  readonly reservations = signal<ReservationRecord[]>([]);
  readonly loading = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      this.loadReservations();
    }
  }

  submitLogin(): void {
    this.loginLoading.set(true);
    this.loginError.set(null);
    this.auth.login(this.loginEmail.trim(), this.loginPassword).subscribe({
      next: () => {
        this.loginLoading.set(false);
        this.loginPassword = '';
        this.loadReservations();
      },
      error: (err: { error?: { message?: string } }) => {
        this.loginLoading.set(false);
        this.loginError.set(err?.error?.message ?? 'No se pudo iniciar sesión.');
      },
    });
  }

  loadReservations(): void {
    if (!this.auth.isAuthenticated()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    this.reservationsApi
      .findAll({
        status: this.statusFilter || undefined,
        code: this.codeFilter.trim() || undefined,
      })
      .subscribe({
        next: (rows) => {
          this.reservations.set(rows);
          this.loading.set(false);
        },
        error: (err: { error?: { message?: string } }) => {
          this.loading.set(false);
          this.errorMessage.set(err?.error?.message ?? 'Error al cargar reservas.');
        },
      });
  }

  confirm(res: ReservationRecord): void {
    this.feedback.set(null);
    this.reservationsApi.updateStatus(res.id, 'CONFIRMADA').subscribe({
      next: () => {
        this.feedback.set(`Reserva ${res.code} confirmada.`);
        this.loadReservations();
      },
      error: (err: { error?: { message?: string } }) => {
        this.errorMessage.set(err?.error?.message ?? 'No se pudo confirmar la reserva.');
      },
    });
  }

  cancel(res: ReservationRecord): void {
    this.feedback.set(null);
    this.reservationsApi.cancel(res.id).subscribe({
      next: (result) => {
        this.feedback.set(
          result.freeCancellation
            ? `Reserva ${res.code} cancelada sin cargo.`
            : `Reserva ${res.code} cancelada con cargo de ${result.cancellationFee} COP (< 48 h).`,
        );
        this.loadReservations();
      },
      error: (err: { error?: { message?: string } }) => {
        this.errorMessage.set(err?.error?.message ?? 'No se pudo cancelar la reserva.');
      },
    });
  }
}

