import * as THREE from 'three';
import { mat, buildCraftMesh } from '../js/state-audio.js';

export function createHouseScene({ state, switchScene, showDialog, showToast, updateUI, saveState }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2d2219);
  scene.add(new THREE.AmbientLight(0xffe9c7, 0.9));
  const lamp = new THREE.PointLight(0xffcf87, 1.4, 22); lamp.position.set(0, 4.5, 0); scene.add(lamp);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 8.5), mat(0xc69c6d)); floor.position.y = -0.15; scene.add(floor);
  const rug = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 3.0), mat(0xe5989b)); rug.position.set(0, 0.03, 0.6); scene.add(rug);

  const wallMat = mat(0xf6ead6);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 0.3), wallMat); backWall.position.set(0, 2.1, -4.25);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 8.5), wallMat); leftWall.position.set(-5, 2.1, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 8.5), wallMat); rightWall.position.set(5, 2.1, 0);
  scene.add(backWall, leftWall, rightWall);

  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 3.0), mat(0x9c6644)); bedFrame.position.set(-3.1, 0.28, -2.0);
  const bedSheet = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.25, 2.4), mat(0x90dbf4)); bedSheet.position.set(-3.1, 0.6, -1.8);
  scene.add(bedFrame, bedSheet);

  const exitMat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 1.0), mat(0x6ab04c)); exitMat.position.set(0, 0.04, 3.4); scene.add(exitMat);

  const placedGroup = new THREE.Group(); scene.add(placedGroup);
  function rebuildPlacedItems() {
    placedGroup.clear();
    (state.placedItems || []).filter(it => it.scene === 'house').forEach(it => {
      const m = buildCraftMesh(it.type); m.position.set(it.x, 0.05, it.z); placedGroup.add(m);
    });
  }
  rebuildPlacedItems();

  return {
    id: 'house',
    displayName: '🏠 小屋',
    boundsBox: { x: 4.2, z: 3.5 },
    camOffset: new THREE.Vector3(0, 7.2, 8.5),
    scene,
    rebuildPlacedItems,
    getNearestTarget(player) {
      const px = player.position.x, pz = player.position.z;
      if (Math.hypot(px, pz - 3.2) < 1.8) return { kind: 'exitHouse', label: '🚪 走出小屋' };
      if (Math.hypot(px - (-3.1), pz - (-1.2)) < 2.2) return { kind: 'bed', label: '🛏️ 床上休息（切換日夜）' };
      return null;
    },
    interact(target) {
      if (target.kind === 'exitHouse') return switchScene('island', new THREE.Vector3(0, 0.16, 1.4), '回到陽光主島...');
      if (target.kind === 'bed') {
        state.timeMode = (state.timeMode + 1) % 3;
        saveState(); updateUI();
        showDialog('休息一下', '你在暖呼呼的床上睡了一覺，時間推進到下個時段了！');
      }
    }
  };
}
