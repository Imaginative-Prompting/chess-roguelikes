// Small helpers for DOM on top of the picture. Nothing here is written twice into the page if it didn't change.
import { icon } from './icons.js';
export function h(cls, html = '', parent = null, tag = 'div') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  if (parent) parent.append(e);
  return e;
}
/** one rem in pixels: the page grows with the window, by width or by height, whichever is less (ui.css, html) */
let remPx = 0,
  remT = 0;
export const rem = () => {
  const t = performance.now();
  if (!remPx || t - remT > 400) {
    remT = t;
    remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || innerWidth / 120;
  }
  return remPx;
};
// (what one of the two has written the other one has to know: else a text that came as HTML can never be cleared with setText(e, ''))
export function setText(e, s) {
  if (e._t !== s) {
    e._t = s;
    e._h = undefined;
    e.textContent = s;
  }
}
export function setHTML(e, s) {
  if (e._h !== s) {
    e._h = s;
    e._t = undefined;
    e.innerHTML = s;
  }
}
export function setCls(e, c, on) {
  on = !!on;
  const k = '_c_' + c;
  if (e[k] !== on) {
    e[k] = on;
    e.classList.toggle(c, on);
  }
}
export function setVar(e, n, v) {
  const k = '_v' + n;
  if (e[k] !== v) {
    e[k] = v;
    e.style.setProperty(n, v);
  }
}
export function setClip(e, p) {
  const v = Math.round((1 - p) * 1000) / 10;
  if (e._p !== v) {
    e._p = v;
    e.style.clipPath = `inset(0 ${v}% 0 0)`;
  }
}

const MOUSE = (b) =>
  `<svg viewBox="0 0 26 36"><rect x="2" y="2" width="22" height="32" rx="11" fill="rgba(14,13,12,.6)" stroke="#f1e8d5" stroke-opacity=".7" stroke-width="2"/><path d="${b === 'RMB' ? 'M14 3.500A9.500 9.500 0 0 1 22.500 13V15H14Z' : 'M12 3.500A9.500 9.500 0 0 0 3.500 13V15H12Z'}" fill="#e8c26a"/></svg>`;
// What is printed on the thing in your hands: other pads have shapes, or A and B the other way round, and a French keyboard has a Z where others have a W
const PG = (d) => `<svg class="pg" viewBox="0 0 24 24"><path d="${d}"/></svg>`,
  LINES = PG('M4 6.500H20M4 12H20M4 17.500H20'),
  VIEW = PG('M3.500 3.500H15V15H3.500ZM9 18.500V20.500H20.500V9H18.500');
/** the two arrow keys, drawn (every font has other ones) */
export const arrows = () =>
  `<span class="key arr">${PG('M16.500 4V20L6 12Z')}</span><span class="key arr">${PG('M7.500 4V20L18 12Z')}</span>`;
const PADS = {
  '': { START: LINES, BACK: VIEW },
  sony: {
    A: PG('M5 5L19 19M19 5L5 19'),
    B: PG('M12 3.800A8.200 8.200 0 1 1 11.990 3.800Z'),
    X: PG('M4.500 4.500H19.500V19.500H4.500Z'),
    Y: PG('M12 3.600L21 19H3Z'),
    LB: 'L1',
    RB: 'R1',
    LT: 'L2',
    RT: 'R2',
    START: LINES,
    BACK: 'Share',
  },
  nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', START: '+', BACK: '–' },
};
const make = (G) => {
  const id = (G.input.pad?.id || '').toLowerCase();
  return /054c|dualsense|dualshock|playstation|^wireless controller/.test(id)
    ? 'sony'
    : /057e|nintendo|joy-con|^pro controller/.test(id)
      ? 'nintendo'
      : '';
};
const printed = {};
if (typeof navigator !== 'undefined')
  navigator.keyboard
    ?.getLayoutMap?.()
    .then((m) => {
      for (const [c, v] of m) if (/^[a-z]$/i.test(v)) printed[c] = v.toUpperCase();
      if (globalThis.G?._hints) rehint(globalThis.G);
    })
    .catch(() => {});
/** the letter on this key, wherever the keyboard was made: keyName('KeyW') -> 'W', in France 'Z' */
const keyName = (code) => printed[code] || code.replace(/^Key|^Digit/, '');
export const keyCap = (code) => `<span class="key">${/^(Key|Digit)/.test(code) ? keyName(code) : code}</span>`;
/** a button of the controller by its usual name: A B X Y LB RB LT RT START BACK, L and R are the sticks */
export const padCap = (G, b) => {
  const l = PADS[make(G)][b] || b;
  return `<span class="key pad${l.length > 1 && l[0] !== '<' ? ' wide' : ''}">${l}</span>`;
};
/** the same as a word, for a sentence */
export const keyWord = (G, action) => {
  const g = G.input.glyph(action);
  if (g.type === 'pad') {
    const l = PADS[make(G)][g.label] || g.label;
    return l[0] === '<' ? { A: 'cross', B: 'circle', X: 'square', Y: 'triangle' }[g.label] || g.label : l;
  }
  return g.type === 'key' && g.label.length === 1 ? keyName(G.input.bindings[action].keys[0]) : g.label;
};
/** the picture of a button for an action, for the device in the player's hands */
export function keyHTML(G, action, device) {
  const g = G.input.glyph(action, device);
  if (g.type === 'mouse') return `<span class="key mouse">${MOUSE(g.label)}</span>`;
  if (g.type === 'pad') return padCap(G, g.label);
  return `<span class="key">${g.label.length === 1 ? keyName(G.input.bindings[action].keys[0]) : g.label}</span>`;
}
/** an element whose key pictures follow the device: hint(G, 'army', 'Let the army move') */
export function hint(G, action, label, cls = 'hint') {
  const e = h(cls);
  const w = () => setHTML(e, keyHTML(G, action) + `<span>${label}</span>`);
  w();
  (G._hints ||= new Set()).add(w);
  return e;
}
export function rehint(G) {
  for (const f of G._hints || []) f();
}
export { icon };
