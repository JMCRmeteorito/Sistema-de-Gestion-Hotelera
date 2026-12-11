import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminPanelComponent } from './admin-panel.component';
import { AuthService } from '../../core/auth.service';
import { API_BASE_URL } from '../../core/api.config';

describe('AdminPanelComponent', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AdminPanelComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('muestra el acceso restringido cuando no hay sesión de administrador', async () => {
    const fixture = TestBed.createComponent(AdminPanelComponent);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso restringido a Administración');
  });

  it('carga las tres métricas cuando el usuario es administrador', async () => {
    sessionStorage.setItem(
      'hotel_bahia_user',
      JSON.stringify({
        id: 'admin-1',
        email: 'admin@hotel.local',
        fullName: 'Admin',
        role: 'ADMINISTRADOR',
      }),
    );
    sessionStorage.setItem('hotel_bahia_token', 'token-admin');

    const fixture = TestBed.createComponent(AdminPanelComponent);
    const http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();

    const occupancyReq = http.expectOne(
      (req) => req.url === 'http://api.test/admin/daily-occupancy',
    );
    occupancyReq.flush({
      year: 2026,
      month: 12,
      totalRooms: 3,
      daily: [
        { date: '2026-12-10', occupied: 1, free: 2, occupancyRate: 33.33 },
      ],
      summary: { totalRoomNights: 93, occupiedRoomNights: 1, occupancyRate: 1.08 },
    });
    http
      .expectOne((req) => req.url === 'http://api.test/admin/monthly-income')
      .flush({ year: 2026, months: [], total: 0 });
    http
      .expectOne((req) => req.url === 'http://api.test/admin/reservations-by-status')
      .flush({ total: 0, byStatus: {} });
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ocupación diaria');
    expect(compiled.textContent).toContain('Ingresos por mes');
    expect(compiled.textContent).toContain('Reservas por estado');
    expect(TestBed.inject(AuthService).isAdmin()).toBe(true);
  });
});
