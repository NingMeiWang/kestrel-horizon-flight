import { FRIENDLY_CARRIER as FC } from './config.js';
import { clamp as cl, quatFromHeadingPitchRoll as qH, v3Norm as vN, v3Sub as vB } from './math3d.js';
import { getAircraftBasis as basis, resetAircraftState, triggerCatapultLaunch } from './aerodynamics.js';
import { spawnExplosion } from './combat.js';
import { areCombatObjectivesCleared } from './missions.js';

const { max, min, round, atan2, asin, hypot, floor, random, PI } = Math, D = PI / 180;
const FL = [['fuelTank', 'FUEL LEAK'], ['turbine', 'TURB DERATE'], ['hydraulics', 'HYD LAG'], ['radar', 'FCS GLITCH']];
const ds = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dq = (d) => qH(atan2(d[0], -d[2]) / D, asin(cl(d[1], -.95, .95)) / D, 0);
const subs = (pd) => ({ turbine: pd ? 68 : 100, hydraulics: 100, fuelTank: pd ? 52 : 100, radar: 100 });
const tr = (o, dt, n, iv) => {
  o.life -= dt;
  for (let j = 0; j < 3; j++) o.pos[j] += o.vel[j] * dt;
  if ((o.t += dt) >= iv) o.t = 0, o.trail.push([...o.pos]), o.trail.length > n && o.trail.shift();
  return o.life <= 0 || o.pos[1] <= 0;
};
const sync = (t, a) => {
  const s = t.subsystems;
  t.activeFaults = FL.filter(([k]) => s[k] < 75).map(([, l]) => l);
  a.thrustScale = s.turbine < 75 ? .78 : 1; a.controlScale = s.hydraulics < 75 ? .74 : 1; a.asymYaw = s.hydraulics < 55 ? .075 : 0;
};

