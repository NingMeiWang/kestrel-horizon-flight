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
    cannonCooldown: 0,
    missileCooldown: 0,
    missileSide: 1,
    muzzleFlashTimer: 0,
    hitMarkerTimer: 0,
    lockedTarget: null,  // { id, kind, name, pos, vel, dist, lockProgress, locked }
    aaAmbientTimer: 0,
    flakTimer: 0,
    heavyFlak: Boolean(missionDef.heavyFlak),
  };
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
    missileFired: false,
    lockAcquired: false,
    hit: false,
    kill: false,
    flakNear: false,
  };

  combat.cannonCooldown = Math.max(0, combat.cannonCooldown - dt);
  combat.missileCooldown = Math.max(0, combat.missileCooldown - dt);
  combat.muzzleFlashTimer = Math.max(0, combat.muzzleFlashTimer - dt);
  combat.hitMarkerTimer = Math.max(0, combat.hitMarkerTimer - dt);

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
      for (const f of combat.enemyFighters) {
        if (f.alive && v3Len(v3Sub(b.pos, f.pos)) <= f.radius + 9) {
          f.hp -= WEAPONS.cannonDamage;
          hitSomething = true;
          events.hit = true;
          combat.hitMarkerTimer = 0.22;
          if (f.hp <= 0) {
            f.alive = false;
            mission.killsAir += 1;
            mission.score += 1000;
            mission.bannerText = `${f.callsign} SPLASHED  +1000`;
            mission.bannerTimer = 2.6;
            spawnExplosion(combat, f.pos, 52, false);
            events.kill = true;
          } else {
            spawnExplosion(combat, b.pos, 16, false);
          }
          break;
        }
      }
      if (!hitSomething) {
        for (const s of combat.enemyShips) {
          if (s.alive && v3Len(v3Sub(b.pos, s.pos)) <= s.radius) {
            s.hp -= WEAPONS.cannonDamage;
            s.burning = true;
            hitSomething = true;
            events.hit = true;
            combat.hitMarkerTimer = 0.22;
            spawnExplosion(combat, b.pos, 20, false);
            if (s.hp <= 0) {
              s.alive = false;
              mission.killsShip += 1;
              const pts = s.isCarrier ? 2500 : 1200;
              mission.score += pts;
              mission.bannerText = `${s.name} DESTROYED  +${pts}`;
              mission.bannerTimer = 3.0;
              spawnExplosion(combat, [s.pos[0], s.pos[1] + 18, s.pos[2]], s.isCarrier ? 115 : 75, true);
              events.kill = true;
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
        f.hp -= WEAPONS.missileDamage;
        exploded = true;
        events.hit = true;
        combat.hitMarkerTimer = 0.35;
        if (f.hp <= 0) {
          f.alive = false;
          mission.killsAir += 1;
          mission.score += 1000;
          mission.bannerText = `MISSILE KILL · ${f.callsign}  +1000`;
          mission.bannerTimer = 2.8;
          spawnExplosion(combat, f.pos, 64, true);
          events.kill = true;
        } else {
          spawnExplosion(combat, m.pos, 38, false);
        }
        break;
      }
    }
    if (!exploded) {
      for (const s of combat.enemyShips) {
        if (s.alive && v3Len(v3Sub(m.pos, s.pos)) <= s.radius + 14) {
          s.hp -= WEAPONS.missileDamage;
          s.burning = true;
          exploded = true;
          events.hit = true;
          combat.hitMarkerTimer = 0.35;
          spawnExplosion(combat, m.pos, 58, true);
          if (s.hp <= 0) {
            s.alive = false;
            mission.killsShip += 1;
            const pts = s.isCarrier ? 2500 : 1200;
            mission.score += pts;
            mission.bannerText = `${s.name} SUNK!  +${pts}`;
            mission.bannerTimer = 3.2;
            spawnExplosion(combat, [s.pos[0], s.pos[1] + 22, s.pos[2]], s.isCarrier ? 130 : 85, true);
            events.kill = true;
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
  if (combat.smokePuffs.length > 110) combat.smokePuffs.splice(0, combat.smokePuffs.length - 110);
  if (combat.flakClouds.length > 40) combat.flakClouds.splice(0, combat.flakClouds.length - 40);

  return events;
}
