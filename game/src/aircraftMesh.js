// Procedural 3D geometry for 3 distinct combat fighter jets (KF-21 Vanguard, VX-14 Kestrel, A-12 Ironhawk)
// plus the dark matte 3D fighter cockpit & translucent green holographic HUD combiner glass.
// Vertex layout: [px, py, pz, nx, ny, nz, r, g, b, gloss, emissive, u, v] (13 floats per vertex).

import { v3Cross, v3Norm, v3Sub } from './math3d.js';

export const VERTEX_STRIDE = 13;

export class MeshBuilder {
  constructor(uvScale = 0.28) {
    this.data = [];
    this.uvScale = uvScale;
  }

  autoUV(p, n) {
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    if (ay >= ax && ay >= az) return [p[0] * this.uvScale, p[2] * this.uvScale];
    if (ax >= ay && ax >= az) return [p[2] * this.uvScale, p[1] * this.uvScale];
    return [p[0] * this.uvScale, p[1] * this.uvScale];
  }

  addTri(a, b, c, color, gloss = 0.25, emissive = 0, uvs = null) {
    const ab = v3Sub(b, a);
    const ac = v3Sub(c, a);
    const n = v3Norm(v3Cross(ab, ac));
    const uvA = uvs ? uvs[0] : this.autoUV(a, n);
    const uvB = uvs ? uvs[1] : this.autoUV(b, n);
    const uvC = uvs ? uvs[2] : this.autoUV(c, n);
    this.pushVert(a, n, color, gloss, emissive, uvA[0], uvA[1]);
    this.pushVert(b, n, color, gloss, emissive, uvB[0], uvB[1]);
    this.pushVert(c, n, color, gloss, emissive, uvC[0], uvC[1]);
  }

  addQuad(a, b, c, d, color, gloss = 0.25, emissive = 0, uvs = null) {
    if (uvs) {
      this.addTri(a, b, c, color, gloss, emissive, [uvs[0], uvs[1], uvs[2]]);
      this.addTri(a, c, d, color, gloss, emissive, [uvs[0], uvs[2], uvs[3]]);
    } else {
      this.addTri(a, b, c, color, gloss, emissive);
      this.addTri(a, c, d, color, gloss, emissive);
    }
  }

  pushVert(p, n, col, gloss, emissive, u, v) {
    this.data.push(
      p[0], p[1], p[2],
      n[0], n[1], n[2],
      col[0], col[1], col[2],
      gloss, emissive,
      u, v,
    );
  }

