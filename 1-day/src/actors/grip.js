// HE PICKS YOU UP (S2's idea: src/fight/sim/boss.js grab and hold). The same hand that is held out to you open at the end (palm.js), but the left one: in the right one he has his sword.
// It hangs open over the shadow on the floor, comes down, closes, and he lifts you to his eyes the way a player lifts a piece: between thumb, index and middle finger, the other two spread.
//   ent.action grab (windup, active, recover = missed: he looks into the empty hand), hold (windup = up to his face, the last part of it draws back; active = thrown), anything else: he lets go
//   ent.reach = {x, z} where it comes down. ent.grab = {t, who}.   A.palm = {x, y, z}: your feet, metres of the room, as long as he holds you
import { Palm } from './palm.js';
import { qrot, qslerp, solve2, lerp } from './rig.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v),
  io = (v) => {
    v = clamp01(v);
    return v * v * (3 - 2 * v);
  },
  span = (t, a, b) => io((t - a) / (b - a)),
  out = (v) => 1 - (1 - clamp01(v)) ** 3;
const BIG = 0.98,
  SMALL = 0.42; // (a little smaller than the one you stand on: so one sees more of you)
// how thick you are where he holds you, how high that is above your feet (metres), with how many fingers; how high your eyes are, how far before him he holds you
const YOU = {
    p: [0.27, 0.98, 2, 1.56, 0.96],
    n: [0.38, 1.34, 3, 2.2, 1.06],
    b: [0.28, 1.36, 2, 2.15, 1.0],
    r: [0.74, 1.5, 4, 2.5, 1.22],
    q: [0.24, 1.46, 2, 2.15, 1.02],
  },
  THICK = [0.046, 0.048, 0.046, 0.04, 0.054];
const I = new Float32Array([0, 0, 0, 1]),
  v = new Float32Array(9),
  mix3 = (o, a, b, k) => {
    for (let i = 0; i < 3; i++) o[i] = lerp(a[i], b[i], k);
    return o;
  };
// where the fingers point, where the back of the hand looks (his own frame: x right, -z forward)
const CLAW = [0.06, -0.6, -0.8, -0.1, 0.8, -0.6],
  HOLD = [0.24, 0.03, -1, -1, 0.1, -0.22],
  SIDE = [-1, 0.06, -0.1, 0.08, 0.1, 1],
  GONE = [0.8, -0.25, -0.7, -0.75, 0.05, -0.8],
  REST = [0.1, -0.8, -0.55, -0.9, 0.1, -0.2],
  LOOK = [0.75, 0.12, -0.6, 0.05, -1, -0.3];

export class Grip extends Palm {
  constructor(A, model) {
    super(A, model, true);
    this.name = 'grip';
    this.C = new Float32Array(3);
    this.f = new Float32Array(6);
    this.joints = new Float32Array(15);
    this.grasp = new Float32Array(15);
    this.q6 = new Float32Array(4);
    this.q7 = new Float32Array(4);
    this.L = [0, 0, 0];
    this.jolt = 0;
    this.free = 9;
    this.at = [0, 0, 0];
    this.own = 0;
  } // own: how much the hand still (or again) turns the way the fist does in his clip

