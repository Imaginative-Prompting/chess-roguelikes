// What I own: the cards of this run, held like a hand beside the pause menu. The first one is me. The one you point at comes up in full size, and the ones that go with it rise a little.
import { h, setCls } from './dom.js';
import { powerCard, formCard, numLine } from './cards.js';
import { styleLine } from './styles.js';
import { goesWith, PAIRS } from '../run/pairs.js';

const W = 23.2,
  H = 38; // a card in full size (rem), the same as in ui.css

/** draws the hand into the pause menu; returns the wrapped cards */
export function hand(ui, layer) {
  const { G, nav } = ui,
    run = G.run;
  if (!run?.list) return [];
  const L = run.list(),
    box = h('hand', '', layer),
    goes = (a, b) =>
      a !== b &&
      (a.verb === b.verb ||
        PAIRS.some(([x, y, , no]) => !no && ((x === a.id && [y].flat().includes(b.id)) || (x === b.id && [y].flat().includes(a.id))))); // one family (a style counts them), or a pair that does something together
  const all = [{ me: true }, ...L.map((p) => ({ p, left: p.use === 'board' ? run.charges?.[p.id] : undefined }))],
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
    SW = innerWidth / rem,
    SH = innerHeight / rem;
  // the free part of the picture: right of the menu; on a narrow window it is a small hand at the bottom
  const slim = innerWidth < innerHeight * 1.3,
    x0 = slim ? 3 : 45,
    x1 = SW - 3,
    rows = all.length <= 8 ? 1 : all.length <= 16 ? 2 : 3,
    s = slim ? 0.36 : [0, 0.58, 0.5, 0.42][rows],
    w = W * s,
    hh = H * s,
    per = Math.ceil(all.length / rows),
    out = [];
  for (let r = 0, i = 0; r < rows; r++) {
    const m = Math.min(per, all.length - i),
      step = m > 1 ? Math.min(w * 0.93, (x1 - x0 - w) / (m - 1)) : 0,
      cy = slim ? SH - 10 : SH / 2 + (r - (rows - 1) / 2) * hh * 0.96,
      a = m > 1 ? Math.min(3.4, 17 / (m - 1)) : 0;
    for (let j = 0; j < m; j++, i++) {
      const c = all[i],
        q = j - (m - 1) / 2,
        cx = (x0 + x1) / 2 + q * step,
        y = cy + (q * a) ** 2 * 0.012 * step,
        e = h('hc', '', box);
      const card = c.me
        ? formCard(run.form, { me: true })
        : powerCard(c.p, {
            pair: goesWith(c.p.id, run.powers),
            n: c.p.n,
            left: c.left,
            style: styleLine(c.p, run.powers, 0),
            nums: numLine(c.p.id, c.p.n - 1, run),
          });
      e.append(card);
      e._c = c;
      e.dataset.nav = '';
      e.style.cssText = `left:${(cx - w / 2).toFixed(2)}rem;top:${(y - hh / 2).toFixed(2)}rem;width:${w.toFixed(2)}rem;height:${hh.toFixed(2)}rem;rotate:${(q * a).toFixed(2)}deg;--s:${s};--i:${i};--r:${(-q * a).toFixed(2)}deg`;
      // in full size it still has to fit into the picture
      const k = slim ? 0.8 : 1,
        big = (v, half, max) => Math.max(half + 1, Math.min(max - half - 1, v)) - v;
      e.style.setProperty('--k', k);
      e.style.setProperty('--dx', big(cx, (W * k) / 2, SW).toFixed(2) + 'rem');
      e.style.setProperty('--dy', big(y, (H * k) / 2, SH).toFixed(2) + 'rem');
      e._focus = () => {
        G.bus.emit('ui:card', {});
        for (const o of out) {
          setCls(o, 'goes', !!(c.p && o._c.p && goes(c.p, o._c.p)));
          setCls(o, 'aside', o !== e);
        }
      };
      e._blur = () => {
        for (const o of out) {
          setCls(o, 'goes', false);
          setCls(o, 'aside', false);
        }
      };
      e.addEventListener('pointerleave', (ev) => {
        if (nav.cur === e && !ev.relatedTarget?.closest?.('.hc')) nav.focus(null, true);
      });
      out.push(e);
    }
  }
  G.bus.emit('ui:hand', { n: out.length });
  return out;
}
