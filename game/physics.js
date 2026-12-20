import {
  CAMERA_MODES as CM, FRIENDLY_CARRIER as FC, WORLD, getAircraftSpec as gS,
  clamp as cl, degToRad, lerp as lr, mat4LookAt, mat4Mul, mat4Perspective,
  quatFromHeadingPitchRoll as qH, quatMul as qM, quatNorm as qN, quatRotateVec as qR,
  quatSlerp as qS, v3Add as vA, v3Lerp as vL, v3Norm as vN, v3Scale as vS,
} from './config.js';
import { sampleArchipelagoHeight as sH } from './world.js';

export function stepAircraftPhysics(a, ct, dt, wind = [0, 0, 0], turb = 0) {
  const { abs, max, sin, exp, hypot, atan2: a2, round } = Math;
  const { spec: s, pos: p, vel: v, angVel: av, onGround: og, pitchDeg: pt, hdgDeg: hd, autoRetractPending: ar } = a;
  const ap = (x, t, r) => x + (t - x) * c01(dt * r), sl = (k, t, r) => (a[k] = ap(a[k], t, r));
  let q = a.quat; a.prevPos = [...p]; a.prevQuat = [...q];
  if (a.crashed) return a.vaporConeAlpha = 0, sl('egtC', 420, 1.5), updateAvionicsTelemetry(a);
  const t = (a.throttle = cl(a.throttle + ct.throttleDelta * dt + (ct.throttleStep || 0), 0, 1.2)) * (a.fuel > 0), ab = t > 1;
  const fp = sl('flapPos', a.flaps * .5, 4.5), gp = sl('gearPos', +a.gearDown, 2.8), bp = sl('brakePos', +(a.airbrake || ct.throttleDelta < -.25), 6.8), ai = sl('aileron', ct.roll, 16);
  const [rt, up, fw] = bs(q), dR = exp(-p[1] / 8500), rel = v.map((x, i) => x - wind[i]), la = loc(q, rel), as = hypot(...rel) || .5;
  const qm = .6125 * dR * as * as * s.wingArea / s.mass, aR = a2(-la[1], max(2, -la[2])), sb = c1(la[0] / as);
  const stR = (s.stallAoADeg + fp * 2.5) * D, fB = fp * (s.flapLiftBonus + .32);
  const cL = cl((cl(aR, -stR, stR) + .04) * 4.9 * exp(-max(0, abs(aR) - stR) * 3) + fB, -1.1, s.maxLiftCoeff + fB);
  const cD = s.baseDrag + fp * .034 + gp * .028 + bp * .12 + .044 * cL * cL + .32 * sb * sb, cb = a.catapultBoostTimer, cat = cb > 0;
  const tA = s.maxDryThrust / s.mass * (ab ? s.afterburnerBoost : t) * a.thrustScale * (.35 + .65 * dR) + cat * (og ? 24.5 : 10.5);
  const lA = qm * cL, dA = qm * cD / as, gl = sl('gLoad', og ? 1 : cl(lA / 9.81, -3.5, 11), 8), ogE = abs(gl) - s.maxSafeG;
  a.catapultBoostTimer = max(0, cb - dt); a.fuel = max(0, a.fuel - s.fuelBurnDryPerSec * (ab ? s.fuelBurnABMultiplier : t) * dt); sl('egtC', 420 + t * 400 + (1 - a.thrustScale) * 160, 3.5);
  if (ogE > 0 && (a.hull = max(0, a.hull - ogE * 3.2 * dt / s.hullScale)) <= 0) return die(a, p[1], 'OVERSTRESS');
  const au = cl(as / 66, .2, 1.28) * a.controlScale, st = aR / D - s.stallAoADeg, af = au * (st > 0 ? .42 : 1), k = dt / D;
  av[0] = ap(av[0], ct.pitch * s.pitchAuthority * af - aR * .5 * au - .58 * c01(st / 10), 4.4);
  av[1] = ap(av[1], -ct.yaw * s.yawAuthority * (og ? .9 : au) - sb * .85 * au + !og * (a.asymYaw + rt[1] * .32 * au), 3.4);
  av[2] = ap(av[2], -ai * s.rollAuthority * af, 4.8); q = qN(qM(q, qH(-av[1] * k, av[0] * k, -av[2] * k)));
  v[1] -= (9.81 - !og * turb * sin(p[0] * .02) * .4) * dt;
  for (let i = 3; i--; ) v[i] += (up[i] * lA - rel[i] * dA - rt[i] * qm * 1.15 * sb + fw[i] * tA) * dt, p[i] = cl(p[i] + v[i] * dt, i - 1 ? -9100 : -9, i - 1 ? 9100 : 3600);
  sl('longAccelG', (tA - qm * cD) / 9.81 - fw[1], 6.5); sl('vaporConeAlpha', !og * ab * c01((a.iasKt - 235) / 105), 5); sl('speedStreakAlpha', !og * c01((a.iasKt - 220) / 140) * (.4 + .6 * ab), 4.5);
  const dk = isOnCarrierDeck(p[0], p[2]), ty = sH(p[0], p[2]), y = p[1], ld = a.landed, onDk = dk && y >= 17, clr = gp > .65 ? s.gearHeight : .95, dy = 21 + clr;
  if (!dk && ty > .5 && y <= ty + 2) die(a, ty + 1.5, 'VOLCANIC CLIFF IMPACT');
  else if (!onDk && y <= clr) die(a, .5, 'OCEAN IMPACT');
  else if (onDk && y <= dy + (og && ld)) {
    const sk = round(max(0, -v[1] * 197)); p[1] = dy; v[1] = ld ? 0 : max(0, v[1]);
    if (!og) {
      const w = cl(round(dk.along / 22 + 7.1), 1, 4), bad = gp < .7 ? 'GEAR UP' : abs(a.rollDeg) > 22 ? 'WINGTIP' : sk > s.maxTouchdownFpm && 'HARD';
      bad ? die(a, dy, bad) : oa(a, { onGround: true, landed: true, touchdownFpm: sk, touchdownOffsetM: abs(dk.across), touchdownAirfield: FC.name, wireNumber: w, landingGrade: `CARRIER WIRE ${w} TRAP` });
    } else {
      const bow = cat && p[0] > 150, hs = hypot(v[0], v[2]), gs = cat ? hs : max(0, hs - ((ld ? 28 : .25) + (ct.wheelBrakes || t < .08) * 15) * dt);
      q = qS(q, qH(cat ? 90 : hd, cl(pt, bow ? 4.5 : -1.5, 11), 0), dt * 8); v[0] = fw[0] * gs; v[2] = fw[2] * gs;
      a.stoppedOnRunway ||= gs < 3.5 && ld;
      (!ld && lA > 10 && pt > 1.8 || bow && p[0] > 165 && gs > 65) && (a.onGround = false, ar && (v[1] = max(v[1], 8.5)));
    }
  } else if (a.onGround = false, ar)
    y >= 38 ? (a.gearDown = a.autoRetractPending = false, a.flaps = 0) : v[1] < 10.5 && ct.pitch >= -.05 && (v[1] = ap(v[1], 12, 6), q = qS(q, qH(hd, max(pt, 6.8), 0), dt * 5.5));
  if ((a._t += dt) >= .028) for (const k of (a._t = 0, 'LR')) { const tr = a['trails' + k]; !a.onGround && (as > 68 || gl > 1.7 || ab || bp > .35) ? (tr.push(qR(q, s['wingtipOffset' + k]).map((x, i) => x + p[i])), tr.length > 56 && tr.shift()) : tr.shift(); }
  a.quat = q; updateAvionicsTelemetry(a);
}

