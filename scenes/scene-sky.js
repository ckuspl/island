import * as THREE from 'three';
import { mat, glowTex, makeContactShadow, buildCraftMesh } from '../js/state-audio.js';

export const SKY_ISLAND_RADIUS = 22;

export function createSkyScene({ state, switchScene, showToast, updateUI, saveState, sfx, spawnBurst, unlockDex }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc8ecff);
  scene.fog = new THREE.FogExp2(0xdff4ff, 0.014);

  const ambLight = new THREE.AmbientLight(0xf3f9ff, 0.95);
  scene.add(ambLight);

  const sunLight = new THREE.DirectionalLight(0xfffbe6, 1.25);
  sunLight.position.set(14, 24, 10);
  sunLight.castShadow = true;
  scene.add(sunLight);

  // 浮空島嶼主體
  const islandGroup = new THREE.Group();
  const topGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(SKY_ISLAND_RADIUS, SKY_ISLAND_RADIUS * 0.92, 1.4, 32),
    mat(0x9be5aa, 0.88)
  );
  topGrass.position.y = -0.7;
  topGrass.receiveShadow = true;
  islandGroup.add(topGrass);

  const underRock = new THREE.Mesh(
    new THREE.ConeGeometry(SKY_ISLAND_RADIUS * 0.95, 13, 24),
    mat(0xd8cbb8, 0.95)
  );
  underRock.rotation.x = Math.PI;
  underRock.position.y = -7.8;
  islandGroup.add(underRock);
  scene.add(islandGroup);

  // 雲端光圈傳送門（返回主島）
  const returnPortal = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.16, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;
  returnPortal.add(ring);

  const portalGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  portalGlow.position.set(0, 0.35, 0);
  portalGlow.scale.set(4.5, 4.5, 1);
  returnPortal.add(portalGlow);
  returnPortal.position.set(0, 0.05, 11.5);
  scene.add(returnPortal);

  // 雲朵裝飾
  const clouds = [];
  const cloudMat = mat(0xffffff, 0.95);
  [[-16, -4, -12], [17, -2, -8], [0, -6, -22], [-18, 2, 12], [16, -5, 14]].forEach(([cx, cy, cz]) => {
    const cg = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), cloudMat);
    const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), cloudMat); b2.position.set(2.1, -0.2, 0.3);
    const b3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 0), cloudMat); b3.position.set(-2.0, -0.3, -0.2);
    cg.add(b1, b2, b3);
    cg.position.set(cx, cy, cz);
    scene.add(cg);
    clouds.push(cg);
  });

  // 浮空星辰樹與星星碎片節點
  const starNodes = [[-6, -5], [6, -5], [0, -10], [-10, 4], [10, 4], [0, 2]].map(([sx, sz], idx) => {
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
    g.position.set(sx, 0.05, sz);
    scene.add(g);
    return { id: idx, x: sx, z: sz, group: g, core, cooldown: 0, phase: idx * 0.9 };
  });

  // 擺設群組
  const placedGroup = new THREE.Group();
  scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'sky').forEach(it => {
      const m = buildCraftMesh(it.type);
      m.position.set(it.x, 0.05, it.z);
      placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  let borderHintCooldown = 0;

  function onHorizontalBorderCross(dir) {
    if (borderHintCooldown > 0) return;
    borderHintCooldown = 4.0;
    const angle = Math.atan2(dir.z, dir.x);
    const label = Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))
      ? (dir.x > 0 ? '東側雲海' : '西側雲海')
      : (dir.z > 0 ? '南側雲海' : '北側雲海');
    showToast(`☁️ 已抵達${label}邊界（預留水平跨島切換）`);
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
    id: 'sky',
    displayName: '☁️ 空島',
    floorY: 0.05,
    boundsRadius: SKY_ISLAND_RADIUS - 1.4,
    camOffset: new THREE.Vector3(0, 11.0, 14.0),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px, pz - 11.5) < 2.6) return { kind: 'exitSky', label: '🌀 搭乘雲端光圈返回主島' };
      for (const s of starNodes) {
        if (s.cooldown <= 0 && Math.hypot(px - s.x, pz - s.z) < 2.4) {
          return { kind: 'starNode', data: s, label: '✨ 收集空島星辰碎片' };
        }
      }
      return null;
    },
    interact(target, player) {
      if (target.kind === 'exitSky') {
        return switchScene('island', new THREE.Vector3(0, 0.16, 8.0), '降落回陽光主島...');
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
    update(dt, elapsed, player) {
      if (borderHintCooldown > 0) borderHintCooldown = Math.max(0, borderHintCooldown - dt);
      ring.rotation.z += dt * 0.9;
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

      // 飛行模式下若刻意壓低高度穿過雲層，由 world-layers.js 接手降回主島
      if (player && player.position.y < 14 && typeof switchScene === 'function') {
        // 交由 main.js 的 resolveVerticalLayerTransition 處理防抖動與淡出
      }
    },
    dispose
  };
}
