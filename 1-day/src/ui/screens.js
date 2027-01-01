// The moments between playing: level intro, the choice after a win, the end of a run, big words, small hints.
import { h, setHTML, setCls, setVar, icon, keyHTML, rem } from './dom.js';
import { markSVG } from './icons.js';
import { NAME, LEVEL, TIPS, esc, clock, plural, takenBy } from './text.js';
import { pairs, powerTip, names, He } from './hud.js';
import { sheet } from './chronicle.js';
import { powerCard, formCard, lean, numLine } from './cards.js';
import { signed } from '../run/rating.js';
import { byId } from '../run/powers.js';
import { STAY } from '../run/run.js';
import { STATUE } from '../run/endings.js';
import { prints } from './prints.js';
import { headline } from './greats.js';
import { goesWith } from '../run/pairs.js';
import { styleLine, stamp } from './styles.js';
import { crosstable, pointsOf } from './match.js';
import { MANNERS } from '../run/manners.js';

// under the name of a great game: a printer's ornament instead of the plain line
const FLOURISH =
  '<svg class="flour" viewBox="0 0 340 14"><path d="M0 7H134M206 7H340"/><path class="f" d="M170 1.500L175.500 7L170 12.500L164.500 7Z"/><path d="M160 7C153 .5 146 .5 141 7C146 13.500 153 13.500 160 7ZM180 7C187 .5 194 .5 199 7C194 13.500 187 13.500 180 7Z"/><path class="f" d="M134 7L139 4.800V9.200ZM206 7L201 4.800V9.200Z"/></svg>';
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

export class Screens {
  constructor(ui) {
    this.ui = ui;
    this.G = ui.G;
    const { root } = ui;
    this.intro = h('layer', '<div class="intro"></div>', root);
    this.pickL = h('layer', '<div class="shade full"></div><div class="pick"></div>', root);
    this.endL = h('layer', '<div class="shade full"></div>', root);
    this.ban = h('banner', '<div class="t disp"></div><div class="rule"></div><div class="s"></div>', root);
    this.tipL = h('hinted plate', '', root);
    this.tipQ = [];
    this.capL = h('caps', '', root);
    addEventListener('resize', () => {
      this.fit();
      this.fitEnd();
    });
  }

  async levelIntro(o) {
    this.ban.classList.remove('go');
    const e = this.intro.firstElementChild,
      L = LEVEL[o.n],
      g = o.great,
      H = g && headline(g);
    if (g) this.G.bus.emit('ui:great', g);
    e.innerHTML = `<div class="no disp">${L.num}</div>${g ? `<div class="nm disp gr">${esc(H.big)}</div>${FLOURISH}<div class="inf who">${esc(H.who || H.where)}</div><div class="inf">${H.who ? esc(H.where) + '<span class="dim">&ensp;·&ensp;' : '<span class="dim">'}the real game, from move ${o.moveNo || 1}</span></div>` : `<div class="nm disp">${o.title || L.name}</div><div class="hairline l"></div><div class="inf">${esc(o.opening || '')}<span class="dim">&ensp;·&ensp;a real game, from move ${o.moveNo || 1}</span></div>`}${o.rating && !g ? `<div class="inf vs num"><span>You <b>${o.rating.me}</b></span><i></i><span>Black <b>${o.rating.his}</b></span></div>` : ''}${MANNERS[o.manner] ? `<div class="mnr">${icon(MANNERS[o.manner].icon)}<b class="disp">${MANNERS[o.manner].name}</b><span${o.why ? ' class="read"' : ''}>${esc(o.why || MANNERS[o.manner].line)}</span></div>` : ''}`;
    setCls(this.intro, 'on', true);
    setCls(this.ui.root, 'introing', true);
    const t0 = performance.now();
    while (performance.now() - t0 < 5000 && this.G.flow?.name === 'intro') await wait(0.05);
    setCls(this.intro, 'on', false);
    setCls(this.ui.root, 'introing', false);
  }

  banner(t, o = {}) {
    const b = this.ban;
    b.className = 'banner ' + (o.kind || '');
    b.children[0].textContent = t;
    b.children[2].innerHTML = (o.sub ? esc(o.sub) : '') + (o.mark ? markSVG(o.mark) : '');
    const s = o.time || (o.sub ? 2.6 : 1.7);
    b.style.setProperty('--bt', s + 's');
    void b.offsetWidth;
    b.classList.add('go');
  }

  /** what somebody says, written down: caption('Knight', 'Forked.', 2, {side: 'b'}). Two people at most at a time. */
  caption(who, text, sec = 2.6, o = {}) {
    if (text && typeof text === 'object') return this.sign(who, text);
    if (!text || !this.G.settings.get('subtitles')) return;
    const L = this.capL,
      e = h(
        'cap ' + (o.side === 'w' ? 'w' : o.side === 'b' ? 'b' : ''),
        `${who ? `<b>${esc(who)}</b>` : ''}<span>${esc(text).replace(/(\w)-(?=\w)/g, '$1-\u2060')}</span>`,
        L,
      ); // (eighty-nine is one word at the end of a line, too)
    for (const c of [...L.children]) if (c !== e && c.dataset.who === String(who)) c.remove();
    e.dataset.who = who;
    while (L.children.length > 2) L.firstChild.remove();
    requestAnimationFrame(() => setCls(e, 'on', true));
    const off = () => {
      setCls(e, 'on', false);
      setTimeout(() => e.remove(), 260);
    };
    const t = setTimeout(off, Math.max(1.1, sec) * 1000 + 250);
    return {
      stop() {
        clearTimeout(t);
        off();
      },
    };
  }

