// One input object for keyboard + mouse and a standard controller. Actions, not keys.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'dash', KeyJ: 'attack', KeyK: 'special', KeyQ: 'ult', KeyL: 'ult', KeyE: 'support', KeyF: 'support',
  Enter: 'confirm', NumpadEnter: 'confirm', Escape: 'pause', KeyP: 'pause', Backspace: 'cancel', Tab: 'info', KeyI: 'info',
  Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', KeyR: 'restart', KeyB: 'device',
};
const MOUSE = ['attack', 'device', 'special'];
// standard layout: A B X Y LB RB LT RT BACK START LS RS UP DOWN LEFT RIGHT
const PAD = [['dash', 'confirm'], ['support', 'cancel'], ['attack'], ['special'], ['support', 'prev'], ['ult', 'next'], ['device'], ['ult'],
  ['info'], ['pause'], [], [], ['up'], ['down'], ['left'], ['right']];
const DEAD = 0.22;

export class Input {
  constructor(el = window) {
    this.device = 'kbm';                  // 'kbm' | 'pad': what was used last (for the glyphs)
    this.mouse = { x: 0, y: 0, px: 0, py: 0, moved: false, inside: true };   // x,y in -1..1 (NDC), px,py in pixels
    this.move = { x: 0, y: 0 };           // y down (= +z)
    this.aim = { x: 0, y: 0, on: false }; // right stick
    this._down = new Map();               // action -> sources
    this._pressed = new Map();            // action -> time of the press
    this._released = new Set();
    this._raw = new Set();
    this._padPrev = [];
    this._stickNav = null;
    this.enabled = true;
    this.time = 0;
    this.listeners = new Set();
    const k = (e, on) => {
      const a = KEYS[e.code];
      if (!a) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.code)) e.preventDefault();
      if (on && e.repeat) return;
      this._setDevice('kbm');
      this._set(a, 'k' + e.code, on);
    };
    window.addEventListener('keydown', e => k(e, true));
    window.addEventListener('keyup', e => k(e, false));
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousemove', e => {
      const m = this.mouse;
      if (Math.abs(e.clientX - m.px) + Math.abs(e.clientY - m.py) > 2) { m.moved = true; this._setDevice('kbm'); }
      m.px = e.clientX; m.py = e.clientY;
      m.x = e.clientX / innerWidth * 2 - 1; m.y = -(e.clientY / innerHeight * 2 - 1);
    });
    window.addEventListener('mousedown', e => {
      this._setDevice('kbm');
      if (e.target && e.target.closest && e.target.closest('[data-ui],button,a,input')) return;   // clicks on the interface are not blows
      const a = MOUSE[e.button]; if (a) this._set(a, 'm' + e.button, true);
    });
    window.addEventListener('mouseup', e => { const a = MOUSE[e.button]; if (a) this._set(a, 'm' + e.button, false); });
  }
  _setDevice(d) { if (this.device !== d) { this.device = d; for (const l of this.listeners) l(d); } }
  onDevice(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  _set(action, src, on) {
    let s = this._down.get(action);
    if (!s) this._down.set(action, s = new Set());
    if (on) { if (!s.size) this._pressed.set(action, this.time); s.add(src); }
    else if (s.delete(src) && !s.size) this._released.add(action);
  }
  clear() { this._down.clear(); this._pressed.clear(); this._released.clear(); }
  down(a) { const s = this._down.get(a); return !!(s && s.size); }
  // pressed within the last `buffer` seconds and not yet used; reading it uses it up
  pressed(a, buffer = 0.13) {
    const t = this._pressed.get(a);
    if (t === undefined) return false;
    if (this.time - t > buffer) { this._pressed.delete(a); return false; }
    this._pressed.delete(a);
    return true;
  }
  peek(a, buffer = 0.13) { const t = this._pressed.get(a); return t !== undefined && this.time - t <= buffer; }
  released(a) { return this._released.has(a); }
  flush() { this._pressed.clear(); this._released.clear(); }   // call when a screen changes, so a click isn't used twice
  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    const p = this.pad; const v = p && p.vibrationActuator;
    if (this.device === 'pad' && v && v.playEffect) { try { v.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {}); } catch {} }
  }
  // call once per frame, before anything reads the input
  update(dt) {
    this.time += dt;
    let mx = 0, my = 0;
    const has = (a) => { const s = this._down.get(a); if (!s) return false; for (const x of s) if (x[0] === 'k') return true; return false; };
    if (has('left')) mx -= 1; if (has('right')) mx += 1; if (has('up')) my -= 1; if (has('down')) my += 1;
    this.aim.on = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null; for (const q of pads) if (q && q.connected) { p = q; break; }
    this.pad = p;
    if (p) {
      for (let i = 0; i < 16; i++) {
        const b = p.buttons[i]; const on = !!b && (b.pressed || b.value > 0.45);
        if (on !== !!this._padPrev[i]) {
          this._padPrev[i] = on;
          if (on) this._setDevice('pad');
          for (const a of PAD[i]) this._set(a, 'p' + i, on);
        }
      }
      const lx = p.axes[0] || 0, ly = p.axes[1] || 0, rx = p.axes[2] || 0, ry = p.axes[3] || 0;
      const ll = Math.hypot(lx, ly), rl = Math.hypot(rx, ry);
      if (ll > DEAD) { const s = Math.min(1, (ll - DEAD) / (0.95 - DEAD)) / ll; mx += lx * s; my += ly * s; this._setDevice('pad'); }
      if (this._padPrev[12]) my -= 1; if (this._padPrev[13]) my += 1; if (this._padPrev[14]) mx -= 1; if (this._padPrev[15]) mx += 1;
      if (rl > 0.35) { this.aim.x = rx / rl; this.aim.y = ry / rl; this.aim.on = true; this._setDevice('pad'); }
      // the left stick also walks through menus
      const nav = ll > 0.6 ? (Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'right' : 'left') : (ly > 0 ? 'down' : 'up')) : null;
      if (nav !== this._stickNav) {
        if (this._stickNav) this._set(this._stickNav, 'pstick', false);
        if (nav) this._set(nav, 'pstick', true);
        this._stickNav = nav;
      }
      this._hadPad = true;
    } else if (this._hadPad) { // pulled out: let go of everything it held, show the keys again, wait for the player
      this._hadPad = false; for (let i = 0; i < 16; i++) if (this._padPrev[i]) { this._padPrev[i] = false; for (const a of PAD[i]) this._set(a, 'p' + i, false); }
      if (this._stickNav) { this._set(this._stickNav, 'pstick', false); this._stickNav = null; } this.aim.on = false;
      const G = window.G; if (this.device === 'pad') { this._setDevice('kbm'); if (G && !G.paused && !(G.flags && G.flags.demo) && ['fight', 'board'].includes(G.state)) G.ui?.pause?.(); }
    }
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    this.move.x = mx; this.move.y = my;
  }
  endFrame() { this._released.clear(); this.mouse.moved = false; }
}