  addBox(cx, cy, cz, sx, sy, sz, color, gloss = 0.25, emissive = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const p = [
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz],
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
    ];
    this.addQuad(p[0], p[1], p[2], p[3], color, gloss, emissive);
    this.addQuad(p[5], p[4], p[7], p[6], color, gloss, emissive);
    this.addQuad(p[4], p[0], p[3], p[7], color, gloss, emissive);
    this.addQuad(p[1], p[5], p[6], p[2], color, gloss, emissive);
    this.addQuad(p[3], p[2], p[6], p[7], color, gloss, emissive);
    this.addQuad(p[4], p[5], p[1], p[0], color, gloss, emissive);
  }

  addStrut(p0, p1, r, color, gloss = 0.4, emissive = 0) {
    const dir = v3Norm(v3Sub(p1, p0));
    const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = v3Norm(v3Cross(dir, ref));
    const v = v3Norm(v3Cross(dir, u));
    const ring = (p) => [
      [p[0] - u[0] * r - v[0] * r, p[1] - u[1] * r - v[1] * r, p[2] - u[2] * r - v[2] * r],
      [p[0] + u[0] * r - v[0] * r, p[1] + u[1] * r - v[1] * r, p[2] + u[2] * r - v[2] * r],
      [p[0] + u[0] * r + v[0] * r, p[1] + u[1] * r + v[1] * r, p[2] + u[2] * r + v[2] * r],
      [p[0] - u[0] * r + v[0] * r, p[1] - u[1] * r + v[1] * r, p[2] - u[2] * r + v[2] * r],
    ];
    this.addLoft([ring(p0), ring(p1)], color, gloss, emissive, true, true);
  }

  addLoft(rings, colorsPerSeg, gloss = 0.4, emissive = 0, capStart = true, capEnd = true) {
    const segCount = rings.length - 1;
    const sides = rings[0].length;
    for (let s = 0; s < segCount; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      const col = Array.isArray(colorsPerSeg[0]) ? colorsPerSeg[s] ?? colorsPerSeg[colorsPerSeg.length - 1] : colorsPerSeg;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.addQuad(r0[i], r1[i], r1[j], r0[j], col, gloss, emissive);
      }
    }
    if (capStart) {
      const r0 = rings[0];
      const center = [0, 0, 0];
      for (const pt of r0) { center[0] += pt[0]; center[1] += pt[1]; center[2] += pt[2]; }
      center[0] /= sides; center[1] /= sides; center[2] /= sides;
      const col = Array.isArray(colorsPerSeg[0]) ? colorsPerSeg[0] : colorsPerSeg;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.addTri(center, r0[j], r0[i], col, gloss, emissive);
      }
    }
    if (capEnd) {
      const rN = rings[rings.length - 1];
      const center = [0, 0, 0];
      for (const pt of rN) { center[0] += pt[0]; center[1] += pt[1]; center[2] += pt[2]; }
      center[0] /= sides; center[1] /= sides; center[2] /= sides;
      const col = Array.isArray(colorsPerSeg[0]) ? colorsPerSeg[colorsPerSeg.length - 1] : colorsPerSeg;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.addTri(center, rN[i], rN[j], col, gloss, emissive);
      }
    }
  }

  addCylinderZ(cx, cy, z0, z1, r0, r1, sides, color, gloss = 0.35, emissive = 0, cap0 = true, cap1 = true) {
    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring0.push([cx + ca * r0, cy + sa * r0, z0]);
      ring1.push([cx + ca * r1, cy + sa * r1, z1]);
    }
    this.addLoft([ring0, ring1], color, gloss, emissive, cap0, cap1);
  }

  addCylinderY(cx, y0, y1, cz, r0, r1, sides, color, gloss = 0.25, emissive = 0) {
    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring0.push([cx + ca * r0, y0, cz + sa * r0]);
      ring1.push([cx + ca * r1, y1, cz + sa * r1]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.addQuad(ring0[i], ring0[j], ring1[j], ring1[i], color, gloss, emissive);
    }
    const cTop = [cx, y1, cz];
    const cBot = [cx, y0, cz];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.addTri(cTop, ring1[i], ring1[j], color, gloss, emissive);
      this.addTri(cBot, ring0[j], ring0[i], color, gloss, emissive);
    }
  }

  addWingPanel(rootLE, rootTE, tipLE, tipTE, thickRoot, thickTip, colorTop, colorBot, gloss = 0.5) {
    const rTopLE = [rootLE[0], rootLE[1] + thickRoot * 0.52, rootLE[2]];
    const rBotLE = [rootLE[0], rootLE[1] - thickRoot * 0.35, rootLE[2]];
    const rTopTE = [rootTE[0], rootTE[1] + thickRoot * 0.16, rootTE[2]];
    const rBotTE = [rootTE[0], rootTE[1] - thickRoot * 0.12, rootTE[2]];

    const tTopLE = [tipLE[0], tipLE[1] + thickTip * 0.52, tipLE[2]];
    const tBotLE = [tipLE[0], tipLE[1] - thickTip * 0.35, tipLE[2]];
    const tTopTE = [tipTE[0], tipTE[1] + thickTip * 0.16, tipTE[2]];
    const tBotTE = [tipTE[0], tipTE[1] - thickTip * 0.12, tipTE[2]];

    const flip = tipLE[0] < rootLE[0];
    if (!flip) {
      this.addQuad(rTopLE, tTopLE, tTopTE, rTopTE, colorTop, gloss);
      this.addQuad(rBotTE, tBotTE, tBotLE, rBotLE, colorBot, gloss * 0.7);
      this.addQuad(rBotLE, tBotLE, tTopLE, rTopLE, colorTop, gloss);
      this.addQuad(rTopTE, tTopTE, tBotTE, rBotTE, colorBot, gloss);
      this.addQuad(tBotLE, tBotTE, tTopTE, tTopLE, colorTop, gloss);
    } else {
      this.addQuad(tTopLE, rTopLE, rTopTE, tTopTE, colorTop, gloss);
      this.addQuad(tBotTE, rBotTE, rBotLE, tBotLE, colorBot, gloss * 0.7);
      this.addQuad(tBotLE, rBotLE, rTopLE, tTopLE, colorTop, gloss);
      this.addQuad(tTopTE, rTopTE, rBotTE, tBotTE, colorBot, gloss);
      this.addQuad(tTopLE, tTopTE, tBotTE, tBotLE, colorTop, gloss);
    }
  }

  build() {
    return new Float32Array(this.data);
  }
}

