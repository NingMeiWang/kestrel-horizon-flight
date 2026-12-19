// Framerate-independent exponential Chase Camera with Mach FOV expansion & braking inertia shift,
// 3D Fighter Cockpit Camera, and 3/4 Carrier Deck Orbit Camera.

import { CAMERA_MODES, WORLD } from './config.js';
import {
  clamp,
  degToRad,
  lerp,
  mat4Identity,
  mat4LookAt,
  mat4Mul,
  mat4Perspective,
  quatRotateVec,
  v3Add,
  v3Lerp,
  v3Norm,
  v3Scale,
} from './math3d.js';

function invertMat4(m, out = new Float32Array(16)) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-8) return mat4Identity(out);
  det = 1 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

export function createCameraState() {
  return {
    mode: CAMERA_MODES.CHASE,
    pos: [0, 160, 30],
    target: [100, 160, 0],
    up: [0, 1, 0],
    fovDeg: 58,
    orbitYaw: 2.38,
    orbitPitch: 0.16,
    view: new Float32Array(16),
    proj: new Float32Array(16),
    viewProj: new Float32Array(16),
    invViewProj: new Float32Array(16),
    initialized: false,
  };
}

export function snapCameraToAircraft(cam, ac) {
  cam.initialized = false;
  updateCamera(cam, ac, 1 / 60, 16 / 9, 0, ac.pos, ac.quat);
}

export function updateCamera(cam, ac, dt, aspect, timeSec = 0, renderPos = ac.pos, renderQuat = ac.quat, combat = null) {
  const safeDt = clamp(dt, 0.0001, 0.08);
  const fwd = quatRotateVec(renderQuat, [0, 0, -1]);
  const up = quatRotateVec(renderQuat, [0, 1, 0]);
  const right = quatRotateVec(renderQuat, [1, 0, 0]);

  let desiredPos;
  let desiredTarget;
  let desiredUp;
  let desiredFov = 58;

  if (cam.mode === CAMERA_MODES.COCKPIT) {
    const eyeOffset = quatRotateVec(renderQuat, [0, 1.07, -2.30]);
    desiredPos = v3Add(renderPos, eyeOffset);
    desiredTarget = v3Add(desiredPos, v3Scale(fwd, 140));
    desiredUp = up;
    desiredFov = 62 + clamp(ac.longAccelG * 1.4, -2.5, 4.5);
  } else if (cam.mode === CAMERA_MODES.ORBIT) {
    const dist = 21.5;
    const ox = Math.sin(cam.orbitYaw) * Math.cos(cam.orbitPitch) * dist;
    const oy = Math.sin(cam.orbitPitch) * dist + 2.0;
    const oz = Math.cos(cam.orbitYaw) * Math.cos(cam.orbitPitch) * dist;
    desiredPos = v3Add(renderPos, [ox, oy, oz]);
    const toAc = v3Norm([-ox, -oy + 0.6, -oz]);
    const camRight = v3Norm([-toAc[2], 0, toAc[0]]);
    desiredTarget = v3Add(renderPos, [camRight[0] * 5.8, 0.9, camRight[2] * 5.8]);
    desiredUp = [0, 1, 0];
    desiredFov = 50;
  } else {
    // Cinematic Chase Camera:
    // - Pulls slightly back + widens FOV under afterburner Mach boost!
    // - Shifts noticeably CLOSER (forward inertia!) when dorsal airbrake / deceleration engages!
    const speedFactor = clamp((ac.iasKt - 120) / 220, 0, 1);
    const accelPull = clamp(ac.longAccelG * 1.15, -2.8, 2.8);
    const brakeDrift = -ac.brakePos * 2.1;
    const backDist = 16.4 + speedFactor * 2.5 + accelPull + brakeDrift + (ac.afterburnerActive ? 1.0 : 0);
    const heightOff = 4.65 + speedFactor * 0.35;
    const lateralLag = clamp(ac.aileron * 1.15, -1.35, 1.35);

    const uprightWeight = clamp(up[1] * 0.5 + 0.5, 0, 1);
    const worldBlend = 0.56 * uprightWeight;
    const blendedUp = v3Norm([
      lerp(up[0], 0, worldBlend),
      lerp(up[1], 1, worldBlend),
      lerp(up[2], 0, worldBlend),
    ]);

    desiredPos = v3Add(
      renderPos,
      v3Add(
        v3Scale(fwd, -backDist),
        v3Add(v3Scale(blendedUp, heightOff), v3Scale(right, lateralLag)),
      ),
    );
    desiredTarget = v3Add(renderPos, v3Add(v3Scale(fwd, 44), v3Scale(blendedUp, 0.55)));
    desiredUp = blendedUp;
    desiredFov = 56 + speedFactor * 8.5 + (ac.afterburnerActive ? 4.2 : 0) - ac.brakePos * 3.5;
  }

  // Tactile airframe vibration under afterburner, high-G, stall, speedbrake buffet, catapult surge & nearby explosions!
  const kickShake = combat?.cameraKick ? combat.cameraKick * 0.42 : 0;
  const catShake = ac.catapultBoostTimer > 0 && ac.onGround ? 0.11 : 0;
  const shakeMag =
    (ac.stallWarning ? 0.14 : 0) +
    (ac.afterburnerActive && cam.mode === CAMERA_MODES.CHASE ? 0.048 : 0) +
    (ac.brakePos > 0.5 && ac.iasKt > 140 ? 0.036 : 0) +
    (ac.overGWarning ? 0.12 : 0) +
    catShake +
    kickShake;
  if (shakeMag > 0 && cam.mode !== CAMERA_MODES.ORBIT) {
    desiredPos[0] += Math.sin(timeSec * 53) * shakeMag;
    desiredPos[1] += Math.cos(timeSec * 67) * shakeMag;
  }

  if (!cam.initialized || cam.mode === CAMERA_MODES.COCKPIT) {
    cam.pos = [...desiredPos];
    cam.target = [...desiredTarget];
    cam.up = [...desiredUp];
    cam.fovDeg = desiredFov;
    cam.initialized = true;
  } else {
    const posAlpha = 1 - Math.exp(-12.5 * safeDt);
    const tgtAlpha = 1 - Math.exp(-18.0 * safeDt);
    const upAlpha = 1 - Math.exp(-9.5 * safeDt);
    const fovAlpha = 1 - Math.exp(-6.5 * safeDt);

    cam.pos = v3Lerp(cam.pos, desiredPos, posAlpha);
    cam.target = v3Lerp(cam.target, desiredTarget, tgtAlpha);
    cam.up = v3Norm(v3Lerp(cam.up, desiredUp, upAlpha));
    cam.fovDeg = lerp(cam.fovDeg, desiredFov, fovAlpha);
  }

  // Guard camera cleanly above ocean waves
  if (cam.mode !== CAMERA_MODES.COCKPIT && cam.pos[1] < WORLD.seaLevel + 2.8) {
    cam.pos[1] = WORLD.seaLevel + 2.8;
  }

  const nearPlane = cam.mode === CAMERA_MODES.COCKPIT ? 0.25 : 0.6;
  mat4LookAt(cam.pos, cam.target, cam.up, cam.view);
  mat4Perspective(degToRad(cam.fovDeg), aspect, nearPlane, 22000, cam.proj);
  mat4Mul(cam.proj, cam.view, cam.viewProj);
  invertMat4(cam.viewProj, cam.invViewProj);
}
