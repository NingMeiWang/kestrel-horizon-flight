// Kestrel Horizon V3 — Naval Air Combat configuration, Carrier Strike Groups, 3 PBR fighter jets, and weapons.

export const SIM_STEP = 1 / 60;
export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KNOTS = 1.94384;
export const MPS_TO_FPM = 196.8504;
export const METERS_TO_NM = 0.000539957;

export const WORLD = {
  halfSize: 9500,
  seaLevel: 0,
  gravity: 9.81,
  maxAltitude: 3600,
};

// Friendly Carrier Strike Group (Heading 090 East into golden sunset ocean!)
export const FRIENDLY_CARRIER = {
  id: 'cvn-09',
  name: 'CVN-09 VANGUARD',
  code: 'CVN-09',
  runwayLabel: '09',
  x: 0,
  z: 0,
  elevation: 21.0, // Flight deck height above sea level
  headingDeg: 90,  // Points East (+X)
  length: 340,
  width: 72,
};

export const FRIENDLY_ESCORTS = [
  { id: 'ddg-14', name: 'DDG-14 VALKYRIE', x: 240, z: -310, headingDeg: 90, length: 155, width: 22 },
  { id: 'ddg-22', name: 'DDG-22 TRIDENT', x: -120, z: 330, headingDeg: 90, length: 155, width: 22 },
];

// Hostile Naval Armada (~3.2 km east-northeast across open ocean!)
export const ENEMY_CARRIER = {
  id: 'cv-77',
  name: 'CV-77 IRONCLAD',
  code: 'CV-77',
  x: 3150,
  z: -240,
  elevation: 20.0,
  headingDeg: 265,
  length: 325,
  width: 68,
  maxHp: 320,
};

export const ENEMY_ESCORTS = [
  { id: 'cg-41', name: 'CG-41 BASTION', x: 2740, z: -560, headingDeg: 268, length: 165, width: 24, maxHp: 140 },
  { id: 'cg-44', name: 'CG-44 SCORPION', x: 2780, z: 160, headingDeg: 262, length: 165, width: 24, maxHp: 140 },
];

// Weapons specs (LMB 20mm Rotary Cannon + RMB Lock-On Homing Missiles)
export const WEAPONS = {
  cannonAmmoMax: 600,
  cannonFireInterval: 0.068,
  cannonSpeed: 760,
  cannonDamage: 14,
  cannonRange: 1950,
  missileAmmoMax: 8,
  missileCooldown: 0.65,
  missileSpeed: 390,
  missileTurnRate: 4.8,
  missileDamage: 95,
  missileLockRange: 3400,
  missileLockConeDeg: 24,
  missileLockTime: 0.45,
};

