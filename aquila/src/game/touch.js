// A battle by touch. The left thumb has a stick that appears where it is put down; the right thumb looks about, and has the
// sword and the shield under it. The chips that name a key on a computer are buttons here. From above, one finger moves the
// field, two turn it and bring it nearer, a tap picks a unit or sends it, and a finger held still draws a line for it to form.

const LOOK = 2.1, RIM = 52, STILL = 9, HOLD = 380; // the finger's reach against the mouse's; pixels from the middle of the stick to its rim; pixels a finger may wander in a tap; ms before a finger held still means a line
const TURNS = ['slash', 'overhead', 'backhand', 'thrust'], BY = { left: 'backhand', right: 'slash', up: 'overhead', down: 'thrust' };
const SWORD = '<svg viewBox="0 0 24 24"><path d="M20.500 2 9.600 12.900l1.500 1.500L22 3.500V2zM8.300 11.600 7 12.900l4.100 4.100 1.300-1.300zM8.200 15.400l-5 5 1.400 1.400 5-5z"/></svg>', SHIELD = '<svg viewBox="0 0 24 24"><path d="M12 2c3 1.500 6 2 8 2v8c0 5-3.500 8-8 10-4.500-2-8-5-8-10V4c2 0 5-.5 8-2zm0 5.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z"/></svg>';

