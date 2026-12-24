import * as THREE from 'three';
import {
  COLLECTIBLE_GEARS,
  KUET_BUS_STOPS,
  pointInPolygon,
  REAL_BUILDINGS,
  REAL_LANDMARK_NODES,
  REAL_ROADS,
  REAL_TREES,
  REAL_WATERS,
  RealBuilding,
} from '../data/kuetMap';
import { RealWater } from '../data/kuetRealGeo';
import { CAMPUS_QUESTS } from '../data/quests';
import { createKuetBus, KuetBusInstance } from './kuetBus';
import {
  createBuildingLabelTexture,
  createSignTexture,
  ProceduralTexturePack,
} from './textures';
import { buildRealisticTrees } from './treeBuilder';

export interface CampusSceneRefs {
  waterMeshes: THREE.Mesh[];
  lampLights: THREE.MeshStandardMaterial[];
  windowMaterials: THREE.MeshStandardMaterial[];
  flagMesh: THREE.Mesh | null;
  questBeacons: Map<string, THREE.Group>;
  relayBeacons: Map<string, THREE.Group>;
  gearMeshes: Map<string, THREE.Group>;
  buses: KuetBusInstance[];
  dispose: () => void;
}

/**
 * Helper: build a THREE.Shape from world [x, z] coordinates such that
 * after calling `geometry.rotateX(-Math.PI / 2)`, every vertex lands at (x, y_height, +z).
 * (Right-handed rotateX(-PI/2): (x, y, z) -> (x, z, -y), so shape (x, -z) -> world (x, +z)).
 */
function polyToShape(poly: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  poly.forEach(([px, pz], idx) => {
    if (idx === 0) shape.moveTo(px, -pz);
    else shape.lineTo(px, -pz);
  });
  shape.closePath();
  return shape;
}

