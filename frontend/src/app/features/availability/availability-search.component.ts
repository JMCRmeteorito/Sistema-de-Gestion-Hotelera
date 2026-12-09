import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AvailabilityApiService,
  type AvailableRoomsResult,
  type RoomTypeOption,
} from './availability.service';

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-availability-search',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, RouterLink],
  templateUrl: './availability-search.component.html',
  styleUrl: './availability-search.component.scss',
})
export class AvailabilitySearchComponent implements OnInit {
  private readonly availabilityApi = inject(AvailabilityApiService);

  checkIn = formatIsoDate(new Date());
  checkOut = formatIsoDate(new Date(Date.now() + 86_400_000 * 2));
  guests = 1;
  typeId = '';

  readonly roomTypes = signal<RoomTypeOption[]>([]);
  readonly result = signal<AvailableRoomsResult | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.availabilityApi.getRoomTypeOptions().subscribe({
      next: (types) => this.roomTypes.set(types),
      error: () => this.roomTypes.set([]),
    });
    this.search();
  }

  search(): void {
    if (!this.checkIn || !this.checkOut) {
      this.errorMessage.set('Selecciona fechas de entrada y salida.');
      return;
    }
    if (this.checkOut <= this.checkIn) {
      this.errorMessage.set('La fecha de salida debe ser posterior a la fecha de entrada.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    this.availabilityApi
      .getAvailableRooms({
        checkIn: this.checkIn,
        checkOut: this.checkOut,
        guests: this.guests > 0 ? this.guests : undefined,
        typeId: this.typeId || undefined,
      })
      .subscribe({
        next: (data) => {
          this.result.set(data);
          this.loading.set(false);
        },
        error: (err: { error?: { message?: string | string[] } }) => {
          const raw = err?.error?.message;
          const msg = Array.isArray(raw) ? raw.join(', ') : raw;
          this.errorMessage.set(msg ?? 'No se pudo consultar la disponibilidad.');
          this.loading.set(false);
        },
      });
  }
}
