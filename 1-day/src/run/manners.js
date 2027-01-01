// THE MANNER OF BLACK. Nobody plays like the one before: in every level somebody else sits on the other side of the table, with a manner of his own. You know it from the first second,
// and it is true: what it does to the way he moves stands in src/chess/game.js. In the very first game of all he has none, and in a great game he plays what was played.
export const MANNERS = {
  hunter: {
    name: 'The hunter',
    icon: 'hunter',
    line: 'He comes for you.',
    tip: 'All his pieces look for a way to your square. At the end his king stands alone.',
  },
  wall: {
    name: 'The wall',
    icon: 'wall',
    line: 'He stays at home.',
    tip: 'Hardly anybody stops you on the way. But around their king they all cover each other.',
  },
  grabber: {
    name: 'The grabber',
    icon: 'grabber',
    line: 'He takes whatever he can get.',
    tip: 'He would rather have your army than you. With every move fewer of them are left to help you.',
  },
  gambler: {
    name: 'The gambler',
    icon: 'gambler',
    line: 'He gives pieces away. Ask yourself why.',
    tip: 'He puts pieces where your army can take them, and opens a line behind them.',
  },
  clockwork: {
    name: 'The clockwork',
    icon: 'clockwork',
    line: 'He does not make mistakes.',
    tip: 'He always finds the best move. But he is easy to read: before you move, you see his answer.',
  },
};
/** three of them for the three levels of a run. Whoever has read your last game sits where he wants to (studied.js) */
export function manners(run) {
  const s = run.studied,
    L = run.rng.fork('manner').shuffle(Object.keys(MANNERS).filter((k) => k !== s?.manner)),
    out = {};
  for (const n of [1, 2, 3]) out[n] = s?.level === n ? s.manner : L.pop();
  return out;
}