export function buildKuetCampus(
  scene: THREE.Scene,
  tex: ProceduralTexturePack
): CampusSceneRefs {
  const campusGroup = new THREE.Group();
  scene.add(campusGroup);

  const waterMeshes: THREE.Mesh[] = [];
  const lampLights: THREE.MeshStandardMaterial[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const questBeacons = new Map<string, THREE.Group>();
  const relayBeacons = new Map<string, THREE.Group>();
  const gearMeshes = new Map<string, THREE.Group>();
  const disposableTex: THREE.Texture[] = [];

  // Shared PBR Materials (fast batching, zero GC duplication across 142 real buildings)
  const sharedGrassMat = new THREE.MeshStandardMaterial({
    map: tex.grassMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  const sharedConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xe4ddd0,
    roughness: 0.85,
    metalness: 0.02,
  });

  const sharedDarkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262d34,
    roughness: 0.36,
    metalness: 0.82,
  });

  const sharedWindowMat = new THREE.MeshStandardMaterial({
    map: tex.windowMap,
    emissive: 0xffd082,
    emissiveMap: tex.windowEmissiveMap,
    emissiveIntensity: 0.0,
    roughness: 0.16,
    metalness: 0.45,
  });
  windowMaterials.push(sharedWindowMat);

  const sharedLampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffc86b,
    emissiveIntensity: 0.18,
    roughness: 0.2,
  });
  lampLights.push(sharedLampGlowMat);

  // Category materials for extruded real-footprint buildings
  const wallMats: Record<RealBuilding['cat'], THREE.MeshStandardMaterial> = {
    academic: new THREE.MeshStandardMaterial({
      color: 0xac4a36, // KUET terracotta red brick
      roughness: 0.84,
      metalness: 0.02,
    }),
    hall: new THREE.MeshStandardMaterial({
      color: 0xb75b45, // Warm residential hall brick
      roughness: 0.85,
      metalness: 0.02,
    }),
    admin: new THREE.MeshStandardMaterial({
      color: 0xe8e0d2, // Cream administrative stone facade
      roughness: 0.78,
      metalness: 0.04,
    }),
    amenity: new THREE.MeshStandardMaterial({
      color: 0xd9cebc, // Auditorium / Cafeteria / Medical cream
      roughness: 0.8,
      metalness: 0.04,
    }),
    general: new THREE.MeshStandardMaterial({
      color: 0xc9beae,
      roughness: 0.88,
      metalness: 0.02,
    }),
  };

  const roofMats: Record<RealBuilding['cat'], THREE.MeshStandardMaterial> = {
    academic: new THREE.MeshStandardMaterial({ color: 0x706962, roughness: 0.92 }),
    hall: new THREE.MeshStandardMaterial({ color: 0x6b6058, roughness: 0.92 }),
    admin: new THREE.MeshStandardMaterial({ color: 0x804237, roughness: 0.86 }),
    amenity: new THREE.MeshStandardMaterial({ color: 0x5c696d, roughness: 0.84 }),
    general: new THREE.MeshStandardMaterial({ color: 0x7f786e, roughness: 0.94 }),
  };

  // 1. EXTENDED TERRAIN GROUND
  const groundGeo = new THREE.PlaneGeometry(1100, 1100);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, sharedGrassMat);
  ground.receiveShadow = true;
  campusGroup.add(ground);

  // 2. REAL SURVEYED ROADS (36 polylines from OpenStreetMap / Google Maps alignment)
  const mainAsphaltMat = new THREE.MeshStandardMaterial({
    map: tex.asphaltMap,
    color: 0x3b4046,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const serviceRoadMat = new THREE.MeshStandardMaterial({
    color: 0x4b5158,
    roughness: 0.9,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const laneDashMat = new THREE.MeshBasicMaterial({
    color: 0xe6d6a6,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  for (const road of REAL_ROADS) {
    const isMajor = road.hw === 'secondary' || road.name.includes('কুয়েট') || road.name.includes('Teligati');
    const roadW = isMajor ? Math.max(road.width, 6.2) : Math.max(road.width, 4.2);
    const yLevel = isMajor ? 0.065 : 0.055;
    const mat = isMajor ? mainAsphaltMat : serviceRoadMat;

    for (let i = 0; i < road.pts.length - 1; i++) {
      const [x1, z1] = road.pts[i];
      const [x2, z2] = road.pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.2) continue;
      const angle = Math.atan2(x2 - x1, z2 - z1);

      const segGeo = new THREE.BoxGeometry(roadW, 0.06, len + roadW * 0.45);
      const seg = new THREE.Mesh(segGeo, mat);
      seg.position.set((x1 + x2) / 2, yLevel, (z1 + z2) / 2);
      seg.rotation.y = angle;
      seg.receiveShadow = true;
      campusGroup.add(seg);

      // Subtle dashed lane markings along major roads (Teligati & KUET Main Road)
      if (isMajor && len > 6) {
        const dashCount = Math.floor(len / 5.5);
        for (let d = 0; d < dashCount; d++) {
          const t = (d + 0.5) / dashCount;
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.2).rotateX(-Math.PI / 2), laneDashMat);
          dash.position.set(x1 + (x2 - x1) * t, yLevel + 0.036, z1 + (z2 - z1) * t);
          dash.rotation.y = angle;
          campusGroup.add(dash);
        }
      }
    }
  }

  // Roundabout plaza circle around Durbar Bangla (-13.18, 14.15)
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.8, 0.09, 32),
    sharedConcreteMat
  );
  plazaRing.position.set(-13.18, 0.045, 14.15);
  plazaRing.receiveShadow = true;
  campusGroup.add(plazaRing);

  // 3. CENTRAL PLAYGROUND (Real surveyed position between Auditorium, KUET Lake, & Shaheed Minar)
  buildCentralField(campusGroup, tex, sharedConcreteMat);

  // 4. REAL WATER BODIES (6 exact polygons: KUET Lake, KUET Dighi, Mosque Pond, etc.)
  const waterMat = new THREE.MeshPhysicalMaterial({
    map: tex.waterMap,
    color: 0x248292,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x0f2d34, roughness: 1.0 });
  const bankMat = new THREE.MeshStandardMaterial({ color: 0x8f523e, roughness: 0.9 });

  for (const w of REAL_WATERS) {
    const mesh = buildRealWaterBody(campusGroup, w, waterMat, bedMat, bankMat);
    waterMeshes.push(mesh);
  }

  // 5. ALL 142 REAL FOOTPRINT BUILDINGS + FLOATING TITLE LABELS
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x2a6d85, roughness: 0.45 });
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.82 });

  for (const b of REAL_BUILDINGS) {
    if (b.poly.length < 3) continue;
    buildRealBuilding(campusGroup, b, wallMats[b.cat], roofMats[b.cat], parapetMat, tankMat, sharedWindowMat, disposableTex);
  }

  // 6. ICONIC REAL-LOCATION LANDMARKS
  const flagMesh = buildDurbarBangla(campusGroup, tex, sharedConcreteMat);
  buildShaheedMinar(campusGroup);
  buildMainGate(campusGroup, sharedConcreteMat, sharedDarkMetalMat);
  buildPocketGate(campusGroup, sharedConcreteMat, sharedDarkMetalMat);
  buildKuet3DMonument(campusGroup);
  buildLandmarkNodeSigns(campusGroup, disposableTex);

  // 7. 5 KUET BUS STOP SHELTERS ALONG REAL ROADS
  buildBusStopShelters(campusGroup, sharedDarkMetalMat, disposableTex);

  // 8. REALISTIC BOTANICAL TREES (468 real surveyed coordinates, filtered clear of buildings/ponds)
  const cleanTreeCoords = REAL_TREES.filter(([tx, tz]) => {
    for (const b of REAL_BUILDINGS) {
      if (b.poly.length >= 3 && Math.abs(tx - b.cx) < 42 && Math.abs(tz - b.cz) < 42) {
        if (pointInPolygon(tx, tz, b.poly)) return false;
      }
    }
    for (const w of REAL_WATERS) {
      if (w.poly.length >= 3 && Math.abs(tx - w.cx) < 55 && Math.abs(tz - w.cz) < 55) {
        if (pointInPolygon(tx, tz, w.poly)) return false;
      }
    }
    return true;
  });
  const treeSet = buildRealisticTrees(cleanTreeCoords, tex.contactShadowMap);
  campusGroup.add(treeSet.group);

  // 9. STREETLAMPS ALONG MAIN KUET ROAD & ACADEMIC CORRIDOR
  buildCampusLamps(campusGroup, sharedDarkMetalMat, sharedLampGlowMat);

  // 10. INTERACTIVE KUET UNIVERSITY BUSES (Students can enter and sit inside!)
  const busParked = createKuetBus(
    'bus-parked',
    'KUET Bus · Durbar Bangla',
    'CAMPUS SHUTTLE · BOARD [E]',
    222.3, // Parked right at Durbar Bangla Stop (-12, 32)
    false,
    tex.contactShadowMap
  );
  const busShuttle = createKuetBus(
    'bus-shuttle',
    'KUET Express Shuttle',
    'FULBARIGATE ⇄ CAMPUS LOOP',
    86, // Starts near Shaheed Minar / KUET Dighi cruising smoothly West!
    true,
    tex.contactShadowMap
  );
  campusGroup.add(busParked.group, busShuttle.group);
  const buses: KuetBusInstance[] = [busParked, busShuttle];

  // 11. FLOATING QUEST BEACONS & HERITAGE RELAY TARGETS
  for (const q of CAMPUS_QUESTS) {
    const beacon = createBeaconGroup(0xe2a33d, false);
    beacon.position.set(q.x, 0.1, q.z);
    campusGroup.add(beacon);
    questBeacons.set(q.id, beacon);

    if (q.relayTargets) {
      for (const rt of q.relayTargets) {
        const rb = createBeaconGroup(0x38d996, true);
        rb.position.set(rt.x, 0.1, rt.z);
        rb.visible = false;
        campusGroup.add(rb);
        relayBeacons.set(rt.id, rb);
      }
    }
  }

  // 12. COLLECTIBLE BRASS GEARS
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf0b84c,
    emissive: 0x6b4408,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.9,
  });
  for (const g of COLLECTIBLE_GEARS) {
    const gearGroup = createBrassGearProp(brassMat);
    gearGroup.position.set(g.x, 1.3, g.z);
    campusGroup.add(gearGroup);
    gearMeshes.set(g.id, gearGroup);
  }

  return {
    waterMeshes,
    lampLights,
    windowMaterials,
    flagMesh,
    questBeacons,
    relayBeacons,
    gearMeshes,
    buses,
    dispose: () => {
      treeSet.dispose();
      for (const b of buses) b.dispose();
      for (const t of disposableTex) t.dispose();
      campusGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
        }
        if ((obj as THREE.Sprite).isSprite) {
          (obj as THREE.Sprite).material.dispose();
        }
      });
      Object.values(wallMats).forEach((m) => m.dispose());
      Object.values(roofMats).forEach((m) => m.dispose());
      sharedGrassMat.dispose();
      sharedConcreteMat.dispose();
      sharedDarkMetalMat.dispose();
      sharedWindowMat.dispose();
      sharedLampGlowMat.dispose();
      mainAsphaltMat.dispose();
      serviceRoadMat.dispose();
      laneDashMat.dispose();
      waterMat.dispose();
      bedMat.dispose();
      bankMat.dispose();
      tankMat.dispose();
      parapetMat.dispose();
      brassMat.dispose();
      scene.remove(campusGroup);
    },
  };
}

