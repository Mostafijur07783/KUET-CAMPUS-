import * as THREE from 'three';
import { createLeafClusterTexture, createPalmFrondTexture } from './textures';

export interface BotanicalTreeSet {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds realistic multi-branch Bangladeshi campus trees (Rain Trees, Mango Trees,
 * Krishnachura Flame Trees, and Coconut Palms) using flared trunks, spreading limbs,
 * and layered alpha-cutout botanical leaf-card crowns at real surveyed coordinates.
 */
export function buildRealisticTrees(
  coords: Array<[number, number]>,
  contactShadowMap: THREE.CanvasTexture
): BotanicalTreeSet {
  const group = new THREE.Group();
  const greenLeafTex = createLeafClusterTexture('green');
  const krishnachuraTex = createLeafClusterTexture('krishnachura');
  const palmFrondTex = createPalmFrondTexture();

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4f3b2c,
    roughness: 0.96,
    metalness: 0.0,
  });

  const greenLeafMat = new THREE.MeshStandardMaterial({
    map: greenLeafTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
  });

  const krishnachuraMat = new THREE.MeshStandardMaterial({
    map: krishnachuraTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });

  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: palmFrondTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.34,
  });

  // Partition trees deterministically across 3 authentic species
  const rainList: Array<[number, number, number]> = [];
  const flameList: Array<[number, number, number]> = [];
  const palmList: Array<[number, number, number]> = [];

  coords.forEach(([x, z], idx) => {
    const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    const r = h - Math.floor(h);
    const scale = 0.82 + ((idx * 17) % 10) * 0.048;
    if (r < 0.62) rainList.push([x, z, scale]);
    else if (r < 0.83) flameList.push([x, z, scale]);
    else palmList.push([x, z, scale]);
  });

  // Helper: build curved/tapered trunk & angled limb segment matrices via InstancedMesh
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 4.4, 7);
  const rootGeo = new THREE.ConeGeometry(0.65, 1.35, 6);
  const branchGeo = new THREE.CylinderGeometry(0.06, 0.16, 2.8, 5);
  const leafCardGeo = new THREE.PlaneGeometry(3.4, 3.4);

  const dummy = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();

  // --- 1 & 2. BROADLEAF TREES (Rain Tree + Krishnachura) ---
  const buildBroadleafSpecies = (
    list: Array<[number, number, number]>,
    leafMat: THREE.MeshStandardMaterial,
    umbrellaSpread: number,
    heightFactor: number,
    tintA: number,
    tintB: number
  ) => {
    if (list.length === 0) return;

    const BRANCHES_PER_TREE = 4;
    const CARDS_PER_TREE = 9; // rich multi-layered crossed botanical foliage tufts

    const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
    const roots = new THREE.InstancedMesh(rootGeo, barkMat, list.length);
    const branches = new THREE.InstancedMesh(branchGeo, barkMat, list.length * BRANCHES_PER_TREE);
    const foliage = new THREE.InstancedMesh(leafCardGeo, leafMat, list.length * CARDS_PER_TREE);
    const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(6.8, 6.8).rotateX(-Math.PI / 2), shadowMat, list.length);

    trunks.castShadow = true;
    trunks.receiveShadow = true;
    foliage.castShadow = true;
    foliage.receiveShadow = true;

    const colA = new THREE.Color(tintA);
    const colB = new THREE.Color(tintB);
    const tmpCol = new THREE.Color();

    let bIdx = 0;
    let fIdx = 0;

    list.forEach(([x, z, sc], i) => {
      const yaw = (i * 2.3999) % (Math.PI * 2);
      const leanX = Math.sin(i * 1.7) * 0.06;
      const leanZ = Math.cos(i * 1.3) * 0.06;
      const s = sc * heightFactor;

      // Ground contact shadow
      dummy.position.set(x, 0.045, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s * umbrellaSpread * 0.85, 1, s * umbrellaSpread * 0.85);
      dummy.updateMatrix();
      shadows.setMatrixAt(i, dummy.matrix);

      // Flared root buttress
      dummy.position.set(x, 0.55 * s, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      roots.setMatrixAt(i, dummy.matrix);

      // Tapered trunk
      dummy.position.set(x, 2.2 * s, z);
      dummy.rotation.set(leanX, yaw, leanZ);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // 4 spreading woody limbs
      for (let b = 0; b < BRANCHES_PER_TREE; b++) {
        const ba = yaw + (b / BRANCHES_PER_TREE) * Math.PI * 2 + Math.sin(i + b) * 0.25;
        const tilt = 0.68 + (b % 2) * 0.22;
        const bx = x + Math.sin(ba) * 0.95 * s * umbrellaSpread;
        const bz = z + Math.cos(ba) * 0.95 * s * umbrellaSpread;
        const by = (3.85 + (b % 2) * 0.45) * s;

        euler.set(Math.cos(ba) * tilt, 0, -Math.sin(ba) * tilt);
        q.setFromEuler(euler);
        dummy.position.set(bx, by, bz);
        dummy.quaternion.copy(q);
        dummy.scale.set(s, s * (0.95 + (b % 2) * 0.2), s);
        dummy.updateMatrix();
        branches.setMatrixAt(bIdx++, dummy.matrix);
      }

      // 9 overlapping botanical leaf-card tufts across upper & outer crown
      tmpCol.copy(colA).lerp(colB, ((i * 37) % 10) / 9);
      for (let c = 0; c < CARDS_PER_TREE; c++) {
        let cx = x;
        let cy = 5.4 * s;
        let cz = z;
        let rx = 0;
        let ry = yaw + c * 1.1;
        let rz = 0;
        let cScale = s * 1.05;

        if (c < 4) {
          // Outer limb leaf fans (angled slightly upward like real canopy umbrellas)
          const ba = yaw + (c / 4) * Math.PI * 2 + Math.sin(i + c) * 0.22;
          cx += Math.sin(ba) * 1.95 * s * umbrellaSpread;
          cz += Math.cos(ba) * 1.95 * s * umbrellaSpread;
          cy = (4.65 + (c % 2) * 0.55) * s;
          rx = -Math.PI / 2 + 0.35 + (c % 2) * 0.14;
          rz = ba;
          cScale = s * (1.12 + (c % 2) * 0.16);
        } else if (c < 7) {
          // Crossed upright inner crown volume cards (give 3D silhouette from side views!)
          const ca = yaw + ((c - 4) / 3) * Math.PI;
          cx += Math.sin(ca) * 0.5 * s;
          cz += Math.cos(ca) * 0.5 * s;
          cy = 5.15 * s;
          rx = (c % 2 === 0 ? 1 : -1) * 0.22;
          ry = ca;
          cScale = s * 1.15;
        } else {
          // Sunlit crown cap horizontal layers
          cy = (c === 7 ? 5.95 : 6.55) * s;
          rx = -Math.PI / 2 + 0.12 * (c === 7 ? 1 : -1);
          ry = yaw + c;
          cScale = s * (c === 7 ? 1.25 : 0.92);
        }

        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.setScalar(cScale);
        dummy.updateMatrix();
        foliage.setMatrixAt(fIdx, dummy.matrix);
        foliage.setColorAt(fIdx, tmpCol);
        fIdx++;
      }
    });

    trunks.computeBoundingSphere();
    roots.computeBoundingSphere();
    branches.computeBoundingSphere();
    foliage.computeBoundingSphere();
    shadows.computeBoundingSphere();

    group.add(shadows, roots, trunks, branches, foliage);
  };

  buildBroadleafSpecies(rainList, greenLeafMat, 1.0, 1.05, 0x8cc785, 0xd8edd0);
  buildBroadleafSpecies(flameList, krishnachuraMat, 1.2, 0.98, 0xffd8c8, 0xffffff);

  // --- 3. COCONUT / ROYAL PALMS ---
  if (palmList.length > 0) {
    // Graceful curved ringed palm trunk
    const palmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.35, 2.8, 0.1),
      new THREE.Vector3(0.55, 5.8, -0.1),
      new THREE.Vector3(0.25, 8.8, 0),
    ]);
    const pTrunkGeo = new THREE.TubeGeometry(palmCurve, 10, 0.22, 7, false);

    // Arching curved pinnate frond blade geometry
    const frondGeo = new THREE.PlaneGeometry(1.65, 4.4, 2, 6);
    const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < fPos.count; k++) {
      const y = fPos.getY(k); // -2.2 .. +2.2
      const u = (y + 2.2) / 4.4; // 0 = base at crown, 1 = drooping tip
      fPos.setY(k, u * 4.1);
      fPos.setZ(k, -Math.pow(u, 1.7) * 1.85 + Math.sin(u * Math.PI) * 0.45);
    }
    frondGeo.computeVertexNormals();

    const FRONDS_PER_PALM = 9;
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, barkMat, palmList.length);
    const pFronds = new THREE.InstancedMesh(frondGeo, palmFrondMat, palmList.length * FRONDS_PER_PALM);
    const pShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), shadowMat, palmList.length);
    pTrunks.castShadow = true;
    pFronds.castShadow = true;

    let pfIdx = 0;
    palmList.forEach(([x, z, sc], i) => {
      const yaw = (i * 1.9) % (Math.PI * 2);
      const s = sc * 1.02;

      dummy.position.set(x, 0.045, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      pShadows.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      // Crown top position matches end of curved trunk rotated by yaw
      const crownX = x + Math.cos(yaw) * 0.25 * s;
      const crownZ = z - Math.sin(yaw) * 0.25 * s;
      const crownY = 8.75 * s;

      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        const fa = yaw + (f / FRONDS_PER_PALM) * Math.PI * 2 + (f % 2) * 0.14;
        const droop = f % 2 === 0 ? 1.05 : 1.38;
        dummy.position.set(crownX, crownY, crownZ);
        dummy.rotation.set(0, fa, 0);
        dummy.rotateX(droop);
        dummy.scale.setScalar(s * (0.9 + (f % 3) * 0.08));
        dummy.updateMatrix();
        pFronds.setMatrixAt(pfIdx++, dummy.matrix);
      }
    });

    pTrunks.computeBoundingSphere();
    pFronds.computeBoundingSphere();
    pShadows.computeBoundingSphere();
    group.add(pShadows, pTrunks, pFronds);
  }

  return {
    group,
    dispose: () => {
      greenLeafTex.dispose();
      krishnachuraTex.dispose();
      palmFrondTex.dispose();
      barkMat.dispose();
      greenLeafMat.dispose();
      krishnachuraMat.dispose();
      palmFrondMat.dispose();
      shadowMat.dispose();
    },
  };
}
