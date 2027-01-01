// How somebody takes a blow, and how he draws one back: two layers over the clips (clips.js), in the same numbers as a pose.
//
// React: the body answers FIRST, while the blow still holds everything still, and only then the room goes on. The trunk is furthest away after 50 ms,
// the head whips after it, the arms fly longest; back after a quarter of a second with one swing over. In a long pause he stays at the furthest point.
// What it looks like depends on what hit him:
//    cut     turns him the way the blade went             pierce  folds him over the point: hips back, head forward
//    blunt   drives him down into knees and neck          hoof    lifts him off the floor
//    bolt    throws one shoulder back                     blast   throws him open, arms wide
// Light: one foot goes back a hand's breadth. Heavy: a foot leaves the floor and the weapon arm flies open.
// While he draws back for a blow nothing can stop, only the upper body gives way, and less.
//
// Draw: a clip is where he wants to be after a third of the time, and then he would be a photograph. The layer draws the rest: the same way
// further and further until the end, the weight on the back foot, a tremble that grows, and just before the blow a last bit the other way.
import { CH, NC, KIND, clipOf } from './clips.js';
import { clamp, lerp, sat, hash } from './rig.js';

const USE = 'hx hy hz hw hp hr tw tp tr dw dp dr ra rr ry rw rp la lr ly lw lp up'.split(' '),
  N = USE.length,
  I = Object.fromEntries(USE.map((n, i) => [n, i])),
  TO = USE.map((n) => CH[n] ?? -1);
const HEAD = new Set(['dw', 'dp', 'dr']),
  ARM = new Set(['ra', 'rr', 'ry', 'rw', 'rp', 'la', 'lr', 'ly', 'lw', 'lp']),
  FAR = new Set(['hx', 'hy', 'hz', 'rr', 'ry', 'lr', 'ly', 'up']),
  TOP = new Set(['tw', 'tp', 'tr', 'dw', 'dp', 'dr']);
// natural frequency and damping. A push v0 = A w exp(z / sqrt(1 - z z) acos z) takes a spring at rest exactly as far as A
const W = new Float32Array(N),
  Z = new Float32Array(N),
  PUSH = new Float32Array(N),
  MAX = new Float32Array(N);
USE.forEach((n, i) => {
  W[i] = HEAD.has(n) ? 19 : ARM.has(n) ? 15 : 24.7;
  Z[i] = HEAD.has(n) ? 0.38 : ARM.has(n) ? 0.52 : 0.45;
  PUSH[i] = W[i] * Math.exp((Z[i] / Math.sqrt(1 - Z[i] * Z[i])) * Math.acos(Z[i]));
  MAX[i] = FAR.has(n) ? 0.42 : HEAD.has(n) ? 52 : ARM.has(n) ? 85 : n === 'tw' ? 62 : 44;
});
const AMP = [0.45, 1, 1.45, 2.1, 2.55]; // by the weight of the blow, 1 = light
const STIFF = { p: 1, n: 0.95, b: 1.05, q: 1, r: 0.62, k: 0 };
const o = new Float32Array(N),
  set = (p) => {
    for (const k in p) o[I[k]] = p[k];
  };

