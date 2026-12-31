# Shell UI — rail, palette card, zen mode

Feature detail split out of `AGENTS.md` (2026-11-22). Rules and invariants live in `AGENTS.md`; this file is
implementation detail. Verify against `src/` before trusting a line here — the code wins.

## Acceptance criteria

- [ ] Every rail group is reachable by mouse and by Tab / Shift+Tab, and a group hidden with Ctrl+Click opens
  again after unhiding.
- [ ] Clicking a rail target, a palette row or a pane never moves or resizes the palette card.
- [ ] Zen mode starts the canvas at y=0 with no title bar, and the Flare mark stays out of the canvas.
- [ ] Starting a project from the template imports the installed Flare's fantasycore tilesets into the ground,
  object, NPC and enemy painting groups, copies the PNGs into the project's `images/tilesets/`, and a file chosen
  in a native picker (tileset upload, actor portrait) still loads. A `mods/fantasycore` that is a symlink
  outside the install reads too. The same run copies the starter actor art (every NPC look, the curated enemy
  looks, all portraits) and a small sound kit into the project, so a new project shows real pawns without
  depending on the installed mod.
- [ ] Template tilesets import into the blank pre-map editor without writing a map file: saving before the first map
  is a no-op, so the project never gets an empty `untitled_map.json` or `maps/untitled_map.txt` — including after
  Play Current Map or closing the app.
- [ ] On a large map, pan/zoom redraws only the visible cell range, the tile grid strokes as one path, and the
  minimap reuses its offscreen cache until map content or minimap settings change. At far zoom-out the grid, the
  flat ground layers and the object layer's static content blit cached bitmaps (sharp again after the interaction
  settles), and the collision overlay drops out below a per-tile pixel threshold. Plain pointer movement does not
  re-render React state unless the Ctrl tooltip or minimap hover cell actually changes.

## Right rail and palette card

- No left sidebar. Right edge: a thin always-visible icon rail (`src/components/PaletteRail.tsx`,
  `SIDEBAR_RAIL_WIDTH`); clicking an icon opens the list as a floating card over the canvas
  (`src/components/PaletteCard.tsx`, draggable width in `localStorage`); clicking the active icon again
  (or Escape) closes the card and frees the canvas.
- Rail order = Map (one icon), Entities (NPC/Enemy/Event), Content (Items/Books/Statuses/Quests),
  then UI Settings + World Settings, then Titles + Stats + Power Tree. Localization is a button inside UI
  Settings, not a rail icon. See `src/components/targetGroups.ts` (`railGroups`).
- Map is a single merged icon: Ground, Object and Collision are still separate engine layers, but clicking the
  Map icon always opens the Ground view even when Object/Collision was the active layer. While Ground is active,
  clicking Map again closes the card. Internal ids stay `background`, `object`, `collision`, `gameSettings`,
  `worldSettings`, `strings`, `titles`, `stats` and `powerTree`.
- Tab cycles sub-targets inside a group (Ground → Object → Collision, etc.); Shift+Tab cycles main layers
  Map → Entities → Content → Settings → Character (`src/hooks/useSidebarTabHotkeys.ts`).
- Rail visibility (Map/Entities icons only): Ctrl+Click toggles hide/unhide (the icon dims when hidden); mouse
  wheel over that icon changes opacity. On the merged Map icon these gestures apply to the active map layer,
  falling back to Ground when another group is active. These gestures, plus the group's Tab/Shift+Tab help, are
  listed on the bottom ? tip. There are no separate visibility buttons at the bottom of the rail.
- GID readout only in Debug Mode. Minimap bottom-right. Minimap colors: ground brown, objects blue,
  enemies red, NPCs yellow, hero orange. Enemy/NPC/hero markers draw live above the cached minimap content,
  one inset marker per single map cell regardless of the object's footprint.

## Zen mode, brand and window chrome

- Zen mode: no title bar. The canvas starts at y=0; the Flare Studio mark (`src/components/brand/BrandMark.tsx`)
  is itself the clickable rounded-square menu button (no circular chrome), at the far left inside the map-tab
  strip (`src/components/CanvasMapTabs.tsx`) or top-left of the canvas when no strip
  shows = app menu (incl. Engine Settings; `src/components/AppControls.tsx`, `MainMenuDialog.tsx`). Save feedback
  (Saving… / Save failed) lives in that button's tooltip. Unsaved work makes the mark's flame breathe (a red
  outlined flame on save failure) instead of showing a red dot; the menu's Save item still shows a red dot, and
  there is no green saved dot. The single green Play button (no dropdown arrow) sits inside
  the map-tab strip immediately right of the + create-map button when the strip shows, and immediately right of
  the logo in the top-left fallback; it plays the current map by default, or opens the Flare main menu (New Game)
  when Engine Settings → Flare → Play Button is switched. The zoom group stays at the top-right.
- Window buttons (minimize/maximize/close) live in a compact floating pill at the top-left, always visible
  (`src/components/WindowControlBar.tsx`). Only the pill accepts pointer events and drags the window; the rest of
  that slim top strip lets clicks through so it never blocks the logo, map-tab strip, Play or zoom controls
  underneath. The bar overlays the top edge only and never pushes floating canvas chrome down.
  Same IPC (`minimize` / `maximize` / `close`).
- Brand: sources in `assets/brand/` (regenerate with `scripts/brand/`), app icons in `build/icons/`, runtime
  copies in `public/brand/`. Chakra Petch is for the logo only.

## Map canvas redraw and minimap cache

- Continuous pointer/wheel pan, zoom, hover and paint redraws coalesce through `RenderFrameScheduler`
  (`src/editor/tileMap/frameScheduler.ts`) into one `requestAnimationFrame`; direct `redraw()` and discrete edit
  paths stay synchronous. `TileMapEditor.dispose()` cancels a pending frame.
