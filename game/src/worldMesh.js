// Procedural 3D world meshes: textured alpine fjord terrain, upgraded coastal fighter airbases,
// landable Aircraft Carrier CVN-09 Solstice, Storm Fjord Suspension Bridge, target gates, and contrails.

import { AIRFIELDS, BRIDGE, CARRIER, WORLD } from './config.js';
import { degToRad, v3Add, v3Cross, v3Norm, v3Scale, v3Sub } from './math3d.js';
import { sampleTerrainColor, sampleTerrainHeight, sampleTerrainNormal } from './terrain.js';
import { MeshBuilder, VERTEX_STRIDE } from './aircraftMesh.js';

export function buildTerrainMesh(gridResolution = 232) {
  const N = gridResolution;
  const size = WORLD.size;
  const half = size * 0.5;
  const step = size / N;

  const verts = new Float32Array((N + 1) * (N + 1) * VERTEX_STRIDE);
  for (let iz = 0; iz <= N; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= N; ix++) {
      const x = -half + ix * step;
      const idx = iz * (N + 1) + ix;
      const h = sampleTerrainHeight(x, z);
      const n = sampleTerrainNormal(x, z);
      const col = sampleTerrainColor(x, z, h, n);
      const o = idx * VERTEX_STRIDE;
      verts[o + 0] = x;
      verts[o + 1] = h;
      verts[o + 2] = z;
      verts[o + 3] = n[0];
      verts[o + 4] = n[1];
      verts[o + 5] = n[2];
      verts[o + 6] = col[0];
      verts[o + 7] = col[1];
      verts[o + 8] = col[2];
      verts[o + 9] = h > 275 ? 0.34 : 0.06;
      verts[o + 10] = 0;
      verts[o + 11] = x / 210;
      verts[o + 12] = z / 210;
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

function localToWorld(origin, along, yOff, across) {
  const rad = degToRad(origin.headingDeg);
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const rx = Math.cos(rad), rz = Math.sin(rad);
  return [
    origin.x + along * fx + across * rx,
    (origin.elevation ?? 0) + yOff,
    origin.z + along * fz + across * rz,
  ];
}

function addOrientedQuad(mb, origin, a0, a1, c0, c1, yOff, color, gloss = 0.15, emissive = 0, uvTile = 0.04) {
  const p0 = localToWorld(origin, a0, yOff, c0);
  const p1 = localToWorld(origin, a1, yOff, c0);
  const p2 = localToWorld(origin, a1, yOff, c1);
  const p3 = localToWorld(origin, a0, yOff, c1);
  const uvs = [
    [c0 * uvTile, a0 * uvTile],
    [c1 * uvTile, a0 * uvTile],
    [c1 * uvTile, a1 * uvTile],
    [c0 * uvTile, a1 * uvTile],
  ];
  mb.addQuad(p0, p3, p2, p1, color, gloss, emissive, uvs);
}

function addOrientedBox(mb, origin, along, yBase, across, lenA, height, widC, color, gloss = 0.25, emissive = 0) {
  const ha = lenA * 0.5, hc = widC * 0.5;
  const b0 = localToWorld(origin, along - ha, yBase, across - hc);
  const b1 = localToWorld(origin, along + ha, yBase, across - hc);
  const b2 = localToWorld(origin, along + ha, yBase, across + hc);
  const b3 = localToWorld(origin, along - ha, yBase, across + hc);
  const t0 = localToWorld(origin, along - ha, yBase + height, across - hc);
  const t1 = localToWorld(origin, along + ha, yBase + height, across - hc);
  const t2 = localToWorld(origin, along + ha, yBase + height, across + hc);
  const t3 = localToWorld(origin, along - ha, yBase + height, across + hc);

  mb.addQuad(t0, t3, t2, t1, color, gloss, emissive);
  mb.addQuad(b0, b1, t1, t0, color, gloss, emissive);
  mb.addQuad(b2, b3, t3, t2, color, gloss, emissive);
  mb.addQuad(b1, b2, t2, t1, color, gloss, emissive);
  mb.addQuad(b3, b0, t0, t3, color, gloss, emissive);
}

// Upgraded Coastal Fighter Airbases: weathered asphalt runways, blast deflectors, arched HAS shelters,
// fuel depots, radar pedestal, control towers, and coastal lighthouse!
export function buildAirfieldsMesh() {
  const deckMb = new MeshBuilder(0.05);
  const propsMb = new MeshBuilder(0.08);

  const ASPHALT = [0.16, 0.17, 0.19];
  const SHOULDER = [0.24, 0.25, 0.26];
  const PAINT_WHITE = [0.95, 0.96, 0.96];
  const PAINT_YELLOW = [0.96, 0.78, 0.18];
  const EDGE_LIGHT = [1.0, 0.92, 0.62];
  const THRESH_GREEN = [0.18, 1.0, 0.48];
  const THRESH_RED = [1.0, 0.22, 0.18];
  const TAXI_BLUE = [0.22, 0.68, 1.0];
  const HANGAR_WALL = [0.68, 0.72, 0.75];
  const HANGAR_ROOF = [0.19, 0.26, 0.35];
  const CONCRETE = [0.56, 0.58, 0.60];
  const TOWER_GLASS = [0.24, 0.78, 0.88];
  const BEACON_AMBER = [1.0, 0.68, 0.16];

  for (const f of AIRFIELDS) {
    const halfL = f.length * 0.5;
    const halfW = f.width * 0.5;

    // Textured asphalt deck + gravel shoulders + parallel taxiway (rendered with runway texture!)
    addOrientedQuad(deckMb, f, -halfL - 22, halfL + 22, -halfW - 9, halfW + 9, 0.14, SHOULDER, 0.12, 0, 0.025);
    addOrientedQuad(deckMb, f, -halfL, halfL, -halfW, halfW, 0.24, ASPHALT, 0.20, 0, 0.032);
    addOrientedQuad(deckMb, f, -halfL + 60, halfL - 60, halfW + 34, halfW + 52, 0.22, ASPHALT, 0.16, 0, 0.032);
    for (const cx of [-halfL + 110, 0, halfL - 110]) {
      addOrientedQuad(deckMb, f, cx - 14, cx + 14, halfW, halfW + 38, 0.22, ASPHALT, 0.16, 0, 0.032);
    }

    // Crisp painted markings & lights (rendered crisp un-gritted)
    addOrientedQuad(propsMb, f, -halfL + 75, halfL - 75, halfW + 42.3, halfW + 43.7, 0.28, PAINT_YELLOW, 0.2);
    addOrientedQuad(propsMb, f, -halfL + 4, halfL - 4, -halfW + 1.4, -halfW + 3.2, 0.30, PAINT_WHITE, 0.2);
    addOrientedQuad(propsMb, f, -halfL + 4, halfL - 4, halfW - 3.2, halfW - 1.4, 0.30, PAINT_WHITE, 0.2);
    for (let a = -halfL + 75; a < halfL - 75; a += 52) {
      addOrientedQuad(propsMb, f, a, a + 28, -1.2, 1.2, 0.30, PAINT_WHITE, 0.2);
    }

    for (const endSign of [-1, 1]) {
      const baseA = endSign < 0 ? -halfL + 14 : halfL - 48;
      for (let k = -4; k <= 4; k++) {
        if (k === 0) continue;
        const c = k * 4.6;
        addOrientedQuad(propsMb, f, baseA, baseA + 34, c - 1.4, c + 1.4, 0.31, PAINT_WHITE, 0.2);
      }
      const aimA = endSign < 0 ? -halfL + 135 : halfL - 175;
      addOrientedQuad(propsMb, f, aimA, aimA + 42, -14, -8, 0.31, PAINT_WHITE, 0.2);
      addOrientedQuad(propsMb, f, aimA, aimA + 42, 8, 14, 0.31, PAINT_WHITE, 0.2);
    }

    // Glowing runway edge, threshold, approach rabbit & taxiway lights
    for (let a = -halfL; a <= halfL; a += 62) {
      addOrientedBox(propsMb, f, a, 0.25, -halfW - 3.6, 2.0, 1.8, 2.0, EDGE_LIGHT, 0.1, 2.4);
      addOrientedBox(propsMb, f, a, 0.25, halfW + 3.6, 2.0, 1.8, 2.0, EDGE_LIGHT, 0.1, 2.4);
    }
    for (let c = -halfW + 3; c <= halfW - 3; c += 7.2) {
      addOrientedBox(propsMb, f, -halfL - 2.5, 0.25, c, 2.2, 1.9, 2.2, THRESH_GREEN, 0.1, 2.6);
      addOrientedBox(propsMb, f, halfL + 2.5, 0.25, c, 2.2, 1.9, 2.2, THRESH_RED, 0.1, 2.4);
    }
    for (let d = 1; d <= 5; d++) {
      const a = -halfL - d * 46;
      addOrientedBox(propsMb, f, a, 0.25, 0, 2.8, 2.3, 2.8, [1.0, 0.96, 0.84], 0.1, 2.7);
      if (d === 3) {
        for (const s of [-18, -10, 10, 18]) {
          addOrientedBox(propsMb, f, a, 0.25, s, 2.4, 2.0, 2.4, [1.0, 0.96, 0.84], 0.1, 2.4);
        }
      }
    }
    for (let a = -halfL + 80; a <= halfL - 80; a += 110) {
      addOrientedBox(propsMb, f, a, 0.25, halfW + 54, 1.5, 1.3, 1.5, TAXI_BLUE, 0.1, 2.0);
    }

    // Airbase Control Tower + Air-Search Radar Dish Mast
    const towerA = -60;
    const towerC = halfW + 78;
    addOrientedBox(propsMb, f, towerA, 0, towerC, 16, 26, 16, HANGAR_WALL, 0.22);
    addOrientedBox(propsMb, f, towerA, 26, towerC, 22, 8.0, 22, TOWER_GLASS, 0.88, 0.65);
    addOrientedBox(propsMb, f, towerA, 34.0, towerC, 24, 2.5, 24, HANGAR_ROOF, 0.35);
    addOrientedBox(propsMb, f, towerA, 36.5, towerC, 3.4, 4.4, 3.4, BEACON_AMBER, 0.2, 2.8);

    // Dedicated Military Radar Dome & Lattice Mast
    const radPos = localToWorld(f, -15, 0, halfW + 96);
    propsMb.addCylinderY(radPos[0], radPos[1], radPos[1] + 18, radPos[2], 3.2, 2.2, 8, CONCRETE, 0.25);
    propsMb.addCylinderY(radPos[0], radPos[1] + 18, radPos[1] + 25, radPos[2], 6.4, 5.2, 10, [0.90, 0.92, 0.94], 0.4);
    propsMb.addBox(radPos[0], radPos[1] + 26.5, radPos[2], 1.8, 2.4, 1.8, THRESH_RED, 0.2, 2.6);

    // Hardened Fighter Hangars + Arched Concrete Aircraft Shelters (HAS)
    for (const ha of [-185, 85, 205]) {
      addOrientedBox(propsMb, f, ha, 0, halfW + 84, 52, 15, 36, HANGAR_WALL, 0.25);
      addOrientedBox(propsMb, f, ha, 15, halfW + 84, 54, 4.5, 38, HANGAR_ROOF, 0.35);
      addOrientedBox(propsMb, f, ha, 12.5, halfW + 65.8, 46, 1.6, 0.6, [0.96, 0.42, 0.12], 0.4);
      addOrientedBox(propsMb, f, ha, 1.2, halfW + 65.8, 26, 9.0, 0.5, [0.98, 0.84, 0.54], 0.1, 0.72);
    }

    // Twin cylindrical aviation JP-8 fuel tanks with yellow hazard rings
    for (const fa of [295, 325]) {
      const fp = localToWorld(f, fa, 0, halfW + 86);
      propsMb.addCylinderY(fp[0], fp[1], fp[1] + 13, fp[2], 10.5, 10.5, 12, [0.78, 0.80, 0.82], 0.38);
      propsMb.addCylinderY(fp[0], fp[1] + 10, fp[1] + 11.4, fp[2], 10.7, 10.7, 12, PAINT_YELLOW, 0.3);
    }

    // Perimeter Nordic pine clusters
    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2;
      const a = Math.cos(ang) * (halfL + 95 + (i % 4) * 42);
      const c = Math.sin(ang) * (halfW + 125 + (i % 4) * 36);
      if (Math.abs(c) < halfW + 76) continue;
      const p = localToWorld(f, a, 0, c);
      const gh = sampleTerrainHeight(p[0], p[2]);
      if (gh < 4) continue;
      const treeH = 15 + (i % 5) * 4.2;
      propsMb.addCylinderY(p[0], gh, gh + treeH * 0.28, p[2], 1.1, 0.8, 5, [0.27, 0.19, 0.13], 0.1);
      propsMb.addCylinderY(p[0], gh + treeH * 0.22, gh + treeH * 0.68, p[2], 6.2, 1.6, 6, [0.10, 0.23, 0.13], 0.12);
      propsMb.addCylinderY(p[0], gh + treeH * 0.52, gh + treeH, p[2], 4.4, 0.25, 6, [0.13, 0.28, 0.16], 0.12);
    }
  }

  // Coastal Lighthouse on the dramatic headland south-west of Kestrel Airbase
  const lhX = -680, lhZ = 420;
  const lhY = Math.max(8, sampleTerrainHeight(lhX, lhZ));
  propsMb.addCylinderY(lhX, lhY, lhY + 28, lhZ, 5.2, 3.4, 10, [0.92, 0.92, 0.90], 0.3);
  propsMb.addCylinderY(lhX, lhY + 12, lhY + 20, lhZ, 4.6, 4.1, 10, [0.85, 0.18, 0.14], 0.3);
  propsMb.addCylinderY(lhX, lhY + 28, lhY + 34, lhZ, 3.6, 3.6, 10, [1.0, 0.92, 0.62], 0.5, 2.8);
  propsMb.addCylinderY(lhX, lhY + 34, lhY + 39, lhZ, 4.0, 0.4, 10, [0.22, 0.26, 0.30], 0.4);

  return {
    deck: deckMb.build(),
    props: propsMb.build(),
  };
}

// Offshore Landable Aircraft Carrier CVN-09 SOLSTICE with angled deck, island superstructure, lights & ocean wake!
export function buildCarrierMesh() {
  const deckMb = new MeshBuilder(0.06);
  const hullMb = new MeshBuilder(0.08);
  const f = CARRIER;
  const halfL = f.length * 0.5;
  const halfW = f.width * 0.5;

  const HULL_GRAY = [0.26, 0.30, 0.35];
  const HULL_RED = [0.56, 0.15, 0.14];
  const DECK_DARK = [0.15, 0.17, 0.20];
  const FOUL_YELLOW = [0.98, 0.80, 0.18];
  const PAINT_WHITE = [0.95, 0.96, 0.97];
  const WAKE_FOAM = [0.84, 0.92, 0.96];
  const ISLAND_GLASS = [0.22, 0.80, 0.86];

  // Textured armored flight deck top
  addOrientedQuad(deckMb, f, -halfL, halfL, -halfW, halfW, 0.0, DECK_DARK, 0.24, 0, 0.045);

  // Armored naval hull tapering cleanly to waterline (yBase = -f.elevation .. 0)
  addOrientedBox(hullMb, f, 0, -f.elevation + 3.5, 0, f.length - 28, f.elevation - 3.5, f.width - 14, HULL_GRAY, 0.35);
  addOrientedBox(hullMb, f, 0, -f.elevation, 0, f.length - 36, 3.8, f.width - 18, HULL_RED, 0.28);
  // Bow flare & stern transom
  addOrientedBox(hullMb, f, halfL - 14, -7.5, 0, 28, 7.5, f.width - 22, HULL_GRAY, 0.35);
  addOrientedBox(hullMb, f, -halfL + 12, -8.5, 0, 24, 8.5, f.width - 16, HULL_GRAY, 0.35);

  // White ocean wake foam trailing behind the carrier stern!
  addOrientedQuad(hullMb, f, -halfL - 210, -halfL + 8, -22, 22, -f.elevation + 0.35, WAKE_FOAM, 0.08, 0.25);

  // Crisp deck foul lines, centerline stripe, and 4 arresting wires!
  addOrientedQuad(hullMb, f, -halfL + 10, halfL - 10, -halfW + 3, -halfW + 5.2, 0.12, FOUL_YELLOW, 0.2);
  addOrientedQuad(hullMb, f, -halfL + 10, halfL - 10, halfW - 14, halfW - 11.8, 0.12, FOUL_YELLOW, 0.2);
  for (let a = -halfL + 24; a < halfL - 24; a += 36) {
    addOrientedQuad(hullMb, f, a, a + 20, -4.5, -2.5, 0.14, PAINT_WHITE, 0.2);
  }
  // 4 steel arresting cables across landing zone
  for (let w = 0; w < 4; w++) {
    const wa = -halfL + 42 + w * 18;
    addOrientedQuad(hullMb, f, wa, wa + 1.4, -halfW + 6, halfW - 16, 0.16, [0.78, 0.80, 0.82], 0.65);
  }

  // Glowing perimeter flight-deck edge lights + optical landing "meatball" lights
  for (let a = -halfL + 10; a <= halfL - 10; a += 34) {
    addOrientedBox(hullMb, f, a, 0.15, -halfW + 1.2, 1.8, 1.4, 1.8, [1.0, 0.88, 0.42], 0.1, 2.5);
    addOrientedBox(hullMb, f, a, 0.15, halfW - 1.2, 1.8, 1.4, 1.8, [1.0, 0.88, 0.42], 0.1, 2.5);
  }
  // Stern green threshold bar
  for (let c = -halfW + 6; c <= halfW - 16; c += 8) {
    addOrientedBox(hullMb, f, -halfL + 1.5, 0.15, c, 2.0, 1.6, 2.0, [0.18, 1.0, 0.48], 0.1, 2.6);
  }
  // Optical Landing System (Fresnel lens green datum + amber meatball) on port side
  addOrientedBox(hullMb, f, -halfL + 75, 1.2, -halfW + 2.5, 2.2, 3.8, 4.8, [0.18, 1.0, 0.48], 0.2, 2.7);
  addOrientedBox(hullMb, f, -halfL + 75, 2.8, -halfW + 2.5, 2.4, 1.6, 1.8, [1.0, 0.68, 0.12], 0.2, 2.8);

  // Starboard armored Island Superstructure + Bridge Windows + Radar Mast
  const islC = halfW - 8.5;
  addOrientedBox(hullMb, f, 26, 0, islC, 54, 18, 13, HULL_GRAY, 0.35);
  addOrientedBox(hullMb, f, 32, 18, islC, 34, 8, 12, HULL_GRAY, 0.35);
  addOrientedBox(hullMb, f, 36, 20, islC, 22, 4.2, 12.6, ISLAND_GLASS, 0.88, 0.72);
  addOrientedBox(hullMb, f, 28, 26, islC, 12, 14, 6, [0.22, 0.25, 0.30], 0.4);
  // Horizontal air-search radar bar & red masthead beacon
  addOrientedBox(hullMb, f, 28, 39, islC, 2.5, 2.2, 16, [0.85, 0.88, 0.90], 0.5);
  addOrientedBox(hullMb, f, 28, 42, islC, 2.2, 2.6, 2.2, [1.0, 0.20, 0.18], 0.2, 2.8);

  return {
    deck: deckMb.build(),
    hull: hullMb.build(),
  };
}

// Dramatic Storm Fjord Suspension Bridge spanning across the canyon channel!
export function buildBridgeMesh() {
  const mb = new MeshBuilder(0.05);
  const b = BRIDGE;
  // Roadway runs across the canyon (East-West perpendicular to headingDeg)
  const origin = { x: b.x, z: b.z, elevation: 0, headingDeg: b.headingDeg + 90 };
  const halfSpan = b.spanLength * 0.5;
  const halfTower = b.towerSpacing * 0.5;
  const deckY = b.deckY;
  const topY = b.towerHeight;

  const STEEL_RED = [0.74, 0.22, 0.16];
  const STEEL_DK = [0.20, 0.23, 0.27];
  const ROAD_ASPHALT = [0.16, 0.17, 0.19];
  const CABLE_GRAY = [0.68, 0.72, 0.76];
  const LAMP_AMBER = [1.0, 0.78, 0.30];
  const BEACON_RED = [1.0, 0.18, 0.14];

  // Suspended roadway deck + guard trusses
  addOrientedBox(mb, origin, 0, deckY - 5, 0, b.spanLength, 5.5, b.deckWidth, STEEL_DK, 0.35);
  addOrientedBox(mb, origin, 0, deckY + 0.5, 0, b.spanLength, 0.6, b.deckWidth - 2.5, ROAD_ASPHALT, 0.2);

  // Illuminated amber roadway streetlights along both edges of the deck!
  for (let a = -halfSpan + 25; a <= halfSpan - 25; a += 44) {
    addOrientedBox(mb, origin, a, deckY + 1.2, -b.deckWidth * 0.5 + 1.2, 2.0, 3.6, 1.4, LAMP_AMBER, 0.1, 2.4);
    addOrientedBox(mb, origin, a, deckY + 1.2, b.deckWidth * 0.5 - 1.2, 2.0, 3.6, 1.4, LAMP_AMBER, 0.1, 2.4);
  }

  // Twin colossal red-steel H-frame Suspension Towers straddling the fjord channel!
  for (const ts of [-1, 1]) {
    const ta = ts * halfTower;
    const legC = b.deckWidth * 0.5 + 3.5;
    // Left & right tower legs rising from seabed to towerHeight
    addOrientedBox(mb, origin, ta, -18, -legC, 12, topY + 18, 10, STEEL_RED, 0.42);
    addOrientedBox(mb, origin, ta, -18, legC, 12, topY + 18, 10, STEEL_RED, 0.42);
    // Horizontal cross-bracing beams
    for (const cy of [deckY - 12, deckY + 48, topY - 48, topY - 12]) {
      addOrientedBox(mb, origin, ta, cy, 0, 9.5, 8.5, legC * 2, STEEL_RED, 0.42);
    }
    // Glowing red aviation warning beacons atop each tower spire
    addOrientedBox(mb, origin, ta, topY + 1.5, -legC, 3.8, 4.5, 3.8, BEACON_RED, 0.2, 2.8);
    addOrientedBox(mb, origin, ta, topY + 1.5, legC, 3.8, 4.5, 3.8, BEACON_RED, 0.2, 2.8);
  }

  // Parabolic main suspension cables + vertical suspender cables!
  const segs = 18;
  for (const side of [-1, 1]) {
    const cOff = side * (b.deckWidth * 0.5 + 3.2);
    // Main center span parabola
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const a0 = -halfTower + t0 * b.towerSpacing;
      const a1 = -halfTower + t1 * b.towerSpacing;
      const u0 = t0 * 2 - 1;
      const u1 = t1 * 2 - 1;
      const sag = topY - deckY - 16;
      const y0 = deckY + 14 + u0 * u0 * sag;
      const y1 = deckY + 14 + u1 * u1 * sag;
      const p0 = localToWorld(origin, a0, y0, cOff);
      const p1 = localToWorld(origin, a1, y1, cOff);
      mb.addStrut(p0, p1, 1.35, CABLE_GRAY, 0.5);
      // Vertical hanger every 2nd segment
      if (i > 0 && i % 2 === 0) {
        const pDeck = localToWorld(origin, a0, deckY, cOff);
        mb.addStrut(pDeck, p0, 0.55, CABLE_GRAY, 0.4);
      }
    }
    // Outer anchor cables sloping down from tower tops to fjord canyon walls
    for (const ts of [-1, 1]) {
      const pTop = localToWorld(origin, ts * halfTower, topY - 4, cOff);
      const pAnc = localToWorld(origin, ts * halfSpan, deckY + 2, cOff);
      mb.addStrut(pTop, pAnc, 1.35, CABLE_GRAY, 0.5);
    }
  }

  return mb.build();
}

