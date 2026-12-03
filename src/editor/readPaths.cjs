"use strict";

/**
 * Read-only permissions for paths outside the project. The project allowlist
 * (isAllowedProjectPath) stays the gate for writes; these two sources cover the
 * legitimate reads that live elsewhere: the installed Flare's data (template and
 * engine assets) and a file the user picked in a native dialog.
 *
 * Both are vetted here, not by the renderer: a data root must look like a Flare
 * install, and a picked file must exist and be a regular file. Free of Electron
 * so tests can use it.
 */
const fsDefault = require("fs");
const path = require("path");
const { isInsideRoot, isInsideRootReal } = require("./pathGuard.cjs");

/** Flare data roots have a mods/ folder with a known mod. */
function looksLikeFlareDataRoot(dir, fsImpl = fsDefault) {
  if (typeof dir !== "string" || !dir) return false;
  const mods = path.join(dir, "mods");
  return ["default", "fantasycore"].some((mod) => {
    try {
      return fsImpl.statSync(path.join(mods, mod)).isDirectory();
    } catch {
      return false;
    }
  });
}

/** Real path of an existing regular file, or null. */
function realFile(filePath, fsImpl = fsDefault) {
  if (typeof filePath !== "string" || !filePath) return null;
  try {
    const real = fsImpl.realpathSync(filePath);
    return fsImpl.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

/**
 * True for a file under a remembered Flare data root, or exactly the file the
 * user picked. Symlinks are resolved by isInsideRootReal, so neither source
 * escapes through a link.
 */
function isReadableOutsideProject(targetPath, { engineRoots = [], pickedFiles = [] } = {}, fsImpl = fsDefault) {
  if (typeof targetPath !== "string" || !targetPath) return false;
  for (const root of engineRoots) {
    if (isInsideRootReal(root, targetPath)) return true;
  }
  const real = realFile(targetPath, fsImpl);
  const picked = pickedFiles instanceof Set ? pickedFiles : new Set(pickedFiles);
  return real !== null && picked.has(real);
}

/**
 * A directory a main-process listing is about to hand to the renderer.
 * Only a directory inside a remembered engine root may become a read root, so
 * a symlinked mod (mods/fantasycore -> ../flare-game/mods/fantasycore) can grant
 * its own listing without widening reads to arbitrary paths. Returns the
 * resolved directory (the guard resolves its symlinks) or null.
 */
function engineListingGrant(dir, { engineRoots = [] } = {}) {
  if (typeof dir !== "string" || !dir) return null;
  const resolved = path.resolve(dir);
  let isDirectory = false;
  try {
    isDirectory = fsDefault.statSync(resolved).isDirectory();
  } catch {
    return null;
  }
  if (!isDirectory) return null;
  for (const root of engineRoots) {
    if (isInsideRoot(root, resolved) || isInsideRootReal(root, resolved)) return resolved;
  }
  return null;
}

module.exports = { looksLikeFlareDataRoot, realFile, isReadableOutsideProject, engineListingGrant };