export class Touch {
  constructor({ input, hud, command }) {
    Object.assign(this, { input, hud, command }); this.turn = 0; this.stick = this.look = null; this.fingers = new Map(); this.held = new Map(); this.eager = 0;
    const el = this.el = document.createElement('div'); el.id = 'pad';
    el.innerHTML = `<div class="ground"></div><i class="stick"><b></b></i><button class="strike" aria-label="Strike">${SWORD}</button><button class="shield" aria-label="Shield">${SHIELD}</button><div id="acts"></div>
      <div class="top"><button data-do="orders">Orders</button><button data-code="KeyV">Field</button><button data-do="pause" aria-label="Pause">II</button></div>
      <div class="above"><button data-do="time" class="time">Stop time</button><button data-code="KeyV" class="back">Back to your man</button></div>`;
    hud.el.prepend(el); const q = (s) => el.querySelector(s); this.knob = q('.stick'); this.ground = q('.ground'); this.back = q('.back'); this.time = q('.time');
    // what he does himself sits by the right thumb; what he tells others to do is behind "Orders"
    this.barge = document.createElement('div'); this.barge.className = 'order own'; this.barge.innerHTML = '<kbd>Space</kbd><span>Barge</span>';
    q('#acts').append(this.barge, hud.pila, hud.bow, hud.arms, hud.mount); hud.over.remove(); // (the barge button says it)

    const own = (node, down, move, up) => {
      const mine = new Set(), end = (e) => { if (mine.delete(e.pointerId)) up(e); };
      node.addEventListener('pointerdown', (e) => { e.preventDefault(); mine.add(e.pointerId); try { node.setPointerCapture(e.pointerId); } catch { /* gone already */ } down(e); });
      node.addEventListener('pointermove', (e) => { if (mine.has(e.pointerId)) move(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(k, end);
    };
    own(this.ground, (e) => this.down(e), (e) => this.move(e), (e) => this.up(e));
    // the sword: a tap is a blow from a new side each time, a flick chooses the side, and holding it draws back; sliding on turns the view, which is how a bow is aimed
    let blow = null; const begin = (dir) => { if (!blow || blow.on) return; blow.on = true; clearTimeout(blow.t); input.attackDir = dir ? BY[dir] : TURNS[this.turn++ % 4]; input.attack = input.strike = true; this.eager = 0.5; };
    own(q('.strike'), (e) => { blow = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, on: false, t: setTimeout(() => begin(null), 85) }; },
      (e) => { if (!blow) return; const x = e.clientX - blow.x, y = e.clientY - blow.y; if (!blow.on && Math.hypot(x, y) > 13) begin(Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'); else if (blow.on) this.turnBy(e.clientX - blow.lx, e.clientY - blow.ly); blow.lx = e.clientX; blow.ly = e.clientY; },
      () => { begin(null); blow = null; input.attack = false; });
    let sx = 0, sy = 0; own(q('.shield'), (e) => { sx = e.clientX; sy = e.clientY; input.block = true; input.blockDir = this.coming() || 'down'; }, (e) => { this.turnBy(e.clientX - sx, e.clientY - sy); sx = e.clientX; sy = e.clientY; }, () => { input.block = false; });
    // the chips and the small buttons
    hud.el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.order, #pad button[data-do], #pad button[data-code]'); if (!b) return; e.preventDefault(); b.classList.add('down');
      const code = b.dataset.code || (b.dataset.do ? null : codeOf(b.querySelector('kbd').textContent)); this.held.set(e.pointerId, { b, code });
      if (code) { input.pressed.push(code); input.keys.add(code); if (/^Digit/.test(code) && !command.on) hud.el.classList.remove('ordering'); return; }
      const what = b.dataset.do; if (what === 'orders') hud.el.classList.toggle('ordering'); else if (what === 'pause') input.unlock(); else if (what === 'time') input.pressed.push(command.deploying ? 'Enter' : 'Space');
    });
    hud.el.addEventListener('pointermove', (e) => { const h = this.held.get(e.pointerId); if (h?.code !== 'KeyF') return; if (h.x !== undefined) this.turnBy(e.clientX - h.x, e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; }); // (a javelin is aimed with the thumb that holds it)
    const off = (e) => { const h = this.held.get(e.pointerId); if (!h) return; this.held.delete(e.pointerId); h.b.classList.remove('down'); if (h.code) input.keys.delete(h.code); }; for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, off, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) input.unlock(); }); // (a call, or another app)
    hud.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  turnBy(dx, dy) { const I = this.input, k = this.fine ? 0.45 : 1; I.turn(dx * LOOK * k, dy * LOOK * k * 0.85); }
  /** Which way to hold the shield against the blow that is on its way to him: the thumb only has to be in time. */
  coming() { return this.hud.threatDir; }

  down(e) {
    const I = this.input, x = e.clientX, y = e.clientY;
    if (I.grab) return this.fieldDown(e);
    if (this.hud.radar.at(x, y)) { I.pressed.push('KeyV'); return; }
    if (this.hud.el.classList.contains('ordering')) this.hud.el.classList.remove('ordering');
    if (this.resting) { I.strike = true; return; } // (he has fallen, or he is speaking: a tap moves on)
    if (!this.stick && x < innerWidth * 0.45) { this.stick = { id: e.pointerId, x, y }; I.stick = { x: 0, y: 0 }; this.knob.classList.add('on'); this.knob.style.transform = `translate(${x}px, ${y}px)`; this.knob.firstChild.style.transform = ''; }
    else if (!this.look) this.look = { id: e.pointerId, x, y };
  }
  move(e) {
    if (this.fingers.has(e.pointerId)) return this.fieldMove(e);
    const S = this.stick, L = this.look;
    if (S?.id === e.pointerId) {
      let x = (e.clientX - S.x) / RIM, y = (e.clientY - S.y) / RIM; const n = Math.hypot(x, y);
      if (n > 1.35) { S.x += (x - (x / n) * 1.35) * RIM; S.y += (y - (y / n) * 1.35) * RIM; this.knob.style.transform = `translate(${S.x}px, ${S.y}px)`; } // (the stick follows a thumb that has gone past its rim)
      if (n > 1) { x /= n; y /= n; } this.input.stick = { x, y, far: n > 0.96 && y < -0.3 }; this.knob.firstChild.style.transform = `translate(${x * RIM * 0.8}px, ${y * RIM * 0.8}px)`; this.knob.classList.toggle('far', this.input.stick.far);
    } else if (L?.id === e.pointerId) { this.turnBy(e.clientX - L.x, e.clientY - L.y); L.x = e.clientX; L.y = e.clientY; }
  }
  up(e) {
    if (this.fingers.has(e.pointerId)) return this.fieldUp(e);
    if (this.stick?.id === e.pointerId) { this.stick = null; this.input.stick = null; this.knob.classList.remove('on', 'far'); } else if (this.look?.id === e.pointerId) this.look = null;
  }
  /** Lets go of everything: the battle has stopped, or is seen from elsewhere now. */
  drop() { const I = this.input; this.stick = this.look = I.stick = null; this.knob.classList.remove('on', 'far'); I.attack = I.block = false; clearTimeout(this.press); this.fingers.clear(); this.hud.el.classList.remove('ordering'); }

  // ---------- from above ----------
  fieldDown(e) {
    const C = this.command, F = this.fingers; F.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); clearTimeout(this.press);
    if (F.size > 1) { this.wander = true; if (this.line) { C.press = C.plan = null; this.line = null; } return; }
    this.wander = false; this.line = null; const [x, y] = [e.clientX, e.clientY];
    this.press = setTimeout(() => { if (this.wander || !C.on) return; C.px = x; C.py = y; this.line = C.picked().length ? 2 : 0; C.down(this.line); navigator.vibrate?.(12); }, HOLD); // held still: a line for those picked out, or a box round some if none are
  }
  fieldMove(e) {
    const C = this.command, F = this.fingers, f = F.get(e.pointerId), x = e.clientX, y = e.clientY;
    if (this.line !== null && this.line !== undefined && F.size === 1) { C.px = x; C.py = y; f.x = x; f.y = y; return; }
    if (F.size === 1) {
      if (!this.wander && Math.hypot(x - f.x0, y - f.y0) < STILL) return; if (!this.wander) { this.wander = true; clearTimeout(this.press); f.x = x; f.y = y; }
      C.pan(x - f.x, y - f.y);
    } else if (F.size === 2) {
      const o = [...F].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(f.x - o.x, f.y - o.y) || 1, d1 = Math.hypot(x - o.x, y - o.y) || 1, a = Math.atan2(y - o.y, x - o.x) - Math.atan2(f.y - o.y, f.x - o.x);
      C.zoom(d0 / d1); C.yaw += Math.atan2(Math.sin(a), Math.cos(a)); C.pan((x - f.x) / 2, (y - f.y) / 2);
    }
    f.x = x; f.y = y;
  }
  fieldUp(e) {
    const C = this.command, F = this.fingers, f = F.get(e.pointerId); F.delete(e.pointerId); clearTimeout(this.press); if (!C.on) return;
    if (this.line !== null && this.line !== undefined) { C.px = f.x; C.py = f.y; C.up(this.line); if (this.line === 2) C.sent = true; this.line = null; this.wander = true; return; }
    if (!this.wander && !F.size && e.type === 'pointerup') C.tap(f.x0, f.y0);
  }

