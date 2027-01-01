// Every room sounds like what it is: how big it is (its echo), what the floor is made of (steps), the air in it, and whatever stands there makes its noise
// from where it stands: the pendulum, the fountain, the tape cabinets, a chess clock on a table nobody stopped. Blindfolded you find your way by it.
//   createPlaces(G, A) -> { enter(room, {level, boss, blind}), leave(sec), step(kind, x, z, vol), land(x, z, power), update(dt), floor(x, z) }
//   sky({kind, k, wind, into}) = the weather in there (the storm in the ruin, the rain on the castle), open() = the walls are gone: open air, birds
//   All sounds: notes/audio/more.py (rooms.mp3, air-NAME.mp3). What stands where: room.names (S4).
const pick = (L) => L[Math.floor(Math.random() * L.length)],
  span = ([a, b]) => a + (b - a) * Math.random() ** 1.3;

// ir: the echo (engine.js) · air: the loop, how loud · floor: what a foot finds · things: n the sample, at the names of what makes the noise, every [from, to] seconds or beat = the same seconds again and again, loop = all the time
const CARPET = (w, d, else_) => (x, z) => (Math.abs(x) < w && Math.abs(z) < d ? 'cloth' : else_);
const PLACE = {
  cafe: {
    ir: 'cafe',
    air: 1,
    floor: 'tile',
    things: [
      { n: 'cup', at: ['bar'], every: [4, 12], vol: 0.9 },
      { n: 'tick', at: ['boardS'], beat: 0.5, vol: 0.5 },
      { n: 'ting', at: ['bottles'], every: [9, 24], vol: 0.8, rate: 0.7 },
    ],
  },
  library: {
    ir: 'library',
    air: 0.9,
    floor: CARPET(7.3, 5.1, 'wood'),
    things: [
      { n: 'settle', at: ['shelfTall'], every: [7, 18], vol: 0.9 },
      { n: 'ppaper', at: ['openBook', 'bookBlock'], every: [8, 20], vol: 0.45, rate: 0.8 },
      { n: 'settle', at: ['ladder'], every: [14, 30], vol: 0.8, rate: 1.3 },
    ],
  },
  match: {
    ir: 'match',
    air: 0.9,
    floor: CARPET(2.1, 99, 'wood'),
    things: [
      { n: 'tick', at: ['boardS'], beat: 0.4, vol: 0.6 },
      { n: 'rope', at: ['rig'], every: [9, 22], vol: 0.8 },
      { n: 'ting', at: ['rigLamp', 'spot'], every: [5, 14], vol: 0.8 },
      { n: 'settle', at: ['podium'], every: [12, 26], vol: 0.7 },
    ],
  },
  opera: {
    ir: 'opera',
    air: 0.9,
    floor: 'stage',
    things: [
      { n: 'rope', at: ['sandbag', 'moonRope', 'bittRope'], every: [5, 14], vol: 1 },
      { n: 'ting', at: ['footlight'], every: [3, 9], vol: 1 },
      { n: 'settle', at: ['flat', 'falseColumn'], every: [12, 26], vol: 0.8 },
    ],
  },
  workshop: {
    ir: 'workshop',
    air: 1,
    floor: 'wood',
    things: [
      { n: 'rope', at: ['scaffoldRope'], every: [7, 17], vol: 0.9, rate: 0.85 },
      { n: 'blub', at: ['gluePot'], every: [1.6, 6], vol: 0.8 },
      { n: 'links', at: ['toolWall'], every: [12, 26], vol: 0.6 },
      { n: 'settle', at: ['halfHorse'], every: [14, 28], vol: 0.8 },
    ],
  },
  garden: {
    ir: 'garden',
    air: 1,
    floor: (x, z) => (Math.abs(x) < 12 && Math.abs(z) < 12 && (Math.floor(x / 3) + Math.floor(z / 3)) & 1 ? 'tile' : 'grass'),
    things: [
      { n: 'bird', at: ['bushP', 'trunk', 'hedge'], every: [1.4, 5], vol: 1, day: true, far: 3 },
      { n: 'cricket', at: ['hedge', 'bushR'], every: [0.7, 1.5], vol: 1, night: true },
      { n: 'cricket', at: ['hedge', 'bushK'], every: [0.9, 2.2], vol: 0.6, rate: 1.06, night: true },
      { n: 'water', at: ['falls'], loop: true, vol: 0.34 },
      { n: 'straw', at: ['hedgehog'], every: [7, 18], vol: 0.6, rate: 1.3 },
    ],
  },
  chapel: {
    ir: 'chapel',
    air: 1,
    floor: 'stone',
    things: [
      { n: 'pipe', at: ['organPipes'], every: [6, 15], vol: 0.9 },
      { n: 'drip', at: ['fontWater'], every: [2.5, 9], vol: 0.9, send: 0.7 },
      { n: 'links', at: ['censer'], every: [6, 15], vol: 0.5, rate: 0.9 },
      { n: 'settle', at: ['pew'], every: [9, 20], vol: 0.8 },
    ],
  },
  clockwork: {
    ir: 'clockwork',
    air: 1,
    floor: 'metal',
    things: [
      { n: 'tock', at: ['pendulum'], swing: true, vol: 1.3 },
      { n: 'links', at: ['drumW', 'springBox'], every: [6, 16], vol: 0.6, rate: 0.7 },
    ],
  },
  machine: {
    ir: 'machine',
    air: 1,
    floor: 'metal',
    things: [
      { n: 'relay', at: ['rackCab'], every: [0.6, 2.6], vol: 0.8 },
      { n: 'reel', at: ['tapeCab'], every: [2.5, 8], vol: 0.8 },
      { n: 'printer', at: ['printer'], every: [8, 20], vol: 0.8 },
      { n: 'tick', at: ['automat'], beat: 1, vol: 0.4, rate: 0.8 },
    ],
  },
  kitchen: {
    ir: 'kitchen',
    air: 1,
    floor: 'tile',
    things: [
      { n: 'blub', at: ['pot'], every: [0.8, 3], vol: 0.9 },
      { n: 'lid', at: ['lid'], every: [2.5, 8], vol: 0.9 },
      { n: 'pans', at: ['hangPans'], every: [8, 19], vol: 0.8 },
      { n: 'dripm', at: ['barrel', 'marbleTop'], every: [2, 6], vol: 0.7 },
    ],
  },
  stable: {
    ir: 'stable',
    air: 1,
    floor: 'stone',
    grit: ['fgrass', 0.6],
    things: [
      { n: 'snort', at: ['stall'], every: [7, 18], vol: 0.4, rate: 0.9, lp: 3200 },
      { n: 'hoof', at: ['stall'], every: [4, 12], vol: 0.35, rate: 0.85, lp: 1800 },
      { n: 'straw', at: ['haystack', 'stall'], every: [2.5, 8], vol: 1 },
      { n: 'drip', at: ['troughWater'], every: [2, 7], vol: 0.8 },
      { n: 'fly', every: [7, 19], vol: 0.9, flies: true },
    ],
  },
  box: { ir: 'box', air: 1.25, floor: 'cloth', things: [] },
  hall: {
    ir: ['ruin', 'battle', 'palace'],
    floor: 'stone',
    things: [
      { n: 'drip', every: [2, 7], vol: 0.8, send: 0.6, night: true },
      { n: 'settle', every: [14, 30], vol: 0.7, rate: 0.7 },
    ],
  },
  prison: {
    ir: 'cell',
    air: 1,
    floor: 'stone',
    things: [
      { n: 'drip', at: ['bucketP'], every: [1.1, 4.5], vol: 1.2, send: 0.7 },
      { n: 'links', at: ['chain', 'ringWall'], every: [5, 13], vol: 0.8 },
      { n: 'rope', at: ['cageBody', 'winch'], every: [8, 19], vol: 0.8, rate: 1.25 },
    ],
  },
  ruin: {
    floor: 'stone',
    grit: ['fgrit', 0.9],
    things: [
      { n: 'links', at: ['chandelier'], every: [7, 17], vol: 0.6, rate: 0.7 },
      { n: 'settle', at: ['beam'], every: [9, 22], vol: 1, rate: 0.7 },
    ],
  },
  castle: {
    floor: 'stone',
    wet: 0.4,
    things: [
      { n: 'links', at: ['portcullis'], every: [6, 15], vol: 1.2, rate: 0.5 },
      { n: 'drip', at: ['tower', 'rampart'], every: [1.5, 6], vol: 0.8 },
    ],
  },
  palace: {
    floor: 'tile',
    things: [
      { n: 'ting', at: ['chandDrops'], every: [2, 8], vol: 1, rate: 0.9 },
      { n: 'ting', at: ['chandDrops', 'mirrorGlass'], every: [5, 13], vol: 0.7, rate: 1.2 },
    ],
  },
};
// how much of the hard step is left, through what, how fast · and what comes from the floor
const FLOOR = {
  stone: [1, 0, 1],
  tile: [0.85, 0, 1.08, 'ftile', 1],
  wood: [0.62, 2400, 1, 'fwood', 1.15],
  stage: [0.5, 1700, 0.95, 'fstage', 1.15],
  cloth: [0.55, 620, 1, 'fcloth', 1.2],
  grass: [0.42, 520, 1, 'fgrass', 1.1],
  metal: [0.75, 0, 1.05, 'fmetal', 1],
};
const FOOT = {
  p: ['step', 1, 1],
  b: ['step', 1, 1],
  q: ['step', 1, 1.06],
  n: ['hoof', 1.25, 0.95],
  r: ['stepheavy', 1.6, 0.78],
  k: ['stepking', 2.4, 0.5],
};

