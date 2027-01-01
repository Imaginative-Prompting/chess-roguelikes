// THE MIDDLEGAME. When half of him is gone, every piece changes the game once, in the way of his piece.
//   knight  his tour: L after L, never the same square twice, and every square he touched burns
//   bishop  his colour: all 32 squares of it burn, his shots run along them. You are safe on the other colour, and you move from corner to corner
//   rook    his castle: four battlements rise out of the floor. Stand behind one, and he runs into it
//   queen   all lines: eight blades turn around her. Run with them, or go in to her
//   (the pawn has his run for the last row: brains.js)
import { HALF, TILE, TAU, clamp, lerp, smooth, yawOf, wrap, turnTo, tileOf, tileMid, inRoom } from './util.js';
import { SCRIPTS } from './scripts.js';

const L8 = [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ],
  arc = (t, h) => h * 4 * t * (1 - t);
const hitAll = (S, e, m, test) => {
  for (const t of S.enemiesOf(e))
    if (!t.out && t.y < 1.7 && test(t)) {
      const dx = t.x - e.x,
        dz = t.z - e.z,
        d = Math.hypot(dx, dz) || 1;
      S.hurt(e, t, { dmg: m.dmg, poise: 0, pow: m.pow, kb: m.kb, kind: m.kind, dx: dx / d, dz: dz / d, move: m });
    }
};