  /** what is said never hides you: with your back to the wall you stand at the lower edge of the picture, where the words are. Then they thin out until you have moved on */
  onYou(C) {
    const H = this.ui.hud,
      e = H.S?.hero;
    if (!e || e.dead || H.S.over || H.S.sceneT > 0) return false;
    const n = C.children.length;
    if (C._n !== n || C._l !== C.lastChild || C._w !== innerWidth) {
      C._n = n;
      C._l = C.lastChild;
      C._w = innerWidth;
      for (const c of C.children) c._r = null;
    }
    const at = H.over(e),
      P = this.ui.project,
      f = P(e.x + at.X, e.y || 0, e.z + at.Z),
      x = f.x,
      y = f.y;
    if (f.behind) return false;
    const top = P(e.x + at.X, (e.y || 0) + (e.height || 2), e.z + at.Z).y,
      w = (y - top) * 0.32 - 1.6 * rem();
    if (y - top > innerHeight * 0.26) return false;
    /* (as near as that you are only when a door opens or somebody has fallen) */ for (const c of C.children) {
      const r = (c._r ||= c.getBoundingClientRect());
      if (x + w > r.left && x - w < r.right && Math.min(y, r.bottom) - Math.max(top, r.top) > 0.3 * (y - top)) return true;
    }
    return false;
  }

  /** a word in the world, with a fine line down to the one it is about: sign('You', {x, y, z, side: 'ours', sec: 1.5}) */
  sign(text, { x, y = 0, z, side = '', sec = 1.6 }) {
    const near = [...(this.G.pieces?.map.values() || [])].find((p) => Math.hypot(p.x - x, p.z - z) < 6),
      e = h('wsign ' + side, `<span class="disp">${esc(text)}</span><i></i>`, this.ui.root),
      s = { e, x, y: near ? STATUE[near.kind] + 0.8 : y, z, t: sec };
    (this.signs ||= []).push(s);
    this.place(s);
    void e.offsetWidth;
    e.classList.add('on');
    this.G.bus.emit('ui:sign', { text, side });
    return {
      stop() {
        s.t = 0;
      },
    };
  }
  place(s) {
    const p = this.ui.project(s.x, s.y, s.z),
      u = rem(),
      up = Math.max(1.6 * u, Math.min(4.8 * u, p.y - 4.2 * u));
    s.e.style.transform = `translate(${p.x.toFixed(1)}px,${Math.max(p.y, 5.8 * u).toFixed(1)}px)`;
    s.e.style.setProperty('--up', up.toFixed(1) + 'px');
    const w = (s.w ||= s.e.firstChild.offsetWidth / 2) + 1.4 * u;
    s.e.style.setProperty('--dx', (Math.max(w, Math.min(innerWidth - w, p.x)) - p.x).toFixed(1) + 'px');
    s.e.style.visibility = p.behind ? 'hidden' : '';
  } // the word stays in the picture, its line stays on him
  frame(rdt) {
    const P = this.slip;
    if (P) {
      P.t += rdt;
      if (P.t > 4.7) this.slip = null;
      else if (P.t > 1.1 && !P.off && this.G.input.any && ['board', 'which', 'fight'].includes(this.G.flow?.name)) this.lift();
    } // (it lies over the middle of the board: the first thing you do takes it away)
    const M = this.marks;
    if (M?.length)
      for (let i = M.length; i--;) {
        const s = M[i];
        s.t -= rdt;
        s.n += rdt;
        if (s.t < 0) {
          s.e.remove();
          M.splice(i, 1);
        } else this.put(s);
      }
    const C = this.capL;
    if (C.firstChild) setCls(C, 'thin', this.ui.hud.mode === 'fight' && this.onYou(C));
    const L = this.signs;
    if (!L?.length) return;
    for (let i = L.length; i--;) {
      const s = L[i];
      s.t -= rdt;
      this.place(s);
      if (s.t < 0) s.e.classList.remove('on');
      if (s.t < -0.5) {
        s.e.remove();
        L.splice(i, 1);
      }
    }
  }

