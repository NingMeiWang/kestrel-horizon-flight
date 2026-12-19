// Smooth spring-damped Chase Camera, 3D Cockpit Camera, and Orbit Inspect Camera.

import { CAMERA_MODES } from './config.js';
import {
  clamp,
  degToRad,
  lerp,
  mat4LookAt,
  mat4Mul,
  mat4Perspective,
  quatRotateVec,
  v3Add,
  v3Lerp,
  v3Norm,
  v3Scale,
} from './math3d.js';

export function createCameraState() {
  return {
    mode: CAMERA_MODES.CHASE,
    pos: [0, 200, 30],
    target: [0, 200, 0],
    up: [0, 1, 0],
    fovDeg: 60,
    orbitYaw: 0.62,
    orbitPitch: 0.22,
    view: new Float32Array(16),
    proj: new Float32Array(16),
    viewProj: new Float32Array(16),
    initialized: false,
  };
}

export function snapCameraToAircraft(cam, ac) {
  cam.initialized = false;
  updateCamera(cam, ac, 1, 16 / 9, 0);
}

export function updateCamera(cam, ac, dt, aspect, timeSec = 0) {
  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  const up = quatRotateVec(ac.quat, [0, 1, 0]);
  const right = quatRotateVec(ac.quat, [1, 0, 0]);

  let desiredPos;
  let desiredTarget;
  let desiredUp;
  let desiredFov = 58;

  if (cam.mode === CAMERA_MODES.COCKPIT) {
    // Seated inside the 3D fighter cockpit with panoramic view over the sloped nose cowling
    const eyeOffset = quatRotateVec(ac.quat, [0, 1.08, -2.30]);
    desiredPos = v3Add(ac.pos, eyeOffset);
    desiredTarget = v3Add(desiredPos, v3Scale(fwd, 120));
    desiredUp = up;
    desiredFov = 62;
  } else if (cam.mode === CAMERA_MODES.ORBIT) {
    const dist = 21.0;
    const ox = Math.sin(cam.orbitYaw) * Math.cos(cam.orbitPitch) * dist;
    const oy = Math.sin(cam.orbitPitch) * dist + 2.0;
    const oz = Math.cos(cam.orbitYaw) * Math.cos(cam.orbitPitch) * dist;
    desiredPos = v3Add(ac.pos, [ox, oy, oz]);
    // Right-handed camRight = normalize(cross(toAc, [0,1,0])) = [-toAc.z, 0, toAc.x]
    // Aiming right of the aircraft places the entire Kestrel-7X cleanly on the left half beside the debrief card!
    const toAc = v3Norm([-ox, -oy + 0.6, -oz]);
    const camRight = v3Norm([-toAc[2], 0, toAc[0]]);
    desiredTarget = v3Add(ac.pos, [camRight[0] * 5.8, 0.9, camRight[2] * 5.8]);
    desiredUp = [0, 1, 0];
    desiredFov = 50;
  } else {
    // Heroic Golden-Hour Chase Camera: keeps Kestrel-7X framed cleanly above bottom MFD
    // while giving an expansive unobstructed view of rings, runway, and fjord mountains ahead!
    const speedFactor = clamp((ac.iasKt - 120) / 220, 0, 1);
    const backDist = 17.6 + speedFactor * 3.4 + (ac.afterburnerActive ? 1.0 : 0);
    const heightOff = 3.85 + speedFactor * 0.35;
    const lateralLag = clamp(ac.aileron * 1.2, -1.4, 1.4);

    const blendedUp = v3Norm([
      lerp(0, up[0], 0.44),
      lerp(1, Math.max(0.25, up[1]), 0.44),
      lerp(0, up[2], 0.44),
    ]);

    desiredPos = v3Add(
      ac.pos,
      v3Add(
        v3Scale(fwd, -backDist),
        v3Add(v3Scale(blendedUp, heightOff), v3Scale(right, lateralLag)),
      ),
    );
    desiredTarget = v3Add(ac.pos, v3Add(v3Scale(fwd, 38), v3Scale(blendedUp, 0.55)));
    desiredUp = blendedUp;
    desiredFov = 56 + speedFactor * 7 + (ac.afterburnerActive ? 2.5 : 0);
  }

  // Subtle stall buffet / high-G airframe vibration
  const shakeMag =
    (ac.stallWarning ? 0.14 : 0) +
    (ac.afterburnerActive && cam.mode === CAMERA_MODES.CHASE ? 0.045 : 0) +
    (ac.overGWarning ? 0.12 : 0);
  if (shakeMag > 0 && cam.mode !== CAMERA_MODES.ORBIT) {
    desiredPos[0] += Math.sin(timeSec * 51) * shakeMag;
    desiredPos[1] += Math.cos(timeSec * 63) * shakeMag;
  }

  if (!cam.initialized || cam.mode === CAMERA_MODES.COCKPIT) {
    cam.pos = [...desiredPos];
    cam.target = [...desiredTarget];
    cam.up = [...desiredUp];
    cam.fovDeg = desiredFov;
    cam.initialized = true;
  } else {
    const posT = clamp(dt * 9.5, 0, 1);
    const tgtT = clamp(dt * 14.0, 0, 1);
    cam.pos = v3Lerp(cam.pos, desiredPos, posT);
    cam.target = v3Lerp(cam.target, desiredTarget, tgtT);
    cam.up = v3Norm(v3Lerp(cam.up, desiredUp, clamp(dt * 7.5, 0, 1)));
    cam.fovDeg = lerp(cam.fovDeg, desiredFov, clamp(dt * 5.0, 0, 1));
  }

  // Prevent chase camera from clipping below terrain or ocean
  const nearPlane = cam.mode === CAMERA_MODES.COCKPIT ? 0.25 : 0.6;
  mat4LookAt(cam.pos, cam.target, cam.up, cam.view);
  mat4Perspective(degToRad(cam.fovDeg), aspect, nearPlane, 19000, cam.proj);
  mat4Mul(cam.proj, cam.view, cam.viewProj);
}
