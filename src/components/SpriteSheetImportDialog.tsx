import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle, Check, Download, Pause, Play } from 'lucide-react';
import {
  ACTOR_TEMPLATE_CELL,
  ANIMATION_SECTION_NAMES,
  DEFAULT_SECTION,
  checkActorTemplate,
  defaultSectionType,
  imageFormatError,
  parseSpriteSheetSpec,
  pngColorType,
  portraitRectWarning,
  validateSpriteSheet,
  type ActorTemplate,
  type SpriteSheetSectionSpec,
  type SpriteSheetSpec,
} from '@/editor/spriteSheet';
import { parseDurationMs } from '@/editor/animationFile';
import { publicAsset } from '@/utils/publicAsset';

export type SpriteSheetDraft = {
  kind: 'npc' | 'enemy';
  sourcePath: string;
  dataUrl: string;
  width: number;
  height: number;
  fileName: string;
  projectPath: string | null;
  /** Talker portrait rect of the installed mod, when known (NPC only). */
  expectedPortrait?: { width: number; height: number } | null;
};

type Props = {
  draft: SpriteSheetDraft | null;
  onCancel: () => void;
  onConfirm: (spec: SpriteSheetSpec) => void;
};

const defaultRows = (draft: SpriteSheetDraft) => {
  if (draft.height <= 0) return 8;
  for (const rows of [8, 4, 2, 1]) {
    if (draft.height % rows === 0) return rows;
  }
  return 8;
};

const initialSpec = (draft: SpriteSheetDraft): SpriteSheetSpec => {
  const rows = defaultRows(draft);
  const guessedH = Math.floor(draft.height / rows) || draft.height || 1;
  const guessedW = guessedH;
  const columns = Math.max(1, Math.min(64, Math.floor(draft.width / guessedW) || 1));
  return {
    image: `${draft.kind === 'npc' ? 'images/npcs' : 'images/enemies'}/${draft.fileName}`,
    frameWidth: guessedW,
    frameHeight: guessedH,
    columns,
    rows,
    offsetX: Math.floor(guessedW / 2),
    offsetY: Math.max(0, guessedH - 2),
    sections: [{ ...DEFAULT_SECTION, frames: columns }],
  };
};

/** The published template layout, anchored on the feet dot drawn at cell bottom − 6 px. */
const templateSpec = (draft: SpriteSheetDraft, template: ActorTemplate): SpriteSheetSpec => ({
  image: `${draft.kind === 'npc' ? 'images/npcs' : 'images/enemies'}/${draft.fileName}`,
  frameWidth: ACTOR_TEMPLATE_CELL,
  frameHeight: ACTOR_TEMPLATE_CELL,
  columns: template.width / ACTOR_TEMPLATE_CELL,
  rows: 8,
  offsetX: ACTOR_TEMPLATE_CELL / 2,
  offsetY: ACTOR_TEMPLATE_CELL - 6,
  sections: template.sections.map((section) => ({ ...section })),
});