  /** the annotator speaks: the word, and behind it his sign as in a book ('Fork !').  at = {x, y, z} in the world | {ent, X, Z, y}: goes along with him | null: the middle of the picture.
   *  In a fight one word at a time: the weightier one stays (a mate, then !!, then the rest) */
  mark(glyph, name, at, o = {}) {
    const L = (this.marks ||= []),
      word = !!at?.ent && !/tally/.test(o.cls || ''),
      rank = o.cls === 'big' ? 5 : { '!!': 4, '!': 3, '??': 3, '!?': 2 }[glyph] || 1;
    if (word)
      for (const m of L)
        if (m.word && m.t > 0.12) {
          if (m.rank > rank && m.n < 0.6) return { e: m.e, t: 0 };
          m.t = 0.12;
          m.e.classList.add('gone');
        }
    const e = h(
        'mark ' + (o.cls || ''),
        `<div>${name ? `<span>${esc(name)}</span>` : ''}${glyph ? markSVG(glyph) : ''}</div>`,
        this.ui.root,
      ),
      s = { e, at, t: o.sec || 1.45, n: 0, word, rank, tally: /tally/.test(o.cls || '') };
    e.style.setProperty('--d', s.t + 's');
    if (!word) {
      let k = 0;
      for (const m of L)
        if (m.t > 0 && !m.word && m.e !== e && (!at || Math.hypot((m.at?.x ?? 99) - at.x, (m.at?.z ?? 99) - at.z) < 3))
          m.e.style.setProperty('--n', ++k);
    } // two at one place on the board: the older one moves up a line
    L.push(s);
    this.put(s);
    return s;
  }
  put(s) {
    const a = s.at,
      E = a?.ent,
      u = rem(),
      H = this.ui.hud,
      p = a
        ? this.ui.project(E ? E.x + a.X : a.x, E ? (E.y || 0) + a.y : a.y || 0, E ? E.z + a.Z : a.z)
        : { x: innerWidth / 2, y: innerHeight * 0.32 },
      hid = p.behind;
    const m = this.edge(s),
      X0 = Math.max(m, Math.min(innerWidth - m, p.x)),
      top = (X) =>
        H.fight && Math.abs(X - innerWidth / 2) < 31 * u
          ? ((H.boss ? (H.S?.boss?.guard?.dead === false ? 15.5 : 13) : 11.5) + (H.his ? 4.5 : 0)) * u
          : 9.4 * u,
      T0 = top(X0),
      T1 = (s.tp = s.tp === undefined ? T0 : s.tp + (T0 - s.tp) * 0.2),
      y = Math.max(T1, Math.min(innerHeight - 12 * u - (s.tally ? (s.hh ||= s.e.firstChild.offsetHeight + 0.4 * u) : 0), p.y)),
      x = s.word || s.tally ? Math.max(this.left(s, y), Math.min(X0, this.right(s, y))) : X0;
    if (s.word) {
      const [dx, dy] = this.beside(s, x, y, top),
        k = s.dx === undefined ? 1 : 0.2;
      s.dx = (s.dx || 0) + (dx - (s.dx || 0)) * k;
      s.dy = (s.dy || 0) + (dy - (s.dy || 0)) * k;
    }
    s.e.style.transform = `translate(${(x + (s.dx || 0)).toFixed(1)}px,${(y + (s.dy || 0)).toFixed(1)}px)`;
    s.e.style.visibility = hid ? 'hidden' : '';
  }
  /** how near to the edge of the picture may its middle come? (when it appears it is a fifth bigger for a moment) */
  edge(s) {
    const u = rem();
    return s.word ? Math.max(9 * u, (s.w ||= s.e.firstChild.offsetWidth / 2) * 1.24 + 0.5 * u) : 9 * u;
  }
  /** how far to the right may a word stand at this height? (up there hangs the little board) */
  right(s, y) {
    const H = this.ui.hud,
      u = rem();
    return H.fight && !H.blind && y < 21 * u
      ? innerWidth - 17.2 * u - (s.w ||= s.e.firstChild.offsetWidth / 2) * (s.tally ? 2 : 1.2)
      : innerWidth;
  }
  /** and to the left? (up there stand the keys, as long as he doesn't know them by heart, and further down his powers. A word hangs above its point with its middle, the lines of a tally begin there and go down) */
  left(s, y) {
    const H = this.ui.hud,
      c = H.coach.el,
      u = rem(),
      k = (s.keys ??=
        H.fight && H.coach.rows.size && c.classList.contains('on') ? [c.offsetLeft + c.offsetWidth, c.offsetTop + c.offsetHeight] : 0),
      p = (s.pows ??= H.fight ? H.powBox() : 0);
    if (!k && !p) return 0;
    const hh = (s.hh ||= s.e.firstChild.offsetHeight + 0.4 * u),
      w = s.tally ? 0 : (s.w ||= s.e.firstChild.offsetWidth / 2) * 1.2;
    return Math.max(k && (s.tally ? y : y - hh) < k[1] ? k[0] + u + w : 0, p && (s.tally ? y + hh : y) > p[1] ? p[0] + 2 * u + w : 0); // (a sign that lights up is half as big again)
  }
  /** a word never lies on somebody's body. Is somebody in the way (a king is as high as a house), it steps to the side, as little as possible: how far? */
  beside(s, x, y, top) {
    const S = this.ui.hud.S,
      a = s.at;
    if (!S?.ents) return [0, 0];
    const u = rem(),
      el = s.e.firstChild,
      w = (s.w ||= el.offsetWidth / 2) + u,
      hh = (s.hh ||= el.offsetHeight + 0.4 * u),
      R = [];
    for (const q of S.ents) {
      if (q.dead || q.out) continue;
      const P = this.ui.project,
        f = P(q.x + a.X, q.y || 0, q.z + a.Z);
      if (f.behind) continue;
      const fx = f.x,
        fy = f.y,
        t = P(q.x + a.X, (q.y || 0) + (q.height || 2), q.z + a.Z),
        tx = t.x,
        ty = t.y,
        rw = Math.abs(P(q.x + a.X + (q.r || 0.5) * 1.1, q.y || 0, q.z + a.Z).x - fx);
      R.push([Math.min(fx, tx) - rw, ty, Math.max(fx, tx) + rw, fy]);
    }
    const over = (X, Y) => {
        let v = 0;
        for (const r of R)
          v += Math.max(0, Math.min(X + w, r[2]) - Math.max(X - w, r[0])) * Math.max(0, Math.min(Y, r[3]) - Math.max(Y - hh, r[1]));
        return v;
      },
      C = [[x, y]];
    if (over(x, y) < 40) return [0, 0];
    for (const r of R) C.push([r[0] - w, y], [r[2] + w, y], [x, r[1] - 0.2 * u]);
    let best = C[0],
      bv = 1e12;
    for (const [X, Y] of C) {
      if (
        X < Math.max(this.edge(s), this.left(s, Y)) ||
        X > Math.min(innerWidth - this.edge(s), this.right(s, Y)) ||
        Y < top(X) ||
        Y > innerHeight - 10 * u
      )
        continue;
      const v = over(X, Y) * 3 + Math.hypot(X - x, (Y - y) * 1.6) * u + (s.side && Math.sign(X - x) !== s.side ? 4 * u * u : 0);
      if (v < bv) {
        bv = v;
        best = [X, Y];
      }
    }
    s.side = Math.sign(best[0] - x);
    return [best[0] - x, best[1] - y];
  }

