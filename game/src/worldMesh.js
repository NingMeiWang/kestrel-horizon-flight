// Procedural 3D world meshes: alpine fjord terrain, lit runways, towers, target rings, and contrails.

import { AIRFIELDS, WORLD } from './config.js';
import { degToRad, v3Add, v3Cross, v3Norm, v3Scale, v3Sub } from './math3d.js';
import { sampleTerrainColor, sampleTerrainHeight, sampleTerrainNormal } from './terrain.js';
import { MeshBuilder } from './aircraftMesh.js';

export function buildTerrainMesh(gridResolution = 230) {
  const N = gridResolution;
  const size = WORLD.size;
  const half = size * 0.5;
  const step = size / N;

  const verts = new Float32Array((N + 1) * (N + 1) * 11);
  for (let iz = 0; iz <= N; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= N; ix++) {
      const x = -half + ix * step;
      const idx = iz * (N + 1) + ix;
      const h = sampleTerrainHeight(x, z);
      const n = sampleTerrainNormal(x, z);
      const col = sampleTerrainColor(x, z, h, n);
      const o = idx * 11;
      verts[o + 0] = x;
      verts[o + 1] = h;
      verts[o + 2] = z;
      verts[o + 3] = n[0];
      verts[o + 4] = n[1];
      verts[o + 5] = n[2];
      verts[o + 6] = col[0];
      verts[o + 7] = col[1];
      verts[o + 8] = col[2];
      verts[o + 9] = h > 280 ? 0.34 : 0.05;
      verts[o + 10] = 0;
    }
  }

  const indices = new Uint32Array(N * N * 6);
  let ptr = 0;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const a = iz * (N + 1) + ix;
      const b = a + 1;
      const c = a + (N + 1);
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  return { verts, indices };
}

function airfieldToWorld(field, along, yOff, across) {
  const rad = degToRad(field.headingDeg);
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const rx = Math.cos(rad), rz = Math.sin(rad);
  return [
    field.x + along * fx + across * rx,
    field.elevation + yOff,
    field.z + along * fz + across * rz,
  ];
}

function addOrientedQuad(mb, field, a0, a1, c0, c1, yOff, color, gloss = 0.15, emissive = 0) {
  const p0 = airfieldToWorld(field, a0, yOff, c0);
  const p1 = airfieldToWorld(field, a1, yOff, c0);
  const p2 = airfieldToWorld(field, a1, yOff, c1);
  const p3 = airfieldToWorld(field, a0, yOff, c1);
  mb.addQuad(p0, p3, p2, p1, color, gloss, emissive);
}

function addOrientedBox(mb, field, along, yBase, across, lenA, height, widC, color, gloss = 0.25, emissive = 0) {
  const ha = lenA * 0.5, hc = widC * 0.5;
  const b0 = airfieldToWorld(field, along - ha, yBase, across - hc);
  const b1 = airfieldToWorld(field, along + ha, yBase, across - hc);
  const b2 = airfieldToWorld(field, along + ha, yBase, across + hc);
  const b3 = airfieldToWorld(field, along - ha, yBase, across + hc);
  const t0 = airfieldToWorld(field, along - ha, yBase + height, across - hc);
  const t1 = airfieldToWorld(field, along + ha, yBase + height, across - hc);
  const t2 = airfieldToWorld(field, along + ha, yBase + height, across + hc);
  const t3 = airfieldToWorld(field, along - ha, yBase + height, across + hc);

  mb.addQuad(t0, t3, t2, t1, color, gloss, emissive);
  mb.addQuad(b0, b1, t1, t0, color, gloss, emissive);
  mb.addQuad(b2, b3, t3, t2, color, gloss, emissive);
  mb.addQuad(b1, b2, t2, t1, color, gloss, emissive);
  mb.addQuad(b3, b0, t0, t3, color, gloss, emissive);
}

