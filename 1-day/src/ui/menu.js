// Title, main menu, practice, settings, controls, pause.
import { h, setHTML, setCls, icon, hint, keyHTML, keyCap, padCap } from './dom.js';
import { NAME, PIECE, FORM, LEVEL, KING, KINGSAY, esc, plural } from './text.js';
import { powerTip, names, beaten, He, him } from './hud.js';
import { POWERS, FOE_POWERS } from '../run/powers.js';
import { portrait } from './cards.js';
import { hand } from './hand.js';
import { MANNERS } from '../run/manners.js';
import { powerBook } from './powerbook.js';
import { myRating, titleOf } from '../run/rating.js';

const LOGO = 'PASSED PAWN',
  fontSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
export class Menu {
  constructor(ui) {
    this.ui = ui;
    this.G = ui.G;
    const { root, nav } = ui;
    this.nav = nav;
    this.titleL = h(
      'layer',
      `<div class="title"><div class="logo disp">PASSED<br>PAWN</div><div class="any">Press any key</div></div>`,
      root,
    );
    this.menuL = h('layer', '<div class="shade"></div>', root);
    this.pauseL = h('layer pz', '<div class="shade"></div>', root);
    this.panelL = h('layer', '<div class="shade full"></div>', root);
    this.panels = [];
    addEventListener('resize', () => this.lay());
    this.G.settings.on('uiScale', () => this.lay());
    this.G.bus.on('input:full', () => {
      for (const r of this.panelL.querySelectorAll('.row')) r._show?.();
    });
  }
  title(on) {
    setCls(this.titleL, 'on', on);
  }

  list(layer, head, items, say) {
    while (layer.children.length > 1) layer.lastElementChild.remove();
    const m = h('menu', head, layer),
      L = h('items', '', m),
      S = say ? h('say', '', m) : null;
    const els = items.map((o) => {
      const e = h('item' + (o.sep ? ' sep' : ''), icon(o.icon) + `<span class="disp">${o.name}</span>`, L, 'button');
      e.dataset.nav = '';
      e._go = o.go;
      e._focus = () => {
        if (S) setHTML(S, o.say || '');
      };
      return e;
    });
    const f = h('foot', '', layer);
    f.append(hint(this.G, 'confirm', 'Choose'));
    if (S) {
      let n = 0;
      for (const o of items) {
        setHTML(S, o.say || '');
        n = Math.max(n, S.offsetHeight);
      }
      setHTML(S, '');
      S.style.minHeight = (n / fontSize()).toFixed(2) + 'rem';
      this.high();
    }
    return { els, foot: f }; // (the column stands in the middle: it keeps room for the longest sentence, else the whole menu jumps when one goes through it)
  }
  /** and it stays above the hint at the foot: a little higher up, and if that is not enough a little smaller */
  high() {
    const m = this.menuL.querySelector('.menu'),
      S = m?.querySelector('.say');
    if (!S) return;
    const u = fontSize(),
      H = innerHeight,
      low = H - 5.6 * u,
      h = S.offsetTop + S.offsetHeight - m.firstElementChild.offsetTop,
      k = Math.min(1, (low - 2.2 * u) / h),
      up = Math.max(0, (H + h * k) / 2 - low);
    m.style.transform = k < 1 || up > 0 ? `translateY(${-Math.round(up)}px) scale(${k.toFixed(3)})` : '';
  }

