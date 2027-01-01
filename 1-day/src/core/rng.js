// Seeded random streams: one run = one seed. Never use Math.random for anything that matters.
export function hash(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function createRng(seed) {
  let a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0;
  const rng = () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.int = (n) => Math.floor(rng() * n); // 0..n-1
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  rng.shuffle = (arr) => {
    const r = arr.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  };
  rng.weighted = (arr, w) => {
    let sum = 0;
    for (const x of arr) sum += w(x);
    let t = rng() * sum;
    for (const x of arr) {
      t -= w(x);
      if (t <= 0) return x;
    }
    return arr[arr.length - 1];
  };
  rng.fork = (name) => createRng(hash(name + ':' + a)); // an independent stream
  rng.seed = seed;
  return rng;
}
