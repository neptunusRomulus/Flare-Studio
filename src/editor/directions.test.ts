import { describe, expect, it } from 'vitest';
import { directionNumber, FLARE_DIRECTIONS } from './directions';

describe('FLARE_DIRECTIONS', () => {
  it('lists the eight directions in Flare order', () => {
    expect(FLARE_DIRECTIONS).toEqual(['SW', 'W', 'NW', 'N', 'NE', 'E', 'SE', 'S']);
  });
});

describe('directionNumber', () => {
  it('keeps Flare numeric direction ids', () => {
    expect(FLARE_DIRECTIONS.map((_, index) => directionNumber(index))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(FLARE_DIRECTIONS.map((_, index) => directionNumber(String(index)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('maps compass names case-insensitively', () => {
    expect(directionNumber('SW')).toBe(0);
    expect(directionNumber('w')).toBe(1);
    expect(directionNumber('NW')).toBe(2);
    expect(directionNumber(' n ')).toBe(3);
    expect(directionNumber('ne')).toBe(4);
    expect(directionNumber('E')).toBe(5);
    expect(directionNumber('se')).toBe(6);
    expect(directionNumber('S')).toBe(7);
  });

  it('returns null for unset or invalid values', () => {
    expect(directionNumber(undefined)).toBeNull();
    expect(directionNumber(null)).toBeNull();
    expect(directionNumber('')).toBeNull();
    expect(directionNumber('   ')).toBeNull();
    expect(directionNumber('center')).toBeNull();
    expect(directionNumber('8')).toBeNull();
    expect(directionNumber('north')).toBeNull();
  });
});
