import * as THREE from 'three';
import {
  loadState, saveState, createSFX, createPlayerRig,
  HATS_DEF, TOOLS_DEF, WINGS_DEF, RECIPES_DEF
} from './js/state-audio.js';
import {
  WORLD_SPEC,
  CHUNK_SIZE,
  clampToWorldBounds,
  isOverSkyIslandGround,
  resolveSkyGroundCollision,
  resolveVerticalLayerTransition,
  detectHorizontalBorderCross,
  getLayerDef,
  getChunkCoord
} from './js/world-layers.js';
import { createIslandScene } from './scenes/scene-island.js';
import { createHouseScene } from './scenes/scene-house.js';
import { createCaveScene } from './scenes/scene-cave.js';
import { createSkyScene } from './scenes/scene-sky.js';

const $ = (id) => document.getElementById(id);
const state = loadState();
const sfx = createSFX(() => state.muted);

function isUiOverlayOpen() {
  return Boolean(
    $('dialog-box')?.classList.contains('show') ||
    document.querySelector('.modal.show')
  );
}

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

let dialogCallback = null;
function showDialog(name, text, cb = null) {
  $('dialog-name').textContent = name;
  $('dialog-text').textContent = text;
  dialogCallback = cb;
  $('dialog-box').classList.add('show');
}
function closeDialog() {
  $('dialog-box').classList.remove('show');
  const cb = dialogCallback; dialogCallback = null;
  if (cb) cb();
}
$('dialog-close')?.addEventListener('click', (e) => { e.stopPropagation(); closeDialog(); });
$('dialog-box')?.addEventListener('click', () => closeDialog());
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => $(btn.dataset.close)?.classList.remove('show'));
});

// Renderer & Camera
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(state.ecoMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.domElement.style.touchAction = 'none';
$('app').appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 360);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Pinch-to-Zoom (mutex with joystick, buttons, modals, HUD)
const pinchPointers = new Map();
let lastPinchDist = null;
let cameraZoom = Number.isFinite(state.cameraZoom) ? state.cameraZoom : 1.0;

function isPinchBlockedTarget(target) {
  return Boolean(target?.closest?.('button, #joystick-touch-area, .modal, #dialog-box, .hud-top'));
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (isUiOverlayOpen() || isPinchBlockedTarget(e.target)) return;
  pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  lastPinchDist = null;
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!pinchPointers.has(e.pointerId)) return;
  pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinchPointers.size === 2) {
    const [a, b] = [...pinchPointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (lastPinchDist && dist > 1) {
      const ratio = dist / lastPinchDist;
      const layerMaxZoom = getLayerDef(state.scene).maxZoom || 1.8;
      cameraZoom = THREE.MathUtils.clamp(cameraZoom / ratio, 0.65, layerMaxZoom);
      state.cameraZoom = cameraZoom;
    }
    lastPinchDist = dist;
  }
});

function clearPinch(e) {
  pinchPointers.delete(e.pointerId);
  if (pinchPointers.size < 2) lastPinchDist = null;
}
renderer.domElement.addEventListener('pointerup', clearPinch);
renderer.domElement.addEventListener('pointercancel', clearPinch);

// Player Rig
const { player, wingLeftPivot, wingRightPivot, applyHat, applyWings } = createPlayerRig();
applyHat(state.equippedHat);
applyWings(state.equippedWing);

// Particle bursts (shared geometry, proper material disposal)
const burstGeo = new THREE.SphereGeometry(0.12, 6, 6);
const bursts = [];
function spawnBurst(x, y, z, count = 8) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    const m = new THREE.Mesh(burstGeo, mat);
    m.position.set(x, y, z);
    activeScene?.scene.add(m);
    bursts.push({ m, mat, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.65 });
  }
}

function unlockDex(cat, id, label) {
  if (!state.dex[cat]) state.dex[cat] = [];
  if (!state.dex[cat].includes(id)) {
    state.dex[cat].push(id);
    showToast(`📖 圖鑑解鎖：${label}`);
  }
}

