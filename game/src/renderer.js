// Pure Three.js PBR Naval Air Combat Renderer:
// ACESFilmicToneMapping + PMREMGenerator sky reflections + animated ocean + dynamic afterburner lighting +
// Prandtl-Glauert vapor cone + hinged speedbrake + AA flak/tracers + homing missile smoke ribbons + explosions!

import * as THREE from '../vendor/three.module.min.js';
import { CAMERA_MODES, FRIENDLY_CARRIER } from './config.js';
import { clamp, degToRad } from './math3d.js';
import { computeCarrierPapi } from './aerodynamics.js';
import { createNavalTextures } from './textures.js';
import { buildAllPlayerAircraft, buildEnemyFighterMesh } from './aircraftBuilder.js';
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
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.threeCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.35, 22000);
    this.textures = createNavalTextures();

    // Lighting rig: sunset sun + sky/ocean hemisphere + cool-warm aft fill light so metallic jets gleam crisply!
    this.sunLight = new THREE.DirectionalLight(0xffcb8c, 2.85);
    this.sunLight.position.set(840, 190, -510);
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xaac8f0, 1.45);
    this.fillLight.position.set(-520, 460, 380);
    this.scene.add(this.fillLight);

    this.hemiLight = new THREE.HemisphereLight(0x8bb4de, 0x304254, 1.48);
    this.scene.add(this.hemiLight);

    // Naval theater (sky dome, animated ocean, distant horizon peaks, friendly & enemy fleets)
    this.theater = buildNavalTheater(this.textures);
    this.scene.add(this.theater.sky);
    this.scene.add(this.theater.ocean);
    this.scene.add(this.theater.horizon);
    this.scene.add(this.theater.friendlyCarrier);
    for (const esc of this.theater.friendlyEscorts) this.scene.add(esc);
    this.scene.add(this.theater.enemyCarrier);
    for (const esc of this.theater.enemyEscorts) this.scene.add(esc);

    // Bake glossy PMREM sky reflection environment map once from our procedural sky dome!
    this.bakeSkyEnvironment();

    // Player 3 selectable PBR jets + 3D fighter cockpit
    this.playerModels = buildAllPlayerAircraft(this.textures);
    for (const id of ['kf21', 'vx14', 'a12']) {
      this.playerModels[id].root.visible = false;
      this.scene.add(this.playerModels[id].root);
    }
    this.playerModels.cockpit.visible = false;
    this.scene.add(this.playerModels.cockpit);

    // Dynamic muzzle flash light on nose gun
    this.muzzleLight = new THREE.PointLight(0xffb844, 0, 26, 1.5);
    this.scene.add(this.muzzleLight);

    // Guidance ring pool (up to 4 rings)
    this.ringPool = [];
    for (let i = 0; i < 4; i++) {
      const r = buildGuidanceRingMesh();
      r.visible = false;
      this.scene.add(r);
      this.ringPool.push(r);
    }

    // Enemy fighter pool (up to 6 bandits)
    this.enemyFighterPool = [];
    for (let i = 0; i < 6; i++) {
      const m = buildEnemyFighterMesh(this.textures);
      m.visible = false;
      this.scene.add(m);
      this.enemyFighterPool.push(m);
    }

    // Combat VFX pools (tracers, missiles + smoke ribbons, flak clouds, explosions, smoke puffs, wingtip contrails)
    this.initCombatVfxPools();
    this.activeAtmosphere = null;
  }

  bakeSkyEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyClone = this.theater.sky.clone();
      skyClone.material = this.theater.sky.material.clone();
      envScene.add(skyClone);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = envRT.texture;
      pmrem.dispose();
    } catch {
      // Fallback safely if PMREM unavailable
    }
  }

  initCombatVfxPools() {
    // 1. Friendly & Hostile Tracer Bolts (Instanced sleek glowing cylinders!)
    const tracerGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.0, 5);
    tracerGeo.rotateX(Math.PI * 0.5);
    this.friendlyTracerPool = this.makePool(64, () => {
      const m = new THREE.Mesh(
        tracerGeo,
        new THREE.MeshBasicMaterial({ color: 0xffe266, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      m.visible = false;
      this.scene.add(m);
      return m;
    });
    this.hostileTracerPool = this.makePool(90, () => {
      const m = new THREE.Mesh(
        tracerGeo,
        new THREE.MeshBasicMaterial({ color: 0xff4622, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      m.visible = false;
      this.scene.add(m);
      return m;
    });

    // 2. Active Homing Missiles + Thick White Smoke Ribbon Trails!
    this.missilePool = this.makePool(10, () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xf0f4f8, metalness: 0.4, roughness: 0.35 }),
      );
      body.rotation.x = Math.PI * 0.5;
      g.add(body);
      const flare = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xffaa38,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flare.scale.set(6.5, 6.5, 1);
      flare.position.z = 1.9;
      g.add(flare);
      g.visible = false;
      this.scene.add(g);

      // Sleek twisting white missile smoke ribbon
      const maxPts = 52;
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPts * 6 * 3), 3));
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0xf6f0e6,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      trailMesh.frustumCulled = false;
      trailMesh.visible = false;
      this.scene.add(trailMesh);
      return { mesh: g, trailMesh, trailGeo };
    });

    // 3. AA Flak Burst Clouds (dark billowing smoke + bright orange flash core!)
    this.flakPool = this.makePool(36, () => {
      const dark = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.smokeSprite,
          color: 0x1e1c20,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      const flash = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xff7622,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      dark.visible = false;
      flash.visible = false;
      this.scene.add(dark);
      this.scene.add(flash);
      return { dark, flash };
    });

    // 4. Multi-Layer Fiery Explosions (bright orange-white fireball + soft glowing shockwave plume!)
    this.explosionPool = this.makePool(16, () => {
      const core = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.flareSprite,
          color: 0xffaa38,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.smokeSprite,
          color: 0xff5a18,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      core.visible = false;
      ring.visible = false;
      this.scene.add(core);
      this.scene.add(ring);
      return { core, ring };
    });

    // 5. Rising Dark Smoke Puffs (burning enemy ships & explosion trails)
    this.smokePool = this.makePool(90, () => {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.smokeSprite,
          color: 0x242226,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        }),
      );
      spr.visible = false;
      this.scene.add(spr);
      return spr;
    });

    // 6. Player Wingtip Contrail Ribbons (Left & Right)
    this.contrails = [0, 1].map(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6 * 3), 3));
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf7f9fc,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return { mesh, geo };
    });
  }

  makePool(count, factory) {
    const arr = [];
    for (let i = 0; i < count; i++) arr.push(factory());
    return arr;
  }

  updateRibbonGeometry(geo, points, baseWidth, cameraPos) {
    if (!points || points.length < 2) {
      geo.setDrawRange(0, 0);
      return false;
    }
    const posAttr = geo.getAttribute('position');
    const arr = posAttr.array;
    let ptr = 0;
    const maxSegs = Math.min(points.length - 1, Math.floor(arr.length / 18));

    for (let i = 0; i < maxSegs; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const t0 = i / maxSegs;
      const t1 = (i + 1) / maxSegs;
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      // Billboard ribbon perpendicular to camera view vector so trails look volumetric from every angle!
      const vx = cameraPos[0] - p0[0], vy = cameraPos[1] - p0[1], vz = cameraPos[2] - p0[2];
      let sx = dy * vz - dz * vy;
      let sy = dz * vx - dx * vz;
      let sz = dx * vy - dy * vx;
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;

      const w0 = baseWidth * (1.85 - t0 * 1.1);
      const w1 = baseWidth * (1.85 - t1 * 1.1);

      const l0x = p0[0] - sx * w0, l0y = p0[1] - sy * w0, l0z = p0[2] - sz * w0;
      const r0x = p0[0] + sx * w0, r0y = p0[1] + sy * w0, r0z = p0[2] + sz * w0;
      const l1x = p1[0] - sx * w1, l1y = p1[1] - sy * w1, l1z = p1[2] - sz * w1;
      const r1x = p1[0] + sx * w1, r1y = p1[1] + sy * w1, r1z = p1[2] + sz * w1;

      arr[ptr++] = l0x; arr[ptr++] = l0y; arr[ptr++] = l0z;
      arr[ptr++] = r0x; arr[ptr++] = r0y; arr[ptr++] = r0z;
      arr[ptr++] = r1x; arr[ptr++] = r1y; arr[ptr++] = r1z;

      arr[ptr++] = l0x; arr[ptr++] = l0y; arr[ptr++] = l0z;
      arr[ptr++] = r1x; arr[ptr++] = r1y; arr[ptr++] = r1z;
      arr[ptr++] = l1x; arr[ptr++] = l1y; arr[ptr++] = l1z;
    }

    posAttr.needsUpdate = true;
    geo.setDrawRange(0, maxSegs * 6);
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
    // 1. Sync Three.js camera with our custom smooth camera matrices
    this.threeCam.fov = camera.fovDeg;
    this.threeCam.near = camera.mode === CAMERA_MODES.COCKPIT ? 0.25 : 0.6;
    this.threeCam.far = 22000;
    this.threeCam.position.set(camera.pos[0], camera.pos[1], camera.pos[2]);
    this.threeCam.up.set(camera.up[0], camera.up[1], camera.up[2]);
    this.threeCam.lookAt(camera.target[0], camera.target[1], camera.target[2]);
    this.threeCam.updateProjectionMatrix();
    this.threeCam.updateMatrixWorld();

    // 2. Apply Atmosphere preset if mission switched
    const atmoKey = mission.def.atmosphere ?? 'sunset';
    if (this.activeAtmosphere !== atmoKey) {
      this.activeAtmosphere = atmoKey;
      const { preset, sunVec } = applyAtmospherePreset(this.theater, atmoKey);
      this.sunLight.position.copy(sunVec).multiplyScalar(1200);
      this.sunLight.color.setRGB(...preset.sunColor);
      this.scene.fog = new THREE.FogExp2(new THREE.Color(...preset.fogColor).getHex(), preset.fogDensity);
    }

    // Keep sky dome centered on camera & advance ocean/cloud time
    this.theater.sky.position.set(camera.pos[0], 0, camera.pos[2]);
    this.theater.sky.material.uniforms.uTime.value = timeSec;
    this.theater.ocean.material.uniforms.uTime.value = timeSec;

    // Spin carrier radar masts & update live 4-lamp Optical Landing System (PAPI/Meatball)!
    this.theater.friendlyCarrier.userData.radarBar.rotation.y = timeSec * 1.4;
    this.theater.enemyCarrier.userData.radarBar.rotation.y = -timeSec * 1.2;
    const { lamps } = computeCarrierPapi(FRIENDLY_CARRIER, renderPos);
    const papiSpr = this.theater.friendlyCarrier.userData.papiSprites;
    for (let i = 0; i < papiSpr.length; i++) {
      papiSpr[i].material.color.setHex(lamps[i].isWhite ? 0xfff8e4 : 0xff2824);
    }

    // 3. Position & animate Active Player Fighter Jet (or 3D Fighter Cockpit!)
    for (const id of ['kf21', 'vx14', 'a12']) {
      this.playerModels[id].root.visible = false;
    }
    this.playerModels.cockpit.visible = false;

    if (camera.mode === CAMERA_MODES.COCKPIT) {
      const cp = this.playerModels.cockpit;
      cp.visible = true;
      cp.position.set(renderPos[0], renderPos[1], renderPos[2]);
      cp.quaternion.set(renderQuat[0], renderQuat[1], renderQuat[2], renderQuat[3]);
    } else {
      const jet = this.playerModels[ac.aircraftId] ?? this.playerModels.kf21;
      jet.root.visible = true;
      jet.root.position.set(renderPos[0], renderPos[1], renderPos[2]);
      jet.root.quaternion.set(renderQuat[0], renderQuat[1], renderQuat[2], renderQuat[3]);

      // Animated hinged dorsal speedbrake panel (opens sharply up to 54 deg when braking!)
      jet.airbrakePivot.rotation.x = ac.brakePos * degToRad(54);

      // Animated trailing-edge flaps
      jet.flapsGroup.visible = ac.flapPos > 0.02;
      jet.flapsGroup.rotation.x = -ac.flapPos * degToRad(26);

      // Animated retractable landing gear
      jet.gearGroup.visible = ac.gearPos > 0.03;
      jet.gearGroup.scale.set(1, Math.max(0.05, ac.gearPos), 1);
      jet.gearGroup.position.y = (1 - ac.gearPos) * 1.0;

      // Mach-diamond afterburner plumes + pulsing tail PointLight
      const showBurner = ac.throttle > 0.24 && ac.fuel > 0;
      jet.burnerGroup.visible = showBurner;
      if (showBurner) {
        const flicker = 0.94 + Math.sin(timeSec * 58) * 0.06;
        const lenScale = (0.32 + ac.throttle * 0.85) * flicker;
        const radScale = 0.78 + Math.max(0, ac.throttle - 0.85) * 0.45;
        jet.burnerGroup.scale.set(radScale, radScale, lenScale);
        jet.burnerGroup.userData.tailLight.intensity = ac.afterburnerActive ? 4.2 * flicker : 1.4;
      } else {
        jet.burnerGroup.userData.tailLight.intensity = 0;
      }

      // Sleek translucent feathered Prandtl-Glauert Mach Vapor Cone
      const va = clamp(ac.vaporConeAlpha, 0, 1);
      jet.vaporCone.visible = va > 0.04;
      if (jet.vaporCone.visible) {
        const pulse = 0.96 + Math.sin(timeSec * 28) * 0.04;
        jet.vaporCone.scale.set(pulse, pulse, 0.92 + va * 0.22);
        jet.vaporCone.userData.matMain.opacity = va * 0.26;
        jet.vaporCone.userData.matRing.opacity = va * 0.28;
      }

      // Show remaining underwing missiles matching player's live ammo count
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

    // 4. Guidance Rings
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

    // 5. Render Combat Entities (Enemy Fighters, Tracers, Homing Missiles + Smoke Trails, Flak, Explosions!)
    if (combat) {
      // Enemy Fighters
      for (let i = 0; i < this.enemyFighterPool.length; i++) {
        const mesh = this.enemyFighterPool[i];
        const f = combat.enemyFighters[i];
        if (f && f.alive) {
          mesh.visible = true;
          mesh.position.set(f.pos[0], f.pos[1], f.pos[2]);
          mesh.quaternion.set(f.quat[0], f.quat[1], f.quat[2], f.quat[3]);
        } else {
          mesh.visible = false;
        }
      }

      // Friendly & Hostile Tracer Streaks
      let fIdx = 0;
      let hIdx = 0;
      const tmpPos = new THREE.Vector3();
      const tmpLook = new THREE.Vector3();
      for (const b of combat.bullets) {
        const pool = b.hostile ? this.hostileTracerPool : this.friendlyTracerPool;
        const idx = b.hostile ? hIdx++ : fIdx++;
        if (idx >= pool.length) continue;
        const m = pool[idx];
        m.visible = true;
        tmpPos.set(b.pos[0], b.pos[1], b.pos[2]);
        tmpLook.set(b.pos[0] + b.vel[0], b.pos[1] + b.vel[1], b.pos[2] + b.vel[2]);
        m.position.copy(tmpPos);
        m.lookAt(tmpLook);
        m.scale.set(b.hostile ? 2.4 : 1.6, b.hostile ? 2.4 : 1.6, b.hostile ? 32 : 24);
      }
      for (let i = fIdx; i < this.friendlyTracerPool.length; i++) this.friendlyTracerPool[i].visible = false;
      for (let i = hIdx; i < this.hostileTracerPool.length; i++) this.hostileTracerPool[i].visible = false;

      // Active Homing Missiles & Crisp White Smoke Ribbons
      for (let i = 0; i < this.missilePool.length; i++) {
        const slot = this.missilePool[i];
        const m = combat.missiles[i];
        if (m) {
          slot.mesh.visible = true;
          slot.mesh.position.set(m.pos[0], m.pos[1], m.pos[2]);
          slot.mesh.quaternion.set(m.quat[0], m.quat[1], m.quat[2], m.quat[3]);
          slot.trailMesh.visible = this.updateRibbonGeometry(slot.trailGeo, m.trail, 0.48, camera.pos);
        } else {
          slot.mesh.visible = false;
          slot.trailMesh.visible = false;
        }
      }

      // Billowing AA Flak Clouds + Bright Orange Burst Cores
      for (let i = 0; i < this.flakPool.length; i++) {
        const slot = this.flakPool[i];
        const fc = combat.flakClouds[i];
        if (fc) {
          const t = fc.age / fc.maxAge;
          const sc = fc.radius * (0.7 + t * 0.95);
          slot.dark.visible = true;
          slot.dark.position.set(fc.pos[0], fc.pos[1], fc.pos[2]);
          slot.dark.scale.set(sc * 2.2, sc * 2.2, 1);
          slot.dark.material.opacity = (1 - t) * 0.85;

          slot.flash.visible = fc.flash > 0.02;
          slot.flash.position.set(fc.pos[0], fc.pos[1], fc.pos[2]);
          slot.flash.scale.set(sc * 1.9, sc * 1.9, 1);
          slot.flash.material.opacity = fc.flash;
        } else {
          slot.dark.visible = false;
          slot.flash.visible = false;
        }
      }

      // Multi-Layer Fiery Explosions
      for (let i = 0; i < this.explosionPool.length; i++) {
        const slot = this.explosionPool[i];
        const ex = combat.explosions[i];
        if (ex) {
          const t = ex.age / ex.maxAge;
          const sc = ex.maxRadius * (0.38 + Math.pow(t, 0.55) * 1.42);
          slot.core.visible = true;
          slot.core.position.set(ex.pos[0], ex.pos[1], ex.pos[2]);
          slot.core.scale.set(sc * 2.5, sc * 2.5, 1);
          slot.core.material.opacity = Math.max(0, 1 - t * 1.15);

          slot.ring.visible = t < 0.85;
          slot.ring.position.set(ex.pos[0], ex.pos[1] + sc * 0.25, ex.pos[2]);
          slot.ring.scale.set(sc * 2.1, sc * 2.1, 1);
          slot.ring.material.opacity = Math.max(0, (1 - t / 0.85) * 0.72);
        } else {
          slot.core.visible = false;
          slot.ring.visible = false;
        }
      }

      // Rising Dark Smoke Columns (burning enemy ships & explosion trails)
      for (let i = 0; i < this.smokePool.length; i++) {
        const spr = this.smokePool[i];
        const sp = combat.smokePuffs[i];
        if (sp) {
          const t = sp.age / sp.maxAge;
          const sc = sp.size * (0.7 + t * 1.65);
          spr.visible = true;
          spr.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
          spr.scale.set(sc * 2.0, sc * 2.0, 1);
          spr.material.opacity = Math.sin(Math.min(1, t * 3.5) * Math.PI * 0.5) * (1 - t) * 0.72;
        } else {
          spr.visible = false;
        }
      }
    }

    // 6. Player Wingtip Contrail Ribbons
    const showTrails = camera.mode !== CAMERA_MODES.COCKPIT && ac.trailsL.length > 2;
    const trailW = ac.brakePos > 0.35 || ac.gLoad > 2.2 ? 0.42 : 0.24;
    this.contrails[0].mesh.visible = showTrails && this.updateRibbonGeometry(this.contrails[0].geo, ac.trailsL, trailW, camera.pos);
    this.contrails[1].mesh.visible = showTrails && this.updateRibbonGeometry(this.contrails[1].geo, ac.trailsR, trailW, camera.pos);

    this.renderer.render(this.scene, this.threeCam);
  }
}
