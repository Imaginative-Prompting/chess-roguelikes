// The calm half of the game: your turn on the board. Choosing a square with mouse, keys or controller,
// seeing at once what covers it, holding still, and watching the others move.
import * as THREE from 'three';
import { sqX, sqZ, worldToSq, file, rank, damp, angleDiff } from '../core/math.js';
import { orbit } from './camera.js';
import { Carry } from './carry.js';
import { Chalk } from './chalk.js';

const HEIGHT = { p: 27, n: 36, b: 40, r: 32, q: 44, k: 48 };

export class Board {
  constructor(G) {
    this.G = G;
    this.active = false;
    this.hover = null;
    this.cursor = null;
    this.moves = [];
    this.byTo = new Map();
    this.wish = null;
    this.ideas = [];
    this.hand = null;
    this.picking = null;
    this.ray = new THREE.Raycaster();
    this.v2 = new THREE.Vector2();
    this.carry = new Carry(this);
    this.chalk = new Chalk(this);
    this.resolve = null;
    this.look = { x: 0, z: 0, d: 1 };
    this.threats = false;
    G.updaters.push((dt, rdt) => {
      this.update(rdt);
      this.life(rdt);
      this.feel(rdt);
    });
    this.view = this.view.bind(this);
    // what became of your own people, square by square: whoever calls somebody in the dark who is not there any more hears where he is
    this.fates = new Map();
    G.bus.on('level:start', () => this.fates.clear());
    G.bus.on('board:move', (e) => {
      if (e.side === 'w') {
        this.fates.set(e.from, 'moved');
        this.fates.delete(e.to);
      } else if (e.capture) this.fates.set(e.captureSq ?? e.to, 'fell');
    });
  }

  // board camera: the whole board, always, leaning a little towards you
  view(dt) {
    const h = this.G.pieces.hero,
      l = this.look;
    const rdt = this.G.time.rdt;
    const f = this.focusOn;
    const tx = f ? f.x * 0.22 : h ? h.x * 0.1 : 0,
      tz = f ? f.z * 0.12 : h ? h.z * 0.05 : 0; // (their king on the last row must stay clear of the line at the top)
    l.x = damp(l.x, tx, 2.2, rdt);
    l.z = damp(l.z, tz, 2.2, rdt);
    l.d = damp(l.d, f ? 0.93 : 1, 2.2, rdt);
    const tall = Math.min(1, Math.max(0, (1.35 - this.G.view.camera.aspect) / 0.4)); // half a window: closer, and the board further down, where the empty half is
    return orbit(l.x, 4, l.z + 17 - 14 * tall, 0, 0.93, 545 * l.d * (1 - 0.06 * tall), 28);
  }

  square(nx, ny, but = null) {
    // which square is under the pointer: pieces are tall, so test them first. but: he hangs from the hand
    this.ray.setFromCamera(this.v2.set(nx, ny), this.G.view.camera);
    const { origin: o, direction: d } = this.ray.ray;
    let best = 1e9,
      hit = null; // squares are 0..63, null = none
    for (const [sq, p] of this.G.pieces.map) {
      if (p === but || d.y >= -0.02 || !p.visible) continue;
      const t0 = -(o.y - (p.y || 0)) / d.y,
        X = o.x + d.x * t0 - p.x,
        Z = o.z + d.z * t0 - p.z;
      if (X * X + Z * Z > 6400) continue;
      for (let u = HEIGHT[p.kind]; u >= 0; u -= 1.5) {
        const k = u / d.y,
          x = X + d.x * k,
          z = Z + d.z * k,
          r = this.G.pieces.set.girth(p.kind, u) * (p.kind === 'n' && u > 8 ? 0.62 : 1);
        if (r && x * x + z * z < r * r) {
          const t = t0 + k;
          if (t > 0 && t < best) {
            best = t;
            hit = sq;
          }
          break;
        }
      } // his real outline, from the head down. What one sees under the pointer is what one points at (a head used to mean the square behind it)
    }
    if (d.y < 0) {
      const t = -o.y / d.y,
        sq = worldToSq(o.x + d.x * t, o.z + d.z * t);
      if (sq !== null && t < best) hit = sq;
    }
    return hit;
  }

