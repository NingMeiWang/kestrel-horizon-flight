// Three.js PBR Naval Theater (Kestrel Horizon V4):
// Asymmetric Nimitz/Ford-class Angled-Deck Supercarriers (CVN-09 VANGUARD & CV-77 IRONCLAD),
// Arleigh Burke / Zumwalt-inspired Guided-Missile Destroyers, Kelvin Wake integration,
// IFLOLS ("Meatball") Optical Landing System, animated catapult steam, 3D lattice radar masts,
// and holographic guidance rings.

import * as THREE from '../vendor/three.module.min.js';
import {
  ATMOSPHERE_PRESETS,
  ENEMY_CARRIER,
  ENEMY_ESCORTS,
  FRIENDLY_CARRIER,
  FRIENDLY_ESCORTS,
} from './config.js';
import { clamp, degToRad } from './math3d.js';
import { buildSkyDome } from './skyAndVfxShaders.js';
import { buildOceanMesh, buildShipWakeMesh } from './oceanShader.js';

export { buildSkyDome, buildOceanMesh, buildShipWakeMesh };

// Open-ocean Pacific horizon (zero low-poly horizon pyramids — pure gleaming sunset ocean!)
export function buildHorizonSilhouettes() {
  return new THREE.Group();
}

// ============================================================================
// Shared Naval Shipbuilding Primitives
// ============================================================================

// Smooth multi-station lofted warship hull (flared clipper bow, tumblehome chine, transom stern)
function buildLoftedHullGeometry(stations) {
  // Each station: { x, y0, y1, y2, w0, w1, w2 } (bottom, mid-chine, top deck edge; half-widths)
  // Ring has 6 vertices around cross-section (port top -> port mid -> port bot -> stbd bot -> stbd mid -> stbd top)
  const ringCount = 6;
  const positions = [];
  const uvs = [];
  const indices = [];

  const minX = stations[0].x;
  const maxX = stations[stations.length - 1].x;
  const spanX = Math.max(1, maxX - minX);

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const u = (s.x - minX) / spanX;
    const pts = [
      [s.x, s.y2, -s.w2, 0.0],
      [s.x, s.y1, -s.w1, 0.2],
      [s.x, s.y0, -s.w0, 0.4],
      [s.x, s.y0, s.w0, 0.6],
      [s.x, s.y1, s.w1, 0.8],
      [s.x, s.y2, s.w2, 1.0],
    ];
    for (const [px, py, pz, v] of pts) {
      positions.push(px, py, pz);
      uvs.push(u * 4.0, v * 2.0);
    }
  }

  // Side hull quads between consecutive stations
  for (let i = 0; i < stations.length - 1; i++) {
    const a0 = i * ringCount;
    const b0 = (i + 1) * ringCount;
    for (let k = 0; k < ringCount - 1; k++) {
      const i0 = a0 + k;
      const i1 = a0 + k + 1;
      const i2 = b0 + k + 1;
      const i3 = b0 + k;
      indices.push(i0, i3, i2, i0, i2, i1);
    }
    // Top weather-deck closure between port top (0) and stbd top (5)
    indices.push(a0 + 0, a0 + 5, b0 + 5, a0 + 0, b0 + 5, b0 + 0);
  }

  // Stern transom cap (station 0, facing -X)
  const s0 = 0;
  indices.push(s0 + 0, s0 + 1, s0 + 5, s0 + 1, s0 + 4, s0 + 5, s0 + 1, s0 + 2, s0 + 4, s0 + 2, s0 + 3, s0 + 4);

  // Bow cap (last station, facing +X)
  const sb = (stations.length - 1) * ringCount;
  indices.push(sb + 0, sb + 5, sb + 1, sb + 1, sb + 5, sb + 4, sb + 1, sb + 4, sb + 2, sb + 2, sb + 4, sb + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addStrut(parent, p0, p1, radius, mat) {
  const v0 = new THREE.Vector3(...p0);
  const v1 = new THREE.Vector3(...p1);
  const dir = new THREE.Vector3().subVectors(v1, v0);
  const len = dir.length();
  if (len < 0.001) return null;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
  mesh.position.copy(v0).add(v1).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

// Detailed 3D Lattice Truss Naval Radar Mast (4 tapered corner legs + X-bracing + yardarms!)
function buildLatticeMast(height, baseHalfW, topHalfW, tiers, mat, yardarmLevels = []) {
  const group = new THREE.Group();
  const cornerAt = (t, sx, sz) => {
    const hw = baseHalfW + (topHalfW - baseHalfW) * t;
    return [sx * hw, height * t, sz * hw];
  };

  // 4 tapered primary corner legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addStrut(group, cornerAt(0, sx, sz), cornerAt(1, sx, sz), Math.max(0.14, baseHalfW * 0.14), mat);
    }
  }

  // Horizontal collars + X-shaped diagonal cross-bracing per tier
  const braceR = Math.max(0.08, baseHalfW * 0.075);
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const c0 = [
      cornerAt(t0, -1, -1),
      cornerAt(t0, 1, -1),
      cornerAt(t0, 1, 1),
      cornerAt(t0, -1, 1),
    ];
    const c1 = [
      cornerAt(t1, -1, -1),
      cornerAt(t1, 1, -1),
      cornerAt(t1, 1, 1),
      cornerAt(t1, -1, 1),
    ];
    for (let f = 0; f < 4; f++) {
      const fn = (f + 1) % 4;
      addStrut(group, c1[f], c1[fn], braceR * 1.15, mat);
      addStrut(group, c0[f], c1[fn], braceR, mat);
      addStrut(group, c0[fn], c1[f], braceR, mat);
    }
  }

  // Horizontal signal / EW yardarms with diagonal support braces
  for (const ya of yardarmLevels) {
    const y = height * ya.t;
    const span = ya.span;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, span, 6), mat);
    bar.rotation.x = Math.PI * 0.5;
    bar.position.set(0, y, 0);
    group.add(bar);
    // Diagonal under-braces & tip dipole antennas
    for (const sz of [-1, 1]) {
      addStrut(group, [0, y - 2.2, sz * topHalfW], [0, y, sz * span * 0.36], 0.075, mat);
      const dipole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.4, 5), mat);
      dipole.position.set(0, y + 1.1, sz * span * 0.48);
      group.add(dipole);
    }
  }

  return group;
}