function buildRealBuilding(
  parent: THREE.Group,
  b: RealBuilding,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  parapetMat: THREE.Material,
  tankMat: THREE.Material,
  windowMat: THREE.Material,
  disposableTex: THREE.Texture[]
) {
  const shape = polyToShape(b.poly);
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: b.h,
    bevelEnabled: false,
  });
  extrudeGeo.rotateX(-Math.PI / 2);

  // Use multi-material: index 0 = top/bottom caps (roof), index 1 = extruded side walls
  const mesh = new THREE.Mesh(extrudeGeo, [roofMat, wallMat]);
  mesh.castShadow = b.levels >= 2;
  mesh.receiveShadow = true;
  parent.add(mesh);

  // Subtle cream roof parapet slab & floor string-course bands on multi-story campus blocks
  if (b.levels >= 2) {
    const capGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.16,
      bevelSegments: 1,
    });
    capGeo.rotateX(-Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, parapetMat);
    cap.position.y = b.h - 0.1;
    cap.receiveShadow = true;
    parent.add(cap);

    // Subtle mid-level window ribbon band on larger academic/hall buildings
    if (b.name && b.levels >= 3) {
      for (let f = 1; f < b.levels; f++) {
        const bandY = (b.h / b.levels) * f;
        const bandGeo = new THREE.ExtrudeGeometry(shape, {
          depth: 0.22,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.12,
          bevelSegments: 1,
        });
        bandGeo.rotateX(-Math.PI / 2);
        const band = new THREE.Mesh(bandGeo, parapetMat);
        band.position.y = bandY;
        parent.add(band);
      }

      // Rooftop stair box & water tank detail
      const stair = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.2), parapetMat);
      stair.position.set(b.cx + 1.4, b.h + 1.1, b.cz - 1.2);
      stair.castShadow = true;
      parent.add(stair);

      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.35, 10), tankMat);
      tank.position.set(b.cx - 1.8, b.h + 0.72, b.cz + 1.2);
      parent.add(tank);

      // Glazed facade accent panels on south/north wall span
      let minX = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (const [px, pz] of b.poly) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz > maxZ) maxZ = pz;
      }
      const spanW = maxX - minX;
      if (spanW > 10 && b.h > 6) {
        const panel = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(spanW * 0.6, 18), b.h * 0.56),
          windowMat
        );
        panel.position.set(b.cx, b.h * 0.52, maxZ + 0.16);
        parent.add(panel);
      }
    }
  }

  // Crisp Floating English Building Title Label directly above every named KUET building!
  if (b.name) {
    const labelTex = createBuildingLabelTexture(b.name);
    disposableTex.push(labelTex);
    const spriteMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    const widthScale = Math.max(9.5, Math.min(18, b.name.length * 0.68));
    sprite.scale.set(widthScale, widthScale * (84 / 512), 1);
    sprite.position.set(b.cx, b.h + (b.levels >= 3 ? 5.8 : 4.2), b.cz);
    sprite.renderOrder = 8;
    parent.add(sprite);
  }
}

