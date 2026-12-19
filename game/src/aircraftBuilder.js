// Smooth-shaded Three.js PBR 3D fighter jets (KF-21 Vanguard, VX-14 Kestrel, A-12 Ironhawk),
// hostile delta interceptors, hinged dorsal speedbrake, Mach vapor cone, and 3D fighter cockpit.

import * as THREE from '../vendor/three.module.min.js';

function makeWingGeom(rootChord, tipChord, span, sweepBack, thickRoot, thickTip, mirror = 1) {
  // Smooth extruded swept wing shape with crisp aerodynamic bevel
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(span * mirror, sweepBack);
  shape.lineTo(span * mirror, sweepBack + tipChord);
  shape.lineTo(0, rootChord);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: thickRoot,
    bevelEnabled: true,
    bevelThickness: thickTip * 0.42,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  // Rotate so shape lies in X-Z plane (Y = thickness, +Z = aft)
  extrude.rotateX(Math.PI * 0.5);
  extrude.translate(0, thickRoot * 0.5, 0);
  extrude.computeVertexNormals();
  return extrude;
}

function makeFinGeom(rootChord, tipChord, height, sweepBack, thickness) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(sweepBack, height);
  shape.lineTo(sweepBack + tipChord, height);
  shape.lineTo(rootChord, 0);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  // Rotate so chord runs along +Z and height along +Y
  extrude.rotateY(-Math.PI * 0.5);
  extrude.translate(thickness * 0.5, 0, 0);
  extrude.computeVertexNormals();
  return extrude;
}

// Multi-ring Mach-diamond afterburner plume group + dynamic tail glow PointLight
function buildMachBurnerGroup(nozzles, length = 3.6, radius = 0.30, flareTex) {
  const group = new THREE.Group();
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff6b1a,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0x99e8ff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const [nx, ny, nz] of nozzles) {
    const sub = new THREE.Group();
    sub.position.set(nx, ny, nz);

    // Tapered orange-amber outer plasma cone (+Z aft)
    const outerGeo = new THREE.ConeGeometry(radius, length, 14, 1, true);
    outerGeo.rotateX(Math.PI * 0.5);
    outerGeo.translate(0, 0, length * 0.5);
    sub.add(new THREE.Mesh(outerGeo, outerMat));

    // Inner blue-white plasma core cone
    const coreGeo = new THREE.ConeGeometry(radius * 0.58, length * 0.78, 12, 1, true);
    coreGeo.rotateX(Math.PI * 0.5);
    coreGeo.translate(0, 0, length * 0.39);
    sub.add(new THREE.Mesh(coreGeo, coreMat));

    // 3 glowing Mach shock diamonds spaced down the exhaust!
    for (let k = 0; k < 3; k++) {
      const dGeo = new THREE.OctahedronGeometry(radius * (0.42 - k * 0.08), 0);
      dGeo.scale(0.85, 0.85, 2.2);
      const dMesh = new THREE.Mesh(dGeo, ringMat);
      dMesh.position.z = 0.55 + k * (length * 0.25);
      sub.add(dMesh);
    }

    // Soft additive optical bloom sprite right at nozzle exit
    if (flareTex) {
      const sprMat = new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xffaa44,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(sprMat);
      spr.scale.set(radius * 6.5, radius * 6.5, 1);
      spr.position.z = 0.35;
      sub.add(spr);
    }

    group.add(sub);
  }

  // Real dynamic tail PointLight illuminating vertical stabilizers & fuselage during boost!
  const tailLight = new THREE.PointLight(0xff8a30, 0, 18, 1.5);
  tailLight.position.set(0, 0.5, 6.4);
  group.add(tailLight);
  group.userData.tailLight = tailLight;
  return group;
}