function updateUI() {
  $('ui-scene-name').textContent = activeScene?.displayName || getLayerDef(state.scene).displayName || '🏝️ 主島';
  $('ui-apple').textContent = state.apples;
  $('ui-shell').textContent = state.shells;
  $('ui-star').textContent = state.stars;
  $('ui-fish').textContent = state.fishSmall + state.fishSalmon + state.fishStar;
  $('ui-wood').textContent = state.wood;
  $('ui-stone').textContent = state.stone;
  $('ui-bug').textContent = state.bugs;
  $('ui-bells').textContent = state.bells;
  if ($('shop-bells')) $('shop-bells').textContent = state.bells;
  const tool = TOOLS_DEF.find(t => t.id === state.equippedTool) || TOOLS_DEF[0];
  $('ui-tool-badge').textContent = tool.emoji;
  $('btn-time').textContent = ['☀️', '🌅', '🌙'][state.timeMode % 3];
  $('btn-weather').textContent = state.weather === 'rain' ? '🌧️' : '🌤️';
  $('btn-sound').textContent = state.muted ? '🔇' : '🔊';
  $('btn-fly').classList.toggle('unlocked', state.equippedWing !== 'none' && (state.scene === 'island' || state.scene === 'sky'));
}

// Scene & Layer switching (vertical + horizontal ready)
const registry = { island: createIslandScene, house: createHouseScene, cave: createCaveScene, sky: createSkyScene };
let activeScene = null;
let transitioning = false;
let layerCooldown = 0;
let prefetchedLayer = null;
let skyBonkToastCooldown = 0;
let skyGrounded = false;

function syncPlayerPosToState() {
  if (!player) return;
  state.px = Math.round(player.position.x * 100) / 100;
  state.py = Math.round(player.position.y * 100) / 100;
  state.pz = Math.round(player.position.z * 100) / 100;
  const chunk = getChunkCoord(player.position.x, player.position.z, CHUNK_SIZE);
  state.chunkX = chunk.cx;
  state.chunkZ = chunk.cz;
}

function setCloudTransitionOverlay(opacity, color = '#dce6ee') {
  const overlay = $('fade-overlay');
  if (!overlay) return;
  const clamped = THREE.MathUtils.clamp(opacity, 0, 1);
  overlay.style.background = color;
  overlay.style.opacity = String(clamped);
  overlay.classList.toggle('show', clamped > 0.02);
}

function disposeSceneIfSupported(sceneObj) {
  if (!sceneObj) return;
  if (typeof sceneObj.dispose === 'function') {
    sceneObj.dispose();
  }
}

async function switchScene(targetId, spawnPos, label = '切換場景中...', options = {}) {
  if (transitioning) return;
  transitioning = true;

  const prevScene = activeScene;
  if (prevScene) {
    syncPlayerPosToState();
    saveState(state);
  }

  const preserveFlight = Boolean(options.preserveFlight);
  if (targetId !== 'island' && targetId !== 'sky' && isFlying) stopFlying(false);

  const fadeColor = options.fadeColor || getLayerDef(targetId).fadeColor || '#dce6ee';
  setCloudTransitionOverlay(1, fadeColor);
  await new Promise(r => setTimeout(r, options.fastFade ? 140 : 220));

  if (prevScene && prevScene.scene.children.includes(player)) prevScene.scene.remove(player);
  disposeSceneIfSupported(prevScene);

  const ctx = {
    state,
    switchScene,
    showDialog,
    openShop,
    showToast,
    updateUI,
    saveState: () => { syncPlayerPosToState(); saveState(state); },
    sfx,
    spawnBurst,
    unlockDex,
    worldSpec: WORLD_SPEC
  };
  activeScene = registry[targetId](ctx);
  state.scene = targetId;
  skyGrounded = false;

  const safePos = clampToWorldBounds(spawnPos.clone(), WORLD_SPEC.bounds);
  player.position.copy(safePos);
  activeScene.scene.add(player);

  if (preserveFlight && (targetId === 'island' || targetId === 'sky') && state.equippedWing !== 'none') {
    startFlying(true);
  }

  syncPlayerPosToState();
  saveState(state);
  updateUI();
  layerCooldown = WORLD_SPEC.layers.cooldownSec;

  await new Promise(r => setTimeout(r, options.fastFade ? 90 : 140));
  setCloudTransitionOverlay(0, fadeColor);
  transitioning = false;
}

