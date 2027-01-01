// The scorebook. Every game you play is written down, and whoever writes it has a remark about it.
//   While you play the chronicler looks on (he hears the bus, nobody calls him). At the end he writes one sentence under your scoresheet:
//   what kind of player you are. Everything he says is true of this run. Then the game goes into the book (settings 'book'), and the book is in the menu.
import { h, setHTML, setCls, icon, keyWord } from './dom.js';
import { markSVG } from './icons.js';
import { NAME, LEVEL, plural, clock, esc, takenBy } from './text.js';
import { powerTip } from './hud.js';
import { pointsOf, half } from './match.js';
import { byId, POWERS } from '../run/powers.js';
import { powerBook } from './powerbook.js';
import { developed, keep, kept, album } from './prints.js';
import { MANNERS } from '../run/manners.js';
import { chapters, toPGN } from '../chess/pgn.js';
import { signed } from '../run/rating.js';
import { GREATS } from '../run/greats.js';
import { greatsPage } from './greats.js';

const sq = (n) => 'abcdefgh'[n & 7] + ((n >> 3) + 1);
const Cap = (s) => s[0].toUpperCase() + s.slice(1),
  pick = (a) => a[Math.floor(Math.random() * a.length)],
  KEEP = 40;

// [how well it fits: 0 = not at all, ~100 = nothing describes this run better, what he writes].  c = what happened (see fresh), s = the summary of the run
const REMARKS = [
  // --- lost
  [
    (c, s) => !s.won && c.again && 88,
    (c, s) =>
      ({
        p: 'Pawns, again.',
        n: 'Knights, again. They jump.',
        b: 'Bishops, again. Always from far away.',
        r: 'Rooks, again. One step to the side would do.',
        q: 'The queen, again. It is usually the queen.',
        k: 'The king, again. Nearly.',
      })[s.killedBy],
  ],
  [(c, s) => !s.won && s.time < 150 && 62, () => 'A miniature.'],
  [(c, s) => !s.won && s.killedBy === 'p' && !s.crowned && 58, () => 'Taken by a pawn. It happens to everyone once.'],
  [(c, s) => !s.won && s.killedBy === 'k' && 74, () => pick(['One move short.', 'He had no square left but one.'])],
  [(c, s) => !s.won && s.level === 3 && 66, () => 'So close to the first move.'],
  [(c, s) => !s.won && c.n <= 2 && 55, () => 'Every great player has a game like this. Nobody prints it.'],
  [
    (c, s) => !s.won && c.n > 2 && 30,
    () => pick(['A brave game. The other kind lasts longer.', 'White had chances. They are written down here.', 'Lost, but not boring.']),
  ],
  // --- won
  [(c, s) => s.won && s.mode === 'blindfold' && 99, () => 'Without looking once. I did not dare to look either.'],
  [(c, s) => !s.won && c.knew >= 2 && 81, (c) => `${num(c.knew)} blows struck from memory. The last one was not remembered.`],
  [(c, s) => s.won && s.time < 780 && 84, () => 'Faster than I can write.'],
  [(c, s) => s.won && c.n <= 8 && 80, () => 'Walked around most of it. That is chess, too.'],
  [(c, s) => s.won && c.forms.size === 0 && 90, () => 'Could have been anything. Stayed a pawn.'],
  [
    (c, s) => s.won && 34,
    () => pick(['Correct. Also beautiful.', 'A pawn decides the game. It usually does.', 'I would not change a move.']),
  ],
  // --- in the middle of a famous game. (White won all of them but one)
  [
    (c, s) => !s.won && c.greats.at(-1) === 'century' && s.level === 2 && 94,
    () => 'White lost this one in 1956, too. Nobody has ever minded.',
  ],
  [
    (c, s) => !s.won && c.greats.length && GREATS[c.greats.at(-1)].level === s.level && c.greats.at(-1) !== 'century' && 91,
    (c) => `White won this game once, in ${GREATS[c.greats.at(-1)].where}. It can be done.`,
  ],
  [(c, s) => s.won && c.greats.includes('century') && 95, () => 'In 1956 White lost this. There was no such pawn.'],
  [
    (c) => c.greats.some((id) => GREATS[id].name) && 85,
    (c) => `Was in ${GREATS[c.greats.find((id) => GREATS[id].name)].name}. Stood in the way, mostly.`,
  ],
  // --- somebody could have ended it
  [(c, s) => c.mercy?.b && !s.won && 83, (c) => `They had mate in one on move ${c.mercy.b}. They wanted you.`],
  [(c, s) => c.mercy?.b && s.won && 77, (c) => `They had mate in one on move ${c.mercy.b}, and wanted you instead. That was a mistake.`],
  [(c) => c.mercy?.w && 73, (c) => `There was a mate in one on move ${c.mercy.w}. The others left it to you.`],
  // --- those who wore your colour (run/favour.js), and the one who had read your last game (run/studied.js)
  [
    (c, s) => c.repaid && 87,
    (c, s) =>
      c.repaid === 1
        ? c.favours === 1
          ? 'White did somebody a favour. It came back when nothing else did.'
          : `${num(c.favours)} of the others wore green. One came back for it.`
        : `${num(c.repaid)} times nearly beaten. Every time somebody stood there whom White had been kind to.`,
  ],
  [
    (c, s) => !s.won && c.favours >= 2 && !c.repaid && 75,
    (c) => `${num(c.favours)} of the others wore green. None of them was left at the end.`,
  ],
  [(c, s) => c.favours >= 3 && 70, () => 'Asks the others what they would like. I had not seen that before.'],
  [(c, s) => c.reader && s.won && 85, () => 'Black had read White’s last game. This one he should read twice.'],
  [(c, s) => c.reader && !s.won && s.level === c.reader && 82, () => 'Black had read White’s last game. White had not.'],
  // --- the army listens (run/orders.js)
  [
    (c, s) => !s.won && c.sent && 80,
    (c) => `Sent the ${NAME[c.sent.kind].toLowerCase()} to ${sq(c.sent.sq)}. ${c.sent.kind === 'q' ? 'She' : 'It'} did not come back.`,
  ],
  [
    (c, s) => s.won && c.sent && 58,
    (c) => `The ${NAME[c.sent.kind].toLowerCase()} on ${sq(c.sent.sq)} did as it was told. We should put up a stone.`,
  ],
  [
    (c, s) => c.orders >= 6 && 74,
    (c, s) =>
      s.won ? 'A pawn gave the orders. Nobody minded, afterwards.' : 'A pawn who gives orders. They listen. I had not seen that either.',
  ],
  [(c, s) => c.orders === 0 && c.hands >= 9 && 71, (c) => `${num(c.hands)} times somebody raised a hand. White looks straight ahead.`],
  // --- he held out his hand (run/draw.js)
  [(c, s) => c.draws?.length > 1 && s.won && 97, () => 'Two draws and a win. That is how one becomes champion of the world.'],
  [(c, s) => c.draws?.length > 1 && !s.won && 90, () => 'Two draws. Some of the spectators had gone home by then.'],
  [
    (c) => c.draws?.length === 1 && c.draws[0].k <= 0.2 && 93,
    (c) => `Shook hands with ${num(c.draws[0].hp).toLowerCase()} life left. That is called technique.`,
  ],
  [(c) => c.draws?.length === 1 && c.draws[0].k >= 0.7 && 89, () => 'Agreed to a draw in a won position. Grandmasters do that, too.'],
  [(c) => c.draws?.length === 1 && 76, () => 'Black held out his hand, and White took it. I had to look for the half on my typewriter.'],
  [
    (c, s) => c.refused?.by === 'strike' && !s.won && s.level === c.refused.lv && 96,
    () => 'Was offered half a point, and wanted the whole one. Got neither.',
  ],
  [
    (c, s) => c.refused?.by === 'time' && !s.won && s.level === c.refused.lv && 92,
    () => 'A draw was offered. White thought about it until the offer was gone.',
  ],
  [(c, s) => c.refused?.by === 'strike' && s.won && 86, () => 'He held out his hand, and White hit it. I have written: declined.'],
  // --- what they call you (run/style.js)
  [(c, s) => c.style === 'swindler' && 72, () => 'White swindled. It is not against the rules. I looked it up.'],
  [(c, s) => c.style === 'attacker' && 72, () => 'An attacker. The furniture says so, too.'],
  [
    (c, s) => c.style === 'defender' && 72,
    (c, s) => (s.won ? 'White defended. They got tired first.' : 'White defended. Nearly everything.'),
  ],
  [(c, s) => c.style === 'gambiteer' && 72, () => 'Gives something away and wants more back. One calls that a gambit.'],
  [(c, s) => c.style === 'strategist' && 72, () => 'White never came alone. That is allowed, too.'],
  [(c, s) => c.style === 'blitz' && 72, () => 'A blitz player. My pen was too slow for this.'],
  [(c, s) => c.style === 'tactician' && 72, () => 'One idea after the other, and each made room for the next.'],
  [(c, s) => c.style === 'theoretician' && 72, () => 'White had read everything about this. It showed.'],
  // --- what you did to the furniture
  [(c) => c.found.includes('fist') && 79, () => 'Had to see what was in the other hand. It was Black. It always is.'],
  [(c) => c.found.includes('horse') && 79, () => 'Finished somebody else’s horse for him. With a weapon.'],
  [(c) => c.found.includes('book') && 79, () => 'Left the book early. In pieces.'],
  [(c) => c.found.includes('cage') && 79, () => 'Let somebody out who had been sitting there for a long time. He left without a word.'],
  // --- how you play
  [(c) => c.queenByPawn && 86, () => 'Pawn takes queen. I had to look twice.'],
  [
    (c) => c.clean >= 3 && c.clean / c.n >= 0.5 && 60 + (30 * c.clean) / c.n,
    (c) => `${Cap(plural(c.clean, 'fight'))} without a scratch. I looked for one.`,
  ],
  [(c) => c.closest < 0.07 && 72, () => pick(['Won a fight with nothing left. I would have resigned.', 'White likes to be nearly lost.'])],
  [(c) => c.calls === 0 && c.callable >= 3 && 76, () => 'White has an army. Somebody should mention it.'],
  [(c) => c.calls >= 5 && c.calls >= 1.4 * c.n && 70, () => 'The army did the work. White took the credit.'],
  [(c) => c.dodges >= 8 && c.dodges / c.n >= 1.6 && 78, () => 'Always at the last moment. It works, unfortunately for them.'],
  [
    (c) => c.side && 68,
    (c) =>
      ({
        left: 'Steps to the left. Always to the left. They have noticed.',
        right: 'Steps to the right. Always to the right. They have noticed.',
        back: 'Steps back when it gets loud. They know that by now.',
        fwd: 'Steps towards the blow. Nobody expects that.',
      })[c.side],
  ],
  [(c) => c.special >= 10 && c.special > c.light && 66, () => 'Prefers the grand gesture.'],
  [(c) => c.n >= 3 && c.special === 0 && 71, () => 'White is saving something special. The game was this one.'],
  [(c) => c.behind >= 6 && 57, () => 'White knows them best from behind.'],
  [(c) => c.n >= 5 && c.first === c.n && 69, () => 'White attacks. There was no second plan.'],
  [(c) => c.n >= 3 && c.first === 0 && 69, () => 'White waits until they come. They came.'],
  [(c) => c.promoted && 82, () => 'Walked across the whole board for a crown.'],
  [(c) => c.forms.size >= 4 && 64, () => 'Never the same piece for long.'],
  [(c) => c.shells >= 3 && 67, (c) => `${Cap(plural(c.shells, 'body', 'bodies'))} broken. The carpenter sends his regards.`],
  [(c, s) => s.kills.length >= 12 && 63, () => 'Took everything that stood in the way, and some that did not.'],
  [(c) => c.holds >= 5 && 61, () => 'Sent the others ahead. Very sensible.'],
  [(c) => c.ults >= 4 && 65, (c) => `${Cap(plural(c.ults, 'brilliant move'))}. I am running out of ink.`],
  [(c, s) => s.powers.length >= 9 && 59, () => 'Carries more ideas than the rules allow.'],
  [(c, s) => s.time > 3000 && 56, () => 'A long game. Two candles.'],
];

