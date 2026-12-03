import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { engineListingGrant, isReadableOutsideProject, looksLikeFlareDataRoot, realFile } from './readPaths.cjs';

function sandbox() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'flare-read-'));
  const dataPath = path.join(base, 'engine', 'usr', 'share', 'flare');
  const tilesetDir = path.join(dataPath, 'mods', 'fantasycore', 'images', 'tilesets');
  fs.mkdirSync(tilesetDir, { recursive: true });
  const tileset = path.join(tilesetDir, 'tileset_cave.png');
  fs.writeFileSync(tileset, 'png');
  const plain = path.join(base, 'plain');
  fs.mkdirSync(plain, { recursive: true });
  const secret = path.join(plain, 'secret.txt');
  fs.writeFileSync(secret, 'secret');
  const sibling = path.join(base, 'engine-evil', 'secret.txt');
  fs.mkdirSync(path.dirname(sibling), { recursive: true });
  fs.writeFileSync(sibling, 'secret');
  return { base, dataPath, tileset, plain, secret, sibling };
}

describe('looksLikeFlareDataRoot', () => {
  it('accepts a data root with a known Flare mod', () => {
    const { dataPath } = sandbox();
    expect(looksLikeFlareDataRoot(dataPath)).toBe(true);
  });

  it('accepts a default-only install', () => {
    const { base } = sandbox();
    const dataPath = path.join(base, 'default-only');
    fs.mkdirSync(path.join(dataPath, 'mods', 'default'), { recursive: true });
    expect(looksLikeFlareDataRoot(dataPath)).toBe(true);
  });

  it('rejects directories that are not Flare data roots', () => {
    const { base, plain } = sandbox();
    expect(looksLikeFlareDataRoot(plain)).toBe(false);
    expect(looksLikeFlareDataRoot(base)).toBe(false);
    expect(looksLikeFlareDataRoot(path.join(base, 'missing'))).toBe(false);
    expect(looksLikeFlareDataRoot('')).toBe(false);
    expect(looksLikeFlareDataRoot(null)).toBe(false);
  });
});

describe('isReadableOutsideProject', () => {
  it('allows a file under a remembered engine root', () => {
    const { dataPath, tileset } = sandbox();
    expect(isReadableOutsideProject(tileset, { engineRoots: new Set([dataPath]) })).toBe(true);
  });

  it('rejects anything when no engine root was remembered', () => {
    const { tileset } = sandbox();
    expect(isReadableOutsideProject(tileset, {})).toBe(false);
  });

  it('rejects siblings, prefix collisions and parent escapes', () => {
    const { base, dataPath, sibling } = sandbox();
    const opts = { engineRoots: [dataPath] };
    expect(isReadableOutsideProject(sibling, opts)).toBe(false);
    expect(isReadableOutsideProject(path.join(base, 'engine', 'usr', 'share', 'flare-evil', 'x'), opts)).toBe(false);
    expect(isReadableOutsideProject(path.join(dataPath, '..', '..', '..', '..', 'etc', 'passwd'), opts)).toBe(false);
  });

  it('allows exactly the file the user picked in a native dialog', () => {
    const { tileset, plain, secret } = sandbox();
    const picked = new Set([fs.realpathSync(tileset)]);
    expect(isReadableOutsideProject(tileset, { pickedFiles: picked })).toBe(true);
    expect(isReadableOutsideProject(secret, { pickedFiles: picked })).toBe(false);
    expect(isReadableOutsideProject(path.join(plain, 'other.txt'), { pickedFiles: picked })).toBe(false);
  });

  const symlinks = process.platform === 'win32' ? it.skip : it;

  symlinks('does not follow a symlink out of the engine root', () => {
    const { dataPath, secret } = sandbox();
    const link = path.join(dataPath, 'mods', 'escape.txt');
    fs.symlinkSync(secret, link);
    expect(isReadableOutsideProject(link, { engineRoots: [dataPath] })).toBe(false);
  });
});

describe('realFile', () => {
  it('returns the real path of an existing file only', () => {
    const { tileset, plain } = sandbox();
    expect(realFile(tileset)).toBe(fs.realpathSync(tileset));
    expect(realFile(plain)).toBeNull();
    expect(realFile(path.join(plain, 'missing.txt'))).toBeNull();
    expect(realFile('')).toBeNull();
  });
});

describe('engineListingGrant', () => {
  it('grants the tileset directory of a mod that is a symlink outside the data root', () => {
    const { base, dataPath } = sandbox();
    const realMod = path.join(base, 'flare-game', 'mods', 'fantasycore');
    const realTilesets = path.join(realMod, 'images', 'tilesets');
    fs.mkdirSync(realTilesets, { recursive: true });
    fs.writeFileSync(path.join(realTilesets, 'tileset_cave.png'), 'png');
    const linkMod = path.join(dataPath, 'mods', 'fantasycore');
    fs.rmSync(linkMod, { recursive: true, force: true });
    fs.symlinkSync(realMod, linkMod, 'dir');

    const modsRoot = path.join(dataPath, 'mods');
    const listingDir = path.join(linkMod, 'images', 'tilesets');
    const grant = engineListingGrant(listingDir, { engineRoots: [modsRoot] });
    expect(grant).toBe(listingDir);
    expect(isReadableOutsideProject(path.join(listingDir, 'tileset_cave.png'), { engineRoots: [grant!] })).toBe(true);
  });

  it('refuses directories outside the remembered engine roots', () => {
    const { base, dataPath, plain } = sandbox();
    const modsRoot = path.join(dataPath, 'mods');
    expect(engineListingGrant(plain, { engineRoots: [modsRoot] })).toBeNull();
    expect(engineListingGrant(path.join(base, 'nope'), { engineRoots: [modsRoot] })).toBeNull();
    expect(engineListingGrant('', { engineRoots: [modsRoot] })).toBeNull();
  });
});