  open() {
    return new Promise((res) => {
      const done = (v) => {
        this.nav.close(this.menuL);
        setCls(this.menuL, 'on', false);
        res(v);
      };
      const A = this.G.settings.get('adjourned'),
        me = myRating(this.G),
        X = this.G.settings.get('next'),
        who = (mode) => (X?.mode === mode && (!A || A.mode !== mode) ? `<span class="nxt num">${this.ui.screens.pairing(X)}</span>` : ''),
        N = A ? null : this.G.settings.get('nemesis');
      const { els } = this.list(
        this.menuL,
        `<div class="logo disp">${LOGO}</div><div class="sub">You are one pawn in a real game of chess.</div>${me.n ? `<div class="elo num" data-nav="free">Your rating <b>${me.me}</b>${titleOf(me.me) ? `<i>${titleOf(me.me)}</i>` : ''}</div>` : ''}${N ? `<div class="robbed" data-nav="free">${icon('scarf')}<span>A ${NAME[N.kind].toLowerCase()} in the ${LEVEL[N.level].name.toLowerCase()} still has your scarf${N.loot?.length ? `, and your ${names(N.loot)}` : ''}.</span></div>` : ''}`,
        [
          ...(A
            ? [
                {
                  icon: 'adjourn',
                  name: 'Go on',
                  say: `Adjourned${A.mode === 'blindfold' ? ', blindfold' : ''}: ${LEVEL[A.level].name.toLowerCase()}, move ${A.moveNo}${A.form && A.form !== 'p' ? `, as a ${NAME[A.form].toLowerCase()}` : ''}.${A.opening ? ` ${esc(A.opening)}.` : ''}`,
                  go: () => done({ mode: 'resume' }),
                },
              ]
            : []),
          {
            icon: 'run',
            name: 'New run',
            say: 'Three real games: an endgame, a middlegame, an opening. Lose as a pawn, and it is over.' + who('run'),
            go: () => done({ mode: 'run' }),
          },
          {
            icon: 'blindfold',
            name: 'Blindfold',
            say: 'The same run in the dark. Listen, feel, and remember where everything stands.' + who('blindfold'),
            go: () => done({ mode: 'blindfold' }),
          },
          {
            icon: 'practice',
            name: 'Practice',
            say: 'You cannot die. Choose who you are and whom you fight.',
            go: () => this.practice(done),
          },
          {
            icon: 'demo',
            name: 'Demo',
            say: 'Watch the game play itself, from the first move to the win.',
            go: () => done({ mode: 'demo' }),
          },
          ...((this.G.settings.get('book') || []).length
            ? [
                {
                  icon: 'sheet',
                  name: 'Scorebook',
                  sep: true,
                  say: 'Every game you have played, written down.',
                  go: () => this.ui.book.open(this, done),
                },
              ]
            : []),
          {
            icon: 'settings',
            name: 'Settings',
            sep: !(this.G.settings.get('book') || []).length,
            say: 'Sound, picture, difficulty.',
            go: () => this.settings(),
          },
          { icon: 'controls', name: 'Controls', say: 'Keyboard and mouse, or a controller.', go: () => this.controls() },
        ],
        true,
      );
      const E = this.menuL.querySelector('.elo');
      if (E)
        this.nav.tip(E, () => ({
          icon: 'k',
          title: `Rating: ${esc(this.G.settings.get('difficulty') || 'classical')}`,
          text: 'Every level is a rated game against somebody near you. Win and it goes up, and so does whoever comes next.',
          tags: `${plural(me.n, 'game')} · best ${me.peak}`,
        }));
      const R = this.menuL.querySelector('.robbed');
      if (R)
        this.nav.tip(R, () => ({
          icon: 'scarf',
          cls: 'scarf',
          title: `${He(N.kind)} has your scarf`,
          text: `${beaten(N.wins, N.kind)}. ${He(N.kind)} will be there in your next run, wearing it. Beat ${him(N.kind)}, and everything ${He(N.kind).toLowerCase()} took is yours again.`,
        }));
      const again = !A && this.G.run?.mode === 'blindfold' ? els.find((e) => e.textContent.trim() === 'Blindfold') : null;
      setCls(this.menuL, 'on', true);
      this.nav.open(this.menuL, { first: again || els[0] }); // (who comes out of the dark finds his next game there)
    });
  }
  close() {
    setCls(this.menuL, 'on', false);
    this.nav.close(this.menuL);
    while (this.panels.length) this.shut();
  }

