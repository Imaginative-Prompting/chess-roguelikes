// THE HAND (S5, round 8). On every board in the world you take the piece, carry it over, and let go. So here, too: press on yourself, or on one of ours who may move, and he hangs from your hand with his
// whole weight. He swings behind it, is lifted over whoever stands in the way, and sinks towards the square you hold him over. Let go over a square he may go to, and that is the move; anywhere else, and he sits down
// again where he came from. A click works as it always did: under 6 pixels and 0.18 s nothing is carried. Only with the mouse, not in the dark.
// The move itself goes through Board.choose() like every other one: here is only the hand.
import { sqX, sqZ, SQ, clamp, lerp, smooth, damp } from '../core/math.js';

const TALL = { p: 27, n: 36, b: 40, r: 32, q: 44, k: 48 },
  RAD = { p: 8, n: 9, b: 8.5, r: 9.5, q: 9.5, k: 10 };
const HANG = 7,
  EDGE = SQ * 4 + 16,
  HOLD = 0.18,
  FAR = 6; // how high he hangs, how far over the edge the hand reaches, and what is still a click

export class Carry {
  constructor(board) {
    this.B = board;
    this.G = board.G;
    this.c = null;
    this.home = [];
    this.sits = [];
    const { bus } = this.G,
      off = () => this.back(true);
    bus.on('input:away', off);
    bus.on('pushin:start', () => {
      this.end();
    });
    bus.on('level:start', () => {
      this.end();
      this.home.length = 0;
    });
  }
  /** who hangs from the hand, comes home from it, or waits for the walk to begin: his place is ours, nobody else moves him */
  has(p) {
    return (this.c?.p === p && this.c.on) || this.home.some((h) => h.p === p);
  }
  get on() {
    return !!this.c?.on;
  }

  /** the button has just gone down on square sq. true: this press is the hand's, and if it was only a click we say so when it is let go */
  press(sq, { again = false, mute = false } = {}) {
    const { G, B } = this,
      { input, pieces } = G,
      p = sq != null ? pieces.at(sq) : null;
    if (!p || p.busy || input.device !== 'kbm' || !input.button?.(0) || B.blind) return false;
    const hero = p === pieces.hero;
    if (!hero && B.hand?.sq !== sq) return false;
    if (hero && !B.moves.length) return false;
    const g = this.ground();
    this.home = this.home.filter((h) => h.p !== p);
    this.c = {
      p,
      sq,
      hero,
      again,
      mute,
      t: 0,
      far: 0,
      on: false,
      gone: 0,
      mx: input.mouse.x,
      my: input.mouse.y,
      x: p.x,
      z: p.z,
      y: Math.max(0, p.y || 0),
      vx: 0,
      vz: 0,
      vy: 0,
      a: 0,
      b: 0,
      va: 0,
      vb: 0,
      gx: g.x,
      gz: g.z,
      ox: p.x - g.x,
      oz: p.z - g.z,
      at: sq,
    };
    return true;
  }
  /** it was only a click: the same as always */
  click() {
    const c = this.c,
      { B } = this;
    this.c = null;
    if (c.hero) {
      if (!c.mute) B.knock(c.sq);
    } else if (c.again) B.drop();
  }
  /** where the pointer touches the board */
  ground() {
    const { B, G } = this,
      m = G.input.mouse;
    B.ray.setFromCamera(B.v2.set(m.nx, m.ny), G.view.camera);
    const { origin: o, direction: d } = B.ray.ray,
      t = d.y < -0.02 ? -o.y / d.y : 0;
    return t > 0
      ? { x: clamp(o.x + d.x * t, -EDGE, EDGE), z: clamp(o.z + d.z * t, -EDGE, EDGE) }
      : { x: this.c?.x || 0, z: this.c?.z || 0 };
  }
  /** may he go there? */
  may(sq) {
    const { B } = this;
    return sq != null && sq !== this.c.sq && (this.c.hero ? B.byTo.has(sq) : !!B.hand?.map?.get(sq)?.ok);
  }

