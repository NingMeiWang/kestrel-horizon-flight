// 6-DOF combat aircraft aerodynamics, 3-jet flight models, War Thunder-style Mouse-Aim
// PD Flight Instructor, carrier arresting-wire landings, and interpolation pose history.

import {
  AIRCRAFT_CATALOG,
  CARRIER,
  getAircraftSpec,
  METERS_TO_FEET,
  MPS_TO_FPM,
  MPS_TO_KNOTS,
  WORLD,
} from './config.js';
import {
  clamp,
  degToRad,
  lerp,
  quatConjugate,
  quatFromAxisAngle,
  quatFromHeadingPitchRoll,
  quatMul,
  quatNorm,
  quatRotateVec,
  radToDeg,
  v3Add,
  v3Dot,
  v3Len,
  v3Norm,
  v3Scale,
  v3Sub,
  wrapAngleDeg,
} from './math3d.js';
import { isOnRunway, sampleTerrainHeight } from './terrain.js';

export function createAircraftState(aircraftId = 'kf21') {
  const spec = getAircraftSpec(aircraftId);
  return {
    aircraftId: spec.id,
    spec,
    pos: [0, 300, 0],
    prevPos: [0, 300, 0],
    vel: [95, 0, 0],
    quat: quatFromHeadingPitchRoll(90, 0, 0),
    prevQuat: quatFromHeadingPitchRoll(90, 0, 0),
    angVel: [0, 0, 0],
    throttle: 0.78,
    flaps: 0,
    flapPos: 0,
    gearDown: false,
    gearPos: 0,
    airbrake: false,
    brakePos: 0,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    fuel: 100,
    hull: 100,
    gLoad: 1.0,
    maxGSeen: 1.0,
    speedMps: 95,
    iasKt: 185,
    altFt: 984,
    aglFt: 900,
    vsiFpm: 0,
    hdgDeg: 90,
    pitchDeg: 0,
    rollDeg: 0,
    alphaDeg: 2.0,
    stallWarning: false,
    lowFuelWarning: false,
    pullUpWarning: false,
    overGWarning: false,
    afterburnerActive: false,
    onGround: false,
    wheelBrakes: false,
    crashed: false,
    crashCause: '',
    landed: false,
    touchdownFpm: 0,
    touchdownOffsetM: 0,
    touchdownAirfield: null,
    landingGrade: '',
    stoppedOnRunway: false,
    trailsL: [],
    trailsR: [],
    trailTimer: 0,
  };
}

export function setAircraftType(ac, aircraftId) {
  const spec = getAircraftSpec(aircraftId);
  ac.aircraftId = spec.id;
  ac.spec = spec;
  ac.trailsL = [];
  ac.trailsR = [];
  return spec;
}

export function cycleAircraftType(ac) {
  const idx = AIRCRAFT_CATALOG.findIndex((a) => a.id === ac.aircraftId);
  const next = AIRCRAFT_CATALOG[(idx + 1) % AIRCRAFT_CATALOG.length];
  return setAircraftType(ac, next.id);
}

