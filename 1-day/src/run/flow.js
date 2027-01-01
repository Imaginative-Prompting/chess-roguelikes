// The way through the game: title -> menu -> run (3 levels: turns, fights, choices) -> end -> again.
// Written as one readable story with awaits. Everything pending is dropped at once when the player quits (CANCEL).
import { scars } from '../actors/marks.js';
import { Tweens, CANCEL } from '../core/tween.js';
import { ChessGame, createEngine } from '../chess/game.js';
import { Board } from '../board/board.js';
import { orbit, fromPosTarget } from '../board/camera.js';
import { sqX, sqZ, sqName, isLight, SQ, clamp, lerp, ease as E } from '../core/math.js';
import { LEVELS, pickLevel, loadPositions } from './levels.js';
import { GREATS } from './greats.js';
import { Meanwhile } from './meanwhile.js';
import { asks, ideas } from './orders.js';
import { candidates } from './which.js';
import { Favours } from './favour.js';
import { MANNERS, manners } from './manners.js';
import { study, reader } from './studied.js';
import { createRun } from './run.js';
import { offer, byId, FOE_POWERS } from './powers.js';
import { powerMoves, chargesFor, usesOf } from './boardpowers.js';
import { Voices } from './voices.js';
import { bossFor, pawnFor } from '../fight/setup.js';
import { rob, place, giveBack } from './scarf.js';
import { mateLeft } from './mercy.js';
import { pair, rate } from './rating.js';
import { STATUE, FIGHTER, diveIn, pullOut } from '../board/dive.js';
import { compose, statue } from '../board/compose.js';
import { kingFalls, finale, crowned, taken, without, trophy } from './endings.js';
import { drawAgreed } from './draw.js';
import { openBox, closeBox, noBox } from './box.js';
import { shyly } from '../render/later.js';
import { OPENING_FEN, OPENING_HERO } from '../board/opening-view.js';

const CLOCK = [null, [8040, 7380], [4380, 4920], [540, 420]]; // seconds used on both clocks when a level begins
const MARKS = { '!!': 'Brilliant', '!': 'Good move', '?!': 'Dubious', '?': 'Mistake', '??': 'Blunder' };
const SAVED = ['run', 'blindfold']; // these can be left and gone on with
const REST = 35; // life for whoever takes nothing from the one he has beaten
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PLY = 5.0; // seconds between two half-moves while you fight

export async function startFlow(G) {
  const f = (G.flow = new Flow(G));
  await f.main();
}

class Flow {
  constructor(G) {
    this.G = G;
    this.tw = new Tweens();
    this.name = 'boot';
    this.fightNow = null;
    G.updaters.push((dt, rdt) => this.update(dt, rdt));
    G.bus.on('ui:hold', () => G.board.choose({ type: 'hold' }));
    G.bus.on('ui:resume', () => this.pause(false));
    G.bus.on('ui:quit', () => {
      this.pause(false);
      this.abort('menu');
    });
    G.bus.on('ui:restart', () => {
      this.pause(false);
      this.abort('again');
    });
    G.bus.on('board:listen', () => this.knock());
    G.bus.on('piece:land', (e) => this.thud(e));
    G.bus.on('run:style', () => {
      this.styled = G.time.rt;
    });
    // somebody looks away, or the controller's battery is empty: nobody is beaten for that
    G.bus.on('input:away', ({ why }) => {
      if (!G.manual && this.run && !this.run.demo && (['fight', 'pushin', 'enemy'].includes(this.name) || why === 'pad'))
        this.pause(true, why === 'pad' ? 'pad' : undefined);
    });
    G.bus.on('piece:thief', ({ by }) => {
      const l = giveBack(this, by);
      if (l && this.name !== 'fight') this.yours(l, by);
    }); // our own army has caught him
    G.bus.on('piece:land', (e) => {
      if (this.clothK > 0.2 && !e.rewind && this.name !== 'fight')
        G.view.pulse?.(e.x, e.z, {
          reach: 80,
          speed: 66,
          power: 0.7 + 0.4 * (e.weight || 0.8),
          col: e.side === 'w' ? [1, 0.82, 0.5] : [1, 0.36, 0.24],
        });
    });
  }
  /** a giant comes down on the board while you fight between his feet: the floor jumps, dust falls, everything loose dances */
  thud(e) {
    const { G } = this,
      ro = this.ft?.room;
    if (this.name !== 'fight' || !ro || e.sq === undefined || e.sq === this.at) return;
    const cx = sqX(this.at),
      cz = sqZ(this.at),
      dx = e.x - cx,
      dz = e.z - cz,
      l = Math.hypot(dx, dz) || 1,
      d = l / SQ,
      k = clamp(((e.weight || 0.8) * (e.capture ? 1.3 : 1) * 1.5) / (d * d + 0.5));
    if (k < 0.06) return;
    const ux = dx / l,
      uz = dz / l,
      m = 11.4 / Math.max(Math.abs(ux), Math.abs(uz));
    G.cam.shake(Math.min(0.4, k * 0.42));
    G.input.rumble?.(k * 0.5, k * 0.3, 180);
    ro.blast?.(ux * m, uz * m, 9 + 12 * k, k * 0.8);
    for (let i = 0; i < 6 + 22 * k; i++) {
      const s = (Math.random() - 0.5) * 22,
        x = Math.abs(ux) > Math.abs(uz) ? Math.sign(ux) * 11.7 : s,
        z = Math.abs(ux) > Math.abs(uz) ? s : Math.sign(uz) * 11.7;
      G.fx?.dust?.(cx + x, 1 + Math.random() * 5, cz + z, { n: 1, r: 1.1, dx: -ux * 0.7, dz: -uz * 0.7, a: 0.1 + 0.16 * k, life: 1.7 });
    }
    if (this.clothK > 0.2)
      G.view.pulse?.(e.x, e.z, { reach: 26 + 50 * k, speed: 70, power: 0.5 + k, col: e.side === 'w' ? [1, 0.82, 0.5] : [1, 0.36, 0.24] });
  }
  to(name) {
    const from = this.name;
    this.name = name;
    this.G.bus.emit('state', { from, to: name });
  }
  /** the lid of the box moves (box.js), or will in a moment: whoever makes things behind the picture (world/warm.js, ui/warm.js, render/later.js) waits. hush = the lid is open, the picture stands still: now */
  get busyLid() {
    return !this.hush && (this.name === 'box' || !!this.boxSoon);
  }

  // --- the things on the table are real: score sheet and clock ---------------------------------------------------------
  scribe(rec) {
    this.story(rec);
    const l = this.plies || (this.plies = []);
    if ((l.length % 2 === 0) !== (rec.side === 'w')) l.push('');
    l.push(rec.san);
    this.sheetDirty = true;
  }
  writeSheet() {
    if (!this.sheetDirty) return;
    this.sheetDirty = false;
    const r = this.run?.rating,
      g = this.lv?.great?.sheet;
    this.G.world.sheet?.write(this.plies, {
      start: this.lv?.move || 1,
      white: g ? g[0] : r ? `you  ${r.done ? r.was : r.me}` : 'you',
      black: g ? g[1] : r ? `them  ${r.his}` : 'them',
    });
  }
  clockTurn(side) {
    const a = side === 'w' ? 0 : 1;
    if (this.clkA !== a) {
      this.clkA = a;
      this.G.bus.emit('clock:press', { side });
    }
  }

  // some of them carry a power: you see it from afar, he uses it on you, and if you beat him it can be yours
  deal(n) {
    const { G, run } = this,
      rng = run.rng.fork('carry' + n),
      h = G.pieces.hero,
      all = [...G.pieces.map.values()].filter((p) => p.side === 'b' && p.kind !== 'k');
    for (const p of all) p.carry = null;
    if (!FOE_POWERS.length) return;
    const near = (p) => (1 / (1 + Math.max(Math.abs(p.x - h.x) / SQ, Math.abs(p.z - h.z) / SQ))) * (p.kind === 'p' ? 0.6 : 1.3);
    const pool = rng.shuffle(FOE_POWERS);
    const many =
      run.first && n === 1 ? 0 : [0, 2, 4, 6][n] + ((run.skill || 0) > 0.4) + ((run.skill || 0) > 0.9) - ((run.skill || 0) < -0.25);
    for (let i = 0; i < many && all.length && pool.length; i++) {
      const p = rng.weighted(all, near);
      all.splice(all.indexOf(p), 1);
      p.carry = pool.pop().id;
    }
  }
  /** the scarf is back, and what went with it */
  yours(l, by) {
    this.G.ui.yours?.(l, by);
  }
  /** what he has been through stays visible: broken and mended with gold */
  mend() {
    const h = this.G.pieces.hero;
    if (h) h.kin = scars(this.run, this.G.settings.get('stats'));
  } // gold in his seams: src/actors/marks.js
  thiefAt() {
    for (const [sq, p] of this.G.pieces.map) if (p.nemesis) return sq;
    return null;
  }
  carriers() {
    return [...this.G.pieces.map].filter(([, p]) => p.carry && p.side === 'b').map(([sq, p]) => ({ sq, power: p.carry }));
  }

  // --- cancelling ---------------------------------------------------------------------------------------------------
  arm() {
    this.dead = false;
    this.cancelled = new Promise((_, rej) => {
      this.kill = rej;
    });
    this.cancelled.catch(() => {});
  }
  guard(p) {
    return Promise.race([p, this.cancelled]);
  }
  abort(then) {
    if (!this.kill) return;
    this.after = then;
    this.dead = true;
    this.tw.cancel();
    this.kill(CANCEL);
  }
  wait(s, o) {
    return this.guard(this.tw.wait(s, o));
  }
  pause(on, why) {
    const { G } = this;
    if (on === G.time.paused) return;
    if (
      on &&
      !['board', 'fight', 'pushin', 'enemy', 'reward', 'pushout', 'intro', 'gift', 'rewind', 'look', 'which'].includes(this.name) &&
      !(this.name === 'box' && this.run?.demo)
    )
      return;
    G.time.paused = on;
    G.ui.pause(on, on && why ? { why } : undefined);
    G.bus.emit('pause', { on, why });
    if (!on) G.input.swallow();
  }

  // --- start --------------------------------------------------------------------------------------------------------
  async main() {
    const { G } = this;
    const demo = G.query.has('demo');
    this.boxSoon = demo && !G.query.has('nowarm');
    this.arm();
    let up;
    const page = new Promise((r) => {
        up = r;
      }),
      rest = this.loadRest(up);
    // page: the interface is there, and with it the menu; the rest of the game may still be on its way (a slow line), or a part of it was lost there (index.html)
    rest.catch(() => {
      up();
      window.first?.again?.();
    });
    if (!demo) {
      await this.title();
      const line = document.getElementById('soon');
      line?.classList.add('on');
      await page;
      line?.classList.remove('on');
    }
    if (demo || !G.ui) await rest;
    let next = demo ? { mode: 'demo' } : null;
    for (;;) {
      this.arm();
      this.after = null;
      try {
        const choice = next || (await this.menu());
        next = null;
        if (this.got < 1) await this.arrive(rest);
        const end = await this.play(choice);
        if (end === 'again') next = choice;
      } catch (e) {
        if (e !== CANCEL) {
          console.error(e);
          this.after = 'menu';
        }
        await rest;
        this.cleanUp();
        if (this.after === 'again') next = this.lastChoice;
        if (this.nextChoice) {
          next = this.nextChoice;
          this.nextChoice = null;
        }
      }
    }
  }

  /** Whoever is faster than his line has chosen before everything is here: the pawn walks the first part of his way meanwhile (setting() goes on with it). Between two parts of the game he takes smaller and smaller steps */
  async arrive(rest) {
    const { G } = this;
    let had = this.got,
      t = performance.now();
    this.to('setting');
    G.cam.parallax = 0;
    G.cam.set({ ...G.cam.cur });
    while (this.got < 1) {
      if (this.got !== had) {
        had = this.got;
        t = performance.now();
      }
      G.ui.setting?.(true, 0, 0.6 * (had + 0.4 * (1 - Math.exp((t - performance.now()) / 9000))));
      await this.guard(Promise.race([rest, new Promise((r) => setTimeout(r, 60))]));
    }
    G.input.swallow();
  }
  got = 0; // how much of the game is here, 0..1
  /** up(): the interface is there */
  async loadRest(up) {
    const { G } = this;
    const [{ createUI }, { createFight }, { createActors }, { createFX }, { createAudio }] = await Promise.all([
      import('../ui/ui.js'),
      import('../fight/fight.js'),
      import('../actors/actors.js'),
      import('../fx/fx.js'),
      import('../audio/audio.js'),
    ]);
    const make = async (n, fn) => {
      try {
        return await fn();
      } catch (e) {
        console.error(n + ':', e);
        return null;
      }
    }; // (a computer without sound still has a game)
    G.ui = await createUI(G);
    this.got = 0.15;
    up();
    if (this.name === 'title' && !this.titleGone) {
      G.ui.title(true);
      this.firstTitle(1400);
    }
    G.fx = await make('fx', () =>
      shyly(
        G.view,
        () => createFX(G),
        () => this.busyLid,
      ),
    );
    this.got = 0.25;
    G.audio = await make('audio', () => createAudio(G));
    this.got = 0.45;
    G.actors = await createActors(G);
    this.got = 0.9;
    this.createFight = (o) => createFight(G, o);
    this.engine = createEngine();
    G.board = new Board(G);
    this.game = new ChessGame({ engine: this.engine });
    G.voices = new Voices(G);
    this.sight();
    await loadPositions();
    this.got = 1;
    G.bus.emit('loaded');
  }

