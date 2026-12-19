// Kestrel Horizon V4 — AAA Parametric Lofted PBR Fighters (KF-21 Vanguard, VX-14 Kestrel, A-12 Ironhawk),
// Lofted Su-57/MiG-29 Aggressor Bandit, and Carrier Deck-Parked Folded-Wing Jets.

import * as THREE from '../vendor/three.module.min.js';
import {
  buildAirfoilWingGeometry,
  buildCanopyAndPilotGroup,
  buildCaretIntakeGroup,
  buildSerratedNozzleGroup,
  loftAirframeGeometry,
} from './airframeLofter.js';
import {
  createAfterburnerPlumeGroup,
  createTransonicVaporGroup,
} from './skyAndVfxShaders.js';

// Tri-Map PBR material helper (Albedo + Sobel NormalMap + RoughnessMap + PMREM sky reflections)
function makeAirframeMaterial(textures, colorHex, metalness = 0.58, roughness = 1.0, normalStrength = 0.85) {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    map: textures.aircraftSkin,
    normalMap: textures.aircraftNormal,
    normalScale: new THREE.Vector2(normalStrength, normalStrength),
    roughnessMap: textures.aircraftRoughness,
    metalness,
    roughness,
    envMapIntensity: 1.45,
  });
}

function makeSolidMetalMaterial(colorHex, metalness = 0.82, roughness = 0.28) {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    metalness,
    roughness,
    envMapIntensity: 1.35,
  });
}

// Carrier-grade detailed tricycle landing gear (twin nose wheel, oleo struts, torque-links, bay doors, spotlight & arrestor hook)
function buildDetailedGearGroup(opts) {
  const {
    noseZ = -4.2,
    mainX = 1.78,
    mainZ = 0.90,
    gearHeight = 1.88,
    twinNose = true,
    flareTex = null,
    arrestorHook = true,
    hookZ = 3.25,
  } = opts;

  const group = new THREE.Group();
  const strutMat = makeSolidMetalMaterial(0xd6dce4, 0.65, 0.32);
  const chromeMat = makeSolidMetalMaterial(0xeef4fa, 0.94, 0.12);
  const bayDoorMat = makeSolidMetalMaterial(0x505a68, 0.45, 0.48);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, metalness: 0.08, roughness: 0.86 });
  const rimMat = makeSolidMetalMaterial(0xc0c8d2, 0.80, 0.28);

  const addWheel = (x, y, z, radius, width) => {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), tireMat);
    tire.rotation.z = Math.PI * 0.5;
    tire.position.set(x, y, z);
    group.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.02, 12), rimMat);
    hub.rotation.z = Math.PI * 0.5;
    hub.position.set(x, y, z);
    group.add(hub);
  };

  // --- NOSE GEAR ---
  const noseWheelR = 0.25;
  const noseAxleY = -gearHeight + noseWheelR;
  const noseTopY = -0.34;
  const noseLen = Math.max(0.4, noseTopY - noseAxleY);

  // Upper painted cylinder + lower chrome oleo piston
  const noseUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, noseLen * 0.58, 12), strutMat);
  noseUpper.position.set(0, noseTopY - noseLen * 0.29, noseZ);
  group.add(noseUpper);

  const noseOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.055, noseLen * 0.50, 10), chromeMat);
  noseOleo.position.set(0, noseAxleY + noseLen * 0.25, noseZ);
  group.add(noseOleo);

  // Forward drag brace + scissor torque link
  const noseBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, noseLen * 0.65, 8), strutMat);
  noseBrace.position.set(0, noseTopY - noseLen * 0.30, noseZ - 0.24);
  noseBrace.rotation.x = 0.42;
  group.add(noseBrace);

  const torqueLink = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.16), strutMat);
  torqueLink.position.set(0, noseAxleY + 0.36, noseZ + 0.09);
  torqueLink.rotation.x = 0.25;
  group.add(torqueLink);

  // Twin or single nose wheel + axle bar
  if (twinNose) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.44, 8), chromeMat);
    axle.rotation.z = Math.PI * 0.5;
    axle.position.set(0, noseAxleY, noseZ);
    group.add(axle);
    addWheel(-0.16, noseAxleY, noseZ, noseWheelR, 0.14);
    addWheel(0.16, noseAxleY, noseZ, noseWheelR, 0.14);
  } else {
    addWheel(0, noseAxleY, noseZ, noseWheelR, 0.20);
  }

  // Open nose gear bay doors
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 1.15), bayDoorMat);
    door.position.set(s * 0.34, noseTopY - 0.12, noseZ + 0.18);
    door.rotation.z = s * 0.15;
    group.add(door);
  }

  // Nose landing spotlight + additive bloom sprite
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
  );
  lamp.position.set(0, noseTopY - noseLen * 0.44, noseZ - 0.13);
  group.add(lamp);
  if (flareTex) {
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xfff0c4,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    spr.scale.set(1.45, 1.45, 1);
    spr.position.set(0, noseTopY - noseLen * 0.44, noseZ - 0.18);
    group.add(spr);
  }

  // --- MAIN LANDING GEAR (PORT & STARBOARD) ---
  const mainWheelR = 0.35;
  const mainAxleY = -gearHeight + mainWheelR;
  const mainTopY = -0.26;
  const mainLen = Math.max(0.45, mainTopY - mainAxleY);

  for (const s of [-1, 1]) {
    const mx = s * mainX;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, mainLen * 0.62, 12), strutMat);
    upper.position.set(mx * 0.96, mainTopY - mainLen * 0.30, mainZ);
    upper.rotation.z = -s * 0.08;
    group.add(upper);

    const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, mainLen * 0.48, 10), chromeMat);
    oleo.position.set(mx, mainAxleY + mainLen * 0.24, mainZ);
    group.add(oleo);

    // Diagonal inboard retraction brace
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, mainLen * 0.78, 8), strutMat);
    brace.position.set(mx - s * 0.34, mainTopY - mainLen * 0.32, mainZ - 0.14);
    brace.rotation.z = s * 0.52;
    group.add(brace);

    // Scissor torque links
    const link = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.18), strutMat);
    link.position.set(mx, mainAxleY + 0.42, mainZ + 0.10);
    link.rotation.x = 0.28;
    group.add(link);

    // Main tire slightly outboard of strut
    addWheel(mx + s * 0.15, mainAxleY, mainZ, mainWheelR, 0.28);

    // Main gear bay door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 1.35), bayDoorMat);
    door.position.set(mx - s * 0.36, mainTopY - 0.18, mainZ - 0.06);
    door.rotation.z = -s * 0.16;
    group.add(door);
  }

  // Naval Carrier Arrestor Tailhook under aft belly!
  if (arrestorHook) {
    const hookGroup = new THREE.Group();
    hookGroup.position.set(0, -0.34, hookZ);
    const shankMat = makeSolidMetalMaterial(0x22262c, 0.62, 0.36);
    const stripeMat = makeSolidMetalMaterial(0xe8eef4, 0.35, 0.42);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 1.75, 8), shankMat);
    shank.rotation.x = Math.PI * 0.5 - 0.22;
    shank.position.set(0, -0.18, 0.85);
    hookGroup.add(shank);
    // White carrier-hook visibility bands
    for (const d of [0.55, 1.05, 1.45]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.14, 8), stripeMat);
      band.rotation.x = Math.PI * 0.5 - 0.22;
      band.position.set(0, -d * 0.21, d);
      hookGroup.add(band);
    }
    const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 12, Math.PI * 1.25), chromeMat);
    shoe.rotation.y = Math.PI * 0.5;
    shoe.rotation.z = -0.35;
    shoe.position.set(0, -0.44, 1.74);
    hookGroup.add(shoe);
    group.add(hookGroup);
  }

  return group;
}

// Recessed dorsal speedbrake well + beveled door + twin chrome hydraulic actuators
function buildAirbrakeSystem(root, yPos, zPos, width, length, doorMat, accentMat) {
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x161a20, metalness: 0.45, roughness: 0.72 });
  const ribMat = makeSolidMetalMaterial(0x3a424d, 0.72, 0.35);
  const chromeMat = makeSolidMetalMaterial(0xe2e8f0, 0.92, 0.14);

  // Recessed speedbrake well embedded on dorsal spine
  const bay = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.06, length * 0.92), bayMat);
  bay.position.set(0, yPos - 0.015, zPos + length * 0.5);
  root.add(bay);
  for (let r = 0; r < 3; r++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.05, 0.05), ribMat);
    rib.position.set(0, yPos - 0.01, zPos + length * (0.26 + r * 0.24));
    root.add(rib);
  }

  const pivot = new THREE.Group();
  pivot.position.set(0, yPos, zPos);

  // Sculpted beveled stealth brake door
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  shape.moveTo(-hw * 0.86, 0);
  shape.lineTo(hw * 0.86, 0);
  shape.lineTo(hw, length * 0.25);
  shape.lineTo(hw * 0.90, length);
  shape.lineTo(-hw * 0.90, length);
  shape.lineTo(-hw, length * 0.25);
  shape.closePath();

  const doorGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 1,
  });
  doorGeo.rotateX(Math.PI * 0.5);
  doorGeo.translate(0, 0.055, 0);
  doorGeo.computeVertexNormals();

  const panel = new THREE.Mesh(doorGeo, doorMat);
  pivot.add(panel);

  // Subtle warning trim stripe along aft lip of speedbrake
  const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.02, 0.14), accentMat);
  lip.position.set(0, 0.072, length * 0.90);
  pivot.add(lip);

  // Twin chrome hydraulic actuators underneath
  for (const s of [-1, 1]) {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.68, 8), chromeMat);
    piston.position.set(s * width * 0.24, -0.18, length * 0.48);
    piston.rotation.x = 0.48;
    pivot.add(piston);
  }

  root.add(pivot);
  return pivot;
}

