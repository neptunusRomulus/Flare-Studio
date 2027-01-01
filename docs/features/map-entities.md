# Map, entities, events and the quest map

Feature detail split out of `AGENTS.md` (2026-11-22). Rules and invariants live in `AGENTS.md`; verify against
`src/` before trusting a line here — the code wins.

## Acceptance criteria

- [ ] An entity that was never placed stays at -1,-1, reads as "Not placed" and is never written to the map
  file.
- [ ] Placing an event writes instance keys only (location, hotspot, activate, requires_*, cooldown/delay,
  tooltip) plus `script=scripts/<id>.txt` — never the action components.
- [ ] The Events rail usage count reflects live placements, including unsaved ones on the open map.
- [ ] A cell painted with one tileset slot keeps that slot's texture after switching to another slot, and the
  selection survives save/load.
- [ ] Creating a new map in a project keeps the project's loaded slots (tilesets, detected tiles, brushes) but
  starts with blank painting.
- [ ] After a renderer reload (Ctrl+R) Studio reopens the last project with its map tabs and active map.
- [ ] The map tab strip shows only the current tab; clicking that tab opens the list of all open
  maps and enemy tabs, with no separate list button.
- [ ] Switching to another map tab shows a spinner on the clicked tab and "Loading <map>…" over the canvas
  while the previous map stays visible (no blank-grid flash); a tab already visited in this project restores its
  in-memory snapshot without a disk reload or spinner; the snapshot is dropped if the file's mtime/size changed
  (external edit or preset deletion). A save failure aborts the switch and keeps the
  current tab; a failed load keeps the previous map. Each tab restores its own zoom/pan and undo/redo history
  (history can be turned off in Engine Settings → General → Map Switching to save memory).
- [ ] Opening a legacy Flare mod whose maps are authored as `maps/*.txt` lists and opens those maps without
  creating Studio root JSON maps first.

- [ ] A placed NPC, enemy or the hero draws its Flare animation sprite on the map when its look resolves; an
  unresolved look keeps the role marker (pink diamond for an NPC/enemy, orange diamond for the hero).
- [ ] A placed event draws a small orange heads-up badge with a pointer tail instead of a full-cell diamond;
  stacked events keep the count badge.
- [ ] Clicking a placed NPC or enemy edits only that placement (direction, wander, waypoints, spawn
  conditions, level, group size, spawn chance, category). The sidebar row opens the shared preset editor; saving an instance never rewrites
  `npcs/*.txt` or `enemies/*.txt`.
- [ ] Make unique copies the preset under a new `name=`, repoints only the selected placement, and leaves
  every other placement on the original preset. Left-clicking a placed NPC/enemy/event opens the instance menu
  with Edit instance, Clone on this map, Clone to another map, and Delete.
- [ ] Clone to another map writes the placement into that map in the background (no tab switch) and keeps the
  same preset. Deleting the last placement of a shared NPC/enemy preset unplaces it instead of removing its rail row.
- [x] A newly placed enemy instance stores a single enemy on the map (`number=1`, 1x1 cell). Its inspector
  edits level and group size as one value or `min,max`, initial spawn chance (0-100) and an optional category
  override; existing group maps keep their saved values and raw ranges until edited. Enforced by
  `src/editor/enemyMapLevel.test.ts`, `src/editor/mapInstanceClone.test.ts`,
  `src/editor/enemyGroup.test.ts` and `src/components/ObjectManagementDialog.instance.test.tsx`.
- [x] Enemy spawn level offers all six engine modes (enemy default, fixed, source level/stat, hero
  level/stat) with a multiplier and a project primary-stat picker for the stat modes. Enforced by
  `src/components/enemies/EnemySpawnConditionsSection.test.tsx` and `src/editor/enemySpawnConditions.test.ts`.
- [x] Enemy level-up and movement keys (`stat_points_per_level`, `power_points_per_level`,
  `max_points_per_stat`, `levelup_restore_hp`, `levelup_restore_mp`, `sfx_step`) are editable in the preset
  editor, default restore to true when omitted and clear the file key when emptied. Enforced by
  `src/components/EditEnemyWindow.advancedStats.test.tsx` and `src/utils/enemyFileWrite.test.ts`.

## Map pawns

