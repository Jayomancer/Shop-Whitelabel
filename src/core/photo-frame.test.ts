import { describe, expect, it } from 'vitest';
import { fitZoom, placePhoto, squareSize } from './photo-frame';

const wide = { width: 2000, height: 1000 };

describe('repositioning a photo', () => {
  it('starts filling the square, centered', () => {
    expect(placePhoto(wide, 300, 1, 0, 0)).toMatchObject({ width: 600, height: 300, left: -150, top: 0 });
  });
  it('never opens a gap', () => {
    expect(placePhoto(wide, 300, 1, 9, 9)).toMatchObject({ left: 0, top: 0 });
    expect(placePhoto(wide, 300, 1, -9, 0).left).toBe(-300);
  });
  it('can show the whole photo', () => {
    expect(fitZoom(2000, 1000)).toBe(0.5);
    expect(placePhoto(wide, 300, 0.1, 1, 1)).toMatchObject({ width: 300, height: 150, left: 0, top: 75 });
  });
  it('saves only as many pixels as are shown', () => {
    expect(squareSize(wide, 1)).toBe(1000);
    expect(squareSize(wide, 2)).toBe(500);
    expect(squareSize({ width: 4000, height: 3000 }, 0.75)).toBe(1600);
  });
});
