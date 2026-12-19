// Procedural Web Audio API Naval Combat Flight Synthesizer:
// Turbine whine, afterburner roar, airbrake drag whoosh, 20mm rotary cannon brrrt,
// missile launch whoosh, radar lock-on tone, explosions, stall horn, and carrier wire trap clang!

import { clamp } from './math3d.js';

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.lastBeepTime = 0;
    this.noiseBuf = null;
  }

  unlock() {
    if (this.started || this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(ctx.destination);

      // Shared white noise buffer
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = noiseBuf;

      // Jet turbine core
      this.turbineOsc = ctx.createOscillator();
      this.turbineOsc.type = 'sawtooth';
      this.turbineOsc.frequency.value = 140;
      this.turbineFilter = ctx.createBiquadFilter();
      this.turbineFilter.type = 'bandpass';
      this.turbineFilter.frequency.value = 420;
      this.turbineFilter.Q.value = 2.6;
      this.turbineGain = ctx.createGain();
      this.turbineGain.gain.value = 0;
      this.turbineOsc.connect(this.turbineFilter);
      this.turbineFilter.connect(this.turbineGain);
      this.turbineGain.connect(this.master);
      this.turbineOsc.start();

      // Afterburner & aerodynamic rush + airbrake drag whoosh
      this.jetNoise = ctx.createBufferSource();
      this.jetNoise.buffer = noiseBuf;
      this.jetNoise.loop = true;
      this.jetFilter = ctx.createBiquadFilter();
      this.jetFilter.type = 'lowpass';
      this.jetFilter.frequency.value = 280;
      this.jetGain = ctx.createGain();
      this.jetGain.gain.value = 0;
      this.jetNoise.connect(this.jetFilter);
      this.jetFilter.connect(this.jetGain);
      this.jetGain.connect(this.master);
      this.jetNoise.start();

      this.started = true;
    } catch {
      // Headless or blocked audio context — fail silently
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.24, this.ctx.currentTime, 0.05);
    }
  }

  update(ac) {
    if (!this.started || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const thr = ac.fuel > 0 ? clamp(ac.throttle, 0, 1.2) : 0;
    const speedRatio = clamp(ac.iasKt / 340, 0, 1.2);
    const brakeWhoosh = ac.brakePos * speedRatio * 0.24;

    this.turbineOsc.frequency.setTargetAtTime(118 + thr * 205, now, 0.07);
    this.turbineFilter.frequency.setTargetAtTime(340 + thr * 780, now, 0.07);
    this.turbineGain.gain.setTargetAtTime(ac.crashed ? 0 : 0.055 + thr * 0.13, now, 0.07);

    const rumble = (ac.afterburnerActive ? 0.36 : 0.13) * thr + speedRatio * 0.13 + brakeWhoosh;
    this.jetFilter.frequency.setTargetAtTime(220 + thr * 720 + speedRatio * 440 + ac.brakePos * 850, now, 0.07);
    this.jetGain.gain.setTargetAtTime(ac.crashed ? 0 : rumble, now, 0.07);

    if (ac.stallWarning && now - this.lastBeepTime > 0.34) {
      this.lastBeepTime = now;
      this.playTone(840, 0.11, 'square', 0.14);
    }
  }

  playCannonShot() {
    this.playTone(145, 0.048, 'sawtooth', 0.16);
    this.playNoiseBurst(0.042, 950, 0.14);
  }

  playMissileLaunch() {
    this.playNoiseBurst(0.45, 1600, 0.32);
    this.playTone(320, 0.26, 'sawtooth', 0.16);
  }

  playLockTone() {
    this.playTone(1320, 0.12, 'sine', 0.18);
  }

  playExplosion(big = false) {
    this.playNoiseBurst(big ? 0.72 : 0.38, big ? 340 : 520, big ? 0.42 : 0.26);
    this.playTone(big ? 58 : 88, big ? 0.48 : 0.22, 'sawtooth', big ? 0.30 : 0.18);
  }

  playRingChime() {
    this.playTone(587.3, 0.14, 'triangle', 0.24);
    setTimeout(() => this.playTone(880.0, 0.22, 'triangle', 0.22), 75);
  }

  playSwitchClick() {
    this.playTone(420, 0.05, 'sine', 0.14);
  }

  playTouchdown() {
    this.playTone(130, 0.20, 'sawtooth', 0.24);
    this.playNoiseBurst(0.18, 650, 0.20);
  }

  playCrash() {
    this.playExplosion(true);
  }

  playNoiseBurst(duration, cutoffHz, volume) {
    if (!this.started || !this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoffHz, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playTone(freq, duration, type = 'sine', volume = 0.2) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
