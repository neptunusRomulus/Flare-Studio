/**
 * Flare animation files list `frame=index,direction,x,y,w,h` lines (offset x/y and size w/h).
 * The pickers show one stance frame instead of the packed sheet, so this mirrors the
 * electron-side `firstFrameRect` parser.
 */
export type AnimationFrameRect = { x: number; y: number; w: number; h: number };

export function firstFrameRectFromText(text: string): AnimationFrameRect | null {
  let section = '';
  let first: AnimationFrameRect | null = null;
  let stance: AnimationFrameRect | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[([^\]]+)\]$/);
    if (header) {
      section = header[1].trim().toLowerCase();
      continue;
    }
    const frame = line.match(/^frame\s*=\s*(.+)$/i);
    if (!frame) continue;
    const parts = frame[1].split(',').map((part) => parseInt(part.trim(), 10));
    if (parts.length < 6 || parts.some((part) => Number.isNaN(part))) continue;
    const rect = { x: parts[2], y: parts[3], w: parts[4], h: parts[5] };
    if (rect.w <= 0 || rect.h <= 0) continue;
    if (!first) first = rect;
    if (section === 'stance' && !stance) stance = rect;
  }

  return stance ?? first;
}
