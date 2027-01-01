// What you see while you play. Bottom left is always you, top is always them, top right is the game outside.
import { h, setText, setHTML, setCls, setVar, setClip, hint, keyHTML, padCap, icon, rem } from './dom.js';
import { markSVG } from './icons.js';
import { NAME, PIECE, FORM, LEVEL, KING, TAG, esc } from './text.js';
import { name64 } from '../chess/game.js';
import { byId, LEAVES } from '../run/powers.js';
import { MANNERS } from '../run/manners.js';
import { Coach } from './coach.js';
import { families, styleName, styleTip } from './styles.js';
import { numLine } from './cards.js';

const HIGH = { p: 27, n: 36, b: 40, r: 32, q: 44, k: 48 },
  TALL = { p: 1.75, n: 2.35, b: 2.5, r: 3.3, q: 2.6, k: 7.4 };

const pieceTip = (kind, side) => ({
  icon: kind,
  cls: side === 'w' ? 'ours' : 'theirs',
  title: (side === 'w' ? 'Our ' : 'Enemy ') + NAME[kind].toLowerCase(),
  text: side === 'w' ? PIECE[kind].move : PIECE[kind].foe,
});

function life(cls) {
  const e = h('life ' + cls, '<i class="lag"></i><i class="gain"></i><i class="fill"></i><i class="grid"></i>');
  return {
    el: e,
    lag: e.children[0],
    gain: e.children[1],
    fill: e.children[2],
    v: -1,
    l: 0,
    wait: 0,
    /** what you would have */ would(p) {
      setClip(this.gain, p ? Math.min(1, p) : 0);
      setCls(e, 'more', !!p);
    },
    set(p, low) {
      p = Math.max(0, Math.min(1, p));
      if (Math.abs(p - this.v) > 0.0005) {
        setCls(e, 'up', p > this.v);
        if (this.v < 0 || p > this.l) setClip(this.lag, (this.l = p));
        else if (this.l <= this.v + 0.001) this.wait = 0.28;
        this.v = p;
        setClip(this.fill, p);
      }
      setCls(e, 'low', low);
    },
    /** what you have just lost stays white for a moment after the FIRST blow and then runs after it, however quickly more of them come */ tick(
      dt,
    ) {
      if (this.l <= this.v) return;
      if (this.wait > 0) {
        this.wait -= dt;
        return;
      }
      this.l += (this.v - this.l) * (1 - Math.exp(-dt * 5.5)) - 0.05 * dt;
      if (this.l < this.v + 0.002) this.l = this.v;
      setClip(this.lag, this.l);
    },
  };
}

