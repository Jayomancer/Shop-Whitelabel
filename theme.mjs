// Turns the five colors in shop.config.js into the app's full palette.
// index.html is written with a base palette; each base color below is swapped for a brand color.
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
// mix(a, b, k): k = 0 gives a, k = 1 gives b.
const mix = (a, b, k) => hex(rgb(a).map((v, i) => v * (1 - k) + rgb(b)[i] * k));
const WHITE = '#FFFFFF';
const BLACK = '#000000';

export function palette({ primary, primaryDark, secondary, accent, soft }) {
  const groups = [
    [primary, '1b8b9b 17879a 14707f 0f766e 1f6f68 0e7490'],
    [mix(primary, primaryDark, 0.4), '0f5f6b'],
    [primaryDark, '17404a 14405a 17304a'],
    [mix(primaryDark, WHITE, 0.22), '4a6a75 33566a 3d5566 587a8a'],
    [secondary, '5db3d4 14b8a6 2aa5b8 3c9fb4 55c3d0 2f9bcf'],
    [mix(primary, secondary, 0.2), '2e9bcb'],
    [soft, '7cc6e0 7fd6f0'],
    [mix(soft, WHITE, 0.2), '9fbac0 9fd0d8 a9c7d1 b6cfd5 b9d5e8 b9dfe4 bfe3f6 cce9f7 ccfbf1 cfdde6 cfe2ea cfe3ea d3e4e8'],
    [mix(soft, WHITE, 0.58), 'd5eaf1 d7f8fd d9fafd dbe7ee dcebf3 e6f1f3 e6f4f7 e6f4f8 e6f5f7 e8f4fb e8fafd e9f2f8 eaf2f6 eaf4fb eaf8fb edf7fd eef7fa eef8fa'],
    [mix(soft, WHITE, 0.86), 'f0f9fa f0f9fc f1f9fb f3f8fb f3f9fc f4fafb f4fafc f6fbfd f7fafc f7fbfd f8fbfd'],
    [mix(primaryDark, BLACK, 0.3), '12313a'],
    [mix(primaryDark, BLACK, 0.5), '0b2a30 0e2a33 0f2f36'],
    [accent, 'f7e159 ffd23f f2639b'],
    [mix(accent, BLACK, 0.06), 'f7a400'],
  ];
  const map = new Map();
  for (const [to, list] of groups) for (const from of list.split(' ')) map.set(from, to.toUpperCase());
  return map;
}

export function recolor(text, theme) {
  const map = palette(theme);
  // #rrggbb and URL-encoded %23rrggbb
  let out = text.replace(/(#|%23)([0-9a-fA-F]{6})(?![0-9a-zA-Z_-])/g, (m, mark, h) => {
    const to = map.get(h.toLowerCase());
    return to ? mark + to.slice(1) : m;
  });
  // Number triplets of each base color
  const triplets = new Map([...map].map(([from, to]) => [rgb('#' + from).join(','), rgb(to).join(',')]));
  for (const [from, to] of [['47,155,207', theme.secondary], ['46,155,203', theme.secondary], ['127,214,240', theme.soft], ['15,40,50', theme.primaryDark], ['10,50,60', theme.primaryDark], ['10,25,35', theme.primaryDark], ['20,64,90', theme.primaryDark]]) {
    triplets.set(from, rgb(to).join(','));
  }
  // The same colors written as numbers: rgb(...), PDF color lists and CSS fallbacks.
  out = out.replace(/(?<![\d.])(\d{1,3}), ?(\d{1,3}), ?(\d{1,3})(?![\d.])/g, (m, r, g, b) => triplets.get(`${r},${g},${b}`) ?? m);
  return out;
}

export const variables = (t) => `:root{--brand-primary:${t.primary};--brand-dark:${t.primaryDark};--brand-secondary:${t.secondary};--brand-accent:${t.accent};--brand-soft:${t.soft};--brand-paper:${mix(t.soft, WHITE, 0.82)};--brand-night:${mix(t.primaryDark, BLACK, 0.4)}}`;