  /** o.why: 'pad' = the controller has gone */
  pause(on, o = {}) {
    if (!on) {
      while (this.panels.length) this.shut();
      setCls(this.pauseL, 'on', false);
      this.nav.close(this.pauseL);
      return;
    }
    const { bus, run, flow } = this.G,
      back = () => bus.emit('ui:resume', {}),
      saved = !!this.G.settings.get('adjourned') && ['run', 'blindfold'].includes(run?.mode) && !run.practice,
      M = MANNERS[flow?.lv?.manner],
      where =
        run?.level && LEVEL[run.level] && run.practice?.what !== 'fight'
          ? `<div class="sub">${LEVEL[run.level].num}&ensp;${LEVEL[run.level].name}${M ? `<span class="mnr">${icon(M.icon)}${M.name}: ${esc(M.line)}</span>` : ''}</div>`
          : '';
    const { els, foot } = this.list(
      this.pauseL,
      `<div class="logo disp">Pause</div>${o.why === 'pad' ? '<div class="sub">The controller is gone. Plug it in again, or go on with the keyboard.</div>' : where}`,
      [
        { icon: 'run', name: 'Go on', say: ' ', go: back },
        { icon: 'controls', name: 'Controls', say: ' ', go: () => this.controls() },
        { icon: 'settings', name: 'Settings', say: ' ', go: () => this.settings() },
        {
          icon: 'again',
          name: 'Start again',
          sep: true,
          say: saved ? 'This game ends here, unfinished, and a new one begins.' : 'From the beginning.',
          go: () => bus.emit('ui:restart', {}),
        },
        {
          icon: 'exit',
          name: 'Leave the game',
          say: saved ? 'It is adjourned. “Go on” in the menu brings you back to this position.' : 'Back to the menu.',
          go: () => bus.emit('ui:quit', {}),
        },
      ],
      true,
    );
    hand(this.ui, this.pauseL);
    foot.append(hint(this.G, 'inspect', 'In the game: what is this?'));
    setCls(this.pauseL, 'on', true);
    this.nav.open(this.pauseL, { first: els[0], back, pauseCloses: true });
  }

  /** the window has another size now (F11 in the middle of a pause): the hand of cards and the open page are laid out again */
  lay() {
    clearTimeout(this.layT);
    this.layT = setTimeout(() => {
      for (const p of this.panels) {
        p.style.zoom = '';
        this.narrow(p);
      }
      this.high();
      if (!this.pauseL.classList.contains('on')) return;
      const old = this.pauseL.querySelector('.hand'),
        mine = !!old?.contains(this.nav.cur);
      old?.remove();
      hand(this.ui, this.pauseL);
      if (mine) this.nav.focus(this.nav.list()[0] ?? null, true);
    }, 120);
  }

  // --- panels ---------------------------------------------------------------------------------------------------------
  panel(title, cls = '') {
    const p = h('panel plate ' + cls, `<h2 class="disp">${title}</h2>`, this.panelL);
    this.panels.push(p);
    for (const q of this.panels) q.style.display = q === p ? '' : 'none';
    setCls(this.panelL, 'on', true);
    this.under();
    this.narrow(p);
    return p;
  }
  /** a page that is wider or higher than the window gets smaller as a whole */
  narrow(p) {
    requestAnimationFrame(() => {
      const k = Math.min((innerWidth * 0.985) / Math.max(1, p.offsetWidth), (innerHeight * 0.965) / Math.max(1, p.offsetHeight));
      if (k < 1) p.style.zoom = k.toFixed(3);
    });
  }
  /** a page as wide as the screen: the menu behind it steps back */
  under() {
    const on = this.panels.some((q) => /\b(prac|pbook|book)\b/.test(q.className));
    setCls(this.menuL, 'aback', on);
    setCls(this.pauseL, 'aback', on);
  }
  shut() {
    const p = this.panels.pop();
    if (!p) return;
    this.nav.close(p);
    p.remove();
    const q = this.panels.at(-1);
    if (q) q.style.display = '';
    else setCls(this.panelL, 'on', false);
    this.under();
  }
  /** tip: a word or a function. On a page with a line for it at the bottom (parent._help) it stands there, always at the same place; elsewhere it is a tooltip */
  row(parent, lab, tip) {
    const r = h('row', `<span class="lab">${lab}</span><span class="val"></span>`, parent),
      H = parent._help,
      say = () => (typeof tip === 'function' ? tip() : tip || '');
    r.dataset.nav = '';
    if (H) r._focus = () => setHTML(H, say());
    else if (tip) this.nav.tip(r, () => ({ title: lab, text: say() }));
    return r;
  }
  choice(parent, lab, opts, get, set, tip) {
    const r = this.row(parent, lab, tip),
      V = r.lastElementChild,
      els = opts.map(([v, t]) => {
        const o = h('opt', t, V, 'span');
        o.addEventListener('click', (e) => {
          e.stopPropagation();
          put(v);
        });
        return o;
      });
    const show = (r._show = () => opts.forEach(([v], i) => setCls(els[i], 'on', get() === v)));
    const put = (v) => {
      set(v);
      show();
      r._focus?.();
      this.G.bus.emit('ui:tick', {});
    };
    r._lr = (d) => {
      const i = opts.findIndex(([v]) => v === get());
      put(opts[(i + d + opts.length) % opts.length][0]);
    };
    r._go = (e) => {
      if (!e || !e.target.closest('.opt')) r._lr(1);
    };
    show();
    return r;
  }
  slide(parent, lab, key, tip) {
    const s = this.G.settings,
      r = this.row(parent, lab, tip),
      sl = h('slider', '<div class="tr"></div><div class="fi"></div><div class="kn"></div>', r.lastElementChild);
    const show = () => {
      const p = Math.round(s.get(key) * 100) + '%';
      sl.children[1].style.width = p;
      sl.children[2].style.left = p;
    };
    const put = (v) => {
      v = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
      if (v === s.get(key)) return;
      s.set(key, v);
      show();
      this.G.bus.emit('ui:tick', {});
    };
    r._lr = (d) => put(s.get(key) + d * 0.1);
    r._go = () => {};
    const at = (e) => {
      const b = sl.getBoundingClientRect();
      put((e.clientX - b.left) / b.width);
    };
    sl.addEventListener('pointerdown', (e) => {
      sl.setPointerCapture(e.pointerId);
      at(e);
    });
    sl.addEventListener('pointermove', (e) => {
      if (e.buttons & 1) at(e);
    });
    show();
    return r;
  }
  foot(p, more = '') {
    const b = h('btns', '', p);
    if (more) b.append(...[].concat(more));
    const k = h('btn', `${icon('back')}Back`, b, 'button');
    k.dataset.nav = '';
    k._go = () => this.shut();
    return b;
  }

