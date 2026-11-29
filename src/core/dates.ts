// Dates are shown month first (mm/dd/yyyy). They are still saved as yyyy-mm-dd.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const two = (n: number) => String(n).padStart(2, '0');

/** Takes a saved day (yyyy-mm-dd), a saved timestamp or a Date. Anything unreadable gives ''. */
export function showDate(value: string | Date): string {
  if (typeof value === 'string') {
    const day = DAY.exec(value);
    if (day) return `${day[2]}/${day[3]}/${day[1]}`;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getMonth() + 1)}/${two(d.getDate())}/${d.getFullYear()}`;
}

export function showDateTime(value: string | Date): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${showDate(d)}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

/** Reads a typed mm/dd/yyyy date (or the 8 digits alone) into yyyy-mm-dd. '' when it is not a real date. */
export function parseDay(text: string): string {
  const typed = text.trim();
  const found = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(typed);
  if (!found) return '';
  const [month, day, year] = [Number(found[1]), Number(found[2]), Number(found[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  const real = year >= 1900 && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  return real ? `${year}-${two(month)}-${two(day)}` : '';
}