// Detailed AIM-120 AMRAAM / AIM-9X Sidewinder missiles with sculpted pylons & cruciform fins
function addDetailedUnderwingMissiles(group, positions, pylonMat) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8ee, metalness: 0.38, roughness: 0.34 });
  const radomeMat = new THREE.MeshStandardMaterial({ color: 0x262c34, metalness: 0.55, roughness: 0.28 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xd49c1a, metalness: 0.30, roughness: 0.40 });
  const finMat = makeSolidMetalMaterial(0x363e48, 0.72, 0.34);

  const list = [];
  for (let i = 0; i < positions.length; i++) {
    const [x, y, z, scale = 1.0] = positions[i];
    const isOuter = Math.abs(x) > 3.6;

    // Permanent sculpted aerodynamic underwing pylon (stays on wing even after launch!)
    const pylon = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.55,
        tipChord: 1.25,
        span: 0.34,
        sweepBack: 0.18,
        thickRoot: 0.09,
        thickTip: 0.07,
        camber: 0,
        vertical: true,
        chordSegs: 6,
        spanSegs: 2,
      }),
      pylonMat,
    );
    pylon.position.set(x, y + 0.05, z - 0.72);
    group.add(pylon);

    const m = new THREE.Group();
    m.position.set(x, y, z);
    m.scale.setScalar(scale);

    const len = isOuter ? 2.45 : 2.85;
    const rad = isOuter ? 0.072 : 0.088;

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 12), bodyMat);
    tube.rotation.x = Math.PI * 0.5;
    m.add(tube);

    // Tactical warhead band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, 0.11, 12), bandMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.z = -len * 0.22;
    m.add(band);

    // Seeker nose cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 0.44, 12), radomeMat);
    cone.rotation.x = -Math.PI * 0.5;
    cone.position.z = -len * 0.5 - 0.22;
    m.add(cone);

    // Cruciform (X-pattern) tail control fins & mid-body/forward guidance fins
    for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(rad * 5.2, 0.022, 0.36), finMat);
      tailFin.position.z = len * 0.40;
      tailFin.rotation.z = ang;
      m.add(tailFin);

      const midFin = new THREE.Mesh(new THREE.BoxGeometry(rad * 3.8, 0.02, 0.32), finMat);
      midFin.position.z = isOuter ? -len * 0.36 : 0.02;
      midFin.rotation.z = ang;
      m.add(midFin);
    }

    group.add(m);
    list.push(m);
  }
  return list;
}

function addNavLights(group, portPos, stbdPos, tailPositions, flareTex) {
  const addLight = (pos, colorHex, size = 1.15) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    bulb.position.set(...pos);
    group.add(bulb);
    if (flareTex) {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: flareTex,
          color: colorHex,
          transparent: true,
          opacity: 0.86,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spr.scale.set(size, size, 1);
      spr.position.set(...pos);
      group.add(spr);
    }
  };
  addLight(portPos, 0xff2822, 1.32);
  addLight(stbdPos, 0x22ff6a, 1.32);
  for (const tp of tailPositions) addLight(tp, 0xffffff, 0.92);
}