  // -> {type:'move', move} | {type:'hold'} | {type:'order', order}      info.ask(sq): where would this one of ours go, if you asked him? (run/orders.js)
  turn(moves, info = {}) {
    this.moves = moves;
    this.info = info;
    this.byTo = new Map(moves.map((m) => [m.to, m]));
    this.active = true;
    this.deaf = info.hurried ? 0.3 : 0;
    this.cursor = null;
    this.wish = null;
    this.ideas = [];
    this.hand = null;
    this.setHover(null);
    const R = this.G.run;
    this.tour =
      R?.first && R.level === 1 && !R.demo && !this.blind && !(this.G.settings.get('seenTips') || {}).way ? { t: -0.7, on: false } : null;
    this.G.overlay.setTargets(moves);
    this.G.overlay.show(true);
    this.setNews(info.news);
    this.G.bus.emit('board:turn', { side: 'w', moves, ...info });
    return new Promise((r) => {
      this.resolve = r;
    });
  }
  choose(result) {
    if (!this.active) return;
    if (result.type === 'hold' && this.wish && !this.wish.you && !this.chalk.list.some((l) => l.as === 'plan')) {
      result.wish = this.wish.uci;
      result.asked = this.wish;
    }
    this.active = false;
    this.wish = null;
    this.ideas = [];
    this.hand = null;
    this.fresh = null;
    const r = this.resolve;
    this.resolve = null;
    this.G.overlay.setTargets([]);
    this.G.overlay.lines.set([]);
    this.G.overlay.way.set(null);
    this.tour = this.way = null;
    if (this.threats) this.G.bus.emit('board:threats', { on: false });
    this.thOn = this.threats = false;
    this.G.overlay.showThreats(false);
    this.setHover(null);
    this.glow();
    if (result.type !== 'down') this.chalk.settle(); // (stepping out of a body is no move: everything still stands)
    this.G.bus.emit('board:chosen', result);
    r(result);
  }
  cancel() {
    this.chalk.wipe(true);
    this.active = false;
    this.resolve = null;
    this.fresh = null;
    this.ideas = [];
    this.hand = null;
    this.picking = null;
    if (this.G.pieces?.set) this.G.pieces.set.wearer = undefined;
    this.focusOn = null;
    this.G.overlay.setTargets([]);
    this.G.overlay.lines.set([]);
    this.G.overlay.way.set(null);
    this.tour = this.way = null;
    this.G.overlay.show(false);
    this.setHover(null);
  }

  setHover(sq) {
    if (sq === this.hover) return;
    this.hover = sq;
    const { overlay, bus, pieces } = this.G,
      H = this.hand;
    const m = sq !== null && !H ? this.byTo.get(sq) : null,
      p = sq !== null ? pieces.at(sq) : null,
      o = (sq !== null && H?.map?.get(sq)) || null;
    overlay.setHover(sq);
    this.reach = this.active && !this.blind && p && p !== pieces.hero && !this.threats && !H ? this.reachOf(sq, p.side) : null;
    overlay.setReach(this.reach, p?.side === 'w');
    this.tour = null;
    this.way = this.active && !this.blind && !H && !m && sq !== null ? this.wayTo(sq, p) : null;
    overlay.way.set(this.way);
    this.draw();
    bus.emit('board:hover', {
      sq,
      move: m,
      order: o,
      way: this.way,
      idea: (!H && this.ideas.find((x) => x.from === sq)) || null,
      piece: p ? { kind: p.kind, side: p.side, hero: p === pieces.hero, carries: p.carry || null } : null,
    });
  }
  /** THE WAY (way.js): point at their king, or at anybody you can't reach yet, and your own shortest way there lights up; at yourself: a pawn sees his way to the last row, a piece the one to their king */
  wayTo(sq, p) {
    const g = this.G.flow?.game,
      me = this.G.pieces.hero;
    if (!g?.pos || !me || g.fight || g.kingStands) return null;
    const pawn = me.kind === 'p',
      row = 56 | file(me.sq);
    if (p === me) return pawn ? g.way(row, { last: true }) : g.way();
    if (p) return p.side === 'b' ? g.way(sq) : null;
    return pawn && sq >> 3 === 7 ? g.way(sq, { last: true }) : null;
  }
  /** Point at anybody and you see where he strikes, or helps: whoever doesn't play chess learns it by looking */
  reachOf(sq, side) {
    const m = this.G.flow?.game?.covered(side),
      L = [];
    if (m) for (const [s, from] of m) if (from.includes(sq)) L.push(s);
    return L;
  }
  /** the last square of every line he looks along; a horse has only his leaps */
  rays(sq, kind) {
    if (kind === 'n') return this.reach;
    if (kind === 'p' || kind === 'k') return [];
    const far = new Map();
    for (const q of this.reach) {
      const dx = file(q) - file(sq),
        dy = rank(q) - rank(sq),
        n = Math.max(Math.abs(dx), Math.abs(dy)),
        k = dx / n + ',' + dy / n;
      if (!far.has(k) || far.get(k)[1] < n) far.set(k, [q, n]);
    }
    return [...far.values()].filter((x) => x[1] > 1).map((x) => x[0]);
  }
  /** The way has changed since you last looked. A square you could go to is watched now: the line comes in from whoever watches it, and the square gets its tooth. A way that has opened lights up in gold.
      list: [{sq, by: [from], n: teeth} | {sq, open: true}], one after the other. Whoever already points at something isn't kept waiting */
  setNews(list) {
    this.fresh = list?.length && !this.blind ? { L: list, t: 0, i: 0 } : null;
    if (this.fresh) for (const n of list) if (!n.open) this.G.overlay.t[n.sq].danger = 0;
  }
  stepNews(rdt) {
    const N = this.fresh;
    if (!N) return;
    const { overlay, bus, pieces } = this.G,
      hurry = this.hover != null;
    N.t += rdt;
    while (N.i < N.L.length && (hurry || N.t > 0.55 + N.i * 0.4)) {
      const n = N.L[N.i++];
      n.on = true;
      overlay.flash(n.sq, n.open ? 0 : n.n);
      bus.emit('board:changed', {
        sq: n.sq,
        x: sqX(n.sq),
        z: sqZ(n.sq),
        open: !!n.open,
        by: n.by?.map((q) => ({ sq: q, kind: pieces.at(q)?.kind })),
        i: N.i - 1,
        n: N.L.length,
        fight: !!n.fight,
      });
      this.draw();
    }
    if (N.i >= N.L.length && N.t > 0.55 + N.L.length * 0.4 + 1.5) {
      this.fresh = null;
      this.draw();
    }
  }
  /** the first turn of the first game of somebody's life: where do I have to go? Once, for three seconds, by itself. Whoever points at something isn't kept waiting */
  stepTour(rdt) {
    const T = this.tour,
      { overlay, bus, flow } = this.G;
    T.t += rdt;
    if (!T.on) {
      if (T.t < 0) return;
      T.on = true;
      this.way = flow?.game?.way?.() || null;
      overlay.way.set(this.way);
      bus.emit('board:way', { auto: true, way: this.way });
      this.draw();
      return;
    }
    if (T.t > 4.2) {
      this.tour = this.way = null;
      overlay.way.set(null);
    }
  }
  watches(sq) {
    return !!this.fresh && this.hover == null && this.fresh.L.some((n) => n.on && !n.open && n.by.includes(sq));
  }

