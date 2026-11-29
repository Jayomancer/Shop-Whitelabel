import { alertPrefs, newArrivals, type AlertPrefs, type Arrival } from '../core/alerts';
import { supabase } from '../data/supabase';
import { readDevice, writeDevice } from './device';

export const loadPrefs = (): AlertPrefs => alertPrefs(readDevice('alerts', null));
export const savePrefs = (prefs: AlertPrefs) => writeDevice('alerts', prefs);

export const desktopSupport = (): NotificationPermission | 'unsupported' => ('Notification' in window ? Notification.permission : 'unsupported');

let audio: AudioContext | null = null;
/** Browsers only allow sound after the person has tapped the page once. */
export function unlockSound(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    /* no sound on this device */
  }
}

/** Two rising notes. */
export function chime(): void {
  unlockSound();
  if (!audio) return;
  for (const [frequency, delay] of [[880, 0], [1175, 0.22]] as const) {
    const start = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.25, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  }
}

export function desktopNotice(title: string, body: string): void {
  if (desktopSupport() !== 'granted') return;
  try {
    new Notification(title, { body, tag: 'shop-order' });
  } catch {
    /* some phones only allow notifications from an installed app */
  }
}

/** The newest orders that have not been announced on this device. */
export async function checkOrders(): Promise<Arrival[]> {
  const { data, error } = await supabase
    .from('online_orders')
    .select('id,orderNo:order_no,customerName:customer_name,total,status')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  const result = newArrivals(data as unknown as Arrival[], readDevice<string[] | null>('seenOrders', null));
  writeDevice('seenOrders', result.seen);
  return result.fresh;
}

/** Runs `onChange` as soon as the database reports a new order, where live updates are switched on. */
export function watchOrders(onChange: () => void): () => void {
  const channel = supabase
    .channel(`new-orders-${Date.now()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'online_orders' }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(channel);
}