// White-domed CIWS Phalanx Close-In Weapon Mount
function buildCiwsMount(whiteMat, darkMat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 1.3, 10), darkMat);
  base.position.y = 0.65;
  g.add(base);
  const radome = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 2.2, 12), whiteMat);
  radome.position.y = 2.3;
  g.add(radome);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 8), whiteMat);
  cap.position.y = 3.4;
  g.add(cap);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.4, 8), darkMat);
  gun.rotation.z = -Math.PI * 0.38;
  gun.position.set(1.2, 1.85, 0);
  g.add(gun);
  return g;
}

// Octagonal Planar Phased-Array SPY Radar Shield
function addSpyRadarPanel(parent, size, mat, x, y, z, ry = 0, rx = 0) {
  const panel = new THREE.Mesh(new THREE.CylinderGeometry(size, size, 0.28, 8), mat);
  panel.rotation.order = 'YXZ';
  panel.rotation.set(Math.PI * 0.5 + rx, ry, Math.PI / 8);
  panel.position.set(x, y, z);
  parent.add(panel);
  return panel;
}

// ============================================================================
// 1. Asymmetric Angled-Deck Supercarrier (CVN-09 VANGUARD & CV-77 IRONCLAD)
// ============================================================================

function buildAsymmetricDeckGeometry(L, W, H, thickness = 1.8) {
  const hx = L * 0.5;
  // Nimitz / Ford-class asymmetric flight deck polygon in (x, z) coordinates:
  // +X = bow, -X = stern, -Z = port angled overhang, +Z = starboard elevators & island
  const polyXZ = [
    [hx, -0.24 * W],            // Port bow corner
    [hx, 0.26 * W],             // Starboard bow corner
    [hx * 0.64, 0.36 * W],      // Forward starboard flare
    [hx * 0.56, 0.47 * W],      // Starboard Elevator 1 outer edge
    [hx * 0.28, 0.47 * W],      // Aft of Elevator 1
    [hx * 0.22, 0.44 * W],      // Island waist gallery
    [-hx * 0.14, 0.47 * W],     // Starboard Elevator 3 aft of island
    [-hx * 0.54, 0.47 * W],     // Aft starboard gallery
    [-hx * 0.86, 0.42 * W],     // Starboard stern taper
    [-hx, 0.36 * W],            // Starboard stern ramp corner
    [-hx, -0.46 * W],           // Port stern ramp corner
    [-hx * 0.20, -0.60 * W],    // Widest port angled deck overhang!
    [hx * 0.18, -0.59 * W],     // Port waist catapult nose
    [hx * 0.36, -0.38 * W],     // Diagonal cutback forward of waist cats
    [hx * 0.66, -0.31 * W],     // Port forward sponson
  ];

  // THREE.Shape lives in (shapeX, shapeY); after rotateX(-PI/2), (x, y, z_ext) -> (x, z_ext, -y)
  // So shapeY = -z maps exact (x, z) world polygon with top surface at exact Y = H!
  const shape = new THREE.Shape();
  shape.moveTo(polyXZ[0][0], -polyXZ[0][1]);
  for (let i = 1; i < polyXZ.length; i++) {
    shape.lineTo(polyXZ[i][0], -polyXZ[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, H - thickness, 0);

  // Assign crisp planar top-down UVs aligned with textures.js (u: stern 0 -> bow 1, v: stbd 0 -> port 1)
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const u = clamp((vx + L * 0.5) / L, 0, 1);
    const v = clamp(1.0 - (vz + W * 0.62) / (W * 1.16), 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function buildCarrierGroup(cfg, textures, hostile = false) {
  const root = new THREE.Group();
  root.position.set(cfg.x, 0, cfg.z);
  // Physics invariant: headingDeg 0 = North (-Z), 90 = East (+X); local +X = bow, -X = stern, -Z = port, +Z = stbd
  root.rotation.y = degToRad(90 - cfg.headingDeg);

  const L = cfg.length;
  const W = cfg.width;
  const H = cfg.elevation;
  const hx = L * 0.5;

  const hullMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x303540 : 0x566270,
    map: textures?.aircraftSkin || null,
    normalMap: textures?.aircraftNormal || null,
    roughnessMap: textures?.aircraftRoughness || null,
    metalness: 0.48,
    roughness: 0.48,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x20242c : 0x333c46,
    metalness: 0.56,
    roughness: 0.50,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x6f221d,
    metalness: 0.22,
    roughness: 0.66,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: hostile ? textures?.enemyDeck : textures?.friendlyDeck,
    normalMap: textures?.deckNormal || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures?.deckRoughness || null,
    metalness: 0.16,
    roughness: 0.82,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0xd84624 : 0x2692a6,
    emissive: hostile ? 0x52160a : 0x124452,
    emissiveIntensity: 0.85,
    metalness: 0.90,
    roughness: 0.12,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf0,
    metalness: 0.15,
    roughness: 0.42,
  });
  const spyMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x4a4e58 : 0x7c8692,
    metalness: 0.42,
    roughness: 0.46,
  });
  const yellowEquipMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0xc86428 : 0xeab622,
    metalness: 0.35,
    roughness: 0.42,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    metalness: 0.82,
    roughness: 0.26,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8e2ec,
    metalness: 0.90,
    roughness: 0.18,
  });

  // 1. Asymmetric Angled Supercarrier Flight Deck (exact top surface Y = H!)
  const deckGeo = buildAsymmetricDeckGeometry(L, W, H, 1.8);
  const deckMesh = new THREE.Mesh(deckGeo, [deckMat, darkSteelMat]);
  root.add(deckMesh);

  // 2. Lofted Flared Armored Lower Hull + Overhanging Clipper Bow + Crimson Boot-Top
  const hullStations = [
    { x: -hx * 0.94, y0: 2.8, y1: H * 0.56, y2: H - 1.7, w0: W * 0.22, w1: W * 0.29, w2: W * 0.34 },
    { x: -hx * 0.72, y0: 2.8, y1: H * 0.56, y2: H - 1.7, w0: W * 0.27, w1: W * 0.33, w2: W * 0.37 },
    { x: -hx * 0.28, y0: 2.8, y1: H * 0.56, y2: H - 1.7, w0: W * 0.29, w1: W * 0.34, w2: W * 0.38 },
    { x:  hx * 0.24, y0: 2.8, y1: H * 0.56, y2: H - 1.7, w0: W * 0.28, w1: W * 0.33, w2: W * 0.37 },
    { x:  hx * 0.62, y0: 2.8, y1: H * 0.58, y2: H - 1.7, w0: W * 0.20, w1: W * 0.26, w2: W * 0.31 },
    { x:  hx * 0.86, y0: 2.8, y1: H * 0.62, y2: H - 1.7, w0: W * 0.08, w1: W * 0.15, w2: W * 0.24 },
    { x:  hx * 0.985, y0: 3.0, y1: H * 0.70, y2: H - 1.7, w0: 1.1, w1: 3.6, w2: W * 0.14 },
  ];
  root.add(new THREE.Mesh(buildLoftedHullGeometry(hullStations), hullMat));

  // Crimson waterline anti-fouling boot-top band (hugs ocean surface cleanly)
  const bootStations = [
    { x: -hx * 0.92, y0: -0.8, y1: 1.4, y2: 3.1, w0: W * 0.21, w1: W * 0.22, w2: W * 0.23 },
    { x: -hx * 0.68, y0: -0.8, y1: 1.4, y2: 3.1, w0: W * 0.26, w1: W * 0.27, w2: W * 0.28 },
    { x:  hx * 0.26, y0: -0.8, y1: 1.4, y2: 3.1, w0: W * 0.27, w1: W * 0.28, w2: W * 0.29 },
    { x:  hx * 0.64, y0: -0.8, y1: 1.4, y2: 3.1, w0: W * 0.18, w1: W * 0.20, w2: W * 0.21 },
    { x:  hx * 0.92, y0: -0.8, y1: 1.4, y2: 3.1, w0: 1.2, w1: 2.2, w2: 3.2 },
    { x:  hx * 0.99, y0: -0.6, y1: 1.0, y2: 2.6, w0: 0.6, w1: 1.0, w2: 1.2 },
  ];
  root.add(new THREE.Mesh(buildLoftedHullGeometry(bootStations), bootMat));

  // 3. Stern Transom Hangar / Boat-Bay Detail & Fantail Gallery (highly visible on final approach!)
  const sternGroup = new THREE.Group();
  sternGroup.position.set(-hx * 0.945, 0, 0);
  // Recessed dark boat-bay opening + vertical armored ribs
  const boatBay = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.2, W * 0.34), new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.9 }));
  boatBay.position.set(-0.6, 6.2, 0);
  sternGroup.add(boatBay);
  for (let bz = -W * 0.14; bz <= W * 0.14; bz += W * 0.056) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7.6, 0.9), darkSteelMat);
    rib.position.set(-1.7, 6.4, bz);
    sternGroup.add(rib);
  }
  // Stern fantail ledge + stern overhang structural cross-beam
  const fantail = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.4, W * 0.44), hullMat);
  fantail.position.set(-2.2, 10.6, 0);
  sternGroup.add(fantail);
  const sternApron = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.2, W * 0.78), darkSteelMat);
  sternApron.position.set(-3.4, H - 3.2, -W * 0.05);
  sternGroup.add(sternApron);
  root.add(sternGroup);

  // 4. Heavy Diagonal Structural Sponsons, Catwalk Galleries, Elevators & White Life-Raft Canisters
  // Port angled flight deck overhang diagonal support trusses
  for (let i = 0; i < 7; i++) {
    const sx = -hx * 0.76 + i * (L * 0.155);
    const outZ = sx < hx * 0.22 ? -W * 0.54 : -W * 0.38;
    addStrut(root, [sx, H * 0.52, -W * 0.32], [sx, H - 1.8, outZ], 0.95, darkSteelMat);
  }
  // Starboard overhang support trusses & sponson blocks
  for (let i = 0; i < 6; i++) {
    const sx = -hx * 0.70 + i * (L * 0.21);
    addStrut(root, [sx, H * 0.52, W * 0.32], [sx, H - 1.8, W * 0.44], 0.90, darkSteelMat);
  }

  // Enclosed under-deck equipment sponsons (port waist & starboard)
  const portSponson = new THREE.Mesh(new THREE.BoxGeometry(L * 0.42, 4.6, 8.5), hullMat);
  portSponson.position.set(-hx * 0.08, H - 4.2, -W * 0.46);
  root.add(portSponson);
  const stbdSponson = new THREE.Mesh(new THREE.BoxGeometry(L * 0.58, 4.4, 6.2), hullMat);
  stbdSponson.position.set(hx * 0.02, H - 4.0, W * 0.40);
  root.add(stbdSponson);

  // Catwalk perimeter rails & white cylindrical life-raft canister clusters along hull flanks
  for (const side of [-1, 1]) {
    const cz = side < 0 ? -W * 0.55 : W * 0.475;
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(L * 0.62, 0.75, 1.8), darkSteelMat);
    catwalk.position.set(-hx * 0.08, H - 1.5, cz);
    root.add(catwalk);

    for (let rx = -hx * 0.60; rx <= hx * 0.40; rx += 34) {
      for (let c = 0; c < 3; c++) {
        const raft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.35, 8), radomeMat);
        raft.rotation.z = Math.PI * 0.5;
        raft.position.set(rx + c * 1.7, H - 0.85, cz + side * 0.6);
        root.add(raft);
      }
    }
  }

  // Deck-Edge Aircraft Elevator Skirts (3 starboard + 1 port aft)
  const elevatorCoords = [
    [hx * 0.42, W * 0.44, 24],
    [-hx * 0.32, W * 0.44, 24],
    [-hx * 0.68, W * 0.43, 22],
    [-hx * 0.72, -W * 0.46, 22],
  ];
  for (const [ex, ez, elen] of elevatorCoords) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(elen, 2.4, 9.5), darkSteelMat);
    skirt.position.set(ex, H - 2.3, ez);
    root.add(skirt);
  }

  // 5. Four Physical 3D Raised Steel Arresting Cables across aft angled landing zone!
  // Aligned with textures.js painted arresting cables (u ~ 0.11..0.24, angled ~8.5 deg toward port)
  const wireAngle = degToRad(-8.5);
  for (let w = 0; w < 4; w++) {
    const wx = -hx + 38 + w * 14.5;
    const wz = 2.0 - w * 2.2;
    const wireLen = W * 0.56;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, wireLen, 6), cableMat);
    cable.rotation.order = 'YXZ';
    cable.rotation.set(Math.PI * 0.5, wireAngle, 0);
    cable.position.set(wx, H + 0.15, wz);
    root.add(cable);

    // End sheave fairlead housings flanking each wire
    for (const endS of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 1.4), darkSteelMat);
      sh.position.set(
        wx + Math.sin(wireAngle) * endS * wireLen * 0.5,
        H + 0.22,
        wz + Math.cos(wireAngle) * endS * wireLen * 0.5,
      );
      root.add(sh);
    }
  }

  // 6. Two Raised Jet Blast Deflectors (JBDs) with Cooling Ribs & Chrome Hydraulic Struts
  const jbdSpots = [
    [hx * 0.11, 1.2],    // Behind Cat 1 (starboard bow)
    [hx * 0.16, -15.5],  // Behind Cat 2 (port bow)
  ];
  for (const [jx, jz] of jbdSpots) {
    const jbdGroup = new THREE.Group();
    jbdGroup.position.set(jx, H, jz);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 10.2), darkSteelMat);
    panel.position.set(0, 1.55, 0);
    panel.rotation.z = -degToRad(36);
    jbdGroup.add(panel);
    // Cooling panel louver ribs
    for (let rz = -3.8; rz <= 3.8; rz += 1.9) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 0.28), hullMat);
      rib.position.set(0.12, 1.66, rz);
      rib.rotation.z = -degToRad(36);
      jbdGroup.add(rib);
    }
    // Twin rear chrome hydraulic actuator struts
    for (const rz of [-2.8, 2.8]) {
      addStrut(jbdGroup, [-2.2, 0.1, rz], [0.6, 2.2, rz], 0.16, chromeMat);
    }
    root.add(jbdGroup);
  }

  // 7. Animated Bow & Waist Catapult Steam Wisps (userData.catapultSteam)
  const catapultSteam = [];
  if (textures?.smokeSprite) {
    const steamTracks = [
      { x0: hx * 0.18, x1: hx * 0.90, z: 1.2, count: 4 },
      { x0: hx * 0.24, x1: hx * 0.90, z: -15.5, count: 4 },
      { x0: -hx * 0.10, x1: hx * 0.30, z: -30.5, count: 2 },
    ];
    let steamIdx = 0;
    for (const tr of steamTracks) {
      for (let k = 0; k < tr.count; k++) {
        const frac = (k + 0.35) / tr.count;
        const bx = tr.x0 + (tr.x1 - tr.x0) * frac;
        const by = H + 0.45 + (steamIdx % 3) * 0.38;
        const bz = tr.z + ((steamIdx % 2) * 2 - 1) * 1.1;
        const mat = new THREE.MeshBasicMaterial({
          map: textures.smokeSprite,
          color: 0xf4eee6,
          transparent: true,
          opacity: 0.26 - (steamIdx % 3) * 0.04,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const wisp = new THREE.Mesh(new THREE.PlaneGeometry(18 + (steamIdx % 3) * 5, 7 + (steamIdx % 2) * 3), mat);
        wisp.rotation.x = -Math.PI * 0.5 + degToRad(14);
        wisp.rotation.z = degToRad((steamIdx % 5 - 2) * 8);
        wisp.position.set(bx, by, bz);
        root.add(wisp);
        catapultSteam.push({
          mesh: wisp,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          phase: steamIdx * 0.93,
          speed: 7.5 + (steamIdx % 3) * 2.2,
          driftZ: -1.6 - (steamIdx % 2) * 0.7,
        });
        steamIdx++;
      }
    }
  }

  // 8. Multi-Tier Chined Stealth Supercarrier Island (x ~ +22, z ~ +W * 0.37)
  const island = new THREE.Group();
  island.position.set(22, H, W * 0.37);

  // Tier 1: Armored base block with chamfered bow/stern ends
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(44, 12.5, 11.8), hullMat);
  t1.position.set(0, 6.25, 0);
  island.add(t1);
  // Forward & aft raked stealth nose fairings on Tier 1
  const t1Fwd = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.6, 12.5, 4), hullMat);
  t1Fwd.rotation.y = Math.PI * 0.25;
  t1Fwd.scale.set(0.75, 1.0, 1.25);
  t1Fwd.position.set(22.5, 6.25, 0);
  island.add(t1Fwd);

  // Tier 2: Cantilevered Navigation Bridge + Overhanging Primary Flight Control ("Pri-Fly")
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(30, 7.2, 12.6), hullMat);
  t2.position.set(2, 16.0, -0.4);
  island.add(t2);
  // Glowing angled panoramic Navigation Bridge windows
  const navWin = new THREE.Mesh(new THREE.BoxGeometry(19, 2.4, 13.2), glassMat);
  navWin.position.set(7.5, 16.8, -0.4);
  island.add(navWin);
  // Overhanging Pri-Fly air boss glass gallery jutting out over the flight deck (-Z side!)
  const priFly = new THREE.Mesh(new THREE.BoxGeometry(12.5, 3.6, 5.4), darkSteelMat);
  priFly.position.set(-4.5, 18.6, -6.2);
  island.add(priFly);
  const priFlyGlass = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.2, 5.7), glassMat);
  priFlyGlass.position.set(-4.5, 18.8, -6.2);
  island.add(priFlyGlass);
  // Starboard & port bridge wings
  const bridgeWing = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 19.5), darkSteelMat);
  bridgeWing.position.set(12.0, 15.2, 0.2);
  island.add(bridgeWing);

  // Tier 3: Upper Phased-Array Radar Deckhouse + 4 Octagonal SPY-3 Panels
  const t3 = new THREE.Mesh(new THREE.BoxGeometry(18, 6.4, 9.6), hullMat);
  t3.position.set(4.5, 22.8, 0);
  island.add(t3);
  addSpyRadarPanel(island, 2.5, spyMat, 13.6, 22.8, 0, Math.PI * 0.5, 0);
  addSpyRadarPanel(island, 2.5, spyMat, 4.5, 22.8, -4.9, 0, 0);
  addSpyRadarPanel(island, 2.5, spyMat, 4.5, 22.8, 4.9, Math.PI, 0);
  addSpyRadarPanel(island, 2.3, spyMat, -4.6, 22.8, 0, -Math.PI * 0.5, 0);

  // Main 3D Lattice Truss Radar Mast with 2 Horizontal Yardarms!
  const mainMast = buildLatticeMast(20.5, 2.6, 0.85, 5, darkSteelMat, [
    { t: 0.48, span: 15.5 },
    { t: 0.78, span: 10.5 },
  ]);
  mainMast.position.set(5.5, 25.8, 0);
  island.add(mainMast);

  // Spinning 3D Air-Search Lattice Radar Dish atop main mast (userData.radarBar!)
  const radarBar = new THREE.Group();
  radarBar.position.set(5.5, 46.8, 0);
  const dishBack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.8, 13.5), radomeMat);
  radarBar.add(dishBack);
  const dishSpine = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 14.5), darkSteelMat);
  radarBar.add(dishSpine);
  island.add(radarBar);

  // Aft Secondary Lattice Radar Tower + 3 White Spherical SATCOM Radomes on Pedestals
  const aftMast = buildLatticeMast(14.5, 1.9, 0.65, 4, darkSteelMat, [{ t: 0.65, span: 8.5 }]);
  aftMast.position.set(-12.5, 19.4, 0.5);
  island.add(aftMast);

  const satcomSpots = [
    [-12.5, 34.4, 0.5, 1.85],
    [-15.0, 21.8, -3.4, 1.65],
    [-16.5, 15.2, 3.8, 1.75],
  ];
  for (const [sx, sy, sz, sr] of satcomSpots) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.4, 8), darkSteelMat);
    ped.position.set(sx, sy - sr - 0.8, sz);
    island.add(ped);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(sr, 14, 10), radomeMat);
    dome.position.set(sx, sy, sz);
    island.add(dome);
  }

  // Masthead Red Aviation Obstruction Beacon
  if (textures?.flareSprite) {
    const mastLamp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.flareSprite,
        color: 0xff2822,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mastLamp.scale.set(9.5, 9.5, 1);
    mastLamp.position.set(5.5, 49.5, 0);
    island.add(mastLamp);
  }
  root.add(island);

  // 9. Two White-Domed CIWS Phalanx Mounts on Hull Sponsons
  const ciwsFwd = buildCiwsMount(radomeMat, darkSteelMat);
  ciwsFwd.position.set(hx * 0.58, H - 1.5, W * 0.42);
  root.add(ciwsFwd);
  const ciwsAft = buildCiwsMount(radomeMat, darkSteelMat);
  ciwsAft.position.set(-hx * 0.86, H - 1.8, -W * 0.49);
  ciwsAft.rotation.y = Math.PI;
  root.add(ciwsAft);

  // 10. Yellow Deck Tow Tractor & Tilly Mobile Crash Crane parked neatly by island (outside landing lane!)
  const tractor = new THREE.Group();
  tractor.position.set(6, H, W * 0.25);
  tractor.rotation.y = 0.25;
  const trBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 2.4), yellowEquipMat);
  trBody.position.y = 0.8;
  tractor.add(trBody);
  const trCab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.9), darkSteelMat);
  trCab.position.set(-0.6, 1.75, 0);
  tractor.add(trCab);
  root.add(tractor);

  const crane = new THREE.Group();
  crane.position.set(-10, H, W * 0.30);
  crane.rotation.y = -0.35;
  const crBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.4, 3.8), yellowEquipMat);
  crBase.position.y = 1.3;
  crane.add(crBase);
  const crCab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.4), darkSteelMat);
  crCab.position.set(1.6, 3.2, -0.5);
  crane.add(crCab);
  const crBoom = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.85, 0.95), yellowEquipMat);
  crBoom.position.set(4.5, 5.8, 0.4);
  crBoom.rotation.z = degToRad(26);
  crane.add(crBoom);
  root.add(crane);

  // 11. Port-Side IFLOLS ("Meatball") Fresnel Optical Landing System + Deck Edge & Stern Threshold Lights!
  const papiSprites = [];
  if (!hostile) {
    const iflolsX = -L * 0.24;
    const iflolsZ = -W * 0.58;
    // Cantilevered port optical housing box
    const iflolsSponson = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 6.2), darkSteelMat);
    iflolsSponson.position.set(iflolsX, H - 0.6, iflolsZ);
    root.add(iflolsSponson);
    const lensBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 5.0), hullMat);
    lensBox.position.set(iflolsX, H + 2.0, iflolsZ);
    root.add(lensBox);

    // Glowing emerald-green horizontal datum reference arms flanking the meatball!
    if (textures?.flareSprite) {
      for (const side of [-1, 1]) {
        for (let d = 1; d <= 3; d++) {
          const datumSpr = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: textures.flareSprite,
              color: 0x32ff78,
              transparent: true,
              opacity: 0.95,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          datumSpr.scale.set(5.2, 5.2, 1);
          datumSpr.position.set(iflolsX - 1.4, H + 2.4, iflolsZ + side * (2.6 + d * 2.4));
          root.add(datumSpr);
        }
      }

      // Vertical 4-lamp Optical Glideslope Bar (preserved as userData.papiSprites for computeCarrierPapi!)
      for (let i = 0; i < 4; i++) {
        const mat = new THREE.SpriteMaterial({
          map: textures.flareSprite,
          color: 0xfff8e4,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spr = new THREE.Sprite(mat);
        spr.scale.set(8.6, 8.6, 1);
        spr.position.set(iflolsX - 1.5, H + 1.2 + i * 1.35, iflolsZ);
        root.add(spr);
        papiSprites.push(spr);
      }
    }
  }

  // Crisp perimeter deck edge lights (following the asymmetric outline!) & stern green threshold bar
  if (textures?.flareSprite) {
    const edgeCol = hostile ? 0xff4426 : 0xffc844;
    const edgeLightPts = [
      // Port angled edge
      [-hx * 0.96, -0.46 * W],
      [-hx * 0.60, -0.53 * W],
      [-hx * 0.20, -0.59 * W],
      [hx * 0.16, -0.58 * W],
      [hx * 0.36, -0.37 * W],
      [hx * 0.68, -0.30 * W],
      [hx * 0.96, -0.24 * W],
      // Starboard edge
      [-hx * 0.96, 0.35 * W],
      [-hx * 0.56, 0.45 * W],
      [-hx * 0.16, 0.45 * W],
      [hx * 0.30, 0.45 * W],
      [hx * 0.64, 0.35 * W],
      [hx * 0.96, 0.25 * W],
    ];
    for (const [lx, lz] of edgeLightPts) {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.flareSprite,
          color: edgeCol,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spr.scale.set(5.0, 5.0, 1);
      spr.position.set(lx, H + 0.9, lz);
      root.add(spr);
    }

    // Stern green threshold bar
    for (let z = -W * 0.40; z <= W * 0.30; z += 8.5) {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.flareSprite,
          color: hostile ? 0xff3028 : 0x38ff7a,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spr.scale.set(5.8, 5.8, 1);
      spr.position.set(-hx + 1.0, H + 1.0, z);
      root.add(spr);
    }
  }

  // 12. Deck Air-Wing Parking Slots (5 slots strictly along starboard street/bow, 100% outside angled landing lane!)
  const parkedJetSlots = [
    { x:  112, y: H, z:  14.5, rotY: 0.78 },
    { x:   82, y: H, z:  19.5, rotY: 0.62 },
    { x:   56, y: H, z:  21.5, rotY: 0.54 },
    { x:  -40, y: H, z:  22.5, rotY: 2.48 },
    { x:  -70, y: H, z:  21.5, rotY: 2.56 },
  ];

  // 13. Organic Kelvin Wake & Churning Stern Foam Shader Mesh
  const wakeMesh = buildShipWakeMesh(L, W, true);
  root.add(wakeMesh);

  root.userData = {
    radarBar,
    papiSprites,
    catapultSteam,
    parkedJetSlots,
    wakeMesh,
  };
  return root;
}

