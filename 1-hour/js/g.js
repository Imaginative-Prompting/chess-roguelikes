// PASSED PAWN - the one shared object, the event bus, and small helpers. No imports from other game modules.
export const S = 24;                       // one square of the board, in world units
export const G = {
  scene: null, camera: null, renderer: null,
  gfx: null, board: null, fight: null, boss: null, audio: null, ui: null, input: null, powers: null, run: null,
  flags: { demo: false, practice: false, blind: false },
  state: 'load', time: 0, dt: 0,
};
if (typeof window !== 'undefined') window.G = G;

const L = new Map();
export function on(name, fn) { if (!L.has(name)) L.set(name, new Set()); L.get(name).add(fn); return () => L.get(name).delete(fn); }
export function emit(name, data) {
  const s = L.get(name); if (!s) return;
  for (const fn of [...s]) { try { fn(data); } catch (e) { console.error('event ' + name, e); } }
}
export function setState(s) { const old = G.state; if (old === s) return; G.state = s; emit('state', { state: s, old }); }

export const fileOf = sq => sq & 7, rankOf = sq => sq >> 3;
export const sqX = sq => ((sq & 7) - 3.5) * S, sqZ = sq => (3.5 - (sq >> 3)) * S;
export const sqPos = sq => ({ x: sqX(sq), y: 0, z: sqZ(sq) });
export const sqName = sq => 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);
export const sqOf = n => 'abcdefgh'.indexOf(n[0]) + (n.charCodeAt(1) - 49) * 8;
export const isLight = sq => ((sq & 7) + (sq >> 3)) % 2 === 1;

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));   // k = speed
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeOut = (t, p = 3) => 1 - Math.pow(1 - clamp(t), p);
export const easeIn = (t, p = 3) => Math.pow(clamp(t), p);
export const backOut = (t, s = 1.70158) => { t = clamp(t) - 1; return t * t * ((s + 1) * t + s) + 1; };
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// seeded random (mulberry32)
export function makeRng(seed) {
  let a = seed >>> 0;
  const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f(); f.int = (a, b) => Math.floor(a + (b - a + 1) * f()); f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.shuffle = arr => { const r = arr.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  return f;
}
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const PIECE_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
