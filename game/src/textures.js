// Procedural offline Three.js Tri-Map PBR textures baked onto Canvas2D & TypedArrays at startup
// (100% deterministic via mulberry32 PRNG, zero external assets, fast < 120ms generation).

import * as THREE from '../vendor/three.module.min.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(canvas, repeat = true, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Convert a seamless Float32Array heightfield (size x size) to a tangent-space RGB Normal Map canvas via 3x3 Sobel
function bakeSobelNormalCanvas(height, size, strength = 2.6) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = ((y - 1) & mask) * size;
    const y0 = y * size;
    const yp = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      const tl = height[ym + xm];
      const tc = height[ym + x];
      const tr = height[ym + xp];
      const ml = height[y0 + xm];
      const mr = height[y0 + xp];
      const bl = height[yp + xm];
      const bc = height[yp + x];
      const br = height[yp + xp];

      const dx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
      const dy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);

      const nx = -dx * strength;
      const ny = -dy * strength;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y0 + x) * 4;
      data[idx] = Math.max(0, Math.min(255, (nx * invLen * 0.5 + 0.5) * 255)) | 0;
      data[idx + 1] = Math.max(0, Math.min(255, (ny * invLen * 0.5 + 0.5) * 255)) | 0;
      data[idx + 2] = Math.max(0, Math.min(255, (nz * invLen * 0.5 + 0.5) * 255)) | 0;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Helper: draw a crisp recessed line into a wrapping Float32Array heightfield & roughness map
function stampGrooveLine(height, rough, size, x0, y0, x1, y1, depth = -0.62, ramWidth = 0) {
  const mask = size - 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 1.35));
  const nx = -dy / Math.max(1, Math.hypot(dx, dy));
  const ny = dx / Math.max(1, Math.hypot(dx, dy));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;

    // Optional wider matte RAM stealth tape flanking the seam
    if (ramWidth > 0) {
      for (let w = -ramWidth; w <= ramWidth; w++) {
        const px = Math.round(cx + nx * w) & mask;
        const py = Math.round(cy + ny * w) & mask;
        const idx = py * size + px;
        if (rough[idx] < 0.58) rough[idx] = 0.58;
        height[idx] = Math.max(height[idx], 0.04);
      }
    }

    // Center recessed panel groove (2px wide with soft shoulder)
    const ix = Math.round(cx) & mask;
    const iy = Math.round(cy) & mask;
    const idxC = iy * size + ix;
    height[idxC] = Math.min(height[idxC], depth);
    rough[idxC] = Math.max(rough[idxC], 0.72);

    const ix2 = Math.round(cx + nx) & mask;
    const iy2 = Math.round(cy + ny) & mask;
    const idxS = iy2 * size + ix2;
    height[idxS] = Math.min(height[idxS], depth * 0.55);
  }
}

// Helper: stamp a subtle flush rivet dimple with tiny polished rim into height & roughness maps
function stampRivet(height, rough, size, cx, cy) {
  const mask = size - 1;
  const ix = Math.round(cx) & mask;
  const iy = Math.round(cy) & mask;
  const idx = iy * size + ix;
  height[idx] -= 0.34;
  rough[idx] = 0.55;

  // Polished 1px fastener halo
  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let k = 0; k < 4; k++) {
    const ox = (ix + offsets[k][0]) & mask;
    const oy = (iy + offsets[k][1]) & mask;
    const oIdx = oy * size + ox;
    height[oIdx] += 0.05;
    rough[oIdx] = Math.min(rough[oIdx], 0.20);
  }
}

