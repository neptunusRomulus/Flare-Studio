# Content editors — books, statuses, items, animations, cutscenes, quests

Feature detail split out of `AGENTS.md` (2026-11-22). Rules and invariants live in `AGENTS.md`; verify against
`src/` before trusting a line here — the code wins.

## Acceptance criteria

- [ ] A hand-made `animations/*.txt` is never overwritten: Studio writes `<name>_studio.txt` beside it.
- [ ] Book, status/power and quest saves keep unknown keys, repeated keys and section order (`content.cjs`
  merge helpers, fixtures in `tests/fixtures/`).
- [ ] A power `script=` is written as `trigger,filename` and resolves against an existing `scripts/*.txt`.
- [ ] Editing a randomizer definition does not detach the items that reference it by `randomizer_def`.
- [ ] The Items sidebar lists items as flat rows grouped under plain role headings (no collapsible
  accordions), matching the NPC/Enemy/Event list style; the search row has a local `Search...` input,
  an icon-only gear (`Item Settings` tooltip) and the icon-only `+`.
- [x] Project references stay searchable and self-describing: shared `ReferenceField` / `ReferenceListField`
  pickers show project labels and allow a custom value. Item editing picks item types, equipment flags,
  classes, animations, statuses, books, skills, sounds and crafting sounds from the effective project and
  required-mod files (`items/types.txt`, `engine/equip_flags.txt`, `engine/classes.txt`, `items/qualities.txt`,
  `engine/stats.txt`). Quest rewards pick loot tables and items, quest step status/class chips pick project
  values, enemies pick skills by name with their ID, powers pick animation/sound files, items pick post effects,
  crafting sounds, skills and sound FX, books pick header sounds plus block statuses, and cutscenes pick header
  images and sound effects. Enforced by `src/editor/projectReferences.test.ts`,
  `src/components/QuestStepCards.test.tsx` and `src/components/WhenDoneRow.test.tsx`.

## Books

- The Books rail layer edits `books/*.txt` as MenuBook files: header `pos`, `align`, `background`, `close`,
  `soundfx_open`, `soundfx_close`; `[text]`, `[image]`, `[button]`; and `[event_open]` / `[event_close]`
  (not `[event]`). There is no title key. Buttons and book events use EventManager component keys (`script`,
  `book`, `cutscene`, `requires_status`, …). Empty keys are omitted; comments, INCLUDE and unknown keys are kept.
  Header keys missing from INCLUDE files are not invented on save.

## Skills and Statuses (powers, effects, campaign statuses)

- Content rail order: Items, Skills, Books, Statuses, Quests. The Skills layer holds every power grouped by
  usage (`src/components/powers/`, pure logic in `src/editor/powers/`): Skill / Monster Attack / Item Use /
  Trap, with an icon-only `+` that opens the power template picker. The Statuses library holds Buffs, Debuffs
  (effects) and Story Flags (campaign statuses). Files are edited line by line (`sectionFile.ts`); slider
  bands come from `scripts/power-tiers.mjs` (flare-game p33/p66). Status fields use the shared
  `story-flag-suggestions` datalist.
- Power editor `script=` is `trigger,filename` (`on_cast`, `on_hit`, or `on_wall` plus a `scripts/*.txt` path).
  The form labels it **Event**, shows the trigger with plain labels, and targets events with the same searchable
  picker as event cards; animation, caster animation, sound and damage type use project-backed reference fields.
  Common properties stay grouped in Properties; `More` reveals every remaining engine-supported power key.

## Items, animations, cutscenes

- `items/random/*.txt` random variant tables are edited on the Items Random tab; `randomizer_def` on an item
  points at one. The item editor shows the table name instead of the path and its **Edit random tables** button
  opens the Random tab.
- The Items sidebar mirrors the NPC/Enemy/Event lists: an `Items` title row, then a local `Search...` field
  beside an icon-only gear (`Item Settings` tooltip) and the icon-only `+`, and flat rows with a tooltip/context
  menu. Typing filters items by name inside this sidebar only; empty role groups are hidden, and roles stay
  plain title headings that are always visible.
- The Types window edits `items/types.txt`, `items/qualities.txt` and `items/sets.txt` as labeled controls
  instead of raw key/value rows: switches for the type flags, a color swatch plus rgb text for quality/set
  colors, the Icon Library picker for quality overlay icons, project item chips for set membership, and
  project stat/skill pickers for set bonuses. Type and quality sort orders use an ordered list fed by the
  effective project and required-mod ids. File paths are not shown; unknown keys, comments, APPEND/INCLUDE
  lines and field order stay preserved on save.
- An explicit `# role=` comment wins. Without one, the Role shown in the sidebar and editor is Studio-only:
  inferred at read time from Flare fields and their INCLUDE chain (book, quest_item/key/relic, equipment
  fields, resource/crafting types, power/consumable, currency), never written back to the item file. The
  editor labels this field `Role`; saving preserves the engine `item_type` and only writes `# role=` when the
  user changes the role, so opening and saving an inferred item stays byte-clean.
