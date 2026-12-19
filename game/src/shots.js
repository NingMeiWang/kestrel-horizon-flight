// Deterministic V2 flight-state director for ?shot=chase|cockpit|canyon|debrief.
// Showcases all 3 distinct combat jets (KF-21, VX-14, A-12), Aircraft Carrier CVN-09 Solstice,
// Storm Fjord Suspension Bridge, holographic 3D cockpit, and phosphor-green military HUD!

import { CAMERA_MODES, SIM_STEP } from './config.js';
import { resetAircraftState, setAircraftType, stepAircraftPhysics, updateAvionicsTelemetry } from './aerodynamics.js';
import { completeMission, createMissionState, stepMission } from './missions.js';
import { snapCameraToAircraft, updateCamera } from './camera.js';

export function stageDeterministicShot(shotName, ac, camera, aspect) {
  if (shotName === 'cockpit') {
    // Shot 2: 3D Fighter Cockpit with angled green holographic HUD combiner glass on a textbook
    // 2.9 deg glideslope (2 White + 2 Red PAPI) lined up with weathered lit Kestrel Airbase RWY 09!
    setAircraftType(ac, 'kf21');
    const mission = createMissionState('island-approach');
    mission.activeRingIndex = 1;
    mission.ringsCleared = 1;
    mission.score = 840;
    mission.elapsedSec = 26.4;
    resetAircraftState(ac, {
      pos: [-1195, 58.2, -1.5],
      headingDeg: 90,
      pitchDeg: -3.2,
      rollDeg: 0.5,
      speedMps: 69,
      throttle: 0.42,
      gearDown: true,
      flaps: 2,
      fuel: 66,
      hull: 100,
    });
    for (let i = 0; i < 54; i++) {
      stepAircraftPhysics(ac, { pitch: -0.06, roll: 0, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepMission(mission, ac, SIM_STEP);
    }
    camera.mode = CAMERA_MODES.COCKPIT;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 14.2, ac.pos, ac.quat);
    return { mission, timeSec: 14.2 };
  }

  if (shotName === 'canyon') {
    // Shot 3: VX-14 KESTREL (canard delta interceptor!) banking at afterburner speed through
    // the sunset Storm Fjord canyon right toward the red-steel Suspension Bridge & FJORD NARROWS gate!
    setAircraftType(ac, 'vx14');
    const mission = createMissionState('storm-recon');
    mission.activeRingIndex = 2; // FJORD NARROWS right beyond the Suspension Bridge!
    mission.ringsCleared = 2;
    mission.score = 1920;
    mission.elapsedSec = 41.8;
    resetAircraftState(ac, {
      pos: [2490, 152, -790],
      headingDeg: 4,
      pitchDeg: -2.4,
      rollDeg: -24,
      speedMps: 124,
      throttle: 1.14,
      gearDown: false,
      flaps: 0,
      fuel: 47,
      hull: 96,
    });
    for (let i = 0; i < 66; i++) {
      const pitchHold = -(ac.pitchDeg + 1.8) * 0.045;
      stepAircraftPhysics(ac, { pitch: pitchHold, roll: -0.02, yaw: 0.02, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepMission(mission, ac, SIM_STEP);
    }
    camera.mode = CAMERA_MODES.CHASE;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 28.5, ac.pos, ac.quat);
    return { mission, timeSec: 28.5 };
  }

  if (shotName === 'debrief') {
    // Shot 4: A-12 IRONHAWK twin-turbine striker parked cleanly on weathered Kestrel Airbase RWY 09
    // with gear & flush flaps deployed beside the military-green GREASER LANDING Flight Debrief card!
    setAircraftType(ac, 'a12');
    const mission = createMissionState('island-approach');
    mission.activeRingIndex = 2;
    mission.ringsCleared = 2;
    mission.elapsedSec = 68.4;
    mission.score = 3980;
    resetAircraftState(ac, {
      pos: [-110, 16.92, -4],
      headingDeg: 90,
      pitchDeg: 0.3,
      rollDeg: 0,
      speedMps: 0,
      throttle: 0.06,
      gearDown: true,
      flaps: 2,
      fuel: 58,
      hull: 100,
      onGround: true,
    });
    ac.landed = true;
    ac.stoppedOnRunway = true;
    ac.touchdownFpm = 128;
    ac.touchdownOffsetM = 1.4;
    ac.touchdownAirfield = 'Kestrel Airbase';
    ac.landingGrade = 'GREASER LANDING';
    updateAvionicsTelemetry(ac);
    completeMission(mission, ac, 'GREASER LANDING');

    camera.mode = CAMERA_MODES.ORBIT;
    camera.orbitYaw = 2.42;
    camera.orbitPitch = 0.16;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 44.0, ac.pos, ac.quat);
    return { mission, timeSec: 44.0 };
  }

  // Shot 1 (COVER): KF-21 VANGUARD stealth fighter banking over sunlit fjord with Mach-diamond afterburners,
  // Aircraft Carrier CVN-09 Solstice visible in the fjord to port, weathered lit Kestrel Airbase runway ahead,
  // glowing Target Gates, snow-capped textured peaks, and phosphor-green combat HUD + dual MFDs!
  setAircraftType(ac, 'kf21');
  const mission = createMissionState('alpine-rings');
  mission.activeRingIndex = 0;
  mission.ringsCleared = 0;
  mission.score = 1250;
  mission.elapsedSec = 14.2;
  resetAircraftState(ac, {
    pos: [-1105, 224, -12],
    headingDeg: 88,
    pitchDeg: -3.2,
    rollDeg: 14,
    speedMps: 118,
    throttle: 1.14,
    gearDown: false,
    flaps: 0,
    fuel: 89,
    hull: 100,
  });
  for (let i = 0; i < 74; i++) {
    const pitchHold = -(ac.pitchDeg + 3.0) * 0.045;
    stepAircraftPhysics(ac, { pitch: pitchHold, roll: 0.0, yaw: 0.0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
  }
  camera.mode = CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, ac);
  updateCamera(camera, ac, SIM_STEP, aspect, 9.6, ac.pos, ac.quat);
  return { mission, timeSec: 9.6 };
}
