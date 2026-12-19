import * as T from '../vendor/three.module.min.js';
import { ATMOSPHERE_PRESETS, ENEMY_CARRIER, ENEMY_ESCORTS, FRIENDLY_CARRIER, FRIENDLY_ESCORTS } from './config.js';
import { buildOceanMesh, buildShipWakeMesh } from './oceanShader.js';
import { buildSkyDome } from './skyAndVfxShaders.js';
import { buildTacticalTargetRing, buildVolcanicArchipelago } from './terrainBuilder.js';

export { buildSkyDome, buildOceanMesh, buildShipWakeMesh };

const PI = Math.PI, B = T.BoxGeometry, C = T.CylinderGeometry, G = T.Group;
const met = (c, m = .48, r = .48, ex) => new T.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...ex });
const WF = met(0x2c343e, .6, .45, { wireframe: true }), HULL = [[-.96, -.34], [.58, -.36], [.98, 0], [.58, .36], [-.96, .34]];
const addM = (g, geo, mat, p, r) => { const m = new T.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); g.add(m); return m; };
const addB = (g, s, m, p, r) => addM(g, new B(...s), m, p, r);
const grp = (par, p, r) => { const g = new G(); if (p) g.position.set(...p); if (r) g.rotation.set(...r); if (par) par.add(g); return g; };
const boxes = (g, M, rows) => rows.forEach(([a, b, c, mi, x, y, z]) => addB(g, [a, b, c], M[mi], [x, y, z]));
const spr = (g, map, color, sz, p, op = .9) => {
  if (!map) return null;
  const s = new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, opacity: op, blending: 2, depthWrite: false }));
  return (s.scale.setScalar(sz), s.position.set(...p), g.add(s), s);
};
const plan = (pts, sx, sz, h, y0, bv = 0) => new T.ExtrudeGeometry(new T.Shape(pts.map(([x, z]) => new T.Vector2(x * sx, -z * sz))), { depth: h, bevelEnabled: !!bv, bevelSize: bv, bevelThickness: bv, bevelSegments: 1 }).rotateX(-PI * .5).translate(0, y0, 0);
const mast = (p, o, h, w0, w1, m, sp) => { const g = grp(p, o); addM(g, new C(w1, w0, h, 4, 4, true), WF, [0, h * .5, 0], [0, .785, 0]); addB(g, [.5, .45, sp], m, [0, h * .6, 0]); };
const shipRoot = (c) => grp(0, [c.x, 0, c.z], [0, (90 - (c.headingDeg ?? 90)) * .01745, 0]);
const navMats = (h) => [met(h ? 0x303540 : 0x566270), met(h ? 0x20242c : 0x333c46, .56, .5), met(0x6f221d, .22, .66), met(0xe6ecf0, .2, .38), met(h ? 0xd84624 : 0x2692a6, .9, .12, { emissive: h ? 0x52160a : 0x124452, emissiveIntensity: .85 }), met(h ? 0xc86428 : 0xeab622, .35, .42)];

