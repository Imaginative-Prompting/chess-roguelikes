// The engine both armies think with: iterative deepening alpha-beta (PVS, hash table, null move, late move reductions,
// killers/history, quiescence with static exchange) on the position in rules.js. Own code, runs in worker.js.
//
// It knows the game's rules through Pos.hero / Pos.locked, and heroBonus: what the hero is worth to both sides beyond the
// piece he is. That is what makes the enemy hunt him and our army care for him, while everything stays a sensible chess move.

import { Pos, P, N, B, R, Q, K, BLACK, SEE_VAL, DIST, uci } from './rules.js';

const INF = 32000,
  MATE = 30000,
  MAXD = 64;
const TT_BITS = 18,
  TT_N = 1 << TT_BITS,
  TT_MASK = TT_N - 1;
const ttLo = new Int32Array(TT_N),
  ttHi = new Int32Array(TT_N),
  ttMv = new Int32Array(TT_N),
  ttIn = new Int32Array(TT_N);
const EXACT = 1,
  LOWER = 2,
  UPPER = 3;

const buf = new Int32Array(256 * (MAXD + 32)),
  scr = new Int32Array(buf.length);
const killers = new Int32Array(2 * (MAXD + 32)),
  hist = new Int32Array(16 * 128);
const pvT = new Int32Array((MAXD + 32) * (MAXD + 32)),
  pvN = new Int32Array(MAXD + 32);
const LMR = new Uint8Array(64 * 64);
for (let d = 1; d < 64; d++)
  for (let i = 1; i < 64; i++) LMR[d * 64 + i] = Math.max(0, Math.round(0.35 + (Math.log(d) * Math.log(i)) / 2.25));

let pos, nodes, stopAt, stopped, heroBonus, gameLo, gameHi, maxNodes;
// Neither army ever mates (game.js avoid), so a mate of their own is no plan for them: without this everything looks like mate in two to whoever could mate, and he plays any nonsense while the others make a queen.
// soft = 1: a mate that the side at the root gives, or one of a king who is fighting right now, counts as what stands on the board and a little more. To be mated oneself is still the worst there is.
let soft = 0,
  root = 0,
  salt = 0;
const mated = (ply) => {
  const s = pos.stm ? 1 : 0;
  return soft && (s !== root || pos.kg[s] === pos.locked) ? evaluate() - 120 : -MATE + ply;
};

// --- evaluation --------------------------------------------------------------------------------------------------
const MOB_MG = [0, 0, 4, 4, 2, 1, 0],
  MOB_EG = [0, 0, 4, 5, 4, 2, 0],
  MOB_0 = [0, 0, 4, 6, 7, 13, 0];
const KATT = [0, 0, 20, 18, 34, 62, 0];
const PASS_MG = [0, 4, 6, 14, 34, 66, 100, 0],
  PASS_EG = [0, 12, 18, 38, 72, 122, 190, 0];
const N_D = [31, 33, 14, 18, -31, -33, -14, -18],
  B_D = [15, 17, -15, -17],
  R_D = [16, 1, -16, -1],
  Q_D = [15, 17, -15, -17, 16, 1, -16, -1];
const pf = [new Int8Array(10), new Int8Array(10)],
  lo = [new Int8Array(10), new Int8Array(10)];

const evLo = new Int32Array(1 << 16),
  evHi = new Int32Array(1 << 16),
  evV = new Int32Array(1 << 16);
const ATT_N = new Int32Array([0, 0, 50, 75, 90, 97, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]);

// material and squares only: good enough where the full picture cannot change the outcome
function rough() {
  const ph = pos.ph > 24 ? 24 : pos.ph;
  const v = (((pos.mg * ph + pos.eg * (24 - ph)) / 24) | 0) + (pos.hero >= 0 ? heroBonus : 0);
  return pos.stm ? -v : v;
}

