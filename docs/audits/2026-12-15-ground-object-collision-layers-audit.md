# Studio parity audit — ground, object and collision layers

**Date:** 2026-12-15
**Audit type:** source and documentation review.
**Status:** findings fixed on `main-dev2`; see Remediation below. The scorecard and findings record the pre-fix baseline.
**Scope:** Flare Studio against the flare-engine map-layer and collision contract, with focus on ground (`background`), `object` and `collision` layer behavior.

## Baseline

| Repository | Revision | Notes |
|---|---|---|
| `Flare-Studio` | `1d4db95` | Working tree used as-is |
| `flare-engine` | `56c747a9` | Engine source of truth |
| `flare-game` | `af6eee6` | Runtime map fixture data |

Method: read the engine map loader/renderer/collision/minimap/saver/event code and the generated engine attribute docs; read Studio's layer metadata, import/export serializers, layer grid, rendering, palette and collision tileset code; inspect existing layer tests and real game maps.

## Engine contract (what Studio has to match)

1. **Layers are arbitrary named entries in file order.** `flare-engine/src/Map.cpp:541-597` loads each `[layer]` by its `type`, requires `format=dec` (`Map.cpp:551-556`), and validates `data` to exactly map width × height. `MapSaver.cpp:179-199` writes the layers back in `map->layernames` order. No engine list restricts layer names.
2. **`collision` is the special collision layer.** `Map.cpp:336-344` appends a missing `collision` layer, while `MapRenderer.cpp:176-221` strips `collision` out of the rendered layer list. Every collision layer tile is read by `MapCollision` (`MapCollision.h:87-106`).
3. **Collision values are a fixed enum.** `MapCollision.h:88-94`: `0 BLOCKS_NONE`, `1 BLOCKS_ALL`, `2 BLOCKS_MOVEMENT`, `3 BLOCKS_ALL_HIDDEN`, `4 BLOCKS_MOVEMENT_HIDDEN`, `5 MAP_ONLY`, `6 MAP_ONLY_ALT`; `7` and `8` are runtime entity/enemy blocking values. Movement rules are in `MapCollision.cpp:238-267`; flying bypasses values 2 and 4, normal movement treats 1 and 3 as walls and allows 0, 5 and 6.
4. **Layer order is semantic.** `MapRenderer.cpp:557,828-859,1069-1099` splits rendering at the last `object` layer: layers before it render flat, entities render at that point, layers after it render over entities. If there is no `object` layer the split index stays `0`. The engine has no reserved `background` type; any non-special layer name is drawn in file order.
5. **Fog and parallax use reserved names.** `fow_dark` and `fow_fog` are special-cased in `Map.cpp:346-391` and `MapRenderer.cpp:844-855,1084-1095`; `SaveLoad.cpp:767-802` saves only `fow_dark`. `MapParallax` layers are looked up by layer name.
6. **Minimap and mapmod semantics.** `MenuMiniMap.cpp:395-399,467-472` draws collision values 1 and 5 as walls and 2 and 6 as obstacles. `EventManager.cpp:1024-1090` treats `mapmod` on `collision` as collision-data changes and other targets as named layer replacements.
7. **Game data uses extra layers.** Runtime maps contain `background_fringe`, `backgroundfringe`, `snowtop`, `snowbottom`, `snow_bottom` and `bridge`, for example `grot_lagoon` order `background, backgroundfringe, snowbottom, object, snowtop, collision`, `iron_labyrinth_chasm` order `background, background_fringe, object, collision` and `underworld` order `background, bridge, object, collision`.
8. **Engine docs do not state the authoring contract.** `docs/gen/attribute-reference.md` (73 lines) only defines value types; `docs/attribute-reference.html` lists layer attributes (`type`, `format`, `data`) but not special layer names, layer ordering/entity split, collision enum meanings or fog rules. Tiled workflow documentation is in `flare-game/tiled/README.md`; it describes exporting `.tmx` to runtime `.txt` but not these semantics either.

## Coverage scorecard

| Area | Engine contract | Studio status | Verdict |
|---|---|---|---|
| Ground (`background`) layer | Ordinary tile layer; no special engine behavior | Paint/render/import/export works; shared tileset slots with `object` | Core present; Studio adds non-engine ordering rules |
| Object layer | Y-sorted entity split in layer order | Paint/render/import/export works; objects and placed actors draw above all tile layers | Core present; rendering order diverges |
| Collision layer | Values 0-6 map-authored; 1/5 walls and 2/6 obstacles on minimap; auto-added when absent | Layer exists; palette/legend only values 1-4; minimap renders no collision; hidden variants are faint outlines | Material authoring/preview gaps |
| Extra engine layers | Arbitrary named layers in file order | Import/export preserves them; sidebar shows unknown layers; no UI to add/reorder layers; `loadFlareMapTxt` does not restore tilesets for them | Partial |
| Layer ordering | File order is semantic | Defaults sorted by fixed priority; serializer forces `background*` before `object`; renderer reverses layer array; minimap sorts by priority | Divergent/forced |
| Documentation | Engine docs omit the contract | Studio feature docs omit extra layers, ordering and collision values | Gap in both |
| Tests | Contract must be guarded | No coverage for collision 5/6, extra pre-object layers or background-after-object | Gap |

