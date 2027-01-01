// How the enemy thinks. Every brain is a generator: one yield = one step of the simulation.
// They have the character of their piece, they watch how you dodge, and they need a rest after a big blow: that is your window.
import { HALF, TAU, clamp, fx, fz, yawOf, wrap, turnTo, dist, inRoom, rayCol, steer } from './util.js';
import { TURN, RAM, behind, ram, bastion } from './turns.js';

class Brain {
  constructor(gen, e, S) {
    this.gen = gen;
    this.e = e;
    this.S = S;
    this.it = gen(e, S, helpers(e, S), false);
  }
  step(dt) {
    this.it.next(dt);
  }
  reset(why) {
    this.it = this.gen(this.e, this.S, helpers(this.e, this.S), true, why);
  } // after a stagger he collects himself
}

function helpers(e, S) {
  const R = S.rng,
    dt = 1 / 120;
  const T = () => S.targetOf(e) || S.hero;
  const h = {
    T,
    R,
    d: () => dist(e, T()) - T().r - e.r, // the gap between the two
    yawT: (lead = 0) => {
      const t = T();
      return yawOf(t.x + t.vx * lead - e.x, t.z + t.vz * lead - e.z);
    },
    off: () => Math.abs(wrap(h.yawT() - e.yaw)),
    look: (y = h.yawT(), k = 1) => {
      e.yaw = turnTo(e.yaw, y, e.turn * k * dt);
    },
    go: (x, z, sp = 1) => {
      // walk in a direction, around things
      let n = Math.hypot(x, z);
      if (n < 1e-4) return;
      x /= n;
      z /= n;
      const w = steer(S.cols, e, x, z);
      e.wx = w.x * e.speedMax * sp;
      e.wz = w.z * e.speedMax * sp;
    },
    rest: (a, b) => (a + (b - a) * R()) * S.lv.rest * S.diff.rest * S.slack * (1 + 0.5 * S.novice),
    calm: () => e.role !== 'add' || !S.ents.some((o) => o !== e && !o.dead && o.side === e.side && o.mv && o.phase !== 'recover'), // one at a time, please
    *wait(t) {
      for (let s = 0; s < t; s += dt) yield;
    },
    // stand your ground, watch him
    *watch(t, guard) {
      for (let s = 0; s < t; s += dt) {
        h.look();
        if (guard) e.guard = 0.12;
        yield;
      }
    },
    // around him at a distance
    *circle(t, gap, guard, sp = 0.55) {
      const side = R() < 0.5 ? 1 : -1;
      for (let s = 0; s < t; s += dt) {
        const t0 = T(),
          dx = t0.x - e.x,
          dz = t0.z - e.z,
          d = Math.hypot(dx, dz) || 1,
          g = d - t0.r - e.r;
        const inw = clamp((g - gap) * 0.7, -1, 1);
        h.go((dx / d) * inw - (dz / d) * side * 0.8, (dz / d) * inw + (dx / d) * side * 0.8, sp);
        h.look();
        if (guard) e.guard = 0.12;
        yield;
      }
    },
    *close(gap, tmax, sp = 1, guard) {
      for (let s = 0; s < tmax && h.d() > gap; s += dt) {
        const t = T();
        h.go(t.x - e.x, t.z - e.z, sp);
        h.look(undefined, 1.4);
        if (guard) e.guard = 0.12;
        yield;
      }
    },
    *back(gap, tmax, sp = 1) {
      for (let s = 0; s < tmax && h.d() < gap; s += dt) {
        const t = T();
        h.go(e.x - t.x, e.z - t.z, sp);
        h.look();
        yield;
      }
    },
    *goTo(x, z, tmax, sp = 1, eps = 0.35, turn = true) {
      for (let s = 0; s < tmax && Math.hypot(x - e.x, z - e.z) > eps; s += dt) {
        h.go(x - e.x, z - e.z, sp);
        h.look(turn ? yawOf(x - e.x, z - e.z) : undefined, 1.6);
        yield;
      }
    },
    // strike and see it through. opt.w = other windup
    *act(name, opt) {
      const m = e.moves[name];
      if (
        S.wily > 0 &&
        !(e.cds.feint > 0) &&
        R() < 0.26 * S.wily &&
        (opt?.w ?? m.w) >= 0.4 &&
        !m.script &&
        !m.quiet &&
        !S.blind &&
        m.hit &&
        (e.role === 'enemy' || e.role === 'guard')
      ) {
        yield* h.feint(m, opt);
        opt = { ...opt, w: Math.max(0.44, (opt?.w ?? m.w) * 0.8) };
      }
      S.begin(e, m, null, opt);
      do yield;
      while (e.mv);
    }, // (one breath at least: Zugzwang may strike him down the moment he begins, and a dead man must not think on and lay his next mark on the floor, where nobody ends it)
    // he draws back and does not strike. The steel never flashes in a feint: whoever waits for the flash is never fooled
    *feint(m, opt) {
      S.begin(e, m, null, opt);
      e.feintAt = Math.max(0.24, Math.min(e.pd * 0.72, e.pd - 0.09));
      e.told = true;
      e.fell = null;
      e.cds.feint = 4.5;
      do yield;
      while (e.mv);
      if (e.fell === null) return;
      if (e.fell) h.say('feinted', true);
      yield* h.watch(0.05 + 0.09 * R());
    }, // (he can't think while he strikes: the sim takes the blow back, see stepMove)
    more: (p) => R() < p + 0.28 * S.wily, // one more blow? A strong player strings them together
    lv: S.level + (S.wily > 0.5 ? 1 : 0), // ...and knows the tricks of the next level
    // the waiting move: whoever always dodges too early gets a blow that comes later (the floor still tells the truth)
    late: (name, p = 0.35) => {
      const m = e.moves[name];
      if (S.habit.n >= 3 && S.habit.early > 0.36 && R() < p) {
        h.say('late');
        return { w: m.w * 1.4 };
      }
      return undefined;
    },
    // where you usually go when you dodge
    side: () => {
      const H = S.habit;
      if (H.n < 5) return null;
      for (const k of ['left', 'right', 'back', 'fwd']) if (H[k] / H.n > 0.55) return k;
      return null;
    },
    say: (line, force) => {
      if (e.role === 'enemy' || e.role === 'guard' || e.role === 'boss') S.talk(e, line, force);
    },
    rnd: (...w) => {
      let s = 0;
      for (const x of w) s += x;
      let r = R() * s;
      for (let i = 0; i < w.length; i++) {
        r -= w[i];
        if (r <= 0) return i;
      }
      return w.length - 1;
    },
  };
  return h;
}