  async title() {
    const { G } = this;
    this.to('title');
    G.ui?.title(true);
    for (const t of ['keydown', 'pointerdown']) removeEventListener(t, window.first?.on);
    while (!G.input.any && !G.eager) await new Promise((r) => requestAnimationFrame(r));
    G.input.swallow();
    this.titleGone = true;
    G.ui?.title(false);
    this.firstTitle(0);
    G.bus.emit('title:leave');
  }
  /** the title index.html had written, until ours stands in the same place: it goes, and nobody sees it */
  firstTitle(ms) {
    const e = document.getElementById('first');
    if (!e) return;
    e.classList.add('done');
    setTimeout(() => {
      e.classList.add('off');
      setTimeout(() => e.remove(), 600);
    }, ms);
  }

  menuView() {
    const t = this.G.time.rt,
      a = Math.sin(t * 0.05);
    return orbit(-1, 15, -12, 1.12 + a * 0.1, 0.19 + Math.sin(t * 0.037) * 0.02, 106, 30);
  } // between his neighbours, nobody in front of him
  /** down to him, between his neighbours. Whoever presses a key in the first seconds stays above the opening view until everything is made (world/warm.js, ui/warm.js): the graphics card is still learning, and a flight would stutter. In flight nobody makes anything */
  async flyIn() {
    const { G } = this,
      W = G.world.warm,
      U = G.ui.warm,
      n = (this.menuN = (this.menuN || 0) + 1),
      here = () => this.name === 'menu' && n === this.menuN;
    if (n === 1 && W && !G.manual && !G.query.has('nowarm') && G.view.look.fade < 0.5)
      while (here() && !(W.done && (U?.done ?? true))) await new Promise((r) => setTimeout(r, 100));
    if (!here()) return;
    const sec = G.view.look.fade > 0.5 ? 0 : 3.2;
    this.flight = performance.now() + sec * 1000 + 150;
    G.cam.parallax = 1;
    G.cam.set(() => this.menuView(), sec, E.io3);
  }
  async menu() {
    const { G } = this;
    G.setFen(() => OPENING_FEN);
    this.to('menu');
    if (this.shown !== 'opening') {
      G.pieces.load(OPENING_FEN, OPENING_HERO);
      this.shown = 'opening';
    }
    G.world.setMood?.('title', 1);
    G.view.setMode('board');
    this.flyIn();
    return this.guard(G.ui.menu());
  }

  // --- blindfold (notes/BLINDFOLD.md): sound makes light ----------------------------------------------------------------
  /** the cloth over your eyes: k 0..1 */
  cloth(k, sec = 1.4) {
    const { G } = this,
      a = this.clothK || 0;
    if (sec <= 0) {
      this.clothK = G.view.blind = k;
      return Promise.resolve();
    }
    G.bus.emit(k ? 'blind:on' : 'blind:off', { sec });
    return this.guard(
      this.tw.to(
        sec,
        (e) => {
          this.clothK = G.view.blind = lerp(a, k, e);
        },
        E.io3,
        { real: true },
      ),
    );
  }
  /** a few seconds to look at the board, then the cloth goes on */
  async lookWell() {
    const { G } = this,
      SEC = 10;
    this.known = null;
    this.to('look');
    G.overlay.show(false);
    this.hud('look', { sec: SEC });
    G.bus.emit('blind:look', { sec: SEC });
    for (let t = 0, n = 0; t < SEC;) {
      await this.wait(0.05);
      t += 0.05;
      if (++n % 5 === 0) this.hud('look', { sec: SEC - t });
      if (t > 1.2) {
        if (this.known) break;
        this.known ??= false;
      }
    }
    this.known = null;
    G.input.swallow();
    this.cloth(1, 1.5).catch(() => {});
    await this.wait(1.1);
  }
  /** Whoever only watches shall have seen the dark, too: once in the demo, for one fight of the middlegame, the cloth goes on, and comes off again when he is back on the board */
  async darkOnce(f) {
    const { G, run } = this;
    if (!run.demo || run.worn || run.level < 2 || f.boss || !'nbr'.includes(f.enemy) || (run.level === 2 && f.attacker !== 'hero')) return;
    const h = G.pieces.hero;
    run.worn = 'on';
    run.blindfold = true;
    G.overlay.lines.set([]);
    G.overlay.show(false);
    G.board.focusOn = null;
    G.bus.emit('run:blind', { on: true });
    G.cam.parallax = 0;
    G.cam.set(compose(G.pieces, [statue(h)], orbit(h.x, 33, h.z, 0.12, 0.36, 176, 30), { reach: 0.8, skip: [h] }), 2.2, E.io3);
    await this.wait(0.9); // he alone in his little light, the word over him
    G.ui.banner('Blindfold', { sub: 'A mode of its own: the same run in the dark', kind: 'brilliant', time: 3.6 });
    await this.wait(0.7);
    await this.cloth(1, 1.7);
    await this.wait(1.1);
  }
  async lightAgain() {
    const { G, run } = this;
    if (run.worn !== 'on') return;
    run.worn = 'off';
    await this.wait(0.5);
    G.bus.emit('run:blind', { on: false });
    await this.cloth(0, 1.7);
    run.blindfold = false;
    G.board.blind = false;
  }
  knock() {
    const { G, run } = this,
      h = G.pieces.hero;
    if (!run?.blindfold || this.name !== 'board' || !G.board.active || !(run.knocks > 0)) return;
    run.knocks--;
    G.audio?.play?.('knock', { vol: 1 });
    G.bus.emit('board:knock', { left: run.knocks, x: h.x, z: h.z });
    G.cam.shake(0.12);
    G.view.pulse?.(h.x, h.z, { reach: 112, speed: 62, power: 1.5, col: [1, 0.86, 0.6] });
    this.tw
      .wait(0.24)
      .then(() => G.view.pulse?.(h.x, h.z, { reach: 112, speed: 62, power: 1.5, col: [1, 0.86, 0.6] }))
      .catch(() => {});
    this.hud('w');
  }

  /** Whoever starts before everything is made (world/warm.js) waits a moment at the still picture, and a pawn walks to the crown: better than a first minute that stutters. Whoever has looked at the title for a few seconds never sees it.
   *  A run that begins in the box (boxed) waits for the box only: behind its open lid is time enough for the rest (box.js) */
  async setting(boxed) {
    const { G } = this,
      W = G.world.warm,
      p = () => (!W || W.done ? 1 : (W.p ?? 1)),
      t0 = performance.now(),
      done = () => (boxed ? W?.box !== false : p() >= 1 && ((G.ui.warm?.done ?? true) || performance.now() - t0 > 8000)); // (the world comes first, then the interface: ui/warm.js)
    if (G.manual || G.query.has('nowarm') || done()) return;
    if (this.name !== 'setting') this.to('setting');
    G.cam.parallax = 0;
    G.cam.set({ ...G.cam.cur });
    G.ui.setting?.(true, p());
    this.hush = !boxed;
    try {
      while (!done() && !G.manual && performance.now() - t0 < 11000) {
        await this.guard(new Promise((r) => requestAnimationFrame(r)));
        G.ui.setting?.(true, p());
      }
    } finally {
      this.hush = false;
      G.ui.setting?.(false);
    }
    G.input.swallow();
  }

  // --- a run --------------------------------------------------------------------------------------------------------
  async play(choice) {
    const { G } = this,
      old = choice.mode === 'resume' ? G.settings.get('adjourned') : null;
    if (choice.mode === 'resume') choice = { mode: old?.mode || 'run' };
    this.lastChoice = choice;
    this.opened = !!old;
    this.calm = null;
    const drawn =
      !old && !choice.seed && !G.query.has('seed') && SAVED.includes(choice.mode) && G.settings.get('next')?.mode === choice.mode
        ? G.settings.get('next')
        : null;
    if (drawn) G.settings.set('next', null);
    const run =
      (G.run =
      this.run =
        createRun(G, {
          ...choice,
          seed: old ? old.run.seed : G.query.has('seed') ? Number(G.query.get('seed')) : (drawn?.seed ?? choice.seed),
        }));
    if (old) {
      Object.assign(run, structuredClone(old.run));
      run.t0 = performance.now() - (old.time || 0) * 1000;
    } else if (SAVED.includes(run.mode)) G.settings.set('adjourned', null);
    if (!old) {
      const st = G.settings.get('stats');
      run.first = SAVED.includes(run.mode) && !choice.practice && !st.wins && !st.losses;
    }
    if (!old) run.thief = SAVED.includes(run.mode) && G.settings.get('nemesis') ? structuredClone(G.settings.get('nemesis')) : null;
    if (!old && SAVED.includes(run.mode)) run.studied = reader(G, run);
    if (drawn && !run.first) run.drawn = structuredClone(drawn.lv);
    G.bus.emit('run:start', { mode: run.mode, seed: run.seed });
    for (const id of choice.practice?.powers || []) run.gain(id);
    this.game = new ChessGame({ engine: this.engine, random: run.rng.fork('army') });
    G.setFen(() => (this.game.pos ? this.game.fen() : OPENING_FEN));
    const first = old ? old.level : choice.practice?.level || (run.demo && Number(G.query.get('level'))) || 1;
    const alone = choice.practice?.what === 'fight',
      boxed = !old && !alone && (run.demo || (SAVED.includes(run.mode) && G.settings.get('boxed') !== false));
    this.boxSoon = boxed;
    if (!boxed) noBox(G);
    await this.setting(boxed);
    if (alone) return this.practiceFight(choice.practice);
    if (boxed) {
      await this.box(openBox);
      if (!run.demo) G.settings.set('boxed', false);
    } // the set is in its box: before the first game of all, and after every game that was won
    for (let n = first; n <= 3; n++) {
      const r = await this.level(n, n === first ? old : null);
      if (r === 'lost') return this.lost();
      if (n < 3 && r !== 'draw') await this.gift('king');
    }
    return this.wonRun();
  }

