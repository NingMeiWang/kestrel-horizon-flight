import {
  ENEMY_CARRIER as EC, ENEMY_ESCORTS as EE, RADAR_GARRISONS as RG,
  clamp as cl, quatFromHeadingPitchRoll as qH, quatRotateVec as qR,
} from './config.js';
import { sampleArchipelagoHeight as sH } from './world.js';

export function stepCombat(c, a, m, dt, _t, ct, onDmg) {
  const { random: rnd, sin, max, min, hypot } = Math;
  const { bullets: bl, missiles: ml } = c, ap = a.pos, av = a.vel, hs = a.spec.hullScale, heavy = a.aircraftId == 'fa19';
  const ev = { cannonHeavy: heavy, playerHitDmg: 0 };
  const groups = [
    [c.enemyFighters, 'fighter', 'killsAir', 1000, 62, 'SPLASHED', 9, 18],
    [c.radarGarrisons, 'radar', 'killsRadar', 750, 72, 'SEAD', 6, 14],
    [c.enemyShips, 'ship', 'killsShip', 1200, 84, 'SUNK', 0, 14],
  ];
  for (const k of 'cc mc muzzleFlashTimer hitMarkerTimer lastHitTimer'.split(' ')) c[k] = max(0, c[k] - dt);
  c.cameraKick = max(0, c.cameraKick - dt * 2.8);
  const hit = (pos, dmg, ms) => {
    for (const [ls, kind, kf, p0, r0, tag, pC, pM] of groups) for (const t of ls) {
      if (!t.alive || ds(pos, t.pos) > t.radius + (ms ? pM : pC)) continue;
      t.hp = max(0, t.hp - dmg); t.hitFlashTimer = .2; ev.hit = true; ev.missileHit ||= ms;
      const isS = kind[0] == 's', k = t.hp <= 0, cv = t.id == EC.id, sh = kind[0] != 'f', pts = cv ? 2500 : p0;
      const hp = k && isS ? add(t.pos, [0, 20, 0]) : pos;
      isS && (t.br = true);
      k && (t.alive = false, ev.kill = true, m[kf]++, m.score += pts, m.bannerTimer = 2.8, m.bannerText = `${t.name} +${pts}`);
      spawnExplosion(c, hp, k ? (cv ? 132 : r0) : (ms ? 48 : 20), k || (ms && isS));
      Object.assign(c, {
        hitMarkerTimer: k ? .45 : .24, lastHitTargetPos: [...hp], lastHitWasKill: k,
        lastHitText: k ? `+${pts} ${tag}` : '', lastHitTimer: k ? 1.1 : .34,
      });
      spawnHitSparks(c, hp, k ? 18 : 12, k ? 1.35 : 1);
      (ms || k) && (
        spawnShockwave(c, hp, k ? (sh ? 150 : 82) : 48, sh),
        c.cameraKick = max(c.cameraKick, cl((k ? 1 : .55) * (1 - ds(hp, ap) / 2600), .1, 1))
      );
      return true;
    }
  };
  const fwd = qR(a.quat, [0, 0, -1]);
  const emit = (o, dy, r, ma, sz) => (o.st -= dt) <= 0 && (o.st = .25, smk(c, add(o.pos, v3r(r, dy)), ma, v3r(5, 16), sz));
  let best = null, bs = 1e9, anyS = false;
  for (const [ls, kind] of groups) for (const e of ls) {
    const ch = kind[0], isS = ch == 's';
    e.hitFlashTimer = max(0, e.hitFlashTimer - dt);
    if (ch == 'f' && e.alive) {
      const g = (e.a += e.sp * dt), nx = fPos(g, e.r, e.y + sin(g * 2.2) * 48);
      e.vel = nx.map((v, i) => (v - e.pos[i]) / dt); e.pos = nx; e.quat = dq(nm(e.vel), e.sp > 0 ? 34 : -34);
    }
    ch == 'r' && !e.alive && emit(e, 4, 0, 4.8, 24);
    if (isS && (anyS ||= e.alive, c.heavyFlak)) {
      (!e.alive || e.br) && emit(e, 9, 30, 6, e.alive ? 28 : 38);
      if (e.alive && (e.at -= dt) <= 0 && ds(ap, e.pos) < 4600) {
        e.at = .18 + rnd() * .2;
        const mz = add(e.pos, v3r(20, 16));
        bul(c, mz, nm(ap.map((v, i) => v + av[i] - mz[i] + r5(260)), 520), 3.6, true);
      }
    }
    if (!e.alive) continue;
    const p = isS ? add(e.pos, [0, 14, 0]) : e.pos, dl = add(p, ap, -1), d = hypot(...dl);
    if (d < 40 || d > 3400) continue;
    const al = fwd.reduce((s, v, i) => s + v * dl[i], 0) / d, sc = (1 - al) * 2600 + d * .35;
    al >= .91 && sc < bs && (bs = sc, best = { id: e.id, kind, name: e.name, pos: p, vel: e.vel || [0, 0, 0], dist: d, ref: e });
  }
  const lt = c.lockedTarget, pr = best && lt?.id == best.id ? lt.lockProgress : 0, nx = best ? min(1, pr + dt / .45) : 0;
  ev.lockAcquired = pr < 1 && nx >= 1;
  c.lockedTarget = best ? { ...best, lockProgress: nx, locked: nx >= 1 } : null;
  ev.cannonFired = !!(ct?.fireCannon && firePlayerCannon(c, a));
  ev.missileFired = !!(ct?.fireMissile && firePlayerMissile(c, a));
  if (c.heavyFlak && anyS && (c.ft -= dt) <= 0 && ds(ap, [EC.x, 120, EC.z]) < 4400) {
    c.ft = .45 + rnd() * .4;
    const fp = add(ap, fwd, 300 + rnd() * 540).map((v, i) => (i == 1 ? cl(v + r5(160), 55, 580) : v + r5(360)));
    spawnFlakBurst(c, fp);
    !a.crashed && ds(fp, ap) < 85 && (ev.playerHitDmg += 4 / hs);
  }
  for (let i = bl.length; i--; ) {
    const b = bl[i], p = b.pos; b.prevPos = [...p]; mv(p, b.vel, dt);
    const h = b.hostile ? !a.crashed && !a.onGround && ds(p, ap) < 14 && (ev.playerHitDmg += 5 / hs, 1) : hit(p, heavy ? 21.7 : 14);
    (h || (b.life -= dt) <= 0 || p[1] <= 0) && bl.splice(i, 1);
  }
  for (let i = ml.length; i--; ) {
    const s = ml[i], p = s.pos, tg = s.tgt;
    let d = nm(s.vel);
    if (tg?.alive) {
      const dn = nm(add(add(tg.pos, tg.vel || [0, 28, 0], .35), p, -1));
      d = nm(d.map((v, j) => v + (dn[j] - v) * min(1, 4.8 * dt)));
    }
    s.vel = nm(d, min(390, hypot(...s.vel) + 240 * dt)); mv(p, s.vel, dt); s.quat = dq(d);
    (s.tt += dt) >= .022 && (s.tt = 0, s.trail.push([...p]), s.trail.length > 60 && s.trail.shift());
    const gy = max(0, sH(p[0], p[2])), h = hit(p, 95, true);
    (h || (s.life -= dt) <= 0 || p[1] <= gy) && (!h && p[1] <= gy && spawnExplosion(c, [p[0], gy + 4, p[2]], 28), ml.splice(i, 1));
  }
  ev.playerHitDmg > 0 && onDmg?.(ev.playerHitDmg, 'HOSTILE AA FLAK');
  const mp = (p) => mv(p.pos, p.vel, dt);
  for (const [ar, fn] of [
    [c.flakClouds, (f) => (f.flash = max(0, 1 - f.age * 4.5))],
    [c.explosions], [c.shockwaves], [c.smokePuffs, mp],
    [c.hitSparks, (k) => (mp(k), k.vel[1] -= 18 * dt)],
  ]) {
    for (let i = ar.length; i--; ) { const x = ar[i]; fn?.(x); (x.age += dt) >= x.maxAge && ar.splice(i, 1); }
  }
  return ev;
}

