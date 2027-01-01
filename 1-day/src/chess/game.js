// The chess of this game: one legal game between two armies in which one white piece is you.
// Pure logic: no rendering, no timers. main.js asks and animates. Squares outside are 0..63 (a1 = 0, b1 = 1, h8 = 63),
// kinds are 'p','n','b','r','q','k', sides 'w' (us) and 'b' (them).
//
// THE TURN      White's turn: heroMoves() + playHero(to), or hold() and the army moves. Then enemyReply().
// A FIGHT       starts when a move record has .fight. The attacker stands on the square in the FEN (as after any capture),
//               the other one is "in the room". Meanwhile armyTick() plays one half-move for whoever is to move.
//               endFight({won, become, also}) puts the winner on the square. also = squares of pawns you beat in there too (they covered him).
// THE KING      does not run from you: enemyReply() -> {kingStands:true} means nobody could help him. He waits for you.
//
// Every record of a move: {from,to,kind,side,by:'hero'|'army'|'enemy',capture,captureSq,san,spoken,check,castle,ep,promo,
//                          double, attacksHero, sacrifice, fight, real}

import {
  Pos,
  P,
  N,
  B,
  R,
  Q,
  K,
  BLACK,
  F_EP,
  F_CASTLE,
  F_DOUBLE,
  F_FRONT,
  uci,
  mk,
  mvFrom,
  mvTo,
  mvCap,
  mvPromo,
  mvFlags,
  sqName,
  SEE_VAL,
} from './rules.js';

export const to64 = (s) => (s & 7) | ((s >> 4) << 3);
export const to88 = (s) => (s & 7) | ((s >> 3) << 4);
export const name64 = (s) => sqName(to88(s));
export const from64 = (n) => n.charCodeAt(0) - 97 + (n.charCodeAt(1) - 49) * 8;
const KIND = ' pnbrqk';
const code = (k) => KIND.indexOf(k);
const COST = 0.2,
  chance = (cp) => 2 / (1 + Math.exp(-0.0037 * clamp(cp, -3000, 3000))) - 1; // the measure for whatever the army does because YOU want it (the same as in run/orders.js): so much of the chance to win, and no more
const PATIENCE = 9; // so many of your turns until the king loses his
const DIRS = { n: [31, 33, 14, 18, -31, -33, -14, -18], b: [15, 17, -15, -17], r: [16, 1, -16, -1], q: [15, 17, -15, -17, 16, 1, -16, -1] };
const WORDS = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const RANKS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

// how both armies think, by level (1 endgame .. 3 opening)
const TEMPER = {
  1: { ms: 260, hunt: 150, keep: 34, trade: 26, check: 60, real: 45 },
  2: { ms: 320, hunt: 210, keep: 24, trade: 34, check: 55, real: 40 },
  3: { ms: 360, hunt: 260, keep: 16, trade: 38, check: 50, real: 40 },
};

// How good they are today: skill -0.5 (they overlook things) .. 0 (as the level is meant) .. 1.25 (they miss nothing). Our own army always plays the same.
//   They think longer, stray less from the best move, want you more; and whoever comes for you is the strongest that can, where your army doesn't cover you.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  BRAWN = { p: 0, n: 1, b: 1, r: 1.6, q: 2.2, k: 0 };
export function temper(level, skill = 0, manner = null) {
  const t = TEMPER[level],
    m = MANNER[manner] || NOBODY,
    up = Math.max(0, skill),
    dn = Math.max(0, -skill);
  return {
    ...t,
    ...m,
    ms: Math.round(t.ms * m.ms * (1 + 0.7 * up - 0.7 * dn)),
    hunt: Math.round(t.hunt * m.hunt * (1 + 0.4 * up - 0.5 * dn)),
    keep: Math.round(t.keep * m.keep * (1 - 0.6 * up + 3.2 * dn)),
    trade: t.trade * m.trade,
    pick: 26 * skill,
  };
}

// The manner of Black: who sits on the other side in this level. As strong as any other, by other means (numbers: node notes/tests/manners.mjs).
//   ms, hunt, keep, trade: factors on the temper.  near: they come closer and aim at you.  home: they stay with their king and cover each other.
//   strike: how gladly they step onto your square (the wall: only near their king).  greed: what of ours stands loose is worth more to them.  dare: they put a piece where we can take it, for an open line or a hole beside you.
const NOBODY = { ms: 1, hunt: 1, keep: 1, trade: 1, strike: 0, near: 0, home: 0, greed: 0, dare: 0 };
export const MANNER = {
  hunter: { ...NOBODY, hunt: 1.5, strike: 260, near: 42 },
  wall: { ...NOBODY, hunt: 0.5, strike: -210, home: 30 },
  grabber: { ...NOBODY, hunt: 0.6, strike: -70, trade: -1.7, greed: 16 },
  gambler: { ...NOBODY, hunt: 1.1, strike: 60, keep: 1.4, dare: 0.8 },
  clockwork: { ...NOBODY, ms: 1.7, hunt: 0.85, keep: 0.12 },
};

/** A great game as a list of cues: who does what, what he takes, whether it is check, and which of the moves are those of the pawn that is you now */
function tale(fen, hero, next) {
  const p = new Pos().load(fen, hero),
    L = [];
  let at = hero;
  for (const u of next) {
    const m = p.find(u);
    if (!m) break;
    const w = !p.stm,
      a = mvFrom(m),
      x = { u, w, k: KIND[p.b[a] & 7], cap: KIND[mvCap(m) & 7] || ' ', chk: false };
    if (w && a === at) {
      x.you = true;
      at = mvTo(m);
    } else if (!w && mvTo(m) === at) at = -1;
    p.make(m);
    p.sp = 0;
    x.chk = p.inCheck();
    L.push(x);
  }
  return { L, wait: 0 };
}

/** An engine in a worker; without workers (tests) pass {think} yourself. */
export function createEngine(url = new URL('./worker.js', import.meta.url)) {
  const w = new Worker(url, { type: 'module' });
  let n = 0;
  const wait = new Map();
  w.onmessage = (e) => {
    const f = wait.get(e.data.id);
    wait.delete(e.data.id);
    if (e.data.r.error) console.error('chess engine:', e.data.r.error);
    f(e.data.r);
  };
  w.onerror = (e) => console.error('chess worker:', e.message);
  return {
    think: (fen, o) =>
      new Promise((ok) => {
        const id = ++n;
        wait.set(id, ok);
        w.postMessage({ id, fen, o });
      }),
    busy: () => wait.size > 0,
    stop: () => w.terminate(),
  };
}

export class ChessGame {
  /** engine: {think(fen, opts) -> Promise|result}; random: () => 0..1 (a stream of the run's rng) */
  constructor({ engine, random = Math.random }) {
    this.engine = engine;
    this.random = random;
    this.pos = null;
    this.clear();
  }

  clear() {
    this.fight = null;
    this.final = null;
    this.kingStands = false;
    this.kingFallen = false;
    this.history = [];
    this.score = [];
    this.judged = null;
    this.level = 1;
    this.skill = 0;
    this.manner = null;
    this.dared = 0;
    this.daring = new Set();
    this.tape = [];
    this.next = [];
    this.tale = null;
    this.taleOver = null;
    this.past = [];
    this.prep = new Map();
    this.heroKind = 'p';
    this.hs = -1;
    this.notes = [];
    this.fears = [];
  }

  /** Start a level. level: {fen, hero: 0..63, next:[uci], level:1..3, skill: how good they are, see temper(), great: a famous game: `next` is played whatever the engine thinks, see tell()} */
  load({ fen, hero, next = [], level = 1, skill = 0, great = false, manner = null }) {
    this.clear();
    this.level = level;
    this.skill = clamp(+skill || 0, -0.5, 1.25);
    this.manner = MANNER[manner] ? manner : null;
    this.next = next.slice();
    this.asked = null;
    this.turns = 0;
    this.quiet = 9;
    this.pos = new Pos().load(fen, to88(hero));
    this.start = this.pos.fen();
    this.hs = this.pos.hero;
    this.heroKind = KIND[this.pos.b[this.hs] & 7];
    this.tale = great ? tale(fen, to88(hero), next) : null;
    this.note();
    return this;
  }

