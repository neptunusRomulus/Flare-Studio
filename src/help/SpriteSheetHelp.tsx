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
      You only need one PNG per actor. Rows are directions, columns are animation frames, and each cell is
      64 × 64 px. Draw to this layout and keep the feet on the red dot. Studio writes the
      animation file for you on import — you never edit it by hand.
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
        Flare calls walking <code>run</code>; melee is <code>swing</code>. A column is one frame, and the
        duration is for the whole loop. After import, Studio creates the animation definition, slices the
        sheet and sets the anchor — there is nothing else to author.
      </p>
      <p className="text-xs text-muted-foreground">
        For combat animations, turn on <strong>Fighter</strong> before importing; the full column order is
        below. With Fighter off, Studio expects exactly these 12 columns.
      </p>
    </section>

    <section className="space-y-2">
      <h4 className="font-semibold">Animation sections the game uses</h4>
      <p>
        The templates cover only <code>stance</code> and <code>run</code> because every actor needs those.
        Everything else is optional: each one becomes its own <em>section</em>. Studio's importer writes
        stance and run by default; with <strong>Fighter</strong> on it writes the full set below, and other
        sections can still be authored by hand in the animation editor.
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

    <section className="space-y-2">
      <h4 className="font-semibold">Fighter — the full combat set</h4>
      <p className="text-xs text-muted-foreground">
        <strong>Fighter</strong> is a role switch: on the NPC under Roles, on an enemy at the top of Look.
        Turn it on before <strong>Import sprite sheet</strong> to expect 44 columns; leave it off for the
        12-column sheet. Columns are counted from 1.
      </p>
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-left text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5">Section</th>
              <th className="px-2 py-1.5">Columns</th>
              <th className="px-2 py-1.5">Frames</th>
              <th className="px-2 py-1.5">What it is</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['stance', '1–4', '4', 'standing still'],
              ['run', '5–12', '8', 'walking'],
              ['swing', '13–16', '4', 'melee attack'],
              ['cast', '17–20', '4', 'spell or skill'],
              ['shoot', '21–24', '4', 'bow, thrown weapon or ranged power'],
              ['block', '25–26', '2', 'guard pose'],
              ['hit', '27–28', '2', 'taking damage'],
              ['die', '29–34', '6', 'normal death'],
              ['critdie', '35–40', '6', 'critical death'],
              ['spawn', '41–44', '4', 'arriving or spawning'],
            ].map(([section, columns, frames, meaning]) => (
              <tr key={section} className="border-t border-border">
                <td className="px-2 py-1.5"><code>{section}</code></td>
                <td className="px-2 py-1.5">{columns}</td>
                <td className="px-2 py-1.5">{frames}</td>
                <td className="px-2 py-1.5">{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Flare's names are fixed: <code>run</code> means walking, <code>swing</code> means melee. Studio sets
        the frame timing and looping; there is no per-skill animation and no separate heal section.
      </p>
    </section>

    <section className="space-y-2">
      <h4 className="font-semibold">Where the art comes from</h4>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        <li><strong>Draw it:</strong> open the template in Aseprite, Photoshop, Krita, LibreSprite or Piskel and
          draw one direction per row, one frame per column.</li>
        <li><strong>Render it:</strong> in Blender, render the character from 8 angles at 45° steps, then combine
          the renders into 12 columns × 8 rows. Studio needs a finished PNG, not a .blend.</li>
        <li><strong>Buy it:</strong> a pack works when it already has 8 direction rows and frames that fit a
          64 px grid. If its cells are a different size or it has fewer directions, it must be re-gridded first.</li>
      </ul>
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
        <li>Draw the sheet to the layout above: 8 rows, 64 × 64 px cells, 4 stance columns.</li>
        <li>Draw one direction per row, one frame per column; keep the feet on the red dot.</li>
        <li>Export a transparent PNG at exactly 256×512 (starter), 768×512 (standard) or 2816×512 for the
          full combat set.</li>
        <li>Appearance → Import sprite sheet → pick the PNG → check the preview → Save.</li>
        <li>Test in game; a sheet can import perfectly and still face the wrong way.</li>
      </ol>
    </section>

    <section className="space-y-2 border-t border-border pt-3">
      <h4 className="font-semibold">Samples and references</h4>
      <ul className="space-y-1 text-xs">
        <li><LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/images/npcs">NPC sprite sheets (.png)</LinkButton> — real 8-direction sheets to compare against.</li>
        <li><LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/images/enemies">Enemy sprite sheets (.png)</LinkButton> — the same layout for enemies.</li>
        <li><LinkButton href="https://github.com/flareteam/flare-game/tree/master/mods/fantasycore/images/avatar">Hero sheet (.png)</LinkButton> — the full stance + run example.</li>
      </ul>
      <p className="text-[11px] text-muted-foreground">
        Flare’s art is CC-BY-SA; if you reuse a sample in your own game, keep its attribution.
      </p>
    </section>
  </div>
);

export default SpriteSheetHelp;
