const parse = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : null;
const fmt = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);

/** Readable period title; evidence drawers retain the exact ISO source dates. */
export function formatProfitPeriod(from: string, to: string): string {
  const start = parse(from), end = parse(to);
  if (!start || !end || from > to) return 'Selected period';
  if (from === to) return fmt(start, { day: 'numeric', month: 'long', year: 'numeric' });
  const completeMonths = start.getUTCDate() === 1 && end.getUTCDate() === new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth()+1, 0)).getUTCDate();
  if (completeMonths) {
    if (from.slice(0,7) === to.slice(0,7)) return fmt(start,{month:'long',year:'numeric'});
    if(start.getUTCFullYear()===end.getUTCFullYear()) return `${fmt(start,{month:'long'})} to ${fmt(end,{month:'long',year:'numeric'})}`;
    return `${fmt(start,{month:'long',year:'numeric'})} to ${fmt(end,{month:'long',year:'numeric'})}`;
  }
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  if (sameMonth) return `${start.getUTCDate()} to ${end.getUTCDate()} ${fmt(end, { month: 'long', year: 'numeric' })}`;
  if (sameYear) return `${fmt(start, { day: 'numeric', month: 'long' })} to ${fmt(end, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  return `${fmt(start, { day: 'numeric', month: 'long', year: 'numeric' })} to ${fmt(end, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export function formatProfitMonth(from: string): string {
  const date = parse(from);
  return date ? fmt(date, { month: 'long', year: 'numeric' }) : '—';
}
