// Combat Fighter Military Phosphor-Green HUD & Dual MFD Suite (DCS / Ace Combat style).
// High-contrast legibility preserved even when contact-sheet resized to 768x480.

import { AIRFIELDS, BRIDGE, CAMERA_MODES, CARRIER, METERS_TO_NM, WORLD } from './config.js';
import { clamp, degToRad, projectPoint, v3Add, v3Len, v3Sub, wrapAngleDeg } from './math3d.js';
import { sampleTerrainHeight } from './terrain.js';
import { getActiveTarget } from './missions.js';
import { computePapiLamps } from './worldMesh.js';

const FONT_MONO = '"Consolas", "SFMono-Regular", "Menlo", "Liberation Mono", monospace';
const FONT_UI = '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif';

const HUD_GREEN = '#34ff78';
const HUD_GREEN_SOFT = 'rgba(52, 255, 120, 0.78)';
const HUD_GREEN_BORDER = 'rgba(52, 255, 120, 0.45)';
const HUD_AMBER = '#ffb000';
const HUD_RED = '#ff2a3c';
const HUD_BG = 'rgba(5, 14, 10, 0.80)';
const HUD_BG_SOLID = 'rgba(4, 11, 8, 0.94)';

export class AvionicsHUD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.radarMapCanvas = this.bakeRadarTerrainMap(192);
  }

  // Pre-bake dark phosphor-green tactical terrain contour map once at startup.
  bakeRadarTerrainMap(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const span = WORLD.size;
    for (let py = 0; py < size; py++) {
      const wz = (py / (size - 1) - 0.5) * span;
      for (let px = 0; px < size; px++) {
        const wx = (px / (size - 1) - 0.5) * span;
        const h = sampleTerrainHeight(wx, wz);
        const o = (py * size + px) * 4;
        if (h <= 0.5) {
          img.data[o] = 3;
          img.data[o + 1] = 14;
          img.data[o + 2] = 9;
          img.data[o + 3] = 240;
        } else if (h < 130) {
          img.data[o] = 10;
          img.data[o + 1] = 54;
          img.data[o + 2] = 26;
          img.data[o + 3] = 246;
        } else if (h < 285) {
          img.data[o] = 20;
          img.data[o + 1] = 92;
          img.data[o + 2] = 44;
          img.data[o + 3] = 248;
        } else {
          img.data[o] = 56;
          img.data[o + 1] = 158;
          img.data[o + 2] = 86;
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

  render(camera, ac, mission, inputState, timeSec, showMouseReticle = false) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isCockpit = camera.mode === CAMERA_MODES.COCKPIT;
    const target = getActiveTarget(mission);
    const distToTargetM = v3Len(v3Sub([target.x, target.y, target.z], ac.pos));
    const bearingDeg = wrapAngleDeg((Math.atan2(target.x - ac.pos[0], -(target.z - ac.pos[2])) * 180) / Math.PI);

    // High-G blackout/redout physiological vignette
    if (Math.abs(ac.gLoad) > 5.0) {
      const intensity = clamp((Math.abs(ac.gLoad) - 5.0) / 4.2, 0, 0.52);
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, ac.gLoad < 0 ? `rgba(180,20,24,${intensity})` : `rgba(2,6,4,${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // 1. Center Collimated Combat HUD (Pitch Ladder, AoA/Mach/G, FPV, Target Lock-On Diamond, Mouse-Aim Reticle)
    if (camera.mode !== CAMERA_MODES.ORBIT) {
      this.drawPitchLadder(ctx, W, H, ac, isCockpit);
      this.drawFlightPathVector(ctx, W, H, camera, ac);
      this.drawTargetReticle(ctx, W, H, camera, target, distToTargetM, bearingDeg, timeSec);
      if (showMouseReticle && inputState.mouseYoke && inputState.mouseActive && !ac.onGround) {
        this.drawMouseAimReticle(ctx, W, H, inputState, isCockpit);
      }
    }

    // 2. Top Military Heading Tape (HDG)
    this.drawHeadingTape(ctx, W, ac.hdgDeg, bearingDeg);

    // 3. Left Airspeed Tape (IAS) & Right Altitude Tape (ALT)
    this.drawAirspeedTape(ctx, W, H, ac, isCockpit);
    this.drawAltitudeTape(ctx, W, H, ac, isCockpit);

    // 4. AWACS Tactical Comms & Mission Header Cards
    this.drawMissionHeaders(ctx, W, ac, mission, target, distToTargetM, inputState, camera.mode);

    // 5. Dual Bottom Combat Fighter MFDs (Left Radar Sweep | Center Master Status/PAPI | Right Live Jet Schematic)
    this.drawDualMfdConsole(ctx, W, H, ac, mission, target, distToTargetM, inputState, isCockpit, timeSec);

    // 6. Master Warnings & Gate Clearance Banner
    this.drawAlertsAndBanner(ctx, W, H, ac, mission, timeSec);
  }

  drawPitchLadder(ctx, W, H, ac, isCockpit) {
    const cx = W * 0.5;
    const cy = isCockpit ? H * 0.41 : H * 0.44;
    const pxPerDeg = H * 0.0115;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 185, cy - 135, 370, 265);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));

    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.shadowColor = 'rgba(0, 24, 8, 0.90)';
    ctx.shadowBlur = 5;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';

    for (let deg = -40; deg <= 40; deg += 5) {
      const y = (ac.pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > 152) continue;

      if (deg === 0) {
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(-142, y);
        ctx.lineTo(-32, y);
        ctx.moveTo(32, y);
        ctx.lineTo(142, y);
        ctx.stroke();
      } else {
        const half = deg % 10 === 0 ? 66 : 38;
        const tick = deg > 0 ? 8 : -8;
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

    // Fixed boresight waterline `- v -` + AoA `[ ]` bracket + inline MACH & G readouts
    ctx.save();
    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(0, 18, 6, 0.92)';
    ctx.shadowBlur = 5;

    ctx.beginPath();
    ctx.moveTo(cx - 24, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.lineTo(cx, cy + 7);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx + 24, cy);
    ctx.stroke();

    // Bank arc & roll pointer
    const arcR = 114;
    ctx.strokeStyle = 'rgba(52, 255, 120, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, degToRad(-135), degToRad(-45));
    ctx.stroke();
    for (const a of [-45, -30, -15, 0, 15, 30, 45]) {
      const rad = degToRad(-90 + a);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * arcR, cy + Math.sin(rad) * arcR);
      ctx.lineTo(cx + Math.cos(rad) * (arcR + (a === 0 ? 10 : 6)), cy + Math.sin(rad) * (arcR + (a === 0 ? 10 : 6)));
      ctx.stroke();
    }
    const bankRad = degToRad(-90 - clamp(ac.rollDeg, -45, 45));
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(bankRad) * (arcR - 2), cy + Math.sin(bankRad) * (arcR - 2), 4, 0, Math.PI * 2);
    ctx.fill();

    // Combat Fighter Left-of-Ladder AoA & G, Right-of-Ladder MACH readouts
    const mach = (ac.speedMps / 340).toFixed(2);
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = ac.stallWarning ? HUD_RED : HUD_GREEN;
    ctx.fillText(`α ${ac.alphaDeg.toFixed(1)}°`, cx - 142, cy - 18);
    ctx.fillStyle = ac.overGWarning ? HUD_RED : Math.abs(ac.gLoad) > 4.5 ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(`${ac.gLoad.toFixed(1)} G`, cx - 142, cy + 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = HUD_GREEN;
    ctx.fillText(`M ${mach}`, cx + 142, cy - 18);
    ctx.fillStyle = ac.afterburnerActive ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(ac.afterburnerActive ? 'A/B MAX' : `N1 ${Math.round(ac.throttle * 100)}%`, cx + 142, cy + 2);
    ctx.restore();
  }

  drawFlightPathVector(ctx, W, H, camera, ac) {
    if (ac.speedMps < 8) return;
    const velPoint = v3Add(ac.pos, [ac.vel[0] * 12, ac.vel[1] * 12, ac.vel[2] * 12]);
    const p = projectPoint(velPoint, camera.viewProj, W, H);
    if (!p.inFront) return;
    const x = clamp(p.x, W * 0.24, W * 0.76);
    const y = clamp(p.y, H * 0.20, H * 0.72);

    ctx.save();
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 2.0;
    ctx.shadowColor = 'rgba(0, 20, 8, 0.95)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 19, y);
    ctx.lineTo(x - 7, y);
    ctx.moveTo(x + 7, y);
    ctx.lineTo(x + 19, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y - 14);
    ctx.stroke();
    ctx.restore();
  }

  drawMouseAimReticle(ctx, W, H, inputState, isCockpit) {
    const cx = W * 0.5;
    const cy = isCockpit ? H * 0.41 : H * 0.44;
    const mx = (inputState.smoothMouseX * 0.5 + 0.5) * W;
    const my = (inputState.smoothMouseY * 0.5 + 0.5) * H;

    ctx.save();
    // Subtle dashed flight-director vector line from boresight to mouse reticle
    const dist = Math.hypot(mx - cx, my - cy);
    if (dist > 22) {
      ctx.strokeStyle = 'rgba(52, 255, 120, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Crisp War Thunder-style Mouse-Aim cursor ring with 4 micro ticks
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = 'rgba(0, 20, 8, 0.88)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(mx, my, 15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mx - 22, my); ctx.lineTo(mx - 12, my);
    ctx.moveTo(mx + 12, my); ctx.lineTo(mx + 22, my);
    ctx.moveTo(mx, my - 22); ctx.lineTo(mx, my - 12);
    ctx.moveTo(mx, my + 12); ctx.lineTo(mx, my + 22);
    ctx.stroke();

    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawTargetReticle(ctx, W, H, camera, target, distM, bearingDeg, timeSec) {
    const p = projectPoint([target.x, target.y, target.z], camera.viewProj, W, H);
    const nm = (distM * METERS_TO_NM).toFixed(1);
    const distLabel = distM < 900 ? `${Math.round(distM)}M` : `${nm} NM`;

    ctx.save();
    const accent = target.kind === 'runway' ? HUD_AMBER : HUD_GREEN;
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.shadowColor = 'rgba(0, 14, 6, 0.92)';
    ctx.shadowBlur = 6;

    if (p.inFront && p.x > 74 && p.x < W - 74 && p.y > 74 && p.y < H - 155) {
      const sz = target.kind === 'runway' ? 18 : 15;
      // Military Lock-On diamond + corner tracking brackets!
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - sz);
      ctx.lineTo(p.x + sz, p.y);
      ctx.lineTo(p.x, p.y + sz);
      ctx.lineTo(p.x - sz, p.y);
      ctx.closePath();
      ctx.stroke();

      // Animated subtle pulse corner ticks
      const b = sz + 7 + Math.sin(timeSec * 6) * 1.5;
      const t = 6;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x - b, p.y - b + t); ctx.lineTo(p.x - b, p.y - b); ctx.lineTo(p.x - b + t, p.y - b);
      ctx.moveTo(p.x + b - t, p.y - b); ctx.lineTo(p.x + b, p.y - b); ctx.lineTo(p.x + b, p.y - b + t);
      ctx.moveTo(p.x - b, p.y + b - t); ctx.lineTo(p.x - b, p.y + b); ctx.lineTo(p.x - b + t, p.y + b);
      ctx.moveTo(p.x + b - t, p.y + b); ctx.lineTo(p.x + b, p.y + b); ctx.lineTo(p.x + b, p.y + b - t);
      ctx.stroke();

      ctx.font = `bold 12px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`TGT ${target.label} · ${distLabel}`, p.x, p.y + b + 14);
    } else {
      // Off-boresight perimeter chevron
      const dx = p.inFront ? p.x - W * 0.5 : -(p.x - W * 0.5);
      const dy = p.inFront ? p.y - H * 0.45 : -(p.y - H * 0.45);
      const ang = Math.atan2(dy, dx);
      const ex = W * 0.5 + Math.cos(ang) * Math.min(W * 0.34, 325);
      const ey = H * 0.45 + Math.sin(ang) * Math.min(H * 0.28, 175);
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawHeadingTape(ctx, W, hdgDeg, bearingDeg) {
    const tapeW = Math.min(430, W * 0.36);
    const cx = W * 0.5;
    const topY = 14;
    const tapeH = 44;

    ctx.save();
    this.fillGlassBox(ctx, cx - tapeW * 0.5, topY, tapeW, tapeH, 7, HUD_BG, HUD_GREEN_BORDER);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - tapeW * 0.5 + 8, topY + 2, tapeW - 16, tapeH - 4);
    ctx.clip();

    const pxPerDeg = 4.6;
    const startDeg = Math.floor((hdgDeg - 50) / 5) * 5;
    const endDeg = Math.ceil((hdgDeg + 50) / 5) * 5;
    ctx.strokeStyle = HUD_GREEN_SOFT;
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
        ctx.fillStyle = HUD_AMBER;
        ctx.fillText(cardinals[wrapped], x, topY + 7);
      } else if (wrapped % 30 === 0) {
        ctx.fillStyle = '#c2ffd8';
        ctx.fillText(String(Math.round(wrapped / 10)).padStart(2, '0'), x, topY + 7);
      }
    }

    // Target bearing bug caret
    const diff = ((bearingDeg - hdgDeg + 540) % 360) - 180;
    const bx = clamp(cx + diff * pxPerDeg, cx - tapeW * 0.5 + 14, cx + tapeW * 0.5 - 14);
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.moveTo(bx, topY + tapeH - 2);
    ctx.lineTo(bx - 6, topY + tapeH - 11);
    ctx.lineTo(bx + 6, topY + tapeH - 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bold center HDG readout box
    const boxW = 108;
    const boxH = 30;
    this.fillGlassBox(ctx, cx - boxW * 0.5, topY + tapeH - 3, boxW, boxH, 5, HUD_BG_SOLID, HUD_GREEN, 2);
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HDG', cx - boxW * 0.5 + 8, topY + tapeH + 12);
    ctx.fillStyle = '#e8fff0';
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`, cx + boxW * 0.5 - 8, topY + tapeH + 12);
    ctx.restore();
  }

  drawAirspeedTape(ctx, W, H, ac, isCockpit) {
    const x = Math.max(20, W * 0.042);
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeW = 88;
    const tapeH = 224;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    this.fillGlassBox(ctx, x, topY, tapeW, tapeH, 7, HUD_BG, HUD_GREEN_BORDER);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, topY + 26, tapeW - 4, tapeH - 52);
    ctx.clip();
    const pxPerKt = 1.95;
    const baseKt = Math.floor((ac.iasKt - 60) / 10) * 10;
    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.fillStyle = '#c8ffdc';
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
      if (major) ctx.fillText(String(k), x + tapeW - 20, ty);
    }
    ctx.restore();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IAS  KT', x + tapeW * 0.5, topY + 14);

    // Bold current IAS digital box
    const boxW = 98;
    const boxH = 38;
    const boxCol = ac.stallWarning ? HUD_RED : HUD_GREEN;
    this.fillGlassBox(ctx, x - 4, cy - boxH * 0.5, boxW, boxH, 5, HUD_BG_SOLID, boxCol, 2.2);
    ctx.fillStyle = ac.stallWarning ? '#ff7078' : '#eafff2';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.iasKt)), x + boxW - 14, cy + 1);

    const mach = (ac.speedMps / 340).toFixed(2);
    ctx.fillStyle = '#8ef5b4';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`M ${mach} · α ${ac.alphaDeg.toFixed(0)}°`, x + tapeW * 0.5, topY + tapeH - 13);

    // Vertical thrust / A/B bar beside IAS tape
    const tx = x + tapeW + 8;
    const thW = 14;
    this.fillGlassBox(ctx, tx, topY, thW, tapeH, 4, HUD_BG, HUD_GREEN_BORDER);
    const fillFrac = clamp(ac.throttle / 1.2, 0, 1);
    const fillH = (tapeH - 8) * fillFrac;
    ctx.fillStyle = ac.afterburnerActive ? HUD_AMBER : HUD_GREEN;
    ctx.fillRect(tx + 3, topY + tapeH - 4 - fillH, thW - 6, fillH);

    // Status lamps below IAS tape
    const lampY = topY + tapeH + 10;
    this.drawLamp(ctx, x, lampY, 53, 22, ac.gearDown ? 'GEAR DN' : 'GEAR UP', ac.gearDown ? HUD_GREEN : '#4d6b58', ac.gearDown);
    this.drawLamp(ctx, x + 57, lampY, 53, 22, `FLP ${ac.flaps}`, ac.flaps > 0 ? HUD_AMBER : '#4d6b58', ac.flaps > 0);
    this.drawLamp(ctx, x, lampY + 26, 53, 22, 'AIRBRK', ac.airbrake ? HUD_AMBER : '#4d6b58', ac.airbrake);
    this.drawLamp(ctx, x + 57, lampY + 26, 53, 22, ac.afterburnerActive ? 'A/B MAX' : `THR ${Math.round(ac.throttle * 100)}%`, ac.afterburnerActive ? HUD_AMBER : HUD_GREEN, ac.afterburnerActive);
    ctx.restore();
  }

  drawAltitudeTape(ctx, W, H, ac, isCockpit) {
    const tapeW = 94;
    const x = W - Math.max(20, W * 0.042) - tapeW;
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeH = 224;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    this.fillGlassBox(ctx, x, topY, tapeW, tapeH, 7, HUD_BG, HUD_GREEN_BORDER);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, topY + 26, tapeW - 4, tapeH - 52);
    ctx.clip();
    const pxPerFt = 0.22;
    const baseFt = Math.floor((ac.altFt - 500) / 100) * 100;
    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.fillStyle = '#c8ffdc';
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
      if (major) ctx.fillText(String(f), x + 20, ty);
    }
    ctx.restore();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALT  FT', x + tapeW * 0.5, topY + 14);

    const boxW = 102;
    const boxH = 38;
    const altCol = ac.pullUpWarning ? HUD_RED : HUD_GREEN;
    this.fillGlassBox(ctx, x - 4, cy - boxH * 0.5, boxW, boxH, 5, HUD_BG_SOLID, altCol, 2.2);
    ctx.fillStyle = ac.pullUpWarning ? '#ff7078' : '#eafff2';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.altFt)), x + boxW - 12, cy + 1);

    const vsiSign = ac.vsiFpm >= 0 ? '+' : '';
    ctx.fillStyle = Math.abs(ac.vsiFpm) > 700 ? HUD_AMBER : '#8ef5b4';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`VSI ${vsiSign}${Math.round(ac.vsiFpm)}`, x + tapeW * 0.5, topY + tapeH - 13);

    const lampY = topY + tapeH + 10;
    const lowAgl = ac.aglFt < 260 && !ac.onGround;
    this.drawLamp(ctx, x, lampY, tapeW, 22, `RALT ${Math.round(ac.aglFt)} FT`, lowAgl ? HUD_AMBER : HUD_GREEN, lowAgl);
    const highG = Math.abs(ac.gLoad) > 5.5;
    this.drawLamp(ctx, x, lampY + 26, tapeW, 22, `LOAD ${ac.gLoad.toFixed(1)} G`, highG ? HUD_RED : HUD_GREEN, highG);
    ctx.restore();
  }

  drawMissionHeaders(ctx, W, ac, mission, target, distM, inputState, cameraMode) {
    ctx.save();
    // Top-Left AWACS Tactical Comms + Aircraft Callsign Card
    const lw = 286;
    this.fillGlassBox(ctx, 18, 14, lw, 60, 7, HUD_BG, HUD_GREEN_BORDER);
    const viewLabel = cameraMode === CAMERA_MODES.COCKPIT ? 'COCKPIT' : cameraMode === CAMERA_MODES.ORBIT ? 'RUNWAY' : 'CHASE';
    ctx.fillStyle = HUD_AMBER;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${ac.spec.name}  ·  ${viewLabel}`, 30, 21);

    ctx.fillStyle = '#eafff2';
    ctx.font = `700 14px ${FONT_UI}`;
    ctx.fillText(mission.def.name, 30, 36);

    // Live AWACS radio comms line
    const awacsMsg = ac.stoppedOnRunway
      ? `[TOWER] ${ac.spec.callsign} WELCOME HOME · TAXI APRON`
      : ac.lowFuelWarning
        ? '[OVERLORD] BINGO FUEL · RTB IMMEDIATELY'
        : ac.gearDown && distM < 1200
          ? `[TOWER] ${ac.spec.callsign} CLEARED FINAL RWY 09`
          : `[OVERLORD] ${ac.spec.callsign} · LOCK ${target.label}`;
    ctx.fillStyle = ac.lowFuelWarning ? HUD_AMBER : HUD_GREEN;
    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillText(awacsMsg, 30, 56);

    // Top-Right Progress, Timer, Score & Control Mode Card
    const rw = 258;
    const rx = W - rw - 18;
    this.fillGlassBox(ctx, rx, 14, rw, 60, 7, HUD_BG, HUD_GREEN_BORDER);
    const mins = Math.floor(mission.elapsedSec / 60);
    const secs = Math.floor(mission.elapsedSec % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`GATES ${mission.ringsCleared}/${mission.totalRings}`, rx + 14, 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c8ffdc';
    ctx.fillText(`T+ ${timeStr}`, rx + rw - 14, 22);

    ctx.textAlign = 'left';
    ctx.fillStyle = HUD_AMBER;
    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillText(`SCORE ${String(Math.round(mission.score)).padStart(5, '0')}`, rx + 14, 42);
    ctx.textAlign = 'right';
    ctx.fillStyle = inputState.mouseYoke ? HUD_GREEN : '#7fa88e';
    ctx.font = `bold 10.5px ${FONT_MONO}`;
    ctx.fillText(inputState.mouseYoke ? 'M-AIM: ON [M]' : 'M-AIM: OFF [M]', rx + rw - 14, 46);
    ctx.restore();
  }

  // Dual Fighter MFDs: Left = Rotating-Sweep Tactical Radar | Center = Master Status & PAPI | Right = Live Jet Schematic
  drawDualMfdConsole(ctx, W, H, ac, mission, target, distToTargetM, inputState, isCockpit, timeSec) {
    ctx.save();
    const panelH = isCockpit ? 176 : 144;
    const baseY = H - panelH - 12;

    if (isCockpit) {
      const dashW = Math.min(840, W - 40);
      const dashX = (W - dashW) * 0.5;
      this.fillGlassBox(ctx, dashX, baseY - 10, dashW, panelH + 18, 12, 'rgba(5, 11, 8, 0.94)', 'rgba(52, 255, 120, 0.52)', 2);
      ctx.fillStyle = 'rgba(255, 176, 0, 0.72)';
      ctx.fillRect(dashX + 26, baseY - 8, dashW - 52, 2.5);
    }

    const clusterW = isCockpit ? Math.min(800, W - 64) : Math.min(760, W - 56);
    const startX = (W - clusterW) * 0.5;
    const mfdSize = isCockpit ? 156 : 132;
    const mfdY = baseY + (panelH - mfdSize) * 0.5;

    // LEFT MFD: Phosphor-Green Rotating-Sweep Tactical Radar (with CVN-09 Carrier & Runways)
    this.drawTacticalRadarMfd(ctx, startX, mfdY, mfdSize, ac, mission, timeSec);

    // RIGHT MFD: Live Fighter Aircraft Blueprint Schematic (KF-21 / VX-14 / A-12)
    this.drawAircraftSchematicMfd(ctx, startX + clusterW - mfdSize, mfdY, mfdSize, ac);

    // CENTER CONSOLE: Master Annunciator Strip + PAPI + Compact Fuel / N1 / Hull Bars
    const midX = startX + mfdSize + 12;
    const midW = clusterW - mfdSize * 2 - 24;
    this.drawMasterStatusConsole(ctx, midX, mfdY, midW, mfdSize, ac, mission, target, distToTargetM, inputState, isCockpit);

    ctx.restore();
  }

  drawTacticalRadarMfd(ctx, x, y, size, ac, mission, timeSec) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const r = size * 0.44;
    const radarRangeM = 3600;

    ctx.save();
    this.fillGlassBox(ctx, x, y, size, size, 10, HUD_BG_SOLID, HUD_GREEN_BORDER, 1.8);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Heading-up rotated archipelago contour map
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.hdgDeg));
    const ppm = r / radarRangeM;
    const drawSpan = WORLD.size * ppm;
    ctx.drawImage(
      this.radarMapCanvas,
      -drawSpan * 0.5 - ac.pos[0] * ppm,
      -drawSpan * 0.5 - ac.pos[2] * ppm,
      drawSpan,
      drawSpan,
    );

    // Land runways (amber strips)
    for (const f of AIRFIELDS) {
      const rx = (f.x - ac.pos[0]) * ppm;
      const rz = (f.z - ac.pos[2]) * ppm;
      ctx.save();
      ctx.translate(rx, rz);
      ctx.rotate(degToRad(f.headingDeg));
      ctx.fillStyle = HUD_AMBER;
      ctx.fillRect(-2.2, -(f.length * 0.5) * ppm, 4.4, f.length * ppm);
      ctx.restore();
    }

    // Offshore Aircraft Carrier CVN-09 marker (bright cyan-white naval icon!)
    const cvX = (CARRIER.x - ac.pos[0]) * ppm;
    const cvZ = (CARRIER.z - ac.pos[2]) * ppm;
    ctx.save();
    ctx.translate(cvX, cvZ);
    ctx.rotate(degToRad(CARRIER.headingDeg));
    ctx.fillStyle = '#62f2ff';
    ctx.fillRect(-3.0, -5.5, 6.0, 11.0);
    ctx.restore();

    // Suspension bridge marker
    const brX = (BRIDGE.x - ac.pos[0]) * ppm;
    const brZ = (BRIDGE.z - ac.pos[2]) * ppm;
    ctx.fillStyle = '#ff7256';
    ctx.fillRect(brX - 4, brZ - 1.5, 8, 3);

    // Remaining mission target rings as glowing phosphor diamonds
    for (let i = mission.activeRingIndex; i < mission.def.rings.length; i++) {
      const ring = mission.def.rings[i];
      const rx = (ring.x - ac.pos[0]) * ppm;
      const rz = (ring.z - ac.pos[2]) * ppm;
      const isNext = i === mission.activeRingIndex;
      ctx.strokeStyle = isNext ? HUD_GREEN : 'rgba(52, 255, 120, 0.48)';
      ctx.lineWidth = isNext ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(rx, rz, isNext ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Live rotating military green radar sweep wedge!
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const sweepAng = (timeSec * 1.9) % (Math.PI * 2);
    const sweepGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    sweepGrad.addColorStop(0, 'rgba(52, 255, 120, 0.28)');
    sweepGrad.addColorStop(1, 'rgba(52, 255, 120, 0.04)');
    ctx.fillStyle = sweepGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sweepAng - 0.65, sweepAng);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 255, 120, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepAng) * r, cy + Math.sin(sweepAng) * r);
    ctx.stroke();
    ctx.restore();

    // Radar range rings, crosshairs, & center ownship chevron
    ctx.strokeStyle = 'rgba(52, 255, 120, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    ctx.fillStyle = '#eafff2';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RDR', x + 7, y + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#62f2ff';
    ctx.fillText('CVN', x + size - 7, y + 6);
    ctx.restore();
  }

  // Right MFD: Live Wireframe Fighter Blueprint (changes silhouette for KF-21, VX-14, A-12!)
  drawAircraftSchematicMfd(ctx, x, y, size, ac) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.52;
    const sc = size * 0.0056;

    ctx.save();
    this.fillGlassBox(ctx, x, y, size, size, 10, HUD_BG_SOLID, HUD_GREEN_BORDER, 1.8);

    // Header label with active jet code
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('SYS', x + 7, y + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = HUD_AMBER;
    ctx.fillText(ac.spec.id.toUpperCase(), x + size - 7, y + 6);

    // Hull health tint color
    const hullCol = ac.hull < 40 ? HUD_RED : ac.hull < 75 ? HUD_AMBER : HUD_GREEN;
    const fuelFill = clamp(ac.fuel / 100, 0, 1);

    ctx.save();
    ctx.translate(cx, cy);

    // Draw distinct vector top-down silhouette for active aircraft
    const drawPath = () => {
      ctx.beginPath();
      if (ac.aircraftId === 'vx14') {
        // VX-14 Canard Delta Interceptor silhouette
        ctx.moveTo(0, -68 * sc);
        ctx.lineTo(10 * sc, -38 * sc);
        ctx.lineTo(28 * sc, -26 * sc); // Right canard
        ctx.lineTo(12 * sc, -18 * sc);
        ctx.lineTo(56 * sc, 26 * sc);  // Delta wingtip
        ctx.lineTo(56 * sc, 36 * sc);
        ctx.lineTo(11 * sc, 34 * sc);
        ctx.lineTo(9 * sc, 54 * sc);
        ctx.lineTo(-9 * sc, 54 * sc);
        ctx.lineTo(-11 * sc, 34 * sc);
        ctx.lineTo(-56 * sc, 36 * sc);
        ctx.lineTo(-56 * sc, 26 * sc);
        ctx.lineTo(-12 * sc, -18 * sc);
        ctx.lineTo(-28 * sc, -26 * sc); // Left canard
        ctx.lineTo(-10 * sc, -38 * sc);
      } else if (ac.aircraftId === 'a12') {
        // A-12 Twin-Turbine Straight-Wing Striker silhouette
        ctx.moveTo(0, -60 * sc);
        ctx.lineTo(11 * sc, -30 * sc);
        ctx.lineTo(66 * sc, -12 * sc); // Wide straight wing
        ctx.lineTo(66 * sc, 10 * sc);
        ctx.lineTo(12 * sc, 16 * sc);
        ctx.lineTo(22 * sc, 24 * sc);  // High nacelle bulge
        ctx.lineTo(10 * sc, 42 * sc);
        ctx.lineTo(32 * sc, 44 * sc);  // Twin-fin tailplane
        ctx.lineTo(32 * sc, 56 * sc);
        ctx.lineTo(-32 * sc, 56 * sc);
        ctx.lineTo(-32 * sc, 44 * sc);
        ctx.lineTo(-10 * sc, 42 * sc);
        ctx.lineTo(-22 * sc, 24 * sc);
        ctx.lineTo(-12 * sc, 16 * sc);
        ctx.lineTo(-66 * sc, 10 * sc);
        ctx.lineTo(-66 * sc, -12 * sc);
        ctx.lineTo(-11 * sc, -30 * sc);
      } else {
        // KF-21 Vanguard Stealth Air-Superiority silhouette
        ctx.moveTo(0, -68 * sc);
        ctx.lineTo(12 * sc, -34 * sc);
        ctx.lineTo(58 * sc, 10 * sc);
        ctx.lineTo(58 * sc, 22 * sc);
        ctx.lineTo(16 * sc, 26 * sc);
        ctx.lineTo(34 * sc, 44 * sc);
        ctx.lineTo(34 * sc, 55 * sc);
        ctx.lineTo(12 * sc, 52 * sc);
        ctx.lineTo(0, 46 * sc);
        ctx.lineTo(-12 * sc, 52 * sc);
        ctx.lineTo(-34 * sc, 55 * sc);
        ctx.lineTo(-34 * sc, 44 * sc);
        ctx.lineTo(-16 * sc, 26 * sc);
        ctx.lineTo(-58 * sc, 22 * sc);
        ctx.lineTo(-58 * sc, 10 * sc);
        ctx.lineTo(-12 * sc, -34 * sc);
      }
      ctx.closePath();
    };

    // Clipped internal fuel tank fill inside aircraft silhouette!
    ctx.save();
    drawPath();
    ctx.clip();
    ctx.fillStyle = 'rgba(52, 255, 120, 0.12)';
    ctx.fillRect(-72 * sc, -72 * sc, 144 * sc, 144 * sc);
    const fillY = 58 * sc - fuelFill * 124 * sc;
    ctx.fillStyle = ac.fuel < 20 ? 'rgba(255, 42, 60, 0.45)' : 'rgba(52, 255, 120, 0.36)';
    ctx.fillRect(-72 * sc, fillY, 144 * sc, 140 * sc);
    ctx.restore();

    // Glowing phosphor wireframe outline
    drawPath();
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // Glowing afterburner / engine exhaust indicators at nozzles
    const thrGlow = clamp(ac.throttle / 1.2, 0.1, 1);
    ctx.fillStyle = ac.afterburnerActive ? HUD_AMBER : HUD_GREEN;
    if (ac.aircraftId === 'vx14') {
      ctx.fillRect(-4 * sc, 55 * sc, 8 * sc, (8 + thrGlow * 14) * sc);
    } else if (ac.aircraftId === 'a12') {
      ctx.fillRect(-19 * sc, 34 * sc, 6 * sc, (6 + thrGlow * 10) * sc);
      ctx.fillRect(13 * sc, 34 * sc, 6 * sc, (6 + thrGlow * 10) * sc);
    } else {
      ctx.fillRect(-11 * sc, 53 * sc, 6 * sc, (7 + thrGlow * 13) * sc);
      ctx.fillRect(5 * sc, 53 * sc, 6 * sc, (7 + thrGlow * 13) * sc);
    }
    ctx.restore();

    // Bottom hull & fuel numeric summary inside MFD
    ctx.fillStyle = hullCol;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`HULL ${Math.round(ac.hull)}%`, x + 7, y + size - 5);
    ctx.textAlign = 'right';
    ctx.fillStyle = ac.fuel < 20 ? HUD_RED : HUD_GREEN;
    ctx.fillText(`F ${Math.round(ac.fuel)}%`, x + size - 7, y + size - 5);
    ctx.restore();
  }

  drawMasterStatusConsole(ctx, x, y, w, h, ac, mission, target, distToTargetM, inputState, isCockpit) {
    ctx.save();
    this.fillGlassBox(ctx, x, y, w, h, 10, HUD_BG_SOLID, HUD_GREEN_BORDER, 1.8);

    const pad = 12;
    const field = AIRFIELDS.find((f) => f.id === mission.def.targetAirfieldId) ?? AIRFIELDS[0];
    const { lamps, glideAngleDeg } = computePapiLamps(field, ac.pos);

    // Row 1: Active Nav Waypoint + Live 4-Lamp PAPI Glideslope
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const distStr = distToTargetM < 900 ? `${Math.round(distToTargetM)}M` : `${(distToTargetM * METERS_TO_NM).toFixed(1)} NM`;
    ctx.fillText(`NAV ▶ ${target.label} (${distStr})`, x + pad, y + 9);

    const papiX = x + w - pad - 74;
    ctx.fillStyle = '#8ef5b4';
    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`PAPI ${glideAngleDeg.toFixed(1)}°`, papiX - 6, y + 10);
    for (let i = 0; i < 4; i++) {
      const isW = lamps[i].color[1] > 0.5;
      ctx.fillStyle = isW ? '#fffbe6' : '#ff323c';
      ctx.shadowColor = isW ? '#fffbe6' : '#ff323c';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(papiX + i * 18 + 8, y + 15, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Row 2: Compact Military Annunciator Tiles (A/B, GEAR, FLP, BRK, M-AIM, WARN)
    const tileY = y + 30;
    const tiles = [
      { label: 'A/B', lit: ac.afterburnerActive, col: HUD_AMBER },
      { label: 'GEAR', lit: ac.gearDown, col: HUD_GREEN },
      { label: `FLP${ac.flaps}`, lit: ac.flaps > 0, col: HUD_AMBER },
      { label: 'BRK', lit: ac.airbrake, col: HUD_AMBER },
      { label: 'M-AIM', lit: inputState.mouseYoke, col: HUD_GREEN },
      { label: 'WARN', lit: ac.stallWarning || ac.pullUpWarning || ac.overGWarning, col: HUD_RED },
    ];
    const tileGap = 5;
    const tileW = (w - pad * 2 - tileGap * (tiles.length - 1)) / tiles.length;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      this.drawLamp(ctx, x + pad + i * (tileW + tileGap), tileY, tileW, 20, t.label, t.lit ? t.col : '#446350', t.lit);
    }

    // Row 3..5: High-contrast segmented engine / fuel / G-load bars
    const barTop = y + (isCockpit ? 62 : 57);
    const rowH = isCockpit ? 29 : 23;
    const bars = [
      {
        label: 'ENG N1',
        value: clamp(ac.throttle / 1.2, 0, 1),
        text: ac.afterburnerActive ? `A/B ${Math.round(ac.throttle * 100)}%` : `${Math.round(ac.throttle * 100)}%`,
        color: ac.afterburnerActive ? HUD_AMBER : HUD_GREEN,
      },
      {
        label: 'FUEL',
        value: clamp(ac.fuel / 100, 0, 1),
        text: `${Math.round(ac.fuel)}%`,
        color: ac.fuel < 20 ? HUD_RED : ac.fuel < 40 ? HUD_AMBER : HUD_GREEN,
      },
      {
        label: 'G-LOAD',
        value: clamp(Math.abs(ac.gLoad) / 9.0, 0, 1),
        text: `${ac.gLoad.toFixed(1)} G`,
        color: Math.abs(ac.gLoad) > 6.5 ? HUD_RED : Math.abs(ac.gLoad) > 4.2 ? HUD_AMBER : HUD_GREEN,
      },
    ];

    const barStart = x + pad + 58;
    const barW = w - pad * 2 - 120;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const ry = barTop + i * rowH;
      ctx.fillStyle = '#8ef5b4';
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, x + pad, ry + 7);

      ctx.fillStyle = 'rgba(52, 255, 120, 0.12)';
      ctx.fillRect(barStart, ry + 2, barW, 10);
      ctx.fillStyle = b.color;
      ctx.fillRect(barStart, ry + 2, barW * b.value, 10);

      ctx.fillStyle = '#eafff2';
      ctx.textAlign = 'right';
      ctx.fillText(b.text, x + w - pad, ry + 7);
    }

    ctx.restore();
  }

  drawAlertsAndBanner(ctx, W, H, ac, mission, timeSec) {
    const cx = W * 0.5;
    const blink = Math.sin(timeSec * 12) > 0;
    const alerts = [];
    if (ac.stallWarning) alerts.push({ text: 'STALL — NOSE DOWN / ADD THRUST', col: HUD_RED });
    if (ac.pullUpWarning) alerts.push({ text: 'TERRAIN — PULL UP', col: HUD_RED });
    if (ac.overGWarning) alerts.push({ text: 'OVER-G LIMIT', col: HUD_RED });
    if (ac.lowFuelWarning) alerts.push({ text: 'BINGO FUEL — CONSERVE THRUST', col: HUD_AMBER });

    if (alerts.length > 0 && blink) {
      const a = alerts[0];
      const bw = 320;
      this.fillGlassBox(ctx, cx - bw * 0.5, 102, bw, 32, 6, 'rgba(32, 6, 8, 0.92)', a.col, 2);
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
      const bw = 350;
      this.fillGlassBox(ctx, cx - bw * 0.5, 144, bw, 34, 7, HUD_BG_SOLID, HUD_GREEN, 1.8);
      ctx.fillStyle = '#eafff2';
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
      4,
      lit ? 'rgba(9, 28, 16, 0.94)' : 'rgba(6, 14, 10, 0.72)',
      lit ? color : 'rgba(84, 130, 100, 0.30)',
      lit ? 1.6 : 1,
    );
    ctx.fillStyle = lit ? color : '#648571';
    ctx.font = `bold 10px ${FONT_MONO}`;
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