  /** Once a frame of a battle. */
  update(battle, dt, resting) {
    const I = this.input, p = battle.player, C = this.command, cl = this.hud.el.classList; this.resting = resting || p.dead; this.fine = !!p.bow && I.attack;
    if (I.block && this.coming()) I.blockDir = this.coming();
    const above = C.on; if (above !== this.was) { this.was = above; this.drop(); }
    const text = p.dead ? (this.hurry ? 'Usual pace' : 'Hurry on') : p.mounted ? 'Horse’s shoulder' : battle.walls?.edge(p)?.text || 'Barge', B = this.barge.lastChild; if (B.textContent !== text) B.textContent = text;
    if (above) { const t = C.deploying ? 'Begin the battle' : C.paused ? 'Let time run' : 'Stop time'; if (this.time.textContent !== t) this.time.textContent = t; this.back.style.display = C.deploying ? 'none' : ''; cl.toggle('deploying', C.deploying); }
    // a thumb is not a mouse: as he strikes on foot, the view comes round to the man he is all but facing
    this.eager = I.attack ? 0.35 : Math.max(0, this.eager - dt);
    if (this.eager > 0 && !p.dead && !p.bow && !p.mounted && !p.aloft && !p.piece) {
      let turn = 0, best = 0.95; battle.near(p.x, p.z, 3.2, (a, d2) => { if (a.team === p.team || a.dead || a.routing) return; let w = Math.atan2(a.x - p.x, a.z - p.z) - I.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); const s = Math.abs(w) + Math.sqrt(d2) * 0.08; if (Math.abs(w) < 0.95 && s < best) { best = s; turn = w; } });
      I.yaw += turn * Math.min(1, dt * 7);
    }
  }
}
const codeOf = (k) => (/^\d$/.test(k) ? `Digit${k}` : /^[A-Z]$/.test(k) ? `Key${k}` : k);
