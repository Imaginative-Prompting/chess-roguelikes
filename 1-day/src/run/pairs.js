// WHAT WORKS TOGETHER (S3, round 8, asked for by the player with 500 hours of roguelikes). One line on a card that has something to do with one you carry: "With The Dragon: the fire goes through, too".
// Only what is true in fight/sim/effects.js, and every line is tested there: node notes/tests/pairs.mjs. At most 40 characters. The same line stands on both cards.
import { byId } from './powers.js';

const DASHES = ['luft', 'smoke', 'enpassant', 'decoy', 'accelerated', 'triangulation'];
// [one, the other(s), what happens, 1 = they are in each other's way]
export const PAIRS = [
  ['doublesac', 'greek', 'The gift goes off twice'],
  ['doublesac', 'smoke', 'Every dash goes off twice'],
  ['doublesac', 'hedgehog', 'The spikes come twice'],
  ['doublesac', 'decoy', 'The double bursts twice'],
  ['doublesac', 'exchange', 'The old body bursts twice'],
  ['opposite', 'dragon', 'The fire poisons, too'],
  ['opposite', 'poisoned', 'The poison burns, too'],
  ['opposite', 'decoy', 'The double leaves fire, too'],
  ['sealed', 'evergreen', 'Half your life, once in every fight'],
  ['sealed', 'pawnstorm', 'The storm can open every fight'],
  ['discovered', 'scholar', 'On the fourth hit they multiply'],
  ['discovered', 'phalanx', 'The pawn at your side sets it off'],
  ['doublecheck', 'phalanx', 'The pawn at your side is army, too'],
  ['battery', ['discovered', 'doublecheck', 'ladder'], 'Your army strikes more often'],
  ['xray', 'dragon', 'The fire goes through, too'],
  ['smothered', 'pin', 'Whoever is stuck there is smothered'],
  ['windmill', 'turk', 'The brass hand’s hits count, too'],
  ['windmill', 'fianchetto', 'The blades count as hits, too'],
  ['windmill', 'threefold', 'The second landing counts, too'],
  ['windmill', 'xray', 'What goes through counts, too'],
  ['helpmate', ['stonewall', 'berlin'], 'The wall holds, and he gets it, too'],
  ['bongcloud', 'stonewall', 'Stand still, and both protect you'],
  ['berlin', 'stonewall', 'Only one wall falls at a time'],
  ['desperado', 'gambit', 'Each makes the other one stronger'],
  ['triangulation', 'luft', 'One more dash, one more corner'],
  ['accelerated', 'luft', 'One more dash, a longer trail'],
  ['zwischenzug', ['perpetual', 'boden', 'swindle', 'enpassant'], 'Perfect dodges come more easily'],
  ['tempo', ['greek', 'gun', 'pin', 'opposite'], 'Your special comes back sooner'],
  ['berlin', ['greek', 'gun', 'pin', 'tempo', 'perpetual'], 'Your own special breaks the wall', 1],
  ['bongcloud', DASHES, 'Your first dash ends The Cloud', 1],
];
const AT = {};
for (const [a, b, text, no] of PAIRS)
  for (const o of [b].flat()) {
    (AT[a] ||= []).push({ id: o, text, no: !!no });
    (AT[o] ||= []).push({ id: a, text, no: !!no });
  }
/** the card `id` lies there, you carry `have` {id: copies}: -> { id, name, text, no } of the one it has most to do with, or null.   no: they are in each other's way */
export function goesWith(id, have) {
  for (const p of AT[id] || []) if (have?.[p.id] > 0 && p.id !== id) return { ...p, name: byId[p.id].name };
  return null;
}