Object.assign(SCRIPTS, {
  // one step of the tour. The square after this one is already shown: two beats to read it
  foeTour: {
    start(S, e, m) {
      const [i, j] = m.to;
      e.leap = { x0: e.x, z0: e.z, x1: tileMid(i), z1: tileMid(j) };
      e.keep = m.told;
    },
    windup(S, e, m, dt) {
      const L = e.leap;
      e.yaw = turnTo(e.yaw, yawOf(L.x1 - e.x || 0.01, L.z1 - e.z), 12 * dt);
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('leap', { ent: e });
    },
    active(S, e, m) {
      const L = e.leap,
        t = e.pt;
      e.x = lerp(L.x0, L.x1, smooth(t));
      e.z = lerp(L.z0, L.z1, smooth(t));
      e.y = arc(t, m.h);
    },
    after(S, e, m) {
      e.y = 0;
      e.ghost = false;
      const x = (e.x = e.leap.x1),
        z = (e.z = e.leap.z1);
      S.emit('land', { ent: e, x, z, power: 3, r: 2.2 });
      hitAll(S, e, m, (t) => Math.abs(t.x - x) < TILE / 2 + t.r * 0.5 && Math.abs(t.z - z) < TILE / 2 + t.r * 0.5);
      const id = 'n' + tileOf(x) + tileOf(z);
      S.emit('tile', { i: id, x, z, size: TILE, state: 2 });
      S.zone({
        x,
        z,
        r: TILE / 2,
        life: m.burn || 9,
        dmg: 4,
        every: 0.5,
        kind: 'ember',
        side: e.side,
        owner: e,
        square: true,
        turn: true,
        tile: id,
      });
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
    },
  },
  // he names his colour, and it catches fire
  colour: {
    start(S, e, m) {
      e.yaw = yawOf(S.hero.x - e.x, S.hero.z - e.z);
      e.tele = S.tele({ side: e.side, owner: e, heavy: true, time: e.pd, shape: 'board', light: m.light, r: HALF, off: 0 }, 0, 0, 0);
      e.tele.locked = true;
    },
    windup(S, e, m) {
      S.flash(e, e.pd - e.pT, m.pow);
    },
    fire(S, e, m) {
      S.zone({
        x: 0,
        z: 0,
        r: HALF,
        shape: 'board',
        light: m.light,
        life: m.burn,
        dmg: 5,
        every: 0.45,
        tick: 0.12,
        kind: 'light',
        side: e.side,
        owner: e,
        turn: true,
      });
      S.emit('colour', { ent: e, light: m.light, time: m.burn });
    },
  },
  // the battlements
  castle: {
    start(S, e, m) {
      const T = S.hero;
      e.yaw = yawOf(T.x - e.x, T.z - e.z);
      e.plan = m.walls.map((w) => {
        const len = Math.max(w.hw, w.hd) * 2,
          th = Math.min(w.hw, w.hd) * 2 + 0.5,
          up = w.hd > w.hw;
        const Q = S.tele(
          { side: e.side, owner: null, heavy: false, time: e.pd, shape: 'lane', len, w: th, off: 0 },
          up ? w.x : w.x + len / 2,
          up ? w.z + len / 2 : w.z,
          up ? 0 : Math.PI / 2,
        );
        Q.locked = true;
        return Q;
      });
    },
    windup(S, e, m) {
      for (const Q of e.plan) {
        Q.prog = e.pT / Q.time;
        Q.left = Q.time - e.pT;
      }
      S.flash(e, e.pd - e.pT, m.pow);
    },
    fire(S, e, m) {
      for (const Q of e.plan) S.teleEnd(Q, true);
      e.plan = null;
      S.emit('land', { ent: e, x: e.x, z: e.z, power: 4, r: 3.2 });
      for (const w of m.walls) {
        hitAll(S, e, m, (t) => Math.abs(t.x - w.x) < w.hw + t.r * 0.6 && Math.abs(t.z - w.z) < w.hd + t.r * 0.6);
        S.raise(w, e);
      }
    },
    cancel(S, e) {
      if (e.plan) for (const Q of e.plan) S.teleEnd(Q, false);
      e.plan = null;
    },
  },
  // his own wall, sent down the file at whoever thinks he can stand behind it for ever (S3's idea). It breaks everything on its way, takes along whom it hits, and costs him his cover
  ram: {
    // m.W: a wall that stands already. Without one he raises it himself while he draws back, and until it stands he stays on your file
    start(S, e, m) {
      const W = m.W,
        c = W.c;
      e.yaw = W.yaw;
      const Q = S.tele(
        {
          side: e.side,
          owner: e,
          heavy: true,
          time: e.pd,
          shape: 'lane',
          len: W.L,
          w: (W.X ? c.hd : c.hw) * 2 + 0.2,
          off: 0,
          travels: true,
        },
        W.X ? c.x + W.s * 0.5 : c.x,
        W.X ? c.z : c.z + W.s * 0.5,
        W.yaw,
      );
      Q.locked = !W.up;
      e.plan = [Q];
    },
    windup(S, e, m, dt) {
      const Q = e.plan[0],
        W = m.W,
        H = S.hero;
      if (W.up) {
        const a = W.X ? 'z' : 'x',
          st = clamp(H[a] - e[a], -3 * dt, 3 * dt);
        if (e.pt < 0.42) {
          const c = wallAt(e, W.X, W.s, st);
          if (c && fits(S, c)) {
            e[a] += st;
            W.c = c;
            W.L = far(S, c, W.X, W.s);
            S.teleSet(Q, W.X ? c.x + W.s * 0.5 : c.x, W.X ? c.z : c.z + W.s * 0.5, Q.yaw);
            Q.len = W.L;
          }
        } else {
          W.up = false;
          Q.locked = true;
          S.emit('lock', { ent: e, tele: Q });
          W.c = S.raise(W.c, e);
        }
      } else if (W.c.gone) {
        S.cancel(e);
        S.stagger(e, null, 1.0);
        return;
      } // whoever breaks the wall first lets him fall into the empty air
      Q.prog = e.pT / Q.time;
      Q.left = e.pd - e.pT + reach(S, W) / RAM.v;
    },
    fire(S, e, m) {
      const W = m.W,
        c = W.c,
        Q = e.plan[0];
      e.plan = null;
      Q.prog = 1;
      const F = (c.fly = {
        c,
        Q,
        by: e,
        m,
        dx: W.X ? W.s : 0,
        dz: W.X ? 0 : W.s,
        half: W.X ? c.hd : c.hw,
        v: 7,
        run: 0,
        L: W.L,
        hit: new Set(),
        W,
      });
      (S.flying ||= []).push(F);
      S.emit('ram', { on: 'go', ent: e, id: c.id, x: c.x, z: c.z, dx: F.dx, dz: F.dz, half: F.half, len: F.L });
    },
    cancel(S, e) {
      if (e.plan) for (const Q of e.plan) S.teleEnd(Q, false);
      e.plan = null;
    },
  },
  // she stands in the middle, and everything turns around her
  rays: {
    fire(S, e, m) {
      e.R = S.rayStar({ side: e.side, owner: e, x: e.x, z: e.z, yaw: e.rayYaw, n: m.n, w: m.lw, r0: m.r0, om: 0, dmg: m.dmg });
      e.fixed0 = e.fixed;
      e.fixed = true;
    },
    active(S, e, m, dt) {
      // slowly, faster, a breath, and back the other way
      const R = e.R,
        u = e.pT / e.pd,
        s = m.dir;
      const k = u < 0.52 ? smooth(u / 0.1) * smooth((0.52 - u) / 0.05) : u < 0.6 ? 0 : -smooth((u - 0.6) / 0.08) * 1.12;
      R.om = s * m.om * k;
      R.next = u > 0.45 && u < 0.6 ? -s : 0;
      e.yaw = wrap(e.yaw + s * (k || 0.1) * 5.5 * dt);
      e.x = R.x;
      e.z = R.z;
      e.trapT = (e.trapT ?? 1.5) - dt;
      if (e.trapT <= 0 && u < 0.93) {
        e.trapT = 2.3;
        S.trap(e, e.x, e.z, m.r0 + 1.1, 0.85, 16, { kind: 'spin', kb: 3.2 });
      } // nobody stays with her for long
    },
    after(S, e) {
      this.off(S, e);
    },
    cancel(S, e) {
      this.off(S, e);
    },
    off(S, e) {
      if (e.R) {
        S.rayEnd(e.R);
        e.R = null;
      }
      e.fixed = !!e.fixed0;
      e.trapT = undefined;
    },
  },
});

