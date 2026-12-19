// Deterministic V4 Naval Air Combat screenshot director (?shot=chase|cockpit|canyon|debrief).
// Executes live aerodynamics, combat state, and pre-warmed volumetric battlefield VFX for iconic framing.

import { CAMERA_MODES, FRIENDLY_CARRIER, SIM_STEP } from './config.js';
import { quatFromHeadingPitchRoll, radToDeg, v3Norm, v3Scale, v3Sub, wrapAngleDeg } from './math3d.js';
import { resetAircraftState, setAircraftType, stepAircraftPhysics, updateAvionicsTelemetry } from './aerodynamics.js';
import { completeMission, createMissionState } from './missions.js';
import { createCombatState, spawnExplosion, spawnFlakBurst, stepCombat } from './combat.js';
import { snapCameraToAircraft, updateCamera } from './camera.js';

// Pre-warm a roaring burning-ship smoke column (fire-lit base transitioning to tall wind-drifted dark plume)
function seedBurningShipPlume(combat, basePos, puffCount, windX = 18, windZ = -12, baseSize = 26) {
  for (let i = 0; i < puffCount; i++) {
    const frac = i / Math.max(1, puffCount - 1);
    const maxAge = 6.2;
    const age = frac * maxAge * 0.90;
    const rise = frac * 175;
    const wobbleX = Math.sin(i * 1.9) * (6 + frac * 18);
    const wobbleZ = Math.cos(i * 2.3) * (6 + frac * 16);
    combat.smokePuffs.push({
      pos: [
        basePos[0] + windX * frac * 3.8 + wobbleX,
        basePos[1] + 6 + rise,
        basePos[2] + windZ * frac * 3.8 + wobbleZ,
      ],
      vel: [windX * 0.6, 18, windZ * 0.6],
      age,
      maxAge,
      size: baseSize * (0.72 + frac * 0.92),
      dark: true,
      fiery: true,
    });
  }
}

// Seed criss-crossing incandescent AA tracer salvos arching from burning warships into the sky
function seedAaTracerSalvo(combat, origin, targetPos, count = 6, spacing = 95) {
  const dir = v3Norm(v3Sub(targetPos, origin));
  const vel = v3Scale(dir, 540);
  for (let i = 0; i < count; i++) {
    const dist = 65 + i * spacing + (i % 2) * 28;
    const p = [
      origin[0] + dir[0] * dist,
      origin[1] + dir[1] * dist,
      origin[2] + dir[2] * dist,
    ];
    combat.bullets.push({
      pos: p,
      prevPos: [...p],
      vel: [...vel],
      life: 2.5,
      hostile: true,
    });
  }
}

// Seed a live mid-flight homing missile with a full sweeping 54-point curling white FBM smoke ribbon!
function seedHeroMissile(combat, startPos, endPos, targetId, targetKind, curveLift = 6, curveSide = 10) {
  const pts = [];
  const count = 54;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const arch = Math.sin(t * Math.PI);
    const px = startPos[0] + (endPos[0] - startPos[0]) * t;
    const py = startPos[1] + (endPos[1] - startPos[1]) * t + arch * curveLift;
    const pz = startPos[2] + (endPos[2] - startPos[2]) * t + arch * curveSide;
    pts.push([px, py, pz]);
  }
  const pLast = pts[pts.length - 1];
  const pPrev = pts[pts.length - 2];
  const dir = v3Norm(v3Sub(pLast, pPrev));
  const hdg = wrapAngleDeg(radToDeg(Math.atan2(dir[0], -dir[2])));
  const pitch = radToDeg(Math.asin(Math.max(-0.95, Math.min(0.95, dir[1]))));

  combat.missiles.push({
    pos: [...pLast],
    vel: v3Scale(dir, 390),
    quat: quatFromHeadingPitchRoll(hdg, pitch, 0),
    targetId,
    targetKind,
    life: 9.0,
    trail: pts,
    trailTimer: 0,
  });
}

