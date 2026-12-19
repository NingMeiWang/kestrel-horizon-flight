// Live Naval Air Combat Engine:
// - LMB 20mm Rotary Autocannon (rapid tracer bolts, muzzle flash, hit-sparks)
// - RMB Homing Lock-On Missiles (green->crimson lock, twisting white smoke trail, fiery shockwave explosions)
// - AI Patrolling Enemy Delta Interceptors (weaving, banking, shootable)
// - Active Naval AA Battle Atmosphere (red-orange AA tracer streams, billowing orange-core flak clouds,
//   and burning enemy ship smoke columns & deck fires!)

import { ENEMY_CARRIER, ENEMY_ESCORTS, WEAPONS, WORLD } from './config.js';
import {
  clamp,
  degToRad,
  quatFromHeadingPitchRoll,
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

function createEnemyShipState(cfg, isCarrier) {
  return {
    id: cfg.id,
    name: cfg.name,
    isCarrier,
    pos: [cfg.x, isCarrier ? cfg.elevation : 10, cfg.z],
    radius: isCarrier ? 95 : 48,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    alive: true,
    burning: false,
    hitFlashTimer: 0,
    smokeTimer: 0,
    aaTimer: Math.random() * 0.8,
  };
}

function createEnemyFighterState(index, centerX, centerZ) {
  const angle = (index / 4) * Math.PI * 2 + 0.5;
  const orbitR = 780 + (index % 2) * 320;
  const alt = 230 + (index % 3) * 85;
  const x = centerX + Math.cos(angle) * orbitR;
  const z = centerZ + Math.sin(angle) * orbitR;
  return {
    id: `bandit-${index + 1}`,
    callsign: `BANDIT-${index + 1}`,
    pos: [x, alt, z],
    vel: [0, 0, 0],
    quat: quatFromHeadingPitchRoll(270, 0, 0),
    orbitCenter: [centerX, alt, centerZ],
    orbitR,
    orbitAngle: angle,
    orbitSpeed: (index % 2 === 0 ? 1 : -1) * (0.145 + index * 0.015),
    hp: 65,
    maxHp: 65,
    alive: true,
    hitFlashTimer: 0,
    radius: 24,
  };
}

export function createCombatState(missionDef) {
  const enemyShips = [
    createEnemyShipState(ENEMY_CARRIER, true),
    ...ENEMY_ESCORTS.map((e) => createEnemyShipState(e, false)),
  ];

  const enemyFighters = [];
  const count = missionDef.enemyFighterCount ?? 3;
  for (let i = 0; i < count; i++) {
    enemyFighters.push(createEnemyFighterState(i, ENEMY_CARRIER.x - 420, ENEMY_CARRIER.z));
  }

  return {
    enemyShips,
    enemyFighters,
    bullets: [],     // { pos, prevPos, vel, life, hostile }
    missiles: [],    // { pos, vel, quat, targetId, targetKind, life, trail: [[x,y,z], ...] }
    flakClouds: [],  // { pos, age, maxAge, radius, flash }
    explosions: [],  // { pos, age, maxAge, maxRadius, isBig }
    smokePuffs: [],  // { pos, vel, age, maxAge, size, dark }
    hitSparks: [],   // { pos, vel, age, maxAge }
    shockwaves: [],  // { pos, age, maxAge, maxRadius, horizontal }
    cannonCooldown: 0,
    missileCooldown: 0,
    missileSide: 1,
    muzzleFlashTimer: 0,
    hitMarkerTimer: 0,
    lastHitTargetPos: null,
    lastHitWasKill: false,
    lastHitText: '',
    lastHitTimer: 0,
    cameraKick: 0,
    lockedTarget: null,  // { id, kind, name, pos, vel, dist, lockProgress, locked }
    aaAmbientTimer: 0,
    flakTimer: 0,
    heavyFlak: Boolean(missionDef.heavyFlak),
  };
}

export function spawnHitSparks(combat, pos, count = 14, speedScale = 1.0) {
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.35) * Math.PI * 0.85;
    const spd = (38 + Math.random() * 88) * speedScale;
    combat.hitSparks.push({
      pos: [pos[0], pos[1], pos[2]],
      vel: [
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd + 14,
        Math.sin(theta) * Math.cos(phi) * spd,
      ],
      age: 0,
      maxAge: 0.28 + Math.random() * 0.24,
    });
  }
  if (combat.hitSparks.length > 48) {
    combat.hitSparks.splice(0, combat.hitSparks.length - 48);
  }
}

