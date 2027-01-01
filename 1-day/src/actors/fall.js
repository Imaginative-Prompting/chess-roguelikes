// How somebody dies. The blow cuts his strings: for a moment he is a puppet, sixteen points whose joints still hold, thrown by exactly that blow:
// run through, cut in two, knocked off his feet, trampled, burnt out. Where he strikes the floor or a wall he breaks, and the crack runs through him
// from that place. The fight stands in slow motion then; he falls on a clock of his own, slow enough to be seen and fast enough to land.
//   new Fall(actor, {dx, dz, power, kind, move, wall, whole})   dx, dz = direction of the blow in the room; whole = he stays in one piece (you)
//   fall.tick(dt, rdt) -> seconds of his clock      fall.step(s)      fall.finish() = everything lies where it will lie
// Nothing in here knows the game: actor.crash(...) does what is seen and heard.
import { qrot, qmul, qbasis, qslerp, clamp } from './rig.js';

const GRAV = 15,
  SLOW = 0.37,
  HOLD = 0.1,
  HALF = 11.84,
  R = Math.random;
const NECK = 0,
  SHR = 1,
  SHL = 2,
  WA = 3,
  WB = 4,
  HIR = 5,
  HIL = 6,
  HEAD = 7,
  ELR = 8,
  HAR = 9,
  ELL = 10,
  HAL = 11,
  KNR = 12,
  ANR = 13,
  KNL = 14,
  ANL = 15,
  N = 16;
const LIMBS = [
  ['armR', 'foreR', 'handR', SHR, ELR, HAR, 2],
  ['armL', 'foreL', 'handL', SHL, ELL, HAL, 2],
  ['legR', 'shinR', 'footR', HIR, KNR, ANR, 3],
  ['legL', 'shinL', 'footL', HIL, KNL, ANL, 3],
];
const _q = new Float32Array(16),
  _v = new Float32Array(9);
const UPPER = [1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0];

/** what the weapon does to him */
export function styleOf(b) {
  if (!b.dx && !b.dz) return b.kind === 'blast' ? 'blast' : 'limp';
  if (b.wall) return 'wall';
  if (b.move === 'brilliant') return 'lift';
  switch (b.kind) {
    case 'pierce':
      return 'run';
    case 'cut':
    case 'blade':
    case 'spin':
      return 'cut';
    case 'bolt':
    case 'long':
    case 'light':
      return 'shot';
    case 'hoof':
    case 'trap':
    case 'rise':
      return 'crush';
    case 'blast':
      return 'blast';
    case 'burn':
    case 'ember':
    case 'poison':
    case 'fire':
    case 'coals':
    case 'smoke':
      return 'limp';
    case 'blunt':
      return b.power >= 4 || b.move === 'light3' ? 'crush' : 'swat';
  }
  return 'swat';
}

