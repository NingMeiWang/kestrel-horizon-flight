import { clamp as cl } from './math3d.js';

const { abs, min, max, random } = Math, as = Object.assign;
const OT = { s: 'sine', t: 'triangle', w: 'sawtooth', q: 'square' };
const FT = { l: 'lowpass', b: 'bandpass', h: 'highpass' };
const FX = {
  ab: [['s', 64, 34, .44, .32], ['l', 380, 160, .55, .28, 0, .8]],
  msl: [['t', 1950, 420, .04, .24], ['s', 92, 44, .11, .28], ['b', 2600, 760, 1.15, .38, .025, 1.8], ['l', 340, 110, 1, .24, .025, .8]],
  lock: [['s', 1520, 0, .065, .16], ['s', 1920, 0, .095, .18, .085]],
  cat: [['b', 2600, 880, 1.7, .34, 0, 1.2], ['t', 65, 165, 1.65, .26], ['s', 110, 72, .14, .32]],
  flare: [['t', 460, 130, .055, .28], ['t', 410, 115, .055, .24, .055], ['h', 2600, 1800, .34, .24, .01, 1]],
  sam: [['q', 2280, 1720, .075, .13], ['q', 2280, 1720, .075, .13, .105]],
  ring: [['t', 587, 0, .14, .22], ['t', 880, 0, .22, .2, .075]],
  clk: [['s', 540, 0, .045, .12]],
};

export class FlightAudio {
  constructor() { this.ctx = this.buf = null; this.muted = this.started = this.wasAB = false; this.lastBeep = 0; }

  unlock() {
    const AC = !this.started && !this.muted && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    try {
      const c = (this.ctx = new AC()), m = (this.master = c.createGain()), sr = c.sampleRate;
      m.gain.value = .28; m.connect(c.destination);
      const buf = (this.buf = c.createBuffer(1, sr, sr)), d = buf.getChannelData(0);
      for (let i = 0, b = 0; i < sr; i++) { const w = random() * 2 - 1; d[i] = cl((b = .975 * b + w * .15) + w * .22, -1, 1); }
      const mk = (k, f, q) => {
        const g = c.createGain(), s = q ? as(c.createBufferSource(), { buffer: buf, loop: true }) : as(c.createOscillator(), { type: OT[k] });
        const p = q ? as(c.createBiquadFilter(), { type: FT[k] }) : s;
        g.gain.value = 0; s.start();
        if (q) { p.Q.value = q; s.connect(p); }
        p.frequency.value = f; p.connect(g).connect(m);
        return [p.frequency, g.gain];
      };
      this.ps = [['l', 120, .9, .12, .1], ['s', 60, 0, .12, .1], ['t', 740, 0, .14, .14], ['b', 460, .72, .1, .09], ['b', 950, 1.1, .08, .08]]
        .flatMap(([k, f, q, t1, t2]) => { const [fp, gp] = mk(k, f, q); return [[fp, t1], [gp, t2]]; });
      this.started = true;
    } catch {}
  }

  setMuted(m) { this.muted = m; this.master?.gain.setTargetAtTime(m ? 0 : .28, this.ctx.currentTime, .05); }

  fx(items) {
    if (!this.started || this.muted) return;
    const c = this.ctx, now = c.currentTime;
    for (const [k, f0, f1, d, v, dl = 0, q = 0] of items) {
      const nz = k in FT, t = now + dl, g = c.createGain(), gn = g.gain;
      gn.setValueAtTime(5e-4, t); gn.linearRampToValueAtTime(v, t + min(.012, d * .35)); gn.exponentialRampToValueAtTime(8e-4, t + d);
      const s = nz ? as(c.createBufferSource(), { buffer: this.buf }) : as(c.createOscillator(), { type: OT[k] });
      const p = nz ? as(c.createBiquadFilter(), { type: FT[k] }) : s;
      if (nz) { p.Q.value = q; s.connect(p); }
      p.frequency.setValueAtTime(f0, t); if (f1) p.frequency.exponentialRampToValueAtTime(max(15, f1), t + d);
      p.connect(g).connect(this.master); s.start(t); s.stop(t + d + .03);
    }
  }

  update(ac) {
    if (!this.started || this.muted) return;
    const c = this.ctx, now = c.currentTime;
    c.state[0] == 's' && c.resume().catch(() => {});
    const th = ac.fuel > 0 ? cl(ac.throttle / 1.2, 0, 1) : 0, sp = cl(ac.iasKt / 340, 0, 1.25);
    const gb = cl((abs(ac.gLoad) - 2.6) / 5.2, 0, 1), ab = +(ac.afterburnerActive && !ac.crashed);
    if (ab && !this.wasAB) this.fx(FX.ab);
    this.wasAB = !!ab;
    if (ac.crashed) return this.ps.forEach(([p], i) => i % 2 && p.setTargetAtTime(0, now, .12));
    const ps = { vx14: 1.12, fa19: .82, a12: .82 }[ac.aircraftId] || 1;
    const vs = [95 + th * 115 + ab * 35, .1 + th * .2 + ab * .18, (52 + th * 40) * ps, .03 + th * .06 + ab * .05, (580 + th * 920) * ps, .016 + th * .022, 280 + th * 1050 + ab * 260, .04 + th * .14 + ab * .14, 600 + sp * 950 + ac.brakePos * 620 + gb * 400, ac.onGround ? sp * .04 : cl(sp * .09 + gb * .14 + ac.brakePos * sp * .22, 0, .34)];
    this.ps.forEach(([p, tc], i) => p.setTargetAtTime(vs[i], now, tc));
    if (ac.stallWarning && now - this.lastBeep > .36) { this.lastBeep = now; this.fx([['t', 860, 0, .09, .14]]); }
  }

  playCrash() { this.playExplosion(1); }
  playCannonShot(h) { this.fx([['t', h ? 88 : 118, h ? 42 : 58, .045, h ? .24 : .18], ['w', h ? 1120 : 1350, 380, .028, .08], ['b', h ? 720 : 1120, 620, .04, h ? .22 : .16, 0, .9]]); }
  playHitConfirm(k, m) { this.fx([['t', m ? 2150 : 2450, 1180, .055, k ? .3 : .22], ['s', 3300, 0, .028, k ? .2 : .14], ...(k ? [['s', 115, 38, .28, .36], ['t', 1760, 0, .09, .2, .03], ['t', 2349, 0, .16, .22, .1]] : [])]); }
  playExplosion(b) { const d = b ? 1.15 : .55; this.fx([['s', b ? 74 : 96, b ? 24 : 38, d * .8, b ? .44 : .26], ['l', b ? 420 : 620, 95, d, b ? .46 : .28, 0, .8], ['b', 1450, 950, .24, b ? .22 : .14, 0, .8]]); }
  playTouchdown(w = 3) { const f = 225 + cl(w, 1, 4) * 14; this.fx([['b', 880, 340, .16, .28, 0, 3.2], ['s', 125, 42, .24, .36], ['t', f, 0, .42, .18, .04], ['s', f * 2.13, 0, .32, .12, .04]]); }
}

for (const [m, k] of Object.entries({ AfterburnerIgnite: 'ab', MissileLaunch: 'msl', LockTone: 'lock', CatapultLaunch: 'cat', FlarePop: 'flare', SamWarning: 'sam', RingChime: 'ring', SwitchClick: 'clk' })) {
  FlightAudio.prototype['play' + m] = function () { this.fx(FX[k]); };
}
