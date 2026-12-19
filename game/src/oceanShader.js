// Kestrel Horizon V4 — Zero-Moire Gerstner + Derivative-Filtered FBM Ocean & Kelvin Ship Wake Shaders.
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

// Shared azimuthal horizon atmospheric scattering formula — identical to skyAndVfxShaders.js at dir.y == 0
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

const OCEAN_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uCamPos;

varying vec3 vWorldPos;
varying float vWaveCrest;
varying vec2 vGerstnerSlope;

void addGerstnerWave(
  vec2 pos,
  vec2 dir,
  float wavelength,
  float amplitude,
  float steepness,
  float time,
  float atten,
  inout vec3 disp,
  inout vec2 slope,
  inout float crest
) {
  float k = 6.2831853 / wavelength;
  float c = sqrt(9.81 / k);
  float phase = k * dot(dir, pos) - k * c * time;
  float s = sin(phase);
  float cs = cos(phase);
  float a = amplitude * atten;

  disp.x += dir.x * (steepness * a * cs);
  disp.z += dir.y * (steepness * a * cs);
  disp.y += a * s;

  // Exact wave slope contribution (dY/dX, dY/dZ) for macro swells
  float dH = k * a * cs;
  slope += dir * dH;
  crest += (s * 0.5 + 0.5) * amplitude;
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float distToCam = length(wp.xz - cameraPosition.xz);
  float atten = 1.0 - smoothstep(450.0, 2200.0, distToCam);

  vec3 disp = vec3(0.0);
  vec2 slope = vec2(0.0);
  float crestSum = 0.0;

  if (atten > 0.001) {
    // 6 non-collinear directional Gerstner swells (17, 43, -28, 71, -61, 104 deg)
    addGerstnerWave(wp.xz, vec2( 0.9563,  0.2924), 190.0, 0.21, 0.34, uTime, atten, disp, slope, crestSum);
    addGerstnerWave(wp.xz, vec2( 0.7314,  0.6820), 128.0, 0.14, 0.32, uTime, atten, disp, slope, crestSum);
    addGerstnerWave(wp.xz, vec2( 0.8829, -0.4695),  84.0, 0.10, 0.28, uTime, atten, disp, slope, crestSum);
    addGerstnerWave(wp.xz, vec2( 0.3256,  0.9455),  56.0, 0.068, 0.26, uTime, atten, disp, slope, crestSum);
    addGerstnerWave(wp.xz, vec2( 0.4848, -0.8746),  38.0, 0.044, 0.22, uTime, atten, disp, slope, crestSum);
    addGerstnerWave(wp.xz, vec2(-0.2419,  0.9703),  26.0, 0.028, 0.18, uTime, atten, disp, slope, crestSum);
  }

  wp.xyz += disp;
  vWorldPos = wp.xyz;
  vWaveCrest = clamp(crestSum / 0.59, 0.0, 1.0) * atten;
  vGerstnerSlope = slope;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uWaterDeep;
uniform vec3 uWaterShallow;
uniform float uSunGlow;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorldPos;
varying float vWaveCrest;
varying vec2 vGerstnerSlope;

${HORIZON_SCATTERING_GLSL}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Quintic value noise returning vec3(value [0..1], d/dx, d/dy)
vec3 valueNoiseGrad(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

  float a = hash22(i + vec2(0.0, 0.0)).x;
  float b = hash22(i + vec2(1.0, 0.0)).x;
  float c = hash22(i + vec2(0.0, 1.0)).x;
  float d = hash22(i + vec2(1.0, 1.0)).x;

  float k0 = a;
  float k1 = b - a;
  float k2 = c - a;
  float k3 = a - b - c + d;

  float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
  vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
  return vec3(val, grad);
}

float D_GGX(float NoH, float a) {
  float a2 = a * a;
  float d = (NoH * NoH) * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * d * d + 1e-6);
}

float G_Smith(float NoV, float NoL, float rough) {
  float r = rough + 1.0;
  float k = (r * r) * 0.125;
  float gV = NoV / (NoV * (1.0 - k) + k);
  float gL = NoL / (NoL * (1.0 - k) + k);
  return gV * gL;
}