export function triggerCatapultLaunch(a) {
  return !a.onGround || a.crashed ? false : (a.catapultReady = a.airbrake = a.landed = a.stoppedOnRunway = false, a.catapultBoostTimer = 2.45, a.autoRetractPending = true, a.throttle = 1.15, a.flaps = 1, true);
}

export function computeMouseAimControls(a, cam, mx, my) {
  const p = cam.proj, v = cam.view, av = a.angVel;
  if (a.onGround || a.crashed || !p[0]) return { pitch: 0, roll: 0, yaw: 0 };
  const cx = mx * .92 / p[0], cy = -my * .92 / p[5], r = [0, 4, 8].map((j) => v[j] * cx + v[j + 1] * cy - v[j + 2]), ld = loc(a.quat, r), f = Math.max(.25, -ld[2]);
  return { pitch: c1(Math.atan2(ld[1], f) * 2.6 - av[0] * .42), roll: c1(Math.sin(Math.atan2(r[0], -r[2]) - a.hdgDeg * D) * 2.56 - a.rollDeg * .0366 + av[2] * .34), yaw: cl(Math.atan2(ld[0], f) * 1.15 + av[1] * .25, -.55, .55) };
}

export function updateCamera(cam, ac, dt, asp, t = 0, rp = ac.pos, rq = ac.quat, cb = null) {
  const { sin, cos, exp } = Math, sDt = cl(dt, 1e-4, .08), f = qR(rq, [0, 0, -1]), u = qR(rq, [0, 1, 0]), rt = qR(rq, [1, 0, 0]);
  const ck = cam.mode === CM.COCKPIT, ob = cam.mode === CM.ORBIT;
  let dp, dtg, du, df;
  if (ck) { dp = vA(rp, qR(rq, [0, 1.07, -2.3])); dtg = vA(dp, vS(f, 140)); du = u; df = 62 + cl(ac.longAccelG * 1.4, -2.5, 4.5); }
  else if (ob) { const cP = cos(cam.orbitPitch) * 21.5, ox = sin(cam.orbitYaw) * cP, oz = cos(cam.orbitYaw) * cP, cr = vN([oz, 0, -ox]); dp = vA(rp, [ox, sin(cam.orbitPitch) * 21.5 + 2, oz]); dtg = vA(rp, [cr[0] * 5.8, .9, cr[2] * 5.8]); du = [0, 1, 0]; df = 50; }
  else {
    const sf = cl((ac.iasKt - 120) / 220, 0, 1), ab = +ac.afterburnerActive, wb = .56 * cl(u[1] * .5 + .5, 0, 1);
    const bk = 16.4 + sf * 2.5 + cl(ac.longAccelG * 1.15, -2.8, 2.8) - ac.brakePos * 2.1 + ab;
    du = vN([lr(u[0], 0, wb), lr(u[1], 1, wb), lr(u[2], 0, wb)]);
    dp = vA(rp, vA(vS(f, -bk), vA(vS(du, 4.65 + sf * .35), vS(rt, cl(ac.aileron * 1.15, -1.35, 1.35)))));
    dtg = vA(rp, vA(vS(f, 44), vS(du, .55))); df = 56 + sf * 8.5 + ab * 4.2 - ac.brakePos * 3.5;
  }
  const sh = (ac.stallWarning ? .14 : 0) + (ac.overGWarning ? .12 : 0) + (cb?.cameraKick || 0) * .42 + (ac.afterburnerActive && !ck && !ob ? .048 : 0) + (ac.brakePos > .5 && ac.iasKt > 140 ? .036 : 0) + (ac.catapultBoostTimer > 0 && ac.onGround ? .11 : 0);
  if (sh > 0 && !ob) { dp[0] += sin(t * 53) * sh; dp[1] += cos(t * 67) * sh; }
  const k = (r) => 1 - exp(-r * sDt);
  if (!cam.initialized || ck) oa(cam, { pos: [...dp], target: [...dtg], up: [...du], fovDeg: df, initialized: true });
  else { cam.pos = vL(cam.pos, dp, k(12.5)); cam.target = vL(cam.target, dtg, k(18)); cam.up = vN(vL(cam.up, du, k(9.5))); cam.fovDeg = lr(cam.fovDeg, df, k(6.5)); }
  if (!ck && cam.pos[1] < WORLD.seaLevel + 2.8) cam.pos[1] = WORLD.seaLevel + 2.8;
  mat4LookAt(cam.pos, cam.target, cam.up, cam.view); mat4Perspective(degToRad(cam.fovDeg), asp, ck ? .25 : .6, 22e3, cam.proj);
  mat4Mul(cam.proj, cam.view, cam.viewProj); invertViewProj(cam.view, cam.proj, cam.pos, cam.invViewProj);
}

