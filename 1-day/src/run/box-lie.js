// Who lies where in the box (box.js), and the cushion under them. Without any import: the scarf is laid down by notes/tools/box-scarf.mjs, which needs the same numbers.
export const W = 176,
  D = 112,
  H = 30,
  T = 7,
  RAD = { p: 8, n: 9, b: 8.5, r: 9.5, q: 9.5, k: 10 },
  LEAN = Math.PI / 2 + 0.08;
// kind, side, base x z, where the head points (angle in the plane), how he is rolled. The first two are the ones it is about
export const LIE = [
  ['p', 'w', 13, -5, Math.PI - 0.05, 0.4],
  ['k', 'b', 20, 18, Math.PI + 0.12, 0.3],
  ['q', 'w', -10, 41, -0.12, 1],
  ['n', 'b', 78, 40, 2.9, 1.2],
  ['r', 'w', 74, 10, 2.75, 0],
  ['p', 'b', -52, 9, -2.35, 0],
  ['b', 'b', -78, 40, -1.45, 2],
  ['p', 'w', -40, 38, -2.88, 0],
  ['p', 'w', -72, -18, 0.5, 0],
  ['p', 'b', 48, -24, 0.35, 0],
  ['p', 'w', 79, -34, 1.9, 0],
];
export function cushion(x, z) {
  const e = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z));
  let y = 0.9 * Math.sin(x * 0.083 + 1) * Math.cos(z * 0.11) + 2.6 * Math.exp(-e * 0.16);
  for (const [k, , bx, bz, a] of LIE) {
    const l = k === 'p' ? 12 : 20,
      dx = x - bx - Math.cos(a) * l,
      dz = z - bz - Math.sin(a) * l;
    y -= 1.5 * Math.exp(-(dx * dx + dz * dz) / (l * l * 0.9));
  }
  return y;
}
