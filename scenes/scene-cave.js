import * as THREE from 'three';
import { mat, glowTex, makeContactShadow, buildCraftMesh } from '../js/state-audio.js';

export const CAVE_RADIUS = 10.5;

export function createCaveScene({ state, switchScene, showToast, updateUI, saveState, sfx, spawnBurst, unlockDex }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10141a);
  scene.fog = new THREE.Fog(0x10141a, 11, 30);

  const ambLight = new THREE.AmbientLight(0x455a64, 0.85);
  scene.add(ambLight);

  // 洞窟地板與岩壁環繞（避免穿幫）
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(CAVE_RADIUS + 0.8, CAVE_RADIUS + 1.2, 0.5, 28), mat(0x37474f, 0.95));
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);

  const rockWallMat = mat(0x263238, 0.96);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const pillar = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.8 + (i % 3) * 0.45, 0),
      rockWallMat
    );
    pillar.scale.set(1.1, 2.2 + (i % 2) * 0.6, 1.0);
    pillar.position.set(Math.cos(ang) * (CAVE_RADIUS + 0.4), 1.6, Math.sin(ang) * (CAVE_RADIUS + 0.4));
    scene.add(pillar);
  }

  // 發光礦石（分層稀有度，支援十字鎬加速/加成）
  const crystals = [
    { x: -4.5, z: -3.5, col: 0x00e5ff, kind: 'cyan', label: '💎 青晶礦', stone: 2, bells: 25, dexId: 'cyan_crystal' },
    { x: 4.5, z: -3.0, col: 0xd500f9, kind: 'amethyst', label: '🔮 紫晶礦', stone: 3, bells: 40, dexId: 'purple_crystal' },
    { x: 0, z: -6.2, col: 0x00e676, kind: 'emerald', label: '💚 翠晶礦', stone: 2, bells: 35, dexId: 'emerald_crystal' },
    { x: -6.8, z: 2.2, col: 0xffd166, kind: 'gold', label: '✨ 金脈礦石', stone: 4, bells: 60, dexId: 'gold_vein' }
  ].map((c, idx) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.88, 0),
      new THREE.MeshStandardMaterial({ color: c.col, emissive: c.col, emissiveIntensity: 0.9 })
    );
    mesh.position.y = 1.1;
    g.add(mesh);
    const sh = makeContactShadow(0.85);
    sh.position.set(0, 0.06, 0);
    g.add(sh);
    const light = new THREE.PointLight(c.col, 2.0, 9.5);
    light.position.set(0, 1.9, 0);
    g.add(light);
    g.position.set(c.x, 0, c.z);
    scene.add(g);
    return { ...c, id: idx, group: g, mesh, cooldown: 0, hits: 0 };
  });

  // 地下蘑菇採集點（可收集木頭/昆蟲與解鎖洞窟圖鑑）
  const mushrooms = [
    [-2.4, 2.8, 0x64ffda],
    [3.8, 2.4, 0xff80ab],
    [6.4, -0.4, 0xffe57f]
  ].map(([mx, mz, col], idx) => {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.65, 8), mat(0xeceff1, 0.8));
    stem.position.y = 0.35;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 })
    );
    cap.position.y = 0.62;
    g.add(stem, cap);
    g.position.set(mx, 0.05, mz);
    scene.add(g);
    return { id: idx, x: mx, z: mz, group: g, cooldown: 0 };
  });

  // 古代寶箱（開一次給大量鈴錢與星星，一段時間後可再次刷新）
  const chestGroup = new THREE.Group();
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.9), mat(0x8d5524, 0.7));
  chestBody.position.y = 0.45;
  const chestTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.16, 0.96),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa00, emissiveIntensity: 0.5 })
  );
  chestTrim.position.y = 0.78;
  chestGroup.add(chestBody, chestTrim);
  chestGroup.position.set(0, 0.05, -2.0);
  scene.add(chestGroup);
  let chestCooldown = 0;

  // 洞窟許願泉／祭壇（消耗 1 顆星星換鈴錢或解鎖圖鑑）
  const shrineRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.12, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x80deea, emissive: 0x00bcd4, emissiveIntensity: 0.85 })
  );
  shrineRing.rotation.x = -Math.PI / 2;
  shrineRing.position.set(-5.8, 0.12, -1.2);
  scene.add(shrineRing);

  // 地下釣魚潭（在洞窟南側偏右，可撈夜光魚）
  const poolMesh = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x0d47a1, emissive: 0x006064, emissiveIntensity: 0.45, roughness: 0.2 })
  );
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(5.6, 0.04, 4.4);
  scene.add(poolMesh);
  let caveFishCooldown = 0;

  // 出口光圈
  const exitRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.38, 24),
    new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.65, side: THREE.DoubleSide })
  );
  exitRing.rotation.x = -Math.PI / 2;
  exitRing.position.set(0, 0.05, 6.6);
  scene.add(exitRing);

  const exitGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  exitGlow.position.set(0, 0.35, 6.6);
  exitGlow.scale.set(3.4, 3.4, 1);
  scene.add(exitGlow);

  // 擺設群組
  const placedGroup = new THREE.Group();
  scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'cave').forEach(it => {
      const m = buildCraftMesh(it.type);
      m.position.set(it.x, 0.05, it.z);
      placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  function dispose() {
    scene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
        else obj.material.dispose?.();
      }
    });
  }

  return {
    id: 'cave',
    displayName: '⛏️ 地下洞窟',
    floorY: 0.05,
    boundsRadius: CAVE_RADIUS - 1.2,
    camOffset: new THREE.Vector3(0, 8.2, 10.2),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px, pz - 6.6) < 2.2) return { kind: 'exitCave', label: '🪜 回到陽光主島' };
      if (chestCooldown <= 0 && Math.hypot(px, pz + 2.0) < 2.2) return { kind: 'chest', label: '🧰 開啟古代寶箱' };
      if (Math.hypot(px + 5.8, pz + 1.2) < 2.2) return { kind: 'shrine', label: '💧 洞窟星泉祈願（1 星星）' };
      if (caveFishCooldown <= 0 && Math.hypot(px - 5.6, pz - 4.4) < 2.7) return { kind: 'caveFish', label: '🎣 撈取深淵夜光魚' };
      for (const m of mushrooms) {
        if (m.cooldown <= 0 && Math.hypot(px - m.x, pz - m.z) < 2.0) {
          return { kind: 'mushroom', data: m, label: '🍄 採集發光蘑菇' };
        }
      }
      for (const c of crystals) {
        if (c.cooldown <= 0 && Math.hypot(px - c.x, pz - c.z) < 2.3) {
          const hint = state.equippedTool === 'pickaxe' ? '（十字鎬加成）' : '';
          return { kind: 'mine', data: c, label: `${c.label} 開採${hint}` };
        }
      }
      return null;
    },
    interact(target, player) {
      if (target.kind === 'exitCave') {
        return switchScene('island', new THREE.Vector3(-12, 0.16, -11.2), '回到陽光主島...');
      }
      if (target.kind === 'mine') {
        const c = target.data;
        const hasPick = state.equippedTool === 'pickaxe';
        c.hits++;
        const need = hasPick ? 1 : 2;
        if (c.hits < need) {
          sfx.pick();
          showToast(`⛏️ 敲擊${c.label}中 (${c.hits}/${need})，裝備十字鎬可一擊開採！`);
          return;
        }
        c.hits = 0;
        c.cooldown = 20;
        c.group.visible = false;
        const bonusStone = hasPick ? 1 : 0;
        const bonusBells = hasPick ? 15 : 0;
        state.stone += c.stone + bonusStone;
        state.bells += c.bells + bonusBells;
        unlockDex?.('stars', c.dexId, c.label);
        sfx.cash();
        spawnBurst?.(player.position.x, player.position.y + 1.2, player.position.z, 10);
        saveState();
        updateUI();
        showToast(`${c.label}開採成功！+${c.stone + bonusStone} 石頭、+${c.bells + bonusBells} 鈴錢`);
      } else if (target.kind === 'mushroom') {
        const m = target.data;
        m.cooldown = 16;
        m.group.visible = false;
        state.wood += 1;
        state.bugs += 1;
        unlockDex?.('bugs', 'cave_shroom_bug', '🍄 夜光孢子蟲');
        sfx.pick();
        saveState();
        updateUI();
        showToast('🍄 採集發光蘑菇！+1 木頭、+1 昆蟲');
      } else if (target.kind === 'chest') {
        chestCooldown = 45;
        chestGroup.visible = false;
        state.bells += 90;
        state.stars += 1;
        sfx.cash();
        spawnBurst?.(player.position.x, player.position.y + 1.2, player.position.z, 14);
        saveState();
        updateUI();
        showToast('🧰 發現古代寶箱！+90 鈴錢、+1 星星');
      } else if (target.kind === 'shrine') {
        if ((state.stars || 0) < 1) {
          return showToast('需要 1 顆 ✨ 星星才能向洞窟星泉祈願！');
        }
        state.stars -= 1;
        state.bells += 120;
        state.wishesMade = (state.wishesMade || 0) + 1;
        unlockDex?.('stars', 'cave_spring', '💧 深淵星泉');
        sfx.cash();
        spawnBurst?.(player.position.x, player.position.y + 1.4, player.position.z, 12);
        saveState();
        updateUI();
        showToast('💧 星泉回應了你的願望！+120 鈴錢');
      } else if (target.kind === 'caveFish') {
        caveFishCooldown = 22;
        state.fishStar += 1;
        state.bells += 30;
        unlockDex?.('fish', 'abyss_starfish', '🌊 深淵發光魚');
        sfx.pick();
        saveState();
        updateUI();
        showToast('🎣 撈到深淵發光魚！+1 海星、+30 鈴錢');
      }
    },
    update(dt, elapsed) {
      crystals.forEach((c, i) => {
        if (c.cooldown > 0) {
          c.cooldown -= dt;
          if (c.cooldown <= 0) c.group.visible = true;
        }
        c.mesh.rotation.y += dt * 1.2;
        c.mesh.position.y = 1.1 + Math.sin(elapsed * 2 + i) * 0.2;
      });
      mushrooms.forEach((m) => {
        if (m.cooldown > 0) {
          m.cooldown -= dt;
          if (m.cooldown <= 0) m.group.visible = true;
        }
      });
      if (chestCooldown > 0) {
        chestCooldown -= dt;
        if (chestCooldown <= 0) chestGroup.visible = true;
      }
      if (caveFishCooldown > 0) {
        caveFishCooldown -= dt;
      }
      shrineRing.rotation.z += dt * 0.7;
      exitRing.rotation.z -= dt * 0.5;
    },
    dispose
  };
}
