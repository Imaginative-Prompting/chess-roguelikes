// The cast. createActors(G) loads every mesh once; createFighter() is cheap.
import { loadModel } from './format.js';
import { Actor } from './actor.js';
import { KIND } from './clips.js';
import { Speech } from './speak.js';
import { buildRemains } from './remains.js';
import { bandsOf } from './bands.js';
import { readyNotes, freshNote } from './note.js';
import { Palm } from './palm.js';
import { Grip } from './grip.js';
import { dustFrom } from './dust.js';
import { shadeFrom } from './shade.js';
import { lowLight } from './low.js';
import { mimeStart, sceneOf } from './mime.js';
import { byId } from '../run/powers.js';

const FILES = {
  p: { w: 'pawn', b: 'pawn_b' },
  n: { w: 'knight', b: 'knight' },
  b: { w: 'bishop', b: 'bishop' },
  r: { w: 'rook', b: 'rook' },
  q: { w: 'queen', b: 'queen_b' },
  k: { w: 'king', b: 'king' },
};
// three levels, three kings: the old one of the endgame, the castled one of the middlegame, and the king in all his glory
const KINGS = { 1: 'king1', 2: 'king2' };
// and one pawn is not like the others: you
const HERO = { p: 'hero' };
// size of every bone's part, for the debris
function boxes(m) {
  const g = m.geometry,
    p = g.attributes.position,
    d = g.attributes.aDat,
    nb = m.bones.length,
    lo = Array.from({ length: nb }, () => [9, 9, 9]),
    hi = Array.from({ length: nb }, () => [-9, -9, -9]);
  for (let i = 0; i < p.count; i++) {
    const b = d.getW(i),
      P = m.bones[b].pos;
    for (let k = 0; k < 3; k++) {
      const v = p.array[i * 3 + k] - P[k];
      if (v < lo[b][k]) lo[b][k] = v;
      if (v > hi[b][k]) hi[b][k] = v;
    }
  }
  return lo.map((l, i) => {
    if (l[0] > hi[i][0]) return null;
    const c = l.map((v, k) => (v + hi[i][k]) / 2),
      h = l.map((v, k) => ((hi[i][k] - v) / 2) * 0.92);
    return { c, h, r2: Math.max(0.0016, (h[0] ** 2 + h[1] ** 2 + h[2] ** 2) * 0.42) };
  });
}

export async function createActors(G) {
  const models = {},
    load = (names) =>
      Promise.all(
        names.map(async (n) => {
          try {
            const m = await loadModel(n);
            m.boxes = boxes(m);
            models[n] = m;
          } catch (e) {
            console.warn('actor mesh', n, e.message);
          }
        }),
      );
  await load([...new Set([...Object.values(FILES).flatMap((f) => Object.values(f)), ...Object.values(HERO)])]);
  const all = load([...Object.values(KINGS), 'palm']);
  if (!G.flow) await all; // you meet them minutes later: nobody waits for them in front of the menu
  readyNotes(G);
  const speech = new Speech(G),
    fires = [],
    gone = (a) => {
      speech.live.delete(a);
      if (api.hero === a) api.hero = null;
      for (let i = fires.length; i--;) if (a.fires.includes(fires[i])) fires.splice(i, 1);
    };
  const api = {
    hero: null,
    /* your figure in the room */ speech,
    models,
    kinds: Object.keys(FILES),
    has: (k) => !!FILES[String(k).toLowerCase()],
    /** the lights they carry (beacons, a lantern), same shape as a room's fires, x and z in metres from the middle of the room */ fires,
    /** everybody who can ever walk in, for the warm-up: [{kind, side, level}] */
    async cast() {
      await all;
      return [
        ...Object.keys(FILES).flatMap((kind) => ['w', 'b'].map((side) => ({ kind, side, level: 3 }))),
        ...Object.keys(KINGS).map((l) => ({ kind: 'k', side: 'b', level: +l })),
      ];
    },
    createFighter(kind, side = 'w', o = {}) {
      kind = String(kind).toLowerCase();
      const f = FILES[kind];
      if (!f || !KIND[kind]) return null;
      const m = (kind === 'k' && models[KINGS[o.level]]) || (o.role === 'hero' && models[HERO[kind]]) || models[f[side]] || models[f.w];
      if (!m) return null;
      const a = new Actor(G, m, {
        kind,
        side,
        trophy: !!(o.trophy ?? o.ent?.nemesis),
        favour: !!(o.favour ?? o.ent?.favour),
        role: o.role,
        level: o.level,
        powers: o.powers || (o.role === 'hero' ? G.run?.powers : null),
        bands: bandsOf(
          o.role === 'hero' ? o.powers || (Object.keys(G.run?.powers || {}).length ? G.run.powers : o.ent?.pw) : o.ent?.nemesis?.loot,
        ),
        scale: o.scale || (o.role === 'boss' ? KIND[kind].boss || 1 : 1),
      });
      speech.live.add(a);
      a.onDispose = gone;
      if (kind === 'k' && models.palm) {
        if (m !== models.king) a.hand5 = new Palm(a, models.palm);
        a.hand6 = new Grip(a, models.palm);
      }
      fires.push(...a.fires);
      if (o.role === 'hero') {
        api.hero = a;
        if (!o.ent?.promoted && !o.same) freshNote();
      }
      return a;
    },
    createActor(o) {
      return api.createFighter(o.kind, o.side, o);
    },
    /** a dead one who still lies where he fell: d = actor.remains(). One still object in metres of the room, userData.dispose() */
    createRemains(d) {
      const f = FILES[d?.kind],
        m = f && ((d.kind === 'k' && models[KINGS[d.level]]) || models[f[d.side]] || models[f.w]);
      return m && (d.parts?.length || d.note) ? buildRemains(G, m, d) : null;
    },
  };
  G.bus?.on?.('reward:look', (v) => {
    const h = api.hero;
    if (h && !h.dead) mimeStart(h, sceneOf(v?.v, byId, h.beat));
  }); // he acts out the card you point at
  dustFrom(G, speech.live);
  if (G.view?.before) {
    api.shade = shadeFrom(G, speech.live);
    lowLight(G, speech.live);
  }
  return api;
}