// ============================================================================
// 2. Arleigh Burke / Zumwalt-Inspired Guided-Missile Destroyer / AA Cruiser
// ============================================================================

function makeHelipadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e8edf2';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.strokeStyle = '#f0be28';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#eef4f8';
  ctx.font = 'bold 104px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 132);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedHelipadTex = null;

export function buildDestroyerGroup(cfg, textures, hostile = false) {
  const root = new THREE.Group();
  root.position.set(cfg.x, 0, cfg.z);
  root.rotation.y = degToRad(90 - cfg.headingDeg);

  const L = cfg.length;
  const W = cfg.width;
  const hx = L * 0.5;

  const hullMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x303540 : 0x566270,
    map: textures?.aircraftSkin || null,
    normalMap: textures?.aircraftNormal || null,
    roughnessMap: textures?.aircraftRoughness || null,
    metalness: 0.50,
    roughness: 0.44,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x20242c : 0x313a45,
    metalness: 0.56,
    roughness: 0.48,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x6f221d,
    metalness: 0.22,
    roughness: 0.66,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0xd84624 : 0x2692a6,
    emissive: hostile ? 0x481408 : 0x103c48,
    emissiveIntensity: 0.85,
    metalness: 0.90,
    roughness: 0.12,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf0,
    metalness: 0.16,
    roughness: 0.42,
  });
  const spyMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x4a4e58 : 0x7e8894,
    metalness: 0.42,
    roughness: 0.46,
  });

  // 1. Sleek Lofted Clipper-Bow & Chined Stealth Warship Hull + Crimson Boot-Top
  const hullStations = [
    { x: -hx * 0.98, y0: 2.0, y1: 5.2, y2: 8.0,  w0: W * 0.30, w1: W * 0.38, w2: W * 0.40 },
    { x: -hx * 0.50, y0: 2.0, y1: 5.6, y2: 8.0,  w0: W * 0.42, w1: W * 0.48, w2: W * 0.47 },
    { x:  hx * 0.05, y0: 2.0, y1: 6.0, y2: 9.4,  w0: W * 0.46, w1: W * 0.52, w2: W * 0.50 },
    { x:  hx * 0.48, y0: 2.0, y1: 6.4, y2: 10.2, w0: W * 0.34, w1: W * 0.42, w2: W * 0.42 },
    { x:  hx * 0.78, y0: 2.0, y1: 6.8, y2: 11.2, w0: W * 0.14, w1: W * 0.22, w2: W * 0.26 },
    { x:  hx * 1.00, y0: 2.2, y1: 7.4, y2: 12.2, w0: 0.4,      w1: 0.8,      w2: 1.4 },
  ];
  root.add(new THREE.Mesh(buildLoftedHullGeometry(hullStations), hullMat));

  const bootStations = [
    { x: -hx * 0.96, y0: -0.6, y1: 1.0, y2: 2.3, w0: W * 0.28, w1: W * 0.30, w2: W * 0.31 },
    { x: -hx * 0.50, y0: -0.6, y1: 1.0, y2: 2.3, w0: W * 0.40, w1: W * 0.42, w2: W * 0.43 },
    { x:  hx * 0.08, y0: -0.6, y1: 1.0, y2: 2.3, w0: W * 0.44, w1: W * 0.46, w2: W * 0.47 },
    { x:  hx * 0.50, y0: -0.6, y1: 1.0, y2: 2.3, w0: W * 0.31, w1: W * 0.33, w2: W * 0.35 },
    { x:  hx * 0.84, y0: -0.6, y1: 1.0, y2: 2.3, w0: 0.8,      w1: 1.2,      w2: 1.8 },
    { x:  hx * 0.98, y0: -0.5, y1: 0.9, y2: 2.1, w0: 0.3,      w1: 0.5,      w2: 0.6 },
  ];
  root.add(new THREE.Mesh(buildLoftedHullGeometry(bootStations), bootMat));

  // 2. Aft Helicopter Flight Deck with Painted Helipad Marking & Twin Hangar Bays
  if (!cachedHelipadTex) cachedHelipadTex = makeHelipadTexture();
  const helipad = new THREE.Mesh(
    new THREE.PlaneGeometry(L * 0.20, W * 0.72),
    new THREE.MeshStandardMaterial({ map: cachedHelipadTex, roughness: 0.78, metalness: 0.14 }),
  );
  helipad.rotation.x = -Math.PI * 0.5;
  helipad.position.set(-hx * 0.74, 8.12, 0);
  root.add(helipad);

  // Aft helicopter hangar superstructure
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(L * 0.22, 6.2, W * 0.64), hullMat);
  hangar.position.set(-hx * 0.34, 11.4, 0);
  root.add(hangar);
  for (const hz of [-W * 0.16, W * 0.16]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, W * 0.22), darkMat);
    door.position.set(-hx * 0.452, 10.6, hz);
    root.add(door);
  }

  // 3. Raked Enclosed Aegis Stealth Superstructure + Octagonal SPY-1 Panels + Illuminated Bridge Slit
  const aegisBase = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.32, W * 0.44, 7.6, 4), hullMat);
  aegisBase.rotation.y = Math.PI * 0.25;
  aegisBase.scale.set(2.35, 1.0, 1.0);
  aegisBase.position.set(hx * 0.08, 12.8, 0);
  root.add(aegisBase);

  const bridgeHouse = new THREE.Mesh(new THREE.BoxGeometry(22, 5.2, W * 0.56), hullMat);
  bridgeHouse.position.set(hx * 0.12, 18.2, 0);
  root.add(bridgeHouse);

  const bridgeSlit = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, W * 0.58), glassMat);
  bridgeSlit.position.set(hx * 0.16, 19.0, 0);
  root.add(bridgeSlit);

  // 4 Octagonal SPY-1 phased-array radar panels mounted on angled bridge faces
  addSpyRadarPanel(root, 2.0, spyMat, hx * 0.12 + 11.2, 17.6, -W * 0.14, Math.PI * 0.35, 0);
  addSpyRadarPanel(root, 2.0, spyMat, hx * 0.12 + 11.2, 17.6,  W * 0.14, Math.PI * 0.65, 0);
  addSpyRadarPanel(root, 1.9, spyMat, hx * 0.04, 17.2, -W * 0.30, 0.15, 0);
  addSpyRadarPanel(root, 1.9, spyMat, hx * 0.04, 17.2,  W * 0.30, Math.PI - 0.15, 0);

  // 4. Foredeck 64-Cell VLS Missile Hatch Block
  const vlsBase = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.2, W * 0.46), darkMat);
  vlsBase.position.set(hx * 0.44, 10.6, 0);
  root.add(vlsBase);
  for (let gx = -5.5; gx <= 5.5; gx += 2.75) {
    for (let gz = -W * 0.16; gz <= W * 0.16; gz += W * 0.105) {
      const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, W * 0.08), spyMat);
      hatch.position.set(hx * 0.44 + gx, 11.3, gz);
      root.add(hatch);
    }
  }

  // 5. Detailed 127mm (5-inch) Stealth Naval Gun Turret with Angled Barrel
  const gunGroup = new THREE.Group();
  gunGroup.position.set(hx * 0.66, 11.2, 0);
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.1, 2.8, 6), hullMat);
  cupola.position.y = 1.4;
  gunGroup.add(cupola);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 8.2, 8), darkMat);
  barrel.rotation.z = -Math.PI * 0.42;
  barrel.position.set(4.8, 2.7, 0);
  gunGroup.add(barrel);
  root.add(gunGroup);

  // 6. Twin Raked Stealth Exhaust Stacks / Funnels
  for (const fx of [hx * 0.01, -hx * 0.19]) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.2, W * 0.36), hullMat);
    stack.position.set(fx, 16.8, 0);
    stack.rotation.z = degToRad(12);
    root.add(stack);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.1, W * 0.38), darkMat);
    cap.position.set(fx - 0.65, 20.0, 0);
    cap.rotation.z = degToRad(12);
    root.add(cap);
  }

  // 7. 3D Lattice Radar Mast + Yardarms + Spinning Radar Bar + White CIWS Dome + Masthead Beacon
  const mast = buildLatticeMast(16.5, 2.1, 0.65, 4, darkMat, [
    { t: 0.52, span: 11.0 },
    { t: 0.80, span: 7.2 },
  ]);
  mast.position.set(hx * 0.10, 20.6, 0);
  mast.rotation.z = degToRad(7);
  root.add(mast);

  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.5, 8.8), radomeMat);
  radarBar.position.set(hx * 0.08, 37.6, 0);
  root.add(radarBar);

  const ciws = buildCiwsMount(radomeMat, darkMat);
  ciws.position.set(-hx * 0.36, 14.5, 0);
  root.add(ciws);

  if (textures?.flareSprite) {
    const lamp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.flareSprite,
        color: hostile ? 0xff3b22 : 0x42e8ff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    lamp.scale.set(7.8, 7.8, 1);
    lamp.position.set(hx * 0.08, 39.8, 0);
    root.add(lamp);
  }

  // 8. Organic Kelvin Wake Shader Mesh
  const wakeMesh = buildShipWakeMesh(L, W, false);
  root.add(wakeMesh);

  root.userData = {
    radarBar,
    wakeMesh,
  };
  return root;
}

