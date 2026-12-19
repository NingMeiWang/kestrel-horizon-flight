// Frameless, ultra-sharp DCS / Ace Combat Phosphor-Green Military Combat HUD.
// Keeps 85%+ of the viewport completely open to showcase Three.js ocean, carriers, jets, vapor cones, and flak,
// while preserving razor-sharp legibility of HDG / IAS / ALT / GUN / MSL / Radar even at 768x480!

import {
  CAMERA_MODES,
  ENEMY_CARRIER,
  ENEMY_ESCORTS,
  FRIENDLY_CARRIER,
  FRIENDLY_ESCORTS,
  METERS_TO_NM,
} from './config.js';
import { clamp, degToRad, projectPoint, v3Add, v3Len, v3Scale, v3Sub, wrapAngleDeg } from './math3d.js';
import { computeCarrierPapi } from './aerodynamics.js';
import { getActiveNavTarget } from './missions.js';

const FONT_MONO = '"Consolas", "SFMono-Regular", "Menlo", "Liberation Mono", monospace';
const HUD_GREEN = '#38ff7a';
const HUD_GREEN_SOFT = 'rgba(56, 255, 122, 0.80)';
const HUD_AMBER = '#ffb000';
const HUD_RED = '#ff2a3c';
const HUD_CYAN = '#4ff4ff';
const MFD_BG = 'rgba(4, 12, 8, 0.72)';
const MFD_BORDER = 'rgba(56, 255, 122, 0.44)';