// =================================================================================================
// 1. KF-21 VANGUARD — Cover Star 5th-Gen Stealth Twin-Tail Air-Superiority Fighter
// =================================================================================================
function buildKF21(textures) {
  const root = new THREE.Group();
  const skinMat = makeAirframeMaterial(textures, 0x9faeb9, 0.60, 1.0, 0.85);
  const darkMat = makeAirframeMaterial(textures, 0x4c5868, 0.56, 1.04, 0.85);
  const radomeMat = makeAirframeMaterial(textures, 0x626e7c, 0.34, 1.15, 0.45);
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xd96420, metalness: 0.40, roughness: 0.38 });
  const metalTrimMat = makeSolidMetalMaterial(0x2c323c, 0.84, 0.28);

  // Continuous 20-station diamond-chined stealth fuselage blending smoothly from pointed radome -> LERX -> twin nacelles!
  const stations = [
    { z: -7.25, rx: 0.008, ryTop: 0.008, ryBot: 0.008, yOffset: -0.04, chine: 0.80, chineY: 0.0, twinLobe: 0, flatBottom: 0.1 },
    { z: -6.70, rx: 0.24, ryTop: 0.16, ryBot: 0.14, yOffset: -0.04, chine: 0.88, chineY: -0.01, twinLobe: 0, flatBottom: 0.25 },
    { z: -6.00, rx: 0.48, ryTop: 0.28, ryBot: 0.24, yOffset: -0.03, chine: 0.92, chineY: -0.02, twinLobe: 0, flatBottom: 0.35 },
    { z: -5.25, rx: 0.68, ryTop: 0.38, ryBot: 0.32, yOffset: -0.02, chine: 0.94, chineY: -0.02, twinLobe: 0, flatBottom: 0.45 },
    { z: -4.45, rx: 0.88, ryTop: 0.48, ryBot: 0.38, yOffset: 0.00, chine: 0.95, chineY: -0.03, twinLobe: 0, flatBottom: 0.58 },
    { z: -3.65, rx: 1.08, ryTop: 0.56, ryBot: 0.44, yOffset: 0.03, chine: 0.95, chineY: -0.03, twinLobe: 0, flatBottom: 0.68 },
    { z: -2.85, rx: 1.32, ryTop: 0.60, ryBot: 0.48, yOffset: 0.05, chine: 0.95, chineY: -0.04, twinLobe: 0, flatBottom: 0.76 },
    { z: -2.05, rx: 1.56, ryTop: 0.64, ryBot: 0.50, yOffset: 0.06, chine: 0.94, chineY: -0.04, twinLobe: 0.05, flatBottom: 0.80 },
    { z: -1.25, rx: 1.78, ryTop: 0.68, ryBot: 0.52, yOffset: 0.06, chine: 0.92, chineY: -0.04, twinLobe: 0.12, flatBottom: 0.82 },
    { z: -0.45, rx: 1.88, ryTop: 0.72, ryBot: 0.54, yOffset: 0.06, chine: 0.90, chineY: -0.04, twinLobe: 0.22, flatBottom: 0.82 },
    { z: 0.35, rx: 1.86, ryTop: 0.72, ryBot: 0.54, yOffset: 0.06, chine: 0.86, chineY: -0.03, twinLobe: 0.35, flatBottom: 0.80 },
    { z: 1.15, rx: 1.78, ryTop: 0.68, ryBot: 0.52, yOffset: 0.06, chine: 0.80, chineY: -0.02, twinLobe: 0.52, flatBottom: 0.76 },
    { z: 1.95, rx: 1.66, ryTop: 0.64, ryBot: 0.49, yOffset: 0.05, chine: 0.74, chineY: -0.01, twinLobe: 0.68, flatBottom: 0.70 },
    { z: 2.65, rx: 1.52, ryTop: 0.60, ryBot: 0.46, yOffset: 0.05, chine: 0.68, chineY: 0.00, twinLobe: 0.82, flatBottom: 0.64 },
    { z: 3.30, rx: 1.38, ryTop: 0.56, ryBot: 0.44, yOffset: 0.05, chine: 0.60, chineY: 0.01, twinLobe: 0.90, flatBottom: 0.56 },
    { z: 3.88, rx: 1.26, ryTop: 0.52, ryBot: 0.42, yOffset: 0.05, chine: 0.52, chineY: 0.02, twinLobe: 0.94, flatBottom: 0.48 },
    { z: 4.35, rx: 1.16, ryTop: 0.48, ryBot: 0.39, yOffset: 0.04, chine: 0.44, chineY: 0.02, twinLobe: 0.96, flatBottom: 0.40 },
    { z: 4.72, rx: 1.08, ryTop: 0.45, ryBot: 0.37, yOffset: 0.04, chine: 0.38, chineY: 0.02, twinLobe: 0.96, flatBottom: 0.34 },
    { z: 4.98, rx: 1.02, ryTop: 0.42, ryBot: 0.35, yOffset: 0.04, chine: 0.32, chineY: 0.02, twinLobe: 0.92, flatBottom: 0.30 },
    { z: 5.10, rx: 0.96, ryTop: 0.39, ryBot: 0.33, yOffset: 0.04, chine: 0.28, chineY: 0.02, twinLobe: 0.88, flatBottom: 0.26 },
  ];

  const fuseMesh = new THREE.Mesh(loftAirframeGeometry(stations, 40, 3), skinMat);
  root.add(fuseMesh);

  // Subtle dielectric radome nose tip sleeve + precision stainless pitot nose probe
  const radomeStations = stations.slice(0, 4).map((st) => ({
    ...st,
    rx: st.rx * 1.012,
    ryTop: st.ryTop * 1.012,
    ryBot: st.ryBot * 1.012,
  }));
  root.add(new THREE.Mesh(loftAirframeGeometry(radomeStations, 32, 2), radomeMat));

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.024, 0.58, 8), makeSolidMetalMaterial(0xd8e0e8, 0.92, 0.16));
  pitot.rotation.x = Math.PI * 0.5;
  pitot.position.set(0, -0.04, -7.52);
  root.add(pitot);

  // Central stealth beaver-tail avionics sting between twin nozzles
  const sting = new THREE.Mesh(
    loftAirframeGeometry([
      { z: 4.40, rx: 0.18, ryTop: 0.22, ryBot: 0.16, yOffset: 0.04, chine: 0.8 },
      { z: 5.15, rx: 0.15, ryTop: 0.15, ryBot: 0.11, yOffset: 0.04, chine: 0.85 },
      { z: 5.75, rx: 0.06, ryTop: 0.06, ryBot: 0.05, yOffset: 0.04, chine: 0.9 },
      { z: 5.98, rx: 0.006, ryTop: 0.006, ryBot: 0.006, yOffset: 0.04, chine: 0.9 },
    ], 16, 2),
    darkMat,
  );
  root.add(sting);

  // Twin swept stealth caret air intakes hugging fuselage flanks + compressor disks
  for (const s of [-1, 1]) {
    const intake = buildCaretIntakeGroup(s, { length: 3.45, width: 0.68, height: 0.52, cantAngle: 0.24 }, {
      outerMat: darkMat,
      lipMat: skinMat,
    });
    intake.position.set(s * 1.24, -0.04, -1.55);
    root.add(intake);
  }

  // Blended forward LERX strakes + swept diamond-trapezoid NACA airfoil main wings
  for (const s of [-1, 1]) {
    const lerx = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.90,
        tipChord: 0.95,
        span: 0.82,
        sweepBack: 1.95,
        thickRoot: 0.075,
        thickTip: 0.045,
        camber: 0.008,
        mirror: s,
        chordSegs: 10,
        spanSegs: 4,
      }),
      skinMat,
    );
    lerx.position.set(s * 0.92, 0.01, -3.55);
    root.add(lerx);

    const wing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 4.45,
        tipChord: 1.05,
        span: 5.18,
        sweepBack: 2.92,
        thickRoot: 0.068,
        thickTip: 0.046,
        dihedral: -0.08,
        washout: -0.025,
        camber: 0.014,
        mirror: s,
        chordSegs: 16,
        spanSegs: 8,
      }),
      skinMat,
    );
    wing.position.set(s * 1.28, -0.03, -1.62);
    root.add(wing);

    // Wingtip AIM-9X launch rail + subtle squadron flash
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 1.72), metalTrimMat);
    rail.position.set(s * 6.47, -0.10, 1.85);
    root.add(rail);

    const flash = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.028, 0.42), accentMat);
    flash.position.set(s * 5.72, -0.02, 1.72);
    root.add(flash);
  }

  // Swept all-moving NACA stealth horizontal stabilators
  for (const s of [-1, 1]) {
    const stab = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.02,
        tipChord: 0.72,
        span: 2.62,
        sweepBack: 1.24,
        thickRoot: 0.056,
        thickTip: 0.040,
        dihedral: -0.05,
        camber: 0,
        mirror: s,
        chordSegs: 12,
        spanSegs: 6,
      }),
      darkMat,
    );
    stab.position.set(s * 1.02, 0.02, 3.22);
    root.add(stab);
  }

  // Twin outward-canted (26 deg) NACA stealth vertical tailfins + ECM tip pods
  for (const s of [-1, 1]) {
    const finGroup = new THREE.Group();
    finGroup.position.set(s * 0.96, 0.30, 2.48);
    finGroup.rotation.z = -s * 0.454; // 26 degrees outward stealth cant!

    const fin = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.65,
        tipChord: 0.90,
        span: 2.38,
        sweepBack: 1.52,
        thickRoot: 0.055,
        thickTip: 0.038,
        camber: 0,
        vertical: true,
        chordSegs: 12,
        spanSegs: 6,
      }),
      darkMat,
    );
    finGroup.add(fin);

    // Subtle low-vis squadron tail band + RWR tip sensor cap
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.18, 0.88), accentMat);
    band.position.set(0, 2.08, 1.90);
    finGroup.add(band);

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.78, 8), metalTrimMat);
    pod.rotation.x = Math.PI * 0.5;
    pod.position.set(0, 2.38, 1.92);
    finGroup.add(pod);

    root.add(finGroup);
  }

  // Gold-iridescent translucent bubble canopy + pilot + ACES-II seat + glowing HUD combiner
  const canopyGroup = buildCanopyAndPilotGroup({
    length: 3.65,
    width: 1.02,
    height: 0.66,
    tintColor: 0xc89e46,
    opacity: 0.56,
    frameMat: metalTrimMat,
  });
  canopyGroup.position.set(0, 0.44, -2.62);
  root.add(canopyGroup);

  // Twin 14-petal overlapping serrated vectoring nozzles with glowing incandescent turbine throats!
  const turbineMats = [];
  for (const s of [-1, 1]) {
    const noz = buildSerratedNozzleGroup(0.45, 0.33, 1.08, { shroudMat: darkMat }, 14);
    noz.position.set(s * 0.56, 0.04, 4.86);
    root.add(noz);
    turbineMats.push(noz.userData.coreMat);
  }

  // Recessed dorsal speedbrake bay + beveled hydraulic brake door
  const airbrakePivot = buildAirbrakeSystem(root, 0.70, 0.68, 0.88, 1.82, darkMat, accentMat);

  // Hinged trailing-edge flaperons
  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.07, 2.25);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.065, 0.50), darkMat);
    fl.position.set(s * 2.88, -0.02, 0.25);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  // Carrier-grade landing gear (exact wheel contact at y = -1.88 matching config.js!)
  const gearGroup = buildDetailedGearGroup({
    noseZ: -4.45,
    mainX: 1.78,
    mainZ: 0.90,
    gearHeight: 1.88,
    twinNose: true,
    flareTex: textures.flareSprite,
    arrestorHook: true,
    hookZ: 3.25,
  });
  root.add(gearGroup);

  // Volumetric shader afterburner plumes & transonic vapor group
  const burnerGroup = createAfterburnerPlumeGroup([[-0.56, 0.04, 5.85], [0.56, 0.04, 5.85]], 4.4, 0.31);
  root.add(burnerGroup);

  const vaporCone = createTransonicVaporGroup({ wingSpan: 13.0 });
  root.add(vaporCone);

  const missiles = addDetailedUnderwingMissiles(root, [
    [-2.45, -0.38, 0.78, 1.0],
    [2.45, -0.38, 0.78, 1.0],
    [-4.15, -0.34, 1.44, 0.94],
    [4.15, -0.34, 1.44, 0.94],
  ], darkMat);

  addNavLights(
    root,
    [-6.52, -0.09, 1.65],
    [6.52, -0.09, 1.65],
    [[-1.98, 2.46, 4.78], [1.98, 2.46, 4.78]],
    textures.flareSprite,
  );

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles, turbineMats };
}