export function spawnShockwave(combat, pos, maxRadius = 65, horizontal = false) {
  combat.shockwaves.push({
    pos: [pos[0], pos[1], pos[2]],
    age: 0,
    maxAge: maxRadius > 90 ? 0.68 : 0.44,
    maxRadius,
    horizontal,
  });
  if (combat.shockwaves.length > 12) {
    combat.shockwaves.splice(0, combat.shockwaves.length - 12);
  }
}

function recordHitFeedback(combat, acPos, hitPos, isKill, isShip, isMissile, scoreText = '') {
  combat.hitMarkerTimer = isKill ? 0.45 : 0.24;
  combat.lastHitTargetPos = [hitPos[0], hitPos[1], hitPos[2]];
  combat.lastHitWasKill = isKill;
  combat.lastHitText = scoreText;
  combat.lastHitTimer = isKill ? 1.15 : 0.34;

  spawnHitSparks(combat, hitPos, isKill ? 18 : isMissile ? 16 : 10, isKill ? 1.35 : 1.0);
  if (isMissile || isKill) {
    spawnShockwave(combat, hitPos, isKill ? (isShip ? 155 : 82) : 48, isShip);
    const d = v3Len(v3Sub(hitPos, acPos));
    const kick = clamp((isKill ? 1.0 : 0.55) * (1 - d / 2600), 0.10, 1.0);
    combat.cameraKick = Math.max(combat.cameraKick, kick);
  }
}

export function spawnExplosion(combat, pos, maxRadius = 48, isBig = false) {
  combat.explosions.push({
    pos: [...pos],
    age: 0,
    maxAge: isBig ? 1.85 : 1.15,
    maxRadius,
    isBig,
  });
  // Billowing dark & orange smoke puffs bursting outward
  const puffs = isBig ? 14 : 7;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2 + Math.random() * 0.4;
    const sp = (isBig ? 22 : 14) + Math.random() * 18;
    combat.smokePuffs.push({
      pos: [pos[0] + Math.cos(a) * 4, pos[1] + Math.random() * 6, pos[2] + Math.sin(a) * 4],
      vel: [Math.cos(a) * sp * 0.45, 10 + Math.random() * 16, Math.sin(a) * sp * 0.45],
      age: 0,
      maxAge: isBig ? 5.5 : 3.2,
      size: isBig ? 34 : 18,
      dark: true,
    });
  }
}

export function spawnFlakBurst(combat, pos) {
  combat.flakClouds.push({
    pos: [...pos],
    age: 0,
    maxAge: 3.4,
    radius: 26 + Math.random() * 16,
    flash: 1.0,
  });
}

function findTargetById(combat, id, kind) {
  if (kind === 'fighter') return combat.enemyFighters.find((f) => f.id === id && f.alive) ?? null;
  if (kind === 'ship') return combat.enemyShips.find((s) => s.id === id && s.alive) ?? null;
  return null;
}

