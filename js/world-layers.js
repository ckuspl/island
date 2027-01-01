// 統一分層表與水平區塊設定（垂直 + 水平無縫切換共用）

export const WORLD_SPEC = {
  bounds: {
    shape: 'box',
    halfSize: 50,      // 100m x 100m 場景範圍（-50 ~ +50）
    margin: 1.2,
    floorY: 0.05,
    minY: -18,
    maxY: 195,         // 空島上限 200m（留 5m 緩衝）
    chunkSize: 100
  },
  layers: {
    // 100m 統一垂直切換面 + 滯後防抖動區間
    layerSwitchY: 100,
    islandToSkyEnterY: 102,   // 主島往上穿過 100m 霧帶後進入空島
    skyToIslandExitY: 96,     // 空島從非土地空隙往下穿回 96m 以下切回主島
    islandToCaveExitY: -6,
    caveToIslandEnterY: -3,

    // 雲霧緩衝帶（對齊 main-v3.js）
    islandFogStartY: 85,      // 主島 85-100m 漸濃
    cloudOpaqueStartY: 85,
    cloudOpaqueEndY: 100,
    skyFogFadeStartY: 112,    // 空島 100-112m 漸散
    skyFogEndY: 112,

    // 空島土地基準高度（120m）
    skyFloorSurfaceY: 120,
    cooldownSec: 1.4
  },
  skyFloor: {
    // 空島地面碰撞區：120m 處有實體土地，上方可站立、下方擋住不可穿過
    surfaceY: 120,
    halfThickness: 1.5,       // 底面在 118.5m，避免單幀高速穿模
    solidRadius: 13.5,
    // 非地面可上下穿行範圍（solidRadius 外的環形空隙）
    passThroughMinRadius: 13.5,
    passThroughMaxRadius: 48.0,
    passThroughZones: [
      // 若要指定特定穿行洞口，可填 { x, z, radius }；留空則以 solidRadius 外的空域作為穿行區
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
    maxY: 100,
    enterMinY: -3,
    enterMaxY: 96,
    fogColor: 0xbfe8f5,
    fogDensity: 0.008,
    fadeColor: '#dce6ee',
    camOffset: { x: 0, y: 10, z: 13 },
    maxZoom: 1.8
  },
  {
    id: 'sky',
    sceneId: 'sky',
    displayName: '☁️ 空島層',
    baseY: 120,
    minY: 100,
    maxY: 200,
    enterMinY: 102,
    exitMinY: 96,
    fogColor: 0xdff3ff,
    fogDensity: 0.007,
    fadeColor: '#dce6ee',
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

export const CHUNK_SIZE = 100;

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
 * 解決空島雙向實體地面碰撞（120m 土地不可上下穿透）：
 * - 在空島地面範圍內：從下方往上飛會頂住底面；從上方降落或站立時鎖定於 surfaceY。
 * - 在非空島地面範圍（空隙／穿行洞口）：允許上下穿行。
 * @param {THREE.Vector3} pos
 * @param {number} prevY
 * @param {number} vy
 * @param {object | null} skySpec
 * @returns {{ y: number, vy: number, grounded: boolean, blockedFromBelow: boolean, surfaceY: number }}
 */
export function resolveSkyGroundCollision(pos, prevY, vy, skySpec = null) {
  const spec = { ...WORLD_SPEC.skyFloor, ...(skySpec || {}) };
  const surfaceY = spec.surfaceY ?? 120;
  const bottomY = surfaceY - (spec.halfThickness ?? 1.5);
  const onGroundFootprint = isOverSkyIslandGround(pos.x, pos.z, spec);

  if (!onGroundFootprint) {
    return { y: pos.y, vy, grounded: false, blockedFromBelow: false, surfaceY };
  }

  // 從下方往上飛撞到空島底面：擋住並停在底面下方
  if (prevY < bottomY && pos.y >= bottomY) {
    return {
      y: bottomY - 0.05,
      vy: vy > 0 ? 0 : vy,
      grounded: false,
      blockedFromBelow: true,
      surfaceY
    };
  }

  // 在地面上方或從上方降落（含單幀跨越厚度區間）：站立於 120m 島面
  if (pos.y <= surfaceY && prevY >= bottomY - 0.05) {
    return {
      y: surfaceY,
      vy: vy < 0 ? 0 : vy,
      grounded: true,
      blockedFromBelow: false,
      surfaceY
    };
  }

  // 已在厚度夾層內時，若向上則頂回底面、向下則推上島面
  if (pos.y > bottomY && pos.y < surfaceY) {
    if (vy > 0) {
      return { y: bottomY - 0.05, vy: 0, grounded: false, blockedFromBelow: true, surfaceY };
    }
    return { y: surfaceY, vy: 0, grounded: true, blockedFromBelow: false, surfaceY };
  }

  return { y: pos.y, vy, grounded: false, blockedFromBelow: false, surfaceY };
}

/**
 * 依目前場景與高度決定下一個應切換的層級（100m 切換面 + 滯後防抖動）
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
