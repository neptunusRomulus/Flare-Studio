/**
 * User-facing switches for map-tab switching performance. Both default to on;
 * the values live in localStorage so the tab-switch code can read them without
 * threading props through the whole editor tree.
 */
export const MAP_SWITCH_CACHE_STORAGE_KEY = 'flare-studio.mapSwitchCache';
export const MAP_TAB_HISTORY_STORAGE_KEY = 'flare-studio.mapTabHistory';

function readBool(key: string, fallback: boolean): boolean {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw !== 'false' && raw !== '0';
  } catch {
    return fallback;
  }
}

function writeBool(key: string, value: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, String(value));
  } catch {
    // ignore storage errors
  }
}

/** Cache prefetched/parsed map data and decoded tileset images across tab switches. */
export function getMapSwitchCacheEnabled(): boolean {
  return readBool(MAP_SWITCH_CACHE_STORAGE_KEY, true);
}

export function setMapSwitchCacheEnabled(value: boolean): void {
  writeBool(MAP_SWITCH_CACHE_STORAGE_KEY, value);
}

/** Keep each open map tab's undo/redo history while you switch away and back. */
export function getMapTabHistoryEnabled(): boolean {
  return readBool(MAP_TAB_HISTORY_STORAGE_KEY, true);
}

export function setMapTabHistoryEnabled(value: boolean): void {
  writeBool(MAP_TAB_HISTORY_STORAGE_KEY, value);
}
