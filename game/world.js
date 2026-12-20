import * as T from './vendor/three.module.min.js';
import { ARCHIPELAGO_ISLANDS, clamp, fbm2D, ridgedNoise2D, smoothstep } from './config.js';

export function buildVolcanicArchipelago(tex) {
  const g = G(), cr = tex?.cliffRock || null, u = { ...atmoU(), uTime: ST, uHasMap: U(cr ? 1 : 0), uCliffMap: U(cr) }, mat = mkR(u, TERRAIN_VS, TERRAIN_FS);
  for (const isl of ARCHIPELAGO_ISLANDS) g.add(M(buildIslGeo(isl), mat));
  g.userData = { uniforms: u, beacons: addBeacons(g, tex), updateAtmosphere: (...a) => syncAtmo(u, ...a) }; return g;
}

export function sampleArchipelagoHeight(x, z) {
  let m = 0; for (const isl of ARCHIPELAGO_ISLANDS) m = max(m, sampleIsl(isl, x, z).h); return m;
}

export function buildOceanMesh() {
  const { islands, islRot } = buildIslU(), u = { ...atmoU(), uTime: ST, uGW: U(GW), uOct: U(OCT), uIslands: U(islands), uIslRot: U(islRot) };
  return MF(Pl(36e3, 36e3, 160, 160).rotateX(-HPI), mkR(u, OCEAN_VS, OCEAN_FS));
}

export function updateOceanMesh(o, c, t, p) {
  const u = o?.material?.uniforms; if (!u) return;
  const sn = (v) => round((v ?? 0) / 225) * 225;
  o.position.set(sn(c?.x ?? c?.[0]), 0, sn(c?.z ?? c?.[2])); ST.value = u.uTime.value = t; syncAtmo(u, p);
}

export function buildSkyDome() {
  return MF(new T.SphereGeometry(16500, 40, 24), mkS({ ...atmoU(), uCloudTop: C3(1, .84, .66), uCloudBottom: C3(.28, .24, .33), uTime: 0 }, SKY_VS, SKY_FS, { transparent: false, side: T.BackSide }));
}

