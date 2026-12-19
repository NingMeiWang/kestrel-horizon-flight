// Kestrel Horizon V4 — Pure Three.js Volumetric & PBR Naval Air Combat Renderer:
// ACESFilmicToneMapping + dynamic PMREM sky reflections + Gerstner/Nyquist ocean + Kelvin ship wakes +
// volumetric FBM flak/fire/smoke puffs + Mach shock-diamond afterburners + LERX/PG vapor +
// UV-mapped curling smoke ribbons + 3D fighter cockpit with live avionics + folded-wing deck air wing.

import * as THREE from '../vendor/three.module.min.js';
import { CAMERA_MODES, FRIENDLY_CARRIER } from './config.js';
import { clamp, degToRad } from './math3d.js';
import { computeCarrierPapi } from './aerodynamics.js';
import { createNavalTextures } from './textures.js';
import { updateOceanMesh, updateShipWake } from './oceanShader.js';
import {
  createVolumetricPuffMesh,
  updateVolumetricPuff,
  updateAfterburnerPlume,
  updateTransonicVapor,
  createSmokeRibbonMaterial,
} from './skyAndVfxShaders.js';
import {
  buildAllPlayerAircraft,
  buildEnemyFighterMesh,
  buildParkedDeckJetMesh,
} from './aircraftBuilder.js';
import { buildCockpitGroup, updateCockpitAvionics } from './cockpitBuilder.js';
import { applyAtmospherePreset, buildGuidanceRingMesh, buildNavalTheater } from './fleetBuilder.js';