  /** An adjourned game: everything as a plain object (JSON). restore(o) goes on from exactly there. Not during a fight. */
  save() {
    return this.fight
      ? null
      : {
          fen: this.pos.fen(),
          hero: this.heroSq,
          kind: this.heroKind,
          level: this.level,
          skill: this.skill,
          manner: this.manner,
          tape: this.tape.slice(),
          next: this.next.slice(),
          tale: this.tale && { ...this.tale, L: this.tale.L.slice() },
          ply: this.ply,
          turns: this.turns,
          quiet: this.quiet,
          stands: this.kingStands,
          fallen: this.kingFallen,
          start: this.start,
          score: this.score.map((x) => ({ ...x })),
          past: this.past.map((x) => ({ ...x })),
        };
  }
  restore(o) {
    this.load({ fen: o.fen, hero: o.hero, next: o.next, level: o.level, skill: o.skill, manner: o.manner });
    Object.assign(this, {
      tale: o.tale ? { ...o.tale, L: o.tale.L.slice() } : null,
      tape: (o.tape || []).slice(),
      heroKind: o.kind,
      ply: o.ply,
      turns: o.turns,
      quiet: o.quiet,
      kingStands: o.stands,
      kingFallen: o.fallen,
      start: o.start,
      score: o.score.map((x) => ({ ...x })),
      past: o.past.map((x) => ({ ...x })),
    });
    return this;
  }

  // --- reading the board ------------------------------------------------------------------------------------------
  fen() {
    return this.final || (this.pos ? this.pos.fen() : '');
  }
  get turn() {
    return this.pos.stm ? 'b' : 'w';
  }
  get heroSq() {
    return to64(this.hs);
  }
  pieces() {
    const out = [];
    const b = this.pos.b;
    for (let s = 0; s < 128; s++)
      if (!(s & 0x88) && b[s]) out.push({ sq: to64(s), kind: KIND[b[s] & 7], side: b[s] & BLACK ? 'b' : 'w', hero: s === this.pos.hero });
    return out;
  }
  at(sq) {
    const p = this.pos.b[to88(sq)];
    return p ? { sq, kind: KIND[p & 7], side: p & BLACK ? 'b' : 'w', hero: to88(sq) === this.pos.hero } : null;
  }
  get inCheck() {
    return !this.kingFallen && this.pos.attacked(this.pos.kg[0], BLACK);
  }

  /** Who covers a square (as seen now): {ours:[{kind,from}], theirs:[{kind,from}], tied: see bound()}. The two fighters don't count, and whoever is pinned to his own king can't come */
  support(sq = this.fight ? this.fight.sq : this.heroSq) {
    const s = to88(sq),
      p = this.pos,
      f = (c) =>
        p
          .attackers(s, c)
          .filter((a) => a !== p.hero && a !== p.locked && a !== s && !p.tied(a, s))
          .map((a) => ({ kind: KIND[p.b[a] & 7], from: to64(a) }));
    return { ours: f(0), theirs: f(BLACK), tied: this.bound(s) };
  }
  /** PINNED: who would cover the square s, and is held: [{kind, from, side, by: who holds him, king}] */
  bound(s) {
    const p = this.pos,
      out = [];
    for (const c of [0, BLACK])
      for (const a of p.attackers(s, c)) {
        if (a === s || a === p.hero || a === p.locked) continue;
        const q = p.holder(a, s);
        if (q >= 0) out.push({ kind: KIND[p.b[a] & 7], from: to64(a), side: c ? 'b' : 'w', by: to64(q), king: to64(p.kg[c >> 3]) });
      }
    return out;
  }

  /** Every square the enemy covers, with who does it: Map(sq -> [from...]). For the threat view and the blindfold. */
  covered(side = 'b') {
    const m = new Map(),
      c = side === 'b' ? BLACK : 0,
      p = this.pos;
    for (let s = 0; s < 128; s++)
      if (!(s & 0x88)) {
        const a = p.attackers(s, c).filter((x) => !p.tied(x, s));
        if (a.length) m.set(to64(s), a.map(to64));
      }
    return m;
  }

  // --- the hero ----------------------------------------------------------------------------------------------------
  /** What you can do now. The king that stands and waits is in it too: {kind:'attack', victim:'k', boss:true}. */
  heroMoves() {
    if (this.fight) return [];
    const p = this.pos,
      out = [];
    if (this.kingStands) {
      const k = p.kg[1],
        ks = to64(k);
      out.push({
        from: this.heroSq,
        to: ks,
        kind: 'attack',
        victim: 'k',
        boss: true,
        promo: false,
        ep: false,
        front: false,
        givesCheck: false,
        threats: [],
        support: this.support(ks).ours,
        theirs: this.support(ks).theirs,
        uci: sqName(this.hs) + sqName(k),
        mark: '!!',
        strong: true,
      });
    }
    const pass = p.stm === BLACK;
    if (pass && !this.kingStands) return out;
    if (pass) p.makeNull();
    for (const m of this.whiteLegal()) if (mvFrom(m) === p.hero && !(this.kingStands && mvTo(m) === p.kg[1])) out.push(this.describe(m)); // (he who stands and waits is in it already)
    if (pass) p.unmakeNull();
    return out;
  }

  whiteLegal() {
    const p = this.pos;
    if (!this.kingFallen) return p.legal();
    const buf = [],
      n = p.gen(buf, 0),
      out = [];
    for (let i = 0; i < n; i++) if ((p.b[mvFrom(buf[i])] & 7) !== K && mvFrom(buf[i]) === p.hero) out.push(buf[i]);
    return out;
  }

  describe(m) {
    const p = this.pos,
      z = mvTo(m),
      cap = mvCap(m),
      fl = mvFlags(m),
      u = uci(m);
    p.make(m);
    // who can really move onto you there (pins and a guarded square count, as in chess)
    const L = p.legal(),
      threats = [];
    for (const r of L)
      if (this.strikes(r)) {
        const f = to64(mvFrom(r));
        if (!threats.includes(f)) threats.push(f);
      }
    const who = (c) =>
        p
          .attackers(z, c)
          .filter((a) => a !== z && !p.tied(a, z))
          .map((a) => ({ kind: KIND[p.b[a] & 7], from: to64(a) })),
      givesCheck = p.heroChecks(),
      support = who(0),
      tied = this.bound(z);
    const theirs = cap ? who(BLACK) : []; // who helps the one you attack (as the board stands when you are there)
    const stands = givesCheck && !L.length,
      comes = givesCheck && L.length > 0 && L.every((r) => (p.b[mvFrom(r)] & 7) === K && this.strikes(r)); // nobody can help him: he stands and waits; or he has to come out himself
    p.unmake();
    const j = this.judged && this.judged.moves.get(u);
    return {
      from: to64(mvFrom(m)),
      to: to64(z),
      kind: cap ? 'attack' : 'move',
      victim: cap ? KIND[cap & 7] : null,
      victimSq: fl & F_EP ? to64(z - 16) : to64(z),
      boss: (cap & 7) === K,
      promo: !!mvPromo(m),
      ep: !!(fl & F_EP),
      front: !!(fl & F_FRONT),
      givesCheck,
      cornersKing: stands,
      kingComes: comes,
      threats,
      support,
      theirs,
      tied,
      uci: u.slice(0, 4),
      mark: j ? j.mark : null,
      strong: j ? j.strong : false,
    };
  }

  /** Your move. Returns the record; with .fight if somebody stands there. */
  playHero(to) {
    const p = this.pos,
      z = to88(to);
    if (z === p.kg[1] && (this.kingStands || this.whiteLegal().some((x) => mvFrom(x) === p.hero && mvTo(x) === z))) {
      // he stands and waits, or right in front of your pawn
      const rec = {
        from: this.heroSq,
        to,
        kind: this.heroKind,
        side: 'w',
        by: 'hero',
        capture: 'k',
        captureSq: to,
        san: (this.heroKind === 'p' ? sqName(p.hero)[0] : this.heroKind.toUpperCase()) + 'x' + sqName(z),
        spoken: WORDS[this.heroKind] + ' takes king',
        check: true,
        boss: true,
      };
      this.startFight(rec, 'hero', 'k', true);
      return rec;
    }
    const m0 = this.kingStands ? this.heroMoves().some((x) => x.to === to) : true;
    if (!m0) return null;
    this.remember();
    if (p.stm === BLACK && this.kingStands) {
      p.makeNull();
      p.sp = 0;
      this.kingStands = false;
    }
    const m = this.whiteLegal().find((x) => mvFrom(x) === p.hero && mvTo(x) === z);
    if (!m) {
      this.past.pop();
      return null;
    }
    return this.apply(m, 'hero');
  }

