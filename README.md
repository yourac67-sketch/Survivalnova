# SURVIVAL NOVA

A browser-based voxel survival game built with Babylon.js, with a first-person control feel inspired by block sandbox games. Designed for phones, iPad, and desktop browsers.

## Run locally

```bash
npm install
npm run dev
```

Build the static site with `npm run build`. Vite outputs the production site to `dist/`.

## Technology

- **HTML5** — game canvas and interface structure
- **CSS3** — responsive HUD, inventory, hotbar, touch controls
- **JavaScript** — voxel world, survival rules, inventory, crafting, save data
- **TypeScript** — typed first-person mouse/touch input controller
- **GLSL** — lightweight WebGL post-process shader for crisp voxel-style display
- **Babylon.js** — 3D camera, lighting, materials, mesh rendering, picking and collisions
- **Vite** — development server and production bundling

## Controls

### Desktop
- **W A S D / Arrow keys** — Move
- **Mouse** — First-person look (click the game to lock the pointer)
- **Shift** or **double-tap W** — Sprint
- **C / Z / Ctrl / Caps Lock** — Crouch
- **Space** — Jump
- **Left click** — Mine a block
- **Right click** — Place the selected block
- **Middle click** — Select the targeted block when it is in your inventory
- **Mouse wheel / 1–5** — Change hotbar slot
- **E / I** — Open or close inventory
- **F** — Drink water near a water source
- **Q** — Eat the selected food
- **Esc** — Release pointer

### Phone and iPad
- Left virtual joystick — Move
- Drag the right side of the screen — Look around
- On-screen buttons — Jump, mine, place, drink, sprint and crouch
- Tap a hotbar slot — Select or eat the item
- Inventory button — Open inventory and crafting

## Gameplay systems

- Procedurally generated voxel terrain with hills, trees, beaches, and water
- Procedural pixel-art textures with per-face directional shading
- Chunk-based mesh generation with exposed-face rendering
- First-person block hand and held-item model
- Mining and placement with item stack counts
- Inventory and quickbar slot assignment
- Crafting recipes for planks, sticks, a wooden pickaxe, and campfires
- Health, hunger, thirst, stamina, fall damage, and health recovery
- Day/night cycle, minimap, coordinates, target-block label
- Autosave, manual save, and automatic world restore using browser local storage

## Development

- Run `npm run dev` for local development.
- Run `npm run build` before deploying.
- GitHub Actions builds and deploys the `dist/` folder to GitHub Pages.

## License

MIT
