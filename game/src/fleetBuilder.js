// Three.js PBR Naval Theater: Sunset Atmospheric Sky Dome, Shimmering Open Ocean Shader,
// Friendly Carrier Strike Group (CVN-09 VANGUARD + Escorts), Hostile Fleet (CV-77 IRONCLAD + Cruisers),
// distant volcanic horizon silhouettes, and holographic glideslope rings.

import * as THREE from '../vendor/three.module.min.js';
import {
  ATMOSPHERE_PRESETS,
  ENEMY_CARRIER,
  ENEMY_ESCORTS,
  FRIENDLY_CARRIER,
  FRIENDLY_ESCORTS,
} from './config.js';
import { degToRad } from './math3d.js';

// 1. Custom GLSL Atmospheric Sunset & Backlit Storm Cloud Sky Dome
export function buildSkyDome() {
  const geo = new THREE.SphereGeometry(14500, 36, 24);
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
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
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
        vec3 dir = normalize(vDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.24, elev));
        sky = mix(sky, uSkyZenith, smoothstep(0.18, 0.78, elev));

        vec3 sunD = normalize(uSunDir);
        float sunDot = max(dot(dir, sunD), 0.0);
        float halo = pow(sunDot, 8.0) * 0.48 * uSunGlow;
        float tightHalo = pow(sunDot, 90.0) * 0.85 * uSunGlow;
        float sunDisk = smoothstep(0.9984, 0.9993, sunDot) * 2.6 * uSunGlow;
        sky += uSunColor * (halo + tightHalo + sunDisk);

        // Warm sunset horizon scattering band
        sky += uSkyHorizon * exp(-abs(dir.y) * 8.5) * 0.28;

        // Backlit dramatic sunset cumulus & high storm cloud deck
        if (dir.y > 0.012) {
          vec2 uv = dir.xz / (dir.y + 0.14) * 0.85 + vec2(uTime * 0.0032, -uTime * 0.0018);
          float baseC = fbm(uv * 1.55);
          float detailC = fbm(uv * 3.5 + vec2(4.2, -2.1));
          float density = smoothstep(0.45, 0.78, baseC * 0.74 + detailC * 0.26);

          vec2 sunStep = sunD.xz / (sunD.y + 0.34) * 0.12;
          float lightSample = fbm((uv + sunStep) * 1.55);
          float lit = clamp((baseC - lightSample) * 2.8 + 0.54, 0.0, 1.0);
          float silver = pow(sunDot, 6.0) * 0.75 * (1.0 - density * 0.45);

          vec3 cCol = mix(uCloudBottom, uCloudTop, lit) + uSunColor * silver;
          float hFade = smoothstep(0.012, 0.15, dir.y) * smoothstep(0.96, 0.52, dir.y);
          sky = mix(sky, cCol, density * hFade * 0.88);
        }

        if (dir.y < 0.0) {
          sky = mix(uSkyHorizon * 0.72, uSkyZenith * 0.28, smoothstep(0.0, -0.25, dir.y));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

// 2. Photorealistic Animated Sunset Ocean Shader (multi-octave wave normals + golden specular track!)
export function buildOceanMesh() {
  const geo = new THREE.PlaneGeometry(34000, 34000, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.84, 0.19, -0.51).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.78, 0.52) },
      uSkyHorizon: { value: new THREE.Color(0.96, 0.56, 0.30) },
      uSkyZenith: { value: new THREE.Color(0.06, 0.13, 0.28) },
      uWaterDeep: { value: new THREE.Color(0.02, 0.09, 0.17) },
      uWaterShallow: { value: new THREE.Color(0.05, 0.20, 0.30) },
      uFogColor: { value: new THREE.Color(0.64, 0.46, 0.38) },
      uFogDensity: { value: 0.000105 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      vec3 oceanNormal(vec2 p, float t, float dist) {
        float nearFade = 1.0 - smoothstep(260.0, 2600.0, dist);
        float swellA = wNoise(p * 0.012 + vec2(t * 0.18, -t * 0.11));
        float swellB = wNoise(p * 0.036 + vec2(-t * 0.26, t * 0.22));
        float chop   = wNoise(p * 0.115 + vec2(t * 0.42, t * 0.34));
        float micro  = wNoise(p * 0.280 - vec2(t * 0.65, -t * 0.48));

        float swellA2 = wNoise(p * 0.012 + vec2(5.1 + t * 0.16, 2.7 - t * 0.12));
        float swellB2 = wNoise(p * 0.036 + vec2(8.3 - t * 0.24, 1.9 + t * 0.20));
        float chop2   = wNoise(p * 0.115 + vec2(3.4 + t * 0.38, 6.2 + t * 0.31));

        float nx = (swellA - 0.5) * 0.14 + (swellB - 0.5) * 0.11 + (chop - 0.5) * 0.08 * nearFade + (micro - 0.5) * 0.04 * nearFade;
        float nz = (swellA2 - 0.5) * 0.14 + (swellB2 - 0.5) * 0.11 + (chop2 - 0.5) * 0.08 * nearFade;
        return normalize(vec3(-nx, 1.0, -nz));
      }

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.001);
        vec3 L = normalize(uSunDir);
        vec3 N = oceanNormal(vWorldPos.xz, uTime, dist);

        // Rich Fresnel sky reflection + deep Pacific swell tint
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);
        float crest = smoothstep(0.62, 0.88, N.x + N.z + 0.72) * (1.0 - smoothstep(200.0, 1400.0, dist));
        vec3 waterCol = mix(uWaterDeep, uWaterShallow, clamp(0.28 + crest * 0.45, 0.0, 1.0));

        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 2.1, 0.0, 1.0));

        // Shimmering golden-amber sunset sun-path glitter across the waves!
        vec3 H = normalize(L + V);
        float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.55;
        float specGlint = pow(max(dot(N, H), 0.0), 220.0) * 3.4;

        vec3 col = mix(waterCol, skyRefl, clamp(0.16 + fresnel * 0.78, 0.0, 0.92));
        col += uSunColor * (specBroad + specGlint);

        // Subtle wind whitecap flecks up close
        float whitecap = smoothstep(0.14, 0.22, abs(N.x) + abs(N.z)) * (1.0 - smoothstep(150.0, 1100.0, dist));
        col = mix(col, vec3(0.86, 0.90, 0.94), whitecap * 0.22);

        // Seamless horizon haze fade into sky dome
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 1.48));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.98));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

