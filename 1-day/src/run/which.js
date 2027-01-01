// WHICH ONE ARE YOU? (notes/WHICH.md) Any pawn could be the one. At the beginning of a level you choose whose neck the scarf goes round: a quiet way at the edge, or the thick of it.
// Pure chess here: who comes into question, what waits on his way. The ceremony is in flow.js (`which`), the pointing in board.js (`pick`).
import { P, BLACK } from '../chess/rules.js';
import { to64, to88 } from '../chess/game.js';

const KIND = ' pnbrqk';

/** what waits for the pawn on this square (0..63): {sq, steps to the last row, way: [squares ahead], foes: [{sq, kind}] who cover or block it, or stand where he could strike, ours: [{sq, kind}] who help there, free: nobody in front, route} */
export function wayOf(game, sq) {
  const p = game.pos,
    z = to88(sq),
    way = [],
    foes = new Map(),
    ours = new Map(),
    me = p.hero;
  for (let s = z + 16; s < 128; s += 16) way.push(s);
  const add = (M, s) => {
    if (s !== z && (p.b[s] & 7) !== 6) M.set(s, KIND[p.b[s] & 7]);
  };
  way.forEach((s, i) => {
    for (const a of p.attackers(s, BLACK)) add(foes, a);
    if (p.b[s] & BLACK) add(foes, s);
    if (i < 3) for (const a of p.attackers(s, 0)) add(ours, a);
    for (const d of [15, 17]) {
      const q = s - 16 + d;
      if (!(q & 0x88) && p.b[q] & BLACK) add(foes, q);
    }
  });
  p.setHero(z);
  const route = game.route(z, 'p');
  p.setHero(me);
  const list = (M) => [...M].map(([s, kind]) => ({ sq: to64(s), kind }));
  return { sq, steps: way.length, way: way.map(to64), foes: list(foes), ours: list(ours), free: !way.some((s) => p.b[s]), route };
}

/** Who comes into question? The one with the best story (lv.hero) and up to two others whose way is a different one. The quietest first */
export function candidates(game, best) {
  const p = game.pos,
    r0 = best >> 3,
    L = [];
  for (let s = 0; s < 120; s++)
    if (!(s & 0x88) && p.b[s] === P) {
      const r = s >> 4;
      if (r > Math.max(4, r0) || r > r0 + 1) continue;
      const w = wayOf(game, to64(s));
      if (w.sq !== best) {
        const front = p.b[s + 16];
        if (w.route > 30 || (front && !(front & BLACK)) || w.steps + (r0 - r) < 2) continue;
      }
      L.push(w);
    }
  const mine = L.find((w) => w.sq === best);
  if (!mine) return [];
  const out = [mine];
  const diff = (w) => Math.min(...out.map((o) => Math.abs((o.sq & 7) - (w.sq & 7)) * 0.8 + Math.abs(o.foes.length - w.foes.length)));
  while (out.length < 3) {
    const x = L.filter((w) => !out.includes(w))
      .map((w) => [w, diff(w)])
      .filter((q) => q[1] >= 2)
      .sort((a, b) => b[1] - a[1])[0];
    if (!x) break;
    out.push(x[0]);
  }
  return out.sort((a, b) => a.foes.length - b.foes.length || b.sq - a.sq);
}
