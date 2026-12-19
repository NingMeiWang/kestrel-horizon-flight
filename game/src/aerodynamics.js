// 6-DOF aircraft aerodynamics, stall modeling, landing gear physics, fuel & G-load stress.

import {
  AIRCRAFT_SPEC,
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
  v3Scale,
  v3Sub,
  wrapAngleDeg,
} from './math3d.js';
import { isOnRunway, sampleTerrainHeight } from './terrain.js';

export function createAircraftState() {
  return {
    pos: [0, 300, 0],
    vel: [95, 0, 0],
    quat: quatFromHeadingPitchRoll(90, 0, 0),
    angVel: [0, 0, 0], // Local body rates [pitch, yaw, roll] rad/s
    throttle: 0.78, // 0..1.2 (>1.0 = afterburner)
    flaps: 0, // 0, 1, 2
    flapPos: 0, // Smooth 0..1
    gearDown: false,
    gearPos: 0, // Smooth 0..1
    airbrake: false,
    brakePos: 0, // Smooth 0..1
    // Animated control surface deflections (-1..1)
    aileron: 0,
    elevator: 0,
    rudder: 0,
    // Resources & health
    fuel: 100, // %
    hull: 100, // %
    gLoad: 1.0,
    maxGSeen: 1.0,
    // Derived avionics telemetry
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
    // Ground / lifecycle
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
    // Contrail ribbon history (world points for left & right wingtips)
    trailsL: [],
    trailsR: [],
    trailTimer: 0,
  };
}