// 1. Stealth Fighter Tri-Map Generator (1024x1024 Albedo + Sobel NormalMap + RoughnessMap)
function buildAircraftTriMaps(size = 1024) {
  const rand = mulberry32(42197);
  const total = size * size;
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  rough.fill(0.30); // Satin titanium/composite interior baseline

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  // Neutral metallic titanium base so per-aircraft material color tints cleanly (NO harsh checkerboard!)
  ctx.fillStyle = '#cfd5dc';
  ctx.fillRect(0, 0, size, size);

  // Realistic non-uniform aerospace structural bays (irregular X ribs & Y stations)
  const xSplits = [0, 148, 324, 512, 696, 868, 1024];
  const ySplits = [0, 172, 368, 540, 748, 904, 1024];

  // Subtle panel-to-panel tonal & roughness variation (tight +-9 range, authentic stealth sheen!)
  for (let row = 0; row < ySplits.length - 1; row++) {
    const y0 = ySplits[row];
    const y1 = ySplits[row + 1];
    for (let col = 0; col < xSplits.length - 1; col++) {
      const x0 = xSplits[col];
      const x1 = xSplits[col + 1];
      const delta = (rand() - 0.5) * 16;
      const baseR = Math.round(206 + delta);
      const baseG = Math.round(211 + delta);
      const baseB = Math.round(218 + delta * 1.05);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

      const panelRough = 0.27 + rand() * 0.08;
      const panelH = (rand() - 0.5) * 0.05;
      for (let py = y0; py < y1; py++) {
        const rowOff = py * size;
        for (let px = x0; px < x1; px++) {
          rough[rowOff + px] = panelRough;
          height[rowOff + px] = panelH;
        }
      }
    }
  }

  // Subtle longitudinal airflow weathering streaks & directional brushed-metal micro-grain
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 36 + rand() * 145;
    const w = 1 + rand() * 2.2;
    const bright = rand() > 0.52;
    ctx.fillStyle = bright ? 'rgba(248,252,255,0.036)' : 'rgba(28,34,44,0.044)';
    ctx.fillRect(x, y, w, len);
  }
  // Faint oil/soot exhaust slipstream wisps trailing behind select panel joints
  for (let i = 0; i < 65; i++) {
    const sx = xSplits[Math.floor(rand() * (xSplits.length - 1))] + 10 + rand() * 120;
    const sy = ySplits[Math.floor(rand() * (ySplits.length - 1))];
    const len = 45 + rand() * 110;
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + len);
    grad.addColorStop(0, 'rgba(24,28,36,0.11)');
    grad.addColorStop(1, 'rgba(24,28,36,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - 4, sy, 8 + rand() * 10, len);
  }

  // Sawtooth stealth RAM seam tape & crisp panel grooves along primary structural ribs
  const drawRamSeam = (pts, withTape = true) => {
    if (withTape) {
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 238, 0.34)'; // Slightly paler matte RAM tape border (F-22/KF-21 look!)
      ctx.lineWidth = 11;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = 'rgba(34, 42, 52, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 252, 255, 0.20)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + 1.4, pts[0][1] + 1.4);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 1.4, pts[i][1] + 1.4);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < pts.length - 1; i++) {
      stampGrooveLine(height, rough, size, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], -0.64, withTape ? 5 : 0);
    }
  };

  // Horizontal seams with subtle stealth sawtooth jogs
  for (let r = 0; r < ySplits.length - 1; r++) {
    const y = ySplits[r];
    const pts = [];
    const sawStep = 64;
    const useSaw = r % 2 === 1;
    for (let x = 0; x <= size; x += sawStep) {
      const zig = useSaw && ((x / sawStep) % 2 === 1) ? 14 : 0;
      pts.push([x, y + zig]);
    }
    drawRamSeam(pts, useSaw);
  }

  // Vertical longitudinal structural seams
  for (let c = 0; c < xSplits.length - 1; c++) {
    const x = xSplits[c];
    const useTape = c % 2 === 0;
    drawRamSeam([[x, 0], [x, size]], useTape);
  }

  // Diamond / trapezoidal stealth avionics access hatches + flush rivet rows
  for (let row = 0; row < ySplits.length - 1; row++) {
    const y0 = ySplits[row];
    const y1 = ySplits[row + 1];
    for (let col = 0; col < xSplits.length - 1; col++) {
      const x0 = xSplits[col];
      const x1 = xSplits[col + 1];
      const pw = x1 - x0;
      const ph = y1 - y0;

      // Flush rivet rows parallel to structural ribs
      ctx.fillStyle = 'rgba(42, 50, 62, 0.34)';
      for (let rx = x0 + 16; rx < x1 - 12; rx += 16) {
        ctx.fillRect(rx, y0 + 8, 1.8, 1.8);
        ctx.fillRect(rx, y1 - 10, 1.8, 1.8);
        stampRivet(height, rough, size, rx, y0 + 8);
        stampRivet(height, rough, size, rx, y1 - 10);
      }
      for (let ry = y0 + 18; ry < y1 - 14; ry += 18) {
        ctx.fillRect(x0 + 8, ry, 1.8, 1.8);
        stampRivet(height, rough, size, x0 + 8, ry);
      }

      // Stealth chamfered diamond/polygon access hatches inside alternate bays
      if ((row + col) % 2 === 0 && pw > 120 && ph > 120) {
        const mx = x0 + pw * 0.5;
        const my = y0 + ph * 0.5;
        const hw = pw * 0.27;
        const hh = ph * 0.26;
        const cut = 18;
        const hatchPts = [
          [mx - hw + cut, my - hh],
          [mx + hw - cut, my - hh],
          [mx + hw, my - hh + cut],
          [mx + hw, my + hh - cut],
          [mx + hw - cut, my + hh],
          [mx - hw + cut, my + hh],
          [mx - hw, my + hh - cut],
          [mx - hw, my - hh + cut],
          [mx - hw + cut, my - hh],
        ];
        // Slight recessed RAM hatch fill
        ctx.save();
        ctx.fillStyle = 'rgba(186, 194, 204, 0.24)';
        ctx.beginPath();
        ctx.moveTo(hatchPts[0][0], hatchPts[0][1]);
        for (let k = 1; k < hatchPts.length; k++) ctx.lineTo(hatchPts[k][0], hatchPts[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        drawRamSeam(hatchPts, (row * 3 + col) % 3 === 0);
      }
    }
  }

  // Low-visibility tactical military markings (low-vis star-bar insignia + micro warning triangles)
  ctx.save();
  ctx.translate(418, 454);
  ctx.fillStyle = 'rgba(72, 82, 96, 0.30)';
  ctx.strokeStyle = 'rgba(72, 82, 96, 0.36)';
  ctx.lineWidth = 2.2;
  // Low-vis roundel bars
  ctx.fillRect(-54, -9, 32, 18);
  ctx.fillRect(22, -9, 32, 18);
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();
  // 5-point low-vis star
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 17 : 7;
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle low-vis ejection/rescue stencil arrows & "NO STEP" micro outlines
  ctx.save();
  ctx.strokeStyle = 'rgba(64, 74, 86, 0.34)';
  ctx.fillStyle = 'rgba(64, 74, 86, 0.32)';
  ctx.lineWidth = 1.5;
  for (const [tx, ty] of [[215, 250], [760, 620], [100, 820]]) {
    ctx.strokeRect(tx, ty, 38, 12);
    ctx.beginPath();
    ctx.moveTo(tx + 46, ty + 6);
    ctx.lineTo(tx + 56, ty + 1);
    ctx.lineTo(tx + 56, ty + 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Subtle high-frequency metallic brushed micro-grain in heightfield (zero noise buzz, crisp specular!)
  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      height[rowOff + x] += (rand() - 0.5) * 0.022;
    }
  }

  // Bake Roughness Map canvas (Linear)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;
  for (let i = 0; i < total; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    const p = i * 4;
    rData[p] = v;
    rData[p + 1] = v;
    rData[p + 2] = v;
    rData[p + 3] = 255;
  }
  rCtx.putImageData(rImg, 0, 0);

  // Bake Tangent-Space Sobel Normal Map canvas (Linear)
  const normalCanvas = bakeSobelNormalCanvas(height, size, 2.35);

  return {
    albedo: makeCanvasTex(albedoCanvas, true, true),
    normal: makeCanvasTex(normalCanvas, true, false),
    roughness: makeCanvasTex(roughCanvas, true, false),
  };
}

// Helper: build fast 256x256 tileable weathered non-skid asphalt grit pattern for supercarrier deck
function buildAsphaltPatternCanvas(seed, hostile) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  const img = ctx.createImageData(S, S);
  const d = img.data;

  const baseR = hostile ? 33 : 36;
  const baseG = hostile ? 35 : 41;
  const baseB = hostile ? 42 : 48;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const grain = (rand() - 0.5) * 24;
      const wave = Math.sin(x * 0.098 + y * 0.049) * 4 + Math.cos(y * 0.147) * 3;
      const p = (y * S + x) * 4;
      d[p] = Math.max(12, Math.min(90, baseR + grain + wave)) | 0;
      d[p + 1] = Math.max(14, Math.min(94, baseG + grain + wave)) | 0;
      d[p + 2] = Math.max(18, Math.min(104, baseB + grain + wave)) | 0;
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle steel deck plate expansion joints
  ctx.strokeStyle = 'rgba(14, 17, 22, 0.28)';
  ctx.lineWidth = 1;
  for (let k = 0; k < S; k += 64) {
    ctx.beginPath();
    ctx.moveTo(k, 0); ctx.lineTo(k, S);
    ctx.moveTo(0, k); ctx.lineTo(S, k);
    ctx.stroke();
  }
  return c;
}

