// Zero-conflict Chrome-safe Naval Combat Controls:
// - NO Ctrl bindings anywhere!
// - LMB (or Space) = 20mm Rotary Autocannon | RMB = Lock-On Homing Missiles (contextmenu prevented!)
// - Shift / = / Wheel Up = Throttle Up | X / Z / - / Wheel Down = Throttle Down | B = Airbrake
// - War Thunder-style Mouse-Aim ON by default (M toggle) with instant W/S/A/D manual override!

import { clamp, lerp } from './math3d.js';

export class FlightInput {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();
    this.mouseYoke = true;
    this.mouseActive = false;
    this.lmbDown = false;
    this.pendingMissileFire = false;
    this.rawMouseX = 0;
    this.rawMouseY = 0;
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;
    this.pendingWheelThrottle = 0;
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (e.ctrlKey || e.metaKey) return; // Never hijack Chrome shortcuts!
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.handleKeyPress(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.lmbDown = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.rawMouseX = clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
      this.rawMouseY = clamp(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1, -1, 1);
      this.mouseActive = true;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.callbacks.onUserInteract?.();
      if (e.button === 0) {
        this.lmbDown = true;
      } else if (e.button === 2) {
        e.preventDefault();
        this.pendingMissileFire = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmbDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.callbacks.onUserInteract?.();
        const dir = e.deltaY < 0 ? 1 : -1;
        this.pendingWheelThrottle = clamp(this.pendingWheelThrottle + dir * 0.08, -0.4, 0.4);
      },
      { passive: false },
    );
  }

  handleKeyPress(code) {
    this.callbacks.onUserInteract?.();
    if (code === 'KeyC') this.callbacks.onToggleCamera?.();
    else if (code === 'KeyG') this.callbacks.onToggleGear?.();
    else if (code === 'KeyF') this.callbacks.onCycleFlaps?.();
    else if (code === 'KeyB') this.callbacks.onToggleBrake?.();
    else if (code === 'KeyV') this.callbacks.onCycleAircraft?.();
    else if (code === 'KeyM') {
      this.mouseYoke = !this.mouseYoke;
      this.callbacks.onToggleMouseAim?.(this.mouseYoke);
    } else if (code === 'KeyR') this.callbacks.onRestart?.();
    else if (code === 'KeyU') this.callbacks.onToggleMute?.();
    else if (code === 'Digit1') this.callbacks.onSelectMission?.('carrier-scramble');
    else if (code === 'Digit2') this.callbacks.onSelectMission?.('fleet-strike');
    else if (code === 'Digit3') this.callbacks.onSelectMission?.('carrier-recovery');
  }

  updateSmoothing(dt) {
    const alpha = 1 - Math.exp(-22 * clamp(dt, 0.001, 0.05));
    this.smoothMouseX = lerp(this.smoothMouseX, this.rawMouseX, alpha);
    this.smoothMouseY = lerp(this.smoothMouseY, this.rawMouseY, alpha);
  }

  sampleControls(mouseAimCmd = null) {
    const k = this.keys;
    let pitch = 0;
    if (k.has('KeyS') || k.has('ArrowDown')) pitch += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) pitch -= 1;

    let roll = 0;
    if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;

    let yaw = 0;
    if (k.has('KeyE')) yaw += 1;
    if (k.has('KeyQ')) yaw -= 1;

    const manualStick = pitch !== 0 || roll !== 0;

    if (this.mouseYoke && this.mouseActive && mouseAimCmd && !manualStick) {
      pitch = mouseAimCmd.pitch;
      roll = mouseAimCmd.roll;
      if (yaw === 0) yaw = mouseAimCmd.yaw;
    }

    let throttleDelta = 0;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal')) throttleDelta += 0.65;
    if (k.has('KeyX') || k.has('KeyZ') || k.has('Minus')) throttleDelta -= 0.65;

    const throttleStep = this.pendingWheelThrottle;
    this.pendingWheelThrottle = 0;

    const fireCannon = this.lmbDown || k.has('Space');
    const fireMissile = this.pendingMissileFire;
    this.pendingMissileFire = false;

    const wheelBrakes = k.has('KeyB') || k.has('KeyX');
    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      throttleStep,
      wheelBrakes,
      manualStick,
      fireCannon,
      fireMissile,
    };
  }
}