export function buildShipWakeMesh(l, w, isC = true) {
  const bX = l * .54, tl = isC ? 580 : 290, sX = -l * .5 - tl, tw = w * (isC ? 2.5 : 3.2), u = { ...atmoU(), uTime: U(0), uDim: U(V4(l, w, tl, tw * .5)) };
  const m = M(Pl(bX - sX, tw, 32, 16).rotateX(-HPI).translate((bX + sX) * .5, 0, 0), mkR(u, WAKE_VS, WAKE_FS, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = .28; m.renderOrder = 2; m.userData.uniforms = u; return m;
}

export function updateShipWake(w, t, sd, sc, fc, fd) {
  const u = w?.userData?.uniforms ?? w?.material?.uniforms; if (!u) return;
  u.uTime.value = t; syncAtmo(u, sd, sc, fc, fd);
}

export function buildRadarGarrisonMesh(tex) {
  const g = G(), dish = G(), sam = G(), cc = sm(0x5c605c, .88), st = sm(0x2a3036, .48, .62), ol = sm(0x454e3c, .72, .22), dm = sm(0xdce2e6, .45);
  const bc = M(new T.SphereGeometry(.65, 8, 8), bm(0xff2818), -5.6, 17.2, 4.8);
  dish.position.set(4.5, 10.6, 1.8); dish.add(cyl(1.1, 1.6, 3.6, 8, st, 0, -1.8), box(7.2, 2.8, .55, dm, 0, 0, 0, -.18), cyl(.16, .16, 2.8, 6, st, 0, .2, 1.5, 1.57));
  sam.position.set(1.2, 8.2, -5.6); sam.add(cyl(2, 2.4, 1.8, 8, ol), box(1.3, 1.3, 6.8, ol, -1.05, 2.2, .4, -.64), box(1.3, 1.3, 6.8, ol, 1.05, 2.2, .4, -.64));
  if (tex?.flareSprite) bc.add(spr(tex.flareSprite, 0xff3020, 14, 0, .9));
  g.add(cyl(11, 13.5, 12.5, 8, cc, 0, .25), cyl(11.4, 11.4, 1.4, 8, st, 0, 6.9), M(new T.IcosahedronGeometry(4.6, 1), dm, -4.2, 9.8, -2.4), cyl(.18, .26, 9.5, 6, st, -5.6, 12.2, 4.8), dish, sam, bc);
  g.userData = { dish, beacon: bc }; return g;
}

export function buildTacticalTargetRing() {
  const g = G(), em = bm(0x3cff9e, { transparent: true, opacity: .88 }), gd = bm(0xffbe44), tr = (r, t, s) => M(new T.TorusGeometry(r, t, 8, s), em);
  g.add(tr(1, .044, 32), tr(1.06, .016, 8), M(new T.RingGeometry(.84, 1.15, 32), bm(0x3cff9e, { transparent: true, opacity: .26, blending: BL, side: 2, depthWrite: false })));
  for (let k = 0; k < 4; k++) { const a = k * HPI, tk = box(.08, .22, .14, gd, cos(a) * .92, sin(a) * .92); tk.rotation.z = a + HPI; g.add(tk); }
  return g;
}

export function createAfterburnerPlumeGroup(nozzles, a2 = 4.2, a3 = .31) {
  const len = max(a2, a3), r = min(a2, a3), g = G(), ls = nozzles?.length ? nozzles : [[0, 0, 0]], mat = mkS({ uP: V3() }, PLUME_VS, PLUME_FS, { blending: BL });
  const geo = Cy(r * .2, r * .98, len, 14, 6, true).rotateX(HPI).translate(0, 0, len * .5);
  const nozzleGroups = ls.map(([x, y, z]) => { const s = G(), i = M(geo, mat); i.scale.set(.62, .62, .92); s.position.set(x, y, z); s.add(M(geo, mat), i); return s; });
  const tl = new T.PointLight(0xff8a32, 0, 20, 1.5); tl.position.set(ls.length > 1 ? 0 : ls[0][0], ls[0][1] + .45, ls[0][2] + 1.35);
  g.add(...nozzleGroups, tl); g.visible = false; g.userData = { tl, u: mat.uniforms, nozzleGroups }; return g;
}

export function updateAfterburnerPlume(g, thr = 0, abA, t) {
  if (t == null) { t = abA ?? 0; abA = thr > .85; }
  const d = g?.userData, p = d?.u?.uP?.value; if (!p) return;
  const ab = +!!abA, dr = cl((thr - .16) / .84), it = ab ? .96 + .24 * dr : dr * .48;
  if (!(g.visible = it > .02)) return void (d.tl.intensity = 0);
  p.set(t, it, ab);
  const sZ = ab ? (1.35 + .32 * dr) * (1 + .065 * sin(t * 46)) : .32 + .42 * dr, sX = ab ? 1.08 + .1 * dr : .78 + .16 * dr;
  for (const ng of d.nozzleGroups) ng.scale.set(sX, sX, sZ);
  d.tl.intensity = (ab ? 5.2 + 1.8 * dr : .95 * dr) * (.9 + .14 * sin(t * 58));
}

export function createVolumetricPuffMesh(seed = 0) {
  return MF(puffGeo ||= Pl(1, 1), mkS({ uP: V4(0, seed, 0, .85), uT: V2(seed * 2.4, 12), uSd: V3(.84, .19, -.51).normalize(), uSc: SUN(), uSm: C3(.13, .14, .17) }, PUFF_VS, PUFF_FS));
}

export function updateVolumetricPuff(m, o) {
  const u = m?.userData?.uniforms; if (!u || !o) return;
  const p = u.uP.value, t = u.uT.value;
  if (o.position) setVec3(m.position, o.position);
  p.set(o.time ?? p.x, o.seed ?? p.y, o.heat ?? p.z, o.opacity ?? p.w); t.set(o.rotation ?? t.x, o.scale ?? t.y);
  if (o.sunDir) setVec3(u.uSd.value, o.sunDir).normalize();
  setColor(u.uSc.value, o.sunColor); setColor(u.uSm.value, o.smokeColor);
  if (o.visible != null) m.visible = !!o.visible;
}

export function createTransonicVaporGroup(o = {}) {
  const n = typeof o === 'number', wS = n ? o / 13 : o.wingScale ?? (o.wingSpan || 13) / 13, fS = n ? 1 : o.fuselageScale ?? 1;
  const g = G(), wg = G(), mk = (m) => mkS({ uP: V3(0, 0, m), uSunColor: SUN() }, VAPOR_VS, VAPOR_FS), wM = mk(0), sM = mk(1);
  wg.scale.setScalar(wS); for (const s of [-1, 1]) wg.add(M(Pl(3.5, 4.4).rotateX(-HPI).translate(s * 2.6, .34, .3), wM));
  const sk = M(Cy(1.1, 4.4, 2.8, 22, 1, true).rotateX(-HPI), sM, 0, .08, 1.15); sk.scale.setScalar(fS);
  g.add(wg, sk); g.visible = false; g.userData = { wg, sk, wingUniforms: wM.uniforms, skirtUniforms: sM.uniforms, fS }; return g;
}

export function updateTransonicVapor(g, a = 0, m = .85, gl = 1, t) {
  if (t == null) { t = gl; gl = m; m = .85; }
  const d = g?.userData; if (!d?.wingUniforms) return;
  const v = cl(a), Mv = max(0, m), wA = max(v * .92, cl((abs(gl) - 2.1) / 4) * cl((Mv - .26) / .44) * .88), sA = max(v * .72, exp(-((Mv - .98) ** 2) * 58) * .85);
  if (!(g.visible = wA > .015 || sA > .015)) return;
  d.wingUniforms.uP.value.set(t, wA, 0); d.skirtUniforms.uP.value.set(t, sA, 1);
  d.wg.visible = wA > .015; d.sk.visible = sA > .015;
  const b = d.fS, p = 1 + .04 * sin(t * 24); d.sk.scale.set(b * p, b * p, b * (.92 + .16 * sA));
}

export function createSmokeRibbonMaterial(o = {}) {
  const c = +!!o.isContrail, col = (v, r, g, b) => { const x = C3(r, g, b); setColor(x, v); return x; };
  return mkS({ uTime: 0, uCfg: V4(o.opacity ?? (c ? .46 : .78), o.seed ?? 0, o.noiseFreq ?? (c ? 9.5 : 15), c), uB: col(o.color, 1, .99, .98), uS: col(o.shadowColor, .38, .42, .5), uSunColor: col(o.sunColor, 1, .78, .52), uTint: col(o.tint, .95, .93, .9) }, RIBBON_VS, RIBBON_FS);
}

const { sin, cos, exp, hypot, atan2, max, min, abs, pow, round, PI } = Math, HPI = PI * .5, ST = { value: 0 }, BL = T.AdditiveBlending;
const cl = (v, a = 0, b = 1) => clamp(v, a, b), ss = smoothstep, ba = (a, k) => new T.BufferAttribute(a, k);
let puffGeo = null;
const ATMO = [['sunColor',1,.72,.4],['skyZenith',.032,.078,.195],['skyMid',.1,.21,.39],['skyHorizon',.95,.52,.22],['waterDeep',.008,.036,.082],['waterShallow',.024,.115,.175],['fogColor',.56,.38,.3]];
const U = (v) => ({ value: v }), C3 = (r, g, b) => new T.Color(r, g, b), SUN = () => C3(1, .78, .52), V2 = (...a) => new T.Vector2(...a), V3 = (...a) => new T.Vector3(...a), V4 = (...a) => new T.Vector4(...a), G = () => new T.Group();
const Pl = (w, h, sw, sh) => new T.PlaneGeometry(w, h, sw, sh), Cy = (a, b, h, s, r, o) => new T.CylinderGeometry(a, b, h, s, r, o);
const sm = (c, r, m = .1) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), bm = (c, o) => new T.MeshBasicMaterial({ color: c, ...o });
const uK = (k) => 'u' + k[0].toUpperCase() + k.slice(1), setVec3 = (t, v) => v && (v.x != null ? t.set(v.x, v.y, v.z) : t.set(v[0] || 0, v[1] || 0, v[2] || 0));
const setColor = (t, v) => v != null && (Array.isArray(v) ? t.setRGB(v[0] || 0, v[1] || 0, v[2] || 0) : v.isColor ? t.copy(v) : t.set(v));
const M = (g, m, x = 0, y = 0, z = 0, rx = 0) => { const o = new T.Mesh(g, m); if (x || y || z) o.position.set(x, y, z); if (rx) o.rotation.x = rx; return o; };
const MF = (g, m) => { const o = M(g, m); o.frustumCulled = false; o.userData.uniforms = m.uniforms; return o; };
const cyl = (a, b, h, s, m, ...p) => M(Cy(a, b, h, s), m, ...p), box = (w, h, d, m, ...p) => M(new T.BoxGeometry(w, h, d), m, ...p);
const spr = (map, color, sz, y = 0, op = .9) => { const s = new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, opacity: op, blending: BL, depthWrite: false })); s.scale.set(sz, sz, 1); s.position.y = y; return s; };
const atmoU = () => { const u = { uSunDir: U(V3(.92, .15, -.36).normalize()), uFogDensity: U(1.05e-4), uSunGlow: U(.92) }; for (const [k, r, g, b] of ATMO) u[uK(k)] = U(C3(r, g, b)); return u; };
const syncAtmo = (u, p, sc, fc, fd, ex) => {
  if (!u || p == null) return;
  if (p.isVector3 || Array.isArray(p) || p.x != null) p = { sunDir: p, sunColor: sc, fogColor: fc, fogDensity: fd, ...ex };
  if (p.sunDir && u.uSunDir) setVec3(u.uSunDir.value, p.sunDir).normalize();
  for (const [k] of ATMO) if (u[uK(k)]) setColor(u[uK(k)].value, p[k]);
  if (p.fogDensity != null && u.uFogDensity) u.uFogDensity.value = p.fogDensity;
  if (p.sunGlow != null && u.uSunGlow) u.uSunGlow.value = p.sunGlow;
};
const mkR = (u, vs, fs, o) => new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, ...o });
const mkS = (u, vs, fs, o) => { for (const k in u) if (!('value' in Object(u[k]))) u[k] = U(u[k]); return mkR(u, vs, GLSL_HASH + fs + GLSL_TONE, { transparent: true, depthWrite: false, side: 2, ...o }); };
const GW = [[.956,.292,190,.21],[.731,.682,128,.14],[.883,-.47,84,.1],[.326,.946,56,.068],[.485,-.875,38,.044],[-.242,.97,26,.028]].map((v) => V4(...v));
const OCT = [[95,.048,.075,-.042],[34,.072,-.115,.084],[13.5,.115,.165,.125],[5.4,.135,-.24,-.17],[2.2,.125,.34,-.26],[.92,.105,-.46,.33]].map((v) => V4(...v));
const buildIslU = () => ({ islands: ARCHIPELAGO_ISLANDS.slice(0, 5).map((i) => V4(i.x, i.z, i.rx, i.rz)), islRot: ARCHIPELAGO_ISLANDS.slice(0, 5).map((i) => V2(cos(i.rot), sin(i.rot))) });

