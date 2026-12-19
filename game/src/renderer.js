// Pure WebGL2 V2 3D Renderer:
// - Rayleigh/Mie atmospheric sky dome with backlit procedural cumulus clouds
// - Noise-warped sunlit ocean with Fresnel reflection & golden specular glint
// - Procedural PBR-textured terrain, riveted fighter jets (KF-21 / VX-14 / A-12), weathered airbases,
//   landable CVN-09 Solstice aircraft carrier, and Storm Fjord Suspension Bridge
// - Translucent phosphor-green 3D HUD combiner glass in Cockpit View
// - Volumetric Mach-diamond afterburner plumes, target gate halos, and wispy contrails.

import { AIRFIELDS, ATMOSPHERE_PRESETS, CAMERA_MODES, WORLD } from './config.js';
import {
  degToRad,
  mat4FromRTS,
  mat4Identity,
  mat4Mul,
  quatFromAxisAngle,
  quatFromHeadingPitchRoll,
  quatMul,
  v3Norm,
} from './math3d.js';
import { buildAllAircraftMeshes, VERTEX_STRIDE } from './aircraftMesh.js';
import {
  buildAirfieldsMesh,
  buildBridgeMesh,
  buildCarrierMesh,
  buildRingGateMesh,
  buildTerrainMesh,
  buildTrailVertices,
  buildUnitLampMesh,
  computePapiLamps,
} from './worldMesh.js';
import { createProceduralTextures } from './textures.js';

const SKY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 fragColor;

uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCloudTop;
uniform vec3 uCloudBottom;
uniform float uSunGlow;
uniform float uTime;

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
  for (int i = 0; i < 5; i++) {
    s += a * noise2(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec4 nearP = uInvViewProj * vec4(vNdc, -1.0, 1.0);
  vec4 farP = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(farP.xyz / farP.w - nearP.xyz / nearP.w);

  float elev = clamp(dir.y, 0.0, 1.0);
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.25, elev));
  sky = mix(sky, uSkyZenith, smoothstep(0.18, 0.78, elev));

  vec3 sunD = normalize(uSunDir);
  float sunDot = max(dot(dir, sunD), 0.0);
  float halo = pow(sunDot, 9.0) * 0.44 * uSunGlow;
  float tightHalo = pow(sunDot, 96.0) * 0.78 * uSunGlow;
  float sunDisk = smoothstep(0.9985, 0.9993, sunDot) * 2.5 * uSunGlow;
  sky += uSunColor * (halo + tightHalo + sunDisk);

  float horizonBand = exp(-abs(dir.y) * 9.0);
  sky += uSkyHorizon * horizonBand * 0.22;

  if (dir.y > 0.015) {
    vec2 cloudUV = dir.xz / (dir.y + 0.16) * 0.82 + vec2(uTime * 0.0035, -uTime * 0.0022);
    float baseC = fbm(cloudUV * 1.55);
    float detailC = fbm(cloudUV * 3.4 + vec2(4.2, -2.1));
    float density = smoothstep(0.47, 0.78, baseC * 0.74 + detailC * 0.26);

    vec2 sunStep = sunD.xz / (sunD.y + 0.35) * 0.11;
    float lightSample = fbm((cloudUV + sunStep) * 1.55);
    float lit = clamp((baseC - lightSample) * 2.6 + 0.56, 0.0, 1.0);
    float silverLining = pow(sunDot, 6.0) * 0.65 * (1.0 - density * 0.5);

    vec3 cCol = mix(uCloudBottom, uCloudTop, lit);
    cCol += uSunColor * silverLining;

    float horizonFade = smoothstep(0.015, 0.16, dir.y) * smoothstep(0.96, 0.55, dir.y);
    sky = mix(sky, cCol, density * horizonFade * 0.84);
  }

  if (dir.y < 0.0) {
    sky = mix(uSkyHorizon * 0.76, uSkyZenith * 0.32, smoothstep(0.0, -0.25, dir.y));
  }

  fragColor = vec4(sky, 1.0);
}`;

const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vWorldPos;
void main() {
  vWorldPos = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uWaterDeep;
uniform vec3 uWaterShallow;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;

float waterHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float waterNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x),
    mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec3 waveNormal(vec2 p, float t, float dist) {
  float att = 1.0 - smoothstep(220.0, 1650.0, dist);
  float nA = waterNoise(p * 0.018 + vec2(t * 0.14, -t * 0.09));
  float nB = waterNoise(p * 0.055 + vec2(-t * 0.20, t * 0.16));
  float nC = waterNoise(p * 0.140 + vec2(t * 0.28, t * 0.22));
  float nx = (nA - 0.5) * 0.075 + (nB - 0.5) * 0.055 * att + (nC - 0.5) * 0.036 * att;
  float nz = (waterNoise(p * 0.018 + vec2(4.1 + t * 0.12, 2.3 - t * 0.10)) - 0.5) * 0.075
           + (waterNoise(p * 0.055 + vec2(7.3 - t * 0.18, 1.7 + t * 0.15)) - 0.5) * 0.055 * att;
  return normalize(vec3(-nx, 1.0, -nz));
}

void main() {
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);
  vec3 L = normalize(uSunDir);

  vec3 N = waveNormal(vWorldPos.xz, uTime, dist);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  float shoal = smoothstep(2800.0, 320.0, length(vWorldPos.xz)) * 0.48;
  vec3 baseWater = mix(uWaterDeep, uWaterShallow, shoal);

  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 1.9, 0.0, 1.0));

  vec3 H = normalize(L + V);
  float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.42;
  float specSharp = pow(max(dot(N, H), 0.0), 280.0) * 2.2;

  vec3 col = mix(baseWater, skyRefl, clamp(0.14 + fresnel * 0.76, 0.0, 0.90));
  col += uSunColor * (specBroad + specSharp);

  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 1.45));
  col = mix(col, uFogColor, clamp(fogF, 0.0, 0.96));

  fragColor = vec4(col, 1.0);
}`;

