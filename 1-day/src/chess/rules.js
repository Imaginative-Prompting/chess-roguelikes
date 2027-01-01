// Chess rules: a fast 0x88 position with incremental evaluation, used by the page and by the engine worker.
//
// On top of normal chess it knows two things of this game:
//   hero    the white piece the player is. As a pawn it may also strike the piece right in front of it, and the black
//           king does not run from its check: Black has to take it or step in between.
//   locked  a square where a fight is going on. The piece on it can neither move nor be taken until the fight is over.
//
// Squares are 0x88 numbers inside, names ("e4") outside.

export const P = 1,
  N = 2,
  B = 3,
  R = 4,
  Q = 5,
  K = 6,
  BLACK = 8;
export const F_DOUBLE = 1,
  F_EP = 2,
  F_CASTLE = 4,
  F_FRONT = 8;

const CH = '.PNBRQK..pnbrqk.';
export const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const sqOf = (n) => n.charCodeAt(0) - 97 + ((n.charCodeAt(1) - 49) << 4);

export const mvFrom = (m) => m & 127;
export const mvTo = (m) => (m >> 7) & 127;
export const mvCap = (m) => (m >> 14) & 15;
export const mvPromo = (m) => (m >> 18) & 15;
export const mvFlags = (m) => (m >> 22) & 15;
export const mk = (from, to, cap = 0, promo = 0, flags = 0) => from | (to << 7) | (cap << 14) | (promo << 18) | (flags << 22);
export const uci = (m) => sqName(mvFrom(m)) + sqName(mvTo(m)) + (mvPromo(m) ? CH[(mvPromo(m) & 7) | BLACK] : '');

const N_D = [31, 33, 14, 18, -31, -33, -14, -18];
const B_D = [15, 17, -15, -17];
const R_D = [16, 1, -16, -1];
const K_D = [15, 17, -15, -17, 16, 1, -16, -1];

// what can attack along a given difference (target - attacker + 119): bit per type, bit 0 / bit 7 = white / black pawn
const ATT = new Uint8Array(239);
const STEP = new Int8Array(239);
export const DIST = new Uint8Array(239); // king steps between two squares
(function tables() {
  for (let a = 0; a < 128; a++)
    for (let z = 0; z < 128; z++)
      if (!((a | z) & 0x88)) DIST[z - a + 119] = Math.max(Math.abs((a & 7) - (z & 7)), Math.abs((a >> 4) - (z >> 4)));
  for (const d of N_D) ATT[d + 119] |= 1 << N;
  for (const d of K_D) ATT[d + 119] |= 1 << K;
  ATT[15 + 119] |= 1;
  ATT[17 + 119] |= 1;
  ATT[-15 + 119] |= 128;
  ATT[-17 + 119] |= 128;
  for (const d of B_D)
    for (let i = 1; i < 8; i++) {
      ATT[d * i + 119] |= (1 << B) | (1 << Q);
      STEP[d * i + 119] = d;
    }
  for (const d of R_D)
    for (let i = 1; i < 8; i++) {
      ATT[d * i + 119] |= (1 << R) | (1 << Q);
      STEP[d * i + 119] = d;
    }
})();

// --- piece values and square tables: tapered, written for this game ---------------------------------------------
const VAL_MG = [0, 90, 325, 335, 480, 980, 0];
const VAL_EG = [0, 118, 300, 318, 535, 960, 0];
const PHASE = [0, 0, 1, 1, 2, 4, 0];
export const SEE_VAL = [0, 100, 325, 335, 500, 975, 20000];
const PST_MG = [],
  PST_EG = [];
