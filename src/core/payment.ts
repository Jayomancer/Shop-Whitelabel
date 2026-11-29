/** How customers pay: shown on receipts of unpaid orders, at checkout and after an order is sent. */
import { list, obj, type Json } from './page';

/** One entry of the `paymentMethods` setting. */
export interface PayMethod {
  label: string;
  name: string;
  number: string;
  /** Saved by the current app; kept as it is. */
  qrUrl: string;
}

export interface PayNotes {
  intro: string;
  shipping: string;
  pickup: string;
  proof: string;
}

/** The public copy, saved in the page settings under shop.payment. */
export interface StorePayment extends PayNotes {
  methods: { label: string; details: string }[];
}

export const MAX_METHODS = 4;
export const emptyMethod = (): PayMethod => ({ label: '', name: '', number: '', qrUrl: '' });
const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function readMethods(value: string | undefined): PayMethod[] {
  let raw: unknown = null;
  try {
    raw = JSON.parse(value ?? '');
  } catch {
    /* not saved yet */
  }
  return (Array.isArray(raw) ? raw : [])
    .map((m: unknown) => (typeof m === 'string' ? { label: m } : obj(m)))
    .map((m: Json) => ({ label: str(m.label), name: str(m.name), number: str(m.number), qrUrl: str(m.qrUrl) }))
    .filter((m) => m.label);
}

export function publicMethods(methods: PayMethod[]): StorePayment['methods'] {
  return methods
    .filter((m) => m.label.trim())
    .slice(0, 6)
    .map((m) => {
      const [number, name] = [m.number.trim(), m.name.trim()];
      return { label: str(m.label, 40), details: str(number && name ? `${number} (${name})` : number || name, 200) };
    });
}

export function storePayment(config: Json): StorePayment {
  const saved = obj(obj(config.shop).payment);
  return {
    methods: list(saved.methods).map((m) => ({ label: str(m.label, 40), details: str(m.details, 200) })).filter((m) => m.label).slice(0, 6),
    intro: str(saved.intro, 300),
    shipping: str(saved.shipping, 400),
    pickup: str(saved.pickup, 300),
    proof: str(saved.proof, 300),
  };
}

/** Puts the payment details into the page settings, leaving the rest as it is. */
export function withPayment(config: Json, methods: PayMethod[], notes: PayNotes): Json {
  const payment = storePayment({ shop: { payment: { methods: publicMethods(methods), ...notes } } });
  return { ...config, shop: { ...obj(config.shop), payment } };
}

/** Blank lines are closed up. */
export const tidyDisclaimer = (text: string) => text.replace(/\r/g, '').replace(/\n\s*\n+/g, '\n').trim();