vec3 evalSkyReflection(vec3 R, vec3 L) {
  vec3 rDir = normalize(vec3(R.x, max(R.y, 0.001), R.z));
  float elev = clamp(rDir.y, 0.0, 1.0);
  vec3 hDir = normalize(vec3(rDir.x, 0.0, rDir.z));
  vec3 horiz = computeHorizonScattering(hDir, L, uSunColor, uSkyHorizon, uSkyMid, uSkyZenith, uSunGlow);

  vec3 sunHoriz = normalize(vec3(L.x, 0.0, L.z) + vec3(1e-5, 0.0, 0.0));
  float sunForward = dot(hDir, sunHoriz) * 0.5 + 0.5;
  vec3 midTint = mix(uSkyMid, uSkyHorizon * 0.52 + uSkyMid * 0.62, pow(sunForward, 2.0) * 0.50);

  vec3 col = mix(horiz, midTint, smoothstep(0.0, 0.24, elev));
  col = mix(col, uSkyZenith, smoothstep(0.18, 0.78, elev));

  // Subtle reflected golden sky glow toward the sun direction
  float rSun = max(dot(rDir, L), 0.0);
  col += uSunColor * pow(rSun, 12.0) * 0.22 * uSunGlow * smoothstep(0.0, 0.08, elev);
  return col;
}

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);
  vec3 L = normalize(uSunDir);

  // Exact screen-space ground footprint in meters for strict Nyquist anti-aliasing
  vec2 dpdx = dFdx(vWorldPos.xz);
  vec2 dpdy = dFdy(vWorldPos.xz);
  float pxSize = clamp(max(length(dpdx), length(dpdy)), 0.01, 5000.0);

  // 6 rotated, slightly domain-warped wave slope octaves (NEVER axis-aligned!)
  mat2 octRot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
  // Start at ~23 deg off-axis so octave 0 is also non-grid-aligned
  mat2 R = mat2(0.9205, -0.3907, 0.3907, 0.9205);

  float wavelengths[6];
  wavelengths[0] = 95.0;
  wavelengths[1] = 34.0;
  wavelengths[2] = 13.5;
  wavelengths[3] = 5.4;
  wavelengths[4] = 2.2;
  wavelengths[5] = 0.92;

  float amps[6];
  amps[0] = 0.048;
  amps[1] = 0.072;
  amps[2] = 0.115;
  amps[3] = 0.135;
  amps[4] = 0.125;
  amps[5] = 0.105;

  vec2 drifts[6];
  drifts[0] = vec2( 0.075, -0.042);
  drifts[1] = vec2(-0.115,  0.084);
  drifts[2] = vec2( 0.165,  0.125);
  drifts[3] = vec2(-0.240, -0.170);
  drifts[4] = vec2( 0.340, -0.260);
  drifts[5] = vec2(-0.460,  0.330);

  vec2 slope = vGerstnerSlope * smoothstep(95.0, 28.0, pxSize) * 0.45;
  float crestHeight = 0.0;
  float totalEnergy = 0.0;
  float filteredEnergy = 0.0;
  vec2 warp = vec2(0.0);
  float fineFoamNoise = 0.0;

  for (int i = 0; i < 6; i++) {
    float lam = wavelengths[i];
    float amp = amps[i];
    float w = smoothstep(0.50 * lam, 0.22 * lam, pxSize);

    float e = amp * amp;
    totalEnergy += e;
    filteredEnergy += (1.0 - w) * e;

    if (w > 0.0005) {
      vec2 q = (R * vWorldPos.xz) / lam + drifts[i] * uTime + warp;
      vec3 ng = valueNoiseGrad(q);
      // Sharpen wind-chop crests subtly for crisp naval sea texture (zero smooth pillows!)
      vec2 chopGrad = ng.yz * (0.75 + 0.55 * ng.x);
      vec2 worldGrad = vec2(dot(R[0], chopGrad), dot(R[1], chopGrad));
      slope += worldGrad * (amp * w);
      crestHeight += (ng.x - 0.5) * (amp * w);
      warp = ng.yz * 0.16;
      if (i == 4) fineFoamNoise = ng.x;
    } else {
      warp *= 0.5;
    }

    R = octRot * R;
  }

  // Construct smooth ocean surface normal
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  float NoV = max(dot(N, V), 0.025);
  float NoL = max(dot(N, L), 0.0);

  // LEAN / Toksvig variance-to-roughness filtering: filtered-out slope energy smoothly widens GGX lobe
  float filteredFraction = filteredEnergy / max(totalEnergy, 0.0001);
  float rough = mix(0.055, 0.34, clamp(filteredFraction * 0.75 + smoothstep(140.0, 3800.0, dist) * 0.35, 0.0, 1.0));

  // Schlick Fresnel sky reflection (seawater F0 = 0.02)
  float fresnel = 0.02 + 0.98 * pow(max(1.0 - NoV, 1e-4), 5.0);
  vec3 reflDir = reflect(-V, N);
  vec3 skyRefl = evalSkyReflection(reflDir, L);

  // Deep Pacific water body + emerald-turquoise backlit subsurface scattering on wave crests
  float waveLift = clamp(0.20 + vWaveCrest * 0.35 + crestHeight * 1.45, 0.0, 1.0);
  vec3 waterBody = mix(uWaterDeep, uWaterShallow, waveLift * 0.58);

  float backLight = pow(max(dot(-L, V), 1e-4), 2.8) * 0.70 + 0.25;
  float crestMask = clamp(vWaveCrest * 0.60 + smoothstep(0.015, 0.17, crestHeight) * 0.65, 0.0, 1.0);
  float sssDistFade = 1.0 - smoothstep(220.0, 2200.0, dist);
  vec3 sssCol = uWaterShallow * vec3(0.72, 1.42, 1.28) * (0.40 + 0.60 * uSunColor) * backLight * crestMask * sssDistFade * 0.52;

  // Rich deep dark-sapphire Pacific seawater with balanced grazing Fresnel reflection
  vec3 col = mix(waterBody + sssCol, skyRefl * 0.78, clamp(fresnel * 0.86 + 0.02, 0.0, 0.91));

  // Dual-lobe GGX specular (crisp golden choppy glints + warm twilight sun-path sheen)
  vec3 H = normalize(L + V);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  float F_spec = 0.02 + 0.98 * pow(max(1.0 - VoH, 1e-4), 5.0);

  float aTight = clamp(rough * rough * 2.8 + 0.005, 0.005, 0.24);
  float aBroad = clamp(rough * 1.10 + 0.11, 0.13, 0.54);

  float G1 = G_Smith(NoV, max(NoL, 0.02), rough);
  float vis = G1 / max(4.0 * NoV, 0.10);

  float specTight = D_GGX(NoH, aTight) * vis * F_spec * 0.0085;
  float specBroad = D_GGX(NoH, aBroad) * F_spec * (0.16 + 0.26 * NoL);
  col += uSunColor * (specTight + specBroad) * (0.85 + 0.45 * uSunGlow);

  // Zero macro-slope whitecap rings on open ocean (all foam belongs solely to ship Kelvin wakes!)
  float fineSparkle = smoothstep(0.78, 0.94, fineFoamNoise) * smoothstep(0.14, 0.28, crestHeight) * (1.0 - smoothstep(100.0, 520.0, dist));
  vec3 foamTint = mix(uSkyMid * 0.55 + vec3(0.45), uSunColor * 0.65 + vec3(0.42), 0.55);
  col = mix(col, foamTint, fineSparkle * 0.04);

  // Seamless 360-degree azimuthal horizon atmospheric scattering fade matching sky dome at dir.y == 0
  vec3 viewDirHoriz = normalize(vec3(-V.x, 0.0, -V.z));
  vec3 horizScatter = computeHorizonScattering(viewDirHoriz, L, uSunColor, uSkyHorizon, uSkyMid, uSkyZenith, uSunGlow);
  float expFog = 1.0 - exp(-pow(max(dist * uFogDensity * 1.06, 1e-4), 1.38));
  float farHorizonBlend = smoothstep(7600.0, 15800.0, dist);
  float haze = clamp(max(expFog, farHorizonBlend), 0.0, 1.0);
  col = mix(col, horizScatter, haze);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function buildOceanMesh() {
  const geo = new THREE.PlaneGeometry(36000, 36000, 160, 160);
  geo.rotateX(-Math.PI * 0.5);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0.84, 0.19, -0.51).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
      uSkyZenith: { value: new THREE.Color(0.06, 0.13, 0.28) },
      uSkyMid: { value: new THREE.Color(0.16, 0.30, 0.50) },
      uSkyHorizon: { value: new THREE.Color(0.96, 0.56, 0.30) },
      uWaterDeep: { value: new THREE.Color(0.016, 0.068, 0.135) },
      uWaterShallow: { value: new THREE.Color(0.045, 0.185, 0.265) },
      uSunGlow: { value: 1.15 },
      // Legacy-compatible uniforms for preset synchronizers
      uFogColor: { value: new THREE.Color(0.64, 0.46, 0.38) },
      uFogDensity: { value: 0.000105 },
    },
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.uniforms = mat.uniforms;
  return mesh;
}