- `TileMapEditor.getVisibleMapBounds` (`src/editor/tileMap/viewportBounds.ts`) converts the canvas viewport into an
  inclusive isometric cell rectangle. Tile/object loops use a generous margin for tall 192×96 tiles and sprites;
  grid, collision, debug and selection loops use a small margin. The grid is a single stroked path.
- `drawMiniMap` caches only the minimap content (layer ids/types/names/visibility/data, placed sprites, object
  instances, map and minimap size/zoom/pan/mode, dark mode) in a minimap-sized offscreen canvas; hover cell and
  event/hotspot previews draw live on the main canvas. Main-map pan/zoom does not change the content key, so it
  blits the cache; edits and minimap settings invalidate it. While the pointer is down, content refreshes at most
  every 200 ms; mouse-up schedules a final exact redraw. The content signature uses
  `TileMapEditor.getContentVersion()` (O(1)) instead of hashing every cell on each pan frame; bump it in any map,
  layer, tab, selection-key or object mutation so the cache invalidates. When adding a new minimap content input,
  include it in `minimapContentCacheKey` / `minimapContentSignature` in `src/editor/tileMap/renderDraw.ts`.

- `drawTiles` pre-renders three offscreen canvases keyed by `TileMapEditor.getContentVersion()`: the flat ground
  layers below the object layer (with the grid baked in), the object layer's static content (object tiles, placed
  sprites and object instances, depth-sorted at build time), and the flat ground layers above it. When the map is
  zoomed far out it blits those bitmaps with the pan offset — a few `drawImage` calls instead of a draw per cell —
  while actors, events, the hero, hover/selection/previews and event badges stay on the live pass so editing stays
  interactive. Those live markers composite above object tiles at every zoom level so zooming in never hides an actor
  behind an object. While zooming it scales the previous bitmaps (soft) and re-renders once the interaction is idle
  (~120 ms via `TileMapEditor.markInteractionActive`). The cache is used whenever the current zoom is within
  `GROUND_CACHE_BLUR_LIMIT` (4) times the zoom at which the whole map fits under `GROUND_CACHE_MAX_DIMENSION`
  (4096 px); when the map does not fit crisp, the cache is rendered at that capped zoom (`computeCoarseCacheZoom`)
  and scaled up on blit, so pan/zoom stays a few `drawImage` calls across the whole laggy zoom range instead of
  per-cell. The grid is baked into the cache only when it is crisp; on a downscaled cache it is stroked crisp on
  top after the interaction settles (`TileMapEditor.shouldDrawLiveGrid`), and below a few pixels per tile the grid
  and collision overlay are skipped (`GRID_LOD_MIN_TILE_PX`, `COLLISION_OVERLAY_LOD_MIN_TILE_PX`).
- The collision overlay cache (`src/editor/tileMap/renderOverlays.ts`) is a viewport-anchored bitmap: it bakes the
  visible diamonds plus a 50% margin at the exact host zoom (capped at 12 MP by shrinking the margin) and every pan
  frame blits it 1:1 with `drawImage` instead of building O(area) paths. When a drag leaves the baked rectangle the
  bitmap is shifted by an integer pixel offset and only the newly exposed cells are stroked; content edits re-bake
  immediately. The diamond geometry itself is cached per 64-cell chunk as world-space `Path2D` batches (built
  lazily, invalidated by the content version) and filled under the pan/zoom transform, so a re-bake no longer
  rebuilds an `O(cells)` path. While a zoom gesture is in progress its re-bake is deferred and the previous bake is blitted scaled,
  then it re-bakes once when the interaction settles (`window.__FLARE_COLLISION_DEFER__ = false` restores the old
  re-bake-per-frame behavior for A/B testing).

## Where it lives

| Concern | File |
|---|---|
| Shell layout, dialog wiring, help targets | `src/components/AppMain.tsx` (being split, one seam per commit) |
| Background selection and template tileset import before the first map | `src/hooks/usePreMapSetup.ts` |
| Template tileset groups and project copies | `src/editor/importTileset.ts` (`TEMPLATE_LAYER_TYPES`) |
| Starter actor art and sounds copied by the template | `src/flare/templateAssets.ts` (`TEMPLATE_ENEMY_LOOKS`, `TEMPLATE_SOUNDS`) |
| Reads granted to a listing's own directory (symlinked mods) | `electron/main.cjs` (`rememberEngineDir`), `src/editor/readPaths.cjs` |
| Save before the first map is a no-op (no phantom `untitled_map`), and a 0×0 crash draft is never exported | `src/editor/TileMapEditor.ts` (`hasMap`), `src/hooks/useManualSave.ts`, `src/flare/manualSaveExport.ts` (`hasMapGrid`), `src/hooks/useProjectBackup.ts` |
| Read permission outside the project (Flare install, required mods, picked files) | `electron/main.cjs` (`rememberEngineDir`, `rememberModRoot`), `electron/playIpc.cjs` (`project-asset-roots`), `src/editor/readPaths.cjs` |
| Interaction frame coalescing, viewport culling, minimap cache | `src/editor/tileMap/frameScheduler.ts`, `src/editor/tileMap/viewportBounds.ts`, `src/editor/tileMap/gridRender.ts`, `src/editor/tileMap/renderDraw.ts`, `src/editor/tileMap/renderOverlays.ts` |
| Help "Go there": which target can open, which layer it switches to | `src/hooks/useHelpNavigation.ts`, `src/help/helpNavigation.ts` |
| Rail, palette card | `src/components/PaletteDock.tsx`, `src/components/palette/` |