  settings() {
    const s = this.G.settings,
      p = this.panel('Settings'),
      R = h('rows', '', p);
    R._help = h('help', '', p);
    const get = (k) => () => s.get(k),
      set = (k) => (v) => s.set(k, v),
      yes = [
        [true, 'On'],
        [false, 'Off'],
      ];
    const first = this.choice(
      R,
      'Difficulty',
      [
        ['rapid', 'Rapid'],
        ['classical', 'Classical'],
        ['blitz', 'Blitz'],
      ],
      get('difficulty'),
      set('difficulty'),
      () =>
        (({
          rapid: 'Rapid: they are weaker, and leave you more time.',
          classical: 'Classical: the way the game is meant.',
          blitz: 'Blitz: they are stronger, hit harder and hardly pause.',
        })[s.get('difficulty')] || '') + ' Counts from the next fight.',
    );
    this.slide(R, 'Volume', 'master', 'Everything together.');
    this.slide(R, 'Music', 'music', 'The music alone.');
    this.slide(R, 'Effects', 'sfx', 'Blows, steps, and what the rooms sound like.');
    this.slide(R, 'Voices', 'voice', 'What the pieces and the arbiter say.');
    this.choice(
      R,
      'Picture',
      [
        ['auto', 'Auto'],
        ['low', 'Low'],
        ['medium', 'Medium'],
        ['high', 'High'],
        ['ultra', 'Ultra'],
      ],
      get('quality'),
      set('quality'),
      () =>
        'Auto keeps the game smooth on this computer.' +
        (s.get('quality') === 'auto' && this.G.view?.stats?.tier ? ` Right now that is: ${this.G.view.stats.tier}.` : ''),
    );
    const F = this.G.input.full;
    if (F.can)
      this.choice(
        R,
        'Full screen',
        yes,
        () => F.on,
        (v) => F.set(v),
        'The game alone, without the browser around it.',
      );
    this.choice(
      R,
      'Camera shake',
      [
        [1, 'Full'],
        [0.4, 'Less'],
        [0, 'Off'],
      ],
      get('shake'),
      set('shake'),
      'How much the picture shakes when something heavy lands.',
    );
    this.choice(
      R,
      'Bright flashes',
      [
        [1, 'On'],
        [0, 'Off'],
      ],
      get('flashes'),
      set('flashes'),
      'Off: blows and lightning light up softly, without bright flashes.',
    );
    this.choice(R, 'Subtitles', yes, get('subtitles'), set('subtitles'), 'What the pieces and the arbiter say, written down.');
    this.choice(R, 'Aim assist', yes, get('aimAssist'), set('aimAssist'), 'Your blows turn a little towards the one you mean.');
    this.choice(R, 'Vibration', yes, get('vibration'), set('vibration'), 'The controller shakes when something lands.');
    this.choice(
      R,
      'Their colour',
      [
        ['red', 'Red'],
        ['blue', 'Blue'],
      ],
      get('danger'),
      set('danger'),
      'Everything that is theirs, and every danger. Blue is for eyes that see red and gold as one colour.',
    );
    this.choice(
      R,
      'Size of the interface',
      [
        [0.85, 'Small'],
        [1, 'Normal'],
        [1.2, 'Large'],
      ],
      get('uiScale'),
      set('uiScale'),
      'Every word and every sign, smaller or bigger.',
    );
    this.foot(p);
    this.nav.open(p, { first, back: () => this.shut() });
  }