export function buildAirfieldsMesh() {
  const mb = new MeshBuilder();
  const ASPHALT = [0.14, 0.15, 0.17];
  const SHOULDER = [0.21, 0.22, 0.24];
  const PAINT_WHITE = [0.95, 0.96, 0.96];
  const PAINT_YELLOW = [0.96, 0.78, 0.18];
  const EDGE_LIGHT = [1.0, 0.91, 0.62];
  const THRESH_GREEN = [0.18, 1.0, 0.48];
  const THRESH_RED = [1.0, 0.22, 0.18];
  const TAXI_BLUE = [0.24, 0.68, 1.0];
  const HANGAR_WALL = [0.72, 0.75, 0.78];
  const HANGAR_ROOF = [0.18, 0.27, 0.38];
  const TOWER_GLASS = [0.28, 0.72, 0.92];
  const BEACON_AMBER = [1.0, 0.68, 0.18];

  for (const f of AIRFIELDS) {
    const halfL = f.length * 0.5;
    const halfW = f.width * 0.5;

    // Shoulder + main weathered asphalt runway
    addOrientedQuad(mb, f, -halfL - 22, halfL + 22, -halfW - 9, halfW + 9, 0.14, SHOULDER, 0.12);
    addOrientedQuad(mb, f, -halfL, halfL, -halfW, halfW, 0.24, ASPHALT, 0.18);

    // Parallel taxiway & connectors
    addOrientedQuad(mb, f, -halfL + 60, halfL - 60, halfW + 34, halfW + 52, 0.22, ASPHALT, 0.15);
    for (const cx of [-halfL + 110, 0, halfL - 110]) {
      addOrientedQuad(mb, f, cx - 14, cx + 14, halfW, halfW + 38, 0.22, ASPHALT, 0.15);
    }
    addOrientedQuad(mb, f, -halfL + 75, halfL - 75, halfW + 42.3, halfW + 43.7, 0.28, PAINT_YELLOW, 0.2);

    // Runway white border lines & centerline dashes
    addOrientedQuad(mb, f, -halfL + 4, halfL - 4, -halfW + 1.4, -halfW + 3.2, 0.30, PAINT_WHITE, 0.2);
    addOrientedQuad(mb, f, -halfL + 4, halfL - 4, halfW - 3.2, halfW - 1.4, 0.30, PAINT_WHITE, 0.2);
    for (let a = -halfL + 75; a < halfL - 75; a += 52) {
      addOrientedQuad(mb, f, a, a + 28, -1.2, 1.2, 0.30, PAINT_WHITE, 0.2);
    }

    // Piano-key threshold markings & aiming point blocks at both ends
    for (const endSign of [-1, 1]) {
      const baseA = endSign < 0 ? -halfL + 14 : halfL - 48;
      for (let k = -4; k <= 4; k++) {
        if (k === 0) continue;
        const c = k * 4.6;
        addOrientedQuad(mb, f, baseA, baseA + 34, c - 1.4, c + 1.4, 0.31, PAINT_WHITE, 0.2);
      }
      const aimA = endSign < 0 ? -halfL + 135 : halfL - 175;
      addOrientedQuad(mb, f, aimA, aimA + 42, -14, -8, 0.31, PAINT_WHITE, 0.2);
      addOrientedQuad(mb, f, aimA, aimA + 42, 8, 14, 0.31, PAINT_WHITE, 0.2);
    }

    // Glowing runway edge lights
    for (let a = -halfL; a <= halfL; a += 62) {
      addOrientedBox(mb, f, a, 0.25, -halfW - 3.6, 2.0, 1.8, 2.0, EDGE_LIGHT, 0.1, 2.4);
      addOrientedBox(mb, f, a, 0.25, halfW + 3.6, 2.0, 1.8, 2.0, EDGE_LIGHT, 0.1, 2.4);
    }

    // Green approach threshold bar & Red departure end bar
    for (let c = -halfW + 3; c <= halfW - 3; c += 7.2) {
      addOrientedBox(mb, f, -halfL - 2.5, 0.25, c, 2.2, 1.9, 2.2, THRESH_GREEN, 0.1, 2.6);
      addOrientedBox(mb, f, halfL + 2.5, 0.25, c, 2.2, 1.9, 2.2, THRESH_RED, 0.1, 2.4);
    }

    // Approach sequenced lead-in lights & 300m decision crossbar
    for (let d = 1; d <= 5; d++) {
      const a = -halfL - d * 46;
      addOrientedBox(mb, f, a, 0.25, 0, 2.8, 2.3, 2.8, [1.0, 0.96, 0.84], 0.1, 2.7);
      if (d === 3) {
        for (const s of [-18, -10, 10, 18]) {
          addOrientedBox(mb, f, a, 0.25, s, 2.4, 2.0, 2.4, [1.0, 0.96, 0.84], 0.1, 2.4);
        }
      }
    }

    // Blue taxiway edge beacons
    for (let a = -halfL + 80; a <= halfL - 80; a += 110) {
      addOrientedBox(mb, f, a, 0.25, halfW + 54, 1.5, 1.3, 1.5, TAXI_BLUE, 0.1, 2.0);
    }

    // Control Tower with glowing observation cab & beacon
    const towerA = -60;
    const towerC = halfW + 78;
    addOrientedBox(mb, f, towerA, 0, towerC, 16, 24, 16, HANGAR_WALL, 0.2);
    addOrientedBox(mb, f, towerA, 24, towerC, 22, 8.0, 22, TOWER_GLASS, 0.88, 0.65);
    addOrientedBox(mb, f, towerA, 32.0, towerC, 24, 2.5, 24, HANGAR_ROOF, 0.35);
    addOrientedBox(mb, f, towerA, 34.5, towerC, 3.4, 4.2, 3.4, BEACON_AMBER, 0.2, 2.7);

    // Alpine hangars with orange trim & lit hangar doors
    for (const ha of [-170, 85, 195]) {
      addOrientedBox(mb, f, ha, 0, halfW + 84, 52, 15, 36, HANGAR_WALL, 0.25);
      addOrientedBox(mb, f, ha, 15, halfW + 84, 54, 4.5, 38, HANGAR_ROOF, 0.35);
      addOrientedBox(mb, f, ha, 12.5, halfW + 65.8, 46, 1.6, 0.6, [0.96, 0.42, 0.12], 0.4);
      addOrientedBox(mb, f, ha, 1.2, halfW + 65.8, 26, 9.0, 0.5, [0.98, 0.84, 0.54], 0.1, 0.72);
    }

    // Perimeter pine trees for crisp altitude & speed scale cues
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      const a = Math.cos(ang) * (halfL + 105 + (i % 3) * 44);
      const c = Math.sin(ang) * (halfW + 135 + (i % 4) * 38);
      if (Math.abs(c) < halfW + 75) continue;
      const p = airfieldToWorld(f, a, 0, c);
      const gh = sampleTerrainHeight(p[0], p[2]);
      if (gh < 4) continue;
      const treeH = 15 + (i % 5) * 3.8;
      mb.addCylinderY(p[0], gh, gh + treeH * 0.3, p[2], 1.1, 0.8, 5, [0.28, 0.20, 0.14], 0.1);
      mb.addCylinderY(p[0], gh + treeH * 0.24, gh + treeH, p[2], 5.6, 0.3, 6, [0.11, 0.25, 0.14], 0.12);
    }
  }

  return mb.build();
}