  tip(id, force) {
    const t = TIPS[id];
    if (!t || this.G.run?.demo || this.tipQ.includes(id)) return;
    const seen = this.G.settings.get('seenTips') || {};
    if (seen[id] && !force) return;
    this.tipQ.push(id);
    if (!this.tipping) this.nextTip();
  }
  /** it is your turn: at most one hint, the first of these you have not read yet. key: the same key is the same turn */
  offer(ids, key) {
    if (this.tipping || this.tipKey === key || this.G.run?.demo) return;
    const seen = this.G.settings.get('seenTips') || {},
      id = ids.find((x) => x && !seen[x]);
    if (id) {
      this.tipKey = key;
      this.tip(id);
    }
  }
  /** something else matters more now */
  hush() {
    this.tipQ.length = 0;
    this.hushed = true;
  }
  /** in a fight: one hint and no more, never in the first fight of your life, never while somebody draws back. The world almost stops for it; whoever strikes or dashes goes on at once */
  async inFight(id) {
    const { G } = this,
      ft = this.ui.hud.fight,
      S = ft?.sim;
    if (!S || this.told === ft || this.telling || G.run?.demo || !G.settings.get('known')?.through || G.settings.get('seenTips')?.[id])
      return;
    this.telling = true;
    for (
      let i = 0;
      i < 80 &&
      this.ui.hud.fight === ft &&
      !S.over &&
      (G.time.paused || G.time.scale < 0.9 || S.ents.some((e) => e.side === 'b' && e.tele?.live));
      i++
    )
      await wait(0.05);
    if (this.ui.hud.fight === ft && !S.over) {
      this.told = ft;
      G.time.slow(0.05, 2600, 0.5);
      this.tip(id);
      for (let i = 0; i < 52; i++) {
        await wait(0.05);
        if (['strike', 'dash', 'special', 'army'].some((a) => G.input.down?.(a)) && i > 7) {
          G.time.clear();
          break;
        }
      }
    }
    this.telling = false;
  }
  /** a hint only stands where it belongs, and counts as read after two seconds */
  async nextTip() {
    this.tipping = true;
    const { G, tipL: L } = this;
    while (this.tipQ.length) {
      const id = this.tipQ[0],
        t = TIPS[id],
        here = () => {
          const s = G.flow?.name;
          return t.on === 'board' ? s === 'board' || s === 'enemy' : s === t.on;
        };
      if (!here()) {
        this.tipQ.shift();
        continue;
      }
      const write = () =>
        setHTML(
          L,
          icon(t.icon) + `<span>${t.pad && G.input.device === 'pad' ? t.pad.replace(/\{(\w+)\}/, (_, a) => keyHTML(G, a)) : t.text}</span>`,
        );
      write();
      (G._hints ||= new Set()).add(write);
      setCls(L, 'on', true);
      let n = 0;
      this.hushed = false;
      const need = 2.6 + t.text.length * 0.055;
      while (n < need && here() && !this.hushed) {
        await wait(0.1);
        if (!G.time.paused) n += 0.1;
      }
      if (n > 2) G.settings.set('seenTips', { ...(G.settings.get('seenTips') || {}), [id]: 1, ...(t.also ? { [t.also]: 1 } : null) });
      G._hints.delete(write);
      setCls(L, 'on', false);
      await wait(0.45);
      this.tipQ.shift();
    }
    this.tipping = false;
  }