export class Hud {
  constructor(ui) {
    const { G, root, nav } = ui;
    this.ui = ui;
    this.G = G;
    this.nav = nav;
    this.gifts = new Map();
    this.giftL = h('layer gifts', '', root);
    this.lead = h('lead', '', root);
    G.bus.on('run:stay', (e) => {
      this.grown = (this.grown || 0) + e.hp;
    });
    G.bus.on('run:start', () => {
      this.grown = 0;
    });
    this.coach = new Coach(ui);
    const L = (this.el = h('layer', '', root));
    this.hurt = h('hurt', '', root);
    h('fall bl', '', L);
    const ft = h('fall tc', '', L),
      fr = h('fall tr', '', L);
    fr._phase = 'fight';
    // --- you
    const hero = h('hero', '', L);
    this.med = h(
      'med',
      `<svg class="ring" viewBox="0 0 112 112">${Array.from({ length: 12 }, (_, i) => `<path d="M56 2.500V${i % 3 ? 6 : 9}" transform="rotate(${i * 30} 56 56)" stroke="#e8c26a" stroke-opacity="${i % 3 ? 0.35 : 0.8}" stroke-width="${i % 3 ? 1.5 : 2.5}"/>`).join('')}<circle cx="56" cy="56" r="50" fill="none" stroke="#0e0d0c" stroke-opacity=".7" stroke-width="7"/><circle class="g" cx="56" cy="56" r="50" fill="none" stroke="#37c8b4" stroke-width="5" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 56 56)"/></svg><div class="face"></div><div class="ult"></div>`,
      hero,
    );
    this.gauge = this.med.querySelector('.g');
    this.face = this.med.querySelector('.face');
    this.ult = this.med.querySelector('.ult');
    this.med.dataset.nav = 'free';
    nav.tip(this.med, () => ({
      icon: this.form,
      cls: 'ours',
      title: 'You: ' + NAME[this.form].toLowerCase(),
      text: `${PIECE[this.form].move}<br>${PIECE[this.form].me}<div class="kt bri">${markSVG('!!')}<span>The ring around you fills with every blow that lands and with every good move. When it is full, one press in a fight: ${keyHTML(G, 'brilliant')}</span></div>`,
      tags:
        this.form === 'p' ? 'If you lose as a pawn, the run is over.' : 'If you lose in this shape, it breaks, and you go on as a pawn.',
    }));
    const side = h('side', '', hero);
    this.nm = h('nm', '<span class="disp"></span><span class="num"></span><span class="stys"></span>', side);
    this.sty = this.nm.lastElementChild;
    this.sty.dataset.nav = 'free';
    nav.tip(this.sty, () => styleTip(this.fams || []));
    this.hp = life('ours');
    side.append(this.hp.el);
    this.hp.el.classList.add('pe');
    this.hp.el.dataset.nav = 'free';
    nav.tip(this.hp.el, () => ({
      icon: 'heart',
      cls: 'ours',
      title: 'Your life',
      text: 'One rank of eight squares. What is lost stays lost, unless something heals you.',
    }));
    this.under = h('under', '', side);
    this.dash = h('cool', icon('dash') + '<div class="pips"></div>', this.under);
    this.dash.dataset.nav = 'free';
    nav.tip(this.dash, () => ({
      icon: 'dash',
      title: 'Dash',
      text: 'Quick step. For a moment nothing can hit you. Through a blow at the last moment: brilliant.',
    }));
    this.spec = h('cool', icon('special') + '<div class="pips"></div>', this.under);
    this.spec.dataset.nav = 'free';
    nav.tip(this.spec, () => ({ icon: 'special', title: 'Special', text: FORM[this.form].special + '.' }));
    this.ear = h('cool ear', icon('listen') + '<div class="pips"></div>', this.under);
    this.ear.dataset.nav = 'free';
    nav.tip(this.ear, () => ({
      icon: 'listen',
      title: 'Listen',
      text: 'You stand still for a moment and hear everything around you, also whoever keeps quiet.',
    }));
    this.army = h('army', '', this.under);
    this.army.dataset.nav = 'free';
    nav.tip(this.army, () => ({
      icon: 'army',
      title: 'Your army',
      text: this.sups.w.length
        ? 'These pieces can reach this square. Call them and they strike from where they really stand.'
        : 'None of your pieces can reach this square. You are alone.',
    }));
    this.knots = h('knots', '', this.under);
    this.knots.dataset.nav = 'free';
    nav.tip(this.knots, () => ({
      icon: 'knot',
      cls: 'scarf',
      title: 'They wear your colour',
      text: `${this.kn.map((k) => `Your ${NAME[k.kind.toLowerCase()].toLowerCase()} from ${k.square}`).join(', ')}. Once, when you are nearly beaten, ${this.kn.length > 1 ? 'one of them' : this.kn[0]?.kind === 'Q' ? 'she' : 'he'} comes.`,
    }));
    this.kn = [];
    this.pows = h('pows', '', L);
    this.powEls = new Map();
    // --- them
    this.foe = h(
      'foebar',
      '<div class="nm"><span class="fi"></span><span class="disp"></span><span class="elite"></span><span class="his"></span></div>',
      L,
    );
    this.foeLife = life('foe');
    this.foe.append(this.foeLife.el);
    this.foeLife.el.classList.add('pe');
    this.foeLife.el.dataset.nav = 'free';
    nav.tip(this.foeLife.el, () =>
      this.boss
        ? {
            icon: 'k',
            cls: 'theirs',
            title: 'His life',
            text:
              'One piece of it for every square he can still flee to. When the last one is gone: checkmate.' +
              (this.S?.boss?.castled ? '<br>Behind the iron hardly a blow reaches him.' : ''),
          }
        : {
            icon: 'heart',
            cls: 'theirs',
            title: 'His life',
            text: this.foe.classList.contains('turned')
              ? 'He has changed his game. Now you have seen everything he can do.'
              : 'At the small diamond, half way, he changes his game.',
          },
    );
    this.grate = h('grate', '<i></i><i></i><i></i><b></b>', this.foeLife.el);
    this.shield = h('shield', icon('p').repeat(3), this.foeLife.el); // (somebody stands before the king: his life lies behind iron)
    this.guard = h('guardbar', '<span class="gi"></span>', this.foe);
    this.guardLife = life('foe');
    this.guard.append(this.guardLife.el);
    this.guard.dataset.nav = 'free';
    nav.tip(this.guard, () => {
      const k = this.S?.boss?.guard?.kind || 'r';
      return {
        icon: k,
        cls: 'theirs',
        title: 'His ' + NAME[k].toLowerCase(),
        text:
          k === 'r'
            ? 'The king has castled. Behind his three pawns hardly a blow reaches him: tear them down, or beat the rook first.'
            : 'While she stands, hardly a blow reaches him. Beat her first.',
      };
    });
    this.foeSup = h('sups', '', this.foe);
    // --- outside
    this.out = h('outside', '<div class="mini"></div><div class="call"><i class="dial"></i><span></span></div>', L);
    this.mini = this.out.querySelector('.mini');
    this.dial = this.out.querySelector('.dial');
    this.call = this.out.querySelector('.call span');
    this.cells = [];
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) this.cells[r * 8 + f] = h((r + f) % 2 ? 'L' : 'D', '', this.mini);
    this.out.dataset.nav = 'free';
    nav.tip(this.out, () => ({
      icon: 'board',
      title: 'The game goes on',
      text: 'What happens on the board while you fight. The marked square is where you are.',
    }));
    // --- the board phase
    this.goal = h('goal', '', L);
    this.turn = h('turn', '<i class="d"></i><span class="wh"></span><span class="sb"></span>', L);
    this.must = hint(G, 'army', '', 'must plate pe');
    this.turn.append(this.must);
    this.must.addEventListener('click', () => G.bus.emit('ui:hold', {}));
    this.acts = h('acts plate', '', L);
    this.moves = h('moves', '', L);
    this.mw = h('mw', '', L);
    nav.tip(this.moves, () => ({
      icon: 'sheet',
      title: 'Scoresheet',
      text: `Every move of this game. Yours are in green ink.<div class="mkl">${[
        ['!!', 'brilliant'],
        ['!', 'good'],
        ['?!', 'doubtful'],
        ['?', 'a mistake'],
        ['??', 'a blunder'],
      ]
        .map(([g, t]) => `<span>${markSVG(g)}</span><i>${t}</i>`)
        .join('')}</div>`,
    }));
    this.goal.dataset.nav = 'free';
    this.goal.classList.add('pe');
    nav.tip(this.goal, () =>
      this.manner()
        ? {
            icon: this.manner().icon,
            cls: 'theirs',
            title: this.manner().name,
            text: this.manner().tip,
            tags: 'He plays Black in this level',
          }
        : {
            icon: 'k',
            cls: 'theirs',
            title: 'Three real games',
            text: 'An endgame, a middlegame, an opening: every one earlier in the evening, and with more pieces on the board. In each of them you have to get to the king at the back.',
          },
    );
    this.moves.dataset.nav = 'free';
    this.aMove = hint(G, 'confirm', 'Move', 'act');
    this.aHold = hint(G, 'army', 'Let your army move', 'act pe');
    this.aHold.dataset.nav = 'free';
    this.aHold.addEventListener('click', () => {
      if (!this.aHold.classList.contains('off')) G.bus.emit('ui:hold', {});
    });
    nav.tip(this.aHold, () => ({
      icon: 'hold',
      title: 'Let your army move',
      text:
        (this.plan
          ? 'You stay where you are. Your army plays the arrow you drew, then they answer.'
          : 'You stay where you are. One of your pieces moves instead, then they answer.') +
        (this.wish && !this.wish.real && !this.plan
          ? `<div class="kt">${icon('knot')}<span>Do what ${this.wish.kind === 'q' ? 'she wants, and she' : 'he wants, and he'} wears your colour: once, when you are nearly beaten, ${this.wish.kind === 'q' ? 'she' : 'he'} comes.</span></div>`
          : ''),
    }));
    this.aThreat = hint(G, 'threats', 'Show danger', 'act pe');
    this.aThreat.dataset.nav = 'free';
    this.aThreat.addEventListener('click', () => {
      if (G.board?.active) G.board.thOn = !G.board.thOn;
    });
    nav.tip(this.aThreat, () => ({
      icon: 'threat',
      cls: 'theirs',
      title: 'Show danger',
      text: 'Everything they cover. One red tooth for each of them.',
    }));
    this.aBack = hint(G, 'brilliant', 'Take it back', 'act pe');
    this.aBack.dataset.nav = 'free';
    this.aBack.addEventListener('click', () => G.board?.choose({ type: 'back' }));
    nav.tip(this.aBack, () => ({ icon: 'jadoube', title: 'J’adoube', text: 'Your last move never happened.' }));
    this.aDown = hint(G, 'special', 'Be a pawn again', 'act pe');
    this.aDown.dataset.nav = 'free';
    this.aDown.addEventListener('click', () => G.board?.choose({ type: 'down' }));
    nav.tip(this.aDown, () => ({
      icon: 'p',
      title: 'Step out',
      text: 'You leave this body and are a pawn again, on the same square. It costs you the body, not the move. Only a pawn can become a queen on the last row.',
    }));
    this.aPause = hint(G, 'pause', 'Menu', 'act');
    this.aDrop = hint(G, 'back', 'Let go', 'act pe ask');
    this.aDrop.addEventListener('click', () => G.board?.drop());
    this.aPlan = hint(G, 'special', 'Plan it', 'act ask');
    this.aMove.classList.add('ask', 'go');
    this.aKnock = hint(G, 'listen', 'Knock on the wood', 'act pe knock');
    this.aKnock.insertAdjacentHTML('beforeend', '<span class="pips"></span>');
    this.aKnock.dataset.nav = 'free';
    nav.tip(this.aKnock, () => ({
      icon: 'listen',
      title: 'Knock',
      text: 'You knock on the board and hear for a moment who stands there. Three times per level.',
    }));
    this.aLook = h('act look novice');
    this.aAsk = hint(G, 'inspect', 'What is this?', 'act pe novice');
    this.aAsk.addEventListener('click', () => ui.inspect(true)); // the two best buttons, until you have used each of them twice
    this.aHold.classList.add('hold');
    this.acts.append(
      this.aMove,
      this.aPlan,
      this.aDrop,
      this.aHold,
      this.aDown,
      this.aBack,
      this.aThreat,
      this.aKnock,
      this.aLook,
      this.aAsk,
      this.aPause,
    );
    this.card = h('card plate', '', root);
    this.mode = null;
    this.form = 'p';
    this.sups = { w: [], b: [] };
    this.supEls = new Map();
    this.boss = false;
    this.fr = fr;
    this.ftc = ft;
    G.bus.on('board:hover', (e) => this.hover(e));
    G.bus.on('board:carry', () => this.verbs());
    G.bus.on('board:judged', () => {
      if (this.hov) this.hover({ ...this.hov, move: G.board?.byTo.get(this.hov.sq) || this.hov.move });
    });
    G.bus.on('board:turn', (e) => this.myTurn(e));
    G.bus.on('board:move', (e) => this.moved(e));
    G.bus.on('board:chosen', () => {
      this.hover({ sq: null });
      this.plan = null;
      this.wishes(null);
    });
    G.bus.on('board:plan', (p) => {
      this.plan = p;
      this.wishes(this.wish);
      if (p) G.settings.set('seenTips', { ...(G.settings.get('seenTips') || {}), plan: 1 });
    });
    G.bus.on('board:foreseen', ({ during }) => {
      if (during === 'board') this.ring(G.flow?.run?.gauge || 0, true);
    });
    G.bus.on('board:wish', (w) => this.wishes(w));
    G.bus.on('board:yours', (w) => this.wishes(w));
    G.bus.on('board:favour', () => this.ui.screens.tip('favour'));
    this.calls = new Map();
    G.bus.on('board:hand', () => this.holds());
    G.bus.on('board:ideas', ({ list }) => {
      if (list.length) this.ui.screens.offer(['hand'], 'hand' + (this.st?.moves.length || 0));
    });
    G.bus.on('power:gained', ({ id }) => {
      const e = this.powEls.get(id);
      if (e) this.flash(e);
    });
  }

  /** what some of them carry hangs on their chest, sealed: half way up, furthest from whoever stands before and behind him. And the king always wears his sign */
  medals() {
    const on = this.mode === 'board' && !this.blind && this.shown && this.G.flow?.name !== 'intro',
      seen = new Set(),
      P = this.G.pieces;
    let king = null;
    if (on)
      for (const p of P.map.values()) {
        if (p.kind === 'k' && p.side === 'b' && p.visible !== false) king = p;
        if (!p.carry || p.side !== 'b' || !byId[p.carry] || p.visible === false) continue;
        seen.add(p);
        let e = this.gifts.get(p);
        if (!e || e._id !== p.carry) {
          e?.remove();
          e = h('gift', `<b></b><b></b><i></i>${icon(byId[p.carry].icon || p.carry)}`, this.giftL);
          e._id = p.carry;
          this.gifts.set(p, e);
          requestAnimationFrame(() => setCls(e, 'on', true));
        }
        this.wear(e, p);
        setCls(e, 'far', this.hov && this.hov.sq !== p.sq);
      }
    if (king || this.km) {
      const e = (this.km ||= h('kmark', '<i></i><span></span>', this.giftL));
      setCls(e, 'on', !!king);
      if (king) {
        const s = this.st || {};
        setHTML(e.lastElementChild, icon(this.manner()?.icon || 'k'));
        this.wear(e, king);
        setCls(e, 'far', this.hov && this.hov.sq !== king.sq && !this.hov.move?.givesCheck);
        setCls(e, 'now', !!s.kingStands || (!!this.G.run?.first && s.level === 1));
      }
    }
    for (const [p, e] of this.gifts)
      if (!seen.has(p)) {
        e.remove();
        this.gifts.delete(p);
      }
  }
  /** whoever could help you has his hand up (notes/ORDERS.md), and whoever asks for your turn has the knot over his head. The sign itself can be clicked */
  hands() {
    const { board: B, pieces: P } = this.G,
      H = B?.hand,
      w = this.wish,
      on = this.mode === 'board' && !this.blind && this.shown && B?.active,
      seen = new Set(),
      L = on ? B.ideas.map((x) => [x.from, 'hand']) : [];
    if (on && w && !H) L.push([w.you ? w.to : w.from, w.real ? 'real' : 'wish']);
    for (const [sq, t] of L) {
      const p = P.map.get(sq) || (w?.you && sq === w.to ? { x: ((sq & 7) - 3.5) * 30, y: 0, z: (3.5 - (sq >> 3)) * 30, kind: 'p' } : null),
        k = t + sq;
      if (!p || p.visible === false || H?.sq === sq) continue;
      seen.add(k);
      let e = this.calls.get(k);
      if (!e) {
        e = h('call2 ' + t, `<i>${icon(t === 'hand' ? 'hand' : t === 'wish' ? 'knot' : 'book')}</i>`, this.giftL);
        const i = e.firstChild;
        i.addEventListener('pointerenter', () => {
          if (B.active) B.setHover(sq);
        });
        i.addEventListener('click', () => {
          if (!B.active) return;
          if (t === 'hand') B.take(sq);
          else if (this.wish?.you) {
            const m = B.byTo.get(sq);
            if (m) B.choose({ type: 'move', move: m });
          } else this.G.bus.emit('ui:hold', {});
        });
        this.calls.set(k, e);
        requestAnimationFrame(() => requestAnimationFrame(() => setCls(e, 'on', true)));
      }
      const q = this.ui.project(p.x - 9.5, (p.y || 0) + HIGH[p.kind] * 0.9, p.z);
      e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
      setCls(e, 'far', !!H || (this.hov && this.hov.sq !== sq));
      setCls(e, 'hot', !H && this.hov?.sq === sq);
    }
    for (const [k, e] of this.calls)
      if (!seen.has(k)) {
        this.calls.delete(k);
        setCls(e, 'on', false);
        setTimeout(() => e.remove(), 260);
      }
  }
  /** you have taken somebody by the hand, or let him go: the line on top asks, the keys say what they do now */
  holds() {
    this.headline();
    this.verbs();
    if (this.hov) this.hover(this.hov);
  }
  /** something you have found out by yourself: twice, and nobody mentions it again */
  learnt(k) {
    const K = this.G.settings.get('known') || {};
    if ((K[k] || 0) >= 2) return;
    this.G.settings.set('known', { ...K, [k]: (K[k] || 0) + 1 });
    this.verbs();
  }
  /** what a click would do right now */
  verbs() {
    const B = this.G.board,
      H = B?.active && B.hand,
      C = B?.active && B.carry?.on,
      x = this.hov,
      p = x?.piece,
      s = this.st;
    if (!s) return;
    const K = this.G.settings.get('known') || {},
      more = !this.G.run?.demo && s.turn === 'w' && s.moves.length > 1,
      pad = this.G.input.device === 'pad';
    setHTML(this.aLook, `${padCap(this.G, 'R')}<span>Look around</span>`);
    this.aLook.style.display = more && pad && !((K.look || 0) >= 2) ? '' : 'none';
    this.aAsk.style.display = more && !((K.ask || 0) >= 2) ? '' : 'none';
    setCls(this.acts, 'asking', !!H || C);
    setCls(this.acts, 'six', this.aAsk.style.display !== 'none' || this.aLook.style.display !== 'none');
    setCls(this.aMove, 'off', C && !H ? !x?.move : !!H && !x?.order?.ok);
    setText([...this.aDrop.children].at(-1), C ? 'Put back' : 'Let go');
    this.aPlan.style.display = pad && H && !C && !this.blind && x?.order ? '' : 'none';
    setText(
      [...this.aMove.children].at(-1),
      s.turn === 'look'
        ? 'I know it'
        : C
          ? 'Let go' +
            (H ? (x?.order?.ok ? `: send ${him(H.kind)}` : '') : x?.move ? (x.move.kind === 'attack' ? ': attack' : ': move') : '')
          : H
            ? x?.piece?.side === 'w' && !x.order && x.sq !== H.sq && !p.hero && !this.blind
              ? `Ask ${him(p.kind)}`
              : `Send ${him(H.kind)}`
            : x?.move
              ? x.move.kind === 'attack'
                ? 'Attack'
                : 'Move'
              : this.blind && x?.sq != null && !p?.hero && s.turn === 'w' && B?.active && B.info?.ask
                ? 'Who is there?'
                : p?.side === 'w' && !p.hero && !this.blind && s.turn === 'w' && B?.active && B.info?.ask
                  ? `Ask ${him(p.kind)}`
                  : 'Move',
    );
  }
  wear(e, p) {
    const q = this.ui.project(p.x, (p.y || 0) + HIGH[p.kind] * 0.44, p.z + 8);
    e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
  }
  /** PINNED: whoever would be there, if he didn't have to stand before his own king (chess/game.js bound()). Ours just as well */
  held(m, what, pcs) {
    const L = m.tied || [],
      b = L.filter((x) => x.side === 'b').map((x) => x.kind),
      w = L.filter((x) => x.side === 'w').map((x) => x.kind);
    return (
      (b.length ? `<div class="ln ours">${icon('pin')}Pinned, ${what}${pcs(b)}</div>` : '') +
      (w.length ? `<div class="ln n">${icon('pin')}Pinned, can’t help you${pcs(w)}</div>` : '')
    );
  }
  /** the one who has your scarf */
  thief(n) {
    const L = names(n.loot);
    return `<div class="gv scarf"><span class="gi">${icon('scarf')}</span><div><b>${He(n.kind)} has your scarf</b>${beaten(n.wins, n.kind)}${L ? ` and took your ${L}` : ''}. Beat ${him(n.kind)}, and ${L ? 'all of it' : 'it'} is yours again.</div></div>`;
  }
  gives(id) {
    const p = byId[id];
    return p
      ? `<div class="gv"><span class="gi">${icon(p.icon || id)}</span><div><b>${esc(p.name)}</b>${esc(p.foe || p.text)}</div></div>`
      : '';
  }

  show(on) {
    this.shown = on;
    setCls(this.el, 'on', on);
    if (!on) this.hover({ sq: null });
  }
  /** who plays Black in this level (src/run/manners.js), or nothing */
  manner() {
    return MANNERS[this.G.flow?.lv?.manner];
  }
  phase(m) {
    if (this.mode === m) return;
    this.mode = m;
    for (const e of [this.goal, this.turn, this.acts, this.moves, this.mw]) e.style.display = m === 'board' ? '' : 'none';
    for (const e of [this.foe, this.out, this.under, this.fr]) e.style.display = m === 'fight' ? '' : 'none';
  }
  flash(e) {
    e.classList.remove('fire');
    void e.offsetWidth;
    e.classList.add('fire');
  }

  setHero(form, hp, max) {
    hp = Math.min(hp, max);
    if (this.form !== form || !this.face.firstChild) {
      this.form = form;
      setHTML(this.face, icon(form));
      setText(this.nm.children[0], NAME[form]);
    }
    setHTML(this.nm.children[1], `${Math.max(0, Math.ceil(hp))}<i> / ${Math.round(max)}</i>`);
    const w = Math.round(190 * Math.pow(max / 100, 0.7)) / 10;
    setVar(this.hp.el, 'width', w + 'rem');
    this.hp.set(hp / max, hp / max < 0.3 && hp > 0);
  }
  /** in a fight: how far do the signs of your powers reach (right edge, upper edge)? What is written in the world stays beside them */
  powBox() {
    const k = `${this.fk} ${innerWidth} ${innerHeight} ${rem()}`;
    if (this.pbK !== k) {
      this.pbK = k;
      const P = this.pows,
        L = [...P.children].filter((e) => e.offsetWidth);
      this.pb = L.length
        ? [P.offsetLeft + Math.max(...L.map((e) => e.offsetLeft + e.offsetWidth)), P.offsetTop + Math.min(...L.map((e) => e.offsetTop))]
        : 0;
    }
    return this.pb;
  }
  setPowers(list) {
    const seen = new Set(),
      k = list.map((p) => p.id + p.n).join();
    if (k !== this.fk) {
      this.fk = k;
      this.fams = families(list);
      setHTML(this.sty, styleName(this.fams));
    }
    for (const p of list) {
      seen.add(p.id);
      let e = this.powEls.get(p.id);
      if (!e) {
        e = h(
          'pow ' + p.rarity + (p.use === 'board' && p.id !== 'adjourn' && p.id !== 'intermezzo' ? ' brd' : ''),
          icon(p.icon || p.id),
          this.pows,
        );
        e.dataset.nav = 'free';
        this.nav.tip(e, () => powerTip(e._power, this.G.run));
        this.powEls.set(p.id, e);
        const only = (on) => {
          const O = this.G.overlay;
          if (O?.t?.some((t) => t.power === p.id)) O.only = on ? p.id : null;
        };
        e._focus = () => only(true);
        e._blur = () => only(false);
        e.addEventListener('pointerenter', e._focus);
        e.addEventListener('pointerleave', e._blur);
        if (p.n > 1) h('n', '', e, 'span');
      }
      e._power = p;
      setCls(e, 'spent', p.left === 0);
      if (p.n > 1) {
        const n = e.querySelector('.n') || h('n', '', e, 'span');
        setText(n, p.n);
      }
    }
    for (const [id, e] of this.powEls)
      if (!seen.has(id)) {
        e.remove();
        this.powEls.delete(id);
      }
  }

  // ------------------------------------------------------------------------------------------------ board
  board(s) {
    if (!s) {
      this.show(false);
      this.mode = null;
      this.wishes(null);
      return;
    }
    setCls(this.ui.root, 'still', false);
    if (s.turn !== 'w' && this.wish) this.wishes(null);
    if (this.fight) return;
    this.show(true);
    this.phase('board');
    this.ring(this.G.run?.gauge || 0);
    this.setHero(s.form, s.hp, s.maxHp);
    this.setPowers(s.powers);
    if (this.grown && s.form === 'p') {
      const e = h('grew', `${icon('heart')}+${this.grown}`, null, 'b');
      this.nm.children[1].after(e);
      this.grown = 0;
      setTimeout(() => e.remove(), 3400);
    }
    const L = LEVEL[s.level];
    setHTML(
      this.goal,
      `<div class="disp"><span class="gold">${L.num}</span>&ensp;${L.name}</div>${s.kingStands ? `<div class="t mnr">${icon(this.manner()?.icon || 'k')}Nobody can help him any more</div>` : this.manner() ? `<div class="t mnr">${icon(this.manner().icon)}${esc(this.G.flow?.lv?.why || this.manner().line)}</div>` : `<div class="t mnr">${icon('k')}Fight your way to the king</div>`}`,
    );
    const look = s.turn === 'look',
      mine = s.turn === 'w';
    setCls(this.turn, 'w', mine || look);
    setCls(this.turn, 'b', !mine && !look);
    setCls(this.turn, 'look', look);
    this.st = s;
    if (!mine) this.can = null;
    this.headline();
    if (look) setVar(this.turn, '--p', Math.round(1000 * Math.max(0, Math.min(1, (s.sec ?? 0) / 10))) / 1000);
    this.verbs();
    this.aHold.style.display = this.aPause.style.display = look ? 'none' : '';
    setCls(this.aHold, 'off', !(mine && s.canHold));
    this.aBack.style.display = s.canBack ? '' : 'none';
    this.blind = !!this.G.run?.blindfold;
    this.aThreat.style.display = this.blind ? 'none' : '';
    this.aKnock.style.display = this.blind && !look ? '' : 'none';
    if (this.blind) {
      this.pips(this.aKnock, 3, s.knocks ?? 3, 0);
      setCls(this.aKnock, 'off', !(s.knocks ?? 3));
    }
    this.aDown.style.display = s.canDown && mine ? '' : 'none';
    setCls(this.acts, 'off', !mine && !look);
    this.sheet();
    this.fitActs();
  }
  /** your turn begins: what can you do at all? */
  myTurn(e) {
    this.can = { n: e.moves.length, hold: e.canHold !== false };
    this.headline();
    const s = this.st;
    if (!s) return;
    const S = this.ui.screens,
      L = e.moves,
      blind = !!this.G.run?.blindfold;
    if (!L.length) {
      S.hush();
      return;
    }
    const left = s.form === 'p' ? 7 - ((this.G.pieces.hero?.sq ?? 0) >> 3) : 9,
      seen = this.G.settings.get('seenTips') || {},
      q = left > 0 && left < 4 && !seen.queen1 && !seen.queen2 && !seen.queen3 && 'queen' + left; // the greatest thing in chess is no secret
    const g = this.G.flow.game,
      here = !blind && g?.support?.(g.heroSq)?.theirs?.length > 0,
      teeth = L.some((m) => m.threats?.length),
      prey = L.filter((m) => m.kind === 'attack' && !m.boss).length; // (a hint waits until its thing lies on the board)
    S.offer(
      blind
        ? [q, 'ear', s.moves.length > 1 && 'knock', 'call']
        : [
            this.G.run?.first && s.level === 1 && !s.moves.length && 'way',
            q,
            'move',
            here && s.moves.length > 0 && 'here',
            teeth && s.moves.length > 0 && 'threat',
            s.carriers?.length && 'gift',
            (this.G.run?.fights || 0) > 0 && prey > 0 && 'leaves',
            L.some((m) => m.givesCheck && !m.cornersKing) && 'king',
            s.moves.length > 5 && e.canHold && 'hold',
            s.level > 1 && (this.G.run?.fights || 0) > 2 && e.canHold && 'plan',
          ],
      (this.G.run?.fights || 0) + ':' + s.moves.length,
    );
  }
  /** you are back: what happened while you fought, in one breath. {n, ours, theirs: kinds that fell, fresh: [{sq, kind}] who can reach you now and could not before} */
  meanwhile({ n, ours = [], theirs = [], fresh = [] }) {
    const L = (a) => a.map((k) => icon(k)).join(''),
      F = [...new Set(fresh.map((x) => x.kind))],
      lost = theirs.length || ours.length;
    clearTimeout(this.mwT);
    setHTML(
      this.mw,
      `<span>${n} move${n === 1 ? '' : 's'} while you fought</span>${theirs.length ? `<span class="theirs">They lost${L(theirs)}</span>` : ''}${ours.length ? `<span class="ours">We lost${L(ours)}</span>` : ''}${lost ? '' : '<span>Nobody fell</span>'}${F.length ? `<span class="now">${L(F)}${F.length > 2 ? `${F.length} of them can reach you now` : 'can reach you now'}</span>` : ''}`,
    );
    setCls(this.mw, 'on', true);
    setCls(this.ui.root, 'mwhile', true);
    this.mwT = setTimeout(
      () => {
        setCls(this.mw, 'on', false);
        setCls(this.ui.root, 'mwhile', false);
      },
      F.length ? 4600 : 3600,
    );
  }
  /** the one line on top: whose turn it is, what is wrong, and what to do about it */
  headline() {
    const s = this.st,
      c = this.can;
    if (!s) return;
    let t = 'Their move',
      sub = '',
      must = '';
    if (s.turn === 'fight') t = '';
    else if (s.turn === 'look') t = `Look well · ${Math.max(0, Math.ceil(s.sec ?? 0))}`;
    else if (s.turn === 'w') {
      if (s.kingStands) t = 'Take the king';
      else if (s.inCheck) {
        t = 'Your king is in check';
        if (c) {
          if (!c.n) must = 'Your army helps him';
          else sub = c.hold ? 'Help him, or let your army do it' : 'Only you can help him';
        }
      } else {
        t = 'Your move';
        if (c && !c.n && c.hold) {
          t = 'You cannot move';
          must = 'Let your army move';
        }
      }
      const H = this.G.board?.active && this.G.board.hand;
      if (H) {
        must = '';
        t = `Our ${NAME[H.kind].toLowerCase()}. Where to?`;
        sub = '';
        if (H.map && ![...H.map.values()].some((o) => o.ok)) {
          t = `Our ${NAME[H.kind].toLowerCase()}`;
          sub = H.map.size ? 'There is no good way from here' : `${He(H.kind)} cannot move`;
        }
      }
    }
    setText(this.turn.children[1], t);
    setText(this.turn.children[2], sub);
    setText(this.must.lastElementChild, must);
    setCls(this.must, 'on', !!must);
    setCls(this.turn, 'chk', !!s.inCheck && s.turn === 'w');
    setCls(this.ui.root, 'stuck', !!must);
  }
  sheet() {
    this.mvH = 0;
    const g = this.G.flow?.game;
    if (!g || !g.score) return;
    const rows = pairs(g.score, this.G.flow.lv?.move || 1).slice(-5);
    if (!rows.length) {
      setHTML(
        this.moves,
        `<div class="sc">Scoresheet</div><div class="ln"><span class="n">${this.G.flow.lv?.move || 1}</span><span>…</span></div>`,
      );
      return;
    }
    setHTML(
      this.moves,
      '<div class="sc">Scoresheet</div>' +
        rows.map((r) => `<div class="ln num"><span class="n">${r.n}</span>${cell(r.w)}${cell(r.b)}</div>`).join(''),
    );
  }
  hover(e) {
    this.hov = e.sq === null || e.sq === undefined ? null : e;
    const c = this.card;
    if (!this.hov || (!e.move && !e.piece && !e.order && !e.way)) {
      if (!this.blind) this.hov = null;
      this.verbs();
      this.hov = null;
      setCls(c, 'on', false);
      setCls(this.lead, 'on', false);
      return;
    }
    this.verbs();
    const o = e.order,
      H = this.G.board?.hand,
      ask = !this.G.run?.demo && this.G.board?.active && this.G.board.info?.ask && !this.G.board.carry?.on,
      m = e.move,
      p = e.piece,
      at2 = (s) => this.G.pieces.at(s),
      at = (s) => at2(s)?.kind;
    const pcs = (a) =>
      `<span class="pcs">${a
        .slice(0, 5)
        .map((k) => icon(k))
        .join('')}</span>`;
    let s = '';
    const mk = m?.mark && this.G.run?.has?.('device') ? markSVG(m.mark) : '',
      pw = m?.kind === 'power' && this.G.run?.list?.().find((x) => x.id === m.power);
    if (o) s = this.orderCard(o, H, pcs);
    else if (pw) {
      const v = m.victim || (p && !p.hero ? p.kind : null);
      s = `<div class="hd"><span class="teal">${icon(pw.id)}</span><span class="disp">${esc(pw.name)}</span></div><div class="how">${m.swap ? `Change places with this ${NAME[v].toLowerCase()}.` : m.touch ? `Touch the ${NAME[v].toLowerCase()}. It has to move.` : v ? `Attack the ${NAME[v].toLowerCase()} from here.` : 'Go there.'} Once per level.</div>`;
    } else if (this.blind && m) {
      // in the dark the card knows nothing: you have to listen
      s = `<div class="hd"><span class="ours">${icon(m.kind === 'attack' ? 'strike' : 'move')}</span><span class="disp">${m.kind === 'attack' ? 'Strike on ' : 'To '}${name64(m.to)}</span></div><div class="how">Listen: who is near?</div>`;
    } else if (this.blind && p && !p.hero) {
      this.hov = null;
      setCls(c, 'on', false);
      setCls(this.lead, 'on', false);
      return;
    } else if (m && m.kind === 'attack') {
      s = `<div class="hd"><span class="theirs">${icon(m.victim)}</span><span class="disp">${m.boss ? KING[this.G.run?.level || 3] : NAME[m.victim]}</span>${mk}</div><div class="how">${PIECE[m.victim].foe}</div>`;
      const w = m.support.map((x) => x.kind),
        b = m.theirs.map((x) => x.kind);
      if (m.boss)
        s += w.length
          ? `<div class="ln ours">${icon('cover')}Helps you${pcs(w)}</div>`
          : `<div class="ln n">${icon('cover')}Nobody helps you there</div>`;
      else s += `<div class="ln ours">${icon('strike')}You strike first, ${w.length ? 'with' + pcs(w) : 'alone'}</div>`; // (whoever attacks has his army ready: fight/sim/support.js)
      const back = m.boss || !(this.G.run?.level > 1) || this.G.run.first ? [] : b.filter((k) => k !== 'p' && k !== 'k'),
        late = back.length ? b.filter((k) => k === 'p' || k === 'k') : b; // THEY TAKE BACK (fight/sim/support.js, the same rule: from the second level on, not in somebody's first run, not beside a king)
      if (back.length)
        s += `<div class="ln theirs">${icon('threat')}Protected: hit him, and ${back.length > 1 ? 'they take' : 'it takes'} back${pcs(back)}</div>`;
      if (late.length) s += `<div class="ln theirs">${icon('threat')}${m.boss ? 'Helps him' : 'Helps him, but late'}${pcs(late)}</div>`;
      s += this.held(m, 'can’t help him', pcs);
      if (m.victim === 'p' && b.includes('p'))
        s += `<div class="ln theirs">${icon('chain')}In a chain: hit him, and the one behind hits back</div>`;
      if (!m.boss) s += leaves(m.victim);
      else if (this.manner())
        s += `<div class="gv"><span class="gi">${icon(this.manner().icon)}</span><div><b>${this.manner().name}</b>${esc(this.manner().line)}</div></div>`;
      if (p?.carries) s += this.gives(p.carries);
    } else if (m) {
      const w = m.support.map((x) => x.kind),
        b = m.threats.map(at).filter(Boolean);
      const last = m.kingComes || m.cornersKing;
      s = `<div class="hd"><span class="${last ? 'theirs' : 'ours'}">${icon(m.promo ? 'q' : last ? 'k' : 'move')}</span><span class="disp">${m.promo ? 'Become the queen' : m.kingComes ? 'He comes himself' : m.cornersKing ? 'He has to stand' : (m.givesCheck ? 'Check from ' : 'To ') + name64(m.to)}</span>${mk}</div>`;
      if (last)
        s += `<div class="how">${m.kingComes ? 'Check, and nobody else can help the king. The last fight of this level.' : 'Check, and nobody can help the king any more. Take him with your next move.'}</div>`;
      else if (m.givesCheck) s += '<div class="how">His pieces have to take you, or step in between.</div>';
      s += b.length
        ? `<div class="ln theirs">${icon('threat')}Can strike you first${pcs(b)}</div>`
        : `<div class="ln n">${icon('tick')}Nobody reaches you there</div>`;
      if (w.length) s += `<div class="ln ours">${icon('cover')}Helps you there${b.length ? ', but late' : ''}${pcs(w)}</div>`;
      s += this.held(m, 'can’t strike you', pcs);
    } else if (!p) {
      // the crown on the last row
      s = `<div class="hd"><span class="ours">${icon('q')}</span><span class="disp">The last row</span></div><div class="how">Reach it as a pawn, and you are a queen.</div>${e.way.never ? wayLines(e.way, 'p') : `<div class="ln ours">${icon('move')}${steps(e.way.n)}</div>`}`;
    } else {
      const mine = p.side === 'w';
      s = `<div class="hd"><span class="${mine ? 'ours' : 'theirs'}">${icon(p.kind)}</span><span class="disp">${p.hero ? 'You' : (mine ? 'Our ' : '') + (mine ? NAME[p.kind].toLowerCase() : NAME[p.kind])}</span></div><div class="how">${mine && p.kind === 'k' ? 'One step at a time. He cannot lose this game. Only you can.' : PIECE[p.kind].move}${mine ? '' : '<br>' + PIECE[p.kind].foe}</div>${mine ? (p.hero ? (p.kind === 'p' ? (e.way?.never ? wayLines(e.way, 'p') : `<div class="ln ours">${icon('q')}${steps(e.way?.n || 7 - (e.sq >> 3))}, and you are a queen</div>`) : wayLines(e.way, 'me')) : `${at2(e.sq)?.favour ? `<div class="kt">${icon('knot')}<span><b>${p.kind === 'q' ? 'She' : 'He'} wears your colour</b>Once, when you are nearly beaten, ${p.kind === 'q' ? 'she' : 'he'} comes, from wherever ${p.kind === 'q' ? 'she' : 'he'} stands.</span></div>` : ''}${e.idea ? `<div class="kt gold">${icon('hand')}<span><b>${helps(e.idea)}</b>if you let ${him(p.kind)} go to ${name64(e.idea.to)}</span></div>` : `<div class="ln ours">${icon('cover')}Helps you on the gold squares</div>`}${ask && H?.sq !== e.sq ? `<div class="ln n ky">${keyHTML(this.G, 'confirm')}Ask ${him(p.kind)} to move</div>` : ''}`) : wayLines(e.way, p.kind) + (p.kind === 'k' && this.manner() ? `<div class="gv"><span class="gi">${icon(this.manner().icon)}</span><div><b>${this.manner().name}</b>${esc(this.manner().tip)}</div></div>` : leaves(p.kind))}${p.carries ? this.gives(p.carries) : ''}`;
    }
    if (m && this.wish?.you && this.wish.to === e.sq) s += `<div class="ln ours">${icon('book')}As it was played</div>`;
    const nem = p && !p.hero && !pw && !(this.blind && m) && this.G.pieces.at(e.sq)?.nemesis;
    if (nem) s = s.replace(/<div class="gv">.*$/s, '') + this.thief(nem);
    setHTML(c, s);
    this.placeCard();
    setCls(c, 'on', true);
    setCls(this.lead, 'on', true);
    setCls(this.lead, 'bad', !!(o ? !o.ok : m && (m.kind === 'attack' || m.threats?.length)));
  }
  /** he is in your hand, and you point at a square: he goes, and that is what it is good for; or he doesn't, and says why */
  orderCard(o, H, pcs) {
    const K = NAME[o.kind],
      at = name64(o.to),
      i = H?.idea?.to === o.to ? H.idea : null,
      me = this.G.flow?.game?.heroSq,
      L = o.helps.filter((q) => q !== me).map(name64),
      here = o.helps.includes(me);
    if (!o.ok) {
      const by = o.by && `${NAME[o.by.kind].toLowerCase()} on ${name64(o.by.sq)}`,
        b = o.best !== null && o.best !== undefined ? this.G.pieces.at(o.best) : null;
      return `<div class="hd"><span class="theirs">${icon(o.kind)}</span><span class="disp">Not to ${at}</span></div><div class="ln theirs">${icon(o.no === 'yours' ? 'crown' : 'threat')}<span>${{ lost: `Their ${by} takes ${him(o.kind)} there`, better: `${He(o.kind)} has something better to do${b || o.best == null ? '' : ': ' + name64(o.best)}`, urgent: b ? `Our ${NAME[b.kind].toLowerCase()} on ${name64(o.best)} is more urgent` : 'Something else is more urgent', yours: 'That would be mate. And mate is yours' }[o.no] || 'That would cost us too much'}</span></div>`;
    }
    return `<div class="hd"><span class="ours">${icon(o.kind)}</span><span class="disp">${o.castle ? 'Castles' : o.victim ? `${K} takes ${NAME[o.victim].toLowerCase()}` : `${K} to ${at}`}</span></div>${i ? `<div class="ln ours">${icon('hand')}<span>${helps(i)}</span></div>` : ''}${(L.length || here) && !(i && i.why === 'cover' && !here && L.length < 2) && !(i && i.why === 'here' && !i.who && !L.length) ? `<div class="ln ours">${icon('cover')}<span>${here ? 'Covers you where you stand' : 'Covers'}${L.length ? `${here ? ', and' : ''} ${list(L)}${here ? '' : ' for you'}` : ''}</span></div>` : ''}<div class="ln n">${icon('clock')}Then it is their move</div>`;
  }
  placeCard() {
    if (this.hov) this.beside(this.card, this.lead, this.hov.sq);
  }
  /** a card stands always on the right, beside the board: the 64 squares stay free. A fine line leads to the square it is about */
  beside(card, lead, sq) {
    const f = sq & 7,
      r = sq >> 3,
      p = this.ui.project((f - 3.5) * 30 + 15, 0.5, (3.5 - r) * 30),
      W = innerWidth,
      H = innerHeight,
      u = W / 120,
      px = p.x,
      py = p.y;
    if (card._cs !== card._h || card._cw !== W) {
      card._cs = card._h;
      card._cw = W;
      card.cw = card.offsetWidth;
      card.ch = card.offsetHeight;
      this.mvH = 0;
    }
    const { cw, ch } = card;
    const x = W - 2.6 * u - cw,
      foot = Math.max(10 * u, (this.mvH ||= this.moves.offsetHeight + 3.3 * rem())),
      y = Math.max(3 * u, Math.min(H - ch - foot, py - ch / 2)), // (it never lies on the scoresheet, which has up to five lines)
      ly = Math.max(y + u, Math.min(y + ch - u, py)),
      dx = x - px,
      dy = ly - py;
    card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    lead.style.width = Math.max(0, Math.hypot(dx, dy)).toFixed(1) + 'px';
    lead.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
  }

  // ------------------------------------------------------------------------------------------------ fight
  startFight(ft) {
    this.fight = ft;
    this.said = {};
    this.coach.stop();
    setCls(this.ui.root, 'still', false);
    if (!ft) {
      this.hurt.style.opacity = 0;
      return;
    }
    this.hover({ sq: null });
    setCls(this.ui.root, 'chosen', false);
    this.show(true);
    this.phase('fight');
    const S = (this.S = ft.sim),
      o = S?.o || {};
    this.boss = !!S?.boss;
    setCls(this.foe, 'boss', this.boss);
    setCls(this.foe, 'turned', false);
    this.foeLife.v = this.guardLife.v = -1;
    if (this.boss) setVar(this.foe, '--sg', `${100 / S.boss.max}%`);
    this.bossBars(S);
    this.nEl = 0;
    this.kind = null;
    this.blind = !!this.G.run?.blindfold;
    this.ear.style.display = this.blind ? '' : 'none';
    const his = this.foe.querySelector('.his');
    his.replaceChildren();
    for (const id of o.enemy?.powers || []) {
      const p = byId[id];
      if (!p) continue;
      const e = h('pow foe ' + p.rarity, icon(p.icon || id), his);
      e.dataset.nav = 'free';
      e.dataset.id = id;
      this.nav.tip(e, () => ({
        icon: p.icon || id,
        cls: 'theirs',
        title: esc(p.name),
        text: esc(p.foe || p.text),
        tags: 'He carries it. Beat him and it can be yours.',
      }));
    }
    for (const e of this.supEls.values()) e.remove();
    this.supEls.clear();
    this.army.replaceChildren();
    this.foeSup.replaceChildren();
    this.sups.wn = -1;
    this.drawMini();
    setText(this.call, '');
    this.hurtV = 0;
    this.named(S?.boss?.e || S?.foe);
    if (ft.on && !ft._hud) {
      ft._hud = true;
      ft.on((e) => this.event(e));
    }
  }
  event(e) {
    if (e.t === 'mark') this.note(e);
    if (e.t === 'count') this.count(e);
    if (e.t === 'turn') setCls(this.foe, 'turned', true);
    if (e.t === 'power') {
      const x =
        e.side === 'b'
          ? this.foe.querySelector(`.pow[data-id="${e.id}"]`)
          : e.id?.startsWith('style_')
            ? this.sty.querySelector(`[data-verb="${e.id.slice(6)}"]`)
            : this.powEls.get(e.id);
      if (x) this.flash(x);
    } // the one that works lights up
    if (e.t === 'spawn' && e.from != null && e.ent?.side === 'b') this.hisArmy('p', e.from, { ent: e.ent });
    if (e.t === 'support' && e.side === 'b' && e.kind !== 'k')
      this.hisArmy(e.kind, e.from, e.pts ? { x: e.pts[0][0], z: e.pts[0][1] } : { x: e.x, z: e.z });
    if (e.t === 'supportReady' && e.back) this.hisArmy(e.kind, e.from, e, true);
    if (e.t === 'support' && e.back) {
      const x = this.supEls.get('b' + e.kind + e.from);
      if (x) {
        x.classList.remove('go');
        void x.offsetWidth;
        x.classList.add('go');
      }
    }
    if (e.t === 'lastRank' && e.on) this.ui.screens.inFight('rank');
    if (e.t === 'cover' && e.on && !this.blind) this.ui.screens.inFight('chain');
    // pressed, but not ready: the sign it is about shakes its head
    if (e.t === 'notYet' || e.t === 'noCall') {
      const x = e.t === 'noCall' ? this.army : { ult: this.med, heavy: this.spec, dash: this.dash }[e.what];
      if (x) {
        x.classList.remove('shake');
        void x.offsetWidth;
        x.classList.add('shake');
      }
    }
    // the last blow: he falls alone in the picture
    if (e.t === 'mate' || (e.t === 'death' && e.ent?.role === 'enemy')) setCls(this.ui.root, 'still', true);
    if (e.t === 'hit' && e.dst?.role === 'hero') this.hurtV = Math.min(1, 0.45 + (e.dmg || 10) / 40);
    // one of yours has not forgotten (notes/FAVOUR.md)
    if (e.t === 'favour' && e.n === 'call')
      for (const c of this.ui.screens.capL.children) if (!c.dataset.who?.startsWith('Our')) setCls(c, 'on', false); // what was said before doesn't belong to it
    if (e.t === 'favour' && (!e.n || e.n === 'come')) {
      const k = (e.kind || 'n').toLowerCase();
      this.ui.screens.banner(`Your ${NAME[k].toLowerCase()}`, {
        sub: `${k === 'q' ? 'She' : 'He'} has not forgotten`,
        kind: 'favour',
        time: 2.2,
      });
    }
  }
  /** somebody looks on and annotates: what you did has a name, and behind it stands his sign */
  over(E) {
    const o = this.fight?.view?.root?.position || { x: 0, z: 0 };
    return { ent: E, X: o.x, Z: o.z, y: (E.role === 'boss' || E.kind === 'k' ? TALL.k : TALL[E.kind] || 2.2) + 0.5 };
  }
  note({ glyph, name, ent }) {
    if (!ent) return;
    const mate = /mate$/i.test(name) && this.boss;
    let brief = false;
    // the same small word again within six seconds says nothing new (the ring fills all the same). And a great one, the fourth time in one fight, is only its two signs: the word is a reward, not a sticker (S2 counted 13 'En passant' against a king)
    if (this.S && name) {
      const o = (this.said[name] ||= { n: 0, t: -99 }),
        d = this.S.t - o.t;
      if (glyph === '!' && d < 6) return;
      if (d > 25) o.n = 0;
      o.t = this.S.t;
      brief = glyph === '!!' && ++o.n > 3 && !mate;
    }
    if (glyph === '!!') this.tally = this.tally && ((this.tally.t = 0), null);
    this.ui.screens.mark(glyph, glyph === '?' || brief ? '' : name, this.over(ent), {
      cls: mate ? 'big' : glyph === '!!' ? 'hi' : glyph[0] === '?' ? 'bad' : '',
      sec: mate ? 2.4 : brief ? 0.9 : glyph === '!!' ? 1.75 : glyph === '?' ? 0.95 : 1.4,
    });
  }
  /** a move that gets ready hit by hit is written down line by line */
  count({ ent, n, of, text }) {
    const old = this.tally,
      L = n > 1 && old?.ent === ent ? old.lines : [];
    L.push(text);
    if (old) old.t = 0;
    if (n >= of) {
      this.tally = null;
      return;
    }
    const at = this.over(ent);
    at.X += ent.r * 1.15 + 0.35;
    const s = this.ui.screens.mark('', '', at, { cls: 'tally num', sec: 2.6 });
    s.e.firstChild.innerHTML = L.map((t, i) => `<i${i === L.length - 1 ? ' class="new"' : ''}>${esc(t)}</i>`).join('');
    s.lines = L;
    s.ent = ent;
    this.tally = s;
  }
  /** the line at the bottom stands in the middle, unless your life is so long that it reaches there (a rook, a queen): then in the middle of what is left, between the life and the scoresheet; and where that is not enough (the large interface), the two hints for beginners go and the rest is written smaller */
  fitActs() {
    const B = this.acts;
    if (!this.st || !B.offsetWidth) return;
    const W = innerWidth,
      r = rem(),
      put = (x, k) => {
        if (this.actX !== x) {
          this.actX = x;
          B.style.left = x ? x + 'px' : '';
        }
        setVar(B, '--k', k);
      };
    if (W / innerHeight <= 1.3) {
      setCls(B, 'few', false);
      put(0, 1);
      return;
    } // (a high window: the line has a row of its own, ui.css)
    const m = this.moves.getBoundingClientRect(),
      l = this.hp.el.getBoundingClientRect().right,
      e = m.width ? m.left : W,
      room = e - l - r * 1.4;
    setCls(B, 'few', false);
    let w = B.offsetWidth;
    if (w * 0.8 > room) {
      setCls(B, 'few', true);
      w = B.offsetWidth;
    }
    const k = Math.min(1, Math.floor((room / w) * 100) / 100),
      g = r * (k < 1 ? 0.7 : 1.6),
      h = (w * k) / 2;
    put(Math.round(l + g + 2 * h > e - g ? (l + e) / 2 : Math.max(l + g + h, Math.min(e - g - h, W / 2))), k);
  }
  /** the brilliant ring: 0..1. fed: a piece of it came just now, on the board */
  ring(v, fed = false) {
    const g = Math.round((v || 0) * 200) / 2;
    if (fed) {
      setCls(this.med, 'fed', true);
      clearTimeout(this.fedT);
      this.fedT = setTimeout(() => setCls(this.med, 'fed', false), 1500);
    }
    if (g === this.gv) return;
    this.gv = g;
    this.gauge.setAttribute('stroke-dasharray', `${g} 100`);
    setCls(this.med, 'full', g >= 100);
    if (g >= 100) setHTML(this.ult, markSVG('!!') + keyHTML(this.G, 'brilliant'));
  }
  frame(rdt) {
    if (this.mode === 'board' && ((this.fitT = (this.fitT || 0) - rdt) <= 0 || this.fitW !== innerWidth)) {
      this.fitT = 0.2;
      this.fitW = innerWidth;
      this.fitActs();
    }
    this.hp.tick(rdt);
    this.foeLife.tick(rdt);
    this.guardLife.tick(rdt);
    this.medals();
    this.hands();
    if (this.mode === 'board') {
      const a = this.G.input.aimStick.active && this.G.board?.active;
      if (a && !this.aimOn) this.learnt('look');
      this.aimOn = a;
    }
    this.hisFrame(rdt);
    if (this.hov && this.mode === 'board') this.placeCard();
    const ft = this.fight;
    if (!ft || this.mode !== 'fight') return;
    const S = ft.sim,
      st = ft.state,
      me = st?.hero;
    let foe = st?.enemy;
    if (!me) return;
    if (me.maxHp) this.setHero(me.kind || this.form, me.hp, me.maxHp);
    if (S) {
      this.ring(S.gauge);
      this.pips(this.dash, me.st?.charges || 1, me.charges, 1 - (me.chargeT || 0) / (me.st?.dashCd || 1));
      const hv = me.moves?.heavy;
      if (hv) this.pips(this.spec, hv.charges || 1, hv.cd ? me.heavyN : 1, hv.cd ? 1 - (me.heavyT || 0) / hv.cd : 1);
      this.support(S.support?.list || []);
      this.favours();
      if (S.favour?.holds) this.owed = 0.3;
      else if (this.owed > 0) this.owed -= rdt;
      setCls(this.ui.root, 'owed', this.owed > 0);
      if (this.blind) this.pips(this.ear, 1, S.listenCd > 0 ? 0 : 1, 1 - (S.listenCd || 0) / 5);
      const L = S.support?.list || [],
        call = L.some((s) => s.side === 'w' && s.kind !== 'p' && s.kind !== 'k' && s.cd <= 0);
      this.coach.frame(rdt, { form: me.kind || this.form, call, full: S.gauge >= 1, blind: this.blind });
    }
    if (S?.boss) {
      foe = S.boss.e;
      this.bossBars(S);
    }
    this.named(foe);
    const f = this.G.flow;
    if (f && f.plyT !== undefined) setVar(this.dial, '--p', Math.round(100 * (1 - Math.max(0, f.plyT) / 5)));
    if (this.hurtV > 0.004) {
      this.hurtV *= Math.exp(-rdt * 4.2);
      this.hurt.style.opacity = this.hurtV.toFixed(3);
    } else if (this.hurtV) {
      this.hurtV = 0;
      this.hurt.style.opacity = 0;
    }
  }
  /** who stands over there: his name, his sign, his life */
  named(foe) {
    const S = this.S,
      kind = foe?.kind;
    if (kind && kind !== this.kind) {
      this.kind = kind;
      const o = S?.o?.enemy || {};
      setHTML(this.foe.querySelector('.fi'), icon(kind));
      setText(
        this.foe.querySelector('.disp'),
        kind === 'k' ? KING[this.G.run?.level || o.level || 3] : this.boss ? 'The ' + NAME[kind].toLowerCase() : NAME[kind],
      );
      const N = o.nemesis;
      setCls(this.foe, 'thief', !!N);
      if (N) setHTML(this.foe.querySelector('.elite'), icon('scarf') + '<span>has your scarf</span>');
      else setText(this.foe.querySelector('.elite'), foe.title || o.title || '');
    }
    if (foe?.maxHp) this.foeLife.set(foe.hp / foe.maxHp, false);
  }
  bossBars(S) {
    const B = S?.boss,
      g = B?.guard && !B.guard.dead ? B.guard : null;
    setCls(this.guard, 'on', !!g);
    setCls(this.foe, 'held', !!(B && B.castled));
    if (!B) {
      setCls(this.shield, 'on', false);
      setCls(this.grate, 'on', false);
      return;
    }
    if (g) {
      setHTML(this.guard.firstElementChild, icon(g.kind));
      this.guardLife.set(g.hp / g.maxHp, false);
    }
    const up = !!(B.castled && B.type === 'kr' && B.shield),
      n = up ? 3 - (B.torn || 0) : 0;
    setCls(this.shield, 'on', up);
    for (let i = 0; i < 3; i++) setCls(this.shield.children[i], 'gone', up && i >= n);
    const G4 = this.grate.children,
      m = !B.castled ? 0 : up ? n : 3;
    setCls(this.grate, 'on', B.castled);
    for (let i = 0; i < 3; i++) setCls(G4[i], 'gone', i >= m);
    setCls(G4[3], 'gone', !B.castled || B.type !== 'kq');
    if (g && B.type === 'kq') setHTML(G4[3], icon(g.kind));
    setVar(this.foe, '--held', B.castled ? Math.round((B.factor?.() ?? 0.25) * 100) / 100 : 1);
  }
  pips(e, max, n, p) {
    const c = e === this.aKnock ? e.querySelector('.pips') || h('pips', '', e, 'span') : e.lastElementChild;
    if (c.childElementCount !== max) {
      c.innerHTML = '<i class="pip"></i>'.repeat(max);
    }
    setCls(e, 'off', n <= 0);
    for (let i = 0; i < max; i++) {
      const x = c.children[i];
      setCls(x, 'on', i < n);
      setVar(x, '--p', i === n ? Math.round(Math.max(0, Math.min(1, p)) * 20) * 5 + '%' : '0%');
    }
  }
  /** those of yours who wear your colour and would come (notes/FAVOUR.md): one small green knot for each */
  favours() {
    const F = this.S?.favour,
      L = F
        ? F.ready
          ? [{ kind: F.who.kind, square: 'abcdefgh'[F.who.from & 7] + ((F.who.from >> 3) + 1) }]
          : []
        : this.S?.favours || this.S?.o?.favours || [],
      k = L.map((x) => x.kind + x.square).join(' ');
    if (k === this.knS) return;
    this.knS = k;
    this.kn = L;
    setHTML(this.knots, L.map((x) => `<span>${icon(x.kind.toLowerCase())}${icon('knot')}</span>`).join(''));
  }
  support(list) {
    const seen = new Set(),
      P = this.S?.support,
      back = P?.takes;
    let w = 0,
      b = 0;
    for (const s of list) {
      const k = s.side + s.kind + s.from;
      seen.add(k);
      s.side === 'w' ? w++ : b++;
      let e = this.supEls.get(k);
      if (!e) {
        e = h('sup new' + (s.side === 'b' ? ' foe' : ''), '<i class="cd"></i>' + icon(s.kind));
        this.nav.tip(e, () => ({
          ...pieceTip(s.kind, s.side),
          text: s.style
            ? 'Rides with you, wherever you are. Call it and it strikes.'
            : s.side === 'w'
              ? `Covers this square from ${name64(s.from)}. ${s.kind === 'p' ? 'Fights at your side.' : s.kind === 'k' ? 'While your king is near, you take less damage.' : 'Call it and it strikes from there.'}`
              : `Covers this square from ${name64(s.from)}. ${s.kind === 'p' ? 'Comes to help him.' : s.kind === 'k' ? 'Shakes the floor under you.' : this.S?.support?.takes ? 'When you hit him, it takes back. Then it needs a while.' : 'Strikes at you from there.'}`,
        }));
        (s.side === 'w' ? this.army : this.foeSup).append(e);
        this.supEls.set(k, e);
      }
      if (s.cd > (e.cd ?? 0) + 0.01) e.full = s.cd;
      e.cd = s.cd;
      const calm = s.kind === 'p' || s.kind === 'k',
        rest = calm ? 0 : Math.max(0, s.cd) / (e.full || s.full || 9);
      setCls(e, 'wait', rest > 0);
      setCls(e, 'rdy', rest <= 0 && !calm && (s.side === 'w' || (back && !s.beat)));
      setVar(e.firstElementChild, '--p', Math.round((1 - Math.min(1, rest)) * 40) / 40);
    }
    for (const [k, e] of this.supEls)
      if (!seen.has(k)) {
        e.remove();
        this.supEls.delete(k);
      }
    if (w !== this.sups.wn) {
      this.sups.wn = w;
      this.keyEl?.remove();
      this.keyEl = null;
      if (w) {
        this.keyEl = h('', keyHTML(this.G, 'army'), null, 'span');
        this.army.prepend(this.keyEl);
      }
    }
    this.sups.w.length = w;
    this.sups.b.length = b;
  }
  rekey() {
    if (this.blind && this.st) this.pips(this.aKnock, 3, this.st.knocks ?? 3, 0);
    this.sups.wn = -1;
    this.gv = -1;
    this.wishes(this.wish);
    this.headline();
    this.verbs();
  }
  /** the first time one of his reaches in: the words you know from your own army, and a line from the little sign under his life to the one who comes */
  hisArmy(kind, from, at, back) {
    const { G } = this,
      know = back ? 'back' : 'his';
    if (this.his || this.blind || G.run?.demo || G.settings.get('known')?.[know]) return;
    const who = `${NAME[kind].toLowerCase()} on ${name64(from)}`,
      e = h(
        'hisl',
        back
          ? `<b>Protected</b><span>Hit ${him(this.S?.foe?.kind)}, and the ${who} takes back along its thread of light</span>`
          : `<b>His army</b><span>The ${who} reaches this square, too</span>`,
        this.foe,
      );
    this.his = { e, line: h('lead his', '', this.el), k: 'b' + kind + from, at, know, t: 0 };
    requestAnimationFrame(() => setCls(e, 'on', true));
  }
  hisFrame(rdt) {
    const H = this.his;
    if (!H) return;
    const E = H.at.ent,
      o = this.fight?.view?.root?.position || { x: 0, z: 0 },
      s = this.supEls.get(H.k);
    H.t += rdt;
    const go = H.t < 5.2 && s && !E?.dead && this.mode === 'fight';
    setCls(H.line, 'on', go && H.t < 3.6 && H.know === 'his');
    if (go) {
      const r = s.getBoundingClientRect(),
        p = this.ui.project((E ? E.x : H.at.x) + o.x, E ? 1.6 : 2.4, (E ? E.z : H.at.z) + o.z),
        x = r.left + r.width / 2,
        y = r.bottom + 2,
        dx = p.x - x,
        dy = p.y - y;
      H.line.style.width = Math.hypot(dx, dy).toFixed(1) + 'px';
      H.line.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
      return;
    }
    if (H.t > 2.6) this.G.settings.set('known', { ...(this.G.settings.get('known') || {}), [H.know]: 1 });
    setCls(H.e, 'on', false);
    H.line.remove();
    setTimeout(() => H.e.remove(), 400);
    this.his = null;
  }
  /** one of our own could do more now than you can: the key of the army says what would happen */
  wishes(w) {
    this.wish = w || null;
    if (w?.you) w = null;
    const P = this.plan;
    if (P) w = null;
    setCls(this.aHold, 'wish', !!w || !!P);
    const k = w && NAME[w.kind].toLowerCase();
    setText(
      [...this.aHold.children].findLast((x) => x.tagName === 'SPAN' && !x.className),
      P
        ? `As you drew it: your ${NAME[P.kind].toLowerCase()}`
        : !w
          ? 'Let your army move'
          : w.real
            ? `As it was played: your ${k}`
            : w.victim
              ? `Let your ${k} take the ${NAME[w.victim].toLowerCase()}`
              : w.hang?.sq === w.from
                ? `Let your ${k} get away`
                : w.hang
                  ? `Let your ${k} save the ${NAME[w.hang.kind].toLowerCase()}`
                  : `Let your ${k} move`,
    );
    setCls(this.aHold, 'kn', !!w && !w.real);
    if (w && !w.real && !this.wishK) this.wishK = h('knk', icon('knot'), null, 'i');
    if (this.wishK) {
      if (w && !w.real) this.aHold.append(this.wishK);
      else this.wishK.remove();
    }
  }

  drawMini(last) {
    const g = this.G.flow?.game;
    if (!g?.pos) return;
    const m = new Map(g.pieces().map((p) => [p.sq, p])),
      at = g.fight?.sq;
    for (let s = 0; s < 64; s++) {
      const p = m.get(s),
        c = this.cells[s];
      setHTML(c, p ? `<span class="${p.side}">${icon(p.kind)}</span>` : '');
      setCls(c, 'last', last && (last.from === s || last.to === s));
      setCls(c, 'here', s === at);
    }
  }
  moved(e) {
    if (e.during === 'fight') {
      this.drawMini(e);
      setHTML(
        this.call,
        `<span class="${e.side === 'w' ? 'gold' : 'crim'}">${icon(e.kind)}</span> <b${e.noted ? ' class="nt"' : e.foreseen ? ' class="nt fs"' : ''}>${esc(e.san)}</b>`,
      ); /* underlined: just as you drew it, or as you saw it coming */
    } else this.sheet();
  }
}