export function resetAircraftState(ac, spawn) {
  ac.pos = [...spawn.pos];
  ac.prevPos = [...spawn.pos];
  ac.quat = quatFromHeadingPitchRoll(spawn.headingDeg, spawn.pitchDeg ?? 0, spawn.rollDeg ?? 0);
  ac.prevQuat = [...ac.quat];
  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  const speed = spawn.speedMps ?? 92;
  ac.vel = v3Scale(fwd, speed);
  ac.angVel = [0, 0, 0];
  ac.throttle = spawn.throttle ?? 0.76;
  ac.flaps = spawn.flaps ?? 0;
  ac.flapPos = ac.flaps * 0.5;
  ac.gearDown = Boolean(spawn.gearDown);
  ac.gearPos = ac.gearDown ? 1 : 0;
  ac.airbrake = Boolean(spawn.airbrake);
  ac.brakePos = ac.airbrake ? 1 : 0;
  ac.aileron = 0;
  ac.elevator = 0;
  ac.rudder = 0;
  ac.fuel = spawn.fuel ?? 100;
  ac.hull = spawn.hull ?? 100;
  ac.gLoad = 1.0;
  ac.maxGSeen = 1.0;
  ac.onGround = Boolean(spawn.onGround);
  ac.wheelBrakes = false;
  ac.crashed = false;
  ac.crashCause = '';
  ac.landed = false;
  ac.touchdownFpm = 0;
  ac.touchdownOffsetM = 0;
  ac.touchdownAirfield = null;
  ac.landingGrade = '';
  ac.stoppedOnRunway = false;
  ac.trailsL = [];
  ac.trailsR = [];
  ac.trailTimer = 0;
  updateAvionicsTelemetry(ac);
}

export function getAircraftBasis(ac, q = ac.quat) {
  return {
    right: quatRotateVec(q, [1, 0, 0]),
    up: quatRotateVec(q, [0, 1, 0]),
    forward: quatRotateVec(q, [0, 0, -1]),
  };
}

// War Thunder-style smooth PD "Flight Instructor" for Mouse-Aim:
// Projects cursor screen coords into a 3D world aim ray and computes wobble-free coordinated bank + pitch + rudder.
export function computeMouseAimControls(ac, camera, mouseX, mouseY) {
  if (ac.onGround || ac.crashed || !camera.invViewProj) {
    return { pitch: 0, roll: 0, yaw: 0 };
  }

  // Unproject cursor NDC (mouseX in -1..1 right, mouseY in -1..1 down -> WebGL NDC y is inverted)
  const ndcX = clamp(mouseX, -0.92, 0.92);
  const ndcY = clamp(-mouseY, -0.92, 0.92);
  const inv = camera.invViewProj;
  const unproj = (z) => {
    const x = inv[0] * ndcX + inv[4] * ndcY + inv[8] * z + inv[12];
    const y = inv[1] * ndcX + inv[5] * ndcY + inv[9] * z + inv[13];
    const zz = inv[2] * ndcX + inv[6] * ndcY + inv[10] * z + inv[14];
    const w = inv[3] * ndcX + inv[7] * ndcY + inv[11] * z + inv[15];
    return [x / w, y / w, zz / w];
  };
  const nearPt = unproj(-1);
  const farPt = unproj(1);
  const rayDir = v3Norm(v3Sub(farPt, nearPt));

  // Aim at a virtual point 480m along cursor ray from camera
  const aimPoint = v3Add(camera.pos, v3Scale(rayDir, 480));
  const desiredDirWorld = v3Norm(v3Sub(aimPoint, ac.pos));

  // Transform desired direction into aircraft body frame (forward = -Z, right = +X, up = +Y)
  const qInv = quatConjugate(ac.quat);
  const localDir = quatRotateVec(qInv, desiredDirWorld);

  // World-horizontal error to command intuitive bank-to-turn (instead of awkward flat yawing)
  const { forward } = getAircraftBasis(ac);
  const desiredYaw = Math.atan2(desiredDirWorld[0], -desiredDirWorld[2]);
  const currentYaw = Math.atan2(forward[0], -forward[2]);
  let yawErr = desiredYaw - currentYaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  const desiredPitchRad = Math.asin(clamp(desiredDirWorld[1], -0.92, 0.92));
  const currentPitchRad = Math.asin(clamp(forward[1], -0.98, 0.98));
  const pitchErrWorld = desiredPitchRad - currentPitchRad;

  // Commanded roll angle proportional to heading error (max 68 deg smooth bank)
  const desiredRollDeg = clamp(radToDeg(yawErr) * 2.15, -68, 68);
  const rollErrRad = degToRad(desiredRollDeg - ac.rollDeg);

  // Body-frame pitch error smoothly guides nose straight onto cursor even while banked!
  const bodyPitchErr = Math.atan2(localDir[1], Math.max(0.25, -localDir[2]));
  const bodyYawErr = Math.atan2(localDir[0], Math.max(0.25, -localDir[2]));

  // PD gains with angular-velocity damping for zero oscillation
  const bankFactor = Math.cos(degToRad(clamp(ac.rollDeg, -70, 70)));
  const pitchBlend = lerp(bodyPitchErr, pitchErrWorld, clamp(bankFactor * 0.65, 0, 0.65));

  const pitchCmd = clamp(pitchBlend * 2.75 - ac.angVel[0] * 0.42, -1, 1);
  const rollCmd = clamp(rollErrRad * 2.05 + ac.angVel[2] * 0.34, -1, 1);
  const yawCmd = clamp(bodyYawErr * 1.15 + ac.angVel[1] * 0.25, -0.55, 0.55);

  return { pitch: pitchCmd, roll: rollCmd, yaw: yawCmd };
}