export function stageDeterministicShot(shotName, ac, camera, aspect) {
  if (shotName === 'cockpit') {
    // Shot 2: 3D Fighter Cockpit on dramatic Short Final (~120m aft of CVN-09 stern ramp!)
    // so CVN-09's angled deck, 4 arresting wires, glowing port-side IFLOLS meatball bar,
    // parked starboard jets, lattice radar island & churning stern wake fill the windshield like Reference Image 2!
    setAircraftType(ac, 'kf21');
    const mission = createMissionState('carrier-recovery');
    mission.activeRingIndex = mission.def.rings.length;
    mission.ringsCleared = mission.def.rings.length;
    mission.score = 1650;
    mission.elapsedSec = 34.2;
    const combat = createCombatState(mission.def);

    // Elevated short-final sightline aligned with CVN-09's 82.5 deg angled landing runway!
    // Starting at [-398, 47.4, 36.4], 18 steps (~21m forward) settles at [-377, 45.2, 33.6] (~207m aft of stern ramp,
    // 24.2m above the 21m flight deck!), opening up the full angled runway, 4 cables, IFLOLS meatball & island!
    resetAircraftState(ac, {
      pos: [-398, 47.4, 36.4],
      headingDeg: 82.5,
      pitchDeg: -4.8,
      rollDeg: 0.0,
      speedMps: 72, // ~140 kt carrier approach
      throttle: 0.48,
      gearDown: true,
      flaps: 2,
      fuel: 58,
      hull: 98,
    });
    for (let i = 0; i < 18; i++) {
      const pitchHold = -(ac.pitchDeg + 4.8) * 0.06;
      stepAircraftPhysics(ac, { pitch: pitchHold, roll: -ac.rollDeg * 0.04, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
    }
    ac.alphaDeg = 7.2; // Textbook on-speed amber AoA
    camera.mode = CAMERA_MODES.COCKPIT;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 18.4, ac.pos, ac.quat);
    return { mission, combat, timeSec: 18.4 };
  }

  if (shotName === 'canyon') {
    // Shot 3: Crimson Dusk Fleet Strike ("炮火连天") — VX-14 KESTREL banking/diving with raised dorsal speedbrake
    // through fiery & dark charcoal volumetric AA flak + tracer crossfire toward burning CV-77 & CG-41!
    setAircraftType(ac, 'vx14');
    const mission = createMissionState('fleet-strike');
    mission.killsAir = 2;
    mission.killsShip = 1;
    mission.score = 3450;
    mission.elapsedSec = 54.6;
    const combat = createCombatState(mission.def);
    combat.heavyFlak = false;

    combat.enemyFighters[0].pos = [2960, 188, -110];
    combat.enemyFighters[0].vel = [32, 8, -75];
    combat.enemyFighters[0].quat = quatFromHeadingPitchRoll(30, 5, -36);
    combat.enemyFighters[1].pos = [3240, 240, -105];

    combat.enemyShips[0].burning = true;
    combat.enemyShips[1].burning = true;
    combat.enemyShips[1].hp = 35;

    resetAircraftState(ac, {
      pos: [2360, 178, -360],
      headingDeg: 82,
      pitchDeg: -4.2,
      rollDeg: -22,
      speedMps: 150,
      throttle: 1.15,
      gearDown: false,
      flaps: 0,
      fuel: 62,
      hull: 92,
    });
    ac.airbrake = true;
    ac.brakePos = 0.85;

    combat.lockedTarget = {
      id: combat.enemyFighters[0].id,
      kind: 'fighter',
      name: 'BANDIT-1',
      pos: [...combat.enemyFighters[0].pos],
      vel: [...combat.enemyFighters[0].vel],
      dist: 620,
      lockProgress: 1.0,
      locked: true,
    };

    seedBurningShipPlume(combat, [3115, 22, -238], 18, 22, 16, 34);
    seedBurningShipPlume(combat, [3190, 22, -252], 14, 20, 18, 28);
    // Drift CG-41's dark smoke plume port-ward (-Z) so VX-14's center nose/FPV sightline stays crystal-clear!
    seedBurningShipPlume(combat, [2740, 12, -578], 16, 10, -24, 24);

    spawnExplosion(combat, [3118, 28, -235], 68, true);
    spawnExplosion(combat, [2742, 20, -562], 54, true);

    // Mix of fresh fiery-core flak bursts AND older dark charcoal flak smoke bursts framing outer corridor!
    const flakSpecs = [
      { pos: [2720, 212, -225], age: 0.08 },
      { pos: [2870, 162, -165], age: 0.85 },
      { pos: [2960, 232, -285], age: 0.14 },
      { pos: [2840, 206, -240], age: 1.15 },
      { pos: [2730, 240, -505], age: 0.72 },
      { pos: [3040, 178, -155], age: 0.10 },
    ];
    for (const fs of flakSpecs) {
      spawnFlakBurst(combat, fs.pos);
      combat.flakClouds[combat.flakClouds.length - 1].age = fs.age;
    }

    seedAaTracerSalvo(combat, [3120, 28, -240], [2540, 235, -420], 7, 100);
    seedAaTracerSalvo(combat, [2740, 18, -560], [2620, 245, -180], 7, 100);
    seedAaTracerSalvo(combat, [2780, 18, 160], [2740, 225, -380], 6, 105);

    for (let i = 0; i < 34; i++) {
      const pitchHold = -(ac.pitchDeg + 4.2) * 0.045;
      stepAircraftPhysics(ac, { pitch: pitchHold, roll: -0.02, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepCombat(combat, ac, mission, SIM_STEP, 28 + i * SIM_STEP, {
        fireCannon: i > 18 && i % 4 === 0,
        fireMissile: false,
      });
    }
    ac.brakePos = 0.85;
    ac.gLoad = 4.2;
    ac.vaporConeAlpha = 0.52;

    // Dramatic diagonal homing missile with curling white smoke ribbon streaking toward BANDIT-1!
    seedHeroMissile(
      combat,
      [ac.pos[0] + 46, ac.pos[1] - 10, ac.pos[2] + 68],
      [ac.pos[0] + 310, ac.pos[1] + 24, ac.pos[2] + 135],
      combat.enemyFighters[0].id,
      'fighter',
      -5,
      8,
    );
    ac.missileAmmo = 7;

    if (combat.enemyFighters[0].alive) {
      combat.lockedTarget = {
        id: combat.enemyFighters[0].id,
        kind: 'fighter',
        name: 'BANDIT-1',
        pos: [...combat.enemyFighters[0].pos],
        vel: [...combat.enemyFighters[0].vel],
        dist: 520,
        lockProgress: 1.0,
        locked: true,
      };
    }

    camera.mode = CAMERA_MODES.CHASE;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 29.2, ac.pos, ac.quat);
    return { mission, combat, timeSec: 29.2 };
  }

  if (shotName === 'debrief') {
    // Shot 4: A-12 IRONHAWK arrested on Wire 3 of CVN-09 VANGUARD — 3/4 front-left museum-grade showcase!
    setAircraftType(ac, 'a12');
    const mission = createMissionState('carrier-recovery');
    mission.activeRingIndex = mission.def.rings.length;
    mission.ringsCleared = mission.def.rings.length;
    mission.killsAir = 3;
    mission.killsShip = 2;
    mission.elapsedSec = 94.2;
    mission.score = 6450;
    const combat = createCombatState(mission.def);

    resetAircraftState(ac, {
      pos: [-64, FRIENDLY_CARRIER.elevation + 1.94, -5],
      headingDeg: 90,
      pitchDeg: 0.4,
      rollDeg: 0,
      speedMps: 0,
      throttle: 0.08,
      gearDown: true,
      flaps: 2,
      fuel: 56,
      hull: 96,
      onGround: true,
    });
    ac.landed = true;
    ac.stoppedOnRunway = true;
    ac.wireNumber = 3;
    ac.touchdownFpm = 148;
    ac.touchdownOffsetM = 1.2;
    ac.touchdownAirfield = FRIENDLY_CARRIER.name;
    ac.landingGrade = 'CARRIER WIRE 3 TRAP';
    updateAvionicsTelemetry(ac);
    completeMission(mission, ac, 'CARRIER WIRE 3 TRAP');

    camera.mode = CAMERA_MODES.ORBIT;
    camera.orbitYaw = 2.44;
    camera.orbitPitch = 0.14;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 44.0, ac.pos, ac.quat);
    return { mission, combat, timeSec: 44.0 };
  }

  // =========================================================================
  // Shot 1 (COVER — ICONIC NAVAL AIR COMBAT HERO FRAME matching Reference Image 1!)
  // - Lower-left: CVN-09 VANGUARD angled deck, 5 folded-wing jets, island, catapult steam & Kelvin V-wake
  // - Foreground center: KF-21 VANGUARD banking right (~28 deg) with gleaming stealth panels,
  //   gold canopy + pilot, white LERX over-wing condensation mist & twin sapphire/amber Mach shock-diamond plumes
  // - Mid-right diagonal: Bold curling white FBM homing missile smoke trail sweeping diagonally
  //   from lower-right foreground straight toward the red-locked TGT / LOCK aggressor!
  // - Upper-right horizon: Burning hostile warships with fire-lit dark smoke columns, orange-red AA tracers,
  //   and high-contrast dark charcoal + fiery-core cauliflower AA flak bursts!
  // =========================================================================
  setAircraftType(ac, 'kf21');
  const mission = createMissionState('carrier-scramble');
  mission.activeRingIndex = mission.def.rings.length;
  mission.killsAir = 1;
  mission.score = 1850;
  mission.elapsedSec = 24.8;
  const combat = createCombatState(mission.def);
  combat.heavyFlak = false;

  // Stage hostile warships clearly along the mid-right horizon (~1.5–1.9 km ahead-right!)
  combat.enemyShips[0].pos = [1480, 20, 440]; // CV-77 IRONCLAD
  combat.enemyShips[0].burning = true;
  combat.enemyShips[1].pos = [1180, 10, 310]; // CG-41 BASTION
  combat.enemyShips[1].burning = true;
  combat.enemyShips[2].pos = [1400, 10, 610]; // CG-44 SCORPION
  combat.enemyShips[2].burning = true;

  // Stage locked enemy aggressor cleanly in upper-center-right sky (matching Reference Image 1!)
  combat.enemyFighters[0].pos = [640, 194, 152];
  combat.enemyFighters[0].vel = [18, 4, -55];
  combat.enemyFighters[0].quat = quatFromHeadingPitchRoll(24, 3, -34);
  combat.enemyFighters[1].pos = [1280, 260, 290];
  combat.enemyFighters[2].alive = false;
  combat.enemyFighters[3].alive = false;

  // Start aft-starboard of CVN-09 so supercarrier sits heroically in lower-left third!
  resetAircraftState(ac, {
    pos: [-325, 108, 118],
    headingDeg: 84,
    pitchDeg: -2.0,
    rollDeg: 27,
    speedMps: 158,
    throttle: 1.18,
    gearDown: false,
    flaps: 0,
    fuel: 86,
    hull: 100,
    vaporConeAlpha: 0.88,
  });

  combat.lockedTarget = {
    id: combat.enemyFighters[0].id,
    kind: 'fighter',
    name: 'BANDIT-1',
    pos: [...combat.enemyFighters[0].pos],
    vel: [...combat.enemyFighters[0].vel],
    dist: 960,
    lockProgress: 1.0,
    locked: true,
  };

  // Pre-warm tall roaring fire-lit dark smoke columns rising from burning enemy warships on right horizon!
  seedBurningShipPlume(combat, [1180, 12, 310], 18, 22, 16, 26);
  seedBurningShipPlume(combat, [1480, 22, 440], 20, 26, 18, 34);
  seedBurningShipPlume(combat, [1400, 12, 610], 14, 24, 16, 24);

  spawnExplosion(combat, [1180, 18, 310], 42, true);
  spawnExplosion(combat, [1470, 28, 436], 54, true);

  // High-contrast mix of fresh fiery-core flak bursts AND older dark charcoal cauliflower flak smoke clouds!
  const coverFlaks = [
    { pos: [930, 246, 255], age: 0.08 },   // Blazing fresh orange core inside black smoke
    { pos: [1120, 292, 335], age: 0.78 },  // Dark ragged cauliflower flak cloud
    { pos: [1010, 202, 295], age: 0.14 },  // Fiery-cored flak burst
    { pos: [1220, 252, 245], age: 1.05 },  // Older dark flak smoke burst
    { pos: [860, 272, 220], age: 0.65 },   // Mid-age smoky flak puff
  ];
  for (const cf of coverFlaks) {
    spawnFlakBurst(combat, cf.pos);
    combat.flakClouds[combat.flakClouds.length - 1].age = cf.age;
  }

  // Criss-crossing orange-red AA tracer salvos arching from the burning warships into the upper-right sky!
  seedAaTracerSalvo(combat, [1180, 18, 310], [720, 360, 190], 8, 86);
  seedAaTracerSalvo(combat, [1480, 26, 440], [840, 345, 210], 8, 96);
  seedAaTracerSalvo(combat, [1400, 18, 610], [960, 320, 270], 6, 94);

  for (let i = 0; i < 30; i++) {
    const pitchHold = -(ac.pitchDeg + 2.0) * 0.05;
    const rollHold = (28 - ac.rollDeg) * 0.03;
    stepAircraftPhysics(ac, { pitch: pitchHold, roll: rollHold, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
    stepCombat(combat, ac, mission, SIM_STEP, 10 + i * SIM_STEP, {
      fireCannon: false,
      fireMissile: false,
    });
  }

  // ICONIC DIAGONAL WHITE MISSILE SMOKE TRAIL (exact geometric twin of Reference Image 1!):
  // Sweeps diagonally from lower-right foreground over the dark sapphire sea straight up-left toward TGT / LOCK!
  seedHeroMissile(
    combat,
    [ac.pos[0] + 72, ac.pos[1] - 32, ac.pos[2] + 66],
    [ac.pos[0] + 245, ac.pos[1] + 26, ac.pos[2] + 16],
    combat.enemyFighters[0].id,
    'fighter',
    -2,
    4,
  );
  ac.missileAmmo = 7;

  // Vivid high-G LERX condensation mist + Mach boost state on hero frame
  ac.gLoad = 5.6;
  ac.vaporConeAlpha = 0.88;
  ac.speedStreakAlpha = 0.40;

  if (combat.enemyFighters[0].alive) {
    combat.lockedTarget = {
      id: combat.enemyFighters[0].id,
      kind: 'fighter',
      name: 'BANDIT-1',
      pos: [...combat.enemyFighters[0].pos],
      vel: [...combat.enemyFighters[0].vel],
      dist: 890,
      lockProgress: 1.0,
      locked: true,
    };
  }

  camera.mode = CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, ac);
  updateCamera(camera, ac, SIM_STEP, aspect, 11.4, ac.pos, ac.quat);
  return { mission, combat, timeSec: 11.4 };
}
