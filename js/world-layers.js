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