async function handleVerticalLayerSwitch(targetSceneId) {
  const keepFlight = isFlying;
  const nextPos = player.position.clone();
  const layers = WORLD_SPEC.layers;

  if (targetSceneId === 'sky') {
    const enterY = layers.islandToSkyEnterY ?? 102;
    nextPos.y = Math.max(enterY + 2, Math.min(115, nextPos.y));
  } else if (targetSceneId === 'island' && state.scene === 'sky') {
    const exitY = layers.skyToIslandExitY ?? 96;
    nextPos.y = Math.min(exitY - 2, Math.max(70, nextPos.y));
  } else if (targetSceneId === 'cave') {
    nextPos.y = -8;
  } else if (targetSceneId === 'island' && state.scene === 'cave') {
    nextPos.y = 0.2;
  }

  clampToWorldBounds(nextPos, WORLD_SPEC.bounds);
  await switchScene(targetSceneId, nextPos, '穿過厚雲層中...', {
    preserveFlight: keepFlight,
    fastFade: true,
    fadeColor: targetSceneId === 'sky' ? '#dce6ee' : getLayerDef(targetId).fadeColor
  });
}

// Bag / Shop / Craft / Dex
function openBag() {
  $('bag-items').innerHTML = [
    ['🍎 蘋果', state.apples], ['🐚 貝殼', state.shells], ['✨ 星星', state.stars],
    ['🐟 小魚', state.fishSmall], ['🐠 鮭魚', state.fishSalmon], ['🌟 海星', state.fishStar],
    ['🪵 木頭', state.wood], ['🪨 石頭', state.stone], ['🦋 昆蟲', state.bugs]
  ].map(([k, v]) => `<div class="slot-card"><span>${k}</span><span>${v}</span></div>`).join('');

  $('bag-hats').innerHTML = HATS_DEF.filter(h => state.ownedHats.includes(h.id)).map(h =>
    `<button class="pill-btn ${state.equippedHat === h.id ? 'active' : 'secondary'}" data-hat="${h.id}">${h.emoji} ${h.name}</button>`
  ).join('');
  $('bag-hats').querySelectorAll('[data-hat]').forEach(b => b.addEventListener('click', () => {
    state.equippedHat = b.dataset.hat; applyHat(state.equippedHat); saveState(state); sfx.pick(); openBag();
  }));

  $('bag-tools').innerHTML = TOOLS_DEF.filter(t => state.ownedTools.includes(t.id)).map(t =>
    `<button class="pill-btn ${state.equippedTool === t.id ? 'active' : 'secondary'}" data-tool="${t.id}">${t.emoji} ${t.name}</button>`
  ).join('');
  $('bag-tools').querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => {
    state.equippedTool = b.dataset.tool; saveState(state); updateUI(); sfx.pick(); openBag();
  }));

  $('bag-wings').innerHTML = WINGS_DEF.filter(w => state.ownedWings.includes(w.id)).map(w =>
    `<button class="pill-btn ${state.equippedWing === w.id ? 'active' : 'secondary'}" data-wing="${w.id}">${w.emoji} ${w.name}</button>`
  ).join('');
  $('bag-wings').querySelectorAll('[data-wing]').forEach(b => b.addEventListener('click', () => {
    state.equippedWing = b.dataset.wing;
    if (state.equippedWing === 'none' && isFlying) stopFlying(true);
    applyWings(state.equippedWing); saveState(state); updateUI(); sfx.pick(); openBag();
  }));
  $('bag-modal').classList.add('show');
}

