import { BloxdInputController } from "./engine/BloxdInputController.ts";
import voxelDisplayShader from "./shaders/voxel-display.glsl?raw";

(() => {
  "use strict";

  const B = window.BABYLON;
  const canvas = document.getElementById("renderCanvas");
  if (!B || !canvas) {
    document.getElementById("hint").textContent = "Babylon.jsを読み込めません。通信状態を確認してください。";
    return;
  }

  const engine = new B.Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: true,
    antialias: true,
    adaptToDeviceRatio: true,
    powerPreference: "high-performance"
  });
  engine.setHardwareScalingLevel(Math.min(1.5, Math.max(1, window.devicePixelRatio / 1.5)));
  const scene = new B.Scene(engine);
  scene.collisionsEnabled = true;
  scene.clearColor = new B.Color4(0.52, 0.76, 0.91, 1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR;
  scene.fogStart = 38;
  scene.fogEnd = 100;
  scene.fogColor = new B.Color3(0.52, 0.76, 0.91);

  const camera = new B.UniversalCamera("survivor", new B.Vector3(16, 9, 16), scene);
  // Camera input is handled by the typed Bloxd-style input controller.
  camera.fov = 1.36;
  camera.angularSensibility = 1;
  camera.inertia = 0;
  camera.applyGravity = false;
  camera.checkCollisions = true;
  camera.ellipsoid = new B.Vector3(0.34, 0.9, 0.34);
  camera.ellipsoidOffset = new B.Vector3(0, -0.7, 0);
  camera.minZ = 0.08;
  camera.keysUp = [87, 38];
  camera.keysDown = [83, 40];
  camera.keysLeft = [65, 37];
  camera.keysRight = [68, 39];

  const hemi = new B.HemisphericLight("ambient", new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.92;
  hemi.diffuse = new B.Color3(0.88, 0.95, 1);
  hemi.groundColor = new B.Color3(0.31, 0.36, 0.32);
  const sun = new B.DirectionalLight("sun", new B.Vector3(-0.5, -1, -0.35), scene);
  sun.position = new B.Vector3(35, 55, 20);
  sun.intensity = 1.0;

  const WORLD = { size: 32, chunk: 8, minY: -3, maxY: 14 };
  const blocks = new Map();
  const chunkMeshes = new Map();
  const blockKey = (x, y, z) => x + "," + y + "," + z;
  const chunkKey = (cx, cz) => cx + ":" + cz;
  const getBlock = (x, y, z) => blocks.get(blockKey(x, y, z));
  const setBlock = (x, y, z, type) => blocks.set(blockKey(x, y, z), { x, y, z, type });
  const deleteBlock = (x, y, z) => blocks.delete(blockKey(x, y, z));
  const heightAt = (x, z) => Math.floor(3 + Math.sin(x * 0.22) * 1.6 + Math.cos(z * 0.19) * 1.4 + Math.sin((x + z) * 0.12) * 1.2);

  const itemInfo = {
    grass: { name: "草ブロック", icon: "🟩", place: true },
    dirt: { name: "土", icon: "🟫", place: true },
    stone: { name: "石", icon: "🪨", place: true },
    wood: { name: "原木", icon: "🪵", place: true },
    leaves: { name: "葉", icon: "🌿", place: true },
    sand: { name: "砂", icon: "🟨", place: true },
    planks: { name: "木材", icon: "🪚", place: true },
    berry: { name: "ベリー", icon: "🫐", food: 27, water: 5 },
    stick: { name: "棒", icon: "🥢" },
    wooden_pickaxe: { name: "木のツルハシ", icon: "⛏" },
    campfire: { name: "焚き火", icon: "🔥", place: true }
  };
  const inventory = {
    grass: 0, dirt: 0, stone: 0, wood: 5, leaves: 0, sand: 0,
    planks: 0, berry: 3, stick: 0, wooden_pickaxe: 0, campfire: 0
  };
  const durability = { wooden_pickaxe: 0 };
  const hotbarItems = ["wood", "planks", "stone", "dirt", "berry"];
  let selectedSlot = 0;
  let health = 100;
  let hunger = 100;
  let thirst = 100;
  let stamina = 100;
  let dayTime = 0.34;
  let dayNumber = 1;
  let verticalVelocity = 0;
  let grounded = false;
  let lastGroundY = 0;
  let sprinting = false;
  let inventoryOpen = false;
  let lastSurvivalTick = 0;
  let lastSave = 0;
  let lastMap = 0;
  let lastHud = 0;
  let lastMessageTimer = 0;
  let doubleTapSprintUntil = 0;
  let lastForwardTap = 0;
  let crouching = false;
  let heldBlock = null;
  let heldArm = null;
  const joy = { x: 0, y: 0, pointer: null };
  const keys = Object.create(null);

  const matSpecs = {
    grass: { base: "#639f52", accent: "#78bd61", shade: "#3c783f", seed: 11 },
    dirt: { base: "#815b3b", accent: "#a8784c", shade: "#5b3b29", seed: 23 },
    stone: { base: "#858e94", accent: "#aab2b5", shade: "#646e76", seed: 37 },
    wood: { base: "#96633d", accent: "#bf8b59", shade: "#66432e", seed: 41 },
    leaves: { base: "#43864b", accent: "#71ad5b", shade: "#28663c", seed: 53 },
    sand: { base: "#d7c489", accent: "#eee0a7", shade: "#b69a62", seed: 67 },
    planks: { base: "#b88751", accent: "#d7a66a", shade: "#8a5e37", seed: 79 },
    campfire: { base: "#76503a", accent: "#d78b3f", shade: "#4d332a", seed: 89 },
    water: { base: "#3f9fc1", accent: "#90dff0", shade: "#226b98", seed: 97 }
  };
  const materials = {};

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(a, b, amount) {
    const x = hexRgb(a), y = hexRgb(b);
    return "rgb(" + x.map((v, i) => Math.round(v * (1 - amount) + y[i] * amount)).join(",") + ")";
  }
  function createPixelTexture(name, spec) {
    const textureSize = 64;
    const dynamic = new B.DynamicTexture(name + "_pixel", { width: textureSize, height: textureSize }, scene, false);
    const context = dynamic.getContext();
    context.fillStyle = spec.base;
    context.fillRect(0, 0, textureSize, textureSize);
    let seed = spec.seed;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cell = name === "stone" ? 4 : 4;
    for (let i = 0; i < 260; i++) {
      const shade = random();
      context.fillStyle = shade > 0.76 ? spec.accent : shade < 0.15 ? spec.shade : mixHex(spec.base, spec.accent, shade * 0.35);
      const size = cell * (random() > 0.91 ? 2 : 1);
      const x = Math.floor(random() * (textureSize / cell)) * cell;
      const y = Math.floor(random() * (textureSize / cell)) * cell;
      context.globalAlpha = 0.35 + random() * 0.55;
      context.fillRect(x, y, size, size);
    }
    context.globalAlpha = 1;
    if (name === "wood" || name === "planks") {
      context.strokeStyle = spec.shade;
      context.globalAlpha = 0.5;
      context.lineWidth = 2;
      for (let y = 9; y < 64; y += 18) {
        context.beginPath(); context.moveTo(0, y); context.lineTo(64, y + 1); context.stroke();
      }
      context.globalAlpha = 1;
    }
    if (name === "grass") {
      context.fillStyle = spec.accent;
      for (let i = 0; i < 26; i++) {
        const x = Math.floor(random() * 16) * 4;
        const y = Math.floor(random() * 16) * 4;
        context.fillRect(x, y, 3, 3);
      }
    }
    if (name === "stone") {
      context.strokeStyle = spec.shade;
      context.globalAlpha = 0.45;
      context.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        const x = random() * 64, y = random() * 64;
        context.beginPath(); context.moveTo(x, y); context.lineTo(x + 5 + random() * 8, y + 2 + random() * 6); context.stroke();
      }
      context.globalAlpha = 1;
    }
    if (name === "leaves") {
      context.fillStyle = spec.accent;
      for (let i = 0; i < 44; i++) {
        const x = Math.floor(random() * 16) * 4, y = Math.floor(random() * 16) * 4;
        context.fillRect(x, y, 3, 3);
      }
    }
    dynamic.update(false);
    dynamic.wrapU = B.Texture.WRAP_ADDRESSMODE;
    dynamic.wrapV = B.Texture.WRAP_ADDRESSMODE;
    dynamic.uScale = 1;
    dynamic.vScale = 1;
    dynamic.samplingMode = B.Texture.NEAREST_SAMPLINGMODE;
    return dynamic;
  }
  Object.keys(matSpecs).forEach(name => {
    const spec = matSpecs[name];
    const material = new B.StandardMaterial("mat_" + name, scene);
    material.diffuseTexture = createPixelTexture(name, spec);
    material.diffuseColor = B.Color3.White();
    material.specularColor = name === "water" ? new B.Color3(0.28, 0.42, 0.5) : new B.Color3(0.035, 0.035, 0.035);
    material.roughness = name === "water" ? 0.24 : 1;
    if (name === "water") {
      material.diffuseColor = new B.Color3(0.72, 0.9, 1);
      material.alpha = 0.62;
      material.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
      material.backFaceCulling = false;
      material.disableDepthWrite = true;
    }
    materials[name] = material;
  });

  function seedWorld() {
    for (let x = 0; x < WORLD.size; x++) {
      for (let z = 0; z < WORLD.size; z++) {
        const h = heightAt(x, z);
        for (let y = WORLD.minY; y <= h; y++) {
          setBlock(x, y, z, y === h ? (h <= 1 ? "sand" : "grass") : (y >= h - 2 ? "dirt" : "stone"));
        }
        if (h < 1) {
          for (let y = h + 1; y <= 1; y++) setBlock(x, y, z, "water");
        }
      }
    }
    const trees = [[5, 7], [9, 23], [22, 8], [26, 25], [14, 15], [3, 27], [28, 4], [19, 28]];
    trees.forEach(([x, z]) => {
      const y = heightAt(x, z) + 1;
      for (let n = 0; n < 4; n++) setBlock(x, y + n, z, "wood");
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 2; dy <= 4; dy++) {
            if (Math.abs(dx) + Math.abs(dz) + (dy === 4 ? 1 : 0) <= 4 && !getBlock(x + dx, y + dy, z + dz)) {
              setBlock(x + dx, y + dy, z + dz, "leaves");
            }
          }
        }
      }
    });
    const camp = [[12, 11], [23, 18]];
    camp.forEach(([x, z]) => setBlock(x, heightAt(x, z) + 1, z, "campfire"));
  }

  const faceDefs = [
    { n: [1, 0, 0], p: [[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]] },
    { n: [-1, 0, 0], p: [[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5],[-.5,-.5,-.5]] },
    { n: [0, 1, 0], p: [[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]] },
    { n: [0, -1, 0], p: [[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]] },
    { n: [0, 0, 1], p: [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]] },
    { n: [0, 0, -1], p: [[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]] }
  ];
  const uvCorners = [[0, 1], [1, 1], [1, 0], [0, 0]];
  function buildChunk(cx, cz) {
    const id = chunkKey(cx, cz);
    const old = chunkMeshes.get(id);
    if (old) old.forEach(mesh => mesh.dispose());
    const nextMeshes = [];
    const grouped = {};
    const minX = cx * WORLD.chunk, maxX = minX + WORLD.chunk;
    const minZ = cz * WORLD.chunk, maxZ = minZ + WORLD.chunk;

    blocks.forEach(block => {
      if (block.x < minX || block.x >= maxX || block.z < minZ || block.z >= maxZ) return;
      const type = block.type;
      if (!grouped[type]) grouped[type] = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
      const data = grouped[type];
      faceDefs.forEach(face => {
        const nx = block.x + face.n[0], ny = block.y + face.n[1], nz = block.z + face.n[2];
        const neighbor = getBlock(nx, ny, nz);
        if (neighbor && neighbor.type !== "water" && type !== "water") return;
        if (neighbor && type === "water" && neighbor.type === "water") return;
        if (neighbor && type === "water" && neighbor.type !== "water") return;
        const start = data.positions.length / 3;
        face.p.forEach((point, index) => {
          data.positions.push(block.x + point[0], block.y + point[1], block.z + point[2]);
          data.normals.push(face.n[0], face.n[1], face.n[2]);
          data.uvs.push(uvCorners[index][0], uvCorners[index][1]);
          const faceLight = face.n[1] > 0 ? 1.12 : face.n[1] < 0 ? 0.62 : (face.n[0] < 0 || face.n[2] < 0) ? 0.84 : 0.96;
          data.colors.push(faceLight, faceLight, faceLight, 1);
        });
        data.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      });
    });

    Object.keys(grouped).forEach(type => {
      const data = grouped[type];
      if (!data.indices.length) return;
      const mesh = new B.Mesh("chunk_" + cx + "_" + cz + "_" + type, scene);
      const vertexData = new B.VertexData();
      vertexData.positions = data.positions;
      vertexData.indices = data.indices;
      vertexData.normals = data.normals;
      vertexData.uvs = data.uvs;
      vertexData.colors = data.colors;
      vertexData.applyToMesh(mesh, true);
      materials[type].useVertexColor = true;
      mesh.material = materials[type];
      mesh.checkCollisions = type !== "water";
      mesh.isPickable = true;
      mesh.receiveShadows = true;
      if (type === "water") mesh.renderingGroupId = 1;
      nextMeshes.push(mesh);
    });
    chunkMeshes.set(id, nextMeshes);
  }
  function rebuildAllChunks() {
    chunkMeshes.forEach(list => list.forEach(mesh => mesh.dispose()));
    chunkMeshes.clear();
    const count = Math.ceil(WORLD.size / WORLD.chunk);
    for (let x = 0; x < count; x++) for (let z = 0; z < count; z++) buildChunk(x, z);
  }
  function rebuildAround(x, z) {
    const cx = Math.floor(x / WORLD.chunk), cz = Math.floor(z / WORLD.chunk);
    const chunks = new Set([chunkKey(cx, cz)]);
    if (x % WORLD.chunk === 0) chunks.add(chunkKey(cx - 1, cz));
    if ((x + 1) % WORLD.chunk === 0) chunks.add(chunkKey(cx + 1, cz));
    if (z % WORLD.chunk === 0) chunks.add(chunkKey(cx, cz - 1));
    if ((z + 1) % WORLD.chunk === 0) chunks.add(chunkKey(cx, cz + 1));
    chunks.forEach(id => {
      const parts = id.split(":").map(Number);
      if (parts[0] >= 0 && parts[1] >= 0 && parts[0] * WORLD.chunk < WORLD.size && parts[1] * WORLD.chunk < WORLD.size) {
        buildChunk(parts[0], parts[1]);
      }
    });
  }

  function surfaceHeight(x, z) {
    const bx = Math.max(0, Math.min(WORLD.size - 1, Math.floor(x)));
    const bz = Math.max(0, Math.min(WORLD.size - 1, Math.floor(z)));
    for (let y = WORLD.maxY; y >= WORLD.minY; y--) {
      const block = getBlock(bx, y, bz);
      if (block && block.type !== "water" && block.type !== "leaves") return y + 0.5;
    }
    return 0;
  }
  function isNearWater() {
    const px = Math.floor(camera.position.x), py = Math.floor(camera.position.y - 1), pz = Math.floor(camera.position.z);
    for (let x = px - 2; x <= px + 2; x++) {
      for (let z = pz - 2; z <= pz + 2; z++) {
        for (let y = py - 2; y <= py + 2; y++) if (getBlock(x, y, z)?.type === "water") return true;
      }
    }
    return false;
  }

  seedWorld();
  rebuildAllChunks();

  const skybox = B.MeshBuilder.CreateBox("skybox", { size: 500 }, scene);
  const skyMaterial = new B.StandardMaterial("skyMaterial", scene);
  skyMaterial.backFaceCulling = false;
  skyMaterial.disableLighting = true;
  skyMaterial.diffuseColor = new B.Color3(0.47, 0.72, 0.9);
  skyMaterial.specularColor = B.Color3.Black();
  skybox.material = skyMaterial;
  skybox.infiniteDistance = true;
  skybox.isPickable = false;

  camera.position.set(16, surfaceHeight(16, 16) + 1.75, 16);
  lastGroundY = camera.position.y - 1.75;

  // First-person hand and held block give the camera a tangible game-world anchor.
  const armMaterial = new B.StandardMaterial("firstPersonArmMaterial", scene);
  armMaterial.diffuseColor = new B.Color3(0.12, 0.24, 0.22);
  armMaterial.specularColor = new B.Color3(0.06, 0.06, 0.06);
  heldArm = B.MeshBuilder.CreateBox("firstPersonArm", { width: 0.16, height: 0.34, depth: 0.18 }, scene);
  heldArm.parent = camera;
  heldArm.position.set(0.43, -0.47, 0.78);
  heldArm.rotation.z = -0.16;
  heldArm.material = armMaterial;
  heldArm.isPickable = false;
  heldArm.checkCollisions = false;
  heldBlock = B.MeshBuilder.CreateBox("firstPersonHeldBlock", { size: 0.24 }, scene);
  heldBlock.parent = camera;
  heldBlock.position.set(0.34, -0.26, 0.66);
  heldBlock.rotation.set(0.28, 0.52, 0.18);
  heldBlock.material = materials.wood;
  heldBlock.isPickable = false;
  heldBlock.checkCollisions = false;

  // Small WebGL post-process keeps the image crisp while adding subtle voxel-game contrast.
  B.Effect.ShadersStore["novaDisplayPixelShader"] = voxelDisplayShader;
  const displayPostProcess = new B.PostProcess("novaDisplay", "novaDisplay", ["screenSize", "pixelStep"], null, 1, camera);
  displayPostProcess.onApply = effect => {
    effect.setFloat2("screenSize", engine.getRenderWidth(), engine.getRenderHeight());
    effect.setFloat("pixelStep", window.innerWidth < 700 ? 1.15 : 1.0);
  };
  scene.imageProcessingConfiguration.contrast = 1.08;
  scene.imageProcessingConfiguration.exposure = 1.04;

  function addItem(type, amount) {
    if (!(type in inventory) || amount <= 0) return;
    inventory[type] = Math.min(999, inventory[type] + amount);
  }
  function consumeItem(type, amount) {
    if ((inventory[type] || 0) < amount) return false;
    inventory[type] -= amount;
    return true;
  }
  function itemLabel(type) {
    return itemInfo[type]?.name || type;
  }
  function itemIcon(type) {
    return itemInfo[type]?.icon || "▣";
  }
  function showMessage(message) {
    const el = document.getElementById("message");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(lastMessageTimer);
    lastMessageTimer = setTimeout(() => el.classList.remove("show"), 1550);
  }

  const hotbar = document.getElementById("hotbar");
  const inventoryPanel = document.getElementById("inventoryPanel");
  const inventoryGrid = document.getElementById("inventoryGrid");
  const recipeList = document.getElementById("recipeList");
  const recipes = [
    { id: "planks", name: "木材 ×4", icon: "🪚", cost: { wood: 1 }, result: { planks: 4 } },
    { id: "stick", name: "棒 ×4", icon: "🥢", cost: { planks: 2 }, result: { stick: 4 } },
    { id: "wooden_pickaxe", name: "木のツルハシ", icon: "⛏", cost: { planks: 3, stick: 2 }, result: { wooden_pickaxe: 1 } },
    { id: "campfire", name: "焚き火", icon: "🔥", cost: { stone: 3, wood: 3 }, result: { campfire: 1 } }
  ];
  function canCraft(recipe) {
    return Object.keys(recipe.cost).every(type => inventory[type] >= recipe.cost[type]);
  }
  function craft(recipe) {
    if (!canCraft(recipe)) return showMessage("素材が足りません");
    Object.keys(recipe.cost).forEach(type => consumeItem(type, recipe.cost[type]));
    Object.keys(recipe.result).forEach(type => addItem(type, recipe.result[type]));
    if (recipe.id === "wooden_pickaxe") durability.wooden_pickaxe = 60;
    drawHotbar();
    drawInventory();
    showMessage(itemLabel(recipe.id) + " をクラフトしました");
    saveGame(false);
  }
  function useItem(type) {
    if (itemInfo[type]?.food) {
      if (!consumeItem(type, 1)) return;
      hunger = Math.min(100, hunger + itemInfo[type].food);
      thirst = Math.min(100, thirst + (itemInfo[type].water || 0));
      showMessage(itemLabel(type) + " を食べた");
      drawHotbar();
      drawInventory();
      return;
    }
    if (inventory[type] > 0) {
      hotbarItems[selectedSlot] = type;
      drawHotbar();
      showMessage(itemLabel(type) + " を選択中のスロットにセット");
    }
  }
  function updateHeldItem() {
    if (!heldBlock) return;
    const type = hotbarItems[selectedSlot];
    heldBlock.material = materials[type] || materials.wood;
    heldBlock.setEnabled(Boolean(itemInfo[type]?.place) && (inventory[type] || 0) > 0);
  }
  function drawHotbar() {
    hotbar.innerHTML = "";
    hotbarItems.forEach((type, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "slot" + (index === selectedSlot ? " active" : "");
      button.innerHTML = '<span class="slot-key">' + (index + 1) + '</span><span>' + itemIcon(type) + '</span><small class="slot-count">' + (inventory[type] || 0) + '</small>';
      button.title = itemLabel(type);
      button.addEventListener("click", () => {
        selectedSlot = index;
        if (itemInfo[type]?.food && inventory[type] > 0) useItem(type);
        drawHotbar();
      });
      hotbar.appendChild(button);
    });
    updateHeldItem();
  }
  function drawInventory() {
    inventoryGrid.innerHTML = "";
    Object.keys(itemInfo).forEach(type => {
      const amount = inventory[type] || 0;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "item-cell";
      button.disabled = amount <= 0;
      button.innerHTML = '<span class="item-icon">' + itemIcon(type) + '</span><span class="item-name">' + itemLabel(type) + '</span><span class="item-qty">×' + amount + '</span>';
      button.addEventListener("click", () => useItem(type));
      inventoryGrid.appendChild(button);
    });
    document.getElementById("itemCount").textContent = Object.values(inventory).reduce((sum, count) => sum + count, 0) + " ITEMS";
    recipeList.innerHTML = "";
    recipes.forEach(recipe => {
      const card = document.createElement("div");
      card.className = "recipe-card";
      const costText = Object.keys(recipe.cost).map(type => itemLabel(type) + " ×" + recipe.cost[type]).join(" / ");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "craft-button";
      button.textContent = "CRAFT";
      button.disabled = !canCraft(recipe);
      button.addEventListener("click", () => craft(recipe));
      card.innerHTML = '<div class="recipe-icon">' + recipe.icon + '</div><div><div class="recipe-name">' + recipe.name + '</div><div class="recipe-cost">' + costText + '</div></div>';
      card.appendChild(button);
      recipeList.appendChild(card);
    });
  }
  function toggleInventory(force) {
    inventoryOpen = typeof force === "boolean" ? force : !inventoryOpen;
    inventoryPanel.hidden = !inventoryOpen;
    if (inventoryOpen) {
      drawInventory();
      drawHotbar();
      document.getElementById("hint").textContent = "素材を集めてクラフトしよう";
    } else {
      document.getElementById("hint").textContent = "E: インベントリ · F: 水を飲む";
    }
  }
  document.getElementById("inventoryBtn").addEventListener("click", () => toggleInventory());
  document.getElementById("closeInventory").addEventListener("click", () => toggleInventory(false));
  document.getElementById("panelSave").addEventListener("click", () => saveGame(true));
  drawHotbar();

  function saveGame(showToast) {
    try {
      const save = {
        version: 2,
        blocks: Array.from(blocks.values()),
        inventory,
        durability,
        hotbarItems,
        selectedSlot,
        health, hunger, thirst, stamina, dayTime, dayNumber,
        player: { x: camera.position.x, y: camera.position.y, z: camera.position.z, rx: camera.rotation.x, ry: camera.rotation.y }
      };
      localStorage.setItem("survival-nova-save-v2", JSON.stringify(save));
      lastSave = performance.now();
      document.getElementById("saveState").textContent = "保存済み · " + new Date().toLocaleTimeString();
      if (showToast) showMessage("ワールドを保存しました");
      return true;
    } catch (error) {
      document.getElementById("saveState").textContent = "保存できませんでした";
      if (showToast) showMessage("保存に失敗しました: 空き容量を確認してください");
      return false;
    }
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem("survival-nova-save-v2");
      if (!raw) return;
      const save = JSON.parse(raw);
      if (!save || save.version !== 2 || !Array.isArray(save.blocks)) return;
      blocks.clear();
      save.blocks.forEach(block => {
        if (block && Number.isFinite(block.x) && Number.isFinite(block.y) && Number.isFinite(block.z) && typeof block.type === "string" && materials[block.type]) {
          setBlock(block.x, block.y, block.z, block.type);
        }
      });
      Object.keys(inventory).forEach(type => inventory[type] = Math.max(0, Number(save.inventory?.[type]) || 0));
      Object.keys(durability).forEach(type => durability[type] = Math.max(0, Number(save.durability?.[type]) || 0));
      if (Array.isArray(save.hotbarItems)) for (let i = 0; i < 5; i++) if (itemInfo[save.hotbarItems[i]]) hotbarItems[i] = save.hotbarItems[i];
      selectedSlot = Math.max(0, Math.min(4, Number(save.selectedSlot) || 0));
      health = Math.max(1, Math.min(100, Number(save.health) || 100));
      hunger = Math.max(0, Math.min(100, Number(save.hunger) || 0));
      thirst = Math.max(0, Math.min(100, Number(save.thirst) || 0));
      stamina = Math.max(0, Math.min(100, Number(save.stamina) || 0));
      dayTime = Number.isFinite(save.dayTime) ? save.dayTime : dayTime;
      dayNumber = Math.max(1, Number(save.dayNumber) || 1);
      if (save.player && Number.isFinite(save.player.x) && Number.isFinite(save.player.y) && Number.isFinite(save.player.z)) {
        camera.position.set(save.player.x, save.player.y, save.player.z);
        camera.rotation.set(Number(save.player.rx) || 0, Number(save.player.ry) || 0, 0);
      }
      rebuildAllChunks();
      drawHotbar();
      showMessage("前回のワールドを読み込みました");
    } catch (error) {
      console.warn("Save load skipped:", error);
    }
  }
  loadGame();

  function nearestBlock() {
    const ray = camera.getForwardRay(6);
    const hit = scene.pickWithRay(ray, mesh => mesh && mesh.name.startsWith("chunk_"));
    if (!hit || !hit.hit || !hit.pickedPoint) return null;
    const normal = hit.getNormal(true);
    if (!normal) return null;
    const point = hit.pickedPoint;
    return {
      x: Math.round(point.x - normal.x * 0.51),
      y: Math.round(point.y - normal.y * 0.51),
      z: Math.round(point.z - normal.z * 0.51),
      normal,
      mesh: hit.pickedMesh
    };
  }
  function mineBlock() {
    if (inventoryOpen) return;
    const target = nearestBlock();
    if (!target) return;
    const block = getBlock(target.x, target.y, target.z);
    if (!block || block.type === "water") return;
    if (block.y <= WORLD.minY) return showMessage("この岩盤は壊せません");
    const hasPickaxe = inventory.wooden_pickaxe > 0 && durability.wooden_pickaxe > 0;
    if (block.type === "stone" && !hasPickaxe) {
      stamina = Math.max(0, stamina - 2);
      showMessage("石の採掘にはツルハシが有効です");
    } else if (hasPickaxe) {
      durability.wooden_pickaxe = Math.max(0, durability.wooden_pickaxe - 1);
      if (durability.wooden_pickaxe === 0) {
        consumeItem("wooden_pickaxe", 1);
        showMessage("ツルハシが壊れました");
      }
    }
    deleteBlock(target.x, target.y, target.z);
    if (block.type === "leaves") {
      if (Math.random() < 0.32) addItem("berry", 1);
      if (Math.random() < 0.1) addItem("stick", 1);
    } else if (block.type === "campfire") {
      addItem("campfire", 1);
    } else {
      addItem(block.type, 1);
    }
    rebuildAround(target.x, target.z);
    drawHotbar();
    if (inventoryOpen) drawInventory();
    showMessage(itemLabel(block.type) + " を採掘しました");
  }
  function placeBlock() {
    if (inventoryOpen) return;
    const type = hotbarItems[selectedSlot];
    if (!itemInfo[type]?.place || inventory[type] <= 0) return showMessage("設置できるブロックがありません");
    const target = nearestBlock();
    if (!target) return;
    const x = target.x + Math.round(target.normal.x);
    const y = target.y + Math.round(target.normal.y);
    const z = target.z + Math.round(target.normal.z);
    if (x < 0 || z < 0 || x >= WORLD.size || z >= WORLD.size || getBlock(x, y, z)) return;
    const playerCell = new B.Vector3(Math.floor(camera.position.x), Math.floor(camera.position.y - 1), Math.floor(camera.position.z));
    if (Math.abs(x - playerCell.x) <= 0 && Math.abs(y - playerCell.y) <= 1 && Math.abs(z - playerCell.z) <= 0) return;
    if (!consumeItem(type, 1)) return;
    setBlock(x, y, z, type);
    rebuildAround(x, z);
    drawHotbar();
    showMessage(itemLabel(type) + " を設置しました");
  }
  function drinkWater() {
    if (!isNearWater()) return showMessage("水辺に近づくと水を飲めます");
    if (thirst >= 98) return showMessage("水分は十分です");
    thirst = Math.min(100, thirst + 42);
    showMessage("きれいな水を飲んだ · 水分 +42");
  }
  function eatSelected() {
    const type = hotbarItems[selectedSlot];
    if (itemInfo[type]?.food) useItem(type);
    else showMessage("食べられるアイテムを選択してください");
  }

  const mapCanvas = document.getElementById("mapCanvas");
  const mapContext = mapCanvas.getContext("2d");
  function drawMap() {
    mapContext.clearRect(0, 0, 160, 160);
    for (let x = 0; x < WORLD.size; x++) {
      for (let z = 0; z < WORLD.size; z++) {
        const h = heightAt(x, z);
        mapContext.fillStyle = h < 1 ? "#438eae" : h > 5 ? "#738c51" : "#4d985b";
        mapContext.fillRect(x * 5, z * 5, 5.2, 5.2);
      }
    }
    blocks.forEach(block => {
      if (block.type === "campfire") {
        mapContext.fillStyle = "#ff9b43";
        mapContext.fillRect(block.x * 5, block.z * 5, 4, 4);
      }
    });
    mapContext.fillStyle = "#ffffff";
    mapContext.beginPath();
    mapContext.arc(Math.max(0, Math.min(160, camera.position.x / WORLD.size * 160)), Math.max(0, Math.min(160, camera.position.z / WORLD.size * 160)), 4, 0, Math.PI * 2);
    mapContext.fill();
    mapContext.strokeStyle = "#18d69a";
    mapContext.lineWidth = 2;
    mapContext.stroke();
  }

  function updateSurvival(deltaSeconds) {
    const running = (sprinting || performance.now() < doubleTapSprintUntil) && (Math.abs(joy.x) + Math.abs(joy.y) > 0.1 || Object.keys(keys).some(k => keys[k] && ["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(k)));
    if (running && stamina > 0) {
      stamina = Math.max(0, stamina - deltaSeconds * 10);
      hunger = Math.max(0, hunger - deltaSeconds * 0.12);
      thirst = Math.max(0, thirst - deltaSeconds * 0.2);
    } else {
      stamina = Math.min(100, stamina + deltaSeconds * 8);
    }
    hunger = Math.max(0, hunger - deltaSeconds * 0.035);
    thirst = Math.max(0, thirst - deltaSeconds * 0.055);
    if (hunger <= 0 || thirst <= 0) health = Math.max(0, health - deltaSeconds * (hunger <= 0 && thirst <= 0 ? 2.2 : 1.1));
    else if (hunger > 78 && thirst > 65 && health < 100) health = Math.min(100, health + deltaSeconds * 0.22);
    if (health <= 0) respawn();
  }
  function respawn() {
    health = 100; hunger = 70; thirst = 70; stamina = 100;
    camera.position.set(16, surfaceHeight(16, 16) + 1.75, 16);
    verticalVelocity = 0;
    showMessage("力尽きました。スポーン地点に戻りました");
    saveGame(false);
  }

  function updateDayCycle(dt) {
    dayTime += dt / 480;
    if (dayTime >= 1) {
      dayTime -= 1;
      dayNumber += 1;
      showMessage("新しい一日が始まりました");
    }
    const angle = dayTime * Math.PI * 2;
    const daylight = Math.max(0.08, Math.sin(angle) * 0.5 + 0.5);
    const skyDay = new B.Color3(0.48, 0.76, 0.94);
    const skyNight = new B.Color3(0.025, 0.055, 0.11);
    const skyColor = B.Color3.Lerp(skyNight, skyDay, daylight);
    skyMaterial.diffuseColor = skyColor;
    scene.clearColor = new B.Color4(skyColor.r, skyColor.g, skyColor.b, 1);
    scene.fogColor = skyColor;
    hemi.intensity = 0.22 + daylight * 0.78;
    sun.intensity = 0.05 + daylight * 1.1;
    sun.direction = new B.Vector3(Math.cos(angle), -Math.max(0.12, Math.sin(angle)), Math.sin(angle * 0.7)).normalize();
    sun.position = camera.position.add(sun.direction.scale(-50));
    const totalMinutes = Math.floor(dayTime * 24 * 60);
    const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
    const minutes = String(totalMinutes % 60).padStart(2, "0");
    document.getElementById("worldClock").textContent = "DAY " + String(dayNumber).padStart(2, "0") + " · " + hours + ":" + minutes;
  }
  function updateHud() {
    const setBar = (id, value, textId) => {
      document.getElementById(id).style.width = Math.round(value) + "%";
      document.getElementById(textId).textContent = Math.round(value);
    };
    setBar("healthFill", health, "healthText");
    setBar("foodFill", hunger, "foodText");
    setBar("waterFill", thirst, "waterText");
    setBar("staminaFill", stamina, "staminaText");
    document.getElementById("coords").textContent = "X: " + Math.floor(camera.position.x) + "　Y: " + Math.floor(camera.position.y) + "　Z: " + Math.floor(camera.position.z);
    const target = nearestBlock();
    const targetInfo = document.getElementById("targetInfo");
    if (target) {
      const block = getBlock(target.x, target.y, target.z);
      if (block && block.type !== "water") {
        targetInfo.textContent = itemIcon(block.type) + " " + itemLabel(block.type);
        targetInfo.classList.add("visible");
      } else targetInfo.classList.remove("visible");
    } else targetInfo.classList.remove("visible");
  }

  function jump() {
    if (!grounded || verticalVelocity > 0.02 || stamina < 5) return;
    verticalVelocity = 0.28;
    stamina = Math.max(0, stamina - 5);
    grounded = false;
  }
  function setSprint(active) {
    sprinting = active;
    document.getElementById("sprintBtn").classList.toggle("active", active);
  }
  function handleKeyDown(event) {
    keys[event.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    if (event.code === "Space") jump();
    if (event.code === "KeyW") {
      const now = performance.now();
      if (now - lastForwardTap < 300) doubleTapSprintUntil = now + 900;
      lastForwardTap = now;
    }
    if (["KeyC", "KeyZ", "ControlLeft", "CapsLock"].includes(event.code)) crouching = true;
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") setSprint(true);
    if (event.code === "KeyE" || event.code === "KeyI") toggleInventory();
    if (event.code === "KeyF") drinkWater();
    if (event.code === "KeyQ") eatSelected();
    if (event.code.startsWith("Digit")) {
      const slot = Number(event.code.slice(5)) - 1;
      if (slot >= 0 && slot < 5) { selectedSlot = slot; drawHotbar(); }
    }
    if (event.code === "Escape" && inventoryOpen) toggleInventory(false);
  }
  function handleKeyUp(event) {
    keys[event.code] = false;
    if (["KeyC", "KeyZ", "ControlLeft", "CapsLock"].includes(event.code)) crouching = false;
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") setSprint(false);
  }
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  const inputController = new BloxdInputController(canvas, camera, {
    onMine: mineBlock,
    onPlace: placeBlock,
    onPick: () => {
      const target = nearestBlock();
      const block = target ? getBlock(target.x, target.y, target.z) : null;
      if (block && inventory[block.type] > 0) {
        hotbarItems[selectedSlot] = block.type;
        drawHotbar();
        showMessage(itemLabel(block.type) + " を選択しました");
      }
    },
    onHotbarWheel: direction => {
      selectedSlot = (selectedSlot + (direction > 0 ? 1 : 4)) % 5;
      drawHotbar();
    },
    onLockChange: locked => {
      document.getElementById("hint").textContent = locked
        ? "ESCでマウス操作を解除 · Eで持ち物を開く"
        : "クリックして開始 · E: インベントリ · F: 水を飲む";
    }
  });

  const joystick = document.getElementById("joystick");
  const stick = joystick.querySelector(".stick");
  function moveJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.max(1, Math.hypot(dx, dy));
    const max = 34;
    const distance = Math.min(max, length);
    joy.x = (dx / length) * (distance / max);
    joy.y = (dy / length) * (distance / max);
    stick.style.left = "calc(50% + " + ((dx / length) * distance) + "px)";
    stick.style.top = "calc(50% + " + ((dy / length) * distance) + "px)";
  }
  joystick.addEventListener("pointerdown", event => {
    joy.pointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    moveJoystick(event);
  });
  joystick.addEventListener("pointermove", event => { if (event.pointerId === joy.pointer) moveJoystick(event); });
  function resetJoystick() {
    joy.x = 0; joy.y = 0; joy.pointer = null;
    stick.style.left = "50%"; stick.style.top = "50%";
  }
  joystick.addEventListener("pointerup", resetJoystick);
  joystick.addEventListener("pointercancel", resetJoystick);
  document.getElementById("jumpBtn").addEventListener("click", jump);
  document.getElementById("mineBtn").addEventListener("click", mineBlock);
  document.getElementById("placeBtn").addEventListener("click", placeBlock);
  document.getElementById("drinkBtn").addEventListener("click", drinkWater);
  const crouchButton = document.getElementById("crouchBtn");
  crouchButton.addEventListener("pointerdown", event => { event.preventDefault(); crouching = true; crouchButton.classList.add("active"); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(name => crouchButton.addEventListener(name, () => { crouching = false; crouchButton.classList.remove("active"); }));
  const sprintButton = document.getElementById("sprintBtn");
  sprintButton.addEventListener("pointerdown", event => { event.preventDefault(); setSprint(true); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(name => sprintButton.addEventListener(name, () => setSprint(false)));

  document.getElementById("saveBtn").addEventListener("click", () => saveGame(true));
  window.addEventListener("beforeunload", () => saveGame(false));
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveGame(false); });

  function updateMovement(dt) {
    const sprintActive = (sprinting || performance.now() < doubleTapSprintUntil) && stamina > 0 && !crouching;
    const eyeHeight = crouching ? 1.38 : 1.75;
    camera.ellipsoid = new B.Vector3(0.34, crouching ? 0.56 : 0.9, 0.34);
    camera.ellipsoidOffset = new B.Vector3(0, crouching ? -0.46 : -0.7, 0);

    const forwardInput = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
    const sideInput = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
    const forward = camera.getDirection(B.Axis.Z);
    const right = camera.getDirection(B.Axis.X);
    forward.y = 0;
    right.y = 0;
    forward.normalize();
    right.normalize();
    const movement = forward.scale(forwardInput).add(right.scale(sideInput));
    const magnitude = movement.length();
    if (magnitude > 0.001) {
      movement.scaleInPlace(1 / magnitude);
      const speed = sprintActive ? 0.29 : crouching ? 0.085 : 0.18;
      camera.moveWithCollisions(movement.scale(speed * dt));
    }

    camera.position.x = Math.max(0.2, Math.min(WORLD.size - 0.2, camera.position.x));
    camera.position.z = Math.max(0.2, Math.min(WORLD.size - 0.2, camera.position.z));
    const ground = surfaceHeight(camera.position.x, camera.position.z) + eyeHeight;
    const wasGrounded = grounded;
    verticalVelocity -= 0.018 * dt;
    camera.position.y += verticalVelocity * dt;
    if (camera.position.y <= ground) {
      const fallDistance = lastGroundY - camera.position.y;
      camera.position.y = ground;
      if (!wasGrounded && fallDistance > 4) health = Math.max(0, health - Math.min(45, (fallDistance - 3) * 6));
      verticalVelocity = 0;
      grounded = true;
      lastGroundY = ground;
    } else {
      grounded = false;
      if (camera.position.y > lastGroundY) lastGroundY = camera.position.y;
    }
    if (camera.position.y < WORLD.minY - 12) {
      health = Math.max(0, health - 30);
      camera.position.y = ground;
      verticalVelocity = 0;
    }
    if (heldArm && heldBlock) {
      const swing = magnitude > 0.05 ? Math.sin(performance.now() * (sprintActive ? 0.018 : 0.012)) * 0.025 : 0;
      heldArm.position.y = -0.47 + swing;
      heldBlock.position.y = -0.26 + swing;
    }
  }

  let previousTime = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now();
    const dtSeconds = Math.min((now - previousTime) / 1000, 0.05);
    const dtFrames = dtSeconds * 60;
    previousTime = now;
    if (!inventoryOpen) updateMovement(dtFrames);
    updateSurvival(dtSeconds);
    updateDayCycle(dtSeconds);
    if (now - lastHud > 120) {
      updateHud();
      lastHud = now;
    }
    if (now - lastMap > 280) {
      drawMap();
      lastMap = now;
    }
    if (now - lastSurvivalTick > 1000) lastSurvivalTick = now;
    if (now - lastSave > 20000) saveGame(false);
    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
  if (engine.getCaps().maxTextureSize < 2048) engine.setHardwareScalingLevel(1.5);
  if (matchMedia("(pointer:coarse)").matches) document.getElementById("hint").textContent = "左スティックで移動 · 右側ドラッグで視点 · ボタンで操作";
  drawMap();
  updateHud();
})();