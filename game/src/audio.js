// Kestrel Horizon V4 — AAA 100% Procedural Web Audio API Naval Combat Synthesizer:
// - 4-Layer Dual-Spool Jet Engine (sub-bass combustion rumble + N1/N2 metallic turbine whine +
//   pink-noise jet exhaust & G/airbrake buffet + afterburner ignition THOOM-ROAR transient)
// - 2-Stage Fox-2 / AMRAAM Missile Launch (mechanical pylon clack + swept Doppler rocket whoosh & sizzle)
// - Punchy M61 20mm Vulcan / 30mm GAU-8 rotary bark, Fox-2 dual-pip lock tone, high-clarity armor hit-confirm
//   & kill confirmation chimes, steam catapult blast, and metallic arresting-wire trap clang!

import { clamp } from './math3d.js';

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.lastBeepTime = 0;
    this.wasAfterburner = false;
    this.pinkNoiseBuf = null;
    this.brownNoiseBuf = null;
    this.softClipCurve = null;
  }

  makeSoftClipCurve(drive = 2.4) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
  }

  unlock() {
    if (this.started || this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus with gentle dynamics compressor so gunfire + explosions + afterburner stay punchy & clip-free
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.master = ctx.createGain();
      this.master.gain.value = 0.30;
      this.master.connect(this.compressor);
      this.compressor.connect(ctx.destination);

      this.softClipCurve = this.makeSoftClipCurve(2.5);

      // Generate 3-second Pink Noise (-3dB/oct, Paul Kellet filter) & Brown Noise (-6dB/oct) buffers
      const sr = ctx.sampleRate;
      const len = sr * 3;
      const pinkBuf = ctx.createBuffer(1, len, sr);
      const brownBuf = ctx.createBuffer(1, len, sr);
      const pData = pinkBuf.getChannelData(0);
      const bData = brownBuf.getChannelData(0);

      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let brown = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        pData[i] = clamp((b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11, -1, 1);
        b6 = white * 0.115926;

        brown = (brown + 0.024 * white) / 1.024;
        bData[i] = clamp(brown * 3.4, -1, 1);
      }
      this.pinkNoiseBuf = pinkBuf;
      this.brownNoiseBuf = brownBuf;

      // =====================================================================
      // LAYER 1: Sub-Bass Jet Combustion Rumble (Brown noise + sub-sine -> warm saturation)
      // =====================================================================
      this.subShaper = ctx.createWaveShaper();
      this.subShaper.curve = this.softClipCurve;
      this.subShaper.oversample = '2x';

      this.subNoise = ctx.createBufferSource();
      this.subNoise.buffer = brownBuf;
      this.subNoise.loop = true;
      this.subFilter = ctx.createBiquadFilter();
      this.subFilter.type = 'lowpass';
      this.subFilter.frequency.value = 120;
      this.subFilter.Q.value = 0.9;
      this.subNoiseGain = ctx.createGain();
      this.subNoiseGain.gain.value = 0;

      this.subOsc = ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.value = 60;
      this.subOscGain = ctx.createGain();
      this.subOscGain.gain.value = 0;

      this.subNoise.connect(this.subFilter);
      this.subFilter.connect(this.subNoiseGain);
      this.subNoiseGain.connect(this.subShaper);
      this.subOsc.connect(this.subOscGain);
      this.subOscGain.connect(this.subShaper);
      this.subShaper.connect(this.master);
      this.subNoise.start();
      this.subOsc.start();

      // =====================================================================
      // LAYER 2: Dual-Spool N1/N2 Metallic Turbine Compressor Whine (smooth spool-up!)
      // =====================================================================
      this.n1Osc = ctx.createOscillator();
      this.n1Osc.type = 'sine';
      this.n1Osc.frequency.value = 620;

      this.n2Osc = ctx.createOscillator();
      this.n2Osc.type = 'triangle';
      this.n2Osc.frequency.value = 1320;

      this.n2Mix = ctx.createGain();
      this.n2Mix.gain.value = 0.42;

      this.turbineRes = ctx.createBiquadFilter();
      this.turbineRes.type = 'bandpass';
      this.turbineRes.frequency.value = 980;
      this.turbineRes.Q.value = 4.8;

      this.turbineGain = ctx.createGain();
      this.turbineGain.gain.value = 0;

      this.n1Osc.connect(this.turbineRes);
      this.n2Osc.connect(this.n2Mix);
      this.n2Mix.connect(this.turbineRes);
      this.turbineRes.connect(this.turbineGain);
      this.turbineGain.connect(this.master);
      this.n1Osc.start();
      this.n2Osc.start();

      // =====================================================================
      // LAYER 3: Broadband Pink-Noise Jet Exhaust Roar + High-G / Airbrake Airflow Buffet
      // =====================================================================
      this.exhaustSrc = ctx.createBufferSource();
      this.exhaustSrc.buffer = pinkBuf;
      this.exhaustSrc.loop = true;

      this.exhaustFilter = ctx.createBiquadFilter();
      this.exhaustFilter.type = 'bandpass';
      this.exhaustFilter.frequency.value = 460;
      this.exhaustFilter.Q.value = 0.72;

      this.exhaustGain = ctx.createGain();
      this.exhaustGain.gain.value = 0;

      this.exhaustSrc.connect(this.exhaustFilter);
      this.exhaustFilter.connect(this.exhaustGain);
      this.exhaustGain.connect(this.master);
      this.exhaustSrc.start();

      this.airSrc = ctx.createBufferSource();
      this.airSrc.buffer = pinkBuf;
      this.airSrc.loop = true;

      this.airFilter = ctx.createBiquadFilter();
      this.airFilter.type = 'bandpass';
      this.airFilter.frequency.value = 950;
      this.airFilter.Q.value = 1.1;

      this.airGain = ctx.createGain();
      this.airGain.gain.value = 0;

      this.airSrc.connect(this.airFilter);
      this.airFilter.connect(this.airGain);
      this.airGain.connect(this.master);
      this.airSrc.start();

      this.started = true;
    } catch {
      // Headless or blocked audio context — fail silently
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.30, this.ctx.currentTime, 0.05);
    }
  }

  update(ac) {
    if (!this.started || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const thr = ac.fuel > 0 ? clamp(ac.throttle, 0, 1.2) : 0;
    const thrNorm = clamp(thr / 1.2, 0, 1);
    const speedRatio = clamp(ac.iasKt / 340, 0, 1.25);
    const gBuffet = clamp((Math.abs(ac.gLoad) - 2.6) / 5.2, 0, 1);
    const abActive = Boolean(ac.afterburnerActive && !ac.crashed);

    // Layer 4: Automatic Afterburner Ignition "THOOM-ROAR!" on dry -> A/B transition!
    if (abActive && !this.wasAfterburner) {
      this.playAfterburnerIgnite();
    }
    this.wasAfterburner = abActive;

    // Distinct acoustic pitch character per airframe (A-12 TF34 high-bypass hum vs VX-14 crisp shriek)
    const pitchScale = ac.aircraftId === 'vx14' ? 1.12 : ac.aircraftId === 'a12' ? 0.82 : 1.0;

    if (ac.crashed) {
      this.subNoiseGain.gain.setTargetAtTime(0, now, 0.12);
      this.subOscGain.gain.setTargetAtTime(0, now, 0.12);
      this.turbineGain.gain.setTargetAtTime(0, now, 0.12);
      this.exhaustGain.gain.setTargetAtTime(0, now, 0.12);
      this.airGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    // Layer 1: Deep sub-bass combustion rumble
    this.subFilter.frequency.setTargetAtTime(95 + thrNorm * 115 + (abActive ? 35 : 0), now, 0.12);
    this.subNoiseGain.gain.setTargetAtTime(0.08 + thrNorm * 0.18 + (abActive ? 0.16 : 0), now, 0.10);
    this.subOsc.frequency.setTargetAtTime((52 + thrNorm * 40) * pitchScale, now, 0.12);
    this.subOscGain.gain.setTargetAtTime(0.03 + thrNorm * 0.06 + (abActive ? 0.05 : 0), now, 0.10);

    // Layer 2: Dual-spool N1/N2 metallic turbine compressor whine (0.14s authentic spool inertia)
    const n1Freq = (520 + thrNorm * 760) * pitchScale;
    const n2Freq = (1080 + thrNorm * 1370) * pitchScale;
    this.n1Osc.frequency.setTargetAtTime(n1Freq, now, 0.14);
    this.n2Osc.frequency.setTargetAtTime(n2Freq, now, 0.14);
    this.turbineRes.frequency.setTargetAtTime((n1Freq + n2Freq) * 0.48, now, 0.14);
    this.turbineGain.gain.setTargetAtTime(0.014 + thrNorm * 0.022, now, 0.14);

    // Layer 3: Broadband pink-noise exhaust roar + high-G / speedbrake airflow buffet
    this.exhaustFilter.frequency.setTargetAtTime(280 + thrNorm * 1050 + (abActive ? 260 : 0), now, 0.10);
    this.exhaustGain.gain.setTargetAtTime(0.04 + thrNorm * 0.14 + (abActive ? 0.14 : 0), now, 0.09);

    const airLevel = clamp(speedRatio * 0.09 + gBuffet * 0.14 + ac.brakePos * speedRatio * 0.22, 0, 0.34);
    this.airFilter.frequency.setTargetAtTime(600 + speedRatio * 950 + ac.brakePos * 620 + gBuffet * 400, now, 0.08);
    this.airGain.gain.setTargetAtTime(ac.onGround ? speedRatio * 0.04 : airLevel, now, 0.08);

    // Cockpit stall warning warble
    if (ac.stallWarning && now - this.lastBeepTime > 0.36) {
      this.lastBeepTime = now;
      this.playTone(860, 0.09, 'triangle', 0.14);
    }
  }

  // Layer 4: Afterburner Ignition "THOOM-ROAR!" pressure punch + flame-front surge
  playAfterburnerIgnite() {
    if (!this.started || !this.ctx || this.muted || !this.brownNoiseBuf) return;
    const now = this.ctx.currentTime;

    // 62Hz -> 34Hz sub-bass pressure thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.32, now + 0.025);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.46);

    // 0.55s waveshaped flame-front roar burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(380, now);
    filt.frequency.exponentialRampToValueAtTime(160, now + 0.55);
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.softClipCurve;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    src.connect(filt);
    filt.connect(shaper);
    shaper.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.58);
  }

  // Authentic 2-Stage Fox-2 / AMRAAM Missile Launch (mechanical pylon clack + Doppler rocket whoosh & sizzle!)
  playMissileLaunch() {
    if (!this.started || !this.ctx || this.muted || !this.pinkNoiseBuf) return;
    const now = this.ctx.currentTime;

    // Stage 1 (t=0.00s): Mechanical pylon umbilical release clack + wing-pylon thump
    const clack = this.ctx.createOscillator();
    clack.type = 'triangle';
    clack.frequency.setValueAtTime(1950, now);
    clack.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.24, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    clack.connect(cg);
    cg.connect(this.master);
    clack.start(now);
    clack.stop(now + 0.05);

    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(92, now);
    thump.frequency.exponentialRampToValueAtTime(44, now + 0.09);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.28, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tg);
    tg.connect(this.master);
    thump.start(now);
    thump.stop(now + 0.12);

    // Stage 2 (t=0.025s..1.25s): Solid-rocket motor ignition & Doppler whoosh!
    const tIgn = now + 0.025;
    const whooshSrc = this.ctx.createBufferSource();
    whooshSrc.buffer = this.pinkNoiseBuf;
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.softClipCurve;

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 1.9;
    formant.frequency.setValueAtTime(680, tIgn);
    formant.frequency.exponentialRampToValueAtTime(3100, tIgn + 0.16);
    formant.frequency.exponentialRampToValueAtTime(780, tIgn + 1.18);

    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.001, tIgn);
    wg.gain.linearRampToValueAtTime(0.42, tIgn + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.001, tIgn + 1.22);

    whooshSrc.connect(shaper);
    shaper.connect(formant);
    formant.connect(wg);
    wg.connect(this.master);
    whooshSrc.start(tIgn);
    whooshSrc.stop(tIgn + 1.25);

    // High-pass propellant sizzle (> 2300 Hz)
    const sizzleSrc = this.ctx.createBufferSource();
    sizzleSrc.buffer = this.pinkNoiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2300, tIgn);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, tIgn);
    sg.gain.linearRampToValueAtTime(0.22, tIgn + 0.06);
    sg.gain.exponentialRampToValueAtTime(0.001, tIgn + 0.92);

    sizzleSrc.connect(hp);
    hp.connect(sg);
    sg.connect(this.master);
    sizzleSrc.start(tIgn);
    sizzleSrc.stop(tIgn + 0.95);

    // Low solid-rocket thrust tail
    const tailSrc = this.ctx.createBufferSource();
    tailSrc.buffer = this.brownNoiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, tIgn);
    lp.frequency.exponentialRampToValueAtTime(110, tIgn + 1.05);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.001, tIgn);
    lg.gain.linearRampToValueAtTime(0.26, tIgn + 0.05);
    lg.gain.exponentialRampToValueAtTime(0.001, tIgn + 1.08);

    tailSrc.connect(lp);
    lp.connect(lg);
    lg.connect(this.master);
    tailSrc.start(tIgn);
    tailSrc.stop(tIgn + 1.12);
  }

  // Tight mechanical M61 20mm Vulcan / 30mm GAU-8 rotary cannon bark
  playCannonShot(isHeavy = false) {
    if (!this.started || !this.ctx || this.muted || !this.pinkNoiseBuf) return;
    const now = this.ctx.currentTime;

    // Punchy low rotary thump (deeper 86Hz BRRRT for A-12 30mm GAU-8!)
    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(isHeavy ? 88 : 118, now);
    punch.frequency.exponentialRampToValueAtTime(isHeavy ? 42 : 58, now + 0.042);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(isHeavy ? 0.24 : 0.18, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    punch.connect(pg);
    pg.connect(this.master);
    punch.start(now);
    punch.stop(now + 0.05);

    // Crisp metallic breech snap (1350 -> 380 Hz)
    const snap = this.ctx.createOscillator();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(isHeavy ? 1120 : 1350, now);
    snap.frequency.exponentialRampToValueAtTime(380, now + 0.022);
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 920;
    sf.Q.value = 1.6;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.09, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    snap.connect(sf);
    sf.connect(sg);
    sg.connect(this.master);
    snap.start(now);
    snap.stop(now + 0.032);

    // Tight 0.038s bandpass muzzle blast
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isHeavy ? 720 : 1120, now);
    bp.Q.value = 0.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(isHeavy ? 0.22 : 0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.040);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(now);
    src.stop(now + 0.045);
  }

  // Crisp Fox-2 seeker lock double-pip chirp (1520 Hz + 1920 Hz)
  playLockTone() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playToneAt(1520, now, 0.065, 'sine', 0.16);
    this.playToneAt(1920, now + 0.085, 0.095, 'sine', 0.18);
  }

  // High-clarity percussive armor-impact tick + metallic ricochet snap (cuts cleanly above Vulcan & jet roar!)
  playHitConfirm(isKill = false, isMissile = false) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Percussive armor-impact tick (2450 -> 1180 Hz)
    const tick = this.ctx.createOscillator();
    tick.type = 'triangle';
    tick.frequency.setValueAtTime(isMissile ? 2150 : 2450, now);
    tick.frequency.exponentialRampToValueAtTime(1180, now + 0.045);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(isKill ? 0.30 : 0.22, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    tick.connect(tg);
    tg.connect(this.master);
    tick.start(now);
    tick.stop(now + 0.06);

    // 3300 Hz crisp metallic ricochet snap
    this.playToneAt(3300, now, 0.028, 'sine', isKill ? 0.20 : 0.14);

    if (isKill) {
      // Visceral kill confirmation sub-punch + crisp military double-chime!
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.26);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.36, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sub.connect(sg);
      sg.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.30);

      this.playToneAt(1760, now + 0.03, 0.09, 'triangle', 0.20);
      this.playToneAt(2349, now + 0.10, 0.16, 'triangle', 0.22);
    }
  }

  // Deep multi-layer detonation & naval shockwave boom
  playExplosion(big = false) {
    if (!this.started || !this.ctx || this.muted || !this.brownNoiseBuf) return;
    const now = this.ctx.currentTime;
    const dur = big ? 1.15 : 0.55;

    // Deep sub-bass detonation pressure wave
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(big ? 74 : 96, now);
    sub.frequency.exponentialRampToValueAtTime(big ? 24 : 38, now + dur * 0.72);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(big ? 0.44 : 0.26, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(now);
    sub.stop(now + dur * 0.82);

    // Waveshaped brown-noise explosion billow
    const bSrc = this.ctx.createBufferSource();
    bSrc.buffer = this.brownNoiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(big ? 420 : 620, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + dur);
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.softClipCurve;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(big ? 0.46 : 0.28, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    bSrc.connect(lp);
    lp.connect(shaper);
    shaper.connect(bg);
    bg.connect(this.master);
    bSrc.start(now);
    bSrc.stop(now + dur + 0.04);

    // Crisp debris crackle transient
    if (this.pinkNoiseBuf) {
      const pSrc = this.ctx.createBufferSource();
      pSrc.buffer = this.pinkNoiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.value = 0.8;
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(big ? 0.22 : 0.14, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      pSrc.connect(bp);
      bp.connect(pg);
      pg.connect(this.master);
      pSrc.start(now);
      pSrc.stop(now + 0.26);
    }
  }

  // Powerful 1.8s Carrier Steam Catapult Valve Blast + Accelerating Shuttle Piston Roar!
  playCatapultLaunch() {
    if (!this.started || !this.ctx || this.muted || !this.pinkNoiseBuf || !this.brownNoiseBuf) return;
    const now = this.ctx.currentTime;

    // High-pressure steam valve release hiss (2600 -> 880 Hz)
    const steam = this.ctx.createBufferSource();
    steam.buffer = this.pinkNoiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(880, now + 1.75);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.36, now + 0.06);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.80);
    steam.connect(bp);
    bp.connect(sg);
    sg.connect(this.master);
    steam.start(now);
    steam.stop(now + 1.85);

    // Accelerating steel catapult shuttle piston rumble (65 -> 165 Hz)
    const piston = this.ctx.createOscillator();
    piston.type = 'triangle';
    piston.frequency.setValueAtTime(65, now);
    piston.frequency.exponentialRampToValueAtTime(165, now + 1.55);
    const pFilt = this.ctx.createBiquadFilter();
    pFilt.type = 'lowpass';
    pFilt.frequency.value = 260;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.001, now);
    pg.gain.linearRampToValueAtTime(0.28, now + 0.08);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
    piston.connect(pFilt);
    pFilt.connect(pg);
    pg.connect(this.master);
    piston.start(now);
    piston.stop(now + 1.80);

    // Deck launch clunk
    this.playToneAt(110, now, 0.14, 'sine', 0.34);
  }

  // Heavy carrier deck tire chirp + metallic steel arresting-cable twang & hydraulic spool-out!
  playTouchdown(wireNum = 3) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Tire rubber deck chirp
    if (this.pinkNoiseBuf) {
      const chirp = this.ctx.createBufferSource();
      chirp.buffer = this.pinkNoiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(880, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.28, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      chirp.connect(bp);
      bp.connect(cg);
      cg.connect(this.master);
      chirp.start(now);
      chirp.stop(now + 0.18);
    }

    // Heavy deck landing gear impact thump
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(125, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.36, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thump.connect(tg);
    tg.connect(this.master);
    thump.start(now);
    thump.stop(now + 0.26);

    // Metallic steel arresting cable twang (detuned harmonic pair!)
    const base = 225 + clamp(wireNum, 1, 4) * 14;
    this.playToneAt(base, now + 0.04, 0.42, 'triangle', 0.18);
    this.playToneAt(base * 2.13, now + 0.04, 0.32, 'sine', 0.12);
  }

  playRingChime() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playToneAt(587.3, now, 0.14, 'triangle', 0.22);
    this.playToneAt(880.0, now + 0.075, 0.22, 'triangle', 0.20);
  }

  playSwitchClick() {
    this.playTone(540, 0.045, 'sine', 0.12);
  }

  playCrash() {
    this.playExplosion(true);
  }

  playTone(freq, duration, type = 'sine', volume = 0.2) {
    if (!this.started || !this.ctx || this.muted) return;
    this.playToneAt(freq, this.ctx.currentTime, duration, type, volume);
  }

  playToneAt(freq, startTime, duration, type = 'sine', volume = 0.2) {
    if (!this.started || !this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
