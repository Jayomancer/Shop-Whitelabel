import type { ShopConfig, Theme } from './shop';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Blend two colors: 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, amount: number): string {
  const to = channels(b);
  return '#' + channels(a).map((v, i) => Math.round(v * (1 - amount) + to[i]! * amount).toString(16).padStart(2, '0')).join('');
}

export function themeCss(theme: Theme, headingFont: string): string {
  const vars = {
    'brand-primary': theme.primary,
    'brand-dark': theme.primaryDark,
    'brand-secondary': theme.secondary,
    'brand-accent': theme.accent,
    'brand-soft': theme.soft,
    'brand-paper': mix(theme.soft, '#ffffff', 0.82),
    'brand-font': `'${headingFont}', system-ui, sans-serif`,
  };
  return `:root{${Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(';')}}`;
}

/** Returns what is wrong with a shop's settings. An empty list means it can be published. */
export function shopProblems(shop: ShopConfig): string[] {
  const problems: string[] = [];
  if (!shop.name.trim()) problems.push('name is empty');
  if (!shop.categories.length) problems.push('add at least one category');
  for (const [key, value] of Object.entries(shop.theme)) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) problems.push(`theme.${key} must look like #1F2F52`);
  }
  if (!/^[A-Za-z0-9 ]+$/.test(shop.headingFont)) problems.push('headingFont may only use letters, numbers and spaces');
  if (!/^[A-Z]{3}$/.test(shop.currency)) problems.push('currency must be a 3-letter code');
  if (/sb_secret_|service_role/.test(shop.supabase.anonKey)) problems.push('supabase.anonKey must be a public key');
  const jwt = shop.supabase.anonKey.split('.')[1];
  if (jwt && atob(jwt.replaceAll('-', '+').replaceAll('_', '/')).includes('service_role')) problems.push('supabase.anonKey is a secret key');
  if (problems.length) return problems;
  // Text must stay readable on the brand colors.
  const pairs: [string, string, string][] = [
    ['white text on primary', '#ffffff', shop.theme.primary],
    ['white text on primaryDark', '#ffffff', shop.theme.primaryDark],
    ['primaryDark text on accent', shop.theme.primaryDark, shop.theme.accent],
    ['primaryDark text on soft', shop.theme.primaryDark, shop.theme.soft],
  ];
  for (const [label, a, b] of pairs) if (contrast(a, b) < 4.5) problems.push(`${label} is hard to read`);
  return problems;
}
