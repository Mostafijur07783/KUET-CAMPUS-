import * as THREE from 'three';

export interface ProceduralTexturePack {
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  fieldPitchMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  walkwayMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
  windowEmissiveMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor: boolean
) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. KUET Signature Red Brick (Albedo + Bump)
  const [brickC, bCtx] = makeCanvas(256, 256);
  const [bumpC, bumpCtx] = makeCanvas(256, 256);
  const randBrick = seededRand(1967);
  bCtx.fillStyle = '#c8bfb2'; // warm mortar
  bCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#383838';
  bumpCtx.fillRect(0, 0, 256, 256);

  const rows = 16;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 2;
      const y = r * rowH + 2;
      const w = colW - 4;
      const h = rowH - 4;
      const shade = 0.85 + randBrick() * 0.3;
      const red = Math.min(255, Math.round(166 * shade + (randBrick() - 0.5) * 18));
      const green = Math.min(255, Math.round(78 * shade + (randBrick() - 0.5) * 14));
      const blue = Math.min(255, Math.round(58 * shade + (randBrick() - 0.5) * 10));
      bCtx.fillStyle = `rgb(${red},${green},${blue})`;
      bCtx.fillRect(x, y, w, h);

      // subtle top highlight
      bCtx.fillStyle = 'rgba(255,220,190,0.08)';
      bCtx.fillRect(x, y, w, 2);

      const bv = Math.round(180 + randBrick() * 55);
      bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bumpCtx.fillRect(x, y, w, h);
    }
  }
  const brickMap = configureRepeat(new THREE.CanvasTexture(brickC), 2, 2, aniso, true);
  const brickBump = configureRepeat(new THREE.CanvasTexture(bumpC), 2, 2, aniso, false);

  // 2. Warm Cream Concrete Plaster
  const [concC, cCtx] = makeCanvas(256, 256);
  const randConc = seededRand(2003);
  cCtx.fillStyle = '#e5ded2';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = randConc() * 256;
    const y = randConc() * 256;
    const v = randConc() > 0.5 ? 'rgba(255,255,250,0.07)' : 'rgba(90,82,70,0.06)';
    cCtx.fillStyle = v;
    cCtx.fillRect(x, y, 2 + randConc() * 3, 2 + randConc() * 3);
  }
  const concreteMap = configureRepeat(new THREE.CanvasTexture(concC), 2, 2, aniso, true);

  // 3. Tropical Campus Grass Lawn
  const [grassC, gCtx] = makeCanvas(256, 256);
  const randGrass = seededRand(2013);
  gCtx.fillStyle = '#4f7a3d';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = randGrass() * 256;
    const y = randGrass() * 256;
    const r = 1 + randGrass() * 4;
    const pick = randGrass();
    if (pick < 0.35) gCtx.fillStyle = 'rgba(102,146,72,0.38)';
    else if (pick < 0.7) gCtx.fillStyle = 'rgba(58,96,44,0.32)';
    else gCtx.fillStyle = 'rgba(130,156,74,0.22)';
    gCtx.fillRect(x, y, r, r * 1.4);
  }
  const grassMap = configureRepeat(new THREE.CanvasTexture(grassC), 26, 26, aniso, true);

  // 4. Central Playground Mowed Turf + Cricket Pitch
  const [pitchC, pCtx] = makeCanvas(512, 512);
  for (let i = 0; i < 16; i++) {
    pCtx.fillStyle = i % 2 === 0 ? '#578742' : '#4e7c3a';
    pCtx.fillRect(0, i * 32, 512, 32);
  }
  // Boundary oval
  pCtx.strokeStyle = 'rgba(245, 245, 238, 0.75)';
  pCtx.lineWidth = 5;
  pCtx.beginPath();
  pCtx.ellipse(256, 256, 224, 212, 0, 0, Math.PI * 2);
  pCtx.stroke();
  // Inner 30-yard circle dashed
  pCtx.setLineDash([12, 10]);
  pCtx.lineWidth = 3;
  pCtx.beginPath();
  pCtx.ellipse(256, 256, 118, 112, 0, 0, Math.PI * 2);
  pCtx.stroke();
  pCtx.setLineDash([]);
  // Central cricket pitch
  pCtx.fillStyle = '#c5ad7e';
  pCtx.fillRect(240, 206, 32, 100);
  pCtx.strokeStyle = 'rgba(255,255,255,0.85)';
  pCtx.lineWidth = 2;
  pCtx.strokeRect(244, 216, 24, 80);
  const fieldPitchMap = configureRepeat(new THREE.CanvasTexture(pitchC), 1, 1, aniso, true);
  fieldPitchMap.wrapS = THREE.ClampToEdgeWrapping;
  fieldPitchMap.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Asphalt Road
  const [roadC, rCtx] = makeCanvas(256, 256);
  const randRoad = seededRand(8950);
  rCtx.fillStyle = '#383d42';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const g = Math.round(46 + randRoad() * 34);
    rCtx.fillStyle = `rgb(${g},${g + 2},${g + 4})`;
    rCtx.fillRect(randRoad() * 256, randRoad() * 256, 2, 2);
  }
  // White curb edges
  rCtx.fillStyle = '#b9b4a8';
  rCtx.fillRect(0, 0, 12, 256);
  rCtx.fillRect(244, 0, 12, 256);
  // Subtle dashed center divider
  rCtx.fillStyle = 'rgba(232, 224, 198, 0.72)';
  for (let y = 8; y < 256; y += 64) {
    rCtx.fillRect(125, y, 6, 32);
  }
  const asphaltMap = configureRepeat(new THREE.CanvasTexture(roadC), 1, 3, aniso, true);

  // 6. Brick Herringbone Walkway / Plaza
  const [walkC, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#bfb4a2';
  wCtx.fillRect(0, 0, 256, 256);
  const randWalk = seededRand(1971);
  for (let y = 0; y < 256; y += 16) {
    const shift = ((y / 16) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const t = 0.9 + randWalk() * 0.2;
      wCtx.fillStyle = `rgb(${Math.round(168 * t)},${Math.round(108 * t)},${Math.round(86 * t)})`;
      wCtx.fillRect(x + shift + 1, y + 1, 30, 14);
    }
  }
  const walkwayMap = configureRepeat(new THREE.CanvasTexture(walkC), 2, 4, aniso, true);

  // 7. Shimmering Pond Water Texture
  const [watC, waCtx] = makeCanvas(256, 256);
  const grad = waCtx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1e6974');
  grad.addColorStop(0.5, '#257c85');
  grad.addColorStop(1, '#1a5a66');
  waCtx.fillStyle = grad;
  waCtx.fillRect(0, 0, 256, 256);
  const randWa = seededRand(2290);
  for (let i = 0; i < 120; i++) {
    const x = randWa() * 256;
    const y = randWa() * 256;
    const w = 18 + randWa() * 44;
    waCtx.fillStyle = 'rgba(170, 228, 232, 0.14)';
    waCtx.beginPath();
    waCtx.ellipse(x, y, w * 0.5, 2.5 + randWa() * 2, 0.1, 0, Math.PI * 2);
    waCtx.fill();
  }
  const waterMap = configureRepeat(new THREE.CanvasTexture(watC), 2, 2, aniso, true);

  // 8. Architectural Window Grid + Warm Night Emissive Map
  const [winC, wiCtx] = makeCanvas(256, 128);
  const [emC, emCtx] = makeCanvas(256, 128);
  const randWin = seededRand(404);
  wiCtx.fillStyle = '#0e161d';
  wiCtx.fillRect(0, 0, 256, 128);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 128);

  const wCols = 8;
  const wRows = 2;
  for (let r = 0; r < wRows; r++) {
    for (let c = 0; c < wCols; c++) {
      const px = c * 32 + 5;
      const py = r * 64 + 14;
      const pw = 22;
      const ph = 36;
      // Glass gradient
      const gWin = wiCtx.createLinearGradient(px, py, px, py + ph);
      gWin.addColorStop(0, '#5a8499');
      gWin.addColorStop(0.5, '#34586a');
      gWin.addColorStop(1, '#203642');
      wiCtx.fillStyle = gWin;
      wiCtx.fillRect(px, py, pw, ph);
      // Mullions
      wiCtx.strokeStyle = '#d9d2c5';
      wiCtx.lineWidth = 2;
      wiCtx.strokeRect(px, py, pw, ph);
      wiCtx.beginPath();
      wiCtx.moveTo(px + pw / 2, py);
      wiCtx.lineTo(px + pw / 2, py + ph);
      wiCtx.moveTo(px, py + ph * 0.55);
      wiCtx.lineTo(px + pw, py + ph * 0.55);
      wiCtx.stroke();

      // Occasional warm room light for night/sunset
      if (randWin() < 0.42) {
        const warmth = randWin() > 0.35 ? '#ffd48a' : '#d6f0ff';
        emCtx.fillStyle = warmth;
        emCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
      }
    }
  }
  const windowMap = configureRepeat(new THREE.CanvasTexture(winC), 2, 1, aniso, true);
  const windowEmissiveMap = configureRepeat(new THREE.CanvasTexture(emC), 2, 1, aniso, true);

  // 9. Radial Soft Contact Shadow
  const [shC, shCtx] = makeCanvas(128, 128);
  const sGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(8, 12, 10, 0.52)');
  sGrad.addColorStop(0.55, 'rgba(8, 12, 10, 0.22)');
  sGrad.addColorStop(1, 'rgba(8, 12, 10, 0)');
  shCtx.fillStyle = sGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  return {
    brickMap,
    brickBump,
    concreteMap,
    grassMap,
    fieldPitchMap,
    asphaltMap,
    walkwayMap,
    waterMap,
    windowMap,
    windowEmissiveMap,
    contactShadowMap,
    dispose: () => {
      brickMap.dispose();
      brickBump.dispose();
      concreteMap.dispose();
      grassMap.dispose();
      fieldPitchMap.dispose();
      asphaltMap.dispose();
      walkwayMap.dispose();
      waterMap.dispose();
      windowMap.dispose();
      windowEmissiveMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

export function createSignTexture(
  title: string,
  subtitle?: string,
  bgColor = '#1c3b3c',
  textColor = '#f4efe2',
  accentColor = '#e2a33d'
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = subtitle ? '700 44px sans-serif' : '700 54px sans-serif';
  ctx.fillText(title, 256, subtitle ? 48 : 66);

  if (subtitle) {
    ctx.fillStyle = accentColor;
    ctx.font = '600 22px sans-serif';
    ctx.fillText(subtitle, 256, 92);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFaceTexture(skinTone: string, hasGlasses: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek warmth
  ctx.fillStyle = 'rgba(205, 98, 72, 0.14)';
  ctx.beginPath();
  ctx.ellipse(84, 150, 22, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(172, 150, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = '#1d1613';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(74, 102);
  ctx.quadraticCurveTo(96, 92, 114, 100);
  ctx.moveTo(142, 100);
  ctx.quadraticCurveTo(160, 92, 182, 102);
  ctx.stroke();

  // Eyes (sclera + iris + highlight)
  for (const ex of [94, 162]) {
    ctx.fillStyle = '#f8f6f2';
    ctx.beginPath();
    ctx.ellipse(ex, 124, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b1e16';
    ctx.beginPath();
    ctx.arc(ex, 124, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.5, 121, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose shadow
  ctx.strokeStyle = 'rgba(60, 32, 18, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 126);
  ctx.quadraticCurveTo(132, 148, 124, 156);
  ctx.stroke();

  // Warm smile
  ctx.strokeStyle = '#6c3428';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 162, 26, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  // Optional glasses painted crisp on face
  if (hasGlasses) {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 5;
    ctx.strokeRect(72, 108, 44, 30);
    ctx.strokeRect(140, 108, 44, 30);
    ctx.beginPath();
    ctx.moveTo(116, 122);
    ctx.lineTo(140, 122);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createNameTagTexture(name: string, dept: string, isSpeaking: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(320, 72);
  ctx.clearRect(0, 0, 320, 72);

  ctx.fillStyle = isSpeaking ? 'rgba(21, 94, 72, 0.92)' : 'rgba(11, 18, 25, 0.82)';
  ctx.strokeStyle = isSpeaking ? '#52e0a5' : 'rgba(235, 224, 204, 0.28)';
  ctx.lineWidth = isSpeaking ? 4 : 2;
  ctx.beginPath();
  ctx.roundRect(14, 10, 292, 52, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5f2ea';
  ctx.font = '700 24px sans-serif';
  const shortName = name.length > 14 ? name.slice(0, 13) + '…' : name;
  ctx.fillText(shortName, 160, 29);

  ctx.fillStyle = isSpeaking ? '#9af7cc' : '#e2a33d';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(isSpeaking ? `${dept} · Speaking` : `KUET ${dept}`, 160, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingLabelTexture(name: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 84);
  ctx.clearRect(0, 0, 512, 84);

  ctx.fillStyle = 'rgba(13, 22, 28, 0.86)';
  ctx.strokeStyle = 'rgba(226, 163, 61, 0.82)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 64, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8f4ea';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = name.length > 26 ? 21 : name.length > 18 ? 24 : 28;
  ctx.font = `700 ${fontSize}px sans-serif`;
  ctx.fillText(name, 256, 43);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createLeafClusterTexture(mode: 'green' | 'krishnachura'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const rand = seededRand(mode === 'green' ? 3011 : 4079);

  // Branching woody twig veins inside cluster
  ctx.strokeStyle = '#3d2f22';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.4;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    ctx.stroke();
  }

  const count = mode === 'green' ? 148 : 132;
  for (let i = 0; i < count; i++) {
    const dist = Math.sqrt(rand()) * 102;
    const ang = rand() * Math.PI * 2;
    const x = 128 + Math.cos(ang) * dist;
    const y = 128 + Math.sin(ang) * dist;
    const rx = mode === 'green' ? 10 + rand() * 14 : 7 + rand() * 11;
    const ry = rx * (0.45 + rand() * 0.3);
    const rot = rand() * Math.PI;

    if (mode === 'green') {
      const shade = rand();
      ctx.fillStyle =
        shade < 0.3
          ? '#245229'
          : shade < 0.65
          ? '#346d34'
          : shade < 0.9
          ? '#4b8a3f'
          : '#68a649';
    } else {
      const pick = rand();
      ctx.fillStyle =
        pick < 0.28
          ? '#2f5e2c'
          : pick < 0.56
          ? '#c42e1d'
          : pick < 0.84
          ? '#e04f24'
          : '#f07c2e';
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPalmFrondTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);

  ctx.strokeStyle = '#536e32';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 252);
  ctx.lineTo(64, 12);
  ctx.stroke();

  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const y = 246 - t * 228;
    const span = Math.sin(t * Math.PI) * 58 + 6;
    ctx.fillStyle = i % 2 === 0 ? '#3a7a34' : '#4a8f3d';

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.quadraticCurveTo(64 + side * span * 0.6, y - 6, 64 + side * span, y + 6);
      ctx.quadraticCurveTo(64 + side * span * 0.45, y + 4, 64, y + 5);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBusSignTexture(
  title: string,
  subtitle: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#14171a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d49a38';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb830';
  ctx.font = '700 44px sans-serif';
  ctx.fillText(title, 256, 48);
  ctx.fillStyle = '#ffe5ad';
  ctx.font = '600 22px sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBusSideBannerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  // Iconic cream upper body + maroon lower KUET stripe + thin gold pin-stripe
  ctx.fillStyle = '#f2ece0';
  ctx.fillRect(0, 0, 1024, 150);
  ctx.fillStyle = '#7c2420';
  ctx.fillRect(0, 150, 1024, 106);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(0, 146, 1024, 10);
  ctx.fillRect(0, 224, 1024, 6);

  ctx.fillStyle = '#f8f3e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 38px sans-serif';
  ctx.fillText('KHULNA UNIVERSITY OF ENGINEERING & TECHNOLOGY', 512, 190);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