export function firePlayerCannon(c, a) {
  if (!ok(c.cc, a.cannonAmmo, a)) return false;
  c.cc = .068; a.cannonAmmo--; c.muzzleFlashTimer = .065;
  const f = qR(a.quat, [0, 0, -1]);
  bul(c, add(a.pos, f, 4.5), add(a.vel, f, 760), 2.6, false);
  return true;
}

export function firePlayerMissile(c, a) {
  if (!ok(c.mc, a.missileAmmo, a)) return false;
  c.mc = .65; a.missileAmmo--; c.ms *= -1;
  const q = a.quat, py = add(a.pos, qR(q, [c.ms * 2.8, -.55, -8.5]));
  c.missiles.push({ pos: py, vel: add(a.vel, qR(q, [0, 0, -1]), 135), quat: [...q], tgt: c.lockedTarget?.ref, life: 11, trail: [[...py]], tt: 0 });
  return true;
}

export function createCombatState(def) {
  const mk = (id, name, pos, radius, maxHp, ex) => ({ id, name, callsign: name, pos, radius, hp: maxHp, maxHp, alive: true, hitFlashTimer: 0, st: 0, ...ex });
  const c = {
    enemyShips: [EC, ...EE].map((s, i) => mk(s.id, s.name, [s.x, i ? 10 : 20, s.z], i ? 48 : 95, s.maxHp, { at: Math.random() })),
    enemyFighters: [...Array(def.enemyFighterCount ?? 3)].map((_, i) => {
      const n = i + 1, a = i * 1.57 + .5, r = 780 + i % 2 * 320, y = 230 + i % 3 * 85;
      return mk(`bandit-${n}`, `BANDIT-${n}`, fPos(a, r, y), 24, 65, { vel: [0, 0, 0], quat: qH(270, 0, 0), y, r, a, sp: (i % 2 ? -1 : 1) * (.145 + i * .015) });
    }),
    radarGarrisons: RG.map((g) => mk(g.id, g.name, [g.x, sH(g.x, g.z) + 6, g.z], 30, g.maxHp)),
    ms: 1, lastHitWasKill: false, lastHitText: '', heavyFlak: !!def.heavyFlak,
  };
  for (const k of 'bullets missiles flakClouds explosions smokePuffs hitSparks shockwaves'.split(' ')) c[k] = [];
  c.lastHitTargetPos = c.lockedTarget = null;
  c.cc = c.mc = c.ft = c.muzzleFlashTimer = c.hitMarkerTimer = c.lastHitTimer = c.cameraKick = 0;
  return c;
}