// Sleek illuminated aerial target ring gate (cleaner, thinner, aviation-holo aesthetic).
export function buildRingGateMesh() {
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  const segs = 32;
  const tubeR = 0.044;

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const rIn = 1.0 - tubeR;
    const rOut = 1.0 + tubeR;
    const zF = 0.065, zB = -0.065;
    const accent = i % 4 === 0 ? [1.0, 0.72, 0.18] : [0.16, 0.92, 1.0];

    solid.addQuad([c0 * rIn, s0 * rIn, zF], [c0 * rOut, s0 * rOut, zF], [c1 * rOut, s1 * rOut, zF], [c1 * rIn, s1 * rIn, zF], accent, 0.4, 1.75);
    solid.addQuad([c1 * rIn, s1 * rIn, zB], [c1 * rOut, s1 * rOut, zB], [c0 * rOut, s0 * rOut, zB], [c0 * rIn, s0 * rIn, zB], accent, 0.4, 1.75);
    solid.addQuad([c0 * rOut, s0 * rOut, zB], [c1 * rOut, s1 * rOut, zB], [c1 * rOut, s1 * rOut, zF], [c0 * rOut, s0 * rOut, zF], [0.18, 0.25, 0.35], 0.6, 0.2);
    solid.addQuad([c1 * rIn, s1 * rIn, zB], [c0 * rIn, s0 * rIn, zB], [c0 * rIn, s0 * rIn, zF], [c1 * rIn, s1 * rIn, zF], [0.48, 0.98, 1.0], 0.3, 2.2);

    const gIn = 0.88;
    const gOut = 1.12;
    glow.addQuad([c0 * gIn, s0 * gIn, 0], [c0 * gOut, s0 * gOut, 0], [c1 * gOut, s1 * gOut, 0], [c1 * gIn, s1 * gIn, 0], [0.24, 0.94, 1.0], 0, 1.15);
  }

  // Four crisp gold cardinal pylon brackets around ring perimeter
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const cx = Math.cos(a) * 1.11;
    const cy = Math.sin(a) * 1.11;
    const w = k % 2 === 0 ? 0.11 : 0.24;
    const h = k % 2 === 0 ? 0.24 : 0.11;
    solid.addBox(cx, cy, 0, w, h, 0.18, [1.0, 0.62, 0.14], 0.4, 2.0);
  }

  return { solid: solid.build(), glow: glow.build() };
}

