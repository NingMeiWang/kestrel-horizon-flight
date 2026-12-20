import * as T from './vendor/three.module.min.js';
import { ATMOSPHERE_PRESETS as AP, CAMERA_MODES as CM, ENEMY_CARRIER as EC, ENEMY_ESCORTS as EE, FRIENDLY_CARRIER as FC, FRIENDLY_ESCORTS as FE, ARCHIPELAGO_ISLANDS as ISL, clamp as cl, degToRad as dr } from './config.js';
import { computeCarrierPapi as cPapi } from './physics.js';
import { buildVolcanicArchipelago, buildRadarGarrisonMesh, buildTacticalTargetRing, buildOceanMesh, updateOceanMesh, buildShipWakeMesh, updateShipWake, buildSkyDome, createVolumetricPuffMesh, updateVolumetricPuff, createAfterburnerPlumeGroup, updateAfterburnerPlume, createTransonicVaporGroup, updateTransonicVapor, createSmokeRibbonMaterial } from './world.js';

export class FlightRenderer {
 constructor(cv) {
 const r = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }), s = new T.Scene(), tx = createNavalTextures();
 r.setPixelRatio(1); r.toneMapping = 4; r.toneMappingExposure = 1.02;
 const hd = (o) => ((o.visible = false), s.add(o), o), ms = (g, m) => hd(new T.Mesh(g, m)), L = new T.DirectionalLight(0xffcb8c, 2.95), L2 = new T.DirectionalLight(0xaac8f0, 1.45), th = buildNavalTheater(tx);
 L.position.set(840, 190, -510); L2.position.set(-520, 460, 380);
 s.add(L, L2, new T.HemisphereLight(0x8bb4de, 0x2c3e52, 1.5), th.sky, th.ocean, th.horizon, ...th.allShips);
 for (const [sh, n, o] of [[th.friendlyCarrier, 5, 0], [th.enemyCarrier, 3, 1]])
   sh.userData.parkedJetSlots.slice(0, n).forEach((p, i) => { const j = buildParkedDeckJetMesh(tx, i+o); j.position.set(p.x, p.y, p.z); j.rotation.y = p.rotY; sh.add(j); });
 const rb = (n, o) => {
   const g = new T.BufferGeometry(), mat = createSmokeRibbonMaterial(o), rM = ms(g, mat), ix = [];
   for (let i = 0; i < n; i++) ix.push(i*4, i*4+1, i*4+2, i*4, i*4+2, i*4+3);
   g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n*12), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n*8), 2));
   rM.renderOrder = 4; rM.frustumCulled = false; return { rM, g, mat };
 };
 const tG = new Cy(.22, .22, 1, 5).rotateX(HP), mG = new Cy(.16, .16, 3.2, 8).rotateX(HP), mM = sm(0xf0f4f8, .42, .34), fl = tx.flareSprite, J = buildAllPlayerAircraft(tx);
 JIDS.forEach((k) => hd(J[k].root));
 Object.assign(this, {
   r, s, c: new T.PerspectiveCamera(58, 16/9, .35, 22e3), L, D: new V3(.84, .19, -.51).normalize(), C: new T.Color(1, .78, .52), th, J,
   K: hd(buildCockpitGroup(tx)), G: pl(3, () => hd(buildRadarGarrisonMesh(tx))), R: pl(4, () => hd(buildGuidanceRingMesh())), B: pl(6, () => hd(buildEnemyFighterMesh(tx))),
   W: pl(2, () => ms(new Cy(.095, .095, 1, 6), sm(0xdce6f0, .88, .22))), ft: pl(48, () => ms(tG, gm(0xffda68, .92))), ht: pl(80, () => ms(tG, gm(0xff6828, .9))),
   ms: pl(14, (i) => { const g = new Gr(), q = i > 9; spr(g, fl, q ? 0xff5224 : 0xffc862, q ? 11 : 9.2, 0, 0, 1.9, .98, 6); g.add(new T.Mesh(mG, mM)); return { m: hd(g), ...rb(q ? 40 : 64, { opacity: .92, seed: i*2.1, tint: q ? [.98,.78,.64] : [.98,.96,.94] }) }; }),
   fl: pl(24, (i) => { const g = new Gr(); spr(g, fl, 0xfff8d4, 1.9, 0, 0, 0, 1, 7); spr(g, fl, 0xff9d2e, 4.2, 0, 0, 0, .86, 6); return { m: hd(g), ...rb(28, { opacity: .92, seed: i*1.9, noiseFreq: 11, tint: [1,.88,.66] }) }; }),
   pf: pl(140, (i) => hd(createVolumetricPuffMesh(i*1.73))), tr: [0, 1].map((i) => rb(64, { isContrail: true, seed: i*3.7+1, opacity: .44 })),
   v: [new V3(), new V3(), new V3(), new V3(), new V3(0, 1, 0), new T.Quaternion()],
 });
 this.bakeSkyEnvironment();
 }

 bakeSkyEnvironment() {
 try { const pm = new T.PMREMGenerator(this.r), es = new T.Scene(), sk = this.th.sky.clone(); sk.position.set(0, 0, 0); sk.material = this.th.sky.material.clone(); es.add(sk); this.eRT?.dispose(); this.s.environment = (this.eRT = pm.fromScene(es, .04)).texture; sk.material.dispose(); pm.dispose(); } catch {}
 }

 resize(w, h) { this.r.setSize(w, h, false); this.c.aspect = w/max(1, h); this.c.updateProjectionMatrix(); }

 rib(x, pts, bw, cp, md, t, tip) {
 const u = x.mat.uniforms, g = x.g, pA = g.getAttribute('position'), uA = g.getAttribute('uv'), pa = pA.array, ua = uA.array;
 u.uTime.value = t; u.uSunColor.value.copy(this.C);
 if (tip && pts?.length) pts = [...pts, tip];
 const n = pts ? min(pts.length-1, (pa.length/12)|0) : 0;
 if (n < 1) return (g.setDrawRange(0, 0), false);
 const [va, vb, vc, vd] = this.v, st = pts.length-1-n; let pp = 0, up = 0;
 const V = (p, k, w, u0, v0) => { pa[pp++] = p[0]+k.x*w; pa[pp++] = p[1]+k.y*w; pa[pp++] = p[2]+k.z*w; ua[up++] = u0; ua[up++] = v0; };
 for (let i = 0; i < n; i++) {
   const a = pts[st+i], b = pts[st+i+1], g0 = 1-i/n, g1 = 1-(i+1)/n, w0 = bw*(.45+g0*md), w1 = bw*(.45+g1*md);
   va.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]); vb.set(cp[0]-b[0], cp[1]-b[1], cp[2]-b[2]); vc.crossVectors(va, vb).normalize();
   if (!i) vd.copy(vc);
   V(a, vd, -w0, g0, 0); V(a, vd, w0, g0, 1); V(b, vc, w1, g1, 1); V(b, vc, -w1, g1, 0); vd.copy(vc);
 }
 return ((pA.needsUpdate = uA.needsUpdate = true), g.setDrawRange(0, n*6), true);
 }

 render(ca, ac, m, cb, t, rp = ac.pos, rq = ac.quat, tac) {
 const { c, s, th, C, D, L, J, K, W, R, G, B, ms, fl, ft, ht, pf, tr, v } = this, [va, vb, vc, , vu, vq] = v, cp = ca.pos, md = m.def, ak = md.atmosphere ?? 'sunset', fc = th.friendlyCarrier.userData;
 const sv = (o, p, q) => { o.visible = true; o.position.set(p[0], p[1], p[2]); if (q) o.quaternion.set(q[0], q[1], q[2], q[3]); };
 c.fov = ca.fovDeg; c.near = ca.mode === CM.COCKPIT ? .2 : .6; c.position.set(...cp); c.up.set(...ca.up); c.lookAt(...ca.target); c.updateProjectionMatrix(); c.updateMatrixWorld();
 if (this.atmo !== ak) {
   this.atmo = ak; const { preset: pr, sunVec: sV } = applyAtmospherePreset(th, ak);
   D.copy(sV); C.setRGB(...pr.sunColor); L.position.copy(sV).multiplyScalar(1200); L.color.copy(C); L.intensity = ak === 'battle' ? 3.15 : 2.95;
   s.fog = new T.FogExp2(new T.Color(...pr.fogColor).getHex(), pr.fogDensity*.54); this.bakeSkyEnvironment();
 }
 th.sky.position.set(cp[0], 0, cp[2]); th.sky.material.uniforms.uTime.value = t; updateOceanMesh(th.ocean, cp, t);
 const shE = md.mode !== 'recovery';
 [th.enemyCarrier, ...th.enemyEscorts].forEach((e) => (e.visible = shE));
 if (shE && cb) for (const es of cb.enemyShips) th.shipMeshes.get(es.id)?.position.set(es.pos[0], 0, es.pos[2]);
 th.allShips.forEach((sh, i) => { const u = sh.userData; updateShipWake(u.wakeMesh, t); if (u.radarBar) u.radarBar.rotation.y = t*(i < 3 ? 1.45 : -1.25)+i; if (u.sR) u.sR.rotation.y = -t*2.1+i; if (u.bc) u.bc.visible = sin(t*5.2+i) > -.18; });
 const papi = cPapi(FC, rp), ws = fc.arrestingWires;
 fc.papiSprites.forEach((x, i) => x.material.color.setHex(papi.lamps[i]?.isWhite ? 0xfff8e4 : 0xff2824));
 ws.forEach((w) => (w.visible = true)); W.forEach((l) => (l.visible = false));
 if (ac.landed && ac.wireNumber >= 1 && ac.wireNumber <= 4) {
   const wi = ac.wireNumber-1, wx = -132+wi*14.5, wy = FC.elevation+.16, wz = 2-wi*2.2;
   vq.set(...rq); va.set(0, -ac.spec.gearHeight+.24, ac.aircraftId === 'fa19' ? 4.95 : 4.55).applyQuaternion(vq); ws[wi].visible = false;
   [-1, 1].forEach((sd, k) => { const w = W[k]; vc.set(wx-sd*2.97, wy, wz+sd*19.94); vb.set(rp[0]+va.x, max(wy, rp[1]+va.y), rp[2]+va.z); const l = vc.distanceTo(vb); if ((w.visible = l > .3)) { w.position.addVectors(vc, vb).multiplyScalar(.5); w.quaternion.setFromUnitVectors(vu, vb.sub(vc).normalize()); w.scale.set(1, l, 1); } });
 }
 JIDS.forEach((k) => (J[k].root.visible = false)); K.visible = false;
 if (ca.mode === CM.COCKPIT) {
   sv(K, rp, rq); updateCockpitAvionics(K, ac, cb, m, { glideErr: cl((papi.glideAngleDeg-3.2)/1.8, -1, 1), sam: !!tac?.samWarning, rp }, t);
 } else {
   const j = J[ac.aircraftId] ?? J.yf29, b = ac.fuel > 0 && (!ac.onGround || ac.throttle > .2), eT = b ? cl(ac.throttle, 0, 1.2) : 0, ab = b && ac.afterburnerActive, dp = max(ac.gearPos, ac.landed ? 1 : 0);
   sv(j.root, rp, rq); j.ab.rotation.x = ac.brakePos*.94; j.fl.visible = ac.flapPos > .02; j.fl.rotation.x = -ac.flapPos*.45;
   j.gr.visible = ac.gearPos > .03; j.gr.scale.set(1, max(.05, ac.gearPos), 1); j.gr.position.y = 1-ac.gearPos;
   j.hk.visible = dp > .04; j.hk.rotation.x = dp*j.hkA;
   j.tm.forEach((tm) => (tm.emissiveIntensity = ab ? 3.8 : 1.1+eT*1.5)); j.nS.forEach((st) => (st.visible = sin(t*9.5) > .62));
   updateAfterburnerPlume(j.bn, eT, ab, t);
   const vp = j.vp.userData; vp.wingUniforms.uSunColor.value.copy(C); vp.skirtUniforms.uSunColor.value.copy(C);
   updateTransonicVapor(j.vp, ac.vaporConeAlpha, ac.mach, ac.gLoad, t); j.ms.forEach((x, i) => (x.visible = ac.missileAmmo > i));
 }
 R.forEach((x, i) => { const r = md.rings?.[m.activeRingIndex+i]; if ((x.visible = !!r)) { x.position.set(r.x, r.y, r.z); x.rotation.set(0, dr(-r.headingDeg), t*(i ? .2 : .55)); x.scale.setScalar(r.radius*(i ? .92 : 1+.04*sin(t*4))); } });
 G.forEach((x, i) => { const g = cb?.radarGarrisons?.[i]; if ((x.visible = !!g)) { x.position.set(g.pos[0], g.pos[1]-6, g.pos[2]); x.rotation.set(g.alive ? 0 : .18, i*1.1, g.alive ? 0 : .22); if (g.alive) x.userData.dish.rotation.y = t*1.9+i; x.userData.beacon.visible = g.alive && sin(t*8+i*2) > -.25; } });
 const uR = (x, it, bw, md0, isF, i) => {
   if (!it) return (x.m.visible = x.rM.visible = false);
   sv(x.m, it.pos, isF ? 0 : it.quat);
   if (isF) x.m.scale.setScalar((.75+cl(it.life/(it.maxLife||3.4), 0, 1)*.45)*(.9+.16*sin(t*36+i*2)));
   x.rM.visible = this.rib(x, it.trail, bw, cp, md0, t, it.pos);
 };
 ms.forEach((x, i) => uR(x, i < 10 ? cb?.missiles?.[i] : tac?.incomingSams?.[i-10], i < 10 ? 2.1 : 1.9, 2.4, 0, i));
 fl.forEach((x, i) => uR(x, tac?.activeFlares?.[i], .56, 1.4, 1, i));
 let pI = 0, fi = 0, hi = 0;
 if (cb) {
   B.forEach((x, i) => { const f = cb.enemyFighters[i]; if (f?.alive) { sv(x, f.pos, f.quat); updateAfterburnerPlume(x.userData.burnerGroup, .94, true, t+i*.63); } else x.visible = false; });
   for (const b of cb.bullets) { const p = b.hostile ? ht : ft, k = b.hostile ? hi++ : fi++; if (k < p.length) { const x = p[k], r = b.hostile ? 2.1 : 1.4; sv(x, b.pos); x.lookAt(b.pos[0]+b.vel[0], b.pos[1]+b.vel[1], b.pos[2]+b.vel[2]); x.scale.set(r, r, b.hostile ? 38 : 26); } }
   for (const [ls, fn] of [
     [cb.explosions, (e, f) => [e.maxRadius*(1+pow(f, .55)*3.2), cl(1.15-f, .15, 1), 1-f]],
     [cb.flakClouds, (e, f) => [e.radius*(1.8+f*2.2), cl(1-f*2.4, 0, 1), sin(min(1, f*8)*HP)*(1-f)]],
     [cb.smokePuffs, (e, f) => [e.size*(1.6+f*3.8), f < .34 && e.fiery !== false ? (1-f/.34)*.88 : 0, sin(min(1, f*4)*HP)*(1-f)*.85]],
   ]) for (const e of ls) { if (pI >= 140) break; const f = cl(e.age/e.maxAge, 0, 1), [sc, h0, op] = fn(e, f); updateVolumetricPuff(pf[pI++], { visible: true, position: e.pos, scale: sc, rotation: e.age, time: t, heat: h0, opacity: op, sunDir: D, sunColor: C }); }
 }
 for (const [arr, n] of [[ft, fi], [ht, hi], [pf, pI]]) for (let i = n; i < arr.length; i++) arr[i].visible = false;
 const shT = ca.mode !== CM.COCKPIT && ac.trailsL.length > 2, tw = ac.brakePos > .35 || ac.gLoad > 2.2 ? .56 : .34;
 tr.forEach((x, sd) => (x.rM.visible = shT && this.rib(x, sd ? ac.trailsR : ac.trailsL, tw, cp, .75, t)));
 this.r.render(s, c);
 }
}