/** Import dialog for a packed sprite sheet: template check, explicit grid, preview, validation. */
const SpriteSheetImportDialog = ({ draft, onCancel, onConfirm }: Props) => {
  const [spec, setSpec] = useState<SpriteSheetSpec | null>(null);
  const [sectionNames, setSectionNames] = useState<string[]>([DEFAULT_SECTION.name]);
  const [selectedSection, setSelectedSection] = useState(DEFAULT_SECTION.name);
  const [playing, setPlaying] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [previewRow, setPreviewRow] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const templateCheck = useMemo(() => (draft ? checkActorTemplate(draft) : null), [draft]);
  const template = templateCheck?.template ?? null;

  useEffect(() => {
    if (!draft) { setSpec(null); return; }
    const next = template ? templateSpec(draft, template) : initialSpec(draft);
    setSpec(next);
    setSectionNames(next.sections.map((section) => section.name));
    setSelectedSection(next.sections[0]?.name ?? DEFAULT_SECTION.name);
    setAdvanced(false);
    setPlaying(false);
    setFrameIndex(0);
    setPreviewRow(0);
  }, [draft, template]);

  const alphaWarning = useMemo(() => {
    if (!draft) return null;
    const type = pngColorType(draft.dataUrl);
    if (type === null) return 'Not a readable PNG; Flare needs a PNG with transparency.';
    if (type === 0 || type === 2) return 'This PNG has no alpha channel; transparent edges will render black in game.';
    return null;
  }, [draft]);

  const duplicateWarning = useMemo(() => {
    if (!draft || !draft.projectPath) return null;
    const folder = draft.kind === 'npc' ? 'images/npcs' : 'images/enemies';
    if (!draft.fileName) return null;
    return draft.kind === 'npc'
      ? `Saves to ${folder}/${draft.fileName}; a file with that name is replaced.`
      : `Saves to ${folder}/${draft.fileName}; an existing file gets a _studio suffix.`;
  }, [draft]);

  const portraitWarning = useMemo(() => {
    if (!draft?.expectedPortrait) return null;
    return portraitRectWarning({ width: draft.width, height: draft.height }, draft.expectedPortrait);
  }, [draft]);

  const errors = useMemo(() => {
    if (!draft || !spec) return [];
    if (template && !advanced) return templateCheck?.errors ?? [];
    const next = [...validateSpriteSheet(spec, draft).errors];
    if (imageFormatError(draft.fileName)) next.push('Pick a PNG file with transparency.');
    return next;
  }, [draft, spec, template, advanced, templateCheck]);

  const warnings = useMemo(() => {
    if (!draft || !spec) return [];
    if (template && !advanced) return templateCheck?.warnings ?? [];
    const next = [...validateSpriteSheet(spec, draft).warnings];
    if (alphaWarning) next.push(alphaWarning);
    if (portraitWarning) next.push(portraitWarning);
    return next;
  }, [draft, spec, template, advanced, templateCheck, alphaWarning, portraitWarning]);

  const previewSection = spec?.sections.find((s) => s.name === selectedSection) ?? spec?.sections[0];

  // Cycle the highlighted cell at the animation's real duration so the user
  // can see the motion and the row spacing before saving.
  useEffect(() => {
    if (!playing || !previewSection) { setFrameIndex(0); return; }
    const total = parseDurationMs(previewSection.duration) || 800;
    const perFrame = Math.max(40, Math.floor(total / Math.max(1, previewSection.frames)));
    const id = window.setInterval(() => {
      setFrameIndex((current) => (current + 1) % Math.max(1, previewSection.frames));
    }, perFrame);
    return () => window.clearInterval(id);
  }, [playing, previewSection?.duration, previewSection?.frames, selectedSection]);

  // Draw the sheet with the grid overlay so the user sees the frame boundaries.
  useEffect(() => {
    if (!draft || !spec || !previewRef.current) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const max = 320;
    const scale = Math.min(1, max / Math.max(draft.width, draft.height));
    canvas.width = Math.max(1, Math.floor(draft.width * scale));
    canvas.height = Math.max(1, Math.floor(draft.height * scale));
    const img = new Image();
    img.onload = () => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 1;
      for (let col = 0; col <= spec.columns; col += 1) {
        const x = Math.round(col * spec.frameWidth * scale) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (let row = 0; row <= spec.rows; row += 1) {
        const y = Math.round(row * spec.frameHeight * scale) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }
      const row = Math.min(Math.max(0, previewRow), Math.max(0, spec.rows - 1));
      const column = Math.min(Math.max(0, frameIndex), Math.max(0, spec.columns - 1));
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(
        column * spec.frameWidth * scale,
        row * spec.frameHeight * scale,
        Math.max(2, spec.frameWidth * scale),
        Math.max(2, spec.frameHeight * scale),
      );
      ctx.strokeStyle = 'rgba(56, 189, 248, 1)';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        column * spec.frameWidth * scale + 1,
        row * spec.frameHeight * scale + 1,
        Math.max(1, spec.frameWidth * scale - 2),
        Math.max(1, spec.frameHeight * scale - 2),
      );
    };
    img.src = draft.dataUrl;
  }, [draft, spec, frameIndex, previewRow]);

  if (!draft || !spec) return null;

  const update = (patch: Partial<SpriteSheetSpec>) => setSpec((prev) => (prev ? { ...prev, ...patch } : prev));

  const toggleSection = (name: string, checked: boolean) => {
    const next = checked ? [...sectionNames.filter((n) => n !== name), name] : sectionNames.filter((n) => n !== name);
    const ordered: string[] = ANIMATION_SECTION_NAMES.filter((n) => next.includes(n));
    setSectionNames(ordered);
    setSpec((current) => {
      if (!current) return current;
      const sections: SpriteSheetSectionSpec[] = ordered.map((sectionName, index) => {
        const existing = current.sections.find((s) => s.name === sectionName);
        if (existing) return existing;
        const startColumn = ordered.slice(0, index).reduce((sum, name) => (
          sum + (current.sections.find((s) => s.name === name)?.frames ?? 0)
        ), 0);
        return {
          name: sectionName,
          startColumn,
          frames: current.columns,
          duration: DEFAULT_SECTION.duration,
          type: defaultSectionType(sectionName),
        };
      });
      return { ...current, sections };
    });
    if (!ordered.includes(selectedSection)) setSelectedSection(ordered[0] || DEFAULT_SECTION.name);
  };

  const updateSection = (patch: Partial<SpriteSheetSectionSpec>) => {
    setSpec((current) => {
      if (!current) return current;
      return {
        ...current,
        sections: current.sections.map((section) => (
          section.name === selectedSection ? { ...section, ...patch } : section
        )),
      };
    });
  };

  const activeSection = spec.sections.find((s) => s.name === selectedSection) ?? spec.sections[0];

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent className="max-w-2xl w-[680px]">
        <DialogHeader>
          <DialogTitle>Import sprite sheet</DialogTitle>
          <DialogDescription>
            Confirm the frame grid. Flare reads one row per direction (8 rows for full directions).
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-[240px_1fr] gap-4">
          <div className="space-y-2">
            <div className="rounded-md border border-border bg-muted/30 p-2 flex items-center justify-center min-h-[180px]">
              <canvas ref={previewRef} className="max-w-full" style={{ imageRendering: 'pixelated' }} />
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </Button>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Row
                <Input
                  type="number" min={1} max={spec.rows} value={previewRow + 1}
                  className="w-14 h-7"
                  onChange={(e) => { setPreviewRow(Math.min(spec.rows, Math.max(1, Number(e.target.value) || 1)) - 1); setFrameIndex(0); }}
                />
              </label>
            </div>
            <p className="text-[11px] text-muted-foreground break-all">{draft.fileName}</p>
            <p className="text-[11px] text-muted-foreground">{draft.width} × {draft.height}px</p>
            {duplicateWarning ? <p className="text-[11px] text-muted-foreground">{duplicateWarning}</p> : null}
          </div>

          {template && !advanced ? (
            <div className="space-y-3">
              <div className="rounded-md border border-emerald-500/40 bg-emerald-500/5 p-3 space-y-1.5 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" /> Matches the {template.label} template
                </p>
                <p className="text-muted-foreground">
                  {spec.columns} columns × 8 rows, {ACTOR_TEMPLATE_CELL}×{ACTOR_TEMPLATE_CELL} px.
                  {' '}
                  {template.sections.map((section) => `${section.name} ${section.startColumn! + 1}–${section.startColumn! + section.frames}`).join(', ')}.
                </p>
                <p className="text-muted-foreground">Nothing to fill in — the grid and the animations are already correct.</p>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAdvanced(true)}>
                Advanced grid
              </Button>
            </div>
          ) : (
          <div className="space-y-3">
            {template ? (
              <button type="button" className="text-xs text-primary underline underline-offset-2" onClick={() => setAdvanced(false)}>
                Back to the {template.label} layout
              </button>
            ) : null}
            <div className="grid grid-cols-4 gap-2">
              <label className="space-y-1 text-xs">Frame W
                <Input type="number" min={1} value={spec.frameWidth} onChange={(e) => update({ frameWidth: Math.max(1, Number(e.target.value) || 1) })} />
              </label>
              <label className="space-y-1 text-xs">Frame H
                <Input type="number" min={1} value={spec.frameHeight} onChange={(e) => update({ frameHeight: Math.max(1, Number(e.target.value) || 1) })} />
              </label>
              <label className="space-y-1 text-xs">Frames
                <Input type="number" min={1} max={64} value={spec.columns} onChange={(e) => update({ columns: Math.max(1, Number(e.target.value) || 1) })} />
              </label>
              <label className="space-y-1 text-xs">Rows
                <Input type="number" min={1} max={8} value={spec.rows} onChange={(e) => update({ rows: Math.min(8, Math.max(1, Number(e.target.value) || 1)) })} />
              </label>
              <label className="space-y-1 text-xs">Anchor X
                <Input type="number" value={spec.offsetX} onChange={(e) => update({ offsetX: Number(e.target.value) || 0 })} />
              </label>
              <label className="space-y-1 text-xs">Anchor Y
                <Input type="number" value={spec.offsetY} onChange={(e) => update({ offsetY: Number(e.target.value) || 0 })} />
              </label>
            </div>

            <div>
              <p className="text-xs font-medium mb-1">Animation sections</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {ANIMATION_SECTION_NAMES.map((name) => (
                  <label key={name} className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={sectionNames.includes(name)}
                      onChange={(e) => toggleSection(name, e.target.checked)}
                    />
                    {name}
                  </label>
                ))}
              </div>
            </div>

            {activeSection ? (
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-xs">Frames in [{activeSection.name}]
                  <Input
                    type="number"
                    min={1}
                    max={spec.columns}
                    value={activeSection.frames}
                    onChange={(e) => updateSection({ frames: Math.max(1, Math.min(spec.columns, Number(e.target.value) || 1)) })}
                  />
                </label>
                <label className="space-y-1 text-xs">Duration
                  <Input value={activeSection.duration} onChange={(e) => updateSection({ duration: e.target.value })} />
                </label>
                <label className="space-y-1 text-xs">Type
                  <Input value={activeSection.type} onChange={(e) => updateSection({ type: e.target.value })} />
                </label>
              </div>
            ) : null}
          </div>
          )}
        </div>

        {errors.length > 0 || warnings.length > 0 ? (
          <div className="space-y-1 text-xs">
            {errors.map((message) => (
              <p key={message} className="flex items-start gap-1 text-destructive">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {message}
              </p>
            ))}
            {warnings.map((message) => (
              <p key={message} className="flex items-start gap-1 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {message}
              </p>
            ))}
          </div>
        ) : null}

        <DialogFooter className="sm:justify-between">
          <div className="mr-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <Download className="w-3 h-3" />
            <span>Template:</span>
            <a className="underline underline-offset-2 hover:text-foreground" href={publicAsset('templates/flare-actor-starter.png')} download>Starter</a>
            <a className="underline underline-offset-2 hover:text-foreground" href={publicAsset('templates/flare-actor-standard.png')} download>Standard</a>
            <a className="underline underline-offset-2 hover:text-foreground" href={publicAsset('templates/flare-actor-standard-guide.png')} target="_blank" rel="noreferrer">Guide</a>
          </div>
          <Button variant="outline" size="sm" onClick={onCancel}>Cancel</Button>
          <Button
            size="sm"
            disabled={errors.length > 0 || !spec.sections.length}
            onClick={() => {
              const parsed = parseSpriteSheetSpec(spec);
              if (!parsed) return;
              onConfirm(parsed);
            }}
          >
            <Check className="w-3.5 h-3.5 mr-1" /> Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SpriteSheetImportDialog;