function openShop() {
  const renderList = (elId, def, ownedKey, equipKey, applyFn) => {
    const el = $(elId);
    el.innerHTML = def.filter(x => x.id !== 'none').map(x => {
      const owned = state[ownedKey].includes(x.id);
      return `<div class="shop-row"><span>${x.emoji} ${x.name}</span>${owned ? '<button class="pill-btn secondary" disabled>已擁有</button>' : `<button class="pill-btn" data-id="${x.id}">💰 ${x.price}</button>`}</div>`;
    }).join('');
    el.querySelectorAll('[data-id]').forEach(btn => btn.addEventListener('click', () => {
      const item = def.find(x => x.id === btn.dataset.id);
      if (!item || state.bells < item.price) return showToast('鈴錢不夠！');
      state.bells -= item.price; state[ownedKey].push(item.id); state[equipKey] = item.id;
      applyFn(item.id); saveState(state); updateUI(); sfx.cash(); openShop();
    }));
  };
  renderList('shop-hats-list', HATS_DEF, 'ownedHats', 'equippedHat', applyHat);
  renderList('shop-tools-list', TOOLS_DEF, 'ownedTools', 'equippedTool', () => {});
  renderList('shop-wings-list', WINGS_DEF, 'ownedWings', 'equippedWing', applyWings);
  $('shop-modal').classList.add('show');
}

$('btn-sell-all')?.addEventListener('click', () => {
  const total = state.apples * 10 + state.shells * 12 + state.stars * 25 + state.fishSmall * 15 + state.fishSalmon * 30 + state.fishStar * 50 + state.wood * 12 + state.stone * 14 + state.bugs * 20;
  if (!total) return showToast('背包裡沒有可賣的東西！');
  state.apples = state.shells = state.stars = state.fishSmall = state.fishSalmon = state.fishStar = state.wood = state.stone = state.bugs = 0;
  state.bells += total; saveState(state); updateUI(); sfx.cash(); showToast(`全部賣出，獲得 💰 ${total} 鈴錢！`);
});

function openCraft() {
  $('craft-list').innerHTML = RECIPES_DEF.map(r => {
    const costStr = Object.entries(r.cost).map(([k, v]) => `${k}:${v}`).join(' ');
    const owned = state.craftedItems[r.kind] || 0;
    return `<div class="shop-row"><span>${r.emoji} ${r.name} (庫存:${owned})</span><div style="display:flex;gap:6px;"><button class="pill-btn" data-craft="${r.kind}">${costStr}</button><button class="pill-btn secondary" data-place="${r.kind}">放置</button></div></div>`;
  }).join('');
  $('craft-list').querySelectorAll('[data-craft]').forEach(btn => btn.addEventListener('click', () => {
    const rec = RECIPES_DEF.find(x => x.kind === btn.dataset.craft);
    for (const [k, v] of Object.entries(rec.cost)) if ((state[k] || 0) < v) return showToast('材料不足！');
    for (const [k, v] of Object.entries(rec.cost)) state[k] -= v;
    state.craftedItems[rec.kind] = (state.craftedItems[rec.kind] || 0) + 1;
    saveState(state); updateUI(); sfx.pick(); openCraft();
  }));
  $('craft-list').querySelectorAll('[data-place]').forEach(btn => btn.addEventListener('click', () => {
    const kind = btn.dataset.place;
    if ((state.craftedItems[kind] || 0) <= 0) return showToast('先合成再放置！');
    state.craftedItems[kind]--;
    state.placedItems.push({ scene: state.scene, type: kind, x: player.position.x, z: player.position.z - 1.2 });
    activeScene?.rebuildPlacedItems?.(); saveState(state); updateUI(); openCraft(); showToast('已放置到腳邊！');
  }));
  $('placed-count').textContent = state.placedItems.length;
  $('craft-modal').classList.add('show');
}

