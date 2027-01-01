// The pieces standing on the board: who stands where, and how forty-metre statues move, take and fall.
import { sqX, sqZ, sqAt, sqId, SQ, ease, lerp, clamp, smooth, angleDiff, TAU } from '../core/math.js';
import { Tweens, swallow } from '../core/tween.js';
import { createRng } from '../core/rng.js';

const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const REACH = { p: 0.7, n: 0.85, b: 0.95, r: 1, q: 1, k: 1.05 };
const RAD = { p: 8, n: 9, b: 8.5, r: 9.5, q: 9.5, k: 10 },
  TALL = { p: 27, n: 36, b: 40, r: 32, q: 44, k: 48 };

/** We are in a room, and next door somebody is struck: he falls the way of the blow, but never onto our heads. The nearest direction in which he misses our walls. x, z: where he stands, seen from the middle of our room; len: how far his head comes */
function missing(x, z, dx, dz, len) {
  for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75, 2.4, -2.4]) {
    const c = Math.cos(a),
      s = Math.sin(a),
      ux = dx * c - dz * s,
      uz = dx * s + dz * c,
      t = clamp(-(x * ux + z * uz) / len);
    if (Math.hypot(x + ux * len * t, z + uz * len * t) > 26) return [ux, uz];
  }
  return [dx, dz];
}

export class Pieces {
  constructor(G, set) {
    this.G = G;
    this.set = set;
    this.map = new Map();
    this.taken = { w: [], b: [] };
    this.tw = new Tweens();
    this.rng = createRng('pieces');
    this.hero = null;
    G.view.scene.add(set.group);
  }

  clear() {
    this.tw.cancel();
    for (const h of [...this.set.handles]) this.set.remove(h);
    this.map.clear();
    this.taken = { w: [], b: [] };
    this.hero = null;
  }

