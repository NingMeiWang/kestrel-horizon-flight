// Parametric Cross-Section Spline Fuselage Lofter, NACA Supercritical Airfoil Wing Builder,
// 14-Petal Serrated Vectoring Nozzles, Translucent Teardrop Canopy + Pilot/ACES-II Seat, and Stealth Caret Intakes.

import * as THREE from '../vendor/three.module.min.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

// Interpolate station parameters smoothly without radial overshoot near sharp nose tips
function sampleStation(stations, segIdx, t) {
  const n = stations.length;
  const s0 = stations[Math.max(0, segIdx - 1)];
  const s1 = stations[segIdx];
  const s2 = stations[Math.min(n - 1, segIdx + 1)];
  const s3 = stations[Math.min(n - 1, segIdx + 2)];

  const cr = (k, def = 0, minV = -Infinity, maxV = Infinity) => {
    const v0 = s0[k] ?? def;
    const v1 = s1[k] ?? def;
    const v2 = s2[k] ?? def;
    const v3 = s3[k] ?? def;
    // Clamp spline overshoot cleanly inside local neighborhood bounds for monotone radii
    const raw = catmullRom(v0, v1, v2, v3, t);
    const lo = Math.min(v1, v2);
    const hi = Math.max(v1, v2);
    const margin = (hi - lo) * 0.14;
    return clamp(raw, Math.max(minV, lo - margin), Math.min(maxV, hi + margin));
  };

  return {
    z: lerp(s1.z, s2.z, t),
    rx: cr('rx', 0.1, 0.002, 50),
    ryTop: cr('ryTop', 0.1, 0.002, 50),
    ryBot: cr('ryBot', 0.1, 0.002, 50),
    yOffset: cr('yOffset', 0, -20, 20),
    chine: cr('chine', 0, 0, 1),
    chineY: cr('chineY', 0, -5, 5),
    twinLobe: cr('twinLobe', 0, 0, 1),
    flatBottom: cr('flatBottom', 0, 0, 1),
  };
}

