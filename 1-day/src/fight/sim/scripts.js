// Moves that are more than a swing: leaps, charges, lines, the brilliant moves.
//   start / windup(dt) / fire / active(dt) / after (recover begins) / recover(dt) / end / cancel       all get (S = sim, e = who, m = move)
import {
  HALF,
  TILE,
  TAU,
  clamp,
  lerp,
  smooth,
  outQuad,
  fx,
  fz,
  yawOf,
  wrap,
  turnTo,
  dist,
  inRoom,
  snapYaw,
  boltPath,
  distToPath,
  tileMid,
  pushOut,
} from './util.js';

const L8 = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
].map(([x, z]) => [x * TILE, z * TILE]);
const free = (S, x, z, r) =>
  inRoom(x, z, r) && !S.cols.some((c) => !c.gone && Math.hypot(c.x - x, c.z - z) < (c.r || Math.max(c.hw, c.hd)) + r * 0.6);

// a landing: everything around it is hit, the floor remembers
function slam(S, e, m, r = m.slam, dmg = m.dmg) {
  let n = 0;
  S.emit('land', { ent: e, x: e.x, z: e.z, power: m.pow, r });
  for (const t of S.ents) {
    if (t.dead || t.out || t.side === e.side || t.y > 1.7) continue;
    const d = Math.hypot(t.x - e.x, t.z - e.z);
    if (d > r + t.r) continue;
    const nx = d > 0.05 ? (t.x - e.x) / d : fx(e.yaw),
      nz = d > 0.05 ? (t.z - e.z) / d : fz(e.yaw);
    if (
      S.hurt(e, t, {
        dmg: dmg * (d < r * 0.55 ? 1 : 0.8),
        poise: m.poise || 0,
        pow: m.pow,
        kb: m.kb,
        kind: m.kind,
        dx: nx,
        dz: nz,
        move: m,
        melee: true,
        soft: false,
      }) === 'hit'
    )
      n++;
  }
  for (const c of S.cols)
    if (!c.gone && Math.hypot(c.x - e.x, c.z - e.z) < r + (c.r || c.hw) * 0.5)
      S.breakCol(c, Math.sign(c.x - e.x), Math.sign(c.z - e.z), m.pow);
  if (n >= 2 && e.side === 'w') {
    S.mark('!', 'Fork', e, 1);
    S.powers.on('fork', e);
  }
  return n;
}
const arc = (t, h) => h * 4 * t * (1 - t);

