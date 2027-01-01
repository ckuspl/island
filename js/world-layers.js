// 統一分層表與水平區塊設定（垂直 + 水平無縫切換共用）

export const WORLD_SPEC = {
  bounds: {
    shape: 'box',
    halfSize: 24,
    margin: 1.2,
    floorY: 0.05,
    chunkSize: 60
  },
  layers: {
    islandToSkyEnterY: 30,
    skyToIslandExitY: 22,
    islandToCaveExitY: -6,
    caveToIslandEnterY: -3,
    cloudOpaqueStartY: 22,
    cloudOpaqueEndY: 30,
    skyFogFadeStartY: 30,
    cooldownSec: 1.4
  },
  skyFloor: {
    // 空島地面碰撞區：有空島地面的區域不可直接穿過（需在非地面空隙區上下穿行）
    surfaceY: 0.12,
    halfThickness: 1.2,
    solidRadius: 13.5,
    // 預留非地面可上下穿行範圍（例如環形空隙或指定穿行通道）
    passThroughMinRadius: 13.5,
    passThroughMaxRadius: 23.5,
    passThroughZones: [
      // 若要指定特定穿行洞口，可填 { x, z, radius }；留空則以 solidRadius 外的環形空隙作為穿行區
    ]
  }
};

export const LAYER_DEFS = [
  {
    id: 'cave',
    sceneId: 'cave',
    displayName: '🪨 地下洞窟',
    baseY: -24,
    enterMaxY: -6,
    exitMaxY: -3,
    fogColor: 0x1b2230,
    fogDensity: 0.045,
    fadeColor: '#1b2230',
    camOffset: { x: 0, y: 7.5, z: 10.5 },
    maxZoom: 1.25
  },
  {
    id: 'island',
    sceneId: 'island',
    displayName: '🏝️ 主島',
    baseY: 0,
    minY: -6,
    maxY: 30,
    enterMinY: -3,
    enterMaxY: 26,
    fogColor: 0xbfe8f5,
    fogDensity: 0.012,
    fadeColor: '#eef8fc',
    camOffset: { x: 0, y: 10, z: 13 },
    maxZoom: 1.8
  },
  {
    id: 'sky',
    sceneId: 'sky',
    displayName: '☁️ 空島層',
    baseY: 42,
    enterMinY: 30,
    exitMinY: 22,
    fogColor: 0xdff3ff,
    fogDensity: 0.01,
    fadeColor: '#f2f9ff',
    camOffset: { x: 0, y: 11.5, z: 15 },
    maxZoom: 1.9
  },
  {
    id: 'house',
    sceneId: 'house',
    displayName: '🏠 小屋',
    baseY: 0,
    fogColor: 0xf5efe6,
    fogDensity: 0.01,
    fadeColor: '#f5efe6',
    camOffset: { x: 0, y: 8.5, z: 11 },
    maxZoom: 1.5
  }
];

export const CHUNK_SIZE = 60;

export function getChunkCoord(x, z, chunkSize = CHUNK_SIZE) {
  return {
    cx: Math.floor(x / chunkSize),
    cz: Math.floor(z / chunkSize)
  };
}

export function getChunkKey(cx, cz, layerId = 'island') {
  return `${layerId}:${cx},${cz}`;
}

export function clampToWorldBounds(pos, spec = WORLD_SPEC.bounds) {
  const limit = spec.halfSize - spec.margin;
  pos.x = Math.max(-limit, Math.min(limit, pos.x));
  pos.z = Math.max(-limit, Math.min(limit, pos.z));
  return pos;
}

/**
 * 判斷座標是否落在空島實體地面範圍內（支援 scene-sky 自訂碰撞設定）
 * @param {number} x
 * @param {number} z
 * @param {object | null} skySpec
 * @returns {boolean}
 */