const LIT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aMat;
layout(location = 4) in vec2 aUv;

uniform mat4 uModel;
uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vColor;
out vec2 vMat;
out vec2 vUv;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vColor = aColor;
  vMat = aMat;
  vUv = aUv;
  gl_Position = uViewProj * wp;
}`;

const LIT_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vColor;
in vec2 vMat;
in vec2 vUv;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uTint;
uniform float uFogScale;
uniform int uTexMode;
uniform sampler2D uDetailTex;

void main() {
  vec3 N = normalize(vNorm);
  vec3 L = normalize(uSunDir);
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);

  vec3 base = vColor * uTint;
  float gloss = vMat.x;
  float em = vMat.y;

  // Apply procedural PBR detail texture based on surface type
  if (uTexMode == 1) {
    // Terrain: dual-scale granite/pine/snow micro-albedo + subtle shoreline foam!
    vec3 tNear = texture(uDetailTex, vUv).rgb;
    vec3 tFar = texture(uDetailTex, vUv * 0.24).rgb;
    float detailMix = mix(tNear.r, tFar.r, smoothstep(420.0, 2600.0, dist));
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    float contrast = mix(0.68, 1.12, smoothstep(0.16, 0.48, slope));
    base *= mix(1.0, detailMix * 1.24, contrast * 0.72);

    // Subtle crisp alpine shoreline foam rim
    float shore = smoothstep(2.4, 0.15, abs(vWorldPos.y - 0.65)) * smoothstep(0.0, 0.65, vWorldPos.y);
    base = mix(base, vec3(0.86, 0.91, 0.93), shore * 0.44);

    // Subtle micro-normal relief from texture derivatives
    float bump = (tNear.r - 0.78) * 0.34 * (1.0 - smoothstep(350.0, 2100.0, dist));
    N = normalize(N + vec3(bump, 0.0, -bump * 0.7));
  } else if (uTexMode == 2 && em < 0.5) {
    // Fighter aircraft metallic riveted panel skin (keeps canopy glass & nav lights clean!)
    vec3 skin = texture(uDetailTex, vUv).rgb;
    float skinStrength = gloss > 0.88 ? 0.10 : 0.68;
    base *= mix(1.0, skin.r * 1.18, skinStrength);
    gloss = clamp(gloss * (0.85 + skin.r * 0.25), 0.0, 1.0);
  } else if (uTexMode == 3) {
    // Weathered asphalt runway & carrier non-skid flight deck
    vec3 deck = texture(uDetailTex, vUv).rgb;
    base *= mix(1.0, deck.r * 1.22, 0.78);
  }

  float ndl = max(dot(N, L), 0.0);
  float wrapDiff = max((dot(N, L) + 0.22) / 1.22, 0.0);
  vec3 hemi = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5);

  vec3 lit = base * (hemi * 0.84 + uSunColor * (ndl * 0.96 + wrapDiff * 0.15));

  if (gloss > 0.02) {
    vec3 H = normalize(L + V);
    float specPow = mix(14.0, 112.0, gloss);
    float spec = pow(max(dot(N, H), 0.0), specPow) * gloss * 1.22;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * gloss * 0.38;
    lit += uSunColor * spec + uAmbientSky * rim;
  }

  lit += base * em;

  float fogF = (1.0 - exp(-pow(dist * uFogDensity, 1.42))) * uFogScale;
  fogF *= (1.0 - clamp(em * 0.32, 0.0, 0.74));
  vec3 col = mix(lit, uFogColor, clamp(fogF, 0.0, 0.95));

  col = col / (col + vec3(0.86)) * 1.60;
  fragColor = vec4(col, 1.0);
}`;