// =================================================================================================
// 2. VX-14 KESTREL — Agile Naval Canard-Delta Interceptor (Rafale / J-20 Inspired)
// =================================================================================================
function buildVX14(textures) {
  const root = new THREE.Group();
  const arcticMat = makeAirframeMaterial(textures, 0xc2cdd8, 0.64, 0.96, 0.85);
  const navyMat = makeAirframeMaterial(textures, 0x364b64, 0.58, 1.02, 0.85);
  const radomeMat = makeAirframeMaterial(textures, 0x2c3644, 0.35, 1.12, 0.40);
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe6581c, metalness: 0.42, roughness: 0.36 });
  const metalTrimMat = makeSolidMetalMaterial(0x282e38, 0.85, 0.26);

  // Continuous 20-station sleek area-ruled needle fuselage
  const stations = [
    { z: -7.05, rx: 0.008, ryTop: 0.008, ryBot: 0.008, yOffset: -0.04, chine: 0.25, chineY: 0.0, flatBottom: 0.1 },
    { z: -6.45, rx: 0.22, ryTop: 0.20, ryBot: 0.18, yOffset: -0.03, chine: 0.30, chineY: 0.0, flatBottom: 0.15 },
    { z: -5.75, rx: 0.42, ryTop: 0.34, ryBot: 0.30, yOffset: -0.02, chine: 0.36, chineY: -0.01, flatBottom: 0.20 },
    { z: -5.00, rx: 0.58, ryTop: 0.44, ryBot: 0.38, yOffset: 0.00, chine: 0.42, chineY: -0.02, flatBottom: 0.28 },
    { z: -4.25, rx: 0.72, ryTop: 0.52, ryBot: 0.44, yOffset: 0.02, chine: 0.48, chineY: -0.02, flatBottom: 0.35 },
    { z: -3.50, rx: 0.84, ryTop: 0.58, ryBot: 0.48, yOffset: 0.04, chine: 0.54, chineY: -0.02, flatBottom: 0.42 },
    { z: -2.75, rx: 0.94, ryTop: 0.62, ryBot: 0.52, yOffset: 0.05, chine: 0.58, chineY: -0.02, flatBottom: 0.48 },
    { z: -2.00, rx: 1.04, ryTop: 0.66, ryBot: 0.54, yOffset: 0.06, chine: 0.60, chineY: -0.03, flatBottom: 0.52 },
    { z: -1.25, rx: 1.10, ryTop: 0.70, ryBot: 0.55, yOffset: 0.06, chine: 0.58, chineY: -0.03, flatBottom: 0.54 },
    { z: -0.45, rx: 1.08, ryTop: 0.76, ryBot: 0.55, yOffset: 0.06, chine: 0.52, chineY: -0.02, flatBottom: 0.52 },
    { z: 0.35, rx: 1.04, ryTop: 0.78, ryBot: 0.54, yOffset: 0.06, chine: 0.46, chineY: -0.01, flatBottom: 0.48 },
    { z: 1.10, rx: 1.02, ryTop: 0.76, ryBot: 0.53, yOffset: 0.06, chine: 0.40, chineY: 0.0, flatBottom: 0.42 },
    { z: 1.85, rx: 0.98, ryTop: 0.74, ryBot: 0.52, yOffset: 0.06, chine: 0.34, chineY: 0.0, flatBottom: 0.34 },
    { z: 2.50, rx: 0.92, ryTop: 0.70, ryBot: 0.52, yOffset: 0.05, chine: 0.28, chineY: 0.0, flatBottom: 0.26 },
    { z: 3.10, rx: 0.85, ryTop: 0.66, ryBot: 0.54, yOffset: 0.05, chine: 0.20, chineY: 0.0, flatBottom: 0.18 },
    { z: 3.60, rx: 0.78, ryTop: 0.64, ryBot: 0.56, yOffset: 0.04, chine: 0.12, chineY: 0.0, flatBottom: 0.10 },
    { z: 4.00, rx: 0.72, ryTop: 0.62, ryBot: 0.58, yOffset: 0.04, chine: 0.06, chineY: 0.0, flatBottom: 0.04 },
    { z: 4.30, rx: 0.67, ryTop: 0.61, ryBot: 0.60, yOffset: 0.04, chine: 0.02, chineY: 0.0, flatBottom: 0.0 },
    { z: 4.52, rx: 0.63, ryTop: 0.60, ryBot: 0.60, yOffset: 0.04, chine: 0.0, chineY: 0.0, flatBottom: 0.0 },
    { z: 4.65, rx: 0.61, ryTop: 0.60, ryBot: 0.60, yOffset: 0.04, chine: 0.0, chineY: 0.0, flatBottom: 0.0 },
  ];

  root.add(new THREE.Mesh(loftAirframeGeometry(stations, 40, 3), arcticMat));

  // Dark stealth radome tip + needle pitot spike
  const radomeStations = stations.slice(0, 4).map((st) => ({
    ...st,
    rx: st.rx * 1.012,
    ryTop: st.ryTop * 1.012,
    ryBot: st.ryBot * 1.012,
  }));
  root.add(new THREE.Mesh(loftAirframeGeometry(radomeStations, 30, 2), radomeMat));

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, 0.72, 8), makeSolidMetalMaterial(0xdde4ec, 0.94, 0.14));
  pitot.rotation.x = Math.PI * 0.5;
  pitot.position.set(0, -0.04, -7.40);
  root.add(pitot);

  // Sculpted dorsal avionics spine fairing
  const spine = new THREE.Mesh(
    loftAirframeGeometry([
      { z: -0.75, rx: 0.04, ryTop: 0.04, ryBot: 0.04, yOffset: 0.74, chine: 0.4 },
      { z: 0.00, rx: 0.26, ryTop: 0.24, ryBot: 0.08, yOffset: 0.74, chine: 0.5 },
      { z: 1.40, rx: 0.28, ryTop: 0.25, ryBot: 0.08, yOffset: 0.74, chine: 0.5 },
      { z: 2.95, rx: 0.24, ryTop: 0.22, ryBot: 0.08, yOffset: 0.68, chine: 0.5 },
      { z: 4.35, rx: 0.14, ryTop: 0.14, ryBot: 0.06, yOffset: 0.62, chine: 0.4 },
      { z: 4.55, rx: 0.02, ryTop: 0.02, ryBot: 0.02, yOffset: 0.60, chine: 0.3 },
    ], 18, 2),
    navyMat,
  );
  root.add(spine);

  // Swept DSI diverterless supersonic air intakes with compression bump
  for (const s of [-1, 1]) {
    const intake = buildCaretIntakeGroup(s, { length: 3.15, width: 0.56, height: 0.50, cantAngle: 0.18 }, {
      outerMat: navyMat,
      lipMat: arcticMat,
    });
    intake.position.set(s * 0.92, -0.08, -1.68);
    root.add(intake);
  }

  // Close-coupled swept NACA airfoil forward CANARDS (signature silhouette!)
  for (const s of [-1, 1]) {
    const canard = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.28,
        tipChord: 0.46,
        span: 1.98,
        sweepBack: 0.88,
        thickRoot: 0.062,
        thickTip: 0.042,
        dihedral: 0.15,
        camber: 0,
        mirror: s,
        chordSegs: 12,
        spanSegs: 5,
      }),
      orangeMat,
    );
    canard.position.set(s * 0.64, 0.14, -3.65);
    root.add(canard);
  }

  // Sweeping compound cranked-delta NACA airfoil main wings
  for (const s of [-1, 1]) {
    const innerDelta = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 5.20,
        tipChord: 3.65,
        span: 1.38,
        sweepBack: 1.62,
        thickRoot: 0.068,
        thickTip: 0.058,
        dihedral: -0.02,
        camber: 0.012,
        mirror: s,
        chordSegs: 14,
        spanSegs: 5,
      }),
      arcticMat,
    );
    innerDelta.position.set(s * 0.82, -0.07, -1.95);
    root.add(innerDelta);

    const outerDelta = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 3.65,
        tipChord: 0.92,
        span: 4.02,
        sweepBack: 2.52,
        thickRoot: 0.058,
        thickTip: 0.044,
        dihedral: -0.06,
        washout: -0.02,
        camber: 0.012,
        mirror: s,
        chordSegs: 14,
        spanSegs: 7,
      }),
      arcticMat,
    );
    outerDelta.position.set(s * 2.18, -0.09, -0.35);
    root.add(outerDelta);

    // Wingtip missile rail + high-vis test-squadron wingtip stripe
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 1.65), metalTrimMat);
    rail.position.set(s * 6.22, -0.14, 2.52);
    root.add(rail);

    const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.026, 0.58), orangeMat);
    tipStripe.position.set(s * 5.45, -0.05, 2.38);
    root.add(tipStripe);
  }

  // Tall swept NACA vertical stabilizer + ECM pod tip + ventral stability strakes
  const fin = new THREE.Mesh(
    buildAirfoilWingGeometry({
      rootChord: 2.75,
      tipChord: 0.88,
      span: 2.68,
      sweepBack: 1.72,
      thickRoot: 0.056,
      thickTip: 0.038,
      camber: 0,
      vertical: true,
      chordSegs: 14,
      spanSegs: 6,
    }),
    navyMat,
  );
  fin.position.set(0, 0.56, 2.25);
  root.add(fin);

  const finBand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.88), orangeMat);
  finBand.position.set(0, 2.86, 4.30);
  root.add(finBand);

  const ecmPod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 1.15, 10), metalTrimMat);
  ecmPod.rotation.x = Math.PI * 0.5;
  ecmPod.position.set(0, 3.24, 4.38);
  root.add(ecmPod);

  for (const s of [-1, 1]) {
    const vStrake = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.55,
        tipChord: 0.65,
        span: 0.58,
        sweepBack: 0.42,
        thickRoot: 0.05,
        thickTip: 0.035,
        camber: 0,
        vertical: true,
        chordSegs: 8,
        spanSegs: 3,
      }),
      navyMat,
    );
    vStrake.position.set(s * 0.46, -0.44, 2.95);
    vStrake.rotation.z = Math.PI + s * 0.42;
    root.add(vStrake);
  }

  // Sapphire-smoke translucent bubble canopy + pilot + ACES-II seat + HUD
  const canopyGroup = buildCanopyAndPilotGroup({
    length: 3.45,
    width: 0.94,
    height: 0.64,
    tintColor: 0x34648c,
    opacity: 0.56,
    frameMat: metalTrimMat,
  });
  canopyGroup.position.set(0, 0.44, -2.35);
  root.add(canopyGroup);

  // Single massive 14-petal serrated vectoring nozzle with incandescent turbine flameholder
  const noz = buildSerratedNozzleGroup(0.60, 0.44, 1.18, { shroudMat: navyMat }, 14);
  noz.position.set(0, 0.04, 4.52);
  root.add(noz);
  const turbineMats = [noz.userData.coreMat];

  // Recessed dorsal speedbrake bay + hydraulic brake door
  const airbrakePivot = buildAirbrakeSystem(root, 0.98, 0.65, 0.66, 1.62, navyMat, orangeMat);

  // Hinged trailing-edge elevon flaps
  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.10, 3.05);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.065, 0.48), navyMat);
    fl.position.set(s * 2.55, -0.02, 0.24);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  // Carrier-grade tricycle landing gear (exact wheel bottom at y = -1.82!)
  const gearGroup = buildDetailedGearGroup({
    noseZ: -4.25,
    mainX: 1.68,
    mainZ: 1.05,
    gearHeight: 1.82,
    twinNose: true,
    flareTex: textures.flareSprite,
    arrestorHook: true,
    hookZ: 2.90,
  });
  root.add(gearGroup);

  const burnerGroup = createAfterburnerPlumeGroup([[0, 0.04, 5.55]], 4.6, 0.39);
  root.add(burnerGroup);

  const vaporCone = createTransonicVaporGroup({ wingSpan: 12.2 });
  root.add(vaporCone);

  const missiles = addDetailedUnderwingMissiles(root, [
    [-2.25, -0.40, 1.15, 1.0],
    [2.25, -0.40, 1.15, 1.0],
    [-3.95, -0.35, 1.92, 0.92],
    [3.95, -0.35, 1.92, 0.92],
  ], navyMat);

  addNavLights(
    root,
    [-6.26, -0.13, 2.38],
    [6.26, -0.13, 2.38],
    [[0, 3.30, 4.92]],
    textures.flareSprite,
  );

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles, turbineMats };
}

