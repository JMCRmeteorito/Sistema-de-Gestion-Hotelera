import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import {
  ReservationsApiService,
  type ReservationQuote,
  type ReservationRecord,
} from './reservations.service';

@Component({
  selector: 'app-reservation-create',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, RouterLink],
  templateUrl: './reservation-create.component.html',
  styleUrl: './reservation-create.component.scss',
})
export class ReservationCreateComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly reservationsApi = inject(ReservationsApiService);
  readonly auth = inject(AuthService);

  roomId = '';
  checkIn = '';
  checkOut = '';
  guests = 1;
  guestName = '';

  // Login / Registro en línea si el huésped no ha iniciado sesión
  authMode: 'login' | 'register' = 'login';
  authEmail = '';
  authPassword = '';
  authFullName = '';
  readonly authLoading = signal(false);
  readonly authError = signal<string | null>(null);

  readonly quote = signal<ReservationQuote | null>(null);
  readonly created = signal<ReservationRecord | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.roomId = params.get('roomId') ?? '';
    this.checkIn = params.get('checkIn') ?? '';
    this.checkOut = params.get('checkOut') ?? '';
    const guestsParam = Number(params.get('guests') ?? '1');
    this.guests = Number.isFinite(guestsParam) && guestsParam >= 1 ? guestsParam : 1;

    if (this.auth.user()) {
      this.guestName = this.auth.user()!.fullName;
    }

    if (this.roomId && this.checkIn && this.checkOut) {
      this.loadQuote();
    }
  }

  loadQuote(): void {
    this.errorMessage.set(null);
    this.reservationsApi
      .quote({ roomId: this.roomId, checkIn: this.checkIn, checkOut: this.checkOut })
      .subscribe({
        next: (q) => this.quote.set(q),
        error: (err: { error?: { message?: string | string[] } }) => {
          const msg = err?.error?.message;
          this.errorMessage.set(Array.isArray(msg) ? msg.join(', ') : (msg ?? 'Cotización inválida'));
        },
      });
  }

  submitAuth(): void {
    this.authError.set(null);
    this.authLoading.set(true);

    if (this.authMode === 'login') {
      this.auth.login(this.authEmail.trim(), this.authPassword).subscribe({
        next: (res) => {
          this.authLoading.set(false);
          this.authPassword = '';
          if (!this.guestName) this.guestName = res.user.fullName;
        },
        error: (err: { error?: { message?: string } }) => {
          this.authLoading.set(false);
          this.authError.set(err?.error?.message ?? 'No se pudo iniciar sesión.');
        },
      });
      return;
    }

    this.auth.register(this.authFullName.trim(), this.authEmail.trim(), this.authPassword).subscribe({
      next: () => {
        this.auth.login(this.authEmail.trim(), this.authPassword).subscribe({
          next: (res) => {
            this.authLoading.set(false);
            this.authPassword = '';
            if (!this.guestName) this.guestName = res.user.fullName;
          },
          error: () => {
            this.authLoading.set(false);
            this.authError.set('Cuenta creada. Inicia sesión con tus credenciales.');
          },
        });
      },
      error: (err: { error?: { message?: string | string[] } }) => {
        this.authLoading.set(false);
        const msg = err?.error?.message;
        this.authError.set(Array.isArray(msg) ? msg.join(', ') : (msg ?? 'No se pudo registrar.'));
      },
    });
  }

  confirmReservation(): void {
    if (!this.roomId || !this.checkIn || !this.checkOut) {
      this.errorMessage.set('Faltan datos de habitación o fechas.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);

    this.reservationsApi
      .create({
        roomId: this.roomId,
        checkIn: this.checkIn,
        checkOut: this.checkOut,
        guests: this.guests,
        guestName: this.guestName.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.created.set(res);
          this.loading.set(false);
        },
        error: (err: { error?: { message?: string | string[] } }) => {
          this.loading.set(false);
          const msg = err?.error?.message;
          this.errorMessage.set(
            Array.isArray(msg) ? msg.join(', ') : (msg ?? 'No se pudo crear la reserva.'),
          );
        },
      });
  }
}