// Soft feathered translucent white Prandtl-Glauert Vapor Cone (smooth aerodynamic shock cone!)
function buildVaporCone(smokeTex) {
  const group = new THREE.Group();
  const matMain = new THREE.MeshBasicMaterial({
    color: 0xf4faff,
    alphaMap: smokeTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matRing = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    alphaMap: smokeTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Sleek tapered aerodynamic cone wrapping mid-fuselage without hard circular cutoff edges
  const coneGeo = new THREE.CylinderGeometry(0.95, 3.85, 3.6, 28, 1, true);
  coneGeo.rotateX(Math.PI * 0.5);
  const cone = new THREE.Mesh(coneGeo, matMain);
  cone.position.set(0, 0.06, 0.85);
  group.add(cone);

  const rimGeo = new THREE.CylinderGeometry(1.05, 4.15, 2.2, 28, 1, true);
  rimGeo.rotateX(Math.PI * 0.5);
  const rim = new THREE.Mesh(rimGeo, matRing);
  rim.position.set(0, 0.06, 1.35);
  group.add(rim);

  group.userData = { matMain, matRing };
  group.visible = false;
  return group;
}

function buildGearGroup(noseZ = -4.2, mainX = 1.75, mainZ = 0.85, flareTex = null) {
  const group = new THREE.Group();
  const strutMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, metalness: 0.72, roughness: 0.28 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191e, metalness: 0.1, roughness: 0.85 });

  const addLeg = (x, z, wheelR) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 1.4, 8), strutMat);
    leg.position.set(x, -0.92, z);
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 14), tireMat);
    wheel.rotation.z = Math.PI * 0.5;
    wheel.position.set(x, -1.60, z);
    group.add(wheel);
  };

  addLeg(0, noseZ, 0.25);
  addLeg(-mainX, mainZ, 0.34);
  addLeg(mainX, mainZ, 0.34);

  // Glowing nose taxi/landing spotlight
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff5d6 }),
  );
  lamp.position.set(0, -1.05, noseZ - 0.14);
  group.add(lamp);
  if (flareTex) {
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xfff0c4,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    spr.scale.set(1.6, 1.6, 1);
    spr.position.set(0, -1.05, noseZ - 0.2);
    group.add(spr);
  }
  return group;
}

function addNavLights(group, portPos, stbdPos, tailPositions, flareTex) {
  const addLight = (pos, colorHex, size = 1.15) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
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
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spr.scale.set(size, size, 1);
      spr.position.set(...pos);
      group.add(spr);
    }
  };
  addLight(portPos, 0xff2622, 1.35);
  addLight(stbdPos, 0x22ff66, 1.35);
  for (const tp of tailPositions) addLight(tp, 0xffffff, 0.95);
}

// Reusable sleek hinged dorsal speedbrake panel (rotates visibly upward when braking!)
function buildAirbrakePivot(yPos, zPos, width, length, mat) {
  const pivot = new THREE.Group();
  pivot.position.set(0, yPos, zPos);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, length), mat);
  panel.position.set(0, 0.04, length * 0.5);
  pivot.add(panel);
  // Hydraulic actuator rod underneath
  const piston = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.65, 6),
    new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.85, roughness: 0.2 }),
  );
  piston.position.set(0, -0.18, length * 0.45);
  piston.rotation.x = 0.45;
  pivot.add(piston);
  return pivot;
}

function addUnderwingMissiles(group, positions) {
  const missileMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f4, metalness: 0.4, roughness: 0.35 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x22272f, metalness: 0.6, roughness: 0.3 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0xd64820, metalness: 0.3, roughness: 0.45 });
  const list = [];
  for (const [x, y, z] of positions) {
    const m = new THREE.Group();
    m.position.set(x, y, z);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.35, 10), missileMat);
    tube.rotation.x = Math.PI * 0.5;
    m.add(tube);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 10), tipMat);
    cone.rotation.x = -Math.PI * 0.5;
    cone.position.z = -1.38;
    m.add(cone);
    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.35), finMat);
    fins.position.z = 0.88;
    m.add(fins);
    group.add(m);
    list.push(m);
  }
  return list;
}