// Military tactical fighter color palettes
const COL_RED_GLOW = [1.0, 0.16, 0.14];
const COL_GREEN_GLOW = [0.16, 1.0, 0.45];
const COL_WHITE_GLOW = [1.0, 0.98, 0.92];
const COL_NOZZLE = [0.19, 0.21, 0.25];
const COL_DARK = [0.11, 0.13, 0.17];
const COL_CANOPY_GOLD = [0.46, 0.44, 0.22]; // Stealth gold-tinted radar-absorbent canopy!
const COL_CANOPY_BLUE = [0.16, 0.42, 0.62];

function chinedRing(z, rx, ryTop, ryBot, yOff = 0) {
  // 8-point faceted stealth chine cross section
  return [
    [rx, yOff, z],
    [rx * 0.56, yOff + ryTop * 0.78, z],
    [0, yOff + ryTop, z],
    [-rx * 0.56, yOff + ryTop * 0.78, z],
    [-rx, yOff, z],
    [-rx * 0.62, yOff - ryBot * 0.85, z],
    [0, yOff - ryBot, z],
    [rx * 0.62, yOff - ryBot * 0.85, z],
  ];
}

function ovalRing(z, rx, ryTop, ryBot, yOff = 0, sides = 10) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pts.push([ca * rx, yOff + sa * (sa >= 0 ? ryTop : ryBot), z]);
  }
  return pts;
}

// Multi-ring Mach-diamond afterburner plume builder
function buildMachBurner(nozzles, length = 3.2, radius = 0.28) {
  const outer = new MeshBuilder(0.5);
  const core = new MeshBuilder(0.5);
  for (const [nx, ny, nz] of nozzles) {
    // Outer translucent amber-orange exhaust plume
    outer.addCylinderZ(nx, ny, nz, nz + length, radius, 0.02, 12, [1.0, 0.48, 0.10], 0, 2.0, true, false);
    // Blue-white inner Mach shock diamonds (3 distinct glowing diamond cones!)
    for (let k = 0; k < 3; k++) {
      const z0 = nz + k * (length * 0.27);
      const zMid = z0 + length * 0.12;
      const z1 = z0 + length * 0.24;
      const rPeak = radius * (0.66 - k * 0.14);
      core.addCylinderZ(nx, ny, z0, zMid, rPeak * 0.4, rPeak, 10, [0.55, 0.88, 1.0], 0, 2.8, false, false);
      core.addCylinderZ(nx, ny, zMid, z1, rPeak, rPeak * 0.25, 10, [0.95, 0.98, 1.0], 0, 3.0, false, false);
    }
  }
  return { outer: outer.build(), core: core.build() };
}

function buildStandardGear(noseZ = -4.3, mainX = 1.65, mainZ = 0.85) {
  const gear = new MeshBuilder(0.4);
  const STRUT = [0.84, 0.86, 0.88];
  gear.addCylinderY(0, -1.55, -0.35, noseZ, 0.08, 0.08, 8, STRUT, 0.55);
  gear.addBox(0, -1.62, noseZ, 0.24, 0.46, 0.46, COL_DARK, 0.2);
  gear.addBox(0, -1.12, noseZ - 0.12, 0.20, 0.20, 0.12, [1.0, 0.96, 0.80], 0.3, 2.8);
  for (const s of [-1, 1]) {
    gear.addCylinderY(s * mainX, -1.55, -0.20, mainZ, 0.10, 0.10, 8, STRUT, 0.55);
    gear.addBox(s * mainX, -1.62, mainZ, 0.32, 0.58, 0.58, COL_DARK, 0.2);
  }
  return gear.build();
}

