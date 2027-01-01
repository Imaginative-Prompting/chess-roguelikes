// The great games you have been in, as one page of an old chess book: each a diagram of the moment you stepped in, and the one you point at is played to its end
// as it was, move by move. Those you haven't met yet show only their year and their place.   boardSVG(fen, hero) = a whole board in the look of the cards.
import { h, setHTML, setCls, icon } from './dom.js';
import { FIG } from './icons.js';
import { esc } from './text.js';
import { Pos, mvFrom, mvTo, mvFlags, F_EP, F_CASTLE } from '../chess/rules.js';
import { GREATS } from '../run/greats.js';

const S = 50,
  px = (s) => `transform:translate(${(s & 7) * S}px,${(7 - (s >> 3)) * S}px)`,
  to64 = (s) => (s & 7) | ((s >> 4) << 3);
let uid = 0;
const man = (c, s, me) =>
  `<g class="${me ? 'ph_' : c < 'a' ? 'pw_' : 'pb_'} man" data-s="${s}" style="${px(s)}"><g transform="translate(2.4 2) scale(.94)">${FIG[c.toLowerCase()]}</g></g>`;
function boardSVG(fen, hero = -1) {
  let sq = '',
    L = '',
    s = 56;
  for (let i = 0; i < 64; i++) if (!((i + (i >> 3)) & 1)) sq += `M${(i & 7) * S} ${(7 - (i >> 3)) * S}h${S}v${S}h-${S}Z`;
  for (const c of fen.split(' ')[0]) {
    if (c === '/') s -= 16;
    else if (c > '0' && c < '9') s += +c;
    else L += man(c, s, s++ === hero);
  }
  return `<svg class="dg full" viewBox="0 0 400 400" aria-hidden="true"><defs><pattern id="bgh${++uid}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7"/></pattern></defs><path class="dk" fill="url(#bgh${uid})" d="${sq}"/><path class="way"/>${L}</svg>`;
}

/** 'Fischer – Spassky, game six' and no name -> what is big, what stands under it */
export const headline = (g) => {
  const [who, extra] = g.who.split(/, (?=game )/);
  return { big: g.name || who, who: g.name ? g.who : extra ? extra[0].toUpperCase() + extra.slice(1) : '', where: g.where };
};
const year = (g) => +g.where.match(/\d{4}/)[0];

const lines = new Map();
/** the moves as they were played, with all a picture needs: [{n, w, san, from, to, out: who is gone, rook: [from, to]}] */
function moves(g) {
  if (lines.has(g.id)) return lines.get(g.id);
  const p = new Pos(g.fen),
    L = [];
  let n = g.move;
  for (const u of g.next) {
    const m = p.find(u);
    if (!m) break;
    const w = !p.stm,
      f = mvFlags(m),
      from = to64(mvFrom(m)),
      to = to64(mvTo(m));
    L.push({
      n,
      w,
      san: p.san(m),
      from,
      to,
      out: f & F_EP ? (from & 56) | (to & 7) : to,
      rook: f & F_CASTLE ? (to > from ? [to + 1, to - 1] : [to - 2, to + 1]) : null,
    });
    p.make(m);
    if (!w) n++;
  }
  lines.set(g.id, L);
  return L;
}
/** plays it on a board drawn by boardSVG, again and again. said(move | null) */
function play(host, g, said) {
  const L = moves(g);
  let i = 0,
    t = 0,
    on = true;
  const draw = () => {
      host.innerHTML = boardSVG(g.fen, g.hero);
      i = 0;
      said(null);
    },
    at = (s) => [...host.querySelectorAll('.man')].find((e) => +e.dataset.s === s && !e.classList.contains('gone'));
  const go = () => {
    if (!on) return;
    if (!host.isConnected) {
      on = false;
      return;
    }
    if (i >= L.length) {
      host.classList.add('turn');
      t = setTimeout(() => {
        host.classList.remove('turn');
        draw();
        t = setTimeout(go, 1300);
      }, 420);
      return;
    }
    const m = L[i++],
      e = at(m.from),
      v = at(m.out),
      put = (el, s) => {
        el.dataset.s = s;
        el.style.transform = `translate(${(s & 7) * S}px,${(7 - (s >> 3)) * S}px)`;
      };
    if (v && v !== e) v.classList.add('gone');
    if (e) {
      e.parentNode.append(e);
      put(e, m.to);
    }
    if (m.rook) {
      const r = at(m.rook[0]);
      if (r) put(r, m.rook[1]);
    }
    const c = (s) => `${(s & 7) * S + 25} ${(7 - (s >> 3)) * S + 25}`;
    host.querySelector('.way').setAttribute('d', `M${c(m.from)}L${c(m.to)}`);
    said(m);
    t = setTimeout(go, i >= L.length ? 3400 : 1050);
  };
  draw();
  t = setTimeout(go, 1500);
  return {
    stop() {
      on = false;
      clearTimeout(t);
    },
  };
}