  // a run begins with a choice: the game was adjourned, your sealed move lies in the envelope. And a fallen king leaves something behind
  async gift(from) {
    const { G, run } = this,
      king = from === 'king',
      rng = run.rng.fork(from + run.level),
      powers = offer(run, rng, 3, { noble: king });
    if (!powers.length) return;
    this.to('gift');
    G.bus.emit('gift', { from, level: run.level });
    const W = G.world,
      move = `${this.lv?.move || 1}. ${G.pieces.hero ? sqName(G.pieces.hero.sq) : ''} –`;
    if (king) {
      const l = this.back;
      this.back = null;
      if (l) this.yours(l);
      await this.wait(l ? 1.7 : 0.2);
    } else {
      this.cine = true;
      G.overlay.show(false);
      G.cam.parallax = 0.3;
      W.envelope?.(1, move, '?');
      if (W.envelopeView) G.cam.set(W.envelopeView, 1.3, E.io3);
      await this.wait(1.9);
      this.cine = false;
    }
    const pick = await this.choose({
      become: null,
      powers,
      title: king ? 'The king leaves something behind' : 'The sealed move',
      sub: king ? 'Take one with you' : 'Which one did you write down?',
    });
    if (pick.power) run.gain(pick.power);
    if (king) {
      await this.named();
      await this.wait(0.35);
      return;
    }
    this.cine = true;
    W.envelope?.(1, move, byId[pick.power]?.name || '');
    G.bus.emit('gift:written', { id: pick.power });
    await this.wait(1.15); // there it stands, in your own hand
    W.envelope?.(0);
    G.cam.parallax = 1;
    await this.guard(G.cam.set(G.board.view, 1.3, E.io3));
    this.cine = false;
  }
  /** the cards. In the demo they are shown as well, and somebody chooses */
  choose(o, auto) {
    const { G, run } = this,
      q = { hp: run.hp, maxHp: run.maxHp, form: run.form, ...o };
    if (!run.demo) return this.guard(G.ui.reward(q));
    if (!auto) {
      const tired = o.rest && run.hp < run.maxHp * 0.42,
        turned = !tired && o.others?.length && (run.turned = (run.turned || 0) + 1) % 4 === 2;
      auto = tired ? { rest: true } : { power: this.showy(turned ? o.others : o.powers)?.id, ...(turned ? { turned } : {}) };
    }
    return this.answered(G.ui.reward({ ...q, auto }), auto.turned ? 7 : 4.5, auto);
  }
  /** a page the demo answers by itself. If it doesn't come to it in time, the page goes and v is the answer (only this page: the next one may be open by then) */
  answered(page, sec, v) {
    let done = false;
    page.then(() => {
      done = true;
    });
    return this.guard(
      Promise.race([
        page,
        this.tw.wait(sec, { real: true }).then(() => {
          if (!done) this.G.ui.screens?.clear?.();
          return v;
        }),
      ]),
    );
  }
  /** they call you something new: the stamp comes down while you still stand in the room, and there is time to read it before the square closes. Any button hurries it */
  async named() {
    const { G } = this,
      t0 = this.styled ?? -9;
    if (G.time.rt - t0 > 1) return;
    this.cine = true;
    try {
      for (let a = 0, may = false; (a = G.time.rt - t0) < 3.9 && !(may && this.fast);) {
        if (!may && a > 1.3) {
          may = true;
          this.fast = false;
        }
        await this.wait(0.02, { real: true });
      }
    } finally {
      this.cine = false;
    }
    G.ui.screens?.lift?.();
  }
  /** what is good to look at, and goes with what the demo already carries */
  showy(powers) {
    const { run } = this,
      S = [
        'dragon',
        'fianchetto',
        'greek',
        'phalanx',
        'gun',
        'smoke',
        'decoy',
        'battery',
        'ladder',
        'accelerated',
        'evergreen',
        'enpassant',
        'berlin',
        'hedgehog',
        'castling',
        'nightrider',
        'sealed',
        'increment',
        'discovered',
        'liver',
      ];
    const v = (p) => {
      const i = S.indexOf(p.id);
      return (
        (i < 0 ? 0 : 3 - i * 0.12) +
        (p.tags || []).filter((t) => run.tags[t]).length * 0.9 +
        (p.rarity === 'legend' ? 1.2 : 0) -
        (run.powers[p.id] || 0) * 0.8 -
        (p.id === 'odds' || p.id === 'bongcloud' || p.id === 'gambit' ? 6 : 0)
      );
    };
    return [...powers].sort((a, b) => v(b) - v(a))[0];
  }

  // practice: straight into the square, as often as you like
  async practiceFight(c) {
    const { G, run, game } = this;
    const S0 = this.shown;
    run.level = c.level;
    for (let i = 0; ; i++) {
      let lv = null,
        foe = null;
      const rng = run.rng.fork('p' + i);
      for (let t = 0; t < 180 && !foe; t++) {
        // a real position in which such a piece stands on their side (a rook or a queen a pawn could take is hardly ever there in an opening: then one from later in a game)
        lv = await this.guard(pickLevel(Math.max(1, c.level - Math.floor(t / 60)), rng, { loose: true }));
        game.load({ fen: lv.fen, hero: lv.hero, next: lv.next, level: c.level });
        foe = rng.shuffle(
          game
            .pieces()
            .filter((p) => p.side === 'b' && p.kind === c.enemy && (c.form !== 'p' || (p.sq >> 3 > 0 && p.sq >> 3 < 7) || c.enemy === 'k')),
        )[0];
      }
      if (!foe) return 'menu';
      this.lv = lv;
      run.san = [];
      chargesFor(run);
      this.favours = new Favours(this);
      this.touched = null;
      this.plies = [];
      this.snaps = [];
      run.form = 'p';
      if (c.form !== 'p') {
        run.become(c.form, 'practice');
        game.heroBecomes(c.form);
      }
      run.hp = run.maxHp;
      G.world.setMood?.(c.level, i || S0 === 'level' ? 0.6 : 1.2);
      G.pieces.load(lv.fen, lv.hero, LEVELS[c.level].wear);
      G.pieces.set.become(G.pieces.hero, run.form);
      this.clk ||= [...CLOCK[c.level]];
      this.shown = 'level';
      G.cam.parallax = 1;
      await this.guard(G.cam.set(G.board.view, i ? 0.8 : 1.6, E.io3));
      if (c.enemy === 'k') {
        game.kingStands = true;
        const p = game.pos;
        if (p.stm === 0) {
          p.makeNull();
          p.sp = 0;
        }
      }
      const rec = c.enemy === 'k' ? game.playHero(foe.sq) : game.playSpecial({ to: foe.sq });
      if (!rec?.fight) continue;
      if (run.blindfold && !this.clothK) await this.cloth(1, 1.2);
      if (c.elite) {
        const h = G.pieces.at(foe.sq);
        if (h) h.carry = c.elite;
      }
      await this.fight(rec);
      G.ui.board(null);
      await this.wait(0.4);
      const next = await this.guard(
        G.ui.ask({
          title: 'Again?',
          piece: c.enemy,
          options: [
            { label: 'Again', value: 'again', icon: 'again' },
            { label: 'Menu', value: 'menu', icon: 'exit' },
          ],
        }),
      );
      if (next === 'menu') {
        this.cleanUp();
        return 'menu';
      }
    }
  }

  // Adjourned: before every own move the whole run is written down. Who leaves finds it in the menu
  adjourn() {
    const { G, run, game, lv } = this,
      chess = SAVED.includes(run.mode) && game.save();
    if (!chess) return;
    const own = {};
    for (const k of [
      'seed',
      'level',
      'form',
      'hp',
      'pawnHp',
      'stays',
      'powers',
      'tags',
      'fights',
      'kills',
      'formsUsed',
      'san',
      'marks',
      'charges',
      'steps',
      'knocks',
      'gauge',
      'habit',
      'saidBecome',
      'saidAgain',
      'total',
      'thief',
      'first',
      'manner',
      'favours',
      'repaid',
      'studied',
      'lost',
      'points',
      'offered',
      'orders',
    ])
      if (run[k] !== undefined) own[k] = run[k];
    G.settings.set(
      'adjourned',
      structuredClone({
        mode: run.mode,
        level: run.level,
        moveNo: (lv.move || 1) + (this.plies.length >> 1),
        opening: lv.opening,
        form: run.form,
        hp: Math.round(run.hp),
        maxHp: run.maxHp,
        powers: Object.keys(run.powers),
        time: (performance.now() - run.t0) / 1000,
        run: own,
        lv,
        his: run.rating?.his,
        clk: this.clk,
        plies: this.plies,
        carry: this.carriers(),
        snaps: this.snaps.map(({ on, ...x }) => x),
        chess,
        rooms: this.rooms,
        thief: this.thiefAt(),
        favours: this.favours.where(),
        scars: G.world.board?.scars?.dump?.(),
      }),
    );
  }

  async level(n, old = null) {
    const { G, run, game } = this;
    run.level = n;
    if (old) return this.resumed(old);
    const lv =
      (n === 1 && run.drawn) ||
      (await this.guard(
        pickLevel(n, run.rng.fork('level' + n), {
          want: run.thief && !run.thief.done && run.thief.kind !== 'k' ? run.thief.kind : null,
          first: run.first,
          top: run.demo ? 14 : 0,
          great: this.famous(n),
        }),
      ));
    if (run.form !== 'p') run.become('p', 'level');
    if (run.practice?.form && run.practice.form !== 'p') this.startForm = run.practice.form;
    if (n > 1) run.heal(run.maxHp);
    pair(G, run, n);
    const ask = G.query.get('manner');
    lv.manner = lv.great || run.first ? null : MANNERS[ask] ? ask : (run.manner ||= manners(run))[n];
    if (lv.manner && run.studied?.level === n && lv.manner === run.studied.manner) {
      lv.why = run.studied.why;
      if (run.studied.habit && !run.habit) run.habit = run.studied.habit;
    }
    game.load({ fen: lv.fen, hero: lv.hero, next: lv.next, level: n, skill: run.skill, great: !!lv.great, manner: lv.manner });
    this.lv = lv;
    this.tale = lv.great ? { real: 0, over: false, held: 0 } : null;
    if (lv.great && !run.demo) {
      const g = G.settings.get('greats') || [];
      if (!g.includes(lv.great.id)) G.settings.set('greats', [...g, lv.great.id]);
    }
    run.san = [];
    chargesFor(run);
    this.touched = null;
    this.cover = null;
    this.fought = false;
    this.plies = [];
    this.sheetDirty = true;
    this.again = false;
    run.steps = 0;
    this.snaps = [];
    this.left = {};
    this.rooms = {};
    this.favours = new Favours(this);
    const as = this.startForm || (run.has('odds') ? 'n' : null);
    this.startForm = null;
    if (as) {
      run.become(as, 'odds');
      game.heroBecomes(as);
    }
    G.overlay.setLast(null, null);
    G.overlay.setKing(null);
    if (this.shown === 'level') {
      // the clock runs backwards: the same table, an earlier hour, a fuller board
      this.to('rewind');
      G.bus.emit('rewind', { n });
      G.world.setMood?.(n, 4.2);
      G.cam.parallax = 0.3;
      const t0 = G.time.rt;
      G.cam.set(() => orbit(0, 4, 8, -0.5 + (G.time.rt - t0) * 0.16, 0.62, 430, 30), 1.6, E.io3);
      if (this.fallen) {
        trophy(this, this.fallen, n - 1).catch(() => {});
        this.fallen = null;
      }
      const c0 = [...this.clk],
        c1 = CLOCK[n];
      await this.guard(
        G.pieces.rewind(lv.fen, lv.hero, LEVELS[n].wear, 4.4, (t) => {
          const e = E.io3(t);
          this.clk = [lerp(c0[0], c1[0], e), lerp(c0[1], c1[1], e)];
        }),
      );
      await this.wait(0.35);
    } else {
      G.world.setMood?.(n, 1.2);
      G.pieces.load(lv.fen, lv.hero, LEVELS[n].wear);
      this.clk = [...CLOCK[n]];
    }
    if (as) G.pieces.set.become(G.pieces.hero, as);
    this.mend();
    this.deal(n);
    place(this, n);
    this.writeSheet();
    this.to('intro');
    this.shown = 'level';
    G.bus.emit('level:start', {
      n,
      fen: lv.fen,
      opening: lv.opening,
      game: lv.game,
      move: lv.move,
      hero: lv.hero,
      great: lv.great || null,
      manner: lv.manner,
      why: lv.why || null,
    });
    // from the king down to you, then up over the board
    const h = G.pieces.hero,
      k = game.pieces().find((p) => p.side === 'b' && p.kind === 'k');
    const low = (x, z, yaw, d, p, y = 16) => orbit(x, y, z, yaw, p, d, 32);
    G.cam.parallax = 0.4;
    {
      const K = G.pieces.at(k.sq),
        kv = compose(G.pieces, [{ ...statue(K), y0: 22 }], low(K.x, K.z, 0.7, 112, 0.14, 24), { reach: 0.7, up: 0.2, skip: [K] }),
        t0 = G.time.rt;
      if (n > 1) await this.guard(G.cam.set(kv, 1.9, E.io3));
      else G.cam.set(() => ({ ...kv, yaw: kv.yaw + (G.time.rt - t0) * 0.035 }));
    }
    G.ui.levelIntro({
      n,
      title: LEVELS[n].title,
      numeral: LEVELS[n].numeral,
      opening: lv.opening,
      url: lv.game,
      moveNo: lv.move,
      pieces: game.pieces().length,
      rating: run.rating,
      great: lv.great || null,
      manner: lv.manner,
      why: lv.why || null,
    });
    const dark = n === 1 && G.view.look.fade > 0.3;
    G.ui.caption?.('The king', { x: sqX(k.sq), y: 52, z: sqZ(k.sq), side: 'theirs', sec: dark ? 2.7 : 1.7 });
    if (dark) await this.wait(1.3);
    const t = G.pieces.set.thief; // (out of the dark of the box: we stay with him until it is light)
    if (t && t !== G.pieces.at(k.sq)) {
      await this.guard(G.cam.set(compose(G.pieces, [statue(t)], low(t.x, t.z, 0.35, 82, 0.2, 20), { reach: 0.9, skip: [t] }), 2.4, E.io3));
      G.ui.caption?.('He has your scarf', { x: t.x, y: 46, z: t.z, side: 'theirs', sec: 1.9 });
      await this.wait(1.3);
    }
    // the scarf could go round any neck: which one are you? (not in the first level of the very first game or of the demo: there the first fight comes first. Not in a great one: there it is known)
    const C = as || lv.great || ((run.first || run.demo) && n === 1) || G.settings.get('which') === false ? [] : candidates(game, lv.hero);
    let me = h;
    if (C.length > 1) {
      await this.guard(G.cam.set(G.board.view, 2.2, E.io3));
      me = await this.which(C, lv);
    }
    G.world.star?.(me.x, me.z, 1.2, { still: true }); // the candle stands behind him: a soft lamp, so that he is seen for what he is, one of the white ones
    await this.guard(
      G.cam.set(
        compose(G.pieces, [statue(me)], low(me.x, me.z, -0.25, 74, 0.24), { skip: [me] }),
        C.length > 1 ? 1.5 : t ? 2.4 : 3.4,
        E.io3,
      ),
    );
    G.ui.caption?.('You', { x: me.x, y: 36, z: me.z, side: 'ours', sec: 1.5 });
    await this.wait(0.9);
    G.world.star?.(null, 1.4);
    await this.guard(G.cam.set(G.board.view, C.length > 1 ? 1.6 : 2.1, E.io3));
    // in the very first game ever: move first, cards later
    G.cam.parallax = 1;
    run.knocks = 3;
    if (!this.opened && !run.practice) {
      this.opened = true;
      if (run.demo || G.settings.get('stats').met) await this.gift('envelope');
    }
    if (run.blindfold) await this.lookWell();
    return this.turns();
  }