- `src/editor/tileMap/actorSprites.ts` resolves the art: an NPC/enemy look is `properties.animations` →
  `properties.tilesetPath` → `properties.gfx`, its mod-root-relative `image=` PNG is cropped by the
  `[stance]` frame for the placement's facing and drawn with that frame's offsets. Packed frames are read
  in engine order (`frame=index,direction,x,y,w,h,offsetX,offsetY`), so the direction field selects the
  pose rather than acting as the frame index. A placement's
  `direction` is the engine's map-facing key and is the single source for the pawn, the instance picker
  and the exported map. Older projects may still hold the same value in `map_direction` or
  `spawn_direction`; those are fallbacks only, and an unset facing falls back to south (7). A legacy Flare
  map placement often carries no look of its own: the loader resolves an NPC's `filename` definition and an
  enemy's `enemyFilename`/category (filtered by the placement level range, matching the engine's picker)
  from `npcs/*.txt` / `enemies/*.txt`, following actor and animation `INCLUDE` chains across the project and
  its dependency mods. Multi-part animation images (`image=path,part`) use the stance frame's part image.
  An NPC with no definition look falls back to the default `peasant_man1` animation; an enemy with no
  resolvable look stays blank.
- On load, a legacy `map_direction`/`spawn_direction` is promoted to `direction` only when `direction` is
  absent, then the alias is dropped. A preset's stance `direction` is definition metadata, not placement
  facing: the preset editor no longer offers a "Facing on map" card, and saving a preset does not
  overwrite the placement's `direction`. The preset editor likewise has no Level or Spawn number controls:
  those belong to the instance, and saving a preset never overwrites placement `level`/`number` or copies the
  placement level into the definition file.
- The hero is composed from the installed Flare's `engine/hero_options.txt` (option 0 gives base and head) and
  `engine/hero_layers.txt` (draw order for `S`), reading `animations/avatar/<base>/<part>.txt`; parts draw in
  layer order at their own frame offsets.
