// Kestrel Horizon V4 — Rayleigh/Mie Sunset Sky Dome, Volumetric FBM Flak/Fire/Smoke Puffs,
// Mach Shock-Diamond Afterburner Plumes, LERX + Prandtl-Glauert Vapor Mist & Smoke Ribbon Shaders.
// 100% offline static ES module using pure Three.js ShaderMaterial.

import * as THREE from '../vendor/three.module.min.js';

function setVec3FromInput(target, input) {
  if (!input) return;
  if (Array.isArray(input)) {
    target.set(input[0] ?? 0, input[1] ?? 0, input[2] ?? 0);
  } else if (typeof input.x === 'number') {
    target.set(input.x, input.y, input.z);
  }
}

function setColorFromInput(target, input) {
  if (input === undefined || input === null) return;
  if (Array.isArray(input)) {
    target.setRGB(input[0] ?? 0, input[1] ?? 0, input[2] ?? 0);
  } else if (input.isColor) {
    target.copy(input);
  } else if (typeof input === 'number' || typeof input === 'string') {
    target.set(input);
  }
}

// Shared azimuthal horizon atmospheric scattering formula — identical to oceanShader.js at dir.y == 0
const HORIZON_SCATTERING_GLSL = /* glsl */ `
vec3 computeHorizonScattering(
  vec3 viewDirHoriz,
  vec3 sunDir,
  vec3 sunColor,
  vec3 skyHorizon,
  vec3 skyMid,
  vec3 skyZenith,
  float sunGlow
) {
  vec3 sunD = normalize(sunDir);
  vec3 hDir = normalize(vec3(viewDirHoriz.x, 0.0, viewDirHoriz.z));
  vec3 sunHoriz = normalize(vec3(sunD.x, 0.0, sunD.z) + vec3(1e-5, 0.0, 0.0));
  float sunAz = clamp(dot(hDir, sunHoriz), -1.0, 1.0);
  float sunForward = sunAz * 0.5 + 0.5;

  // Dusty slate-violet anti-solar horizon blending into rich saturated golden-amber solar azimuth
  vec3 antiSunHorizon = mix(skyMid * 0.72, skyHorizon * 0.36 + skyZenith * 0.64, 0.54);
  vec3 baseHoriz = mix(antiSunHorizon, skyHorizon * 0.88, pow(max(sunForward, 1e-4), 1.45));

  // Controlled Henyey-Greenstein Mie forward scattering right at the horizon (kept below 1.05 RGB to prevent pale beige!)
  float cosTheta = max(dot(hDir, sunD), 0.0);
  float g1 = 0.78;
  float mieBroad = (1.0 - g1 * g1) / pow(max(1.0 + g1 * g1 - 2.0 * g1 * cosTheta, 0.06), 1.5);
  float horizScatter = clamp(mieBroad * 0.026, 0.0, 0.46) * sunGlow;

  vec3 warmBand = skyHorizon * (0.06 + 0.09 * pow(max(sunForward, 1e-4), 2.2));
  return baseHoriz + warmBand + sunColor * horizScatter;
}
`;

// ============================================================================
// 1. Rayleigh + Henyey-Greenstein Mie Sky Dome & Two-Layer Volumetric Cloud Deck
// ============================================================================

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCloudTop;
uniform vec3 uCloudBottom;
uniform float uSunGlow;
uniform float uTime;

varying vec3 vDir;

${HORIZON_SCATTERING_GLSL}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm5(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    s += a * noise2(p);
    p = rot * p * 2.03 + vec2(1.9, 7.3);
    a *= 0.5;
  }
  return s;
}

float billowNoise(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
  for (int i = 0; i < 4; i++) {
    float n = noise2(p);
    float b = 1.0 - abs(n * 2.0 - 1.0);
    s += a * b;
    p = rot * p * 2.07 + vec2(4.1, -3.7);
    a *= 0.48;
  }
  return s;
}

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.008), 1.5));
}