export function spawnHitSparks(c, p, n = 14, ss = 1) {
  for (let i = n; i--; ) push(c.hitSparks, p, .3 + Math.random() * .2, { vel: nm(v3r(2, Math.random() - .2), (42 + Math.random() * 80) * ss) }, 48);
}

export function spawnShockwave(c, p, r = 65, h = false) {
  push(c.shockwaves, p, r > 90 ? .68 : .44, { maxRadius: r, horizontal: h }, 12);
}

export function spawnExplosion(c, p, r = 48, b = false) {
  push(c.explosions, p, b ? 1.8 : 1.1, { maxRadius: r, isBig: b });
  for (let i = b ? 8 : 4; i--; ) smk(c, add(p, v3r(8, Math.random() * 6)), b ? 5 : 3, v3r(20, 14), b ? 34 : 18);
}

export function spawnFlakBurst(c, p) {
  push(c.flakClouds, p, 3.4, { radius: 26 + Math.random() * 16, flash: 1 }, 40);
}

function r5(s) { return (Math.random() - .5) * s; }
function v3r(s, y) { return [r5(s), y, r5(s)]; }
function add(a, b, s = 1) { return a.map((v, i) => v + b[i] * s); }
function ds(a, b) { return Math.hypot(...add(a, b, -1)); }
function nm(v, s = 1) { const l = Math.hypot(...v) || 1; return v.map((x) => x / l * s); }
function mv(p, v, dt) { p.forEach((_, i) => (p[i] += v[i] * dt)); }
function dq(d, b = 0) { return qH(Math.atan2(d[0], -d[2]) * 57.3, Math.asin(cl(d[1], -.95, .95)) * 57.3, b); }
function fPos(a, r, y) { return [EC.x - 420 + Math.cos(a) * r, y, EC.z + Math.sin(a) * r]; }
function ok(cd, n, a) { return cd <= 0 && n > 0 && !a.crashed && !a.onGround; }
function push(ar, pos, maxAge, ex, lim) { ar.push({ pos: [...pos], age: 0, maxAge, ...ex }); lim && ar.length > lim && ar.shift(); }
function smk(c, p, ma, vel, size) { push(c.smokePuffs, p, ma, { vel, size, dark: true }, 110); }
function bul(c, o, vel, life, hostile) { c.bullets.push({ pos: o, prevPos: [...o], vel, life, hostile }); }
