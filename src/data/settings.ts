/** Shop settings the owner changes in the app. The current app reads the same rows. */
import shop from '@shop';
import { parseList } from '../core/format';
import { readMethods, withPayment, type PayMethod, type PayNotes } from '../core/payment';
import type { Json } from '../core/page';
import { loadPageConfig } from './pages';
import { supabase } from './supabase';

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function readSettings(keys: string[]): Promise<Record<string, string>> {
  const rows = check(await supabase.from('settings').select('key,value').in('key', keys)) ?? [];
  return Object.fromEntries(rows.map((r) => [r.key as string, String(r.value ?? '')]));
}

export async function saveSettings(values: Record<string, string>): Promise<void> {
  const rows = Object.entries(values).map(([key, value]) => ({ key, value }));
  const saved = check(await supabase.from('settings').upsert(rows, { onConflict: 'key' }).select('key'));
  if (!saved?.length) throw new Error('The settings were not saved. Only admins can change them.');
}

/** Changes part of the published page settings, keeping the rest as it is right now. */
export async function updatePageConfig(change: (config: Json) => Json): Promise<void> {
  const config = change(await loadPageConfig());
  const saved = check(await supabase.from('store_page_config').upsert({ id: true, config, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select('id'));
  if (!saved?.length) throw new Error('The settings were not saved. Only admins can change them.');
}

export async function loadInvoiceSettings() {
  const saved = await readSettings(['businessPhone', 'businessAddress', 'invoiceDisclaimer', 'paymentMethods']);
  return {
    phone: saved.businessPhone ?? '',
    address: saved.businessAddress ?? '',
    disclaimer: saved.invoiceDisclaimer ?? '',
    methods: readMethods(saved.paymentMethods),
  };
}

export type InvoiceSettings = Awaited<ReturnType<typeof loadInvoiceSettings>>;

/** Saves the payment methods for receipts and copies them to checkout. */
export async function savePayment(methods: PayMethod[], notes: PayNotes): Promise<void> {
  const kept = methods.filter((m) => m.label.trim()).map((m) => ({ label: m.label.trim(), name: m.name.trim(), number: m.number.trim(), qrUrl: m.qrUrl }));
  await saveSettings({ paymentMethods: JSON.stringify(kept) });
  await updatePageConfig((config) => withPayment(config, kept, notes));
}

export interface ReceiptInfo extends InvoiceSettings {
  customer: { phone: string; address: string };
}

/** Extra receipt details. A receipt still prints when they cannot be read. */
export async function loadReceiptInfo(customerName: string): Promise<ReceiptInfo | null> {
  try {
    const [settings, customer] = await Promise.all([
      loadInvoiceSettings(),
      supabase.from('customers').select('phone,address').eq('name', customerName).maybeSingle(),
    ]);
    return { ...settings, customer: { phone: String(customer.data?.phone ?? ''), address: String(customer.data?.address ?? '') } };
  } catch {
    return null;
  }
}

export async function loadCategorySettings() {
  const saved = await readSettings(['invCategories', 'defaultInvCategory', 'expCategories', 'defaultExpCategory', 'skuTypes']);
  return {
    inventory: parseList(saved.invCategories, shop.categories),
    usualInventory: saved.defaultInvCategory ?? '',
    expenses: parseList(saved.expCategories, shop.expenseCategories),
    usualExpense: saved.defaultExpCategory ?? '',
    skuTypes: parseList(saved.skuTypes, []),
  };
}

export async function changePassword(current: string, next: string): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) throw new Error('Sign out and sign in again, then try once more.');
  const check1 = await supabase.auth.signInWithPassword({ email, password: current });
  if (check1.error) throw new Error('The current password is not correct.');
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(error.message);
}
