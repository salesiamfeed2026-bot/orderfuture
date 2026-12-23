const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const THAI_DAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

/** Returns today's date in the user's local timezone as YYYY-MM-DD (never UTC-shifted). */
export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalIso(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date();
}

export function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIso(iso: string, deltaDays: number): string {
  const dt = parseLocalIso(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalIso(dt);
}

/** Returns 0 (Sun) .. 6 (Sat) for a local YYYY-MM-DD date string. */
export function getDayOfWeekOf(iso: string): number {
  return parseLocalIso(iso).getDay();
}

/** Returns the Sunday YYYY-MM-DD starting the calendar week that contains `iso`. */
export function getSundayIsoOf(iso: string): string {
  const dt = parseLocalIso(iso);
  dt.setDate(dt.getDate() - dt.getDay());
  return formatLocalIso(dt);
}

/** e.g., "อ. 22 ธ.ค." */
export function formatShortThaiDayDate(iso: string): string {
  const dt = parseLocalIso(iso);
  return `${THAI_DAYS_SHORT[dt.getDay()]} ${dt.getDate()} ${THAI_MONTHS_SHORT[dt.getMonth()]}`;
}

/** e.g., "22 ธ.ค." */
export function formatShortThaiDayMonth(iso: string): string {
  const dt = parseLocalIso(iso);
  return `${dt.getDate()} ${THAI_MONTHS_SHORT[dt.getMonth()]}`;
}

/** e.g., "อ. 22 ธ.ค. 2569" */
export function formatFullThaiDate(iso: string): string {
  const dt = parseLocalIso(iso);
  return `${THAI_DAYS_SHORT[dt.getDay()]} ${dt.getDate()} ${THAI_MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear() + 543}`;
}

/** e.g., "วันอังคารที่ 22 ธ.ค. 2569" */
export function formatLongThaiDate(iso: string): string {
  const dt = parseLocalIso(iso);
  return `วัน${THAI_DAYS_FULL[dt.getDay()]}ที่ ${dt.getDate()} ${THAI_MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear() + 543}`;
}
