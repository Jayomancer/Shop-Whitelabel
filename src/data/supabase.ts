import { createClient } from '@supabase/supabase-js';
import shop from '@shop';

const env = import.meta.env;

/** The shop file holds the public connection values; Vercel variables can replace them for a test database. */
export const supabase = createClient(
  (env.VITE_SHOP_SUPABASE_URL as string | undefined) || shop.supabase.url,
  (env.VITE_SHOP_SUPABASE_KEY as string | undefined) || shop.supabase.anonKey,
);
