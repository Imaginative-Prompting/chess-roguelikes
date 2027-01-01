// Player settings, kept in localStorage. settings.on(key, fn) to react.
const DEF = {
  quality: 'auto', // auto | low | medium | high | ultra
  master: 0.9,
  music: 0.7,
  sfx: 1,
  voice: 1,
  shake: 1, // 0..1 camera shake
  flashes: 1, // 0..1 full-screen flashes
  numbers: true, // damage numbers
  subtitles: true,
  aimAssist: true,
  danger: 'red', // red | blue: the colour of everything that is his (for one man in twelve our red and our gold are the same)
  difficulty: 'classical', // rapid (gentle) | classical | blitz (hard)
  vibration: true,
  uiScale: 1,
  ratings: {}, // {classical: {me, n, peak}, rapid, blitz} (src/run/rating.js)
  seenTips: {},
  stats: { runs: 0, wins: 0, best: 0, blindWins: 0 },
};
export function createSettings(key = 'passed-pawn') {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    /* private window */
  }
  // what an older version wrote down, or somebody else on this server: whatever has another shape is forgotten, and the game begins
  const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
    LIST = ['book', 'greats'],
    BAG = ['adjourned', 'nemesis', 'next', 'chron', 'known', 'held', 'studied'],
    fits = (k, v) =>
      LIST.includes(k)
        ? Array.isArray(v)
        : BAG.includes(k)
          ? v === null || plain(v)
          : !(k in DEF) || (plain(DEF[k]) ? plain(v) : typeof v === typeof DEF[k] && v === v);
  if (!plain(data)) data = {};
  for (const k of Object.keys(data)) if (!fits(k, data[k])) delete data[k];
  const s = Object.assign(structuredClone(DEF), data);
  s.stats = { ...DEF.stats, ...s.stats };
  if (!/^(auto|low|medium|high|ultra)$/.test(s.quality)) s.quality = 'auto';
  if (!/^(rapid|classical|blitz)$/.test(s.difficulty)) s.difficulty = 'classical';
  if (!/^(red|blue)$/.test(s.danger)) s.danger = 'red';
  const subs = new Map();
  return {
    get: (k) => s[k],
    set(k, v) {
      s[k] = v;
      this.save();
      for (const fn of subs.get(k) || []) fn(v);
    },
    on(k, fn, now = false) {
      if (!subs.has(k)) subs.set(k, new Set());
      subs.get(k).add(fn);
      if (now) fn(s[k]);
      return () => subs.get(k).delete(fn);
    },
    save() {
      try {
        localStorage.setItem(key, JSON.stringify(s));
      } catch {
        /* ignore */
      }
    },
    reset() {
      for (const k in DEF) this.set(k, structuredClone(DEF[k]));
    },
    all: s,
    defaults: DEF,
  };
}