// Lost: what would have helped. f = the last fight as he saw it (see fight): hits, shots, early, greedy, dash, strikes, heavy, calls, ready ...
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'],
  num = (n) => NUM[n] || String(n),
  SHOT = ['bolt', 'blade', 'long', 'echo', 'star', 'censer'];
const LESSONS = [
  [
    (f) => f.forgot && 99,
    (f) =>
      `You forgot the ${NAME[f.forgot.kind].toLowerCase()} on ${'abcdefgh'[f.forgot.sq & 7]}${(f.forgot.sq >> 3) + 1}.${f.forgot.age > 1 ? ` ${f.forgot.kind === 'q' ? 'She' : 'He'} had been quiet for ${num(f.forgot.age).toLowerCase()} turns.` : ''} Point at a square, and listen before you step.`,
  ],
  [(f) => f.hits >= 3 && f.dash === 0 && 96, (f) => `${num(f.hits)} blows, and not one dash. When the red is full, be somewhere else.`],
  [
    (f) => f.ready && !f.calls && 88,
    (f, s, key) =>
      `Your ${NAME[f.ready].toLowerCase()} was ready the whole time. There is ${key.type === 'pad' ? 'a button' : 'a key'} for that: ${key.label}.`,
  ],
  [
    (f) => f.mine === 0 && f.their >= 2 && 85,
    (f) => `${num(f.their)} of theirs could reach that square, and nobody of ours. Look before you step.`,
  ],
  [(f) => f.hp < 0.45 && f.mineFirst && 84, () => 'Went into the last fight with half a life. Not everything has to be taken.'],
  [(f) => f.kind === 'b' && f.shots >= 2 && 84, () => 'He shoots along the diagonals. Right beside them it is quiet.'],
  [(f) => f.hits >= 3 && f.early >= f.hits * 0.5 && 82, () => 'Dashed too soon. Wait until the red is nearly full, then go.'],
  [
    (f) => f.hits >= 3 && f.greedy >= f.hits * 0.5 && 82,
    () => 'One strike too many, every time. Strike twice, step away, he will still be there.',
  ],
  [(f) => f.kind === 'r' && f.hits >= 2 && 70, () => 'He runs in straight lines. One step to the side would do.'],
  [(f) => f.kind === 'n' && f.hits >= 2 && 70, () => 'He lands where you stood. So do not stand there.'],
  [(f) => f.kind === 'q' && 66, () => 'She never does two things at once. After each of them there is a moment, and that one is yours.'],
  [(f) => f.heavy === 0 && f.strikes >= 5 && 64, () => 'There is a second blow, on the other button. It is the heavy one.'],
];