function buildRealWaterBody(
  parent: THREE.Group,
  w: RealWater,
  waterMat: THREE.Material,
  bedMat: THREE.Material,
  bankMat: THREE.Material
): THREE.Mesh {
  const shape = polyToShape(w.poly);

  // Dark pond bed
  const bedGeo = new THREE.ShapeGeometry(shape);
  bedGeo.rotateX(-Math.PI / 2);
  const bed = new THREE.Mesh(bedGeo, bedMat);
  bed.position.y = 0.03;
  parent.add(bed);

  // Animated shimmering water surface
  const wGeo = new THREE.ShapeGeometry(shape);
  wGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(wGeo, waterMat);
  waterMesh.position.y = 0.14;
  waterMesh.receiveShadow = true;
  parent.add(waterMesh);

  // Brick/embankment rim following exact curved shoreline segments
  for (let i = 0; i < w.poly.length; i++) {
    const [x1, z1] = w.poly[i];
    const [x2, z2] = w.poly[(i + 1) % w.poly.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.3) continue;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, len + 0.5), bankMat);
    edge.position.set((x1 + x2) / 2, 0.19, (z1 + z2) / 2);
    edge.rotation.y = ang;
    edge.receiveShadow = true;
    parent.add(edge);
  }

  // Floating lotus lily pads & pink blooms inside KUET Dighi & Mosque Pond
  if (w.hasLotus) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of w.poly) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < 110 && pts.length < 44; k++) {
      const rx = minX + 2 + ((Math.sin(k * 12.7) * 0.5 + 0.5) * (maxX - minX - 4));
      const rz = minZ + 2 + ((Math.cos(k * 8.3) * 0.5 + 0.5) * (maxZ - minZ - 4));
      if (pointInPolygon(rx, rz, w.poly)) pts.push([rx, rz]);
    }
    if (pts.length > 0) {
      const padGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.04, 12);
      const padMat = new THREE.MeshStandardMaterial({ color: 0x3b7d42, roughness: 0.72 });
      const pads = new THREE.InstancedMesh(padGeo, padMat, pts.length);

      const bloomGeo = new THREE.ConeGeometry(0.28, 0.34, 7);
      bloomGeo.rotateX(Math.PI);
      const bloomMat = new THREE.MeshStandardMaterial({ color: 0xe684a2, roughness: 0.48 });
      const bloomCount = Math.min(14, pts.length);
      const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, bloomCount);

      const dummy = new THREE.Object3D();
      pts.forEach(([px, pz], i) => {
        const sc = 0.65 + (i % 4) * 0.22;
        dummy.position.set(px, 0.19, pz);
        dummy.scale.set(sc, 1, sc);
        dummy.rotation.y = i * 1.1;
        dummy.updateMatrix();
        pads.setMatrixAt(i, dummy.matrix);

        if (i < bloomCount) {
          dummy.position.set(px, 0.33, pz);
          dummy.scale.setScalar(0.85 + (i % 3) * 0.18);
          dummy.updateMatrix();
          blooms.setMatrixAt(i, dummy.matrix);
        }
      });
      pads.computeBoundingSphere();
      blooms.computeBoundingSphere();
      parent.add(pads, blooms);
    }
  }

  return waterMesh;
}

