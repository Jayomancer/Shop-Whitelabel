/**
 * Sales records for Philippine tax filing (beta). A record-keeping aid, not a registered invoicing system.
 * Saved the same way as the previous app: settings keys bir_profile, bir_inv_YYYY-MM and bir_chk_YYYY-MM.
 */
import { dayKey, isPaid } from './finance';
import { money, type Invoice } from './sales';

export const DISCLAIMER =
  'Beta record-keeping aid. This app is not a BIR-registered invoicing system and does not replace your registered invoices or books of accounts. General information only, not tax advice: confirm everything with your CPA or Revenue District Office (RDO).';
/** Non-VAT sellers need an invoice for each sale from this amount. */
export const SMALL_SALE = 500;

export interface Question {
  id: string;
  title: string;
  why: string;
  options: string[];
}

export const QUESTIONS: Question[] = [
  { id: 'registered', title: 'Are you registered with the BIR?', why: 'Only a BIR-registered business can issue valid invoices. A DTI or mayor’s permit alone is not enough.', options: ['Yes, I have my Certificate of Registration (COR)', 'Not yet', 'Not sure'] },
  { id: 'form', title: 'Are you a sole proprietor or a corporation?', why: 'It decides which tax return forms you file.', options: ['Sole proprietor', 'Corporation', 'Partnership', 'Not sure'] },
  { id: 'regime', title: 'Which tax setup are you on?', why: 'This decides when you must issue an invoice (every sale if VAT; ₱500 or more if non-VAT) and which quarterly return you file.', options: ['Non-VAT, 8% flat income tax', 'Non-VAT, graduated income tax + percentage tax', 'VAT-registered', 'Not sure'] },
  { id: 'method', title: 'How do you issue invoices today?', why: 'A valid invoice must come from a booklet with an Authority to Print (ATP), a registered POS or cash register, a registered computerized system, or an authorized e-invoicing system.', options: ['Printed invoice booklet (with ATP)', 'Registered POS or cash register', 'Computerized accounting system (with permit)', 'E-invoicing system', 'None yet'] },
  { id: 'books', title: 'Which books of accounts do you keep?', why: 'Each kind has its own registration or permit. Keep your books and records for at least 5 years.', options: ['Manual books (registered)', 'Loose-leaf books (with permit)', 'Computerized books (with permit)', 'Not set up yet', 'Not sure'] },
  { id: 'micro', title: 'Are your total yearly sales under ₱3,000,000?', why: 'Micro taxpayers are exempt from the December 31, 2026 e-invoicing requirement. Ask your RDO to confirm your category.', options: ['Yes, under ₱3M', 'No, ₱3M or more', 'Not sure'] },
  { id: 'online', title: 'Do you sell online (store, Facebook, Messenger)?', why: 'Online sellers that are not micro taxpayers are covered by the e-invoicing rules.', options: ['Yes', 'No', 'Both online and in the shop'] },
  { id: 'filer', title: 'Who files your tax returns?', why: 'Your accountant needs a clean sales list each month or quarter. Books & Sales can download one.', options: ['I file them myself', 'My accountant or CPA', 'Not set up yet'] },
];

export const PROFILE_FIELDS = ['regName', 'tin', 'branch', 'atpNo', 'seriesFrom', 'seriesTo', 'atpValid', 'notes'] as const;
export type Profile = Record<(typeof PROFILE_FIELDS)[number], string> & { q: Record<string, string> } & Record<string, unknown>;

export function readProfile(raw: unknown): Profile {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fields = Object.fromEntries(PROFILE_FIELDS.map((k) => [k, typeof saved[k] === 'string' ? (saved[k] as string) : ''])) as Record<(typeof PROFILE_FIELDS)[number], string>;
  const q = saved.q && typeof saved.q === 'object' ? (saved.q as Record<string, string>) : {};
  return { ...saved, ...fields, branch: fields.branch || '000', q: { ...q } };
}

export function answered(profile: Profile) {
  const done = QUESTIONS.filter((q) => profile.q[q.id] && profile.q[q.id] !== 'Not sure').length;
  const booklet = profile.atpNo && profile.seriesFrom && profile.seriesTo ? 1 : 0;
  return { done: done + booklet, total: QUESTIONS.length + 1 };
}

export const isVat = (profile: Profile) => /^VAT/i.test(profile.q.regime ?? '');
export const needsNumber = (profile: Profile, gross: number) => gross >= (isVat(profile) ? 0.01 : SMALL_SALE);