// 1. Continuous Cross-Section Spline Airframe Fuselage Lofter
// stations sorted from nose (-Z) to tail (+Z): { z, rx, ryTop, ryBot, yOffset, chine, chineY, twinLobe, flatBottom }
export function loftAirframeGeometry(stations, radialSegs = 40, subSteps = 3) {
  const rings = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const steps = i === stations.length - 2 ? subSteps : subSteps;
    for (let s = 0; s < steps; s++) {
      rings.push(sampleStation(stations, i, s / steps));
    }
  }
  rings.push(sampleStation(stations, stations.length - 2, 1.0));

  const ringCount = rings.length;
  const cols = radialSegs + 1;
  const zMin = rings[0].z;
  const zMax = rings[ringCount - 1].z;
  const zSpan = Math.max(0.01, zMax - zMin);
  const uvVScale = Math.max(1.2, zSpan * 0.24);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < ringCount; i++) {
    const st = rings[i];
    const vCoord = ((st.z - zMin) / zSpan) * uvVScale;

    for (let j = 0; j < cols; j++) {
      const uFrac = j / radialSegs;
      const theta = uFrac * Math.PI * 2.0;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const absS = Math.abs(s);

      // Stealth lateral chine flare along equator (LERX blending shelf)
      const chineShelf = 1.0 + st.chine * 0.075 * Math.pow(1.0 - absS, 2.0);
      const x = st.rx * c * chineShelf;

      // Upper dorsal profile vs lower belly profile with diamond chine + flat stealth belly
      let yRel;
      if (s >= 0) {
        const shapeTop = Math.pow(absS, 1.0 + st.chine * 0.48);
        yRel = st.ryTop * shapeTop;
      } else {
        const chineBot = Math.pow(absS, 1.0 + st.chine * 0.36);
        const flatCurve = 1.0 - Math.pow(1.0 - absS, 1.0 + st.flatBottom * 2.1);
        const shapeBot = lerp(chineBot, flatCurve * (0.28 + 0.72 * chineBot), st.flatBottom * 0.78);
        yRel = -st.ryBot * shapeBot;
      }

      // Twin-engine nacelle lobe sculpture on aft fuselage (peaks at ±45 deg, recessed valley at centerline)
      if (st.twinLobe > 0.001) {
        const s2 = Math.sin(2.0 * theta);
        const lobeHump = s2 * s2;
        const centerValley = Math.pow(absS, 2.4);
        const lobeMod = 1.0 + st.twinLobe * (0.28 * lobeHump - 0.36 * centerValley);
        yRel *= lobeMod;
      }

      const y = st.yOffset + st.chineY * (1.0 - absS) + yRel;

      positions.push(x, y, st.z);
      uvs.push(uFrac * 2.0, vCoord);
    }
  }

  // CCW outward-facing side quads: (dP/dj x dP/di) = (+Y) x (+Z) = +X outward!
  for (let i = 0; i < ringCount - 1; i++) {
    const row0 = i * cols;
    const row1 = (i + 1) * cols;
    for (let j = 0; j < radialSegs; j++) {
      const a = row0 + j;
      const b = row1 + j;
      const c = row1 + j + 1;
      const d = row0 + j + 1;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const sideVertCount = ringCount * cols;

  // Optional clean watertight aft bulkhead cap (using unshared cap vertices so side wall normals stay crisp!)
  const last = rings[ringCount - 1];
  if (last.rx > 0.04 && (last.ryTop > 0.04 || last.ryBot > 0.04)) {
    const capCenterIdx = positions.length / 3;
    positions.push(0, last.yOffset, last.z);
    uvs.push(0.5, uvVScale);

    const capRimStart = positions.length / 3;
    const lastRow = (ringCount - 1) * cols;
    for (let j = 0; j < cols; j++) {
      const src = (lastRow + j) * 3;
      positions.push(positions[src], positions[src + 1], positions[src + 2]);
      uvs.push(j / radialSegs, uvVScale);
    }
    // Facing +Z outward: as j increases (CCW around +Z from +X toward +Y), (center, j, j+1) has normal +Z!
    for (let j = 0; j < radialSegs; j++) {
      indices.push(capCenterIdx, capRimStart + j, capRimStart + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld/average normals along the j = 0 and j = radialSegs seam AND nose apex for 100% seamless shading!
  const normAttr = geo.getAttribute('normal');
  const nArr = normAttr.array;

  for (let i = 0; i < ringCount; i++) {
    const i0 = (i * cols) * 3;
    const i1 = (i * cols + radialSegs) * 3;
    let nx = nArr[i0] + nArr[i1];
    let ny = nArr[i0 + 1] + nArr[i1 + 1];
    let nz = nArr[i0 + 2] + nArr[i1 + 2];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    nArr[i0] = nx; nArr[i0 + 1] = ny; nArr[i0 + 2] = nz;
    nArr[i1] = nx; nArr[i1 + 1] = ny; nArr[i1 + 2] = nz;
  }

  // Smooth nose apex normals when tip converges to a point
  if (rings[0].rx < 0.03 && rings[0].ryTop < 0.03) {
    for (let j = 0; j < cols; j++) {
      const idx = j * 3;
      nArr[idx] = 0;
      nArr[idx + 1] = 0;
      nArr[idx + 2] = -1;
    }
  }
  // Keep watertight aft cap normals crisp along +Z
  if (positions.length / 3 > sideVertCount) {
    for (let v = sideVertCount; v < positions.length / 3; v++) {
      const idx = v * 3;
      nArr[idx] = 0;
      nArr[idx + 1] = 0;
      nArr[idx + 2] = 1;
    }
  }

  normAttr.needsUpdate = true;
  return geo;
}

// 2. True NACA-00xx Supercritical Airfoil Wing / Canard / Stabilator / Tailfin Lofter
export function buildAirfoilWingGeometry(opts) {
  const {
    rootChord = 3.6,
    tipChord = 1.0,
    span = 5.0,
    sweepBack = 2.4,
    thickRoot = 0.085,
    thickTip = 0.06,
    dihedral = 0.0,
    washout = -0.02,
    mirror = 1,
    chordSegs = 14,
    spanSegs = 8,
    camber = 0.012,
    vertical = false,
  } = opts;

  // Build closed NACA airfoil perimeter profile (upper TE->LE, lower LE->TE) with cosine leading-edge clustering
  const profilePts = [];
  for (let k = 0; k <= chordSegs; k++) {
    const t = k / chordSegs;
    const xc = 0.5 * (1.0 + Math.cos(t * Math.PI)); // 1.0 (TE) -> 0.0 (LE)
    profilePts.push({ xc, side: 1 });
  }
  for (let k = 1; k <= chordSegs; k++) {
    const t = k / chordSegs;
    const xc = 0.5 * (1.0 - Math.cos(t * Math.PI)); // 0.0 (LE) -> 1.0 (TE)
    profilePts.push({ xc, side: -1 });
  }

  const profCount = profilePts.length;
  const sSign = vertical ? 1 : (mirror >= 0 ? 1 : -1);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let si = 0; si <= spanSegs; si++) {
    const sFrac = si / spanSegs;
    const chord = lerp(rootChord, tipChord, sFrac);
    const tRatio = lerp(thickRoot, thickTip, sFrac);
    const zLead = sweepBack * sFrac;
    const xSpan = sSign * span * sFrac;
    const yDihed = dihedral * sFrac;
    const twist = washout * sFrac;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);

    for (let pi = 0; pi < profCount; pi++) {
      const { xc, side } = profilePts[pi];
      // NACA 4-digit closed trailing edge thickness distribution
      const yt = 5.0 * tRatio * (
        0.2969 * Math.sqrt(Math.max(0, xc)) -
        0.1260 * xc -
        0.3516 * xc * xc +
        0.2843 * xc * xc * xc -
        0.1015 * xc * xc * xc * xc
      );
      const yc = vertical ? 0 : camber * 4.0 * xc * (1.0 - xc);
      const localZ = (xc - 0.25) * chord;
      const localY = (yc + side * yt) * chord;

      // Apply aerodynamic washout twist around quarter-chord
      const zRot = localZ * cosT - localY * sinT;
      const yRot = localZ * sinT + localY * cosT;

      const wx = xSpan;
      const wy = yDihed + yRot;
      const wz = zLead + 0.25 * chord + zRot;

      positions.push(wx, wy, wz);
      // Clean planar wing-skin UV coordinates scaled to aerospace panel size
      uvs.push(Math.abs(wx) * 0.24, wz * 0.24);
    }
  }

  // Skin quads with verified outward CCW normals for both mirror = +1 and mirror = -1
  for (let si = 0; si < spanSegs; si++) {
    const row0 = si * profCount;
    const row1 = (si + 1) * profCount;
    for (let pi = 0; pi < profCount - 1; pi++) {
      const a = row0 + pi;
      const b = row1 + pi;
      const c = row1 + pi + 1;
      const d = row0 + pi + 1;
      if (sSign > 0) {
        indices.push(a, b, c);
        indices.push(a, c, d);
      } else {
        indices.push(a, c, b);
        indices.push(a, d, c);
      }
    }
  }

  // Closed wingtip & root caps using unshared vertices so wing upper/lower shading stays sharp at the tip!
  const addEndCap = (spanRowIdx, outwardSign) => {
    const baseRow = spanRowIdx * profCount;
    let cx = 0, cy = 0, cz = 0;
    for (let pi = 0; pi < profCount - 1; pi++) {
      const src = (baseRow + pi) * 3;
      cx += positions[src];
      cy += positions[src + 1];
      cz += positions[src + 2];
    }
    const cnt = profCount - 1;
    cx /= cnt; cy /= cnt; cz /= cnt;

    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.5);

    const rimStart = positions.length / 3;
    for (let pi = 0; pi < profCount; pi++) {
      const src = (baseRow + pi) * 3;
      positions.push(positions[src], positions[src + 1], positions[src + 2]);
      uvs.push(uvs[(baseRow + pi) * 2], uvs[(baseRow + pi) * 2 + 1]);
    }
    for (let pi = 0; pi < profCount - 1; pi++) {
      if (outwardSign > 0) {
        indices.push(centerIdx, rimStart + pi + 1, rimStart + pi);
      } else {
        indices.push(centerIdx, rimStart + pi, rimStart + pi + 1);
      }
    }
  };

  addEndCap(spanSegs, sSign);  // Wingtip cap
  addEndCap(0, -sSign);        // Root cap

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  if (vertical) {
    // Rotate wing (+X span -> +Y height, +Y thickness -> -X thickness, +Z chord stays +Z!)
    geo.rotateZ(Math.PI * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

// 3. Authentic 14-Petal Overlapping Thrust-Vectoring "Turkey-Feather" Nozzle + Glowing Turbine Flameholder
export function buildSerratedNozzleGroup(outerR, innerR, length, materials = {}, petalCount = 14) {
  const group = new THREE.Group();

  const shroudMat = materials.shroudMat ?? new THREE.MeshStandardMaterial({
    color: 0x3b424d,
    metalness: 0.86,
    roughness: 0.28,
  });
  const petalMat = materials.petalMat ?? new THREE.MeshStandardMaterial({
    color: 0x22262e,
    metalness: 0.88,
    roughness: 0.26,
  });
  const petalAltMat = materials.petalAltMat ?? new THREE.MeshStandardMaterial({
    color: 0x2d333d,
    metalness: 0.84,
    roughness: 0.34,
  });
  const linerMat = materials.linerMat ?? new THREE.MeshStandardMaterial({
    color: 0x161414,
    metalness: 0.42,
    roughness: 0.72,
    side: THREE.BackSide,
  });

  // Incandescent turbine flameholder & stator core material (modulated by throttle in renderer!)
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x3e1505,
    emissive: 0xff6e1a,
    emissiveIntensity: 2.8,
    roughness: 0.38,
    metalness: 0.28,
  });

  // Forward metallic titanium shroud collar
  const collarLen = length * 0.28;
  const collarGeo = new THREE.CylinderGeometry(outerR * 1.04, outerR * 1.01, collarLen, 28, 1, false);
  collarGeo.rotateX(Math.PI * 0.5);
  const collar = new THREE.Mesh(collarGeo, shroudMat);
  collar.position.z = collarLen * 0.45;
  group.add(collar);

  // Tapered individual turkey-feather petal geometry (oriented along +Z, beveled & converging toward exit)
  const petalLen = length * 0.86;
  const baseArcW = (Math.PI * 2 * outerR) / petalCount * 1.18;
  const tipArcW = (Math.PI * 2 * innerR) / petalCount * 1.08;
  const pThick = Math.max(0.022, outerR * 0.065);

  const petalShape = new THREE.Shape();
  petalShape.moveTo(-baseArcW * 0.5, 0);
  petalShape.lineTo(baseArcW * 0.5, 0);
  petalShape.lineTo(tipArcW * 0.5, petalLen * 0.86);
  petalShape.lineTo(0, petalLen); // Serrated stealth sawtooth tip!
  petalShape.lineTo(-tipArcW * 0.5, petalLen * 0.86);
  petalShape.closePath();

  const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: pThick,
    bevelEnabled: true,
    bevelThickness: pThick * 0.25,
    bevelSize: pThick * 0.2,
    bevelSegments: 1,
  });
  // Orient shape so +Y (petalLen) runs along +Z, thickness along +Y
  petalGeo.rotateX(Math.PI * 0.5);
  petalGeo.translate(0, -pThick * 0.5, 0);
  petalGeo.computeVertexNormals();

  const pitchAngle = Math.atan2(outerR - innerR, petalLen);
  for (let k = 0; k < petalCount; k++) {
    const ang = (k / petalCount) * Math.PI * 2.0;
    const isOuter = k % 2 === 0;
    const rPivot = outerR * (isOuter ? 0.99 : 0.945);

    const holder = new THREE.Group();
    holder.rotation.z = ang;

    const petal = new THREE.Mesh(petalGeo, isOuter ? petalMat : petalAltMat);
    petal.position.set(0, rPivot, collarLen * 0.65);
    petal.rotation.x = pitchAngle; // Converge inward toward exit!
    holder.add(petal);
    group.add(holder);
  }

  // Dark inner ceramic-carbon exhaust liner tube
  const linerGeo = new THREE.CylinderGeometry(outerR * 0.88, innerR * 0.92, length * 1.06, 24, 1, true);
  linerGeo.rotateX(Math.PI * 0.5);
  const liner = new THREE.Mesh(linerGeo, linerMat);
  liner.position.z = length * 0.52;
  group.add(liner);

  // Recessed incandescent orange-amber turbine flameholder backplate, concentric rings & radial stator vanes
  const throatZ = length * 0.14;
  const backDisk = new THREE.Mesh(new THREE.CircleGeometry(outerR * 0.84, 20), coreMat);
  backDisk.position.z = throatZ;
  group.add(backDisk);

  const hubConeGeo = new THREE.ConeGeometry(outerR * 0.24, length * 0.34, 14);
  hubConeGeo.rotateX(Math.PI * 0.5);
  const hubCone = new THREE.Mesh(hubConeGeo, coreMat);
  hubCone.position.z = throatZ + length * 0.15;
  group.add(hubCone);

  for (const rFrac of [0.46, 0.70]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(outerR * rFrac, outerR * 0.042, 8, 22), coreMat);
    ring.position.z = throatZ + length * 0.12;
    group.add(ring);
  }

  // 8 radial afterburner spraybar / stator vanes
  const vaneGeo = new THREE.BoxGeometry(outerR * 1.62, outerR * 0.055, outerR * 0.07);
  for (let v = 0; v < 4; v++) {
    const vane = new THREE.Mesh(vaneGeo, coreMat);
    vane.position.z = throatZ + length * 0.13;
    vane.rotation.z = (v * Math.PI) / 4;
    group.add(vane);
  }

  group.userData.coreMat = coreMat;
  return group;
}