function buildCentralField(
  parent: THREE.Group,
  tex: ProceduralTexturePack,
  concreteMat: THREE.Material
) {
  const fieldGeo = new THREE.PlaneGeometry(54, 42);
  fieldGeo.rotateX(-Math.PI / 2);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: tex.fieldPitchMap,
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.position.set(64, 0.06, 2);
  field.receiveShadow = true;
  parent.add(field);

  // Football goalposts on East & West ends
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.4, metalness: 0.2 });
  for (const gx of [41, 87]) {
    const goal = new THREE.Group();
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 8), postMat);
    lPost.position.set(0, 1.4, -3.8);
    const rPost = lPost.clone();
    rPost.position.z = 3.8;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.8, 8), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = 2.8;
    goal.add(lPost, rPost, bar);
    goal.position.set(gx, 0, 2);
    parent.add(goal);
  }

  // Spectator gallery steps on South-West side
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.48 * (i + 1), 1.0),
      concreteMat
    );
    step.position.set(64, (0.48 * (i + 1)) / 2, -19.5 - i * 1.05);
    step.castShadow = true;
    step.receiveShadow = true;
    parent.add(step);
  }
}

function buildDurbarBangla(
  parent: THREE.Group,
  tex: ProceduralTexturePack,
  concreteMat: THREE.Material
): THREE.Mesh {
  const g = new THREE.Group();
  g.position.set(-13.18, 0.08, 14.15);

  const brickMat = new THREE.MeshStandardMaterial({ map: tex.brickMap, roughness: 0.85 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.42, metalness: 0.28 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.36, metalness: 0.72 });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x4b7f3e, roughness: 0.92 });

  const outerRing = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.6, 0.26, 28), concreteMat);
  outerRing.position.y = 0.13;
  outerRing.receiveShadow = true;
  g.add(outerRing);

  const innerLawn = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 0.3, 28), lawnMat);
  innerLawn.position.y = 0.15;
  innerLawn.receiveShadow = true;
  g.add(innerLawn);

  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.4, 0.52, 6), brickMat);
  step1.position.y = 0.42;
  step1.castShadow = true;
  step1.receiveShadow = true;
  g.add(step1);

  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.3, 0.65, 3), concreteMat);
  step2.position.y = 0.98;
  step2.castShadow = true;
  g.add(step2);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.2, 2.5, 3), graniteMat);
  pedestal.position.y = 2.5;
  pedestal.castShadow = true;
  g.add(pedestal);

  const plaqueTex = createSignTexture('DURBAR BANGLA', '1971 · LIBERATION WAR MONUMENT', '#2a2421', '#f3eee2', '#d9a441');
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.62, 0.12),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.4 })
  );
  plaque.position.set(0, 2.1, 1.32);
  g.add(plaque);

  // Triad of sculpted freedom fighters
  const angles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  angles.forEach((a, idx) => {
    const figure = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.55, 8), bronzeMat);
    torso.position.y = 1.45;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bronzeMat);
    head.position.y = 2.48;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.0, 8), bronzeMat);
    legs.position.y = 0.5;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.35, 7), bronzeMat);
    arm.position.set(0.26, 2.25, 0.16);
    arm.rotation.z = -0.35;
    arm.rotation.x = 0.25;
    const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.55, 6), bronzeMat);
    rifle.position.set(0.4, 2.85, 0.24);
    rifle.rotation.z = idx === 0 ? -0.18 : 0.24;

    figure.add(legs, torso, head, arm, rifle);
    figure.position.set(Math.sin(a) * 0.85, 3.78, Math.cos(a) * 0.85);
    figure.rotation.y = a;
    g.add(figure);
  });

  // Waving Bangladesh National Flag beside Durbar Bangla
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.11, 13.0, 10),
    new THREE.MeshStandardMaterial({ color: 0xe6e4df, roughness: 0.3, metalness: 0.85 })
  );
  pole.position.set(10.5, 6.5, -2.5);
  pole.castShadow = true;
  g.add(pole);

  const flagC = document.createElement('canvas');
  flagC.width = 256;
  flagC.height = 154;
  const fCtx = flagC.getContext('2d')!;
  fCtx.fillStyle = '#006a4e';
  fCtx.fillRect(0, 0, 256, 154);
  fCtx.fillStyle = '#f42a41';
  fCtx.beginPath();
  fCtx.arc(114, 77, 46, 0, Math.PI * 2);
  fCtx.fill();
  const flagTex = new THREE.CanvasTexture(flagC);
  flagTex.colorSpace = THREE.SRGBColorSpace;

  const flagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.04, 12, 4),
    new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.78 })
  );
  flagMesh.position.set(12.2, 11.75, -2.5);
  g.add(flagMesh);

  parent.add(g);
  return flagMesh;
}

