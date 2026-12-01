export function looksLikeFlareDataRoot(dir: unknown): boolean;
export function realFile(filePath: unknown): string | null;
export function isReadableOutsideProject(
  targetPath: unknown,
  options?: { engineRoots?: Iterable<string>; pickedFiles?: Iterable<string> },
): boolean;