// 2. High-Resolution Supercarrier Angled Flight Deck Texture (2048x1024 — 9.5 deg angled runway, catapults, wires, skid marks!)
// UV mapping on carrier deck: x = 0 is STERN (-X), x = 2048 is BOW (+X); y = 0 is PORT (-Z), y = 1024 is STARBOARD (+Z).
function buildCarrierDeckCanvas(label = '09', hostile = false) {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rand = mulberry32(hostile ? 91233 : 66109);

  // Fill weathered non-skid marine asphalt base via fast 256x256 tile pattern
  const patCanvas = buildAsphaltPatternCanvas(hostile ? 91235 : 66111, hostile);
  ctx.fillStyle = ctx.createPattern(patCanvas, 'repeat');
  ctx.fillRect(0, 0, W, H);

  // Large-scale oil, salt-spray, and jet-exhaust weathering washes
  for (let i = 0; i < 42; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const r = 70 + rand() * 190;
    const g = ctx.createRadialGradient(px, py, 8, px, py, r);
    const isSalt = rand() > 0.62;
    g.addColorStop(0, isSalt ? 'rgba(92, 100, 110, 0.11)' : 'rgba(10, 12, 16, 0.17)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  // Deck perimeter red-yellow safety foul border
  ctx.strokeStyle = hostile ? '#d63e2e' : '#eab624';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(235, 240, 244, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  // Stern edge yellow-black hazard ramp strip
  for (let y = 30; y < H - 30; y += 36) {
    ctx.fillStyle = hostile ? '#cf3828' : '#ebb522';
    ctx.fillRect(20, y, 22, 18);
    ctx.fillStyle = '#15181e';
    ctx.fillRect(20, y + 18, 22, 18);
  }

  // 3 Deck-Edge Aircraft Elevator Hazard Chevrons (2 Starboard aft/fwd, 1 Port aft)
  const drawElevatorBay = (ex, ey, ew, eh) => {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 26, 32, 0.45)';
    ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = hostile ? '#d84534' : '#f0b822';
    ctx.lineWidth = 5;
    ctx.strokeRect(ex, ey, ew, eh);
    // Diagonal hazard chevrons along inner deck seam
    ctx.beginPath();
    ctx.rect(ex, ey, ew, 14);
    ctx.clip();
    ctx.fillStyle = hostile ? '#d84534' : '#f0b822';
    ctx.fillRect(ex, ey, ew, 14);
    ctx.fillStyle = '#14171c';
    for (let sx = ex - 20; sx < ex + ew + 20; sx += 26) {
      ctx.beginPath();
      ctx.moveTo(sx, ey);
      ctx.lineTo(sx + 13, ey);
      ctx.lineTo(sx + 25, ey + 14);
      ctx.lineTo(sx + 12, ey + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawElevatorBay(390, H - 140, 210, 112);   // Starboard aft elevator
  drawElevatorBay(1380, H - 140, 210, 112);  // Starboard forward elevator
  drawElevatorBay(140, 28, 195, 102);        // Port aft elevator

  // Starboard Parking Apron Box Lines & Tiedown Grid (aft & forward of island)
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 196, 56, 0.56)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(140, H - 185);
  ctx.lineTo(1660, H - 185);
  ctx.stroke();
  ctx.setLineDash([]);
  // Parking stalls
  for (let px = 190; px <= 820; px += 155) {
    ctx.beginPath();
    ctx.moveTo(px, H - 185);
    ctx.lineTo(px + 28, H - 42);
    ctx.stroke();
  }
  ctx.restore();

  // --- FORWARD BOW STEAM CATAPULT TRACKS (Cat 1 & Cat 2 parallel to keel +X) ---
  const drawCatapultTrack = (x0, y0, len, angle = 0) => {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(angle);

    // Jet Blast Deflector (JBD) scorch pad behind catapult start
    const scorch = ctx.createRadialGradient(-36, 0, 8, -46, 0, 95);
    scorch.addColorStop(0, 'rgba(10, 11, 14, 0.58)');
    scorch.addColorStop(1, 'rgba(10, 11, 14, 0)');
    ctx.fillStyle = scorch;
    ctx.fillRect(-130, -52, 130, 104);

    // JBD steel panel frame
    ctx.fillStyle = '#30363e';
    ctx.fillRect(-52, -30, 44, 60);
    ctx.strokeStyle = hostile ? '#d64432' : '#edb926';
    ctx.lineWidth = 3;
    ctx.strokeRect(-52, -30, 44, 60);

    // Metallic steam track plate + central shuttle slot
    ctx.fillStyle = '#4c5560';
    ctx.fillRect(0, -10, len, 20);
    ctx.fillStyle = '#181c22';
    ctx.fillRect(4, -3, len - 8, 6);

    // Catapult safety flanking stripes
    ctx.strokeStyle = 'rgba(232, 238, 244, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(10, -24); ctx.lineTo(len - 10, -24);
    ctx.moveTo(10, 24); ctx.lineTo(len - 10, 24);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };

  drawCatapultTrack(1170, 560, 800, 0.0);     // Cat 1 (starboard bow)
  drawCatapultTrack(1210, 355, 760, -0.025);  // Cat 2 (port bow)
  drawCatapultTrack(880, 165, 510, -0.15);    // Cat 3 (port waist)

  // --- AUTHENTIC 9.5 DEG ANGLED LANDING RUNWAY (Stern-Center -> Forward-Port Waist) ---
  // Note: Carrier world L/W ~ 4.72:1 while canvas is 2:1, so ~-0.31 rad in canvas space yields a true ~8.5-9.5 deg angled deck!
  ctx.save();
  const rwyStartX = 56;
  const rwyStartY = 628;
  const rwyLen = 1480;
  const rwyHalfW = 198;
  const rwyAngle = -0.305; // Runs aft-center-starboard toward forward-port waist!

  ctx.translate(rwyStartX, rwyStartY);
  ctx.rotate(rwyAngle);

  // Subtle darker rubberized landing zone asphalt overlay
  ctx.fillStyle = 'rgba(18, 21, 26, 0.32)';
  ctx.fillRect(0, -rwyHalfW - 8, rwyLen, (rwyHalfW + 8) * 2);

  // Crisp White-Yellow-White Angled Landing Area Boundary Stripes!
  for (const s of [-1, 1]) {
    const sy = s * rwyHalfW;
    // Outer white boundary stripe
    ctx.fillStyle = 'rgba(244, 247, 250, 0.90)';
    ctx.fillRect(10, sy - 7, rwyLen - 20, 14);
    // Inner red-yellow / gold foul stripe
    ctx.fillStyle = hostile ? 'rgba(226, 68, 50, 0.88)' : 'rgba(242, 188, 34, 0.90)';
    ctx.fillRect(10, sy - s * 16 - 4, rwyLen - 20, 8);
    // Secondary crisp white inner edge
    ctx.fillStyle = 'rgba(240, 244, 248, 0.72)';
    ctx.fillRect(10, sy - s * 25 - 2, rwyLen - 20, 4);
  }

  // Bold Dashed White Angled Runway Centerline
  ctx.strokeStyle = 'rgba(246, 249, 252, 0.92)';
  ctx.lineWidth = 11;
  ctx.setLineDash([74, 46]);
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(rwyLen - 34, 0);
  ctx.stroke();
  ctx.setLineDash([]);

  // Touchdown Aiming Bars & Stern Threshold Chevrons
  ctx.fillStyle = 'rgba(242, 246, 250, 0.84)';
  for (const s of [-1, 1]) {
    ctx.fillRect(390, s * 66 - 11, 138, 22);
  }
  for (let ty = -132; ty <= 132; ty += 44) {
    if (Math.abs(ty) < 20) continue;
    ctx.fillRect(28, ty - 9, 54, 18);
  }

  // 4 Steel Arresting Wire Cross-Marks + Hydraulic Sheave Pads across aft landing zone!
  for (let w = 0; w < 4; w++) {
    const wx = 175 + w * 84;
    // Dark oil/wire abrasion trough
    ctx.fillStyle = 'rgba(10, 12, 16, 0.50)';
    ctx.fillRect(wx - 9, -rwyHalfW + 10, 18, (rwyHalfW - 10) * 2);
    // Steel cable line
    ctx.strokeStyle = '#aeb9c4';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wx, -rwyHalfW + 6);
    ctx.lineTo(wx, rwyHalfW - 6);
    ctx.stroke();
    // Cable end sheave housings
    ctx.fillStyle = '#d4dde6';
    ctx.fillRect(wx - 6, -rwyHalfW - 4, 12, 14);
    ctx.fillRect(wx - 6, rwyHalfW - 10, 12, 14);
  }

  // HEAVY BLACK RUBBER TIRE TOUCHDOWN SKID MARKS concentrated across aft landing zone!
  for (let i = 0; i < 165; i++) {
    const tx = 85 + rand() * 580;
    const spread = (rand() - 0.5) + (rand() - 0.5); // Gaussian-like concentration near centerline
    const ty = spread * rwyHalfW * 0.68;
    const len = 55 + rand() * 210;
    const thick = 3 + rand() * 6.5;
    const alpha = 0.14 + rand() * 0.24;
    const g = ctx.createLinearGradient(tx, ty, tx + len, ty);
    g.addColorStop(0, `rgba(8, 10, 13, ${alpha})`);
    g.addColorStop(0.55, `rgba(10, 12, 16, ${alpha * 0.72})`);
    g.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(tx, ty - thick * 0.5, len, thick);
    // Paired main landing gear track twin!
    if (rand() > 0.35) {
      ctx.fillRect(tx + (rand() - 0.5) * 14, ty + 24 - thick * 0.5, len * 0.85, thick * 0.85);
    }
  }
  ctx.restore();

  // --- BOLD CRISP BOW HULL NUMERALS ('09' or '77') ---
  ctx.save();
  ctx.translate(W - 185, H * 0.45);
  ctx.rotate(Math.PI * 0.5);
  ctx.font = 'bold 175px "Consolas", "Arial Black", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // High-contrast dark outline shadow for crisp readability
  ctx.fillStyle = 'rgba(10, 12, 16, 0.65)';
  ctx.fillText(label, 6, 6);
  ctx.fillStyle = hostile ? 'rgba(236, 76, 58, 0.94)' : 'rgba(245, 249, 252, 0.94)';
  ctx.fillText(label, 0, 0);
  ctx.restore();

  return c;
}

// 3. Tileable Non-Skid Asphalt Micro-Normal & Roughness Maps (512x512, RepeatWrapping)
function buildDeckMicroMaps(size = 512) {
  const rand = mulberry32(77321);
  const total = size * size;
  const height = new Float32Array(total);
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  // Authentic isotropic non-skid marine asphalt grit (zero periodic corduroy sine waves!)
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * twoPi;
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * twoPi;
      const macro =
        Math.sin(nx * 2.0 + ny * 1.0) * 0.035 +
        Math.cos(nx * 3.0 - ny * 2.0) * 0.025;
      const grit = (rand() - 0.5) * 0.36;

      height[rowOff + x] = macro + grit;

      // High matte non-skid roughness (0.74..0.94) so flight deck never reflects like wavy chrome
      const rVal = Math.max(0.74, Math.min(0.95, 0.84 - macro * 0.35 + grit * 0.24));
      const b = Math.round(rVal * 255);
      const p = (rowOff + x) * 4;
      rData[p] = b;
      rData[p + 1] = b;
      rData[p + 2] = b;
      rData[p + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  const normalCanvas = bakeSobelNormalCanvas(height, size, 0.72);
  const deckNormal = makeCanvasTex(normalCanvas, true, false);
  deckNormal.repeat.set(8, 4);
  const deckRoughness = makeCanvasTex(roughCanvas, true, false);
  deckRoughness.repeat.set(8, 4);

  return { deckNormal, deckRoughness };
}

// 4. Soft Multi-Lobe Volumetric Smoke / Vapor Cloud Sprite Texture (256x256)
function buildSmokeSpriteCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(31415);

  const cx = size * 0.5;
  const cy = size * 0.5;
  for (let i = 0; i < 30; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.75) * size * 0.22;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const r = size * (0.16 + rand() * 0.20);
    const g = ctx.createRadialGradient(px, py, r * 0.06, px, py, r);
    g.addColorStop(0.0, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.45, 'rgba(242,244,248,0.16)');
    g.addColorStop(0.82, 'rgba(220,224,232,0.04)');
    g.addColorStop(1.0, 'rgba(200,206,216,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

// 5. Crisp Radial Optical Bloom / Afterburner / Explosion Flare Texture (256x256)
function buildFlareSpriteCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;

  // Exponential smooth optical bloom core
  const g = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.14, 'rgba(255, 250, 232, 0.92)');
  g.addColorStop(0.34, 'rgba(255, 206, 128, 0.48)');
  g.addColorStop(0.65, 'rgba(255, 138, 48, 0.14)');
  g.addColorStop(1.0, 'rgba(255, 96, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal anamorphic optical streak
  ctx.save();
  ctx.translate(cx, cx);
  ctx.scale(1.0, 0.14);
  const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, cx * 0.92);
  sg.addColorStop(0.0, 'rgba(255, 255, 255, 0.55)');
  sg.addColorStop(0.45, 'rgba(255, 224, 175, 0.18)');
  sg.addColorStop(1.0, 'rgba(255, 160, 80, 0.0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(0, 0, cx * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return c;
}

export function createNavalTextures() {
  const air = buildAircraftTriMaps(1024);
  const deckMicro = buildDeckMicroMaps(512);
  return {
    aircraftSkin: air.albedo,
    aircraftNormal: air.normal,
    aircraftRoughness: air.roughness,
    friendlyDeck: makeCanvasTex(buildCarrierDeckCanvas('09', false), false, true),
    enemyDeck: makeCanvasTex(buildCarrierDeckCanvas('77', true), false, true),
    deckNormal: deckMicro.deckNormal,
    deckRoughness: deckMicro.deckRoughness,
    smokeSprite: makeCanvasTex(buildSmokeSpriteCanvas(256), false, true),
    flareSprite: makeCanvasTex(buildFlareSpriteCanvas(256), false, true),
  };
}