// ------------------------------------------------------------------------------------------------ what each of them does with it
function* tour(e, S, h) {
  const N = 5 + (S.level > 1 ? 1 : 0),
    seen = new Set(),
    key = (i, j) => j * 8 + i,
    W = 0.17,
    A = 0.42,
    Rr = 0.09,
    beat = W + A + Rr;
  let at = [tileOf(e.x), tileOf(e.z)];
  const pick = (from, lead) => {
    const T = S.hero,
      ax = clamp(T.x + T.vx * lead, -11, 11),
      az = clamp(T.z + T.vz * lead, -11, 11);
    let best = null,
      bs = 1e9;
    for (const [a, b] of L8) {
      const i = from[0] + a,
        j = from[1] + b;
      if (i < 0 || j < 0 || i > 7 || j > 7 || seen.has(key(i, j))) continue;
      if (S.cols.some((c) => !c.gone && Math.hypot(c.x - tileMid(i), c.z - tileMid(j)) < 1.5)) continue;
      const s = Math.hypot(tileMid(i) - ax, tileMid(j) - az) + h.R() * 1.6;
      if (s < bs) {
        bs = s;
        best = [i, j];
      }
    }
    return best;
  };
  const tell = (q, time) => {
    const T = S.tele(
      { side: e.side, owner: null, heavy: true, time, shape: 'lane', len: TILE, w: TILE, off: 0, square: true },
      tileMid(q[0]),
      tileMid(q[1]) + TILE / 2,
      0,
    );
    T.locked = true;
    S.support.later(
      time,
      (p) => {
        T.prog = p;
        T.left = time * (1 - p);
      },
      (cut) => S.teleEnd(T, !cut && !e.dead && e.stag <= 0),
    );
    return T;
  };
  seen.add(key(at[0], at[1]));
  yield* h.wait(0.25);
  let a = pick(at, 0.5);
  if (!a) return;
  seen.add(key(a[0], a[1]));
  const first = 0.5 + A;
  tell(a, first);
  for (let n = 0; n < N && a; n++) {
    let b = null;
    if (n < N - 1) {
      b = pick(a, 0.55);
      if (b) {
        seen.add(key(b[0], b[1]));
        tell(b, (n ? beat - Rr : first) + Rr + W + A);
      }
    }
    yield* h.act('tour', { to: a, w: n ? W : 0.5, a: A, r: Rr, burn: 5.5 + (N - n) * beat });
    if (S.over) return;
    a = b;
  }
  // and the last one is meant for you
  yield* h.act('leap', { w: 0.42, a: 0.5, r: 0.1, exact: true, slam: 3.5, dmg: 26, pow: 4, h: 7 });
  S.stagger(e, null, 1.9);
  while (e.stag > 0) yield;
}
function* colour(e, S, h) {
  const light = S.squareLight,
    time = 7.5 + S.level * 0.5;
  const H = S.hero;
  let far = null,
    fs = -1e9;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++)
      if (((i + (7 - j)) % 2 === 1) === light && (j < 2 || ((i < 2 || i > 5) && j < 5))) {
        const x = tileMid(i),
          z = tileMid(j);
        if (S.cols.some((c) => !c.gone && Math.hypot(c.x - x, c.z - z) < 1.5)) continue;
        const s = Math.min(15, Math.hypot(x - H.x, z - H.z)) - Math.max(0, z + 3) * 0.7 + h.R() * 3;
        if (s > fs) {
          fs = s;
          far = [x, z];
        }
      } // the high side of the room: a sniper wants to be seen
  if (far) yield* h.act('hop', { to: far, w: 0.22, a: 0.62, r: 0.1, high: 3.4 });
  yield* h.act('colour', { light, burn: time });
  const T1 = S.t + time;
  const mine = (i, j) => ((i + (7 - j)) % 2 === 1) === light;
  while (S.t < T1 - 0.6 && !S.over) {
    if (h.d() < 2.3) {
      yield* h.act('sweep', { r: 0.2 });
      yield* h.act('hop');
    }
    // onto a square of his colour, far from you, from which a diagonal runs close by you
    const T = S.hero;
    let best = null,
      bs = 1e9;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++)
        if (mine(i, j)) {
          const x = tileMid(i),
            z = tileMid(j),
            dx = T.x - x,
            dz = T.z - z,
            d = Math.hypot(dx, dz),
            run = Math.hypot(x - e.x, z - e.z);
          if (d < 6 || S.cols.some((c) => !c.gone && Math.hypot(c.x - x, c.z - z) < 1.4)) continue;
          const off = Math.abs(Math.abs(dx) - Math.abs(dz)) * 0.7071;
          const s = Math.abs(off - 1.2) + run * 0.35 + Math.max(0, z - 3) * 0.45 + h.R() * 1.5;
          if (s < bs) {
            bs = s;
            best = [x, z];
          }
        }
    if (best)
      for (let s = 0; s < 1.1 && Math.hypot(best[0] - e.x, best[1] - e.z) > 0.18; s += 1 / 120) {
        h.go(best[0] - e.x, best[1] - e.z, Math.min(1, Math.hypot(best[0] - e.x, best[1] - e.z) * 1.2));
        h.look(yawOf(best[0] - e.x, best[1] - e.z), 1.5);
        yield;
      }
    yield* h.act('quick', { w: 0.58, track: 0, r: 0.3, still: true });
    if (S.level > 1 && h.R() < 0.5) yield* h.act('quick', { w: 0.46, track: 0, r: 0.3, still: true });
  }
  yield* h.wait(1.1); // his fire is out, and so is he
}
// THE WALL FLIES. Which of his walls stands between him and you, with you on its file, a place for him behind it and a way for it to go? {c, X: it is thin along x, s: which way, sx, sz: where he stands, yaw, L: how far}
export const RAM = { wait: 1.1, every: 8, v: 19 };
const reach = (S, W) => {
  const H = S.hero,
    c = W.c;
  return Math.max(0, (W.X ? H.x - c.x : H.z - c.z) * W.s - 0.5 - H.r);
};
// how far it goes: up to the wall, or to the first column that holds
const far = (S, c, X, s) => {
  let L = HALF - 0.55 - (X ? c.x : c.z) * s;
  for (const q of S.cols)
    if (q !== c && !q.gone && q.hp >= 99) {
      const al = (X ? q.x - c.x : q.z - c.z) * s,
        la = Math.abs(X ? q.z - c.z : q.x - c.x);
      if (al > 0.3 && la < (X ? c.hd : c.hw) + (q.r || (X ? q.hd : q.hw)) * 0.8) L = Math.min(L, al - (q.r || (X ? q.hw : q.hd)) - 0.5);
    }
  return L;
};
const wallAt = (e, X, s, d = 0) => ({
    x: X ? e.x + s * 1.55 : e.x + d,
    z: X ? e.z + d : e.z + s * 1.55,
    hw: X ? 0.5 : 2.3,
    hd: X ? 2.3 : 0.5,
  }),
  fits = (S, w) =>
    Math.abs(w.x) + w.hw < HALF &&
    Math.abs(w.z) + w.hd < HALF &&
    !S.cols.some((c) => !c.gone && Math.abs(c.x - w.x) < w.hw + (c.r || c.hw) + 0.05 && Math.abs(c.z - w.z) < w.hd + (c.r || c.hd) + 0.05);