function evaluate() {
  const slot = pos.lo & 0xffff;
  if (evLo[slot] === pos.lo && evHi[slot] === pos.hi) return evV[slot];
  const b = pos.b,
    pl = pos.pl;
  let mg = pos.mg,
    eg = pos.eg;
  // pawn files: count, least and most advanced pawn (from each side's own view, 0..7)
  for (let c = 0; c < 2; c++) {
    const f = pf[c],
      l = lo[c];
    for (let x = 0; x < 10; x++) {
      f[x] = 0;
      l[x] = 9;
    }
    for (let i = c * 16, e = i + pos.cnt[c]; i < e; i++) {
      const s = pl[i];
      if ((b[s] & 7) !== P) continue;
      const x = (s & 7) + 1,
        r = c ? 7 - (s >> 4) : s >> 4;
      f[x]++;
      if (r < l[x]) l[x] = r;
    }
  }
  let bishops0 = 0,
    bishops1 = 0;
  for (let c = 0; c < 2; c++) {
    const us = c << 3,
      foe = 1 - c,
      up = c ? -16 : 16,
      own = P | us,
      their = P | (us ^ 8);
    const ek = pos.kg[foe],
      ok = pos.kg[c],
      uf = pf[c],
      ul = lo[c],
      ef = pf[foe],
      el = lo[foe];
    let att = 0,
      attN = 0,
      m = 0,
      g = 0;
    for (let i = c * 16, e = i + pos.cnt[c]; i < e; i++) {
      const s = pl[i],
        t = b[s] & 7,
        x = (s & 7) + 1,
        r = c ? 7 - (s >> 4) : s >> 4;
      if (t === P) {
        if (uf[x] > 1) {
          m -= 6;
          g -= 13;
        }
        if (!uf[x - 1] && !uf[x + 1]) {
          m -= 11;
          g -= 13;
        } else if (ul[x - 1] > r && ul[x + 1] > r) {
          m -= 6;
          g -= 8;
        }
        // passed: no enemy pawn ahead on this and the neighbouring files (their ranks seen from our side)
        if (!(ef[x] && 7 - el[x] > r) && !(ef[x - 1] && 7 - el[x - 1] > r) && !(ef[x + 1] && 7 - el[x + 1] > r)) {
          let pm = PASS_MG[r],
            pg = PASS_EG[r];
          const q = s + up;
          if (b[q]) {
            pm >>= 1;
            pg = (pg * 5) >> 3;
          }
          if (b[s - up - 1] === own || b[s - up + 1] === own) {
            pm += 8;
            pg += 14;
          }
          if (r > 2) pg += (DIST[q - ek + 119] * 5 - DIST[q - ok + 119] * 2) * (r - 2);
          m += pm;
          g += pg;
        }
        continue;
      }
      if (t === K) {
        // pawn shield, only matters while there are attackers
        if (r <= 1)
          for (let d = -1; d <= 1; d++) {
            const q = s + up + d;
            if (q & 0x88) continue;
            if (b[q] === own) m += 12;
            else {
              const q2 = q + up;
              if (!(q2 & 0x88) && b[q2] === own) m += 6;
              else if (!uf[(q & 7) + 1]) m -= 14;
            }
          }
        continue;
      }
      let mob = 0,
        ring = 0;
      if (t === N) {
        for (let j = 0; j < 8; j++) {
          const q = s + N_D[j];
          if (q & 0x88) continue;
          const v = b[q];
          if ((!v || v >> 3 !== c) && b[q + up - 1] !== their && b[q + up + 1] !== their) mob++;
          if (DIST[q - ek + 119] <= 1) ring++;
        }
        // an outpost: guarded by a pawn, out of reach of theirs
        if (
          r >= 3 &&
          r <= 5 &&
          (b[s - up - 1] === own || b[s - up + 1] === own) &&
          !(ef[x - 1] && 7 - el[x - 1] > r) &&
          !(ef[x + 1] && 7 - el[x + 1] > r)
        ) {
          m += 22;
          g += 12;
        }
      } else {
        const D = t === B ? B_D : t === R ? R_D : Q_D,
          n = D.length;
        for (let j = 0; j < n; j++) {
          const d = D[j];
          let q = s + d;
          while (!(q & 0x88)) {
            const v = b[q];
            if (DIST[q - ek + 119] <= 1) ring++;
            if (v) {
              if (v >> 3 !== c) mob++;
              break;
            }
            mob++;
            q += d;
          }
        }
        if (t === B) {
          if (c) bishops1++;
          else bishops0++;
        } else if (t === R && !uf[x]) {
          if (!ef[x]) {
            m += 24;
            g += 12;
          } else {
            m += 12;
            g += 8;
          }
        }
      }
      m += (mob - MOB_0[t]) * MOB_MG[t];
      g += (mob - MOB_0[t]) * MOB_EG[t];
      if (ring) {
        att += KATT[t] + ring * 7;
        attN++;
      }
    }
    if (attN > 1) {
      let v = (((((att * ATT_N[attN]) / 100) | 0) * att) / 160) | 0;
      if (v > 420) v = 420;
      m += v;
      g += v >> 3;
    }
    if (c) {
      mg -= m;
      eg -= g;
    } else {
      mg += m;
      eg += g;
    }
  }
  if (bishops0 > 1) {
    mg += 26;
    eg += 44;
  }
  if (bishops1 > 1) {
    mg -= 26;
    eg -= 44;
  }
  const ph = pos.ph > 24 ? 24 : pos.ph;
  let v = ((mg * ph + eg * (24 - ph)) / 24) | 0;
  // endings that cannot be won
  if (ph <= 3) {
    const side = v > 0 ? 0 : 1;
    let pawns = 0,
      mat = 0;
    for (let i = side * 16, e = i + pos.cnt[side]; i < e; i++) {
      const t = b[pl[i]] & 7;
      if (t === P) pawns++;
      else if (t !== K) mat += SEE_VAL[t];
    }
    if (!pawns && mat < 400) v = (v / 10) | 0;
  }
  if (pos.hero >= 0) v += heroBonus;
  v = (pos.stm ? -v : v) + 8;
  evLo[slot] = pos.lo;
  evHi[slot] = pos.hi;
  evV[slot] = v;
  return v;
}

