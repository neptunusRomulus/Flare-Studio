# Enemy editor — preset definitions and map placements

Feature detail for the enemy preset editor and the enemy placement inspector. Rules and invariants live in
`AGENTS.md`; verify against `src/` before trusting a line here.

## Acceptance criteria

- [x] An enemy preset save writes `enemies/<name>.txt` and never leaks map-placement keys
  (`level`, `number`, `location`, `chance`, `direction`, `waypoints`, `wander_radius`, `map_level` or spawn
  conditions) into the definition file. Studio-only flags and preview paths are dropped too. Saving a preset
  keeps an existing definition `level` line instead of copying the placement level into it. Enforced by
  `src/utils/enemyFileWrite.test.ts`.
- [x] The preset editor does not show or save placement-only Level and Spawn number controls; those fields
  belong to each instance. Enforced by `src/components/EditEnemyWindow.placementFields.test.tsx`.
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

- The rail row opens the shared enemy preset (`src/components/EditEnemyWindow.tsx`); a placed enemy opens the
  instance inspector (`ObjectManagementDialog` instance mode). Saving the inspector writes only map data.
- The engine definition's `[stats]` keys are loaded into the editor by `src/utils/enemyFileHydrate.ts`; the 32
  `stat=` ids are the form's stat matrix, while the rest of the engine's level-up, movement, animation, sound,
  resistance and combat keys use dedicated sections or the extra-property cards.
- `categories` and `rarity` are **enemy definition** metadata read from `enemies/*.txt`. A map enemy group has
  only one `category` override; it has no map-level rarity field.
- Level and spawn number belong to the placement: the preset editor no longer shows or saves them, and saving a
  preset never turns the placement's level into the definition's `level`.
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