export function firePlayerCannon(combat, ac) {
  if (combat.cannonCooldown > 0 || ac.cannonAmmo <= 0 || ac.crashed || ac.onGround) return false;
  combat.cannonCooldown = WEAPONS.cannonFireInterval;
  ac.cannonAmmo = Math.max(0, ac.cannonAmmo - 1);
  combat.muzzleFlashTimer = 0.065;

  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  const gunOrigin = v3Add(ac.pos, quatRotateVec(ac.quat, [0.55, -0.25, -4.5]));
  // Slight realistic rotary dispersion
  const spread = 0.008;
  const dir = v3Norm([
    fwd[0] + (Math.random() - 0.5) * spread,
    fwd[1] + (Math.random() - 0.5) * spread,
    fwd[2] + (Math.random() - 0.5) * spread,
  ]);
  const vel = v3Add(ac.vel, v3Scale(dir, WEAPONS.cannonSpeed));
  combat.bullets.push({
    pos: gunOrigin,
    prevPos: [...gunOrigin],
    vel,
    life: WEAPONS.cannonRange / WEAPONS.cannonSpeed,
    hostile: false,
  });
  return true;
}

export function firePlayerMissile(combat, ac) {
  if (combat.missileCooldown > 0 || ac.missileAmmo <= 0 || ac.crashed || ac.onGround) return false;
  combat.missileCooldown = WEAPONS.missileCooldown;
  ac.missileAmmo = Math.max(0, ac.missileAmmo - 1);
  combat.missileSide *= -1;

  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  // Launch cleanly ahead of underwing pylon so initial rocket smoke ribbon never clips chase camera!
  const pylonPos = v3Add(ac.pos, quatRotateVec(ac.quat, [combat.missileSide * 2.8, -0.55, -8.5]));
  const initVel = v3Add(ac.vel, v3Scale(fwd, 135));

  const lock = combat.lockedTarget;
  combat.missiles.push({
    pos: [...pylonPos],
    vel: initVel,
    quat: [...ac.quat],
    targetId: lock ? lock.id : null,
    targetKind: lock ? lock.kind : null,
    life: 11.0,
    trail: [[...pylonPos]],
    trailTimer: 0,
  });
  return true;
}