export function updateAvionicsTelemetry(ac) {
  const spec = ac.spec;
  const { right, up, forward } = getAircraftBasis(ac);
  const speed = v3Len(ac.vel);
  const altM = Math.max(0, ac.pos[1]);

  const runwayHit = isOnRunway(ac.pos[0], ac.pos[2], 6);
  const groundH = runwayHit?.isCarrier
    ? CARRIER.elevation
    : Math.max(WORLD.seaLevel, sampleTerrainHeight(ac.pos[0], ac.pos[2]));
  const aglM = Math.max(0, ac.pos[1] - groundH);

  const rhoRatio = Math.exp(-altM / 8500);
  ac.speedMps = speed;
  ac.iasKt = speed * Math.sqrt(rhoRatio) * MPS_TO_KNOTS;
  ac.altFt = altM * METERS_TO_FEET;
  ac.aglFt = aglM * METERS_TO_FEET;
  ac.vsiFpm = ac.vel[1] * MPS_TO_FPM;

  ac.hdgDeg = wrapAngleDeg(radToDeg(Math.atan2(forward[0], -forward[2])));
  ac.pitchDeg = radToDeg(Math.asin(clamp(forward[1], -1, 1)));
  ac.rollDeg = radToDeg(Math.atan2(-right[1], up[1]));

  const qInv = quatConjugate(ac.quat);
  const localVel = quatRotateVec(qInv, ac.vel);
  const fwdSpeed = Math.max(1, -localVel[2]);
  ac.alphaDeg = clamp(radToDeg(Math.atan2(-localVel[1], fwdSpeed)), -35, 45);

  ac.afterburnerActive = ac.throttle > 1.01 && ac.fuel > 0.2;
  ac.stallWarning = !ac.onGround && (ac.alphaDeg > spec.stallAoADeg - 1.5 || ac.iasKt < 74);
  ac.lowFuelWarning = ac.fuel < 18;
  ac.pullUpWarning = !ac.onGround && !ac.gearDown && ac.aglFt < 210 && ac.vsiFpm < -800;
  ac.overGWarning = Math.abs(ac.gLoad) > spec.maxSafeG - 0.8;
}

