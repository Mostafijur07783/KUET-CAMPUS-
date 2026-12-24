import * as THREE from 'three';
import { AvatarConfig } from '../types';
import { createFaceTexture, createNameTagTexture } from './textures';

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  voiceRing: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  config: AvatarConfig;
  walkPhase: number;
  lastSpeakingTag: boolean;
  setSpeaking: (speaking: boolean) => void;
  updateConfig: (cfg: AvatarConfig) => void;
  dispose: () => void;
}

/**
 * Builds a realistic sculpted multi-part student avatar with smooth ellipsoid head,
 * rounded jaw/neck, tapered torso/waist/pelvis, knee & elbow joints, contoured sneakers,
 * layered hair/headwear, fabric roughness variation, and seated pose support for the KUET bus.
 */
export function createStudentAvatar(
  config: AvatarConfig,
  contactShadowMap: THREE.CanvasTexture,
  showNameTag: boolean
): AvatarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const leftShinPivot = new THREE.Group();
  const rightShinPivot = new THREE.Group();

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Grounded contact shadow disc
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.18, 1.18));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // Voice activity ring
  const ringGeo = trackGeo(new THREE.RingGeometry(0.56, 0.68, 32));
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38d996,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const voiceRing = new THREE.Mesh(ringGeo, ringMat);
  voiceRing.position.y = 0.05;
  root.add(voiceRing);

  root.add(bodyGroup);

  let nameSprite: THREE.Sprite | undefined;
  let lastSpeakingTag = false;

  const clearGroup = (g: THREE.Group) => {
    while (g.children.length > 0) g.remove(g.children[0]);
  };

  const buildParts = (cfg: AvatarConfig) => {
    for (const t of disposableTex) t.dispose();
    disposableTex.length = 0;

    clearGroup(bodyGroup);
    clearGroup(headGroup);
    clearGroup(leftArmPivot);
    clearGroup(rightArmPivot);
    clearGroup(leftLegPivot);
    clearGroup(rightLegPivot);
    clearGroup(leftShinPivot);
    clearGroup(rightShinPivot);

    bodyGroup.scale.setScalar(cfg.heightScale || 1);

    const skinMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: cfg.skinTone,
        roughness: 0.54,
        metalness: 0.0,
        sheen: 0.18,
        sheenRoughness: 0.65,
      })
    );
    const topMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: cfg.topColor,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.45,
        sheenRoughness: 0.85,
      })
    );
    const accentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.accentColor,
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    const bottomMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: cfg.bottomColor,
        roughness: 0.9,
        metalness: 0.0,
        sheen: 0.28,
        sheenRoughness: 0.9,
      })
    );
    const shoeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.shoeColor,
        roughness: 0.46,
        metalness: 0.08,
      })
    );
    const soleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9d6ce,
        roughness: 0.85,
        metalness: 0.0,
      })
    );
    const hairMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: cfg.hairColor,
        roughness: 0.64,
        metalness: 0.06,
        sheen: 0.32,
        sheenRoughness: 0.55,
      })
    );

    // --- SCULPTED LEGS ---
    const makeLeg = (pivot: THREE.Group, shinPivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.118, 0.89, 0);

      // Hip socket cap
      const hip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 14, 12)), bottomMat);
      hip.scale.set(1, 0.9, 1.05);
      pivot.add(hip);

      // Tapered muscular thigh
      const thigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.072, 0.41, 14)), bottomMat);
      thigh.position.y = -0.205;
      thigh.scale.set(1, 1, 1.06);
      thigh.castShadow = true;
      pivot.add(thigh);

      // Knee joint cap
      shinPivot.position.set(0, -0.41, 0);
      const knee = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.071, 12, 10)), bottomMat);
      shinPivot.add(knee);

      // Tapered calf / trouser lower leg
      const shin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.071, 0.056, 0.38, 14)), bottomMat);
      shin.position.y = -0.19;
      shin.castShadow = true;
      shinPivot.add(shin);

      // Sneaker cuff + ankle collar
      const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.068, 0.045, 12)), soleMat);
      cuff.position.y = -0.37;
      shinPivot.add(cuff);

      // Sculpted athletic sneaker (heel, midfoot, rounded toe box, rubber midsole, lace patch)
      const midsole = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.042, 0.155, 6, 12)), soleMat);
      midsole.rotation.x = Math.PI / 2;
      midsole.scale.set(1.55, 1, 0.56);
      midsole.position.set(0, -0.452, 0.055);
      shinPivot.add(midsole);

      const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.058, 0.125, 6, 12)), shoeMat);
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1.18, 1, 0.72);
      upper.position.set(0, -0.415, 0.052);
      upper.castShadow = true;
      shinPivot.add(upper);

      const lace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.018, 0.09)), soleMat);
      lace.position.set(0, -0.378, 0.08);
      lace.rotation.x = 0.25;
      shinPivot.add(lace);

      pivot.add(shinPivot);
      bodyGroup.add(pivot);
    };
    makeLeg(leftLegPivot, leftShinPivot, -1);
    makeLeg(rightLegPivot, rightShinPivot, 1);

    // --- CONTOURED PELVIS & WAIST ---
    const pelvis = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.145, 0.15, 8, 14)),
      bottomMat
    );
    pelvis.rotation.z = Math.PI / 2;
    pelvis.scale.set(1, 0.85, 0.78);
    pelvis.position.set(0, 0.91, 0);
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);

    // --- SCULPTED HUMAN TORSO (LatheGeometry hourglass/athletic taper!) ---
    const torsoPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.165, 0.02),
      new THREE.Vector2(0.155, 0.16), // subtle natural waist
      new THREE.Vector2(0.185, 0.34), // chest volume
      new THREE.Vector2(0.205, 0.49), // upper shoulders
      new THREE.Vector2(0.145, 0.57), // trapezius slope
      new THREE.Vector2(0.068, 0.60), // collar opening
      new THREE.Vector2(0.0, 0.60),
    ];
    const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoPts, 18));
    const torso = new THREE.Mesh(torsoGeo, topMat);
    torso.scale.set(1.16, cfg.outfitStyle === 'panjabi' ? 1.06 : 1.0, 0.72);
    torso.position.set(0, 0.93, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Outfit secondary sculptural details
    if (cfg.outfitStyle === 'panjabi') {
      const skirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.255, 0.36, 18)), topMat);
      skirt.position.set(0, 0.83, 0);
      skirt.scale.set(1.14, 1, 0.72);
      skirt.castShadow = true;
      bodyGroup.add(skirt);

      const placket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.25, 0.022)), accentMat);
      placket.position.set(0, 1.36, 0.132);
      bodyGroup.add(placket);
    } else if (cfg.outfitStyle === 'hoodie') {
      const hood = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.13, 0.048, 12, 20)), topMat);
      hood.rotation.x = Math.PI / 2 + 0.36;
      hood.position.set(0, 1.52, -0.058);
      bodyGroup.add(hood);

      const pocket = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.055, 0.17, 6, 10)), accentMat);
      pocket.rotation.z = Math.PI / 2;
      pocket.scale.set(1, 0.95, 0.45);
      pocket.position.set(0, 1.07, 0.125);
      bodyGroup.add(pocket);

      for (const sx of [-0.048, 0.048]) {
        const str = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.18, 6)), accentMat);
        str.position.set(sx, 1.39, 0.14);
        bodyGroup.add(str);
      }
    } else if (cfg.outfitStyle === 'jacket' || cfg.outfitStyle === 'flannel') {
      const inner = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.085, 0.52, 12)), accentMat);
      inner.scale.set(1.05, 1, 1.48);
      inner.position.set(0, 1.24, 0.022);
      bodyGroup.add(inner);
      const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.115, 0.032, 8, 18, Math.PI * 1.4)), topMat);
      collar.rotation.x = Math.PI / 2 + 0.25;
      collar.rotation.z = -0.62;
      collar.position.set(0, 1.5, -0.015);
      bodyGroup.add(collar);
    } else if (cfg.outfitStyle === 'polo') {
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.105, 0.125, 0.06, 16)), accentMat);
      collar.position.set(0, 1.53, 0);
      bodyGroup.add(collar);
    } else {
      const stripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.186, 0.174, 0.085, 18)), accentMat);
      stripe.scale.set(1.16, 1, 0.725);
      stripe.position.set(0, 1.29, 0);
      bodyGroup.add(stripe);
    }

    // Student ID Lanyard
    if (cfg.hasLanyard) {
      const strapMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.48 }));
      const badgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.3 }));
      for (const side of [-1, 1]) {
        const s = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.28, 0.012)), strapMat);
        s.position.set(side * 0.048, 1.4, 0.135);
        s.rotation.z = -side * 0.22;
        bodyGroup.add(s);
      }
      const badge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.098, 0.012)), badgeMat);
      badge.position.set(0, 1.24, 0.145);
      bodyGroup.add(badge);
    }

    // Contoured Backpack
    if (cfg.hasBackpack) {
      const packMat = trackMat(
        new THREE.MeshPhysicalMaterial({ color: cfg.backpackColor, roughness: 0.8, sheen: 0.25 })
      );
      const pack = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.13, 0.2, 8, 14)), packMat);
      pack.scale.set(1.25, 1, 0.72);
      pack.position.set(0, 1.26, -0.20);
      pack.castShadow = true;
      bodyGroup.add(pack);

      const frontPocket = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.07, 0.12, 6, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.68 }))
      );
      frontPocket.scale.set(1.4, 1, 0.55);
      frontPocket.position.set(0, 1.18, -0.285);
      bodyGroup.add(frontPocket);

      for (const sx of [-0.135, 0.135]) {
        const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.34, 0.025)), packMat);
        strap.position.set(sx, 1.37, 0.118);
        strap.rotation.z = sx > 0 ? -0.08 : 0.08;
        bodyGroup.add(strap);
      }
    }

    // --- SCULPTED ARTICULATED ARMS ---
    const isShortSleeve = cfg.outfitStyle === 'tee' || cfg.outfitStyle === 'polo';
    const makeArm = (pivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.258, 1.44, 0);

      const shoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.074, 12, 10)), topMat);
      shoulder.castShadow = true;
      pivot.add(shoulder);

      const upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.064, 0.052, 0.27, 12)), topMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      pivot.add(upper);

      const elbow = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.051, 10, 8)),
        isShortSleeve ? skinMat : topMat
      );
      elbow.position.y = -0.27;
      pivot.add(elbow);

      const forearm = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.051, 0.039, 0.26, 12)),
        isShortSleeve ? skinMat : topMat
      );
      forearm.position.y = -0.4;
      forearm.castShadow = true;
      pivot.add(forearm);

      const hand = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.036, 0.048, 6, 10)), skinMat);
      hand.position.y = -0.555;
      hand.scale.set(0.85, 1, 0.65);
      pivot.add(hand);

      const thumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.015, 0.032, 4, 6)), skinMat);
      thumb.position.set(-side * 0.032, -0.545, 0.02);
      thumb.rotation.z = side * 0.45;
      pivot.add(thumb);

      bodyGroup.add(pivot);
    };
    makeArm(leftArmPivot, -1);
    makeArm(rightArmPivot, 1);

    // --- NECK & REALISTIC ROUNDED HEAD ---
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.072, 0.14, 14)), skinMat);
    neck.position.set(0, 1.56, 0.005);
    bodyGroup.add(neck);

    headGroup.position.set(0, 1.74, 0.01);
    const faceTex = createFaceTexture(cfg.skinTone, cfg.hasGlasses);
    disposableTex.push(faceTex);

    // Smooth sculpted skull/face ellipsoid
    const headBase = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.148, 22, 18)), skinMat);
    headBase.scale.set(0.92, 1.12, 0.98);
    headBase.castShadow = true;
    headGroup.add(headBase);

    // Slight contoured face-plane overlay curving across front of head
    const faceGeo = trackGeo(new THREE.SphereGeometry(0.151, 20, 16, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.22, Math.PI * 0.58));
    const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.56 }));
    const faceOverlay = new THREE.Mesh(faceGeo, faceMat);
    faceOverlay.rotation.y = Math.PI / 2;
    faceOverlay.scale.set(0.92, 1.12, 0.98);
    headGroup.add(faceOverlay);

    // Sculpted subtle nose bridge
    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.052, 8)), skinMat);
    nose.rotation.x = Math.PI / 2 + 0.18;
    nose.position.set(0, -0.01, 0.15);
    headGroup.add(nose);

    // Rounded ears
    for (const ex of [-0.138, 0.138]) {
      const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 8)), skinMat);
      ear.scale.set(0.55, 1.15, 0.85);
      ear.position.set(ex, -0.005, -0.01);
      headGroup.add(ear);
    }

    // Layered realistic hair & headwear styles
    if (cfg.hairStyle === 'hijab') {
      const hijabMat = trackMat(new THREE.MeshPhysicalMaterial({ color: cfg.hairColor, roughness: 0.88, sheen: 0.35 }));
      const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.165, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.76)), hijabMat);
      shell.scale.set(0.96, 1.1, 1.04);
      shell.position.set(0, 0.012, -0.015);
      shell.castShadow = true;
      headGroup.add(shell);

      const drape = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.155, 0.22, 0.26, 16)), hijabMat);
      drape.position.set(0, -0.17, -0.018);
      drape.scale.set(1.06, 1, 0.82);
      headGroup.add(drape);
    } else {
      // Sculpted crown cap wrapping upper skull cleanly
      const crown = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.157, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        hairMat
      );
      crown.scale.set(0.95, 1.08, 1.03);
      crown.position.set(0, 0.024, -0.012);
      crown.castShadow = true;
      headGroup.add(crown);

      const backHair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.145, 16, 12)),
        hairMat
      );
      backHair.scale.set(0.92, 0.95, 0.65);
      backHair.position.set(0, 0.0, -0.075);
      headGroup.add(backHair);

      if (cfg.hairStyle === 'wavy') {
        const swoop = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.055, 0.14, 6, 10)), hairMat);
        swoop.rotation.z = Math.PI / 2 - 0.18;
        swoop.scale.set(1, 1, 0.65);
        swoop.position.set(0.02, 0.145, 0.078);
        headGroup.add(swoop);
      } else if (cfg.hairStyle === 'long') {
        const flow = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.135, 0.24, 8, 14)), hairMat);
        flow.scale.set(1.02, 1, 0.56);
        flow.position.set(0, -0.14, -0.105);
        flow.castShadow = true;
        headGroup.add(flow);
      } else if (cfg.hairStyle === 'bun') {
        const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 14, 12)), hairMat);
        bun.position.set(0, 0.095, -0.175);
        bun.castShadow = true;
        headGroup.add(bun);
      } else if (cfg.hairStyle === 'curly') {
        const puffs: Array<[number, number, number]> = [
          [-0.08, 0.15, 0.04],
          [0.08, 0.15, 0.04],
          [0, 0.175, -0.02],
          [-0.12, 0.11, -0.04],
          [0.12, 0.11, -0.04],
          [0, 0.13, 0.08],
        ];
        for (const [px, py, pz] of puffs) {
          const p = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 10, 8)), hairMat);
          p.position.set(px, py, pz);
          headGroup.add(p);
        }
      } else if (cfg.hairStyle === 'cap') {
        const capMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.72 }));
        const dome = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.162, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
          capMat
        );
        dome.position.set(0, 0.04, 0);
        headGroup.add(dome);
        const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.018, 16, 1, false, -Math.PI / 2, Math.PI)), capMat);
        brim.position.set(0, 0.065, 0.105);
        brim.rotation.x = 0.08;
        headGroup.add(brim);
      }
    }

    // Optional Headphones
    if (cfg.hasHeadphones) {
      const hpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.3, metalness: 0.72 }));
      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.162, 0.02, 8, 22, Math.PI)), hpMat);
      band.position.set(0, 0.04, 0);
      headGroup.add(band);
      for (const sx of [-0.156, 0.156]) {
        const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.058, 0.042, 14)), hpMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx, 0, 0);
        headGroup.add(cup);
      }
    }

    bodyGroup.add(headGroup);

    // Floating Name Tag Sprite for multiplayer peers
    if (nameSprite) {
      root.remove(nameSprite);
      nameSprite.material.map?.dispose();
      nameSprite.material.dispose();
      nameSprite = undefined;
    }
    if (showNameTag) {
      const tagTex = createNameTagTexture(cfg.name, cfg.department, lastSpeakingTag);
      const tagMat = new THREE.SpriteMaterial({
        map: tagTex,
        transparent: true,
        depthWrite: false,
      });
      nameSprite = new THREE.Sprite(tagMat);
      nameSprite.position.set(0, 2.38 * (cfg.heightScale || 1), 0);
      nameSprite.scale.set(2.05, 0.46, 1);
      root.add(nameSprite);
    }
  };

  buildParts(config);

  const rig: AvatarRig = {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    leftShinPivot,
    rightShinPivot,
    voiceRing,
    get nameSprite() {
      return nameSprite;
    },
    config: { ...config },
    walkPhase: 0,
    lastSpeakingTag: false,
    setSpeaking(speaking: boolean) {
      const mat = voiceRing.material as THREE.MeshBasicMaterial;
      mat.opacity = speaking ? 0.72 : 0.0;
      if (speaking !== lastSpeakingTag) {
        lastSpeakingTag = speaking;
        rig.lastSpeakingTag = speaking;
        if (nameSprite && showNameTag) {
          const oldMap = nameSprite.material.map;
          nameSprite.material.map = createNameTagTexture(rig.config.name, rig.config.department, speaking);
          nameSprite.material.needsUpdate = true;
          oldMap?.dispose();
        }
      }
    },
    updateConfig(cfg: AvatarConfig) {
      rig.config = { ...cfg };
      buildParts(cfg);
    },
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTex) t.dispose();
      if (nameSprite) {
        nameSprite.material.map?.dispose();
        nameSprite.material.dispose();
      }
    },
  };

  return rig;
}

