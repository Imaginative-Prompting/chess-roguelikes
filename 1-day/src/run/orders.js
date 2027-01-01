// THE ARMY LISTENS (why and how: notes/ORDERS.md). On your turn you move, or one of yours does: point at him and ask.
// He goes wherever it isn't nonsense, and says so if it is. And whoever could help YOU right now raises his hand.
// Pure chess: no pictures, no sound. The engine's own thread does the thinking.
import { P, K, BLACK, SEE_VAL, F_CASTLE, uci, mvFrom, mvTo, mvCap, mvFlags } from '../chess/rules.js';
import { to64, to88 } from '../chess/game.js';

const KIND = ' pnbrqk',
  COST = 0.2; // how much of the chance to win he gives away for you, and no more
const chance = (cp) => 2 / (1 + Math.exp(-0.0037 * Math.max(-3000, Math.min(3000, cp)))) - 1;
const others = (p, s, side) => p.attackers(s, side).filter((a) => a !== s && a !== p.hero && a !== p.locked && !p.tied(a, s)); // (whoever is pinned to his king covers nothing)

/** every move of the army that may be asked for at all, and those that would be mate: the game is yours to finish */
function choices(game, from = null) {
  const p = game.pos,
    no = new Set(game.avoid('w').skip),
    ok = [],
    mate = [];
  for (const m of p.legal()) {
    const a = mvFrom(m);
    if (a === p.hero || (from !== null && a !== from)) continue;
    if (!no.has(uci(m))) ok.push(m);
    else {
      p.make(m);
      if (p.inCheck() && !p.legal().length) mate.push(m);
      p.unmake();
    }
  }
  return { ok, mate };
}
const from64s = (u, i) => u.charCodeAt(i) - 97 + (u.charCodeAt(i + 1) - 49) * 8;
/** what each of them costs, measured against the best the army could do instead */
async function weigh(game, list, ms) {
  const p = game.pos,
    fen = p.fen(),
    best = game.judged?.fen === fen ? game.judged.armyBest : null,
    only = list.map(uci);
  if (best && !only.includes(best)) only.push(best);
  if (!only.length) return null;
  const r = await game.engine.think(fen, { ms, hero: p.hero, heroBonus: 0, only, all: true, history: game.history.slice(0, -1) });
  if (game.fen() !== fen || game.fight || !r.list.length) return null;
  const top = r.list[0].score,
    out = new Map();
  out.best = r.list[0].move;
  for (const x of r.list) out.set(x.move, { loss: top - x.score, cost: chance(top) - chance(x.score), score: x.score });
  return out;
}
/** would they simply take him there? by whom */
function taken(p, m) {
  const z = mvTo(m),
    me = SEE_VAL[p.b[mvFrom(m)] & 7],
    won = SEE_VAL[mvCap(m) & 7] || 0;
  p.make(m);
  const L = p.attackers(z, BLACK).sort((a, b) => SEE_VAL[p.b[a] & 7] - SEE_VAL[p.b[b] & 7]),
    cover = others(p, z, 0).length + (p.hero >= 0 && p.hits(p.hero, z) ? 1 : 0);
  p.unmake();
  if (!L.length) return null;
  const by = SEE_VAL[p.b[L[0]] & 7];
  return me - won > (cover ? by : 0) + 40 ? { kind: KIND[p.b[L[0]] & 7], sq: to64(L[0]) } : null;
}

/** You have taken one of yours by the hand: where does he go, if you ask? Map: square -> {to, uci, kind, victim, loss, ok, no, by, best, helps: [your squares he would cover]}
 *  no  'yours' it would be mate    'lost' they would take him there (by: who)    'better' he has something much better to do himself (best: where)    'urgent' somebody else has (best: who)    'bad' anything else */
export async function asks(game, sq, moves = game.heroMoves(), ms = 130) {
  const p = game.pos,
    from = to88(sq),
    { ok, mate } = choices(game, from),
    kind = KIND[p.b[from] & 7],
    W = await weigh(game, ok, ms),
    out = new Map();
  if (!W) return ok.length || mate.length ? null : out;
  const rec = (m, o) => {
    const z = mvTo(m),
      at = to64(z);
    if (out.has(at) && out.get(at).loss <= o.loss) return;
    out.set(at, {
      from: sq,
      to: at,
      uci: uci(m),
      kind,
      victim: mvCap(m) ? KIND[mvCap(m) & 7] : null,
      castle: !!(mvFlags(m) & F_CASTLE),
      helps: [],
      by: null,
      best: null,
      ...o,
    });
  };
  const top = W.best,
    bf = from64s(top, 0),
    bt = from64s(top, 2),
    other = bf !== sq;
  for (const m of ok) {
    const w = W.get(uci(m));
    if (!w) continue;
    const good = w.cost <= COST || w.loss <= 60,
      by = good ? null : taken(p, m);
    let helps = [];
    if (good) {
      p.make(m);
      helps = [game.heroSq, ...moves.map((x) => x.to)].filter(
        (s, i, L) => L.indexOf(s) === i && s !== to64(mvTo(m)) && p.hits(mvTo(m), to88(s)),
      );
      p.unmake();
    }
    rec(m, {
      loss: w.loss,
      ok: good,
      no: good ? null : by ? 'lost' : bf === game.heroSq ? 'bad' : other ? 'urgent' : 'better',
      by,
      best: good || by ? null : other ? bf : bt,
      helps,
    });
  }
  for (const m of mate) rec(m, { loss: 0, ok: false, no: 'yours' });
  return out;
}

