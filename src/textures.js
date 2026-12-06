import * as THREE from 'three';

// Deterministic PRNG for consistent procedural textures across reloads
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

// Tileable 2D value noise (periodic along X and optional Y)
function valueNoise2D(x, y, px, py, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const ix0 = ((x0 % px) + px) % px;
  const ix1 = (ix0 + 1) % px;
  const iy0 = py > 0 ? ((y0 % py) + py) % py : y0;
  const iy1 = py > 0 ? (iy0 + 1) % py : y0 + 1;

  const v00 = hash2(ix0, iy0, seed);
  const v10 = hash2(ix1, iy0, seed);
  const v01 = hash2(ix0, iy1, seed);
  const v11 = hash2(ix1, iy1, seed);

  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

function fbm2D(u, v, freqX, freqY, octaves = 4, seed = 1, tileY = false) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = freqX;
  let fy = freqY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(u * fx, v * fy, fx, tileY ? fy : 0, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

// Tileable Voronoi edge distance (returns [F1, F2 - F1])
function worley2D(u, v, cellsX, cellsY, seed = 10, jitter = 0.85, tileY = false) {
  const gx = u * cellsX;
  const gy = v * cellsY;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);

  let d1 = 999;
  let d2 = 999;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const wx = ((cx % cellsX) + cellsX) % cellsX;
      const wy = tileY ? ((cy % cellsY) + cellsY) % cellsY : cy;

      const rx = 0.5 + (hash2(wx, wy, seed) - 0.5) * jitter;
      const ry = 0.5 + (hash2(wx, wy, seed + 521) - 0.5) * jitter;

      const px = cx + rx - gx;
      const py = cy + ry - gy;
      const dist = Math.sqrt(px * px + py * py);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return [d1, d2 - d1];
}

function makeCanvasTexture(canvas, isColor = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPixelCanvas(w, h, fillFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  fillFn(img.data, w, h);
  ctx.putImageData(img, 0, 0);
  return c;
}

export function canvasTexture(w, h, draw, repeatX = 1, repeatY = repeatX, isColor = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return makeCanvasTexture(c, isColor, repeatX, repeatY);
}

// ---------- Melon Rind PBR Textures ----------
const melonTexCache = {};

export function getMelonTextures(v) {
  if (melonTexCache[v.id]) return melonTexCache[v.id];

  const w = 512;
  const h = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;

  const aCtx = albedoCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  const aImg = aCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;

  const skinRgb = hexToRgb(v.skin);
  const darkRgb = hexToRgb(v.skinDark);

  for (let y = 0; y < h; y++) {
    const vCoord = y / (h - 1); // 0 = top pole (stem), 1 = bottom pole (blossom)
    const poleFade = Math.sin(vCoord * Math.PI); // 0 at poles, 1 at equator

    for (let x = 0; x < w; x++) {
      const uCoord = x / w;
      const idx = (y * w + x) * 4;

      // Subtle 10 meridian ribs
      const ribPhase = Math.abs(Math.sin(uCoord * Math.PI * 10));
      const suture = Math.pow(1 - ribPhase, 4) * poleFade;

      // Multi-scale organic noise
      const nMacro = fbm2D(uCoord, vCoord, 6, 4, 4, 17);
      const nMicro = fbm2D(uCoord, vCoord, 28, 16, 3, 73);

      let r = lerp(skinRgb[0], darkRgb[0], 0.25 + 0.45 * (1 - poleFade) + 0.25 * nMacro);
      let g = lerp(skinRgb[1], darkRgb[1], 0.25 + 0.45 * (1 - poleFade) + 0.25 * nMacro);
      let b = lerp(skinRgb[2], darkRgb[2], 0.25 + 0.45 * (1 - poleFade) + 0.25 * nMacro);

      let height = 0.5 - suture * 0.14 + (nMicro - 0.5) * 0.08;
      let rough = 0.42 + (nMicro - 0.5) * 0.08;

      if (v.id === 'the-blues' || v.pattern === 'net') {
        // Suture darkening
        r = lerp(r, darkRgb[0] * 0.82, suture * 0.55);
        g = lerp(g, darkRgb[1] * 0.85, suture * 0.55);
        b = lerp(b, darkRgb[2] * 0.85, suture * 0.55);

        // Dusty blue-green bloom
        const bloom = clamp((nMacro - 0.35) * 1.4) * 0.22;
        r = lerp(r, 215, bloom);
        g = lerp(g, 228, bloom);
        b = lerp(b, 218, bloom);

        // Primary & secondary reticulated corky netting
        const warpU = uCoord + (nMacro - 0.5) * 0.03;
        const warpV = vCoord + (nMicro - 0.5) * 0.03;
        const [, edge1] = worley2D(warpU, warpV, 22, 11, 101, 0.92);
        const [, edge2] = worley2D(warpU, warpV, 42, 21, 203, 0.88);

        const net1 = clamp(1 - edge1 / 0.12);
        const net2 = clamp(1 - edge2 / 0.09) * 0.65;
        const netStrength = clamp(Math.max(net1, net2) * (0.45 + 0.65 * poleFade));

        // Corky beige-tan net color
        const corkR = 198 + (nMicro - 0.5) * 28;
        const corkG = 183 + (nMicro - 0.5) * 24;
        const corkB = 152 + (nMicro - 0.5) * 20;

        r = lerp(r, corkR, netStrength * 0.88);
        g = lerp(g, corkG, netStrength * 0.88);
        b = lerp(b, corkB, netStrength * 0.88);

        height += netStrength * 0.42;
        rough = lerp(0.38, 0.88, netStrength);
      } else if (v.id === 'dalmatian' || v.pattern === 'spots') {
        // Organic mottled green blotches on creamy skin
        const spotNoise = fbm2D(uCoord, vCoord, 12, 7, 4, 311);
        const spotDetail = fbm2D(uCoord, vCoord, 32, 18, 3, 509);
        const combined = spotNoise * 0.72 + spotDetail * 0.28;

        const blotch = clamp((combined - 0.55) * 7.5);
        const core = clamp((combined - 0.61) * 10);

        // Dark forest/olive green blotches
        r = lerp(r, 64, blotch * 0.82);
        g = lerp(g, 108, blotch * 0.82);
        b = lerp(b, 56, blotch * 0.82);

        r = lerp(r, 34, core * 0.55);
        g = lerp(g, 68, core * 0.55);
        b = lerp(b, 34, core * 0.55);

        // Tiny satellite freckles
        const freckle = spotDetail > 0.76 ? clamp((spotDetail - 0.76) * 14) : 0;
        r = lerp(r, 78, freckle * 0.6);
        g = lerp(g, 105, freckle * 0.6);
        b = lerp(b, 55, freckle * 0.6);

        height += (nMicro - 0.5) * 0.08 - blotch * 0.04;
        rough = lerp(0.32, 0.48, blotch * 0.5 + nMicro * 0.5);
      } else if (v.id === 'inthanon') {
        // Golden amber rind with fine sparse corky netting & subtle ribs
        r = lerp(r, 205, suture * 0.35);
        g = lerp(g, 128, suture * 0.35);
        b = lerp(b, 28, suture * 0.35);

        const warpU = uCoord + (nMacro - 0.5) * 0.025;
        const warpV = vCoord + (nMicro - 0.5) * 0.025;
        const [, edge1] = worley2D(warpU, warpV, 24, 12, 419, 0.9);
        // Sparse patches of fine netting
        const netMask = clamp((nMacro - 0.38) * 3.0) * (0.35 + 0.65 * poleFade);
        const net = clamp(1 - edge1 / 0.085) * netMask;

        r = lerp(r, 226, net * 0.78);
        g = lerp(g, 198, net * 0.78);
        b = lerp(b, 148, net * 0.78);

        height += net * 0.28 + (nMicro - 0.5) * 0.06;
        rough = lerp(0.31, 0.82, net);
      } else {
        // Honey Globe: smooth waxy ivory-jade with tiny sugar freckles
        const freckle = nMicro > 0.79 ? clamp((nMicro - 0.79) * 16) : 0;
        r = lerp(r, 178, freckle * 0.45);
        g = lerp(g, 160, freckle * 0.45);
        b = lerp(b, 105, freckle * 0.45);

        // Faint netting around stem scar only
        if (vCoord < 0.16) {
          const [, stemEdge] = worley2D(uCoord, vCoord, 20, 10, 613, 0.9);
          const stemNet = clamp(1 - stemEdge / 0.11) * (1 - vCoord / 0.16);
          r = lerp(r, 196, stemNet * 0.7);
          g = lerp(g, 180, stemNet * 0.7);
          b = lerp(b, 134, stemNet * 0.7);
          height += stemNet * 0.22;
          rough = lerp(0.28, 0.78, stemNet);
        } else {
          rough = 0.28 + nMicro * 0.1;
        }
      }

      // Stem scar & blossom scar darkening
      if (vCoord < 0.05) {
        const s = 1 - vCoord / 0.05;
        r = lerp(r, 102, s * 0.75);
        g = lerp(g, 90, s * 0.75);
        b = lerp(b, 60, s * 0.75);
        rough = lerp(rough, 0.9, s);
      } else if (vCoord > 0.94) {
        const s = (vCoord - 0.94) / 0.06;
        r = lerp(r, 118, s * 0.7);
        g = lerp(g, 104, s * 0.7);
        b = lerp(b, 72, s * 0.7);
        height -= s * 0.18;
        rough = lerp(rough, 0.88, s);
      }

      aData[idx] = clamp(r / 255) * 255;
      aData[idx + 1] = clamp(g / 255) * 255;
      aData[idx + 2] = clamp(b / 255) * 255;
      aData[idx + 3] = 255;

      const bVal = clamp(height) * 255;
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bVal;
      bData[idx + 3] = 255;

      const rVal = clamp(rough) * 255;
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  melonTexCache[v.id] = {
    map: makeCanvasTexture(albedoCanvas, true),
    bumpMap: makeCanvasTexture(bumpCanvas, false),
    roughnessMap: makeCanvasTexture(roughCanvas, false),
  };
  return melonTexCache[v.id];
}

// ---------- Melon Cut Cross-Section PBR Textures ----------
const fleshTexCache = {};

export function getFleshTextures(v) {
  if (fleshTexCache[v.id]) return fleshTexCache[v.id];

  const size = 512;
  const fleshRgb = hexToRgb(v.flesh);
  const skinDarkRgb = hexToRgb(v.skinDark);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = aCanvas.height = size;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = bCanvas.height = size;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = rCanvas.height = size;

  const aCtx = aCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;

  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const rNorm = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const uTheta = (angle + Math.PI) / (Math.PI * 2);

      const idx = (y * size + x) * 4;

      if (rNorm > 1.02) {
        aData[idx] = fleshRgb[0];
        aData[idx + 1] = fleshRgb[1];
        aData[idx + 2] = fleshRgb[2];
        aData[idx + 3] = 255;
        bData[idx] = bData[idx + 1] = bData[idx + 2] = 128;
        bData[idx + 3] = 255;
        rData[idx] = rData[idx + 1] = rData[idx + 2] = 100;
        rData[idx + 3] = 255;
        continue;
      }

      // 3-lobed carpel shape for seed cavity
      const carpelWave = 0.04 * Math.cos(angle * 3 + 0.5);
      const cavityBoundary = 0.36 + carpelWave;

      const radialNoise = fbm2D(uTheta, rNorm, 18, 6, 3, 91);
      const fiber = fbm2D(uTheta, rNorm, 48, 8, 3, 149);

      let cr, cg, cb;
      let bump = 0.5;
      let rough = 0.22;

      if (rNorm < cavityBoundary) {
        // Juicy placental cavity & gel webbing
        const t = rNorm / cavityBoundary;
        const strand = clamp((fiber - 0.42) * 3.2);
        cr = lerp(fleshRgb[0] * 0.78, fleshRgb[0] * 0.94, t);
        cg = lerp(fleshRgb[1] * 0.74, fleshRgb[1] * 0.92, t);
        cb = lerp(fleshRgb[2] * 0.65, fleshRgb[2] * 0.85, t);
        // Lighter placenta membrane strands
        cr = lerp(cr, Math.min(255, fleshRgb[0] + 28), strand * 0.45);
        cg = lerp(cg, Math.min(255, fleshRgb[1] + 24), strand * 0.45);
        cb = lerp(cb, Math.min(255, fleshRgb[2] + 18), strand * 0.45);
        bump = 0.25 + strand * 0.25;
        rough = 0.12 + strand * 0.1;
      } else if (rNorm < 0.86) {
        // Main succulent flesh (richer near center, slightly firmer/paler toward rind)
        const t = (rNorm - cavityBoundary) / (0.86 - cavityBoundary);
        const juiciness = 1 - t * 0.22;
        const paleEdge = smoothstep(clamp((t - 0.65) / 0.35));

        cr = lerp(fleshRgb[0] * (0.95 + 0.1 * radialNoise), 226, paleEdge * 0.48) * juiciness;
        cg = lerp(fleshRgb[1] * (0.95 + 0.1 * radialNoise), 235, paleEdge * 0.48) * juiciness;
        cb = lerp(fleshRgb[2] * (0.95 + 0.1 * radialNoise), 192, paleEdge * 0.48) * juiciness;

        // Subtle radial fibrous streaks
        cr += (fiber - 0.5) * 16;
        cg += (fiber - 0.5) * 14;
        cb += (fiber - 0.5) * 10;

        bump = 0.54 + (fiber - 0.5) * 0.14;
        rough = lerp(0.16, 0.32, paleEdge) + (fiber - 0.5) * 0.05;
      } else if (rNorm < 0.95) {
        // Firm greenish-white sub-rind mesocarp
        const t = (rNorm - 0.86) / 0.09;
        cr = lerp(218, skinDarkRgb[0] * 0.9, t * 0.45);
        cg = lerp(228, skinDarkRgb[1] * 0.95, t * 0.45);
        cb = lerp(188, skinDarkRgb[2] * 0.85, t * 0.45);
        bump = 0.6;
        rough = lerp(0.35, 0.58, t);
      } else {
        // Outer rind cross-section
        const t = clamp((rNorm - 0.95) / 0.05);
        cr = lerp(skinDarkRgb[0], 175, t * 0.4);
        cg = lerp(skinDarkRgb[1], 165, t * 0.4);
        cb = lerp(skinDarkRgb[2], 130, t * 0.4);
        bump = 0.65;
        rough = 0.72;
      }

      aData[idx] = clamp(cr / 255) * 255;
      aData[idx + 1] = clamp(cg / 255) * 255;
      aData[idx + 2] = clamp(cb / 255) * 255;
      aData[idx + 3] = 255;

      const bv = clamp(bump) * 255;
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bv;
      bData[idx + 3] = 255;

      const rv = clamp(rough) * 255;
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rv;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  fleshTexCache[v.id] = {
    map: makeCanvasTexture(aCanvas, true),
    bumpMap: makeCanvasTexture(bCanvas, false),
    roughnessMap: makeCanvasTexture(rCanvas, false),
  };
  return fleshTexCache[v.id];
}

// ---------- Leaf Texture (Palmate Melon Leaf Veins) ----------
let leafTexCache = null;

export function getLeafTextures() {
  if (leafTexCache) return leafTexCache;

  const size = 256;
  const map = canvasTexture(size, size, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.25, h * 0.5, 8, w * 0.5, h * 0.5, w * 0.75);
    grad.addColorStop(0, '#5a943c');
    grad.addColorStop(0.5, '#3e7a2b');
    grad.addColorStop(1, '#2d5c1e');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Subtle organic leaf mottling
    const rand = mulberry32(42);
    for (let i = 0; i < 450; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(110,165,70,0.08)' : 'rgba(25,55,18,0.08)';
      g.beginPath();
      g.arc(rand() * w, rand() * h, 2 + rand() * 8, 0, Math.PI * 2);
      g.fill();
    }

    // Main palmate veins radiating from base (0.12, 0.5)
    const ox = w * 0.1;
    const oy = h * 0.5;
    const angles = [-1.05, -0.52, 0, 0.52, 1.05];
    g.lineCap = 'round';

    for (const a of angles) {
      const len = a === 0 ? w * 0.85 : w * 0.68;
      const ex = ox + Math.cos(a) * len;
      const ey = oy + Math.sin(a) * len;
      g.strokeStyle = 'rgba(155, 200, 105, 0.65)';
      g.lineWidth = a === 0 ? 3.5 : 2.5;
      g.beginPath();
      g.moveTo(ox, oy);
      g.quadraticCurveTo(ox + Math.cos(a) * len * 0.5, oy + Math.sin(a) * len * 0.45, ex, ey);
      g.stroke();

      // Secondary lateral veins
      for (let t = 0.25; t <= 0.82; t += 0.18) {
        const sx = lerp(ox, ex, t);
        const sy = lerp(oy, ey, t);
        for (const side of [-1, 1]) {
          const sa = a + side * 0.65;
          const sl = len * 0.24 * (1 - t * 0.45);
          g.strokeStyle = 'rgba(145, 190, 95, 0.35)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + Math.cos(sa) * sl, sy + Math.sin(sa) * sl);
          g.stroke();
        }
      }
    }
  });

  const bumpMap = canvasTexture(size, size, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    const ox = w * 0.1;
    const oy = h * 0.5;
    const angles = [-1.05, -0.52, 0, 0.52, 1.05];
    g.lineCap = 'round';
    for (const a of angles) {
      const len = a === 0 ? w * 0.85 : w * 0.68;
      g.strokeStyle = '#c8c8c8';
      g.lineWidth = a === 0 ? 4 : 3;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
      g.stroke();
    }
  }, 1, 1, false);

  leafTexCache = { map, bumpMap };
  return leafTexCache;
}

// ---------- Environment & Prop Textures ----------
export function getSoilTextures() {
  const size = 512;
  const aCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const n1 = fbm2D(u, v, 8, 8, 4, 11, true);
        const n2 = fbm2D(u, v, 32, 32, 3, 29, true);
        const pebble = n2 > 0.74 ? (n2 - 0.74) * 3.5 : 0;
        const idx = (y * w + x) * 4;
        data[idx] = clamp((66 + n1 * 48 + pebble * 55) / 255) * 255;
        data[idx + 1] = clamp((48 + n1 * 34 + pebble * 46) / 255) * 255;
        data[idx + 2] = clamp((32 + n1 * 22 + pebble * 38) / 255) * 255;
        data[idx + 3] = 255;
      }
    }
  });
  const bCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const n = fbm2D(u, v, 20, 20, 4, 41, true);
        const idx = (y * w + x) * 4;
        const val = clamp(n) * 255;
        data[idx] = data[idx + 1] = data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
  });
  return {
    map: makeCanvasTexture(aCanvas, true, 12, 18),
    bumpMap: makeCanvasTexture(bCanvas, false, 12, 18),
  };
}