export function animateStudentAvatar(
  rig: AvatarRig,
  dt: number,
  elapsed: number,
  speed: number,
  isGrounded: boolean,
  isSprinting: boolean,
  isSeated = false
) {
  const damp = 1 - Math.exp(-14 * dt);

  if (isSeated) {
    // Natural relaxed sitting pose inside the KUET Bus
    rig.leftLegPivot.rotation.x += (-1.45 - rig.leftLegPivot.rotation.x) * damp;
    rig.rightLegPivot.rotation.x += (-1.45 - rig.rightLegPivot.rotation.x) * damp;
    rig.leftShinPivot.rotation.x += (1.38 - rig.leftShinPivot.rotation.x) * damp;
    rig.rightShinPivot.rotation.x += (1.38 - rig.rightShinPivot.rotation.x) * damp;
    rig.leftArmPivot.rotation.x += (-0.52 - rig.leftArmPivot.rotation.x) * damp;
    rig.rightArmPivot.rotation.x += (-0.52 - rig.rightArmPivot.rotation.x) * damp;
    rig.bodyGroup.rotation.x += (0 - rig.bodyGroup.rotation.x) * damp;
    rig.bodyGroup.position.y += (-0.34 - rig.bodyGroup.position.y) * damp;
    rig.headGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.14;
    return;
  }

  rig.headGroup.rotation.y *= 0.9;

  const moving = speed > 0.4;
  if (moving && isGrounded) {
    rig.walkPhase += dt * (isSprinting ? 12.2 : 8.2) * Math.min(1.25, speed / 7);
  }

  const blend = moving && isGrounded ? Math.min(1, speed / 6) : 0;
  const swing = Math.sin(rig.walkPhase) * (isSprinting ? 0.72 : 0.52) * blend;
  const kneeL = Math.max(0, -Math.sin(rig.walkPhase + 0.5)) * 0.62 * blend;
  const kneeR = Math.max(0, Math.sin(rig.walkPhase + 0.5)) * 0.62 * blend;

  const targetLegL = isGrounded ? swing : -0.35;
  const targetLegR = isGrounded ? -swing : 0.25;
  rig.leftLegPivot.rotation.x += (targetLegL - rig.leftLegPivot.rotation.x) * damp;
  rig.rightLegPivot.rotation.x += (targetLegR - rig.rightLegPivot.rotation.x) * damp;
  rig.leftShinPivot.rotation.x += ((isGrounded ? kneeL : 0.45) - rig.leftShinPivot.rotation.x) * damp;
  rig.rightShinPivot.rotation.x += ((isGrounded ? kneeR : 0.4) - rig.rightShinPivot.rotation.x) * damp;

  const armTargetL = isGrounded ? -swing * 0.82 : -0.78;
  const armTargetR = isGrounded ? swing * 0.82 : -0.62;
  rig.leftArmPivot.rotation.x += (armTargetL - rig.leftArmPivot.rotation.x) * damp;
  rig.rightArmPivot.rotation.x += (armTargetR - rig.rightArmPivot.rotation.x) * damp;
  rig.leftArmPivot.rotation.z += (-0.06 - rig.leftArmPivot.rotation.z) * damp;
  rig.rightArmPivot.rotation.z += (0.06 - rig.rightArmPivot.rotation.z) * damp;

  const targetLean = moving ? (isSprinting ? 0.14 : 0.055) : 0;
  rig.bodyGroup.rotation.x += (targetLean - rig.bodyGroup.rotation.x) * damp;
  const bob = moving && isGrounded ? Math.abs(Math.sin(rig.walkPhase)) * 0.048 : Math.sin(elapsed * 2.2) * 0.014;
  rig.bodyGroup.position.y += (bob - rig.bodyGroup.position.y) * damp;

  if (rig.lastSpeakingTag) {
    rig.headGroup.rotation.x = Math.sin(elapsed * 7) * 0.05;
  } else {
    rig.headGroup.rotation.x *= 0.85;
  }
}
