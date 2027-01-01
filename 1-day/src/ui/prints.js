// Small photographs of the best moments of a game, taken while you played (G.photo). When the game is over they fall on the table, and they stay in the scorebook.
//   developed(list)               list = [{canvas | src, text}] -> [{src, text}] small enough to be kept
//   prints(list, {bus, delay})    a row of them; point at one and it is picked up
//   album(list, {bus})            a page of the scorebook, the photographs glued in, and what they show written beside them
//   keep(t, list) / kept(t)       with the game of that time, for the last dozen games
import { h, setCls } from './dom.js';
import { esc } from './text.js';

const KEY = 'passed-pawn-print-',
  GAMES = 12,
  TURN = [-4.2, 2.6, -1.6],
  LEAN = [-3.2, 2.4, -1.4];
export function developed(list, w = 480, q = 0.74) {
  return (list || [])
    .map((p) => {
      const c = p.canvas || p.src || p.img || p.url,
        text = p.text || p.caption || '';
      if (!c) return null;
      if (typeof c === 'string') return { src: c, text };
      try {
        const k = document.createElement('canvas'),
          f = Math.min(1, w / c.width);
        k.width = Math.round(c.width * f);
        k.height = Math.round(c.height * f);
        const x = k.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(c, 0, 0, k.width, k.height);
        return { src: k.toDataURL('image/jpeg', q), text };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .slice(0, 3);
}
export function keep(t, list) {
  if (!list.length) return;
  try {
    localStorage.length;
  } catch {
    return;
  } // a browser that keeps nothing
  const mine = () =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY))
      .sort((a, b) => +b.slice(KEY.length) - +a.slice(KEY.length));
  for (let room = GAMES; room > 0; room = Math.floor(room / 2))
    try {
      localStorage.setItem(KEY + t, JSON.stringify(list));
      for (const k of mine().slice(GAMES)) localStorage.removeItem(k);
      return;
    } catch {
      for (const k of mine().slice(Math.floor(room / 2))) localStorage.removeItem(k);
    } // the drawer is full: the old ones go first
}
export const kept = (t) => {
  try {
    return JSON.parse(localStorage.getItem(KEY + t) || '[]');
  } catch {
    return [];
  }
};

// the edge of the paper, as photographs had it when tournaments still had smoke in them
let edge = '';
const deckle = () => {
  if (edge) return edge;
  const P = [],
    R = (() => {
      let s = 7;
      return () => (s = (s * 16807) % 2147483647) / 2147483647;
    })(),
    side = (n, f) => {
      for (let i = 0; i < n; i++) {
        P.push(f((i + 0.15) / n, 0.2 + 0.5 * R()), f((i + 0.5) / n, 0.75 + 0.6 * R()));
      }
    };
  side(40, (u, d) => [u * 100, d * 0.62]);
  side(34, (u, d) => [100 - d * 0.55, u * 100]);
  side(40, (u, d) => [100 - u * 100, 100 - d * 0.62]);
  side(34, (u, d) => [d * 0.55, 100 - u * 100]);
  return (edge = `polygon(${P.map(([x, y]) => x.toFixed(2) + '% ' + y.toFixed(2) + '%').join(',')})`);
};
const short = (t) => t.replace(/^Move \d+\. /, '');
function one(p, i, bus, caption) {
  const e = h(
    'print',
    `<div class="pa"><div class="ph"><img alt="" draggable="false"></div>${caption ? `<div class="pt">${esc(short(p.text))}</div>` : ''}</div>`,
  );
  e.querySelector('img').src = p.src;
  e.firstElementChild.style.clipPath = deckle();
  e.dataset.nav = '';
  e.setAttribute('aria-label', p.text);
  const up = (on) => {
    if (on === e.classList.contains('up')) return;
    if (on) bus?.emit('ui:print', { up: true });
    setCls(e, 'up', on);
  };
  e._focus = () => up(true);
  e._blur = () => up(false);
  e.addEventListener('pointerleave', () => up(false));
  e.addEventListener('pointerenter', () => {
    if (e.classList.contains('focus')) up(true);
  });
  e._go = () => {};
  const t = short(p.text).length,
    w = e.querySelector('.pt');
  if (w && t > 24) w.style.fontSize = Math.max(1.12, (1.52 * 24) / t).toFixed(2) + 'rem';
  return e;
}
/** home: called when the mouse has left them again (the focus goes back to the button) */
export function prints(list, { bus, delay = 0.9, home = null } = {}) {
  const box = h('prints');
  list.slice(0, 3).forEach((p, i, L) => {
    const e = one(p, i, bus, true),
      at = delay + i * 0.38;
    e.style.setProperty('--r', TURN[i] + 'deg');
    e.style.setProperty('--dl', at + 's');
    e.style.setProperty('--ox', ['34%', '50%', '78%'][i + 3 - L.length]);
    box.append(e);
    if (home) {
      e.addEventListener('pointerleave', home);
      e._go = home;
    }
    setTimeout(
      () => {
        if (e.isConnected) bus?.emit('ui:print', {});
      },
      (at + 0.24) * 1000,
    );
  });
  return box;
}
export function album(list, { bus } = {}) {
  const box = h('album');
  list.slice(0, 3).forEach((p, i) => {
    const r = h('row' + (i % 2 ? ' alt' : ''), '', box),
      e = one(p, i, bus, false);
    e.style.setProperty('--r', LEAN[i] + 'deg');
    e.style.setProperty('--ox', i % 2 ? '85%' : '15%');
    e.style.setProperty('--oy', ['12%', '50%', '88%'][i]);
    r.append(e);
    h('say', esc(p.text), r);
    h('tape', '', e);
  });
  return box;
}
