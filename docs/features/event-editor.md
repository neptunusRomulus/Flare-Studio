# Event editor — a placed event instance and its script file

Hints, not contracts: verify against `src/` before trusting a line.
Opened by clicking a placed event on the map (`src/components/EventDialog.tsx`, helper modules in
`src/editor/eventScripts.ts` and `src/editor/eventExtraProperties.ts`). The same window is used in two modes:
the **instance inspector** from the map, and the **action-script preset** editor from the Events rail or the
instance's **Edit preset** button.

## What the user can do

- Inspect and change a placed event: position, hotspot, `activate`, `requires_*`, cooldown/delay, tooltip.
- Edit the reusable `scripts/<id>.txt` the instance points at, as a queue of `[event]` steps (set_status,
  reward_*, loot, spawn, msg, cutscene, book, script, …). Changes there affect every placement of that script;
  **Make unique** copies the script and repoints only the open placement.
- Left-clicking a placed event opens **Edit instance**, **Clone on this map**, **Clone to ▸ <map>**, and
  **Delete**. Cloning keeps the same script/action preset and instance keys; Clone to writes the target map in
  the background.
- Each sidebar event row expands to every placement of that script across the project (live map plus saved map
  files); clicking a placement opens its dialog, switching to that map first when needed, and the dialog header
  shows a map tag (`mapTag`). Instances come from `src/hooks/usePresetInstances.ts`.
- **Edit instance** on a placed event opens this full **EventDialog**, never the retired three-field
  Activate/Hotspot/Tooltip editor. `ObjectManagementDialog` ignores event objects, so NPC/enemy placement
  inspection and event editing stay on separate paths. Enforced by
  `src/components/ObjectManagementDialog.instance.test.tsx` and
  `src/hooks/useObjectEditing.instanceSave.test.tsx`.
- Add any event component to a step from a searchable card grid: every flare-engine component is a labeled
  card with an inline value (booleans are switches), not a raw-key datalist.
- Pick values from the project instead of typing paths: a map link lists every map in the project and keeps
  its X/Y and optional spawn ID in separate fields, random-map links list `maps/random/lists`, and
  event/book/cutscene/procgen cards search their project files while still allowing free text.
- Add engine keys the form has no field for, through the searchable extra-property palette.
- Pick a `script=` target from the same suggestion list books and NPC dialogue use. Event targets are shown
  as events everywhere in the UI, not as engine paths or scripts: the step card is labeled **Calls event** and has a visible event picker that
  lists every event in the project by name (search still matches the path). A pencil button switches to
  manual path entry. In the instance window the same picker sits in the **Calls Event** card with **Edit event**,
  **Make unique** and **Delete event** actions; there is no separate "Actions" field.
- Create a beginner **Random dungeon** from an event: Studio writes the host map, its hidden openings map and
  the rules file, links the event to the host, and lets the user draw entrance, normal and exit rooms.

## Acceptance criteria

Written before the split below, one line per provable outcome; each is true today and must stay true.

- [x] Instance edits and action-script edits stay separate: saving the map-click inspector never modifies the
  existing `scripts/*.txt` it points at, and **Make unique** copies the script to a free `scripts/*_unique*.txt`
  path and repoints only the edited placement. Enforced by `src/editor/eventScriptUnique.test.ts`.
- [x] A saved script keeps every step the form does not model — unknown `[event]` component keys, repeated
  values, comments, blank lines and step order survive the round trip.
  Enforced by `src/editor/eventScripts.test.ts` ("preserves comments when unchanged") and
  `src/editor/eventFormProperties.test.ts` ("keeps keys the form does not own").
- [x] Instance keys and action keys stay apart: the map file receives only `location`, `hotspot`, `activate`,
  `requires_*`, `cooldown`/`delay`, tooltip and `script=scripts/<id>.txt`; the action components stay in the
  script file. Enforced by `src/editor/eventScripts.test.ts` ("splits instance keys from action keys").
- [x] An instance's area survives a read and a save: `hotspot=location` opens as the placed area instead of
  `0,0,1,1`, every placed activation writes `location` (engine components such as soundfx, power and stash
  read the event position), and only `on_interact`/`on_trigger` write `hotspot`. Enforced by
  `src/components/events/eventDataFromObject.test.ts` and `src/components/events/eventInstanceProps.test.ts`.
- [x] Moving a placed event carries a custom hotspot with it (same offset) and keeps `hotspot=location`
  tied to the area, instead of flattening the hotspot to the whole area. Enforced by
  `src/editor/tileMap/pointerInput.test.ts`.