  /** One of our own could do more now than you can: he asks for your turn. w: {from, to, kind, victim, hang: {sq, kind} | null, gain, uci} */
  setWish(w) {
    this.wish = w;
    this.draw();
  }

  // --- which one are you? (run/which.js) -------------------------------------------------------------------------------
  /** A few pawns stand on tiptoe. The scarf goes to whom you point at, and his way lights up: studs, and a tooth for everybody who guards it. -> his square */
  pick(list, first) {
    return new Promise((r) => {
      this.picking = { list: [...list].sort((a, b) => (a.sq & 7) - (b.sq & 7)), at: null, done: r, t: 0 };
      this.G.overlay.show(true);
      this.aim(first);
    });
  }
  aim(sq) {
    const P = this.picking,
      { G } = this,
      w = P?.list.find((x) => x.sq === sq);
    if (!w || P.at === sq) return;
    P.at = sq;
    const h = G.pieces.at(sq),
      S = G.pieces.set,
      by = G.flow.game.covered('b');
    if (S.passTo) S.passTo(h);
    else S.wearer = h;
    G.overlay.setTargets(
      w.way.map((q) => {
        const o = G.pieces.at(q),
          L = by.get(q) || [];
        return { to: q, kind: o?.side === 'b' ? 'attack' : 'move', threats: L, theirs: L, support: [] };
      }),
    );
    G.bus.emit('which:point', { ...w, x: h.x, z: h.z, i: P.list.indexOf(w), n: P.list.length });
  }
  picks(rdt) {
    const P = this.picking,
      { input, pieces, time } = this.G,
      w = P.list.find((x) => x.sq === P.at);
    P.t += rdt;
    for (const [sq, p] of pieces.map) {
      const c = P.list.some((x) => x.sq === sq),
        foe = w?.foes.some((x) => x.sq === sq);
      p.glowColor = foe ? 'theirs' : 'ours';
      p.gTo = sq === P.at ? 0.75 : c ? 0.34 + 0.16 * Math.sin(P.t * 3 + sq) : foe ? 0.5 : 0;
      if (p.busy) continue;
      p.up = damp(p.up || 0, sq === P.at ? 3 : c ? 1.5 * Math.max(0, Math.sin(P.t * 3.2 + sq * 1.3)) : 0, 9, rdt);
      p.y = p.up;
    }
    if (time.paused || this.G.run?.demo) return;
    const over = input.device === 'kbm' && !input.mouse.overUI ? this.square(input.mouse.nx, input.mouse.ny) : null;
    if (input.mouse.moved && over !== null) this.aim(over);
    if (input.nav.x || input.nav.y) {
      const i = P.list.indexOf(w) + (input.nav.x || input.nav.y);
      this.aim(P.list[Math.max(0, Math.min(P.list.length - 1, i))].sq);
      bus_tick(this.G);
    }
    if (input.pressed('confirm') && !input.mouse.overUI) {
      const key = input.device === 'pad' || input.keyHit('Enter') || input.keyHit('Space') || input.keyHit('NumpadEnter');
      if (key || P.list.some((x) => x.sq === over)) {
        if (!key) this.aim(over);
        this.chosen();
      }
    }
  }
  chosen() {
    const P = this.picking;
    if (!P) return;
    this.picking = null;
    this.G.overlay.setTargets([]);
    for (const p of this.G.pieces.map.values()) {
      p.gTo = 0;
      if (!p.busy && p.up) {
        p.up = 0;
        p.y = 0;
      }
    }
    P.done(P.at);
  }