const steps = (n) => (n === 1 ? 'One more step' : `${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n]} more steps`);
export const He = (k) => (k === 'q' ? 'She' : 'He'),
  him = (k) => (k === 'q' ? 'her' : 'him');
const list = (L) => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L.at(-1) : L[0] || '');
/** THE WAY in words (board/way.js, ChessGame.way): how many moves to whom he points at, and what lies on it. k: his kind, 'me' = you point at yourself, 'p' = the last row */
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const wayLines = (w, k) => {
  if (!w) return '';
  if (w.never)
    return `<div class="ln theirs">${icon('threat')}<span>${w.never === 'colour' ? `As a bishop you never reach ${k === 'me' ? 'their king' : him(k)}: ${He(k).toLowerCase()} stands on the other colour` : w.by ? `Our own ${NAME[w.by].toLowerCase()} stands in your way` : 'No way there now: your own people stand in it'}</span></div>`;
  return `<div class="ln ours">${icon('move')}<span>${COUNT[w.n] || w.n} ${w.n === 1 ? 'move' : 'moves'} to ${k === 'me' ? 'their king' : him(k)}, if nobody stirs</span></div>${w.queen ? `<div class="ln ours">${icon('q')}<span>Over the last row, as a queen</span></div>` : ''}${
    w.fights.length
      ? `<div class="ln theirs">${icon('strike')}On the way<span class="pcs">${w.fights
          .slice(0, 5)
          .map((f) => icon(f))
          .join('')}</span></div>`
      : ''
  }`;
};
/** what he could do for you, in one line (run/orders.js) */
const helps = (i) => {
  const w = i.who && `the ${NAME[i.who.kind].toLowerCase()}`,
    at = name64(i.at);
  return i.why === 'cover'
    ? `Covers ${at} for you`
    : i.why === 'free'
      ? 'Clears your way'
      : i.why === 'here'
        ? !i.who
          ? 'Covers you where you stand'
          : i.who.took
            ? `Takes ${w} that threatens you`
            : i.who.pin
              ? `Pins ${w} that threatens you`
              : `Steps between you and ${w}`
        : i.who?.took
          ? `Takes ${w} that guards ${at}`
          : i.who?.pin
            ? `Pins ${w} that guards ${at}`
            : `Shuts ${w} out: ${at} is free`;
};
/** what a beaten piece leaves behind: 'Leaves » Dash  Time' */
export const leaves = (k) =>
  LEAVES[k]
    ? `<div class="ln lv">Beat ${him(k)} for${
        LEAVES[k].length
          ? LEAVES[k]
              .filter((t) => TAG[t])
              .map((t) => `<span>${icon(TAG[t][0])}${TAG[t][1]}</span>`)
              .join('')
          : '<span>nothing common</span>'
      }</div>`
    : '';
