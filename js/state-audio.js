import * as THREE from 'three';

export const SAVE_KEY = 'cozy_island_3d_rpg_v2';

export const HATS_DEF = [
  { id: 'none', name: '不戴帽', emoji: '🙂', price: 0, color: 0xffffff },
  { id: 'cap', name: '草帽', emoji: '👒', price: 40, color: 0xf4d35e },
  { id: 'beret', name: '草莓貝雷帽', emoji: '🍓', price: 80, color: 0xff6b8b },
  { id: 'crown', name: '星星皇冠', emoji: '👑', price: 150, color: 0xffd166 }
];

export const TOOLS_DEF = [
  { id: 'none', name: '徒手', emoji: '✋', price: 0 },
  { id: 'axe', name: '木斧', emoji: '🪓', price: 60 },
  { id: 'big_axe', name: '精良斧頭', emoji: '🪚', price: 140 },
  { id: 'pickaxe', name: '十字鎬', emoji: '⛏️', price: 90 }
];

export const WINGS_DEF = [
  { id: 'none', name: '無翅膀', emoji: '🎒', price: 0, color: 0xffffff },
  { id: 'feather', name: '羽毛翅膀', emoji: '🪽', price: 120, color: 0xffffff },
  { id: 'starlight', name: '星光翅膀', emoji: '✨', price: 240, color: 0xffe066 }
];

export const RECIPES_DEF = [
  { id: 'bench', name: '原木長椅', emoji: '🪑', cost: { wood: 2 }, kind: 'bench' },
  { id: 'lantern', name: '石燈籠', emoji: '🏮', cost: { stone: 2 }, kind: 'lantern' },
  { id: 'pie', name: '蘋果派擺設', emoji: '🥧', cost: { apples: 2, wood: 1 }, kind: 'pie' }
];

export const PALETTES = [
  { id: 'meadow', name: '森友草地', grass: 0x8ed16f, path: 0xf2e2c4, sand: 0xf7e7b8, roof: 0xe07a5f },
  { id: 'sakura', name: '櫻花粉粉', grass: 0x9cd6a4, path: 0xf9e5ea, sand: 0xffe8d6, roof: 0xf28482 },
  { id: 'mint', name: '薄荷海風', grass: 0x74c69d, path: 0xe0fbfc, sand: 0xedf6f9, roof: 0x3d5a80 }
];

export const DEFAULT_STATE = {
  px: 0, pz: 4.5,
  scene: 'island',
  apples: 0, shells: 0, stars: 0,
  fishSmall: 0, fishSalmon: 0, fishStar: 0,
  wood: 0, stone: 0, bugs: 0,
  bells: 30,
  timeMode: 0,
  weather: 'clear',
  muted: false,
  ecoMode: false,
  questDuckDone: false,
  questDuckBugDone: false,
  questBunnyDone: false,
  questPenguinDone: false,
  questDinoDone: false,
  ownedHats: ['none'],
  equippedHat: 'none',
  ownedTools: ['none'],
  equippedTool: 'none',
  ownedWings: ['none'],
  equippedWing: 'none',
  paletteTheme: 'meadow',
  craftedItems: { bench: 0, lantern: 0, pie: 0 },
  placedItems: [],
  wishesMade: 0,
  dex: { fish: [], bugs: [], stars: [] }
};

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      craftedItems: { ...DEFAULT_STATE.craftedItems, ...(parsed.craftedItems || {}) },
      dex: { ...DEFAULT_STATE.dex, ...(parsed.dex || {}) },
      placedItems: Array.isArray(parsed.placedItems) ? parsed.placedItems : []
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {}
}

// Web Audio 音效
let audioCtx = null;
export function createSFX(getMuted) {
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  }
  function tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
    if (getMuted() || !audioCtx) return;
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
  return {
    ensureAudio,
    step: () => tone(210 + Math.random() * 40, 0.05, 'triangle', 0.03),
    jump: () => { tone(320, 0.12, 'sine', 0.06, 0); tone(520, 0.12, 'sine', 0.05, 0.05); },
    flap: () => tone(420, 0.08, 'triangle', 0.04),
    pick: () => { tone(580, 0.1, 'sine', 0.07, 0); tone(820, 0.14, 'sine', 0.06, 0.06); },
    rustle: () => tone(160 + Math.random() * 60, 0.09, 'sawtooth', 0.025),
    splash: () => tone(260, 0.18, 'sine', 0.06),
    cash: () => { tone(660, 0.1, 'triangle', 0.07, 0); tone(880, 0.12, 'triangle', 0.07, 0.07); tone(1180, 0.18, 'sine', 0.07, 0.14); }
  };
}

// 共享材質與貼圖
export const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

function makeWoodTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b98555'; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(84, 52, 26, 0.28)'; ctx.lineWidth = 2;
  for (let y = 0; y < 64; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(64, y); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFeltBumpMap() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 105 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export const feltBumpTex = makeFeltBumpMap();
export const sharedBarkMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.92 });

