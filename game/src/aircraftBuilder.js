import * as T from '../vendor/three.module.min.js';
import {
  buildAirfoilWingGeometry as wingG, buildCanopyAndPilotGroup as canopyG,
  buildCaretIntakeGroup as intakeG, buildSerratedNozzleGroup as nozG, loftAirframeGeometry as loftG,
} from './airframeLofter.js';
import { createAfterburnerPlumeGroup, createTransonicVaporGroup } from './skyAndVfxShaders.js';

const B = T.BoxGeometry, C = T.CylinderGeometry, S = T.SphereGeometry, G = T.Group, M = T.MeshStandardMaterial, PI2 = Math.PI * .5, LR = [-1, 1];
const met = (color, metalness = .82, roughness = .28, ex) => new M({ color, metalness, roughness, envMapIntensity: 1.4, ...ex });
const airM = (tx, c, m = .58, r = 1) => met(c, m, r, { map: tx.aircraftSkin, normalMap: tx.aircraftNormal, normalScale: new T.Vector2(.85, .85), roughnessMap: tx.aircraftRoughness });
const addM = (g, geo, mat, p, r) => { const m = new T.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); g.add(m); return m; };
const addB = (g, s, m, p, r) => addM(g, new B(...s), m, p, r);
const addC = (g, s, m, p, r) => addM(g, new C(...s), m, p, r);
const addW = (g, w, m, p) => addM(g, wingG(w), m, p);
const grp = (par, p, r) => { const g = new G(); if (p) g.position.set(...p); if (r) g.rotation.set(...r); if (par) par.add(g); return g; };
const spr = (g, map, color, sz, p) => {
  if (!map) return;
  const s = new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, opacity: .84, blending: 2, depthWrite: false }));
  s.scale.setScalar(sz); s.position.set(...p); g.add(s);
};

const V_ST = [[-7.2, .01, .01, .01, -.04, .8], [-4.5, .82, .45, .36, .01, .94, -.02, 0, .55], [.4, 1.85, .71, .53, .06, .88, -.03, .4, .8], [5.1, .96, .39, .33, .04, .28, .02, .88, .26]];

function buildGear(H, glow, heavy = 0, hasHook = 1) {
  const g = new G(), st = met(0xd6dce4, .65, .32), ch = met(0xeef4fa, .94, .12), tr = met(0x16181c, .08, .86), rm = met(0xc0c8d2, .8, .28);
  const nY = -H + .25, mY = -H + .35, mX = heavy ? 1.98 : 1.75;
  const wh = (x, y, z, r) => [r, r * .5].forEach((a, i) => addC(g, [a, a, r * (.72 + i * .04), 8], i ? rm : tr, [x, y, z], [0, 0, PI2]));
  for (const [x, tY, bY, z, r, tl] of [[0, -.34, nY, -4.3, .08, 0], [-mX, -.26, mY, .92, .095, .08], [mX, -.26, mY, .92, .095, -.08]]) {
    const L = Math.max(.42, tY - bY);
    addC(g, [r, r * .86, L * .62, 8], st, [x * (tl ? .96 : 1), tY - L * .3, z], [0, 0, tl]); addC(g, [r * .7, r * .68, L * .48, 8], ch, [x, bY + L * .24, z]);
  }
  spr(g, glow, 0xfff0c4, 1.4, [0, nY + .45, -4.48]);
  for (const s of LR) {
    wh(s * .16, nY, -4.3, .25); wh(s * (mX + .15), mY, .92, .35); if (heavy) wh(s * (mX - .15), mY, .92, .35);
    addB(g, [.045, .46, 1.3], met(0x505a68, .45, .48), [s * (mX - .36), -.44, .92], [0, 0, -s * .16]);
  }
  const hook = grp(hasHook ? g : 0, [0, -.34, 3.05]);
  if (hasHook) {
    const L = heavy ? 2.3 : 1.8, d = heavy ? .58 : .32, sy = -Math.sin(d) * L, cz = Math.cos(d) * L;
    addC(hook, [.046, .036, L, 8], tr, [0, sy * .5, cz * .5], [PI2 - d, 0, 0]);
    for (const f of [.28, .54, .78]) addC(hook, [.05, .05, .19, 8], st, [0, sy * f, cz * f], [PI2 - d, 0, 0]);
    addM(hook, new T.TorusGeometry(.14, .038, 6, 10, 4), ch, [0, sy - .06, cz + .04], [0, PI2, -.35]);
  }
  return ((g.userData.tailhookPivot = hook), g);
}