  // --- moves that only powers can make -----------------------------------------------------------------------------
  /** Can a power put you there? Never a pawn on the last rows, never your own king into check. */
  canSpecial(to, swap = false) {
    const p = this.pos,
      z = to88(to),
      h = p.hero,
      v = p.b[z];
    if (this.fight || h < 0 || z === h || (p.stm === BLACK && !this.kingStands)) return false;
    const last = (s) => s >> 4 === 0 || s >> 4 === 7;
    if ((p.b[h] & 7) === P && last(z)) return false;
    if (swap) {
      if (!v || v & BLACK || (v & 7) === K || ((v & 7) === P && last(h))) return false;
    } else if (v && (!(v & BLACK) || (v & 7) === K)) return false;
    if (this.kingFallen) return true;
    const q = p.clone();
    if (q.stm === BLACK) q.makeNull();
    if (swap) {
      const a = q.drop(h);
      q.drop(z);
      q.put(h, v);
      q.put(z, a);
      return !q.attacked(q.kg[0], BLACK);
    }
    q.make(mk(h, z, v));
    return !q.leftInCheck();
  }
  /** A power moves you: to any square, onto an enemy (= attack), or in exchange with one of ours. Then it is Black's turn. */
  playSpecial({ to, swap = false }) {
    if (!this.canSpecial(to, swap)) return null;
    const p = this.pos,
      z = to88(to),
      h = p.hero;
    this.remember();
    if (p.stm === BLACK) {
      p.makeNull();
      p.sp = 0;
    }
    this.kingStands = false;
    if (!swap) return this.apply(mk(h, z, p.b[z]), 'hero', true);
    const kind = this.heroKind,
      other = p.b[z],
      me = p.b[h];
    p.drop(h);
    p.drop(z);
    p.put(h, other);
    p.put(z, me);
    p.setHero(z);
    this.hs = z;
    let c = p.cas;
    if (p.b[0x07] !== R) c &= 14;
    if (p.b[0] !== R) c &= 13;
    p.load(p.fen().replace(/ ([KQkq]+|-) /, ` ${['K', 'Q', 'k', 'q'].filter((_, i) => c & (1 << i)).join('') || '-'} `), z);
    p.makeNull();
    p.sp = 0;
    this.judged = null;
    const san = `${sqName(h)}\u21c4${sqName(z)}`;
    this.note();
    this.score.push({ san, side: 'w', by: 'hero', mark: null });
    this.log();
    return {
      from: to64(h),
      to,
      kind,
      side: 'w',
      by: 'hero',
      capture: null,
      captureSq: null,
      san,
      spoken: '',
      swap: KIND[other & 7],
      castle: null,
      ep: false,
      promo: null,
      check: p.inCheck(),
      attacksHero: false,
      sacrifice: null,
      fight: null,
      special: true,
      fen: p.fen(),
    };
  }
  remember() {
    this.past.push({
      fen: this.pos.fen(),
      hero: this.pos.hero,
      kind: this.heroKind,
      score: this.score.length,
      next: this.next.slice(),
      tale: this.tale && { ...this.tale, L: this.tale.L.slice() },
      ply: this.ply,
      stands: this.kingStands,
      tape: this.tape.length,
    });
    if (this.past.length > 8) this.past.shift();
  }
  /** Take your last own move back (and all that was played since). The FEN, or null. */
  back() {
    const m = this.past.pop();
    if (!m || this.fight) return null;
    this.pos.load(m.fen, m.hero);
    this.hs = m.hero;
    this.heroKind = m.kind;
    this.score.length = Math.min(this.score.length, m.score);
    this.tape.length = Math.min(this.tape.length, m.tape ?? 0);
    this.next = m.next;
    this.tale = m.tale || null;
    this.ply = m.ply;
    this.kingStands = m.stands;
    this.judged = null;
    this.history = [];
    this.note();
    return this.fen();
  }
  /** Does this move strike you? (also in passing: he lands behind you) */
  strikes(m, p = this.pos) {
    return p.hero >= 0 && !!mvCap(m) && (mvFlags(m) & F_EP ? mvTo(m) + (p.stm ? 16 : -16) : mvTo(m)) === p.hero;
  }
  /** What Black will answer if you go there. If you then really go, he plays exactly that. */
  async predict(to, ms = 120) {
    const m = this.whiteLegal().find((x) => mvFrom(x) === this.pos.hero && mvTo(x) === to88(to));
    if (!m || this.fight || this.pos.stm === BLACK) return null;
    const p = this.pos.clone();
    p.make(m);
    p.sp = 0;
    if (p.heroChecks() && !p.legal().length) return { kingStands: true };
    const real = this.pos,
      past = this.history;
    this.pos = p;
    this.history = [...past, { fen: p.fen(), hero: p.hero }];
    this.turns++;
    let ask;
    try {
      ask = this.ask('b', { ms });
    } finally {
      this.pos = real;
      this.history = past;
      this.turns--;
    }
    const a = await ask;
    if (!a) return null; // (asked as he will be asked then)
    this.prep.set(a.fen, a.move);
    const from = to64(a.move.charCodeAt(0) - 97 + ((a.move.charCodeAt(1) - 49) << 4)),
      t = to64(a.move.charCodeAt(2) - 97 + ((a.move.charCodeAt(3) - 49) << 4)),
      v = p.b[to88(t)];
    return { from, to: t, kind: KIND[p.b[to88(from)] & 7], capture: v ? KIND[v & 7] : null, attacksHero: this.strikes(p.find(a.move), p) };
  }

  /** Hold: the army moves instead of you. */
  async hold() {
    return this.armyMove();
  }

  // --- playing moves -----------------------------------------------------------------------------------------------
  apply(m, by, special = false) {
    if (!m) return null;
    const p = this.pos,
      a = mvFrom(m),
      z = mvTo(m),
      cap = mvCap(m),
      fl = mvFlags(m),
      side = p.stm ? 'b' : 'w',
      kind = KIND[p.b[a] & 7],
      hit = by !== 'hero' && this.strikes(m);
    const j = by === 'hero' && this.judged ? this.judged.moves.get(uci(m)) : null,
      great = !!this.tale;
    const rec = {
      from: to64(a),
      to: to64(z),
      kind,
      side,
      by,
      uci: uci(m),
      capture: cap ? KIND[cap & 7] : null,
      captureSq: cap ? to64(fl & F_EP ? z + (p.stm ? 16 : -16) : z) : null,
      san: special ? `${sqName(a)}${cap ? 'x' : '-'}${sqName(z)}` : p.san(m),
      special,
      castle: null,
      ep: !!(fl & F_EP),
      promo: mvPromo(m) ? KIND[mvPromo(m) & 7] : null,
      double: !!(fl & F_DOUBLE),
      front: !!(fl & F_FRONT),
      check: false,
      attacksHero: !!hit,
      sacrifice: null,
      fight: null,
      real: this.tale ? this.told(m, by) : this.next[this.ply] === uci(m),
      mark: j ? j.mark : null,
    };
    if (great && rec.real && /\?/.test(rec.mark || '')) rec.mark = null; // a move out of a famous game gets no question mark from us
    if (fl & F_CASTLE)
      rec.castle = (z & 7) === 6 ? { rookFrom: to64(z + 1), rookTo: to64(z - 1) } : { rookFrom: to64(z - 2), rookTo: to64(z + 1) };
    if (hit) {
      // does it clear the way for somebody behind it? (the rook that wants to lose)
      const before = p.attackers(z, BLACK);
      p.make(m);
      for (const s of p.attackers(z, BLACK))
        if (s !== z && !before.includes(s) && (p.b[s] & 7) >= B) rec.sacrifice = { kind: KIND[p.b[s] & 7], from: to64(s) };
      p.unmake();
    }
    p.make(m);
    p.sp = 0;
    this.judged = null;
    this.kingStands = false;
    this.next[this.ply] === uci(m) || (this.next = []);
    this.ply++;
    if (by === 'hero') this.hs = p.hero;
    if (by !== 'hero') {
      const N = side === 'w' ? this.notes : this.fears,
        i = N.findIndex((x) => x.from === rec.from && (x.to === rec.to || x.to === rec.captureSq));
      if (i >= 0) {
        N.splice(i, 1);
        rec[side === 'w' ? 'noted' : 'foreseen'] = true;
      }
    }
    rec.check = p.inCheck();
    if (side === 'b') {
      this.quiet = rec.check ? 0 : this.quiet + 1;
      rec.gift = this.daring.has(rec.uci);
      this.dared = rec.gift ? 3 : Math.max(0, this.dared - 1);
    }
    this.daring.clear();
    rec.spoken = speak(rec);
    rec.fen = p.fen();
    if (rec.promo && by === 'hero' && !cap) this.heroKind = 'q';
    this.note();
    this.score.push({ san: rec.san, side, by, mark: rec.mark });
    this.log(rec.uci, rec.mark);
    if (hit) this.startFight(rec, 'enemy', kind, kind === 'k');
    else if (by === 'hero' && cap) this.startFight(rec, 'hero', rec.capture, false);
    return rec;
  }

