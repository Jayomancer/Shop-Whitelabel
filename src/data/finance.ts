import shop from '@shop';
import type { Consignment, Contribution, Customer, Expense, Fund, Movement } from '../core/finance';
import { parseList } from '../core/format';
import { readMoneyConfig, type MoneyConfig } from '../core/money-config';
import { today, toStoredDate } from '../core/sales';
import { supabase } from './supabase';

type Result<T> = { data: T; error: { message: string } | null };
function check<T>(result: Result<T>): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
async function readAll<T>(query: (from: number, to: number) => PromiseLike<Result<unknown>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await query(from, from + 999)) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

/** Fails loudly when an update or delete matched nothing. */
function changed(result: Result<unknown[] | null>) {
  if (!check(result)?.length) throw new Error('That record no longer exists. Reload and try again.');
}

// ───────────── Customers ─────────────
export const listCustomers = () =>
  readAll<Customer>((a, b) => supabase.from('customers').select('name,phone,email,address,notes').order('name').range(a, b));

export async function saveCustomer(customer: Customer, originalName: string | null): Promise<void> {
  const c = { ...customer, name: customer.name.trim() };
  if (originalName === null) {
    const { error } = await supabase.from('customers').insert(c);
    if (error) throw new Error(error.code === '23505' ? 'A customer with this name already exists.' : error.message);
    return;
  }
  // The database renames the customer on their past sales too.
  const result = check(
    await supabase.rpc('rename_customer', { p_original_name: originalName, p_name: c.name, p_phone: c.phone, p_email: c.email, p_address: c.address, p_notes: c.notes }),
  ) as { status: string; message?: string };
  if (result.status !== 'success') throw new Error(result.message ?? 'Could not save the customer.');
}

export async function deleteCustomer(name: string): Promise<void> {
  changed(await supabase.from('customers').delete().eq('name', name).select('name'));
}

// ───────────── Expenses ─────────────
export const listExpenses = () =>
  readAll<Expense>((a, b) =>
    supabase.from('expenses').select('id,date,category,description,amount,paymentMethod:payment_method,autoApply:auto_apply').order('date', { ascending: false }).order('id', { ascending: false }).range(a, b),
  );

export type NewExpense = Omit<Expense, 'id'>;
const expenseRow = (e: NewExpense) => ({ date: e.date, category: e.category, description: e.description.trim(), amount: e.amount, payment_method: e.paymentMethod, auto_apply: e.autoApply });

export async function saveExpense(expense: NewExpense, id: number | null): Promise<void> {
  if (id === null) check(await supabase.from('expenses').insert(expenseRow(expense)));
  else changed(await supabase.from('expenses').update(expenseRow(expense)).eq('id', id).select('id'));
}

/** Adds several expenses at once, dated now, as cash. The database saves all or none. */
export async function addExpenses(rows: { description: string; amount: number }[], autoApply: boolean): Promise<void> {
  const saved = await readSettings(['defaultExpCategory']);
  const category = saved.defaultExpCategory || 'Other Operating Expense';
  const date = toStoredDate(today());
  check(await supabase.from('expenses').insert(rows.map((r) => expenseRow({ ...r, date, category, paymentMethod: 'Cash', autoApply }))));
}

export async function deleteExpense(id: number): Promise<void> {
  changed(await supabase.from('expenses').delete().eq('id', id).select('id'));
}

async function readSettings(keys: string[]): Promise<Record<string, string>> {
  const rows = check(await supabase.from('settings').select('key,value').in('key', keys)) ?? [];
  return Object.fromEntries(rows.map((r) => [r.key as string, r.value as string]));
}

function parseJson(value: string | undefined): unknown {
  try {
    return JSON.parse(value ?? '');
  } catch {
    return null;
  }
}

export async function loadExpenseChoices() {
  const saved = await readSettings(['expCategories', 'defaultExpCategory', 'paymentMethods']);
  const categories = parseList(saved.expCategories, shop.expenseCategories);
  const raw = parseJson(saved.paymentMethods);
  const methods = (Array.isArray(raw) ? raw : [])
    .map((m: unknown) => (typeof m === 'string' ? m : String((m as { label?: unknown } | null)?.label ?? '')).trim())
    .filter(Boolean);
  return {
    categories,
    usual: categories.includes(saved.defaultExpCategory ?? '') ? saved.defaultExpCategory! : categories[0]!,
    methods: methods.length ? [...new Set(methods)] : shop.money.paymentMethods,
  };
}

export async function saveExpenseCategories(categories: string[]): Promise<void> {
  check(await supabase.from('settings').upsert({ key: 'expCategories', value: JSON.stringify(categories) }));
}

