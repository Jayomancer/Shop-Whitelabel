/** Color choices for the public store. */
import { obj, type Json } from './page';

export const STORE_PRESETS: Record<string, { label: string; colors?: [string, string, string] }> = {
  // The first choice keeps the shop's own brand colors.
  ocean: { label: 'Your brand colors' },
  sunset: { label: 'Sunset orange', colors: ['#E4572E', '#5A1E10', '#F29E4C'] },
  forest: { label: 'Forest green', colors: ['#2E8B57', '#14402A', '#7BC97B'] },
  royal: { label: 'Royal purple', colors: ['#5B4BDB', '#1F1B5C', '#8FA2FF'] },
  berry: { label: 'Berry pink', colors: ['#C2185B', '#4A0E2E', '#F06292'] },
  midnight: { label: 'Midnight slate', colors: ['#334155', '#0F172A', '#64748B'] },
};

export const presetOf = (config: Json): string => {
  const saved = String(obj(obj(config.shop).theme).preset ?? '');
  return Object.hasOwn(STORE_PRESETS, saved) ? saved : 'ocean';
};

export function presetStyle(config: Json): Record<string, string> {
  const colors = STORE_PRESETS[presetOf(config)]!.colors;
  return colors ? { '--brand-primary': colors[0], '--brand-dark': colors[1], '--brand-secondary': colors[2] } : {};
}
