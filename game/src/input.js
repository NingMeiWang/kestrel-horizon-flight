import { clamp as cl } from './math3d.js';
const MS = 'carrier-scramble strait-sead fleet-strike bingo-trap full-campaign'.split(' ');
const AK = { C: 'ToggleCamera', G: 'ToggleGear', F: 'CycleFlaps', B: 'ToggleBrake', V: 'CycleAircraft', R: 'Restart', U: 'ToggleMute' };

export class FlightInput {
  constructor(cv, cb) {
    const s = this, ks = (s.keys = new Set()), pd = (e) => e.preventDefault(), go = (k, v) => cb['on' + k]?.(v);
    const ui = () => go('UserInteract'), on = (t, e, f, o) => t.addEventListener(e, f, o), W = window;
    s.callbacks = cb; s.mouseYoke = true; s.mouseActive = false;
    s.l = s.m = s.f = s.x = s.y = s.w = s.smoothMouseX = s.smoothMouseY = 0;
    on(W, 'keydown', (e) => {
      const c = e.code;
      if (e.ctrlKey || e.metaKey || (/w|Sp|Ta/.test(c) && pd(e), ks.has(c))) return;
      ks.add(c); ui();
      const k = c[0] == 'K' ? c[3] : '';
      AK[k] ? go(AK[k]) : k == 'M' ? go('ToggleMouseAim', s.mouseYoke = !s.mouseYoke)
        : k == 'Z' || c == 'Tab' ? (s.f = 1) : c[0] == 'D' && MS[c[5] - 1] && go('SelectMission', MS[c[5] - 1]);
    });
    on(W, 'keyup', (e) => ks.delete(e.code));
    on(W, 'blur', () => (ks.clear(), s.l = 0));
    on(W, 'mouseup', (e) => e.button || (s.l = 0));
    on(cv, 'contextmenu', pd);
    on(cv, 'mousemove', (e) => (s.x = cl(e.offsetX * 2 / cv.clientWidth - 1, -1, 1), s.y = cl(e.offsetY * 2 / cv.clientHeight - 1, -1, 1), s.mouseActive = true));
    on(cv, 'mousedown', (e) => { const b = e.button; ui(); b ? b < 3 && (pd(e), s[b < 2 ? 'f' : 'm'] = 1) : (s.l = 1); });
    on(cv, 'wheel', (e) => (pd(e), ui(), s.w = cl(s.w + (e.deltaY < 0 ? .08 : -.08), -.4, .4)), { passive: false });
  }
  updateSmoothing(dt) {
    const s = this, a = cl(dt * 18, 0, 1);
    s.smoothMouseX += (s.x - s.smoothMouseX) * a; s.smoothMouseY += (s.y - s.smoothMouseY) * a;
  }
  sampleControls(ma) {
    const s = this, h = (r) => r.test([...s.keys]);
    let pitch = h(/yS|wD/) - h(/yW|wU/), roll = h(/yD|wR/) - h(/yA|wL/), yaw = h(/yE/) - h(/yQ/), ms = !!(pitch || roll);
    if (s.mouseYoke && s.mouseActive && ma && !ms) ({ pitch, roll } = ma), yaw ||= ma.yaw;
    const o = { pitch, roll, yaw, manualStick: ms, throttleStep: s.w, throttleDelta: (h(/hi|Eq/) - h(/yX|Mi/)) * .65, wheelBrakes: h(/y[BX]/), fireCannon: !!(s.l || h(/Sp/)), fireMissile: !!s.m, deployFlares: !!s.f };
    return (s.w = s.m = s.f = 0), o;
  }
}
