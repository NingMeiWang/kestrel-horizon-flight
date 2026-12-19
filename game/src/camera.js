import { CAMERA_MODES as CM, WORLD } from './config.js';
import {
  clamp as cl, degToRad, lerp as lr, mat4LookAt, mat4Mul,
  mat4Perspective, quatRotateVec as qR, v3Add as vA, v3Lerp as vL, v3Norm as vN, v3Scale as vS,
} from './math3d.js';

const { sin, cos, exp } = Math, M = () => new Float32Array(16);

function invertViewProj(v, p, e, out) {
  const iv = new Float32Array([v[0], v[4], v[8], 0, v[1], v[5], v[9], 0, v[2], v[6], v[10], 0, ...e, 1]), ip = M();
  ip[0] = 1 / p[0]; ip[5] = 1 / p[5]; ip[11] = 1 / p[14]; ip[14] = -1; ip[15] = p[10] / p[14];
  return mat4Mul(iv, ip, out);
}

export function createCameraState() {
  return {
    mode: CM.CHASE, pos: [0, 160, 30], target: [100, 160, 0], up: [0, 1, 0], fovDeg: 58,
    orbitYaw: 2.38, orbitPitch: .16, view: M(), proj: M(), viewProj: M(), invViewProj: M(), initialized: false,
  };
}

export function snapCameraToAircraft(cam, ac) {
  cam.initialized = false;
  updateCamera(cam, ac, 1 / 60, 16 / 9, 0, ac.pos, ac.quat);
}

export function updateCamera(cam, ac, dt, asp, t = 0, rp = ac.pos, rq = ac.quat, cb = null) {
  const sDt = cl(dt, 1e-4, .08), f = qR(rq, [0, 0, -1]), u = qR(rq, [0, 1, 0]), rt = qR(rq, [1, 0, 0]);
  const ck = cam.mode === CM.COCKPIT, ob = cam.mode === CM.ORBIT;
  let dp, dtg, du, df;
  if (ck) {
    dp = vA(rp, qR(rq, [0, 1.07, -2.3])); dtg = vA(dp, vS(f, 140)); du = u; df = 62 + cl(ac.longAccelG * 1.4, -2.5, 4.5);
  } else if (ob) {
    const cP = cos(cam.orbitPitch) * 21.5, ox = sin(cam.orbitYaw) * cP, oz = cos(cam.orbitYaw) * cP, cr = vN([oz, 0, -ox]);
    dp = vA(rp, [ox, sin(cam.orbitPitch) * 21.5 + 2, oz]); dtg = vA(rp, [cr[0] * 5.8, .9, cr[2] * 5.8]); du = [0, 1, 0]; df = 50;
  } else {
    const sf = cl((ac.iasKt - 120) / 220, 0, 1), ab = +ac.afterburnerActive, wb = .56 * cl(u[1] * .5 + .5, 0, 1);
    const bk = 16.4 + sf * 2.5 + cl(ac.longAccelG * 1.15, -2.8, 2.8) - ac.brakePos * 2.1 + ab;
    du = vN([lr(u[0], 0, wb), lr(u[1], 1, wb), lr(u[2], 0, wb)]);
    dp = vA(rp, vA(vS(f, -bk), vA(vS(du, 4.65 + sf * .35), vS(rt, cl(ac.aileron * 1.15, -1.35, 1.35)))));
    dtg = vA(rp, vA(vS(f, 44), vS(du, .55))); df = 56 + sf * 8.5 + ab * 4.2 - ac.brakePos * 3.5;
  }
  const sh = (ac.stallWarning ? .14 : 0) + (ac.overGWarning ? .12 : 0) + (cb?.cameraKick || 0) * .42
    + (ac.afterburnerActive && !ck && !ob ? .048 : 0) + (ac.brakePos > .5 && ac.iasKt > 140 ? .036 : 0)
    + (ac.catapultBoostTimer > 0 && ac.onGround ? .11 : 0);
  if (sh > 0 && !ob) { dp[0] += sin(t * 53) * sh; dp[1] += cos(t * 67) * sh; }

  const k = (r) => 1 - exp(-r * sDt);
  if (!cam.initialized || ck) Object.assign(cam, { pos: [...dp], target: [...dtg], up: [...du], fovDeg: df, initialized: true });
  else {
    cam.pos = vL(cam.pos, dp, k(12.5)); cam.target = vL(cam.target, dtg, k(18));
    cam.up = vN(vL(cam.up, du, k(9.5))); cam.fovDeg = lr(cam.fovDeg, df, k(6.5));
  }
  if (!ck && cam.pos[1] < WORLD.seaLevel + 2.8) cam.pos[1] = WORLD.seaLevel + 2.8;
  mat4LookAt(cam.pos, cam.target, cam.up, cam.view);
  mat4Perspective(degToRad(cam.fovDeg), asp, ck ? .25 : .6, 22e3, cam.proj);
  mat4Mul(cam.proj, cam.view, cam.viewProj);
  invertViewProj(cam.view, cam.proj, cam.pos, cam.invViewProj);
}