- Images load through `readFileAsDataURL` + `Image`: the loader asks `listTemplateActors` first (that IPC
  registers the installed Flare's `mods/` as a readable root), then reads the art. Results cache per
  look/direction/project/Flare path and clear on project change; pawns are static (one stance frame per
  facing, no animation).
- Event pawns use `drawEventBadge` (`src/editor/tileMap/renderDraw.ts`); the drag preview draws the same badge
  in `src/editor/tileMap/renderOverlays.ts`.

## Tileset slots

- Background and Object share their layer tabs ("Slots" in the brush toolbar). One grid holds every slot's
  paintings: `layerCellTilesetKey` stores the slot's tileset file name per painted cell, and rendering resolves
  the tileset per cell (`src/editor/tileMap/renderDraw.ts`). Switching the active slot only changes the palette,
  never painted cells.
- Every paint path records the slot (`recordCellSlotKey`): brush, rectangle/circle/line, bucket, fill selection,
  stamp and paste; erasing clears it (`clearCellSlotKey`). Object placements store `tilesetKey` on the
  `AssetRecord`, so the same gid painted from two slots keeps its own sprite rect.
- Saved maps carry `layerCellTilesetKeys`; loading applies the saved width/height before restoring them.
- Older maps can list their slots without the slot's tileset: the tileset survives only as a legacy `tilesets[]`
  entry whose file name embeds the slot id (`background_tab2_...`). Loading gives that tileset back to its slot
  (`adoptLegacyTilesetIntoSlotTabs`); otherwise the first layer switch takes the empty-slot path and drops the
  palette and the painted cells.
- A map whose `tilesets[]` is empty gets one synthesized from the first tileset image in the project. That entry
  names no layer, so loading puts it on the shared Background/Object slot group and gives it to a slot; the map
  opens paintable instead of with an empty palette, and a new map created from it keeps those slots.
- New maps carry the project's slots over: `resetForNewProject(width, height)` copies the shared
  Background/Object `layerTabs` with fresh blank data sized to the new map (`src/editor/TileMapEditor.ts`).
  Slots are project-level, not map-level; a new map never restores painting from the previous map.
- Reload session: `useProjectSession` writes the open map tabs and active map to `.flare-session.json`
  (`writeSession`) and keeps a `sessionStorage` marker; on reload `AppMain` reopens that project and the loader
  picks the saved active map (`src/hooks/useProjectSession.ts`, `src/hooks/useProjectLoader.ts`). Unsaved edits
  still come back through the crash-backup recovery dialog, not the session file.

## Map layers

- Flare loads every `[layer]` in file order, and that order is semantic: layers before the last `object` layer
  draw flat, the object layer splits the map for Y-sorted entities, and layers after it draw over entities.
  `background` and `object` have no engine-special behavior; `collision` is the special data layer the engine
  strips from rendering and appends empty when a map omits it. The track of this contract is
  `flare-engine/src/Map.cpp:541-597` and `flare-engine/src/MapRenderer.cpp:828-859,1069-1099`.
- Studio keeps the three core drawing targets (Ground = `background`, Object, Collision) in
  `src/editor/layerTypes.ts` and also supports arbitrary extra Flare layers. The Layers control in
  `TilesetPanel` adds a named extra layer just below the object split, renames/reorders/deletes extra layers,
  and protects the core layers. Imports preserve authored order verbatim; exports only append a missing
  `collision` layer and never invent an `object` layer.
  Editor-only pseudo layers (including `powerTree`) are not map tile layers: they are hidden from the Layers
  control and never exported in `[layer]` blocks.
- Collision values are documented once in `src/editor/collisionValues.ts` with the engine `MapCollision.h`
  names. Studio's palette paints 1-6, including `5 MAP_ONLY` and `6 MAP_ONLY_ALT`; values 0 is the eraser and
  7-8 are runtime-only. The canvas overlay and legend distinguish all six, and the minimap uses the engine
  mapping (1/5 walls, 2/6 obstacles, 3/4 hidden).
- The renderer keeps each tile layer in its authored position. Tall object tiles are Y-sorted inside the
  object pass, and placed actors, events and the hero draw after the object pass but before post-object
  layers, so they stay visible above object tiles at every zoom level while post-object layers still cover
  them. Pre-object and post-object layers stay flat.
- Opening a raw map text resolves its authored `tileset=` header (a Flare tilesetdef) across the project and
  its required dependency mods before falling back to `[tilesets]` grid images. The def's `img=` sheets become
  per-cell tileset tabs using Flare tile ids and origins, so multi-image tilesets such as `tileset_grassland`
  render and paint correctly; a Studio root JSON that omitted or kept an empty placeholder `tileset_` def is
  corrected in memory from the canonical map or latest `.editor/migration-backup` header.
  The `[tilesets]` grid fallback still restores extra layers such as `snowtop` or `bridge`, and a save before
  the images finish loading keeps the original header.
- Legacy mods whose maps are still authored `maps/*.txt` open directly: when no Studio root JSON exists,
  `open-map-project` returns the authored text and the loader/tab switch call `loadFlareMapTxt` instead of
  creating a root JSON map first. The normal one-time project migration still runs if the project has not
  been migrated yet. Unchanged tabs no longer rewrite project files merely because they are switched or
  closed.
- Required mods (for example `fantasycore`) are read through the main-process `project-asset-roots` resolver,
  which grants only folders that look like Flare mods (`settings.txt`); tilesetdef images, actor animations,
  portraits, sounds, music and other reference pickers search the project first, then required mods, then
  `default`. Reference options are deduplicated project-first and sprite loading uses the same roots.
- Background and Object still share their palette slots as a Studio convenience (see Tileset slots); that is
  UI-only and not an engine requirement.

## Map switching performance

- `src/hooks/useEditorTabs.ts` switches without clearing the canvas: the clicked tab turns active with a
  spinner, the leaving map saves while the next map is read from disk in parallel (same project only), then the
  next map loads in place over the old grid. Each visited tab keeps a bounded in-memory snapshot of its saved
  map (96 MB total); a tab opened again restores that snapshot without a disk read or spinner when the file's
  mtime/size still match, and the Setting toggle still disables it. Legacy maps/*.txt tabs with no Studio JSON
  are not snapshotted. Save failure leaves the old map in memory; load failure reverts
  the active tab, editor map name/project path and reloads the previous map from disk. Tabs whose names slug to
  the same file are read after the save, not in parallel. Phase timings are logged as
  `[TAB SWITCH TIMING]` (saveMs/readMs/loadMs/totalMs/ok).
- Prefetch: hovering a same-project tab (strip or all-tabs list) calls `openMapProject` ahead of the click and
  keeps the parsed data in a 15 s, 96 MB-bounded cache (`src/hooks/useEditorTabs.ts`). Settings toggle
  `Prefetch Maps on Hover` (`flare-studio.mapSwitchCache`).
- Tileset images: `TileMapEditor.loadImageFromDataUrl` / `getCachedDecodedTilesetImage` keep decoded
  `HTMLImageElement`s across maps (64 entries / 64 MB cap) plus the existing last-tileset cache (80 entries),
  so switching back to a map does not re-decode its images.
- Per-tab state: zoom/pan and undo history are captured on leave and restored after load. History sharing is
  controlled by the `Keep Undo History per Tab` toggle (`flare-studio.mapTabHistory`); with it off each load
  resets the undo stack to the loaded map. Loaded JSON data and history are never mutated between tabs.

## Entities

- "+" in the list header opens an inline, name-first draft card (NPCs, enemies, events): type a name, then
  Enter or the tick creates it; Escape or X cancels. Creation never opens an editor — clicking the new row does.
  A duplicate name shows the same amber heads-up instead of overwriting: enemies may confirm "Create anyway",
  while event names stop there, because an event is a real `scripts/*.txt` file.
  Add cards have no coordinates: position is instance data set by placing on the map. Unplaced = -1,-1, shown
  as "Not placed", not exported to the map (`src/editor/entityPlacementRules.ts`).
- Dragging anywhere on an NPC or enemy row places an instance of that preset; dragging the same row again creates another independent instance with its own id, starting from the preset defaults (Clone copies the source instance's overrides instead). An enemy row is draggable only when its definition has the required fields (appearance/`INCLUDE`, positive health, category, valid rarity and positive definition level); incomplete rows show the missing fields in their tooltip and click opens the editor instead of arming placement. Dragging an event row always creates a new event instance. NPC rows are keyed by their definition file and enemy rows by their canonical preset file (not just the display category), so distinct presets are not merged. The rail keeps one row per preset, with a count of its placements. The 6-dot grip reorders the NPC/enemy
  lists and arms click-to-place; the event grip is a second drag-to-place handle. Shared card:
  `src/components/SidebarDraftCard.tsx`; sidebars: `src/components/SidebarActorEntries.tsx`,
  `src/components/SidebarEventEntries.tsx`.
- NPCs, enemies and events each have an independent `Search...` field beside their `+` button. Typing filters
  that rail's rows by display name, keeping each matching preset's placements; the query resets when switching
  between NPC, enemy and event layers. The Items rail has the same local search (see
  [content-editors.md](content-editors.md)).
- The enemy preset editor is documented in [enemy-editor.md](enemy-editor.md). Its **Import sprite sheet** uses the same import as the NPC editor. A **Fighter**
  switch at the top of Look chooses the layout (off: 12-column stance+run, on: 44-column full set), stored as
  the Studio-only `combatAnimations` flag. The derived
  grid is stored on the enemy as `spriteSheet`, and saving copies the PNG to `images/enemies/` and writes
  `animations/enemies/<name>.txt` (a hand-made file keeps its name and Studio writes `<name>_studio.txt`).
  **Import portrait** is a Studio-only preview because Flare enemy definitions have no portrait key; the UI
  labels it so. `spriteSheet`, `tilesetSourcePath` and `portraitSourcePath` never reach the enemy file.
  The advanced stats include every engine level-up and movement key: `stat_points_per_level`, `power_points_per_level`, `max_points_per_stat`, `levelup_restore_hp`, `levelup_restore_mp` and `sfx_step`. The level-up restore switches default to true when omitted, and emptying a field removes its key. Enforced by `src/components/EditEnemyWindow.advancedStats.test.tsx` and `src/utils/enemyFileWrite.test.ts`.
- The rail is the preset library; the map is where instances live. Clicking an NPC/enemy row opens its preset
  editor, while clicking a placed pawn opens the instance inspector (`ObjectManagementDialog` in instance mode).
  The inspector keeps the preset name as a read-only reference with **Edit preset** and **Make unique**
  actions (`src/components/actor/PresetReference.tsx`). Instances always save to the map, never to the preset
  file; saving a preset asks for confirmation and names the number of placements and maps that will change.
- Left-clicking a placed NPC/enemy/event opens `MapInstanceContextMenu` at the pointer: **Edit instance**,
  **Clone on this map**, **Clone to ▸ <map>**, and **Delete**. Cloning places another instance of the same
  preset (no new preset file); Clone to writes the target map directly, without switching tabs, restores the target if the write fails, and reports the
  result in a toast. If the target map is open in another tab the clone is refused until that tab is closed, so
  its in-memory copy cannot overwrite the new placement. Remove placement removes the placement; when another placement still uses the same NPC/enemy preset
  the row stays, otherwise the last placement is unplaced with a toast so the preset stays in the rail. Events are triggers and may share a tile with actors or other events; actors still avoid actor tiles. The menu is wired
  through `setObjectContextMenuCallback` (`src/editor/tileMap/pointerInput.ts`); right-click over an instance is inert.
  Left-click hit testing forgives the sprite standing above its origin tile.
- **Make unique** is the only way an instance stops sharing a preset: it writes `npcs/<name>.txt` or
  `enemies/<name>.txt` with a fresh `name=`, then points only this placement at the new file
  (`uniquePresetName` / `renameDefinitionName` in `src/utils/actorUnique.ts`). It reserves a free file stem
  against every preset in the project and refuses to overwrite an existing one. Cloning (instance menu) copies the
  placement and keeps the same preset. An enemy instance edits `level` (single value or `min,max`), group
  size (`number`, single value or `min,max`), spawn chance (`chance`, 0-100), category, direction, wander
  radius, waypoints and spawn conditions; `map_level` becomes the map's `level=` and never leaks into the
  preset file.
  Loading a map promotes an existing enemy `level=` to `map_level`, so editing the preset's base level later cannot
  change that placement.
- Every placement stores a stable `studioId`; every preset reference stores a stable `presetId` shared by all of
  its placements. JSON maps keep these fields on the object. Flare text maps carry them in a leading
  `# studio-instances:` JSON comment, which Flare's `FileParser` skips; moving an instance keeps its id, and
  importing/exporting a text map no longer rewrites an NPC's original `filename` to `npcs/<object name>.txt`.
  This uses `src/editor/studioInstanceIds.ts`. Keys this Studio version does not recognise are remembered from the
  imported text and written back verbatim; they are never invented for objects created in the editor. Preset ids are
  backed by `.flare-studio/presets.json` (`src/editor/presetRegistry.ts`), so two maps agree and renaming/moving the
  preset file preserves the id. The registry is synced after a text map loads. Invalid registry JSON is backed up
  beside the registry before a clean one is written; registry mutations are serialized so two saves cannot silently
  overwrite each other. Cross-map text clones append a fresh `studioId` with the source `presetId` to the target
  map's metadata comment.
- Deleting a preset is separate from removing a placement. Right-clicking a preset row and choosing **Delete** asks
  first with the instance count and map names, then deletes the `npcs/*.txt`/`enemies/*.txt`/`scripts/*.txt` file, its
  registry entry, and every placement in open, remembered and on-disk maps. Event action presets use the same flow.
  Removing one instance stays in the map pawn's instance menu; the preset editor's own delete keeps its guarded rule.

## Events and scripts

- Events are reusable `scripts/*.txt` files (a queue of `[event]` steps: EventManager components such as
  `set_status`, `reward_*`, `loot`, `spawn`, `msg`, `cutscene`, `book`, `script`). The Events rail lists those
  files with a human label (`scripts/open_gate.txt` reads `Open Gate`) and a usage count; the file stem stays
  the identity on disk. "+" creates one from the same inline draft card as NPCs and enemies, without opening
  the editor. Drag anywhere on the row (or the grip, or arm and drag an area) onto the map to place an instance; repeat to add more instances of the same preset. Use the instance menu to edit, clone, or delete one placement.
- Event Requirements pick statuses and items from searchable cards; the free-text status input and typed
  fallback stay. Enforced by `src/components/events/EventRequirementsSection.test.tsx`.
- The instance inspector (double-click a placed event) sets location, hotspot, `activate` (`on_trigger`,
  `on_interact`, `on_load`, `on_leave`, `on_mapexit`, `on_clear`, `static`), `requires_*`, cooldown/delay,
  tooltip and `script=`. Map export writes those instance keys plus `script=scripts/<id>.txt`, not the action
  components. Books, NPC dialogue and other `script=` fields use the same list (`event-script-suggestions`).
- Spawn conditions pick project statuses, items and hero classes from searchable cards; numeric level and
  currency fields stay typed. Spawn level offers all six engine modes — the enemy's own level, a fixed level,
  or level/stat scaling from the source or hero — with a multiplier and a project primary-stat picker for stat
  modes. Enforced by `src/components/enemies/EnemySpawnConditionsSection.test.tsx` and
  `src/editor/enemySpawnConditions.test.ts`.
- The event inspector's “More” rows pick statuses, hero classes, cutscenes and random map lists from the same
  cards; typed values still round-trip. Enforced by `src/components/events/EventExtraPropertiesSection.test.tsx`.
- No second Events tab. Deleting a script file uses the `delete-project-file` IPC (Electron restart required
  after this addition).

## Quest map

- Content > Quests: the Quest Map (`src/components/QuestMapView.tsx`, graph in `src/editor/questMap.ts`)
  replaces the map view; the network button next to "+ Quest" toggles it. Read-only: quests, the NPCs and map
  events that start/advance/end (NPCs also: talk about) them, and quest unlocks, linked by statuses.
  Dragged card positions live only in the Studio sidecar `content/quest-map.json`.
