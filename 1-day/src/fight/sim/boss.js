// THE KING. Nobody takes him: he has to be mated.
//   His life is cut into pieces. Every time one is gone he is IN CHECK: he goes down on one knee, then he needs a free square to go to.
//   How often he can do that = how many squares around him are free in the real position on the board (2..4).
//   His blows break the floor. If all the squares next to him are broken when he is in check: mate, at once.
//   level I  'k'   the old king alone.   level II 'kr' the king in his castle: the rook fights for him; let it charge along the back rank...
//   level III 'kq' the queen fights, the king commands from behind her. Then he gets up.
import { HALF, clamp, lerp, smooth, fx, fz, yawOf, wrap, turnTo, snapYaw, distToPath, tileMid, tileOf } from './util.js';
import { FOE } from './moves.js';
import { SCRIPTS } from './scripts.js';
import { BRAINS, B } from './brains.js';
import { diagThrough } from './support.js';
import { stepOwn, OWNSAY, OWNFIRST } from './kings.js';

const BIG = 6,
  big = (i) => -9 + BIG * i,
  bi = (v) => clamp(Math.round((v + 9) / BIG), 0, 3); // the king's board: 4 x 4 squares of 6 m
// how long he stands: a piece of his life in level I to III, how much more when he is alone, the life of his rook and of his queen; and how hard he strikes. Measured with whole runs (runs.mjs, KG='{"seg":[…]}' tries other numbers; notes/tools/arc.py)
//   Round 7, S5: the last one fell faster than the first. Now I about 55 s, II 75 to 80, III 90 to 120, also when he is alone, and the same share of evenings is won (45 / 67 / 92 % at skill .45 / .65 / .85): longer, not harder.  (few: with only two squares each of them lasts longer. bite: alone he strikes harder)
export const KING = {
  seg: [0, 540, 1000, 2300],
  lone: [1, 1, 1.4, 2.2],
  few: 0.4,
  r: [0, 880, 880, 1800],
  q: [0, 860, 860, 1600],
  dmg: [0, 1, 0.98, 0.9],
  bite: [1, 1, 1.12, 1.2],
};
// HE OFFERS A DRAW. Where his open right hand lies, seen from him: so far in front of his feet, so far to his right, how wide, how high above the floor (S3 has measured it), and how long each part takes
export const PALM = { f: 3.6, s: 0.67, r: 1.35, y: 0.55 },
  OFFER = { down: 2.6, wait: 9, stand: 1.3, take: 3.0, no: 1.1 };
const ENTER = {
  name: 'enter',
  clip: 'enter',
  w: 0.9,
  a: 0.46,
  r: 0.6,
  pow: 4,
  kb: 2,
  kind: 'blunt',
  script: 'arrive',
  h: 6,
  silent: true,
  tough: true,
  inv: 2,
};