export const toDeckLocal = (x, z, c = FC) => { const r = c.headingDeg * D, u = x - c.x, w = z - c.z; return { along: u * Math.sin(r) - w * Math.cos(r), across: u * Math.cos(r) + w * Math.sin(r) }; };
export const isOnCarrierDeck = (x, z, m = 6) => { const l = toDeckLocal(x, z); return Math.abs(l.along) <= 170 + m && Math.abs(l.across) <= 36 + m ? l : null; };
export const computeCarrierPapi = (c, p) => { const g = Math.atan2(Math.max(0, p[1] - c.elevation), Math.max(10, 88 - c.length / 2 - toDeckLocal(p[0], p[2], c).along)) / D; return { lamps: [2.6, 3, 3.4, 3.8].map((t) => ({ isWhite: g > t })), glideAngleDeg: g }; };
export const createAircraftState = (id = 'yf29') => { const a = {}; return setAircraftType(a, id), resetAircraftState(a, { pos: [0, 200, 0], headingDeg: 90 }), a; };
export const setAircraftType = (a, id) => { const s = gS(id); oa(a, { aircraftId: s.id, spec: s, trailsL: [], trailsR: [] }); a.onGround && a.speedMps < 2 && (a.pos[1] = a.prevPos[1] = 21 + s.gearHeight, updateAvionicsTelemetry(a)); return s; };
export const cycleAircraftType = (a) => setAircraftType(a, { yf29: 'vx14', vx14: 'fa19' }[a.aircraftId] || 'yf29');
export const getAircraftBasis = (a, q = a.quat) => { const [right, up, forward] = bs(q); return { right, up, forward }; };
export function resetAircraftState(a, { pos, headingDeg: h, pitchDeg: pt = 0, rollDeg: rl = 0, throttle: t = .8, flaps = 0, speedMps: sm = 110, fuel = 100, hull = 100, onGround, gearDown, airbrake, catapult, vaporConeAlpha = 0 }) {
  const og = !!onGround, p = [...pos], q = qH(h, pt, rl); og && (p[1] = 21 + a.spec.gearHeight);
  for (const [s, v] of [['aileron asymYaw longAccelG speedStreakAlpha catapultBoostTimer touchdownFpm touchdownOffsetM wireNumber _t', 0], ['autoRetractPending crashed landed stoppedOnRunway', false], ['thrustScale controlScale gLoad', 1], ['crashCause landingGrade touchdownAirfield', '']]) for (const k of s.split(' ')) a[k] = v;
  oa(a, { pos: p, prevPos: [...p], quat: q, prevQuat: [...q], vel: bs(q)[2].map((v) => v * sm), angVel: [0, 0, 0], throttle: t, flaps, flapPos: flaps * .5, gearPos: +(a.gearDown = !!gearDown), brakePos: +(a.airbrake = !!airbrake), fuel, hull, egtC: 430 + t * 340, vaporConeAlpha, cannonAmmo: 600, missileAmmo: 8, onGround: og, catapultReady: !!catapult && og, trailsL: [], trailsR: [] });
  updateAvionicsTelemetry(a);
}
export function updateAvionicsTelemetry(a) {
  const { abs, max, exp, hypot, atan2: a2, asin } = Math, { pos: p, vel: v, spec: s, onGround: og, quat: q } = a, [rt, up, fw] = bs(q);
  const spd = hypot(...v), alt = max(0, p[1]), lv = loc(q, v), surf = max(0, isOnCarrierDeck(p[0], p[2]) ? 21 : sH(p[0], p[2])), ias = spd * exp(-alt / 17e3) * 1.944, ag = max(0, (p[1] - surf) * 3.281), al = cl(a2(-lv[1], max(1, -lv[2])) / D, -35, 45);
  oa(a, { speedMps: spd, iasKt: ias, mach: spd / 340, altFt: alt * 3.281, aglFt: ag, alphaDeg: al, hdgDeg: (a2(fw[0], -fw[2]) / D + 360) % 360, pitchDeg: asin(c1(fw[1])) / D, rollDeg: a2(-rt[1], up[1]) / D, afterburnerActive: a.throttle > 1 && a.fuel > 0, lowFuelWarning: a.fuel < 18, overGWarning: abs(a.gLoad) > s.maxSafeG - .8, stallWarning: !og && (al > s.stallAoADeg - 1.5 || ias < 76), pullUpWarning: !og && !a.gearDown && ag < 185 && v[1] < -4.3 });
}
export const createCameraState = () => ({ mode: CM.CHASE, pos: [0, 160, 30], target: [100, 160, 0], up: [0, 1, 0], fovDeg: 58, orbitYaw: 2.38, orbitPitch: .16, view: M16(), proj: M16(), viewProj: M16(), invViewProj: M16(), initialized: false });
export const snapCameraToAircraft = (cam, ac) => { cam.initialized = false; updateCamera(cam, ac, 1 / 60, 16 / 9, 0, ac.pos, ac.quat); };

const D = .017453, oa = Object.assign;
function M16() { return new Float32Array(16); }
function c01(v) { return cl(v, 0, 1); }
function c1(v) { return cl(v, -1, 1); }
function loc(q, v) { return qR([-q[0], -q[1], -q[2], q[3]], v); }
function bs(q) { return [[1, 0, 0], [0, 1, 0], [0, 0, -1]].map((u) => qR(q, u)); }
function die(a, y, c) { a.pos[1] = y; a.hull = 0; a.crashed = true; a.crashCause = c; a.vel = [0, 0, 0]; updateAvionicsTelemetry(a); }
function invertViewProj(v, p, e, out) {
  const iv = new Float32Array([v[0], v[4], v[8], 0, v[1], v[5], v[9], 0, v[2], v[6], v[10], 0, ...e, 1]), ip = M16();
  ip[0] = 1 / p[0]; ip[5] = 1 / p[5]; ip[11] = 1 / p[14]; ip[14] = -1; ip[15] = p[10] / p[14];
  return mat4Mul(iv, ip, out);
}