export function getGrassTextures() {
  const size = 512;
  const aCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const n1 = fbm2D(u, v, 6, 6, 4, 71, true);
        const n2 = fbm2D(u, v, 36, 36, 3, 83, true);
        const idx = (y * w + x) * 4;
        data[idx] = clamp((58 + n1 * 38 + n2 * 22) / 255) * 255;
        data[idx + 1] = clamp((98 + n1 * 52 + n2 * 30) / 255) * 255;
        data[idx + 2] = clamp((42 + n1 * 22 + n2 * 14) / 255) * 255;
        data[idx + 3] = 255;
      }
    }
  });
  return {
    map: makeCanvasTexture(aCanvas, true, 24, 24),
  };
}

export function getPathTextures() {
  const size = 512;
  const map = canvasTexture(size, size, (g, w, h) => {
    g.fillStyle = '#b9b2a4';
    g.fillRect(0, 0, w, h);

    const rand = mulberry32(107);
    const cols = 4;
    const rows = 8;
    const pw = w / cols;
    const ph = h / rows;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (pw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const px = c * pw + offset;
        const py = r * ph;
        const shade = 178 + Math.floor((rand() - 0.5) * 28);
        g.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 13})`;
        g.fillRect(px + 2, py + 2, pw - 4, ph - 4);

        // Aggregate speckles
        for (let s = 0; s < 45; s++) {
          const v = rand() > 0.5 ? 255 : 70;
          g.fillStyle = `rgba(${v},${v},${v},0.12)`;
          g.fillRect(px + 3 + rand() * (pw - 6), py + 3 + rand() * (ph - 6), 2, 2);
        }
      }
    }
  }, 1, 14);

  const bumpMap = canvasTexture(size, size, (g, w, h) => {
    g.fillStyle = '#404040'; // mortar joint
    g.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 8;
    const pw = w / cols;
    const ph = h / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (pw * 0.5);
      for (let c = -1; c <= cols; c++) {
        g.fillStyle = '#d0d0d0';
        g.fillRect(c * pw + offset + 3, r * ph + 3, pw - 6, ph - 6);
      }
    }
  }, 1, 14, false);

  return { map, bumpMap };
}

export function getMulchTextures() {
  const size = 256;
  const bCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        // Creases stretched lengthwise along bed
        const crease = fbm2D(u, v, 10, 3, 4, 211, true);
        const fine = fbm2D(u, v, 24, 16, 2, 223, true);
        const idx = (y * w + x) * 4;
        const val = clamp(0.35 + crease * 0.5 + fine * 0.15) * 255;
        data[idx] = data[idx + 1] = data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
  });
  return {
    bumpMap: makeCanvasTexture(bCanvas, false, 1, 12),
  };
}

export function getWoodTextures() {
  const size = 512;
  const aCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const grain = fbm2D(u, v, 3, 28, 4, 307, true);
        const ring = Math.sin((v * 22 + grain * 5.5) * Math.PI) * 0.5 + 0.5;
        const fine = fbm2D(u, v, 8, 64, 2, 331, true);
        const tone = ring * 0.55 + grain * 0.3 + fine * 0.15;

        const idx = (y * w + x) * 4;
        data[idx] = clamp(lerp(116, 178, tone) / 255) * 255;
        data[idx + 1] = clamp(lerp(72, 122, tone) / 255) * 255;
        data[idx + 2] = clamp(lerp(40, 74, tone) / 255) * 255;
        data[idx + 3] = 255;
      }
    }
  });
  const bCanvas = createPixelCanvas(size, size, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const grain = fbm2D(u, v, 3, 28, 4, 307, true);
        const ring = Math.sin((v * 22 + grain * 5.5) * Math.PI) * 0.5 + 0.5;
        const idx = (y * w + x) * 4;
        const val = clamp(0.35 + ring * 0.5) * 255;
        data[idx] = data[idx + 1] = data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
  });
  return {
    map: makeCanvasTexture(aCanvas, true),
    bumpMap: makeCanvasTexture(bCanvas, false),
  };
}

export function getSignTexture() {
  return canvasTexture(1024, 512, (g, w, h) => {
    // Cream-white brushed panel with dark forest border
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fcfdf9');
    bg.addColorStop(1, '#edf2e6');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    g.strokeStyle = '#1f5a28';
    g.lineWidth = 18;
    g.strokeRect(20, 20, w - 40, h - 40);

    g.strokeStyle = '#8db57a';
    g.lineWidth = 4;
    g.strokeRect(38, 38, w - 76, h - 76);

    // Stylized melon emblem on left
    const mx = 190;
    const my = h / 2;
    g.fillStyle = '#528c45';
    g.beginPath();
    g.ellipse(mx, my + 8, 62, 68, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d9e3b8';
    g.lineWidth = 3;
    for (let dx = -34; dx <= 34; dx += 22) {
      g.beginPath();
      g.ellipse(mx, my + 8, Math.abs(dx) + 8, 66, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // Stem
    g.strokeStyle = '#4e3b24';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(mx, my - 60);
    g.quadraticCurveTo(mx + 8, my - 88, mx + 26, my - 86);
    g.stroke();

    // Brand text
    g.fillStyle = '#184b20';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 108px Georgia, serif';
    g.fillText('Flow Farm', 295, h / 2 - 28);

    g.fillStyle = '#4c6b4e';
    g.font = '600 34px system-ui, sans-serif';
    g.fillText('GREENHOUSE MELON VARIETIES', 300, h / 2 + 64);
  });
}

// ---------- Greenhouse Plastic Film Seam Texture ----------
export function getPlasticRoofTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#eef5f8';
    g.fillRect(0, 0, w, h);

    // Subtle UV-polyethylene grid & condensation streaks
    g.strokeStyle = 'rgba(210, 228, 236, 0.45)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 128) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = 0; y <= h; y += 128) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    const rand = mulberry32(99);
    for (let i = 0; i < 600; i++) {
      g.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.05})`;
      g.beginPath();
      g.arc(rand() * w, rand() * h, 1 + rand() * 4, 0, Math.PI * 2);
      g.fill();
    }
  }, 6, 12);
}
