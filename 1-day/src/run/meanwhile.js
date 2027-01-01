// The game goes on while you fight, and here you SEE it. While he grows back onto the board everybody stands once more where he stood when you went in; then the moves come one after the
// other, quickly, each with its line of light, and whoever fell falls again. What was safe before may not be safe any more: who looks at your square now, and didn't before, blinks.
import { sqX, sqZ } from '../core/math.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' },
  NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const some = (L) => {
  const n = {};
  for (const k of [...L].sort((a, b) => 'qrbnp'.indexOf(a) - 'qrbnp'.indexOf(b))) n[k] = (n[k] || 0) + 1;
  const P = Object.entries(n).map(([k, c]) => (c > 1 ? `${NUM[c] || c} ${NAME[k]}s` : `a ${NAME[k]}`));
  return P.length > 1 ? `${P.slice(0, -1).join(', ')} and ${P.at(-1)}` : P[0];
};

/** what happened, in one breath: {n, ours: [kinds we lost], theirs: [kinds they lost], text} */
export function words(list) {
  const ours = list.filter((m) => m.capture && m.side === 'b').map((m) => m.capture),
    theirs = list.filter((m) => m.capture && m.side === 'w').map((m) => m.capture),
    n = list.length,
    crown = list.find((m) => m.promo),
    P = [];
  if (theirs.length) P.push(`they lost ${some(theirs)}`);
  if (ours.length) P.push(`we lost ${some(ours)}`);
  if (crown) P.push(`${crown.side === 'b' ? 'they have' : 'we have'} a new queen`);
  const t = P.length ? P.join(', ') : 'nobody fell';
  return { n, ours, theirs, text: `${n > 12 ? n : NUM[n][0].toUpperCase() + NUM[n].slice(1)} move${n > 1 ? 's' : ''}: ${t}.` };
}

export class Meanwhile {
  /** taken when he falls into the square: who stands where, and who looks at it */
  constructor(F, sq, theirs) {
    this.F = F;
    this.sq = sq;
    this.list = [];
    this.pic = F.G.pieces.picture();
    this.eyes = new Set(theirs.map((x) => F.G.pieces.at(x.from)).filter(Boolean));
    this.job = null;
  }
  add(rec, job) {
    this.list.push(rec);
    this.job = job;
  }
  /** everybody back to where he stood. Before the room opens */
  async back() {
    if (!this.list.length) return;
    await Promise.race([this.job, this.F.wait(1.2)]);
    this.F.G.pieces.putBack(this.pic);
  }
  async play(delay = 1.15) {
    const { F, list } = this,
      { G } = F,
      n = list.length,
      gap = Math.max(0.17, Math.min(0.36, 2.9 / n)),
      L = G.overlay.lines;
    if (!n) return;
    await F.wait(delay);
    await G.pieces.playBack(list, {
      pace: 0.42 + gap * 0.55,
      wait: () => F.wait(gap),
      each: (m, i) => {
        L.set(
          list.slice(Math.max(0, i - 3), i + 1).map((x, j, a) => ({
            from: x.from,
            to: x.to,
            kind: x.kind,
            side: x.side === 'b' ? 'theirs' : 'ours',
            a: [1, 0.5, 0.28, 0.15][a.length - 1 - j],
          })),
        );
        G.bus.emit('board:replay', { ...m, i, n });
      },
    });
  }
  /** and now: what does it mean for you? */
  tell() {
    const { F, list } = this,
      { G, game } = F;
    if (!list.length) return;
    const w = words(list),
      now = game
        .support(this.sq)
        .theirs.map((x) => G.pieces.at(x.from))
        .filter(Boolean),
      fresh = now.filter((h) => !this.eyes.has(h));
    G.bus.emit('board:meanwhile', { ...w, fresh: fresh.map((h) => h.sq), sq: this.sq });
    G.ui.meanwhile?.({ ...w, fresh: fresh.map((h) => ({ sq: h.sq, kind: h.kind })) });
    for (const h of fresh)
      F.tw
        .to(1.7, (_, t) => {
          h.glowColor = 'theirs';
          h.glow = h.gTo = 0.9 * Math.max(0, Math.sin(t * Math.PI * 4)) * (1 - t * 0.4);
        })
        .then(() => {
          h.gTo = 0;
        })
        .catch(() => {
          h.gTo = h.glow = 0;
        });
    if (fresh.length)
      G.bus.emit('board:eyes', { sq: this.sq, x: sqX(this.sq), z: sqZ(this.sq), from: fresh.map((h) => ({ sq: h.sq, kind: h.kind })) });
  }
}
