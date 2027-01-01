// HE WEARS YOUR COLOUR (notes/FAVOUR.md). You granted one of yours his wish, now he owes you one.
// Once in a fight, when a blow would finish you, it stops a hand's breadth away. The whole world stands still, and only one moves: he comes from where he really
// stands on the board, steps between, and whoever struck you flies back and lies open. He strikes once himself, looks at you, and goes. Then you are even.
//   events: favour {n: 'call' | 'come' | 'hit' | 'even', kind, from, dx, dz (the way he goes), x0, z0 (where he comes in), x1, z1 (where he stops), wait, way (seconds), ent, foe}
import { HALF, clamp, lerp, outCubic, turnTo, yawOf, dist } from './util.js';
import { FOE } from './moves.js';
import { brain } from './brains.js';

const sqN = (s) => (typeof s === 'string' ? s.charCodeAt(0) - 97 + ((s.charCodeAt(1) - 49) << 3) : s),
  WAIT = 0.42,
  OPEN = 2.5,
  HEAL = 20,
  EDGE = HALF - 0.7;
// way: seconds. h: how high. clip: what his body does on the way, stop: when he is there. then: his own blow
const HOW = {
  p: { way: 0.36, h: 2.6, clip: 'enter', stop: 'bash', then: ['recapture', { dmg: 24, poise: 30 }] },
  n: { way: 0.46, h: 5.4, clip: 'leap', stop: 'leap', then: ['rear', { dmg: 40, poise: 40 }] },
  b: { way: 0.36, h: 0, clip: 'line', stop: 'sweep', then: ['quick', { dmg: 38, poise: 30 }] },
  r: { way: 0.4, h: 0, clip: 'charge', stop: 'light1', then: ['slam', { dmg: 44, poise: 50 }] },
  q: { way: 0.28, h: 0, clip: 'line', stop: 'light3', then: ['line', { dmg: 46, poise: 40 }] },
};