export function buildAllPlayerAircraft(tx) { const [yf29, vx14, fa19] = SP.map((s) => assembleJet(tx, s)); return { yf29, vx14, fa19, kf21: yf29, a12: fa19 }; }

export function buildNavalTheater(tx) {
 const sky = buildSkyDome(), ocean = buildOceanMesh(), horizon = buildVolcanicArchipelago(tx), fc = buildCarrierGroup(FC, tx), ec = buildCarrierGroup(EC, tx, true), fe = FE.map((c) => buildDestroyerGroup(c, tx)), ee = EE.map((c) => buildDestroyerGroup(c, tx, true));
 return { sky, ocean, horizon, friendlyCarrier: fc, friendlyEscorts: fe, enemyCarrier: ec, enemyEscorts: ee, shipMeshes: new Map([[EC.id, ec], ...EE.map((c, i) => [c.id, ee[i]])]), allShips: [fc, ...fe, ec, ...ee] };
}

export function buildCockpitGroup(tx) {
 const rt = new Gr(), M = [sm(0x28303b, .5, .44, { map: tx?.aircraftSkin, normalMap: tx?.aircraftNormal }), sm(0x181e24, .24, .72), sm(0x98a8b8, .85, .24), bm(0x38ffc8)];
 const lA = [[0x4a1214,0xff2a32,.35],[0x5a3e0c,0xffb418,1.85],[0x164a22,0x2eff6e,.35],[0x5c3804,0xffaa10,1.2],[0x521010,0xff2c24,.5],[0x0c4a20,0x2eff72,1.65]].map((a) => lm(...a));
 const hzM = sm(0xffffff, .22, .52, { map: mkT(drawC(64, 64, (q) => { R(q, 0, 0, 64, 64, '#111'); for (let i = -64; i < 128; i += 16) L(q, i, 0, i-64, 64, '#eb2', 6); })) });
 const aPt = (t, rx, ry, z) => { const a = dr(-28+t*236), c = cos(a); return new V3(c*rx, .9+sin(a)*ry, z+c*c*.082); };
 aM(rt, tbG(pl(25, (i) => aPt(i/24, .52, .476, -2.86)), 40, .026, 8), M[0]);
 const rvG = new Cy(.0046, .0054, .005, 8), eye = new V3(0, 1.07, -2.3), up = new V3(0, 1, 0), td = new V3();
 for (let i = 0; i < 32; i++) { const p = aPt(.03+i/31*.94, .512, .468, -2.842); aM(rt, rvG, M[2], p.x, p.y, p.z).quaternion.setFromUnitVectors(up, td.subVectors(eye, p).normalize()); }
 for (const [a0, a1, s] of [[.24,.35,1],[.65,.76,-1],[.07,.16,1],[.84,.93,-1]]) { const p0 = aPt(a0, .5, .458, -2.852), p1 = aPt(a1, .5, .458, -2.852); aM(rt, tbG([p0, p0.clone().add(p1).multiplyScalar(.5).add(new V3(-s*.022, -.024, .034)), p1], 10, .0085, 6), M[0]); }
 bx(grp(rt, .158, 1.33, -2.83, .17, -.24, -.21), [M[0], ...lA], [[.038,.066,.028,0,0,0,0],[.026,.014,.005,3,0,.019,.015],[.026,.014,.005,2,0,0,.015],[.026,.014,.005,1,0,-.019,.015]]);
 bx(rt, M, [[.168,.026,.024,0,0,1.356,-2.835,.24],[.19,.048,.135,0,0,.9,-2.94],[1.06,.36,.08,1,0,.71,-2.96],[.7,.028,.24,1,0,.87,-3.02,.14]]);
 aM(rt, Pl(.152, .017), sm(0xaab8c6, .96, .06), 0, 1.353, -2.822, .24);
 const hP = pairs([-.09,.92,.09,.92,.14,.98,.14,1.13,.07,1.23,-.07,1.23,-.14,1.13,-.14,.98], (x, y) => new T.Vector2(x, y));
 aM(rt, new T.ShapeGeometry(new T.Shape(hP)), bm(0x3cffb4, { transparent: true, opacity: .045, side: 2, depthWrite: false }), 0, 0, -2.904);
 aM(rt, tbG(hP.map((p) => new V3(p.x, p.y, -2.903)), 28, .0016, 6, true), bm(0x7effc8, { transparent: true, opacity: .76, depthWrite: false }));
 aM(rt, tbG(pairs([-.54,.775,-.37,.878,0,.922,.37,.878,.54,.775], (x, y) => new V3(x, y, -2.93)), 18, .024, 8), M[1]);
 const d = [320, 320, 256].map((w) => { const [c, q] = mkC(w, w), tx0 = mkT(c, 0, 1); tx0.minFilter = tx0.magFilter = T.LinearFilter; tx0.generateMipmaps = false; return { q, tx: tx0 }; });
 const ufc = grp(rt, 0, .798, -2.892, -.1), bG = new Bx(.012, .008, .007), kG = new Cy(.006, .007, .01, 8).rotateX(HP);
 bx(ufc, M, [[.202,.168,.02,1,0,0,-.006],[.194,.16,.006,0,0,0,.003],[.056,.013,.004,3,-.052,.064,.008]]);
 aM(ufc, Pl(.092, .122), bm(0xffffff, { map: d[2].tx, toneMapped: false }), .038, .015, .007);
 for (let i = 0; i < 12; i++) aM(ufc, bG, M[1], -.072+(i%3)*.02, .044-((i/3)|0)*.022, .009);
 for (let i = 0; i < 4; i++) aM(ufc, kG, M[2], -.066+i*.044, -.06, .01);
 for (const s of [-1, 1]) {
 bx(rt, M, [[.015,.185,.022,0,s*.114,1.002,-2.908,.1,0,-s*.15],[.18,.42,.75,1,s*.56,.65,-2.65],[.032,.026,.62,0,s*.5,.835,-2.62]]);
 bx(grp(rt, s*.182, .898, -2.892, 0, -s*.12), [M[0], lA[3], lA[s > 0 ? 4 : 5]], [[.095,.026,.018,0,0,0,0],[.016,.013,.005,1,-.015,0,.01],[.018,.012,.005,2,.016,0,.01]]);
 const ej = grp(rt, s*.356, .748, -2.856, -.14, -s*.24, s*.1), m = grp(rt, s*.234, .798, -2.882, -.1, -s*.14);
 aM(ej, new Bx(.022, .072, .018), hzM); aM(ej, Tor(.016, .0045, 10), hzM, 0, -.042, .005);
 bx(m, M, [[.168,.158,.014,0,0,0,-.002],[.134,.128,.008,1,0,0,.003],[.13,.124,.002,3,0,0,.007]]);
 aM(m, Pl(.126, .12), bm(0xffffff, { map: d[s < 0 ? 0 : 1].tx, toneMapped: false }), 0, 0, .0085);
 for (let i = 0; i < 5; i++) for (const k of [-1, 1]) { const p = (i-2)*.022; aM(m, bG, M[1], p, k*.0685, .009); aM(m, bG, M[1], k*.0735, p, .009, 0, 0, HP); }
 for (const a of [-1, 1]) for (const b of [-1, 1]) aM(m, kG, M[2], a*.073, b*.068, .01);
 }
 for (const [c, i, x, y, z] of [[0xffdfb8,.9,.05,1.22,-2.15],[0x9ec4f0,.34,-.34,1.16,-2.36]]) { const l = new T.PointLight(c, i, 2.5, 1.5); l.position.set(x, y, z); rt.add(l); }
 return ((rt.userData = { d, lA, lastDraw: -1 }), rt);
}

