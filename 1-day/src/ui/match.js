// The match: three games, one point each, written down as it has always been done. A win 1, a draw ½ (he held out his hand, and you took it), a loss 0
import { h, setCls, rem } from './dom.js';

export const half = (x) => (x === 0.5 ? '½' : Number.isInteger(x) ? String(x) : `${Math.floor(x)}½`);
export const sum = (L) => L.reduce((a, b) => a + b, 0);
/** what a run was worth, game by game: from the run itself, the rest from how far it went. {points, level, won} */
export function pointsOf(b) {
  const P = [];
  for (let i = 0; i < b.level; i++) P.push(Number.isFinite(b.points?.[i]) ? b.points[i] : i + 1 < b.level || b.won ? 1 : 0);
  return P;
}
/** the crosstable. Games that were never played stay empty */
export function crosstable(P) {
  const row = (name, cls, f) =>
      `<b class="${cls}">${name}</b>${[0, 1, 2].map((i) => `<span class="${i < P.length ? '' : 'no'}${P[i] === 0.5 ? ' dr' : ''}">${i < P.length ? half(f(P[i])) : ''}</span>`).join('')}<em>${half(f === you ? sum(P) : P.length - sum(P))}</em>`,
    you = (x) => x,
    he = (x) => 1 - x;
  return `<div class="xt num"><b></b><i>I</i><i>II</i><i>III</i><i></i>${row('White', 'gold', you)}${row('Black', 'crim', he)}</div>`;
}

/** HE OFFERS A DRAW (S2: fight {t: 'draw', on}): two answers stand in the world and no menu. Beside his open hand what it means to take it, over his head what it means to strike. The ring in the floor that fills is S2's.
 *  on: offer {ent, x, z, r, time} he kneels · open: from now on you can answer · p {p 0..1} you stand in it · agreed · declined {by} */
