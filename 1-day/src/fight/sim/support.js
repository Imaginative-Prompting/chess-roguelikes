// The armies outside. Every piece that covers the square of the fight acts from where it really stands:
// rooks down their file, bishops along their diagonal, knights drop in, pawns come in person, a king stands by.
//   ours: ready -> you call it (one button), or it acts by itself after a while.   theirs: every few seconds, always announced.
import { HALF, clamp, fx, fz, yawOf, tileOf, tileMid, distToPath, inRoom } from './util.js';

const OURS = {
  r: { dmg: 38, poise: 55, pow: 4, kb: 3 },
  b: { dmg: 32, poise: 42, pow: 3, kb: 2 },
  q: { dmg: 46, poise: 75, pow: 4, kb: 3 },
  n: { dmg: 40, poise: 65, pow: 4, kb: 2.6 },
};
const THEIRS = {
  r: { dmg: 18, pow: 3, kb: 2.6 },
  b: { dmg: 15, pow: 3, kb: 2 },
  q: { dmg: 20, pow: 3, kb: 2.6 },
  n: { dmg: 18, pow: 3, kb: 2.6 },
};
const CALL_T = 0.42,
  FOE_T = 1.15;
// THEY TAKE BACK (S3 with S1 and S2, round 8, notes/PLAN.md). As long as his helpers shot by the clock, a square covered three times was no more dangerous than one that nobody covers (notes/tests/cover.mjs, 9000 fights).
// From the second level on they wait instead. STRIKE HIM, and the piece that is ready takes back, along its own line THROUGH HIM (a knight lands on you). Whoever strikes from beside that line, or from far away, stays whole,
// and then this piece needs a while: strike once, step aside, then everything. src/fx/thread.js shows who is ready: a hair of light from the wall to his feet.
// Fair: only a blow of your own calls it; it lies on the floor for its full time, and not before you can get out of it on foot (ways); one at a time; the thread is there for a second before the first answer. Not against kings, not in somebody's first run
//   cd: how long he needs afterwards, time .. long: how long it is announced at least (by level) and at most, see: the thread before the first answer, wait: how long the answer waits until you can walk
const BACK = {
    cd: [0, 0, 6, 4.5],
    time: [0, 0, 0.95, 0.85],
    long: 1.6,
    n: 0.1,
    dmg: 1.45,
    r: 2.3,
    w: 2.3,
    wb: 1.7,
    see: 1,
    gap: 0.4,
    wait: 1.6,
  },
  V = { q: 4, r: 3, n: 2, b: 1, k: 0, p: 0 },
  NOBODY = [];

const sqN = (s) => (typeof s === 'string' ? s.charCodeAt(0) - 97 + ((s.charCodeAt(1) - 49) << 3) : s);

