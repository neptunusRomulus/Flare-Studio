
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/flare-studio-lockup-horizontal.png" />
  <img width="427" alt="Flare Studio" src="assets/brand/flare-studio-lockup-horizontal-light.png" />
</picture>

Flare studio is a graphical user interface for Flare Engine which aims to improve the user experience of the engine and encourage users to make more games with Flare Engine. Flare Studio is at its Beta Stage — expect incomplete features and active development. Back up your projects before trying a new build. 

## Features
- Creating isometrics maps
- **Isometric and orthogonal tile maps** with low-res/high-res presets and custom tile sizes
- **Background Multi-layer Support** (Ground, Wall, Decor)
- **Collision Layer** editing
- Tileset definitions, spawn points and engine settings are created automatically.
- Menus, events, NPCs, enemies, items, powers, quests and random dungeons can be edited without touching engine files.


## How to Install?

*  Go to the Releases page and download the build for your OS.
*  Windows is the most tested platform; Linux and macOS builds are provided but need more testing.
*  Run

## How to Use?

*  Create a project and your first map.
*  Import a tileset from your local with the little orange button at the leftsidebar, when in background layer.
*  Paint your map with your tileset at background layer.
*  Then switch to "collision layer" and make some paintings in there too.
* Export your project with the orange three string orange button at left sidebar.
* After exporting just copy and paste your project folder to the Flare's "mods" folder. Nothing else is needed. Enjoy game development with Flare!

## Screenshots;

<img width="1420" height="914" alt="image" src="https://github.com/user-attachments/assets/6d12e8ef-6094-44cf-8db7-32012daf4ddd" />
<img width="639" height="791" alt="image" src="https://github.com/user-attachments/assets/f8554f7d-0e1c-44ed-9b7d-3b55826fc87c" />
<img width="1068" height="396" alt="image" src="https://github.com/user-attachments/assets/ccbeb7ff-5b8f-4be3-b617-ffffa323bf8c" />
<img width="249" height="557" alt="image" src="https://github.com/user-attachments/assets/8265f49d-19dc-4d65-b9f4-cdee421ae463" />
<img width="231" height="275" alt="image" src="https://github.com/user-attachments/assets/28f6a285-897a-4941-954a-c8c0716290c1" />
<img width="846" height="652" alt="image" src="https://github.com/user-attachments/assets/ecf955ff-73d7-442e-a5f8-8aa07dd80e13" />
<img width="639" height="791" alt="image" src="https://github.com/user-attachments/assets/26be3878-0255-4d37-bc6d-fcd57ebb3ec6" />
<img width="419" height="530" alt="image" src="https://github.com/user-attachments/assets/37ae2498-f7da-4125-8987-316b6eb5d2c5" />
<img width="342" height="472" alt="image" src="https://github.com/user-attachments/assets/b5327990-006e-4b4d-a6e0-194fa77149fd" />
<img width="457" height="409" alt="image" src="https://github.com/user-attachments/assets/3304c7ae-3793-4c32-9ff1-d13f0f663dd9" />


## Video

Coming Soon...


## 📦 Roadmap

⚡ **Alpha Version**

- [x] 1- Maps 
- [x] 2- Collisions


---
#### ⚡ **Beta Version** 
- [x] 0- Multi-tileset use with "Tabs"
- [x] 1- Objects
- [x] 2- Events
- [x] 3- NPCs
- [x] 4- Enemies
- [x] 5- Dialogue (chat editor)
- [x] Items & loot groups (loot chance words and 10-kill summary)
- [ ] 6- Sounds (partial: sound fields on enemies, events, items and powers; no sound library)
- [x] 7- Quest (Quest Map included; When done rewards row)
- [ ] 8- Cutscenes (partial: events can play a cutscene; editor exists but is not in the UI)
- [x] Help
- [ ] 9- **You name it. I will check on it. Promise.**

---
#### ⚡ **Full Release** (Maybe)

- [x] 9- UI Edits (HUD menu layout preview with drag-to-move)
- [x] Book editor
- [x] 10- Skills (Statuses, powers and Story Flags)
- [ ] 12- Stats (partial: engine config editor exists, not in the UI)
- [ ] 13- Shaders (with injection method)
- [ ] 14- Translations/localization editor (partial: catalog editor exists, not in the UI)
- [ ] 15- Particles
- [ ] 16- Player Settings (partial: not in the UI)
- [ ] 15- Gameworld Settings (partial: tile size and map header; some editors not in the UI)
- [ ] 15- Engine Settings (partial: Flare engine config editor exists, not in the UI)
- [x] 15- Linux, MacOS support. (Partly tested on Archlinux, works decent.)
- [ ] 16- **You name it. I will check on it. Promise.**

---
#### ⚡ **After v1**

- [ ] Codebase cleanup (dead code, duplication, split oversized files)
- [ ] Migrate from Electron to Tauri (Rust backend, keep the React + shadcn UI) to cut RAM and app size

---
### Testing

I need people for testings the Flare Studio for Windows, MacOS and Linux. If you have can spare some time to do please reach me out in [**Flare Official Discord.**](https://discord.gg/6UmaA8HA55) - if discord link is broken please visit [Flare Engine webpage](https://flarerpg.org/get-involved/). My name is Isemlorer (ismlorer - 173499916004360192) in discord.


## Development
 [**Development Logs** ](https://github.com/neptunusRomulus/Flare-Studio/discussions).
 
Warning! This software developed by a non-programmer person with AI assistants. So, because of that the codebase is probably like hell... However, If you still want to work on it; 
Run this single commands to start development after cloning the repo;

```bash
npm install
npm run dev
```


This will:

- Install dependencies (if needed)
- Start Vite dev server

To run Vite + Electron together:

```bash
npm run electron-dev
```

This will:

- Start Vite dev server
- Launch Electron app automatically

Enjoy exploring Flare Studio, feedbacks are welcome. **Go make games!**

## Logo and font
The Flare Studio logo is an original design made for this project (it is not the Flare engine logo); sources are in `assets/brand/`.
The wordmark uses [Chakra Petch](https://github.com/m4rc1e/Chakra-Petch) Bold by Cadson Demak, licensed under the SIL Open Font License 1.1 (`assets/brand/fonts/OFL.txt`).