export function buildCarrierGroup(cfg, tx, hostile = false) {
  const root = shipRoot(cfg), { length: L, width: W, elevation: H } = cfg, hx = L * .5, glow = tx?.softGlow || tx?.flareSprite, M = navMats(hostile), [hullM, dkM, bootM, radM] = M;
  const deckM = met(0xffffff, .16, .82, { map: hostile ? tx?.enemyDeck : tx?.friendlyDeck, normalMap: tx?.deckNormal, roughnessMap: tx?.deckRoughness });
  const dG = plan([[1, -.25], [1, .26], [.58, .47], [-1, .38], [-1, -.46], [-.2, -.6], [.18, -.59], [.42, -.35]], hx, W, 1.8, H - 1.8);
  const p = dG.getAttribute('position'), u = dG.getAttribute('uv');
  for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + hx) / L, 1 - (p.getZ(i) + W * .62) / (W * 1.16));
  u.needsUpdate = true; dG.computeVertexNormals(); addM(root, dG, [deckM, dkM]);
  addM(root, plan(HULL, hx, W, H - 4.5, 2.8, 1.4), hullM); addM(root, plan(HULL, hx, W * .82, 3.8, -.8), bootM);
  boxes(root, M, [[9, 3.2, W * .78, 1, -hx * .97, H - 3.2, -W * .05], [L * .42, 4.6, 8.5, 0, -hx * .08, H - 4.2, -W * .46], [L * .58, 4.4, 6.2, 0, hx * .02, H - 4, W * .4], [7, 2.2, 3.6, 5, -10, H + 1.2, W * .3]]);
  for (let i = 0; i < 4; i++) addB(root, [1.5, 12, 1.5], dkM, [-hx * .65 + i * L * .26, H - 5.5, -W * .44], [.55, 0, 0]);
  const arrestingWires = [], catapultSteam = [], papiSprites = [];
  for (let w = 0; w < 4; w++) { const cb = addM(root, new C(.14, .14, W * .56, 6), radM, [-hx + 38 + w * 14.5, H + .15, 2 - w * 2.2]); cb.rotation.order = 'YXZ'; cb.rotation.set(PI * .5, -.148, 0); arrestingWires.push(cb); }
  for (const [x, z] of [[27, 1.2], [hx * .16, -15.5]]) { addB(root, [5.6, .38, 10.2], dkM, [x, H + 1.55, z], [0, 0, -.63]); addB(root, [2.2, 1.4, 7.6], radM, [x - 1.4, H + .7, z]); }
  if (tx?.smokeSprite) for (let i = 0; i < 4; i++) {
    const z = i < 2 ? 1.2 : -15.5, bx = hx * (.28 + (i % 2) * .42), m = addM(root, new T.PlaneGeometry(24, 8), new T.MeshBasicMaterial({ map: tx.smokeSprite, transparent: true, opacity: .24, depthWrite: false, side: 2 }), [bx, H + .7, z], [-1.33, 0, 0]);
    catapultSteam.push({ mesh: m, baseX: bx, baseY: H + .7, baseZ: z, phase: i * 1.1, baseOpacity: .24 });
  }
  const isl = grp(root, [-12, H, W * .39]);
  boxes(isl, M, [[44, 13.5, 13.5, 0, 0, 6.75, 0], [32, 9, 11.4, 0, 2.5, 17, 0], [20, 6.5, 9.8, 0, 5.5, 23.8, 0], [16, 2.3, 11.4, 4, 5.5, 22.8, -.4]]);
  mast(isl, [5.5, 26.5, 0], 21.5, 2.8, .9, dkM, 15);
  const radarBar = addB(isl, [1.8, 2.8, 14], radM, [5.5, 48.2, 0]);
  addM(isl, new T.SphereGeometry(1.85, 8, 6), radM, [-12.5, 23.4, .5]); spr(isl, glow, 0xff2822, 9.5, [5.5, 50.8, 0], .96);
  if (!hostile) {
    const ix = -L * .24, iz = -W * .58;
    addB(root, [7.5, 2.2, 6.2], dkM, [ix, H - .6, iz]); addB(root, [2.4, 3.6, 5], hullM, [ix, H + 2, iz]);
    for (const d of [-6, -3.8, 3.8, 6]) spr(root, glow, 0x32ff78, 5.4, [ix - 1.4, H + 2.4, iz + d], .95);
    for (let i = 0; i < 4; i++) { const sp = spr(root, glow, 0xfff8e4, 8.6, [ix - 1.5, H + 1.2 + i * 1.35, iz], .98); if (sp) papiSprites.push(sp); }
  }
  const eC = hostile ? 0xff4426 : 0xffc844, sC = hostile ? 0xff3028 : 0x38ff7a;
  for (const [x, z, c] of [[-.96, -.46, eC], [-.2, -.59, eC], [.96, -.24, eC], [-.96, .35, eC], [.96, .25, eC], [-.99, -.24, sC], [-.99, .14, sC]]) spr(root, glow, c, 5.4, [x * hx, H + 1, z * W], .88);
  const parkedJetSlots = [[112, 14.5, .78], [82, 19.5, .62], [56, 21.5, .54], [-40, 22.5, 2.5], [-70, 21.5, 2.5]].map(([x, z, rotY]) => ({ x, y: H, z, rotY }));
  const wakeMesh = buildShipWakeMesh(L, W, true); root.add(wakeMesh);
  return ((root.userData = { radarBar, papiSprites, meatball: papiSprites, arrestingWires, catapultSteam, parkedJetSlots, wakeMesh }), root);
}

