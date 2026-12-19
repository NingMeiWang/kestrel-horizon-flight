// Three Naval Air Combat missions: Carrier Scramble Dogfight, Fleet Strike CV-77, and Carrier Wire Trap Recovery.

import { ENEMY_CARRIER, FRIENDLY_CARRIER } from './config.js';
import { v3Len, v3Sub } from './math3d.js';

export const MISSION_DEFS = [
  {
    id: 'carrier-scramble',
    index: 1,
    name: 'CARRIER SCRAMBLE',
    subtitle: 'Intercept hostile delta fighters over the Pacific strike group & defend CVN-09',
    atmosphere: 'sunset',
    wind: [3.0, 0, -1.5],
    turbulence: 0.06,
    mode: 'dogfight',
    enemyFighterCount: 4,
    heavyFlak: true,
    spawn: {
      // Airborne right off CVN-09 Vanguard catapult heading straight toward the enemy armada!
      pos: [340, 148, 45],
      headingDeg: 85,
      pitchDeg: 2.0,
      rollDeg: 0,
      speedMps: 132,
      throttle: 1.06,
      gearDown: false,
      flaps: 0,
      fuel: 94,
    },
    rings: [
      { x: 1180, y: 175, z: -40, headingDeg: 86, radius: 42, label: 'INTERCEPT VECTOR' },
    ],
  },
  {
    id: 'fleet-strike',
    index: 2,
    name: 'FLEET STRIKE: CV-77',
    subtitle: 'Weave through heavy AA flak & tracers to sink hostile carrier CV-77 IRONCLAD',
    atmosphere: 'battle',
    wind: [-4.5, 0, 3.0],
    turbulence: 0.16,
    mode: 'strike',
    enemyFighterCount: 3,
    heavyFlak: true,
    spawn: {
      pos: [1280, 225, 110],
      headingDeg: 82,
      pitchDeg: -2.0,
      rollDeg: 0,
      speedMps: 146,
      throttle: 1.12,
      gearDown: false,
      flaps: 0,
      fuel: 86,
    },
    rings: [],
  },
  {
    id: 'carrier-recovery',
    index: 3,
    name: 'CARRIER RECOVERY',
    subtitle: 'Align with CVN-09 VANGUARD optical glideslope, deploy gear & flaps, catch Wire 3',
    atmosphere: 'sunset',
    wind: [2.0, 0, 3.8],
    turbulence: 0.10,
    mode: 'recovery',
    enemyFighterCount: 0,
    heavyFlak: false,
    spawn: {
      pos: [-1360, 108, -14],
      headingDeg: 90,
      pitchDeg: -3.2,
      rollDeg: 0,
      speedMps: 73, // ~142 kt approach
      throttle: 0.44,
      gearDown: true,
      flaps: 2,
      fuel: 48,
    },
    rings: [
      { x: -780, y: 66, z: 0, headingDeg: 90, radius: 34, label: 'GLIDESLOPE GATE' },
      { x: -380, y: 42, z: 0, headingDeg: 90, radius: 28, label: 'APPROACH BALL' },
    ],
  },
];

export function createMissionState(missionId = 'carrier-scramble') {
  const def = MISSION_DEFS.find((m) => m.id === missionId) ?? MISSION_DEFS[0];
  return {
    def,
    activeRingIndex: 0,
    ringsCleared: 0,
    totalRings: def.rings.length,
    killsAir: 0,
    killsShip: 0,
    elapsedSec: 0,
    score: 0,
    status: 'active', // 'active' | 'complete' | 'failed'
    bannerText: '',
    bannerTimer: 0,
    debrief: null,
  };
}

export function getActiveNavTarget(mission, combat) {
  if (mission.activeRingIndex < mission.def.rings.length) {
    const r = mission.def.rings[mission.activeRingIndex];
    return { kind: 'ring', x: r.x, y: r.y, z: r.z, label: r.label };
  }
  if (mission.def.mode === 'recovery') {
    return {
      kind: 'carrier',
      x: FRIENDLY_CARRIER.x,
      y: FRIENDLY_CARRIER.elevation + 8,
      z: FRIENDLY_CARRIER.z,
      label: 'CVN-09 DECK',
    };
  }
  if (mission.def.mode === 'strike') {
    const cv = combat?.enemyShips?.find((s) => s.id === ENEMY_CARRIER.id && s.alive);
    if (cv) return { kind: 'enemy', x: cv.pos[0], y: cv.pos[1] + 22, z: cv.pos[2], label: 'CV-77 IRONCLAD' };
  }
  const bandit = combat?.enemyFighters?.find((f) => f.alive);
  if (bandit) {
    return { kind: 'enemy', x: bandit.pos[0], y: bandit.pos[1], z: bandit.pos[2], label: bandit.callsign };
  }
  return {
    kind: 'carrier',
    x: FRIENDLY_CARRIER.x,
    y: FRIENDLY_CARRIER.elevation + 10,
    z: FRIENDLY_CARRIER.z,
    label: 'RTB CVN-09',
  };
}