- Animation definitions in `animations/*.txt` are edited from Engine data → Animations. Unpacked sections use
  `render_size` and `position` on an 8-direction sheet; packed sections list `frame=` rows. The editor previews
  the selected section and direction from the project image.
- Item skill pickers resolve names through `INCLUDE` and show the name with its ID when they differ (`Shoot (42)`),
  so numbered IDs stay explainable while variants that share a name stay distinguishable. Fields are **Skill Used**,
  **Skill Description**, **Action Bar Skill Swap** and **Bonus Skill Level**; the swap tooltip states that the first
  skill replaces the second in action bar slots while equipped.
- **Max copies per loot roll** writes `loot_drops_max`. Empty means the engine default (no limit), 1 makes the item
  unique; missing keys stay missing on save until changed. The field previously forced 1 and could not express
  unlimited.
- Opening an item in the editor shows its effective values from the item's INCLUDE chain as well as its own
  lines. Repeatable engine keys (`bonus`, `requires_stat`, `bonus_power_level`, `dmg`, `dmg_min`, `dmg_max`,
  `abs`, `abs_min`, `abs_max`, `replace_power`, `loot_animation`, `crafting_items`) are edited as one line per
  entry; saving writes only changed values as local lines and leaves INCLUDE, comments, and untouched repeated
  lines intact. The Requires Stat and Bonus lists edit each stat as a picker row connected to the effective
  project/mod hero and resource stats, with a numeric value and per-row remove/add controls.
- Opening an item starts with every section collapsed; expand only the sections needed to edit. The search box
  filters sections by title and field name and expands the matching sections.
- Item `icon=` is an engine icon-atlas index, not an image path. The item editor, Items sidebar, loot rows, and
  vendor shelves preview the icon from the project/mod `engine/icons.txt` icon sets (the last matching set wins,
  as in the engine). The Icon Library dialog browses those sets and imports PNGs into the project-owned
  `images/icons/studio/` library; imports are packed into paged atlases (64 icons per page at the project icon
  size) on save and registered in `engine/icons.txt` with APPEND-safe `icon_set` lines. The same browser is
  available from item, power, and effect icon fields; item icon IDs remain plain numeric engine IDs.
- Item quality (rarity) uses the effective `items/qualities.txt` from the project and its required mods,
  including `APPEND` and `[settings] sort_order`. The volume-style stepped picker has one stop per quality; its
  track, thumb, and selected label use the quality's engine color, and a custom quality id still works. The
  top of the item edit window has an **In-game Preview** card with
  Inventory, Storage, and Market tabs, showing the live icon and quality overlay, quality-colored name, level,
  description, and market prices. Icon previews are cached per icon ID so typing in the item form does not
  re-encode the icon images on every keystroke. Item text edits stay in a local dialog draft and only the first
  edit marks the draft dirty, so typing does not re-render the rest of Studio.
- The item editor shows only keys the target engine reads. Legacy item keys (`type`, `speed`, `radius`,
  `trait_elemental`, `wall_power`, `use_hazard`, `post_power`, `post_effect`, `requires_hpmp_state`,
  `requires_item`, `new_state`, `modifier_damage`, `lifespan`, `face`) are hidden from the form; existing lines
  stay untouched in the file. Deprecated `price_per_level` is hidden too, with existing lines preserved on save;
  list-valued fields explain their comma-separated syntax in tooltips. The **Unknown fields** section appears only
  when the file contains keys the target engine does not know; it has no Add palette, and those keys are preserved
  on save.
- Item damage and absorb are grouped separately from their level-scaled `dmg_min`/`dmg_max` and
  `abs_min`/`abs_max` components, which stay collapsed under "Advanced damage scaling".
- Repeatable and composite item values use labeled rows instead of raw comma text: stat pairs, damage/absorb
  ranges, scaling pairs, crafting items with a quantity, power targets, post effects, and event steps each have
  their own pickers and fields. Event targets are labeled **Event** and chosen from project events.
- Cutscenes in `cutscenes/*.txt` are edited on the World Settings card. The editor lists those files, keeps
  component order and INCLUDE lines, and writes the engine file (not a JSON sidecar). Header `music` picks
  from `music/`; a scene's `image` and `soundfx` pick from `images/` and `soundfx/` with a searchable card
  list (`src/editor/projectReferences.ts`); typing a path still works.

## Quests

- Multi-stage quest journals are edited as step cards; condition chips pick statuses and classes from the
  project (`src/components/QuestStepCards.tsx`); the Role center uses Moments (including Play and a
  shop-open indicator). List and Board stay behind a toggle. "When done" rewards pick items and loot tables
  from the project and keep a typed fallback.