// --- static exchange: what is left after everything has been taken on one square ----------------------------------
const gain = new Int32Array(40);
function see(m) {
  const b = pos.b,
    pl = pos.pl,
    z = (m >> 7) & 127,
    a = m & 127,
    cap = (m >> 14) & 7,
    fl = (m >> 22) & 15;
  let side = b[a] & BLACK,
    t = b[a] & 7,
    d = 0,
    from = a;
  gain[0] = SEE_VAL[cap] + ((m >> 18) & 7 ? SEE_VAL[Q] - SEE_VAL[P] : 0);
  if ((m >> 18) & 7) t = Q;
  const gone = seeGone;
  let gn = 0;
  let epS = -1,
    epV = 0;
  if (fl & 2) {
    epS = z + (side ? 16 : -16);
    epV = b[epS];
    b[epS] = 0;
  }
  for (;;) {
    gone[gn++] = from;
    seeSave[gn - 1] = b[from];
    b[from] = 0;
    side ^= BLACK;
    d++;
    gain[d] = SEE_VAL[t] - gain[d - 1];
    if (Math.max(-gain[d - 1], gain[d]) < 0) break;
    // the least valuable attacker of the other side
    let best = 0,
      bv = 99;
    for (let i = side ? 16 : 0, e = i + pos.cnt[side >> 3]; i < e; i++) {
      const s = pl[i],
        p = b[s];
      if (!p || (p & BLACK) !== side || s === pos.locked) continue;
      const pt = p & 7;
      if (pt < bv && pos.hits(s, z)) {
        bv = pt;
        best = s;
        if (pt === P) break;
      }
    }
    if (bv === 99) break;
    if (bv === K) {
      // the king may only take if nothing answers
      let guarded = false;
      b[best] = 0;
      for (let i = side ? 0 : 16, e = i + pos.cnt[(side ^ BLACK) >> 3]; i < e && !guarded; i++) {
        const s = pl[i],
          p = b[s];
        if (p && (p & BLACK) !== side && s !== z && pos.hits(s, z)) guarded = true;
      }
      b[best] = K | side;
      if (guarded) break;
    }
    from = best;
    t = bv;
  }
  while (gn) {
    gn--;
    b[gone[gn]] = seeSave[gn];
  }
  if (epS >= 0) b[epS] = epV;
  while (--d > 0) gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  return gain[0];
}
const seeGone = new Int16Array(40),
  seeSave = new Int8Array(40);

// --- hash table ----------------------------------------------------------------------------------------------------
function ttStore(depth, flag, score, mv, ply) {
  if (score > MATE - 200) score += ply;
  else if (score < -MATE + 200) score -= ply;
  const k = pos.lo ^ salt,
    i = k & TT_MASK;
  if (ttLo[i] === k && ttHi[i] === pos.hi && ttIn[i] >> 18 > depth && flag !== EXACT) return;
  ttLo[i] = k;
  ttHi[i] = pos.hi;
  if (mv || ttMv[i] === 0) ttMv[i] = mv;
  else ttMv[i] = mv;
  ttIn[i] = (depth << 18) | (flag << 16) | ((score + 32768) & 0xffff);
}

const tick = () => {
  if ((nodes & 1023) === 0 && (performance.now() > stopAt || nodes > maxNodes)) stopped = true;
};