// x = to his right, z = to his back: where the blow pushes him. b = the way the blade went (+ to his right), t = which way that turns him (+ left)
const HOW = {
  cut: (x, z, b, t) =>
    set({
      tw: t * 25,
      hw: t * 9,
      tp: -z * 9,
      tr: x * 9 + b * 8,
      hx: x * 0.09 + b * 0.055,
      hz: -z * 0.105,
      hy: -0.045,
      dw: t * 17,
      dp: -z * 8,
      dr: b * 12 + x * 8,
      ry: 0.03,
      rp: 7,
    }),
  pierce: (x, z, b, t) =>
    set({
      hx: x * 0.15,
      hz: -z * 0.17,
      hy: -0.07,
      hp: z * 7,
      tp: z * 23,
      tr: -x * 22,
      tw: t * 5,
      dp: z * 17,
      dr: -x * 14,
      ly: -0.05,
      la: 6,
      ry: -0.04,
      rp: -8,
    }),
  bolt: (x, z, b, t) =>
    set({
      tw: t * 21,
      hw: t * 5,
      tp: -z * 10,
      tr: x * 9 - t * 6,
      hx: x * 0.09,
      hz: -z * 0.09,
      hy: -0.03,
      dw: -t * 9,
      dp: z * 10,
      dr: x * 8,
      ly: 0.04,
      rp: 9,
    }),
  blunt: (x, z, b, t) =>
    set({
      hy: -0.135,
      hx: x * 0.1,
      hz: -z * 0.09,
      tp: -z * 9,
      tr: x * 12,
      tw: t * 8,
      dp: 24,
      dr: x * 14,
      dw: t * 8,
      ry: -0.05,
      ly: -0.05,
      rp: -9,
    }),
  hoof: (x, z, b, t) =>
    set({
      up: 0.1,
      hy: 0.03,
      hx: x * 0.1,
      hz: -z * 0.11,
      tp: -z * 17,
      tr: x * 17,
      tw: t * 8,
      dp: -z * 15,
      dr: x * 12,
      ry: 0.07,
      ly: 0.09,
      rp: 14,
    }),
  blast: (x, z, b, t) =>
    set({
      up: 0.03,
      hx: x * 0.13,
      hz: -z * 0.13,
      hy: -0.03,
      tp: -z * 16,
      tr: x * 16,
      tw: t * 7,
      dp: -z * 13,
      dr: x * 11,
      ra: -26,
      la: 26,
      rr: 0.05,
      lr: 0.05,
      ry: 0.1,
      ly: 0.1,
      rp: 18,
    }),
  wall: (x, z, b, t) =>
    set({
      hy: -0.06,
      hx: x * 0.06,
      hz: -z * 0.06,
      tp: -z * 12,
      tr: x * 12,
      dp: -z * 26,
      dr: x * 24,
      tw: t * 5,
      ra: -28,
      la: 28,
      ry: 0.05,
      ly: 0.05,
    }),
  guard: (x, z, b, t) =>
    set({ hx: x * 0.06, hz: -z * 0.07, hy: -0.035, tp: -z * 7, tr: x * 7, tw: t * 5, dp: z * 7, lr: -0.07, rr: -0.05, ly: 0.02 }),
};
const SAME = { burn: 'bolt', spikes: 'hoof', trap: 'blunt', poison: 'bolt', ember: 'bolt', fire: 'blast' };

/** which way a blow goes round him who strikes it: +1 to his left, -1 to his right, 0 = straight. Read from the clip itself */
export function wayOf(e) {
  const K = e && KIND[e.kind];
  if (!K) return 0;
  const c = (e.sideArc < 0 && K.clips[e.action + 'L']) || K.clips[e.action] || K.clips[clipOf(K, e.action)];
  if (!c) return 0;
  if (c.way !== undefined) return c.way;
  const a = c.a[0].v,
    b = c.a[c.a.length - 1].v,
    d = (p, q) => {
      const u = b[CH[p]] - a[CH[p]] || 0,
        v = b[CH[q]] - a[CH[q]] || 0;
      return u + 0.6 * v;
    },
    r = d('ra', 'rw'),
    l = d('la', 'lw'),
    m = Math.abs(r) >= Math.abs(l) * 0.7 ? r : l;
  return (c.way = Math.abs(m) < 60 ? 0 : Math.sign(m));
}

