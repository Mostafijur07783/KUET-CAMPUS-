import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildRealColliders,
  CAMPUS_BOUNDS,
  COLLECTIBLE_GEARS,
  findNearestPlaceName,
  pointInPolygon,
  worldToLatLon,
} from '../data/kuetMap';
import { CAMPUS_QUESTS } from '../data/quests';
import { campusAudio } from '../engine/audio';
import { animateStudentAvatar, AvatarRig, createStudentAvatar } from '../engine/avatarBuilder';
import { buildKuetCampus, CampusSceneRefs } from '../engine/campusBuilder';
import { KuetBusInstance } from '../engine/kuetBus';
import { createProceduralTextures, ProceduralTexturePack } from '../engine/textures';
import {
  ActivePrompt,
  AvatarConfig,
  CameraMode,
  PlayerNetState,
  TimeOfDay,
} from '../types';

export interface TeleportRequest {
  x: number;
  z: number;
  yaw?: number;
  seq: number;
}

export interface SeatedBusState {
  busId: string;
  busName: string;
  seatIndex: number;
  seatCount: number;
  seatLabel: string;
  windowView: boolean;
  currentStopName: string;
  isMoving: boolean;
}

export interface BusCommand {
  type: 'board' | 'exit' | 'seat' | 'toggleView';
  busId?: string;
  seatIndex?: number;
  seq: number;
}

interface CampusViewportProps {
  mode: 'title' | 'playing';
  paused: boolean;
  controlsLocked: boolean;
  avatar: AvatarConfig;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  peers: PlayerNetState[];
  completedQuestIds: string[];
  relayDoneIds: string[];
  collectedGearIds: string[];
  localSpeaking: boolean;
  teleportReq: TeleportRequest | null;
  busCommand: BusCommand | null;
  onBusStateChange: (state: SeatedBusState | null) => void;
  onMoveUpdate: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    isGrounded: boolean;
    isSprinting: boolean;
    placeName: string;
    lat: number;
    lon: number;
  }) => void;
  onPromptChange: (prompt: ActivePrompt | null) => void;
  onInteract: (prompt: ActivePrompt) => void;
  onCollectGear: (gearId: string) => void;
  onRelayStamp: (targetId: string) => void;
}

// Pre-allocated scratch math helpers (Zero GC inside frame loop)
const _camGoal = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _doorPos = new THREE.Vector3();
const _seatPos = new THREE.Vector3();
const _exitPos = new THREE.Vector3();
const _busFwd = new THREE.Vector3();
const _busRight = new THREE.Vector3();

const TIME_PRESETS: Record<
  TimeOfDay,
  {
    bg: number;
    fogDensity: number;
    sunColor: number;
    sunInt: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    windowEmissive: number;
    lampEmissive: number;
    exposure: number;
  }
> = {
  morning: {
    bg: 0xcbe0e6,
    fogDensity: 0.0046,
    sunColor: 0xffe4bc,
    sunInt: 2.1,
    sunPos: [85, 62, 55],
    hemiSky: 0xd0ebf4,
    hemiGround: 0x5c6848,
    hemiInt: 0.9,
    windowEmissive: 0.08,
    lampEmissive: 0.2,
    exposure: 1.05,
  },
  day: {
    bg: 0x9ecbe0,
    fogDensity: 0.0032,
    sunColor: 0xfff5de,
    sunInt: 2.65,
    sunPos: [65, 110, 75],
    hemiSky: 0x9cd4f5,
    hemiGround: 0x4f683a,
    hemiInt: 0.95,
    windowEmissive: 0.0,
    lampEmissive: 0.12,
    exposure: 1.08,
  },
  sunset: {
    bg: 0xd99b72,
    fogDensity: 0.0045,
    sunColor: 0xff9f5a,
    sunInt: 2.35,
    sunPos: [-95, 36, 48],
    hemiSky: 0xf4b28c,
    hemiGround: 0x3b3530,
    hemiInt: 0.72,
    windowEmissive: 0.85,
    lampEmissive: 1.35,
    exposure: 1.04,
  },
  night: {
    bg: 0x101c2a,
    fogDensity: 0.0052,
    sunColor: 0x8fb0e0,
    sunInt: 0.85,
    sunPos: [-45, 78, -55],
    hemiSky: 0x263f5e,
    hemiGround: 0x141b16,
    hemiInt: 0.62,
    windowEmissive: 1.55,
    lampEmissive: 2.4,
    exposure: 1.12,
  },
};