float sampleCumulusDensity(vec2 uv) {
  float macro = fbm5(uv * 1.18);
  float billow = billowNoise(uv * 2.35 + vec2(macro * 0.45, -macro * 0.35));
  float fine = fbm5(uv * 4.8 + vec2(6.4, -2.8));
  float combined = macro * 0.54 + billow * 0.32 + fine * 0.14;
  return smoothstep(0.40, 0.73, combined);
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 sunD = normalize(uSunDir);
  float elev = clamp(dir.y, 0.0, 1.0);

  vec3 horizDir = normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5, 0.0, 0.0));
  vec3 sunHoriz = normalize(vec3(sunD.x, 0.0, sunD.z) + vec3(1e-5, 0.0, 0.0));
  float sunForward = clamp(dot(horizDir, sunHoriz), -1.0, 1.0) * 0.5 + 0.5;

  // Exact shared azimuthal horizon base (matches oceanShader.js at dir.y == 0)
  vec3 horizCol = computeHorizonScattering(horizDir, sunD, uSunColor, uSkyHorizon, uSkyMid, uSkyZenith, uSunGlow);

  // Rayleigh vertical gradient: warm apricot-tinted mid-sky toward sun, dusty cobalt-slate opposite sun
  vec3 midAntiSun = mix(uSkyMid * 0.88, uSkyZenith * 1.15, 0.35);
  vec3 midSunSide = mix(uSkyMid, uSkyHorizon * 0.62 + uSkyMid * 0.54, 0.48);
  vec3 midCol = mix(midAntiSun, midSunSide, pow(max(sunForward, 1e-4), 1.6));

  vec3 sky = mix(horizCol, midCol, smoothstep(0.0, 0.23, elev));
  sky = mix(sky, uSkyZenith, smoothstep(0.18, 0.78, elev));

  // Controlled dual-lobe Henyey-Greenstein Mie scattering (rich golden dusk without chalky white blowout!)
  float sunDot = max(dot(dir, sunD), 0.0);
  float elevGate = smoothstep(0.0, 0.055, elev);
  float mieBroadDir = clamp(hgPhase(sunDot, 0.78) * 0.30, 0.0, 0.82);
  float mieBroadHor = clamp(hgPhase(max(dot(horizDir, sunD), 0.0), 0.78) * 0.30, 0.0, 0.82);
  float mieCorona = clamp(hgPhase(sunDot, 0.96) * 0.052, 0.0, 1.15);

  // Compact realistic solar disk (~0.55 deg angular radius)
  float sunDisk = smoothstep(0.99978, 0.99993, sunDot) * 2.0;

  float extraMie = max(0.0, mieBroadDir - mieBroadHor * (1.0 - elevGate)) * 0.56;
  sky += uSunColor * (extraMie + mieCorona * elevGate) * uSunGlow * 0.86;
  sky += mix(uSunColor, vec3(1.0, 0.95, 0.84), 0.52) * sunDisk * elevGate;

  // Two-layer volumetric-feel cloud deck above the horizon
  if (dir.y > 0.014) {
    vec2 wind = vec2(uTime * 0.0028, -uTime * 0.0014);

    // Layer 2 (Rendered first, behind low deck): High twilight cirrus streaks
    vec2 cirrusUv = dir.xz / (dir.y + 0.24) * 1.15 + wind * 0.55;
    // Stretch cirrus along cross-wind axis with subtle domain warp
    vec2 cStretch = vec2(cirrusUv.x * 1.85 + cirrusUv.y * 0.55, cirrusUv.y * 0.42 - cirrusUv.x * 0.18);
    float cWarp = fbm5(cStretch * 0.85);
    float cirrusRaw = fbm5(cStretch * 1.9 + vec2(cWarp * 0.8, -cWarp * 0.4));
    float cirrusMask = smoothstep(0.56, 0.84, cirrusRaw) * smoothstep(0.02, 0.16, dir.y) * smoothstep(0.95, 0.35, dir.y);
    vec3 cirrusCol = mix(uCloudTop * 0.88, uSunColor * 1.05, 0.35 + 0.35 * pow(sunForward, 2.0));
    sky = mix(sky, cirrusCol, cirrusMask * 0.36);

    // Layer 1: Low marine cumulus / stratocumulus with 3-step directional sun self-shadowing
    vec2 lowUv = dir.xz / (dir.y + 0.135) * 0.78 + wind;
    float density = sampleCumulusDensity(lowUv);

    if (density > 0.004) {
      vec2 sunStepDir = sunD.xz / max(sunD.y + 0.28, 0.28);
      float d1 = sampleCumulusDensity(lowUv + sunStepDir * 0.055);
      float d2 = sampleCumulusDensity(lowUv + sunStepDir * 0.135);
      float d3 = sampleCumulusDensity(lowUv + sunStepDir * 0.245);

      float shadowDepth = d1 * 0.52 + d2 * 0.36 + d3 * 0.28;
      float directTrans = exp(-shadowDepth * 2.15);
      float powder = 1.0 - 0.62 * exp(-density * 3.4);
      float lit = clamp(directTrans * powder * 1.30 + 0.08, 0.0, 1.0);

      // Golden Henyey-Greenstein silver-lining rims on sunlit cloud fringes
      float silverPhase = clamp(hgPhase(sunDot, 0.80) * 0.52, 0.0, 1.25);
      float edgeRim = smoothstep(0.05, 0.45, density) * (1.0 - smoothstep(0.45, 0.92, density));
      float silverLining = silverPhase * (0.42 + 0.92 * edgeRim) * (0.35 + 0.65 * directTrans) * uSunGlow;

      // Warm dusk horizon bounce under-lighting on sculpted cloud bellies
      float underBounce = (1.0 - lit) * smoothstep(0.42, 0.04, dir.y) * (0.24 + 0.36 * pow(max(sunForward, 1e-4), 1.6));
      vec3 baseCloud = mix(uCloudBottom, uCloudTop, lit);
      vec3 cloudCol = baseCloud + uSkyHorizon * underBounce * 0.32 + uSunColor * silverLining * 0.56;

      // Smooth aerial perspective blend into horizon haze while keeping dramatic low dusk clouds visible
      float lowHorizonFade = smoothstep(0.012, 0.095, dir.y) * smoothstep(0.95, 0.45, dir.y);
      float hazeAtten = smoothstep(0.012, 0.155, dir.y);
      cloudCol = mix(horizCol, cloudCol, hazeAtten);

      sky = mix(sky, cloudCol, density * lowHorizonFade * 0.95);
    }
  }

  // Below horizon: smooth downward fade from exact horizCol (used by PMREM reflections)
  if (dir.y < 0.0) {
    sky = mix(horizCol, uSkyZenith * 0.24, smoothstep(0.0, -0.26, dir.y));
  }

  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function buildSkyDome() {
  const geo = new THREE.SphereGeometry(16500, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.84, 0.19, -0.51).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
      uSkyZenith: { value: new THREE.Color(0.06, 0.13, 0.28) },
      uSkyMid: { value: new THREE.Color(0.16, 0.30, 0.50) },
      uSkyHorizon: { value: new THREE.Color(0.96, 0.56, 0.30) },
      uCloudTop: { value: new THREE.Color(1.0, 0.84, 0.66) },
      uCloudBottom: { value: new THREE.Color(0.28, 0.24, 0.33) },
      uSunGlow: { value: 1.15 },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.uniforms = mat.uniforms;
  return mesh;
}

