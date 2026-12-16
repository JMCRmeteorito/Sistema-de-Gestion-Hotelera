import { Routes } from '@angular/router';
import { AdminPanelComponent } from './features/admin/admin-panel.component';
import { AvailabilitySearchComponent } from './features/availability/availability-search.component';
import { ReceptionCalendarComponent } from './features/availability/reception-calendar.component';
import { ReservationCreateComponent } from './features/reservations/reservation-create.component';
import { ReservationsListComponent } from './features/reservations/reservations-list.component';

export const routes: Routes = [
  { path: '', redirectTo: 'disponibilidad', pathMatch: 'full' },
  { path: 'disponibilidad', component: AvailabilitySearchComponent },
  { path: 'reservas', component: ReservationsListComponent },
  { path: 'reservas/nueva', component: ReservationCreateComponent },
  { path: 'recepcion/calendario', component: ReceptionCalendarComponent },
  { path: 'admin', component: AdminPanelComponent },
  { path: '**', redirectTo: 'disponibilidad' },
];
