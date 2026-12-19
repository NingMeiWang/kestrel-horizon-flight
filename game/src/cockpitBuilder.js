// AAA 3D Naval Fighter Cockpit Builder & Live Canvas2D Avionics Updater (Kestrel Horizon V4)
// Rigorously calibrated to pilot eye [0, 1.07, -2.30] looking down -Z (fov ~ 62 deg, 16:9, near = 0.22..0.25).
// Features curved riveted canopy bow arch, grab handles, rearview mirror, 3-lamp AoA indexer,
// chamfered hexagonal emerald HUD combiner glass + collimator projector, curved anti-glare coaming,
// backlit Up-Front Controller (UFC), dual recessed 3D MFDs with 20 physical OSB buttons each,
// hazard-striped ejection/jettison handles, and right-sill standby attitude indicator.

import * as THREE from '../vendor/three.module.min.js';
import {
  ENEMY_CARRIER,
  ENEMY_ESCORTS,
  FRIENDLY_CARRIER,
  FRIENDLY_ESCORTS,
} from './config.js';
import { clamp, degToRad } from './math3d.js';

function makeHazardStripeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#e5b31a';
  ctx.beginPath();
  for (let i = -128; i < 256; i += 28) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 14, 0);
    ctx.lineTo(i - 114, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
  }
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDisplayCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { canvas, ctx, tex };
}

function buildArchPoint(thetaRad, rx, ry, cx, cy, zCrown, zSideDrop) {
  const c = Math.cos(thetaRad);
  const s = Math.sin(thetaRad);
  const x = cx + c * rx;
  const y = cy + s * ry;
  const sideFactor = Math.abs(c);
  const z = zCrown + sideFactor * sideFactor * zSideDrop;
  return new THREE.Vector3(x, y, z);
}

function addBeveledBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function addKnob(parent, radius, height, bodyMat, capMat, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, height, 12), bodyMat);
  stem.rotation.x = Math.PI * 0.5;
  g.add(stem);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78, radius * 0.85, height * 0.35, 12), capMat);
  cap.rotation.x = Math.PI * 0.5;
  cap.position.z = height * 0.45;
  g.add(cap);
  const tick = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.18, radius * 0.65, 0.002),
    new THREE.MeshBasicMaterial({ color: 0x9ef5b8 }),
  );
  tick.position.set(0, radius * 0.25, height * 0.65);
  g.add(tick);
  parent.add(g);
  return g;
}

function buildGrabHandle(p0, p1, bowOffset, radius, mat, bracketMat) {
  const group = new THREE.Group();
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5).add(bowOffset);
  const q1 = new THREE.Vector3().lerpVectors(p0, mid, 0.58);
  const q2 = new THREE.Vector3().lerpVectors(p1, mid, 0.58);
  const curve = new THREE.CatmullRomCurve3([p0, q1, mid, q2, p1]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), mat);
  group.add(tube);

  for (const endPt of [p0, p1]) {
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.9, radius * 2.1, radius * 2.4, 8), bracketMat);
    boss.position.copy(endPt);
    boss.rotation.x = Math.PI * 0.5;
    group.add(boss);
  }
  return group;
}

function buildMfdAssembly(screenTex, bezelMat, darkMat, buttonMat, knobMat, labelMat) {
  const g = new THREE.Group();
  const outerW = 0.168;
  const outerH = 0.158;
  const scrW = 0.124;
  const scrH = 0.118;

  // Chamfered octagonal outer bezel frame
  const bezelShape = new THREE.Shape();
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  const ch = 0.014;
  bezelShape.moveTo(-hw + ch, -hh);
  bezelShape.lineTo(hw - ch, -hh);
  bezelShape.lineTo(hw, -hh + ch);
  bezelShape.lineTo(hw, hh - ch);
  bezelShape.lineTo(hw - ch, hh);
  bezelShape.lineTo(-hw + ch, hh);
  bezelShape.lineTo(-hw, hh - ch);
  bezelShape.lineTo(-hw, -hh + ch);
  bezelShape.closePath();

  // Inner cutout hole for recessed display screen
  const hole = new THREE.Path();
  const ihw = scrW * 0.5 + 0.002;
  const ihh = scrH * 0.5 + 0.002;
  hole.moveTo(-ihw, -ihh);
  hole.lineTo(ihw, -ihh);
  hole.lineTo(ihw, ihh);
  hole.lineTo(-ihw, ihh);
  hole.closePath();
  bezelShape.holes.push(hole);

  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  bezelGeo.translate(0, 0, -0.004);
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  g.add(bezelMesh);

  // Solid recessed backing plate + glowing CRT screen
  const back = new THREE.Mesh(new THREE.BoxGeometry(outerW - 0.008, outerH - 0.008, 0.012), darkMat);
  back.position.z = -0.009;
  g.add(back);

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0c1b12,
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 1.18,
    roughness: 0.20,
    metalness: 0.14,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(scrW, scrH), screenMat);
  screenMesh.position.z = 0.001;
  g.add(screenMesh);

  // Subtle dark-tinted specular CRT glass pane slightly ahead of screen
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(scrW + 0.003, scrH + 0.003),
    new THREE.MeshStandardMaterial({
      color: 0x183828,
      metalness: 0.85,
      roughness: 0.08,
      transparent: true,
      opacity: 0.10,
      depthWrite: false,
    }),
  );
  glassPane.position.z = 0.004;
  g.add(glassPane);

  // 20 Physical 3D Option Select Buttons (OSBs): 5 top, 5 bottom, 5 left, 5 right
  const btnGeoH = new THREE.BoxGeometry(0.0115, 0.0075, 0.0065);
  const btnGeoV = new THREE.BoxGeometry(0.0075, 0.0115, 0.0065);
  const ledStripH = new THREE.BoxGeometry(0.0075, 0.0014, 0.001);
  const ledStripV = new THREE.BoxGeometry(0.0014, 0.0075, 0.001);

  for (let i = 0; i < 5; i++) {
    const t = (i - 2) * 0.0225;
    // Top row
    const bTop = new THREE.Mesh(btnGeoH, buttonMat);
    bTop.position.set(t, hh - 0.0105, 0.012);
    g.add(bTop);
    const lTop = new THREE.Mesh(ledStripH, labelMat);
    lTop.position.set(t, hh - 0.0105, 0.0156);
    g.add(lTop);

    // Bottom row
    const bBot = new THREE.Mesh(btnGeoH, buttonMat);
    bBot.position.set(t, -hh + 0.0105, 0.012);
    g.add(bBot);
    const lBot = new THREE.Mesh(ledStripH, labelMat);
    lBot.position.set(t, -hh + 0.0105, 0.0156);
    g.add(lBot);

    const ty = (i - 2) * 0.0215;
    // Left column
    const bL = new THREE.Mesh(btnGeoV, buttonMat);
    bL.position.set(-hw + 0.0105, ty, 0.012);
    g.add(bL);
    const lL = new THREE.Mesh(ledStripV, labelMat);
    lL.position.set(-hw + 0.0105, ty, 0.0156);
    g.add(lL);

    // Right column
    const bR = new THREE.Mesh(btnGeoV, buttonMat);
    bR.position.set(hw - 0.0105, ty, 0.012);
    g.add(bR);
    const lR = new THREE.Mesh(ledStripV, labelMat);
    lR.position.set(hw - 0.0105, ty, 0.0156);
    g.add(lR);
  }

  // 4 Corner rotary brightness / contrast / gain knobs
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      addKnob(g, 0.0058, 0.008, darkMat, knobMat, sx * (hw - 0.011), sy * (hh - 0.011), 0.012);
    }
  }

  return g;
}