function repeated() {
  // the same position earlier in the line or in the game
  const u = pos.un,
    lim = Math.max(0, pos.sp - pos.half);
  for (let i = pos.sp - 2; i >= lim; i -= 2) if (u[i * 10 + 4] === pos.lo && u[i * 10 + 5] === pos.hi) return true;
  if (gameLo) for (let i = gameLo.length - 1; i >= 0; i--) if (gameLo[i] === pos.lo && gameHi[i] === pos.hi) return true;
  return false;
}

function pick(from, to) {
  // selection sort step: bring the best scored move to the front
  let bi = from,
    bs = scr[from];
  for (let i = from + 1; i < to; i++)
    if (scr[i] > bs) {
      bs = scr[i];
      bi = i;
    }
  if (bi !== from) {
    const m = buf[bi];
    buf[bi] = buf[from];
    buf[from] = m;
    scr[bi] = scr[from];
    scr[from] = bs;
  }
  return buf[from];
}

function qsearch(alpha, beta, ply) {
  nodes++;
  tick();
  if (stopped) return 0;
  const chk = pos.inCheck();
  let best = -INF;
  if (!chk) {
    const ro = rough();
    if (ro - 380 >= beta) return ro - 380;
    if (ro + 1500 < alpha && pos.ph > 0) best = ro + 380;
    else best = evaluate();
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
  }
  if (ply >= MAXD + 20) return chk ? evaluate() : best;
  const o = ply * 256,
    n = pos.gen(buf, o, !chk),
    stand = chk && pos.stm === BLACK && pos.heroChecks();
  for (let i = o; i < n; i++) {
    const m = buf[i],
      c = (m >> 14) & 7;
    scr[i] =
      (c ? SEE_VAL[c] * 16 - (pos.b[m & 127] & 7) : hist[pos.b[m & 127] * 128 + ((m >> 7) & 127)] / 4096) + ((m >> 18) & 7 ? 12000 : 0);
  }
  let any = false;
  for (let i = o; i < n; i++) {
    const m = pick(i, n);
    if (stand && (pos.b[m & 127] & 7) === K && ((m >> 7) & 127) !== pos.hero) continue;
    if (!chk) {
      const c = (m >> 14) & 7;
      if (best + SEE_VAL[c] + 170 < alpha && !((m >> 18) & 7) && ((m >> 7) & 127) !== pos.hero) continue;
      if (c < (pos.b[m & 127] & 7) && ((m >> 7) & 127) !== pos.hero && see(m) < 0) continue;
    }
    pos.make(m);
    if (pos.leftInCheck()) {
      pos.unmake();
      continue;
    }
    any = true;
    const v = -qsearch(-beta, -alpha, ply + 1);
    pos.unmake();
    if (stopped) return 0;
    if (v > best) {
      best = v;
      if (v > alpha) {
        alpha = v;
        if (v >= beta) break;
      }
    }
  }
  if (chk && !any) return mated(ply);
  return best;
}