const g2 = (a, b, sx, sy) => exp(-(a * a * sx + b * b * sy)), f32 = (n) => new Float32Array(n);
function sampleIsl(isl, x, z) {
  const dx = x - isl.x, dz = z - isl.z, mR = max(isl.rx, isl.rz) * 1.05;
  if (dx * dx + dz * dz > mR * mR) return { h: 0, qW: 1.2, crater: 0 };
  const c = cos(isl.rot), s = sin(isl.rot), nx = (dx * c - dz * s) / isl.rx, nz = (dx * s + dz * c) / isl.rz, q = hypot(nx, nz), ang = atan2(nz, nx), sd = isl.seed;
  const qW = q + fbm2D(nx * 1.65 + sd, nz * 1.65 - sd * .68, 2) * .125 + (.5 + .5 * sin(ang * 3 + sd * 2.1)) * .032;
  if (qW >= 1) return { h: 0, qW, crater: 0 };
  const bench = 14 + 9 * fbm2D(nx * 2.1 + sd * 1.3, nz * 2.1 - sd, 2), mRdg = .48 + .74 * ridgedNoise2D(nx * 2.45 + sd * 1.9, nz * 2.45 - sd * .7, 3);
  const vCut = 1 - .28 * ss(.12, .52, q) * (.5 - .5 * sin(ang * 7 + fbm2D(nx * 1.8 + sd, nz * 1.8 + sd * .8, 2) * 4.2));
  let sh, crater = 0;
  if (isl.peakY > 450) {
    const cr = hypot(nx * 1.08 - .02, nz * 1.08 + .01);
    sh = max(exp(-(cr * cr * 2.65)) + exp(-(((cr - .25) / .105) ** 2)) * (.28 + .08 * sin(ang * 3 + .7)) - exp(-((cr / .175) ** 2)) * .19, g2(nx + .34, nz - .18, 5.2, 5.8) * .54) * mRdg * vCut;
    crater = ss(.24, .11, cr);
  } else {
    sh = max(g2(nx + .23, nz + .06, 3.6, 5), g2(nx - .29, nz - .12, 4.6, 5.6) * .84, g2(nx, nz, 1.69, 9) * .45) * mRdg * vCut;
    if (isl.peakY > 370) { const cr = hypot(nx + .23, nz + .06); sh += exp(-(((cr - .14) / .065) ** 2)) * .12 - exp(-((cr / .105) ** 2)) * .22; crater = ss(.14, .06, cr) * .45; }
  }
  return { h: min(max(0, ss(1, .875, qW) * bench + ss(.86, .64, qW) * max(0, sh) * isl.peakY * 1.04), isl.peakY * 1.04), qW, crater };
}