(function pst() {
  const cen = (f, r) => 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)); // 0 rim .. 3 centre
  const cenF = (f) => 3.5 - Math.abs(f - 3.5);
  const man = (f, r) => 7 - (Math.abs(f - 3.5) + Math.abs(r - 3.5));
  for (let t = 0; t < 7; t++) {
    PST_MG.push(new Int16Array(256));
    PST_EG.push(new Int16Array(256));
  }
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) {
      const mg = [0, 0, 0, 0, 0, 0, 0],
        eg = [0, 0, 0, 0, 0, 0, 0];
      // pawns: hold the centre, do not run the flank without a reason, value every step in the endgame
      mg[P] =
        r === 0 || r === 7
          ? 0
          : [0, 0, 2, 9, 18, 40, 78, 0][r] +
            (cenF(f) >= 2.9 ? [0, -14, 6, 26, 32, 34, 30, 0][r] : 0) +
            (f === 2 && r === 3 ? 12 : 0) -
            (f === 0 || f === 7 ? 6 : 0) -
            (f === 5 && r === 2 ? 6 : 0);
      eg[P] = r === 0 || r === 7 ? 0 : [0, 0, 4, 14, 34, 72, 128, 0][r];
      mg[N] = Math.round(
        -38 + cen(f, r) * 19 + (r >= 3 && r <= 5 ? 9 : 0) - (r === 0 ? 10 : 0) - ((f === 0 || f === 7) && (r === 0 || r === 7) ? 34 : 0),
      );
      eg[N] = Math.round(-34 + cen(f, r) * 16);
      mg[B] = Math.round(-14 + man(f, r) * 3 - (r === 0 ? 9 : 0) + ((f === 1 || f === 6) && r === 1 ? 14 : 0));
      eg[B] = Math.round(-10 + cen(f, r) * 6);
      mg[R] = Math.round((r === 6 ? 16 : 0) + (r === 0 ? cenF(f) * 3 - 3 : 0) - (f === 0 || f === 7 ? 3 : 0));
      eg[R] = Math.round((r === 6 ? 12 : 0) + (r === 7 ? 6 : 0));
      mg[Q] = Math.round(-6 + cen(f, r) * 3 - (r > 3 ? 4 : 0));
      eg[Q] = Math.round(-24 + cen(f, r) * 13);
      mg[K] = r === 0 ? [22, 34, 10, -6, -4, 4, 38, 24][f] : r === 1 ? [6, 4, -12, -26, -26, -14, 4, 6][f] : -30 - r * 12;
      eg[K] = Math.round(-44 + man(f, r) * 11);
      for (let t = 1; t < 7; t++) {
        const w = (r << 4) | f,
          b = ((7 - r) << 4) | f;
        PST_MG[t][w] = VAL_MG[t] + mg[t];
        PST_EG[t][w] = VAL_EG[t] + eg[t];
        PST_MG[t][128 + b] = -(VAL_MG[t] + mg[t]);
        PST_EG[t][128 + b] = -(VAL_EG[t] + eg[t]);
      }
    }
})();

// --- hash keys ---------------------------------------------------------------------------------------------------
let seed = 0x2f6e2b1;
const rnd = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const Z_LO = new Int32Array(16 * 128),
  Z_HI = new Int32Array(16 * 128);
for (let i = 0; i < Z_LO.length; i++) {
  Z_LO[i] = rnd();
  Z_HI[i] = rnd();
}
const ZH_LO = new Int32Array(128),
  ZH_HI = new Int32Array(128); // the hero stands here
const ZC_LO = new Int32Array(16),
  ZC_HI = new Int32Array(16); // castling rights
const ZE_LO = new Int32Array(8),
  ZE_HI = new Int32Array(8); // en passant file
for (let i = 0; i < 128; i++) {
  ZH_LO[i] = rnd();
  ZH_HI[i] = rnd();
}
for (let i = 0; i < 16; i++) {
  ZC_LO[i] = rnd();
  ZC_HI[i] = rnd();
}
for (let i = 0; i < 8; i++) {
  ZE_LO[i] = rnd();
  ZE_HI[i] = rnd();
}
const ZS_LO = rnd(),
  ZS_HI = rnd();

const C_MASK = new Uint8Array(128).fill(15);
C_MASK[0x04] = 12;
C_MASK[0x00] = 13;
C_MASK[0x07] = 14;
C_MASK[0x74] = 3;
C_MASK[0x70] = 7;
C_MASK[0x77] = 11;

const MAXPLY = 1024,
  U = 10;