  // --- take the piece, or one of three powers -----------------------------------------------------------------------
  // o: {become, powers, others?, title?, sub?, auto?: {power: id, turned?} | {become: true}}    others: three more, under these: whoever struck first may turn the cards over once. auto = the demo chooses, and you can watch it choose
  reward(o) {
    const { nav, G } = this.ui,
      L = this.pickL,
      P = L.lastElementChild,
      run = G.run;
    const title = o.title || (o.last ? 'The last row' : o.become ? 'Become it, or take one with you' : 'Take one with you'),
      sub = o.sub || (o.last ? 'You are a queen now. Take one with you.' : '');
    P.innerHTML = `<div class="ask disp">${esc(title)}</div>${sub ? `<div class="asub">${esc(sub)}</div>` : ''}<div class="cards"></div>`;
    const stays =
      o.become && run?.form === 'p' && !o.last
        ? h('asub stays', `<span>Stay a pawn:</span>${icon('heart')}<b class="num">+${STAY}</b><span>life for good</span>`)
        : null;
    if (stays) P.insertBefore(stays, P.lastElementChild); // a body is a second life; a pawn who stays one grows (run.js). Point at one of the cards that leave him what he is, and the line lights up
    // after a fight the winner stands on the left, in the light, and the cards leave him his third of the picture; he looks at the one you point at
    const side = !!o.enemy && innerWidth > innerHeight * 1.3;
    setCls(L, 'beside', side);
    setCls(P, 'n4', !!o.become);
    const look = (e) => {
      const r = e.getBoundingClientRect();
      G.bus.emit('reward:look', { x: (r.left + r.width / 2) / innerWidth, v: e._v });
      if (stays) setCls(stays, 'lit', e._v !== 'become');
    };
    const C = P.lastElementChild,
      held = G.settings.get('held') || {},
      known = !o.auto && Object.keys(held).length >= 8;
    let i = 0,
      turned = false;
    return new Promise((res) => {
      const add = (e, v, r) => {
        e.dataset.nav = '';
        e._v = v;
        e._focus = () => look(e);
        e.style.setProperty('--i', i++);
        e._go = () => take(e, turned ? { ...r, turned } : r);
        return lean(e);
      };
      const take = (e, v) => {
        if (C.classList.contains('done')) return;
        for (const x of C.children) if (x !== e) this.drop(x);
        C.classList.add('done');
        if (stays) {
          setCls(stays, 'off', !!v.become);
          setCls(stays, 'lit', !v.become);
        }
        setCls(this.ui.root, 'picking', false);
        setCls(this.ui.root, 'chosen', true);
        e.classList.add('taken');
        G.bus.emit('ui:take', v);
        nav.close(L);
        if (!v.rest) this.carry(e, v);
        setTimeout(() => {
          setCls(L, 'on', false);
          res(v);
          this.sweep();
        }, 520);
      };
      const page = (p) =>
        add(
          powerCard(p, {
            fresh: known && !held[p.id] && o.powers.some((x) => held[x.id]),
            have: run?.powers?.[p.id] || 0,
            style: run ? styleLine(p, run.powers) : '',
            nums: numLine(p.id, run?.powers?.[p.id] || 0, run),
            pair: goesWith(p.id, run?.powers),
            his: p.from === 'enemy' ? o.enemy?.kind || run?.last || 'p' : null,
          }),
          p.id,
          { power: p.id },
        );
      if (o.become) {
        C.append(add(formCard(o.become.kind, { ...o.become, form: run?.form || 'p' }), 'become', { become: true }));
        h('or', 'or', C);
      }
      for (const p of o.powers) C.append(page(p));
      const U = h('under', '', P);
      // or nothing at all: catch your breath
      if (o.rest) {
        const b = h('rest', `<span>Nothing. Catch your breath.</span>${icon('heart')}<b class="num">+${o.rest}</b>`, U),
          hp = this.ui.hud.hp,
          of = Math.max(1, run?.maxHp || 100),
          see = (on) => {
            hp.would(on ? ((run?.hp || 0) + o.rest) / of : 0);
            setCls(this.ui.root, 'resting', on);
          };
        b.dataset.nav = '';
        b._v = 'rest';
        b._focus = () => {
          see(true);
          if (stays) setCls(stays, 'lit', true);
        };
        b._blur = () => see(false);
        b._go = () => {
          b.classList.add('taken');
          setTimeout(() => see(false), 500);
          take(b, { rest: true });
        };
      }
      // you struck first: once, you may turn them over
      let more = null;
      const turn = async () => {
        if (turned || C.classList.contains('done')) return;
        turned = true;
        more.classList.add('off');
        const old = [...C.querySelectorAll('.pc')].filter((e) => e._v !== 'become'),
          n = i - old.length;
        let first = null;
        i = n;
        await Promise.all(
          o.others.map(async (p, k) => {
            const e = old[k],
              f = e.firstElementChild;
            await wait(k * 0.09);
            G.bus.emit('ui:turn', { i: k });
            await f
              .animate([{ transform: 'none' }, { transform: 'translateY(-1.4rem) rotateY(90deg)' }], {
                duration: 170,
                easing: 'cubic-bezier(.5, 0, .9, .6)',
                fill: 'forwards',
              })
              .finished.catch(() => {});
            const x = page(p);
            x.style.animation = 'none';
            if (C.classList.contains('done')) return;
            e.replaceWith(x);
            if (!k) first = x;
            x.firstElementChild.animate([{ transform: 'translateY(-1.4rem) rotateY(-90deg)' }, { transform: 'none' }], {
              duration: 300,
              easing: 'cubic-bezier(.15, .8, .3, 1)',
            });
          }),
        );
        if (!o.auto && first && !C.classList.contains('done') && (!nav.cur || !nav.cur.isConnected || nav.cur === more))
          nav.focus(first, true);
      };
      if (o.others?.length === o.powers.length) {
        more = h('rest more', `${icon('again')}<span>Deal three others</span><i>You struck first</i>`, U);
        more.dataset.nav = '';
        more._go = turn;
      }
      this.fit();
      const els = [...C.querySelectorAll('.pc'), ...U.children];
      setCls(P, 'auto', !!o.auto);
      setCls(this.ui.root, 'picking', true);
      setCls(L, 'on', true);
      if (!o.auto) {
        nav.open(L, {
          first:
            o.become && run && (o.become.never || (run.form !== 'p' && (run.form === 'q' || !o.become.better))) ? els[1] || els[0] : els[0],
        });
        /* whoever has a body already doesn't lose it with one press of a key, unless the other one is the shorter way */ setTimeout(
          () => G.input.swallow(),
          30,
        );
        if (run && !run.practice && (run.list?.() || []).length === 1)
          setTimeout(() => {
            if (C.isConnected && !C.classList.contains('done')) this.tip('style');
          }, 1500);
        return;
      } // (the second card you are offered: what the coloured signs are for)
      const alive = () => C.isConnected && L.classList.contains('on');
      (async () => {
        await wait(1.6);
        if (!alive()) return;
        if (o.auto.turned && more) {
          more.classList.add('focus');
          await wait(0.6);
          if (!alive()) return;
          await turn();
          await wait(1.4);
          if (!alive()) return;
        }
        const all = [...C.querySelectorAll('.pc'), ...U.children],
          e = all.find((x) => x._v === (o.auto.rest ? 'rest' : o.auto.become ? 'become' : o.auto.power)) || all[0];
        e.classList.add('focus');
        e._focus?.();
        G.bus.emit('ui:tick', {});
        await wait(0.9);
        if (alive()) e._go();
      })();
    });
  }
  /** cards nobody sees any more: their little diagrams would go on playing for ever */
  sweep() {
    setTimeout(() => {
      if (!this.pickL.classList.contains('on')) this.pickL.lastElementChild.replaceChildren();
    }, 1200);
  }
  /** half a window: the four cards still stand side by side, smaller */
  fit() {
    const C = this.pickL.querySelector('.cards');
    if (!C) return;
    C.style.transform = '';
    const k = Math.min(1, (this.pickL.classList.contains('beside') ? innerWidth * 0.575 : innerWidth * 0.97) / Math.max(1, C.scrollWidth));
    this.cardK = k;
    if (k < 1) C.style.transform = `scale(${k.toFixed(3)})`;
  }
  /** what you leave behind falls off the table */
  drop(x) {
    const cs = getComputedStyle(x),
      i = +x.style.getPropertyValue('--i') || 0,
      t = cs.transform === 'none' ? '' : cs.transform;
    x.animate(
      [
        { transform: t || 'none', opacity: cs.opacity },
        { opacity: cs.opacity, offset: 0.35 },
        { transform: `translateY(24rem) ${t} rotate(${(i - 1.2) * 15}deg)`, opacity: 0 },
      ],
      { duration: 430 + i * 45, delay: i * 18, easing: 'cubic-bezier(.5, 0, .85, .55)', fill: 'both' },
    );
  }
  /** what you take goes where it stays: the card shrinks into your row of powers, or into you */
  carry(e, v) {
    const f = e.firstElementChild,
      r = e.getBoundingClientRect(),
      to = this.spot(v);
    const k = this.cardK || 1,
      dx = (to.x - (r.left + r.width / 2)) / k,
      dy = (to.y - (r.top + r.height / 2)) / k,
      s = Math.max(0.05, to.w / r.width);
    e.style.zIndex = 5;
    e.animate(
      [
        { transform: getComputedStyle(e).transform },
        { transform: 'translateY(-1.6rem) scale(1.09)', offset: 0.24, easing: 'cubic-bezier(.6,0,.7,.4)' },
        { transform: `translate(${dx}px,${dy}px) scale(${s * 1.5}) rotate(-14deg)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(-14deg)`, opacity: 0 },
      ],
      { duration: 560, fill: 'forwards' },
    );
    f.style.setProperty('--rx', '0deg');
    f.style.setProperty('--ry', '0deg');
  }