function assembleJet(tx, sp) {
  const root = new G(), [cS, cD, cR, cA] = sp.c, skin = airM(tx, cS), dk = airM(tx, cD, .56, 1.04), rad = airM(tx, cR, .34, 1.14);
  const acc = met(cA, .4, .38), trm = met(0x282e38, .85, .26), canards = [], elevators = [], rudders = [], tm = [];
  addM(root, loftG(sp.st, sp.lite ? 18 : 26, sp.lite ? 2 : 3), skin);
  addM(root, loftG(sp.st.slice(0, 2).map((s) => s.map((v, i) => (i > 0 && i < 4 ? v * 1.02 : v))), 14, 2), rad);
  if (sp.pr) { addC(root, [.032, .045, 1.28, 6], met(0xc8d2dc, .88, .22), [.56, .26, -4.35], [1.45, -.18, 0]); addM(root, new S(.15, 8, 6), dk, [.26, -.46, -4.65]); }
  else addC(root, [.008, .024, .64, 6], met(0xd8e0e8, .92, .16), [0, -.04, sp.st[0][0] - .3], [PI2, 0, 0]);
  const [fx, fy, fz, cant, frc, ftc, fsp, fsw, fM] = sp.fn;
  for (const s of LR) {
    if (sp.ix) { const it = intakeG(s, {}, { outerMat: dk, lipMat: skin }); it.position.set(s * sp.ix, -.05, -1.62); root.add(it); }
    for (const [rc, tc, span, sw, x, y, z, di = 0, uDk = 0] of sp.w) addW(root, [rc, tc, span, sw, .072, .048, di, s], uDk ? dk : skin, [s * x, y, z]);
    if (sp.fold) { const fp = grp(root, [s * 4.32, -.03, .18], [0, 0, s * 1.26]); addW(fp, [2.35, .96, 2.08, 1.15, .056, .042, 0, s], skin); addB(fp, [.08, .1, 1.5], trm, [s * 2.08, 0, 1.5]); }
    if (sp.canard) { const cp = grp(root, [s * .64, .14, -3.55]); addW(cp, [1.32, .46, 2.02, .86, .06, .04, .14, s, 0, 0], acc, [0, 0, -.35]); canards.push(cp); }
    if (sp.tp) { addB(root, [.09, .11, 1.72], trm, [s * sp.tp[0], sp.tp[1], sp.tp[2]]); addB(root, [.66, .03, .48], acc, [s * (sp.tp[0] - .78), sp.tp[1] + .07, sp.tp[2] - .1]); }
    if (sp.sb) { const [sx, sz, rc, tc, span, sw] = sp.sb; elevators.push(addW(root, [rc, tc, span, sw, .058, .04, 0, s, 0, 0], dk, [s * sx, .02, sz])); }
    const fg = grp(root, [s * fx, fy, fz], [0, 0, -s * cant]);
    addW(fg, [frc, ftc, fsp, fsw, .058, .04, 0, 1, 1, 0], fM === 2 ? acc : fM ? dk : skin);
    if (!sp.lite) addB(fg, [.09, .2, .88], acc, [0, fsp * .86, fsw + ftc * .4]);
    rudders.push(fg);
  }
  const [nx, nz, oR, iR, nL] = sp.nz, nXs = nx ? [-nx, nx] : [0], bPos = nXs.map((x) => [x, .04, nz + nL * .88]);
  for (const x of nXs) { const n = nozG(oR, iR, nL, { shroudMat: dk }, sp.lite ? 8 : 14); n.position.set(x, .04, nz); root.add(n); tm.push(n.userData.coreMat); }
  const cn = canopyG({ tintColor: sp.cn[0], frameMat: trm }); cn.position.set(0, .46, sp.cn[1]); root.add(cn);
  if (sp.lite) { if (!sp.fold) root.add(root.userData.burnerGroup = createAfterburnerPlumeGroup(bPos, 3.6, iR * .9)); return root; }
  const abY = sp.abY || .72, ab = grp(root, [0, abY, .62]), fl = grp(root, [0, -.08, sp.flZ || 2.25]);
  addB(root, [.76, .06, 1.55], met(0x161a20, .45, .72), [0, abY - .015, 1.47]); addB(ab, [.86, .06, 1.72], dk, [0, .03, .86]); addB(ab, [.74, .025, .15], acc, [0, .068, 1.55]);
  const [aileronL, aileronR] = LR.map((s) => addB(fl, [2.6, .07, .5], dk, [s * 2.75, -.02, .25]));
  const glow = tx.softGlow || tx.flareSprite, gg = buildGear(sp.gH, glow, sp.pr), bg = createAfterburnerPlumeGroup(bPos, 4.4, iR * .92), vc = createTransonicVaporGroup({ wingSpan: sp.tp[0] * 2 });
  root.add(gg, bg, vc);
  const bM = met(0xe2e8ee, .38, .34), ms = [];
  for (const [ax, y, z, k = 0] of sp.o) for (const s of LR) {
    const x = s * ax, r = [.08, .115, .16][k], L = [2.65, 3.2, 2.1][k], m = grp(root, [x, y, z]);
    addB(root, [.08, .3, 1.35], dk, [x, y + .16, z - .1]); addC(m, [r, r, L, 8], k > 1 ? dk : bM, 0, [PI2, 0, 0]);
    if (k < 2) {
      addC(m, [r * 1.05, r * 1.05, .15, 8], acc, [0, 0, -L * .22], [PI2, 0, 0]);
      addC(m, [.005, r, .45, 8], trm, [0, 0, -L * .5 - .22], [-PI2, 0, 0]);
      for (const a of [.785, -.785]) addB(m, [r * 4.8, .022, .36], trm, [0, 0, L * .38], [0, 0, a]);
      ms.push(m);
    }
  }
  const [wx, wy, wz] = sp.tp, nG = new S(.09, 6, 6), nP = [fx + Math.sin(cant) * fsp, fy + Math.cos(cant) * fsp, fz + fsw + ftc * .75];
  for (const s of LR) for (const [p, col, sz] of [[[s * wx, wy, wz - .2], s < 0 ? 0xff2822 : 0x22ff6a, 1.3], [[s * nP[0], nP[1], nP[2]], 0xffffff, .9]]) {
    addM(root, nG, new T.MeshBasicMaterial({ color: col }), p); spr(root, glow, col, sz, p);
  }
  const out = { root, airbrakePivot: ab, flapsGroup: fl, gearGroup: gg, burnerGroup: bg, vaporCone: vc, missiles: ms, turbineMats: tm, tailhookPivot: gg.userData.tailhookPivot, canards, elevators, aileronL, aileronR, rudders, speedbrake: ab, flaps: fl, vaporGroup: vc };
  return (root.userData = out);
}