// 1. KF-21 VANGUARD — Stealth Air-Superiority Fighter (chined diamond nose, blended stealth wings, twin canted fins)
function buildKF21() {
  const body = new MeshBuilder(0.28);
  const GUNMETAL = [0.36, 0.41, 0.47];
  const STEALTH_LT = [0.58, 0.63, 0.69];
  const STEALTH_DK = [0.22, 0.26, 0.32];
  const ACCENT = [0.95, 0.46, 0.12];

  const fuseRings = [
    chinedRing(-7.80, 0.04, 0.04, 0.04, -0.10),
    chinedRing(-6.00, 0.54, 0.34, 0.28, -0.05),
    chinedRing(-4.00, 0.92, 0.62, 0.46, 0.02),
    chinedRing(-1.60, 1.24, 0.74, 0.54, 0.05),
    chinedRing(1.20, 1.32, 0.70, 0.52, 0.05),
    chinedRing(3.75, 1.18, 0.58, 0.46, 0.04),
    chinedRing(5.30, 0.92, 0.42, 0.36, 0.04),
  ];
  body.addLoft(fuseRings, [COL_DARK, STEALTH_DK, STEALTH_LT, GUNMETAL, GUNMETAL, STEALTH_DK], 0.64, 0, true, true);

  // Sculpted stealth caret intakes
  for (const s of [-1, 1]) {
    body.addBox(s * 1.15, -0.08, -1.15, 0.52, 0.52, 3.6, STEALTH_DK, 0.52);
    body.addBox(s * 1.16, -0.08, -2.96, 0.44, 0.42, 0.08, COL_DARK, 0.2);
    body.addBox(s * 1.38, 0.14, -1.15, 0.07, 0.10, 3.1, ACCENT, 0.55);
  }

  // Blended diamond-trapezoidal stealth main wings
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 1.10, -0.02, -1.85],
      [s * 1.10, -0.02, 2.75],
      [s * 4.70, 0.00, 0.45],
      [s * 4.70, 0.00, 2.50],
      0.30,
      0.16,
      STEALTH_LT,
      STEALTH_DK,
      0.64,
    );
    body.addWingPanel(
      [s * 4.70, 0.00, 0.45],
      [s * 4.70, 0.00, 2.50],
      [s * 6.45, 0.04, 1.48],
      [s * 6.45, 0.04, 2.28],
      0.16,
      0.08,
      GUNMETAL,
      STEALTH_DK,
      0.66,
    );
    // Low-vis orange squadron wing stripe
    body.addBox(s * 5.35, 0.08, 1.55, 0.72, 0.04, 0.92, ACCENT, 0.55);
    // Wingtip missile rail & AIM railtip
    body.addBox(s * 6.48, 0.04, 1.75, 0.10, 0.12, 1.65, STEALTH_DK, 0.4);
  }

  // Swept stealth horizontal tailplanes
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.90, 0.06, 3.30],
      [s * 0.90, 0.06, 5.25],
      [s * 3.45, 0.10, 4.55],
      [s * 3.45, 0.10, 5.65],
      0.15,
      0.07,
      GUNMETAL,
      STEALTH_DK,
      0.60,
    );
  }

  // Twin strongly canted outward stealth vertical stabilizers
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.85, 0.36, 2.65],
      [s * 0.85, 0.36, 5.05],
      [s * 2.05, 2.28, 4.10],
      [s * 2.05, 2.28, 5.45],
      0.16,
      0.07,
      STEALTH_DK,
      STEALTH_DK,
      0.62,
    );
    body.addWingPanel(
      [s * 1.80, 1.88, 3.84],
      [s * 1.80, 1.88, 5.34],
      [s * 2.09, 2.38, 4.22],
      [s * 2.09, 2.38, 5.48],
      0.09,
      0.06,
      ACCENT,
      ACCENT,
      0.62,
    );
  }

  // Gold-tinted stealth frameless bubble canopy
  const canopyRings = [
    ovalRing(-4.35, 0.36, 0.22, 0.02, 0.44, 8),
    ovalRing(-3.10, 0.56, 0.66, 0.04, 0.52, 8),
    ovalRing(-1.60, 0.54, 0.60, 0.04, 0.56, 8),
    ovalRing(-0.20, 0.36, 0.24, 0.02, 0.62, 8),
  ];
  body.addLoft(canopyRings, COL_CANOPY_GOLD, 0.98, 0.18, true, true);

  // Serrated twin thrust-vectoring nozzles
  for (const s of [-1, 1]) {
    body.addCylinderZ(s * 0.50, 0.04, 5.10, 5.95, 0.42, 0.31, 12, COL_NOZZLE, 0.78, 0, true, true);
    body.addCylinderZ(s * 0.50, 0.04, 5.82, 5.98, 0.25, 0.22, 10, [1.0, 0.54, 0.16], 0.2, 1.9, false, true);
  }

  // Nav & strobe lights
  body.addBox(-6.54, 0.08, 1.55, 0.26, 0.16, 0.30, COL_RED_GLOW, 0.2, 2.5);
  body.addBox(6.54, 0.08, 1.55, 0.26, 0.16, 0.30, COL_GREEN_GLOW, 0.2, 2.5);
  body.addBox(-2.08, 2.40, 5.42, 0.16, 0.16, 0.18, COL_WHITE_GLOW, 0.2, 2.4);
  body.addBox(2.08, 2.40, 5.42, 0.16, 0.16, 0.18, COL_WHITE_GLOW, 0.2, 2.4);

  const flaps = new MeshBuilder(0.3);
  for (const s of [-1, 1]) {
    flaps.addBox(s * 2.85, -0.14, 2.45, 2.65, 0.08, 0.58, ACCENT, 0.48);
  }

  const burner = buildMachBurner([[-0.50, 0.04, 5.92], [0.50, 0.04, 5.92]], 3.0, 0.28);
  return {
    body: body.build(),
    gear: buildStandardGear(-4.4, 1.75, 0.90),
    flaps: flaps.build(),
    burnerOuter: burner.outer,
    burnerCore: burner.core,
  };
}