// Sleek military-holographic Target Ring Gate (phosphor-green / cyan / gold accents)
export function buildRingGateMesh() {
  const solid = new MeshBuilder(0.5);
  const glow = new MeshBuilder(0.5);
  const segs = 32;
  const tubeR = 0.042;

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const rIn = 1.0 - tubeR;
    const rOut = 1.0 + tubeR;
    const zF = 0.062, zB = -0.062;
    const accent = i % 4 === 0 ? [1.0, 0.72, 0.14] : [0.20, 0.98, 0.58];

    solid.addQuad([c0 * rIn, s0 * rIn, zF], [c0 * rOut, s0 * rOut, zF], [c1 * rOut, s1 * rOut, zF], [c1 * rIn, s1 * rIn, zF], accent, 0.4, 1.75);
    solid.addQuad([c1 * rIn, s1 * rIn, zB], [c1 * rOut, s1 * rOut, zB], [c0 * rOut, s0 * rOut, zB], [c0 * rIn, s0 * rIn, zB], accent, 0.4, 1.75);
    solid.addQuad([c0 * rOut, s0 * rOut, zB], [c1 * rOut, s1 * rOut, zB], [c1 * rOut, s1 * rOut, zF], [c0 * rOut, s0 * rOut, zF], [0.16, 0.22, 0.26], 0.6, 0.2);
    solid.addQuad([c1 * rIn, s1 * rIn, zB], [c0 * rIn, s0 * rIn, zB], [c0 * rIn, s0 * rIn, zF], [c1 * rIn, s1 * rIn, zF], [0.32, 1.0, 0.68], 0.3, 2.2);

    const gIn = 0.88;
    const gOut = 1.12;
    glow.addQuad([c0 * gIn, s0 * gIn, 0], [c0 * gOut, s0 * gOut, 0], [c1 * gOut, s1 * gOut, 0], [c1 * gIn, s1 * gIn, 0], [0.22, 1.0, 0.62], 0, 1.15);
  }

  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const cx = Math.cos(a) * 1.11;
    const cy = Math.sin(a) * 1.11;
    const w = k % 2 === 0 ? 0.11 : 0.24;
    const h = k % 2 === 0 ? 0.24 : 0.11;
    solid.addBox(cx, cy, 0, w, h, 0.18, [1.0, 0.66, 0.12], 0.4, 2.0);
  }

  return { solid: solid.build(), glow: glow.build() };
}

export function buildUnitLampMesh() {
  const mb = new MeshBuilder(1.0);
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

export function buildTrailVertices(points, width = 0.24) {
  if (points.length < 2) return new Float32Array(0);
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const t0 = i / points.length;
    const t1 = (i + 1) / points.length;
    const a0 = Math.sin(t0 * Math.PI) * 0.36;
    const a1 = Math.sin(t1 * Math.PI) * 0.36;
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
