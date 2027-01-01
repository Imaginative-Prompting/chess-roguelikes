// The one who has your scarf. Whoever ends a run keeps the scarf and the best power of the pawn he has beaten. In the next run a piece of his kind stands on the
// board and wears it, and what was yours he uses against you. Beat him (or let your army do it) and everything he and those before him took comes back.
//   settings.nemesis = {kind, level, loot: [ids, at most three], wins}      run.thief = the same for this run, + done      handle.nemesis on the board
import { byId } from './powers.js';
import { SQ } from '../core/math.js';

const WORTH = { common: 1, rare: 2, legend: 3 };

/** a run is lost. What does he take? The best you had, first of all something he can use himself */
export function rob(G, run) {
  if (!run.killedBy) return null;
  const old = run.thief && !run.thief.done ? run.thief : null,
    had = old?.loot || [];
  const v = (p) => (WORTH[p.rarity] || 1) + 0.4 * p.n + (p.foe ? 1.3 : 0) + 0.2 * (p.tags || []).filter((t) => run.tags[t] > 1).length,
    best =
      run
        .list()
        .filter((p) => p.name && !had.includes(p.id))
        .sort((a, b) => v(b) - v(a))[0]?.id || null;
  const same = old && old.kind === run.killedBy && run.thief.met,
    t = { kind: run.killedBy, level: run.level, loot: [...had, ...(best ? [best] : [])].slice(-3), wins: (old?.wins || 0) + 1 };
  G.settings.set('nemesis', t);
  return (run.robbed = { ...t, power: best, again: !!same });
}

/** he takes his place among them. sq: where he stood when the game was adjourned or before a move was taken back */
export function place(F, n, sq = null) {
  const { G, run } = F,
    P = G.pieces,
    t = run.thief;
  P.set.thief = null;
  for (const p of P.map.values()) p.nemesis = null;
  if (!t || t.done) return null;
  let h = sq != null ? P.at(sq) : null;
  if (sq != null && (!h || h.side !== 'b')) return null;
  if (!h) {
    if (t.kind === 'k' && t.level !== n) return null;
    const me = P.hero,
      far = (p) => Math.max(Math.abs(p.x - me.x), Math.abs(p.z - me.z)) / SQ,
      all = [...P.map.values()].filter((p) => p.side === 'b' && p.kind === t.kind),
      L = all.filter((p) => far(p) > 1.5);
    if (!all.length) return null;
    h = run.rng.fork('thief' + n).weighted(L.length ? L : all, (p) => 1 / far(p)); // not next to you, but on your way
  }
  h.nemesis = { loot: [...t.loot], wins: t.wins };
  const use = t.kind === 'k' ? [] : t.loot.filter((id) => byId[id]?.foe);
  if (use.length) h.carry = use[use.length - 1];
  h.more = use.slice(0, -1);
  P.set.thief = h;
  if (sq == null) G.bus.emit('nemesis:seen', { sq: h.sq, kind: h.kind, loot: t.loot, wins: t.wins });
  return h;
}

/** he has fallen. by: 'hero' or the kind of our piece that took him */
export function giveBack(F, by = 'hero') {
  const { G, run } = F,
    t = run.thief;
  if (!t || t.done) return;
  t.done = true;
  G.settings.set('nemesis', null);
  G.pieces.set.thief = null;
  const back = t.loot.filter((id) => byId[id] && (run.powers[id] || 0) < (byId[id].max || 1));
  for (const id of back) run.gain(id);
  G.bus.emit('nemesis:beaten', { loot: back, by, kind: t.kind, wins: t.wins });
  return back;
}
