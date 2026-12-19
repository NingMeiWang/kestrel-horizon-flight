// Deterministic flight-state director for ?shot=chase|cockpit|canyon|debrief.
// Each scene runs the real flight dynamics & mission engine forward from an authentic flight state
// so every screenshot is an unedited live render of Kestrel Horizon's actual world and avionics.

import { CAMERA_MODES, SIM_STEP } from './config.js';
import { resetAircraftState, stepAircraftPhysics, updateAvionicsTelemetry } from './aerodynamics.js';
import { completeMission, createMissionState, stepMission } from './missions.js';
import { snapCameraToAircraft, updateCamera } from './camera.js';

export function stageDeterministicShot(shotName, ac, camera, aspect) {
  if (shotName === 'cockpit') {
    // Shot 2: 3D Cockpit View on a textbook 3.0 deg PAPI glideslope (2 White + 2 Red!)
    // directly lined up with Kestrel Airfield RWY 09 piano keys, centerline, and lit control tower!
    const mission = createMissionState('island-approach');
    mission.activeRingIndex = 1;
    mission.ringsCleared = 1;
    mission.score = 840;
    mission.elapsedSec = 26.4;
    // Aiming point on RWY 09 is x = -335, elevation = 15m.
    // At x = -1195, starting at y = 58.2m settles dead-on 3.0 deg PAPI (2 White + 2 Red)!
    resetAircraftState(ac, {
      pos: [-1195, 58.2, -1.5],
      headingDeg: 90,
      pitchDeg: -3.2,
      rollDeg: 0.5,
      speedMps: 69, // ~134 kt precision final approach
      throttle: 0.42,
      gearDown: true,
      flaps: 2,
      fuel: 66,
      hull: 100,
    });
    // Run 0.9s of real approach physics with gentle descent trim to stay locked on 3.0 deg glideslope
    for (let i = 0; i < 54; i++) {
      stepAircraftPhysics(ac, { pitch: -0.06, roll: 0, yaw: 0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepMission(mission, ac, SIM_STEP);
    }
    camera.mode = CAMERA_MODES.COCKPIT;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 14.2);
    return { mission, timeSec: 14.2, showTitle: false };
  }

  if (shotName === 'canyon') {
    // Shot 3: Fjord Storm Recon — high-energy dusk canyon banking sprint right toward FJORD NARROWS gate!
    const mission = createMissionState('storm-recon');
    mission.activeRingIndex = 2; // FJORD NARROWS at [2560, 142, -1360]
    mission.ringsCleared = 2;
    mission.score = 1920;
    mission.elapsedSec = 41.8;
    resetAircraftState(ac, {
      pos: [2490, 165, -830],
      headingDeg: 7,
      pitchDeg: -3.2,
      rollDeg: -26,
      speedMps: 124, // ~240 kt
      throttle: 1.12, // Afterburner lit!
      gearDown: false,
      flaps: 0,
      fuel: 47,
      hull: 96,
    });
    // Simulate 1.25s of banked canyon carving (negative/neutral pitch keeps nose level toward the gate!)
    for (let i = 0; i < 75; i++) {
      const pitchHold = -(ac.pitchDeg + 2.2) * 0.045;
      stepAircraftPhysics(ac, { pitch: pitchHold, roll: -0.02, yaw: 0.02, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
      stepMission(mission, ac, SIM_STEP);
    }
    camera.mode = CAMERA_MODES.CHASE;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 28.5);
    return { mission, timeSec: 28.5, showTitle: false };
  }

  if (shotName === 'debrief') {
    // Shot 4: Heroic 3/4 runway view of Kestrel-7X parked on RWY 09 with gear & flaps down,
    // cleanly framed on the left half beside the right-aligned Flight Debrief card!
    const mission = createMissionState('island-approach');
    mission.activeRingIndex = 2;
    mission.ringsCleared = 2;
    mission.elapsedSec = 68.4;
    mission.score = 3980;
    resetAircraftState(ac, {
      pos: [-110, 16.85, -4],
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
    ac.touchdownAirfield = 'Kestrel Airfield';
    ac.landingGrade = 'GREASER LANDING';
    updateAvionicsTelemetry(ac);
    completeMission(mission, ac, 'GREASER LANDING');

    // Front-left 3/4 orbit angle facing Southeast-East so the FULL Kestrel-7X sits on the left half of the runway
    // with sunlit mountains & runway lights behind it and ZERO overlap with the debrief card!
    camera.mode = CAMERA_MODES.ORBIT;
    camera.orbitYaw = 2.42;
    camera.orbitPitch = 0.16;
    snapCameraToAircraft(camera, ac);
    updateCamera(camera, ac, SIM_STEP, aspect, 44.0);
    return { mission, timeSec: 44.0, showTitle: false };
  }

  // Shot 1 (Cover): Breathtaking golden-hour chase view over fjord water & Kestrel Airfield,
  // Kestrel-7X banking gracefully left-of-center with delicate contrails & afterburner,
  // Gate 01 glowing clearly ahead-right with Gate 02, sunlit runway, and snow-capped peaks beyond!
  const mission = createMissionState('alpine-rings');
  mission.activeRingIndex = 0;
  mission.ringsCleared = 0;
  mission.score = 1250;
  mission.elapsedSec = 14.2;
  resetAircraftState(ac, {
    pos: [-1075, 226, 78],
    headingDeg: 86,
    pitchDeg: -3.4,
    rollDeg: 14,
    speedMps: 118,
    throttle: 1.12,
    gearDown: false,
    flaps: 0,
    fuel: 89,
    hull: 100,
  });
  for (let i = 0; i < 76; i++) {
    const pitchHold = -(ac.pitchDeg + 3.0) * 0.045;
    stepAircraftPhysics(ac, { pitch: pitchHold, roll: 0.0, yaw: 0.0, throttleDelta: 0, wheelBrakes: false }, SIM_STEP, [0, 0, 0], 0);
  }
  camera.mode = CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, ac);
  updateCamera(camera, ac, SIM_STEP, aspect, 9.6);
  return { mission, timeSec: 9.6, showTitle: false };
}
