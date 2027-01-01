// Every fight event -> sound. audio.js calls createFightAudio(G, A) once; the engine and its samples: engine.js, notes/audio/build.py.
//   Rules: a blow = body (thump) + matter (wood, brass) + air (whoosh before it). The weight decides how many layers.
//   The GLINT always sounds the same, always 0.24 s before a blow lands: you can dodge with your eyes shut. (And in the blindfold mode you do.)
//   Every power has a sound of its own, on both sides: you hear what your choice did. And whatever stays (fire, poison, turning blades) is one loop, heard from its nearest place.
import { fx, fz, yawOf, TAU } from '../fight/sim/util.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export function createFightAudio(G, A) {
  const warns = new Map(),
    runs = new Map(),
    held = { fire: null, poison: null, blades: null, crown: null },
    quiet = new Map();
  let S = null,
    lastHit = 0,
    lastStep = 0,
    run = null,
    walls = 0,
    wallT = 0,
    over = true,
    owed = false,
    held2 = false,
    dusk = false,
    spun = 0;
  const say = (n, o) => {
    try {
      return A.play(n, o);
    } catch (e) {
      if (!say.w) {
        say.w = 1;
        console.warn('[fight audio]', n, e.message);
      }
    }
  };
  const at = (e, o = {}) => ({ x: e?.x, z: e?.z, ...o }),
    now = () => G.time?.rt || 0,
    stop = (m, f) => {
      for (const h of m.values()) h?.stop?.(f);
      m.clear();
    };
  const once = (k, sec) => {
    const t = now();
    if (t - (quiet.get(k) ?? -99) < sec) return false;
    quiet.set(k, t);
    return true;
  }; // not more often than every sec seconds
  const stepOf = { p: 'step', b: 'step', q: 'step', n: 'hoof', r: 'stepheavy', k: 'stepking' };
  const swingOf = { p: 'swing', b: 'swing', q: 'blade', n: 'swingheavy', r: 'swingheavy', k: 'kingsweep' };
  const matter = (id) => {
    const L = G.flow?.room?.colliders || G.flow?.ft?.room?.colliders;
    const c = L?.find?.((x, i) => (x.id ?? i) === id);
    return c?.prop?.kind || 'stone';
  };
  // everybody has his own string, the queen the thickest: C#, D#, F#, A#
  const CORD = { q: 0.749, r: 0.841, b: 1, n: 1.26 };
  // from which side of the room an army is heard
  const side = ({ dx = 0, dz = 0 }, o = {}) => ({ x: -dx * 12, z: -dz * 12, ...o });

  const H = {
    start() {
      S = G.flow?.ft?.sim || window.FT?.sim || S;
      over = false;
      run = null;
      quiet.clear();
    },
    // ---------------------------------------------------------------- air
    swing({ ent: e, power = 1, kind, move, charge }) {
      if (move === 'enter' || kind === 'bolt') return;
      const mine = e.role === 'hero',
        p = Math.max(1, Math.round(power));
      if (e.kind === 'k') {
        say(move === 'slam' ? 'swingheavy' : 'kingsweep', at(e, { rate: 0.7 }));
        return;
      }
      if (move === 'cannon') {
        say('cannon', at(e));
        A.thump(4, at(e));
        return;
      }
      if (move === 'fan') {
        say('fan', at(e));
        return;
      }
      A.whoosh({ power: p, x: e.x, z: e.z });
      say(
        p >= 3 ? 'swingheavy' : swingOf[e.kind] || 'swing',
        at(e, { vol: (mine ? (p < 3 ? 1.4 : 1.05) : 0.9) * (0.6 + 0.12 * p), rate: e.big ? 0.75 : charge > 0.9 ? 0.85 : 1 }),
      );
      if (kind === 'cut' && p < 3 && e.kind !== 'p') say('blade', at(e, { vol: mine ? 0.6 : 0.35 }));
    },
    dash({ ent: e }) {
      say('dash', at(e, { vol: e.role === 'hero' ? 0.75 : 0.6, rate: e.kind === 'r' ? 0.75 : e.kind === 'n' ? 0.88 : 1 }));
      if (e.kind === 'n') say('hoof', at(e, { vol: 0.6 }));
    },
    leap({ ent: e, big }) {
      say(e.kind === 'n' ? 'knightleap' : 'dash', at(e, { rate: big ? 0.8 : 1 }));
      if (e.kind === 'n' && Math.random() < 0.5) say('snort', at(e, { vol: 0.7 }));
    },
    line({ ent: e, ult }) {
      say('line', at(e, { vol: ult ? 0.55 : 0.9 }));
    },
    chargeGo({ ent: e }) {
      runs.get(e.id)?.stop?.(0.05);
      const h = say('charge', at(e));
      if (h) runs.set(e.id, h);
    },
    // ---------------------------------------------------------------- matter
    hit(v) {
      const { dst, src, power: p, lethal, crit, kind } = v,
        hero = dst.role === 'hero',
        o = at(v),
        t = now(),
        burst = t - lastHit < 0.05;
      lastHit = t;
      const w = lethal ? 4 : p;
      A.thump(w, { ...o, vol: burst ? 0.6 : 1 });
      const cuts = lethal && !hero && p < 4; // the blow that kills an ordinary piece is short and dry: the long sound belongs to the body that lands (crash)
      say(cuts ? 'heavy' : w >= 4 ? 'massive' : w >= 3 ? 'heavy' : 'hit', {
        ...o,
        vol: (hero ? 1 : cuts ? 1.1 : 0.85) * (burst ? 0.6 : 1),
        rate: hero ? 0.9 : dst.kind === 'r' || dst.kind === 'k' ? 0.85 : 1,
      });
      if (cuts) say('pwood', { ...o, vol: 2.2, rate: 0.62 });
      if (w >= 2 && !burst) say('splinters', { ...o, vol: lethal && !hero ? 0.45 : 0.3 + 0.15 * w });
      if (kind === 'bolt') say('boltin', { ...o, vol: 0.7 });
      if (kind === 'cut' && src?.kind === 'q') say('blade', { ...o, vol: 0.5 });
      if (kind === 'hoof') say('hoof', { ...o, vol: 0.8, rate: 0.8 });
      if (crit === 'riposte' || crit === 'discovered') say('parry', { ...o, vol: 0.9, rate: 0.9 });
      else if (crit === 'swindle') {
        say('thread', { ...o, vol: 0.85, rate: 1.4 });
        A.tone(932, { ...o, vol: 0.09, dur: 0.07, type: 'triangle' });
        A.tone(1397, { ...o, vol: 0.09, dur: 0.16, delay: 0.05 });
      } else if (crit === 'diagonal' && p < 3) A.tone(1318, { ...o, vol: 0.1, dur: 0.12 });
      else if (crit === 'smothered') say('block', { ...o, vol: 0.8, rate: 0.6 });
      if (hero) {
        A.muffle(0.35 + 0.14 * p, 0.3 + 0.12 * p);
        A.duck(0.4 + 0.1 * p, 0.4);
      } else if (lethal) A.duck(0.8, 1.2);
      else if (w >= 3) A.duck(0.35, 0.25);
    },
    block({ x, z, dst, wall }) {
      say('block', { x, z, vol: 0.95, rate: wall ? 0.8 : dst?.kind === 'k' ? 0.6 : 1 });
      A.thump(1, { x, z, vol: 0.6 });
    },
    guardBreak(v) {
      say('armor', at(v));
      say('block', at(v, { rate: 0.65 }));
      A.thump(3, at(v));
    },
    armorBreak({ ent: e }) {
      say('armor', at(e, { vol: 0.8 }));
    },
    stagger({ ent: e }) {
      say(e.kind === 'k' ? 'groan' : 'armor', at(e, { vol: 0.5, rate: 0.8 }));
    },
    death({ ent: e, topple }) {
      runs.get(e.id)?.stop?.(0.1);
      if (topple) return;
      say('ropecut', at(e, { vol: 0.7, rate: 1.4 }));
      say('hear_' + e.kind, at(e, { vol: 0.8, rate: 0.78, delay: 0.05 }));
    }, // the strings are cut, the breath goes out of him; he breaks where he lands: crash()
    shell({ ent: e }) {
      say('shell', at(e));
      A.thump(4, at(e));
      A.muffle(0.7, 0.9);
    },
    pinned({ ent: e }) {
      say('armor', at(e, { rate: 0.7 }));
      say('block', at(e, { rate: 0.55, vol: 0.8, delay: 0.05 }));
    },
    land({ ent: e, x, z, power: p, kind, r = 3 }) {
      const o = { x, z },
        k = e?.kind || (kind === 'knight' ? 'n' : null);
      if (kind === 'hand') {
        A.thump(3, { ...o, vol: 0.8 });
        say('psoft', { ...o, vol: 2.2, rate: 0.5 });
        say('fistrock', { ...o, vol: 0.5, rate: 0.72 });
        say('hit', { ...o, vol: 0.45, rate: 0.6 });
        return;
      } // a flat hand, as big as a door, comes down on marble
      if (kind === 'thrown') {
        A.thump(4, o);
        A.places.land(x, z, 4);
        say('pwood', { ...o, vol: 2.4, rate: 0.6 });
        say('splinters', { ...o, vol: 0.9, rate: 0.8 });
        say('hear_' + (S?.hero?.kind || 'p'), { ...o, vol: 1.1, rate: 0.86, delay: 0.16 });
        [
          [0.2, 0.9, 0.9],
          [0.36, 1.06, 0.55],
          [0.47, 1.2, 0.32],
          [0.55, 1.3, 0.18],
        ].forEach(([d, q, w]) => {
          say('pmetal', { x: x + 0.9, z: z + 0.5, delay: d, rate: q, vol: w });
          say('pwood', { x: x + 0.9, z: z + 0.5, delay: d, rate: 1.2 * q, vol: 0.8 * w });
        });
        A.muffle(0.7, 0.8);
        return;
      } // you: hard, and what you carry clatters after you
      if (kind === 'censer') {
        say('blast', { ...o, vol: 0.6, rate: 1.2 });
        say('ignite', { ...o, vol: 0.9 });
        return;
      }
      if (kind === 'spikes') {
        say('spikes', o);
        A.thump(2, o);
        return;
      }
      if (kind === 'blast' || kind === 'gift') {
        A.thump(p, o);
        if (r > 5) say('massive', { ...o, vol: 0.8 });
        say('blast', { ...o, vol: Math.min(1, 0.55 + 0.1 * r), rate: r > 4 ? 0.85 : 1.05 });
        return;
      }
      if (kind === 'spin') {
        say('blade', { ...o, rate: 0.8 });
        say('swingheavy', o);
        return;
      }
      const small = r < 2.5 || (k === 'n' && e?.role === 'hero' && e.mv?.name === 'light3'); // his third stroke is hooves, dry and short: the great slam belongs to his leap
      A.thump(p, small ? { ...o, vol: 0.7 } : o);
      if (k === 'n') {
        say('knightslam', small ? { ...o, vol: 0.55, rate: 1.12 } : o);
        if (small) say('hoof', { ...o, vol: 0.9, rate: 0.78 });
      } else if (k === 'k') say('kingslam', o);
      else say(p >= 4 ? 'massive' : 'heavy', { ...o, vol: 0.7, rate: 0.85 });
      A.places.land(x, z, p);
    },
    wallHit({ ent: e, x, z, power: p, crash }) {
      runs.get(e?.id)?.stop?.(0.05);
      say('crash', { x, z, vol: crash || p >= 4 ? 1 : 0.6, rate: e?.kind === 'r' ? 0.85 : 1 });
      A.thump(p, { x, z });
    },
    // what stands in the room is of wood, iron or stone, and you hear which
    propHit(v) {
      const m = matter(v.id),
        p = Math.min(1, 0.45 + 0.15 * (v.power || 1));
      if (m === 'wood') {
        say('pwood', at(v, { rate: 0.72, vol: 2 * p }));
        say('hit', at(v, { rate: 1.25, vol: 0.4 * p }));
      } else if (m === 'iron') {
        say('pmetal', at(v, { rate: 0.7, vol: 1.9 * p }));
        say('block', at(v, { rate: 0.6, vol: 0.6 * p }));
      } else {
        say('block', at(v, { rate: 0.7, vol: 0.55 }));
        say('pchina', at(v, { rate: 0.5, vol: 0.5 * p }));
      }
      A.thump(1, at(v, { vol: 0.6 * p }));
    },
    propBreak(v) {
      const m = matter(v.id);
      A.thump(3, at(v));
      if (m === 'wood') {
        say('splinters', at(v, { rate: 0.8, vol: 1.6 }));
        say('pwood', at(v, { rate: 0.55, vol: 2.6 }));
        say('pwood', at(v, { rate: 0.8, vol: 1.7, delay: 0.16 }));
        say('pwood', at(v, { rate: 1.1, vol: 1.1, delay: 0.34 }));
        say('hit', at(v, { rate: 0.8, vol: 0.5 }));
      } else if (m === 'iron') {
        say('pmetal', at(v, { rate: 0.5, vol: 2.2 }));
        say('block', at(v, { rate: 0.5, vol: 1 }));
        say('crownroll', at(v, { rate: 0.8, vol: 0.9, delay: 0.14 }));
      } else say('column', at(v));
    },
    // ---------------------------------------------------------------- feet
    step({ ent: e, x, z }) {
      const mine = e.role === 'hero',
        t = now();
      if (mine) {
        if (t - lastStep < 0.12) return;
        lastStep = t;
      }
      const V = S?.blind ? (mine ? 0.16 : e.side === 'b' ? 1.15 : 0.3) : mine ? 0.5 : e.role === 'enemy' ? 0.42 : 0.25;
      A.places.step(e.kind, x, z, V * (e.kind === 'r' ? 1.4 : 1), e.big ? 0.75 : 1);
    },
    spawn({ ent: e }) {
      say('statuefar', at(e, { vol: 0.6, rate: 1.3 }));
      say('stepheavy', at(e, { vol: 0.5, rate: 1.2, delay: 0.12 }));
    },
    // ---------------------------------------------------------------- it's coming
    telegraph(T) {
      if (T.side !== 'b' || T.opening) return;
      const o = T.owner || T,
        far = T.support || T.decree;
      const h = A.warn({
        time: Math.max(0.1, T.left),
        x: far ? T.px : o.x,
        z: far ? T.pz : o.z,
        heavy: !!T.heavy,
        kind: far ? 'far' : T.owner?.kind || 'p',
        vol: (T.decree ? 0.5 : T.square ? 0.4 : 1) * (S?.blind ? 1.6 : 1),
      });
      if (h) warns.set(T.id, h);
      if (T.aim) say('aim', at(o, { vol: 0.8 }));
    },
    telegraphEnd({ id, fired }) {
      const h = warns.get(id);
      warns.delete(id);
      if (!fired) h?.stop?.(0.08);
    },
    notYet() {
      if (once('notyet', 0.22)) {
        say('nope', { bus: 'ui', send: 0, vol: 0.5, rate: 1.5 });
        say('tick', { bus: 'ui', send: 0, vol: 0.8, rate: 0.7 });
      }
    }, // the button was heard, it can't answer yet
    tell({ ent: e, power: p, ray }) {
      if (ray && S) {
        A.glint({ x: S.hero.x, z: S.hero.z, power: 1 });
        say('swingheavy', at(S.hero, { delay: 0.14, vol: 0.7, rate: 0.85 }));
      } else A.glint({ x: e.x, z: e.z, power: p });
    },
    lock({ ent: e, tele }) {
      if (tele.aim) say('aim', at(e, { vol: 0.6, rate: 1.25 }));
    },
    dodge({ ent: e }) {
      say('dodge', at(e));
      A.muffle(0.55, 0.42);
      A.duck(0.5, 0.5);
    },
    charged({ ent: e, free, n = 1 }) {
      if (free) {
        const k = 2 ** (Math.min(5, n - 1) / 6);
        say('press', at(e, { vol: 0.5, rate: 1.45 * k }));
        A.tone(554.4 * k, at(e, { vol: 0.13, dur: 0.12, type: 'triangle' }));
        A.tone(831.6 * k, at(e, { vol: 0.12, dur: 0.3, delay: 0.07 }));
        return;
      }
      A.tone(784, at(e, { vol: 0.16, dur: 0.25 }));
      A.tone(1175, at(e, { vol: 0.12, dur: 0.3, delay: 0.05 }));
    },
    // he drew back and did not strike: leather and a planted foot, and no flash (whoever listens for the flash is never fooled)
    // your stolen scarf comes loose and flies home: cloth, and three small lights on its way; round your neck it is warm again
    loose({ ent: e, time: T = 1.1, at: way }) {
      say('clothoff', at(e, { vol: 0.9 }));
      [
        [0.28, 370],
        [0.55, 554.4],
        [0.82, 740],
      ].forEach(([k, f]) => {
        const p = way?.(k) || [e.x, 1, e.z];
        A.tone(f, { x: p[0], z: p[2], vol: 0.1, time: 0.9, attack: 0.02, type: 'triangle', send: 0.6, delay: k * T });
        A.whoosh({ power: 1, x: p[0], z: p[2], vol: 0.35, time: 0.3 + k * 0.2 });
      });
      A.duck(0.5, T + 0.6);
    },
    scarfHome({ ent: e }) {
      say('clothon', at(e, { vol: 0.8, rate: 1.1 }));
      [185, 277.2, 370, 466.2, 554.4, 740].forEach((f, i) =>
        A.tone(f, {
          vol: 0.1 - i * 0.009,
          time: 2.6 - i * 0.16,
          attack: 0.05 + i * 0.025,
          type: i < 3 ? 'triangle' : 'sine',
          send: 0.7,
          delay: i * 0.03,
        }),
      );
      A.thump(2, at(e, { vol: 0.5 }));
    },
    ready({ ent: e }) {
      say('aim', at(e || S?.foe, { vol: 0.5 }));
    },
    feint({ ent: e, fell }) {
      say('armor', at(e, { vol: 0.55, rate: 1.35 }));
      say(stepOf[e.kind] || 'step', at(e, { vol: 0.8, rate: 0.9, delay: 0.03 }));
      if (fell) say('tick', { bus: 'ui', send: 0, vol: 0.7, rate: 0.6, delay: 0.1 });
    },
    // pawns in a chain: the iron flies over with him and pulls tight as he lands; whoever strikes the one in front makes it jerk; it breaks, and the links lie still half a second later
    cover({ ent: e, of: f, on }) {
      const o = { x: (e.x + (f?.x ?? e.x)) / 2, z: (e.z + (f?.z ?? e.z)) / 2 };
      if (!on) {
        if (once('uncover' + e.id, 0.3)) {
          say('chainoff', { ...o, vol: 1.7 });
          A.thump(1, { ...o, vol: 0.5 });
        }
      } else if (once('cover' + e.id, 1))
        say('chainon', { ...o, vol: 1.5, delay: Math.max(Math.abs(e.x), Math.abs(e.z)) > 11.2 ? 0.2 : 0 });
    },
    move({ ent: e, move }) {
      if (move === 'recapture') {
        const f = e.covers || e;
        say('chaintug', { x: (e.x + f.x) / 2, z: (e.z + f.z) / 2, vol: 0.95 });
        say('armor', at(e, { vol: 0.35, rate: 1.2 }));
      }
    },
    torn({ n, x, z }) {
      say('headroll', { x, z, vol: 1.5, delay: 0.3 });
      A.thump(2, { x, z, vol: 0.6, delay: 0.3 });
      if (n === 3) A.duck(0.5, 0.9);
    }, // one of the stone pawns in front of the castled king: his head rolls away
    heir({ ent: e }) {
      say('stepheavy', at(e, { vol: 0.9, rate: 0.85, delay: 0.05 }));
      say('place', at(e, { vol: 1.1, rate: 0.72, delay: 0.16 }));
      A.thump(3, at(e, { vol: 0.8, delay: 0.16 }));
      say('signaldn', at(e, { vol: 0.45, rate: 1.2, delay: 0.2 }));
    },
    // ---------------------------------------------------------------- shots
    beam({ ent: e, pts, power: p }) {
      say('shot', at(e, { vol: 0.75 + p * 0.07, rate: p >= 4 ? 0.8 : 1 }));
      A.thump(Math.min(3, Math.max(1, Math.round(p))), at(e));
      for (let i = 1; i < pts.length - 1; i++) say('ricochet', { x: pts[i][0], z: pts[i][1], vol: 0.7, delay: 0.03 * i });
    },
    shot({ proj: p }) {
      if (p.wave) {
        if (once('wave', 0.06)) {
          say('blade', at(p, { vol: 0.8, rate: 0.82 }));
          say('swingheavy', at(p, { vol: 0.35, rate: 1.5 }));
        }
        return;
      }
      if (p.kind === 'bolt') say('shot', at(p, { vol: 0.42, rate: 1.35 }));
      else if (p.kind === 'blade') say('blade', at(p, { vol: 0.5, rate: 1.15 }));
    },
    ricochet(v) {
      say('ricochet', at(v, { vol: 0.55 }));
    },
    longBeam({ pts, time }) {
      say('shot', { x: pts[0][0], z: pts[0][1], rate: 0.6 });
      pts.forEach((q, i) => i && i < pts.length - 1 && say('ricochet', { x: q[0], z: q[1], vol: 0.8, delay: (time * i) / pts.length }));
    },
    ring({ ring: r }) {
      A.whoosh({ power: 4, x: r.x, z: r.z });
    },
    lob(v) {
      A.whoosh({ power: 1, x: v.x0, z: v.z0 });
    },
    crack(v) {
      say('column', { x: v.x0, z: v.z0, vol: 0.6, rate: 0.7 });
    },
    ground({ x, z }) {
      say('groundfall', { x, z, send: 0.4, vol: 1.4 });
      say('splinters', { x, z, vol: 1.1, rate: 0.62 });
      A.thump(4, { x, z, vol: 0.7 });
      A.duck(0.65, 1.1);
    }, // a king has broken the floor: that place is gone
    // the giant lies there, and the small one goes up on him: three iron steps, the air, and up there his weapon goes to the sky. That chord is the biggest of the level, and it grows from king to king
    climb({ ent: e }) {
      say('climbup', at(e, { vol: 0.8 }));
    },
    peak({ x, z }) {
      say('peakland', { x, z, vol: 0.9 });
      A.thump(3, { x, z, vol: 0.8 });
      say('peak' + (S?.level || 1), { vol: 1, delay: 0.26, send: 0.3, spread: 0 });
      A.duck(0.8, 2.6);
    },
    zone({ zone: z }) {
      if (z.shape === 'board' || z.trail) return;
      if (z.kind === 'poison') say('poison', at(z, { vol: 0.8 }));
      else if (once('zone', 0.08)) say('ignite', at(z, { vol: z.kind === 'ember' ? 0.45 : 0.75 }));
    }, // (it goes on burning: update)
    // ---------------------------------------------------------------- half of him is gone, and he changes the game (turns.js). One drum for all of them, then his own voice
    turn({ ent: e }) {
      say('turn', at(e, { send: 0.4 }));
      say('turn' + e.kind, at(e, { delay: 0.22, send: 0.4 }));
      A.thump(4, at(e));
      A.duck(0.8, 1.2);
      A.muffle(0.4, 0.6);
    },
    colour() {
      say('blaze');
      A.thump(3);
      A.duck(0.5, 0.8);
    },
    wallUp({ col: c }) {
      const t = now();
      if (t - wallT > 0.4) walls = 0;
      wallT = t;
      say('wallrise', at(c, { delay: 0.05 * walls++, vol: 1 - 0.12 * walls, rate: 1.06 - 0.06 * walls }));
      A.thump(3, at(c, { vol: 0.5, delay: 0.05 * walls }));
    },
    ram({ on, ent: e, x, z }) {
      if (on === 'go') {
        say('fistrock', at(e, { vol: 1.25, rate: 0.85 }));
        say('heavy', at(e, { vol: 0.9, rate: 0.7 }));
        A.thump(4, { x, z, vol: 0.9 });
        A.duck(0.75, 0.9);
      } else {
        say('crash', { x, z, vol: 1, rate: 0.9 });
        A.thump(4, { x, z });
      }
    }, // (between the two it grinds: around)
    wallDown(v) {
      if (v?.over) return;
      if (once('down', 0.3)) {
        say('column', { vol: 0.7, rate: 0.8 });
        say('roomrise', { vol: 0.3, rate: 0.8 });
      }
    },
    rays({ rays: r }) {
      say('turnq', at(r, { vol: 0.6, rate: 1.1 }));
      A.whoosh({ power: 4, x: r.x, z: r.z });
    },
    promoRun({ on, ent: e, z }) {
      run = on ? { e, z0: e.z, z1: z, t: 0, n: 0 } : null;
      if (on) say('horn', at(e, { vol: 0.55, rate: 1.4 }));
    },
    // the last rank is lit for you: a shimmer that climbs while you stand on it (update), and then you are the queen
    lastRank({ on }) {
      if (on) {
        say('cloudon', { vol: 1.2, rate: 1.26 });
        [740, 1108.7, 1480].forEach((f, i) => A.tone(f, { vol: 0.07, dur: 0.9, delay: 0.1 + 0.12 * i }));
      }
    },
    promote({ ent: e, hero }) {
      run = null;
      if (hero) {
        say('choir', { vol: 1 });
        say('crownup', { vol: 0.9 });
        say('brilliant', { vol: 0.9, delay: 0.1 });
        A.thump(4);
        A.duck(0.9, 2.4);
        A.muffle(0.3, 0.5);
        return;
      }
      say('darkcrown', at(e));
      A.thump(4, at(e));
      A.duck(0.9, 1.8);
      A.muffle(0.45, 0.9);
    },
    // ---------------------------------------------------------------- the powers, yours and theirs (effects.js)
    fx({ kind, x, z }) {
      const o = { x, z };
      if (kind === 'fire') {
        say('fire', { ...o, vol: 0.55, rate: 1.3 });
        say('ignite', { ...o, vol: 0.8 });
      } else if (kind === 'echo') say('thread', { ...o, vol: 0.9, rate: 0.8 });
      else if (kind === 'spikes') {
        if (once('spikes', 0.1)) say('spikes', o);
      } else if (kind === 'halt') say('halt', o);
      else if (kind === 'turk') {
        say('press', { ...o, vol: 0.32, rate: 0.72 });
        say('armor', { ...o, vol: 0.14, rate: 1.75 });
      } else if (kind === 'stood') {
        say('block', { ...o, vol: 0.75, rate: 0.6 });
        A.thump(2, { ...o, vol: 0.6 });
      }
    },
    dot({ ent: e, kind }) {
      if (once(kind + e.id, 0.8)) say(kind === 'poison' ? 'poison' : 'ignite', at(e, { vol: e.role === 'hero' ? 1 : 0.7 }));
    },
    chip({ dst: e, kind, x, z }) {
      if (kind === 'flag') return;
      const hero = e.role === 'hero',
        o = { x, z };
      if (kind === 'zugzwang') {
        say('press', { ...o, vol: hero ? 1 : 0.45, rate: hero ? 0.8 : 1.2 });
        if (hero) A.tone(277, { ...o, vol: 0.12, dur: 0.18, type: 'triangle' });
      } else if (once('chip' + e.id, 0.3)) say('sizzle', { ...o, vol: hero ? 1 : 0.4, rate: kind === 'poison' ? 0.62 : 1 });
      if (hero) A.muffle(0.2, 0.18);
    },
    arc({ x0, z0, x1, z1 }) {
      say('thread', { x: x0, z: z0, vol: 0.8 }).move?.(x1, z1);
    },
    decoy(v) {
      say('decoy', at(v));
    },
    burst(v) {
      say('burst', at(v));
      A.thump(3, at(v, { vol: 0.7 }));
    },
    gift({ ent: e, time }) {
      for (let i = 0; i < 6; i++) A.tone(1760, at(e, { vol: 0.07, dur: 0.05, delay: time * (1 - (1 - i / 6) ** 1.6) }));
    },
    wall({ broken, up }) {
      if (broken) {
        say('column', { vol: 0.8 });
        say('parry', { vol: 0.6 });
        say('block', { rate: 0.6 });
      } else if (up) say('shieldup', { vol: 0.8 });
    },
    foeWall({ ent: e, up }) {
      if (up) {
        say('shieldup', at(e, { rate: 0.8 }));
        say('wallrise', at(e, { vol: 0.4, rate: 1.2 }));
      } else {
        say('column', at(e));
        say('armor', at(e, { rate: 0.8 }));
        A.thump(3, at(e));
      }
    },
    // two powers that found each other
    corner({ x, z, n }) {
      if (!n) {
        if (once('cornerOff', 1)) A.tone(277.2, { vol: 0.05, dur: 0.5, type: 'triangle' });
        return;
      }
      const o = { x, z };
      say('place', { ...o, vol: 0.55 + 0.1 * n, rate: 0.95 + 0.17 * n });
      A.tone([554.4, 740, 1108.7][n - 1], { ...o, vol: 0.05 + 0.025 * n, dur: 0.3 + 0.12 * n, delay: 0.02 });
    },
    triangle({ pts, n }) {
      const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3,
        cz = (pts[0][1] + pts[1][1] + pts[2][1]) / 3,
        o = { x: cx, z: cz };
      pts.forEach(([x, z], i) => {
        say('gem', { x, z, vol: 0.9, rate: [0.8, 1, 1.26][i], delay: 0.035 * i });
        A.tone([554.4, 740, 1108.7][i], { x, z, vol: 0.13, dur: 1.1, delay: 0.035 * i, send: 0.5 });
      });
      say('parry', { ...o, vol: 0.6, rate: 0.75, delay: 0.11 });
      if (n) {
        say('halt', { ...o, delay: 0.12 });
        A.thump(3, { ...o, delay: 0.11 });
        A.duck(0.5, 0.6);
      }
    },
    storm({ time: T = 1.35, z0 = 13.5, z1 = -13.5 }) {
      // a whole row of pawns: feet, and wood on wood
      say('horn', { vol: 0.8, rate: 1.26 });
      A.thump(3, { vol: 0.8 });
      const N = 34;
      for (let i = 0; i < N; i++) {
        const u = i / N,
          o = { x: -11 + 22 * Math.random(), z: z0 + (z1 - z0) * u, delay: T * u + 0.03 * Math.random() };
        say(i % 5 === 2 ? 'stepheavy' : 'step', { ...o, vol: 1.25, rate: 0.85 + 0.4 * Math.random(), send: 0.2 });
        if (i % 6 === 3) say('block', { ...o, vol: 0.7, rate: 1.3 + 0.3 * Math.random() });
        if (i % 6 === 0) A.thump(2, { ...o, vol: 0.75 });
      }
      A.whoosh({ power: 4, x: 0, z: 0, time: T });
      A.duck(0.5, T);
    },
    paid({ ent: e, n = 10 }) {
      const k = clamp(n / 40);
      say('massive', at(e, { vol: 0.55 + 0.35 * k }));
      A.thump(4, at(e));
      [0, 0.05, 0.11, 0.19].forEach((d, i) => say('gem', at(e, { vol: 0.6 - 0.09 * i, rate: 1.5 - 0.16 * i, delay: d })));
      say('crownroll', at(e, { vol: 0.8, rate: 1.7, delay: 0.1 }));
      A.tone(370, at(e, { vol: 0.12, dur: 0.5 }));
      A.tone(554.4, at(e, { vol: 0.1, dur: 0.6, delay: 0.03 }));
    },
    immortal({ ent: e }) {
      say('immortal', at(e));
      A.thump(4, at(e));
      A.muffle(0.8, 1.1);
      A.duck(0.95, 2.4);
    },
    rage({ ent: e }) {
      say('rage', at(e));
      A.thump(3, at(e));
      A.duck(0.5, 0.7);
    },
    pickup() {
      say('yogurt', { vol: 1, delay: 0.1 });
    },
    cloud({ on }) {
      say(on ? 'cloudon' : 'cloudoff', { vol: 0.9 });
    },
    takeback() {
      for (let i = 0, t = 0; i < 7; i++, t += 0.11 - i * 0.008) A.play('tick', { vol: 0.8, delay: t, spread: 0.02 });
      say('pushout', { vol: 0.4, rate: 1.8 });
    },
    // somebody looks on and writes your game down: a pen, and the note it gets
    mark({ glyph: g, wait = 0 }) {
      const q = { bus: 'ui', send: 0.12 },
        n = (f, d, v = 0.055) => A.tone(f, { ...q, vol: v, dur: 0.42, delay: wait + d });
      say(g === '!!' ? 'pen2' : g[0] === '?' ? 'penq' : 'pen1', { ...q, vol: 0.9, delay: wait });
      if (g === '!!') {
        n(1108.7, 0.14);
        n(1480, 0.38);
      } else if (g === '!') n(1108.7, 0.17);
      else if (g === '!?') {
        n(740, 0.17);
        n(1108.7, 0.28);
      } else if (g === '?!') {
        n(740, 0.3);
        n(554.4, 0.4);
      } else if (g === '??') {
        n(277.2, 0.3, 0.09);
        n(207.7, 0.44, 0.09);
      } else n(277.2, 0.3, 0.08);
    },
    // ---------------------------------------------------------------- the armies
    support({ side: s, dx, dz, back, kind }) {
      if (back) say('cordsnap', side({ dx, dz }, { vol: S?.blind ? 1.35 : 1, rate: CORD[kind] || 1, spread: 0.01, send: 0.35 }));
      say(s === 'w' ? 'horn' : 'statuefar', side({ dx, dz }, { vol: s === 'w' ? 0.75 : back ? 0.6 : 0.9, delay: back ? 0.09 : 0 }));
    },
    supportNew(e) {
      if (!e.first) say(e.side === 'w' ? 'signalup' : 'signaldn', side(e));
    },
    supportGone(e) {
      if (e.killed) say('statuefar', side(e, { vol: 0.7, rate: 1.25 }));
    },
    noCall() {
      say('nope', { vol: 0.8 });
    },
    supportFire({ kind, pts }) {
      const o = { x: pts[0][0], z: pts[0][1] };
      if (kind === 'b') say('shot', { ...o, rate: 0.7 });
      else say('cannon', o);
      A.thump(4, { x: 0, z: 0, vol: 0.8 });
    },
    decreeFire({ pts }) {
      say('cannon', { x: (pts[0][0] + pts[1][0]) / 2, z: (pts[0][1] + pts[1][1]) / 2, vol: 0.55, rate: 1.15 });
    },
    ladder({ z }) {
      say('charge', { x: 0, z, vol: 0.6 });
      A.thump(3, { x: 0, z });
    },
    supportReady({ side: s, back, kind, x, z }) {
      if (s === 'w') {
        A.tone(554.4, { vol: 0.07, dur: 0.16 });
        A.tone(740, { vol: 0.07, dur: 0.3, delay: 0.09 });
      } else if (back && !S?.boss)
        say('cordup', { x: x * 0.4, z: z * 0.4, vol: S?.blind ? 2.8 : 1.6, rate: CORD[kind] || 1, spread: 0.01, send: 0.3 }); // THEY TAKE BACK (sim/support.js): out there, where he stands, a low string is drawn tight. In the dark it goes on humming (around()); strike, and it slaps back onto the wood
    },
    // one of yours owes you one (sim/favour.js). The blow that would have been your last hangs in the air, and everything stops dead: only your breath, and cloth in the wind. Then he comes the way his kind comes,
    // from where he stood, with the four notes he was given together with your colour, one after the other. It is he who meets the blow, and with it the music is back. At the end the last two of the four: you are even
    favour({ n, kind: k, x0 = 0, z0 = 0, x1 = 0, z1 = 0, way = 0.4, x, z }) {
      const Q = { bus: 'ui', send: 0.3 },
        to = { x: x1, z: z1 },
        on = (u, o) => ({ ...Q, x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, delay: way * u, ...o });
      if (n === 'call') {
        owed = true;
        stop(warns, 0.03);
        stop(runs, 0.03);
        A.lowLife(false);
        A.stop(true);
        say('clothoff', { ...Q, vol: 0.9, rate: 0.85, delay: 0.05 });
        say('hear_' + (S?.hero?.kind || 'p'), { ...Q, vol: 1.1, rate: 1.08, delay: 0.1 });
      } else if (n === 'come') {
        const N = { p: 6, n: 5, r: 4 }[k] || 0;
        for (let i = 0; i < N; i++) say(stepOf[k], on(i / N, { vol: 1.5, rate: 0.95 + (0.25 * i) / N }));
        if (k === 'n') {
          say('knightleap', on(0.1, { vol: 0.9 }));
          say('snort', on(0.3, { vol: 0.8 }));
        } else if (k === 'r') say('charge', on(0, { vol: 1.1 })).move(x1, z1);
        else if (k !== 'p') {
          say('line', on(0, { vol: 1.2, rate: k === 'q' ? 1 : 1.12 })).move(x1, z1);
          say('blade', on(0.55, { vol: 0.6 }));
        }
        [
          [277.2, 0.15],
          [415.3, 0.15],
          [554.4, 0.14],
          [831, 0.11],
        ].forEach(([f, v], i) =>
          A.tone(f, { ...Q, vol: v, time: 1.7 - 0.2 * i, attack: 0.008, type: i ? 'sine' : 'triangle', send: 0.6, delay: way * i * 0.27 }),
        );
        say('swingheavy', on(0.6, { vol: 0.8, rate: 1.1 }));
      } else if (n === 'hit') {
        owed = false;
        A.stop(false);
        say('massive', { ...to, vol: 1 });
        say('parry', { ...to, vol: 1, rate: 0.8 });
        say('armor', { ...to, vol: 0.9, rate: 0.9 });
        A.thump(4, to);
        [185, 277.2, 370, 466.2, 554.4, 740].forEach((f, i) =>
          A.tone(f, {
            vol: 0.13 - 0.014 * i,
            time: 2.5 - 0.2 * i,
            attack: 0.012 + 0.006 * i,
            type: i < 3 ? 'triangle' : 'sine',
            send: 0.7,
            delay: 0.03,
          }),
        );
      } else if (n === 'even') {
        say('clothon', { x, z, vol: 0.5, rate: 1.1 });
        A.tone(554.4, { x, z, vol: 0.09, time: 1.4, attack: 0.012, send: 0.6 });
        A.tone(831, { x, z, vol: 0.06, time: 1.6, attack: 0.012, send: 0.6, delay: 0.16 });
      }
    },
    // ---------------------------------------------------------------- the king
    check({ ent: e }) {
      say('groan', at(e));
      A.thump(4, at(e));
      A.duck(0.9, 1.6);
      A.muffle(0.4, 0.7);
    },
    mate() {
      A.duck(1, 4);
      A.muffle(0.8, 1.4);
    },
    // he picks you up. Five fingers as thick as beams close round you, the leather draws tight, your own wood creaks, and the floor is gone. Every stab is a knock on glazed clay, each one higher than the last;
    // the highest is always the same, and with it he lets go. Or his arm draws back, and the hall flies past
    grab({ on, ent: e, who, n = 1, need = 4, x, z, time = 0.44 }) {
      const h = who || S?.hero,
        o = { x: x ?? h?.x, z: z ?? h?.z },
        dark = S?.blind ? 1.3 : 1;
      if (on === 'take') {
        A.thump(4, { ...o, vol: 0.8 });
        say('clothon', { ...o, vol: 0.95 * dark, rate: 0.55 });
        [0, 1, 2, 3, 4].forEach((i) => {
          say('latch', { ...o, vol: (0.62 - 0.05 * i) * dark, rate: 0.62 - 0.035 * i, delay: 0.026 * i });
        });
        say('pwood', { ...o, vol: 1.5 * dark, rate: 0.5, delay: 0.1 });
        say('hear_' + (h?.kind || 'p'), { ...o, vol: 1.3 * dark, rate: 1.22, delay: 0.12 });
        A.whoosh({ power: 3, ...o, vol: 0.8, time: 0.6 });
        [
          [0.24, 0.92, 1.2],
          [0.66, 0.7, 1],
          [1.02, 1.08, 0.8],
        ].forEach(([d, q, v]) => say('creaklet', { ...o, vol: v * dark, rate: q, delay: d }));
        A.duck(0.75, time);
        A.deep?.(true);
        held2 = true;
      } else if (on === 'stab') {
        const L = [554.4, 740, 831, 932, 1109, 1480],
          f = L[clamp(L.length - 1 - (need - n), 0, L.length - 1)];
        say('pchina', { ...o, vol: 0.9 * dark, rate: (0.7 * f) / 554.4 });
        say('tock', { ...o, vol: 1.1 * dark, rate: 0.62 * (f / 554.4) ** 0.8 });
        A.tone(f, { ...o, vol: 0.11 * dark, dur: 0.22, type: 'triangle', send: 0.3 });
      } else {
        if (held2) {
          held2 = false;
          A.deep?.(false);
        }
        if (on === 'free') {
          say('latch', { ...o, vol: 0.8, rate: 0.55 });
          say('groan', at(e, { vol: 0.8, rate: 1.1, delay: 0.05 }));
          say('armor', { ...o, vol: 0.6, rate: 0.7, delay: 0.06 });
          [554.4, 740, 1108.7, 1480].forEach((f, i) => A.tone(f, { ...o, vol: 0.1, time: 1.1, attack: 0.006, delay: 0.03 * i, send: 0.5 }));
          A.whoosh({ power: 2, ...o, vol: 0.6, time: 0.45 });
        } else if (on === 'throw') {
          const y = { x: h?.x, z: h?.z };
          say('swingheavy', { ...y, vol: 1, rate: 0.6 });
          say('clothoff', { ...y, vol: 0.8, rate: 0.7 });
          A.whoosh({ power: 4, ...y, vol: 1.1 * dark, time })?.move?.(x, z);
          say('hear_' + (h?.kind || 'p'), { ...y, vol: 1.2 * dark, rate: 1.3, delay: 0.05 });
        } else if (on === 'miss') say('hear_k', at(e, { vol: 0.8 * dark, rate: 0.9, delay: 0.3 }));
      }
    },
    // ONE BLOW FOR EACH KING THAT ONLY HE HAS (sim/kings.js).   I: he draws his cloak round the lantern, the flame goes under, and the music with it: cloth, his breath, your heart. Then the shutter flies open. Or the flame leaps into his beard
    seal({ on, ent: e, time = 1, x, z }) {
      const o = { x: x ?? e.x, z: z ?? e.z };
      if (on === 'cover') {
        say('clothoff', { ...o, vol: 1.2, rate: 0.62 });
        say('armor', { ...o, vol: 0.55, rate: 0.62 });
        say('clothon', { ...o, vol: 1.5, rate: 0.6, delay: 0.05 });
        say('creaklet', { ...o, vol: 1.6, rate: 0.75, delay: 0.1 });
        say('hear_k', { ...o, vol: 1, rate: 0.92, delay: 0.2 });
        say('lid', { ...o, vol: 0.55, rate: 0.6, delay: time * 0.72 });
        [740, 554.4, 415.3, 277.2].forEach((f, i) =>
          A.tone(f, { ...o, vol: 0.075, time: 0.7, attack: 0.03, type: 'triangle', delay: time * 0.24 * i, send: 0.5 }),
        );
        A.duck(0.55, time * 1.2);
      } else if (on === 'dark') {
        say('fireout', { ...o, vol: 1 });
        say('latch', { ...o, vol: 0.9, rate: 0.5 });
        A.thump(3, { ...o, vol: 0.8 });
        A.tone(138.6, { vol: 0.2, time: 2.6, attack: 0.02, type: 'triangle', send: 0.7 });
        A.dusk(true);
        dusk = true;
      } else {
        if (dusk) {
          dusk = false;
          A.dusk(false);
        }
        if (on === 'light') {
          say('lid', { ...o, vol: 0.9, rate: 0.9 });
          say('blaze', { ...o, vol: 0.75, rate: 1.15, len: 1.4 });
          say('ignite', { ...o, vol: 1, rate: 0.75 });
          [277.2, 554.4, 831].forEach((f, i) => A.tone(f, { ...o, vol: 0.1, time: 1.2, attack: 0.008, delay: 0.02 * i, send: 0.5 }));
        } else if (on === 'burn') {
          say('fire', { ...o, vol: 1 });
          say('blaze', { ...o, vol: 0.95, rate: 1.25, len: 1.6 });
          say('lid', { ...o, vol: 0.9, rate: 1.1 });
          say('groan', { ...o, vol: 0.9, rate: 1.3, delay: 0.08 });
          say('sizzle', { ...o, vol: 1, rate: 0.8, delay: 0.3 });
          for (let i = 0, d = 0.25; i < 13; i++, d += 0.05 + 0.13 * Math.random())
            say('spark', { ...o, vol: 0.9 * (1 - i / 16), rate: 1.1 + 0.7 * Math.random(), delay: d });
          {
            const h = A.loop('fireloop', { ...o, vol: 0.7, rate: 1.75, fade: 0.2 });
            setTimeout(() => h?.stop?.(0.6), 1250);
          } // (his beard has caught fire)
          [554.4, 740, 1108.7, 1480].forEach((f, i) =>
            A.tone(f, { ...o, vol: 0.11, time: 1.1, attack: 0.006, delay: 0.04 * i, send: 0.5 }),
          );
          A.duck(0.6, 0.8);
        }
      }
    },
    // II: he rams the sword into the floor, and stone answers all around you. Then steel goes into stone and stays there: a sword that sings, and somebody who tugs at it
    blockade({ on, ent: e, x, z }) {
      if (on !== 'plant') return;
      const o = at(e);
      say('blade', { ...o, vol: 0.9, rate: 0.6 });
      say('pmetal', { ...o, vol: 2, rate: 0.42, delay: 0.02 });
      say('fistrock', { ...o, vol: 1, rate: 0.7, delay: 0.02 });
      say('column', { ...o, vol: 0.6, rate: 0.75, delay: 0.05 });
      A.thump(4, o);
      say('roomrise', { x, z, vol: 0.4, rate: 1.2, delay: 0.15 });
      A.duck(0.5, 0.7);
    },
    stuck({ on, ent: e, n = 1, x, z }) {
      const o = { x: x ?? e.x, z: z ?? e.z };
      if (on === 'in') {
        say('boltin', { ...o, vol: 1, rate: 0.62 });
        say('fistrock', { ...o, vol: 1, rate: 0.9 });
        say('pmetal', { ...o, vol: 2, rate: 0.5 });
        A.thump(4, o);
        [
          [277.2, 2.4, 0.13],
          [831, 1.9, 0.08],
          [1480, 1.3, 0.05],
        ].forEach(([f, d, v]) => {
          A.tone(f, { ...o, vol: v, time: d, attack: 0.004, type: 'triangle', send: 0.5 });
          A.tone(f, { ...o, vol: v * 0.8, time: d * 0.9, attack: 0.004, delay: 0.06, send: 0.5 });
        });
        A.duck(0.7, 1);
      } else if (on === 'tug') {
        const k = Math.min(5, n);
        say('pmetal', { ...o, vol: 1.1, rate: 0.62 + 0.05 * k });
        say('creaklet', { ...o, vol: 1.2, rate: 0.62 + 0.06 * k });
        say('armor', at(e, { vol: 0.5, rate: 0.95 }));
        if (n % 2) say('hear_k', at(e, { vol: 0.9, rate: 1.05 + 0.04 * k }));
      } else if (on === 'out') {
        say('blade', { ...o, vol: 1, rate: 0.66 });
        say('parry', { ...o, vol: 0.6, rate: 0.6 });
        say('splinters', { ...o, vol: 0.8, rate: 0.6 });
        say('stepking', at(e, { vol: 0.8, rate: 1.1, delay: 0.22 }));
      }
    },
    // III: gold leaves his head with a ring like a glass, and flies: a wheel that sings (update: it is heard from where it is). Off the walls, each time higher. Strike it, and it comes down on him, rolling round his ears
    crown({ on, ent: e, x, y, z, n = 1, time = 0.3 }) {
      const o = { x: x ?? e.x, z: z ?? e.z },
        up = (L, v, d = 0.05, t = 0.9) => L.forEach((f, i) => A.tone(f, { ...o, vol: v, time: t, attack: 0.004, delay: d * i, send: 0.5 }));
      if (on === 'off') {
        say('crownup', { ...o, vol: 0.6, rate: 0.85 });
        say('gem', { ...o, vol: 0.8, rate: 0.8 });
        say('armor', { ...o, vol: 0.35, rate: 1.3, delay: 0.1 });
        up([554.4, 831, 1108.7], 0.07, 0.16);
      } else if (on === 'throw') {
        say('swingheavy', { ...o, vol: 1, rate: 0.85 });
        say('parry', { ...o, vol: 0.5, rate: 1.25 });
        A.whoosh({ power: 3, ...o });
        A.duck(0.35, 0.5);
      } else if (on === 'bounce') {
        say('parry', { ...o, vol: 0.85, rate: 1.05 + 0.18 * n });
        say('ricochet', { ...o, vol: 0.7, rate: 0.7 + 0.12 * n });
        say('gem', { ...o, vol: 0.8, rate: 1 + 0.2 * n });
        A.thump(2, { ...o, vol: 0.8 });
      } else if (on === 'near') up([1108.7, 1480], 0.1, 0.09, 0.3);
      else if (on === 'deflect') {
        say('parry', { ...o, vol: 1.1, rate: 0.95 });
        say('massive', { ...o, vol: 0.6, len: 0.4 });
        say('gem', { ...o, vol: 1, rate: 1.4 });
        A.thump(4, o);
        up([554.4, 740, 1108.7, 1480], 0.12, 0.035, 1.2);
        A.duck(0.8, 0.9);
        A.whoosh({ power: 2, ...o, time });
      } else if (on === 'hit') {
        say('pmetal', { ...o, vol: 2.4, rate: 0.72 });
        say('tock', { ...o, vol: 1.3, rate: 0.5 });
        say('crownroll', { ...o, vol: 0.9, rate: 1.05, delay: 0.09 });
        say('groan', at(e, { vol: 0.9, rate: 1.25, delay: 0.16 }));
        A.thump(3, o);
      } else if (on === 'miss') {
        say('swingheavy', at(e, { vol: 1, rate: 0.7 }));
        A.whoosh({ power: 3, ...o });
        say('armor', at(e, { vol: 0.7, rate: 0.7, delay: 0.22 }));
        say('hear_k', at(e, { vol: 1.1, rate: 1.1, delay: 0.4 }));
      } // it sits over his eyes, and he strikes at the empty air
      else if (on === 'catch' || on === 'home') {
        say('gem', { ...o, vol: on === 'home' ? 0.35 : 0.7, rate: 0.9 });
        say('pmetal', { ...o, vol: on === 'home' ? 0.4 : 0.9, rate: 1.1 });
        say('armor', { ...o, vol: 0.4, rate: 1.2 });
      }
    },
    tile({ x, z, state, size }) {
      if (size < 4) {
        say('column', { x, z, vol: 0.25, rate: 1.3 });
        return;
      }
      if (once('tile' + x + z, 0.06)) say('column', { x, z, vol: 0.4 + 0.2 * state, rate: 0.8 });
    },
    bossIntro({ type }) {
      say('horn', { vol: 0.6, rate: 0.5, delay: 0.5 });
      say('signaldn', { vol: 0.5, rate: 0.75, delay: type === 'k' ? 0.9 : 1.6 });
    },
    // Hanging Flag (sim/effects.js): his clock runs, it ticks double, quicker and quicker; then the flag falls, a small dry clack that every chess player knows in his sleep
    flag({ ent: e, on }) {
      if (on === 'hang') {
        flagged = e;
        flagT = 0;
        flagN = 0;
        say('latch', at(e, { vol: 0.7, rate: 1.5 }));
      } else if (on === 'fall') {
        flagged = null;
        say('latch', at(e, { vol: 1.3, rate: 1.75, send: 0.3 }));
        say('pwood', at(e, { vol: 1.8, rate: 2.2 }));
        say('tick', at(e, { vol: 1.2, rate: 0.62, delay: 0.07 }));
        A.duck(0.6, 0.7);
      }
    },
    decree({ ent: e }) {
      say('signaldn', at(e, { vol: 1, rate: 0.8 }));
    },
    castles({ ent: e }) {
      say('slide', at(e, { vol: 0.9, rate: 0.55 }));
      say('groan', at(e, { vol: 0.6, rate: 1.15 }));
    },
    phase({ n }) {
      if (n !== 'king') return;
      const e = S?.boss?.e;
      if (S?.boss?.type === 'kq' || S?.boss?.type === 'kr') say('gateopen', { vol: 0.8, rate: 1.15 }); // the iron before his life falls (ui/hud.js grate)
      say('turn', at(e, { delay: 0.5, send: 0.5 }));
      say('groan', at(e, { rate: 0.8, delay: 0.7 }));
      A.duck(1, 3);
    }, // his queen, his rook is gone. He gets up himself
    // ---------------------------------------------------------------- blindfolded: what you hear is all there is
    breath({ ent: e, x, z }) {
      say('hear_' + e.kind, { x, z, vol: 0.9 });
    },
    listen({ x, z }) {
      say('listen', { x, z });
      A.duck(0.92, 1.8);
      for (const e of S?.ents || [])
        if (e.side === 'b' && !e.dead && !e.out)
          say('hear_' + e.kind, at(e, { vol: 1.1, delay: 0.25 + Math.hypot(e.x - x, e.z - z) / 24 }));
    }, // the wave comes back from whoever stands there
    // ---------------------------------------------------------------- big moments
    ult() {
      say('brilliant', {});
      A.duck(0.6, 0.8);
    },
    heal({ ent: e, n = 5 }) {
      const mine = !e || e.role === 'hero';
      if (n >= 3 || once('heal', 1.5)) say('heal', at(mine ? {} : e, { vol: 0.35 + Math.min(0.35, n * 0.025), rate: mine ? 1 : 0.75 }));
    },
    form({ kind }) {
      if (kind !== 'p') say('become', {});
    },
    end() {
      breath.clear();
      cords.clear();
      if (dusk) {
        dusk = false;
        A.dusk(false);
      }
      if (held2) {
        held2 = false;
        A.deep?.(false);
      }
      if (owed) {
        owed = false;
        A.stop(false);
      }
      over = true;
      run = null;
      stop(warns, 0.1);
      stop(runs, 0.2);
      for (const k in held) {
        held[k]?.stop(0.5);
        held[k] = null;
      }
      A.lowLife(false);
    },
  };
  // Whoever dies is a body for a moment (src/actors/fall.js): he folds, flies, and breaks where he strikes the floor or a wall. Cut in two he lands twice. You don't break: you fall, the spear clatters away, and then it is quiet.
  const falls = new WeakMap(),
    HEFT = { p: 1.1, n: 0.86, b: 1, q: 0.96, r: 0.7, k: 0.6 };
  function crash({ x, z, ny, power: p = 2, kind, style, whole, actor }) {
    const n = falls.get(actor) || 0,
      o = { x, z },
      r = HEFT[kind] || 1;
    falls.set(actor, n + 1);
    if (whole) {
      const v = [1, 0.55, 0.3][n] ?? 0.2;
      A.places.land(x, z, 3 - n);
      say('pwood', { ...o, rate: (0.6 + 0.07 * n) * r, vol: 2.4 * v });
      say('psoft', { ...o, rate: 0.7, vol: 1.6 * v });
      A.thump(2, { ...o, vol: v });
      if (!n)
        [
          [0.24, 0.85, 1.1],
          [0.41, 1.02, 0.7],
          [0.53, 1.14, 0.44],
          [0.61, 1.22, 0.28],
          [0.67, 1.3, 0.16],
        ].forEach(([d, q, w]) => {
          say('pwood', { x: x + 0.8, z: z + 0.5, delay: d, rate: q, vol: w });
          if (w > 0.4) say('pmetal', { x: x + 0.8, z: z + 0.5, delay: d, rate: 1.3 * q, vol: 0.4 * w });
        });
      return;
    }
    const v = n ? 0.45 : style === 'limp' ? 0.5 : 1;
    A.thump(clamp(Math.round(1.4 + 0.8 * p), 1, 4), { ...o, vol: v });
    if (ny > 0.5) A.places.land(x, z, style === 'limp' ? 2 : p + 1);
    else say('crash', { ...o, vol: (0.4 + 0.12 * p) * v, rate: r * 1.05 });
    say('death', { ...o, vol: (1.25 + 0.18 * p) * v, rate: r * (n ? 1.12 : 1) });
    say('splinters', { ...o, vol: 1.3 * v, rate: r, delay: 0.02 });
    if (!n && style !== 'limp') say('pwood', { ...o, vol: 2, rate: 0.5 * r });
    if (style === 'crush') say('pwood', { ...o, vol: 2, rate: 0.5 });
    if (style === 'cut' && !n) say('blade', { ...o, vol: 0.4, rate: 0.8 });
  }
  // you become what you have beaten (src/actors/become.js): the breaking runs backwards, every piece that sits sounds higher than the one before, a moment of nothing, and then the floor hears who he is now
  // he offers you his hand (actors/palm.js): the great sword is laid flat, first the hilt and then the far end; five wooden fingers open, the little one first; they rise around you, and he lifts you up, breathing; or he jerks it back and takes the sword up from the stone
  const PALM = {
    swordDown(o) {
      say('pmetal', { ...o, vol: 1.35, rate: 0.5 });
      say('parry', { ...o, vol: 0.34, rate: 0.5, delay: 0.02 });
      A.thump(3, { ...o, vol: 0.8 });
      say('pmetal', { ...o, vol: 0.75, rate: 0.62, delay: 0.19 });
      say('armor', { ...o, vol: 0.4, rate: 0.6, delay: 0.3 });
    },
    handOpen(o) {
      [0, 1, 2, 3, 4].forEach((i) => {
        const d = 0.11 * i + (i === 4 ? 0.05 : 0);
        say('latch', { ...o, vol: 0.34 + 0.05 * i, rate: 0.86 - 0.07 * i, delay: d });
        say('pwood', { ...o, vol: 0.35 + 0.1 * i, rate: 0.95 - 0.09 * i, delay: d + 0.015 });
      });
      say('stepheavy', { ...o, vol: 0.42, rate: 0.6, delay: 0.66 });
    },
    handTake(o) {
      say('clothon', { ...o, vol: 0.55, rate: 0.7 });
      [0, 1, 2, 3, 4].forEach((i) => say('latch', { ...o, vol: 0.4 - 0.04 * i, rate: 0.6 + 0.05 * i, delay: 0.1 + 0.09 * i }));
      say('creaklet', { ...o, vol: 1.3, rate: 0.82, delay: 0.55 });
      say('hear_k', { ...o, vol: 0.75, delay: 0.9 });
      say('creaklet', { ...o, vol: 1.1, rate: 0.68, delay: 1.35 });
      say('armor', { ...o, vol: 0.45, rate: 0.55, delay: 1.7 });
      say('settle', { ...o, vol: 0.7, rate: 0.8, delay: 2.35 });
    },
    handNo(o) {
      A.whoosh({ power: 2, ...o, vol: 0.7 });
      say('armor', { ...o, vol: 0.8, rate: 0.7 });
      say('latch', { ...o, vol: 0.6, rate: 0.55, delay: 0.42 });
    },
    swordUp(o) {
      say('pmetal', { ...o, vol: 1, rate: 0.62 });
      say('blade', { ...o, vol: 0.5, rate: 0.62, delay: 0.05 });
      say('parry', { ...o, vol: 0.3, rate: 0.55, delay: 0.1 });
      A.thump(2, o);
    },
  };
  // he acts out the card you point at (actors/mime.js): close to you and quiet, with his own feet and his own weapon
  const MIME = {
    swing: (o, K, k) => {
      A.whoosh({ power: K === 'n' || K === 'r' || k > 1 ? 2 : 1, ...o, vol: 0.34 * k });
      if (k >= 1) say(swingOf[K] || 'swing', { ...o, vol: 0.34 * k, rate: 1.05 });
    },
    gear: (o, K, k) => say('armor', { ...o, vol: 0.34 * k, rate: K === 'r' ? 0.8 : 1.15 }),
    step: (o, K, k) => say(stepOf[K] || 'step', { ...o, vol: 0.55 * k, rate: 1.08 }),
    hoof: (o, K, k) => say('hoof', { ...o, vol: 0.5 * k }),
    thud: (o, K, k) => {
      say('stepheavy', { ...o, vol: 0.55 * k });
      A.thump(2, { ...o, vol: 0.55 * k });
    },
    knock: (o, K) => say(K === 'p' || K === 'q' ? 'block' : 'pwood', { ...o, vol: 0.45, rate: 1.1 }),
    heart: (o, K, k) => A.thump(k > 0.8 ? 2 : 1, { ...o, vol: 1.15 }),
    tick: (o, K, k) => say('tick', { ...o, vol: 0.5, rate: k ? 0.8 : 0.92 }),
    cock: (o) => say('latch', { ...o, vol: 0.45, rate: 1.35 }),
    click: (o) => say('press', { ...o, vol: 0.55, rate: 1.5 }),
    cloth: (o) => say('clothon', { ...o, vol: 0.5 }),
  };
  const UP = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997, 3.364, 4];
  let gath = null;
  G.bus.on('actor', (e) => {
    if (e.t === 'crash') return crash(e);
    if (e.t === 'mime') {
      const g = e.actor?.root?.parent?.position;
      return MIME[e.what]?.({ x: e.x - (g?.x || 0), z: e.z - (g?.z || 0), send: 0.22 }, e.kind, e.k ?? 1);
    }
    if (!['gather', 'snap', 'become', 'lathe'].includes(e.t) && !PALM[e.t]) return;
    const g = e.actor?.root?.parent?.position,
      o = { x: e.x - (g?.x || 0), z: e.z - (g?.z || 0) },
      r = HEFT[e.kind] || 1;
    if (PALM[e.t]) return PALM[e.t]({ ...o, send: 0.35 });
    if (e.t === 'lathe') {
      const d = e.dur || 0.32;
      say('lathe', { ...o, spread: 0, rate: 0.32 / d, vol: 0.95 });
      A.thump(r < 0.8 ? 3 : 2, { ...o, delay: d, vol: 0.8 });
      return;
    } // he spins like a block of wood, it climbs, and stops dead
    if (e.t === 'gather') {
      A.duck(0.5, 1.7);
      gath = say('gather', { spread: 0 });
    } else if (e.t === 'snap') {
      const u = e.n > 1 ? (e.i - 1) / (e.n - 1) : 1;
      say('latch', { ...o, spread: 0, rate: 0.75 * UP[Math.round(u * 10)] * Math.sqrt(r), vol: 0.75 + 0.35 * u });
      if (e.stage > 2) say('pmetal', { ...o, vol: 0.5 + 0.4 * u, rate: 0.9 * r + 0.3 * u });
      if (e.last) {
        say('armor', { ...o, vol: 0.8, rate: r });
        A.tone(1109, { vol: 0.09, dur: 0.6, attack: 0.004, send: 0.4 });
      }
    } else {
      gath?.stop?.(0.05);
      gath = null;
      A.bodyAt = performance.now();
      say('become', { vol: 0.95, spread: 0 });
      A.thump(4, o);
      A.places.land(o.x, o.z, 4);
      say('massive', { ...o, vol: 0.75, rate: r });
      say('armor', { ...o, vol: 0.9, rate: 0.9 * r, delay: 0.03 });
      say('hear_' + e.kind, { ...o, vol: 0.9, delay: 0.42 });
      A.duck(0.6, 0.9);
    }
  });
  // he takes his question mark back: struck out with one stroke, and the new sign beside it (in time with the little sheet: 0.25 s, 0.7 s)
  G.bus.on('ui:mark', ({ glyph }) => H.mark({ glyph }));
  G.bus.on('board:remark', ({ to }) => {
    const q = { bus: 'ui', send: 0.1 };
    say('pen1', { ...q, vol: 1.2, rate: 0.72, delay: 0.22 });
    say('ppaper', { ...q, vol: 0.35, rate: 1.4, delay: 0.24 });
    H.mark({ glyph: to, wait: 0.7 });
  });
  G.bus.on('fight', (e) => {
    const f = H[e.t];
    if (f)
      try {
        f(e);
      } catch (x) {
        if (!f.w) {
          f.w = 1;
          console.warn('[fight audio]', e.t, x.message);
        }
      }
  });
  // the first blow of your life: the world holds its breath, only your heart goes on, until you have pressed the key
  let held1 = null;
  G.bus.on('lesson', ({ id, on, done }) => {
    clearInterval(held1);
    held1 = null;
    if (!on) {
      A.deep(false);
      if (done && id === 'dash') A.tone(1109, { vol: 0.1, dur: 0.7, attack: 0.01, bus: 'ui', send: 0.5 });
      return;
    }
    if (!A.live()) return;
    A.deep(true);
    A.tone(id === 'dash' ? 554 : 740, { vol: 0.12, dur: 0.9, attack: 0.02, bus: 'ui', send: 0.5 });
    const b = () => {
      A.thump(2, { vol: 0.5 });
      A.thump(1, { vol: 0.5, delay: 0.2 });
    };
    b();
    held1 = setInterval(b, id === 'dash' ? 980 : 640);
  });
  G.bus.on('pushout:start', () => H.end());

  // what goes on for a while
  function hold(k, name, v, x, z, rate = 1) {
    let h = held[k];
    if (v > 0.03) {
      if (!h) {
        h = held[k] = A.loop(name, { vol: 0, fade: 0, x, z, send: 0.15, delay: 0 });
        h.vol(v, 0.12);
      } else h.vol(v, 0.09);
      h.move(x, z);
      h.rate(rate, 0.12);
    } else if (h) {
      h.stop(0.6);
      held[k] = null;
    }
  }
  const cords = new Map();
  function around() {
    const h = S.hero,
      sum = { fire: [0, 0, 0], poison: [0, 0, 0] };
    for (const q of S.zones) {
      const board = q.shape === 'board',
        d = board ? 0 : Math.max(0, Math.hypot(q.x - h.x, q.z - h.z) - q.r),
        w = ((board ? 1.6 : 0.3 + q.r * 0.22) / (1 + d * d * 0.06)) * clamp((q.life - q.age) / 0.8) * clamp(0.3 + q.age * 2),
        s = sum[q.kind === 'poison' ? 'poison' : 'fire'];
      s[0] += w;
      s[1] += q.x * w;
      s[2] += q.z * w;
    }
    for (const k in sum) {
      const [w, x, z] = sum[k];
      hold(k, k + 'loop', w > 0.02 ? 1 - Math.exp(-w * 0.9) : 0, w ? x / w : 0, w ? z / w : 0);
    }
    let v = 0,
      bx = 0,
      bz = 0,
      rate = 1;
    for (const R of S.rays || []) {
      const dx = h.x - R.x,
        dz = h.z - R.z,
        d = Math.max(R.r0, Math.hypot(dx, dz)),
        s = TAU / R.n,
        a = (((yawOf(dx, dz) - R.yaw) % s) + s) % s,
        near = Math.min(a, s - a) * d,
        y = a < s - a ? yawOf(dx, dz) - a : yawOf(dx, dz) + s - a,
        go = clamp(Math.abs(R.om) * 3.2);
      v = (0.3 + 0.7 * go) * (0.4 + 0.75 * Math.exp(-near / 1.7));
      bx = R.x + fx(y) * d;
      bz = R.z + fz(y) * d;
      rate = 0.72 + 0.28 * go + 0.16 * Math.exp(-near / 1.2);
    }
    {
      const F = S.flying?.[0],
        u = F ? clamp(F.v / 19) : 0;
      hold('ram', 'grindloop', F ? 0.6 + 0.8 * u : 0, F?.c.x || 0, F?.c.z || 0, 0.66 + 0.4 * u);
    }
    hold('blades', 'bladehum', v, bx, bz, rate);
    // blindfolded there is no thread on the floor to see: whoever is ready to take back is a string that hums out there where he stands, as long as he waits. One ear for each: which wall, and by the note who
    const T = S.blind && !over ? S.support?.guards?.() : null;
    if (T?.length || cords.size) {
      for (const s of T || []) {
        const k = 'cord' + s.key;
        cords.set(k, s);
        s.hums = true;
      }
      for (const [k, s] of cords) {
        const X = -s.dx * 12 - h.x,
          Z = -s.dz * 12 - h.z,
          D = Math.hypot(X, Z) || 1;
        hold(k, 'cordhum', s.hums ? 1.25 : 0, h.x + (X / D) * 3.5, h.z + (Z / D) * 3.5, 1.335 * CORD[s.kind]);
        if (!s.hums) cords.delete(k);
        s.hums = false;
      }
    }
    // the crown in the air: it hums higher the nearer it comes, and rings with every half turn
    const C = S.boss?.e?.crown,
      cd = C ? Math.hypot(C.x - h.x, C.z - h.z) : 99;
    hold('crown', 'bladehum', C ? 0.55 + 0.6 * Math.exp(-cd / 5) : 0, C?.x || 0, C?.z || 0, C ? 1.35 + 0.5 * Math.exp(-cd / 6) : 1);
    if (C) {
      const n = Math.floor((C.spin || 0) / Math.PI);
      if (n !== spun) {
        spun = n;
        say('ting', { x: C.x, z: C.z, vol: 0.5 + 0.7 * Math.exp(-cd / 5), rate: 1.05 + (n % 2) * 0.12, send: 0.35 });
      }
    }
  }
  // blindfolded you feel him before you hear him: your own heart, quicker and heavier the nearer he stands
  let beat = 0;
  function heart(dt, h, low) {
    if (S.over || h.dead) {
      beat = 0;
      return;
    }
    let d = 99;
    for (const e of S.ents) if (e.side === 'b' && !e.dead && !e.out) d = Math.min(d, Math.hypot(e.x - h.x, e.z - h.z) - (e.big ? 1.5 : 0));
    const near = clamp(1 - (d - 1.8) / 9.5),
      v = 0.16 + 0.4 * near * near + (low ? 0.15 : 0);
    if ((beat -= dt) > 0) return;
    beat = 60 / (56 + 84 * near + (low ? 12 : 0));
    A.thump(2, { vol: v });
    A.thump(1, { vol: v, delay: Math.min(0.17, beat * 0.32) });
    if (S.blind) G.bus.emit('heart', { near, v, low });
  }
  // whoever is nearly beaten can be heard: the wood he is made of creaks when he draws breath, and something of him sinks when he lets it go (S3's actor.weary: wy how much, wt where in the breath). Never the same twice, not every time,
  // you yourself only faintly. In the dark it is the best thing there is to know: one more blow
  const breath = new Map();
  function weary() {
    const V = G.flow?.ft?.view;
    if (!V?.of) return;
    for (const e of S.ents) {
      const a = !e.dead && !e.out && V.of(e),
        w = a?.wy || 0;
      if (w < 0.12) {
        breath.delete(e.id);
        continue;
      }
      const n = Math.floor((a.wt || 0) / Math.PI),
        was = breath.get(e.id);
      breath.set(e.id, n);
      if (was === undefined || n === was) continue;
      const mine = e === S.hero,
        r = HEFT[e.kind] || 1,
        v = w * (mine ? 0.4 : S.blind ? 1.5 : 1) * (0.75 + Math.random() * 0.5);
      if (Math.random() < 0.22) continue;
      if (n % 2 === 0) say('creaklet', at(e, { vol: 0.26 * v, rate: r * (1.25 + Math.random() * 0.35), send: 0.12 }));
      else say('psoft', at(e, { vol: 0.16 * v, rate: 0.7 * r * (0.94 + Math.random() * 0.12), send: 0.1 }));
    }
  }
  let climb = 0,
    flagged = null,
    flagT = 0,
    flagN = 0;
  return {
    handlers: H,
    update(dt) {
      for (const [id, h] of runs) {
        const e = S?.ents.find((q) => q.id === id);
        if (!e || e.phase !== 'active') {
          h?.stop?.(0.25);
          runs.delete(id);
        } else h?.move?.(e.x, e.z);
      }
      if (!S || over || !A.live()) return;
      around();
      weary();
      if (flagged) {
        if (flagged.dead || S.over) flagged = null;
        else if ((flagT -= dt) <= 0) {
          const u = clamp(flagN++ / 40);
          flagT = 0.3 - 0.13 * u;
          say(
            'tick',
            at(flagged, { vol: (flagN & 1 ? 3 : 1.9) * (0.8 + 0.4 * u), rate: (flagN & 1 ? 1.3 : 1.12) + 0.2 * u, spread: 0.01 }),
          );
        }
      }
      const h = S.hero;
      const low = !S.over && !h.dead && h.hp > 0 && h.hp < h.maxHp * 0.25;
      if (S.blind || dusk) {
        heart(dt, h, low);
        if (!S.blind) A.lowLife(false);
      } else A.lowLife(low);
      const L = S.last;
      if (L?.on && L.t > 0.05) {
        if ((climb -= dt) <= 0) {
          climb = 0.115;
          const u = clamp(L.t / L.need);
          A.tone([740, 831, 932, 1109, 1245, 1480, 1661, 1865][Math.min(7, (u * 8) | 0)], { vol: 0.05 + 0.08 * u, dur: 0.34 });
        }
      } else climb = 0;
      // he runs for the last row: every step sounds higher than the one before
      if (run && (run.t -= dt) <= 0) {
        const e = run.e,
          u = clamp((e.z - run.z0) / (run.z1 - run.z0 || 1));
        run.t = 0.4 - 0.24 * u;
        A.tone([370, 415, 554, 622, 740, 831][Math.min(5, (u * 6) | 0)], at(e, { vol: 0.09 + 0.09 * u, dur: 0.16, type: 'triangle' }));
        say('tick', at(e, { vol: 1, rate: 1 + 0.35 * u }));
      }
    },
  };
}