export const createTacticalState = (def) => {
  const pd = !!def?.presetDamage, t = { flares: 24, maxFlares: 24, activeFlares: [], incomingSams: [], samTimer: 5.5, bingoFuelPct: 20, samMinDist: 9999, subsystems: subs(pd), activeFaults: pd ? [FL[0][1], FL[1][1]] : [] };
  t.flareCooldown = t.rtbDistNm = t.pitStopProgress = t.pitStopsCompleted = 0; t.bingoAlert = t.radarStealth = t.samWarning = false;
  return t;
};
export const computeBingoFuel = (t, a) => {
  const nm = hypot(a.pos[0] - FC.x, a.pos[2] - FC.z) / 1852;
  t.rtbDistNm = nm; t.bingoFuelPct = cl(round(15 + nm * 4.8), 16, 46);
  return (a.lowFuelWarning = t.bingoAlert = a.fuel <= t.bingoFuelPct), t.bingoFuelPct;
};
export const inflictSubsystemDamage = (t, a, dmg, src = 'COMBAT DAMAGE') => {
  if ((a.hull = max(0, a.hull - dmg)) <= 0) a.crashed = true, a.crashCause = src;
  const k = FL[floor(random() * 4)][0];
  t.subsystems[k] = cl(round(t.subsystems[k] - dmg * 1.35 - 12), 0, 100);
  sync(t, a);
};
export function deployCountermeasureFlares(t, a) {
  if (t.flares < 2 || t.flareCooldown > 0 || a.crashed) return false;
  t.flares -= 2; t.flareCooldown = .55;
  const ap = a.pos, fl = t.activeFlares, { right: rt, up, forward: fw } = basis(a);
  const pair = [-1, 1].map((sd) => {
    const pos = ap.map((v, i) => v + rt[i] * sd * 2.2 - fw[i] * 2.4), f = { pos, vel: a.vel.map((v, i) => v + rt[i] * sd * 26 + up[i] * 14), life: 3.4, maxLife: 3.4, trail: [[...pos]], t: 0 };
    return fl.push(f), f;
  });
  fl.length > 24 && fl.splice(0, fl.length - 24);
  t.incomingSams.forEach((s, i) => !s.decoyFlare && ds(s.pos, ap) <= 1100 && (s.decoyFlare = pair[i % 2]));
  return true;
}
export const launchHostileSam = (t, o, a, label = 'SAM') => {
  const r = vN(vB(a.pos, o)), d = vN([r[0], cl(r[1] + .32, .15, .92), r[2]]), sam = { pos: [...o], vel: d.map((v) => v * 195), quat: dq(d), life: 8.5, trail: [[...o]], t: 0, decoyFlare: null, label };
  return t.incomingSams.push(sam), sam;
};
export const performCarrierDeckPitStop = (t, a, m) => {
  resetAircraftState(a, { pos: [27, 0, 1.2], headingDeg: 90, pitchDeg: .4, speedMps: 0, throttle: .35, gearDown: true, flaps: 1, onGround: true, catapult: true });
  t.subsystems = subs(0); t.activeFaults = []; t.flares = t.maxFlares; t.pitStopsCompleted++; t.pitStopProgress = 0;
  m.score += 1500; m.bannerText = 'CVN-09 PIT-STOP: REARMED · REFUELED · REPAIRED! (+1500)'; m.bannerTimer = 3.2;
};
export function stepTacticalSystems(t, a, cb, m, ctrl, dt) {
  const fls = t.activeFlares, sms = t.incomingSams, ap = a.pos, act = m.status == 'active', live = !a.crashed;
  sync(t, a); t.flareCooldown = max(0, t.flareCooldown - dt); t.radarStealth = a.aglFt < 480 && !a.onGround;
  if (live && t.subsystems.fuelTank < 75) a.fuel = max(0, a.fuel - .36 * dt);
  computeBingoFuel(t, a);
  const ev = { flareDeployed: !!(ctrl?.deployFlares && deployCountermeasureFlares(t, a)), samLaunched: false, samDefeated: false, samHit: false, pitStopComplete: false };
  for (let i = fls.length; i--; ) {
    const f = fls[i], dr = max(0, 1 - 1.15 * dt);
    f.vel[1] -= 14 * dt; f.vel[0] *= dr; f.vel[2] *= dr;
    tr(f, dt, 24, .04) && fls.splice(i, 1);
  }
  if (act && live && !a.onGround && m.def.mode != 'recovery' && cb && (t.samTimer -= dt) <= 0 && sms.length < 2) {
    const b = !t.radarStealth && cb.radarGarrisons.concat(cb.enemyShips).find((s) => s.alive && ds(ap, s.pos) < 2800);
    t.samTimer = b ? (launchHostileSam(t, [b.pos[0], b.pos[1] + 10, b.pos[2]], a, b.name), ev.samLaunched = true, 7.2 + random() * 4.2) : 1.3;
  }
  t.samMinDist = 9999; t.samWarning = false;
  for (let i = sms.length; i--; ) {
    const s = sms[i], p = s.pos, v = s.vel, dec = s.decoyFlare?.life > 0 ? s.decoyFlare : 0, sp = hypot(...v) || 1;
    const dn = vN(vB(dec ? dec.pos : ap.map((x, j) => x + a.vel[j] * .2), p)), k = cl(3.2 * dt, 0, 1), dir = vN(dn.map((x, j) => v[j] / sp * (1 - k) + x * k)), ns = min(335, sp + 185 * dt);
    s.vel = dir.map((x) => x * ns); s.quat = dq(dir);
    let rm = tr(s, dt, 36, .03), da = ds(p, ap);
    if (!dec) t.samWarning = true, t.samMinDist = min(t.samMinDist, da);
    if (dec && ds(p, dec.pos) < 26) cb && spawnExplosion(cb, p, 26), m.score += 200, m.bannerText = 'SAM EVADED +200', m.bannerTimer = 2, rm = ev.samDefeated = true;
    else if (!dec && live && da < 20) cb && (spawnExplosion(cb, ap, 38), cb.cameraKick = max(cb.cameraKick, .9)), inflictSubsystemDamage(t, a, 26, 'SAM IMPACT'), rm = ev.samHit = true;
    else if (rm && dec) ev.samDefeated = true;
    rm && sms.splice(i, 1);
  }
  if (a.stoppedOnRunway && act && m.def.allowPitStop && !areCombatObjectivesCleared(m, cb)) (t.pitStopProgress = cl(t.pitStopProgress + dt / 1.4, 0, 1)) >= 1 && (performCarrierDeckPitStop(t, a, m), triggerCatapultLaunch(a), ev.pitStopComplete = true);
  else t.pitStopProgress = 0;
  return ev;
}
