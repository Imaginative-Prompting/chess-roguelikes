// STYLE (S3, hour 9½). Every power belongs to one family: what it is about (its `verb`). Three of one family, copies count, and you have a style, as every chess player has one:
// one rule that you feel at once. With five it is stronger. Every family with three gives its rule; the biggest one is what they call you.
// The rules themselves: fight/sim/effects.js `style_<verb>` (they come by themselves with the powers), board: boardpowers.js chargesFor.
//   families(powers) -> [{verb, id, name, n, step 0|1|2, next (cards still missing until the next step, 0 = nothing more to come), text (the rule now), then (the rule of the next step), col}]  biggest first
//   styleOf(powers)  -> the first of them with a step, or null        bus 'run:style' {verb, id, name, step, n, text, main, first}: a step is reached (run.js)
import { byId } from './powers.js';

export const STEPS = [3, 5];
export const STYLES = {
  strike: {
    id: 'attacker',
    name: 'Attacker',
    col: 0xff6a3a,
    rule: [
      'The last blow of a chain flies on as a blade, right through the room.',
      'The last blow of a chain sends three blades through the room.',
    ],
  },
  special: {
    id: 'tactician',
    name: 'Tactician',
    col: 0x58bcff,
    rule: [
      'A special that hits makes the next one ready at once.',
      'A special that hits makes the next one ready at once, and each hits 25% harder than the one before.',
    ],
  },
  dash: {
    id: 'swindler',
    name: 'Swindler',
    col: 0xffe04a,
    rule: ['The first strike after a dash hits 50% harder.', 'The first strike after a dash hits twice as hard.'],
  },
  guard: {
    id: 'defender',
    name: 'Defender',
    col: 0x3a62d8,
    rule: ['Blows no longer stop you, and you take 15% less.', 'Blows no longer stop you, and you take 30% less.'],
  },
  life: {
    id: 'gambiteer',
    name: 'Gambiteer',
    col: 0xf07aa6,
    rule: ['Win a fight, and you get back a third of what it cost you.', 'Win a fight, and you get back two thirds of what it cost you.'],
  },
  army: {
    id: 'strategist',
    name: 'Strategist',
    col: 0xc98a45,
    rule: [
      'In every fight a knight of yours stands ready, wherever you are.',
      'In every fight a knight and a rook of yours stand ready, wherever you are.',
    ],
  },
  time: {
    id: 'blitz',
    name: 'Blitz player',
    col: 0x6df5e4,
    rule: ['Your brilliant move charges by itself: full in 30 seconds.', 'Your brilliant move charges by itself: full in 15 seconds.'],
  },
  board: {
    id: 'theoretician',
    name: 'Theoretician',
    col: 0xefe6d2,
    rule: ['What works once per level on the board works once more.', 'What works once per level on the board works twice more.'],
  },
};
export const stepOf = (n) => (n >= STEPS[1] ? 2 : n >= STEPS[0] ? 1 : 0);
/** how many cards of each family: powers = {id: n} or a list of ids / {id, n|level} */
export function countOf(powers) {
  const C = {},
    add = (id, n) => {
      const v = byId[id]?.verb;
      if (v && STYLES[v]) C[v] = (C[v] || 0) + n;
    };
  if (Array.isArray(powers)) for (const p of powers) typeof p === 'string' ? add(p, 1) : add(p.id, p.n || p.level || 1);
  else for (const id in powers || {}) add(id, +powers[id] || 0);
  return C;
}
export function families(powers) {
  return Object.entries(countOf(powers))
    .filter(([, n]) => n > 0)
    .map(([verb, n], i) => {
      const S = STYLES[verb],
        step = stepOf(n);
      return {
        verb,
        id: S.id,
        name: S.name,
        col: S.col,
        n,
        step,
        next: step < 2 ? STEPS[step] - n : 0,
        text: step ? S.rule[step - 1] : '',
        then: step < 2 ? S.rule[step] : '',
        i,
      };
    })
    .sort((a, b) => b.n - a.n || a.i - b.i);
}
export const styleOf = (powers) => families(powers).find((f) => f.step) || null;