export class React {
  constructor(A) {
    this.A = A;
    this.x = new Float32Array(N);
    this.v = new Float32Array(N);
    this.t = 9;
    this.on = false;
    this.pow = 0;
    this.last = 99;
    this.side = hash(A.t) < 0.5 ? -1 : 1;
    this.foot = -1;
    this.sx = this.sz = 0;
    this.hop = 0;
    this.up = 0;
    this.thrown = false;
    this.free = true;
  }
  // h = ent.hurt, ev = the event 'hit' that belongs to it (kind, move, who)
  hit(h, ev, ent) {
    const A = this.A,
      K = A.K,
      S = A.scale,
      big = A.height > 5,
      pw = clamp(Math.round(h.power), 0, 4);
    let k = (STIFF[A.kind] ?? 1) * AMP[pw];
    if (A.kind === 'k') k = pw < 3 ? 0 : 0.1 * AMP[pw];
    else if (big) k *= pw < 3 ? 0.15 : 0.5;
    if (ev?.dot) k *= 0.35;
    this.t = 0;
    this.pow = pw;
    this.on = true;
    if (k <= 0) return;
    const cy = Math.cos(A.ry),
      sy = Math.sin(A.ry),
      l = Math.hypot(h.dx, h.dz) || 1,
      dx = h.dx / l,
      dz = h.dz / l,
      x = cy * dx - sy * dz,
      z = sy * dx + cy * dz;
    let kind = ev?.wall ? 'wall' : pw < 1 ? 'guard' : HOW[ev?.kind] ? ev.kind : SAME[ev?.kind] || 'cut';
    let bx = 0,
      bz = 0;
    const src = ev?.src,
      w = kind === 'cut' ? wayOf(src) : 0;
    if (w) {
      const y = src.ryaw ?? src.yaw ?? 0,
        rx = -Math.cos(y) * w,
        rz = Math.sin(y) * w;
      bx = cy * rx - sy * rz;
      bz = sy * rx + cy * rz;
    }
    let t = -z * bx + x * bz;
    if (Math.abs(t) < 0.15) {
      this.side = -this.side;
      t = this.side;
      if (!w) bx = -t * 0.5;
    } else t = Math.sign(t) * (0.5 + 0.5 * Math.min(1, Math.abs(t)));
    o.fill(0);
    HOW[kind](x, z, bx, t);
    // a heavy one: the weapon arm flies open, the other one too if it is not busy holding the shaft
    const f = pw - 1.6;
    if (f > 0 && kind !== 'guard') {
      o[I.ra] -= 17 * f;
      o[I.rr] += 0.035 * f;
      o[I.ry] += 0.09 * f;
      o[I.rp] += 15 * f;
      o[I.rw] -= 14 * f;
      o[I.la] += 14 * f;
      o[I.lr] += 0.03 * f;
      o[I.ly] += 0.07 * f;
      o[I.lp] += 9 * f;
    }
    const stead = (this.free = !(ent.phase === 'windup' && ent.mv)) ? 1 : 0.4,
      far = lerp(1, A.model.size / 1.75, 0.6);
    for (let i = 0; i < N; i++) {
      let a = o[i] * k * (FAR.has(USE[i]) ? far : 1);
      if (stead < 1) a *= TOP.has(USE[i]) ? stead : 0;
      if (!a) continue;
      const m = MAX[i] * (FAR.has(USE[i]) ? far : 1);
      a = clamp(a, -m, m);
      if (a * this.v[i] < 0) this.v[i] = 0;
      this.v[i] = clamp(this.v[i] + a * PUSH[i], -m * PUSH[i], m * PUSH[i]);
    }
    // the foot: for a light blow the one that stands further back gives way; for a heavy one the front one leaves the floor
    if (stead < 1 || K.legs === false || pw < 1 || A.kind === 'k' || big) return;
    const F = A.feet,
      rx = A.root.position.x,
      rz = A.root.position.z,
      d0 = (F[0].x - rx) * dx + (F[0].z - rz) * dz,
      d1 = (F[1].x - rx) * dx + (F[1].z - rz) * dz,
      heavy = pw >= 3,
      back = d0 > d1 ? 0 : 1;
    this.foot = heavy ? 1 - back : back;
    const g = (heavy ? 0.26 : 0.17) * far * S;
    this.sx = dx * g;
    this.sz = dz * g;
    this.hop = (heavy ? 0.26 : 0.07) * far;
    this.thrown = true;
    const q = F[this.foot];
    q.sw = 0;
    q.x0 = q.x;
    q.z0 = q.z;
    q.y0 = q.y;
    q.dur = heavy ? 0.24 : 0.085;
    q.big = heavy ? 1 : 0.4;
    q.hop = this.hop;
  }
  /** adds itself to the pose. dt = the game's time also while he stands still. Returns the time the feet may use */
  step(p, ent, dt, frozen) {
    const h = ent.hurt;
    if (h && h.t < this.last - 0.0005 && h.t < 0.2) {
      const ev = this.A.blow;
      this.hit(h, ev && ev.dx === h.dx && ev.dz === h.dz ? ev : null, ent);
      this.A.flashT = 1;
    }
    if (h) this.last = h.t;
    this.up = 0;
    if (!this.on) return dt;
    this.t += dt;
    if (frozen && this.t > 0.055) dt *= 0.12; // at the furthest point he waits until the blow lets go of him
    const x = this.x,
      v = this.v,
      n = Math.max(1, Math.ceil(dt / 0.004)),
      s = dt / n;
    let most = 0;
    for (let i = 0; i < N; i++) {
      let a = x[i],
        b = v[i];
      if (!a && !b) continue;
      const w = W[i],
        c = 2 * Z[i] * w;
      for (let j = 0; j < n; j++) {
        b -= (a * w * w + b * c) * s;
        a += b * s;
      }
      x[i] = a;
      v[i] = b;
      most = Math.max(most, (Math.abs(a) + Math.abs(b) * 0.03) * (FAR.has(USE[i]) ? 60 : 1));
      if (TO[i] >= 0) p[TO[i]] += a;
    }
    this.up = x[I.up];
    if (this.t > 0.3) {
      this.thrown = false;
      if (most < 0.05) {
        this.on = false;
        x.fill(0);
        v.fill(0);
      }
    }
    if (this.t > 0.34) this.foot = -1;
    return dt;
  }
  /** how much of the step back is still there for foot i */
  away(i) {
    return this.foot === i && this.t < 0.34 ? 1 : 0;
  }
}