export function greatsPage(menu, done) {
  const { nav, G } = menu,
    seen = G.settings.get('greats') || [],
    all = Object.values(GREATS).sort((a, b) => year(a) - year(b)),
    p = menu.panel('Great games', 'pbook greats'),
    W = h(
      'pbw',
      '<div class="grg"></div><div class="grr"><div class="bd dia"></div><div class="nm disp"></div><div class="wh"></div><div class="pl"></div><div class="mv"></div></div>',
      p,
    ),
    [Lt, R] = W.children,
    [bd, nm, wh, pl, mv] = R.children;
  let cur = null,
    run = null,
    first = null;
  p.insertBefore(
    h(
      'pbs',
      `Now and then one of your games is one of these. You have been in <b class="num">${all.filter((g) => seen.includes(g.id)).length}</b> of <span class="num">${all.length}</span>.`,
    ),
    W,
  );
  const show = (g, ok) => {
    if (cur === g) return;
    cur = g;
    run?.stop();
    run = null;
    const H = headline(g);
    setCls(R, 'blank', !ok);
    setCls(go, 'off', !ok);
    bd.innerHTML = ok ? '' : boardSVG('8/8/8/8/8/8/8/8');
    setHTML(nm, ok ? esc(H.big) : 'Not met yet');
    setHTML(wh, ok ? esc(H.who) : 'It is still waiting for you.');
    setHTML(pl, `${esc(H.where)}${ok ? `<span class="dim">&ensp;·&ensp;you come in on move ${g.move}</span>` : ''}`);
    setHTML(mv, '');
    if (ok) run = play(bd, g, (m) => setHTML(mv, m ? `${m.n}${m.w ? '.' : '…'} ${esc(m.san)}` : ''));
  };
  const go = h('btn', icon('run') + 'Play it', null, 'button');
  go.dataset.nav = '';
  go._go = () => {
    if (!cur || !seen.includes(cur.id)) return G.bus.emit('board:nope', {});
    const g = cur;
    run?.stop();
    while (menu.panels.length) menu.shut();
    done({
      mode: 'practice',
      practice: { what: 'level', level: g.level, form: 'p', enemy: 'n', powers: [], elite: null, blindfold: false, great: g.id },
    });
  };
  nav.tip(go, () => ({ icon: 'run', title: 'Be in it again', text: 'As practice: you cannot die, and the game goes on as it did.' }));
  for (const g of all) {
    const ok = seen.includes(g.id),
      t = h(
        'gt' + (ok ? '' : ' blank'),
        `<div class="dia">${boardSVG(ok ? g.fen : '8/8/8/8/8/8/8/8', g.hero)}</div><span class="num">${year(g)}</span>`,
        Lt,
      );
    t.dataset.nav = '';
    t.setAttribute('aria-label', ok ? g.name || g.who : g.where);
    t._focus = () => show(g, ok);
    t._go = () => {
      if (ok) nav.focus(go);
    };
    if (ok) first ||= t;
  }
  menu.foot(p, [go]);
  nav.open(p, {
    first: first || Lt.firstElementChild,
    back: () => {
      run?.stop();
      menu.shut();
    },
  });
  (first || Lt.firstElementChild)._focus();
  return p;
}