function openDex() {
  $('dex-wishes').textContent = state.wishesMade || 0;
  const fill = (id, list) => { $(id).innerHTML = (list && list.length ? list : ['尚未解鎖']).map(x => `<div class="slot-card">${x}</div>`).join(''); };
  fill('dex-fish', state.dex.fish); fill('dex-bugs', state.dex.bugs); fill('dex-stars', state.dex.stars);
  $('dex-modal').classList.add('show');
}

// Input & Flight
const keys = {};
window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyE' || e.code === 'Enter') triggerInteract(); if (e.code === 'Space') triggerJump(); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

const joyTouchArea = $('joystick-touch-area'), joyZone = $('joystick-zone'), joyKnob = $('joystick-knob');
let joyVec = { x: 0, y: 0 }, joyPointerId = null, joyOrigin = { x: 0, y: 0 }, joyEnabled = true;
function updateJoystick(cx, cy) {
  const maxR = 42; let dx = cx - joyOrigin.x, dy = cy - joyOrigin.y, d = Math.hypot(dx, dy);
  if (d < 6) { joyKnob.style.transform = 'translate(0,0)'; joyVec.x = joyVec.y = 0; return; }
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joyKnob.style.transform = `translate(${dx}px,${dy}px)`; joyVec.x = dx / maxR; joyVec.y = dy / maxR;
}
joyTouchArea?.addEventListener('pointerdown', (e) => {
  if (!joyEnabled || isUiOverlayOpen()) return;
  joyPointerId = e.pointerId; joyTouchArea.setPointerCapture(e.pointerId); sfx.ensureAudio();
  joyOrigin = { x: e.clientX, y: e.clientY }; joyZone.classList.add('active'); updateJoystick(e.clientX, e.clientY);
});
joyTouchArea?.addEventListener('pointermove', (e) => { if (e.pointerId === joyPointerId) updateJoystick(e.clientX, e.clientY); });
const resetJoy = (e) => { if (e.pointerId === joyPointerId) { joyPointerId = null; joyVec.x = joyVec.y = 0; joyKnob.style.transform = 'translate(0,0)'; joyZone.classList.remove('active'); } };
joyTouchArea?.addEventListener('pointerup', resetJoy); joyTouchArea?.addEventListener('pointercancel', resetJoy);

let vy = 0, onGround = true, isFlying = false, holdAscend = false, holdDescend = false;

function setFlightUiState(flying) {
  $('btn-fly')?.classList.toggle('flying', flying);
  if ($('btn-fly')) $('btn-fly').textContent = flying ? '降' : '飛';
  if ($('btn-jump')) $('btn-jump').style.display = flying ? 'none' : 'flex';
  $('fly-alt-stack')?.classList.toggle('show', flying);
  $('flight-badge')?.classList.toggle('show', flying);
}

function getCurrentGroundSurfaceY(sceneId, skySpec) {
  if (sceneId === 'sky') {
    return skySpec?.surfaceY ?? WORLD_SPEC.layers?.skyFloorSurfaceY ?? 120;
  }
  return activeScene?.floorY ?? 0.12;
}

function startFlying(silent = false) {
  if ((state.scene !== 'island' && state.scene !== 'sky') || state.equippedWing === 'none') return;
  isFlying = true; onGround = false; vy = 0;
  setFlightUiState(true);
  if (!silent) sfx.flap();
  const baseFloor = getCurrentGroundSurfaceY(state.scene, activeScene?.skyFloorSpec || activeScene?.skyFloor || null);
  if (player.position.y < baseFloor + 1.4) player.position.y = baseFloor + 1.8;
}

function stopFlying(forceLand = false) {
  isFlying = false; holdAscend = holdDescend = false;
  setFlightUiState(false);
  if (forceLand) {
    const skySpec = state.scene === 'sky' ? (activeScene?.skyFloorSpec || activeScene?.skyFloor || null) : null;
    player.position.y = getCurrentGroundSurfaceY(state.scene, skySpec);
    vy = 0;
    onGround = true;
  }
}

