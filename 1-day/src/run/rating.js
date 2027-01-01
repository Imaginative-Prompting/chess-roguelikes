// Every level is a rated game. Yours starts at 1200, his is near yours, and after the last move both know it.
// The arithmetic is the real one (Elo): what you gain is what you did beyond what was expected of you.
// As in real life rapid, classical and blitz are rated separately (they are the three settings of difficulty).
import { clamp } from '../core/math.js';

export const START = 1200,
  FLOOR = 400;
const GAP = [0, -250, -150, -50],
  NEW = 10;
const TITLES = [
  [2500, 'Grandmaster'],
  [2400, 'International Master'],
  [2300, 'FIDE Master'],
  [2200, 'Candidate Master'],
];
export const titleOf = (r) => TITLES.find(([n]) => r >= n)?.[1] || '';
export const expected = (me, his) => 1 / (1 + 10 ** ((his - me) / 400));

/** the entry for the way you play now: {me, n, peak} */
export function myRating(G, kind = G.settings.get('difficulty') || 'classical') {
  return { me: START, n: 0, peak: START, ...(G.settings.get('ratings') || {})[kind], kind };
}

/** who sits on the other side in this level? -> run.rating, run.skill (0 = the balance the game was made for, -0.5 .. 1.25) */
export function pair(G, run, level) {
  const mine = myRating(G),
    wobble = Math.round(run.rng.fork('opponent' + level).range(-40, 40)),
    rated = !run.demo && !run.immortal && !run.practice,
    first = rated && !!run.first;
  if (!rated || first) {
    run.rating = null;
    run.skill = first ? -0.25 : 0;
    return null;
  } // the very first game is a friendly one: no numbers, and a little patience
  const his = Math.max(FLOOR, Math.round(mine.me + GAP[level] + wobble + (run.blindfold ? 200 : 0)));
  run.skill = clamp((mine.me + wobble - START) / 800, -0.5, 1.25);
  return (run.rating = { ...mine, his, was: mine.me, diff: 0, title: titleOf(mine.me) });
}

/** the game is over: 1, 0, or half a point each */
export function rate(G, run, score) {
  const r = run.rating;
  if (!r || r.done) return null;
  const now = myRating(G, r.kind),
    K = now.n < NEW ? 40 : 20,
    d = Math.round(K * (score - expected(now.me, r.his))) || (score === 1 ? 1 : score ? 0 : -1),
    me = Math.max(FLOOR, now.me + d),
    peak = Math.max(now.peak, me);
  Object.assign(r, {
    was: now.me,
    me,
    diff: me - now.me,
    n: now.n + 1,
    peak,
    best: me > now.peak && now.n >= NEW,
    title: titleOf(me),
    done: true,
  });
  G.settings.set('ratings', { ...(G.settings.get('ratings') || {}), [r.kind]: { me, n: now.n + 1, peak } });
  run.total = (run.total || 0) + r.diff;
  G.bus.emit('rating', { ...r, score, total: run.total });
  return r;
}
export const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '±0');
