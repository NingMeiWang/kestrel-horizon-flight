// Three distinct selectable flight missions with aerial gates, PAPI approaches, and debrief scoring.

import { AIRFIELDS } from './config.js';
import { v3Len, v3Sub } from './math3d.js';

export const MISSION_DEFS = [
  {
    id: 'alpine-rings',
    index: 1,
    name: 'ALPINE RING RUN',
    subtitle: 'Thread 10 aerial gates across the sunlit fjord peaks',
    atmosphere: 'golden',
    wind: [3.5, 0, -1.5],
    turbulence: 0.08,
    requireLanding: false,
    targetAirfieldId: 'kestrel',
    spawn: {
      pos: [-1120, 218, 95],
      headingDeg: 85,
      pitchDeg: -2,
      rollDeg: 0,
      speedMps: 108,
      throttle: 0.84,
      gearDown: false,
      flaps: 0,
      fuel: 94,
    },
    rings: [
      { x: -610, y: 195, z: 42, headingDeg: 88, radius: 34, label: 'GATE 01' },
      { x: 180, y: 185, z: -20, headingDeg: 82, radius: 34, label: 'GATE 02' },
      { x: 960, y: 235, z: -210, headingDeg: 68, radius: 34, label: 'GATE 03' },
      { x: 1620, y: 315, z: -680, headingDeg: 45, radius: 35, label: 'GATE 04' },
      { x: 2210, y: 290, z: -1350, headingDeg: 28, radius: 35, label: 'GATE 05' },
      { x: 1860, y: 235, z: -2120, headingDeg: 335, radius: 35, label: 'GATE 06' },
      { x: 940, y: 265, z: -2080, headingDeg: 268, radius: 35, label: 'GATE 07' },
      { x: 120, y: 240, z: -1450, headingDeg: 230, radius: 35, label: 'GATE 08' },
      { x: -650, y: 190, z: -720, headingDeg: 185, radius: 36, label: 'GATE 09' },
      { x: -650, y: 145, z: 0, headingDeg: 90, radius: 38, label: 'FINAL GATE' },
    ],
  },
  {
    id: 'island-approach',
    index: 2,
    name: 'ISLAND RUNWAY FINAL',
    subtitle: 'Align with Kestrel RWY 09 PAPI glideslope and touch down cleanly',
    atmosphere: 'golden',
    wind: [1.5, 0, 5.2], // Gentle crosswind from North
    turbulence: 0.14,
    requireLanding: true,
    targetAirfieldId: 'kestrel',
    spawn: {
      pos: [-1680, 178, -28],
      headingDeg: 91,
      pitchDeg: -3.2,
      rollDeg: 0,
      speedMps: 76, // ~148 kt approach speed
      throttle: 0.44,
      gearDown: true,
      flaps: 1,
      fuel: 68,
    },
    rings: [
      { x: -1120, y: 118, z: 0, headingDeg: 90, radius: 34, label: 'OUTER MARKER' },
      { x: -720, y: 74, z: 0, headingDeg: 90, radius: 30, label: 'GLIDESLOPE' },
    ],
  },
  {
    id: 'storm-recon',
    index: 3,
    name: 'FJORD STORM RECON',
    subtitle: 'Low-level dusk canyon recon under fuel limits & RTB Fjord Strip',
    atmosphere: 'storm',
    wind: [-5.0, 0, 4.5],
    turbulence: 0.34,
    requireLanding: true,
    targetAirfieldId: 'fjord-strip',
    spawn: {
      pos: [1760, 205, 580],
      headingDeg: 36,
      pitchDeg: -1,
      rollDeg: 0,
      speedMps: 116,
      throttle: 0.88,
      gearDown: false,
      flaps: 0,
      fuel: 62,
    },
    rings: [
      { x: 2180, y: 168, z: -20, headingDeg: 32, radius: 34, label: 'RECON ALPHA' },
      { x: 2480, y: 155, z: -690, headingDeg: 18, radius: 34, label: 'CANYON PASS' },
      { x: 2560, y: 142, z: -1360, headingDeg: 356, radius: 34, label: 'FJORD NARROWS' },
      { x: 2290, y: 162, z: -1980, headingDeg: 332, radius: 34, label: 'BEACON DELTA' },
      { x: 1950, y: 108, z: -1720, headingDeg: 0, radius: 32, label: 'BASE TURN' },
      { x: 1950, y: 68, z: -2040, headingDeg: 0, radius: 30, label: 'RWY 36 FINAL' },
    ],
  },
];

export function createMissionState(missionId = 'alpine-rings') {
  const def = MISSION_DEFS.find((m) => m.id === missionId) ?? MISSION_DEFS[0];
  return {
    def,
    activeRingIndex: 0,
    ringsCleared: 0,
    totalRings: def.rings.length,
    elapsedSec: 0,
    score: 0,
    combo: 0,
    status: 'active', // 'active' | 'complete' | 'failed'
    bannerText: '',
    bannerTimer: 0,
    debrief: null,
  };
}