// 1. KF-21 VANGUARD — Stealth Air-Superiority Twin-Tail Fighter (Metallic Gunmetal + Gold Canopy)
function buildKF21(textures) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8b8,
    map: textures.aircraftSkin,
    metalness: 0.56,
    roughness: 0.34,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x424d5c,
    map: textures.aircraftSkin,
    metalness: 0.52,
    roughness: 0.38,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe6621c,
    metalness: 0.42,
    roughness: 0.36,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x232730, metalness: 0.88, roughness: 0.24 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xb89642,
    metalness: 0.92,
    roughness: 0.08,
    envMapIntensity: 1.6,
  });

  // Sculpted stealth chined fuselage (tapered nose cone + blended body + engine bays)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.76, 4.4, 8), darkMat);
  nose.rotation.x = -Math.PI * 0.5;
  nose.scale.set(1.24, 0.72, 1.0);
  nose.position.set(0, -0.02, -5.4);
  root.add(nose);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 6.8, 8), skinMat);
  fuse.rotation.x = Math.PI * 0.5;
  fuse.scale.set(1.32, 0.66, 1.0);
  fuse.position.set(0, 0.04, 0.15);
  root.add(fuse);

  const aft = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 0.86, 2.4, 8), darkMat);
  aft.rotation.x = Math.PI * 0.5;
  aft.scale.set(1.22, 0.60, 1.0);
  aft.position.set(0, 0.04, 4.45);
  root.add(aft);

  // Twin side caret air intakes
  for (const s of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 3.8), darkMat);
    intake.position.set(s * 1.18, -0.08, -1.0);
    root.add(intake);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 3.2), accentMat);
    trim.position.set(s * 1.48, 0.14, -1.0);
    root.add(trim);
  }

  // Swept blended stealth delta-trapezoid wings
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeom(4.3, 1.05, 5.4, 2.85, 0.24, 0.08, s), skinMat);
    wing.position.set(s * 1.05, -0.04, -1.55);
    root.add(wing);
    // Squadron orange wing flash + missile rail
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.95), accentMat);
    stripe.position.set(s * 5.2, 0.11, 1.65);
    root.add(stripe);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 1.8), darkMat);
    rail.position.set(s * 6.48, 0.02, 1.85);
    root.add(rail);
  }

  // Swept horizontal tailplanes
  for (const s of [-1, 1]) {
    const stab = new THREE.Mesh(makeWingGeom(1.9, 0.75, 2.6, 1.15, 0.13, 0.06, s), darkMat);
    stab.position.set(s * 0.85, 0.06, 3.45);
    root.add(stab);
  }

  // Twin strongly canted outward vertical stealth tail fins
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(makeFinGeom(2.35, 0.92, 2.15, 1.35, 0.12), darkMat);
    fin.position.set(s * 0.82, 0.34, 2.75);
    fin.rotation.z = -s * 0.42;
    root.add(fin);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.94), accentMat);
    tip.position.set(s * 1.68, 2.18, 4.55);
    tip.rotation.z = -s * 0.42;
    root.add(tip);
  }

  // Smooth gold-tinted stealth bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 12), canopyMat);
  canopy.scale.set(0.92, 0.72, 3.15);
  canopy.position.set(0, 0.54, -2.35);
  root.add(canopy);

  // Twin serrated vectoring nozzles
  for (const s of [-1, 1]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.31, 1.15, 14), nozzleMat);
    noz.rotation.x = Math.PI * 0.5;
    noz.position.set(s * 0.52, 0.04, 5.52);
    root.add(noz);
  }

  // Hinged dorsal speedbrake panel + trailing flaps + retractable gear + Mach burner + Vapor Cone!
  const airbrakePivot = buildAirbrakePivot(0.66, 0.95, 0.88, 1.85, accentMat);
  root.add(airbrakePivot);

  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.06, 2.25);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.56), accentMat);
    fl.position.set(s * 2.85, -0.02, 0.28);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  const gearGroup = buildGearGroup(-4.4, 1.75, 0.90, textures.flareSprite);
  root.add(gearGroup);

  const burnerGroup = buildMachBurnerGroup([[-0.52, 0.04, 5.95], [0.52, 0.04, 5.95]], 3.6, 0.29, textures.flareSprite);
  root.add(burnerGroup);

  const vaporCone = buildVaporCone(textures.smokeSprite);
  root.add(vaporCone);

  const missiles = addUnderwingMissiles(root, [
    [-2.4, -0.32, 0.75], [2.4, -0.32, 0.75],
    [-4.1, -0.26, 1.40], [4.1, -0.26, 1.40],
  ]);

  addNavLights(root, [-6.54, 0.06, 1.60], [6.54, 0.06, 1.60], [[-1.78, 2.32, 4.95], [1.78, 2.32, 4.95]], textures.flareSprite);

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles };
}

