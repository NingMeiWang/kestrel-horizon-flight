// Procedural Web Audio API flight soundscape (jet turbine, afterburner, airflow, alerts).
// Zero external audio assets; initializes cleanly on first user interaction.

import { clamp } from './math3d.js';

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.lastBeepTime = 0;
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

      // Turbine core whine
      this.turbineOsc = ctx.createOscillator();
      this.turbineOsc.type = 'sawtooth';
      this.turbineOsc.frequency.value = 140;
      this.turbineFilter = ctx.createBiquadFilter();
      this.turbineFilter.type = 'bandpass';
      this.turbineFilter.frequency.value = 420;
      this.turbineFilter.Q.value = 2.6;
      this.turbineGain = ctx.createGain();
      this.turbineGain.gain.value = 0.0;
      this.turbineOsc.connect(this.turbineFilter);
      this.turbineFilter.connect(this.turbineGain);
      this.turbineGain.connect(this.master);
      this.turbineOsc.start();

      // White noise buffer for jet exhaust + airflow rush
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      this.jetNoise = ctx.createBufferSource();
      this.jetNoise.buffer = noiseBuf;
      this.jetNoise.loop = true;
      this.jetFilter = ctx.createBiquadFilter();
      this.jetFilter.type = 'lowpass';
      this.jetFilter.frequency.value = 280;
      this.jetGain = ctx.createGain();
      this.jetGain.gain.value = 0.0;
      this.jetNoise.connect(this.jetFilter);
      this.jetFilter.connect(this.jetGain);
      this.jetGain.connect(this.master);
      this.jetNoise.start();

      this.started = true;
    } catch {
      // Headless or blocked audio context — fail silently.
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

    this.turbineOsc.frequency.setTargetAtTime(115 + thr * 190, now, 0.08);
    this.turbineFilter.frequency.setTargetAtTime(340 + thr * 760, now, 0.08);
    this.turbineGain.gain.setTargetAtTime(ac.crashed ? 0 : 0.06 + thr * 0.14, now, 0.08);

    const rumble = (ac.afterburnerActive ? 0.34 : 0.14) * thr + speedRatio * 0.14;
    this.jetFilter.frequency.setTargetAtTime(220 + thr * 680 + speedRatio * 420, now, 0.08);
    this.jetGain.gain.setTargetAtTime(ac.crashed ? 0 : rumble, now, 0.08);

    // Audible stall warning pulse
    if (ac.stallWarning && now - this.lastBeepTime > 0.34) {
      this.lastBeepTime = now;
      this.playTone(840, 0.11, 'square', 0.14);
    }
  }

  playRingChime() {
    this.playTone(587.3, 0.14, 'triangle', 0.26);
    setTimeout(() => this.playTone(880.0, 0.22, 'triangle', 0.24), 75);
  }

  playSwitchClick() {
    this.playTone(420, 0.05, 'sine', 0.16);
  }

  playTouchdown() {
    this.playTone(135, 0.18, 'sawtooth', 0.22);
  }

  playCrash() {
    this.playTone(82, 0.45, 'sawtooth', 0.35);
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