export function updateOceanMesh(oceanMesh, cameraPos, timeSec) {
  if (!oceanMesh || !oceanMesh.material || !oceanMesh.material.uniforms) return;
  const cx = Array.isArray(cameraPos) ? cameraPos[0] : (cameraPos?.x ?? 0);
  const cy = Array.isArray(cameraPos) ? cameraPos[1] : (cameraPos?.y ?? 0);
  const cz = Array.isArray(cameraPos) ? cameraPos[2] : (cameraPos?.z ?? 0);

  // Snap to exact 225m vertex grid spacing (36000 / 160 = 225) so world-space Gerstner phase never swims!
  oceanMesh.position.set(
    Math.round(cx / 225) * 225,
    0,
    Math.round(cz / 225) * 225,
  );

  const u = oceanMesh.material.uniforms;
  u.uTime.value = timeSec;
  u.uCamPos.value.set(cx, cy, cz);
}

// ============================================================================
// Kelvin Wake & Churning Stern Foam Shader (ship-local +X = bow, -X = stern)
// ============================================================================

const WAKE_VERTEX_SHADER = /* glsl */ `
varying vec2 vLocalXZ;
varying vec3 vWorldPos;

void main() {
  vLocalXZ = position.xz;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WAKE_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uShipLength;
uniform float uShipWidth;
uniform float uTailLength;
uniform float uHalfPlaneWidth;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uWaterShallow;

varying vec2 vLocalXZ;
varying vec3 vWorldPos;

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

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.04 + vec2(3.1, 7.4);
    a *= 0.5;
  }
  return s;
}

void main() {
  float x = vLocalXZ.x;
  float z = vLocalXZ.y;
  float absZ = abs(z);

  float halfL = uShipLength * 0.5;
  float halfW = uShipWidth * 0.5;
  float bowX = halfL * 0.96;      // +shipLength * 0.48
  float sternX = -halfL * 0.96;   // -shipLength * 0.48

  // Smooth lateral edge fade so wake never clips the plane boundary
  float planeEdgeFade = smoothstep(uHalfPlaneWidth * 0.98, uHalfPlaneWidth * 0.68, absZ);

  // Distance aft from bow & stern
  float fromBow = bowX - x;
  float aftDist = max(0.0, sternX - x);
  float aftT = clamp(aftDist / max(uTailLength, 1.0), 0.0, 1.0);

  // Multi-octave animated seafoam turbulence scrolling aft relative to the steaming hull
  float nMacro = fbm(vec2(aftDist * 0.045 - uTime * 0.85, z * 0.075));
  float nBubble = fbm(vec2(aftDist * 0.135 - uTime * 2.15, z * 0.185 + 5.7));
  float nBow = fbm(vec2(fromBow * 0.055 - uTime * 1.10, z * 0.095 - 3.2));
  float foamNoise = nMacro * 0.62 + nBubble * 0.38;

  // 1. Diverging V-shaped Kelvin bow & hull-flank wake arms
  float bowValid = smoothstep(-5.0, 14.0, fromBow);
  float hullT = clamp(fromBow / max(uShipLength, 1.0), 0.0, 1.0);
  float hullContour = mix(halfW * 0.16, halfW * 0.98, smoothstep(0.0, 0.34, hullT));
  float spreadSpan = max(uHalfPlaneWidth * 0.74 - halfW * 0.98, halfW * 0.45);
  float totalWakeDist = max(uShipLength + uTailLength, 1.0);
  float kelvinFlare = pow(max((fromBow - uShipLength * 0.24) / totalWakeDist, 1e-4), 0.72) * spreadSpan;
  float armCenterZ = hullContour + kelvinFlare;

  // Primary outer Kelvin crest + faint inner secondary cusp wave
  float armWidth = mix(halfW * 0.20, halfW * 0.56, pow(clamp(fromBow / totalWakeDist, 1e-4, 1.0), 0.65));
  float dArm1 = abs(absZ - armCenterZ);
  float dArm2 = abs(absZ - (armCenterZ * 0.80));
  float armEnv1 = exp(-pow(dArm1 / max(armWidth, 1.0), 2.0));
  float armEnv2 = exp(-pow(dArm2 / max(armWidth * 0.65, 1.0), 2.0)) * 0.48;

  // Cusp-like oblique ripples along the diverging arms
  float cusp = 0.65 + 0.35 * sin(fromBow * 0.24 - absZ * 0.42 - uTime * 3.2);
  float bowLongFade = exp(-max(fromBow - uShipLength * 0.15, 0.0) / (uTailLength * 0.72));
  float bowFoam = (armEnv1 * cusp + armEnv2) * bowValid * bowLongFade;
  bowFoam *= smoothstep(0.28, 0.78, nBow * 0.65 + nBubble * 0.35 + armEnv1 * 0.28);

  // Tight whitewater hull-sheath foam scraping along both port & starboard waterlines
  float alongHull = smoothstep(-halfL * 1.02, -halfL * 0.85, x) * smoothstep(halfL * 1.02, halfL * 0.78, x);
  float hullEdgeDist = abs(absZ - hullContour * 0.96);
  float hullSheath = exp(-pow(hullEdgeDist / max(halfW * 0.18, 1.5), 2.0)) * alongHull * (0.55 + 0.45 * nBow);

  // 2. Intense twin-propeller churning turbulent stern wash widening along pow(aftT, 0.62)
  float sternValid = smoothstep(sternX + 10.0, sternX - 6.0, x);
  float washHalfW = halfW * (0.52 + 0.88 * pow(max(aftT, 1e-4), 0.62));
  float latGauss = exp(-pow(max(absZ / max(washHalfW, 1.0), 1e-4), 2.15));

  // Twin propeller jet tracks near stern merging into broad churning whitewater wake
  float propOffset = halfW * (0.28 + 0.10 * aftT);
  float propJets = (
    exp(-pow((absZ - propOffset) / max(halfW * (0.20 + 0.22 * aftT), 1.0), 2.0)) * 0.75 +
    exp(-pow(absZ / max(halfW * (0.38 + 0.35 * aftT), 1.0), 2.0)) * 0.55
  ) * exp(-aftT * 2.1);

  float longFade = exp(-aftT * 2.35) * (1.0 - smoothstep(0.72, 1.0, aftT));
  float sternRaw = (latGauss * 0.78 + propJets * 0.65) * sternValid * longFade;

  // Organically erode wake edges with multi-octave foam turbulence (stronger erosion toward tail)
  float erosionThresh = mix(0.20, 0.54, aftT);
  float sternFoam = sternRaw * smoothstep(erosionThresh, erosionThresh + 0.38, foamNoise + sternRaw * 0.32);

  // Suppress interior under-hull area so wake hugs hull outside & erupts cleanly behind stern
  float insideHull =
    smoothstep(-halfL * 0.94, -halfL * 0.80, x) *
    smoothstep(halfL * 0.90, halfL * 0.70, x) *
    smoothstep(hullContour * 0.90, hullContour * 0.68, absZ);

  float foamMask = clamp((bowFoam * 0.85 + hullSheath * 0.92 + sternFoam * 1.18) * (1.0 - insideHull * 0.92), 0.0, 1.0);
  foamMask *= planeEdgeFade;

  // Aerated turquoise-emerald subsurface turbulence ring around frothy white foam cores
  float aeratedMask = clamp((sternRaw * 0.85 + bowFoam * 0.55) * (1.0 - insideHull) * planeEdgeFade, 0.0, 1.0);
  float alpha = clamp(max(foamMask * 0.86, aeratedMask * 0.34), 0.0, 0.88);

  // Distance fade so distant wakes blend softly into dusk horizon haze
  float camDist = length(cameraPosition - vWorldPos);
  float distFade = 1.0 - smoothstep(2600.0, 7200.0, camDist);
  alpha *= distFade;

  if (alpha < 0.004) discard;

  // Color shading: aerated turquoise wake water -> sunlit sunset-tinted seafoam whitewater crests
  vec3 aeratedCol = mix(uWaterShallow * 1.45, uSkyHorizon * 0.35 + vec3(0.18, 0.34, 0.38), 0.42);
  vec3 foamShadow = mix(uSkyZenith * 1.4 + vec3(0.32, 0.38, 0.44), uSkyHorizon * 0.55 + vec3(0.38), 0.45);
  vec3 foamLit = mix(vec3(0.84, 0.88, 0.92), uSunColor * 0.78 + vec3(0.36, 0.32, 0.28), 0.56);

  float bubblePeak = smoothstep(0.28, 0.76, foamMask * (0.72 + 0.45 * nBubble));
  vec3 col = mix(aeratedCol, foamShadow, smoothstep(0.05, 0.45, foamMask));
  col = mix(col, foamLit, bubblePeak);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function buildShipWakeMesh(shipLength, shipWidth, isCarrier = true) {
  const bowX = shipLength * 0.54;
  const tailLength = isCarrier ? 580 : 290;
  const sternEndX = -shipLength * 0.5 - tailLength;
  const totalLen = bowX - sternEndX;
  const centerX = (bowX + sternEndX) * 0.5;
  const totalWidth = isCarrier ? shipWidth * 2.5 : shipWidth * 3.2;

  const geo = new THREE.PlaneGeometry(totalLen, totalWidth, 48, 24);
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(centerX, 0, 0);

  const uniforms = {
    uTime: { value: 0 },
    uShipLength: { value: shipLength },
    uShipWidth: { value: shipWidth },
    uTailLength: { value: tailLength },
    uHalfPlaneWidth: { value: totalWidth * 0.5 },
    uSunDir: { value: new THREE.Vector3(0.84, 0.19, -0.51).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
    uSkyHorizon: { value: new THREE.Color(0.96, 0.56, 0.30) },
    uSkyZenith: { value: new THREE.Color(0.06, 0.13, 0.28) },
    uWaterShallow: { value: new THREE.Color(0.045, 0.185, 0.265) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WAKE_VERTEX_SHADER,
    fragmentShader: WAKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.28, 0);
  mesh.renderOrder = 2;
  mesh.userData.uniforms = uniforms;
  return mesh;
}

export function updateShipWake(wakeMesh, timeSec, atmo = null) {
  if (!wakeMesh) return;
  const u = wakeMesh.userData?.uniforms ?? wakeMesh.material?.uniforms;
  if (!u) return;

  u.uTime.value = timeSec;

  if (atmo) {
    if (atmo.sunDir) {
      setVec3FromInput(u.uSunDir.value, atmo.sunDir);
      u.uSunDir.value.normalize();
    }
    if (atmo.sunColor) setColorFromInput(u.uSunColor.value, atmo.sunColor);
    if (atmo.skyHorizon) setColorFromInput(u.uSkyHorizon.value, atmo.skyHorizon);
    if (atmo.skyZenith) setColorFromInput(u.uSkyZenith.value, atmo.skyZenith);
    if (atmo.waterShallow) setColorFromInput(u.uWaterShallow.value, atmo.waterShallow);
  }
}
