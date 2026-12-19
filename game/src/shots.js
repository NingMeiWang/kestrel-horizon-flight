// Deterministic V3 Naval Air Combat screenshot director (?shot=chase|cockpit|canyon|debrief).
// Every shot executes live Three.js rendering, aerodynamics, and naval combat state for 4 cinematic frames!

import { CAMERA_MODES, FRIENDLY_CARRIER, SIM_STEP } from './config.js';
import { quatFromHeadingPitchRoll } from './math3d.js';
import { resetAircraftState, setAircraftType, stepAircraftPhysics, updateAvionicsTelemetry } from './aerodynamics.js';
import { completeMission, createMissionState } from './missions.js';
import { createCombatState, firePlayerMissile, spawnExplosion, spawnFlakBurst, stepCombat } from './combat.js';
import { snapCameraToAircraft, updateCamera } from './camera.js';

export function stageDeterministicShot(shotName, ac, camera, aspect) {
  if (shotName === 'cockpit') {
    // Shot 2: 3D Fighter Cockpit with green holographic HUD combiner glass on textbook final approach
    // to CVN-09 VANGUARD angled flight deck (clear carrier deck, painted 09, 2-White/2-Red PAPI, GEAR DN, FLP 2)!
    setAircraftType(ac, 'kf21');
    const mission = createMissionState('carrier-recovery');
    mission.activeRingIndex = 1;
    mission.ringsCleared = 1;
    mission.score = 1450;
    mission.elapsedSec = 31.4;
    const combat = createCombatState(mission.def);

    // At x = -640 (558m from Wire 3 aiming point at -82), 3.2 deg optical glideslope is y = 52.2m!
    resetAircraftState(ac, {
      pos: [-710, 56.0, -2.0],
      headingDeg: 90,
      pitchDeg: -3.2,
      rollDeg: 0.4,
      speedMps: 71,
      throttle: 0.46,
      gearDown: true,
      flaps: 2,
      fuel: 54,
      hull: 96,
    });
    for (let i = 0; i < 42; i++) {
      stepAircraftPhysics(ac, { pitch: -0.05, roll: 0, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
    }
    camera.mode = CAMERA_MODES.COCKPIT;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 18.4, ac.pos, ac.quat);
    return { mission, combat, timeSec: 18.4 };
  }

  if (shotName === 'canyon') {
    // Shot 3: Intense Sunset Fleet Strike! VX-14 KESTREL (canard delta jet) diving past burning enemy cruiser
    // and hostile carrier CV-77 IRONCLAD, firing 20mm tracers & homing missile through blazing AA flak & explosions!
    setAircraftType(ac, 'vx14');
    const mission = createMissionState('fleet-strike');
    mission.killsAir = 2;
    mission.killsShip = 1;
    mission.score = 3200;
    mission.elapsedSec = 54.6;
    const combat = createCombatState(mission.def);

    combat.enemyFighters[0].pos = [2920, 175, -280];
    combat.enemyFighters[0].vel = [35, 6, -80];
    combat.enemyFighters[0].quat = quatFromHeadingPitchRoll(32, 4, -36);
    combat.enemyFighters[1].pos = [3220, 230, -110];

    combat.enemyShips[0].burning = true;
    combat.enemyShips[1].burning = true;
    combat.enemyShips[1].hp = 40;

    resetAircraftState(ac, {
      pos: [2280, 188, -160],
      headingDeg: 82,
      pitchDeg: -4.2,
      rollDeg: -22,
      speedMps: 146,
      throttle: 1.15,
      gearDown: false,
      flaps: 0,
      fuel: 62,
      hull: 92,
    });

    combat.lockedTarget = {
      id: combat.enemyFighters[0].id,
      kind: 'fighter',
      name: 'BANDIT-1',
      pos: [...combat.enemyFighters[0].pos],
      vel: [...combat.enemyFighters[0].vel],
      dist: 650,
      lockProgress: 1.0,
      locked: true,
    };

    // Blazing flak clouds, deck explosions on CV-77 & CG-41, and active AA tracer streams!
    spawnFlakBurst(combat, [2640, 195, -245]);
    spawnFlakBurst(combat, [2790, 160, -120]);
    spawnFlakBurst(combat, [2960, 235, -340]);
    spawnExplosion(combat, [2740, 26, -560], 68, true);
    spawnExplosion(combat, [3120, 32, -238], 58, true);

    for (let i = 0; i < 42; i++) {
      const pitchHold = -(ac.pitchDeg + 3.8) * 0.045;
      stepAircraftPhysics(ac, { pitch: pitchHold, roll: -0.02, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepCombat(combat, ac, mission, SIM_STEP, 28 + i * SIM_STEP, {
        fireCannon: i > 20 && i % 4 === 0,
        fireMissile: i === 24,
      });
    }
    if (combat.enemyFighters[0].alive) {
      combat.lockedTarget = {
        id: combat.enemyFighters[0].id,
        kind: 'fighter',
        name: 'BANDIT-1',
        pos: [...combat.enemyFighters[0].pos],
        vel: [...combat.enemyFighters[0].vel],
        dist: 480,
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
    // Shot 4: A-12 IRONHAWK parked on CVN-09 VANGUARD flight deck after catching Wire 3!
    setAircraftType(ac, 'a12');
    const mission = createMissionState('carrier-recovery');
    mission.activeRingIndex = 2;
    mission.ringsCleared = 2;
    mission.killsAir = 3;
    mission.killsShip = 2;
    mission.elapsedSec = 94.2;
    mission.score = 6450;
    const combat = createCombatState(mission.def);

    resetAircraftState(ac, {
      pos: [-58, FRIENDLY_CARRIER.elevation + 1.94, -4],
      headingDeg: 90,
      pitchDeg: 0.3,
      rollDeg: 0,
      speedMps: 0,
      throttle: 0.06,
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
    camera.orbitYaw = 2.38;
    camera.orbitPitch = 0.16;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 44.0, ac.pos, ac.quat);
    return { mission, combat, timeSec: 44.0 };
  }

  // Shot 1 (COVER — ICONIC NAVAL AIR COMBAT COVER!):
  // KF-21 VANGUARD stealth fighter sweeping low past friendly carrier CVN-09 VANGUARD (clearly visible below-left
  // with painted 09 deck, island tower & escorts!) at afterburner Mach boost with sleek feathered vapor cone,
  // firing yellow tracers & a crisp white-smoke homing missile toward a locked bandit amid AA flak ahead!
  setAircraftType(ac, 'kf21');
  const mission = createMissionState('carrier-scramble');
  mission.activeRingIndex = 0;
  mission.killsAir = 1;
  mission.score = 1850;
  mission.elapsedSec = 24.8;
  const combat = createCombatState(mission.def);

  combat.enemyFighters[0].pos = [1220, 178, -55];
  combat.enemyFighters[0].vel = [25, 4, -80];
  combat.enemyFighters[0].quat = quatFromHeadingPitchRoll(20, 2, -32);
  combat.enemyFighters[1].pos = [1650, 225, -240];
  combat.enemyShips[0].burning = true;
  combat.enemyShips[1].burning = true;

  // Start just aft & starboard of CVN-09 so the friendly carrier glides dramatically into the lower-left foreground!
  resetAircraftState(ac, {
    pos: [-410, 118, 120],
    headingDeg: 84,
    pitchDeg: -2.2,
    rollDeg: 14,
    speedMps: 150,
    throttle: 1.18,
    gearDown: false,
    flaps: 0,
    fuel: 86,
    hull: 100,
    vaporConeAlpha: 0.72,
  });

  combat.lockedTarget = {
    id: combat.enemyFighters[0].id,
    kind: 'fighter',
    name: 'BANDIT-1',
    pos: [...combat.enemyFighters[0].pos],
    vel: [...combat.enemyFighters[0].vel],
    dist: 1620,
    lockProgress: 1.0,
    locked: true,
  };

  spawnFlakBurst(combat, [980, 185, -95]);
  spawnFlakBurst(combat, [1320, 165, -20]);
  spawnFlakBurst(combat, [1580, 215, -180]);
  spawnExplosion(combat, [2740, 28, -560], 68, true);

  for (let i = 0; i < 36; i++) {
    const pitchHold = -(ac.pitchDeg + 1.8) * 0.04;
    stepAircraftPhysics(ac, { pitch: pitchHold, roll: 0, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
    stepCombat(combat, ac, mission, SIM_STEP, 10 + i * SIM_STEP, {
      fireCannon: i > 18 && i % 5 === 0,
      fireMissile: i === 20,
    });
  }
  ac.vaporConeAlpha = 0.72;
  ac.speedStreakAlpha = 0.58;
  if (combat.enemyFighters[0].alive) {
    combat.lockedTarget = {
      id: combat.enemyFighters[0].id,
      kind: 'fighter',
      name: 'BANDIT-1',
      pos: [...combat.enemyFighters[0].pos],
      vel: [...combat.enemyFighters[0].vel],
      dist: 1180,
      lockProgress: 1.0,
      locked: true,
    };
  }

  camera.mode = CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, ac);
  updateCamera(camera, ac, SIM_STEP, aspect, 11.2, ac.pos, ac.quat);
  return { mission, combat, timeSec: 11.2 };
}
