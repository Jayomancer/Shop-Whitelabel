/** Everything that differs between shops. Stored in the shop_config table, never hardcoded in pages. */
export interface Brand {
  shopName: string;
  tagline: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  lowStockAt: number;
  currency: string;
  locale: string;
  invoicePrefix: string;
  categories: string[];
  defaultConsignPercent: number;
}

export const DEFAULT_BRAND: Brand = {
  shopName: 'My Shop',
  tagline: 'Point of sale and inventory',
  logoUrl: '',
  primaryColor: '#177e8c',
  accentColor: '#5db3d4',
  lowStockAt: 2,
  currency: 'PHP',
  locale: 'en-PH',
  invoicePrefix: 'INV',
  categories: ['General'],
  defaultConsignPercent: 70,
};

/** Black or white text, whichever reads better on the brand color. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}

export function applyBrand(brand: Brand): void {
  const valid = (value: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
  const color = valid(brand.primaryColor, DEFAULT_BRAND.primaryColor);
  const root = document.documentElement.style;
  root.setProperty('--brand', color);
  root.setProperty('--accent', valid(brand.accentColor, DEFAULT_BRAND.accentColor));
  root.setProperty('--on-brand', textOn(color));
  document.title = brand.shopName;
}

export function formatMoney(value: number, brand: Pick<Brand, 'currency' | 'locale'>): string {
  try {
    return new Intl.NumberFormat(brand.locale, { style: 'currency', currency: brand.currency }).format(value);
  } catch {
    return value.toFixed(2);
  }
}
