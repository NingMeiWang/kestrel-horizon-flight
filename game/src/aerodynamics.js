// 6-DOF naval combat aerodynamics, 3-jet flight models, War Thunder-style Mouse-Aim
// PD Flight Instructor, carrier catapult takeoff & arresting-wire traps, plus inertia/vapor-cone telemetry.

import {
  AIRCRAFT_CATALOG,
  FRIENDLY_CARRIER,
  getAircraftSpec,
  METERS_TO_FEET,
  MPS_TO_FPM,
  MPS_TO_KNOTS,
  WEAPONS,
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

export function toDeckLocal(x, z, carrier = FRIENDLY_CARRIER) {
  const rad = degToRad(carrier.headingDeg);
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const rx = Math.cos(rad);
  const rz = Math.sin(rad);
  const dx = x - carrier.x;
  const dz = z - carrier.z;
  return {
    along: dx * fx + dz * fz,
    across: dx * rx + dz * rz,
  };
}

export function isOnCarrierDeck(x, z, margin = 6) {
  const loc = toDeckLocal(x, z, FRIENDLY_CARRIER);
  if (
    Math.abs(loc.along) <= FRIENDLY_CARRIER.length * 0.5 + margin &&
    Math.abs(loc.across) <= FRIENDLY_CARRIER.width * 0.5 + margin
  ) {
    return { carrier: FRIENDLY_CARRIER, along: loc.along, across: loc.across };
  }
  return null;
}

export function computeCarrierPapi(carrier, aircraftPos) {
  const rad = degToRad(carrier.headingDeg);
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const aimAlong = -carrier.length * 0.5 + 88; // Wire 3 target zone!
  const aimX = carrier.x + aimAlong * fx;
  const aimZ = carrier.z + aimAlong * fz;
  const dx = aircraftPos[0] - aimX;
  const dz = aircraftPos[2] - aimZ;
  const distAhead = Math.max(10, -(dx * fx + dz * fz));
  const altAbove = Math.max(0, aircraftPos[1] - carrier.elevation);
  const glideAngleDeg = (Math.atan2(altAbove, distAhead) * 180) / Math.PI;
  const thresholds = [2.6, 3.0, 3.4, 3.8]; // Navy 3.2 deg optical glideslope!
  const lamps = thresholds.map((th) => ({ isWhite: glideAngleDeg > th }));
  return { lamps, glideAngleDeg };
}

export function createAircraftState(aircraftId = 'kf21') {
  const spec = getAircraftSpec(aircraftId);
  return {
    aircraftId: spec.id,
    spec,
    pos: [0, 200, 0],
    prevPos: [0, 200, 0],
    vel: [110, 0, 0],
    quat: quatFromHeadingPitchRoll(90, 0, 0),
    prevQuat: quatFromHeadingPitchRoll(90, 0, 0),
    angVel: [0, 0, 0],
    throttle: 0.82,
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
    // Visceral acceleration / deceleration telemetry for camera inertia & Mach vapor cone!
    longAccelG: 0,       // +forward G when boosting, -backward G when braking
    vaporConeAlpha: 0,   // 0..1 translucent Prandtl-Glauert shock cone intensity
    speedStreakAlpha: 0, // 0..1 screen-edge speed-rush lines
    speedMps: 110,
    iasKt: 214,
    mach: 0.32,
    altFt: 656,
    aglFt: 656,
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
    // Weapons inventory
    cannonAmmo: WEAPONS.cannonAmmoMax,
    missileAmmo: WEAPONS.missileAmmoMax,
    // Ground / carrier deck state
    onGround: false,
    wheelBrakes: false,
    catapultReady: false,
    catapultBoostTimer: 0,
    autoRetractPending: false,
    crashed: false,
    crashCause: '',
    landed: false,
    touchdownFpm: 0,
    touchdownOffsetM: 0,
    wireNumber: 0,
    touchdownAirfield: null,
    landingGrade: '',
    stoppedOnRunway: false,
    // Wingtip contrail ribbons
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
  // Keep every airframe's tires seated cleanly on CVN-09 deck when switching jets on the catapult!
  if (ac.onGround && ac.speedMps < 2) {
    ac.pos[1] = FRIENDLY_CARRIER.elevation + spec.gearHeight;
    ac.prevPos[1] = ac.pos[1];
    updateAvionicsTelemetry(ac);
  }
  return spec;
}

export function triggerCatapultLaunch(ac) {
  if (!ac.onGround || ac.crashed) return false;
  ac.catapultReady = false;
  ac.catapultBoostTimer = 2.45;
  ac.autoRetractPending = true;
  ac.throttle = Math.max(ac.throttle, 1.12);
  ac.flaps = 1;
  ac.airbrake = false;
  ac.wheelBrakes = false;
  ac.landed = false;
  ac.stoppedOnRunway = false;
  return true;
}

export function cycleAircraftType(ac) {
  const idx = AIRCRAFT_CATALOG.findIndex((a) => a.id === ac.aircraftId);
  const next = AIRCRAFT_CATALOG[(idx + 1) % AIRCRAFT_CATALOG.length];
  return setAircraftType(ac, next.id);
}

export function resetAircraftState(ac, spawn) {
  const spawnY = spawn.onGround ? FRIENDLY_CARRIER.elevation + ac.spec.gearHeight : spawn.pos[1];
  ac.pos = [spawn.pos[0], spawnY, spawn.pos[2]];
  ac.prevPos = [spawn.pos[0], spawnY, spawn.pos[2]];
  ac.quat = quatFromHeadingPitchRoll(spawn.headingDeg, spawn.pitchDeg ?? 0, spawn.rollDeg ?? 0);
  ac.prevQuat = [...ac.quat];
  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  const speed = spawn.speedMps ?? 110;
  ac.vel = v3Scale(fwd, speed);
  ac.angVel = [0, 0, 0];
  ac.throttle = spawn.throttle ?? 0.80;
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
  ac.longAccelG = 0;
  ac.vaporConeAlpha = spawn.vaporConeAlpha ?? 0;
  ac.speedStreakAlpha = 0;
  ac.cannonAmmo = WEAPONS.cannonAmmoMax;
  ac.missileAmmo = WEAPONS.missileAmmoMax;
  ac.onGround = Boolean(spawn.onGround);
  ac.wheelBrakes = false;
  ac.catapultReady = Boolean(spawn.catapult && spawn.onGround);
  ac.catapultBoostTimer = 0;
  ac.autoRetractPending = false;
  ac.crashed = false;
  ac.crashCause = '';
  ac.landed = false;
  ac.touchdownFpm = 0;
  ac.touchdownOffsetM = 0;
  ac.wireNumber = 0;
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

// War Thunder-style smooth PD "Flight Instructor" for Mouse-Aim
export function computeMouseAimControls(ac, camera, mouseX, mouseY) {
  if (ac.onGround || ac.crashed || !camera.invViewProj) {
    return { pitch: 0, roll: 0, yaw: 0 };
  }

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

  const aimPoint = v3Add(camera.pos, v3Scale(rayDir, 520));
  const desiredDirWorld = v3Norm(v3Sub(aimPoint, ac.pos));

  const qInv = quatConjugate(ac.quat);
  const localDir = quatRotateVec(qInv, desiredDirWorld);

  const { forward } = getAircraftBasis(ac);
  const desiredYaw = Math.atan2(desiredDirWorld[0], -desiredDirWorld[2]);
  const currentYaw = Math.atan2(forward[0], -forward[2]);
  let yawErr = desiredYaw - currentYaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  const desiredPitchRad = Math.asin(clamp(desiredDirWorld[1], -0.92, 0.92));
  const currentPitchRad = Math.asin(clamp(forward[1], -0.98, 0.98));
  const pitchErrWorld = desiredPitchRad - currentPitchRad;

  const desiredRollDeg = clamp(radToDeg(yawErr) * 2.15, -70, 70);
  const rollErrRad = degToRad(desiredRollDeg - ac.rollDeg);

  const bodyPitchErr = Math.atan2(localDir[1], Math.max(0.25, -localDir[2]));
  const bodyYawErr = Math.atan2(localDir[0], Math.max(0.25, -localDir[2]));

  const bankFactor = Math.cos(degToRad(clamp(ac.rollDeg, -70, 70)));
  const pitchBlend = lerp(bodyPitchErr, pitchErrWorld, clamp(bankFactor * 0.65, 0, 0.65));

  const pitchCmd = clamp(pitchBlend * 2.80 - ac.angVel[0] * 0.42, -1, 1);
  const rollCmd = clamp(rollErrRad * 2.10 + ac.angVel[2] * 0.34, -1, 1);
  const yawCmd = clamp(bodyYawErr * 1.15 + ac.angVel[1] * 0.25, -0.55, 0.55);

  return { pitch: pitchCmd, roll: rollCmd, yaw: yawCmd };
}

export function updateAvionicsTelemetry(ac) {
  const spec = ac.spec;
  const { right, up, forward } = getAircraftBasis(ac);
  const speed = v3Len(ac.vel);
  const altM = Math.max(0, ac.pos[1]);
  const deckHit = isOnCarrierDeck(ac.pos[0], ac.pos[2], 6);
  const groundH = deckHit ? FRIENDLY_CARRIER.elevation : WORLD.seaLevel;
  const aglM = Math.max(0, ac.pos[1] - groundH);

  const rhoRatio = Math.exp(-altM / 8500);
  ac.speedMps = speed;
  ac.iasKt = speed * Math.sqrt(rhoRatio) * MPS_TO_KNOTS;
  ac.mach = speed / 340;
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
  ac.stallWarning = !ac.onGround && (ac.alphaDeg > spec.stallAoADeg - 1.5 || ac.iasKt < 76);
  ac.lowFuelWarning = ac.fuel < 18;
  ac.pullUpWarning = !ac.onGround && !ac.gearDown && ac.aglFt < 185 && ac.vsiFpm < -850;
  ac.overGWarning = Math.abs(ac.gLoad) > spec.maxSafeG - 0.8;
}

export function stepAircraftPhysics(ac, controls, dt, windVec = [0, 0, 0], turbulence = 0) {
  ac.prevPos[0] = ac.pos[0];
  ac.prevPos[1] = ac.pos[1];
  ac.prevPos[2] = ac.pos[2];
  ac.prevQuat[0] = ac.quat[0];
  ac.prevQuat[1] = ac.quat[1];
  ac.prevQuat[2] = ac.quat[2];
  ac.prevQuat[3] = ac.quat[3];

  if (ac.crashed) {
    ac.vel = v3Scale(ac.vel, Math.max(0, 1 - 3.5 * dt));
    ac.vaporConeAlpha = lerp(ac.vaporConeAlpha, 0, dt * 6);
    updateAvionicsTelemetry(ac);
    return;
  }

  const spec = ac.spec;
  const prevSpeed = v3Len(ac.vel);

  // Smooth throttle & actuators
  ac.throttle = clamp(ac.throttle + controls.throttleDelta * dt + (controls.throttleStep ?? 0), 0, 1.2);
  ac.flapPos = lerp(ac.flapPos, ac.flaps * 0.5, clamp(dt * 4.5, 0, 1));
  ac.gearPos = lerp(ac.gearPos, ac.gearDown ? 1 : 0, clamp(dt * 2.8, 0, 1));
  // Speedbrake deploys smoothly when airbrake toggle is on OR actively decelerating hard with X/Z!
  const brakingActive = ac.airbrake || controls.throttleDelta < -0.25;
  ac.brakePos = lerp(ac.brakePos, brakingActive ? 1 : 0, clamp(dt * 6.8, 0, 1));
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

  // Lift polar with stall break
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

  // Drag polar (noticeable strong deceleration when dorsal speedbrake is deployed!)
  const cd0 =
    spec.baseDrag +
    ac.flapPos * spec.flapDragBonus +
    ac.gearPos * spec.gearDragBonus +
    ac.brakePos * spec.brakeDragBonus;
  const cd = cd0 + spec.inducedDragFactor * cl * cl + 0.32 * Math.sin(betaRad) * Math.sin(betaRad);

  // Thrust (+ optional carrier steam catapult impulse during launch!)
  const thrustMul =
    effectiveThrottle > 1.0
      ? 1.0 + (effectiveThrottle - 1.0) * 5.0 * (spec.afterburnerBoost - 1.0)
      : effectiveThrottle;
  let thrustMag = spec.maxDryThrust * thrustMul * (0.35 + 0.65 * (rho / spec.airDensity0));
  if (ac.catapultBoostTimer > 0) {
    ac.catapultBoostTimer = Math.max(0, ac.catapultBoostTimer - dt);
    // Smooth steam catapult shuttle acceleration down the ~143m bow track (~90 m/s / 175 KT at bow lip!)
    const shuttleAccel = ac.onGround ? 24.5 : 10.5;
    thrustMag += spec.mass * shuttleAccel;
  }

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
    totalForce[0] += Math.cos(tNow * 2.4 + ac.pos[2] * 0.01) * turbulence * 3200;
    totalForce[1] += Math.sin(tNow * 3.1 + ac.pos[0] * 0.01) * turbulence * 4600;
  }

  const accel = v3Scale(totalForce, 1 / spec.mass);
  const nonGravAccel = [accel[0], accel[1] + WORLD.gravity, accel[2]];
  const targetG = clamp(v3Dot(nonGravAccel, up) / WORLD.gravity, -3.5, 11.0);
  ac.gLoad = lerp(ac.gLoad, ac.onGround ? 1.0 : targetG, clamp(dt * 8, 0, 1));
  ac.maxGSeen = Math.max(ac.maxGSeen, ac.gLoad);

  if (Math.abs(ac.gLoad) > spec.maxSafeG) {
    const excessG = Math.abs(ac.gLoad) - spec.maxSafeG;
    ac.hull = Math.max(0, ac.hull - (excessG * 3.2 * dt) / spec.hullScale);
    if (ac.hull <= 0) {
      ac.crashed = true;
      ac.crashCause = 'AIRFRAME OVERSTRESS — EXCESSIVE G-LOAD';
      return;
    }
  }

  const authority = clamp(airspeed / 66, 0.20, 1.28);
  const stallLoss = alphaDeg > spec.stallAoADeg ? 0.42 : 1.0;

  const weathervanePitch = -alphaRad * 0.50 * authority;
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

  // Keep inside vast naval theater
  const bound = WORLD.halfSize - 400;
  ac.pos[0] = clamp(ac.pos[0], -bound, bound);
  ac.pos[2] = clamp(ac.pos[2], -bound, bound);

  // Longitudinal acceleration G & visceral Mach vapor cone / speed-rush effects!
  const newSpeed = v3Len(ac.vel);
  const instantLongG = clamp((newSpeed - prevSpeed) / (Math.max(dt, 0.001) * WORLD.gravity), -4.5, 4.5);
  ac.longAccelG = lerp(ac.longAccelG, instantLongG, clamp(dt * 6.5, 0, 1));

  const wantVapor =
    !ac.onGround &&
    ac.throttle > 1.02 &&
    ac.iasKt > 235
      ? clamp((ac.iasKt - 235) / 105, 0, 1) * clamp((ac.throttle - 1.0) * 5.2, 0.35, 1)
      : 0;
  ac.vaporConeAlpha = lerp(ac.vaporConeAlpha, wantVapor, clamp(dt * 5.0, 0, 1));

  const wantStreaks = !ac.onGround && (ac.afterburnerActive || ac.iasKt > 260)
    ? clamp((ac.iasKt - 220) / 140, 0, 1) * (ac.afterburnerActive ? 1.0 : 0.45)
    : 0;
  ac.speedStreakAlpha = lerp(ac.speedStreakAlpha, wantStreaks, clamp(dt * 4.5, 0, 1));

  // Carrier deck & open ocean collision / wire-trap landing handling
  const deckHit = isOnCarrierDeck(ac.pos[0], ac.pos[2], 7);
  const onCarrierDeck = Boolean(deckHit && ac.pos[1] >= FRIENDLY_CARRIER.elevation - 4.0);
  const surfaceH = onCarrierDeck ? FRIENDLY_CARRIER.elevation : WORLD.seaLevel;
  const clearance = ac.gearPos > 0.65 ? spec.gearHeight : 0.95;

  if (ac.pos[1] <= surfaceH + clearance) {
    const overWater = !onCarrierDeck;
    const sinkFpm = Math.max(0, -ac.vel[1] * MPS_TO_FPM);
    const bankAbs = Math.abs(ac.rollDeg);

    if (overWater) {
      ac.pos[1] = WORLD.seaLevel + 0.5;
      ac.hull = 0;
      ac.crashed = true;
      ac.crashCause = 'OCEAN IMPACT — AIRFRAME LOST AT SEA';
      ac.vel = [0, 0, 0];
    } else if (!ac.onGround) {
      const badGear = ac.gearPos < 0.70;
      const badBank = bankAbs > 22;
      const tooHard = sinkFpm > spec.maxTouchdownFpm;

      if (badGear) {
        ac.pos[1] = surfaceH + 0.9;
        ac.hull = 0;
        ac.crashed = true;
        ac.crashCause = 'DECK IMPACT — LANDING GEAR RETRACTED';
        ac.vel = [0, 0, 0];
      } else if (badBank || tooHard) {
        ac.pos[1] = surfaceH + clearance;
        ac.hull = 0;
        ac.crashed = true;
        ac.crashCause = badBank
          ? `DECK WINGTIP STRIKE (${Math.round(bankAbs)}° BANK)`
          : `HARD CARRIER IMPACT (-${Math.round(sinkFpm)} FPM)`;
        ac.vel = [0, 0, 0];
      } else {
        // Caught a carrier arresting wire!
        ac.onGround = true;
        ac.pos[1] = surfaceH + clearance;
        ac.vel[1] = 0;
        ac.landed = true;
        ac.touchdownFpm = Math.round(sinkFpm);
        ac.touchdownOffsetM = Math.abs(deckHit.across);
        ac.touchdownAirfield = FRIENDLY_CARRIER.name;
        // Wire 1..4 based on aft deck touchdown position
        const distFromStern = deckHit.along + FRIENDLY_CARRIER.length * 0.5;
        ac.wireNumber = clamp(Math.round((distFromStern - 35) / 22) + 1, 1, 4);
        ac.landingGrade =
          ac.wireNumber === 3 && sinkFpm <= spec.firmFpm
            ? 'CARRIER WIRE 3 TRAP'
            : `CARRIER WIRE ${ac.wireNumber} TRAP`;
      }
    } else {
      // Rolling on carrier flight deck
      ac.pos[1] = surfaceH + clearance;
      if (ac.vel[1] < 0) ac.vel[1] = 0;

      const curHdg = ac.catapultBoostTimer > 0 ? FRIENDLY_CARRIER.headingDeg : ac.hdgDeg;
      // Gentle automatic bow-lip rotation (+4.5 deg pitch assist as jet reaches x > 152) so catapult takeoff
      // climbs cleanly off the bow even completely hands-free!
      const nearBowEdge = ac.catapultBoostTimer > 0 && ac.pos[0] > 150;
      const minPitch = nearBowEdge ? 4.5 : -1.5;
      const targetPitch = clamp(Math.max(ac.pitchDeg, minPitch), -1.5, 11.0);
      const leveled = quatFromHeadingPitchRoll(curHdg, targetPitch, 0);
      ac.quat = quatNorm(lerpQuatFast(ac.quat, leveled, clamp(dt * (nearBowEdge ? 9.5 : 6.5), 0, 1)));

      // Strong arresting wire deceleration on landing, zero resistance during catapult launch!
      const wireDecel = ac.landed && ac.catapultBoostTimer <= 0 ? 28.0 : 0.25;
      const brakeDecel = ac.wheelBrakes ? 15.0 : 0;
      const horizSpeed = Math.hypot(ac.vel[0], ac.vel[2]);
      if (horizSpeed > 0.1 && ac.catapultBoostTimer <= 0) {
        const newH = Math.max(0, horizSpeed - (wireDecel + brakeDecel) * dt);
        const ratio = newH / horizSpeed;
        ac.vel[0] *= ratio;
        ac.vel[2] *= ratio;
      }

      const groundSpeed = Math.hypot(ac.vel[0], ac.vel[2]);
      if (groundSpeed > 0.4) {
        const noseH = [forward[0], 0, forward[2]];
        const nl = Math.hypot(noseH[0], noseH[2]) || 1;
        ac.vel[0] = lerp(ac.vel[0], (noseH[0] / nl) * groundSpeed, clamp(dt * 4.5, 0, 1));
        ac.vel[2] = lerp(ac.vel[2], (noseH[2] / nl) * groundSpeed, clamp(dt * 4.5, 0, 1));
      }

      if (groundSpeed < 3.5 && ac.landed) {
        ac.stoppedOnRunway = true;
      }

      if ((liftMag > spec.mass * WORLD.gravity * 1.02 && ac.pitchDeg > 1.8) || (nearBowEdge && ac.pos[0] > 165 && groundSpeed > 65)) {
        ac.onGround = false;
        ac.stoppedOnRunway = false;
        if (ac.vel[1] < 8.5 && ac.autoRetractPending) ac.vel[1] = 8.5;
      }
    }
  } else {
    ac.onGround = false;
    // Post-catapult climb safety assist until clear of bow wake, then auto-retract gear & flaps once above 42m ASL!
    if (ac.autoRetractPending) {
      if (ac.pos[1] < 42 && ac.vel[1] < 10.5 && controls.pitch >= -0.05) {
        ac.vel[1] = lerp(ac.vel[1], 12.0, clamp(dt * 6.0, 0, 1));
        if (ac.pitchDeg < 6.5) {
          const climbQ = quatFromHeadingPitchRoll(ac.hdgDeg, 6.8, ac.rollDeg * 0.4);
          ac.quat = quatNorm(lerpQuatFast(ac.quat, climbQ, clamp(dt * 5.5, 0, 1)));
        }
      }
      if (ac.pos[1] >= 42) {
        ac.gearDown = false;
        ac.flaps = 0;
        ac.autoRetractPending = false;
      }
    }
  }

  // Wingtip contrail ribbons (thicker under high-G turns, braking vortices, or afterburner!)
  ac.trailTimer += dt;
  const emitTrail = !ac.onGround && (airspeed > 68 || ac.gLoad > 1.7 || ac.afterburnerActive || ac.brakePos > 0.35);
  if (ac.trailTimer >= 0.028) {
    ac.trailTimer = 0;
    if (emitTrail) {
      const tipL = v3Add(ac.pos, quatRotateVec(ac.quat, spec.wingtipOffsetL));
      const tipR = v3Add(ac.pos, quatRotateVec(ac.quat, spec.wingtipOffsetR));
      ac.trailsL.push(tipL);
      ac.trailsR.push(tipR);
      if (ac.trailsL.length > 56) {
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
