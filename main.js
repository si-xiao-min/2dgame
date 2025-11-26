const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const dialogEl = document.getElementById("dialog");
const dialogName = dialogEl.querySelector(".dialog-name");
const dialogText = dialogEl.querySelector(".dialog-text");

const TILE = 24;
const WORLD_WIDTH = 40;
const WORLD_HEIGHT = 22;

const colors = {
  grass: "#8fd694",
  path: "#d3b484",
  water: "#78c6e8",
  tree: "#4f8a4f",
  roof: "#d86f52",
  wall: "#f2e9db",
  accent: "#5a4633",
  shadow: "#00000033",
};

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let muted = false;

const state = {
  player: { x: 5 * TILE, y: 10 * TILE, w: 16, h: 18, color: "#3c3c3c" },
  velocity: { x: 0, y: 0 },
  speed: 2.4,
  npcs: [],
  dialog: null,
  map: [],
};

const worldLayout = generateWorld();
state.map = worldLayout.tiles;
state.npcs = worldLayout.npcs;

function generateWorld() {
  const tiles = Array.from({ length: WORLD_HEIGHT }, () =>
    Array.from({ length: WORLD_WIDTH }, () => "grass")
  );

  const npcs = [
    {
      name: "桃花酿铺 · 阿酒",
      x: 12 * TILE,
      y: 9 * TILE,
      w: 18,
      h: 20,
      color: "#c74e52",
      dialog: [
        "今天的桃花酒刚封坛，要不要闻闻？",
        "旅人路过此地，记得带一瓶回去，夜里会做个好梦。",
      ],
    },
    {
      name: "花匠 · 织月",
      x: 24 * TILE,
      y: 12 * TILE,
      w: 18,
      h: 20,
      color: "#6b5bbd",
      dialog: [
        "落花不语，风却知意。",
        "我在镇口种下了月见草，晚点去看看会发光。",
      ],
    },
    {
      name: "茶师 · 墨笙",
      x: 30 * TILE,
      y: 7 * TILE,
      w: 18,
      h: 20,
      color: "#4c8f8a",
      dialog: [
        "清茶一盏，足以听完一段故事。",
        "你路上的尘土，可以暂时放在门外。",
      ],
    },
  ];

  // Create a river.
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    tiles[y][16] = "water";
    tiles[y][17] = "water";
  }

  // Create paths.
  for (let x = 2; x < WORLD_WIDTH - 2; x++) {
    tiles[10][x] = "path";
  }
  for (let y = 2; y < WORLD_HEIGHT - 2; y++) {
    tiles[y][8] = "path";
    tiles[y][25] = "path";
  }

  // Add trees.
  for (let y = 3; y < WORLD_HEIGHT - 3; y += 2) {
    tiles[y][4] = "tree";
    tiles[y][34] = "tree";
  }

  // Small plaza patterns.
  for (let y = 12; y < 15; y++) {
    for (let x = 20; x < 23; x++) {
      tiles[y][x] = "path";
    }
  }

  // Houses.
  placeHouse(tiles, 10, 5);
  placeHouse(tiles, 22, 5);
  placeHouse(tiles, 18, 14);

  return { tiles, npcs };
}

function placeHouse(tiles, startX, startY) {
  for (let y = startY; y < startY + 4; y++) {
    for (let x = startX; x < startX + 5; x++) {
      tiles[y][x] = y === startY ? "roof" : "wall";
    }
  }
  tiles[startY + 3][startX + 2] = "path"; // door
}

const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", " "].includes(e.key)) {
    e.preventDefault();
  }
  if (e.key === "m" || e.key === "M") toggleMute();
  keys.add(e.key.toLowerCase());
  if (e.key === " " && state.dialog) advanceDialog();
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

function toggleMute() {
  muted = !muted;
  if (muted) {
    audioCtx.suspend();
  } else {
    audioCtx.resume();
    playTone(520, 0.06);
  }
}

function playTone(freq, duration) {
  if (muted) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.value = freq;
  osc.type = "triangle";
  gain.gain.value = 0.05;
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function getTileAt(px, py) {
  const x = Math.floor(px / TILE);
  const y = Math.floor(py / TILE);
  if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT) return "wall";
  return state.map[y][x];
}

function isWalkable(px, py, w, h) {
  const corners = [
    [px, py],
    [px + w, py],
    [px, py + h],
    [px + w, py + h],
  ];
  return corners.every(([cx, cy]) => {
    const tile = getTileAt(cx, cy);
    return tile !== "water" && tile !== "roof" && tile !== "wall" && tile !== "tree";
  });
}

