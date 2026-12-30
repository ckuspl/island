import * as THREE from 'three';
import { mat, buildCraftMesh } from '../js/state-audio.js';

export function createCaveScene({ state, switchScene, showToast, updateUI, saveState, sfx }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10141a);
  scene.fog = new THREE.Fog(0x10141a, 10, 28);
  scene.add(new THREE.AmbientLight(0x37474f, 0.75));

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 0.4, 24), mat(0x37474f, 0.95));
  floor.position.y = -0.2; scene.add(floor);

  const crystals = [[-4.5, -3.5, 0x00e5ff], [4.5, -3.0, 0xd500f9], [0, -5.8, 0x00e676]].map(([cx, cz, col]) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.85 }));
    m.position.set(cx, 1.1, cz); scene.add(m);
    const light = new THREE.PointLight(col, 2.2, 9); light.position.set(cx, 1.8, cz); scene.add(light);
    return { x: cx, z: cz, mesh: m, cooldown: 0 };
  });

  const exitRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 24), new THREE.MeshStandardMaterial({ color: 0xffd54f, side: THREE.DoubleSide }));
  exitRing.rotation.x = -Math.PI / 2; exitRing.position.set(0, 0.05, 6.2); scene.add(exitRing);

  const placedGroup = new THREE.Group(); scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'cave').forEach(it => {
      const m = buildCraftMesh(it.type); m.position.set(it.x, 0.05, it.z); placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  return {
    id: 'cave',
    displayName: '⛏️ 洞穴',
    boundsRadius: 8.5,
    camOffset: new THREE.Vector3(0, 8.5, 10.5),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px, pz - 6.2) < 2.2) return { kind: 'exitCave', label: '🪜 回到陽光主島' };
      for (const c of crystals) if (c.cooldown <= 0 && Math.hypot(px - c.x, pz - c.z) < 2.2) return { kind: 'mine', data: c, label: '💎 開採發光礦石' };
      return null;
    },
    interact(target) {
      if (target.kind === 'exitCave') return switchScene('island', new THREE.Vector3(-12, 0.16, -11.2), '回到陽光主島...');
      if (target.kind === 'mine') {
        target.data.cooldown = 20; target.data.mesh.visible = false;
        state.stone += 2; state.bells += 25; sfx.cash(); saveState(); updateUI();
        showToast('💎 開採成功！+2 石頭、+25 鈴錢');
      }
    },
    update(dt, elapsed) {
      crystals.forEach((c, i) => {
        if (c.cooldown > 0) { c.cooldown -= dt; if (c.cooldown <= 0) c.mesh.visible = true; }
        c.mesh.rotation.y += dt * 1.2;
        c.mesh.position.y = 1.1 + Math.sin(elapsed * 2 + i) * 0.2;
      });
    }
  };
}
