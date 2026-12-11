const parse = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : null;
const fmt = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);

/** Readable period title; evidence drawers retain the exact ISO source dates. */
export function formatProfitPeriod(from: string, to: string): string {
  const start = parse(from), end = parse(to);
  if (!start || !end || from > to) return 'Selected period';
  if (from === to) return fmt(start, { day: 'numeric', month: 'short', year: 'numeric' });
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  if (sameMonth) return `${start.getUTCDate()}–${end.getUTCDate()} ${fmt(end, { month: 'short', year: 'numeric' })}`;
  if (sameYear) return `${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return `${fmt(start, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function formatProfitMonth(from: string): string {
  const date = parse(from);
  return date ? fmt(date, { month: 'long', year: 'numeric' }) : '—';
}
