// Nobody but you decides this game: their pieces never mate our king, and ours never mate theirs. A chess player sees at once that somebody could have,
// so somebody has to say why he didn't.
import { mvFrom, uci } from '../chess/rules.js';

/** the mate that whoever is to move will not play (as UCI), or null. Your own moves and blows at you don't count */
export function mateLeft(game) {
  const p = game.pos;
  if (!p || p.hero < 0 || game.fight || game.kingStands) return null;
  const ours = p.stm === 0;
  for (const m of p.legal()) {
    if (ours ? mvFrom(m) === p.hero : game.strikes(m)) continue;
    p.make(m);
    const dead = p.inCheck() && !p.legal().length;
    p.unmake();
    if (dead) return uci(m);
  }
  return null;
}
