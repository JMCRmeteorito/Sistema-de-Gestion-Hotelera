import PDFDocument from 'pdfkit';
import { hotelToday } from '../common/hotel-date';
import type { AccountLine, StayAccount } from './account.types';

const COLOR = { brand: '#1f3a5f', text: '#222222', muted: '#6b7280', line: '#d1d5db', warn: '#b45309' };
const COL = {
  desc: { x: 50, w: 245 },
  qty: { x: 300, w: 45 },
  unit: { x: 350, w: 85 },
  amount: { x: 440, w: 105 },
};
const ROW_HEIGHT = 18;

const moneyFormat = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export const formatMoney = (value: number): string => moneyFormat.format(value);
export const formatDate = (iso: string): string =>
  dateFormat.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** Genera el PDF de la cuenta de estadía (A4) y lo devuelve completo en memoria. */
export function renderAccountPdf(
  account: StayAccount,
  hotelName: string = process.env.HOTEL_NAME ?? 'Hotel Bahía',
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: `Cuenta ${account.reservationCode}`, Author: hotelName },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawAccount(doc, account, hotelName);
    doc.end();
  });
}

function drawAccount(doc: PDFKit.PDFDocument, account: StayAccount, hotelName: string): void {
  // Encabezado
  doc.fillColor(COLOR.brand).font('Helvetica-Bold').fontSize(20).text(hotelName, 50, 50);
  doc
    .fillColor(COLOR.text)
    .font('Helvetica-Bold')
    .fontSize(12)
    .text('CUENTA DE ESTADÍA', 300, 50, { width: 245, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(COLOR.muted)
    .text(`Reserva ${account.reservationCode}`, 300, 68, { width: 245, align: 'right' });
  rule(doc, 92);
  doc.y = 104;

  if (account.provisional) {
    doc
      .fillColor(COLOR.warn)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('CUENTA PARCIAL: la estadía sigue en curso y pueden agregarse consumos.', 50, doc.y);
    doc.moveDown(0.8);
  }

  // Datos de la reserva (dos columnas)
  const top = doc.y;
  infoBlock(doc, 50, top, [
    ['Huésped', account.guestName],
    ['Habitación', `${account.room.number} (${account.room.typeName})`],
    ['Huéspedes', String(account.guests)],
  ]);
  infoBlock(doc, 310, top, [
    ['Llegada', formatDate(account.checkIn)],
    ['Salida', formatDate(account.checkOut)],
    ['Noches', String(account.nights)],
  ]);
  doc.y = top + 3 * 16 + 12;

  table(doc, 'Hospedaje', account.lodging.lines, 'Subtotal hospedaje', account.lodging.subtotal);

  if (account.consumption.lines.length > 0) {
    table(doc, 'Consumos', account.consumption.lines, 'Subtotal consumos', account.consumption.subtotal);
  } else {
    sectionTitle(doc, 'Consumos');
    doc.fillColor(COLOR.muted).font('Helvetica').fontSize(10).text('Sin consumos registrados.', 50, doc.y);
    doc.moveDown(1.2);
  }

  if (account.roomChanges.length > 0) {
    ensureSpace(doc, 30 + account.roomChanges.length * 14);
    sectionTitle(doc, 'Cambios de habitación');
    for (const change of account.roomChanges) {
      const reason = change.reason ? ` · ${change.reason}` : '';
      doc
        .fillColor(COLOR.text)
        .font('Helvetica')
        .fontSize(9)
        .text(
          `${formatDate(hotelToday(change.changedAt))}: de la ${change.fromRoom} a la ${change.toRoom}${reason}`,
          50,
          doc.y,
          { width: 495 },
        );
    }
    doc.moveDown(0.8);
  }

  // Total
  ensureSpace(doc, 60);
  const y = doc.y + 6;
  doc.rect(300, y, 245, 34).fill(COLOR.brand);
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text('TOTAL A PAGAR', 310, y + 11, { width: 110 });
  doc.fontSize(13).text(formatMoney(account.total), 410, y + 10, { width: 125, align: 'right' });
  doc.y = y + 50;

  doc
    .fillColor(COLOR.muted)
    .font('Helvetica')
    .fontSize(8)
    .text(
      `Emitida el ${formatDate(hotelToday(new Date(account.issuedAt)))}. Valores en pesos colombianos (COP).`,
      50,
      doc.y,
      { width: 495 },
    );
}

function rule(doc: PDFKit.PDFDocument, y: number): void {
  doc.moveTo(50, y).lineTo(545, y).lineWidth(1).strokeColor(COLOR.line).stroke();
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string): void {
  doc.fillColor(COLOR.brand).font('Helvetica-Bold').fontSize(11).text(title, 50, doc.y);
  doc.moveDown(0.4);
}

function infoBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  rows: [label: string, value: string][],
): void {
  rows.forEach(([label, value], index) => {
    const rowY = y + index * 16;
    doc.fillColor(COLOR.muted).font('Helvetica').fontSize(9).text(label, x, rowY, { width: 70 });
    doc
      .fillColor(COLOR.text)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(value, x + 72, rowY - 1, { width: 160, lineBreak: false, ellipsis: true });
  });
}

/** Si no cabe lo que sigue en la página actual, abre una nueva. */
function ensureSpace(doc: PDFKit.PDFDocument, needed: number): void {
  if (doc.y + needed > doc.page.height - doc.page.margins.bottom - 20) {
    doc.addPage();
    doc.y = doc.page.margins.top;
  }
}

function tableRow(
  doc: PDFKit.PDFDocument,
  cells: [string, string, string, string],
  options: { bold?: boolean; color?: string } = {},
): void {
  const y = doc.y;
  doc
    .fillColor(options.color ?? COLOR.text)
    .font(options.bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(10);
  doc.text(cells[0], COL.desc.x, y, { width: COL.desc.w, lineBreak: false, ellipsis: true });
  doc.text(cells[1], COL.qty.x, y, { width: COL.qty.w, align: 'right', lineBreak: false });
  doc.text(cells[2], COL.unit.x, y, { width: COL.unit.w, align: 'right', lineBreak: false });
  doc.text(cells[3], COL.amount.x, y, { width: COL.amount.w, align: 'right', lineBreak: false });
  doc.y = y + ROW_HEIGHT;
}

function table(
  doc: PDFKit.PDFDocument,
  title: string,
  lines: AccountLine[],
  subtotalLabel: string,
  subtotal: number,
): void {
  ensureSpace(doc, 70);
  sectionTitle(doc, title);
  tableRow(doc, ['Concepto', 'Cant.', 'Valor unit.', 'Importe'], { bold: true, color: COLOR.muted });
  rule(doc, doc.y - 3);

  for (const line of lines) {
    ensureSpace(doc, ROW_HEIGHT + 30);
    tableRow(doc, [
      line.description,
      String(line.quantity),
      formatMoney(line.unitPrice),
      formatMoney(line.amount),
    ]);
  }

  ensureSpace(doc, ROW_HEIGHT + 20);
  rule(doc, doc.y - 3);
  tableRow(doc, [subtotalLabel, '', '', formatMoney(subtotal)], { bold: true });
  doc.moveDown(0.8);
}
