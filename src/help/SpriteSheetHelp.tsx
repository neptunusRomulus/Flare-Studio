import React from 'react';
import { ExternalLink } from 'lucide-react';
import { publicAsset } from '@/utils/publicAsset';

const link = (url: string) => {
  const api = window.electronAPI;
  if (api?.openExternal) void api.openExternal(url);
  else window.open(url, '_blank', 'noopener');
};

const LinkButton = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <button
    type="button"
    className="inline-flex items-center gap-1 text-primary underline underline-offset-2 hover:text-primary/80"
    onClick={() => link(href)}
  >
    {children} <ExternalLink className="h-3 w-3" />
  </button>
);

const DIRECTION_ROWS = [
  ['1', 'left'], ['2', 'up-left'], ['3', 'up (away from you)'], ['4', 'up-right'],
  ['5', 'right'], ['6', 'down-right'], ['7', 'down (toward you)'], ['8', 'down-left'],
];

/** Help article reached by the "?" beside Import sprite sheet. */
const SpriteSheetHelp = () => (
  <div className="space-y-4 text-sm leading-relaxed">
    <p className="text-muted-foreground">
      One PNG holds every direction of one actor. Rows are directions, columns are animation frames,
      and each cell is 64 × 64 px. Start from a template, draw over it, and keep the feet on the red dot.
    </p>

    <section className="space-y-2">
      <h4 className="font-semibold">Rows — 8 directions, fixed order</h4>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
        {DIRECTION_ROWS.map(([row, name]) => (
          <div key={row} className="flex gap-2">
            <span className="w-4 text-right font-semibold text-muted-foreground">{row}</span>
            <span>{name}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Left is left on screen, not the character’s own left. Rows 3 and 7 are the back and the face.
        Never skip a row; mirroring still needs its own row.
      </p>
    </section>

    <section className="space-y-2">
      <h4 className="font-semibold">Columns — stance and movement</h4>
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-left text-muted-foreground">
            <tr><th className="px-2 py-1.5">Template</th><th className="px-2 py-1.5">Columns</th><th className="px-2 py-1.5">Section</th></tr>
          </thead>
          <tbody>
            <tr className="border-t border-border"><td className="px-2 py-1.5">Starter</td><td className="px-2 py-1.5">1–4</td><td className="px-2 py-1.5"><code>stance</code> · 4 frames</td></tr>
            <tr className="border-t border-border"><td className="px-2 py-1.5" rowSpan={2}>Standard</td><td className="px-2 py-1.5">1–4</td><td className="px-2 py-1.5"><code>stance</code> · 4 frames</td></tr>
            <tr className="border-t border-border"><td className="px-2 py-1.5">5–12</td><td className="px-2 py-1.5"><code>run</code> · 8 frames (walking)</td></tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Flare calls walking <code>run</code>; melee is <code>swing</code>. A section’s <code>frames</code> is its
        column count, and its <code>duration</code> is the whole loop, not one frame. Animation files can be
        <strong>grid</strong> style (<code>render_size</code>, <code>render_offset</code>, <code>position</code>)
        or <strong>packed</strong> style (one <code>frame=index,direction,x,y,w,h,offsetX,offsetY</code> line per
        cell); Studio writes the packed style, which trims transparent pixels for shipping.
      </p>
    </section>

    <section className="space-y-2">
      <h4 className="font-semibold">Animation sections Flare understands</h4>
      <p>
        The templates cover only <code>stance</code> and <code>run</code> because every actor needs those.
        Everything else is optional: each one becomes its own <em>section</em>, either on extra columns of
        the same PNG or on a separate sheet. Sections do not have to share frame counts.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        <li><code>swing</code> — melee attack.</li>
        <li><code>cast</code> — spells, healing, buffs and most skills.</li>
        <li><code>shoot</code> — bows, thrown weapons and ranged powers.</li>
        <li><code>block</code>, <code>hit</code>, <code>die</code>, <code>critdie</code>, <code>spawn</code> — combat reactions, death and arrival.</li>
      </ul>
      <p className="text-xs text-muted-foreground">
        Flare has no per-skill animation and no separate <code>heal</code> section. A power plays
        <code>swing</code>, <code>cast</code> or <code>shoot</code> depending on its type; the spell effect
        itself is drawn separately. A section may contain art for one direction only (normally direction 1);
        Flare reuses it for the other facings.
      </p>
    </section>

    <figure className="space-y-1.5">
      <img
        src={publicAsset('templates/flare-actor-standard-guide.png')}
        alt="Labelled Standard template: 8 direction rows and 12 columns, with stance columns 1–4 and run columns 5–12"
        className="w-full rounded-md border border-border bg-white"
      />
      <figcaption className="text-[11px] text-muted-foreground">
        The labelled Standard template. It is empty on purpose — it is the grid you draw on. The red dots
        mark the anchor, and each cell is 64 × 64 px.
      </figcaption>
    </figure>

    <section className="space-y-2">
      <h4 className="font-semibold">Steps</h4>
      <ol className="list-decimal space-y-1 pl-5 text-xs">
        <li>Download the Starter (standing) or Standard (standing + walking) template.</li>
        <li>Draw one direction per row, one frame per column; keep the feet on the red dot.</li>
        <li>Export a transparent PNG at exactly 256×512 or 768×512.</li>
        <li>Appearance → Import sprite sheet → play the preview → Import → Save.</li>
        <li>Test in game; a sheet can import perfectly and still face the wrong way.</li>
      </ol>
    </section>

    <section className="space-y-2 border-t border-border pt-3">
      <h4 className="font-semibold">Samples and references</h4>
      <ul className="space-y-1 text-xs">
        <li><LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/animations">Animation definitions (.txt)</LinkButton> — the <code>image=</code> path of each actor, its section names, frame counts, durations and (packed style) frame rectangles. They contain no images themselves.</li>
        <li><LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/images/npcs">NPC sprite sheets (.png)</LinkButton> and <LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/images/enemies">enemy sheets (.png)</LinkButton> — the art those .txt files point at.</li>
        <li><LinkButton href="https://github.com/flareteam/flare-engine/wiki/Animation-Definitions">Animation Definitions wiki</LinkButton> — the grid and packed file formats explained.</li>
      </ul>
      <p className="text-[11px] text-muted-foreground">
        Flare’s art is CC-BY-SA; if you reuse a sample in your own game, keep its attribution.
      </p>
    </section>
  </div>
);

export default SpriteSheetHelp;
