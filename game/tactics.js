import { ENEMY_CARRIER as EC, FRIENDLY_CARRIER as FC, clamp as cl, quatFromHeadingPitchRoll as qH, v3Norm as vN, v3Sub as vB } from './config.js';
import { getAircraftBasis as basis, resetAircraftState, triggerCatapultLaunch } from './physics.js';
import { spawnExplosion } from './combat.js';

export function stepTacticalSystems(t, a, cb, m, ctrl, dt) {
  const { max, min, hypot, random } = Math;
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
    const dn = vN(vB(dec ? dec.pos : ap.map((x, j) => x + a.vel[j] * .2), p)), k = cl(3.2 * dt, 0, 1);
    const dir = vN(dn.map((x, j) => v[j] / sp * (1 - k) + x * k)), ns = min(335, sp + 185 * dt);
    s.vel = dir.map((x) => x * ns); s.quat = dq(dir);
    let rm = tr(s, dt, 36, .03), da = ds(p, ap);
    if (!dec) t.samWarning = true, t.samMinDist = min(t.samMinDist, da);
    if (dec && ds(p, dec.pos) < 26) cb && spawnExplosion(cb, p, 26), m.score += 200, m.bannerText = 'SAM EVADED +200', m.bannerTimer = 2, rm = ev.samDefeated = true;
    else if (!dec && live && da < 20) cb && (spawnExplosion(cb, ap, 38), cb.cameraKick = max(cb.cameraKick, .9)), inflictSubsystemDamage(t, a, 26, 'SAM IMPACT'), rm = ev.samHit = true;
    else if (rm && dec) ev.samDefeated = true;
    rm && sms.splice(i, 1);
  }
  if (a.stoppedOnRunway && act && m.def.allowPitStop && !areCombatObjectivesCleared(m, cb)) {
    (t.pitStopProgress = cl(t.pitStopProgress + dt / 1.4, 0, 1)) >= 1 && (performCarrierDeckPitStop(t, a, m), triggerCatapultLaunch(a), ev.pitStopComplete = true);
  } else t.pitStopProgress = 0;
  return ev;
}

export function deployCountermeasureFlares(t, a) {
  if (t.flares < 2 || t.flareCooldown > 0 || a.crashed) return false;
  t.flares -= 2; t.flareCooldown = .55;
  const ap = a.pos, fl = t.activeFlares, { right: rt, up, forward: fw } = basis(a);
  const pair = [-1, 1].map((sd) => {
    const pos = ap.map((v, i) => v + rt[i] * sd * 2.2 - fw[i] * 2.4);
    const f = { pos, vel: a.vel.map((v, i) => v + rt[i] * sd * 26 + up[i] * 14), life: 3.4, maxLife: 3.4, trail: [[...pos]], t: 0 };
    return fl.push(f), f;
  });
  fl.length > 24 && fl.splice(0, fl.length - 24);
  t.incomingSams.forEach((s, i) => !s.decoyFlare && ds(s.pos, ap) <= 1100 && (s.decoyFlare = pair[i % 2]));
  return true;
}

export function performCarrierDeckPitStop(t, a, m) {
  resetAircraftState(a, { pos: [27, 0, 1.2], headingDeg: 90, pitchDeg: .4, speedMps: 0, throttle: .35, gearDown: true, flaps: 1, onGround: true, catapult: true });
  t.subsystems = subs(0); t.activeFaults = []; t.flares = t.maxFlares; t.pitStopsCompleted++; t.pitStopProgress = 0;
  m.score += 1500; m.bannerText = 'CVN-09 PIT-STOP: REARMED · REFUELED · REPAIRED! (+1500)'; m.bannerTimer = 3.2;
}

export function stepMission(m, a, c, dt) {
  const { round, max, hypot } = Math;
  m.bannerTimer = max(0, m.bannerTimer - dt);
  if (m.status != 'active') return null;
  m.elapsedSec += dt;
  if (a.crashed) return setDeb(m, a, 'failed', 'AIRFRAME LOST', 'FAILED', a.crashCause || 'LOST'), { event: 'crash' };
  const d = m.def, md = d.mode, r = d.rings[m.activeRingIndex], p = a.pos;
  if (r && hypot(p[0] - r.x, p[1] - r.y, p[2] - r.z) <= r.radius + 11) {
    m.activeRingIndex = ++m.ringsCleared; m.score += 450; bn(m, `${r.label} +450`); return { event: 'ring' };
  }
  const clr = areCombatObjectivesCleared(m, c), fin = (h, event) => (completeMission(m, a, h), { event });
  if (clr && md != 'recovery') {
    if (!d.requireTrapToFinish) {
      m.score += (md == 'strike' ? 2500 : 1900) + round((a.fuel + a.hull) * 12);
      return fin({ strike: 'CV-77 SUNK', sead: 'SAM CLEARED' }[md] || 'AIR SUPERIORITY', 'complete');
    }
    if (!m.rtbNotified) m.rtbNotified = true, bn(m, 'CLEAR · RTB CVN-09!', 4);
  }
  if (a.stoppedOnRunway && (!d.allowPitStop || clr)) {
    m.score += (a.wireNumber == 3 ? 2000 : 1400) + (md == 'campaign' ? 2200 : 0) + round(a.fuel * 14 + a.hull * 12);
    return fin(a.landingGrade || 'WIRE 3 TRAP', 'landed');
  }
  return null;
}