export function createOffer(ui) {
  const { G, root } = ui;
  let o = null;
  const L = h(
      'offer',
      `<div class="of take"><i class="ln"></i><b class="hf disp">½</b><div class="tx"><b class="disp">Take his hand</b><span>A draw. The next game, but no cards</span></div></div><div class="of hit"><div class="tx"><b class="disp">Strike him</b><span>Play on. Beat him, and he leaves a rare card</span></div></div>`,
      root,
    ),
    take = L.children[0],
    hit = L.children[1];
  const end = (cls) => {
    if (!o) return;
    o = null;
    L.className = 'offer on ' + cls;
    setTimeout(
      () => {
        if (!o) L.className = 'offer';
      },
      cls === 'yes' ? 320 : 450,
    );
  };
  G.bus.on('fight', (e) => {
    if (e.t === 'end' || e.t === 'start') {
      end('gone');
      return;
    }
    if (e.t === 'scene' && e.on) ui.screens?.hush();
    if (e.t !== 'draw') return;
    if (e.on === 'offer') {
      ui.screens?.hush();
      o = { ent: e.ent, x: e.x, z: e.z, side: 0 };
      L.className = 'offer';
    } else if (e.on === 'open' && o) {
      if (e.x !== undefined) {
        o.x = e.x;
        o.z = e.z;
      }
      L.className = 'offer';
      o.up = o.new = true;
      o.at = performance.now();
      frame();
      void L.offsetWidth;
      L.className = 'offer on';
    } else if (e.on === 'p' && o) {
      setCls(L, 'in', e.p > 0.01);
    } else if (e.on === 'agreed') end('yes');
    else if (e.on === 'declined') end('gone');
  });
  G.bus.on('run:start', () => {
    o = null;
    L.className = 'offer';
  });
  /** what somebody covers of the picture (metres of the room; r around him, h high): left, top, right, bottom */
  const body = (x, y, z, r, h, at) => {
    const P = ui.project;
    let p = P(x + at.X, y, z + at.Z);
    const X = p.x,
      f = p.y,
      w = Math.abs(P(x + at.X + r, y, z + at.Z).x - X);
    p = P(x + at.X, y + h, z + at.Z);
    return [Math.min(X, p.x) - w, p.y, Math.max(X, p.x) + w, f];
  };
  /** the words go along: beside the hand, on the side where the king is not. Do you stand there, or does the picture end there, then under it, on the other side, above it. Nothing leaves the picture or lies on the keys, your powers, the little board.
   *  The other ones hang over his head */
  function frame() {
    if (!o?.up) return;
    if (performance.now() - o.at < 650) o.new = true; // the lens is still on its way back from his face: their place is chosen from where it arrives, and only then do they appear (ui.css, offerin)
    const at = ui.hud.over(o.ent),
      u = rem(),
      P = ui.project,
      S = ui.screens,
      k = o.new ? 1 : 0.2,
      clampY = (y) => Math.max(14 * u, Math.min(innerHeight - 15 * u, y));
    let p = P(o.x + at.X, 0.8, o.z + at.Z);
    const hx = p.x,
      hy = p.y;
    p = P(o.ent.x + at.X, (o.ent.y || 0) + (o.ent.height || 5) * 0.86, o.ent.z + at.Z);
    const kx = p.x,
      ky = p.y;
    if (!o.side) o.side = hx < kx - 2 * u || (Math.abs(hx - kx) <= 2 * u && hx < innerWidth / 2) ? -1 : 1;
    if (o.u !== u) {
      o.u = u;
      o.w = 5.2 * u + take.lastChild.offsetWidth;
      o.t = { w: o.w / 2.4, hh: 5 * u };
      o.h = { e: hit };
      take.style.width = o.w.toFixed(1) + 'px';
      o.bar = ui.hud.hp.el.getBoundingClientRect().right + 2 * u;
    }
    o.t.keys = o.h.keys = undefined;
    const w = o.w / 2,
      low = P(o.x + at.X, 0, o.z + at.Z + 2.3).y - hy + 3.1 * u,
      high = P(o.x + at.X, 0, o.z + at.Z - 2.3).y - hy - 3.1 * u,
      wide = (s) => s * (Math.max(10 * u, s * (P(o.x + at.X + s * 2.3, 0, o.z + at.Z).x - hx) + 1.2 * u) + w), // beside the ring, not on its line
      mid = (s, m, x, y, b) => Math.max(m, S.left(s, b), Math.min(innerWidth - m, S.right(s, y), x));
    const at4 = [
      [wide(o.side), 0, o.side, 0],
      [0, low, 0, 1.5],
      [wide(-o.side), 0, -o.side, 4],
      [0, high, 0, 5],
    ].map(([x, y, side, v]) => {
      let Y = clampY(hy + y),
        X = mid(o.t, w + 2.4 * u, hx + x, Y, Y + 2.5 * u);
      if (X - w > o.bar) Y = Math.max(Y, Math.min(innerHeight - 10.5 * u, hy + y));
      /* (beside your life it may stand lower) */ return {
        x: X,
        y: Y,
        side,
        v,
        off: (Math.abs(X - hx - x) * (side ? 1 : 0.15) + Math.abs(Y - hy - y)) / u,
      };
    });
    if (o.new || at4[o.i].off > 4) {
      const on = (q, R) =>
          (Math.max(0, Math.min(q.x + w, R[2]) - Math.max(q.x - w, R[0])) *
            Math.max(0, Math.min(q.y + 2.5 * u, R[3]) - Math.max(q.y - 2.5 * u, R[1]))) /
          u /
          u,
        h = o.new && ui.hud.S?.hero,
        K = o.ent,
        dx = o.x - K.x,
        dz = o.z - K.z,
        L = Math.hypot(dx, dz) || 1,
        R = [
          [body(K.x, 0, K.z, 2, 5, at), 0.1],
          [body(K.x + dx * 0.63 + (dz / L) * 0.95, 2, K.z + dz * 0.63 - (dx / L) * 0.95, 1.4, 2.9, at), 0.35],
          [body(o.x, 0, o.z, 1.4, 1.2, at), 0.35],
        ];
      if (h) R.push([body(h.x, h.y || 0, h.z, 0.7, 2.2, at), 1]); // he, his face (bent down to you, always at the same place), his hand, you
      let b = 1e9;
      at4.forEach((q, i) => {
        const v = R.reduce((s, [r, k]) => s + on(q, r) * k, q.v + q.off);
        if (v < b) {
          b = v;
          o.i = i;
        }
      });
    }
    const q = at4[o.i];
    o.new = false;
    o.dx = (o.dx || 0) + (q.x - hx - (o.dx || 0)) * k;
    o.dy = (o.dy || 0) + (q.y - hy - (o.dy || 0)) * k;
    setCls(take, 'lf', q.side < 0);
    setCls(take, 'un', !q.side);
    take.style.transform = `translate(${(hx + o.dx - w).toFixed(1)}px,${(hy + o.dy).toFixed(1)}px)`;
    const ty = hy + o.dy,
      l = 14 * u;
    let sy = Math.max(16 * u, Math.min(ty - 9 * u, ky)),
      sx = mid(o.h, l, kx, sy, sy);
    if (sy > ty - 6 * u) {
      sx = hx - (q.side || o.side) * 20.5 * u;
      sy = ty;
      if (Math.abs(mid(o.h, l, sx, sy, sy) - sx) > u) {
        sx = mid(o.h, l, hx, sy, sy);
        sy = ty + 12 * u;
      }
    } // his head is above the picture (you stand far away): then on the other side of the hand, or below it
    o.ex = (o.ex || 0) + (sx - kx - (o.ex || 0)) * k;
    o.ey = (o.ey || 0) + (sy - ky - (o.ey || 0)) * k;
    hit.style.transform = `translate(${(kx + o.ex).toFixed(1)}px,${(ky + o.ey).toFixed(1)}px)`;
  }
  return {
    frame,
    get open() {
      return !!o;
    },
  };
}
