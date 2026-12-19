// Procedural multi-part 3D geometry for the Kestrel-7X twin-tail jet and its 3D cockpit interior.
// Vertex layout: [px, py, pz, nx, ny, nz, r, g, b, gloss, emissive] (11 floats per vertex).

import { v3Cross, v3Norm, v3Sub } from './math3d.js';

export const VERTEX_STRIDE = 11;

export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  addTri(a, b, c, color, gloss = 0.25, emissive = 0) {
    const ab = v3Sub(b, a);
    const ac = v3Sub(c, a);
    const n = v3Norm(v3Cross(ab, ac));
    this.pushVert(a, n, color, gloss, emissive);
    this.pushVert(b, n, color, gloss, emissive);
    this.pushVert(c, n, color, gloss, emissive);
  }

  addQuad(a, b, c, d, color, gloss = 0.25, emissive = 0) {
    this.addTri(a, b, c, color, gloss, emissive);
    this.addTri(a, c, d, color, gloss, emissive);
  }

  pushVert(p, n, col, gloss, emissive) {
    this.data.push(
      p[0], p[1], p[2],
      n[0], n[1], n[2],
      col[0], col[1], col[2],
      gloss, emissive,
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

  // Extruded strut beam between two 3D points p0 and p1 with square cross-section thickness `r`.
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

  addWingPanel(rootLE, rootTE, tipLE, tipTE, thickRoot, thickTip, colorTop, colorBot, gloss = 0.45) {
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

const COL_PEARL = [0.93, 0.95, 0.97];
const COL_SLATE = [0.15, 0.22, 0.33];
const COL_ORANGE = [0.97, 0.40, 0.11];
const COL_DARK = [0.12, 0.14, 0.19];
const COL_NOZZLE = [0.22, 0.24, 0.29];
const COL_CANOPY = [0.18, 0.44, 0.64];
const COL_RED_GLOW = [1.0, 0.18, 0.14];
const COL_GREEN_GLOW = [0.18, 1.0, 0.44];
const COL_WHITE_GLOW = [1.0, 0.98, 0.92];

function fuselageRing(z, rx, ryTop, ryBot, yOff = 0, sides = 10) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ry = sa >= 0 ? ryTop : ryBot;
    pts.push([ca * rx, yOff + sa * ry, z]);
  }
  return pts;
}

export function buildAircraftMeshes() {
  const body = new MeshBuilder();

  const fuseRings = [
    fuselageRing(-7.35, 0.04, 0.04, 0.04, -0.10, 10),
    fuselageRing(-5.85, 0.44, 0.38, 0.34, -0.06, 10),
    fuselageRing(-4.10, 0.72, 0.64, 0.54, 0.02, 10),
    fuselageRing(-2.05, 0.88, 0.78, 0.64, 0.06, 10),
    fuselageRing(0.50, 0.94, 0.76, 0.62, 0.06, 10),
    fuselageRing(3.15, 0.86, 0.66, 0.54, 0.05, 10),
    fuselageRing(5.15, 0.68, 0.48, 0.42, 0.04, 10),
  ];
  const fuseCols = [COL_DARK, COL_ORANGE, COL_PEARL, COL_PEARL, COL_PEARL, COL_SLATE];
  body.addLoft(fuseRings, fuseCols, 0.58, 0, true, true);

  // Dorsal spine & high-contrast racing stripe
  body.addBox(0, 0.78, 0.9, 0.44, 0.32, 4.9, COL_SLATE, 0.52);
  body.addBox(0, 0.95, 0.95, 0.16, 0.05, 4.7, COL_ORANGE, 0.62);

  // Twin side air intakes with orange accent strips
  for (const s of [-1, 1]) {
    body.addBox(s * 0.98, -0.05, -0.95, 0.48, 0.58, 3.2, COL_SLATE, 0.50);
    body.addBox(s * 1.00, -0.05, -2.56, 0.42, 0.48, 0.08, COL_DARK, 0.2);
    body.addBox(s * 1.18, 0.20, -0.95, 0.08, 0.12, 2.9, COL_ORANGE, 0.58);
  }

  // Swept main wings + orange outer panels + vertical winglets + underwing sensor pods
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.88, -0.06, -1.35],
      [s * 0.88, -0.06, 2.35],
      [s * 4.45, -0.02, 0.55],
      [s * 4.45, -0.02, 2.55],
      0.34,
      0.20,
      COL_PEARL,
      COL_SLATE,
      0.58,
    );
    body.addWingPanel(
      [s * 4.45, -0.02, 0.55],
      [s * 4.45, -0.02, 2.55],
      [s * 6.45, 0.04, 1.38],
      [s * 6.45, 0.04, 2.62],
      0.20,
      0.12,
      COL_ORANGE,
      COL_SLATE,
      0.60,
    );
    body.addWingPanel(
      [s * 6.42, 0.04, 1.42],
      [s * 6.42, 0.04, 2.60],
      [s * 6.68, 0.92, 2.15],
      [s * 6.68, 0.92, 2.84],
      0.10,
      0.06,
      COL_ORANGE,
      COL_SLATE,
      0.62,
    );
    body.addBox(s * 2.65, -0.34, 0.72, 0.14, 0.34, 1.85, COL_DARK, 0.35);
    body.addCylinderZ(s * 2.65, -0.54, -0.45, 1.65, 0.13, 0.10, 8, COL_PEARL, 0.45);
  }

  // Swept horizontal stabilizers
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.62, 0.08, 3.35],
      [s * 0.62, 0.08, 5.10],
      [s * 2.85, 0.14, 4.35],
      [s * 2.85, 0.14, 5.38],
      0.16,
      0.09,
      COL_SLATE,
      COL_DARK,
      0.52,
    );
  }

  // Twin canted vertical tail fins with high-vis orange tips
  for (const s of [-1, 1]) {
    body.addWingPanel(
      [s * 0.64, 0.34, 2.65],
      [s * 0.64, 0.34, 5.05],
      [s * 1.48, 2.28, 4.20],
      [s * 1.48, 2.28, 5.45],
      0.18,
      0.09,
      COL_SLATE,
      COL_SLATE,
      0.58,
    );
    body.addWingPanel(
      [s * 1.32, 1.92, 3.92],
      [s * 1.32, 1.92, 5.36],
      [s * 1.54, 2.42, 4.34],
      [s * 1.54, 2.42, 5.50],
      0.10,
      0.07,
      COL_ORANGE,
      COL_ORANGE,
      0.62,
    );
  }

  // Reflective bubble canopy
  const canopyRings = [
    fuselageRing(-4.15, 0.38, 0.24, 0.02, 0.46, 8),
    fuselageRing(-3.05, 0.56, 0.66, 0.04, 0.54, 8),
    fuselageRing(-1.65, 0.54, 0.62, 0.04, 0.58, 8),
    fuselageRing(-0.45, 0.36, 0.28, 0.02, 0.66, 8),
  ];
  body.addLoft(canopyRings, COL_CANOPY, 0.96, 0.14, true, true);
  body.addBox(0, 1.05, -2.55, 0.96, 0.08, 0.10, COL_DARK, 0.4);

  // Twin jet exhaust nozzles + hot inner core
  for (const s of [-1, 1]) {
    body.addCylinderZ(s * 0.44, 0.04, 4.95, 5.78, 0.40, 0.31, 12, COL_NOZZLE, 0.72, 0, true, true);
    body.addCylinderZ(s * 0.44, 0.04, 5.65, 5.80, 0.25, 0.22, 10, [1.0, 0.52, 0.14], 0.2, 1.8, false, true);
  }

  // Bright nav & strobe lights
  body.addBox(-6.52, 0.12, 1.50, 0.28, 0.18, 0.32, COL_RED_GLOW, 0.2, 2.5);
  body.addBox(6.52, 0.12, 1.50, 0.28, 0.18, 0.32, COL_GREEN_GLOW, 0.2, 2.5);
  body.addBox(-1.54, 2.44, 5.42, 0.16, 0.16, 0.20, COL_WHITE_GLOW, 0.2, 2.4);
  body.addBox(1.54, 2.44, 5.42, 0.16, 0.16, 0.20, COL_WHITE_GLOW, 0.2, 2.4);

  // Retractable tricycle landing gear
  const gear = new MeshBuilder();
  gear.addCylinderY(0, -1.55, -0.35, -4.3, 0.08, 0.08, 8, COL_PEARL, 0.5);
  gear.addBox(0, -1.62, -4.3, 0.24, 0.46, 0.46, COL_DARK, 0.2);
  gear.addBox(0, -1.10, -4.42, 0.20, 0.20, 0.12, [1.0, 0.96, 0.80], 0.3, 2.8);
  for (const s of [-1, 1]) {
    gear.addCylinderY(s * 1.65, -1.55, -0.20, 0.85, 0.10, 0.10, 8, COL_PEARL, 0.5);
    gear.addBox(s * 1.65, -1.62, 0.85, 0.32, 0.58, 0.58, COL_DARK, 0.2);
  }

  // Deployable flaps
  const flaps = new MeshBuilder();
  for (const s of [-1, 1]) {
    flaps.addBox(s * 2.45, -0.18, 2.45, 2.55, 0.08, 0.62, COL_ORANGE, 0.45);
  }

  // Sleek tapered twin afterburner plumes (proportionate, never overwhelming the frame!)
  const burnerOuter = new MeshBuilder();
  const burnerCore = new MeshBuilder();
  for (const s of [-1, 1]) {
    burnerOuter.addCylinderZ(s * 0.44, 0.04, 5.76, 8.25, 0.27, 0.015, 12, [1.0, 0.44, 0.10], 0, 1.9, true, false);
    burnerCore.addCylinderZ(s * 0.44, 0.04, 5.76, 7.35, 0.15, 0.01, 10, [0.70, 0.92, 1.0], 0, 2.4, true, false);
  }

  // Sleek Fighter-Style 3D Cockpit Interior (eye at [0, 1.08, -2.30])
  // Low sloped nose cowling & wide angled outer canopy struts keep the entire runway panoramic and unobstructed!
  const cockpit = new MeshBuilder();
  const colDash = [0.08, 0.10, 0.14];
  const colStrut = [0.14, 0.17, 0.23];
  const colTrim = [0.22, 0.27, 0.34];

  // Tapered sloped nose cowling dipping smoothly forward (well below sightline!)
  const cowlRings = [
    [[-0.22, 0.46, -5.6], [0.22, 0.46, -5.6], [0.26, 0.22, -5.6], [-0.26, 0.22, -5.6]],
    [[-0.58, 0.62, -3.7], [0.58, 0.62, -3.7], [0.66, 0.26, -3.7], [-0.66, 0.26, -3.7]],
    [[-0.78, 0.68, -3.1], [0.78, 0.68, -3.1], [0.84, 0.28, -3.1], [-0.84, 0.28, -3.1]],
  ];
  cockpit.addLoft(cowlRings, [COL_SLATE, colDash], 0.45, 0, true, false);
  // Orange nose centerline reference stripe on cowling
  cockpit.addQuad(
    [-0.06, 0.48, -5.5], [0.06, 0.48, -5.5],
    [0.08, 0.635, -3.65], [-0.08, 0.635, -3.65],
    COL_ORANGE, 0.5,
  );

  // Curved anti-glare instrument coaming lip
  cockpit.addBox(0, 0.67, -3.12, 1.56, 0.08, 0.42, colDash, 0.28);
  cockpit.addBox(0, 0.71, -3.02, 1.48, 0.025, 0.12, colTrim, 0.35);

  // Side cockpit sills hugging far left/right
  cockpit.addBox(-0.82, 0.42, -2.55, 0.18, 0.46, 1.55, colDash, 0.25);
  cockpit.addBox(0.82, 0.42, -2.55, 0.18, 0.46, 1.55, colDash, 0.25);

  // Sleek angled fighter canopy arch struts along outer periphery (diagonal & aerodynamic!)
  cockpit.addStrut([-0.82, 0.66, -2.85], [-0.58, 1.42, -2.92], 0.028, colStrut, 0.5);
  cockpit.addStrut([0.82, 0.66, -2.85], [0.58, 1.42, -2.92], 0.028, colStrut, 0.5);
  cockpit.addStrut([-0.58, 1.42, -2.92], [0.58, 1.42, -2.92], 0.026, colStrut, 0.5);
  // Subtle lower diagonal side bracing bars
  cockpit.addStrut([-0.82, 0.66, -2.85], [-0.84, 0.74, -2.25], 0.024, colStrut, 0.45);
  cockpit.addStrut([0.82, 0.66, -2.85], [0.84, 0.74, -2.25], 0.024, colStrut, 0.45);

  // Subtle low-profile HUD projector lens base on glare shield (no thick vertical pillars blocking view!)
  cockpit.addBox(0, 0.73, -3.04, 0.34, 0.045, 0.14, [0.10, 0.16, 0.20], 0.55);
  cockpit.addBox(0, 0.755, -3.04, 0.26, 0.015, 0.08, [0.16, 0.92, 0.72], 0.3, 1.6);

  // Illuminated avionics master status LEDs on left & right glare shield corners
  cockpit.addBox(-0.52, 0.72, -3.00, 0.22, 0.022, 0.03, [0.22, 0.96, 0.58], 0.2, 2.0);
  cockpit.addBox(0.52, 0.72, -3.00, 0.22, 0.022, 0.03, [1.0, 0.72, 0.20], 0.2, 2.0);

  return {
    body: body.build(),
    gear: gear.build(),
    flaps: flaps.build(),
    burnerOuter: burnerOuter.build(),
    burnerCore: burnerCore.build(),
    cockpit: cockpit.build(),
  };
}
