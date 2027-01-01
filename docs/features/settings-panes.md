# Settings cards and Engine data panes

Feature detail split out of `AGENTS.md` (2026-11-22). Rules and invariants live in `AGENTS.md`; verify against
`src/` before trusting a line here — the code wins.

## Acceptance criteria

- [ ] Every settings save goes through the merge serializer: keys the pane does not own, comments and section
  order survive untouched.
- [ ] A new project gets the full default menu set from `electron/templates/menus`, and edits land in the
  project's own `menus/*.txt` — never in the template folder.
- [ ] Repeated and nested keys (`slot`, `equipment_slot`, `tab.*`) are edited as rows, not as raw text.
- [ ] Read-only panes (Status tracking) stay read-only and say where the data comes from.
- [ ] Picking the Flare engine folder in the Flare tab enables Play in one step; a folder with no engine on disk
  says why instead of silently doing nothing.

## Stats card

- The Stats card XP pane also edits `enemies/xp_scaling/*.txt` tables (`[absolute]` / `[relative]`
  `level=N,multiplier`). Enemies point at a table with `xp_scaling=`. The shared `xp-scaling-suggestions`
  datalist feeds the enemy field.
- The Stats card also edits `engine/combat.txt`, `engine/damage_types.txt`, `engine/xp_table.txt`,
  `engine/classes.txt`, `engine/hero_options.txt`, `engine/hero_layers.txt` and `engine/equip_flags.txt`
  (in-card sections). `engine/elements.txt` is deprecated in Flare; use damage types. `engine/hero_layers.txt`
  is also deprecated; Flare prefers `render_layers` in `engine/stats.txt`. Equip flags use `id` and `name`
  (not the outdated name/description example in the default file).
- `items/step_sounds.txt` and `engine/avatar/<base>.txt` are edited in the Stats Appearance pane. `sfx_step` in
  `engine/stats.txt` uses the `step-sound-suggestions` list of those ids.

## UI Settings card

- Edits `engine/font_settings.txt`, `engine/font_colors.txt`, `engine/tooltips.txt`, `engine/resolutions.txt`,
  `engine/combat_text.txt`, `engine/icons.txt`, `engine/menu_backgrounds.txt`, `engine/mouse_cursor.txt`,
  `engine/widget_settings.txt`, `engine/default_settings.txt` and `engine/default_keybindings.txt` (in-card
  sections). Tile size, Localization and Engine data stay on the General pane. `default_settings` and
  Font style extras are editable chips. Keybindings show separate bind and input-type controls (keyboard,
  mouse, gamepad button, gamepad axis), so the `bind,type` payload is never typed by hand.
  `default_keybindings` are in a Defaults pane; they are the mod's shipped player defaults (often only in packs
  such as gcw0_defaults). Colors are `r,g,b` or `r,g,b,a`. `font_fallback` has been removed from Flare. There is
  no `fonts.txt`; TTF files live in `fonts/` and are named in `font_settings.txt`. The Fonts pane can add a
  `.ttf` into the project and preview it. `soundfx/subtitles.txt` is edited in a Subtitles pane (style plus
  id/text rows tied to a sound file). Keybindings are saved in the current format (`file_version` and a
  `[default]` section of `action=bind,type`).

## Menus

- UI Settings → Menus edits the project's own `menus/*.txt` files. The left list comes from that folder;
  selecting a panel shows shared keys plus the panel's own settings. Unknown keys, comments and repeated keys
  are kept when the panel is saved.
- New projects start with the default menu set from `electron/templates/menus` (the 25 files the engine loads).
  A project whose `menus/` folder is empty shows **Create default menus**; this copies only missing files, so
  existing edits are never replaced.
- Simple panel keys are described in `src/editor/menuFields.ts`; Action bar and Health/Mana/Experience bars have
  their own section in `src/components/menus/MenuExtraSettings.tsx`. Missing booleans use the engine default
  (`defaultValue`), not `false`. Durations are written with `s`/`ms` as the engine expects.
- Labels are edited with X/Y, text alignment and a hide switch; primary-stat buttons and equipment-set buttons
  have their own name/position/image controls. Colour-alpha fields, repeated/nested keys (`slot`,
  `equipment_slot`, `tab.*`) and the remaining Character/Inventory/Stash fields are preserved but not editable
  yet; they are listed in `src/editor/menuCoverage.test.ts`. That test compares
  `src/schema/attribute-reference.json` with the editors, so a new engine key fails until it is exposed or
  explicitly added to the unsupported list. The schema's `keybinds_bg_color` is the parser's
  `scrollpane_bg_color`.

## Flare tab

- **Set/Change Flare Location…** opens one native dialog: a folder picker on Windows/Linux (Electron cannot show
  files and folders in one dialog there), files and folders together on macOS. The main process resolves the
  choice (`electron/flareLaunch.cjs`, `resolveFlareLaunchTarget`) and only saves a path it can actually launch:
  for a folder it looks for `flare`/`flare.exe` at the top, then `build/flare`/`build/flare.exe` (a CMake
  checkout such as `../flare-engine`), then `AppRun` inside an extracted one-click install (`usr/share/flare`
  data present). The pick is saved as chosen (folder or file): Play resolves it, and the panes that derive an
  engine data path from it keep the folder's `mods/`. Selecting `/usr/bin` finds a distro-installed `flare` the
  same way.
- A path that cannot be used is not saved (the resolved file must also pass `looksLikeFlareExecutable`); the
  reason appears under the location in the Flare tab (and in the Play popover). Cancelling the dialog changes
  nothing and shows no error.
- Launch resolves the stored path again before spawning, so an older saved folder still works, then checks
  `looksLikeFlareExecutable` on the resolved file. That check accepts a `flare`-named file and the one-click
  install's `AppRun` when the extracted AppImage layout is present. It checks only the name and layout, not the
  file's origin — it narrows what can be spawned, it is not a provenance guarantee.

## World Settings card

- Edits `engine/gameplay.txt`, `engine/misc.txt`, `engine/death_penalty.txt`, `engine/default_music.txt` and
  `engine/loot.txt`. `engine/fow_mask.txt` was already in the Fog of war block. Cutscenes are edited here too
  (see `content-editors.md`).

## Engine data panes

- Status tracking (Engine data → Status tracking) is a read-only index of campaign statuses found in project
  `.txt` files: where each status is set, unset, required or mentioned.
- Mod settings (Engine data → Mod settings) edits the project `settings.txt` manifest: description, version,
  `requires` (dependency load order), game and engine version bounds. Play uses that requires list plus this
  folder name as `--mods`. The player's global `mods.txt` is not edited.
- Test save (Engine data → Test save) writes a temporary `avatar.txt` under
  `path_user/saves/<prefix>_studio_test/1/` with map, XP, items and campaign statuses. It does not launch Flare.
  The Play button still writes its own short-lived playtest save when the user runs the game. Requires an
  Electron restart for `write-flare-test-save`.