export function buildUnitLampMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0, 0, 1, 1, 1, [1, 1, 1], 0.1, 2.6);
  return mb.build();
}

export function computePapiLamps(field, aircraftPos) {
  const rad = degToRad(field.headingDeg);
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const rx = Math.cos(rad), rz = Math.sin(rad);

  const aimAlong = -field.length * 0.5 + 155;
  const aimX = field.x + aimAlong * fx;
  const aimZ = field.z + aimAlong * fz;
  const dx = aircraftPos[0] - aimX;
  const dz = aircraftPos[2] - aimZ;
  const distAhead = Math.max(10, -(dx * fx + dz * fz));
  const altAbove = Math.max(0, aircraftPos[1] - field.elevation);
  const glideAngleDeg = (Math.atan2(altAbove, distAhead) * 180) / Math.PI;

  const thresholds = [2.5, 2.83, 3.17, 3.5];
  const lamps = [];
  for (let i = 0; i < 4; i++) {
    const across = -field.width * 0.5 - 16 - i * 8.5;
    const isWhite = glideAngleDeg > thresholds[i];
    lamps.push({
      pos: [
        field.x + aimAlong * fx + across * rx,
        field.elevation + 2.2,
        field.z + aimAlong * fz + across * rz,
      ],
      color: isWhite ? [1.0, 0.98, 0.92] : [1.0, 0.16, 0.14],
    });
  }
  return { lamps, glideAngleDeg };
}

// Delicate wispy wingtip vapor contrail ribbon (subtle transparency fading cleanly behind wingtips).
export function buildTrailVertices(points, width = 0.24) {
  if (points.length < 2) return new Float32Array(0);
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const t0 = i / points.length;
    const t1 = (i + 1) / points.length;
    // Fade in gently near wingtip and fade out smoothly along tail
    const a0 = Math.sin(t0 * Math.PI) * 0.34;
    const a1 = Math.sin(t1 * Math.PI) * 0.34;
    const dir = v3Norm(v3Sub(p1, p0));
    const side = v3Norm(v3Cross(dir, [0, 1, 0]));
    const w0 = width * (1.75 - t0 * 1.15);
    const w1 = width * (1.75 - t1 * 1.15);

    const l0 = v3Sub(p0, v3Scale(side, w0));
    const r0 = v3Add(p0, v3Scale(side, w0));
    const l1 = v3Sub(p1, v3Scale(side, w1));
    const r1 = v3Add(p1, v3Scale(side, w1));

    out.push(
      l0[0], l0[1], l0[2], a0,
      r0[0], r0[1], r0[2], a0,
      r1[0], r1[1], r1[2], a1,
      l0[0], l0[1], l0[2], a0,
      r1[0], r1[1], r1[2], a1,
      l1[0], l1[1], l1[2], a1,
    );
  }
  return new Float32Array(out);
}