export function updateCockpitAvionics(cg, ac, cb, m, info, t = 0) {
 const u = cg?.userData; if (!u || !ac) return;
 const aoa = ac.alphaDeg ?? 6.5, gd = !!ac.gearDown, al = ac.stallWarning || ac.fuel < 22 || info?.sam;
 [aoa < 5, aoa >= 5 && aoa <= 9.8, aoa > 9.8, al, cb?.lockedTarget || info?.sam, gd].forEach((on, i) => (u.lA[i].emissiveIntensity = i === 3 && on ? 1.8*(.7+.3*sin(t*12)) : on ? 1.9 : .28));
 if (u.lastDraw >= 0 && t - u.lastDraw < .05) return;
 u.lastDraw = t;
 const h = (((ac.hdgDeg ?? 0) % 360) + 360) % 360, rp = info?.rp || ac.pos || [0, 0, 0];
 const a = [dr(ac.pitchDeg||0), dr(ac.rollDeg||0), ac.iasKt??0, ac.altFt??0, h, round(ac.fuel??85), cl(ac.throttle??.6, 0, 1.2), !!ac.afterburnerActive, ac.gLoad??1, ac.mach??0, rp[0]||0, rp[2]||0];
 drawGyro(u.d[0].q, a, gd, t); drawTopo(u.d[1].q, a, cb, info, gd, t);
 const q = u.d[2].q; mfdBg(q, 256, '#031214', '#2eb');
 [['TACAN 09X',AQ],[`HDG ${p3(h)}°`],[`AOA ${aoa.toFixed(1)}°`],[`G ${a[8].toFixed(1)} · M${a[9].toFixed(2)}`,AQ],[gd ? 'HOOK DN' : 'MSTR ARM', gd ? AM : 0],[gd ? '3 GRN / ILS' : 'CVN-09 LINK', gd ? AM : 0]].forEach(([s, c], i) => X(q, s, 16, 42+i*40, c || CY, 22));
 u.d.forEach((x) => (x.tx.needsUpdate = true));
}

export function createNavalTextures() { return { ...triMaps(1024), friendlyDeck: deckTex('09', 0), enemyDeck: deckTex('77', 1), island09: penTex('09', 0), island77: penTex('77', 1), helipad: heliTex(), ...fxMaps() }; }

export function applyAtmospherePreset(th, pk, sD, sC) {
 const p = AP[pk] || AP.sunset, sv = (sD?.isVector3 ? sD.clone() : new V3(...(sD || p.sunDir))).normalize(), sc = sC?.isColor ? sC : new T.Color(...(sC || p.sunColor));
 [th.sky, th.ocean, ...(th.allShips || []).map((s) => s?.userData?.wakeMesh)].forEach((m) => {
 const u = m?.material?.uniforms; if (!u) return;
 u.uSunDir?.value.copy(sv); u.uSunColor?.value.copy(sc);
 for (const k of 'SkyZenith,SkyMid,SkyHorizon,CloudTop,CloudBottom,WaterDeep,WaterShallow,FogColor'.split(',')) u['u'+k]?.value.setRGB(...p[k[0].toLowerCase()+k.slice(1)]);
 if (u.uSunGlow) u.uSunGlow.value = p.sunGlow; if (u.uFogDensity) u.uFogDensity.value = p.fogDensity;
 });
 th.horizon?.userData?.updateAtmosphere?.(sv, sc, new T.Color(...p.fogColor), p.fogDensity);
 return { preset: p, sunVec: sv };
}

export function buildEnemyFighterMesh(tx) { return assembleJet(tx, [[0x303640,0x1e222a,0xc82a22,0xc82a22],[1,1,1,1,1],0,0,[[4.6,.96,5.1,3.3,1.2,-.04,-1.75,-.05]],SP[0][5],[.9,.3,2.4,.4,2.35,.82,2.2,1.4,2],SP[0][7],[0xd94c1a,-2.35],0,0,1]); }

export function buildParkedDeckJetMesh(tx, vI = 0) {
 const rt = new Gr(), alt = vI % 2, chM = sm(0xf0be22, .18, .62), chG = new Bx(.5, .14, .16);
 const j = assembleJet(tx, [[alt ? 0xaebbc8 : 0x8e9ca8,0x45505e,0x525d6b,0xd96420],[1,1,1,1,1],0,0,[[4.2,1.4,3.8,2.2,1.2,-.04,-1.6]],SP[0][5],SP[0][6],SP[0][7],[alt ? 0x34648c : 0xc29844,-2.5],0,0,2]);
 j.position.y = 1.84; j.add(buildGear(1.84, 0, 0)); rt.add(j);
 for (const [x, z] of [[0,-4.3],[-1.8,.92],[1.8,.92]]) for (const k of [-.34,.34]) aM(rt, chG, chM, x, .07, z+k);
 return rt;
}

