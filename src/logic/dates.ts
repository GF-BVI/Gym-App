export const DAY = 86400000;
export const localDay = (at: string | Date) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
export const daysAgo = (at: string, now = new Date()) => Math.round((localDay(now).getTime() - localDay(at).getTime()) / DAY);
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Midnight at the start of a YYYY-MM-DD date in local time. */
export const dayStart = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };
/** Days until a YYYY-MM-DD date in local time. */
export const daysTo = (date: string, now = new Date()) => Math.round((dayStart(date).getTime() - localDay(now).getTime()) / DAY);
export const plusDays = (date: string, n: number) => { const d = dayStart(date); d.setDate(d.getDate() + n); return dateKey(d); };
/** The first day on or after a date that falls on a weekday, where 0 is Sunday. */
export const firstOn = (date: string, weekday: number) => plusDays(date, (weekday - dayStart(date).getDay() + 7) % 7);
/** Days from today in words. */
export const when = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? (n === -1 ? 'yesterday' : `${-n} days ago`) : n < 14 ? `in ${n} days` : `in ${Math.round(n / 7)} weeks`);