// ------------------------------------------------------------------------------------------------------------ drawing back
const BODY = 'hx hy hz hw hp hr tw tp tr'.split(' ').map((n) => CH[n]),
  ARMS = 'ra rr ry rw rp la lr ly lw lp'.split(' ').map((n) => CH[n]),
  ANGLE = new Set('hw hp hr tw tp tr ra rw rp la lw lp'.split(' ').map((n) => CH[n]));
export class Draw {
  constructor(A) {
    this.A = A;
    this.d = new Float32Array(NC);
    this.live = false;
    this.key = '';
  }
  /** after clip.eval, before anything is blended: p = the pose, base = how he stands */
  step(p, base, clip, ent, dt, key) {
    const A = this.A,
      d = this.d;
    if (key !== this.key) {
      this.key = key;
      if (this.live) {
        d.fill(0);
        this.live = false;
      }
    } // another action: the blending of the clips takes over from here
    if (clip && ent.phase === 'windup' && ent.pd > 0.09 && A.kind !== 'k' && !A.dead) {
      const E = clip.w[clip.w.length - 1].v,
        t = clamp(ent.pt || 0, 0, 1),
        left = (1 - t) * ent.pd,
        u = sat((t - 0.24) / 0.76),
        s = u * (0.62 + 0.38 * u),
        aims = clip.aims ? 0 : 1,
        long = sat((ent.pd - 0.1) / 0.35);
      const last = left < 0.085 ? Math.sin((Math.min(1, (0.085 - left) / 0.06) * Math.PI) / 2) : 0,
        g = 0.17 * s * (0.45 + 0.55 * long) + 0.055 * last * long;
      for (const c of BODY) {
        let q = E[c] === E[c] ? E[c] - base[c] : 0;
        if (ANGLE.has(c)) q = clamp(deg(q), -80, 80);
        d[c] = q * g;
      }
      if (aims)
        for (const c of ARMS) {
          let q = E[c] === E[c] ? E[c] - base[c] : 0;
          if (ANGLE.has(c)) q = clamp(deg(q), -95, 95);
          d[c] = q * g;
        }
      // the weight goes onto the back foot, and he sinks a little: that is where the blow will come from
      const m = A.size,
        w = (s * 0.7 + last * 0.5) * long;
      d[CH.hz] -= 0.045 * m * w;
      d[CH.hy] -= 0.022 * m * w;
      // the tremble
      const q = t * t * long * (ent.mv?.pow >= 3 ? 1.35 : 1) * (aims ? 1 : 0.35),
        T = A.t * 6.2832;
      d[CH.tp] += Math.sin(T * 11.3) * 0.55 * q;
      d[CH.tr] += Math.sin(T * 13.1 + 1.7) * 0.45 * q;
      if (aims) {
        d[CH.ra] += Math.sin(T * 12.2 + 0.6) * 0.9 * q;
        d[CH.ry] += Math.sin(T * 13.7) * 0.008 * q * m;
        d[CH.rp] += Math.sin(T * 11.9 + 2.2) * 1.1 * q;
        d[CH.ly] += Math.sin(T * 12.6 + 4.1) * 0.006 * q * m;
      }
      this.live = true;
    } else if (this.live) {
      const k = Math.exp(-dt / 0.03);
      let most = 0;
      for (let c = 0; c < NC; c++) {
        d[c] *= k;
        most = Math.max(most, Math.abs(d[c]));
      }
      if (most < 0.002) {
        d.fill(0);
        this.live = false;
      }
    }
    if (this.live) for (let c = 0; c < NC; c++) p[c] += d[c];
  }
}
const deg = (a) => {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
};