// --- Live Canvas2D Avionics Drawing Functions ---

function drawLeftMfdRadar(ctx, W, H, ac, combat, timeSec) {
  ctx.fillStyle = '#03110a';
  ctx.fillRect(0, 0, W, H);

  // Subtle CRT scanline texture
  ctx.fillStyle = 'rgba(40, 255, 130, 0.035)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  const cx = W * 0.5;
  const cy = H * 0.55;
  const maxR = W * 0.34;
  const rangeM = 4600; // ~2.5 NM

  // Radar tactical grid & concentric range rings
  ctx.strokeStyle = 'rgba(56, 255, 128, 0.28)';
  ctx.lineWidth = 1.1;
  for (let r = 1; r <= 3; r++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (maxR * r) / 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - maxR, cy);
  ctx.lineTo(cx + maxR, cy);
  ctx.moveTo(cx, cy - maxR);
  ctx.lineTo(cx, cy + maxR);
  ctx.stroke();

  // Rotating phosphor sweep sector
  const sweepAng = ((timeSec * 1.45) % (Math.PI * 2)) - Math.PI * 0.5;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, maxR, sweepAng - 0.45, sweepAng);
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 255, 128, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 255, 168, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepAng) * maxR, cy + Math.sin(sweepAng) * maxR);
  ctx.stroke();
  ctx.restore();

  // Heading-up coordinate projection helper
  const hdgRad = degToRad(ac?.hdgDeg ?? 90);
  const sinH = Math.sin(hdgRad);
  const cosH = Math.cos(hdgRad);
  const px = ac?.pos?.[0] ?? -550;
  const pz = ac?.pos?.[2] ?? 0;

  const projectBlip = (wx, wz) => {
    const dx = wx - px;
    const dz = wz - pz;
    // Forward vector is (sinH, -cosH), Right vector is (cosH, sinH)
    const fwd = dx * sinH - dz * cosH;
    const right = dx * cosH + dz * sinH;
    const sx = cx + clamp(right / rangeM, -1.05, 1.05) * maxR;
    const sy = cy - clamp(fwd / rangeM, -1.05, 1.05) * maxR;
    return { sx, sy, inRange: Math.hypot(dx, dz) <= rangeM * 1.1 };
  };

  // Friendly Carrier CVN-09 angled-deck icon + approach centerline
  const cvn = projectBlip(FRIENDLY_CARRIER.x, FRIENDLY_CARRIER.z);
  if (cvn.inRange) {
    ctx.save();
    ctx.translate(cvn.sx, cvn.sy);
    ctx.rotate(degToRad(FRIENDLY_CARRIER.headingDeg - (ac?.hdgDeg ?? 90)));
    ctx.strokeStyle = '#48ff98';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-4, -10, 8, 20);
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, 42);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = '#5effa8';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CVN09', cvn.sx + 7, cvn.sy + 3);
  }

  // Friendly escorts
  ctx.fillStyle = '#4ff4ff';
  for (const esc of FRIENDLY_ESCORTS) {
    const b = projectBlip(esc.x, esc.z);
    if (!b.inRange) continue;
    ctx.fillRect(b.sx - 2.5, b.sy - 2.5, 5, 5);
  }

  // Hostile ships & fighters
  const lockedId = combat?.lockedTarget?.id ?? null;
  if (combat?.enemyShips) {
    for (const s of combat.enemyShips) {
      if (!s.alive) continue;
      const b = projectBlip(s.pos[0], s.pos[2]);
      if (!b.inRange) continue;
      ctx.fillStyle = s.id === lockedId ? '#ff3848' : '#ffb020';
      ctx.fillRect(b.sx - 3.5, b.sy - 3.5, 7, 7);
      if (s.id === lockedId) {
        ctx.strokeStyle = '#ff3848';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(b.sx - 7, b.sy - 7, 14, 14);
      }
    }
  } else {
    for (const s of [ENEMY_CARRIER, ...ENEMY_ESCORTS]) {
      const b = projectBlip(s.x, s.z);
      if (!b.inRange) continue;
      ctx.fillStyle = '#ffb020';
      ctx.fillRect(b.sx - 3, b.sy - 3, 6, 6);
    }
  }

  if (combat?.enemyFighters) {
    for (const f of combat.enemyFighters) {
      if (!f.alive) continue;
      const b = projectBlip(f.pos[0], f.pos[2]);
      if (!b.inRange) continue;
      ctx.strokeStyle = f.id === lockedId ? '#ff3044' : '#ff8c38';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(b.sx, b.sy - 5);
      ctx.lineTo(b.sx + 5, b.sy);
      ctx.lineTo(b.sx, b.sy + 5);
      ctx.lineTo(b.sx - 5, b.sy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Ownship fighter chevron at radar center
  ctx.strokeStyle = '#b4ffd0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx, cy + 7);
  ctx.moveTo(cx - 7, cy + 1);
  ctx.lineTo(cx + 7, cy + 1);
  ctx.moveTo(cx - 4, cy + 6);
  ctx.lineTo(cx + 4, cy + 6);
  ctx.stroke();

  // Crisp OSB menu labels around all 4 edges
  ctx.fillStyle = '#48ff92';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textBaseline = 'middle';
  const topLabels = ['RDR', 'TWS', '2.5NM', 'DECL', 'WPN'];
  const botLabels = ['HSI', 'TAC', 'MAP', 'IFF', 'BIT'];
  for (let i = 0; i < 5; i++) {
    const x = 32 + i * 48;
    ctx.textAlign = 'center';
    ctx.fillText(topLabels[i], x, 13);
    ctx.fillText(botLabels[i], x, H - 12);
  }

  // Side OSB tags & live heading readout
  ctx.font = 'bold 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('A/A', 6, 56);
  ctx.fillText('A/G', 6, 102);
  ctx.fillText('D/L', 6, 150);
  ctx.fillText('NRM', 6, 198);

  const hdgStr = String(Math.round(ac?.hdgDeg ?? 90)).padStart(3, '0');
  ctx.textAlign = 'right';
  ctx.fillText(`H${hdgStr}`, W - 6, 56);
  ctx.fillText('RNG', W - 6, 102);
  ctx.fillText('EXP', W - 6, 150);
  ctx.fillText('MENU', W - 6, 198);

  // Outer emerald hairline frame
  ctx.strokeStyle = 'rgba(60, 255, 136, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);
}

function drawRightMfdFlight(ctx, W, H, ac, mission) {
  ctx.fillStyle = '#03110a';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(40, 255, 130, 0.035)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  // Upper-center ADI / Carrier Glideslope Ball display
  const adiCx = W * 0.50;
  const adiCy = H * 0.44;
  const adiR = 62;

  ctx.save();
  ctx.beginPath();
  ctx.arc(adiCx, adiCy, adiR, 0, Math.PI * 2);
  ctx.clip();

  const pitchDeg = ac?.pitchDeg ?? -3.2;
  const rollDeg = ac?.rollDeg ?? 0;

  ctx.translate(adiCx, adiCy);
  ctx.rotate(degToRad(-rollDeg));

  // Subtle sky / sea horizon fill inside ADI
  const pitchOffset = clamp(pitchDeg * 3.2, -52, 52);
  ctx.fillStyle = 'rgba(30, 120, 72, 0.14)';
  ctx.fillRect(-80, -80, 160, 80 + pitchOffset);
  ctx.fillStyle = 'rgba(10, 48, 28, 0.34)';
  ctx.fillRect(-80, pitchOffset, 160, 100);

  // Artificial horizon & pitch bars
  ctx.strokeStyle = '#48ff94';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-58, pitchOffset);
  ctx.lineTo(58, pitchOffset);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchOffset - deg * 3.2;
    const hw = deg % 20 === 0 ? 24 : 16;
    if (deg < 0) ctx.setLineDash([4, 3]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(-hw, py);
    ctx.lineTo(-6, py);
    ctx.moveTo(6, py);
    ctx.lineTo(hw, py);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // ADI circular bezel + ILS glideslope crosshairs
  ctx.strokeStyle = 'rgba(64, 255, 138, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(adiCx, adiCy, adiR, 0, Math.PI * 2);
  ctx.stroke();

  // Fixed miniature aircraft wings reticle
  ctx.strokeStyle = '#c2ffd8';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(adiCx - 22, adiCy);
  ctx.lineTo(adiCx - 7, adiCy);
  ctx.lineTo(adiCx, adiCy + 6);
  ctx.lineTo(adiCx + 7, adiCy);
  ctx.lineTo(adiCx + 22, adiCy);
  ctx.stroke();

  // IFLOLS Carrier Glideslope Ball indicator on right side of ADI
  const ballX = adiCx + adiR + 18;
  const ballTop = adiCy - 38;
  const ballH = 76;
  ctx.strokeStyle = 'rgba(64, 255, 138, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(ballX - 7, ballTop, 14, ballH);
  // Green horizontal datum arms
  ctx.strokeStyle = '#3cff88';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(ballX - 14, adiCy);
  ctx.lineTo(ballX - 8, adiCy);
  ctx.moveTo(ballX + 8, adiCy);
  ctx.lineTo(ballX + 14, adiCy);
  ctx.stroke();
  // Live glideslope ball position
  const altAbove = Math.max(0, (ac?.pos?.[1] ?? 52) - FRIENDLY_CARRIER.elevation);
  const distFromWire = Math.max(25, -(ac?.pos?.[0] ?? -600) - 82);
  const glideDeg = (Math.atan2(altAbove, distFromWire) * 180) / Math.PI;
  const ballNorm = clamp((glideDeg - 3.2) / 1.4, -1, 1);
  const ballY = adiCy - ballNorm * 30;
  ctx.fillStyle = Math.abs(ballNorm) < 0.35 ? '#ffb820' : ballNorm < -0.55 ? '#ff3440' : '#48ff94';
  ctx.beginPath();
  ctx.arc(ballX, ballY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Twin Engine N1 & Fuel vertical bar gauges on left side
  const throttle = ac?.throttle ?? 0.46;
  const n1Pct = Math.round(clamp(throttle * 95 + 8, 12, 118));
  const fuelPct = Math.round(clamp(ac?.fuel ?? 54, 0, 100));
  const drawVertGauge = (gx, label, pct, warnLow = false) => {
    const gy = adiCy - 38;
    const gh = 76;
    ctx.strokeStyle = 'rgba(64, 255, 138, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(gx, gy, 10, gh);
    const fillH = clamp(pct / 100, 0, 1) * (gh - 2);
    ctx.fillStyle = warnLow && pct < 20 ? '#ff3b30' : pct > 100 ? '#ffb020' : '#3cff88';
    ctx.fillRect(gx + 1, gy + gh - 1 - fillH, 8, fillH);
    ctx.fillStyle = '#5effa8';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, gx + 5, gy + gh + 10);
  };
  drawVertGauge(18, 'L', n1Pct);
  drawVertGauge(34, 'R', n1Pct);
  drawVertGauge(50, 'FL', fuelPct, true);

  // Lower Status Strip (GEAR / HOOK / FLP / N1 / EGT / G)
  const gearTxt = ac?.gearDown ? 'GEAR DN' : 'GEAR UP';
  const flpTxt = ac?.flaps === 2 ? 'FLP FULL' : ac?.flaps === 1 ? 'FLP HALF' : 'FLP AUTO';
  const hookTxt = ac?.gearDown || mission?.def?.id === 'carrier-recovery' ? 'HOOK DN' : 'HOOK UP';
  const gTxt = `${(ac?.gLoad ?? 1.0).toFixed(1)}G`;
  const egt = Math.round(480 + clamp(throttle, 0, 1.2) * 340);

  ctx.fillStyle = '#48ff94';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(gearTxt, 14, H - 52);
  ctx.fillText(hookTxt, 14, H - 36);
  ctx.textAlign = 'center';
  ctx.fillText(flpTxt, W * 0.52, H - 52);
  ctx.fillText(`N1 ${n1Pct}%  EGT ${egt}`, W * 0.54, H - 36);
  ctx.textAlign = 'right';
  ctx.fillText(`FUEL ${fuelPct}%`, W - 14, H - 52);
  ctx.fillText(gTxt, W - 14, H - 36);

  // Top & Bottom OSB menu labels
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textBaseline = 'middle';
  const topLabels = ['FCS', 'ENG', 'ACL', 'CHK', 'HUD'];
  const botLabels = ['NAV', 'ILS', 'FUEL', 'HOOK', 'LDG'];
  for (let i = 0; i < 5; i++) {
    const x = 32 + i * 48;
    ctx.textAlign = 'center';
    ctx.fillText(topLabels[i], x, 13);
    ctx.fillText(botLabels[i], x, H - 12);
  }

  ctx.strokeStyle = 'rgba(60, 255, 136, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);
}

function drawUfcDisplay(ctx, W, H, ac) {
  ctx.fillStyle = '#070b0d';
  ctx.fillRect(0, 0, W, H);

  const ias = Math.round(ac?.iasKt ?? 142);
  const ralt = Math.round(ac?.aglFt ?? 177);
  const baro = Math.round(ac?.altFt ?? 177);
  const hdg = String(Math.round(ac?.hdgDeg ?? 90)).padStart(3, '0');

  const rows = [
    { y: 12, h: 40, label: 'SCRATCHPAD', val: `ILS 09   ${ias}KT` },
    { y: 64, h: 38, label: 'OPT 1 · COMM1', val: '254.000  PRI' },
    { y: 112, h: 38, label: 'OPT 2 · TACAN', val: '09X  CVN-09' },
    { y: 160, h: 38, label: 'OPT 3 · RALT', val: `R ${String(ralt).padStart(4, '0')} FT` },
    { y: 208, h: 38, label: 'OPT 4 · BARO', val: `B ${String(baro).padStart(4, '0')} H${hdg}` },
  ];

  for (const r of rows) {
    // Dark emerald recessed LCD cell
    ctx.fillStyle = '#041a0e';
    ctx.fillRect(10, r.y, W - 20, r.h);
    ctx.strokeStyle = 'rgba(56, 255, 132, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(10, r.y, W - 20, r.h);

    ctx.fillStyle = 'rgba(92, 255, 160, 0.60)';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(r.label, 16, r.y + 4);

    ctx.fillStyle = '#52ff98';
    ctx.font = 'bold 21px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(r.val, 16, r.y + r.h - 4);
  }
}

function drawStandbyAdi(ctx, W, H, ac) {
  ctx.fillStyle = '#04100a';
  ctx.fillRect(0, 0, W, H);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const r = W * 0.44;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const pitch = clamp((ac?.pitchDeg ?? -3.2) * 2.2, -32, 32);
  ctx.translate(cx, cy);
  ctx.rotate(degToRad(-(ac?.rollDeg ?? 0)));

  ctx.fillStyle = '#0b2c1a';
  ctx.fillRect(-r, -r, r * 2, r + pitch);
  ctx.fillStyle = '#05150c';
  ctx.fillRect(-r, pitch, r * 2, r * 2);

  ctx.strokeStyle = '#48ff94';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitch);
  ctx.lineTo(r, pitch);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  for (const d of [-10, 10]) {
    const y = pitch - d * 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, y);
    ctx.lineTo(14, y);
    ctx.stroke();
  }
  ctx.restore();

  // Fixed miniature wings
  ctx.strokeStyle = '#ffd040';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy);
  ctx.lineTo(cx - 6, cy);
  ctx.moveTo(cx + 6, cy);
  ctx.lineTo(cx + 20, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd040';
  ctx.fill();

  ctx.strokeStyle = '#48ff94';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function buildCockpitGroup(textures) {
  const root = new THREE.Group();

  const skinMap = textures?.aircraftSkin || null;
  const normMap = textures?.aircraftNormal || null;
  const roughMap = textures?.aircraftRoughness || null;

  // Weathered tactile military gunmetal cockpit PBR materials catching dusk light cleanly
  const bowMetalMat = new THREE.MeshStandardMaterial({
    color: 0x343c48,
    map: skinMap,
    normalMap: normMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: roughMap,
    metalness: 0.48,
    roughness: 0.46,
  });
  const flangeMat = new THREE.MeshStandardMaterial({
    color: 0x444e5c,
    map: skinMap,
    normalMap: normMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    metalness: 0.56,
    roughness: 0.40,
  });
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8b8,
    metalness: 0.84,
    roughness: 0.24,
  });
  const coamingMat = new THREE.MeshStandardMaterial({
    color: 0x242a32,
    normalMap: normMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: roughMap,
    metalness: 0.26,
    roughness: 0.68,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    metalness: 0.44,
    roughness: 0.50,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x363f4b,
    metalness: 0.54,
    roughness: 0.42,
  });
  const buttonMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    metalness: 0.34,
    roughness: 0.54,
  });
  const knobCapMat = new THREE.MeshStandardMaterial({
    color: 0x6a7888,
    metalness: 0.78,
    roughness: 0.26,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x323a44,
    metalness: 0.52,
    roughness: 0.42,
  });
  const osbLabelMat = new THREE.MeshBasicMaterial({ color: 0x38d878 });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: makeHazardStripeTexture(),
    metalness: 0.25,
    roughness: 0.55,
  });

  // =========================================================================
  // 1. CURVED RIVETED HEAVY CANOPY BOW ARCH (Framed to Reference Image 2!)
  // Pilot eye [0, 1.07, -2.30], fov=62 deg, 16:9:
  // Crown at y=1.385, z=-2.86 -> y_ndc = +0.936 (frames top ~8%, open sky in corners!)
  // =========================================================================
  const archCenterY = 0.90;
  const outerPts = [];
  const innerPts = [];
  const rivetPts = [];
  const samples = 28;
  const startDeg = -28;
  const endDeg = 208;

  for (let i = 0; i <= samples; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / samples;
    const th = degToRad(deg);
    outerPts.push(buildArchPoint(th, 0.530, 0.486, 0, archCenterY, -2.865, 0.085));
    innerPts.push(buildArchPoint(th, 0.502, 0.460, 0, archCenterY, -2.852, 0.080));
    rivetPts.push(buildArchPoint(th, 0.514, 0.471, 0, archCenterY, -2.842, 0.080));
  }

  const outerCurve = new THREE.CatmullRomCurve3(outerPts);
  const innerCurve = new THREE.CatmullRomCurve3(innerPts);
  const rivetCurve = new THREE.CatmullRomCurve3(rivetPts);

  const mainArch = new THREE.Mesh(
    new THREE.TubeGeometry(outerCurve, 64, 0.025, 12, false),
    bowMetalMat,
  );
  root.add(mainArch);

  const innerFlange = new THREE.Mesh(
    new THREE.TubeGeometry(innerCurve, 64, 0.0155, 10, false),
    flangeMat,
  );
  root.add(innerFlange);

  // Outer canopy rubber seal gasket backing
  const sealPts = [];
  for (let i = 0; i <= samples; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / samples;
    sealPts.push(buildArchPoint(degToRad(deg), 0.556, 0.510, 0, archCenterY, -2.875, 0.088));
  }
  const outerSeal = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sealPts), 48, 0.014, 8, false),
    coamingMat,
  );
  root.add(outerSeal);

  // 32 Raised 3D Metallic Rivet Studs lining the canopy flange
  const rivetGeo = new THREE.CylinderGeometry(0.0044, 0.0052, 0.0048, 8);
  const eyePos = new THREE.Vector3(0, 1.07, -2.30);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const rivetCount = 32;
  for (let i = 0; i < rivetCount; i++) {
    const t = 0.03 + (i / (rivetCount - 1)) * 0.94;
    const pos = rivetCurve.getPointAt(t);
    const rivet = new THREE.Mesh(rivetGeo, rivetMat);
    rivet.position.copy(pos);
    tmpDir.subVectors(eyePos, pos).normalize();
    rivet.quaternion.setFromUnitVectors(yAxis, tmpDir);
    root.add(rivet);
  }

  // Upper-Left & Upper-Right Curved Tubular Canopy Grab Handles
  const addArchHandle = (t0, t1, signX) => {
    const p0 = innerCurve.getPointAt(t0);
    const p1 = innerCurve.getPointAt(t1);
    const bow = new THREE.Vector3(-signX * 0.022, -0.024, 0.034);
    root.add(buildGrabHandle(p0, p1, bow, 0.0085, handleMat, flangeMat));
  };
  addArchHandle(0.24, 0.35, 1);  // Upper-right handle
  addArchHandle(0.65, 0.76, -1); // Upper-left handle
  // Lower-left & lower-right secondary grip bars
  addArchHandle(0.07, 0.16, 1);
  addArchHandle(0.84, 0.93, -1);

  // Top-Center Angled Rearview Mirror Housing
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 1.356, -2.835);
  mirrorGroup.rotation.x = degToRad(14);
  addBeveledBox(mirrorGroup, 0.168, 0.026, 0.024, bowMetalMat, 0, 0, 0);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.152, 0.017),
    new THREE.MeshStandardMaterial({
      color: 0xaab8c6,
      metalness: 0.96,
      roughness: 0.06,
      envMapIntensity: 1.8,
    }),
  );
  mirrorGlass.position.set(0, 0, 0.0126);
  mirrorGroup.add(mirrorGlass);
  // Mirror mounting stalk up into crown
  addBeveledBox(mirrorGroup, 0.024, 0.024, 0.018, flangeMat, 0, 0.018, -0.006);
  root.add(mirrorGroup);

  // Upper-Left Cockpit Utility / Map Lamp Pod (matches 11 o'clock pod in Reference Image 2!)
  const utilPod = new THREE.Group();
  utilPod.position.set(-0.185, 1.335, -2.838);
  utilPod.rotation.z = degToRad(26);
  const podCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.064, 12), bowMetalMat);
  utilPod.add(podCyl);
  const podCap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 12), flangeMat);
  podCap.position.y = -0.034;
  utilPod.add(podCap);
  root.add(utilPod);

  // Upper-Right AoA Indexer 3-Lamp Box (lit green / amber / red indicators!)
  const aoaBox = new THREE.Group();
  aoaBox.position.set(0.158, 1.330, -2.830);
  aoaBox.rotation.set(degToRad(10), degToRad(-14), degToRad(-12));
  addBeveledBox(aoaBox, 0.038, 0.066, 0.028, bowMetalMat, 0, 0, 0);
  // Glare hood lip around AoA lenses
  addBeveledBox(aoaBox, 0.040, 0.004, 0.016, coamingMat, 0, 0.033, 0.016);
  addBeveledBox(aoaBox, 0.004, 0.066, 0.016, coamingMat, -0.019, 0, 0.016);
  addBeveledBox(aoaBox, 0.004, 0.066, 0.016, coamingMat, 0.019, 0, 0.016);

  const makeLampMat = (hex, emissiveHex, intensity) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: emissiveHex,
      emissiveIntensity: intensity,
      roughness: 0.25,
      metalness: 0.1,
    });

  const aoaSlowMat = makeLampMat(0x164a22, 0x2eff6e, 0.45);
  const aoaOnMat = makeLampMat(0x5a3e0c, 0xffb418, 1.65);
  const aoaFastMat = makeLampMat(0x4a1214, 0xff2a32, 0.40);

  const aoaSlow = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.005), aoaSlowMat);
  aoaSlow.position.set(0, 0.019, 0.0145);
  aoaBox.add(aoaSlow);
  const aoaOnSpeed = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.005), aoaOnMat);
  aoaOnSpeed.position.set(0, 0.0, 0.0145);
  aoaBox.add(aoaOnSpeed);
  const aoaFast = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.005), aoaFastMat);
  aoaFast.position.set(0, -0.019, 0.0145);
  aoaBox.add(aoaFast);
  root.add(aoaBox);

  // Subtle translucent curved windshield glass reflection sheen
  const canopyGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 28, 18, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.18, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({
      color: 0xd8ecff,
      metalness: 0.92,
      roughness: 0.07,
      transparent: true,
      opacity: 0.032,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  canopyGlass.position.set(0, 0.96, -2.54);
  canopyGlass.scale.set(0.86, 0.72, 1.15);
  root.add(canopyGlass);

  // =========================================================================
  // 2. CHAMFERED HEXAGONAL HOLOGRAPHIC HUD COMBINER & PROJECTOR
  // Spanning x: -0.138..+0.138, y: 0.905..1.235 at z = -2.905 (clear forward view!)
  // =========================================================================
  const hudGroup = new THREE.Group();
  root.add(hudGroup);

  // Center glareshield HUD projector shroud & convex glowing collimator lens dome
  addBeveledBox(hudGroup, 0.190, 0.048, 0.135, panelMat, 0, 0.900, -2.94);
  addBeveledBox(hudGroup, 0.165, 0.014, 0.095, bezelMat, 0, 0.926, -2.93);
  // Convex green-coated optical collimator lens dome peeking above glareshield
  const lensHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.036, 0.020, 18),
    coamingMat,
  );
  lensHood.position.set(0, 0.930, -2.922);
  hudGroup.add(lensHood);

  const collimatorDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x103824,
      emissive: 0x22ff78,
      emissiveIntensity: 0.58,
      metalness: 0.82,
      roughness: 0.10,
    }),
  );
  collimatorDome.position.set(0, 0.932, -2.922);
  collimatorDome.scale.set(1.0, 0.65, 1.0);
  hudGroup.add(collimatorDome);

  // Dual machined angled dark-anodized metal HUD combiner stanchion brackets (x ~ +-0.135)
  for (const s of [-1, 1]) {
    const stanchion = new THREE.Group();
    stanchion.position.set(s * 0.114, 1.002, -2.908);
    stanchion.rotation.z = -s * degToRad(8.5);
    stanchion.rotation.x = degToRad(6);
    // Main strut bar
    addBeveledBox(stanchion, 0.014, 0.185, 0.022, bowMetalMat, 0, 0, 0);
    // Machined inner clamping rail gripping glass
    addBeveledBox(stanchion, 0.007, 0.175, 0.012, flangeMat, -s * 0.008, 0.004, 0.004);
    // Lower mounting foot & bolt collar
    addBeveledBox(stanchion, 0.022, 0.026, 0.032, bezelMat, 0, -0.086, -0.004);
    // Upper stanchion clamp ear
    addBeveledBox(stanchion, 0.018, 0.022, 0.026, bezelMat, 0, 0.082, 0.002);
    hudGroup.add(stanchion);
  }

  // Chamfered 6-sided hexagonal translucent emerald-green HUD combiner glass
  const hudPts = [
    new THREE.Vector2(-0.086, 0.916),
    new THREE.Vector2(0.086, 0.916),
    new THREE.Vector2(0.136, 0.976),
    new THREE.Vector2(0.138, 1.132),
    new THREE.Vector2(0.068, 1.228),
    new THREE.Vector2(-0.068, 1.228),
    new THREE.Vector2(-0.138, 1.132),
    new THREE.Vector2(-0.136, 0.976),
  ];
  const hudShape = new THREE.Shape(hudPts);
  const hudGlassGeo = new THREE.ShapeGeometry(hudShape);
  const hudGlassMat = new THREE.MeshBasicMaterial({
    color: 0x3cff88,
    transparent: true,
    opacity: 0.042,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hudGlass = new THREE.Mesh(hudGlassGeo, hudGlassMat);
  hudGlass.position.set(0, 0, -2.904);
  hudGroup.add(hudGlass);

  // Crisp thin 1.5mm metallic green-tinted chamfered glass edge outline + inner optical edge line
  const buildHexOutline = (scaleX, scaleY, zOff, radius, colorHex, opacity) => {
    const cx = 0;
    const cy = 1.072;
    const pts3 = hudPts.map(
      (p) => new THREE.Vector3(cx + (p.x - cx) * scaleX, cy + (p.y - cy) * scaleY, zOff),
    );
    const curve = new THREE.CatmullRomCurve3(pts3, true, 'catmullrom', 0.04);
    return new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, radius, 6, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
  };
  hudGroup.add(buildHexOutline(1.0, 1.0, -2.903, 0.0016, 0x7effb0, 0.72));
  hudGroup.add(buildHexOutline(0.955, 0.96, -2.905, 0.0009, 0x3cff88, 0.34));

  // =========================================================================
  // 3. SCULPTED ANTI-GLARE COAMING, MASTER CAUTION LAMPS, LIT UFC & DUAL 3D MFDs
  // Zero nose cylinder above glareshield -> 100% unobstructed view of carrier deck!
  // =========================================================================

  // Curved anti-glare glareshield brow sweeping smoothly across the instrument panel
  const coamingCurvePts = [
    new THREE.Vector3(-0.54, 0.775, -2.93),
    new THREE.Vector3(-0.37, 0.878, -2.93),
    new THREE.Vector3(-0.20, 0.916, -2.93),
    new THREE.Vector3(0.00, 0.922, -2.93),
    new THREE.Vector3(0.20, 0.916, -2.93),
    new THREE.Vector3(0.37, 0.878, -2.93),
    new THREE.Vector3(0.54, 0.775, -2.93),
  ];
  const coamingArch = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coamingCurvePts), 36, 0.024, 10, false),
    coamingMat,
  );
  root.add(coamingArch);

  // Subtle brushed-gunmetal trim lip along the curved glareshield brow
  const coamingTrimPts = coamingCurvePts.map((p) => new THREE.Vector3(p.x, p.y - 0.014, p.z + 0.018));
  const coamingTrim = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coamingTrimPts), 32, 0.0055, 8, false),
    bezelMat,
  );
  root.add(coamingTrim);

  // Matte anti-glare shelf tucked cleanly beneath curved glareshield coaming (zero boxy outer edges!)
  const glareMat = new THREE.MeshStandardMaterial({
    color: 0x11151a,
    metalness: 0.06,
    roughness: 0.94,
  });
  const glareDeck = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.028, 0.24), glareMat);
  glareDeck.position.set(0, 0.870, -3.02);
  glareDeck.rotation.x = degToRad(8);
  root.add(glareDeck);

  // Solid dark lower instrument panel bulkhead & side cockpit consoles (seals lower 1/3 with zero gaps!)
  addBeveledBox(root, 1.06, 0.36, 0.08, coamingMat, 0, 0.71, -2.96);
  for (const s of [-1, 1]) {
    addBeveledBox(root, 0.18, 0.42, 0.75, coamingMat, s * 0.56, 0.65, -2.65);
    addBeveledBox(root, 0.032, 0.026, 0.62, bowMetalMat, s * 0.50, 0.835, -2.62);
  }

  // Master Caution (AMBER), Fire/Lock (RED), and Gear/Hook (GREEN) Illuminated Push-Lamps
  const masterCautionMat = makeLampMat(0x5c3804, 0xffaa10, 1.45);
  const fireLockMat = makeLampMat(0x521010, 0xff2c24, 0.65);
  const gearHookMat = makeLampMat(0x0c4a20, 0x2eff72, 1.55);
  const flapsLampMat = makeLampMat(0x523404, 0xffb820, 0.85);

  // Left eyebrow annunciator block (x = -0.185)
  const leftWarnBlock = new THREE.Group();
  leftWarnBlock.position.set(-0.182, 0.898, -2.892);
  leftWarnBlock.rotation.y = degToRad(7);
  addBeveledBox(leftWarnBlock, 0.095, 0.026, 0.018, bezelMat, 0, 0, 0);
  const masterCautionLamp = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.013, 0.005), masterCautionMat);
  masterCautionLamp.position.set(-0.012, 0.0, 0.010);
  leftWarnBlock.add(masterCautionLamp);
  // 3 miniature stacked amber/red annunciator cells beside Master Caution
  for (let k = 0; k < 3; k++) {
    const cell = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.0055, 0.004),
      k === 0 ? fireLockMat : flapsLampMat,
    );
    cell.position.set(0.016, 0.007 - k * 0.007, 0.010);
    leftWarnBlock.add(cell);
  }
  root.add(leftWarnBlock);

  // Right eyebrow annunciator block (x = +0.185)
  const rightWarnBlock = new THREE.Group();
  rightWarnBlock.position.set(0.182, 0.898, -2.892);
  rightWarnBlock.rotation.y = degToRad(-7);
  addBeveledBox(rightWarnBlock, 0.095, 0.026, 0.018, bezelMat, 0, 0, 0);
  const rightCautionLamp = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.013, 0.005), masterCautionMat);
  rightCautionLamp.position.set(-0.018, 0.0, 0.010);
  rightWarnBlock.add(rightCautionLamp);
  const rightLockLamp = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.005), fireLockMat);
  rightLockLamp.position.set(0.016, 0.0, 0.010);
  rightWarnBlock.add(rightLockLamp);
  root.add(rightWarnBlock);

  // Center HUD shroud lip: Green GEAR/HOOK push-lamp + white test lamp (matches Reference Image 2!)
  const gearHookLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0072, 0.006, 12), gearHookMat);
  gearHookLamp.rotation.x = Math.PI * 0.5;
  gearHookLamp.position.set(0.056, 0.908, -2.872);
  root.add(gearHookLamp);

  const testLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0058, 0.0062, 0.006, 12),
    makeLampMat(0x88948c, 0xc8ffd8, 0.85),
  );
  testLamp.rotation.x = Math.PI * 0.5;
  testLamp.position.set(0.056, 0.892, -2.872);
  root.add(testLamp);

  // =========================================================================
  // 4. CENTER UP-FRONT CONTROLLER (UFC) WITH BACKLIT CANVAS TEXTURE & 3D KEYPAD
  // x: -0.098..+0.098, y: 0.720..0.880, z = -2.892
  // =========================================================================
  const ufcDisp = makeDisplayCanvas(256, 256);
  const ufcGroup = new THREE.Group();
  ufcGroup.position.set(0, 0.798, -2.892);
  ufcGroup.rotation.x = degToRad(-6);
  root.add(ufcGroup);

  addBeveledBox(ufcGroup, 0.202, 0.168, 0.020, panelMat, 0, 0, -0.006);
  addBeveledBox(ufcGroup, 0.194, 0.160, 0.006, bezelMat, 0, 0, 0.003);

  // Right half of UFC: glowing emerald-green stacked scratchpad & comm LCD windows
  const ufcScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0a1a10,
    map: ufcDisp.tex,
    emissive: 0xffffff,
    emissiveMap: ufcDisp.tex,
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.12,
  });
  const ufcScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.118), ufcScreenMat);
  ufcScreen.position.set(0.038, 0.015, 0.0072);
  ufcGroup.add(ufcScreen);

  // 5 vertical option select buttons directly left of the UFC option LCD rows
  for (let r = 0; r < 5; r++) {
    const oy = 0.060 - r * 0.0235;
    addBeveledBox(ufcGroup, 0.009, 0.010, 0.007, buttonMat, -0.012, oy, 0.009);
    addBeveledBox(ufcGroup, 0.005, 0.002, 0.001, osbLabelMat, -0.012, oy, 0.013);
  }

  // Left half of UFC: 3x4 physical 3D military numeric keypad buttons + function keys
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const kx = -0.072 + col * 0.020;
      const ky = 0.044 - row * 0.022;
      addBeveledBox(ufcGroup, 0.014, 0.014, 0.0075, buttonMat, kx, ky, 0.009);
      addBeveledBox(ufcGroup, 0.005, 0.005, 0.001, osbLabelMat, kx, ky, 0.0132);
    }
  }
  // Top-left UFC COMM status LED bar
  addBeveledBox(ufcGroup, 0.056, 0.013, 0.004, makeLampMat(0x0b2c18, 0x3cff88, 0.9), -0.052, 0.064, 0.008);

  // Lower UFC row: 4 knurled rotary comm/volume/channel knobs
  for (let k = 0; k < 4; k++) {
    const kx = -0.066 + k * 0.044;
    addKnob(ufcGroup, 0.0095, 0.013, bezelMat, knobCapMat, kx, -0.060, 0.010);
  }

  // =========================================================================
  // 5. DUAL RECESSED 3D MULTI-FUNCTION DISPLAYS (LEFT & RIGHT MFDs)
  // Centered at x = +-0.232, y = 0.798, z = -2.885, tilted 8 deg inward!
  // 100% visible inside 16:9 frame & clear of outer bottom corners!
  // =========================================================================
  const leftMfdDisp = makeDisplayCanvas(256, 256);
  const rightMfdDisp = makeDisplayCanvas(256, 256);

  const leftMfd = buildMfdAssembly(leftMfdDisp.tex, bezelMat, coamingMat, buttonMat, knobCapMat, osbLabelMat);
  leftMfd.position.set(-0.234, 0.798, -2.882);
  leftMfd.rotation.set(degToRad(-6), degToRad(8), 0);
  root.add(leftMfd);

  const rightMfd = buildMfdAssembly(rightMfdDisp.tex, bezelMat, coamingMat, buttonMat, knobCapMat, osbLabelMat);
  rightMfd.position.set(0.234, 0.798, -2.882);
  rightMfd.rotation.set(degToRad(-6), degToRad(-8), 0);
  root.add(rightMfd);

  // =========================================================================
  // 6. HAZARD-STRIPED JETTISON / EJECTION HANDLES & RIGHT-SILL STANDBY ADI
  // =========================================================================
  for (const s of [-1, 1]) {
    const handle = new THREE.Group();
    handle.position.set(s * 0.356, 0.748, -2.856);
    handle.rotation.set(degToRad(-8), -s * degToRad(14), s * degToRad(6));
    addBeveledBox(handle, 0.022, 0.072, 0.018, hazardMat, 0, 0, 0);
    addBeveledBox(handle, 0.026, 0.012, 0.024, bezelMat, 0, 0.036, -0.002);
    // Auxiliary switch toggle right above handle
    addKnob(handle, 0.007, 0.011, bezelMat, knobCapMat, s * 0.002, 0.056, 0.004);
    root.add(handle);
  }

  // Right-sill Standby Attitude Indicator Gauge (Backup Artificial Horizon)
  const standbyDisp = makeDisplayCanvas(128, 128);
  const standbyGroup = new THREE.Group();
  standbyGroup.position.set(0.422, 0.752, -2.815);
  standbyGroup.rotation.set(degToRad(-8), degToRad(-24), 0);
  addBeveledBox(standbyGroup, 0.074, 0.074, 0.058, bowMetalMat, 0, 0, -0.018);
  const standbyRing = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0045, 8, 24), bezelMat);
  standbyRing.position.z = 0.012;
  standbyGroup.add(standbyRing);
  const standbyFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.029, 24),
    new THREE.MeshStandardMaterial({
      color: 0x0a1c12,
      map: standbyDisp.tex,
      emissive: 0xffffff,
      emissiveMap: standbyDisp.tex,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.12,
    }),
  );
  standbyFace.position.z = 0.0125;
  standbyGroup.add(standbyFace);
  root.add(standbyGroup);

  // Subtle internal emerald-green avionics bounce + warm dusk cockpit fill light so 32 rivets, grab handles & coaming bevels gleam!
  const avionicsLight = new THREE.PointLight(0x3cff88, 0.14, 1.35, 1.8);
  avionicsLight.position.set(0, 0.92, -2.54);
  root.add(avionicsLight);

  const duskCockpitFill = new THREE.PointLight(0xffdfb8, 0.95, 2.5, 1.4);
  duskCockpitFill.position.set(0.05, 1.22, -2.15);
  root.add(duskCockpitFill);

  const skyCockpitRim = new THREE.PointLight(0x9ec4f0, 0.36, 2.2, 1.5);
  skyCockpitRim.position.set(-0.34, 1.16, -2.36);
  root.add(skyCockpitRim);

  // Attach live avionics references for updateCockpitAvionics()
  root.userData = {
    leftMfdCanvas: leftMfdDisp.canvas,
    leftMfdCtx: leftMfdDisp.ctx,
    leftMfdTex: leftMfdDisp.tex,
    rightMfdCanvas: rightMfdDisp.canvas,
    rightMfdCtx: rightMfdDisp.ctx,
    rightMfdTex: rightMfdDisp.tex,
    ufcCanvas: ufcDisp.canvas,
    ufcCtx: ufcDisp.ctx,
    ufcTex: ufcDisp.tex,
    standbyCanvas: standbyDisp.canvas,
    standbyCtx: standbyDisp.ctx,
    standbyTex: standbyDisp.tex,
    aoaLamps: { slow: aoaSlowMat, onSpeed: aoaOnMat, fast: aoaFastMat },
    cautionLamps: {
      masterCaution: masterCautionMat,
      fireLock: fireLockMat,
      gearHook: gearHookMat,
      flaps: flapsLampMat,
    },
    lastUpdateTime: -1,
    drawnOnce: false,
  };

  // Immediate default draw so frame 0 renders crisp populated MFDs & UFC even before first tick
  drawLeftMfdRadar(leftMfdDisp.ctx, 256, 256, null, null, 0);
  drawRightMfdFlight(rightMfdDisp.ctx, 256, 256, null, null);
  drawUfcDisplay(ufcDisp.ctx, 256, 256, null);
  drawStandbyAdi(standbyDisp.ctx, 128, 128, null);
  leftMfdDisp.tex.needsUpdate = true;
  rightMfdDisp.tex.needsUpdate = true;
  ufcDisp.tex.needsUpdate = true;
  standbyDisp.tex.needsUpdate = true;

  return root;
}

