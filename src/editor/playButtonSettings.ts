/**
 * What the green Play button does: launch straight into the open map, or open
 * the Flare main menu (New Game). Stored in localStorage so the button and
 * Engine Settings share it without threading props through AppMain.
 */
export type PlayButtonMode = 'current-map' | 'main-menu';

export const PLAY_BUTTON_MODE_STORAGE_KEY = 'flare-studio.playButtonMode';
export const PLAY_BUTTON_MODE_EVENT = 'flare-studio:play-button-mode';

export function getPlayButtonMode(): PlayButtonMode {
  try {
    if (typeof localStorage === 'undefined') return 'current-map';
    return localStorage.getItem(PLAY_BUTTON_MODE_STORAGE_KEY) === 'main-menu' ? 'main-menu' : 'current-map';
  } catch {
    return 'current-map';
  }
}

export function setPlayButtonMode(mode: PlayButtonMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PLAY_BUTTON_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(PLAY_BUTTON_MODE_EVENT));
    }
  } catch {
    // ignore event errors
  }
}

export function subscribePlayButtonMode(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(PLAY_BUTTON_MODE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(PLAY_BUTTON_MODE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
