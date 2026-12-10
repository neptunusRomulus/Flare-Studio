/**
 * URL for a file in `public/`, correct both under the Vite dev server and under
 * Electron's `file://` load of `dist/index.html` (where a leading `/` points at
 * the filesystem root instead of the app).
 */
export function publicAsset(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return new URL(clean, document.baseURI).href;
}