export function CampusViewport(props: CampusViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  // Store reactive props in refs so WebGL scene never tears down or resets!
  const propsRef = useRef(props);
  propsRef.current = props;

  const localRigRef = useRef<AvatarRig | null>(null);
  const remoteRigsRef = useRef<Map<string, { rig: AvatarRig; lastConfigStr: string }>>(new Map());
  const teleportHandledSeq = useRef<number>(0);
  const busCmdHandledSeq = useRef<number>(0);

  // Live avatar customization update without restarting scene
  useEffect(() => {
    if (localRigRef.current) {
      localRigRef.current.updateConfig(props.avatar);
    }
  }, [props.avatar]);

  useEffect(() => {
    if (localRigRef.current) {
      localRigRef.current.setSpeaking(props.localSpeaking);
    }
  }, [props.localSpeaking]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL strictly via GPU renderer string
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    const initialPreset = TIME_PRESETS[propsRef.current.timeOfDay];
    scene.background = new THREE.Color(initialPreset.bg);
    const fog = new THREE.FogExp2(initialPreset.bg, initialPreset.fogDensity);
    scene.fog = fog;

    // Mandatory Studio PBR RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      580
    );
    camera.position.set(36, 28, 72);

    // Three-point warm/cool outdoor rig
    const hemi = new THREE.HemisphereLight(initialPreset.hemiSky, initialPreset.hemiGround, initialPreset.hemiInt);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(initialPreset.sunColor, initialPreset.sunInt);
    sun.position.set(...initialPreset.sunPos);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    const d = 75;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0xc2dcf5, 0.42);
    rim.position.set(-70, 42, -75);
    scene.add(rim);

    // Procedural Textures + Full KUET Campus 3D World
    const textures: ProceduralTexturePack = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const campus: CampusSceneRefs = buildKuetCampus(scene, textures);
    const colliders = buildRealColliders();

    // Local Player Articulated Avatar (start near Durbar Bangla right beside the parked KUET Bus door!)
    const localRig = createStudentAvatar(propsRef.current.avatar, textures.contactShadowMap, false);
    localRigRef.current = localRig;
    const player = {
      x: -14.8,
      y: 0,
      z: 37.8,
      vy: 0,
      yaw: Math.PI,
      speed: 0,
      isGrounded: true,
      isSprinting: false,
      coyoteTimer: 0,
      jumpBuffer: 0,
    };
    localRig.root.position.set(player.x, player.y, player.z);
    localRig.root.rotation.y = player.yaw;
    scene.add(localRig.root);

    // Interactive KUET Bus seating state
    let seatedBusId: string | null = null;
    let seatIndex = 0;
    let windowView = true;
    let lastBusEmitKey = '';

    const findBus = (id: string | null): KuetBusInstance | null => {
      if (!id) return null;
      return campus.buses.find((b) => b.id === id) ?? null;
    };

    const emitBusState = () => {
      const bus = findBus(seatedBusId);
      if (!bus) {
        if (lastBusEmitKey !== 'none') {
          lastBusEmitKey = 'none';
          propsRef.current.onBusStateChange(null);
        }
        return;
      }
      const seat = bus.seats[seatIndex % bus.seats.length];
      const moving = bus.speed > 0.25;
      const key = `${bus.id}|${seatIndex}|${windowView}|${bus.currentStopName}|${moving}`;
      if (key !== lastBusEmitKey) {
        lastBusEmitKey = key;
        propsRef.current.onBusStateChange({
          busId: bus.id,
          busName: bus.name,
          seatIndex,
          seatCount: bus.seats.length,
          seatLabel: seat.label,
          windowView,
          currentStopName: bus.currentStopName,
          isMoving: moving,
        });
      }
    };

    const exitSeatedBus = () => {
      const bus = findBus(seatedBusId);
      if (bus) {
        bus.getExitWorldPos(_exitPos);
        player.x = _exitPos.x;
        player.z = _exitPos.z;
        player.y = 0;
        player.vy = 0;
        player.isGrounded = true;
        player.yaw = bus.group.rotation.y + Math.PI / 2;
        camYaw = player.yaw + Math.PI;
        localRig.root.position.set(player.x, player.y, player.z);
        localRig.root.rotation.y = player.yaw;
      }
      seatedBusId = null;
      campusAudio.playClick(420);
      emitBusState();
    };

    const boardBus = (bus: KuetBusInstance) => {
      seatedBusId = bus.id;
      seatIndex = 0;
      windowView = true;
      player.speed = 0;
      player.vy = 0;
      player.isGrounded = true;
      campusAudio.playClick(640);
      emitBusState();
    };

    // Orbit camera state
    let camYaw = player.yaw + Math.PI;
    let camPitch = 0.34;
    let camDistance = 12.0;
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    // Input Tracking (continuous held vs edge-triggered)
    const held = new Set<string>();
    let lastPromptId: string | null = null;
    let lastHudEmitAt = 0;
    let lastPlaceName = 'Durbar Bangla';

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      held.add(e.code);

      if (propsRef.current.mode !== 'playing' || propsRef.current.controlsLocked) return;

      // Controls while seated inside a KUET Bus
      if (seatedBusId) {
        if (e.code === 'KeyE' || e.code === 'KeyF') {
          exitSeatedBus();
          return;
        }
        if (e.code === 'KeyC') {
          windowView = !windowView;
          campusAudio.playClick(520);
          emitBusState();
          return;
        }
        if (e.code.startsWith('Digit')) {
          const idx = Number(e.code.slice(5)) - 1;
          if (idx >= 0 && idx < 6) {
            seatIndex = idx;
            campusAudio.playClick(580);
            emitBusState();
            return;
          }
        }
        return;
      }

      if (e.code === 'Space') {
        player.jumpBuffer = 0.14;
      }
      if (e.code === 'KeyE' && lastPromptRef.current) {
        if (lastPromptRef.current.kind === 'bus' && lastPromptRef.current.busId) {
          const targetBus = findBus(lastPromptRef.current.busId);
          if (targetBus) boardBus(targetBus);
        } else {
          propsRef.current.onInteract(lastPromptRef.current);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      held.delete(e.code);
    };

    const onBlur = () => {
      held.clear();
      isDragging = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.mode !== 'playing' || propsRef.current.controlsLocked) return;
      isDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || propsRef.current.mode !== 'playing' || propsRef.current.controlsLocked) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      camYaw -= dx * 0.006;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, 0.14, 1.08);
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.mode !== 'playing' || propsRef.current.controlsLocked) return;
      camDistance = THREE.MathUtils.clamp(camDistance + e.deltaY * 0.012, 6, 34);
    };

    const lastPromptRef: { current: ActivePrompt | null } = { current: null };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pre-compile shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Exact real-footprint polygon collision resolver with smooth wall sliding
    const hitsSolid = (px: number, pz: number, r: number): boolean => {
      for (const c of colliders) {
        if (px + r < c.minX || px - r > c.maxX || pz + r < c.minZ || pz - r > c.maxZ) continue;
        if (pointInPolygon(px, pz, c.poly)) return true;
        if (
          pointInPolygon(px + r, pz, c.poly) ||
          pointInPolygon(px - r, pz, c.poly) ||
          pointInPolygon(px, pz + r, c.poly) ||
          pointInPolygon(px, pz - r, c.poly)
        ) {
          return true;
        }
      }
      return false;
    };

    const resolveCollisions = (nx: number, nz: number, prevX: number, prevZ: number): [number, number] => {
      const x = THREE.MathUtils.clamp(nx, CAMPUS_BOUNDS.minX, CAMPUS_BOUNDS.maxX);
      const z = THREE.MathUtils.clamp(nz, CAMPUS_BOUNDS.minZ, CAMPUS_BOUNDS.maxZ);
      const r = 0.48;
      if (!hitsSolid(x, z, r)) return [x, z];
      if (!hitsSolid(x, prevZ, r)) return [x, prevZ];
      if (!hitsSolid(prevX, z, r)) return [prevX, z];
      return [prevX, prevZ];
    };

    let activeTimeKey: TimeOfDay = propsRef.current.timeOfDay;
    let lastTimestamp = performance.now();
    let elapsed = 0;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;
      elapsed += dt;

      const cur = propsRef.current;

      // Apply Time of Day transitions smoothly
      if (cur.timeOfDay !== activeTimeKey) {
        activeTimeKey = cur.timeOfDay;
      }
      const preset = TIME_PRESETS[activeTimeKey];
      const envLerp = 1 - Math.exp(-3.5 * dt);
      (scene.background as THREE.Color).lerp(new THREE.Color(preset.bg), envLerp);
      fog.color.copy(scene.background as THREE.Color);
      fog.density += (preset.fogDensity - fog.density) * envLerp;
      sun.color.lerp(new THREE.Color(preset.sunColor), envLerp);
      sun.intensity += (preset.sunInt - sun.intensity) * envLerp;
      hemi.color.lerp(new THREE.Color(preset.hemiSky), envLerp);
      hemi.groundColor.lerp(new THREE.Color(preset.hemiGround), envLerp);
      hemi.intensity += (preset.hemiInt - hemi.intensity) * envLerp;
      renderer.toneMappingExposure += (preset.exposure - renderer.toneMappingExposure) * envLerp;
      for (const wm of campus.windowMaterials) {
        wm.emissiveIntensity += (preset.windowEmissive - wm.emissiveIntensity) * envLerp;
      }
      for (const lm of campus.lampLights) {
        lm.emissiveIntensity += (preset.lampEmissive - lm.emissiveIntensity) * envLerp;
      }

      // Handle Teleport requests (from Campus Map fast-travel)
      if (cur.teleportReq && cur.teleportReq.seq !== teleportHandledSeq.current) {
        teleportHandledSeq.current = cur.teleportReq.seq;
        if (seatedBusId) {
          seatedBusId = null;
          emitBusState();
        }
        player.x = cur.teleportReq.x;
        player.z = cur.teleportReq.z;
        player.y = 0;
        player.vy = 0;
        if (typeof cur.teleportReq.yaw === 'number') {
          player.yaw = cur.teleportReq.yaw;
          camYaw = cur.teleportReq.yaw + Math.PI;
        }
        localRig.root.position.set(player.x, player.y, player.z);
        localRig.root.rotation.y = player.yaw;
      }

      // Handle UI Bus Commands (board / exit / switch seat / toggle window view)
      if (cur.busCommand && cur.busCommand.seq !== busCmdHandledSeq.current) {
        busCmdHandledSeq.current = cur.busCommand.seq;
        if (cur.busCommand.type === 'board' && cur.busCommand.busId) {
          const targetBus = findBus(cur.busCommand.busId);
          if (targetBus) boardBus(targetBus);
        } else if (cur.busCommand.type === 'exit') {
          exitSeatedBus();
        } else if (cur.busCommand.type === 'seat' && typeof cur.busCommand.seatIndex === 'number') {
          seatIndex = cur.busCommand.seatIndex;
          campusAudio.playClick(580);
          emitBusState();
        } else if (cur.busCommand.type === 'toggleView') {
          windowView = !windowView;
          campusAudio.playClick(520);
          emitBusState();
        }
      }

      // Update KUET University Buses driving smoothly along real campus roads
      for (const bus of campus.buses) {
        bus.update(dt);
      }

      // Animate waving Bangladesh flag near Durbar Bangla
      if (campus.flagMesh) {
        const pos = campus.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const lx = pos.getX(i);
          const u = (lx + 1.7) / 3.4;
          const wave = Math.sin(elapsed * 4.2 - u * 4.8) * 0.22 * u;
          pos.setZ(i, wave);
        }
        pos.needsUpdate = true;
      }

      // Animate shimmering pond water texture offset
      textures.waterMap.offset.x = (elapsed * 0.028) % 1;
      textures.waterMap.offset.y = (elapsed * 0.015) % 1;

      // Animate quest beacons & visibility
      for (const q of CAMPUS_QUESTS) {
        const beacon = campus.questBeacons.get(q.id);
        if (beacon) {
          const done = cur.completedQuestIds.includes(q.id);
          beacon.visible = !done;
          if (!done) {
            const diamond = beacon.getObjectByName('beacon-diamond');
            if (diamond) {
              diamond.rotation.y = elapsed * 1.8;
              diamond.position.y = 2.6 + Math.sin(elapsed * 3.1) * 0.3;
            }
          }
        }
        if (q.relayTargets) {
          for (const rt of q.relayTargets) {
            const rb = campus.relayBeacons.get(rt.id);
            if (rb) {
              const show = !cur.completedQuestIds.includes(q.id) && !cur.relayDoneIds.includes(rt.id);
              rb.visible = show;
              if (show) {
                const dMesh = rb.getObjectByName('beacon-diamond');
                if (dMesh) {
                  dMesh.rotation.y = -elapsed * 2.2;
                  dMesh.position.y = 2.4 + Math.sin(elapsed * 3.6 + 1) * 0.28;
                }
              }
            }
          }
        }
      }

      // Animate & collect spinning brass gears
      for (const g of COLLECTIBLE_GEARS) {
        const gm = campus.gearMeshes.get(g.id);
        if (!gm) continue;
        const collected = cur.collectedGearIds.includes(g.id);
        gm.visible = !collected;
        if (!collected) {
          gm.rotation.y = elapsed * 2.1;
          gm.position.y = 1.25 + Math.sin(elapsed * 2.8 + g.x) * 0.22;
          if (cur.mode === 'playing' && Math.hypot(player.x - g.x, player.z - g.z) < 2.25) {
            campusAudio.playGearPickup();
            cur.onCollectGear(g.id);
          }
        }
      }

      // Update player kinematics (on foot vs seated inside KUET Bus)
      const activeBus = findBus(seatedBusId);
      if (activeBus) {
        const seatTr = activeBus.getSeatWorldTransform(seatIndex, _seatPos);
        player.x = _seatPos.x;
        player.y = _seatPos.y;
        player.z = _seatPos.z;
        player.yaw = seatTr.yaw;
        player.speed = 0;
        player.isGrounded = true;
        player.isSprinting = false;
        localRig.root.position.set(player.x, player.y, player.z);
        localRig.root.rotation.y = player.yaw;
        emitBusState();
      } else if (cur.mode === 'playing' && !cur.paused && !cur.controlsLocked) {
        const moveX = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
        const moveZ = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);

        player.isSprinting = held.has('ShiftLeft') || held.has('ShiftRight');
        const targetSpeed = player.isSprinting ? 14.5 : 8.4;

        camera.getWorldDirection(_fwd);
        _fwd.y = 0;
        if (_fwd.lengthSq() > 0.0001) _fwd.normalize();
        _right.crossVectors(_fwd, _up).normalize();

        _moveDir.set(0, 0, 0);
        if (moveZ !== 0) _moveDir.addScaledVector(_fwd, moveZ);
        if (moveX !== 0) _moveDir.addScaledVector(_right, moveX);

        if (_moveDir.lengthSq() > 0.001) {
          _moveDir.normalize();
          const accel = 1 - Math.exp(-12 * dt);
          player.speed += (targetSpeed - player.speed) * accel;
          const nx = player.x + _moveDir.x * player.speed * dt;
          const nz = player.z + _moveDir.z * player.speed * dt;
          const [rx, rz] = resolveCollisions(nx, nz, player.x, player.z);
          player.x = rx;
          player.z = rz;

          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.yaw += diff * (1 - Math.exp(-14 * dt));

          if (player.isGrounded) {
            campusAudio.playFootstep(player.isSprinting);
          }
        } else {
          player.speed *= Math.exp(-14 * dt);
          if (player.speed < 0.08) player.speed = 0;
        }

        // Coyote time + Jump buffer
        if (player.isGrounded) player.coyoteTimer = 0.1;
        else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
        player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);

        if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
          player.vy = 8.4;
          player.isGrounded = false;
          player.jumpBuffer = 0;
          player.coyoteTimer = 0;
          campusAudio.playJump();
        }

        // Gravity
        if (!player.isGrounded || player.vy !== 0) {
          player.vy -= 22 * dt;
          player.y += player.vy * dt;
          if (player.y <= 0) {
            player.y = 0;
            player.vy = 0;
            player.isGrounded = true;
          }
        }

        localRig.root.position.set(player.x, player.y, player.z);
        localRig.root.rotation.y = player.yaw;
      } else if (cur.mode === 'playing') {
        player.speed *= Math.exp(-12 * dt);
      }

      animateStudentAvatar(localRig, dt, elapsed, player.speed, player.isGrounded, player.isSprinting, Boolean(activeBus));

      // Update Remote Multiplayer Peer Avatars smoothly
      const activePeerIds = new Set<string>();
      for (const p of cur.peers) {
        activePeerIds.add(p.id);
        let entry = remoteRigsRef.current.get(p.id);
        const cfgStr = JSON.stringify(p.avatar);
        if (!entry) {
          const rig = createStudentAvatar(p.avatar, textures.contactShadowMap, true);
          rig.root.position.set(p.x, p.y, p.z);
          rig.root.rotation.y = p.yaw;
          scene.add(rig.root);
          entry = { rig, lastConfigStr: cfgStr };
          remoteRigsRef.current.set(p.id, entry);
        } else if (entry.lastConfigStr !== cfgStr) {
          entry.rig.updateConfig(p.avatar);
          entry.lastConfigStr = cfgStr;
        }
        const dampP = 1 - Math.exp(-10 * dt);
        entry.rig.root.position.x += (p.x - entry.rig.root.position.x) * dampP;
        entry.rig.root.position.y += (p.y - entry.rig.root.position.y) * dampP;
        entry.rig.root.position.z += (p.z - entry.rig.root.position.z) * dampP;
        let dyaw = p.yaw - entry.rig.root.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        entry.rig.root.rotation.y += dyaw * dampP;
        entry.rig.setSpeaking(p.isSpeaking);
        animateStudentAvatar(entry.rig, dt, elapsed, p.speed, p.isGrounded, p.isSprinting);
      }
      for (const [pid, entry] of remoteRigsRef.current.entries()) {
        if (!activePeerIds.has(pid)) {
          scene.remove(entry.rig.root);
          entry.rig.dispose();
          remoteRigsRef.current.delete(pid);
        }
      }

      // Camera Choreography (Live atmospheric sweep on Title Screen vs Bus View vs Damped gameplay cam)
      if (cur.mode === 'title') {
        const orbitA = elapsed * 0.11 + 0.72;
        _camGoal.set(
          Math.cos(orbitA) * 68 - 10,
          28 + Math.sin(elapsed * 0.25) * 4,
          Math.sin(orbitA) * 58 + 16
        );
        _camTarget.set(-8, 6, 8);
        camera.position.lerp(_camGoal, 1 - Math.exp(-2.8 * dt));
        camera.lookAt(_camTarget);
      } else if (activeBus) {
        const byaw = activeBus.group.rotation.y;
        _busFwd.set(Math.sin(byaw), 0, Math.cos(byaw));
        _busRight.set(Math.cos(byaw), 0, -Math.sin(byaw));

        if (windowView) {
          // Interior panoramic window seat camera looking forward & slightly across passing campus!
          const sideSign = seatIndex % 2 === 0 ? -1 : 1;
          _camGoal.set(player.x, player.y + 1.48, player.z).addScaledVector(_busFwd, -0.15).addScaledVector(_busRight, -sideSign * 0.28);
          _camTarget.copy(_camGoal).addScaledVector(_busFwd, 9.5).addScaledVector(_busRight, sideSign * 2.1);
          _camTarget.y -= 0.18;
          camera.position.lerp(_camGoal, 1 - Math.exp(-14 * dt));
          camera.lookAt(_camTarget);
        } else {
          // External KUET Bus Chase Camera
          _camGoal.copy(activeBus.group.position).addScaledVector(_busFwd, -14.5).addScaledVector(_up, 6.2);
          _camTarget.copy(activeBus.group.position).addScaledVector(_busFwd, 3.5).addScaledVector(_up, 2.2);
          camera.position.lerp(_camGoal, 1 - Math.exp(-7 * dt));
          camera.lookAt(_camTarget);
        }
      } else {
        const modeCfg =
          cur.cameraMode === 'aerial'
            ? { dist: 28, height: 22, shoulderX: 0 }
            : cur.cameraMode === 'shoulder'
            ? { dist: 6.2, height: 2.8, shoulderX: 0.9 }
            : { dist: camDistance, height: Math.sin(camPitch) * camDistance + 2.6, shoulderX: 0 };

        const horiz = cur.cameraMode === 'aerial' ? 18 : Math.cos(camPitch) * modeCfg.dist;
        _camGoal.set(
          player.x + Math.sin(camYaw) * horiz,
          player.y + modeCfg.height,
          player.z + Math.cos(camYaw) * horiz
        );
        _camTarget.set(player.x, player.y + 1.85, player.z);
        if (modeCfg.shoulderX !== 0) {
          _camTarget.x += Math.cos(camYaw) * modeCfg.shoulderX;
          _camTarget.z -= Math.sin(camYaw) * modeCfg.shoulderX;
        }
        camera.position.lerp(_camGoal, 1 - Math.exp(-9 * dt));
        camera.lookAt(_camTarget);
      }

      // Keep sun shadow frustum tightly centered on active zone
      sun.position.set(player.x + preset.sunPos[0] * 0.5, preset.sunPos[1], player.z + preset.sunPos[2] * 0.5);
      sun.target.position.set(player.x, 0, player.z);
      sun.target.updateMatrixWorld();

      // Check proximity prompts for KUET Buses, quests, & heritage relay beacons
      if (cur.mode === 'playing') {
        let nextPrompt: ActivePrompt | null = null;

        if (!activeBus) {
          // Priority 1: Check KUET University Bus boarding proximity
          for (const bus of campus.buses) {
            bus.getDoorWorldPos(_doorPos);
            const dDoor = Math.hypot(player.x - _doorPos.x, player.z - _doorPos.z);
            const dCenter = Math.hypot(player.x - bus.group.position.x, player.z - bus.group.position.z);
            if (dDoor < 5.6 || dCenter < 5.8) {
              nextPrompt = {
                id: `bus-${bus.id}`,
                kind: 'bus',
                busId: bus.id,
                label: 'Board KUET Bus',
                sublabel: `${bus.name} · Press E to enter & sit`,
              };
              break;
            }
          }

          // Check relay targets automatically
          const relayQuest = CAMPUS_QUESTS.find((q) => q.puzzleType === 'heritage_relay');
          if (relayQuest && relayQuest.relayTargets && !cur.completedQuestIds.includes(relayQuest.id)) {
            for (const rt of relayQuest.relayTargets) {
              if (!cur.relayDoneIds.includes(rt.id) && Math.hypot(player.x - rt.x, player.z - rt.z) < 5.2) {
                cur.onRelayStamp(rt.id);
                campusAudio.playQuestComplete();
              }
            }
          }

          if (!nextPrompt) {
            for (const q of CAMPUS_QUESTS) {
              if (cur.completedQuestIds.includes(q.id)) continue;
              if (q.puzzleType === 'heritage_relay') continue;
              const dist = Math.hypot(player.x - q.x, player.z - q.z);
              if (dist < 6.4) {
                nextPrompt = {
                  id: q.id,
                  label: q.title,
                  sublabel: `${q.locationName} · +${q.xpReward} XP`,
                  kind: 'quest',
                  questId: q.id,
                };
                break;
              }
            }
          }
        }

        const nextId = nextPrompt?.id ?? null;
        if (nextId !== lastPromptId) {
          lastPromptId = nextId;
          lastPromptRef.current = nextPrompt;
          cur.onPromptChange(nextPrompt);
        }

        // Throttled telemetry push to React HUD & WebSocket server
        if (now - lastHudEmitAt > 65) {
          lastHudEmitAt = now;
          lastPlaceName = findNearestPlaceName(player.x, player.z);
          const ll = worldToLatLon(player.x, player.z);
          cur.onMoveUpdate({
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            speed: player.speed,
            isGrounded: player.isGrounded,
            isSprinting: player.isSprinting,
            placeName: lastPlaceName,
            lat: ll.lat,
            lon: ll.lon,
          });
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);

      localRig.dispose();
      for (const entry of remoteRigsRef.current.values()) {
        entry.rig.dispose();
      }
      remoteRigsRef.current.clear();
      campus.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglLost) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#0d1820] text-[#f3f0e8]">
        <div className="hud-surface-strong rounded-xl p-6 text-center max-w-sm">
          <h2 className="font-display text-xl font-semibold">WebGL Context Paused</h2>
          <p className="mt-2 text-sm text-[#b9c2c6]">
            The 3D viewport was temporarily reclaimed by your browser. Refresh or return to resume exploring KUET Campus.
          </p>
        </div>
      </div>
    );
  }

  return <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />;
}