  /** once a frame while it is your turn. true: the mouse is busy carrying */
  update(rdt) {
    const c = this.c,
      { G, B } = this;
    if (!c || c.gone) return false;
    const { input } = G,
      held = input.button(0);
    c.t += rdt;
    c.far = Math.max(c.far, Math.hypot(input.mouse.x - c.mx, input.mouse.y - c.my) / Math.max(1, innerHeight / 1080));
    if (input.device !== 'kbm' || (!c.hero && B.hand?.sq !== c.sq)) {
      this.back();
      return false;
    }
    if (c.on && (input.pressed('back') || input.button(2))) {
      this.back();
      if (!c.hero) B.drop();
      input.swallow();
      return true;
    }
    if (!c.on) {
      if (c.far < FAR && c.t < HOLD) {
        if (!held) this.click();
        return true;
      }
      if (!held && c.t < HOLD && c.hero && B.square(input.mouse.nx, input.mouse.ny, c.p) === c.sq) {
        this.click();
        return true;
      }
      c.on = true;
      document.documentElement.classList.add('carrying');
      G.bus.emit('board:carry', { on: true });
      G.bus.emit('board:grab', { sq: c.sq, kind: c.p.kind, hero: c.hero });
      if (c.hero) B.setHover(null);
    }
    const still = c.far < 16,
      sq = still ? c.sq : B.square(input.mouse.nx, input.mouse.ny, c.p);
    c.at = sq; // (whoever holds him by the head points at the square behind him: as long as the hand hasn't moved that means nothing)
    B.cursor = null;
    B.walked = false;
    B.setHover(sq === c.sq ? null : sq);
    if (held) return true;
    // he lets go
    if (this.may(sq)) {
      c.gone = 0.001;
      c.p.hung = true;
      this.cursor();
      if (c.hero) B.choose({ type: 'move', move: B.byTo.get(sq) });
      else {
        const H = B.hand,
          o = H.map.get(sq);
        B.choose({ type: 'order', order: o, idea: H.idea?.to === sq ? H.idea : null });
      }
      return true;
    }
    if (!c.hero && B.hand && !B.hand.map && c.t < 3 && sq !== c.sq) return true; // he is still thinking about where he could go
    const no = !c.hero && sq !== c.sq ? B.hand?.map?.get(sq) : null,
      keep = still && !c.again;
    this.back();
    if (no) B.refuse(no);
    else if (!c.hero && !keep) B.drop();
    else if (c.hero && sq != null && sq !== c.sq) G.bus.emit('board:nope', { sq, kind: null, side: null, hero: true });
    return true;
  }

  /** he goes back to where he stood, and sits down */
  back(quiet = false) {
    const c = this.c;
    if (!c || c.gone) return;
    this.c = null;
    this.cursor();
    if (!c.on) return;
    this.home.push({ p: c.p, sq: c.sq, a: c.a, b: c.b, quiet, t: 0 });
  }
  cursor() {
    document.documentElement.classList.remove('carrying');
    this.G.bus.emit('board:carry', { on: false });
  }
  end() {
    const c = this.c;
    this.c = null;
    this.cursor();
    if (!c?.on) return;
    const p = c.p;
    p.up = 0;
    if (p.busy) return;
    p.hung = false;
    if (this.G.flow?.name === 'pushin') p.tiltX = p.tiltZ = 0;
    else if (p.sq != null) this.home.push({ p, sq: p.sq, t: 0 });
  } // (the walk has taken him over, or the dive has)