function buildIslGeo(isl) {
  const A = 160, R = 112, vN = 1 + R * A, c = cos(isl.rot), s = sin(isl.rot), e = 6, S = (a, b) => sampleIsl(isl, a, b).h;
  const pos = f32(vN * 3), nrm = f32(vN * 3), bio = f32(vN * 3);
  const put = (i, wx, wz) => {
    const cur = sampleIsl(isl, wx, wz), x0 = S(wx - e, wz), x1 = S(wx + e, wz), z0 = S(wx, wz - e), z1 = S(wx, wz + e), nx = x0 - x1, nz = z0 - z1, ny = 12, iv = 1 / hypot(nx, ny, nz), k = i * 3;
    pos.set([wx, cur.h > .02 ? cur.h : -.7 - 7 * ss(.98, 1.08, cur.qW), wz], k); nrm.set([nx * iv, ny * iv, nz * iv], k);
    bio.set([cur.crater, cl(.84 - ((x0 + x1 + z0 + z1) * .25 - cur.h) * .045, .36, 1), cl(1 - cur.qW)], k);
  };
  put(0, isl.x, isl.z);
  for (let j = 1; j <= R; j++) {
    const r = 1.06 * pow(j / R, .78), b = 1 + (j - 1) * A;
    for (let k = 0; k < A; k++) { const th = (k / A) * PI * 2, lx = cos(th) * r * isl.rx, lz = sin(th) * r * isl.rz; put(b + k, isl.x + lx * c + lz * s, isl.z - lx * s + lz * c); }
  }
  const ix = new Uint32Array(A * 3 + (R - 1) * A * 6); let p = 0;
  for (let k = 0; k < A; k++) ix.set([0, 1 + (k + 1) % A, 1 + k], p), p += 3;
  for (let j = 1; j < R; j++) {
    const r0 = 1 + (j - 1) * A, r1 = 1 + j * A;
    for (let k = 0; k < A; k++) { const kn = (k + 1) % A, a0 = r0 + k, a1 = r0 + kn, b0 = r1 + k, b1 = r1 + kn; ix.set([a0, a1, b0, a1, b1, b0], p); p += 6; }
  }
  const g = new T.BufferGeometry().setIndex(ba(ix, 1));
  [['position', pos], ['normal', nrm], ['aBiome', bio]].forEach(([k, a]) => g.setAttribute(k, ba(a, 3)));
  return g;
}

function addBeacons(g, tex) {
  const map = tex?.flareSprite || tex?.softGlow, out = []; if (!map) return out;
  const add = (x, z, l, col, sz, op) => { const sp = spr(map, col, sz, max(5.5, sampleArchipelagoHeight(x, z)) + l, op); sp.position.x = x; sp.position.z = z; g.add(sp); out.push(sp); };
  add(1360, -790, 12, 0xffe296, 36, .94); add(1360, -790, 12, 0xffaa38, 62, .38);
  for (const [x, z] of [[1285,-638],[1355,-622],[1425,-625],[1495,-645],[1810,-895],[1885,-900],[1955,-915],[2025,-940]]) add(x, z, 6.5, 0xffb852, 16, .78);
  for (const [x, z] of [[1675,-1355],[2065,1130],[4530,-340],[-1590,-1195]]) add(x, z, 9.5, 0xff3424, 22, .88);
  return out;
}