// ============================================================================
// 2. Volumetric FBM Flak / Fire / Billowing Smoke Puffs (Camera-Facing Billboard)
// ============================================================================

let sharedUnitQuadGeo = null;
function getSharedUnitQuadGeo() {
  if (!sharedUnitQuadGeo) {
    sharedUnitQuadGeo = new THREE.PlaneGeometry(1, 1);
  }
  return sharedUnitQuadGeo;
}

const PUFF_VERTEX_SHADER = /* glsl */ `
uniform float uRotation;
uniform float uScale;
uniform vec3 uSunDir;

varying vec2 vUv;
varying vec3 vViewSunDir;

void main() {
  vUv = uv;

  // Extract camera right/up basis vectors directly from viewMatrix for crisp 3D billboarding
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  float c = cos(uRotation);
  float s = sin(uRotation);
  vec2 rotPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * uScale;

  vec3 centerWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 worldPos = centerWorld + camRight * rotPos.x + camUp * rotPos.y;

  vViewSunDir = normalize((viewMatrix * vec4(normalize(uSunDir), 0.0)).xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const PUFF_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uHeat;
uniform float uOpacity;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSmokeColor;

varying vec2 vUv;
varying vec3 vViewSunDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.06 + vec2(2.3, 5.7);
    a *= 0.5;
  }
  return s;
}

vec3 blackbodyRamp(float t) {
  // 0.0 -> dark ember, 0.35 -> deep crimson, 0.70 -> roaring orange 1900K, 1.15 -> white-hot 3600K
  vec3 c0 = vec3(0.04, 0.01, 0.005);
  vec3 c1 = vec3(0.95, 0.09, 0.015);
  vec3 c2 = vec3(2.45, 0.68, 0.07);
  vec3 c3 = vec3(4.60, 3.45, 2.05);

  vec3 col = mix(c0, c1, smoothstep(0.0, 0.32, t));
  col = mix(col, c2, smoothstep(0.28, 0.68, t));
  col = mix(col, c3, smoothstep(0.64, 1.12, t));
  return col;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  // Per-puff unique domain offset & gentle turbulent billowing motion
  vec2 seedOff = vec2(fract(uSeed * 17.31) * 29.0, fract(uSeed * 43.17) * 29.0);
  vec2 anim = vec2(uTime * 0.14, -uTime * 0.24);
  vec2 uvN = p * 2.15 + seedOff + anim;

  // 4-octave rotated animated FBM + finite-difference gradient for volumetric cauliflower surface
  float n = fbm4(uvN);
  float eps = 0.045;
  float nx = fbm4(uvN + vec2(eps, 0.0));
  float ny = fbm4(uvN + vec2(0.0, eps));
  vec2 fbmGrad = vec2(nx - n, ny - n) / eps;

  // Second fine turbulence field for incandescent crevices & jagged edge breakup
  float nFine = fbm4(p * 4.2 - seedOff * 0.7 + vec2(-uTime * 0.22, -uTime * 0.38));
  float nMix = n * 0.74 + nFine * 0.26;

  // Crisp ragged cauliflower silhouette erosion (zero blurry ink-blot look)
  float edgeMetric = r + (1.0 - nMix) * 0.54;
  float alpha = smoothstep(0.96, 0.34, edgeMetric) * uOpacity;
  if (alpha < 0.006) discard;

  // Pseudo-3D volumetric normal from dome curvature + FBM gradient
  float domeZ = sqrt(max(0.06, 1.0 - min(dot(p, p), 0.94)));
  vec3 nrm = normalize(vec3(p.x, p.y, domeZ) + vec3(fbmGrad * 0.55, 0.0));
  vec3 sunV = normalize(vViewSunDir);

  // Wrapped sunset diffuse lighting + deep smoky slate underside
  float ndl = clamp(dot(nrm, sunV) * 0.58 + 0.42, 0.0, 1.0);
  float topBias = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 shadowCol = uSmokeColor * vec3(0.42, 0.46, 0.62);
  vec3 litCol = uSmokeColor * 1.48 + uSunColor * (0.24 * pow(max(ndl, 1e-4), 1.35) + 0.08 * topBias);

  // Beer-Lambert thin-edge translucent golden/amber sunset rim
  float thinEdge = smoothstep(0.36, 0.84, edgeMetric) * (1.0 - smoothstep(0.84, 0.97, edgeMetric));
  float rimDir = pow(clamp(dot(normalize(vec3(p, 0.28)), sunV) * 0.5 + 0.5, 1e-4, 1.0), 1.8);
  vec3 smokeCol = mix(shadowCol, litCol, ndl * (0.65 + 0.35 * n));
  smokeCol += uSunColor * thinEdge * (0.14 + 0.46 * rimDir);

  // Internal incandescent blackbody detonation core confined to inner 35-45% crevices
  // so outer 55% stays crisp, dark, ragged charcoal-slate cauliflower flak/ship smoke!
  float heat = clamp(uHeat, 0.0, 1.0);
  if (heat > 0.005) {
    float radialCore = smoothstep(0.50, 0.04, r + (1.0 - nFine) * 0.30);
    float crevice = smoothstep(0.28, 0.78, nFine * 0.64 + (1.0 - n) * 0.56);
    float temp = clamp(radialCore * (0.58 + 0.95 * crevice) * heat * 1.42, 0.0, 1.25);
    vec3 fireCol = blackbodyRamp(temp);

    // Compact warm orange bounce illumination onto immediate inner smoke billow walls
    float innerBounce = smoothstep(0.68, 0.14, r) * heat * (0.45 + 0.55 * (1.0 - n));
    smokeCol += vec3(1.15, 0.34, 0.05) * innerBounce * 0.48;

    float coreBlend = clamp(smoothstep(0.10, 0.58, temp), 0.0, 1.0);
    smokeCol = mix(smokeCol, fireCol, coreBlend);
    alpha = clamp(max(alpha, radialCore * heat * 0.95 * uOpacity), 0.0, 1.0);
  }

  gl_FragColor = vec4(smokeCol, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createVolumetricPuffMesh(seed = 0) {
  const uniforms = {
    uTime: { value: 0 },
    uSeed: { value: seed },
    uHeat: { value: 0 },
    uOpacity: { value: 0.85 },
    uRotation: { value: seed * 2.39996 },
    uScale: { value: 12.0 },
    uSunDir: { value: new THREE.Vector3(0.84, 0.19, -0.51).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
    uSmokeColor: { value: new THREE.Color(0.13, 0.14, 0.17) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PUFF_VERTEX_SHADER,
    fragmentShader: PUFF_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(getSharedUnitQuadGeo(), mat);
  mesh.frustumCulled = false;
  mesh.userData.uniforms = uniforms;
  return mesh;
}

export function updateVolumetricPuff(mesh, opts = {}) {
  if (!mesh || !opts) return;
  const u = mesh.userData?.uniforms ?? mesh.material?.uniforms;
  if (!u) return;

  if (opts.position) {
    setVec3FromInput(mesh.position, opts.position);
  }
  if (typeof opts.scale === 'number') {
    u.uScale.value = opts.scale;
  }
  if (typeof opts.rotation === 'number') {
    u.uRotation.value = opts.rotation;
  }
  if (typeof opts.time === 'number') {
    u.uTime.value = opts.time;
  }
  if (typeof opts.seed === 'number') {
    u.uSeed.value = opts.seed;
  }
  if (typeof opts.heat === 'number') {
    u.uHeat.value = opts.heat;
  }
  if (typeof opts.opacity === 'number') {
    u.uOpacity.value = opts.opacity;
  }
  if (opts.sunDir) {
    setVec3FromInput(u.uSunDir.value, opts.sunDir);
    u.uSunDir.value.normalize();
  }
  if (opts.sunColor !== undefined) {
    setColorFromInput(u.uSunColor.value, opts.sunColor);
  }
  if (opts.smokeColor !== undefined) {
    setColorFromInput(u.uSmokeColor.value, opts.smokeColor);
  }
  if (opts.visible !== undefined) {
    mesh.visible = Boolean(opts.visible);
  }
}

// ============================================================================
// 3. Mach Shock-Diamond Volumetric Afterburner Plume Group + Dynamic Tail Light
// ============================================================================

const PLUME_SHELL_VERTEX_SHADER = /* glsl */ `
uniform float uLength;
uniform float uTime;
uniform float uIntensity;

