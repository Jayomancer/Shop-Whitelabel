/** Everything that differs between shops. Each shop fills this in at shops/<id>/shop.ts. */
export interface ShopConfig {
  name: string;
  tagline: string;
  /** Paths are served from shops/<id>/public. */
  logo: string;
  appIcon: string;
  heroImage: string;
  /** The whole app is colored from these five. */
  theme: Theme;
  /** A Google Font used for headings. */
  headingFont: string;
  currency: string;
  locale: string;
  /** Starting product categories. Staff settings in the database replace them. */
  categories: string[];
  /** Starting expense categories. Staff changes are saved in the database. */
  expenseCategories: string[];
  /** Places money is kept, and the choices offered when recording an expense. */
  money: { accounts: string[]; savingsAccount: string; paymentMethods: string[] };
  /** Added to a sign-in name that has no "@". */
  usernameDomain: string;
  /** Optional. Web address of the shop's original (classic) app. Shows a New / Classic switch on each screen when the "classicview" feature is on. */
  classicUrl?: string;
  /** Public values only. Never a service_role or sb_secret_ key. */
  supabase: { url: string; anonKey: string };
}

export interface Theme {
  /** Buttons, links, active tabs. */
  primary: string;
  /** Headings and dark panels. */
  primaryDark: string;
  secondary: string;
  /** Markers and call-to-action. Carries dark text. */
  accent: string;
  /** Pale backgrounds. Carries dark text. */
  soft: string;
}