// 2. VX-14 KESTREL — Agile Canard-Delta Interceptor (forward canards, sweeping delta wing, tall single fin)
function buildVX14() {
  const body = new MeshBuilder(0.28);
  const ARCTIC_WT = [0.82, 0.86, 0.90];
  const NORDIC_BL = [0.24, 0.33, 0.45];
  const CARBON = [0.16, 0.19, 0.24];
  const STRIPE = [0.96, 0.36, 0.10];

  const fuseRings = [
    ovalRing(-7.65, 0.04, 0.04, 0.04, -0.08, 10),
    ovalRing(-5.80, 0.42, 0.38, 0.32, -0.04, 10),
    ovalRing(-3.80, 0.68, 0.60, 0.50, 0.02, 10),
    ovalRing(-1.40, 0.84, 0.72, 0.58, 0.05, 10),
    ovalRing(1.60, 0.82, 0.68, 0.56, 0.05, 10),
    ovalRing(4.85, 0.62, 0.54, 0.48, 0.04, 10),
  ];
  body.addLoft(fuseRings, [CARBON, STRIPE, ARCTIC_WT, ARCTIC_WT, NORDIC_BL], 0.62, 0, true, true);

  // Dorsal spine running straight into tall vertical fin
  body.addBox(0, 0.76, 1.35, 0.38, 0.34, 5.4, NORDIC_BL, 0.55);
  body.addBox(0, 0.94, 1.40, 0.14, 0.05, 5.1, STRIPE, 0.62);

  // Underslung rectangular supersonic chin intake
  body.addBox(0, -0.52, -1.85, 0.84, 0.44, 2.8, CARBON, 0.45);
  body.addBox(0, -0.52, -3.26, 0.72, 0.34, 0.08, COL_DARK, 0.2);

  // Iconic angled FORWARD CANARDS ahead of main wing!
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.68, 0.14, -3.75],
      [s * 0.68, 0.14, -2.55],
      [s * 2.55, 0.26, -2.85],
      [s * 2.55, 0.26, -2.25],
      0.14,
      0.07,
      STRIPE,
      CARBON,
      0.62,
    );
  }

  // Wide sweeping compound DELTA main wing!
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.78, -0.08, -2.05],
      [s * 0.78, -0.08, 3.15],
      [s * 4.35, -0.04, 1.05],
      [s * 4.35, -0.04, 3.20],
      0.32,
      0.16,
      ARCTIC_WT,
      NORDIC_BL,
      0.60,
    );
    body.addWingPanel(
      [s * 4.35, -0.04, 1.05],
      [s * 4.35, -0.04, 3.20],
      [s * 6.15, -0.02, 2.25],
      [s * 6.15, -0.02, 3.18],
      0.16,
      0.09,
      STRIPE,
      NORDIC_BL,
      0.64,
    );
    // Wingtip EW/missile pod
    body.addCylinderZ(s * 6.18, -0.02, 1.65, 3.45, 0.09, 0.08, 8, CARBON, 0.5);
  }

  // Tall swept single center vertical stabilizer (distinct silhouette from KF-21 & A-12!)
  body.addBox(0, 1.85, 3.95, 0.18, 2.55, 2.45, NORDIC_BL, 0.58);
  body.addBox(0, 3.05, 4.35, 0.19, 0.34, 1.45, STRIPE, 0.62);

  // Tinted bubble canopy
  const canopyRings = [
    ovalRing(-4.20, 0.36, 0.24, 0.02, 0.44, 8),
    ovalRing(-2.95, 0.54, 0.66, 0.04, 0.52, 8),
    ovalRing(-1.45, 0.50, 0.60, 0.04, 0.56, 8),
    ovalRing(-0.20, 0.34, 0.24, 0.02, 0.62, 8),
  ];
  body.addLoft(canopyRings, COL_CANOPY_BLUE, 0.96, 0.14, true, true);

  // Single large vectoring afterburner nozzle
  body.addCylinderZ(0, 0.04, 4.75, 5.85, 0.58, 0.44, 14, COL_NOZZLE, 0.78, 0, true, true);
  body.addCylinderZ(0, 0.04, 5.70, 5.88, 0.36, 0.32, 12, [1.0, 0.52, 0.14], 0.2, 2.0, false, true);

  // Nav & strobe lights
  body.addBox(-6.22, 0.04, 2.35, 0.24, 0.16, 0.28, COL_RED_GLOW, 0.2, 2.5);
  body.addBox(6.22, 0.04, 2.35, 0.24, 0.16, 0.28, COL_GREEN_GLOW, 0.2, 2.5);
  body.addBox(0, 3.24, 5.05, 0.18, 0.18, 0.18, COL_WHITE_GLOW, 0.2, 2.4);

  const flaps = new MeshBuilder(0.3);
  for (const s of [-1, 1]) {
    flaps.addBox(s * 2.55, -0.14, 3.12, 2.45, 0.08, 0.55, STRIPE, 0.5);
  }

  const burner = buildMachBurner([[0, 0.04, 5.84]], 3.5, 0.38);
  return {
    body: body.build(),
    gear: buildStandardGear(-4.2, 1.65, 1.05),
    flaps: flaps.build(),
    burnerOuter: burner.outer,
    burnerCore: burner.core,
  };
}