/** the famous game this level is, or null */
const greatOf = (F) => GREATS[F?.lv?.great?.id || F?.lv?.great] || null;

export class Chronicle {
  constructor(ui) {
    this.ui = ui;
    const { G } = ui,
      { bus } = G;
    this.G = G;
    this.photos = [];
    this.fresh();
    bus.on('run:start', ({ mode, seed }) => {
      this.fresh(mode, seed);
      const o = G.flow?.opened && G.settings.get('chron');
      if (o?.c?.seed === seed) {
        this.c = { ...this.c, ...o.c, forms: new Set(o.c.forms) };
        this.games = o.games;
      }
    });
    bus.on('state', ({ to }) => {
      if (to === 'board' && (this.c.mode === 'run' || this.c.mode === 'blindfold'))
        G.settings.set('chron', { c: { ...this.c, forms: [...this.c.forms] }, games: this.games });
    }); // an adjourned game keeps its story
    bus.on('fight', (e) => this.fight(e));
    bus.on('level:won', () => this.sheet());
    bus.on('level:drawn', () => this.sheet());
    bus.on('board:chosen', (e) => {
      if (e?.type === 'hold') this.c.holds++;
    });
    bus.on('form:changed', ({ to, why }) => {
      if (to !== 'p') this.c.forms.add(to);
      if (why === 'promotion') this.c.promoted = true;
    });
    bus.on('power:gained', ({ id }) => this.held(id));
    bus.on('room:secret', ({ id }) => {
      if (!this.c.found.includes(id)) this.c.found.push(id);
    });
    bus.on('board:mercy', ({ side }) => {
      const n = +(G.flow?.game?.fen?.().split(' ')[5] || 0);
      if (n) this.c.mercy = { ...this.c.mercy, [side]: side === 'b' ? n - 1 : n };
    });
    bus.on('board:ideas', ({ list }) => {
      if (list.length) this.c.hands++;
    });
    bus.on('board:order', () => this.c.orders++);
    bus.on('board:order:lost', ({ sq, kind }) => {
      this.c.sent = { sq, kind };
    });
    bus.on('blind:knew', () => this.c.knew++);
    bus.on('blind:forgot', (e) => {
      this.slip = e;
    });
    bus.on('run:lost', () => this.sheet());
    bus.on('run:won', () => this.sheet());
  }
  fresh(mode, seed) {
    this.c = {
      mode,
      seed,
      n: 0,
      clean: 0,
      closest: 1,
      calls: 0,
      callable: 0,
      dodges: 0,
      light: 0,
      special: 0,
      ults: 0,
      behind: 0,
      first: 0,
      holds: 0,
      orders: 0,
      hands: 0,
      sent: null,
      shells: 0,
      forms: new Set(),
      promoted: false,
      queenByPawn: false,
      side: null,
      again: false,
      got: [],
      found: [],
      knew: 0,
      mercy: {},
      greats: [],
    };
    this.cur = this.slip = null;
    this.games = [];
  }
  /** the powers you have held, and in how many games */
  held(id) {
    const c = this.c,
      S = this.G.settings;
    if ((c.mode !== 'run' && c.mode !== 'blindfold') || c.got.includes(id)) return;
    c.got.push(id);
    const H = S.get('held') || {};
    S.set('held', { ...H, [id]: (H[id] || 0) + 1 });
  }
  powers(menu) {
    const H = this.G.settings.get('held') || {},
      on = (x) => x.use === 'board';
    menu.panels.length &&
      powerBook(menu, {
        title: 'Powers',
        sub: 'Every one you have held in your games.',
        groups: [
          ['In the fight', POWERS.filter((x) => !on(x))],
          ['On the board', POWERS.filter(on)],
        ],
        known: (x) => !!H[x.id],
        note: (x) => (H[x.id] ? `Yours in ${plural(H[x.id], 'game')}` : ''),
      });
  }
  // one fight
  fight(e) {
    const c = this.c,
      S = this.G.flow?.ft?.sim;
    switch (e.t) {
      case 'start': {
        c.n++;
        if (e.initiative === 'hero') c.first++;
        const H = S?.hero,
          L = S?.support?.list || [];
        this.cur = {
          taken: 0,
          ready: null,
          kind: S?.o?.enemy?.kind || 'p',
          mineFirst: e.initiative === 'hero',
          hp: H ? H.hp / H.maxHp : 1,
          mine: L.filter((x) => x.side === 'w').length,
          their: L.filter((x) => x.side === 'b').length,
          hits: 0,
          shots: 0,
          early: 0,
          greedy: 0,
          dash: 0,
          strikes: 0,
          heavy: 0,
          calls: 0,
          forgot: this.slip,
        };
        this.slip = null;
        break;
      }
      case 'move':
        if (e.ent?.role === 'hero') {
          const m = e.move || '';
          if (m.startsWith('light')) {
            c.light++;
            if (this.cur) this.cur.strikes++;
          } else if (m === 'heavy') {
            c.special++;
            if (this.cur) this.cur.heavy++;
          }
        }
        break;
      case 'dash':
        if (e.ent?.role === 'hero' && this.cur) this.cur.dash++;
        break;
      case 'hit':
        if (e.dst?.role === 'hero') {
          const f = this.cur,
            d = e.dst;
          if (f) {
            f.taken += e.dmg || 0;
            f.hits++;
            if (SHOT.includes(e.kind)) f.shots++;
            if (d.mv) f.greedy++;
            else if (d.dashAge > 0.2 && d.dashAge < 0.95) f.early++;
          }
        } else if (e.src?.role === 'hero') {
          if (e.crit === 'behind') c.behind++;
          if (e.lethal && e.dst.kind === 'q' && e.src.kind === 'p') c.queenByPawn = true;
        }
        break;
      case 'draw':
        if (e.on === 'offer') {
          const h = S?.hero,
            lv = this.G.run?.level || 1;
          c.offer = { lv, hp: h ? Math.ceil(h.hp) : 0, k: h ? h.hp / h.maxHp : 1 };
        } else if (c.offer && e.on === 'agreed') (c.draws ||= []).push({ ...c.offer });
        else if (c.offer && e.on === 'declined') c.refused = { ...c.offer, by: e.by };
        break;
      case 'dodge':
        c.dodges++;
        break;
      case 'ult':
        c.ults++;
        break;
      case 'shell':
        c.shells++;
        break;
      case 'support':
        if (e.side === 'w') {
          c.calls++;
          if (this.cur) this.cur.calls++;
        }
        break;
      case 'supportReady':
        if (e.side === 'w' && this.cur && !this.cur.ready) {
          this.cur.ready = e.kind || S?.support?.list?.find((x) => x.side === 'w' && x.kind !== 'p' && x.kind !== 'k')?.kind || null;
          c.callable++;
        }
        break;
      case 'end': {
        const h = S?.hero;
        if (!this.cur || !h) break;
        if (!S.over?.win) c.fell = this.cur;
        if (S.over?.win) {
          if (!this.cur.taken) c.clean++;
          c.closest = Math.min(c.closest, h.hp / h.maxHp);
        }
        const H = S.habit;
        c.side = null;
        if (H?.n >= 9) for (const k of ['left', 'right', 'back', 'fwd']) if (H[k] / H.n > 0.62) c.side = k;
        this.cur = null;
        break;
      }
    }
  }
  // the scoresheet of this level goes into the book
  sheet() {
    const F = this.G.flow,
      g = F?.game;
    if (!g?.score || !F.run) return;
    const level = F.run.level;
    if (this.games.some((x) => x.level === level)) return;
    const gr = greatOf(F);
    if (gr && !this.c.greats.includes(gr.id)) this.c.greats.push(gr.id);
    this.games.push({
      level,
      opening: gr ? gr.name || gr.who : F.lv?.opening || '',
      great: gr?.id,
      manner: F.lv?.manner || undefined,
      style: F.run.style?.name.toLowerCase() || undefined,
      move: F.lv?.move || 1,
      san: g.score.map((m) => `${m.side}${m.by === 'hero' ? '*' : ' '}${m.san}|${m.mark || ''}`).slice(-120),
      ch: chapters(g.start, g.tape || []),
      elo: F.run.rating ? [F.run.rating.was, F.run.rating.his] : null,
    });
  }
  /** what he writes under the game */
  remark(s) {
    const R = this.G.run || {};
    this.c.favours = R.favours || 0;
    this.c.repaid = R.repaid || 0;
    this.c.style = R.style?.id || null;
    this.c.reader = R.studied?.manner && s.level >= R.studied.level ? R.studied.level : 0;
    const c = this.c,
      book = this.G.settings.get('book') || [],
      last = book[0];
    c.again = !s.won && last && !last.won && last.by === s.killedBy;
    let best = null,
      bs = 0;
    // the first games: what would have helped, later only now and then
    if (!s.won && c.fell) {
      const key = { type: this.G.input.glyph('army').type, label: keyWord(this.G, 'army') },
        said = book.slice(0, 2).map((b) => b.rem);
      for (const [fits, text] of LESSONS) {
        let v = +fits(c.fell, s) || 0;
        if (!v) continue;
        const t = text(c.fell, s, key);
        v += Math.random() * 10 + (book.length < 5 ? 40 : -4) - (said.includes(t) ? 34 : 0);
        if (v > bs) {
          bs = v;
          best = t;
        }
      }
    }
    for (const [fits, text] of REMARKS) {
      let v = +fits(c, s) || 0;
      if (!v) continue;
      const t = text(c, s);
      if (!t) continue;
      v += Math.random() * 14 - (last?.rem === t ? 50 : 0) - (book[1]?.rem === t ? 25 : 0);
      if (v > bs) {
        bs = v;
        best = t;
      }
    }
    return best || '';
  }
  /** the run is over: remark, and into the book */
  close(s) {
    this.sheet();
    const rem = this.remark(s);
    this.photos = developed(s.photos || this.G.photo?.best?.() || []);
    if (s.mode !== 'run' && s.mode !== 'blindfold') return rem;
    const S = this.G.settings;
    const g = {
      t: Date.now(),
      mode: s.mode,
      seed: s.seed,
      diff: S.get('difficulty'),
      won: !!s.won,
      by: s.killedBy || null,
      ...(s.crowned ? { crowned: 1 } : null),
      level: s.level,
      sec: Math.round(s.time),
      fights: s.fights,
      kills: s.kills.join(''),
      forms: [...this.c.forms].join(''),
      powers: s.powers.map((p) => [p.id, p.n]),
      bril: s.marks?.['!!'] || 0,
      elo: s.rating ? [s.rating.me, s.rating.total ?? s.rating.diff] : null,
      rem,
      games: this.games,
      points: pointsOf({ points: this.G.run?.points, level: s.level, won: s.won }),
    };
    keep(g.t, this.photos);
    S.set('chron', null);
    S.set('book', [g, ...(S.get('book') || [])].slice(0, KEEP));
    return rem;
  }