// 4. Recessed Cockpit Tub + ACES-II Ejection Seat + Sculpted Fighter Pilot + Lofted Translucent Bubble Canopy
export function buildCanopyAndPilotGroup(opts = {}) {
  const {
    length = 3.55,
    width = 1.02,
    height = 0.66,
    tintColor = 0xc89e46,
    opacity = 0.56,
    frameMat = null,
    darkMat = null,
  } = opts;

  const group = new THREE.Group();

  const tubMat = darkMat ?? new THREE.MeshStandardMaterial({
    color: 0x15181e,
    metalness: 0.28,
    roughness: 0.78,
  });
  const archMat = frameMat ?? new THREE.MeshStandardMaterial({
    color: 0x2e3540,
    metalness: 0.72,
    roughness: 0.30,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, metalness: 0.32, roughness: 0.68 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x2f362e, metalness: 0.10, roughness: 0.85 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf2c622, metalness: 0.25, roughness: 0.45 });
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x3b4438, metalness: 0.12, roughness: 0.78 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.48, roughness: 0.26 });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x181c22,
    metalness: 0.92,
    roughness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });

  // Recessed dark cockpit tub floor & glare-shield coaming
  const tub = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.22, length * 0.66), tubMat);
  tub.position.set(0, -0.06, 0.04);
  group.add(tub);

  const coaming = new THREE.Mesh(new THREE.BoxGeometry(width * 0.66, 0.20, 0.48), tubMat);
  coaming.position.set(0, 0.10, -length * 0.24);
  coaming.rotation.x = 0.18;
  group.add(coaming);

  // Angled glowing green HUD combiner glass pane visible inside forward windscreen!
  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.34, height * 0.36),
    new THREE.MeshBasicMaterial({
      color: 0x38ff7a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  hudGlass.position.set(0, 0.28, -length * 0.21);
  hudGlass.rotation.x = 0.38;
  group.add(hudGlass);

  // Inclined ACES-II Ejection Seat (angled back 18 deg)
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0, 0.04, 0.18);
  seatGroup.rotation.x = -0.30; // Recline seatback aft (+Z)

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.46, 0.56, 0.12), seatMat);
  seatBack.position.set(0, 0.26, 0.14);
  seatGroup.add(seatBack);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(width * 0.34, 0.20, 0.16), cushionMat);
  headrest.position.set(0, 0.54, 0.12);
  seatGroup.add(headrest);

  // Side bolsters & yellow ejection pull handle
  for (const s of [-1, 1]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.18), seatMat);
    bolster.position.set(s * width * 0.24, 0.24, 0.08);
    seatGroup.add(bolster);
  }
  const pullHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 12), yellowMat);
  pullHandle.position.set(0, 0.02, -0.14);
  pullHandle.rotation.x = Math.PI * 0.35;
  seatGroup.add(pullHandle);
  group.add(seatGroup);

  // Sculpted Fighter Pilot Figure (flight-suit torso, shoulders, HGU-55 helmet & reflective dark visor)
  const pilotGroup = new THREE.Group();
  pilotGroup.position.set(0, 0.06, 0.10);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 12), suitMat);
  torso.scale.set(1.22, 1.0, 0.86);
  torso.position.set(0, 0.16, 0.02);
  pilotGroup.add(torso);

  for (const s of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), suitMat);
    shoulder.position.set(s * 0.21, 0.24, 0.02);
    pilotGroup.add(shoulder);
  }

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), helmetMat);
  helmet.scale.set(0.94, 1.04, 1.08);
  helmet.position.set(0, 0.43, 0.0);
  pilotGroup.add(helmet);

  // Reflective dark gold/smoke visor curving over front of helmet (-Z)
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 14, 10, -Math.PI * 0.84, Math.PI * 0.68, Math.PI * 0.28, Math.PI * 0.38),
    visorMat,
  );
  visor.position.set(0, 0.43, -0.015);
  pilotGroup.add(visor);

  const mask = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 8), seatMat);
  mask.rotation.x = -Math.PI * 0.45;
  mask.position.set(0, 0.35, -0.13);
  pilotGroup.add(mask);
  group.add(pilotGroup);

  // Smooth Lofted Teardrop Bubble Canopy Glass (upper half dome lofted smoothly from windscreen nose to dorsal fairing)
  const halfL = length * 0.5;
  const hw = width * 0.5;
  const domeStations = [
    { z: -halfL, rx: 0.01, ryTop: 0.01, ryBot: 0.005, yOffset: 0.02, chine: 0.25 },
    { z: -halfL * 0.80, rx: hw * 0.52, ryTop: height * 0.42, ryBot: 0.03, yOffset: 0.03, chine: 0.15 },
    { z: -halfL * 0.50, rx: hw * 0.84, ryTop: height * 0.82, ryBot: 0.04, yOffset: 0.04, chine: 0.08 },
    { z: -halfL * 0.18, rx: hw * 0.99, ryTop: height * 1.00, ryBot: 0.04, yOffset: 0.04, chine: 0.05 },
    { z: halfL * 0.16, rx: hw * 0.96, ryTop: height * 0.94, ryBot: 0.04, yOffset: 0.04, chine: 0.05 },
    { z: halfL * 0.52, rx: hw * 0.74, ryTop: height * 0.66, ryBot: 0.03, yOffset: 0.03, chine: 0.10 },
    { z: halfL * 0.82, rx: hw * 0.40, ryTop: height * 0.32, ryBot: 0.02, yOffset: 0.02, chine: 0.20 },
    { z: halfL, rx: 0.01, ryTop: 0.01, ryBot: 0.005, yOffset: 0.01, chine: 0.30 },
  ];
  const glassGeo = loftAirframeGeometry(domeStations, 28, 2);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: tintColor,
    transparent: true,
    opacity,
    roughness: 0.06,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.2,
    depthWrite: false,
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // Flush metallic canopy sill rails (port & starboard) + sleek windscreen bow arch frame
  for (const s of [-1, 1]) {
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, -halfL * 0.96),
      new THREE.Vector3(s * hw * 0.80, 0.03, -halfL * 0.45),
      new THREE.Vector3(s * hw * 0.98, 0.04, 0.0),
      new THREE.Vector3(s * hw * 0.72, 0.03, halfL * 0.55),
      new THREE.Vector3(0, 0.01, halfL * 0.96),
    ]);
    const sillMesh = new THREE.Mesh(new THREE.TubeGeometry(sillCurve, 22, 0.028, 7, false), archMat);
    group.add(sillMesh);
  }

  // Curved canopy bow arch behind windscreen
  const archPts = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    archPts.push(new THREE.Vector3(
      Math.cos(a) * hw * 0.93,
      0.04 + Math.sin(a) * height * 0.93,
      -halfL * 0.34 + Math.sin(a) * 0.16,
    ));
  }
  const archCurve = new THREE.CatmullRomCurve3(archPts);
  const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 18, 0.026, 8, false), archMat);
  group.add(archMesh);

  return group;
}