export class Boss {
  constructor(S, type, o = {}) {
    this.S = S;
    this.type = type;
    this.alone = type === 'k' && S.level > 1;
    this.tiles = new Array(16).fill(0);
    this.phase = 0;
    this.free = clamp(o.flight ?? 3, 2, 4);
    this.max = this.free;
    const lv = S.level,
      seg = KING.seg[lv] * S.diff.hp * S.tough * (this.alone ? KING.lone[lv] : 1) * Math.pow(3 / this.free, KING.few);
    S.harm *= KING.dmg[lv] * (this.alone ? KING.bite[lv] : 1);
    const s = FOE.k.stats,
      hp = Math.round(seg * this.free);
    const k = (this.e = S.ent({
      kind: 'k',
      side: 'b',
      role: 'boss',
      hp,
      maxHp: hp,
      seg,
      r: s.r,
      speedMax: 0,
      accel: 20,
      height: 9,
      mass: 9999,
      fixed: true,
      poise: s.poise,
      maxPoise: s.poise,
      front: 1,
      moves: FOE.k,
      st: s,
      turn: s.turn,
      yaw: Math.PI,
      x: big(type === 'kr' ? 1 : 2),
      z: big(0),
    }));
    place(k);
    k.sit = type === 'kq';
    k.brain = BRAINS.king(k, S);
    this.e.boss = this;
    if (type === 'kr') {
      this.guard = this.make('r', 1.75, KING.r[lv], 9, big(0));
      this.guard.to = [2.4, -5.4];
      this.castled = true;
    }
    if (type === 'kq') {
      this.guard = this.make('q', 1.4, KING.q[lv], -3.2, big(0));
      this.guard.to = [-1.2, -2.6];
      this.castled = true;
    }
    S.foe = this.guard || k;
  }
  make(kind, size, hp, x, z) {
    const S = this.S,
      e = S.makeFoe(kind, { role: 'guard', x, z, yaw: Math.PI, big: size });
    e.hp = e.maxHp = Math.round(hp * S.diff.hp * S.tough);
    e.r *= size * 0.9;
    e.height *= size;
    e.mass *= 4;
    e.poise = e.maxPoise = e.maxPoise * 1.5;
    e.moves = scaled(kind, size);
    place(e);
    return e;
  }
  // The entrance. He lets you come. His guard does not: it lands between the two of you
  start() {
    const S = this.S,
      g = this.guard;
    this.hold = 2.5;
    S.emit('bossIntro', { type: this.type, free: this.free, time: this.hold });
    S.talk(this.e, 'intro' + S.level, true);
    if (g) {
      g.yaw = g.pyaw = g.ryaw = Math.PI;
      S.begin(g, { ...ENTER, w: this.type === 'kr' ? 0.75 : 0.9 });
    }
    if (this.type === 'kr') {
      this.e.dest = [9, this.e.z];
      S.begin(this.e, { ...FOE.k.step, w: 0.55, a: 0.62, dmg: 0, wide: true, silent: true, quiet: true });
      S.emit('castles', { long: false, ent: this.e, intro: true });
      S.support.later(1.55, null, (cut) => {
        if (!cut && this.castled) this.shieldUp();
      });
    }
  }
  // ------------------------------------------------------------------------------ the floor
  tileAt(x, z) {
    return bi(z) * 4 + bi(x);
  }
  crack(x, z, n = 1) {
    const i = this.tileAt(x, z);
    if (this.tiles[i] >= 3) return;
    this.tiles[i] = Math.min(3, this.tiles[i] + n);
    this.S.emit('tile', { i, x: big(i & 3), z: big(i >> 2), size: BIG, state: this.tiles[i] });
    if (this.tiles[i] === 3)
      this.S.zone({
        x: big(i & 3),
        z: big(i >> 2),
        r: 3,
        life: 999,
        dmg: 4,
        every: 0.5,
        slow: true,
        kind: 'ember',
        side: 'b',
        owner: this.e,
        square: true,
      });
  }
  open(from = this.e) {
    const i0 = bi(from.x),
      j0 = bi(from.z),
      out = [];
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        if ((i !== i0 || j !== j0) && i >= 0 && j >= 0 && i < 4 && j < 4 && this.tiles[j * 4 + i] < 3) out.push([big(i), big(j)]);
    return out;
  }
  // THE PAWNS IN FRONT OF HIM. A castled king stands behind three of them, and hardly anything reaches him there. Tear them down one by one,
  // or let his own rook do it: then you can mate him while the rook still lives
  shieldUp() {
    const S = this.S,
      k = this.e,
      cx = clamp(k.x, -8.2, 8.2),
      z = k.z + 4.4;
    this.shieldDown();
    this.shield = [];
    this.torn = 0;
    for (const i of [-1, 0, 1]) {
      const x = cx + i * 2.75;
      S.trap(k, x, z, 1.15, 0.6 + 0.13 * (i + 1), 12, {
        kind: 'rise',
        kb: 3,
        then: () => {
          if (this.mated || !this.castled || !this.shield) return;
          for (const c of S.cols) if (!c.gone && Math.hypot(c.x - x, c.z - z) < 1.7) S.breakCol(c, 0, 1, 4);
          this.shield.push(S.raise({ x, z, r: 0.85, hp: 13, pawn: true }, k));
        },
      });
    }
  }
  shieldDown() {
    for (const c of this.shield || [])
      if (!c.gone) {
        c.gone = true;
        this.S.emit('wallDown', { id: c.id });
      }
    this.shield = null;
  }
  tear(c) {
    // one of them is gone
    const S = this.S,
      k = this.e;
    if (!this.shield?.includes(c)) return;
    const n = ++this.torn;
    S.emit('torn', { n, of: 3, x: c.x, z: c.z, ent: k });
    if (this.guard) this.guard.quick = 1 - 0.07 * n; // his rook does not like that
    if (n === 1) S.mark('!', 'Luft', { x: c.x, z: c.z, height: 2.6 }, 0);
    if (n < 3) return;
    S.mark('!!', 'Open king', k, 0);
    S.talk(k, 'torn', true);
    if (!this.checked && k.stag <= 0) S.stagger(k, null, 1.8);
  }
  /** the walls of the last hall fall outwards (world/unfold.js), once: everybody stops and looks */
  house(wait, time) {
    const S = this.S;
    if (!S.o.opens || this.opened) return;
    this.opened = true;
    S.support.later(
      wait,
      null,
      () => {
        if (!this.mated && !S.over) S.scene(time, this.e);
      },
      'house',
    );
  }
  /** one of his own pawns stands where his sword would fall */
  inTheWay() {
    const h = this.S.hero,
      k = this.e,
      y = snapYaw(yawOf(h.x - k.x, h.z - k.z), 8);
    return !!this.shield?.some((c) => {
      if (c.gone) return false;
      const dx = c.x - k.x,
        dz = c.z - k.z,
        al = dx * fx(y) + dz * fz(y);
      return al > 0 && Math.abs(dx * fz(y) - dz * fx(y)) < 1.7 + c.r;
    });
  }
  /** how much of a blow reaches him: castled a quarter, and a quarter more for every pawn that is missing */
  factor() {
    return !this.castled ? 1 : this.type === 'kr' && this.torn !== undefined ? 0.25 + 0.25 * this.torn : 0.25;
  }
  // ------------------------------------------------------------------------------ what happens to him
  // called after every hit on the king. Returns true if the blow was the end of a piece of his life
  hurt(e) {
    const S = this.S;
    if (e !== this.e || this.mated) return;
    if (this.gap() > 7.5 && S.t - (this.farT || -9) > 0.3) {
      this.farT = S.t;
      this.far = (this.far || 0) + 1;
    }
    const left = this.max - this.phase - 1,
      floor = left * e.seg;
    if (e.hp > floor || this.checked) return;
    e.hp = Math.max(1, floor);
    this.check();
  }
  check() {
    const S = this.S,
      e = this.e;
    this.checked = true;
    if (e.mv) S.cancel(e);
    const sq = this.open();
    this.free = this.max - this.phase - 1;
    if (this.free <= 0 || !sq.length) {
      this.mate(!sq.length && this.free > 0);
      return;
    }
    if (this.type === 'kr' && this.castled) {
      this.castled = false;
      this.outT = S.t;
      this.shieldDown();
    } // driven out of his castle
    if (this.free === 1 && S.level < 3 && !this.offered && !S.o.noDraw && !(this.guard && !this.guard.dead)) {
      this.offer(sq);
      return;
    }
    S.stagger(e, null, 3.4);
    e.action = 'kneel';
    e.r0 ||= e.r;
    e.r = e.r0 * 1.28;
    S.mark('!', 'Check', e, 0);
    S.emit('check', { left: this.free, squares: sq, ent: e });
    S.emit('slowmo', { scale: 0.3, time: 420 });
    S.talk(this.e, 'check' + (this.phase + 1), true);
    e.checked = true;
    this.phase++;
    this.fleeT = 3.4;
    this.dealt = 0;
  }
  // One square is left, and he knows it. He lays the sword down and holds out his hand, open, on the floor before you: that is how a draw is agreed at the board. Walk into it and stand there: half a point, and nobody
  // falls. Strike him: declined, and he gets up. (Only the kings of the first two levels. The last one has never offered a draw in his life.)
  offer(sq) {
    const S = this.S,
      e = this.e,
      yaw = this.handYaw();
    this.offered = true;
    this.phase++;
    this.dealt = 0;
    e.checked = true;
    S.hush();
    S.truce = true;
    S.stageT = 99;
    S.idle(e);
    e.stag = e.stun = 0;
    e.r0 ||= e.r;
    e.r = e.r0 * 1.28;
    e.action = 'offer';
    e.phase = 'windup';
    e.at = 0;
    e.pt = 0;
    e.pd = OFFER.down;
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      x = e.x + fx(yaw) * PALM.f + c * PALM.s,
      z = e.z + fz(yaw) * PALM.f - s * PALM.s;
    e.offer = { p: 0, t: 0, left: OFFER.wait, open: false, yaw, x, z, r: PALM.r, y: PALM.y, sent: 0 };
    S.mark('!', 'Check', e, 0);
    S.emit('check', { left: this.free, squares: sq, ent: e, offer: true });
    S.emit('slowmo', { scale: 0.3, time: 420 });
    S.emit('draw', { on: 'offer', ent: e, x, z, r: PALM.r, time: OFFER.down + OFFER.wait });
    S.scene(2.4, e, 'offer');
  }
  // so that nothing hides the hand: it comes to lie on the side of the camera, on whole floor, as near to you as that allows
  handYaw() {
    const S = this.S,
      e = this.e,
      h = S.hero;
    let best = Math.PI,
      bs = 1e9;
    for (let i = -4; i <= 4; i++) {
      const yaw = Math.PI + (i * Math.PI) / 12,
        x = e.x + fx(yaw) * PALM.f + Math.cos(yaw) * PALM.s,
        z = e.z + fz(yaw) * PALM.f - Math.sin(yaw) * PALM.s;
      let c =
        Math.abs(i) * 0.08 +
        Math.abs(wrap(yawOf(h.x - e.x, h.z - e.z) - yaw)) * 0.35 +
        Math.max(0, Math.abs(x) - 9.6) * 3 +
        Math.max(0, z - 9.6) * 3;
      for (const [a, b] of [
        [0, 0],
        [1.3, 0],
        [-1.3, 0],
        [0, 1.3],
        [0, -1.3],
      ])
        if (this.tiles[this.tileAt(x + a, z + b)] >= 3) c += 1.6;
      for (const q of S.cols) if (!q.gone && Math.hypot(q.x - x, q.z - z) < (q.r || Math.hypot(q.hw, q.hd)) + 1.5) c += 2.5;
      if (c < bs) {
        bs = c;
        best = yaw;
      }
    }
    return best;
  }
  stepOffer(dt) {
    const S = this.S,
      e = this.e,
      o = e.offer,
      h = S.hero,
      d = Math.hypot(h.x - o.x, h.z - o.z);
    o.t += dt;
    e.at += dt;
    e.pt = clamp(e.at / e.pd);
    e.yaw = turnTo(e.yaw, o.yaw, 3.2 * dt);
    const up = o.agreed ? 1 : e.action === 'offer' && (e.phase === 'loop' || e.pt > 0.8) ? smooth(clamp((o.r + 0.35 - d) / 0.55)) : 0;
    h.perch = lerp(h.perch || 0, o.y * up, 1 - Math.exp(-13 * dt)); // he climbs on it
    if (o.agreed) {
      h.at += dt;
      const k = 1 - Math.exp(-5 * dt);
      h.x += (o.x - h.x) * k;
      h.z += (o.z - h.z) * k;
      h.yaw = turnTo(h.yaw, yawOf(e.x - h.x, e.z - h.z), 5 * dt);
    }
    if (e.action === 'offer') {
      // it comes down slowly, and whoever stands there is gently pushed out: nobody agrees to a draw by accident
      if (!o.free) {
        if (d > o.r + 0.4) o.free = o.open;
        else if (e.phase === 'loop' || e.pt > 0.28) {
          const a = this.aside(o, h),
            L = Math.hypot(a[0] - h.x, a[1] - h.z) || 1,
            v = Math.min(L, 4.5 * dt);
          h.x += ((a[0] - h.x) / L) * v;
          h.z += ((a[1] - h.z) / L) * v;
        }
      }
      if (e.phase === 'windup') {
        if (e.at >= e.pd) {
          e.phase = 'loop';
          e.at = 0;
          e.pt = 0;
          o.open = true;
          S.emit('draw', { on: 'open', ent: e, x: o.x, z: o.z, r: o.r });
        }
        return;
      }
      const on = o.free && d < o.r + 0.15 && !h.dead && !h.dash && !h.mv && h.stun <= 0;
      o.on = on;
      o.left -= dt;
      o.p = clamp(o.p + (on ? dt : -0.8 * dt) / OFFER.stand);
      if (Math.abs(o.p - o.sent) > 0.04 || (o.p !== o.sent && (o.p === 0 || o.p === 1))) {
        o.sent = o.p;
        S.emit('draw', { on: 'p', p: o.p, ent: e });
      }
      if (o.p >= 1) this.agree();
      else if (o.left <= 0 && !on) this.decline('time');
    } else if (e.at >= e.pd && e.phase !== 'loop') {
      if (o.agreed) {
        e.phase = 'loop';
        e.at = 0;
      } else {
        e.offer = null;
        h.perch = 0;
        S.idle(e);
        S.truce = false;
        S.stageT = 0.6;
      }
    } // (then he runs to his last square: step())
  }
  // out of the hand on the nearest side where there is floor: not into a wall, not into him
  aside(o, h) {
    const S = this.S,
      K = this.e,
      R = o.r + 0.75;
    let b = [h.x, h.z],
      bs = 1e9;
    for (let i = 0; i < 24; i++) {
      const y = (i * Math.PI) / 12,
        x = o.x + fx(y) * R,
        z = o.z + fz(y) * R;
      if (
        Math.abs(x) > 11.2 ||
        Math.abs(z) > 11.2 ||
        Math.hypot(x - K.x, z - K.z) < K.r + h.r + 0.1 ||
        S.cols.some(
          (c) =>
            !c.gone && (c.r ? Math.hypot(x - c.x, z - c.z) < c.r + h.r : Math.abs(x - c.x) < c.hw + h.r && Math.abs(z - c.z) < c.hd + h.r),
        )
      )
        continue;
      const s = Math.hypot(x - h.x, z - h.z);
      if (s < bs) {
        bs = s;
        b = [x, z];
      }
    }
    return b;
  }
  // Between him and the wall there is always room for somebody small: nobody is ever locked into the corner behind a king. He draws his robe in at once, and lets it out again slowly
  slim(dt) {
    const k = this.e,
      h = this.S.hero;
    let r = k.r;
    for (const [a, b] of [
      [k.x, h.x],
      [k.z, h.z],
    ])
      if (Math.abs(a) > 6.5 && a * b > 0 && Math.abs(b) - Math.abs(a) > 1.1)
        r = Math.min(r, Math.max(0.85, HALF - Math.abs(a) - 2 * h.r - 0.08));
    k.body = r < (k.body ?? k.r) ? r : Math.min(r, (k.body ?? k.r) + 2.4 * dt);
  }
  // thrown, or free again: until he lands nobody can steer and nothing can hurt him
  soar(dt) {
    const F = this.fly,
      S = this.S,
      h = F.who;
    if (h.dead) {
      this.fly = null;
      return;
    }
    const t = clamp((F.t += dt) / F.T);
    h.x = lerp(F.x0, F.x1, t);
    h.z = lerp(F.z0, F.z1, t);
    h.y = Math.max(0, F.y0 * (1 - t * t) + 1.1 * t * (1 - t));
    h.pt = t;
    h.at += dt;
    if (t < 1) return;
    this.fly = null;
    h.held = h.ghost = false;
    h.y = 0;
    h.inv = 0;
    S.idle(h);
    const dx = F.x1 - F.x0,
      dz = F.z1 - F.z0,
      d = Math.hypot(dx, dz) || 1;
    if (!F.dmg) {
      h.inv = 0.5;
      h.dashStrike = 0.3;
      h.charges = Math.max(h.charges, 1);
      S.emit('land', { ent: h, x: h.x, z: h.z, power: 2, r: 1.2 });
      return;
    }
    S.emit('land', { ent: null, x: h.x, z: h.z, power: 4, r: 2.2, kind: 'thrown', side: 'n' });
    for (const c of S.cols)
      if (!c.gone && Math.hypot(c.x - h.x, c.z - h.z) < Math.max(c.r, c.hw, c.hd) + 1.6) S.breakCol(c, dx / d, dz / d, 4);
    S.hurt(F.by, h, { dmg: F.dmg, pow: 4, kb: 2.2, kind: 'blunt', dx: dx / d, dz: dz / d, thrown: true });
  }
  /** half a point for each. Nobody falls */
  agree() {
    const S = this.S,
      e = this.e,
      o = e.offer,
      h = S.hero;
    o.open = false;
    o.agreed = true;
    o.p = 1;
    if (h.mv) S.cancel(h);
    S.idle(h);
    h.action = 'truce';
    h.phase = 'loop';
    h.at = 0;
    h.held = true;
    h.vx = h.vz = h.kx = h.kz = 0;
    h.dash = null;
    h.yaw = h.aimYaw = yawOf(e.x - h.x, e.z - h.z);
    e.action = 'offerTake';
    e.phase = 'active';
    e.at = 0;
    e.pt = 0;
    e.pd = OFFER.take;
    S.over = { win: true, kind: 'k', draw: true };
    S.endDelay = OFFER.take + 0.5;
    S.mark('=', 'Draw', e, 0);
    S.emit('draw', { on: 'agreed', ent: e, x: o.x, z: o.z });
    if (e.nemesis) S.homeE = e;
  }
  /** 'strike': you have answered with your weapon. 'time': you have not answered at all */
  decline(by) {
    const S = this.S,
      e = this.e,
      o = e.offer;
    if (!o || o.agreed || e.action === 'offerNo') return;
    o.open = false;
    o.by = by;
    e.action = 'offerNo';
    e.phase = 'active';
    e.at = 0;
    e.pt = 0;
    e.pd = OFFER.no;
    S.stats.declined = 1;
    S.emit('draw', { on: 'declined', by, ent: e, x: o.x, z: o.z });
  }
  // he may be hurt while he kneels, but not more than a third of the next piece
  cap(e, dmg) {
    if (!e.checked) return dmg;
    const room = e.seg * 0.34 - this.dealt;
    dmg = Math.max(0, Math.min(dmg, room));
    this.dealt += dmg;
    return dmg;
  }
  escape(e) {
    // to the free square that is furthest from you
    const S = this.S,
      sq = this.open();
    if (!sq.length) {
      this.mate(true);
      return null;
    }
    this.checked = false;
    e.checked = false;
    e.r = e.r0 || e.r;
    S.emit('phase', { n: this.phase, of: this.max - 1 });
    if (this.phase === 1 && this.type !== 'kq') this.house(1.25, 4.0);
    let best = sq[0],
      bs = -1e9;
    for (const [x, z] of this.run()) {
      const s = Math.hypot(x - S.hero.x, z - S.hero.z) + S.rng() * 2;
      if (s > bs) {
        bs = s;
        best = [x, z];
      }
    }
    this.fled = true;
    return best;
  }
  // THE KING RUNS. As long as one square beside him is free he gets out of check, and then he runs as far as he can: two squares at once, never behind the camera
  run() {
    const i0 = bi(this.e.x),
      j0 = bi(this.e.z),
      out = [];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) <= 2 && (i !== i0 || j !== j0) && this.tiles[j * 4 + i] < 3)
          out.push([big(i), big(j)]);
    return out.length ? out : this.open();
  }
  // A rook in a castle does not simply die of one great blow: when he has lost a good third, and once more later, the king takes him out of danger (and you have seen what this fight is about)
  saves(e) {
    const S = this.S,
      k = this.e,
      n = this.castledN || 0;
    if (this.type === 'kq') {
      if (e.turned || e.hp > e.maxHp * 0.5) return false;
      e.hp = Math.round(e.maxHp * 0.5);
      return false;
    }
    if (this.type !== 'kr' || n > 1 || !this.castled || this.checked || k.stag > 0) return false;
    const floor = Math.round(e.maxHp * [0.6, 0.28][n]);
    if (e.hp > floor) return false;
    e.hp = floor;
    if (e.mv) S.cancel(e);
    e.stag = e.stun = 0;
    e.poise = e.maxPoise;
    e.stagIm = 1.6;
    e.inv = 0.5;
    S.idle(e);
    if (k.mv?.name !== 'step') {
      if (k.mv) S.cancel(k);
      S.idle(k);
      k.brain.reset();
    }
    return true;
  }
  // ------------------------------------------------------------------------------ what only he can do (kings.js)
  light() {
    if (!(this.sealT > 0)) return;
    this.sealT = 0;
    this.S.emit('seal', { on: 'light', ent: this.e, x: this.e.x, z: this.e.z });
  }
  unring() {
    for (const c of this.ring || [])
      if (!c.gone && c !== this.e.stuckIn) {
        c.gone = true;
        this.S.emit('wallDown', { id: c.id });
      }
    this.ring = null;
  }
  /** where he goes in the dark: first past you, then onto the square you stand on */
  behind(i) {
    const h = this.S.hero,
      k = this.e,
      X = k.x - h.x,
      Z = k.z - h.z,
      D = Math.hypot(X, Z) || 1;
    let b = null,
      bs = 1e9;
    for (const [x, z] of this.run()) {
      const u = x - h.x,
        v = z - h.z,
        d = Math.hypot(u, v) || 1,
        s = (i ? d : Math.abs(d - 6) + (3 * (X * u + Z * v)) / (D * d)) + this.S.rng();
      if (s < bs) {
        bs = s;
        b = [x, z];
      }
    }
    return b;
  }
  gap() {
    const h = this.S.hero,
      k = this.e;
    return Math.hypot(h.x - k.x, h.z - k.z) - k.r - h.r;
  }
  // NOBODY SNIPES A KING FROM A CORNER. Three shots from afar, or three seconds in the same far place, and he has had enough: he answers (see `answer`)
  watchHim(dt) {
    const h = this.S.hero,
      C = this.camp || (this.camp = { x: h.x, z: h.z, t: 0 });
    this.far = Math.max(0, (this.far || 0) - dt * 0.22);
    if (this.gap() < 7.5 || Math.hypot(h.x - C.x, h.z - C.z) > 4) {
      C.x = h.x;
      C.z = h.z;
      C.t = Math.max(0, C.t - 1.5);
    } else C.t += dt * (Math.min(HALF - Math.abs(h.x), HALF - Math.abs(h.z)) < 3 ? 1.35 : 1);
  }
  // (whoever has just come in may look around first; whoever shoots gets his answer at once)
  fed() {
    const shot = (this.far || 0) >= 2.6;
    return (
      !this.e.sit &&
      !this.castled &&
      this.S.t > (this.answerAt || (shot ? 3 : 14 - 2 * this.S.level)) &&
      this.gap() > 6 &&
      (shot || (this.camp?.t || 0) > 2.6)
    );
  }
  mate(net) {
    const S = this.S,
      e = this.e;
    if (this.mated) return;
    this.mated = true;
    this.light();
    this.unring();
    e.stuckIn = null;
    e.hp = 0;
    S.over = { win: true, kind: 'k' };
    S.powers.on('won', S.hero);
    if (e.mv) S.cancel(e);
    e.dead = true;
    e.deadT = 0;
    e.stag = 0;
    e.action = 'topple';
    e.phase = 'active';
    e.at = 0;
    e.pd = 2.6;
    e.pt = 0;
    for (const f of S.ents) if (f !== e && f.side === 'b' && !f.dead) S.die(f, { dx: 0, dz: 0, pow: 3 });
    S.scatter();
    S.mark('!!', net ? 'Smothered mate' : 'Checkmate', e, 0);
    S.talk(e, net ? 'net' : 'mate', true);
    S.emit('mate', { ent: e, net });
    S.emit('death', { ent: e, dx: 0, dz: 1, power: 4, topple: true });
    S.emit('slowmo', { scale: 0.2, time: 1500 });
    S.still();
    S.endDelay = 3.4;
    if (e.nemesis) S.homeE = e;
  }
  // The old one leans on a broken column (S4: places2.js). With the first move he makes it goes down, away from him
  rise() {
    const S = this.S,
      k = this.e;
    this.risen = true;
    for (const c of S.cols)
      if (!c.gone && c.trap?.topple && Math.hypot(c.x - k.x, c.z - k.z) < k.r) S.breakCol(c, c.x < k.x ? -1 : 1, 0, 4, k);
  }
  // and at the end nothing stands where nine metres of him come down: it breaks at the moment he reaches it (S3: toppleStep in actors/actor.js, he falls along x, towards the middle)
  crush() {
    const S = this.S,
      k = this.e,
      d = k.x > 0 ? -1 : 1,
      u = clamp((k.deadT - 0.42) / 1.63),
      lean = 1.42 * Math.pow(u, 2.9);
    if (this.crushed) return;
    if (u >= 1) this.crushed = true;
    for (const c of S.cols) {
      const a = (c.x - k.x) * d;
      if (
        c.gone ||
        c.hp >= 99 ||
        a < 0 ||
        a > 9.5 ||
        Math.abs(c.z - k.z) > 1.7 + (c.r || c.hd) ||
        (u < 1 && Math.tan(lean) * (c.low ? 1 : 5.5) < a - 1.6)
      )
        continue;
      c.trap = null;
      c.coals = 0;
      S.breakCol(c, d, 0, 4);
    }
  }
  // the rook's charge hit his own king: the back rank
  backRank(rook) {
    const S = this.S,
      e = this.e;
    if (!this.castled) return;
    S.mark('!!', 'Back rank', e, 0);
    S.talk(e, 'backrank', true);
    S.emit('land', { ent: rook, x: e.x, z: e.z, power: 4, r: 5 });
    S.emit('slowmo', { scale: 0.25, time: 500 });
    e.hp = Math.max(1, e.hp - e.seg * 0.75);
    S.hurt({ side: 'w', role: 'support', kind: 'r', x: rook.x, z: rook.z }, rook, {
      dmg: rook.maxHp * 0.3,
      poise: 999,
      pow: 4,
      kb: 0,
      kind: 'blunt',
      dx: -fx(rook.yaw),
      dz: -fz(rook.yaw),
    });
    this.hurt(e);
  }
  died(e) {
    const S = this.S;
    if (e !== this.guard) return;
    const k = this.e;
    this.castled = false;
    this.guard = null;
    this.shieldDown();
    S.support.hush('lane');
    if (k.mv) S.cancel(k);
    if (k.stag <= 0) S.idle(k);
    S.foe = k;
    S.emit('phase', { n: 'king', type: this.type, of: this.max - 1 });
    S.emit('slowmo', { scale: 0.2, time: 900 });
    S.talk(this.e, this.type === 'kq' ? 'queenlost' : 'rooklost', true);
    this.house(0.16, 5.0);
    k.sit = false;
    this.awe = k.stag < 0.8;
    k.brain.reset(); // for one breath nobody strikes: his house comes down, and he looks up (S4: src/world/acts.js)
  }
  // he castles again when his rook has lost a half, and once more shortly before the end
  wantCastle() {
    const r = this.guard,
      n = this.castledN || 0;
    return !!r && !r.dead && r.stag <= 0 && r.hp / r.maxHp < [0.62, 0.3, -1][Math.min(2, n)];
  }
  step(dt) {
    const k = this.e;
    if (!this.risen && k.mv) this.rise();
    stepOwn(this.S, this, dt);
    if (this.fly) this.soar(dt);
    {
      const h = this.S.hero;
      if (h.held && !this.fly && (h.action === 'caught' || h.action === 'stab') && k.mv?.script !== 'hold') {
        k.grab = null;
        h.held = h.ghost = false;
        h.y = 0;
        this.S.idle(h);
      }
    }
    /* nobody hangs in a fist that isn't there */ if (k.offer) {
      this.stepOffer(dt);
      return;
    }
    this.hug = this.gap() < 1.7 && !k.mv?.script ? Math.min(6, (this.hug || 0) + dt) : Math.max(0, (this.hug || 0) - dt * 0.6);
    this.watchHim(dt);
    k.aimYaw = yawOf(this.S.hero.x - k.x, this.S.hero.z - k.z);
    if (k.sit) k.yaw = Math.PI;
    if (this.checked && !this.mated && this.e.stag <= 0 && !this.e.mv) {
      const to = this.escape(this.e);
      if (to) {
        this.e.dest = to;
        this.S.begin(this.e, { ...FOE.k.step, w: 0.7, flee: true });
      }
    }
  }
}
function place(e) {
  e.px = e.rx = e.x;
  e.pz = e.rz = e.z;
  e.pyaw = e.ryaw = e.yaw;
}
const cache = {};
// the guard of a king is a giant: he reaches further, and he is slower (sim.js begin: his windup), so that one can walk out of the circle under his fists
function scaled(kind, k) {
  const id = kind + k;
  if (cache[id]) return cache[id];
  const out = {};
  for (const n in FOE[kind]) {
    const m = { ...FOE[kind][n] };
    if (m.hit) {
      m.hit = { ...m.hit };
      for (const p of ['r', 'len', 'w', 'off'])
        if (m.hit[p] && m.hit[p] < 25)
          m.hit[p] *= p === 'w' ? 1 + (k - 1) * 0.6 : p === 'r' && m.hit.shape === 'circle' ? 1 + (k - 1) * 0.5 : k;
    }
    for (const p of ['lunge', 'slam', 'teleLen']) if (m[p]) m[p] *= 1 + (k - 1) * 0.7;
    if (m.ring) m.ring = { ...m.ring, max: 15 };
    m.scaled = k;
    out[n] = m;
  }
  return (cache[id] = out);
}

