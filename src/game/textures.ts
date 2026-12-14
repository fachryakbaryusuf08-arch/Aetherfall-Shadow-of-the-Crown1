import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

function drawJaggedCrack(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  length: number,
  angle: number,
  color: string,
  width: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  let x = startX;
  let y = startY;
  ctx.moveTo(x, y);
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const a = angle + (Math.random() - 0.5) * 0.85;
    x += Math.cos(a) * (length / segs);
    y += Math.sin(a) * (length / segs);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function createPbrTextureSet(
  baseColor: string,
  accentColor: string,
  pattern: 'cobble' | 'grass' | 'arcane' | 'crypt' | 'swamp' | 'cathedral' | 'metal' | 'cloth' | 'bark' | 'lavaArmor',
  maxAnisotropy: number,
  repeatCount = 14
): PbrTextureSet {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const hasEmissive = pattern === 'cathedral' || pattern === 'arcane' || pattern === 'lavaArmor';
  let emissiveCanvas: HTMLCanvasElement | null = null;
  let eCtx: CanvasRenderingContext2D | null = null;
  if (hasEmissive) {
    emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = size;
    emissiveCanvas.height = size;
    eCtx = emissiveCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);
  }

  // Base fills
  aCtx.fillStyle = baseColor;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const baseRough = pattern === 'metal' ? '#383838' : pattern === 'cloth' ? '#dcdcdc' : '#b4b4b4';
  rCtx.fillStyle = baseRough;
  rCtx.fillRect(0, 0, size, size);

  // Micro surface grain on all 3 channels
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = 1 + Math.random() * 2.8;
    const bright = Math.random() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.085)';
    aCtx.fillRect(x, y, sz, sz);

    bCtx.fillStyle = bright ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    bCtx.fillRect(x, y, sz, sz);

    rCtx.fillStyle = bright ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
    rCtx.fillRect(x, y, sz, sz);
  }

  if (pattern === 'cobble' || pattern === 'crypt' || pattern === 'arcane' || pattern === 'cathedral') {
    // Organic weathered flagstones + mossy crevices + runic cracks (ZERO flat wireframe grids)
    const rows = pattern === 'arcane' || pattern === 'cathedral' ? 6 : 8;
    const cols = pattern === 'arcane' || pattern === 'cathedral' ? 6 : 8;
    const cw = size / cols;
    const ch = size / rows;

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.45);
      for (let c = -1; c <= cols; c++) {
        const jitterX = ((r * 17 + c * 31) % 7) - 3;
        const jitterY = ((r * 23 + c * 11) % 7) - 3;
        const x = c * cw + off + jitterX;
        const y = r * ch + jitterY;
        const w = cw - 6;
        const h = ch - 6;

        const shade = ((r * 7 + c * 13) % 6) * 0.022;
        aCtx.fillStyle = `rgba(255,255,255,${0.025 + shade})`;
        aCtx.fillRect(x + 3, y + 3, w, h);

        // Deep weathered stone bevel & mortar
        aCtx.strokeStyle = 'rgba(0,0,0,0.58)';
        aCtx.lineWidth = 4.5;
        aCtx.strokeRect(x + 2, y + 2, w, h);

        bCtx.fillStyle = '#c4c4c4';
        bCtx.fillRect(x + 5, y + 5, w - 4, h - 4);
        bCtx.strokeStyle = '#222222';
        bCtx.lineWidth = 5;
        bCtx.strokeRect(x + 2, y + 2, w, h);

        // Polished worn centers vs matte crevices
        rCtx.fillStyle = pattern === 'cathedral' || pattern === 'arcane' ? '#8c8c8c' : '#b8b8b8';
        rCtx.fillRect(x + 5, y + 5, w - 4, h - 4);
        rCtx.strokeStyle = '#e5e5e5';
        rCtx.lineWidth = 5;
        rCtx.strokeRect(x + 2, y + 2, w, h);
      }
    }

    // Moss patches on ruin stones (cobble/crypt) or carved runic inlays (arcane/cathedral)
    if (pattern === 'cobble' || pattern === 'crypt') {
      for (let i = 0; i < 42; i++) {
        const mx = Math.random() * size;
        const my = Math.random() * size;
        const rad = 10 + Math.random() * 24;
        const grad = aCtx.createRadialGradient(mx, my, 2, mx, my, rad);
        grad.addColorStop(0, pattern === 'cobble' ? 'rgba(54, 83, 42, 0.42)' : 'rgba(42, 58, 44, 0.34)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        aCtx.fillStyle = grad;
        aCtx.beginPath();
        aCtx.arc(mx, my, rad, 0, Math.PI * 2);
        aCtx.fill();
      }
    } else {
      // Engraved ancient concentric rune circle + jagged runic fissures
      aCtx.save();
      aCtx.strokeStyle = accentColor;
      aCtx.globalAlpha = 0.28;
      aCtx.lineWidth = 2.5;
      aCtx.beginPath();
      aCtx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
      aCtx.stroke();
      aCtx.beginPath();
      aCtx.arc(size / 2, size / 2, size * 0.24, 0, Math.PI * 2);
      aCtx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        aCtx.beginPath();
        aCtx.moveTo(size / 2 + Math.cos(a) * size * 0.24, size / 2 + Math.sin(a) * size * 0.24);
        aCtx.lineTo(size / 2 + Math.cos(a) * size * 0.36, size / 2 + Math.sin(a) * size * 0.36);
        aCtx.stroke();
      }
      aCtx.restore();

      if (eCtx) {
        eCtx.save();
        eCtx.strokeStyle = pattern === 'cathedral' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(56, 189, 248, 0.35)';
        eCtx.lineWidth = 2.5;
        eCtx.beginPath();
        eCtx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
        eCtx.stroke();
        eCtx.restore();
      }

      bCtx.save();
      bCtx.strokeStyle = '#383838';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
      bCtx.stroke();
      bCtx.restore();
    }

    // Organic fractures across flagstones + glowing magma/arcane ember veins
    const crackCount = pattern === 'cathedral' ? 32 : 22;
    for (let i = 0; i < crackCount; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const ang = Math.random() * Math.PI * 2;
      const len = 32 + Math.random() * 68;
      drawJaggedCrack(aCtx, cx, cy, len, ang, 'rgba(0,0,0,0.52)', 2.0);
      drawJaggedCrack(bCtx, cx, cy, len, ang, '#1c1c1c', 2.6);
      if (pattern === 'cathedral') {
        drawJaggedCrack(aCtx, cx + 0.5, cy + 0.5, len * 0.85, ang, '#fb923c', 1.5);
        if (eCtx) {
          drawJaggedCrack(eCtx, cx, cy, len * 0.92, ang, 'rgba(220, 38, 38, 0.72)', 5.2);
          drawJaggedCrack(eCtx, cx, cy, len * 0.88, ang, '#fb923c', 2.4);
          drawJaggedCrack(eCtx, cx, cy, len * 0.72, ang, '#fef08a', 0.95);
        }
      } else if (pattern === 'arcane') {
        drawJaggedCrack(aCtx, cx + 1, cy + 1, len * 0.75, ang, accentColor, 1.2);
        if (eCtx) {
          drawJaggedCrack(eCtx, cx, cy, len * 0.8, ang, '#0284c7', 3.4);
          drawJaggedCrack(eCtx, cx, cy, len * 0.7, ang, '#bae6fd', 1.1);
        }
      }
    }
  } else if (pattern === 'grass') {
    // Rich forest meadow moss, dirt pockets, and organic grass tufts
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = 14 + Math.random() * 34;
      const grad = aCtx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, i % 3 === 0 ? 'rgba(68, 52, 36, 0.26)' : accentColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.globalAlpha = 0.28;
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();
    }
    for (let i = 0; i < 720; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const w = 2.5 + Math.random() * 7;
      const h = 1.5 + Math.random() * 4;
      const ang = Math.random() * Math.PI;
      aCtx.fillStyle = accentColor;
      aCtx.globalAlpha = 0.28;
      aCtx.beginPath();
      aCtx.ellipse(x, y, w, h, ang, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = '#c8c8c8';
      bCtx.globalAlpha = 0.34;
      bCtx.beginPath();
      bCtx.ellipse(x, y, w, h, ang, 0, Math.PI * 2);
      bCtx.fill();
    }
    aCtx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  } else if (pattern === 'swamp') {
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = 12 + Math.random() * 38;
      const grad = aCtx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.globalAlpha = 0.34;
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();

      rCtx.fillStyle = '#383838';
      rCtx.globalAlpha = 0.4;
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.72, 0, Math.PI * 2);
      rCtx.fill();
    }
    aCtx.globalAlpha = 1;
    rCtx.globalAlpha = 1;
  } else if (pattern === 'metal') {
    // Anisotropic brushed steel & battle-worn armor scratches
    for (let y = 0; y < size; y += 2) {
      const alpha = 0.035 + Math.random() * 0.06;
      aCtx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      aCtx.fillRect(0, y, size, 1.5);
      bCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
      bCtx.fillRect(0, y, size, 1.5);
      rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
      rCtx.fillRect(0, y, size, 1.5);
    }
    for (let i = 0; i < 28; i++) {
      drawJaggedCrack(aCtx, Math.random() * size, Math.random() * size, 24 + Math.random() * 36, Math.random() * Math.PI, 'rgba(255,255,255,0.16)', 1);
      drawJaggedCrack(bCtx, Math.random() * size, Math.random() * size, 24 + Math.random() * 36, Math.random() * Math.PI, '#444444', 1.4);
    }
  } else if (pattern === 'cloth') {
    // Draped medieval linen with vertical cloth fold shadows + woven crosshatch
    for (let x = 0; x < size; x += 64) {
      const foldGrad = bCtx.createLinearGradient(x, 0, x + 64, 0);
      foldGrad.addColorStop(0, '#444444');
      foldGrad.addColorStop(0.5, '#d4d4d4');
      foldGrad.addColorStop(1, '#444444');
      bCtx.fillStyle = foldGrad;
      bCtx.globalAlpha = 0.45;
      bCtx.fillRect(x, 0, 64, size);

      aCtx.fillStyle = 'rgba(0,0,0,0.16)';
      aCtx.fillRect(x, 0, 12, size);
    }
    bCtx.globalAlpha = 1;
    for (let i = 0; i < size; i += 5) {
      bCtx.fillStyle = 'rgba(255,255,255,0.14)';
      bCtx.fillRect(i, 0, 2, size);
      bCtx.fillRect(0, i, size, 2);
      aCtx.fillStyle = 'rgba(0,0,0,0.065)';
      aCtx.fillRect(i, 0, 1.5, size);
    }
  } else if (pattern === 'bark') {
    for (let x = 0; x < size; x += 10) {
      const w = 3 + Math.random() * 6;
      aCtx.fillStyle = 'rgba(0,0,0,0.34)';
      aCtx.fillRect(x, 0, w, size);
      bCtx.fillStyle = '#2c2c2c';
      bCtx.fillRect(x, 0, w, size);
      bCtx.fillStyle = '#d6d6d6';
      bCtx.fillRect(x + w, 0, 4, size);
    }
    for (let i = 0; i < 25; i++) {
      const mx = Math.random() * size;
      const my = Math.random() * size;
      const grad = aCtx.createRadialGradient(mx, my, 2, mx, my, 22);
      grad.addColorStop(0, 'rgba(54, 92, 46, 0.45)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(mx, my, 22, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (pattern === 'lavaArmor') {
    // Obsidian armor plates fractured with glowing molten lava fissures
    rCtx.fillStyle = '#363636';
    rCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const ang = Math.random() * Math.PI * 2;
      const len = 38 + Math.random() * 90;
      drawJaggedCrack(aCtx, cx, cy, len, ang, '#ef4444', 2.4);
      drawJaggedCrack(bCtx, cx, cy, len, ang, '#181818', 3.4);
      if (eCtx) {
        drawJaggedCrack(eCtx, cx, cy, len, ang, 'rgba(220, 38, 38, 0.85)', 6.5);
        drawJaggedCrack(eCtx, cx, cy, len * 0.94, ang, '#f97316', 3.0);
        drawJaggedCrack(eCtx, cx, cy, len * 0.8, ang, '#fef08a', 1.2);
      }
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    if (isColor) {
      t.colorSpace = THREE.SRGBColorSpace;
    }
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatCount, repeatCount);
    t.anisotropy = Math.max(1, maxAnisotropy);
    return t;
  };

  return {
    map: configureTex(albedoCanvas, true),
    bumpMap: configureTex(bumpCanvas, false),
    roughnessMap: configureTex(roughCanvas, false),
    emissiveMap: emissiveCanvas ? configureTex(emissiveCanvas, true) : undefined,
  };
}