  /** Which one are you? (run/which.js) -> his statue */
  async which(C, lv) {
    const { G, run, game } = this,
      P = G.pieces;
    this.to('which');
    G.cam.parallax = 1;
    G.bus.emit('which', { list: C, first: lv.hero, level: run.level });
    if (run.demo) this.autoWhich(C, lv.hero).catch(() => {});
    const sq = await this.guard(G.board.pick(C, lv.hero)),
      i = C.findIndex((w) => w.sq === sq);
    if (sq !== lv.hero) {
      lv.hero = sq;
      game.load({ fen: lv.fen, hero: sq, next: lv.next, level: run.level, skill: run.skill, great: false, manner: lv.manner });
      P.setHero(sq);
    }
    P.set.wearer = undefined;
    run.which = (run.which || []).concat(i === 0 ? 'quiet' : i === C.length - 1 ? 'hot' : 'mid');
    G.bus.emit('which:chosen', { ...C[i], quiet: i === 0, hot: i === C.length - 1 });
    this.to('intro');
    G.cam.parallax = 0.4;
    await this.wait(0.35);
    return P.hero;
  }
  async autoWhich(C, best) {
    const B = this.G.board,
      L = C.filter((w) => w.sq !== best);
    await this.wait(0.9);
    for (const w of [...L, { sq: best }]) {
      if (!B.picking) return;
      B.aim(w.sq);
      await this.wait(w.sq === best ? 1.1 : 0.95);
    }
    B.chosen();
  }

  // the next evening: the same table, the arbiter opens the envelope, and it goes on
  async resumed(o) {
    const { G, run, game } = this,
      n = o.level;
    this.lv = o.lv;
    this.tale = o.lv.great ? { real: 0, over: !o.chess.tale, held: 0 } : null;
    this.touched = null;
    this.cover = null;
    this.fought = false;
    this.again = false;
    this.snaps = structuredClone(o.snaps || []);
    this.plies = [...o.plies];
    this.sheetDirty = true;
    this.clk = [...o.clk];
    this.shown = 'level';
    this.rooms = structuredClone(o.rooms || {});
    G.world.board?.scars?.restore?.(o.scars);
    run.charges = { ...usesOf(run.powers), ...run.charges };
    pair(G, run, n);
    if (run.rating && o.his) run.rating.his = o.his;
    game.restore(structuredClone(o.chess));
    const hs = game.heroSq;
    G.world.setMood?.(n, 1.2);
    G.pieces.load(game.fen(), hs, LEVELS[n].wear);
    for (const c of o.carry) {
      const h = G.pieces.at(c.sq);
      if (h) h.carry = c.power;
    }
    if (o.thief != null) place(this, n, o.thief);
    this.favours = new Favours(this);
    this.favours.put(o.favours);
    this.mend();
    for (let i = 1; i < n; i++) trophy(this, G.pieces.set.add('k', 'b'), i, true).catch(() => {});
    G.overlay.setLast(null, null);
    G.overlay.setKing(null);
    this.writeSheet();
    this.to('intro');
    this.cine = true;
    G.bus.emit('level:start', { n, resumed: true, fen: game.fen(), opening: o.lv.opening, game: o.lv.game, move: o.moveNo, hero: hs });
    G.ui.levelIntro({
      n,
      title: LEVELS[n].title,
      numeral: LEVELS[n].numeral,
      opening: o.lv.opening,
      url: o.lv.game,
      moveNo: o.moveNo,
      pieces: game.pieces().length,
      rating: run.rating,
      great: o.lv.great || null,
      manner: o.lv.manner || null,
      why: o.lv.why || null,
    });
    G.cam.parallax = 0.3;
    G.world.envelope?.(1, `${o.moveNo}. ${run.form === 'p' ? '' : run.form.toUpperCase()}${sqName(hs)} –`, '');
    if (G.world.envelopeView) {
      G.world.star?.(sqX(hs), sqZ(hs), 0, { still: true });
      G.cam.set(orbit(sqX(hs), 16, sqZ(hs), -0.3, 0.3, 96, 32));
      await this.wait(1.1);
      G.world.star?.(null, 1.2);
      G.cam.set(G.world.envelopeView, 1.7, E.io3);
      await this.wait(2.9);
      G.world.envelope(0);
    }
    await this.guard(G.cam.set(G.board.view, 1.6, E.io3));
    this.cine = false;
    G.cam.parallax = 1;
    if (run.blindfold) await this.lookWell();
    return this.turns();
  }

  hud(turn, more) {
    const { G, run, game } = this;
    G.ui.board({
      ...more,
      turn,
      knocks: run.knocks,
      form: run.form,
      hp: run.hp,
      maxHp: run.maxHp,
      powers: run.list().map((p) => ({ ...p, left: run.charges?.[p.id] })),
      canBack: turn === 'w' && run.charges?.jadoube > 0 && this.snaps.length > 0,
      canDown: turn === 'w' && this.canDown(),
      level: run.level,
      canHold: turn === 'w' && game.canHold,
      inCheck: game.inCheck,
      kingStands: game.kingStands,
      moves: run.san,
      carriers: this.carriers(),
      moveNo: this.lv.move,
      opening: this.lv.opening,
    });
  }

  async turns() {
    const { G, run, game } = this;
    for (;;) {
      if (game.turn === 'w' || game.kingStands) {
        if (this.favours.later) await this.guard(this.favours.settle());
        this.to('board');
        this.quick = null;
        this.clockTurn('w');
        this.adjourn();
        G.overlay.show(true);
        G.board.blind = !!run.blindfold;
        const moves = this.moves();
        if (this.again) {
          this.again = false;
          G.bus.emit('board:again', {});
          G.ui.banner('Intermezzo', { sub: 'You move again', kind: 'brilliant' });
        }
        this.hud('w');
        {
          const c = game.support(game.heroSq);
          G.board.near = { att: new Set(c.theirs.map((x) => x.from)), cover: new Set(c.ours.map((x) => x.from)), king: game.kingStands };
        }
        G.overlay.setThreats(game.covered('b'));
        G.overlay.setKing(game.kingStands ? game.pieces().find((p) => p.side === 'b' && p.kind === 'k').sq : null);
        this.judging = null;
        if (!game.kingStands)
          this.judging = game.judge(300, run.hp / run.maxHp).then((j) => {
            if (j && G.board.active) {
              const m = this.moves();
              G.board.moves = m;
              G.board.byTo = new Map(m.map((x) => [x.to, x]));
              G.bus.emit('board:judged', { strong: m.some((x) => x.strong), moves: m });
              const w = (!run.demo || (!run.favours && !this.tale)) && this.wish(j);
              G.board.setWish(w || null);
              if (w) G.bus.emit(w.you ? 'board:yours' : 'board:wish', w);
              this.story();
              return this.hands(m, w);
            }
          });
        if (run.demo) this.autoTurn();
        const news = this.changed(moves);
        const act = await this.guard(
          G.board.turn(moves, {
            news,
            hurried: this.hurried,
            kingStands: game.kingStands,
            canHold: game.canHold,
            canBack: run.charges.jadoube > 0 && this.snaps.length > 0,
            canDown: this.canDown(),
            ask: game.canHold ? (sq) => asks(game, sq, this.moves()) : null,
          }),
        );
        this.hurried = false;
        if (act.type === 'back') {
          await this.takeBack();
          continue;
        }
        if (act.type === 'down') {
          await this.stepDown();
          continue;
        }
        if (act.type === 'move' && act.move.touch) {
          this.spend('touchmove');
          this.touched = act.move.to;
          const p = G.pieces.at(act.move.to);
          if (p) {
            p.glowColor = 'brilliant';
            p.gTo = 0.8;
          }
          G.bus.emit('board:touch', { sq: act.move.to });
          G.ui.banner('Touch-move', { sub: 'It has to move now', kind: 'brilliant' });
          continue;
        }
        this.remember();
        if (act.type === 'move') {
          const m = act.move;
          this.favours.freed = null;
          if (m.victim && !m.boss) this.favours.threatenedBy(m.to);
          const rec =
            m.kind === 'power' && m.power !== 'race'
              ? game.playSpecial({ to: m.to, swap: m.swap })
              : m.kind === 'power'
                ? game.playSpecial({ to: m.to })
                : game.playHero(m.to);
          if (!rec) {
            this.snaps.pop();
            continue;
          }
          if ((moves.length < 2 || (run.first && run.level === 1)) && /\?/.test(rec.mark || '')) rec.mark = null; // there was nothing else he could have done; and nobody writes a question mark into the first game of somebody's life
          if (m.kind === 'power') {
            if (byId[m.power].charges) this.spend(m.power);
            G.bus.emit('board:power', { id: m.power, from: rec.from, to: rec.to });
          }
          if (rec.fight) {
            const r = await this.fight(rec);
            if (r) return r;
            await this.guard(this.favours.free());
          } else {
            await this.show(rec);
            if (run.has('simul') && ++run.steps % 3 === 0 && game.turn === 'b' && game.pass()) {
              G.ui.banner('Simultaneous', { sub: 'Your army moves as well', kind: 'ours' });
              const rec2 = await this.guard(game.hold());
              if (rec2 && !rec2.pass) await this.show(rec2);
            }
          }
        } else if (act.type === 'order') {
          // one of ours goes, because you asked him
          await this.order(act);
        } else {
          const asked = act.asked && !act.asked.real ? G.pieces.at(act.asked.from) : null;
          this.hud('b');
          game.remember();
          const mate = this.spared('w'),
            rec = act.wish ? game.apply(game.pos.find(act.wish), 'army') : await this.guard(game.hold());
          if (rec && !rec.pass) {
            await this.show(rec);
            await this.guard(this.favours.granted(asked));
          }
          if (mate) G.bus.emit('board:mercy', mate);
        }
      } else {
        this.to('enemy');
        this.quick = null;
        this.clockTurn('b');
        this.hud('b');
        const o = {};
        if (this.touched !== null && game.at(this.touched)?.side === 'b') o.only = this.touched;
        this.touched = null;
        if (run.has('fortress') && game.support(game.heroSq).ours.length >= 2) o.noHero = true;
        if (run.charges.draw > 0 && G.ui.ask) o.veto = (m) => this.offerDraw(m);
        const mate = this.spared('b'),
          [rec] = await this.guard(Promise.all([game.enemyReply(o), this.tw.wait(0.45)]));
        if (!rec) continue;
        if (rec.kingStands) {
          G.bus.emit('king:stands', { sq: rec.sq });
          await this.wait(1.1);
          continue;
        } // (the headline and the sign over his head say it, hud.js: a banner would lie across him)
        if (rec.pass) {
          G.bus.emit('king:waits', {});
          await this.wait(0.8);
          continue;
        }
        if (rec.fight) {
          const r = await this.fight(rec);
          if (r) return r;
        } else {
          await this.show(rec);
          if (mate) G.bus.emit('board:mercy', mate);
        }
      }
    }
  }

