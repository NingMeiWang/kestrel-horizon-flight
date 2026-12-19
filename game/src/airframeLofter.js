import * as T from '../vendor/three.module.min.js';

const { sin, cos, abs, pow, min, max, sqrt, PI } = Math;
const B = T.BoxGeometry, C = T.CylinderGeometry, G = T.Group, TAU = PI * 2;
const std = (color, metalness = .5, roughness = .4, ex) => new T.MeshStandardMaterial({ color, metalness, roughness, ...ex });
const add = (g, geo, mat, p, r) => { const m = new T.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); g.add(m); return m; };
const mkG = (p, u, i) => new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)).setAttribute('uv', new T.Float32BufferAttribute(u, 2)).setIndex(i);
const cap = (idx, b, n, o) => { for (let k = 1; k < n - 1; k++) idx.push(b, o > 0 ? b + k + 1 : b + k, o > 0 ? b + k : b + k + 1); };
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

export function loftAirframeGeometry(raw, segs = 26, sub = 3) {
  const st = raw.map((s) => (s.length ? s : [s.z, s.rx || .1, s.ryTop || .1, s.ryBot || .1, s.yOffset, s.chine, s.chineY, s.twinLobe, s.flatBottom]));
  const n = st.length, z0 = st[0][0], zS = max(.01, st[n - 1][0] - z0), pos = [], uvs = [], idx = [];
  let rc = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = st[max(0, i - 1)], b = st[i], c = st[i + 1], d = st[min(n - 1, i + 2)];
    for (let s = 0; s < (i === n - 2 ? sub + 1 : sub); s++, rc++) {
      const t = s / sub, r = [b[0] + (c[0] - b[0]) * t];
      for (let k = 1; k < 9; k++) r.push(max(k < 4 ? .002 : -99, cr(a[k] || 0, b[k] || 0, c[k] || 0, d[k] || 0, t)));
      const [z, rx, rt, rb, yo, ch, cy, tl, fb] = r, vv = (z - z0) / zS * max(1.2, zS * .24);
      for (let j = 0; j < segs; j++) {
        const u = j / segs, th = u * TAU, sn = sin(th), aS = abs(sn);
        let yr = sn >= 0 ? rt * pow(aS, 1 + ch * .48) : -rb * pow(aS, 1 + ch * .36) * (1 - fb * .3 * (1 - aS));
        if (tl > .01) yr *= 1 + tl * (.28 * sin(2 * th) ** 2 - .36 * pow(aS, 2.4));
        pos.push(rx * cos(th) * (1 + ch * .075 * (1 - aS) ** 2), yo + cy * (1 - aS) + yr, z); uvs.push(u * 2, vv);
      }
    }
  }
  for (let i = 0; i < rc - 1; i++) for (let j = 0; j < segs; j++) { const a = i * segs + j, a1 = i * segs + (j + 1) % segs; idx.push(a, a1, a + segs, a1, a1 + segs, a + segs); }
  if (st[n - 1][1] > .04) cap(idx, (rc - 1) * segs, segs, -1);
  const g = mkG(pos, uvs, idx); g.computeVertexNormals(); return g;
}

export function buildAirfoilWingGeometry(o = {}) {
  const [rc = 3.6, tc = 1, sp = 5, sw = 2.4, tr = .075, tt = .048, di = 0, mir = 1, vt = 0, cm0 = .012] = o.length
    ? o : [o.rootChord, o.tipChord, o.span, o.sweepBack, o.thickRoot, o.thickTip, o.dihedral, o.mirror, o.vertical, o.camber];
  const sgn = vt ? 1 : (mir >= 0 ? 1 : -1), cm = vt ? 0 : cm0, pos = [], uvs = [], idx = [];
  for (let si = 0; si <= 4; si++) {
    const f = si / 4, ch = rc * (1 - f) + tc * f, th = tr * (1 - f) + tt * f, xS = sgn * sp * f, zL = sw * f, yD = di * f;
    for (let pi = 0; pi < 17; pi++) {
      const xc = .5 * (1 + cos(pi / 8 * PI)), wz = zL + xc * ch, yt = 5 * th * (.297 * sqrt(xc) - .126 * xc - .352 * xc * xc + .182 * xc ** 3);
      pos.push(xS, yD + (cm * 4 * xc * (1 - xc) + (pi <= 8 ? yt : -yt)) * ch, wz); uvs.push(abs(xS) * .24, wz * .24);
    }
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 16; j++) { const a = i * 17 + j, b = a + 17; idx.push(...(sgn > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1])); }
  cap(idx, 68, 16, sgn); cap(idx, 0, 16, -sgn);
  const g = mkG(pos, uvs, idx); if (vt) g.rotateZ(PI * .5); g.computeVertexNormals(); return g;
}