export function buildVanguardFighter(tx) {
  return assembleJet(tx, {
    c: [0x9faeb9, 0x4c5868, 0x626e7c, 0xd96420], st: V_ST, tp: [6.48, -.1, 1.82], ix: 1.24, gH: 1.88,
    w: [[2.9, .95, .82, 1.95, .92, .01, -3.55], [4.45, 1.05, 5.18, 2.92, 1.28, -.03, -1.62, -.08]],
    sb: [1.02, 3.22, 2.02, .72, 2.62, 1.24], fn: [.96, .3, 2.48, .45, 2.65, .9, 2.38, 1.52, 1],
    nz: [.56, 4.86, .45, .33, 1.08], cn: [0xc89e46, -2.62], o: [[2.45, -.38, .78], [4.15, -.34, 1.44]],
  });
}

export function buildKestrelFighter(tx) {
  return assembleJet(tx, {
    c: [0xc2cdd8, 0x364b64, 0x2c3644, 0xe6581c], tp: [6.2, -.1, -.75], ix: .92, canard: 1, abY: .96, flZ: 2.75, gH: 1.82,
    st: [[-7.05, .01, .01, .01, -.04, .25], [-4.5, .68, .5, .4, .01, .45, -.01, 0, .34], [-.5, 1.08, .78, .55, .06, .52, -.02, 0, .5], [4.65, .61, .6, .6, .04]],
    w: [[3.1, 1.4, .85, 1.4, .78, -.05, -2.05, 0, 1], [3.4, .95, 5.25, -2.15, .92, -.06, .55, -.04]],
    fn: [.62, .44, 2.3, .36, 2.45, .84, 2.28, 1.48, 1], nz: [0, 4.52, .6, .44, 1.18], cn: [0x34648c, -2.35], o: [[2.3, -.38, .85], [4.0, -.34, .15]],
  });
}