export class FlightRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1); // Main loop sizes backing buffer explicitly
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.00;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.threeCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.35, 22000);
    this.textures = createNavalTextures();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    for (const k of ['aircraftSkin', 'aircraftNormal', 'aircraftRoughness', 'friendlyDeck', 'enemyDeck', 'deckNormal', 'deckRoughness']) {
      if (this.textures[k]) this.textures[k].anisotropy = maxAniso;
    }

    // Lighting rig: sunset sun + cool sky fill + ocean-bounce hemisphere so metallic airframes gleam crisply
    this.sunLight = new THREE.DirectionalLight(0xffcb8c, 2.9);
    this.sunLight.position.set(840, 190, -510);
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xaac8f0, 1.42);
    this.fillLight.position.set(-520, 460, 380);
    this.scene.add(this.fillLight);

    this.hemiLight = new THREE.HemisphereLight(0x8bb4de, 0x2c3e52, 1.48);
    this.scene.add(this.hemiLight);

    this.sunDir = new THREE.Vector3(0.84, 0.19, -0.51).normalize();
    this.sunColor = new THREE.Color(1.0, 0.78, 0.52);
    this.envRT = null;

    // Naval theater (Rayleigh/Mie sky dome, Gerstner/FBM ocean, asymmetric carriers & destroyers)
    this.theater = buildNavalTheater(this.textures);
    this.scene.add(this.theater.sky);
    this.scene.add(this.theater.ocean);
    this.scene.add(this.theater.horizon);
    this.scene.add(this.theater.friendlyCarrier);
    for (const esc of this.theater.friendlyEscorts) this.scene.add(esc);
    this.scene.add(this.theater.enemyCarrier);
    for (const esc of this.theater.enemyEscorts) this.scene.add(esc);

    // Mount folded-wing Carrier Air-Wing jets onto CVN-09 (all 5 slots) and CV-77 (3 slots)
    const fSlots = this.theater.friendlyCarrier.userData?.parkedJetSlots ?? [];
    for (let idx = 0; idx < fSlots.length; idx++) {
      const slot = fSlots[idx];
      const jet = buildParkedDeckJetMesh(this.textures, idx);
      jet.position.set(slot.x, slot.y, slot.z);
      jet.rotation.y = slot.rotY;
      this.theater.friendlyCarrier.add(jet);
    }
    const eSlots = (this.theater.enemyCarrier.userData?.parkedJetSlots ?? []).slice(0, 3);
    for (let idx = 0; idx < eSlots.length; idx++) {
      const slot = eSlots[idx];
      const jet = buildParkedDeckJetMesh(this.textures, idx + 1);
      jet.position.set(slot.x, slot.y, slot.z);
      jet.rotation.y = slot.rotY;
      this.theater.enemyCarrier.add(jet);
    }

    // Initial PMREM environment bake from procedural sky dome (re-baked on atmosphere switches!)
    this.bakeSkyEnvironment();

    // 3 selectable PBR lofted fighter jets + dedicated V4 3D cockpit with live MFDs & UFC
    this.playerModels = buildAllPlayerAircraft(this.textures);
    for (const id of ['kf21', 'vx14', 'a12']) {
      this.playerModels[id].root.visible = false;
      this.scene.add(this.playerModels[id].root);
    }
    this.cockpitGroup = buildCockpitGroup(this.textures);
    this.cockpitGroup.visible = false;
    this.scene.add(this.cockpitGroup);

    // Dynamic muzzle flash light on nose gun
    this.muzzleLight = new THREE.PointLight(0xffb844, 0, 28, 1.5);
    this.scene.add(this.muzzleLight);

    // Guidance ring pool (up to 4 rings)
    this.ringPool = [];
    for (let i = 0; i < 4; i++) {
      const r = buildGuidanceRingMesh();
      r.visible = false;
      this.scene.add(r);
      this.ringPool.push(r);
    }

    // Enemy fighter pool (up to 6 lofted Su-57/MiG-29 bandits)
    this.enemyFighterPool = [];
    for (let i = 0; i < 6; i++) {
      const m = buildEnemyFighterMesh(this.textures);
      m.userData.burnerGroup =
        m.userData.burnerGroup ?? m.children.find((c) => c.userData && c.userData.nozzleGroups) ?? null;
      m.visible = false;
      this.scene.add(m);
      this.enemyFighterPool.push(m);
    }

    // Pre-allocated scratch vectors for per-frame tracer alignment
    this._tmpPos = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();

    // V4 Volumetric VFX pools
    this.initCombatVfxPools();
    this.activeAtmosphere = null;
  }

  bakeSkyEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyClone = this.theater.sky.clone();
      skyClone.position.set(0, 0, 0);
      skyClone.material = this.theater.sky.material.clone();
      envScene.add(skyClone);
      const nextRT = pmrem.fromScene(envScene, 0.04);
      if (this.envRT) this.envRT.dispose();
      this.envRT = nextRT;
      this.scene.environment = nextRT.texture;
      skyClone.material.dispose();
      pmrem.dispose();
    } catch {
      // Fallback safely if PMREM unavailable
    }
  }

  initCombatVfxPools() {
    // 1. Sleek Incandescent Dual-Layer Tracer Bolts (hot bright core + additive glow sleeve!)
    const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 5);
    coreGeo.rotateX(Math.PI * 0.5);
    const haloGeo = new THREE.CylinderGeometry(0.27, 0.27, 1.04, 6);
    haloGeo.rotateX(Math.PI * 0.5);

    const friendlyCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff8d4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const friendlyHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffb838,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hostileCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hostileHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff461a,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const makeTracer = (cMat, hMat) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(coreGeo, cMat));
      g.add(new THREE.Mesh(haloGeo, hMat));
      g.visible = false;
      this.scene.add(g);
      return g;
    };

    this.friendlyTracerPool = this.makePool(64, () => makeTracer(friendlyCoreMat, friendlyHaloMat));
    this.hostileTracerPool = this.makePool(96, () => makeTracer(hostileCoreMat, hostileHaloMat));

    // 2. Active Homing Missiles + UV-Mapped FBM Curling White Smoke Ribbons
    const missileBodyGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8);
    missileBodyGeo.rotateX(Math.PI * 0.5);
    const missileBodyMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, metalness: 0.42, roughness: 0.34 });

    this.missilePool = this.makePool(10, (idx) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(missileBodyGeo, missileBodyMat));
      const flare = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xffc862,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flare.scale.set(9.2, 9.2, 1);
      flare.position.z = 1.95;
      g.add(flare);
      g.visible = false;
      this.scene.add(g);

      const maxSegs = 64;
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxSegs * 6 * 3), 3));
      trailGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(maxSegs * 6 * 2), 2));
      const trailMat = createSmokeRibbonMaterial({
        isContrail: false,
        seed: idx * 2.17 + 0.5,
        opacity: 0.92,
        noiseFreq: 14.5,
        color: [0.98, 0.96, 0.93],
        shadowColor: [0.48, 0.52, 0.60],
      });
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      trailMesh.frustumCulled = false;
      trailMesh.renderOrder = 4;
      trailMesh.visible = false;
      this.scene.add(trailMesh);
      return { mesh: g, trailMesh, trailGeo, trailMat };
    });

    // 3. Volumetric FBM AA Flak Bursts (40 slots: dual 3D multi-lobe volumetric puffs + brief burst flare)
    this.flakPool = this.makePool(40, (idx) => {
      const mainPuff = createVolumetricPuffMesh(idx * 2.13 + 0.31);
      mainPuff.renderOrder = 5;
      mainPuff.visible = false;
      this.scene.add(mainPuff);

      const subPuff = createVolumetricPuffMesh(idx * 3.71 + 1.97);
      subPuff.renderOrder = 5;
      subPuff.visible = false;
      this.scene.add(subPuff);

      const flash = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xff8a2c,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flash.renderOrder = 6;
      flash.visible = false;
      this.scene.add(flash);
      return { mainPuff, subPuff, flash, seedIdx: idx };
    });

    // 4. Volumetric Multi-Layer Fiery Explosions (20 slots: blackbody core + outer billow + optical bloom flash)
    this.explosionPool = this.makePool(20, (idx) => {
      const corePuff = createVolumetricPuffMesh(idx * 4.11 + 0.73);
      corePuff.renderOrder = 6;
      corePuff.visible = false;
      this.scene.add(corePuff);

      const billowPuff = createVolumetricPuffMesh(idx * 5.37 + 2.41);
      billowPuff.renderOrder = 5;
      billowPuff.visible = false;
      this.scene.add(billowPuff);

      const flash = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xffba44,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flash.renderOrder = 7;
      flash.visible = false;
      this.scene.add(flash);
      return { corePuff, billowPuff, flash, seedIdx: idx };
    });

    // 5. Rising Ship-Fire & Kill Smoke Plumes (110 volumetric cauliflower smoke puffs with fire-lit bases!)
    this.smokePool = this.makePool(110, (idx) => {
      const puff = createVolumetricPuffMesh(idx * 1.37);
      puff.renderOrder = 4;
      puff.visible = false;
      this.scene.add(puff);
      return puff;
    });

    // 6. Player Wingtip Contrail Ribbons (UV-mapped FBM wispy contrail shader!)
    this.contrails = [0, 1].map((idx) => {
      const maxSegs = 64;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxSegs * 6 * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(maxSegs * 6 * 2), 2));
      const mat = createSmokeRibbonMaterial({
        isContrail: true,
        seed: idx * 3.73 + 1.1,
        opacity: 0.44,
        noiseFreq: 9.5,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      mesh.visible = false;
      this.scene.add(mesh);
      return { mesh, geo, mat };
    });

    // 7. 3D Incandescent Armor Hit Sparks (48 glowing golden-white flying streaks)
    const sparkGeo = new THREE.CylinderGeometry(0.14, 0.04, 1.0, 4);
    sparkGeo.rotateX(Math.PI * 0.5);
    this.hitSparkPool = this.makePool(48, () => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffea96,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.renderOrder = 7;
      m.visible = false;
      this.scene.add(m);
      return m;
    });

    // 8. Expanding 3D Impact & Kill Shockwave Rings (12 additive condensation/fire shock rings)
    const shockGeo = new THREE.RingGeometry(0.76, 1.0, 36);
    this.shockwavePool = this.makePool(12, () => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd28a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(shockGeo, mat);
      m.renderOrder = 7;
      m.visible = false;
      this.scene.add(m);
      return m;
    });
  }

  makePool(count, factory) {
    const arr = [];
    for (let i = 0; i < count; i++) arr.push(factory(i));
    return arr;
  }

  updateRibbonGeometry(geo, points, baseWidth, cameraPos, isMissile = false, liveTipPos = null) {
    if (!points || points.length === 0) {
      geo.setDrawRange(0, 0);
      return false;
    }

    // Build effective point list so fast missiles have zero gap between nozzle and newest trail sample
    let pts = points;
    if (liveTipPos) {
      const last = points[points.length - 1];
      const gap = Math.hypot(liveTipPos[0] - last[0], liveTipPos[1] - last[1], liveTipPos[2] - last[2]);
      if (gap > 0.2) {
        pts = [...points, liveTipPos];
      }
    }
    if (pts.length < 2) {
      geo.setDrawRange(0, 0);
      return false;
    }

    const posAttr = geo.getAttribute('position');
    const uvAttr = geo.getAttribute('uv');
    const posArr = posAttr.array;
    const uvArr = uvAttr.array;
    const maxCapSegs = Math.floor(posArr.length / 18);
    const segCount = Math.min(pts.length - 1, maxCapSegs);
    const startIdx = pts.length - 1 - segCount;

    let posPtr = 0;
    let uvPtr = 0;

    // Precompute smooth billboard side vector at each ribbon vertex to eliminate segment cracks
    const computeSide = (idx) => {
      const pCur = pts[idx];
      const pPrev = pts[Math.max(startIdx, idx - 1)];
      const pNext = pts[Math.min(pts.length - 1, idx + 1)];
      const dx = pNext[0] - pPrev[0];
      const dy = pNext[1] - pPrev[1];
      const dz = pNext[2] - pPrev[2];
      const vx = cameraPos[0] - pCur[0];
      const vy = cameraPos[1] - pCur[1];
      const vz = cameraPos[2] - pCur[2];
      let sx = dy * vz - dz * vy;
      let sy = dz * vx - dx * vz;
      let sz = dx * vy - dy * vx;
      const sl = Math.hypot(sx, sy, sz) || 1;
      return [sx / sl, sy / sl, sz / sl];
    };

    let side0 = computeSide(startIdx);
    for (let i = 0; i < segCount; i++) {
      const p0 = pts[startIdx + i];
      const p1 = pts[startIdx + i + 1];
      const side1 = computeSide(startIdx + i + 1);

      // Trail array stores oldest at index 0 and freshest tip at end:
      // smokeRibbonMaterial expects uv.x = 0.0 at FRESH NOZZLE TIP and uv.x = 1.0 at OLD DISSIPATING TAIL!
      const age0 = 1.0 - i / segCount;
      const age1 = 1.0 - (i + 1) / segCount;

      const w0 = isMissile
        ? baseWidth * (0.42 + Math.pow(Math.max(age0, 0), 0.65) * 2.45)
        : baseWidth * (0.65 + age0 * 0.75);
      const w1 = isMissile
        ? baseWidth * (0.42 + Math.pow(Math.max(age1, 0), 0.65) * 2.45)
        : baseWidth * (0.65 + age1 * 0.75);

      const l0x = p0[0] - side0[0] * w0, l0y = p0[1] - side0[1] * w0, l0z = p0[2] - side0[2] * w0;
      const r0x = p0[0] + side0[0] * w0, r0y = p0[1] + side0[1] * w0, r0z = p0[2] + side0[2] * w0;
      const l1x = p1[0] - side1[0] * w1, l1y = p1[1] - side1[1] * w1, l1z = p1[2] - side1[2] * w1;
      const r1x = p1[0] + side1[0] * w1, r1y = p1[1] + side1[1] * w1, r1z = p1[2] + side1[2] * w1;

      posArr[posPtr++] = l0x; posArr[posPtr++] = l0y; posArr[posPtr++] = l0z;
      posArr[posPtr++] = r0x; posArr[posPtr++] = r0y; posArr[posPtr++] = r0z;
      posArr[posPtr++] = r1x; posArr[posPtr++] = r1y; posArr[posPtr++] = r1z;

      posArr[posPtr++] = l0x; posArr[posPtr++] = l0y; posArr[posPtr++] = l0z;
      posArr[posPtr++] = r1x; posArr[posPtr++] = r1y; posArr[posPtr++] = r1z;
      posArr[posPtr++] = l1x; posArr[posPtr++] = l1y; posArr[posPtr++] = l1z;

      uvArr[uvPtr++] = age0; uvArr[uvPtr++] = 0;
      uvArr[uvPtr++] = age0; uvArr[uvPtr++] = 1;
      uvArr[uvPtr++] = age1; uvArr[uvPtr++] = 1;

      uvArr[uvPtr++] = age0; uvArr[uvPtr++] = 0;
      uvArr[uvPtr++] = age1; uvArr[uvPtr++] = 1;
      uvArr[uvPtr++] = age1; uvArr[uvPtr++] = 0;

      side0 = side1;
    }

    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    geo.setDrawRange(0, segCount * 6);
    return true;
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.renderer.setSize(width, height, false);
    }
    this.threeCam.aspect = width / Math.max(1, height);
    this.threeCam.updateProjectionMatrix();
  }

  render(camera, ac, mission, combat, timeSec, renderPos = ac.pos, renderQuat = ac.quat) {
    // 1. Sync Three.js camera with smooth game camera matrices
    this.threeCam.fov = camera.fovDeg;
    this.threeCam.near = camera.mode === CAMERA_MODES.COCKPIT ? 0.22 : 0.6;
    this.threeCam.far = 22000;
    this.threeCam.position.set(camera.pos[0], camera.pos[1], camera.pos[2]);
    this.threeCam.up.set(camera.up[0], camera.up[1], camera.up[2]);
    this.threeCam.lookAt(camera.target[0], camera.target[1], camera.target[2]);
    this.threeCam.updateProjectionMatrix();
    this.threeCam.updateMatrixWorld();

    // 2. Apply Atmosphere preset & re-bake PMREM sky reflection environment whenever preset changes
    const atmoKey = mission.def.atmosphere ?? 'sunset';
    if (this.activeAtmosphere !== atmoKey) {
      this.activeAtmosphere = atmoKey;
      const { preset, sunVec } = applyAtmospherePreset(this.theater, atmoKey);
      this.sunDir.copy(sunVec);
      this.sunColor.setRGB(...preset.sunColor);
      this.sunLight.position.copy(sunVec).multiplyScalar(1200);
      this.sunLight.color.setRGB(...preset.sunColor);
      this.sunLight.intensity = atmoKey === 'battle' ? 3.15 : 2.9;
      this.fillLight.color.setHex(atmoKey === 'battle' ? 0x90a4cc : 0xaac8f0);
      this.hemiLight.color.setHex(atmoKey === 'battle' ? 0x7c8eb8 : 0x8bb4de);
      // Gentle aerial perspective fog for distant PBR warships (sky & ocean use their own custom scattering)
      this.scene.fog = new THREE.FogExp2(new THREE.Color(...preset.fogColor).getHex(), preset.fogDensity * 0.58);
      this.bakeSkyEnvironment();
    }

    // 3. Keep sky dome & Gerstner/FBM ocean snapped cleanly to camera & animate ships!
    this.theater.sky.position.set(camera.pos[0], 0, camera.pos[2]);
    this.theater.sky.material.uniforms.uTime.value = timeSec;
    updateOceanMesh(this.theater.ocean, camera.pos, timeSec);

    // Sync enemy warship positions & hide hostile fleet in peaceful carrier-recovery landings
    const showEnemyFleet = mission.def.mode !== 'recovery';
    this.theater.enemyCarrier.visible = showEnemyFleet;
    for (const esc of this.theater.enemyEscorts) esc.visible = showEnemyFleet;
    if (showEnemyFleet && combat?.enemyShips && this.theater.shipMeshes) {
      for (const es of combat.enemyShips) {
        const mesh = this.theater.shipMeshes.get(es.id);
        if (mesh) {
          mesh.position.set(es.pos[0], 0, es.pos[2]);
        }
      }
    }

    // Animate Kelvin wakes, spinning radar dishes, catapult steam wisps & live IFLOLS PAPI lamps!
    const allShips = this.theater.allShips ?? [];
    for (let i = 0; i < allShips.length; i++) {
      const ship = allShips[i];
      const ud = ship.userData;
      if (!ud) continue;
      if (ud.wakeMesh) updateShipWake(ud.wakeMesh, timeSec);
      if (ud.radarBar) {
        const isFriendly = ship === this.theater.friendlyCarrier || this.theater.friendlyEscorts.includes(ship);
        ud.radarBar.rotation.y = timeSec * (isFriendly ? 1.4 : -1.2) + i * 0.7;
      }
      if (ud.catapultSteam) {
        for (let k = 0; k < ud.catapultSteam.length; k++) {
          const s = ud.catapultSteam[k];
          const cycle = (timeSec * 0.22 + s.phase) % 1;
          s.mesh.position.set(
            s.baseX - cycle * 30.0,
            s.baseY + cycle * 2.6,
            s.baseZ + cycle * s.driftZ,
          );
          s.mesh.scale.setScalar(0.75 + cycle * 0.85);
          s.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.28;
        }
      }
    }

    const { lamps } = computeCarrierPapi(FRIENDLY_CARRIER, renderPos);
    const papiSpr = this.theater.friendlyCarrier.userData?.papiSprites ?? [];
    for (let i = 0; i < papiSpr.length; i++) {
      papiSpr[i].material.color.setHex(lamps[i].isWhite ? 0xfff8e4 : 0xff2824);
    }

    // 4. Position & animate Active Player Fighter Jet (or V4 3D Fighter Cockpit!)
    for (const id of ['kf21', 'vx14', 'a12']) {
      this.playerModels[id].root.visible = false;
    }
    this.cockpitGroup.visible = false;

    if (camera.mode === CAMERA_MODES.COCKPIT) {
      this.cockpitGroup.visible = true;
      this.cockpitGroup.position.set(renderPos[0], renderPos[1], renderPos[2]);
      this.cockpitGroup.quaternion.set(renderQuat[0], renderQuat[1], renderQuat[2], renderQuat[3]);
      updateCockpitAvionics(this.cockpitGroup, ac, combat, mission, timeSec);
    } else {
      const jet = this.playerModels[ac.aircraftId] ?? this.playerModels.kf21;
      jet.root.visible = true;
      jet.root.position.set(renderPos[0], renderPos[1], renderPos[2]);
      jet.root.quaternion.set(renderQuat[0], renderQuat[1], renderQuat[2], renderQuat[3]);

      // Animated hinged dorsal speedbrake panel
      jet.airbrakePivot.rotation.x = ac.brakePos * degToRad(54);

      // Animated trailing-edge flaps
      jet.flapsGroup.visible = ac.flapPos > 0.02;
      jet.flapsGroup.rotation.x = -ac.flapPos * degToRad(26);

      // Animated retractable landing gear
      jet.gearGroup.visible = ac.gearPos > 0.03;
      jet.gearGroup.scale.set(1, Math.max(0.05, ac.gearPos), 1);
      jet.gearGroup.position.y = (1 - ac.gearPos) * 1.0;

      // Glowing turbine throats + volumetric Mach shock-diamond afterburner plumes
      const canBurn = ac.fuel > 0 && (!ac.onGround || ac.throttle > 0.2);
      const effThr = canBurn ? clamp(ac.throttle, 0, 1.2) : 0;
      const turbineGlow = 0.6 + effThr * 2.8;
      if (jet.turbineMats) {
        for (let i = 0; i < jet.turbineMats.length; i++) {
          jet.turbineMats[i].emissiveIntensity = turbineGlow;
        }
      }
      updateAfterburnerPlume(jet.burnerGroup, effThr, canBurn && ac.afterburnerActive, timeSec);

      // Over-wing LERX condensation mist + feathered Prandtl-Glauert shock skirt
      if (jet.vaporCone?.userData?.wingUniforms?.uSunColor) {
        jet.vaporCone.userData.wingUniforms.uSunColor.value.copy(this.sunColor);
      }
      if (jet.vaporCone?.userData?.skirtUniforms?.uSunColor) {
        jet.vaporCone.userData.skirtUniforms.uSunColor.value.copy(this.sunColor);
      }
      updateTransonicVapor(jet.vaporCone, ac.vaporConeAlpha, ac.mach, ac.gLoad, timeSec);

      // Show remaining underwing missiles matching live ammo count
      for (let i = 0; i < jet.missiles.length; i++) {
        jet.missiles[i].visible = ac.missileAmmo > i;
      }
    }

    // Dynamic nose muzzle flash light
    if (combat && combat.muzzleFlashTimer > 0) {
      this.muzzleLight.intensity = 5.5;
      this.muzzleLight.position.set(renderPos[0], renderPos[1], renderPos[2]);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // 5. Guidance Rings
    const rings = mission.def.rings;
    for (let i = 0; i < this.ringPool.length; i++) {
      const idx = mission.activeRingIndex + i;
      const mesh = this.ringPool[i];
      if (idx < rings.length) {
        const r = rings[idx];
        const pulse = i === 0 ? 1 + Math.sin(timeSec * 4.2) * 0.03 : 0.92;
        mesh.visible = true;
        mesh.position.set(r.x, r.y, r.z);
        mesh.rotation.set(0, degToRad(-r.headingDeg), timeSec * (i === 0 ? 0.55 : 0.2));
        mesh.scale.setScalar(r.radius * pulse);
      } else {
        mesh.visible = false;
      }
    }

    // 6. Combat Entities & V4 Volumetric Battlefield VFX
    if (combat) {
      // Enemy Fighters + live aggressor afterburners
      for (let i = 0; i < this.enemyFighterPool.length; i++) {
        const mesh = this.enemyFighterPool[i];
        const f = combat.enemyFighters[i];
        if (f && f.alive) {
          mesh.visible = true;
          mesh.position.set(f.pos[0], f.pos[1], f.pos[2]);
          mesh.quaternion.set(f.quat[0], f.quat[1], f.quat[2], f.quat[3]);
          if (mesh.userData.burnerGroup) {
            updateAfterburnerPlume(mesh.userData.burnerGroup, 0.94, true, timeSec + i * 0.63);
          }
        } else {
          mesh.visible = false;
        }
      }

      // Friendly 20mm & Hostile AA Incandescent Tracer Streaks
      let fIdx = 0;
      let hIdx = 0;
      for (const b of combat.bullets) {
        const pool = b.hostile ? this.hostileTracerPool : this.friendlyTracerPool;
        const idx = b.hostile ? hIdx++ : fIdx++;
        if (idx >= pool.length) continue;
        const m = pool[idx];
        m.visible = true;
        this._tmpPos.set(b.pos[0], b.pos[1], b.pos[2]);
        this._tmpLook.set(b.pos[0] + b.vel[0], b.pos[1] + b.vel[1], b.pos[2] + b.vel[2]);
        m.position.copy(this._tmpPos);
        m.lookAt(this._tmpLook);
        const rad = b.hostile ? 2.15 : 1.5;
        const len = b.hostile ? 38 : 26;
        m.scale.set(rad, rad, len);
      }
      for (let i = fIdx; i < this.friendlyTracerPool.length; i++) this.friendlyTracerPool[i].visible = false;
      for (let i = hIdx; i < this.hostileTracerPool.length; i++) this.hostileTracerPool[i].visible = false;

      // Active Homing Missiles & UV-Mapped Curling White FBM Smoke Ribbons
      for (let i = 0; i < this.missilePool.length; i++) {
        const slot = this.missilePool[i];
        const m = combat.missiles[i];
        if (m) {
          slot.mesh.visible = true;
          slot.mesh.position.set(m.pos[0], m.pos[1], m.pos[2]);
          slot.mesh.quaternion.set(m.quat[0], m.quat[1], m.quat[2], m.quat[3]);
          slot.trailMat.uniforms.uTime.value = timeSec;
          slot.trailMat.uniforms.uSunColor.value.copy(this.sunColor);
          slot.trailMesh.visible = this.updateRibbonGeometry(
            slot.trailGeo,
            m.trail,
            2.10,
            camera.pos,
            true,
            m.pos,
          );
        } else {
          slot.mesh.visible = false;
          slot.trailMesh.visible = false;
        }
      }

      // Volumetric Dual-Lobe AA Flak Bursts: crisp dark charcoal-slate cauliflower smoke + compact fierce detonation core!
      for (let i = 0; i < this.flakPool.length; i++) {
        const slot = this.flakPool[i];
        const fc = combat.flakClouds[i];
        if (fc) {
          const t = clamp(fc.age / fc.maxAge, 0, 1);
          const sc = fc.radius * (0.72 + Math.pow(t, 0.65) * 0.94);
          const heat = clamp(1.0 - t * 2.4, 0.0, 1.0);
          const fadeIn = Math.sin(Math.min(1, t * 8.0) * Math.PI * 0.5);
          const opacity = fadeIn * (1.0 - Math.pow(t, 1.65)) * 0.94;
          const idx = slot.seedIdx;

          updateVolumetricPuff(slot.mainPuff, {
            visible: true,
            position: fc.pos,
            scale: sc * 2.35,
            rotation: idx * 1.9 + fc.age * (idx % 2 ? 0.16 : -0.16),
            time: timeSec,
            heat,
            opacity,
            sunDir: this.sunDir,
            sunColor: this.sunColor,
            smokeColor: [0.085, 0.09, 0.11],
          });

          const offX = Math.cos(idx * 2.3) * sc * 0.34;
          const offY = Math.sin(idx * 1.7) * sc * 0.24;
          const offZ = Math.sin(idx * 3.1) * sc * 0.34;
          updateVolumetricPuff(slot.subPuff, {
            visible: true,
            position: [fc.pos[0] + offX, fc.pos[1] + offY, fc.pos[2] + offZ],
            scale: sc * 1.72,
            rotation: idx * 2.7 - fc.age * 0.22,
            time: timeSec + 1.3,
            heat: clamp(heat * 0.72, 0.0, 1.0),
            opacity: opacity * 0.88,
            sunDir: this.sunDir,
            sunColor: this.sunColor,
            smokeColor: [0.085, 0.09, 0.11],
          });

          const showFlash = t < 0.16 && fc.flash > 0.08;
          slot.flash.visible = showFlash;
          if (showFlash) {
            slot.flash.position.set(fc.pos[0], fc.pos[1], fc.pos[2]);
            slot.flash.scale.set(sc * 1.65, sc * 1.65, 1);
            slot.flash.material.opacity = clamp((1 - t / 0.16) * 0.88, 0, 1);
          }
        } else {
          slot.mainPuff.visible = false;
          slot.subPuff.visible = false;
          slot.flash.visible = false;
        }
      }

      // Multi-Layer Volumetric Fiery Explosions
      for (let i = 0; i < this.explosionPool.length; i++) {
        const slot = this.explosionPool[i];
        const ex = combat.explosions[i];
        if (ex) {
          const t = clamp(ex.age / ex.maxAge, 0, 1);
          const sc = ex.maxRadius * (0.42 + Math.pow(t, 0.54) * 1.40);
          const idx = slot.seedIdx;

          updateVolumetricPuff(slot.corePuff, {
            visible: true,
            position: ex.pos,
            scale: sc * 2.0,
            rotation: idx * 1.4 + ex.age * 0.35,
            time: timeSec * 1.35,
            heat: clamp(1.15 - t * 1.1, 0.15, 1.0),
            opacity: clamp(1.0 - t * 1.04, 0, 1) * 0.96,
            sunDir: this.sunDir,
            sunColor: this.sunColor,
            smokeColor: [0.14, 0.12, 0.12],
          });

          updateVolumetricPuff(slot.billowPuff, {
            visible: true,
            position: [ex.pos[0], ex.pos[1] + sc * 0.28, ex.pos[2]],
            scale: sc * 2.55,
            rotation: idx * 2.9 - ex.age * 0.28,
            time: timeSec,
            heat: clamp(0.85 - t * 1.25, 0.0, 0.85),
            opacity: clamp((1.0 - Math.pow(t, 1.2)) * 0.92, 0, 1),
            sunDir: this.sunDir,
            sunColor: this.sunColor,
            smokeColor: [0.11, 0.11, 0.13],
          });

          slot.flash.visible = t < 0.42;
          if (slot.flash.visible) {
            slot.flash.position.set(ex.pos[0], ex.pos[1], ex.pos[2]);
            slot.flash.scale.set(sc * 2.9, sc * 2.9, 1);
            slot.flash.material.opacity = clamp((1.0 - t / 0.42) * 0.92, 0, 1);
          }
        } else {
          slot.corePuff.visible = false;
          slot.billowPuff.visible = false;
          slot.flash.visible = false;
        }
      }

      // Rising Ship-Fire & Kill Smoke Columns (fire-lit roaring deck bases transitioning to sunlit-rimmed dark plumes!)
      for (let i = 0; i < this.smokePool.length; i++) {
        const puff = this.smokePool[i];
        const sp = combat.smokePuffs[i];
        if (sp) {
          const t = clamp(sp.age / sp.maxAge, 0, 1);
          const sc = sp.size * (0.72 + Math.pow(t, 0.72) * 1.85);
          const heat = t < 0.34 && sp.fiery !== false
            ? Math.pow(1.0 - t / 0.34, 1.6) * 0.88
            : 0.0;
          const opacity = Math.sin(Math.min(1, t * 4.2) * Math.PI * 0.5) * (1.0 - Math.pow(t, 1.45)) * 0.86;

          updateVolumetricPuff(puff, {
            visible: true,
            position: sp.pos,
            scale: sc * 2.15,
            rotation: i * 1.7 + sp.age * (i % 2 ? 0.25 : -0.25),
            time: timeSec,
            heat,
            opacity,
            sunDir: this.sunDir,
            sunColor: this.sunColor,
            smokeColor: [0.085, 0.088, 0.105],
          });
        } else {
          puff.visible = false;
        }
      }

      // 3D Flying Incandescent Armor Hit Sparks
      const sparks = combat.hitSparks ?? [];
      for (let i = 0; i < this.hitSparkPool.length; i++) {
        const m = this.hitSparkPool[i];
        const sk = sparks[i];
        if (sk) {
          const t = clamp(sk.age / sk.maxAge, 0, 1);
          m.visible = true;
          this._tmpPos.set(sk.pos[0], sk.pos[1], sk.pos[2]);
          this._tmpLook.set(sk.pos[0] + sk.vel[0], sk.pos[1] + sk.vel[1], sk.pos[2] + sk.vel[2]);
          m.position.copy(this._tmpPos);
          m.lookAt(this._tmpLook);
          const spd = Math.hypot(sk.vel[0], sk.vel[1], sk.vel[2]);
          m.scale.set(1.2, 1.2, clamp(spd * 0.075, 2.2, 8.5));
          m.material.opacity = clamp((1 - t) * 0.96, 0, 1);
        } else {
          m.visible = false;
        }
      }

      // Expanding 3D Impact & Kill Shockwave Rings
      const waves = combat.shockwaves ?? [];
      for (let i = 0; i < this.shockwavePool.length; i++) {
        const m = this.shockwavePool[i];
        const sw = waves[i];
        if (sw) {
          const t = clamp(sw.age / sw.maxAge, 0, 1);
          const eased = 1 - Math.pow(1 - t, 2.4);
          const rad = Math.max(2.0, sw.maxRadius * eased);
          m.visible = true;
          m.position.set(sw.pos[0], sw.pos[1], sw.pos[2]);
          if (sw.horizontal) {
            m.rotation.set(-Math.PI * 0.5, 0, 0);
          } else {
            m.lookAt(this.threeCam.position);
          }
          m.scale.setScalar(rad);
          m.material.opacity = clamp((1 - t) * (1 - t) * 0.72, 0, 0.75);
        } else {
          m.visible = false;
        }
      }
    }

    // 7. Player Wingtip Contrail Ribbons (UV-mapped FBM wispy contrail shader)
    const showTrails = camera.mode !== CAMERA_MODES.COCKPIT && ac.trailsL.length > 2;
    const trailW = ac.brakePos > 0.35 || ac.gLoad > 2.2 ? 0.56 : 0.34;
    for (let side = 0; side < 2; side++) {
      const c = this.contrails[side];
      const pts = side === 0 ? ac.trailsL : ac.trailsR;
      c.mat.uniforms.uTime.value = timeSec;
      c.mat.uniforms.uSunColor.value.copy(this.sunColor);
      c.mesh.visible = showTrails && this.updateRibbonGeometry(c.geo, pts, trailW, camera.pos, false, null);
    }

    this.renderer.render(this.scene, this.threeCam);
  }
}