// ------------------------------------------------------------------------------------------------ PAWN
// Behind his shield nothing gets through from the front. Make him strike, or come from the side, or break it with a heavy blow.
// Nearly lost, he runs for your side of the room. If he gets there, he is a pawn no longer.
function* promoRun(e, S, h) {
  const m = e.mem;
  m.runs = (m.runs || 0) + 1;
  const x = clamp(e.x, -9, 9),
    T = { x, z: HALF - 0.9 };
  h.say('promo', true);
  yield* h.watch(0.45, true);
  S.emit('promoRun', { ent: e, x, z: T.z, on: true });
  e.promoRun = true;
  let s = 0;
  const lim = 6;
  let stop = 0;
  for (; s < lim && e.z < HALF - 1.6; s += 1 / 120) {
    h.go((x - e.x) * 0.6, 1, 0.98);
    h.look(yawOf(e.wx, e.wz), 3);
    yield;
    const H = S.hero,
      dz = H.z - e.z;
    if (!H.dead && dz > 0 && dz < e.r + H.r + 0.3 && Math.abs(H.x - e.x) < 0.75) {
      if ((stop += 1 / 120) > 0.22) {
        S.mark('!', 'Blockade', e, 6);
        e.promoRun = false;
        S.emit('promoRun', { ent: e, on: false });
        yield* h.act(h.R() < 0.5 ? 'bash' : 'stab', { w: 0.55 });
        return;
      }
    } else stop = 0; // you stand in front of him: he does not get past
  }
  e.promoRun = false;
  S.emit('promoRun', { ent: e, on: false });
  if (e.z >= HALF - 1.7) {
    S.promote(e);
    for (;;) yield;
  }
}
function* pawn(e, S, h, again, why) {
  if (e.promoRun) {
    e.promoRun = false;
    S.emit('promoRun', { ent: e, on: false });
  }
  if (why === 'pressed') {
    e.guard = 0.3;
    yield* h.watch(0.18, true);
    if (h.d() < 1.6) yield* h.act('bash', { w: 0.25 });
  }
  if (why === 'up' && e.role !== 'add' && h.d() < 3.2 && h.R() < 0.6) yield* h.act(h.d() < 0.9 ? 'bash' : 'stab', { w: 0.46 }); // back on his feet, and at once at you
  if (why === 'passed') {
    for (let s = 0; s < 0.2 && h.off() > 0.5; s += 1 / 120) {
      h.look(undefined, 4.5);
      yield;
    }
    h.say('passant');
    yield* h.act('passant', { w: S.level > 2 ? 0.44 : 0.55 });
  } // whoever hurries past a pawn who knows the rules...
  const add = e.role === 'add';
  if (!again) yield* h.watch(add ? 0.4 + h.R() * 0.8 : 0.35, true);
  for (;;) {
    if (e.mem.runner && (e.mem.runs || 0) < 3 && e.z < HALF - 3) yield* promoRun(e, S, h);
    if (
      e.role === 'enemy' &&
      e.hp < e.maxHp * 0.55 &&
      (e.mem.runs || 0) < 2 &&
      e.z < HALF - 4 &&
      S.t > 4 &&
      (e.mem.runs ? h.R() < 0.35 : h.R() < 0.8)
    )
      yield* promoRun(e, S, h);
    yield* h.circle(h.rest(0.35, 0.85) * (add ? 2 : 1), 2.6, true);
    while (!h.calm()) yield* h.circle(0.3, 3.2, true);
    const d = h.d();
    if (d > 4.4) {
      if (h.R() < 0.55) yield* h.act('twostep', h.late('twostep'));
      else yield* h.close(2.2, 1.4, 1, true);
    }
    if (h.d() < 0.7 && h.R() < 0.6) {
      yield* h.act('bash');
      if (h.R() < 0.5) yield* h.act('stab', { w: 0.5 });
    } else if (h.d() < 3.4) {
      const k = h.rnd(3, 3, h.lv > 1 && !add ? 2 : 0.6);
      if (k === 0) yield* h.act('stab', h.late('stab'));
      else if (k === 1) {
        yield* h.act('cut', h.late('cut'));
        if (!add || h.lv > 1) yield* h.act('cut2');
        if (h.lv > 1 && !add && h.more(0.45)) yield* h.act('stab', { w: 0.42 });
      } else yield* h.act('twostep');
    } else yield* h.close(2.4, 0.8, 1, true); // neither near nor far: he comes
    yield* h.watch(h.rest(0.25, 0.5), false);
  }
}
// ------------------------------------------------------------------------------------------------ THE ONE WHO COVERS
// A pawn who covers somebody stands diagonally behind him, as on the board, and holds his shield. Take the one in front, and he takes back.
// Nobody covers him: attack a chain at its base.
function* coverer(e, S, h, again, why) {
  const m = e.mem,
    P = e.place;
  if (why === 'pressed') {
    e.guard = 0.3;
    yield* h.watch(0.18, true);
    if (h.d() < 1.6) yield* h.act('bash', { w: 0.3 });
  }
  for (;;) {
    const f = e.covers;
    if (!f || f.dead) {
      e.covers = null;
      yield* pawn(e, S, h, true);
      return;
    }
    if (e.leave) {
      yield* h.goTo(P.dx * 10.8, P.dz * 10.8, 3, 1.2);
      e.covers = null;
      e.flee = { t: 0, w: 0, to: [e.x, e.z] };
      for (;;) yield;
    }
    if (m.answer && S.t - m.answer < 1.2 && !(e.cds.back > 0) && h.calm()) {
      m.answer = 0;
      for (let s = 0; s < 0.09; s += 1 / 120) {
        h.look(undefined, 4);
        yield;
      }
      if (h.d() > 5) yield* h.close(4.4, 1.1, 1.3);
      if (h.d() > 7.5) continue;
      e.cds.back = h.rest(2.1, 2.9);
      yield* h.act('recapture');
      continue;
    }
    const x = clamp(f.x + P.dx * 2.1, -11, 11),
      z = clamp(f.z + P.dz * 2.1, -11, 11),
      dx = x - e.x,
      dz = z - e.z,
      d = Math.hypot(dx, dz);
    if (d > 0.4) h.go(dx, dz, clamp(d * 0.8, 0.35, 1.15));
    h.look();
    e.guard = 0.12;
    if (h.d() < 1.5 && !(e.cds.own > 0) && h.calm()) {
      e.cds.own = h.rest(2, 3);
      yield* h.act(h.R() < 0.5 ? 'cut' : 'stab');
    }
    yield;
  }
}
// ------------------------------------------------------------------------------------------------ KNIGHT
// Never where you look. Two ahead, one aside: learn the L and you know where it lands.
function* knight(e, S, h, again, why) {
  if (why === 'turn') yield* TURN.n(e, S, h);
  if (why === 'pressed') {
    if (h.off() > 2) yield* h.act('kick', { w: 0.24 });
    else yield* h.act('leap', { w: 0.3, r: 0.3, away: true });
    if (h.R() < 0.6) yield* h.act('leap', { w: 0.34 });
  }
  if (!again) yield* h.watch(0.3);
  for (;;) {
    const d = h.d(),
      behind = h.off() > 2 && d < 1.9;
    if (behind && h.R() < 0.75) {
      yield* h.act('kick');
      yield* h.watch(h.rest(0.3, 0.6));
      continue;
    }
    const k = d > 5 ? h.rnd(5, 0, 3, 1.5) : d > 2.2 ? h.rnd(3, 2, 2, 1) : h.rnd(1.6, 4, 0.4, 0);
    if (k === 0) {
      const n = 1 + (h.R() < 0.45 + h.lv * 0.12 ? 1 : 0) + (h.lv > 1 && h.R() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) yield* h.act('leap', { w: i ? 0.3 : 0.5, r: i < n - 1 ? 0.16 : 0.85, exact: i === n - 1 && n > 1 });
      if (n > 1) yield* h.watch(h.rest(0.35, 0.7));
    } else if (k === 1) {
      if (d > 1.6) yield* h.close(1.4, 0.9);
      if (h.R() < 0.7) {
        yield* h.act('sweep', h.late('sweep'));
        if (h.d() < 3.4 && h.R() < 0.75) {
          yield* h.act('sweep2');
          if (h.lv > 1 && h.more(0.4)) yield* h.act('rear', { w: 0.46 });
        }
      } else yield* h.act('rear', h.late('rear'));
    } else if (k === 2) yield* h.act('hookCharge' in e.moves ? 'hookCharge' : 'charge');
    else yield* h.close(2, 1.2);
    yield* h.circle(h.rest(0.45, 0.95), 3.4, false, 0.7);
  }
}
// ------------------------------------------------------------------------------------------------ BISHOP
// Runs until you stand on his diagonal, far away. If you get to him he has almost nothing.
function* bishop(e, S, h, again, why) {
  const spot = () => {
    // a place from which you are on a diagonal, with room between us
    const t = h.T();
    let best = null,
      bs = 1e9;
    for (let i = 0; i < 4; i++)
      for (const L of [8, 10.5, 13, 15.5]) {
        const y = TAU / 8 + (i * TAU) / 4,
          x = t.x + fx(y) * L * 0.7071 * 1.4142,
          z = t.z + fz(y) * L * 0.7071 * 1.4142;
        if (!inRoom(x, z, 0.9)) continue;
        if (S.cols.some((c) => !c.gone && Math.hypot(c.x - x, c.z - z) < 1.6)) continue;
        const run = Math.hypot(x - e.x, z - e.z),
          past = Math.abs((t.x - e.x) * (z - e.z) - (t.z - e.z) * (x - e.x)) / (run || 1),
          cross = run > 2 && past < 2.5 && (x - e.x) * (t.x - e.x) + (z - e.z) * (t.z - e.z) > 0 ? 9 : 0;
        const s = run + cross - L * 0.35 + h.R() * 2.5;
        if (s < bs) {
          bs = s;
          best = [x, z];
        }
      }
    return best;
  };
  // two hops, then he is out of breath: that is when you get him
  const M = e.mem;
  M.hops ??= 2;
  M.hopT ??= 0;
  const can = () => {
    const t = S.t;
    if (t - M.hopT > 3.2) M.hops = 2;
    return M.hops > 0;
  };
  function* flee() {
    let n = 0;
    while (can() && n < 2 && h.d() < 5.5) {
      M.hops--;
      M.hopT = S.t;
      n++;
      yield* h.act('hop');
    }
    return n;
  }
  let shots = 0;
  function* shoot(w) {
    if (h.d() > 2.6) {
      yield* h.act('quick', { w });
      return true;
    }
    return false;
  }
  if (why === 'turn') {
    yield* TURN.b(e, S, h);
    M.hops = 0;
    M.hopT = S.t;
  } else if (!again) yield* h.watch(0.25);
  else {
    M.hops = Math.max(M.hops, 1);
    yield* flee();
    if (why === 'pressed') yield* shoot(0.45);
    else if (h.d() > 3.4 && h.R() < 0.6) {
      yield* h.act('aim');
      shots++;
    }
  }
  for (;;) {
    const d = h.d();
    if (d < 3) {
      // you got to him: bayonet, or gone, and a shot on the way
      const f = can();
      if (!f || h.R() < 0.4) yield* h.act('sweep', { r: f ? 0.2 : 0.75 });
      if (yield* flee()) {
        if (M.hops <= 0 && h.d() > 3) {
          if (h.R() < 0.4) h.say('aim');
          yield* h.act('aim', h.late('aim', 0.3));
          shots++;
        } else if (h.R() < 0.75) yield* shoot(0.5);
      } else yield* h.back(5, 0.7); // out of breath, but far away: now he takes his time. This is what he lives for
      continue;
    }
    const p = spot();
    if (p) {
      for (let s = 0; s < 1.5 && Math.hypot(p[0] - e.x, p[1] - e.z) > 0.5 && h.d() > 2.4; s += 1 / 120) {
        h.go(p[0] - e.x, p[1] - e.z);
        h.look(yawOf(p[0] - e.x, p[1] - e.z), 1.5);
        yield;
      }
    }
    if (h.d() < 2.4) continue;
    // hidden behind something? smoke him out
    const t = h.T(),
      y = h.yawT(),
      D = dist(e, t),
      cover = S.cols.some((c) => {
        if (c.gone) return false;
        const r = rayCol(e.x, e.z, fx(y), fz(y), c, 0.1);
        return r >= 0 && r < D;
      });
    if ((cover && h.R() < 0.75) || (shots > 1 && h.R() < 0.22)) {
      h.say('smoke');
      yield* h.act('censer');
      yield* h.watch(h.rest(0.1, 0.4));
      if (h.R() < 0.5) {
        shots = 0;
        continue;
      }
    }
    const near = h.d() < 6.5,
      k = near ? h.rnd(1, 4, 1.6) : h.rnd(5, h.lv > 1 ? 2.4 : 1.2, h.lv > 1 ? 1.4 : 0.6);
    if (k === 0) {
      if (h.R() < 0.3) h.say('aim');
      yield* h.act('aim', h.late('aim', 0.3));
      shots++;
      if (h.R() < 0.3 + h.lv * 0.15 && h.d() > 3) yield* h.act('quick');
    } else if (k === 1) {
      yield* h.act('quick');
      if (h.d() > 2.6) yield* h.act('quick', { w: 0.42 });
      if (h.lv > 2) yield* h.act('quick', { w: 0.38 });
      shots++;
    } else yield* h.act('cross');
    yield* h.watch(h.rest(0.3, 0.7));
  }
}
// ------------------------------------------------------------------------------------------------ ROOK
// Slow, straight, unstoppable. Get him to run into the wall.
function* rook(e, S, h, again, why) {
  if (why === 'turn') yield* TURN.r(e, S, h);
  if (why === 'pressed') yield* h.act('slam', { w: 0.54 });
  if (!again) yield* h.watch(0.45);
  let n = 0;
  for (;;) {
    const free = !(e.cds.ram > 0) && !S.support.taking();
    if (e.hide > RAM.wait && free) {
      const W = behind(S, e);
      if (W && (yield* ram(e, S, h, W))) {
        yield* h.circle(h.rest(0.4, 0.85), 2.4, false, 0.6);
        continue;
      }
    } // you have been standing behind his wall for a while
    const d = h.d(),
      B = free ? bastion(S, e) : null;
    if (d < 2.4) {
      const k = h.rnd(3, 2.6, B && n > 0 ? 1.7 : 0);
      n++;
      if (k === 2) {
        e.cds.ram = RAM.every;
        yield* h.act('ram', { W: B, w: 1.05 });
      } else if (k === 0) {
        yield* h.act('fist', h.late('fist'));
        if (h.R() < 0.8) yield* h.act('fist2');
        if (h.lv > 1 && h.more(0.4) && h.d() < 3) yield* h.act('slam', { w: 0.54 });
      } else yield* h.act('slam', h.late('slam'));
    } else {
      // step onto your rank or file, whichever is nearer
      const t = h.T();
      const dx = t.x - e.x,
        dz = t.z - e.z,
        byX = Math.abs(dx) < Math.abs(dz);
      for (let s = 0; s < 1.5 && Math.abs(byX ? h.T().x - e.x : h.T().z - e.z) > 0.8 && h.d() > 2.2; s += 1 / 120) {
        const q = h.T();
        h.go(byX ? q.x - e.x : (q.x - e.x) * 0.15, byX ? (q.z - e.z) * 0.15 : q.z - e.z);
        h.look();
        yield;
      }
      if (h.d() < 2.2) continue;
      const W = e.cds.ram > 0 || S.support.taking() ? null : bastion(S, e),
        k = h.rnd(5, h.lv > 1 ? 2.6 : 1.4, 1.2, W ? 5 : 0);
      if (k === 3) {
        e.cds.ram = RAM.every;
        yield* h.act('ram', { W, w: 1.05 });
      } else if (k === 0) {
        yield* h.act('charge', h.late('charge', 0.25));
        if (e.mem.crashed) {
          e.mem.crashed = false;
          h.say('crash');
        }
        n++;
        if (h.lv > 1 && h.more(0.35) && h.d() > 3) yield* h.act('charge', { w: 0.6 });
      } else if (k === 1) yield* h.act('cannon');
      else yield* h.close(1.8, 1.8);
    }
    yield* h.circle(h.rest(0.4, 0.85), 2.4, false, 0.6);
  }
}
// The one that wants to be taken (mostly a rook). No guard, no thought for tomorrow. Behind him somebody is waiting for the line.
const RECKLESS = {
  r: ['charge', ['fist', 'fist2'], 'slam'],
  q: ['line', ['cut1', 'cut2'], 'spin'],
  p: ['twostep', ['cut', 'cut2'], 'stab'],
  n: ['leap', ['sweep', 'sweep2'], 'rear'],
  b: ['aim', ['sweep'], 'quick'],
};
function* sacrifice(e, S, h, again) {
  const [far, pair, one] = RECKLESS[e.kind] || RECKLESS.p;
  e.front = 1;
  e.sacrifice = true;
  if (!again) yield* h.watch(0.5);
  for (;;) {
    if (e.hp < e.maxHp * 0.3 && !e.mem.offer) {
      e.mem.offer = true;
      h.say('takeme', true);
      S.mark('!?', 'Sacrifice', e, 0);
      e.action = 'offer';
      for (let s = 0; s < 2.4 && e.hurt.t > 0.05; s += 1 / 120) {
        h.look();
        yield;
      }
    }
    if (h.d() > 3) {
      if (e.kind !== 'r' && e.kind !== 'n' && h.R() < 0.4) yield* h.close(2, 1);
      yield* h.act(far, { w: Math.max(0.6, e.moves[far].w * 0.85) });
    } else if (h.R() < 0.5) for (let i = 0; i < pair.length; i++) yield* h.act(pair[i], i === pair.length - 1 ? { r: 1.2 } : undefined);
    else yield* h.act(one, { r: 1.3 });
    yield* h.watch(h.rest(0.5, 0.8));
  }
}
// ------------------------------------------------------------------------------------------------ QUEEN
// All eight lines. Between them you are safe.
function* queen(e, S, h, again, why) {
  if (why === 'turn') yield* TURN.q(e, S, h);
  if (why === 'pressed') {
    yield* h.act('spin', { w: 0.36, r: 0.35 });
    if (h.R() < 0.6) yield* h.act('line', { w: 0.4 });
  }
  if (!again) yield* h.watch(0.3);
  let calls = 0;
  for (;;) {
    const d = h.d(),
      low = e.hp < e.maxHp * 0.5;
    if (low && !calls && h.lv > 1) {
      calls++;
      yield* h.act('beckon');
    }
    const k = d > 5 ? h.rnd(4, 0, 2.4, 1) : d > 2 ? h.rnd(3, 3, 1.4, 0) : h.rnd(1, 4, 0.5, 0);
    if (k === 0) {
      const n = 2 + (low ? 1 : 0) + (h.lv > 2 ? 1 : 0);
      for (let i = 0; i < n; i++) yield* h.act('line', { w: i ? 0.43 : 0.58, r: i < n - 1 ? 0.12 : 0.8 });
    } else if (k === 1) {
      yield* h.close(1.6, 0.8);
      yield* h.act('cut1', h.late('cut1'));
      yield* h.act('cut2');
      if (h.d() < 3.2) {
        if (h.R() < 0.6) yield* h.act('spin');
        else {
          yield* h.act('cut1', { w: 0.33 });
          yield* h.act('cut2', { r: 0.7 });
        }
      } else yield* h.act('line', { w: 0.42, r: 0.7 });
    } else if (k === 2) yield* h.act('fan', h.late('fan'));
    else yield* h.close(3, 0.9);
    yield* h.circle(h.rest(0.35, 0.75), 4, false, 0.75);
  }
}
// our own men who came to help
function* ally(e, S, h) {
  yield* h.watch(0.3);
  for (;;) {
    const f = S.nearestFoe(e);
    if (!f) {
      yield* h.wait(0.3);
      continue;
    }
    if (h.d() > 1.8) yield* h.close(1.5, 2.4, 1, true); // (he used to walk up, walk round him and walk up again: he hardly ever struck)
    if (h.d() < 2.4) {
      if (h.R() < 0.5) yield* h.act('stab', { dmg: 11, poise: 9 });
      else {
        yield* h.act('cut', { dmg: 9, poise: 7 });
        if (f.stag > 0.5 || h.R() < 0.3) yield* h.act('cut2', { dmg: 9, poise: 7 });
      }
    }
    yield* h.circle(1.0 + h.R() * 1.0, 2.6, true);
  }
}
const B = (gen) => (e, S) => new Brain(gen, e, S);
export { B as brain };
export const BRAINS = {
  p: B(pawn),
  cover: B(coverer),
  n: B(knight),
  b: B(bishop),
  r: B(rook),
  q: B(queen),
  sacrifice: B(sacrifice),
  ally: B(ally),
};
export { helpers, B };
