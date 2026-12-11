import { Routes } from '@angular/router';
import { AdminPanelComponent } from './features/admin/admin-panel.component';
import { AvailabilitySearchComponent } from './features/availability/availability-search.component';
import { ReceptionCalendarComponent } from './features/availability/reception-calendar.component';

export const routes: Routes = [
  { path: '', redirectTo: 'disponibilidad', pathMatch: 'full' },
  { path: 'disponibilidad', component: AvailabilitySearchComponent },
  { path: 'recepcion/calendario', component: ReceptionCalendarComponent },
  { path: 'admin', component: AdminPanelComponent },
  { path: '**', redirectTo: 'disponibilidad' },
];