// ============================================================================
// 3. Sleek Military Holographic Guidance Ring
// ============================================================================
export function buildGuidanceRingMesh() {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.042, 12, 36),
    new THREE.MeshBasicMaterial({ color: 0x38ff7a, transparent: true, opacity: 0.82 }),
  );
  group.add(torus);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.12, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38ff7a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(halo);

  const bracketMat = new THREE.MeshBasicMaterial({ color: 0xffb000 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(k % 2 === 0 ? 0.11 : 0.24, k % 2 === 0 ? 0.24 : 0.11, 0.16),
      bracketMat,
    );
    b.position.set(Math.cos(a) * 1.10, Math.sin(a) * 1.10, 0);
    group.add(b);
  }
  return group;
}

// ============================================================================
// 4. Naval Theater Assembly & Atmosphere Preset Synchronizer
// ============================================================================
export function buildNavalTheater(textures) {
  const sky = buildSkyDome();
  const ocean = buildOceanMesh();
  const horizon = buildHorizonSilhouettes();

  const friendlyCarrier = buildCarrierGroup(FRIENDLY_CARRIER, textures, false);
  const friendlyEscorts = FRIENDLY_ESCORTS.map((e) => buildDestroyerGroup(e, textures, false));
  const enemyCarrier = buildCarrierGroup(ENEMY_CARRIER, textures, true);
  const enemyEscorts = ENEMY_ESCORTS.map((e) => buildDestroyerGroup(e, textures, true));

  const shipMeshes = new Map();
  shipMeshes.set(ENEMY_CARRIER.id, enemyCarrier);
  ENEMY_ESCORTS.forEach((e, idx) => shipMeshes.set(e.id, enemyEscorts[idx]));

  const allShips = [friendlyCarrier, ...friendlyEscorts, enemyCarrier, ...enemyEscorts];

  return {
    sky,
    ocean,
    horizon,
    friendlyCarrier,
    friendlyEscorts,
    enemyCarrier,
    enemyEscorts,
    shipMeshes,
    allShips,
  };
}

