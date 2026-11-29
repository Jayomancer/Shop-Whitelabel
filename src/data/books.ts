import { readProfile, type Numbers, type Profile } from '../core/books';
import { supabase } from './supabase';

export type Checklist = Record<string, Record<string, string>>;

function parse(value: unknown): Record<string, string> {
  try {
    const found: unknown = JSON.parse(String(value));
    return found && typeof found === 'object' ? (found as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export async function loadBooks(): Promise<{ profile: Profile; numbers: Numbers; checklist: Checklist }> {
  const rows: { key: string; value: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('settings').select('key,value').like('key', 'bir\\_%').order('key').range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }
  const numbers: Numbers = {};
  const checklist: Checklist = {};
  let profile = readProfile(null);
  for (const row of rows) {
    if (row.key === 'bir_profile') profile = readProfile(parse(row.value));
    else if (/^bir_inv_\d{4}-\d{2}$/.test(row.key)) numbers[row.key.slice(8)] = parse(row.value);
    else if (/^bir_chk_\d{4}-\d{2}$/.test(row.key)) checklist[row.key.slice(8)] = parse(row.value);
  }
  return { profile, numbers, checklist };
}

async function put(key: string, value: unknown): Promise<void> {
  const { error } = await supabase.from('settings').upsert({ key, value: JSON.stringify(value) });
  if (error) throw new Error(error.message);
}

export const saveProfile = (profile: Profile) => put('bir_profile', profile);

/** Changes one entry of a month, reading the newest copy first. An empty value removes it. */
export async function saveMonthEntry(kind: 'inv' | 'chk', month: string, name: string, value: string): Promise<void> {
  const key = `bir_${kind}_${month}`;
  const { data, error } = await supabase.from('settings').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(error.message);
  const entries = data ? parse(data.value) : {};
  if (value) entries[name] = value;
  else delete entries[name];
  await put(key, entries);
}
