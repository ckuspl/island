import * as THREE from 'three';
import { mat, glowTex, makeContactShadow, buildCraftMesh } from '../js/state-audio.js';

// 外圈總半徑 22m；中間實體土地約佔 1/2 面積（面積比 = (r/R)^2 ≈ 0.5 => r ≈ 15.55，這裡用 15.5m）
export const SKY_ISLAND_RADIUS = 22;
export const SKY_FLOOR_SURFACE_Y = 120;
export const SKY_SOLID_RADIUS = 15.5;

export const SKY_PASS_THROUGH_ZONES = [
  // 四周外緣 (15.5m ~ 22m+) 皆為可上下穿行空隙；若需額外開洞可在此加入 { x, z, radius }
];

export function createSkyScene({ state, switchScene, showToast, updateUI, saveState, sfx, spawnBurst, unlockDex, worldSpec }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc8ecff);
  scene.fog = new THREE.FogExp2(0xdff4ff, 0.007);

  const ambLight = new THREE.AmbientLight(0xf3f9ff, 0.95);
  scene.add(ambLight);

  const sunLight = new THREE.DirectionalLight(0xfffbe6, 1.25);
  sunLight.position.set(14, 155, 10);
  sunLight.castShadow = true;
  scene.add(sunLight);

  // 浮空島嶼主體（頂面 Y = 120m，僅中間約 1/2 面積有實體土地，四周留白可穿行）
  const islandGroup = new THREE.Group();
  islandGroup.position.y = SKY_FLOOR_SURFACE_Y;

  // 1. 中間實體土地（草地圓盤 + 邊框色差 + 底部岩錐）
  const coreGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(SKY_SOLID_RADIUS, SKY_SOLID_RADIUS * 0.93, 1.4, 36),
    mat(0x7fd694, 0.88)
  );
  coreGrass.position.y = -0.7;
  coreGrass.receiveShadow = true;
  islandGroup.add(coreGrass);

  const coreRim = new THREE.Mesh(
    new THREE.RingGeometry(SKY_SOLID_RADIUS - 0.55, SKY_SOLID_RADIUS + 0.08, 36),
    new THREE.MeshStandardMaterial({ color: 0xf4d58d, roughness: 0.9, side: THREE.DoubleSide })
  );
  coreRim.rotation.x = -Math.PI / 2;
  coreRim.position.y = 0.03;
  islandGroup.add(coreRim);

  const underRock = new THREE.Mesh(
    new THREE.ConeGeometry(SKY_SOLID_RADIUS * 0.95, 12, 24),
    mat(0xd8cbb8, 0.95)
  );
  underRock.rotation.x = Math.PI;
  underRock.position.y = -7.2;
  islandGroup.add(underRock);

  // 2. 四周留白穿行區視覺提示（淡淡的雲氣導引環，不鋪滿實體地面）
  const outerGuideRing = new THREE.Mesh(
    new THREE.RingGeometry(SKY_SOLID_RADIUS + 0.8, SKY_ISLAND_RADIUS, 48),
    new THREE.MeshBasicMaterial({
      color: 0xeaf7ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  outerGuideRing.rotation.x = -Math.PI / 2;
  outerGuideRing.position.y = -0.15;
  islandGroup.add(outerGuideRing);

  scene.add(islandGroup);

  // 100-112m 霧散緩衝層視覺雲圈
  const mistBandGroup = new THREE.Group();
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdce6ee,
    transparent: true,
    opacity: 0.26,
    depthWrite: false
  });
  const mistRing = new THREE.Mesh(new THREE.CylinderGeometry(44, 46, 12, 24, 1, true), mistMat);
  mistRing.position.y = 106;
  mistBandGroup.add(mistRing);
  scene.add(mistBandGroup);

  // 雲端小屋（放在中間土地北側，可互動休息/領鈴錢）
  const skyHouse = new THREE.Group();
  const houseWalls = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 3.6), mat(0xfff7ed, 0.85));
  houseWalls.position.y = 1.4;
  houseWalls.castShadow = true;
  const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.1, 4), mat(0xff8fab, 0.8));
  houseRoof.position.y = 3.85;
  houseRoof.rotation.y = Math.PI / 4;
  houseRoof.castShadow = true;
  const houseDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.65, 0.2), mat(0x8d5b4c, 0.9));
  houseDoor.position.set(0, 0.82, 1.82);
  const warmWindow = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.75, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 0.75 })
  );
  warmWindow.position.set(1.25, 1.55, 1.82);
  skyHouse.add(houseWalls, houseRoof, houseDoor, warmWindow);
  skyHouse.position.set(0, SKY_FLOOR_SURFACE_Y + 0.02, -6.2);
  scene.add(skyHouse);

  // 雲端樹（放在中間土地兩側裝飾）
  const treePositions = [[-7.2, -2.5], [7.2, -2.5], [-8.8, 4.8], [8.8, 4.8]];
  treePositions.forEach(([tx, tz]) => {
    const tg = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.6, 8), mat(0x9c6644, 0.92));
    trunk.position.y = 0.8;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), mat(0x68c3a3, 0.85));
    crown1.position.y = 2.25;
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), mat(0x99e2b4, 0.85));
    crown2.position.set(0.65, 2.75, 0.2);
    tg.add(trunk, crown1, crown2);
    tg.position.set(tx, SKY_FLOOR_SURFACE_Y + 0.02, tz);
    scene.add(tg);
  });

  // 許願星泉活動節點（可互動許願拿獎勵與圖鑑）
  const wishFountain = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.65, 18), mat(0xe0fbfc, 0.6));
  basin.position.y = 0.35;
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({ color: 0xa8dadc, emissive: 0x48cae4, emissiveIntensity: 0.85 })
  );
  crystal.position.y = 1.45;
  wishFountain.add(basin, crystal);
  wishFountain.position.set(-4.8, SKY_FLOOR_SURFACE_Y + 0.05, 3.8);
  scene.add(wishFountain);

  // 雲端光圈傳送門（返回主島）
  const returnPortal = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.16, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;
  returnPortal.add(ring);

  const portalGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  portalGlow.position.set(0, 0.35, 0);
  portalGlow.scale.set(4.2, 4.2, 1);
  returnPortal.add(portalGlow);
  returnPortal.position.set(4.6, SKY_FLOOR_SURFACE_Y + 0.05, 5.2);
  scene.add(returnPortal);

  // 雲朵裝飾（繞著四周留白空域漂浮）
  const clouds = [];
  const cloudMat = mat(0xffffff, 0.95);
  [[-19, 117, -14], [19, 119, -10], [0, 115, -24], [-20, 122, 14], [19, 116, 15]].forEach(([cx, cy, cz]) => {
    const cg = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.5, 0), cloudMat);
    const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), cloudMat); b2.position.set(2.0, -0.2, 0.3);
    const b3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 0), cloudMat); b3.position.set(-1.9, -0.3, -0.2);
    cg.add(b1, b2, b3);
    cg.position.set(cx, cy, cz);
    scene.add(cg);
    clouds.push(cg);
  });

  // 浮空星辰碎片節點（位於中間土地內）
  const starNodes = [[-5.5, -2.5], [5.5, -2.5], [0, -1.8], [-2.2, 6.2], [2.2, 6.2]].map(([sx, sz], idx) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffc300, emissiveIntensity: 0.95 })
    );
    core.position.y = 1.1;
    g.add(core);
    const sh = makeContactShadow(0.75);
    sh.position.set(0, 0.06, 0);
    g.add(sh);
    g.position.set(sx, SKY_FLOOR_SURFACE_Y + 0.05, sz);
    scene.add(g);
    return { id: idx, x: sx, z: sz, group: g, core, cooldown: 0, phase: idx * 0.9 };
  });

  // 擺設群組（對齊 120m 島面）
  const placedGroup = new THREE.Group();
  scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'sky').forEach(it => {
      const m = buildCraftMesh(it.type);
      m.position.set(it.x, SKY_FLOOR_SURFACE_Y + 0.05, it.z);
      placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  let wishCooldown = 0;
  let borderHintCooldown = 0;

  function onHorizontalBorderCross(dir) {
    if (borderHintCooldown > 0) return;
    borderHintCooldown = 4.0;
    const angle = Math.atan2(dir.z, dir.x);
    const label = Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))
      ? (dir.x > 0 ? '東側雲海' : '西側雲海')
      : (dir.z > 0 ? '南側雲海' : '北側雲海');
    showToast(`☁️ 已抵達${label}邊界（四周空隙可上下穿行）`);
  }

  function dispose() {
    scene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
        else obj.material.dispose?.();
      }
    });
  }

  const skyFloorSpec = {
    surfaceY: SKY_FLOOR_SURFACE_Y,
    halfThickness: worldSpec?.skyFloor?.halfThickness ?? 1.5,
    solidRadius: SKY_SOLID_RADIUS,
    passThroughZones: SKY_PASS_THROUGH_ZONES
  };

  return {
    id: 'sky',
    displayName: '☁️ 空島',
    floorY: SKY_FLOOR_SURFACE_Y,
    skyFloorSpec,
    skyFloor: skyFloorSpec,
    boundsRadius: SKY_ISLAND_RADIUS - 1.2,
    camOffset: new THREE.Vector3(0, 11.5, 14.5),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px - 4.6, pz - 5.2) < 2.6) return { kind: 'exitSky', label: '🌀 搭乘雲端光圈返回主島' };
      if (Math.hypot(px, pz + 4.2) < 3.0) return { kind: 'skyHouse', label: '🏡 敲敲雲端小屋（領取點心）' };
      if (wishCooldown <= 0 && Math.hypot(px + 4.8, pz - 3.8) < 2.8) return { kind: 'wishFountain', label: '⛲ 向星泉許願（+星星/鈴錢）' };
      for (const s of starNodes) {
        if (s.cooldown <= 0 && Math.hypot(px - s.x, pz - s.z) < 2.4) {
          return { kind: 'starNode', data: s, label: '✨ 收集空島星辰碎片' };
        }
      }
      return null;
    },
    interact(target, player) {
      if (target.kind === 'exitSky') {
        return switchScene('island', new THREE.Vector3(0, 88, 8.0), '降落回陽光主島...');
      }
      if (target.kind === 'skyHouse') {
        state.bells += 25;
        sfx.pick();
        spawnBurst(player.position.x, player.position.y + 1.4, player.position.z, 8);
        saveState();
        updateUI();
        showToast('🏡 雲端小屋招待你！+25 鈴錢');
        return;
      }
      if (target.kind === 'wishFountain') {
        wishCooldown = 20;
        state.wishesMade = (state.wishesMade || 0) + 1;
        state.stars += 1;
        state.bells += 40;
        unlockDex('stars', 'sky_wish', '⛲ 雲端星泉許願');
        sfx.cash();
        spawnBurst(player.position.x, player.position.y + 1.6, player.position.z, 12);
        saveState();
        updateUI();
        showToast('⛲ 許願成功！+1 星星、+40 鈴錢');
        return;
      }
      if (target.kind === 'starNode') {
        const s = target.data;
        s.cooldown = 18;
        s.group.visible = false;
        state.stars += 2;
        state.bells += 35;
        unlockDex('stars', 'sky_shard', '☁️ 空島星辰');
        sfx.cash();
        spawnBurst(player.position.x, player.position.y + 1.4, player.position.z, 10);
        saveState();
        updateUI();
        showToast('✨ 收集空島星辰！+2 星星、+35 鈴錢');
      }
    },
    onHorizontalBorderCross,
    update(dt, elapsed) {
      if (wishCooldown > 0) wishCooldown = Math.max(0, wishCooldown - dt);
      if (borderHintCooldown > 0) borderHintCooldown = Math.max(0, borderHintCooldown - dt);
      ring.rotation.z += dt * 0.9;
      crystal.rotation.y += dt * 1.4;
      crystal.position.y = 1.45 + Math.sin(elapsed * 2.2) * 0.18;
      mistMat.opacity = 0.24 + Math.sin(elapsed * 0.8) * 0.05;
      clouds.forEach((c, i) => {
        c.position.x += (0.4 + i * 0.08) * dt;
        if (c.position.x > 48) c.position.x = -48;
      });
      starNodes.forEach(s => {
        if (s.cooldown > 0) {
          s.cooldown -= dt;
          if (s.cooldown <= 0) s.group.visible = true;
        }
        s.core.rotation.y += dt * 1.8;
        s.core.position.y = 1.1 + Math.sin(elapsed * 2.6 + s.phase) * 0.22;
      });
    },
    dispose
  };
}