export function buildSerratedNozzleGroup(oR, iR, len, m = {}, n = 14) {
  const g = new G(), pM = m.petalMat || std(0x262b34, .86, .28), core = std(0x3e1505, .3, .4, { emissive: 0xff6e1a, emissiveIntensity: 2.8 });
  const pG = new B(TAU * oR / n * 1.15, max(.026, oR * .07), len), pt = Math.atan2(oR - iR, len);
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU, r = (oR + iR) * (k % 2 ? .47 : .5), o = add(g, pG, pM, [-sin(a) * r, cos(a) * r, len * .55]);
    o.rotation.order = 'ZYX'; o.rotation.set(pt, 0, a);
  }
  add(g, new C(oR * .16, oR * .78, len * .28, 12), core, [0, 0, len * .22], [PI * .5, 0, 0]);
  g.userData.coreMat = core; return g;
}

export function buildCanopyAndPilotGroup(o = {}) {
  const L = o.length || 3.5, W = o.width || 1, H = o.height || .66, hL = L * .5, hw = W * .5, g = new G();
  add(g, new B(W * .76, .2, L * .64), o.darkMat || std(0x15181e, .3, .78), [0, -.06, .04]);
  add(g, new B(W * .42, .52, .14), std(0x242a28, .2, .72), [0, .24, .22], [-.28, 0, 0]);
  add(g, new T.SphereGeometry(.16, 8, 6), std(0xd0d6dc, .5, .26), [0, .49, .1]);
  add(g, new B(W * .34, H * .34, .01), std(0x38ff7a, 0, 1, { emissive: 0x38ff7a, transparent: true, opacity: .34 }), [0, .28, -L * .21], [.38, 0, 0]);
  add(g, loftAirframeGeometry([[-hL, .01, .01, .01], [-hL * .4, hw * .85, H * .85, .03], [hL * .22, hw * .95, H * .95, .04], [hL, .01, .01, .01]], 14, 2),
    std(o.tintColor || 0xc89e46, .25, .06, { transparent: true, opacity: o.opacity || .56, envMapIntensity: 2.2, depthWrite: false })).renderOrder = 2;
  add(g, new T.TorusGeometry(hw * .92, .024, 6, 12, PI), o.frameMat || std(0x2e3540, .72, .3), [0, .04, -hL * .3]).scale.set(1, H / hw, 1);
  return g;
}

export function buildCaretIntakeGroup(side, o = {}, m = {}) {
  const s = side >= 0 ? 1 : -1, ca = -s * (o.cantAngle ?? .2), g = new G(), hL = (o.length || 3.4) * .5, hw = (o.width || .64) * .5, hh = (o.height || .54) * .5;
  add(g, loftAirframeGeometry([[-hL, hw, hh, hh * .9, 0, .65], [0, hw, hh * .9, hh * .88, .02, .45], [hL, .04, .04, .04]], 10, 2), m.outerMat || std(0x5c6878, .58, .36), 0, [0, 0, ca]);
  add(g, new B(hw * 2, .055, .56), m.lipMat || std(0x3a4350, .66, .32), [0, hh * .96, -hL - .14], [0, s * .32, ca]);
  add(g, new B(hw * 1.56, hh * 1.48, .34), std(0x090b0e, .2, .9), [0, 0, -hL + .16], [0, 0, ca]);
  return g;
}
