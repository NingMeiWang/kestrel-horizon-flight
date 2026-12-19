import * as THREE from '../vendor/three.module.min.js';

const { sin, cos, hypot, abs } = Math;
const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const prng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

const mkC = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const mkTex = (c, rep = 1, srgb = 1) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = rep ? 1000 : 1001;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
};

function fillImg(S, fn) {
  const [c, q] = mkC(S, S), img = q.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = (y * S + x) * 4; d[p + 3] = 255; fn(x, y, d, p);
  }
  q.putImageData(img, 0, 0);
  return c;
}

function bakeSobel(h, S, str) {
  const m = S - 1;
  return fillImg(S, (x, y, d, p) => {
    const y0 = y * S, nx = (h[y0 + ((x - 1) & m)] - h[y0 + ((x + 1) & m)]) * str * 2;
    const ny = (h[((y - 1) & m) * S + x] - h[((y + 1) & m) * S + x]) * str * 2;
    const iv = 127.5 / hypot(nx, ny, 1);
    d[p] = cl(nx * iv + 127.5); d[p + 1] = cl(ny * iv + 127.5); d[p + 2] = cl(iv + 127.5);
  });
}

function buildAircraftTriMaps(S = 1024) {
  const rnd = prng(42197), h = new Float32Array(S * S), r = new Float32Array(S * S);
  const ac = fillImg(S, (x, y, d, p) => {
    const xi = (x / 171) | 0, yi = (y / 171) | 0, lx = x % 171;
    const ly = (y + ((yi & 1) && ((x >> 6) & 1) ? 14 : 0)) % 171, ph = ((xi * 73 + yi * 137) % 17) - 8;
    const g = lx < 2 || ly < 2, tp = !g && (lx < 7 || lx > 165 || ly < 6 || ly > 166);
    const rv = !g && ((ly === 10 || ly === 160) && x % 20 < 2 || lx === 10 && y % 20 < 2);
    const v = g ? 132 : rv ? 158 : (tp ? 216 : 208) + ph + sin(x * 0.43 + ph) * 2.5 + (rnd() - 0.5) * 4;
    const id = y * S + x;
    h[id] = (g ? -0.65 : rv ? -0.34 : ph * 0.004) + (rnd() - 0.5) * 0.02;
    r[id] = g ? 0.72 : tp ? 0.58 : rv ? 0.55 : 0.28 + ((xi * 29 + yi * 53) % 9) * 0.009;
    d[p] = cl(v); d[p + 1] = cl(v + 4); d[p + 2] = cl(v + 10);
  });
  const rc = fillImg(S, (x, y, d, p) => { d[p] = d[p + 1] = d[p + 2] = cl(r[y * S + x] * 255); });
  return { aircraftSkin: mkTex(ac), aircraftNormal: mkTex(bakeSobel(h, S, 2.2), 1, 0), aircraftRoughness: mkTex(rc, 1, 0) };
}