export interface Transaction {
  ref: string;
  day: string;
  customer: string;
  items: string;
  gross: number;
}

/** Paid sales between two days, oldest first. */
export function transactions(invoices: Invoice[], from: string, to: string): Transaction[] {
  return invoices
    .map((i) => ({
      ref: i.invoiceNo,
      day: dayKey(i.date),
      customer: i.customerName.trim() || 'Walk-in',
      items: i.rows.map((r) => (r.quantity > 1 ? `${r.itemName || r.sku} ×${r.quantity}` : r.itemName || r.sku)).join(', '),
      gross: i.total,
      paid: isPaid(i.status),
    }))
    .filter((t) => t.paid && t.day >= from && t.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || a.ref.localeCompare(b.ref))
    .map(({ paid: _, ...t }) => t);
}

export type Mode = 'day' | 'month' | 'quarter' | 'year';

/** The first and last day of the period that contains `day`. */
export function period(mode: Mode, day: string) {
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  const pad = (n: number) => String(n).padStart(2, '0');
  const end = (m: number) => `${year}-${pad(m)}-${pad(new Date(year, m, 0).getDate())}`;
  if (mode === 'day') return { from: day, to: day, label: day };
  if (mode === 'month') return { from: `${year}-${pad(month)}-01`, to: end(month), label: day.slice(0, 7) };
  const quarter = Math.ceil(month / 3);
  if (mode === 'quarter') return { from: `${year}-${pad(quarter * 3 - 2)}-01`, to: end(quarter * 3), label: `${year} Q${quarter}` };
  return { from: `${year}-01-01`, to: `${year}-12-31`, label: String(year) };
}

export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [y, m] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  while (months.length < 240) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > to.slice(0, 7)) break;
    months.push(key);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return months;
}

export function previousMonth(day: string): string {
  const [y, m] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Invoice numbers by month: sale reference (or "agg:day") to the number written. */
export type Numbers = Record<string, Record<string, string>>;
export const numberOf = (numbers: Numbers, key: string, day: string) => numbers[day.slice(0, 7)]?.[key] ?? '';
export const cleanNumber = (value: string) => value.replace(/[<>]/g, '').trim().slice(0, 40);

export function isDuplicate(numbers: Numbers, key: string, value: string) {
  const wanted = value.toLowerCase();
  return !!wanted && Object.values(numbers).some((month) => Object.entries(month).some(([k, v]) => k !== key && String(v).toLowerCase() === wanted));
}

/** One line for each day, with the small sales that may share one invoice. */
export function dailySummary(list: Transaction[], profile: Profile) {
  const days = new Map<string, Transaction[]>();
  for (const t of list) days.set(t.day, [...(days.get(t.day) ?? []), t]);
  return [...days].map(([day, all]) => {
    const small = all.filter((t) => t.gross < SMALL_SALE);
    const smallTotal = money(small.reduce((sum, t) => sum + t.gross, 0));
    return { day, count: all.length, gross: money(all.reduce((sum, t) => sum + t.gross, 0)), smallCount: small.length, smallTotal, needsCombined: !isVat(profile) && smallTotal >= SMALL_SALE };
  });
}

export function yearTotals(invoices: Invoice[], year: string) {
  const add = (rows: { count: number; gross: number }[]) => ({ count: rows.reduce((s, r) => s + r.count, 0), gross: money(rows.reduce((s, r) => s + r.gross, 0)) });
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    const list = transactions(invoices, `${month}-01`, `${month}-31`);
    return { month, count: list.length, gross: money(list.reduce((s, t) => s + t.gross, 0)) };
  });
  return { months, quarters: [0, 1, 2, 3].map((q) => add(months.slice(q * 3, q * 3 + 3))), year: add(months) };
}

export interface Check {
  serious: boolean;
  text: string;
}

const digits = (value: string) => {
  const found = /(\d+)\D*$/.exec(value);
  return found ? Number(found[1]) : null;
};