const GLSL_TONE = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`;
const MV = `gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, VW = `gl_Position=projectionMatrix*viewMatrix*w;}`;
const GLSL_HASH = `
#define SS smoothstep
#define CL clamp
#define MX mix
#define NM normalize
#define V2 vec2
#define V3 vec3
float h21(V2 p){p=fract(p*V2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
V3 vng(V2 p){V2 i=floor(p),f=fract(p),e=V2(1.,0.),u=f*f*f*(f*(f*6.-15.)+10.);float a=h21(i),b=h21(i+e)-a,c=h21(i+e.yx)-a,d=h21(i+1.)-a-b-c;return V3(a+b*u.x+c*u.y+d*u.x*u.y,30.*f*f*(f*(f-2.)+1.)*V2(b+d*u.y,c+d*u.x));}
float n2(V2 p){return vng(p).x;}
float fbm4(V2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(.8,-.6,.6,.8)*p*2.04+V2(2.3,5.7);a*=.5;}return s;}`;
const GLSL_ATMO = `
uniform V3 uSunDir,uSunColor,uSkyZenith,uSkyMid,uSkyHorizon;uniform float uSunGlow,uTime;
#define HZ(d) hzScat(d,L,sc,uSkyHorizon,uSkyMid,uSkyZenith,uSunGlow)
V3 hzScat(V3 v,V3 sd,V3 sc,V3 sh,V3 sm,V3 sz,float sg){V3 s=NM(sd);V2 h=NM(v.xz+1e-5);float f=dot(h,NM(s.xz+1e-5))*.5+.5,c=max(dot(V3(h.x,0.,h.y),s),0.);return MX(MX(sm*.72,sh*.36+sz*.64,.54),sh*.88,pow(max(f,1e-4),1.45))+sh*(.06+.09*f*f)+sc*CL(.01/pow(max(1.61-1.56*c,.06),1.5),0.,.46)*sg;}
float aFog(float d,float n){return CL(1.-exp(-pow(max(d*n,1e-4),1.35)),0.,1.);}`;

const TERRAIN_VS = `attribute vec3 aBiome;varying vec3 vP,vN,vBio;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vBio=aBiome;${VW}`;
const TERRAIN_FS = `uniform float uFogDensity,uHasMap;uniform sampler2D uCliffMap;varying vec3 vP,vN,vBio;
${GLSL_HASH}${GLSL_ATMO}
float fbm5BL(V2 p,float px){float s=0.,a=.5,wl=42.;mat2 R=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){s+=a*(n2(p)-.5)*SS(wl*.72,wl*.2,px);p=R*p*2.07+V2(3.7,7.1);wl*=.483;a*=.52;}return s;}
V3 triRock(V3 p,V3 n){V3 w=pow(abs(n),V3(4.));w/=dot(w,V3(1.))+1e-4;return texture2D(uCliffMap,p.zy*.0085).rgb*w.x+texture2D(uCliffMap,p.xz*.0072).rgb*w.y+texture2D(uCliffMap,p.xy*.0085).rgb*w.z;}
void main(){
V3 toC=cameraPosition-vP,L=NM(uSunDir),sc=uSunColor,N0=NM(vN);V2 xz=vP.xz;float d=length(toC),y=vP.y,crM=vBio.x,vAO=vBio.y;V3 V=toC/max(d,1e-4);
V3 dx=dFdx(vP),dy=dFdy(vP);float px=CL(max(length(dx),length(dy)),.05,220.);
float mac=fbm4(xz*.0085+V2(1.7,-2.9)),m0=mac-.5,med=fbm4(xz*.036+V2(-4.1,2.3)),rk=fbm5BL(xz*.024+V2(4.2,-1.9),px);
float st=sin(y*.16+mac*26.+med*11.)*.35+rk*1.4,gl=n2(V2(xz.x*.085+xz.y*.055,y*.009)+mac*3.1)-.5;
V3 tS=uHasMap>.5?triRock(vP,N0):V3(.46,.45,.43);float tL=dot(tS,V3(.3,.59,.11))-.45;
float wM=1.-SS(2.5,14.5,y+m0*3.8),fM=SS(11.,22.,y+m0*6.)*(1.-SS(165.,228.,y+m0*28.))*SS(.57,.71,N0.y+m0*.08)*(1.-crM)*(1.-wM);
float aM=SS(218.,278.,y+m0*30.),cM=CL(1.-fM*.9-wM*.7,0.,1.),cn=(n2(xz*.24+V2(mac*2.1,-med*1.8))-.5)*SS(5.5,1.,px);
float hD=rk*3.5+st*SS(14.,2.8,px)*(.85*cM+.15)+gl*SS(12.,2.4,px)*1.9*cM+tL*SS(11.,2.,px)*1.45*cM+cn*1.55*fM;
V3 R1=cross(dy,N0),R2=cross(N0,dx);float det=dot(dx,R1);
V3 N=NM(N0-CL(sign(det)*(dFdx(hD)*R1+dFdy(hD)*R2)/max(abs(det),1e-5),V3(-1.85),V3(1.85))*MX(.56,.44,fM)*MX(1.,.65,wM));
float bT=CL(.5+rk*1.6+(med-.5)*.55+st*.22,0.,1.),caN=CL(med*.68+n2(xz*.15)*.38,0.,1.);
V3 cC=MX(V3(.11,.115,.13),V3(.24,.185,.145),bT*.68)*(.84+.32*med)*MX(V3(1.),tS*1.65,uHasMap*.52)*(1.-SS(.06,.38,-gl)*.32);
V3 fC=MX(V3(.045,.145,.075),V3(.135,.255,.105),caN)*MX(.78,1.12,vAO);
V3 aC=MX(MX(V3(.085,.084,.092),V3(.21,.19,.175),CL(med*.8+st*.25,0.,1.)),V3(.29,.25,.2),SS(.62,.88,mac)*SS(310.,440.,y)*.45);
V3 alb=MX(MX(MX(cC,fC,fM),aC,aM*(1.-fM*.5)),MX(V3(.06,.07,.082),V3(.115,.12,.128),bT*.6),wM)*MX(.66,1.08,vAO);
float sp=.5+.5*sin(xz.x*.075+xz.y*.085-uTime*2.3+mac*6.);
alb=MX(alb,sc*.34+V3(.68,.73,.76),SS(3.6,.1,y+(sp-.5)*1.35)*SS(.25,.7,med)*(.52+.48*sp)*.86);
float nl=max(dot(N,L),0.),wS=CL((dot(N,L)+.28)/1.28,0.,1.),nh=max(dot(N,NM(L+V)),0.),fr=pow(1.-max(dot(N,V),0.),3.);
V3 col=alb*(MX(uSkyZenith*.52+V3(.04,.05,.07),uSkyMid*.58+uSkyHorizon*.24,N.y*.5+.5)*MX(.75,1.05,vAO)+sc*(nl*1.48+wS*.18))
+sc*pow(nh,MX(20.,68.,wM))*MX(.055,.44,wM)*(1.-fM*.65)*(.35+.65*nl)+sc*fr*(.28+.72*wS)*fM*(.22+.26*caN)*uSunGlow;
float fZ=SS(.46,.74,crM)*SS(382.,404.,y);
if(fZ>.004){float crk=CL(1.-abs(fbm4(xz*.045+V2(0.,uTime*.012))*2.-1.),0.,1.);
col+=(V3(1.85,.34,.04)*pow(crk,3.2)*.26+V3(3.4,1.28,.2)*pow(crk,10.)*(.78+.22*sin(uTime*1.85+xz.x*.06-xz.y*.05)))*fZ;}
gl_FragColor=vec4(MX(col,HZ(-V),aFog(d*1.06*MX(1.,.72,min(max(y,0.)/520.,1.)),uFogDensity)),1.);${GLSL_TONE}`;