export function makeGlowTexture(hexColor = 'rgba(255, 214, 102, 1)') {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, hexColor);
  g.addColorStop(0.45, 'rgba(255, 214, 102, 0.35)');
  g.addColorStop(1, 'rgba(255, 214, 102, 0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export const glowTex = makeGlowTexture();

export function makeContactShadow(radius = 0.65) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(38, 28, 42, 0.45)');
  g.addColorStop(1, 'rgba(38, 28, 42, 0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.14;
  return m;
}

export function makeCreatureTexture(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const palettes = {
    duck:    { base: '#ffe169', belly: '#fff6cc', blush: '#ff8fab' },
    bunny:   { base: '#fff1e6', belly: '#ffffff', blush: '#ff9ebb' },
    fox:     { base: '#e87a48', belly: '#fff6ee', blush: '#ff8fa3' },
    penguin: { base: '#3d5a80', belly: '#f4f8fc', blush: '#ff99b8' },
    dino:    { base: '#6bc48d', belly: '#f4f2b8', blush: '#ff99ad' }
  };
  const pal = palettes[kind] || palettes.duck;
  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = pal.belly;
  ctx.beginPath(); ctx.ellipse(256, 345, 78, 96, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.blush; ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.ellipse(200, 256, 20, 12, 0, 0, Math.PI * 2); ctx.ellipse(312, 256, 20, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#241b15';
  [222, 290].forEach(ex => {
    ctx.beginPath(); ctx.ellipse(ex, 228, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 4, 223, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241b15';
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeCreature(kind) {
  const g = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(0.68, 28, 20);
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ map: makeCreatureTexture(kind), bumpMap: feltBumpTex, bumpScale: 0.02, roughness: 0.84 }));
  body.position.y = 0.62;
  body.rotation.y = -Math.PI / 2;
  body.castShadow = true;
  g.add(body);
  if (kind === 'duck') {
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.24), mat(0xf77f00));
    beak.position.set(0, 0.58, 0.68); g.add(beak);
  } else if (kind === 'bunny') {
    [-0.22, 0.22].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.62, 10), mat(0xfff1e6));
      ear.position.set(ex, 1.32, -0.05); g.add(ear);
    });
  } else if (kind === 'fox') {
    [-0.28, 0.28].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 6), mat(0xe87a48));
      ear.position.set(ex, 1.24, 0); g.add(ear);
    });
  } else if (kind === 'penguin') {
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 8), mat(0xf4a261));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.6, 0.72); g.add(beak);
  } else if (kind === 'dino') {
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), mat(0xf6d55c));
      sp.position.set(0, 1.15 - i * 0.22, -0.25 - i * 0.15); g.add(sp);
    }
  }
  return g;
}

export function buildCraftMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.58), sharedBarkMat);
    seat.position.y = 0.45; g.add(seat);
    [-0.65, 0.65].forEach(lx => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.5), sharedBarkMat);
      leg.position.set(lx, 0.22, 0); g.add(leg);
    });
  } else if (kind === 'lantern') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 6), mat(0x78909c));
    post.position.y = 0.55;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 0.9 }));
    glow.position.y = 1.25;
    g.add(post, glow);
  } else {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.1, 14), mat(0xffffff));
    plate.position.y = 0.12;
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.2, 14), mat(0xd48c46));
    pie.position.y = 0.24;
    g.add(plate, pie);
  }
  return g;
}

export function createPlayerRig() {
  const player = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 0.85, 10), mat(0xff9f68));
  body.position.y = 0.45; body.castShadow = true; player.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), mat(0xffe5cf));
  head.position.y = 1.15; head.castShadow = true; player.add(head);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mat(0x2b2118));
  eyeL.position.set(-0.16, 1.18, 0.4);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.16;
  player.add(eyeL, eyeR);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 1.56, 0);
  player.add(hatGroup);

  const wingLeftPivot = new THREE.Group(); wingLeftPivot.position.set(-0.34, 0.86, -0.22);
  const wingRightPivot = new THREE.Group(); wingRightPivot.position.set(0.34, 0.86, -0.22);
  const wingGeo = new THREE.BoxGeometry(0.95, 0.36, 0.08);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const wL = new THREE.Mesh(wingGeo, wingMat); wL.position.set(-0.48, 0, 0); wingLeftPivot.add(wL);
  const wR = new THREE.Mesh(wingGeo, wingMat); wR.position.set(0.48, 0, 0); wingRightPivot.add(wR);
  wingLeftPivot.visible = false; wingRightPivot.visible = false;
  player.add(wingLeftPivot, wingRightPivot);

  function applyHat(equippedHat) {
    hatGroup.clear();
    if (equippedHat === 'cap') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14), mat(0xf4d35e));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.24, 12), mat(0xe9c46a));
      top.position.y = 0.14; hatGroup.add(brim, top);
    } else if (equippedHat === 'beret') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 8), mat(0xff6b8b));
      b.scale.set(1.1, 0.45, 1.1); b.position.y = 0.08; hatGroup.add(b);
    } else if (equippedHat === 'crown') {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.28, 7), mat(0xffd166));
      c.position.y = 0.14; hatGroup.add(c);
    }
  }

  function applyWings(equippedWing) {
    const def = WINGS_DEF.find(w => w.id === equippedWing) || WINGS_DEF[0];
    const show = equippedWing !== 'none';
    wingLeftPivot.visible = show; wingRightPivot.visible = show;
    wingMat.color.setHex(def.color);
    wingMat.emissive.setHex(equippedWing === 'starlight' ? 0xffb703 : 0x000000);
    wingMat.emissiveIntensity = equippedWing === 'starlight' ? 0.55 : 0;
  }

  return { player, wingLeftPivot, wingRightPivot, applyHat, applyWings };
}
