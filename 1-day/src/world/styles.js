// What stands in the rooms. Each style is a place out of the world of chess. Nothing explains them.
import { PLACES } from './places.js';
import { PLACES2 } from './places2.js';
import { PLACES3 } from './places3.js';
import { PLACES4 } from './places4.js';

export const STYLES = {
  ...PLACES,
  ...PLACES2,
  ...PLACES3,
  ...PLACES4,
};
// who is met where. The first ones are his own places
const HOME = {
    p: ['kitchen', 'box', 'garden', 'cafe', 'workshop', 'match', 'clockwork', 'hall'],
    n: ['stable', 'garden', 'workshop', 'machine', 'opera', 'box', 'hall'],
    b: ['chapel', 'library', 'garden', 'kitchen', 'match', 'opera', 'hall'],
    r: ['clockwork', 'prison', 'machine', 'box', 'hall', 'match', 'workshop'],
    q: ['opera', 'machine', 'garden', 'cafe', 'chapel', 'match', 'library'],
  },
  THRONES = ['ruin', 'castle', 'palace'];
let seen = [];
export const forgetStyles = () => {
  seen = [];
};
/** the enemy's own places first, and never one that was there a short while ago */
export function pickStyle({ boss, rng, kind, level = 1 }) {
  if (boss) return STYLES[THRONES[level - 1]];
  const all = HOME[(kind || 'p').toLowerCase()] || HOME.p,
    w = all.map((id, i) => ({ id, w: (all.length - i + 1) * (seen.includes(id) ? (seen[seen.length - 1] === id ? 0 : 0.05) : 1) }));
  let t = rng() * w.reduce((a, b) => a + b.w, 0),
    id = all[0];
  for (const o of w) {
    t -= o.w;
    if (t <= 0) {
      id = o.id;
      break;
    }
  }
  seen.push(id);
  if (seen.length > 6) seen.shift();
  return STYLES[id];
}