export class Fall {
  constructor(A, b) {
    const { id, P, Q, bind } = A,
      S = (this.S = A.scale),
      B = A.model.boxes,
      r = A.root.position,
      u = (this.u = A.model.size / 1.75),
      nb = A.nb;
    this.A = A;
    this.style = b.whole && styleOf(b) === 'cut' ? 'swat' : styleOf(b);
    this.whole = !!b.whole;
    this.p = clamp(b.power || 2, 1, 4);
    this.x0 = r.x;
    this.z0 = r.z;
    this.y0 = b.floor || 0;
    this.ry = A.ry;
    const c = (this.c = Math.cos(A.ry)),
      s = (this.s = Math.sin(A.ry)),
      up = (r.y - this.y0) / S;
    this.cols = b.cols || null;
    this.t = this.rt = 0;
    this.k = 1;
    this.done = this.still = false;
    this.rest = 0;
    this.n = 0;
    this.hit0 = false;
    if (up) for (let i = 0; i < nb; i++) P[i * 3 + 1] += up;
    this.P0 = P.slice();
    this.Q0 = Q.slice();
    this.bt = new Float32Array(nb).fill(1e9);
    this.cp = new Float32Array(6);
    this.e = [0, 0];
    this.go = [false, false]; // when every bone breaks away; from where the crack comes and how hard (upper half, lower half)
    // ---- the points
    const X = (this.X = new Float64Array(N * 3)),
      V = (this.V = new Float64Array(N * 3));
    this.O = new Float64Array(N * 3);
    this.r = new Float32Array(N);
    this.pre = new Float32Array(N);
    const at = (i, b3) => {
      for (let k = 0; k < 3; k++) X[i * 3 + k] = P[b3 * 3 + k];
    };
    at(NECK, id.neck);
    at(WA, id.chest);
    at(WB, id.chest);
    for (const [a, f, h, i, j, k] of LIMBS) {
      at(i, id[a]);
      at(j, id[f]);
      at(k, id[h]);
    }
    const hb = B[id.head]?.c || [0, 0.16 * u, 0];
    qrot(_v, 0, Q, id.head * 4, hb[0], hb[1], hb[2], P[id.head * 3], P[id.head * 3 + 1], P[id.head * 3 + 2]);
    X.set(_v.subarray(0, 3), HEAD * 3);
    const hz = (n, k, q) => (B[id[n]]?.h[k] ?? 0.08 * u) * q,
      rad = this.r;
    rad[NECK] = rad[SHR] = rad[SHL] = hz('chest', 2, 0.72);
    rad[WA] = rad[WB] = hz('chest', 2, 0.8);
    rad[HIR] = rad[HIL] = hz('hips', 2, 0.7);
    rad[HEAD] = Math.min(...(B[id.head]?.h || [0.12 * u])) * 0.95;
    for (const [, f, h, , j, k, n] of LIMBS) {
      rad[j] = hz(f, 0, 0.8);
      rad[k] = n === 3 ? A.footH * 0.92 : hz(h, 0, 0.8);
    }
    for (let i = 0; i < N; i++) rad[i] = Math.max(0.01, Math.min(rad[i], X[i * 3 + 1]));
    // ---- the joints: [i, j, length, how: 0 fixed, 1 at least, 2 remembers (soft)]
    const C = (this.C = []),
      D = (i, j) => Math.hypot(X[i * 3] - X[j * 3], X[i * 3 + 1] - X[j * 3 + 1], X[i * 3 + 2] - X[j * 3 + 2]),
      bd = (a, d, k = 1) =>
        Math.hypot(
          bind[id[a] * 3] - bind[id[d] * 3],
          bind[id[a] * 3 + 1] - bind[id[d] * 3 + 1],
          bind[id[a] * 3 + 2] - bind[id[d] * 3 + 2],
        ) * k,
      fix = (i, j) => C.push([i, j, D(i, j), 0]),
      min = (i, j, l) => C.push([i, j, Math.min(l, D(i, j)), 1]),
      soft = (i, j, l = D(i, j)) => C.push([i, j, l, 2]);
    for (const [i, j] of [
      [NECK, SHR],
      [NECK, SHL],
      [SHR, SHL],
      [NECK, WA],
      [SHR, WA],
      [SHL, WA],
      [WB, HIR],
      [WB, HIL],
      [HIR, HIL],
      [NECK, HEAD],
    ])
      fix(i, j);
    for (const [, , , i, j, k] of LIMBS) {
      fix(i, j);
      fix(j, k);
    }
    this.mid = C.length;
    min(NECK, HIR, bd('neck', 'legR', 0.72));
    min(NECK, HIL, bd('neck', 'legL', 0.72));
    min(SHR, HIR, bd('armR', 'legR', 0.6));
    min(SHL, HIL, bd('armL', 'legL', 0.6));
    min(KNR, NECK, bd('neck', 'legR', 0.92));
    min(KNL, NECK, bd('neck', 'legL', 0.92));
    soft(NECK, HIR, bd('neck', 'legR'));
    soft(NECK, HIL, bd('neck', 'legL'));
    this.mid1 = C.length; // these hold his two halves together
    min(HEAD, SHR, D(HEAD, SHR) * 0.8);
    min(HEAD, SHL, D(HEAD, SHL) * 0.8);
    min(HEAD, WA, D(HEAD, WA) * 0.86);
    const [a1, a2] = A.arm,
      [l1, l2] = A.leg;
    for (const [, , , i, , k, n] of LIMBS) min(i, k, (n === 3 ? l1 + l2 : a1 + a2) * 0.5);
    min(KNR, KNL, bd('legR', 'legL', 0.7));
    min(ANR, ANL, bd('legR', 'legL', 0.8));
    for (const [i, j] of [
      [HEAD, SHR],
      [HEAD, SHL],
      [ELR, NECK],
      [ELL, NECK],
      [HAR, WA],
      [HAL, WA],
      [HAR, SHR],
      [HAL, SHL],
      [KNR, WB],
      [KNL, WB],
      [ANR, WB],
      [ANL, WB],
      [KNR, HIL],
      [KNL, HIR],
    ])
      soft(i, j);
    this.weld = true;
    this.mem = 7;
    // ---- which turn belongs to which bone
    this.R = new Float32Array(20 * 4);
    this.frame(0, SHR, SHL, NECK, WA, WA);
    this.frame(1, HIR, HIL, WB, HIR, HIL);
    for (const o of [0, 4]) for (let k = 0; k < 3; k++) this.R[o + k] *= -1;
    this.d0 = new Float32Array(N * 3);
    const dir = (i, j) => {
      const l = 1 / (D(i, j) || 1);
      for (let k = 0; k < 3; k++) this.d0[j * 3 + k] = (X[j * 3 + k] - X[i * 3 + k]) * l;
    };
    dir(NECK, HEAD);
    for (const [, , , i, j, k] of LIMBS) {
      dir(i, j);
      dir(j, k);
    }
    // everything that hangs on something keeps its place on it; near = the two points a bone moves with
    const own = new Set(['root', 'hips', 'spine', 'chest', 'neck', 'head', ...LIMBS.flatMap((l) => l.slice(0, 3))]),
      names = A.model.bones.map((q) => q.name);
    this.fol = [];
    this.near = new Uint8Array(nb * 2);
    const nr = (n, a, d) => {
      this.near[id[n] * 2] = a;
      this.near[id[n] * 2 + 1] = d;
    };
    nr('hips', WB, HIR);
    nr('spine', WB, HIL);
    nr('chest', NECK, WA);
    nr('neck', NECK, HEAD);
    nr('head', HEAD, HEAD);
    for (const [a, f, h, i, j, k] of LIMBS) {
      nr(a, i, j);
      nr(f, j, k);
      nr(h, k, k);
    }
    const sk = new Set(A.slats.map((q) => q.b)),
      tl = names.map((n) => /^tail\d/.test(n));
    for (let i = 1; i < nb; i++) {
      if (own.has(names[i])) continue;
      const p = A.parent[i],
        a = i * 3,
        d = p * 3,
        e = p * 4;
      this.near[i * 2] = this.near[p * 2];
      this.near[i * 2 + 1] = this.near[p * 2 + 1];
      if (sk.has(i) || tl[i]) continue;
      _q[0] = -Q[e];
      _q[1] = -Q[e + 1];
      _q[2] = -Q[e + 2];
      _q[3] = Q[e + 3];
      qrot(_v, 0, _q, 0, P[a] - P[d], P[a + 1] - P[d + 1], P[a + 2] - P[d + 2]);
      qmul(_q, 4, _q, 0, Q, i * 4);
      this.fol.push({ b: i, p, o: [_v[0], _v[1], _v[2]], q: new Float32Array(_q.subarray(4, 8)) });
    }
    A.ax.x = A.az.x = A.ax.v = A.az.v = 0;
    A.yr = 0;
    A.seat = null;
    // ---- the blow
    const l = Math.hypot(b.dx, b.dz) || 1;
    this.dx = (c * b.dx - s * b.dz) / l;
    this.dz = (s * b.dx + c * b.dz) / l;
    for (let i = 0; i < N; i++) {
      V[i * 3] = ((c * A.vx - s * A.vz) * 0.4) / S;
      V[i * 3 + 2] = ((s * A.vx + c * A.vz) * 0.4) / S;
    }
    this.vmin = 2.6;
    this.wave = 7.5;
    this.throw = 2.4;
    this.g = 1;
    this.limit = 1.15;
    this.strike(b);
  }
  // speeds in metres of the room; x, y, z = along the blow, up, to its left
  give(list, x, y, z = 0) {
    const { V, dx, dz, S } = this;
    for (const i of list) {
      V[i * 3] += (dx * x + dz * z) / S;
      V[i * 3 + 1] += y / S;
      V[i * 3 + 2] += (dz * x - dx * z) / S;
    }
  }
  // a turn around an axis through the middle of the given points (radians a second)
  spin(list, ax, ay, az) {
    const { X, V } = this;
    let cx = 0,
      cy = 0,
      cz = 0;
    for (const i of list) {
      cx += X[i * 3] / list.length;
      cy += X[i * 3 + 1] / list.length;
      cz += X[i * 3 + 2] / list.length;
    }
    for (const i of list) {
      const a = i * 3,
        x = X[a] - cx,
        y = X[a + 1] - cy,
        z = X[a + 2] - cz;
      V[a] += ay * z - az * y;
      V[a + 1] += az * x - ax * z;
      V[a + 2] += ax * y - ay * x;
    }
  }
  strike(b) {
    const p = this.p,
      ALL = [...Array(N).keys()],
      TR = [NECK, SHR, SHL, WA],
      HP = [WB, HIR, HIL],
      EL = [ELR, ELL],
      HA = [HAR, HAL],
      KN = [KNR, KNL],
      AN = [ANR, ANL],
      sd = (this.sd = b.side ? Math.sign(b.side) : R() < 0.5 ? 1 : -1),
      { dx, dz } = this;
    this.lose = 0.03;
    this.toss = [2.5 + R() * 1.5, 4.2 + R(), sd * (1 + R() * 1.5)];
    this.whirl = 5 + R() * 4;
    switch (this.style) {
      case 'run': {
        const v = 6.2 + p;
        this.give(TR, v, 2.4 + 0.2 * p);
        this.give(HP, v * 1.05, 2.9 + 0.2 * p);
        this.give([HEAD], v * 0.25, 1.2);
        this.give(EL, v * 0.4, 1.5);
        this.give(HA, -0.6, 1.5);
        this.give(KN, v * 0.45, 1.6);
        this.give(AN, 0.4, 0.3);
        this.mem = 4;
        break;
      } // folded around the point, off his feet
      case 'shot': {
        const v = 7.6 + p;
        this.give(TR, v, 2.3);
        this.give(HP, v * 0.8, 1.8);
        this.give([HEAD], v * 0.55, 1.6);
        this.give(EL, v * 0.5, 2.2);
        this.give(HA, v * 0.1, 2.8);
        this.give(KN, v * 0.5, 1.4);
        this.give(AN, v * 0.3, 1.6);
        this.spin(ALL, dz * 2.2, 0, -dx * 2.2);
        this.mem = 5;
        break;
      } // carried off backwards
      case 'swat': {
        const v = 7.2 + 1.1 * p;
        this.give(ALL, v, 3.2 + 0.4 * p, sd * 0.8);
        this.give([HEAD, ...HA, ...AN], -v * 0.45, 0.4);
        this.spin(ALL, dz * (2.0 + 0.4 * p), sd * 2.4, -dx * (2.0 + 0.4 * p));
        this.throw = 2.8;
        break;
      } // the whole man flies
      case 'cut': {
        this.weld = false;
        const up = [...TR, HEAD, ...EL, ...HA],
          lo = [...HP, ...KN, ...AN];
        this.give(up, 1.6 + 0.5 * p, 3.0 + 0.25 * p, sd * 2.0);
        this.spin(up, dx * sd * 2.6 + dz * 1.2, sd * 4.6, dz * sd * 2.6 - dx * 1.2);
        this.give(lo, 0.5, 0);
        this.stand = 0.4;
        this.keep = lo.map((i) => [i, this.X[i * 3], this.X[i * 3 + 1], this.X[i * 3 + 2]]);
        this.vmin = 1.4;
        this.limit = 1.35;
        this.toss = [1.5, 3.4, sd * 3];
        break;
      } // the upper half goes, the legs do not know it yet
      case 'crush': {
        this.give([...TR, ...HP], 1.4, -8.5 - 1.2 * p);
        this.give([HEAD], 1.2, -11 - p);
        for (const [i, q] of [
          [ELR, -1],
          [ELL, 1],
          [KNR, -1],
          [KNL, 1],
        ]) {
          const a = i * 3;
          this.V[a] -= (q * 4.2) / this.S;
          this.V[a + 1] += (i < KNR ? 1.6 : 0.4) / this.S;
        }
        this.give(HA, 0.6, 2.4);
        this.mem = 1;
        this.wave = 13;
        this.throw = 3.9;
        this.vmin = 3;
        this.toss = [3, 6.4, sd * 2.6];
        break;
      } // driven into the floor
      case 'wall': {
        this.give(ALL, 5, 1.2);
        this.give([HEAD, ...HA, ...AN], 1.5, 1);
        this.vmin = 0.8;
        this.wave = 6;
        this.throw = 2.0;
        this.limit = 0.3;
        break;
      } // he is already on it
      case 'blast': {
        for (const i of ALL) {
          const a = i * 3,
            x = this.X[a] + dx * 0.5 * this.u,
            y = this.X[a + 1] + 0.1,
            z = this.X[a + 2] + dz * 0.5 * this.u,
            n = (6.5 + p) / (Math.hypot(x, y, z) || 1) / this.S;
          this.V[a] += x * n;
          this.V[a + 1] += y * n + 2.6 / this.S;
          this.V[a + 2] += z * n;
        }
        this.spin(ALL, (R() - 0.5) * 6, (R() - 0.5) * 6, (R() - 0.5) * 6);
        this.mem = 2;
        this.limit = 0.16;
        this.throw = 5.5;
        this.wave = 11;
        break;
      }
      case 'lift': {
        this.give(ALL, 0.4, 2.2);
        for (const i of [HEAD, ...EL, ...HA, ...KN, ...AN]) {
          const a = i * 3,
            x = this.X[a] - this.X[WA * 3],
            y = this.X[a + 1] - this.X[WA * 3 + 1],
            z = this.X[a + 2] - this.X[WA * 3 + 2],
            n = 1.6 / (Math.hypot(x, y, z) || 1) / this.S;
          this.V[a] += x * n;
          this.V[a + 1] += y * n;
          this.V[a + 2] += z * n;
        }
        this.g = -0.1;
        this.limit = 0.34;
        this.throw = 7;
        this.wave = 12;
        this.vmin = 99;
        break;
      } // for a moment he hangs in the light
      default:
        this.give([HEAD], 0.4, 0);
        this.mem = 0.8;
        this.vmin = 1.4;
        this.wave = 4.5;
        this.throw = 0.9;
        this.lose = 0.12;
        this.toss = [0.2, 0.3, 0.3];
        this.whirl = 1;
        this.limit = 1.4; // nobody holds the strings any more
    }
    if (this.whole) {
      this.vmin = 1.2;
      this.limit = 9;
      this.mem = Math.min(this.mem, 3);
      for (const i of ALL) {
        this.V[i * 3] *= 0.7;
        this.V[i * 3 + 2] *= 0.7;
      }
    } // you: heavy, not a ball
  }
  /** his clock: a held breath at the moment of the blow, then slow as long as the fight is slow */
  tick(dt, rdt) {
    this.rt += rdt;
    const q = rdt > 1e-6 ? dt / rdt : 1,
      slow = q < 0.85;
    let to = slow ? Math.max(q, SLOW) : q;
    if (slow && this.rt < HOLD) {
      this.k = 0.03;
    } else this.k += (to - this.k) * (1 - Math.exp(-rdt * 24));
    return Math.min(rdt * this.k, 0.04);
  }

