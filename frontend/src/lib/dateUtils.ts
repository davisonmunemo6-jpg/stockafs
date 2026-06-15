import { format } from 'date-fns';

export function dayLabel(isoDate: string): string {
  // YYYY-MM-DD safely (avoid TZ shift)
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return format(dt, 'EEEE — d MMMM yyyy').toUpperCase();
}

export function shortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return format(dt, 'dd/MM/yyyy');
}

export function monthLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return format(dt, 'MMMM yyyy').toUpperCase();
}

export function weekdayTitle(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return format(dt, 'EEEE').toUpperCase() + "'S STOCK BALANCE — " + format(dt, 'dd/MM/yyyy');
}