  /** one game of the book as text for other chess programs */
  pgn(b, no = 1) {
    return toPGN(
      b.games
        .filter((g) => g.ch?.length)
        .map((g) => ({
          name: LEVEL[g.level].name,
          opening: g.opening,
          chapters: g.ch,
          won: g.level < b.level || b.won,
          draw: pointsOf(b)[g.level - 1] === 0.5,
          last: g.level === b.level,
          me: g.elo?.[0],
          his: g.elo?.[1],
        })),
      { round: String(no), date: b.t },
    );
  }
  /** how your rating went, the last games from left to right */
  curve(book) {
    const v = book
      .filter((b) => b.elo)
      .slice(0, 30)
      .map((b) => b.elo[0])
      .reverse();
    if (v.length < 3) return null;
    const lo = Math.min(...v) - 6,
      hi = Math.max(...v) + 6,
      P = v.map((y, i) => [4 + (i / (v.length - 1)) * 232, 36 - ((y - lo) / (hi - lo)) * 30]);
    return h(
      'curve num',
      `<svg viewBox="0 0 244 42"><path d="M${P.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="#e8c26a" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${P.at(-1)[0]}" cy="${P.at(-1)[1].toFixed(1)}" r="3.4" fill="#e8c26a"/></svg><span>Rating <b>${v.at(-1)}</b></span>`,
    );
  }

