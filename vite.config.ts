import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import type { ShopConfig } from './src/core/shop';
import { shopProblems, themeCss } from './src/core/theme.ts';

// One codebase, many shops: the VITE_SHOP variable picks the folder in shops/.
const id = process.env.VITE_SHOP || 'maxcyn';

/** Writes the shop's name, icons, font and colors into the page and the web manifest. */
function shopPage(shop: ShopConfig): Plugin {
  const manifest = JSON.stringify({
    name: shop.name,
    short_name: shop.name,
    description: shop.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: shop.theme.primaryDark,
    theme_color: shop.theme.primaryDark,
    icons: [{ src: shop.appIcon, sizes: '192x192', type: 'image/png' }],
  });
  return {
    name: 'shop-page',
    transformIndexHtml: () => [
      { tag: 'title', children: shop.name, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'description', content: shop.tagline }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', content: shop.theme.primaryDark }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'icon', href: shop.appIcon }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${shop.headingFont.replaceAll(' ', '+')}:wght@600&display=swap` }, injectTo: 'head' },
      { tag: 'style', children: themeCss(shop.theme, shop.headingFont), injectTo: 'head' },
    ],
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
    },
  };
}

export default defineConfig(async () => {
  const file = fileURLToPath(new URL(`./shops/${id}/shop.ts`, import.meta.url));
  const shop = (await runnerImport<{ default: ShopConfig }>(file)).module.default;
  const problems = shopProblems(shop);
  if (problems.length) throw new Error(`shops/${id}/shop.ts: ${problems.join('; ')}`);
  return {
    plugins: [react(), shopPage(shop)],
    publicDir: `shops/${id}/public`,
    resolve: { alias: { '@shop': file } },
  };
});
