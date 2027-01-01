import * as THREE from 'three';
import {
  mat, sharedBarkMat, glowTex, makeContactShadow, makeCreature, buildCraftMesh, PALETTES
} from '../js/state-audio.js';

export const ISLAND_RADIUS = 44;
export const HOUSE_DOOR_POS = { x: 0, z: -1.2 };
export const CAVE_DOOR_POS = { x: -12, z: -14 };
export const PIER_FISH_POS = { x: 0, z: 22.8 };

const TIME_PRESETS = [
  { sky: 0x87ceeb, fog: 0xbde8f7, sun: 0xfff7dc, sunInt: 1.25, amb: 0xdff2ff, ambInt: 0.78, glow: 0.15 },
  { sky: 0xf4a261, fog: 0xf7c69c, sun: 0xffc68f, sunInt: 1.05, amb: 0xf2d6e6, ambInt: 0.68, glow: 0.75 },
  { sky: 0x1b2442, fog: 0x283358, sun: 0xaec4ff, sunInt: 0.6, amb: 0x5c689c, ambInt: 0.62, glow: 1.5 }
];

export function createIslandScene({ state, switchScene, showDialog, openShop, showToast, updateUI, saveState, sfx, spawnBurst, unlockDex }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0xbde8f7, 36, 135);

  const ambLight = new THREE.AmbientLight(0xdff2ff, 0.78);
  scene.add(ambLight);

  const sunLight = new THREE.DirectionalLight(0xfff7dc, 1.25);
  sunLight.position.set(16, 26, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  scene.add(sunLight);

  const glowMaterials = [];
  const glowSprites = [];
  function addGlowSprite(parent, x, y, z, scale = 1.6) {
    const spMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
    glowMaterials.push(spMat);
    const sp = new THREE.Sprite(spMat);
    sp.position.set(x, y, z); sp.scale.set(scale, scale, 1);
    parent.add(sp); glowSprites.push(sp);
  }

  // 海面與草地（0-100m 主島層，85-100m 為雲霧緩衝區）
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(0x4ea8de, 0.35));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.55; scene.add(sea);

  const grassMat = mat(0x8ed16f, 0.92);
  const sandMat = mat(0xf7e7b8, 0.95);
  const pathMat = mat(0xf2e2c4, 0.9);
  const roofMat = mat(0xe07a5f, 0.8);

  const sandDisc = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS + 2.5, ISLAND_RADIUS + 4, 0.7, 40), sandMat);
  sandDisc.position.y = -0.22; scene.add(sandDisc);

  const grassDisc = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS - 1.2, ISLAND_RADIUS, 0.65, 40), grassMat);
  grassDisc.position.y = -0.14; grassDisc.receiveShadow = true; scene.add(grassDisc);

  // 路徑與碼頭
  const mainPath = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 23), pathMat);
  mainPath.position.set(0, 0.21, 9.5); scene.add(mainPath);

  const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 9.5), sharedBarkMat);
  pier.position.set(0, 0.05, 22.5); scene.add(pier);

  // 小屋外觀（入口）
  const houseGroup = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.0, 4.6), mat(0xfff5e4));
  walls.position.y = 1.5; walls.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), roofMat);
  roof.position.y = 4.1; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 0.2), sharedBarkMat);
  door.position.set(0, 0.92, 2.32);
  houseGroup.add(walls, roof, door);
  houseGroup.position.set(0, 0.16, -4.4); scene.add(houseGroup);

  // 洞穴入口
  const caveGroup = new THREE.Group();
  const caveRock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), mat(0x5d6d7e, 0.95));
  caveRock.scale.set(1.35, 1.05, 1.05); caveRock.position.y = 1.45; caveRock.castShadow = true;
  const caveMouth = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.35, 18), mat(0x0b0e14));
  caveMouth.rotation.x = Math.PI / 2; caveMouth.position.set(0, 1.05, 2.45);
  const caveArch = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.26, 10, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0.75 })
  );
  caveArch.position.set(0, 1.05, 2.52);
  const caveBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 1.3, 9.5, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  caveBeacon.position.set(0, 5.1, 2.45);
  const caveSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 8), sharedBarkMat);
  caveSignPost.position.set(2.4, 0.8, 2.6);
  const caveSignBoard = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.16), mat(0x2b2d42, 0.7));
  caveSignBoard.position.set(2.4, 1.55, 2.6);
  const caveSignGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.45, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 0.85 })
  );
  caveSignGlow.position.set(2.4, 1.55, 2.62);
  addGlowSprite(caveGroup, 0, 1.35, 2.6, 3.6);
  caveGroup.add(caveRock, caveMouth, caveArch, caveBeacon, caveSignPost, caveSignBoard, caveSignGlow);
  caveGroup.position.set(CAVE_DOOR_POS.x, 0.12, CAVE_DOOR_POS.z); scene.add(caveGroup);

  // 空島雲端傳送門（快速捷徑，對齊空島 120m 島面）
  const SKY_PORTAL_POS = { x: 0, z: -15.5 };
  const skyPortalGroup = new THREE.Group();
  const skyRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.65, 0.18, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0x90e0ef, emissive: 0x00b4d8, emissiveIntensity: 0.85 })
  );
  skyRing.rotation.x = Math.PI / 2; skyRing.position.y = 0.35;
  const skyPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 1.4, 11, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xcaf0f8, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
  );
  skyPillar.position.y = 5.8;
  addGlowSprite(skyPortalGroup, 0, 0.45, 0, 4.2);
  skyPortalGroup.add(skyRing, skyPillar);
  skyPortalGroup.position.set(SKY_PORTAL_POS.x, 0.14, SKY_PORTAL_POS.z);
  scene.add(skyPortalGroup);

  // 85-100m 雲霧天花板過渡帶（視覺上標示 100m 切換面）
  const cloudBandGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xdce6ee, roughness: 0.95, transparent: true, opacity: 0.62 });
  const cloudGeo = new THREE.DodecahedronGeometry(3.8, 1);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 14 + (i % 3) * 15;
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.scale.set(1.7, 0.55, 1.25);
    cloud.position.set(Math.cos(angle) * radius, 87 + (i % 4) * 3.8, Math.sin(angle) * radius);
    cloudBandGroup.add(cloud);
  }
  const ceilingMist = new THREE.Mesh(
    new THREE.CylinderGeometry(52, 54, 15, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xdce6ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  ceilingMist.position.y = 92.5;
  cloudBandGroup.add(ceilingMist);
  scene.add(cloudBandGroup);

  // 鈴鈴小舖帳篷
  const shopTent = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.6, 4), mat(0xf4a261));
  shopTent.position.set(10.5, 1.4, 0.5); shopTent.rotation.y = Math.PI / 4; scene.add(shopTent);

  // 路燈
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff0b3, emissive: 0xffd166, emissiveIntensity: 0.2 });
  glowMaterials.push(lampMat);
  [[-3.2, 2.2], [3.2, 2.2], [8.2, 2.8], [-2.0, 14.0], [2.0, 14.0]].forEach(([lx, lz]) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 6), mat(0x4a5568)); pole.position.y = 1.4;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lampMat); bulb.position.y = 2.9;
    g.add(pole, bulb); addGlowSprite(g, 0, 2.9, 0, 1.85);
    g.position.set(lx, 0.12, lz); scene.add(g);
  });

  // 果樹與松樹
  const trees = [];
  [[-9, -6, true], [-14, -1, true], [-11, 6, false], [12, -10, false], [15, 5, true], [13, 12, true], [-24, -18, true], [24, -18, false]].forEach(([x, z, hasFruit]) => {
    const tg = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.45, 2.0, 8), sharedBarkMat);
    trunk.position.y = 1.0; trunk.castShadow = true; tg.add(trunk);
    const foliage = new THREE.Mesh(
      hasFruit ? new THREE.SphereGeometry(1.5, 14, 12) : new THREE.ConeGeometry(1.75, 3.2, 9),
      mat(hasFruit ? 0x62b65a : 0x2f6647, 0.9)
    );
    foliage.position.y = hasFruit ? 2.85 : 3.1; foliage.castShadow = true; tg.add(foliage);
    const fruitMeshes = [];
    if (hasFruit) {
      [[0.9, 2.5, 1.0], [-0.9, 2.7, 0.9], [0.1, 2.2, -1.1]].forEach(([fx, fy, fz]) => {
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 8), mat(0xe63946, 0.4));
        a.position.set(fx, fy, fz); tg.add(a); fruitMeshes.push(a);
      });
    }
    tg.position.set(x, 0.12, z); scene.add(tg);
    const ts = makeContactShadow(1.3); ts.position.set(x, 0.14, z); scene.add(ts);
    trees.push({ x, z, group: tg, hasFruit, fruitMeshes, cooldown: 0, hits: 0, shakeT: 0, respawn: 0 });
  });

  // 木頭與石頭節點
  const woodNodes = [[-16, -2], [-22, 10], [18, 16], [22, -18]].map(([wx, wz]) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 8), sharedBarkMat);
    g.position.set(wx, 0.55, wz); scene.add(g);
    return { x: wx, z: wz, group: g, cooldown: 0 };
  });
  const rockNodes = [[14, 18], [-26, 2], [26, -8]].map(([rx, rz]) => {
    const g = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), mat(0x9aa5b1));
    g.scale.set(1.2, 0.78, 1.0); g.position.set(rx, 0.55, rz); scene.add(g);
    return { x: rx, z: rz, group: g, cooldown: 0, hits: 0, shakeT: 0 };
  });

  // 蝴蝶
  const bugNodes = [[-6, 8], [12, 6], [-18, 14], [20, -2]].map(([bx, bz], i) => {
    const g = new THREE.Group();
    const wMat = new THREE.MeshBasicMaterial({ color: [0xff8fab, 0xffe066, 0x90dbf4, 0xc77dff][i % 4], side: THREE.DoubleSide });
    const wL = new THREE.Mesh(new THREE.CircleGeometry(0.24, 6), wMat); wL.position.x = -0.18;
    const wR = wL.clone(); wR.position.x = 0.18;
    g.add(wL, wR); g.position.set(bx, 1.5, bz); scene.add(g);
    return { x: bx, z: bz, homeX: bx, homeZ: bz, group: g, wL, wR, cooldown: 0, phase: Math.random() * 6 };
  });

  // 撿拾物（貝殼、星星）
  const pickups = [
    { type: 'shell', x: -16, z: 14 }, { type: 'shell', x: 18, z: 34 },
    { type: 'star', x: -5, z: -8 }, { type: 'star', x: 6, z: 6 },
    { type: 'star', x: 0, z: 16, y: 6.5 }, { type: 'star', x: 18, z: -14, y: 8.5 }
  ].map(p => {
    const mesh = p.type === 'shell'
      ? new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), mat(0xffd6e0))
      : new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc300, emissiveIntensity: 0.5 }));
    mesh.position.set(p.x, p.y ?? (p.type === 'shell' ? 0.25 : 0.65), p.z); scene.add(mesh);
    return { ...p, mesh, collected: false, respawn: 0 };
  });

  // 5 位 NPC
  const npcs = [
    { id: 'duck', name: '小黃鴨 呱呱', x: -4.2, z: 6.2, wanderR: 8.0, canWander: true },
    { id: 'bunny', name: '奶油兔 露露', x: 6.8, z: -2.2, wanderR: 9.0, canWander: true },
    { id: 'fox', name: '小狐狸 鈴鈴（店主）', x: 10.5, z: 1.8, wanderR: 1.5, canWander: false },
    { id: 'penguin', name: '胖企鵝 企鵝', x: -12.0, z: 20.0, wanderR: 9.0, canWander: true },
    { id: 'dino', name: '小恐龍 咚咚', x: 16.0, z: -12.0, wanderR: 9.0, canWander: true }
  ].map(n => {
    const g = makeCreature(n.id); g.position.set(n.x, 0.12, n.z); scene.add(g);
    const ns = makeContactShadow(0.68); ns.position.set(n.x, 0.14, n.z); scene.add(ns);
    return { ...n, group: g, shadow: ns, homeX: n.x, homeZ: n.z, targetX: n.x, targetZ: n.z, waitTimer: 1.5, phase: Math.random() * 6 };
  });

  // 流星許願
  const wishStarMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd166, emissiveIntensity: 1.2 }));
  wishStarMesh.visible = false; scene.add(wishStarMesh);
  let wishActive = false, wishTimer = 10;

  // 雙層海浪泡沫與捲浪
  const foamRing = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS - 0.6, ISLAND_RADIUS + 2.2, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  foamRing.rotation.x = -Math.PI / 2; foamRing.position.y = -0.06; scene.add(foamRing);
  const foamRingOuter = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS + 2.5, ISLAND_RADIUS + 4.8, 48), new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  foamRingOuter.rotation.x = -Math.PI / 2; foamRingOuter.position.y = -0.14; scene.add(foamRingOuter);

  const rollingWaveMat = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const rollingWave = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS + 1.2, ISLAND_RADIUS + 6.5, 48), rollingWaveMat);
  rollingWave.rotation.x = -Math.PI / 2; rollingWave.position.y = -0.52; scene.add(rollingWave);

  // 煙囪煙霧池
  const smokePool = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
    m.position.set(1.5, 5.15, -0.6);
    m.userData = { age: i * 0.45, life: 2.8 };
    scene.add(m);
    return m;
  });

  // 釣魚浮標
  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mat(0xe63946));
  bobber.visible = false; scene.add(bobber);
  let fishPhase = 'idle', fishTimer = 0;

  // --- 新增：島嶼中央草地色差圈與活動營地/許願燈籠（保留原有全部內容） ---
  const islandExtrasGroup = new THREE.Group();
  // 中央活動草坪色差標記（與外圈草地、沙灘做出層次，不影響原有地形碰撞）
  const innerPlazaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 12.2, 0.08, 36),
    mat(0xa3e07d, 0.9)
  );
  innerPlazaDisc.position.set(0, 0.16, 4.5);
  innerPlazaDisc.receiveShadow = true;
  islandExtrasGroup.add(innerPlazaDisc);

  const innerPlazaRim = new THREE.Mesh(
    new THREE.RingGeometry(11.2, 11.8, 36),
    new THREE.MeshStandardMaterial({ color: 0xf4d58d, roughness: 0.85, side: THREE.DoubleSide })
  );
  innerPlazaRim.rotation.x = -Math.PI / 2;
  innerPlazaRim.position.set(0, 0.21, 4.5);
  islandExtrasGroup.add(innerPlazaRim);

  // 額外一棟海邊木屋/涼亭（裝飾＋可互動領取島嶼迎賓禮）
  const PAVILION_POS = { x: 8.5, z: 14.5 };
  const pavilionGroup = new THREE.Group();
  const pavBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.35, 8), mat(0xe6ccb2, 0.85));
  pavBase.position.y = 0.18;
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(3.3, 2.1, 8), mat(0x74c0fc, 0.78));
  pavRoof.position.y = 3.2;
  pavilionGroup.add(pavBase, pavRoof);
  [[1.8, 1.8], [-1.8, 1.8], [1.8, -1.8], [-1.8, -1.8]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.3, 8), sharedBarkMat);
    col.position.set(px, 1.25, pz);
    pavilionGroup.add(col);
  });
  pavilionGroup.position.set(PAVILION_POS.x, 0.12, PAVILION_POS.z);
  islandExtrasGroup.add(pavilionGroup);

  // 額外幾棵裝飾樹（補滿空曠角落，不擋主路徑）
  [[28, 14, true], [-30, -10, false]].forEach(([ex, ez, isFruit]) => {
    const eg = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.8, 8), sharedBarkMat);
    tr.position.y = 0.9;
    const cr = new THREE.Mesh(
      isFruit ? new THREE.SphereGeometry(1.3, 12, 10) : new THREE.ConeGeometry(1.5, 2.8, 8),
      mat(isFruit ? 0x74c69d : 0x40916c, 0.9)
    );
    cr.position.y = 2.4;
    eg.add(tr, cr);
    eg.position.set(ex, 0.12, ez);
    islandExtrasGroup.add(eg);
  });

  // 島嶼許願燈籠活動節點（可互動祈福拿鈴錢/星星，有冷卻時間）
  const LANTERN_POS = { x: -7.5, z: 12.5 };
  const lanternGroup = new THREE.Group();
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.9, 8), sharedBarkMat);
  lanternPost.position.y = 0.95;
  const lanternCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.52, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xff9f1c, emissiveIntensity: 0.95 })
  );
  lanternCore.position.y = 2.25;
  addGlowSprite(lanternGroup, 0, 2.25, 0, 2.8);
  lanternGroup.add(lanternPost, lanternCore);
  lanternGroup.position.set(LANTERN_POS.x, 0.12, LANTERN_POS.z);
  islandExtrasGroup.add(lanternGroup);
  let lanternCooldown = 0;
  let pavilionCooldown = 0;

  scene.add(islandExtrasGroup);

  // 擺設群組
  const placedGroup = new THREE.Group();
  scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'island').forEach(it => {
      const m = buildCraftMesh(it.type); m.position.set(it.x, 0.12, it.z); placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  function applyPalette(themeId) {
    const p = PALETTES.find(x => x.id === themeId) || PALETTES[0];
    state.paletteTheme = p.id;
    grassMat.color.setHex(p.grass); pathMat.color.setHex(p.path); sandMat.color.setHex(p.sand); roofMat.color.setHex(p.roof);
    saveState(); showToast(`🎨 已切換島嶼配色：${p.name}`);
  }

  function applyTimePreset() {
    const pr = TIME_PRESETS[state.timeMode % 3];
    scene.background.setHex(pr.sky); scene.fog.color.setHex(pr.fog);
    sunLight.color.setHex(pr.sun); sunLight.intensity = pr.sunInt;
    ambLight.color.setHex(pr.amb); ambLight.intensity = pr.ambInt;
    glowMaterials.forEach(m => {
      if ('emissiveIntensity' in m) m.emissiveIntensity = pr.glow;
    });
    glowSprites.forEach(sp => { sp.material.opacity = Math.min(0.82, pr.glow * 0.45); });
    updateUI();
  }
  applyTimePreset();

  function startOrReelFishing(player) {
    if (fishPhase === 'idle') {
      fishPhase = 'waiting'; fishTimer = 1.6 + Math.random() * 2.2;
      bobber.position.set(PIER_FISH_POS.x, -0.35, PIER_FISH_POS.z + 2.4); bobber.visible = true;
      const b = document.getElementById('fish-banner');
      if (b) { b.textContent = '🎣 等待魚兒上鉤...'; b.classList.remove('bite'); b.style.display = 'block'; }
      sfx.splash();
    } else if (fishPhase === 'waiting') {
      fishPhase = 'idle'; bobber.visible = false;
      const b = document.getElementById('fish-banner');
      if (b) b.style.display = 'none';
      showToast('太早拉竿了，魚兒嚇跑了！');
    } else {
      fishPhase = 'idle'; bobber.visible = false;
      const b = document.getElementById('fish-banner');
      if (b) b.style.display = 'none';
      const r = Math.random();
      if (state.weather === 'rain' && r < 0.35) { state.fishSalmon++; unlockDex('fish', 'rain_eel', '🌈 雨虹鰻魚'); showToast('🎉 雨天限定！釣到雨虹鰻魚！'); }
      else if ((state.timeMode === 2 || state.weather === 'rain') && r < 0.62) { state.fishStar++; unlockDex('fish', 'star_fish', '🌟 發光海星'); showToast('✨ 釣到發光海星！'); }
      else if (r < 0.8) { state.fishSalmon++; unlockDex('fish', 'salmon', '🐠 鮭魚'); showToast('🎉 釣到鮭魚！'); }
      else { state.fishSmall++; unlockDex('fish', 'small', '🐟 小魚'); showToast('🎉 釣到小魚！'); }
      sfx.pick(); saveState(); updateUI();
    }
  }

  function getNearestTarget(player) {
    const px = player.position.x, pz = player.position.z;
    if (wishActive && state.timeMode === 2) return { kind: 'wish', label: '🌠 向流星許願！' };
    if (fishPhase !== 'idle') return { kind: 'fish', label: fishPhase === 'bite' ? '立刻收竿！' : '收起釣竿' };
    if (Math.hypot(px - HOUSE_DOOR_POS.x, pz - HOUSE_DOOR_POS.z) < 2.2) return { kind: 'enterHouse', label: '🚪 進入小屋' };
    if (Math.hypot(px - CAVE_DOOR_POS.x, pz - (CAVE_DOOR_POS.z + 2.45)) < 2.9) return { kind: 'enterCave', label: '⛏️ 進入地下洞穴（金拱門）' };
    if (Math.hypot(px - SKY_PORTAL_POS.x, pz - SKY_PORTAL_POS.z) < 2.8) return { kind: 'enterSky', label: '☁️ 快速前往空島（也可直接飛高）' };
    if (Math.hypot(px - PIER_FISH_POS.x, pz - PIER_FISH_POS.z) < 2.4) return { kind: 'fish', label: '🎣 在碼頭釣魚' };
    if (pavilionCooldown <= 0 && Math.hypot(px - PAVILION_POS.x, pz - PAVILION_POS.z) < 3.1) return { kind: 'pavilion', label: '🏮 海邊涼亭休息（+25 鈴錢）' };
    if (lanternCooldown <= 0 && Math.hypot(px - LANTERN_POS.x, pz - LANTERN_POS.z) < 2.8) return { kind: 'lantern', label: '✨ 點亮島嶼許願燈籠（+1 星星、+35 鈴錢）' };

    for (const n of npcs) if (Math.hypot(px - n.x, pz - n.z) < 2.4) return { kind: 'npc', data: n, label: `與 ${n.name} 對話` };
    for (const p of pickups) {
      const py = p.y ?? (p.type === 'shell' ? 0.25 : 0.65);
      if (!p.collected && Math.hypot(px - p.x, player.position.y + 0.8 - py, pz - p.z) < 2.5) return { kind: 'pickup', data: p, label: p.type === 'shell' ? '撿起貝殼' : '撿起星星碎片' };
    }
    for (const t of trees) if (t.respawn <= 0 && Math.hypot(px - t.x, pz - t.z) < 2.7) return { kind: 'tree', data: t, label: t.hasFruit ? '搖樹/砍樹' : '搖晃樹木' };
    for (const w of woodNodes) if (w.cooldown <= 0 && Math.hypot(px - w.x, pz - w.z) < 2.3) return { kind: 'wood', data: w, label: '撿起木頭' };
    for (const r of rockNodes) if (r.cooldown <= 0 && Math.hypot(px - r.x, pz - r.z) < 2.5) return { kind: 'rock', data: r, label: '敲擊石頭' };
    for (const b of bugNodes) if (b.cooldown <= 0 && Math.hypot(px - b.x, pz - b.z) < 2.4) return { kind: 'bug', data: b, label: '捕捉蝴蝶' };
    return null;
  }

  function interact(target, player) {
    if (target.kind === 'enterHouse') return switchScene('house', new THREE.Vector3(0, 0.16, 2.8), '進入溫馨小屋...');
    if (target.kind === 'enterCave') return switchScene('cave', new THREE.Vector3(0, 0.16, 5.2), '潛入地下洞穴...');
    if (target.kind === 'enterSky') return switchScene('sky', new THREE.Vector3(0, 120.12, 9.2), '飛向雲端空島...', { preserveFlight: true, fastFade: true });

    if (target.kind === 'pavilion') {
      pavilionCooldown = 25;
      state.bells += 25;
      sfx.pick();
      spawnBurst(player.position.x, player.position.y + 1.4, player.position.z, 8);
      showToast('🏮 在海邊涼亭歇息！+25 鈴錢');
      saveState(); updateUI(); return;
    }
    if (target.kind === 'lantern') {
      lanternCooldown = 25;
      state.stars += 1;
      state.bells += 35;
      state.wishesMade = (state.wishesMade || 0) + 1;
      unlockDex('stars', 'island_lantern', '🏮 島嶼許願燈籠');
      sfx.cash();
      spawnBurst(player.position.x, player.position.y + 1.6, player.position.z, 10);
      showToast('✨ 許願燈籠升空！+1 星星、+35 鈴錢');
      saveState(); updateUI(); return;
    }
    if (target.kind === 'wish') {
      wishActive = false; wishStarMesh.visible = false; wishTimer = 12;
      state.stars++; state.bells += 30; state.wishesMade = (state.wishesMade || 0) + 1;
      unlockDex('stars', 'wish_star', '🌠 許願流星');
      sfx.cash(); spawnBurst(player.position.x, player.position.y + 1.8, player.position.z, 10);
      showToast('🌠 許願成功！+1 星星、+30 鈴錢'); saveState(); updateUI(); return;
    }
    if (target.kind === 'pickup') {
      const p = target.data; p.collected = true; p.respawn = 20; p.mesh.visible = false;
      if (p.type === 'shell') { state.shells++; showToast('獲得 🐚 貝殼！'); } else { state.stars++; showToast('獲得 ✨ 星星碎片！'); }
      sfx.pick(); saveState(); updateUI(); return;
    }
    if (target.kind === 'tree') {
      const t = target.data; t.shakeT = 0.25; sfx.rustle();
      if (state.equippedTool === 'axe' || state.equippedTool === 'big_axe') {
        t.hits++; const need = state.equippedTool === 'big_axe' ? 3 : 5;
        if (t.hits >= need) { t.hits = 0; t.respawn = 30; t.group.visible = false; state.wood += 2; showToast('🪓 砍倒樹木！+2 木頭'); }
        else showToast(`🪓 劈砍中 (${t.hits}/${need})`);
      } else if (t.hasFruit && t.cooldown <= 0) {
        t.cooldown = 18; t.fruitMeshes.forEach(m => (m.visible = false)); state.apples += 2; showToast('搖下 🍎 蘋果 × 2！');
      } else if (Math.random() < 0.4) { state.bugs++; showToast('🦋 搖下一隻昆蟲！'); }
      sfx.pick(); saveState(); updateUI(); return;
    }
    if (target.kind === 'wood') { target.data.cooldown = 22; target.data.group.visible = false; state.wood++; sfx.rustle(); showToast('撿到 🪵 木頭！'); saveState(); updateUI(); return; }
    if (target.kind === 'rock') {
      const r = target.data; r.shakeT = 0.2;
      if (state.equippedTool === 'pickaxe') {
        r.hits++; sfx.pick();
        if (r.hits >= 4) { r.hits = 0; r.cooldown = 25; r.group.visible = false; state.stone++; showToast('⛏️ 敲碎石頭！+1 石頭'); }
        else showToast(`⛏️ 敲擊中 (${r.hits}/4)`);
      } else showToast('需要裝備 ⛏️ 十字鎬才能敲碎石頭喔！');
      saveState(); updateUI(); return;
    }
    if (target.kind === 'bug') {
      target.data.cooldown = 20; target.data.group.visible = false; state.bugs++;
      unlockDex('bugs', state.timeMode === 2 ? 'firefly' : 'common_butterfly', state.timeMode === 2 ? '✨ 螢火蟲' : '🦋 彩蝶');
      sfx.pick(); showToast('🦋 捕捉到昆蟲！'); saveState(); updateUI(); return;
    }
    if (target.kind === 'npc') {
      const n = target.data;
      if (n.id === 'fox') {
        showDialog(n.name, '歡迎來到鈴鈴小舖！要買帽子、工具或翅膀嗎？', () => openShop());
      } else if (n.id === 'duck') {
        if (!state.questDuckDone && state.apples >= 2) {
          state.apples -= 2; state.bells += 60; state.questDuckDone = true;
          showDialog(n.name, '哇！是新鮮蘋果！送你 60 鈴錢當謝禮～');
        } else {
          showDialog(n.name, '呱呱～幫我收集 2 顆蘋果，我就送你 60 鈴錢！');
        }
      } else if (n.id === 'bunny') {
        if (!state.questBunnyDone && state.shells >= 2) {
          state.shells -= 2; state.bells += 65; state.questBunnyDone = true;
          showDialog(n.name, '好漂亮的海邊貝殼，謝謝你！');
        } else {
          showDialog(n.name, '海邊常常有貝殼，帶 2 個來找我玩吧！');
        }
      } else if (n.id === 'penguin') {
        if (!state.questPenguinDone && (state.fishSmall + state.fishSalmon + state.fishStar) >= 1) {
          if (state.fishSmall > 0) state.fishSmall--; else if (state.fishSalmon > 0) state.fishSalmon--; else state.fishStar--;
          state.bells += 75; state.questPenguinDone = true;
          showDialog(n.name, '太棒了，有魚吃！收下這 75 鈴錢吧～');
        } else {
          showDialog(n.name, '碼頭可以釣魚喔！釣到 1 條魚來分享吧。');
        }
      } else {
        if (!state.questDinoDone && state.stars >= 1) {
          state.stars--; state.bells += 90; state.questDinoDone = true;
          showDialog(n.name, '吼～星星碎片閃閃發光！這是給你的 90 鈴錢。');
        } else {
          showDialog(n.name, '夜晚或高空會有星星碎片，找到 1 顆就來找我！');
        }
      }
      saveState(); updateUI();
    }
  }

  let borderHintCooldown = 0;
  function onHorizontalBorderCross(dir) {
    if (borderHintCooldown > 0) return;
    borderHintCooldown = 4.0;
    const angle = Math.atan2(dir.z, dir.x);
    const label = Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))
      ? (dir.x > 0 ? '東側海平線' : '西側海平線')
      : (dir.z > 0 ? '南側海平線' : '北側海平線');
    showToast(`🌊 已抵達${label}邊界（預留水平跨島切換）`);
  }

  function update(dt, elapsed, player) {
    if (borderHintCooldown > 0) borderHintCooldown = Math.max(0, borderHintCooldown - dt);
    if (lanternCooldown > 0) lanternCooldown = Math.max(0, lanternCooldown - dt);
    if (pavilionCooldown > 0) pavilionCooldown = Math.max(0, pavilionCooldown - dt);
    lanternCore.rotation.y += dt * 1.6;
    lanternCore.position.y = 2.25 + Math.sin(elapsed * 2.4) * 0.16;
    skyRing.rotation.z += dt * 0.85;
    cloudBandGroup.rotation.y += dt * 0.04;

    if (player) {
      const fogFactor = THREE.MathUtils.clamp((player.position.y - 85) / 15, 0, 1);
      cloudMat.opacity = 0.45 + fogFactor * 0.45;
    }

    // 海浪泡沫動畫
    foamRing.scale.setScalar(1 + Math.sin(elapsed * 1.8) * 0.025);
    foamRingOuter.scale.setScalar(1 + Math.cos(elapsed * 1.4) * 0.03);
    rollingWave.scale.setScalar(1 + ((elapsed * 0.15) % 1) * 0.08);
    rollingWaveMat.opacity = Math.max(0, 0.45 - ((elapsed * 0.15) % 1) * 0.45);

    // 煙囪煙霧
    smokePool.forEach((m) => {
      m.userData.age += dt;
      if (m.userData.age >= m.userData.life) m.userData.age = 0;
      const t = m.userData.age / m.userData.life;
      m.position.set(1.5 + Math.sin(elapsed * 1.5 + t * 5) * 0.45, 5.15 + t * 3.6, -0.6 - t * 0.8);
      m.scale.setScalar(0.6 + t * 1.8);
      m.material.opacity = (1 - t) * 0.5;
    });

    // NPC 漫步
    npcs.forEach((n) => {
      n.phase += dt * 4;
      if (n.canWander) {
        n.waitTimer -= dt;
        if (n.waitTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * n.wanderR;
          n.targetX = THREE.MathUtils.clamp(n.homeX + Math.cos(ang) * dist, -ISLAND_RADIUS + 4, ISLAND_RADIUS - 4);
          n.targetZ = THREE.MathUtils.clamp(n.homeZ + Math.sin(ang) * dist, -ISLAND_RADIUS + 4, ISLAND_RADIUS - 4);
          n.waitTimer = 2.0 + Math.random() * 3.5;
        }
        const dx = n.targetX - n.x, dz = n.targetZ - n.z, d = Math.hypot(dx, dz);
        if (d > 0.25) {
          const sp = Math.min(d, 1.8 * dt);
          n.x += (dx / d) * sp; n.z += (dz / d) * sp;
          n.group.rotation.y = Math.atan2(dx, dz);
        }
      }
      n.group.position.set(n.x, 0.12 + Math.abs(Math.sin(n.phase)) * 0.08, n.z);
      n.shadow.position.set(n.x, 0.14, n.z);
    });

    // 蝴蝶飛行
    bugNodes.forEach((b) => {
      if (b.cooldown > 0) { b.cooldown -= dt; if (b.cooldown <= 0) b.group.visible = true; return; }
      b.phase += dt * 2.2;
      b.x = b.homeX + Math.cos(b.phase) * 2.1;
      b.z = b.homeZ + Math.sin(b.phase * 1.3) * 2.1;
      b.group.position.set(b.x, 1.45 + Math.sin(b.phase * 2.4) * 0.35, b.z);
      b.wL.rotation.y = Math.sin(elapsed * 22) * 0.9;
      b.wR.rotation.y = -Math.sin(elapsed * 22) * 0.9;
    });

    // 樹木與資源重生
    trees.forEach((t) => {
      if (t.respawn > 0) { t.respawn -= dt; if (t.respawn <= 0) t.group.visible = true; }
      if (t.cooldown > 0) { t.cooldown -= dt; if (t.cooldown <= 0) t.fruitMeshes.forEach(m => (m.visible = true)); }
      if (t.shakeT > 0) { t.shakeT -= dt; t.group.rotation.z = Math.sin(elapsed * 45) * 0.08; } else t.group.rotation.z = 0;
    });
    woodNodes.forEach((w) => { if (w.cooldown > 0) { w.cooldown -= dt; if (w.cooldown <= 0) w.group.visible = true; } });
    rockNodes.forEach((r) => {
      if (r.cooldown > 0) { r.cooldown -= dt; if (r.cooldown <= 0) r.group.visible = true; }
      if (r.shakeT > 0) { r.shakeT -= dt; r.group.position.x = r.x + Math.sin(elapsed * 50) * 0.07; } else r.group.position.x = r.x;
    });
    pickups.forEach((p) => {
      if (p.collected) { p.respawn -= dt; if (p.respawn <= 0) { p.collected = false; p.mesh.visible = true; } }
      else if (p.type === 'star') p.mesh.rotation.y = elapsed * 1.8;
    });

    // 夜間流星許願
    if (state.timeMode === 2 && !wishActive) {
      wishTimer -= dt;
      if (wishTimer <= 0) { wishActive = true; wishStarMesh.visible = true; wishStarMesh.position.set(0, 5.2, -10); }
    }
    if (wishActive) {
      wishStarMesh.rotation.y = elapsed * 3;
      wishStarMesh.position.y = 4.6 + Math.sin(elapsed * 4) * 0.6;
    }

    // 釣魚計時
    if (fishPhase === 'waiting') {
      fishTimer -= dt;
      bobber.position.y = -0.35 + Math.sin(elapsed * 7) * 0.06;
      if (fishTimer <= 0) {
        fishPhase = 'bite';
        const b = document.getElementById('fish-banner');
        if (b) { b.textContent = '❗ 魚兒上鉤了！快按互動收竿！'; b.classList.add('bite'); }
        if (typeof sfx.bite === 'function') sfx.bite(); else sfx.splash();
      }
    } else if (fishPhase === 'bite') {
      bobber.position.y = -0.5 + Math.sin(elapsed * 26) * 0.14;
    }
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
    id: 'island',
    displayName: '🏝️ 主島',
    scene,
    floorY: 0.12,
    camOffset: new THREE.Vector3(0, 10, 13),
    boundsRadius: ISLAND_RADIUS,
    getNearestTarget,
    interact,
    onHorizontalBorderCross,
    applyPalette,
    applyTimePreset,
    rebuildPlacedItems,
    update,
    dispose
  };
}