function landOnSkySurface(surfaceY) {
  player.position.y = surfaceY;
  vy = 0;
  onGround = true;
  holdAscend = false;
  holdDescend = false;
  if (isFlying) {
    isFlying = false;
    setFlightUiState(false);
  }
}

function triggerJump() { if (isFlying) { holdAscend = true; return; } if (onGround) { vy = 6.2; onGround = false; sfx.jump(); } }

$('btn-fly')?.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.ensureAudio(); isFlying ? stopFlying(false) : startFlying(false); });
$('btn-jump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.ensureAudio(); triggerJump(); });
$('btn-ascend')?.addEventListener('pointerdown', (e) => { e.preventDefault(); holdAscend = true; });
$('btn-ascend')?.addEventListener('pointerup', () => { holdAscend = false; });
$('btn-descend')?.addEventListener('pointerdown', (e) => { e.preventDefault(); holdDescend = true; });
$('btn-descend')?.addEventListener('pointerup', () => { holdDescend = false; });
$('btn-interact')?.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.ensureAudio(); triggerInteract(); });

// Top buttons
$('btn-craft')?.addEventListener('click', openCraft);
$('btn-dex')?.addEventListener('click', openDex);
$('btn-palette')?.addEventListener('click', () => {
  const order = ['meadow', 'sakura', 'mint'];
  const next = order[(order.indexOf(state.paletteTheme) + 1) % order.length];
  activeScene?.applyPalette?.(next);
});
$('btn-clear-placed')?.addEventListener('click', () => {
  state.placedItems.forEach(it => { state.craftedItems[it.type] = (state.craftedItems[it.type] || 0) + 1; });
  state.placedItems = []; activeScene?.rebuildPlacedItems?.(); saveState(state); updateUI(); openCraft();
});
$('btn-bag')?.addEventListener('click', openBag);
$('ui-tool-badge')?.addEventListener('click', openBag);
$('btn-time')?.addEventListener('click', () => { state.timeMode = (state.timeMode + 1) % 3; activeScene?.applyTimePreset?.(); saveState(state); updateUI(); });
$('btn-weather')?.addEventListener('click', () => { state.weather = state.weather === 'clear' ? 'rain' : 'clear'; saveState(state); updateUI(); showToast(state.weather === 'rain' ? '🌧️ 微雨' : '🌤️ 放晴'); });
$('btn-quality')?.addEventListener('click', () => { state.ecoMode = !state.ecoMode; renderer.setPixelRatio(state.ecoMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5)); saveState(state); showToast(state.ecoMode ? '🔋 省電模式' : '✨ 精緻模式'); });
$('btn-sound')?.addEventListener('click', () => { state.muted = !state.muted; saveState(state); updateUI(); });
$('btn-joy-toggle')?.addEventListener('click', () => { joyEnabled = !joyEnabled; joyZone.style.display = joyEnabled ? 'flex' : 'none'; });
$('btn-help')?.addEventListener('click', () => $('help-modal').classList.add('show'));
$('btn-reset')?.addEventListener('click', () => { if (confirm('確定重置存檔？')) { localStorage.clear(); location.reload(); } });

// Main loop
const clock = new THREE.Clock();
const desiredCamPos = new THREE.Vector3();
const scaledOffset = new THREE.Vector3();

