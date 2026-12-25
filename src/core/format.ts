export function formatMoney(value: number, locale: string, currency: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
}

/** Staff may type a full email or a short sign-in name. */
export function signInEmail(input: string, domain: string): string {
  const name = input.trim();
  return name.includes('@') ? name : `${name.toLowerCase()}${domain}`;
}

/** The settings table stores lists as JSON text. Bad or empty values fall back. */
export function parseList(value: string | undefined, fallback: string[]): string[] {
  try {
    const list: unknown = JSON.parse(value ?? '');
    if (Array.isArray(list)) {
      const clean = list.filter((v): v is string => typeof v === 'string' && v.trim() !== '');
      if (clean.length) return clean;
    }
  } catch {
    /* not saved yet */
  }
  return fallback;
}

/** A settings value saved as a JSON object. Bad or empty values give an empty one. */
export function parseObject(value: string | undefined): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(value ?? '');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved as Record<string, unknown>;
  } catch {
    /* not saved yet */
  }
  return {};
}

/** Every word in the query must appear somewhere in the fields. */
export function matches(query: string, ...fields: string[]): boolean {
  const text = fields.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