function buildShaheedMinar(parent: THREE.Group) {
  const g = new THREE.Group();
  g.position.set(137.22, 0.08, 5.4);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.62 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: 0x9b3e2f, roughness: 0.84 });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xd42c3c,
    emissive: 0x6b0f18,
    emissiveIntensity: 0.28,
    roughness: 0.55,
  });

  const base1 = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.5, 8.2), terracottaMat);
  base1.position.y = 0.25;
  base1.receiveShadow = true;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, 6.2), whiteMat);
  base2.position.y = 0.72;
  base2.castShadow = true;
  base2.receiveShadow = true;
  g.add(base1, base2);

  const sunDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.18, 28), crimsonMat);
  sunDisc.rotation.x = Math.PI / 2;
  sunDisc.position.set(0, 3.6, -1.6);
  g.add(sunDisc);

  const makeBentPillar = (px: number, h: number) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.42), whiteMat);
    leg.position.set(px, 0.95 + h / 2, -0.5);
    leg.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.9, 0.42), whiteMat);
    upper.position.set(px, 0.95 + h + 0.75, -0.05);
    upper.rotation.x = 0.45;
    upper.castShadow = true;
    g.add(leg, upper);
  };
  makeBentPillar(-1.1, 4.9);
  makeBentPillar(0, 5.2);
  makeBentPillar(1.1, 4.9);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.4, 0.45), whiteMat);
  lintel.position.set(0, 7.28, 0.35);
  lintel.castShadow = true;
  g.add(lintel);

  for (const side of [-1, 1]) {
    for (const dx of [2.5, 3.7]) {
      const h = dx < 3 ? 3.9 : 3.2;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.36, h, 0.36), whiteMat);
      p.position.set(side * dx, 0.95 + h / 2, -0.2);
      p.castShadow = true;
      g.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.36), whiteMat);
    bar.position.set(side * 3.1, 4.5, -0.2);
    g.add(bar);
  }

  parent.add(g);
}