export function buildCarrierGroup(cfg, tx, hos = false) {
 const rt = shipRoot(cfg), { length: L, width: w, elevation: h } = cfg, x = L*.5, gl = tx?.flareSprite, M = navMats(hos), [hM, dM, bM, rM] = M;
 const dG = plan([1,-.25,1,.26,.58,.47,-1,.38,-1,-.46,-.2,-.6,.18,-.59,.42,-.35], x, w, 1.8, h-1.8), p = dG.getAttribute('position'), u = dG.getAttribute('uv');
 for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i)+x)/L, 1-(p.getZ(i)+w*.62)/(w*1.16));
 u.needsUpdate = true; dG.computeVertexNormals();
 aM(rt, dG, [sm(0xffffff, .16, .82, { map: hos ? tx?.enemyDeck : tx?.friendlyDeck, normalMap: tx?.deckNormal, roughnessMap: tx?.deckRoughness }), dM]);
 aM(rt, plan(H_U, x, w, h-4.2, 2.5, 1.2), hM); aM(rt, plan(H_L, x*.95, w*.84, 3.8, -1), bM);
 bx(rt, M, [
 [14,10.5,7.2,0,x*.94,h-7.4,0,0,0,-.34],[L*.44,5.2,10.5,0,-x*.08,h-4.4,-w*.45],[L*.58,5,7.6,0,x*.04,h-4.2,w*.39],
 [11,5.6,w*.62,1,-x*.965,h-5,-w*.04],[7.5,1.1,w*.66,0,-x*.975,h-7.9,-w*.04],[18,2.2,9.2,1,x*.34,h-2.6,w*.44],[18,2.2,9.2,1,-x*.54,h-2.6,w*.42],
 [5.6,.38,10.2,1,27,h+1.55,1.2,0,0,-.63],[5.6,.38,10.2,1,x*.16,h+1.55,-15.5,0,0,-.63],
 ...pl(5, (i) => [1.6,12.2,2.2,1,-x*.68+i*L*.28,h-6,-w*.44,.56]), ...pl(5, (i) => [1.6,11,2,1,-x*.68+i*L*.28+12,h-5.6,w*.39,-.52]),
 ]);
 const rfG = new Cy(.45, .45, 1.55, 6).rotateZ(HP);
 for (const [zC, x0, x1] of [[-w*.57,-x*.18,x*.16],[-w*.45,-x*.92,-x*.28],[w*.44,-x*.85,x*.48]]) {
 aM(rt, new Bx(x1-x0, 1.3, 2.2), dM, (x0+x1)*.5, h-1.15, zC);
 for (let k = x0+8; k < x1-4; k += 16) aM(rt, rfG, rM, k, h-.35, zC+(zC > 0 ? .55 : -.55));
 }
 for (const [px, pz, rm] of [[x*.62,-w*.36,0],[-x*.76,w*.43,0],[-x*.86,-w*.49,1]]) {
 const g = grp(rt, px, h-3.2, pz);
 bx(g, M, [[6.4,2.2,5.6,0,0,-.4,0], ...(rm ? [[3.1,1.9,2.2,1,.4,2.8,0,0,0,.38]] : [])]);
 cy(g, M, [[1.2,1.5,1.5,1,0,1.45,0], ...(rm ? [] : [[.85,.85,2.5,3,0,3.2,0],[.16,.22,2.6,1,1.5,2.6,0,0,0,-1.2]])]);
 sp(g, rm ? .95 : .85, rM, rm ? -.6 : 0, rm ? 3.6 : 4.45, 0);
 }
 const arrestingWires = pl(4, (i) => { const cb = aM(rt, new Cy(.14, .14, w*.56, 6), rM, -x+38+i*14.5, h+.15, 2-i*2.2); cb.rotation.order = 'YXZ'; cb.rotation.set(HP, -.148, 0); return cb; });
 const isl = grp(rt, -12, h, w*.39);
 bx(isl, [...M, lm(0x55360a, 0xffb848, 2.1)], [
 [46,12.8,14,0,0,6.4,0],[35,9.2,11.8,0,2.5,16.8,0],[22,6.8,10,0,5.5,24.4,0],[13,3.8,8.2,1,-13.5,14.8,.4],
 [19,2.3,12.2,4,5.5,22.8,-.35],[12.5,3,4.6,0,1,19.6,-7.2],[11.8,1.9,5,4,1,19.7,-7.5],
 [6.5,12.4,12.8,0,23.8,6.2,0,0,0,-.18],[5.5,8.8,11.2,0,20.6,16.6,0,0,0,-.16],
 ...[-12,2,14].map((fx) => [2.4,.9,.6,6,fx,10.2,-7.15]),
 ]);
 const pT = hos ? tx?.island77 : tx?.island09;
 if (pT) { const pM = sm(0xffffff, .24, .56, { map: pT }), pG = Pl(13.5, 9.2); aM(isl, pG, pM, 6.5, 14.5, -6.15, 0, PI); aM(isl, pG, pM, 6.5, 14.5, 6.15); }
 addMast(isl, 5.5, 27.6, 0, 22, 2.9, .95, dM, 16);
 const radarBar = grp(isl, 5.5, 49.8, 0), sR = grp(isl, -13.5, 21.8, .4), whG = new Cy(.06, .14, 11.5, 5);
 bx(radarBar, [rM, dM], [[1.8,3,14.8,0,0,0,0],[2.1,1.9,13.6,1,0,0,0]]);
 cy(sR, [dM], [[.45,.7,4.8,0,0,-2.4,0]]); aM(sR, new Bx(1.1, 2.2, 9.2), rM);
 for (const [rx, ry, rz, r] of [[-12.5,17.8,-3.2,1.75],[-14.2,17.6,3.4,1.55],[14.5,28.4,2.2,1.25]]) sp(isl, r, rM, rx, ry, rz);
 for (const [wx, wz] of [[-18,4.8],[-18,-4.8],[14,4.5],[14,-4.5]]) aM(isl, whG, dM, wx, 23, wz);
 const bc = spr(isl, gl, 0xff2822, 10.5, 5.5, 52.6, 0, .98);
 for (const fx of [-12, 2, 14]) spr(isl, gl, 0xffc058, 7.2, fx, 10.2, -7.8, .72);
 const flLt = new T.PointLight(0xffb45c, 2, 62, 1.5); flLt.position.set(6, 11.5, -11.5); isl.add(flLt);
 const tr = grp(rt, 18.5, h, 23.8, 0, -.18);
 bx(tr, M, [[4.2,1.25,2.1,5,0,.85,0],[1.6,.95,1.85,4,.4,1.75,0],[2.4,.18,.18,1,3.2,.45,0],[3.8,.35,1.9,5,6.9,.58,.6]]);
 cy(tr, M, [[.18,.18,3.2,3,6.9,.98,.14,0,0,HP],[.18,.18,3.2,3,6.9,.98,1.06,0,0,HP]]);
 const papiSprites = [];
 if (!hos) {
 const ix = -L*.24, iz = -w*.58;
 bx(rt, M, [[7.5,2.2,6.2,1,ix,h-.6,iz],[2.4,3.6,5,0,ix,h+2,iz]]);
 for (const d of [-5.5,-3.5,3.5,5.5]) spr(rt, gl, 0x32ff78, 5.4, ix-1.4, h+2.4, iz+d, .95);
 for (let i = 0; i < 4; i++) { const s0 = spr(rt, gl, 0xfff8e4, 8.6, ix-1.5, h+1.2+i*1.35, iz, .98); if (s0) papiSprites.push(s0); }
 }
 const eC = hos ? 0xff4426 : 0xffc844, sC = hos ? 0xff3028 : 0x38ff7a;
 for (const [kx, kz, col] of [[-.96,-.46,eC],[-.2,-.59,eC],[.96,-.24,eC],[-.96,.35,eC],[.96,.25,eC],[-.99,-.24,sC],[-.99,.14,sC]]) spr(rt, gl, col, 5.4, kx*x, h+1, kz*w, .88);
 const parkedJetSlots = [[112,14.5,.78],[82,19.5,.62],[56,21.5,.54],[-40,22.5,2.5],[-70,21.5,2.5]].map(([px, pz, rotY]) => ({ x: px, y: h, z: pz, rotY }));
 const wakeMesh = buildShipWakeMesh(L, w, true); rt.add(wakeMesh);
 return ((rt.userData = { radarBar, sR, bc, papiSprites, meatball: papiSprites, arrestingWires, parkedJetSlots, wakeMesh }), rt);
}

export function buildDestroyerGroup(cfg, tx, hos = false) {
 const rt = shipRoot(cfg), { length: L = 155, width: w = 22 } = cfg, x = L*.5, M = navMats(hos), [hM, dM, bM, rM] = M;
 aM(rt, plan(H_U, x, w*1.15, 7.6, 2, .6), hM); aM(rt, plan(H_L, x*.96, w*.98, 3.2, -.9), bM);
 bx(rt, M, [
 [8.5,7.4,3.4,0,x*.94,5.8,0,0,0,-.36],[34,9.2,w*.68,0,-x*.34,12.8,0],[32,13.8,w*.66,0,x*.14,15.2,0],
 [16,4.4,w*.54,0,x*.22,22.6,0],[14.5,2,w*.58,4,x*.24,21.2,0],[13.5,.7,7.8,1,x*.5,9.8,0],[6.2,3.2,4.4,0,x*.72,10.6,0],
 [7.2,7.6,5.4,0,x*.02,21.2,0,0,0,.22],[7.2,7.6,5.4,0,-x*.26,21.2,0,0,0,.22],
 ]);
 cy(rt, M, [[.22,.3,8.2,1,x*.72+5.4,11.7,0,0,0,-1.32]]);
 const vG = new Bx(2.4, .25, 2.8); for (let r = 0; r < 4; r++) for (const z of [-1.8, 1.8]) aM(rt, vG, rM, x*.5-4.5+r*3, 10.22, z);
 if (tx?.helipad) aM(rt, Pl(26, w*.72), sm(0xffffff, .15, .84, { map: tx.helipad }), -x*.76, 9.72, 0, -HP);
 addMast(rt, x*.14, 24.4, 0, 16.5, 1.9, .62, dM, 9.5);
 const radarBar = aM(rt, new Bx(1.1, 1.8, 9.6), rM, x*.14, 41.2, 0);
 spr(rt, tx?.flareSprite, hos ? 0xff3b22 : 0x42e8ff, 7.8, x*.14, 43.4, 0, .92);
 const wakeMesh = buildShipWakeMesh(L, w, false); rt.add(wakeMesh);
 return ((rt.userData = { radarBar, wakeMesh }), rt);
}

export function buildGuidanceRingMesh() { return buildTacticalTargetRing(); }