/** Who could help you now? At most `max`, everybody once, the best first: {from, to, uci, kind, victim, why, at, who, loss}
 *  why  'cover' he covers the square `at` you want to go to    'open' he takes, blocks or pins somebody who guards it (who: {sq, took, pin})    'free' he clears your way    'here' he helps you where you stand */
export async function ideas(game, moves = game.heroMoves(), { max = 2, ms = 130 } = {}) {
  const p = game.pos,
    h = p.hero;
  if (p.stm || game.fight || game.kingStands || game.tale || p.inCheck() || h < 0) return [];
  const pawn = (p.b[h] & 7) === P,
    J = game.judged?.moves,
    score = (m) => {
      for (const [u, x] of J || []) if (u.startsWith(m.uci)) return x.score;
      return 0;
    };
  // which of my squares are we talking about: a pawn's few, or the three best of anybody else. And only where somebody waits for me
  const mine = moves
      .filter((m) => !m.boss && m.kind !== 'power')
      .sort((a, b) => score(b) - score(a))
      .slice(0, pawn ? 4 : 3)
      .filter((m) => m.victim || m.threats.length),
    front = pawn && h < 96 ? h + 16 : -1;
  const T = mine.map((m) => {
      const s = to88(m.to),
        foes = others(p, s, BLACK);
      return { m, s, foes, ours: others(p, s, 0).length };
    }),
    danger = others(p, h, BLACK),
    cover = others(p, h, 0).length,
    shut = front >= 0 && p.b[front] ? (p.b[front] & BLACK ? 2 : 1) : 0;
  if (!T.length && !danger.length && shut !== 1) return [];
  const L = [];
  for (const m of choices(game).ok) {
    const a = mvFrom(m),
      z = mvTo(m);
    if (z === front || (p.b[a] & 7) === K || moves.some((x) => to88(x.to) === z)) continue;
    let v = 0,
      why = null,
      at = null,
      who = null;
    const put = (n, w, s, f) => {
      if (n > v) {
        v = n;
        why = w;
        at = to64(s);
        who = f ?? null;
      }
    };
    p.make(m);
    const near = p.attackers(z, BLACK).length;
    for (const t of T) {
      const ours = others(p, t.s, 0).length - t.ours,
        gone = t.foes.find((f) => !others(p, t.s, BLACK).includes(f));
      if (gone !== undefined)
        put(t.m.victim ? 78 : 66, 'open', t.s, { sq: to64(gone), took: gone === z, pin: gone !== z && p.hits(gone, t.s) });
      if (ours > 0) put((t.m.victim ? 64 : 46) / (1 + t.ours * 0.6), 'cover', t.s);
    }
    if (danger.length) {
      const gone = danger.find((f) => !others(p, h, BLACK).includes(f)),
        more = others(p, h, 0).length - cover;
      if (gone !== undefined) put(88, 'here', h, { sq: to64(gone), took: gone === z, pin: gone !== z && p.hits(gone, h) });
      else if (more > 0) put(60 / (1 + cover * 0.8), 'here', h);
    }
    if (shut === 1 && a === front) put(70, 'free', front);
    p.unmake();
    if (v) L.push({ m, v: v - near * 5, why, at, who });
  }
  if (!L.length) return [];
  L.sort((a, b) => b.v - a.v);
  const W = await weigh(
    game,
    L.slice(0, 12).map((x) => x.m),
    ms,
  );
  if (!W) return [];
  const seen = new Set(),
    out = [];
  for (const x of L.slice(0, 12)
    .map((q) => ({ ...q, w: W.get(uci(q.m)) }))
    .filter((q) => q.w && (q.w.cost <= COST * 0.8 || q.w.loss <= 50))
    .sort((a, b) => b.v - b.w.cost * 160 - (a.v - a.w.cost * 160))) {
    const from = to64(mvFrom(x.m));
    if (seen.has(from) || out.length >= max) continue;
    seen.add(from);
    const who = x.who && { ...x.who, kind: x.who.took ? KIND[mvCap(x.m) & 7] : KIND[p.b[to88(x.who.sq)] & 7] };
    out.push({
      from,
      to: to64(mvTo(x.m)),
      uci: uci(x.m),
      kind: KIND[p.b[mvFrom(x.m)] & 7],
      victim: mvCap(x.m) ? KIND[mvCap(x.m) & 7] : null,
      why: x.why,
      at: x.at,
      who,
      loss: x.w.loss,
    });
  }
  return out;
}