// =================================================================================================
// 3. A-12 IRONHAWK — Twin-Turbine Heavy Naval Striker (Museum-Grade Close-Up Star for Shot 4!)
// =================================================================================================
function buildA12(textures) {
  const root = new THREE.Group();
  const oliveMat = makeAirframeMaterial(textures, 0x7b8984, 0.46, 1.10, 0.85);
  const armorDk = makeAirframeMaterial(textures, 0x465052, 0.50, 1.08, 0.85);
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd97b22, metalness: 0.36, roughness: 0.40 });
  const metalTrimMat = makeSolidMetalMaterial(0x2a3038, 0.84, 0.26);
  const gunSteelMat = makeSolidMetalMaterial(0x1f2328, 0.90, 0.22);
  const titaniumLipMat = makeSolidMetalMaterial(0xb8c2cc, 0.88, 0.22);

  // Continuous 20-station muscular, silky-smooth curved armored fuselage (ZERO octagonal facets!)
  const stations = [
    { z: -6.20, rx: 0.015, ryTop: 0.015, ryBot: 0.015, yOffset: -0.02, chine: 0.08, flatBottom: 0.1 },
    { z: -5.85, rx: 0.34, ryTop: 0.28, ryBot: 0.26, yOffset: -0.02, chine: 0.10, flatBottom: 0.18 },
    { z: -5.30, rx: 0.56, ryTop: 0.42, ryBot: 0.38, yOffset: -0.01, chine: 0.14, flatBottom: 0.26 },
    { z: -4.65, rx: 0.72, ryTop: 0.52, ryBot: 0.46, yOffset: 0.01, chine: 0.18, flatBottom: 0.36 },
    { z: -3.95, rx: 0.84, ryTop: 0.60, ryBot: 0.52, yOffset: 0.03, chine: 0.22, flatBottom: 0.46 },
    { z: -3.20, rx: 0.92, ryTop: 0.66, ryBot: 0.56, yOffset: 0.05, chine: 0.25, flatBottom: 0.54 },
    { z: -2.40, rx: 0.96, ryTop: 0.68, ryBot: 0.58, yOffset: 0.06, chine: 0.26, flatBottom: 0.58 },
    { z: -1.55, rx: 0.98, ryTop: 0.72, ryBot: 0.58, yOffset: 0.06, chine: 0.26, flatBottom: 0.60 },
    { z: -0.70, rx: 0.96, ryTop: 0.76, ryBot: 0.58, yOffset: 0.07, chine: 0.24, flatBottom: 0.58 },
    { z: 0.15, rx: 0.94, ryTop: 0.76, ryBot: 0.56, yOffset: 0.07, chine: 0.22, flatBottom: 0.54 },
    { z: 1.00, rx: 0.90, ryTop: 0.74, ryBot: 0.54, yOffset: 0.08, chine: 0.20, flatBottom: 0.48 },
    { z: 1.85, rx: 0.86, ryTop: 0.70, ryBot: 0.50, yOffset: 0.09, chine: 0.18, flatBottom: 0.42 },
    { z: 2.65, rx: 0.80, ryTop: 0.64, ryBot: 0.46, yOffset: 0.11, chine: 0.16, flatBottom: 0.36 },
    { z: 3.35, rx: 0.72, ryTop: 0.58, ryBot: 0.42, yOffset: 0.13, chine: 0.14, flatBottom: 0.30 },
    { z: 3.95, rx: 0.62, ryTop: 0.50, ryBot: 0.36, yOffset: 0.16, chine: 0.12, flatBottom: 0.24 },
    { z: 4.45, rx: 0.50, ryTop: 0.42, ryBot: 0.30, yOffset: 0.18, chine: 0.10, flatBottom: 0.18 },
    { z: 4.82, rx: 0.36, ryTop: 0.32, ryBot: 0.24, yOffset: 0.20, chine: 0.08, flatBottom: 0.12 },
    { z: 5.05, rx: 0.22, ryTop: 0.20, ryBot: 0.16, yOffset: 0.21, chine: 0.06, flatBottom: 0.08 },
    { z: 5.20, rx: 0.10, ryTop: 0.10, ryBot: 0.08, yOffset: 0.22, chine: 0.04, flatBottom: 0.04 },
    { z: 5.30, rx: 0.015, ryTop: 0.015, ryBot: 0.015, yOffset: 0.22, chine: 0.02, flatBottom: 0.02 },
  ];
  root.add(new THREE.Mesh(loftAirframeGeometry(stations, 40, 3), oliveMat));

  // Subtle dark nose radome cap
  const noseCapStations = stations.slice(0, 3).map((st) => ({
    ...st,
    rx: st.rx * 1.012,
    ryTop: st.ryTop * 1.012,
    ryBot: st.ryBot * 1.012,
  }));
  root.add(new THREE.Mesh(loftAirframeGeometry(noseCapStations, 32, 2), armorDk));

  // 7-BARREL 20mm ROTARY GATLING CANNON MUZZLE protruding slightly off-center under nose chin!
  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.10, -0.32, -5.85);
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.55, 14), armorDk);
  shroud.rotation.x = Math.PI * 0.5;
  shroud.position.z = 0.20;
  gunGroup.add(shroud);
  // Central barrel + 6 outer rotary barrels
  const barrelGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.78, 8);
  barrelGeo.rotateX(Math.PI * 0.5);
  gunGroup.add(new THREE.Mesh(barrelGeo, gunSteelMat));
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const bMesh = new THREE.Mesh(barrelGeo, gunSteelMat);
    bMesh.position.set(Math.cos(a) * 0.056, Math.sin(a) * 0.056, -0.14);
    gunGroup.add(bMesh);
  }
  // Twin muzzle clamp rings
  for (const cz of [-0.28, -0.48]) {
    const clampRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16), titaniumLipMat);
    clampRing.position.z = cz;
    gunGroup.add(clampRing);
  }
  root.add(gunGroup);

  // Chin FLIR / Laser Target Designator Sensor Turret Pod
  const flirGroup = new THREE.Group();
  flirGroup.position.set(0.28, -0.44, -4.85);
  const flirStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.22, 10), armorDk);
  flirStem.position.y = 0.08;
  flirGroup.add(flirStem);
  const flirBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), armorDk);
  flirGroup.add(flirBall);
  const flirLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 12, 10),
    new THREE.MeshPhysicalMaterial({ color: 0x163848, metalness: 0.9, roughness: 0.06, clearcoat: 1.0 }),
  );
  flirLens.position.set(0, -0.02, -0.09);
  flirGroup.add(flirLens);
  root.add(flirGroup);

  // Wide supercritical NACA airfoil strike wings (high-lift cambered section, +3 deg dihedral, downturned wingtip fairings)
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.95,
        tipChord: 1.50,
        span: 6.48,
        sweepBack: 0.56,
        thickRoot: 0.115,
        thickTip: 0.085,
        dihedral: 0.30,
        washout: -0.025,
        camber: 0.022,
        mirror: s,
        chordSegs: 16,
        spanSegs: 10,
      }),
      oliveMat,
    );
    wing.position.set(s * 0.86, -0.14, -1.08);
    root.add(wing);

    // Sculpted downturned wingtip fairing + subtle warm squadron amber stripe
    const tipFairing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.48,
        tipChord: 0.88,
        span: 0.42,
        sweepBack: 0.24,
        thickRoot: 0.08,
        thickTip: 0.04,
        dihedral: -0.26,
        camber: 0,
        mirror: s,
        chordSegs: 10,
        spanSegs: 3,
      }),
      armorDk,
    );
    tipFairing.position.set(s * 7.32, 0.16, -0.52);
    root.add(tipFairing);

    const wingBand = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.032, 1.38), hazardMat);
    wingBand.position.set(s * 6.58, 0.20, 0.12);
    wingBand.rotation.z = s * 0.046;
    root.add(wingBand);

    // Inboard sculpted pylon + LOFTED STREAMLINED EXTERNAL FUEL DROP-TANK with tailfins!
    const tankPylon = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.75,
        tipChord: 1.40,
        span: 0.42,
        sweepBack: 0.16,
        thickRoot: 0.09,
        thickTip: 0.07,
        camber: 0,
        vertical: true,
        chordSegs: 8,
        spanSegs: 2,
      }),
      armorDk,
    );
    tankPylon.position.set(s * 2.48, -0.54, -0.52);
    root.add(tankPylon);

    const dropTank = new THREE.Mesh(
      loftAirframeGeometry([
        { z: -1.78, rx: 0.008, ryTop: 0.008, ryBot: 0.008 },
        { z: -1.45, rx: 0.16, ryTop: 0.16, ryBot: 0.16 },
        { z: -0.95, rx: 0.26, ryTop: 0.26, ryBot: 0.26 },
        { z: -0.15, rx: 0.28, ryTop: 0.28, ryBot: 0.28 },
        { z: 0.70, rx: 0.26, ryTop: 0.26, ryBot: 0.26 },
        { z: 1.35, rx: 0.17, ryTop: 0.17, ryBot: 0.17 },
        { z: 1.75, rx: 0.06, ryTop: 0.06, ryBot: 0.06 },
        { z: 1.88, rx: 0.008, ryTop: 0.008, ryBot: 0.008 },
      ], 22, 2),
      armorDk,
    );
    dropTank.position.set(s * 2.48, -0.74, 0.30);
    root.add(dropTank);

    // Drop-tank aft cruciform stabilizing fins
    for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const tFin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.024, 0.42), armorDk);
      tFin.position.set(s * 2.48, -0.74, 1.66);
      tFin.rotation.z = ang;
      root.add(tFin);
    }
  }

  // TWIN SCULPTED AERODYNAMIC HIGH-MOUNTED TURBOFAN NACELLES (lofted cowlings + fan blades + 14-petal nozzles!)
  const turbineMats = [];
  const nacelleStations = [
    { z: -1.55, rx: 0.54, ryTop: 0.54, ryBot: 0.54 },
    { z: -1.35, rx: 0.62, ryTop: 0.62, ryBot: 0.62 },
    { z: -0.75, rx: 0.66, ryTop: 0.66, ryBot: 0.66 },
    { z: 0.05, rx: 0.64, ryTop: 0.64, ryBot: 0.64 },
    { z: 0.85, rx: 0.58, ryTop: 0.58, ryBot: 0.58 },
    { z: 1.35, rx: 0.50, ryTop: 0.50, ryBot: 0.50 },
    { z: 1.58, rx: 0.46, ryTop: 0.46, ryBot: 0.46 },
  ];
  const nacelleGeo = loftAirframeGeometry(nacelleStations, 28, 2);
  const fanBladeMat = makeSolidMetalMaterial(0x9aa4b0, 0.88, 0.22);
  const intakeDarkMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, metalness: 0.2, roughness: 0.9 });

  for (const s of [-1, 1]) {
    // Swept NACA airfoil nacelle support pylon
    const pylon = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.48,
        tipChord: 1.24,
        span: 0.85,
        sweepBack: 0.14,
        thickRoot: 0.12,
        thickTip: 0.10,
        dihedral: 0.24,
        camber: 0,
        mirror: s,
        chordSegs: 10,
        spanSegs: 3,
      }),
      armorDk,
    );
    pylon.position.set(s * 0.58, 0.58, 1.35);
    root.add(pylon);

    const nacGroup = new THREE.Group();
    nacGroup.position.set(s * 1.38, 0.90, 2.04);

    nacGroup.add(new THREE.Mesh(nacelleGeo, oliveMat));

    // Spun metallic titanium intake cowl lip ring
    const lipRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.055, 12, 28), titaniumLipMat);
    lipRing.position.z = -1.52;
    nacGroup.add(lipRing);

    // Recessed dark intake throat + 12-blade turbofan compressor disk & spinner cone
    const throat = new THREE.Mesh(new THREE.CircleGeometry(0.51, 24), intakeDarkMat);
    throat.rotation.y = Math.PI;
    throat.position.z = -1.24;
    nacGroup.add(throat);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 14), titaniumLipMat);
    spinner.rotation.x = -Math.PI * 0.5;
    spinner.position.z = -1.36;
    nacGroup.add(spinner);

    const bladeGeo = new THREE.BoxGeometry(0.96, 0.075, 0.025);
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(bladeGeo, fanBladeMat);
      blade.position.z = -1.28;
      blade.rotation.z = (b * Math.PI) / 6;
      blade.rotation.x = 0.28;
      nacGroup.add(blade);
    }

    // 14-petal serrated exhaust nozzle at rear of nacelle
    const noz = buildSerratedNozzleGroup(0.46, 0.34, 0.88, { shroudMat: armorDk }, 14);
    noz.position.z = 1.54;
    nacGroup.add(noz);
    turbineMats.push(noz.userData.coreMat);

    root.add(nacGroup);
  }

  // Wide NACA airfoil H-Tail horizontal tailplane + TWIN NACA AIRFOIL ENDPLATE VERTICAL FINS
  for (const s of [-1, 1]) {
    const hStab = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.48,
        tipChord: 1.24,
        span: 3.32,
        sweepBack: 0.14,
        thickRoot: 0.09,
        thickTip: 0.075,
        camber: 0,
        mirror: s,
        chordSegs: 12,
        spanSegs: 5,
      }),
      armorDk,
    );
    hStab.position.set(s * 0.12, 0.22, 4.18);
    root.add(hStab);

    const vFin = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.72,
        tipChord: 1.18,
        span: 2.22,
        sweepBack: 0.34,
        thickRoot: 0.085,
        thickTip: 0.065,
        camber: 0,
        vertical: true,
        chordSegs: 12,
        spanSegs: 5,
      }),
      oliveMat,
    );
    vFin.position.set(s * 3.44, -0.22, 4.08);
    root.add(vFin);

    // Squadron tail tip stripe & top ECM fairing
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 1.16), hazardMat);
    tipBand.position.set(s * 3.44, 1.76, 4.96);
    root.add(tipBand);

    const ecm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 8), metalTrimMat);
    ecm.rotation.x = Math.PI * 0.5;
    ecm.position.set(s * 3.44, 2.00, 4.98);
    root.add(ecm);
  }

  // Smoked blue-grey translucent bubble canopy revealing pilot, ACES-II seat & green HUD glass
  const canopyGroup = buildCanopyAndPilotGroup({
    length: 3.25,
    width: 1.06,
    height: 0.68,
    tintColor: 0x386484,
    opacity: 0.56,
    frameMat: metalTrimMat,
  });
  canopyGroup.position.set(0, 0.54, -2.18);
  root.add(canopyGroup);

  // Recessed dorsal speedbrake bay + hydraulic brake door
  const airbrakePivot = buildAirbrakeSystem(root, 0.80, 0.38, 0.90, 1.62, armorDk, hazardMat);

  // Wide slotted trailing-edge flaps
  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.10, 1.65);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.08, 0.56), armorDk);
    fl.position.set(s * 3.05, -0.01, 0.28);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  // Rugged carrier-grade landing gear (exact wheel bottom at y = -1.94 matching config.js!) + naval tailhook!
  const gearGroup = buildDetailedGearGroup({
    noseZ: -4.15,
    mainX: 2.15,
    mainZ: 0.65,
    gearHeight: 1.94,
    twinNose: true,
    flareTex: textures.flareSprite,
    arrestorHook: true,
    hookZ: 2.95,
  });
  root.add(gearGroup);

  const burnerGroup = createAfterburnerPlumeGroup([[-1.38, 0.90, 4.35], [1.38, 0.90, 4.35]], 3.2, 0.31);
  root.add(burnerGroup);

  const vaporCone = createTransonicVaporGroup({ wingSpan: 14.6 });
  root.add(vaporCone);

  // 4 heavy underwing missiles on outboard pylons (plus the 2 inboard drop-tank pylons = 6 total pylons!)
  const missiles = addDetailedUnderwingMissiles(root, [
    [-4.15, -0.34, 0.42, 1.04],
    [4.15, -0.34, 0.42, 1.04],
    [-5.48, -0.26, 0.52, 0.96],
    [5.48, -0.26, 0.52, 0.96],
  ], armorDk);

  addNavLights(
    root,
    [-7.68, -0.02, 0.42],
    [7.68, -0.02, 0.42],
    [[-3.44, 2.08, 5.42], [3.44, 2.08, 5.42]],
    textures.flareSprite,
  );

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles, turbineMats };
}

