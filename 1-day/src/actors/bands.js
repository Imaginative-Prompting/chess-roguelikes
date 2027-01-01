// What you have collected is woven into your scarf: one stripe for every power, in the colour of its family (run/style.js), and with every power it grows by a hand.
// Three of a family are a style: their stripes begin to glow, with five they burn. Whoever takes the scarf from you wears your stripes.
import { byId } from '../run/powers.js';
import { STYLES, stepOf } from '../run/style.js';

const lin = (c) =>
  [c >> 16, (c >> 8) & 255, c & 255].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
// the colour of what a power is made of (fx/fight.js: your blows take it); the first one in this order that a power has is his
export const FAMILY = [
  ['fire', 0xff7424],
  ['poison', 0x9a5be0],
  ['blast', 0xffc02e],
  ['heal', 0xf58aa8],
  ['sacrifice', 0x8c1f45],
  ['line', 0x62c4ff],
  ['clock', 0xf0e3c4],
  ['pin', 0x8ea3bd],
  ['crit', 0xffffff],
  ['brilliant', 0x64f2e0],
  ['pawn', 0xd99a4a],
  ['army', 0xd99a4a],
  ['combo', 0xffa07a],
  ['sight', 0xb9d6ff],
  ['step', 0xa9c65a],
  ['guard', 0x2c4d94],
  ['dash', 0xe8f3ee],
  ['special', 0x62c4ff],
  ['strike', 0xffa07a],
].map(([t, c]) => [t, lin(c)]);
const OF = Object.fromEntries(Object.entries(STYLES).map(([v, s]) => [v, lin(s.col)])),
  GLOW = [0, 1, 2.1];
const NONE = [0.8, 0.8, 0.8];
/** the colour of a family, linear 0..1 */
export const colourOf = (verb) => OF[verb] || NONE;
export const MAXB = 16;

/** powers: ['dragon', ...] or {dragon: 2, ...} in the order in which they were taken -> [[r, g, b, glow 0..2], ...] linear, the oldest first */
export function bandsOf(powers) {
  const ids = !powers
      ? []
      : Array.isArray(powers)
        ? powers
        : Object.entries(powers).flatMap(([id, n]) => (n > 0 ? Array(Math.min(3, +n || 1)).fill(id) : [])),
    n = {},
    of = (id) => byId[id]?.verb;
  for (const id of ids) n[of(id)] = (n[of(id)] || 0) + 1;
  return ids.slice(-MAXB).map((id) => {
    const v = of(id);
    return [...(OF[v] || NONE), OF[v] ? GLOW[stepOf(n[v])] : 0];
  });
}
/** how much longer: x1 with nothing, x2.5 with fourteen */
export const growth = (n) => 1 + 0.107 * Math.min(14, n);
