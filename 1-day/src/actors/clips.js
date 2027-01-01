// Poses and moves. A pose is a list of plain numbers (degrees, metres at pawn size); angles: + = to HIS LEFT, pitch + = up for weapons, + = forward for the body.
//  hips: hx right, hy up, hz forward, hw turn, hp lean, hr tilt right   trunk: tw tp tr   head: dw dp dr
//  right hand on a cylinder around him: ra angle, rr radius, ry height; the weapon points to rw (yaw), rp (pitch), ro = roll; re = elbow up (0..1)
//  left hand la lr ly lw lp lo le; l2 = left hand holds the weapon too, ld metres in front of the right one
//  feet, away from where they normally stand: right fx (right) fz (forward) fy (up) fw (turn), left gx gz gy gw;  lock = feet stay, air = feet hang
import { qaxis, qmul, qrot, qbasis, qslerp, damp } from './rig.js';
import { royal, shakes, hatT } from './royal.js';
import { mimes, LONG } from './mime.js';
export const NAMES =
  'hx hy hz hw hp hr tw tp tr dw dp dr ra rr ry rw rp ro re la lr ly lw lp lo le l2 ld fx fz fy fw gx gz gy gw lock air x1 x2 x3 x4'.split(
    ' ',
  );
export const CH = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const NC = NAMES.length;
const full = (o) => {
  const a = new Float32Array(NC);
  for (const k in o) a[CH[k]] = o[k];
  return a;
};
const E = {
  lin: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  out2: (t) => 1 - (1 - t) ** 2,
  in: (t) => t * t * t,
  in2: (t) => t * t,
  io: (t) => t * t * (3 - 2 * t),
  back: (t) => {
    const s = 1.9,
      u = t - 1;
    return 1 + (s + 1) * u * u * u + s * u * u;
  },
};

class Clip {
  // w, a, r: lists of [time 0..1, pose, ease]; what a key does not name stays as it was; {} at the end of r = back to the standing pose
  // seq: the same with seconds instead of 0..1, for what nobody else gives the beat to; the last key stays
  constructor({ w = [], a = [], r = [], loop = null, seq = null, note = null, hold = null, snap = 24, fn = null, aims = 0, soft = false }) {
    this.aims = aims;
    /* he takes aim: the hands are quiet while he draws */ this.soft = soft;
    /* his blow is moved by `fn` and doesn't end where the keys say: go over softly into the end */ this.snap = snap;
    this.fn = fn;
    this.note = note;
    let cur = new Float32Array(NC).fill(NaN);
    this.hold = hold ? full2(hold) : null;
    const build = (list, reset) =>
      list.map(([t, o, e]) => {
        const back = Object.keys(o).length === 0;
        cur = back ? new Float32Array(NC).fill(NaN) : cur.slice();
        for (const k in o) cur[CH[k]] = o[k] === null ? NaN : o[k];
        return { t, v: cur, e: E[e || 'io'] };
      });
    const start = { t: 0, v: cur.slice(), e: E.lin };
    this.w = [start, ...build(w)];
    this.a = [{ ...last(this.w), t: 0 }, ...build(a)];
    this.r = [{ ...last(this.a), t: 0 }, ...build(r)];
    if (loop || seq) {
      cur = new Float32Array(NC).fill(NaN);
      this.loop = loop ? build(loop) : [start, ...build(seq)];
      this.secs = !!seq;
    }
  }
  eval(o, base, ent, actor) {
    const ph = ent.phase,
      L = ph === 'windup' ? this.w : ph === 'active' ? this.a : ph === 'recover' ? this.r : this.loop || this.a;
    let t = this.secs ? ent.at : ph === 'loop' && this.loop ? (ent.at * (this.rate || 1)) % 1 : clamp01(ent.pt ?? 0);
    let i = 0;
    while (i < L.length - 1 && L[i + 1].t < t) i++;
    const k0 = L[i],
      k1 = L[Math.min(i + 1, L.length - 1)];
    const u = k1.t > k0.t ? k1.e(clamp01((t - k0.t) / (k1.t - k0.t))) : 1;
    const A = k0.v,
      B = k1.v;
    for (let c = 0; c < NC; c++) {
      const a = A[c] === A[c] ? A[c] : base[c],
        b = B[c] === B[c] ? B[c] : base[c];
      o[c] = a + (b - a) * u;
    }
    if (this.hold && ph === 'windup' && ent.charge > 0) {
      const k = ent.charge * ent.charge * (3 - 2 * ent.charge),
        h = this.hold;
      for (let c = 0; c < NC; c++) if (h[c] === h[c]) o[c] += (h[c] - o[c]) * k;
      const tr = ent.charge * 0.9;
      o[CH.ra] += Math.sin(ent.at * 71) * tr;
      o[CH.ry] += Math.sin(ent.at * 83) * 0.004 * tr;
      o[CH.tp] += Math.sin(ent.at * 67) * 0.5 * tr;
    }
    this.fn?.(o, ent, actor);
  }
}
const full2 = (o) => {
  const a = new Float32Array(NC).fill(NaN);
  for (const k in o) a[CH[k]] = o[k];
  return a;
};
const last = (l) => l[l.length - 1],
  clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clips = (o) => {
  const r = {};
  for (const k in o) r[k] = new Clip(o[k]);
  return r;
};
export function clipOf(K, a) {
  return K.alias[a] || '';
}