function search(depth, alpha, beta, ply, canNull) {
  pvN[ply] = 0;
  const chk = pos.inCheck();
  if (chk) depth++;
  if (depth <= 0) return qsearch(alpha, beta, ply);
  nodes++;
  tick();
  if (stopped) return 0;
  if (ply > 0) {
    if (pos.half >= 100 || repeated()) return 0;
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;
  }
  if (ply >= MAXD) return evaluate();
  const pv = beta - alpha > 1,
    k0lo = pos.lo ^ salt,
    i0 = k0lo & TT_MASK;
  let hm = 0;
  if (ttLo[i0] === k0lo && ttHi[i0] === pos.hi && ttIn[i0]) {
    hm = ttMv[i0];
    const inf = ttIn[i0],
      d = inf >> 18,
      fl = (inf >> 16) & 3;
    let s = (inf & 0xffff) - 32768;
    if (s > MATE - 200) s -= ply;
    else if (s < -MATE + 200) s += ply;
    if (!pv && d >= depth && (fl === EXACT || (fl === LOWER && s >= beta) || (fl === UPPER && s <= alpha))) return s;
  }
  const ev = chk ? -INF : evaluate();
  if (!pv && !chk) {
    if (depth <= 5 && ev - 85 * depth >= beta && beta > -MATE + 200) return ev; // far ahead already
    if (canNull && depth >= 3 && ev >= beta && pos.ph > 6) {
      const r = 3 + (depth >> 2) + Math.min(2, ((ev - beta) / 200) | 0);
      pos.makeNull();
      const v = -search(depth - r, -beta, -beta + 1, ply + 1, false);
      pos.unmakeNull();
      if (stopped) return 0;
      if (v >= beta) return v > MATE - 200 ? beta : v;
    }
  }
  if (pv && !hm && depth >= 5) depth--;
  const o = ply * 256,
    n = pos.gen(buf, o, false),
    stand = chk && pos.stm === BLACK && pos.heroChecks();
  const k0 = killers[ply * 2],
    k1 = killers[ply * 2 + 1],
    b = pos.b;
  for (let i = o; i < n; i++) {
    const m = buf[i],
      c = (m >> 14) & 7,
      t = b[m & 127] & 7;
    scr[i] =
      m === hm
        ? 1e9
        : c
          ? (SEE_VAL[c] >= SEE_VAL[t] || see(m) >= 0 ? 1e8 : -1e7) + SEE_VAL[c] * 16 - t
          : (m >> 18) & 7
            ? ((m >> 18) & 7) === Q
              ? 9e7
              : -2e7
            : m === k0
              ? 8e7
              : m === k1
                ? 7.9e7
                : hist[b[m & 127] * 128 + ((m >> 7) & 127)];
  }
  let best = -INF,
    bm = 0,
    moved = 0;
  const a0 = alpha;
  for (let i = o; i < n; i++) {
    const m = pick(i, n),
      z = (m >> 7) & 127,
      quiet = !((m >> 14) & 15) && !((m >> 18) & 7),
      t = b[m & 127] & 7;
    if (stand && t === K && z !== pos.hero) continue;
    const gc = quiet && depth <= 8 && pos.givesCheck(m);
    if (!pv && !chk && quiet && !gc && best > -MATE + 200 && depth <= 6) {
      if (moved > 4 + depth * depth) continue;
      if (depth <= 3 && ev + 90 + 95 * depth <= alpha) continue;
    }
    pos.make(m);
    if (pos.leftInCheck()) {
      pos.unmake();
      continue;
    }
    moved++;
    let v;
    if (moved === 1) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
    else {
      let r = 0;
      if (depth >= 3 && moved > 3 && quiet && !chk && !gc) {
        r = LMR[Math.min(63, depth) * 64 + Math.min(63, moved)];
        if (pv && r) r--;
        if (scr[i] > 7e7 && r) r--;
        if (hist[b[z] * 128 + z] < 0) r++;
        if (r > depth - 2) r = depth - 2;
      }
      v = -search(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
      if (r && v > alpha) v = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
      if (v > alpha && v < beta) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
    }
    pos.unmake();
    if (stopped) return 0;
    if (v > best) {
      best = v;
      bm = m;
      if (v > alpha) {
        alpha = v;
        pvT[ply * 96] = m;
        for (let j = 0; j < pvN[ply + 1]; j++) pvT[ply * 96 + j + 1] = pvT[(ply + 1) * 96 + j];
        pvN[ply] = pvN[ply + 1] + 1;
        if (v >= beta) {
          if (quiet) {
            if (killers[ply * 2] !== m) {
              killers[ply * 2 + 1] = killers[ply * 2];
              killers[ply * 2] = m;
            }
            const h = b[m & 127] * 128 + z;
            hist[h] += depth * depth * 16;
            if (hist[h] > 5e7) for (let j = 0; j < hist.length; j++) hist[j] >>= 1;
            for (let j = o; j < i; j++) {
              const q = buf[j];
              if (!((q >> 14) & 15)) hist[b[q & 127] * 128 + ((q >> 7) & 127)] -= depth * depth * 4;
            }
          }
          break;
        }
      }
    }
  }
  if (!moved) return chk ? mated(ply) : 0;
  ttStore(depth, best >= beta ? LOWER : best > a0 ? EXACT : UPPER, best, bm, ply);
  return best;
}

/**
 * Think about a position.
 *  o.ms        time budget                    o.depth     deepest iteration
 *  o.hero      square of the hero (0x88)      o.locked    square of a running fight (0x88)
 *  o.heroBonus centipawns                     o.bias      {uci: cp} added to a move at the root
 *  o.skip      [uci] not allowed at the root  o.only      [uci] only these
 *  o.soft      neither side ever mates (both armies think like that): see `mated`
 *  o.all       exact scores for every root move (slower): used to judge the player's moves
 *  o.keep      moves within this many cp of the best are returned in .good (for a less machine-like choice)
 *  o.history   [fen] earlier positions of the game, so that nobody shuffles back and forth
 * Scores are centipawns for the side to move.
 */
export function think(fen, o = {}) {
  pos = new Pos().load(fen, o.hero ?? -1);
  pos.locked = o.locked ?? -1;
  const hb = o.heroBonus || 0;
  if (hb !== heroBonus || o.fresh) {
    evLo.fill(0);
    evHi.fill(0);
    ttIn.fill(0);
    heroBonus = hb;
  }
  nodes = 0;
  stopped = false;
  maxNodes = o.nodes || Infinity;
  soft = o.soft ? 1 : 0;
  root = pos.stm ? 1 : 0;
  salt = ((soft ? (root ? 0x2f1b3c5d : 0x59a7d1e3) : 0) ^ Math.imul(pos.locked + 1, 0x9e3779b1)) | 0; // (what was thought with other rules is not looked up)
  gameLo = null;
  if (o.history && o.history.length) {
    gameLo = [];
    gameHi = [];
    for (const f of o.history) {
      const q = new Pos(f.fen || f);
      if (f.hero >= 0) q.setHero(f.hero);
      gameLo.push(q.lo);
      gameHi.push(q.hi);
    }
  }
  const t0 = performance.now();
  stopAt = t0 + (o.ms || 200);
  killers.fill(0);
  for (let i = 0; i < hist.length; i++) hist[i] >>= 3;
  if (o.fresh) {
    ttLo.fill(0);
    ttHi.fill(0);
    ttIn.fill(0);
    ttMv.fill(0);
    hist.fill(0);
  }
  const skip = o.skip && new Set(o.skip),
    only = o.only && new Set(o.only);
  let list = pos
    .legal()
    .map((m) => ({ m, u: uci(m), s: -INF, d: 0, bias: (o.bias && o.bias[uci(m)]) || 0 }))
    .filter((r) => (!skip || !skip.has(r.u)) && (!only || only.has(r.u)));
  const base = { score: 0, depth: 0, nodes: 0, ms: 0, move: null, pv: [], list: [] };
  if (!list.length) return base;
  for (const r of list) {
    pos.make(r.m);
    r.s = -qsearch(-INF, INF, 1);
    pos.unmake();
    if (stopped) {
      stopped = false;
      break;
    }
  }
  list.sort((x, y) => y.s + y.bias - x.s - x.bias);
  let done = 0,
    pv = [list[0].u];
  const maxD = Math.min(MAXD - 1, o.depth || 40);
  for (let d = 1; d <= maxD; d++) {
    let alpha = -INF,
      best = null;
    const keep = o.all ? INF : (o.keep || 0) + 1;
    const res = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      pos.make(r.m);
      let v;
      const lo0 = o.all ? -INF : Math.max(-INF, alpha - keep - r.bias);
      if (pos.half >= 100 || repeated()) v = 0;
      else if (i === 0 || o.all) v = -search(d - 1, -INF, INF, 1, true);
      else {
        const red = d >= 4 && i > 6 && !((r.m >> 14) & 15) ? 1 : 0;
        v = -search(d - 1 - red, -lo0 - 1, -lo0, 1, true);
        if (!stopped && v > lo0) v = -search(d - 1, -INF, -lo0, 1, true);
        else v = Math.min(v, lo0);
      }
      const line = [r.u];
      for (let j = 0; j < pvN[1]; j++) line.push(uci(pvT[96 + j]));
      pos.unmake();
      if (stopped) break;
      res.push({ ...r, s: v, d, pv: line });
      if (v + r.bias > alpha) {
        alpha = v + r.bias;
        best = res[res.length - 1];
      }
    }
    if (stopped) {
      // an unfinished iteration still counts if its first move was searched and something better was found
      if (best && res.length > 1 && best !== res[0]) {
        const rest = list.filter((r) => !res.some((q) => q.u === r.u));
        res.sort((x, y) => y.s + y.bias - x.s - x.bias);
        list = res.concat(rest);
        pv = best.pv;
      }
      break;
    }
    res.sort((x, y) => y.s + y.bias - x.s - x.bias);
    list = res;
    pv = list[0].pv;
    done = d;
    if (list.length === 1 && d >= 6 && !o.all) break;
    if (Math.abs(list[0].s) > MATE - 100 && d >= 6) break;
    if (performance.now() - t0 > (o.ms || 200) * 0.6) break;
  }
  const top = list[0];
  return {
    move: top.u,
    score: top.s,
    depth: done,
    nodes,
    ms: performance.now() - t0,
    pv,
    list: list.map((r) => ({ move: r.u, score: r.s, total: r.s + r.bias, depth: r.d })),
  };
}