  controls() {
    const G = this.G,
      p = this.panel('Controls'),
      W = h('two', '', p),
      k = (a, d) => keyHTML(G, a, d),
      key = keyCap,
      pad = (t) => padCap(G, t);
    const L = (rows) => {
      const e = h('ctl', '', W);
      e.innerHTML =
        `<div class="h"></div><div class="h c">Keyboard, mouse</div><div class="h c">Controller</div>` +
        rows
          .map((r) =>
            r.length === 1 ? `<div class="g">${r[0]}</div>` : `<div>${r[0]}</div><div class="c">${r[1]}</div><div class="c">${r[2]}</div>`,
          )
          .join('');
    };
    const wasd = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(key).join(''),
      or = '<em>or</em>';
    L([
      ['In a fight'],
      ['Move', wasd, pad('L')],
      ['Aim', 'Mouse, or by itself', pad('R')],
      ['Strike', k('strike', 'kbm') + or + key('KeyJ'), k('strike', 'pad')],
      ['Special', k('special', 'kbm') + or + key('KeyK'), k('special', 'pad')],
      ['Dash', k('dash', 'kbm'), k('dash', 'pad')],
      ['Call your army', k('army', 'kbm'), k('army', 'pad')],
      ['Brilliant move', k('brilliant', 'kbm'), k('brilliant', 'pad')],
    ]);
    L([
      ['On the board'],
      ['Choose a square', 'Mouse, or arrow keys', pad('L')],
      ['Move there', k('confirm', 'kbm') + or + key('Enter'), k('confirm', 'pad')],
      ['Carry him there', 'Hold ' + k('confirm', 'kbm') + ' and pull', '<i>–</i>'],
      ['Look at any piece', 'Mouse, or ' + key('Shift') + 'arrows', pad('R')],
      ['Ask one of yours to move', k('confirm', 'kbm'), k('confirm', 'pad')],
      ['Let your army move', k('army', 'kbm'), k('army', 'pad')],
      ['Show danger', k('threats', 'kbm'), k('threats', 'pad')],
      ['Draw your army a plan', 'Hold ' + k('special', 'kbm') + ' and pull', k('confirm', 'pad') + '<em>then</em>' + k('special', 'pad')],
      ['Listen (blindfold)', k('listen', 'kbm'), k('listen', 'pad')],
      ['Always'],
      ['Explain what you see', key('KeyI'), pad('BACK')],
      ['Pause', k('pause', 'kbm'), pad('START')],
    ]);
    const b = this.foot(p);
    this.nav.open(p, { first: b.lastElementChild, back: () => this.shut() });
  }