function buildCarrierDeck(label, hos) {
  const [c, q] = mkC(2048, 1024), rnd = prng(hos ? 91233 : 66109), acc = hos ? '#d63e2e' : '#eab624';
  const fr = (x, y, w, h, f) => { q.fillStyle = f; q.fillRect(x, y, w, h); };
  const pc = fillImg(256, (x, y, d, p) => {
    const g = (rnd() - 0.5) * 24 + sin(x * 0.1 + y * 0.05) * 4;
    d[p] = cl((hos ? 33 : 36) + g); d[p + 1] = cl((hos ? 35 : 41) + g); d[p + 2] = cl((hos ? 42 : 48) + g);
  });
  fr(0, 0, 2048, 1024, q.createPattern(pc, 'repeat'));
  q.strokeStyle = acc; q.lineWidth = 10; q.strokeRect(24, 24, 2000, 976);
  for (let y = 30; y < 994; y += 36) { fr(20, y, 22, 18, acc); fr(20, y + 18, 22, 18, '#15181e'); }
  for (const [x0, y0, l, a] of [[1170, 560, 800, 0], [1210, 355, 760, -0.025], [880, 165, 510, -0.15]]) {
    q.save(); q.translate(x0, y0); q.rotate(a);
    fr(-52, -30, 44, 60, '#30363e'); fr(0, -10, l, 20, '#4c5560'); fr(4, -3, l - 8, 6, '#181c22'); q.restore();
  }
  q.save(); q.translate(56, 628); q.rotate(-0.305);
  fr(0, -206, 1480, 412, '#12151a58');
  for (const s of [-1, 1]) { fr(10, s * 198 - 7, 1460, 14, '#f4f7fa'); fr(10, s * 182 - 4, 1460, 8, acc); fr(390, s * 66 - 11, 138, 22, '#f2f6fa'); }
  q.strokeStyle = '#f6f9fc'; q.lineWidth = 11; q.setLineDash([74, 46]);
  q.beginPath(); q.moveTo(42, 0); q.lineTo(1446, 0); q.stroke(); q.setLineDash([]);
  for (let y = -132; y <= 132; y += 44) if (abs(y) >= 20) fr(28, y - 9, 54, 18, '#f2f6fa');
  for (let w = 0; w < 4; w++) { fr(166 + w * 84, -188, 18, 376, '#0a0c1080'); fr(172 + w * 84, -192, 5, 384, '#aeb9c4'); }
  for (let i = 0; i < 80; i++) fr(85 + rnd() * 580, (rnd() + rnd() - 1) * 135, 55 + rnd() * 190, 5, '#080a0d38');
  q.restore();
  q.translate(1863, 460); q.rotate(1.57);
  q.font = 'bold 175px Consolas,monospace'; q.textAlign = 'center'; q.textBaseline = 'middle';
  q.fillStyle = hos ? '#ec4c3a' : '#f5f9fc'; q.fillText(label, 0, 0);
  return mkTex(c, 0, 1);
}

function buildDeckAndFxMaps() {
  const rnd = prng(77321), S = 512, h = new Float32Array(S * S);
  const rc = fillImg(S, (x, y, d, p) => {
    const a = x / 81.5, b = y / 81.5, g = (rnd() - 0.5) * 0.36;
    const m = sin(a * 2 + b) * 0.035 + cos(a * 3 - b * 2) * 0.025;
    h[y * S + x] = m + g; d[p] = d[p + 1] = d[p + 2] = cl((0.84 - m * 0.35 + g * 0.24) * 255);
  });
  const deckNormal = mkTex(bakeSobel(h, S, 0.72), 1, 0), deckRoughness = mkTex(rc, 1, 0);
  deckNormal.repeat.set(8, 4); deckRoughness.repeat.set(8, 4);
  const mkG = (st) => {
    const [c, q] = mkC(256, 256), g = q.createRadialGradient(128, 128, 2, 128, 128, 126);
    st.forEach(([k, v]) => g.addColorStop(k, v)); q.fillStyle = g; q.fillRect(0, 0, 256, 256); return mkTex(c, 0, 1);
  };
  const flare = mkG([[0, '#fff'], [0.24, '#fff2d0dc'], [0.6, '#ffac5038'], [1, '#ff601000']]);
  const rk = fillImg(256, (x, y, d, p) => {
    const a = x / 40.7, b = y / 40.7, cr = abs(sin(a * 5 + sin(b * 4) * 1.9)) < 0.05 ? -26 : 0;
    const st = sin(b * 5) * 14 + cos(b * 13) * 7 + sin(a * 4 + b * 2) * 9 + (rnd() - 0.5) * 22 + cr;
    const lc = sin(a * 2 + b * 3) * cos(a * 3 - b * 2) > 0.42 ? 14 : 0;
    d[p] = cl(56 + st - lc * 0.7); d[p + 1] = cl(54 + st * 0.9 + lc); d[p + 2] = cl(50 + st * 0.75 - lc * 0.8);
  });
  return { deckNormal, deckRoughness, smokeSprite: mkG([[0, '#ffffffa8'], [0.5, '#e8eef552'], [1, '#c8d2de00']]), flareSprite: flare, softGlow: flare, cliffRock: mkTex(rk) };
}

export function createNavalTextures() {
  return { ...buildAircraftTriMaps(), friendlyDeck: buildCarrierDeck('09', 0), enemyDeck: buildCarrierDeck('77', 1), ...buildDeckAndFxMaps() };
}