function buildMainGate(
  parent: THREE.Group,
  concreteMat: THREE.Material,
  darkMetalMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(184.0, 0, 69.0);
  // Perpendicular to KUET Road entering from SE ([187,73] -> [174,52])
  g.rotation.y = Math.atan2(174 - 187, 52 - 73);

  const maroonMat = new THREE.MeshStandardMaterial({ color: 0x8d3528, roughness: 0.72 });
  const signTex = createSignTexture('KUET', 'KHULNA UNIVERSITY OF ENGINEERING & TECHNOLOGY', '#1b3636', '#f7f4ec', '#e2a33d');

  for (const sx of [-7.5, 7.5]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.2, 2.8), maroonMat);
    pylon.position.set(sx, 4.6, 0);
    pylon.castShadow = true;
    pylon.receiveShadow = true;
    g.add(pylon);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.65, 3.2), concreteMat);
    trim.position.set(sx, 9.3, 0);
    g.add(trim);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(20.4, 1.85, 3.4), concreteMat);
  beam.position.set(0, 8.85, 0);
  beam.castShadow = true;
  g.add(beam);

  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.2), signMat);
  signFront.position.set(0, 8.85, 1.74);
  const signBack = signFront.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.z = -1.74;
  g.add(signFront, signBack);

  const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.1, 2.6), concreteMat);
  booth.position.set(10.8, 1.55, 0);
  booth.castShadow = true;
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 3.3), maroonMat);
  boothRoof.position.set(10.8, 3.2, 0);
  g.add(booth, boothRoof);

  for (const sx of [-5.2, 5.2]) {
    const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.14), darkMetalMat);
    gateLeaf.position.set(sx, 1.35, 0);
    g.add(gateLeaf);
  }

  parent.add(g);
}

function buildPocketGate(
  parent: THREE.Group,
  concreteMat: THREE.Material,
  darkMetalMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(36.0, 0, 104.0);

  for (const sx of [-4.4, 4.4]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.8, 1.1), concreteMat);
    col.position.set(sx, 2.4, 0);
    col.castShadow = true;
    g.add(col);
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.9, 1.4), darkMetalMat);
  arch.position.set(0, 4.9, 0);
  arch.castShadow = true;
  g.add(arch);

  const tex = createSignTexture('POCKET GATE', 'TELIGATI ROAD ACCESS', '#1d3738', '#f5f2e9', '#e2a33d');
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 1.15),
    new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide })
  );
  board.position.set(0, 4.9, 0.74);
  g.add(board);

  parent.add(g);
}

function buildKuet3DMonument(parent: THREE.Group) {
  const g = new THREE.Group();
  g.position.set(106.0, 0, 19.0);

  const moundMat = new THREE.MeshStandardMaterial({ color: 0x457d39, roughness: 0.92 });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 8.8, 1.65, 22), moundMat);
  mound.position.y = 0.82;
  mound.scale.set(1.25, 1, 0.65);
  mound.receiveShadow = true;
  mound.castShadow = true;
  g.add(mound);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.32, metalness: 0.1 });
  const baseBar = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.45, 1.35), new THREE.MeshStandardMaterial({ color: 0x993e2e, roughness: 0.8 }));
  baseBar.position.set(0, 1.65, 0);
  g.add(baseBar);

  const addBar = (x: number, y: number, w: number, h: number, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.65), whiteMat);
    m.position.set(x, y, 0);
    m.rotation.z = rz;
    m.castShadow = true;
    g.add(m);
  };

  addBar(-4.6, 3.1, 0.48, 2.5);
  addBar(-3.8, 3.65, 0.42, 1.55, -0.68);
  addBar(-3.75, 2.55, 0.42, 1.55, 0.68);
  addBar(-1.9, 3.1, 0.46, 2.5);
  addBar(-0.4, 3.1, 0.46, 2.5);
  addBar(-1.15, 2.05, 1.9, 0.46);
  addBar(1.1, 3.1, 0.46, 2.5);
  addBar(1.85, 4.12, 1.5, 0.44);
  addBar(1.75, 3.1, 1.25, 0.42);
  addBar(1.85, 2.08, 1.5, 0.44);
  addBar(4.1, 3.1, 0.46, 2.5);
  addBar(4.1, 4.12, 2.0, 0.46);

  parent.add(g);
}