// 2. VX-14 KESTREL — Agile Canard Delta Interceptor (Arctic Silver-Blue + Forward Canards + Single Tall Fin)
function buildVX14(textures) {
  const root = new THREE.Group();
  const arcticMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    map: textures.aircraftSkin,
    metalness: 0.64,
    roughness: 0.30,
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x2c4059,
    map: textures.aircraftSkin,
    metalness: 0.58,
    roughness: 0.36,
  });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf05618, metalness: 0.42, roughness: 0.34 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.88, roughness: 0.24 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x2a6696,
    metalness: 0.90,
    roughness: 0.08,
    envMapIntensity: 1.6,
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.66, 4.6, 12), orangeMat);
  nose.rotation.x = -Math.PI * 0.5;
  nose.position.set(0, -0.02, -5.45);
  root.add(nose);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 7.6, 12), arcticMat);
  fuse.rotation.x = Math.PI * 0.5;
  fuse.scale.set(1.06, 0.82, 1.0);
  fuse.position.set(0, 0.04, 0.55);
  root.add(fuse);

  // Dorsal avionics spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.36, 5.2), navyMat);
  spine.position.set(0, 0.72, 1.35);
  root.add(spine);

  // Forward angled CANARDS (signature look!)
  for (const s of [-1, 1]) {
    const canard = new THREE.Mesh(makeWingGeom(1.25, 0.52, 1.95, 0.82, 0.12, 0.05, s), orangeMat);
    canard.position.set(s * 0.65, 0.14, -3.55);
    canard.rotation.z = s * 0.08;
    root.add(canard);
  }

  // Wide sweeping compound DELTA main wing
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeom(5.1, 0.95, 5.45, 4.15, 0.24, 0.08, s), arcticMat);
    wing.position.set(s * 0.74, -0.08, -1.85);
    root.add(wing);
    const tipFlash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 1.15), orangeMat);
    tipFlash.position.set(s * 5.2, 0.08, 2.60);
    root.add(tipFlash);
  }

  // Tall single swept vertical stabilizer
  const fin = new THREE.Mesh(makeFinGeom(2.6, 0.95, 2.55, 1.65, 0.14), navyMat);
  fin.position.set(0, 0.55, 2.55);
  root.add(fin);
  const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 1.0), orangeMat);
  finTip.position.set(0, 2.95, 4.65);
  root.add(finTip);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 12), canopyMat);
  canopy.scale.set(0.88, 0.76, 3.05);
  canopy.position.set(0, 0.54, -2.20);
  root.add(canopy);

  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.44, 1.25, 14), nozzleMat);
  noz.rotation.x = Math.PI * 0.5;
  noz.position.set(0, 0.04, 5.05);
  root.add(noz);

  const airbrakePivot = buildAirbrakePivot(0.92, 0.95, 0.68, 1.65, orangeMat);
  root.add(airbrakePivot);

  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.08, 3.0);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.52), orangeMat);
    fl.position.set(s * 2.55, -0.02, 0.26);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  const gearGroup = buildGearGroup(-4.2, 1.65, 1.05, textures.flareSprite);
  root.add(gearGroup);

  const burnerGroup = buildMachBurnerGroup([[0, 0.04, 5.55]], 4.1, 0.39, textures.flareSprite);
  root.add(burnerGroup);

  const vaporCone = buildVaporCone(textures.smokeSprite);
  root.add(vaporCone);

  const missiles = addUnderwingMissiles(root, [
    [-2.2, -0.34, 1.15], [2.2, -0.34, 1.15],
    [-3.9, -0.28, 1.95], [3.9, -0.28, 1.95],
  ]);

  addNavLights(root, [-6.22, 0.02, 2.45], [6.22, 0.02, 2.45], [[0, 3.16, 5.05]], textures.flareSprite);

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles };
}

