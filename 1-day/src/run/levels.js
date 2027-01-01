// The three levels. Which position and which pawn: src/chess/levels.js (S5).
import { pickLevel as pick, CURATED, PHASES } from '../chess/levels.js';
import { GREATS, pickGreat, unseen } from './greats.js';

export const LEVELS = [
  null,
  { n: 1, set: 'endgame', title: 'Endgame', numeral: 'I', wear: 1 },
  { n: 2, set: 'middlegame', title: 'Middlegame', numeral: 'II', wear: 0.5 },
  { n: 3, set: 'opening', title: 'Opening', numeral: 'III', wear: 0 },
];
let data = null;
const played = new Set();
export async function loadPositions() {
  if (!data) data = await (await fetch('./positions.json')).json();
  return data;
}
// the names of the openings as the arbiter writes them: like everything else here, and people with the accents they were born with
const SPELL = {
  Defense: 'Defence',
  Center: 'Centre',
  Gruenfeld: 'Grünfeld',
  Saemisch: 'Sämisch',
  Reti: 'Réti',
  Szabo: 'Szabó',
  Maroczy: 'Maróczy',
  Kadas: 'Kádas',
  Szen: 'Szén',
};
// The very first game: a pawn to the left with a knight behind you, a rook right in front with a rook behind you. Two fights to choose from, and somebody helps in both (notes/tests/first-game.mjs)
const FIRST = [18, 27];
// The demo begins in one of these: the pawn can take a piece at once (a rook, a bishop, a knight), and after that there is a way to go. Whoever only looks for a minute shall have seen a fight
const SHOW = [
  [18, 27],
  [86, 33],
  [50, 19],
  [74, 28],
  [10, 19],
];
/** want: a kind of piece that has to be on their side (somebody there has your scarf). first: the very first game. top: only the best stories (the demo).
    loose: only for practice, nobody remembers that it was there. great: {id} this famous game, {seen: ids} now and then one, more often as long as there are some you haven't been in */
export async function pickLevel(n, rng, { want = null, first = false, top = 0, great = null, loose = false } = {}) {
  const g = great && (GREATS[great.id] || (rng() < (unseen(n, great.seen).length ? 0.34 : 0.12) && pickGreat(n, rng, great.seen, want)));
  if (g)
    return {
      fen: g.fen,
      hero: g.hero,
      next: g.next,
      opening: g.opening,
      game: null,
      move: g.move,
      phase: PHASES[n],
      index: -1,
      great: { id: g.id, name: g.name, who: g.who, where: g.where, sheet: g.sheet },
    };
  const all = await loadPositions(),
    ph = PHASES[n],
    one = ([i, hero]) => {
      const d = all[ph][i];
      return { fen: d.fen, hero, next: d.next, opening: d.opening, game: d.game, move: d.move, phase: ph, index: i };
    };
  let l;
  if (first && n === 1) l = one(FIRST);
  else if (top) {
    const L = n === 1 ? SHOW : CURATED[ph].slice(0, top);
    for (let i = 0; i < 30; i++) {
      l = one(L[Math.floor(rng() * L.length)]);
      if (!played.has(l.game)) break;
    }
  } else
    for (let i = 0; i < 60; i++) {
      l = pick(all, n, rng, loose ? null : played);
      if (!want || l.fen.split(' ')[0].includes(want)) break;
    }
  if (!loose) played.add(l.game);
  return {
    ...l,
    opening: (l.opening || '')
      .replace(/\s*#\d+/g, '')
      .replace(/'/g, '’')
      .replace(/\w+/g, (w) => SPELL[w] || w),
  };
}