## Findings

### P1 — Studio cannot author or accurately preview collision values 5 and 6

Evidence:

- Engine `MAP_ONLY = 5` and `MAP_ONLY_ALT = 6` are map-authored values (`flare-engine/src/MapCollision.h:93-94`); normal movement allows them (`MapCollision.cpp:238-267`) and the engine minimap renders 5 as wall and 6 as obstacle (`MenuMiniMap.cpp:395-399,467-472`).
- Studio's collision legend lists only values 1-4: `Flare-Studio/src/components/mapTargets.ts:16-18`. Its tooltip assertion freezes that subset: `src/components/mapTargets.test.ts:40-41`.
- The built-in palette art is `Flare-Studio/public/collision_tileset.png` (64×128 at 64×32 tiles = four rows/tiles), so only gids 1-4 can be painted. The Tiled collision sheet has 15 tiles with six visible diamond values (`flare-game/tiled/tilesheets/tiled_collision.png`, 2880×96).
- `drawCollisionOverlay` special-cases 1-4 and gives every other gid the same faint default outline (`src/editor/tileMap/renderOverlays.ts:121-184`), so 5 and 6 are indistinguishable from unknown values.
- Import/export preserves raw collision gids (`TileMapEditor.ts:3987-4055` serializes collision without a tileset offset), so values 5 and 6 are not lost — they are just unlabelled, unpaintable and visually ambiguous.

Missing test: collision palette/legend coverage for all map-authored enum values, and a round-trip/render assertion for 5 and 6.

Suggested fix: define the collision enum once (shared with `MapCollision.h` names), extend the palette to all map-authorable values (or provide a labeled non-texture tool if art is not desired), and give 5/6 distinct overlay/legend styling. Values 0 is the eraser/empty tile; 7 and 8 are runtime-only and should be shown as non-authorable documentation, not paint options.

### P1 — Object-layer rendering semantics differ from the engine

Engine behavior (`flare-engine/src/MapRenderer.cpp:828-859,1069-1099`):

- Tile layers before the last `object` layer render flat (not depth-sorted), entities render at the object split, and layers after it render on top of entities.

Studio behavior:

- `renderDraw.ts:64-289` draws ground-size tiles immediately in reverse layer order, but pushes **every tall tile from every non-collision layer** plus `placedSpriteObjects` and object instances into one `objectsToRender` array (`renderDraw.ts:166-184,188-289`). It sorts that unified array by `x + y` (`renderDraw.ts:278-289`). Tall detection is `height > tileSizeY * 1.5 || width > tileSizeX * 1.5` (`TileMapEditor.ts:1863-1880`), and the check is applied even on `background` layers (`renderDraw.ts:166`).
- `src/editor/tileMap/renderOverlays.ts:53-119` draws tiles, then hero position, actor placeholders, events and previews, then the collision overlay. Actors/hero/events are therefore always above every layer, including post-object layers such as `snowtop`, and never interleaved with the object layer.
- `src/editor/TileMapEditor.ts:2702` also treats `background` as an object placement layer for editing.

Impact: a map whose tall tile or overlay is authored before/after the object split can preview differently from the engine. In particular, Studio Y-sorts tall tiles from pre-object layers (engine renders those layers flat) and draws actors above post-object overlays (engine draws those overlays above entities). This is a parity bug rather than a missing control.

Missing test: renderer-level ordering expectations for a pre-object tall tile, an object-layer tile, an actor, and a post-object overlay.

Suggested fix: make the rendering pass mirror the engine split — draw pre-object layers flat, then Y-sort object-layer tiles with entities/hero/events, then draw post-object layers on top. Keep tall-sprite Y-sorting limited to the object layer (or explicitly document any deliberate departure).

### P2 — Studio cannot create or reorder extra engine layers

Evidence:

- Engine accepts any number of arbitrary named layers in any file order; game data uses six extra names (see contract item 7).
- Studio's `addLayer` only accepts `'background' | 'object' | 'collision' | 'event' | 'enemy' | 'npc'` (`Flare-Studio/src/editor/TileMapEditor.ts:2128`) and `addMapLayer` rejects duplicate types via `canAddLayer` (`src/editor/mapGrid.ts:100-126`). No sidebar/component callers for `addLayer`/`deleteLayer` were found.
- Imported text layers do survive: `loadFlareMapTxt` finds or creates a layer per imported type and snapshots its gids (`TileMapEditor.ts:4152-4275`), and `exportMapText` writes all non-editor-only layers (`src/adapters/flare/serializers.cjs:102-163`). Unknown layers appear in the sidebar as standalone rows (`src/components/layerGroups.ts:1-12,18-32`) but the Map target switch only cycles Ground/Object/Collision (`src/components/mapTargets.ts:3,20-32`).
- `loadFlareMapTxt` clears and repopulates layer data but does not assign tileset tabs for imported layers (`TileMapEditor.ts:4196-4230`); `getLayerTilesetOrFallback` only falls back to legacy tileset data for `background` (`TileMapEditor.ts:776-825`). A raw map reopened through the maps-folder path therefore has no palette for extra layers until tilesets are restored some other way.

Impact: maps that depend on `background_fringe`, `snowtop`, `bridge` etc. can be opened and exported, but the layer cannot be created, reordered, or reliably painted without a separately restored tileset.

Suggested fix: support arbitrary named tile layers in the layer model and UI (add/rename/reorder/delete), remove the one-layer-per-type rule for tile layers, and restore imported layer tilesets when opening map text. At minimum, document the limitation and guard it in tests.

### P2 — Serializer forces `background*` layers before `object`, contradicting engine file-order semantics

Evidence:

- `src/adapters/flare/serializers.cjs:47-81` `isBackgroundLayerType` matches any type equal to/starting with `background`, and `ensureObjectAndCollision` moves every such layer found after `object` to immediately before `object`.
- Engine only special-cases `collision`, `object`, `fow_dark`, `fow_fog` and parallax names (`MapRenderer.cpp`, `Map.cpp` above). A layer named `background_*` placed after `object` is a deliberate overlay in engine terms and would be moved behind entities by Studio.
- No current `flare-game` map puts a `background*` layer after `object`, so this is a latent round-trip bug rather than an observed game-data break.

Suggested fix: stop special-casing `background` names in the serializer. Preserve the authored order and only insert missing `object`/`collision` layers at a documented position. If "ground" must always be first in Studio's authoring model, enforce that in the editor with user-visible ordering rules rather than silently rewriting files.

### P2 — Minimap does not mirror engine collision/minimap semantics

Evidence:

- Engine minimap colors collision 1/5 as walls and 2/6 as obstacles (`MenuMiniMap.cpp:395-399,467-472`).
- Studio `renderDraw.ts:1020-1100` computed `collisionLayers` and also had an unreachable collision branch inside the non-collision loop; collision layers were drawn through a separate pass that only recognized gid 1/2, so map-only values 5/6 contributed no minimap walls/obstacles.
- The minimap also sorted layers by hard-coded priority (`collision 5, object 3, background 1, others 2`) rather than file order (`renderDraw.ts:1020-1045`).

Suggested fix: render collision layers on the minimap with the engine mapping (1/5 walls, 2/6 obstacles), and keep minimap layer ordering aligned with the actual draw/object split.

### P2 — Layer type metadata is duplicated across many lists, already with different order and coverage

These lists all encode layer identity, order or membership:

- `src/components/mapTargets.ts:3` — `MAP_TARGETS = ['background', 'object', 'collision']`; `:16-18` — collision enum subset.
- `src/components/paletteLayout.ts:23` — `DRAWING_LAYER_TYPES = ['background', 'collision', 'object']`.
- `src/components/layerGroups.ts:3-9` — sidebar `GROUPS` starts `['collision', 'object', 'background']`.
- `src/editor/mapGrid.ts:7-19` — `LAYER_TYPE_PRIORITY` (collision 6, object 7, background 8) and the six-member `MapLayerType` union.
- `src/editor/sharedSlots.ts:6` — `SHARED_SLOT_LAYERS = ['background', 'object']`.
- `src/editor/TileMapEditor.ts:1863` — `objectLayerTypes = ['object', 'npc', 'enemy', 'event']`.
- `src/components/mapTargets.ts` / `src/components/layerGroups.ts` / `app` target-group mapping — Ground/Object/Collision UI merge.

Some differences are intentional (display order vs paint priority vs shared-slot membership vs engine layer order). The problem is that none of them is derived from a single source, and the order/coverage already disagree: `DRAWING_LAYER_TYPES` is background/collision/object while `MAP_TARGETS` is background/object/collision and sidebar groups are collision/object/background; collision values are listed in only one place and are incomplete. This is redundancy that will keep producing drift as layers are added.

