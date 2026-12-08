import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/api.config';
import { AvailabilitySearchComponent } from './availability-search.component';

describe('AvailabilitySearchComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AvailabilitySearchComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('consulta habitaciones libres y renderiza resultados', async () => {
    const fixture = TestBed.createComponent(AvailabilitySearchComponent);
    fixture.componentInstance.checkIn = '2026-12-10';
    fixture.componentInstance.checkOut = '2026-12-13';
    fixture.detectChanges();

    const catalogReq = httpMock.expectOne('http://api.test/catalog');
    catalogReq.flush([{ typeId: 'type-1', typeName: 'Suite' }]);

    const availReq = httpMock.expectOne(
      (req) =>
        req.url === 'http://api.test/availability/rooms' &&
        req.params.get('checkIn') === '2026-12-10' &&
        req.params.get('checkOut') === '2026-12-13',
    );
    availReq.flush({
      checkIn: '2026-12-10',
      checkOut: '2026-12-13',
      nights: 3,
      totalAvailable: 1,
      rooms: [
        {
          id: 'room-1',
          number: '301',
          floor: 3,
          status: 'DISPONIBLE',
          typeId: 'type-1',
          typeName: 'Suite',
          capacity: 4,
          basePrice: 350000,
          amenities: ['WiFi', 'Jacuzzi'],
          images: [],
          nights: 3,
          estimatedBaseTotal: 1050000,
        },
      ],
    });

    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Habitación 301');
    expect(compiled.textContent).toContain('Suite');
    expect(compiled.textContent).toContain('3 noches');
  });

  it('muestra error si checkOut no es posterior a checkIn', async () => {
    const fixture = TestBed.createComponent(AvailabilitySearchComponent);
    fixture.componentInstance.checkIn = '2026-12-15';
    fixture.componentInstance.checkOut = '2026-12-10';
    fixture.detectChanges();

    httpMock.expectOne('http://api.test/catalog').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('posterior');
  });
});