export function stepCombat(combat, ac, mission, dt, timeSec, fireControls) {
  const events = {
    cannonFired: false,
    cannonHeavy: ac.aircraftId === 'a12',
    missileFired: false,
    lockAcquired: false,
    hit: false,
    kill: false,
    missileHit: false,
    flakNear: false,
  };

  combat.cannonCooldown = Math.max(0, combat.cannonCooldown - dt);
  combat.missileCooldown = Math.max(0, combat.missileCooldown - dt);
  combat.muzzleFlashTimer = Math.max(0, combat.muzzleFlashTimer - dt);
  combat.hitMarkerTimer = Math.max(0, combat.hitMarkerTimer - dt);
  combat.lastHitTimer = Math.max(0, combat.lastHitTimer - dt);
  combat.cameraKick = Math.max(0, combat.cameraKick - dt * 2.8);

  for (const f of combat.enemyFighters) {
    if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
  }
  for (const s of combat.enemyShips) {
    if (s.hitFlashTimer > 0) s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
  }

  // 1. Update patrolling AI enemy fighter jets
  for (const f of combat.enemyFighters) {
    if (!f.alive) continue;
    f.orbitAngle += f.orbitSpeed * dt;
    const prevX = f.pos[0], prevY = f.pos[1], prevZ = f.pos[2];
    const nx = f.orbitCenter[0] + Math.cos(f.orbitAngle) * f.orbitR;
    const nz = f.orbitCenter[2] + Math.sin(f.orbitAngle) * f.orbitR;
    const ny = f.orbitCenter[1] + Math.sin(f.orbitAngle * 2.2) * 48;
    f.pos[0] = nx; f.pos[1] = ny; f.pos[2] = nz;

    const vx = (nx - prevX) / Math.max(dt, 0.001);
    const vy = (ny - prevY) / Math.max(dt, 0.001);
    const vz = (nz - prevZ) / Math.max(dt, 0.001);
    f.vel = [vx, vy, vz];
    const hdg = wrapAngleDeg(radToDeg(Math.atan2(vx, -vz)));
    const spd = Math.hypot(vx, vy, vz) || 1;
    const pitch = radToDeg(Math.asin(clamp(vy / spd, -0.8, 0.8)));
    const bank = f.orbitSpeed > 0 ? 34 : -34;
    f.quat = quatFromHeadingPitchRoll(hdg, pitch, bank);
  }

  // 2. Automatic nose-cone weapon target acquisition & lock-on progress
  const fwd = quatRotateVec(ac.quat, [0, 0, -1]);
  const cosCone = Math.cos(degToRad(WEAPONS.missileLockConeDeg));
  let bestCand = null;
  let bestScore = Infinity;

  const evalCandidate = (id, kind, name, pos, vel) => {
    const delta = v3Sub(pos, ac.pos);
    const dist = v3Len(delta);
    if (dist > WEAPONS.missileLockRange || dist < 40) return;
    const dir = v3Scale(delta, 1 / dist);
    const alignment = v3Dot(fwd, dir);
    if (alignment < cosCone) return;
    const score = (1 - alignment) * 2600 + dist * 0.35;
    if (score < bestScore) {
      bestScore = score;
      bestCand = { id, kind, name, pos: [...pos], vel: [...vel], dist };
    }
  };

  for (const f of combat.enemyFighters) {
    if (f.alive) evalCandidate(f.id, 'fighter', f.callsign, f.pos, f.vel);
  }
  for (const s of combat.enemyShips) {
    if (s.alive) evalCandidate(s.id, 'ship', s.name, [s.pos[0], s.pos[1] + 14, s.pos[2]], [0, 0, 0]);
  }

  if (bestCand) {
    const wasSame = combat.lockedTarget && combat.lockedTarget.id === bestCand.id;
    const prevProg = wasSame ? combat.lockedTarget.lockProgress : 0;
    const nextProg = clamp(prevProg + dt / WEAPONS.missileLockTime, 0, 1);
    if (prevProg < 1 && nextProg >= 1) events.lockAcquired = true;
    combat.lockedTarget = { ...bestCand, lockProgress: nextProg, locked: nextProg >= 1 };
  } else {
    combat.lockedTarget = null;
  }

  // 3. Player weapon triggers (LMB Cannon + RMB Missile)
  if (fireControls?.fireCannon) {
    if (firePlayerCannon(combat, ac)) events.cannonFired = true;
  }
  if (fireControls?.fireMissile) {
    if (firePlayerMissile(combat, ac)) events.missileFired = true;
  }

  // 4. Active Naval AA Battle Atmosphere ("炮火连天": enemy ship tracer streams + flak bursts + burning smoke)
  if (combat.heavyFlak) {
    for (const s of combat.enemyShips) {
      if (!s.alive) {
        // Sunk/burning ship continuously emits dramatic tall dark smoke column!
        s.smokeTimer -= dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = 0.22;
          combat.smokePuffs.push({
            pos: [s.pos[0] + (Math.random() - 0.5) * 45, s.pos[1] + 8, s.pos[2] + (Math.random() - 0.5) * 22],
            vel: [(Math.random() - 0.5) * 6, 16 + Math.random() * 10, (Math.random() - 0.5) * 6],
            age: 0,
            maxAge: 7.0,
            size: 36 + Math.random() * 16,
            dark: true,
          });
        }
        continue;
      }

      if (s.burning) {
        s.smokeTimer -= dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = 0.28;
          combat.smokePuffs.push({
            pos: [s.pos[0] + (Math.random() - 0.5) * 35, s.pos[1] + 10, s.pos[2] + (Math.random() - 0.5) * 16],
            vel: [(Math.random() - 0.5) * 5, 14 + Math.random() * 8, (Math.random() - 0.5) * 5],
            age: 0,
            maxAge: 5.5,
            size: 28,
            dark: true,
          });
        }
      }

      // Enemy ship AA tracer streams arching up toward player battle sector!
      const distToPlayer = v3Len(v3Sub(ac.pos, s.pos));
      s.aaTimer -= dt;
      if (s.aaTimer <= 0 && distToPlayer < 4600) {
        s.aaTimer = 0.16 + Math.random() * 0.22;
        const aimPos = [
          ac.pos[0] + ac.vel[0] * 1.1 + (Math.random() - 0.5) * 340,
          Math.max(70, ac.pos[1] + (Math.random() - 0.5) * 180),
          ac.pos[2] + ac.vel[2] * 1.1 + (Math.random() - 0.5) * 340,
        ];
        const muzzle = [s.pos[0] + (Math.random() - 0.5) * 30, s.pos[1] + 16, s.pos[2] + (Math.random() - 0.5) * 14];
        const dir = v3Norm(v3Sub(aimPos, muzzle));
        combat.bullets.push({
          pos: muzzle,
          prevPos: [...muzzle],
          vel: v3Scale(dir, 520),
          life: 3.8,
          hostile: true,
        });
      }
    }

    // Periodic dramatic AA Flak cloud explosions near the battle airspace!
    combat.flakTimer -= dt;
    if (combat.flakTimer <= 0) {
      combat.flakTimer = 0.42 + Math.random() * 0.45;
      const aliveShips = combat.enemyShips.filter((s) => s.alive);
      if (aliveShips.length > 0 && v3Len(v3Sub(ac.pos, [ENEMY_CARRIER.x, 120, ENEMY_CARRIER.z])) < 4400) {
        const flakPos = [
          ac.pos[0] + fwd[0] * (280 + Math.random() * 580) + (Math.random() - 0.5) * 380,
          clamp(ac.pos[1] + (Math.random() - 0.5) * 170, 55, 580),
          ac.pos[2] + fwd[2] * (280 + Math.random() * 580) + (Math.random() - 0.5) * 380,
        ];
        spawnFlakBurst(combat, flakPos);
        if (v3Len(v3Sub(flakPos, ac.pos)) < 85) {
          events.flakNear = true;
          ac.hull = Math.max(12, ac.hull - 2.5 / ac.spec.hullScale);
        }
      }
    }
  }

  // 5. Step Bullets & Check Hits
  for (let i = combat.bullets.length - 1; i >= 0; i--) {
    const b = combat.bullets[i];
    b.prevPos[0] = b.pos[0]; b.prevPos[1] = b.pos[1]; b.prevPos[2] = b.pos[2];
    b.pos[0] += b.vel[0] * dt;
    b.pos[1] += b.vel[1] * dt;
    b.pos[2] += b.vel[2] * dt;
    b.life -= dt;

    let hitSomething = false;
    if (!b.hostile) {
      // A-12 IRONHAWK packs a heavy 30mm GAU-8 rotary cannon (1.55x damage vs armored ships & jets!)
      const cannonDmg = WEAPONS.cannonDamage * (ac.aircraftId === 'a12' ? 1.55 : 1.0);
      for (const f of combat.enemyFighters) {
        if (f.alive && v3Len(v3Sub(b.pos, f.pos)) <= f.radius + 9) {
          f.hp = Math.max(0, f.hp - cannonDmg);
          f.hitFlashTimer = 0.18;
          hitSomething = true;
          events.hit = true;
          if (f.hp <= 0) {
            f.alive = false;
            mission.killsAir += 1;
            mission.score += 1000;
            mission.bannerText = `${f.callsign} SPLASHED  +1000`;
            mission.bannerTimer = 2.6;
            spawnExplosion(combat, f.pos, 56, true);
            recordHitFeedback(combat, ac.pos, f.pos, true, false, false, '+1000 SPLASHED');
            events.kill = true;
          } else {
            spawnExplosion(combat, b.pos, 18, false);
            recordHitFeedback(combat, ac.pos, b.pos, false, false, false);
          }
          break;
        }
      }
      if (!hitSomething) {
        for (const s of combat.enemyShips) {
          if (s.alive && v3Len(v3Sub(b.pos, s.pos)) <= s.radius) {
            s.hp = Math.max(0, s.hp - cannonDmg);
            s.hitFlashTimer = 0.18;
            s.burning = true;
            hitSomething = true;
            events.hit = true;
            spawnExplosion(combat, b.pos, 22, false);
            if (s.hp <= 0) {
              s.alive = false;
              mission.killsShip += 1;
              const pts = s.isCarrier ? 2500 : 1200;
              mission.score += pts;
              mission.bannerText = `${s.name} DESTROYED  +${pts}`;
              mission.bannerTimer = 3.0;
              const blastPos = [s.pos[0], s.pos[1] + 18, s.pos[2]];
              spawnExplosion(combat, blastPos, s.isCarrier ? 120 : 78, true);
              recordHitFeedback(combat, ac.pos, blastPos, true, true, false, `+${pts} SUNK`);
              events.kill = true;
            } else {
              recordHitFeedback(combat, ac.pos, b.pos, false, true, false);
            }
            break;
          }
        }
      }
    }

    if (hitSomething || b.life <= 0 || b.pos[1] <= WORLD.seaLevel) {
      combat.bullets.splice(i, 1);
    }
  }

  // 6. Step Homing Missiles & Thick Smoke Ribbons!
  for (let i = combat.missiles.length - 1; i >= 0; i--) {
    const m = combat.missiles[i];
    m.life -= dt;

    // Accelerate toward cruise missile speed
    const curSpd = v3Len(m.vel) || 1;
    let dir = v3Scale(m.vel, 1 / curSpd);
    const target = m.targetId ? findTargetById(combat, m.targetId, m.targetKind) : null;
    if (target) {
      const aim = target.vel
        ? v3Add(target.pos, v3Scale(target.vel, 0.35))
        : [target.pos[0], target.pos[1] + 12, target.pos[2]];
      const desired = v3Norm(v3Sub(aim, m.pos));
      const turn = clamp(WEAPONS.missileTurnRate * dt, 0, 1);
      dir = v3Norm([
        dir[0] + (desired[0] - dir[0]) * turn,
        dir[1] + (desired[1] - dir[1]) * turn,
        dir[2] + (desired[2] - dir[2]) * turn,
      ]);
    }
    const newSpd = Math.min(WEAPONS.missileSpeed, curSpd + 240 * dt);
    m.vel = v3Scale(dir, newSpd);
    m.pos[0] += m.vel[0] * dt;
    m.pos[1] += m.vel[1] * dt;
    m.pos[2] += m.vel[2] * dt;

    const hdg = wrapAngleDeg(radToDeg(Math.atan2(dir[0], -dir[2])));
    const pitch = radToDeg(Math.asin(clamp(dir[1], -0.95, 0.95)));
    m.quat = quatFromHeadingPitchRoll(hdg, pitch, 0);

    // Record missile white twisting smoke ribbon points
    m.trailTimer += dt;
    if (m.trailTimer >= 0.022) {
      m.trailTimer = 0;
      m.trail.push([...m.pos]);
      if (m.trail.length > 60) m.trail.shift();
    }

    // Proximity detonation check!
    let exploded = false;
    for (const f of combat.enemyFighters) {
      if (f.alive && v3Len(v3Sub(m.pos, f.pos)) <= f.radius + 18) {
        f.hp = Math.max(0, f.hp - WEAPONS.missileDamage);
        f.hitFlashTimer = 0.22;
        exploded = true;
        events.hit = true;
        events.missileHit = true;
        if (f.hp <= 0) {
          f.alive = false;
          mission.killsAir += 1;
          mission.score += 1000;
          mission.bannerText = `MISSILE KILL · ${f.callsign}  +1000`;
          mission.bannerTimer = 2.8;
          spawnExplosion(combat, f.pos, 68, true);
          recordHitFeedback(combat, ac.pos, f.pos, true, false, true, '+1000 SPLASHED');
          events.kill = true;
        } else {
          spawnExplosion(combat, m.pos, 42, false);
          recordHitFeedback(combat, ac.pos, m.pos, false, false, true);
        }
        break;
      }
    }
    if (!exploded) {
      for (const s of combat.enemyShips) {
        if (s.alive && v3Len(v3Sub(m.pos, s.pos)) <= s.radius + 14) {
          s.hp = Math.max(0, s.hp - WEAPONS.missileDamage);
          s.hitFlashTimer = 0.22;
          s.burning = true;
          exploded = true;
          events.hit = true;
          events.missileHit = true;
          spawnExplosion(combat, m.pos, 62, true);
          if (s.hp <= 0) {
            s.alive = false;
            mission.killsShip += 1;
            const pts = s.isCarrier ? 2500 : 1200;
            mission.score += pts;
            mission.bannerText = `${s.name} SUNK!  +${pts}`;
            mission.bannerTimer = 3.2;
            const blastPos = [s.pos[0], s.pos[1] + 22, s.pos[2]];
            spawnExplosion(combat, blastPos, s.isCarrier ? 135 : 88, true);
            recordHitFeedback(combat, ac.pos, blastPos, true, true, true, `+${pts} SUNK`);
            events.kill = true;
          } else {
            recordHitFeedback(combat, ac.pos, m.pos, false, true, true);
          }
          break;
        }
      }
    }

    if (exploded || m.life <= 0 || m.pos[1] <= WORLD.seaLevel) {
      if (!exploded && m.pos[1] <= WORLD.seaLevel) {
        spawnExplosion(combat, [m.pos[0], 4, m.pos[2]], 28, false);
      }
      combat.missiles.splice(i, 1);
    }
  }

  // 7. Age Flak Clouds, Explosions & Smoke Plumes
  for (let i = combat.flakClouds.length - 1; i >= 0; i--) {
    const fc = combat.flakClouds[i];
    fc.age += dt;
    fc.flash = Math.max(0, 1 - fc.age * 4.5);
    if (fc.age >= fc.maxAge) combat.flakClouds.splice(i, 1);
  }
  for (let i = combat.explosions.length - 1; i >= 0; i--) {
    const ex = combat.explosions[i];
    ex.age += dt;
    if (ex.age >= ex.maxAge) combat.explosions.splice(i, 1);
  }
  for (let i = combat.smokePuffs.length - 1; i >= 0; i--) {
    const sp = combat.smokePuffs[i];
    sp.age += dt;
    sp.pos[0] += sp.vel[0] * dt;
    sp.pos[1] += sp.vel[1] * dt;
    sp.pos[2] += sp.vel[2] * dt;
    if (sp.age >= sp.maxAge) combat.smokePuffs.splice(i, 1);
  }
  for (let i = combat.hitSparks.length - 1; i >= 0; i--) {
    const sk = combat.hitSparks[i];
    sk.age += dt;
    sk.vel[0] *= Math.max(0, 1 - 2.6 * dt);
    sk.vel[1] = sk.vel[1] * Math.max(0, 1 - 2.2 * dt) - 18 * dt;
    sk.vel[2] *= Math.max(0, 1 - 2.6 * dt);
    sk.pos[0] += sk.vel[0] * dt;
    sk.pos[1] += sk.vel[1] * dt;
    sk.pos[2] += sk.vel[2] * dt;
    if (sk.age >= sk.maxAge) combat.hitSparks.splice(i, 1);
  }
  for (let i = combat.shockwaves.length - 1; i >= 0; i--) {
    const sw = combat.shockwaves[i];
    sw.age += dt;
    if (sw.age >= sw.maxAge) combat.shockwaves.splice(i, 1);
  }
  if (combat.smokePuffs.length > 110) combat.smokePuffs.splice(0, combat.smokePuffs.length - 110);
  if (combat.flakClouds.length > 40) combat.flakClouds.splice(0, combat.flakClouds.length - 40);

  return events;
}
