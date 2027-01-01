// The engine's own thread: one question in, one answer out. The frames never wait for a chess move.
import { think } from './engine.js';

onmessage = (e) => {
  const { id, fen, o } = e.data;
  let r;
  try {
    r = think(fen, o);
  } catch (err) {
    r = { move: null, error: String((err && err.stack) || err), list: [], pv: [] };
  }
  postMessage({ id, r });
};
