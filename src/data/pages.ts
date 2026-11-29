import type { Json } from '../core/page';
import { obj } from '../core/page';
import { supabase } from './supabase';

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function loadPageConfig(): Promise<Json> {
  return obj(check(await supabase.from('store_page_config').select('config').eq('id', true).maybeSingle())?.config);
}

export interface Version {
  id: string;
  kind: string;
  config: Json;
  createdAt: string;
  createdBy: string | null;
}

export async function listVersions(): Promise<Version[]> {
  return check(
    await supabase.from('store_page_versions').select('id,kind,config,createdAt:created_at,createdBy:created_by').order('created_at', { ascending: false }).limit(15),
  ) as unknown as Version[];
}

export async function saveDraft(config: Json, email: string): Promise<void> {
  const old = check(await supabase.from('store_page_versions').select('id').eq('kind', 'draft'));
  // Add the new draft before removing old ones, so a failure never loses the draft.
  check(await supabase.from('store_page_versions').insert({ kind: 'draft', config, note: 'Draft', created_by: email }));
  if (old?.length) check(await supabase.from('store_page_versions').delete().in('id', old.map((r) => r.id)));
}

export async function discardDraft(): Promise<void> {
  check(await supabase.from('store_page_versions').delete().eq('kind', 'draft'));
}

/** Makes the settings live. With history on, the version being replaced is kept first. */
export async function publishPage(design: Json, replaced: Json, email: string, keepHistory: boolean): Promise<void> {
  // Live selling has its own screen, so an older design never switches it back.
  const config = 'live' in replaced ? { ...design, live: replaced.live } : design;
  if (keepHistory && Object.keys(replaced).length) {
    check(await supabase.from('store_page_versions').insert({ kind: 'history', config: replaced, note: 'Before a publish', created_by: email }));
  }
  check(await supabase.from('store_page_config').upsert({ id: true, config, updated_at: new Date().toISOString() }, { onConflict: 'id' }));
  if (keepHistory) {
    const old = check(await supabase.from('store_page_versions').select('id').eq('kind', 'history').order('created_at', { ascending: false }).range(25, 200));
    if (old?.length) await supabase.from('store_page_versions').delete().in('id', old.map((r) => r.id));
  }
}

/** Anonymous visit counts. Failures are ignored: they must never disturb a visitor. */
export function trackVisit(event: string, section: string | null = null): void {
  let sid = '';
  try {
    sid = sessionStorage.getItem('jtl_sid') ?? crypto.randomUUID();
    sessionStorage.setItem('jtl_sid', sid);
  } catch {
    sid = crypto.randomUUID();
  }
  void supabase.from('landing_events').insert({ sid, event, section }).then(undefined, () => undefined);
}

export async function visitCounts(days: number): Promise<Record<string, number>> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const names = ['view', 'shop', 'messenger', 'call', 'directions'];
  const results = await Promise.all(
    names.map((event) => supabase.from('landing_events').select('id', { count: 'exact', head: true }).eq('event', event).gte('created_at', since)),
  );
  return Object.fromEntries(names.map((name, i) => [name, results[i]!.count ?? 0]));
}
