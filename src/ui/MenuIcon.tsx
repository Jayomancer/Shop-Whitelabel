/** One-color line icons for the menu. They take the color of the text beside them. */
const ICONS = {
  '/dashboard': 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  '/pos': 'M3 4h2.5l2 11h10l2-8H6.5M9 20h.01M17 20h.01',
  '/inventory': 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  '/sales': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  '/books': 'M4 19.5V5a2 2 0 012-2h13v15H6a2 2 0 000 4h13M9 7h6',
  '/orders': 'M3 6h11v10H3zM14 9h4l3 4v3h-7M7 19.5h.01M17 19.5h.01',
  '/live': 'M12 12h.01M8.5 15.5a5 5 0 010-7M15.5 8.5a5 5 0 010 7M5.5 18.5a9 9 0 010-13M18.5 5.5a9 9 0 010 13',
  '/trade-offers': 'M4 8h15l-4-4M20 16H5l4 4',
  '/sell-requests': 'M4 14v6h16v-6M12 15V4M8 8l4-4 4 4',
  '/referrals': 'M8 12a3 3 0 11-6 0 3 3 0 016 0zM22 5a3 3 0 11-6 0 3 3 0 016 0zM22 19a3 3 0 11-6 0 3 3 0 016 0zM7.7 10.7l8.6-4.4M7.7 13.3l8.6 4.4',
  '/consignment': 'M3 12V3h9l9 9-9 9zM8 8h.01',
  '/customers': 'M13 7a4 4 0 11-8 0 4 4 0 018 0zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 010 7M18 15.5c2.5.7 4 2.5 4 5.5',
  '/expenses': 'M3 7h18v13H3zM3 7l13-4v4M16 13.5h.01',
  '/reports': 'M5 20v-9M12 20V4M19 20v-6M2 20h20',
  '/money': 'M2 6h20v12H2zM15 12a3 3 0 11-6 0 3 3 0 016 0zM5.5 12h.01M18.5 12h.01',
  '/design': 'M3 3h18v18H3zM3 9h18M9 9v12',
  '/settings': 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4',
  store: 'M4 9l1.5-5h13L20 9a2.7 2.7 0 01-5.3 0 2.7 2.7 0 01-5.4 0A2.7 2.7 0 014 9zM5 12v8h14v-8M10 20v-5h4v5',
  dark: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z',
  light: 'M16 12a4 4 0 11-8 0 4 4 0 018 0zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  arrange: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  signout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plus: 'M12 5v14M5 12h14',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M10 5v14',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  select: 'M4 4h16v16H4zM8 12l3 3 5-6',
  import: 'M12 15V4M8 8l4-4 4 4M4 15v5h16v-5',
  download: 'M12 4v11M8 11l4 4 4-4M4 15v5h16v-5',
  shrink: 'M4 4l6 6M10 5v5H5M20 20l-6-6M14 19v-5h5',
  save: 'M6 3h12v18l-6-4-6 4z',
  reset: 'M4 12a8 8 0 108-8 8 8 0 00-6 2.7M4 3v5h5',
} as const;

export type IconName = keyof typeof ICONS;

export function MenuIcon({ name, size = 18 }: { name: string; size?: number }) {
  if (!Object.hasOwn(ICONS, name)) return null;
  return (
    <svg className="menu-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name as IconName]} />
    </svg>
  );
}
