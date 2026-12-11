/** Zona horaria del hotel. Define qué día es "hoy" para el check-in (configurable con HOTEL_TIMEZONE). */
const HOTEL_TIMEZONE = process.env.HOTEL_TIMEZONE ?? 'America/Bogota';

/**
 * Fecha de hoy en el hotel (YYYY-MM-DD). Se calcula en la zona del hotel y no en UTC:
 * a las 8 p. m. en Colombia ya es "mañana" en UTC y rechazaría llegadas legítimas.
 */
export function hotelToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Mes de un instante en la zona del hotel, como "YYYY-MM" (para agrupar ingresos). */
export function hotelYearMonth(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).format(date);
}
