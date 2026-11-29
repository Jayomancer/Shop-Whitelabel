// Fills the __TOKENS__ in index.html and robots.txt from shop.config.js and writes the site to public/.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import config from './shop.config.js';

const clean = (key) => {
  const value = String(config[key] ?? '').replaceAll("'", '’');
  if (/["<>\\`\r\n]/.test(value)) throw new Error(`shop.config.js: "${key}" contains a character that is not allowed.`);
  return value;
};

const tokens = {
  __SHOP_NAME__: clean('shopName'),
  __SHOP_NAME_UPPER__: clean('shopName').toUpperCase(),
  __SHOP_NAME_URL__: encodeURIComponent(clean('shopName')),
  __SHORT_NAME_URL__: encodeURIComponent(clean('shortName')),
  __CITY__: clean('city'),
  __CITY_UPPER__: clean('city').toUpperCase(),
  __ADDRESS__: clean('address'),
  __PHONE__: clean('phone'),
  __LOGO__: clean('logo'),
  __MESSENGER__: clean('messenger'),
  __FACEBOOK__: clean('facebook'),
  __MAP_URL__: clean('mapUrl'),
  __MAP_QUERY__: clean('mapQuery'),
  __SITE_URL__: clean('siteUrl').replace(/\/+$/, ''),
  __USERNAME_DOMAIN__: clean('usernameDomain'),
  __SUPABASE_URL__: clean('supabaseUrl'),
  __SUPABASE_ANON_KEY__: clean('supabaseAnonKey'),
  __SUPABASE_REF__: new URL(config.supabaseUrl).hostname.split('.')[0],
};

function fill(file) {
  const text = readFileSync(file, 'utf8').replace(/__[A-Z][A-Z_]*?__/g, (t) => (Object.hasOwn(tokens, t) ? tokens[t] : t));
  writeFileSync(`public/${file}`, text);
}

rmSync('public', { recursive: true, force: true });
mkdirSync('public');
for (const dir of ['assets', 'vendor']) cpSync(dir, `public/${dir}`, { recursive: true });
fill('index.html');
fill('robots.txt');
console.log(`Built public/ for ${tokens.__SHOP_NAME__}`);