  // --- the army listens (run/orders.js): on your turn one of yours moves, because you ask him ----------------------------
  /** whoever could help you now raises his hand: [{from, to, uci, kind, victim, why, at, who}] */
  setIdeas(list) {
    this.ideas = list || [];
    this.draw();
    this.G.bus.emit('board:ideas', { list: this.ideas });
  }
  /** you take him by the hand: he rises a little, and shows where he would go */
  async take(sq) {
    const { G } = this,
      p = G.pieces.at(sq);
    if (!p || !this.info.ask) return;
    const H = (this.hand = { sq, kind: p.kind, map: null, idea: this.ideas.find((x) => x.from === sq) || null });
    G.overlay.setTargets([]);
    this.hover = undefined;
    this.setHover(null);
    G.bus.emit('board:hand', { on: true, sq, kind: p.kind, idea: H.idea, map: null });
    const map = await this.info.ask(sq);
    if (this.hand !== H || !this.active) return;
    H.map = map || new Map();
    const L = [...H.map.values()].filter((o) => o.ok);
    G.overlay.setTargets(
      L.map((o) => ({ to: o.to, kind: o.victim && !this.blind ? 'attack' : 'move', threats: [], support: [], theirs: [] })),
    );
    G.bus.emit('board:hand', { on: true, sq, kind: p.kind, idea: H.idea, map: H.map, ways: L.length });
    if (!L.length) p.no = 0.55;
    const under =
      G.input.device === 'kbm' && !G.run?.demo && !this.cursor && G.input.mouse.inside
        ? this.square(G.input.mouse.nx, G.input.mouse.ny)
        : null;
    this.hover = undefined;
    if (under !== null && under !== sq && this.walked !== true) this.setHover(under);
    else if (this.walked) {
      this.cursor = H.idea?.to ?? null;
      this.setHover(this.cursor);
    } else this.setHover(null);
  }
  /** Blindfolded you see nobody. You name a square: if one of yours stands there he answers, and you have him by the hand. You have to remember where they are */
  call(sq, p) {
    const here = p?.side === 'w',
      { bus } = this.G;
    bus.emit('board:call', { sq, here, x: sqX(sq), z: sqZ(sq), fate: here ? null : this.fates.get(sq) || null });
    if (here) this.take(sq);
    else bus.emit('board:nope', { sq, kind: null, side: null, hero: false });
  }
  /** and let him go again */
  drop() {
    const H = this.hand;
    if (!H) return;
    this.hand = null;
    this.G.overlay.setTargets(this.moves);
    this.cursor = this.walked ? H.sq : null;
    this.hover = undefined;
    this.G.bus.emit('board:hand', { on: false, sq: H.sq, kind: H.kind });
    this.setHover(this.cursor);
  }
  refuse(o) {
    const p = this.G.pieces.at(this.hand.sq);
    if (p) p.no = 0.55;
    this.G.bus.emit('board:refuse', { from: this.hand.sq, to: o.to, kind: this.hand.kind, no: o.no, by: o.by, best: o.best });
  }

  /** the lines on the board: who reaches the square you point at; or, as long as you point at nothing, what one of our own would like to do */
  draw() {
    const { overlay, pieces } = this.G,
      H = this.hand,
      sq = this.hover ?? null,
      m = sq !== null && !H ? this.byTo.get(sq) : null,
      w = this.wish,
      lines = [];
    if (H) {
      // he is in your hand: where he goes, and whom he helps from there
      const o = sq !== null ? H.map?.get(sq) : null,
        i = H.idea;
      if (o) {
        lines.push({ from: H.sq, to: sq, kind: H.kind, side: o.ok ? 'ours' : 'theirs', a: o.ok ? 0.95 : 0.5 });
        if (o.by && !this.blind) lines.push({ from: o.by.sq, to: sq, kind: o.by.kind, side: 'theirs' });
        if (o.no === 'better') lines.push({ from: H.sq, to: o.best, kind: H.kind, side: 'ours', a: 0.5 });
        if (o.ok) for (const q of o.helps) lines.push({ from: sq, to: q, kind: H.kind, side: 'ours', a: 0.45 });
      } else if (i) {
        lines.push({ from: i.from, to: i.to, kind: i.kind, side: 'ours', a: 0.7 });
        if (i.at !== i.to && i.why !== 'free') lines.push({ from: i.to, to: i.at, kind: i.kind, side: 'ours', a: 0.4 });
      }
      overlay.lines.set(lines);
      return;
    }
    const idea = !m && sq !== null && this.active && !this.blind ? this.ideas.find((x) => x.from === sq) : null;
    if (idea) {
      overlay.lines.set([
        { from: idea.from, to: idea.to, kind: idea.kind, side: 'ours', a: 0.9 },
        ...(idea.why === 'cover' || (idea.why === 'here' && !idea.who)
          ? [{ from: idea.to, to: idea.at, kind: idea.kind, side: 'ours', a: 0.5 }]
          : []),
      ]);
      return;
    }
    if (!m && this.reach) {
      const p = pieces.at(sq);
      for (const q of this.rays(sq, p.kind))
        lines.push({ from: sq, to: q, kind: p.kind, side: p.side === 'w' ? 'ours' : 'theirs', a: 0.5 });
    } else if (!m && sq === null && this.fresh) {
      for (const n of this.fresh.L)
        if (n.on && !n.open)
          for (const q of n.by.slice(0, 2)) lines.push({ from: q, to: n.sq, kind: pieces.at(q)?.kind, side: 'theirs', a: 0.9 });
    } else if (!m && w && this.active && !this.blind && !this.chalk.plan)
      lines.push({ from: w.from, to: w.to, kind: w.kind, side: 'ours', a: 0.7 });
    if (m && !this.blind) {
      for (const f of m.threats || []) if (f !== sq) lines.push({ from: f, to: sq, kind: pieces.at(f)?.kind, side: 'theirs' });
      for (const s of m.theirs || []) if (!m.threats?.includes(s.from)) lines.push({ from: s.from, to: sq, kind: s.kind, side: 'theirs' });
      for (const s of m.support || []) lines.push({ from: s.from, to: sq, kind: s.kind, side: 'ours' });
      for (const x of m.tied || []) lines.push({ from: x.by, to: x.king, kind: 'b', side: x.side === 'b' ? 'ours' : 'theirs', a: 0.62 }); // pinned: the line that holds him, through him to his king
    }
    overlay.lines.set(lines);
  }

