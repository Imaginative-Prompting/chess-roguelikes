// The sound engine: buses, room, samples out of two sprites, and the sounds that are made while you play.
//   play(name, {x, z, vol, rate, delay, send, lp, bus}) -> handle {stop, vol, rate, move}       loop(name, ...) -> handle
//   x, z are metres in the room (x to the right, -z away from the camera). Without them a sound has no place.
//   thump(power) warn({time}) glint() whoosh() tone()   duck() muffle() lowLife() room()
// Everything goes: voice -> (lowpass) -> place -> bus -> world lowpass -> limiter. The reverb is computed here, one per kind of room.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const LEAD = 0.004;

export async function createEngine(G) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = G.audioCtx || new AC({ latencyHint: 'interactive', sampleRate: 48000 }),
    S = G.settings,
    base = new URL('../../assets/audio/', import.meta.url);
  const gain = (v, to) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };

  // --- buses -------------------------------------------------------------------------------------------------------
  // Two bands, each with its own limiter: a deep blow never takes the splinters and the glint down with it. (Compressors add gain of their own: back = what takes it out again)
  const soft = ctx.createWaveShaper();
  soft.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1,
      a = Math.abs(x);
    return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29));
  });
  soft.connect(ctx.destination);
  const outNode = soft; // never harder than full scale
  const split = gain(1, null),
    sum = gain(1.12, soft),
    band = (type, threshold, knee, ratio, attack, release, back) => {
      let n = split;
      for (let i = 0; i < 2; i++) {
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = 150;
        f.Q.value = -3.01;
        n.connect(f);
        n = f;
      }
      const c = ctx.createDynamicsCompressor();
      Object.entries({ threshold, knee, ratio, attack, release }).forEach(([k, v]) => {
        c[k].value = v;
      });
      n.connect(c);
      c.connect(gain(back, sum));
    };
  band('lowpass', -12, 8, 6, 0.006, 0.22, 0.61);
  band('highpass', -10, 8, 8, 0.0015, 0.12, 0.66);
  const master = gain(1, split),
    world = ctx.createBiquadFilter();
  world.type = 'lowpass';
  world.frequency.value = 20000;
  world.Q.value = 0.4;
  // the window: while somebody speaks, room and music make way exactly where a voice lives (600 to 5000 Hz). The body and the splinters of a blow stay what they are, and every word is understood
  const win = ctx.createBiquadFilter();
  win.type = 'peaking';
  win.frequency.value = 1900;
  win.Q.value = 0.5;
  win.gain.value = 0;
  win.connect(master);
  const hush = gain(1, win);
  world.connect(hush);
  const dip = gain(1, world); // everything that happens in the room makes way for the glint
  const small = gain(1, dip),
    bus = {
      sfx: gain(1, small),
      big: gain(1, dip),
      sign: gain(1, master),
      ui: gain(1, master),
      voice: gain(1, null),
      amb: gain(1, world),
      music: gain(1, null),
    };
  const vc = ctx.createDynamicsCompressor();
  vc.threshold.value = -28;
  vc.knee.value = 10;
  vc.ratio.value = 3.2;
  vc.attack.value = 0.004;
  vc.release.value = 0.2;
  const vlc = ctx.createBiquadFilter();
  vlc.type = 'highpass';
  vlc.frequency.value = 85;
  bus.voice.connect(vlc);
  vlc.connect(vc);
  vc.connect(gain(1.3, master)); // every word is understood, also in a fight
  const musicDuck = gain(1, null),
    musicLP = ctx.createBiquadFilter();
  musicLP.type = 'lowpass';
  musicLP.frequency.value = 20000;
  bus.music.connect(musicDuck);
  musicDuck.connect(musicLP);
  musicLP.connect(win);
  const curve = (v) => v * v; // sliders feel even
  // (a channel nobody plays through stands still: with a goal that is only approached, the next sound would begin at the OLD volume. A ramp has an end, and there it is when the next sound comes)
  const turn = (g, v) => {
    const p = g.gain,
      t = ctx.currentTime;
    if (!t) {
      p.value = v;
      return;
    }
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(v, t + 0.07);
  };
  S.on('master', (v) => turn(master, curve(v) * 0.72), true);
  S.on(
    'sfx',
    (v) => {
      for (const b of ['sfx', 'big', 'ui', 'sign']) turn(bus[b], curve(v));
      turn(bus.amb, curve(v) * 0.8);
    },
    true,
  );
  S.on('music', (v) => turn(bus.music, curve(v)), true);
  S.on('voice', (v) => turn(bus.voice, curve(v) * 1.5), true);

  // --- the room: impulse responses written here ----------------------------------------------------------------------
  const IR = {
    table: {
      t: 0.5,
      pre: 0.004,
      lp: 3800,
      hp: 160,
      early: [
        [7, 0.5],
        [13, 0.35],
        [21, 0.25],
      ],
      wet: 0.5,
    }, // a quiet wooden room
    ruin: {
      t: 1.5,
      pre: 0.018,
      lp: 3000,
      hp: 110,
      early: [
        [19, 0.55],
        [31, 0.4],
        [47, 0.35],
        [71, 0.2],
      ],
      wet: 0.8,
    }, // open to the sky
    battle: {
      t: 1.9,
      pre: 0.02,
      lp: 2500,
      hp: 90,
      early: [
        [17, 0.5],
        [29, 0.45],
        [53, 0.3],
      ],
      wet: 0.85,
    },
    palace: {
      t: 2.7,
      pre: 0.026,
      lp: 4800,
      hp: 120,
      early: [
        [23, 0.45],
        [37, 0.4],
        [59, 0.35],
        [83, 0.25],
      ],
      wet: 0.85,
    }, // polished stone
    boss: {
      t: 3.4,
      pre: 0.034,
      lp: 2700,
      hp: 70,
      early: [
        [31, 0.4],
        [57, 0.35],
        [91, 0.3],
      ],
      wet: 1,
    },
    // the places (places.js)
    cafe: {
      t: 0.75,
      pre: 0.008,
      lp: 5200,
      hp: 150,
      early: [
        [9, 0.5],
        [16, 0.4],
        [27, 0.3],
      ],
      wet: 0.6,
    },
    library: {
      t: 0.4,
      pre: 0.006,
      lp: 2300,
      hp: 160,
      early: [
        [11, 0.35],
        [19, 0.2],
      ],
      wet: 0.4,
    }, // books eat everything
    match: {
      t: 1.25,
      pre: 0.018,
      lp: 2700,
      hp: 120,
      early: [
        [23, 0.4],
        [41, 0.3],
      ],
      wet: 0.65,
    },
    opera: {
      t: 1.5,
      pre: 0.034,
      lp: 3000,
      hp: 90,
      early: [
        [37, 0.45],
        [62, 0.4],
        [97, 0.25],
      ],
      wet: 0.75,
    },
    workshop: {
      t: 0.55,
      pre: 0.006,
      lp: 4200,
      hp: 140,
      early: [
        [8, 0.5],
        [14, 0.4],
        [24, 0.25],
      ],
      wet: 0.55,
    },
    garden: {
      t: 0.32,
      pre: 0.012,
      lp: 3600,
      hp: 260,
      early: [
        [21, 0.3],
        [118, 0.22],
      ],
      wet: 0.28,
    },
    chapel: {
      t: 3.5,
      pre: 0.03,
      lp: 3600,
      hp: 100,
      early: [
        [29, 0.4],
        [47, 0.4],
        [73, 0.35],
        [104, 0.25],
      ],
      wet: 0.95,
    },
    clockwork: {
      t: 1.7,
      pre: 0.012,
      lp: 6200,
      hp: 170,
      early: [
        [13, 0.55],
        [22, 0.5],
        [34, 0.45],
        [49, 0.35],
      ],
      wet: 0.7,
    },
    machine: {
      t: 0.8,
      pre: 0.007,
      lp: 5400,
      hp: 180,
      early: [
        [10, 0.5],
        [20, 0.42],
        [30, 0.34],
        [40, 0.26],
      ],
      wet: 0.55,
    },
    kitchen: {
      t: 0.7,
      pre: 0.006,
      lp: 7200,
      hp: 190,
      early: [
        [8, 0.6],
        [15, 0.5],
        [23, 0.4],
        [35, 0.25],
      ],
      wet: 0.6,
    },
    stable: {
      t: 0.42,
      pre: 0.007,
      lp: 2500,
      hp: 140,
      early: [
        [12, 0.4],
        [21, 0.3],
      ],
      wet: 0.45,
    },
    box: {
      t: 0.2,
      pre: 0.002,
      lp: 1300,
      hp: 90,
      early: [
        [3, 0.7],
        [5, 0.6],
        [8, 0.5],
        [12, 0.35],
      ],
      wet: 0.6,
    }, // felt on all sides and a lid
    cell: {
      t: 2.1,
      pre: 0.01,
      lp: 2900,
      hp: 150,
      early: [
        [11, 0.55],
        [22, 0.46],
        [33, 0.38],
        [44, 0.3],
        [55, 0.22],
        [66, 0.15],
      ],
      wet: 0.85,
    },
  };
  const irs = {};
  function impulse(k) {
    if (irs[k]) return irs[k];
    const p = IR[k],
      sr = ctx.sampleRate,
      n = Math.ceil((p.t + p.pre) * sr),
      b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lo = 0,
        hi = 0,
        pw = 0;
      const pre = Math.floor(p.pre * sr);
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr,
          u = t / p.t,
          a = Math.exp(-6.9 * u) * Math.min(1, t / 0.006),
          f = p.lp * Math.exp(-1.7 * u),
          kl = 1 - Math.exp((-6.283 * f) / sr),
          kh = 1 - Math.exp((-6.283 * p.hp) / sr);
        const w = Math.random() * 2 - 1;
        lo += (w - lo) * kl;
        hi += (lo - hi) * kh;
        d[i] = (lo - hi) * a;
      }
      for (const [ms, g] of p.early) {
        const i = Math.floor(((ms + c * 1.7) * sr) / 1000);
        for (let j = 0; j < 40; j++) d[i + j] += g * 0.35 * Math.exp(-j / 9) * (Math.random() * 0.6 + 0.4);
      }
      for (let i = 0; i < n; i++) pw += d[i] * d[i];
      const g = 1 / Math.sqrt(pw);
      for (let i = 0; i < n; i++) d[i] *= g;
    }
    return (irs[k] = b);
  }
  const verb = [0, 1].map(() => {
    const c = ctx.createConvolver();
    c.normalize = false;
    const inp = gain(0, c),
      out = gain(0, world);
    c.connect(out);
    return { c, inp, out };
  });
  const sendBus = gain(1, null),
    sendV = gain(1, null);
  for (const v of verb) {
    sendBus.connect(v.inp);
    sendV.connect(v.inp);
  }
  let vi = 0,
    roomNow = null;
  function setRoom(k) {
    if (k === roomNow || !IR[k]) return;
    roomNow = k;
    vi ^= 1;
    const a = verb[vi],
      b = verb[vi ^ 1],
      t = ctx.currentTime;
    a.c.buffer = impulse(k);
    a.inp.gain.setTargetAtTime(1, t, 0.02);
    a.out.gain.setTargetAtTime(IR[k].wet, t, 0.08);
    b.inp.gain.setTargetAtTime(0, t, 0.05);
    b.out.gain.setTargetAtTime(0, t + 0.3, 0.6);
  }

  S.on('sfx', (v) => turn(sendBus, curve(v)), true);
  S.on('voice', (v) => turn(sendV, curve(v)), true); // the echo goes down with what throws it

  // --- samples ---------------------------------------------------------------------------------------------------------
  const fetchBuf = async (f) => ctx.decodeAudioData(await (await fetch(new URL(f, base))).arrayBuffer());
  const sprite = {},
    last = {};
  let ready = false;
  const syncOf = (b) => {
    const d = b.getChannelData(0),
      n = Math.min(d.length, (b.sampleRate * 0.2) | 0);
    let m = 0,
      at = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(d[i]);
      if (a > m) {
        m = a;
        at = i;
      }
    }
    return at / b.sampleRate;
  }; // where the click is: the true zero of this decoder. (The first sound begins at 0.25 s and is louder than the click: never look that far)
  const idx = await (await fetch(new URL('sfx.json', base))).json();
  const loading = Promise.all(
    [
      ['sfx', 'sfx.mp3'],
      ['wide', 'wide.mp3'],
    ].map(async ([k, f]) => {
      const b = await fetchBuf(f),
        z = syncOf(b);
      for (const n in idx[k]) sprite[n] = idx[k][n].map(([o, d]) => ({ b, o: o + z, d }));
    }),
  )
    .then(() => {
      ready = true;
    })
    .catch((e) => console.error('sounds:', e));

  /** a sprite that is not needed at once: more('traps') */
  const more = async (n) => {
    const [i, b] = await Promise.all([fetch(new URL(n + '.json', base)).then((r) => r.json()), fetchBuf(n + '.mp3')]),
      z = syncOf(b);
    for (const k in i) sprite[k] = i[k].map(([o, d]) => ({ b, o: o + z, d }));
  };
  const EAR = { x: 0, z: 0 };
  let hrtf = false,
    headed = null;
  // place: pan and distance as heard from the middle of the picture (or, blindfolded, from your own head)
  function place(node, o, to) {
    if (!Number.isFinite(o.x + o.z)) {
      node.connect(to);
      return null;
    }
    if (hrtf) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 2.2;
      p.rolloffFactor = 0.9;
      setPos(p, o.x - EAR.x, o.z - EAR.z, true);
      node.connect(p);
      p.connect(to);
      return p;
    }
    const p = ctx.createStereoPanner(),
      g = gain(1, p);
    p.connect(to);
    node.connect(g);
    p._g = g;
    setPos(p, o.x - EAR.x, o.z - EAR.z, true);
    return p;
  }
  function setPos(p, dx, dz, now) {
    if (!Number.isFinite(dx + dz)) return;
    const t = ctx.currentTime,
      set = (a, v) => (now ? (a.value = v) : a.setTargetAtTime(v, t, 0.02));
    if (p.positionX) {
      set(p.positionX, dx);
      set(p.positionY, 0.4);
      set(p.positionZ, dz);
    } else {
      set(p.pan, clamp(dx / 15, -0.85, 0.85));
      set(p._g.gain, 1 / (1 + Math.max(0, Math.hypot(dx, dz) - 3) * 0.035));
    }
  }

  // the music is in F sharp major: every note the game plays is moved to the nearest one that fits (five notes that always sound well together)
  const inKey = (f) => {
    const n = 12 * Math.log2(f / 440) + 69;
    let b = n,
      d = 99;
    for (let i = Math.floor(n) - 3; i <= n + 3; i++)
      if ([1, 3, 6, 8, 10].includes(((i % 12) + 12) % 12) && Math.abs(i - n) < d) {
        d = Math.abs(i - n);
        b = i;
      }
    return 440 * 2 ** ((b - 69) / 12);
  };
  let voices = 0;
  function start(buf, off, dur, o, loop) {
    const t = Math.max(ctx.currentTime + LEAD, ctx.currentTime + (o.delay || 0)),
      src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate || 1;
    const g = gain(o.vol ?? 1);
    let n = src;
    if (hrtf && o.z !== undefined) {
      const dx = o.x - EAR.x,
        dz = o.z - EAR.z,
        back = dz / (Math.hypot(dx, dz) + 0.8);
      if (back > 0.1) o = { ...o, lp: Math.min(o.lp || 20000, 15000 * Math.pow(0.17, back)) };
    } // behind you everything is darker: that tells the ear front from back
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      n.connect(f);
      n = f;
    }
    if (o.hp) {
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = o.hp;
      n.connect(f);
      n = f;
    }
    n.connect(g);
    const out = bus[o.bus || 'sfx'],
      p = place(g, o, out);
    const sd = o.send ?? (o.bus === 'ui' || o.bus === 'music' ? 0 : 0.22);
    let sg = null;
    if (sd > 0) {
      sg = gain(sd, o.bus === 'voice' ? sendV : sendBus);
      (p || g).connect(sg);
    }
    if (loop) {
      src.loop = true;
      src.loopStart = off;
      src.loopEnd = off + dur;
      src.start(t, off);
      if (o.fade) {
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(o.vol ?? 1, t + o.fade);
      }
    } else {
      src.start(t, off, dur);
      if (o.len) {
        g.gain.setValueAtTime(o.vol ?? 1, t);
        g.gain.setTargetAtTime(0, t + o.len * 0.45, o.len * 0.3);
      }
    } // len: only the blow, without its long tail
    voices++;
    const h = {
      src,
      stop(f = 0.08) {
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setTargetAtTime(0, n, f / 3);
        try {
          src.stop(n + f * 1.6);
        } catch {
          /* over */
        }
      },
      vol(v, s = 0.05) {
        g.gain.setTargetAtTime(v, ctx.currentTime, s);
      },
      rate(v, s = 0.05) {
        src.playbackRate.setTargetAtTime(v, ctx.currentTime, s);
      },
      move(x, z) {
        if (p) setPos(p, x - EAR.x, z - EAR.z);
      },
    };
    src.onended = () => {
      voices--;
      g.disconnect();
      p?.disconnect();
      sg?.disconnect();
    };
    return h;
  }
  const NONE = { stop() {}, vol() {}, rate() {}, move() {} };
  const live = () => ctx.state === 'running' || !!G.offline;

  function pick(name) {
    const L = sprite[name];
    if (!L) return null;
    let i = Math.floor(Math.random() * L.length);
    if (L.length > 1 && i === last[name]) i = (i + 1 + Math.floor(Math.random() * (L.length - 1))) % L.length;
    last[name] = i;
    return L[i];
  }

  const recent = new Map();
  // The big stays big. (1) What comes again and again steps back: steps, hoofs, the third heavy blow in a second. What comes once stands there in full. (2) When something huge falls, everything small makes room for it for a moment.
  // (3) A small slam, or one right after another, is short: only the big one gets its long tail.
  // (Not in the blindfold: there every step is worth more than any blow)
  const BIG = {
    massive: 1,
    crash: 0.9,
    kingslam: 1,
    knightslam: 0.7,
    column: 0.9,
    cannon: 1,
    shell: 1,
    bellfall: 1,
    moonfall: 1,
    crystal: 0.8,
    rigfall: 1,
    shelffall: 1,
    cabinet: 0.8,
    wheelhit: 0.9,
    cagefall: 0.9,
    flourfall: 0.9,
    groundfall: 0.8,
    fallen: 1,
    topple: 1,
    wallland: 1,
    thnear: 1,
    blast: 0.7,
    wallrise: 0.6,
  };
  const heat = new Map(),
    warm = (k, now) => {
      const h = heat.get(k);
      if (!h) {
        heat.set(k, { v: 1, t: now });
        return 1;
      }
      h.v = 1 + h.v * Math.exp((h.t - now) / 1.7);
      h.t = now;
      return h.v;
    },
    less = (h) => 10 ** (-Math.min(8, (h - 1) * 1.9) / 20);
  const make = (a, now) => {
    const g = small.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(1 - 0.62 * a, now, 0.008);
    g.setTargetAtTime(1, now + 0.16 + 0.12 * a, 0.2);
  };
  const A = {
    ctx,
    bus,
    out: outNode,
    setRoom,
    get ready() {
      return ready;
    },
    loading,
    more,
    sprite,
    get voices() {
      return voices;
    },
    EAR,
    live,
    hrtf(on) {
      hrtf = !!on;
      if (on && !headed) {
        headed = ctx.createPanner();
        headed.panningModel = 'HRTF';
      }
    }, // (the first one makes the browser load its model of a head: do it before the first sound needs it)
    has: (n) => !!sprite[n],
    peek: () =>
      `duck ${musicDuck.gain.value.toFixed(2)} lp ${musicLP.frequency.value.toFixed(0)} world ${world.frequency.value.toFixed(0)} music ${bus.music.gain.value.toFixed(2)}`,
    play(name, o = {}) {
      if (!live()) return NONE;
      const s = pick(name);
      if (!s) return NONE;
      const now = ctx.currentTime,
        k = recent.get(name) || 0;
      if (now - k < 0.012 && !o.delay) return NONE;
      recent.set(name, now);
      if (voices > 56 && (o.vol ?? 1) < 0.5) return NONE;
      const spread = o.spread ?? 0.05;
      if (!hrtf && (!o.bus || o.bus === 'sfx')) {
        const v = o.vol ?? 1,
          h = warm(name, now),
          q = less(h),
          b = BIG[name];
        if (b && !o.len && (v < 0.7 || h > 1.35)) o = { ...o, len: v < 0.7 ? 0.34 : 0.5 };
        if (q < 0.99) o = { ...o, vol: v * q, send: (o.send ?? 0.22) * q };
        if (b && v * q > 0.5) {
          make(b * Math.min(1, v * q), now + (o.delay || 0));
          o = { ...o, bus: 'big' };
        }
      }
      return start(s.b, s.o, s.d, { ...o, rate: (o.rate || 1) * (1 + (Math.random() * 2 - 1) * spread) }, false);
    },
    loop(name, o = {}) {
      if (!live()) return NONE;
      const s = pick(name);
      return s ? start(s.b, s.o + 0.02, s.d - 0.04, { fade: 0.15, ...o }, true) : NONE;
    },
    buffer: (b, off, dur, o, loop) => (live() ? start(b, off, dur, o, loop) : NONE),
    fetchBuf,
    syncOf,
    gain,

    // --- made while you play ------------------------------------------------------------------------------------------
    /** the low body under a blow */
    thump(power = 2, o = {}) {
      if (!live()) return;
      const t = ctx.currentTime + LEAD + (o.delay || 0),
        f0 = [0, 150, 120, 95, 72][power] || 110,
        f1 = [0, 62, 46, 34, 26][power] || 45,
        d = [0, 0.12, 0.2, 0.36, 0.75][power] || 0.2,
        v = ([0, 0.2, 0.36, 0.75, 1][power] || 0.5) * (o.vol ?? 1) * (hrtf ? 1 : less(warm('thump' + (power > 2 ? 3 : 1), t)));
      const s = ctx.createOscillator(),
        g = gain(0);
      s.setPeriodicWave(body());
      s.frequency.setValueAtTime(f0, t);
      s.frequency.exponentialRampToValueAtTime(f1, t + d * 0.45);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(g);
      const p = place(g, o, power > 3 ? bus.big : bus.sfx);
      s.start(t);
      s.stop(t + d + 0.03);
      s.onended = () => {
        g.disconnect();
        p?.disconnect();
      };
    },
    /** something is about to hit: tension that rises and ends exactly with the blow */
    warn({ time = 0.8, heavy = false, vol = 1, x, z } = {}) {
      if (!live()) return NONE;
      const t = ctx.currentTime + LEAD,
        e = t + time,
        g = gain(0),
        f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.6;
      f.frequency.setValueAtTime(heavy ? 130 : 260, t);
      f.frequency.exponentialRampToValueAtTime(heavy ? 620 : 1300, e);
      const os = [0, 7.03, heavy ? -12 : 0.09].map((st, i) => {
        const s = ctx.createOscillator();
        s.type = i === 1 ? 'triangle' : 'sawtooth';
        const b = (heavy ? 55 : 98) * 2 ** (st / 12);
        s.frequency.setValueAtTime(b, t);
        s.frequency.exponentialRampToValueAtTime(b * 1.5, e);
        s.connect(f);
        s.start(t);
        s.stop(e + 0.05);
        return s;
      });
      const n = ctx.createBufferSource();
      n.buffer = noise();
      n.loop = true;
      const ng = gain(0.5, f);
      n.connect(ng);
      n.start(t, Math.random());
      n.stop(e + 0.05);
      f.connect(g);
      const V = (heavy ? 0.42 : 0.26) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(V * 0.22, t + time * 0.35);
      g.gain.exponentialRampToValueAtTime(V, e - 0.02);
      g.gain.linearRampToValueAtTime(0, e + 0.03);
      const p = place(g, { x, z }, bus.sfx),
        sg = gain(0.15, sendBus);
      (p || g).connect(sg);
      os[0].onended = () => {
        g.disconnect();
        p?.disconnect();
        sg.disconnect();
        ng.disconnect();
      };
      return {
        ...NONE,
        stop(d = 0.05) {
          const c = ctx.currentTime;
          g.gain.cancelScheduledValues(c);
          g.gain.setTargetAtTime(0, c, d / 3);
          for (const s of [...os, n])
            try {
              s.stop(c + d * 2);
            } catch {
              /* over */
            }
        },
        move(a, b) {
          if (p) setPos(p, a - EAR.x, b - EAR.z);
        },
      };
    },
    /** always the same bright sign, always the same time before a blow of theirs: now! Never muffled, and for a moment everything else steps back */
    glint({ x, z, power = 1, vol = 1 } = {}) {
      if (!live()) return;
      const t = ctx.currentTime + LEAD,
        g = gain(0),
        hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = 1800;
      const os = [2960, 4435, 5920].map((f, i) => {
        const s = ctx.createOscillator();
        s.frequency.value = f * (power > 1 ? 0.84 : 1);
        const a = gain([0.5, 0.32, 0.16][i], g);
        s.connect(a);
        s.start(t);
        s.stop(t + 0.34);
        return s;
      });
      const n = ctx.createBufferSource();
      n.buffer = noise();
      const ng = gain(0.5, hpf);
      n.connect(ng);
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      hpf.connect(g);
      n.start(t, Math.random(), 0.08);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.3 * vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      dip.gain.cancelScheduledValues(t);
      dip.gain.setTargetAtTime(0.5, t - 0.003, 0.004);
      dip.gain.setTargetAtTime(1, t + 0.09, 0.05);
      const p = place(g, { x, z }, bus.sign),
        sg = gain(0.3, sendBus);
      (p || g).connect(sg);
      os[0].onended = () => {
        g.disconnect();
        p?.disconnect();
        sg.disconnect();
      };
    },
    // stone that has become sand: it runs down, dry, and gets thinner. It trickles, it doesn't hiss: its loudness flickers
    sand({ x, z, vol = 1, time = 2, delay = 0 } = {}) {
      if (!live()) return;
      const t = ctx.currentTime + delay,
        g = ctx.createGain(),
        lp = ctx.createBiquadFilter(),
        hp = ctx.createBiquadFilter(),
        n = ctx.createBufferSource();
      n.buffer = noise();
      n.loop = true;
      lp.type = 'lowpass';
      hp.type = 'highpass';
      lp.frequency.setValueAtTime(5600, t);
      lp.frequency.exponentialRampToValueAtTime(2100, t + time);
      hp.frequency.setValueAtTime(420, t);
      hp.frequency.linearRampToValueAtTime(1300, t + time);
      n.connect(lp);
      lp.connect(hp);
      hp.connect(g);
      g.gain.setValueAtTime(0, t);
      for (let i = 1, k = Math.round(time * 26); i <= k; i++) {
        const q = i / k;
        g.gain.linearRampToValueAtTime(0.3 * vol * Math.min(1, q * 7) * (1 - q) ** 1.7 * (0.5 + 0.5 * Math.random()), t + time * q);
      }
      const p = place(g, { x, z }, bus.sfx);
      n.start(t, Math.random());
      n.stop(t + time + 0.05);
      n.onended = () => {
        g.disconnect();
        p?.disconnect();
      };
    },
    whoosh({ power = 1, x, z, vol = 1, time } = {}) {
      if (!live()) return;
      const t = ctx.currentTime + LEAD,
        d = time || [0, 0.2, 0.32, 0.55, 0.9][power] || 0.25,
        g = gain(0),
        f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.9;
      const c = [0, 1500, 900, 520, 300][power] || 1200;
      f.frequency.setValueAtTime(c * 0.45, t);
      f.frequency.exponentialRampToValueAtTime(c * 1.6, t + d * 0.5);
      f.frequency.exponentialRampToValueAtTime(c * 0.6, t + d);
      const n = ctx.createBufferSource();
      n.buffer = noise();
      n.connect(f);
      f.connect(g);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5 * vol, t + d * 0.45);
      g.gain.linearRampToValueAtTime(0, t + d);
      const p = place(g, { x, z }, bus.sfx);
      n.start(t, Math.random(), d + 0.05);
      n.onended = () => {
        g.disconnect();
        p?.disconnect();
      };
    },
    tone(f, { dur = 0.3, time = dur, vol = 0.2, type = 'sine', attack = 0.004, x, z, bus: b = 'sfx', send = 0.3, delay = 0, to } = {}) {
      if (!live()) return;
      f = inKey(f);
      const t = ctx.currentTime + LEAD + delay,
        s = ctx.createOscillator(),
        g = gain(0);
      s.type = type;
      s.frequency.setValueAtTime(f, t);
      if (to) s.frequency.exponentialRampToValueAtTime(to, t + time);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0005, t + time);
      s.connect(g);
      const p = place(g, { x, z }, bus[b]),
        sg = gain(send, sendBus);
      (p || g).connect(sg);
      s.start(t);
      s.stop(t + time + 0.02);
      s.onended = () => {
        g.disconnect();
        p?.disconnect();
        sg.disconnect();
      };
    },

    // --- the whole picture ----------------------------------------------------------------------------------------------
    /** the music steps back for a moment: that is what makes a blow big */
    duck(amount = 0.5, sec = 0.4) {
      if (stopped) return;
      const t = ctx.currentTime,
        g = musicDuck.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1 - clamp(amount), t, 0.012);
      g.setTargetAtTime(1, t + Math.min(0.12, sec * 0.3), sec * 0.45);
    },
    /** somebody speaks (or not any more): dB that room and music give up around 2 kHz */
    window(db = 0) {
      win.gain.setTargetAtTime(-db, ctx.currentTime, db ? 0.05 : 0.22);
    },
    /** everything as if through cloth, then it opens again */
    muffle(amount = 0.7, sec = 0.6) {
      const t = ctx.currentTime,
        f = world.frequency,
        to = 20000 * Math.pow(0.02, clamp(amount));
      f.cancelScheduledValues(t);
      f.setTargetAtTime(to, t, 0.015);
      f.setTargetAtTime(deep ? 1400 : 20000, t + sec * 0.5, sec * 0.35);
    },
    /** stays muffled until switched off (pause, slow motion) */
    deep(on, music = true) {
      deep = on;
      const t = ctx.currentTime;
      for (const f of music ? [world.frequency, musicLP.frequency] : [world.frequency]) {
        f.cancelScheduledValues(t);
        f.setTargetAtTime(on ? 900 : 20000, t, on ? 0.06 : 0.14);
      }
    },
    /** somebody has put out the light: the music goes under (only its lowest notes are left), the room stays as near as it was */
    dusk(on) {
      if (stopped || deep) return;
      const t = ctx.currentTime,
        f = musicLP.frequency;
      f.cancelScheduledValues(t);
      f.setTargetAtTime(on ? 330 : 20000, t, on ? 0.16 : 0.05);
    },
    /** everything stops dead: no music, the room far away as if under water. Only the bus 'ui' is near. When it is switched off, all of it is back at once, with the blow */
    stop(on) {
      if (on === stopped) return;
      stopped = deep = on;
      const t = ctx.currentTime,
        set = (a, v, tau) => {
          a.cancelScheduledValues(t);
          tau ? a.setTargetAtTime(v, t, tau) : a.setValueAtTime(v, t);
        };
      if (on) {
        set(musicDuck.gain, 0, 0.014);
        set(hush.gain, 0.3, 0.02);
        set(world.frequency, 800, 0.02);
      } else {
        set(musicDuck.gain, 1, 0.05);
        set(hush.gain, 1);
        set(world.frequency, 20000);
        set(musicLP.frequency, 20000, 0.05);
      }
    },
    /** nearly gone: a heart, slower and heavier the less is left */
    lowLife(on) {
      if (on === !!heart) return;
      if (!on) {
        clearInterval(heart);
        heart = null;
        return;
      }
      const beat = () => {
        if (!live() || G.time.paused) return;
        A.thump(2, { vol: 0.5 });
        A.thump(1, { vol: 0.55, delay: 0.17 });
      };
      beat();
      heart = setInterval(beat, 860);
    },
  };
  let deep = false,
    stopped = false,
    heart = null,
    nz = null,
    bw = null;
  const body = () => (bw ||= ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.42, 0.3, 0.16, 0.1, 0.06]))); // a few overtones: small loudspeakers can't play the lowest note, the ear adds it
  function noise() {
    if (nz) return nz;
    nz = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nz.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return nz;
  }

  // the browser lets us speak after the first key or click
  const wake = () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  for (const e of ['pointerdown', 'keydown', 'pointerup', 'touchend']) addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });
  wake();
  A.wake = wake;
  setRoom('table');
  return A;
}
