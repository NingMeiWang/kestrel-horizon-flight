// Procedural offline PBR-style WebGL2 detail textures baked onto Canvas2D at startup.
// Zero external image requests — deterministic PRNG ensures byte-identical visual output.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uploadCanvasTexture(gl, canvas, repeat = true) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

// 1. Alpine Terrain Micro-Detail Texture (512x512): crisp granite fracture grain, pine canopy speckles, snow streaks.
function buildTerrainDetailCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(104729);

  // Neutral mid-grey base so multiplying preserves exact biome hue while injecting crisp relief!
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  // Multi-scale mineral/foliage blotches (wrapped for seamless tiling)
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 22;
    const v = Math.floor(155 + (rand() - 0.5) * 95);
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Sharp rocky fracture lines & wind-swept scree ridges
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 44;
    const ang = (rand() - 0.5) * 0.75;
    const dark = rand() > 0.42;
    ctx.strokeStyle = dark ? 'rgba(65,70,78,0.22)' : 'rgba(245,248,252,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Fine high-frequency mineral grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const jitter = (rand() - 0.5) * 26;
    d[i] = Math.max(0, Math.min(255, d[i] + jitter));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + jitter));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + jitter));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 2. Tactical Fighter Airframe Skin Texture (512x512): crisp stealth panel seams, rivets, gunmetal wear.
function buildAircraftPanelCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(42197);

  ctx.fillStyle = '#d4d8de';
  ctx.fillRect(0, 0, size, size);

  // Subtle tactical stealth tonal panels (low-vis splinter/block variation)
  const cells = 8;
  const step = size / cells;
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const shade = Math.floor(196 + (rand() - 0.5) * 32);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctx.fillRect(gx * step, gy * step, step, step);
    }
  }

  // Subtle brushed-aluminum airframe streaks along airflow direction
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 64;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(25,32,44,0.06)';
    ctx.fillRect(x, y, 1.5, len);
  }

  // Crisp recessed aircraft panel seam lines & specular highlight bevels
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.strokeStyle = 'rgba(30,38,48,0.44)';
    ctx.beginPath();
    ctx.moveTo(p, 0); ctx.lineTo(p, size);
    ctx.moveTo(0, p); ctx.lineTo(size, p);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245,250,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(p + 1.5, 0); ctx.lineTo(p + 1.5, size);
    ctx.moveTo(0, p + 1.5); ctx.lineTo(size, p + 1.5);
    ctx.stroke();
  }

  // Maintenance access hatches & inspection rivets
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const bx = gx * step;
      const by = gy * step;
      ctx.fillStyle = 'rgba(36,44,54,0.38)';
      for (let r = 8; r < step; r += 12) {
        ctx.fillRect(bx + r, by + 4, 2, 2);
        ctx.fillRect(bx + 4, by + r, 2, 2);
      }
      if ((gx + gy) % 3 === 0) {
        ctx.strokeStyle = 'rgba(34,42,52,0.42)';
        ctx.strokeRect(bx + 14, by + 16, step - 28, step - 32);
      }
    }
  }
  return c;
}

// 3. Weathered Runway & Carrier Non-Skid Deck Texture (512x512): asphalt grit, rubber skid marks, joints.
function buildRunwayDeckCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(88317);

  ctx.fillStyle = '#c4c7cc';
  ctx.fillRect(0, 0, size, size);

  // Coarse asphalt mineral aggregate
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 48;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Longitudinal tire rubber touchdown streaks & weathered center wear
  for (let i = 0; i < 65; i++) {
    const x = size * (0.28 + rand() * 0.44);
    const y = rand() * size;
    const w = 2 + rand() * 7;
    const h = 45 + rand() * 160;
    ctx.fillStyle = `rgba(22,24,28,${0.08 + rand() * 0.14})`;
    ctx.fillRect(x, y, w, h);
  }

  // Concrete/asphalt expansion slab seams
  ctx.strokeStyle = 'rgba(28,32,36,0.34)';
  ctx.lineWidth = 1.6;
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  return c;
}

export function createProceduralTextures(gl) {
  return {
    terrain: uploadCanvasTexture(gl, buildTerrainDetailCanvas(512), true),
    aircraft: uploadCanvasTexture(gl, buildAircraftPanelCanvas(512), true),
    runway: uploadCanvasTexture(gl, buildRunwayDeckCanvas(512), true),
  };
}
