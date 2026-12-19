// Kestrel Horizon V4 — Frameless Razor-Sharp Dark-Keylined Phosphor-Green HUD & Collimated 3D Cockpit HUD.
// - Chase View: Open vector readout brackets with inward pointer notches, dark keylines for maximum legibility
//   against bright sunset skies/clouds, decluttered primary-target lock brackets, hairline corner MFDs.
// - Cockpit View: True collimated green symbology framed strictly inside the 3D hexagonal HUD combiner glass,
//   omitting redundant 2D corner MFDs (3D cockpit dashboard renders live illuminated dual MFDs + UFC!).

import {
  CAMERA_MODES,
  ENEMY_CARRIER,
  FRIENDLY_CARRIER,
  FRIENDLY_ESCORTS,
  METERS_TO_NM,
} from './config.js';
import { clamp, degToRad, projectPoint, v3Add, v3Len, v3Scale, v3Sub, wrapAngleDeg } from './math3d.js';
import { computeCarrierPapi } from './aerodynamics.js';
import { getActiveNavTarget } from './missions.js';

const FONT_MONO = '"Consolas", "SFMono-Regular", "Menlo", "Liberation Mono", monospace';
const HUD_GREEN = '#4eff8c';
const HUD_GREEN_SOFT = 'rgba(78, 255, 140, 0.86)';
const HUD_AMBER = '#ffbe2e';
const HUD_RED = '#ff4852';
const HUD_LOCK_CORAL = '#ff6448';
const HUD_CYAN = '#52f6ff';
const HUD_KEYLINE = 'rgba(2, 12, 6, 0.90)';
const READOUT_BG = 'rgba(3, 14, 8, 0.42)';
const MFD_BG = 'rgba(3, 14, 9, 0.40)';
const MFD_BORDER = 'rgba(78, 255, 140, 0.72)';