function update() {
  const p = state.player;
  state.velocity.x = 0;
  state.velocity.y = 0;

  if (keys.has("w") || keys.has("arrowup")) state.velocity.y -= 1;
  if (keys.has("s") || keys.has("arrowdown")) state.velocity.y += 1;
  if (keys.has("a") || keys.has("arrowleft")) state.velocity.x -= 1;
  if (keys.has("d") || keys.has("arrowright")) state.velocity.x += 1;

  const len = Math.hypot(state.velocity.x, state.velocity.y) || 1;
  const dx = (state.velocity.x / len) * state.speed;
  const dy = (state.velocity.y / len) * state.speed;

  const nextX = clamp(p.x + dx, 0, WORLD_WIDTH * TILE - p.w);
  const nextY = clamp(p.y + dy, 0, WORLD_HEIGHT * TILE - p.h);

  if (isWalkable(nextX, p.y, p.w, p.h)) p.x = nextX;
  if (isWalkable(p.x, nextY, p.w, p.h)) p.y = nextY;

  if (!state.dialog && keys.has(" ")) tryTalk();
}

function tryTalk() {
  const p = state.player;
  const hit = state.npcs.find((npc) => {
    const dist = Math.hypot(npc.x - p.x, npc.y - p.y);
    return dist < TILE * 1.2;
  });
  if (hit) {
    state.dialog = { npc: hit, index: 0 };
    showDialog();
    playTone(660, 0.08);
  }
}

function showDialog() {
  const { npc, index } = state.dialog;
  dialogEl.classList.remove("hidden");
  dialogName.textContent = npc.name;
  dialogText.textContent = npc.dialog[index];
}

function advanceDialog() {
  const dialog = state.dialog;
  if (!dialog) return;
  dialog.index++;
  if (dialog.index >= dialog.npc.dialog.length) {
    state.dialog = null;
    dialogEl.classList.add("hidden");
    playTone(420, 0.05);
    return;
  }
  showDialog();
}

function drawTiles() {
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const tile = state.map[y][x];
      drawTile(tile, x * TILE, y * TILE);
    }
  }
}

function drawTile(type, x, y) {
  switch (type) {
    case "grass":
      ctx.fillStyle = colors.grass;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = colors.shadow;
      ctx.fillRect(x, y + TILE - 4, TILE, 4);
      break;
    case "path":
      ctx.fillStyle = colors.path;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
      break;
    case "water":
      ctx.fillStyle = colors.water;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#ffffff55";
      ctx.fillRect(x + 4, y + 4, TILE / 2, 6);
      break;
    case "tree":
      ctx.fillStyle = colors.tree;
      ctx.fillRect(x + 4, y, TILE - 8, TILE - 4);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(x + TILE / 2 - 2, y + TILE - 4, 4, 4);
      break;
    case "roof":
      ctx.fillStyle = colors.roof;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#c74e52";
      ctx.fillRect(x, y + TILE / 2, TILE, TILE / 2);
      break;
    case "wall":
      ctx.fillStyle = colors.wall;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
      break;
    default:
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, TILE, TILE);
  }
}

function drawNPCs() {
  state.npcs.forEach((npc) => {
    ctx.fillStyle = "#00000033";
    ctx.fillRect(npc.x, npc.y + npc.h - 2, npc.w, 4);
    ctx.fillStyle = npc.color;
    ctx.fillRect(npc.x, npc.y, 18, 20);
    ctx.fillStyle = "#f4f2e8";
    ctx.fillRect(npc.x + 4, npc.y + 4, 10, 6);
  });
}

function drawPlayer() {
  const p = state.player;
  ctx.fillStyle = "#00000033";
  ctx.fillRect(p.x, p.y + p.h - 2, p.w, 4);
  ctx.fillStyle = p.color;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = "#f7f5e8";
  ctx.fillRect(p.x + 4, p.y + 4, 8, 6);
  ctx.fillStyle = "#c74e52";
  ctx.fillRect(p.x + 4, p.y + 12, 8, 4);
}

function drawUI() {
  if (!state.dialog) return;
  const npc = state.dialog.npc;
  ctx.font = "12px Pixel, 'Press Start 2P', monospace";
  ctx.fillStyle = "#2f1f1b";
  ctx.fillText(`${npc.name}`, npc.x - 10, npc.y - 6);
}

function loop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  update();
  drawTiles();
  drawNPCs();
  drawPlayer();
  drawUI();
  requestAnimationFrame(loop);
}

loop();
