// Procedural Alpine Fjord Archipelago heightfield, runway grading, and biome coloring.

import { AIRFIELDS } from './config.js';
import { clamp, degToRad, fbm2D, lerp, ridgedNoise2D, smoothstep, v3Norm } from './math3d.js';

// Sculpted alpine mountain peaks & fjord peninsulas placed intentionally for dramatic sightlines.
const ALPINE_MASSIFS = [
  // Dramatic twin peaks framing the East-Northeast departure & ring corridor
  { x: 1620, z: -860, rx: 980, rz: 780, height: 640, sharp: 1.48 },
  { x: 1580, z: 960, rx: 1060, rz: 860, height: 590, sharp: 1.40 },
  // Grand Northern Fjord Spire & Canyon Walls (framing Storm Recon canyon!)
  { x: 3180, z: -1650, rx: 1080, rz: 960, height: 740, sharp: 1.55 },
  { x: 1680, z: -1580, rx: 720, rz: 660, height: 520, sharp: 1.52 },
  { x: 480, z: -2680, rx: 1120, rz: 920, height: 650, sharp: 1.42 },
  // Western glacial ridges behind Kestrel Airfield
  { x: -2450, z: -1350, rx: 1300, rz: 1000, height: 670, sharp: 1.38 },
  { x: -2350, z: 1480, rx: 1240, rz: 980, height: 600, sharp: 1.38 },
  // Southern Archipelago Lighthouse Ridge & Sea Stacks
  { x: -450, z: 2250, rx: 1050, rz: 820, height: 510, sharp: 1.42 },
  { x: 2950, z: 2150, rx: 1150, rz: 940, height: 650, sharp: 1.52 },
  // Distant Horizon Sentinel Peaks (strong multi-layered silhouette depth!)
  { x: 4250, z: -220, rx: 1320, rz: 1380, height: 780, sharp: 1.48 },
  { x: -3900, z: -220, rx: 1280, rz: 1260, height: 690, sharp: 1.38 },
  { x: 1650, z: -4100, rx: 1450, rz: 1100, height: 760, sharp: 1.42 },
];

export function toRunwayLocal(x, z, field) {
  const rad = degToRad(field.headingDeg);
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const rx = Math.cos(rad);
  const rz = Math.sin(rad);
  const dx = x - field.x;
  const dz = z - field.z;
  return {
    along: dx * fx + dz * fz,
    across: dx * rx + dz * rz,
  };
}

export function isOnRunway(x, z, margin = 4) {
  for (let i = 0; i < AIRFIELDS.length; i++) {
    const f = AIRFIELDS[i];
    const loc = toRunwayLocal(x, z, f);
    if (
      Math.abs(loc.along) <= f.length * 0.5 + margin &&
      Math.abs(loc.across) <= f.width * 0.5 + margin
    ) {
      return { airfield: f, along: loc.along, across: loc.across };
    }
  }
  return null;
}

export function sampleTerrainHeight(x, z) {
  let h = -38;

  const macro = fbm2D(x * 0.00030 + 11.3, z * 0.00030 - 7.1, 4);
  const ridges = ridgedNoise2D(x * 0.00085 - 4.2, z * 0.00085 + 9.4, 5);
  const crags = ridgedNoise2D(x * 0.0021 + 2.7, z * 0.0021 - 5.3, 3);
  const detail = fbm2D(x * 0.0032 + 3.1, z * 0.0032 - 2.7, 3);

  // Add dramatic faceted alpine massifs with arête ridges
  for (let i = 0; i < ALPINE_MASSIFS.length; i++) {
    const m = ALPINE_MASSIFS[i];
    const dx = (x - m.x) / m.rx;
    const dz = (z - m.z) / m.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 2.3) {
      const falloff = Math.exp(-d2 * 1.48);
      const peakShape = Math.pow(falloff, m.sharp) * m.height;
      const ridgeProfile = 0.44 + 0.62 * ridges + 0.24 * crags;
      const elevation = ridgeProfile * peakShape + (detail - 0.5) * 42 * falloff;
      h = Math.max(h, elevation - 26);
    }
  }

  // Outer archipelago perimeter peaks for layered alpine horizon
  const edgeDist = Math.hypot(x, z);
  const outerRing = smoothstep(2700, 4900, edgeDist);
  const bgIsland = (macro * 0.45 + ridges * 0.55 - 0.48) * 380 * (0.36 + 0.88 * outerRing);
  if (bgIsland > 0) {
    h = Math.max(h, bgIsland - 18);
  }

  // Carve a deep dramatic fjord canyon channel along the Storm Recon corridor (x ~ 2420, z ~ -600..-2000)
  const canyonDist = Math.abs((x - 2460) * 0.94 + (z + 1280) * 0.34);
  const canyonSpan = smoothstep(1450, 320, Math.hypot(x - 2460, z + 1280));
  if (canyonSpan > 0.01) {
    const cut = (1 - smoothstep(130, 390, canyonDist)) * canyonSpan;
    h = lerp(h, -18, cut * 0.94);
  }

  // Smoothly build and grade each airfield island plateau
  for (let i = 0; i < AIRFIELDS.length; i++) {
    const f = AIRFIELDS[i];
    const loc = toRunwayLocal(x, z, f);
    const ex = loc.along / f.islandRadiusX;
    const ez = loc.across / f.islandRadiusZ;
    const ed = Math.hypot(ex, ez);

    if (ed < 1.35) {
      const coastNoise = (detail - 0.5) * 0.14;
      const islandMask = 1 - smoothstep(0.68 + coastNoise, 1.18 + coastNoise, ed);
      const shelfHeight = f.elevation - 2 + (detail - 0.5) * 7.5;
      h = lerp(h, Math.max(h, shelfHeight), islandMask);
    }

    // Flat graded airfield apron + runway pad
    const padAlong = Math.max(0, Math.abs(loc.along) - (f.length * 0.5 + 115));
    const padAcross = Math.max(0, Math.abs(loc.across) - (f.width * 0.5 + 95));
    const padDist = Math.hypot(padAlong, padAcross);
    if (padDist < 220) {
      const flatBlend = 1 - smoothstep(0, 210, padDist);
      h = lerp(h, f.elevation, flatBlend);
    }

    // Keep approach funnels clear of tall terrain directly off runway thresholds
    const funnelAlong = Math.abs(loc.along) - f.length * 0.5;
    if (funnelAlong > 0 && funnelAlong < 1450) {
      const funnelWidth = 175 + funnelAlong * 0.24;
      if (Math.abs(loc.across) < funnelWidth) {
        const acrossFactor = 1 - smoothstep(funnelWidth * 0.45, funnelWidth, Math.abs(loc.across));
        const alongFactor = 1 - smoothstep(950, 1450, funnelAlong);
        const maxAllowed = f.elevation + 22 + funnelAlong * 0.06;
        if (h > maxAllowed) {
          h = lerp(h, maxAllowed, acrossFactor * alongFactor);
        }
      }
    }
  }

  return h;
}

