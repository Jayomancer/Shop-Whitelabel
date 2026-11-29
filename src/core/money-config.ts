/** Your own money accounts and categories. Saved as `money_config`, the same setting the previous app uses. */
import { MONEY_IN, MONEY_OUT, type Fund, type Movement } from './finance';

/** The previous app always keeps this account, so it cannot be renamed or removed. */
export const CASH = 'Cash on Hand';
export const NAME_LIMIT = 30;
const DEFAULT_CATEGORIES = ['Opening Balance', 'Product Sales', 'Inventory Purchase', 'Business Expense', 'Personal Withdrawal', 'Personal Money Added', 'Other Income', 'Other'];
/** Used by the app for moves between accounts. */
const RESERVED = 'transfer';

export interface MoneyConfig {
  accounts: string[];
  cats: string[];
}

const names = (value: unknown): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && v.trim() !== ''))] : [];

/** The saved choices, filled in with the shop's own accounts when nothing is saved. */
export function readMoneyConfig(saved: unknown, shopAccounts: string[]): MoneyConfig {
  const raw = (saved ?? {}) as { accounts?: unknown; cats?: unknown };
  const accounts = names(raw.accounts).length ? names(raw.accounts) : [...shopAccounts];
  if (!accounts.includes(CASH)) accounts.unshift(CASH);
  const cats = names(raw.cats);
  return { accounts, cats: cats.length ? cats : [...DEFAULT_CATEGORIES] };
}

/** Where savings are kept when a fund does not say. */
export const usualSavings = (accounts: string[], preferred: string) => (accounts.includes(preferred) ? preferred : (accounts[1] ?? accounts[0]!));

/** The categories offered for money in or out. Your own categories are offered for both. */
export function categoriesFor(type: 'in' | 'out', cats: string[]): string[] {
  const known = [...MONEY_IN, ...MONEY_OUT];
  const list = [...(type === 'in' ? MONEY_IN : MONEY_OUT).filter((c) => cats.includes(c)), ...cats.filter((c) => !known.includes(c))];
  return list.length ? list : ['Other'];
}

/** Why a new name cannot be used, or an empty string when it can. */
export function nameProblem(name: string, taken: string[]): string {
  const clean = name.trim();
  if (!clean) return 'Type a name.';
  if (clean.length > NAME_LIMIT) return `Use ${NAME_LIMIT} letters or fewer.`;
  if (clean.toLowerCase() === RESERVED) return '"Transfer" is used by the app. Choose another name.';
  if (taken.some((t) => t.toLowerCase() === clean.toLowerCase())) return 'That name is already used.';
  return '';
}

/** How many records still use an account. It can only be removed when this is zero. */
export function accountUse(name: string, movements: Movement[], funds: (Fund & { total: number; usual: boolean })[]): number {
  return movements.filter((m) => m.account === name).length + funds.filter((f) => f.account === name && (f.total !== 0 || !f.usual)).length;
}

/** Swaps an account with its neighbour. Cash on Hand stays first. */
export function moveAccount(accounts: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (accounts[index] === CASH || accounts[to] === undefined || accounts[to] === CASH) return accounts;
  const next = [...accounts];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