// 3. A-12 IRONHAWK — Twin-Turbine Tactical Striker (wide straight wings, high rear turbofans, twin tails)
function buildA12() {
  const body = new MeshBuilder(0.28);
  const OLIVE_SLATE = [0.34, 0.39, 0.36];
  const ARMOR_LT = [0.54, 0.58, 0.55];
  const ARMOR_DK = [0.20, 0.24, 0.23];
  const HAZARD_ORG = [0.95, 0.54, 0.12];

  const fuseRings = [
    ovalRing(-6.60, 0.10, 0.10, 0.10, -0.05, 10),
    ovalRing(-5.30, 0.62, 0.54, 0.46, 0.00, 10),
    ovalRing(-3.20, 0.84, 0.72, 0.62, 0.04, 10),
    ovalRing(0.20, 0.90, 0.74, 0.62, 0.06, 10),
    ovalRing(3.40, 0.78, 0.62, 0.52, 0.08, 10),
    ovalRing(5.65, 0.54, 0.42, 0.36, 0.10, 10),
  ];
  body.addLoft(fuseRings, [COL_DARK, HAZARD_ORG, ARMOR_LT, OLIVE_SLATE, ARMOR_DK], 0.52, 0, true, true);

  // Wide high-lift straight-tapered tactical wings (huge unmistakable span!)
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.86, -0.14, -1.05],
      [s * 0.86, -0.14, 1.85],
      [s * 5.20, -0.02, -0.55],
      [s * 5.20, -0.02, 1.55],
      0.38,
      0.22,
      ARMOR_LT,
      ARMOR_DK,
      0.52,
    );
    body.addWingPanel(
      [s * 5.20, -0.02, -0.55],
      [s * 5.20, -0.02, 1.55],
      [s * 7.35, 0.10, -0.15],
      [s * 7.35, 0.10, 1.38],
      0.22,
      0.14,
      OLIVE_SLATE,
      ARMOR_DK,
      0.54,
    );
    // High-vis wingtip accent + upturned wingtip fairings
    body.addBox(s * 6.55, 0.14, 0.62, 0.92, 0.05, 1.15, HAZARD_ORG, 0.5);
    // Heavy underwing external fuel tanks & ordnance pylons
    body.addBox(s * 2.45, -0.44, 0.35, 0.16, 0.42, 1.85, ARMOR_DK, 0.35);
    body.addCylinderZ(s * 2.45, -0.74, -1.15, 1.75, 0.22, 0.16, 10, ARMOR_LT, 0.48);
    body.addBox(s * 4.25, -0.36, 0.45, 0.14, 0.34, 1.55, ARMOR_DK, 0.35);
    body.addCylinderZ(s * 4.25, -0.58, -0.75, 1.45, 0.14, 0.11, 8, HAZARD_ORG, 0.50);
  }

  // Signature TWIN HIGH-MOUNTED TURBOFAN NACELLES above rear fuselage!
  for (const s of [-1, 1]) {
    body.addBox(s * 0.92, 0.68, 2.05, 0.72, 0.22, 1.35, ARMOR_DK, 0.45); // Engine pylon
    body.addCylinderZ(s * 1.34, 0.88, 0.65, 3.65, 0.56, 0.46, 12, OLIVE_SLATE, 0.58, 0, true, true);
    body.addCylinderZ(s * 1.34, 0.88, 0.60, 0.72, 0.50, 0.50, 12, COL_DARK, 0.2, 0, true, false); // Fan face
    body.addCylinderZ(s * 1.34, 0.88, 3.55, 4.15, 0.44, 0.34, 12, COL_NOZZLE, 0.72, 0, false, true);
    body.addCylinderZ(s * 1.34, 0.88, 4.02, 4.18, 0.26, 0.22, 10, [1.0, 0.52, 0.14], 0.2, 1.8, false, true);
  }

  // Wide tailplane with TWIN ENDPLATE VERTICAL TAIL FINS (classic striker silhouette!)
  body.addWingPanel([-0.52, 0.20, 4.15], [-0.52, 0.20, 5.55], [-3.25, 0.22, 4.35], [-3.25, 0.22, 5.55], 0.18, 0.12, OLIVE_SLATE, ARMOR_DK, 0.5);
  body.addWingPanel([0.52, 0.20, 4.15], [0.52, 0.20, 5.55], [3.25, 0.22, 4.35], [3.25, 0.22, 5.55], 0.18, 0.12, OLIVE_SLATE, ARMOR_DK, 0.5);
  for (const s of [-1, 1]) {
    body.addBox(s * 3.22, 1.10, 4.95, 0.18, 1.95, 1.45, OLIVE_SLATE, 0.55);
    body.addBox(s * 3.22, 1.98, 5.05, 0.20, 0.28, 1.10, HAZARD_ORG, 0.58);
  }

  // Armored raised bubble canopy
  const canopyRings = [
    ovalRing(-4.10, 0.40, 0.28, 0.02, 0.50, 8),
    ovalRing(-2.85, 0.58, 0.72, 0.04, 0.58, 8),
    ovalRing(-1.45, 0.56, 0.66, 0.04, 0.60, 8),
    ovalRing(-0.20, 0.40, 0.30, 0.02, 0.64, 8),
  ];
  body.addLoft(canopyRings, COL_CANOPY_BLUE, 0.94, 0.14, true, true);
  body.addBox(0, 1.14, -2.50, 1.02, 0.08, 0.12, COL_DARK, 0.4);

  // Nav & strobe lights
  body.addBox(-7.40, 0.14, 0.45, 0.28, 0.18, 0.30, COL_RED_GLOW, 0.2, 2.5);
  body.addBox(7.40, 0.14, 0.45, 0.28, 0.18, 0.30, COL_GREEN_GLOW, 0.2, 2.5);
  body.addBox(-3.22, 2.15, 5.42, 0.16, 0.16, 0.18, COL_WHITE_GLOW, 0.2, 2.4);
  body.addBox(3.22, 2.15, 5.42, 0.16, 0.16, 0.18, COL_WHITE_GLOW, 0.2, 2.4);

  const flaps = new MeshBuilder(0.3);
  for (const s of [-1, 1]) {
    flaps.addBox(s * 3.05, -0.14, 1.72, 3.25, 0.09, 0.58, HAZARD_ORG, 0.48);
  }

  const burner = buildMachBurner([[-1.34, 0.88, 4.12], [1.34, 0.88, 4.12]], 2.5, 0.28);
  return {
    body: body.build(),
    gear: buildStandardGear(-4.1, 2.10, 0.65),
    flaps: flaps.build(),
    burnerOuter: burner.outer,
    burnerCore: burner.core,
  };
}

