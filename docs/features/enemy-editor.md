# Enemy editor — preset definitions and map placements

Feature detail for the enemy preset editor and the enemy placement inspector. Rules and invariants live in
`AGENTS.md`; verify against `src/` before trusting a line here.

## Acceptance criteria

- [x] An enemy preset save writes `enemies/<name>.txt` and never leaks map-placement keys
  (`number`, `location`, `chance`, `direction`, `waypoints`, `wander_radius`, `map_level` or spawn
  conditions) into the definition file. Studio-only flags and preview paths are dropped too. The definition
  `level` is editable as **Enemy level** and written when set; when an older caller supplies no level the
  writer preserves an existing file `level` line, and a new or legacy file with no `level` gets `level=1`
  (the engine skips enemies whose definition level cannot match a map spawn level). The placement level is
  never copied into the definition. Enforced by `src/utils/enemyFileWrite.test.ts`.
- [x] The preset editor does not show or save placement-only Level and Spawn number controls; those fields
  belong to each instance. **Enemy level** is the definition-level field and is required, not the placement
  level. Enforced by `src/components/EditEnemyWindow.placementFields.test.tsx`.
- [x] Enemy placement is gated by every definition field needed to spawn and display correctly: appearance
  (`animations`/legacy `gfx`, or an `INCLUDE`), positive health (`stat=hp`, or an `INCLUDE`), at least one
  category, an attack power (`power=` lines or Studio's JSON `powers`, or an `INCLUDE`), a rarity the engine
  accepts (`common`/`uncommon`/`rare`), and a positive definition level. Save, the play-warning preflight, and
  sidebar drag-to-place list the missing fields; incomplete preset rows are not draggable. Required labels and
  controls use an orange accent glow so the required fields stand out. All required fields live together in
  the **Essentials** card, which shows the enemy appearance preview, category chips, and a sticky readiness
  strip naming what is still missing. `src/editor/enemyReadiness.ts`,
  `src/components/enemies/EnemyEssentialsSection.tsx`.
- [x] A map enemy instance edits its own `level` and group size (`number`) as a single value or `min,max`, its
  initial spawn `chance` (0-100) and an optional `category` override. Saving another placement or the shared
  preset never rewrites the placement's range; raw ranges survive import and export. Enforced by
  `src/editor/enemyMapLevel.test.ts`, `src/editor/mapInstanceClone.test.ts`,
  `src/editor/enemyGroup.test.ts` and `src/components/ObjectManagementDialog.instance.test.tsx`.
- [x] Spawn level supports all six engine modes: the enemy's own level, fixed, source level/stat scaling and
  hero level/stat scaling, with a multiplier and a project primary-stat picker for stat modes. Enforced by
  `src/components/enemies/EnemySpawnConditionsSection.test.tsx` and `src/editor/enemySpawnConditions.test.ts`.
- [x] Advanced enemy stats include every engine level-up and movement key: `stat_points_per_level`,
  `power_points_per_level`, `max_points_per_stat`, `levelup_restore_hp`, `levelup_restore_mp` and `sfx_step`.
  Omitted restore switches mean true; emptying a field removes its key. Enforced by
  `src/components/EditEnemyWindow.advancedStats.test.tsx` and `src/utils/enemyFileWrite.test.ts`.

## Preset and placement

- Imported Flare map enemy placements keep their placeholder name (`enemy_57`) but carry a category; the rail label shows the category's title-case name (e.g. `antlion` → Antlion, `antlion_hatchling` → Antlion Hatchling) instead of "New Enemy #57".
- Category spawns (an imported `[enemy]` placement with only `category`/`level`, no `enemyFilename`) are checked against the project's real enemy definitions matching that category and level; bare generated `enemies/enemy_N.txt` stubs are ignored and saves never invent new ones (`resolveEnemyDefinitionText`, `loadEnemyDefinitionFiles` in `src/utils/enemyFileHydrate.ts`, guard in `src/utils/enemyFileWrite.ts`).
- Enemy instance rows under a preset: the eye toggles that live-map enemy's visibility on the grid (view-only, not saved); the map pin centers the camera on the instance and zooms in to 1.5× when the view is farther out (never zooms out), opening its map when needed without reloading a previously visited map, and keeping the sidebar's active layer; clicking the instance name opens the edit window.
- The rail row opens the shared enemy preset (`src/components/EditEnemyWindow.tsx`); a placed enemy opens the
  instance inspector (`ObjectManagementDialog` instance mode). Saving the inspector writes only map data.
- The engine definition's `[stats]` keys are loaded into the editor by `src/utils/enemyFileHydrate.ts`; the 32
  `stat=` ids are the form's stat matrix, while the rest of the engine's level-up, movement, animation, sound,
  resistance and combat keys use dedicated sections or the extra-property cards.
- `categories` and `rarity` are **enemy definition** metadata read from `enemies/*.txt`. A map enemy group has
  only one `category` override; it has no map-level rarity field.
- Level and spawn number belong to the placement, while the definition has its own required **Enemy level**
  (positive integer). The preset editor shows and saves the definition level, not the placement controls, and
  saving a preset never turns the placement's level into the definition's `level`.
- Required-field readiness is shared by the preset save, the play preflight and the rail drag gate
  (`src/editor/enemyReadiness.ts`). `INCLUDE` counts as satisfying inherited appearance, health and attacks so
  base-driven enemy files are not falsely blocked. A rarity outside `common`/`uncommon`/`rare` is rejected; the
  former Studio-only `unique` option is gone. New enemies start from the first category only: placements and
  map export carry a single category, while every category stays in the enemy definition's `categories` line.
  Editing categories updates the placement category from the first chip instead of keeping a stale legacy
  category, and the form reads both `power=` lines and Studio's JSON `powers` list without dropping either.
- Saving the preset writes the definition through `src/utils/enemyFileWrite.ts`; saving the instance writes the
  map through `src/editor/TileMapEditor.ts` and cloning through `src/editor/mapInstanceClone.ts`.
- Placement ranges stay strings. `level` and `number` may be `min,max`; only single values are numbers.

## Where it lives

| Concern | File |
|---|---|
| Preset editor | `src/components/EditEnemyWindow.tsx` |
| Map instance group/size/chance/category fields | `src/components/enemies/EnemyInstanceGroupFields.tsx` |
| Range and chance parsing/formatting | `src/editor/enemyGroup.ts` |
| Map spawn-condition fields and six spawn-level modes | `src/components/enemies/EnemySpawnConditionsSection.tsx`, `src/editor/enemySpawnConditions.ts` |
| Definition hydration/write and map-only key filtering | `src/utils/enemyFileHydrate.ts`, `src/utils/enemyFileWrite.ts` |
| Instance inspector | `src/components/ObjectManagementDialog.tsx` |
| Map record and clone round-trip | `src/editor/TileMapEditor.ts`, `src/editor/mapInstanceClone.ts` |
| Required enemy fields and messages | `src/editor/enemyReadiness.ts` |

## Known traps

- Do not parse placement `level`/`number` with `Number()` for display or save: `2,4` becomes `NaN` or is
  truncated to a single value. The raw string is the source of truth.
- Spawn conditions on a placement are map keys; they must never be copied into the enemy file.
- `levelup_restore_hp` and `levelup_restore_mp` default to true when absent. Leaving them untouched keeps them
  absent; writing an explicit false is how the user turns them off.
- An instance `category` overrides the preset's display category for that placement only. The preset's own
  `categories` list is definition metadata.
- Enemy placement `chance` is clamped to 0-100, matching the engine: blank stays blank, out-of-range input is
  bounded rather than dropped.
