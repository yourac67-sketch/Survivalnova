# SURVIVAL NOVA

A browser-based voxel survival game built with Babylon.js. Designed for phones, iPad, and desktop browsers.

## Run the game

Open the repository with a local static web server, or enable GitHub Pages in **Settings → Pages → Build and deployment → GitHub Actions**.

No build step is required. Babylon.js is loaded from the Babylon.js CDN.

## Controls

### Desktop
- **W A S D / Arrow keys** — Move
- **Mouse** — Look around (click the game to lock the pointer)
- **Space** — Jump
- **Shift** — Sprint
- **Left click** — Mine a block
- **Right click** — Place the selected block
- **1–5** — Select a hotbar slot
- **E / I** — Open or close inventory
- **F** — Drink water near a water source
- **Q** — Eat the selected food
- **Esc** — Release pointer / close inventory

### Phone and iPad
- Left virtual joystick — Move
- Drag the right side of the screen — Look around
- On-screen buttons — Jump, mine, place, drink, sprint
- Tap a hotbar slot — Select or eat the item
- Inventory button — Open inventory and crafting

## Gameplay systems

- Procedurally generated voxel terrain with hills, trees, beaches, and water
- Pixel-art style procedural textures for grass, dirt, stone, wood, leaves, sand, planks, campfires, and water
- Chunk-based mesh generation with exposed-face rendering to reduce geometry and rebuild only affected chunks
- Mining and block placement with item stack counts
- Inventory and quickbar slot assignment
- Crafting recipes for planks, sticks, a wooden pickaxe, and campfires
- Health, hunger, thirst, and stamina
- Food consumption, drinking near water, sprint stamina, fall damage, and health recovery
- Day/night cycle with changing sky color and sunlight
- Minimap, coordinates, target block name, and survival HUD
- Autosave, manual save, and automatic world restore using browser local storage
- Responsive touch and mouse/keyboard controls

## Technical notes

- Rendering: Babylon.js
- Language: JavaScript (no bundler)
- World data: in-memory voxel map, saved to local storage
- Rendering updates: 8×8 horizontal chunks
- Textures: generated locally at runtime using canvas, no external texture downloads

## License

MIT