// Upgraded 3D Combat Fighter Cockpit + Translucent Green Holographic HUD Combiner Glass
function buildFighterCockpit() {
  const cockpit = new MeshBuilder(0.45);
  const colDash = [0.07, 0.09, 0.12];
  const colStrut = [0.11, 0.14, 0.19];
  const colTrim = [0.19, 0.24, 0.30];
  const COL_SLATE = [0.18, 0.22, 0.28];
  const COL_ACCENT = [0.95, 0.44, 0.12];

  // Low sloped stealth nose cowling dipping cleanly forward (panoramic runway sightline!)
  const cowlRings = [
    [[-0.20, 0.44, -5.6], [0.20, 0.44, -5.6], [0.24, 0.20, -5.6], [-0.24, 0.20, -5.6]],
    [[-0.56, 0.60, -3.7], [0.56, 0.60, -3.7], [0.64, 0.24, -3.7], [-0.64, 0.24, -3.7]],
    [[-0.78, 0.67, -3.1], [0.78, 0.67, -3.1], [0.84, 0.26, -3.1], [-0.84, 0.26, -3.1]],
  ];
  cockpit.addLoft(cowlRings, [COL_SLATE, colDash], 0.50, 0, true, false);
  cockpit.addQuad(
    [-0.05, 0.46, -5.5], [0.05, 0.46, -5.5],
    [0.07, 0.618, -3.65], [-0.07, 0.618, -3.65],
    COL_ACCENT, 0.5,
  );

  // Sculpted dark matte glare shield & raised HUD housing
  cockpit.addBox(0, 0.66, -3.12, 1.58, 0.09, 0.44, colDash, 0.24);
  cockpit.addBox(0, 0.71, -3.02, 1.48, 0.024, 0.12, colTrim, 0.35);

  // Side cockpit console sills
  cockpit.addBox(-0.84, 0.42, -2.55, 0.18, 0.46, 1.55, colDash, 0.25);
  cockpit.addBox(0.84, 0.42, -2.55, 0.18, 0.46, 1.55, colDash, 0.25);

  // Sleek angled fighter canopy arch framing outer edges
  cockpit.addStrut([-0.82, 0.66, -2.85], [-0.58, 1.44, -2.92], 0.028, colStrut, 0.5);
  cockpit.addStrut([0.82, 0.66, -2.85], [0.58, 1.44, -2.92], 0.028, colStrut, 0.5);
  cockpit.addStrut([-0.58, 1.44, -2.92], [0.58, 1.44, -2.92], 0.025, colStrut, 0.5);
  cockpit.addStrut([-0.82, 0.66, -2.85], [-0.84, 0.74, -2.25], 0.022, colStrut, 0.45);
  cockpit.addStrut([0.82, 0.66, -2.85], [0.84, 0.74, -2.25], 0.022, colStrut, 0.45);

  // Slim metallic angled holographic HUD combiner frame mounted cleanly around the entire collimated HUD!
  cockpit.addBox(0, 0.72, -3.04, 0.44, 0.04, 0.14, [0.09, 0.13, 0.16], 0.55);
  cockpit.addBox(0, 0.745, -3.04, 0.36, 0.012, 0.07, [0.16, 1.0, 0.48], 0.3, 1.6);
  // Ultra-slim diagonal metallic side brackets framing the combiner pane without obstructing the pitch ladder
  cockpit.addStrut([-0.33, 0.74, -3.02], [-0.31, 1.29, -2.86], 0.0055, [0.18, 0.28, 0.22], 0.55);
  cockpit.addStrut([0.33, 0.74, -3.02], [0.31, 1.29, -2.86], 0.0055, [0.18, 0.28, 0.22], 0.55);
  cockpit.addStrut([-0.31, 1.29, -2.86], [0.31, 1.29, -2.86], 0.0038, [0.18, 0.62, 0.36], 0.4, 0.25);

  // Glowing military green & amber master caution annunciator bars on glare shield corners
  cockpit.addBox(-0.54, 0.72, -2.99, 0.22, 0.024, 0.03, [0.18, 1.0, 0.46], 0.2, 2.2);
  cockpit.addBox(0.54, 0.72, -2.99, 0.22, 0.024, 0.03, [1.0, 0.68, 0.08], 0.2, 2.2);

  // Translucent green-tinted holographic HUD combiner glass pane (rendered softly blended!)
  const glass = new MeshBuilder(1.0);
  glass.addQuad(
    [-0.325, 0.745, -3.02],
    [0.325, 0.745, -3.02],
    [0.305, 1.285, -2.86],
    [-0.305, 1.285, -2.86],
    [0.16, 0.96, 0.48],
    0.9,
    0.85,
  );

  return { cockpit: cockpit.build(), cockpitGlass: glass.build() };
}

export function buildAllAircraftMeshes() {
  const { cockpit, cockpitGlass } = buildFighterCockpit();
  return {
    jets: {
      kf21: buildKF21(),
      vx14: buildVX14(),
      a12: buildA12(),
    },
    cockpit,
    cockpitGlass,
  };
}