  // the tape: every position of this game and the move that led there ({f: fen, u: uci, m: mark}), or none (a fight was decided, a shell broke). pgn.js makes chapters of it
  log(u, m) {
    const f = this.pos.fen(),
      L = this.tape;
    if (u || (L.at(-1)?.f ?? this.start) !== f) L.push(u ? { f, u, ...(m ? { m } : {}) } : { f });
  }

  note() {
    if (this.history.length === 0) this.ply = 0;
    this.history.push({ fen: this.pos.fen(), hero: this.pos.hero });
    if (this.history.length > 24) this.history.shift();
  }

  startFight(rec, attacker, enemy, boss) {
    const z = to88(rec.to);
    this.fight = {
      sq: rec.to,
      attacker,
      enemy,
      boss,
      enemyFrom: attacker === 'enemy' ? rec.from : rec.captureSq,
      from: rec.from,
      promotes: !!rec.promo && attacker === 'hero',
      heroWas: this.heroKind,
    };
    if (!(boss && attacker === 'hero')) this.pos.locked = z;
    rec.fight = this.fight;
  }

  /** The shell bursts in the middle of a fight (or anything else changes what you are). */
  heroBecomes(kind) {
    this.heroKind = kind;
    const p = this.pos;
    if (p.hero < 0) return;
    const r = p.hero >> 4;
    if (kind === 'p' && (r === 0 || r === 7)) return; // no pawn on the last rows in a FEN: settled when the fight ends
    this.swap(p.hero, code(kind));
    this.judged = null;
    if (!this.settle() && !this.fight) this.log();
  }

  swap(s, piece) {
    const p = this.pos,
      h = p.hero === s;
    if (p.b[s]) p.drop(s);
    if (piece) p.put(s, piece);
    if (h && !piece) p.setHero(-1);
    p.half = 0;
    p.sp = 0;
  }

  /** This game is over, he has fallen: what fen() says from now on is its last position, both where they stood before they met. (You stand on his square, but a board without a king is no position of chess) */
  lastFen(f) {
    const z = to88(f.sq),
      from = to88(f.enemyFrom),
      tries = [this.pos.clone()];
    if (f.attacker === 'enemy' && !this.pos.b[from]) {
      const q = this.pos.clone();
      q.drop(z);
      q.put(from, K | BLACK);
      q.put(z, code(f.heroWas));
      if (!q.stm) q.makeNull();
      tries.unshift(q);
    }
    return (tries.find((q) => !q.leftInCheck()) || tries[0]).fen();
  }

  /** The fight is over. become: kind you take over, or null. Returns {levelWon, promoted, moved: sq you were put on, also: a move our army had to make at once, or null} */
  endFight({ won, become = null, also = null, draw = false }) {
    const f = this.fight,
      p = this.pos,
      z = to88(f.sq),
      out = { levelWon: false, promoted: false, moved: null, becomes: null, fallen: [] };
    this.fight = null;
    p.locked = -1;
    this.judged = null;
    if (!won) {
      // only happens as a pawn: the run is over. The enemy stands on the square
      if (f.attacker === 'hero' && !f.boss) {
        this.swap(z, code(f.enemy) | BLACK);
      }
      return out;
    }
    if (f.boss && draw) {
      // half a point each: both stand where they stood before they met, and that is the last position of this game
      if (f.attacker === 'enemy') {
        p.drop(z);
        p.put(to88(f.enemyFrom), K | BLACK);
        p.put(z, code(this.heroKind));
        p.setHero(z);
        if (!p.stm) p.makeNull();
        p.sp = 0;
      } else if (p.b[this.hs] !== code(this.heroKind)) {
        this.swap(this.hs, code(this.heroKind));
        p.setHero(this.hs);
      }
      const h = this.hs,
        r = h >> 4;
      if (this.heroKind === 'p' && (r === 0 || r === 7)) {
        const t = this.free(h);
        this.swap(h, 0);
        p.put(t, P);
        p.setHero(t);
        this.hs = t;
      } // the shell broke in there, and a pawn cannot stand on the last row
      if (p.leftInCheck()) {
        p.makeNull();
        p.sp = 0;
      }
      this.over = out.levelWon = out.drawn = true;
      return out;
    }
    if (f.boss) {
      this.final = this.lastFen(f);
      out.levelWon = true;
      if (f.attacker === 'enemy') {
        p.kg[1] = -1;
        this.swap(z, code(this.heroKind));
        p.setHero(z);
        p.cas &= 3;
      } else {
        this.swap(z, 0);
        this.swap(this.hs, 0);
        p.put(z, code(this.heroKind));
        p.setHero(z);
      }
      this.hs = z;
      this.over = true;
      return out;
    }
    for (const s of also || []) {
      const c = to88(s);
      if (c !== z && p.b[c] === (P | BLACK)) {
        this.swap(c, 0);
        out.fallen.push(s);
      }
    } // the pawns who covered him, and fell with him
    if (f.attacker === 'enemy') {
      this.swap(z, 0);
      p.put(z, code(this.heroKind === 'p' && (z >> 4 === 0 || z >> 4 === 7) ? 'q' : this.heroKind));
      p.setHero(z);
    }
    this.hs = z;
    if (become) {
      this.heroKind = become;
      this.swap(z, code(become));
      p.setHero(z);
      out.becomes = become;
    } else if (this.heroKind === 'p') {
      const r = z >> 4;
      if (f.promotes) {
        this.heroKind = 'q';
        this.swap(z, Q);
        p.setHero(z);
        out.promoted = true;
      } else if (r === 7 || r === 0) {
        // a pawn cannot stand here: back to the nearest free square
        const t = this.free(z);
        this.swap(z, 0);
        p.put(t, P);
        p.setHero(t);
        this.hs = t;
        out.moved = to64(t);
      } else {
        this.swap(z, P);
        p.setHero(z);
      }
    } else {
      this.swap(z, code(this.heroKind));
      p.setHero(z);
    }
    out.also = this.settle();
    if (!out.also) {
      this.note();
      this.log();
    }
    return out;
  }

  /** A check that a fight left behind is answered first: whoever's king is attacked is to move. */
  settle() {
    const p = this.pos,
      wk = p.attacked(p.kg[0], BLACK),
      bk = p.attacked(p.kg[1], 0);
    if (wk && bk) return this.untangle();
    if (p.stm === 0 ? bk && !wk : wk && !bk) {
      p.makeNull();
      p.sp = 0;
    }
    return null;
  }
  /** Both kings attacked at once (they gave check while you fought, and you stand up as something that gives check too): our army saves ours on the spot, then he has to answer you. */
  untangle() {
    const p = this.pos;
    if (p.stm === BLACK) {
      p.makeNull();
      p.sp = 0;
    }
    let best = 0,
      bv = -1e9;
    for (const m of p.legal()) {
      const a = mvFrom(m),
        z = mvTo(m),
        c = mvCap(m) & 7,
        t = p.b[a] & 7;
      if (a === p.hero || c === K) continue;
      p.make(m);
      const hit = p.attackers(z, BLACK).map((s) => SEE_VAL[p.b[s] & 7]),
        own = p.attackers(z, 0).length;
      p.unmake();
      const v = SEE_VAL[c] - (t === K ? 30 : hit.length ? Math.max(0, SEE_VAL[t] - (own ? Math.min(...hit) : 0)) : 0);
      if (v > bv) {
        bv = v;
        best = m;
      }
    }
    if (!best) return null;
    const rec = this.apply(best, 'army'),
      e = this.tape.at(-1);
    delete e.u;
    delete e.m;
    return rec; // the tape starts a new chapter here
  }

