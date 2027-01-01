// talks to the chess engine in its own thread; falls back to the main thread if workers are not there
let w = null, id = 0, mod = null; const wait = new Map();
function start() {
  if (w || mod) return;
  try { w = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); if (e.data.err) console.warn('engine', e.data.err); p(e.data.r); }; w.onerror = e => { console.warn('engine thread', e.message); w = null; fall(); for (const [k, p] of wait) { wait.delete(k); p(null); } }; } catch (e) { fall(); }
}
async function fall() { mod = await import('./ai.worker.js'); }
export const ai = {
  init: start,
  best(fen, o) { start(); const n = ++id; return new Promise(async res => { if (w) { wait.set(n, res); w.postMessage({ id: n, fen, ...o }); setTimeout(() => { if (wait.delete(n)) res(null); }, 4000); } else { if (!mod) await fall(); res(mod.best({ fen, ...o, ms: 120 })); } }); },
};