  step(dt) {
    if (this.done || this.still || dt < 1e-6) return;
    const { X, V, O, C, r, pre } = this,
      S = this.S,
      g = GRAV / Math.sqrt(S),
      n = Math.ceil(dt * 125),
      h = dt / n;
    for (let s = 0; s < n; s++) {
      this.t += h;
      const dr = Math.exp(-0.25 * h),
        ms = 1 - Math.exp(-this.mem * h),
        up = this.stand ? this.t < this.stand : false;
      O.set(X);
      const gr = this.style === 'lift' && this.go[0] ? 1 : this.g;
      for (let i = 0; i < N; i++) {
        const a = i * 3;
        V[a] *= dr;
        V[a + 1] = V[a + 1] * dr - g * gr * h;
        V[a + 2] *= dr;
        X[a] += V[a] * h;
        X[a + 1] += V[a + 1] * h;
        X[a + 2] += V[a + 2] * h;
        pre[i] = 0;
      }
      if (up)
        for (const [i, x, y, z] of this.keep) {
          const a = i * 3,
            k = this.t / this.stand,
            w = 1 - k * k * k;
          X[a] = O[a] + (x + this.dx * 0.05 * k - O[a]) * w;
          X[a + 1] = O[a + 1] + (y - O[a + 1]) * w;
          X[a + 2] = O[a + 2] + (z + this.dz * 0.05 * k - O[a + 2]) * w;
        }
      else if (this.stand) {
        this.stand = 0;
        this.keep = null;
        this.give([HIR, HIL, WB], 1.3, 0, this.sd * 0.6);
        this.give([KNR, KNL], -1.2, 0.2);
      }
      for (let c = 0; c < C.length; c++) if (C[c][3] === 2 && (this.weld || c < this.mid || c >= this.mid1)) this.link(C[c], ms);
      for (let it = 0; it < 9; it++) {
        for (let c = 0; c < C.length; c++) if (C[c][3] !== 2 && (this.weld || c < this.mid || c >= this.mid1)) this.link(C[c], 1);
        if (this.weld)
          for (let k = 0; k < 3; k++) {
            const a = WA * 3 + k,
              b = WB * 3 + k,
              m = (X[a] + X[b]) / 2;
            X[a] = X[b] = m;
          }
        this.knees();
        if (it % 3 === 2) this.touch();
      }
      for (let i = 0; i < N; i++) {
        const a = i * 3;
        V[a] = (X[a] - O[a]) / h;
        V[a + 1] = (X[a + 1] - O[a + 1]) / h;
        V[a + 2] = (X[a + 2] - O[a + 2]) / h;
        const m = Math.hypot(V[a], V[a + 1], V[a + 2]) * S;
        if (m > 30) {
          const k = 30 / m;
          V[a] *= k;
          V[a + 1] *= k;
          V[a + 2] *= k;
        }
        if (X[a + 1] <= r[i] + 1e-4) {
          const f = Math.exp(-(i === ANR || i === ANL ? 5 : 7) * h);
          V[a] *= f;
          V[a + 2] *= f;
          if (pre[i] > 1.5) V[a + 1] = pre[i] * 0.22;
        }
      }
      this.strikes();
    }
    this.pose(dt);
    this.breaks();
    if (this.whole && this.t > 0.6) {
      let m = 0;
      for (let i = 0; i < N * 3; i++) m = Math.max(m, Math.abs(V[i]));
      this.rest = m * S < 0.22 ? this.rest + dt : 0;
      if (this.rest > 0.25 || this.t > 5) this.still = true;
    }
  }
  link(c, k) {
    const X = this.X,
      a = c[0] * 3,
      b = c[1] * 3,
      x = X[b] - X[a],
      y = X[b + 1] - X[a + 1],
      z = X[b + 2] - X[a + 2],
      d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    if (c[3] === 1 && d >= c[2]) return;
    const f = ((d - c[2]) / d) * 0.5 * k;
    X[a] += x * f;
    X[a + 1] += y * f;
    X[a + 2] += z * f;
    X[b] -= x * f;
    X[b + 1] -= y * f;
    X[b + 2] -= z * f;
  }
  // a knee bends only one way: it stays in front of the line from hip to ankle
  knees() {
    const X = this.X,
      ax = X[HIR * 3] - X[HIL * 3],
      ay = X[HIR * 3 + 1] - X[HIL * 3 + 1],
      az = X[HIR * 3 + 2] - X[HIL * 3 + 2];
    for (const [h, n, f] of [
      [HIR, KNR, ANR],
      [HIL, KNL, ANL],
    ]) {
      const a = h * 3,
        b = n * 3,
        c = f * 3,
        lx = X[c] - X[a],
        ly = X[c + 1] - X[a + 1],
        lz = X[c + 2] - X[a + 2];
      let x = ay * lz - az * ly,
        y = az * lx - ax * lz,
        z = ax * ly - ay * lx;
      const l = Math.hypot(x, y, z);
      if (l < 1e-6) continue;
      x /= l;
      y /= l;
      z /= l;
      const d = (X[b] - X[a]) * x + (X[b + 1] - X[a + 1]) * y + (X[b + 2] - X[a + 2]) * z;
      if (d < 0) {
        const q = -d * 0.5;
        X[b] += x * q;
        X[b + 1] += y * q;
        X[b + 2] += z * q;
      }
    }
  }
  // floor, walls, and what stands in the room
  touch() {
    const { X, V, r, pre, c, s, S, x0, z0 } = this;
    for (let i = 0; i < N; i++) {
      const a = i * 3;
      if (X[a + 1] < r[i]) {
        const v = -V[a + 1];
        if (v > pre[i]) {
          pre[i] = v;
          this.nx = 0;
          this.ny = 1;
          this.nz = 0;
        }
        X[a + 1] = r[i];
      }
      let wx = x0 + S * (c * X[a] + s * X[a + 2]),
        wz = z0 + S * (-s * X[a] + c * X[a + 2]),
        px = 0,
        pz = 0;
      const L = HALF - r[i] * S;
      if (wx > L) px = L - wx;
      else if (wx < -L) px = -L - wx;
      if (wz > L) pz = L - wz;
      else if (wz < -L) pz = -L - wz;
      if (this.cols && X[a + 1] * S < 2)
        for (const q of this.cols) {
          if (q.gone || (q.low && X[a + 1] * S > 0.7)) continue;
          const R0 = r[i] * S;
          if (q.r) {
            const ex = wx - q.x,
              ez = wz - q.z,
              d = Math.hypot(ex, ez),
              m = q.r + R0;
            if (d < m && d > 1e-4) {
              px += (ex / d) * Math.min(0.12, m - d);
              pz += (ez / d) * Math.min(0.12, m - d);
            }
          } else {
            const ex = wx - q.x,
              ez = wz - q.z,
              ox = q.hw + R0 - Math.abs(ex),
              oz = q.hd + R0 - Math.abs(ez);
            if (ox > 0 && oz > 0) {
              if (ox < oz) px += Math.sign(ex || 1) * Math.min(0.12, ox);
              else pz += Math.sign(ez || 1) * Math.min(0.12, oz);
            }
          }
        }
      if (px || pz) {
        const l = Math.hypot(px, pz),
          nx = px / l,
          nz = pz / l,
          vx = c * V[a] + s * V[a + 2],
          vz = -s * V[a] + c * V[a + 2],
          v = -(vx * nx + vz * nz);
        if (v > pre[i]) {
          pre[i] = v;
          this.nx = nx;
          this.ny = 0;
          this.nz = nz;
        }
        X[a] += (c * px - s * pz) / S;
        X[a + 2] += (s * px + c * pz) / S;
      }
    }
  }
  // who has struck something, and how hard
  strikes() {
    const { pre, S } = this;
    if (!this.whole)
      for (const g of [0, 1]) if (!this.go[g] && this.t > this.limit) this.crack(g, this.style === 'wall' ? NECK : WA, 3.5, true);
    let bi = -1,
      bv = 0;
    for (let i = 0; i < N; i++) {
      const v = pre[i] * S * (i <= HEAD ? 1 : i >= KNR ? 0.42 : 0.5);
      if (v > bv) {
        bv = v;
        bi = i;
      }
    }
    if (bi < 0 || bv < this.vmin) return;
    const g = this.weld ? -1 : UPPER[bi] ? 0 : 1;
    if (g < 0 ? this.go[0] && this.go[1] : this.go[g]) return;
    if (this.whole) {
      if (this.t - (this.lastC ?? -1) > 0.12 && this.n < 3) {
        this.lastC = this.t;
        this.n++;
        this.A.crash(this.world(bi), this.nx, this.ny, this.nz, bv, this);
        if (bi <= HEAD && !this.hit0) {
          this.hit0 = true;
          for (const n of ['sk1', 'sk4', 'sk6', 'padL']) {
            const b = this.A.id[n];
            if (b !== undefined) this.bt[b] = this.t + R() * 0.05;
          }
          this.cp.set(this.X.subarray(bi * 3, bi * 3 + 3), 0);
          this.cp.set(this.X.subarray(bi * 3, bi * 3 + 3), 3);
          this.e[0] = this.e[1] = 1.4;
        }
      }
      return;
    }
    if (g < 0) {
      this.crack(0, bi, bv, true);
      this.crack(1, bi, bv);
    } else this.crack(g, bi, bv, true);
  }
  // the crack: from the place where he struck through the whole body
  crack(g, i, v, loud) {
    if (this.go[g]) return;
    this.go[g] = true;
    const { A, X, S } = this;
    this.cp.set(X.subarray(i * 3, i * 3 + 3), g * 3);
    this.e[g] = this.throw * (0.55 + 0.45 * Math.min(1.6, v / 6));
    const x = X[i * 3],
      y = X[i * 3 + 1],
      z = X[i * 3 + 2],
      w = this.wave / S;
    for (let b = 1; b < A.nb; b++) {
      if (A.lost[b] || (UPPER[this.near[b * 2]] ? 0 : 1) !== g) continue;
      const n0 = this.near[b * 2] * 3,
        n1 = this.near[b * 2 + 1] * 3,
        d = Math.hypot((X[n0] + X[n1]) / 2 - x, (X[n0 + 1] + X[n1 + 1]) / 2 - y, (X[n0 + 2] + X[n1 + 2]) / 2 - z);
      this.bt[b] = Math.min(this.bt[b], this.t + d / w + R() * 0.035);
    }
    if (loud) A.crash(this.world(i), this.nx ?? 0, this.ny ?? 1, this.nz ?? 0, v, this);
  }
  world(i) {
    const a = i * 3,
      { X, S, c, s } = this;
    return [this.x0 + S * (c * X[a] + s * X[a + 2]), this.y0 + S * X[a + 1], this.z0 + S * (-s * X[a] + c * X[a + 2])];
  }

