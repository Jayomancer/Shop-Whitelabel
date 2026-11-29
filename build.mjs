// Fills the __TOKENS__ in index.html and robots.txt from shop.config.js and writes the site to public/.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import config from './shop.config.js';
import { recolor, variables } from './theme.mjs';

const clean = (key) => {
  const value = String(config[key] ?? '').replaceAll("'", '’');
  if (/["<>\\`\r\n]/.test(value)) throw new Error(`shop.config.js: "${key}" contains a character that is not allowed.`);
  return value;
};

for (const [key, value] of Object.entries(config.theme)) {
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error(`shop.config.js: theme.${key} must look like #1F2F52.`);
}
const font = clean('headingFont');
if (!/^[A-Za-z0-9 ]+$/.test(font)) throw new Error('shop.config.js: "headingFont" may only use letters, numbers and spaces.');
const categories = config.categories.map((c) => String(c).replace(/['"<>\\`\r\n]/g, '').trim()).filter(Boolean);
if (!categories.length) throw new Error('shop.config.js: add at least one category.');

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
  __APP_ICON__: clean('appIcon'),
  __HERO_IMAGE__: clean('heroImage'),
  __TAGLINE__: clean('tagline'),
  __SHOP_INITIAL__: clean('shopName').charAt(0).toUpperCase(),
  __FONT_QUERY__: font.replaceAll(' ', '+'),
  __CATEGORIES__: JSON.stringify(categories),
  __DEFAULT_CATEGORY__: categories[0],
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
  let source = readFileSync(file, 'utf8');
  if (file === 'index.html') {
    const css = readFileSync('brand.css', 'utf8').replaceAll('Fredoka', font);
    // Added at the very end of the file so it wins over the page's own styles.
    source = recolor(source, config.theme) + `\n<style id="brandTheme">${variables(config.theme)}\n${css}</style>\n`;
  }
  const text = source.replace(/__[A-Z][A-Z_]*?__/g, (t) => (Object.hasOwn(tokens, t) ? tokens[t] : t));
  writeFileSync(`public/${file}`, text);
}

rmSync('public', { recursive: true, force: true });
mkdirSync('public');
for (const dir of ['assets', 'vendor']) cpSync(dir, `public/${dir}`, { recursive: true });
fill('index.html');
fill('robots.txt');
writeFileSync('public/manifest.webmanifest', JSON.stringify({
  name: config.shopName,
  short_name: config.shortName,
  description: config.tagline,
  start_url: '/',
  display: 'standalone',
  background_color: config.theme.primaryDark,
  theme_color: config.theme.primaryDark,
  icons: [{ src: config.appIcon, sizes: '192x192', type: 'image/png' }, { src: config.logo, sizes: '320x320', type: 'image/png' }],
}));
console.log(`Built public/ for ${tokens.__SHOP_NAME__}`);