const OCEAN_VS = `uniform float uTime;uniform vec4 uGW[6];varying vec3 vWP;varying vec2 vSl;varying float vH;
void main(){vec4 w=modelMatrix*vec4(position,1.);float at=1.-smoothstep(450.,2200.,length(w.xz-cameraPosition.xz)),wy=0.;vec2 sl=vec2(0.);
if(at>.001)for(int i=0;i<6;i++){vec4 g=uGW[i];float k=6.283185/g.z,ph=k*dot(g.xy,w.xz)-sqrt(9.81*k)*uTime,c=cos(ph),a=g.w*at;
w.xz+=g.xy*((.17+g.w*.85)*a*c);wy+=a*sin(ph);sl+=g.xy*(k*a*c);}w.y+=wy;vWP=w.xyz;vSl=sl;vH=wy;${VW}`;

const OCEAN_FS = `uniform float uFogDensity;uniform vec4 uOct[6],uIslands[5];uniform vec2 uIslRot[5];uniform vec3 uWaterDeep,uWaterShallow;varying vec3 vWP;varying vec2 vSl;varying float vH;
${GLSL_HASH}${GLSL_ATMO}
float DG(float nh,float a){float k=a*a,d=nh*nh*(k-1.)+1.;return k/(3.14159*d*d+1e-6);}
float DA(V3 N,V3 H,V3 T,V3 B,float ax,float ay){float nh=max(dot(N,H),0.),tx=dot(H,T)/ax,by=dot(H,B)/ay,d=tx*tx+by*by+nh*nh;return 1./(3.14159*ax*ay*d*d+1e-6);}
float FS(float c){return .02+.98*pow(1.-c,5.);}
void main(){
V3 toC=cameraPosition-vWP,sc=uSunColor,ws=uWaterShallow,L=NM(uSunDir);V2 xz=vWP.xz;float d=length(toC);V3 V=toC/max(d,1e-4);
float px=CL(max(length(dFdx(xz)),length(dFdy(xz))),.01,5e3),cH=0.,tE=0.,fE=0.;mat2 R=mat2(.92,-.39,.39,.92);V2 sl=vSl*SS(95.,28.,px)*.48,wp=V2(0.);
for(int i=0;i<6;i++){vec4 o=uOct[i];float w=SS(.5*o.x,.22*o.x,px),e=o.y*o.y;tE+=e;fE+=(1.-w)*e;
if(w>.0005){V3 ng=vng((R*xz)/o.x+o.zw*uTime+wp);V2 cg=ng.yz*(.75+.55*ng.x);sl+=V2(dot(R[0],cg),dot(R[1],cg))*o.y*w;cH+=(ng.x-.5)*o.y*w;wp=ng.yz*.16;}else wp*=.5;
R=mat2(.8,-.6,.6,.8)*R;}
V3 N=NM(V3(-sl.x,1.,-sl.y)),rD=NM(reflect(-V,N)+V3(0.,.002,0.)),H=NM(L+V);
float nv=max(dot(N,V),.025),nl=max(dot(N,L),0.),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),dl=max(dot(rD,L),0.),rgh=MX(.052,.34,CL(fE/max(tE,1e-4)*.75+d/1e4,0.,1.));
V3 hz=HZ(-V),sR=MX(HZ(rD),uSkyZenith,SS(.04,.68,max(rD.y,0.)))+sc*pow(dl,12.)*.22*uSunGlow;
if(rD.y>.01){V2 ru=rD.xz/(rD.y+.16)*.78+V2(3e-3,-1.4e-3)*uTime;
sR=MX(sR,MX(uSkyMid*.44+uSkyZenith*.46,sc*.74+uSkyHorizon*.42,pow(dl,3.)*.72+.24),SS(.4,.76,fbm4(ru*1.38))*SS(.01,.16,rD.y)*SS(.86,.28,rD.y)*.54);}
float mQ=9.;for(int k=0;k<5;k++){V2 o=xz-uIslands[k].xy,cs=uIslRot[k];mQ=min(mQ,length(V2(o.x*cs.x-o.y*cs.y,o.x*cs.y+o.y*cs.x)/uIslands[k].zw));}
float cr=CL(vH*1.55+cH*2.9,0.,1.),bL=pow(CL(dot(V,-L)*.7+.35,0.,1.),2.6);
V3 sss=V3(.02,.22,.21)*cr*(.45+1.55*bL)*(.55+.45*nl)*max(1.-d/2800.,0.)*(.8+.5*uSunGlow);
V3 bd=MX(MX(uWaterDeep,ws,CL(.25+cH*2.,0.,1.)*.62),ws*V3(1.05,1.85,1.65),SS(1.22,.88,mQ)*.68)+sss+ws*V3(.65,1.35,1.22)*CL(cH*3.4,0.,1.)*max(1.-d/2200.,0.)*.28;
V3 sRgt=NM(V3(-L.z,0.,L.x)+V3(1e-5,0.,0.)),Ta=NM(sRgt-N*dot(sRgt,N)),Ba=NM(cross(N,Ta));
V3 gl=(sc*DG(nh,max(rgh*rgh*2.2,.0045))*.0098/max(4.*nv,.1)+MX(sc,uSkyHorizon*1.12,.32)*DA(N,H,Ta,Ba,rgh*.68+.048,rgh*1.9+.16)*(.14+.24*nl))*FS(vh)*(.85+.5*uSunGlow);
V3 col=MX(bd,sR*.82,CL(FS(nv)*.9,0.,.92))+gl;float fG=SS(1.2,.25,px);
if(fG>.005)col=MX(col,sc*.38+V3(.62,.68,.72),SS(.38,.84,cr+length(sl)*.55)*SS(.5,.76,fbm4(xz*.22+V2(uTime*.18,-uTime*.12))*.65+n2(xz*.64-V2(uTime*.24,uTime*.15))*.45)*fG*.42);
if(mQ<1.18){float sN=fbm4(xz*.026+V2(.16,-.12)*uTime);
col=MX(col,sc*.4+.56,CL(SS(1.18,.95,mQ)*SS(.8,.92,mQ)*(.5+.5*sin((mQ-sN*.08)*48.+uTime*2.2))*SS(.24,.7,sN)*1.4,0.,1.)*max(1.-d/9e3,0.)*.85);}
gl_FragColor=vec4(MX(col,hz,max(aFog(d*1.06,uFogDensity),SS(7600.,15800.,d))),1.);${GLSL_TONE}`;

