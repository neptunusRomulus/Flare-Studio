import { describe, expect, it } from 'vitest';
import { firstFrameRectFromText } from './animationFrame';

describe('firstFrameRectFromText', () => {
  it('reads the first stance frame', () => {
    const text = [
      '[stance]',
      'image=images/npcs/peasant.png',
      'frame=0,0,0,0,64,64',
      'frame=1,0,64,0,64,64',
      '',
      '[walk]',
      'frame=0,0,0,64,64,64',
    ].join('\n');
    expect(firstFrameRectFromText(text)).toEqual({ x: 0, y: 0, w: 64, h: 64 });
  });

  it('falls back to the first frame when there is no stance section', () => {
    const text = 'image=a.png\nframe=3,1,96,128,48,56\n';
    expect(firstFrameRectFromText(text)).toEqual({ x: 96, y: 128, w: 48, h: 56 });
  });

  it('ignores malformed and empty frames', () => {
    const text = 'frame=oops\nframe=0,0,0,0,0,0\nframe=0,0,8,16,24,32\n';
    expect(firstFrameRectFromText(text)).toEqual({ x: 8, y: 16, w: 24, h: 32 });
    expect(firstFrameRectFromText('image=a.png\n')).toBeNull();
  });
});
