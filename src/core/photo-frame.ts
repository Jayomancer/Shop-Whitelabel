// Where a photo sits inside a square frame while it is being repositioned.

export const MAX_ZOOM = 3;

/** The zoom at which the whole photo is visible. 1 is the zoom at which it just fills the square. */
export const fitZoom = (width: number, height: number) => Math.min(width, height) / Math.max(width, height);

const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value)) || 0;

/**
 * `x` and `y` move the photo away from the middle, measured in frame widths.
 * They are held back so that no gap opens where the photo is larger than the frame.
 */
export function placePhoto(photo: { width: number; height: number }, frame: number, zoom: number, x: number, y: number) {
  const z = Math.min(MAX_ZOOM, Math.max(fitZoom(photo.width, photo.height), zoom));
  const scale = (frame / Math.min(photo.width, photo.height)) * z;
  const width = photo.width * scale;
  const height = photo.height * scale;
  const cx = within(x, Math.max(0, width - frame) / 2 / frame);
  const cy = within(y, Math.max(0, height - frame) / 2 / frame);
  return { zoom: z, x: cx, y: cy, width, height, left: (frame - width) / 2 + cx * frame, top: (frame - height) / 2 + cy * frame };
}

/** Pixels along each side of the saved square: as sharp as the part shown, up to 1600. */
export const squareSize = (photo: { width: number; height: number }, zoom: number) => Math.min(1600, Math.max(1, Math.round(Math.min(photo.width, photo.height) / zoom)));
