# Studio parity audit — NPCs, enemies and events

**Date:** 2026-12-14  
**Audit type:** read-only source/docs review plus targeted unit tests, followed by fixes in separate commits on `main-dev2`.  
**Status:** All backlog items and the follow-up are complete — P1-1 through P3-2 implemented, P3-3 covered by the P2-2 parity test; the unused `src/components/EventEditDialog.tsx` was deleted and placement-only Level/Spawn number controls were removed from the enemy preset editor (`1d4db95`).  
**Scope:** Flare Studio against the flare-engine attribute contract for NPCs, enemies, map placements, dialogue and events.

## Baseline

| Repository | Revision | Notes |
|---|---|---|
| `Flare-Studio` | `a7576e8` | Working tree differed only by untracked `IDEA.md` before this report |
| `flare-engine` | `56c747a9` | `c6772106` is an ancestor of this revision |
| Engine key fixture | `tests/fixtures/engine-schema/c6772106.json` | Counts below come from this fixture and were cross-checked against engine `@ATTR` source lines |

Targeted verification: 16 Vitest files / 129 tests covering NPC file updates, enemy file read/write, engine schema, event scripts/components/instances and related UI tests passed. No GUI end-to-end pass was run.

Method: engine schema keys plus `@ATTR` source lines were compared with Studio's form allowlists, edit controls, serializers and tests. Engine docs are generated (`docs/gen/attribute-reference.md`, `docs/attribute-reference.html`); they contain the attribute reference rather than a separate authoring contract.

## Resolution (2026-12-14)

The audit findings below were fixed step by step on `main-dev2`. Each commit passed `npx tsc --noEmit`, the full Vitest suite and `npm run build`, and was pushed.

| Backlog | Commit | Result |
|---|---|---|
| P1-1 | `c27fa5a` | Clearing all vendor `status_stock` entries now writes an empty list, so `mergeNpcFile` removes the old lines. Covered by `src/utils/npcFileUpdate.test.ts` and `src/hooks/useVendorDialogs.test.ts`. |
| P1-2 | `1c04af0` | Enemy placements now edit level range, group-size range, spawn chance and category override. Imported ranges survive save/clone; new placements still default to `number=1`. Added `src/editor/enemyGroup.ts`, `src/components/enemies/EnemyInstanceGroupFields.tsx` and tests. |
| P2-1 | `dfe24a7` | Spawn level exposes all six engine modes, multiplier and a project primary-stat picker for stat modes. Added `src/editor/enemySpawnConditions.ts` tests and section tests. |
| P2-2 | `0954bee` | The dialogue palette adds all 17 missing effects (44 entries total) and fixes the `teleport`/`sound` flare-key labels. A parity test covers every engine event component key: addable effects, conditions and the two node-wide loot counts. |
| P2-3 | `a395056` | Enemy editor now has typed controls for the six advanced level-up and movement keys; omitted restore switches remain absent until toggled, and empty values remove the key. Added component and file-write tests. |
| P2-4 | `a2f990d` | Events route to the full `EventDialog`; the object dialog no longer opens the three-field editor and the legacy branch is removed. `src/components/EventEditDialog.tsx` was subsequently deleted in `1d4db95` after owner approval. |
| P3-1 | `095dc5d` | Fighter sidecar stores identity metadata only; stats live in the NPC `[stats]` section and `fighter_join_party` duplicate writes are gone. Quest-giver/talker folding is documented and tested. |
| P3-2 | `5a18f2f` | Feature docs refreshed (stale line count and helper path corrected, acceptance statuses updated) and `docs/features/enemy-editor.md` added. |
| P3-3 | covered by P2-2 | `src/editor/dialogActionChips.test.ts` fails if the dialogue catalog, conditions and node-wide loot counts drift from the engine event components. |
| Follow-up | `1d4db95` | Deleted unused `src/components/EventEditDialog.tsx`; removed placement-only Level and Spawn number controls from the enemy preset editor. Preset definition saves no longer copy placement level and preserve an existing definition `level` line. Covered by `src/components/EditEnemyWindow.placementFields.test.tsx` and `src/utils/enemyFileWrite.test.ts`. |