const { sin, cos, abs, min, max, pow, sqrt, hypot, round, PI } = Math, TAU = PI*2, HP = PI*.5, JIDS = ['yf29','vx14','fa19'];
const Bx = T.BoxGeometry, Cy = T.CylinderGeometry, Gr = T.Group, V3 = T.Vector3, CY = '#3fc', AQ = '#6ff', AM = '#fc3';
const H_U = [-.97,-.35,.56,-.38,.99,0,.56,.38,-.97,.35], H_L = [-.95,-.31,.52,-.33,.97,0,.52,.33,-.95,.31];
const F_BASE = [[-7.15,.01,.01,.01,-.03,.65,0,0,0,0],[-5.45,.54,.33,.28,0,.85,-.01,0,.4,0],[-3.3,1.06,.58,.45,.03,.88,-.01,.06,.6,.09],[-.3,1.72,.74,.54,.06,.82,-.02,.34,.76,.14],[2.4,1.54,.64,.48,.06,.58,-.01,.66,.56,.09],[4.82,1.02,.43,.36,.04,.24,.01,.94,.24,0]];
const SP = [
 [[0x9faeb9,0x4c5868,0x626e7c,0xd96420],[1,1,1,1,1],[6.5,-.1,1.8],1.24,[[2.9,.95,.82,1.95,.92,.01,-3.55],[4.45,1.05,5.2,2.9,1.28,-.03,-1.62,-.08]],[1,3.2,2,.72,2.6,1.24],[.96,.3,2.5,.45,2.65,.9,2.4,1.5,1],[.56,4.86,.45,.33,1.08],[0xc89e46,-2.6],[[2.45,-.38,.78],[4.15,-.34,1.44]],[1.88,1.92,.68,.72,2.25,0,0]],
 [[0xc2cdd8,0x364b64,0x2c3644,0xe6581c],[.66,1.08,.55,0,1.1],[6.2,-.1,-.75],.92,[[3.1,1.4,.85,1.4,.78,-.05,-2.05,0,1],[3.4,.95,5.25,-2.15,.92,-.06,.55,-.04]],0,[.62,.44,2.3,.36,2.45,.84,2.3,1.5,1],[0,4.52,.6,.44,1.18],[0x34648c,-2.35],[[2.3,-.38,.85],[4,-.34,.15]],[1.82,1.9,.66,.96,2.75,1,0]],
 [[0x7b8984,0x424d54,0x2e353d,0xd97b22],[1.03,1.06,.78,1.05,.85],[7.5,.12,1.7],1.18,[[4.5,2.95,2.25,1.55,1.18,-.02,-1.8,-.12],[2.95,1.18,4.05,1.5,3.4,-.14,-.25,.26]],[1,3.35,2.1,.82,2.8,1.12],[.94,.34,2.4,.38,2.7,1,2.5,1.4,0],[.58,4.78,.47,.35,1.05],[0x386484,-2.38],[[2.55,-.46,.55,1],[4.15,-.36,1.1,2],[5.55,-.22,1.48,0]],[1.94,2.35,.62,.78,2.25,0,1]],
];

function pl(n, f) { return Array.from({ length: n }, (_, i) => f(i)); }
function pairs(a, f) { return pl(a.length >> 1, (i) => f(a[i*2], a[i*2+1])); }
function Pl(w, h) { return new T.PlaneGeometry(w, h); }
function Tor(r, t, s, a = TAU) { return new T.TorusGeometry(r, t, 6, s, a); }
function sm(c, m = .48, r = .46, ex) { return new T.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...ex }); }
function met(c, m = .82, r = .28, ex) { return sm(c, m, r, { envMapIntensity: 1.45, ...ex }); }
function lm(c, e, i = 1) { return sm(c, .12, .24, { emissive: e, emissiveIntensity: i }); }
function bm(c, ex) { return new T.MeshBasicMaterial({ color: c, ...ex }); }
function gm(c, o) { return bm(c, { transparent: true, opacity: o, blending: 2, depthWrite: false }); }
function aM(p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new T.Mesh(g, m); o.position.set(x, y, z); if (rx || ry || rz) o.rotation.set(rx, ry, rz); p.add(o); return o; }
function sp(p, r, m, x = 0, y = 0, z = 0) { return aM(p, new T.SphereGeometry(r, 8, 6), m, x, y, z); }
function grp(pa, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = new Gr(); g.position.set(x, y, z); if (rx || ry || rz) g.rotation.set(rx, ry, rz); if (pa) pa.add(g); return g; }
function bx(p, M, rows) { for (const r of rows) aM(p, new Bx(r[0], r[1], r[2]), M[r[3]], r[4], r[5], r[6], r[7]||0, r[8]||0, r[9]||0); }
function cy(p, M, rows) { for (const r of rows) aM(p, new Cy(r[0], r[1], r[2], 8), M[r[3]], r[4], r[5], r[6], r[7]||0, r[8]||0, r[9]||0); }
function spr(p, map, c, sz, x, y, z, op = .9, ord = 0) { if (!map) return null; const s = new T.Sprite(new T.SpriteMaterial({ map, color: c, transparent: true, opacity: op, blending: 2, depthWrite: false })); s.scale.setScalar(sz); s.position.set(x, y, z); if (ord) s.renderOrder = ord; p.add(s); return s; }
function tbG(pts, sg, rd, rs, c0 = false) { return new T.TubeGeometry(new T.CatmullRomCurve3(pts, c0), sg, rd, rs, c0); }
function plan(pts, sx, sz, h, y0, bv = 0) { return new T.ExtrudeGeometry(new T.Shape(pairs(pts, (x, z) => new T.Vector2(x*sx, -z*sz))), { depth: h, bevelEnabled: !!bv, bevelSize: bv, bevelThickness: bv, bevelSegments: 1 }).rotateX(-HP).translate(0, y0, 0); }
function shipRoot(c) { return grp(null, c.x, 0, c.z, 0, dr(90-(c.headingDeg ?? 90))); }
function navMats(h) { return [sm(h ? 0x303540 : 0x586472, .44, .48), sm(h ? 0x20242c : 0x333c46, .56, .5), sm(0x76201a, .22, .64), sm(0xe8eef2, .22, .36), sm(h ? 0xd84624 : 0x24b4be, .88, .12, { emissive: h ? 0x58180a : 0x186c7a, emissiveIntensity: 1.15 }), sm(h ? 0xc86428 : 0xf0be22, .35, .42)]; }
function addMast(p, x, y, z, h, w0, w1, mat, sp0) { const g = grp(p, x, y, z); aM(g, new Cy(w1, w0, h, 4), sm(0x2c343e, .62, .44, { wireframe: true }), 0, h*.5, 0, 0, .785); bx(g, [mat], [[.55,.45,sp0,0,0,h*.58,0],[.42,.36,sp0*.68,0,0,h*.82,0]]); }
function mkG(pos, uvs, ix) { const g = new T.BufferGeometry().setIndex(ix).setAttribute('position', new T.Float32BufferAttribute(pos, 3)).setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals(); return g; }
function cr(a, b, c, d, t) { return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3); }
function cap(ix, b, n, d) { for (let k = 1; k < n-1; k++) ix.push(b, d > 0 ? b+k+1 : b+k, d > 0 ? b+k : b+k+1); }

function loft(st, sg = 32, rg = 26) {
 const n = st.length, z0 = st[0][0], zS = max(.01, st[n-1][0]-z0), pos = [], uvs = [], ix = [], v = [];
 for (let rI = 0; rI < rg; rI++) {
 const f = rI/(rg-1)*(n-1), i = min(n-2, f|0), t = f-i, a = st[max(0, i-1)], b = st[i], c = st[i+1], d = st[min(n-1, i+2)], z = b[0]+(c[0]-b[0])*t, vv = (z-z0)/zS*max(1.2, zS*.24);
 for (let k = 0; k < 9; k++) v[k] = max(k < 3 ? .002 : -99, cr(a[k+1]||0, b[k+1]||0, c[k+1]||0, d[k+1]||0, t));
 const [rx, rt, rb, yo, ch, cy0, tl, fb, sp0] = v;
 for (let j = 0; j < sg; j++) {
   const u = j/sg, th = u*TAU, sn = sin(th), aS = abs(sn);
   let yr = sn >= 0 ? rt*pow(aS, 1+ch*.46) : -rb*pow(aS, 1+ch*.34)*(1-fb*.3*(1-aS));
   if (sp0 > .005 && sn > .55) yr += sp0*((sn-.55)/.45)**2*rt;
   if (tl > .01) yr *= 1+tl*(.3*sin(2*th)**2-.38*pow(aS, 2.3));
   pos.push(rx*cos(th)*(1+ch*.075*(1-aS)**2), yo+cy0*(1-aS)+yr, z); uvs.push(u*2, vv);
 }
 }
 for (let i = 0; i < rg-1; i++) for (let j = 0; j < sg; j++) { const a = i*sg+j, a1 = i*sg+(j+1)%sg; ix.push(a, a1, a+sg, a1, a1+sg, a+sg); }
 if (st[n-1][1] > .04) cap(ix, (rg-1)*sg, sg, -1);
 return mkG(pos, uvs, ix);
}

function wing([rc = 3.6, tc = 1, sp0 = 5, sw = 2.4, tr = .075, tt = .048, di = 0, mr = 1, vt = 0]) {
 const sgn = vt || mr >= 0 ? 1 : -1, cm = vt ? 0 : .012, pos = [], uvs = [], ix = [];
 for (let f = 0; f <= 1; f++) {
 const ch = f ? tc : rc, th = f ? tt : tr, xS = sgn*sp0*f, zL = sw*f, yD = di*f;
 for (let pi = 0; pi < 15; pi++) { const xc = .5*(1+cos(pi*PI/7)), wz = zL+xc*ch, yt = 5*th*(.297*sqrt(xc)-.126*xc-.352*xc*xc+.182*xc**3); pos.push(xS, yD+(cm*4*xc*(1-xc)+(pi <= 7 ? yt : -yt))*ch, wz); uvs.push(abs(xS)*.24, wz*.24); }
 }
 for (let j = 0; j < 14; j++) { const b = j+15; ix.push(...(sgn > 0 ? [j,b,b+1,j,b+1,j+1] : [j,b+1,b,j,j+1,b+1])); }
 cap(ix, 15, 14, sgn); cap(ix, 0, 14, -sgn);
 const g = mkG(pos, uvs, ix); if (vt) { g.rotateZ(HP); g.computeVertexNormals(); } return g;
}