  glow() {
    // who shines: you (gold), what you may strike (crimson), who hits the hovered square
    const { pieces } = this.G,
      H = this.hand,
      w = H || this.chalk.plan ? null : this.wish,
      t = this.G.time.rt;
    const m = !H && this.hover != null ? this.byTo.get(this.hover) : null,
      up = H?.map?.get(this.hover),
      hot = this.ideas;
    for (const [sq, p] of pieces.map) {
      let g = 0,
        c = 'neutral';
      if (p === pieces.hero) {
        g = this.active && !H ? 0.55 + 0.2 * Math.sin(this.G.time.rt * 2.4) : 0.25;
        c = 'ours';
      } else if (this.blind) {
        p.gTo = H?.sq === sq ? 0.8 : 0;
        if (p.gTo) p.glowColor = 'ours';
        continue;
      } else if (H) {
        if (sq === H.sq) {
          g = 0.85;
          c = 'ours';
        } else if (up?.by?.sq === sq) {
          g = 0.75;
          c = 'theirs';
        } else if (up?.no === 'urgent' && up.best === sq) {
          g = 0.6;
          c = 'ours';
        } else if (H.map?.get(sq)?.ok) {
          g = sq === this.hover ? 0.8 : 0.3;
          c = 'theirs';
        }
      } else if (this.active) {
        if (m && (m.threats?.includes(sq) || m.theirs?.some((s) => s.from === sq))) {
          g = 0.7;
          c = 'theirs';
        } else if (m && m.support?.some((s) => s.from === sq)) {
          g = 0.6;
          c = 'ours';
        } else if (m?.tied?.some((x) => x.from === sq)) {
          g = 0.34;
          c = 'neutral';
        } else if (this.byTo.has(sq)) {
          const m = this.byTo.get(sq),
            O = this.G.overlay;
          g =
            sq === this.hover
              ? 0.8
              : m.kind !== 'power'
                ? O.only
                  ? 0
                  : 0.28
                : O.only
                  ? O.only === m.power
                    ? 0.4
                    : 0
                  : O.many
                    ? 0.08
                    : 0.28;
          c = p.side === 'w' || this.byTo.get(sq).touch ? 'brilliant' : 'theirs';
        } else if (this.watches(sq)) {
          g = 0.7;
          c = 'theirs';
        } else if (sq === this.hover) {
          g = 0.42;
          c = p.side === 'w' ? 'ours' : 'theirs';
        } else if (this.way?.stops.some((x) => x.sq === sq && x.fight)) {
          g = 0.5;
          c = 'theirs';
        }
        if (!m && !w?.real && hot.length && sq !== this.hover)
          for (const x of hot)
            if (x.from === sq) {
              g = 0.3 + 0.16 * Math.sin(t * 2.6 + sq);
              c = 'ours';
            }
        if (!m && w) {
          if (sq === w.from) {
            g = 0.42 + 0.16 * Math.sin(t * 3.1);
            c = 'ours';
          } else if (sq === w.to || sq === w.hang?.sq) {
            g = 0.32 + 0.18 * Math.sin(t * (sq === w.to ? 3.1 : 5));
            c = 'theirs';
          }
        }
      }
      p.gTo = g;
      if (g > 0) p.glowColor = c;
    }
  }