Final verification at `5a18f2f`: 228 Vitest files / 1210 tests passed; tsc and vite build passed. After the follow-up at `1d4db95`: 229 Vitest files / 1212 tests passed; tsc and vite build passed. No engine files were changed. This report remains untracked.

## Executive summary

No whole subsystem is missing. Studio has full NPC coverage in terms of engine keys, event editing is key-complete for real map events, and the enemy definition editor reaches all but six advanced stat controls.

What was genuinely missing or broken at audit time (all six resolved in the commits above):

1. **NPC `status_stock` cannot be cleared.** Removing every status-stock entry leaves the old `status_stock` lines in the NPC file.
2. **Map enemy group authoring is incomplete.** Studio cannot edit the engine's minimum/maximum group size, minimum/maximum level, or initial spawn chance. New placements are single enemies only.
3. **Spawn-level scaling exposes only 3 of the engine's 6 modes.**
4. **Dialogue action adding is incomplete.** 27 actions are offered; 17 other dialogue world-effect types (16 engine event actions plus `visual_effect`) can be represented in the data model but cannot be added through the palette.
5. **Six enemy stat keys have no typed control** (they survive only through the raw custom-property editor).
6. **A legacy event editor remains wired beside the full event dialog.** It edits only `activate`, `hotspot` and `tooltip`.

There were also deliberate Studio-only stores that duplicate engine-visible state, chiefly the fighter sidecar and the `questGiver` marker. Those are listed under redundancy risks rather than missing features. The scorecard and detailed findings below record the audit-time state; see Resolution for the final state.

## Coverage scorecard (at audit time)

| Area | Engine contract | Studio coverage | Verdict |
|---|---|---|---|
| NPC definition | 25 `npc` keys + `[stats]`, `[dialog]`, `[visual_effect]` | All 25 keys have a surface (identity/appearance, roles, vendor fields, stats/visual sections). `gfx` is handled as the deprecated alias of `animations`. | Covered, except the clear bug below |
| NPC map placement | 16 `map.npc` keys | Position, facing, wander radius, waypoints, requirements, preset filename. `location` derives from x/y; `type` is ignored. | Complete |
| NPC roles / fighter | NPC fields plus `[stats]`; fighter sidecar is Studio-only | Talker, quest-giver, vendor and fighter paths exist. `[stats]` written for fighters is loaded by engine `NPC.cpp:102-103`. | Covered; sidecar is redundant authoring state |
| Enemy definition | 57 `stats`-section keys plus category/name/include/level | Typed controls plus raw custom properties. Six advanced keys lack a typed control. | Nearly complete |
| Map enemy placement | 22 map `[enemy]` keys (the 24-key schema section merges 2 enemy-definition keys) | Position, single level, wander radius, waypoints, direction and 13 spawn conditions. Missing group size/level ranges, chance, source/stat spawn modes; per-placement category override is absent. | Material gaps |
| Event definition / script | 65 schema keys; 63 real map-event keys after `map` and ignored `type` | 57 component catalog entries + 22 instance keys cover all 63 real keys. `type` is ignored by the engine; `map` belongs to the random-map-list loader. | Key-complete |
| Dialogue actions | Engine event components are also usable as `[dialog]` actions | 36-type world-effect model supports the unlisted actions on import/render; add palette offers 27 actions. | Missing 17 add actions (16 event actions plus `visual_effect`) |
| Documentation | Generated engine attribute docs | Studio feature docs exist; some acceptance boxes are unchecked and one stale line count remains. No dedicated enemy-editor guide. | Needs refresh |

## Detailed findings (at audit time)

### P1 — NPC `status_stock` cannot be cleared

Evidence:

- `Flare-Studio/src/hooks/useVendorDialogs.ts:142-147` deletes `status_stock_entries` when the last entry is removed.
- `Flare-Studio/src/utils/npcFileUpdate.ts:106-108` only writes `status_stock` when the resulting list is non-empty.
- `Flare-Studio/src/adapters/flare/serializers.cjs` `mergeNpcFile` removes/rewrites only keys present in `update.fields`; an omitted key keeps the previous value.

Impact: an NPC that previously had status-gated stock keeps those stock lines in its `.txt` file after the user clears the list. The editor appears empty, but the engine still reads the stale unlocks.

