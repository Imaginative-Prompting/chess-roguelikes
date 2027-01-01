// A hand that plays the fight: for the demo, and to balance the game with thousands of fights.
//   skill 1 = sees everything, dodges at the last moment.   0.3 = slow, forgets, panics.
import { HALF, TAU, clamp, fx, fz, yawOf, wrap, dist, inRoom, snapYaw, steer, distToPath } from './util.js';
import { SCRIPTS } from './scripts.js';

export class Auto {
  constructor(S, skill = 0.85, rng) {
    this.S = S;
    this.skill = skill;
    this.rng = rng || S.rng.fork('auto');
    this.I = { mx: 0, mz: 0, ax: 0, az: 0, aim: false, light: false, heavy: false, dash: false, call: false, ult: false };
    this.t = 0;
    this.seen = new Map();
    this.side = 1;
    this.sideT = 0;
    this.wait = 0;
    this.press = 0;
    this.charge = 0;
  }
  // how good is it to stand at x,z in the next moment? (lower = better)
  risk(x, z, T) {
    const S = this.S,
      e = S.hero;
    let r = 0;
    for (const t of S.teles)
      if (t.live && t.side !== 'w' && t.left < T && this.knows(t) && S.inTele(t, x, z, e.r + 0.25)) r += 10 + (T - t.left) * 4;
    for (const p of S.projs)
      if (p.side === 'b') {
        const dx = x - p.x,
          dz = z - p.z,
          al = (dx * p.vx + dz * p.vz) / p.speed;
        if (al > -0.5 && al < p.speed * T && Math.abs(dx * p.vz - dz * p.vx) / p.speed < e.r + p.r + 0.3) r += 6;
      }
    for (const q of S.zones) if (q.side !== 'w' && S.inZone(q, x, z, e.r)) r += q.turn ? 5 : 3;
    for (const R of S.rays)
      if (R.side === 'b') {
        const t = S.rayTime(R, x, z, e.r);
        if (t < T) r += 8 + (T - t) * 5;
      }
    for (const f of S.ents)
      if (!f.dead && f.side === 'b' && f.phase === 'active' && f.mv && f.mv.hit && Math.hypot(x - f.x, z - f.z) < 3) r += 2;
    const m = HALF - 1.2;
    r += Math.max(0, Math.abs(x) - m) * 2 + Math.max(0, Math.abs(z) - m) * 2;
    for (const c of S.cols)
      if (!c.gone && (c.r ? Math.hypot(x - c.x, z - c.z) < c.r + 0.6 : Math.abs(x - c.x) < c.hw + 0.6 && Math.abs(z - c.z) < c.hd + 0.6))
        r += 2;
    return r;
  }
  // where he comes to stand: nobody walks into a giant. Right at his feet, under his arm, no blade reaches
  stop(f, e, x, z) {
    const R = f.r + e.r,
      d = Math.hypot(x - f.x, z - f.z);
    return f.r < 1.5 || d >= R ? [x, z] : d < 0.05 ? [f.x, f.z + R] : [f.x + ((x - f.x) / d) * R, f.z + ((z - f.z) / d) * R];
  }
  // only for whoever watches: behind a king who is nine metres high nobody sees him (the camera looks from the south)
  hid(f, x, z) {
    return this.S.patient && f.height > 5 && z < f.z + 0.4 && Math.abs(x - f.x) < 2.7 ? 1 : 0;
  }
  // the castled king: some storm the pawns in front of him first, some beat his rook first
  siege(front) {
    const B = this.S.boss,
      e = this.S.hero;
    if (!B?.castled || !B.shield) return null;
    if (this.storms === undefined) this.storms = this.rng() < 0.5;
    if (!this.storms || (front && front.stag > 0.5)) return null;
    let c = null,
      bd = 1e9;
    for (const q of B.shield)
      if (!q.gone) {
        const d = Math.hypot(q.x - e.x, q.z - e.z);
        if (d < bd) {
          bd = d;
          c = q;
        }
      }
    if (!c) return B.torn >= 3 && !B.e.checked ? B.e : null;
    return { x: c.x, z: c.z, r: c.r, vx: 0, vz: 0, stag: 0.7, guard: 0, yaw: 0, phase: 'loop', role: 'add', kind: 'wall' };
  }
  // to the place O, round the king and not through him, and not between him and the wall
  round(K, O) {
    const S = this.S,
      e = S.hero,
      R = (K.body ?? K.r) + e.r + 0.12,
      W = HALF - e.r - 0.02,
      line = (x, z) => {
        const A = x - e.x,
          B = z - e.z,
          L = Math.hypot(A, B) || 1,
          u = A / L,
          v = B / L,
          q = (K.x - e.x) * u + (K.z - e.z) * v;
        return { u, v, L, hit: q > 0 && q < L && Math.abs((K.z - e.z) * u - (K.x - e.x) * v) < R };
      };
    let g = line(O.x, O.z);
    if (g.hit) {
      let b = null,
        bs = 1e9;
      for (const s of [1, -1]) {
        const X = K.x - g.v * s * (R + 0.4),
          Z = K.z + g.u * s * (R + 0.4),
          x = clamp(X, -W, W),
          z = clamp(Z, -W, W),
          c = Math.hypot(x - e.x, z - e.z) + Math.hypot(O.x - x, O.z - z) + (Math.hypot(X - x, Z - z) < 0.5 ? 0 : 50);
        if (c < bs) {
          bs = c;
          b = [x, z];
        }
      }
      g = line(b[0], b[1]);
    }
    const kx = K.x - e.x,
      kz = K.z - e.z,
      kd = Math.hypot(kx, kz) || 1,
      into = (g.u * kx + g.v * kz) / kd;
    let x = g.u,
      z = g.v;
    if (kd < R + 0.3 && into > 0) {
      x -= (into * kx) / kd;
      z -= (into * kz) / kd;
      const n = Math.hypot(x, z) || 1;
      x /= n;
      z /= n;
    }
    return steer(S.cols, e, x, z, 1.8);
  }
  // THEY TAKE BACK (support.js): how deep does this place lie in the line of one who is ready to take back through him?
  thread(f, x, z) {
    const S = this.S;
    let m = 0;
    for (const s of S.support.guards())
      if (s.kind !== 'n')
        m = Math.max(m, S.support.width(s, true) / 2 + S.hero.r * 0.8 + 0.1 - distToPath(x, z, S.support.line(s, f.x, f.z, true)).d);
    return m;
  }
  // whoever has understood it strikes from beside the thread: the nearest place around him that lies on none (the demo always shows it)
  aside(f, gap, dt) {
    const S = this.S,
      e = S.hero;
    if (f !== S.foe || e.mv || gap > 3 || f.stag > 0.9 || !S.support.guards().length) return null;
    this.wise ??= S.patient;
    if (!this.wise || (this.thread(f, e.x, e.z) <= 0 && this.thread(f, f.x + (e.x - f.x) * 0.72, f.z + (e.z - f.z) * 0.72) <= 0.1)) {
      this.asideT = 0;
      return null;
    }
    if ((this.asideT = (this.asideT || 0) + dt) > 1.1) {
      if (this.asideT > 2.2) this.asideT = 0;
      return null;
    }
    const R = f.r + e.r + 1.1,
      R1 = f.r + e.r + 0.35,
      a0 = Math.atan2(e.x - f.x, e.z - f.z);
    let best = null,
      bs = 1e9;
    for (let i = -7; i <= 7; i++) {
      const a = a0 + i * 0.26,
        sx = Math.sin(a),
        sz = Math.cos(a),
        x = f.x + sx * R,
        z = f.z + sz * R;
      if (!inRoom(x, z, e.r + 0.1) || this.thread(f, x, z) > 0) continue;
      const s = Math.abs(i) + this.risk(x, z, 0.5) * 2 + Math.max(0, this.thread(f, f.x + sx * R1, f.z + sz * R1)) * 9;
      /* (his blow carries him nearer: there it should be clean, too) */ if (s < bs) {
        bs = s;
        best = [x - e.x, z - e.z];
      }
    }
    return best;
  }
  reads(b) {
    b.auto ??= this.rng() < this.skill * 1.1;
    return b.auto;
  }
  // he needs a moment to notice something
  knows(t) {
    if (!this.seen.has(t.id))
      this.seen.set(
        t.id,
        this.S.t + (0.12 + (1 - this.skill) * 0.38) * (0.7 + this.rng() * 0.6) + (this.rng() > 0.4 + this.skill * 0.6 ? 0.5 : 0),
      );
    return this.S.t >= this.seen.get(t.id);
  }
  // Most people jump as soon as they are sure, and that is early. Only now and then, and the better ones more often, somebody waits for the glint
  nerve(t) {
    if (!this.leads) this.leads = new Map();
    if (!this.leads.has(t.id)) {
      const w = this.rng() < this.skill * this.skill * 0.6;
      this.leads.set(t.id, w ? 0.08 + this.rng() * 0.1 : 0.21 + this.rng() * (0.1 + (1 - this.skill) * 0.22));
    }
    return this.leads.get(t.id);
  }
  update(dt) {
    const S = this.S,
      e = S.hero,
      I = this.I;
    this.t += dt;
    I.light = I.heavy = I.dash = I.call = I.ult = false;
    I.mx = I.mz = 0;
    I.aim = false;
    if (S.over || e.dead) return I;
    if (S.boss?.e.grab) {
      if ((this.press -= dt) <= 0) {
        I.light = true;
        this.press = 0.2 + (1 - this.skill) * 0.32;
      }
      return I;
    }
    const run = S.boss && S.ents.find((a) => a.promoRun && !a.dead && a.z < 8.5 && dist(a, e) < 10),
      front = S.foe && !S.foe.dead ? S.foe : null,
      base = front && !S.boss && S.ents.find((a) => a.covers === front && !a.dead && !a.out),
      f = run || this.siege(front) || (base && this.reads(base) ? base : front || S.nearestFoe(e));
    if (!f) return I; // (a pawn that runs must be stopped, and a chain is attacked at its base, if you know the book)
    const O = S.boss?.e.offer;
    if (O) {
      // he offers a draw. Whoever has little left takes it (PEACE: below which part of his life); the demo lets everybody read, then it plays on
      this.takes ??= !S.patient && (e.kind === 'p' ? e.hp / e.maxHp : 0.35 + e.hp / e.maxHp) < 0.3;
      if (!O.open || O.t < (S.patient ? 6.2 : 3.6)) return I;
      const K = S.boss.e,
        tx = this.takes ? O.x : K.x,
        tz = this.takes ? O.z : K.z,
        X = tx - e.x,
        Z = tz - e.z,
        D = Math.hypot(X, Z) || 1;
      if (this.takes) {
        if (D > 0.4) {
          const w = this.round(K, O);
          I.mx = w.x;
          I.mz = w.z;
        }
        return I;
      }
      I.aim = true;
      I.ax = X / D;
      I.az = Z / D;
      if (D - K.r - e.r > (e.kind === 'b' ? 9 : 1.8)) {
        const w = steer(S.cols, e, X / D, Z / D, 1.8);
        I.mx = w.x;
        I.mz = w.z;
      } else if ((this.press -= dt) <= 0) {
        I.light = true;
        this.press = 0.3;
      }
      return I;
    }
    const cr = S.boss?.crown;
    if (cr?.mode === 'fly' && !e.dash && !e.held) {
      // his crown comes flying: the good ones strike it out of the air, the demo always
      cr.auto ??= this.rng() < (S.patient ? 1 : 0.15 + this.skill * this.skill * 0.6);
      const y = cr.auto ? cr.meets(e) : null,
        w = cr.when(e.x, e.z);
      if (y !== null && w < 0.5) {
        I.aim = true;
        I.ax = fx(y);
        I.az = fz(y);
        if (w < (e.kind === 'b' ? 0.3 : 0.17) && !e.mv) I.light = this.tap = !this.tap;
        return I;
      }
    }
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = 1 + this.rng() * 2;
      if (this.rng() < 0.5) this.side = -this.side;
    }
    if (this.wait > 0) this.wait -= dt;
    if (S.patient && S.boss && !S.boss.lifted && S.boss.e.mv?.name === 'grab') {
      I.light = !e.mv && (this.press -= dt) <= 0;
      if (I.light) this.press = 0.2;
      return I;
    } // the demo shows everything once: he looks up too late
    const th = S.threat(e, 0.15),
      known = th && (!th.tele || this.knows(th.tele));
    const dx = f.x - e.x,
      dz = f.z - e.z,
      d = Math.hypot(dx, dz) || 1,
      gap = d - f.r - e.r;
    // 1. get out of it: at the last moment, if he has the nerve
    if (known) {
      const nerve =
        th.tele && !th.ring && !th.ray ? this.nerve(th.tele) : 0.1 + (1 - this.skill) * 0.16 + (th.ring ? 0.02 : 0) - (th.ray ? 0.04 : 0);
      if (th.left < nerve + 0.02 && e.charges > 0 && this.wait <= 0) {
        let best = 0,
          bs = 1e9;
        for (let i = 0; i < 16; i++) {
          const y = (i * TAU) / 16,
            D = e.st.dash;
          const [x, z] = this.stop(f, e, e.x + fx(y) * D, e.z + fz(y) * D);
          const toF = Math.hypot(x - f.x, z - f.z);
          const want = e.kind === 'b' ? 9 : 2.6;
          const s =
            this.risk(x, z, 0.6) * 3 +
            this.hid(f, x, z) * 2.5 +
            Math.abs(toF - want) * 0.5 +
            (inRoom(x, z, 0.6) ? 0 : 6) +
            this.rng() * (1 - this.skill) * 6;
          if (s < bs) {
            bs = s;
            best = y;
          }
        }
        I.mx = fx(best);
        I.mz = fz(best);
        I.dash = true;
        this.wait = 0.24;
        return I;
      }
      if (th.left > 0.3 || e.charges === 0) {
        // walk out of it if there is time
        let best = null,
          bs = this.risk(e.x, e.z, 1.2);
        for (let i = 0; i < 12; i++) {
          const y = (i * TAU) / 12;
          const L = Math.min(3, e.st.speed * Math.max(0.15, th.left * 0.8));
          const [x, z] = this.stop(f, e, e.x + fx(y) * L, e.z + fz(y) * L);
          const s =
            this.risk(x, z, 1.2) + this.hid(f, x, z) * 0.4 + Math.abs(Math.hypot(x - f.x, z - f.z) - (e.kind === 'b' ? 10 : 3)) * 0.12;
          if (s < bs - 0.5) {
            bs = s;
            best = y;
          }
        }
        if (best !== null && this.skill > 0.45 && (e.kind === 'b' || th.left > 0.45)) {
          I.mx = fx(best);
          I.mz = fz(best);
          if (e.kind === 'b' && !e.mv) I.light = th.left > 0.4;
          return I;
        }
      }
    }
    // 1b. the floor burns under him, or the blades are turning: he looks for the nearest good place
    if (this.placeT > 0) this.placeT -= dt;
    const burn = S.zones.some((q) => q.side !== 'w' && S.inZone(q, e.x, e.z, e.r)),
      R = S.rays.find((r) => r.side === 'b'),
      rd = R ? Math.hypot(e.x - R.x, e.z - R.z) : 0;
    if ((burn && !(gap < 2.4 && (f.stag > 0 || e.mv))) || (R && rd > R.r0 - 0.2)) {
      if (!(this.placeT > 0) || !this.place) {
        this.placeT = 0.12 + (1 - this.skill) * 0.2;
        let bs = 1e9;
        this.place = null;
        for (let i = 0; i < 16; i++)
          for (const L of [0, 1.3, 2.4, 3.6, 5]) {
            if (!L && i) continue;
            const y = (i * TAU) / 16,
              x = e.x + fx(y) * L,
              z = e.z + fz(y) * L;
            if (!inRoom(x, z, 0.7)) continue;
            const toF = Math.hypot(x - f.x, z - f.z),
              s =
                this.risk(x, z, 0.35 + L / e.st.speed) * 2 +
                this.hid(f, x, z) * 1.5 +
                L * 0.5 +
                Math.abs(toF - (e.kind === 'b' ? 9 : R ? (S.teles.some((t) => t.trap && t.live) ? R.r0 + 2 : 1.6) : 3)) * 0.35 +
                this.rng() * (1 - this.skill) * 3;
            if (s < bs) {
              bs = s;
              this.place = [x, z];
            }
          }
      }
      const p = this.place,
        px = p ? p[0] - e.x : 0,
        pz = p ? p[1] - e.z : 0,
        pd = Math.hypot(px, pz);
      if (pd > 0.25) {
        I.aim = false;
        I.mx = px / pd;
        I.mz = pz / pd;
        if (R && known && th.ray && th.left < 0.16 && e.charges > 0 && this.wait <= 0) {
          I.dash = true;
          this.wait = 0.3;
        }
        return I;
      }
    }
    // 1c. the last rank is lit: a pawn knows what to do
    if (S.last?.on && e.kind === 'p' && !e.mv && !(known && th.left < 0.5)) {
      const K = S.boss.e;
      let bx = e.x,
        bs = 1e9;
      for (let x = -10.5; x <= 10.5; x += 1.5) {
        const s = Math.abs(x - e.x) * 0.35 + Math.max(0, 5 - Math.hypot(x - K.x, S.last.z - K.z)) * 3 + this.risk(x, S.last.z, 1.2);
        if (s < bs) {
          bs = s;
          bx = x;
        }
      }
      const px = bx - e.x,
        pz = S.last.z + 0.4 - e.z,
        n = Math.hypot(px, pz);
      if (n > 0.3) {
        const w = steer(S.cols, e, px / n, pz / n, 1.8);
        I.mx = w.x;
        I.mz = w.z;
        if (n > 5 && e.charges > 0 && this.wait <= 0 && this.rng() < 0.05) I.dash = true;
      }
      return I;
    }
    I.aim = true;
    I.ax = dx / d;
    I.az = dz / d;
    const danger = known && th.left < 0.34,
      openT = f.stag > 0 ? f.stag : f.action === 'crash' ? f.pd - f.pT : f.phase === 'recover' && f.mv ? f.pd - f.pT : f.mv ? 0 : 0.35,
      open0 = openT > 0.12 || f.kind === 'b';
    this.openFor = open0 ? (this.openFor || 0) + dt : 0;
    // a human needs a moment to see the gap, and now and then he just waits
    if (!e.mv && this.lull > 0) this.lull -= dt;
    if (e.mv?.end && !this.wasEnd) this.lull = this.rng() * (1 - this.skill) * 1.1;
    this.wasEnd = !!e.mv?.end;
    const open = open0 && this.openFor > (1 - this.skill) * 0.42 && !(this.lull > 0);
    // 2. the big things
    if (S.gauge >= 1 && (f.stag > 0 || open) && gap < 9 && !danger) {
      I.ult = this.tap = !this.tap;
      return I;
    }
    if (S.support.ready().length && (f.stag > 0.4 || (open && this.rng() < 0.06))) I.call = true;
    if (e.riposte > 0 && this.press <= 0) {
      I.light = true;
      this.press = 0.08;
      return I;
    }
    if (this.press > 0) {
      this.press -= dt;
    }
    const go = (x, z) => {
      const n = Math.hypot(x, z) || 1,
        w = steer(S.cols, e, x / n, z / n, 1.8);
      I.mx = w.x;
      I.mz = w.z;
    };
    const guard = f.guard > 0 && Math.abs(wrap(yawOf(-dx, -dz) - f.yaw)) < 0.95,
      free = e.drawn > S.t && e.heavyN > 0 && !e.mv && !danger; // (free: his special is drawn already, for nothing)
    // 3. each form its way
    if (e.kind === 'b') {
      const k = snapYaw(yawOf(dx, dz), 4, 0.5),
        sx = -fz(k),
        sz = fx(k),
        off = -(dx * sx + dz * sz); // sideways onto his diagonal
      // a bishop has no home: two or three shots, then he is on another diagonal
      if (this.spotT > 0) this.spotT -= dt;
      const P = this.spot,
        bad = P && Math.abs(Math.abs(P[0] - f.x) - Math.abs(P[1] - f.z)) > 2.2;
      if (!P || !(this.spotT > 0) || bad) {
        this.spotT = 1.5 + this.rng() * 1.3;
        let bs = 1e9;
        this.spot = null;
        for (const a of [1, 3, 5, 7])
          for (const L of [6.5, 8.5, 10.5]) {
            const x = f.x + Math.sin((a * TAU) / 8) * (L + f.r),
              z = f.z + Math.cos((a * TAU) / 8) * (L + f.r);
            if (Math.abs(x) > 10.4 || Math.abs(z) > 10.4) continue;
            const way = Math.hypot(x - e.x, z - e.z),
              s =
                Math.abs(way - 5.5) * 0.45 +
                Math.max(0, Math.min(Math.abs(x), Math.abs(z)) - 7) * 1.2 +
                this.risk(x, z, 1) * 1.5 +
                (Math.hypot((x + e.x) / 2 - f.x, (z + e.z) / 2 - f.z) < f.r + 2.2 ? 4 : 0) +
                this.rng() * 2;
            if (s < bs) {
              bs = s;
              this.spot = [x, z];
            }
          }
      }
      const Q = this.spot,
        qx = Q ? Q[0] - e.x : 0,
        qz = Q ? Q[1] - e.z : 0,
        qd = Math.hypot(qx, qz);
      if (gap < 4.6) go(-dx + -dz * this.side * 0.6, -dz + dx * this.side * 0.6);
      else if (qd > 0.7) {
        go(qx, qz);
        if (qd > 4 && gap < 9 && e.charges > 1 && this.wait <= 0 && !e.mv && this.rng() < 0.03) {
          I.dash = true;
          this.wait = 0.4;
          return I;
        }
      } else if (Math.abs(off) > 0.3) go(-sx * off, -sz * off);
      else go(-dz * this.side * 0.2, dx * this.side * 0.2);
      if (e.mv?.name === 'heavy') {
        I.heavy = !danger && e.charge < 1;
      } else if ((f.stag > 0.9 || openT > 0.8 || free) && !danger && gap > 2) I.heavy = true;
      else I.light = !danger;
      return I;
    }
    if (S.patient && f.height > 5 && e.kind !== 'b' && e.mv?.name !== 'heavy' && !danger && gap < 5) {
      // who watches wants to see him: round to the front, by the shorter way
      if (dz > -0.4 && Math.abs(dx) < 4.4) this.side = dx >= 0 ? 1 : -1;
      if (this.hid(f, e.x, e.z)) {
        const inw = clamp((gap - 1.7) * 0.8, -1, 1);
        go((dx / d) * inw - (dz / d) * this.side, (dz / d) * inw + (dx / d) * this.side);
        return I;
      }
    }
    if (e.mv?.name === 'heavy' && e.mv.hold) {
      I.heavy = e.charge < 0.98 && !danger && (gap < 7 || e.charge < 0.4);
      if (gap > 5) go(dx, dz);
      return I;
    }
    const reach = e.kind === 'q' ? 3.6 : e.kind === 'r' ? 2.8 : 2.8;
    if (!danger && (open || guard || f.role === 'add')) {
      if (e.kind === 'p') {
        if (guard && gap < 6.5 && !e.mv) {
          I.heavy = true;
          return I;
        }
        if (((openT > 0.85 && gap > 2.2) || free) && gap < 7 && !e.mv) {
          I.heavy = true;
          return I;
        }
      }
      if (e.kind === 'n' && e.heavyN > 0 && !e.mv) {
        const s = SCRIPTS.leap.spots(S, e).best;
        if (s && !this.hid(f, s[0], s[1]) && Math.hypot(s[0] - f.x, s[1] - f.z) < 2.6 && (openT > 0.5 || guard || free)) {
          I.heavy = true;
          return I;
        }
      }
      if (e.kind === 'q' && e.heavyN > 0 && (gap > 2.5 || free) && gap < 9 && !e.mv) {
        I.heavy = true;
        return I;
      }
      if (e.kind === 'r' && e.heavyN > 0 && (gap > 3 || free) && !e.mv && Math.min(Math.abs(dx), Math.abs(dz)) < 1.6) {
        I.heavy = true;
        return I;
      }
      if (e.mv?.name === 'heavy' && e.kind === 'r') {
        I.heavy = true;
        return I;
      }
      const by = this.aside(f, gap, dt);
      if (by && Math.hypot(by[0], by[1]) > 0.15) {
        go(by[0], by[1]);
        return I;
      }
      if (gap < reach) {
        I.light = true;
        return I;
      }
      go(dx, dz);
      return I;
    }
    if (e.mv?.name === 'heavy' && e.kind === 'r') {
      I.heavy = true;
      return I;
    }
    // 4. nothing to gain: circle, just out of reach, on a diagonal if you're a pawn
    const want = known ? 4.6 : 3.6,
      inw = clamp((gap - want) * 0.8, -1, 1);
    go((dx / d) * inw - (dz / d) * this.side * 0.8, (dz / d) * inw + (dx / d) * this.side * 0.8);
    return I;
  }
}