function buildLandmarkNodeSigns(parent: THREE.Group, disposableTex: THREE.Texture[]) {
  for (const node of REAL_LANDMARK_NODES) {
    if (node.name === 'Durbar Bangla' || node.name === 'Central Shaheed Minar') continue;
    const labelTex = createBuildingLabelTexture(node.name);
    disposableTex.push(labelTex);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false, depthWrite: false })
    );
    sprite.scale.set(9.5, 9.5 * (84 / 512), 1);
    sprite.position.set(node.x, 6.2, node.z);
    sprite.renderOrder = 7;
    parent.add(sprite);
  }
}

function buildBusStopShelters(
  parent: THREE.Group,
  darkMetalMat: THREE.Material,
  disposableTex: THREE.Texture[]
) {
  const maroonMat = new THREE.MeshStandardMaterial({ color: 0x7c2420, roughness: 0.55 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.65 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b472d, roughness: 0.85 });

  for (const st of KUET_BUS_STOPS) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z - 4.4);

    for (const px of [-2.2, 2.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), darkMetalMat);
      post.position.set(px, 1.4, 0);
      post.castShadow = true;
      g.add(post);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 2.0), maroonMat);
    roof.position.set(0, 2.85, 0);
    roof.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(5.25, 0.12, 2.06), creamMat);
    trim.position.set(0, 2.98, 0);
    g.add(roof, trim);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.58), benchMat);
    bench.position.set(0, 0.5, -0.45);
    g.add(bench);

    const signTex = createSignTexture('BUS STOP', st.name.toUpperCase(), '#1a2f34', '#f7f4ec', '#e2a33d');
    disposableTex.push(signTex);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.72),
      new THREE.MeshStandardMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    board.position.set(0, 3.38, 0.1);
    g.add(board);

    parent.add(g);
  }
}

function buildCampusLamps(
  parent: THREE.Group,
  darkMetalMat: THREE.Material,
  lampGlowMat: THREE.Material
) {
  const lampCoords: Array<[number, number]> = [
    [160, 39], [136, 33], [112, 33], [86, 33], [60, 34], [32, 35],
    [8, 35], [-16, 35], [-40, 34], [-64, 33], [-86, 33],
    [-98, 8], [-98, -22], [-98, -56], [-48, -68], [-12, -62], [28, -62],
  ];

  const poleGeo = new THREE.CylinderGeometry(0.1, 0.15, 6.2, 8);
  const armGeo = new THREE.BoxGeometry(1.1, 0.11, 0.11);
  const bulbGeo = new THREE.BoxGeometry(0.55, 0.18, 0.34);

  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, darkMetalMat);
    pole.position.y = 3.1;
    pole.castShadow = true;
    const arm = new THREE.Mesh(armGeo, darkMetalMat);
    arm.position.set(0.45, 6.1, 0);
    const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
    bulb.position.set(0.85, 5.95, 0);
    lamp.add(pole, arm, bulb);
    lamp.position.set(lx, 0, lz);
    parent.add(lamp);
  }
}

function createBeaconGroup(color: number, compact: boolean): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(compact ? 1.1 : 1.5, compact ? 1.45 : 1.95, 32),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(compact ? 0.22 : 0.32, compact ? 0.9 : 1.25, compact ? 4.5 : 8.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  pillar.position.y = compact ? 2.25 : 4.25;
  g.add(pillar);

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(compact ? 0.45 : 0.62, 0),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.75,
    })
  );
  diamond.position.y = 2.6;
  diamond.name = 'beacon-diamond';
  g.add(diamond);

  return g;
}

function createBrassGearProp(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 10, 16), mat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.22, 12), mat);
  hub.rotation.x = Math.PI / 2;
  g.add(rim, hub);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.2), mat);
    tooth.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
    tooth.rotation.z = a + Math.PI / 2;
    g.add(tooth);
  }
  return g;
}