export class AvionicsHUD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  render(camera, ac, mission, combat, inputState, timeSec, showMouseReticle = false) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isCockpit = camera.mode === CAMERA_MODES.COCKPIT;
    const navTarget = getActiveNavTarget(mission, combat);
    const navDistM = v3Len(v3Sub([navTarget.x, navTarget.y, navTarget.z], ac.pos));
    const navBearingDeg = wrapAngleDeg((Math.atan2(navTarget.x - ac.pos[0], -(navTarget.z - ac.pos[2])) * 180) / Math.PI);

    // 1. High-Speed Radial Mach Wind-Streak Lines around periphery when boosting!
    if (camera.mode !== CAMERA_MODES.ORBIT && ac.speedStreakAlpha > 0.04) {
      this.drawMachSpeedStreaks(ctx, W, H, ac.speedStreakAlpha, timeSec);
    }

    // High-G blackout/redout physiological vignette
    if (Math.abs(ac.gLoad) > 5.0) {
      const intensity = clamp((Math.abs(ac.gLoad) - 5.0) / 4.2, 0, 0.50);
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, ac.gLoad < 0 ? `rgba(180,20,24,${intensity})` : `rgba(2,6,4,${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Center Collimated Vector HUD (Pitch Ladder, FPV, Combat Target Lock-On Brackets, Mouse-Aim Reticle)
    if (camera.mode !== CAMERA_MODES.ORBIT) {
      this.drawPitchLadder(ctx, W, H, ac, isCockpit);
      this.drawFlightPathVector(ctx, W, H, camera, ac);
      this.drawCombatTargets(ctx, W, H, camera, ac, mission, combat, navTarget, timeSec);
      if (showMouseReticle && inputState.mouseYoke && inputState.mouseActive && !ac.onGround) {
        this.drawMouseAimReticle(ctx, W, H, inputState, isCockpit);
      }
    }

    // 3. Frameless Crisp Phosphor-Green Tapes (HDG top, IAS left, ALT right)
    this.drawHeadingTape(ctx, W, ac.hdgDeg, navBearingDeg);
    this.drawAirspeedTape(ctx, W, H, ac, isCockpit);
    this.drawAltitudeTape(ctx, W, H, ac, isCockpit);

    // 4. Frameless Top-Left AWACS Radio Comms & Top-Right Weapons / Mission Telemetry
    this.drawTopTelemetry(ctx, W, ac, mission, combat, navTarget, inputState, camera.mode);

    // 5. Compact Corner MFDs (Bottom-Left: Rotating Naval Radar | Bottom-Right: Active Jet Schematic & Systems)
    this.drawNavalRadarMfd(ctx, 18, H - 154, 138, ac, combat, mission, timeSec);
    this.drawSystemsMfd(ctx, W - 264, H - 154, 246, 138, ac, mission, isCockpit);

    // 6. Master Warnings, SPD BRK Indicator & Banner
    this.drawAlertsAndBanner(ctx, W, H, ac, mission, combat, timeSec);
  }

  drawMachSpeedStreaks(ctx, W, H, alpha, timeSec) {
    const cx = W * 0.5;
    const cy = H * 0.46;
    ctx.save();
    ctx.strokeStyle = `rgba(230, 248, 255, ${(alpha * 0.24).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    const count = 26;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.sin(i * 3.1) * 0.08;
      const phase = ((timeSec * 3.8 + i * 0.37) % 1);
      const r0 = Math.min(W, H) * (0.36 + phase * 0.20);
      const r1 = r0 + 48 + alpha * 62;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPitchLadder(ctx, W, H, ac, isCockpit) {
    const cx = W * 0.5;
    const cy = isCockpit ? H * 0.41 : H * 0.44;
    const pxPerDeg = H * 0.0112;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 185, cy - 135, 370, 265);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.rollDeg));

    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.shadowColor = 'rgba(0, 14, 6, 0.94)';
    ctx.shadowBlur = 5;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';

    for (let deg = -40; deg <= 40; deg += 5) {
      const y = (ac.pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > 152) continue;

      if (deg === 0) {
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-142, y); ctx.lineTo(-32, y);
        ctx.moveTo(32, y); ctx.lineTo(142, y);
        ctx.stroke();
      } else {
        const half = deg % 10 === 0 ? 64 : 36;
        const tick = deg > 0 ? 7 : -7;
        ctx.lineWidth = 1.5;
        if (deg < 0) ctx.setLineDash([7, 5]);
        else ctx.setLineDash([]);

        ctx.beginPath();
        ctx.moveTo(-half, y); ctx.lineTo(-24, y);
        ctx.moveTo(-half, y); ctx.lineTo(-half, y + tick);
        ctx.moveTo(24, y); ctx.lineTo(half, y);
        ctx.moveTo(half, y); ctx.lineTo(half, y + tick);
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

    // Fixed boresight waterline `- v -`, bank arc, and inline AoA/G/Mach
    ctx.save();
    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.lineWidth = 2.1;
    ctx.shadowColor = 'rgba(0, 14, 6, 0.94)';
    ctx.shadowBlur = 5;

    ctx.beginPath();
    ctx.moveTo(cx - 22, cy); ctx.lineTo(cx - 7, cy);
    ctx.lineTo(cx, cy + 7); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx + 22, cy);
    ctx.stroke();

    const arcR = 112;
    ctx.strokeStyle = 'rgba(56, 255, 122, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, degToRad(-135), degToRad(-45));
    ctx.stroke();
    for (const a of [-45, -30, -15, 0, 15, 30, 45]) {
      const rad = degToRad(-90 + a);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * arcR, cy + Math.sin(rad) * arcR);
      ctx.lineTo(cx + Math.cos(rad) * (arcR + (a === 0 ? 9 : 5)), cy + Math.sin(rad) * (arcR + (a === 0 ? 9 : 5)));
      ctx.stroke();
    }
    const bankRad = degToRad(-90 - clamp(ac.rollDeg, -45, 45));
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(bankRad) * (arcR - 2), cy + Math.sin(bankRad) * (arcR - 2), 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Compact fighter inline AoA, G, Mach, N1
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = ac.stallWarning ? HUD_RED : HUD_GREEN;
    ctx.fillText(`α ${ac.alphaDeg.toFixed(1)}°`, cx - 146, cy - 16);
    ctx.fillStyle = ac.overGWarning ? HUD_RED : Math.abs(ac.gLoad) > 4.5 ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(`${ac.gLoad.toFixed(1)}G`, cx - 146, cy + 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = HUD_GREEN;
    ctx.fillText(`M ${ac.mach.toFixed(2)}`, cx + 146, cy - 16);
    ctx.fillStyle = ac.afterburnerActive ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(ac.afterburnerActive ? 'A/B MAX' : `N1 ${Math.round(ac.throttle * 100)}%`, cx + 146, cy + 4);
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
    ctx.shadowColor = 'rgba(0, 14, 6, 0.94)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 18, y); ctx.lineTo(x - 7, y);
    ctx.moveTo(x + 7, y); ctx.lineTo(x + 18, y);
    ctx.moveTo(x, y - 7); ctx.lineTo(x, y - 14);
    ctx.stroke();
    ctx.restore();
  }

  drawCombatTargets(ctx, W, H, camera, ac, mission, combat, navTarget, timeSec) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 10, 4, 0.94)';
    ctx.shadowBlur = 5;

    // 1. Draw Hostile Fighters & Enemy Ships in view with crisp military brackets
    const lockedId = combat?.lockedTarget?.id;
    const isLocked = Boolean(combat?.lockedTarget?.locked);

    const drawEnemyBox = (id, name, pos, vel, isShip) => {
      const p = projectPoint(pos, camera.viewProj, W, H);
      const dist = v3Len(v3Sub(pos, ac.pos));
      const distStr = dist < 950 ? `${Math.round(dist)}M` : `${(dist * METERS_TO_NM).toFixed(1)}NM`;
      const activeLock = id === lockedId;
      const col = activeLock && isLocked ? HUD_RED : activeLock ? HUD_AMBER : isShip ? '#ff8442' : HUD_GREEN;

      if (p.inFront && p.x > 64 && p.x < W - 64 && p.y > 64 && p.y < H - 150) {
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        const sz = activeLock ? 18 : isShip ? 13 : 11;
        ctx.lineWidth = activeLock ? 2.2 : 1.5;

        // Diamond target marker
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz);
        ctx.lineTo(p.x + sz, p.y);
        ctx.lineTo(p.x, p.y + sz);
        ctx.lineTo(p.x - sz, p.y);
        ctx.closePath();
        ctx.stroke();

        // Corner tracking brackets + LOCK status when missile seeker acquires target!
        if (activeLock) {
          const b = sz + 7 + (isLocked ? Math.sin(timeSec * 14) * 2.0 : 0);
          const t = 6;
          ctx.beginPath();
          ctx.moveTo(p.x - b, p.y - b + t); ctx.lineTo(p.x - b, p.y - b); ctx.lineTo(p.x - b + t, p.y - b);
          ctx.moveTo(p.x + b - t, p.y - b); ctx.lineTo(p.x + b, p.y - b); ctx.lineTo(p.x + b, p.y - b + t);
          ctx.moveTo(p.x - b, p.y + b - t); ctx.lineTo(p.x - b, p.y + b); ctx.lineTo(p.x - b + t, p.y + b);
          ctx.moveTo(p.x + b - t, p.y + b); ctx.lineTo(p.x + b, p.y + b); ctx.lineTo(p.x + b, p.y + b - t);
          ctx.stroke();

          // Cannon lead pipper for moving enemy fighters!
          if (!isShip && vel) {
            const tof = clamp(dist / 760, 0.1, 2.2);
            const leadPos = v3Add(pos, v3Scale(vel, tof));
            const lp = projectPoint(leadPos, camera.viewProj, W, H);
            if (lp.inFront) {
              ctx.strokeStyle = 'rgba(255, 226, 102, 0.85)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(lp.x, lp.y, 6, 0, Math.PI * 2);
              ctx.moveTo(p.x, p.y); ctx.lineTo(lp.x, lp.y);
              ctx.stroke();
            }
          }
        }

        ctx.fillStyle = col;
        ctx.font = `bold 11px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        const tag = activeLock && isLocked ? `LOCK · ${name} ${distStr}` : `${name} ${distStr}`;
        ctx.fillText(tag, p.x, p.y + sz + 15);
      } else if (activeLock) {
        // Off-screen directional pointer
        const dx = p.inFront ? p.x - W * 0.5 : -(p.x - W * 0.5);
        const dy = p.inFront ? p.y - H * 0.45 : -(p.y - H * 0.45);
        const ang = Math.atan2(dy, dx);
        const ex = W * 0.5 + Math.cos(ang) * Math.min(W * 0.34, 320);
        const ey = H * 0.45 + Math.sin(ang) * Math.min(H * 0.28, 175);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(12, 0); ctx.lineTo(-8, -7); ctx.lineTo(-4, 0); ctx.lineTo(-8, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    if (combat && mission.def.mode !== 'recovery') {
      for (const f of combat.enemyFighters) {
        if (f.alive) drawEnemyBox(f.id, f.callsign, f.pos, f.vel, false);
      }
      for (const s of combat.enemyShips) {
        if (s.alive) drawEnemyBox(s.id, s.name, [s.pos[0], s.pos[1] + 16, s.pos[2]], null, true);
      }
    }

    // 2. Nav / Carrier Glideslope Cue when in Recovery mode or flying toward guidance ring
    if (navTarget && (navTarget.kind === 'ring' || navTarget.kind === 'carrier')) {
      const p = projectPoint([navTarget.x, navTarget.y, navTarget.z], camera.viewProj, W, H);
      if (p.inFront && p.x > 64 && p.x < W - 64 && p.y > 64 && p.y < H - 150) {
        const dist = v3Len(v3Sub([navTarget.x, navTarget.y, navTarget.z], ac.pos));
        const dStr = dist < 950 ? `${Math.round(dist)}M` : `${(dist * METERS_TO_NM).toFixed(1)}NM`;
        ctx.strokeStyle = navTarget.kind === 'carrier' ? HUD_AMBER : HUD_GREEN;
        ctx.fillStyle = navTarget.kind === 'carrier' ? HUD_AMBER : HUD_GREEN;
        ctx.lineWidth = 1.9;
        const sz = 14;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz); ctx.lineTo(p.x + sz, p.y);
        ctx.lineTo(p.x, p.y + sz); ctx.lineTo(p.x - sz, p.y);
        ctx.closePath();
        ctx.stroke();
        ctx.font = `bold 11px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        ctx.fillText(`${navTarget.label} · ${dStr}`, p.x, p.y + sz + 14);
      }
    }

    // 3. Crisp Hit-Marker `X` flash in center when cannon or missile connects!
    if (combat && combat.hitMarkerTimer > 0) {
      const cx = W * 0.5, cy = H * 0.44;
      ctx.strokeStyle = HUD_RED;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 12); ctx.lineTo(cx - 4, cy - 4);
      ctx.moveTo(cx + 12, cy - 12); ctx.lineTo(cx + 4, cy - 4);
      ctx.moveTo(cx - 12, cy + 12); ctx.lineTo(cx - 4, cy + 4);
      ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 4, cy + 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMouseAimReticle(ctx, W, H, inputState, isCockpit) {
    const cx = W * 0.5;
    const cy = isCockpit ? H * 0.41 : H * 0.44;
    const mx = (inputState.smoothMouseX * 0.5 + 0.5) * W;
    const my = (inputState.smoothMouseY * 0.5 + 0.5) * H;

    ctx.save();
    if (Math.hypot(mx - cx, my - cy) > 22) {
      ctx.strokeStyle = 'rgba(56, 255, 122, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = HUD_GREEN;
    ctx.lineWidth = 1.7;
    ctx.shadowColor = 'rgba(0, 14, 6, 0.90)';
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

  // Frameless Top Heading Tape (floating glowing vector ticks + compact HDG readout!)
  drawHeadingTape(ctx, W, hdgDeg, bearingDeg) {
    const tapeW = Math.min(420, W * 0.35);
    const cx = W * 0.5;
    const baseY = 44;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 6, 0.94)';
    ctx.shadowBlur = 5;

    // Horizontal baseline rule
    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - tapeW * 0.5, baseY);
    ctx.lineTo(cx + tapeW * 0.5, baseY);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - tapeW * 0.5, 10, tapeW, 42);
    ctx.clip();

    const pxPerDeg = 4.6;
    const startDeg = Math.floor((hdgDeg - 50) / 5) * 5;
    const endDeg = Math.ceil((hdgDeg + 50) / 5) * 5;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = startDeg; d <= endDeg; d += 5) {
      const x = cx + (d - hdgDeg) * pxPerDeg;
      const wrapped = wrapAngleDeg(d);
      const major = wrapped % 10 === 0;
      ctx.strokeStyle = HUD_GREEN;
      ctx.lineWidth = major ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(x, baseY - (major ? 12 : 7));
      ctx.lineTo(x, baseY);
      ctx.stroke();

      if (cardinals[wrapped]) {
        ctx.fillStyle = HUD_AMBER;
        ctx.fillText(cardinals[wrapped], x, baseY - 14);
      } else if (wrapped % 30 === 0) {
        ctx.fillStyle = HUD_GREEN;
        ctx.fillText(String(Math.round(wrapped / 10)).padStart(2, '0'), x, baseY - 14);
      }
    }

    const diff = ((bearingDeg - hdgDeg + 540) % 360) - 180;
    const bx = clamp(cx + diff * pxPerDeg, cx - tapeW * 0.5 + 10, cx + tapeW * 0.5 - 10);
    ctx.fillStyle = HUD_AMBER;
    ctx.beginPath();
    ctx.moveTo(bx, baseY); ctx.lineTo(bx - 6, baseY - 9); ctx.lineTo(bx + 6, baseY - 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp compact HDG digital bracket directly below center tick
    const bw = 98, bh = 28;
    this.fillBox(ctx, cx - bw * 0.5, baseY + 4, bw, bh, 3, 'rgba(3, 12, 7, 0.80)', HUD_GREEN, 1.8);
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HDG', cx - bw * 0.5 + 7, baseY + 18);
    ctx.fillStyle = '#eafff2';
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`, cx + bw * 0.5 - 7, baseY + 18);
    ctx.restore();
  }

  // Frameless Left Airspeed Tape (IAS KT)
  drawAirspeedTape(ctx, W, H, ac, isCockpit) {
    const x = Math.max(24, W * 0.045);
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeH = 210;
    const topY = cy - tapeH * 0.5;
    const spineX = x + 68;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 6, 0.94)';
    ctx.shadowBlur = 5;

    // Vertical vector axis line
    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(spineX, topY);
    ctx.lineTo(spineX, topY + tapeH);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 10, topY, 84, tapeH);
    ctx.clip();
    const pxPerKt = 1.85;
    const baseKt = Math.floor((ac.iasKt - 60) / 10) * 10;
    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = Math.max(0, baseKt); k <= ac.iasKt + 70; k += 10) {
      const ty = cy - (k - ac.iasKt) * pxPerKt;
      const major = k % 20 === 0;
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(spineX - (major ? 14 : 8), ty);
      ctx.lineTo(spineX, ty);
      ctx.stroke();
      if (major) ctx.fillText(String(k), spineX - 18, ty);
    }
    ctx.restore();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('IAS KT', spineX, topY - 12);

    // Bold high-contrast current IAS readout box
    const boxW = 86, boxH = 36;
    const col = ac.stallWarning ? HUD_RED : HUD_GREEN;
    this.fillBox(ctx, spineX - boxW + 6, cy - boxH * 0.5, boxW, boxH, 3, 'rgba(3, 12, 7, 0.88)', col, 2.0);
    ctx.fillStyle = ac.stallWarning ? '#ff7078' : '#eafff2';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.iasKt)), spineX - 4, cy + 1);

    // Slim vertical throttle/afterburner bar right beside IAS axis
    const tx = spineX + 10;
    ctx.strokeStyle = 'rgba(56, 255, 122, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(tx, topY, 9, tapeH);
    const fillH = (tapeH - 4) * clamp(ac.throttle / 1.2, 0, 1);
    ctx.fillStyle = ac.afterburnerActive ? HUD_AMBER : HUD_GREEN;
    ctx.fillRect(tx + 2, topY + tapeH - 2 - fillH, 5, fillH);

    // Compact frameless status tags below IAS tape
    const ly = topY + tapeH + 16;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = ac.gearDown ? HUD_GREEN : 'rgba(130, 180, 145, 0.65)';
    ctx.fillText(ac.gearDown ? '● GEAR DN' : '○ GEAR UP', x, ly);
    ctx.fillStyle = ac.flaps > 0 ? HUD_AMBER : 'rgba(130, 180, 145, 0.65)';
    ctx.fillText(`FLP ${ac.flaps}`, x, ly + 16);
    if (ac.brakePos > 0.25) {
      ctx.fillStyle = HUD_AMBER;
      ctx.fillText('▲ SPD BRK', x, ly + 32);
    }
    ctx.restore();
  }

  // Frameless Right Altitude Tape (ALT FT)
  drawAltitudeTape(ctx, W, H, ac, isCockpit) {
    const spineX = W - Math.max(24, W * 0.045) - 68;
    const cy = isCockpit ? H * 0.42 : H * 0.44;
    const tapeH = 210;
    const topY = cy - tapeH * 0.5;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 6, 0.94)';
    ctx.shadowBlur = 5;

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(spineX, topY);
    ctx.lineTo(spineX, topY + tapeH);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(spineX - 4, topY, 96, tapeH);
    ctx.clip();
    const pxPerFt = 0.22;
    const baseFt = Math.floor((ac.altFt - 500) / 100) * 100;
    ctx.strokeStyle = HUD_GREEN;
    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let f = Math.max(0, baseFt); f <= ac.altFt + 600; f += 100) {
      const ty = cy - (f - ac.altFt) * pxPerFt;
      const major = f % 200 === 0;
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(spineX, ty);
      ctx.lineTo(spineX + (major ? 14 : 8), ty);
      ctx.stroke();
      if (major) ctx.fillText(String(f), spineX + 18, ty);
    }
    ctx.restore();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('ALT FT', spineX, topY - 12);

    const boxW = 90, boxH = 36;
    const col = ac.pullUpWarning ? HUD_RED : HUD_GREEN;
    this.fillBox(ctx, spineX - 6, cy - boxH * 0.5, boxW, boxH, 3, 'rgba(3, 12, 7, 0.88)', col, 2.0);
    ctx.fillStyle = ac.pullUpWarning ? '#ff7078' : '#eafff2';
    ctx.font = `bold 23px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(ac.altFt)), spineX + boxW - 14, cy + 1);

    const ly = topY + tapeH + 16;
    const vsiSign = ac.vsiFpm >= 0 ? '+' : '';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = Math.abs(ac.vsiFpm) > 850 ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(`VSI ${vsiSign}${Math.round(ac.vsiFpm)}`, spineX, ly);
    ctx.fillStyle = ac.aglFt < 240 && !ac.onGround ? HUD_AMBER : HUD_GREEN;
    ctx.fillText(`RALT ${Math.round(ac.aglFt)} FT`, spineX, ly + 16);
    ctx.restore();
  }

  // Frameless Top-Left AWACS Radio & Top-Right Weapons / Score Telemetry
  drawTopTelemetry(ctx, W, ac, mission, combat, navTarget, inputState, cameraMode) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 6, 0.96)';
    ctx.shadowBlur = 5;

    // Top-Left: Aircraft Callsign, Mission Name, Live AWACS Radio Comms
    const viewLabel = cameraMode === CAMERA_MODES.COCKPIT ? 'COCKPIT' : cameraMode === CAMERA_MODES.ORBIT ? 'DECK VIEW' : 'CHASE';
    ctx.fillStyle = HUD_AMBER;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${ac.spec.name}  //  ${viewLabel}`, 20, 16);

    ctx.fillStyle = '#eafff2';
    ctx.font = `bold 14px ${FONT_MONO}`;
    ctx.fillText(mission.def.name, 20, 33);

    const awacs = ac.stoppedOnRunway
      ? `[BOSS] ${ac.spec.callsign} WIRE ${ac.wireNumber || 3} TRAP · WELCOME ABOARD`
      : combat?.lockedTarget?.locked
        ? `[OVERLORD] ${combat.lockedTarget.name} LOCKED · FOX-2 READY [RMB]`
        : mission.def.mode === 'recovery'
          ? `[LSO] ${ac.spec.callsign} CALL THE BALL · CVN-09 DECK CLEAR`
          : `[OVERLORD] CV-77 FLAK HEAVY · WEAPONS FREE [LMB/RMB]`;
    ctx.fillStyle = combat?.lockedTarget?.locked ? HUD_RED : HUD_GREEN;
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.fillText(awacs, 20, 52);

    // Top-Right: Weapons Status (GUN / MSL), Kills & Score
    const rx = W - 20;
    ctx.textAlign = 'right';
    const lockTag = combat?.lockedTarget?.locked ? 'LOCK' : 'RDY';
    ctx.fillStyle = combat?.lockedTarget?.locked ? HUD_RED : HUD_GREEN;
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillText(`GUN ${String(ac.cannonAmmo).padStart(3, '0')}  |  MSL ${ac.missileAmmo} [${lockTag}]`, rx, 16);

    ctx.fillStyle = HUD_AMBER;
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.fillText(`SCORE ${String(Math.round(mission.score)).padStart(5, '0')}`, rx, 34);

    const mins = Math.floor(mission.elapsedSec / 60);
    const secs = Math.floor(mission.elapsedSec % 60);
    const tStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    ctx.fillStyle = '#b4ffd0';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.fillText(`AIR ${mission.killsAir} · SHIP ${mission.killsShip} · T+${tStr}`, rx, 54);
    ctx.restore();
  }

  // Bottom-Left Corner MFD: Rotating Green Naval Tactical Radar
  drawNavalRadarMfd(ctx, x, y, size, ac, combat, mission, timeSec) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const r = size * 0.44;
    const rangeM = 4600;
    const ppm = r / rangeM;

    ctx.save();
    this.fillBox(ctx, x, y, size, size, 8, MFD_BG, MFD_BORDER, 1.5);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Subtle ocean radar grid
    ctx.fillStyle = 'rgba(3, 16, 10, 0.85)';
    ctx.fillRect(x, y, size, size);

    ctx.translate(cx, cy);
    ctx.rotate(degToRad(-ac.hdgDeg));

    // Friendly Carrier CVN-09 & Escorts (bright cyan-green)
    const drawShipBlip = (sx, sz, hdg, col, big = false) => {
      const bx = (sx - ac.pos[0]) * ppm;
      const bz = (sz - ac.pos[2]) * ppm;
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(degToRad(hdg));
      ctx.fillStyle = col;
      ctx.fillRect(big ? -3.2 : -2, big ? -6.5 : -3.5, big ? 6.4 : 4, big ? 13 : 7);
      ctx.restore();
    };

    drawShipBlip(FRIENDLY_CARRIER.x, FRIENDLY_CARRIER.z, FRIENDLY_CARRIER.headingDeg, HUD_CYAN, true);
    for (const e of FRIENDLY_ESCORTS) drawShipBlip(e.x, e.z, e.headingDeg, 'rgba(79, 244, 255, 0.7)', false);

    // Hostile Fleet CV-77 & AA Cruisers (amber-red)
    if (combat) {
      for (const s of combat.enemyShips) {
        if (!s.alive) continue;
        drawShipBlip(s.pos[0], s.pos[2], s.isCarrier ? ENEMY_CARRIER.headingDeg : 265, s.isCarrier ? HUD_RED : HUD_AMBER, s.isCarrier);
      }
      // Patrolling Red Bandit Triangles!
      for (const f of combat.enemyFighters) {
        if (!f.alive) continue;
        const bx = (f.pos[0] - ac.pos[0]) * ppm;
        const bz = (f.pos[2] - ac.pos[2]) * ppm;
        ctx.fillStyle = HUD_RED;
        ctx.beginPath();
        ctx.arc(bx, bz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Rotating phosphor-green sweep beam
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const sweep = (timeSec * 2.1) % (Math.PI * 2);
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, 'rgba(56, 255, 122, 0.28)');
    grad.addColorStop(1, 'rgba(56, 255, 122, 0.03)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sweep - 0.62, sweep);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 255, 122, 0.80)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
    ctx.stroke();
    ctx.restore();

    // Range rings + ownship chevron
    ctx.strokeStyle = 'rgba(56, 255, 122, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    ctx.fillStyle = '#eafff2';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 4.5, cy + 5); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = HUD_GREEN_SOFT;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = HUD_GREEN;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RDR 2.5NM', x + 7, y + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = HUD_CYAN;
    ctx.fillText('CVN', x + size - 7, y + 6);
    ctx.restore();
  }

  // Bottom-Right Corner MFD: Live Selected-Jet Wireframe Schematic + Compact Fuel/Hull/N1/PAPI
  drawSystemsMfd(ctx, x, y, w, h, ac, mission, isCockpit) {
    ctx.save();
    this.fillBox(ctx, x, y, w, h, 8, MFD_BG, MFD_BORDER, 1.5);

    // Left half of MFD: Live top-down Fighter Silhouette (KF-21, VX-14, A-12)
    const cx = x + 56;
    const cy = y + h * 0.54;
    const sc = 0.72;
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
    ctx.fillStyle = 'rgba(56, 255, 122, 0.10)';
    ctx.fillRect(-68, -68, 136, 136);
    const fillY = 56 * sc - fuelFill * 120 * sc;
    ctx.fillStyle = ac.fuel < 20 ? 'rgba(255, 42, 60, 0.48)' : 'rgba(56, 255, 122, 0.34)';
    ctx.fillRect(-68, fillY, 136, 136);
    ctx.restore();

    drawJetPath();
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = HUD_AMBER;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(ac.spec.id.toUpperCase(), x + 8, y + 7);

    // Right half of MFD: PAPI Optical Glideslope + Fuel / Hull / N1 / G bars
    const rx = x + 112;
    const rw = w - 122;
    const { lamps, glideAngleDeg } = computeCarrierPapi(FRIENDLY_CARRIER, ac.pos);

    ctx.fillStyle = '#9cf5bc';
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`BALL ${glideAngleDeg.toFixed(1)}°`, rx, y + 9);
    for (let i = 0; i < 4; i++) {
      const isW = lamps[i].isWhite;
      ctx.fillStyle = isW ? '#fffbe6' : '#ff2e38';
      ctx.beginPath();
      ctx.arc(rx + rw - 54 + i * 16, y + 14, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const rows = [
      { label: 'N1', val: clamp(ac.throttle / 1.2, 0, 1), txt: `${Math.round(ac.throttle * 100)}%`, col: ac.afterburnerActive ? HUD_AMBER : HUD_GREEN },
      { label: 'FL', val: fuelFill, txt: `${Math.round(ac.fuel)}%`, col: ac.fuel < 20 ? HUD_RED : HUD_GREEN },
      { label: 'HL', val: clamp(ac.hull / 100, 0, 1), txt: `${Math.round(ac.hull)}%`, col: hullCol },
      { label: 'G ', val: clamp(Math.abs(ac.gLoad) / 9, 0, 1), txt: `${ac.gLoad.toFixed(1)}G`, col: Math.abs(ac.gLoad) > 5.5 ? HUD_AMBER : HUD_GREEN },
    ];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const ry = y + 34 + i * 24;
      ctx.fillStyle = '#9cf5bc';
      ctx.font = `bold 10.5px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(r.label, rx, ry + 5);
      ctx.fillStyle = 'rgba(56, 255, 122, 0.14)';
      ctx.fillRect(rx + 22, ry + 1, rw - 58, 8);
      ctx.fillStyle = r.col;
      ctx.fillRect(rx + 22, ry + 1, (rw - 58) * r.val, 8);
      ctx.fillStyle = '#eafff2';
      ctx.textAlign = 'right';
      ctx.fillText(r.txt, rx + rw, ry + 5);
    }

    ctx.restore();
  }

  drawAlertsAndBanner(ctx, W, H, ac, mission, combat, timeSec) {
    const cx = W * 0.5;
    const blink = Math.sin(timeSec * 12) > 0;
    const alerts = [];
    if (ac.stallWarning) alerts.push({ text: 'STALL — NOSE DOWN / ADD THRUST', col: HUD_RED });
    if (ac.pullUpWarning) alerts.push({ text: 'ALTITUDE — PULL UP', col: HUD_RED });
    if (ac.overGWarning) alerts.push({ text: 'OVER-G LIMIT', col: HUD_RED });
    if (ac.lowFuelWarning) alerts.push({ text: 'BINGO FUEL — RTB CVN-09', col: HUD_AMBER });

    if (alerts.length > 0 && blink) {
      const a = alerts[0];
      const bw = 310;
      this.fillBox(ctx, cx - bw * 0.5, 96, bw, 30, 5, 'rgba(32, 6, 8, 0.88)', a.col, 2);
      ctx.fillStyle = a.col;
      ctx.font = `bold 13.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚠ ${a.text}`, cx, 111);
    }

    if (mission.bannerTimer > 0 && mission.bannerText) {
      const alpha = clamp(mission.bannerTimer, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 350;
      this.fillBox(ctx, cx - bw * 0.5, 134, bw, 32, 5, 'rgba(4, 14, 9, 0.86)', HUD_GREEN, 1.6);
      ctx.fillStyle = '#eafff2';
      ctx.font = `bold 13.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mission.bannerText, cx, 150);
      ctx.restore();
    }
  }

  fillBox(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.2) {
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
