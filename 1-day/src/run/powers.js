// ALL powers of the game. The ones for the fight are data in powers-fight.js (S2, effects in src/fight/sim/effects.js);
// the ones for the board are here, their effects in boardpowers.js + flow.js.
// Nothing explains the references. Whoever doesn't know them has a good weapon.
//   use: 'fight' | 'board'     rarity: 'common' | 'rare' | 'legend'     max: how often it can be taken     charges: uses per level
import { FIGHT_POWERS, val } from './powers-fight.js';

export const BOARD_POWERS = [
  { id: 'race', name: 'Pawn Race', text: 'As a pawn you may always go two squares.', rarity: 'common', tags: ['pawn'], max: 1 },
  {
    id: 'nightrider',
    name: 'Nightrider',
    text: 'Once per level: jump like a knight, whatever you are.',
    rarity: 'common',
    tags: ['step'],
    max: 3,
    charges: 1,
  },
  {
    id: 'illegal',
    name: 'Illegal Move',
    text: 'Once per level: step onto any square next to you. The arbiter was looking the other way.',
    rarity: 'common',
    tags: ['step'],
    max: 3,
    charges: 1,
  },
  {
    id: 'castling',
    name: 'Castling',
    text: 'Once per level: change places with any piece of your own.',
    rarity: 'rare',
    tags: ['step', 'army'],
    max: 2,
    charges: 1,
  },
  { id: 'jadoube', name: 'J’adoube', text: 'Once per level: take a move back.', rarity: 'common', tags: ['clock'], max: 2, charges: 1 },
  {
    id: 'touchmove',
    name: 'Touch-Move',
    text: 'Once per level: touch a piece next to you. It has to move.',
    rarity: 'common',
    tags: ['clock'],
    max: 2,
    charges: 1,
  },
  {
    id: 'draw',
    name: 'Draw Offer',
    text: 'Once per level: when somebody attacks you, offer him a draw. He goes back.',
    rarity: 'common',
    tags: ['guard'],
    max: 2,
    charges: 1,
  },
  {
    id: 'adjourn',
    name: 'Adjournment',
    text: 'While you fight, the game outside stands still for half a minute.',
    rarity: 'common',
    tags: ['clock'],
    max: 1,
  },
  {
    id: 'device',
    name: 'Small Device',
    text: 'It fits in a pocket. It buzzes when you are about to make a strong move.',
    rarity: 'common',
    tags: ['sight'],
    max: 1,
  },
  { id: 'prep', name: 'Home Preparation', text: 'Before you move, you see their answer.', rarity: 'rare', tags: ['sight'], max: 1 },
  {
    id: 'fortress',
    name: 'Fortress',
    text: 'Where two of your own cover you, nobody attacks you.',
    rarity: 'rare',
    tags: ['guard', 'army'],
    max: 1,
  },
  {
    id: 'intermezzo',
    name: 'Intermezzo',
    text: 'Win a fight within twenty seconds, and you move again before they do.',
    rarity: 'rare',
    tags: ['clock', 'strike'],
    max: 1,
  },
  {
    id: 'simul',
    name: 'Simultaneous Display',
    text: 'Every third time you move, your army moves as well.',
    rarity: 'rare',
    tags: ['army', 'clock'],
    max: 1,
  },
  {
    id: 'underpromotion',
    name: 'Underpromotion',
    text: 'Become a piece, and take a power as well.',
    rarity: 'legend',
    tags: ['sacrifice'],
    max: 1,
  },
  { id: 'odds', name: 'Knight Odds', text: 'You begin every level as a knight.', rarity: 'legend', tags: ['step'], max: 1 },
].map((p) => ({ use: 'board', verb: 'board', ...p }));

export const POWERS = [...FIGHT_POWERS, ...BOARD_POWERS];
export const byId = Object.fromEntries(POWERS.map((p) => [p.id, p]));
/** The numbers of a card, for the copy you would take now: have = how many you carry. -> [{t: 'words '}, {n: '10', was: '7'}, {t: ' more words'}] or null. was: what you have now (only when it changes) */
export function numbers(id, have = 0, run = null) {
  const p = byId[id],
    n = Math.min(have + 1, p?.max || 1),
    s = typeof p?.num === 'function' ? p.num(n) : p?.num;
  if (!s) return null;
  return s
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((x) => {
      if (x[0] !== '{') return { t: x };
      const k = x.slice(1, -1),
        now = String(val(id, k, n, run)),
        was = have > 0 && n > have ? String(val(id, k, have, run)) : null;
      return was && was !== now ? { n: now, was } : { n: now };
    });
}
const WEIGHT = { common: 10, rare: 4.5, legend: 1.4 };
// Every family lies on the table about equally often: a quarter of all ordinary cards are Strike, and whatever one did, every second run ended as an Attacker (round 8, notes/s3/families2.py)
const FAMILY = { strike: 0.85, special: 1.2, dash: 1, guard: 1, life: 1.2, army: 1, time: 1.1, board: 0.95 };

// three to choose from: at least two for the fight; what goes with your build comes a little more often, what goes with the beaten one much more often;
// legends that need two other things only when you carry both
export const FOE_POWERS = FIGHT_POWERS.filter((p) => p.foe);
/** what a beaten piece leaves behind: its own sort of cards. So it matters whom you go for. The queen has nothing common */
export const LEAVES = { p: ['army', 'heal'], n: ['dash', 'clock'], b: ['line', 'special', 'poison'], r: ['guard', 'blast'], q: [] };
export function offer(run, rng, n = 3, { his = null, kind = null, noble = kind === 'q', not = [] } = {}) {
  // noble: nothing common (a queen, a king). not: these lay on the table before
  const have = run.powers,
    out = [];
  const pool = POWERS.filter(
    (p) =>
      !not.includes(p.id) &&
      (have[p.id] || 0) < (p.max || 1) &&
      (!p.needs || p.needs.every((t) => run.tags[t])) &&
      !(p.id === 'odds' && run.level >= 3),
  );
  if (noble) {
    const r = pool.filter((p) => p.rarity !== 'common');
    if (r.length >= n) pool.splice(0, pool.length, ...r);
  }
  const mine = {};
  for (const id in have) {
    const v = byId[id]?.verb;
    if (v) mine[v] = (mine[v] || 0) + have[id];
  } // what you have begun comes a little more often
  const own = LEAVES[kind] || [],
    w = (q) =>
      WEIGHT[q.rarity] *
      (FAMILY[q.verb] || 1) *
      (1 + 0.18 * Math.min(4, mine[q.verb] || 0)) *
      (1 + 0.55 * q.tags.filter((t) => run.tags[t]).length) *
      (q.needs ? 3.5 : 1) *
      (q.use === 'board' ? 0.8 : 1) *
      (q.tags.some((t) => own.includes(t)) ? 4 : 1);
  if (his && byId[his] && (have[his] || 0) < (byId[his].max || 1)) {
    out.push({ ...byId[his], from: 'enemy' });
    const i = pool.findIndex((p) => p.id === his);
    if (i >= 0) pool.splice(i, 1);
  }
  while (out.length < n && pool.length) {
    let list = pool;
    const boards = out.filter((p) => p.use === 'board').length;
    if (boards >= 1) list = pool.filter((p) => p.use !== 'board');
    if (!list.length) list = pool;
    const p = rng.weighted(list, w);
    out.push(p);
    pool.splice(pool.indexOf(p), 1);
  }
  return rng.shuffle(out);
}
