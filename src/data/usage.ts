import { readUsage } from '../core/usage';
import { supabase } from './supabase';

export async function loadUsage() {
  const { data, error } = await supabase.rpc('get_usage_stats');
  if (error) throw new Error(error.message);
  return readUsage(data);
}
