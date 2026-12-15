import { describe, it, expect } from 'vitest';
import {
  AUTHORABLE_COLLISION_VALUES,
  COLLISION_VALUES,
  collisionLegend,
  collisionMinimapKind,
  collisionOverlayStyle,
  collisionPaletteDescription,
} from './collisionValues';

describe('collision value contract', () => {
  it('documents every engine MapCollision value', () => {
    expect(COLLISION_VALUES.map((v) => v.value)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(COLLISION_VALUES.find((v) => v.value === 5)?.key).toBe('MAP_ONLY');
    expect(COLLISION_VALUES.find((v) => v.value === 6)?.key).toBe('MAP_ONLY_ALT');
    expect(COLLISION_VALUES.filter((v) => v.runtimeOnly).map((v) => v.value)).toEqual([7, 8]);
  });

  it('paints exactly the six map-authored values 1-6', () => {
    expect(AUTHORABLE_COLLISION_VALUES.map((v) => v.value)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(collisionPaletteDescription(5)).toContain('MAP_ONLY');
    expect(collisionPaletteDescription(6)).toContain('MAP_ONLY_ALT');
    expect(collisionLegend()).toContain('5 Map-only wall · MAP_ONLY');
    expect(collisionLegend()).toContain('6 Map-only obstacle · MAP_ONLY_ALT');
  });

  it('matches engine minimap semantics: 1/5 walls, 2/6 obstacles, 3/4 hidden', () => {
    expect(collisionMinimapKind(1)).toBe('wall');
    expect(collisionMinimapKind(5)).toBe('wall');
    expect(collisionMinimapKind(2)).toBe('obstacle');
    expect(collisionMinimapKind(6)).toBe('obstacle');
    expect(collisionMinimapKind(3)).toBeNull();
    expect(collisionMinimapKind(4)).toBeNull();
    expect(collisionMinimapKind(7)).toBeNull();
    expect(collisionMinimapKind(8)).toBeNull();
  });

  it('gives map-only values their own overlay instead of falling back', () => {
    expect(collisionOverlayStyle(1).fill).toBeTruthy();
    expect(collisionOverlayStyle(5).stroke).not.toBe(collisionOverlayStyle(1).stroke);
    expect(collisionOverlayStyle(6).stroke).not.toBe(collisionOverlayStyle(2).stroke);
  });
});