export function behind(S, e) {
  const H = S.hero;
  if (S.level < 2 || S.blind || S.o.gentle || S.over || H.dead) return null;
  let best = null,
    bs = 1e9;
  for (const c of S.cols) {
    if (!c.made || c.gone || c.pawn || c.fly || c.by !== e) continue;
    const X = c.hd > c.hw,
      half = X ? c.hd : c.hw,
      s = Math.sign(X ? H.x - c.x : H.z - c.z),
      gap = Math.abs(X ? H.x - c.x : H.z - c.z),
      off = Math.abs(X ? H.z - c.z : H.x - c.x);
    if (off > half + 0.2 || gap < 0.7 || (X ? e.x - c.x : e.z - c.z) * s > -0.3) continue;
    const sx = X ? c.x - s * 1.45 : c.x,
      sz = X ? c.z : c.z - s * 1.45;
    if (
      !inRoom(sx, sz, e.r) ||
      S.cols.some(
        (q) => q !== c && !q.gone && Math.abs(q.x - sx) < (q.r || q.hw) + e.r * 0.8 && Math.abs(q.z - sz) < (q.r || q.hd) + e.r * 0.8,
      )
    )
      continue;
    const L = far(S, c, X, s);
    if (L < 3 || L < gap - 0.5) continue;
    const d = Math.hypot(sx - e.x, sz - e.z);
    if (d < bs) {
      bs = d;
      best = { c, X, s, sx, sz, yaw: X ? yawOf(s, 0) : yawOf(0, s), L };
    }
  }
  return best;
}
/** a turn of the rook's: he walks behind it and drives both fists into it. True if he did */
export function* ram(e, S, h, W) {
  for (let s = 0; s < 1.3 && Math.hypot(W.sx - e.x, W.sz - e.z) > 0.22; s += 1 / 120) {
    if (W.c.gone) return false;
    h.go(W.sx - e.x, W.sz - e.z, clamp(Math.hypot(W.sx - e.x, W.sz - e.z) * 1.6, 0.3, 1.25));
    h.look(W.yaw, 2.2);
    yield;
  }
  const N = S.support.taking() ? null : behind(S, e);
  if (!N || N.c !== W.c || Math.hypot(W.sx - e.x, W.sz - e.z) > 0.7) return false;
  e.cds.ram = RAM.every;
  e.hide = 0;
  yield* h.act('ram', { W: N });
  return true;
}
/** ...and where none stands he raises one himself, right in front of his fists: {c, X, s, yaw, L, up: true}, or null when there is no room for it here */
export function bastion(S, e) {
  const H = S.hero;
  if (S.level < 2 || (S.level < 3 && !e.turned) || S.blind || S.o.gentle || S.over || H.dead) return null;
  const X = Math.abs(H.x - e.x) > Math.abs(H.z - e.z),
    s = Math.sign(X ? H.x - e.x : H.z - e.z) || 1;
  if (Math.abs(X ? H.z - e.z : H.x - e.x) > (Math.abs(X ? H.x - e.x : H.z - e.z) < 3.4 ? 1.6 : 4)) return null;
  const c = wallAt(e, X, s);
  if (!fits(S, c)) return null;
  const L = far(S, c, X, s);
  return L < 5 ? null : { c, X, s, yaw: X ? yawOf(s, 0) : yawOf(0, s), L, up: true };
}
/** every step of the simulation: how long you have been hiding, and the wall that is on its way */
export function walls(S, dt) {
  for (const e of S.ents)
    if (e.kind === 'r' && e.side === 'b' && e.brain && !e.dead)
      e.hide = behind(S, e) ? (e.hide || 0) + dt : Math.max(0, (e.hide || 0) - 2 * dt);
  if (S.flying)
    for (let i = S.flying.length - 1; i >= 0; i--) {
      const F = S.flying[i],
        { c, Q, m } = F,
        X = F.dx !== 0;
      if (c.gone) {
        S.teleEnd(Q, false);
        S.flying.splice(i, 1);
        continue;
      }
      F.v = Math.min(RAM.v, F.v + 70 * dt);
      const st = Math.min(F.v * dt, F.L - F.run);
      F.run += st;
      c.x += F.dx * st;
      c.z += F.dz * st;
      S.teleSet(Q, c.x + F.dx * 0.5, c.z + F.dz * 0.5, Q.yaw);
      Q.len = Math.max(0.05, F.L - F.run);
      Q.left = Math.max(0.01, reach(S, { c, X, s: X ? F.dx : F.dz }) / F.v);
      for (const q of S.cols)
        if (
          q !== c &&
          !q.gone &&
          q.hp < 99 &&
          Math.abs(q.x - c.x) < (q.r || q.hw) + (X ? 0.6 : F.half) &&
          Math.abs(q.z - c.z) < (q.r || q.hd) + (X ? F.half : 0.6)
        )
          S.breakCol(q, F.dx, F.dz, 5);
      for (const t of [...S.ents]) {
        if (t.side === F.by.side || t.dead || t.out || t.y > 1.3 || F.hit.has(t)) continue;
        const al = (t.x - c.x) * F.dx + (t.z - c.z) * F.dz,
          la = Math.abs(X ? t.z - c.z : t.x - c.x);
        if (la > F.half + t.r * 0.45 || al > 0.6 + t.r || al < -0.7) continue;
        const got = S.hurt(F.by, t, { dmg: m.dmg, poise: 0, pow: m.pow, kb: m.kb, kind: m.kind, dx: F.dx, dz: F.dz, move: m });
        if (got !== 'miss') F.hit.add(t);
      }
      if (F.run >= F.L - (F.hit.size ? 1.0 : 0.001)) {
        S.teleEnd(Q, false);
        S.flying.splice(i, 1);
        S.emit('ram', { on: 'end', ent: F.by, id: c.id, x: c.x + F.dx * 0.5, z: c.z + F.dz * 0.5, dx: F.dx, dz: F.dz, half: F.half });
        S.breakCol(c, F.dx, F.dz, 5);
      }
    }
}
function* castle(e, S, h) {
  const T = S.hero,
    files = Math.abs(T.x - e.x) > Math.abs(T.z - e.z) ? h.R() < 0.75 : h.R() < 0.25,
    s = h.R() < 0.5 ? 1 : -1,
    q = files
      ? [
          [-4.5, -5.2 * s],
          [4.5, 5.2 * s],
          [-4.5, 3.4 * s],
          [4.5, -3.4 * s],
        ]
      : [
          [-5.2 * s, -4.5],
          [5.2 * s, 4.5],
          [3.4 * s, -4.5],
          [-3.4 * s, 4.5],
        ];
  const walls = q
    .map(([x, z]) => ({ x, z, hw: files ? 0.5 : 2.3, hd: files ? 2.3 : 0.5 }))
    .filter(
      (w) =>
        !S.cols.some(
          (c) => !c.gone && Math.abs(c.x - w.x) < w.hw + (c.r || c.hw) + 0.2 && Math.abs(c.z - w.z) < w.hd + (c.r || c.hd) + 0.2,
        ) && !(Math.abs(e.x - w.x) < w.hw + e.r + 0.2 && Math.abs(e.z - w.z) < w.hd + e.r + 0.2),
    );
  yield* h.act('castle', { walls });
  for (let k = 0; k < 3 + (S.level > 1 ? 1 : 0) && !S.over; k++) {
    if (h.d() < 2.2) {
      yield* h.act('fist');
      yield* h.act('fist2');
    }
    yield* h.act('charge', { w: k ? 0.66 : 0.8, r: 0.35 });
    if (e.stag > 0) return;
    e.mem.crashed = false;
    const t = h.T(),
      byX = Math.abs(t.x - e.x) < Math.abs(t.z - e.z);
    for (let s = 0; s < 0.7 && Math.abs(byX ? t.x - e.x : t.z - e.z) > 0.8; s += 1 / 120) {
      h.go(byX ? t.x - e.x : 0, byX ? 0 : t.z - e.z);
      h.look();
      yield;
    }
  }
}
function* rays(e, S, h) {
  // through the middle of the room, in one line
  const x = clamp(S.hero.x * 0.25, -2.5, 2.5),
    z = clamp(S.hero.z * 0.25, -2.5, 2.5);
  if (Math.hypot(x - e.x, z - e.z) > 1.2) yield* h.goTo(x, z, 1.2, 1.5, 0.5, false);
  e.rayYaw = (h.R() * TAU) / 8;
  const n = S.level > 1 ? 8 : 6,
    m = { n, dir: h.R() < 0.5 ? 1 : -1, a: 5.6 + S.level * 0.4, om: 0.36 + S.level * 0.04, yaw: e.rayYaw };
  const time = e.moves.rays.w;
  const Q = S.tele(
    { side: e.side, owner: null, heavy: true, time, shape: 'rays', n, len: 30, w: e.moves.rays.lw, r0: e.moves.rays.r0, off: 0 },
    e.x,
    e.z,
    e.rayYaw,
  );
  Q.locked = true;
  S.support.later(
    time,
    (p) => {
      Q.prog = p;
      Q.left = time * (1 - p);
      Q.x = Q.px = e.x;
      Q.z = Q.pz = e.z;
    },
    (cut) => S.teleEnd(Q, !cut && e.mv?.name === 'rays'),
  );
  yield* h.act('rays', m);
  if (e.stag <= 0) yield* h.act('spin', { w: 0.42, r: 1.2 });
}
// while one of them is on, the stage is his: his army and his king hold their breath, so that you can read what he does
const staged = (gen) =>
  function* (e, S, h) {
    S.stageT = 14;
    yield* gen(e, S, h);
    S.stageT = 0;
  };
export const TURN = { n: staged(tour), b: staged(colour), r: staged(castle), q: staged(rays) };