export function applyAtmospherePreset(theater, presetKey) {
  const p = ATMOSPHERE_PRESETS[presetKey] ?? ATMOSPHERE_PRESETS.sunset;
  const sunVec = new THREE.Vector3(...p.sunDir).normalize();

  // 1. Sync Sky Dome uniforms
  const su = theater.sky?.material?.uniforms;
  if (su) {
    if (su.uSunDir) su.uSunDir.value.copy(sunVec);
    if (su.uSunColor) su.uSunColor.value.setRGB(...p.sunColor);
    if (su.uSkyZenith) su.uSkyZenith.value.setRGB(...p.skyZenith);
    if (su.uSkyMid) su.uSkyMid.value.setRGB(...p.skyMid);
    if (su.uSkyHorizon) su.uSkyHorizon.value.setRGB(...p.skyHorizon);
    if (su.uCloudTop) su.uCloudTop.value.setRGB(...p.cloudTop);
    if (su.uCloudBottom) su.uCloudBottom.value.setRGB(...p.cloudBottom);
    if (su.uSunGlow) su.uSunGlow.value = p.sunGlow;
  }

  // 2. Sync Gerstner + Derivative-Filtered Ocean uniforms
  const ou = theater.ocean?.material?.uniforms;
  if (ou) {
    if (ou.uSunDir) ou.uSunDir.value.copy(sunVec);
    if (ou.uSunColor) ou.uSunColor.value.setRGB(...p.sunColor);
    if (ou.uSkyHorizon) ou.uSkyHorizon.value.setRGB(...p.skyHorizon);
    if (ou.uSkyMid) ou.uSkyMid.value.setRGB(...p.skyMid);
    if (ou.uSkyZenith) ou.uSkyZenith.value.setRGB(...p.skyZenith);
    if (ou.uWaterDeep) ou.uWaterDeep.value.setRGB(...p.waterDeep);
    if (ou.uWaterShallow) ou.uWaterShallow.value.setRGB(...p.waterShallow);
    if (ou.uSunGlow) ou.uSunGlow.value = p.sunGlow;
    if (ou.uFogColor) ou.uFogColor.value.setRGB(...p.fogColor);
    if (ou.uFogDensity) ou.uFogDensity.value = p.fogDensity;
  }

  // 3. Sync Kelvin Ship Wake atmosphere uniforms across every carrier & escort destroyer
  const ships = theater.allShips ?? [
    theater.friendlyCarrier,
    ...(theater.friendlyEscorts ?? []),
    theater.enemyCarrier,
    ...(theater.enemyEscorts ?? []),
  ];
  for (const ship of ships) {
    const wu = ship?.userData?.wakeMesh?.material?.uniforms;
    if (!wu) continue;
    if (wu.uSunDir) wu.uSunDir.value.copy(sunVec);
    if (wu.uSunColor) wu.uSunColor.value.setRGB(...p.sunColor);
    if (wu.uSkyHorizon) wu.uSkyHorizon.value.setRGB(...p.skyHorizon);
    if (wu.uSkyZenith) wu.uSkyZenith.value.setRGB(...p.skyZenith);
    if (wu.uWaterShallow) wu.uWaterShallow.value.setRGB(...p.waterShallow);
    if (wu.uFogColor) wu.uFogColor.value.setRGB(...p.fogColor);
    if (wu.uFogDensity) wu.uFogDensity.value = p.fogDensity;
  }

  return { preset: p, sunVec };
}