export class Pos {
  constructor(fen) {
    this.b = new Int8Array(128);
    this.pl = new Int16Array(32);
    this.ix = new Int8Array(128);
    this.cnt = new Int8Array(2);
    this.kg = new Int16Array(2);
    this.stm = 0;
    this.cas = 0;
    this.ep = -1;
    this.half = 0;
    this.full = 1;
    this.lo = 0;
    this.hi = 0;
    this.mg = 0;
    this.eg = 0;
    this.ph = 0;
    this.hero = -1;
    this.locked = -1;
    this.un = new Int32Array(MAXPLY * U);
    this.sp = 0;
    if (fen) this.load(fen);
  }

  load(fen, hero = -1) {
    const [bd, side, cas, ep, half, full] = fen.trim().split(/\s+/);
    this.b.fill(0);
    this.cnt.fill(0);
    this.kg.fill(-1);
    this.sp = 0;
    this.lo = this.hi = this.mg = this.eg = this.ph = 0;
    let r = 7,
      f = 0;
    for (const c of bd) {
      if (c === '/') {
        r--;
        f = 0;
      } else if (c >= '1' && c <= '8') f += +c;
      else {
        this.put((r << 4) | f, CH.indexOf(c));
        f++;
      }
    }
    this.stm = side === 'b' ? BLACK : 0;
    if (this.stm) {
      this.lo ^= ZS_LO;
      this.hi ^= ZS_HI;
    }
    this.cas = 0;
    if (cas && cas !== '-') for (const c of cas) this.cas |= { K: 1, Q: 2, k: 4, q: 8 }[c] || 0;
    if (this.b[0x04] !== K) this.cas &= 12;
    if (this.b[0x07] !== R) this.cas &= 14;
    if (this.b[0x00] !== R) this.cas &= 13;
    if (this.b[0x74] !== (K | BLACK)) this.cas &= 3;
    if (this.b[0x77] !== (R | BLACK)) this.cas &= 11;
    if (this.b[0x70] !== (R | BLACK)) this.cas &= 7;
    this.lo ^= ZC_LO[this.cas];
    this.hi ^= ZC_HI[this.cas];
    this.ep = ep && ep !== '-' ? sqOf(ep) : -1;
    if (this.ep >= 0) {
      this.lo ^= ZE_LO[this.ep & 7];
      this.hi ^= ZE_HI[this.ep & 7];
    }
    this.half = +half || 0;
    this.full = +full || 1;
    this.hero = -1;
    this.locked = -1;
    if (hero >= 0) this.setHero(hero);
    return this;
  }

