// The scarf on the board. Your statue wears the same cloth as you do in the rooms (cape.js), only forty metres up in the wind:
// one look at the board and you know which piece is yours, whatever it has become.
import * as THREE from 'three';
import { Scarf } from './cape.js';
import { bandsOf, colourOf } from './bands.js';

// Everything in parts of the statue's height. y, z: middle of the neck; rx, rz: its radii; th: thickness; w, len: the ribbons;
// body: what the ribbons must not fall into, as [from y, to y, radius]
const NECK = {
  p: {
    y: 0.672,
    z: 0,
    rx: 0.128,
    rz: 0.128,
    th: 0.034,
    w: 0.092,
    len: 0.66,
    body: [
      [0.6, 0.62, 0.205],
      [0.16, 0.56, 0.125],
      [0.02, 0.12, 0.27],
      [0.86, 0.86, 0.17],
    ],
  },
  n: {
    y: 0.512,
    z: 0.012,
    rx: 0.118,
    rz: 0.165,
    th: 0.032,
    w: 0.08,
    len: 0.56,
    body: [
      [0.4, 0.4, 0.18],
      [0.16, 0.34, 0.165],
      [0.02, 0.1, 0.23],
      [0.6, 0.74, 0.115],
    ],
  },
  b: {
    y: 0.648,
    z: 0,
    rx: 0.094,
    rz: 0.094,
    th: 0.027,
    w: 0.074,
    len: 0.58,
    body: [
      [0.57, 0.58, 0.155],
      [0.16, 0.52, 0.09],
      [0.02, 0.12, 0.21],
      [0.75, 0.78, 0.125],
    ],
  },
  r: {
    y: 0.664,
    z: 0,
    rx: 0.176,
    rz: 0.176,
    th: 0.034,
    w: 0.092,
    len: 0.64,
    body: [
      [0.61, 0.62, 0.2],
      [0.16, 0.56, 0.17],
      [0.02, 0.12, 0.27],
      [0.76, 0.96, 0.25],
    ],
  },
  q: {
    y: 0.65,
    z: 0,
    rx: 0.084,
    rz: 0.084,
    th: 0.025,
    w: 0.068,
    len: 0.6,
    body: [
      [0.58, 0.6, 0.158],
      [0.16, 0.52, 0.082],
      [0.02, 0.12, 0.2],
      [0.8, 0.86, 0.14],
    ],
  },
  k: {
    y: 0.645,
    z: 0,
    rx: 0.08,
    rz: 0.08,
    th: 0.024,
    w: 0.064,
    len: 0.56,
    body: [
      [0.56, 0.58, 0.15],
      [0.16, 0.52, 0.078],
      [0.02, 0.12, 0.19],
      [0.8, 0.86, 0.13],
    ],
  },
};
// the one who took it wears it like a robber: around the head, short and torn (statues.js: set.thief)
export const THIEF = {
  p: {
    y: 0.892,
    z: 0,
    rx: 0.15,
    rz: 0.15,
    th: 0.03,
    w: 0.088,
    len: 0.44,
    body: [
      [0.86, 0.86, 0.168],
      [0.6, 0.62, 0.205],
      [0.16, 0.56, 0.125],
    ],
  },
  n: {
    y: 0.69,
    z: 0.02,
    rx: 0.098,
    rz: 0.14,
    th: 0.028,
    w: 0.08,
    len: 0.42,
    body: [
      [0.6, 0.74, 0.115],
      [0.4, 0.4, 0.18],
      [0.16, 0.34, 0.165],
    ],
  },
  b: {
    y: 0.745,
    z: 0,
    rx: 0.108,
    rz: 0.108,
    th: 0.025,
    w: 0.074,
    len: 0.4,
    body: [
      [0.75, 0.78, 0.125],
      [0.57, 0.58, 0.155],
      [0.16, 0.52, 0.09],
    ],
  },
  r: {
    y: 0.8,
    z: 0,
    rx: 0.222,
    rz: 0.222,
    th: 0.032,
    w: 0.09,
    len: 0.44,
    body: [
      [0.76, 0.96, 0.25],
      [0.61, 0.62, 0.2],
      [0.16, 0.56, 0.17],
    ],
  },
  q: {
    y: 0.77,
    z: 0,
    rx: 0.098,
    rz: 0.098,
    th: 0.024,
    w: 0.068,
    len: 0.4,
    body: [
      [0.8, 0.86, 0.14],
      [0.58, 0.6, 0.158],
      [0.16, 0.52, 0.082],
    ],
  },
  k: {
    y: 0.77,
    z: 0,
    rx: 0.098,
    rz: 0.098,
    th: 0.024,
    w: 0.066,
    len: 0.38,
    body: [
      [0.8, 0.86, 0.13],
      [0.56, 0.58, 0.15],
      [0.16, 0.52, 0.078],
    ],
  },
};
// a strip of it round the neck of one of yours, with a knot and two short ends: he wears your colour (run/favour.js)
export const FAVOUR = Object.fromEntries(Object.entries(NECK).map(([k, o]) => [k, { ...o, th: o.th * 0.62, w: o.w * 0.66, len: 0.24 }]));
const M = 1.75; // the cloth thinks its wearer is as tall as a pawn in a room
const PACE = 0.62; // ... and time is slower up there
const Q = new THREE.Quaternion(),
  AX = new THREE.Vector3(),
  V = new THREE.Vector3();

