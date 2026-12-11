import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import type { ReservationStatus } from '../availability/availability.service';
import {
  AdminApiService,
  type DailyOccupancyReport,
  type MonthlyIncomeReport,
  type ReservationsByStatusReport,
} from './admin.service';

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

const STATUS_ORDER: ReservationStatus[] = [
  'PENDIENTE',
  'CONFIRMADA',
  'EN_CURSO',
  'FINALIZADA',
  'CANCELADA',
];

@Component({
  selector: 'app-admin-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe],
  templateUrl: './admin-panel.component.html',
  styleUrl: './admin-panel.component.scss',
})
export class AdminPanelComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly adminApi = inject(AdminApiService);

  readonly monthNames = MONTH_NAMES;
  readonly statusOrder = STATUS_ORDER;

  occupancyYear = new Date().getFullYear();
  occupancyMonth = new Date().getMonth() + 1;
  incomeYear = new Date().getFullYear();

  loginEmail = '';
  loginPassword = '';
  readonly loginLoading = signal(false);
  readonly loginError = signal<string | null>(null);

  readonly occupancy = signal<DailyOccupancyReport | null>(null);
  readonly income = signal<MonthlyIncomeReport | null>(null);
  readonly statusReport = signal<ReservationsByStatusReport | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    if (this.auth.isAdmin()) {
      this.loadAll();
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
        if (this.auth.isAdmin()) {
          this.loadAll();
        } else {
          this.loginError.set('Tu rol actual no tiene permisos de administración.');
        }
      },
      error: (err: { error?: { message?: string } }) => {
        this.loginLoading.set(false);
        this.loginError.set(err?.error?.message ?? 'No se pudo iniciar sesión.');
      },
    });
  }

  loadAll(): void {
    this.loadOccupancy();
    this.loadIncome();
    this.loadStatusReport();
  }

  loadOccupancy(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminApi.getDailyOccupancy(this.occupancyYear, this.occupancyMonth).subscribe({
      next: (report) => {
        this.occupancy.set(report);
        this.loading.set(false);
      },
      error: (err: { status?: number; error?: { message?: string } }) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.status === 401 || err?.status === 403
            ? 'Sesión expirada o sin permisos de administración.'
            : (err?.error?.message ?? 'Error al cargar la ocupación diaria.'),
        );
      },
    });
  }

  loadIncome(): void {
    this.adminApi.getMonthlyIncome(this.incomeYear).subscribe({
      next: (report) => this.income.set(report),
      error: () => this.errorMessage.set('Error al cargar los ingresos mensuales.'),
    });
  }

  loadStatusReport(): void {
    this.adminApi.getReservationsByStatus().subscribe({
      next: (report) => this.statusReport.set(report),
      error: () => this.errorMessage.set('Error al cargar las reservas por estado.'),
    });
  }

  statusCount(status: ReservationStatus): number {
    return this.statusReport()?.byStatus[status] ?? 0;
  }

  statusPercent(status: ReservationStatus): number {
    const total = this.statusReport()?.total ?? 0;
    return total === 0 ? 0 : Math.round((this.statusCount(status) / total) * 100);
  }

  dayLabel(isoDate: string): string {
    return isoDate.slice(8, 10);
  }
}