Missing test: `Flare-Studio/src/utils/npcFileUpdate.test.ts` tests clearing `vendor` and `constant_stock` (around lines 17-22) but has no equivalent `status_stock` clear case.

Suggested fix: represent an explicit empty/clear intent (for example, write `status_stock` as an empty/removal marker that `mergeNpcFile` handles, or add a removal field to `NpcFileUpdate`) and add a round-trip test that removes all entries and asserts `status_stock` is absent from the output.

### P1 — Map enemy group fields cannot be authored

Engine support in `flare-engine/src/Map.cpp:601-741`:

- `number` is `int, int : Min, Max` (single number allowed), lines ~620-623.
- `level` is `int, int : Min, Max` (single number allowed), lines ~608-611.
- `chance` is a percentage float, lines ~625-626.
- `category` is a group key; `rarity` and `categories` belong to enemy definitions (`EnemyGroupManager.cpp`), not map placements; `spawn_level` supports six modes.
- `type` is explicitly ignored.

Studio gap:

- Enemy instance inspector `Flare-Studio/src/components/ObjectManagementDialog.tsx:262-309` offers X/Y, a **single** `map_level` value, wander radius, waypoints, direction and spawn conditions. There is no group-size range, level range, initial chance, or per-placement category override.
- `Flare-Studio/src/editor/actorInstanceDefaults.ts` defaults new enemy placements to `number=1` / one cell.
- `Flare-Studio/docs/features/map-entities.md:31` explicitly acknowledges: "group fields are not exposed yet, and existing group maps keep their saved values."

Data safety: imported maps do not lose these fields. `Flare-Studio/src/adapters/flare/attributeKeys.cjs:58` derives `MAP_ENEMY_KEYS` from the engine schema, and `Flare-Studio/src/adapters/flare/serializers.cjs:195-212` writes all saved keys except ignored `type`, preserving unknown keys. The limitation is authoring/editing, not round-trip loss.

Suggested fix: add group controls to the enemy instance inspector, accepting a single value or `min,max` pair for number/level, a 0-100 chance input, optional category override, and keep raw values when not edited. Add tests for new placement defaults and round-trip of all group keys.

### P2 — Spawn-level scaling exposes only three of six modes

Engine `enemygroup.spawn_level` (documented in `flare-engine/src/Map.cpp:739-741`) accepts:

`default`, `fixed`, `source_level`, `source_stat`, `hero_level`, `hero_stat`

with multiplier and, for stat modes, a primary-stat id.

Studio `Flare-Studio/src/components/enemies/EnemySpawnConditionsSection.tsx:70-95` exposes only `default`, `fixed` and `hero_level`, with one amount field. Source and stat modes, plus the stat-id parameter, cannot be chosen through the UI.

Suggested fix: extend the mode select and render the mode-appropriate multiplier/stat input(s). Because map instances have no level/stats of their own, preserve the engine comment's source-mode behavior (hero level/stats) in the hint text.

### P2 — Dialogue add palette omits 17 world-effect types

`Flare-Studio/src/editor/dialogActionChips.ts` defines 27 addable actions. `Flare-Studio/src/components/dialogue/MomentChatView.tsx:73-81` builds the Effect picker only from that catalog (the hidden-bar picker is at lines 363 and 525); there is no raw/custom add action.

The engine event component catalog contains 57 components. The dialogue world-effect model has 36 internal action types and the serializer maps them to engine keys, so an imported instance of an unlisted action can display and be value-edited. It simply cannot be added from the picker.

Dialogue world-effect types absent from the add palette (17): `chance_exec`, `intermap_id`, `mapmod`, `mapmod_toggle`, `parallax_layers`, `power_damage`, `power_level`, `power_path`, `power_stats`, `procgen_door_level`, `procgen_filename`, `procgen_link`, `repeat`, `show_on_minimap`, `spawn_level`, `tooltip`, `visual_effect`. The two loot counts (`loot_count`, `reward_loot_count`) are not world effects; they are node-wide dialog keys already exposed by the topic settings in `Flare-Studio/src/components/dialogue/ChatTopicSettings.tsx:151-165`.

Conditions are handled by the separate 12-type requirement picker, instance keys (`activate`, `cooldown`, `delay`, etc.) are not dialogue actions, and the two loot counts are node-wide topic settings, so they are not counted here.