export function isOverSkyIslandGround(x, z, skySpec = null) {
  const spec = { ...WORLD_SPEC.skyFloor, ...(skySpec || {}) };
  const zones = Array.isArray(spec.passThroughZones) ? spec.passThroughZones : [];
  for (const zone of zones) {
    if (!zone) continue;
    const dx = x - (zone.x || 0);
    const dz = z - (zone.z || 0);
    if (Math.hypot(dx, dz) <= (zone.radius || 0)) {
      return false;
    }
  }

  if (Array.isArray(spec.islands) && spec.islands.length > 0) {
    for (const isl of spec.islands) {
      if (!isl) continue;
      const dx = x - (isl.x || 0);
      const dz = z - (isl.z || 0);
      const r = isl.radius ?? spec.solidRadius;
      if (Math.hypot(dx, dz) <= r) {
        return true;
      }
    }
    return false;
  }

  const dist = Math.hypot(x, z);
  return dist <= spec.solidRadius;
}

/**
 * 解決空島單向／實體地面碰撞：
 * - 若在空島地面範圍內，從下方飛上來會頂住地面無法穿過；站在上方時則成為實體地面。
 * - 若在非空島地面範圍（空隙／穿行區），允許上下穿行。
 * @param {THREE.Vector3} pos
 * @param {number} prevY
 * @param {number} vy
 * @param {object | null} skySpec
 * @returns {{ y: number, vy: number, grounded: boolean, blockedFromBelow: boolean }}
 */
export function resolveSkyGroundCollision(pos, prevY, vy, skySpec = null) {
  const spec = { ...WORLD_SPEC.skyFloor, ...(skySpec || {}) };
  const surfaceY = spec.surfaceY ?? 0.12;
  const bottomY = surfaceY - (spec.halfThickness ?? 1.2);
  const onGroundFootprint = isOverSkyIslandGround(pos.x, pos.z, spec);

  if (!onGroundFootprint) {
    return { y: pos.y, vy, grounded: false, blockedFromBelow: false };
  }

  // 從下方往上飛撞到空島底面：擋住並彈回底面下方
  if (prevY < bottomY && pos.y >= bottomY) {
    return {
      y: bottomY - 0.05,
      vy: vy > 0 ? 0 : vy,
      grounded: false,
      blockedFromBelow: true
    };
  }

  // 已在地面上方或從上方降落：站在空島地面上
  if (pos.y <= surfaceY && prevY >= bottomY - 0.05) {
    return {
      y: surfaceY,
      vy: vy < 0 ? 0 : vy,
      grounded: true,
      blockedFromBelow: false
    };
  }

  return { y: pos.y, vy, grounded: false, blockedFromBelow: false };
}

/**
 * 依目前場景與高度決定下一個應切換的層級（含進出緩衝區防抖動）
 * @param {string} currentSceneId
 * @param {number} playerY
 * @param {boolean} isFlying
 * @returns {{ targetSceneId: string, reason: 'vertical' } | null}
 */
export function resolveVerticalLayerTransition(currentSceneId, playerY, isFlying) {
  if (currentSceneId === 'house') return null;

  if (currentSceneId === 'island') {
    if (isFlying && playerY >= WORLD_SPEC.layers.islandToSkyEnterY) {
      return { targetSceneId: 'sky', reason: 'vertical' };
    }
    if (playerY <= WORLD_SPEC.layers.islandToCaveExitY) {
      return { targetSceneId: 'cave', reason: 'vertical' };
    }
  } else if (currentSceneId === 'sky') {
    if (playerY <= WORLD_SPEC.layers.skyToIslandExitY) {
      return { targetSceneId: 'island', reason: 'vertical' };
    }
  } else if (currentSceneId === 'cave') {
    if (playerY >= WORLD_SPEC.layers.caveToIslandEnterY) {
      return { targetSceneId: 'island', reason: 'vertical' };
    }
  }

  return null;
}

/**
 * 計算水平邊界跨區（預留給未來多塊水平地面層串流）
 * @param {number} x
 * @param {number} z
 * @param {number} triggerRadius
 * @returns {{ dirX: number, dirZ: number } | null}
 */
export function detectHorizontalBorderCross(x, z, triggerRadius) {
  if (!Number.isFinite(triggerRadius) || triggerRadius <= 0) return null;
  const dist = Math.hypot(x, z);
  if (dist <= triggerRadius) return null;
  return {
    dirX: x / dist,
    dirZ: z / dist
  };
}

export function getLayerDef(sceneId) {
  return LAYER_DEFS.find((l) => l.sceneId === sceneId) || LAYER_DEFS[1];
}
