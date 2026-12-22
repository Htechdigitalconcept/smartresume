import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 45) return 'just now';
  const units: [number, string][] = [
    [60, 'minute'],
    [3600, 'hour'],
    [86400, 'day'],
    [604800, 'week'],
    [2629800, 'month'],
    [31557600, 'year'],
  ];
  let value = Math.max(1, Math.round(seconds / 60));
  let unit = 'minute';
  for (const [size, name] of units) {
    if (seconds >= size) {
      value = Math.round(seconds / size);
      unit = name;
    }
  }
  return `${plural(value, unit)} ago`;
}

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | null = null;
  const debounced = (...args: A) => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(() => {
      pending = null;
      fn(...args);
    }, ms);
  };
  /** Run a pending call immediately (e.g. before the page closes). */
  debounced.flush = () => {
    if (!pending) return;
    clearTimeout(timer);
    const args = pending;
    pending = null;
    fn(...args);
  };
  debounced.pending = () => pending !== null;
  debounced.cancel = () => {
    clearTimeout(timer);
    pending = null;
  };
  return debounced;
}