export class Worn {
  constructor(G, heights, table = NECK, look = {}, powers = () => G.run?.powers) {
    this.G = G;
    this.powers = powers;
    this.key = '';
    this.heights = heights;
    this.table = table;
    this.look = look;
    this.group = new THREE.Group();
    this.group.name = 'scarf';
    this.group.visible = false;
    this.made = {};
    this.h = null;
    this.kind = null;
    this.out = 1;
  }
  // one scarf per kind of piece, made when it is first needed; the body is a stand-in for an actor (cape.js asks it where the neck is)
  fit(kind) {
    if (this.made[kind]) return this.made[kind];
    const o = this.table[kind],
      id = { base: 0 },
      caps = [];
    let n = 1;
    const bind = [0, 0, 0];
    o.body.forEach(([a, b, r], i) => {
      id['a' + i] = n++;
      bind.push(0, a * M, o.z * M);
      id['b' + i] = n++;
      bind.push(0, Math.max(b, a + 0.004) * M, o.z * M);
      caps.push(['a' + i, 'b' + i, r * M]);
    });
    const box = new THREE.Group();
    box.visible = false;
    this.group.add(box);
    const A = {
      id,
      scale: 1,
      slats: [],
      model: { size: M, meta: {} },
      side: 'w',
      kind: 'p',
      dead: false,
      vx: 0,
      vz: 0,
      ry: 0,
      bind: new Float32Array(bind),
      P: new Float32Array(n * 3),
      Q: new Float32Array(n * 4),
      root: { position: new THREE.Vector3(), visible: true, add: (m) => box.add(m) },
    };
    for (let i = 0; i < n; i++) A.Q[i * 4 + 3] = 1;
    const s = new Scarf(this.G, A, {
      bone: 'base',
      at: [0, o.y * M, o.z * M],
      rx: o.rx * M,
      rz: o.rz * M,
      th: o.th * M,
      w: o.w * M,
      len: o.len * M,
      caps,
      head: 0,
      knot: 20,
      bands: this.bands,
      ...this.look,
    });
    s.gust = true;
    s.drag = 3.4;
    s.grav = 9.5;
    s.carry = 0.12;
    s.wind = 1.2;
    return (this.made[kind] = { A, s, box, size: this.heights[kind] / M });
  }
  // h: the handle that wears it (null: nobody). Called once per frame, after the board has moved its statues.
  /** a strip starts from the beginning: nobody has it yet */
  fresh() {
    this.h = null;
    for (const k in this.made) {
      const s = this.made[k].s;
      s.freeT = -1;
      s.shrink = 1;
      s.way = null;
      s.off = s.gone = s.init = false;
      if (s.rl0) s.rl = s.rl0;
      this.calm(s);
    }
  }
  calm(s) {
    s.drag = 3.4;
    s.grav = 9.5;
    s.carry = 0.12;
  }
  // f 0..1: how he gets it. Up to 0.55 it is on its way to him, in an arc over the board from the one who gives it, turning; then it ties itself round his neck
  give(h, f, from) {
    const { A, s, size } = this.w,
      S = size * h.s,
      r = A.root.position;
    const long = (s.rl0 ||= s.rl);
    if (f >= 1) {
      if (s.way) {
        s.way = null;
        this.calm(s);
      }
      s.rl = long;
      s.shrink = 1;
      s.light(0, 0);
      return;
    }
    if (f < 0.55 && from) {
      if (!s.way) {
        const o = this.table[from.kind],
          n = this.heights[from.kind],
          p = [0, 0, 0];
        s.pin(0, p, 0);
        const x0 = (from.x - h.x) / S,
          y0 = (from.y + (from.low || o.y * n * from.s)) / S,
          z0 = (from.z - h.z) / S,
          d = Math.hypot(x0 - (p[0] - r.x), z0 - (p[2] - r.z));
        s.fly((k, q) => {
          const e = k * k * (3 - 2 * k),
            c = Math.cos(e * 9) * 0.5 * Math.sin(Math.PI * k),
            g = Math.sin(e * 9) * 0.5 * Math.sin(Math.PI * k);
          s.pin(0, p, 0);
          q[0] = r.x + x0 + (p[0] - r.x - x0) * e + c;
          q[1] = r.y + y0 + (p[1] - r.y - y0) * e + (0.9 + 0.32 * d) * 4 * k * (1 - k) * 0.7;
          q[2] = r.z + z0 + (p[2] - r.z - z0) * e + g;
        }, 1);
        for (let i = 0; i < s.p.length; i += 3) {
          s.p[i] = s.q[i] = r.x + x0;
          s.p[i + 1] = s.q[i + 1] = r.y + y0 - 0.02 * i;
          s.p[i + 2] = s.q[i + 2] = r.z + z0;
        }
        const w = s.way;
        w.x = r.x + x0;
        w.y = r.y + y0;
        w.z = r.z + z0;
        w.dx = w.dy = w.dz = 0;
      }
      s.rl = long * 2.3;
      s.light(0.35, f);
      s.step = Math.min(0.999, f / 0.55) - s.way.t;
      s.shrink = 0; // on the way it is long; the knot takes the rest
      const w = s.way,
        F = this.G.fx;
      F?.embers?.(h.x + (w.x - r.x) * S, w.y * S, h.z + (w.z - r.z) * S, {
        n: 1,
        r: 1.2,
        col: [0.25, 1.0, 0.55],
        up: 2,
        life: 0.9,
        size: 1.0,
      });
      return;
    }
    if (s.way) {
      s.way = null;
      s.off = s.gone = false;
      this.calm(s);
      this.G.fx?.flare?.(h.x, h.y + this.table[h.kind].y * this.heights[h.kind] * h.s, h.z, 7, [0.35, 1.0, 0.6], 0.25, 0.35);
    }
    const k = Math.min(1, (f - 0.55) / 0.45);
    s.rl = long * (1 + 1.3 * (1 - k) ** 2);
    s.shrink = Math.max(0, 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2 * 1) * Math.min(1, k * 4);
    s.light(0.5 * (1 - k), k);
  }
  /** WHICH ONE ARE YOU (notes/WHICH.md): from the neck of whoever has it to h's, over the board, in 0.45 s, and there it ties itself. Called again on the way: it turns round where it is */
  pass(h) {
    const a = this.h,
      old = this.w;
    if (!h || h === a) return;
    if (!a || !old || !old.s.init || !this.table[h.kind]) return;
    const o = old.s,
      S1 = old.size * a.s,
      r1 = old.A.root.position,
      w = this.fit(h.kind),
      s = w.s,
      S2 = w.size * h.s,
      r = w.A.root.position;
    if (s !== o && s.p.length !== o.p.length) return;
    if (w !== old) {
      old.box.visible = false;
      w.box.visible = true;
      r.copy(r1);
      if (o.rl0) {
        o.rl = o.rl0;
        o.shrink = 1;
      }
      o.way = null;
      this.calm(o);
      o.off = o.gone = false;
    }
    const k = S1 / S2,
      x0 = r.x + (a.x - h.x) / S2 - r1.x * k,
      y0 = h.y / S2 + (a.y - h.y) / S2 - r1.y * k,
      z0 = r.z + (a.z - h.z) / S2 - r1.z * k;
    r.y = h.y / S2;
    const m = s === o ? null : o;
    for (let i = 0; i < s.p.length; i += 3)
      for (const v of ['p', 'q']) {
        const V = s[v],
          U = (m || s)[v];
        V[i] = U[i] * k + x0;
        V[i + 1] = U[i + 1] * k + y0;
        V[i + 2] = U[i + 2] * k + z0;
      }
    if (m) s.t = m.t;
    s.init = true;
    s.rx = r.x;
    s.ry = r.y;
    s.rz = r.z;
    s.way = null;
    s.off = s.gone = false;
    s.freeT = -1;
    s.rl0 ||= s.rl;
    this.w = w;
    this.h = h;
    this.kind = h.kind;
    this.lx = h.x;
    this.ly = h.y;
    this.lz = h.z;
    const p = [0, 0, 0],
      b = s.p,
      x = (b[0] + b[3]) / 2 - r.x,
      y = (b[1] + b[4]) / 2 - r.y,
      z = (b[2] + b[5]) / 2 - r.z;
    const A = w.A;
    for (let i = 0; i < A.P.length; i++) A.P[i] = A.bind[i];
    for (let i = 0; i < A.Q.length; i += 4) {
      A.Q[i] = A.Q[i + 1] = A.Q[i + 2] = 0;
      A.Q[i + 3] = 1;
    }
    s.pin(0, p, 0);
    const d = Math.hypot(p[0] - r.x - x, p[2] - r.z - z);
    s.fly((q, u) => {
      const e = q * q * (3 - 2 * q);
      s.pin(0, p, 0);
      u[0] = r.x + x + (p[0] - r.x - x) * e;
      u[1] = r.y + y + (p[1] - r.y - y) * e + (0.35 + 0.16 * d) * 4 * q * (1 - q);
      u[2] = r.z + z + (p[2] - r.z - z) * e;
    }, 1);
    this.ride = { t: 0 };
  }
  /** you have a style (run/style.js, bus run:style): the next time you stand on the board the scarf shines, and the colour of the family rises from it */
  feast(e) {
    this.fest = { t: 0, verb: e.verb, step: e.step };
  }
  shine(h, dt) {
    const E = this.fest,
      F = this.G.fx,
      s = this.w?.s;
    if (!s || this.G.flow?.name !== 'board') return;
    const y = h.y + this.table[h.kind].y * this.heights[h.kind] * h.s;
    if (!E.t && F) {
      const c = colourOf(E.verb).map((v) => v * 9 + 0.4);
      F.flare(h.x, y, h.z, 15, c, 0.4, 0.4);
      F.ring(h.x, h.z, 24, c, 1.5, 0.7);
      if (E.step > 1) F.ring(h.x, h.z, 36, c, 2.0, 0.5);
      E.c = c;
    }
    E.t += dt;
    const k = Math.max(0, 1 - E.t / 2.4);
    s.light(k * (0.8 + 0.2 * Math.sin(E.t * 11)), E.t);
    if (F && k > 0.25 && dt > 0) F.embers(h.x, y - 3, h.z, { n: E.step > 1 ? 3 : 2, r: 7, col: E.c, up: 9, life: 1.7, size: 1.1 });
    if (k <= 0) {
      this.fest = null;
      s.light(0, 0);
    }
  }
  riding(h, dt) {
    const R = this.ride,
      { s, size, A } = this.w,
      S = size * h.s,
      r = A.root.position,
      long = s.rl0;
    R.t += dt;
    const f = R.t / 0.45,
      F = this.G.fx;
    if (f < 1 && s.way) {
      s.rl = long * 1.25;
      s.shrink = 0;
      s.step = Math.min(0.999, f) - s.way.t;
      s.light(0.55, R.t);
      const w = s.way;
      F?.embers?.(h.x + (w.x - r.x) * S, w.y * S, h.z + (w.z - r.z) * S, {
        n: 1,
        r: 1.0,
        col: [0.25, 1.0, 0.55],
        up: 2,
        life: 0.8,
        size: 0.9,
      });
      return;
    }
    if (s.way) {
      s.way = null;
      s.off = s.gone = false;
      this.calm(s);
      F?.flare?.(h.x, h.y + this.table[h.kind].y * this.heights[h.kind] * h.s, h.z, 9, [0.35, 1.0, 0.6], 0.28, 0.4);
    }
    const k = Math.min(1, (R.t - 0.45) / 0.34);
    s.rl = long * (1 + 0.25 * (1 - k) ** 2);
    s.shrink = Math.max(0, 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2) * Math.min(1, k * 5);
    s.light(0.55 * (1 - k), R.t);
    if (k >= 1) {
      this.ride = null;
      s.rl = long;
      s.shrink = 1;
      s.light(0, 0);
    }
  }
  update(h, dt, f = 1, from = null) {
    const on = h && h.visible && h.dissolve < 0.97 && this.table[h.kind];
    this.group.visible = !!on;
    if (!on) {
      if (!h) this.h = null;
      return;
    }
    const pw = this.powers(),
      key = pw && Object.keys(pw).length ? JSON.stringify(pw) : '';
    if (key !== this.key) {
      this.key = key;
      this.bands = bandsOf(pw);
      for (const k in this.made) {
        const m = this.made[k];
        m.s.dispose();
        m.box.removeFromParent();
      }
      this.made = {};
      this.w = null;
      this.kind = null;
    } // a new power: a new stripe
    if (h !== this.h || h.kind !== this.kind) {
      if (this.w) this.w.box.visible = false;
      const old = h === this.h ? this.w : null;
      if (this.ride) {
        this.ride = null;
        for (const k in this.made) {
          const s = this.made[k].s;
          s.way = null;
          s.off = s.gone = false;
          s.shrink = 1;
          if (s.rl0) s.rl = s.rl0;
          this.calm(s);
          s.light(0, 0);
        }
      }
      this.w = this.fit(h.kind);
      this.w.box.visible = true;
      this.w.s.init = false;
      this.h = h;
      this.kind = h.kind;
      this.lx = h.x;
      this.ly = h.y;
      this.lz = h.z;
      if (old) this.w.A.root.position.copy(old.A.root.position);
    }
    const { A, s, size } = this.w,
      S = size * h.s,
      r = A.root.position,
      sq = 1 / Math.sqrt(Math.max(0.05, h.sy));
    let dx = (h.x - this.lx) / S,
      dy = (h.y - this.ly) / S,
      dz = (h.z - this.lz) / S;
    this.lx = h.x;
    this.ly = h.y;
    this.lz = h.z;
    if (dx * dx + dy * dy + dz * dz > 9) {
      s.init = false;
      dx = dy = dz = 0;
    }
    const t = Math.min(0.034, dt * PACE);
    r.x += dx;
    r.z += dz;
    r.y = h.y / S;
    if (t > 0) {
      const k = 1 - Math.exp(-t * 14);
      A.vx += (dx / t - A.vx) * k;
      A.vz += (dz / t - A.vz) * k;
    }
    A.ry = h.ry;
    this.group.position.set(h.x, h.y, h.z);
    this.group.rotation.y = h.ry;
    this.group.scale.set(S * sq, S * h.sy, S * sq);
    // the lean of the statue is given in the world: turn it into the statue's own frame
    const a = Math.hypot(h.tiltX, h.tiltZ),
      c = Math.cos(h.ry),
      n = Math.sin(h.ry);
    if (a > 1e-5) Q.setFromAxisAngle(AX.set((c * h.tiltX - n * h.tiltZ) / a, 0, (n * h.tiltX + c * h.tiltZ) / a), a);
    else Q.identity();
    for (let i = 0; i < A.Q.length; i += 4) {
      A.Q[i] = Q.x;
      A.Q[i + 1] = Q.y;
      A.Q[i + 2] = Q.z;
      A.Q[i + 3] = Q.w;
    }
    for (let i = 0; i < A.P.length; i += 3) {
      V.set(A.bind[i], A.bind[i + 1], A.bind[i + 2]).applyQuaternion(Q);
      A.P[i] = V.x;
      A.P[i + 1] = V.y;
      A.P[i + 2] = V.z;
    }
    if (!s.init) {
      s.start();
      s.rx = undefined;
      for (let i = 0; i < 26; i++) {
        s.simulate(0.016);
        for (let j = 0; j < s.p.length; j++) s.q[j] += (s.p[j] - s.q[j]) * 0.65;
      }
    } // it appears hanging, not flying
    s.step = t;
    if (from !== null && (f < 1 || s.way)) this.give(h, f, from);
    else if (this.ride) this.riding(h, dt);
    else if (this.fest) this.shine(h, dt);
    s.setDissolve(h.dissolve);
    s.update(t, s.step);
  }
  light(k, t) {
    this.w?.s.light(k, t);
  }
}
