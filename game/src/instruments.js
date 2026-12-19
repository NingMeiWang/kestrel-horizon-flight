// Illuminated Canvas2D Aviation HUD & Cockpit Glass MFD Suite.
// Designed for high-contrast legibility even at 768x480 contact-sheet scale.

import { AIRFIELDS, CAMERA_MODES, METERS_TO_NM, WORLD } from './config.js';
import { clamp, degToRad, projectPoint, v3Add, v3Len, v3Sub, wrapAngleDeg } from './math3d.js';
import { sampleTerrainHeight } from './terrain.js';
import { getActiveTarget } from './missions.js';
import { computePapiLamps } from './worldMesh.js';

const FONT_MONO = '"Consolas", "SFMono-Regular", "Menlo", "Liberation Mono", monospace';
const FONT_UI = '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif';

export class AvionicsHUD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.radarMapCanvas = this.bakeRadarTerrainMap(192);
  }

  // Pre-bake archipelago island elevation silhouette once at startup for crisp tactical radar.
  bakeRadarTerrainMap(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const span = WORLD.size;
    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) - 0.5) * span;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) - 0.5) * span;
        const h = sampleTerrainHeight(wx, wz);
        const o = (py * size + px) * 4;
        if (h <= 0.5) {
          img.data[o] = 7;
          img.data[o + 1] = 24;
          img.data[o + 2] = 38;
          img.data[o + 3] = 235;
        } else if (h < 120) {
          img.data[o] = 22;
          img.data[o + 1] = 76;
          img.data[o + 2] = 68;
          img.data[o + 3] = 245;
        } else if (h < 280) {
          img.data[o] = 44;
          img.data[o + 1] = 112;
          img.data[o + 2] = 92;
          img.data[o + 3] = 248;
        } else {
          img.data[o] = 116;
          img.data[o + 1] = 178;
          img.data[o + 2] = 165;
          img.data[o + 3] = 250;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  render(camera, ac, mission, inputState, timeSec) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isCockpit = camera.mode === CAMERA_MODES.COCKPIT;
    const target = getActiveTarget(mission);
    const distToTargetM = v3Len(v3Sub([target.x, target.y, target.z], ac.pos));
    const bearingDeg = wrapAngleDeg((Math.atan2(target.x - ac.pos[0], -(target.z - ac.pos[2])) * 180) / Math.PI);

    // G-load subtle vignette when pulling hard Gs
    if (Math.abs(ac.gLoad) > 4.8) {
      const intensity = clamp((Math.abs(ac.gLoad) - 4.8) / 4.2, 0, 0.55);
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, ac.gLoad < 0 ? `rgba(180,24,24,${intensity})` : `rgba(4,8,14,${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // 1. Center Collimated HUD (Pitch Ladder, Horizon, Flight Path Vector, 3D Target Diamond)
    if (camera.mode !== CAMERA_MODES.ORBIT) {
      this.drawPitchLadder(ctx, W, H, ac, isCockpit);
      this.drawFlightPathVector(ctx, W, H, camera, ac);
      this.drawTargetReticle(ctx, W, H, camera, target, distToTargetM, mission);
    }

    // 2. Crisp Top Heading Tape (HDG)
    this.drawHeadingTape(ctx, W, ac.hdgDeg, bearingDeg);

    // 3. Left Airspeed Tape (IAS) & Right Altitude Tape (ALT)
    this.drawAirspeedTape(ctx, W, H, ac, isCockpit);
    this.drawAltitudeTape(ctx, W, H, ac, isCockpit);

    // 4. Mission Header Badges (Top-Left & Top-Right)
    this.drawMissionHeaders(ctx, W, ac, mission, inputState, camera.mode);

    // 5. Bottom Illuminated Glass MFD Console (extra rich & integrated in Cockpit View!)
    this.drawInstrumentCluster(ctx, W, H, ac, mission, target, distToTargetM, isCockpit, timeSec);

    // 6. Center Warnings & Ring Capture Banner
    this.drawAlertsAndBanner(ctx, W, H, ac, mission, timeSec);
  }

  drawPitchLadder(ctx, W, H, ac, isCockpit) {
    const cx = W * 0.5;
    const cy = isCockpit ? H * 0.41 : H * 0.44;
    const pxPerDeg = H * 0.0115;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 175, cy - 135, 350, 265);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));

    const hudCol = isCockpit ? '#44ffaa' : '#6ef7d2';
    ctx.strokeStyle = hudCol;
    ctx.fillStyle = hudCol;
    ctx.shadowColor = 'rgba(0, 20, 16, 0.85)';
    ctx.shadowBlur = 4;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';

    for (let deg = -40; deg <= 40; deg += 5) {
      const y = (ac.pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > 155) continue;

      if (deg === 0) {
        // Horizon reference line
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-125, y);
        ctx.lineTo(-32, y);
        ctx.moveTo(32, y);
        ctx.lineTo(125, y);
        ctx.stroke();
      } else {
        const half = deg % 10 === 0 ? 64 : 38;
        const tick = deg > 0 ? 7 : -7;
        ctx.lineWidth = 1.6;
        if (deg < 0) ctx.setLineDash([7, 5]);
        else ctx.setLineDash([]);

        ctx.beginPath();
        ctx.moveTo(-half, y);
        ctx.lineTo(-24, y);
        ctx.moveTo(-half, y);
        ctx.lineTo(-half, y + tick);
        ctx.moveTo(24, y);
        ctx.lineTo(half, y);
        ctx.moveTo(half, y);
        ctx.lineTo(half, y + tick);
        ctx.stroke();
        ctx.setLineDash([]);

        if (deg % 10 === 0) {
          const label = `${deg > 0 ? '+' : ''}${deg}`;
          ctx.textAlign = 'right';
          ctx.fillText(label, -half - 6, y);
          ctx.textAlign = 'left';
          ctx.fillText(label, half + 6, y);
        }
      }
    }
    ctx.restore();

    // Fixed boresight aircraft watermark (`- v -`)
    ctx.save();
    ctx.strokeStyle = '#ffbe42';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy);
    ctx.lineTo(cx - 9, cy);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx + 26, cy);
    ctx.stroke();

    // Bank angle arc & pointer above pitch ladder
    const arcR = 112;
    ctx.strokeStyle = 'rgba(110, 247, 210, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, degToRad(-135), degToRad(-45));
    ctx.stroke();
    for (const a of [-45, -30, -15, 0, 15, 30, 45]) {
      const rad = degToRad(-90 + a);
      const r0 = arcR;
      const r1 = arcR + (a === 0 ? 10 : 6);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
      ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
      ctx.stroke();
    }
    const bankRad = degToRad(-90 - clamp(ac.rollDeg, -45, 45));
    const px = cx + Math.cos(bankRad) * (arcR - 2);
    const py = cy + Math.sin(bankRad) * (arcR - 2);
    ctx.fillStyle = '#ffbe42';
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFlightPathVector(ctx, W, H, camera, ac) {
    if (ac.speedMps < 8) return;
    const velPoint = v3Add(ac.pos, [ac.vel[0] * 12, ac.vel[1] * 12, ac.vel[2] * 12]);
    const p = projectPoint(velPoint, camera.viewProj, W, H);
    if (!p.inFront) return;
    const x = clamp(p.x, W * 0.25, W * 0.75);
    const y = clamp(p.y, H * 0.20, H * 0.72);

    ctx.save();
    ctx.strokeStyle = '#48ffae';
    ctx.lineWidth = 2.0;
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x - 7, y);
    ctx.moveTo(x + 7, y);
    ctx.lineTo(x + 18, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y - 14);
    ctx.stroke();
    ctx.restore();
  }

  drawTargetReticle(ctx, W, H, camera, target, distM, mission) {
    const p = projectPoint([target.x, target.y, target.z], camera.viewProj, W, H);
    const nm = (distM * METERS_TO_NM).toFixed(1);
    const distLabel = distM < 900 ? `${Math.round(distM)}m` : `${nm} NM`;

    ctx.save();
    const accent = target.kind === 'runway' ? '#ffbe42' : '#3eeeff';
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.shadowColor = 'rgba(0, 12, 20, 0.9)';
    ctx.shadowBlur = 5;

    if (p.inFront && p.x > 70 && p.x < W - 70 && p.y > 70 && p.y < H - 140) {
      const sz = target.kind === 'runway' ? 16 : 14;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - sz);
      ctx.lineTo(p.x + sz, p.y);
      ctx.lineTo(p.x, p.y + sz);
      ctx.lineTo(p.x - sz, p.y);
      ctx.closePath();
      ctx.stroke();

      // Tag underneath reticle
      ctx.font = `bold 12px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${target.label} · ${distLabel}`, p.x, p.y + sz + 16);
    } else {
      // Off-screen directional pointer near HUD perimeter
      const dx = p.inFront ? p.x - W * 0.5 : -(p.x - W * 0.5);
      const dy = p.inFront ? p.y - H * 0.45 : -(p.y - H * 0.45);
      const ang = Math.atan2(dy, dx);
      const ex = W * 0.5 + Math.cos(ang) * Math.min(W * 0.34, 320);
      const ey = H * 0.45 + Math.sin(ang) * Math.min(H * 0.28, 175);
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawHeadingTape(ctx, W, hdgDeg, bearingDeg) {
    const tapeW = Math.min(420, W * 0.36);
    const cx = W * 0.5;
    const topY = 14;
    const tapeH = 44;

    ctx.save();
    // Dark aviation glass plate
    this.fillGlassBox(ctx, cx - tapeW * 0.5, topY, tapeW, tapeH, 8, 'rgba(8, 17, 29, 0.78)', 'rgba(84, 240, 210, 0.42)');

    // Clipped scrolling compass tape
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - tapeW * 0.5 + 8, topY + 2, tapeW - 16, tapeH - 4);
    ctx.clip();

    const pxPerDeg = 4.6;
    const startDeg = Math.floor((hdgDeg - 50) / 5) * 5;
    const endDeg = Math.ceil((hdgDeg + 50) / 5) * 5;
    ctx.strokeStyle = 'rgba(130, 248, 224, 0.85)';
    ctx.fillStyle = '#d4fff5';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = startDeg; d <= endDeg; d += 5) {
      const x = cx + (d - hdgDeg) * pxPerDeg;
      const wrapped = wrapAngleDeg(d);
      const major = wrapped % 10 === 0;
      ctx.lineWidth = major ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(x, topY + tapeH - (major ? 14 : 9));
      ctx.lineTo(x, topY + tapeH - 2);
      ctx.stroke();

      if (cardinals[wrapped]) {
        ctx.fillStyle = '#ffbe42';
        ctx.fillText(cardinals[wrapped], x, topY + 7);
      } else if (wrapped % 30 === 0) {
        ctx.fillStyle = '#c4f8ec';
        ctx.fillText(String(Math.round(wrapped / 10)).padStart(2, '0'), x, topY + 7);
      }
    }

    // Waypoint bearing bug triangle
    let diff = ((bearingDeg - hdgDeg + 540) % 360) - 180;
    const bx = clamp(cx + diff * pxPerDeg, cx - tapeW * 0.5 + 14, cx + tapeW * 0.5 - 14);
    ctx.fillStyle = '#3eeeff';
    ctx.beginPath();
    ctx.moveTo(bx, topY + tapeH - 2);
    ctx.lineTo(bx - 6, topY + tapeH - 11);
    ctx.lineTo(bx + 6, topY + tapeH - 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bold center HDG readout box (super crisp at 768x480!)
    const boxW = 104;
    const boxH = 30;
    this.fillGlassBox(ctx, cx - boxW * 0.5, topY + tapeH - 3, boxW, boxH, 6, 'rgba(6, 15, 25, 0.94)', '#54f0d2', 2);
    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HDG', cx - boxW * 0.5 + 8, topY + tapeH + 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`, cx + boxW * 0.5 - 8, topY + tapeH + 12);
    ctx.restore();
  }

  drawAirspeedTape(ctx, W, H, ac, isCockpit) {
    const x = Math.max(22, W * 0.045);
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeW = 86;
    const tapeH = 224;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    this.fillGlassBox(ctx, x, topY, tapeW, tapeH, 8, 'rgba(8, 17, 29, 0.74)', 'rgba(84, 240, 210, 0.38)');

    // Scrolling IAS ticks
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, topY + 26, tapeW - 4, tapeH - 52);
    ctx.clip();
    const pxPerKt = 1.95;
    const baseKt = Math.floor((ac.iasKt - 60) / 10) * 10;
    ctx.strokeStyle = 'rgba(130, 248, 224, 0.78)';
    ctx.fillStyle = '#d4fff5';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let k = Math.max(0, baseKt); k <= ac.iasKt + 70; k += 10) {
      const ty = cy - (k - ac.iasKt) * pxPerKt;
      const major = k % 20 === 0;
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(x + tapeW - (major ? 16 : 10), ty);
      ctx.lineTo(x + tapeW - 3, ty);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(k), x + tapeW - 20, ty);
      }
    }
    ctx.restore();

    // Header label `IAS KT`
    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IAS  KT', x + tapeW * 0.5, topY + 14);

    // Bold current IAS digital box
    const boxW = 96;
    const boxH = 38;
    const boxColor = ac.stallWarning ? '#ff4a4a' : '#54f0d2';
    this.fillGlassBox(ctx, x - 4, cy - boxH * 0.5, boxW, boxH, 6, 'rgba(6, 15, 25, 0.96)', boxColor, 2.2);
    ctx.fillStyle = ac.stallWarning ? '#ff7070' : '#ffffff';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.iasKt)), x + boxW - 14, cy + 1);

    // Bottom Mach & AoA badge inside speed tape
    const mach = (ac.speedMps / 340).toFixed(2);
    ctx.fillStyle = '#9cd9cf';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`M ${mach} · α ${ac.alphaDeg.toFixed(0)}°`, x + tapeW * 0.5, topY + tapeH - 13);

    // Vertical throttle bar right beside airspeed tape
    const tx = x + tapeW + 8;
    const thW = 14;
    const thH = tapeH;
    this.fillGlassBox(ctx, tx, topY, thW, thH, 5, 'rgba(8, 17, 29, 0.78)', 'rgba(255, 255, 255, 0.25)');
    const fillFrac = clamp(ac.throttle / 1.2, 0, 1);
    const fillH = (thH - 8) * fillFrac;
    ctx.fillStyle = ac.afterburnerActive ? '#ff6a26' : '#3be8b0';
    ctx.fillRect(tx + 3, topY + thH - 4 - fillH, thW - 6, fillH);

    // Status lamps below airspeed tape: GEAR, FLAPS, BRAKE, AB
    const lampY = topY + tapeH + 10;
    this.drawLamp(ctx, x, lampY, 52, 22, ac.gearDown ? 'GEAR DN' : 'GEAR UP', ac.gearDown ? '#3cf28c' : '#537082', ac.gearDown);
    this.drawLamp(ctx, x + 56, lampY, 52, 22, `FLP ${ac.flaps}`, ac.flaps > 0 ? '#ffbe42' : '#537082', ac.flaps > 0);
    this.drawLamp(ctx, x, lampY + 26, 52, 22, 'AIRBRK', ac.airbrake ? '#ff7043' : '#537082', ac.airbrake);
    this.drawLamp(ctx, x + 56, lampY + 26, 52, 22, ac.afterburnerActive ? 'A/B ON' : `THR ${Math.round(ac.throttle * 100)}%`, ac.afterburnerActive ? '#ff6a26' : '#54f0d2', ac.afterburnerActive);
    ctx.restore();
  }

  drawAltitudeTape(ctx, W, H, ac, isCockpit) {
    const tapeW = 94;
    const x = W - Math.max(22, W * 0.045) - tapeW;
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeH = 224;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    this.fillGlassBox(ctx, x, topY, tapeW, tapeH, 8, 'rgba(8, 17, 29, 0.74)', 'rgba(84, 240, 210, 0.38)');

    // Scrolling ALT ticks (feet)
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, topY + 26, tapeW - 4, tapeH - 52);
    ctx.clip();
    const pxPerFt = 0.22;
    const baseFt = Math.floor((ac.altFt - 500) / 100) * 100;
    ctx.strokeStyle = 'rgba(130, 248, 224, 0.78)';
    ctx.fillStyle = '#d4fff5';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let f = Math.max(0, baseFt); f <= ac.altFt + 600; f += 100) {
      const ty = cy - (f - ac.altFt) * pxPerFt;
      const major = f % 200 === 0;
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(x + 3, ty);
      ctx.lineTo(x + (major ? 16 : 10), ty);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(f), x + 20, ty);
      }
    }
    ctx.restore();

    // Header label `ALT FT`
    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALT  FT', x + tapeW * 0.5, topY + 14);

    // Bold current ALT digital box
    const boxW = 102;
    const boxH = 38;
    const altCol = ac.pullUpWarning ? '#ff4a4a' : '#54f0d2';
    this.fillGlassBox(ctx, x - 4, cy - boxH * 0.5, boxW, boxH, 6, 'rgba(6, 15, 25, 0.96)', altCol, 2.2);
    ctx.fillStyle = ac.pullUpWarning ? '#ff7070' : '#ffffff';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.altFt)), x + boxW - 12, cy + 1);

    // Bottom Vertical Speed (VSI fpm)
    const vsiSign = ac.vsiFpm >= 0 ? '+' : '';
    ctx.fillStyle = Math.abs(ac.vsiFpm) > 700 ? '#ffbe42' : '#9cd9cf';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`VSI ${vsiSign}${Math.round(ac.vsiFpm)}`, x + tapeW * 0.5, topY + tapeH - 13);

    // Radar Altimeter (AGL) & G-Load badges beneath ALT tape
    const lampY = topY + tapeH + 10;
    const lowAgl = ac.aglFt < 260 && !ac.onGround;
    this.drawLamp(ctx, x, lampY, tapeW, 22, `AGL ${Math.round(ac.aglFt)} FT`, lowAgl ? '#ffbe42' : '#54f0d2', lowAgl);
    const highG = Math.abs(ac.gLoad) > 5.5;
    this.drawLamp(ctx, x, lampY + 26, tapeW, 22, `LOAD ${ac.gLoad.toFixed(1)} G`, highG ? '#ff5252' : '#54f0d2', highG);
    ctx.restore();
  }

  drawMissionHeaders(ctx, W, ac, mission, inputState, cameraMode) {
    ctx.save();
    // Top-left callsign & mission name card
    this.fillGlassBox(ctx, 18, 14, 248, 56, 8, 'rgba(8, 17, 29, 0.78)', 'rgba(84, 240, 210, 0.34)');
    ctx.fillStyle = '#ffbe42';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const viewLabel = cameraMode === CAMERA_MODES.COCKPIT ? 'COCKPIT VIEW' : cameraMode === CAMERA_MODES.ORBIT ? 'RUNWAY VIEW' : 'CHASE VIEW';
    ctx.fillText(`KESTREL-7X  ·  ${viewLabel}`, 30, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${FONT_UI}`;
    ctx.fillText(mission.def.name, 30, 40);

    // Top-right progress, timer & score card
    const rw = 248;
    const rx = W - rw - 18;
    this.fillGlassBox(ctx, rx, 14, rw, 56, 8, 'rgba(8, 17, 29, 0.78)', 'rgba(84, 240, 210, 0.34)');
    const mins = Math.floor(mission.elapsedSec / 60);
    const secs = Math.floor(mission.elapsedSec % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`GATES ${mission.ringsCleared}/${mission.totalRings}`, rx + 14, 23);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d4fff5';
    ctx.fillText(`T+ ${timeStr}`, rx + rw - 14, 23);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffbe42';
    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillText(`SCORE ${String(Math.round(mission.score)).padStart(5, '0')}`, rx + 14, 42);
    ctx.textAlign = 'right';
    ctx.fillStyle = inputState.mouseYoke ? '#3cf28c' : '#89a7b8';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.fillText(inputState.mouseYoke ? 'YOKE: MOUSE' : 'YOKE: KEYS', rx + rw - 14, 46);
    ctx.restore();
  }

  // Bottom illuminated avionics instrument panel (ADI, Fuel/Hull/Engine/PAPI console, Tactical Radar)
  drawInstrumentCluster(ctx, W, H, ac, mission, target, distToTargetM, isCockpit, timeSec) {
    ctx.save();
    const panelH = isCockpit ? 174 : 138;
    const baseY = H - panelH - 12;

    // In Cockpit View, draw a unified dark illuminated instrument dashboard housing across bottom!
    if (isCockpit) {
      const dashW = Math.min(820, W - 40);
      const dashX = (W - dashW) * 0.5;
      this.fillGlassBox(ctx, dashX, baseY - 10, dashW, panelH + 18, 14, 'rgba(9, 14, 22, 0.92)', 'rgba(68, 255, 170, 0.45)', 2);
      // Subtle top glare-shield accent trim
      ctx.fillStyle = 'rgba(255, 190, 66, 0.65)';
      ctx.fillRect(dashX + 26, baseY - 8, dashW - 52, 2.5);
    }

    const clusterW = isCockpit ? Math.min(780, W - 70) : Math.min(740, W - 60);
    const startX = (W - clusterW) * 0.5;

    // LEFT MFD: Illuminated Artificial Horizon / Attitude Indicator (ADI)
    const adiSize = isCockpit ? 150 : 124;
    this.drawAttitudeIndicator(ctx, startX, baseY + (panelH - adiSize) * 0.5, adiSize, ac);

    // RIGHT MFD: Tactical Fjord Archipelago Radar Mini-Map
    const radSize = isCockpit ? 150 : 124;
    this.drawTacticalRadar(ctx, startX + clusterW - radSize, baseY + (panelH - radSize) * 0.5, radSize, ac, mission);

    // CENTER MFD: Illuminated Engine, Fuel, Hull, & Approach PAPI Console
    const midX = startX + adiSize + 14;
    const midW = clusterW - adiSize - radSize - 28;
    const midH = isCockpit ? 150 : 124;
    const midY = baseY + (panelH - midH) * 0.5;
    this.drawSystemsMfd(ctx, midX, midY, midW, midH, ac, mission, target, distToTargetM, isCockpit);

    ctx.restore();
  }

  drawAttitudeIndicator(ctx, x, y, size, ac) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const r = size * 0.45;

    ctx.save();
    this.fillGlassBox(ctx, x, y, size, size, 12, 'rgba(7, 14, 24, 0.88)', 'rgba(84, 240, 210, 0.48)', 1.8);

    // Clipped circular ADI ball
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));
    const pitchOff = clamp(ac.pitchDeg, -38, 38) * (r / 34);

    // Sky hemisphere (luminous cobalt)
    const skyGrad = ctx.createLinearGradient(0, -r * 2, 0, pitchOff);
    skyGrad.addColorStop(0, '#0f3f7a');
    skyGrad.addColorStop(1, '#2684c4');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 2 + pitchOff);

    // Ground hemisphere (warm alpine umber)
    const gndGrad = ctx.createLinearGradient(0, pitchOff, 0, r * 2);
    gndGrad.addColorStop(0, '#784c27');
    gndGrad.addColorStop(1, '#362111');
    ctx.fillStyle = gndGrad;
    ctx.fillRect(-r * 2, pitchOff, r * 4, r * 2);

    // Horizon & pitch bars
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, pitchOff);
    ctx.lineTo(r * 1.5, pitchOff);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    for (const d of [-20, -10, 10, 20]) {
      const py = pitchOff - d * (r / 34);
      const w = d % 20 === 0 ? 18 : 11;
      ctx.beginPath();
      ctx.moveTo(-w, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }
    ctx.restore();

    // Fixed glowing orange aircraft wings reference
    ctx.strokeStyle = '#ff9d2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.lineTo(cx - 8, cy + 5);
    ctx.moveTo(cx + 24, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx + 8, cy + 5);
    ctx.stroke();
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer bezel ring & clean top-left corner pill
    ctx.strokeStyle = 'rgba(110, 247, 210, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ADI', x + 7, y + 6);
    ctx.restore();
  }

  drawSystemsMfd(ctx, x, y, w, h, ac, mission, target, distToTargetM, isCockpit) {
    ctx.save();
    this.fillGlassBox(ctx, x, y, w, h, 12, 'rgba(7, 14, 24, 0.88)', 'rgba(84, 240, 210, 0.45)', 1.8);

    const pad = 14;
    // Top row: Active Waypoint + live PAPI glideslope indicator lamps
    const field = AIRFIELDS.find((f) => f.id === mission.def.targetAirfieldId) ?? AIRFIELDS[0];
    const { lamps, glideAngleDeg } = computePapiLamps(field, ac.pos);

    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const distStr = distToTargetM < 900 ? `${Math.round(distToTargetM)}m` : `${(distToTargetM * METERS_TO_NM).toFixed(1)} NM`;
    ctx.fillText(`NAV ▶ ${target.label} (${distStr})`, x + pad, y + 10);

    // PAPI 4-lamp miniature glideslope bar on top right of MFD
    const papiX = x + w - pad - 76;
    ctx.fillStyle = '#8eb8c2';
    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`PAPI ${glideAngleDeg.toFixed(1)}°`, papiX - 6, y + 11);
    for (let i = 0; i < 4; i++) {
      const isW = lamps[i].color[1] > 0.5;
      ctx.fillStyle = isW ? '#fffbe6' : '#ff3838';
      ctx.shadowColor = isW ? '#fffbe6' : '#ff3838';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(papiX + i * 18 + 8, y + 16, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // 4 Illuminated horizontal resource / avionics bars: THR/N1, FUEL, HULL, G-LOAD
    const barTop = y + (isCockpit ? 38 : 33);
    const rowH = isCockpit ? 26 : 21;
    const bars = [
      {
        label: 'ENG N1',
        value: clamp(ac.throttle / 1.2, 0, 1),
        text: ac.afterburnerActive ? `A/B ${Math.round(ac.throttle * 100)}%` : `${Math.round(ac.throttle * 100)}%`,
        color: ac.afterburnerActive ? '#ff6a26' : '#3eeeff',
      },
      {
        label: 'FUEL',
        value: clamp(ac.fuel / 100, 0, 1),
        text: `${Math.round(ac.fuel)}%`,
        color: ac.fuel < 20 ? '#ff4a4a' : ac.fuel < 40 ? '#ffbe42' : '#3cf28c',
      },
      {
        label: 'HULL',
        value: clamp(ac.hull / 100, 0, 1),
        text: `${Math.round(ac.hull)}%`,
        color: ac.hull < 45 ? '#ff4a4a' : '#54f0d2',
      },
      {
        label: 'G-LOAD',
        value: clamp(Math.abs(ac.gLoad) / 9.0, 0, 1),
        text: `${ac.gLoad.toFixed(1)} G`,
        color: Math.abs(ac.gLoad) > 6.5 ? '#ff4a4a' : Math.abs(ac.gLoad) > 4.0 ? '#ffbe42' : '#7ef7d4',
      },
    ];

    const barStart = x + pad + 62;
    const barW = w - pad * 2 - 128;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const ry = barTop + i * rowH;
      ctx.fillStyle = '#9ec7d1';
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, x + pad, ry + 7);

      // Segmented dark track + lit fill
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(barStart, ry + 2, barW, 10);
      ctx.fillStyle = b.color;
      ctx.fillRect(barStart, ry + 2, barW * b.value, 10);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(b.text, x + w - pad, ry + 7);
    }

    ctx.restore();
  }

  drawTacticalRadar(ctx, x, y, size, ac, mission) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const r = size * 0.45;
    const radarRangeM = 3600;

    ctx.save();
    this.fillGlassBox(ctx, x, y, size, size, 12, 'rgba(7, 14, 24, 0.88)', 'rgba(84, 240, 210, 0.48)', 1.8);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Rotate terrain map heading-up around player aircraft!
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.hdgDeg));
    const mapPixelsPerMeter = r / radarRangeM;
    const drawSpan = WORLD.size * mapPixelsPerMeter;
    ctx.drawImage(
      this.radarMapCanvas,
      -drawSpan * 0.5 - ac.pos[0] * mapPixelsPerMeter,
      -drawSpan * 0.5 - ac.pos[2] * mapPixelsPerMeter,
      drawSpan,
      drawSpan,
    );

    // Draw runways on radar as glowing amber strips
    for (const f of AIRFIELDS) {
      const rx = (f.x - ac.pos[0]) * mapPixelsPerMeter;
      const rz = (f.z - ac.pos[2]) * mapPixelsPerMeter;
      ctx.save();
      ctx.translate(rx, rz);
      ctx.rotate(degToRad(f.headingDeg));
      ctx.fillStyle = '#ffbe42';
      ctx.fillRect(-2.4, -(f.length * 0.5) * mapPixelsPerMeter, 4.8, f.length * mapPixelsPerMeter);
      ctx.restore();
    }

    // Draw remaining mission rings on radar
    for (let i = mission.activeRingIndex; i < mission.def.rings.length; i++) {
      const ring = mission.def.rings[i];
      const rx = (ring.x - ac.pos[0]) * mapPixelsPerMeter;
      const rz = (ring.z - ac.pos[2]) * mapPixelsPerMeter;
      const isNext = i === mission.activeRingIndex;
      ctx.strokeStyle = isNext ? '#3eeeff' : 'rgba(62, 238, 255, 0.45)';
      ctx.lineWidth = isNext ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(rx, rz, isNext ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Radar range rings + player aircraft center chevron
    ctx.strokeStyle = 'rgba(84, 240, 210, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5.5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5.5, cy + 5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 247, 210, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#54f0d2';
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RDR', x + 7, y + 6);
    ctx.restore();
  }

  drawAlertsAndBanner(ctx, W, H, ac, mission, timeSec) {
    const cx = W * 0.5;
    const blink = Math.sin(timeSec * 12) > 0;
    const alerts = [];
    if (ac.stallWarning) alerts.push({ text: 'STALL — NOSE DOWN / ADD THRUST', col: '#ff4242' });
    if (ac.pullUpWarning) alerts.push({ text: 'TERRAIN — PULL UP', col: '#ff4242' });
    if (ac.overGWarning) alerts.push({ text: 'OVER-G LIMIT', col: '#ff7043' });
    if (ac.lowFuelWarning) alerts.push({ text: 'LOW FUEL — CONSERVE THROTTLE', col: '#ffbe42' });

    if (alerts.length > 0 && blink) {
      const a = alerts[0];
      const bw = 310;
      this.fillGlassBox(ctx, cx - bw * 0.5, 102, bw, 32, 6, 'rgba(35, 8, 10, 0.90)', a.col, 2);
      ctx.fillStyle = a.col;
      ctx.font = `bold 14px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚠ ${a.text}`, cx, 118);
    }

    if (mission.bannerTimer > 0 && mission.bannerText) {
      const alpha = clamp(mission.bannerTimer, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 340;
      this.fillGlassBox(ctx, cx - bw * 0.5, 144, bw, 34, 8, 'rgba(7, 24, 34, 0.88)', '#3eeeff', 1.8);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 14px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mission.bannerText, cx, 161);
      ctx.restore();
    }
  }

  drawLamp(ctx, x, y, w, h, label, color, lit) {
    this.fillGlassBox(
      ctx,
      x,
      y,
      w,
      h,
      5,
      lit ? 'rgba(10, 26, 32, 0.92)' : 'rgba(8, 15, 24, 0.72)',
      lit ? color : 'rgba(130, 160, 175, 0.30)',
      lit ? 1.6 : 1,
    );
    ctx.fillStyle = lit ? color : '#7b98a8';
    ctx.font = `bold 10.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  }

  fillGlassBox(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.2) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }
}