// one lane that is announced and then burns. delay = seconds until it appears
export function lane(S, pts, o = {}) {
  const { w = 2.7, time = 1.0, delay = 0, dmg = 17, src, pow = 3 } = o;
  const go = () => {
    if (S.over) return;
    const T = S.tele({ side: 'b', owner: null, heavy: true, time, shape: 'path', pts, w, off: 0, decree: true }, pts[0][0], pts[0][1], 0);
    T.locked = true;
    S.support.later(
      time,
      (p) => {
        T.prog = p;
        T.left = time * (1 - p);
      },
      (cut) => {
        S.teleEnd(T, !cut);
        if (cut) return;
        S.emit('decreeFire', { pts, w, id: T.id });
        const L = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1,
          ux = (pts[1][0] - pts[0][0]) / L,
          uz = (pts[1][1] - pts[0][1]) / L;
        for (const t of S.ents)
          if (!t.dead && !t.out && t.side === 'w' && t.y < 1.7 && distToPath(t.x, t.z, pts).d < w / 2 + t.r * 0.7)
            S.hurt(src, t, { dmg, poise: 0, pow, kb: 2, kind: 'blast', dx: ux, dz: uz });
      },
      'lane',
    );
  };
  if (delay > 0)
    S.support.later(
      delay,
      null,
      (cut) => {
        if (!cut) go();
      },
      'lane',
    );
  else go();
}
const rankLane = (j) => [
    [-HALF, tileMid(j)],
    [HALF, tileMid(j)],
  ],
  fileLane = (i) => [
    [tileMid(i), -HALF],
    [tileMid(i), HALF],
  ];

