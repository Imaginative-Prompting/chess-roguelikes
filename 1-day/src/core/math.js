// World constants + small maths everybody needs. See notes/PLAN.md section 3.
// Squares are numbers 0..63 (a1=0, b1=1, h8=63) between modules; every function here also takes names ('e4').
export const SQ = 30; // one square in metres
export const HALF = 12; // half of the walkable room: 8x8 tiles of 3 m, then 3 m of border
export const sqFrom = (name) => name.charCodeAt(0) - 97 + ((name.charCodeAt(1) - 49) << 3);
export const sqId = (s) => (typeof s === 'string' ? sqFrom(s) : s);
export const file = (s) => sqId(s) & 7;
export const rank = (s) => sqId(s) >> 3;
export const sqAt = (f, r) => (r << 3) | f;
export const sqName = (s) => (typeof s === 'string' ? s : 'abcdefgh'[s & 7] + ((s >> 3) + 1));
export const isLight = (s) => (file(s) + rank(s)) % 2 === 1;
export const sqX = (s) => (file(s) - 3.5) * SQ;
export const sqZ = (s) => (3.5 - rank(s)) * SQ;
export const worldToSq = (x, z) => {
  const f = Math.floor(x / SQ + 4),
    r = Math.floor(4 - z / SQ);
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : sqAt(f, r);
};

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt)); // frame-rate independent follow
export const angleDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const ease = {
  lin: (t) => t,
  in2: (t) => t * t,
  out2: (t) => 1 - (1 - t) * (1 - t),
  io2: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t) => t * t * t,
  out3: (t) => 1 - (1 - t) ** 3,
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - 4 * (1 - t) ** 3),
  in4: (t) => t ** 4,
  out4: (t) => 1 - (1 - t) ** 4,
  io4: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4),
  io5: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - 16 * (1 - t) ** 5),
  outExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : 2 ** (10 * t - 10)),
  outBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};