  /** What was safe when you last looked and isn't any more, and what has opened since (board.js setNews). Three at most, the ones furthest up the board first */
  changed(moves) {
    const { run, game } = this,
      was = this.cover,
      now = (this.cover = game.covered('b')),
      fought = this.fought;
    this.fought = false;
    if (!was || run.blindfold || game.kingStands) return null;
    const L = [];
    for (const m of moves) {
      if (m.boss || m.kind === 'power') continue;
      const by = m.kind === 'attack' ? m.theirs.map((x) => x.from) : m.threats,
        b = was.get(m.to)?.length || 0;
      if (by.length && !b) L.push({ sq: m.to, by, n: by.length, fight: fought });
      else if (!by.length && b && !now.get(m.to)?.length) L.push({ sq: m.to, open: true, fight: fought });
    }
    return L.sort((x, y) => (x.open ? 1 : 0) - (y.open ? 1 : 0) || (y.sq >> 3) - (x.sq >> 3)).slice(0, 3);
  }

  // Home Preparation, and the clockwork: while you point at a square you see what they will play then
  sight() {
    const { G } = this;
    let n = 0;
    const seen = new Map();
    G.bus.on('board:turn', () => {
      n++;
      seen.clear();
    });
    G.bus.on('board:hover', async ({ sq, move }) => {
      const id = ++n;
      if (!move || !(this.run?.has('prep') || this.lv?.manner === 'clockwork') || this.name !== 'board') return;
      G.overlay.lines.set([]);
      if (move.boss || move.kind === 'power') return;
      if (!seen.has(sq)) seen.set(sq, this.game.predict(sq));
      const a = await seen.get(sq);
      if (id !== n || !G.board.active || !a || a.kingStands) return;
      G.overlay.lines.set([{ from: a.from, to: a.to, kind: a.kind, side: 'theirs' }]);
      G.bus.emit('board:answer', a);
    });
  }
  /** the first time in a level that somebody could end the game without you, and doesn't */
  spared(side) {
    const L = (this.left ||= {}),
      k = side + this.run.level;
    if (L[k]) return null;
    const uci = mateLeft(this.game);
    if (uci) L[k] = true;
    return uci ? { side, uci } : null;
  }
  /** Who could help you now raises his hand (run/orders.js). Not in the first moves of the very first game, not blindfolded */
  async hands(moves, wish) {
    const { G, run, game } = this;
    if (run.blindfold || !game.canHold || (run.first && run.level === 1 && run.fights < 1)) return;
    const fen = game.fen(),
      L = await ideas(game, moves, { max: wish ? 1 : 2 }).catch(() => []);
    if (G.board.active && !G.board.hand && game.fen() === fen) G.board.setIdeas(L.filter((x) => x.from !== wish?.from));
  }
  async order({ order: o, idea }) {
    const { G, run, game } = this,
      h = G.pieces.at(o.from);
    this.hud('b');
    game.remember();
    const rec = game.apply(game.pos.find(o.uci), 'army');
    if (!rec) return;
    run.orders = (run.orders || 0) + 1;
    if (h)
      h.asked = { why: idea?.why || null, at: idea?.at ?? null, to: o.to, helps: o.helps, turn: game.turns, won: WORTH[o.victim] || 0 };
    G.bus.emit('board:order', { ...rec, why: idea?.why || null, at: idea?.at ?? null, n: run.orders });
    await this.show(rec);
  }
  /** whoever went because you asked, and is taken for it */
  sent(rec) {
    if (rec.side !== 'b' || !rec.capture) return;
    const h = this.G.pieces.map.get(rec.captureSq ?? rec.to);
    if (h?.asked && h.side === 'w' && h.sq === h.asked.to && WORTH[h.kind] > h.asked.won && this.game.turns - h.asked.turn <= 3)
      this.G.bus.emit('board:order:lost', { sq: h.sq, kind: h.kind, by: rec.kind, during: this.name === 'fight' ? 'fight' : 'board' });
  }
  /** One of our own sees something better than anything you could do now (he can take back, he has to run): then he says so. Whoever holds lets exactly him move */
  wish(j) {
    const t = this.cue();
    if (t) return t;
    const { game } = this,
      best = Math.max(-1e9, ...[...j.moves.values()].map((x) => x.score)),
      u = j.armyBest;
    if (
      !u ||
      j.top - best < (this.run.demo ? (this.run.level === 3 ? 25 : 90) : 170) ||
      Math.abs(j.top) > 20000 ||
      best < -20000 ||
      [...j.moves.values()].some((x) => x.strong)
    )
      return null; // (a mate is nobody's but yours, and theirs never comes)
    const at = (i) => u.charCodeAt(i) - 97 + (u.charCodeAt(i + 1) - 49) * 8,
      from = at(0),
      to = at(2),
      P = game.pieces(),
      p = P.find((x) => x.sq === from),
      v = P.find((x) => x.sq === to);
    if (!p || p.hero || p.side !== 'w') return null;
    let hang = null;
    for (const q of P)
      if (q.side === 'w' && !q.hero && WORTH[q.kind] >= 3 && (!hang || WORTH[q.kind] > WORTH[hang.kind])) {
        const s = game.support(q.sq);
        if (s.theirs.length && (!s.ours.length || Math.min(...s.theirs.map((x) => WORTH[x.kind] || 9)) < WORTH[q.kind]))
          hang = { sq: q.sq, kind: q.kind };
      }
    return { from, to, kind: p.kind, victim: v?.kind || null, hang, gain: j.top - best, uci: u };
  }
  /** a great game: the move of our army that was really played next. Whoever holds sees it happen */
  cue() {
    const { game } = this;
    if (!game.tale || this.tale?.over) return null;
    const P = game.pieces(),
      y = game.tale.L.find((x) => x.w),
      at = (i) => y.u.charCodeAt(i) - 97 + (y.u.charCodeAt(i + 1) - 49) * 8;
    if (y?.you && at(0) === game.heroSq && y.k === game.heroKind && this.moves().some((m) => m.to === at(2) && m.kind !== 'power'))
      return {
        you: true,
        from: at(0),
        to: at(2),
        kind: y.k,
        victim: P.find((x) => x.sq === at(2))?.kind || null,
        hang: null,
        gain: 0,
        uci: y.u,
        real: this.lv.great,
      }; // it was the pawn's move then, too
    const r = game.tell('w');
    if (!r) return null;
    const { from, to } = r;
    return {
      from,
      to,
      kind: P.find((x) => x.sq === from)?.kind,
      victim: P.find((x) => x.sq === to)?.kind || null,
      hang: null,
      gain: 0,
      uci: r.uci,
      real: this.lv.great,
    };
  }
  /** is this level one of the great games? Not the first evening ever. The demo always shows one */
  famous(n) {
    const { G, run } = this,
      id = run.practice?.great || G.query.get('great');
    if (id && GREATS[id]?.level === n) return { id };
    if (run.demo) return n === 2 ? { id: run.rng.fork('great').pick(['immortal', 'immortal', 'amsterdam89', 'reykjavik72']) } : null;
    return run.first || run.practice?.what === 'fight' ? null : { seen: G.settings.get('greats') || [] };
  }
  /** the real game goes on, or it is over. board:real {n: how many of its moves so far, by, san} / {over: 'end' (only the mate is left, or nothing) | 'lost' (we do something else now)} */
  story(rec) {
    const T = this.tale,
      { G, game } = this;
    if (!T && rec?.real && rec.by === 'hero') G.bus.emit('board:real', { n: 1, by: 'hero', san: rec.san, great: null });
    if (!T || T.over) return;
    if (rec?.real) G.bus.emit('board:real', { n: ++T.real, by: rec.by, san: rec.san, great: this.lv.great });
    const over = game.tale ? game.tale.end && 'end' : game.taleOver;
    if (over) {
      T.over = true;
      G.bus.emit('board:real', { over, n: T.real, great: this.lv.great });
    }
  }
  moves() {
    const { run, game } = this,
      m = game.heroMoves();
    return this.touched !== null ? m : [...m, ...powerMoves(run, game, m)];
  }
  spend(id) {
    this.run.charges[id]--;
    this.G.bus.emit('power:used', { id, left: this.run.charges[id] });
  }
  // before every own move: everything a take-back has to give back
  remember() {
    const { run } = this;
    this.snaps.push({
      hp: run.hp,
      pawnHp: run.pawnHp,
      stays: run.stays,
      form: run.form,
      powers: { ...run.powers },
      tags: { ...run.tags },
      san: run.san.length,
      plies: this.plies.length,
      marks: { ...run.marks },
      charges: { ...run.charges },
      steps: run.steps,
      thief: this.thiefAt(),
      carry: this.carriers(),
      favours: this.favours.where(),
      on: new Map(this.G.pieces.map),
    });
    if (this.snaps.length > 8) this.snaps.shift();
  }
  canDown() {
    const r = this.game.heroSq >> 3;
    return this.run.form !== 'p' && r > 0 && r < 7 && !this.run.demo;
  }
  async stepDown() {
    // out of the shell for good: a bishop on the wrong colour would never reach the king
    const { G, run, game } = this;
    const yes = await this.guard(
      G.ui.ask({
        title: 'Be a pawn again?',
        piece: 'p',
        ours: true,
        text: 'You leave this body for good.',
        options: [
          { label: 'Step out', value: true },
          { label: 'Stay', value: false },
        ],
      }),
    );
    if (!yes || !game.stepDown()) return;
    run.become('p', 'stepped');
    const h = G.pieces.hero;
    G.pieces.set.become(h, 'p');
    G.bus.emit('hero:step-out', { sq: h.sq, x: h.x, z: h.z });
    h.glow = 1;
    await this.wait(0.5);
  }
  async takeBack() {
    // J'adoube
    this.cover = null;
    const { G, run, game } = this;
    const s = this.snaps.pop();
    if (!s || !game.back()) return;
    this.spend('jadoube');
    const j = run.powers.jadoube;
    Object.assign(run, {
      hp: s.hp,
      pawnHp: s.pawnHp,
      stays: s.stays || 0,
      form: s.form,
      powers: { ...s.powers, jadoube: j },
      tags: s.tags,
      steps: s.steps,
      ...(s.marks ? { marks: s.marks } : null),
      ...(s.charges ? { charges: { ...s.charges, jadoube: run.charges.jadoube } } : null),
    });
    run.san.length = s.san;
    if (s.plies != null) {
      this.plies.length = Math.min(this.plies.length, s.plies);
      this.sheetDirty = true;
      this.writeSheet();
    }
    this.touched = null;
    G.ui.banner('J’adoube', { kind: 'brilliant' });
    G.bus.emit('board:back', {});
    G.overlay.setLast(null, null);
    await this.guard(G.pieces.rewind(game.fen(), game.heroSq, LEVELS[run.level].wear, 1.1, null, s.on));
    for (const h of G.pieces.map.values())
      if (h.side === 'b') {
        const c = s.carry?.find((x) => x.sq === h.sq);
        h.carry = c?.power || null;
        h.more = c?.more || null;
      }
    this.favours.put(s.favours);
    if (s.thief != null && run.thief) {
      if (run.thief.done) {
        run.thief.done = false;
        const { done, met, ...t } = run.thief;
        G.settings.set('nemesis', t);
      }
      place(this, run.level, s.thief);
    }
  }
  async offerDraw(m) {
    const { G } = this,
      p = G.pieces.at(m.from);
    if (p) {
      p.glowColor = 'theirs';
      p.gTo = 0.8;
    }
    G.overlay.lines.set([{ from: m.from, to: this.game.heroSq, kind: m.kind, side: 'theirs' }]);
    await this.wait(0.7);
    const yes = await this.guard(
      G.ui.ask({
        title: 'Draw offer?',
        piece: m.kind,
        text: `Their ${{ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[m.kind]} is about to attack you.`,
        options: [
          { label: 'Offer a draw', value: true, icon: 'draw' },
          { label: 'Fight', value: false },
        ],
      }),
    );
    G.overlay.lines.set([]);
    if (p) p.gTo = 0;
    if (yes) {
      this.spend('draw');
      G.bus.emit('board:draw', { from: m.from });
      G.ui.banner('Draw agreed', { sub: 'He goes back', kind: 'brilliant' });
    }
    return yes;
  }

