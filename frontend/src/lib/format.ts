const ISO = /^\d{4}-\d{2}-\d{2}/;

function toDate(value: string | null | undefined): Date | null {
  if (!value || !ISO.test(value)) return null;
  // A bare date is a calendar day, not midnight UTC.
  const date = new Date(value.length === 10 ? `${value}T00:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | null | undefined): string {
  const date = toDate(value);
  if (!date) return value || 'Not recorded';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  const date = toDate(value);
  if (!date) return value || 'Not recorded';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const formatNumber = (value: number) => value.toLocaleString('en-IN');

export function formatRupees(value: number | null | undefined): string {
  return value == null ? 'Not published' : `₹${Math.round(value).toLocaleString('en-IN')}`;
}

/** "Shivalik Boys Hostel (BH-1)" -> "Shivalik Boys Hostel", for places that already show the code. */
export const shortHostelName = (name: string) => name.replace(/\s*\([A-Z]+-\d+\)\s*$/, '');

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

export const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;
