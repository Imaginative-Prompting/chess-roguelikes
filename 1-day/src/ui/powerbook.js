// Powers side by side as one page of an old chess book: little diagrams, and beside them the whole card of the one you point at. It plays its idea.
//   powerBook(menu, {title, sub, groups: [[heading, list]], n(x) how often it is taken, go(x), text(x), known(x), foe: true = his})
import { h, setCls, setHTML } from './dom.js';
import { diagram } from './diagram.js';
import { powerCard } from './cards.js';
import { esc } from './text.js';

export function powerBook(menu, o) {
  const p = menu.panel(o.title, 'pbook' + (o.foe ? ' foe' : '')),
    W = h('pbw', '<div class="pbl"></div><div class="pbr"></div>', p),
    [L, R] = W.children,
    all = [],
    { nav } = menu;
  let cur = null,
    first = null;
  if (o.sub) {
    const s = h('pbs', o.sub);
    p.insertBefore(s, W);
  }
  const side = (x, known) => {
    if (cur === x) return;
    cur = x;
    R.replaceChildren();
    const e = powerCard(
      {
        ...x,
        name: known ? x.name : 'Not met yet',
        text: known ? (o.text ? o.text(x) : x.text) : 'It is still waiting for you in one of the games.',
        id: known ? x.id : '?',
        icon: known ? x.icon : 'board',
      },
      {},
    );
    e.classList.add('focus', 'lone');
    if (!known) e.classList.add('blank');
    R.append(e);
    h('pbn', '', R);
    note();
  };
  const note = () => {
    const e = R.querySelector('.pbn');
    if (!e || !cur) return;
    const n = o.n?.(cur) || 0,
      m = cur.max || 1;
    setHTML(e, !o.go ? o.note?.(cur) || '' : n ? (o.foe ? 'He carries it' : m > 1 ? `Taken ${n} of ${m} times` : 'Taken') : '');
  };
  const mark = () => {
    for (const [t, x] of all) {
      const n = o.n?.(x) || 0;
      setCls(t, 'on', n > 0);
      const b = t.querySelector('.n');
      if (n > 1) (b || h('n', '', t, 'span')).textContent = n;
      else b?.remove();
    }
    note();
  };
  for (const [head, list] of o.groups) {
    const known = (x) => !o.known || o.known(x),
      k = o.known ? list.filter(known).length : 0;
    h('pbh', `<span>${esc(head)}</span>${o.known ? `<b class="num">${k} of ${list.length}</b>` : ''}`, L);
    const g = h('pbg', '', L);
    for (const x of list) {
      const ok = known(x),
        t = h(`tile ${x.rarity}${ok ? '' : ' blank'}`, `<div class="dia">${ok ? diagram(x.id) : ''}</div>`, g);
      t.dataset.nav = '';
      t.setAttribute('aria-label', x.name);
      t._focus = () => side(x, ok);
      t._go = () => {
        if (!o.go || !ok) return;
        o.go(x);
        mark();
      };
      all.push([t, x]);
      first ||= t;
    }
  }
  mark();
  menu.foot(p);
  const on = all.find(([, x]) => o.n?.(x))?.[0] || first;
  nav.open(p, { first: on, back: () => menu.shut() });
  if (on) on._focus();
  return p;
}