  // a move on the board that everybody watches
  async show(rec) {
    const { G, run } = this;
    const p = G.pieces.at(rec.from);
    {
      const k = run.level + rec.side,
        known = (this.calm ||= new Set()).has(k);
      if (rec.by !== 'hero') this.calm.add(k);
      this.quick = rec.by === 'hero' || rec.check || !known ? null : this.quick === 'asked' ? 'yes' : 'may';
    }
    run.san.push(rec.san);
    this.scribe(rec);
    if (rec.side === 'b' && p) {
      G.board.focusOn = { x: (sqX(rec.from) + sqX(rec.to)) / 2, z: (sqZ(rec.from) + sqZ(rec.to)) / 2 };
      p.glowColor = 'theirs';
      p.gTo = 0.7;
      G.overlay.lines.set([{ from: rec.from, to: rec.to, kind: rec.kind, side: 'theirs' }]);
      await this.wait(this.brisk() ? 0.22 : 0.42);
    } else if (rec.by === 'army' && p) {
      p.glowColor = 'ours';
      p.gTo = 0.5;
      G.overlay.lines.set([{ from: rec.from, to: rec.to, kind: rec.kind, side: 'ours' }]);
      await this.wait(0.3);
    }
    G.bus.emit('board:move', { ...rec, during: 'board' });
    this.sent(rec);
    this.favours.fallen(rec);
    G.overlay.setLast(rec.from, rec.to);
    await this.guard(
      G.pieces.move(rec.by === 'hero' && rec.promo ? { ...rec, promo: null } : rec, this.brisk() ? { pace: 1.45 } : undefined),
    );
    G.overlay.lines.set([]);
    if (p) p.gTo = 0;
    G.board.focusOn = null;
    this.writeSheet();
    const word = rec.by === 'hero' ? MARKS[rec.mark] : null;
    if (word) {
      run.marks[rec.mark] = (run.marks[rec.mark] || 0) + 1;
      if (!rec.promo && !rec.check) G.ui.mark?.(rec.mark, word, { x: sqX(rec.to), y: 34, z: sqZ(rec.to) });
    } // (over the new queen stands her name, and a check says it below its own word)
    if (rec.by === 'hero' && rec.promo) await crowned(this, G.pieces.hero);
    if (rec.check) {
      const say = word && !rec.promo;
      G.ui.banner('Check', { kind: rec.side === 'b' ? 'theirs' : 'ours', ...(say ? { sub: word, mark: rec.mark } : null) });
      if (say) G.bus.emit('ui:mark', { glyph: rec.mark });
    }
    await this.wait(rec.side === 'b' ? 0.25 : 0.1);
    this.hurried = this.quick === 'yes';
    this.quick = null;
  }

  /** would he still stand there after his move? (then he can wear the colour) */
  safe(w) {
    const p = this.game.pos,
      m = p.find(w.uci);
    if (!m) return false;
    p.make(m);
    const s = this.game.support(w.to);
    p.unmake();
    return !s.theirs.length || (s.ours.length > 0 && Math.min(...s.theirs.map((x) => WORTH[x.kind] || 9)) >= WORTH[w.kind]);
  }
  brisk() {
    const { run } = this;
    return !!run.demo && run.show?.still > 2 && !run.blindfold;
  }
  // The demo's hand. It plays like somebody who wants you to understand it: looks at the danger first, tries a square that is bad, sees why, and takes the good one
  async autoTurn() {
    const { G, game, run } = this,
      B = G.board,
      ok = () => B.active && !this.dead,
      rest = (s) => this.wait(s).catch(() => {}),
      D = (run.show ||= { n: 0, looked: 0, held: false, power: 0, fights: 0, still: 0 });
    D.n++;
    D.still = D.fights === run.fights ? D.still + 1 : 0;
    D.fights = run.fights;
    const q = this.brisk() ? 0.45 : 1; // where nothing happens it does not dwell
    const want = {};
    for (const [k, v] of [
      ['n', 120],
      ['b', 120],
      ['r', 150],
      ['q', 170],
    ])
      if (!run.kills.includes(k)) want[k] = v;
    const think = game.suggest(260, want);
    if (!run.blindfold && D.looked < run.level && B.moves.length > 1) {
      D.looked = run.level;
      await rest(0.5);
      if (!ok()) return;
      const k = game.pieces().find((p) => p.side === 'b' && p.kind === 'k');
      if (k) {
        B.setHover(k.sq);
        await rest(2.3);
        if (!ok()) return;
        B.setHover(null);
        await rest(0.25);
        if (!ok()) return;
      } // where is he, and how would I get there (board/way.js)?
      G.overlay.showThreats(true);
      G.bus.emit('board:threats', { on: true });
      await rest(1.7);
      G.overlay.showThreats(false);
      G.bus.emit('board:threats', { on: false });
    }
    let m = await think;
    await rest(0.35 * q);
    if (!ok()) return;
    // once somebody of ours has a wish, and nobody is after us: it is granted (run/favour.js). Not before the first fight: that is what everybody has come for
    await this.judging;
    const wish = B.wish;
    if (
      ok() &&
      wish &&
      run.fights &&
      !wish.real &&
      !m?.boss &&
      game.canHold &&
      !game.support(game.heroSq).theirs.length &&
      'nbrqp'.includes(wish.kind) &&
      this.safe(wish)
    ) {
      await rest(2);
      if (ok()) B.choose({ type: 'hold' });
      return;
    }
    if (!ok()) return;
    // the next square is guarded and one of ours could help: it asks him, once in every level
    const I = m && !m.boss && game.canHold && (D.asked || 0) < run.level && B.ideas.find((x) => x.at === m.to && x.why !== 'free');
    if (I) {
      D.asked = run.level;
      B.setHover(m.to);
      await rest(1);
      if (ok()) B.setHover(I.from);
      await rest(1.1);
      if (!ok()) return;
      await B.take(I.from);
      await rest(0.8);
      if (ok()) B.setHover(I.to);
      await rest(1.1);
      if (!ok()) return;
      const o = B.hand?.map?.get(I.to);
      if (o?.ok) {
        B.choose({ type: 'order', order: o, idea: I });
        return;
      }
      B.drop();
    }
    // a great game: it watches some of the moves the game is famous for, and then takes part
    const cue = this.tale && this.tale.held < 2 && !m?.boss && game.canHold && !game.support(game.heroSq).theirs.length && this.cue();
    if (cue && !cue.you) {
      this.tale.held++;
      B.setWish(cue);
      G.bus.emit('board:wish', cue);
      await rest(1.25);
      if (ok()) B.choose({ type: 'hold' });
      return;
    }
    // nothing good to do, and nothing has happened for a while: then forward, it can't lose
    if (!m && D.still > 2)
      m = B.moves
        .filter((x) => x.kind !== 'power')
        .sort((a, b) => (b.kind === 'attack') - (a.kind === 'attack') || (b.to >> 3) - (a.to >> 3))[0];
    if (!m) {
      B.choose({ type: 'hold' });
      return;
    }
    if (run.level === 2 && !D.held && !this.tale && D.n > 4 && !m.boss && m.kind !== 'attack' && !game.pos.inCheck?.()) {
      D.held = true;
      await rest(0.4);
      if (ok()) B.choose({ type: 'hold' });
      return;
    }
    // once per level a power for the board, if it strikes somebody
    const pw =
      D.power < run.level && !m.boss && B.moves.find((x) => x.kind === 'power' && x.victim && x.victim !== 'p' && !x.touch && !x.swap);
    if (pw) {
      D.power = run.level;
      B.setHover(pw.to);
      await rest(1.6);
      if (ok()) B.choose({ type: 'move', move: pw });
      return;
    }
    const bad = B.moves
      .filter((x) => x.to !== m.to && x.threats?.length && x.kind !== 'power')
      .sort((x, y) => y.threats.length - x.threats.length)[0];
    if (bad && !m.boss && q === 1) {
      B.setHover(bad.to);
      await rest(0.75);
      if (!ok()) return;
    }
    // once per level, from the second on, it writes down what he will answer (board/chalk.js), and he does. Asking changes nothing: it is the move he would have made
    if ((D.wrote || 1) < run.level && q === 1 && !run.blindfold && m.kind === 'move' && !m.boss) {
      const a = await game.predict(m.to, 0);
      if (!ok()) return;
      if (a && !a.kingStands && !a.attacksHero && !a.capture && a.kind !== 'p' && (a.to < 56 || Math.abs(a.to - a.from) > 1)) {
        D.wrote = run.level;
        B.setHover(null);
        B.chalk.write(a.from, a.to);
        await rest(1.5);
        if (!ok()) return;
      }
    }
    B.setHover(m.to);
    await rest(m.boss || m.kind === 'attack' ? 1.1 : 0.85 * q);
    if (ok()) B.choose({ type: 'move', move: B.byTo.get(m.to) || m });
  }

