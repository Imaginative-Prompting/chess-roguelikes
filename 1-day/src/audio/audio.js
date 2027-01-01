// What the game sounds like: every event of the game -> sounds, music, room. The engine only knows how to play, S2's fight.js knows the blows.
//   G.audio = the engine + music + voice(name, {pos, vol, prio, who, far, onend})   Nobody has to call anything: it all hangs on the bus.
import { createEngine } from './engine.js';
import { createMusic } from './music.js';
import { createFightAudio } from './fight.js';
import { createPlaces } from './places.js';

const HALL = [null, 'ruin', 'battle', 'palace'],
  SCENE = { table: [0.16], ruin: [0.2], battle: [0.22], palace: [0.16] };
const FIGHTS = [null, ['fight1a', 'fight1b'], ['fight2a', 'fight2b'], ['fight3a', 'fight3b']],
  BOSS = [null, 'king1', 'king2', 'final'];
const BOARD = 0.95,
  BEGIN = [0, 0, 8, 0],
  SMALL = 1 / 13; // metres on the board -> how far away it sounds

export async function createAudio(G) {
  const A = await createEngine(G);
  if (!A) return null;
  const { bus } = G,
    { ctx } = A,
    M = (A.music = createMusic(A)),
    PL = (A.places = createPlaces(G, A)),
    F = createFightAudio(G, A);
  const at = (e, o = {}) => ({ x: (e.x || 0) * SMALL, z: (e.z || 0) * SMALL, ...o }),
    UI = (o = {}) => ({ bus: 'ui', send: 0, spread: 0.03, ...o });
  // THE WAY (board/way.js): a row of coins on the board, one small sound for each of them, up the scale; dark where somebody has to be fought; the last one is his square. No way at all: two dull knocks on the wood
  let wayK = '';
  const studs = (w) => {
    const k = w ? w.never || w.stops.map((x) => x.sq).join(' ') : '';
    if (k === wayK) return;
    wayK = k;
    if (!w) return;
    if (w.never) {
      for (const d of [0.02, 0.15]) A.play('place', UI({ vol: 0.28, rate: 0.78, delay: d }));
      return;
    }
    w.stops.forEach((x, i) => {
      const last = i === w.stops.length - 1,
        red = x.fight && !last,
        delay = 0.03 + 0.055 * i;
      A.play('ting', UI({ vol: red ? 0.18 : 0.26, rate: red ? 0.62 : 0.9 + 0.045 * i, delay, spread: 0.01 }));
      A.tone(last ? 185 : x.queen ? 1108.7 : [370, 415.3, 466.2, 554.4, 622.3, 740, 830.6, 932.3][Math.min(7, i)] * (red ? 0.5 : 1), {
        vol: last ? 0.06 : 0.03,
        time: last ? 0.8 : 0.26,
        type: 'triangle',
        send: 0.35,
        bus: 'ui',
        delay,
      });
    });
  };
  let level = 1,
    state = 'title',
    nFight = 0,
    deck = null,
    square = null,
    boss = false,
    checks = 0,
    blind = false,
    creak = null,
    hinge = null,
    propT = 0,
    propN = 0;
  const due = [],
    ticks = [],
    later = (t, f) => due.push({ t, f }); // in the time of the game: slow motion makes it later

  // --- the air of a place -------------------------------------------------------------------------------------------------
  const air = {},
    airP = fetch(new URL('../../assets/audio/amb.json', import.meta.url))
      .then((r) => r.json())
      .catch(() => ({}));
  let airNow = null,
    airWant = null;
  A.room = async (k) => {
    A.setRoom(k);
    if (k === 'boss') k = HALL[level];
    if (airWant === k) return;
    airWant = k;
    const L = (await airP)[k];
    if (!L) return;
    try {
      air[k] ||= A.fetchBuf(`amb-${k}.mp3`);
      const b = await air[k];
      if (airWant !== k) return;
      while (!A.live()) {
        await new Promise((r) => setTimeout(r, 200));
        if (airWant !== k) return;
      }
      airNow?.stop(1.6);
      airNow = A.buffer(b, 0.5, L, { bus: 'amb', send: 0, vol: SCENE[k][0], fade: 1.2 }, true);
    } catch (e) {
      console.warn('air', k, e.message);
    }
  };

  // the room we fall into: its own echo and its own air, or those of the level
  const arrive = () => {
    const r = G.flow?.ft?.room,
      e = PL.echo(r, level);
    if (boss || !PL.has(r)) A.room(boss ? 'boss' : HALL[level]);
    else {
      still(1.6);
      if (level === 1) A.room(HALL[1]).then(() => airNow?.vol?.(0.07, 0.6));
    }
    if (e) A.setRoom(e);
    PL.enter(r, { level, boss, blind });
  };
  const still = (sec) => {
    airWant = null;
    airNow?.stop(sec);
    airNow = null;
  };

  // --- voices: one line at a time for everybody who speaks, the music steps back a little ---------------------------------------
  const lines = new Map(),
    speaking = new Map();
  const line = (n) => {
    if (!lines.has(n)) {
      if (lines.size > 60) lines.delete(lines.keys().next().value);
      lines.set(
        n,
        fetch(new URL(`../../assets/voices/${n}.mp3`, import.meta.url))
          .then((r) => {
            if (!r.ok) throw Error('no line ' + n);
            return r.arrayBuffer();
          })
          .then((b) => ctx.decodeAudioData(b))
          .catch((e) => {
            lines.delete(n);
            console.warn('voice', e.message);
            return null;
          }),
      );
    }
    return lines.get(n);
  };
  // where something in the world is as seen from the camera: right / away, in the metres of a room
  function seen(p) {
    const c = G.view?.camera;
    if (!c || !p) return {};
    const e = c.matrixWorldInverse.elements,
      x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12],
      z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14],
      d = Math.hypot(x, z) || 1;
    return { x: (x / d) * 9, z: (z / d) * Math.min(9, 2 + d * 0.05) };
  }
  A.preload = (names) => names.forEach(line);
  A.voice = (name, { pos = null, vol = 1, prio = 0, who = name.split('_')[0], far = false, onend } = {}) => {
    const h = {
        name,
        prio,
        done: false,
        dur: 0,
        stop(f = 0.12) {
          if (h.done) return;
          h.done = true;
          h.s?.stop(f);
          end();
        },
      },
      end = () => {
        if (speaking.get(who) === h) speaking.delete(who);
        if (!speaking.size) voiceDuck(false);
        onend?.();
      };
    const old = speaking.get(who);
    if (old) {
      if (old.prio > prio) {
        onend?.();
        return null;
      }
      old.stop();
    }
    speaking.set(who, h);
    line(name).then((b) => {
      if (h.done) return;
      if (!b || !A.live()) {
        h.done = true;
        end();
        return;
      }
      h.dur = b.duration;
      if (G.settings.get('voice') > 0) voiceDuck(true);
      /* (whoever has turned them off: nothing makes way for what nobody hears) */ h.s = A.buffer(
        b,
        0,
        b.duration,
        { bus: 'voice', vol, send: far ? 0.5 : who === 'a' ? 0.05 : 0.2, lp: far ? 2600 : 0, ...(pos ? seen(pos) : {}) },
        false,
      );
      setTimeout(
        () => {
          if (!h.done) {
            h.done = true;
            end();
          }
        },
        b.duration * 1000 + 60,
      );
    });
    return h;
  };
  A.speaking = (who) => (who ? speaking.has(who) : speaking.size > 0);
  A.hush = (f = 0.2) => {
    for (const h of [...speaking.values()]) h.stop(f);
  };
  const voiceDuck = (on) => {
    M.level(on ? level0 * 0.7 : level0, on ? 0.25 : 1.1);
    A.window(on ? (blind ? 4 : 10) : 0);
  };
  let level0 = 1;
  const strength = (v, s) => {
    level0 = v;
    M.level(v, s);
  };

  // --- music ------------------------------------------------------------------------------------------------------------------
  const boardMusic = (o = {}) => M.play('board' + level, { pos: 'on', fade: 2.4, vol: BOARD, ...o });
  const S = {
    title() {
      A.room('table');
      M.play('title', { fade: 0.5, vol: 1.6 });
    },
    menu() {
      A.room('table');
      A.deep(false);
      strength(1);
      M.play('title', { pos: 'on', fade: 2, vol: 1.6 });
    },
    // the box all this comes out of: silence, a latch, a hinge. And in the end the music goes, the lid comes down, and there is nothing at all
    box(was) {
      if (was !== 'victory') {
        M.stop(1.3);
        still(1.1);
      }
    },
    intro() {
      A.room('table');
    },
    board() {
      A.room('table');
      boardMusic();
      M.cur?.dark(20000, 1.2);
    },
    enemy() {},
    reward() {
      boardMusic({ fade: 3, vol: BOARD * 0.7, dark: 900 });
    },
    pushout() {
      if (boss) return;
      boardMusic({ dark: 900 });
      M.cur?.vol(BOARD, 2);
      M.cur?.dark(20000, 3);
    },
    gameover() {
      A.lowLife(false);
      A.deep(false);
    },
    victory() {
      A.lowLife(false);
      A.deep(false);
    },
  };

  // --- the bus ------------------------------------------------------------------------------------------------------------------
  let calm = [],
    fresh = false,
    calledAt = -1e9,
    drew = 0,
    drewAt = null;
  const place = (sq) => ({ x: ((sq & 7) - 3.5) * 30, z: (3.5 - (sq >> 3)) * 30 }),
    refuse = (o, big) => {
      [0, 0.09, 0.18].forEach((d, i) => A.play('pwood', { ...o, vol: 0.5 - 0.1 * i, rate: 1.05 - 0.25 * big - 0.06 * i, delay: d }));
      A.tone(138.6, { ...o, vol: 0.12, time: 0.4, type: 'triangle', send: 0.2 });
    };
  const H = {
    state({ to }) {
      const was = state;
      state = to;
      if (to !== 'box') {
        hinge?.stop(0.25);
        hinge = null;
      }
      S[to]?.(was);
      if (to !== 'fight') {
        A.lowLife(false);
        A.stop?.(false);
      }
    },
    'box:open'() {
      M.stop(0.4);
      still(0.4);
      hinge = A.play('boxopen', { bus: 'sfx', send: 0.05 });
    },
    // the pieces are being set up (ui/setting.js): eight squares, one small knock for each. In the open box nobody waits in silence: the room comes back, and through the wall the evening begins
    'ui:setting'({ on, step }) {
      if (step) {
        A.play('place', UI({ vol: step === 7 ? 0.36 : 0.2, rate: 0.94 + 0.03 * step }));
        A.tone([277.2, 311.1, 370, 415.3, 466.2, 554.4, 740][step - 1] || 740, {
          vol: step === 7 ? 0.05 : 0.028,
          time: step === 7 ? 1.1 : 0.45,
          type: 'triangle',
          send: 0.4,
          bus: 'ui',
        });
        return;
      }
      if (on && state === 'box') {
        A.room('table');
        M.play('title', { fade: 1.8, vol: 1.8, dark: 1500 })
          .then((d) => d?.dark(20000, 6))
          .catch(() => {});
      }
    },
    'box:close'({ dur = 6 }) {
      A.hush?.(0.6);
      M.stop(dur * 0.85);
      still(dur * 0.8);
      hinge = A.play('boxclose', { bus: 'sfx', send: 0.05 });
    },
    'box:shut'() {
      hinge?.stop(0.05);
      hinge = null;
      M.stop(0.1);
      still(0.1);
      A.play('boxshut', { bus: 'sfx', send: 0.03 });
    },
    'title:leave'() {
      A.wake();
      A.play('press', UI({ vol: 0.7 }));
      A.play('land', { vol: 0.4, delay: 0.05 });
    },
    'run:blind'({ on }) {
      blind = !!on;
      A.hrtf(blind);
      strength(blind ? 0.45 : 1);
    },
    'run:start'(e) {
      nFight = 0;
      blind = e.mode === 'blindfold' || !!G.run?.blindfold;
      A.hrtf(blind);
      strength(blind ? 0.45 : 1);
      for (const k in M.places) if (k !== 'title') delete M.places[k];
    },
    'level:start'({ n }) {
      level = n;
      checks = 0;
      for (const s of ticks.splice(0)) s?.stop?.(0.05);
      M.unwind();
      M.play('board' + n, { pos: BEGIN[n], fade: 1.5, vol: BOARD });
      M.load(FIGHTS[n][nFight % 2]);
      setTimeout(() => {
        M.load(FIGHTS[n][(nFight + 1) % 2]);
        M.load(BOSS[n]);
        const h = HALL[n];
        if (A.fetchBuf && !air[h]) {
          air[h] = A.fetchBuf(`amb-${h}.mp3`);
          air[h].catch(() => {
            delete air[h];
          });
        }
      }, 6000);
    },
    rewind({ n }) {
      level = n;
      M.rewind(4.4);
      for (let i = 0, t = 0; t < 4.1; i++) {
        ticks.push(A.play('tick', { vol: 0.5, delay: t, spread: 0.02 }));
        t += 0.34 * (1 - Math.sin((Math.PI * t) / 4.4) * 0.8);
      }
      ticks.push(A.play('slide', { vol: 0.5, rate: 0.8 }), A.play('slide', { vol: 0.5, rate: 0.7, delay: 2 }));
    },
    'clock:press'() {
      if (state !== 'fight') A.play('press', { x: 9, z: 0, vol: 0.5 });
    },
    // pieces are stone, the board is wood, and both are huge
    'piece:lift'(e) {
      if (state === 'fight') return;
      const big = e.kind === 'p' ? 0 : 'nb'.includes(e.kind) ? 0.5 : 1;
      A.play('slide', at(e, { vol: 0.2 + 0.14 * big, rate: (1.25 - 0.3 * big) * Math.min(1.4, e.pace || 1), send: 0.12 }));
    },
    'piece:land'(e) {
      const w = e.weight || 0.8;
      if (state === 'fight') {
        const s = square || { x: 0, z: 0 },
          dx = e.x - s.x,
          dz = e.z - s.z,
          L = Math.hypot(dx, dz) || 1;
        const far = Math.min(1, L / 240),
          o = { x: (dx / L) * 9, z: (dz / L) * 9 };
        A.play('statuefar', { ...o, vol: (1.05 + 0.5 * w) * (1 - 0.35 * far), rate: 1.25 - 0.3 * w, send: 0.35 });
        A.play('land', { ...o, lp: 420, vol: (0.55 + 0.4 * w) * (1 - 0.35 * far), rate: 0.8 - 0.14 * w, send: 0.3 });
        return;
      } // the game goes on outside: you hear where
      if (e.rewind) {
        A.play('place', at(e, { vol: 0.35 }));
        return;
      }
      if (e.fallen) {
        if (w < 1) A.play('lie', at(e, { vol: 0.75, rate: { p: 1.2, n: 1, b: 0.96, r: 0.9, q: 0.84 }[e.kind] || 1, spread: 0.05 }));
        return;
      }
      A.play('place', at(e, { vol: 0.8, rate: 1.25 - 0.4 * w }));
      A.play('land', at(e, { vol: 0.3 + 0.42 * w, rate: 1.3 - 0.4 * w }));
      if (e.capture) {
        A.play('heavy', at(e, { vol: 0.5 }));
        A.thump(3, at(e));
      }
    },
    // two others fight it out on their square: steel, as you hear it through a floor. Three blows, the last one ends it (and over your head, when you are in a room yourself)
    'board:clash'(e) {
      const inside = state === 'fight',
        big = 'rqk'.includes(e.kind) || 'rqk'.includes(e.victim) ? 1 : 'nb'.includes(e.kind) ? 0.5 : 0,
        r = (inside ? 0.62 : 0.86) - 0.1 * big;
      let o = at(e);
      if (inside) {
        const s = square || { x: 0, z: 0 },
          dx = e.x - s.x,
          dz = e.z - s.z,
          L = Math.hypot(dx, dz) || 1;
        o = { x: (dx / L) * 11, z: (dz / L) * 11 };
      }
      const lp = inside ? 760 : 1500,
        v = inside ? 1.05 : 0.8;
      A.play(e.n % 2 ? 'block' : 'parry', { ...o, lp: lp * 1.5, rate: r * (e.n % 2 ? 0.8 : 0.94), vol: v * 0.75, send: 0.3 });
      A.play('hit', { ...o, lp, rate: r * 0.85, vol: v * 0.6 });
      if (e.last) {
        A.play('heavy', { ...o, lp, rate: r, vol: v });
        A.play('splinters', { ...o, lp: lp * 2, rate: r, vol: v * 0.5, delay: 0.02 });
        A.thump(3, { ...o, vol: v * 0.8 });
      } else A.thump(1, { ...o, vol: v * 0.9 });
    },
    // a beaten piece comes down on its feet beside the board, among those who were there before it: one hard knock of wood, and it rocks twice until it stands
    'piece:aside'(e) {
      if (state === 'fight') return;
      const r = { p: 1.2, n: 1, b: 0.98, r: 0.86, q: 0.84 }[e.kind] || 1,
        q = Math.min(1, e.pace || 1),
        v = 0.55 + 0.45 * q;
      A.play('place', at(e, { vol: 0.95 * v, rate: 0.84 * r }));
      A.play('tock', at(e, { vol: 0.8 * v, rate: 0.6 * r, delay: 0.004 }));
      [
        [0.12, 0.3, 1.22],
        [0.28, 0.15, 1.34],
      ].forEach(([d, w, k]) => A.play('place', at(e, { vol: w * v, rate: k * r, delay: d * q })));
    },
    'piece:fall'(e) {
      A.play('fall', at(e, { vol: 0.75 }));
    },
    'piece:promote'({ side }) {
      if (side === 'b') {
        A.play('groan', { vol: 0.5 });
        A.play('horn', { vol: 0.5, rate: 0.75 });
      } else A.play('brilliant', { vol: 0.8 });
      A.duck(0.6, 1.2);
    },
    'piece:crown'(e) {
      A.play('crownup', at(e, e.side === 'b' ? { vol: 0.7, rate: 0.75, lp: 1800 } : { vol: 0.9 }));
      A.duck(0.4, 1);
    },
    // the two of them turn back into wood where they stand (0.55 s), grow, and then he hops off: the heaviest thing on this table goes down, and the wave runs over it
    'king:wood'() {
      creak = A.play('creaklet', { vol: 1.2, rate: 0.9, delay: 0.05, spread: 0, send: 0.35 });
      A.play('settle', { vol: 1.2, rate: 0.8, delay: 0.4, send: 0.4 });
      A.play('place', { vol: 0.35, rate: 0.7, delay: 0.5 });
      [185, 277.2, 370].forEach((f, i) => A.tone(f, { vol: 0.07, time: 1.6, attack: 0.2, send: 0.7, delay: 0.08 * i }));
    },
    'king:fallen'(e) {
      creak?.stop(0.05);
      A.play('fallen', at(e, { spread: 0, send: 0.35 }));
      A.thump(4, at(e));
      setTimeout(() => {
        if (state === 'pushout' || state === 'victory') M.play('win', { pos: e.n < 3 ? 28 : 24, fade: 0.03, vol: 2.1 });
      }, 420);
    },
    // half a point each: nobody falls, both kings stand in the middle, and the music is glad, but quietly
    'level:drawn'() {
      M.play('win', { pos: 28, fade: 1.6, vol: 1.15 });
      [185, 277.2, 370, 466.2, 554.4].forEach((f, i) =>
        A.tone(f, { vol: 0.09 - 0.008 * i, time: 3, attack: 0.04, type: f < 300 ? 'triangle' : 'sine', send: 0.7, delay: 0.09 * i }),
      );
    },
    'hero:taken'(e) {
      A.play('lie', at(e, { rate: 1.1 }));
      A.play('bell', { vol: 0.45, rate: 0.5, delay: 0.35 });
    },
    'hero:step-out'(e) {
      A.play('armor', at(e, { vol: 0.6, rate: 1.15 }));
      A.play('become', { vol: 0.55, rate: 1.2 });
      A.play('place', at(e, { delay: 0.3 }));
    },
    actor(e) {
      if (e.t === 'kingDown') {
        creak?.stop(0.04);
        A.play('fallen', { x: e.x, z: e.z, spread: 0 });
        A.thump(4, { x: e.x, z: e.z });
        A.play('crownroll', { x: e.x + e.dx * e.len * 0.4, z: e.z + e.dz * e.len * 0.4, vol: 0.9, delay: 0.1 });
      } // (and now it is quiet, until somebody stands on him: 'peak' in fight.js)
      else if (e.t === 'note')
        WRITE[e.way]?.(
          (k = 0, o = {}) => ({
            x: e.x - (square?.x || 0) + k * Math.min(5, 0.4 * (e.text?.length || 5)),
            z: e.z - (square?.z || 0),
            send: 0.3,
            ...o,
          }),
          e.wait || 0,
          e.dur || 0.5,
        );
      else if (e.t === 'notePlant') {
        const o = { x: e.x - (square?.x || 0), z: e.z - (square?.z || 0) };
        A.play('plant', { ...o, vol: 0.9, send: 0.3 });
        A.thump(1, { ...o, vol: 0.7 });
      } else if (e.t === 'gemOut') {
        A.play('gem', { vol: 1 });
        A.tone(1108.7 * [1, 1.122, 1.335, 1.498][e.left & 3], { vol: 0.12, time: 0.7 });
      } else if (e.t === 'throneBreaks') {
        A.play('crash', e);
        A.play('column', { x: e.x, z: e.z, rate: 0.7 });
        A.play('groan', { vol: 0.7, delay: 0.2 });
        A.thump(4, e);
      }
    },
    'piece:meet'(e) {
      square = { x: e.x, z: e.z };
      A.play('heavy', { vol: 0.9, rate: 0.8 });
      A.play('land', { vol: 0.8, rate: 0.85 });
      A.play('splinters', { vol: 0.4, delay: 0.03 });
      A.thump(4);
      A.duck(0.7, 0.8);
    },
    'pushin:start'(e) {
      boss = !!e.boss;
      deck = null;
      const L = FIGHTS[level],
        n = boss ? BOSS[level] : L[nFight % 2],
        k = Math.floor(nFight / 2);
      if (!boss) nFight++;
      M.cur?.dark(700, 1.6);
      M.cur?.vol(BOARD * 0.6, 1.2);
      M.prepare(n, M.cue(n, boss ? 0 : k)).then((d) => {
        deck = d;
      });
    },
    'pushin:dive'({ dur = 2.35 }) {
      const q = G.flow?.fast ? 2.6 : 1;
      diving = [
        A.play('pushin', { vol: 0.9, rate: (2.35 / dur) * q, spread: 0, send: 0 }),
        A.play('roomrise', { vol: 0.85, delay: q > 1 ? 0 : Math.max(0, dur - 1.45), spread: 0 }),
      ];
      setTimeout(() => arrive(), dur * 380);
      M.cur?.vol(0, dur * 0.8);
    },
    'pushin:arrive'() {
      for (const h of diving || []) h.stop(0.35);
      diving = null;
      A.play('massive', { vol: 0.75, rate: boss ? 0.8 : 1 });
      A.thump(4);
      strength(blind ? 0.2 : 1, 0.05);
      if (deck) M.take(deck, ctx.currentTime + 0.012, { vol: 1 });
      else M.play(boss ? BOSS[level] : FIGHTS[level][0], { fade: 0.05 });
      deck = null;
    },
    'fight:won'(e) {
      A.lowLife(false);
      if (e.boss) return;
      M.fall(1.3);
      A.play('bell', { vol: 0.35, delay: 0.5 });
    },
    'pushout:start'() {
      PL.leave(1.4);
      A.play('pushout', { vol: 0.6, spread: 0, send: 0 });
      setTimeout(() => A.room('table'), 1200);
    },
    'king:stands'() {
      A.play('groan', { vol: 0.8 });
      A.play('horn', { vol: 0.5, rate: 0.75, delay: 0.2 });
      A.duck(0.8, 2);
    },
    'board:move'(e) {
      if (e.check && e.during === 'board')
        setTimeout(() => {
          A.play('bell', { vol: 0.5, rate: e.side === 'b' ? 0.75 : 1 });
          A.play('bell', { vol: 0.35, rate: e.side === 'b' ? 0.707 : 1.335, delay: 0.14 });
        }, 700);
    },
    // you are back, and what happened outside plays itself back: every move a step higher (ours open, theirs dark), and if somebody new looks at your square now, the low sign that is always his
    'board:replay'({ i = 0, side }) {
      const f = [277.2, 311.1, 370, 415.3, 466.2, 554.4, 622.3, 740][Math.min(7, i)];
      A.tone(side === 'b' ? f / 2 : f, { vol: 0.12, time: 0.7, attack: 0.006, type: side === 'b' ? 'triangle' : 'sine', send: 0.5 });
    },
    'board:eyes'({ x, z }) {
      A.play('signaldn', { x, z, vol: 1.1, send: 0.4 });
      A.thump(2, { vol: 0.8 });
      A.thump(1, { vol: 0.7, delay: 0.42 });
    },
    // your hand over the board: a safe square answers bright, a covered one dark, a strong one lets the little thing in your pocket buzz
    'board:hover'(e) {
      const m = e.move,
        o = e.order;
      askN++;
      studs(e.way);
      if (o) {
        A.play('tick', UI({ vol: 0.5, rate: o.ok ? (o.victim ? 0.85 : 1.1) : 0.62 }));
        if (!o.ok) A.tone(92.5, { vol: 0.1, time: 0.28, send: 0.1 });
        else if (o.helps.length) A.tone(415.3, { vol: 0.06, time: 0.6, attack: 0.008, send: 0.4, delay: 0.03 });
        return;
      }
      if (!m) return;
      if (blind) {
        A.play('tick', UI({ vol: 0.5 }));
        const at = (s) => G.pieces?.at?.(s)?.kind || 'p',
          L = m.kind === 'attack' ? m.theirs || [] : (m.threats || []).map((f) => ({ kind: at(f), from: f }));
        if (m.kind === 'attack') L.unshift({ kind: m.victim, from: m.to });
        A.hear(m.to, L);
        return;
      }
      const bad = m.threats?.length;
      A.play('tick', UI({ vol: 0.5, rate: bad ? 0.62 : m.kind === 'attack' ? 0.85 : 1.1 }));
      if (bad) A.tone(92.5, { vol: 0.1, time: 0.28, send: 0.1 });
      if (m.strong && G.run?.has?.('device')) {
        A.play('buzz', UI({ vol: 0.55, delay: 0.06, spread: 0 }));
        G.input?.rumble?.(0.25, 0.5, 160);
      }
    },
    'board:way'({ way }) {
      studs(way);
    }, // the whole way there, once by itself in the very first game
    'ui:turn'({ i = 1 }) {
      const o = UI({ x: (i - 1) * 6, z: 0 });
      A.play('ppaper', { ...o, vol: 0.8, rate: 1.25 + 0.08 * i });
      A.whoosh({ power: 1, vol: 0.22, time: 0.22 });
      A.play('pbook', { ...o, vol: 0.75, rate: 1.7 + 0.1 * i, delay: 0.3 });
      A.play('place', { ...o, vol: 0.4, rate: 1.55 + 0.1 * i, delay: 0.31 });
    }, // you struck first: a stiff card goes over, and lies
    'board:chosen'(e) {
      if (e.type === 'move') A.play('go', UI({ vol: 0.6 }));
      else if (e.type === 'hold') A.play('press', UI({ vol: 0.8, rate: 0.85 }));
    },
    'board:nope'() {
      if (performance.now() - calledAt > 60) A.play('nope', UI({ vol: 0.5 }));
    },
    'board:threats'({ on }) {
      if (on) A.tone(138.6, { vol: 0.12, time: 0.5, type: 'triangle' });
    },
    'board:touch'() {
      A.play('press', { vol: 0.8 });
      A.play('bell', { vol: 0.3, rate: 0.89 });
    },
    'board:power'() {
      A.play('brilliant', { vol: 0.6 });
    },
    'ui:tick'() {
      A.play('tick', UI({ vol: 0.42 }));
    },
    'ui:go'() {
      A.play('go', UI({ vol: 0.7 }));
    },
    'ui:back'() {
      A.play('go', UI({ vol: 0.5, rate: 0.75 }));
    },
    'ui:take'({ rest }) {
      if (rest) {
        A.play('heal', UI({ vol: 0.9 }));
        A.play('clothoff', UI({ vol: 0.7, rate: 0.8 }));
        A.whoosh?.({ time: 0.9, vol: 0.35 });
        return;
      }
      A.play('takepower', UI({ vol: 0.85, send: 0.2 }));
      A.thump(2, { vol: 0.6 });
    },
    'ui:hold'() {
      A.play('press', UI({ vol: 0.6 }));
    },
    photo() {
      A.play('tick', UI({ vol: 0.5, rate: 0.62 }));
      A.play('tick', UI({ vol: 0.34, rate: 0.9, delay: 0.07 }));
    }, // somebody pressed a shutter
    // my hand of cards is spread; one of them is lifted
    'ui:hand'({ n = 1 }) {
      for (let i = 0; i < Math.min(9, n); i++)
        A.play('ppaper', UI({ vol: 0.3 - 0.02 * i, rate: 1.55 + 0.07 * i, delay: 0.04 + i * 0.034 }));
    },
    'ui:card'() {
      A.play('ppaper', UI({ vol: 0.24, rate: 1.95 }));
    },
    'ui:print'({ up }) {
      A.play('ppaper', UI({ vol: up ? 0.35 : 0.8, rate: up ? 1.5 : 1.15 }));
      if (!up) A.play('place', UI({ vol: 0.22, rate: 1.5 }));
    },
    // a word over a figure: his is dark, yours is warm
    'ui:sign'({ side, text }) {
      if (side === 'theirs') {
        A.tone(92.5, { vol: 0.2, time: 1.6, attack: 0.01, type: 'triangle', send: 0.6 });
        A.tone(138.6, { vol: 0.1, time: 1.4, attack: 0.02, send: 0.6, delay: 0.07 });
        if (/scarf/.test(text)) A.play('clothoff', { vol: 0.5, rate: 0.85 });
      } else {
        A.tone(277.2, { vol: 0.12, time: 1.3, attack: 0.01, type: 'triangle', send: 0.6 });
        A.tone(415.3, { vol: 0.09, time: 1.5, attack: 0.015, send: 0.6, delay: 0.08 });
        A.tone(554.4, { vol: 0.07, time: 1.6, send: 0.6, delay: 0.16 });
      }
    },
    // you are in one of the great games: the page of an old book, and a chord like a lamp that is lit
    'ui:great'() {
      A.play('ppaper', UI({ vol: 0.9, rate: 0.72, delay: 0.1 }));
      [92.5, 185, 277.2, 370, 466.2, 554.4, 740].forEach((f, i) =>
        A.tone(f, {
          vol: 0.13 - i * 0.012,
          time: 3.6 - i * 0.2,
          attack: 0.03 + i * 0.03,
          type: i < 3 ? 'triangle' : 'sine',
          send: 0.8,
          delay: 0.32 + i * 0.045,
        }),
      );
      A.duck(0.45, 2.4);
    },
    // a strip of your scarf goes round his neck: cloth, a knot that is pulled tight, and two notes that belong together. If he falls, only the lower one is left
    'board:favour'(e) {
      A.play('clothoff', at(e, { vol: 0.75, rate: 1.3 }));
      A.play('ppaper', at(e, { vol: 0.5, rate: 0.7, delay: 0.34 }));
      [
        [277.2, 0.13, 0.3],
        [415.3, 0.11, 0.44],
        [554.4, 0.1, 0.62],
        [831, 0.05, 0.64],
      ].forEach(([f, v, d]) => A.tone(f, { vol: v, time: 1.7, attack: 0.012, type: f < 300 ? 'triangle' : 'sine', send: 0.6, delay: d }));
    },
    'board:favour:lost'(e) {
      A.play('clothoff', at(e, { vol: 0.6, rate: 0.8, delay: 0.3 }));
      A.tone(277.2, { vol: 0.12, time: 2, attack: 0.02, type: 'triangle', send: 0.7, delay: 0.45 });
      A.tone(207.7, { vol: 0.12, time: 2.4, attack: 0.03, type: 'triangle', send: 0.7, delay: 0.75 });
    },
    // which one are you? The scarf is pulled off one neck and flies to the next; and then it is tied
    which({ list }) {
      calm = list.map((w) => w.sq);
      fresh = true;
    },
    'which:point'(e) {
      if (fresh) {
        fresh = false;
        return;
      }
      const i = calm.indexOf(e.sq);
      A.play('clothoff', at(e, { vol: 0.42, rate: 1.35 }));
      A.play('clothon', at(e, { vol: 0.3, rate: 1.6, delay: 0.26 }));
      A.tone(
        [554.4, 415.3, 277.2][i === 0 ? 0 : i === calm.length - 1 ? 2 : 1],
        at(e, { vol: 0.1, time: 1.1, attack: 0.012, type: 'triangle', send: 0.5, delay: 0.3 }),
      );
    },
    'which:chosen'(e) {
      const o = at(e);
      A.play('ppaper', { ...o, vol: 0.6, rate: 0.66 });
      A.play('clothoff', { ...o, vol: 0.6, rate: 0.9 });
      A.thump(2, { ...o, vol: 0.7, delay: 0.1 });
      [185, 277.2, 370, 554.4].forEach((f, i) =>
        A.tone(f, { ...o, vol: 0.1, time: 2, attack: 0.012, type: f < 300 ? 'triangle' : 'sine', send: 0.6, delay: 0.12 + 0.07 * i }),
      );
    },
    // a rubber stamp comes down on your card: from now on they call you that
    'ui:stamp'({ step }) {
      A.play('ppaper', UI({ vol: 0.7, rate: 1.05 }));
      A.play('seal', UI({ vol: 0.95, rate: 0.9, spread: 0, delay: 0.5 }));
      A.play('press', UI({ vol: 0.8, rate: 0.62, delay: 0.51 }));
      A.thump(2, { vol: 0.8, delay: 0.51 });
      (step > 1 ? [138.6, 277.2, 370, 466.2, 554.4, 740] : [138.6, 277.2, 415.3, 554.4]).forEach((f, i) =>
        A.tone(f, {
          vol: 0.14 - 0.013 * i,
          time: 2.4,
          attack: 0.01,
          type: f < 300 ? 'triangle' : 'sine',
          send: 0.6,
          delay: 0.54 + 0.045 * i,
        }),
      );
      A.duck(0.4, 1.4);
    },
    // in the dark he calls a square: the thread along the file has a low note, the one along the rank a higher one, a to h and 1 to 8 up the same scale. Whoever listens long enough hears where it is (world/calls.js draws them)
    'voice:square'({ sq, dur = 1.2 }) {
      if (!G.run?.blindfold) return;
      const S = [185, 207.7, 233.1, 277.2, 311.1, 370, 415.3, 466.2],
        o = at(place(sq)),
        d = 0.28 * dur;
      A.tone(S[sq & 7], { ...o, vol: 0.11, time: 0.9, attack: 0.02, type: 'triangle', send: 0.6, delay: d });
      A.tone(S[sq >> 3] * 2, { ...o, vol: 0.085, time: 1.3, attack: 0.02, type: 'triangle', send: 0.7, delay: d + 0.26 });
    },
    // one of ours has an idea and hops on his square: he clears his throat, in wood
    // the way has changed while you were away, one square after the other: a bolt that is pushed home, each a step lower; and where it is open again, a soft gold tick, each a step higher
    'board:changed'({ sq, open, i = 0 }) {
      const o = at(place(sq));
      if (open) {
        A.play('tick', { ...o, vol: 0.55, rate: 1.25 * 1.122 ** Math.min(6, i) });
        A.tone([554.4, 622.3, 740, 830.6, 932.3, 1108.7][Math.min(5, i)], { ...o, vol: 0.05, time: 0.7, attack: 0.006, send: 0.5 });
      } else {
        const r = 0.94 ** Math.min(6, i);
        A.play('latch', { ...o, vol: 0.55, rate: 0.62 * r });
        A.play('pwood', { ...o, vol: 0.4, rate: 0.72 * r, delay: 0.012 });
      }
    },
    'board:hop'(e) {
      const o = at(e.sq != null ? place(e.sq) : e),
        r = { p: 1.75, n: 1.5, b: 1.55, r: 1.25, q: 1.3, k: 1.2 }[e.kind] || 1.5;
      A.play('pwood', { ...o, vol: 0.2, rate: r });
      A.play('pwood', { ...o, vol: 0.13, rate: r * 1.12, delay: 0.1 });
    },
    // the army listens (notes/ORDERS.md): a sleeve goes up and he clears his throat in wood; you lift him off the felt; you set him down again; he won't; he goes
    'board:ideas'({ list }) {
      list.forEach((i, n) => {
        const o = at(place(i.from), { delay: 0.05 + n * 0.17 });
        A.play('clothoff', { ...o, vol: 0.2, rate: 1.75 });
        A.play('pwood', { ...o, vol: 0.3, rate: 1.5, delay: o.delay + 0.1 });
        A.tone(n ? 622.3 : 554.4, { ...o, vol: 0.045, time: 0.8, attack: 0.01, send: 0.5, delay: o.delay + 0.1 });
      });
    },
    // he is taken by the head and carried (board/carry.js): the felt comes off the wood, and at the end he sits again where he was, softly
    'board:grab'({ sq, kind }) {
      const o = at(place(sq)),
        big = kind === 'p' ? 0 : 'nb'.includes(kind) ? 0.5 : 1;
      A.play('slide', { ...o, vol: 0.34 + 0.1 * big, rate: 1.75 - 0.35 * big });
      A.play('ppaper', { ...o, vol: 0.4, rate: 0.6 });
      A.play('creaklet', { ...o, vol: 0.12, rate: 1.7 - 0.4 * big, delay: 0.05 });
    },
    'board:letgo'({ sq, kind }) {
      const o = at(place(sq)),
        big = kind === 'p' ? 0 : 'nb'.includes(kind) ? 0.5 : 1;
      A.play('place', { ...o, vol: 0.5 + 0.15 * big, rate: 1.2 - 0.25 * big });
      A.thump(1, { ...o, vol: 0.4 + 0.3 * big });
    },
    // the chalk: a stroke when the arrow begins, hardly more than a breath while it is led on over the squares, the full turn of a ring; and the edge of a hand
    'board:draws'({ from, to, len }) {
      const t = performance.now(),
        one = t - drew > 900 || from !== drewAt;
      if (!one && t - drew < 95) return;
      drew = t;
      drewAt = from;
      A.play('chalk', { ...at(place(to)), vol: one ? 0.85 : 0.3, rate: one ? 1.08 - Math.min(0.2, len / 900) : 1.25 });
    },
    'board:chalk'({ from, ring }) {
      drew = 0;
      if (ring) A.play('chalk', { ...at(place(from)), vol: 0.9, rate: 0.72 });
    },
    'board:reads'({ from, side }) {
      const o = at(place(from));
      if (side === 'b') {
        A.tone(207.7, { ...o, vol: 0.15, time: 0.55, attack: 0.012, type: 'triangle', send: 0.35 });
        return;
      }
      A.play('knock', { ...o, vol: 0.2, rate: 1.5 });
      [370, 466.2].forEach((f, i) =>
        A.tone(f, { ...o, vol: 0.07, time: 0.5, attack: 0.008, type: 'triangle', send: 0.4, delay: 0.05 + 0.08 * i }),
      );
    }, // one of ours has read it (two steps up), or it is said of one of theirs (one low one)
    'board:foreseen'({ during }) {
      if (during === 'room')
        [554.4, 740, 932.3].forEach((f, i) => A.tone(f, { vol: 0.1, time: 0.9, attack: 0.006, send: 0.5, delay: 0.07 * i }));
    }, // (on the board the sign rings by itself)
    'board:wipe'({ n }) {
      drew = 0;
      A.play('chalkwipe', { vol: 0.5 + 0.08 * Math.min(5, n), rate: n > 1 ? 0.92 : 1.12 });
    },
    'board:hand'({ on, sq, kind, map, ways }) {
      const o = at(place(sq)),
        big = kind === 'p' ? 0 : 'nb'.includes(kind) ? 0.5 : 1;
      if (on && map) {
        if (!ways) refuse(o, big);
        return;
      }
      if (on) {
        const d = performance.now() - calledAt < 60 ? 0.42 : 0;
        A.play('ppaper', { ...o, vol: 0.4, rate: 0.62, delay: d });
        A.play('slide', { ...o, vol: 0.3, rate: 1.7 - 0.3 * big, delay: d });
        A.play('tick', { ...o, vol: 0.45, rate: 0.75, delay: d + 0.05 });
        A.tone(277.2, { ...o, vol: 0.09, time: 0.9, attack: 0.02, type: 'triangle', send: 0.4, delay: d });
      } else A.play('place', { ...o, vol: 0.4, rate: 1.45 - 0.35 * big });
    },
    // blindfolded you call one of yours by his square: two knuckles on that wood, as far away as it is. He answers in his own wood; where nobody stands it only sounds hollow
    'board:call'({ sq, here, fate }) {
      const o = at(place(sq)),
        k = G.pieces?.at?.(sq)?.kind || 'p';
      calledAt = performance.now();
      [0, 0.12].forEach((d, i) =>
        A.play('knock', { ...o, vol: 0.2 + 0.07 * i, rate: (here ? 1.6 : 1.3) + 0.05 * i, delay: d, spread: 0, send: here ? 0.3 : 0.6 }),
      );
      if (here) {
        A.play('pwood', { ...o, vol: 0.42, rate: { p: 1.75, n: 1.5, b: 1.55, r: 1.2, q: 1.3, k: 1.15 }[k] || 1.5, delay: 0.34, send: 0.4 });
        A.tone(415.3, { ...o, vol: 0.07, time: 1, attack: 0.01, type: 'triangle', send: 0.6, delay: 0.36 });
        return;
      }
      A.play('pwood', { ...o, vol: 0.34, rate: 0.6, lp: 700, delay: 0.13, spread: 0, send: 0.8 });
      if (fate === 'fell')
        [233.1, 185].forEach((f, i) =>
          A.tone(f, { ...o, vol: 0.09, time: 1.8, attack: 0.03, type: 'triangle', send: 0.7, delay: 0.4 + 0.3 * i }),
        );
      else if (fate) A.play('slide', { ...o, vol: 0.16, rate: 1.5, lp: 900, delay: 0.34, send: 0.6 });
    },
    'board:refuse'({ from, kind }) {
      refuse(at(place(from)), kind === 'p' ? 0 : 'nb'.includes(kind) ? 0.5 : 1);
    },
    'board:order'({ from, kind }) {
      const o = at(place(from));
      A.play('knock', { ...o, vol: 0.36, rate: kind === 'p' ? 1.35 : 1.15 });
      A.thump(1, { ...o, vol: 0.5 });
      [277.2, 415.3].forEach((f, i) =>
        A.tone(f, { ...o, vol: 0.09, time: 0.9, attack: 0.008, type: 'triangle', send: 0.45, delay: 0.09 * i }),
      );
    },
    'board:order:lost'({ sq }) {
      const o = at(place(sq));
      [277.2, 233.1].forEach((f, i) =>
        A.tone(f, { ...o, vol: 0.12, time: 2.1, attack: 0.02, type: 'triangle', send: 0.7, delay: 0.5 + 0.32 * i }),
      );
    },
    weather(e) {
      PL.sky(e);
    },
    'nemesis:beaten'({ by }) {
      if (by && by !== 'hero') F.handlers.scarfHome({ ent: { x: 0, z: 0 } });
    },
    'form:changed'({ why, to }) {
      if (why === 'taken' && performance.now() - (A.bodyAt || 0) < 6000) return;
      if (why === 'taken' || why === 'promotion') {
        A.play('become', { vol: 0.9 });
        if (to === 'q') A.play('brilliant', { vol: 0.6, delay: 0.5 });
        A.duck(0.5, 1);
      }
    },
    'board:back'() {
      for (let i = 0, t = 0; i < 9; i++, t += 0.17 - i * 0.012) A.play('tick', { vol: 0.5, delay: t, spread: 0.02 });
      A.play('slide', { vol: 0.45, rate: 1.1 });
    },
    'board:draw'() {
      A.play('bell', { vol: 0.5 });
      A.play('bell', { vol: 0.4, rate: 0.749, delay: 0.09 });
    },
    'board:again'() {
      A.play('brilliant', { vol: 0.6 });
    },
    'power:used'() {
      A.play('takepower', UI({ vol: 0.55, rate: 1.12, send: 0.2 }));
    },
    'board:answer'() {
      A.play('tick', UI({ vol: 0.5, rate: 0.7 }));
    },
    'blind:on'() {
      A.play('clothon', { spread: 0 });
    },
    'blind:off'() {
      A.play('clothoff', { spread: 0 });
    },
    'blind:look'({ sec }) {
      for (let i = 1; i < sec; i++)
        setTimeout(() => {
          if (state === 'look') A.play('tick', { vol: i > sec - 4 ? 1 : 0.6, rate: i % 2 ? 1 : 0.94, spread: 0 });
        }, i * 1000);
    },
    pause({ on }) {
      A.deep(on);
      if (on) A.hush();
    },
    'run:lost'() {
      PL.leave(2.5);
      A.play('fall', { vol: 0.7, rate: 0.7 });
      M.fall(1.8);
      A.play('pushout', { vol: 0.5, delay: 0.5, spread: 0, send: 0 });
      setTimeout(() => {
        if (state === 'gameover') {
          A.room('table');
          M.play('lose', { fade: 0.05, vol: 1.5 });
        }
      }, 1100);
    },
    'run:won'() {
      A.play('brilliant', { vol: 0.7 });
      if (M.cur?.name !== 'win') M.play('win', { pos: 24, fade: 0.05, out: 1.5, vol: 2.1 });
    },
    // small things in the room that somebody runs into or throws about: quiet, and never a crowd
    prop({ kind, act, x, z, power = 0.5, wait = 0 }) {
      const t = ctx.currentTime;
      propN = t - propT > 0.07 ? ((propT = t), 0) : propN + 1;
      if (RARE[kind]) {
        const c = square || { x: 0, z: 0 };
        RARE[kind]((o = {}) => ({ x: x - c.x, z: z - c.z, send: 0.3, ...o }), Math.min(1, 0.35 + 0.2 * power), act, wait);
        return;
      }
      if (propN > 2 && act !== 'break') return;
      const brk = act === 'break' && (kind === 'china' || kind === 'glass'),
        s = square || { x: 0, z: 0 };
      A.play(brk ? 'break' + kind : 'p' + kind, {
        x: x - s.x,
        z: z - s.z,
        vol: (brk ? 0.85 : act === 'kick' ? 0.75 : 0.55) * (0.4 + 0.6 * Math.min(1, power)),
        rate: (act === 'break' && !brk ? 0.8 : 1) * (1.08 - 0.16 * power),
        spread: 0.09,
        send: 0.14,
      });
    },
    // the boss: at every check the music holds its breath and comes back stronger, on the beat
    fight(e) {
      if (e.t === 'check' && boss) M.jump(++checks, { quiet: 1.7 });
      else if (e.t === 'phase' && e.n === 'king' && boss) {
        kingT = ctx.currentTime;
        M.jump(++checks, { quiet: 2.2 });
      } else if (e.t === 'scene' && e.on && e.kind !== 'offer' && boss && ctx.currentTime - kingT > 1)
        M.jump(++checks, { quiet: 2.05 }); // (the house comes down: not a note until the last wall has landed)
      else if (e.t === 'end') A.lowLife(false);
      else if (e.t === 'turn' && !boss)
        M.jump('turn', { quiet: 1.1 }); // half of him is gone: one breath without music, and then its strongest place
      else if (e.t === 'draw') hand(e);
      // mate: the music lets go at once. His sword drops, then he leans (0.42 s) and falls (until 2.05 s, actor.js)
      else if (e.t === 'mate') {
        M.fall(1.6);
        A.lowLife(false);
      } else if (e.t === 'death' && e.topple) {
        const o = { x: e.ent?.x, z: e.ent?.z };
        later(0.55, () => A.play('parry', { ...o, vol: 0.7, rate: 0.6 }));
        later(0.44, () => {
          creak = A.play('creak', { ...o, spread: 0 });
        });
      }
    },
  };
  // things there is only one of in a room, and what comes down when somebody cuts the rope (world/traps.js, wonders.js): (where, how hard, what happens to it)
  // the move that was played, written into the floor by whoever won there, each with what he has in his hand (actors/note.js): (where along the line -1..1, begins in, takes)
  const WRITE = {
    p(at, w, d) {
      for (let i = 0; i < 6; i++)
        later(w + (d * i) / 6, () => A.play('scratch', at(-1 + 0.4 * i, { vol: i % 3 ? 0.5 : 0.62, rate: 0.92 + 0.06 * (i % 3) })));
    },
    n(at, w) {
      later(w, () => {
        A.play('seal', at(0, { vol: 1 }));
        A.thump(3, at(0, { vol: 0.8 }));
      });
    },
    b(at, w, d) {
      later(w, () => {
        const h = A.play('burnin', at(-1, { vol: 0.9 }));
        for (let i = 1; i < 5; i++) later((d * i) / 4, () => h.move?.(at(-1 + i / 2).x, at().z));
      });
    },
    r(at, w, d) {
      later(w, () => {
        A.play('fistrock', at(-0.6, { vol: 0.75, rate: 1.1 }));
        A.thump(3, at(0, { vol: 0.7 }));
      });
      later(w + d, () => {
        A.play('fistrock', at(0, { vol: 1, rate: 0.88 }));
        A.thump(4, at(0, { vol: 0.8 }));
      });
    },
    q(at, w, d) {
      later(w + 0.05, () => A.play('cutstone', at(-0.6, { vol: 0.75 })));
      later(w + 0.24, () => A.play('cutstone', at(0.4, { vol: 0.85, rate: 1.12 })));
      later(w + Math.max(0.5, d), () => A.whoosh({ power: 2, ...at(), vol: 0.6 }));
    },
  };
  // he offers a draw (notes/DRAW.md): the music stops as if he had raised his hand, the sword is laid on the stone, iron opens and comes to rest on the floor. Then nothing but a clock, slower than any clock ticks.
  // You stand in it: the two notes of a handshake come closer to each other. Agreed: both clocks are stopped, as one does, and the chord. Declined: he pulls it back, and the music with him
  let clockT = -1,
    clockN = 0,
    warm = 0;
  const tick = (on) => {
    clockT = on ? 0 : -1;
    clockN = 0;
  }; // (it runs on the time of the game: a pause stops it)
  function ticking(dt) {
    if (clockT < 0) return;
    if (state !== 'fight') return tick(false);
    if ((clockT -= dt) > 0) return;
    clockT += 1;
    A.play('tick', { bus: 'ui', vol: 0.5, rate: clockN++ % 2 ? 0.58 : 0.62, spread: 0, send: 0.35 });
  }
  // (sword, fingers, and how he lifts you: fight.js, when the body does it)
  function hand({ on, ent, x = 0, z = 0, p = 0, by }) {
    const o = { x, z, send: 0.35 },
      k = { x: ent?.x ?? x, z: ent?.z ?? z, send: 0.35 };
    if (on === 'offer') {
      warm = 0;
      M.fall(1.5);
      A.lowLife(false);
      A.play('clothoff', { ...k, vol: 0.6, rate: 0.6 });
      [92.5, 138.6].forEach((f, i) => A.tone(f, { vol: 0.13, time: 5, attack: 0.9, type: 'triangle', send: 0.7, delay: 1.2 + 0.3 * i }));
    } else if (on === 'open') {
      A.play('bell', { vol: 0.3, rate: 0.749, send: 0.7 });
      tick(true);
    } else if (on === 'p') {
      const n = Math.floor(p * 4);
      if (n > warm)
        A.tone([277.2, 311.1, 370, 415.3][Math.min(3, n)], {
          ...o,
          vol: 0.1 + 0.02 * n,
          time: 1.1,
          attack: 0.03,
          type: 'triangle',
          send: 0.6,
        });
      warm = n;
    } else if (on === 'agreed') {
      tick(false);
      A.thump(2, o);
      A.play('press', { bus: 'ui', vol: 0.7, rate: 0.9, delay: 0.55 });
      A.play('press', { bus: 'ui', vol: 0.6, rate: 0.8, delay: 0.85 });
      [138.6, 207.7, 277.2, 370, 415.3, 554.4].forEach((f, i) =>
        A.tone(f, {
          vol: 0.12 - 0.011 * i,
          time: 3.6,
          attack: 0.05 + 0.02 * i,
          type: f < 300 ? 'triangle' : 'sine',
          send: 0.75,
          delay: 0.12 + 0.05 * i,
        }),
      );
    } else if (on === 'declined') {
      tick(false);
      A.play('groan', { ...k, vol: by === 'strike' ? 0.6 : 0.35, rate: 0.85, delay: 0.1 });
      if (by === 'strike') A.thump(3, { ...k, delay: 0.05 });
      if (boss) M.play(BOSS[level], { pos: M.cue(BOSS[level], ++checks), fade: 0.4 });
    }
  }
  let run = null,
    dustT = -9,
    kingT = -9;
  const seq = (n, at, list) => list.forEach(([d, r, v]) => A.play(n, at({ rate: r, vol: v, delay: d })));
  const RARE = {
    // life behind the windows (world/play.js), quiet and from outside. Somebody walks along the street, stops, and knocks on the pane with a knuckle; the cat goes off the sill, soft paws and a pot; the owl makes no sound at all, only when it is back; a small bird is a flutter
    window(o, p, act) {
      if (act !== 'stops') return;
      [0, 0.5, 1.02, 1.6].forEach((d, i) =>
        A.play('step', o({ vol: 0.5 + 0.12 * i, rate: 0.8 - 0.03 * i, lp: 900, delay: 0, send: 0.1, ...(d ? { delay: d } : {}) })),
      );
      [2.2, 2.42].forEach((d) => A.play('pglass', o({ vol: 0.2, rate: 1.5, delay: d, lp: 3200 })));
    },
    cat(o, p, act) {
      [0, 0.13].forEach((d) => A.play('psoft', o({ vol: act === 'flee' ? 1 : 0.6, rate: 1.5, delay: d })));
      if (act === 'flee') {
        A.play('lid', o({ vol: 0.22, rate: 1.5, delay: 0.1 }));
        A.play('cup', o({ vol: 0.4, rate: 0.8, delay: 0.16 }));
      }
    },
    owl(o, p, act) {
      if (act === 'flee') {
        A.whoosh({ power: 2, ...o({ vol: 0.18, time: 0.7 }) });
        return;
      }
      [
        [0, 0.34, 0.1],
        [0.62, 0.2, 0.09],
        [0.9, 0.6, 0.11],
      ].forEach(([d, t, v]) => {
        A.tone(370, o({ vol: v, time: t, attack: 0.07, delay: d + 0.4, send: 0.6 }));
        A.tone(185, o({ vol: v * 0.7, time: t, attack: 0.07, delay: d + 0.4, send: 0.6 }));
      });
    },
    bird(o, p, act) {
      if (act === 'flee')
        for (let i = 0; i < 7; i++)
          A.play('ppaper', o({ vol: 0.85 * 0.84 ** i, rate: 2.1 + 0.08 * i, ...(i ? { delay: 0.055 * i } : {}) }));
      else A.play('bird', o({ vol: 0.8, delay: 0.5 }));
    },
    cannon(at, p, act) {
      if (act === 'shot') {
        A.play('blast', at({ rate: 0.8 }));
        A.play('cannon', at({ rate: 0.72 }));
        A.thump(5, at());
        A.duck(0.9, 1.2);
        A.play('statuefar', at({ rate: 1.3, vol: 0.8, delay: 0.5, send: 0.6 }));
        return;
      }
      A.play('cannon', at({ rate: 0.85, vol: 0.7 + 0.3 * p }));
      A.play('pmetal', at({ rate: 0.45, vol: 0.9, delay: 0.12 }));
      A.thump(4, at());
      A.duck(0.6, 0.9);
    },
    fuse(at) {
      A.play('fuse', at({ vol: 1.7, spread: 0 }));
    },
    organ(at, p) {
      [185, 207.7, 233.1, 277.2, 311.1, 370, 415.3].forEach((f, i) => {
        A.tone(f, at({ vol: 0.085 * p, time: 2.3 - i * 0.12, attack: 0.03, type: 'sawtooth', send: 0.8 }));
        A.tone(f * 2, at({ vol: 0.06 * p, time: 1.9 - i * 0.12, attack: 0.03, send: 0.8 }));
      });
      A.play('pmetal', at({ rate: 0.6, vol: 0.7 * p }));
      A.thump(2, at());
    },
    // a ton of bronze over somebody's head; he knocks from inside; it cracks
    bell(at, p, act) {
      if (act === 'land') {
        A.play('bellfall', at({ spread: 0, send: 0.55 }));
        A.thump(5, at());
        A.duck(0.95, 2.2);
        A.muffle(0.6, 0.9);
      } else if (act === 'inside') {
        A.play('bellin', at({ spread: 0.01, send: 0.4 }));
        A.thump(1, at());
      } else if (act === 'crack') {
        A.play('bellcrack', at({ spread: 0 }));
        A.thump(3, at());
      } else A.play('bellin', at({ rate: 1.0, vol: 0.12 * p, lp: 900, spread: 0, send: 0.6 }));
    },
    pan(at, p) {
      seq(
        'pmetal',
        at,
        [
          [0, 1.2, 1],
          [0.07, 1.5, 0.7],
          [0.2, 1.05, 0.55],
          [0.38, 1.7, 0.35],
        ].map(([d, r, v]) => [d, r, v * p * 2.2]),
      );
      [1108.7, 1480, 1661].forEach((f, i) => A.tone(f, at({ vol: 0.07 * p, time: 0.9, delay: i * 0.07 })));
    },
    neigh(at, p) {
      A.play('snort', at({ rate: 0.92, vol: 0.9, lp: 2600 }));
      [0.16, 0.42, 0.55].forEach((d) => A.play('hoof', at({ rate: 0.8, vol: 0.55 * p, lp: 900, delay: d })));
    },
    page(at) {
      A.play('ppaper', at({ rate: 0.75, vol: 1.8 }));
      A.play('pbook', at({ rate: 1.2, vol: 0.6, delay: 0.3 }));
    },
    hatch(at) {
      A.play('pwood', at({ rate: 0.85, vol: 1.1 }));
      A.play('press', at({ rate: 0.7, vol: 0.5, delay: 0.03 }));
    },
    gate(at) {
      A.play('gateopen', at({ spread: 0.03 }));
    },
    cage(at, p, act) {
      if (act === 'land') {
        A.play('cagefall', at());
        A.thump(4, at());
        A.duck(0.6, 0.9);
        return;
      }
      A.play('pmetal', at({ rate: 0.8, vol: 2 * p }));
      A.play('pmetal', at({ rate: 1.05, vol: 1.1 * p, delay: 0.12 }));
      A.play('creaklet', at({ rate: 1.3, vol: 0.3, delay: 0.2 }));
    },
    chain(at) {
      A.play('chainrun', at());
    },
    // a pale rope: struck it hums, cut it whips up and runs through the pulley
    rope(at, p, act) {
      if (act === 'cut') {
        A.play('ropecut', at({ spread: 0.03 }));
        A.thump(1, at());
      } else A.play('ropehit', at({ vol: 0.5 + 0.5 * p }));
    },
    chandelier(at) {
      A.play('crystal', at({ spread: 0.03, send: 0.45 }));
      A.thump(4, at());
      A.duck(0.8, 1.3);
    },
    moon(at) {
      A.play('moonfall', at());
      A.thump(3, at());
      A.duck(0.6, 0.8);
    },
    flour(at) {
      A.play('flourfall', at());
      A.thump(3, at());
      A.duck(0.5, 0.7);
      A.play('elephant', at({ delay: 0.62, spread: 0 }));
    }, // it says Elephant on the sack
    hay(at) {
      A.play('hayfall', at());
      A.thump(2, at());
    },
    rig(at) {
      A.play('rigfall', at());
      A.thump(4, at());
      A.duck(0.7, 1);
    },
    spark(at) {
      A.play('spark', at());
    },
    // what stands and falls: it gives, it leans, it lands
    column(at, p, act) {
      if (act === 'crack') {
        A.play('tipstone', at());
        A.thump(2, at());
      } else {
        A.play('column', at({ rate: 0.8 }));
        A.play('crash', at({ rate: 0.8, vol: 0.5 }));
        A.thump(5, at());
        A.duck(0.7, 1);
      }
    },
    shelf(at, p, act) {
      if (act === 'crack') {
        A.play('creaklet', at({ rate: 1.2, vol: 1.6 }));
        A.play('splinters', at({ rate: 0.85 }));
        A.thump(1, at());
      } else {
        A.play('shelffall', at());
        A.thump(4, at());
        A.duck(0.7, 1);
      }
    },
    giant(at, p, act) {
      if (act === 'crack') {
        A.play('creaklet', at({ rate: 0.85, vol: 1.9 }));
        A.play('splinters', at({ rate: 0.65, vol: 1.2 }));
        A.thump(2, at());
      } else {
        A.play('fallen', at({ rate: 1.35, vol: 0.5 }));
        A.play('plank', at({ rate: 0.55, vol: 1.2 }));
        A.thump(5, at());
        A.duck(0.7, 1);
      }
    },
    scaffold(at, p, act) {
      if (act === 'crack') {
        A.play('creaklet', at({ rate: 1.35, vol: 1.5 }));
        return;
      }
      seq('plank', at, [
        [0, 1, 1],
        [0.06, 1.25, 0.8],
        [0.13, 0.85, 0.9],
        [0.24, 1.4, 0.6],
        [0.4, 1.1, 0.4],
      ]);
      A.play('splinters', at({ rate: 0.8 }));
      A.thump(4, at());
      A.duck(0.6, 0.8);
    },
    cabinet(at, p, act) {
      if (act === 'land') {
        A.play('cabinet', at());
        A.thump(3, at());
      } else {
        A.play('cabknock', at({ rate: act === 'crack' ? 0.9 : 1.05 }));
        if (act === 'crack') A.play('spark', at({ delay: 0.05 }));
      }
    },
    // a wheel under tension: it runs, meets the wall, lies down like a coin
    gear(at, p, act) {
      if (act === 'crack') {
        run?.stop(0.02);
        run = A.play('wheelrun', at({ spread: 0 }));
        A.thump(2, at());
      } else if (act === 'land') {
        run?.stop(0.05);
        run = null;
        A.play('wheelhit', at());
        A.play('wheelturn', at({ delay: 0.06, spread: 0 }));
        A.thump(4, at());
        A.duck(0.6, 0.8);
      } else if (act === 'rest') {
        A.play('wheelrest', at());
        A.thump(2, at());
      } else {
        A.play('pmetal', at({ rate: 0.45, vol: 2 * p }));
        A.play('block', at({ rate: 0.6, vol: 0.5 * p }));
      }
    },
    // --- the last act of a king's hall (world/acts.js, unfold.js): a tower falls, the walls let go, it thunders, the storm takes the fires
    wall(at, p, act) {
      if (act === 'dust') {
        const t = ctx.currentTime,
          first = t - dustT > 0.5;
        if (first) {
          dustT = t;
          A.play('wallcrack', at({ vol: 0.5, rate: 0.62, lp: 1500, spread: 0.02, send: 0.1 }));
          A.thump(2, at({ vol: 0.6 }));
          A.duck(0.35, 1.6);
        }
        const o = at(),
          d = 0.12 * Math.random();
        A.sand({ x: o.x, z: o.z, vol: 0.85, time: 2.1 + 0.3 * Math.random(), delay: d });
        for (let i = 0; i < 4; i++)
          A.play('column', at({ vol: 0.2 - 0.035 * i, rate: 1.25 + 0.16 * i, delay: d + 0.1 + 0.24 * i, lp: 2600, spread: 0.1 }));
        return;
      }
      if (act === 'break') {
        A.play('wallcrack', at({ spread: 0.08, send: 0.3 }));
        A.duck(0.5, 1.6);
      } else {
        A.play('wallland', at({ spread: 0.08, send: 0.25 }));
        A.play('massive', at({ vol: 0.9, rate: 0.78 }));
        A.play('crash', at({ vol: 0.75, rate: 0.7, delay: 0.04 }));
        A.thump(4, at({ vol: 0.9 }));
        A.duck(0.95, 1.8);
        A.muffle(0.3, 0.9);
        G.input?.rumble?.(1, 1, 420);
        PL.fell();
      }
    },
    tower(at, p, act) {
      if (act === 'break') {
        A.play('wallcrack', at({ rate: 0.86, spread: 0.03, send: 0.3 }));
        A.play('tipstone', at({ vol: 0.8, delay: 0.1 }));
      } else {
        A.play('wallland', at({ rate: 1.12, spread: 0.03, send: 0.35 }));
        A.play('column', at({ rate: 0.62, vol: 1, delay: 0.05 }));
        A.play('massive', at({ vol: 0.8, rate: 0.85 }));
        A.thump(4, at());
        A.duck(0.9, 1.6);
        A.muffle(0.3, 0.5);
      }
    },
    thunder(at, p, act, wait) {
      if (act === 'near') {
        A.play('thnear', { spread: 0.02, send: 0.2 });
        A.play('ricochet', { vol: 0.4, rate: 0.5 });
        A.thump(4, { vol: 0.8, delay: 0.05 });
        A.duck(0.9, 2.2);
      } else A.play('thfar', at({ vol: 0.5 + 0.5 * p, rate: 0.86, delay: wait, spread: 0.1, send: 0.3, lp: 700 + 900 * p }));
    },
    fire(at, p, act) {
      if (act === 'out') A.play('fireout', at({ spread: 0.12, send: 0.3 }));
    },
    hop(at) {
      A.play('place', at({ rate: 1.35, vol: 0.5, send: 0.2 }));
    }, // a wooden king goes home
  };
  // --- blindfold: point at a square and listen to who covers it, each from where he really stands (your ear is on that square) ------------------
  const WHO = { p: 'a pawn', n: 'a horse', b: 'a bishop', r: 'a rook', q: 'the queen', k: 'the king' };
  let askN = 0;
  const way = (dx, dz) => {
    if (!dx && !dz) return 'here';
    const a = (Math.atan2(dx, -dz) / Math.PI) * 4,
      i = ((Math.round(a) % 8) + 8) % 8;
    return ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'][i];
  };
  A.hear = (sq, list) => {
    const me = ++askN,
      say = [];
    list.slice(0, 5).forEach(({ kind, from }, i) => {
      const dx = (from & 7) - (sq & 7),
        dz = (sq >> 3) - (from >> 3),
        L = Math.hypot(dx, dz) || 1,
        r = 1.6 + L * 0.9;
      say.push(`${WHO[kind]}, ${way(dx, dz)}`);
      setTimeout(
        () => {
          if (me === askN) A.play('hear_' + kind, { x: (dx / L) * r, z: (dz / L) * r, vol: 1, send: 0.12 });
        },
        90 + i * 420,
      );
    });
    if (say.length) G.ui?.caption?.('', say.join('  ·  '), 0.9 + say.length * 0.5);
  };
  let diving = null;
  for (const k in H)
    bus.on(k, (e) => {
      try {
        H[k](e || {});
      } catch (x) {
        if (!H[k].w) {
          H[k].w = 1;
          console.warn('[audio]', k, x);
        }
      }
    });
  // after the last sentence of the run the board music comes back by itself
  ctx.addEventListener?.('statechange', () => {
    if (A.live() && !M.cur && S[state]) S[state]();
  });
  S[G.flow?.name || 'title']?.();
  M.load('board1');
  A.loading
    .then(() => A.more?.('traps'))
    .then(() => A.more?.('rooms'))
    .then(() => A.more?.('deeds'))
    .then(() => A.more?.('acts'))
    .then(() => A.more?.('cords'))
    .then(() => A.more?.('chalk'))
    .catch((e) => console.warn('sounds:', e.message));
  A.update = (dt = 0) => {
    for (let i = due.length; i--;) if ((due[i].t -= dt) <= 0) due.splice(i, 1)[0].f();
    M.update();
    F.update(dt);
    PL.update(dt);
    ticking(dt);
    const h = blind && state === 'fight' && G.flow?.ft?.sim?.hero;
    A.EAR.x = h ? h.x : 0;
    A.EAR.z = h ? h.z : 0;
  };
  return A;
}