  /** nobody can lose here: who you are, who he is, what both of you carry */
  practice(done) {
    const { nav } = this,
      p = this.panel('Practice', 'prac'),
      c = this.pr || (this.pr = { form: 'p', enemy: 'n', level: 1, powers: [], elite: null, blindfold: false });
    h('sub', 'Nothing can happen to you here.', p);
    const F = h('fgts', '', p),
      count = (x) => c.powers.filter((id) => id === x.id).length,
      more = (x) => {
        if (count(x) >= (x.max || 1)) c.powers = c.powers.filter((id) => id !== x.id);
        else c.powers.push(x.id);
        show();
      },
      his = (x) => {
        c.elite = c.elite === x.id ? null : x.id;
        show();
      },
      shows = [],
      show = () => {
        for (const f of shows) f();
      };
    const fighter = (mine) => {
      const key = mine ? 'form' : 'enemy',
        kinds = [...(mine ? 'pnbrq' : 'pnbrqk')],
        e = h(
          'fgt ' + (mine ? 'me' : 'his'),
          `<div class="pt"><img alt="" draggable="false"></div><div class="tx"><div class="sc">${mine ? 'You are' : 'You fight'}</div><div class="nm disp"></div><div class="ls"></div></div><div class="ks"></div><div class="pw"></div>`,
          F,
        ),
        [pt, tx, ks, pw] = e.children,
        img = pt.firstElementChild,
        ln = (i, t) => `<div class="ln">${icon(i)}<span>${t}</span></div>`;
      const K = kinds.map((k) => {
        const b = h('kk', icon(k), ks);
        b.dataset.nav = '';
        nav.tip(b, () => ({ icon: k, cls: mine ? '' : 'theirs', title: NAME[k], text: mine ? PIECE[k].move : PIECE[k].foe }));
        b._go = () => {
          if (c[key] === k) return;
          c[key] = k;
          show();
        };
        return b;
      });
      const add = h('add', `<b>+</b><span>${mine ? 'Powers' : 'A power'}</span>`, pw);
      add.dataset.nav = '';
      nav.tip(add, () => ({
        title: mine ? 'Take powers with you' : 'Give him a power',
        text: mine ? 'As many as you like, and see what they do together.' : 'He uses it against you.',
      }));
      add._go = () =>
        mine
          ? powerBook(this, {
              title: 'Your powers',
              groups: [
                ['In the fight', POWERS.filter((x) => x.use !== 'board')],
                ['On the board', POWERS.filter((x) => x.use === 'board')],
              ],
              n: count,
              go: more,
            })
          : powerBook(this, {
              title: 'He carries',
              groups: [['One of them', FOE_POWERS]],
              n: (x) => +(c.elite === x.id),
              go: his,
              text: (x) => x.foe,
              foe: true,
            });
      let was = null;
      shows.push(() => {
        const k = c[key];
        kinds.forEach((x, i) => setCls(K[i], 'on', x === k));
        const id = k + (k === 'k' ? c.level : '');
        if (id !== was) {
          img.src = portrait(mine ? 'w' : 'b', k, c.level);
          if (was)
            img.animate(
              [
                { opacity: 0, translate: (mine ? -2 : 2) + 'rem 0' },
                { opacity: 1, translate: '0 0' },
              ],
              { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' },
            );
          was = id;
          setCls(e, 'k', k === 'k');
        }
        setHTML(tx.children[1], k === 'k' ? KING[c.level] : NAME[k]);
        setHTML(
          tx.children[2],
          mine ? ln('strike', FORM[k].strike) + ln('special', FORM[k].special) : ln('threat', k === 'k' ? KINGSAY[c.level] : PIECE[k].foe),
        );
        const L = mine ? POWERS.filter(count) : FOE_POWERS.filter((x) => c.elite === x.id);
        while (pw.children.length > 1) pw.lastElementChild.remove();
        setCls(add, 'small', L.length > 0);
        for (const x of L.slice(0, 11)) {
          const b = h('pk on', icon(x.icon || x.id) + (mine && count(x) > 1 ? `<span class="n">${count(x)}</span>` : ''), pw);
          b.dataset.nav = '';
          nav.tip(b, () =>
            mine
              ? { ...powerTip(x), tags: 'Choose it to put it back' }
              : { icon: x.icon || x.id, cls: 'theirs', title: esc(x.name), text: esc(x.foe), tags: 'Choose it to take it from him' },
          );
          b._go = () => {
            if (mine) c.powers = c.powers.filter((id) => id !== x.id);
            else c.elite = null;
            show();
            nav.focus(add, true);
          };
        }
        if (L.length > 11) h('mo', '+' + (L.length - 11), pw);
      });
    };
    fighter(true);
    h('vs disp', 'or', F).textContent = '×';
    fighter(false);
    show();
    const R = h('rows two2', '', p);
    this.choice(
      R,
      'Where',
      [
        [1, 'Endgame'],
        [2, 'Middlegame'],
        [3, 'Opening'],
      ],
      () => c.level,
      (v) => {
        c.level = v;
        show();
      },
    );
    this.choice(
      R,
      'Blindfold',
      [
        [false, 'Off'],
        [true, 'On'],
      ],
      () => c.blindfold,
      (v) => {
        c.blindfold = v;
      },
    );
    const go = h('btn', icon('run') + 'Fight', null, 'button'),
      brd = h('btn', icon('board') + 'Whole level', null, 'button');
    go.dataset.nav = brd.dataset.nav = '';
    const start = (what) => () => {
      this.shut();
      done({ mode: 'practice', practice: { ...c, powers: [...c.powers], what } });
    };
    go._go = start('fight');
    brd._go = start('level');
    this.foot(p, [go, brd]);
    this.nav.open(p, { first: go, back: () => this.shut() });
  }
}