// Three distinct selectable PBR combat fighter jets
export const AIRCRAFT_CATALOG = [
  {
    id: 'kf21',
    name: 'KF-21 VANGUARD',
    role: 'STEALTH AIR SUPERIORITY',
    callsign: 'VANGUARD-1',
    mass: 4300,
    wingArea: 23.0,
    airDensity0: 1.225,
    maxDryThrust: 43000,
    afterburnerBoost: 1.58,
    baseDrag: 0.021,
    inducedDragFactor: 0.046,
    flapLiftBonus: 0.38,
    flapDragBonus: 0.032,
    gearDragBonus: 0.028,
    brakeDragBonus: 0.115,
    stallAoADeg: 17.5,
    maxLiftCoeff: 1.62,
    pitchAuthority: 1.78,
    rollAuthority: 2.55,
    yawAuthority: 0.78,
    dampingPitch: 4.2,
    dampingRoll: 4.7,
    dampingYaw: 3.3,
    maxSafeG: 8.5,
    fuelBurnDryPerSec: 0.19,
    fuelBurnABMultiplier: 2.55,
    hullScale: 1.0,
    gearHeight: 1.88,
    maxTouchdownFpm: 620,
    greaserFpm: 210,
    firmFpm: 390,
    wingtipOffsetL: [-6.45, 0.04, 1.85],
    wingtipOffsetR: [6.45, 0.04, 1.85],
  },
  {
    id: 'vx14',
    name: 'VX-14 KESTREL',
    role: 'CANARD DELTA INTERCEPTOR',
    callsign: 'KESTREL-2',
    mass: 3850,
    wingArea: 21.8,
    airDensity0: 1.225,
    maxDryThrust: 41000,
    afterburnerBoost: 1.62,
    baseDrag: 0.020,
    inducedDragFactor: 0.044,
    flapLiftBonus: 0.36,
    flapDragBonus: 0.030,
    gearDragBonus: 0.026,
    brakeDragBonus: 0.120,
    stallAoADeg: 19.5,
    maxLiftCoeff: 1.66,
    pitchAuthority: 2.08,
    rollAuthority: 2.92,
    yawAuthority: 0.85,
    dampingPitch: 4.4,
    dampingRoll: 5.0,
    dampingYaw: 3.4,
    maxSafeG: 9.2,
    fuelBurnDryPerSec: 0.22,
    fuelBurnABMultiplier: 2.70,
    hullScale: 0.94,
    gearHeight: 1.82,
    maxTouchdownFpm: 580,
    greaserFpm: 195,
    firmFpm: 365,
    wingtipOffsetL: [-6.15, -0.02, 2.35],
    wingtipOffsetR: [6.15, -0.02, 2.35],
  },
  {
    id: 'a12',
    name: 'A-12 IRONHAWK',
    role: 'TWIN-TURBINE STRIKER',
    callsign: 'IRONHAWK-3',
    mass: 5150,
    wingArea: 28.6,
    airDensity0: 1.225,
    maxDryThrust: 46500,
    afterburnerBoost: 1.38,
    baseDrag: 0.025,
    inducedDragFactor: 0.042,
    flapLiftBonus: 0.50,
    flapDragBonus: 0.038,
    gearDragBonus: 0.030,
    brakeDragBonus: 0.130,
    stallAoADeg: 18.5,
    maxLiftCoeff: 1.82,
    pitchAuthority: 1.52,
    rollAuthority: 2.02,
    yawAuthority: 0.74,
    dampingPitch: 4.5,
    dampingRoll: 4.8,
    dampingYaw: 3.5,
    maxSafeG: 7.5,
    fuelBurnDryPerSec: 0.14,
    fuelBurnABMultiplier: 2.05,
    hullScale: 1.38,
    gearHeight: 1.94,
    maxTouchdownFpm: 720,
    greaserFpm: 230,
    firmFpm: 440,
    wingtipOffsetL: [-7.35, 0.08, 0.75],
    wingtipOffsetR: [7.35, 0.08, 0.75],
  },
];

export function getAircraftSpec(id) {
  return AIRCRAFT_CATALOG.find((a) => a.id === id) ?? AIRCRAFT_CATALOG[0];
}

// Cohesive sunset naval battle sky palettes
export const ATMOSPHERE_PRESETS = {
  sunset: {
    name: 'Pacific Golden Dusk',
    sunDir: [0.92, 0.15, -0.36],
    sunColor: [1.0, 0.72, 0.40],
    skyZenith: [0.032, 0.078, 0.195],
    skyMid: [0.10, 0.21, 0.39],
    skyHorizon: [0.95, 0.52, 0.22],
    fogColor: [0.56, 0.38, 0.30],
    fogDensity: 0.000105,
    waterDeep: [0.008, 0.036, 0.082],
    waterShallow: [0.024, 0.115, 0.175],
    cloudTop: [1.05, 0.74, 0.46],
    cloudBottom: [0.16, 0.16, 0.24],
    sunGlow: 0.92,
  },
  battle: {
    name: 'Crimson Flak Dusk',
    sunDir: [0.88, 0.13, -0.46],
    sunColor: [1.0, 0.54, 0.26],
    skyZenith: [0.024, 0.048, 0.125],
    skyMid: [0.085, 0.135, 0.26],
    skyHorizon: [0.88, 0.36, 0.17],
    fogColor: [0.34, 0.22, 0.24],
    fogDensity: 0.000130,
    waterDeep: [0.008, 0.024, 0.058],
    waterShallow: [0.022, 0.092, 0.148],
    cloudTop: [0.96, 0.52, 0.34],
    cloudBottom: [0.11, 0.11, 0.18],
    sunGlow: 0.88,
  },
};

export const CAMERA_MODES = {
  CHASE: 'chase',
  COCKPIT: 'cockpit',
  ORBIT: 'orbit',
};
