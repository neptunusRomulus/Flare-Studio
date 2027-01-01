# NPC editor and dialogue

Feature detail split out of `AGENTS.md` (2026-11-22). Rules and invariants live in `AGENTS.md`; verify against
`src/` before trusting a line here — the code wins.

## Acceptance criteria

- [x] Saving a Talker keeps unknown keys, repeated keys, comments, blank lines and `[dialog]` order — the
  fixtures must stay byte-for-byte. Enforced by `src/adapters/flare/npcRoundTrip.test.ts`.
- [x] A key the form does not show by default is reachable through the Add property palette and survives the
  save. Enforced by `src/editor/npcPropertyCards.test.ts` and `src/utils/npcFileUpdate.test.ts`.
- [ ] The first screen answers "who is this NPC" (name, appearance, roles) without opening a second tab.
- [x] Project-backed property values (status, item, class, intro voice, shared NPC file, stat key, effect id)
  offer a searchable card list and still accept a typed custom value. Enforced by
  `src/editor/npcPropertyValues.test.ts` and `src/components/NpcPropertyList.test.tsx`.
- [x] Vendor requirements, vendor unlock requirements, loot-group status and dialogue voice/portrait also pick
  from the project while keeping typed values. Enforced by `src/components/VendorDialogs.test.tsx` and
  `src/components/dialogue/ChatLineDetails.test.tsx`.
- [x] Clearing the last vendor unlock requirement removes `status_stock` from the saved NPC file; an untouched
  value keeps the file's lines. Enforced by `src/utils/npcFileUpdate.test.ts` and
  `src/hooks/useVendorDialogs.test.ts`.

## Preset and instance

- The sidebar row shows the NPC's portrait; without one it shows a generic NPC icon (a skull for enemies).
  The look sprite never replaces the portrait there — it stays in the appearance picker and the instance preview.
- The sidebar NPC row and **Edit NPC** open the preset editor: name, appearance and roles are shared by every
  placement of that `npcs/*.txt` file. The map pawn opens the instance inspector instead, which edits only the
  placement (direction, wander radius, waypoints, spawn conditions) and never writes the preset file.