export function buildIronhawkAttacker(tx) {
  return assembleJet(tx, {
    c: [0x7b8984, 0x424d54, 0x2e353d, 0xd97b22], pr: 1, tp: [7.48, .12, 1.72], ix: 1.18, abY: .78, gH: 1.94,
    st: [[-6.9, .01, .01, .01, -.02, .45], [-4.4, .88, .52, .42, .02, .68, 0, 0, .48], [.2, 1.72, .76, .58, .06, .68, 0, .35, .72], [5.0, .98, .42, .35, .04, .28, .01, .9, .28]],
    w: [[4.5, 2.95, 2.25, 1.55, 1.18, -.02, -1.8, -.12], [2.95, 1.18, 4.05, 1.48, 3.42, -.14, -.25, .26]],
    sb: [1, 3.35, 2.08, .82, 2.8, 1.12], fn: [.94, .34, 2.38, .38, 2.72, 1.02, 2.48, 1.38, 0],
    nz: [.58, 4.78, .47, .35, 1.05], cn: [0x386484, -2.38], o: [[2.55, -.46, .55, 1], [4.15, -.36, 1.1, 2], [5.55, -.22, 1.48, 0]],
  });
}

const LITE = { lite: 1, st: V_ST, sb: [.98, 3.2, 1.9, .68, 2.4, 1.15], fn: [.92, .3, 2.45, .42, 2.45, .84, 2.22, 1.42, 1], nz: [.54, 4.82, .42, .31, .88] };

export function buildEnemyFighterMesh(tx) {
  return assembleJet(tx, { ...LITE, c: [0x303640, 0x1e222a, 0xc82a22, 0xc82a22], w: [[4.6, .96, 5.1, 3.3, 1.18, -.04, -1.75, -.05]], fn: [.9, .3, 2.4, .4, 2.35, .82, 2.18, 1.38, 2], cn: [0xd94c1a, -2.35] });
}

export function buildParkedDeckJetMesh(tx, variantIndex = 0) {
  const root = new G(), alt = variantIndex % 2, chM = met(0xf0be22, .18, .62), cG = new B(.5, .14, .16);
  const jet = assembleJet(tx, { ...LITE, fold: 1, c: [alt ? 0xaebbc8 : 0x8e9ca8, 0x45505e, 0x525d6b, 0xd96420], w: [[4.35, 2.35, 3.1, 1.78, 1.22, -.04, -1.6]], cn: [alt ? 0x34648c : 0xc29844, -2.5] });
  jet.position.y = 1.84; jet.add(buildGear(1.84, 0, 0, 0)); root.add(jet);
  for (const [x, z] of [[0, -4.3], [-1.86, .92], [1.86, .92]]) for (const k of [-.34, .34]) addM(root, cG, chM, [x, .07, z + k]);
  return root;
}

export function buildAllPlayerAircraft(tx) {
  const yf29 = buildVanguardFighter(tx), vx14 = buildKestrelFighter(tx), fa19 = buildIronhawkAttacker(tx);
  return { yf29, vx14, fa19, kf21: yf29, a12: fa19 };
}