// 3. A-12 IRONHAWK — Twin-Turbine Tactical Striker (Wide Straight Wings, High Rear Nacelles, Twin Endplate Fins)
function buildA12(textures) {
  const root = new THREE.Group();
  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x76857d,
    map: textures.aircraftSkin,
    metalness: 0.44,
    roughness: 0.42,
  });
  const armorDk = new THREE.MeshStandardMaterial({
    color: 0x444f4c,
    map: textures.aircraftSkin,
    metalness: 0.48,
    roughness: 0.44,
  });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xe6841c, metalness: 0.36, roughness: 0.40 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.85, roughness: 0.25 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x2c6088,
    metalness: 0.88,
    roughness: 0.10,
    envMapIntensity: 1.5,
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.74, 3.2, 10), armorDk);
  nose.rotation.x = -Math.PI * 0.5;
  nose.position.set(0, 0.0, -5.0);
  root.add(nose);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.74, 8.4, 10), oliveMat);
  fuse.rotation.x = Math.PI * 0.5;
  fuse.scale.set(1.06, 0.86, 1.0);
  fuse.position.set(0, 0.06, 0.75);
  root.add(fuse);

  // Wide straight-tapered tactical strike wings
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeom(2.85, 1.55, 6.5, 0.55, 0.30, 0.14, s), oliveMat);
    wing.position.set(s * 0.85, -0.10, -1.05);
    root.add(wing);
    const tipFlash = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 1.25), hazardMat);
    tipFlash.position.set(s * 6.55, 0.14, 0.45);
    root.add(tipFlash);
    // Heavy external fuel drop tank
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 3.1, 10), armorDk);
    tank.rotation.x = Math.PI * 0.5;
    tank.position.set(s * 2.45, -0.64, 0.35);
    root.add(tank);
  }

  // Signature TWIN HIGH-MOUNTED TURBOFAN NACELLES above rear fuselage!
  for (const s of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 1.3), armorDk);
    pylon.position.set(s * 0.92, 0.68, 2.05);
    root.add(pylon);
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.46, 3.1, 14), oliveMat);
    nac.rotation.x = Math.PI * 0.5;
    nac.position.set(s * 1.38, 0.88, 2.15);
    root.add(nac);
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.34, 0.75, 12), nozzleMat);
    noz.rotation.x = Math.PI * 0.5;
    noz.position.set(s * 1.38, 0.88, 3.85);
    root.add(noz);
  }

  // Wide tailplane with TWIN ENDPLATE VERTICAL TAIL FINS
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 1.35), armorDk);
  tailBar.position.set(0, 0.22, 4.85);
  root.add(tailBar);
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 1.55), oliveMat);
    fin.position.set(s * 3.22, 1.12, 4.90);
    root.add(fin);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.30, 1.25), hazardMat);
    tip.position.set(s * 3.22, 2.02, 4.96);
    root.add(tip);
  }

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.64, 18, 12), canopyMat);
  canopy.scale.set(0.94, 0.78, 2.85);
  canopy.position.set(0, 0.62, -2.10);
  root.add(canopy);

  const airbrakePivot = buildAirbrakePivot(0.76, 0.55, 0.92, 1.65, hazardMat);
  root.add(airbrakePivot);

  const flapsGroup = new THREE.Group();
  flapsGroup.position.set(0, -0.10, 1.62);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 0.58), hazardMat);
    fl.position.set(s * 3.05, -0.02, 0.29);
    flapsGroup.add(fl);
  }
  root.add(flapsGroup);

  const gearGroup = buildGearGroup(-4.1, 2.10, 0.65, textures.flareSprite);
  root.add(gearGroup);

  const burnerGroup = buildMachBurnerGroup([[-1.38, 0.88, 4.18], [1.38, 0.88, 4.18]], 2.9, 0.29, textures.flareSprite);
  root.add(burnerGroup);

  const vaporCone = buildVaporCone(textures.smokeSprite);
  root.add(vaporCone);

  const missiles = addUnderwingMissiles(root, [
    [-4.1, -0.40, 0.45], [4.1, -0.40, 0.45],
    [-5.4, -0.34, 0.55], [5.4, -0.34, 0.55],
  ]);

  addNavLights(root, [-7.35, 0.14, 0.45], [7.35, 0.14, 0.45], [[-3.22, 2.18, 5.42], [3.22, 2.18, 5.42]], textures.flareSprite);

  return { root, airbrakePivot, flapsGroup, gearGroup, burnerGroup, vaporCone, missiles };
}

// Hostile Crimson-Black Delta Interceptor for AI enemy fighter squadrons!
export function buildEnemyFighterMesh(textures) {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x2c2f36,
    map: textures.aircraftSkin,
    metalness: 0.62,
    roughness: 0.36,
  });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xcc2822, metalness: 0.45, roughness: 0.38 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xff5a22, metalness: 0.88, roughness: 0.12 });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 4.6, 8), redMat);
  nose.rotation.x = -Math.PI * 0.5;
  nose.position.set(0, 0, -5.2);
  root.add(nose);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 7.2, 8), hullMat);
  fuse.rotation.x = Math.PI * 0.5;
  fuse.scale.set(1.22, 0.68, 1.0);
  fuse.position.set(0, 0, 0.4);
  root.add(fuse);

  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeom(4.8, 0.9, 5.3, 3.6, 0.22, 0.07, s), hullMat);
    wing.position.set(s * 0.9, -0.05, -1.6);
    root.add(wing);
    const fin = new THREE.Mesh(makeFinGeom(2.2, 0.85, 2.1, 1.3, 0.12), redMat);
    fin.position.set(s * 0.8, 0.34, 2.6);
    fin.rotation.z = -s * 0.36;
    root.add(fin);
  }

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), canopyMat);
  canopy.scale.set(0.9, 0.72, 2.8);
  canopy.position.set(0, 0.5, -2.1);
  root.add(canopy);

  // Glowing crimson afterburner core
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.flareSprite,
      color: 0xff3b1f,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(3.4, 3.4, 1);
  glow.position.set(0, 0.05, 5.2);
  root.add(glow);

  return root;
}

