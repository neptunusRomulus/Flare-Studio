import { describe, expect, it } from 'vitest';
import { setPowerToken } from './itemPowerValues';

describe('itemPowerValues', () => {
  it('keeps the level when picking a bonus power', () => {
    expect(setPowerToken('fireball,5', 0, 'ice')).toBe('ice,5');
  });

  it('fills composite tokens in order', () => {
    expect(setPowerToken('', 1, 'ice')).toBe(',ice');
    expect(setPowerToken('old,new', 1, 'ice')).toBe('old,ice');
  });
});