/** the one who has your scarf: 'He beat you last time' and 'Dragon and Luft' */
export const beaten = (n, k) =>
  n > 2 ? `${He(k)} has beaten you ${n} times` : n === 2 ? `${He(k)} has beaten you twice` : `${He(k)} beat you last time`;
export const names = (ids) => {
  const L = (ids || [])
    .map((id) => byId[id]?.name.replace(/^The /, ''))
    .filter(Boolean)
    .map(esc);
  return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L.at(-1) : L[0] || '';
};
export function powerTip(p, run = null) {
  const u = { fight: 'In the fight', board: 'On the board', both: 'In the fight and on the board' }[p.use] || '';
  return {
    icon: p.icon || p.id,
    title: esc(p.name),
    text: esc(p.text) + numLine(p.id, (p.n || 1) - 1, run),
    tags:
      u +
      (p.n > 1 ? ` · taken ${p.n} times` : '') +
      (p.left === undefined ? '' : p.left > 0 ? ` · ${p.left} left on this level` : ' · used up on this level'),
  };
}
const crossed = new WeakMap(),
  fresh = (m) => {
    if (!m.mark?.includes('>')) return '';
    if (!crossed.has(m)) crossed.set(m, performance.now());
    return performance.now() - crossed.get(m) < 1400 ? ' now' : '';
  }; // he crosses a sign out while you look
const cell = (m) =>
  m ? `<span class="${m.by === 'hero' ? 'me' : ''}${fresh(m)}">${esc(m.san)}${m.mark ? markSVG(m.mark) : ''}</span>` : '<span></span>';
/** moves in pairs like on a scoresheet: [{n, w, b}] */
export function pairs(score, n) {
  const out = [];
  let r = null;
  for (const m of score) {
    if (m.side === 'w') {
      r = { n: n++, w: m, b: null };
      out.push(r);
    } else if (r && !r.b) r.b = m;
    else {
      r = { n: n++, w: null, b: m };
      out.push(r);
    }
  }
  return out;
}