varying float vAxial;
varying float vAngle;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  // Position Z runs from 0.0 (nozzle throat) to uLength (exhaust tail)
  vAxial = clamp(position.z / max(uLength, 0.001), 0.0, 1.0);
  vAngle = atan(position.y, position.x);

  // Subtle high-frequency radial Mach-diamond breathing along exhaust stream
  float pulse = 1.0 + 0.055 * sin(vAxial * 31.4 - uTime * 14.0) * (1.0 - vAxial) * uIntensity;
  vec3 pos = vec3(position.xy * pulse, position.z);

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);

  gl_Position = projectionMatrix * mvPos;
}
`;

const PLUME_SHELL_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uAfterburner;
uniform float uLayer; // 0.0 = outer golden-orange shear shell, 1.0 = inner violet-blue plasma core

varying float vAxial;
varying float vAngle;
varying vec3 vViewNormal;
varying vec3 vViewDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  // View-normal Fresnel edge softening with rear-quarter floor so chase view shows vivid Mach shock diamonds!
  float facing = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
  float edgeSoft = mix(0.36, 1.0, pow(clamp(facing, 1e-4, 1.0), mix(1.05, 0.78, uLayer)));

  // Fast supersonic jet exhaust shimmer
  float shimmer = 0.84 + 0.32 * noise2(vec2(vAngle * 2.5, vAxial * 9.0 - uTime * 22.0));
  float fineFlicker = 0.90 + 0.20 * noise2(vec2(vAngle * 5.0 + 3.1, vAxial * 22.0 - uTime * 36.0));

  // 5 crisp distinct glowing Mach shock diamonds marching down the plume (sharp gaps between rings!)
  float shock = pow(max(sin(vAxial * 31.4 - uTime * 14.0), 0.0), 8.0) * (1.0 - vAxial * 0.82);
  float shockMask = smoothstep(0.02, 0.09, vAxial) * shock * (0.35 + 1.20 * uAfterburner);

  // Smooth axial envelope (rich orange-amber throat -> translucent sapphire-blue plasma tail)
  float throatGlow = exp(-vAxial * 12.5);
  float axialFade = pow(max(1.0 - vAxial, 1e-4), mix(1.25, 1.02, uLayer)) * smoothstep(0.0, 0.025, vAxial + 0.015);

  vec3 throatCol = vec3(1.55, 0.54, 0.09);
  vec3 outerShearCol = vec3(1.18, 0.34, 0.04);
  vec3 innerIonCol = vec3(0.14, 0.44, 1.35);
  vec3 diamondCol = mix(vec3(1.30, 0.65, 0.18), vec3(0.55, 0.80, 1.65), uAfterburner);

  vec3 bodyCol = mix(outerShearCol, mix(outerShearCol, innerIonCol, 0.40 + 0.60 * uAfterburner), uLayer);
  vec3 col = bodyCol * (0.36 + 0.44 * uAfterburner) * axialFade * shimmer;
  col += throatCol * throatGlow * (0.48 + 0.52 * uIntensity);
  col += diamondCol * shockMask * mix(0.65, 1.45, uLayer) * fineFlicker;

  float alpha = clamp((axialFade * 0.52 + throatGlow * 0.72 + shockMask * 0.88) * edgeSoft * uIntensity, 0.0, 1.0);
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(col * edgeSoft * uIntensity * 0.36, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const PLUME_PLANE_VERTEX_SHADER = /* glsl */ `
uniform float uLength;

