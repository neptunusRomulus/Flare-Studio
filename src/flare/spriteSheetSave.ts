import { projectRoot, writeProjectFiles } from '@/editor/projectFiles';
import {
  buildSpriteSheetAnimationText,
  spriteSheetSpecJson,
  type SpriteSheetSpec,
} from '@/editor/spriteSheet';

const api = () => (typeof window === 'undefined' ? null : window.electronAPI);

const slug = (value: string): string =>
  value.toLowerCase().replace(/[<>:"/\\|?*]/g, '_').trim().replace(/\s+/g, '_').replace(/_{2,}/g, '_') || 'actor';

/**
 * Pick a destination image name the import may write. An existing file is
 * reused only when its bytes are identical to the source; otherwise the name
 * gets a `_studio` suffix so a hand-made image is never overwritten.
 */
export async function uniqueImageName(
  projectPath: string,
  folder: string,
  fileName: string,
  sourcePath?: string
): Promise<string> {
  const e = api();
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '.png';
  let sourceData: string | null = null;
  if (sourcePath && e?.readFileAsDataURL) {
    try { sourceData = (await e.readFileAsDataURL(sourcePath)) || null; } catch { sourceData = null; }
  }
  let candidate = fileName;
  let suffix = 0;
  for (;;) {
    const full = `${projectRoot(projectPath)}/${folder}/${candidate}`;
    let exists = false;
    let identical = false;
    try {
      if (e?.readFileAsDataURL) {
        const existing = await e.readFileAsDataURL(full);
        exists = Boolean(existing);
        identical = Boolean(sourceData) && existing === sourceData;
      } else if (e?.fileExists) {
        exists = await e.fileExists(full);
      }
    } catch { exists = false; }
    if (!exists) break;
    if (identical) return candidate;
    suffix += 1;
    candidate = `${stem}_studio${suffix > 1 ? suffix : ''}${ext}`;
  }
  return candidate;
}

export type SavedSpriteSheet = {
  spec: SpriteSheetSpec;
  imageRel: string;
  animationRel: string;
};

/**
 * Copy an imported sheet into the project and write its Flare animation file.
 * Never overwrites a user image or a hand-made animation of the same name.
 */
export async function saveSpriteSheetAssets(options: {
  projectPath: string;
  kind: 'npc' | 'enemy';
  sourcePath: string;
  sourceFileName?: string;
  spec: SpriteSheetSpec;
  baseName: string;
}): Promise<SavedSpriteSheet | null> {
  const e = api();
  if (!e?.readFileAsDataURL || !e.writeFileFromDataURL) return null;
  const { projectPath, kind, sourcePath, spec } = options;
  const folder = kind === 'npc' ? 'images/npcs' : 'images/enemies';
  const animFolder = kind === 'npc' ? 'animations/npcs' : 'animations/enemies';
  const original = options.sourceFileName || sourcePath.replace(/\\/g, '/').split('/').pop() || 'sprite.png';
  const dataUrl = await e.readFileAsDataURL(sourcePath);
  if (!dataUrl) return null;
  const fileName = await uniqueImageName(projectPath, folder, original, sourcePath);
  const imageRel = `${folder}/${fileName}`;
  const root = projectRoot(projectPath);
  if (e.createFolderIfNotExists && !(await e.createFolderIfNotExists(`${root}/${folder}`))) return null;
  if (!(await e.writeFileFromDataURL(`${root}/${imageRel}`, dataUrl))) return null;

  const nextSpec: SpriteSheetSpec = { ...spec, image: imageRel };
  const content = buildSpriteSheetAnimationText(nextSpec);
  // Never overwrite a hand-made animation: reuse the name only when the file
  // already contains exactly this generated text.
  let animationRel = `${animFolder}/${slug(options.baseName)}.txt`;
  let suffix = 0;
  if (e.readFile) {
    for (;;) {
      let existing: string | null = null;
      try { existing = await e.readFile(`${root}/${animationRel}`); } catch { existing = null; }
      if (!existing || existing.trim() === content.trim()) break;
      suffix += 1;
      animationRel = `${animFolder}/${slug(options.baseName)}${suffix === 1 ? '_studio' : `_studio${suffix}`}.txt`;
    }
  }
  const wrote = await writeProjectFiles(projectPath, [{ path: animationRel, content }]);
  if (!wrote) return null;
  return { spec: nextSpec, imageRel, animationRel };
}

/** Store the spec with the image path the save actually wrote. */
export function spriteSheetPropAfterSave(spec: SpriteSheetSpec, imageRel: string): string {
  return spriteSheetSpecJson({ ...spec, image: imageRel });
}

/** Copy an imported portrait into `images/portraits/` and return its project-relative path. */
export async function savePortraitAsset(projectPath: string, sourcePath: string): Promise<string | null> {
  const e = api();
  if (!e?.readFileAsDataURL || !e.writeFileFromDataURL) return null;
  const original = sourcePath.replace(/\\/g, '/').split('/').pop() || 'portrait.png';
  const fileName = await uniqueImageName(projectPath, 'images/portraits', original, sourcePath);
  const dataUrl = await e.readFileAsDataURL(sourcePath);
  if (!dataUrl) return null;
  const rel = `images/portraits/${fileName}`;
  if (e.createFolderIfNotExists && !(await e.createFolderIfNotExists(`${projectRoot(projectPath)}/images/portraits`))) return null;
  return (await e.writeFileFromDataURL(`${projectRoot(projectPath)}/${rel}`, dataUrl)) ? rel : null;
}