  /** blindfolded: whoever you hold by the hand stands in the same warm light as you do */
  feel(rdt) {
    if (!this.blind && !this.handK) return;
    const p = this.blind && this.active && this.hand ? this.G.pieces.at(this.hand.sq) : null;
    if (p) this.held = p;
    const h = this.held,
      k = damp(this.handK || 0, p ? 1 : 0, p ? 7 : 3.2, rdt);
    this.handK = k < 0.004 && !p ? 0 : k;
    this.G.view.blindHand?.(h?.x || 0, h?.z || 0, 27, 0.9 * this.handK);
  }

  // The statues are alive. Who can reach you leans towards you; whoever you could strike leans away and trembles; you lean to where you point,
  // your own people reach out to the squares they cover for you, and so do the others. near: {att, king} from the flow, once per turn
  life(rdt) {
    const { pieces, flow, time } = this.G;
    if (this.blind || time.paused || !(flow?.name === 'board' || flow?.name === 'enemy')) return;
    const hero = pieces.hero;
    if (!hero || rdt <= 0) return;
    const H = this.active ? this.hand : null,
      m = this.active && !H && this.hover != null ? this.byTo.get(this.hover) : null,
      tx = m ? sqX(m.to) : 0,
      tz = m ? sqZ(m.to) : 0,
      t = time.rt,
      near = this.near || {};
    for (const [sq, p] of pieces.map) {
      if (this.carry.has(p)) continue;
      if (p.busy || !p.visible) {
        p.lx = p.lz = p.up = 0;
        continue;
      }
      {
        const u = H?.sq === sq ? 5.5 + 0.5 * Math.sin(t * 2.2) : 0;
        if (u || p.up) {
          p.up = damp(p.up || 0, u, 11, rdt);
          if (!u && p.up < 0.03) p.up = 0;
          p.y = p.up;
        }
      }
      // he raises his hand: two little hops on the spot, like somebody at school who knows it, then he leans over to where he would go, and waits
      const I = !H && !m && this.active && p.side === 'w' && p !== hero ? this.ideas.find((q) => q.from === sq) : null,
        c = I ? (t * 0.27 + sq * 0.37) % 1 : 1,
        hop = c < 0.075 ? Math.sin((Math.PI * c) / 0.075) * 3.4 : c < 0.13 ? Math.sin((Math.PI * (c - 0.075)) / 0.055) * 2.0 : 0;
      if (hop > 0 || p.hop) {
        p.y = (p.up || 0) + hop;
        if (!hop && p.hop) this.G.bus.emit('board:hop', { sq, x: p.x, z: p.z, kind: p.kind });
        p.hop = hop;
      }
      let x = 0,
        z = 0,
        q = 0,
        ax = hero.x,
        az = hero.z,
        k = 0;
      if (p === hero) {
        if (m) {
          ax = tx;
          az = tz;
          k = 0.05;
        }
      } else if (p.side === 'b') {
        const prey = this.active ? this.byTo.get(sq) : null,
          att = near.att?.has(sq);
        if (m && sq !== this.hover && (m.threats?.includes(sq) || m.theirs?.some((s) => s.from === sq))) {
          ax = tx;
          az = tz;
          k = 0.065;
        } else if (this.watches(sq)) {
          const n = this.fresh.L.find((x) => x.on && x.by?.includes(sq));
          ax = sqX(n.sq);
          az = sqZ(n.sq);
          k = 0.075;
        } else if (att) k = 0.045;
        if (prey && !prey.touch) {
          q = sq === this.hover ? 0.011 : 0.003;
          if (!att) k = sq === this.hover ? -0.07 : -0.03;
        }
        if (p.kind === 'k' && near.king) {
          q = Math.max(q, 0.007);
          if (!k) k = -0.04;
        }
      } else if (p.thanks > 0) {
        p.thanks -= rdt;
        k = 0.13 * Math.sin(Math.PI * Math.min(1, p.thanks / 1.5));
      } // a bow: he wears your colour now (run/favour.js)
      else if (m?.support?.some((s) => s.from === sq)) {
        ax = tx;
        az = tz;
        k = 0.06;
      } else if (!m && this.active && this.wish?.from === sq) {
        ax = sqX(this.wish.to);
        az = sqZ(this.wish.to);
        k = 0.05 + 0.02 * Math.sin(t * 3.1);
      } else if (I) {
        ax = sqX(I.to);
        az = sqZ(I.to);
        k = 0.012 + 0.15 * Math.max(0, Math.min(1, (c - 0.17) * 9, (0.8 - c) * 7));
      } else if (H?.sq === sq && this.hover != null && H.map?.has(this.hover)) {
        ax = sqX(this.hover);
        az = sqZ(this.hover);
        k = 0.06;
      } else if (near.cover?.has(sq)) k = 0.02;
      else if (p.favour) k = 0.014;
      if (k) {
        const dx = ax - p.x,
          dz = az - p.z,
          l = Math.hypot(dx, dz) || 1;
        x = (dx / l) * k;
        z = (dz / l) * k;
      }
      p.lx = damp(p.lx || 0, z, 6, rdt);
      p.lz = damp(p.lz || 0, -x, 6, rdt);
      const f = sq * 1.7;
      p.tiltX = p.lx + q * Math.sin(t * 43 + f);
      p.tiltZ = p.lz + q * Math.cos(t * 37 + f * 2.3);
      if (p.no > 0) {
        p.no -= rdt;
        p.tiltZ += 0.09 * Math.max(0, p.no / 0.55) * Math.sin(p.no * 34);
      } // clicked on, and it isn't his turn: he shakes his head
      if (p.kind === 'n') {
        const w = k > 0 ? pieces.facing(p, ax, az) : (p.home ?? (p.side === 'w' ? -0.8 : Math.PI - 0.8));
        p.ry += angleDiff(p.ry, w) * (1 - Math.exp(-3.4 * rdt));
      } // horses turn their heads
    }
  }

