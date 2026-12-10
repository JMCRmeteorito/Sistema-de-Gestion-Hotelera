import { ReservationStatus } from '../reservations/reservation-status.enum';
import type { StayAccount } from './account.types';
import { formatDate, formatMoney, renderAccountPdf } from './account-pdf';

const baseAccount: StayAccount = {
  reservationId: 'id-1',
  reservationCode: 'BAH-ABC123',
  status: ReservationStatus.COMPLETED,
  provisional: false,
  guestName: 'Ana Prueba',
  room: { number: '101', typeName: 'Sencilla' },
  checkIn: '2026-12-10',
  checkOut: '2026-12-13',
  nights: 3,
  guests: 1,
  lodging: {
    lines: [{ description: 'Hospedaje (3 noches)', quantity: 3, unitPrice: 100000, amount: 300000 }],
    subtotal: 300000,
  },
  consumption: { lines: [], subtotal: 0 },
  roomChanges: [],
  total: 300000,
  issuedAt: '2026-12-13T15:00:00.000Z',
};

const pageCount = (pdf: Buffer): number =>
  (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;

describe('renderAccountPdf', () => {
  it('genera un PDF válido de una página', async () => {
    const pdf = await renderAccountPdf(baseAccount, 'Hotel de Prueba');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.subarray(-6).toString()).toContain('%%EOF');
    expect(pageCount(pdf)).toBe(1);
  });

  it('dibuja cuenta parcial, recargo, consumos y cambios de habitación', async () => {
    const pdf = await renderAccountPdf({
      ...baseAccount,
      provisional: true,
      status: ReservationStatus.CHECKED_IN,
      lodging: {
        lines: [
          ...baseAccount.lodging.lines,
          { description: 'Recargo de temporada alta (25 %)', quantity: 1, unitPrice: 25000, amount: 25000 },
        ],
        subtotal: 325000,
      },
      consumption: {
        lines: [{ description: 'Agua 500 ml', quantity: 2, unitPrice: 3000, amount: 6000 }],
        subtotal: 6000,
      },
      roomChanges: [
        { fromRoom: '101', toRoom: '102', reason: 'Ruido', changedAt: new Date('2026-12-11T15:00:00Z') },
        { fromRoom: '102', toRoom: '201', reason: null, changedAt: new Date('2026-12-12T15:00:00Z') },
      ],
      total: 331000,
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pageCount(pdf)).toBe(1);
  });

  it('abre páginas nuevas cuando hay muchos consumos', async () => {
    const lines = Array.from({ length: 70 }, (_, i) => ({
      description: `Consumo ${i + 1}`,
      quantity: 1,
      unitPrice: 1000,
      amount: 1000,
    }));
    const pdf = await renderAccountPdf({
      ...baseAccount,
      consumption: { lines, subtotal: 70000 },
      total: 370000,
    });
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(2);
  });

  it('usa el nombre del hotel configurado cuando no se indica uno', async () => {
    await expect(renderAccountPdf(baseAccount)).resolves.toBeInstanceOf(Buffer);
  });
});

describe('formato', () => {
  it('da formato de pesos colombianos', () => {
    expect(formatMoney(120000).replace(/\s/g, ' ')).toBe('$ 120.000');
    expect(formatMoney(1234.5)).toContain('1.234,5');
  });

  it('da formato a las fechas sin desfase de zona horaria', () => {
    expect(formatDate('2026-12-10')).toContain('10');
    expect(formatDate('2026-12-10')).toContain('2026');
  });
});