// Sleek Dark Matte 3D Fighter Cockpit + Angled Translucent Green Holographic HUD Combiner Glass
export function buildCockpitGroup(textures) {
  const root = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x101418, metalness: 0.35, roughness: 0.72 });
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x1b212a, metalness: 0.55, roughness: 0.42 });
  const noseMat = new THREE.MeshStandardMaterial({
    color: 0x3b4450,
    map: textures.aircraftSkin,
    metalness: 0.62,
    roughness: 0.36,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe6621c, metalness: 0.4, roughness: 0.38 });

  // Low sloped nose cowling dipping cleanly below windshield sightline so CVN-09 deck is 100% unobstructed!
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.52, 2.4, 12), noseMat);
  cowl.rotation.x = Math.PI * 0.5;
  cowl.scale.set(1.15, 0.28, 1.0);
  cowl.position.set(0, 0.28, -4.45);
  root.add(cowl);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 2.2), accentMat);
  stripe.position.set(0, 0.36, -4.45);
  root.add(stripe);

  // Anti-glare dashboard coaming & side console sills
  const glare = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 0.48), dashMat);
  glare.position.set(0, 0.62, -3.12);
  root.add(glare);
  for (const s of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 1.65), dashMat);
    sill.position.set(s * 0.85, 0.42, -2.55);
    root.add(sill);
  }

  // Angled outer stealth canopy frame arches
  const addBeam = (p0, p1, r, mat = strutMat) => {
    const v0 = new THREE.Vector3(...p0);
    const v1 = new THREE.Vector3(...p1);
    const dir = new THREE.Vector3().subVectors(v1, v0);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    mesh.position.copy(v0).add(v1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(mesh);
  };

  addBeam([-0.82, 0.66, -2.85], [-0.58, 1.44, -2.92], 0.028);
  addBeam([0.82, 0.66, -2.85], [0.58, 1.44, -2.92], 0.028);
  addBeam([-0.58, 1.44, -2.92], [0.58, 1.44, -2.92], 0.026);
  addBeam([-0.82, 0.66, -2.85], [-0.84, 0.74, -2.22], 0.022);
  addBeam([0.82, 0.66, -2.85], [0.84, 0.74, -2.22], 0.022);

  // Holographic HUD Projector Base & Angled Translucent Green Combiner Glass Pane!
  const hudBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.16), dashMat);
  hudBase.position.set(0, 0.73, -3.04);
  root.add(hudBase);
  const hudEmitter = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.015, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x38ff7a }),
  );
  hudEmitter.position.set(0, 0.758, -3.04);
  root.add(hudEmitter);

  const rimMat = new THREE.MeshStandardMaterial({ color: 0x26382e, metalness: 0.75, roughness: 0.25 });
  addBeam([-0.34, 0.74, -3.02], [-0.32, 1.30, -2.86], 0.006, rimMat);
  addBeam([0.34, 0.74, -3.02], [0.32, 1.30, -2.86], 0.006, rimMat);
  addBeam([-0.32, 1.30, -2.86], [0.32, 1.30, -2.86], 0.004, rimMat);

  const glassGeo = new THREE.PlaneGeometry(0.65, 0.58);
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0x38ff7a,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(glassGeo, glassMat);
  glassPane.position.set(0, 1.02, -2.94);
  glassPane.rotation.x = 0.27;
  root.add(glassPane);

  // Illuminated military green & amber cockpit master caution strips
  const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.03), new THREE.MeshBasicMaterial({ color: 0x38ff7a }));
  ledL.position.set(-0.54, 0.725, -2.99);
  root.add(ledL);
  const ledR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.03), new THREE.MeshBasicMaterial({ color: 0xffb000 }));
  ledR.position.set(0.54, 0.725, -2.99);
  root.add(ledR);

  return root;
}

export function buildAllPlayerAircraft(textures) {
  return {
    kf21: buildKF21(textures),
    vx14: buildVX14(textures),
    a12: buildA12(textures),
    cockpit: buildCockpitGroup(textures),
  };
}