// Open-ocean Pacific horizon (zero low-poly horizon pyramids — pure gleaming sunset ocean!)
export function buildHorizonSilhouettes() {
  return new THREE.Group();
}

// 3. Detailed Three.js PBR Aircraft Carrier (Friendly CVN-09 VANGUARD & Hostile CV-77 IRONCLAD)
export function buildCarrierGroup(cfg, textures, hostile = false) {
  const root = new THREE.Group();
  root.position.set(cfg.x, 0, cfg.z);
  // Convention: headingDeg 0 = North (-Z), 90 = East (+X); local +X = forward bow, local -X = stern!
  root.rotation.y = degToRad(90 - cfg.headingDeg);

  const L = cfg.length;
  const W = cfg.width;
  const H = cfg.elevation;

  const hullMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x2c303a : 0x45505e,
    map: textures.aircraftSkin,
    metalness: 0.52,
    roughness: 0.46,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x6e1f1c, metalness: 0.25, roughness: 0.65 });
  const deckMat = new THREE.MeshStandardMaterial({
    map: hostile ? textures.enemyDeck : textures.friendlyDeck,
    metalness: 0.18,
    roughness: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0xd44828 : 0x2a94a8,
    emissive: hostile ? 0x441208 : 0x0e3842,
    metalness: 0.92,
    roughness: 0.12,
  });

  // Main flight deck surface (exact top Y = cfg.elevation)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 1.4, W), deckMat);
  deck.position.set(0, H - 0.7, 0);
  root.add(deck);

  // Cantilevered angled port sponson overhang
  const sponson = new THREE.Mesh(new THREE.BoxGeometry(L * 0.62, 1.2, 12), hullMat);
  sponson.position.set(-L * 0.06, H - 1.2, -W * 0.5 - 3.5);
  sponson.rotation.y = 0.06;
  root.add(sponson);

  // Flared armored warship lower hull + red waterline boot-top
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(L - 36, H - 4.2, W - 18), hullMat);
  lowerHull.position.set(0, (H - 4.2) * 0.5 + 3.0, 0);
  root.add(lowerHull);

  const boot = new THREE.Mesh(new THREE.BoxGeometry(L - 44, 3.6, W - 22), bootMat);
  boot.position.set(0, 1.6, 0);
  root.add(boot);

  // Tapered armored bow wedge
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.34, W * 0.22, H - 1.5, 4), hullMat);
  bow.rotation.y = Math.PI * 0.25;
  bow.scale.set(1.25, 1.0, 1.0);
  bow.position.set(L * 0.5 - 16, (H - 1.5) * 0.5, 0);
  root.add(bow);

  // Twin blast deflectors behind forward catapults
  for (const bz of [-8, 9]) {
    const jbd = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.2, 9.5), hullMat);
    jbd.position.set(22, H + 0.8, bz);
    jbd.rotation.z = -0.35;
    root.add(jbd);
  }

  // Starboard Armored Island Superstructure + Bridge Cab + Spinning Radar Mast!
  const island = new THREE.Group();
  island.position.set(34, H, W * 0.5 - 8.5);
  const islBase = new THREE.Mesh(new THREE.BoxGeometry(54, 17, 13), hullMat);
  islBase.position.y = 8.5;
  island.add(islBase);

  const islUpper = new THREE.Mesh(new THREE.BoxGeometry(34, 9, 12), hullMat);
  islUpper.position.set(4, 21.5, 0);
  island.add(islUpper);

  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(24, 3.6, 12.6), glassMat);
  bridgeWin.position.set(6, 21.8, 0);
  island.add(bridgeWin);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 16, 8), hullMat);
  mast.position.set(2, 33, 0);
  island.add(mast);

  // Rotating air-search radar bar!
  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.0, 17),
    new THREE.MeshStandardMaterial({ color: 0xd8e0e8, metalness: 0.7, roughness: 0.3 }),
  );
  radarBar.position.set(2, 40.5, 0);
  island.add(radarBar);

  // Masthead red aviation obstruction light
  const mastLamp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.flareSprite,
      color: 0xff2822,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  mastLamp.scale.set(8, 8, 1);
  mastLamp.position.set(2, 43, 0);
  island.add(mastLamp);
  root.add(island);

  // Glowing Flight Deck Edge Lights + Stern Approach Bar + Optical Landing System (Meatball/PAPI)!
  const edgeCol = hostile ? 0xff4426 : 0xffcc44;
  for (let x = -L * 0.48; x <= L * 0.48; x += 28) {
    for (const z of [-W * 0.48, W * 0.48]) {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.flareSprite,
          color: edgeCol,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spr.scale.set(5.5, 5.5, 1);
      spr.position.set(x, H + 1.0, z);
      root.add(spr);
    }
  }
  // Stern green threshold landing lamps
  for (let z = -W * 0.40; z <= W * 0.36; z += 9) {
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.flareSprite,
        color: hostile ? 0xff3028 : 0x38ff7a,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    spr.scale.set(6.0, 6.0, 1);
    spr.position.set(-L * 0.495, H + 1.1, z);
    root.add(spr);
  }

  // Live 4-lamp Optical Glideslope (PAPI/Meatball) on port sponson of friendly carrier!
  const papiSprites = [];
  if (!hostile) {
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.flareSprite,
        color: 0xfff8e4,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(9.5, 9.5, 1);
      spr.position.set(-L * 0.24, H + 2.5, -W * 0.52 - i * 4.2);
      root.add(spr);
      papiSprites.push(spr);
    }
  }

  // White foaming ocean wake ribbon trailing behind stern!
  const wakeGeo = new THREE.PlaneGeometry(360, W * 0.82);
  wakeGeo.rotateX(-Math.PI * 0.5);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xcde2ee,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(-L * 0.5 - 165, 0.35, 0);
  root.add(wake);

  root.userData = { radarBar, papiSprites };
  return root;
}