export function createPlaces(G, A) {
  let P = null,
    room = null,
    L = [],
    loops = [],
    bed = null,
    blow = {},
    falls = 0,
    turn = 0,
    on = false,
    blind = false,
    level = 1,
    lastT = 0;
  const beds = {};
  const info = fetch(new URL('../../assets/audio/air.json', import.meta.url))
    .then((r) => r.json())
    .catch(() => ({}));
  const spots = (at) => (at ? (room.names || []).filter(([n]) => at.includes(n)).map(([, x, , z]) => ({ x, z })) : []),
    any = () => {
      const u = -11 + 22 * Math.random();
      return pick([
        { x: u, z: -11 },
        { x: -11, z: u },
        { x: 11, z: u },
      ]);
    },
    loud = () => (blind ? 2.1 : 1.25);
  async function air(id, vol) {
    // the loop of this place, and under a broken roof the wind
    const me = ++turn,
      D = (await info)[id];
    if (!D) return null;
    try {
      beds[id] ||= A.fetchBuf(`air-${id}.mp3`);
      const b = await beds[id];
      while (!A.live()) {
        await new Promise((r) => setTimeout(r, 200));
        if (me !== turn) return null;
      }
      if (me !== turn || !on) return null;
      bed?.stop(1.2);
      bed = A.buffer(b, 0.5, D, { bus: 'amb', send: 0, vol: vol * 0.24 * loud(), fade: 1.4 }, true);
      return bed;
    } catch (e) {
      delete beds[id];
      console.warn('air', id, e.message);
      return null;
    }
  }
  /** a loop of the weather gets as loud as v within sec seconds; it is fetched when it is needed for the first time */
  async function weather(id, v, sec) {
    const w = (blow[id] ||= { v: 0 });
    w.v = v;
    if (w.h) {
      w.h.vol(v, sec * 0.45);
      if (!v) {
        const h = w.h;
        w.h = null;
        h.stop(sec);
      }
      return;
    }
    if (!v || w.busy) return;
    w.busy = true;
    try {
      const D = (await info)[id];
      beds[id] ||= A.fetchBuf(`air-${id}.mp3`);
      const b = await beds[id];
      if (blow[id] === w && on && w.v && A.live()) w.h = A.buffer(b, 0.5, D, { bus: 'amb', send: 0, vol: w.v, fade: sec }, true);
    } catch (e) {
      delete beds[id];
      console.warn('air', id, e.message);
    }
    w.busy = false;
  }
  const api = {
    get id() {
      return room?.style;
    },
    /** the echo of this place (a name of engine.js), or null: as the level has it */
    echo(r, lv) {
      const p = PLACE[r?.style];
      return !p?.ir ? null : Array.isArray(p.ir) ? p.ir[lv - 1] : p.ir;
    },
    has: (r) => !!PLACE[r?.style]?.air,
    enter(r, o = {}) {
      api.leave(0.3);
      P = PLACE[r?.style];
      if (!P) return;
      room = r;
      on = true;
      falls = 0;
      blind = !!o.blind;
      level = o.level || 1;
      lastT = Math.floor(r.T || 0);
      if (P.air) air(r.style, P.air);
      if (o.boss && r.R?.weather) api.sky({ ...r.R.weather, into: 1.6 });
      const night = level === 1;
      L = P.things
        .filter((t) => !(t.day && night) && !(t.night && !night))
        .map((t) => {
          const s = spots(t.at);
          return t.at && !s.length
            ? null
            : {
                ...t,
                s,
                one: s.length ? pick(s) : null,
                t: t.beat ? Math.random() * t.beat : t.every ? 1.2 + Math.random() * t.every[1] * 0.7 : 0,
              };
        })
        .filter(Boolean);
      for (const t of L) if (t.loop) loops.push({ h: A.loop(t.n, { ...t.one, vol: t.vol * loud(), fade: 1.2, bus: 'amb', send: 0.2 }) });
      // what burns is heard where it burns: the two biggest fires
      const F = (r.R?.fires || []).filter((f) => !f.lamp && (f.k || 0) >= 50).sort((a, b) => b.k - a.k),
        near = [];
      for (const f of F) if (near.length < 2 && near.every((q) => Math.hypot(q.x - f.x, q.z - f.z) > 5)) near.push(f);
      for (const f of near)
        loops.push({
          f,
          h: A.loop('fireloop', { x: f.x, z: f.z, vol: 0.18 * loud(), rate: 0.9 + 0.2 * Math.random(), fade: 1.4, bus: 'amb', send: 0.15 }),
        });
    },
    sky({ kind, k = 1, wind = [0, 0], into = 1.4 } = {}) {
      if (!on) return;
      const w = Math.min(1, Math.max(0, (Math.hypot(...wind) - 1.6) / 9));
      weather('gale', kind === 'petals' || kind === 'leaves' ? 0 : w * (kind === 'rain' ? 0.5 : 1.1), into);
      weather('rain', kind === 'rain' ? 0.08 + 0.5 * k : 0, into);
    },
    /** the last wall is down: there is no hall any more */
    open() {
      if (!on) return;
      A.setRoom('garden');
      air('garden', 1.3);
      L.push({ n: 'bird', every: [1.2, 4], vol: 1, far: 3, s: [], t: 2.5 });
    },
    fell() {
      if (++falls === 3) api.open();
    },
    leave(sec = 1) {
      on = false;
      turn++;
      for (const k in blow) {
        blow[k].h?.stop(sec * 1.3);
      }
      blow = {};
      for (const l of loops) l.h?.stop?.(sec);
      loops = [];
      L = [];
      bed?.stop(sec * 1.4);
      bed = null;
    },
    floor(x, z) {
      const f = P?.floor;
      return typeof f === 'function' ? f(x, z) : f || 'stone';
    },
    /** a foot comes down: the piece's own step, heard through this floor */
    step(kind, x, z, vol = 0.3, rate = 1) {
      const [n, v, r] = FOOT[kind] || FOOT.p,
        [keep, lp, fr, over, ov] = FLOOR[api.floor(x, z)] || FLOOR.stone,
        o = { x, z, send: 0.15 };
      A.play(n, { ...o, vol: vol * keep, rate: rate * fr, ...(lp ? { lp } : {}) });
      if (over) A.play(over, { ...o, vol: vol * ov * v, rate: rate * r, spread: 0.08 });
      const grit = P?.grit || (level === 1 && on && P?.floor !== 'cloth' ? ['fgrit', 0.4] : null),
        wet = P?.wet ?? (level === 1 && on && P?.floor !== 'cloth' ? 0.16 : 0);
      if (grit && Math.random() < grit[1]) A.play(grit[0], { ...o, vol: vol * 0.9 * v, rate: rate * r, spread: 0.12 });
      else if (Math.random() < wet) A.play('fwet', { ...o, vol: vol * v, rate: rate * r, spread: 0.1 });
    },
    /** somebody lands or is thrown down: the floor answers */
    land(x, z, p = 2) {
      const o = FLOOR[api.floor(x, z)];
      if (!on || !o?.[3] || p < 2) return;
      const k = Math.min(4, p);
      A.play(o[3], { x, z, vol: 0.45 + 0.32 * k, rate: 1 - 0.13 * k, send: 0.3 });
      if (o[3] === 'fstage' && k > 2) A.play('fstage', { x, z, vol: 0.9, rate: 0.42, delay: 0.02, send: 0.4 });
    },
    update(dt) {
      if (!on || !dt) return;
      for (const l of loops)
        if (l.f?.out) {
          l.h?.stop?.(0.6);
          l.f = null;
          l.h = null;
        }
      for (const t of L) {
        if (t.loop) continue;
        if (t.swing) {
          const T = Math.floor(room.T || 0);
          if (T !== lastT) {
            lastT = T;
            A.play('tock', { ...t.one, vol: t.vol * loud(), spread: 0.01, bus: 'amb', send: 0.35 });
          }
          continue;
        }
        if ((t.t -= dt) > 0) continue;
        t.t += t.beat || span(t.every);
        const p = t.beat ? t.one : t.s.length ? pick(t.s) : any(),
          far = t.far ? 1 / (1 + Math.random() * (t.far - 1)) : 1,
          o = {
            x: p.x,
            z: p.z,
            vol: t.vol * loud() * far,
            rate: t.rate || 1,
            spread: t.beat ? 0.012 : 0.07,
            bus: 'amb',
            send: t.send ?? 0.3,
            ...(t.lp ? { lp: t.lp } : {}),
          };
        const h = A.play(t.n, o);
        if (t.flies && h?.move) {
          let k = 0;
          const a0 = Math.random() * 6,
            go = () => {
              if (!on || ++k > 26) return;
              const a = a0 + k * 0.21,
                r = 5 + 3 * Math.sin(k * 0.4);
              h.move(Math.cos(a) * r, Math.sin(a) * r);
              setTimeout(go, 100);
            };
          go();
        }
      }
    },
  };
  return api;
}