  // ------------------------------------------------------------------------------------------------ the book in the menu
  static sheetHTML(g, won, rem = '') {
    const score = g.san.map((x) => {
        const [a, mark] = x.split('|');
        return { side: a[0], hero: a[1] === '*', san: a.slice(2), mark };
      }),
      rows = [];
    let r = null,
      n = g.move;
    for (const m of score) {
      if (m.side === 'w') {
        r = { n: n++, w: m, b: null };
        rows.push(r);
      } else if (r && !r.b) r.b = m;
      else {
        r = { n: n++, w: null, b: m };
        rows.push(r);
      }
    }
    return sheet(`${LEVEL[g.level].name} · ${esc(g.opening)}`, rows, won, rem, false, g.manner);
  }
  open(menu, done) {
    const { nav, G } = this.ui,
      book = G.settings.get('book') || [],
      p = menu.panel('Scorebook', 'book'),
      won = book.filter((b) => b.won),
      best = won.length ? Math.min(...won.map((b) => b.sec)) : 0;
    h(
      'sum num',
      `${Cap(plural(book.length, 'game'))} · ${won.length ? plural(won.length, 'win') : 'none won yet'}${best ? ` · fastest ${clock(best)}` : ''}`,
      p,
    );
    const line = this.curve(book);
    if (line) p.append(line);
    const W = h('pages', '', p),
      L = h('games', '', W),
      R = h('leaf', '', W);
    let cur = null,
      page = 0,
      pics = [];
    const show = () => {
      // one page for each level, and behind them one with the photographs
      const n = cur.games.length,
        g = cur.games[page];
      if (!g && page !== n) return;
      const tab = (i, t) => `<span class="${i === page ? 'on' : ''}" data-i="${i}">${t}</span>`,
        tabs =
          n + !!pics.length > 1
            ? `<div class="tabs">${cur.games.map((x, i) => tab(i, LEVEL[x.level].num)).join('')}${pics.length ? tab(n, icon('photo')) : ''}</div>`
            : '';
      setHTML(
        R,
        tabs +
          (g ? Chronicle.sheetHTML(g, pointsOf(cur)[g.level - 1], page === n - 1 ? cur.rem : '') : '<div class="sheet"></div>') +
          '<div class="pows"></div>',
      );
      if (!g) R.querySelector('.sheet').append(album(pics, { bus: G.bus }));
      for (const t of R.querySelectorAll('.tabs span'))
        t.addEventListener('click', () => {
          page = +t.dataset.i;
          show();
          G.bus.emit('ui:tick', {});
        });
      const P = R.querySelector('.pows');
      for (const [id, n] of cur.powers) {
        const x = byId[id];
        if (!x) continue;
        const e = h('pow ' + x.rarity, icon(x.icon || id) + (n > 1 ? `<span class="n">${n}</span>` : ''), P);
        nav.tip(e, () => powerTip({ ...x, n }));
      }
    };
    const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const els = book.map((b) => {
      const e = h(
        'gm',
        `<span class="r disp ${b.won ? 'gold' : 'crim'}">${b.won ? '1–0' : '0–1'}<i class="num">${pointsOf(b).map(half).join(' ')}</i></span><span class="w">${b.won ? 'The pawn has won' : takenBy(b.by, b.crowned)}<i>${b.mode === 'blindfold' ? 'Blindfold · ' : ''}${LEVEL[b.level].name}, ${plural(b.fights, 'fight')}${b.elo ? ` · <em class="${b.elo[1] < 0 ? 'crim' : 'gold'} num">${signed(b.elo[1])}</em>` : ''}</i></span><span class="d num">${clock(b.sec)}<i>${day(b.t)}</i></span>`,
        L,
        'button',
      );
      e.dataset.nav = '';
      e._focus = () => {
        if (cur === b) return;
        cur = b;
        page = b.games.length - 1;
        pics = kept(b.t);
        for (const x of els) setCls(x, 'cur', x === e);
        show();
        e.scrollIntoView({ block: 'nearest' });
      };
      e._lr = (d) => {
        const n = cur.games.length + !!pics.length;
        if (n < 2) return;
        page = (page + d + n) % n;
        show();
      };
      e._go = () => {
        nav.focus?.(again);
      };
      return e;
    });
    const again = h('btn', icon('again') + 'Play this one again', null, 'button');
    again.dataset.nav = '';
    again._go = () => {
      const b = cur;
      menu.shut();
      done({ mode: b.mode, seed: b.seed });
    };
    nav.tip(again, () => ({
      icon: 'again',
      title: 'The same three games',
      text: 'The same positions, the same luck. What you do with them is up to you.',
    }));
    const copy = h('btn', icon('sheet') + '<span>Copy as PGN</span>', null, 'button'),
      T = copy.lastElementChild;
    copy.dataset.nav = '';
    copy._go = async () => {
      const t = this.pgn(cur, book.length - book.indexOf(cur));
      setHTML(T, (await clip(t)) ? 'Copied' : 'Not possible here');
      setTimeout(() => setHTML(T, 'Copy as PGN'), 1600);
    };
    nav.tip(copy, () => ({
      icon: 'sheet',
      title: 'For any chess program',
      text: 'Every stretch of moves between two fights becomes a chapter of its own.',
    }));
    const H = this.G.settings.get('held') || {},
      pw = h(
        'btn',
        icon('book') + `Powers <span class="num cnt">${POWERS.filter((x) => H[x.id]).length}/${POWERS.length}</span>`,
        null,
        'button',
      );
    pw.dataset.nav = '';
    pw._go = () => this.powers(menu);
    nav.tip(pw, () => ({ icon: 'book', title: 'Your collection', text: 'Every power you have held, and how many are still waiting.' }));
    const seen = G.settings.get('greats') || [],
      gg = h('btn', icon('book') + `Great games <span class="num cnt">${seen.length}/${Object.keys(GREATS).length}</span>`, null, 'button');
    gg.dataset.nav = '';
    gg._go = () => greatsPage(menu, done);
    nav.tip(gg, () => ({
      icon: 'book',
      title: 'Games everybody knows',
      text: 'Now and then you are in one of them. Here they are played again.',
    }));
    menu.foot(p, [again, copy, pw, gg]);
    nav.open(p, { first: els[0], back: () => menu.shut() });
    els[0]?._focus();
  }
}

