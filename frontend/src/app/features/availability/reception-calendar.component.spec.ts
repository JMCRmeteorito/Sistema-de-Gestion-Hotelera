import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/api.config';
import { authInterceptor } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { ReceptionCalendarComponent } from './reception-calendar.component';

describe('ReceptionCalendarComponent', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ReceptionCalendarComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('solicita inicio de sesión de recepción cuando no hay sesión activa', async () => {
    const fixture = TestBed.createComponent(ReceptionCalendarComponent);
    fixture.detectChanges();

    httpMock.expectOne('http://api.test/catalog').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso restringido a Recepción');
  });

  it('inicia sesión como recepcionista y renderiza el calendario mensual', async () => {
    const fixture = TestBed.createComponent(ReceptionCalendarComponent);
    const component = fixture.componentInstance;
    component.year = 2026;
    component.month = 12;
    fixture.detectChanges();

    httpMock.expectOne('http://api.test/catalog').flush([]);

    component.loginEmail = 'recepcion@hotel.local';
    component.loginPassword = 'demo-password';
    component.submitLogin();

    const loginReq = httpMock.expectOne('http://api.test/auth/login');
    loginReq.flush({
      accessToken: 'jwt-token-demo',
      user: {
        id: 'u-1',
        email: 'recepcion@hotel.local',
        fullName: 'Recepcionista',
        role: 'RECEPCIONISTA',
      },
    });

    const calReq = httpMock.expectOne(
      (req) =>
        req.url === 'http://api.test/availability/calendar' &&
        req.headers.get('Authorization') === 'Bearer jwt-token-demo' &&
        req.params.get('year') === '2026' &&
        req.params.get('month') === '12',
    );

    calReq.flush({
      year: 2026,
      month: 12,
      days: ['2026-12-01', '2026-12-02'],
      summary: {
        totalRooms: 1,
        daysInMonth: 2,
        totalRoomNights: 2,
        occupiedRoomNights: 1,
        maintenanceRoomNights: 0,
        availableRoomNights: 1,
        occupancyRate: 50,
      },
      dailySummary: [
        { date: '2026-12-01', occupied: 1, maintenance: 0, available: 0 },
        { date: '2026-12-02', occupied: 0, maintenance: 0, available: 1 },
      ],
      rooms: [
        {
          id: 'r-1',
          number: '101',
          floor: 1,
          status: 'DISPONIBLE',
          typeId: 't-1',
          typeName: 'Sencilla',
          capacity: 1,
          basePrice: 120000,
          cells: [
            {
              date: '2026-12-01',
              state: 'CONFIRMADA',
              reservationId: 'res-1',
              reservationCode: 'RES-101',
              guestName: 'Carlos Pérez',
            },
            { date: '2026-12-02', state: 'LIBRE' },
          ],
        },
      ],
    });

    await fixture.whenStable();
    fixture.detectChanges();

    expect(auth.canAccessReception()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('50%');
    expect(compiled.textContent).toContain('101');
  });
});