  /** the weight. Runs every frame, also when it is nobody's turn any more: he hangs until his walk begins */
  move(rdt) {
    if (rdt <= 0) return;
    const { G, B } = this,
      c = this.c;
    for (let i = this.home.length; i--;) {
      const h = this.home[i],
        p = h.p,
        x = sqX(h.sq),
        z = sqZ(h.sq);
      h.t += rdt;
      if (p.busy || p.sq !== h.sq || !p.visible) {
        this.home.splice(i, 1);
        continue;
      }
      const up = B.active && B.hand?.sq === h.sq ? 5.5 : 0,
        D = Math.hypot(p.x - x, p.z - z),
        k = 1 - Math.exp(-13 * rdt);
      p.x += (x - p.x) * k;
      p.z += (z - p.z) * k;
      p.tiltX = damp(p.tiltX, 0, 12, rdt);
      p.tiltZ = damp(p.tiltZ, 0, 12, rdt);
      p.lx = p.tiltX;
      p.lz = p.tiltZ;
      const y = Math.max(up, D > 2 ? Math.max(HANG * 0.8, this.over(p, p.x, p.z, null)) : up);
      p.y = p.y > y ? Math.max(y, p.y - (D > 2 ? 60 : 95) * rdt) : damp(p.y, y, 16, rdt);
      p.up = p.y;
      if (D < 0.4 && p.y <= up + 0.05) {
        p.x = x;
        p.z = z;
        this.home.splice(i, 1);
        if (!up) {
          p.y = p.up = 0;
          this.sits.push({ p, t: 0 });
          G.bus.emit('board:letgo', { sq: h.sq, kind: p.kind, x, z });
        }
      }
    }
    for (let i = this.sits.length; i--;) {
      const q = this.sits[i];
      q.t += rdt / 0.34;
      if (q.t >= 1 || q.p.busy || this.has(q.p)) {
        q.p.sy = 1;
        this.sits.splice(i, 1);
      } else q.p.sy = 1 - 0.07 * Math.exp(-5 * q.t) * Math.cos(q.t * 14);
    }
    if (c && !c.gone && !B.active) {
      this.back();
      return;
    }
    if (!c?.on) return;
    const p = c.p;
    if (c.gone) {
      c.gone += rdt;
      if (p.busy || !p.visible || c.gone > 2.5) {
        this.end();
        return;
      }
    }
    // where the hand wants him
    if (!c.gone) {
      const g = this.ground(),
        far = Math.hypot(g.x - c.gx, g.z - c.gz),
        k = Math.exp(-far / 16);
      let x = g.x + c.ox * k,
        z = g.z + c.oz * k;
      const sq = c.at;
      if (this.may(sq)) {
        const e = G.pieces.at(sq),
          X = sqX(sq),
          Z = sqZ(sq);
        if (e && e !== p) {
          const dx = X - sqX(c.sq),
            dz = Z - sqZ(c.sq),
            l = Math.hypot(dx, dz) || 1,
            r = RAD[p.kind] + RAD[e.kind] + 2.5;
          x = X - (dx / l) * r;
          z = Z - (dz / l) * r;
        } else {
          x = lerp(x, X, 0.72);
          z = lerp(z, Z, 0.72);
        }
      }
      c.tx = x;
      c.tz = z;
      c.ty = Math.max(HANG, this.over(p, c.x, c.z, this.may(sq) ? sq : null));
    }
    const heavy = 1 - 0.18 * clamp((TALL[p.kind] - 27) / 21),
      n = Math.max(1, Math.ceil(rdt / 0.008)),
      dt = rdt / n,
      w = 17 * heavy,
      Hh = TALL[p.kind] * 0.82;
    for (let i = 0; i < n; i++) {
      c.vx += ((c.tx - c.x) * w * w - c.vx * 1.75 * w) * dt;
      c.vz += ((c.tz - c.z) * w * w - c.vz * 1.75 * w) * dt;
      c.vy += ((c.ty - c.y) * w * w - c.vy * 1.9 * w) * dt;
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      c.y = Math.max(0, c.y + c.vy * dt);
      // his foot hangs behind: a pendulum under the hand
      const l = Math.hypot(c.vx, c.vz),
        q = Math.min(0.42, l * 0.0034) / (l || 1),
        o = 11.5 * heavy;
      c.va += ((c.vz * q - c.a) * o * o - c.va * 0.62 * o) * dt;
      c.vb += ((-c.vx * q - c.b) * o * o - c.vb * 0.62 * o) * dt;
      c.a += c.va * dt;
      c.b += c.vb * dt;
    }
    const an = Math.hypot(c.a, c.b),
      s = an > 1e-4 ? Math.sin(an) / an : 1;
    p.tiltX = c.a;
    p.tiltZ = c.b;
    p.x = c.x + c.b * s * Hh;
    p.z = c.z - c.a * s * Hh;
    p.y = c.y + Hh * (1 - Math.cos(an));
    p.up = p.y;
    p.lx = c.a;
    p.lz = c.b;
  }
  /** how high he has to be to get over whoever stands here. but: the square he is going to */
  over(p, x, z, but) {
    let y = 0;
    for (const [sq, q] of this.G.pieces.map) {
      if (q === p || sq === but || !q.visible) continue;
      const R = RAD[p.kind] + RAD[q.kind],
        d = Math.hypot(x - q.x, z - q.z);
      if (d < R + 5) y = Math.max(y, (TALL[q.kind] + 3) * (1 - smooth(clamp((d - R * 0.62) / (R * 0.38 + 5)))));
    }
    return y;
  }
}