export function createTacticalState(def) {
  const pd = !!def?.presetDamage;
  const t = {
    flares: 24, maxFlares: 24, activeFlares: [], incomingSams: [], samTimer: 5.5, bingoFuelPct: 20, samMinDist: 9999,
    subsystems: subs(pd), activeFaults: pd ? [FL[0][1], FL[1][1]] : [],
    flareCooldown: 0, rtbDistNm: 0, pitStopProgress: 0, pitStopsCompleted: 0,
    bingoAlert: false, radarStealth: false, samWarning: false,
  };
  return t;
}

export function computeBingoFuel(t, a) {
  const nm = Math.hypot(a.pos[0] - FC.x, a.pos[2] - FC.z) / 1852;
  t.rtbDistNm = nm; t.bingoFuelPct = cl(Math.round(15 + nm * 4.8), 16, 46);
  a.lowFuelWarning = t.bingoAlert = a.fuel <= t.bingoFuelPct;
  return t.bingoFuelPct;
}

export function inflictSubsystemDamage(t, a, dmg, src = 'COMBAT DAMAGE') {
  if ((a.hull = Math.max(0, a.hull - dmg)) <= 0) a.crashed = true, a.crashCause = src;
  const k = FL[Math.floor(Math.random() * 4)][0];
  t.subsystems[k] = cl(Math.round(t.subsystems[k] - dmg * 1.35 - 12), 0, 100);
  sync(t, a);
}

export function launchHostileSam(t, o, a, label = 'SAM') {
  const r = vN(vB(a.pos, o)), d = vN([r[0], cl(r[1] + .32, .15, .92), r[2]]);
  const sam = { pos: [...o], vel: d.map((v) => v * 195), quat: dq(d), life: 8.5, trail: [[...o]], t: 0, decoyFlare: null, label };
  t.incomingSams.push(sam);
  return sam;
}

export const MISSION_DEFS = [
  ['carrier-scramble', 'CARRIER SCRAMBLE', '1 · 起飞拦截 Scramble', 'Catapult & 4 jets', 'dogfight', [3, 0, -1.5], .06, 4, cat(100), [[340, 156, 122, 84, 42, 'INTERCEPT']]],
  ['strait-sead', 'STRAIT SEAD', '2 · 峡湾突防 Strait SEAD', 'Canyon 3 SAMs', 'sead', [2.5, 0, 2.2], .12, 2, sp([520, 145, -720], 62, 132, .96), [[1240, 128, -920, 78, 44, 'CANYON IN'], [1980, 142, -760, 108, 44, 'RIDGE'], [2850, 138, -180, 112, 46, 'SAM RUN']]],
  ['fleet-strike', 'FLEET STRIKE: CV-77', '3 · 舰队决战 Sink CV-77', 'Sink CV-77', 'strike', [-4.5, 0, 3], .16, 3, sp([1280, 225, 110], 82, 146, 1.12, { pitchDeg: -2, fuel: 86 }), [[2150, 185, -140, 84, 46, 'STRIKE IN']]],
  ['bingo-trap', 'BINGO TRAP', '4 · 战损迫降 Bingo Trap', '21% fuel trap', 'recovery', [-3.5, 0, 5.2], .15, 0, sp([-1520, 124, -18], 90, 74, .48, { pitchDeg: -3.2, gearDown: true, flaps: 2, fuel: 21, hull: 68 }), [[-860, 72, 0, 90, 36, 'GLIDESLOPE'], [-420, 44, 0, 90, 30, 'APPROACH']]],
  ['full-campaign', 'FULL SORTIE', '5 · 完整战役 Full Sortie', 'SAM+2+CV-77+trap', 'campaign', [3.2, 0, -2], .11, 4, cat(84), [[360, 150, 95, 84, 44, 'DEPARTURE']]],
].map(([id, name, sL, sub, mode, wind, tb, ef, spawn, rgs], i) => {
  const r = mode == 'recovery', c = mode == 'campaign';
  return {
    id, index: i + 1, name, shortLabel: sL, subtitle: sub, mode, atmosphere: mode == 'strike' || c ? 'battle' : 'sunset',
    wind, turbulence: tb, enemyFighterCount: ef, heavyFlak: !r, allowPitStop: !r, requireTrapToFinish: r || c, presetDamage: r, spawn,
    rings: rgs.map(([x, y, z, h, rd, l]) => ({ x, y, z, headingDeg: h, radius: rd, label: l })),
  };
});

