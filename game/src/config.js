export const SIM_STEP = 1 / 60, METERS_TO_FEET = 3.28084, MPS_TO_KNOTS = 1.94384, MPS_TO_FPM = 196.8504, METERS_TO_NM = 539957e-9;
export const WORLD = { halfSize: 9500, seaLevel: 0, gravity: 9.81, maxAltitude: 3600 };

const obj = (k, r) => Object.fromEntries(k.split(' ').map((x, i) => [x, r[i]]));
const list = (k, a) => a.map((r) => obj(k, r));

export const FRIENDLY_CARRIER = obj('id name code runwayLabel x z elevation headingDeg length width', ['cvn-09', 'CVN-09 VANGUARD', 'CVN-09', '09', 0, 0, 21, 90, 340, 72]);
export const ENEMY_CARRIER = obj('id name code x z elevation headingDeg length width maxHp', ['cv-77', 'CV-77 KRAKEN', 'CV-77', 3150, -240, 20, 265, 325, 68, 320]);
export const FRIENDLY_ESCORTS = [['ddg-14', 'DDG-14 VALKYRIE', 240, -310], ['ddg-22', 'DDG-22 TRIDENT', -120, 330]]
  .map(([id, name, x, z]) => ({ id, name, x, z, headingDeg: 90, length: 155, width: 22 }));
export const ENEMY_ESCORTS = [['cg-41', 'CG-41 BASTION', 2740, -560, 268], ['cg-44', 'CG-44 SCORPION', 2780, 160, 262]]
  .map(([id, name, x, z, headingDeg]) => ({ id, name, x, z, headingDeg, length: 165, width: 24, maxHp: 140 }));

export const ARCHIPELAGO_ISLANDS = list('id name x z rx rz peakY rot seed', [
  ['north-ridge', 'KESTREL RIDGE', 1850, -1320, 760, 480, 365, .25, 1.7],
  ['south-citadel', 'BASALT CITADEL', 2250, 1180, 820, 520, 390, -.32, 3.4],
  ['east-caldera', 'CALDERA SPIRE', 4650, -180, 1050, 780, 520, 1.1, 5.1],
  ['west-headland', 'WEST HEADLAND', -1450, -1150, 680, 440, 295, .4, 7.3],
  ['harbor-stack', 'BEACON STACK', 1380, -920, 520, 360, 255, -.2, 9.2],
]);
export const RADAR_GARRISONS = list('id name x z maxHp', [
  ['sam-alpha', 'RADAR SITE ALPHA', 1680, -980, 90],
  ['sam-bravo', 'SAM BATTERY BRAVO', 3820, -260, 100],
  ['sam-charlie', 'COASTAL RADAR CHARLIE', 2040, 820, 90],
]);
export const WEAPONS = obj(
  'cannonAmmoMax cannonFireInterval cannonSpeed cannonDamage cannonRange missileAmmoMax missileCooldown missileSpeed missileTurnRate missileDamage missileLockRange missileLockConeDeg missileLockTime',
  [600, .068, 760, 14, 1950, 8, .65, 390, 4.8, 95, 3400, 24, .45],
);

const JK = 'id name role callsign mass wingArea maxDryThrust afterburnerBoost baseDrag inducedDragFactor flapLiftBonus flapDragBonus gearDragBonus brakeDragBonus stallAoADeg maxLiftCoeff pitchAuthority rollAuthority yawAuthority dampingPitch dampingRoll dampingYaw maxSafeG fuelBurnDryPerSec fuelBurnABMultiplier hullScale gearHeight maxTouchdownFpm greaserFpm firmFpm';
export const AIRCRAFT_CATALOG = [
  ['yf29', 'YF-29 VANGUARD', 'STEALTH FLEET INTERCEPTOR', 'VANGUARD-1', 4300, 23, 43e3, 1.58, .021, .046, .38, .032, .028, .115, 17.5, 1.62, 1.78, 2.55, .78, 4.2, 4.7, 3.3, 8.5, .19, 2.55, 1, 1.88, 620, 210, 390, 6.45, .04, 1.85],
  ['vx14', 'VX-14 KESTREL', 'FORWARD-SWEPT DOGFIGHTER', 'KESTREL-2', 3850, 21.8, 41e3, 1.62, .02, .044, .36, .03, .026, .12, 19.5, 1.66, 2.08, 2.92, .85, 4.4, 5, 3.4, 9.2, .22, 2.7, .94, 1.82, 580, 195, 365, 6.15, -.02, 2.35],
  ['fa19', 'FA-19 IRONHAWK', 'HEAVY NAVAL STRIKE JET', 'IRONHAWK-3', 5150, 28.6, 46500, 1.38, .025, .042, .5, .038, .03, .13, 18.5, 1.82, 1.52, 2.02, .74, 4.5, 4.8, 3.5, 7.5, .14, 2.05, 1.38, 1.94, 720, 230, 440, 7.35, .08, .75],
].map((r) => ({ ...obj(JK, r), airDensity0: 1.225, wingtipOffsetL: [-r[30], r[31], r[32]], wingtipOffsetR: r.slice(30) }));

export const getAircraftSpec = (id) => AIRCRAFT_CATALOG.find((a) => a.id === ({ kf21: 'yf29', a12: 'fa19' }[id] ?? id)) ?? AIRCRAFT_CATALOG[0];

const [sunset, battle] = list('name sunDir sunColor skyZenith skyMid skyHorizon fogColor fogDensity waterDeep waterShallow cloudTop cloudBottom sunGlow', [
  ['Pacific Golden Dusk', [.92, .15, -.36], [1, .72, .4], [.032, .078, .195], [.1, .21, .39], [.95, .52, .22], [.56, .38, .3], 105e-6, [.008, .036, .082], [.024, .115, .175], [1.05, .74, .46], [.16, .16, .24], .92],
  ['Crimson Flak Dusk', [.88, .13, -.46], [1, .54, .26], [.024, .048, .125], [.085, .135, .26], [.88, .36, .17], [.34, .22, .24], 13e-5, [.008, .024, .058], [.022, .092, .148], [.96, .52, .34], [.11, .11, .18], .88],
]);
export const ATMOSPHERE_PRESETS = { sunset, battle }, CAMERA_MODES = { CHASE: 'chase', COCKPIT: 'cockpit', ORBIT: 'orbit' };