// =================================================================================================
// 4. HOSTILE STEALTH AGGRESSOR (Su-57 / MiG-29-Inspired Charcoal-Crimson Twin-Tail Bandit)
// =================================================================================================
export function buildEnemyFighterMesh(textures) {
  const root = new THREE.Group();
  const hullMat = makeAirframeMaterial(textures, 0x303640, 0.62, 1.02, 0.80);
  const darkMat = makeAirframeMaterial(textures, 0x1e222a, 0.58, 1.06, 0.75);
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xc82a22, metalness: 0.44, roughness: 0.38 });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd94c1a,
    transparent: true,
    opacity: 0.72,
    roughness: 0.08,
    metalness: 0.32,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  // 14-station lofted stealth twin-nacelle fuselage
  const stations = [
    { z: -6.90, rx: 0.008, ryTop: 0.008, ryBot: 0.008, yOffset: -0.04, chine: 0.85 },
    { z: -5.85, rx: 0.44, ryTop: 0.28, ryBot: 0.24, yOffset: -0.02, chine: 0.90, flatBottom: 0.4 },
    { z: -4.55, rx: 0.82, ryTop: 0.46, ryBot: 0.36, yOffset: 0.00, chine: 0.92, flatBottom: 0.6 },
    { z: -3.20, rx: 1.18, ryTop: 0.58, ryBot: 0.44, yOffset: 0.04, chine: 0.94, flatBottom: 0.75 },
    { z: -1.70, rx: 1.58, ryTop: 0.64, ryBot: 0.48, yOffset: 0.05, chine: 0.92, twinLobe: 0.15, flatBottom: 0.80 },
    { z: -0.20, rx: 1.72, ryTop: 0.66, ryBot: 0.48, yOffset: 0.05, chine: 0.86, twinLobe: 0.35, flatBottom: 0.78 },
    { z: 1.20, rx: 1.64, ryTop: 0.62, ryBot: 0.46, yOffset: 0.05, chine: 0.78, twinLobe: 0.60, flatBottom: 0.70 },
    { z: 2.55, rx: 1.44, ryTop: 0.56, ryBot: 0.44, yOffset: 0.05, chine: 0.66, twinLobe: 0.84, flatBottom: 0.58 },
    { z: 3.75, rx: 1.24, ryTop: 0.50, ryBot: 0.40, yOffset: 0.04, chine: 0.50, twinLobe: 0.94, flatBottom: 0.44 },
    { z: 4.65, rx: 1.06, ryTop: 0.44, ryBot: 0.36, yOffset: 0.04, chine: 0.36, twinLobe: 0.95, flatBottom: 0.32 },
    { z: 4.95, rx: 0.96, ryTop: 0.40, ryBot: 0.34, yOffset: 0.04, chine: 0.28, twinLobe: 0.90, flatBottom: 0.26 },
  ];
  root.add(new THREE.Mesh(loftAirframeGeometry(stations, 24, 2), hullMat));

  // Crimson aggressor nose radome tip
  const noseStations = stations.slice(0, 3).map((st) => ({
    ...st,
    rx: st.rx * 1.015,
    ryTop: st.ryTop * 1.015,
    ryBot: st.ryBot * 1.015,
  }));
  root.add(new THREE.Mesh(loftAirframeGeometry(noseStations, 20, 2), crimsonMat));

  // Swept NACA airfoil main wings, horizontal stabilators & crimson-edged twin canted tailfins
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 4.65,
        tipChord: 0.96,
        span: 5.15,
        sweepBack: 3.35,
        thickRoot: 0.068,
        thickTip: 0.045,
        dihedral: -0.06,
        camber: 0.01,
        mirror: s,
        chordSegs: 10,
        spanSegs: 5,
      }),
      hullMat,
    );
    wing.position.set(s * 1.18, -0.04, -1.75);
    root.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.82), crimsonMat);
    stripe.position.set(s * 5.25, -0.02, 2.02);
    root.add(stripe);

    const stab = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 1.85,
        tipChord: 0.68,
        span: 2.38,
        sweepBack: 1.15,
        thickRoot: 0.055,
        thickTip: 0.038,
        camber: 0,
        mirror: s,
        chordSegs: 8,
        spanSegs: 3,
      }),
      darkMat,
    );
    stab.position.set(s * 0.96, 0.02, 3.15);
    root.add(stab);

    const finGroup = new THREE.Group();
    finGroup.position.set(s * 0.90, 0.30, 2.40);
    finGroup.rotation.z = -s * 0.40;
    const fin = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.35,
        tipChord: 0.82,
        span: 2.18,
        sweepBack: 1.38,
        thickRoot: 0.055,
        thickTip: 0.038,
        camber: 0,
        vertical: true,
        chordSegs: 8,
        spanSegs: 4,
      }),
      crimsonMat,
    );
    finGroup.add(fin);
    root.add(finGroup);

    // Compact twin nozzles
    const noz = buildSerratedNozzleGroup(0.40, 0.30, 0.85, { shroudMat: darkMat }, 10);
    noz.position.set(s * 0.50, 0.04, 4.78);
    root.add(noz);
  }

  // Lofted amber-crimson smoked teardrop canopy
  const canopy = new THREE.Mesh(
    loftAirframeGeometry([
      { z: -1.60, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: 0.02 },
      { z: -0.95, rx: 0.38, ryTop: 0.44, ryBot: 0.03, yOffset: 0.03 },
      { z: -0.10, rx: 0.48, ryTop: 0.62, ryBot: 0.03, yOffset: 0.03 },
      { z: 0.85, rx: 0.34, ryTop: 0.38, ryBot: 0.02, yOffset: 0.02 },
      { z: 1.55, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: 0.01 },
    ], 18, 2),
    canopyMat,
  );
  canopy.position.set(0, 0.42, -2.35);
  root.add(canopy);

  // Volumetric afterburner plumes on twin aggressor nozzles
  const burner = createAfterburnerPlumeGroup([[-0.50, 0.04, 5.45], [0.50, 0.04, 5.45]], 3.6, 0.27);
  root.add(burner);

  return root;
}

