// Procedural offline Three.js PBR textures baked onto Canvas2D at startup (zero external assets!).

import * as THREE from '../vendor/three.module.min.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(canvas, repeat = true, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 1. Tactical Fighter Metallic Panel & Rivet Skin Texture (512x512)
function buildAircraftSkinCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(42197);

  ctx.fillStyle = '#d8dce2';
  ctx.fillRect(0, 0, size, size);

  const cells = 8;
  const step = size / cells;
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const shade = Math.floor(204 + (rand() - 0.5) * 28);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctx.fillRect(gx * step, gy * step, step, step);
    }
  }

  // Airflow metallic grain streaks
  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 68;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.065)' : 'rgba(22,28,38,0.065)';
    ctx.fillRect(x, y, 1.4, len);
  }

  // Recessed stealth panel seams & highlight bevels
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.strokeStyle = 'rgba(24,32,42,0.46)';
    ctx.beginPath();
    ctx.moveTo(p, 0); ctx.lineTo(p, size);
    ctx.moveTo(0, p); ctx.lineTo(size, p);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250,252,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(p + 1.5, 0); ctx.lineTo(p + 1.5, size);
    ctx.moveTo(0, p + 1.5); ctx.lineTo(size, p + 1.5);
    ctx.stroke();
  }

  // Rivets & access panels
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const bx = gx * step;
      const by = gy * step;
      ctx.fillStyle = 'rgba(28,36,46,0.38)';
      for (let r = 8; r < step; r += 12) {
        ctx.fillRect(bx + r, by + 4, 2, 2);
        ctx.fillRect(bx + 4, by + r, 2, 2);
      }
      if ((gx + gy) % 3 === 0) {
        ctx.strokeStyle = 'rgba(30,38,48,0.42)';
        ctx.strokeRect(bx + 14, by + 16, step - 28, step - 32);
      }
    }
  }
  return c;
}

// 2. High-Resolution Aircraft Carrier Flight Deck Texture (1024x512 — non-skid grit, markings, wires, skid marks!)
function buildCarrierDeckCanvas(label = '09', hostile = false) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rand = mulberry32(hostile ? 91233 : 66109);

  // Dark weathered marine non-skid asphalt deck
  ctx.fillStyle = hostile ? '#23262d' : '#262b32';
  ctx.fillRect(0, 0, W, H);

  // Fine gritty aggregate speckle
  for (let i = 0; i < 6500; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = Math.floor(32 + rand() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.34)`;
    ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 2);
  }

  // Heavy rubber tire touchdown skid marks near aft arresting zone!
  for (let i = 0; i < 85; i++) {
    const x = 90 + rand() * 360;
    const y = H * (0.28 + rand() * 0.42);
    const len = 35 + rand() * 145;
    ctx.fillStyle = `rgba(10,12,15,${0.12 + rand() * 0.16})`;
    ctx.fillRect(x, y, len, 3 + rand() * 5);
  }

  // Deck perimeter yellow-red foul lines
  ctx.strokeStyle = hostile ? '#e24432' : '#f2be22';
  ctx.lineWidth = 7;
  ctx.strokeRect(18, 22, W - 36, H - 44);

  // Centerline dashed white-amber runway stripe along angled landing lane
  ctx.strokeStyle = '#f2f5f7';
  ctx.lineWidth = 7;
  ctx.setLineDash([42, 26]);
  ctx.beginPath();
  ctx.moveTo(45, H * 0.47);
  ctx.lineTo(W - 48, H * 0.47);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer landing lane white stripes
  ctx.strokeStyle = 'rgba(240,245,248,0.82)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(35, H * 0.22); ctx.lineTo(W - 42, H * 0.22);
  ctx.moveTo(35, H * 0.72); ctx.lineTo(W - 42, H * 0.72);
  ctx.stroke();

  // Twin forward catapult shuttle tracks
  ctx.strokeStyle = '#6e7884';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W * 0.54, H * 0.34); ctx.lineTo(W - 34, H * 0.34);
  ctx.moveTo(W * 0.54, H * 0.58); ctx.lineTo(W - 34, H * 0.58);
  ctx.stroke();

  // Four steel arresting cables across landing zone
  for (let w = 0; w < 4; w++) {
    const wx = 120 + w * 46;
    ctx.strokeStyle = '#a8b3be';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx, H * 0.16);
    ctx.lineTo(wx, H * 0.78);
    ctx.stroke();
  }

  // Crisp bow hull numeral ('09' or '77')
  ctx.save();
  ctx.translate(W - 118, H * 0.47);
  ctx.rotate(Math.PI * 0.5);
  ctx.fillStyle = hostile ? 'rgba(240, 86, 68, 0.90)' : 'rgba(244, 248, 250, 0.92)';
  ctx.font = 'bold 88px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  ctx.restore();

  // Stern yellow-black hazard bar
  ctx.fillStyle = hostile ? '#d63e2e' : '#f2be22';
  for (let y = 26; y < H - 26; y += 28) {
    ctx.fillRect(18, y, 16, 15);
  }

  return c;
}

// 3. Soft Volumetric Smoke / Flak Cloud Sprite Texture (128x128)
function buildSmokeSpriteCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(31415);

  const cx = size * 0.5, cy = size * 0.5;
  for (let i = 0; i < 18; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = rand() * size * 0.20;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const r = size * (0.20 + rand() * 0.22);
    const g = ctx.createRadialGradient(px, py, r * 0.08, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.55, 'rgba(235,235,240,0.18)');
    g.addColorStop(1, 'rgba(200,200,210,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

// 4. Radial Optical Bloom / Explosion / Light Flare Texture (128x128)
function buildFlareSpriteCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const g = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.22, 'rgba(255,244,210,0.85)');
  g.addColorStop(0.55, 'rgba(255,165,65,0.28)');
  g.addColorStop(1.0, 'rgba(255,120,20,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function createNavalTextures() {
  return {
    aircraftSkin: makeCanvasTex(buildAircraftSkinCanvas(512), true, true),
    friendlyDeck: makeCanvasTex(buildCarrierDeckCanvas('09', false), false, true),
    enemyDeck: makeCanvasTex(buildCarrierDeckCanvas('77', true), false, true),
    smokeSprite: makeCanvasTex(buildSmokeSpriteCanvas(128), false, true),
    flareSprite: makeCanvasTex(buildFlareSpriteCanvas(128), false, true),
  };
}
