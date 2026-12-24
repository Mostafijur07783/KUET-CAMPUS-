import * as THREE from 'three';
import { KUET_BUS_ROUTE, KUET_BUS_STOPS } from '../data/kuetMap';
import { createBusSideBannerTexture, createBusSignTexture } from './textures';

export interface BusSeatDef {
  id: number;
  label: string;
  localPos: [number, number, number]; // local x, seat floor y for avatar root, local z
}

export interface KuetBusInstance {
  id: string;
  name: string;
  routeLabel: string;
  group: THREE.Group;
  wheels: THREE.Mesh[];
  doorLeaf: THREE.Mesh;
  seats: BusSeatDef[];
  isMoving: boolean;
  progressDist: number;
  waitTimer: number;
  currentStopName: string;
  speed: number;
  doorOpenAmt: number;
  getDoorWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getExitWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getSeatWorldTransform: (seatIdx: number, outPos: THREE.Vector3) => { yaw: number };
  update: (dt: number) => void;
  dispose: () => void;
}

const _segLengths: number[] = [];
let _totalRouteLen = 0;

function ensureRouteMetrics() {
  if (_segLengths.length > 0) return;
  for (let i = 0; i < KUET_BUS_ROUTE.length - 1; i++) {
    const [x1, z1] = KUET_BUS_ROUTE[i];
    const [x2, z2] = KUET_BUS_ROUTE[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    _segLengths.push(len);
    _totalRouteLen += len;
  }
}

function sampleRoute(dist: number): { x: number; z: number; yaw: number } {
  ensureRouteMetrics();
  let d = ((dist % _totalRouteLen) + _totalRouteLen) % _totalRouteLen;
  for (let i = 0; i < _segLengths.length; i++) {
    if (d <= _segLengths[i] || i === _segLengths.length - 1) {
      const t = _segLengths[i] > 0.001 ? Math.min(1, d / _segLengths[i]) : 0;
      const [x1, z1] = KUET_BUS_ROUTE[i];
      const [x2, z2] = KUET_BUS_ROUTE[i + 1];
      return {
        x: x1 + (x2 - x1) * t,
        z: z1 + (z2 - z1) * t,
        yaw: Math.atan2(x2 - x1, z2 - z1),
      };
    }
    d -= _segLengths[i];
  }
  return { x: KUET_BUS_ROUTE[0][0], z: KUET_BUS_ROUTE[0][1], yaw: 0 };
}

export const KUET_BUS_SEATS: BusSeatDef[] = [
  { id: 0, label: 'Front Window L', localPos: [-0.82, 0.85, 2.0] },
  { id: 1, label: 'Front Window R', localPos: [0.82, 0.85, 1.35] },
  { id: 2, label: 'Mid Window L', localPos: [-0.82, 0.85, 0.15] },
  { id: 3, label: 'Mid Window R', localPos: [0.82, 0.85, 0.15] },
  { id: 4, label: 'Rear Window L', localPos: [-0.82, 0.85, -1.55] },
  { id: 5, label: 'Rear Window R', localPos: [0.82, 0.85, -1.55] },
];

export function createKuetBus(
  id: string,
  name: string,
  routeLabel: string,
  startDist: number,
  autoDrive: boolean,
  shadowMap: THREE.CanvasTexture
): KuetBusInstance {
  ensureRouteMetrics();
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const tG = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tM = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const creamMat = tM(new THREE.MeshPhysicalMaterial({ color: 0xf2ece0, roughness: 0.34, metalness: 0.1, clearcoat: 0.65 }));
  const maroonMat = tM(new THREE.MeshPhysicalMaterial({ color: 0x7c2420, roughness: 0.36, metalness: 0.16, clearcoat: 0.72 }));
  const goldMat = tM(new THREE.MeshStandardMaterial({ color: 0xdba544, roughness: 0.3, metalness: 0.7 }));
  const darkMetal = tM(new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.45, metalness: 0.7 }));
  const tireMat = tM(new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.9 }));
  const alloyMat = tM(new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.22, metalness: 0.9 }));
  const seatCushionMat = tM(new THREE.MeshStandardMaterial({ color: 0x1d5b54, roughness: 0.82 }));
  const floorMat = tM(new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.88 }));
  const glassMat = tM(
    new THREE.MeshPhysicalMaterial({
      color: 0x7aa4b8,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const sideBannerTex = createBusSideBannerTexture();
  const frontSignTex = createBusSignTexture('KUET', routeLabel);
  texs.push(sideBannerTex, frontSignTex);
  const sideBannerMat = tM(new THREE.MeshStandardMaterial({ map: sideBannerTex, roughness: 0.35, metalness: 0.1 }));

  // Soft ground shadow underneath bus
  const shadow = new THREE.Mesh(
    tG(new THREE.PlaneGeometry(4.2, 11.2).rotateX(-Math.PI / 2)),
    tM(new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.56, depthWrite: false }))
  );
  shadow.position.y = 0.04;
  group.add(shadow);

  // Chassis & Floor Deck (open walkable/visible interior!)
  const chassis = new THREE.Mesh(tG(new THREE.BoxGeometry(2.75, 0.42, 9.4)), darkMetal);
  chassis.position.y = 0.68;
  chassis.castShadow = true;
  group.add(chassis);

  const interiorFloor = new THREE.Mesh(tG(new THREE.BoxGeometry(2.58, 0.1, 8.9)), floorMat);
  interiorFloor.position.y = 0.92;
  group.add(interiorFloor);

  // Lower Maroon Exterior Skirt Sides (with doorway cutout on right front side!)
  const leftLower = new THREE.Mesh(tG(new THREE.BoxGeometry(0.14, 1.08, 9.2)), sideBannerMat);
  leftLower.position.set(-1.35, 1.44, 0);
  leftLower.castShadow = true;
  group.add(leftLower);

  // Right side split for openable passenger doorway near front (+Z)
  const rightRearLower = new THREE.Mesh(tG(new THREE.BoxGeometry(0.14, 1.08, 6.95)), maroonMat);
  rightRearLower.position.set(1.35, 1.44, -1.12);
  rightRearLower.castShadow = true;
  group.add(rightRearLower);

  const rightFrontLower = new THREE.Mesh(tG(new THREE.BoxGeometry(0.14, 1.08, 1.05)), maroonMat);
  rightFrontLower.position.set(1.35, 1.44, 4.08);
  group.add(rightFrontLower);

  // Gold belt trim strip
  const trimL = new THREE.Mesh(tG(new THREE.BoxGeometry(0.16, 0.09, 9.25)), goldMat);
  trimL.position.set(-1.35, 1.98, 0);
  const trimRear = new THREE.Mesh(tG(new THREE.BoxGeometry(0.16, 0.09, 7.0)), goldMat);
  trimRear.position.set(1.35, 1.98, -1.12);
  group.add(trimL, trimRear);

  // Front & Rear end walls
  const rearLower = new THREE.Mesh(tG(new THREE.BoxGeometry(2.84, 1.15, 0.18)), maroonMat);
  rearLower.position.set(0, 1.45, -4.55);
  rearLower.castShadow = true;
  const frontLower = new THREE.Mesh(tG(new THREE.BoxGeometry(2.84, 1.12, 0.22)), maroonMat);
  frontLower.position.set(0, 1.42, 4.55);
  frontLower.castShadow = true;
  const frontGrill = new THREE.Mesh(tG(new THREE.BoxGeometry(1.75, 0.42, 0.08)), darkMetal);
  frontGrill.position.set(0, 1.18, 4.68);
  group.add(rearLower, frontLower, frontGrill);

  // Bumpers
  for (const bz of [-4.72, 4.74]) {
    const bumper = new THREE.Mesh(tG(new THREE.BoxGeometry(2.9, 0.26, 0.28)), darkMetal);
    bumper.position.set(0, 0.85, bz);
    group.add(bumper);
  }

  // Headlights & Taillights
  const headMat = tM(new THREE.MeshStandardMaterial({ color: 0xfff5d4, emissive: 0xffd27a, emissiveIntensity: 0.9 }));
  const tailMat = tM(new THREE.MeshStandardMaterial({ color: 0xd93535, emissive: 0xb81a1a, emissiveIntensity: 0.7 }));
  for (const hx of [-1.02, 1.02]) {
    const hl = new THREE.Mesh(tG(new THREE.BoxGeometry(0.42, 0.2, 0.08)), headMat);
    hl.position.set(hx, 1.18, 4.69);
    const tl = new THREE.Mesh(tG(new THREE.BoxGeometry(0.38, 0.24, 0.08)), tailMat);
    tl.position.set(hx, 1.24, -4.66);
    group.add(hl, tl);
  }

  // Structural Window Pillars
  for (const pz of [-4.45, -2.55, -0.65, 1.25, 2.35, 3.55, 4.48]) {
    for (const px of [-1.34, 1.34]) {
      const pillar = new THREE.Mesh(tG(new THREE.BoxGeometry(0.14, 1.28, 0.16)), creamMat);
      pillar.position.set(px, 2.62, pz);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }

  // Panoramic Semi-Transparent Glass Windows (so students inside see right out!)
  const leftGlass = new THREE.Mesh(tG(new THREE.PlaneGeometry(8.9, 1.18)), glassMat);
  leftGlass.rotation.y = Math.PI / 2;
  leftGlass.position.set(-1.35, 2.6, 0);
  const rightGlass = new THREE.Mesh(tG(new THREE.PlaneGeometry(6.8, 1.18)), glassMat);
  rightGlass.rotation.y = Math.PI / 2;
  rightGlass.position.set(1.35, 2.6, -1.1);
  const windshield = new THREE.Mesh(tG(new THREE.PlaneGeometry(2.58, 1.22)), glassMat);
  windshield.position.set(0, 2.6, 4.56);
  const rearGlass = new THREE.Mesh(tG(new THREE.PlaneGeometry(2.52, 1.1)), glassMat);
  rearGlass.position.set(0, 2.6, -4.56);
  group.add(leftGlass, rightGlass, windshield, rearGlass);

  // Roof Canopy + Luggage Rack + Destination LED Sign
  const roof = new THREE.Mesh(tG(new THREE.BoxGeometry(2.86, 0.28, 9.42)), creamMat);
  roof.position.y = 3.32;
  roof.castShadow = true;
  group.add(roof);

  const roofCrown = new THREE.Mesh(tG(new THREE.BoxGeometry(2.45, 0.16, 8.6)), creamMat);
  roofCrown.position.y = 3.52;
  group.add(roofCrown);

  // LED Destination Board above windshield
  const ledSign = new THREE.Mesh(
    tG(new THREE.PlaneGeometry(2.1, 0.44)),
    tM(new THREE.MeshStandardMaterial({ map: frontSignTex, emissive: 0x6b4b12, emissiveIntensity: 0.45 }))
  );
  ledSign.position.set(0, 3.25, 4.73);
  group.add(ledSign);

  // Openable Folding Passenger Door (slides outward on boarding!)
  const doorLeaf = new THREE.Mesh(
    tG(new THREE.BoxGeometry(0.1, 2.1, 1.18)),
    maroonMat
  );
  doorLeaf.position.set(1.38, 1.98, 2.95);
  group.add(doorLeaf);

  // Side Mirrors
  for (const sx of [-1.58, 1.58]) {
    const arm = new THREE.Mesh(tG(new THREE.BoxGeometry(0.32, 0.06, 0.06)), darkMetal);
    arm.position.set(sx * 0.94, 2.6, 4.35);
    const mir = new THREE.Mesh(tG(new THREE.BoxGeometry(0.08, 0.36, 0.22)), darkMetal);
    mir.position.set(sx, 2.52, 4.4);
    group.add(arm, mir);
  }

  // --- INTERIOR CABIN (Driver Cab + Steering Wheel + 6 Pairs of Passenger Seats + Grab Rails!) ---
  // Driver dashboard & steering wheel
  const dash = new THREE.Mesh(tG(new THREE.BoxGeometry(1.1, 0.55, 0.65)), darkMetal);
  dash.position.set(-0.72, 1.38, 4.1);
  const wheelRim = new THREE.Mesh(tG(new THREE.TorusGeometry(0.24, 0.03, 8, 18)), darkMetal);
  wheelRim.position.set(-0.72, 1.82, 3.68);
  wheelRim.rotation.x = 0.55;
  group.add(dash, wheelRim);

  // Driver seat
  const driverSeat = new THREE.Mesh(tG(new THREE.BoxGeometry(0.56, 0.65, 0.56)), seatCushionMat);
  driverSeat.position.set(-0.72, 1.36, 3.15);
  group.add(driverSeat);

  // Overhead stainless grab handrails inside aisle
  for (const rx of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.024, 0.024, 7.6, 8)), alloyMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(rx, 2.98, -0.35);
    group.add(rail);
  }

  // Passenger Cushioned Seats (Left & Right rows facing forward!)
  for (const seat of KUET_BUS_SEATS) {
    const [sx, , sz] = seat.localPos;
    const base = new THREE.Mesh(tG(new THREE.BoxGeometry(0.76, 0.44, 0.56)), seatCushionMat);
    base.position.set(sx, 1.18, sz);
    const back = new THREE.Mesh(tG(new THREE.BoxGeometry(0.76, 0.72, 0.14)), seatCushionMat);
    back.position.set(sx, 1.62, sz - 0.25);
    group.add(base, back);
  }

  // Rear bench across back
  const rearBench = new THREE.Mesh(tG(new THREE.BoxGeometry(2.42, 0.45, 0.6)), seatCushionMat);
  rearBench.position.set(0, 1.18, -3.75);
  const rearBack = new THREE.Mesh(tG(new THREE.BoxGeometry(2.42, 0.75, 0.16)), seatCushionMat);
  rearBack.position.set(0, 1.62, -4.05);
  group.add(rearBench, rearBack);

  // 4 Spinning Wheels with Alloy Hubs
  const wheelCoords: Array<[number, number]> = [
    [-1.38, 2.9], [1.38, 2.9],
    [-1.38, -2.65], [1.38, -2.65],
  ];
  for (const [wx, wz] of wheelCoords) {
    const wMesh = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.54, 0.54, 0.34, 18).rotateZ(Math.PI / 2)), tireMat);
    wMesh.position.set(wx, 0.54, wz);
    wMesh.castShadow = true;
    const hub = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.28, 0.28, 0.37, 12).rotateZ(Math.PI / 2)), alloyMat);
    wMesh.add(hub);
    wheels.push(wMesh);
    group.add(wMesh);
  }

  const bus: KuetBusInstance = {
    id,
    name,
    routeLabel,
    group,
    wheels,
    doorLeaf,
    seats: KUET_BUS_SEATS,
    isMoving: autoDrive,
    progressDist: startDist,
    waitTimer: autoDrive ? 0 : 999,
    currentStopName: 'Durbar Bangla Stop',
    speed: 0,
    doorOpenAmt: autoDrive ? 0 : 1,
    getDoorWorldPos(out: THREE.Vector3) {
      out.set(2.45, 0, 2.95);
      return out.applyMatrix4(group.matrixWorld);
    },
    getExitWorldPos(out: THREE.Vector3) {
      out.set(3.25, 0, 2.95);
      return out.applyMatrix4(group.matrixWorld);
    },
    getSeatWorldTransform(seatIdx: number, outPos: THREE.Vector3) {
      const seat = KUET_BUS_SEATS[seatIdx % KUET_BUS_SEATS.length];
      outPos.set(seat.localPos[0], seat.localPos[1], seat.localPos[2]);
      outPos.applyMatrix4(group.matrixWorld);
      return { yaw: group.rotation.y };
    },
    update(dt: number) {
      const pose = sampleRoute(bus.progressDist);
      group.position.set(pose.x, 0, pose.z);
      group.rotation.y = pose.yaw;
      group.updateMatrixWorld();

      if (!autoDrive) {
        bus.doorOpenAmt += (1 - bus.doorOpenAmt) * (1 - Math.exp(-8 * dt));
        doorLeaf.position.set(1.38 + bus.doorOpenAmt * 0.42, 1.98, 2.95 + bus.doorOpenAmt * 0.92);
        return;
      }

      if (bus.waitTimer > 0) {
        bus.waitTimer -= dt;
        bus.speed = Math.max(0, bus.speed - dt * 8);
        bus.doorOpenAmt += (1 - bus.doorOpenAmt) * (1 - Math.exp(-8 * dt));
      } else {
        const targetSpeed = 9.2;
        bus.speed += (targetSpeed - bus.speed) * (1 - Math.exp(-3.5 * dt));
        bus.doorOpenAmt += (0 - bus.doorOpenAmt) * (1 - Math.exp(-8 * dt));
        const prevDist = bus.progressDist;
        bus.progressDist = (bus.progressDist + bus.speed * dt) % _totalRouteLen;

        // Check proximity to KUET Bus Stops so bus pulls over & pauses 5.5s for students!
        const nextPose = sampleRoute(bus.progressDist);
        for (const st of KUET_BUS_STOPS) {
          const prevPose = sampleRoute(prevDist);
          const dNow = Math.hypot(nextPose.x - st.x, nextPose.z - st.z);
          const dPrev = Math.hypot(prevPose.x - st.x, prevPose.z - st.z);
          if (dNow < 3.5 && dPrev >= 3.5) {
            bus.waitTimer = 5.5;
            bus.currentStopName = st.name;
            break;
          }
        }
      }

      doorLeaf.position.set(1.38 + bus.doorOpenAmt * 0.42, 1.98, 2.95 + bus.doorOpenAmt * 0.92);

      // Spin wheels proportional to road travel
      const spin = (bus.speed * dt) / 0.54;
      for (const w of wheels) w.rotation.x += spin;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };

  // Initialize exact starting transform
  const initialPose = sampleRoute(startDist);
  group.position.set(initialPose.x, 0, initialPose.z);
  group.rotation.y = initialPose.yaw;
  group.updateMatrixWorld();

  return bus;
}