export class AvionicsHUD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.isShotMode = typeof window !== 'undefined' && window.location.search.includes('shot=');
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  // Crisp dark-keylined military typography (razor-sharp legibility against bright dusk clouds & sun!)
  drawHudText(ctx, text, x, y, fillStyle, keyWidth = 2.4) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = HUD_KEYLINE;
    ctx.lineWidth = keyWidth;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fillStyle;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  render(camera, ac, mission, combat, inputState, timeSec, showMouseReticle = false) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isCockpit = camera.mode === CAMERA_MODES.COCKPIT;
    const isOrbit = camera.mode === CAMERA_MODES.ORBIT;
    const navTarget = getActiveNavTarget(mission, combat);
    const navBearingDeg = wrapAngleDeg((Math.atan2(navTarget.x - ac.pos[0], -(navTarget.z - ac.pos[2])) * 180) / Math.PI);

    // 1. Subtle peripheral Mach speed streaks in high-speed chase flight
    if (!isOrbit && !isCockpit && ac.speedStreakAlpha > 0.06) {
      this.drawMachSpeedStreaks(ctx, W, H, ac.speedStreakAlpha, timeSec);
    }

    // Physiological high-G vignette
    if (Math.abs(ac.gLoad) > 5.4) {
      const intensity = clamp((Math.abs(ac.gLoad) - 5.4) / 4.2, 0, 0.42);
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.28, W * 0.5, H * 0.5, W * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, ac.gLoad < 0 ? `rgba(180,20,24,${intensity})` : `rgba(2,6,4,${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Cockpit Collimated Combiner HUD vs Open Chase Combat HUD
    if (isCockpit) {
      this.drawCollimatedCockpitHud(ctx, W, H, camera, ac, mission, combat, navBearingDeg, inputState, showMouseReticle);
      this.drawTopTelemetry(ctx, W, ac, mission, combat, camera.mode, true);
      if (!this.isShotMode) this.drawLiveObjectiveBar(ctx, W, H, ac, mission, combat, true);
      this.drawAlertsAndBanner(ctx, W, H, ac, mission, combat, timeSec, true);
      return;
    }

    if (!isOrbit) {
      this.drawPitchLadder(ctx, W, H, ac);
      this.drawFlightPathVector(ctx, W, H, camera, ac);
      this.drawCombatTargets(ctx, W, H, camera, ac, mission, combat, navTarget, timeSec);
      if (showMouseReticle && inputState.mouseYoke && inputState.mouseActive && !ac.onGround) {
        this.drawMouseAimReticle(ctx, W, H, inputState);
      }

      // Frameless open vector HUD scales flanking the central sight
      this.drawHeadingTape(ctx, W, H, ac.hdgDeg, navBearingDeg);
      this.drawAirspeedTape(ctx, W, H, ac);
      this.drawAltitudeTape(ctx, W, H, ac);
    }

    // Top tactical telemetry & live mission objective / carrier landing director
    this.drawTopTelemetry(ctx, W, ac, mission, combat, camera.mode, false);
    if (!this.isShotMode && !isOrbit) {
      this.drawLiveObjectiveBar(ctx, W, H, ac, mission, combat, false);
    }

    // Hairline transparent corner MFDs (Bottom-Left Radar, Bottom-Right Aircraft / MSL Schematic)
    this.drawNavalRadarMfd(ctx, 20, H - 148, 130, ac, combat, timeSec);
    this.drawSystemsMfd(ctx, W - 236, H - 148, 216, 130, ac, mission);

    // Warnings & mission banners
    this.drawAlertsAndBanner(ctx, W, H, ac, mission, combat, timeSec, false);
  }

  // ===========================================================================
  // TRUE COLLIMATED COCKPIT HUD (Framed strictly inside 3D Hexagonal Glass!)
  // ===========================================================================
  drawCollimatedCockpitHud(ctx, W, H, camera, ac, mission, combat, navBearingDeg, inputState, showMouseReticle) {
    const cx = W * 0.5;
    const cy = H * 0.49;
    const glassHalfW = Math.min(126, W * 0.098);
    const glassTop = H * 0.315;
    const glassBot = H * 0.665;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - glassHalfW * 0.50, glassTop);
    ctx.lineTo(cx + glassHalfW * 0.50, glassTop);
    ctx.lineTo(cx + glassHalfW * 0.96, H * 0.385);
    ctx.lineTo(cx + glassHalfW * 0.94, H * 0.605);
    ctx.lineTo(cx + glassHalfW * 0.60, glassBot);
    ctx.lineTo(cx - glassHalfW * 0.60, glassBot);
    ctx.lineTo(cx - glassHalfW * 0.94, H * 0.605);
    ctx.lineTo(cx - glassHalfW * 0.96, H * 0.385);
    ctx.closePath();
    ctx.clip();

    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    // 1. Compact Collimated Heading Scale near top of hexagonal glass
    const hdgY = H * 0.365;
    const hdgW = glassHalfW * 1.12;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - hdgW * 0.5, hdgY);
    ctx.lineTo(cx + hdgW * 0.5, hdgY);
    ctx.stroke();

    const pxPerDegH = 2.6;
    const startH = Math.floor((ac.hdgDeg - 25) / 5) * 5;
    const endH = Math.ceil((ac.hdgDeg + 25) / 5) * 5;
    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let d = startH; d <= endH; d += 5) {
      const tx = cx + (d - ac.hdgDeg) * pxPerDegH;
      if (Math.abs(tx - cx) > hdgW * 0.48) continue;
      const wDeg = wrapAngleDeg(d);
      const major = wDeg % 10 === 0;
      ctx.lineWidth = major ? 1.45 : 0.95;
      ctx.beginPath();
      ctx.moveTo(tx, hdgY - (major ? 7 : 4));
      ctx.lineTo(tx, hdgY);
      ctx.stroke();
      if (major) {
        this.drawHudText(ctx, String(Math.round(wDeg / 10)).padStart(2, '0'), tx, hdgY - 8, HUD_GREEN, 2.2);
      }
    }
    ctx.beginPath();
    ctx.moveTo(cx, hdgY + 1);
    ctx.lineTo(cx - 4, hdgY + 7);
    ctx.lineTo(cx + 4, hdgY + 7);
    ctx.closePath();
    ctx.stroke();

    const bDiff = ((navBearingDeg - ac.hdgDeg + 540) % 360) - 180;
    const bx = clamp(cx + bDiff * pxPerDegH, cx - hdgW * 0.46, cx + hdgW * 0.46);
    ctx.fillStyle = HUD_GREEN;
    ctx.beginPath();
    ctx.moveTo(bx, hdgY);
    ctx.lineTo(bx - 3.5, hdgY - 5);
    ctx.lineTo(bx + 3.5, hdgY - 5);
    ctx.closePath();
    ctx.fill();

    // 2. Compact Collimated Pitch Ladder & Horizon Line inside glass center
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 66, cy - 76, 132, 152);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));

    const pxPerDegP = H * 0.0125;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    for (let deg = -20; deg <= 20; deg += 5) {
      const y = (ac.pitchDeg - deg) * pxPerDegP;
      if (Math.abs(y) > 74) continue;
      if (deg === 0) {
        ctx.lineWidth = 1.6;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(-58, y); ctx.lineTo(-16, y);
        ctx.moveTo(16, y); ctx.lineTo(58, y);
        ctx.stroke();
      } else {
        const hw = deg % 10 === 0 ? 32 : 20;
        const tick = deg > 0 ? 5 : -5;
        ctx.lineWidth = 1.25;
        ctx.setLineDash(deg < 0 ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(-hw, y); ctx.lineTo(-14, y);
        ctx.moveTo(-hw, y); ctx.lineTo(-hw, y + tick);
        ctx.moveTo(14, y); ctx.lineTo(hw, y);
        ctx.moveTo(hw, y); ctx.lineTo(hw, y + tick);
        ctx.stroke();
        ctx.setLineDash([]);
        if (deg % 10 === 0) {
          ctx.textAlign = 'right';
          this.drawHudText(ctx, String(deg), -hw - 4, y, HUD_GREEN, 2.0);
          ctx.textAlign = 'left';
          this.drawHudText(ctx, String(deg), hw + 4, y, HUD_GREEN, 2.0);
        }
      }
    }
    ctx.restore();

    // 3. Velocity Vector (FPV) + Carrier Glideslope E-Bracket aligned to carrier deck aimpoint!
    if (ac.speedMps > 6) {
      const velPoint = v3Add(ac.pos, [ac.vel[0] * 12, ac.vel[1] * 12, ac.vel[2] * 12]);
      const p = projectPoint(velPoint, camera.viewProj, W, H);
      const fx = p.inFront ? clamp(p.x, cx - 52, cx + 52) : cx;
      const fy = p.inFront ? clamp(p.y, cy - 52, cy + 56) : cy;

      ctx.strokeStyle = HUD_GREEN;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
      ctx.moveTo(fx - 15, fy); ctx.lineTo(fx - 5.5, fy);
      ctx.moveTo(fx + 5.5, fy); ctx.lineTo(fx + 15, fy);
      ctx.moveTo(fx, fy - 5.5); ctx.lineTo(fx, fy - 11);
      ctx.stroke();

      if (ac.gearDown) {
        const aoaErr = clamp((ac.alphaDeg - 7.0) * 3.0, -18, 18);
        const ex = fx - 21;
        const ey = fy + aoaErr;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(ex + 5, ey - 10); ctx.lineTo(ex, ey - 10);
        ctx.lineTo(ex, ey + 10); ctx.lineTo(ex + 5, ey + 10);
        ctx.moveTo(ex, ey); ctx.lineTo(ex + 5, ey);
        ctx.stroke();
      }
    }

    // 4. Compact Collimated IAS & ALT Readout Brackets tucked safely clear of the 3D combiner stanchions
    const iasX = cx - glassHalfW * 0.42;
    const altX = cx + glassHalfW * 0.42;
    const boxW = 44;
    const boxH = 20;

    this.drawPointerBracket(ctx, iasX - boxW + 4, cy - boxH * 0.5, boxW, boxH, 'right', READOUT_BG, HUD_GREEN, 1.3);
    ctx.font = `bold 12.5px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    this.drawHudText(ctx, String(Math.round(ac.iasKt)), iasX - 4, cy + 0.5, '#eafff2', 2.2);

    ctx.font = `bold 9px ${FONT_MONO}`;
    this.drawHudText(ctx, `α ${ac.alphaDeg.toFixed(1)}`, iasX - 2, cy + 20, HUD_GREEN, 2.0);
    this.drawHudText(ctx, `M${ac.mach.toFixed(2)}`, iasX - 2, cy - 20, HUD_GREEN, 2.0);

    this.drawPointerBracket(ctx, altX - 4, cy - boxH * 0.5, boxW, boxH, 'left', READOUT_BG, HUD_GREEN, 1.3);
    ctx.font = `bold 12.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    this.drawHudText(ctx, String(Math.round(ac.altFt)), altX + 4, cy + 0.5, '#eafff2', 2.2);

    ctx.font = `bold 9px ${FONT_MONO}`;
    this.drawHudText(ctx, `R${Math.round(ac.aglFt)}`, altX + 2, cy + 20, HUD_GREEN, 2.0);
    this.drawHudText(ctx, `${ac.gLoad.toFixed(1)}G`, altX + 2, cy - 20, HUD_GREEN, 2.0);

    // 5. Lower-glass ILS / Gear & Carrier Status Bar
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    const cfgLine = ac.gearDown ? `LDG · FLP ${ac.flaps} · HOOK DN` : `NAV · N1 ${Math.round(ac.throttle * 100)}%`;
    this.drawHudText(ctx, cfgLine, cx, glassBot - 28, HUD_GREEN, 2.2);

    if (showMouseReticle && inputState.mouseYoke && inputState.mouseActive && !ac.onGround) {
      const mx = clamp((inputState.smoothMouseX * 0.5 + 0.5) * W, cx - glassHalfW * 0.8, cx + glassHalfW * 0.8);
      const my = clamp((inputState.smoothMouseY * 0.5 + 0.5) * H, glassTop + 14, glassBot - 14);
      ctx.strokeStyle = HUD_GREEN_SOFT;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMachSpeedStreaks(ctx, W, H, alpha, timeSec) {
    const cx = W * 0.5;
    const cy = H * 0.44;
    ctx.save();
    ctx.strokeStyle = `rgba(232, 248, 255, ${(alpha * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    const count = 22;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.sin(i * 3.1) * 0.08;
      const phase = (timeSec * 3.6 + i * 0.37) % 1;
      const r0 = Math.min(W, H) * (0.40 + phase * 0.22);
      const r1 = r0 + 42 + alpha * 54;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPitchLadder(ctx, W, H, ac) {
    const cx = W * 0.5;
    const cy = H * 0.43;
    const pxPerDeg = H * 0.0112;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 140, cy - 116, 280, 232);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));

    ctx.strokeStyle = HUD_GREEN;
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';

    for (let deg = -40; deg <= 40; deg += 5) {
      const y = (ac.pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > 125) continue;

      if (deg === 0) {
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-104, y); ctx.lineTo(-28, y);
        ctx.moveTo(28, y); ctx.lineTo(104, y);
        ctx.stroke();
      } else {
        const half = deg % 10 === 0 ? 54 : 30;
        const tick = deg > 0 ? 6 : -6;
        ctx.lineWidth = 1.35;
        ctx.setLineDash(deg < 0 ? [6, 5] : []);

        ctx.beginPath();
        ctx.moveTo(-half, y); ctx.lineTo(-22, y);
        ctx.moveTo(-half, y); ctx.lineTo(-half, y + tick);
        ctx.moveTo(22, y); ctx.lineTo(half, y);
        ctx.moveTo(half, y); ctx.lineTo(half, y + tick);
        ctx.stroke();
        ctx.setLineDash([]);

        if (deg % 10 === 0) {
          const label = String(deg);
          ctx.textAlign = 'right';
          this.drawHudText(ctx, label, -half - 6, y, HUD_GREEN, 2.2);
          ctx.textAlign = 'left';
          this.drawHudText(ctx, label, half + 6, y, HUD_GREEN, 2.2);
        }
      }
    }
    ctx.restore();

    // Fixed boresight waterline + crisp open corner sight brackets
    ctx.save();
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.75;
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    ctx.beginPath();
    ctx.moveTo(cx - 18, cy); ctx.lineTo(cx - 6, cy);
    ctx.lineTo(cx, cy + 5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 18, cy);
    ctx.stroke();

    const fx = 66;
    const fy = 104;
    const leg = 14;
    ctx.strokeStyle = 'rgba(78, 255, 140, 0.62)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - fx, cy - fy + leg); ctx.lineTo(cx - fx, cy - fy); ctx.lineTo(cx - fx + leg, cy - fy);
    ctx.moveTo(cx + fx - leg, cy - fy); ctx.lineTo(cx + fx, cy - fy); ctx.lineTo(cx + fx, cy - fy + leg);
    ctx.moveTo(cx - fx, cy + fy - leg); ctx.lineTo(cx - fx, cy + fy); ctx.lineTo(cx - fx + leg, cy + fy);
    ctx.moveTo(cx + fx - leg, cy + fy); ctx.lineTo(cx + fx, cy + fy); ctx.lineTo(cx + fx, cy + fy - leg);
    ctx.stroke();
    ctx.restore();
  }

  drawFlightPathVector(ctx, W, H, camera, ac) {
    if (ac.speedMps < 8) return;
    const velPoint = v3Add(ac.pos, [ac.vel[0] * 12, ac.vel[1] * 12, ac.vel[2] * 12]);
    const p = projectPoint(velPoint, camera.viewProj, W, H);
    if (!p.inFront) return;
    const x = clamp(p.x, W * 0.28, W * 0.72);
    const y = clamp(p.y, H * 0.22, H * 0.68);

    ctx.save();
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.75;
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.moveTo(x - 16, y); ctx.lineTo(x - 6.5, y);
    ctx.moveTo(x + 6.5, y); ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y - 6.5); ctx.lineTo(x, y - 13);
    ctx.stroke();
    ctx.restore();
  }

  drawCombatTargets(ctx, W, H, camera, ac, mission, combat, navTarget, timeSec) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    const lockedId = combat?.lockedTarget?.id ?? null;
    const isLocked = Boolean(combat?.lockedTarget?.locked);
    const drawnLabels = [];

    const hasNearbyLabel = (px, py, minDist = 85) =>
      drawnLabels.some((pt) => Math.hypot(pt.x - px, pt.y - py) < minDist);

    const drawEnemyMarker = (id, name, pos, vel, isShip, activeLock, hp, maxHp, hitFlashTimer) => {
      const p = projectPoint(pos, camera.viewProj, W, H);
      const dist = v3Len(v3Sub(pos, ac.pos));
      const distStr = dist < 950 ? `${Math.round(dist)}M` : `${(dist * METERS_TO_NM).toFixed(1)}NM`;
      const flashing = hitFlashTimer > 0.01;
      const col = flashing
        ? '#fff6cc'
        : activeLock && isLocked
          ? HUD_LOCK_CORAL
          : activeLock
            ? HUD_AMBER
            : isShip
              ? 'rgba(255, 144, 78, 0.86)'
              : 'rgba(78, 255, 140, 0.82)';

      if (p.inFront && p.x > 64 && p.x < W - 64 && p.y > 58 && p.y < H - 154) {
        ctx.strokeStyle = col;
        const sz = activeLock ? 15 : isShip ? 9 : 8;
        ctx.lineWidth = flashing ? 2.6 : activeLock ? 1.9 : 1.35;

        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz);
        ctx.lineTo(p.x + sz, p.y);
        ctx.lineTo(p.x, p.y + sz);
        ctx.lineTo(p.x - sz, p.y);
        ctx.closePath();
        ctx.stroke();

        // Sleek Live Target Hull HP Bar directly beneath locked or damaged enemy targets!
        const hpRatio = maxHp > 0 ? clamp(hp / maxHp, 0, 1) : 1;
        if (activeLock || hpRatio < 0.99) {
          const barW = isShip ? 52 : 34;
          const barH = isShip ? 5 : 4;
          const barX = p.x - barW * 0.5;
          const barY = p.y + (activeLock ? sz + 26 : sz + 6);
          ctx.fillStyle = 'rgba(2, 10, 6, 0.78)';
          ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
          ctx.fillStyle = flashing ? '#ffffff' : hpRatio < 0.35 ? HUD_RED : hpRatio < 0.68 ? HUD_AMBER : HUD_GREEN;
          ctx.fillRect(barX, barY, barW * hpRatio, barH);
        }

        if (activeLock) {
          const b = sz + 6 + (isLocked ? Math.sin(timeSec * 14) * 1.6 : 0);
          const t = 6;
          ctx.beginPath();
          ctx.moveTo(p.x - b, p.y - b + t); ctx.lineTo(p.x - b, p.y - b); ctx.lineTo(p.x - b + t, p.y - b);
          ctx.moveTo(p.x + b - t, p.y - b); ctx.lineTo(p.x + b, p.y - b); ctx.lineTo(p.x + b, p.y - b + t);
          ctx.moveTo(p.x - b, p.y + b - t); ctx.lineTo(p.x - b, p.y + b); ctx.lineTo(p.x - b + t, p.y + b);
          ctx.moveTo(p.x + b - t, p.y + b); ctx.lineTo(p.x + b, p.y + b); ctx.lineTo(p.x + b, p.y + b - t);
          ctx.stroke();

          if (!isShip && vel) {
            const tof = clamp(dist / 760, 0.1, 2.0);
            const leadPos = v3Add(pos, v3Scale(vel, tof));
            const lp = projectPoint(leadPos, camera.viewProj, W, H);
            if (lp.inFront && Math.hypot(lp.x - p.x, lp.y - p.y) > 10) {
              ctx.strokeStyle = 'rgba(255, 226, 102, 0.85)';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.arc(lp.x, lp.y, 5, 0, Math.PI * 2);
              ctx.moveTo(p.x, p.y); ctx.lineTo(lp.x, lp.y);
              ctx.stroke();
            }
          }

          ctx.font = `bold 11px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          this.drawHudText(ctx, 'TGT', p.x, p.y - b - 4, col, 2.5);
          ctx.textBaseline = 'top';
          this.drawHudText(ctx, isLocked ? `LOCK · ${distStr}` : `${name} ${distStr}`, p.x, p.y + b + 5, col, 2.5);
          drawnLabels.push({ x: p.x, y: p.y });
        }
      } else if (activeLock) {
        const dx = p.inFront ? p.x - W * 0.5 : -(p.x - W * 0.5);
        const dy = p.inFront ? p.y - H * 0.44 : -(p.y - H * 0.44);
        const ang = Math.atan2(dy, dx);
        const ex = W * 0.5 + Math.cos(ang) * Math.min(W * 0.32, 300);
        const ey = H * 0.44 + Math.sin(ang) * Math.min(H * 0.26, 165);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    if (combat && mission.def.mode !== 'recovery') {
      for (const f of combat.enemyFighters) {
        if (f.alive && f.id === lockedId) drawEnemyMarker(f.id, f.callsign, f.pos, f.vel, false, true, f.hp, f.maxHp, f.hitFlashTimer);
      }
      for (const s of combat.enemyShips) {
        if (s.alive && s.id === lockedId) drawEnemyMarker(s.id, s.name, [s.pos[0], s.pos[1] + 16, s.pos[2]], null, true, true, s.hp, s.maxHp, s.hitFlashTimer);
      }
      for (const f of combat.enemyFighters) {
        if (f.alive && f.id !== lockedId) drawEnemyMarker(f.id, f.callsign, f.pos, f.vel, false, false, f.hp, f.maxHp, f.hitFlashTimer);
      }
      for (const s of combat.enemyShips) {
        if (s.alive && s.id !== lockedId) drawEnemyMarker(s.id, s.name, [s.pos[0], s.pos[1] + 16, s.pos[2]], null, true, false, s.hp, s.maxHp, s.hitFlashTimer);
      }
    }

    if (navTarget && (navTarget.kind === 'ring' || navTarget.kind === 'carrier')) {
      const p = projectPoint([navTarget.x, navTarget.y, navTarget.z], camera.viewProj, W, H);
      if (p.inFront && p.x > 64 && p.x < W - 64 && p.y > 58 && p.y < H - 154) {
        const dist = v3Len(v3Sub([navTarget.x, navTarget.y, navTarget.z], ac.pos));
        const dStr = dist < 950 ? `${Math.round(dist)}M` : `${(dist * METERS_TO_NM).toFixed(1)}NM`;
        const col = navTarget.kind === 'carrier' ? HUD_AMBER : HUD_GREEN;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        const sz = 11;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz); ctx.lineTo(p.x + sz, p.y);
        ctx.lineTo(p.x, p.y + sz); ctx.lineTo(p.x - sz, p.y);
        ctx.closePath();
        ctx.stroke();

        if (!hasNearbyLabel(p.x, p.y, 85)) {
          ctx.font = `bold 10.5px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          this.drawHudText(ctx, `${navTarget.label} · ${dStr}`, p.x, p.y + sz + 5, col, 2.3);
          drawnLabels.push({ x: p.x, y: p.y });
        }
      }
    }

    // Visceral Animated Target-Projected Hit-Marker X & Kill Diamond + Score Pop!
    if (combat && combat.lastHitTimer > 0 && combat.lastHitTargetPos) {
      const hp = projectPoint(combat.lastHitTargetPos, camera.viewProj, W, H);
      if (hp.inFront && hp.x > 30 && hp.x < W - 30 && hp.y > 30 && hp.y < H - 30) {
        const isKill = Boolean(combat.lastHitWasKill);
        const maxDur = isKill ? 1.15 : 0.34;
        const frac = clamp(combat.lastHitTimer / maxDur, 0, 1); // 1 -> 0
        const snap = 1 - frac;

        ctx.save();
        ctx.globalAlpha = clamp(frac * 1.4, 0, 1);
        const inner = (isKill ? 7 : 5) + (1 - snap) * 6;
        const outer = inner + (isKill ? 15 : 9);

        // Dark keyline X behind bright blades
        ctx.strokeStyle = HUD_KEYLINE;
        ctx.lineWidth = isKill ? 5.2 : 4.0;
        ctx.beginPath();
        ctx.moveTo(hp.x - outer, hp.y - outer); ctx.lineTo(hp.x - inner, hp.y - inner);
        ctx.moveTo(hp.x + outer, hp.y - outer); ctx.lineTo(hp.x + inner, hp.y - inner);
        ctx.moveTo(hp.x - outer, hp.y + outer); ctx.lineTo(hp.x - inner, hp.y + inner);
        ctx.moveTo(hp.x + outer, hp.y + outer); ctx.lineTo(hp.x + inner, hp.y + inner);
        ctx.stroke();

        ctx.strokeStyle = isKill ? '#ff4448' : '#fff0a8';
        ctx.lineWidth = isKill ? 3.0 : 2.2;
        ctx.stroke();

        if (isKill) {
          // Expanding gold-crimson kill diamond flash + floating score pop!
          const dSz = 16 + snap * 36;
          ctx.strokeStyle = '#ffbe2e';
          ctx.lineWidth = 2.0;
          ctx.globalAlpha = clamp(frac * 1.15, 0, 1);
          ctx.beginPath();
          ctx.moveTo(hp.x, hp.y - dSz);
          ctx.lineTo(hp.x + dSz, hp.y);
          ctx.lineTo(hp.x, hp.y + dSz);
          ctx.lineTo(hp.x - dSz, hp.y);
          ctx.closePath();
          ctx.stroke();

          if (combat.lastHitText) {
            ctx.font = `bold 13px ${FONT_MONO}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            this.drawHudText(ctx, combat.lastHitText, hp.x, hp.y - 22 - snap * 24, '#ffd24c', 2.8);
          }
        }
        ctx.restore();
      }
    }

    // Secondary tight micro-tick around center boresight for instant tactile feedback
    if (combat && combat.hitMarkerTimer > 0) {
      const cx = W * 0.5;
      const cy = H * 0.43;
      const isKill = Boolean(combat.lastHitWasKill);
      ctx.save();
      ctx.strokeStyle = isKill ? HUD_LOCK_CORAL : '#fff0a8';
      ctx.lineWidth = isKill ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 10); ctx.lineTo(cx - 4, cy - 4);
      ctx.moveTo(cx + 10, cy - 10); ctx.lineTo(cx + 4, cy - 4);
      ctx.moveTo(cx - 10, cy + 10); ctx.lineTo(cx - 4, cy + 4);
      ctx.moveTo(cx + 10, cy + 10); ctx.lineTo(cx + 4, cy + 4);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  drawMouseAimReticle(ctx, W, H, inputState) {
    const cx = W * 0.5;
    const cy = H * 0.43;
    const mx = (inputState.smoothMouseX * 0.5 + 0.5) * W;
    const my = (inputState.smoothMouseY * 0.5 + 0.5) * H;

    ctx.save();
    if (Math.hypot(mx - cx, my - cy) > 22) {
      ctx.strokeStyle = 'rgba(78, 255, 140, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.arc(mx, my, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 20, my); ctx.lineTo(mx - 11, my);
    ctx.moveTo(mx + 11, my); ctx.lineTo(mx + 20, my);
    ctx.moveTo(mx, my - 20); ctx.lineTo(mx, my - 11);
    ctx.moveTo(mx, my + 11); ctx.lineTo(mx, my + 20);
    ctx.stroke();
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.arc(mx, my, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Frameless Top Heading Scale floating cleanly above center sight
  drawHeadingTape(ctx, W, H, hdgDeg, bearingDeg) {
    const cx = W * 0.5;
    const tapeW = Math.min(260, W * 0.22);
    const baseY = Math.max(54, H * 0.195);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - tapeW * 0.5, baseY);
    ctx.lineTo(cx + tapeW * 0.5, baseY);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - tapeW * 0.5, baseY - 34, tapeW, 38);
    ctx.clip();

    const pxPerDeg = 4.2;
    const startDeg = Math.floor((hdgDeg - 38) / 5) * 5;
    const endDeg = Math.ceil((hdgDeg + 38) / 5) * 5;
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = startDeg; d <= endDeg; d += 5) {
      const x = cx + (d - hdgDeg) * pxPerDeg;
      const wrapped = wrapAngleDeg(d);
      const major = wrapped % 10 === 0;
      ctx.strokeStyle = HUD_GREEN;
      ctx.lineWidth = major ? 1.55 : 1.0;
      ctx.beginPath();
      ctx.moveTo(x, baseY - (major ? 10 : 6));
      ctx.lineTo(x, baseY);
      ctx.stroke();

      if (cardinals[wrapped]) {
        this.drawHudText(ctx, cardinals[wrapped], x, baseY - 12, HUD_AMBER, 2.4);
      } else if (wrapped % 30 === 0) {
        this.drawHudText(ctx, String(Math.round(wrapped / 10)).padStart(2, '0'), x, baseY - 12, HUD_GREEN, 2.4);
      }
    }

    const diff = ((bearingDeg - hdgDeg + 540) % 360) - 180;
    const bx = clamp(cx + diff * pxPerDeg, cx - tapeW * 0.5 + 8, cx + tapeW * 0.5 - 8);
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.moveTo(bx, baseY); ctx.lineTo(bx - 5, baseY - 7); ctx.lineTo(bx + 5, baseY - 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.moveTo(cx - 5, baseY + 7);
    ctx.lineTo(cx, baseY + 1);
    ctx.lineTo(cx + 5, baseY + 7);
    ctx.stroke();

    const bw = 56;
    const bh = 20;
    this.drawPointerBracket(ctx, cx - bw * 0.5, baseY + 9, bw, bh, 'none', READOUT_BG, HUD_GREEN, 1.3);
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.drawHudText(ctx, `${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`, cx, baseY + 19.5, '#eafff2', 2.2);
    ctx.restore();
  }

  // Frameless Left Airspeed Scale (dark-keylined digits for razor clarity!)
  drawAirspeedTape(ctx, W, H, ac) {
    const cx = W * 0.5;
    const spineX = cx - Math.min(182, W * 0.145);
    const cy = H * 0.43;
    const tapeH = 192;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(spineX, topY);
    ctx.lineTo(spineX, topY + tapeH);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(spineX - 78, topY, 82, tapeH);
    ctx.clip();
    const pxPerKt = 1.85;
    const baseKt = Math.floor((ac.iasKt - 60) / 10) * 10;
    ctx.strokeStyle = HUD_GREEN;
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = Math.max(0, baseKt); k <= ac.iasKt + 70; k += 10) {
      const ty = cy - (k - ac.iasKt) * pxPerKt;
      if (Math.abs(ty - cy) < 16) continue;
      const major = k % 20 === 0;
      ctx.lineWidth = major ? 1.55 : 1.0;
      ctx.beginPath();
      ctx.moveTo(spineX - (major ? 11 : 6), ty);
      ctx.lineTo(spineX, ty);
      ctx.stroke();
      if (major) this.drawHudText(ctx, String(k), spineX - 15, ty, HUD_GREEN, 2.4);
    }
    ctx.restore();

    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    this.drawHudText(ctx, 'IAS', spineX - 2, topY - 8, HUD_GREEN, 2.4);

    const boxW = 62;
    const boxH = 26;
    const col = ac.stallWarning ? HUD_RED : HUD_GREEN;
    this.drawPointerBracket(ctx, spineX - boxW - 5, cy - boxH * 0.5, boxW, boxH, 'right', READOUT_BG, col, 1.45);
    ctx.font = `bold 16.5px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    this.drawHudText(ctx, String(Math.round(ac.iasKt)), spineX - 12, cy + 0.5, ac.stallWarning ? '#ff8088' : '#eafff2', 2.4);

    const ly = topY + tapeH + 14;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    this.drawHudText(
      ctx,
      ac.afterburnerActive ? `M ${ac.mach.toFixed(2)} · A/B` : `M ${ac.mach.toFixed(2)} · ${Math.round(ac.throttle * 100)}%`,
      spineX,
      ly,
      ac.afterburnerActive ? HUD_AMBER : HUD_GREEN,
      2.4,
    );

    if (ac.gearDown || ac.flaps > 0 || ac.brakePos > 0.25) {
      const tags = [];
      if (ac.gearDown) tags.push('GEAR');
      if (ac.flaps > 0) tags.push(`FLP${ac.flaps}`);
      if (ac.brakePos > 0.25) tags.push('BRK');
      this.drawHudText(ctx, tags.join(' · '), spineX, ly + 15, HUD_AMBER, 2.4);
    }
    ctx.restore();
  }

  // Frameless Right Altitude Scale (dark-keylined digits for razor clarity!)
  drawAltitudeTape(ctx, W, H, ac) {
    const cx = W * 0.5;
    const spineX = cx + Math.min(182, W * 0.145);
    const cy = H * 0.43;
    const tapeH = 192;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(spineX, topY);
    ctx.lineTo(spineX, topY + tapeH);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(spineX - 4, topY, 96, tapeH);
    ctx.clip();
    const pxPerFt = 0.21;
    const baseFt = Math.floor((ac.altFt - 500) / 100) * 100;
    ctx.strokeStyle = HUD_GREEN;
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let f = Math.max(0, baseFt); f <= ac.altFt + 600; f += 100) {
      const ty = cy - (f - ac.altFt) * pxPerFt;
      if (Math.abs(ty - cy) < 16) continue;
      const major = f % 200 === 0;
      ctx.lineWidth = major ? 1.55 : 1.0;
      ctx.beginPath();
      ctx.moveTo(spineX, ty);
      ctx.lineTo(spineX + (major ? 11 : 6), ty);
      ctx.stroke();
      if (major) this.drawHudText(ctx, String(f), spineX + 15, ty, HUD_GREEN, 2.4);
    }
    ctx.restore();

    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    this.drawHudText(ctx, 'ALT', spineX + 2, topY - 8, HUD_GREEN, 2.4);

    const boxW = 86;
    const boxH = 26;
    const col = ac.pullUpWarning ? HUD_RED : HUD_GREEN;
    this.drawPointerBracket(ctx, spineX + 5, cy - boxH * 0.5, boxW, boxH, 'left', READOUT_BG, col, 1.45);
    ctx.font = `bold 15.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    this.drawHudText(ctx, `${Math.round(ac.altFt).toLocaleString('en-US')} FT`, spineX + 12, cy + 0.5, ac.pullUpWarning ? '#ff8088' : '#eafff2', 2.4);

    const ly = topY + tapeH + 14;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    this.drawHudText(
      ctx,
      `G: ${ac.gLoad.toFixed(1)}`,
      spineX,
      ly,
      ac.overGWarning ? HUD_RED : Math.abs(ac.gLoad) > 4.5 ? HUD_AMBER : HUD_GREEN,
      2.4,
    );
    this.drawHudText(
      ctx,
      `RALT ${Math.round(ac.aglFt)} FT`,
      spineX,
      ly + 15,
      ac.aglFt < 220 && !ac.onGround ? HUD_AMBER : HUD_GREEN,
      2.4,
    );
    ctx.restore();
  }

  // Frameless Top-Left AWACS Radio & Top-Right Weapons / Score Telemetry (crisp dark keylines!)
  drawTopTelemetry(ctx, W, ac, mission, combat, cameraMode, compactCockpit = false) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 8, 4, 0.95)';
    ctx.shadowBlur = 3;

    if (compactCockpit) {
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      this.drawHudText(ctx, `${ac.spec.name} // ${mission.def.name}`, 18, 14, HUD_GREEN, 2.5);

      ctx.textAlign = 'right';
      this.drawHudText(ctx, `GUN ${String(ac.cannonAmmo).padStart(3, '0')} · MSL ${ac.missileAmmo}`, W - 18, 14, HUD_GREEN, 2.5);
      ctx.restore();
      return;
    }

    const viewLabel = cameraMode === CAMERA_MODES.ORBIT ? 'DECK VIEW' : 'CHASE';
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    this.drawHudText(ctx, `${ac.spec.name}  //  ${viewLabel}`, 20, 15, HUD_AMBER, 2.5);

    ctx.font = `bold 13.5px ${FONT_MONO}`;
    this.drawHudText(ctx, mission.def.name, 20, 31, '#eafff2', 2.6);

    const locked = Boolean(combat?.lockedTarget?.locked);
    const awacs = ac.stoppedOnRunway
      ? `[BOSS] ${ac.spec.callsign} WIRE ${ac.wireNumber || 3} TRAP · WELCOME ABOARD`
      : locked
        ? `[OVERLORD] ${combat.lockedTarget.name} LOCKED · FOX-2 READY [RMB]`
        : mission.def.mode === 'recovery'
          ? `[LSO] ${ac.spec.callsign} CALL THE BALL · CVN-09 DECK CLEAR`
          : `[OVERLORD] CV-77 FLAK HEAVY · WEAPONS FREE [LMB/RMB]`;
    ctx.font = `bold 10.5px ${FONT_MONO}`;
    this.drawHudText(ctx, awacs, 20, 50, locked ? HUD_LOCK_CORAL : HUD_GREEN, 2.5);

    const rx = W - 20;
    ctx.textAlign = 'right';
    const lockTag = locked ? 'LOCK' : 'RDY';
    ctx.font = `bold 12.5px ${FONT_MONO}`;
    this.drawHudText(
      ctx,
      `GUN ${String(ac.cannonAmmo).padStart(3, '0')}  |  MSL ${ac.missileAmmo} [${lockTag}]`,
      rx,
      15,
      locked ? HUD_LOCK_CORAL : HUD_GREEN,
      2.6,
    );

    ctx.font = `bold 14.5px ${FONT_MONO}`;
    this.drawHudText(ctx, `SCORE ${String(Math.round(mission.score)).padStart(5, '0')}`, rx, 32, HUD_AMBER, 2.6);

    const mins = Math.floor(mission.elapsedSec / 60);
    const secs = Math.floor(mission.elapsedSec % 60);
    const tStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    ctx.font = `bold 10.5px ${FONT_MONO}`;
    this.drawHudText(ctx, `AIR ${mission.killsAir} · SHIP ${mission.killsShip} · T+${tStr}`, rx, 51, '#c4ffd8', 2.4);
    ctx.restore();
  }

  // Bottom-Left Hairline Naval Tactical Radar MFD
  drawNavalRadarMfd(ctx, x, y, size, ac, combat, timeSec) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const r = size * 0.44;
    const rangeM = 4200;
    const ppm = r / rangeM;

    ctx.save();
    this.fillBox(ctx, x, y, size, size, 2, MFD_BG, MFD_BORDER, 1.2);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.hdgDeg));

    const drawShipBlip = (sx, sz, hdg, col, big = false) => {
      const bx = (sx - ac.pos[0]) * ppm;
      const bz = (sz - ac.pos[2]) * ppm;
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(degToRad(hdg));
      ctx.fillStyle = col;
      ctx.fillRect(big ? -3.0 : -1.8, big ? -6.0 : -3.2, big ? 6.0 : 3.6, big ? 12.0 : 6.4);
      ctx.restore();
    };

    drawShipBlip(FRIENDLY_CARRIER.x, FRIENDLY_CARRIER.z, FRIENDLY_CARRIER.headingDeg, HUD_CYAN, true);
    for (const e of FRIENDLY_ESCORTS) drawShipBlip(e.x, e.z, e.headingDeg, 'rgba(82, 246, 255, 0.72)', false);

    if (combat) {
      for (const s of combat.enemyShips) {
        if (!s.alive) continue;
        drawShipBlip(s.pos[0], s.pos[2], s.isCarrier ? ENEMY_CARRIER.headingDeg : 265, s.isCarrier ? HUD_RED : HUD_AMBER, s.isCarrier);
      }
      for (const f of combat.enemyFighters) {
        if (!f.alive) continue;
        const bx = (f.pos[0] - ac.pos[0]) * ppm;
        const bz = (f.pos[2] - ac.pos[2]) * ppm;
        ctx.fillStyle = HUD_RED;
        ctx.beginPath();
        ctx.arc(bx, bz, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const sweep = (timeSec * 2.1) % (Math.PI * 2);
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, 'rgba(78, 255, 140, 0.28)');
    grad.addColorStop(1, 'rgba(78, 255, 140, 0.03)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sweep - 0.62, sweep);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(78, 255, 140, 0.80)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(78, 255, 140, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    ctx.fillStyle = '#eafff2';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5); ctx.lineTo(cx + 4, cy + 4.5); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 4, cy + 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = `bold 9px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    this.drawHudText(ctx, 'RDR 2.5NM', x + 6, y + 5, HUD_GREEN, 2.0);
    ctx.textAlign = 'right';
    this.drawHudText(ctx, 'CVN', x + size - 6, y + 5, HUD_CYAN, 2.0);
    ctx.restore();
  }

  // Bottom-Right Hairline Stores / Airframe Status MFD
  drawSystemsMfd(ctx, x, y, w, h, ac) {
    ctx.save();
    this.fillBox(ctx, x, y, w, h, 2, MFD_BG, MFD_BORDER, 1.2);

    const cx = x + 52;
    const cy = y + h * 0.54;
    const sc = 0.68;
    const hullCol = ac.hull < 40 ? HUD_RED : ac.hull < 75 ? HUD_AMBER : HUD_GREEN;
    const fuelFill = clamp(ac.fuel / 100, 0, 1);

    ctx.save();
    ctx.translate(cx, cy);
    const drawJetPath = () => {
      ctx.beginPath();
      if (ac.aircraftId === 'vx14') {
        ctx.moveTo(0, -64 * sc); ctx.lineTo(10 * sc, -36 * sc); ctx.lineTo(26 * sc, -24 * sc);
        ctx.lineTo(12 * sc, -16 * sc); ctx.lineTo(54 * sc, 26 * sc); ctx.lineTo(54 * sc, 36 * sc);
        ctx.lineTo(10 * sc, 34 * sc); ctx.lineTo(8 * sc, 52 * sc); ctx.lineTo(-8 * sc, 52 * sc);
        ctx.lineTo(-10 * sc, 34 * sc); ctx.lineTo(-54 * sc, 36 * sc); ctx.lineTo(-54 * sc, 26 * sc);
        ctx.lineTo(-12 * sc, -16 * sc); ctx.lineTo(-26 * sc, -24 * sc); ctx.lineTo(-10 * sc, -36 * sc);
      } else if (ac.aircraftId === 'a12') {
        ctx.moveTo(0, -56 * sc); ctx.lineTo(11 * sc, -28 * sc); ctx.lineTo(62 * sc, -10 * sc);
        ctx.lineTo(62 * sc, 10 * sc); ctx.lineTo(12 * sc, 16 * sc); ctx.lineTo(22 * sc, 24 * sc);
        ctx.lineTo(10 * sc, 40 * sc); ctx.lineTo(30 * sc, 42 * sc); ctx.lineTo(30 * sc, 54 * sc);
        ctx.lineTo(-30 * sc, 54 * sc); ctx.lineTo(-30 * sc, 42 * sc); ctx.lineTo(-10 * sc, 40 * sc);
        ctx.lineTo(-22 * sc, 24 * sc); ctx.lineTo(-12 * sc, 16 * sc); ctx.lineTo(-62 * sc, 10 * sc);
        ctx.lineTo(-62 * sc, -10 * sc); ctx.lineTo(-11 * sc, -28 * sc);
      } else {
        ctx.moveTo(0, -64 * sc); ctx.lineTo(12 * sc, -32 * sc); ctx.lineTo(56 * sc, 10 * sc);
        ctx.lineTo(56 * sc, 22 * sc); ctx.lineTo(16 * sc, 26 * sc); ctx.lineTo(32 * sc, 44 * sc);
        ctx.lineTo(32 * sc, 54 * sc); ctx.lineTo(12 * sc, 50 * sc); ctx.lineTo(0, 44 * sc);
        ctx.lineTo(-12 * sc, 50 * sc); ctx.lineTo(-32 * sc, 54 * sc); ctx.lineTo(-32 * sc, 44 * sc);
        ctx.lineTo(-16 * sc, 26 * sc); ctx.lineTo(-56 * sc, 22 * sc); ctx.lineTo(-56 * sc, 10 * sc);
        ctx.lineTo(-12 * sc, -32 * sc);
      }
      ctx.closePath();
    };
    ctx.save();
    drawJetPath();
    ctx.clip();
    ctx.fillStyle = 'rgba(78, 255, 140, 0.10)';
    ctx.fillRect(-64, -64, 128, 128);
    const fillY = 56 * sc - fuelFill * 120 * sc;
    ctx.fillStyle = ac.fuel < 20 ? 'rgba(255, 54, 70, 0.45)' : 'rgba(78, 255, 140, 0.30)';
    ctx.fillRect(-64, fillY, 128, 128);
    ctx.restore();

    drawJetPath();
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();

    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    this.drawHudText(ctx, `MSL · ${ac.spec.id.toUpperCase()}`, x + 7, y + 6, HUD_GREEN, 2.0);

    const rx = x + 100;
    const rw = w - 109;
    const { lamps, glideAngleDeg } = computeCarrierPapi(FRIENDLY_CARRIER, ac.pos);

    ctx.font = `bold 9px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    this.drawHudText(ctx, `BALL ${glideAngleDeg.toFixed(1)}°`, rx, y + 7, '#a6ffc4', 2.0);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = lamps[i].isWhite ? '#fffbe6' : '#ff2e38';
      ctx.beginPath();
      ctx.arc(rx + rw - 44 + i * 13, y + 12, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    const rows = [
      { label: 'N1', val: clamp(ac.throttle / 1.2, 0, 1), txt: `${Math.round(ac.throttle * 100)}%`, col: ac.afterburnerActive ? HUD_AMBER : HUD_GREEN },
      { label: 'FL', val: fuelFill, txt: `${Math.round(ac.fuel)}%`, col: ac.fuel < 20 ? HUD_RED : HUD_GREEN },
      { label: 'HL', val: clamp(ac.hull / 100, 0, 1), txt: `${Math.round(ac.hull)}%`, col: hullCol },
      { label: 'MS', val: clamp(ac.missileAmmo / 8, 0, 1), txt: `${ac.missileAmmo}/8`, col: HUD_GREEN },
    ];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const ry = y + 32 + i * 22;
      ctx.font = `bold 10px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      this.drawHudText(ctx, r.label, rx, ry + 4, '#a6ffc4', 1.8);
      ctx.fillStyle = 'rgba(78, 255, 140, 0.14)';
      ctx.fillRect(rx + 20, ry + 1, rw - 52, 6);
      ctx.fillStyle = r.col;
      ctx.fillRect(rx + 20, ry + 1, (rw - 52) * r.val, 6);
      ctx.textAlign = 'right';
      this.drawHudText(ctx, r.txt, rx + rw, ry + 4, '#eafff2', 1.8);
    }

    ctx.restore();
  }

  // Live Bilingual Mission Objective Tracker & Carrier Landing Director (shown in live gameplay!)
  drawLiveObjectiveBar(ctx, W, H, ac, mission, combat, isCockpit = false) {
    const cx = W * 0.5;
    const barY = isCockpit ? 40 : 14;
    const distToCvn = v3Len(v3Sub([FRIENDLY_CARRIER.x, FRIENDLY_CARRIER.elevation, FRIENDLY_CARRIER.z], ac.pos));
    const landingMode =
      mission.def.mode === 'recovery' ||
      (!ac.onGround && ac.gearDown && distToCvn < 2600 && !ac.catapultReady && !ac.autoRetractPending);

    let text = '';
    let borderCol = HUD_GREEN;
    let bossHpRatio = null;

    if (ac.catapultReady || (ac.onGround && ac.catapultBoostTimer > 0)) {
      text = 'OBJ: 航母弹射起飞 — 推加力 [SHIFT] 冲出甲板  //  CATAPULT LAUNCH';
      borderCol = HUD_AMBER;
    } else if (landingMode) {
      const ias = Math.round(ac.iasKt);
      const speedHint = ias > 160 ? '偏快!按B/X减速' : ias < 120 ? '偏慢!按SHIFT加油' : '速度完美✔';
      const gearTag = ac.gearDown ? '起落架已放✔' : '按G放起落架!';
      text = `OBJ: 对准斜角甲板着舰 · 控速 125-155KT (当前 ${ias}KT ${speedHint}) · ${gearTag} · 减速板[B/X]`;
      borderCol = !ac.gearDown || ias > 175 ? HUD_AMBER : HUD_GREEN;
    } else if (mission.def.mode === 'strike') {
      const cv = combat?.enemyShips?.find((s) => s.id === ENEMY_CARRIER.id);
      const hpPct = cv && cv.alive ? Math.round(clamp(cv.hp / cv.maxHp, 0, 1) * 100) : 0;
      bossHpRatio = hpPct / 100;
      text = `OBJ: 击沉敌方旗舰航母 SINK CV-77 IRONCLAD  [ 装甲 ${hpPct}% ]`;
      borderCol = HUD_LOCK_CORAL;
    } else {
      text = `OBJ: 击落来袭敌机 SPLASH BANDITS [ ${mission.killsAir}/${mission.def.enemyFighterCount} ]  (右键导弹 / 左键机炮 · 可按G返航着舰)`;
      borderCol = HUD_GREEN;
    }

    ctx.save();
    ctx.font = `bold 11.5px ${FONT_MONO}`;
    const textW = ctx.measureText(text).width;
    const extraBar = bossHpRatio !== null ? 92 : 0;
    const pillW = Math.min(W - 360, textW + 24 + extraBar);
    const pillH = 26;
    const px = cx - pillW * 0.5;

    this.fillBox(ctx, px, barY, pillW, pillH, 2, 'rgba(3, 13, 8, 0.72)', borderCol, 1.25);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    this.drawHudText(ctx, text, px + 11, barY + pillH * 0.5 + 0.5, '#eafff2', 2.0);

    if (bossHpRatio !== null) {
      const bx = px + pillW - 88;
      const by = barY + 8;
      ctx.fillStyle = 'rgba(255, 100, 72, 0.22)';
      ctx.fillRect(bx, by, 76, 10);
      ctx.fillStyle = bossHpRatio < 0.35 ? HUD_RED : HUD_LOCK_CORAL;
      ctx.fillRect(bx, by, 76 * bossHpRatio, 10);
      ctx.strokeStyle = HUD_LOCK_CORAL;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, 76, 10);
    }
    ctx.restore();
  }

  drawAlertsAndBanner(ctx, W, H, ac, mission, combat, timeSec, isCockpit = false) {
    const cx = W * 0.5;
    const blink = Math.sin(timeSec * 12) > 0;
    const alerts = [];
    if (ac.stallWarning) alerts.push({ text: 'STALL — NOSE DOWN / ADD THRUST', col: HUD_LOCK_CORAL });
    if (ac.pullUpWarning) alerts.push({ text: 'ALTITUDE — PULL UP', col: HUD_LOCK_CORAL });
    if (ac.overGWarning) alerts.push({ text: 'OVER-G LIMIT', col: HUD_LOCK_CORAL });
    if (ac.lowFuelWarning) alerts.push({ text: 'BINGO FUEL — RTB CVN-09', col: HUD_AMBER });

    const alertY = isCockpit ? 46 : 78;
    if (alerts.length > 0 && blink) {
      const a = alerts[0];
      const bw = 290;
      this.fillBox(ctx, cx - bw * 0.5, alertY, bw, 26, 2, 'rgba(32, 6, 8, 0.78)', a.col, 1.4);
      ctx.font = `bold 12.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this.drawHudText(ctx, `⚠ ${a.text}`, cx, alertY + 13, a.col, 2.2);
    }

    if (mission.bannerTimer > 0 && mission.bannerText) {
      const alpha = clamp(mission.bannerTimer, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 320;
      const by = alertY + 34;
      this.fillBox(ctx, cx - bw * 0.5, by, bw, 28, 2, 'rgba(4, 14, 9, 0.78)', HUD_GREEN, 1.3);
      ctx.font = `bold 12.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this.drawHudText(ctx, mission.bannerText, cx, by + 14, '#eafff2', 2.2);
      ctx.restore();
    }
  }

  drawPointerBracket(ctx, x, y, w, h, pointerDir, fill, stroke, lineWidth = 1.4) {
    const cy = y + h * 0.5;
    const notch = 6;
    ctx.beginPath();
    if (pointerDir === 'right') {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - notch, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(x + w - notch, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (pointerDir === 'left') {
      ctx.moveTo(x + notch, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + notch, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  fillBox(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.2) {
    ctx.beginPath();
    if (r > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }
}
