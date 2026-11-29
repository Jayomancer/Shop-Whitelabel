/** Choosing which saved photos are worth making smaller. */
import type { Item } from './items';

export const BIG_PHOTO = 500 * 1024;

/** Only photos kept in this shop's own storage can be replaced. */
export const ownPhotos = (items: Item[], storageStart: string) =>
  items.flatMap((item) => item.photos.filter((url) => url.startsWith(storageStart)).map((url) => ({ sku: item.sku, url })));

/** A smaller copy is only used when it saves a worthwhile amount. */
export const worthIt = (before: number, after: number) => after < before * 0.8;

export const swapPhoto = (photos: string[], from: string, to: string) => photos.map((p) => (p === from ? to : p));