function noz(oR, iR, len, n = 14) {
 const g = new Gr(), pM = met(0x282e38, .88, .26), core = lm(0x3e1505, 0xff6e1a, 2.8), pG = new Bx(TAU*oR/n*1.16, max(.028, oR*.072), len), pt = Math.atan2(oR-iR, len);
 cy(g, [met(0x3a4350, .84, .32), core], [[oR*1.04,oR*1.08,len*.32,0,0,0,len*.14,HP],[oR*.16,oR*.78,len*.28,1,0,0,len*.22,HP]]);
 for (let k = 0; k < n; k++) { const a = k*TAU/n, r = (oR+iR)*(k%2 ? .47 : .5), o = aM(g, pG, pM, -sin(a)*r, cos(a)*r, len*.55); o.rotation.order = 'ZYX'; o.rotation.set(pt, 0, a); }
 return ((g.userData.coreMat = core), g);
}

function buildGear(H, gl, hv = 0) {
 const g = new Gr(), M = [met(0xd8dfe6, .68, .3), met(0xf0f6fc, .95, .1), sm(0x16181c, .08, .86), met(0xc4ccd6, .84, .26), sm(0x4c5664, .48, .46), lm(0xfff4d0, 0xfff0c4, 2.6)];
 const nY = -H+.25, mY = -H+.35, mX = hv ? 1.98 : 1.75;
 const wh = (x, y, z, r) => cy(g, M, [[r,r,r*.72,2,x,y,z,0,0,HP],[r*.52,r*.52,r*.78,3,x,y,z,0,0,HP]]);
 for (const [x, tY, bY, z, r, tl] of [[0,-.34,nY,-4.3,.082,0],[-mX,-.26,mY,.92,.098,.08],[mX,-.26,mY,.92,.098,-.08]]) {
 const L = max(.42, tY-bY);
 cy(g, M, [[r,r*.86,L*.62,0,x*(tl?.96:1),tY-L*.3,z,0,0,tl],[r*.68,r*.66,L*.48,1,x,bY+L*.24,z]]);
 bx(g, M, [[.04,.24,.05,0,x,bY+L*.42,z+.14,.55],[.04,.24,.05,0,x,bY+L*.28,z+.14,-.55]]);
 }
 bx(g, M, [[.14,.14,.12,5,0,nY+.48,-4.42],[.04,.38,.95,4,.22,-.44,-4.22,0,0,-.18]]);
 spr(g, gl, 0xfff0c4, 1.55, 0, nY+.48, -4.52, .88);
 for (const s of [-1, 1]) { wh(s*.17, nY, -4.3, .25); wh(s*(mX+.15), mY, .92, .35); if (hv) wh(s*(mX-.15), mY, .92, .35); bx(g, M, [[.045,.48,1.32,4,s*(mX-.36),-.44,.92,0,0,-s*.16]]); }
 return g;
}

function assembleJet(tx, [cols, fS, tp, ix, wings, sb, fn, nz, cnS, ord, cfg, lite = 0]) {
 const rt = new Gr(), [gH, hkL, hkA, abY, flZ, can, hv] = cfg || [], [wS, hS, cS, tS, sS] = fS;
 const st = F_BASE.map((r) => [r[0],r[1]*wS,r[2]*hS,r[3]*hS,r[4],r[5]*cS,r[6],r[7]*tS,r[8],r[9]*sS]);
 const aS = (c, m = .6, r = 1) => met(c, m, r, { map: tx.aircraftSkin, normalMap: tx.aircraftNormal, roughnessMap: tx.aircraftRoughness });
 const M = [aS(cols[0]), aS(cols[1], .58, 1.04), aS(cols[2], .34, 1.14), met(cols[3], .42, .36), met(0x282e38, .86, .26), lm(0x1e6e58, 0x38ffc4, 2), sm(0x090b0e, .2, .9)];
 const tm = [], nS = [];
 aM(rt, loft(st, lite ? 18 : 34, lite ? 14 : 28), M[0]);
 aM(rt, loft(st.slice(0, 3).map((s) => s.map((v, i) => (i > 0 && i < 4 ? v*1.02 : v))), 14, 8), M[2]);
 cy(rt, [met(0xdce4ec, .94, .14), met(0xc8d2dc, .88, .22)], [[.008,.025,.68,0,0,-.04,st[0][0]-.32,HP], ...(hv ? [[.032,.045,1.28,1,.56,.26,-4.35,1.45,-.18]] : [])]);
 if (!lite) bx(rt, M, [[.028,.32,.42,1,0,.84,-.45,-.42],[.024,.24,.32,1,0,.74,2.15,-.45],[.024,.22,.34,1,0,-.58,-1.2,.35]]);
 const [fx, fy, fz, cant, frc, ftc, fsp, fsw, fM] = fn;
 for (const s of [-1, 1]) {
 if (ix) bx(rt, M, [[.64,.48,3.1,1,s*ix,-.05,-1.65,0,0,-s*.2],[.66,.06,.6,0,s*ix,.2,-3.45,0,s*.3,-s*.2],[.5,.38,.3,6,s*ix,-.05,-3.18,0,0,-s*.2]]);
 for (const [rc0, tc, sp0, sw, x, y, z, di = 0, uD = 0] of wings) aM(rt, wing([rc0,tc,sp0,sw,.072,.048,di,s]), M[uD], s*x, y, z);
 if (can) aM(rt, wing([1.32,.46,2.02,.86,.06,.04,.14,s]), M[3], s*.64, .14, -3.9);
 if (tp) { const [wx, wy, wz] = tp; bx(rt, M, [[.09,.11,1.72,4,s*wx,wy,wz],[.66,.03,.48,3,s*(wx-.78),wy+.07,wz-.1], ...(lite ? [] : [[.032,.055,.92,5,s*.84,.05,-4.15,0,s*.14],[.035,.042,.82,5,s*(wx+.048),wy+.02,wz+.05]])]); }
 if (sb) { const [sx, sz, rc0, tc, sp0, sw] = sb; aM(rt, wing([rc0,tc,sp0,sw,.058,.04,0,s]), M[1], s*sx, .02, sz); }
 const fg = grp(rt, s*fx, fy, fz, 0, 0, -s*cant); aM(fg, wing([frc,ftc,fsp,fsw,.058,.04,0,1,1]), M[fM === 2 ? 3 : fM]);
 if (!lite) bx(fg, M, [[.09,.2,.88,3,0,fsp*.86,fsw+ftc*.4],[.048,.12,.72,5,s*.042,fsp*.72,fsw+ftc*.34]]);
 }
 const [nx, nZ, oR, iR, nL] = nz, nXs = nx ? [-nx, nx] : [0], bPos = nXs.map((x) => [x, .04, nZ+nL*.88]);
 for (const x of nXs) { const n = noz(oR, iR, nL, lite ? 8 : 14); n.position.set(x, .04, nZ); rt.add(n); tm.push(n.userData.coreMat); }
 const cn = grp(rt, 0, .46, cnS[1]);
 bx(cn, [sm(0x15181e, .3, .78), sm(0x242a28, .2, .72), lm(0x38ffc4, 0x38ffc4, 1.2)], [[.78,.2,2.28,0,0,-.06,.04],[.43,.52,.14,1,0,.24,.22,-.28],[.35,.23,.01,2,0,.28,-.74,.38]]);
 sp(cn, .16, sm(0xd4dae0, .52, .24), 0, .49, .1);
 aM(cn, loft([[-1.78,.01,.01,.01],[-.71,.44,.58,.03],[.39,.49,.64,.04],[1.78,.01,.01,.01]], 16, 9), sm(cnS[0], .26, .06, { transparent: true, opacity: .56, envMapIntensity: 2.3, depthWrite: false })).renderOrder = 2;
 aM(cn, Tor(.47, .024, 12, PI), M[4], 0, .04, -.53).scale.set(1, 1.31, 1);
 if (lite) { if (lite === 1) rt.add((rt.userData.burnerGroup = createAfterburnerPlumeGroup(bPos, 3.6, iR*.9))); return rt; }
 const ab = grp(rt, 0, abY, .62), fl = grp(rt, 0, -.08, flZ), gl = tx.flareSprite, gr = buildGear(gH, gl, hv), hkR = hv ? .052 : .042, hk = grp(rt, 0, -.34, 3.05);
 bx(ab, M, [[.86,.06,1.72,1,0,.03,.86],[.74,.025,.15,3,0,.068,1.55]]);
 for (const s of [-1, 1]) aM(fl, new Bx(2.6, .07, .5), M[1], s*2.75, -.02, .25);
 cy(hk, [sm(0x16191e, .35, .62), sm(0xf2be1a, .24, .44)], [[hkR,hkR*.82,hkL,0,0,0,hkL*.5,HP], ...[.2,.4,.6,.8].map((f) => [hkR*1.08,hkR*1.08,.18,1,0,0,hkL*f,HP])]);
 aM(hk, Tor(hv ? .15 : .13, .038, 10, 4.1), met(0xeef4fa, .94, .14), 0, -.05, hkL+.04, 0, HP, -.35);
 const bn = createAfterburnerPlumeGroup(bPos, 4.4, iR*.92), vp = createTransonicVaporGroup({ wingSpan: tp[0]*2 });
 rt.add(gr, bn, vp);
 const bM = met(0xe2e8ee, .38, .34), ms = [];
 for (const [ax, y, z, k = 0] of ord) for (const s of [-1, 1]) {
 const x = s*ax, r = [.08,.115,.16][k], L = [2.65,3.2,2.1][k], m = grp(rt, x, y, z);
 aM(rt, new Bx(.08, .3, 1.35), M[1], x, y+.16, z-.1);
 cy(m, [k > 1 ? M[1] : bM, M[3], M[4]], [[r,r,L,0,0,0,0,HP], ...(k < 2 ? [[r*1.05,r*1.05,.15,1,0,0,-L*.22,HP],[.005,r,.45,2,0,0,-L*.5-.22,-HP]] : [])]);
 if (k < 2) { bx(m, M, [[r*4.8,.022,.36,4,0,0,L*.38,0,0,.785],[r*4.8,.022,.36,4,0,0,L*.38,0,0,-.785]]); ms.push(m); }
 }
 const [wx, wy, wz] = tp, nG = new T.SphereGeometry(.09, 6, 6), tP = [fx+sin(cant)*fsp, fy+cos(cant)*fsp, fz+fsw+ftc*.75];
 for (const s of [-1, 1]) {
 const wc = s < 0 ? 0xff2822 : 0x22ff6a;
 aM(rt, nG, bm(wc), s*wx, wy, wz-.2); spr(rt, gl, wc, 1.3, s*wx, wy, wz-.2, .86);
 nS.push(aM(rt, nG, bm(0xffffff), s*tP[0], tP[1], tP[2])); const st0 = spr(rt, gl, 0xffffff, 1.05, s*tP[0], tP[1], tP[2], .9); if (st0) nS.push(st0);
 }
 return (rt.userData = { root: rt, ab, fl, gr, bn, vp, ms, tm, hk, hkA, nS });
}