// 5. Sculpted Swept Stealth Caret / DSI Air Intake Scoop + Dark Recessed Tunnel + Turbofan Compressor Blade Disk
export function buildCaretIntakeGroup(side, opts = {}, materials = {}) {
  const {
    length = 3.4,
    width = 0.62,
    height = 0.54,
    cantAngle = 0.22,
  } = opts;

  const s = side >= 0 ? 1 : -1;
  const group = new THREE.Group();

  const outerMat = materials.outerMat ?? new THREE.MeshStandardMaterial({
    color: 0x5c6878,
    metalness: 0.58,
    roughness: 0.36,
  });
  const lipMat = materials.lipMat ?? new THREE.MeshStandardMaterial({
    color: 0x3a4350,
    metalness: 0.66,
    roughness: 0.32,
  });
  const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x090b0e,
    metalness: 0.20,
    roughness: 0.90,
  });
  const fanMat = new THREE.MeshStandardMaterial({
    color: 0x8e99a6,
    metalness: 0.88,
    roughness: 0.24,
  });

  // Sculpted lofted intake trunk tapering seamlessly into the aft fuselage flank
  const halfL = length * 0.5;
  const hw = width * 0.5;
  const hh = height * 0.5;
  const ductStations = [
    { z: -halfL, rx: hw * 0.96, ryTop: hh * 0.96, ryBot: hh * 0.92, yOffset: 0, chine: 0.65, flatBottom: 0.5 },
    { z: -halfL * 0.55, rx: hw * 1.02, ryTop: hh * 1.00, ryBot: hh * 0.95, yOffset: 0.01, chine: 0.55, flatBottom: 0.5 },
    { z: halfL * 0.15, rx: hw * 0.94, ryTop: hh * 0.92, ryBot: hh * 0.86, yOffset: 0.02, chine: 0.45, flatBottom: 0.4 },
    { z: halfL * 0.72, rx: hw * 0.68, ryTop: hh * 0.70, ryBot: hh * 0.62, yOffset: 0.03, chine: 0.35, flatBottom: 0.3 },
    { z: halfL, rx: 0.04, ryTop: 0.04, ryBot: 0.04, yOffset: 0.04, chine: 0.2, flatBottom: 0.2 },
  ];
  const ductGeo = loftAirframeGeometry(ductStations, 18, 2);
  const ductMesh = new THREE.Mesh(ductGeo, outerMat);
  ductMesh.rotation.z = -s * cantAngle;
  group.add(ductMesh);

  // Raked forward stealth caret splitter upper & outer cowling lip
  const lipTop = new THREE.Mesh(new THREE.BoxGeometry(width * 1.02, 0.055, 0.58), lipMat);
  lipTop.position.set(0, hh * 0.96, -halfL - 0.14);
  lipTop.rotation.y = s * 0.32;
  lipTop.rotation.z = -s * cantAngle;
  group.add(lipTop);

  // Dark recessed intake mouth cavity
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, height * 0.74, 0.36), cavityMat);
  mouth.position.set(0, 0, -halfL + 0.16);
  mouth.rotation.z = -s * cantAngle;
  group.add(mouth);

  // Metallic turbofan compressor spinner & radial fan blade disk visible inside the intake throat
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 0, -halfL + 0.04);
  const fanR = Math.min(hw, hh) * 0.68;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(fanR * 0.30, 0.14, 10), fanMat);
  spinner.rotation.x = -Math.PI * 0.5;
  spinner.position.z = -0.04;
  fanGroup.add(spinner);

  const bladeGeo = new THREE.BoxGeometry(fanR * 1.88, fanR * 0.12, 0.025);
  for (let b = 0; b < 6; b++) {
    const blade = new THREE.Mesh(bladeGeo, fanMat);
    blade.rotation.z = (b * Math.PI) / 6;
    blade.rotation.x = 0.24;
    fanGroup.add(blade);
  }
  group.add(fanGroup);

  return group;
}