export function sampleTerrainNormal(x, z) {
  const eps = 5.5;
  const hL = sampleTerrainHeight(x - eps, z);
  const hR = sampleTerrainHeight(x + eps, z);
  const hD = sampleTerrainHeight(x, z - eps);
  const hU = sampleTerrainHeight(x, z + eps);
  return v3Norm([hL - hR, 2 * eps, hD - hU]);
}

export function sampleTerrainColor(x, z, h, normal) {
  const slope = 1 - clamp(normal[1], 0, 1);
  const n = fbm2D(x * 0.0045, z * 0.0045, 2);
  const crag = ridgedNoise2D(x * 0.003, z * 0.003, 2);

  // Airfield meadow turf around runways
  for (let i = 0; i < AIRFIELDS.length; i++) {
    const f = AIRFIELDS[i];
    const loc = toRunwayLocal(x, z, f);
    if (Math.abs(loc.along) < f.length * 0.5 + 145 && Math.abs(loc.across) < f.width * 0.5 + 125) {
      const turfVar = 0.88 + n * 0.22;
      return [0.22 * turfVar, 0.35 * turfVar, 0.17 * turfVar];
    }
  }

  // Coastal shoal & shingle beach
  if (h < 2.6) {
    const t = smoothstep(-7, 2.6, h);
    return [lerp(0.11, 0.50, t), lerp(0.20, 0.46, t), lerp(0.24, 0.36, t)];
  }

  // Exposed Nordic slate / granite cliffs
  const cliffBlend = smoothstep(0.16, 0.40, slope);

  let r, g, b;
  if (h < 140) {
    const t = smoothstep(4, 140, h);
    r = lerp(0.16, 0.13, t);
    g = lerp(0.31, 0.24, t);
    b = lerp(0.14, 0.14, t);
  } else if (h < 265) {
    const t = smoothstep(140, 265, h);
    r = lerp(0.13, 0.32, t);
    g = lerp(0.24, 0.30, t);
    b = lerp(0.14, 0.26, t);
  } else {
    const t = smoothstep(265, 390, h);
    r = lerp(0.32, 0.86, t);
    g = lerp(0.30, 0.89, t);
    b = lerp(0.26, 0.94, t);
  }

  // Sunlit snowpack clinging to ridges and upper bowls
  const snowLine = 260 + (n - 0.5) * 60 + slope * 155 - crag * 28;
  const snowBlend = smoothstep(snowLine - 32, snowLine + 40, h);

  const rockR = 0.24 + crag * 0.11;
  const rockG = 0.26 + crag * 0.11;
  const rockB = 0.30 + crag * 0.12;

  r = lerp(r, rockR, cliffBlend * 0.88);
  g = lerp(g, rockG, cliffBlend * 0.88);
  b = lerp(b, rockB, cliffBlend * 0.88);

  r = lerp(r, 0.93, snowBlend);
  g = lerp(g, 0.95, snowBlend);
  b = lerp(b, 0.98, snowBlend);

  const micro = 0.90 + n * 0.20;
  return [clamp(r * micro, 0, 1), clamp(g * micro, 0, 1), clamp(b * micro, 0, 1)];
}