export function updateCockpitAvionics(cockpitGroup, ac, combat, mission, timeSec = 0) {
  const ud = cockpitGroup?.userData;
  if (!ud || !ud.leftMfdCtx) return;

  // Throttled to ~15 Hz during normal flight, plus immediate draw on frame 0 or time jump (shotMode!)
  const dt = Math.abs(timeSec - ud.lastUpdateTime);
  if (ud.drawnOnce && dt < 1 / 15) return;
  ud.lastUpdateTime = timeSec;
  ud.drawnOnce = true;

  // 1. Live Canvas2D redraw of Left MFD (Radar), Right MFD (ADI/Systems), UFC, and Standby ADI
  drawLeftMfdRadar(ud.leftMfdCtx, ud.leftMfdCanvas.width, ud.leftMfdCanvas.height, ac, combat, timeSec);
  drawRightMfdFlight(ud.rightMfdCtx, ud.rightMfdCanvas.width, ud.rightMfdCanvas.height, ac, mission);
  drawUfcDisplay(ud.ufcCtx, ud.ufcCanvas.width, ud.ufcCanvas.height, ac);
  drawStandbyAdi(ud.standbyCtx, ud.standbyCanvas.width, ud.standbyCanvas.height, ac);

  ud.leftMfdTex.needsUpdate = true;
  ud.rightMfdTex.needsUpdate = true;
  ud.ufcTex.needsUpdate = true;
  ud.standbyTex.needsUpdate = true;

  // 2. Dynamic AoA Indexer 3-Lamp state from live ac.alphaDeg
  if (ac && ud.aoaLamps) {
    const aoa = ac.alphaDeg ?? 6.5;
    const isSlow = aoa > 9.8;
    const isOnSpeed = aoa >= 4.2 && aoa <= 9.8;
    const isFast = aoa < 4.2;

    ud.aoaLamps.slow.emissiveIntensity = isSlow ? 1.85 : 0.25;
    ud.aoaLamps.onSpeed.emissiveIntensity = isOnSpeed ? 1.85 : 0.28;
    ud.aoaLamps.fast.emissiveIntensity = isFast ? 1.85 : 0.22;
  }

  // 3. Dynamic Master Caution, Fire/Lock, Gear/Hook & Flaps annunciator lamp states
  if (ac && ud.cautionLamps) {
    const anyCaution = Boolean(ac.stallWarning || ac.lowFuelWarning || ac.pullUpWarning || ac.overGWarning || ac.hull < 55);
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 12);
    ud.cautionLamps.masterCaution.emissiveIntensity = anyCaution ? 2.1 * pulse : 0.95;

    const lockedOrDanger = Boolean(combat?.lockedTarget?.locked || ac.overGWarning || ac.hull < 40);
    ud.cautionLamps.fireLock.emissiveIntensity = lockedOrDanger ? 2.0 * pulse : 0.42;

    ud.cautionLamps.gearHook.emissiveIntensity = ac.gearDown || ac.gearPos > 0.5 ? 1.85 : 0.22;
    ud.cautionLamps.flaps.emissiveIntensity = ac.flaps > 0 || ac.flapPos > 0.15 ? 1.45 : 0.35;
  }
}