export function createRunicTelegraphTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer crimson radial danger haze
  const haze = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  haze.addColorStop(0, 'rgba(220, 38, 38, 0.08)');
  haze.addColorStop(0.65, 'rgba(220, 38, 38, 0.22)');
  haze.addColorStop(0.92, 'rgba(239, 68, 68, 0.55)');
  haze.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  // Outer crisp glowing circles
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.41, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.28, 0, Math.PI * 2);
  ctx.stroke();

  // Geometric 8-point arcane runes & sigil spokes
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * size * 0.28;
    const y1 = cy + Math.sin(a) * size * 0.28;
    const x2 = cx + Math.cos(a) * size * 0.41;
    const y2 = cy + Math.sin(a) * size * 0.41;

    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Diamond glyph between rings
    const midA = a + Math.PI / 8;
    const gx = cx + Math.cos(midA) * size * 0.345;
    const gy = cy + Math.sin(midA) * size * 0.345;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(midA);
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
  }

  // Two interlocking rotated squares forming an ancient 8-star seal
  for (let s = 0; s < 2; s++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s * (Math.PI / 4));
    ctx.strokeStyle = 'rgba(252, 165, 165, 0.72)';
    ctx.lineWidth = 2.4;
    const half = size * 0.195;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrownEmblemTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical royal cross
  ctx.fillStyle = '#c8a96e';
  ctx.fillRect(size * 0.45, size * 0.12, size * 0.1, size * 0.76);
  ctx.fillRect(size * 0.2, size * 0.38, size * 0.6, size * 0.1);

  // Royal crown silhouette in gold
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(size * 0.24, size * 0.68);
  ctx.lineTo(size * 0.2, size * 0.34);
  ctx.lineTo(size * 0.36, size * 0.5);
  ctx.lineTo(size * 0.5, size * 0.24);
  ctx.lineTo(size * 0.64, size * 0.5);
  ctx.lineTo(size * 0.8, size * 0.34);
  ctx.lineTo(size * 0.76, size * 0.68);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedGlowParticleTex: THREE.CanvasTexture | null = null;

export function getSoftGlowParticleTexture(): THREE.CanvasTexture {
  if (cachedGlowParticleTex) return cachedGlowParticleTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,244,214,0.85)');
  grad.addColorStop(0.7, 'rgba(255,200,120,0.22)');
  grad.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowParticleTex = tex;
  return tex;
}