Suggested fix: create one layer capability/registry (type id, label, engine special-ness, authoring support, order policy, collision enum where applicable) and derive the UI target lists, palette gate, sidebar grouping and validation from it. Keep engine file-order handling separate from presentation order.

### P3 — Documentation gap in Studio and engine

- Engine docs (`flare-engine/docs`) describe syntax/types but not the special layer names, object split, fog layers, collision values or minimap behavior. This is the contract Studio is matching, so it lives only in engine source today.
- Studio `docs/features/map-entities.md:71-94` covers tileset slots and layer cell keys but says nothing about extra layers, layer ordering, the object split or collision values 5/6.
- Existing tests cover only 1-4 collision tooltip (`src/components/mapTargets.test.ts`), shared slots and a `snowtop` round-trip (`src/adapters/flare/contentEditors.test.ts:271-277`); no tests cover the gaps above.

Suggested fix: document the engine layer contract in Studio's map feature doc (with a link to the engine source lines it tracks), and add focused tests for collision enum coverage, layer-order preservation, and render-order parity before changing behavior.

## What is covered / not missing

- Studio has working painting, import and export for the three core layers (`background`, `object`, `collision`).
- Collision data is never offset through a tileset on export and raw gids round-trip; the gap is authoring/preview, not data preservation.
- `background` and `object` intentionally share tileset slots in Studio (`src/editor/sharedSlots.ts:2-15`, `docs/features/map-entities.md`), which is a Studio UI convenience, not an engine requirement; the shared-slot migration is tested and coherent.
- `ensureObjectAndCollision` originally auto-added both a missing `collision` layer (matching `Map.cpp:336-344`) and a missing `object` layer; only the `collision` auto-add matches the engine. The `object` auto-add and the extra `background*` reorder were both fixed.
- Values 7 and 8 are runtime-only (`MapCollision.h:95-96`), so excluding them from authoring is correct; only 5/6 are missing from the map-authorable enum.

## Recommended order of work

1. Fix the collision contract: centralize collision values, cover 5/6 in legend/palette/overlay/minimap, add tests.
2. Fix object-split render parity (pre-object flat, object Y-sort with entities, post-object over) and test it.
3. Remove or justify the serializer's `background*` reorder; preserve file order on round-trip.
4. Add arbitrary layer create/reorder/delete plus tileset restore on `loadFlareMapTxt`, or explicitly document the limitation.
5. Consolidate duplicated layer metadata and refresh Studio docs/tests.

## Remediation (applied)

- **Collision 1-6 contract:** `src/editor/collisionValues.ts` is the single source for labels, engine
  `MapCollision.h` keys, palette descriptions, overlay styling and minimap kind. `public/collision_tileset.png`
  is now 64×192 (six 64×32 rows); `TilesetPalette` shows a descriptor for the selected tile; `renderOverlays`
  gives 5/6 their own styling; `mapTargets` uses the shared legend.
- **Object-layer rendering:** `renderDraw` now draws each layer in authored order, inserts actors/events/hero
  at the object split, and only Y-sorts the object pass; minimap layer order is preserved; minimap collision
  uses the engine mapping (1/5 walls, 2/6 obstacles, 3/4 hidden). Map overlay order is no longer normalized.
- **Layer order and editing:** `serializers.cjs` only appends a missing `collision` layer; it preserves
  authored order (including `background*` after `object`) and never invents an `object` layer. `TileMapEditor`
  supports extra layers (`addCustomLayer`, `renameCustomLayer`, `moveLayer`, guarded `deleteLayer`), preserves
  imported layer order, replaces stale layers on raw map load, restores imported tilesets onto layer tabs and
  keeps the `[tilesets]` header. `MapLayersControl` exposes add/rename/delete/reorder/visibility in the palette
  panel.
- **Metadata and docs:** `src/editor/layerTypes.ts` centralizes core layer types, labels, cursor colors and
  priorities; `mapGrid`, `mapTargets`, `MapLayersControl` and `TileMapEditor` consume it. Engine layer order,
  object split, collision values and extra-layer behavior are documented in `docs/features/map-entities.md`.
- **Tests added/updated:** `collisionValues.test.ts`, `mapTargets.test.ts`, `renderDraw.test.ts`,
  `mapGrid.test.ts`, `layerEditing.test.ts`, and `contentEditors.test.ts` cover values 1-6, render order,
  order-preserving round-trip, no-auto-object, extra layer CRUD/reorder, stale-layer cleanup and raw map load.
  Full verification: `npx tsc --noEmit`, `npm test`, `npm run build`.