async function clip(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = t;
    a.style.cssText = 'position:fixed;left:-99em';
    document.body.append(a);
    a.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* no */
    }
    a.remove();
    return ok;
  }
}

// word by word, as fast as a hand writes
const written = (t) => {
  let n = 0;
  return t
    .split(' ')
    .map((w) => {
      const s = `<span style="--o:${n};--l:${w.length}">${esc(w)}</span>`;
      n += w.length + 1;
      return s;
    })
    .join(' ');
};
/** a scoresheet, written by hand: rows = [{n, w, b}] with {san, mark, hero}; manner = who played Black */
export function sheet(title, rows, won, rem = '', live = false, manner = null, style = '') {
  const max = 28,
    cut = rows.length > max ? rows.slice(-max) : rows,
    half = Math.max(10, Math.ceil(cut.length / 2));
  let c = '';
  const cell = (m) => `<div class="${m?.hero ? 'me' : ''}">${m ? esc(m.san) + (m.mark ? markSVG(m.mark) : '') : ''}</div>`;
  for (let i = 0; i < half; i++)
    for (const r of [cut[i], cut[i + half]])
      c += r ? `<div class="n">${r.n}</div>${cell(r.w)}${cell(r.b)}` : '<div></div><div></div><div></div>';
  const M = MANNERS[manner],
    draw = won === 0.5;
  return `<div class="sheet"><div class="sc">${title}</div>${M || style ? `<div class="who"><span class="sc">White</span><i>a pawn${style ? `, ${style}` : ''}</i>${M ? `<span class="sc">Black</span><i>${M.name.toLowerCase()}</i>` : ''}</div>` : ''}<div class="g num">${c}</div><div class="fin"><span>${draw ? 'Draw agreed' : won ? 'White won' : 'White lost'}</span><span>${draw ? '½–½' : won ? '1–0' : '0–1'}</span></div>${rem ? `<div class="rem${live ? ' live' : ''}">${written(rem)}</div>` : ''}</div>`;
}