Object.assign(SCRIPTS, {
  // the guard of a king jumps down in front of him
  arrive: {
    lands: true,
    start(S, e, m) {
      e.leap = { x0: e.x, z0: e.z, x1: e.to[0], z1: e.to[1] };
      if (m.slam && !m.silent) {
        e.tele = S.tele({ side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'circle', r: m.slam, off: 0 }, e.to[0], e.to[1], 0);
        e.tele.locked = true;
        e.keep = e.tele;
      }
    },
    windup(S, e, m) {
      if (e.keep) {
        e.tele = null;
        S.nearing(e, e.keep, e.keep.time - e.pT, 4);
      }
    },
    fire(S, e) {
      e.ghost = true;
      S.emit('leap', { ent: e, big: true });
    },
    active(S, e, m) {
      const L = e.leap,
        t = e.pt;
      e.x = lerp(L.x0, L.x1, t);
      e.z = lerp(L.z0, L.z1, t);
      e.y = m.h * 4 * t * (1 - t);
      S.nearing(e, e.keep, e.pd - e.pT, 4);
    },
    after(S, e, m) {
      e.y = 0;
      e.ghost = false;
      if (e.keep) {
        S.teleEnd(e.keep, true);
        e.keep = null;
      }
      S.emit('land', { ent: e, x: e.x, z: e.z, power: 4, r: 3.4 });
      if (m.slam && m.dmg)
        for (const t of S.enemiesOf(e)) {
          const d = Math.hypot(t.x - e.x, t.z - e.z);
          if (d < m.slam + t.r * 0.6 && t.y < 1.7)
            S.hurt(e, t, {
              dmg: m.dmg,
              pow: 4,
              kb: 4,
              kind: 'blunt',
              dx: d > 0.05 ? (t.x - e.x) / d : 0,
              dz: d > 0.05 ? (t.z - e.z) / d : 1,
            });
        }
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
  kingStep: {
    lands: true,
    start(S, e, m) {
      const B = e.boss,
        T = S.hero;
      if (!e.dest) {
        let best = null,
          bs = 1e9;
        for (const [x, z] of B.open()) {
          const s = Math.hypot(x - T.x, z - T.z) + S.rng() * 2;
          if (s < bs) {
            bs = s;
            best = [x, z];
          }
        }
        e.dest = best || [e.x, e.z];
      }
      const [x, z] = e.dest;
      e.leap = { x0: e.x, z0: e.z, x1: x, z1: z };
      e.tele2 = S.tele(
        { side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'lane', len: BIG, w: BIG, off: 0, square: true },
        x,
        z + BIG / 2,
        0,
      );
      e.tele2.locked = true;
    },
    windup(S, e, m, dt) {
      const L = e.leap,
        T = e.tele2;
      if (Math.hypot(L.x1 - e.x, L.z1 - e.z) > 0.1) e.yaw = turnTo(e.yaw, yawOf(L.x1 - e.x, L.z1 - e.z), 3 * dt);
      S.nearing(e, T, T.time - e.pT, m.pow);
    },
    fire(S, e) {
      S.emit('leap', { ent: e, big: true });
      e.ghost = true;
    },
    active(S, e, m) {
      const L = e.leap,
        t = smooth(e.pt);
      e.x = lerp(L.x0, L.x1, t);
      e.z = lerp(L.z0, L.z1, t);
      e.y = Math.sin(e.pt * Math.PI) * 1.6;
      S.nearing(e, e.tele2, e.pd - e.pT, m.pow);
    },
    after(S, e, m) {
      e.y = 0;
      e.ghost = false;
      e.dest = null;
      if (e.tele2) {
        S.teleEnd(e.tele2, true);
        e.tele2 = null;
      }
      S.emit('land', { ent: e, x: e.x, z: e.z, power: 4, r: 4.5, king: true });
      e.boss.crack(e.leap.x0, e.leap.z0, 1);
      for (const t of S.ents)
        if (
          !t.dead &&
          t.side === 'w' &&
          t.y < 1.7 &&
          Math.abs(t.x - e.x) < BIG / 2 + t.r * 0.5 &&
          Math.abs(t.z - e.z) < BIG / 2 + t.r * 0.5
        ) {
          const d = Math.hypot(t.x - e.x, t.z - e.z) || 1;
          S.hurt(e, t, { dmg: m.dmg, pow: 4, kb: 5, kind: 'blunt', dx: (t.x - e.x) / d, dz: (t.z - e.z) / d });
        }
      if (!m.quiet) S.ring(e, e.x, e.z, { speed: 10.5, max: 15, dmg: 12, w: 0.9 });
      for (const c of S.cols) if (!c.gone && Math.hypot(c.x - e.x, c.z - e.z) < 3.6) S.breakCol(c, 0, 1, 4);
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
  // He strikes the floor, a crack runs through the hall to where you stand, and that place is gone for the rest of the fight
  quake: {
    lands: true,
    spot(S) {
      const h = S.hero;
      return [big(bi(h.x)), big(bi(h.z))];
    },
    start(S, e, m) {
      const [x, z] = (e.quakeAt = this.spot(S));
      e.tele2 = S.tele(
        { side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'lane', len: BIG, w: BIG, off: 0, square: true },
        x,
        z + BIG / 2,
        0,
      );
    },
    windup(S, e, m) {
      const T = e.tele2;
      if (!T) return;
      S.nearing(e, T, T.time - e.pT, m.pow);
      if (e.pt < m.track) {
        const [x, z] = this.spot(S);
        if (x !== e.quakeAt[0] || z !== e.quakeAt[1]) {
          e.quakeAt = [x, z];
          T.x = T.px = x;
          T.z = T.pz = z + BIG / 2;
          T.moved = true;
        }
      } else T.locked = true;
    },
    fire(S, e) {
      const [x, z] = e.quakeAt;
      S.emit('land', { ent: e, x: e.x, z: e.z, power: 4, r: 4, king: true });
      S.emit('crack', { ent: e, x0: e.x, z0: e.z, yaw: yawOf(x - e.x, z - e.z), len: Math.hypot(x - e.x, z - e.z) });
    },
    active(S, e, m) {
      S.nearing(e, e.tele2, e.pd - e.pT, m.pow);
    },
    after(S, e, m) {
      const [x, z] = e.quakeAt;
      if (e.tele2) {
        S.teleEnd(e.tele2, true);
        e.tele2 = null;
      }
      e.boss.crack(x, z, 3);
      S.emit('ground', { ent: e, x, z });
      for (const c of S.cols) if (!c.gone && Math.abs(c.x - x) < BIG / 2 && Math.abs(c.z - z) < BIG / 2) S.breakCol(c, 0, 1, 4);
      for (const t of S.ents)
        if (
          !t.dead &&
          !t.out &&
          t.side === 'w' &&
          t.y < 1.7 &&
          Math.abs(t.x - x) < BIG / 2 + t.r * 0.5 &&
          Math.abs(t.z - z) < BIG / 2 + t.r * 0.5
        ) {
          const d = Math.hypot(t.x - x, t.z - z) || 1;
          S.hurt(e, t, { dmg: m.dmg, pow: 4, kb: 5, kind: 'blunt', dx: (t.x - x) / d, dz: (t.z - z) / d });
        }
    },
    cancel(S, e) {
      if (e.tele2) {
        S.teleEnd(e.tele2, false);
        e.tele2 = null;
      }
    },
  },
  // the last calm moment: he gets up, plants his sword and looks at what is falling round him
  awe: {
    fire(S, e) {
      S.emit('land', { ent: e, x: e.x, z: e.z + 2.4, power: 3, r: 3, plant: true });
    },
  },
  // HE PICKS YOU UP. The shadow of his hand is over you and goes where you are going, as far as his arm reaches (e.reach = {x, z, r}: where it comes down); when it stands still, turn round or dash. Whoever is under it when it closes hangs in his fist (hold)
  grab: {
    lands: true,
    spot(S, e) {
      const h = S.hero,
        dx = h.x + (h.dash ? 0 : h.vx * 0.24) - e.x,
        dz = h.z + (h.dash ? 0 : h.vz * 0.24) - e.z,
        R = clamp(Math.hypot(dx, dz), 2.9, 5.6),
        a = e.yaw + clamp(wrap(yawOf(dx, dz) - e.yaw), -1.0, 1.0);
      return [clamp(e.x + fx(a) * R, -11, 11), clamp(e.z + fz(a) * R, -11, 11)];
    },
    start(S, e, m) {
      const [x, z] = this.spot(S, e);
      e.reach = { x, z, r: m.rad };
      e.tele2 = S.tele(
        { side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'circle', r: m.rad, off: 0, hand: true, thumb: 1 },
        x,
        z,
        e.yaw,
      );
    },
    windup(S, e, m, dt) {
      const T = e.tele2,
        o = e.reach;
      if (!T) return;
      S.nearing(e, T, T.time - e.pT, m.pow);
      if (e.pt < 0.74) {
        const [x, z] = this.spot(S, e),
          dx = x - o.x,
          dz = z - o.z,
          d = Math.hypot(dx, dz) || 1,
          v = Math.min(d, 9 * dt);
        o.x += (dx / d) * v;
        o.z += (dz / d) * v;
        S.teleSet(T, o.x, o.z, e.yaw);
        T.moved = true;
      } else if (!T.locked) {
        T.locked = true;
        S.emit('lock', { ent: e, tele: T });
      }
    },
    active(S, e, m) {
      S.nearing(e, e.tele2, e.pd - e.pT, m.pow);
    },
    after(S, e, m) {
      const o = e.reach;
      let got = null;
      if (e.tele2) {
        S.teleEnd(e.tele2, true);
        e.tele2 = null;
      }
      S.emit('land', { ent: e, x: o.x, z: o.z, power: 3, r: o.r, kind: 'hand' });
      for (const t of S.ents)
        if (!t.dead && !t.out && t.side === 'w' && t.y < 1.7 && Math.hypot(t.x - o.x, t.z - o.z) < o.r + t.r * 0.55) {
          const dx = t.x - e.x,
            dz = t.z - e.z,
            d = Math.hypot(dx, dz) || 1,
            me = t.role === 'hero',
            form = t.kind,
            r = S.hurt(e, t, { dmg: me ? m.dmg : 20, pow: 3, kb: me ? 0 : 4, kind: 'blunt', dx: dx / d, dz: dz / d, grab: me });
          if (me && r === 'hit' && !t.dead && t.kind === form) got = t;
        }
      const his = e.mv === m && !S.over; // (your armour may strike back in this very moment and throw him off his balance, or mate him: then he lets go before he has you)
      if (got && his) {
        e.boss.got = e.boss.lifted = true;
        S.begin(e, e.moves.hold);
      } else {
        S.emit('grab', { on: 'miss', ent: e, x: o.x, z: o.z });
        if (his) S.talk(e, 'grabMiss');
      }
    },
    cancel(S, e) {
      if (e.tele2) {
        S.teleEnd(e.tele2, false);
        e.tele2 = null;
      }
    },
  },
  // ...up to his face. Every button is a stab, and after a few of them he lets go. Otherwise he throws you: as far as the hall is long, and what stands there breaks
  hold: {
    start(S, e, m) {
      const h = S.hero;
      if (h.mv) S.cancel(h);
      S.idle(h);
      h.dash = null;
      h.stag = h.stun = 0;
      h.vx = h.vz = h.kx = h.kz = 0;
      h.held = true;
      h.ghost = true;
      h.action = 'caught';
      h.phase = 'loop';
      h.at = 0;
      const need = 4;
      /* measured: whoever sees the sign for the first time has one second left. It shall be a proud moment, not a tax */ e.grab = {
        t: 0,
        n: 0,
        need,
        who: h,
        last: S.t,
        x0: h.x,
        z0: h.z,
        y: 0,
      };
      S.emit('grab', { on: 'take', ent: e, who: h, time: e.pd, need });
      S.talk(e, 'grab', true);
    },
    place(S, e, k) {
      const y = e.yaw,
        c = Math.cos(y),
        s = Math.sin(y);
      return [e.x + fx(y) * 2.75 + c * 0.05 * k, 7.15 - 0.88 * S.hero.height, e.z + fz(y) * 2.75 - s * 0.05 * k];
    }, // where he holds you: eye to eye (S3: actors/grip.js)
    windup(S, e, m, dt) {
      const g = e.grab,
        h = S.hero;
      if (!g || !h.held) return;
      g.t += dt;
      const k = smooth(clamp((g.t - 0.08) / 0.55)),
        [x, y, z] = this.place(S, e, 1);
      h.x = lerp(g.x0, x, k);
      h.z = lerp(g.z0, z, k);
      h.y = g.y = y * k;
      h.yaw = turnTo(h.yaw, yawOf(e.x - h.x, e.z - h.z), 9 * dt);
      h.at += dt;
      for (const b of ['light', 'heavy', 'dash', 'ult']) {
        const t = S.buf[b] ?? -9;
        if (t <= g.last || S.t - t > 0.2) continue;
        g.last = t;
        g.n++;
        S.buf[b] = -9;
        const d = Math.hypot(e.x - h.x, e.z - h.z) || 1,
          nx = (e.x - h.x) / d,
          nz = (e.z - h.z) / d;
        S.emit('grab', { on: 'stab', ent: e, who: h, n: g.n, need: g.need, x: e.x - nx * 1.05, y: 7.3, z: e.z - nz * 1.05 });
        h.action = 'stab';
        h.at = 0;
        S.hurt(h, e, {
          dmg: 12,
          poise: 0,
          pow: g.n >= g.need ? 3 : 2,
          kb: 0,
          kind: 'pierce',
          dx: nx,
          dz: nz,
          melee: true,
          x: e.x - nx * 1.05,
          y: 7.3,
          z: e.z - nz * 1.05,
        });
        if (e.mv !== m) return;
        if (g.n >= g.need) {
          S.mark('!!', 'Zwischenzug', e, 0);
          S.gauge = Math.min(1, S.gauge + 0.12);
          S.cancel(e);
          S.stagger(e, null, 1.7);
          S.talk(e, 'grabFree', true);
          return;
        }
        break;
      }
    },
    fire(S, e, m) {
      // the way he throws: before him, where the hall is longest, and not into anything that does not break
      const g = e.grab,
        h = S.hero;
      if (!g || !h.held) return;
      let best = null,
        bs = -1e9;
      for (let i = -5; i <= 5; i++)
        for (const L of [7.5, 9, 10.5]) {
          const y = e.yaw + i * 0.2,
            x = e.x + fx(y) * L,
            z = e.z + fz(y) * L;
          if (
            Math.abs(x) > 10.6 ||
            Math.abs(z) > 10.6 ||
            S.cols.some((c) => !c.gone && c.hp >= 99 && Math.hypot(c.x - x, c.z - z) < Math.max(c.r, c.hw, c.hd) + 1)
          )
            continue;
          const s =
            L -
            Math.abs(i) * 0.5 +
            (S.cols.some((c) => !c.gone && c.hp < 99 && Math.hypot(c.x - x, c.z - z) < 2) ? 2.5 : 0) +
            (z > e.z ? 0.8 : 0);
          if (s > bs) {
            bs = s;
            best = [x, z];
          }
        }
      const [x, z] = best || [clamp(e.x + fx(e.yaw) * 6, -10.6, 10.6), clamp(e.z + fz(e.yaw) * 6, -10.6, 10.6)];
      e.grab = null;
      S.boss.fly = { who: h, by: e, t: 0, T: 0.44, x0: h.x, y0: h.y, z0: h.z, x1: x, z1: z, dmg: m.dmg };
      h.action = 'thrown';
      h.phase = 'active';
      h.at = 0;
      h.pt = 0;
      h.yaw = yawOf(h.x - x, h.z - z);
      S.emit('grab', { on: 'throw', ent: e, who: h, x, z, time: 0.44 });
    },
    cancel(S, e) {
      const g = e.grab,
        h = S.hero;
      e.grab = null;
      if (!g || !h.held) return;
      const d = Math.hypot(h.x - e.x, h.z - e.z) || 1,
        ux = (h.x - e.x) / d,
        uz = (h.z - e.z) / d;
      S.boss.fly = {
        who: h,
        by: e,
        t: 0,
        T: 0.5,
        x0: h.x,
        y0: h.y,
        z0: h.z,
        x1: clamp(h.x + ux * 1.2, -11, 11),
        z1: clamp(h.z + uz * 1.2, -11, 11),
        dmg: 0,
      };
      h.action = 'enter';
      h.phase = 'active';
      h.at = 0;
      h.pt = 0;
      S.emit('grab', { on: 'free', ent: e, who: h, time: 0.5 });
    },
  },
  // his pieces step in between
  // a king who stands alone has only one hope left: a pawn that runs
  command: {
    fire(S, e) {
      const run = S.boss.alone && !S.ents.some((f) => f.role === 'add' && !f.dead && (f.promoted || f.mem.runner));
      const n = S.level + 1 - S.ents.filter((f) => f.role === 'add' && !f.dead).length;
      for (let i = 0; i < Math.min(2 + (S.level > 2 ? 1 : 0), Math.max(0, n)); i++) {
        const x = clamp(e.x + (i - 0.5) * 4.5, -10.5, 10.5),
          z = clamp(e.z + 3.8, -10.5, 10.5);
        const p = S.makeFoe('p', { role: 'add', x, z, yaw: Math.PI, hpMul: run && !i ? 0.34 : 0.42 });
        if (run && !i) p.mem.runner = true;
        S.emit('spawn', { ent: p, summon: true });
      }
      S.talk(e, run ? 'runner' : 'between', true);
    },
  },
  // the lines of his army, one after the other, like somebody thinking aloud
  decree: {
    fire(S, e) {
      const h = S.hero,
        L = S.level,
        p = S.rng.int(L > 1 ? 4 : 3),
        ix = tileOf(h.x),
        iz = tileOf(h.z),
        src = { side: 'b', role: 'support', kind: 'k', x: e.x, z: e.z },
        dmg = 17,
        time = 1.05;
      S.emit('decree', { n: p, ent: e });
      if (p === 0) {
        const up = S.rng() < 0.5;
        for (let i = 0; i < 8; i += 2) lane(S, rankLane(up ? 7 - i : i), { delay: i * 0.17, time, dmg, src });
        for (let i = 1; i < 8; i += 2) lane(S, rankLane(up ? 7 - i : i), { delay: 1.15 + i * 0.17, time, dmg, src });
      } // two rooks up the board
      else if (p === 1) {
        for (let i = 0; i < 3; i++)
          S.support.later(
            0.02 + i * 0.62,
            null,
            (cut) => {
              if (cut) return;
              lane(S, fileLane(tileOf(h.x + h.vx * 0.5)), { time, dmg, src });
              lane(S, rankLane(tileOf(h.z + h.vz * 0.5)), { time, dmg, src });
            },
            'lane',
          );
      } // cross hairs, three times
      else if (p === 2) {
        for (let i = 0; i < 4; i++)
          S.support.later(
            0.02 + i * 0.45,
            null,
            (cut) => {
              if (cut) return;
              const s = i % 2 ? 1 : -1;
              lane(S, diagThrough(tileMid(tileOf(h.x)), tileMid(tileOf(h.z)), s, -1), { w: 2, time, dmg, src });
            },
            'lane',
          );
      } // bishops
      else {
        for (const k of [0, 1, 2, 3, 4, 5, 6, 7])
          if (k !== ix && k !== (ix + (ix < 4 ? 3 : 5)) % 8) lane(S, fileLane(k), { time: 1.35, dmg, src });
        S.support.later(
          1.0,
          null,
          (cut) => {
            if (!cut) for (const k of [0, 2, 4, 6]) lane(S, rankLane(k + (iz % 2 ? 0 : 1)), { time: 1.0, dmg, src });
          },
          'lane',
        );
      } // only two files are open
    },
  },
});

// How he fights. Every free square he loses makes him less calm. On his last one he gets up and walks: three squares, after you.
// He speaks in sentences. Each one asks something else of you: aside, out, in under his arm, away from his hand. How well it suits where you stand (0: not now), and what he does.
// A = one blow (name, how quick, how long he rests after it). c.d how far away you are, c.hot he is angry, c.end his last square, c.hug how long you have been at his feet
const SAY = {
  cut: [
    (c) => (c.d < 0.6 ? 0.7 : c.d < 12 ? 2.4 : 0.6),
    function* (c, A) {
      yield* A('slam', 1, c.hot ? 0.55 : 1.3);
      if (c.hot) yield* A('sweep', 0.78, c.end ? 0.6 : 1.1);
      if (c.end) yield* A('slam', 0.72, 1.4);
    },
  ],
  strokes: [
    (c) => (c.hot && c.d > 0.8 && c.d < 12 ? 1.8 : 0),
    function* (c, A) {
      yield* A('slam', 1, 0.55);
      yield* A('slam', 0.72, c.end ? 0.5 : 1.35);
      if (c.end) yield* A('slam', 0.66, 1.5);
    },
  ],
  scythe: [
    (c) => (c.d < 1.2 ? 1.1 : c.d < 7.5 ? 2.6 : c.hot && c.lv > 1 ? 1.6 : 0.4),
    function* (c, A) {
      const w = c.end || (c.hot && c.lv > 1) ? 'wave' : 'sweep';
      yield* A(w, 1);
      if (c.hot) yield* A(w === 'wave' ? 'waveBack' : 'back', 1);
      if (c.end && c.h.d() < 3) yield* A('stomp', 0.8);
    },
  ],
  boot: [
    (c) => (c.d < 1.6 ? 2.6 : c.d < 3 ? 1.2 : 0),
    function* (c, A) {
      yield* A('stomp', 1, c.hot ? 0.5 : undefined);
      if (c.hot) yield* A('sweep', 0.84);
    },
  ], // out, and in again
  stride: [
    (c) => (c.d < 3 ? 0.35 : c.d < 7 ? 1.1 : 3.2),
    function* (c, A) {
      yield* A('step', 1, 0.3);
      const d = c.h.d();
      if (d < 1.6) yield* A('stomp', 0.85);
      else if (c.hot) yield* A(d < 7 && c.h.R() < 0.6 ? 'sweep' : 'slam', 0.85);
    },
  ],
  march: [
    (c) => (c.end || c.lone ? 2.4 : 0),
    function* (c, A, S, e) {
      S.talk(e, 'walk');
      for (let i = 0; i < 3; i++) yield* c.h.act('step', { w: [0.8, 0.52, 0.46][i], r: i < 2 ? 0.12 : 0.9, quiet: i < 2 });
    },
  ],
  lines: [
    (c) => (c.turn < 3 ? 0 : 2),
    function* (c, A, S, e) {
      yield* c.h.act('decree', c.hot ? { r: 0.15 } : undefined);
      if (c.hot) {
        const d = c.h.d();
        yield* A(d < 1.6 ? 'stomp' : c.h.R() < 0.5 && c.was !== 'slam' ? 'slam' : 'sweep');
      }
    },
  ], // he does not wait for them any more: the lines burn while he strikes
  call: [
    (c) => (c.ph > 0 && c.adds < 2 ? 1.3 : 0),
    function* (c, A) {
      yield* c.h.act('command');
    },
  ],
  grab: [
    (c) => (c.d < 3 && c.S.t - (c.B.grabT ?? -9) > 11 ? 0.5 + Math.min(5, c.hug * 1.3) : 0),
    function* (c, A, S) {
      c.B.grabT = S.t;
      c.B.hug = 0;
      yield* A('grab', c.hot ? 0.88 : 1);
      if (c.hot && !c.B.got) yield* A('sweep', 0.9);
      c.B.got = false;
    },
  ],
};
// what he has just said he does not say again, and what he said a moment ago only seldom; and he never begins with the blow he has just ended with, if there is anything else to say
function choose(c, M) {
  let s = 0;
  const L = [];
  for (const k in SAY) {
    let w = SAY[k][0](c);
    if (w <= 0 || k === M.last) continue;
    const ago = clamp((c.turn - (M.said[k] ?? -9)) / 4);
    w *= 0.12 + 0.88 * ago * ago;
    if (FIRST[k] === c.was) w *= 0.15;
    s += w;
    L.push([k, w]);
  }
  let r = c.h.R() * s;
  for (const [k, w] of L) if ((r -= w) <= 0) return k;
  return L.length ? L[L.length - 1][0] : 'cut';
}
Object.assign(SAY, OWNSAY);
const FIRST = {
  ...OWNFIRST,
  cut: 'slam',
  strokes: 'slam',
  scythe: 'sweep',
  boot: 'stomp',
  stride: 'step',
  march: 'step',
  lines: 'decree',
  call: 'command',
  grab: 'grab',
};
function* king(e, S, h, again) {
  const B = e.boss || S.boss,
    M = (e.mem.talk ||= { said: {}, last: '', was: '', turn: 0 });
  if (!again) yield* h.watch(0.4);
  const adds = () => S.ents.filter((f) => f.role === 'add' && !f.dead).length,
    q = () => [1, 0.86, 0.76, 0.7][Math.min(3, B.phase + (B.alone && S.level > 2 ? 1 : 0))],
    W = (name, k = 1) => e.moves[name].w * k * q(); // every free square he loses makes him faster
  for (;;) {
    if (B.fled) {
      B.fled = false;
      if (B.phase > 0 && !(S.stageT > 0)) {
        yield* h.act('decree', { w: 0.45, r: 0.3 });
        continue;
      }
    } // his lines burn while you run after him
    if (e.stuckIn) {
      yield* h.act('unstick');
      continue;
    }
    if (B.awe) {
      B.awe = false;
      yield* h.act('awe', { r: B.type === 'kq' ? 1.8 : 1.3 });
      continue;
    }
    if (e.sit) {
      // he sits behind her and commands
      yield* h.watch(h.rest(4.2, 6));
      while (S.stageT > 0) yield* h.wait(0.5);
      if (e.sit && B.guard) {
        if (h.R() < 0.35 && adds() < 1) yield* h.act('command');
        else yield* h.act('decree');
      }
      continue;
    }
    if (B.castled && B.type === 'kr') {
      if (B.wantCastle()) {
        yield* castles(e, S, h, B);
        continue;
      }
      if (h.d() < 5 && h.R() < 0.85) {
        if (h.d() < 1.4 || B.inTheWay()) yield* h.act('stomp');
        else yield* h.act('slam', { w: 1.05 });
      }
      yield* h.watch(h.rest(2.2, 3.4));
      if (h.R() < 0.5) yield* h.act('decree');
      continue;
    }
    if (B.type === 'kr' && B.guard && !B.guard.dead && B.guard.stag <= 0 && S.t - (B.outT || 0) > 9 && (B.castledN || 0) < 3) {
      B.castled = true;
      yield* castles(e, S, h, B);
      continue;
    } // his rook still lives: he wants back into a castle
    if (B.fed()) {
      yield* answer(e, S, h, B);
      continue;
    }
    const d = h.d(),
      ph = B.phase,
      end = B.max - ph <= 1,
      hot = ph > 0 || S.level > 1,
      lone = B.alone && S.level > 2; // in an endgame the king is a fighting piece: alone he comes after you from the first moment
    e.rage = end;
    M.turn++;
    const c = { d, h, S, B, ph, hot, end, lone, lv: S.level, adds: adds(), hug: B.hug || 0, turn: M.turn, was: M.was },
      A = function* (n, k = 1, r) {
        M.was = n;
        yield* h.act(n, { w: W(n, k), ...(r ? { r } : null) });
      };
    let k = choose(c, M);
    if (B.alone && ph > 0 && e.mem.called !== ph) {
      e.mem.called = ph;
      k = 'call';
    }
    M.last = k;
    M.said[k] = M.turn;
    yield* SAY[k][1](c, A, S, e);
    if (k === 'lines' && !hot) M.was = 'decree';
    else if (k === 'call') M.was = 'command';
    else if (k === 'march') M.was = 'step';
    yield* h.watch(h.rest(end || lone ? 0.35 : 0.5, end || lone ? 0.6 : 0.85));
  }
}
// He has had enough of you over there. Once he comes in one leap, right through the hall, onto the very square you stand on; the next time he takes that square away from you for good
function* answer(e, S, h, B) {
  const H = S.hero,
    n = (B.answers = (B.answers || 0) + 1),
    i = bi(H.x),
    j = bi(H.z),
    whole = (a, b) => a >= 0 && b >= 0 && a < 4 && b < 4 && B.tiles[b * 4 + a] < 3;
  let to = null,
    bs = 1e9;
  B.answerAt = S.t + 5.5;
  if (B.far >= 2.6 || n > 1) S.talk(e, 'corner', true);
  B.far = 0;
  if (B.camp) B.camp.t = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      if (whole(a, b) && (a !== bi(e.x) || b !== bi(e.z))) {
        const s = Math.hypot(big(a) - H.x, big(b) - H.z) + (a === i && b === j ? -2 : 0);
        if (s < bs) {
          bs = s;
          to = [big(a), big(b)];
        }
      }
  if (to && (n % 2 || !whole(i, j))) {
    e.dest = to;
    yield* h.act('step', { w: 1.0, a: 0.44, r: 0.34, wide: true });
    if (h.d() < 1.6) yield* h.act('stomp', { w: 0.65 });
    else yield* h.act(h.R() < 0.5 ? 'sweep' : 'slam', { w: 0.9 });
  } else yield* h.act('quake');
  yield* h.watch(h.rest(0.4, 0.7));
}
// Castling, by the book: he goes two squares, his rook jumps over him and stands beside him. Whoever is in between has a problem.
function* castles(e, S, h, B) {
  const r = B.guard;
  e.dest = [e.x > 0 ? e.x - 12 : e.x + 12, e.z];
  if (!r || r.dead) return;
  if (r.mv) S.cancel(r);
  r.stun = 0;
  r.dash = null;
  r.to = [clamp((e.x + e.dest[0]) / 2, -9, 9), Math.min(e.z + 3.2, 6)];
  S.emit('castles', { long: e.dest[0] < e.x, ent: e });
  S.talk(e, 'castle', true);
  S.begin(r, { ...ENTER, w: 0.95, dmg: 24, slam: 3.6, script: 'arrive', silent: false });
  B.castledN = (B.castledN || 0) + 1;
  B.shieldDown();
  if (B.castledN === 1) S.mark('?!', 'Dublin, 1973', e, 0);
  yield* h.act('step', { w: 0.8, a: 0.5, wide: true });
  if (B.castled) B.shieldUp();
  yield* h.watch(0.8);
}
BRAINS.king = B(king);
