# Flare Studio 0.1.0 — Beta

This is the first beta package of Flare Studio, a community-made editor for Flare Engine.

## Download

- Linux x86_64: `Flare-Studio-0.1.0-x86_64.AppImage`

Run it with:

```bash
chmod +x Flare-Studio-0.1.0-x86_64.AppImage
./Flare-Studio-0.1.0-x86_64.AppImage
```

Windows and macOS packaging is configured in `package.json`, but those installers were not built for this beta on this machine.

## Highlights

- Create a project from scratch; the default 25 menu files are added automatically.
- Edit maps, collisions, menus, events, NPCs, enemies, items, powers, quests and random dungeons.
- Random dungeon beginner flow: draw an entrance and an exit, then use **Try in game**.
- Menu editors now cover labels, primary-stat buttons, equipment-set buttons, action bars and stat bars.
- Orthogonal maps and custom tile sizes are supported.
- The packaged app includes its license and the runtime data files needed outside the development tree.

## Known limits

- The sound library and the cutscene entry point are still incomplete.
- Repeated menu fields (`equipment_slot`, `tab.*`) and `set_button` are preserved but not editable yet.
- Windows and macOS packages still need to be built and tested.
- Back up projects before opening them with a new beta build.

## Checks run for this build

- `tsc --noEmit`
- `vitest run` — 168 files, 899 tests passed
- `vite build`
- `electron-builder --linux AppImage`
- Packaged app launched and rendered the Welcome screen in a Playwright smoke test
