// Kestrel Horizon — global configuration, world layout, aircraft constants, and visual palettes.

export const SIM_STEP = 1 / 60;
export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KNOTS = 1.94384;
export const MPS_TO_FPM = 196.8504;
export const METERS_TO_NM = 0.000539957;

export const WORLD = {
  size: 11200,
  halfSize: 5600,
  seaLevel: 0,
  gravity: 9.81,
  maxAltitude: 3200,
};

// Two handcrafted airfield strips smoothly graded into the procedural archipelago.
export const AIRFIELDS = [
  {
    id: 'kestrel',
    name: 'Kestrel Airfield',
    code: 'KSL',
    runwayLabel: '09',
    oppositeLabel: '27',
    // Center in world meters (X = East, Z = South, Y = Up)
    x: 0,
    z: 0,
    elevation: 15.0,
    headingDeg: 90, // Runway 09 points East (+X)
    length: 980,
    width: 52,
    islandRadiusX: 980,
    islandRadiusZ: 560,
  },
  {
    id: 'fjord-strip',
    name: 'Fjord Outpost',
    code: 'FJD',
    runwayLabel: '36',
    oppositeLabel: '18',
    x: 1950,
    z: -2450,
    elevation: 18.0,
    headingDeg: 0, // Runway 36 points North (-Z)
    length: 820,
    width: 46,
    islandRadiusX: 520,
    islandRadiusZ: 880,
  },
];

export const AIRCRAFT_SPEC = {
  mass: 4200, // kg
  wingArea: 22.5, // m^2
  airDensity0: 1.225, // kg/m^3
  maxDryThrust: 38500, // N
  afterburnerBoost: 1.48, // Multiplier at throttle 1.2
  baseDrag: 0.024,
  inducedDragFactor: 0.052,
  flapLiftBonus: 0.36,
  flapDragBonus: 0.032,
  gearDragBonus: 0.028,
  brakeDragBonus: 0.075,
  stallAoADeg: 16.5,
  maxLiftCoeff: 1.55,
  pitchAuthority: 1.65,
  rollAuthority: 2.35,
  yawAuthority: 0.72,
  dampingPitch: 3.6,
  dampingRoll: 4.1,
  dampingYaw: 2.9,
  maxSafeG: 7.5,
  fuelBurnDryPerSec: 0.24, // % per sec at 100% dry thrust
  fuelBurnABMultiplier: 2.75,
  gearHeight: 1.85,
  maxTouchdownFpm: 560,
  greaserFpm: 190,
  firmFpm: 360,
};

export const ATMOSPHERE_PRESETS = {
  golden: {
    name: 'Golden Hour',
    sunDir: [0.68, 0.27, -0.68],
    sunColor: [1.0, 0.87, 0.66],
    skyZenith: [0.09, 0.20, 0.41],
    skyMid: [0.22, 0.46, 0.72],
    skyHorizon: [0.95, 0.68, 0.42],
    fogColor: [0.80, 0.66, 0.54],
    fogDensity: 0.000145,
    ambientSky: [0.40, 0.52, 0.68],
    ambientGround: [0.22, 0.19, 0.16],
    waterDeep: [0.04, 0.14, 0.24],
    waterShallow: [0.08, 0.34, 0.42],
    cloudTop: [1.0, 0.94, 0.84],
    cloudBottom: [0.56, 0.49, 0.52],
    sunGlowStrength: 1.0,
    ambientIntensity: 0.54,
  },
  storm: {
    name: 'Fjord Storm Dusk',
    sunDir: [0.76, 0.15, -0.63],
    sunColor: [1.0, 0.64, 0.38],
    skyZenith: [0.05, 0.09, 0.20],
    skyMid: [0.14, 0.23, 0.37],
    skyHorizon: [0.76, 0.41, 0.27],
    fogColor: [0.36, 0.33, 0.39],
    fogDensity: 0.00021,
    ambientSky: [0.25, 0.32, 0.45],
    ambientGround: [0.13, 0.12, 0.15],
    waterDeep: [0.02, 0.08, 0.14],
    waterShallow: [0.06, 0.21, 0.27],
    cloudTop: [0.72, 0.58, 0.55],
    cloudBottom: [0.22, 0.24, 0.32],
    sunGlowStrength: 0.85,
    ambientIntensity: 0.42,
  },
};

export const CAMERA_MODES = {
  CHASE: 'chase',
  COCKPIT: 'cockpit',
  ORBIT: 'orbit',
};
