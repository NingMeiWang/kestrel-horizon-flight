import { ENEMY_CARRIER as EC, FRIENDLY_CARRIER as FC } from './config.js';

const { round, max, hypot } = Math;
const sp = (pos, headingDeg, speedMps, throttle, ex) => ({ pos, headingDeg, speedMps, throttle, fuel: 90, ...ex });
const cat = (fuel) => sp([27, 20, 1.2], 90, 0, .35, { pitchDeg: .4, gearDown: true, flaps: 1, onGround: true, catapult: true, fuel });
const al = (a) => a.find((x) => x.alive), cvOf = (c) => c.enemyShips.find((s) => s.id == EC.id && s.alive);
const bn = (m, t, s = 2.2) => { m.bannerText = t; m.bannerTimer = s; };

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

export const createMissionState = (id = 'carrier-scramble') => {
  const def = MISSION_DEFS.find((m) => m.id == (id == 'carrier-recovery' ? 'bingo-trap' : id)) || MISSION_DEFS[0];
  const m = { def, totalRings: def.rings.length, rtbNotified: false, status: 'active', bannerText: '', debrief: null };
  for (const k of 'activeRingIndex ringsCleared killsAir killsShip killsRadar elapsedSec score bannerTimer'.split(' ')) m[k] = 0;
  return m;
};

export const areCombatObjectivesCleared = (m, c) => {
  const d = m.def, md = d.mode;
  return md == 'recovery' || (!!c && (md == 'dogfight' ? d.enemyFighterCount > 0 && !al(c.enemyFighters)
    : md == 'sead' ? c.radarGarrisons.length > 0 && !al(c.radarGarrisons)
    : !cvOf(c) && (md == 'strike' || (md == 'campaign' && m.killsRadar >= 1 && m.killsAir >= 2))));
};

export const getActiveNavTarget = (m, c) => {
  const d = m.def, r = d.rings[m.activeRingIndex], md = d.mode;
  if (r) return { kind: 'ring', ...r };
  const cvn = { kind: 'carrier', x: FC.x, y: FC.elevation + 10, z: FC.z, label: md == 'recovery' ? 'CVN-09 DECK' : 'RTB CVN-09' };
  if (md == 'recovery' || !c) return cvn;
  const rad = al(c.radarGarrisons), cv = cvOf(c), bnd = al(c.enemyFighters), C = md == 'campaign';
  const e = (md == 'sead' || (C && m.killsRadar < 1)) && rad ? [rad.pos, rad.name, 10]
    : C && m.killsAir < 2 && bnd ? [bnd.pos, bnd.callsign]
    : (md == 'strike' || C) && cv ? [cv.pos, EC.name, 22] : bnd ? [bnd.pos, bnd.callsign] : 0;
  return e ? { kind: 'enemy', x: e[0][0], y: e[0][1] + (e[2] || 0), z: e[0][2], label: e[1] } : cvn;
};

const setDeb = (m, a, status, title, grade, cause) => {
  m.status = status;
  m.debrief = {
    title, grade, cause, killsText: `${m.killsAir} AIR · ${m.killsRadar} SAM · ${m.killsShip} SHIP`,
    timeSec: m.elapsedSec, fuelLeft: round(a.fuel), hullLeft: a.crashed ? 0 : round(a.hull),
    touchdownFpm: round(max(0, a.touchdownFpm)), score: round(m.score),
  };
};

export function stepMission(m, a, c, dt) {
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

export const completeMission = (m, a, h) => setDeb(m, a, 'complete', `${m.def.name} COMPLETE`, h, a.touchdownAirfield ? `TRAP ${a.touchdownAirfield} ±${a.touchdownOffsetM.toFixed(1)}M` : 'SECURED');