export class Support {
  constructor(S, list) {
    this.S = S;
    this.list = [];
    this.timers = [];
    this.gap = 3.2;
    this.sq = sqN(S.o.sq ?? 27);
    this.takes = S.level > 1 && !S.boss && !S.o.gentle;
    this.rdy = [];
    this.owed = null;
    this.owedT = 0;
    this.set(list, true);
  } // takes: his pieces take back here
  key(s) {
    return s.side + s.kind + s.from;
  }
  set(sup, first) {
    const S = this.S,
      want = [];
    for (const s of sup.ours || []) want.push({ side: 'w', kind: s.kind, from: sqN(s.from), ...(s.asked ? { asked: true } : {}) }); // asked: he stands there because you asked him to (run/orders.js)
    for (const s of sup.theirs || []) want.push({ side: 'b', kind: s.kind, from: sqN(s.from) });
    const keys = new Set(want.map((s) => this.key(s))),
      st = S.powers?.n('style_army') || 0;
    if (st) this.ready2(want, keys, 'n');
    if (st > 1) this.ready2(want, keys, 'r');
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (!keys.has(this.key(s))) {
        this.list.splice(i, 1);
        if (s.ent && !s.ent.dead) s.ent.leave = true;
        S.emit('supportGone', { side: s.side, kind: s.kind, from: s.from });
      }
    }
    const have = new Set(this.list.map((s) => this.key(s)));
    // WHOEVER ATTACKS HAS HIS ARMY READY (notes/PLAN.md, round 7). Who moved onto the square chose it: his helpers act as soon as he has landed, one after the other, the strongest first. Those of the other side
    // didn't know that it would be here, and come late. It is what makes a square worth looking at before one goes there. Not against kings; in somebody's first run only one of theirs is that quick,
    // and in his very first fight our own wait a moment and then for his call: the first red shape and 'Dash through it' (lesson.js) stand alone on the floor
    const who = first && !S.boss ? (S.o.initiative === 'enemy' ? 'b' : 'w') : null;
    let nth = 0,
      late = 0;
    if (who) want.sort((a, b) => V[b.kind] - V[a.kind]);
    if (who === 'b') this.gap = 0.6;
    for (const s of want)
      if (!have.has(this.key(s))) {
        const df = (this.sq & 7) - (s.from & 7),
          dr = (this.sq >> 3) - (s.from >> 3);
        s.dx = Math.sign(df);
        s.dz = -Math.sign(dr);
        s.line = Math.abs(df) === Math.abs(dr) ? 'diag' : 'axis';
        if (s.kind === 'n') {
          const n = Math.hypot(df, dr);
          s.dx = df / n;
          s.dz = -dr / n;
        }
        s.cd = s.side === 'w' ? (s.asked ? 0.7 : first ? 2.5 : 1) : first ? 3.5 + S.rng() * 4 : 2.2;
        s.full = 9;
        s.idle = 0;
        this.list.push(s);
        if (s.kind === 'p') s.wait = s.asked ? 0.5 : first && (s.side === 'w' || S.boss) ? 1.2 + S.rng() * 1.6 : 0.6;
        if (who) {
          const early = s.side === who && !(who === 'b' && S.o.gentle && nth > 0);
          if (s.kind === 'p') s.wait = early ? (who === 'b' ? 1 : 0.35) : s.asked ? 0.5 : 3;
          else if (early) {
            s.cd = who === 'w' ? (S.o.first ? 4.5 : 0.3) : this.takes ? (nth ? 0.8 * nth : 1.15) : 1.15 + 1.5 * nth;
            if (this.takes && who === 'b' && !nth) s.beat = true;
            if (who === 'w' && !nth && s.kind !== 'k' && !S.o.first) s.now = true;
            if (s.kind !== 'k') nth++;
          } else if (!s.asked) s.cd = s.side === 'w' ? 5 : this.takes ? 1 + 0.8 * late++ : 6 + S.rng() * 4;
        }
        S.emit('supportNew', { side: s.side, kind: s.kind, from: s.from, dx: s.dx, dz: s.dz, first: !!first });
      }
  }
  // The Strategist (run/style.js): a knight of his stands ready in every fight, and later a rook too, wherever he is. They come from where such a piece would stand
  ready2(want, keys, kind) {
    const was = this.list.find((s) => s.style && s.kind === kind),
      f = this.sq & 7,
      r = this.sq >> 3;
    let from = was?.from;
    if (from === undefined)
      for (const [df, dr] of kind === 'n'
        ? [
            [-1, -2],
            [1, -2],
            [-2, -1],
            [2, -1],
            [1, 2],
            [-1, 2],
          ]
        : [
            [0, -r],
            [-f, 0],
            [7 - f, 0],
          ]) {
        const a = f + df,
          b = r + dr;
        if ((df || dr) && a >= 0 && a < 8 && b >= 0 && b < 8 && !keys.has('w' + kind + (b * 8 + a))) {
          from = b * 8 + a;
          break;
        }
      }
    if (from !== undefined && !keys.has('w' + kind + from)) {
      want.push({ side: 'w', kind, from, style: true });
      keys.add('w' + kind + from);
    }
  }
  later(time, tick, done, tag) {
    this.timers.push({ t: 0, time, tick, done, by: this.S.powers?.cur, tag });
  } // by: the power that asked for it
  hush(tag) {
    for (const T of [...this.timers])
      if (T.tag === tag) {
        const d = T.done;
        T.done = () => {};
        T.tick = null;
        T.time = 0;
        d(true);
      }
  } // what was announced does not come
  step(dt) {
    const S = this.S;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const T = this.timers[i];
      T.t += dt;
      T.tick?.(clamp(T.t / T.time));
      if (T.t >= T.time) {
        this.timers.splice(i, 1);
        const n = S.sent;
        if (!S.over || T.always) T.done();
        else T.done(true);
        if (T.by && S.sent !== n) S.powers.lit(T.by);
      }
    }
    if (S.over || S.quiet || S.polite > 0) return;
    if (this.gap > 0) this.gap -= dt;
    if (this.owed) this.answer(dt);
    for (const s of this.list) {
      if (s.kind === 'p') {
        if (!s.ent && !s.dead && (s.wait -= dt) <= 0) this.enter(s);
        continue;
      }
      if (s.kind === 'k') {
        if (s.side === 'b') {
          s.cd -= dt;
          if (s.cd <= 0 && this.gap <= 0 && !(S.stageT > 0)) {
            s.cd = 9;
            this.gap = 3;
            this.tremor(s);
          }
        }
        continue;
      }
      if (s.cd > 0) {
        s.cd -= dt * (s.side === 'w' ? S.powers.supportRate() : 1);
        if (s.cd > 0) continue;
        const back = this.takes && s.side === 'b' && !s.beat;
        s.since = S.t;
        S.emit('supportReady', {
          side: s.side,
          kind: s.kind,
          from: s.from,
          key: s.key,
          ...(back ? { back, x: -s.dx * HALF, z: -s.dz * HALF } : {}),
        });
        continue;
      }
      if (this.takes && s.side === 'b' && !s.beat) continue; // he waits: struck()
      if (s.now && S.t > 0.62 && S.foe && !S.foe.dead) {
        s.now = false;
        this.use(s, S.foe);
        continue;
      } // you come down on him, and in the same moment your rook thunders down his file
      if (s.side === 'b') {
        if (this.gap <= 0 && !(S.stageT > 0) && S.hero && !S.hero.dead) {
          s.cd = (7.5 + S.rng() * 3.5) * S.lv.rest * S.diff.rest * S.slack;
          this.gap = 2.7 * S.diff.rest * S.slack;
          if (s.beat) {
            s.beat = false;
            s.cd = this.rest();
          }
          this.fire(s, S.hero, FOE_T);
        }
      } else {
        s.idle += dt;
        const f = S.foe && !S.foe.dead ? S.foe : S.nearestFoe(S.hero);
        if (f && !S.truce && (s.idle > 9 || (s.idle > 4 && f.stag > 0.6))) this.use(s, f);
      }
    }
  }
  rest() {
    const S = this.S;
    return BACK.cd[S.level] * S.diff.rest * S.slack;
  }
  /** who is ready to take back now: for the thread on the floor, the signs under his life, the ear of the blindfolded */
  guards() {
    const S = this.S,
      L = this.rdy;
    if (!this.takes || !S.foe || S.foe.dead) return NOBODY;
    L.length = 0;
    for (const s of this.list) if (s.side === 'b' && s.kind !== 'p' && s.kind !== 'k' && s.cd <= 0 && !s.beat) L.push(s);
    return L;
  }
  /** one mark at a time: while his piece is coming down its line, nobody takes in passing and no wall sets off, and the other way round */
  taking() {
    for (const T of this.S.teles) if (T.live && T.back && T.support) return true;
    return false;
  }
  trick() {
    const S = this.S;
    if (S.flying?.length) return true;
    for (const e of S.ents) if (e.side === 'b' && e.phase !== 'recover' && (e.mv?.name === 'ram' || e.mv?.name === 'passant')) return true;
    return false;
  }
  /** a blow of your own has hit him (sim.js hurt): whoever is ready, and has rested the longest, owes you an answer */
  struck() {
    const S = this.S;
    if (!this.takes || this.owed || S.t < (this.next || 0)) return;
    let b = null;
    for (const s of this.guards()) if (S.t - (s.since || 0) >= (s.last ? 0.4 : BACK.see) && (!b || (s.last || 0) < (b.last || 0))) b = s;
    this.owed = b;
    this.owedT = 0;
  }
  /** It lies on the floor for as long as you need: finish the blows you have begun, look (0.4 s: a slow player), and WALK out by the shortest way, past everything else that is red. Is there none, or would it take too long, he waits */
  answer(dt) {
    const S = this.S,
      s = this.owed,
      F = S.foe,
      h = S.hero;
    if (!s) return;
    if ((this.owedT += dt) > BACK.wait || !F || F.dead || !this.list.includes(s)) {
      this.owed = null;
      return;
    }
    if (S.stageT > 0 || S.sceneT > 0 || S.truce || this.trick()) return;
    const busy = this.busy();
    if (busy > 0.9) return;
    const pts = s.kind === 'n' ? null : this.line(s, F.x, F.z, true),
      w = this.width(s, true),
      full = Math.max(BACK.time[S.level], BACK.time[S.level] * S.wind) * S.powers.mul('foeWind') + (s.kind === 'n' ? BACK.n : 0);
    let far = 99;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2,
        ux = fx(a),
        uz = fz(a);
      for (let d = 0; d < Math.min(4, far); d += 0.2) {
        const x = h.x + ux * d,
          z = h.z + uz * d;
        if (!inRoom(x, z, h.r)) break;
        let shut = false;
        for (const c of S.cols)
          if (!c.gone && Math.hypot(x - c.x, z - c.z) < (c.r || c.hw) + h.r) {
            shut = true;
            break;
          }
        if (shut) break;
        if (pts ? distToPath(x, z, pts).d < w / 2 + h.r * 0.8 : d < BACK.r + h.r) continue;
        let red = false;
        for (const T of S.teles)
          if (T.live && T.side === 'b' && S.inTele(T, x, z, h.r)) {
            red = true;
            break;
          }
        if (!red) {
          far = d;
          break;
        }
      }
    }
    const time = Math.max(full, busy + 0.5 + far / (h.speedMax * 0.9));
    if (far > 4 || time > BACK.long) return;
    this.owed = null;
    s.last = S.t;
    s.cd = this.rest();
    this.next = S.t + time + BACK.gap;
    S.emit('supportOff', { side: 'b', kind: s.kind, from: s.from, key: s.key });
    this.fire(s, s.kind === 'n' ? h : F, time, true);
  }
  /** how long you are still busy with what you have begun: this blow, and the one you have already pressed */
  busy() {
    const S = this.S,
      h = S.hero,
      m = h.mv;
    if (h.dead || h.held || h.stag > 0 || h.stun > 0 || h.dash || h.y > 0.4) return 9;
    if (!m) return 0;
    if (m.locked || m.name === 'brilliant') return 9;
    const end = m.next ?? m.r;
    let t = h.phase === 'windup' ? h.pd - h.pT + m.a + end : h.phase === 'active' ? h.pd - h.pT + end : Math.max(0, end - h.pT);
    if (S.buf.light > 0 && S.bufIn.light === m) {
      const n = h.moves[m.name === 'light1' ? 'light2' : m.name === 'light2' ? 'light3' : 'light1'];
      if (n) t += n.w + n.a + (n.next ?? n.r);
    }
    return t;
  }
  // the button: the best one that is ready
  ready() {
    return this.list.filter((s) => s.side === 'w' && s.cd <= 0 && s.kind !== 'p' && s.kind !== 'k');
  }
  call(hero) {
    const S = this.S,
      r = this.ready(),
      f = S.lockOn(hero, hero.aimYaw, 40, 7) || S.nearestFoe(hero);
    if (!r.length || !f) {
      S.emit('noCall', { ent: hero });
      return false;
    }
    const v = { q: 4, r: 3, n: 2, b: 1 };
    r.sort((a, b) => (b.asked ? 9 : 0) - (a.asked ? 9 : 0) || v[b.kind] - v[a.kind]);
    this.use(r[0], f);
    S.stats.calls++;
    r[0].asked = false;
    if (r[1] && S.powers.has('battery')) (this.use(r[1], f, 0.3), S.powers.tell('battery'));
    return true;
  }
  use(s, f, wait = 0) {
    s.cd = s.full;
    s.idle = 0;
    if (wait)
      this.later(wait, null, (x) => {
        if (!x) this.fire(s, f, CALL_T);
      });
    else this.fire(s, f, CALL_T);
  }
  width(s, back) {
    return s.kind === 'b' ? (back ? BACK.wb : 1.7) : back ? BACK.w : 2.6;
  }
  /** the piece of his line that lies in the room: through the tile where he stands, or (back) exactly through him */
  line(s, x, z, back) {
    const q = back ? (v) => clamp(v, -10.6, 10.6) : (v) => tileMid(tileOf(v));
    x = q(x);
    z = q(z);
    return s.line !== 'axis'
      ? diagThrough(x, z, s.dx, s.dz)
      : s.dx
        ? [
            [-s.dx * HALF, z],
            [s.dx * HALF, z],
          ]
        : [
            [x, -s.dz * HALF],
            [x, s.dz * HALF],
          ];
  }
  fire(s, target, time, back = false) {
    const S = this.S,
      D = (s.side === 'w' ? OURS : THEIRS)[s.kind],
      src = { side: s.side, role: 'support', kind: s.kind, x: -s.dx * 20, z: -s.dz * 20 },
      k = (s.side === 'w' ? S.powers.supportPower() : 1) * (s.k || 1) * (back ? BACK.dmg : 1),
      R = back ? BACK.r : 2.8;
    const lead = back ? 0 : time * 0.55,
      tx = clamp(target.x + target.vx * lead, -11.5, 11.5),
      tz = clamp(target.z + target.vz * lead, -11.5, 11.5);
    const info = {
      side: s.side,
      kind: s.kind,
      from: s.from,
      key: s.key,
      ...(s.asked ? { asked: true } : {}),
      ...(back ? { back } : {}),
      dx: s.dx,
      dz: s.dz,
      time,
    };
    if (s.kind === 'n') {
      const T = S.tele({ side: s.side, owner: null, heavy: true, time, shape: 'circle', r: R, off: 0, support: 'n', back }, tx, tz, 0);
      T.locked = s.side === 'b';
      S.emit('support', { ...info, shape: 'drop', x: tx, z: tz });
      this.later(
        time,
        (p) => {
          T.prog = p;
          T.left = time * (1 - p);
          if (s.side === 'w' && p < 0.8 && !target.dead) S.teleSet(T, target.x, target.z, 0);
        },
        (cut) => {
          S.teleEnd(T, !cut);
          if (cut) return;
          S.emit('land', { ent: null, x: T.x, z: T.z, power: 4, r: R, kind: 'knight', side: s.side });
          let n = 0;
          for (const t of S.ents)
            if (!t.dead && !t.out && t.side !== s.side && t.y < 1.7) {
              const d = Math.hypot(t.x - T.x, t.z - T.z);
              if (
                d < R + t.r &&
                S.hurt(src, t, {
                  dmg: D.dmg * k,
                  poise: D.poise,
                  pow: D.pow,
                  kb: D.kb,
                  kind: 'hoof',
                  dx: d > 0.05 ? (t.x - T.x) / d : 0,
                  dz: d > 0.05 ? (t.z - T.z) / d : 1,
                  support: s.kind,
                }) === 'hit'
              )
                n++;
            }
          if (s.side === 'w' && n) S.powers.on('support', s);
          if (s.side === 'b')
            S.powers.on('theirs', {
              s,
              back,
              hits: (t) => Math.hypot(t.x - T.x, t.z - T.z) < R + t.r + 0.5,
              at: (t) => {
                const d = Math.hypot(t.x - T.x, t.z - T.z) || 1;
                return [(t.x - T.x) / d, (t.z - T.z) / d];
              },
            });
        },
        s.side === 'b' ? 'foe' : undefined,
      );
      return;
    }
    // a line through the tile where he stands, in the direction it really comes from
    const pts = this.line(s, tx, tz, back),
      w = this.width(s, back),
      T = S.tele(
        { side: s.side, owner: null, heavy: true, time, shape: 'path', pts, w, off: 0, support: s.kind, back },
        pts[0][0],
        pts[0][1],
        0,
      );
    T.locked = true;
    S.emit('support', { ...info, shape: 'line', pts, w });
    this.later(
      time,
      (p) => {
        T.prog = p;
        T.left = time * (1 - p);
      },
      (cut) => {
        S.teleEnd(T, !cut);
        if (cut) return;
        S.emit('supportFire', { ...info, pts, w });
        const L = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1,
          ux = (pts[1][0] - pts[0][0]) / L,
          uz = (pts[1][1] - pts[0][1]) / L;
        let n = 0;
        for (const t of S.ents)
          if (!t.dead && !t.out && t.side !== s.side && t.y < 1.7 && distToPath(t.x, t.z, pts).d < w / 2 + t.r * 0.7) {
            if (
              S.hurt(src, t, {
                dmg: D.dmg * k,
                poise: D.poise,
                pow: D.pow,
                kb: D.kb,
                kind: s.kind === 'b' ? 'bolt' : 'blast',
                dx: ux,
                dz: uz,
                support: s.kind,
              }) === 'hit'
            ) {
              n++;
              if (s.nail && !t.dead && !t.fixed && t.role !== 'boss') S.stagger(t, null, s.nail);
            }
          }
        for (const c of S.cols) if (!c.gone && distToPath(c.x, c.z, pts).d < w / 2 + (c.r || c.hw) * 0.7) S.breakCol(c, ux, uz, D.pow);
        if (s.side === 'b')
          S.powers.on('theirs', { s, back, hits: (t) => distToPath(t.x, t.z, pts).d < w / 2 + t.r + 0.7, at: () => [ux, uz] });
        if (s.side === 'w' && n) {
          S.powers.on('support', s);
          if (n > 1) S.mark('!', 'Skewer', target, 1);
        }
      },
      s.side === 'b' ? 'foe' : undefined,
    );
  }
  // a pawn that covers the square comes in person, from its corner. Theirs stays diagonally behind the one he covers, and takes back
  enter(s) {
    const S = this.S,
      x = clamp(-s.dx * 10.5, -11, 11),
      z = clamp(-s.dz * 10.5, -11, 11),
      yaw = yawOf(-x, -z),
      foe = S.foe && !S.foe.dead ? S.foe : null;
    s.ent = s.side === 'w' ? S.makeAlly('p', { x, z, yaw, sup: s }) : S.makeFoe('p', { role: 'add', x, z, yaw, hpMul: 0.55, sup: s });
    S.emit('spawn', { ent: s.ent, from: s.from });
    if (s.side === 'b' && !S.boss) S.cover(s.ent, foe, -s.dx, -s.dz, true);
  }
  lost(e) {
    const s = e.sup;
    if (s) {
      s.dead = true;
      this.S.emit('supportGone', { side: s.side, kind: s.kind, from: s.from, killed: true });
    }
  }
  summon(e, kind, n) {
    const S = this.S;
    for (let i = 0; i < n; i++) {
      const a = e.yaw + (i ? 1.4 : -1.4),
        x = clamp(e.x + fx(a) * 3.4, -11, 11),
        z = clamp(e.z + fz(a) * 3.4, -11, 11);
      const f = S.makeFoe(kind, { role: 'add', x, z, yaw: e.yaw, hpMul: 0.4 });
      S.emit('spawn', { ent: f, summon: true });
    }
  }
  // the king beyond the wall puts his foot down
  tremor(s) {
    const S = this.S;
    S.emit('support', { side: 'b', kind: 'k', from: s.from, dx: s.dx, dz: s.dz, time: 0.9, shape: 'tremor' });
    this.later(
      0.9,
      null,
      (cut) => {
        if (!cut)
          S.ring(
            { side: 'b', role: 'support', kind: 'k', x: -s.dx * 12, z: -s.dz * 12 },
            clamp(-s.dx * 12, -12, 12),
            clamp(-s.dz * 12, -12, 12),
            { speed: 11, max: 34, dmg: 10, w: 0.9 },
          );
      },
      'foe',
    );
  }
  king(side) {
    return this.list.some((s) => s.kind === 'k' && s.side === side);
  }
  count(side) {
    return this.list.reduce((n, s) => n + (s.side === side && !s.dead ? 1 : 0), 0);
  }
}
// the piece of a diagonal that lies inside the room
export function diagThrough(x, z, dx, dz) {
  const back = Math.min(dx > 0 ? x + HALF : HALF - x, dz > 0 ? z + HALF : HALF - z),
    on = Math.min(dx > 0 ? HALF - x : x + HALF, dz > 0 ? HALF - z : z + HALF);
  return [
    [x - dx * back, z - dz * back],
    [x + dx * on, z + dz * on],
  ];
}
