/** Values that event components point at: project maps, map lists and text files. */

export type EventChoiceOption = {
  value: string;
  label: string;
  hint?: string;
};

const normalize = (path: string) => String(path || '').replace(/\\/g, '/');

const stemOf = (path: string) => (normalize(path).split('/').pop() || '').replace(/\.[^.]+$/, '');

/** `listMaps` returns `Cave.json` or `Cave.txt`; engine map links are `maps/Cave.txt`. */
export function mapOptionsFromProject(files: string[]): EventChoiceOption[] {
  const seen = new Map<string, EventChoiceOption>();
  for (const file of files) {
    const name = normalize(file).split('/').pop() || '';
    const stem = stemOf(name);
    if (!stem) continue;
    const key = stem.toLowerCase();
    if (seen.has(key)) continue;
    seen.set(key, {
      value: `maps/${stem}.txt`,
      label: stem,
      hint: `maps/${stem}.txt`,
    });
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export type IntermapValue = {
  map: string;
  x: string;
  y: string;
  spawn: string;
};

export function parseIntermapValue(value: string): IntermapValue {
  const parts = String(value || '').split(',').map((part) => part.trim());
  return {
    map: parts[0] || '',
    x: parts[1] || '',
    y: parts[2] || '',
    spawn: parts[3] || '',
  };
}

/** Write the shortest valid form: a bare map is allowed, X/Y default to 0 only when another field needs them. */
export function serializeIntermapValue({ map, x, y, spawn }: IntermapValue): string {
  const file = map.trim();
  if (!file) return '';
  const px = x.trim();
  const py = y.trim();
  const point = spawn.trim();
  if (!px && !py && !point) return file;
  return [file, px || '0', py || '0', ...(point ? [point] : [])].join(',');
}

export function fileOptions(paths: string[]): EventChoiceOption[] {
  return [...new Set(paths.map(normalize))]
    .filter((path) => path.trim())
    .map((path) => ({
      value: path,
      label: stemOf(path) || path,
      hint: path,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
