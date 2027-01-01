// HE HAS READ YOUR LAST GAME. At the end of a run it is written down how you played. In the next one somebody sits on the other side, in one of the levels, who has studied it:
// he has chosen his manner (manners.js) because of yours, says why, and his people know from the first fight to which side you dodge.
//   settings.studied = {manner, why, habit}      run.studied = the same for this run, + level      lv.why = what the title says instead of the usual line
import { MANNERS } from './manners.js';

// c = what the chronicler saw (ui/chronicle.js): n fights, first = how often you struck first, holds, forms, clean ...      r = the run
const READS = [
  [(c) => c.n >= 4 && c.first / c.n >= 0.65 && (60 * c.first) / c.n, 'wall', 'You always strike first. So he waits.'],
  [(c) => c.n >= 4 && c.first / c.n <= 0.35 && 60 * (1 - c.first / c.n), 'hunter', 'You always wait for them. He will not.'],
  [(c) => c.forms?.size >= 2 && 34 + 9 * c.forms.size, 'gambler', 'You take every body you can get. He has some for you.'],
  [(c, r) => (r.lost || 0) >= 12 && 40 + Math.min(20, r.lost - 12), 'grabber', 'You leave your army alone. He has seen that.'],
  [(c) => c.n >= 4 && c.clean / c.n >= 0.4 && 38 + (40 * c.clean) / c.n, 'clockwork', 'You make few mistakes. He makes none.'],
];

/** a run is over: what would somebody write down about you? */
export function study(G, run) {
  const c = G.ui?.book?.c;
  if (!c || c.n < 3) return;
  let best = null,
    bs = 0;
  for (const [fits, manner, why] of READS) {
    const v = (+fits(c, run) || 0) * (0.85 + 0.3 * Math.random());
    if (v > bs) {
      bs = v;
      best = { manner, why };
    }
  }
  G.settings.set('studied', { ...(best || G.settings.get('studied') || {}), habit: run.habit?.n >= 6 ? { ...run.habit } : null });
}

/** a new run: has somebody read it? In which level does he sit? Not before the third game, and not every time */
export function reader(G, run) {
  const s = G.settings.get('studied'),
    st = G.settings.get('stats') || {};
  if (!s?.manner || !MANNERS[s.manner] || run.first || (st.wins || 0) + (st.losses || 0) < 2) return null;
  const rng = run.rng.fork('studied');
  if (!G.query.has('studied') && rng() > 0.7) return null;
  return { ...s, level: rng() < 0.6 ? 1 : 2 };
}