  update(rdt) {
    const { input, pieces, bus, overlay } = this.G;
    for (const p of pieces.map.values()) {
      const to = p.gTo || 0;
      if (Math.abs(p.glow - to) > 0.002) {
        p.glow = damp(p.glow, to, 12, rdt);
      }
    }
    if (this.G.time.paused) return;
    this.carry.move(rdt);
    this.grabs();
    this.chalk.move(rdt, overlay.fade);
    if (this.picking) {
      this.picks(rdt);
      return;
    }
    if (!this.active) return;
    if (this.tour) this.stepTour(rdt);
    this.glow();
    this.stepNews(rdt);
    if (this.deaf > 0) {
      this.deaf -= rdt;
      input.swallow();
      return;
    } // (whoever has just hurried him along with a click doesn't choose a square with it)
    if (this.G.run?.demo) return; // its own hand is playing: nobody touches the pieces
    if (this.carry.update(rdt)) return; // somebody hangs from the hand (carry.js)
    const down = this.info.canDown ? () => this.choose({ type: 'down' }) : null;
    if (this.chalk.update(rdt, down)) return; // the right button draws (chalk.js); only a click of it steps out of this body
    if (input.device === 'kbm' && input.mouse.moved && !input.mouse.overUI) {
      this.cursor = null;
      this.walked = false;
      this.setHover(this.square(input.mouse.nx, input.mouse.ny));
    }
    const st = input.aimStick,
      free = st?.active && Math.hypot(st.x, st.y) > 0.55;
    if (!free) this.freeT = this.freeN = 0;
    else if ((this.freeT -= rdt) <= 0) {
      this.freeT = this.freeN++ ? 0.13 : 0.32;
      this.walk(Math.abs(st.x) > 0.4 ? Math.sign(st.x) : 0, Math.abs(st.y) > 0.4 ? Math.sign(st.y) : 0);
    }
    if (input.nav.x || input.nav.y) {
      if (input.device === 'kbm' && (input.key('ShiftLeft') || input.key('ShiftRight'))) this.walk(input.nav.x, input.nav.y);
      else this.step(input.nav.x, input.nav.y);
    }
    if (this.blind) {
      if (input.pressed('listen')) bus.emit('board:listen', {});
      const p = this.hand && pieces.at(this.hand.sq);
      if (!p) this.breath = 0;
      else if ((this.breath -= rdt) <= 0) {
        this.breath = 1.6;
        this.G.view.pulse?.(p.x, p.z, { reach: 44, speed: 40, power: 1.15, col: [1, 0.86, 0.6] });
      }
    }
    const dn = !this.blind && input.down('threats'),
      hit = !this.blind && input.pressed('threats');
    if (hit || (dn && !this.thDn)) {
      this.thT = 0;
      this.thWas = this.thOn;
      this.thOn = !dn && !this.thWas;
    }
    if (dn) this.thT += rdt;
    else if (this.thDn && this.thT < 0.3 && !this.thWas) this.thOn = true;
    this.thDn = dn; /* held: as long as it is held. A tap: until the next tap, or until you have moved */
    const th = dn || !!this.thOn;
    if (th !== this.threats) {
      this.threats = th;
      overlay.showThreats(th);
      bus.emit('board:threats', { on: th });
    }
    if (
      this.hand &&
      !this.blind &&
      input.pressed('special') &&
      !input.buttonHit(2) &&
      this.hover != null &&
      this.hand.map?.has(this.hover)
    ) {
      const a = this.hand.sq,
        b = this.hover;
      this.drop();
      this.chalk.write(a, b);
      input.swallow();
      return;
    } // (without a mouse: he doesn't go now, it is written down)
    if (this.hand && (input.pressed('back') || (input.pressed('special') && !input.mouse.overUI))) {
      this.drop();
      input.swallow();
      return;
    }
    if (input.pressed('army') && this.info.canHold !== false) {
      this.choose({ type: 'hold' });
      return;
    }
    if (input.pressed('brilliant') && this.info.canBack) {
      this.choose({ type: 'back' });
      return;
    }
    if (input.pressed('special') && !input.mouse.overUI) {
      if (input.buttonHit(2) && !this.blind) {
        this.chalk.press(this.square(input.mouse.nx, input.mouse.ny));
        return;
      }
      if (down) {
        down();
        return;
      }
    }
    if (input.pressed('confirm') && !input.mouse.overUI && this.hand) {
      // he goes, or says why not; another one of ours; or nobody after all
      const H = this.hand,
        q = this.hover,
        o = q != null && H.map?.get(q),
        p = q != null ? pieces.at(q) : null;
      if (!H.map) return;
      if (o?.ok) this.choose({ type: 'order', order: o, idea: H.idea?.to === q ? H.idea : null });
      else if (o) this.refuse(o);
      else if (p?.side === 'w' && p !== pieces.hero && q !== H.sq) {
        this.take(q);
        this.carry.press(q);
      } else if (q !== H.sq || !this.carry.press(q, { again: true })) {
        this.drop();
        if (p && p === pieces.hero) this.carry.press(q, { mute: true });
      }
      return;
    }
    if (input.pressed('confirm') && !input.mouse.overUI) {
      const m = this.hover !== null && this.byTo.get(this.hover);
      if (!m && input.buttonHit(0) && !(this.hover !== null && pieces.at(this.hover)?.side === 'w')) this.chalk.wipe();
      if (m) this.choose({ type: 'move', move: m });
      else if (this.hover !== null) {
        const p = pieces.at(this.hover);
        if (this.info.ask && p !== pieces.hero && (this.blind || p?.side === 'w')) {
          if (this.blind) this.call(this.hover, p);
          else {
            const q = this.hover;
            this.take(q);
            this.carry.press(q);
          }
          return;
        }
        if (p !== pieces.hero || !this.carry.press(this.hover)) this.knock(this.hover);
      } else if (input.device === 'pad' || input.keyHit('Enter') || input.keyHit('Space')) this.step(0, 1);
    }
  }