function updateCloudBandOverlay(sceneId, y) {
  const layers = WORLD_SPEC.layers || {};
  const islandFogStartY = layers.islandFogStartY ?? 85;
  const switchY = layers.layerSwitchY ?? 100;
  const skyFogEndY = layers.skyFogEndY ?? 112;

  if (sceneId === 'island') {
    if (y >= islandFogStartY) {
      const t = THREE.MathUtils.clamp((y - islandFogStartY) / Math.max(1, switchY - islandFogStartY), 0, 1);
      setCloudTransitionOverlay(t * 0.92, '#dce6ee');
      if (t >= 0.45 && prefetchedLayer !== 'sky') {
        prefetchedLayer = 'sky';
      }
      return;
    }
    prefetchedLayer = null;
    setCloudTransitionOverlay(0, '#dce6ee');
    return;
  }

  if (sceneId === 'sky') {
    if (y <= skyFogEndY) {
      const t = THREE.MathUtils.clamp(1 - (y - switchY) / Math.max(1, skyFogEndY - switchY), 0, 1);
      setCloudTransitionOverlay(t * 0.85, '#dce6ee');
      return;
    }
    setCloudTransitionOverlay(0, '#dce6ee');
    return;
  }

  setCloudTransitionOverlay(0, getLayerDef(sceneId).fadeColor);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  if (layerCooldown > 0) layerCooldown = Math.max(0, layerCooldown - dt);
  if (skyBonkToastCooldown > 0) skyBonkToastCooldown = Math.max(0, skyBonkToastCooldown - dt);

  if (activeScene && !transitioning) {
    let mx = joyVec.x, mz = joyVec.y;
    if (!isUiOverlayOpen()) {
      if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
      if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
    }
    const len = Math.hypot(mx, mz);
    if (len > 0.01) {
      mx /= Math.max(len, 1); mz /= Math.max(len, 1);
      const speed = isFlying ? 9.5 : 6.2;
      player.position.x += mx * speed * dt;
      player.position.z += mz * speed * dt;
      player.rotation.y = Math.atan2(mx, mz);
    }

    if (activeScene.boundsBox) {
      player.position.x = THREE.MathUtils.clamp(player.position.x, -activeScene.boundsBox.x, activeScene.boundsBox.x);
      player.position.z = THREE.MathUtils.clamp(player.position.z, -activeScene.boundsBox.z, activeScene.boundsBox.z);
    } else if (activeScene.boundsRadius) {
      const r = isFlying ? activeScene.boundsRadius + 14 : activeScene.boundsRadius;
      const d = Math.hypot(player.position.x, player.position.z);
      if (d > r) {
        const borderCross = detectHorizontalBorderCross(player.position.x, player.position.z, r);
        if (borderCross && typeof activeScene.onHorizontalBorderCross === 'function') {
          activeScene.onHorizontalBorderCross(borderCross, player);
        }
        player.position.x = (player.position.x / d) * r;
        player.position.z = (player.position.z / d) * r;
      }
    } else {
      clampToWorldBounds(player.position, WORLD_SPEC.bounds);
    }

    const prevY = player.position.y;
    const skySpec = state.scene === 'sky' ? (activeScene.skyFloorSpec || activeScene.skyFloor || null) : null;
    const skySurfaceY = skySpec?.surfaceY ?? WORLD_SPEC.layers?.skyFloorSurfaceY ?? 120;
    const overSkyGround = state.scene === 'sky'
      ? isOverSkyIslandGround(player.position.x, player.position.z, skySpec)
      : false;

    if (isFlying) {
      const maxFlyY = WORLD_SPEC.bounds?.maxY ?? 195;
      const minFlyY = state.scene === 'sky' ? (WORLD_SPEC.layers?.layerSwitchY ?? 100) : (WORLD_SPEC.bounds?.minY ?? -15);
      if (holdAscend) player.position.y = Math.min(maxFlyY, player.position.y + 8.5 * dt);
      if (holdDescend) player.position.y = Math.max(minFlyY, player.position.y - 8.5 * dt);

      if (state.scene === 'sky') {
        const col = resolveSkyGroundCollision(player.position, prevY, vy, skySpec);
        player.position.y = col.y;
        vy = col.vy;

        if (col.blockedFromBelow) {
          holdAscend = false;
          if (skyBonkToastCooldown <= 0) {
            skyBonkToastCooldown = 1.6;
            showToast('☁️ 空島地面擋住了！請飛到非地面空隙區再上下穿行');
          }
        }

        if (col.grounded || (overSkyGround && holdDescend && player.position.y <= skySurfaceY + 0.35)) {
          landOnSkySurface(col.surfaceY ?? skySurfaceY);
        } else {
          onGround = false;
        }
      }

      if ($('ui-alt')) {
        const baseFloor = getCurrentGroundSurfaceY(state.scene, skySpec);
        $('ui-alt').textContent = Math.max(0, Math.round((player.position.y - baseFloor) * 10) / 10);
      }
      if ($('flight-badge')) {
        const zoneTag = state.scene === 'sky'
          ? (overSkyGround ? '島面區' : '穿行空隙')
          : '';
        $('flight-badge').textContent = `🕊️ 飛行中 高度 ${Math.max(0, player.position.y).toFixed(1)}m${zoneTag ? ` · ${zoneTag}` : ''}`;
      }
      if (wingLeftPivot && wingRightPivot) {
        wingLeftPivot.rotation.y = Math.sin(elapsed * 16) * 0.45;
        wingRightPivot.rotation.y = -Math.sin(elapsed * 16) * 0.45;
      }
    } else {
      vy -= 16 * dt;
      player.position.y += vy * dt;

      if (state.scene === 'sky') {
        const col = resolveSkyGroundCollision(player.position, prevY, vy, skySpec);
        player.position.y = col.y;
        vy = col.vy;
        if (col.grounded) {
          onGround = true;
        } else if (!overSkyGround) {
          onGround = false;
        }
      } else {
        const floorY = activeScene.floorY ?? 0.12;
        if (player.position.y <= floorY) { player.position.y = floorY; vy = 0; onGround = true; }
      }
    }

    updateCloudBandOverlay(state.scene, player.position.y);

    if (layerCooldown <= 0) {
      const nextLayer = resolveVerticalLayerTransition(state.scene, player.position.y, isFlying);
      if (nextLayer) {
        handleVerticalLayerSwitch(nextLayer.targetSceneId);
      }
    }

    const target = activeScene.getNearestTarget?.(player);
    const hint = $('hint-pill');
    if (target) { hint.textContent = target.label; hint.classList.add('show'); } else hint.classList.remove('show');

    const dialogOpen = $('dialog-box').classList.contains('show');
    $('btn-interact').textContent = dialogOpen ? '確定' : '互動';
    const sBreathe = Math.sin(elapsed * 4.2) * 0.055;
    const sy = Math.max(0.76, Math.min(1.26, 1 + (onGround ? (len > 0.1 ? Math.sin(elapsed * 15) * 0.09 : sBreathe) : (vy > 0 ? 0.14 : -0.08))));
    const sxz = 1 / Math.sqrt(sy);
    player.scale.set(sxz, sy, sxz);
    if (dt > 0.036 && renderer.getPixelRatio() > 0.85) { renderer.setPixelRatio(Math.max(0.85, renderer.getPixelRatio() - 0.1 * dt)); }
    activeScene.update?.(dt, elapsed, player);

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.life -= dt; b.vy -= 9 * dt;
      b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
      if (b.life <= 0) {
        activeScene.scene.remove(b.m);
        b.mat.dispose();
        bursts.splice(i, 1);
      }
    }

    const offset = activeScene.camOffset || new THREE.Vector3(0, 10, 13);
    scaledOffset.copy(offset).multiplyScalar(cameraZoom);
    desiredCamPos.copy(player.position).add(scaledOffset);
    camera.position.lerp(desiredCamPos, 0.12);
    camera.lookAt(player.position.x, player.position.y + 0.9, player.position.z);
    renderer.render(activeScene.scene, camera);
  }
}

updateUI();
const initialScene = state.scene || 'island';
const initialPos = new THREE.Vector3(
  state.px || 0,
  Number.isFinite(state.py) ? state.py : (initialScene === 'sky' ? 120.12 : 0.16),
  state.pz || 4.5
);
switchScene(initialScene, initialPos, '載入森友小島中...');
animate();