- The instance Direction picker writes Flare's direction ids (`SW=0, W=1, NW=2, N=3, NE=4, E=5, SE=6,
  S=7`; `src/editor/directions.ts`) to the placement's `direction` — the engine's map-facing key. Exported
  map blocks use that same value; legacy `map_direction`/`spawn_direction` values are read as fallbacks and
  promoted on load. The preset file's own `direction` is its stance animation and never becomes a placement
  facing; the preset editor labels it "Stance direction" and saving a preset leaves the placement's facing
  untouched.
- A placement stores `filename=npcs/<name>.txt`; its map keys are the ones Flare accepts on an NPC instance
  (`location`, `direction`, `waypoints`, `wander_radius`, `requires_*`). **Make unique** copies the preset and
  repoints just this placement. The pawn’s instance menu offers **Clone on this map** / **Clone to ▸ <map>**,
  which add another placement of the same preset.
- Saving an unplaced NPC preset still mirrors the definition into the file; saving an instance must leave the
  preset byte-identical (`useObjectEditing.instanceSave.test.tsx`).
- Placement waypoints use editable X/Y rows, layer names are removable chips, and color and numeric range
  fields use separate labeled inputs instead of comma-separated text. Enemy placement level and group size use
  the same paired range inputs.

## Edit NPC

- Name and appearance (fantasycore picker, default sprite) are on the first screen. Roles use on/off switches:
  Dialogue, Quest, Vendor and Fighter (the combat animation set); the gear beside each active role opens the
  Role center (Dialogue / Shop / Quest / Fighter).
- Dialogue, Quest and Vendor are Studio role markers. Flare only has `talker` and `vendor`; `questGiver`
  is not a Flare key. On save `npcFileUpdate` folds Quest (and Vendor) into `talker=true`, so a quest giver
  opens as a talker in-engine. Turning a role off removes its marker and keeps its settings; a fresh import
  of an engine file therefore shows Dialogue active and Quest off.
- Look thumbnails crop the animation's first `[stance]` frame (`frame=index,direction,x,y,w,h`), so the picker
  shows one sprite instead of the packed sheet; portrait entries are single images. **Import sprite sheet**
  reads the PNG and derives the grid itself: 8 direction rows, square cells, columns = width ÷ cell height,
  the first 4 columns as `stance` and any further columns as `run` (up to 8). The result is stored as
  `spriteSheet` and, on save, writes packed `frame=` lines for every frame and direction. Nothing is asked or
  checked — a sheet drawn to the published template imports as-is.
- **Fighter** sits with the Roles (Dialogue / Quest / Vendor). It only chooses the import layout: off expects
  the 12-column stance+run sheet; on expects 44 columns and writes stance, run, swing, cast, shoot, block, hit,
  die, critdie and spawn (4+8+4+4+4+2+2+6+6+4). The flag is stored as `combatAnimations` (Studio-only); an
  actor whose stored sheet already has combat sections starts on. A narrower sheet is rejected with the guide
  link; the column order and vocabulary live in Help › NPC & enemy sprite sheets.
  The `?` beside **Import sprite sheet** opens Help › NPC & enemy sprite sheets, including the Flare
  sample animations folder and the template guide.
- Fighter gear opens **Fighter settings**: stat rows (Flare `[stats]` keys such as `level`, `stat=hp,10`,
  `power`, `melee_range`), a **Can Join Party** switch and **Make it enemy**. The engine-visible truth for
  fighter stats is the NPC file's `[stats]` section, loaded by the engine's `StatBlock::load()`. Studio edits
  those rows through the NPC preset's `npc_stats` property and writes the section on save; the
  `npcs/fighter-presets/<id>.json` file is Studio link metadata only (ignored by the engine and not read back
  as stats). Can Join Party is represented in-engine by the editable **Join My Party** / **Leave My Party**
  dialogue topics using Flare's `take_a_party`; the UI reads their presence, not a separate flag.
  A warning appears when the fighter has no attack animation (`swing`/`cast`/`shoot`) or no offensive power.
  **Make it enemy** turns the NPC into an enemy preset (`enemies/<slug>.txt`, see [enemy-editor.md](enemy-editor.md)) and converts every placement of
  that NPC on every text map, keeping x/y/facing; each map is backed up under `.flare-studio/backups/` first and
  the confirm states that the NPC's dialog/shop/quest behavior disappears from those maps. JSON maps are skipped
  and reported. The fighter JSON keeps `fighterId` and `enemyPresetId`, so renames never break the link.
- Properties list shows only what is set; new keys go through the searchable Add property palette (synonym
  search). Project-backed values get a small search button beside the field and pick from the project's own
  statuses, items, classes, sounds, NPC files, stats and effects. Raw Flare keys belong in Tooltips only.
- Shop and loot requirements pick statuses from the campaign list; dialogue voice and portrait pick from
  `soundfx/` and `images/portraits/` (`src/editor/projectReferences.ts`).
- Quest flow prerequisite, accept and complete statuses use the same campaign-status picker while still
  accepting a typed custom status.
- No engine feature may be removed, only relocated.

## Dialogue

- Dialogue opens as a chat (`src/components/dialogue/MomentChatView.tsx`, helpers in
  `src/editor/dialogueChat.ts`): NPC bubbles left with portrait, player right, "shows when" condition chips,
  effect chips. Deleting a chip or line removes only its own file line.
- The Effect picker offers every Flare dialogue action (`src/editor/dialogActionChips.ts`). Conditions stay
  in the condition picker; `loot_count` and `reward_loot_count` are topic-wide settings. Boolean actions
  (`stash`, `save_game`, `repeat`, `show_on_minimap`) are added as `true`. Raw Flare keys stay in tooltips;
  parity with the engine event catalogue is enforced by `src/editor/dialogActionChips.test.ts`.

## Instances across maps

Every sidebar NPC/enemy preset row expands to its project-wide placements (`instances`, built by
`src/hooks/usePresetInstances.ts` from the live map and saved map files). Clicking a placement opens its edit
window, switching to that map first when needed (`useAppMainBuilder.handleEditInstance`); the instance dialog
header shows a map tag (`ObjectManagementDialog.instanceMapName`).

## Deleting a preset

Deleting a preset from a sidebar row (right-click → **Delete**) removes it everywhere. It first shows an inline
confirm with the number of instances and the maps that use it. Confirming deletes the definition file, its
`.flare-studio/presets.json` entry, and every placement in open, remembered and on-disk maps. The preset editor's
own **Delete preset** keeps its guarded behavior (refused while another placement or file reference exists);
removing a single placement stays in the map pawn's instance menu.