export function getActiveTarget(mission) {
  if (mission.activeRingIndex < mission.def.rings.length) {
    const r = mission.def.rings[mission.activeRingIndex];
    return { kind: 'ring', x: r.x, y: r.y, z: r.z, label: r.label, radius: r.radius };
  }
  const field = AIRFIELDS.find((f) => f.id === mission.def.targetAirfieldId) ?? AIRFIELDS[0];
  return {
    kind: 'runway',
    x: field.x,
    y: field.elevation + 12,
    z: field.z,
    label: `${field.code} RWY ${field.runwayLabel}`,
    radius: 60,
  };
}

export function stepMission(mission, ac, dt) {
  if (mission.bannerTimer > 0) {
    mission.bannerTimer = Math.max(0, mission.bannerTimer - dt);
  }
  if (mission.status !== 'active') return null;

  mission.elapsedSec += dt;

  // Check crash failure
  if (ac.crashed) {
    mission.status = 'failed';
    mission.debrief = {
      title: 'AIRFRAME LOST',
      grade: 'MISSION FAILED',
      cause: ac.crashCause || 'TERRAIN COLLISION',
      ringsText: `${mission.ringsCleared} / ${mission.totalRings}`,
      timeSec: mission.elapsedSec,
      fuelLeft: Math.round(ac.fuel),
      hullLeft: 0,
      touchdownFpm: Math.round(ac.touchdownFpm),
      score: Math.round(mission.score),
    };
    return { event: 'crash' };
  }

  // Check fuel exhaustion glide failure if speed drops to zero off-runway
  if (ac.fuel <= 0 && ac.onGround && !ac.landed) {
    mission.status = 'failed';
    mission.debrief = {
      title: 'FUEL EXHAUSTED',
      grade: 'FORCED LANDING',
      cause: 'OUT OF FUEL OFF-AIRFIELD',
      ringsText: `${mission.ringsCleared} / ${mission.totalRings}`,
      timeSec: mission.elapsedSec,
      fuelLeft: 0,
      hullLeft: Math.round(ac.hull),
      touchdownFpm: Math.round(ac.touchdownFpm),
      score: Math.round(mission.score),
    };
    return { event: 'fail' };
  }

  // Check active target ring capture
  if (mission.activeRingIndex < mission.def.rings.length) {
    const ring = mission.def.rings[mission.activeRingIndex];
    const dist = v3Len(v3Sub(ac.pos, [ring.x, ring.y, ring.z]));
    if (dist <= ring.radius + 9.5) {
      mission.ringsCleared += 1;
      mission.activeRingIndex += 1;
      mission.combo += 1;
      const accuracyBonus = Math.round(Math.max(0, 1 - dist / (ring.radius + 9.5)) * 250);
      const speedBonus = Math.round(ac.iasKt * 1.2);
      mission.score += 500 + accuracyBonus + speedBonus;
      mission.bannerText = `${ring.label} CLEARED  +${500 + accuracyBonus + speedBonus}`;
      mission.bannerTimer = 2.4;

      if (!mission.def.requireLanding && mission.ringsCleared >= mission.totalRings) {
        completeMission(mission, ac, 'ALL GATES CLEARED');
      }
      return { event: 'ring', ringIndex: mission.ringsCleared };
    }
  }

  // Check landing completion
  if (ac.stoppedOnRunway) {
    const landingBonus =
      ac.landingGrade === 'GREASER LANDING' ? 1500 : ac.landingGrade === 'FIRM LANDING' ? 1000 : 500;
    const fuelBonus = Math.round(ac.fuel * 12);
    const hullBonus = Math.round(ac.hull * 10);
    mission.score += landingBonus + fuelBonus + hullBonus;
    completeMission(mission, ac, ac.landingGrade || 'SAFE LANDING');
    return { event: 'landed' };
  }

  return null;
}

export function completeMission(mission, ac, headline) {
  mission.status = 'complete';
  mission.debrief = {
    title: mission.def.name + ' COMPLETE',
    grade: headline,
    cause: ac.touchdownAirfield
      ? `TOUCHDOWN ON ${ac.touchdownAirfield.toUpperCase()} · CENTERLINE ±${ac.touchdownOffsetM.toFixed(1)}m`
      : 'COURSE COMPLETED WITH CLEAN AIRFRAME',
    ringsText: `${mission.ringsCleared} / ${mission.totalRings}`,
    timeSec: mission.elapsedSec,
    fuelLeft: Math.round(ac.fuel),
    hullLeft: Math.round(ac.hull),
    touchdownFpm: ac.touchdownFpm > 0 ? ac.touchdownFpm : 0,
    score: Math.round(mission.score),
  };
}
