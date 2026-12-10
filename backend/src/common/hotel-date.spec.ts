import { hotelToday } from './hotel-date';

describe('hotelToday', () => {
  it('usa la fecha de Bogotá, no la de UTC', () => {
    // 22:00 del 9 de diciembre en Bogotá = 03:00 UTC del 10 de diciembre
    expect(hotelToday(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-09');
  });

  it('coincide con UTC durante el día', () => {
    expect(hotelToday(new Date('2026-12-10T17:00:00Z'))).toBe('2026-12-10');
  });

  it('usa la fecha actual si no se indica una', () => {
    expect(hotelToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
