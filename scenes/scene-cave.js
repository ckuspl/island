import * as THREE from 'three';
import { mat, glowTex, makeContactShadow, buildCraftMesh } from '../js/state-audio.js';

export const CAVE_RADIUS = 10.5;
export const CAVE_FLOOR_SURFACE_Y = -20; // 地下洞窟主層深度（對應 20m 下潛過渡基準）
export const CAVE_LAYER_DEPTH = 100; // 預留 100m 區域規格（供深層 B2 / 層級管理器對齊）
export const CAVE_TRANSITION_DROP_Y = 20; // 階梯/下潛過渡高度差（m）

export function createCaveScene({ state, switchScene, showToast, updateUI, saveState, sfx, spawnBurst, unlockDex, worldSpec }) {
  const scene = new THREE.Scene();
  // 提亮背景與遠景霧色，兼顧岩窟氛圍與可讀性
  scene.background = new THREE.Color(0x233042);
  scene.fog = new THREE.Fog(0x2a394e, 14, 44);

  // 多層照明：環境光 + 半球光 + 洞頂柔光，避免岩壁死黑
  const ambLight = new THREE.AmbientLight(0x8aa4c2, 1.35);
  scene.add(ambLight);

  const hemiLight = new THREE.HemisphereLight(0x90caf9, 0x5d534a, 0.95);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  const topLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
  topLight.position.set(6, 16, 8);
  scene.add(topLight);

  // 洞窟地板與岩壁環繞（避免穿幫）
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(CAVE_RADIUS + 0.8, CAVE_RADIUS + 1.2, 0.5, 28),
    mat(0x546678, 0.9)
  );
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);

  const floorGlowDisc = new THREE.Mesh(
    new THREE.RingGeometry(1.2, CAVE_RADIUS - 0.6, 32),
    new THREE.MeshBasicMaterial({ color: 0x64b5f6, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
  );
  floorGlowDisc.rotation.x = -Math.PI / 2;
  floorGlowDisc.position.y = 0.02;
  scene.add(floorGlowDisc);

  const rockWallMat = mat(0x4b5d70, 0.92);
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

  // 發光礦石（分層稀有度，支援十字鎬加速/加成 + 柔光光暈）
  const crystals = [
    { x: -4.5, z: -3.5, col: 0x00e5ff, kind: 'cyan', label: '💎 青晶礦', stone: 2, bells: 25, dexId: 'cyan_crystal' },
    { x: 4.5, z: -3.0, col: 0xd500f9, kind: 'amethyst', label: '🔮 紫晶礦', stone: 3, bells: 40, dexId: 'purple_crystal' },
    { x: 0, z: -6.2, col: 0x00e676, kind: 'emerald', label: '💚 翠晶礦', stone: 2, bells: 35, dexId: 'emerald_crystal' },
    { x: -6.8, z: 2.2, col: 0xffd166, kind: 'gold', label: '✨ 金脈礦石', stone: 4, bells: 60, dexId: 'gold_vein' }
  ].map((c, idx) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.88, 0),
      new THREE.MeshStandardMaterial({ color: c.col, emissive: c.col, emissiveIntensity: 1.05 })
    );
    mesh.position.y = 1.1;
    g.add(mesh);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    halo.position.set(0, 1.1, 0);
    halo.scale.set(2.8, 2.8, 1);
    g.add(halo);
    const sh = makeContactShadow(0.85);
    sh.position.set(0, 0.06, 0);
    g.add(sh);
    const light = new THREE.PointLight(c.col, 2.6, 12.0);
    light.position.set(0, 1.9, 0);
    g.add(light);
    g.position.set(c.x, 0, c.z);
    scene.add(g);
    return { ...c, id: idx, group: g, mesh, cooldown: 0, hits: 0 };
  });

  // 地下蘑菇採集點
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
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65 })
    );
    cap.position.y = 0.62;
    g.add(stem, cap);
    g.position.set(mx, 0.05, mz);
    scene.add(g);
    return { id: idx, x: mx, z: mz, group: g, cooldown: 0 };
  });

  // 古代寶箱
  const chestGroup = new THREE.Group();
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.9), mat(0xa46b3e, 0.72));
  chestBody.position.y = 0.45;
  const chestTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.16, 0.96),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa00, emissiveIntensity: 0.65 })
  );
  chestTrim.position.y = 0.78;
  chestGroup.add(chestBody, chestTrim);
  chestGroup.position.set(0, 0.05, -2.0);
  scene.add(chestGroup);
  let chestCooldown = 0;

  // 洞窟許願泉／祭壇
  const shrineRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.12, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x80deea, emissive: 0x00bcd4, emissiveIntensity: 0.95 })
  );
  shrineRing.rotation.x = -Math.PI / 2;
  shrineRing.position.set(-5.8, 0.12, -1.2);
  scene.add(shrineRing);

  // 地下釣魚潭
  const poolMesh = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e88e5, emissive: 0x00838f, emissiveIntensity: 0.6, roughness: 0.2 })
  );
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(5.6, 0.04, 4.4);
  scene.add(poolMesh);
  let caveFishCooldown = 0;

  // 對稱階梯過渡組件：上行返回主島的石階 + 光井（出口在 z = 6.6）
  const exitStairsGroup = new THREE.Group();
  const stepMat = mat(0x6d8299, 0.88);
  const railMat = mat(0xffd54f, 0.6);
  const lampBeaconMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffca28, emissiveIntensity: 0.9 });
  const stairLamps = [];

  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.55), stepMat);
    step.position.set(0, 0.12 + i * 0.24, 7.6 + i * 0.42);
    exitStairsGroup.add(step);
    if (i % 2 === 0) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6), railMat);
      post.position.set(i === 0 ? -1.15 : 1.15, 0.55 + i * 0.24, 7.6 + i * 0.42);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lampBeaconMat);
      bulb.position.set(0, 0.58, 0);
      post.add(bulb);
      exitStairsGroup.add(post);
      stairLamps.push(bulb);
    }
  }
  scene.add(exitStairsGroup);

  // 出口光圈 + 往上透光的地穴光柱
  const exitRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.38, 24),
    new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.85, side: THREE.DoubleSide })
  );
  exitRing.rotation.x = -Math.PI / 2;
  exitRing.position.set(0, 0.05, 6.6);
  scene.add(exitRing);

  const exitShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.45, 9.5, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  exitShaft.position.set(0, 4.8, 6.6);
  scene.add(exitShaft);

  const exitGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  exitGlow.position.set(0, 0.35, 6.6);
  exitGlow.scale.set(3.8, 3.8, 1);
  scene.add(exitGlow);

  // 20m 深度過渡用岩霧緩衝層（提示下方/深處切換面，不以單一死黑斷層收尾）
  const abyssMistGroup = new THREE.Group();
  const abyssMistMat = new THREE.MeshBasicMaterial({
    color: 0x4f6880,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const abyssMistRing = new THREE.Mesh(
    new THREE.CylinderGeometry(CAVE_RADIUS + 8, CAVE_RADIUS + 10, 14, 24, 1, true),
    abyssMistMat
  );
  abyssMistRing.position.y = -10;
  abyssMistGroup.add(abyssMistRing);
  scene.add(abyssMistGroup);

  // 深層下潛階梯口（互動走下 20m 階梯短轉場，預留防呆冷卻與 B2 延伸）
  const descentGroup = new THREE.Group();
  const descentPad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.75, 0.18, 20),
    mat(0x3b4d61, 0.85)
  );
  descentPad.position.y = 0.06;
  const descentRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.11, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x4dd0e1, emissive: 0x00acc1, emissiveIntensity: 0.85 })
  );
  descentRing.rotation.x = Math.PI / 2;
  descentRing.position.y = 0.22;
  descentGroup.add(descentPad, descentRing);
  descentGroup.position.set(0, 0.04, -8.5);
  scene.add(descentGroup);

  // 洞窟深處回聲水晶柱
  const caveExtrasGroup = new THREE.Group();
  const echoCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.58, 0),
    new THREE.MeshStandardMaterial({ color: 0x80cbc4, emissive: 0x26a69a, emissiveIntensity: 0.95 })
  );
  echoCrystal.position.set(2.8, 1.5, -5.2);
  caveExtrasGroup.add(echoCrystal);
  const echoGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  echoGlow.position.set(2.8, 1.5, -5.2);
  echoGlow.scale.set(2.6, 2.6, 1);
  caveExtrasGroup.add(echoGlow);
  scene.add(caveExtrasGroup);
  let echoCooldown = 0;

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

  let transitionCooldown = 0;

  function triggerExitToIsland() {
    if (transitionCooldown > 0) return;
    transitionCooldown = 1.2;
    return switchScene('island', new THREE.Vector3(-12, 0.16, -11.2), '沿著階梯回到陽光主島...');
  }

  function triggerDeepDescent() {
    if (transitionCooldown > 0) return;
    transitionCooldown = 1.2;
    // 以 20m 過渡概念刷新洞窟深層礦脈與獎勵，避免無意義重複切場卡住
    state.bells += 15;
    crystals.forEach((c) => {
      c.cooldown = 0;
      c.hits = 0;
      c.group.visible = true;
    });
    mushrooms.forEach((m) => {
      m.cooldown = 0;
      m.group.visible = true;
    });
    chestCooldown = 0;
    chestGroup.visible = true;
    sfx.pick();
    saveState();
    updateUI();
    showToast('🪜 下潛 20m 岩層過渡完成！深層礦脈與寶箱已刷新（+15 鈴錢）');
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

  return {
    id: 'cave',
    displayName: '⛏️ 地下洞窟（-20m）',
    floorY: 0.05,
    depthY: worldSpec?.caveFloor?.surfaceY ?? CAVE_FLOOR_SURFACE_Y,
    layerDepth: CAVE_LAYER_DEPTH,
    transitionDropY: CAVE_TRANSITION_DROP_Y,
    boundsRadius: CAVE_RADIUS - 1.2,
    camOffset: new THREE.Vector3(0, 8.2, 10.2),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px, pz - 6.6) < 2.2) return { kind: 'exitCave', label: '🪜 走上階梯回到陽光主島' };
      if (Math.hypot(px, pz + 8.5) < 2.3) return { kind: 'descendCave', label: '🪜 沿深層階梯下潛 20m（刷新礦脈）' };
      if (chestCooldown <= 0 && Math.hypot(px, pz + 2.0) < 2.2) return { kind: 'chest', label: '🧰 開啟古代寶箱' };
      if (echoCooldown <= 0 && Math.hypot(px - 2.8, pz + 5.2) < 2.2) return { kind: 'echoCrystal', label: '💠 共鳴回聲水晶（+20 鈴錢）' };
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
      if (target.kind === 'exitCave') return triggerExitToIsland();
      if (target.kind === 'descendCave') return triggerDeepDescent();
      if (target.kind === 'echoCrystal') {
        echoCooldown = 20;
        state.bells += 20;
        unlockDex?.('stars', 'cave_echo', '💠 回聲水晶');
        sfx.pick();
        spawnBurst?.(player.position.x, player.position.y + 1.2, player.position.z, 8);
        saveState();
        updateUI();
        showToast('💠 回聲水晶共鳴！+20 鈴錢');
      } else if (target.kind === 'mine') {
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
      if (transitionCooldown > 0) transitionCooldown = Math.max(0, transitionCooldown - dt);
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
      if (echoCooldown > 0) echoCooldown -= dt;
      if (caveFishCooldown > 0) caveFishCooldown -= dt;

      const pulse = 0.75 + Math.sin(elapsed * 3.0) * 0.25;
      lampBeaconMat.emissiveIntensity = pulse;
      abyssMistMat.opacity = 0.18 + Math.sin(elapsed * 0.9) * 0.04;
      descentRing.rotation.z += dt * 0.8;
      echoCrystal.rotation.y += dt * 1.4;
      echoCrystal.position.y = 1.5 + Math.sin(elapsed * 2.3) * 0.16;
      shrineRing.rotation.z += dt * 0.7;
      exitRing.rotation.z -= dt * 0.5;
    },
    dispose
  };
}