  // how far each finger closes until it touches somebody of radius r (in the hand's own metres), who stands along its z axis
  feel(who) {
    const Y = YOU[who?.kind] || YOU.p,
      S = this.A.scale * BIG,
      r = Y[0] / S,
      n = Y[2];
    this.waist = Y[1];
    this.eye = 2.6 + ((Y[1] - Y[3]) / S) * BIG;
    this.near = -Y[4];
    this.at = [-0.05 - r, -0.36 - 0.1 * r, n > 3 ? 0 : n > 2 ? -0.045 : -0.095];
    const [cx, cy] = this.at,
      F = this.model.meta.fingers;
    // joint after joint, from the root to the tip: each one bends until what hangs on it touches him
    const J = this.joints,
      G = this.grasp;
    J.fill(0);
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 3; k++)
        for (let s = i === 4 && r < 0.16 ? 11 : 0; s <= 40; s++) {
          if (i === 4 && !k) J[13] = J[14] = s / 40;
          J[i * 3 + k] = s / 40;
          this.write(0, 0, 0, I, 1, true);
          let d = 9;
          for (let m = k; m < 3; m++) {
            const b = this.id[F[i].n + 'abc'[m]],
              B = b * 3;
            qrot(v, 0, this.Q, b * 4, 0, -F[i].len[m], 0, this.P[B], this.P[B + 1], this.P[B + 2]);
            for (let u = 0.25; u <= 1; u += 0.25)
              d = Math.min(d, Math.hypot(lerp(this.P[B], v[0], u) - cx, lerp(this.P[B + 1], v[1], u) - cy));
          }
          if (d < r + THICK[i] * 0.9) break;
        }
    for (let i = 0; i < 15; i++) G[i] = J[i];
    if (n < 4) for (let i = n; i < 4; i++) for (let k = 0; k < 3; k++) G[i * 3 + k] = 0.12 + 0.05 * (i - n) + 0.05 * k; // the fingers he does not need stay spread
  }
  poke() {
    this.jolt = 1;
  }

  step(ent, dt) {
    const A = this.A,
      act = ent.action,
      mine = act === 'grab' || act === 'hold';
    if (!mine && !this.on) return;
    const { P, id } = A,
      S = A.scale,
      h = id.handL,
      H3 = h * 3,
      w = this.w,
      f = this.f,
      C = this.C,
      cu = this.curl,
      a = A.t;
    this.jolt *= Math.exp(-dt * 9);
    if (mine && !this.on) {
      this.on = true;
      this.act = '';
      this.free = 9;
      this.since = 0;
      this.from.set([P[H3], P[H3 + 1], P[H3 + 2]]);
      cu.fill(1);
    }
    this.since += dt;
    this.own = 1 - span(this.since, 0, 0.2);
    if (!mine) {
      this.loosen(dt);
      return;
    }
    const o = A.root.position,
      cy = Math.cos(A.ry),
      sy = Math.sin(A.ry),
      loc = (x, y, z, to) => {
        const dx = x - o.x,
          dz = z - o.z;
        to[0] = (cy * dx - sy * dz) / S;
        to[1] = y / S;
        to[2] = (sy * dx + cy * dz) / S;
        return to;
      };
    const ph = ent.phase,
      t = clamp01(ent.pt || 0);
    if (act !== this.act) {
      this.act = act;
      if (act === 'hold') {
        this.c0 = cu.slice();
        this.feel(ent.grab?.who);
        this.f0 = f.slice();
        this.w0 = w.slice();
        this.tell('handGrip');
      }
    }
    if (ph !== this.ph) {
      this.ph = ph;
      this.wA = w.slice();
      this.fA = f.slice();
      this.cA = cu.slice();
      if (act === 'hold' && ph === 'active') this.tell('handThrow');
    }
    let g = BIG,
      held = false;
    const set = (F, k = 1) => {
      for (let i = 0; i < 6; i++) f[i] = lerp(f[i], F[i], k);
    };
    if (act === 'grab') {
      const T = loc(ent.reach?.x ?? o.x - sy * 3, 0, ent.reach?.z ?? o.z - cy * 3, this.L);
      let y = 1.12;
      if (ph === 'windup') {
        // up beside his head, open, then over you, wherever you go; at the end it stands still and draws back a hand's breadth
        const u = span(t, 0, 0.3),
          k = span(t, 0.2, 0.66),
          late = span(t, 0.76, 1);
        g = lerp(SMALL, BIG, span(t, 0.05, 0.34));
        for (let i = 0; i < 5; i++)
          cu[i] =
            lerp(1, 0.14 + 0.03 * i, out((t - 0.06 - 0.03 * i) / 0.26)) + 0.03 * Math.sin(a * 5 - i * 0.8) * k * (1 - late) - 0.1 * late;
        set(REST);
        set(CLAW, span(t, 0.06, 0.5));
        y += 0.16 * late + 0.02 * Math.sin(a * 2.3);
        this.claw(T, y, g, C);
        const up = [-0.78, 2.72, -0.42];
        mix3(w, this.from, up, u);
        mix3(w, w, C, k);
        w[1] += 0.1 * Math.sin(Math.PI * k);
      } else if (ph === 'active') {
        const k = t * t;
        set(CLAW);
        for (let i = 0; i < 5; i++) cu[i] = lerp(this.cA[i], 0.34, span(t, 0.45, 1));
        this.claw(T, lerp(1.28, 0.3, k), g, C);
        mix3(w, this.wA, C, clamp01(t * 1.6));
        w[1] = lerp(this.wA[1], C[1], k);
      } else {
        // nobody in it. He does not believe it, lifts the fist, opens it and looks
        const lift = span(t, 0.2, 0.46),
          away = span(t, 0.74, 1);
        for (let i = 0; i < 5; i++)
          cu[i] = lerp(lerp(this.cA[i], 0.8, out(t / 0.08)), 0.1 + 0.03 * i, span(t, 0.42 + 0.022 * i, 0.56 + 0.022 * i));
        for (let i = 0; i < 5; i++) cu[i] = lerp(cu[i], 1, span(t, 0.74, 0.92));
        g = lerp(BIG, SMALL, span(t, 0.8, 0.99));
        for (let i = 0; i < 6; i++) f[i] = lerp(this.fA[i], LOOK[i], lift);
        this.claw(T, 0.26, g, C);
        mix3(w, this.wA, C, 0.4 * out(t / 0.1));
        mix3(w, w, [-0.62, 1.82, -0.72], lift);
        set(REST, away);
        this.own = span(t, 0.8, 0.99);
        mix3(w, w, [P[H3], P[H3 + 1], P[H3 + 2]], away);
      }
    } else if (ph === 'windup') {
      const G = ent.grab,
        s = G ? G.t : t * 1.45,
        shut = out(s / 0.13),
        up = span(s, 0.08, 0.64),
        back = span(t, 0.72, 0.89),
        go = clamp01((t - 0.89) / 0.11) ** 2,
        X = G ? loc(G.x0, 0, G.z0, this.L) : this.L,
        face = this.face || (this.face = new Float32Array(3)),
        wa = this.waist / S;
      for (let i = 0; i < 6; i++) f[i] = lerp(this.f0[i], HOLD[i], io(s / 0.16));
      set(SIDE, back * (1 - go));
      if (go > 0) set([-0.25, 0.02, -1, -1, 0.1, 0.2], go);
      for (let i = 0; i < 5; i++)
        for (let k = 0; k < 3; k++)
          this.joints[i * 3 + k] =
            lerp(this.c0[i] - 0.1, this.grasp[i * 3 + k], shut) +
            (i < 2 || i > 3 ? 0.01 * Math.sin(a * 13 - i) : 0.05 * Math.sin(a * 2.1 - i)) * up -
            (i < 2 || i > 3 ? 0.04 : 0.12) * this.jolt;
      face[0] = 0.02 + 0.012 * Math.sin(a * 5.1);
      face[1] = this.eye + 0.015 * Math.sin(a * 1.7) - 0.05 * this.jolt;
      face[2] = this.near - 0.05 * Math.sin(Math.PI * span(t, 0.42, 0.72)) * -1 - 0.06 * this.jolt;
      C[0] = lerp(X[0], face[0], up);
      C[1] = lerp(wa, face[1], up);
      C[2] = lerp(X[2], face[2], up) - 0.16 * Math.sin(Math.PI * up);
      if (back > 0) {
        mix3(C, C, [-1.28, 2.28 + wa * 0.5, 0.02], back);
        C[2] -= 0.2 * Math.sin(Math.PI * back);
      }
      if (go > 0) {
        C[0] = lerp(C[0], -0.3, go);
        C[1] = lerp(C[1], 2.05 + wa * 0.6, go);
        C[2] = lerp(C[2], -1.42, go);
      }
      this.around(C, g, w);
      if (s < 0.1) mix3(w, this.w0, w, io(s / 0.1));
      held = true;
    } else if (ph === 'active') {
      const k = out(t / 0.42),
        d = span(t, 0.42, 1);
      for (let i = 0; i < 6; i++) f[i] = lerp(this.fA[i], GONE[i], k);
      for (let i = 0; i < 5; i++) cu[i] = lerp(lerp(this.cA[i], -0.06 + 0.04 * i, out(t / 0.1)), 0.3, d);
      mix3(w, this.wA, [0.2, 1.62, -0.98], k);
      w[1] += 0.1 * Math.sin(Math.PI * k);
      w[1] -= 0.1 * d;
    } else {
      const k = span(t, 0.1, 0.8);
      for (let i = 0; i < 6; i++) f[i] = lerp(this.fA[i], REST[i], k);
      for (let i = 0; i < 5; i++) cu[i] = lerp(this.cA[i], 1, span(t, 0.1 + 0.04 * i, 0.55 + 0.04 * i));
      g = lerp(BIG, SMALL, span(t, 0.42, 0.84));
      this.own = span(t, 0.44, 0.92);
      mix3(w, this.wA, [P[H3], P[H3 + 1], P[H3 + 2]], k);
      w[1] += 0.12 * Math.sin(Math.PI * k);
      if (t >= 0.98) {
        this.end();
        return;
      }
    }
    this.put(g, held);
  }
  // he lets go: the fingers fly open, the hand jerks back, and becomes a fist again on the way
  loosen(dt) {
    const A = this.A,
      { P, id } = A,
      H = id.handL * 3;
    if (this.free > 1) {
      this.free = 0;
      this.wA = this.w.slice();
      this.fA = this.f.slice();
      this.cA = this.curl.slice();
      this.act = '';
      this.tell('handLoose');
    }
    const t = (this.free += dt / 0.72);
    if (t >= 1) {
      this.end();
      return;
    }
    const e = out(t / 0.35),
      k = span(t, 0.34, 1);
    for (let i = 0; i < 5; i++) this.curl[i] = lerp(lerp(this.cA[i], -0.1 + 0.03 * i, out(t / 0.16)), 1, span(t, 0.46, 0.86));
    for (let i = 0; i < 6; i++) this.f[i] = lerp(lerp(this.fA[i], [-0.55, 0.65, -0.55, -0.5, 0.2, 0.8][i], e), REST[i], k);
    mix3(this.w, this.wA, [this.wA[0] - 0.42, this.wA[1] + 0.2, this.wA[2] + 0.34], e);
    this.own = span(t, 0.58, 0.97);
    mix3(this.w, this.w, [P[H], P[H + 1], P[H + 2]], k);
    this.put(lerp(BIG, SMALL, span(t, 0.55, 0.95)), false);
  }
  // where the wrist has to be so that the open claw stands over T at height y / so that its grip is at C
  claw(T, y, g, to) {
    return this.wrist(T[0], y, T[2], -0.2, -0.45, 0, g, to);
  }
  around(C, g, to) {
    return this.wrist(C[0], C[1], C[2], this.at[0], this.at[1], this.at[2], g, to);
  }
  wrist(x, y, z, cx, cy, cz, g, to) {
    const f = this.f,
      q = this.q6;
    this.turn(q, -f[0], f[1], f[2], -f[3], f[4], f[5]);
    qrot(v, 0, q, 0, cx * g, cy * g, cz * g);
    to[0] = x + v[0];
    to[1] = y - v[1];
    to[2] = z - v[2];
    return to;
  }
  // the arm goes with it, then the hand is drawn: worked out as a right one, in the mirror
  put(g, held) {
    if (!held) {
      for (let i = 0; i < 15; i++) this.joints[i] = this.curl[(i / 3) | 0];
    } else for (let i = 0; i < 5; i++) this.curl[i] = this.joints[i * 3 + 1];
    const A = this.A,
      { P, Q, id } = A,
      [A1, A2] = A.arm,
      pv = A.pole(-1, 0.18),
      h = id.handL,
      H = h * 3,
      w = this.w,
      f = this.f,
      q = this.q6;
    solve2(P, Q, id.armL, id.foreL, h, A1, A2, w[0], w[1], w[2], pv[9], pv[10], pv[11], 1);
    w[0] = P[H];
    w[1] = P[H + 1];
    w[2] = P[H + 2];
    this.turn(q, -f[0], f[1], f[2], -f[3], f[4], f[5]);
    if (this.own > 0) {
      const o = this.q7,
        a = h * 4;
      o[0] = Q[a];
      o[1] = -Q[a + 1];
      o[2] = -Q[a + 2];
      o[3] = Q[a + 3];
      qslerp(q, 0, q, 0, o, 0, this.own);
    }
    Q[h * 4] = q[0];
    Q[h * 4 + 1] = -q[1];
    Q[h * 4 + 2] = -q[2];
    Q[h * 4 + 3] = q[3];
    A.hid[h] = 1;
    this.mesh.visible = A.mesh.visible;
    this.write(-w[0], w[1], w[2], q, g);
    if (!held) {
      A.palm = null;
      return;
    }
    const c = this.at,
      o = A.root.position,
      S = A.scale,
      cy = Math.cos(A.ry),
      sy = Math.sin(A.ry),
      pl = this.place;
    qrot(v, 0, q, 0, c[0] * g, c[1] * g, c[2] * g, -w[0], w[1], w[2]);
    const X = -v[0] * S,
      Z = v[2] * S;
    pl.x = o.x + cy * X + sy * Z;
    pl.y = o.y + v[1] * S - this.waist;
    pl.z = o.z - sy * X + cy * Z;
    A.palm = pl;
  }
  fist() {
    const A = this.A;
    A.hid[A.id.handL] = 0;
    this.mesh.visible = false;
    A.palm = null;
  }
  end() {
    this.on = false;
    this.act = this.ph = '';
    this.free = 9;
    this.fist();
  }
}
