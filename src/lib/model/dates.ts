import type { DateFormat } from './schema';

export interface YearMonth {
  year: number;
  /** 1-12, or undefined when only the year is known */
  month?: number;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const monthNames = MONTHS_LONG;

export function monthFromName(name: string): number | undefined {
  const key = name.slice(0, 3).toLowerCase();
  const index = MONTHS_SHORT.findIndex((m) => m.toLowerCase() === key);
  return index >= 0 ? index + 1 : undefined;
}

const validYear = (y: number) => y >= 1940 && y <= 2100;

/** Parses the many date spellings found in real resumes. Returns null when unrecognised. */
export function parseDate(input: string): YearMonth | null {
  // Drop abbreviation and trailing periods ("Sept. 2020") but keep "05.2020" separators.
  const s = input.trim().replace(/(?<=[A-Za-z])\./g, '').replace(/[.,]+$/, '');
  if (!s) return null;

  let m = /^(\d{4})[-/.](\d{1,2})$/.exec(s);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    return validYear(year) && month >= 1 && month <= 12 ? { year, month } : null;
  }
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const month = Number(m[1]);
    const year = Number(m[2]);
    return validYear(year) && month >= 1 && month <= 12 ? { year, month } : null;
  }
  // dd/mm/yyyy or mm/dd/yyyy: keep month when unambiguous
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = Number(m[3]);
    if (!validYear(year)) return null;
    const month = a > 12 ? b : b > 12 ? a : b;
    return month >= 1 && month <= 12 ? { year, month } : { year };
  }
  m = /^([A-Za-z]{3,9})\s*,?\s*'?(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const month = monthFromName(m[1]!);
    if (!month) return null;
    let year = Number(m[2]);
    if (year < 100) year += year > 60 ? 1900 : 2000;
    return validYear(year) ? { year, month } : null;
  }
  m = /^(\d{4})$/.exec(s);
  if (m) {
    const year = Number(m[1]);
    return validYear(year) ? { year } : null;
  }
  return null;
}

export function toStored({ year, month }: YearMonth): string {
  return month ? `${year}-${String(month).padStart(2, '0')}` : String(year);
}

export function fromStored(value: string): YearMonth | null {
  if (!value) return null;
  return parseDate(value);
}

export function formatDate(value: string, format: DateFormat = 'MMM yyyy'): string {
  const parsed = fromStored(value);
  if (!parsed) return value.trim();
  const { year, month } = parsed;
  if (!month || format === 'yyyy') return String(year);
  switch (format) {
    case 'MMMM yyyy':
      return `${MONTHS_LONG[month - 1]} ${year}`;
    case 'MM/yyyy':
      return `${String(month).padStart(2, '0')}/${year}`;
    default:
      return `${MONTHS_SHORT[month - 1]} ${year}`;
  }
}

export function formatRange(
  range: { start: string; end: string; current: boolean },
  format: DateFormat = 'MMM yyyy',
): string {
  const start = formatDate(range.start, format);
  const end = range.current ? 'Present' : formatDate(range.end, format);
  if (start && end) return start === end ? start : `${start} – ${end}`;
  return start || end;
}

const monthIndex = (d: YearMonth, isEnd: boolean) => d.year * 12 + (d.month ?? (isEnd ? 12 : 1)) - 1;

/**
 * Total months of experience across possibly overlapping roles.
 * Year-only dates are treated as January (start) / December (end).
 */
export function totalMonths(
  ranges: { start: string; end: string; current: boolean }[],
  today: Date = new Date(),
): number {
  const now = today.getFullYear() * 12 + today.getMonth();
  const intervals = ranges
    .map((r) => {
      const s = fromStored(r.start);
      const e = r.current ? null : fromStored(r.end);
      if (!s) return null;
      const start = monthIndex(s, false);
      const end = r.current ? now : e ? monthIndex(e, true) : start;
      return end >= start ? ([start, Math.min(end, now)] as const) : null;
    })
    .filter((x): x is readonly [number, number] => x !== null && x[1] >= x[0])
    .sort((a, b) => a[0] - b[0]);

  let total = 0;
  let curStart = -1;
  let curEnd = -2;
  for (const [s, e] of intervals) {
    if (s > curEnd + 1) {
      if (curEnd >= curStart && curStart >= 0) total += curEnd - curStart + 1;
      curStart = s;
      curEnd = e;
    } else {
      curEnd = Math.max(curEnd, e);
    }
  }
  if (curStart >= 0) total += curEnd - curStart + 1;
  return total;
}
