// A game as text that every chess program can read (PGN).
// In here pieces that are taken fight back and pawns wear crowns, so a whole game is not a legal one. What lies between two fights is:
// every stretch of legal moves becomes a chapter with its own starting position.
import { Pos } from './rules.js';

const board = (f) => f.split(' ').slice(0, 2).join(' '),
  whole = (f) => {
    const b = f.split(' ')[0];
    return b.includes('K') && b.includes('k');
  };
/** start: FEN, tape: ChessGame.tape -> [[fen, ['e4', 'e5!', ...]], ...] (small: this goes into the scorebook) */
export function chapters(start, tape) {
  const out = [];
  let pos = null,
    cur = null;
  const open = (f) => {
    pos = whole(f) ? new Pos(f) : null;
    cur = [f, []];
    if (pos) out.push(cur);
  };
  open(start);
  for (const t of tape) {
    const m = pos && t.u ? pos.find(t.u) : 0;
    if (m) {
      const san = pos.san(m);
      pos.make(m);
      if (board(pos.fen()) === board(t.f)) {
        cur[1].push(san + (t.m || '').split('>').pop());
        continue;
      }
    } else if (pos && board(pos.fen()) === board(t.f)) continue;
    open(t.f);
  }
  return out.filter((c) => c[1].length);
}
const wrap = (words) => {
  let s = '',
    n = 0;
  for (const w of words) {
    if (n && n + w.length + 1 > 80) {
      s += '\n';
      n = 0;
    }
    s += (n ? ' ' : '') + w;
    n += w.length + (n ? 1 : 0);
  }
  return s;
};
/** levels: [{name, opening, chapters, won, last, me, his}], date: ms. The result stands in the last chapter of a level */
export function toPGN(levels, { round = '1', date = Date.now(), white = 'A pawn' } = {}) {
  const d = new Date(date),
    day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`,
    out = [],
    q = (s) => String(s).replace(/["\\]/g, '');
  levels.forEach((L, li) =>
    L.chapters.forEach(([fen, sans], i) => {
      const F = fen.split(' '),
        res = i === L.chapters.length - 1 ? (L.draw ? '1/2-1/2' : L.won ? '1-0' : L.last ? '0-1' : '*') : '*',
        tag = (k, v) => `[${k} "${q(v)}"]`;
      let n = +F[5] || 1,
        w = F[1] === 'w';
      const words = [];
      if (!w) words.push(`${n}...`);
      for (const s of sans) {
        if (w) words.push(`${n}.`);
        words.push(s);
        if (!w) n++;
        w = !w;
      }
      words.push(res);
      out.push(
        [
          tag('Event', `Passed Pawn: ${L.name}`),
          tag('Site', '?'),
          tag('Date', day),
          tag('Round', `${round}.${li + 1}.${i + 1}`),
          tag('White', white),
          tag('Black', L.foe || L.name),
          tag('Result', res),
          ...(L.me ? [tag('WhiteElo', L.me)] : []),
          ...(L.his ? [tag('BlackElo', L.his)] : []),
          ...(L.opening ? [tag('Opening', L.opening)] : []),
          tag('SetUp', '1'),
          tag('FEN', fen),
          '',
          wrap(words),
        ].join('\n'),
      );
    }),
  );
  return out.join('\n\n') + '\n';
}
