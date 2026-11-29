/** Small choices kept on this device only. Private browsing may refuse; the app still works. */
export function readDevice<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(`shop.${key}`) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeDevice(key: string, value: unknown): void {
  try {
    localStorage.setItem(`shop.${key}`, JSON.stringify(value));
  } catch {
    /* nothing to do */
  }
}
