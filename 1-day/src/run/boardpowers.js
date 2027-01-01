// What the board powers do. Most of them simply add squares you can go to: teal instead of gold. No modes, no extra keys.
import { byId } from './powers.js';
import { countOf, stepOf } from './style.js';

/** how often each of these powers can be used in a level */
export function usesOf(powers) {
  const C = {},
    more = stepOf(countOf(powers).board || 0);
  for (const id in powers) if (byId[id]?.charges) C[id] = byId[id].charges * powers[id] + more;
  return C;
}
/** a new level: all of them are fresh */
export function chargesFor(run) {
  run.charges = usesOf(run.powers);
}

const KNIGHT = [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ],
  RING = [
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, -1],
    [-1, 0],
    [-1, 1],
  ];
const step = (sq, d) => {
  const f = (sq & 7) + d[0],
    r = (sq >> 3) + d[1];
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : r * 8 + f;
};

// extra targets: [{to, kind:'power', power, swap, touch, victim, threats, support, theirs}]
export function powerMoves(run, game, normal) {
  if (game.kingStands || game.inCheck) return [];
  const hs = game.heroSq,
    taken = new Set(normal.map((m) => m.to)),
    out = [];
  const add = (to, power, extra = {}) => {
    if (to === null || taken.has(to)) return;
    const p = game.at(to);
    if (p && p.kind === 'k') return;
    if (!extra.touch && !game.canSpecial(to, !!extra.swap)) return;
    taken.add(to);
    const s = game.support(to);
    out.push({
      from: hs,
      to,
      kind: 'power',
      power,
      victim: p && p.side === 'b' && !extra.touch ? p.kind : null,
      threats: p && p.side === 'b' ? [] : s.theirs.map((x) => x.from),
      support: s.ours,
      theirs: s.theirs,
      ...extra,
    });
  };
  const has = (id) => run.has(id) && (run.charges[id] ?? 1) > 0;
  if (run.has('race') && run.form === 'p') {
    const a = step(hs, [0, 1]),
      b = step(hs, [0, 2]);
    if (a !== null && b !== null && !game.at(a) && !game.at(b) && b >> 3 < 7) add(b, 'race');
  }
  if (has('touchmove'))
    for (const d of RING) {
      const t = step(hs, d),
        p = t !== null && game.at(t);
      if (p && p.side === 'b' && p.kind !== 'k' && !taken.has(t)) add(t, 'touchmove', { touch: true });
    }
  if (has('nightrider') && run.form !== 'n') for (const d of KNIGHT) add(step(hs, d), 'nightrider');
  if (has('illegal') && run.form !== 'q') for (const d of RING) add(step(hs, d), 'illegal');
  if (has('castling'))
    for (const p of game.pieces()) if (p.side === 'w' && !p.hero && p.kind !== 'k') add(p.sq, 'castling', { swap: true });
  return out;
}