// ───────────── Consignment (needed for report costs) ─────────────
export async function loadConsignment(): Promise<Consignment> {
  const [settlements, items, saved] = await Promise.all([
    readAll<Consignment['settlements'][number]>((a, b) =>
      supabase.from('consignment_settlements').select('saleId:sale_id,type:settlement_type,value:settlement_value,status').order('id').range(a, b),
    ),
    readAll<Consignment['items'][number]>((a, b) =>
      supabase.from('inventory').select('sku,consignPercent:consign_percent,supplierName:supplier_name').eq('is_consigned', true).order('sku').range(a, b),
    ),
    readSettings(['consignorDefaults']),
  ]);
  const defaults = parseJson(saved.consignorDefaults);
  return { settlements, items, defaults: defaults && typeof defaults === 'object' ? (defaults as Record<string, number>) : {} };
}

// ───────────── Money tracker ─────────────
export async function loadMoney() {
  const [movements, funds, contributions] = await Promise.all([
    readAll<Movement>((a, b) =>
      supabase.from('cash_transactions').select('id,date:occurred_at,type,account,category,description,amount,transferId:transfer_id')
        .order('occurred_at', { ascending: false }).order('created_at', { ascending: false }).order('id').range(a, b),
    ),
    readAll<Fund>((a, b) => supabase.from('money_savings_funds').select('id,name,account:held_in_account,monthlyTarget:monthly_target').order('created_at').range(a, b)),
    readAll<Contribution>((a, b) =>
      supabase.from('money_savings_contributions').select('id,fundId:fund_id,date:occurred_at,amount,description')
        .order('occurred_at', { ascending: false }).order('id').range(a, b),
    ),
  ]);
  const config = readMoneyConfig(parseJson((await readSettings(['money_config'])).money_config), shop.money.accounts);
  return { movements, funds, contributions, config };
}

/** Reads the newest saved choices first, so a change made on another device is not lost. */
export async function saveMoneyConfig(change: (config: MoneyConfig) => MoneyConfig): Promise<void> {
  const raw = parseJson((await readSettings(['money_config'])).money_config);
  const next = { ...(raw as object | null), ...change(readMoneyConfig(raw, shop.money.accounts)) };
  check(await supabase.from('settings').upsert({ key: 'money_config', value: JSON.stringify(next) }));
}

/** Old records get the new name first, then the list. Running it again finishes a change that stopped halfway. */
export async function renameAccount(from: string, to: string, wasUsualSavings: boolean): Promise<void> {
  check(await supabase.from('cash_transactions').update({ account: to }).eq('account', from));
  check(await supabase.from('money_savings_funds').update({ held_in_account: to }).eq('held_in_account', from));
  // Funds with no account of their own follow the usual savings account, so they move with it.
  if (wasUsualSavings) check(await supabase.from('money_savings_funds').update({ held_in_account: to }).is('held_in_account', null));
  await saveMoneyConfig((c) => ({ ...c, accounts: c.accounts.map((a) => (a === from ? to : a)) }));
}

export async function renameCategory(from: string, to: string): Promise<void> {
  check(await supabase.from('cash_transactions').update({ category: to }).eq('category', from));
  await saveMoneyConfig((c) => ({ ...c, cats: c.cats.map((x) => (x === from ? to : x)) }));
}

export type NewMovement = Omit<Movement, 'id'>;
const movementRow = (m: NewMovement) => ({
  occurred_at: m.date, type: m.type, account: m.account, category: m.category, description: m.description, amount: m.amount, transfer_id: m.transferId,
});

/** A transfer is two rows saved together, so both are written in one request. */
export async function addMovements(rows: NewMovement[]): Promise<void> {
  check(await supabase.from('cash_transactions').insert(rows.map(movementRow)));
}

export async function updateMovements(rows: Movement[]): Promise<void> {
  // Upsert changes every row in one request, so a transfer can never be half changed.
  changed(await supabase.from('cash_transactions').upsert(rows.map((m) => ({ id: m.id, ...movementRow(m) }))).select('id'));
}

export async function deleteMovement(movement: Movement): Promise<void> {
  const query = supabase.from('cash_transactions').delete();
  changed(await (movement.transferId ? query.eq('transfer_id', movement.transferId) : query.eq('id', movement.id)).select('id'));
}

export async function addContribution(c: Omit<Contribution, 'id'>, account: string): Promise<void> {
  changed(await supabase.from('money_savings_funds').update({ held_in_account: account }).eq('id', c.fundId).select('id'));
  check(await supabase.from('money_savings_contributions').insert({ fund_id: c.fundId, occurred_at: c.date, amount: c.amount, description: c.description }));
}

export async function deleteContribution(id: string): Promise<void> {
  changed(await supabase.from('money_savings_contributions').delete().eq('id', id).select('id'));
}

export async function addFund(name: string): Promise<void> {
  const { error } = await supabase.from('money_savings_funds').insert({ name: name.trim() });
  if (error) throw new Error(error.code === '23505' ? 'A savings fund with this name already exists.' : error.message);
}

export async function saveFundTarget(id: string, monthlyTarget: number): Promise<void> {
  changed(await supabase.from('money_savings_funds').update({ monthly_target: monthlyTarget }).eq('id', id).select('id'));
}