  // from the points back to the bones
  frame(o, a, b, t, d, e) {
    const X = this.X;
    a *= 3;
    b *= 3;
    t *= 3;
    d *= 3;
    e *= 3;
    let yx = X[t] - (X[d] + X[e]) / 2,
      yy = X[t + 1] - (X[d + 1] + X[e + 1]) / 2,
      yz = X[t + 2] - (X[d + 2] + X[e + 2]) / 2,
      xx = X[a] - X[b],
      xy = X[a + 1] - X[b + 1],
      xz = X[a + 2] - X[b + 2];
    let l = 1 / (Math.hypot(yx, yy, yz) || 1);
    yx *= l;
    yy *= l;
    yz *= l;
    const k = xx * yx + xy * yy + xz * yz;
    xx -= k * yx;
    xy -= k * yy;
    xz -= k * yz;
    l = 1 / (Math.hypot(xx, xy, xz) || 1);
    xx *= l;
    xy *= l;
    xz *= l;
    qbasis(this.R, o * 4, xx, xy, xz, yx, yy, yz, xy * yz - xz * yy, xz * yx - xx * yz, xx * yy - xy * yx);
  }
  // the turn of a limb: first that of what it hangs on, then the shortest way to where it points now
  arc(o, par, i, j) {
    const { X, R: M, d0 } = this;
    qrot(_v, 0, M, par * 4, d0[j * 3], d0[j * 3 + 1], d0[j * 3 + 2]);
    let x = X[j * 3] - X[i * 3],
      y = X[j * 3 + 1] - X[i * 3 + 1],
      z = X[j * 3 + 2] - X[i * 3 + 2];
    const l = 1 / (Math.hypot(x, y, z) || 1);
    x *= l;
    y *= l;
    z *= l;
    let w = 1 + _v[0] * x + _v[1] * y + _v[2] * z;
    if (w < 0.03) {
      qrot(_v, 3, M, par * 4, 1, 0, 0);
      _q[8] = _v[3];
      _q[9] = _v[4];
      _q[10] = _v[5];
      _q[11] = 0;
    } else {
      _q[8] = _v[1] * z - _v[2] * y;
      _q[9] = _v[2] * x - _v[0] * z;
      _q[10] = _v[0] * y - _v[1] * x;
      _q[11] = w;
      const n = 1 / Math.hypot(_q[8], _q[9], _q[10], w);
      for (let k = 8; k < 12; k++) _q[k] *= n;
    }
    qmul(M, o * 4, _q, 8, M, par * 4);
  }
  turn(b, o) {
    qmul(this.A.Q, b * 4, this.R, o * 4, this.Q0, b * 4);
  }
  put(b, i) {
    const P = this.A.P,
      X = this.X;
    P[b * 3] = X[i * 3];
    P[b * 3 + 1] = X[i * 3 + 1];
    P[b * 3 + 2] = X[i * 3 + 2];
  }
  hang(b, p, o) {
    const { P0 } = this,
      P = this.A.P;
    qrot(
      P,
      b * 3,
      this.R,
      o * 4,
      P0[b * 3] - P0[p * 3],
      P0[b * 3 + 1] - P0[p * 3 + 1],
      P0[b * 3 + 2] - P0[p * 3 + 2],
      P[p * 3],
      P[p * 3 + 1],
      P[p * 3 + 2],
    );
  }
  pose(dt) {
    const { A, R: M } = this,
      { id, P, Q } = A;
    this.frame(2, SHR, SHL, NECK, WA, WA);
    qmul(M, 8, M, 8, M, 0);
    this.frame(3, HIR, HIL, WB, HIR, HIL);
    qmul(M, 12, M, 12, M, 4);
    this.put(id.chest, WA);
    this.turn(id.chest, 2);
    {
      const h = id.hips * 3,
        c = id.chest * 3,
        P0 = this.P0,
        a = WB * 3;
      qrot(P, h, M, 12, P0[h] - P0[c], P0[h + 1] - P0[c + 1], P0[h + 2] - P0[c + 2], this.X[a], this.X[a + 1], this.X[a + 2]);
    }
    this.turn(id.hips, 3);
    this.hang(id.spine, id.hips, 3);
    this.turn(id.spine, 3);
    if (this.weld) {
      qmul(_q, 0, M, 8, this.Q0, id.spine * 4);
      qslerp(Q, id.spine * 4, Q, id.spine * 4, _q, 0, 0.5);
    }
    this.arc(4, 2, NECK, HEAD);
    this.put(id.neck, NECK);
    this.turn(id.neck, 4);
    this.hang(id.head, id.neck, 4);
    this.turn(id.head, 4);
    for (let q = 0; q < 4; q++) {
      const [a, f, h, i, j, k, par] = LIMBS[q],
        o = 5 + q * 2;
      this.arc(o, par, i, j);
      this.arc(o + 1, o, j, k);
      this.put(id[a], i);
      this.turn(id[a], o);
      this.put(id[f], j);
      this.turn(id[f], o + 1);
      this.put(id[h], k);
      this.turn(id[h], o + 1);
    }
    if (A.slats.length) A.skirt(dt, 0, 0);
    if (A.model.meta.tail) A.tailStep(dt, 0, 0);
    for (const f of this.fol) {
      qmul(Q, f.b * 4, Q, f.p * 4, f.q, 0);
      qrot(P, f.b * 3, Q, f.p * 4, f.o[0], f.o[1], f.o[2], P[f.p * 3], P[f.p * 3 + 1], P[f.p * 3 + 2]);
    }
  }
  // what breaks away takes the speed along that it had, and is thrown a little away from the place of the crack
  breaks() {
    const { A, bt, t } = this,
      { id, lost } = A;
    if (this.lose && t > this.lose) {
      this.lose = 0;
      const { toss, whirl, dx, dz, S } = this;
      if (!A.K.fists)
        for (const n of ['wp']) {
          const b = id[n];
          if (b === undefined || lost[b]) continue;
          this.free(b);
          const D = A.debris,
            a = b * 3;
          D.V[a] = (dx * toss[0] + dz * toss[2]) / S;
          D.V[a + 1] = toss[1] / S;
          D.V[a + 2] = (dz * toss[0] - dx * toss[2]) / S;
          D.W[a] = dz * whirl * 0.7;
          D.W[a + 1] = whirl * 0.6 * this.sd;
          D.W[a + 2] = -dx * whirl * 0.7;
        }
    }
    if (!this.go[0] && !this.go[1] && !this.hit0) return;
    let left = 0;
    for (let b = 1; b < A.nb; b++) {
      if (lost[b]) continue;
      if (bt[b] > t) {
        left++;
        continue;
      }
      this.free(b);
    }
    if (!left && this.go[0] && this.go[1]) this.done = true;
  }
  free(b) {
    const { A, X, V, S } = this,
      D = A.ensureDebris(),
      a = b * 3,
      i = this.near[b * 2] * 3,
      j = this.near[b * 2 + 1] * 3,
      g = UPPER[this.near[b * 2]] ? 0 : 3,
      e = this.e[g ? 1 : 0];
    D.free(b, 0, 0, 0, !this.whole);
    A.lost[b] = 1;
    if (this.whole) D.life[b] = 60;
    const vx = (V[i] + V[j]) / 2,
      vy = (V[i + 1] + V[j + 1]) / 2,
      vz = (V[i + 2] + V[j + 2]) / 2,
      B = A.model.boxes[b];
    let x = A.P[a] - this.cp[g],
      y = A.P[a + 1] - this.cp[g + 1],
      z = A.P[a + 2] - this.cp[g + 2];
    if (B) {
      qrot(_v, 0, A.Q, b * 4, B.c[0], B.c[1], B.c[2]);
      x += _v[0];
      y += _v[1];
      z += _v[2];
    }
    const l = Math.hypot(x, y, z) || 1,
      q = (e / S) * (0.45 + R() * 0.85); // away from the crack
    D.V[a] = vx * 0.82 + (x / l) * q + ((R() - 0.5) * e * 0.5) / S;
    D.V[a + 1] = (vy < 0 ? -vy * 0.22 : vy * 0.9) + Math.abs(y / l) * q * 0.8 + ((0.4 + R() * 0.9) * e * 0.55) / S;
    D.V[a + 2] = vz * 0.82 + (z / l) * q + ((R() - 0.5) * e * 0.5) / S;
    const rx = X[i] - X[j],
      ry = X[i + 1] - X[j + 1],
      rz = X[i + 2] - X[j + 2],
      r2 = rx * rx + ry * ry + rz * rz,
      ux = V[i] - V[j],
      uy = V[i + 1] - V[j + 1],
      uz = V[i + 2] - V[j + 2],
      w = r2 > 1e-4 ? 1 / r2 : 0,
      s = 2.2 + e * 1.3;
    D.W[a] = clamp((ry * uz - rz * uy) * w, -9, 9) + (R() - 0.5) * s;
    D.W[a + 1] = clamp((rz * ux - rx * uz) * w, -9, 9) + (R() - 0.5) * s;
    D.W[a + 2] = clamp((rx * uy - ry * ux) * w, -9, 9) + (R() - 0.5) * s;
    if (b === A.id.chest) A.loosen(vx, vz);
  }
  /** somebody wants to know where he lies: all the rest at once, without a sound */
  finish() {
    if (this.done) return;
    this.mute = true;
    for (let i = 0; i < 260 && !this.done && !this.still; i++) this.step(1 / 60);
  }
}
