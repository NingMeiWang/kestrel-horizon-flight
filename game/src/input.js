// Keyboard + optional Mouse-Yoke flight controls and avionics toggles.

import { clamp } from './math3d.js';

export class FlightInput {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();
    this.mouseYoke = false;
    this.mouseX = 0; // -1..1
    this.mouseY = 0; // -1..1
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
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
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
      this.mouseY = clamp(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1, -1, 1);
    });

    this.canvas.addEventListener('mousedown', () => {
      this.callbacks.onUserInteract?.();
    });
  }

  handleKeyPress(code) {
    this.callbacks.onUserInteract?.();
    if (code === 'KeyC') this.callbacks.onToggleCamera?.();
    else if (code === 'KeyG') this.callbacks.onToggleGear?.();
    else if (code === 'KeyF') this.callbacks.onCycleFlaps?.();
    else if (code === 'KeyB') this.callbacks.onToggleBrake?.();
    else if (code === 'KeyM') this.mouseYoke = !this.mouseYoke;
    else if (code === 'KeyR') this.callbacks.onRestart?.();
    else if (code === 'KeyU') this.callbacks.onToggleMute?.();
    else if (code === 'Digit1') this.callbacks.onSelectMission?.('alpine-rings');
    else if (code === 'Digit2') this.callbacks.onSelectMission?.('island-approach');
    else if (code === 'Digit3') this.callbacks.onSelectMission?.('storm-recon');
  }

  sampleControls() {
    const k = this.keys;
    // Aviation convention: W / ArrowDown pitches nose down, S / ArrowUp pitches nose up
    let pitch = 0;
    if (k.has('KeyS') || k.has('ArrowDown')) pitch += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) pitch -= 1;

    let roll = 0;
    if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;

    let yaw = 0;
    if (k.has('KeyE')) yaw += 1;
    if (k.has('KeyQ')) yaw -= 1;

    if (this.mouseYoke && pitch === 0 && roll === 0) {
      roll = Math.abs(this.mouseX) > 0.06 ? clamp(this.mouseX * 1.25, -1, 1) : 0;
      pitch = Math.abs(this.mouseY) > 0.06 ? clamp(this.mouseY * 1.25, -1, 1) : 0;
    }

    let throttleDelta = 0;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal')) throttleDelta += 0.65;
    if (k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus')) throttleDelta -= 0.65;

    const wheelBrakes = k.has('Space') || k.has('KeyB');
    return { pitch, roll, yaw, throttleDelta, wheelBrakes };
  }
}