function p3(n) { return ('00'+round(n)).slice(-3); }
function sv(q, x, y, r, fn) { q.save(); if (x||y) q.translate(x, y); if (r) q.rotate(r); fn(); q.restore(); }
function sf(q, f, s, w = 2) { if (f) { q.fillStyle = f; q.fill(); } if (s) { q.strokeStyle = s; q.lineWidth = w; q.stroke(); } }
function L(q, a, b, x, y, s, w = 2) { q.beginPath(); q.moveTo(a, b); q.lineTo(x, y); sf(q, 0, s, w); }
function R(q, x, y, w, h, f, s, lw = 2) { if (f) { q.fillStyle = f; q.fillRect(x, y, w, h); } if (s) { q.strokeStyle = s; q.lineWidth = lw; q.strokeRect(x, y, w, h); } }
function C(q, x, y, r, f, s, w = 2, a0 = 0, a1 = TAU, ccw = false) { q.beginPath(); q.arc(x, y, r, a0, a1, ccw); sf(q, f, s, w); }
function P(q, a, f, s, w = 2, c0 = 1) { q.beginPath(); for (let i = 0; i < a.length; i += 2) q[i ? 'lineTo' : 'moveTo'](a[i], a[i+1]); if (c0) q.closePath(); sf(q, f, s, w); }
function X(q, s, x, y, c = CY, sz = 16, al = 'left') { q.fillStyle = c; q.font = `bold ${sz}px Consolas,monospace`; q.textAlign = al; q.fillText(s, x, y); q.textAlign = 'left'; }
function G(q, rad, args, st) { const g = rad ? q.createRadialGradient(...args) : q.createLinearGradient(...args); st.forEach(([k, v]) => g.addColorStop(k, v)); return g; }
function mfdBg(q, S, bg, bd) {
 R(q, 0, 0, S, S, bg); for (let y = 16; y < S; y += 16) L(q, 0, y, S, y, '#3fc1', 1); R(q, 4, 4, S-8, S-8, 0, bd, 2.4);
 for (const [x, y, dx, dy] of [[8,8,18,18],[S-8,8,-18,18],[8,S-8,18,-18],[S-8,S-8,-18,-18]]) P(q, [x+dx,y,x,y,x,y+dy], 0, AQ, 3, 0);
}

function drawGyro(q, a, gd, t) {
 const cx = 160, cy = 148, Rad = 88, pY = cl(a[0]*165, -78, 78);
 mfdBg(q, 320, '#020c12', '#188');
 sv(q, 0, 0, 0, () => {
 q.beginPath(); q.arc(cx, cy, Rad, 0, TAU); q.clip(); q.translate(cx, cy); q.rotate(-a[1]);
 R(q, -130, -150, 260, 150+pY, G(q, 0, [0,-108,0,pY], [[0,'#072a5c'],[.65,'#0e6bb8'],[1,'#3df']]));
 R(q, -130, pY, 260, 175, G(q, 0, [0,pY,0,148], [[0,'#c62'],[.45,'#731'],[1,'#2d1208']]));
 for (const l of [-.68,-.34,0,.34,.68]) { q.beginPath(); q.ellipse(0, 0, max(4, abs(l)*Rad), Rad, 0, 0, TAU); sf(q, 0, '#8ff5', 1.2); }
 for (const d of [-30,-20,-10,10,20,30]) { const w = d%20 ? 20 : 34; L(q, -w, pY-d*2.6, w, pY-d*2.6, d > 0 ? '#bffd' : '#fd9d', 1.8); }
 L(q, -110, pY, 110, pY, '#eff', 3);
 });
 C(q, cx, cy, Rad, G(q, 1, [cx-32,cy-36,4,cx,cy,Rad], [[0,'#aff3'],[.55,'#2df1'],[1,'#0fd4']]), CY, 2.4);
 sv(q, cx, cy, -dr(a[4]), () => {
 C(q, 0, 0, 104, 0, '#3fc8', 1.5); q.textBaseline = 'middle';
 for (let d = 0; d < 360; d += 15) {
   const an = dr(d-90), mj = !(d%45), c0 = cos(an), s0 = sin(an);
   L(q, c0*(mj ? 97 : 100), s0*(mj ? 97 : 100), c0*106, s0*106, mj ? AQ : '#3fc7', 1.5);
   if (!(d%90)) X(q, 'NESW'[d/90], c0*115, s0*115, '#8ff', 12, 'center');
 }
 });
 P(q, [cx,58,cx-7,47,cx+7,47], AM); P(q, [118,cy,146,cy,cx,cy+12,174,cy,202,cy], 0, AM, 3.2, 0); C(q, cx, cy, 4, AM);
 const ab = (a0, a1, fr, col, lb, vl) => {
 const ccw = a0 > a1, x = ccw ? 306 : 14, al = ccw ? 'right' : 'left';
 C(q, cx, cy, 120, 0, '#2894', 9, a0, a1, ccw); C(q, cx, cy, 120, 0, col, 7, a0, a0+(a1-a0)*cl(fr, 0, 1), ccw);
 X(q, lb, x, 278, col, 15, al); X(q, vl, x, 298, col, 17, al);
 };
 ab(dr(148), dr(214), a[5]/100, a[5] < 25 ? (sin(t*10) > 0 ? '#f43' : '#fb2') : CY, a[5] < 25 ? 'BINGO' : 'FUEL', `${a[5]}%`);
 ab(dr(32), dr(-34), a[6]/1.2, a[7] ? '#f62' : '#2ef', a[7] ? 'A/B MAX' : 'THR', `${round(a[6]*100)}%`);
 X(q, `IAS ${round(a[2])}`, 14, 28, AQ, 17); X(q, `ALT ${round(a[3])}`, 306, 28, AQ, 17, 'right');
 X(q, gd ? '3 GRN · HOOK DN' : `FCS OPT · M ${a[9].toFixed(2)}`, cx, 304, gd ? AM : CY, 15, 'center');
}