// ------------------------------------------------------------------------------------------------------------ PAWN
const pawnIdle = full({
  hy: -0.035,
  hw: -20,
  hp: 3,
  tw: -14,
  tp: 5,
  dp: 4,
  ra: -70,
  rr: 0.33,
  ry: 0.98,
  rw: 8,
  rp: 14,
  la: 22,
  lr: 0.4,
  ly: 1.1,
  lw: 8,
  lp: 4,
  fx: 0.045,
  fz: -0.15,
  fw: -38,
  gx: 0.02,
  gz: 0.13,
  gw: 2,
});
const pawnRun = full({
  hy: -0.055,
  hw: -4,
  hp: 9,
  tw: -10,
  tp: 9,
  dp: -2,
  ra: -84,
  rr: 0.36,
  ry: 0.8,
  rw: 12,
  rp: 3,
  la: 34,
  lr: 0.34,
  ly: 1.06,
  lw: 20,
  lp: 0,
  fx: -0.02,
  gx: 0.02,
});
const P = clips({
  // from the right shoulder down to the left hip
  light1: {
    w: [
      [
        1,
        {
          hw: -30,
          hy: -0.05,
          tw: -44,
          tp: -2,
          tr: 8,
          dw: 6,
          ra: -118,
          rr: 0.4,
          ry: 1.38,
          rw: -128,
          rp: 28,
          re: 0.7,
          la: 40,
          lr: 0.36,
          ly: 1.12,
          lw: 30,
          fz: -0.18,
          gz: 0.16,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        {
          hw: 6,
          hz: 0.06,
          tw: 14,
          tp: 12,
          tr: -2,
          ra: -18,
          rr: 0.56,
          ry: 1.14,
          rw: -10,
          rp: 2,
          re: 0.4,
          la: 78,
          lr: 0.34,
          ly: 1.05,
          lw: 70,
          gz: 0.3,
        },
        'in2',
      ],
      [1, { hw: 26, hz: 0.09, hy: -0.1, tw: 40, tp: 18, tr: -8, dw: -8, ra: 46, rr: 0.46, ry: 0.92, rw: 92, rp: -12, re: 0.2 }, 'lin'],
    ],
    r: [
      [0.28, { hw: 30, tw: 47, tp: 16, ra: 58, rr: 0.44, ry: 0.9, rw: 122, rp: -14 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // the way back: from the left hip up to the right
  light2: {
    w: [
      [
        1,
        {
          hw: 24,
          hy: -0.09,
          tw: 42,
          tp: 12,
          tr: -6,
          dw: -6,
          ra: 62,
          rr: 0.42,
          ry: 0.96,
          rw: 136,
          rp: -6,
          re: 0.5,
          la: 60,
          lr: 0.32,
          ly: 1.02,
          lw: 60,
          gz: 0.24,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        {
          hw: -8,
          hz: 0.05,
          tw: -8,
          tp: 10,
          ra: -14,
          rr: 0.57,
          ry: 1.1,
          rw: 22,
          rp: 0,
          re: 0.3,
          la: 86,
          lr: 0.4,
          ly: 1.12,
          lw: 96,
          fz: 0.02,
        },
        'in2',
      ],
      [1, { hw: -34, hz: 0.07, hy: -0.07, tw: -46, tp: 8, tr: 8, dw: 10, ra: -92, rr: 0.5, ry: 1.28, rw: -92, rp: 12 }, 'lin'],
    ],
    r: [
      [0.28, { hw: -38, tw: -52, ra: -104, rr: 0.46, ry: 1.3, rw: -118, rp: 16 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // two steps and a thrust, body behind the point
  light3: {
    w: [
      [
        0.7,
        {
          hw: -42,
          hy: -0.1,
          hz: -0.08,
          hp: 6,
          tw: -46,
          tp: 2,
          dw: 8,
          dp: 2,
          ra: -128,
          rr: 0.42,
          ry: 1.1,
          rw: 3,
          rp: -2,
          re: 0.6,
          la: 8,
          lr: 0.5,
          ly: 1.16,
          lw: 0,
          lp: 6,
          fz: -0.26,
          fx: 0.06,
          gz: 0.18,
        },
        'out',
      ],
      [1, { ra: -132, rr: 0.46, tw: -50 }, 'lin'],
    ],
    a: [
      [
        0.6,
        {
          hw: 14,
          hy: -0.17,
          hz: 0.2,
          hp: 12,
          tw: 30,
          tp: 20,
          dp: -6,
          ra: -12,
          rr: 0.7,
          ry: 1.16,
          rw: 0,
          rp: -3,
          re: 0.3,
          la: 118,
          lr: 0.4,
          ly: 1.08,
          lw: 120,
          fz: -0.44,
          fw: -50,
          gz: 0.4,
        },
        'out2',
      ],
      [1, { hz: 0.24, rr: 0.74, tw: 36 }, 'lin'],
    ],
    r: [
      [0.35, { hz: 0.21, rr: 0.72, tp: 17 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // the spear is drawn back behind the body, then he goes through
  heavy: {
    w: [
      [
        1,
        {
          hw: -52,
          hy: -0.13,
          hz: -0.06,
          hp: 5,
          tw: -52,
          tp: 3,
          dw: 10,
          ra: -138,
          rr: 0.44,
          ry: 1.02,
          rw: 2,
          rp: -3,
          re: 0.5,
          la: 4,
          lr: 0.52,
          ly: 1.12,
          lw: -4,
          lp: 4,
          fz: -0.3,
          fx: 0.08,
          gz: 0.2,
        },
        'out',
      ],
    ],
    hold: { hy: -0.21, hz: -0.14, hw: -60, hp: 10, tw: -60, tp: 10, ra: -146, rr: 0.5, ry: 0.96, fz: -0.4, gz: 0.26, dp: -4 },
    a: [
      [
        0.35,
        {
          hw: 10,
          hy: -0.16,
          hz: 0.26,
          hp: 24,
          tw: 26,
          tp: 26,
          dp: -22,
          dw: 0,
          ra: -14,
          rr: 0.72,
          ry: 1.18,
          rw: 0,
          rp: -2,
          re: 0.4,
          la: 128,
          lr: 0.46,
          ly: 1.02,
          lw: 140,
          fz: -0.55,
          gz: 0.42,
        },
        'out',
      ],
      [1, { rr: 0.76, fz: -0.6 }, 'lin'],
    ],
    r: [
      [0.3, { hy: -0.2, hz: 0.16, hp: 12, tp: 18, dp: -8, rr: 0.7, fz: -0.34, gz: 0.34 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // THEIR THRUSTS. Whoever sees only the body must know how far it goes. Near = small and low, far = tall and drawn back (S4, the fight director)
  // stab, 3.6 m: he makes himself small behind the shield, the spear at his hip, only the point looks out
  stab: {
    w: [
      [
        1,
        {
          hw: -30,
          hy: -0.24,
          hz: 0.03,
          hp: 16,
          tw: -26,
          tp: 20,
          dw: 6,
          dp: -8,
          ra: -112,
          rr: 0.36,
          ry: 0.8,
          rw: 4,
          rp: 9,
          re: 0.2,
          la: 4,
          lr: 0.5,
          ly: 1.2,
          lw: 0,
          lp: 8,
          le: 0.2,
          fz: -0.2,
          fx: 0.05,
          gz: 0.22,
        },
        'out',
      ],
    ],
    a: [
      [
        0.6,
        {
          hw: 14,
          hy: -0.17,
          hz: 0.2,
          hp: 12,
          tw: 30,
          tp: 20,
          dp: -6,
          ra: -12,
          rr: 0.7,
          ry: 1.16,
          rw: 0,
          rp: -3,
          re: 0.3,
          la: 118,
          lr: 0.4,
          ly: 1.08,
          lw: 120,
          fz: -0.44,
          fw: -50,
          gz: 0.4,
        },
        'out2',
      ],
      [1, { hz: 0.24, rr: 0.74, tw: 36 }, 'lin'],
    ],
    r: [
      [0.35, { hz: 0.21, rr: 0.72, tp: 17 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // two-step, 8 m: a long step back, tall, the spear above his shoulder like a javelin, the shield arm points at you
  twostep: {
    w: [
      [
        0.45,
        {
          hw: -44,
          hy: -0.03,
          hz: -0.14,
          hp: -8,
          tw: -30,
          tp: -8,
          dw: 6,
          dp: -6,
          ra: -112,
          rr: 0.4,
          ry: 1.52,
          rw: 6,
          rp: -4,
          re: 1,
          la: 10,
          lr: 0.56,
          ly: 1.3,
          lw: 4,
          lp: 6,
          le: 0.3,
          fz: -0.46,
          fx: 0.06,
          gz: 0.2,
        },
        'out',
      ],
      [
        1,
        {
          hw: -58,
          hy: -0.07,
          hz: -0.22,
          hp: -13,
          tw: -44,
          tp: -13,
          ra: -128,
          rr: 0.46,
          ry: 1.58,
          rw: 2,
          rp: -9,
          la: 2,
          lr: 0.62,
          ly: 1.34,
          gz: 0.26,
        },
        'out2',
      ],
    ],
    a: [
      [
        0.35,
        {
          hw: 10,
          hy: -0.16,
          hz: 0.26,
          hp: 24,
          tw: 26,
          tp: 26,
          dp: -22,
          dw: 0,
          ra: -14,
          rr: 0.72,
          ry: 1.18,
          rw: 0,
          rp: -2,
          re: 0.4,
          la: 128,
          lr: 0.46,
          ly: 1.02,
          lw: 140,
          fz: -0.55,
          gz: 0.42,
        },
        'out',
      ],
      [1, { rr: 0.76, fz: -0.6 }, 'lin'],
    ],
    r: [
      [0.3, { hy: -0.2, hz: 0.16, hp: 12, tp: 18, dp: -8, rr: 0.7, fz: -0.34, gz: 0.34 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // en passant: first only his head turns after you. Then he stands side on, the spear under his arm, the shield open
  passant: {
    w: [
      [0.26, { dw: 44, dp: -4, hw: -30 }, 'out'],
      [
        1,
        {
          hw: -72,
          hy: -0.12,
          hz: -0.02,
          hp: 2,
          tw: -34,
          tp: 4,
          tr: -6,
          dw: 62,
          dp: 0,
          ra: -152,
          rr: 0.4,
          ry: 1.12,
          rw: 8,
          rp: 2,
          re: 0.5,
          la: 84,
          lr: 0.46,
          ly: 1.16,
          lw: 96,
          lp: 0,
          fz: -0.1,
          fx: 0.2,
          gz: 0.14,
          gx: 0.06,
        },
        'out',
      ],
    ],
    a: [
      [
        0.6,
        {
          hw: 14,
          hy: -0.17,
          hz: 0.2,
          hp: 12,
          tw: 30,
          tp: 20,
          dw: 0,
          dp: -6,
          tr: 0,
          ra: -12,
          rr: 0.7,
          ry: 1.16,
          rw: 0,
          rp: -3,
          re: 0.3,
          la: 118,
          lr: 0.4,
          ly: 1.08,
          lw: 120,
          fx: 0,
          fz: -0.44,
          fw: -50,
          gx: 0,
          gz: 0.4,
        },
        'out2',
      ],
      [1, { hz: 0.24, rr: 0.74, tw: 36 }, 'lin'],
    ],
    r: [
      [0.35, { hz: 0.21, rr: 0.72, tp: 17 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // he takes back, 6 m: a runner in the blocks, long and low, one leg far behind, the head up
  recapture: {
    w: [
      [
        1,
        {
          hw: -16,
          hy: -0.33,
          hz: 0.06,
          hp: 34,
          tw: -20,
          tp: 20,
          dw: 4,
          dp: -44,
          ra: -118,
          rr: 0.38,
          ry: 0.86,
          rw: 4,
          rp: -10,
          re: 0.6,
          la: 16,
          lr: 0.46,
          ly: 0.74,
          lw: 10,
          lp: -30,
          fz: -0.62,
          fx: 0.02,
          gz: 0.24,
        },
        'out',
      ],
    ],
    a: [
      [
        0.35,
        {
          hw: 10,
          hy: -0.16,
          hz: 0.26,
          hp: 24,
          tw: 26,
          tp: 26,
          dp: -22,
          dw: 0,
          ra: -14,
          rr: 0.72,
          ry: 1.18,
          rw: 0,
          rp: -2,
          re: 0.4,
          la: 128,
          lr: 0.46,
          ly: 1.02,
          lw: 140,
          lp: 0,
          fz: -0.55,
          gz: 0.42,
        },
        'out',
      ],
      [1, { rr: 0.76, fz: -0.6 }, 'lin'],
    ],
    r: [
      [0.3, { hy: -0.2, hz: 0.16, hp: 12, tp: 18, dp: -8, rr: 0.7, fz: -0.34, gz: 0.34 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  bash: {
    w: [[1, { hw: 26, hy: -0.09, tw: 30, tp: 0, la: 62, lr: 0.28, ly: 1.12, lw: 24, le: 0.6, ra: -84, rr: 0.36, rw: -30, rp: 26 }, 'out']],
    a: [[1, { hw: -34, hz: 0.18, hy: -0.12, tw: -40, tp: 18, dp: -6, la: -4, lr: 0.62, ly: 1.2, lw: 0, lp: 6, gz: 0.42, fz: -0.3 }, 'in2']],
    r: [
      [0.3, { lr: 0.6 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  dash: {
    snap: 40,
    a: [
      [
        0.25,
        {
          hy: -0.2,
          hp: 26,
          tp: 20,
          dp: -30,
          ra: -112,
          rr: 0.36,
          ry: 0.86,
          rw: -10,
          rp: -12,
          la: 30,
          lr: 0.32,
          ly: 0.98,
          fz: -0.3,
          gz: 0.3,
        },
        'out',
      ],
      [1, { hy: -0.12, hp: 16, tp: 12, dp: -18 }, 'io'],
    ],
    fn: dashLean,
  },
  // he runs for the last row: the shield on his back, the spear along his side, looking over his shoulder all the time
  flee: {
    rate: 0.9,
    loop: [
      [0, { hp: 14, tp: 20, dp: -10, ra: -96, rr: 0.36, ry: 0.86, rw: 6, rp: -14, la: 172, lr: 0.26, ly: 1.2, lw: 180, lp: 16, le: 0.1 }],
    ],
    fn: (o, ent, A) => {
      const k = Math.sin((A.t || 0) * 2.6);
      o[CH.dw] = (k > 0 ? 1 : -1) * 74 * Math.pow(Math.abs(k), 0.35);
      o[CH.tw] += o[CH.dw] * 0.16;
    },
  },
  // we have won: spears up, and he jumps, every one of them a little when he likes
  cheer: {
    snap: 12,
    loop: [
      [
        0,
        {
          hw: -8,
          tw: -10,
          hp: -2,
          tp: -8,
          dp: -20,
          ra: -40,
          rr: 0.36,
          ry: 1.72,
          rw: -8,
          rp: 74,
          re: 0.8,
          la: 48,
          lr: 0.46,
          ly: 1.42,
          lw: 40,
          lp: 24,
          le: 0.5,
          fx: 0.05,
          fz: -0.06,
          fw: -20,
          gx: 0.05,
          gz: 0.08,
        },
      ],
    ],
    fn: (o, e, A) => {
      const t = ((A?.t || e.at) / 0.64) % 1,
        up = t > 0.22 && t < 0.78 ? Math.sin((Math.PI * (t - 0.22)) / 0.56) : 0,
        low = t < 0.22 ? Math.sin((Math.PI * t) / 0.22) : t > 0.78 ? Math.sin((Math.PI * (t - 0.78)) / 0.22) : 0,
        y = 0.24 * up;
      o[CH.hy] += y - 0.13 * low;
      o[CH.fy] += y;
      o[CH.gy] += y * 0.86;
      o[CH.tp] += 12 * low - 6 * up;
      o[CH.ry] += 0.16 * up - 0.12 * low;
      o[CH.ly] += 0.14 * up - 0.08 * low;
      o[CH.rp] += 8 * up;
      o[CH.dp] -= 8 * up;
      o[CH.dw] += Math.sin((A?.t || e.at) * 2.3) * 16;
    },
  },
  // he sees you come flying (sim.js start): up with the shield, the head after you. In the last moment he ducks behind it
  brace: {
    snap: 30,
    seq: [
      [0.06, { dp: -14 }, 'out'],
      [
        0.23,
        {
          hy: -0.17,
          hz: -0.09,
          hw: -20,
          hp: -5,
          tw: -10,
          tp: -9,
          dw: 0,
          dp: -30,
          ra: -108,
          rr: 0.46,
          ry: 0.98,
          rw: 4,
          rp: 10,
          la: 4,
          lr: 0.37,
          ly: 1.6,
          lw: 0,
          lp: 46,
          le: 0.7,
          fz: -0.36,
          fx: 0.05,
          gz: 0.2,
        },
        'out',
      ],
      [0.42, { hz: -0.11, ly: 1.63 }, 'lin'],
      [0.57, { hy: -0.29, hp: 2, tp: 2, dp: 6, ly: 1.52, lp: 62, lr: 0.33 }, 'in2'],
    ],
  },
  guard: {
    loop: [
      [
        0,
        {
          hy: -0.1,
          hw: -34,
          tw: -10,
          tp: 12,
          la: 2,
          lr: 0.44,
          ly: 1.22,
          lw: 0,
          lp: 0,
          ra: -96,
          rr: 0.34,
          ry: 1.06,
          rw: 4,
          rp: 6,
          gz: 0.18,
          fz: -0.2,
        },
      ],
    ],
  },
  block: { a: [[1, { hy: -0.12, hz: -0.06, hw: -34, tw: -8, tp: 2, la: 0, lr: 0.36, ly: 1.24, lw: 0, lp: 0 }, 'out']], r: [[1, {}, 'io']] },
  hurt: {
    snap: 34,
    loop: [
      [
        0,
        {
          hy: -0.07,
          hz: -0.06,
          tp: -8,
          dp: -6,
          ra: -96,
          rr: 0.44,
          ry: 0.92,
          rw: -34,
          rp: -22,
          la: 66,
          lr: 0.44,
          ly: 0.98,
          lw: 50,
          lp: -16,
        },
      ],
    ],
  },
  // on one knee, the spear holds him up
  stagger: {
    loop: [
      [
        0,
        {
          hy: -0.37,
          hz: -0.02,
          hw: -18,
          hp: 10,
          hr: 3,
          tw: 6,
          tp: 26,
          tr: 6,
          dp: 30,
          dr: 8,
          ra: -40,
          rr: 0.4,
          ry: 0.98,
          rw: 0,
          rp: 82,
          la: 58,
          lr: 0.4,
          ly: 0.52,
          lw: 60,
          lp: -50,
          fz: -0.36,
          fy: 0.02,
          fw: -10,
          gz: 0.2,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 5.2);
      o[CH.tp] += s * 2.6;
      o[CH.ry] += s * 0.012;
      o[CH.dr] += Math.sin(e.at * 3.1) * 4;
    },
  },
  enter: {
    w: [
      [
        1,
        { hy: -0.36, hp: 16, tp: 28, dp: 24, ra: -34, rr: 0.36, ry: 0.82, rw: -30, rp: 10, la: 34, lr: 0.4, ly: 0.8, fz: -0.3, gz: 0.24 },
        'out',
      ],
    ],
    a: [[1, {}, 'io']],
    r: [[1, {}, 'io']],
  },
  // the lathe (fight/view.js: harden): arms in, weapon straight up, like a skater. The spin itself is not in here
  turn: {
    snap: 26,
    seq: [
      [
        0.13,
        {
          hy: 0,
          hw: 0,
          hz: 0,
          hx: 0,
          tw: 0,
          hp: 0,
          tp: -2,
          hr: 0,
          tr: 0,
          dw: 0,
          dr: 0,
          dp: 2,
          ra: -12,
          rr: 0.25,
          ry: 1.14,
          rw: 0,
          rp: 88,
          re: 0.1,
          la: 16,
          lr: 0.27,
          ly: 1.16,
          lw: 0,
          lp: 0,
          le: 0.1,
          fx: -0.06,
          fz: 0,
          fw: 0,
          fy: 0,
          gx: -0.06,
          gz: 0,
          gw: 0,
          gy: 0,
          air: 1,
        },
        'out',
      ],
      [0.32, { dp: -4 }, 'lin'],
    ],
  },
  // the pieces of the one he has beaten whirl round him and close about him (become.js): he lets it happen, lifted off the floor, arms open
  receive: {
    snap: 12,
    seq: [
      [0.05, { hy: -0.05, tp: 6, dp: 4 }, 'out'],
      [
        0.42,
        {
          hw: 0,
          hy: 0,
          hz: 0,
          hp: -5,
          tw: 0,
          tp: -15,
          tr: 0,
          dw: 0,
          dp: -26,
          ra: -82,
          rr: 0.52,
          ry: 1.2,
          rw: -84,
          rp: 4,
          re: 0.2,
          la: 82,
          lr: 0.48,
          ly: 1.2,
          lw: 96,
          lp: 0,
          le: 0.2,
          fx: 0.02,
          fz: -0.12,
          fy: 0.05,
          gx: 0.01,
          gz: 0.02,
          gy: 0,
          air: 1,
        },
        'io',
      ],
      [1.1, { ry: 1.25, ly: 1.25, dp: -18 }, 'io'],
      [1.42, { tp: -8, dp: 2 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01(e.at * 2),
        s = Math.sin(e.at * 7.3);
      o[CH.ry] += s * 0.02 * k;
      o[CH.ly] -= s * 0.02 * k;
      o[CH.tr] += Math.sin(e.at * 9.1) * 2 * k;
    },
  },
  // his spear is a pen: he writes the move down, plants it, and stands there as if he were much taller. note: [from, to, metres in front of him]
  win: {
    snap: 17,
    note: [0.26, 0.84, 1.42],
    seq: [
      [
        0.24,
        {
          hw: -26,
          hy: -0.13,
          hz: 0.02,
          hp: 8,
          tw: -38,
          tp: 16,
          tr: 5,
          dw: 26,
          dp: 20,
          ra: -92,
          rr: 0.4,
          ry: 0.96,
          rw: -58,
          rp: -36,
          re: 0.45,
          la: 96,
          lr: 0.46,
          ly: 1.02,
          lw: 104,
          lp: 14,
          fz: -0.2,
          fx: 0.05,
          gz: 0.2,
        },
        'out',
      ],
      [
        0.84,
        { hw: 24, tw: 40, tp: 18, tr: -5, dw: -22, ra: 28, rr: 0.42, ry: 0.94, rw: 58, rp: -36, re: 0.2, la: 118, lr: 0.42, lw: 140 },
        'io',
      ],
      [0.98, { hw: 28, hy: -0.09, tw: 46, tp: 8, dw: -20, dp: 4, ra: 40, rr: 0.46, ry: 1.2, rw: 84, rp: 26 }, 'out'],
      [
        1.26,
        {
          hw: -8,
          hy: 0.02,
          hz: 0,
          hp: -2,
          tw: -10,
          tp: -6,
          tr: 0,
          dw: 4,
          dp: -8,
          ra: -52,
          rr: 0.38,
          ry: 1.36,
          rw: 0,
          rp: 88,
          re: 0.5,
          la: 70,
          lr: 0.36,
          ly: 1.0,
          lw: 74,
          lp: 0,
          fz: -0.04,
          fx: 0.03,
          gz: 0.05,
        },
        'io',
      ],
      [1.36, { hy: -0.07, tp: 5, dp: 4, ry: 0.99, re: 0.15 }, 'in2'],
      [1.6, { hy: 0.005, tp: -5, dp: -10, dw: 8, tw: -12 }, 'io'],
    ],
    fn: writing,
  },
  // you stand in the king's open hand (sim/boss.js agree): the floor rises, he finds his balance, plants the spear, looks up at the giant until they are eye to eye; the giant nods, and he bows back
  truce: {
    snap: 12,
    seq: [
      [
        0.28,
        {
          hy: -0.15,
          hz: 0,
          hw: -12,
          hp: 8,
          tw: -6,
          tp: 7,
          dw: 0,
          dp: -12,
          ra: -72,
          rr: 0.44,
          ry: 1.04,
          rw: -18,
          rp: 62,
          re: 0.3,
          la: 66,
          lr: 0.52,
          ly: 1.2,
          lw: 66,
          lp: 12,
          fx: 0.1,
          fz: -0.1,
          fw: -20,
          gx: 0.1,
          gz: 0.14,
          gw: 8,
        },
        'out',
      ],
      [
        0.92,
        {
          hw: -4,
          hy: 0.0,
          hp: -1,
          tw: -6,
          tp: -5,
          dw: 2,
          dp: -27,
          ra: -58,
          rr: 0.41,
          ry: 1.3,
          rw: 0,
          rp: 88,
          re: 0.4,
          la: 38,
          lr: 0.31,
          ly: 0.93,
          lw: 30,
          lp: -40,
          fx: 0.03,
          fz: -0.04,
          gx: 0.03,
          gz: 0.05,
        },
        'io',
      ],
      [1.03, { hy: -0.045, tp: 2, dp: -22, ry: 0.99, re: 0.15 }, 'in2'],
      [1.28, { hy: 0.005, tp: -5, dp: -26 }, 'io'],
      [2.15, { tp: -4, dp: -9 }, 'io'],
      [2.56, { dp: -8 }, 'lin'],
      [2.86, { hy: -0.015, hz: -0.03, hp: 9, tp: 24, dp: 27, la: 22, lr: 0.24, ly: 1.12, lw: 60, lp: 10 }, 'io'],
      [2.98, { tp: 25, dp: 28 }, 'lin'],
      [3.36, { hy: 0.005, hz: 0, hp: -1, tp: -4, dp: -7 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01(1 - e.at / 1.1),
        a = Math.sin(e.at * 9.5);
      o[CH.tr] += a * 3.4 * k;
      o[CH.la] += a * 9 * k;
      o[CH.ly] += Math.cos(e.at * 8.1) * 0.03 * k;
    },
  },
  // on top of the fallen king: the spear to the sky, then he plants it
  peak: {
    snap: 16,
    seq: [
      [0.16, { hy: -0.12, hp: 8, tp: 12, dp: 2, ra: -80, rr: 0.4, ry: 1.1, rw: -20, rp: 40, fx: 0.1, fz: -0.1, gx: 0.08, gz: 0.16 }, 'out'],
      [
        0.46,
        {
          hw: -14,
          hy: 0.02,
          hz: 0,
          hp: -4,
          tw: -14,
          tp: -14,
          tr: 3,
          dw: 8,
          dp: -22,
          ra: -52,
          rr: 0.4,
          ry: 1.8,
          rw: -16,
          rp: 66,
          re: 0.75,
          la: 92,
          lr: 0.52,
          ly: 1.42,
          lw: 96,
          lp: 26,
          le: 0.3,
        },
        'back',
      ],
      [1.25, { ry: 1.83, tp: -16 }, 'io'],
      [
        1.62,
        {
          hw: -8,
          hy: 0.02,
          tw: -10,
          tp: -4,
          dw: 4,
          dp: -6,
          ra: -54,
          rr: 0.4,
          ry: 1.32,
          rw: 0,
          rp: 88,
          re: 0.4,
          la: 66,
          lr: 0.36,
          ly: 1.02,
          lw: 70,
          lp: 0,
          le: 0.1,
        },
        'io',
      ],
      [1.74, { hy: -0.05, tp: 5, dp: 5, ry: 0.99, re: 0.15 }, 'in2'],
      [2.05, { hy: 0.005, tp: -6, dp: -12, tr: 0 }, 'io'],
    ],
    fn: (o, e) => {
      if (e.at > 0.4 && e.at < 1.3) {
        o[CH.ry] += Math.sin(e.at * 23) * 0.012;
        o[CH.rp] += Math.sin(e.at * 19) * 1.4;
      }
    },
  },
  // everything he has, in all directions
  brilliant: {
    w: [[1, { hy: -0.26, hp: 12, tw: -60, tp: 14, ra: -130, rr: 0.4, ry: 0.94, rw: -150, rp: 6 }, 'out']],
    a: [[1, { hy: -0.1, tw: 10, tp: 10, ra: -30, rr: 0.62, ry: 1.16, rw: 0, rp: 0 }, 'lin']],
    r: [[1, {}, 'io']],
  },
});
// the nib runs along the line under the letters; the hand goes where the spear lets it. A.note = the text (note.js), 1.48 = from the hand to the nib
function writing(o, e, A) {
  const N = P.win.note,
    u = (e.at - N[0]) / (N[1] - N[0]);
  if (!A || u < -0.25 || u > 1.1) {
    if (e.at > 1.6) {
      o[CH.dw] += Math.sin((e.at - 1.6) * 0.9) * 12;
      o[CH.ry] += Math.sin(e.at * 2.1) * 0.006;
    }
    return;
  }
  const w = Math.min(1, (u + 0.25) * 6) * Math.min(1, (1.1 - u) * 10),
    v = Math.max(0, Math.min(1, u)),
    hw = A.note?.half || 1.2,
    n = A.note?.letters || 4,
    s = v * n * Math.PI * 2,
    tx = hw - 2 * hw * v - Math.sin(s) * 0.07,
    tz = -N[2] - Math.cos(s) * 0.24 * (0.35 + 0.65 * Math.sin(v * Math.PI)),
    ty = 0.015 + 0.05 * Math.max(0, Math.sin(s + 0.9)) ** 6;
  const ra = o[CH.ra] * D2,
    hx = -Math.sin(ra) * o[CH.rr],
    hy = o[CH.ry],
    hz = -Math.cos(ra) * o[CH.rr],
    dx = tx - hx,
    dy = ty - hy,
    dz = tz - hz,
    l = Math.hypot(dx, dy, dz),
    k = 1.48 / l,
    gx = tx - dx * k,
    gy = ty - dy * k,
    gz = tz - dz * k;
  const set = (c, x) => {
    o[CH[c]] += (x - o[CH[c]]) * w;
  };
  set('ra', Math.atan2(-gx, -gz) / D2);
  set('rr', Math.min(0.66, Math.hypot(gx, gz)));
  set('ry', gy);
  set('rw', Math.atan2(-dx, -dz) / D2);
  set('rp', Math.asin(dy / l) / D2);
  o[CH.tp] += Math.cos(s) * 1.6 * w;
  o[CH.dw] += (Math.atan2(-tx, 1.2) / D2) * 0.25 * w;
}
const D2 = Math.PI / 180;
// lean the way he goes, whatever the way he looks
function dashLean(o, e, a) {
  if (!a) return;
  const s = a.speed || 1,
    cy = Math.cos(a.ry),
    sy = Math.sin(a.ry),
    fx = (cy * a.vx - sy * a.vz) / s,
    fz = (sy * a.vx + cy * a.vz) / s;
  const p = o[CH.hp];
  o[CH.hp] = -fz * p;
  o[CH.hr] = fx * p;
  o[CH.tp] *= -fz;
  o[CH.tr] += fx * 12;
}

// ------------------------------------------------------------------------------------------------------------ KNIGHT (his own metres: shoulders at 1.65)
const nIdle = full({
  hy: -0.03,
  hw: -14,
  hp: 5,
  tw: -12,
  tp: 7,
  dp: 4,
  ra: -52,
  rr: 0.4,
  ry: 1.12,
  rw: 166,
  rp: 30,
  ro: 0,
  re: 0.15,
  l2: 1,
  ld: -0.4,
  le: 0.2,
  fx: 0.06,
  fz: -0.16,
  fw: -24,
  gx: 0.05,
  gz: 0.16,
  gw: 6,
});
const nRun = full({
  hy: -0.06,
  hw: 0,
  hp: 15,
  tw: -6,
  tp: 13,
  dp: -12,
  ra: -58,
  rr: 0.38,
  ry: 1.16,
  rw: 172,
  rp: 22,
  l2: 1,
  ld: -0.42,
  le: 0.2,
  fx: -0.03,
  gx: 0.03,
});
const N = clips({
  light1: {
    w: [
      [
        1,
        {
          hw: -34,
          hy: -0.1,
          hz: -0.05,
          tw: -52,
          tp: 4,
          tr: 6,
          dw: 6,
          ra: -122,
          rr: 0.46,
          ry: 1.36,
          rw: -168,
          rp: 12,
          ro: -60,
          re: 0.7,
          ld: 0.3,
          fz: -0.3,
          gz: 0.26,
        },
        'out',
      ],
    ],
    a: [
      [0.45, { hw: 0, hz: 0.1, tw: 8, tp: 16, ra: -24, rr: 0.62, ry: 1.22, rw: -44, rp: -4, ro: -90, re: 0.4 }, 'in2'],
      [
        1,
        {
          hw: 30,
          hz: 0.16,
          hy: -0.16,
          tw: 50,
          tp: 22,
          tr: -8,
          dw: -10,
          ra: 52,
          rr: 0.52,
          ry: 1.02,
          rw: 78,
          rp: -10,
          ro: -90,
          fz: -0.1,
          gz: 0.44,
        },
        'lin',
      ],
    ],
    r: [
      [0.3, { hw: 35, tw: 58, ra: 66, rr: 0.48, rw: 118, rp: -6, ro: -70 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  light2: {
    w: [
      [
        1,
        {
          hw: 32,
          hy: -0.12,
          tw: 52,
          tp: 12,
          tr: -6,
          dw: -8,
          ra: 68,
          rr: 0.46,
          ry: 1.18,
          rw: 148,
          rp: 6,
          ro: 70,
          re: 0.6,
          ld: 0.3,
          fz: -0.1,
          gz: 0.4,
        },
        'out',
      ],
    ],
    a: [
      [0.45, { hw: 0, hz: 0.1, tw: -4, tp: 14, ra: 8, rr: 0.62, ry: 1.18, rw: 42, rp: -2, ro: 90, re: 0.3 }, 'in2'],
      [
        1,
        {
          hw: -34,
          hz: 0.14,
          hy: -0.12,
          tw: -50,
          tp: 14,
          tr: 8,
          dw: 12,
          ra: -92,
          rr: 0.56,
          ry: 1.28,
          rw: -96,
          rp: 8,
          ro: 90,
          fz: 0.2,
          gz: -0.1,
        },
        'lin',
      ],
    ],
    r: [
      [0.3, { hw: -38, tw: -56, ra: -106, rr: 0.5, rw: -126, rp: 14, ro: 60 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // rears up like a horse, then everything comes down at once
  light3: {
    w: [
      [
        0.55,
        {
          hy: 0.04,
          hz: -0.14,
          hp: -14,
          tp: -16,
          tw: 0,
          hw: 0,
          dp: -22,
          ra: -14,
          rr: 0.34,
          ry: 2.02,
          rw: 180,
          rp: 40,
          ro: 0,
          re: 0.9,
          le: 0.9,
          ld: -0.34,
          fz: -0.1,
          gz: 0.34,
          gy: 0.52,
        },
        'out',
      ],
      [1, { hy: 0.1, hz: -0.16, hp: -20, tp: -20, dp: -30, ry: 2.12, rp: 62, gz: 0.42, gy: 0.66, fz: -0.2 }, 'out2'],
    ],
    a: [
      [0.5, { hy: -0.08, hz: 0.14, hp: 14, tp: 16, dp: -10, ra: -6, rr: 0.62, ry: 1.6, rw: 0, rp: 45, gz: 0.52, gy: 0.2 }, 'in2'],
      [1, { hy: -0.3, hz: 0.22, hp: 26, tp: 34, dp: -20, ra: -8, rr: 0.66, ry: 0.86, rw: 0, rp: -26, gz: 0.52, gy: 0, fz: -0.28 }, 'lin'],
    ],
    r: [
      [0.35, { hy: -0.28, tp: 30, ry: 0.84 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // OVER you: haunches on the floor, the hammer low behind him, the nose to the sky: he looks at the place where he will land
  leap: {
    snap: 34,
    w: [
      [
        1,
        {
          hy: -0.52,
          hz: -0.1,
          hp: 10,
          tp: 6,
          dp: -46,
          hw: 0,
          tw: -10,
          ra: -112,
          rr: 0.52,
          ry: 0.66,
          rw: 168,
          rp: -16,
          re: 0.2,
          ld: 0.3,
          fx: 0.08,
          fz: -0.1,
          fy: 0.03,
          gx: 0.08,
          gz: 0.08,
          gy: 0.03,
        },
        'out',
      ],
    ],
    a: [
      [
        0.3,
        {
          hy: 0.02,
          hp: 24,
          tp: 10,
          dp: -24,
          ra: -30,
          rr: 0.4,
          ry: 1.8,
          rw: 180,
          rp: 30,
          re: 0.8,
          le: 0.8,
          air: 1,
          fy: 0.16,
          fz: -0.42,
          gy: 0.38,
          gz: 0.2,
        },
        'out',
      ],
      [0.66, { hp: -4, tp: -14, dp: -6, ra: -12, rr: 0.34, ry: 2.1, rp: 58, fy: 0.34, fz: -0.1, gy: 0.44, gz: 0.3 }, 'io'],
      [0.92, { hp: 14, tp: 14, dp: -20, ra: -6, rr: 0.6, ry: 1.58, rw: 0, rp: 40, fy: 0.06, gy: 0.1, fz: -0.2, gz: 0.4 }, 'in2'],
      [1, { hy: -0.36, hp: 26, tp: 34, dp: -18, rr: 0.64, ry: 0.8, rp: -28, air: 0, fy: 0, gy: 0, fz: -0.3, gz: 0.46 }, 'lin'],
    ],
    r: [
      [0.4, { hy: -0.34 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  slam: {
    a: [[1, { hy: -0.36, hp: 26, tp: 34, dp: -18, ra: -6, rr: 0.64, ry: 0.8, rw: 0, rp: -28, fz: -0.3, gz: 0.46 }, 'out']],
    r: [
      [0.4, { hy: -0.32 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // leans on the hammer and kicks out behind him
  kick: {
    w: [
      [
        1,
        {
          hy: -0.18,
          hp: 26,
          tp: 20,
          dp: -4,
          dw: 40,
          ra: -20,
          rr: 0.58,
          ry: 1.02,
          rw: -4,
          rp: -62,
          ld: -0.34,
          fz: 0.2,
          fy: 0.34,
          fx: -0.02,
          gz: 0.06,
          lock: 1,
        },
        'out',
      ],
    ],
    a: [[1, { hy: -0.1, hz: -0.1, hp: 46, tp: 30, dw: 60, fz: -1.0, fy: 0.66, fw: 0 }, 'in2']],
    r: [
      [0.25, { fz: -0.96, fy: 0.6 }, 'lin'],
      [0.6, { hp: 24, tp: 16, fz: -0.3, fy: 0.12 }, 'io'],
      [1, {}, 'io'],
    ],
  },
  // ROUND you: head down like a bull, the hammer far out to the side, and one hoof scrapes the floor, twice
  charge: {
    w: [
      [
        0.26,
        {
          hy: -0.12,
          hz: -0.12,
          hp: 26,
          tp: 14,
          dp: 6,
          ra: -92,
          rr: 0.56,
          ry: 1.02,
          rw: -104,
          rp: 2,
          l2: 0,
          la: 48,
          lr: 0.46,
          ly: 1.0,
          lw: 30,
          lp: -20,
          gz: 0.4,
          gy: 0.3,
        },
        'out',
      ],
      [0.44, { gy: 0.01, gz: -0.1 }, 'in2'],
      [0.68, { gz: 0.4, gy: 0.3, hp: 34, dp: 14, rr: 0.62 }, 'out'],
      [0.88, { gy: 0.01, gz: -0.12, hy: -0.18 }, 'in2'],
      [1, { hy: -0.22, hz: -0.16, hp: 38 }, 'out'],
    ],
    a: [
      [
        0.15,
        { hy: -0.1, hz: 0, hp: 30, tp: 20, dp: -32, ra: -116, rr: 0.48, ry: 1.1, rw: -150, rp: 6, l2: 1, ld: 0.3, gy: 0, gz: 0 },
        'out',
      ],
      [1, { ry: 1.14 }, 'lin'],
    ],
    r: [
      [0.3, { hy: -0.22, hp: -8, tp: -6, gz: 0.4, fz: -0.1 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  dash: {
    snap: 40,
    a: [
      [0.25, { hy: -0.16, hp: 30, tp: 20, dp: -30, ra: -74, rr: 0.4, ry: 1.08, rw: 176, rp: 14, fz: -0.3, gz: 0.3 }, 'out'],
      [1, { hy: -0.1, hp: 18, tp: 12, dp: -18 }, 'io'],
    ],
    fn: dashLean,
  },
  // he sees you: head up like a horse that shies, the hammer across over him in both hands
  brace: {
    snap: 30,
    seq: [
      [0.06, { dp: -20 }, 'out'],
      [
        0.24,
        {
          hy: -0.13,
          hz: -0.12,
          hw: -8,
          hp: -6,
          tw: -6,
          tp: -10,
          dw: 0,
          dp: -34,
          ra: -44,
          rr: 0.44,
          ry: 1.98,
          rw: 84,
          rp: 6,
          ro: 0,
          re: 0.7,
          l2: 1,
          ld: 0.62,
          le: 0.7,
          fz: -0.42,
          fx: 0.05,
          gz: 0.22,
        },
        'out',
      ],
      [0.42, { hz: -0.14, ry: 2.02 }, 'lin'],
      [0.57, { hy: -0.27, hp: 2, tp: 2, dp: 4, ry: 1.9 }, 'in2'],
    ],
  },
  guard: { loop: [[0, { hy: -0.12, hw: -20, tw: -10, tp: 10, ra: -34, rr: 0.46, ry: 1.3, rw: 60, rp: 30, ld: 0.45 }]] },
  hurt: {
    snap: 34,
    loop: [
      [
        0,
        {
          hy: -0.08,
          hz: -0.1,
          tp: -10,
          hp: -6,
          dp: -18,
          dr: 8,
          ra: -90,
          rr: 0.5,
          ry: 1.1,
          rw: -150,
          rp: -8,
          l2: 0,
          la: 60,
          lr: 0.56,
          ly: 1.2,
        },
      ],
    ],
  },
  stagger: {
    loop: [
      [
        0,
        {
          hy: -0.46,
          hp: 14,
          tp: 26,
          tr: 5,
          dp: 34,
          dr: 8,
          ra: -30,
          rr: 0.46,
          ry: 1.1,
          rw: 0,
          rp: 84,
          l2: 0,
          la: 54,
          lr: 0.44,
          ly: 0.62,
          lw: 50,
          lp: -60,
          fz: -0.44,
          fw: -6,
          gz: 0.26,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 4.6);
      o[CH.tp] += s * 2.8;
      o[CH.ry] += s * 0.014;
      o[CH.dr] += Math.sin(e.at * 3) * 5;
      o[CH.dp] += s * 3;
    },
  },
  enter: {
    w: [[1, { hy: -0.42, hp: 20, tp: 30, dp: 10, ra: -8, rr: 0.6, ry: 0.86, rw: 0, rp: -26, ld: -0.36, fz: -0.34, gz: 0.38 }, 'out']],
    a: [
      [0.6, { hy: 0.02, hp: -8, tp: -12, dp: -30, ra: -60, rr: 0.4, ry: 1.4, rw: 150, rp: 40 }, 'io'],
      [1, {}, 'io'],
    ],
    r: [[1, {}, 'io']],
  },
  turn: {
    snap: 26,
    seq: [
      [
        0.13,
        {
          hy: 0,
          hw: 0,
          hz: 0,
          hx: 0,
          tw: 0,
          hp: 0,
          tp: -2,
          hr: 0,
          tr: 0,
          dw: 0,
          dr: 0,
          dp: 10,
          ra: -9,
          rr: 0.3,
          ry: 1.26,
          rw: 0,
          rp: 87,
          ro: 0,
          re: 0.1,
          l2: 1,
          ld: 0.3,
          le: 0.1,
          fx: -0.06,
          fz: 0,
          fw: 0,
          fy: 0,
          gx: -0.06,
          gz: 0,
          gw: 0,
          gy: 0,
          air: 1,
        },
        'out',
      ],
      [0.32, { dp: 4 }, 'lin'],
    ],
  },
  // put together in the air (become.js): he hangs there with open arms until the hammer is in his hand and the head on his neck, and comes down with both
  become: {
    snap: 16,
    seq: [
      [
        0.02,
        {
          hw: 0,
          hy: 0,
          hz: 0,
          hp: -5,
          tw: 0,
          tp: -12,
          tr: 0,
          dw: 0,
          dp: 6,
          ra: -78,
          rr: 0.62,
          ry: 1.42,
          rw: -84,
          rp: 6,
          ro: 0,
          re: 0.2,
          l2: 0,
          la: 78,
          lr: 0.62,
          ly: 1.42,
          lw: 90,
          lp: 0,
          le: 0.2,
          fx: 0.03,
          fz: -0.12,
          fy: 0.06,
          gx: 0.02,
          gz: 0.04,
          gy: 0,
          air: 1,
        },
        'lin',
      ],
      [1.16, { ry: 1.46, ly: 1.46 }, 'io'],
      [
        1.4,
        { hp: -12, tp: -17, dp: -8, ra: -14, rr: 0.35, ry: 2.1, rw: 180, rp: 58, re: 0.9, l2: 1, le: 0.9, ld: -0.34, gz: 0.26, gy: 0.3 },
        'io',
      ],
      [1.52, { hp: -15, tp: -20, dp: -28, ry: 2.15, rp: 66, gy: 0.36 }, 'out'],
      [
        1.66,
        {
          hy: -0.12,
          hz: 0.1,
          hp: 20,
          tp: 28,
          dp: -6,
          ra: -8,
          rr: 0.62,
          ry: 0.92,
          rw: 0,
          rp: -24,
          re: 0.3,
          le: 0.3,
          fz: -0.3,
          fy: 0,
          gz: 0.44,
          gy: 0,
          air: 0,
        },
        'in2',
      ],
      [1.74, { hy: -0.38, hz: 0.16, tp: 34, dp: 6, ry: 0.86, rp: -27 }, 'out'],
      [1.84, { hy: -0.36 }, 'lin'],
      [
        2.16,
        {
          hy: 0.03,
          hz: 0,
          hp: -6,
          hw: -10,
          tp: -10,
          tw: -8,
          dp: -18,
          dw: 6,
          ra: -34,
          rr: 0.36,
          ry: 1.62,
          rw: 168,
          rp: 34,
          re: 0.55,
          l2: 0,
          la: 58,
          lr: 0.46,
          ly: 1.12,
          lw: 60,
          le: 0.3,
          gz: 0.2,
          fz: -0.1,
        },
        'io',
      ],
      [2.6, { hy: 0, tp: -4, dp: -8 }, 'io'],
    ],
  },
  // rears up and stamps it in, like an arbiter's stamp; shoulders the hammer and paws the ground
  win: {
    snap: 17,
    note: [0.55, 0.57, 1.62],
    seq: [
      [
        0.34,
        {
          hy: 0.06,
          hz: -0.14,
          hp: -16,
          hw: 0,
          tp: -18,
          tw: 0,
          dp: -24,
          dw: 0,
          ra: -14,
          rr: 0.34,
          ry: 2.08,
          rw: 180,
          rp: 56,
          ro: 0,
          re: 0.9,
          l2: 1,
          le: 0.9,
          ld: -0.34,
          fz: -0.16,
          gz: 0.38,
          gy: 0.58,
        },
        'out',
      ],
      [0.42, { hy: 0.09, ry: 2.13, rp: 62, gy: 0.62 }, 'lin'],
      [
        0.55,
        {
          hy: -0.3,
          hz: 0.18,
          hp: 24,
          tp: 32,
          dp: -8,
          ra: -8,
          rr: 0.62,
          ry: 0.88,
          rw: 0,
          rp: -27,
          gz: 0.48,
          gy: 0,
          fz: -0.26,
          re: 0.3,
          le: 0.3,
        },
        'in2',
      ],
      [0.86, { hy: -0.27, tp: 29, dp: 2 }, 'out'],
      [
        1.18,
        {
          hy: 0.0,
          hz: 0,
          hp: -4,
          hw: -12,
          tp: -6,
          tw: -10,
          dp: -16,
          dw: 8,
          ra: -34,
          rr: 0.36,
          ry: 1.62,
          rw: 168,
          rp: 34,
          re: 0.55,
          l2: 0,
          la: 58,
          lr: 0.46,
          ly: 1.12,
          lw: 60,
          le: 0.3,
          gz: 0.2,
          fz: -0.1,
        },
        'io',
      ],
      [1.4, { hy: -0.02, dp: -10, ry: 1.58 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01((e.at - 1.35) * 3),
        s = ((e.at - 1.35) * 5.2) % (Math.PI * 2);
      if (e.at > 1.35) {
        const up = Math.max(0, Math.sin(s));
        o[CH.gy] += up * 0.2 * k;
        o[CH.gz] += Math.cos(s) * 0.12 * k;
        o[CH.dp] += Math.sin(s * 0.5) * 4 * k;
      }
    },
  },
  truce: {
    snap: 12,
    seq: [
      [0.28, { hy: -0.15, hp: 8, tp: 9, dp: -10, ra: -30, rr: 0.5, ry: 1.1, fx: 0.1, fz: -0.1, gx: 0.1, gz: 0.14 }, 'out'],
      [
        0.95,
        {
          hw: 0,
          hy: 0.0,
          hz: 0,
          hp: -2,
          tw: 0,
          tp: -4,
          dw: 0,
          dp: -26,
          ra: -4,
          rr: 0.46,
          ry: 1.52,
          rw: 0,
          rp: -86,
          re: 0.3,
          l2: 1,
          le: 0.3,
          ld: 0.14,
          fx: 0.08,
          fz: 0,
          gx: 0.08,
          gz: 0.04,
          gy: 0,
        },
        'io',
      ],
      [1.06, { hy: -0.05, tp: 4, dp: -20, ry: 1.36 }, 'in2'],
      [1.34, { hy: 0, tp: -4, dp: -24 }, 'io'],
      [2.15, { dp: -8 }, 'io'],
      [2.56, { dp: -8 }, 'lin'],
      [2.88, { hy: -0.04, hp: 8, tp: 22, dp: 30 }, 'io'],
      [3.0, { dp: 31 }, 'lin'],
      [3.38, { hy: 0, hp: -2, tp: -4, dp: -6 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01(1 - e.at / 1.1),
        a = Math.sin(e.at * 9.5);
      o[CH.tr] += a * 3.4 * k;
      o[CH.la] += a * 9 * k;
      o[CH.ly] += Math.cos(e.at * 8.1) * 0.03 * k;
    },
  },
  // on top of the fallen king: rears up to the sky, then stands there with both hands on the hammer
  peak: {
    snap: 16,
    seq: [
      [0.14, { hy: -0.2, hp: 12, tp: 14, ra: -30, rr: 0.5, ry: 1.1, rw: 0, rp: 0, l2: 1, ld: -0.36 }, 'out'],
      [
        0.5,
        {
          hy: 0.08,
          hz: -0.1,
          hw: 0,
          hp: -14,
          tw: 0,
          tp: -18,
          dp: -32,
          ra: -14,
          rr: 0.36,
          ry: 2.12,
          rw: 180,
          rp: 64,
          re: 0.9,
          l2: 1,
          le: 0.9,
          ld: -0.34,
          fz: -0.1,
          gz: 0.36,
          gy: 0.62,
        },
        'back',
      ],
      [1.2, { ry: 2.16, dp: -36 }, 'io'],
      [
        1.46,
        {
          hy: -0.1,
          hz: 0,
          hp: 6,
          tp: 12,
          dp: -4,
          ra: -4,
          rr: 0.46,
          ry: 1.36,
          rw: 0,
          rp: -86,
          re: 0.3,
          le: 0.3,
          ld: 0.14,
          gz: 0.14,
          gy: 0,
          fx: 0.08,
          gx: 0.08,
        },
        'in2',
      ],
      [1.85, { hy: 0.0, hp: -2, tp: -4, dp: -12 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01((e.at - 0.45) * 4) * clamp01((1.25 - e.at) * 6);
      o[CH.gy] += Math.sin(e.at * 15) * 0.09 * k;
      o[CH.dr] += Math.sin(e.at * 11) * 4 * k;
    },
  },
  brilliant: {
    // rears up, and down on every square once
    w: [[1, { hy: -0.4, hp: 22, tp: 26, dp: -14, tw: -20, ra: -90, rr: 0.46, ry: 0.86, rw: 176, rp: 4 }, 'out']],
    a: [
      [0.1, { hy: 0, air: 1, fy: 0.3, gy: 0.4, tp: 6, ry: 1.9, ra: -14, rp: 40, rw: 180, re: 0.8, le: 0.8 }, 'out'],
      [0.92, { hp: -4, tp: -14, dp: -6, ra: -12, rr: 0.34, ry: 2.1, rp: 58, fy: 0.34, fz: -0.1, gy: 0.44, gz: 0.3 }, 'io'],
      [0.97, { hp: 14, tp: 14, dp: -20, ra: -6, rr: 0.6, ry: 1.58, rw: 0, rp: 40, fy: 0.06, gy: 0.1, fz: -0.2, gz: 0.4 }, 'in2'],
      [1, { hy: -0.36, hp: 26, tp: 34, dp: -18, rr: 0.64, ry: 0.8, rp: -28, air: 0, fy: 0, gy: 0, fz: -0.3, gz: 0.46 }, 'lin'],
    ],
    r: [
      [0.4, { hy: -0.34 }, 'out'],
      [1, {}, 'io'],
    ],
    // five leaps (`tour`), the last one lands like every leap of his; on the squares before it his hooves touch the floor
    fn: (o, e) => {
      if (e.phase !== 'active') return;
      const f = (e.pt * 5) % 1;
      if (e.pt < 0.1 || (e.pt > 0.8 && f > 0.5)) return;
      const d = 1 - Math.min(1, Math.sin(Math.PI * f) * 1.2);
      o[CH.fy] *= 1 - d;
      o[CH.gy] *= 1 - d;
      o[CH.hy] -= 0.26 * d;
      o[CH.tp] += 20 * d;
      o[CH.ry] -= 0.7 * d;
    },
  },
});

// ------------------------------------------------------------------------------------------------------------ ROOK (his own metres: shoulders at 1.93). Fists: rw/rp = where the fist strikes. x1 guns out, x2 gate up, x3 key turns faster
const rIdle = full({
  hy: -0.06,
  hw: -8,
  hp: 6,
  tw: -5,
  tp: 9,
  dp: -4,
  ra: -58,
  rr: 0.92,
  ry: 0.92,
  rw: -22,
  rp: -58,
  ro: -22,
  la: 50,
  lr: 0.95,
  ly: 0.9,
  lw: 18,
  lp: -56,
  lo: 22,
  fx: 0.08,
  fz: -0.16,
  fw: -22,
  gx: 0.08,
  gz: 0.14,
  gw: 14,
});
const rRun = full({
  hy: -0.08,
  hp: 12,
  tp: 10,
  dp: -12,
  ra: -52,
  rr: 0.96,
  ry: 1.0,
  rw: -8,
  rp: -44,
  ro: -20,
  la: 52,
  lr: 0.96,
  ly: 1.0,
  lw: 8,
  lp: -44,
  lo: 20,
  fx: 0.02,
  gx: 0.02,
  x3: 1,
});
const R = clips({
  // a hook that starts behind his back
  light1: {
    w: [
      [
        1,
        {
          hw: -26,
          hy: -0.12,
          tw: -50,
          tp: 4,
          tr: 5,
          dw: 14,
          ra: -138,
          rr: 1.02,
          ry: 1.28,
          rw: -96,
          rp: -8,
          ro: 0,
          re: 0.7,
          la: 24,
          lr: 0.82,
          ly: 1.36,
          lw: -10,
          lp: 30,
          lo: 0,
          fz: -0.3,
          gz: 0.26,
          x3: 2,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        {
          hw: 4,
          hz: 0.14,
          tw: 14,
          tp: 16,
          ra: -22,
          rr: 1.32,
          ry: 1.12,
          rw: 30,
          rp: -8,
          re: 0.5,
          la: 66,
          lr: 0.8,
          ly: 1.2,
          lw: 40,
          lp: -10,
          gz: 0.4,
        },
        'in2',
      ],
      [1, { hw: 30, hz: 0.2, hy: -0.18, tw: 54, tp: 22, tr: -6, dw: -14, ra: 46, rr: 1.14, ry: 0.96, rw: 104, rp: -14 }, 'lin'],
    ],
    r: [
      [0.3, { hw: 34, tw: 60, ra: 58, rr: 1.06, rw: 118 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  light2: {
    w: [
      [
        1,
        {
          hw: 26,
          hy: -0.13,
          tw: 50,
          tp: 6,
          tr: -5,
          dw: -14,
          la: 138,
          lr: 1.02,
          ly: 1.28,
          lw: 96,
          lp: -8,
          lo: 0,
          le: 0.7,
          ra: -24,
          rr: 0.82,
          ry: 1.36,
          rw: 10,
          rp: 30,
          ro: 0,
          fz: 0.1,
          gz: 0.24,
          x3: 2,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        {
          hw: -4,
          hz: 0.14,
          tw: -14,
          tp: 16,
          la: 22,
          lr: 1.32,
          ly: 1.12,
          lw: -30,
          lp: -8,
          le: 0.5,
          ra: -66,
          rr: 0.8,
          ry: 1.2,
          rw: -40,
          rp: -10,
          fz: 0.3,
          gz: -0.1,
        },
        'in2',
      ],
      [1, { hw: -30, hz: 0.2, hy: -0.18, tw: -54, tp: 22, tr: 6, dw: 14, la: -46, lr: 1.14, ly: 0.96, lw: -104, lp: -14 }, 'lin'],
    ],
    r: [
      [0.3, { hw: -34, tw: -60, la: -58, lr: 1.06, lw: -118 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // both arms up like a drawbridge, then down
  slam: {
    w: [
      [
        0.62,
        {
          hy: 0.02,
          hz: -0.1,
          hw: 0,
          hp: -10,
          tw: 0,
          tp: -16,
          dp: -8,
          ra: -72,
          rr: 0.92,
          ry: 2.62,
          rw: -20,
          rp: 80,
          ro: 70,
          re: 1,
          la: 72,
          lr: 0.92,
          ly: 2.62,
          lw: 20,
          lp: 80,
          lo: -70,
          le: 1,
          fz: -0.24,
          gz: 0.22,
          x3: 3,
        },
        'out',
      ],
      [
        1,
        { hy: 0.05, hz: -0.18, hp: -14, tp: -20, dp: -10, ra: -84, rr: 0.88, ry: 2.8, rp: 88, la: 84, lr: 0.88, ly: 2.8, lp: 88 },
        'out2',
      ],
    ],
    a: [
      [
        0.5,
        {
          hy: -0.08,
          hz: 0.1,
          hp: 10,
          tp: 14,
          dp: -14,
          ra: -30,
          rr: 1.14,
          ry: 2.05,
          rw: 6,
          rp: 0,
          ro: 40,
          la: 30,
          lr: 1.14,
          ly: 2.05,
          lw: -6,
          lp: 0,
          lo: -40,
          gz: 0.4,
        },
        'in2',
      ],
      [
        1,
        {
          hy: -0.36,
          hz: 0.22,
          hp: 28,
          tp: 36,
          dp: -26,
          ra: -14,
          la: 14,
          rw: 0,
          lw: 0,
          rr: 1.22,
          ry: 0.26,
          rp: -78,
          ro: 20,
          re: 0.4,
          lr: 1.22,
          ly: 0.26,
          lp: -78,
          lo: -20,
          le: 0.4,
        },
        'lin',
      ],
    ],
    r: [
      [0.45, { hy: -0.34 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // reaches down, heaves, and drives both fists into the floor: his walls come up behind them. (The floor answers at the first instant of 'active')
  castle: {
    snap: 26,
    w: [
      [
        0.3,
        {
          hy: -0.3,
          hz: 0.04,
          hw: 0,
          hp: 22,
          tw: 0,
          tp: 26,
          dp: 4,
          ra: -20,
          rr: 1.04,
          ry: 0.48,
          rw: 0,
          rp: -72,
          ro: 20,
          re: 0.4,
          la: 20,
          lr: 1.04,
          ly: 0.48,
          lw: 0,
          lp: -72,
          lo: -20,
          le: 0.4,
          fz: -0.16,
          gz: 0.16,
          fx: 0.1,
          gx: 0.1,
          x2: 0,
          x3: 5,
        },
        'io',
      ],
      [
        0.7,
        {
          hy: 0.05,
          hz: -0.16,
          hp: -14,
          tp: -20,
          dp: -10,
          ra: -82,
          rr: 0.9,
          ry: 2.76,
          rw: -16,
          rp: 86,
          ro: 70,
          re: 1,
          la: 82,
          lr: 0.9,
          ly: 2.76,
          lw: 16,
          lp: 86,
          lo: -70,
          le: 1,
          x2: 1,
          x3: 12,
        },
        'io',
      ],
      [0.9, { hy: 0.07, hz: -0.18, tp: -23, ry: 2.84, ly: 2.84 }, 'lin'],
      [
        1,
        {
          hy: -0.38,
          hz: 0.12,
          hp: 28,
          tp: 36,
          dp: -26,
          ra: -15,
          la: 15,
          rw: 0,
          lw: 0,
          rr: 1.18,
          ry: 0.26,
          rp: -78,
          ro: 20,
          re: 0.4,
          lr: 1.18,
          ly: 0.26,
          lp: -78,
          lo: -20,
          le: 0.4,
        },
        'in2',
      ],
    ],
    a: [[1, { hy: -0.41 }, 'out']],
    r: [
      [0.14, { hy: -0.4 }, 'lin'],
      [
        0.62,
        {
          hy: -0.02,
          hz: -0.06,
          hp: 2,
          tp: -10,
          dp: -14,
          ra: -44,
          rr: 0.96,
          ry: 1.86,
          rw: -20,
          rp: 66,
          ro: 40,
          re: 0.5,
          la: 44,
          lr: 0.96,
          ly: 1.86,
          lw: 20,
          lp: 66,
          lo: -40,
          le: 0.5,
          x2: 1,
          x3: 9,
        },
        'io',
      ],
      [1, {}, 'io'],
    ],
    fn: (o, e) => {
      if (e.phase === 'windup' && e.pt > 0.5 && e.pt < 0.92) {
        const k = Math.min(1, (e.pt - 0.5) * 5);
        o[CH.ry] += Math.sin(e.at * 67) * 0.014 * k;
        o[CH.ly] += Math.sin(e.at * 73) * 0.014 * k;
        o[CH.tr] += Math.sin(e.at * 59) * 0.8 * k;
      } else if (e.phase === 'recover' && e.pt > 0.14 && e.pt < 0.62) {
        const k = Math.sin(((e.pt - 0.14) / 0.48) * Math.PI);
        o[CH.ry] += Math.sin(e.at * 61) * 0.012 * k;
        o[CH.ly] += Math.sin(e.at * 71) * 0.012 * k;
        o[CH.tr] += Math.sin(e.at * 53) * 0.9 * k;
      }
    },
  },
  // the whole tower on the move, rams first
  charge: {
    w: [
      [
        1,
        {
          hy: -0.2,
          hz: -0.18,
          hw: 0,
          hp: 20,
          tw: 0,
          tp: 14,
          dp: -30,
          ra: -96,
          rr: 0.92,
          ry: 1.1,
          rw: -8,
          rp: -8,
          la: 96,
          lr: 0.92,
          ly: 1.1,
          lw: 8,
          lp: -8,
          ro: 0,
          lo: 0,
          fz: -0.36,
          gz: 0.2,
          x3: 6,
        },
        'out',
      ],
    ],
    a: [
      [
        0.06,
        {
          hy: -0.14,
          hz: 0.12,
          hp: 30,
          tp: 18,
          dp: -40,
          ra: -17,
          rr: 1.24,
          ry: 1.36,
          rw: 0,
          rp: -4,
          la: 17,
          lr: 1.24,
          ly: 1.36,
          lw: 0,
          lp: -4,
        },
        'out',
      ],
      [1, { ry: 1.38 }, 'lin'],
    ],
    r: [
      [0.25, { hy: -0.2, hz: -0.1, hp: -10, tp: -4, dp: 0 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // his own wall stands between you and him, and you stand on his file: a step back, both fists at his hips, and then the whole wall goes down the file (sim: the wall leaves with the first instant of 'active')
  ram: {
    snap: 30,
    w: [
      [
        0.3,
        {
          hy: -0.1,
          hw: 0,
          hz: -0.06,
          hp: -4,
          tw: 0,
          tp: -6,
          dp: 10,
          ra: -58,
          rr: 1.06,
          ry: 1.62,
          rw: -10,
          rp: 24,
          ro: 20,
          re: 0.4,
          la: 58,
          lr: 1.06,
          ly: 1.62,
          lw: 10,
          lp: 24,
          lo: -20,
          le: 0.4,
          fz: -0.3,
          fx: 0.1,
          gz: 0.24,
          gx: 0.1,
          x2: 0.3,
          x3: 3,
        },
        'io',
      ],
      [
        0.74,
        {
          hy: -0.24,
          hz: -0.22,
          hp: -10,
          tp: -12,
          dp: 16,
          ra: -112,
          rr: 0.98,
          ry: 1.1,
          rw: -4,
          rp: 2,
          ro: 0,
          re: 0.5,
          la: 112,
          lr: 0.98,
          ly: 1.1,
          lw: 4,
          lp: 2,
          lo: 0,
          le: 0.5,
          fz: -0.5,
          gz: 0.3,
          x2: 1,
          x3: 9,
        },
        'out',
      ],
      [1, { hy: -0.3, hz: -0.28, hp: -12, tp: -15, ra: -118, rr: 1.02, la: 118, lr: 1.02, x3: 14 }, 'lin'],
    ],
    a: [
      [
        0.1,
        {
          hy: -0.16,
          hz: 0.26,
          hp: 5,
          tp: 6,
          dp: -4,
          ra: -17,
          rr: 1.36,
          ry: 1.5,
          rw: 0,
          rp: 2,
          re: 0.5,
          la: 17,
          lr: 1.36,
          ly: 1.5,
          lw: 0,
          lp: 2,
          le: 0.5,
          fz: -0.62,
          gz: 0.54,
          x2: 1,
        },
        'out',
      ],
      [1, { hy: -0.21, hz: 0.36, hp: 9, tp: 11, dp: -10, ra: -14, rr: 1.44, ry: 1.46, la: 14, lr: 1.44, ly: 1.46 }, 'out'],
    ],
    r: [
      [0.34, { hy: -0.22, hz: 0.35, tp: 12, dp: -8 }, 'lin'],
      [0.56, { hy: -0.12, hz: 0.06, hp: 2, tp: 2, dp: 4, ra: -40, rr: 1.1, ry: 1.1, la: 40, lr: 1.1, ly: 1.1, x2: 0.4, x3: 2 }, 'io'],
      [1, {}, 'io'],
    ],
    fn: (o, e) => {
      if (e.phase === 'windup' && e.pt > 0.62) {
        const k = (e.pt - 0.62) / 0.38;
        o[CH.ry] += Math.sin(e.at * 71) * 0.016 * k;
        o[CH.ly] += Math.sin(e.at * 67) * 0.016 * k;
        o[CH.tr] += Math.sin(e.at * 61) * 1.1 * k;
      }
    },
  },
  // ran into a wall: the turret spins
  crash: {
    snap: 30,
    loop: [
      [
        0,
        {
          hy: -0.16,
          hz: -0.12,
          hp: -8,
          tp: -8,
          dp: 12,
          dr: 12,
          ra: -80,
          rr: 1.0,
          ry: 0.86,
          rp: -70,
          la: 80,
          lr: 1.0,
          ly: 0.86,
          lp: -70,
          gz: 0.2,
          x2: 0.3,
        },
      ],
    ],
    fn: (o, e) => {
      const k = Math.exp(-e.at * 1.7);
      o[CH.dw] = 1080 * (1 - k);
      o[CH.dr] = Math.sin(e.at * 7) * 14 * k + 6;
      o[CH.tr] += Math.sin(e.at * 4.4) * 8 * k;
      o[CH.tp] += Math.cos(e.at * 4.4) * 6 * k;
      o[CH.ry] += Math.sin(e.at * 4.4) * 0.05;
      o[CH.ly] -= Math.sin(e.at * 4.4) * 0.05;
    },
  },
  // fists into the ground, four guns out of the crown
  cannon: {
    w: [
      [
        0.38,
        {
          hy: -0.28,
          hw: 0,
          hp: 4,
          tw: 0,
          tp: 8,
          dp: 2,
          ra: -74,
          rr: 1.16,
          ry: 0.22,
          rw: -60,
          rp: -84,
          la: 74,
          lr: 1.16,
          ly: 0.22,
          lw: 60,
          lp: -84,
          fx: 0.16,
          gx: 0.16,
          fz: 0,
          gz: 0,
          x2: 1,
          x3: 8,
        },
        'out',
      ],
      [0.5, { x1: 0 }, 'lin'],
      [0.72, { x1: 1.0 }, 'back'],
      [1, { hy: -0.32 }, 'lin'],
    ],
    a: [
      [0.35, { hy: -0.42, x1: 0.3, dp: 6 }, 'out'],
      [1, { hy: -0.38 }, 'lin'],
    ],
    r: [
      [0.45, { x1: 0.85, hy: -0.3 }, 'io'],
      [0.6, { x1: 0.85, x2: 1 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // he sees you: both arms fly up, the gate falls open like a mouth. In the last moment it slams shut and the fists come together before him
  brace: {
    snap: 26,
    seq: [
      [0.07, { dp: -8 }, 'out'],
      [
        0.25,
        {
          hy: -0.05,
          hz: -0.14,
          hw: 0,
          hp: -7,
          tw: 0,
          tp: -13,
          dw: 0,
          dp: -16,
          ra: -46,
          rr: 0.98,
          ry: 2.66,
          rw: -14,
          rp: 74,
          ro: 30,
          re: 0.8,
          la: 46,
          lr: 0.98,
          ly: 2.6,
          lw: 14,
          lp: 74,
          lo: -30,
          le: 0.8,
          fz: -0.28,
          fx: 0.1,
          gz: 0.18,
          gx: 0.1,
          x2: 1,
          x3: 4,
        },
        'out',
      ],
      [0.41, { hz: -0.16, ry: 2.7, ly: 2.64 }, 'lin'],
      [
        0.57,
        {
          hy: -0.26,
          hz: -0.06,
          hp: 6,
          tp: 10,
          dp: 6,
          ra: -15,
          rr: 0.8,
          ry: 2.12,
          rw: 20,
          rp: 80,
          ro: 0,
          re: 0.3,
          la: 15,
          lr: 0.8,
          ly: 2.06,
          lw: -20,
          lp: 80,
          lo: 0,
          le: 0.3,
          x2: 0,
        },
        'in2',
      ],
    ],
  },
  guard: {
    loop: [
      [
        0,
        {
          hy: -0.12,
          hp: 8,
          tp: 10,
          dp: 4,
          ra: -15,
          rr: 0.8,
          ry: 1.92,
          rw: 20,
          rp: 78,
          ro: 0,
          re: 0.2,
          la: 15,
          lr: 0.8,
          ly: 1.92,
          lw: -20,
          lp: 78,
          lo: 0,
          le: 0.2,
        },
      ],
    ],
  },
  dash: {
    snap: 40,
    a: [
      [
        0.25,
        { hy: -0.16, hp: 22, tp: 12, dp: -22, ra: -80, rr: 0.98, ry: 1.06, la: 80, lr: 0.98, ly: 1.06, fz: -0.26, gz: 0.26, x3: 6 },
        'out',
      ],
      [1, { hy: -0.1, hp: 14 }, 'io'],
    ],
    fn: dashLean,
  },
  hurt: {
    snap: 30,
    loop: [[0, { hy: -0.06, hz: -0.08, tp: -4, dp: -4, ra: -86, rr: 1.02, ry: 1.06, rp: -40, la: 86, lr: 1.02, ly: 1.06, lp: -40 }]],
  },
  // on one knee, leaning on a fist, the gate hangs open
  stagger: {
    loop: [
      [
        0,
        {
          hy: -0.36,
          hz: 0.02,
          hw: -10,
          hp: 14,
          tp: 26,
          tr: 6,
          dp: 22,
          dr: 6,
          ra: -26,
          rr: 1.1,
          ry: 0.22,
          rw: 0,
          rp: -84,
          la: 66,
          lr: 1.0,
          ly: 0.66,
          lw: 30,
          lp: -70,
          fz: -0.3,
          gz: 0.3,
          x2: 0.72,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 4.2);
      o[CH.tp] += s * 2.4;
      o[CH.ly] += s * 0.02;
      o[CH.dr] += Math.sin(e.at * 2.9) * 4;
      o[CH.dp] += s * 3;
    },
  },
  // the sacrifice: arms wide open. take me
  offer: {
    loop: [
      [
        0,
        {
          hy: 0.0,
          hp: -6,
          tw: 0,
          hw: 0,
          tp: -14,
          dp: -12,
          ra: -94,
          rr: 1.18,
          ry: 1.72,
          rw: -100,
          rp: 10,
          ro: 80,
          la: 94,
          lr: 1.18,
          ly: 1.72,
          lw: 100,
          lp: 10,
          lo: -80,
          x2: 1,
        },
      ],
    ],
    fn: (o, e) => {
      o[CH.ry] += Math.sin(e.at * 3) * 0.03;
      o[CH.ly] += Math.sin(e.at * 3) * 0.03;
    },
  },
  enter: {
    w: [[1, { hy: -0.34, hp: 18, tp: 24, dp: -20, ra: -70, rr: 1.0, ry: 0.6, la: 70, lr: 1.0, ly: 0.6, fz: -0.26, gz: 0.26 }, 'out']],
    a: [
      [
        0.4,
        { hy: 0, hp: -8, tp: -14, ra: -30, rr: 0.8, ry: 2.55, rp: 70, la: 30, lr: 0.8, ly: 2.55, lp: 70, air: 1, fy: 0.24, gy: 0.3 },
        'out',
      ],
      [
        1,
        { hp: 24, tp: 30, dp: -24, ra: -12, rr: 1.2, ry: 0.34, rp: -76, la: 12, lr: 1.2, ly: 0.34, lp: -76, hy: -0.3, fy: 0, gy: 0 },
        'in2',
      ],
    ],
    r: [
      [0.4, { hy: -0.32, air: 0 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  turn: {
    snap: 26,
    seq: [
      [
        0.14,
        {
          hy: 0,
          hw: 0,
          hz: 0,
          hx: 0,
          tw: 0,
          hp: 0,
          tp: -2,
          hr: 0,
          tr: 0,
          dw: 0,
          dr: 0,
          dp: 2,
          ra: -30,
          rr: 0.74,
          ry: 1.34,
          rw: 70,
          rp: 12,
          ro: 0,
          re: 0.2,
          la: 30,
          lr: 0.74,
          ly: 1.34,
          lw: -70,
          lp: 12,
          lo: 0,
          le: 0.2,
          x1: 0,
          x2: 0,
          x3: 6,
          fx: -0.06,
          fz: 0,
          fw: 0,
          fy: 0,
          gx: -0.06,
          gz: 0,
          gw: 0,
          gy: 0,
          air: 1,
        },
        'out',
      ],
      [0.32, { dp: -3 }, 'lin'],
    ],
  },
  // put together in the air (become.js): open arms, then the fists go up, and he comes down on both
  become: {
    snap: 16,
    seq: [
      [
        0.02,
        {
          hw: 0,
          hy: 0,
          hz: 0,
          hp: -3,
          tw: 0,
          tp: -10,
          tr: 0,
          dw: 0,
          dp: 4,
          ra: -80,
          rr: 1.1,
          ry: 1.4,
          rw: -80,
          rp: -14,
          ro: 0,
          re: 0.3,
          la: 80,
          lr: 1.1,
          ly: 1.4,
          lw: 80,
          lp: -14,
          lo: 0,
          le: 0.3,
          fx: 0.04,
          fz: -0.08,
          fy: 0.05,
          gx: 0.04,
          gz: 0.04,
          gy: 0,
          air: 1,
          x1: 0,
          x2: 0,
          x3: 1,
        },
        'lin',
      ],
      [1.12, { ry: 1.46, ly: 1.46 }, 'io'],
      [
        1.4,
        {
          hp: -8,
          tp: -13,
          dp: 2,
          ra: -60,
          rr: 1.0,
          ry: 2.42,
          rw: -20,
          rp: 70,
          ro: 40,
          re: 0.9,
          la: 60,
          lr: 1.0,
          ly: 2.42,
          lw: 20,
          lp: 70,
          lo: -40,
          le: 0.9,
          x3: 4,
        },
        'io',
      ],
      [1.52, { tp: -17, dp: -16, ry: 2.5, ly: 2.5 }, 'out'],
      [
        1.66,
        {
          hy: -0.18,
          hz: 0.1,
          hp: 22,
          tp: 30,
          dp: -8,
          ra: -38,
          rr: 1.34,
          ry: 0.32,
          rw: 0,
          rp: -78,
          ro: 20,
          re: 0.4,
          la: 38,
          lr: 1.34,
          ly: 0.32,
          lw: 0,
          lp: -78,
          lo: -20,
          le: 0.4,
          fz: -0.16,
          fy: 0,
          gz: 0.16,
          gy: 0,
          air: 0,
          x2: 1,
        },
        'in2',
      ],
      [1.75, { hy: -0.36, hz: 0.18, hp: 27, tp: 35 }, 'out'],
      [1.87, { hy: -0.34 }, 'lin'],
      [
        2.24,
        {
          hy: 0,
          hz: 0,
          hp: -5,
          tp: -9,
          dp: -14,
          ra: -48,
          rr: 1.0,
          ry: 1.6,
          rw: 88,
          rp: 0,
          ro: 0,
          la: 48,
          lr: 1.0,
          ly: 1.6,
          lw: -88,
          lp: 0,
          lo: 0,
          x1: 1,
          x2: 0,
          x3: 4,
        },
        'io',
      ],
      [2.7, { tp: -5, dp: -8 }, 'io'],
    ],
  },
  // two blows, and it stands there: first the outer letters, then the ones between. Then he knocks the dust off his fists
  win: {
    snap: 17,
    note: [0.4, 0.8, 1.72],
    seq: [
      [
        0.27,
        {
          hy: 0.03,
          hz: -0.1,
          hw: 0,
          hp: -8,
          tw: 0,
          tp: -14,
          dp: 6,
          dw: 0,
          ra: -60,
          rr: 1.0,
          ry: 2.42,
          rw: -20,
          rp: 70,
          ro: 40,
          re: 0.9,
          la: 60,
          lr: 1.0,
          ly: 2.42,
          lw: 20,
          lp: 70,
          lo: -40,
          le: 0.9,
          fz: -0.16,
          gz: 0.16,
          x1: 0,
          x3: 4,
        },
        'out',
      ],
      [
        0.4,
        {
          hy: -0.33,
          hz: 0.18,
          hp: 26,
          tp: 34,
          dp: -6,
          ra: -40,
          rr: 1.36,
          ry: 0.27,
          rw: 0,
          rp: -78,
          ro: 20,
          re: 0.4,
          la: 40,
          lr: 1.36,
          ly: 0.27,
          lw: 0,
          lp: -78,
          lo: -20,
          le: 0.4,
        },
        'in2',
      ],
      [0.52, { hy: -0.32 }, 'lin'],
      [
        0.67,
        { hy: -0.1, hz: 0.04, hp: 8, tp: 8, dp: 6, ra: -30, rr: 1.1, ry: 1.72, rw: -10, rp: 30, la: 30, lr: 1.1, ly: 1.72, lw: 10, lp: 30 },
        'out',
      ],
      [
        0.79,
        {
          hy: -0.36,
          hz: 0.2,
          hp: 28,
          tp: 37,
          dp: -6,
          ra: -13,
          rr: 1.32,
          ry: 0.27,
          rw: 0,
          rp: -80,
          la: 13,
          lr: 1.32,
          ly: 0.27,
          lw: 0,
          lp: -80,
          x2: 1,
        },
        'in2',
      ],
      [1.02, { hy: -0.34 }, 'lin'],
      [
        1.42,
        {
          hy: 0,
          hz: 0,
          hp: -4,
          tp: -6,
          dp: -10,
          ra: -48,
          rr: 1.0,
          ry: 1.6,
          rw: 88,
          rp: 0,
          ro: 0,
          la: 48,
          lr: 1.0,
          ly: 1.6,
          lw: -88,
          lp: 0,
          lo: 0,
          re: 0.4,
          le: 0.4,
          fz: -0.06,
          gz: 0.08,
          x1: 1,
          x2: 0,
          x3: 4,
        },
        'io',
      ],
    ],
    fn: (o, e) => {
      if (e.at < 1.42) return;
      const t = e.at - 1.42,
        k = t < 1.5 ? Math.max(0, Math.sin(t * 8.4)) ** 3 : 0,
        d = clamp01((t - 1.5) * 2.5),
        q = d * d * (3 - 2 * d);
      o[CH.ra] += 34 * k;
      o[CH.la] -= 34 * k;
      o[CH.ry] -= 0.42 * q;
      o[CH.ly] -= 0.42 * q;
      o[CH.ra] -= 24 * q;
      o[CH.la] += 24 * q;
      o[CH.rw] -= 60 * q;
      o[CH.lw] += 60 * q;
      o[CH.rp] -= 40 * q;
      o[CH.lp] -= 40 * q;
    },
  },
  truce: {
    snap: 12,
    seq: [
      [
        0.3,
        {
          hy: -0.2,
          hp: 10,
          tp: 10,
          dp: -10,
          ra: -70,
          rr: 1.08,
          ry: 1.2,
          rw: -40,
          rp: -10,
          la: 70,
          lr: 1.08,
          ly: 1.2,
          lw: 40,
          lp: -10,
          fx: 0.12,
          gx: 0.12,
        },
        'out',
      ],
      [
        0.98,
        {
          hw: 0,
          hy: 0,
          hz: 0,
          hp: -3,
          tw: 0,
          tp: -6,
          dw: 0,
          dp: -20,
          ra: -74,
          rr: 1.0,
          ry: 1.1,
          rw: -20,
          rp: -50,
          ro: -10,
          re: 0.3,
          la: 74,
          lr: 1.0,
          ly: 1.1,
          lw: 20,
          lp: -50,
          lo: 10,
          le: 0.3,
          fx: 0.08,
          fz: -0.04,
          gx: 0.08,
          gz: 0.06,
          x1: 0,
          x2: 0,
          x3: 2,
        },
        'io',
      ],
      [2.15, { dp: -6 }, 'io'],
      [2.52, { dp: -6 }, 'lin'],
      [2.9, { hy: -0.05, hp: 9, tp: 20, dp: 24, ra: -8, rr: 0.8, ry: 1.52, rw: 74, rp: 6, ro: 0, re: 0.5 }, 'io'],
      [3.02, { dp: 25 }, 'lin'],
      [3.4, { hy: 0, hp: -3, tp: -5, dp: -5 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01(1 - e.at / 1.1),
        a = Math.sin(e.at * 9.5);
      o[CH.tr] += a * 3.4 * k;
      o[CH.la] += a * 9 * k;
      o[CH.ly] += Math.cos(e.at * 8.1) * 0.03 * k;
    },
  },
  // on top of the fallen king: both fists to the sky, all guns out
  peak: {
    snap: 16,
    seq: [
      [0.16, { hy: -0.26, hp: 14, tp: 18, ra: -40, rr: 1.0, ry: 0.7, la: 40, lr: 1.0, ly: 0.7 }, 'out'],
      [
        0.52,
        {
          hw: 0,
          hy: 0.03,
          hp: -8,
          tw: 0,
          tp: -14,
          dw: 0,
          dp: -20,
          ra: -58,
          rr: 0.98,
          ry: 2.74,
          rw: -10,
          rp: 84,
          ro: 60,
          re: 0.9,
          la: 58,
          lr: 0.98,
          ly: 2.74,
          lw: 10,
          lp: 84,
          lo: -60,
          le: 0.9,
          fx: 0.14,
          gx: 0.14,
          fz: -0.06,
          gz: 0.06,
          x1: 1,
          x3: 8,
        },
        'back',
      ],
      [1.25, { ry: 2.8, ly: 2.8 }, 'io'],
      [
        1.75,
        {
          hp: -3,
          tp: -7,
          dp: -10,
          ra: -74,
          rr: 1.04,
          ry: 1.24,
          rw: -30,
          rp: -30,
          ro: -10,
          re: 0.35,
          la: 74,
          lr: 1.04,
          ly: 1.24,
          lw: 30,
          lp: -30,
          lo: 10,
          le: 0.35,
          x3: 2,
        },
        'io',
      ],
    ],
    fn: (o, e) => {
      if (e.at > 0.45 && e.at < 1.3) {
        const s = Math.sin(e.at * 17) * 0.03;
        o[CH.ry] += s;
        o[CH.ly] -= s;
      }
    },
  },
  // rank after rank: he drives the fists into the floor in turn
  brilliant: {
    soft: true,
    w: [
      [
        0.82,
        {
          hy: 0.02,
          hw: 0,
          tw: 0,
          hp: -12,
          tp: -18,
          dp: -10,
          ra: -80,
          rr: 0.9,
          ry: 2.78,
          rw: -16,
          rp: 86,
          ro: 70,
          re: 1,
          la: 80,
          lr: 0.9,
          ly: 2.78,
          lw: 16,
          lp: 86,
          lo: -70,
          le: 1,
          x1: 1,
          x2: 1,
          x3: 9,
        },
        'out',
      ],
      [
        1,
        { hy: -0.26, hp: 20, tp: 26, dp: -24, ra: -20, la: 20, rr: 1.18, ry: 0.34, rp: -78, lr: 1.18, ly: 0.34, lp: -78, re: 0.4, le: 0.4 },
        'in2',
      ],
    ],
    a: [
      [0.03, { hy: -0.26, hp: 22, tp: 28, dp: -24, rr: 1.2, ry: 0.34, rp: -78, lr: 1.2, ly: 0.34, lp: -78, re: 0.4, le: 0.4 }, 'in2'],
      [1, {}, 'lin'],
    ],
    r: [[1, {}, 'io']],
    fn: (o, e) => {
      if (e.phase !== 'active') return;
      const s = Math.sin(e.pt * Math.PI * 8),
        a = Math.max(0, s),
        b = Math.max(0, -s);
      o[CH.hy] = -0.26;
      o[CH.hp] = 18;
      o[CH.tp] = 24;
      o[CH.dp] = -24;
      o[CH.ra] = -20;
      o[CH.la] = 20;
      o[CH.rr] = 1.16 - a * 0.5;
      o[CH.lr] = 1.16 - b * 0.5;
      o[CH.ry] = 0.34 + a * 2.1;
      o[CH.ly] = 0.34 + b * 2.1;
      o[CH.rp] = -78 + a * 130;
      o[CH.lp] = -78 + b * 130;
      o[CH.tr] = (b - a) * 9;
      o[CH.x1] = o[CH.x2] = 1;
    },
  },
});
// guns slide out of the crown, the gate goes up, the key turns
function rookParts(A, ent, dt, p) {
  const { id, L, LO } = A,
    st = A.rk || (A.rk = { key: 0, g: [0, 0, 0, 0] });
  st.key += dt * (0.7 + p[CH.x3] * 2.6 + (ent.charge || 0) * 6) * (ent.stag > 0 ? 0.15 : 1);
  qaxis(L, id.key * 4, 0, 0, 1, -st.key);
  const out = p[CH.x1] * 0.3;
  for (let i = 0; i < 4; i++) {
    const b = id['gun' + i] * 3,
      a = (-i * Math.PI) / 2;
    LO[b] = -Math.sin(a) * out;
    LO[b + 1] = 0;
    LO[b + 2] = -Math.cos(a) * out;
  }
  LO[id.gate * 3 + 1] = p[CH.x2] * 0.29;
}

// ------------------------------------------------------------------------------------------------------------ BISHOP (his own metres: shoulders at 1.68). The crosier's crook is behind the hand, the muzzle in front
const bIdle = full({
  hy: -0.03,
  hw: -30,
  hp: 3,
  tw: -14,
  tp: 4,
  dw: 34,
  dp: 3,
  ra: -44,
  rr: 0.34,
  ry: 1.33,
  rw: 26,
  rp: -26,
  re: 0.25,
  l2: 1,
  ld: 0.35,
  le: 0.1,
  fx: 0.03,
  fz: -0.17,
  fw: -34,
  gx: 0.01,
  gz: 0.15,
  gw: 8,
});
const bRun = full({
  hy: -0.06,
  hp: 11,
  tw: -10,
  tp: 9,
  dw: 6,
  dp: -8,
  ra: -42,
  rr: 0.33,
  ry: 1.3,
  rw: 46,
  rp: 20,
  re: 0.2,
  l2: 1,
  ld: 0.34,
  le: 0.1,
  fx: -0.01,
  gx: 0.01,
});
const AIM = {
  hw: -34,
  tw: -20,
  tp: 5,
  tr: 4,
  dw: 50,
  dp: 4,
  dr: 6,
  ra: -34,
  rr: 0.315,
  ry: 1.6,
  rw: 0,
  rp: 0,
  re: 0.75,
  l2: 1,
  ld: 0.36,
  le: 0,
  hy: -0.07,
  fz: -0.26,
  gz: 0.2,
};
const B = clips({
  // crook to the shoulder. the long aim goes down on one knee
  shot: {
    aims: 1,
    snap: 34,
    w: [
      [0.42, { ...AIM }, 'out'],
      [1, { rr: 0.3, tp: 7 }, 'lin'],
    ],
    hold: { hy: -0.16, tp: 11, hp: 5, fz: -0.36, gz: 0.26, rr: 0.285, dp: 0 },
    a: [
      [0.45, { rr: 0.2, rp: 11, tp: -5, hz: -0.07, dp: -4 }, 'out'],
      [1, { rr: 0.21, rp: 9 }, 'lin'],
    ],
    r: [
      [0.32, { rr: 0.3, rp: 0, tp: 5, hz: 0, dp: 4 }, 'io'],
      [0.62, { rr: 0.31 }, 'lin'],
      [1, {}, 'io'],
    ],
    fn: (o, e, A) => {
      if (!A) return;
      if (e.phase === 'windup') A.kn = clamp01(((e.pd || 0) - 0.55) / 0.3) * E.io(clamp01(e.pt * 1.8));
      const k = (A.kn || 0) * (e.phase === 'recover' ? 1 - E.io(clamp01(e.pt * 1.15)) : 1);
      if (k > 0) {
        o[CH.hy] -= 0.36 * k;
        o[CH.ry] -= 0.36 * k;
        o[CH.fz] -= 0.16 * k;
        o[CH.gz] += 0.1 * k;
      }
    },
  },
  // round with the bayonet
  sweep: {
    w: [
      [
        1,
        {
          hw: -30,
          hy: -0.1,
          tw: -50,
          tp: 4,
          tr: 6,
          dw: 24,
          ra: -112,
          rr: 0.38,
          ry: 1.34,
          rw: -128,
          rp: -10,
          re: 0.6,
          ld: 0.34,
          fz: -0.24,
          gz: 0.2,
        },
        'out',
      ],
    ],
    a: [
      [0.5, { hw: 4, hz: 0.05, tw: 10, tp: 12, dw: 0, ra: -26, rr: 0.46, ry: 1.26, rw: -14, rp: -8 }, 'in2'],
      [1, { hw: 28, hy: -0.13, tw: 46, tp: 14, tr: -7, dw: -20, ra: 40, rr: 0.42, ry: 1.18, rw: 96, rp: -12, gz: 0.32 }, 'lin'],
    ],
    r: [
      [0.3, { hw: 32, tw: 52, ra: 50, rw: 116 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // away from you, muzzle on you
  hop: {
    snap: 40,
    w: [[1, { hy: -0.22, hp: 14, tp: 12, fz: -0.1, gz: 0.14 }, 'out']],
    a: [
      [0.3, { ...AIM, hy: 0.03, hp: 16, tp: 6, air: 1, fy: 0.3, fz: 0.1, gy: 0.18, gz: 0.3 }, 'out'],
      [0.8, { hp: 6, fy: 0.16, fz: 0.02, gy: 0.1, gz: 0.24 }, 'io'],
      [1, { hy: -0.16, air: 0, fy: 0, gy: 0, fz: -0.2, gz: 0.2 }, 'in2'],
    ],
    r: [[1, { hy: -0.1 }, 'io']],
  },
  // swings the smoke
  censer: {
    w: [
      [
        0.55,
        {
          hw: 22,
          tw: 40,
          tp: 8,
          dw: -30,
          ra: -66,
          rr: 0.38,
          ry: 1.52,
          rw: 0,
          rp: -84,
          l2: 0,
          la: 138,
          lr: 0.46,
          ly: 1.02,
          lw: 150,
          lp: -40,
          le: 0.2,
          hy: -0.1,
        },
        'out',
      ],
      [1, { tw: 46, ly: 1.12, la: 150 }, 'lin'],
    ],
    a: [[1, { hw: -16, tw: -26, tp: 12, dw: 30, la: 14, lr: 0.58, ly: 1.7, lw: 0, lp: 30, le: 0.5, gz: 0.3 }, 'in2']],
    r: [
      [0.35, { la: -6, ly: 1.6 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // the staff struck into the ground: the diagonals burn
  volley: {
    aims: 1,
    w: [
      [
        0.45,
        {
          hw: 0,
          tw: 0,
          hy: 0.0,
          hp: -2,
          tp: -6,
          dw: 0,
          dp: -12,
          ra: -4,
          rr: 0.36,
          ry: 1.72,
          rw: 0,
          rp: -87,
          re: 0.5,
          l2: 1,
          ld: 0.2,
          le: 0.5,
          fz: -0.1,
          gz: 0.1,
        },
        'out',
      ],
      [1, { hy: 0.05, tp: -12, dp: -22, ry: 1.96 }, 'out2'],
    ],
    a: [
      [0.6, { hy: -0.12, hp: 6, tp: 12, dp: 4, ry: 1.49, rr: 0.38 }, 'in2'],
      [1, { hy: -0.14 }, 'lin'],
    ],
    r: [
      [0.45, { hy: -0.12 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // bows over his staff, lifts it to the ceiling, and strikes it into the floor: from that instant his colour burns
  colour: {
    snap: 26,
    w: [
      [
        0.24,
        {
          hw: 0,
          tw: 0,
          hy: -0.16,
          hp: 8,
          tp: 16,
          dw: 0,
          dp: 26,
          dr: 0,
          ra: -4,
          rr: 0.35,
          ry: 1.38,
          rw: 0,
          rp: -88,
          re: 0.2,
          l2: 1,
          ld: 0.2,
          le: 0.2,
          fz: -0.04,
          gz: 0.06,
          fw: -10,
          gw: 6,
        },
        'io',
      ],
      [
        0.6,
        {
          hy: 0.05,
          hz: 0.02,
          hp: -4,
          tw: 10,
          tp: -11,
          tr: -5,
          dw: -8,
          dp: -20,
          ra: -40,
          rr: 0.34,
          ry: 2.26,
          rp: -86,
          re: 0.25,
          l2: 0,
          la: 78,
          lr: 0.6,
          ly: 1.62,
          lw: 84,
          lp: 34,
          le: 0.25,
        },
        'io',
      ],
      [0.86, { hy: 0.08, tp: -15, dp: -27, rr: 0.3, ry: 2.34, ly: 1.74, lp: 46 }, 'out2'],
      [1, { hy: -0.2, hz: 0, hp: 10, tw: 0, tr: 0, dw: 0, tp: 18, dp: 0, ra: -4, ry: 1.44, rr: 0.38, rp: -88, l2: 1, le: 0.4 }, 'in2'],
    ],
    a: [[1, { hy: -0.2, tp: 18 }, 'out']],
    r: [
      [0.12, { hy: -0.2 }, 'lin'],
      [
        0.55,
        { hy: 0.03, hp: -2, tp: -9, dp: -18, ra: -18, ry: 1.72, rr: 0.36, l2: 0, la: 74, lr: 0.52, ly: 1.62, lw: 80, lp: 24, le: 0.4 },
        'io',
      ],
      [1, {}, 'io'],
    ],
    fn: (o, e) => {
      if (e.phase === 'windup' && e.pt > 0.55 && e.pt < 0.92) {
        const k = (e.pt - 0.55) * 2.6;
        o[CH.ry] += Math.sin(e.at * 71) * 0.007 * k;
        o[CH.tr] += Math.sin(e.at * 47) * 0.6 * k;
      }
    },
  },
  dash: {
    snap: 40,
    a: [
      [0.25, { hy: -0.14, hp: 24, tp: 12, dp: -22, ra: -60, rr: 0.32, ry: 1.18, rw: 30, rp: 4, fz: -0.3, gz: 0.3 }, 'out'],
      [1, { hy: -0.08, hp: 14, tp: 8, dp: -12 }, 'io'],
    ],
    fn: dashLean,
  },
  // he sees you: a step back, the crosier flat over his mitre in both hands
  brace: {
    snap: 30,
    seq: [
      [0.05, { dp: -12, dw: 0 }, 'out'],
      [
        0.22,
        {
          hy: -0.13,
          hz: -0.13,
          hw: -10,
          hp: -6,
          tw: -4,
          tp: -11,
          dw: 0,
          dp: -26,
          ra: -40,
          rr: 0.42,
          ry: 2.0,
          rw: 86,
          rp: 6,
          re: 0.7,
          l2: 1,
          ld: 0.58,
          le: 0.7,
          fz: -0.4,
          gz: 0.18,
          fw: -20,
        },
        'out',
      ],
      [0.42, { hz: -0.16, ry: 2.03 }, 'lin'],
      [0.57, { hy: -0.28, hp: 2, tp: 0, dp: 8, ry: 1.92 }, 'in2'],
    ],
  },
  guard: { loop: [[0, { hy: -0.1, hw: -16, tw: -8, tp: 8, dw: 18, ra: -26, rr: 0.44, ry: 1.42, rw: 58, rp: 36, ld: 0.38 }]] },
  hurt: {
    snap: 34,
    loop: [
      [
        0,
        {
          hy: -0.06,
          hz: -0.07,
          hp: -4,
          tp: -9,
          dp: -8,
          dr: 8,
          ra: -76,
          rr: 0.42,
          ry: 1.26,
          rw: -20,
          rp: -30,
          l2: 0,
          la: 58,
          lr: 0.46,
          ly: 1.36,
          lp: 20,
        },
      ],
    ],
  },
  stagger: {
    loop: [
      [
        0,
        {
          hy: -0.48,
          hw: -10,
          hp: 8,
          tw: 0,
          tp: 22,
          tr: 4,
          dw: 6,
          dp: 34,
          dr: 10,
          ra: -28,
          rr: 0.4,
          ry: 1.46,
          rw: 0,
          rp: -86,
          re: 0.3,
          l2: 0,
          la: 46,
          lr: 0.34,
          ly: 0.86,
          lw: 40,
          lp: -50,
          fz: -0.4,
          gz: 0.16,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 4.8);
      o[CH.tp] += s * 2.4;
      o[CH.dp] += s * 3;
      o[CH.dr] += Math.sin(e.at * 3.1) * 4;
    },
  },
  enter: {
    w: [[1, { hy: -0.4, hp: 14, tp: 18, dp: -10, ra: -50, rr: 0.32, ry: 1.02, rw: 20, rp: -10, fz: -0.3, gz: 0.2 }, 'out']],
    a: [
      [0.35, { hy: 0.02, hp: 10, tp: 4, air: 1, fy: 0.3, fz: -0.2, gy: 0.22, gz: 0.2, ra: -20, ry: 1.8, rw: 0, rp: -50 }, 'out'],
      [1, { hy: -0.28, hp: 14, tp: 22, dp: -14, ry: 1.2, rr: 0.46, rp: -40, air: 0, fy: 0, gy: 0, fz: -0.3, gz: 0.3 }, 'in2'],
    ],
    r: [
      [0.4, { hy: -0.26 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  turn: {
    snap: 26,
    seq: [
      [
        0.13,
        {
          hy: 0,
          hw: 0,
          hz: 0,
          hx: 0,
          tw: 0,
          hp: 0,
          tp: -2,
          hr: 0,
          tr: 0,
          dw: 0,
          dr: 0,
          dp: 2,
          ra: -12,
          rr: 0.26,
          ry: 1.46,
          rw: 0,
          rp: -88,
          re: 0.1,
          l2: 0,
          la: 22,
          lr: 0.28,
          ly: 1.42,
          lw: 0,
          lp: 80,
          le: 0.1,
          fx: -0.06,
          fz: 0,
          fw: 0,
          fy: 0,
          gx: -0.06,
          gz: 0,
          gw: 0,
          gy: 0,
          air: 1,
        },
        'out',
      ],
      [0.32, { dp: -4 }, 'lin'],
    ],
  },
  // put together in the air (become.js): open arms, the staff goes up to the ceiling, and he comes down along it
  become: {
    snap: 16,
    seq: [
      [
        0.02,
        {
          hw: 0,
          hy: 0,
          hz: 0,
          hp: -4,
          tw: 0,
          tp: -12,
          tr: 0,
          dw: 0,
          dp: 4,
          ra: -80,
          rr: 0.54,
          ry: 1.52,
          rw: -86,
          rp: 6,
          re: 0.3,
          l2: 0,
          la: 80,
          lr: 0.54,
          ly: 1.52,
          lw: 92,
          lp: 0,
          le: 0.3,
          fx: 0.02,
          fz: -0.1,
          fy: 0.05,
          gx: 0.01,
          gz: 0.03,
          gy: 0,
          air: 1,
        },
        'lin',
      ],
      [1.14, { ry: 1.56, ly: 1.58 }, 'io'],
      [
        1.4,
        { hp: -5, tp: -13, dp: -4, ra: -40, rr: 0.36, ry: 2.16, rw: 0, rp: -86, re: 0.3, la: 76, lr: 0.6, ly: 1.66, lw: 84, lp: 36 },
        'io',
      ],
      [1.52, { tp: -17, dp: -26, ry: 2.24 }, 'out'],
      [
        1.66,
        {
          hy: -0.14,
          hp: 10,
          tp: 20,
          dp: 10,
          ra: -40,
          rr: 0.44,
          ry: 1.44,
          rp: -88,
          la: 58,
          lr: 0.5,
          ly: 1.2,
          lw: 60,
          lp: 10,
          fz: -0.24,
          fy: 0,
          gz: 0.18,
          gy: 0,
          air: 0,
        },
        'in2',
      ],
      [1.75, { hy: -0.36, hz: 0.05, hp: 14, tp: 27, dp: 22, ry: 1.4 }, 'out'],
      [1.87, { hy: -0.34 }, 'lin'],
      [
        2.2,
        {
          hy: 0.02,
          hz: 0,
          hp: -1,
          tp: -6,
          dw: 4,
          dp: -10,
          ra: -62,
          rr: 0.42,
          ry: 1.49,
          rp: -89,
          re: 0.1,
          la: 72,
          lr: 0.52,
          ly: 1.36,
          lw: 80,
          lp: 20,
          le: 0.2,
          fz: -0.06,
          gz: 0.06,
        },
        'io',
      ],
      [2.7, { tp: -3, dp: -4 }, 'io'],
    ],
  },
  // staff to the ceiling, staff to the floor, and there it burns; two fingers raised over it
  win: {
    snap: 17,
    note: [0.48, 1.02, 1.42],
    seq: [
      [
        0.3,
        {
          hw: -6,
          tw: -8,
          hy: 0.05,
          hp: -4,
          tp: -11,
          tr: 3,
          dw: 0,
          dp: -20,
          ra: -40,
          rr: 0.36,
          ry: 2.18,
          rw: 0,
          rp: -86,
          re: 0.3,
          l2: 0,
          la: 74,
          lr: 0.58,
          ly: 1.6,
          lw: 80,
          lp: 34,
          le: 0.3,
          fz: -0.06,
          gz: 0.08,
        },
        'out',
      ],
      [0.38, { ry: 2.24, dp: -24 }, 'lin'],
      [
        0.48,
        { hy: -0.16, hp: 8, tp: 15, tr: 0, dp: 22, ra: -40, rr: 0.42, ry: 1.46, rp: -88, la: 60, lr: 0.5, ly: 1.3, lw: 60, lp: 10 },
        'in2',
      ],
      [0.72, { hy: -0.14, tp: 13 }, 'lin'],
      [
        1.1,
        {
          hy: 0.0,
          hp: 0,
          tp: -3,
          tw: 0,
          dw: 4,
          dp: 8,
          ra: -66,
          rr: 0.42,
          ry: 1.49,
          rp: -89,
          re: 0.1,
          la: 26,
          lr: 0.44,
          ly: 1.7,
          lw: 0,
          lp: 86,
          le: 0.4,
          fz: -0.04,
          gz: 0.04,
        },
        'io',
      ],
      [1.9, { dp: -4 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01((e.at - 1.0) * 2);
      o[CH.la] += Math.sin((e.at - 1) * 2.4) * 10 * k;
      o[CH.ly] += Math.sin((e.at - 1) * 4.8) * 0.03 * k;
    },
  },
  truce: {
    snap: 12,
    seq: [
      [
        0.28,
        {
          hy: -0.13,
          hp: 7,
          tp: 7,
          dw: 0,
          dp: -10,
          ra: -58,
          rr: 0.42,
          ry: 1.4,
          rw: 0,
          rp: -70,
          l2: 0,
          la: 66,
          lr: 0.52,
          ly: 1.5,
          lw: 66,
          lp: 12,
          fx: 0.09,
          fz: -0.1,
          gx: 0.09,
          gz: 0.14,
        },
        'out',
      ],
      [
        0.95,
        {
          hw: -4,
          hy: 0.0,
          hz: 0,
          hp: -1,
          tw: 0,
          tp: -4,
          tr: 0,
          dw: 2,
          dp: -24,
          ra: -66,
          rr: 0.42,
          ry: 1.58,
          rw: 0,
          rp: -89,
          re: 0.1,
          la: 26,
          lr: 0.4,
          ly: 1.2,
          lw: 10,
          lp: -40,
          le: 0.2,
          fx: 0.02,
          fz: -0.04,
          gx: 0.02,
          gz: 0.04,
        },
        'io',
      ],
      [1.06, { hy: -0.04, tp: 3, dp: -18, ry: 1.47 }, 'in2'],
      [1.32, { hy: 0, tp: -4, dp: -22, ry: 1.49 }, 'io'],
      [2.15, { dp: -6 }, 'io'],
      [2.52, { dp: -6 }, 'lin'],
      [2.9, { hy: -0.02, hz: -0.03, hp: 9, tp: 26, dp: 26, la: 4, lr: 0.26, ly: 1.52, lw: -70, lp: 20, le: 0.4 }, 'io'],
      [3.02, { dp: 27 }, 'lin'],
      [3.4, { hy: 0, hz: 0, hp: -1, tp: -3, dp: -5 }, 'io'],
    ],
    fn: (o, e) => {
      const k = clamp01(1 - e.at / 1.1),
        a = Math.sin(e.at * 9.5);
      o[CH.tr] += a * 3.4 * k;
      o[CH.la] += a * 9 * k;
      o[CH.ly] += Math.cos(e.at * 8.1) * 0.03 * k;
    },
  },
  // on top of the fallen king: the staff to the sky, then a blessing for him too
  peak: {
    snap: 16,
    seq: [
      [0.16, { hy: -0.16, tp: 10, ra: -40, rr: 0.36, ry: 1.3, rp: -70, l2: 0 }, 'out'],
      [
        0.5,
        {
          hw: -8,
          tw: -10,
          hy: 0.03,
          hp: -4,
          tp: -13,
          tr: 4,
          dw: 6,
          dp: -24,
          ra: -44,
          rr: 0.36,
          ry: 2.24,
          rw: 0,
          rp: -84,
          re: 0.35,
          l2: 0,
          la: 80,
          lr: 0.6,
          ly: 1.7,
          lw: 86,
          lp: 42,
          le: 0.3,
          fz: -0.06,
          gz: 0.1,
        },
        'back',
      ],
      [1.25, { ry: 2.29, ly: 1.76 }, 'io'],
      [
        1.75,
        {
          hp: 2,
          tp: 4,
          tr: 0,
          dw: 2,
          dp: 14,
          ra: -66,
          rr: 0.42,
          ry: 1.49,
          rp: -89,
          re: 0.1,
          la: 20,
          lr: 0.46,
          ly: 1.62,
          lw: 0,
          lp: 70,
          le: 0.4,
        },
        'io',
      ],
      [2.3, { dp: 4, tp: 0 }, 'io'],
    ],
  },
  brilliant: {
    w: [[1, { ...AIM, hy: -0.4, ry: 1.24, fz: -0.44, gz: 0.3, tp: 10 }, 'out']],
    a: [
      [0.04, { rr: 0.22, rp: 6, hz: -0.06 }, 'out'],
      [1, {}, 'lin'],
    ],
    r: [[1, {}, 'io']],
    fn: (o, e) => {
      if (e.phase === 'active') {
        o[CH.rp] += Math.sin(e.at * 73) * 1.6;
        o[CH.rr] += Math.sin(e.at * 91) * 0.008;
        o[CH.tp] += Math.sin(e.at * 61) * 0.8;
      }
    },
  },
});

// ------------------------------------------------------------------------------------------------------------ QUEEN (her own metres: shoulders at 1.75). x1 fan open, x2 blades leave her back for the star around her, x3 their distance, x4 how fast they circle
const qIdle = full({
  hy: -0.02,
  hw: -16,
  hp: 1,
  tw: 10,
  tp: 1,
  dw: 6,
  dp: -3,
  ra: -72,
  rr: 0.41,
  ry: 1.12,
  rw: -22,
  rp: -36,
  re: 0.25,
  la: 64,
  lr: 0.39,
  ly: 1.09,
  lw: 30,
  lp: -40,
  le: 0.25,
  fz: -0.12,
  fw: -30,
  gx: 0.01,
  gz: 0.11,
  gw: 4,
  x1: 0.82,
  x3: 1.2,
});
const qRun = full({
  hy: -0.05,
  hp: 17,
  tp: 9,
  dp: -18,
  ra: -118,
  rr: 0.42,
  ry: 1.18,
  rw: -158,
  rp: -6,
  re: 0.3,
  la: 118,
  lr: 0.42,
  ly: 1.18,
  lw: 158,
  lp: -6,
  le: 0.3,
  x1: 0.22,
  x3: 1.2,
});
const PIR = {
  hy: 0.07,
  hz: 0,
  hp: -2,
  hw: 0,
  tw: 0,
  tp: -7,
  tr: 0,
  dw: 0,
  dp: -10,
  ra: -88,
  rr: 0.62,
  ry: 1.5,
  rw: -92,
  rp: 7,
  re: 0.35,
  la: 88,
  lr: 0.62,
  ly: 1.5,
  lw: 92,
  lp: 7,
  le: 0.35,
  air: 1,
  fx: -0.075,
  fy: 0.02,
  fz: -0.01,
  fw: 0,
  gx: -0.02,
  gy: 0.46,
  gz: 0.16,
  gw: 30,
  x1: 1.0,
};
const PIC = {
  hy: -0.16,
  hp: 6,
  tp: 12,
  dp: 8,
  ra: 20,
  rr: 0.38,
  ry: 1.46,
  rw: 58,
  rp: 34,
  re: 0.5,
  la: -20,
  lr: 0.35,
  ly: 1.4,
  lw: -58,
  lp: 34,
  le: 0.5,
  air: 1,
  fx: 0,
  fy: 0,
  fz: -0.1,
  gx: 0,
  gy: 0,
  gz: 0.12,
  gw: 0,
  x1: 0.4,
};
// she leans like a top, always towards the same side of the room; the arms trail a little behind the turn
function pirouette(o, e, A) {
  const s = (e.mv?.dir || 1) * (e.phase === 'active' && e.pt > 0.56 ? -1 : 1);
  if (e.phase === 'windup') {
    const k = Math.max(0, Math.min(1, (e.pt - 0.62) / 0.3));
    o[CH.hw] -= s * 44 * k;
    o[CH.tw] -= s * 26 * k;
    o[CH.dw] += s * 50 * k;
    return;
  }
  if (e.phase !== 'active' || !A) return;
  const u = e.pt,
    k = u < 0.5 ? Math.min(1, u * 14) * Math.min(1, (0.5 - u) * 16) : u < 0.6 ? 0 : Math.min(1, (u - 0.6) * 12) * Math.min(1, (1 - u) * 14),
    y = A.ry;
  o[CH.tp] += Math.cos(y) * 8 * k;
  o[CH.tr] += Math.sin(y) * 8 * k;
  o[CH.hp] += Math.cos(y) * 3 * k;
  o[CH.hr] += Math.sin(y) * 3 * k;
  o[CH.rw] += s * 14 * k;
  o[CH.lw] += s * 14 * k;
  o[CH.ra] += s * 6 * k;
  o[CH.la] += s * 6 * k;
  o[CH.hy] += Math.sin(e.at * 9) * 0.012 * k;
}
const Qc = clips({
  light1: {
    snap: 34,
    w: [
      [
        1,
        {
          hw: -26,
          hy: -0.05,
          tw: -44,
          tp: 2,
          tr: 5,
          dw: 10,
          ra: -118,
          rr: 0.44,
          ry: 1.54,
          rw: -142,
          rp: 26,
          re: 0.7,
          la: 50,
          lr: 0.4,
          ly: 1.24,
          lw: 60,
          lp: 8,
          fz: -0.2,
          gz: 0.18,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        { hw: 4, hz: 0.07, tw: 10, tp: 10, ra: -18, rr: 0.6, ry: 1.42, rw: -4, rp: 2, re: 0.4, la: 92, lr: 0.44, lw: 130, gz: 0.32 },
        'in2',
      ],
      [
        1,
        { hw: 28, hz: 0.1, hy: -0.09, tw: 44, tp: 14, tr: -6, dw: -10, ra: 50, rr: 0.48, ry: 1.18, rw: 104, rp: -14, la: 112, lw: 150 },
        'lin',
      ],
    ],
    r: [
      [0.3, { hw: 31, tw: 50, ra: 60, rw: 122 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  light2: {
    snap: 34,
    w: [
      [
        1,
        {
          hw: 24,
          hy: -0.06,
          tw: 44,
          tp: 4,
          tr: -5,
          dw: -10,
          la: 118,
          lr: 0.44,
          ly: 1.54,
          lw: 142,
          lp: 26,
          le: 0.7,
          ra: -30,
          rr: 0.4,
          ry: 1.24,
          rw: -40,
          rp: 8,
          fz: -0.04,
          gz: 0.24,
        },
        'out',
      ],
    ],
    a: [
      [
        0.5,
        { hw: -4, hz: 0.07, tw: -10, tp: 10, la: 18, lr: 0.6, ly: 1.42, lw: 4, lp: 2, le: 0.4, ra: -92, rr: 0.44, rw: -130, fz: 0.2 },
        'in2',
      ],
      [
        1,
        { hw: -28, hz: 0.1, hy: -0.09, tw: -44, tp: 14, tr: 6, dw: 10, la: -50, lr: 0.48, ly: 1.18, lw: -104, lp: -14, ra: -112, rw: -150 },
        'lin',
      ],
    ],
    r: [
      [0.3, { hw: -31, tw: -50, la: -60, lw: -122 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // the blades leave her back and go round once
  light3: {
    snap: 40,
    w: [
      [
        1,
        {
          hw: -38,
          hy: -0.12,
          tw: -56,
          tp: 6,
          dw: 14,
          ra: -100,
          rr: 0.4,
          ry: 1.36,
          rw: -120,
          rp: 0,
          la: 20,
          lr: 0.4,
          ly: 1.34,
          lw: -60,
          lp: 0,
          x1: 1,
          x2: 0.4,
          x3: 1.0,
          x4: 1,
        },
        'out',
      ],
    ],
    a: [
      [
        1,
        {
          hw: 40,
          hy: -0.06,
          tw: 56,
          tp: 4,
          dw: -10,
          ra: -86,
          rr: 0.62,
          ry: 1.4,
          rw: -84,
          rp: 4,
          la: 86,
          lr: 0.62,
          ly: 1.4,
          lw: 84,
          lp: 4,
          x2: 1,
          x3: 2.2,
          x4: 1,
        },
        'in2',
      ],
    ],
    r: [
      [0.35, { x2: 1, x3: 2.0, x4: 0.8 }, 'lin'],
      [0.7, { x2: 0.3, x3: 1.2, x4: 0.4 }, 'io'],
      [1, {}, 'io'],
    ],
  },
  // both points through him
  light4: {
    w: [
      [
        1,
        {
          hw: -12,
          hy: -0.13,
          hz: -0.08,
          hp: 6,
          tw: -6,
          tp: 6,
          dp: -4,
          ra: -138,
          rr: 0.4,
          ry: 1.34,
          rw: 4,
          rp: 0,
          re: 0.7,
          la: 138,
          lr: 0.4,
          ly: 1.34,
          lw: -4,
          lp: 0,
          le: 0.7,
          fz: -0.3,
          gz: 0.22,
          x1: 1,
        },
        'out',
      ],
    ],
    a: [
      [
        0.6,
        {
          hw: 0,
          hy: -0.18,
          hz: 0.24,
          hp: 16,
          tw: 0,
          tp: 22,
          dp: -14,
          ra: -12,
          rr: 0.66,
          ry: 1.44,
          rw: 3,
          rp: -2,
          re: 0.4,
          la: 12,
          lr: 0.66,
          ly: 1.44,
          lw: -3,
          lp: -2,
          le: 0.4,
          fz: -0.52,
          gz: 0.46,
          x1: 0.1,
        },
        'out2',
      ],
      [1, { hz: 0.27 }, 'lin'],
    ],
    r: [
      [0.35, { hz: 0.24 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // the length of the board in one breath
  line: {
    snap: 44,
    w: [
      [
        1,
        {
          hy: -0.26,
          hz: -0.08,
          hp: 10,
          hw: -50,
          tw: -34,
          tp: 6,
          dw: 62,
          dp: -2,
          ra: -130,
          rr: 0.42,
          ry: 1.32,
          rw: -3,
          rp: 0,
          re: 0.7,
          la: 18,
          lr: 0.52,
          ly: 1.42,
          lw: -56,
          lp: 14,
          le: 0.2,
          fz: -0.36,
          gz: 0.26,
          x1: 0,
        },
        'out',
      ],
    ],
    a: [
      [
        0.3,
        {
          hy: -0.15,
          hz: 0.22,
          hp: 34,
          hw: 6,
          tw: 26,
          tp: 16,
          dw: 0,
          dp: -34,
          ra: -6,
          rr: 0.68,
          ry: 1.46,
          rw: 0,
          rp: 0,
          la: 146,
          lr: 0.52,
          ly: 1.42,
          lw: 176,
          lp: 6,
          fz: -0.7,
          fy: 0.1,
          gz: 0.42,
          x1: 0,
        },
        'out',
      ],
      [1, {}, 'lin'],
    ],
    r: [
      [0.4, { hy: -0.2, hz: 0.12, hp: 16, dp: -12, fz: -0.4, fy: 0, x1: 0.4 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  // eight blades rise from her back, stand around her as a star, and fly
  fan: {
    w: [
      [
        0.3,
        {
          hw: 0,
          hy: -0.1,
          tw: 0,
          tp: 10,
          dp: 14,
          ra: 12,
          rr: 0.4,
          ry: 1.4,
          rw: 58,
          rp: 40,
          re: 0.5,
          la: -12,
          lr: 0.36,
          ly: 1.36,
          lw: -58,
          lp: 40,
          le: 0.5,
          x1: 1.25,
        },
        'out',
      ],
      [
        0.75,
        {
          hy: 0.03,
          tp: -12,
          dp: -18,
          ra: -46,
          rr: 0.44,
          ry: 2.12,
          rw: -40,
          rp: 62,
          re: 1,
          la: 46,
          lr: 0.44,
          ly: 2.12,
          lw: 40,
          lp: 62,
          le: 1,
          x2: 1,
          x3: 1.15,
          x4: 0.0,
        },
        'io',
      ],
      [1, { x3: 0.9, hy: 0.05, tp: -15 }, 'io'],
    ],
    a: [
      [
        1,
        {
          hy: -0.16,
          hp: 6,
          tp: 16,
          dp: -10,
          ra: -84,
          rr: 0.66,
          ry: 1.16,
          rw: -84,
          rp: -16,
          la: 84,
          lr: 0.66,
          ly: 1.16,
          lw: 84,
          lp: -16,
          x3: 8.5,
        },
        'out2',
      ],
    ],
    r: [
      [0.22, { x3: 11, x2: 1 }, 'out'],
      [0.62, { x3: 1.3, x2: 1 }, 'io'],
      [1, {}, 'io'],
    ],
  },
  // all lines at once: her blades stand around her, one at the root of every line, and she turns on the point of one shoe, both sabres out.
  // Half way she catches herself, everything holds its breath, and she turns back the other way
  rays: {
    snap: 30,
    w: [
      [
        0.34,
        {
          hw: 0,
          hy: -0.22,
          hp: 8,
          tw: 0,
          tp: 14,
          dp: 16,
          ra: 24,
          rr: 0.37,
          ry: 1.44,
          rw: 60,
          rp: 46,
          re: 0.5,
          la: -24,
          lr: 0.34,
          ly: 1.38,
          lw: -60,
          lp: 46,
          le: 0.5,
          fz: -0.06,
          gz: 0.06,
          x1: 1.25,
          x2: 0,
          x3: 1.0,
        },
        'io',
      ],
      [0.8, { hy: -0.1, tp: 8, dp: 4, x2: 1, x3: 1.4 }, 'io'],
      [1, { hy: -0.2, tp: 14, dp: 6, x3: 2.6 }, 'io'],
    ],
    a: [
      [0.035, { ...PIR, x2: 1, x3: 2.6 }, 'out'],
      [0.47, { ry: 1.6, ly: 1.6 }, 'lin'],
      [0.53, { ...PIC, x2: 1, x3: 2.3 }, 'io'],
      [0.595, { x3: 2.2 }, 'lin'],
      [0.63, { ...PIR, x2: 1, x3: 2.6 }, 'out'],
      [0.95, { ry: 1.6, ly: 1.6 }, 'lin'],
      [1, { ...PIC, hy: -0.18, x2: 1, x3: 2.0 }, 'io'],
    ],
    r: [
      [0.5, { x2: 0.6, x3: 1.4 }, 'io'],
      [1, {}, 'io'],
    ],
    fn: pirouette,
  },
  // come here
  beckon: {
    w: [
      [
        0.5,
        {
          hw: -20,
          tw: -14,
          tp: -4,
          dw: 24,
          dp: -8,
          ra: -96,
          rr: 0.44,
          ry: 1.1,
          rw: -110,
          rp: -30,
          la: 8,
          lr: 0.56,
          ly: 1.6,
          lw: 0,
          lp: 26,
          le: 0.3,
          x1: 1.2,
        },
        'out',
      ],
      [1, { lr: 0.48, lp: 74 }, 'io'],
    ],
    a: [[1, { lr: 0.36, lp: 96, x1: 0.2 }, 'out']],
    r: [[1, {}, 'io']],
  },
  dash: {
    snap: 44,
    a: [
      [
        0.25,
        {
          hy: -0.16,
          hp: 28,
          tp: 14,
          dp: -26,
          ra: -112,
          rr: 0.44,
          ry: 1.2,
          rw: -165,
          rp: 0,
          la: 112,
          lr: 0.44,
          ly: 1.2,
          lw: 165,
          lp: 0,
          fz: -0.34,
          gz: 0.34,
          x1: 0,
        },
        'out',
      ],
      [1, { hy: -0.08, hp: 16, tp: 8, dp: -14 }, 'io'],
    ],
    fn: dashLean,
  },
  // she sees you: back on the hind foot, both blades crossed above her, the fan flies open
  brace: {
    snap: 32,
    seq: [
      [0.05, { dp: -10, x1: 0.3 }, 'out'],
      [
        0.2,
        {
          hy: -0.12,
          hz: -0.13,
          hw: 8,
          hp: -5,
          tw: 0,
          tp: -12,
          dw: 0,
          dp: -22,
          ra: -30,
          rr: 0.4,
          ry: 2.06,
          rw: 54,
          rp: 54,
          re: 0.8,
          la: 30,
          lr: 0.36,
          ly: 2.02,
          lw: -54,
          lp: 54,
          le: 0.8,
          fz: -0.4,
          gz: 0.16,
          x1: 1,
        },
        'out',
      ],
      [0.42, { hz: -0.15, ry: 2.09, ly: 2.05 }, 'lin'],
      [0.57, { hy: -0.24, hp: 2, tp: 0, dp: 6, ry: 1.94, ly: 1.9, rp: 44, lp: 44 }, 'in2'],
    ],
  },
  guard: {
    loop: [[0, { hy: -0.08, tp: 6, ra: -12, rr: 0.5, ry: 1.46, rw: 46, rp: 38, la: 12, lr: 0.46, ly: 1.42, lw: -46, lp: 38, x1: 1 }]],
  },
  hurt: {
    snap: 34,
    loop: [
      [
        0,
        {
          hy: -0.06,
          hz: -0.08,
          hp: -5,
          tp: -11,
          dp: -10,
          dr: 8,
          ra: -96,
          rr: 0.52,
          ry: 1.3,
          rw: -120,
          rp: -10,
          la: 92,
          lr: 0.52,
          ly: 1.36,
          lw: 110,
          lp: 10,
          x1: 1.3,
        },
      ],
    ],
  },
  stagger: {
    loop: [
      [
        0,
        {
          hy: -0.52,
          hw: -8,
          hp: 10,
          tw: 0,
          tp: 20,
          tr: 4,
          dp: 30,
          dr: 8,
          ra: -34,
          rr: 0.42,
          ry: 1.02,
          rw: 0,
          rp: -50,
          la: 58,
          lr: 0.4,
          ly: 0.8,
          lw: 60,
          lp: -44,
          fz: -0.44,
          gz: 0.18,
          x1: -0.55,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 4.8);
      o[CH.tp] += s * 2.2;
      o[CH.dp] += s * 3;
      o[CH.dr] += Math.sin(e.at * 3.1) * 4;
      o[CH.x1] += s * 0.05;
    },
  },
  enter: {
    w: [
      [
        1,
        {
          hy: -0.42,
          hp: 18,
          tp: 20,
          dp: -18,
          ra: -120,
          rr: 0.44,
          ry: 1.0,
          rw: -160,
          rp: -10,
          la: 120,
          lr: 0.44,
          ly: 1.0,
          lw: 160,
          lp: -10,
          fz: -0.34,
          gz: 0.24,
          x1: 0,
        },
        'out',
      ],
    ],
    a: [
      [
        0.4,
        {
          hy: 0.04,
          hp: 4,
          tp: -8,
          dp: -14,
          air: 1,
          fy: 0.42,
          fz: -0.1,
          gy: 0.2,
          gz: 0.16,
          ra: -40,
          rr: 0.36,
          ry: 2.1,
          rw: -40,
          rp: 60,
          la: 40,
          lr: 0.36,
          ly: 2.1,
          lw: 40,
          lp: 60,
          re: 1,
          le: 1,
          x1: 1.2,
        },
        'out',
      ],
      [
        1,
        {
          hy: -0.34,
          hp: 18,
          tp: 26,
          dp: -18,
          ra: -30,
          rr: 0.62,
          ry: 0.96,
          rw: -10,
          rp: -24,
          la: 30,
          lr: 0.62,
          ly: 0.96,
          lw: 10,
          lp: -24,
          air: 0,
          fy: 0,
          gy: 0,
          fz: -0.4,
          gz: 0.4,
        },
        'in2',
      ],
    ],
    r: [
      [0.4, { hy: -0.3 }, 'out'],
      [1, {}, 'io'],
    ],
  },
  turn: {
    snap: 26,
    seq: [
      [
        0.13,
        {
          hy: 0,
          hw: 0,
          hz: 0,
          hx: 0,
          tw: 0,
          hp: 0,
          tp: -2,
          hr: 0,
          tr: 0,
          dw: 0,
          dr: 0,
          dp: 2,
          ra: -22,
          rr: 0.28,
          ry: 1.34,
          rw: 0,
          rp: 88,
          re: 0.1,
          l2: 0,
          la: 22,
          lr: 0.28,
          ly: 1.34,
          lw: 0,
          lp: 88,
          le: 0.1,
          x1: 0,
          fx: -0.06,
          fz: 0,
          fw: 0,
          fy: 0,
          gx: -0.06,
          gz: 0,
          gw: 0,
          gy: 0,
          air: 1,
        },
        'out',
      ],
      [0.32, { dp: -4 }, 'lin'],
    ],
  },
  // two cuts make the ×, the rest is a flick of the wrist. Then a fencer's salute, and her fan opens
  win: {
    snap: 20,
    note: [0.27, 0.7, 1.5],
    seq: [
      [
        0.2,
        {
          hw: -18,
          hy: -0.08,
          hz: 0.04,
          tw: -30,
          tp: 4,
          tr: 4,
          dw: 14,
          dp: 14,
          ra: -70,
          rr: 0.46,
          ry: 1.72,
          rw: -60,
          rp: 40,
          re: 0.7,
          la: 108,
          lr: 0.48,
          ly: 1.24,
          lw: 140,
          lp: -6,
          le: 0.2,
          fz: -0.24,
          gz: 0.22,
          x1: 0.4,
        },
        'out',
      ],
      [
        0.34,
        { hw: 12, hy: -0.18, hz: 0.1, tw: 26, tp: 22, tr: -4, dw: -10, dp: 12, ra: 14, rr: 0.58, ry: 0.98, rw: 30, rp: -40, re: 0.3 },
        'in2',
      ],
      [0.42, { hw: 16, tw: 34, ra: 34, rr: 0.46, ry: 1.4, rw: 58, rp: 20, re: 0.5 }, 'io'],
      [0.54, { hw: -12, tw: -22, ra: -52, rr: 0.58, ry: 0.96, rw: -34, rp: -42 }, 'in2'],
      [0.72, { hw: 0, hy: -0.1, tw: 8, tp: 14, ra: -14, rr: 0.62, ry: 1.1, rw: 14, rp: -30 }, 'io'],
      [
        1.06,
        {
          hy: 0.02,
          hz: 0,
          hw: -14,
          tw: 4,
          tp: -5,
          tr: 0,
          dw: 6,
          dp: -7,
          ra: -6,
          rr: 0.34,
          ry: 1.52,
          rw: 0,
          rp: 87,
          re: 0.4,
          la: 92,
          lr: 0.5,
          ly: 1.2,
          lw: 110,
          lp: -28,
          fz: -0.1,
          gz: 0.08,
          x1: 0.2,
        },
        'io',
      ],
      [1.3, { hy: 0.02 }, 'lin'],
      [1.62, { ra: -70, rr: 0.5, ry: 1.26, rw: -60, rp: -31, x1: 1.2, hy: 0.0 }, 'io'],
    ],
  },
  truce: {
    snap: 12,
    seq: [
      [
        0.28,
        {
          hy: -0.12,
          hp: 6,
          tp: 6,
          dp: -10,
          ra: -76,
          rr: 0.54,
          ry: 1.3,
          rw: -76,
          rp: -6,
          la: 76,
          lr: 0.54,
          ly: 1.3,
          lw: 76,
          lp: -6,
          fx: 0.08,
          fz: -0.1,
          gx: 0.08,
          gz: 0.12,
          x1: 0.5,
        },
        'out',
      ],
      [
        0.95,
        {
          hw: -6,
          hy: 0.0,
          hz: 0,
          hp: 0,
          tw: 4,
          tp: -4,
          tr: 0,
          dw: 2,
          dp: -22,
          ra: -74,
          rr: 0.42,
          ry: 1.06,
          rw: -20,
          rp: -62,
          re: 0.2,
          la: 74,
          lr: 0.42,
          ly: 1.06,
          lw: 20,
          lp: -62,
          le: 0.2,
          fx: 0,
          fz: -0.06,
          gx: 0,
          gz: 0.06,
          x1: 0.8,
        },
        'io',
      ],
      [2.15, { dp: -6 }, 'io'],
      [2.5, { dp: -6 }, 'lin'],
      [
        2.9,
        {
          hy: -0.16,
          hz: -0.05,
          hp: 5,
          tp: 18,
          dp: 22,
          ra: -78,
          rr: 0.6,
          ry: 1.1,
          rw: -78,
          rp: -20,
          la: 78,
          lr: 0.6,
          ly: 1.1,
          lw: 78,
          lp: -20,
          fz: -0.34,
          fx: -0.06,
          gz: 0.08,
          x1: 1.2,
        },
        'io',
      ],
      [3.04, { dp: 23 }, 'lin'],
      [
        3.44,
        {
          hy: 0,
          hz: 0,
          hp: 0,
          tp: -4,
          dp: -5,
          ra: -74,
          rr: 0.44,
          ry: 1.06,
          rw: -24,
          rp: -56,
          la: 74,
          lr: 0.44,
          ly: 1.06,
          lw: 24,
          lp: -56,
          fz: -0.06,
          fx: 0,
          x1: 0.8,
        },
        'io',
      ],
    ],
    fn: (o, e) => {
      const k = clamp01(1 - e.at / 1.1),
        a = Math.sin(e.at * 9.5);
      o[CH.tr] += a * 3.4 * k;
      o[CH.la] += a * 9 * k;
      o[CH.ly] += Math.cos(e.at * 8.1) * 0.03 * k;
    },
  },
  // on top of the fallen king: both blades crossed against the sky, the fan as wide as it goes
  peak: {
    snap: 16,
    seq: [
      [0.16, { hy: -0.14, tp: 10, ra: -60, rr: 0.46, ry: 1.1, la: 60, lr: 0.46, ly: 1.1, x1: 0.2 }, 'out'],
      [
        0.5,
        {
          hw: 0,
          hy: 0.03,
          hp: -2,
          tw: 0,
          tp: -10,
          dw: 0,
          dp: -14,
          ra: -22,
          rr: 0.36,
          ry: 2.08,
          rw: 26,
          rp: 66,
          re: 0.9,
          la: 22,
          lr: 0.36,
          ly: 2.08,
          lw: -26,
          lp: 66,
          le: 0.9,
          fz: -0.1,
          gz: 0.08,
          x1: 1.3,
        },
        'back',
      ],
      [1.25, { ry: 2.12, ly: 2.12 }, 'io'],
      [
        1.7,
        {
          tp: -4,
          dp: -8,
          ra: -72,
          rr: 0.54,
          ry: 1.24,
          rw: -70,
          rp: -32,
          re: 0.3,
          la: 72,
          lr: 0.54,
          ly: 1.24,
          lw: 70,
          lp: -32,
          le: 0.3,
          x1: 1.15,
        },
        'io',
      ],
    ],
  },
  brilliant: {
    w: [
      [
        1,
        {
          hy: -0.2,
          hp: 10,
          tw: 0,
          hw: 0,
          tp: 8,
          dp: -8,
          ra: -128,
          rr: 0.42,
          ry: 1.3,
          rw: -40,
          rp: 10,
          la: 128,
          lr: 0.42,
          ly: 1.3,
          lw: 40,
          lp: 10,
          x1: 1.2,
          x2: 1,
          x3: 1.2,
          x4: 0.3,
        },
        'out',
      ],
    ],
    a: [
      [0.05, { hy: -0.12, hp: 26, tp: 16, dp: -26, ra: -14, rr: 0.66, ry: 1.44, rw: 0, rp: 0, x4: 1, x3: 1.7 }, 'out'],
      [1, {}, 'lin'],
    ],
    r: [[1, {}, 'io']],
  },
});
const _f = new Float32Array(16);
function queenParts(A, ent, dt, p) {
  const { id, P, Q, off } = A,
    c = id.chest,
    st = A.qf || (A.qf = { spin: 0, lag: 0, v: 0, b: Array.from({ length: 8 }, () => 0) });
  st.spin = p[CH.x4] > 0.02 ? st.spin + dt * p[CH.x4] * 24 : p[CH.x2] < 0.02 ? 0 : st.spin;
  if (p[CH.x2] > 0.5 && p[CH.x4] < 0.02) st.spin = damp(st.spin, (Math.round(st.spin / (Math.PI / 4)) * Math.PI) / 4, 12, dt);
  const cy = Math.cos(A.ry),
    sy = Math.sin(A.ry),
    sw = Math.max(-0.5, Math.min(0.5, -(cy * A.vx - sy * A.vz) * 0.05)),
    back = Math.max(-0.2, Math.min(0.6, -(sy * A.vx + cy * A.vz) * 0.055));
  st.v += ((sw - st.lag) * 90 - st.v * 11) * dt;
  st.lag += st.v * dt;
  const open = 0.16 + p[CH.x1] * 1.22,
    x2 = p[CH.x2];
  let R = p[CH.x3],
    n = 8,
    y0 = st.spin;
  const ray = ent.R,
    m = ent.mv;
  if (ray || (m && m.name === 'rays')) {
    n = (ray ? ray.n : m.n) || 8;
    y0 = (ray ? ray.yaw : ent.rayYaw || 0) - A.ry;
    const r0 = (m?.r0 || 2.5) / A.scale + 0.3;
    R = 1 + ((R - 1) / 1.6) * (r0 - 1);
  }
  for (let i = 0; i < 8; i++) {
    const b = id['fan' + i],
      B = b * 3,
      k = (i - 3.5) / 3.5,
      br = Math.sin(A.t * 1.9 + i * 0.5) * 0.02;
    qaxis(_f, 0, 1, 0, 0, 0.42 + 0.1 * (1 - k * k) + back * 0.6 + br);
    qaxis(_f, 4, 0, 0, 1, -k * open + st.lag * (1 - 0.3 * Math.abs(k)));
    qmul(_f, 8, _f, 0, _f, 4);
    qmul(Q, b * 4, Q, c * 4, _f, 8);
    qrot(P, B, Q, c * 4, off[B], off[B + 1], off[B + 2] + (i & 1 ? 0.01 : 0.0) + 0.0015 * i, P[c * 3], P[c * 3 + 1], P[c * 3 + 2]);
    if (x2 > 0.001 && i < n) {
      let e = Math.max(0, Math.min(1, x2 * 1.5 - (i % 4) * 0.12));
      e = e * e * (3 - 2 * e);
      const a = (i * Math.PI * 2) / n + y0,
        dx = -Math.sin(a),
        dz = -Math.cos(a),
        r = R - 0.42;
      qbasis(_f, 12, -dz, 0, dx, dx, 0, dz, 0, 1, 0);
      const up = Math.sin(e * Math.PI) * 0.5;
      P[B] += (dx * r + P[id.hips * 3] - P[B]) * e;
      P[B + 1] += (1.18 + Math.sin(A.t * 5 + i) * 0.02 - P[B + 1]) * e + up;
      P[B + 2] += (dz * r + P[id.hips * 3 + 2] - P[B + 2]) * e;
      qslerp(Q, b * 4, Q, b * 4, _f, 12, e);
    }
  }
}

// ------------------------------------------------------------------------------------------------------------ KING (his own metres: shoulders at 2.26, the sword reaches 2.3 in front of the hand). He takes his time
const kIdle = full({
  hy: -0.02,
  hw: -6,
  hp: 2,
  tw: 4,
  tp: 4,
  dp: 16,
  ra: -66,
  rr: 0.92,
  ry: 2.18,
  rw: 0,
  rp: -88,
  re: 0.55,
  la: 74,
  lr: 0.52,
  ly: 1.52,
  lw: 40,
  lp: -44,
  le: 0.45,
  fx: 0.06,
  fz: -0.06,
  fw: -14,
  gx: 0.06,
  gz: 0.1,
  gw: 12,
});
const kSit = full({
  hy: -0.47,
  hz: -0.3,
  hw: 0,
  hp: -5,
  tw: -4,
  tp: 5,
  tr: 5,
  dw: 4,
  dp: 12,
  dr: 12,
  ra: -62,
  rr: 1.04,
  ry: 2.12,
  rw: 0,
  rp: -88,
  re: 0.5,
  la: 19,
  lr: 0.46,
  ly: 2.02,
  lw: -30,
  lp: 84,
  le: 0.0,
  fx: 0.04,
  fz: 0.42,
  fw: -10,
  gx: 0.1,
  gz: 0.26,
  gw: 16,
});
const kEnd = full({ hy: 0.02, ra: -88, rr: 0.62, ry: 1.12, rw: -90, rp: -60, la: 88, lr: 0.62, ly: 1.12, lw: 90, lp: -60, dp: -4 });
const TWO = { l2: 1, ld: -0.32, le: 0.3 };
// four tons come down: he gives way in the time that takes, however short the pause is (on his march it lasts 0.12 s, and it was a jerk of 1.4 m in one picture)
const down = (o, e, A) => {
  if (e.phase !== 'recover') {
    A.lands = e.at;
    return;
  }
  const s = e.at - (A.lands ?? e.at),
    k = s < 0.11 ? 1 - (1 - s / 0.11) ** 2 : 1 - span(s, 0.17, 0.46);
  o[CH.hy] -= 0.17 * k;
  o[CH.hp] += 4 * k;
  o[CH.tp] += 12 * k;
  o[CH.dp] -= 4 * k;
  o[CH.ry] -= 0.38 * k;
  o[CH.ra] += 12 * k;
};
const Kc = clips({
  // the lane in front of him: up behind the head, down flat
  slam: {
    snap: 14,
    w: [
      [0.42, { hw: 0, tw: -8, hy: -0.05, tp: 6, dp: 18, ra: -16, rr: 0.8, ry: 2.12, rw: 4, rp: 34, re: 0.4, ...TWO }, 'io'],
      [
        0.86,
        {
          hy: 0.05,
          hz: -0.14,
          hp: -9,
          tw: 0,
          tp: -18,
          dp: 20,
          ra: -5,
          rr: 0.38,
          ry: 2.92,
          rw: 0,
          rp: 126,
          re: 0.9,
          le: 0.9,
          fz: -0.24,
          gz: 0.2,
        },
        'io',
      ],
      [1, { rp: 132, tp: -21, hy: 0.07 }, 'lin'],
    ],
    a: [
      [0.5, { hy: -0.06, hz: 0.08, hp: 8, tp: 12, dp: 0, rr: 1.02, ry: 2.4, rp: 46, gz: 0.4 }, 'in2'],
      [
        1,
        { hy: -0.36, hz: 0.22, hp: 22, tp: 40, dp: -26, ra: -4, rr: 1.18, ry: 1.12, rp: -25, re: 0.4, le: 0.4, fz: -0.42, gz: 0.52 },
        'lin',
      ],
    ],
    r: [
      [0.52, { hy: -0.34, tp: 38 }, 'lin'],
      [0.7, { hy: -0.22, tp: 26, rp: -10, ry: 1.4 }, 'io'],
      [1, {}, 'io'],
    ],
  },
  sweep: {
    snap: 14,
    w: [
      [0.45, { hw: -6, tw: -16, tp: 4, hy: -0.04, ra: -70, rr: 1.0, ry: 2.02, rw: -50, rp: 10, re: 0.6, ...TWO, ld: -0.3 }, 'io'],
      [
        1,
        { hw: -26, hy: -0.18, tw: -62, tp: 10, tr: 5, dw: 26, dp: 14, ra: -124, rr: 1.06, ry: 1.4, rw: -152, rp: -10, fz: -0.4, gz: 0.34 },
        'io',
      ],
    ],
    a: [
      [0.5, { hw: 0, hz: 0.1, tw: 0, tp: 24, dw: 0, ra: -20, rr: 1.2, ry: 1.18, rw: -22, rp: -25, re: 0.4 }, 'in2'],
      [1, { hw: 28, hz: 0.12, hy: -0.22, tw: 62, tp: 20, tr: -5, dw: -22, ra: 64, rr: 1.08, ry: 1.26, rw: 116, rp: -20 }, 'lin'],
    ],
    r: [
      [0.3, { hw: 31, tw: 68, ra: 72, rw: 134 }, 'out'],
      [0.45, {}, 'lin'],
      [1, {}, 'io'],
    ],
  },
  sweepL: {
    snap: 14,
    w: [
      [
        1,
        {
          hw: 28,
          hy: -0.2,
          tw: 64,
          tp: 12,
          tr: -5,
          dw: -24,
          dp: 14,
          ra: 70,
          rr: 1.04,
          ry: 1.42,
          rw: 146,
          rp: -10,
          re: 0.5,
          ...TWO,
          ld: -0.3,
          fz: -0.1,
          gz: 0.46,
        },
        'io',
      ],
    ],
    a: [
      [0.5, { hw: 0, hz: 0.1, tw: 0, tp: 24, dw: 0, ra: -4, rr: 1.2, ry: 1.18, rw: 14, rp: -25 }, 'in2'],
      [1, { hw: -26, hz: 0.12, hy: -0.22, tw: -62, tp: 18, tr: 5, dw: 22, ra: -106, rr: 1.1, ry: 1.28, rw: -122, rp: -18 }, 'lin'],
    ],
    r: [
      [0.3, { hw: -29, tw: -66, ra: -114, rw: -138 }, 'out'],
      [0.45, {}, 'lin'],
      [1, {}, 'io'],
    ],
  },
  stomp: {
    snap: 14,
    w: [
      [
        0.8,
        {
          hw: 0,
          hx: -0.1,
          hy: 0.04,
          hp: -7,
          hr: -7,
          tp: 2,
          tr: -5,
          dp: 32,
          fx: 0.02,
          fz: 0.42,
          fy: 0.86,
          fw: 0,
          lock: 1,
          ra: -88,
          rr: 1.14,
          ry: 2.4,
          rw: -60,
          rp: -50,
          re: 0.6,
          la: 96,
          lr: 1.06,
          ly: 2.05,
          lw: 90,
          lp: 10,
          le: 0.5,
        },
        'io',
      ],
      [1, { fy: 0.94, hy: 0.06 }, 'out'],
    ],
    a: [[1, { hx: 0.05, hy: -0.26, hp: 10, hr: 4, tp: 24, dp: 22, fy: 0, fz: 0.36, ry: 2.0, ly: 1.6 }, 'in2']],
    r: [
      [0.35, { hy: -0.24 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // one square, six metres
  step: {
    snap: 14,
    w: [
      [
        0.7,
        {
          hw: 0,
          hx: -0.08,
          hy: -0.1,
          hp: -4,
          hr: -4,
          tp: 8,
          dp: 20,
          fz: 0.4,
          fy: 0.55,
          fw: 0,
          lock: 1,
          ra: -72,
          rr: 1.04,
          ry: 2.56,
          rw: -10,
          rp: -74,
          la: 84,
          lr: 0.98,
          ly: 1.8,
        },
        'io',
      ],
      [1, { hy: -0.16, hp: -10, fy: 0.78, fz: 0.56 }, 'io'],
    ],
    a: [
      [0.45, { hy: 0.02, hp: 12, tp: 8, air: 1, fy: 0.44, fz: 0.78, gy: 0.16, gz: -0.46 }, 'out'],
      [1, { hy: -0.2, hp: 14, tp: 14, fy: 0.02, fz: 0.42, gy: 0.02, gz: -0.3, dp: 6 }, 'in2'],
    ],
    r: [
      [0.02, { air: 0, fy: 0, gy: 0 }, 'lin'],
      [0.45, { hy: -0.12, hp: 8, tp: 8 }, 'io'],
      [1, {}, 'io'],
    ],
    fn: down,
  },
  // two squares at once (he castles, or half his floor is gone): the same stride, but it goes sideways, his chest and his face stay turned to the little one and the sword trails low behind him. This is how the second king comes in
  castles: {
    snap: 14,
    w: [
      [
        0.7,
        {
          hw: 0,
          hx: -0.08,
          hy: -0.1,
          hp: -4,
          hr: -4,
          tw: 0,
          tp: 6,
          dw: 0,
          dp: 14,
          fz: 0.4,
          fy: 0.55,
          fw: 0,
          lock: 1,
          ra: -72,
          rr: 0.92,
          ry: 1.62,
          rw: -92,
          rp: -16,
          ro: 0,
          re: 0.5,
          la: 66,
          lr: 0.98,
          ly: 1.66,
          lw: 50,
          lp: 0,
          le: 0.45,
        },
        'io',
      ],
      [1, { hy: -0.16, hp: -6, fy: 0.78, fz: 0.56, rw: -98 }, 'io'],
    ],
    a: [
      [0.45, { hy: 0.02, hp: 6, tp: 2, dp: 12, air: 1, fy: 0.44, fz: 0.78, gy: 0.16, gz: -0.46, ry: 1.8, rp: -24, ly: 1.95 }, 'out'],
      [1, { hy: -0.2, hp: 12, tp: 14, fy: 0.02, fz: 0.42, gy: 0.02, gz: -0.3, dp: 8, ry: 1.46, rp: -8, ly: 1.5 }, 'in2'],
    ],
    r: [
      [0.02, { air: 0, fy: 0, gy: 0 }, 'lin'],
      [0.45, { hy: -0.12, hp: 8, tp: 8 }, 'io'],
      [1, {}, 'io'],
    ],
    fn: down,
  },
  // you are not alone in this game
  command: {
    snap: 14,
    w: [
      [
        1,
        {
          hy: 0.05,
          hp: -5,
          tw: -10,
          tp: -9,
          dp: 8,
          ra: -36,
          rr: 0.7,
          ry: 2.9,
          rw: 0,
          rp: 86,
          re: 0.8,
          la: 12,
          lr: 1.06,
          ly: 2.24,
          lw: 0,
          lp: 2,
          le: 0.4,
        },
        'io',
      ],
    ],
    a: [[1, { hp: 4, tp: 12, tw: 8, dp: 12, ra: -18, rr: 1.1, ry: 2.3, rp: 0, la: 60, lr: 0.9, ly: 1.8 }, 'in2']],
    r: [
      [0.4, {}, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // his house comes down: he plants the sword, both hands on it, and looks up and round at what is falling. Then at the little one in front of him
  awe: {
    snap: 9,
    w: [
      [
        0.45,
        {
          hw: 0,
          hy: -0.03,
          hp: 2,
          tw: 0,
          tp: 6,
          tr: 0,
          dw: 0,
          dp: 14,
          dr: 0,
          ra: -20,
          rr: 0.72,
          ry: 2.4,
          rw: 0,
          rp: -86,
          re: 0.5,
          ...TWO,
          ld: -0.26,
          fx: 0.02,
          fz: -0.1,
          fw: -12,
          gx: 0.02,
          gz: 0.1,
          gw: 12,
        },
        'io',
      ],
      [1, { hy: 0.07, hp: -5, tp: -13, dp: -4, ra: -3, rr: 0.66, ry: 2.98, rp: -88, re: 0.8, le: 0.7 }, 'io'],
    ],
    a: [[1, { hy: -0.07, hp: 4, tp: 10, dp: 16, rr: 0.7, ry: 2.15, re: 0.35, le: 0.3 }, 'in2']],
    r: [
      [0.07, { hy: -0.09, tp: 12, dp: 18 }, 'out'],
      [0.17, { hy: 0.02, hp: -2, tp: -4, dp: -16, dw: 12 }, 'io'],
      [0.34, { hy: 0.03, hp: -4, tw: 14, tp: -9, dw: 50, dp: -30, dr: -8 }, 'io'],
      [0.43, { dw: 54, dp: -32 }, 'lin'],
      [0.6, { tw: -13, tp: -10, dw: -46, dp: -34, dr: 8 }, 'io'],
      [0.68, { dw: -50 }, 'lin'],
      [0.8, { hy: 0, hp: 1, tw: 0, tp: 7, dw: 0, dp: 24, dr: 0 }, 'io'],
      [0.87, { dp: 25 }, 'lin'],
      [1, {}, 'io'],
    ],
  },
  // check
  kneel: {
    snap: 9,
    loop: [
      [
        0,
        {
          hy: -0.66,
          hz: 0.04,
          hw: -8,
          hp: 10,
          tw: 0,
          tp: 24,
          tr: 4,
          dp: 26,
          dr: 8,
          ra: -30,
          rr: 0.8,
          ry: 2.17,
          rw: 0,
          rp: -88,
          re: 0.7,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
      ],
    ],
    fn: (o, e) => {
      const s = Math.sin(e.at * 3.1);
      o[CH.tp] += s * 2.2;
      o[CH.hy] += s * 0.012;
      o[CH.dp] += s * 3;
    },
  },
  // he offers a draw (palm.js moves the right arm, the fingers and the sword on the floor). Exhausted; he lays the sword down at his right; he bends down to you
  offer: {
    snap: 9,
    w: [
      [
        0.12,
        {
          hy: -0.66,
          hz: 0.04,
          hw: -8,
          hp: 12,
          tw: 0,
          tp: 26,
          tr: 4,
          dw: 0,
          dp: 34,
          dr: 6,
          ra: -30,
          rr: 0.8,
          ry: 2.17,
          rw: 0,
          rp: -88,
          re: 0.7,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
        'io',
      ],
      [
        0.4,
        {
          hy: -0.7,
          hw: -14,
          hp: 22,
          tw: -16,
          tp: 36,
          tr: 9,
          dw: -34,
          dp: 40,
          dr: 0,
          ra: -62,
          rr: 0.98,
          ry: 0.1,
          rw: -24,
          rp: 0,
          ro: 90,
          re: 0.15,
        },
        'io',
      ],
      [0.47, { dw: -30 }, 'lin'],
      [0.66, { hw: -2, hp: 14, tw: 6, tp: 26, tr: 0, dw: 4, dp: 24 }, 'io'],
      [0.9, { hy: -0.72, hz: 0.06, hw: 8, hp: 24, tw: 20, tp: 34, tr: 3, dw: -20, dp: 40, dr: 5 }, 'io'],
      [1, { dp: 38 }, 'lin'],
    ],
    loop: [
      [
        0,
        {
          hy: -0.72,
          hz: 0.06,
          hw: 8,
          hp: 24,
          tw: 20,
          tp: 34,
          tr: 3,
          dw: -20,
          dp: 38,
          dr: 5,
          ra: -62,
          rr: 0.98,
          ry: 0.1,
          rw: -24,
          rp: 0,
          ro: 90,
          re: 0.15,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
      ],
    ],
    fn: (o, e) => {
      if (e.phase !== 'loop') return;
      const s = Math.sin(e.at * 1.5);
      o[CH.tp] += s * 1.2;
      o[CH.hy] += s * 0.008;
      o[CH.dr] += Math.sin(e.at * 0.7) * 3;
    },
  },
  // you stand in it: he straightens up and lifts you to his face. He nods
  offerTake: {
    snap: 9,
    a: [
      [
        0,
        {
          hy: -0.72,
          hz: 0.06,
          hw: 8,
          hp: 24,
          tw: 20,
          tp: 34,
          tr: 3,
          dw: -20,
          dp: 40,
          dr: 5,
          ra: -62,
          rr: 0.98,
          ry: 0.1,
          rw: -24,
          rp: 0,
          ro: 90,
          re: 0.15,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
      ],
      [0.2, { dp: 44 }, 'io'],
      [0.7, { hy: -0.66, hz: -0.04, hw: 2, hp: 3, tw: 4, tp: 9, tr: 0, dw: 10, dp: 17, dr: 0 }, 'io'],
      [0.76, { dp: 15, dr: -3 }, 'io'],
      [0.84, { dp: 31, tp: 13 }, 'io'],
      [0.94, { dp: 16, tp: 9 }, 'io'],
      [1, { dp: 16 }, 'lin'],
    ],
    loop: [
      [
        0,
        {
          hy: -0.66,
          hz: -0.04,
          hw: 2,
          hp: 3,
          tw: 4,
          tp: 9,
          tr: 0,
          dw: 10,
          dp: 16,
          dr: -3,
          ra: -62,
          rr: 0.98,
          ry: 0.1,
          rw: -24,
          rp: 0,
          ro: 90,
          re: 0.15,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
      ],
    ],
    fn: (o, e) => {
      if (e.phase !== 'loop') return;
      o[CH.tp] += Math.sin(e.at * 1.5) * 0.9;
    },
  },
  // struck: as you wish
  offerNo: {
    snap: 16,
    a: [
      [
        0,
        {
          hy: -0.72,
          hz: 0.06,
          hw: 8,
          hp: 24,
          tw: 20,
          tp: 34,
          tr: 3,
          dw: -20,
          dp: 38,
          dr: 5,
          ra: -62,
          rr: 0.98,
          ry: 0.1,
          rw: -24,
          rp: 0,
          ro: 90,
          re: 0.15,
          la: 40,
          lr: 0.74,
          ly: 1.02,
          lw: 20,
          lp: -50,
          fz: -0.62,
          fy: 0.02,
          gz: 0.4,
          lock: 1,
        },
      ],
      [0.2, { hy: -0.6, hz: -0.1, hw: 0, hp: 2, tw: -10, tp: 0, dw: -22, dp: 18, dr: -6 }, 'out'],
      [0.4, { dw: -26, dp: 26 }, 'io'],
      [0.72, { hy: -0.66, hz: 0.02, hw: -12, hp: 18, tw: -16, tp: 32, tr: 8, dw: 6, dp: 6 }, 'io'],
      [
        1,
        {
          hy: -0.1,
          hz: 0,
          hw: -6,
          hp: 0,
          tw: 0,
          tp: 2,
          tr: 0,
          dw: 0,
          dp: 14,
          ra: -58,
          rr: 0.94,
          ry: 2.05,
          rw: 0,
          rp: -80,
          ro: 0,
          fz: -0.1,
          fy: 0,
          gz: 0.14,
        },
        'io',
      ],
    ],
  },
  win: {
    loop: [[0, { hy: 0, hp: -4, tp: -8, dp: -4 }]],
    fn: (o, e) => {
      const s = Math.abs(Math.sin(e.at * 7));
      o[CH.tp] += s * 4;
      o[CH.hy] -= s * 0.02;
    },
  },
});
// HE PICKS YOU UP (grip.js moves the left arm, the hand and you). He bends down as far as he has to: k = how far away, a = to which side, w = how much of it
const span = (t, a, b) => {
  t = clamp01((t - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function lunge(o, e, A, w) {
  const T = e.reach;
  if (!T || w <= 0) return;
  const p = A.root.position,
    c = Math.cos(A.ry),
    s = Math.sin(A.ry),
    dx = T.x - p.x,
    dz = T.z - p.z,
    X = (c * dx - s * dz) / A.scale,
    Z = -(s * dx + c * dz) / A.scale,
    k = clamp01((Math.hypot(X, Z) - 1.05) / 1.0),
    a = -Math.atan2(X, Math.max(0.2, Z)) * 57.3;
  o[CH.hz] += w * (0.1 + 0.32 * k);
  o[CH.hy] -= w * (0.2 + 0.26 * k);
  o[CH.hp] += w * (8 + 14 * k);
  o[CH.tp] += w * (16 + 20 * k);
  o[CH.hw] += w * a * 0.45;
  o[CH.tw] += w * (a * 0.45 - 18 - 10 * k);
  o[CH.dw] += w * a * 0.9;
  o[CH.gz] += w * (0.22 + 0.36 * k);
  o[CH.fz] -= w * (0.12 + 0.16 * k);
}
Object.assign(
  Kc,
  clips({
    grab: {
      snap: 12,
      w: [
        [
          0.3,
          {
            hy: 0.05,
            hz: -0.06,
            hp: -4,
            hw: 4,
            tw: 16,
            tp: -8,
            tr: -4,
            dw: 0,
            dp: 26,
            dr: 0,
            ra: -66,
            rr: 0.92,
            ry: 2.18,
            rw: 0,
            rp: -88,
            re: 0.55,
            la: 40,
            lr: 0.7,
            ly: 2.3,
            lw: 20,
            lp: -30,
          },
          'io',
        ],
        [0.72, { hy: 0, hz: 0, hp: 2, tw: 0, tp: 8, tr: 0, dp: 40 }, 'io'],
        [1, { hy: 0.03, hp: 0, tp: 4, dp: 42 }, 'io'],
      ],
      a: [[1, { hy: -0.06, hp: 6, tp: 14, dp: 46 }, 'in2']],
      r: [
        [0.2, { hy: -0.08, dp: 48 }, 'out'],
        [0.5, { hy: 0, hz: 0, hp: 2, tp: 12, tw: 8, dw: 22, dp: 34, dr: 7 }, 'io'],
        [0.62, { dr: -7, dp: 37 }, 'io'],
        [0.73, { dr: 5, dp: 32 }, 'io'],
        [1, {}, 'io'],
      ], // (empty)
      fn: (o, e, A) =>
        lunge(
          o,
          e,
          A,
          e.phase === 'windup' ? 0.55 * span(e.pt, 0.2, 0.7) : e.phase === 'active' ? 0.55 + 0.45 * e.pt * e.pt : 1 - span(e.pt, 0.18, 0.5),
        ),
    },
    // up to his face: he looks at you from the left, from the right. Then he draws back, and you fly
    hold: {
      snap: 12,
      w: [
        [
          0,
          {
            hy: -0.06,
            hp: 6,
            hw: 0,
            tw: 0,
            tp: 14,
            tr: 0,
            dw: 0,
            dp: 46,
            dr: 0,
            ra: -66,
            rr: 0.92,
            ry: 2.18,
            rw: 0,
            rp: -88,
            re: 0.55,
            la: 40,
            lr: 0.7,
            ly: 2.3,
            lw: 20,
            lp: -30,
            fx: 0.04,
            fz: -0.06,
            gx: 0.04,
            gz: 0.1,
          },
        ],
        [0.43, { hy: 0.03, hz: -0.04, hw: -4, hp: -2, tw: -6, tp: 0, dp: 10 }, 'io'],
        [0.55, { tp: 7, dp: 11, dr: 16 }, 'io'],
        [0.65, { dr: 14 }, 'lin'],
        [0.72, { dr: -5, tp: 5 }, 'io'],
        [0.89, { hw: 4, hz: -0.1, tw: 34, tp: -8, tr: -6, dw: -6, dr: 0, dp: 12, fz: 0.06, gz: -0.06 }, 'io'],
        [1, { hw: -14, hz: 0.16, hy: -0.08, tw: -32, tp: 16, tr: 0, dw: 0, dp: 8, fz: -0.22, gz: 0.36 }, 'in2'],
      ],
      a: [
        [0.3, { hw: -22, hz: 0.24, hy: -0.16, tw: -52, tp: 26, tr: 5, dw: 4, dp: 2 }, 'out'],
        [1, { hy: -0.1, hz: 0.14, tp: 16, tw: -40, tr: 0 }, 'io'],
      ],
      r: [
        [0.25, { tw: -30, tp: 10 }, 'io'],
        [1, {}, 'io'],
      ],
      fn: (o, e, A) => {
        if (e.phase === 'windup') lunge(o, e, A, 1 - span(e.grab ? e.grab.t : e.pt * 1.45, 0.06, 0.58));
        const j = A.hand6?.jolt || 0;
        o[CH.dp] -= 15 * j;
        o[CH.dr] += 9 * j;
        o[CH.tp] -= 6 * j;
        o[CH.hz] -= 0.03 * j;
      },
    },
  }),
);
// THE BLOW THAT ONLY HE HAS (royal.js moves the cloak, the blade in the stone and the crown). Four moves of the old one, the castled one and the last one
const groping = [
  [
    0.15,
    {
      hw: 0,
      hy: -0.22,
      hz: -0.07,
      hp: -7,
      tw: 0,
      tp: -9,
      tr: 0,
      dw: 0,
      dp: -12,
      dr: 9,
      ra: -48,
      rr: 1.06,
      ry: 1.86,
      rw: -24,
      rp: -34,
      re: 0.4,
      la: 62,
      lr: 0.92,
      ly: 2.0,
      lw: 60,
      lp: 10,
      le: 0.4,
      fz: -0.26,
      gz: 0.12,
    },
    'out',
  ],
  [
    0.36,
    { hy: -0.13, hz: 0.02, hp: 4, tp: 9, dp: 10, dr: -4, ra: -58, rr: 1.0, ry: 1.72, rp: -50, la: 12, lr: 1.22, ly: 2.02, lw: 10, lp: 14 },
    'io',
  ],
  [0.5, { dw: 28, la: 30, ly: 2.06 }, 'io'],
  [0.62, { dw: -24, la: 2 }, 'io'],
];
const pushesUp = [
  [
    1.6,
    {
      hw: -4,
      hy: -0.12,
      hz: 0,
      tw: 4,
      tp: 12,
      tr: 0,
      dw: 0,
      dp: 14,
      dr: 4,
      ra: -56,
      rr: 0.96,
      ry: 1.9,
      rw: -8,
      rp: -72,
      re: 0.5,
      la: 30,
      lr: 0.34,
      ly: 2.72,
      lw: 0,
      lp: 0,
      le: 0.8,
      fx: 0.06,
      fz: -0.1,
      fw: -14,
      gx: 0.06,
      gz: 0.12,
      gw: 12,
    },
    'io',
  ],
  [1.74, { hy: -0.1 }, 'lin'],
  [1.92, { hy: 0, tp: -2, dp: -16, dr: -5, ly: 3.02 }, 'back'],
  [2.04, { dp: 6, dw: 26, la: 50, lr: 0.5, ly: 2.5 }, 'io'],
  [2.18, { dw: -20 }, 'io'],
  [2.32, {}, 'io'],
];
Object.assign(
  Kc,
  clips({
    // I seal my move: he lifts the lantern before his face, looks at you over it, bends down, and the cloak goes round it
    seal: {
      snap: 12,
      w: [
        [
          0.32,
          {
            hy: -0.05,
            hz: 0.02,
            hw: -4,
            hp: 3,
            tw: 4,
            tp: 8,
            tr: 2,
            dw: 2,
            dp: 6,
            dr: 7,
            la: 8,
            lr: 0.74,
            ly: 2.6,
            lw: 60,
            lp: 6,
            le: 0.45,
          },
          'io',
        ],
        [0.42, { dp: 10, dr: 4 }, 'lin'],
        [
          0.86,
          {
            hy: -0.3,
            hz: 0.06,
            hp: 15,
            tw: -10,
            tp: 38,
            tr: 4,
            dw: -4,
            dp: 40,
            dr: -4,
            la: 16,
            lr: 0.46,
            ly: 1.74,
            lw: 56,
            lp: 0,
            le: 0.12,
            fx: 0.08,
            fz: -0.16,
            gx: 0.1,
            gz: 0.24,
          },
          'io',
        ],
        [1, { hy: -0.33, tp: 42, ly: 1.68, la: 20 }, 'out'],
      ],
      a: [[1, { hy: -0.36, hw: -8, tw: -20, tp: 44, tr: 7, dp: 44, la: 24, lr: 0.42, ly: 1.62, lw: 60 }, 'in2']],
      r: [
        [0.3, { hy: -0.32, tw: -14, tp: 38, dp: 8, dw: 6 }, 'io'],
        [1, {}, 'io'],
      ],
    },
    // the skewer: right hand far behind the hip, the left one on the blade shows it the way, like a cue. Then his whole weight behind the point
    skewer: {
      snap: 12,
      w: [
        [
          0.36,
          {
            hw: -22,
            hy: -0.16,
            hz: -0.04,
            hp: 4,
            tw: -30,
            tp: 10,
            tr: 3,
            dw: 20,
            dp: 12,
            ra: -92,
            rr: 0.8,
            ry: 1.52,
            rw: -4,
            rp: -12,
            re: 0.45,
            l2: 1,
            ld: 0.4,
            le: 0.25,
            la: 10,
            lr: 0.9,
            ly: 1.4,
            fx: 0.06,
            fz: -0.3,
            fw: -34,
            gx: 0.04,
            gz: 0.3,
            gw: 0,
          },
          'io',
        ],
        [
          0.84,
          {
            hw: -34,
            hy: -0.33,
            hz: -0.18,
            hp: 5,
            tw: -46,
            tp: 14,
            tr: 6,
            dw: 34,
            dp: 10,
            ra: -122,
            rr: 0.72,
            ry: 1.24,
            rw: 0,
            rp: -9,
            re: 0.35,
            ld: 0.62,
            fz: -0.56,
            gz: 0.42,
          },
          'io',
        ],
        [1, { hz: -0.23, hy: -0.36, ra: -128, rr: 0.78, tw: -50 }, 'out'],
      ],
      a: [
        [
          0.5,
          {
            hw: 4,
            hy: -0.4,
            hz: 0.28,
            hp: 18,
            tw: 14,
            tp: 24,
            tr: 0,
            dw: 0,
            dp: -2,
            ra: -12,
            rr: 1.06,
            ry: 1.16,
            rw: 0,
            rp: -15,
            re: 0.25,
            ld: -0.3,
            le: 0.3,
            fz: -0.62,
            gz: 0.62,
          },
          'in2',
        ],
        [1, { hw: 10, hz: 0.36, hy: -0.44, hp: 14, tp: 24, tw: 26, ra: -5, rr: 1.24, ry: 1.035, rp: -14, gz: 0.78, fz: -0.66 }, 'out'],
      ],
      r: [
        [0.1, { hz: 0.39, tp: 26 }, 'out'],
        [0.34, { hz: 0.35, tp: 23 }, 'lin'],
        [0.6, { hz: 0.12, hy: -0.22, hp: 8, tp: 14, rr: 0.98, ry: 1.4, rp: -24, gz: 0.36, fz: -0.34 }, 'io'],
        [1, {}, 'io'],
      ],
    },
    // it is NOT stuck. He runs into the stop; tries it with one hand; with two; looks whether anybody has seen it; and then with everything he has
    // (written for a hilt that is 1.45 in front of him and 1.03 high; thrust() below puts the whole man where it really is. In all of it both arms reach it: solved, not guessed)
    stuck: {
      snap: 16,
      seq: [
        [
          0.07,
          {
            hw: 10,
            hy: -0.4,
            hz: 0.32,
            hp: 14,
            tw: 22,
            tp: 27,
            tr: 0,
            dw: 0,
            dp: 4,
            dr: 0,
            ra: -5,
            rr: 1.24,
            ry: 1.035,
            rw: 0,
            rp: -14,
            re: 0.3,
            l2: 0,
            ld: -0.3,
            la: 60,
            lr: 0.8,
            ly: 1.5,
            lw: 40,
            lp: 10,
            le: 0.4,
            fx: 0.05,
            fz: -0.62,
            fw: -30,
            gx: 0.06,
            gz: 0.78,
            gw: 4,
          },
          'out',
        ],
        [0.26, { hz: 0.32, hp: 3, tw: 20, tp: 12, hy: -0.27, dp: 16, dr: 6 }, 'io'],
        [0.32, { dr: 8 }, 'lin'],
        [0.46, { hw: 16, hy: -0.28, hz: 0.5, hp: -12, tw: 34, tp: -6, dp: 4, dr: 0, fz: 0.1 }, 'out'],
        [0.6, { hw: 4, hy: -0.32, hz: 0.57, hp: 4, tw: 4, tp: 16, l2: 1, la: 20, dp: 16, fz: 0.55, gz: 1.1 }, 'io'],
        [0.7, { hz: 0.58 }, 'lin'],
        [0.91, { hz: 0.84, hp: -22, tp: -12, tw: 2, hy: -0.4, dp: -12, fz: 0.8, gz: 1.42 }, 'out2'],
        [1.06, { hz: 0.845, hp: -24, tp: -13 }, 'lin'],
        [1.22, { hz: 0.62, hp: 1, tp: 12, hy: -0.28, tw: 4, dw: 30, dp: 8, dr: 7 }, 'io'],
        [1.42, { dw: 34, dr: 9, dp: 10 }, 'lin'],
        [1.54, { hz: 0.543, hp: 6, tp: 18, hy: -0.34, dw: 0, dr: 0, dp: 14 }, 'io'],
        [1.81, { hz: 0.88, hp: -28, tp: -14, hy: -0.42, dp: -20 }, 'out2'],
        [1.94, { hz: 0.93, hp: -14, tp: -4, hy: -0.36 }, 'io'],
        [2.04, { hz: 0.875, hp: -26, tp: -13, hy: -0.4, dr: -8 }, 'out2'],
        [2.13, { hz: 0.93, hp: -15, tp: -5, hy: -0.36 }, 'io'],
        [2.26, { hz: 0.89, hp: -32, tp: -17, hy: -0.46, dr: 8 }, 'out2'],
        [2.4, { hz: 0.885, hp: -31, tp: -16, dr: 0 }, 'io'],
      ],
      fn: (o, e) => {
        const t = e.at;
        if ((t > 0.8 && t < 1.12) || t > 1.68) {
          o[CH.tp] += Math.sin(t * 61) * 0.7;
          o[CH.dr] += Math.sin(t * 47) * 1.3;
        }
        if (t > 2.4) {
          const u = Math.sin((t - 2.4) * 11);
          o[CH.hz] += 0.04 * u * u;
          o[CH.hp] += 9 * u * u;
          o[CH.tp] += 5 * u * u;
        }
      },
    },
    // ...one more time with everything he has, and there it is. The sword flies up, he flies back
    unstick: {
      snap: 22,
      w: [
        [
          0.55,
          {
            hw: 6,
            hy: -0.44,
            hz: 0.9,
            hp: -34,
            tw: 4,
            tp: -18,
            tr: 0,
            dw: 0,
            dp: -20,
            dr: 0,
            ra: -5,
            rr: 1.12,
            ry: 1.035,
            rw: 0,
            rp: -14,
            re: 0.3,
            l2: 1,
            ld: -0.3,
            la: 20,
            lr: 0.9,
            ly: 1.4,
            le: 0.3,
            fx: 0.05,
            fz: 0.8,
            gx: 0.06,
            gz: 1.42,
          },
          'out',
        ],
        [1, { hz: 0.91, hp: -36, tp: -20, dr: 7 }, 'lin'],
      ],
      a: [
        [
          1,
          {
            hy: -0.14,
            hz: 0.42,
            hp: -24,
            tw: 10,
            tp: -24,
            dp: -24,
            dr: 0,
            ra: -24,
            rr: 0.92,
            ry: 2.34,
            rw: -8,
            rp: 44,
            re: 0.5,
            l2: 0.3,
            la: 74,
            lr: 1.0,
            ly: 2.1,
            lw: 70,
            lp: 20,
            le: 0.5,
            fz: 0.2,
            fy: 0.05,
            gz: 0.8,
            gy: 0.14,
          },
          'out2',
        ],
      ],
      r: [
        [
          0.26,
          { hy: -0.24, hz: -0.1, hp: -8, tp: -10, ry: 2.52, rp: 64, l2: 0, la: 96, ly: 2.3, fz: -0.62, fy: 0, gz: -0.05, gy: 0.1 },
          'io',
        ],
        [0.5, { hy: -0.26, hz: 0, hp: 8, tp: 14, dp: 8, ra: -50, ry: 1.9, rp: 10, la: 80, ly: 1.8, gz: 0.14, gy: 0 }, 'io'],
        [0.62, { dw: 16, dp: 4 }, 'io'],
        [1, {}, 'io'],
      ],
    },
    // the crown: he takes it off by its rim, holds it up into the light and looks at it; a turn away from you, flat, like a stone over water
    crown: {
      snap: 12,
      w: [
        [0.2, { hw: -3, tw: -2, tp: 4, tr: -3, dw: -4, dp: 12, dr: 9, la: 34, lr: 0.26, ly: 2.82, lw: 0, lp: 0, le: 0.75, x1: 0 }, 'io'],
        [0.27, { dr: 5, dp: 8, la: 32, lr: 0.32, ly: 2.96 }, 'io'],
        [
          0.46,
          {
            hy: 0.05,
            hw: 4,
            hp: -4,
            tw: 14,
            tp: -10,
            tr: 2,
            dw: 14,
            dp: -30,
            dr: -4,
            la: 30,
            lr: 0.62,
            ly: 3.18,
            lw: 16,
            lp: 16,
            le: 0.6,
            x1: 22,
          },
          'io',
        ],
        [0.62, { dp: -32, dr: -7, lw: 26, ly: 3.21, lp: 20 }, 'lin'],
        [
          0.9,
          {
            hy: -0.16,
            hw: -18,
            hp: 5,
            tw: -48,
            tp: 10,
            tr: 4,
            dw: 30,
            dp: 14,
            dr: 0,
            la: -52,
            lr: 0.66,
            ly: 1.84,
            lw: -74,
            lp: 0,
            le: 0.62,
            x1: 6,
            fx: 0.06,
            fz: -0.1,
            gx: 0.02,
            gz: 0.3,
          },
          'io',
        ],
        [1, { hw: -22, tw: -54, hy: -0.19, la: -60, lw: -84 }, 'out'],
      ],
      a: [
        [
          0.45,
          {
            hw: 8,
            hy: -0.18,
            hz: 0.1,
            hp: 8,
            tw: 16,
            tp: 14,
            tr: -2,
            dw: 0,
            dp: 8,
            la: 14,
            lr: 1.06,
            ly: 1.7,
            lw: 10,
            lp: 0,
            le: 0.2,
            x1: 4,
          },
          'in2',
        ],
        [1, { hw: 26, hz: 0.14, tw: 46, tp: 16, tr: -5, dw: -16, la: 84, lr: 1.06, ly: 1.8, lw: 86, lp: 8 }, 'out'],
      ],
      r: [
        [0.35, { hw: 28, tw: 50, la: 90 }, 'out'],
        [1, {}, 'io'],
      ],
    },
    // struck back, and down over his eyes (S1: he strikes once into the empty air). He gropes about, whirls round to the side where nobody is, the blade high over whoever stands in front of him; pushes it up, and looks for you
    hat: {
      snap: 13,
      seq: [
        ...groping,
        [
          0.8,
          {
            hw: 14,
            hy: -0.1,
            hz: -0.04,
            hp: -4,
            tw: 32,
            tp: -6,
            tr: -4,
            dw: -40,
            dp: 4,
            dr: 6,
            ra: 8,
            rr: 0.84,
            ry: 2.46,
            rw: 62,
            rp: 60,
            re: 0.8,
            la: 62,
            lr: 0.9,
            ly: 1.7,
            lw: 60,
            le: 0.3,
            fz: -0.2,
            gz: 0.22,
          },
          'io',
        ],
        [0.9, { hw: 10, tw: 34, ry: 2.5, rp: 66 }, 'lin'],
        [
          1.02,
          {
            hw: -40,
            hy: -0.2,
            tw: -50,
            tp: 12,
            tr: 8,
            dw: -20,
            ra: -72,
            rr: 1.14,
            ry: 1.8,
            rw: -84,
            rp: 0,
            re: 0.4,
            la: 40,
            fx: 0.24,
            fz: -0.44,
            fw: -70,
            gw: -34,
          },
          'in2',
        ],
        [1.14, { hw: -62, tw: -58, tp: 20, tr: 14, ra: -124, rr: 1.06, ry: 1.5, rw: -166, rp: -10, la: 14, lr: 1.0 }, 'out'],
        [1.34, { hw: -66, tw: -54, tp: 26, tr: 18, hz: -0.06, dw: -8, dp: 10, ra: -130, ry: 1.36 }, 'out'],
        ...pushesUp,
      ],
    },
    hatL: {
      snap: 13,
      seq: [
        ...groping,
        [
          0.8,
          {
            hw: -18,
            hy: -0.1,
            hz: -0.04,
            hp: -4,
            tw: -42,
            tp: -6,
            tr: 5,
            dw: 44,
            dp: 4,
            dr: -4,
            ra: -112,
            rr: 0.92,
            ry: 2.44,
            rw: -62,
            rp: 60,
            re: 0.8,
            la: 26,
            lr: 1.0,
            ly: 1.8,
            lw: 20,
            le: 0.3,
            fz: -0.2,
            gz: 0.22,
          },
          'io',
        ],
        [0.9, { hw: -20, tw: -44, ry: 2.48, rp: 66 }, 'lin'],
        [
          1.02,
          {
            hw: 38,
            hy: -0.2,
            tw: 46,
            tp: 12,
            tr: -8,
            dw: 20,
            ra: 34,
            rr: 1.1,
            ry: 1.8,
            rw: 84,
            rp: 0,
            re: 0.4,
            la: 100,
            lr: 0.8,
            ly: 1.5,
            gx: 0.2,
            gz: -0.34,
            gw: 66,
            fw: 34,
            fz: 0.1,
          },
          'in2',
        ],
        [1.14, { hw: 60, tw: 60, tp: 20, tr: -14, ra: 64, rr: 0.96, ry: 1.5, rw: 164, rp: -10, la: 128 }, 'out'],
        [1.34, { hw: 64, tw: 58, tp: 26, tr: -18, hz: -0.06, dw: 8, dp: 10, ry: 1.36 }, 'out'],
        ...pushesUp,
      ],
    },
    // it always comes back
    catch: {
      snap: 26,
      w: [[1, { hw: 10, hy: -0.02, tw: 22, tp: -6, dw: 6, dp: -14, la: 40, lr: 0.86, ly: 2.62, lw: 20, lp: 10, le: 0.4, x1: 0 }, 'out']],
      a: [[1, { hy: -0.06, tw: 26, la: 46, lr: 0.8, ly: 2.56 }, 'lin']],
      r: [
        [0.1, { hw: 12, hy: -0.07, tw: 34, tp: -2, la: 60, lr: 0.78, ly: 2.62, lw: 30 }, 'out'],
        [0.46, { hw: 0, hy: 0.02, tw: 0, tp: 2, tr: -3, dw: 0, dp: 6, dr: 7, la: 30, lr: 0.32, ly: 2.95, lw: 0, lp: 0, le: 0.7 }, 'io'],
        [0.56, { ly: 2.86, tp: 5, dp: 14, dr: 3 }, 'io'],
        [0.72, { ly: 2.6, lr: 0.5, la: 50, dp: 4, dr: -2 }, 'io'],
        [1, {}, 'io'],
      ],
    },
  }),
);
// ...and you, in his hand: z = how long the legs are, sh = shoulders, ar = arm, sx = half the shoulders. You struggle; one arm is free; you fly backwards through his hall
const hung = (z, sh, ar, sx, more = {}, hit = {}) => ({
  caught: {
    snap: 16,
    loop: [
      [
        0,
        {
          hx: 0,
          hy: 0,
          hz: 0,
          hw: 0,
          hp: 2,
          hr: 0,
          tw: 0,
          tp: -8,
          tr: 0,
          dw: 0,
          dp: -14,
          dr: 0,
          ra: -84,
          rr: sx + 0.48 * ar,
          ry: sh,
          rw: -66,
          rp: 32,
          re: 0.5,
          la: 84,
          lr: sx + 0.45 * ar,
          ly: sh - 0.04,
          lw: 80,
          lp: 8,
          le: 0.5,
          l2: 0,
          fx: 0.02,
          fz: 0,
          fy: 0.08 * z,
          gx: 0.02,
          gz: 0,
          gy: 0.08 * z,
          lock: 1,
          air: 1,
          ...more,
        },
      ],
    ],
    fn: (o, e) => struggle(o, e.at, z),
  },
  stab: {
    snap: 30,
    seq: [
      [
        0.045,
        {
          hx: 0,
          hy: 0,
          hz: 0,
          hp: 0,
          tw: -24,
          tp: -6,
          dw: 0,
          dp: -8,
          dr: 0,
          ra: -98,
          rr: sx + 0.25 * ar,
          ry: sh + 0.02,
          rw: -4,
          rp: 6,
          re: 0.8,
          la: 70,
          lr: sx + 0.5 * ar,
          ly: sh,
          lw: 70,
          lp: 0,
          l2: 0,
          fz: 0.1 * z,
          fy: 0.14 * z,
          gz: -0.16 * z,
          gy: 0.05 * z,
          lock: 1,
          air: 1,
          ...more,
          ...hit.back,
        },
        'out',
      ],
      [
        0.11,
        {
          tw: 32,
          tp: 14,
          ra: -1,
          rr: 0.9 * ar + sx * 0.65,
          ry: sh + 0.08,
          rw: 9,
          rp: 9,
          re: 0.6,
          la: 110,
          fz: -0.22 * z,
          gz: 0.2 * z,
          ...hit.go,
        },
        'out',
      ],
      [0.17, { tw: 34 }, 'lin'],
      [0.34, { tw: 0, tp: -8, ra: -84, rr: sx + 0.48 * ar, ry: sh, rw: -66, rp: 32, fz: 0, gz: 0 }, 'io'],
    ],
  },
  thrown: {
    snap: 26,
    a: [
      [
        0.18,
        {
          hx: 0,
          hy: 0,
          hz: 0,
          hw: 0,
          hp: -26,
          hr: 0,
          tw: 0,
          tp: 26,
          tr: 0,
          dw: 0,
          dp: 16,
          dr: 0,
          ra: -34,
          rr: 0.8 * ar + sx * 0.5,
          ry: sh + 0.1,
          rw: -20,
          rp: 44,
          re: 0.4,
          la: 34,
          lr: 0.8 * ar + sx * 0.5,
          ly: sh + 0.08,
          lw: 20,
          lp: 30,
          l2: 0,
          fx: 0.06,
          fz: 0.5 * z,
          fy: 0.42 * z,
          gx: 0.1,
          gz: 0.34 * z,
          gy: 0.3 * z,
          lock: 1,
          air: 1,
        },
        'out',
      ],
      [1, { hp: -64, tp: 14, dp: 34, ra: -58, la: 60, fz: 0.62 * z, fy: 0.72 * z, gz: 0.4 * z, gy: 0.62 * z }, 'lin'],
    ],
  },
});
function struggle(o, t, z) {
  const s = Math.sin(t * 11),
    c = Math.cos(t * 11),
    w = 0.75 + 0.45 * Math.exp(-t * 2);
  o[CH.fz] += 0.25 * z * s * w;
  o[CH.gz] -= 0.25 * z * s * w;
  o[CH.fy] += 0.1 * z * (1 + c) * w;
  o[CH.gy] += 0.1 * z * (1 - c) * w;
  o[CH.tw] += 13 * Math.sin(t * 6.1) * w;
  o[CH.tr] += 8 * Math.sin(t * 7.3 + 1) * w;
  o[CH.hr] += 6 * Math.sin(t * 5.2) * w;
  o[CH.ra] += 12 * Math.sin(t * 8.3) * w;
  o[CH.ry] += 0.05 * z * Math.sin(t * 9.1) * w;
  o[CH.la] += 12 * Math.sin(t * 7.7 + 2) * w;
  o[CH.ly] += 0.05 * z * Math.sin(t * 8.6 + 1) * w;
  o[CH.dw] += 9 * Math.sin(t * 3.1);
}
Object.assign(P, clips(hung(1, 1.285, 0.49, 0.235)));
Object.assign(N, clips(hung(1.16, 1.655, 0.69, 0.375, { rw: -120, rp: 20 })));
Object.assign(B, clips(hung(1.36, 1.685, 0.6, 0.262)));
Object.assign(R, clips(hung(1.1, 1.93, 1.07, 0.7, { rp: 10, lp: 10 })));
Object.assign(Qc, clips(hung(1.44, 1.755, 0.64, 0.215, { x1: 1.1 })));
const SITCH = 'hx hy hz hw hp hr fx fz fy fw gx gz gy gw lock air'.split(' ').map((k) => CH[k]);
function kingPose(A, o, ent, dt) {
  if (A.topT !== undefined) {
    const k = E.io(clamp01(A.topT / 0.42));
    for (let c = 0; c < NC; c++) o[c] += (kEnd[c] - o[c]) * k;
    return;
  }
  const want = ent.sit ? 1 : 0;
  A.sitK = A.sitK === undefined ? want : A.sitK + Math.max(-dt * 0.9, Math.min(dt * 0.9, want - A.sitK));
  if (A.sitK <= 0) return;
  const k = E.io(A.sitK),
    act = Kc[ent.action] && ent.action !== 'kneel',
    back = act ? (ent.phase === 'recover' ? span(ent.pt || 0, 0, 0.55) : 0) : 1;
  /* after a command his hand goes straight back under his chin (over the pose of a standing man it came too near his shoulder, and the elbow jumped) */ for (
    let c = 0;
    c < NC;
    c++
  )
    o[c] += (kSit[c] - o[c]) * k * (SITCH.includes(c) ? 1 : back);
  if (!act) {
    o[CH.dw] += Math.sin(A.t * 0.4) * 3 * k;
    o[CH.tp] += Math.sin(A.t * 1.4) * 0.8 * k;
  }
}
// He castles sideways: his feet go along the wall, his chest, his hands and his face stay turned to the little one, and after the landing it stays like that until his feet have turned, too
const ARMS = [CH.ra, CH.rw, CH.la, CH.lw];
function flank(A, o, ent, dt) {
  const on = ent.action === 'step' && !!ent.mv?.wide;
  if (!on && !(A.flankK > 0.005)) {
    A.flankA = A.flankK = A.flankD = 0;
    return;
  }
  let d = ((ent.aimYaw || 0) - (A.ryP ?? ent.yaw)) * 57.3;
  d -= 360 * Math.round(d / 360);
  if (on && ent.phase === 'windup' && ent.at < 0.05 && ent.dest)
    A.flank = Math.sin(ent.aimYaw - Math.atan2(ent.x - ent.dest[0], ent.z - ent.dest[1])) < 0 ? -1 : 1;
  if (d * (A.flank || 1) < -20 && (A.flankD || 0) < 3) A.flank = d < 0 ? -1 : 1;
  const s = A.flank || 1;
  if (d * s < -140) d += 360 * s;
  d = Math.max(0, Math.min(82, d * s));
  A.flankD = d = (A.flankD || 0) + Math.max(-300 * dt, Math.min(300 * dt, d - (A.flankD || 0))); // (a queen who dashes past him to his other side: he turns, he doesn't jump)
  A.flankK = damp(A.flankK || 0, on || (!ent.mv && !(ent.stag > 0) && !ent.sit && !A.dead && d > 6) ? 1 : 0, on ? 9 : 7, dt);
  d *= s * A.flankK;
  A.flankA = 0.94 * d;
  o[CH.hw] += 0.48 * d;
  o[CH.tw] += 0.46 * d;
  for (const c of ARMS) o[c] += 0.92 * d;
}
// what lies over every other pose of his: the lamp under the cloak (the left arm has only this to do, and he stays bent over it), the eyes that look for the crown
// HIS POINT IS WHERE THE FIGHT SAYS (ent.reach). The blade is 2.25 long and slopes down 14 degrees: that gives the place of the hilt. First the arm stretches or bends, and what is left the whole man
// goes forward or back. Right in front of his feet he has to stab down from above. While it is stuck he stands where he can hang on the hilt, however far away he thrust from
function thrust(A, o, ent, act) {
  const ph = ent.phase,
    t = ent.pt || 0,
    R = ent.reach,
    p = A.root.position;
  if (act === 'skewer' && ph === 'windup') {
    A.hilt = undefined;
    return;
  }
  const h = (A.hilt ||= [1.45, 1.035]);
  if (R) {
    const T = Math.hypot(R.x - p.x, R.z - p.z) / A.scale,
      F = Math.max(0.8, T - 2.183);
    h[0] = F;
    h[1] = 0.49 + Math.sqrt(Math.max(0.296, 5.0625 - (T - F) * (T - F)));
  }
  const k =
    act === 'stuck'
      ? 1
      : act === 'skewer'
        ? ph === 'active'
          ? t * t
          : 1 - E.io(clamp01((t - 0.34) / 0.41))
        : ph === 'windup'
          ? 1
          : ph === 'active'
            ? 1 - 0.35 * t
            : 0.65 * (1 - E.io(clamp01(t / 0.5)));
  if (k <= 0) return;
  const F = h[0],
    up = Math.max(0, h[1] - 1.035),
    b = (act === 'skewer' ? (F < 1.42 ? F - 1.42 : F > 2.0 ? F - 2.0 : 0) : F - 1.45) * k;
  o[CH.hz] += b;
  o[CH.fz] += b;
  o[CH.gz] += b;
  o[CH.tp] -= 14 * up * k;
  o[CH.hp] -= 6 * up * k;
  if (act === 'skewer') {
    o[CH.rr] += ((F - 0.6 * o[CH.hz]) / Math.max(0.5, Math.cos(o[CH.ra] / 57.3)) - o[CH.rr]) * k;
    /* (on the way forward the arm passes his side, where this cosine is 0: for one picture the hand flew out 8 metres) */ o[CH.ry] +=
      (h[1] - o[CH.ry]) * k;
    o[CH.rp] += (-57.3 * Math.asin(Math.min(1, (h[1] - 0.49) / 2.25)) - o[CH.rp]) * k;
  }
}
const kSeal = Object.entries({ la: 24, lr: 0.42, ly: 1.62, lw: 60, lp: 0, lo: 0, le: 0.12 }).map(([k, v]) => [CH[k], v]);
function royalPose(A, o, ent, dt) {
  if (A.topT !== undefined) return;
  const act = ent.action;
  if (act === 'skewer' || act === 'stuck' || act === 'unstick') thrust(A, o, ent, act);
  else A.hilt = undefined;
  const k = E.io(clamp01(A.hoodK || 0)) * (act === 'seal' && ent.phase !== 'recover' ? 0 : 1);
  if (k > 0) {
    for (const [c, v] of kSeal) o[c] += (v - o[c]) * k;
    o[CH.l2] *= 1 - k;
    const h = act === 'kneel' ? 0 : k;
    o[CH.hy] -= 0.1 * h;
    o[CH.tp] += 9 * h;
    o[CH.tr] += 3 * h;
  }
  const sh = A.singe ? shakes(A) : 0;
  if (sh > 0) {
    const t = A.singe.t;
    o[CH.dw] += Math.sin(t * 25) * 19 * sh;
    o[CH.dr] += Math.sin(t * 25 + 0.7) * 7 * sh;
    o[CH.dp] += 10 * sh;
  } // his beard is on fire
  const f = ent.crown,
    on = f && !(ent.stag > 0) && !A.dead;
  A.eyeK = damp(A.eyeK || 0, on ? 1 : 0, on ? 9 : 5, dt);
  if (on) {
    const p = A.root.position,
      c = Math.cos(A.ry),
      s = Math.sin(A.ry),
      dx = f.x - p.x,
      dz = f.z - p.z,
      X = c * dx - s * dz,
      Z = s * dx + c * dz;
    const w = Math.max(-78, Math.min(78, Math.atan2(-X, -Z) * 57.3));
    A.eyeW = damp(A.eyeW ?? w, w, 14, dt);
    A.eyeP = Math.max(-20, Math.min(46, Math.atan2(2.55 * A.scale - f.y, Math.hypot(dx, dz)) * 57.3));
  }
  const g = hatT(ent);
  if (g >= 0 && g < 0.8) {
    const t = g;
    o[CH.la] += Math.sin(t * 13) * 16 * E.io(clamp01((t - 0.2) / 0.15)) * (1 - E.io(clamp01((t - 0.6) / 0.15)));
  } // the free hand feels its way
  if (A.eyeK > 0.01) {
    o[CH.dw] += (A.eyeW - (A.look || 0) - o[CH.dw]) * A.eyeK;
    o[CH.dp] += (A.eyeP - o[CH.dp]) * A.eyeK;
  } else A.eyeW = undefined;
}
function kingParts(A, ent, dt, p) {
  A.hand5?.step(ent, dt);
  A.hand6?.step(ent, dt); // the open hand (palm.js), and the one that picks you up (grip.js)
  royal(A, ent, dt, p, CH); // the cloak round the lamp, the blade in the stone, the crown
  const { id, P, Q, bind, hid, lost } = A;
  if (A.gemN === undefined) {
    A.th = ent.sit && id.th0 !== undefined ? 1 : 0;
    A.gemN = -1;
    for (let i = 0; i < 6; i++) hid[id['th' + i]] = A.th ? 0 : 1;
  }
  if (A.cape) A.cape.off = A.th && !A.thGone;
  A.seat = A.th && A.sitK > 0.3;
  if (A.th) {
    for (let i = 0; i < 6; i++) {
      const b = id['th' + i];
      if (!lost[b]) {
        P.set(bind.subarray(b * 3, b * 3 + 3), b * 3);
        Q[b * 4] = Q[b * 4 + 1] = Q[b * 4 + 2] = 0;
        Q[b * 4 + 3] = 1;
      }
    }
    if (A.sitK < 0.62 && !A.thGone) {
      A.thGone = true;
      const D = A.ensureDebris();
      for (let i = 0; i < 6; i++) {
        const b = id['th' + i];
        D.free(b, 0, i ? -1 : 0, i ? 2.2 : 0.6);
        lost[b] = 1;
      }
      A.G.bus?.emit?.('actor', { t: 'throneBreaks', x: A.root.position.x, z: A.root.position.z, actor: A });
    }
  }
  const n = ent.boss ? Math.max(0, ent.boss.free) : 4;
  if (n !== A.gemN) {
    for (let i = 0; i < 4; i++) hid[id['gem' + i]] = i < n ? 0 : 1;
    if (A.gemN >= 0 && n < A.gemN) A.G.bus?.emit?.('actor', { t: 'gemOut', left: n, actor: A });
    A.gemN = n;
  }
}

// ------------------------------------------------------------------------------------------------------------ the list
export const KIND = {
  k: {
    idle: kIdle,
    run: kIdle,
    clips: Kc,
    blade: 2.25,
    post: (A, o, ent, dt) => {
      kingPose(A, o, ent, dt);
      flank(A, o, ent, dt);
      royalPose(A, o, ent, dt);
    },
    extra: kingParts,
    alias: { back: 'sweep', decree: 'command', stagger: 'kneel', death: 'kneel', guard: 'command' },
    radius: 0.75,
    stance: 0.235,
    vmax: 3,
    stride: [1.6, 2.6],
    bob: 0.02,
    swing: 0.3,
    stiff: 0.16,
    headFree: 0.8,
    slat: 0.45,
    lean: 0.1,
    reach: 0.96,
    stepDur: 2.4,
    boss: 2.75,
    cape: {
      w: 0.86,
      len: 2.12,
      cols: 13,
      rows: 15,
      at: [0, 2.4, 0.335],
      flare: 1.7,
      bone: 'chest',
      curve: 0.05,
      sag: 0.05,
      skirt: 0.4,
      carry: 0.55,
      head: 0.24,
      caps: [
        ['hips', 'chest', 0.36],
        ['legR', 'shinR', 0.17],
        ['legL', 'shinL', 0.17],
        ['shinR', 'footR', 0.15],
        ['shinL', 'footL', 0.15],
        ['armR', 'foreR', 0.16],
        ['armL', 'foreL', 0.16],
      ],
    },
  },
  q: {
    idle: qIdle,
    run: qRun,
    clips: Qc,
    extra: queenParts,
    alias: {
      cut1: 'light1',
      cut2: 'light2',
      spin: 'light3',
      heavy: 'line',
      riposte: 'light3',
      parry: 'guard',
      death: 'stagger',
      crash: 'stagger',
      block: 'guard',
    },
    radius: 0.6,
    stance: 0.095,
    vmax: 8,
    stride: [1.25, 3.5],
    bob: 0.035,
    swing: 0.5,
    stiff: 0.9,
    headFree: 0.92,
    boss: 1.4,
    scarf: { bone: 'chest', at: [0, 1.735, 0.01], rx: 0.15, rz: 0.125, th: 0.032, w: 0.105, len: 1.45 },
    cape: {
      w: 0.27,
      len: 1.5,
      cols: 9,
      rows: 13,
      at: [0, 1.635, 0.158],
      flare: 2.7,
      bone: 'chest',
      skirt: 0.2,
      curve: 0.055,
      sag: 0.03,
      carry: 0.36,
      caps: [
        ['hips', 'chest', 0.155],
        ['legR', 'shinR', 0.1],
        ['legL', 'shinL', 0.1],
        ['shinR', 'footR', 0.09],
        ['shinL', 'footL', 0.09],
        ['armR', 'foreR', 0.07],
        ['armL', 'foreL', 0.07],
      ],
    },
  },
  b: {
    idle: bIdle,
    run: bRun,
    clips: B,
    alias: {
      aim: 'shot',
      quick: 'shot',
      cross: 'volley',
      light1: 'shot',
      heavy: 'shot',
      riposte: 'shot',
      parry: 'guard',
      death: 'stagger',
      crash: 'stagger',
      block: 'guard',
    },
    radius: 0.5,
    stance: 0.105,
    vmax: 7,
    stride: [1.2, 3.2],
    bob: 0.035,
    swing: 0.45,
    stiff: 0.9,
    headFree: 0.92,
    scarf: { bone: 'chest', at: [0, 1.765, 0], rx: 0.185, rz: 0.175, th: 0.045, w: 0.12, len: 1.32 },
    cape: {
      w: 0.24,
      len: 0.98,
      cols: 6,
      rows: 10,
      at: [0, 1.625, 0.222],
      flare: 1.25,
      bone: 'chest',
      skirt: 0.25,
      curve: 0.02,
      caps: [
        ['hips', 'chest', 0.17],
        ['legR', 'shinR', 0.1],
        ['legL', 'shinL', 0.1],
        ['shinR', 'footR', 0.09],
        ['shinL', 'footL', 0.09],
        ['armR', 'foreR', 0.08],
        ['armL', 'foreL', 0.08],
      ],
    },
  },
  r: {
    idle: rIdle,
    run: rRun,
    clips: R,
    extra: rookParts,
    alias: {
      fist: 'light1',
      fist2: 'light2',
      riposte: 'light1',
      light3: 'slam',
      heavy: 'charge',
      parry: 'guard',
      death: 'stagger',
      block: 'guard',
      ladder: 'brilliant',
    },
    fists: true,
    radius: 1.0,
    stance: 0.265,
    vmax: 5,
    stride: [1.35, 2.7],
    bob: 0.05,
    swing: 1.25,
    stiff: 0.45,
    headFree: 0.9,
    lift: 0.62,
    slat: 0.6,
    lean: 0.7,
    reach: 0.84,
    boss: 1.75,
    scarf: { bone: 'chest', at: [0, 2.045, 0], rx: 0.43, rz: 0.425, th: 0.07, w: 0.19, len: 1.55 },
    cape: null,
  },
  n: {
    idle: nIdle,
    run: nRun,
    clips: N,
    alias: {
      riposte: 'light2',
      sweep: 'light1',
      sweep2: 'light2',
      rear: 'light3',
      tour: 'leap',
      parry: 'guard',
      death: 'stagger',
      crash: 'stagger',
      block: 'guard',
    },
    radius: 0.8,
    stance: 0.205,
    vmax: 8,
    stride: [1.5, 3.9],
    bob: 0.075,
    swing: 0.8,
    stiff: 0.7,
    headFree: 0.72,
    scarf: { bone: 'neck', at: [0, 1.74, -0.035], rx: 0.215, rz: 0.265, th: 0.055, w: 0.145, len: 1.42 },
    cape: {
      w: 0.5,
      len: 0.95,
      cols: 9,
      rows: 9,
      at: [0, 1.7, 0.175],
      flare: 1.35,
      bone: 'chest',
      skirt: 0.33,
      caps: [
        ['hips', 'chest', 0.23],
        ['legR', 'shinR', 0.14],
        ['legL', 'shinL', 0.14],
        ['shinR', 'footR', 0.11],
        ['shinL', 'footL', 0.11],
        ['armR', 'foreR', 0.1],
        ['armL', 'foreL', 0.1],
      ],
    },
  },
  p: {
    idle: pawnIdle,
    run: pawnRun,
    clips: P,
    alias: { riposte: 'light3', cut: 'light1', cut2: 'light2', parry: 'block', death: 'stagger', crash: 'stagger' },
    shield: true,
    radius: 0.42,
    stance: 0.108,
    vmax: 7,
    stride: [1.15, 3.05],
    bob: 0.045,
    scarf: { bone: 'chest', at: [0, 1.345, 0], rx: 0.15, rz: 0.142, th: 0.04, w: 0.105, len: 1.02 },
    cape: { w: 0.36, len: 0.74, cols: 8, rows: 9, at: [0, 1.325, 0.115], flare: 1.35, bone: 'chest' },
    stiff: 1,
  },
};

// what he acts out on the page of cards: mime.js. A scene is a clip of its own (m_life) or a chain of his real blows
for (const f of 'pnbrq') {
  const M = mimes(f);
  KIND[f].mime = {};
  for (const k in M) {
    const m = M[k];
    KIND[f].mime[k] = {
      long: LONG(m),
      beats: m.beats,
      chain: m.chain || null,
      clip: m.seq ? (KIND[f].clips['m_' + k] = new Clip({ snap: 18, seq: m.seq })) : null,
    };
  }
}

// ------------------------------------------------------------------------------------------------------------ the other two kings: the same moves, another way of standing and another mantle
const kWall = full({
  hy: -0.03,
  hw: 4,
  hp: 1,
  tw: -4,
  tp: 5,
  dp: 10,
  dw: -4,
  ra: -58,
  rr: 0.9,
  ry: 2.1,
  rw: 0,
  rp: -89,
  re: 0.5,
  la: 22,
  lr: 0.5,
  ly: 1.36,
  lw: -58,
  lp: -14,
  le: 0.62,
  fx: 0.1,
  fz: -0.02,
  fw: -16,
  gx: 0.1,
  gz: 0.02,
  gw: 16,
});
const king = (o) => ({ ...KIND.k, ...o, cape: { ...KIND.k.cape, ...o.cape } });
const kOld = full({
  hy: -0.1,
  hz: 0.02,
  hw: -10,
  hp: 7,
  tw: 8,
  tp: 15,
  tr: 3,
  dw: 4,
  dp: -6,
  dr: 4,
  ra: -44,
  rr: 0.94,
  ry: 1.94,
  rw: 0,
  rp: -82,
  re: 0.55,
  la: 40,
  lr: 1.02,
  ly: 2.34,
  lw: 90,
  lp: 0,
  le: 0.42,
  fx: 0.05,
  fz: -0.1,
  fw: -10,
  gx: 0.08,
  gz: 0.16,
  gw: 16,
});
export const VARIANT = {
  king1: king({
    idle: kOld,
    run: kOld,
    cape: {
      w: 0.66,
      len: 1.78,
      at: [0.17, 2.36, 0.33],
      flare: 1.55,
      look: 'old',
      torn: 1.15,
      dirt: 1,
      hem: [0.006, 0, 0, 0],
      wrap: { to: [40, 212], rx: 0.7, rz: 0.6, y: 2.26, dip: 0.24, fall: 0.1, in: [0.64, 0.66] },
    },
  }),
  king2: king({
    idle: kWall,
    run: kWall,
    cape: { w: 0.7, len: 1.86, at: [0, 2.28, 0.375], flare: 1.45, look: 'castle', torn: 0, hem: [0.017, 0, 0, 0], merlon: 0.12 },
  }),
};
