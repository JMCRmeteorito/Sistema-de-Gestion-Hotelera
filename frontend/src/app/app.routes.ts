import { Routes } from '@angular/router';
import { AvailabilitySearchComponent } from './features/availability/availability-search.component';
import { ReceptionCalendarComponent } from './features/availability/reception-calendar.component';

export const routes: Routes = [
  { path: '', redirectTo: 'disponibilidad', pathMatch: 'full' },
  { path: 'disponibilidad', component: AvailabilitySearchComponent },
  { path: 'recepcion/calendario', component: ReceptionCalendarComponent },
  { path: '**', redirectTo: 'disponibilidad' },
];