export class Favour {
  constructor(S, list, at = 0.25) {
    this.S = S;
    this.t = -1;
    this.used = false;
    this.at = at;
    this.who = null;
    this.ent = null;
    this.set(list);
  }
  /** the game outside goes on: he stands somewhere else now, or somebody else has picked up the strip. The nearest one first: he is the one who comes */
  set(list) {
    const S = this.S,
      q = (list || [])[0];
    if (this.used) return;
    const kind = q && String(q.kind).toLowerCase(),
      from = q && sqN(q.square ?? q.from),
      here = S.support.sq,
      df = (here & 7) - (from & 7),
      dr = (here >> 3) - (from >> 3),
      n = Math.hypot(df, dr);
    if (!q || !HOW[kind] || !n) {
      this.who = null;
      return;
    }
    this.who = { id: q.id, kind, from, dx: df / n, dz: -dr / n };
    // his body is there from the beginning, outside the walls: that moment is no time to build one
    if (this.ent?.kind !== kind) {
      const i = S.ents.indexOf(this.ent),
        s = FOE[kind].stats;
      if (i >= 0) S.ents.splice(i, 1);
      this.ent = S.ent({
        kind,
        side: 'w',
        role: 'ally',
        favour: true,
        out: true,
        hp: 999,
        maxHp: 999,
        r: s.r,
        speedMax: s.speed,
        accel: s.accel,
        height: s.height,
        mass: s.mass,
        poise: s.poise,
        maxPoise: s.poise,
        front: 1,
        moves: FOE[kind],
        st: s,
        turn: s.turn,
      });
    }
    S.place(this.ent, -this.who.dx * EDGE, -this.who.dz * EDGE, yawOf(this.who.dx, this.who.dz));
  }
  get ready() {
    return !!this.who && !this.used;
  }
  get holds() {
    return this.t >= 0;
  } // the world stands still: whoever draws it goes by the real clock now
  /** would this blow finish him? Then it does not land */
  stops(h0, dmg, src, h) {
    const S = this.S;
    if (this.holds) return true;
    if (!this.ready || S.over || h0.held || S.t < 0.5) return false;
    const left = h0.hp - dmg;
    if (h.dot && left > 0) return false;
    if (left > 0 && left / h0.maxHp >= this.at) return false;
    this.call(src, h);
    return true;
  }
  call(src, h) {
    const S = this.S,
      H = S.hero,
      e = this.ent,
      w = this.who,
      how = HOW[w.kind];
    this.used = true;
    this.t = 0;
    const A = (this.foe = src?.moves && !src.dead && !src.out ? src : S.foe && !S.foe.dead ? S.foe : S.nearestFoe(H)),
      d = A ? dist(A, H) || 1 : 1,
      u = (this.u = A ? { x: (A.x - H.x) / d, z: (A.z - H.z) / d } : { x: -w.dx, z: -w.dz });
    const m = clamp(A ? d * 0.5 : 1.6, H.r + e.r * 0.7, 2.3),
      x1 = clamp(H.x + u.x * m, -11, 11),
      z1 = clamp(H.z + u.z * m, -11, 11);
    // from the wall on his side, along the true line. Is it too near for a run, he comes over it
    const L = Math.min(
        Math.abs(w.dx) > 1e-3 ? (Math.sign(w.dx) * EDGE + x1) / w.dx : 99,
        Math.abs(w.dz) > 1e-3 ? (Math.sign(w.dz) * EDGE + z1) / w.dz : 99,
      ),
      l = clamp(L, 0.5, 26);
    this.x0 = x1 - w.dx * l;
    this.z0 = z1 - w.dz * l;
    this.x1 = x1;
    this.z1 = z1;
    this.h = Math.max(how.h, l < 4.5 ? 3.6 : 0);
    this.way = how.way + 0.012 * Math.max(0, l - 8);
    S.emit('slowmo', { scale: 0.02, time: (WAIT + this.way) * 1000 + 30 });
    this.say('call');
  }
  say(n, o) {
    const w = this.who;
    this.S.emit('favour', {
      n,
      kind: w.kind,
      from: w.from,
      dx: w.dx,
      dz: w.dz,
      x0: this.x0,
      z0: this.z0,
      x1: this.x1,
      z1: this.z1,
      wait: WAIT,
      way: this.way,
      ent: this.ent,
      foe: this.foe,
      u: this.u,
      x: this.x1,
      z: this.z1,
      ...o,
    });
  }
  /** true: nobody else moves */
  step(dt) {
    if (this.t < 0) return false;
    const S = this.S,
      e = this.ent,
      how = HOW[e.kind];
    for (const q of S.ents) {
      q.px = q.x;
      q.py = q.y;
      q.pz = q.z;
      q.pyaw = q.yaw;
    }
    for (const p of S.projs) {
      p.px = p.x;
      p.pz = p.z;
    }
    this.t += dt;
    if (this.t < WAIT) return true;
    const k = clamp((this.t - WAIT) / this.way),
      g = e.kind === 'n' || e.kind === 'p' ? k : lerp(k, outCubic(k), 0.35);
    if (e.out) {
      e.out = false;
      e.inv = 99;
      S.place(e, this.x0, this.z0, yawOf(this.x1 - this.x0 || 0.01, this.z1 - this.z0));
      e.ghost = true;
      e.action = this.h > how.h ? 'enter' : how.clip;
      e.phase = 'active';
      e.at = 0;
      this.say('come');
    }
    e.at += dt;
    e.pt = k;
    e.x = lerp(this.x0, this.x1, g);
    e.z = lerp(this.z0, this.z1, g);
    e.y = this.h * 4 * k * (1 - k);
    if (k > 0.45) e.yaw = turnTo(e.yaw, yawOf(this.u.x, this.u.z), 16 * dt);
    if (k < 1) return true;
    this.t = -1;
    this.there(e, how);
    return true;
  }
  there(e, how) {
    const S = this.S,
      H = S.hero,
      A = this.foe,
      u = this.u;
    e.y = 0;
    e.ghost = false;
    e.yaw = yawOf(u.x, u.z);
    e.action = how.stop;
    e.phase = 'recover';
    e.at = 0;
    e.pt = 0;
    // what was in the air goes out, whoever was about to strike has to begin again (an army outside has been announced: it still shoots)
    for (const T of [...S.teles]) if (T.side === 'b' && T.owner && T.live) S.teleEnd(T, false);
    for (const R of [...S.rays]) if (R.side === 'b') S.rayEnd(R);
    for (const R of S.rings) if (R.side === 'b') S.emit('ringEnd', { ring: R });
    S.rings = S.rings.filter((R) => R.side !== 'b');
    for (const p of S.projs) if (p.side === 'b') p.dead = true;
    for (const f of S.ents)
      if (f.side === 'b' && !f.dead && !f.out && f !== A) {
        if (f.mv && !(f.y > 0.05)) {
          S.cancel(f);
          S.idle(f);
          f.brain?.reset();
        }
        const d = dist(f, H);
        if (d < 6 && !f.boss && !f.fixed) S.push(f, (f.x - H.x) / (d || 1), (f.z - H.z) / (d || 1), 3);
      }
    if (A && !A.dead) {
      if (A.mv) S.cancel(A);
      A.guard = 0;
      A.dash = null;
      A.y = 0;
      A.held = false;
      A.yaw = yawOf(-u.x, -u.z);
      A.hurt = { t: 0, dx: u.x, dz: u.z, power: 4 };
      S.stagger(A, null, A.boss ? 1.9 : OPEN);
      if (!A.boss && !A.fixed) S.push(A, u.x, u.z, 4.4 * Math.sqrt(Math.max(1, A.mass)));
    }
    if (H.mv) S.cancel(H);
    H.dash = null;
    H.stag = H.stun = 0;
    H.y = 0;
    S.idle(H);
    H.inv = Math.max(H.inv, 1.5);
    S.push(H, -u.x, -u.z, 1.4);
    S.heal(H, HEAL);
    S.lastHurt = -9;
    this.say('hit');
    S.emit('slowmo', { scale: 0.3, time: 460 });
    e.brain = friend(e, S);
  }
}