  free(z) {
    let best = -1,
      bd = 1e9;
    const p = this.pos;
    for (let s = 16; s < 112; s++)
      if (!(s & 0x88) && !p.b[s]) {
        const d =
          Math.abs((s >> 4) - (z >> 4)) * 1.1 +
          Math.abs((s & 7) - (z & 7)) +
          (s >> 4 < z >> 4 ? 0 : 0.6) +
          p.attackers(s, BLACK).length * 0.3;
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
    return best;
  }

  // --- a great game -------------------------------------------------------------------------------------------------
  /** What was really played next by this side, if it still fits: the same piece does the same thing. The pawn that is you now decides for himself. -> {m, from, to, uci} or null (tale.end: only the mate is left) */
  tell(side) {
    const T = this.tale,
      p = this.pos;
    if (!T || (side === 'w') === !!p.stm) return null;
    const i = T.L.findIndex((x) => x.w === (side === 'w') && !x.you);
    if (i < 0) return null;
    const x = T.L[i],
      m = p.find(x.u);
    if (!m || (KIND[mvCap(m) & 7] || ' ') !== x.cap || mvFrom(m) === p.hero || KIND[p.b[mvFrom(m)] & 7] !== x.k) return null;
    p.make(m);
    const chk = p.inCheck(),
      dead = chk && !p.legal().length;
    p.unmake();
    if (chk !== x.chk) return null;
    if (dead) {
      T.end = true;
      return null;
    } // the last mate is yours
    return { m, from: to64(mvFrom(m)), to: to64(mvTo(m)), uci: x.u };
  }
  /** a move is being played: was it the real one? Whoever waits too long for his cue has lost the thread */
  told(m, by) {
    const T = this.tale,
      w = !this.pos.stm,
      u = uci(m),
      i = T.L.findIndex((x) => x.w === w && (by === 'hero') === !!x.you);
    if (i >= 0 && T.L[i].u === u) {
      T.L.splice(i, 1);
      T.wait = 0;
      if (!T.L.length) {
        this.tale = null;
        this.taleOver = 'end';
      }
      return true;
    }
    if (by !== 'hero' && ++T.wait > 4) {
      this.tale = null;
      this.taleOver = T.end ? 'end' : 'lost';
    }
    return false;
  }

  // --- who sits on the other side -------------------------------------------------------------------------------------
  /** how this side thinks today. While a great game is being told it has no manner of its own */
  mood(side) {
    return side === 'w' ? temper(this.level) : temper(this.level, this.skill, this.tale ? null : this.manner);
  }
  /** what a move of Black (already made on the board) is worth to somebody of this manner, beyond what it is worth in chess */
  style(m, t) {
    const p = this.pos,
      a = mvFrom(m),
      z = mvTo(m),
      h = p.hero,
      k = p.b[z] & 7,
      far = (s, o) => Math.max(Math.abs((s & 7) - (o & 7)), Math.abs((s >> 4) - (o >> 4)));
    let b = 0;
    if (t.near && h >= 0 && k !== K) {
      const front = h + 16;
      b += 0.5 * t.near * clamp(far(a, h) - far(z, h), -3, 3);
      if (p.hits(z, h)) b += 1.6 * t.near;
      else if (front < 112 && !p.b[front] && p.hits(z, front)) b += t.near;
    }
    if (t.home && k !== K) {
      const kg = p.kg[1],
        out = (s) => Math.max(0, far(s, kg) - 2);
      b +=
        t.home * (k === P ? -0.5 : 0.8 * clamp(out(a) - out(z), -3, 3)) +
        0.35 * t.home * Math.min(3, p.attackers(z, BLACK).filter((s) => s !== z).length);
    }
    if (t.greed) {
      let v = 0;
      for (let s = 0; s < 120; s++)
        if (!(s & 0x88)) {
          const c = p.b[s];
          if (c && !(c & BLACK) && s !== h && (c & 7) !== K && p.hits(z, s) && (SEE_VAL[c & 7] > SEE_VAL[k] || !p.attackers(s, 0).length))
            v = Math.max(v, SEE_VAL[c & 7]);
        }
      b += t.greed * Math.min(3, v / 100);
    }
    if (t.dare && h >= 0 && k !== K && k !== Q && !this.dared) {
      const takers = p.attackers(z, 0),
        lost = SEE_VAL[k] - SEE_VAL[mvCap(m) & 7];
      if (takers.length && lost > 60) {
        const covered = p.attackers(z, BLACK).some((s) => s !== z),
          cheap = takers.some((s) => SEE_VAL[p.b[s] & 7] < SEE_VAL[k]) || !covered;
        if (cheap) {
          const front = h + 16,
            line = (s) => p.attackers(s, BLACK).some((q) => q !== z && q !== a && (p.b[q] & 7) >= B && !this.saw(q, s, a, z));
          const why = line(h) || (front < 112 && line(front)) || p.hits(z, h) || far(z, h) <= 1 || far(z, p.kg[0]) <= 2;
          if (why) {
            b += t.dare * Math.min(lost, 480);
            this.daring.add(uci(m));
          }
        }
      }
    }
    return b;
  }
  /** could q already see s before the piece went from a to z? */
  saw(q, s, a, z) {
    const p = this.pos,
      me = p.b[z],
      was = p.b[a];
    p.b[a] = me;
    p.b[z] = 0;
    const r = p.hits(q, s);
    p.b[a] = was;
    p.b[z] = me;
    return r;
  }

  // --- the two armies ----------------------------------------------------------------------------------------------
  /** Root moves nobody plays: the game is never finished without you, and nobody but you strikes the king. */
  avoid(side) {
    const p = this.pos,
      skip = [],
      spite = [],
      bias = {},
      t = this.mood(side),
      legal = p.legal(),
      u = side === 'w';
    // a king doesn't run from a pawn: he hates to step back from you, alone he comes to meet you, and after a long evening he has had enough and comes in any case
    const kg = p.kg[1],
      h = p.hero,
      far = (a) => Math.max(Math.abs((a & 7) - (h & 7)), Math.abs((a >> 4) - (h >> 4))),
      brave = !u && h >= 0 && !p.inCheck(),
      late = brave ? Math.min(24, Math.max(0, this.turns - PATIENCE)) : 0,
      alone = brave && this.alone(),
      way = u && h >= 0 && h < 112 ? h + 16 : -1,
      tint = (a) => ((a & 7) + (a >> 4)) & 1,
      bish = h >= 0 && (p.b[h] & 7) === B;
    for (const m of legal) {
      const n = uci(m),
        z = mvTo(m),
        cap = mvCap(m) & 7,
        you = !u && this.strikes(m);
      if (u && mvFrom(m) === p.hero) {
        skip.push(n);
        continue;
      }
      p.make(m);
      const chk = p.inCheck(),
        dead = !p.legal().length,
        own = u ? 0 : you ? (t.strike < 0 && far(p.kg[1]) <= 2 ? 0 : t.strike) : this.manner ? this.style(m, t) : 0;
      p.unmake();
      if (dead && !you) {
        skip.push(n);
        continue;
      }
      if (!u && chk && !you && this.quiet < 5) {
        spite.push(n);
        continue;
      } // a check takes your move away from you: once in a while, never again and again
      let b = own;
      if (chk && !you) b -= t.check; // no spite checks: they cost you your move
      if (cap && !you) b -= t.trade * (cap === Q ? 1.6 : cap >= N ? 1 : 0.35); // rather keep the pieces on the board
      if (you && t.pick)
        b +=
          t.pick *
          (BRAWN[KIND[p.b[mvFrom(m)] & 7]] + 0.6 * (p.attackers(z, BLACK).length - 1 - p.attackers(z, 0).filter((a) => a !== z).length)); // who comes for you, and where
      if (this.next[this.ply] === n) b += t.real; // what was played in the real game
      if (u && way >= 0 && (p.b[h] & 7) === P && !cap) {
        if (mvFrom(m) === way) b += (mvTo(m) & 7) === (h & 7) && (p.b[way] & 7) === P ? 20 : 95;
        else if (z === way) b -= 120;
      } // nobody of ours stands in your way for long
      if (brave && mvFrom(m) === kg && z !== h && !(mvFlags(m) & F_CASTLE)) {
        const d = far(z) - far(kg);
        if (d > 0) b -= 40 + late * 30 + (alone ? 500 : 0);
        else if (d < 0) b += late * 24 + (alone ? 260 : 0);
        if (bish && tint(z) !== tint(kg)) b += (tint(z) === tint(h) ? 1 : -1) * (15 + late * 26 + (alone ? 240 : 0));
      } // a bishop can only reach him on its own colour: sooner or later he sets his foot there
      if (b) bias[n] = Math.round(b);
    }
    if (skip.length + spite.length < legal.length) skip.push(...spite);
    if (skip.length === legal.length) {
      // only moves that would end the game: then rather none. In check those, but never a hero move
      return !p.inCheck()
        ? { skip, bias, n: 0 }
        : { skip: skip.filter((n) => u && p.hero >= 0 && n.startsWith(sqName(p.hero))), bias, n: legal.length };
    }
    return { skip, bias, n: legal.length };
  }

  /** where he may stand after his next move (only his steps; [] if he has something else to do) */
  kingNext() {
    const p = this.pos,
      k = p.kg[1],
      out = [];
    for (const q of DIRS.q) {
      const z = k + q;
      if (z & 0x88 || p.b[z] & BLACK || z === p.hero || p.attacked(z, 0)) continue;
      out.push(z);
    }
    return this.alone() || this.turns > PATIENCE ? out : [];
  }
  /** how far it is to him, also when he takes one step in between */
  reach(z, kind, next, hurry) {
    const r = this.route(z, kind);
    if (!next.length || !hurry || r < 0.5) return r;
    let s = 0;
    for (const k of next) s += Math.min(12, this.route(z, kind, k));
    return Math.min(r, 12) * 0.35 + (s / next.length) * 0.65;
  }
  /** has the enemy king nobody left but pawns? */
  alone() {
    const p = this.pos;
    for (let s = 0; s < 120; s++) if (!(s & 0x88) && p.b[s] & BLACK && (p.b[s] & 7) !== P && (p.b[s] & 7) !== K) return false;
    return true;
  }

  async ask(side, o = {}) {
    const p = this.pos,
      t = this.mood(side),
      a = this.avoid(side),
      fen = p.fen(),
      hero = p.hero,
      locked = p.locked;
    if (!a.n) return null;
    const known = side === 'b' && o.only == null && !o.noHero && this.prep.get(fen);
    if (known && p.find(known)) return { move: known, fen }; // (while you fight on that square he can't take back there, so what he had in mind may not be possible)
    if (o.only != null || o.noHero) {
      // a power decides who has to move, or that nobody may touch you
      const all = p.legal(),
        out = all.filter((m) => (o.noHero && this.strikes(m)) || (o.only != null && mvFrom(m) !== to88(o.only))).map(uci);
      if (out.length < all.length) a.skip = [...new Set([...a.skip, ...out])];
      else if (o.noHero) return null;
      if (a.skip.length >= a.n && out.length < all.length) a.skip = out;
    }
    // a great game goes on as it did, checks and all, unless a power has something to say about it
    const real = this.tell(side);
    if (real && !(o.noHero && this.strikes(real.m)) && !(o.only != null && mvFrom(real.m) !== to88(o.only)))
      return { move: uci(real.m), fen, real: true };
    if (a.skip.length >= a.n) return null;
    const r = await this.engine.think(fen, {
      ms: o.ms || t.ms,
      soft: true,
      hero,
      locked,
      heroBonus: t.hunt,
      skip: a.skip,
      bias: a.bias,
      keep: t.keep,
      history: this.history.slice(0, -1),
    });
    if (!r.move) return null;
    // not always the very best move: a sensible one, chosen among those nearly as good
    const top = r.list[0].total,
      good = r.list.filter((x) => x.depth === r.list[0].depth && top - x.total <= t.keep && !(Math.abs(top) > 20000 && x !== r.list[0]));
    const w = good.map((x) => Math.exp(-(top - x.total) / (t.keep * 0.55)));
    let s = this.random() * w.reduce((x, y) => x + y, 0),
      i = 0;
    while (i < w.length - 1 && (s -= w[i]) > 0) i++;
    return { move: (good[i] || r.list[0]).move, r, fen };
  }

  /** Can the army move instead of you? Not when he stands and waits, and not when only you can help your king. */
  get canHold() {
    const p = this.pos;
    if (p.stm || this.kingStands || this.fight) return false;
    if (!p.inCheck()) return true;
    const L = p.legal();
    return !L.length || L.some((m) => mvFrom(m) !== p.hero);
  }

  /** Mated, and you are still on the board: then the king takes a walk, to the nearest square where nothing hits him. The armies don't decide this game, you do. */
  walk() {
    const p = this.pos,
      k = p.kg[0],
      h = p.hero,
      me = p.drop(k);
    let best = -1,
      bd = 1e9;
    for (let s = 0; s < 120; s++)
      if (!(s & 0x88) && s !== k && !p.b[s] && !p.attacked(s, BLACK)) {
        const d =
          Math.max(Math.abs((s & 7) - (k & 7)), Math.abs((s >> 4) - (k >> 4))) +
          0.01 * (s >> 4) +
          0.1 * Math.min(Math.abs((s & 7) - (k & 7)), Math.abs((s >> 4) - (k >> 4)));
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
    p.put(best < 0 ? k : best, me);
    if (best < 0) return null;
    p.load(p.fen(), h);
    p.makeNull();
    p.sp = 0;
    this.judged = null;
    this.next = [];
    const san = 'K' + sqName(best);
    this.note();
    this.score.push({ san, side: 'w', by: 'army', mark: null });
    this.log();
    return {
      from: to64(k),
      to: to64(best),
      kind: 'k',
      side: 'w',
      by: 'army',
      capture: null,
      captureSq: null,
      san,
      spoken: 'king ' + sqName(best)[0] + ' ' + RANKS[best >> 4],
      castle: null,
      ep: false,
      promo: null,
      check: p.inCheck(),
      attacksHero: false,
      sacrifice: null,
      fight: null,
      special: true,
      walk: true,
      fen: p.fen(),
    };
  }

  // --- THE ARMY READS YOUR NOTES (the chalk, src/board/chalk.js) ---------------------------------------------------------
  // notes: [{from, to}] arrows from our pieces, in the order you drew them: a plan. fears: arrows from theirs: what you think he will do. Whoever plays one of them has it crossed out, and his record says so (.noted, .foreseen)
  /** Does an arrow from here to there mean anything: could he go there now, or as soon as you are out of the way, or if somebody stood there whom a pawn could take? */
  could(from, to) {
    const p = this.pos,
      a = to88(from),
      z = to88(to),
      h = p.hero,
      x = p.b[a],
      v = p.b[z];
    if (!x || a === h || a === z || this.fight) return false;
    const them = (x & BLACK) !== 0,
      pass = them !== (p.stm === BLACK);
    if (v && z !== h && ((v ^ x) & BLACK) === 0) return false;
    if (pass) p.makeNull();
    const now = p.legal().some((m) => mvFrom(m) === a && mvTo(m) === z);
    if (pass) p.unmakeNull();
    if (now) return true;
    const me = h >= 0 ? p.b[h] : 0;
    if (h >= 0) p.b[h] = 0;
    const free = p.hits(a, z) || ((x & 7) === P && z === a + (them ? -16 : 16) && !p.b[z]);
    if (h >= 0) p.b[h] = me;
    return free && !(z === h && !them);
  }
  /** the first of your arrows that is a move now, and no nonsense */
  async noted() {
    const p = this.pos;
    if (!this.notes.length || p.stm) return null;
    const fen = p.fen(),
      a = this.avoid('w'),
      no = new Set(a.skip),
      L = p.legal(),
      mine = [],
      o = { ms: 110, hero: p.hero, locked: p.locked, heroBonus: 0, history: this.history.slice(0, -1) };
    for (const n of this.notes) {
      const m = L.find((x) => to64(mvFrom(x)) === n.from && to64(mvTo(x)) === n.to && (!mvPromo(x) || (mvPromo(x) & 7) === Q));
      if (m && mvFrom(m) !== p.hero && !no.has(uci(m))) mine.push(uci(m));
    }
    if (!mine.length) return null;
    const best = await this.engine.think(fen, { ...o, soft: true, skip: a.skip });
    if (!best.move || this.fen() !== fen) return null;
    const r = await this.engine.think(fen, { ...o, only: [...new Set([best.move, ...mine])], all: true });
    if (!r.list.length || this.fen() !== fen) return null;
    const top = r.list[0].score,
      move = mine.find((u) => {
        const x = r.list.find((y) => y.move === u);
        return x && (top - x.score <= 60 || chance(top) - chance(x.score) <= COST);
      });
    return move ? { move, fen, noted: true } : null;
  }

  async armyMove() {
    if (this.pos.stm !== 0) return null;
    if (this.pos.inCheck() && !this.pos.legal().length) return this.walk();
    const a = (await this.noted()) || (await this.ask('w'));
    if (!a || this.fen() !== a.fen) return a ? null : this.pass();
    return this.apply(this.pos.find(a.move), 'army');
  }

  pass() {
    const p = this.pos;
    if (p.inCheck()) return null;
    p.makeNull();
    p.sp = 0;
    this.judged = null;
    this.log();
    return { pass: true, side: p.stm ? 'w' : 'b', fen: p.fen() };
  }

  /** Black answers. {kingStands:true}: you are giving check and nobody can help him. */
  async enemyReply(o = {}) {
    const p = this.pos;
    if (p.stm !== BLACK || this.fight) return null;
    if (!o.noHero) this.turns++;
    if (!p.legal().length && (p.inCheck() || !o.noHero)) {
      this.kingStands = true;
      return { kingStands: true, sq: to64(p.kg[1]), stale: !p.inCheck() };
    } // (stalemate: in any other game a draw. Here it means that nobody can help him, either)
    // a long evening, you stand right beside him, and he can't take you because you are covered: he has had enough and waits for you
    if (
      this.turns > PATIENCE + 3 &&
      !p.inCheck() &&
      p.hero >= 0 &&
      Math.max(Math.abs((p.hero & 7) - (p.kg[1] & 7)), Math.abs((p.hero >> 4) - (p.kg[1] >> 4))) === 1 &&
      p.attackers(p.hero, 0).length
    ) {
      this.kingStands = true;
      return { kingStands: true, sq: to64(p.kg[1]), tired: true };
    }
    const a = await this.ask('b', o);
    if (!a) {
      if (o.noHero && p.stm === BLACK && p.inCheck()) {
        this.kingStands = true;
        return { kingStands: true, sq: to64(p.kg[1]) };
      }
      return this.pass();
    } // (in check, and the only ones who could have helped him have just agreed to a draw with you: then nobody can)
    if (this.fen() !== a.fen) return null;
    let m = p.find(a.move);
    // alone and only able to step back: he stays where he is and waits for you
    if (mvFrom(m) === p.kg[1] && !p.inCheck() && this.alone()) {
      const h = p.hero,
        k = p.kg[1],
        far = (s) => Math.max(Math.abs((s & 7) - (h & 7)), Math.abs((s >> 4) - (h >> 4)));
      if (mvTo(m) !== h && far(mvTo(m)) > far(k)) {
        const w = this.pass();
        if (w) return w;
      }
    }
    if (o.veto && this.strikes(m) && (await o.veto({ from: to64(mvFrom(m)), to: to64(mvTo(m)), kind: KIND[p.b[mvFrom(m)] & 7] })))
      return this.enemyReply({ ...o, veto: null, noHero: true });
    return this.apply(m, 'enemy');
  }

  /** One half-move of the game that goes on while you fight. null: nobody can move, the board holds its breath. */
  async armyTick(alive = null) {
    // alive(): is it still going on? (it may be over while they think, and then nobody would see this move)
    const p = this.pos;
    if (!this.fight || (this.fight.boss && this.fight.attacker === 'hero')) return null;
    if (!p.legal().length) return p.inCheck() ? null : this.pass();
    const n = this.turn === 'w' ? await this.noted() : null;
    if (!this.fight) return null;
    const a = n || (await this.ask(this.turn));
    if (!a || !this.fight || this.fen() !== a.fen || (alive && !alive())) return null;
    return this.apply(p.find(a.move), this.turn === 'w' ? 'army' : 'enemy');
  }

  // --- the judge: what the annotator, the pocket device and the demo know --------------------------------------------
  /** How likely is it that you live through it if they come for you there? life 0..1. (The judge's guess, not the fight's: it makes him careful, not blind) */
  odds(z, life = 1) {
    const p = this.pos,
      them = p.attackers(z, BLACK).filter((a) => a !== z && !p.tied(a, z)),
      us = p.attackers(z, 0).filter((a) => a !== z && a !== p.hero && !p.tied(a, z)).length;
    if (!them.length) return 1;
    return Math.max(
      0.15,
      Math.min(
        0.92,
        0.66 + Math.min(2, us) * 0.1 - (them.length - 1) * 0.08 - (them.some((a) => (p.b[a] & 7) === Q) ? 0.08 : 0) - (1 - life) * 0.45,
      ),
    );
  }
  /** Looks at all your moves (about 1/4 s in the worker). Afterwards heroMoves() carries .mark and .strong. In chess whoever is taken is gone; here it is a fight. So every move is
   *  weighed twice: as if nobody could take you, and as if you were a piece like any other, by the odds that you come out of it. */
  async judge(ms = 300, life = 1) {
    const p = this.pos;
    if (this.fight || p.stm !== 0) return null;
    const fen = p.fen(),
      hero = p.hero,
      legal = p.legal();
    if (!legal.length) return null;
    const mine = legal.filter((m) => mvFrom(m) === hero),
      V = SEE_VAL[mine.some((m) => mvPromo(m)) ? Q : p.b[hero] & 7] + 300,
      only = mine.map(uci),
      h = { hero, ms: ms / 4, history: this.history.slice(0, -1) };
    const ask = (o) => this.engine.think(fen, { ...h, ...o }),
      none = { list: [] };
    const all0 = await ask({ heroBonus: 0, skip: only }),
      own0 = mine.length ? await ask({ heroBonus: 0, only, all: true }) : none,
      own1 = mine.length ? await ask({ heroBonus: -V, only, all: true }) : none,
      all1 = await ask({ heroBonus: -V, skip: only });
    if (this.fen() !== fen || this.fight) return null;
    const free = new Map(own1.list.map((r) => [r.move, r.score + V])),
      mix = (w, a, b) => w * a + (1 - w) * b,
      stay = this.odds(hero, life),
      rest = all0.move ? mix(stay, all1.score + V, all0.score) : -1e9;
    const list = own0.list
      .map((r) => {
        const m = mine.find((x) => uci(x) === r.move),
          z = mvTo(m);
        p.make(m);
        const takers = p.attackers(z, BLACK).filter((a) => !p.tied(a, z)).length,
          check = p.heroChecks(),
          corner = check && !p.legal().length,
          w = this.odds(z, life);
        p.unmake();
        return {
          m,
          u: r.move,
          score: Math.round(mix(w, Math.max(free.get(r.move) ?? r.score, r.score), r.score)),
          takers,
          check,
          corner,
          w,
        };
      })
      .sort((a, b) => b.score - a.score);
    // marks by what a move costs of the chance to win, not by pawns: who is far ahead can't blunder with a pawn, and a missed mate is no mistake
    const chance = (cp) => 2 / (1 + Math.exp(-0.0037 * Math.max(-3000, Math.min(3000, cp)))) - 1,
      moves = new Map(),
      top = Math.max(rest, list.length ? list[0].score : -1e9),
      second = list[1] ? list[1].score : rest;
    list.forEach((r, i) => {
      const { m, takers } = r,
        loss = top - r.score,
        cost = chance(top) - chance(r.score),
        lead = chance(r.score) - chance(second),
        cap = mvCap(m) & 7,
        v = p.b[hero] & 7,
        gives = cap && SEE_VAL[cap] + 60 < SEE_VAL[v];
      let mark = null;
      if (r.corner) mark = '!!';
      else if (mvPromo(m))
        mark = cost > 0.5 ? '!?' : cap || r.check ? '!!' : '!'; // this is what a pawn is for, and never a mistake
      else if (cost <= 0.03 && i === 0 && (gives || (takers && !cap && r.score > 60)) && lead > 0.15) mark = '!!';
      else if (cost <= 0.06 && i === 0 && (lead > 0.09 || (cap && lead > 0.04))) mark = '!';
      else if (cost > 0.48) mark = '??';
      else if (cost > 0.27) mark = '?';
      else if (cost > 0.14) mark = '?!';
      else if (cap && takers) mark = '!?';
      moves.set(r.u, { score: r.score, loss, mark, strong: mark === '!!' || mark === '!' });
    });
    this.judged = { fen, top, armyBest: (stay < 0.5 ? all0 : all1).move, moves };
    return this.judged;
  }

  /** Would this form get you to the king sooner than the one you have? (demo, and the hint on the choice after a fight) */
  worth(kind, sq = this.fight ? this.fight.sq : this.heroSq) {
    const z = to88(sq),
      a = this.route(z, kind),
      b = this.route(z, this.heroKind);
    return {
      reach: a,
      now: b,
      never: a > 90,
      better: a <= 90 && (a < b || this.heroKind === 'p'),
      n: this.way(undefined, { from: z, kind }).n,
      nNow: this.way(undefined, { from: z }).n,
    };
  }

  /** Out of the shell, of your own free will: a pawn again, on the same square. It costs the form, not the move. */
  stepDown() {
    if (this.fight || this.heroKind === 'p' || this.pos.stm === BLACK) return false;
    this.heroBecomes('p');
    this.judged = null;
    this.asked = null;
    return true;
  }

  /** How many moves (a fight counts one and a half) until this piece would attack the king, on the board as it stands. 99: never (a bishop on the wrong colour). */
  route(from = this.hs, kind = this.heroKind, kg = this.pos.kg[1]) {
    const p = this.pos,
      b = p.b,
      h = p.hero,
      keep = h >= 0 ? b[h] : 0;
    if (h >= 0) b[h] = 0;
    const done = new Set(),
      open = [[0, from, kind]];
    let res = 99;
    while (open.length && res === 99) {
      let i = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[i][0]) i = k;
      const [d, s, k0] = open.splice(i, 1)[0],
        k = k0 === 'p' && s >> 4 === 7 ? 'q' : k0,
        key = s + k;
      if (done.has(key)) continue;
      done.add(key);
      const go = (z, c) => {
        if (z === kg) res = d;
        else open.push([d + c, z, k]);
      };
      if (k === 'p') {
        for (const q of [16, 15, 17]) {
          const z = s + q;
          if (z & 0x88) continue;
          if (b[z] & BLACK) go(z, 1.5);
          else if (!b[z] && q === 16) go(z, 1);
        }
      } else
        for (const q of DIRS[k])
          for (let z = s + q; !(z & 0x88); z += q) {
            if (b[z] && !(b[z] & BLACK)) break;
            go(z, b[z] ? 1.5 : 1);
            if (b[z] || k === 'n') break;
          }
    }
    if (h >= 0) b[h] = keep;
    return res;
  }

  /** THE WAY (src/board/way.js): the shortest one from where you stand to a square (their king, if you don't say), on the board as it stands. A fight counts one and a half, for a pawn a little more than two (as a queen he is worth more than a move too many); of two ways of the same length the one with fewer eyes on it.
   *  {n: moves, the last blow with them, stops: [{sq, fight: kind | null, queen: he becomes her here}], fights: [kinds before the last], queen} | {never: 'colour' | 'shut', by: kind of ours in front of the pawn} */
  // (whoever he beat on the way to the last row is gone when he comes back over that square as a queen: no second fight)
  way(goal = to64(this.pos.kg[1]), { from = this.hs, kind = this.heroKind, last = false } = {}) {
    const p = this.pos,
      b = p.b,
      h = p.hero,
      g = to88(goal),
      kg = p.kg[1],
      eyes = this.covered('b'),
      may = from === h && kind === this.heroKind ? new Set(this.heroMoves().map((m) => to88(m.to))) : null,
      keep = h >= 0 ? b[h] : 0;
    if (h >= 0) b[h] = 0;
    const done = new Set(),
      open = [{ d: 0, s: from, k: kind, up: null, queen: false }];
    let end = null;
    while (open.length) {
      let i = 0;
      for (let j = 1; j < open.length; j++) if (open[j].d < open[i].d) i = j;
      const o = open.splice(i, 1)[0],
        k = o.k,
        key = o.s + k;
      if (done.has(key)) continue;
      done.add(key);
      if (o.up && o.s === g && (!last || o.queen)) {
        end = o;
        break;
      }
      if (o.s === kg) continue;
      const go = (z) => {
        if (!o.up && may?.size && z !== g && !may.has(z)) return;
        const queen = k === 'p' && z >> 4 === 7 && z !== kg;
        open.push({
          d: o.d + (!b[z] ? 1 : k === 'p' ? 2.2 : 1.5) + (z === g ? 0 : 0.02 * (eyes.get(to64(z))?.length || 0)),
          s: z,
          k: queen ? 'q' : k,
          up: o,
          queen,
        });
      };
      if (k === 'p') {
        for (const q of [16, 15, 17]) {
          const z = o.s + q;
          if (z & 0x88) continue;
          if (b[z] & BLACK) go(z);
          else if (!b[z] && q === 16) {
            go(z);
            if (o.s >> 4 === 1 && !b[z + 16]) go(z + 16);
          }
        }
      } else
        for (const q of DIRS[k])
          for (let z = o.s + q; !(z & 0x88); z += q) {
            if (b[z] && !(b[z] & BLACK)) break;
            go(z);
            if (b[z] || k === 'n') break;
          }
    }
    const front = kind === 'p' ? b[from + 16] : 0;
    let r;
    if (end) {
      const stops = [];
      for (let o = end; o.up; o = o.up) stops.unshift({ sq: to64(o.s), fight: b[o.s] ? KIND[b[o.s] & 7] : null, queen: o.queen });
      stops.forEach((x, i) => {
        if (stops.findIndex((y) => y.sq === x.sq) < i) x.fight = null;
      });
      r = {
        goal,
        from: to64(from),
        kind,
        n: stops.length,
        stops,
        fights: stops
          .slice(0, -1)
          .filter((x) => x.fight)
          .map((x) => x.fight),
        queen: stops.slice(0, -1).some((x) => x.queen),
      };
    } else
      r = {
        goal,
        from: to64(from),
        kind,
        n: 0,
        stops: [],
        fights: [],
        queen: false,
        never: kind === 'b' && (from + (from >> 4) + g + (g >> 4)) & 1 ? 'colour' : 'shut',
        by: front && !(front & BLACK) ? KIND[front & 7] : null,
      };
    if (h >= 0) b[h] = keep;
    return r;
  }

  /** What a good player would do here with the hero: a record of heroMoves(), or null = hold. For demo and hints. */
  async suggest(ms = 260, want = null) {
    const ms0 = this.heroMoves();
    if (!ms0.length) return null;
    if (this.kingStands) return ms0[0];
    const j = await this.judge(ms);
    if (!j) return ms0[0];
    // the longer it takes, the more it wants to get there, and never back to where it has just been
    const p = this.pos,
      k = p.kg[1],
      H = (this.asked ||= { n: 0, at: new Map() }),
      T = ++H.n,
      hurry = Math.max(0, T - 4);
    let best = null,
      bs = -1e9;
    H.at.set(this.heroSq, (H.at.get(this.heroSq) || 0) + 1);
    // a bishop on the wrong colour never gets there: it goes and stands next to him, then he has to come
    const next = this.kingNext(),
      far = (z, m) => {
        const r = this.reach(z, m.promo ? 'q' : this.heroKind, next, hurry),
          dk = Math.max(Math.abs((z & 7) - (k & 7)), Math.abs((z >> 4) - (k >> 4))),
          w = 24 + Math.min(110, hurry * 7);
        return r > 90 ? 120 + dk * (w + 16) : dk * 3 + Math.min(9, r) * w;
      };
    if (
      hurry &&
      this.route() > 90 &&
      next.every((q) => this.route(this.hs, this.heroKind, q) > 90) &&
      Math.max(Math.abs((this.hs & 7) - (k & 7)), Math.abs((this.hs >> 4) - (k >> 4))) === 1
    )
      return null; // next to him and still no way to reach him: wait for his blow
    for (const m of this.heroMoves()) {
      const u = [...j.moves.keys()].find((x) => x.startsWith(m.uci)),
        s = j.moves.get(u).score,
        z = to88(m.to);
      let v =
        Math.max(-900, Math.min(900, s)) +
        (m.kind === 'attack' ? 70 + SEE_VAL[code(m.victim)] * 0.12 : 0) +
        m.support.length * 25 -
        m.threats.length * 30 -
        far(z, m) -
        (H.at.get(m.to) || 0) ** 2 * (30 + Math.min(150, hurry * 9)) +
        (m.kind === 'attack' ? Math.min(200, hurry * 10) : 0) +
        (m.cornersKing ? 900 : m.givesCheck ? 60 : 0) +
        (m.promo ? 500 : 0) +
        (want && m.kind === 'attack' ? want[m.victim] || 0 : 0) +
        (this.heroKind === 'p' ? (z >> 4) * 14 : 0);
      if (v > bs) {
        bs = v;
        best = m;
      }
    }
    // nothing helps this time, but where I stand he may walk into my way: wait a move
    if (
      hurry &&
      next.length &&
      best.kind === 'move' &&
      !best.givesCheck &&
      !best.promo &&
      !(H.wait > 1) &&
      this.reach(this.hs, this.heroKind, next, 9) + 0.6 < this.reach(to88(best.to), this.heroKind, next, 9)
    ) {
      H.wait = (H.wait || 0) + 1;
      return null;
    }
    H.wait = 0;
    const cap = (x) => Math.max(-900, Math.min(900, x)),
      loss = cap(j.top) - cap(j.moves.get([...j.moves.keys()].find((x) => x.startsWith(best.uci))).score);
    return loss > 420 + hurry * 60 && best.kind !== 'attack' ? null : best;
  }
}

/** "knight takes f six, check" */
export function speak(r) {
  const sq = (s) => 'abcdefgh'[s & 7] + ' ' + RANKS[s >> 3];
  let t = r.castle
    ? (r.to & 7) === 6
      ? 'castles short'
      : 'castles long'
    : r.capture
      ? `${WORDS[r.kind]} takes ${sq(r.to)}`
      : r.kind === 'p'
        ? sq(r.to)
        : `${WORDS[r.kind]} ${sq(r.to)}`;
  if (r.promo) t += ', queen';
  if (r.check) t += ', check';
  return t;
}