  fen() {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.b[(r << 4) | f];
        if (!p) e++;
        else {
          if (e) {
            s += e;
            e = 0;
          }
          s += CH[p];
        }
      }
      if (e) s += e;
      if (r) s += '/';
    }
    let c = '';
    if (this.cas & 1) c += 'K';
    if (this.cas & 2) c += 'Q';
    if (this.cas & 4) c += 'k';
    if (this.cas & 8) c += 'q';
    return `${s} ${this.stm ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  clone() {
    const q = new Pos();
    q.load(this.fen(), this.hero);
    q.locked = this.locked;
    return q;
  }

  setHero(s) {
    if (this.hero >= 0) {
      this.lo ^= ZH_LO[this.hero];
      this.hi ^= ZH_HI[this.hero];
    }
    this.hero = s;
    if (s >= 0) {
      this.lo ^= ZH_LO[s];
      this.hi ^= ZH_HI[s];
    }
  }

  put(s, p) {
    const c = p >> 3,
      t = p & 7;
    this.b[s] = p;
    const i = c * 16 + this.cnt[c]++;
    this.pl[i] = s;
    this.ix[s] = i;
    if (t === K) this.kg[c] = s;
    this.lo ^= Z_LO[p * 128 + s];
    this.hi ^= Z_HI[p * 128 + s];
    this.mg += PST_MG[t][c * 128 + s];
    this.eg += PST_EG[t][c * 128 + s];
    this.ph += PHASE[t];
  }

  drop(s) {
    const p = this.b[s],
      c = p >> 3,
      t = p & 7;
    const i = this.ix[s],
      last = c * 16 + --this.cnt[c],
      ls = this.pl[last];
    this.pl[i] = ls;
    this.ix[ls] = i;
    this.b[s] = 0;
    this.lo ^= Z_LO[p * 128 + s];
    this.hi ^= Z_HI[p * 128 + s];
    this.mg -= PST_MG[t][c * 128 + s];
    this.eg -= PST_EG[t][c * 128 + s];
    this.ph -= PHASE[t];
    return p;
  }

  shift(a, z) {
    const p = this.b[a],
      c = p >> 3,
      t = p & 7,
      i = this.ix[a];
    this.b[a] = 0;
    this.b[z] = p;
    this.pl[i] = z;
    this.ix[z] = i;
    if (t === K) this.kg[c] = z;
    this.lo ^= Z_LO[p * 128 + a] ^ Z_LO[p * 128 + z];
    this.hi ^= Z_HI[p * 128 + a] ^ Z_HI[p * 128 + z];
    this.mg += PST_MG[t][c * 128 + z] - PST_MG[t][c * 128 + a];
    this.eg += PST_EG[t][c * 128 + z] - PST_EG[t][c * 128 + a];
  }

  // Is square s attacked by color (0 or 8)? skip: a square whose piece is ignored
  attacked(s, color, skip = -1) {
    const b = this.b,
      pl = this.pl,
      base = color ? 16 : 0,
      end = base + this.cnt[color >> 3];
    for (let i = base; i < end; i++) {
      const a = pl[i];
      if (a === skip) continue;
      const d = s - a + 119,
        m = ATT[d];
      const t = b[a] & 7;
      if (t === P) {
        if (m & (color ? 128 : 1)) return true;
        if (a === this.hero && s === a + 16) return true;
        continue;
      }
      if (!(m & (1 << t))) continue;
      if (t === N || t === K) return true;
      const st = STEP[d];
      let q = a + st;
      while (q !== s && !b[q]) q += st;
      if (q === s) return true;
    }
    return false;
  }

  // Does the piece on a attack s (with the board as it is)?
  hits(a, s) {
    const p = this.b[a];
    if (!p || a === s) return false;
    const t = p & 7,
      d = s - a + 119,
      m = ATT[d];
    if (t === P) return !!(m & (p & BLACK ? 128 : 1)) || (a === this.hero && s === a + 16);
    if (!(m & (1 << t))) return false;
    if (t === N || t === K) return true;
    const st = STEP[d];
    let q = a + st;
    while (q !== s && !this.b[q]) q += st;
    return q === s;
  }

  // every square of `color` that attacks s
  attackers(s, color) {
    const out = [],
      base = color ? 16 : 0,
      end = base + this.cnt[color >> 3];
    for (let i = base; i < end; i++) if (this.hits(this.pl[i], s)) out.push(this.pl[i]);
    return out;
  }

  // PINNED. Who holds the piece on a, so that it may not go to s: a rook, a bishop or a queen of the others, with nothing between them but this piece, and its own king behind it. -1: nobody does.
  // Along that line it may still move (and take whoever holds it)
  holder(a, s) {
    const b = this.b,
      v = b[a],
      c = v & BLACK,
      k = v ? this.kg[c >> 3] : -1;
    if (k < 0 || a === k || s === k) return -1; // (s is his king's own square: then there is nobody left to guard)
    const d = STEP[a - k + 119];
    if (!d || STEP[s - k + 119] === d) return -1;
    let q = k + d;
    while (q !== a) {
      if (b[q]) return -1;
      q += d;
    }
    q = a + d;
    while (!(q & 0x88) && !b[q]) q += d;
    if (q & 0x88) return -1;
    const w = b[q],
      t = w & 7;
    return (w & BLACK) !== c && (t === Q || t === (d === 1 || d === -1 || d === 16 || d === -16 ? R : B)) ? q : -1;
  }
  tied(a, s) {
    return this.holder(a, s) >= 0;
  }

  // the squares between two squares on a line (exclusive), or [] if they aren't on one
  between(a, z) {
    const st = STEP[z - a + 119],
      out = [];
    if (!st) return out;
    for (let q = a + st; q !== z; q += st) out.push(q);
    return out;
  }

  inCheck() {
    const c = this.stm;
    const k = this.kg[c >> 3];
    return k >= 0 && this.attacked(k, c ^ BLACK);
  }
  heroChecks() {
    const h = this.hero;
    return h >= 0 && this.kg[1] >= 0 && this.hits(h, this.kg[1]);
  }

  // pseudo-legal moves into out from index n, returns the new end
  gen(out, n, capsOnly = false) {
    const b = this.b,
      pl = this.pl,
      us = this.stm,
      base = us ? 16 : 0,
      end = base + this.cnt[us >> 3],
      lk = this.locked;
    for (let i = base; i < end; i++) {
      const s = pl[i];
      if (s === lk) continue;
      const t = b[s] & 7;
      if (t === P) {
        const up = us ? -16 : 16,
          last = us ? 0 : 7,
          r = s >> 4;
        const z = s + up;
        if (!(z & 0x88)) {
          if (!b[z]) {
            if (z >> 4 === last) {
              out[n++] = mk(s, z, 0, Q | us);
              if (!capsOnly && s !== this.hero) {
                out[n++] = mk(s, z, 0, N | us);
                out[n++] = mk(s, z, 0, R | us);
                out[n++] = mk(s, z, 0, B | us);
              }
            } else if (!capsOnly) {
              out[n++] = s | (z << 7);
              if (r === (us ? 6 : 1) && !b[z + up]) out[n++] = mk(s, z + up, 0, 0, F_DOUBLE);
            }
          } else if (s === this.hero && (b[z] & BLACK) !== us && z !== lk) {
            out[n++] = mk(s, z, b[z], z >> 4 === last ? Q | us : 0, F_FRONT);
          }
        }
        for (let d = -1; d <= 1; d += 2) {
          const c = s + up + d;
          if (c & 0x88) continue;
          const v = b[c];
          if (v) {
            if ((v & BLACK) !== us && c !== lk) {
              if (c >> 4 === last) {
                out[n++] = mk(s, c, v, Q | us);
                if (!capsOnly && s !== this.hero) {
                  out[n++] = mk(s, c, v, N | us);
                  out[n++] = mk(s, c, v, R | us);
                  out[n++] = mk(s, c, v, B | us);
                }
              } else out[n++] = s | (c << 7) | (v << 14);
            }
          } else if (c === this.ep && c - up !== lk) out[n++] = mk(s, c, P | (us ^ BLACK), 0, F_EP);
        }
      } else if (t === N || t === K) {
        const D = t === N ? N_D : K_D;
        for (let j = 0; j < 8; j++) {
          const z = s + D[j];
          if (z & 0x88) continue;
          const v = b[z];
          if (!v) {
            if (!capsOnly) out[n++] = s | (z << 7);
          } else if ((v & BLACK) !== us && z !== lk) out[n++] = s | (z << 7) | (v << 14);
        }
        if (t === K && !capsOnly) n = this.genCastle(out, n, s);
      } else {
        const D = t === B ? B_D : t === R ? R_D : K_D;
        for (let j = 0; j < D.length; j++) {
          const d = D[j];
          let z = s + d;
          while (!(z & 0x88)) {
            const v = b[z];
            if (!v) {
              if (!capsOnly) out[n++] = s | (z << 7);
            } else {
              if ((v & BLACK) !== us && z !== lk) out[n++] = s | (z << 7) | (v << 14);
              break;
            }
            z += d;
          }
        }
      }
    }
    return n;
  }

  genCastle(out, n, s) {
    const us = this.stm,
      b = this.b,
      c = us ? this.cas >> 2 : this.cas & 3,
      r = us ? 0x70 : 0,
      them = us ^ BLACK;
    if (!c || s !== r + 4) return n;
    if (
      c & 1 &&
      !b[r + 5] &&
      !b[r + 6] &&
      b[r + 7] === (R | us) &&
      r + 7 !== this.locked &&
      r + 7 !== this.hero &&
      !this.attacked(r + 4, them) &&
      !this.attacked(r + 5, them)
    )
      out[n++] = mk(s, r + 6, 0, 0, F_CASTLE);
    if (
      c & 2 &&
      !b[r + 3] &&
      !b[r + 2] &&
      !b[r + 1] &&
      b[r] === (R | us) &&
      r !== this.locked &&
      r !== this.hero &&
      !this.attacked(r + 4, them) &&
      !this.attacked(r + 3, them)
    )
      out[n++] = mk(s, r + 2, 0, 0, F_CASTLE);
    return n;
  }

  make(m) {
    const u = this.un,
      o = this.sp++ * U;
    if (this.sp >= MAXPLY) throw new Error('position stack full');
    u[o] = m;
    u[o + 1] = this.cas;
    u[o + 2] = this.ep;
    u[o + 3] = this.half;
    u[o + 4] = this.lo;
    u[o + 5] = this.hi;
    u[o + 6] = this.hero;
    u[o + 7] = this.kg[0] | (this.kg[1] << 8);
    const a = m & 127,
      z = (m >> 7) & 127,
      cap = (m >> 14) & 15,
      pr = (m >> 18) & 15,
      fl = (m >> 22) & 15,
      us = this.stm;
    const mover = this.b[a];
    if (this.ep >= 0) {
      this.lo ^= ZE_LO[this.ep & 7];
      this.hi ^= ZE_HI[this.ep & 7];
      this.ep = -1;
    }
    if (cap) {
      const cs = fl & F_EP ? z + (us ? 16 : -16) : z;
      if (cs === this.hero) this.setHero(-1);
      this.drop(cs);
    }
    this.shift(a, z);
    if (a === this.hero) this.setHero(z);
    if (pr) {
      this.drop(z);
      this.put(z, pr);
    }
    if (fl & F_CASTLE) {
      if ((z & 7) === 6) this.shift(z + 1, z - 1);
      else this.shift(z - 2, z + 1);
    }
    if (fl & F_DOUBLE) {
      // only a real en passant chance is noted, as strict FEN readers want it
      const e = (a + z) >> 1,
        ep1 = z - 1,
        ep2 = z + 1,
        them = P | (us ^ BLACK);
      if ((!(ep1 & 0x88) && this.b[ep1] === them) || (!(ep2 & 0x88) && this.b[ep2] === them)) {
        this.ep = e;
        this.lo ^= ZE_LO[e & 7];
        this.hi ^= ZE_HI[e & 7];
      }
    }
    const nc = this.cas & C_MASK[a] & C_MASK[z];
    if (nc !== this.cas) {
      this.lo ^= ZC_LO[this.cas] ^ ZC_LO[nc];
      this.hi ^= ZC_HI[this.cas] ^ ZC_HI[nc];
      this.cas = nc;
    }
    this.half = cap || (mover & 7) === P ? 0 : this.half + 1;
    if (us) this.full++;
    this.stm ^= BLACK;
    this.lo ^= ZS_LO;
    this.hi ^= ZS_HI;
  }

  unmake() {
    const u = this.un,
      o = --this.sp * U,
      m = u[o];
    const a = m & 127,
      z = (m >> 7) & 127,
      cap = (m >> 14) & 15,
      pr = (m >> 18) & 15,
      fl = (m >> 22) & 15;
    this.stm ^= BLACK;
    const us = this.stm;
    if (us) this.full--;
    if (fl & F_CASTLE) {
      if ((z & 7) === 6) this.shift(z - 1, z + 1);
      else this.shift(z + 1, z - 2);
    }
    if (pr) {
      this.drop(z);
      this.put(z, P | us);
    }
    this.shift(z, a);
    if (cap) this.put(fl & F_EP ? z + (us ? 16 : -16) : z, cap);
    this.cas = u[o + 1];
    this.ep = u[o + 2];
    this.half = u[o + 3];
    this.lo = u[o + 4];
    this.hi = u[o + 5];
    this.hero = u[o + 6];
    this.kg[0] = u[o + 7] & 255;
    this.kg[1] = u[o + 7] >> 8;
  }

  makeNull() {
    const u = this.un,
      o = this.sp++ * U;
    u[o] = 0;
    u[o + 2] = this.ep;
    u[o + 3] = this.half;
    u[o + 4] = this.lo;
    u[o + 5] = this.hi;
    if (this.ep >= 0) {
      this.lo ^= ZE_LO[this.ep & 7];
      this.hi ^= ZE_HI[this.ep & 7];
      this.ep = -1;
    }
    this.stm ^= BLACK;
    this.lo ^= ZS_LO;
    this.hi ^= ZS_HI;
    this.half++;
  }

  unmakeNull() {
    const u = this.un,
      o = --this.sp * U;
    this.stm ^= BLACK;
    this.ep = u[o + 2];
    this.half = u[o + 3];
    this.lo = u[o + 4];
    this.hi = u[o + 5];
  }

  // After make(): did the side that just moved leave its king hanging?
  leftInCheck() {
    const c = this.stm ^ BLACK,
      k = this.kg[c >> 3];
    return k >= 0 && this.attacked(k, this.stm);
  }

  givesCheck(m) {
    const us = this.stm,
      k = this.kg[us ? 0 : 1],
      a = m & 127,
      z = (m >> 7) & 127,
      b = this.b;
    if (k < 0) return false;
    const t = (m >> 18) & 7 || b[a] & 7,
      d = k - z + 119,
      at = ATT[d];
    if (t === P) {
      if (at & (us ? 128 : 1)) return true;
      if (a === this.hero && k === z + 16) return true;
    } else if (at & (1 << t)) {
      if (t === N || t === K) return true;
      const st = STEP[d];
      let q = z + st;
      while (q !== k && (!b[q] || q === a)) q += st;
      if (q === k) return true;
    }
    if ((m >> 22) & 15 & (F_CASTLE | F_EP)) {
      this.make(m);
      const c = this.inCheck();
      this.unmake();
      return c;
    }
    const st = STEP[k - a + 119];
    if (!st || STEP[k - z + 119] === st) return false;
    let q = a + st;
    while (q !== k && !b[q]) q += st;
    if (q !== k) return false;
    q = a - st;
    while (!(q & 0x88) && !b[q]) q -= st;
    if (q & 0x88) return false;
    const w = b[q];
    if ((w & BLACK) !== us) return false;
    return !!(ATT[k - q + 119] & (1 << (w & 7)) & 0x38);
  }

  // The legal moves of the side to move, with the rule of this game: the black king stands his ground against the hero. (chess: as in any other game of chess)
  legal(chess) {
    const buf = [],
      out = [],
      n = this.gen(buf, 0);
    const stand = !chess && this.stm === BLACK && this.heroChecks();
    for (let i = 0; i < n; i++) {
      const m = buf[i];
      if (stand && (this.b[m & 127] & 7) === K && ((m >> 7) & 127) !== this.hero) continue;
      this.make(m);
      const bad = this.leftInCheck();
      this.unmake();
      if (!bad) out.push(m);
    }
    return out;
  }

  find(txt) {
    return this.legal().find((m) => uci(m) === txt) || 0;
  }

  // standard algebraic notation of a legal move
  san(m) {
    const a = mvFrom(m),
      z = mvTo(m),
      t = this.b[a] & 7,
      cap = mvCap(m),
      fl = mvFlags(m);
    let s;
    if (fl & F_CASTLE) s = (z & 7) === 6 ? 'O-O' : 'O-O-O';
    else if (t === P) s = (cap ? sqName(a)[0] + 'x' : '') + sqName(z) + (mvPromo(m) ? '=' + CH[mvPromo(m) & 7] : '');
    else {
      const same = this.legal().filter((o) => o !== m && mvTo(o) === z && this.b[mvFrom(o)] === this.b[a]);
      let dis = '';
      if (same.length) {
        if (!same.some((o) => (mvFrom(o) & 7) === (a & 7))) dis = sqName(a)[0];
        else if (!same.some((o) => mvFrom(o) >> 4 === a >> 4)) dis = sqName(a)[1];
        else dis = sqName(a);
      }
      s = CH[t] + dis + (cap ? 'x' : '') + sqName(z);
    }
    this.make(m);
    if (this.inCheck()) s += this.legal(true).length ? '+' : '#'; // that he doesn't run from you is his pride: a chess player reads mate only where it is mate
    this.unmake();
    return s;
  }
}

export function perft(pos, d) {
  if (!d) return 1;
  const ms = pos.legal();
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) {
    pos.make(m);
    n += perft(pos, d - 1);
    pos.unmake();
  }
  return n;
}