// =================================================================================================
// 5. NAVAL DECK-PARKED FIGHTER JET (Folded Wings @ 72 deg + Extended Gear + Wheel Chocks @ y = 0!)
// =================================================================================================
export function buildParkedDeckJetMesh(textures, variant = 0) {
  const root = new THREE.Group();
  const isDelta = variant % 2 === 1;
  const gearHeight = 1.84;

  // Inner airframe elevated by +gearHeight so bottom of tires sits at EXACT y = 0 on the carrier flight deck!
  const jet = new THREE.Group();
  jet.position.y = gearHeight;
  root.add(jet);

  const skinMat = makeAirframeMaterial(textures, isDelta ? 0xaebbc8 : 0x8e9ca8, 0.56, 1.04, 0.72);
  const darkMat = makeAirframeMaterial(textures, 0x45505e, 0.54, 1.08, 0.72);
  const accentMat = new THREE.MeshStandardMaterial({
    color: isDelta ? 0xe05820 : 0xd67422,
    metalness: 0.38,
    roughness: 0.42,
  });
  const chockMat = new THREE.MeshStandardMaterial({ color: 0xf0be22, metalness: 0.18, roughness: 0.62 });
  const hingeMat = makeSolidMetalMaterial(0x282e36, 0.84, 0.28);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isDelta ? 0x34648c : 0xc29844,
    transparent: true,
    opacity: 0.60,
    roughness: 0.08,
    metalness: 0.26,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  // Lightweight lofted fuselage (radialSegs = 20, subSteps = 2 for fast carrier deck rendering)
  const stations = isDelta
    ? [
      { z: -6.80, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: -0.04, chine: 0.3 },
      { z: -5.40, rx: 0.50, ryTop: 0.38, ryBot: 0.32, yOffset: -0.02, chine: 0.45, flatBottom: 0.3 },
      { z: -3.50, rx: 0.86, ryTop: 0.58, ryBot: 0.48, yOffset: 0.04, chine: 0.55, flatBottom: 0.45 },
      { z: -1.10, rx: 1.08, ryTop: 0.72, ryBot: 0.54, yOffset: 0.06, chine: 0.55, flatBottom: 0.52 },
      { z: 1.40, rx: 1.00, ryTop: 0.74, ryBot: 0.52, yOffset: 0.06, chine: 0.36, flatBottom: 0.38 },
      { z: 3.40, rx: 0.80, ryTop: 0.64, ryBot: 0.54, yOffset: 0.05, chine: 0.16, flatBottom: 0.14 },
      { z: 4.55, rx: 0.62, ryTop: 0.58, ryBot: 0.58, yOffset: 0.04, chine: 0.0, flatBottom: 0.0 },
    ]
    : [
      { z: -7.10, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: -0.04, chine: 0.85 },
      { z: -5.50, rx: 0.58, ryTop: 0.34, ryBot: 0.28, yOffset: -0.02, chine: 0.92, flatBottom: 0.45 },
      { z: -3.30, rx: 1.18, ryTop: 0.58, ryBot: 0.46, yOffset: 0.04, chine: 0.94, flatBottom: 0.72 },
      { z: -0.80, rx: 1.82, ryTop: 0.70, ryBot: 0.52, yOffset: 0.06, chine: 0.90, twinLobe: 0.2, flatBottom: 0.80 },
      { z: 1.60, rx: 1.68, ryTop: 0.64, ryBot: 0.50, yOffset: 0.06, chine: 0.76, twinLobe: 0.62, flatBottom: 0.72 },
      { z: 3.60, rx: 1.30, ryTop: 0.54, ryBot: 0.42, yOffset: 0.05, chine: 0.54, twinLobe: 0.92, flatBottom: 0.50 },
      { z: 5.00, rx: 0.98, ryTop: 0.40, ryBot: 0.34, yOffset: 0.04, chine: 0.30, twinLobe: 0.90, flatBottom: 0.28 },
    ];
  jet.add(new THREE.Mesh(loftAirframeGeometry(stations, 20, 2), skinMat));

  // Optional forward canards for VX-14 variant
  if (isDelta) {
    for (const s of [-1, 1]) {
      const canard = new THREE.Mesh(
        buildAirfoilWingGeometry({
          rootChord: 1.20,
          tipChord: 0.44,
          span: 1.85,
          sweepBack: 0.82,
          thickRoot: 0.06,
          thickTip: 0.04,
          dihedral: 0.14,
          camber: 0,
          mirror: s,
          chordSegs: 8,
          spanSegs: 3,
        }),
        accentMat,
      );
      canard.position.set(s * 0.64, 0.14, -3.55);
      jet.add(canard);
    }
  }

  // NAVAL WING-FOLD ASSEMBLY: Inner 60% fixed wing + Outer 40% FOLDED UPWARD AT 72 DEG on hinge knuckles!
  const foldAngle = (72 * Math.PI) / 180;
  for (const s of [-1, 1]) {
    const innerSpan = 3.10;
    const outerSpan = 2.08;
    const wingRootX = isDelta ? 0.84 : 1.24;
    const wingZ = isDelta ? -1.85 : -1.60;

    // Inner fixed wing panel (60% span)
    const innerWing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: isDelta ? 4.95 : 4.35,
        tipChord: 2.35,
        span: innerSpan,
        sweepBack: 1.78,
        thickRoot: 0.068,
        thickTip: 0.056,
        camber: 0.012,
        mirror: s,
        chordSegs: 10,
        spanSegs: 4,
      }),
      skinMat,
    );
    innerWing.position.set(s * wingRootX, -0.04, wingZ);
    jet.add(innerWing);

    // Metallic wing-fold hinge knuckles at the fold seam
    const foldX = s * (wingRootX + innerSpan);
    const foldZ = wingZ + 1.78;
    for (const hz of [0.45, 1.35]) {
      const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 8), hingeMat);
      knuckle.rotation.x = Math.PI * 0.5;
      knuckle.position.set(foldX, 0.02, foldZ + hz);
      jet.add(knuckle);
    }

    // Folded outer 40% wing panel pivoted upward at 72 deg!
    const foldPivot = new THREE.Group();
    foldPivot.position.set(foldX, -0.03, foldZ);
    foldPivot.rotation.z = s * foldAngle; // Positive Z rotates +X upward; negative Z rotates -X upward!

    const outerWing = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.35,
        tipChord: 0.96,
        span: outerSpan,
        sweepBack: 1.15,
        thickRoot: 0.056,
        thickTip: 0.042,
        camber: 0.01,
        mirror: s,
        chordSegs: 8,
        spanSegs: 3,
      }),
      skinMat,
    );
    foldPivot.add(outerWing);

    // Wingtip missile rail on folded wingtip
    const tipRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 1.55), hingeMat);
    tipRail.position.set(s * outerSpan, 0.0, 1.55);
    foldPivot.add(tipRail);
    jet.add(foldPivot);
  }

  // Horizontal stabilators & vertical tailfins
  if (isDelta) {
    const fin = new THREE.Mesh(
      buildAirfoilWingGeometry({
        rootChord: 2.65,
        tipChord: 0.85,
        span: 2.55,
        sweepBack: 1.65,
        thickRoot: 0.055,
        thickTip: 0.038,
        camber: 0,
        vertical: true,
        chordSegs: 8,
        spanSegs: 4,
      }),
      darkMat,
    );
    fin.position.set(0, 0.54, 2.25);
    jet.add(fin);

    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.95, 14), hingeMat);
    noz.rotation.x = Math.PI * 0.5;
    noz.position.set(0, 0.04, 4.95);
    jet.add(noz);
  } else {
    for (const s of [-1, 1]) {
      const stab = new THREE.Mesh(
        buildAirfoilWingGeometry({
          rootChord: 1.92,
          tipChord: 0.68,
          span: 2.48,
          sweepBack: 1.18,
          thickRoot: 0.054,
          thickTip: 0.038,
          camber: 0,
          mirror: s,
          chordSegs: 8,
          spanSegs: 3,
        }),
        darkMat,
      );
      stab.position.set(s * 0.98, 0.02, 3.22);
      jet.add(stab);

      const finGroup = new THREE.Group();
      finGroup.position.set(s * 0.92, 0.30, 2.48);
      finGroup.rotation.z = -s * 0.44;
      finGroup.add(new THREE.Mesh(
        buildAirfoilWingGeometry({
          rootChord: 2.52,
          tipChord: 0.86,
          span: 2.28,
          sweepBack: 1.45,
          thickRoot: 0.054,
          thickTip: 0.038,
          camber: 0,
          vertical: true,
          chordSegs: 8,
          spanSegs: 4,
        }),
        darkMat,
      ));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.82), accentMat);
      band.position.set(0, 2.00, 1.82);
      finGroup.add(band);
      jet.add(finGroup);

      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.92, 14), hingeMat);
      noz.rotation.x = Math.PI * 0.5;
      noz.position.set(s * 0.55, 0.04, 5.25);
      jet.add(noz);
    }
  }

  // Tinted translucent teardrop canopy + subtle dark interior tub
  const canopy = new THREE.Mesh(
    loftAirframeGeometry([
      { z: -1.70, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: 0.02 },
      { z: -0.95, rx: 0.40, ryTop: 0.48, ryBot: 0.03, yOffset: 0.03 },
      { z: -0.10, rx: 0.49, ryTop: 0.64, ryBot: 0.03, yOffset: 0.03 },
      { z: 0.90, rx: 0.35, ryTop: 0.40, ryBot: 0.02, yOffset: 0.02 },
      { z: 1.65, rx: 0.01, ryTop: 0.01, ryBot: 0.01, yOffset: 0.01 },
    ], 18, 2),
    glassMat,
  );
  canopy.position.set(0, 0.44, -2.50);
  jet.add(canopy);

  // Extended landing gear resting cleanly at y = 0 on the flight deck!
  const noseZ = -4.25;
  const mainX = 1.72;
  const mainZ = 0.92;
  const gear = buildDetailedGearGroup({
    noseZ,
    mainX,
    mainZ,
    gearHeight,
    twinNose: true,
    flareTex: null,
    arrestorHook: false,
  });
  jet.add(gear);

  // Yellow deck wheel chocks & tie-down bars sitting right on the flight deck (y = 0)!
  const addChocks = (x, z, halfSpread) => {
    for (const dz of [-halfSpread, halfSpread]) {
      const chock = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.16), chockMat);
      chock.position.set(x, 0.07, z + dz);
      root.add(chock);
    }
  };
  addChocks(0, noseZ, 0.28);
  addChocks(-mainX - 0.14, mainZ, 0.38);
  addChocks(mainX + 0.14, mainZ, 0.38);

  // Yellow carrier deck tow-bar attached to nose gear strut
  const towBar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.2, 8), chockMat);
  towBar.rotation.x = Math.PI * 0.5;
  towBar.position.set(0, 0.22, noseZ - 1.25);
  root.add(towBar);

  return root;
}

// =================================================================================================
// PUBLIC ENTRY POINT: Build all 3 selectable AAA playable fighters
// =================================================================================================
export function buildAllPlayerAircraft(textures) {
  return {
    kf21: buildKF21(textures),
    vx14: buildVX14(textures),
    a12: buildA12(textures),
  };
}