  // --- into the square, the fight, and out again ---------------------------------------------------------------------
  async fight(rec) {
    const { G, run, game } = this,
      f = rec.fight,
      cx = sqX(f.sq),
      cz = sqZ(f.sq);
    await this.darkOnce(f);
    run.san.push(rec.san);
    this.scribe(rec);
    run.fights++;
    this.at = f.sq;
    this.hud('fight');
    G.board.focusOn = null;
    G.overlay.show(false);
    G.overlay.setLast(null, null);
    G.bus.emit('board:move', { ...rec, during: 'board' });
    const hero = G.pieces.hero,
      foe = G.pieces.at(f.enemyFrom),
      att = f.attacker === 'hero' ? hero : foe;
    const sup = game.support(f.sq);
    this.meanwhile = f.boss || run.blindfold ? null : new Meanwhile(this, f.sq, sup.theirs);
    G.pieces.map.delete(hero.sq);
    if (foe) G.pieces.map.delete(foe.sq);
    if (this.meanwhile) this.meanwhile.pic = G.pieces.picture();
    const seed = run.seed * 31 + run.fights * 7 + run.level;
    const been = f.boss ? null : this.rooms?.[f.sq] || null,
      ro = { sq: sqName(f.sq), light: isLight(f.sq), level: run.level, seed, boss: !!f.boss, enemy: f.enemy, memory: been }; // where you have fought before, everything still lies as you left it
    let room;
    try {
      room = G.world.createRoom(ro);
    } catch (e) {
      console.error('room:', e);
      room = G.world.createRoom({ ...ro, style: 'chapel', memory: null });
    }
    room.group.userData.room = true;
    this.room = room; // (whoever leaves in the middle of a fight: cleanUp throws it away)
    room.group.position.set(cx, 0, cz);
    room.grow(0);
    if (!room.group.parent) G.view.scene.add(room.group);
    const sent = (q) => {
      const h = G.pieces.at(q)?.asked;
      return !!h && h.helps?.includes(f.sq) && game.turns - h.turn <= 4;
    }; // he stands there because you asked him to
    const support = (s) => ({
      w: s.ours.map((x) => ({ kind: x.kind.toUpperCase(), square: sqName(x.from), ...(sent(x.from) ? { asked: true } : {}) })),
      b: s.theirs.map((x) => ({ kind: x.kind.toUpperCase(), square: sqName(x.from) })),
    });
    this.helper = sup.ours.find((x) => sent(x.from))?.kind || null;
    const boss = f.boss ? bossFor(game, run.level) : null;
    if (foe?.nemesis && run.thief) run.thief.met = true;
    const ft = (this.ft = this.createFight({
      seed,
      level: run.level,
      square: sqName(f.sq),
      from: sqName(f.from),
      room,
      origin: { x: cx, z: cz },
      hero: {
        kind: run.form.toUpperCase(),
        hp: run.hp,
        maxHp: run.maxHp,
        pawnHp: run.pawnHp,
        pawnMaxHp: run.most('p'),
        gauge: run.gauge,
        habit: run.habit,
        won: run.kills.length,
        powers: Object.entries(run.powers).flatMap(([id, n]) => Array(n).fill(id)),
      },
      enemy: {
        kind: f.enemy.toUpperCase(),
        powers: foe?.carry ? [foe.carry, ...(foe.nemesis ? foe.more || [] : [])] : [],
        sacrifice: rec.sacrifice || null,
        nemesis: foe?.nemesis || null,
        ...(f.enemy === 'p' ? pawnFor(game, f.enemyFrom) : null),
      },
      boss: boss?.type || null,
      flight: boss?.flight,
      attacker: f.attacker === 'hero' ? 'w' : 'b',
      skill: run.skill || 0,
      support: support(sup),
      favours: this.favours.list(f.sq),
      ...(run.demo && !run.repaid ? { favourAt: 0.9 } : {}),
      mode: {
        practice: run.immortal || run.demo,
        blindfold: run.blindfold,
        auto: run.demo,
        noDraw: run.practice?.what === 'fight' || !!(run.demo && run.offered),
      },
    }));
    // --- push in: the attacker lands on the other one's square, then we fall into it
    this.to('pushin');
    G.overlay.lines.set([]); // (what was played during the last fight has been seen: its lines must not outlive this one)
    G.ui.hide?.(true);
    G.bus.emit('pushin:start', {
      ...f,
      square: sqName(f.sq),
      again: !!been,
      initiative: f.attacker,
      sacrifice: rec.sacrifice || null,
      carry: foe?.carry || null,
      nemesis: foe?.nemesis || null,
      guard: boss?.type || null,
    });
    const st = ft.state || {},
      hp = st.hero || { x: 0, z: 6 },
      ep = st.enemy || { x: 0, z: -6 };
    const fcam = () => {
      const c = ft.cam;
      return fromPosTarget([c.x + cx, c.y, c.z + cz], [c.tx + cx, c.ty, c.tz + cz], c.fov, c.roll || 0);
    };
    const def = att === hero ? foe : hero;
    let ux = att.x - cx,
      uz = att.z - cz;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul;
    uz /= ul;
    const near = orbit(cx * 0.8, 6, cz * 0.8 + 6, 0, 0.86, 330, 29);
    G.cam.parallax = 0;
    {
      // A: the meeting. Two statues on one square is one too many
      const x0 = att.x,
        z0 = att.z,
        y0 = Math.max(0, att.y || 0),
        dx0 = def ? def.x : 0,
        dz0 = def ? def.z : 0,
        D = 0.55 + ul / 600,
        knight = att.kind === 'n';
      const ra = att.ry,
        rd = def?.ry,
        wa = knight ? G.pieces.facing(att, cx, cz) : ra,
        wd = def?.kind === 'n' ? G.pieces.facing(def, x0, z0) : rd; // horses turn their heads to each other
      G.cam.set(near, D + 0.45, E.io2);
      G.bus.emit('piece:lift', { kind: att.kind, side: att.side, from: f.from, to: f.sq, x: x0, z: z0, pace: 1 });
      await this.guard(
        this.tw.to(
          0.14,
          (e) => {
            att.sy = 1 - 0.06 * e;
            att.tiltX = uz * 0.07 * e;
            att.tiltZ = -ux * 0.07 * e;
          },
          E.out2,
        ),
      );
      await this.guard(
        this.tw.to(
          D,
          (e, t) => {
            att.x = lerp(x0, cx + ux * 8.6, e);
            att.z = lerp(z0, cz + uz * 8.6, e);
            att.ry = lerp(ra, wa, clamp(t * 2));
            if (def) def.ry = lerp(rd, wd, clamp(t * 2));
            att.y = Math.max(y0 * (1 - t * t), (knight ? 26 : 13) * 4 * t * (1 - t));
            att.sy = 1;
            const l = 0.26 * Math.sin(Math.PI * Math.min(1, t * 1.2));
            att.tiltX = -uz * l;
            att.tiltZ = ux * l;
          },
          E.in2,
        ),
      );
      att.tiltX = att.tiltZ = att.y = 0;
      G.cam.shake(0.45);
      G.bus.emit('piece:meet', { att: att.kind, def: f.attacker === 'hero' ? f.enemy : run.form, side: att.side, sq: f.sq, x: cx, z: cz });
      G.fx?.boardThud?.(cx + ux * 2, cz + uz * 2, 1.6);
      this.tw
        .to(0.3, (e, t) => {
          const w = Math.exp(-5 * t);
          att.sy = 1 - 0.09 * w * Math.cos(t * 13);
          if (def) {
            def.x = dx0 - ux * 8.4 * E.out3(t);
            def.z = dz0 - uz * 8.4 * E.out3(t);
            def.tiltX = -uz * 0.2 * w * Math.sin(t * 9);
            def.tiltZ = ux * 0.2 * w * Math.sin(t * 9);
          }
        })
        .catch(() => {});
      await this.wait(0.28);
      att.sy = 1;
    }
    // B: the fall
    const both = [[hero, hp], ...(foe ? [[foe, ep]] : [])].map(([h, p]) => ({
        h,
        x1: cx + p.x,
        z1: cz + p.z,
        s1: FIGHTER[h.kind] / STATUE[h.kind],
      })),
      DUR = 2.3;
    G.bus.emit('pushin:dive', { dur: DUR });
    await diveIn(this, { room, bodies: both, to: fcam, x: cx, z: cz, dur: DUR });
    G.fx?.enterBurst?.(both.map((o) => ({ x: o.x1, z: o.z1, side: o.h.side, kind: o.h.kind })));
    hero.visible = false;
    if (foe) foe.visible = false;
    G.ui.hide?.(false);
    G.bus.emit('pushin:arrive', { square: sqName(f.sq) });
    // --- the fight, while the game goes on outside
    this.to('fight');
    G.ui.fight(ft);
    ft.start?.();
    this.plyT = PLY;
    this.fightT = 0;
    this.hurt = 0;
    this.support = support;
    this.ticking = false;
    const formLost = ft.on?.((e) => {
      if (e.t === 'hit' && e.dst?.role === 'hero') this.hurt += e.dmg || 0;
      else if (e.t === 'immortal' && e.ent?.role === 'hero') run.lose('immortal');
      else if (e.t === 'shell') {
        run.become('p', 'broken');
        game.heroBecomes('p');
        G.pieces.set.become(hero, 'p');
        G.bus.emit('hero:shell', e);
      } else if (e.t === 'promote' && e.hero) {
        run.become('q', 'promotion');
        game.heroBecomes('q');
        G.pieces.set.become(hero, 'q');
        G.bus.emit('hero:crowned', e);
      } else if (e.t === 'favour' && (!e.n || e.n === 'call')) this.favours.paid(e.id, e.from ?? e.square);
    });
    this.fightNow = ft;
    const res = await this.guard(
      new Promise((r) => {
        this.fightDone = r;
      }),
    );
    this.fightNow = null;
    if (res.form === run.form || !res.form) this.hurt = Math.max(this.hurt, run.hp - res.hp);
    run.hp = res.hp;
    run.pawnHp = res.pawnHp ?? run.pawnHp;
    run.gauge = res.gauge;
    run.habit = res.habit;
    const beat = res.kind && res.win && !f.boss ? res.kind : f.enemy;
    if (typeof formLost === 'function') formLost();
    for (const m of res.marks || []) run.marks[m.glyph || m] = (run.marks[m.glyph || m] || 0) + 1;
    if (!res.win) {
      run.killedBy = f.enemy;
      run.alive = false;
      this.last = { room, ft, hero, foe, f };
      game.endFight({ won: false });
      return 'lost';
    }
    if (f.boss && res.draw) {
      G.ui.fight(null);
      game.endFight({ won: true, draw: true });
      (run.points ||= [])[run.level - 1] = 0.5;
      await drawAgreed(this, { room, ft, hero, foe, f });
      return 'draw';
    } // he held out his hand, and you took it
    const also = (res.also || []).filter((q) => q !== f.sq && game.pieces().some((p) => p.sq === q && p.side === 'b' && p.kind === 'p')); // whoever covered him and fell with him
    const his = foe?.nemesis && giveBack(this);
    if (foe) foe.nemesis = null;
    run.kills.push(beat, ...also.map(() => 'p'));
    G.bus.emit('fight:won', { enemy: beat, sq: f.sq, boss: f.boss, time: this.fightT, hurt: this.hurt });
    // --- what do you take?
    let become = null;
    if (!f.boss) {
      this.doubt = this.warned(rec);
      if (run.practice?.what === 'fight') {
        G.ui.fight(null);
        const out = game.endFight({ won: true, become: null, also });
        await this.pushOut(room, ft, hero, foe, f, out, also);
        return null;
      }
      this.to('reward');
      G.ui.fight(null);
      if (his) {
        this.yours(his);
        await this.wait(1.7);
      }
      const rng = run.rng.fork('reward' + run.fights),
        last = run.form === 'p' && f.sq >> 3 === 7,
        her = beat === 'q',
        can = beat !== 'p' && !her && beat !== run.form && !last ? { kind: beat, ...game.worth(beat) } : null,
        miss = run.maxHp - run.hp,
        rest = miss >= 5 ? Math.min(REST, miss) : 0;
      let powers = offer(run, rng, 3, { his: foe?.carry, kind: beat });
      const others =
        f.attacker === 'hero' ? offer(run, run.rng.fork('others' + run.fights), 3, { kind: beat, not: powers.map((p) => p.id) }) : null; // whoever struck first has the initiative: three others, if you like
      const pick = await this.choose(
        {
          enemy: { kind: beat },
          become: can,
          powers,
          others,
          rest,
          last,
          ...(her && !last ? { title: 'Take two with you', sub: 'Only a pawn that reaches the last row becomes a queen' } : {}),
        },
        can && !can.never && run.form !== 'q' && (run.form === 'p' || game.worth(beat).better || !run.formsUsed.includes(beat))
          ? { become: true }
          : undefined,
      );
      if (pick.turned) powers = others;
      if (pick.become) become = can.kind;
      if (pick.power) run.gain(pick.power);
      if (her || (pick.become && run.has('underpromotion'))) await this.named();
      if (her) {
        const more = await this.choose({
          enemy: { kind: beat },
          become: null,
          powers: powers.filter((p) => p.id !== pick.power),
          rest: pick.rest ? 0 : rest,
          title: 'And another one',
        });
        if (more.power) run.gain(more.power);
        pick.rest ||= more.rest;
      } // nobody takes a queen's place: she leaves two behind
      if (pick.become && run.has('underpromotion')) {
        const p2 = await this.choose({ enemy: { kind: beat }, become: null, powers, form: beat });
        if (p2.power) run.gain(p2.power);
      }
      run.heal(6);
      if (pick.rest) {
        run.heal(rest);
        G.bus.emit('run:rest', { n: rest });
      }
      await this.named();
    } else G.ui.fight(null);
    if (become) await this.becoming(ft, become);
    const out = game.endFight({ won: true, become, also });
    if (!out.levelWon && run.has('intermezzo') && this.fightT < 20 && f.attacker === 'hero' && game.turn === 'b' && game.pass())
      this.again = true;
    if (become) run.become(become, 'taken');
    else if (!f.boss) run.stay(); // the further a pawn comes, the more he is worth
    if (out.levelWon) {
      (run.points ||= [])[run.level - 1] = 1;
      await kingFalls(this, { room, ft, hero, foe, f });
      this.back = his || null;
      return 'won';
    }
    await this.pushOut(room, ft, hero, foe, f, out, also);
    await this.lightAgain();
    await this.withdraw();
    return null;
  }
  /** what is left of the one he has beaten closes about him (S3: actors/become.js). Any button hurries it */
  async becoming(ft, kind) {
    if (!ft.become) return;
    this.G.ui.hide?.(true);
    this.cine = true;
    try {
      await this.guard(ft.become(kind, () => this.fast));
    } finally {
      this.cine = false;
    }
  }
  /** the move that led into this fight, if the annotator had put a question mark behind it */
  warned(rec) {
    const L = this.game.score,
      i = L.indexOf(
        rec.side === 'w'
          ? L.findLast((m) => m.by === 'hero')
          : L.slice(
              0,
              L.findLastIndex((m) => m.san === rec.san && m.side === 'b'),
            ).at(-1),
      ),
      m = L[i];
    return m?.by === 'hero' && /^\?/.test((m.mark || '').split('>').pop()) ? m : null;
  }
  /** You have won what he had warned you about: he strikes the sign out and writes another one beside it */
  async withdraw() {
    const { G, run } = this,
      m = this.doubt;
    this.doubt = null;
    if (!m) return;
    const old = m.mark,
      now = this.hurt < 1 ? '!' : '!?';
    m.mark = old + '>' + now;
    const t = this.game.tape.findLast((x) => x.m === old);
    if (t) t.m = m.mark;
    run.marks[old] = Math.max(0, (run.marks[old] || 0) - 1);
    run.marks[now] = (run.marks[now] || 0) + 1;
    const h = G.pieces.hero;
    G.ui.mark?.(m.mark, now === '!' ? MARKS['!'] : 'Interesting', { x: h.x, y: 34, z: h.z });
    G.bus.emit('board:remark', { from: old, to: now, san: m.san });
    G.ui.hud?.sheet?.();
  }