export function createMissionState(id = 'carrier-scramble') {
  const def = MISSION_DEFS.find((m) => m.id == (id == 'carrier-recovery' ? 'bingo-trap' : id)) || MISSION_DEFS[0];
  const m = { def, totalRings: def.rings.length, rtbNotified: false, status: 'active', bannerText: '', debrief: null };
  for (const k of 'activeRingIndex ringsCleared killsAir killsShip killsRadar elapsedSec score bannerTimer'.split(' ')) m[k] = 0;
  return m;
}

export function areCombatObjectivesCleared(m, c) {
  const d = m.def, md = d.mode;
  return md == 'recovery' || (!!c && (md == 'dogfight' ? d.enemyFighterCount > 0 && !al(c.enemyFighters)
    : md == 'sead' ? c.radarGarrisons.length > 0 && !al(c.radarGarrisons)
    : !cvOf(c) && (md == 'strike' || (md == 'campaign' && m.killsRadar >= 1 && m.killsAir >= 2))));
}

export function getActiveNavTarget(m, c) {
  const d = m.def, r = d.rings[m.activeRingIndex], md = d.mode;
  if (r) return { kind: 'ring', ...r };
  const cvn = { kind: 'carrier', x: FC.x, y: FC.elevation + 10, z: FC.z, label: md == 'recovery' ? 'CVN-09 DECK' : 'RTB CVN-09' };
  if (md == 'recovery' || !c) return cvn;
  const rad = al(c.radarGarrisons), cv = cvOf(c), bnd = al(c.enemyFighters), C = md == 'campaign';
  const e = (md == 'sead' || (C && m.killsRadar < 1)) && rad ? [rad.pos, rad.name, 10]
    : C && m.killsAir < 2 && bnd ? [bnd.pos, bnd.callsign]
    : (md == 'strike' || C) && cv ? [cv.pos, EC.name, 22] : bnd ? [bnd.pos, bnd.callsign] : 0;
  return e ? { kind: 'enemy', x: e[0][0], y: e[0][1] + (e[2] || 0), z: e[0][2], label: e[1] } : cvn;
}

export function completeMission(m, a, h) {
  setDeb(m, a, 'complete', `${m.def.name} COMPLETE`, h, a.touchdownAirfield ? `TRAP ${a.touchdownAirfield} ±${a.touchdownOffsetM.toFixed(1)}M` : 'SECURED');
}

const FL = [['fuelTank', 'FUEL LEAK'], ['turbine', 'TURB DERATE'], ['hydraulics', 'HYD LAG'], ['radar', 'FCS GLITCH']];
const RAD = Math.PI / 180;
function sp(pos, headingDeg, speedMps, throttle, ex) { return { pos, headingDeg, speedMps, throttle, fuel: 90, ...ex }; }
function cat(fuel) { return sp([27, 20, 1.2], 90, 0, .35, { pitchDeg: .4, gearDown: true, flaps: 1, onGround: true, catapult: true, fuel }); }
function al(a) { return a.find((x) => x.alive); }
function cvOf(c) { return c.enemyShips.find((s) => s.id == EC.id && s.alive); }
function bn(m, t, s = 2.2) { m.bannerText = t; m.bannerTimer = s; }
function ds(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function dq(d) { return qH(Math.atan2(d[0], -d[2]) / RAD, Math.asin(cl(d[1], -.95, .95)) / RAD, 0); }
function subs(pd) { return { turbine: pd ? 68 : 100, hydraulics: 100, fuelTank: pd ? 52 : 100, radar: 100 }; }
function tr(o, dt, n, iv) {
  o.life -= dt;
  for (let j = 0; j < 3; j++) o.pos[j] += o.vel[j] * dt;
  if ((o.t += dt) >= iv) o.t = 0, o.trail.push([...o.pos]), o.trail.length > n && o.trail.shift();
  return o.life <= 0 || o.pos[1] <= 0;
}
function sync(t, a) {
  const s = t.subsystems;
  t.activeFaults = FL.filter(([k]) => s[k] < 75).map(([, l]) => l);
  a.thrustScale = s.turbine < 75 ? .78 : 1; a.controlScale = s.hydraulics < 75 ? .74 : 1; a.asymYaw = s.hydraulics < 55 ? .075 : 0;
}
function setDeb(m, a, status, title, grade, cause) {
  m.status = status;
  m.debrief = {
    title, grade, cause, killsText: `${m.killsAir} AIR · ${m.killsRadar} SAM · ${m.killsShip} SHIP`,
    timeSec: m.elapsedSec, fuelLeft: Math.round(a.fuel), hullLeft: a.crashed ? 0 : Math.round(a.hull),
    touchdownFpm: Math.round(Math.max(0, a.touchdownFpm)), score: Math.round(m.score),
  };
}