  spot(v) {
    const hud = this.ui.hud,
      row = hud.pows.getBoundingClientRect(),
      med = hud.med.getBoundingClientRect(),
      have = !v.become && hud.powEls.get(v.power)?.getBoundingClientRect(),
      u = rem();
    return v.become
      ? { x: med.left + med.width / 2, y: med.top + med.height / 2, w: med.width }
      : have?.width
        ? { x: have.left + have.width / 2, y: have.top + have.height / 2, w: have.width }
        : { x: (row.left || 2.6 * u) + 1.4 * u, y: (med.top || innerHeight - 9 * u) - 1.8 * u - hud.powEls.size * 0.3 * u, w: 2.75 * u };
  }
  /** three cards of one kind, or five: from now on you have a style (src/run/style.js). It is stamped on your card before the square closes (flow.named) */
  stamp(f) {
    setTimeout(() => {
      this.slip = { e: stamp(this.ui.root, f), t: 0 };
      if (this.G.run?.practice?.what === 'fight') this.slip.e?.classList?.add('aside');
      /* a practice fight starts at once: not on the two who meet */ this.G.bus.emit('ui:stamp', { verb: f.verb, step: f.step });
      setTimeout(() => this.G.cam?.shake?.(0.22), 500);
    }, 620);
  }
  /** it has been read */
  lift() {
    const P = this.slip;
    if (P && !P.off) {
      P.off = true;
      setCls(P.e, 'off', true);
      setTimeout(() => P.e.remove(), 260);
    }
  }
  /** what he had taken from you comes back: the cards themselves, and they fly to where they belong. 1.7 s. by: the kind of our piece that caught him */
  yours(ids, by) {
    const { G, root, hud } = this.ui,
      l = (ids || [])
        .map((id) => byId[id])
        .filter(Boolean)
        .slice(0, 3);
    this.banner('Yours again', {
      sub: by && by !== 'hero' ? `Our ${NAME[by].toLowerCase()} brings ${l.length ? 'them' : 'it'} back` : l.length ? '' : 'Your scarf',
      kind: 'brilliant',
    });
    if (!l.length) return;
    const L = h('yours', '', root),
      K = 0.6;
    l.forEach((p, i) => {
      const w = h('yc', '', L),
        c = powerCard(p, {}),
        a = i - (l.length - 1) / 2,
        rest = `translate(${a * 15}rem, ${Math.abs(a) * 0.9}rem) rotate(${a * 5}deg) scale(${K})`;
      c.style.setProperty('--i', i);
      w.append(c);
      w.style.transform = rest;
      setTimeout(
        () => {
          if (!w.isConnected) return;
          const r = w.getBoundingClientRect(),
            to = this.spot({ power: p.id }),
            x = to.x - innerWidth / 2,
            y = to.y - (r.top + r.height / 2),
            s = to.w / (r.width / K);
          G.bus.emit('ui:take', { power: p.id, again: true });
          w.animate(
            [
              { transform: rest },
              { transform: `${rest} translateY(-2rem)`, offset: 0.2, easing: 'cubic-bezier(.6,0,.7,.4)' },
              { transform: `translate(${x}px, ${y}px) rotate(-14deg) scale(${s * 1.6})`, opacity: 1, offset: 0.92 },
              { transform: `translate(${x}px, ${y}px) rotate(-14deg) scale(${s})`, opacity: 0 },
            ],
            { duration: 540, fill: 'forwards' },
          ).onfinish = () => {
            const e = hud.powEls.get(p.id);
            if (e) hud.flash(e);
          };
        },
        1020 + i * 110,
      );
    });
    setTimeout(() => L.remove(), 1700 + l.length * 110);
  }

