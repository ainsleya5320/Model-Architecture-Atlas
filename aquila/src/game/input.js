// Keyboard and mouse. The mouse steers the camera; the way it was moving when a button went down
// picks the direction of the attack or block (as in Mount & Blade).

import { onSettings } from '../settings.js';

const DIR_WINDOW = 0.16; // seconds of recent mouse movement that count towards a direction

const SPEED = 0.0023; // radians for each dot the mouse moves

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.yaw = 0; this.pitch = 0.2;
    this.sensitivity = SPEED; this.up = 1; onSettings((s) => { this.sensitivity = SPEED * s.mouse; this.up = s.invert ? -1 : 1; });
    this.attack = false; this.block = false; this.strike = false; // strike: the attack button has gone down since this was last cleared
    this.attackDir = 'slash'; this.blockDir = 'down';
    this.recentX = 0; this.recentY = 0;
    this.locked = false; this.grab = null; // grab: whoever has taken the mouse over (see command.js)
    this.pressed = []; // one-shot key presses since the last poll
    this.onLockChange = () => {};

    document.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code); this.pressed.push(e.code);
      if (this.locked && ['Tab', 'Space', 'KeyR', 'KeyE', 'KeyQ', 'KeyV'].includes(e.code)) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.attack = this.block = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.keys.clear(); this.attack = this.block = false; }
      this.onLockChange(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      if (this.grab) { this.grab.move(e.movementX, e.movementY); return; }
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch = Math.max(-0.35, Math.min(1.1, this.pitch + e.movementY * this.sensitivity * this.up));
      this.recentX += e.movementX; this.recentY += e.movementY;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (this.grab) { this.grab.down(e.button); return; }
      const d = this.direction();
      if (e.button === 0) { this.attack = this.strike = true; if (d) this.attackDir = { left: 'backhand', right: 'slash', up: 'overhead', down: 'thrust' }[d]; }
      if (e.button === 2) { this.block = true; this.blockDir = d || 'down'; }
    });
    document.addEventListener('wheel', (e) => { if (this.locked && this.grab) this.grab.wheel(e.deltaY); }, { passive: true });
    document.addEventListener('mouseup', (e) => { if (this.locked && this.grab) this.grab.up(e.button); if (e.button === 0) this.attack = false; if (e.button === 2) this.block = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  lock() { this.canvas.requestPointerLock?.(); }

  /** 'left' | 'right' | 'up' | 'down' from recent mouse movement, or null if it was still. */
  direction() {
    const x = this.recentX, y = this.recentY;
    if (Math.hypot(x, y) < 6) return null;
    return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
  }

  /** Call once a frame. Returns the keys pressed since the last call. */
  poll(dt) {
    const k = Math.exp(-dt / DIR_WINDOW);
    this.recentX *= k; this.recentY *= k;
    const p = this.pressed; this.pressed = [];
    return p;
  }

  /** Movement wish in world space for the current camera yaw. */
  move(out) {
    const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0), r = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), n = Math.hypot(f, r) || 1;
    out.mx = (s * f - c * r) / n; out.mz = (c * f + s * r) / n;
    out.fwd = f; out.turn = r; // on horseback: rein and leg, not a direction to walk in
    out.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return out;
  }
}