// 4. Guided-Missile Escort Destroyer / AA Cruiser
export function buildDestroyerGroup(cfg, textures, hostile = false) {
  const root = new THREE.Group();
  root.position.set(cfg.x, 0, cfg.z);
  root.rotation.y = degToRad(90 - cfg.headingDeg);

  const L = cfg.length;
  const W = cfg.width;
  const hullMat = new THREE.MeshStandardMaterial({
    color: hostile ? 0x323640 : 0x4c5866,
    map: textures.aircraftSkin,
    metalness: 0.52,
    roughness: 0.44,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x6b201c, roughness: 0.65 });

  // Tapered destroyer hull + waterline
  const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, 9.5, W), hullMat);
  hull.position.set(-6, 5.2, 0);
  root.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(W * 0.62, L * 0.32, 4), hullMat);
  bow.rotation.z = -Math.PI * 0.5;
  bow.rotation.x = Math.PI * 0.25;
  bow.position.set(L * 0.46, 5.4, 0);
  root.add(bow);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(L * 0.80, 2.5, W - 2), bootMat);
  boot.position.set(-4, 1.1, 0);
  root.add(boot);

  // Bridge superstructure + radar mast + forward 127mm deck gun
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(38, 12, W * 0.72), hullMat);
  bridge.position.set(8, 15.5, 0);
  root.add(bridge);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.8, 16, 6), hullMat);
  mast.position.set(12, 28, 0);
  root.add(mast);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 6), hullMat);
  turret.position.set(42, 11.5, 0);
  root.add(turret);

  // Masthead nav/AA glow
  const lamp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.flareSprite,
      color: hostile ? 0xff3b22 : 0x42e8ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lamp.scale.set(7.5, 7.5, 1);
  lamp.position.set(12, 36.5, 0);
  root.add(lamp);

  // Ocean stern wake foam
  const wakeGeo = new THREE.PlaneGeometry(185, W * 0.95);
  wakeGeo.rotateX(-Math.PI * 0.5);
  const wake = new THREE.Mesh(
    wakeGeo,
    new THREE.MeshBasicMaterial({ color: 0xcde2ee, transparent: true, opacity: 0.30, depthWrite: false }),
  );
  wake.position.set(-L * 0.5 - 82, 0.30, 0);
  root.add(wake);

  return root;
}