- [x] Every event key flare-engine `c6772106` loads that the form has no field for is still editable and
  round-trips, including repeated values. Enforced by `src/editor/eventFormProperties.test.ts` ("round-trips
  every engine key" and "covers every event key … the form has no field for").
- [x] A script step offers every EventManager component as a labeled card; the picker is a searchable card
  grid, single-use components disappear once added, and an unknown key stays editable as a raw-key card.
  Enforced by `src/editor/eventComponentCatalog.test.ts` and
  `src/components/events/EventComponentsEditor.test.tsx`.
- [x] Component values that name project content are searchable: `intermap` offers every project map and edits
  X/Y/spawn without losing the map, `intermap_random` offers the random map lists, and script/book/cutscene/
  procgen cards offer their files without removing free text. Enforced by
  `src/editor/eventComponentValues.test.ts` and `src/components/events/EventComponentsEditor.test.tsx`.
- [x] The usage count in the Events rail counts live placements on the open map, including unsaved ones, and
  ignores that map's saved copy. Enforced by `src/editor/eventScripts.test.ts`.
- [x] The event-script window is titled with the human event name (`Open Gate` for `scripts/open_gate.txt`),
  not its path. Enforced by `src/components/EventDialog.test.tsx` and `src/editor/eventScripts.test.ts`.
- [x] A script reference in a step card reads as an event, not a path: the card is labeled **Calls event**,
  the visible picker lists all events by name (searching by path still works), and a pencil button switches
  to manual path entry. Enforced by `src/components/events/EventComponentsEditor.test.tsx`.
- [x] The Events rail creates a script from the same inline name-first card as NPCs and enemies, and refuses a
  duplicate instead of overwriting the existing file. Enforced by `tests/e2e/event-creation-edit.spec.ts` and
  `tests/e2e/event-placement.spec.ts`.
- [x] Dragging a script from the Events rail and dropping it on the map places an instance: the rail advertises
  `effectAllowed='copy'` and the canvas accepts with `dropEffect='copy'`. Chromium refuses a drop whose
  `dropEffect` is not allowed by `effectAllowed`, so the two sides share `EVENT_DRAG_EFFECT`. Enforced by
  `src/hooks/useEventDrag.test.ts`.
- [x] Random dungeon writes a host map, a hidden openings map and a rules file, and points the event at the
  host. Enforced by `src/editor/randomDungeon.test.ts` and `src/components/engine/RandomDungeonDialog.test.tsx`.
- [x] Beginner rules keep door chunks closed (`doors_max=0`), reuse the first room's size for later rooms and
  report a missing entrance, missing exit, missing openings or mismatched room sizes before launch. Enforced by
  the same tests.
- [x] Drawing a room creates a sealed, blank map; Studio never paints walls for the user. Enforced by
  `src/editor/randomDungeon.test.ts` ("builds a sealed blank room …").
- [x] The Random dungeon UI shows plain labels; `doors_max` is fixed at zero in this flow and stays editable in
  the advanced procgen editor. Enforced by `RandomDungeonDialog.test.tsx`.
- [x] `script=` suggestions come from one shared list (`EVENT_SCRIPT_LIST_ID`), so a script created for a book
  or NPC dialogue shows up in the event inspector — no second Events tab. One app-wide datalist is mounted in
  `src/components/AppMain.tsx`; enemy story, item, power and dialogue fields all use the
  same id (`src/components/events/EventScriptDatalist.tsx`, `src/components/powers/powerEditor.test.tsx`).
- [x] Deleting a script/preset asks first with its instance count, removes every event placement, and goes through
  the `delete-project-file` IPC, never a direct unlink from the renderer. Enforced by
  `src/hooks/usePresetDeletion.test.tsx` and `src/editor/presetDeletion.test.ts` (Electron restart required after IPC additions).

## Where it lives

| Concern | File |
|---|---|
| Dialog shell, dirty tracking, layout | `src/components/EventDialog.tsx` |
| Instance vs action split, parse/serialize/merge | `src/editor/eventScripts.ts` |
| Instance keys for the map file (pure, tested) | `src/components/events/eventInstanceProps.ts` |
| The floating window around the form (title, save, resize) | `src/components/events/EventDialogFrame.tsx` |
| Random-dungeon link helpers (map file, inherited style, room name) | `src/components/events/dungeonLink.ts` |
| A map object read back into the form (pure, tested) | `src/components/events/eventDataFromObject.ts` |
| The map object an event save writes (pure, tested) | `src/components/events/eventInstanceUpdate.ts` |
| Writing one `scripts/*.txt` with a merge base | `src/components/events/eventScriptSave.ts` |
| Keys the form does not model | `src/editor/eventExtraProperties.ts` |
| Step component cards and the add grid | `src/components/events/EventComponentsEditor.tsx` |
| Every component key, label and engine description (pure, tested) | `src/editor/eventComponentCatalog.ts` |
| Map, map-list and file options for component values (pure, tested) | `src/editor/eventComponentValues.ts` |
| Sections: information, positioning, requirements, script form | `src/components/events/` |
| Activation ↔ Flare mapping, instance model | `src/components/events/eventDialogModel.ts` |
| Usage counts | `src/hooks/useEventScripts.ts` |
| Rail-to-map drag effect shared by source and drop target (pure, tested) | `src/hooks/useEventDrag.ts` |
| Random dungeon host, openings and rooms | `src/editor/randomDungeon.ts` |
| Random dungeon beginner dialog | `src/components/engine/RandomDungeonDialog.tsx` |

## Known traps

- The dialog is ~612 lines and is still an ongoing churn candidate (`npm run radar`): instance inspector, script
  queue editor, procgen events and the random-dungeon launch all live in one component. Split it along those
  seams, not by line count.
- `activate` is stored as a Flare token (`on_trigger`, `on_interact`, `on_load`, `on_leave`, `on_mapexit`,
  `on_clear`, `static`); the UI labels are Studio language. An unknown value in an existing file must survive,
  not be coerced to the default.
- Map export writes the instance keys only. Editing a script from here changes every placement that points at
  it — say so before saving, the same way `delete-project-file` does.
- The random-dungeon host uses `hero_pos=0,0` like the official Empyrean hosts; `Try in game` quick-launches
  that host, so the first view is the empty host before the procgen event fills it. Do not move the hero into
  the event rectangle just to make the launch look busier.