  /** clicked on, and it isn't his turn, or not his place */
  knock(sq) {
    const { pieces, bus } = this.G,
      p = pieces.at(sq);
    if (p) p.no = 0.55;
    bus.emit('board:nope', { sq, kind: p?.kind || null, side: p?.side || null, hero: !!p && p === pieces.hero });
  }
  /** an open hand over whoever can be taken (carry.js) */
  grabs() {
    const { G } = this,
      p =
        this.active &&
        !this.blind &&
        !G.run?.demo &&
        G.input.device === 'kbm' &&
        !G.input.mouse.overUI &&
        this.hover != null &&
        !this.carry.on
          ? G.pieces.at(this.hover)
          : null,
      on = !!p && !this.byTo.has(this.hover) && (p === G.pieces.hero ? this.moves.length > 0 : p.side === 'w' && !!this.info.ask);
    if (on !== this.canGrab) {
      this.canGrab = on;
      document.documentElement.classList.toggle('cangrab', on);
    }
  }
  /** right stick, or Shift and the arrows: square by square, to look at anybody */
  walk(nx, ny) {
    const h = this.G.pieces.hero,
      from = this.cursor ?? this.hover ?? h?.sq;
    if (from == null) return;
    const f = file(from) + nx,
      r = rank(from) + ny;
    if (f < 0 || r < 0 || f > 7 || r > 7 || (!nx && !ny)) return;
    this.cursor = r * 8 + f;
    this.walked = true;
    this.setHover(this.cursor);
    bus_tick(this.G);
  }
  // controller / keys: jump between the squares you can really go to
  step(nx, ny) {
    const h = this.G.pieces.hero,
      H = this.hand;
    if (!h) return;
    const L = H ? [...(H.map?.values() || [])].filter((o) => o.ok) : [...this.moves, ...this.ideas.map((x) => ({ to: x.from }))];
    if (!L.length) return; // (whoever raises his hand can be reached as well)
    const R = this.G.run;
    if (this.cursor === null && !H && R?.first && !R.fights) {
      let w = null;
      for (const m of this.moves) if (m.victim && !m.boss && (!w || 'pnbrq'.indexOf(m.victim) < 'pnbrq'.indexOf(w.victim))) w = m;
      if (w) {
        this.walked = true;
        this.cursor = w.to;
        this.setHover(w.to);
        bus_tick(this.G);
        return;
      }
    } // the very first push: at the weakest one he can strike
    this.walked = true;
    const from = this.cursor ?? (H ? H.sq : h.sq),
      fx = file(from),
      fy = rank(from);
    let best = null,
      score = 1e9;
    for (const m of L) {
      if (m.to === this.cursor) continue;
      const dx = file(m.to) - fx,
        dy = rank(m.to) - fy,
        along = dx * nx + dy * ny,
        L = Math.hypot(dx, dy);
      if (along <= 0.01) continue;
      const s = L + (1 - along / (L * Math.hypot(nx, ny))) * 7;
      if (s < score) {
        score = s;
        best = m;
      }
    }
    if (!best && this.cursor === null) best = L[0];
    if (best) {
      this.cursor = best.to;
      this.setHover(best.to);
      bus_tick(this.G);
    }
  }
}
const bus_tick = (G) => G.bus.emit('ui:tick', {});