export const SCRIPTS = {
  // --------------------------------------------------------------------------- the knight's leap (hero): one of eight places
  leap: {
    spots(S, e) {
      const T = S.nearestFoe(e),
        I = S.in;
      let best = null,
        bs = 1e9;
      const all = [];
      // Two ahead, one aside. Whoever stands nearer than that makes the L smaller: he comes down ON him, not behind him
      const D = T ? Math.hypot(T.x + T.vx * 0.4 - e.x, T.z + T.vz * 0.4 - e.z) : 9,
        to = T ? Math.abs(wrap(yawOf(T.x - e.x, T.z - e.z) - e.aimYaw)) : 9,
        K = T && (!I.aim || to < 0.8) ? clamp(D / 6.7, 0.42, 1) : 1;
      const ax = e.x + fx(e.aimYaw) * 6.7 * K,
        az = e.z + fz(e.aimYaw) * 6.7 * K;
      for (const [ox, oz] of L8) {
        const x = e.x + ox * K,
          z = e.z + oz * K;
        if (!inRoom(x, z, 0.8)) continue;
        all.push([x, z]);
        let s = Math.hypot(x - ax, z - az);
        if (T) {
          const near = Math.hypot(x - T.x - T.vx * 0.4, z - T.z - T.vz * 0.4);
          s = I.aim ? s * 0.8 + near * 0.45 : near;
        }
        if (s < bs) {
          bs = s;
          best = [x, z];
        }
      }
      return { all, best };
    },
    start(S, e, m) {
      const p = this.spots(S, e).best || [e.x, e.z];
      e.leap = { x0: e.x, z0: e.z, x1: p[0], z1: p[1] };
      e.yaw = yawOf(p[0] - e.x || 0.01, p[1] - e.z);
      S.emit('leapMark', { ent: e, x: p[0], z: p[1], r: m.slam, time: m.w + m.a });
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
      const n = slam(S, e, m);
      e.whiff = false;
      if (n >= 2) {
        e.heavyN = m.charges || 1;
      } else if (n) e.heavyT *= 0.45;
    },
  },
  // the opening blow of whoever moved onto the other one's square
  landing: {
    lands: true,
    // one mark, from his first step to his landing, and it lies where he will come down (e.keep: e.tele would walk along with him)
    start(S, e, m) {
      const T = e.side === 'w' ? S.foe : S.hero;
      e.leap = { x0: e.x, z0: e.z, x1: T.x, z1: T.z };
      e.y = 0;
      e.land = T;
      if (e.side === 'b')
        e.keep = S.tele(
          { side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'circle', r: m.slam, off: 0, opening: true },
          T.x,
          T.z,
          0,
        );
    },
    windup(S, e, m) {
      const T = e.land;
      if (e.side === 'b') {
        e.leap.x1 = lerp(e.leap.x1, T.x, 0.05);
        e.leap.z1 = lerp(e.leap.z1, T.z, 0.05);
        if (e.keep) {
          S.teleSet(e.keep, e.leap.x1, e.leap.z1, 0);
          S.nearing(e, e.keep, e.keep.time - e.pT, 4);
        }
      }
      e.yaw = yawOf(e.leap.x1 - e.x, e.leap.z1 - e.z);
    },
    fire(S, e, m) {
      e.ghost = true;
      S.emit('leap', { ent: e, big: true });
      const Q = e.keep;
      if (Q) {
        Q.locked = true;
        Q.opening = false;
        Q.again = true;
        S.emit('telegraph', Q);
      }
    }, // (again: whoever listens hears it now, the eye has had it since he bent his knees)
    active(S, e, m) {
      const L = e.leap,
        t = e.pt;
      if (e.side === 'w') {
        const T = e.land;
        L.x1 = T.x;
        L.z1 = T.z;
      }
      e.x = lerp(L.x0, L.x1, t);
      e.z = lerp(L.z0, L.z1, t);
      e.y = arc(t, m.h);
      S.nearing(e, e.keep, e.pd - e.pT, 4);
    },
    after(S, e, m) {
      e.y = 0;
      e.ghost = false;
      if (e.keep) {
        S.teleEnd(e.keep, true);
        e.keep = null;
      }
      if (e.side === 'w') {
        const T = e.land;
        if (T && !T.dead) {
          const d = Math.max(0.01, dist(e, T));
          const n = { x: d > 0.1 ? (T.x - e.x) / d : fx(e.yaw), z: d > 0.1 ? (T.z - e.z) / d : fz(e.yaw) };
          T.guard = 0;
          S.emit('land', { ent: e, x: e.x, z: e.z, power: 4, r: m.slam });
          S.hurt(e, T, { dmg: m.dmg, poise: 0, pow: 4, kb: m.kb, kind: 'blunt', dx: n.x, dz: n.z, move: m, melee: true });
          if (!T.dead) S.stagger(T, null, 1.1);
          S.emit('slowmo', { scale: 0.4, time: 260 });
        }
        e.whiff = false;
      } else slam(S, e, m);
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
      if (e.keep) {
        S.teleEnd(e.keep, false);
        e.keep = null;
      }
    },
  },
  // --------------------------------------------------------------------------- the rook's charge (hero): along a rank or a file until something stops it
  charge: {
    start(S, e) {
      const T = S.lockOn(e, e.aimYaw, 26, 0.7);
      e.yaw = snapYaw(T ? yawOf(T.x - e.x, T.z - e.z) : e.aimYaw, 4);
      e.cv = 0;
      e.carry = null;
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('chargeGo', { ent: e });
    },
    active(S, e, m, dt) {
      e.cv = Math.min(m.speed, e.cv + 60 * dt);
      e.x += fx(e.yaw) * e.cv * dt;
      e.z += fz(e.yaw) * e.cv * dt;
      // a little steering across the lane, so that it feels like his decision
      const sx = -fz(e.yaw),
        sz = fx(e.yaw),
        st = (S.in.mx * sx + S.in.mz * sz) * 2.6 * dt;
      e.x += sx * st;
      e.z += sz * st;
      if (!e.carry)
        for (const t of S.ents)
          if (!t.dead && !t.out && !t.fixed && t.side === 'b' && e.hitSet.has(t.id) && t.mass < 8) {
            e.carry = t;
            if (t.mv) S.cancel(t);
          }
      const t = e.carry;
      if (t && !t.dead) {
        t.x = e.x + fx(e.yaw) * (e.r + t.r + 0.1);
        t.z = e.z + fz(e.yaw) * (e.r + t.r + 0.1);
        t.kx = t.kz = 0;
        t.stun = 0.4;
        t.action = 'hurt';
        t.phase = 'loop';
      }
      for (const c of S.cols)
        if (!c.gone && Math.hypot(c.x - e.x, c.z - e.z) < e.r + (c.r || c.hw) + 0.2) S.breakCol(c, fx(e.yaw), fz(e.yaw), 4);
      const lim = HALF - e.r - (t ? t.r * 2 : 0) - 0.05;
      const wall = Math.abs(e.x) > lim || Math.abs(e.z) > lim;
      if (wall || (e.pT > 0.38 && !S.in.heavy && !t)) this.stop(S, e, m, wall); // a tap carries him a square and a half: a rook that has started is not stopped at once
    },
    stop(S, e, m, wall) {
      const t = e.carry;
      e.x = clamp(e.x, -HALF + e.r, HALF - e.r);
      e.z = clamp(e.z, -HALF + e.r, HALF - e.r);
      if (wall) S.emit('wallHit', { ent: e, x: e.x + fx(e.yaw) * e.r, z: e.z + fz(e.yaw) * e.r, nx: -fx(e.yaw), nz: -fz(e.yaw), power: 4 });
      if (t && wall && !t.dead) {
        S.hurt(e, t, { dmg: m.dmgWall, poise: 70, pow: 4, kb: 0, kind: 'blunt', dx: fx(e.yaw), dz: fz(e.yaw), move: m, melee: true });
        S.mark('!', 'Pin', t, 0.5);
        S.powers.on('pin', t);
      }
      e.carry = null;
      e.pT = e.pd = 1;
      e.whiff = false;
      S.toRecover(e, m);
    },
    after(S, e, m) {
      e.ghost = false;
      e.carry = null;
    },
    cancel(S, e) {
      e.carry = null;
    },
  },
  // --------------------------------------------------------------------------- the queen's line (hero): one of eight, right through
  line: {
    start(S, e, m) {
      const T = S.lockOn(e, e.aimYaw, m.len, 0.6);
      e.yaw = snapYaw(T ? yawOf(T.x - e.x, T.z - e.z) : e.aimYaw, 8);
      e.lx = e.x;
      e.lz = e.z;
    },
    fire(S, e, m) {
      e.ghost = true;
      let L = m.len;
      for (; L > 1 && !inRoom(e.x + fx(e.yaw) * L, e.z + fz(e.yaw) * L, e.r); L -= 0.25);
      e.lineL = L;
      e.lineRun = 0;
      S.emit('line', { ent: e, x: e.x, z: e.z, yaw: e.yaw, len: L, side: e.side });
    },
    active(S, e) {
      const s = e.lineL * outQuad(e.pt);
      const d = s - e.lineRun;
      e.lineRun = s;
      e.x += fx(e.yaw) * d;
      e.z += fz(e.yaw) * d;
    },
    after(S, e) {
      e.ghost = false;
    },
  },

  // =========================================================================== BRILLIANT MOVES
  // pawn, queen: for a moment everything a queen can do. Eight lines through one point.
  star: {
    start(S, e, m) {
      const T = S.nearestFoe(e);
      e.st0 = { T, n: 0, cx: T ? T.x : e.x, cz: T ? T.z : e.z, last: -1 };
      if (T) {
        T.held = true;
        if (T.mv && T.phase === 'windup') {
          S.cancel(T);
          S.idle(T);
          T.brain?.reset();
        }
      }
      S.emit('ult', { ent: e, kind: 'star', x: e.st0.cx, z: e.st0.cz });
      S.emit('slowmo', { scale: 0.35, time: 260 });
      e.ghost = true;
    },
    windup(S, e) {
      const T = e.st0.T;
      if (T && !T.dead) T.freeze = 0.05;
    },
    active(S, e, m) {
      const s = e.st0,
        N = 8,
        u = e.pt * N,
        k = Math.min(N - 1, Math.floor(u)),
        f = u - k,
        yaw = (((k * 3) % 8) * TAU) / 8,
        R = 5.2;
      if (s.T && !s.T.dead) {
        s.cx = s.T.x;
        s.cz = s.T.z;
        s.T.freeze = 0.05;
      }
      if (k !== s.last) {
        s.last = k;
        const px = clamp(s.cx - fx(yaw) * R, -HALF + 0.5, HALF - 0.5),
          pz = clamp(s.cz - fz(yaw) * R, -HALF + 0.5, HALF - 0.5);
        s.x0 = px;
        s.z0 = pz;
        s.hit = false;
        e.yaw = yaw;
        S.emit('line', { ent: e, x: px, z: pz, yaw, len: R * 2, side: e.side, ult: true });
      }
      const x1 = clamp(s.cx + fx(yaw) * R, -HALF + 0.5, HALF - 0.5),
        z1 = clamp(s.cz + fz(yaw) * R, -HALF + 0.5, HALF - 0.5);
      e.x = lerp(s.x0, x1, f);
      e.z = lerp(s.z0, z1, f);
      e.px = e.x;
      e.pz = e.z;
      if (f > 0.45 && !s.hit) {
        s.hit = true;
        const last = k === N - 1,
          q = e.kind === 'q' ? 1.35 : 1;
        for (const t of S.enemiesOf(e)) {
          const dx = t.x - s.cx,
            dz = t.z - s.cz,
            off = Math.abs(dx * fz(yaw) - dz * fx(yaw));
          if (off < 1.4 + t.r && Math.hypot(dx, dz) < R + t.r)
            S.hurt(e, t, {
              dmg: (last ? 34 : 9) * q,
              poise: last ? 60 : 8,
              pow: last ? 4 : 2,
              kb: last ? 3.4 : 0,
              kind: 'cut',
              dx: fx(yaw),
              dz: fz(yaw),
              move: m,
              multi: !last,
            });
        }
      }
    },
    after(S, e) {
      const s = e.st0;
      if (s.T) s.T.held = false;
      e.ghost = false;
    },
    cancel(S, e) {
      if (e.st0?.T) e.st0.T.held = false;
      e.ghost = false;
    },
  },
  // knight: a short tour, every square once
  tour: {
    start(S, e) {
      e.st0 = { k: -1 };
      e.ghost = true;
      S.emit('ult', { ent: e, kind: 'tour', x: e.x, z: e.z });
      S.emit('slowmo', { scale: 0.35, time: 260 });
    },
    active(S, e, m) {
      const N = 5,
        u = e.pt * N,
        k = Math.min(N - 1, Math.floor(u)),
        f = u - k,
        s = e.st0;
      const T = S.nearestFoe(e);
      if (k !== s.k) {
        if (s.k >= 0) this.stomp(S, e, m, s, false);
        s.k = k;
        s.x0 = e.x;
        s.z0 = e.z;
        const tx = T ? T.x : e.x,
          tz = T ? T.z : e.z;
        let best = [tx, tz];
        if (k < N - 1) {
          const a = k * 2.4;
          best = [clamp(tx + Math.cos(a) * 1.4, -11, 11), clamp(tz + Math.sin(a) * 1.4, -11, 11)];
        }
        if (T && T.r > 1.6) {
          const R = T.r + e.r + 0.3,
            a = Math.atan2(e.z - T.z, e.x - T.x) + (k < N - 1 ? 1.3 : 0);
          best = [clamp(T.x + Math.cos(a) * R, -11, 11), clamp(T.z + Math.sin(a) * R, -11, 11)];
        }
        s.x1 = best[0];
        s.z1 = best[1];
        e.yaw = yawOf(s.x1 - s.x0 || 0.01, s.z1 - s.z0);
        S.emit('leap', { ent: e });
      }
      e.x = lerp(s.x0, s.x1, smooth(f));
      e.z = lerp(s.z0, s.z1, smooth(f));
      e.y = arc(f, 5);
    },
    stomp(S, e, m, s, last) {
      e.x = s.x1;
      e.z = s.z1;
      const y = e.y;
      e.y = 0;
      slam(S, e, { ...m, dmg: last ? 42 : 20, poise: last ? 80 : 22, pow: last ? 4 : 3, kb: last ? 4 : 0.6, kind: 'hoof' }, last ? 4.4 : 3);
      e.y = y;
    },
    after(S, e, m) {
      this.stomp(S, e, m, e.st0, true);
      e.y = 0;
      e.ghost = false;
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
    },
  },
  // bishop: the longest diagonal there is
  longDiagonal: {
    start(S, e) {
      e.st0 = { head: 0, hits: new Map() };
      S.emit('ult', { ent: e, kind: 'long', x: e.x, z: e.z });
      S.emit('slowmo', { scale: 0.35, time: 300 });
    },
    windup(S, e, m, dt) {
      const T = S.nearestFoe(e);
      if (T) e.yaw = turnTo(e.yaw, snapYaw(yawOf(T.x - e.x, T.z - e.z), 4, 0.5), 14 * dt);
    },
    fire(S, e) {
      const T = S.nearestFoe(e);
      let best = null,
        bs = 1e9;
      // of the four diagonals the one whose bounces come closest to him most often
      for (let i = 0; i < 4; i++) {
        const y = TAU / 8 + (i * TAU) / 4,
          P = boltPath(e.x, e.z, fx(y), fz(y), 150, 9, []).pts;
        let s = 0;
        if (T) for (let j = 0; j + 1 < P.length; j++) s += Math.min(4, distToPath(T.x, T.z, [P[j], P[j + 1]]).d);
        if (s < bs) {
          bs = s;
          best = P;
          e.yaw = y;
        }
      }
      e.st0.pts = best;
      let L = 0;
      for (let j = 0; j + 1 < best.length; j++) L += Math.hypot(best[j + 1][0] - best[j][0], best[j + 1][1] - best[j][1]);
      e.st0.L = L;
      S.emit('longBeam', { ent: e, pts: best, len: L, time: e.mv.a, w: 2.2 });
    },
    active(S, e, m, dt) {
      const s = e.st0,
        h0 = s.head;
      s.head = s.L * e.pt;
      e.inv = 0.2;
      let run = 0;
      for (let j = 0; j + 1 < s.pts.length; j++) {
        const [ax, az] = s.pts[j],
          [bx, bz] = s.pts[j + 1],
          L = Math.hypot(bx - ax, bz - az);
        const a = Math.max(h0 - run, 0),
          b = Math.min(s.head - run, L);
        run += L;
        if (b <= a) continue;
        const ux = (bx - ax) / L,
          uz = (bz - az) / L,
          seg = [
            [ax + ux * a, az + uz * a],
            [ax + ux * b, az + uz * b],
          ];
        for (const t of S.enemiesOf(e)) {
          if (distToPath(t.x, t.z, seg).d < 1.5 + t.r && s.hits.get(t.id) !== j) {
            s.hits.set(t.id, j);
            S.hurt(e, t, { dmg: 26, poise: 30, pow: 3, kb: 0.4, kind: 'bolt', dx: ux, dz: uz, move: m, diag: true, multi: true });
          }
        }
      }
    },
  },
  // rook: two of them, rank by rank, up the board. The oldest mate there is
  ladder: {
    start(S, e) {
      e.st0 = { k: -1 };
      S.emit('ult', { ent: e, kind: 'ladder', x: e.x, z: e.z });
      S.emit('slowmo', { scale: 0.35, time: 260 });
    },
    active(S, e, m) {
      const k = Math.min(7, Math.floor(e.pt * 8));
      e.inv = 0.2;
      if (k === e.st0.k) return;
      e.st0.k = k;
      const z = tileMid(7 - k),
        dir = k % 2 ? -1 : 1;
      S.emit('ladder', { ent: e, k, z, dir, time: (m.a / 8) * 1.6 });
      for (const t of S.enemiesOf(e))
        if (Math.abs(t.z - z) < TILE * 0.75 + t.r * 0.5) {
          S.hurt(e, t, { dmg: 26, poise: 40, pow: 3, kb: 0, kind: 'blunt', dx: dir * 0.4, dz: -0.9, move: m, multi: true });
          if (!t.fixed) S.push(t, dir * 0.15, -1, 2.4);
        }
    },
  },

  // =========================================================================== THE ENEMY'S
  foeLeap: {
    lands: true,
    start(S, e, m) {
      const T = S.targetOf(e) || S.hero,
        tx = T.x + T.vx * 0.42,
        tz = T.z + T.vz * 0.42;
      let best = [e.x, e.z],
        bs = 1e9;
      for (const [ox, oz] of L8) {
        const x = e.x + ox,
          z = e.z + oz;
        if (!inRoom(x, z, 1)) continue;
        const s = Math.hypot(x - tx, z - tz);
        if (s < bs) {
          bs = s;
          best = [x, z];
        }
      }
      if (m.away) {
        bs = -1e9;
        for (const [ox, oz] of L8) {
          const x = e.x + ox,
            z = e.z + oz;
          if (!inRoom(x, z, 1.2)) continue;
          const s = Math.hypot(x - T.x, z - T.z) + S.rng() * 2;
          if (s > bs) {
            bs = s;
            best = [x, z];
          }
        }
      }
      if (m.exact && T) {
        const q = T === S.hero && S.rng() < 0.6 ? S.expect(e) : null;
        best = q ? [q.x, q.z] : [clamp(tx, -11, 11), clamp(tz, -11, 11)];
      } // the second leap goes where you always run to
      e.leap = { x0: e.x, z0: e.z, x1: best[0], z1: best[1] };
      e.tele = S.tele({ side: e.side, owner: e, heavy: true, time: e.pd + m.a, shape: 'circle', r: m.slam, off: 0 }, best[0], best[1], 0);
      e.tele.locked = true;
      e.tele2 = e.tele;
      e.tele = null;
    },
    windup(S, e, m, dt) {
      const L = e.leap;
      e.yaw = turnTo(e.yaw, yawOf(L.x1 - e.x || 0.01, L.z1 - e.z), 9 * dt);
      this.tick(S, e, m, e.pT);
    },
    tick(S, e, m, t) {
      if (e.tele2) S.nearing(e, e.tele2, e.tele2.time - t, m.pow);
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('leap', { ent: e });
      e.w0 = e.at;
    },
    active(S, e, m) {
      const L = e.leap,
        t = e.pt;
      e.x = lerp(L.x0, L.x1, smooth(t));
      e.z = lerp(L.z0, L.z1, smooth(t));
      e.y = arc(t < 0.5 ? t : t, m.h);
      this.tick(S, e, m, e.w0 + e.pT);
    },
    after(S, e, m) {
      e.y = 0;
      e.ghost = false;
      if (e.tele2) {
        S.teleEnd(e.tele2, true);
        e.tele2 = null;
      }
      slam(S, e, m);
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
      if (e.tele2) {
        S.teleEnd(e.tele2, false);
        e.tele2 = null;
      }
    },
  },
  // gallops two squares ahead, then one aside: the L on the ground
  hookCharge: {
    start(S, e, m) {
      const T = S.targetOf(e) || S.hero,
        y = snapYaw(yawOf(T.x + T.vx * 0.4 - e.x, T.z + T.vz * 0.4 - e.z), 4);
      e.yaw = y;
      const sx = -fz(y),
        sz = fx(y),
        side = Math.sign((T.x - e.x) * sx + (T.z - e.z) * sz) || 1;
      const A = 7.5,
        B = 4.5;
      const p0 = [e.x, e.z],
        p1 = [clamp(e.x + fx(y) * A, -11, 11), clamp(e.z + fz(y) * A, -11, 11)],
        p2 = [clamp(p1[0] + sx * side * B, -11, 11), clamp(p1[1] + sz * side * B, -11, 11)];
      e.route = [p0, p1, p2];
      e.tele = S.tele({ side: e.side, owner: e, heavy: true, time: e.pd, shape: 'path', pts: e.route, w: 2.8, off: 0 }, e.x, e.z, 0);
      e.tele.locked = true;
      e.tele.travels = true;
    },
    fire(S, e) {
      const [a, b, c] = e.route;
      e.ghost = true;
      e.r1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      e.r2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      S.emit('chargeGo', { ent: e });
    },
    active(S, e) {
      const s = (e.r1 + e.r2) * smooth(e.pt * 0.94 + 0.06),
        [a, b, c] = e.route;
      let p, q, u;
      if (s < e.r1) {
        p = a;
        q = b;
        u = s / e.r1;
      } else {
        p = b;
        q = c;
        u = (s - e.r1) / (e.r2 || 1);
      }
      e.x = lerp(p[0], q[0], u);
      e.z = lerp(p[1], q[1], u);
      e.yaw = turnTo(e.yaw, yawOf(q[0] - p[0] || 0.01, q[1] - p[1]), 0.12);
    },
    after(S, e) {
      e.ghost = false;
    },
    cancel(S, e) {
      e.ghost = false;
    },
  },
  // The bishop's shot. While he aims he steps aside to keep you on his diagonal; then the line locks.
  snipe: {
    line(S, e, m) {
      const P = boltPath(e.x + fx(e.yaw) * 0.6, e.z + fz(e.yaw) * 0.6, fx(e.yaw), fz(e.yaw), m.beam.len, m.beam.bounces, S.cols);
      e.pathCol = P.col;
      return P.pts;
    },
    start(S, e, m) {
      const T = S.targetOf(e) || S.hero;
      e.yaw = snapYaw(yawOf(T.x - e.x, T.z - e.z), 4, 0.5);
      e.tele = S.tele(
        { side: e.side, owner: e, heavy: true, time: e.pd, shape: 'path', pts: this.line(S, e, m), w: m.beam.w, off: 0, aim: true },
        e.x,
        e.z,
        0,
      );
    },
    windup(S, e, m, dt) {
      const T = S.targetOf(e);
      if (!T || !e.tele) return;
      if (e.pt < m.track) {
        const sx = -fz(e.yaw),
          sz = fx(e.yaw),
          off = (T.x + T.vx * 0.2 - e.x) * sx + (T.z + T.vz * 0.2 - e.z) * sz,
          st = clamp(off, -4.6 * dt, 4.6 * dt);
        e.x += sx * st;
        e.z += sz * st;
        e.vx = (sx * st) / dt;
        e.vz = (sz * st) / dt;
        e.tele.pts = this.line(S, e, m);
        e.tele.moved = true;
      } else {
        e.vx = e.vz = 0;
      }
    },
    fire(S, e, m) {
      S.beam(e, m, { pts: this.line(S, e, m) });
      if (e.pathCol) S.breakCol(e.pathCol, fx(e.yaw), fz(e.yaw), 2);
      S.push(e, -fx(e.yaw), -fz(e.yaw), 0.7);
    },
  },
  // over the wall in one arc, and he stands diagonally behind the one he covers
  comeIn: {
    start(S, e) {
      const f = e.covers || e,
        P = e.place || { dx: 0, dz: 0 };
      e.leap = { x0: e.x, z0: e.z, x1: clamp(f.x + P.dx * 2.1, -11, 11), z1: clamp(f.z + P.dz * 2.1, -11, 11) };
      e.yaw = yawOf(e.leap.x1 - e.x, e.leap.z1 - e.z);
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('leap', { ent: e });
    },
    active(S, e, m, dt) {
      const L = e.leap,
        t = e.pt,
        h = S.hero;
      e.x = lerp(L.x0, L.x1, t);
      e.z = lerp(L.z0, L.z1, t);
      e.y = 3.2 * 4 * t * (1 - t);
      if (t > 0.4) e.yaw = turnTo(e.yaw, yawOf(h.x - e.x, h.z - e.z), 9 * dt);
    },
    after(S, e) {
      e.y = 0;
      e.ghost = false;
      S.emit('land', { ent: e, x: e.x, z: e.z, power: 2, r: 1.5 });
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
    },
  },
  hop: {
    start(S, e, m) {
      // backwards, onto the place with the most room
      const T = S.targetOf(e) || S.hero,
        away = yawOf(e.x - T.x, e.z - T.z);
      if (m.to) {
        e.hopY = yawOf(m.to[0] - e.x, m.to[1] - e.z);
        e.hopL = Math.hypot(m.to[0] - e.x, m.to[1] - e.z);
        e.hopR = 0;
        return;
      }
      let best = away,
        bs = -1e9;
      for (let i = -3; i <= 3; i++) {
        const y = away + i * 0.45;
        let L = m.len;
        for (; L > 0 && !free(S, e.x + fx(y) * L, e.z + fz(y) * L, e.r); L -= 0.5);
        const s = L - Math.abs(i) * 0.5;
        if (s > bs) {
          bs = s;
          best = y;
          e.hopL = L;
        }
      }
      e.hopY = best;
      e.hopR = 0;
      e.yaw = yawOf(T.x - e.x, T.z - e.z);
    },
    fire(S, e) {
      e.inv = 0.26;
      e.ghost = true;
      S.emit('dash', { ent: e, yaw: e.hopY });
    },
    active(S, e) {
      const s = e.hopL * outQuad(e.pt),
        d = s - e.hopR;
      e.hopR = s;
      e.x += fx(e.hopY) * d;
      e.z += fz(e.hopY) * d;
      e.y = arc(e.pt, e.mv?.high || 1);
    },
    after(S, e) {
      e.y = 0;
      e.ghost = false;
    },
    cancel(S, e) {
      e.y = 0;
      e.ghost = false;
    },
  },
  // he throws the censer where you hide: smoke, embers, get out
  censer: {
    fire(S, e, m) {
      const T = S.targetOf(e) || S.hero;
      const x = clamp(T.x + T.vx * 0.35, -11, 11),
        z = clamp(T.z + T.vz * 0.35, -11, 11);
      const time = 0.75;
      const tele = S.tele({ side: e.side, owner: null, heavy: false, time, shape: 'circle', r: 2.1, off: 0 }, x, z, 0);
      tele.locked = true;
      S.emit('lob', { ent: e, x0: e.x, z0: e.z, x, z, time, kind: 'censer' });
      S.support.later(
        time,
        (p) => {
          tele.prog = p;
          tele.left = time * (1 - p);
        },
        () => {
          S.teleEnd(tele, true);
          S.emit('land', { ent: null, x, z, power: 2, r: 2.1, kind: 'censer' });
          for (const t of S.enemiesOf(e))
            if (Math.hypot(t.x - x, t.z - z) < 2.1 + t.r)
              S.hurt(e, t, { dmg: m.dmg, poise: 0, pow: 2, kb: 1.2, kind: 'blast', dx: t.x - x || 0.1, dz: t.z - z });
          S.zone({ x, z, r: 2.3, life: 4.2, dmg: 4, side: e.side, owner: e, kind: 'smoke' });
        },
      );
    },
  },
  // the rook's charge: a whole rank or file. If nothing stops him but the wall, he needs a moment
  foeCharge: {
    start(S, e) {
      const T = S.targetOf(e) || S.hero;
      e.yaw = snapYaw(yawOf(T.x - e.x, T.z - e.z), 4);
      e.cv = 0;
      const lim = HALF - 0.1,
        L = Math.abs(fx(e.yaw)) > 0.5 ? lim - e.x * Math.sign(fx(e.yaw)) : lim - e.z * Math.sign(fz(e.yaw));
      e.tele = S.tele({ side: e.side, owner: e, heavy: true, time: e.pd, shape: 'lane', len: L, w: 3, off: 0 }, e.x, e.z, e.yaw);
      e.tele.travels = true;
    },
    windup(S, e, m, dt) {
      // shuffles sideways to stay on your line, until the last third
      const T = S.targetOf(e);
      if (T && e.pt < 0.55) {
        const sx = -fz(e.yaw),
          sz = fx(e.yaw),
          off = (T.x - e.x) * sx + (T.z - e.z) * sz,
          st = clamp(off, -2.6 * dt, 2.6 * dt);
        e.x += sx * st;
        e.z += sz * st;
      }
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('chargeGo', { ent: e });
    },
    active(S, e, m, dt) {
      e.cv = Math.min(m.speed, e.cv + 70 * dt);
      e.x += fx(e.yaw) * e.cv * dt;
      e.z += fz(e.yaw) * e.cv * dt;
      for (const c of S.cols)
        if (!c.gone && pushOut({ x: e.x, z: e.z, r: e.r + 0.1 }, c)) {
          S.breakCol(c, fx(e.yaw), fz(e.yaw), 4);
          e.cv *= 0.75;
          if (c.made) {
            S.emit('wallHit', {
              ent: e,
              x: e.x + fx(e.yaw) * e.r,
              z: e.z + fz(e.yaw) * e.r,
              nx: -fx(e.yaw),
              nz: -fz(e.yaw),
              power: 4,
              crash: true,
            });
            S.mark('!', 'Castled into it', e, 0);
            e.mem.crashed = true;
            S.stagger(e, null, 2.1);
            return;
          }
        }
      if (S.boss?.castled && S.boss.guard === e && !e.bumped && Math.hypot(S.boss.e.x - e.x, S.boss.e.z - e.z) < e.r + S.boss.e.r + 0.4) {
        e.bumped = true;
        S.support.later(6, null, () => {
          e.bumped = false;
        });
        S.boss.backRank(e);
        return;
      }
      const lim = HALF - e.r - 0.02,
        wall = Math.abs(e.x) > lim || Math.abs(e.z) > lim;
      if (wall && e.pT > 0.05) {
        e.x = clamp(e.x, -lim, lim);
        e.z = clamp(e.z, -lim, lim);
        S.emit('wallHit', {
          ent: e,
          x: e.x + fx(e.yaw) * e.r,
          z: e.z + fz(e.yaw) * e.r,
          nx: -fx(e.yaw),
          nz: -fz(e.yaw),
          power: 4,
          crash: true,
        });
        S.toRecover(e, m);
        e.pd = m.crash;
        e.action = 'crash';
        e.open = m.crash;
        e.mem.crashed = true;
      }
    },
    after(S, e) {
      e.ghost = false;
    },
    cancel(S, e) {
      e.ghost = false;
    },
  },
  foeLine: {
    start(S, e, m) {
      const T = S.targetOf(e) || S.hero;
      e.yaw = snapYaw(yawOf(T.x + T.vx * 0.25 - e.x, T.z + T.vz * 0.25 - e.z), 8);
      let L = m.len;
      for (; L > 1 && !inRoom(e.x + fx(e.yaw) * L, e.z + fz(e.yaw) * L, e.r); L -= 0.25);
      e.lineL = L;
      e.lineRun = 0;
      e.tele = S.tele({ side: e.side, owner: e, heavy: true, time: e.pd, shape: 'lane', len: L, w: m.hit.w, off: 0 }, e.x, e.z, e.yaw);
      e.tele.locked = true;
    },
    fire(S, e) {
      e.ghost = true;
      e.lx = e.x;
      e.lz = e.z;
      S.emit('line', { ent: e, x: e.x, z: e.z, yaw: e.yaw, len: e.lineL, side: e.side });
    },
    active(S, e) {
      const s = (e.lineRun = e.lineL * outQuad(e.pt));
      e.x = e.lx + fx(e.yaw) * s;
      e.z = e.lz + fz(e.yaw) * s;
    },
    /* exactly where the floor said: a column in her way does not push her aside */ after(S, e) {
      e.ghost = false;
    },
    cancel(S, e) {
      e.ghost = false;
    },
  },
  beckon: {
    fire(S, e) {
      S.support.summon(e, 'p', 2);
      S.talk(e, 'beckon', true);
    },
  },
};