// 5. Sleek Military Holographic Guidance Ring
export function buildGuidanceRingMesh() {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.042, 12, 36),
    new THREE.MeshBasicMaterial({ color: 0x38ff7a, transparent: true, opacity: 0.82 }),
  );
  group.add(torus);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.12, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38ff7a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(halo);

  const bracketMat = new THREE.MeshBasicMaterial({ color: 0xffb000 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(k % 2 === 0 ? 0.11 : 0.24, k % 2 === 0 ? 0.24 : 0.11, 0.16), bracketMat);
    b.position.set(Math.cos(a) * 1.10, Math.sin(a) * 1.10, 0);
    group.add(b);
  }
  return group;
}

export function buildNavalTheater(textures) {
  const sky = buildSkyDome();
  const ocean = buildOceanMesh();
  const horizon = buildHorizonSilhouettes();

  const friendlyCarrier = buildCarrierGroup(FRIENDLY_CARRIER, textures, false);
  const friendlyEscorts = FRIENDLY_ESCORTS.map((e) => buildDestroyerGroup(e, textures, false));
  const enemyCarrier = buildCarrierGroup(ENEMY_CARRIER, textures, true);
  const enemyEscorts = ENEMY_ESCORTS.map((e) => buildDestroyerGroup(e, textures, true));

  const shipMeshes = new Map();
  shipMeshes.set(ENEMY_CARRIER.id, enemyCarrier);
  ENEMY_ESCORTS.forEach((e, idx) => shipMeshes.set(e.id, enemyEscorts[idx]));

  return {
    sky,
    ocean,
    horizon,
    friendlyCarrier,
    friendlyEscorts,
    enemyCarrier,
    enemyEscorts,
    shipMeshes,
  };
}

export function applyAtmospherePreset(theater, presetKey) {
  const p = ATMOSPHERE_PRESETS[presetKey] ?? ATMOSPHERE_PRESETS.sunset;
  const sunVec = new THREE.Vector3(...p.sunDir).normalize();

  const su = theater.sky.material.uniforms;
  su.uSunDir.value.copy(sunVec);
  su.uSunColor.value.setRGB(...p.sunColor);
  su.uSkyZenith.value.setRGB(...p.skyZenith);
  su.uSkyMid.value.setRGB(...p.skyMid);
  su.uSkyHorizon.value.setRGB(...p.skyHorizon);
  su.uCloudTop.value.setRGB(...p.cloudTop);
  su.uCloudBottom.value.setRGB(...p.cloudBottom);
  su.uSunGlow.value = p.sunGlow;

  const ou = theater.ocean.material.uniforms;
  ou.uSunDir.value.copy(sunVec);
  ou.uSunColor.value.setRGB(...p.sunColor);
  ou.uSkyHorizon.value.setRGB(...p.skyHorizon);
  ou.uSkyZenith.value.setRGB(...p.skyZenith);
  ou.uWaterDeep.value.setRGB(...p.waterDeep);
  ou.uWaterShallow.value.setRGB(...p.waterShallow);
  ou.uFogColor.value.setRGB(...p.fogColor);
  ou.uFogDensity.value = p.fogDensity;

  return { preset: p, sunVec };
}