  // --- one small question ----------------------------------------------------------------------------------------------
  ask(o) {
    const { nav } = this.ui,
      L = this.askL || (this.askL = h('layer', '<div class="shade full" style="opacity:.6"></div>', this.ui.root));
    while (L.children.length > 1) L.lastElementChild.remove();
    const e = h(
        'askb plate',
        `${o.piece ? `<div class="big ${o.ours ? 'gold' : 'theirs'}">${icon(o.piece)}</div>` : o.icon ? `<div class="big gold">${icon(o.icon)}</div>` : ''}<h2 class="disp">${esc(o.title)}</h2>${o.text ? `<p>${esc(o.text)}</p>` : ''}<div class="btns"></div>`,
        L,
      ),
      B = e.lastElementChild;
    return new Promise((res) => {
      const els = o.options.map((x) => {
        const b = h('btn', (x.icon ? icon(x.icon) : '') + esc(x.label), B, 'button');
        b.dataset.nav = '';
        b._go = () => {
          nav.close(L);
          setCls(L, 'on', false);
          res(x.value);
        };
        return b;
      });
      setCls(L, 'on', true);
      nav.open(L, { first: els[0], back: () => els.at(-1)._go() });
    }); // (Esc and B: the last answer, everything stays as it is)
  }

  // --- the end --------------------------------------------------------------------------------------------------------
  sheetHTML(s, rem) {
    const g = this.G.flow?.game,
      lv = this.G.flow?.lv,
      on = (m) => m && { san: m.san, mark: m.mark, hero: m.by === 'hero' };
    return sheet(
      `${LEVEL[s.level].name} · ${esc(s.opening || '')}`,
      pairs(g?.score || [], this.G.flow?.lv?.move || 1).map((r) => ({ n: r.n, w: on(r.w), b: on(r.b) })),
      s.won,
      rem,
      true,
      lv?.manner,
      this.G.run?.style?.name.toLowerCase(),
    );
  }
  /** a tournament hangs up its pairings: who sits there next (it is really drawn, run/flow.js `draw`) */
  pairing(n) {
    if (!n) return '';
    const M = MANNERS[n.manner],
      H = n.great && headline(n.great);
    return H
      ? `${icon('book')}<span>Next: <b>${esc(H.big)}</b>${H.where ? `, ${esc(H.where)}` : ''}</span>`
      : n.rating
        ? `${icon(M?.icon || 'k')}<span>Next: <b>Black ${n.rating}</b>${M ? `, ${M.name[0].toLowerCase() + M.name.slice(1)}` : ''}</span>`
        : '';
  }
  end(s) {
    const { nav, G } = this.ui,
      L = this.endL;
    this.tipQ.length = 0;
    this.ban.className = 'banner';
    while (L.children.length > 1) L.lastElementChild.remove();
    const m = s.marks || {},
      bril = m['!!'] || 0,
      won = s.won;
    L.firstElementChild.className = 'shade ' + (won ? 'none' : 'right');
    const rem = this.ui.book.close(s);
    const e = h(
      'end plate',
      `<div><div class="top"><div class="res disp ${won ? 'gold' : 'crim'}">${won ? '1–0' : '0–1'}</div>${won || s.level > 1 ? crosstable(pointsOf({ points: s.points || this.G.run?.points, level: s.level, won })) : ''}</div><h2 class="disp">${won ? 'The pawn has won' : takenBy(s.killedBy, s.crowned)}</h2><div class="why">${won ? (s.mode === 'blindfold' ? 'Without seeing the board.' : 'Through an endgame, a middlegame and an opening, back to the first move.') : `In the ${LEVEL[s.level].name.toLowerCase()}, after ${plural(s.fights, 'fight')}${s.mode === 'blindfold' ? ', blindfold' : ''}.`}</div>${s.robbed && !won ? `<div class="robbed">${icon('scarf')}<span>${s.robbed.again ? `${He(s.robbed.kind)}, again. ${s.robbed.wins > 2 ? `${s.robbed.wins} times` : 'Twice'} now. ` : ''}${He(s.robbed.kind)} keeps your scarf${s.robbed.power ? `, and your ${names([s.robbed.power])}` : ''}.</span></div>` : ''}<div class="stats num"><span>Time</span><b>${clock(s.time)}</b><span>Beaten</span><b>${s.kills.length ? s.kills.map((k) => icon(k)).join('') : '–'}</b><span>Brilliant moves</span><b>${bril}</b>${s.rating ? `<span>Your rating</span><b>${s.rating.me} <i class="${s.rating.total < 0 ? 'crim' : 'gold'}">${signed(s.rating.total ?? s.rating.diff)}</i></b>` : ''}</div><div class="pows"></div><div class="btns" style="justify-content:flex-start"></div>${s.next ? `<div class="nxt num">${this.pairing(s.next)}</div>` : ''}</div>${this.sheetHTML(s, rem)}`,
      L,
    );
    for (let i = 0; i < rem.length / 3.6; i++)
      G.audio?.play?.('pen1', {
        bus: 'ui',
        send: 0.08,
        vol: 0.6 + 0.3 * Math.random(),
        rate: 0.85 + 0.4 * Math.random(),
        delay: 1.15 + i * 0.151,
      });
    const P = e.querySelector('.pows');
    for (const p of s.powers) {
      const x = h('pow ' + p.rarity, icon(p.icon || p.id) + (p.n > 1 ? `<span class="n">${p.n}</span>` : ''), P);
      x.dataset.nav = '';
      nav.tip(x, () => powerTip(p));
    }
    const pics = this.ui.book.photos;
    if (pics.length) {
      setCls(e, 'pics', true);
      e.append(prints(pics, { bus: G.bus, delay: 1.1, home: () => nav.focus(e.querySelector('.btns .btn'), true) }));
    }
    setCls(this.ui.root, 'ending', true); // the best moments fall on the table
    return new Promise((res) => {
      const B = e.querySelector('.btns'),
        b = (t, ic, v) => {
          const x = h('btn', icon(ic) + t, B, 'button');
          x.dataset.nav = '';
          x._go = () => {
            nav.close(L);
            setCls(L, 'on', false);
            setCls(this.ui.root, 'ending', false);
            res(v);
          };
          return x;
        };
      const again = b(won ? 'Play again' : 'Try again', 'again', 'again');
      b('Menu', 'exit', 'menu');
      this.fitEnd();
      setCls(L, 'on', true);
      nav.open(L, { first: again });
      G.input.swallow();
    });
  }
  /** the page and the photographs that hang from it: never higher than the window (the large interface, a long evening); 1.06: they lie at an angle. The upper edge of its origin is its middle: `top` stays where the middle is */
  fitEnd() {
    const e = this.endL.querySelector('.end');
    if (!e) return;
    const P = e.querySelector('.prints'),
      o = P ? P.offsetTop + P.offsetHeight * 1.06 - e.offsetHeight : 0,
      h = e.offsetHeight,
      H = innerHeight,
      k = Math.min(1, Math.floor(((H * 0.965) / (h + o)) * 100) / 100);
    setVar(e, '--k', k);
    e.style.top = k < 1 || (P && H * 0.445 + h / 2 + o > H * 0.985) ? Math.round((H - k * o) / 2) + 'px' : '';
    setVar(this.capL, '--el', Math.round(e.offsetLeft + e.offsetWidth * (1 - k)) + 'px'); // what is said now is written to the left of it
  }
  clear() {
    this.sweep();
    for (const s of this.signs || []) s.t = 0;
    setCls(this.ui.root, 'picking', false);
    setCls(this.ui.root, 'ending', false);
    setCls(this.pickL, 'on', false);
    setCls(this.endL, 'on', false);
    setCls(this.intro, 'on', false);
    if (this.askL) {
      setCls(this.askL, 'on', false);
      this.ui.nav.close(this.askL);
    }
    this.ui.nav.close(this.pickL);
    this.ui.nav.close(this.endL);
  }
}
