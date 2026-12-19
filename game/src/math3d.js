const { sin, cos, tan, acos, abs, floor, hypot, PI } = Math;
const R = PI / 180, Z = [0, 1, 2], F = [0, 1, 2, 3], Q0 = [0, 0, 0, 1], M = () => new Float32Array(16);
const w = (o = [], a) => Object.assign(o, a), mp = (a, f, o = []) => w(o, a.map(f));
const nrm = (a, o, fb) => { const l = hypot(...a); return l > 1e-8 ? mp(a, (v) => v / l, o) : w(o, fb); };
const sm = (t) => t * t * (3 - 2 * t), ax = (i, v = 1) => Z.map((j) => (i == j ? v : 0));
const h2 = (x, z) => { const s = sin(x * 127.1 + z * 311.7) * 43758.5453; return s - floor(s); };
const oct = (x, z, n, a, d, f, r) => {
  let s = 0, q = 1, k = 0;
  for (; n--; k += a, a *= d, q *= f) { const v = valueNoise2D(x * q, z * q); s += (r ? (1 - abs(v * 2 - 1)) ** 2 : v) * a; }
  return s / k;
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t,
  smoothstep = (a, b, x) => sm(clamp((x - a) / (b - a), 0, 1)),
  degToRad = (d) => d * R, radToDeg = (r) => r / R, wrapAngleDeg = (d) => ((d % 360) + 360) % 360,
  vec3 = (x = 0, y = 0, z = 0) => [x, y, z], v3Len = (a) => hypot(...a),
  v3Dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  v3Add = (a, b, o) => mp(a, (v, i) => v + b[i], o), v3Sub = (a, b, o) => mp(a, (v, i) => v - b[i], o),
  v3Scale = (a, s, o) => mp(a, (v) => v * s, o), v3Lerp = (a, b, t, o) => mp(a, (v, i) => lerp(v, b[i], t), o),
  v3Cross = ([x, y, z], [X, Y, Z], o) => w(o, [y * Z - z * Y, z * X - x * Z, x * Y - y * X]),
  v3Norm = (a, o) => nrm(a, o, [0, 0, 0]), quatIdentity = () => [...Q0],
  quatNorm = (q, o) => nrm(q, o, Q0), quatConjugate = ([x, y, z, s], o) => w(o, [-x, -y, -z, s]),
  quatMul = ([x, y, z, s], [X, Y, Z, S], o) => w(o, [
    s * X + x * S + y * Z - z * Y, s * Y - x * Z + y * S + z * X,
    s * Z + x * Y - y * X + z * S, s * S - x * X - y * Y - z * Z,
  ]),
  quatFromAxisAngle = (a, r, o) => nrm([...v3Scale(a, sin(r / 2)), cos(r / 2)], o, Q0),
  quatFromHeadingPitchRoll = (h, p, r) => [[-h, 1], [p, 0], [-r, 2]].reduce((q, [d, i]) => quatMul(q, [...ax(i, sin(d * R / 2)), cos(d * R / 2)]), Q0),
  quatRotateVec = (q, v, o) => w(o, quatMul(quatMul(q, [...v, 0]), quatConjugate(q)).slice(0, 3)),
  quatSlerp = (a, b, t, o) => {
    let d = v3Dot(a, b), g = d < 0 ? ((d = -d), -1) : 1;
    const th = acos(clamp(d, -1, 1)), s = sin(th), [k0, k1] = d > .9995 ? [1 - t, t * g] : [sin(th * (1 - t)) / s, sin(th * t) / s * g];
    return nrm(a.map((v, i) => k0 * v + k1 * b[i]), o, Q0);
  },
  mat4Identity = (o = M()) => (o.fill(0), o[0] = o[5] = o[10] = o[15] = 1, o),
  mat4Translate = (p, o = M()) => (mat4Identity(o), o.set(p, 12), o),
  mat4Mul = (a, b, o = M()) => (o.set(F.flatMap((c) => F.map((i) => F.reduce((s, k) => s + a[i + k * 4] * b[c * 4 + k], 0)))), o),
  mat4Perspective = (f, a, n, r, o = M()) => {
    const k = 1 / tan(f / 2), d = n - r;
    return o.fill(0), o[0] = k / a, o[5] = k, o[10] = (r + n) / d, o[11] = -1, o[14] = 2 * r * n / d, o;
  },
  mat4LookAt = (e, t, u, o = M()) => {
    const z = v3Norm(v3Sub(e, t)), x = v3Norm(v3Cross(u, z)), y = v3Cross(z, x);
    return o.set([...Z.flatMap((i) => [x[i], y[i], z[i], 0]), ...[x, y, z].map((v) => -v3Dot(v, e)), 1]), o;
  },
  mat4FromRTS = (q, p, s = [1, 1, 1], o = M()) => (o.set([...s.flatMap((v, i) => [...quatRotateVec(q, ax(i, v)), 0]), ...p, 1]), o),
  projectPoint = (p, mt, wd, ht) => {
    const [x, y, z, cw] = F.map((i) => Z.reduce((s, j) => s + mt[i + j * 4] * p[j], mt[i + 12])), X = x / cw, Y = y / cw;
    return cw > 1e-3 ? { x: (.5 + X / 2) * wd, y: (.5 - Y / 2) * ht, z: z / cw, ndcX: X, ndcY: Y, inFront: abs(X) <= 1.2 && abs(Y) <= 1.2 } : { x: 0, y: 0, z, inFront: false };
  },
  valueNoise2D = (x, z) => {
    const ix = floor(x), iz = floor(z), u = sm(x - ix), L = (j) => lerp(h2(ix, iz + j), h2(ix + 1, iz + j), u);
    return lerp(L(0), L(1), sm(z - iz));
  },
  fbm2D = (x, z, n = 4) => oct(x, z, n, .5, .5, 2.04, 0), ridgedNoise2D = (x, z, n = 4) => oct(x, z, n, .55, .48, 2.07, 1);