// He is there: he strikes once where you struck, or for you; then a look, and he goes the way he came
const friend = brain(function* (e, S, h) {
  const F = S.favour,
    how = HOW[e.kind];
  for (let s = 0; s < 0.5; s += 1 / 120) {
    e.action = how.stop;
    e.phase = 'recover';
    e.at += 1 / 120;
    e.pt = s / 0.5;
    yield;
  }
  S.idle(e);
  const f = F.foe && !F.foe.dead ? F.foe : S.nearestFoe(e);
  if (f) {
    for (let s = 0; s < 0.7 && (h.off() > 0.2 || (h.d() > 2.4 && e.kind !== 'b' && e.kind !== 'q')); s += 1 / 120) {
      h.look(undefined, 2);
      if (h.d() > 2.4 && e.kind !== 'b' && e.kind !== 'q') h.go(f.x - e.x, f.z - e.z, 1.5);
      yield;
    }
    yield* h.act(how.then[0], how.then[1]);
  }
  F.even();
  for (let s = 0; s < 0.75; s += 1 / 120) {
    e.yaw = turnTo(e.yaw, yawOf(S.hero.x - e.x, S.hero.z - e.z), 9 / 120);
    yield;
  }
  e.goes = { t: 0, w: 0, to: [clamp(F.x0, -11.2, 11.2), clamp(F.z0, -11.2, 11.2)] };
  for (;;) yield;
});
Favour.prototype.even = function () {
  if (this.done) return;
  this.done = true;
  this.say('even', { x: this.ent.x, z: this.ent.z });
};