export function buildDestroyerGroup(cfg, tx, hostile = false) {
  const root = shipRoot(cfg), { length: L = 155, width: W = 21 } = cfg, hx = L * .5, M = navMats(hostile), wakeMesh = buildShipWakeMesh(L, W, false);
  addM(root, plan(HULL, hx, W * 1.2, 7.2, 2, .6), M[0]); addM(root, plan(HULL, hx, W * 1.05, 3.1, -.8), M[2]);
  boxes(root, M, [[36, 9, W * .68, 0, -hx * .42, 12.6, 0], [34, 13.5, W * .66, 0, hx * .1, 15, 0], [18, 2.1, W * .54, 4, hx * .22, 19.6, 0]]);
  addM(root, new C(.24, .32, 7.5, 6), M[1], [hx * .76, 11.8, 0], [0, 0, -1.25]); mast(root, [hx * .08, 21.5, 0], 16, 1.8, .6, M[1], 8.5);
  const radarBar = addB(root, [1, 1.5, 8.8], M[3], [hx * .08, 37.8, 0]);
  spr(root, tx?.softGlow || tx?.flareSprite, hostile ? 0xff3b22 : 0x42e8ff, 7.8, [hx * .08, 40, 0], .92); root.add(wakeMesh);
  return ((root.userData = { radarBar, wakeMesh }), root);
}

export function buildGuidanceRingMesh() { return buildTacticalTargetRing(); }

export function buildNavalTheater(tx) {
  const sky = buildSkyDome(), ocean = buildOceanMesh(), horizon = buildVolcanicArchipelago(tx);
  const fc = buildCarrierGroup(FRIENDLY_CARRIER, tx), ec = buildCarrierGroup(ENEMY_CARRIER, tx, true);
  const fe = FRIENDLY_ESCORTS.map((e) => buildDestroyerGroup(e, tx)), ee = ENEMY_ESCORTS.map((e) => buildDestroyerGroup(e, tx, true));
  return { sky, ocean, horizon, friendlyCarrier: fc, friendlyEscorts: fe, enemyCarrier: ec, enemyEscorts: ee, shipMeshes: new Map([[ENEMY_CARRIER.id, ec], ...ENEMY_ESCORTS.map((e, i) => [e.id, ee[i]])]), allShips: [fc, ...fe, ec, ...ee] };
}

export function applyAtmospherePreset(th, pk, sD, sC) {
  const p = ATMOSPHERE_PRESETS[pk] || (pk?.sunDir ? pk : ATMOSPHERE_PRESETS.sunset), sv = (sD?.isVector3 ? sD.clone() : new T.Vector3(...(sD || p.sunDir))).normalize();
  const sc = sC?.isColor ? sC : new T.Color(...(sC || p.sunColor)), fc = new T.Color(...p.fogColor);
  const sync = (m) => {
    const u = m?.material?.uniforms; if (!u) return;
    u.uSunDir?.value.copy(sv); u.uSunColor?.value.copy(sc);
    for (const k of 'SkyZenith,SkyMid,SkyHorizon,CloudTop,CloudBottom,WaterDeep,WaterShallow,FogColor'.split(',')) u['u' + k]?.value.setRGB(...p[k[0].toLowerCase() + k.slice(1)]);
    if (u.uSunGlow) u.uSunGlow.value = p.sunGlow; if (u.uFogDensity) u.uFogDensity.value = p.fogDensity;
  };
  [th.sky, th.ocean, ...(th.allShips || []).map((s) => s?.userData?.wakeMesh)].forEach(sync);
  th.horizon?.userData?.updateAtmosphere?.(sv, sc, fc, p.fogDensity);
  return { preset: p, sunVec: sv };
}