const WAKE_VS = `varying vec2 vXZ;varying vec3 vWP;void main(){vXZ=position.xz;vec4 w=modelMatrix*vec4(position,1.);vWP=w.xyz;${VW}`;
const WAKE_FS = `uniform float uTime;uniform vec4 uDim;uniform vec3 uSunColor,uWaterShallow;varying vec2 vXZ;varying vec3 vWP;${GLSL_HASH}
void main(){float x=vXZ.x,az=abs(vXZ.y),hL=uDim.x*.5,hW=uDim.y*.5,tl=uDim.z,hB=uDim.w,fB=hL-x,aT=CL((-hL-x)/tl,0.,1.),n=fbm4(V2(fB*.09-uTime*1.6,vXZ.y*.14));
float aZ=hW*SS(0.,uDim.x*.35,fB)+max(fB-hL,0.)*(hB*.74-hW)/tl,bF=exp(-pow((az-aZ)/max(hW*(.28+.3*aT),1.),2.))*(.65+.35*sin(fB*.24-az*.42-uTime*3.2))*SS(-4.,14.,fB)*exp(-max(fB,0.)/(tl*.75));
float sR=exp(-pow(az/max(hW*(.55+.85*aT),1.),2.))*SS(-hL+8.,-hL-6.,x)*exp(-aT*2.4)*(1.-aT),fm=CL((bF+sR*1.4*SS(.2+.3*aT,.6+.3*aT,n+sR*.35))*(1.-SS(-hL*.9,-hL*.7,x)*SS(hL*.9,hL*.7,x)*SS(hW*.9,hW*.6,az)*.9),0.,1.)*SS(hB,hB*.68,az);
float a=CL(max(fm*.86,(sR*.8+bF*.45)*.32),0.,.88)*(1.-SS(2600.,7200.,length(cameraPosition-vWP)));if(a<.004)discard;
gl_FragColor=vec4(MX(uWaterShallow*1.4+.12,uSunColor*.45+.58,SS(.12,.72,fm*(.75+.4*n))),a);${GLSL_TONE}`;

const SKY_VS = `varying vec3 vD;void main(){vD=normalize(position);${MV}`;
const SKY_FS = `${GLSL_ATMO}uniform V3 uCloudTop,uCloudBottom;varying V3 vD;float cm(V2 p){return SS(.42,.74,fbm4(p*1.45));}
void main(){V3 d=NM(vD),L=NM(uSunDir),sc=uSunColor,ct=uCloudTop,sz=uSkyZenith;float el=max(d.y,0.),sd=max(dot(d,L),0.),eg=SS(0.,.055,el),sg=uSunGlow;
V3 hz=HZ(d),k=MX(MX(hz,uSkyMid,SS(0.,.23,el)),sz,SS(.18,.78,el))+sc*(pow(sd,10.)*.35+pow(sd,96.)*.9)*eg*sg+(sc+V3(1.,.95,.84))*SS(.99978,.99993,sd)*eg;
if(d.y>.014){V2 u=d.xz/(d.y+.14)*.8+V2(3e-3,-1.4e-3)*uTime;float fy=SS(.012,.14,d.y),dn=cm(u);k=MX(k,ct*.54+sc*.4,SS(.56,.84,fbm4(u*V2(4.2,1.1)))*fy*.32);
if(dn>.004){float tr=exp(-cm(u+L.xz*.14)*1.9);k=MX(k,MX(hz,MX(uCloudBottom,ct,min(tr*1.3,1.))+sc*pow(sd,6.)*tr*sg*.55,fy),dn*fy*SS(.95,.45,d.y)*.95);}}
gl_FragColor=vec4(d.y<0.?MX(hz,sz*.24,SS(0.,-.26,d.y)):k,1.);`;