const ADDITIVE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aMat;

uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vColor;
out float vEmissive;

void main() {
  vColor = aColor;
  vEmissive = aMat.y;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}`;

const ADDITIVE_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vEmissive;
uniform vec3 uTint;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor * uTint * max(1.0, vEmissive), uAlpha);
}`;

const TRAIL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aAlpha;
uniform mat4 uViewProj;
out float vAlpha;
void main() {
  vAlpha = aAlpha;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const TRAIL_FS = `#version 300 es
precision highp float;
in float vAlpha;
uniform vec3 uColor;
out vec4 fragColor;
void main() {
  fragColor = vec4(uColor, vAlpha);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile error: ${gl.getShaderInfoLog(s)}`);
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  return prog;
}

function createLitVao(gl, data, indices = null) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

  const stride = VERTEX_STRIDE * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 36);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 44);

  let ibo = null;
  let count = data.length / VERTEX_STRIDE;
  if (indices) {
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    count = indices.length;
  }
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, count, indexed: Boolean(indices) };
}

export class FlightRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 is required to run Kestrel Horizon.');
    this.gl = gl;

    this.textures = createProceduralTextures(gl);
    this.initPrograms();
    this.initStaticGeometry();
    this.identityMat = mat4Identity();
    this.tempModel = new Float32Array(16);
  }

  initPrograms() {
    const gl = this.gl;
    this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
    this.waterProg = createProgram(gl, WATER_VS, WATER_FS);
    this.litProg = createProgram(gl, LIT_VS, LIT_FS);
    this.addProg = createProgram(gl, ADDITIVE_VS, ADDITIVE_FS);
    this.trailProg = createProgram(gl, TRAIL_VS, TRAIL_FS);

    this.uSky = {
      invVP: gl.getUniformLocation(this.skyProg, 'uInvViewProj'),
      camPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
      sunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
      skyZenith: gl.getUniformLocation(this.skyProg, 'uSkyZenith'),
      skyMid: gl.getUniformLocation(this.skyProg, 'uSkyMid'),
      skyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
      cloudTop: gl.getUniformLocation(this.skyProg, 'uCloudTop'),
      cloudBottom: gl.getUniformLocation(this.skyProg, 'uCloudBottom'),
      sunGlow: gl.getUniformLocation(this.skyProg, 'uSunGlow'),
      time: gl.getUniformLocation(this.skyProg, 'uTime'),
    };

    this.uWater = {
      vp: gl.getUniformLocation(this.waterProg, 'uViewProj'),
      camPos: gl.getUniformLocation(this.waterProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.waterProg, 'uSunDir'),
      sunColor: gl.getUniformLocation(this.waterProg, 'uSunColor'),
      skyHorizon: gl.getUniformLocation(this.waterProg, 'uSkyHorizon'),
      skyZenith: gl.getUniformLocation(this.waterProg, 'uSkyZenith'),
      waterDeep: gl.getUniformLocation(this.waterProg, 'uWaterDeep'),
      waterShallow: gl.getUniformLocation(this.waterProg, 'uWaterShallow'),
      fogColor: gl.getUniformLocation(this.waterProg, 'uFogColor'),
      fogDensity: gl.getUniformLocation(this.waterProg, 'uFogDensity'),
      time: gl.getUniformLocation(this.waterProg, 'uTime'),
    };

    this.uLit = {
      model: gl.getUniformLocation(this.litProg, 'uModel'),
      vp: gl.getUniformLocation(this.litProg, 'uViewProj'),
      camPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
      sunDir: gl.getUniformLocation(this.litProg, 'uSunDir'),
      sunColor: gl.getUniformLocation(this.litProg, 'uSunColor'),
      ambSky: gl.getUniformLocation(this.litProg, 'uAmbientSky'),
      ambGround: gl.getUniformLocation(this.litProg, 'uAmbientGround'),
      fogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
      fogDensity: gl.getUniformLocation(this.litProg, 'uFogDensity'),
      tint: gl.getUniformLocation(this.litProg, 'uTint'),
      fogScale: gl.getUniformLocation(this.litProg, 'uFogScale'),
      texMode: gl.getUniformLocation(this.litProg, 'uTexMode'),
      detailTex: gl.getUniformLocation(this.litProg, 'uDetailTex'),
    };

    this.uAdd = {
      model: gl.getUniformLocation(this.addProg, 'uModel'),
      vp: gl.getUniformLocation(this.addProg, 'uViewProj'),
      tint: gl.getUniformLocation(this.addProg, 'uTint'),
      alpha: gl.getUniformLocation(this.addProg, 'uAlpha'),
    };

    this.uTrail = {
      vp: gl.getUniformLocation(this.trailProg, 'uViewProj'),
      color: gl.getUniformLocation(this.trailProg, 'uColor'),
    };
  }

  initStaticGeometry() {
    const gl = this.gl;

    this.skyVao = gl.createVertexArray();
    gl.bindVertexArray(this.skyVao);
    const skyVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const S = 18000;
    const waterVerts = new Float32Array([
      -S, WORLD.seaLevel, -S,
      -S, WORLD.seaLevel, S,
      S, WORLD.seaLevel, -S,
      S, WORLD.seaLevel, -S,
      -S, WORLD.seaLevel, S,
      S, WORLD.seaLevel, S,
    ]);
    this.waterVao = gl.createVertexArray();
    gl.bindVertexArray(this.waterVao);
    const waterVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, waterVbo);
    gl.bufferData(gl.ARRAY_BUFFER, waterVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const terrain = buildTerrainMesh(232);
    this.terrainMesh = createLitVao(gl, terrain.verts, terrain.indices);

    const airfields = buildAirfieldsMesh();
    this.airfieldsDeckMesh = createLitVao(gl, airfields.deck);
    this.airfieldsPropsMesh = createLitVao(gl, airfields.props);

    const carrier = buildCarrierMesh();
    this.carrierDeckMesh = createLitVao(gl, carrier.deck);
    this.carrierHullMesh = createLitVao(gl, carrier.hull);

    this.bridgeMesh = createLitVao(gl, buildBridgeMesh());

    const ringParts = buildRingGateMesh();
    this.ringSolidMesh = createLitVao(gl, ringParts.solid);
    this.ringGlowMesh = createLitVao(gl, ringParts.glow);
    this.lampMesh = createLitVao(gl, buildUnitLampMesh());

    // Build all 3 selectable fighter jets + 3D cockpit
    const allAc = buildAllAircraftMeshes();
    this.jetMeshes = {};
    for (const [id, parts] of Object.entries(allAc.jets)) {
      this.jetMeshes[id] = {
        body: createLitVao(gl, parts.body),
        gear: createLitVao(gl, parts.gear),
        flaps: createLitVao(gl, parts.flaps),
        burnerOuter: createLitVao(gl, parts.burnerOuter),
        burnerCore: createLitVao(gl, parts.burnerCore),
      };
    }
    this.cockpitMesh = createLitVao(gl, allAc.cockpit);
    this.cockpitGlassMesh = createLitVao(gl, allAc.cockpitGlass);

    this.trailVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailVao);
    this.trailVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
  }

  drawLit(mesh, modelMat, tint = [1, 1, 1], fogScale = 1.0, texMode = 0, texture = null) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uLit.model, false, modelMat);
    gl.uniform3fv(this.uLit.tint, tint);
    gl.uniform1f(this.uLit.fogScale, fogScale);
    gl.uniform1i(this.uLit.texMode, texMode);
    if (texture) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(this.uLit.detailTex, 0);
    }
    gl.bindVertexArray(mesh.vao);
    if (mesh.indexed) {
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
  }

  render(camera, ac, mission, timeSec, renderPos = ac.pos, renderQuat = ac.quat) {
    const gl = this.gl;
    const preset = ATMOSPHERE_PRESETS[mission.def.atmosphere] ?? ATMOSPHERE_PRESETS.golden;
    const sunDir = v3Norm(preset.sunDir);
    const jet = this.jetMeshes[ac.aircraftId] ?? this.jetMeshes.kf21;

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 1. Atmospheric Sky Dome with Backlit Cumulus Clouds
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.uSky.invVP, false, camera.invViewProj);
    gl.uniform3fv(this.uSky.camPos, camera.pos);
    gl.uniform3fv(this.uSky.sunDir, sunDir);
    gl.uniform3fv(this.uSky.sunColor, preset.sunColor);
    gl.uniform3fv(this.uSky.skyZenith, preset.skyZenith);
    gl.uniform3fv(this.uSky.skyMid, preset.skyMid);
    gl.uniform3fv(this.uSky.skyHorizon, preset.skyHorizon);
    gl.uniform3fv(this.uSky.cloudTop, preset.cloudTop);
    gl.uniform3fv(this.uSky.cloudBottom, preset.cloudBottom);
    gl.uniform1f(this.uSky.sunGlow, preset.sunGlowStrength);
    gl.uniform1f(this.uSky.time, timeSec);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);

    // 2. Animated Sunlit Ocean
    gl.useProgram(this.waterProg);
    gl.uniformMatrix4fv(this.uWater.vp, false, camera.viewProj);
    gl.uniform3fv(this.uWater.camPos, camera.pos);
    gl.uniform3fv(this.uWater.sunDir, sunDir);
    gl.uniform3fv(this.uWater.sunColor, preset.sunColor);
    gl.uniform3fv(this.uWater.skyHorizon, preset.skyHorizon);
    gl.uniform3fv(this.uWater.skyZenith, preset.skyZenith);
    gl.uniform3fv(this.uWater.waterDeep, preset.waterDeep);
    gl.uniform3fv(this.uWater.waterShallow, preset.waterShallow);
    gl.uniform3fv(this.uWater.fogColor, preset.fogColor);
    gl.uniform1f(this.uWater.fogDensity, preset.fogDensity);
    gl.uniform1f(this.uWater.time, timeSec);
    gl.bindVertexArray(this.waterVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 3. Textured Lit World Geometry
    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.uLit.vp, false, camera.viewProj);
    gl.uniform3fv(this.uLit.camPos, camera.pos);
    gl.uniform3fv(this.uLit.sunDir, sunDir);
    gl.uniform3fv(this.uLit.sunColor, preset.sunColor);
    gl.uniform3fv(this.uLit.ambSky, preset.ambientSky);
    gl.uniform3fv(this.uLit.ambGround, preset.ambientGround);
    gl.uniform3fv(this.uLit.fogColor, preset.fogColor);
    gl.uniform1f(this.uLit.fogDensity, preset.fogDensity);

    // Textured alpine terrain
    this.drawLit(this.terrainMesh, this.identityMat, [1, 1, 1], 1.0, 1, this.textures.terrain);
    // Weathered textured runways & carrier deck
    this.drawLit(this.airfieldsDeckMesh, this.identityMat, [1, 1, 1], 1.0, 3, this.textures.runway);
    this.drawLit(this.carrierDeckMesh, this.identityMat, [1, 1, 1], 1.0, 3, this.textures.runway);
    // Airbase buildings, markings, carrier hull/island, and Storm Fjord Suspension Bridge
    this.drawLit(this.airfieldsPropsMesh, this.identityMat, [1, 1, 1], 1.0, 0);
    this.drawLit(this.carrierHullMesh, this.identityMat, [1, 1, 1], 1.0, 2, this.textures.aircraft);
    this.drawLit(this.bridgeMesh, this.identityMat, [1, 1, 1], 1.0, 0);

    // Live 4-lamp PAPI glideslope indicators at each airfield
    for (const field of AIRFIELDS) {
      const { lamps } = computePapiLamps(field, renderPos);
      for (const lamp of lamps) {
        mat4FromRTS([0, 0, 0, 1], lamp.pos, [3.4, 2.5, 3.4], this.tempModel);
        this.drawLit(this.lampMesh, this.tempModel, lamp.color, 0.28, 0);
      }
    }

    // Mission Target Rings
    const rings = mission.def.rings;
    for (let i = mission.activeRingIndex; i < Math.min(rings.length, mission.activeRingIndex + 4); i++) {
      const r = rings[i];
      const isNext = i === mission.activeRingIndex;
      const pulse = isNext ? 1.0 + Math.sin(timeSec * 4.2) * 0.03 : 0.92;
      const qBase = quatFromHeadingPitchRoll(r.headingDeg, 0, 0);
      const qSpin = quatFromAxisAngle([0, 0, 1], timeSec * (isNext ? 0.55 : 0.2));
      const qRing = quatMul(qBase, qSpin);
      mat4FromRTS(qRing, [r.x, r.y, r.z], [r.radius * pulse, r.radius * pulse, r.radius * pulse], this.tempModel);
      const tint = isNext ? [1.0, 0.98, 0.92] : [0.40, 0.78, 0.65];
      this.drawLit(this.ringSolidMesh, this.tempModel, tint, 0.42, 0);
    }

    // Player Aircraft (using interpolated renderPos & renderQuat for silky 144Hz/240Hz motion!)
    const acModel = mat4FromRTS(renderQuat, renderPos, [1, 1, 1], new Float32Array(16));
    if (camera.mode === CAMERA_MODES.COCKPIT) {
      this.drawLit(this.cockpitMesh, acModel, [1, 1, 1], 0.0, 2, this.textures.aircraft);
    } else {
      this.drawLit(jet.body, acModel, [1, 1, 1], 0.48, 2, this.textures.aircraft);
      if (ac.gearPos > 0.03) {
        const gearLocal = mat4FromRTS([0, 0, 0, 1], [0, (1 - ac.gearPos) * 1.15, 0], [1, ac.gearPos, 1]);
        const gearWorld = mat4Mul(acModel, gearLocal);
        this.drawLit(jet.gear, gearWorld, [1, 1, 1], 0.48, 0);
      }
      if (ac.flapPos > 0.03) {
        const pivotZ = ac.aircraftId === 'vx14' ? 2.85 : ac.aircraftId === 'a12' ? 1.48 : 2.15;
        const angle = degToRad(ac.flapPos * 24);
        const flapQ = quatFromAxisAngle([1, 0, 0], -angle);
        const toPivot = mat4FromRTS([0, 0, 0, 1], [0, -0.06, pivotZ], [1, 1, 1]);
        const rotPivot = mat4FromRTS(flapQ, [0, 0, 0], [1, 1, 1]);
        const fromPivot = mat4FromRTS([0, 0, 0, 1], [0, 0.06, -pivotZ], [1, 1, 1]);
        const flapLocal = mat4Mul(toPivot, mat4Mul(rotPivot, fromPivot));
        const flapWorld = mat4Mul(acModel, flapLocal);
        this.drawLit(jet.flaps, flapWorld, [1, 1, 1], 0.48, 2, this.textures.aircraft);
      }
    }

    // 4. Additive & Translucent Pass (HUD Combiner Glass, Ring Halos, Mach-Diamond Afterburners)
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(this.addProg);
    gl.uniformMatrix4fv(this.uAdd.vp, false, camera.viewProj);

    // Translucent phosphor-green HUD combiner glass in Cockpit View
    if (camera.mode === CAMERA_MODES.COCKPIT) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(this.uAdd.model, false, acModel);
      gl.uniform3fv(this.uAdd.tint, [0.22, 0.96, 0.52]);
      gl.uniform1f(this.uAdd.alpha, 0.09);
      gl.bindVertexArray(this.cockpitGlassMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.cockpitGlassMesh.count);
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    for (let i = mission.activeRingIndex; i < Math.min(rings.length, mission.activeRingIndex + 3); i++) {
      const r = rings[i];
      const isNext = i === mission.activeRingIndex;
      const qRing = quatFromHeadingPitchRoll(r.headingDeg, 0, 0);
      const pulse = isNext ? 1.0 + Math.sin(timeSec * 4.2) * 0.035 : 0.94;
      mat4FromRTS(qRing, [r.x, r.y, r.z], [r.radius * pulse, r.radius * pulse, r.radius * pulse], this.tempModel);
      gl.uniformMatrix4fv(this.uAdd.model, false, this.tempModel);
      gl.uniform3fv(this.uAdd.tint, isNext ? [0.45, 1.0, 0.65] : [0.28, 0.85, 0.72]);
      gl.uniform1f(this.uAdd.alpha, isNext ? 0.24 : 0.10);
      gl.bindVertexArray(this.ringGlowMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.ringGlowMesh.count);
    }

    // Multi-ring Mach-diamond afterburner plumes
    if (camera.mode !== CAMERA_MODES.COCKPIT && ac.throttle > 0.25 && ac.fuel > 0) {
      const flicker = 0.95 + Math.sin(timeSec * 52.0) * 0.05;
      const flameLen = (0.36 + ac.throttle * 0.76) * flicker;
      const flameRad = 0.78 + Math.max(0, ac.throttle - 0.8) * 0.42;
      const localBurn = mat4FromRTS([0, 0, 0, 1], [0, 0, 0], [flameRad, flameRad, flameLen]);
      const burnWorld = mat4Mul(acModel, localBurn);

      gl.uniformMatrix4fv(this.uAdd.model, false, burnWorld);
      gl.uniform3fv(this.uAdd.tint, ac.afterburnerActive ? [1.0, 0.56, 0.16] : [1.0, 0.42, 0.14]);
      gl.uniform1f(this.uAdd.alpha, ac.afterburnerActive ? 0.68 : 0.34);
      gl.bindVertexArray(jet.burnerOuter.vao);
      gl.drawArrays(gl.TRIANGLES, 0, jet.burnerOuter.count);

      gl.uniform3fv(this.uAdd.tint, [0.76, 0.94, 1.0]);
      gl.uniform1f(this.uAdd.alpha, ac.afterburnerActive ? 0.88 : 0.42);
      gl.bindVertexArray(jet.burnerCore.vao);
      gl.drawArrays(gl.TRIANGLES, 0, jet.burnerCore.count);
    }

    // 5. Delicate Wingtip Vapor Contrails
    if (camera.mode !== CAMERA_MODES.COCKPIT && ac.trailsL.length > 2) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.trailProg);
      gl.uniformMatrix4fv(this.uTrail.vp, false, camera.viewProj);
      gl.uniform3fv(this.uTrail.color, mission.def.atmosphere === 'storm' ? [0.92, 0.84, 0.78] : [0.98, 0.97, 0.95]);
      gl.bindVertexArray(this.trailVao);
      for (const pts of [ac.trailsL, ac.trailsR]) {
        const verts = buildTrailVertices(pts, 0.22);
        if (verts.length > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this.trailVbo);
          gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, verts.length / 4);
        }
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