/** Problems with the invoice booklet and with the numbers written for these sales. */
export function bookChecks(profile: Profile, numbers: Numbers, list: Transaction[], today: string): Check[] {
  const checks: Check[] = [];
  const first = digits(profile.seriesFrom);
  const last = digits(profile.seriesTo);
  const range = `${profile.seriesFrom} to ${profile.seriesTo}`;
  if (first !== null && last !== null && last >= first) {
    const used = Object.values(numbers).flatMap((m) => Object.values(m)).map(digits).filter((n): n is number => n !== null && n >= first && n <= last);
    const left = last - Math.max(first - 1, ...used);
    if (left <= 0) checks.push({ serious: true, text: `Your invoice booklet (${range}) looks used up. Get the next one before you issue more.` });
    else if (left <= Math.max(25, Math.round((last - first + 1) * 0.1))) checks.push({ serious: false, text: `Only about ${left} numbers are left in your booklet (${range}). Time to order the next one.` });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(profile.atpValid)) {
    const days = Math.round((Date.parse(profile.atpValid) - Date.parse(today)) / 86400000);
    if (days < 0) checks.push({ serious: true, text: `Your booklet approval (ATP) ended on ${profile.atpValid}. Ask your tax office or printer what to do.` });
    else if (days <= 60) checks.push({ serious: false, text: `Your booklet approval (ATP) ends in ${days} ${days === 1 ? 'day' : 'days'} (${profile.atpValid}). Plan the renewal.` });
  }
  if (profile.q.method === 'None yet') checks.push({ serious: false, text: 'You answered that you have no way to issue invoices yet. A BIR-approved way is needed.' });
  if (profile.q.registered === 'Not yet') checks.push({ serious: false, text: 'You answered that you are not BIR-registered yet. Talk to your accountant or the tax office.' });

  const entered = list.flatMap((t) => {
    const value = numberOf(numbers, t.ref, t.day);
    const n = digits(value);
    return n === null ? [] : [{ value, n }];
  });
  const some = (values: (string | number)[], most: number) => values.slice(0, most).join(', ') + (values.length > most ? '…' : '');
  if (first !== null && last !== null) {
    const outside = entered.filter((e) => e.n < first || e.n > last);
    if (outside.length) checks.push({ serious: true, text: `Outside your booklet range (${range}): ${some(outside.map((e) => e.value), 5)}. Check for a typo.` });
  }
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const e of entered) (seen.has(e.value.toLowerCase()) ? repeated : seen).add(e.value.toLowerCase());
  if (repeated.size) checks.push({ serious: true, text: `The same number is on more than one sale: ${some([...repeated], 5)}. Use each number once.` });
  const ordered = [...new Set(entered.map((e) => e.n))].sort((a, b) => a - b);
  const missing = ordered.flatMap((n, i) => {
    const gap = i ? n - ordered[i - 1]! : 1;
    // Large jumps are usually a new booklet, not missing numbers.
    return gap > 1 && gap <= 21 ? Array.from({ length: gap - 1 }, (_, k) => ordered[i - 1]! + k + 1) : [];
  });
  if (missing.length) checks.push({ serious: false, text: `Numbers not matched to a sale in this period: ${some(missing, 12)}. This is fine if they were cancelled or used elsewhere.` });
  return checks;
}

export function bookRows(profile: Profile, numbers: Numbers, list: Transaction[], label: string): (string | number)[][] {
  return [
    ['Cash Receipts Book / Sales Journal'],
    [profile.regName || '(registered name not set)', `TIN: ${profile.tin || '-'}`, `Period: ${label}`],
    [],
    ['Date', 'BIR invoice no.', 'Internal ref', 'Customer', 'Particulars', 'Gross amount'],
    ...list.map((t) => [t.day, numberOf(numbers, t.ref, t.day), t.ref, t.customer, t.items, t.gross]),
    [],
    ['', '', '', '', 'TOTAL GROSS SALES', money(list.reduce((s, t) => s + t.gross, 0))],
    [],
    [DISCLAIMER],
  ];
}

export function totalRows(profile: Profile, totals: ReturnType<typeof yearTotals>, year: string): (string | number)[][] {
  return [
    [`Gross sales summary ${year}`],
    [profile.regName || '(registered name not set)', `TIN: ${profile.tin || '-'}`],
    [],
    ['Month', 'Sales count', 'Gross sales'],
    ...totals.months.map((m) => [m.month, m.count, m.gross]),
    [],
    ...totals.quarters.map((q, i) => [`Q${i + 1} ${year}`, q.count, q.gross]),
    [`Year ${year}`, totals.year.count, totals.year.gross],
    [],
    [DISCLAIMER],
  ];
}
