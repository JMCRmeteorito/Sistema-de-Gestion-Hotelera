import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import {
  AvailabilityApiService,
  type CalendarDayCell,
  type MonthlyOccupancyCalendar,
  type RoomTypeOption,
} from './availability.service';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

@Component({
  selector: 'app-reception-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reception-calendar.component.html',
  styleUrl: './reception-calendar.component.scss',
})
export class ReceptionCalendarComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly availabilityApi = inject(AvailabilityApiService);

  readonly monthNames = MONTH_NAMES;

  year = new Date().getFullYear();
  month = new Date().getMonth() + 1;
  typeId = '';
  floor: number | null = null;

  // Campos de inicio de sesión para recepción
  loginEmail = '';
  loginPassword = '';
  readonly loginLoading = signal(false);
  readonly loginError = signal<string | null>(null);

  readonly roomTypes = signal<RoomTypeOption[]>([]);
  readonly calendar = signal<MonthlyOccupancyCalendar | null>(null);
  readonly selectedCell = signal<{ roomNumber: string; cell: CalendarDayCell } | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.availabilityApi.getRoomTypeOptions().subscribe({
      next: (types) => this.roomTypes.set(types),
      error: () => this.roomTypes.set([]),
    });

    if (this.auth.canAccessReception()) {
      this.loadCalendar();
    }
  }

  submitLogin(): void {
    if (!this.loginEmail || !this.loginPassword) {
      this.loginError.set('Ingresa correo y contraseña.');
      return;
    }

    this.loginLoading.set(true);
    this.loginError.set(null);

    this.auth.login(this.loginEmail.trim(), this.loginPassword).subscribe({
      next: () => {
        this.loginLoading.set(false);
        this.loginPassword = '';
        if (this.auth.canAccessReception()) {
          this.loadCalendar();
        } else {
          this.loginError.set('Tu rol actual no tiene permisos de recepción o administración.');
        }
      },
      error: (err: { error?: { message?: string } }) => {
        this.loginLoading.set(false);
        this.loginError.set(err?.error?.message ?? 'No se pudo iniciar sesión.');
      },
    });
  }

  previousMonth(): void {
    if (this.month === 1) {
      this.month = 12;
      this.year -= 1;
    } else {
      this.month -= 1;
    }
    this.loadCalendar();
  }

  nextMonth(): void {
    if (this.month === 12) {
      this.month = 1;
      this.year += 1;
    } else {
      this.month += 1;
    }
    this.loadCalendar();
  }

  loadCalendar(): void {
    if (!this.auth.canAccessReception()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.selectedCell.set(null);

    this.availabilityApi
      .getMonthlyCalendar({
        year: this.year,
        month: this.month,
        typeId: this.typeId || undefined,
        floor: this.floor && this.floor > 0 ? this.floor : undefined,
      })
      .subscribe({
        next: (data) => {
          this.calendar.set(data);
          this.loading.set(false);
        },
        error: (err: { status?: number; error?: { message?: string } }) => {
          this.loading.set(false);
          if (err?.status === 401 || err?.status === 403) {
            this.errorMessage.set('Sesión expirada o sin permisos de recepción.');
          } else {
            this.errorMessage.set(err?.error?.message ?? 'Error al cargar el calendario.');
          }
        },
      });
  }

  selectCell(roomNumber: string, cell: CalendarDayCell): void {
    this.selectedCell.set({ roomNumber, cell });
  }

  dayLabel(isoDate: string): string {
    return isoDate.slice(8, 10);
  }

  cellTitle(roomNumber: string, cell: CalendarDayCell): string {
    const base = `Hab ${roomNumber} · ${cell.date} · ${cell.state}`;
    if (!cell.reservationCode) return base;
    const guest = cell.guestName ? ` · ${cell.guestName}` : '';
    return `${base} (${cell.reservationCode}${guest})`;
  }

  stateClass(state: CalendarDayCell['state']): string {
    return `state-${state.toLowerCase()}`;
  }
}