  // put a FEN on the board; everything that is missing from a full set already stands beside it
  load(fen, heroSq = null, wear = 0) {
    this.clear();
    const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 } };
    fen
      .split(' ')[0]
      .split('/')
      .forEach((row, i) => {
        let f = 0;
        for (const c of row) {
          if (c >= '1' && c <= '8') {
            f += +c;
            continue;
          }
          const side = c === c.toUpperCase() ? 'w' : 'b',
            kind = c.toLowerCase();
          this.spawn(kind, side, sqAt(f, 7 - i), wear);
          count[side][kind]++;
          f++;
        }
      });
    for (const side of ['w', 'b'])
      for (const k of ['p', 'n', 'b', 'r', 'q']) for (let i = count[side][k]; i < FULL[k]; i++) this.toSide(this.set.add(k, side), true);
    if (heroSq) this.setHero(heroSq);
  }

  spawn(kind, side, sq, wear = 0) {
    const h = this.set.add(kind, side);
    // nobody puts pieces down perfectly straight
    Object.assign(h, { x: sqX(sq), z: sqZ(sq), y: 0, ry: this.rest(kind, side), wear: wear * this.rng.range(0.4, 1), s: 1, dissolve: 0 });
    h.home = h.ry;
    h.sq = sq;
    this.map.set(sq, h);
    return h;
  }
  // horses stand half turned: seen from behind a knight is a braided pole, from the side he is a horse
  rest(kind, side) {
    const j = this.rng.range(-0.09, 0.09);
    return (side === 'w' ? 0 : Math.PI) + (kind === 'n' ? this.rng.range(-0.2, 0.2) - 0.8 : j);
  }
  /** the angle at which he looks at x z, the short way round from how he stands */
  facing(h, x, z) {
    return h.ry + angleDiff(h.ry, Math.atan2(h.x - x, h.z - z));
  }

  setHero(sq) {
    this.hero = this.map.get(sqId(sq)) || null;
    return this.hero;
  }
  at(sq) {
    return this.map.get(sqId(sq)) || null;
  }

  /** the first free place beside the board (the row gets gaps when somebody goes back onto it) */
  slot(side) {
    const used = new Set(this.taken[side].map((h) => h.slot));
    let i = 0;
    while (used.has(i)) i++;
    return i;
  }
  // where a taken piece stands beside the board: ours to the left, theirs to the right, like on a real table
  toSide(h, instant = false, pace = 1) {
    const l = this.taken[h.side],
      i = this.slot(h.side);
    h.slot = i;
    l.push(h);
    h.sq = null;
    h.carry = h.nemesis = null;
    h.gTo = h.glow = 0;
    h.fly = null;
    const dir = h.side === 'b' ? 1 : -1,
      col = Math.floor(i / 8),
      row = i % 8;
    const j = () => this.rng.range(-2.2, 2.2);
    const x = dir * (152 + col * 21) + j(),
      z = dir * (104 - row * 21) + j(),
      ry = this.rng.range(0, TAU);
    const put = () => Object.assign(h, { x, z, y: -9, ry, s: 0.86, sy: 1, tiltX: 0, tiltZ: 0, visible: true, busy: false });
    if (instant) {
      put();
      h.dissolve = 0;
      return;
    }
    if (pace > 1.3) {
      put();
      h.dissolve = 1;
      swallow(
        this.tw.to(
          0.7,
          (k) => {
            h.dissolve = 1 - k;
            h.y = -9 + (1 - k) * 10;
          },
          ease.out3,
        ),
      );
      return;
    } // seen from inside a room nobody flies over our heads
    swallow(this.sweep(h, x, z, ry, pace));
  }
  // Beaten: swept off the board, in an arc over the edge, once round in the air, onto its feet in its row, and it rocks until it stands.
  // h.fly = this flight. Whoever needs the statue for something else in the meantime (time runs backwards) sets it to null, and the flight lets go
  async sweep(h, x, z, ry, pace) {
    const me = (h.fly = {}),
      hid = !h.visible || h.dissolve > 0.5,
      m = TALL[h.kind] * 0.44,
      s0 = h.s || 1,
      r0 = h.ry,
      r1 = r0 + angleDiff(r0, ry),
      a0 = h.tiltX || 0,
      b0 = h.tiltZ || 0,
      a = Math.hypot(a0, b0),
      q = a > 1e-4 ? Math.sin(a) / a : 0;
    // it turns about its middle: that is what flies along the arc, and the foot goes round it
    const cx = h.x - b0 * q * m * s0,
      cy = Math.max(0, h.y) + Math.cos(a) * m * s0,
      cz = h.z + a0 * q * m * s0,
      D = Math.hypot(x - cx, z - cz) || 1,
      ex = (x - cx) / D,
      ez = (z - cz) / D,
      up = 26 + D * 0.13;
    h.visible = h.busy = true;
    await this.tw.to((0.5 + D / 480) * pace, (_, t) => {
      if (h.fly !== me) return;
      const k = t * (1.35 - 0.35 * t),
        S = lerp(s0, 0.86, t),
        A = lerp(a0, ez * TAU, k),
        B = lerp(b0, -ex * TAU, k),
        an = Math.hypot(A, B),
        w = an > 1e-4 ? Math.sin(an) / an : 0;
      h.tiltX = A;
      h.tiltZ = B;
      h.s = S;
      h.ry = lerp(r0, r1, t);
      h.x = lerp(cx, x, t) + B * w * m * S;
      h.z = lerp(cz, z, t) - A * w * m * S;
      h.y = lerp(cy, -9 + m * 0.86, t) + up * 4 * t * (1 - t) - Math.cos(an) * m * S;
      h.dissolve = hid ? 1 - clamp(t * 7) : 0;
    });
    if (h.fly !== me) return;
    Object.assign(h, { x, z, y: -9, ry, s: 0.86, tiltX: 0, tiltZ: 0, dissolve: 0, busy: false });
    this.G.bus.emit('piece:aside', { kind: h.kind, side: h.side, x, z, pace });
    this.set.dirty?.(h);
    await this.tw.to(0.5 * pace, (_, t) => {
      if (h.fly !== me) return;
      const w = Math.exp(-5 * t);
      h.sy = 1 - 0.08 * w * Math.cos(t * 15);
      h.tiltX = ez * 0.1 * w * Math.sin(t * 17);
      h.tiltZ = -ex * 0.1 * w * Math.sin(t * 17);
    });
    if (h.fly === me) {
      h.sy = 1;
      h.tiltX = h.tiltZ = 0;
      h.fly = null;
    }
  }

  // one chess move (a record of ChessGame): {from,to,capture,captureSq,castle,promo}; pace 1 = board, ~1.7 = seen from inside a room
  // keep: the victim stays (you are going to fight about this square)
  async move(mv, { pace = 1, keep = false } = {}) {
    const h = this.map.get(mv.from);
    if (!h) return;
    const { bus } = this.G;
    if (mv.swap) {
      const o = this.map.get(mv.to);
      this.map.set(mv.to, h);
      this.map.set(mv.from, o);
      h.sq = mv.to;
      o.sq = mv.from;
      await Promise.all([this.travel(h, mv.from, mv.to, pace, null, 1.2), this.travel(o, mv.to, mv.from, pace, null, 0.3)]);
      return;
    }
    const vsq = mv.captureSq ?? mv.to;
    const victim = mv.capture && !keep ? this.map.get(vsq) : null;
    const thief = victim?.nemesis;
    this.map.delete(mv.from);
    if (victim) this.map.delete(vsq);
    this.map.set(mv.to, h);
    h.sq = mv.to;
    const jobs = [this.travel(h, mv.from, mv.to, pace, victim, 0, vsq === mv.to)];
    if (mv.castle) {
      const r = this.map.get(mv.castle.rookFrom);
      if (r) {
        this.map.delete(mv.castle.rookFrom);
        this.map.set(mv.castle.rookTo, r);
        r.sq = mv.castle.rookTo;
        jobs.push(this.tw.wait(0.22 * pace).then(() => this.travel(r, mv.castle.rookFrom, mv.castle.rookTo, pace, null, 1.4)));
      }
    }
    await Promise.all(jobs);
    if (thief) bus.emit('piece:thief', { by: h.kind, sq: vsq });
    if (mv.promo) {
      bus.emit('piece:promote', { sq: mv.to, kind: mv.promo, side: h.side });
      this.set.become(h, mv.promo);
    }
  }

  // meet: he stands on the square we go to. Nobody is simply taken: we see from outside what it looks like when two others fight in there
  async travel(h, from, to, pace, victim, hop = 0, meet = false) {
    const { bus, fx } = this.G,
      x0 = h.x,
      z0 = h.z,
      y0 = Math.max(0, h.y),
      xe = sqX(to),
      ze = sqZ(to); // (y0: he may still be in your hand)
    const X0 = h.hung ? sqX(from) : x0,
      Z0 = h.hung ? sqZ(from) : z0,
      D = Math.hypot(xe - X0, ze - Z0) || 1,
      d = D / SQ,
      knight = h.kind === 'n' || hop > 0;
    const dur = (0.34 + 0.085 * Math.min(d, 7)) * pace,
      lift = knight ? 24 + hop * 10 : 5 + d * 0.8;
    const dx = (xe - X0) / D,
      dz = (ze - Z0) / D,
      gap = victim && meet ? RAD[h.kind] + RAD[victim.kind] + 1.5 : 0,
      x1 = xe - dx * gap,
      z1 = ze - dz * gap;
    const lean = (a) => {
      h.tiltX = dz * a;
      h.tiltZ = -dx * a;
    }; // tilt = rotation vector in world space
    const r0 = h.ry,
      r1 = h.kind === 'n' ? this.facing(h, xe, ze) : r0; // a knight turns his head to where he jumps
    let hit = false;
    const hung = h.hung;
    h.hung = false;
    if (hung) {
      // out of the hand (board/carry.js): he hangs over the square already, and is set down with all his weight
      const a0 = h.tiltX || 0,
        b0 = h.tiltZ || 0,
        r2 = h.ry;
      h.busy = true;
      await this.tw.to(0.13 + Math.min(0.2, y0 / 160), (_, t) => {
        const k = 1 - (1 - t) * (1 - t);
        h.x = lerp(x0, x1, k);
        h.z = lerp(z0, z1, k);
        h.y = y0 * (1 - t * t);
        h.tiltX = a0 * (1 - k);
        h.tiltZ = b0 * (1 - k);
        if (r1 !== r0) h.ry = lerp(r2, r1, k);
      });
      if (victim && !meet) {
        hit = true;
        this.fall(victim, dx, dz, pace);
      }
    } else {
      h.busy = true;
      bus.emit('piece:lift', { kind: h.kind, side: h.side, from, to, x: x0, z: z0, pace });
      await this.tw.to(
        0.13 * pace,
        (k) => {
          h.sy = 1 - 0.05 * k;
          h.y = y0;
          lean(-0.05 * k);
        },
        ease.out2,
      );
      await this.tw.to(
        dur,
        (k, t) => {
          h.x = lerp(x0, x1, k);
          h.z = lerp(z0, z1, k);
          if (r1 !== r0) h.ry = lerp(r0, r1, clamp(t * 2.2));
          h.y = Math.max(
            y0 * (1 - t * t),
            knight ? lift * 4 * t * (1 - t) : lift * Math.min(1, Math.sin(Math.min(1, t * 1.08) * Math.PI) * 1.5),
          );
          h.sy = 1 + 0.03 * Math.sin(t * Math.PI);
          lean(0.2 * Math.sin(Math.min(1, t * 1.25) * Math.PI) - 0.1 * clamp((t - 0.8) * 5));
          if (victim && !meet && !hit && t > (knight ? 0.86 : 0.8)) {
            hit = true;
            this.fall(victim, dx, dz, pace);
          }
        },
        knight ? ease.io2 : ease.io3,
      );
    }
    h.y = 0;
    bus.emit('piece:land', { kind: h.kind, side: h.side, sq: to, x: x1, z: z1, pace, capture: !!victim, weight: REACH[h.kind] });
    fx?.boardThud?.(x1, z1, REACH[h.kind] * (victim ? 1.5 : 1));
    if (gap) {
      await this.clash(h, victim, dx, dz, pace, lean);
      this.fall(victim, dx, dz, pace);
      await this.tw.to(
        0.26 * pace,
        (k, t) => {
          h.x = lerp(x1, xe, k);
          h.z = lerp(z1, ze, k);
          lean(0.22 * (1 - t));
        },
        ease.out3,
      );
      fx?.boardThud?.(xe, ze, REACH[h.kind]);
    }
    this.set.dirty?.(h);
    // settles: squash, two small wobbles
    await this.tw.to(
      0.34 * pace,
      (k, t) => {
        const w = Math.exp(-5 * t);
        h.sy = 1 - 0.07 * w * Math.cos(t * 14);
        lean(0.05 * w * Math.sin(t * 16));
      },
      ease.lin,
    );
    h.sy = 1;
    h.tiltX = h.tiltZ = 0;
    h.busy = false;
  }

  // --- the moves you didn't see, once more (run/meanwhile.js) ---
  /** who stands where, and as what */
  picture() {
    return [...this.map].map(([sq, h]) => ({ sq, h, kind: h.kind }));
  }
  /** everybody back into that picture, also whoever has been taken since */
  putBack(pic) {
    const moved = pic.filter(({ sq, h, kind }) => this.map.get(sq) !== h || h.kind !== kind);
    for (const { h } of moved) if (this.map.get(h.sq) === h) this.map.delete(h.sq);
    for (const { sq, h, kind } of moved) {
      const l = this.taken[h.side],
        i = l.indexOf(h);
      if (i >= 0) l.splice(i, 1);
      if (h.kind !== kind) this.set.become(h, kind);
      this.map.set(sq, h);
      Object.assign(h, {
        sq,
        x: sqX(sq),
        z: sqZ(sq),
        y: 0,
        s: 1,
        sy: 1,
        tiltX: 0,
        tiltZ: 0,
        visible: true,
        busy: false,
        dissolve: 1,
        gTo: 0,
        glow: 0,
        fly: null,
      });
      if (i >= 0) h.ry = h.home ?? this.rest(kind, h.side);
      swallow(
        this.tw.to(0.5, (k) => {
          h.dissolve = 1 - k;
        }),
      );
    }
  }
  /** the moves one after the other, no waiting for the last one to stand still. wait(): the time between two of them */
  async playBack(list, { pace = 0.6, wait, each }) {
    const busy = new Map(),
      jobs = [],
      go = (h, from, to, victim, hop) => {
        this.map.delete(from);
        this.map.set(to, h);
        h.sq = to;
        const j = this.travel(h, from, to, pace, victim, hop);
        busy.set(h, j);
        jobs.push(j);
        return j;
      };
    for (let i = 0; i < list.length; i++) {
      const m = list[i],
        h = this.map.get(m.from);
      if (!h) continue;
      const vsq = m.captureSq ?? m.to,
        victim = m.capture ? this.map.get(vsq) : null;
      await busy.get(h);
      if (victim) {
        await busy.get(victim);
        this.map.delete(vsq);
      }
      each?.(m, i);
      const j = go(h, m.from, m.to, victim, 0);
      if (m.promo) j.then(() => this.set.become(h, m.promo)).catch(() => {});
      const r = m.castle && this.map.get(m.castle.rookFrom);
      if (r) go(r, m.castle.rookFrom, m.castle.rookTo, null, 1.4);
      await wait();
    }
    await Promise.all(jobs);
  }

  /** three blows: his, mine, his. Light flashes out of the square, both rock on their feet */
  async clash(h, v, dx, dz, pace, lean) {
    const { bus, fx } = this.G,
      x = v.x,
      z = v.z,
      hx = h.x,
      hz = h.z,
      y = Math.min(TALL[h.kind], TALL[v.kind]) * 0.62,
      px = x - dx * (RAD[v.kind] + 1),
      pz = z - dz * (RAD[v.kind] + 1);
    v.busy = true;
    for (let i = 0; i < 3; i++) {
      const mine = i !== 1,
        side = mine ? h.side : v.side,
        col = side === 'w' ? [13, 9, 3.6] : [13, 2.6, 1.2],
        big = i === 2 ? 1.5 : 1,
        s = i & 1 ? 1 : -1;
      bus.emit('board:clash', { n: i, last: i === 2, x, z, side, kind: h.kind, victim: v.kind, pace });
      fx?.flare?.(px, y, pz, 13 * big, col, 0.13 * pace, 0.55);
      fx?.slash?.(px, y, pz, -dz * 9 * big * s, 7 * big, dx * 9 * big * s, 1.5 * big, col, 0.17 * pace, 0.8);
      fx?.light?.(x, z, 24 * big, col, 0.3 * pace, 0.5);
      fx?.dustRing?.(px, pz, 5, { n: 8, a: 0.1, life: 1.1, col: [1, 0.92, 0.8] });
      await this.tw.to(
        (i === 2 ? 0.12 : 0.17) * pace,
        (k, t) => {
          const b = Math.sin(Math.PI * t),
            f = mine ? 1 : -0.7,
            g = mine ? 1 : -0.6;
          h.x = hx + dx * 3.2 * b * f;
          h.z = hz + dz * 3.2 * b * f;
          lean((mine ? 0.13 : -0.11) * b * big);
          const a = (mine ? 0.13 : -0.15) * b * big;
          v.tiltX = dz * a;
          v.tiltZ = -dx * a;
          v.x = x + dx * 2.4 * b * g;
          v.z = z + dz * 2.4 * b * g;
        },
        ease.lin,
      );
    }
    v.x = x;
    v.z = z;
    h.x = hx;
    h.z = hz;
  }

  // struck: tips over, and is swept off the board (from inside a room: splits along the grain, and stands beside the board a moment later)
  fall(h, dx, dz, pace = 1) {
    const { bus } = this.G;
    const x0 = h.x,
      z0 = h.z,
      tw = this.rng.range(-0.5, 0.5),
      me = (h.fly = {});
    h.busy = true;
    const at = pace > 1.3 && this.G.flow?.room?.group?.position;
    if (at) [dx, dz] = missing(x0 - at.x, z0 - at.z, dx, dz, 16 + TALL[h.kind]);
    bus.emit('piece:fall', { kind: h.kind, side: h.side, x: x0, z: z0, dx, dz, pace });
    swallow(
      (async () => {
        await this.tw.to(
          0.42 * pace,
          (k, t) => {
            if (h.fly !== me) return;
            const a = k * 1.52;
            h.tiltX = dz * a;
            h.tiltZ = -dx * a;
            h.x = x0 + dx * 16 * k;
            h.z = z0 + dz * 16 * k;
            h.y = 3.4 * Math.sin(t * Math.PI) + 3.2 * k;
            h.ry += tw * 0.03;
            if (pace > 1.3) h.dissolve = clamp((t - 0.55) * 1.2);
          },
          ease.in2,
        );
        if (h.fly !== me) return;
        if (pace > 1.3)
          await this.tw.to(
            0.45 * pace,
            (k) => {
              h.dissolve = 0.54 + 0.46 * k;
            },
            ease.in2,
          );
        this.toSide(h, false, pace);
      })(),
    );
  }

  // Time runs backwards: every piece flies back to where it stood earlier, the taken ones return from the table.
  // Resolves when the last one stands. hook(k 0..1) runs along with it (light, clock).
  async rewind(fen, heroSq, wear = 0, dur = 3.6, hook = null, was = null) {
    // was: Map square -> the statue that stood there then (a move taken back: everybody is himself again)
    const want = [];
    fen
      .split(' ')[0]
      .split('/')
      .forEach((row, i) => {
        let f = 0;
        for (const c of row) {
          if (c >= '1' && c <= '8') {
            f += +c;
            continue;
          }
          want.push({ kind: c.toLowerCase(), side: c === c.toUpperCase() ? 'w' : 'b', sq: sqAt(f, 7 - i) });
          f++;
        }
      });
    const free = [...this.map.values()];
    const jobs = [];
    this.map.clear();
    const d2 = (h, w) => (h.x - sqX(w.sq)) ** 2 + (h.z - sqZ(w.sq)) ** 2;
    const take = (list, w, any) => {
      let b = -1,
        bd = 1e12;
      list.forEach((h, i) => {
        if (h.side === w.side && (any || h.kind === w.kind)) {
          const d = d2(h, w);
          if (d < bd) {
            bd = d;
            b = i;
          }
        }
      });
      return b < 0 ? null : list.splice(b, 1)[0];
    };
    want.sort((a, b) => 'kqrbnp'.indexOf(a.kind) - 'kqrbnp'.indexOf(b.kind));
    for (const w of want) {
      const h = was?.get(w.sq) || free.find((x) => x.sq === w.sq);
      if (!h || h.kind !== w.kind || h.side !== w.side) continue;
      for (const l of [free, this.taken[w.side]]) {
        const i = l.indexOf(h);
        if (i >= 0) {
          l.splice(i, 1);
          w.h = h;
        }
      }
    }
    for (const w of want) if (!w.h) w.h = take(free, w);
    for (const w of want) if (!w.h) w.h = take(this.taken[w.side], w);
    for (const w of want)
      if (!w.h) {
        w.h = this.set.add(w.kind, w.side);
        this.toSide(w.h, true);
        this.taken[w.side].pop();
      }
    // another hour of another game: beside the board stands exactly what this position lacks (the queen somebody had become is the pawn again that he was)
    if (!was)
      for (const side of ['w', 'b']) {
        const miss = [...'qrbnp'].flatMap((k) =>
            new Array(Math.max(0, FULL[k] - want.filter((w) => w.side === side && w.kind === k).length)).fill(k),
          ),
          odd = [];
        for (const h of [...this.taken[side], ...free]) {
          if (h.side !== side || h.kind === 'k') continue;
          const i = miss.indexOf(h.kind);
          if (i >= 0) miss.splice(i, 1);
          else odd.push(h);
        }
        for (const h of odd) {
          if (miss.length) {
            this.set.become(h, miss.pop());
            continue;
          }
          for (const l of [free, this.taken[side]]) if (l.includes(h)) l.splice(l.indexOf(h), 1);
          this.set.remove(h);
        }
      }
    for (const h of free) {
      const l = this.taken[h.side];
      if (l.length < 16) {
        const o = { x: h.x, y: h.y, z: h.z, s: h.s, ry: h.ry };
        this.toSide(h, true);
        const e = { x: h.x, y: h.y, z: h.z, s: h.s, ry: h.ry };
        Object.assign(h, o);
        jobs.push([h, e, false]);
      } else this.set.remove(h);
    }
    for (const w of want) {
      w.h.sq = w.sq;
      this.map.set(w.sq, w.h);
      jobs.push([w.h, { x: sqX(w.sq), y: 0, z: sqZ(w.sq), s: 1, ry: this.rest(w.kind, w.side) }, true]);
    }
    this.setHero(heroSq);
    const all = [this.tw.to(dur, (_, t) => hook?.(t))];
    for (const [h, e] of jobs) {
      const x0 = h.x,
        y0 = h.y,
        z0 = h.z,
        s0 = h.s,
        r0 = h.ry,
        w0 = h.wear || 0,
        a0 = h.tiltX || 0,
        b0 = h.tiltZ || 0,
        far = Math.hypot(e.x - x0, e.z - z0);
      h.visible = true;
      h.dissolve = 0;
      h.gTo = 0;
      h.fly = null;
      h.busy = true;
      const del = this.rng.range(0, dur * 0.42),
        len = dur * 0.5 + this.rng.range(-0.2, 0.2),
        up = 12 + far * 0.22 + this.rng.range(0, 10),
        spin = r0 + ((e.ry - r0) % TAU);
      all.push(
        this.tw
          .to(
            len,
            (k, t) => {
              h.x = lerp(x0, e.x, k);
              h.z = lerp(z0, e.z, k);
              h.y = lerp(y0, e.y, k) + up * Math.sin(Math.PI * clamp(k));
              h.s = lerp(s0, e.s, k);
              h.ry = lerp(r0, spin, k);
              h.wear = lerp(w0, wear * 0.7, t);
              const b = Math.sin(Math.PI * t) * 0.16,
                u = 1 - smooth(t * 1.6);
              h.tiltX = a0 * u - ((e.z - z0) / (far || 1)) * b;
              h.tiltZ = b0 * u + ((e.x - x0) / (far || 1)) * b;
            },
            ease.io3,
            { delay: del },
          )
          .then(() => {
            h.tiltX = h.tiltZ = 0;
            h.busy = false;
            h.home = e.ry;
            if (h.sq != null)
              this.G.bus.emit('piece:land', { kind: h.kind, side: h.side, sq: h.sq, x: h.x, z: h.z, pace: 1, weight: 0.4, rewind: true });
          }),
      );
    }
    await Promise.all(all);
  }

  become(sq, kind) {
    const h = this.at(sq);
    if (h) this.set.become(h, kind);
  }
  // take a piece off the board without an animation of its own (it lost a fight in the room)
  lose(h) {
    if (this.map.get(h.sq) === h) this.map.delete(h.sq);
    this.toSide(h);
  }
  // make the board agree with a FEN again after a fight (puts right whatever the animations left out)
  settle(game) {
    const want = new Map(game.pieces().map((p) => [p.sq, p]));
    for (const [sq, h] of [...this.map]) {
      const w = want.get(sq);
      if (!w || w.side !== h.side) {
        this.map.delete(sq);
        this.toSide(h);
      } else if (w.kind !== h.kind) this.set.become(h, w.kind);
    }
    for (const [sq, w] of want)
      if (!this.map.has(sq)) {
        const t = this.taken[w.side],
          i = t.findIndex((h) => h.kind === w.kind);
        let h;
        if (i >= 0) {
          h = t.splice(i, 1)[0];
          Object.assign(h, {
            x: sqX(sq),
            z: sqZ(sq),
            y: 0,
            s: 1,
            sy: 1,
            tiltX: 0,
            tiltZ: 0,
            fly: null,
            dissolve: 0,
            visible: true,
            ry: this.rest(w.kind, w.side),
          });
          h.home = h.ry;
          h.sq = sq;
          this.map.set(sq, h);
        } else this.spawn(w.kind, w.side, sq);
      }
    this.setHero(game.heroSq);
  }

  update(dt, rdt) {
    const q = this.tempo || 1;
    this.tw.update(dt * q, rdt * q);
    this.sync();
  }
  /** the statues as the graphics card sees them (world/sight.js asks once more when the camera has its place) */
  sync() {
    // a camera that flies past close to a statue does not fly through it
    const c = this.G.view.camera.position,
      hid = this.hid || (this.hid = []);
    if (c.y < 60)
      for (const h of this.set.handles) {
        if (!h.visible || h.s < 0.5 || Math.abs(h.tiltX) + Math.abs(h.tiltZ) > 1.3) continue;
        const dx = h.x - c.x,
          dz = h.z - c.z;
        if (dx * dx + dz * dz < 420) {
          h.visible = false;
          hid.push(h);
        }
      }
    this.set.sync();
    while (hid.length) hid.pop().visible = true;
  }
}