Suggested fix: source the picker from the engine component catalog filtered to dialogue-supported actions, or extend the dialogue catalog and add card metadata for these 17. Add a parity test asserting the addable action set plus condition keys and node-wide loot counts covers every engine event component key.

### P2 — Six enemy stat keys have no dedicated control

The engine `stats` section has 57 keys. Studio's enemy editor exposes type-aware controls for most of them; these six are only reachable through the raw custom-property editor:

`levelup_restore_hp`, `levelup_restore_mp`, `max_points_per_stat`, `power_points_per_level`, `stat_points_per_level`, `sfx_step`.

They are not lost because `customPropsRaw` is initialized from every property not in `ENEMY_FORM_KEYS` and is written back on save (`Flare-Studio/src/components/EditEnemyWindow.tsx:381-383, 530-540, 665-676`). The hero stats editor already has controls for the same keys (`Flare-Studio/src/components/StatsEditorView.tsx:481-500, 593-594`), which makes the asymmetry easy to close.

Suggested fix: add an "Advanced stats" group with restore-HP/MP toggles, point-per-level/max-point inputs and an `sfx_step` datalist field; keep raw custom properties as the fallback.

### P2 — Legacy event editor still exists beside the full event editor

- Full editor: `Flare-Studio/src/components/EventDialog.tsx` (612 lines) is used from the canvas selection path and app-level script path.
- Legacy editor: `Flare-Studio/src/components/EventEditDialog.tsx` was a 40-line component with only Activate, Hotspot and Tooltip, imported and rendered by `Flare-Studio/src/components/ObjectManagementDialog.tsx:383` whenever that dialog received an event object. **Resolved:** the branch was removed in `a2f990d` and the file deleted in `1d4db95`.

The modern event path handles map event selection and double-click editing, so the legacy branch may be unreachable in the normal flow, but it is still live code and can expose a misleading three-field editor if any generic object-dialog path opens an event. This is duplicate editor state, not missing engine coverage.

Suggested fix: verify reachability in the object-dialog flow, then either delete the legacy component/branch and route events to `EventDialog`, or add a guard that prevents `ObjectManagementDialog` from opening events. Add a regression test for the chosen path.

## Redundancy and drift risks

These are not necessarily bugs, but they duplicate state or concepts the engine also holds:

1. **Fighter sidecar vs NPC `[stats]`.** `Flare-Studio/docs/features/npc-editor.md:57-65` documents `npcs/fighter-presets/<id>.json` as the source for fighter stats while saving copies into the NPC's `[stats]` section. The engine reads only the NPC file. This is intentional (stable fighter identity/rename safety), but it creates two copies of the stats. Keep one documented source of truth and ensure every save path resyncs both; a round-trip test for stat edits plus fighter id/preset id is warranted. **Resolved in P3-1 (`095dc5d`):** the sidecar is now identity metadata only and stats live solely in the NPC `[stats]` section; `src/components/NpcFighterSettings.test.tsx` and the NPC round-trip test cover it.
2. **`questGiver` vs engine `talker`.** `questGiver` is not an engine NPC key. `Flare-Studio/src/utils/npcFileUpdate.ts:93-95` folds `talker`, `vendor` and `questGiver` into `talker=true`. The distinction is useful inside Studio but has no engine representation; document that a quest giver is exported as a talker, and avoid treating `questGiver` as a Flare file key in future serializers. **Resolved in P3-1:** docs and the round-trip test record that a quest giver exports as `talker=true` and that no `questGiver` key is written.
3. **Two event-component models.** Dialogue has its own 36-type world-effect union and a 27-entry add catalog, while the event script editor uses the 57-entry engine component catalog. The 17-action gap above is a symptom. A shared engine-key source or a parity test would prevent the two lists drifting. **Resolved in P2-2 (`0954bee`):** the parity test in `src/editor/dialogActionChips.test.ts` now guards the catalogue, conditions and node-wide loot counts against the engine event components.
4. **Map-only fields shown in the shared enemy preset editor.** `EditEnemyWindow` edits `level` and `number` as single values while the instance inspector edits a subset of the same concepts, and the engine supports ranges for the map group. This is related to the map enemy gap and makes it unclear whether these fields are preset data or placement data. Separate definition fields from placement fields in the UI. **Resolved in `1c04af0` and `1d4db95`:** the instance inspector has full range/chance/category controls, the shared preset editor no longer shows `Level` or `Spawn number`, and preset saves no longer copy placement level into the definition file.
5. **Docs acceptance state.** Several feature-doc checkboxes are intentionally/manually unchecked (`npc-editor.md`, `event-editor.md`, `map-entities.md`). They are not all evidence of missing implementation, but they are not a reliable audit signal. `event-editor.md:111` still describes `EventDialog.tsx` as ~970 lines although it is 612; **Resolved in P3-2 (`5a18f2f`):** the stale line count is fixed, relevant acceptance boxes are checked with test evidence, and a dedicated enemy-editor guide exists. Remaining unchecked boxes are manual/visual checks or belong to other editors.