function drawTopo(q, a, cb, info, gd, t) {
 const cx = 152, cy = 166, mR = 114, hR = dr(a[4]), cs = cos(hR), sn = sin(hR);
 const pr = (x, z) => [cx+((x-a[10])*cs-(z-a[11])*sn)*.024, cy+((x-a[10])*sn+(z-a[11])*cs)*.024];
 mfdBg(q, 320, '#020e0f', '#197');
 for (const r of [38,76,mR]) C(q, cx, cy, r, 0, '#3da5', 1.3);
 L(q, cx, 52, cx, 280, '#2985', 1.2); L(q, 38, cy, 266, cy, '#2985', 1.2);
 const sw = (t*1.85)%TAU;
 q.beginPath(); q.moveTo(cx, cy); q.arc(cx, cy, mR, sw-.58, sw); q.closePath();
 sf(q, G(q, 1, [cx,cy,4,cx,cy,mR], [[0,'#3fc1'],[1,'#3fc5']]));
 L(q, cx, cy, cx+cos(sw)*mR, cy+sin(sw)*mR, CY, 2.4);
 let nH = 0;
 sv(q, 0, 0, 0, () => {
 q.beginPath(); q.arc(cx, cy, 112, 0, TAU); q.clip();
 for (const isl of ISL) {
   const [ix, iy] = pr(isl.x, isl.z); if (hypot(ix-cx, iy-cy) > 154) continue;
   const rx0 = max(10, isl.rx*.024), ry0 = max(8, isl.rz*.024);
   for (let rg = 0; rg < 4; rg++) {
     const sc = 1-rg*.24, pts = [];
     for (let k = 0; k < 12; k++) { const an = k*TAU/12, wb = 1+.14*sin(an*3+isl.seed+rg)+.08*cos(an*5-isl.seed); pts.push(ix+cos(an+isl.rot-hR)*rx0*sc*wb, iy+sin(an+isl.rot-hR)*ry0*sc*wb); }
     P(q, pts, 0, ['#3fc5','#3fc8','#3fcb','#8fd'][rg], rg === 3 ? 1.6 : 1.15);
   }
 }
 const [fx, fy] = pr(FC.x, FC.z);
 sv(q, fx, fy, HP-hR, () => { R(q, -5, -13, 10, 26, '#4ff'); L(q, 0, -18, 0, 18, AM, 1.6); });
 for (const e of [...(cb?.enemyFighters||[]), ...(cb?.enemyShips||[]), ...(cb?.radarGarrisons||[])]) if (e.alive) {
   nH++; const [ex, ey] = pr(e.pos[0], e.pos[2]); if (hypot(ex-cx, ey-cy) >= 110) continue;
   const lk = cb?.lockedTarget?.id === e.id, col = lk ? '#fd3' : '#f34';
   P(q, [ex,ey-6,ex+5.5,ey,ex,ey+6,ex-5.5,ey], col); L(q, ex, ey, ex+(cx-ex)*.14, ey+(cy-ey)*.14, col, 2);
   if (lk) R(q, ex-10, ey-10, 20, 20, 0, col, 2);
 }
 });
 const dv = info?.glideErr ?? cl((a[3]-220)/180, -1, 1), gy = 160-dv*72;
 R(q, 276, 68, 32, 184, '#011d', '#fb2', 2); L(q, 272, 160, 312, 160, '#fb2', 2);
 P(q, [292,gy-9,301,gy,292,gy+9,283,gy], abs(dv) < .28 ? CY : '#f92');
 if (gd || abs(dv) < .95) { L(q, 124, cy-dv*34, 180, cy-dv*34, '#fc2b', 1.6); L(q, cx, 140, cx, 192, '#fc2b', 1.6); }
 P(q, [cx,160,147,171,157,171], '#fff');
 X(q, `HDG ${p3(a[4])}`, 14, 28, AQ, 17); X(q, gd ? 'ILS CH09' : 'AESA 25NM', 306, 28, gd ? AM : CY, 17, 'right');
 X(q, `TRK ${nH} HOSTILE`, 14, 304, CY, 14); X(q, 'CH09 GS', 308, 304, AM, 14, 'right');
}

function prng(s) { return () => ((s = (Math.imul(s, 1664525)+1013904223)>>>0)/4294967296); }
function mkC(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function drawC(w, h, fn) { const [c, q] = mkC(w, h); fn(q); return c; }
function mkT(c, rep = 1, srgb = 1) { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = rep ? 1000 : 1001; t.anisotropy = 8; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; return t; }
function fillImg(S, fn) { const [c, q] = mkC(S, S), img = q.createImageData(S, S), d = img.data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const p = (y*S+x)*4; d[p+3] = 255; fn(x, y, d, p); } q.putImageData(img, 0, 0); return c; }
function sobel(h, S, str) { const m = S-1; return fillImg(S, (x, y, d, p) => { const y0 = y*S, nx = (h[y0+((x-1)&m)]-h[y0+((x+1)&m)])*str*2, ny = (h[((y-1)&m)*S+x]-h[((y+1)&m)*S+x])*str*2, iv = 127.5/hypot(nx, ny, 1); d[p] = nx*iv+127.5; d[p+1] = ny*iv+127.5; d[p+2] = iv+127.5; }); }

function triMaps(S = 1024) {
 const rnd = prng(42197), h = new Float32Array(S*S), r = new Float32Array(S*S);
 const skin = fillImg(S, (x, y, d, p) => {
 const xi = (x/171)|0, yi = (y/171)|0, lx = x%171, ly = (y+((yi&1)&&((x>>6)&1)?14:0))%171, ph = ((xi*73+yi*137)%19)-9;
 const sY = 512+abs(((x*2)%96)-48)*.52, saw = abs(y-sY) < 2.2 || (abs(y-(sY+188)) < 2.2 && x > 180 && x < 840);
 const g = lx < 2 || ly < 2 || saw, tp = !g && (lx < 7 || lx > 165 || ly < 6 || ly > 166 || abs(y-sY) < 6.5), rv = !g && (((ly === 10 || ly === 160) && x%18 < 2) || (lx === 10 && y%18 < 2));
 const v = g ? 124 : rv ? 154 : (tp ? 222 : 208)+ph+sin(x*.43+ph)*2.5+(rnd()-.5)*3.8, id = y*S+x;
 h[id] = (g ? -.78 : rv ? -.38 : tp ? .14 : ph*.005)+(rnd()-.5)*.018; r[id] = g ? .78 : tp ? .46 : rv ? .58 : .24+((xi*29+yi*53)%9)*.01;
 d[p] = v; d[p+1] = v+4; d[p+2] = v+11;
 });
 return { aircraftSkin: mkT(skin), aircraftNormal: mkT(sobel(h, S, 2.55), 1, 0), aircraftRoughness: mkT(fillImg(S, (x, y, d, p) => (d[p] = d[p+1] = d[p+2] = r[y*S+x]*255)), 1, 0) };
}

function penTex(lbl, hos) { return mkT(drawC(256, 192, (q) => { R(q, 0, 0, 256, 192, hos ? '#262b35' : '#4a5664'); R(q, 6, 6, 244, 180, 0, hos ? '#d43' : '#9bc', 6); q.textBaseline = 'middle'; X(q, lbl, 132, 102, '#111', 138, 'center'); X(q, lbl, 128, 98, hos ? '#f43' : '#fff', 138, 'center'); }), 0, 1); }
function heliTex() { return mkT(drawC(256, 256, (q) => { R(q, 0, 0, 256, 256, '#313942'); R(q, 10, 10, 236, 236, 0, '#eb2', 8); C(q, 128, 128, 86, 0, '#fff', 10); R(q, 86, 72, 18, 112, '#fff'); R(q, 152, 72, 18, 112, '#fff'); R(q, 86, 118, 84, 20, '#fff'); }), 0, 1); }

function deckTex(lbl, hos) {
 return mkT(drawC(2048, 1024, (q) => {
 const rnd = prng(hos ? 91233 : 66109), acc = hos ? '#d43' : '#eb2';
 const pat = fillImg(256, (x, y, d, p) => { const g = (rnd()-.5)*24+sin(x*.1+y*.05)*4; d[p] = (hos?33:36)+g; d[p+1] = (hos?35:41)+g; d[p+2] = (hos?42:48)+g; });
 R(q, 0, 0, 2048, 1024, q.createPattern(pat, 'repeat')); R(q, 24, 24, 2000, 976, 0, acc, 10);
 for (let y = 30; y < 994; y += 36) { R(q, 20, y, 22, 18, acc); R(q, 20, y+18, 22, 18, '#112'); }
 for (const [x0, y0, l, a] of [[1170,560,800,0],[1210,355,760,-.025],[880,165,510,-.15]]) sv(q, x0, y0, a, () => { R(q, -52, -30, 44, 60, '#334'); R(q, 0, -10, l, 20, '#556'); R(q, 4, -3, l-8, 6, '#122'); });
 sv(q, 56, 628, -.305, () => {
   R(q, 0, -206, 1480, 412, '#1125');
   for (const s of [-1, 1]) { R(q, 10, s*198-7, 1460, 14, '#fff'); R(q, 10, s*182-4, 1460, 8, acc); R(q, 390, s*66-11, 138, 22, '#fff'); }
   q.setLineDash([74, 46]); L(q, 42, 0, 1446, 0, '#fff', 11); q.setLineDash([]);
   for (let y = -132; y <= 132; y += 44) if (abs(y) >= 20) R(q, 28, y-9, 54, 18, '#fff');
   for (let w = 0; w < 4; w++) { R(q, 166+w*84, -188, 18, 376, '#0008'); R(q, 172+w*84, -192, 5, 384, '#abc'); }
   for (let i = 0; i < 80; i++) R(q, 85+rnd()*580, (rnd()+rnd()-1)*135, 55+rnd()*190, 5, '#0004');
 });
 sv(q, 1863, 460, HP, () => { q.textBaseline = 'middle'; X(q, lbl, 0, 0, hos ? '#f43' : '#fff', 175, 'center'); });
 }), 0, 1);
}

function fxMaps() {
 const rnd = prng(77321), S = 512, h = new Float32Array(S*S);
 const r0 = fillImg(S, (x, y, d, p) => { const a = x/81.5, b = y/81.5, g = (rnd()-.5)*.36, m = sin(a*2+b)*.035+cos(a*3-b*2)*.025; h[y*S+x] = m+g; d[p] = d[p+1] = d[p+2] = (.84-m*.35+g*.24)*255; });
 const deckNormal = mkT(sobel(h, S, .72), 1, 0), deckRoughness = mkT(r0, 1, 0); deckNormal.repeat.set(8, 4); deckRoughness.repeat.set(8, 4);
 const mkG = (st) => mkT(drawC(256, 256, (q) => R(q, 0, 0, 256, 256, G(q, 1, [128,128,2,128,128,126], st))), 0, 1);
 const flare = mkG([[0,'#fff'],[.24,'#ffd8'],[.6,'#fa53'],[1,'#f610']]);
 const rk = fillImg(256, (x, y, d, p) => { const a = x/40.7, b = y/40.7, c0 = abs(sin(a*5+sin(b*4)*1.9)) < .05 ? -26 : 0, st = sin(b*5)*14+cos(b*13)*7+sin(a*4+b*2)*9+(rnd()-.5)*22+c0, lc = sin(a*2+b*3)*cos(a*3-b*2) > .42 ? 14 : 0; d[p] = 56+st-lc*.7; d[p+1] = 54+st*.9+lc; d[p+2] = 50+st*.75-lc*.8; });
 return { deckNormal, deckRoughness, smokeSprite: mkG([[0,'#fffa'],[.5,'#eef5'],[1,'#cde0']]), flareSprite: flare, softGlow: flare, cliffRock: mkT(rk) };
}
