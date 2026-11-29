// The server functions' view of the current shop. Add one line here for every new shop (a test checks this).
import maxcyn from '../shops/maxcyn/shop.json' with { type: 'json' };

const shops = { maxcyn };
const shop = shops[process.env.VITE_SHOP || 'maxcyn'] || maxcyn;

export const shopIds = Object.keys(shops);
export default {
  shopName: shop.name,
  logo: shop.logo,
  theme: shop.theme,
  currency: shop.currency,
  locale: shop.locale,
  supabaseUrl: shop.supabase.url,
  supabaseAnonKey: shop.supabase.anonKey,
};