varying float vAxial;
varying float vRadial; // -1..+1 across jet width
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  vAxial = clamp(position.z / max(uLength, 0.001), 0.0, 1.0);
  vRadial = uv.x * 2.0 - 1.0;

  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);

  gl_Position = projectionMatrix * mvPos;
}
`;

const PLUME_PLANE_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uAfterburner;

varying float vAxial;
varying float vRadial;
varying vec3 vViewNormal;
varying vec3 vViewDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  // Taper radial jet width smoothly down the plume
  float jetHalfW = mix(0.88, 0.24, pow(max(vAxial, 1e-4), 0.85));
  float rNorm = abs(vRadial) / max(jetHalfW, 0.05);
  if (rNorm > 1.0) discard;

  // Gentle edge-on fade while preserving vivid shock diamonds from rear-quarter chase angles
  float viewFade = smoothstep(0.02, 0.26, abs(dot(normalize(vViewNormal), normalize(vViewDir))));

  float coreProfile = pow(max(1.0 - rNorm, 1e-4), 1.85);
  float shearProfile = exp(-pow((rNorm - 0.50) / 0.34, 2.0));
  float shimmer = 0.84 + 0.30 * noise2(vec2(vRadial * 3.0, vAxial * 11.0 - uTime * 24.0));

  // 5 crisp distinct Mach shock diamonds concentrated tightly along the centerline
  float shock = pow(max(sin(vAxial * 31.4 - uTime * 14.0), 0.0), 8.0) * (1.0 - vAxial * 0.82);
  float diamondCore = shock * pow(max(1.0 - rNorm * 1.45, 1e-4), 2.1) * (0.35 + 1.25 * uAfterburner);

  float throat = exp(-vAxial * 12.0) * pow(max(1.0 - rNorm, 1e-4), 1.4);
  float axialFade = pow(max(1.0 - vAxial, 1e-4), 1.12);

  vec3 innerIonCol = vec3(0.14, 0.46, 1.38);
  vec3 outerShearCol = vec3(1.18, 0.34, 0.04);
  vec3 throatCol = vec3(1.65, 0.60, 0.11);

  vec3 col = innerIonCol * coreProfile * axialFade * (0.20 + 0.62 * uAfterburner) * shimmer;
  col += outerShearCol * shearProfile * axialFade * 0.48 * shimmer;
  col += throatCol * throat * (0.45 + 0.52 * uIntensity);
  col += vec3(0.85, 0.86, 1.65) * diamondCore * 1.35;

  float energy = (coreProfile * axialFade * 0.52 + shearProfile * axialFade * 0.32 + throat * 0.72 + diamondCore) * viewFade * uIntensity;
  if (energy < 0.005) discard;

  gl_FragColor = vec4(col * viewFade * uIntensity * 0.38, clamp(energy, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const THROAT_DISC_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const THROAT_DISC_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uAfterburner;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float flicker = 0.92 + 0.08 * sin(uTime * 52.0 + atan(p.y, p.x) * 3.0);
  float core = pow(max(1.0 - r, 1e-4), 1.85);
  float ring = exp(-pow((r - 0.58) / 0.24, 2.0)) * 0.55;

  vec3 col = mix(vec3(1.15, 0.38, 0.06), vec3(1.85, 0.78, 0.22), core);
  col = mix(col, vec3(0.40, 0.66, 1.35), (1.0 - smoothstep(0.0, 0.42, r)) * uAfterburner * 0.28);

  float a = clamp((core + ring) * uIntensity * flicker, 0.0, 1.0);
  gl_FragColor = vec4(col * a * 0.76, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createAfterburnerPlumeGroup(nozzles, length = 4.2, radius = 0.31) {
  const group = new THREE.Group();
  const nozzleList = Array.isArray(nozzles) && nozzles.length > 0 ? nozzles : [[0, 0, 0]];

  const sharedUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uAfterburner: { value: 0 },
    uLength: { value: length },
  };

  const outerMat = new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms, uLayer: { value: 0.0 } },
    vertexShader: PLUME_SHELL_VERTEX_SHADER,
    fragmentShader: PLUME_SHELL_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const innerLen = length * 0.92;
  const innerMat = new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms, uLength: { value: innerLen }, uLayer: { value: 1.0 } },
    vertexShader: PLUME_SHELL_VERTEX_SHADER,
    fragmentShader: PLUME_SHELL_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const planeMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: PLUME_PLANE_VERTEX_SHADER,
    fragmentShader: PLUME_PLANE_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const throatMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: THROAT_DISC_VERTEX_SHADER,
    fragmentShader: THROAT_DISC_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Outer tapered cylinder: after rotateX(+PI/2), radiusBottom is at throat (-Z -> 0), radiusTop at tail (+Z -> length)
  const outerGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.98, length, 24, 16, true);
  outerGeo.rotateX(Math.PI * 0.5);
  outerGeo.translate(0, 0, length * 0.5);

  // Inner ionized plasma core shell
  const innerGeo = new THREE.CylinderGeometry(radius * 0.14, radius * 0.64, innerLen, 20, 12, true);
  innerGeo.rotateX(Math.PI * 0.5);
  innerGeo.translate(0, 0, innerLen * 0.5);

  // Crossed axial glow planes (XZ & YZ) for rich volumetric read from every side/rear angle
  const planeGeoA = new THREE.PlaneGeometry(radius * 2.15, length, 2, 16);
  planeGeoA.rotateX(Math.PI * 0.5);
  planeGeoA.translate(0, 0, length * 0.5);

  const planeGeoB = new THREE.PlaneGeometry(radius * 2.15, length, 2, 16);
  planeGeoB.rotateX(Math.PI * 0.5);
  planeGeoB.rotateZ(Math.PI * 0.5);
  planeGeoB.translate(0, 0, length * 0.5);

  const throatGeo = new THREE.PlaneGeometry(radius * 2.45, radius * 2.45);

  const nozzleGroups = [];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (const [nx, ny, nz] of nozzleList) {
    sumX += nx;
    sumY += ny;
    sumZ += nz;

    const sub = new THREE.Group();
    sub.position.set(nx, ny, nz);

    sub.add(new THREE.Mesh(outerGeo, outerMat));
    sub.add(new THREE.Mesh(innerGeo, innerMat));
    sub.add(new THREE.Mesh(planeGeoA, planeMat));
    sub.add(new THREE.Mesh(planeGeoB, planeMat));

    const throat = new THREE.Mesh(throatGeo, throatMat);
    throat.position.z = 0.05;
    sub.add(throat);

    group.add(sub);
    nozzleGroups.push(sub);
  }

  // Dynamic tail PointLight illuminating vertical stabilizers and aft fuselage during boost
  const invN = 1 / nozzleList.length;
  const tailLight = new THREE.PointLight(0xff8a32, 0, 20, 1.5);
  tailLight.position.set(sumX * invN, sumY * invN + 0.45, sumZ * invN + 1.35);
  group.add(tailLight);

  group.userData.tailLight = tailLight;
  group.userData.uniforms = sharedUniforms;
  group.userData.nozzleGroups = nozzleGroups;
  group.userData.baseLength = length;
  group.visible = false;
  return group;
}

export function updateAfterburnerPlume(group, throttle, afterburnerActive, timeSec) {
  if (!group || !group.userData || !group.userData.uniforms) return;

  const u = group.userData.uniforms;
  const ab = afterburnerActive ? 1.0 : 0.0;
  const thr = Math.max(0, Math.min(1, throttle ?? 0));

  const dryFactor = Math.max(0, (thr - 0.16) / 0.84);
  const intensity = ab > 0.5 ? 0.96 + 0.24 * dryFactor : dryFactor * 0.48;

  if (intensity <= 0.02) {
    group.visible = false;
    if (group.userData.tailLight) group.userData.tailLight.intensity = 0;
    return;
  }

  group.visible = true;
  u.uTime.value = timeSec;
  u.uIntensity.value = intensity;
  u.uAfterburner.value = ab;

  // High-frequency supersonic exhaust flutter in length & slight radial swell
  const flutter = 1.0 + 0.065 * Math.sin(timeSec * 46.0) + 0.035 * Math.cos(timeSec * 71.0);
  const scaleZ = ab > 0.5
    ? (1.35 + 0.32 * dryFactor) * flutter
    : (0.32 + 0.42 * dryFactor) * (0.96 + 0.04 * Math.sin(timeSec * 33.0));
  const scaleXY = ab > 0.5 ? 1.08 + 0.10 * dryFactor : 0.78 + 0.16 * dryFactor;

  const nozzleGroups = group.userData.nozzleGroups;
  if (nozzleGroups) {
    for (let i = 0; i < nozzleGroups.length; i++) {
      nozzleGroups[i].scale.set(scaleXY, scaleXY, scaleZ);
    }
  }

  if (group.userData.tailLight) {
    const lightFlicker = 0.90 + 0.14 * Math.sin(timeSec * 58.0);
    group.userData.tailLight.intensity = (ab > 0.5 ? 5.2 + 1.8 * dryFactor : 0.95 * dryFactor) * lightFlicker;
  }
}

// ============================================================================
// 4. Over-Wing LERX/Delta Condensation Blankets + Prandtl-Glauert Shock Skirt
// ============================================================================

const WING_VAPOR_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const WING_VAPOR_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;

varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.05 + vec2(1.7, 4.3);
    a *= 0.5;
  }
  return s;
}

void main() {
  // vUv.x = spanwise (0 = root, 1 = outer wing), vUv.y = chordwise (0 = leading edge, 1 = trailing edge)
  float spanEnv = pow(max(sin(3.14159265 * clamp(vUv.x, 0.0, 1.0)), 1e-4), 1.05);
  float chordEnv = smoothstep(0.0, 0.16, vUv.y) * pow(max(1.0 - vUv.y, 1e-4), 0.95);

  // Fast airflow-streaked low-pressure condensation wisps rushing aft over the delta wing roots
  float streakA = fbm4(vec2(vUv.x * 3.6, vUv.y * 1.9 - uTime * 6.8));
  float streakB = fbm4(vec2(vUv.x * 7.4 + 3.2, vUv.y * 3.4 - uTime * 11.4));
  float mist = smoothstep(0.14, 0.64, streakA * 0.68 + streakB * 0.32);

  // Preserve soft volume from rear-quarter chase camera angles without sharp card edges
  float grazing = mix(0.58, 1.0, abs(dot(normalize(vViewNormal), normalize(vViewDir))));

  float alpha = spanEnv * chordEnv * mist * grazing * uAlpha * 1.85;
  if (alpha < 0.005) discard;

  vec3 col = mix(vec3(0.95, 0.97, 1.0), uSunColor * 0.32 + vec3(0.82, 0.80, 0.78), 0.38 + 0.20 * streakA);
  col = mix(uSkyZenith * 0.35 + vec3(0.75), col, 0.85);

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SKIRT_VAPOR_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const SKIRT_VAPOR_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform vec3 uSunColor;

varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.04 + vec2(2.1, 6.3);
    a *= 0.5;
  }
  return s;
}

void main() {
  // Smooth sin(PI * vUv.y)^2 bell curve along cone length — ZERO hard front/back rim!
  float bell = pow(sin(3.14159265 * clamp(vUv.y, 0.0, 1.0)), 2.0);

  // Seamless periodic circumferential angle for wispy transonic shock streaks
  float ang = vUv.x * 6.2831853;
  vec2 circ = vec2(cos(ang), sin(ang)) * 2.2;
  float wisps = fbm4(circ + vec2(vUv.y * 3.4 - uTime * 8.5, -uTime * 1.4));
  float fine = fbm4(circ * 2.4 + vec2(vUv.y * 6.2 - uTime * 14.0, 4.1));
  float density = smoothstep(0.22, 0.82, wisps * 0.65 + fine * 0.35);

  // Soft grazing-angle attenuation so the silhouette outer rim is feathered
  float facing = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
  float edgeFade = pow(clamp(facing, 1e-4, 1.0), 0.85);

  float alpha = bell * density * edgeFade * uAlpha * 0.68;
  if (alpha < 0.005) discard;

  vec3 col = mix(vec3(0.90, 0.94, 1.0), uSunColor * 0.35 + vec3(0.75, 0.72, 0.70), 0.42);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function buildWingVaporBlanketGeo(side, liftOffset = 0) {
  // Curved aerodynamic over-wing LERX/delta shell: x ~ +-1.1..3.8, y ~ +0.18..0.45, z ~ -1.8..+2.2
  const geo = new THREE.PlaneGeometry(1, 1, 14, 14);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0 (inner wing root) -> 1 (outer mid-wing)
    const v = uv.getY(i); // 0 (leading edge) -> 1 (aft trailing wash)

    const x = side * (0.94 + u * 3.45 + v * 0.45 * u);
    const z = -2.10 + v * 4.45 + u * 1.18;
    const arch = Math.sin(u * Math.PI) * 0.22 + Math.sin(v * Math.PI) * 0.16;
    const y = 0.24 + arch + liftOffset;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

export function createTransonicVaporGroup(opts = {}) {
  const group = new THREE.Group();
  const wingScale = opts.wingScale ?? 1.0;
  const fuselageScale = opts.fuselageScale ?? 1.0;

  const wingUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
    uSkyZenith: { value: new THREE.Color(0.06, 0.13, 0.28) },
  };
  const wingMat = new THREE.ShaderMaterial({
    uniforms: wingUniforms,
    vertexShader: WING_VAPOR_VERTEX_SHADER,
    fragmentShader: WING_VAPOR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Left & right over-wing LERX/delta condensation blankets (dual stacked wispy shells for soft volume)
  const wingGroup = new THREE.Group();
  wingGroup.scale.setScalar(wingScale);
  for (const side of [-1, 1]) {
    wingGroup.add(new THREE.Mesh(buildWingVaporBlanketGeo(side, 0.0), wingMat));
    wingGroup.add(new THREE.Mesh(buildWingVaporBlanketGeo(side, 0.11), wingMat));
  }
  group.add(wingGroup);

  // Feathered Prandtl-Glauert conical shock skirt: narrow (1.1) forward (-Z), wide (4.4) aft (+Z)
  const skirtUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
  };
  const skirtMat = new THREE.ShaderMaterial({
    uniforms: skirtUniforms,
    vertexShader: SKIRT_VAPOR_VERTEX_SHADER,
    fragmentShader: SKIRT_VAPOR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const skirtGeo = new THREE.CylinderGeometry(1.1, 4.4, 2.8, 36, 1, true);
  // rotateX(-PI/2) puts +Y (radiusTop = 1.1) at -Z (forward) and -Y (radiusBottom = 4.4) at +Z (aft)
  skirtGeo.rotateX(-Math.PI * 0.5);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.set(0, 0.08, 1.15);
  skirtMesh.scale.setScalar(fuselageScale);
  group.add(skirtMesh);

  group.userData.wingGroup = wingGroup;
  group.userData.skirtMesh = skirtMesh;
  group.userData.wingUniforms = wingUniforms;
  group.userData.skirtUniforms = skirtUniforms;
  group.userData.fuselageScale = fuselageScale;
  group.visible = false;
  return group;
}

export function updateTransonicVapor(group, vaporAlpha, mach, gLoad, timeSec) {
  if (!group || !group.userData || !group.userData.wingUniforms) return;

  const vAlpha = Math.max(0, Math.min(1, vaporAlpha ?? 0));
  const m = Math.max(0, mach ?? 0);
  const g = Math.abs(gLoad ?? 1);

  // Over-wing LERX condensation forms strongly during high-G turns at combat speed + transonic flight
  const gFactor = Math.max(0, Math.min(1, (g - 2.1) / 4.0));
  const speedGate = Math.max(0, Math.min(1, (m - 0.26) / 0.44));
  const wingAlpha = Math.max(vAlpha * 0.92, gFactor * speedGate * 0.88);

  // Prandtl-Glauert shock skirt peaks sharply near Mach 0.92..1.05
  const machDelta = m - 0.98;
  const transonicBell = Math.exp(-machDelta * machDelta * 58.0);
  const skirtAlpha = Math.max(vAlpha * 0.72, transonicBell * 0.85);

  const visible = wingAlpha > 0.015 || skirtAlpha > 0.015;
  group.visible = visible;
  if (!visible) return;

  const wu = group.userData.wingUniforms;
  wu.uTime.value = timeSec;
  wu.uAlpha.value = wingAlpha;

  const su = group.userData.skirtUniforms;
  su.uTime.value = timeSec;
  su.uAlpha.value = skirtAlpha;

  if (group.userData.wingGroup) {
    group.userData.wingGroup.visible = wingAlpha > 0.015;
  }
  if (group.userData.skirtMesh) {
    group.userData.skirtMesh.visible = skirtAlpha > 0.015;
    const baseS = group.userData.fuselageScale ?? 1.0;
    const pulse = 1.0 + 0.04 * Math.sin(timeSec * 24.0);
    group.userData.skirtMesh.scale.set(baseS * pulse, baseS * pulse, baseS * (0.92 + 0.16 * skirtAlpha));
  }
}

// ============================================================================
// 5. Animated FBM Eroded Missile Smoke & Wingtip Contrail Ribbon Material
// ============================================================================

const SMOKE_RIBBON_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SMOKE_RIBBON_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uSeed;
uniform float uNoiseFreq;
uniform float uIsContrail;
uniform vec3 uBaseColor;
uniform vec3 uShadowColor;
uniform vec3 uSunColor;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.05 + vec2(3.3, 5.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  // vUv.x = 0 (fresh head) -> 1 (aged dissipating tail), vUv.y = 0..1 across ribbon width
  float age = clamp(vUv.x, 0.0, 1.0);
  float lat = abs(vUv.y - 0.5) * 2.0;

  // Curling billowy smoke puffs drifting & expanding gently with age
  vec2 flowUv = vec2(age * uNoiseFreq - uTime * 1.15 + uSeed * 7.3, (vUv.y - 0.5) * 2.4 + uSeed * 3.1);
  float puff = fbm4(flowUv);
  float fine = fbm4(flowUv * 2.3 + vec2(-uTime * 0.75, 4.7));
  float turb = puff * 0.68 + fine * 0.32;

  // Organically erode lateral ribbon borders into fluffy curling smoke puffs
  float erodeStrength = mix(0.48, 0.44, uIsContrail);
  float edgeMetric = lat + (1.0 - turb) * (erodeStrength + age * 0.20);
  float latAlpha = smoothstep(1.04, 0.20, edgeMetric);

  // Smooth fade-in at emitter nozzle & dense persistent curling missile plume (fading cleanly only near tail!)
  float headFade = smoothstep(0.0, 0.025, age);
  float tailFade = pow(max(1.0 - age, 1e-4), mix(0.42, 1.45, uIsContrail));
  float tailBreakup = smoothstep(age * 0.42, age * 0.42 + 0.35, turb);

  float alpha = latAlpha * headFade * tailFade * mix(1.0, tailBreakup, mix(0.32, 0.55, uIsContrail)) * uOpacity;
  if (alpha < 0.005) discard;

  // Two-tone sunset volumetric shading: bright sunlit cream-white top, soft cool-slate shadowed underside
  float sunSide = clamp(vUv.y * 0.75 + puff * 0.42 - 0.08, 0.0, 1.0);
  vec3 litCol = mix(uBaseColor, uBaseColor * 0.72 + uSunColor * 0.42, mix(0.38, 0.22, uIsContrail));
  vec3 col = mix(uShadowColor, litCol, smoothstep(0.16, 0.80, sunSide));

  // Bright rocket motor ignition glow right behind missile nozzle (non-contrail only)
  float motorFlash = (1.0 - uIsContrail) * exp(-age * 24.0) * (1.0 - lat * 0.65);
  col += vec3(2.2, 1.25, 0.48) * motorFlash;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createSmokeRibbonMaterial(opts = {}) {
  const isContrail = Boolean(opts.isContrail);
  const baseColor = new THREE.Color(0.95, 0.92, 0.88);
  const shadowColor = new THREE.Color(0.38, 0.42, 0.50);
  const sunColor = new THREE.Color(1.0, 0.78, 0.52);

  if (opts.color !== undefined) setColorFromInput(baseColor, opts.color);
  if (opts.shadowColor !== undefined) setColorFromInput(shadowColor, opts.shadowColor);
  if (opts.sunColor !== undefined) setColorFromInput(sunColor, opts.sunColor);

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: opts.opacity ?? (isContrail ? 0.46 : 0.78) },
    uSeed: { value: opts.seed ?? 0.0 },
    uNoiseFreq: { value: opts.noiseFreq ?? (isContrail ? 9.5 : 15.0) },
    uIsContrail: { value: isContrail ? 1.0 : 0.0 },
    uBaseColor: { value: baseColor },
    uShadowColor: { value: shadowColor },
    uSunColor: { value: sunColor },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SMOKE_RIBBON_VERTEX_SHADER,
    fragmentShader: SMOKE_RIBBON_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