const PUFF_VS = `uniform vec2 uT;uniform vec3 uSd;varying vec2 vUv;varying vec3 vS;void main(){vUv=uv;float c=cos(uT.x),s=sin(uT.x);vS=normalize((viewMatrix*vec4(uSd,0.)).xyz);vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=mat2(c,s,-s,c)*position.xy*uT.y;gl_Position=projectionMatrix*m;}`;
const PUFF_FS = `uniform vec4 uP;uniform V3 uSc,uSm;varying V2 vUv;varying V3 vS;
void main(){V2 p=vUv*2.-1.;float r=length(p);if(r>1.)discard;float ht=uP.z,n=fbm4(p*2.4+V2(5.3,9.1)*uP.y+V2(.15,-.24)*uP.x),e=r+(1.-n)*.54,a=SS(.96,.34,e)*uP.w;if(a<.005)discard;
float nl=max(dot(NM(V3(p+(n-.5)*.5,sqrt(max(.06,1.-r*r)))),vS)*.58+.42,0.);V3 c=MX(uSm*.48,uSm*1.5+uSc*.28*nl,nl)+uSc*SS(.38,.84,e)*SS(.97,.84,e)*.45;
if(ht>.005){float rh=SS(.52,.04,r+(1.-n)*.28)*ht,tp=min(rh*(.6+.9*n)*1.45,1.2);c=MX(c+V3(1.1,.3,.05)*rh*.5,MX(V3(1.4,.2,.03),V3(4.2,3.1,1.7),SS(.35,1.05,tp)),SS(.1,.58,tp));a=min(max(a,rh*uP.w),1.);}
gl_FragColor=vec4(c,a);`;

const VF = `abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)))`;
const PLUME_VS = `uniform vec3 uP;varying vec2 vUv;varying float vF;void main(){vUv=uv;float x=uv.y;vec4 m=modelViewMatrix*vec4(position.xy*(1.+.05*sin(x*31.4-uP.x*14.)*(1.-x)*uP.y),position.z,1.);vF=mix(.4,1.,${VF});gl_Position=projectionMatrix*m;}`;
const PLUME_FS = `uniform V3 uP;varying V2 vUv;varying float vF;
void main(){float x=vUv.y,ab=uP.z,sk=SS(.02,.09,x)*pow(max(sin(x*31.4-uP.x*14.),0.),8.)*(1.-x*.8)*(.35+1.25*ab),th=exp(-x*11.),ax=1.-x;
V3 c=MX(V3(1.2,.36,.05),V3(.2,.52,1.4),ab*vF*.8)*(.45+.45*ab)*ax*(.85+.3*n2(V2(vUv.x*15.7,x*9.-uP.x*22.)))+V3(1.65,.58,.1)*th+MX(V3(1.75,.88,.23),V3(.78,1.07,2.18),ab)*sk;
float a=min((ax*.56+th*.82+sk*.95)*vF*uP.y,1.);if(a<.005)discard;gl_FragColor=vec4(c*vF*uP.y*.45,a);`;

const VAPOR_VS = `varying vec2 vUv;varying float vF;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vF=${VF};gl_Position=projectionMatrix*m;}`;
const VAPOR_FS = `uniform V3 uP,uSunColor;varying V2 vUv;varying float vF;
void main(){float m=uP.z,sy=sin(3.14159*vUv.y),ev=m>.5?sy*sy*vF*.68:sin(3.14159*vUv.x)*SS(0.,.16,vUv.y)*(1.-vUv.y)*MX(.58,1.,vF)*1.85;
float a=ev*SS(.18,.72,fbm4(m>.5?V2(cos(vUv.x*6.283)*2.2,vUv.y*3.4-uP.x*8.5):V2(vUv.x*3.6,vUv.y*1.9-uP.x*6.8)))*uP.y;if(a<.005)discard;gl_FragColor=vec4(uSunColor*.14+V3(.86,.88,.91),min(a,.85));`;

const RIBBON_VS = `varying vec2 vUv;void main(){vUv=uv;${MV}`;
const RIBBON_FS = `uniform float uTime;uniform vec4 uCfg;uniform V3 uB,uS,uSunColor,uTint;varying V2 vUv;
void main(){float g=vUv.x,l=abs(vUv.y-.5)*2.,c=uCfg.w,pf=fbm4(V2(g*uCfg.z-uTime*1.15+uCfg.y*7.3,vUv.y*2.4+uCfg.y*3.1));
float a=SS(1.04,.2,l+(1.-pf)*(.46+g*.2))*SS(0.,.025,g)*pow(max(1.-g,1e-4),MX(.42,1.45,c))*uCfg.x;if(a<.005)discard;
V3 lt=uB*MX(.89,.94,c)+uSunColor*MX(.16,.09,c);gl_FragColor=vec4(MX(uS,lt,SS(.16,.8,vUv.y*.75+pf*.4))*uTint+V3(2.2,1.25,.48)*(1.-c)*exp(-g*24.)*(1.-l*.65),min(a,.96));`;
