// HE WEARS YOUR COLOUR. Grant one of yours a wish, or beat somebody who was about to take him, and a strip of your scarf goes round his neck.
// Once, when you are nearly beaten, he comes, wherever he stands. Then you are even.                                       rules and why: notes/FAVOUR.md
// If he falls before that, whoever stands nearest picks it up.
//   handle.favour on the board: 0, else it grows to 1 while he puts it on, handle.favourFrom = {x, z} where it comes from, else from you (src/actors draws it)      in the fight: createFight({favours: [{id, kind, square}]}), event 'favour' {id}
import { sqName, ease } from '../core/math.js';

const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };

export class Favours {
  constructor(F) {
    this.F = F;
    this.freed = this.later = null;
    this.ids = new Map();
    this.n = 0;
  }

  get map() {
    return this.F.G.pieces.map;
  }
  /** everybody who wears it, the nearest to a square first */
  wearing(sq = this.F.game.heroSq) {
    const far = (a) => Math.max(Math.abs((a & 7) - (sq & 7)), Math.abs((a >> 3) - (sq >> 3)));
    return [...this.map]
      .filter(([, h]) => h.side === 'w' && h.favour)
      .sort((a, b) => far(a[0]) - far(b[0]))
      .map(([, h]) => h);
  }

  // --- how he gets it -------------------------------------------------------------------------------------------------
  /** whom would the enemy on this square take for nothing, if you don't beat him? (asked before you strike) */
  threatenedBy(foe) {
    const { game } = this.F,
      out = [];
    for (const p of game.pieces()) {
      if (p.side !== 'w' || p.hero || p.kind === 'k') continue;
      const s = game.support(p.sq);
      if (s.theirs.length !== 1 || s.theirs[0].from !== foe) continue;
      if (!s.ours.length || WORTH[s.theirs[0].kind] < WORTH[p.kind]) {
        const h = this.map.get(p.sq);
        if (h && !h.favour) out.push(h);
      }
    }
    return (this.freed = out.sort((a, b) => WORTH[b.kind] - WORTH[a.kind])[0] || null);
  }
  /** you have beaten him: whoever was in danger is safe */
  async free() {
    const h = this.freed;
    this.freed = null;
    if (h) await this.give(h, 'freed');
  }

  /** could they simply take him where he stands now? */
  hangs(h) {
    const s = this.F.game.support(h.sq);
    return s.theirs.length > 0 && (!s.ours.length || Math.min(...s.theirs.map((x) => WORTH[x.kind] || 9)) < WORTH[h.kind]);
  }
  /** his wish is granted. If they can take him back at once, we wait and see */
  async granted(h) {
    if (!h) return;
    if (this.hangs(h)) this.later = h;
    else await this.give(h, 'wish');
  }
  /** they have answered, and he still stands */
  async settle() {
    const h = this.later;
    this.later = null;
    if (h) await this.give(h, 'wish');
  }

  async give(h, why) {
    const { F } = this,
      { G } = F,
      me = G.pieces.hero;
    if (!h || !me || h === me || h.favour || h.side !== 'w' || h.kind === 'k' || G.pieces.at(h.sq) !== h) return false;
    F.run.favours = (F.run.favours || 0) + 1;
    h.favour = 0.001;
    h.thanks = 1.5;
    G.bus.emit('board:favour', { sq: h.sq, kind: h.kind, why, x: h.x, z: h.z });
    if (!F.run.blindfold) G.board.focusOn = { x: (h.x + me.x) / 2, z: (h.z + me.z) / 2 }; // the camera leans over to the two of them
    await F.tw.to(
      1.1,
      (e, k) => {
        h.favour = Math.max(0.001, k);
      },
      ease.io2,
    );
    h.favour = 1;
    G.board.focusOn = null;
    return true;
  }

  // --- in the square --------------------------------------------------------------------------------------------------
  /** for the fight: at most three, and an id that stays theirs wherever the game takes them meanwhile */
  list(sq) {
    return this.wearing(sq)
      .slice(0, 3)
      .map((h) => {
        if (!this.ids.has(h)) this.ids.set(h, 'f' + ++this.n);
        return { id: this.ids.get(h), kind: h.kind.toUpperCase(), square: sqName(h.sq) };
      });
  }
  /** he came. Now you are even */
  paid(id, sq) {
    for (const [h, k] of this.ids)
      if (k === id || (id === undefined && (sq === undefined || sqName(h.sq) === sq || h.sq === sq))) {
        h.favour = 0;
        this.ids.delete(h);
        this.F.run.repaid = (this.F.run.repaid || 0) + 1;
        return h;
      }
    return null;
  }
  /** a move on the board that takes one of ours. If he wore your colour, whoever stands nearest picks it up: what you have done for one of them is never lost while anybody is left */
  fallen(rec) {
    if (rec.side !== 'b' || !rec.capture) return;
    const { F } = this,
      { G } = F;
    F.run.lost = (F.run.lost || 0) + (WORTH[String(rec.capture).toLowerCase()] || 0);
    const h = this.map.get(rec.captureSq ?? rec.to);
    if (!h?.favour || h.side !== 'w') return;
    h.favour = 0;
    if (this.later === h) this.later = null;
    const far = (q) => Math.max(Math.abs((q.sq & 7) - (h.sq & 7)), Math.abs((q.sq >> 3) - (h.sq >> 3)));
    const next = [...this.map.values()]
        .filter((q) => q.side === 'w' && q !== G.pieces.hero && q !== h && q.kind !== 'k' && !q.favour)
        .sort((a, b) => far(a) - far(b) || WORTH[b.kind] - WORTH[a.kind])[0],
      id = this.ids.get(h);
    this.ids.delete(h);
    if (!next) {
      G.bus.emit('board:favour:lost', { sq: h.sq, kind: h.kind });
      return;
    }
    if (id) this.ids.set(next, id);
    next.favour = 0.001;
    next.favourFrom = { x: h.x, z: h.z };
    G.bus.emit('board:favour', {
      sq: next.sq,
      kind: next.kind,
      why: 'heir',
      of: h.kind,
      x: next.x,
      z: next.z,
      during: F.name === 'fight' ? 'fight' : 'board',
    });
    F.tw
      .to(
        1.1,
        (e, k) => {
          if (next.favour) next.favour = Math.max(0.001, k);
        },
        undefined,
        { delay: 0.7 },
      )
      .then(() => {
        if (next.favour) next.favour = 1;
        next.favourFrom = null;
      })
      .catch(() => {
        next.favourFrom = null;
      });
  }

  // --- what is written down -------------------------------------------------------------------------------------------
  where() {
    return this.wearing().map((h) => h.sq);
  }
  put(list) {
    for (const h of this.map.values()) if (h.side === 'w') h.favour = list?.includes(h.sq) ? 1 : 0;
  }
}