  async pushOut(room, ft, hero, foe, f, out, also = []) {
    const { G, run, game } = this,
      cx = sqX(f.sq),
      cz = sqZ(f.sq);
    this.to('pushout');
    G.ui.hide?.(true);
    G.ui.board(null);
    G.bus.emit('pushout:start', {});
    if (this.rooms && !f.boss)
      try {
        this.rooms[f.sq] = room.memory?.({ remains: ft.remains?.() || [] });
      } catch (e) {
        console.error('memory:', e);
      }
    await this.guard(ft.harden?.());
    const hs = ft.state?.hero || { x: 0, z: 0 };
    const s0 = FIGHTER[run.form] / STATUE[run.form]; // the lathe: he spins, and out of the spin comes the piece
    if (hero.kind !== run.form) G.pieces.set.become(hero, run.form);
    ft.hideHero?.();
    Object.assign(hero, {
      x: cx + hs.x,
      z: cz + hs.z,
      y: 0,
      s: s0,
      visible: true,
      tiltX: 0,
      tiltZ: 0,
      dissolve: 0,
      glow: 0.6,
      glowColor: 'ours',
      ry: 0,
    });
    G.pieces.map.set(f.sq, hero);
    hero.sq = f.sq;
    this.tw
      .to(
        0.8,
        (e, t) => {
          hero.ry = 7 * (1 - e);
          hero.sy = 1 + 0.1 * Math.exp(-5 * t) * Math.sin(t * 16);
        },
        E.out3,
      )
      .then(() => {
        hero.ry = 0;
        hero.sy = 1;
      })
      .catch(() => {
        hero.ry = 0;
        hero.sy = 1;
      });
    also.forEach((q, i) => {
      const h = G.pieces.at(q);
      if (h)
        this.tw
          .wait(1.65 + i * 0.25)
          .then(() => {
            if (G.pieces.at(q) !== h) return;
            G.pieces.map.delete(q);
            const d = Math.hypot(h.x - cx, h.z - cz) || 1;
            G.pieces.fall(h, (h.x - cx) / d, (h.z - cz) / d);
          })
          .catch(() => {});
    });
    const mw = this.meanwhile;
    this.meanwhile = null;
    await mw?.back();
    const seen = mw?.play();
    seen?.catch(() => {});
    this.writeSheet();
    await pullOut(this, {
      room,
      view: G.board.view,
      swing: (cx > 0 ? -1 : 1) * 0.3,
      bodies: [{ h: hero, x: hero.x, z: hero.z, x1: cx, z1: cz, s: s0, glow: 0.6 }],
    });
    G.bus.emit('piece:land', { kind: hero.kind, side: 'w', sq: f.sq, x: cx, z: cz, pace: 1, weight: 1 });
    ft.dispose?.();
    room.dispose();
    this.ft = this.room = null;
    if (foe) G.pieces.toSide(foe);
    G.view.setMode('board');
    if (seen) {
      G.cam.set(G.board.view, 0.6);
      await this.guard(seen);
    }
    if (out.promoted) await crowned(this, hero);
    G.pieces.settle(game);
    this.mend();
    G.view.setMode('board');
    G.cam.set(G.board.view, 0.6);
    G.cam.parallax = 1;
    G.ui.hide?.(false);
    G.bus.emit('pushout:done', {});
    mw?.tell();
    this.fought = true;
  }

  /** The next pairing is drawn as soon as a game is over: who sits there, how strong he is, which game it is. It is written down, and it comes true (play, level) */
  async draw(mode) {
    const { G } = this;
    if (!SAVED.includes(mode)) return null;
    try {
      const t = G.settings.get('nemesis'),
        r = createRun(G, { mode });
      r.thief = t ? structuredClone(t) : null;
      r.studied = reader(G, r);
      pair(G, r, 1);
      const lv = await pickLevel(1, r.rng.fork('level1'), {
          want: t && t.kind !== 'k' ? t.kind : null,
          great: { seen: G.settings.get('greats') || [] },
        }),
        n = {
          mode,
          seed: r.seed,
          lv,
          rating: r.rating?.his || null,
          manner: lv.great ? null : manners(r)[1],
          great: lv.great ? { id: lv.great.id, name: lv.great.name, who: lv.great.who, where: lv.great.where } : null,
          opening: lv.opening,
          thief: t?.kind || null,
        };
      G.settings.set('next', structuredClone(n));
      return (G.run && (G.run.next = n)) || n;
    } catch (e) {
      console.error('draw:', e);
      return null;
    }
  }
  async lost() {
    const { G, run } = this;
    (run.points ||= [])[run.level - 1] = 0;
    this.to('gameover');
    if (SAVED.includes(run.mode)) G.settings.set('adjourned', null);
    G.ui.fight(null);
    G.ui.board(null);
    rate(G, run, 0);
    const robbed = SAVED.includes(run.mode) ? rob(G, run) : null;
    G.bus.emit('run:lost', { by: run.killedBy, level: run.level, robbed });
    if (SAVED.includes(run.mode)) study(G, run);
    const sum = this.summary(),
      next = this.draw(run.mode);
    await taken(this);
    sum.next = await next;
    G.ui.hide?.(false);
    without(this);
    const choice = await this.guard(G.ui.gameOver(sum));
    this.cleanUp();
    return choice;
  }
  async wonRun() {
    const { G, run } = this;
    run.won = true;
    this.to('victory');
    if (SAVED.includes(run.mode)) G.settings.set('adjourned', null);
    G.world.setMood?.('won', 3.5);
    G.ui.board(null);
    G.bus.emit('run:won', {});
    if (SAVED.includes(run.mode)) study(G, run);
    const next = this.draw(run.mode);
    await finale(this);
    const page = G.ui.victory({ ...this.summary(), next: await next }),
      choice = await (run.demo ? this.answered(page, 13, 'menu') : this.guard(page));
    this.cleanUp();
    await this.box(closeBox);
    this.shown = null;
    if (SAVED.includes(run.mode)) G.settings.set('boxed', choice !== 'again');
    return choice;
  }
  /** the first and the last picture (box.js) */
  async box(fn) {
    const { G } = this,
      look = G.view.look;
    this.to('box');
    this.cine = true;
    G.ui.hide?.(true);
    try {
      await fn(this);
    } finally {
      this.cine = this.boxSoon = false;
      G.cam.parallax = 1;
      G.ui.hide?.(false);
      if (this.dead) look.fade = 0;
      else
        this.tw
          .to(
            1.4,
            (e) => {
              look.fade = 1 - e;
            },
            undefined,
            { delay: 0.15 },
          )
          .catch(() => {
            look.fade = 0;
          });
    }
  }
  summary() {
    const { run, game, lv } = this;
    return {
      level: run.level,
      won: run.won,
      killedBy: run.killedBy,
      crowned: run.killedBy === 'p' && this.last?.ft?.sim?.foe?.kind === 'q',
      kills: run.kills,
      moves: run.san,
      powers: run.list(),
      marks: run.marks,
      points: run.points || [],
      time: (performance.now() - run.t0) / 1000,
      fights: run.fights,
      fen: game.fen(),
      opening: lv?.opening,
      url: lv?.game,
      mode: run.mode,
      seed: run.seed,
      rating: run.rating && { ...run.rating, total: run.total || 0 },
      robbed: run.robbed || null,
    };
  }

  cleanUp() {
    const { G } = this;
    this.fightNow = null;
    this.cine = this.boxSoon = false;
    noBox(G);
    this.cloth(0, 0);
    this.last = this.fallen = this.rooms = null;
    this.ft?.dispose?.();
    this.room?.dispose();
    this.ft = this.room = null;
    G.voices?.hush();
    for (const r of G.view.scene.children.filter((c) => c.userData.room)) r.removeFromParent();
    G.board.cancel();
    G.ui.hide?.(false);
    G.ui.fight(null);
    G.ui.board(null);
    G.time.clear();
    G.time.paused = false;
    G.overlay.setKing(null);
    G.overlay.setLast(null, null);
    this.shown = null;
    G.view.setMode('board');
  }

  // --- every frame ----------------------------------------------------------------------------------------------------
  update(dt, rdt) {
    const { G } = this; // cinematics can be hurried along with any button
    const cine = this.cine || ['pushin', 'pushout', 'intro', 'rewind'].includes(this.name);
    if (cine && G.input.any && !G.time.paused && !this.run?.demo) {
      this.fast = true;
      G.ui.skip?.();
    }
    if (!cine) this.fast = false;
    // his answer (and what ours do for you): a press lets the piece go twice as fast. Not his thinking, not the first one in a level, never when it is "Check" (show)
    if (G.input.any && !G.time.paused && !this.run?.demo) {
      if (this.quick === 'may') this.quick = 'yes';
      else if (!this.quick && this.name === 'enemy') this.quick = 'asked';
    }
    if (this.known === false && this.name === 'look' && !G.time.paused && G.input.pressed('confirm')) this.known = true; // "I know it" (lookWell; asked here, because after an await the picture is over and nothing is "pressed" any more)
    const hurry = this.quick === 'yes',
      q = this.fast ? 3.2 : hurry ? 2.2 : 1;
    G.cam.speed = q;
    G.pieces.tempo = hurry ? 2.2 : this.fast && this.name === 'rewind' ? q : 1; // (the hours that run backwards, too: once they are beautiful, on the third evening one key is enough)
    this.tw.update(dt * q, rdt * q);
    if (this.clothK > 0 && G.view.hero) {
      const m = G.view.modeT,
        h = G.pieces.hero,
        H = this.ft?.sim?.hero,
        o = this.ft && m > 0.5 && !h?.visible;
      G.view.hero.set(
        o ? sqX(this.at) + (H?.x || 0) : h?.x || 0,
        o ? sqZ(this.at) + (H?.z || 0) : h?.z || 0,
        Math.exp(lerp(Math.log(30), Math.log(4.4), m)),
        0.9,
      );
    }
    G.voices?.update(rdt);
    if (!G.time.paused) G.voices?.tick(rdt, this.name);
    if (
      G.input.pressed('pause') &&
      G.ui &&
      !G.ui.asking?.() &&
      !((G.board?.hand || G.board?.carry?.on || G.board?.chalk?.pen) && !G.time.paused)
    )
      this.pause(!G.time.paused); // (Esc first lets go of whom you hold by the hand, and in a small question it means: no)
    if (this.clk && !G.time.paused) {
      if (['board', 'enemy', 'fight', 'reward'].includes(this.name)) this.clk[this.clkA || 0] += rdt;
      G.world.clock?.set(this.clk, this.clkA || 0);
    }
    const ft = this.fightNow;
    if (G.time.paused) return;
    if (!ft) {
      if (this.name === 'reward' || (this.name === 'pushout' && this.ft?.view?.lathe)) this.ft?.update(dt, null, rdt);
      return;
    } // he stands there and breathes while you choose
    ft.update(dt, this.controls(), rdt); // (the room: world.update does that)
    if (ft.result) {
      const r = ft.result;
      this.fightNow = null;
      this.fightDone(r);
      return;
    }
    this.fightT += dt;
    if (this.run.has('adjourn') && this.fightT < 30) return;
    this.plyT -= dt;
    if (this.plyT <= 0 && !this.ticking) {
      this.plyT = PLY;
      this.tick(ft);
    }
  }
  controls() {
    const { input } = this.G,
      i = this.ci || (this.ci = {});
    i.mx = input.move.x;
    i.mz = -input.move.y;
    const on = (a) => input.down(a) || input.pressed(a); // (a tap shorter than one picture counts too)
    i.light = on('strike');
    i.heavy = on('special');
    i.dash = on('dash');
    i.call = on('army');
    i.ult = on('brilliant');
    i.listen = input.down('listen');
    i.device = input.device;
    i.mouse = input.mouse;
    i.ax = input.aimStick.x;
    i.az = -input.aimStick.y;
    i.aiming = input.aimStick.active;
    return i;
  }
  async tick(ft) {
    // one half-move of the game outside
    this.ticking = true;
    const { G, game, run } = this;
    try {
      const key = () => {
          const s = game.support();
          return s.ours.map((x) => x.from) + '|' + s.theirs.map((x) => x.from);
        },
        before = key();
      const rec = await game.armyTick(() => this.fightNow === ft);
      if (!rec || rec.pass || this.fightNow !== ft) return;
      run.san.push(rec.san);
      this.scribe(rec);
      G.bus.emit('board:move', { ...rec, during: 'fight', matters: !!(rec.capture || rec.check || key() !== before) });
      this.sent(rec);
      this.favours.fallen(rec);
      const job = G.pieces.move(rec, { pace: 1.8 });
      this.meanwhile?.add(rec, job);
      await job;
      if (this.fightNow === ft) {
        ft.setSupport?.(this.support(game.support()));
        ft.setFavours?.(this.favours.list(game.fight.sq));
      }
    } catch (e) {
      if (e !== CANCEL) console.error(e);
    } finally {
      this.ticking = false;
    }
  }
}