export function stepAircraftPhysics(ac, controls, dt, windVec = [0, 0, 0], turbulence = 0) {
  // Capture previous pose for silky 144Hz/240Hz frame interpolation
  ac.prevPos[0] = ac.pos[0];
  ac.prevPos[1] = ac.pos[1];
  ac.prevPos[2] = ac.pos[2];
  ac.prevQuat[0] = ac.quat[0];
  ac.prevQuat[1] = ac.quat[1];
  ac.prevQuat[2] = ac.quat[2];
  ac.prevQuat[3] = ac.quat[3];

  if (ac.crashed) {
    ac.vel = v3Scale(ac.vel, Math.max(0, 1 - 3.5 * dt));
    updateAvionicsTelemetry(ac);
    return;
  }

  const spec = ac.spec;

  // Smooth actuators (supports continuous throttle keys + discrete mouse wheel notches)
  ac.throttle = clamp(ac.throttle + controls.throttleDelta * dt + (controls.throttleStep ?? 0), 0, 1.2);
  ac.flapPos = lerp(ac.flapPos, ac.flaps * 0.5, clamp(dt * 4.5, 0, 1));
  ac.gearPos = lerp(ac.gearPos, ac.gearDown ? 1 : 0, clamp(dt * 2.8, 0, 1));
  ac.brakePos = lerp(ac.brakePos, ac.airbrake ? 1 : 0, clamp(dt * 6.0, 0, 1));
  ac.wheelBrakes = Boolean(controls.wheelBrakes || (ac.onGround && ac.throttle < 0.08));

  ac.elevator = lerp(ac.elevator, clamp(controls.pitch, -1, 1), clamp(dt * 14, 0, 1));
  ac.aileron = lerp(ac.aileron, clamp(controls.roll, -1, 1), clamp(dt * 16, 0, 1));
  ac.rudder = lerp(ac.rudder, clamp(controls.yaw, -1, 1), clamp(dt * 12, 0, 1));

  // Fuel consumption
  const effectiveThrottle = ac.fuel > 0 ? ac.throttle : 0;
  if (effectiveThrottle > 0.01) {
    const abFactor = effectiveThrottle > 1.0 ? spec.fuelBurnABMultiplier : 1.0;
    const burn = spec.fuelBurnDryPerSec * Math.min(effectiveThrottle, 1.0) * abFactor * dt;
    ac.fuel = Math.max(0, ac.fuel - burn);
  }

  const { right, up, forward } = getAircraftBasis(ac);
  const altM = Math.max(0, ac.pos[1]);
  const rho = spec.airDensity0 * Math.exp(-altM / 8500);

  const relAir = v3Sub(ac.vel, windVec);
  const qInv = quatConjugate(ac.quat);
  const localAir = quatRotateVec(qInv, relAir);
  const airspeed = v3Len(relAir);
  const qDyn = 0.5 * rho * airspeed * airspeed;

  const fwdAir = Math.max(2.0, -localAir[2]);
  const alphaRad = Math.atan2(-localAir[1], fwdAir);
  const alphaDeg = radToDeg(alphaRad);
  const betaRad = Math.atan2(localAir[0], fwdAir);

  // Lift curve with realistic stall break
  const zeroLiftAlpha = degToRad(2.2 + ac.flapPos * 3.8);
  const stallRad = degToRad(spec.stallAoADeg + ac.flapPos * 2.5);
  let cl;
  if (Math.abs(alphaRad) <= stallRad) {
    cl = (alphaRad + zeroLiftAlpha) * 4.9 + ac.flapPos * spec.flapLiftBonus;
  } else {
    const excess = Math.abs(alphaRad) - stallRad;
    const peak = (stallRad + zeroLiftAlpha) * 4.9 + ac.flapPos * spec.flapLiftBonus;
    cl = Math.sign(alphaRad) * Math.max(0.28, peak * Math.exp(-excess * 3.2));
  }
  cl = clamp(cl, -1.1, spec.maxLiftCoeff + ac.flapPos * spec.flapLiftBonus);

  // Drag polar
  const cd0 =
    spec.baseDrag +
    ac.flapPos * spec.flapDragBonus +
    ac.gearPos * spec.gearDragBonus +
    ac.brakePos * spec.brakeDragBonus;
  const cd = cd0 + spec.inducedDragFactor * cl * cl + 0.32 * Math.sin(betaRad) * Math.sin(betaRad);

  // Thrust
  const thrustMul =
    effectiveThrottle > 1.0
      ? 1.0 + (effectiveThrottle - 1.0) * 5.0 * (spec.afterburnerBoost - 1.0)
      : effectiveThrottle;
  const thrustMag = spec.maxDryThrust * thrustMul * (0.35 + 0.65 * (rho / spec.airDensity0));

  const liftMag = qDyn * spec.wingArea * cl;
  const dragMag = qDyn * spec.wingArea * cd;
  const sideMag = -qDyn * spec.wingArea * 1.15 * Math.sin(betaRad);

  const airDir = airspeed > 0.5 ? v3Scale(relAir, 1 / airspeed) : forward;
  const liftVec = v3Scale(up, liftMag);
  const dragVec = v3Scale(airDir, -dragMag);
  const sideVec = v3Scale(right, sideMag);
  const thrustVec = v3Scale(forward, thrustMag);
  const gravityVec = [0, -spec.mass * WORLD.gravity, 0];

  const totalForce = [
    liftVec[0] + dragVec[0] + sideVec[0] + thrustVec[0] + gravityVec[0],
    liftVec[1] + dragVec[1] + sideVec[1] + thrustVec[1] + gravityVec[1],
    liftVec[2] + dragVec[2] + sideVec[2] + thrustVec[2] + gravityVec[2],
  ];

  if (turbulence > 0 && !ac.onGround) {
    const tNow = performance.now ? performance.now() * 0.001 : 0;
    totalForce[0] += Math.cos(tNow * 2.4 + ac.pos[2] * 0.01) * turbulence * 3800;
    totalForce[1] += Math.sin(tNow * 3.1 + ac.pos[0] * 0.01) * turbulence * 5400;
  }

  const accel = v3Scale(totalForce, 1 / spec.mass);
  const nonGravAccel = [accel[0], accel[1] + WORLD.gravity, accel[2]];
  const targetG = clamp(v3Dot(nonGravAccel, up) / WORLD.gravity, -3.5, 11.0);
  ac.gLoad = lerp(ac.gLoad, ac.onGround ? 1.0 : targetG, clamp(dt * 8, 0, 1));
  ac.maxGSeen = Math.max(ac.maxGSeen, ac.gLoad);

  if (Math.abs(ac.gLoad) > spec.maxSafeG) {
    const excessG = Math.abs(ac.gLoad) - spec.maxSafeG;
    ac.hull = Math.max(0, ac.hull - (excessG * 3.5 * dt) / spec.hullScale);
    if (ac.hull <= 0) {
      ac.crashed = true;
      ac.crashCause = 'AIRFRAME OVERSTRESS — EXCESSIVE G-LOAD';
      return;
    }
  }

  const authority = clamp(airspeed / 66, 0.18, 1.25);
  const stallLoss = alphaDeg > spec.stallAoADeg ? 0.42 : 1.0;

  const weathervanePitch = -alphaRad * 0.52 * authority;
  const stallNoseDrop = alphaDeg > spec.stallAoADeg ? -0.58 * clamp((alphaDeg - spec.stallAoADeg) / 10, 0, 1) : 0;
  const bankTurnYaw = !ac.onGround ? -Math.sin(degToRad(ac.rollDeg)) * 0.34 * clamp(airspeed / 85, 0.2, 1.0) : 0;

  const targetPitchRate = ac.elevator * spec.pitchAuthority * authority * stallLoss + weathervanePitch + stallNoseDrop;
  const targetRollRate = -ac.aileron * spec.rollAuthority * authority * stallLoss;
  const targetYawRate = -ac.rudder * spec.yawAuthority * (ac.onGround ? 0.9 : authority) + bankTurnYaw - betaRad * 0.85 * authority;

  ac.angVel[0] = lerp(ac.angVel[0], targetPitchRate, clamp(dt * spec.dampingPitch, 0, 1));
  ac.angVel[1] = lerp(ac.angVel[1], targetYawRate, clamp(dt * spec.dampingYaw, 0, 1));
  ac.angVel[2] = lerp(ac.angVel[2], targetRollRate, clamp(dt * spec.dampingRoll, 0, 1));

  const dqPitch = quatFromAxisAngle([1, 0, 0], ac.angVel[0] * dt);
  const dqYaw = quatFromAxisAngle([0, 1, 0], ac.angVel[1] * dt);
  const dqRoll = quatFromAxisAngle([0, 0, 1], ac.angVel[2] * dt);
  ac.quat = quatNorm(quatMul(ac.quat, quatMul(dqYaw, quatMul(dqPitch, dqRoll))));

  ac.vel = v3Add(ac.vel, v3Scale(accel, dt));
  if (ac.pos[1] > WORLD.maxAltitude && ac.vel[1] > 0) ac.vel[1] *= 0.9;
  ac.pos = v3Add(ac.pos, v3Scale(ac.vel, dt));

  const bound = WORLD.halfSize - 350;
  ac.pos[0] = clamp(ac.pos[0], -bound, bound);
  ac.pos[2] = clamp(ac.pos[2], -bound, bound);

  // Surface collision: Airfield runways, Carrier CVN-09 flight deck, terrain, or fjord ocean
  const runwayHit = isOnRunway(ac.pos[0], ac.pos[2], 8);
  const terrainH = sampleTerrainHeight(ac.pos[0], ac.pos[2]);
  const onCarrierDeck = Boolean(runwayHit?.isCarrier && ac.pos[1] >= CARRIER.elevation - 3.5);
  const surfaceH = onCarrierDeck ? CARRIER.elevation : Math.max(WORLD.seaLevel, terrainH);
  const clearance = ac.gearPos > 0.65 ? spec.gearHeight : 0.95;

  if (ac.pos[1] <= surfaceH + clearance) {
    const overWater = !onCarrierDeck && terrainH < WORLD.seaLevel + 0.2;
    const sinkFpm = Math.max(0, -ac.vel[1] * MPS_TO_FPM);
    const bankAbs = Math.abs(ac.rollDeg);

    if (overWater) {
      ac.pos[1] = WORLD.seaLevel + 0.5;
      ac.hull = 0;
      ac.crashed = true;
      ac.crashCause = 'WATER IMPACT IN FJORD CHANNEL';
      ac.vel = [0, 0, 0];
    } else if (!ac.onGround) {
      const badGear = ac.gearPos < 0.72;
      const badBank = bankAbs > 22;
      const tooHard = sinkFpm > spec.maxTouchdownFpm;

      if (!runwayHit && (ac.speedMps > 42 || sinkFpm > 340)) {
        ac.pos[1] = surfaceH + 0.9;
        ac.hull = 0;
        ac.crashed = true;
        ac.crashCause = 'TERRAIN COLLISION OFF RUNWAY';
        ac.vel = [0, 0, 0];
      } else if (badGear) {
        ac.pos[1] = surfaceH + 0.9;
        ac.hull = 0;
        ac.crashed = true;
        ac.crashCause = 'BELLY IMPACT — LANDING GEAR RETRACTED';
        ac.vel = [0, 0, 0];
      } else if (badBank || tooHard) {
        ac.pos[1] = surfaceH + clearance;
        ac.hull = 0;
        ac.crashed = true;
        ac.crashCause = badBank
          ? `WINGTIP STRIKE ON TOUCHDOWN (${Math.round(bankAbs)}° BANK)`
          : `HARD LANDING STRUCTURAL FAILURE (-${Math.round(sinkFpm)} FPM)`;
        ac.vel = [0, 0, 0];
      } else {
        ac.onGround = true;
        ac.pos[1] = surfaceH + clearance;
        ac.vel[1] = 0;
        if (runwayHit) {
          ac.landed = true;
          ac.touchdownFpm = Math.round(sinkFpm);
          ac.touchdownOffsetM = Math.abs(runwayHit.across);
          ac.touchdownAirfield = runwayHit.airfield.name;
          if (onCarrierDeck) {
            ac.landingGrade = 'CARRIER WIRE TRAP';
          } else if (sinkFpm <= spec.greaserFpm) {
            ac.landingGrade = 'GREASER LANDING';
          } else if (sinkFpm <= spec.firmFpm) {
            ac.landingGrade = 'FIRM LANDING';
          } else {
            ac.landingGrade = 'HARD LANDING';
            ac.hull = Math.max(25, ac.hull - Math.round(((sinkFpm - 320) * 0.14) / spec.hullScale));
          }
        }
      }
    } else {
      ac.pos[1] = surfaceH + clearance;
      if (ac.vel[1] < 0) ac.vel[1] = 0;

      const curHdg = ac.hdgDeg;
      const targetPitch = clamp(ac.pitchDeg, -1.5, 11.5);
      const leveled = quatFromHeadingPitchRoll(curHdg, targetPitch, 0);
      ac.quat = quatNorm(lerpQuatFast(ac.quat, leveled, clamp(dt * 6.5, 0, 1)));

      // Carrier arresting wire rapidly decelerates aircraft on deck!
      const surfaceDrag = onCarrierDeck ? 24.0 : runwayHit ? 0.18 : 0.72;
      const brakeDecel = ac.wheelBrakes ? 15.0 : 0;
      const horizSpeed = Math.hypot(ac.vel[0], ac.vel[2]);
      if (horizSpeed > 0.1) {
        const newSpeed = Math.max(0, horizSpeed - (surfaceDrag + brakeDecel) * dt);
        const ratio = newSpeed / horizSpeed;
        ac.vel[0] *= ratio;
        ac.vel[2] *= ratio;
      } else {
        ac.vel[0] = 0;
        ac.vel[2] = 0;
      }

      const groundSpeed = Math.hypot(ac.vel[0], ac.vel[2]);
      if (groundSpeed > 0.4) {
        const noseH = [forward[0], 0, forward[2]];
        const nl = Math.hypot(noseH[0], noseH[2]) || 1;
        ac.vel[0] = lerp(ac.vel[0], (noseH[0] / nl) * groundSpeed, clamp(dt * 4.5, 0, 1));
        ac.vel[2] = lerp(ac.vel[2], (noseH[2] / nl) * groundSpeed, clamp(dt * 4.5, 0, 1));
      }

      if (runwayHit && groundSpeed < 3.5 && ac.landed) {
        ac.stoppedOnRunway = true;
      }

      if (liftMag > spec.mass * WORLD.gravity * 1.03 && ac.pitchDeg > 2.2) {
        ac.onGround = false;
        ac.stoppedOnRunway = false;
      }
    }
  } else {
    ac.onGround = false;
  }

  // Wingtip contrail ribbons using active aircraft's exact wingtip offsets
  ac.trailTimer += dt;
  const emitTrail = !ac.onGround && (airspeed > 68 || ac.gLoad > 1.8 || ac.afterburnerActive);
  if (ac.trailTimer >= 0.032) {
    ac.trailTimer = 0;
    if (emitTrail) {
      const tipL = v3Add(ac.pos, quatRotateVec(ac.quat, spec.wingtipOffsetL));
      const tipR = v3Add(ac.pos, quatRotateVec(ac.quat, spec.wingtipOffsetR));
      ac.trailsL.push(tipL);
      ac.trailsR.push(tipR);
      if (ac.trailsL.length > 52) {
        ac.trailsL.shift();
        ac.trailsR.shift();
      }
    } else if (ac.trailsL.length > 0) {
      ac.trailsL.shift();
      ac.trailsR.shift();
    }
  }

  updateAvionicsTelemetry(ac);
}

function lerpQuatFast(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  return [
    lerp(a[0], b[0] * sign, t),
    lerp(a[1], b[1] * sign, t),
    lerp(a[2], b[2] * sign, t),
    lerp(a[3], b[3] * sign, t),
  ];
}