export function stepMission(mission, ac, combat, dt) {
  if (mission.bannerTimer > 0) mission.bannerTimer = Math.max(0, mission.bannerTimer - dt);
  if (mission.status !== 'active') return null;

  mission.elapsedSec += dt;

  if (ac.crashed) {
    mission.status = 'failed';
    mission.debrief = {
      title: 'AIRFRAME LOST',
      grade: 'MISSION FAILED',
      cause: ac.crashCause || 'AIRCRAFT DESTROYED',
      killsText: `${mission.killsAir} AIR · ${mission.killsShip} SHIP`,
      timeSec: mission.elapsedSec,
      fuelLeft: Math.round(ac.fuel),
      hullLeft: 0,
      touchdownFpm: Math.round(ac.touchdownFpm),
      score: Math.round(mission.score),
    };
    return { event: 'crash' };
  }

  // Optional guidance ring capture
  if (mission.activeRingIndex < mission.def.rings.length) {
    const ring = mission.def.rings[mission.activeRingIndex];
    const dist = v3Len(v3Sub(ac.pos, [ring.x, ring.y, ring.z]));
    if (dist <= ring.radius + 11) {
      mission.ringsCleared += 1;
      mission.activeRingIndex += 1;
      mission.score += 450;
      mission.bannerText = `${ring.label} CLEARED  +450`;
      mission.bannerTimer = 2.2;
      return { event: 'ring' };
    }
  }

  // Mission victory conditions
  if (mission.def.mode === 'dogfight' && combat) {
    const aliveAir = combat.enemyFighters.filter((f) => f.alive).length;
    if (mission.def.enemyFighterCount > 0 && aliveAir === 0) {
      mission.score += 1800 + Math.round(ac.fuel * 10) + Math.round(ac.hull * 12);
      completeMission(mission, ac, 'AIR SUPERIORITY ACHIEVED');
      return { event: 'complete' };
    }
  }

  if (mission.def.mode === 'strike' && combat) {
    const cvAlive = combat.enemyShips.some((s) => s.id === ENEMY_CARRIER.id && s.alive);
    if (!cvAlive) {
      mission.score += 2500 + Math.round(ac.fuel * 12) + Math.round(ac.hull * 12);
      completeMission(mission, ac, 'CV-77 IRONCLAD SUNK');
      return { event: 'complete' };
    }
  }

  // Carrier arresting-wire recovery completes any mission cleanly!
  if (ac.stoppedOnRunway) {
    const trapBonus = ac.wireNumber === 3 ? 2000 : 1400;
    mission.score += trapBonus + Math.round(ac.fuel * 14) + Math.round(ac.hull * 12);
    completeMission(mission, ac, ac.landingGrade || 'CARRIER WIRE 3 TRAP');
    return { event: 'landed' };
  }

  return null;
}

export function completeMission(mission, ac, headline) {
  mission.status = 'complete';
  mission.debrief = {
    title: `${mission.def.name} COMPLETE`,
    grade: headline,
    cause: ac.touchdownAirfield
      ? `ARRESTED ON ${ac.touchdownAirfield} · CENTERLINE ±${ac.touchdownOffsetM.toFixed(1)}M`
      : 'HOSTILE FORCE NEUTRALIZED — AIRSPACE SECURED',
    killsText: `${mission.killsAir} AIR · ${mission.killsShip} SHIP`,
    timeSec: mission.elapsedSec,
    fuelLeft: Math.round(ac.fuel),
    hullLeft: Math.round(ac.hull),
    touchdownFpm: ac.touchdownFpm > 0 ? ac.touchdownFpm : 0,
    score: Math.round(mission.score),
  };
}