## What is complete (no action required)

- **Engine NPC keys:** the 25 `npc` keys are all represented by identity/appearance, role, vendor or section editors. The deprecated `gfx` key is covered through the animations path.
- **Map NPC placement:** the 16 `map.npc` keys are covered; `type` is ignored and `location`/filename are derived from position and preset reference.
- **Vendor coverage:** constant/status/random stock and craft variants, requirements, ratios, gamble flags and tabs are all present. The only defect is clearing `status_stock`.
- **Fighter stats validity:** the engine loads NPC `[stats]` via `StatBlock::load()` in `flare-engine/src/NPC.cpp:102-105`; Studio's fighter export is therefore engine-relevant, not a dead feature.
- **Enemy definition round-trip:** all definition keys have a typed field or raw custom-property path; omitted/unknown keys are preserved by the write layer.
- **Event key completeness:** 57 component keys plus 22 instance keys cover all 63 real event keys. The two fixture extras are `type` (ignored by `EventManager.cpp:112-114`) and `map` (the random-map-list loader at `EventManager.cpp:1416-1417`, not a placed-event component). Events have no missing engine key.
- **Map serialization:** existing map enemy values such as ranges/chance and any unknown keys are preserved by the map serializer even where the UI cannot edit them.

## Prioritized backlog

| ID | Priority | Item | Acceptance / test |
|---|---|---|---|
| P1-1 | P1 | Fix NPC `status_stock` clearing | Clearing all entries removes `status_stock` from saved NPC file; add `npcFileUpdate` round-trip test |
| P1-2 | P1 | Add map enemy group fields to instance inspector | Number and level accept single or `min,max`; chance 0-100; category override; serializer round-trip test; new placement default remains `number=1` |
| P2-1 | P2 | Add the other three spawn-level modes and stat id input | UI can produce all six documented modes; test values such as `source_stat,2,hp` |
| P2-2 | P2 | Close the 17-effect dialogue catalogue gap | Picker can add all 17 effects; parity test against engine event action keys, conditions and node-wide loot counts |
| P2-3 | P2 | Add typed enemy controls for six advanced stats | Enemy editor can set all six; raw fallback still preserves unknown keys |
| P2-4 | P2 | Resolve legacy event editor branch | Events cannot open the three-field editor; either route to `EventDialog` or remove branch; regression test |
| P3-1 | P3 | Document/simplify fighter and quest-giver duplicated state | Docs state engine-visible source of truth; tests cover stat edit and role round-trip |
| P3-2 | P3 | Refresh Studio feature docs | Line count corrected; acceptance statuses updated; add an enemy editor guide if desired |
| P3-3 | P3 | Share or parity-test dialogue/event component catalogs | A test fails if the action sets drift again |

## Verification notes

- Commands were run from `/home/ism/Projects/Flare/Flare-Studio`.
- Audit targeted tests: `npx vitest run` over 16 relevant files — **16 files, 129 tests passed**. Follow-up gates at `5a18f2f`: **228 files, 1210 tests passed**; tsc and vite build passed.
- Engine key and source references were read from `/home/ism/Projects/Flare/flare-engine` at `56c747a9`; the audited fixture targets `c6772106`.
- At audit time no application source files were edited. Follow-up fixes are separate commits listed under Resolution; this report remains untracked.