export function resetAircraftState(ac, spawn) {
  ac.pos = [...spawn.pos];
  ac.quat = quatFromHeadingPitchRoll(spawn.headingDeg, spawn.pitchDeg ?? 0, spawn.rollDeg ?? 0);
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

export function getAircraftBasis(ac) {
  return {
    right: quatRotateVec(ac.quat, [1, 0, 0]),
    up: quatRotateVec(ac.quat, [0, 1, 0]),
    forward: quatRotateVec(ac.quat, [0, 0, -1]),
  };
}

export function updateAvionicsTelemetry(ac) {
  const { right, up, forward } = getAircraftBasis(ac);
  const speed = v3Len(ac.vel);
  const altM = Math.max(0, ac.pos[1]);
  const groundH = Math.max(WORLD.seaLevel, sampleTerrainHeight(ac.pos[0], ac.pos[2]));
  const aglM = Math.max(0, ac.pos[1] - groundH);

  // Indicated airspeed slightly scales with air density ratio sqrt(rho/rho0)
  const rhoRatio = Math.exp(-altM / 8500);
  ac.speedMps = speed;
  ac.iasKt = speed * Math.sqrt(rhoRatio) * MPS_TO_KNOTS;
  ac.altFt = altM * METERS_TO_FEET;
  ac.aglFt = aglM * METERS_TO_FEET;
  ac.vsiFpm = ac.vel[1] * MPS_TO_FPM;

  // Heading: 0 = North (-Z), 90 = East (+X)
  ac.hdgDeg = wrapAngleDeg(radToDeg(Math.atan2(forward[0], -forward[2])));
  ac.pitchDeg = radToDeg(Math.asin(clamp(forward[1], -1, 1)));
  ac.rollDeg = radToDeg(Math.atan2(-right[1], up[1]));

  // Local velocity for angle of attack
  const qInv = quatConjugate(ac.quat);
  const localVel = quatRotateVec(qInv, ac.vel);
  const fwdSpeed = Math.max(1, -localVel[2]);
  ac.alphaDeg = clamp(radToDeg(Math.atan2(-localVel[1], fwdSpeed)), -35, 45);

  ac.afterburnerActive = ac.throttle > 1.01 && ac.fuel > 0.2;
  ac.stallWarning = !ac.onGround && (ac.alphaDeg > AIRCRAFT_SPEC.stallAoADeg - 1.5 || ac.iasKt < 78);
  ac.lowFuelWarning = ac.fuel < 18;
  ac.pullUpWarning = !ac.onGround && !ac.gearDown && ac.aglFt < 210 && ac.vsiFpm < -800;
  ac.overGWarning = Math.abs(ac.gLoad) > AIRCRAFT_SPEC.maxSafeG - 0.8;
}

export function stepAircraftPhysics(ac, controls, dt, windVec = [0, 0, 0], turbulence = 0) {
  if (ac.crashed) {
    ac.vel = v3Scale(ac.vel, Math.max(0, 1 - 3.5 * dt));
    updateAvionicsTelemetry(ac);
    return;
  }

  // Smooth actuators
  ac.throttle = clamp(ac.throttle + controls.throttleDelta * dt, 0, 1.2);
  ac.flapPos = lerp(ac.flapPos, ac.flaps * 0.5, clamp(dt * 4.5, 0, 1));
  ac.gearPos = lerp(ac.gearPos, ac.gearDown ? 1 : 0, clamp(dt * 2.8, 0, 1));
  ac.brakePos = lerp(ac.brakePos, ac.airbrake ? 1 : 0, clamp(dt * 6.0, 0, 1));
  ac.wheelBrakes = Boolean(controls.wheelBrakes || (ac.onGround && ac.throttle < 0.08));

  // Control surface smoothing
  ac.elevator = lerp(ac.elevator, clamp(controls.pitch, -1, 1), clamp(dt * 12, 0, 1));
  ac.aileron = lerp(ac.aileron, clamp(controls.roll, -1, 1), clamp(dt * 14, 0, 1));
  ac.rudder = lerp(ac.rudder, clamp(controls.yaw, -1, 1), clamp(dt * 10, 0, 1));

  // Fuel consumption
  const effectiveThrottle = ac.fuel > 0 ? ac.throttle : 0;
  if (effectiveThrottle > 0.01) {
    const abFactor = effectiveThrottle > 1.0 ? AIRCRAFT_SPEC.fuelBurnABMultiplier : 1.0;
    const burn = AIRCRAFT_SPEC.fuelBurnDryPerSec * Math.min(effectiveThrottle, 1.0) * abFactor * dt;
    ac.fuel = Math.max(0, ac.fuel - burn);
  }

  const { right, up, forward } = getAircraftBasis(ac);
  const altM = Math.max(0, ac.pos[1]);
  const rho = AIRCRAFT_SPEC.airDensity0 * Math.exp(-altM / 8500);

  // Relative airflow vector (velocity minus wind)
  const relAir = v3Sub(ac.vel, windVec);
  const qInv = quatConjugate(ac.quat);
  const localAir = quatRotateVec(qInv, relAir);
  const airspeed = v3Len(relAir);
  const qDyn = 0.5 * rho * airspeed * airspeed;

  // Angle of attack & sideslip
  const fwdAir = Math.max(2.0, -localAir[2]);
  const alphaRad = Math.atan2(-localAir[1], fwdAir);
  const alphaDeg = radToDeg(alphaRad);
  const betaRad = Math.atan2(localAir[0], fwdAir);

  // Lift coefficient curve with realistic stall break
  const zeroLiftAlpha = degToRad(2.2 + ac.flapPos * 3.8);
  const stallRad = degToRad(AIRCRAFT_SPEC.stallAoADeg + ac.flapPos * 2.5);
  let cl;
  if (Math.abs(alphaRad) <= stallRad) {
    cl = (alphaRad + zeroLiftAlpha) * 4.9 + ac.flapPos * AIRCRAFT_SPEC.flapLiftBonus;
  } else {
    const excess = Math.abs(alphaRad) - stallRad;
    const peak = (stallRad + zeroLiftAlpha) * 4.9 + ac.flapPos * AIRCRAFT_SPEC.flapLiftBonus;
    cl = Math.sign(alphaRad) * Math.max(0.28, peak * Math.exp(-excess * 3.2));
  }
  cl = clamp(cl, -1.1, AIRCRAFT_SPEC.maxLiftCoeff + ac.flapPos * AIRCRAFT_SPEC.flapLiftBonus);

  // Drag polar (parasitic + induced + high-lift / gear / brake)
  const cd0 =
    AIRCRAFT_SPEC.baseDrag +
    ac.flapPos * AIRCRAFT_SPEC.flapDragBonus +
    ac.gearPos * AIRCRAFT_SPEC.gearDragBonus +
    ac.brakePos * AIRCRAFT_SPEC.brakeDragBonus;
  const cd = cd0 + AIRCRAFT_SPEC.inducedDragFactor * cl * cl + 0.32 * Math.sin(betaRad) * Math.sin(betaRad);

  // Thrust
  const thrustMul =
    effectiveThrottle > 1.0
      ? 1.0 + (effectiveThrottle - 1.0) * 5.0 * (AIRCRAFT_SPEC.afterburnerBoost - 1.0)
      : effectiveThrottle;
  const thrustMag = AIRCRAFT_SPEC.maxDryThrust * thrustMul * (0.35 + 0.65 * (rho / AIRCRAFT_SPEC.airDensity0));

  // Aerodynamic forces in local frame
  const liftMag = qDyn * AIRCRAFT_SPEC.wingArea * cl;
  const dragMag = qDyn * AIRCRAFT_SPEC.wingArea * cd;
  const sideMag = -qDyn * AIRCRAFT_SPEC.wingArea * 1.15 * Math.sin(betaRad);

  // Convert forces to world frame
  const airDir = airspeed > 0.5 ? v3Scale(relAir, 1 / airspeed) : forward;
  const liftVec = v3Scale(up, liftMag);
  const dragVec = v3Scale(airDir, -dragMag);
  const sideVec = v3Scale(right, sideMag);
  const thrustVec = v3Scale(forward, thrustMag);
  const gravityVec = [0, -AIRCRAFT_SPEC.mass * WORLD.gravity, 0];

  const totalForce = [
    liftVec[0] + dragVec[0] + sideVec[0] + thrustVec[0] + gravityVec[0],
    liftVec[1] + dragVec[1] + sideVec[1] + thrustVec[1] + gravityVec[1],
    liftVec[2] + dragVec[2] + sideVec[2] + thrustVec[2] + gravityVec[2],
  ];

  // Subtle turbulence gusting in Storm Recon
  if (turbulence > 0 && !ac.onGround) {
    const tNow = performance.now ? performance.now() * 0.001 : 0;
    const gustY = Math.sin(tNow * 3.1 + ac.pos[0] * 0.01) * turbulence * 6200;
    const gustX = Math.cos(tNow * 2.4 + ac.pos[2] * 0.01) * turbulence * 4200;
    totalForce[0] += gustX;
    totalForce[1] += gustY;
  }

  // Linear acceleration & G-load calculation (felt acceleration along body up)
  const accel = v3Scale(totalForce, 1 / AIRCRAFT_SPEC.mass);
  const nonGravAccel = [accel[0], accel[1] + WORLD.gravity, accel[2]];
  const targetG = clamp(v3Dot(nonGravAccel, up) / WORLD.gravity, -3.5, 11.0);
  ac.gLoad = lerp(ac.gLoad, ac.onGround ? 1.0 : targetG, clamp(dt * 8, 0, 1));
  ac.maxGSeen = Math.max(ac.maxGSeen, ac.gLoad);

  // Sustained over-G causes subtle structural fatigue
  if (Math.abs(ac.gLoad) > AIRCRAFT_SPEC.maxSafeG) {
    const excessG = Math.abs(ac.gLoad) - AIRCRAFT_SPEC.maxSafeG;
    ac.hull = Math.max(0, ac.hull - excessG * 3.8 * dt);
    if (ac.hull <= 0) {
      ac.crashed = true;
      ac.crashCause = 'AIRFRAME OVERSTRESS — EXCESSIVE G-LOAD';
      return;
    }
  }

  // Control authority scales smoothly with dynamic pressure
  const authority = clamp(airspeed / 68, 0.16, 1.25);
  const stallLoss = alphaDeg > AIRCRAFT_SPEC.stallAoADeg ? 0.42 : 1.0;

  // Natural weathervane stability + bank-to-turn yaw coordination
  const weathervanePitch = -alphaRad * 0.55 * authority;
  const stallNoseDrop = alphaDeg > AIRCRAFT_SPEC.stallAoADeg ? -0.58 * clamp((alphaDeg - AIRCRAFT_SPEC.stallAoADeg) / 10, 0, 1) : 0;
  const bankTurnYaw = !ac.onGround ? -Math.sin(degToRad(ac.rollDeg)) * 0.34 * clamp(airspeed / 85, 0.2, 1.0) : 0;

  const targetPitchRate = ac.elevator * AIRCRAFT_SPEC.pitchAuthority * authority * stallLoss + weathervanePitch + stallNoseDrop;
  const targetRollRate = -ac.aileron * AIRCRAFT_SPEC.rollAuthority * authority * stallLoss;
  const targetYawRate = -ac.rudder * AIRCRAFT_SPEC.yawAuthority * (ac.onGround ? 0.9 : authority) + bankTurnYaw - betaRad * 0.85 * authority;

  ac.angVel[0] = lerp(ac.angVel[0], targetPitchRate, clamp(dt * AIRCRAFT_SPEC.dampingPitch, 0, 1));
  ac.angVel[1] = lerp(ac.angVel[1], targetYawRate, clamp(dt * AIRCRAFT_SPEC.dampingYaw, 0, 1));
  ac.angVel[2] = lerp(ac.angVel[2], targetRollRate, clamp(dt * AIRCRAFT_SPEC.dampingRoll, 0, 1));

  // Integrate orientation quaternion in body frame
  const dqPitch = quatFromAxisAngle([1, 0, 0], ac.angVel[0] * dt);
  const dqYaw = quatFromAxisAngle([0, 1, 0], ac.angVel[1] * dt);
  const dqRoll = quatFromAxisAngle([0, 0, 1], ac.angVel[2] * dt);
  ac.quat = quatNorm(quatMul(ac.quat, quatMul(dqYaw, quatMul(dqPitch, dqRoll))));

  // Integrate velocity & position
  ac.vel = v3Add(ac.vel, v3Scale(accel, dt));
  // Soft altitude ceiling
  if (ac.pos[1] > WORLD.maxAltitude && ac.vel[1] > 0) {
    ac.vel[1] *= 0.9;
  }
  ac.pos = v3Add(ac.pos, v3Scale(ac.vel, dt));

  // Keep inside world perimeter gently
  const bound = WORLD.halfSize - 350;
  ac.pos[0] = clamp(ac.pos[0], -bound, bound);
  ac.pos[2] = clamp(ac.pos[2], -bound, bound);

  // Ground, runway, and ocean collision / touchdown handling
  const terrainH = sampleTerrainHeight(ac.pos[0], ac.pos[2]);
  const surfaceH = Math.max(WORLD.seaLevel, terrainH);
  const clearance = ac.gearPos > 0.65 ? AIRCRAFT_SPEC.gearHeight : 0.95;

  if (ac.pos[1] <= surfaceH + clearance) {
    const overWater = terrainH < WORLD.seaLevel + 0.2;
    const runwayHit = isOnRunway(ac.pos[0], ac.pos[2], 8);
    const sinkFpm = Math.max(0, -ac.vel[1] * MPS_TO_FPM);
    const bankAbs = Math.abs(ac.rollDeg);

    if (overWater) {
      ac.pos[1] = WORLD.seaLevel + 0.5;
      ac.hull = 0;
      ac.crashed = true;
      ac.crashCause = 'WATER IMPACT IN FJORD CHANNEL';
      ac.vel = [0, 0, 0];
    } else if (!ac.onGround) {
      // Fresh touchdown event!
      const badGear = ac.gearPos < 0.72;
      const badBank = bankAbs > 22;
      const tooHard = sinkFpm > AIRCRAFT_SPEC.maxTouchdownFpm;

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
        // Successful landing touchdown!
        ac.onGround = true;
        ac.pos[1] = surfaceH + clearance;
        ac.vel[1] = 0;
        if (runwayHit) {
          ac.landed = true;
          ac.touchdownFpm = Math.round(sinkFpm);
          ac.touchdownOffsetM = Math.abs(runwayHit.across);
          ac.touchdownAirfield = runwayHit.airfield.name;
          if (sinkFpm <= AIRCRAFT_SPEC.greaserFpm) {
            ac.landingGrade = 'GREASER LANDING';
          } else if (sinkFpm <= AIRCRAFT_SPEC.firmFpm) {
            ac.landingGrade = 'FIRM LANDING';
          } else {
            ac.landingGrade = 'HARD LANDING';
            ac.hull = Math.max(25, ac.hull - Math.round((sinkFpm - 320) * 0.14));
          }
        }
      }
    } else {
      // Rolling along ground/runway
      ac.pos[1] = surfaceH + clearance;
      if (ac.vel[1] < 0) ac.vel[1] = 0;

      // Level out wings & damp pitch on wheels
      const curHdg = ac.hdgDeg;
      const targetPitch = clamp(ac.pitchDeg, -1.5, 11.5);
      const leveled = quatFromHeadingPitchRoll(curHdg, targetPitch, 0);
      ac.quat = quatNorm(lerpQuatFast(ac.quat, leveled, clamp(dt * 6.5, 0, 1)));

      // Rolling friction + wheel brakes
      const surfaceDrag = runwayHit ? 0.18 : 0.72;
      const brakeDecel = ac.wheelBrakes ? 14.5 : 0;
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

      // Align ground velocity with nose heading for nosewheel steering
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

      // Liftoff when upward lift exceeds weight
      if (liftMag > AIRCRAFT_SPEC.mass * WORLD.gravity * 1.03 && ac.pitchDeg > 2.2) {
        ac.onGround = false;
        ac.stoppedOnRunway = false;
      }
    }
  } else {
    ac.onGround = false;
  }

  // Record wingtip contrail ribbon points when flying fast or pulling G
  ac.trailTimer += dt;
  const emitTrail = !ac.onGround && (airspeed > 68 || ac.gLoad > 1.8 || ac.afterburnerActive);
  if (ac.trailTimer >= 0.032) {
    ac.trailTimer = 0;
    if (emitTrail) {
      const tipL = v3Add(ac.pos, quatRotateVec(ac.quat, [-6.6, -0.05, 1.55]));
      const tipR = v3Add(ac.pos, quatRotateVec(ac.quat, [6.6, -0.05, 1.55]));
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
