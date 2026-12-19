import { describe, expect, it } from 'vitest';
import { classicAddress } from './classic';

describe('classicAddress', () => {
  it('maps a screen to the classic address', () => {
    expect(classicAddress('https://classic.example.com/anything', '/inventory')).toBe('https://classic.example.com/inventory');
    expect(classicAddress('https://classic.example.com', '/design')).toBe('https://classic.example.com/store-builder');
  });
  it('gives nothing without an address, for unknown screens, or for http', () => {
    expect(classicAddress(undefined, '/pos')).toBeNull();
    expect(classicAddress('https://classic.example.com', '/orders')).toBeNull();
    expect(classicAddress('http://classic.example.com', '/pos')).toBeNull();
    expect(classicAddress('not a url', '/pos')).toBeNull();
  });
});
