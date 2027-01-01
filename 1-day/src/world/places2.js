// Places out of the world of chess, third part: where the kings are, and what lies under an open sky. Nothing explains them.
import * as THREE from 'three';
import { at, mesh } from './geo.js';
import {
  PI,
  W,
  shell,
  column,
  stump,
  brazier,
  crate,
  barrel,
  candelabrum,
  rubbleLine,
  torch,
  fallenColumn,
  banner,
  crash,
  solid,
  both,
  picture,
  glyph,
  FONT,
} from './blocks.js';
import { addWindow } from '../render/windows.js';
import { house, by, mess } from './places.js';
import { FLOORS } from './floors.js';
import { cannon, chandelier, sawWheel, monument, bell } from './traps.js';
import { unfold } from './unfold.js';
import { live } from './play.js';
import { acts, later, blowOut, drift, topple, lightning, thunder } from './acts.js';

export const V = (l, a, b, c) => [a, b, c][l - 1];
const TAU = PI * 2;
export const setLeaf = (K, a, b, frost = 0) => {
  const u = K.mats.leaf.userData.u;
  u.uLf.value.setRGB(...a);
  u.uLg.value.setRGB(...b);
  u.uFrost.value = frost;
};
/** something of ours that moves every frame: its item and what to do with it */
export const spin = (R, it, f) => {
  R.anim.push((dt, g) => {
    if (g > 0.4 && it.on) {
      f(it, dt);
      it.b.dirty = true;
    }
  });
  return it;
};
/** a wall of a castle, three metres a piece, inner face at z = 0. at: list of [x, z, ry]; missing: how likely a piece has fallen */
function ramparts(R, list, missing = 0) {
  for (const [x, z, ry] of list) {
    if (R.rng() < missing) {
      for (let i = 0; i < 3; i++)
        R.put(R.rng.pick(['rubble', 'rubble', 'block', 'boulder']), x + (R.rng() - 0.5) * 2, 0, z + (R.rng() - 0.5) * 2, {
          ry: R.rng() * 6,
          s: 0.9 + R.rng() * 0.5,
          h: 1.6,
        });
      continue;
    }
    const d = 0.15 + R.rng() * 0.25;
    R.put('rampart', x, 0, z, { ry, h: 6.6, delay: d });
    R.put('corbels', x, 0, z, { ry, h: 6.6, delay: d });
  }
}
/** powder. Not a good place to stand */
function powder(R, x, z, s = 0.85) {
  const ry = R.rng() * 6,
    a = R.put('barrel', x, 0, z, { s, ry, h: 1.6 }),
    b = R.put('hoops', x, 0, z, { s, ry, h: 1.6 });
  b.delay = a.delay;
  solid(R, [a, b], {
    x,
    z,
    r: 0.55 * s,
    hp: 1,
    kind: 'wood',
    n: 22,
    y: 0.6,
    extra: () => {
      const [X, Z] = W(R, x, z),
        f = R.G.fx;
      f?.flare?.(X, 0.9, Z, 2.4, [14, 6, 2], 0.14);
      f?.flash?.(X, 2, Z, [12, 5, 1.6], 170, 0.26, 24);
      f?.sparks?.(X, 0.7, Z, { n: 80, power: 5, up: 1.4 });
      f?.embers?.(X, 0.8, Z, { n: 26, r: 1.2, up: 3 });
      f?.smoke?.(X, 1, Z, { n: 12, r: 1.6, a: 0.5, up: 1.8, life: 2.8 });
      f?.scorch?.(X, Z, 1.9, {});
      f?.dustRing?.(X, Z, 2.4, { n: 26, a: 0.4 });
      f?.shockwave?.(X, 0.8, Z, 4, 0.4, 0.4);
      R.loose.blast(x, z, 5, 2.2);
      R.G.bus?.emit?.('prop', { kind: 'cannon', x: X, z: Z, power: 3 });
    },
  });
}
/** a big statue of the set, standing: breaks into stone */
export function figure(R, k, x, z, s, { ry = 0, mat = 'marble', low = true, r = 0.27, hp = 6 } = {}) {
  const it = R.put((low ? 'sl_' : 'st_') + k, x, 0, z, { s, ry, mat, h: s + 0.5 });
  solid(R, [it], { x, z, r: r * s, hp, kind: 'stone', deb: mat === 'ebony' ? 'ebony' : 'marble', n: 34, y: s * 0.4, size: 1.3 });
  return it;
}

export const PLACES2 = {
  // ================================================================== where the kings are
  // one king, no roof, and it snows. Somebody has waited here for a very long time
  ruin: {
    id: 'ruin',
    name: 'The last hall',
    decor: 'compass',
    floor: () => ({ scat: { set: 'ash', sc: 3.2, tint: [1.35, 1.45, 1.62], bump: 1.0, k: 0.62 } }),
    look: () => ({
      sun: [-0.5, 0.72, -0.48],
      sunCol: 0xb4ccff,
      sunK: 5.0,
      sky: 0x46608c,
      fillK: 1.0,
      vol: 1.5,
      volD: 0.0052,
      fogD: 0.012,
      exposure: 1.16,
    }),
    build(R, K) {
      const { rng } = R;
      shell(R, K, { north: 'door', west: 'tall', east: 'tall', h: 10.5, ruin: 0.92 });
      R.weather = { kind: 'snow', k: 0.8, wind: [0.7, 0.35] };
      // what is left of the roof
      for (const [x, y, z, rx, ry] of [
        [-9.2, 1.85, -10.4, 0.56, 0.35],
        [10.4, 2.1, -9.4, 0.62, -0.55],
        [-12.0, 1.6, 3.2, 0.42, 1.25],
        [12.3, 0.35, 5.8, 0.05, 0.06],
      ]) {
        R.put('beam', x, y, z, { rx, ry, h: 5 });
        for (const u of [3.0, 2.3, 1.6, 0.9]) {
          const h = y - u * Math.sin(rx),
            l = u * Math.cos(rx);
          if (rx > 0.1 && h < 1.4) R.collider({ x: x + Math.sin(ry) * l, z: z + Math.cos(ry) * l, r: 0.36 });
        } /* what of it is lower than a man */
      }
      column(R, -10.6, -2.6, { kind: 'columnTall', r: 1.05 });
      column(R, 10.6, -3.6, { kind: 'columnTall', r: 1.05 });
      column(R, -4.0, -8.3);
      column(R, 4.0, -8.3);
      stump(R, 10.6, 1.4, true);
      fallenColumn(R, -11.0, 6.9, 0.05); // nothing tall in the south, or it stands before the fight
      // the chandelier came down
      {
        const x = -7.4,
          z = -7.0,
          it = [
            R.put('chandelier', x, 0.36, z, { rz: 0.17, rx: 0.06, ry: 0.4, h: 2 }),
            R.put('chandWax', x, 0.36, z, { rz: 0.17, rx: 0.06, ry: 0.4, h: 2 }),
          ];
        it[1].delay = it[0].delay;
        solid(R, it, {
          x,
          z,
          r: 1.5,
          hp: 5,
          kind: 'iron',
          deb: 'brass',
          n: 20,
          y: 0.6,
          low: true,
          fires: [
            R.fire(x + 1.3, 0.72, z + 0.95, { size: 0.24, big: false, light: false }),
            R.fire(x - 1.0, 0.95, z + 1.2, { size: 0.22, big: false, light: false }),
          ],
        });
      }
      // the chair nobody sits in any more
      {
        const x = 6.7,
          z = -10.1,
          o = { ry: -0.52, rz: 0.15, rx: -0.07, y: 0.03, s: 1.3 },
          it = both(R, ['stageThrone', 'cushion'], x, z, o);
        solid(R, it, { x, z, r: 1.0, hp: 4, kind: 'wood', n: 24, y: 0.9 });
      } // (it leans on a broken leg. Never lay it on its side: from above, its red arms and legs made a sign nobody wants to see)
      {
        const s = 5.2,
          x = 11.0,
          z = 5.4,
          it = R.put('sl_q', x, 0.24 * s * 0.72, z, { s, rz: PI / 2 - 0.02, ry: PI / 2 - 0.1, mat: 'marbleD', h: 2.4 });
        solid(R, [it], { x: x - 0.1, z: z + 2.2, hw: 0.95, hd: 2.3, hp: 7, kind: 'stone', deb: 'stone', n: 40, y: 0.8, size: 1.5 });
      }
      // candles, hundreds of nights of them
      const row = [
        [-3.7, -11.6],
        [-2.6, -12.0],
        [-4.6, -12.2],
        [2.9, -11.8],
        [4.1, -12.1],
        [3.6, -11.1],
        [-11.4, 0.2],
        [-11.9, 1.3],
        [11.6, -0.4],
        [-6.6, 11.6],
        [-5.5, 12.0],
        [2.4, 11.8],
      ];
      row.forEach(([x, z], i) => {
        R.put('candleFloor', x, 0, z, { ry: rng() * 6, s: 0.9 + rng() * 0.5, h: 0.7, cast: false });
        if (i % 3 !== 2) R.fire(x, 0.44, z, { size: 0.24, big: false, light: i % 4 === 0, k: 24, r: 9 });
        if (i % 2) R.fire(x + 0.24, 0.3, z + 0.1, { size: 0.2, big: false, light: false });
      });
      brazier(R, -4.9, -11.0, { k: 105, r: 16, size: 2.4 });
      brazier(R, 11.0, -7.0, { k: 80, r: 14 });
      brazier(R, -11.2, 4.4, { k: 70, r: 14 });
      for (const u of [-7.6, 7.6]) banner(R, K, 'n', u, 7.0, 'red');
      rubbleLine(R, 34);
      mess(R, ['pw', 'pb', 'nw', 'bw', 'rb', 'qb', 'candleStub', 'candleStub', 'coin', 'helmet'], 26, { r0: 6 });
      // when he has been in check the storm comes in and takes the light, one fire after the other. In the end there is only the lantern he carries
      {
        const wait = later(R),
          run = drift(R),
          sky = (k, o, t) => R.G.fx?.weather?.turn?.(k, { x: R.X, z: R.Z, ...o }, t);
        let act = 0;
        acts(R, (n) => {
          if (n === 'mate') {
            run.k = 0;
            sky('snow', { k: 0.42, wind: [0.25, 0.12] }, { out: 0.9, into: 2.4 });
            R.world.changeLook({ sunCol: 0xffd2a6, sunK: 8.4, sky: 0x7288b4, fillK: 1.25, fogD: 0.006, vol: 1.9, exposure: 1.12 }, 3.2);
            return;
          }
          if (++act > 2) return;
          if (act === 1) {
            sky('blizzard', { k: 0.85, wind: [8.5, 3.0], half: 15 }, { out: 0.5, into: 1.0 });
            wait(0.3, () => {
              run.k = 1;
            });
            let i = 0;
            blowOut(R, wait, { from: [-1, -0.35], span: 1.5, keep: (f) => f.h.size > 0.6 && i++ % 2 === 1 });
            R.world.changeLook({ sunK: 5.6, sky: 0x4a6699, fillK: 1.1, fogD: 0.018 }, 2.0);
          } else {
            sky('blizzard', { k: 1, wind: [11, 3.6], half: 15 }, { out: 0.4, into: 0.8 });
            run.k = 1.6;
            blowOut(R, wait, { from: [-1, -0.35], span: 1.1 });
            R.world.changeLook({ sunCol: 0xc2d6ff, sunK: 8.2, sky: 0x54719f, fillK: 1.3, exposure: 1.22 }, 2.0);
          }
        });
      }
    },
  },

  // he went behind his walls long ago, as everybody does
  castle: {
    id: 'castle',
    name: 'The castle',
    decor: 'castle',
    floor: (l, li) => ({
      ...FLOORS.flags(l),
      wet: V(l, 1.2, 1.7, 0.3),
      inlay: 'stone',
      dark: { tl: [0.5, 0.5, 0.55] },
      cols: li
        ? [
            [0.42, 0.3, 0.12],
            [0.075, 0.07, 0.075],
            [0.5, 0.45, 0.36],
          ]
        : [
            [0.42, 0.3, 0.12],
            [0.36, 0.33, 0.28],
            [0.5, 0.45, 0.36],
          ],
    }),
    look: (l) =>
      V(
        l,
        { sunK: 3.8 },
        {
          sun: [-0.66, 0.54, -0.42],
          sunCol: 0xffc99a,
          sunK: 5.6,
          sky: 0x6d8ad0,
          ground: 0x30323e,
          fillK: 2.1,
          vol: 1.2,
          volD: 0.0046,
          volSun: 0xb09488,
          fogD: 0.012,
          fogCol: 0x1c2234,
          fogSun: 0x3a3442,
        },
        {},
      ),
    build(R, K) {
      const { rng, level } = R,
        own = (g, m, x, z, d) => {
          const w = mesh(g, m);
          w.userData.own = true;
          w.position.set(x, 0, z);
          R.add(w, { delay: d, h: 9 });
        };
      const age = by(R, 1, 0.8, 0);
      shell(R, K, { north: null, west: null, east: null, south: 'low', posts: true });
      for (const m of [K.mats.blocks, K.mats.carved]) {
        m.userData.u.uAge2.value.set(age, by(R, 1, 0.5, 0), 1);
        m.userData.u.uTone.value.set(...by(R, [0.66, 0.77, 0.95], [0.78, 0.83, 0.93], [1.15, 1.15, 1.15]));
      }
      if (level < 3) R.weather = level === 2 ? { kind: 'rain', k: 0.55, wind: [2.2, 0.9] } : { kind: 'snow', k: 0.7, wind: [0.6, 0.3] };
      const gate = K.wall({ len: 9, h: 8.25, open: [{ u: 0, w: 4.3, h: 5.6, sill: 0 }], ruin: 0, depth: 2.4, rng });
      own(gate.body, K.mats.blocks, 0, -12.7, 0.1);
      own(gate.trim, K.mats.carved, 0, -12.7, 0.12);
      R.put('portcullis', 0, 0.02, -13.5, { h: 6 });
      for (let i = 0; i < 5; i++) R.put('blockHalf', -3.6 + i * 1.8, 8.3, -14.6, { h: 9.5, s: [1.05, 1.3, 0.7] });
      ramparts(
        R,
        [
          [-6.0, -12.95, 0],
          [-9.0, -12.95, 0],
          [6.0, -12.95, 0],
          [9.0, -12.95, 0],
          ...[-8.4, -5.4, -2.4, 0.6, 3.6, 6.6, 9.6].flatMap((z) => [
            [-12.95, z, PI / 2],
            [12.95, z, -PI / 2],
          ]),
        ],
        by(R, 0.3, 0.1, 0),
      );
      const towers = [-1, 1].map((s) => {
        const x = s * 13.0,
          z = -13.0,
          d = 0.12,
          it = [
            R.put('tower', x, 0, z, { h: 10, delay: d, ry: 0.3, mat: 'blocksF' }),
            R.put('towerTrim', x, 0, z, { h: 10, delay: d, ry: s > 0 ? PI * 0.5 : 0, mat: 'carvedF' }),
          ];
        R.collider({ x, z, r: 3.0 });
        return it;
      });
      // his rook falls, and a tower with it. From then on the weather is against him too
      {
        const left = [];
        for (let i = 0; i < 11; i++) {
          const g = (i / 11) * TAU,
            k = i % 3 === 0 ? 1.6 : 2.5;
          left.push(
            R.put(rng.pick(['block', 'blockHalf', 'rubble']), 13 + Math.cos(g) * k, i % 4 === 1 ? 0.45 : 0, -13 + Math.sin(g) * k, {
              ry: rng() * 6,
              rx: rng.range(-0.2, 0.2),
              s: rng.range(1.0, 1.5),
              h: 2,
            }),
          );
        }
        for (const l of left) l.on = false;
        const sky = (k, o, t) => R.G.fx?.weather?.turn?.(k, { x: R.X, z: R.Z, ...o }, t),
          wait = later(R),
          run = drift(R, { wind: [7, 2.8], rate: 5, col: [0.42, 0.48, 0.62], a: 0.08 });
        let th = null,
          down = false,
          dark = false,
          lit = false,
          glow = 0;
        // once his fires are the only ones, they light the stones: one of the five lamps goes with him (a step before him, so that he stands in it)
        const own = R.lamp(0, 8.8, 0, { k: 420, r: 21, col: null, halo: 0 });
        own.out = true;
        R.anim.push((dt, g) => {
          if (!dark || !(dt > 0) || (own.out && !lit)) return;
          const e = R.ents.find((q) => q.role === 'boss');
          if (e) {
            own.x = e.rx;
            own.z = e.rz + 4.6;
          }
          glow = Math.min(1, Math.max(0, glow + dt * (lit ? 0.55 : -0.8)));
          own.h.k = glow * Math.min(1, Math.max(0, (g - 0.6) * 3));
          own.out = glow <= 0;
        });
        acts(R, (n) => {
          if (n === 'mate') {
            if (th) th.on = false;
            run.k = 0;
            lit = false;
            sky('rain', { k: 0.12, wind: [0.8, 0.3] }, { out: 1.2, into: 2 });
            R.world.changeLook(
              { sunCol: 0xffbd7a, sunK: 10.5, sky: 0x7f8fc4, fillK: 2.0, vol: 2.2, volSun: 0xffa868, fogD: 0.007, exposure: 1.02 },
              3.2,
            );
            return;
          }
          if (n === 'king' && !down) {
            down = true;
            lightning(R, 13, 9.9, -13);
            topple(R, towers[1], { x: 13, z: -13, r: 2.9, h: 9.6, dx: 1, dz: -1 });
            for (const l of left) {
              l.on = true;
              l.b.dirty = true;
            }
          } else if (!th) lightning(R, -13, 9.9, -13, { k: 0.8 });
          if (!th) {
            th = thunder(R);
            sky('rain', { k: 1, wind: [6.5, 2.6] }, { out: 0.5, into: 1.2 });
            R.world.changeLook({ sunCol: 0xa9b8e6, sunK: 3.6, sky: 0x566fb0, fillK: 2.0, vol: 1.0, volSun: 0x7a86ac, fogD: 0.016 }, 2.4);
          }
          // in check once more: the rain puts out every fire of the castle. The last one is the fire he carries on his shoulders, and it walks with him (S3's idea)
          else if (n !== 'king' && !dark) {
            dark = lit = true;
            th.every = [4, 8];
            run.k = 1;
            sky('rain', { k: 1, wind: [9.5, 3.4] }, { out: 0.4, into: 0.8 });
            wait(0.25, () => lightning(R, -13, 9.9, -13));
            blowOut(R, wait, { from: [-1, -0.35], span: 1.7 });
            R.world.changeLook(
              { sunCol: 0x93a8e0, sunK: 2.2, sky: 0x3b509a, fillK: 1.35, vol: 0.9, volSun: 0x5a68a0, fogD: 0.02, exposure: 1.06 },
              2.2,
            );
          }
        });
      }
      for (const s of [-1, 1]) {
        torch(R, 'n', s * 3.4, 3.0);
        banner(R, K, 'n', s * 7.4, 4.5, 'red');
      }
      // three in a row, on one file
      for (const [i, z] of [-5.6, -2.2, 1.2].entries()) cannon(R, -9.9, z, PI / 2, i === 2 ? 1.18 : 1);
      R.put('balls', -11.6, 0, -3.9, { h: 0.7 });
      R.put('balls', -11.6, 0, -0.5, { h: 0.7 });
      powder(R, -9.6, 4.2);
      powder(R, -10.8, 4.6);
      powder(R, 10.4, -8.6);
      powder(R, 9.5, -9.4, 0.95);
      {
        const x = 11.6,
          z = -4.6,
          it = both(R, ['halberdS', 'halberd'], x, z, { ry: -PI / 2, h: 3.4 });
        solid(R, it, { x: x - 0.1, z, hw: 0.35, hd: 1.0, hp: 1, kind: 'wood', n: 20, y: 1.2 });
      }
      crate(R, 10.7, 0.8, 1.05);
      crate(R, 11.0, 2.3, 0.9);
      crate(R, 10.8, 0.9, 0.7, 1.24);
      {
        const x = 9.6,
          z = 6.8,
          it = [R.put('logPile', x, 0, z, { ry: -0.4, h: 1.4 })];
        solid(R, it, { x, z, r: 0.95, hp: 3, kind: 'wood', n: 26, y: 0.6 });
      }
      brazier(R, -8.6, -9.6, { k: 58, r: 14 });
      brazier(R, 8.0, -10.9, { k: 58, r: 14 });
      brazier(R, -10.6, 8.6, { k: 44, r: 12 });
      brazier(R, 10.9, 10.2, { k: 44, r: 12 });
      barrel(R, -11.2, 11.0);
      mess(R, ['helmet', 'log', 'bucket', 'pw', 'pb', 'rb', 'rw', 'bottle'], 22, { r0: 6.2 });
      if (level < 3) rubbleLine(R, by(R, 22, 12, 0));
    },
  },

  // everybody is still there. Only the two in the middle have already moved
  palace: {
    id: 'palace',
    name: 'The palace',
    decor: 'sunburst',
    floor: (l, li) => ({
      cols: li
        ? [
            [0.5, 0.33, 0.11],
            [0.085, 0.125, 0.1],
            [0.31, 0.262, 0.188],
          ]
        : [
            [0.5, 0.36, 0.15],
            [0.115, 0.135, 0.11],
            [0.205, 0.215, 0.175],
          ],
    }),
    look: (l) =>
      V(
        l,
        { sunK: 4.2 },
        { sunK: 5.2, fillK: 1.5 },
        { sun: [-0.62, 0.56, -0.26], sunCol: 0xffe2b0, sunK: 8.4, sky: 0xa4bbdc, fillK: 0.95, exposure: 0.94, vol: 1.5, contrast: 1.1 },
      ),
    build(R, K) {
      const { rng, level, light } = R,
        white = [
          [0.36, 0.32, 0.25],
          [0.58, 0.52, 0.42],
        ],
        walls = house(R, K, {
          north: 'blind',
          west: 'tall',
          east: 'blind',
          south: 'low',
          h: 10.2,
          wain: 1.5,
          kind: 1,
          wood: white,
          core: [0.4, 0.335, 0.27],
          gild: true,
          col: light ? [0.024, 0.078, 0.06] : [0.03, 0.05, 0.095],
          col2: light ? [0.06, 0.15, 0.11] : [0.062, 0.095, 0.165],
          ruin: by(R, 0.8, 0.25, 0),
        });
      const post = (x, z) => {
        const it = both(R, ['palPlinth', 'palShaft', 'palGold'], x, z, { h: 8.8, delay: 0.3 + rng() * 0.2 }),
          stub = R.put('stump', x, 0, z, { h: 2, mat: 'marble' });
        stub.on = false;
        solid(R, it, { x, z, r: 0.86, hp: 8, kind: 'stone', deb: 'marble', n: 50, y: 2.4, size: 1.7, stub });
        {
          const [X, Z] = W(R, x, z),
            un = R.world?.hang?.({ x: X, z: Z, r: 0.75, y: 7.1, shaft: true, on: () => it[2].on });
          if (un) R.bye.push(un);
        }
      };
      for (const x of [-10.9, 10.9]) for (const z of [-8.6, -1.2, 6.2]) post(x, z);
      // the other side, in the order in which they always stand. Where they came from, two gaps
      const back = 'rnbqkbnr';
      for (let f = 0; f < 8; f++) {
        const x = -10.5 + f * 3;
        if (f !== 3 && f !== 4) {
          const h = 2.7;
          R.put('sl_p', x, 0, -11.0, { s: h, mat: 'ebony', h: 3.2, delay: 0.42 });
          R.put('ropePost', x, 0, -11.0, { s: [2.3, 0.06, 2.3], h: 1 });
          R.collider({
            x,
            z: -11.0,
            r: 0.8,
            hp: 7,
            prop: { kind: 'wood', hit: (dx, dz, p) => crash(R, 'ebony', x, 1.2, -10.4, 4, dx, dz, p) },
          });
        }
        void back;
      }
      for (const [x, z] of [
        [-7.4, -12.2],
        [7.4, -12.2],
        [-3.6, -12.3],
        [3.6, -12.3],
      ]) {
        R.put('standardPole', x, 0, z, { h: 5.4 });
        banner(R, K, 'n', x, 4.36, 'red');
      }
      // two crowns of light over the floor, each on its own rope
      chandelier(R, -4.8, -4.4, [-8.7, -3.6], { lit: level > 1 });
      chandelier(R, 4.8, -4.4, [8.7, -3.6], { lit: level > 1 });
      // mirrors, flowers, gold
      const mirrors = [];
      for (const z of [-4.9, 2.5, 9.6]) {
        const d = { ry: -PI / 2, h: 5.6, delay: 0.42 };
        mirrors.push([z, R.put('mirrorFrame', 12.78, 1.62, z, d), R.put('mirrorGlass', 12.78, 1.62, z, { ...d, cast: false })]);
        const x = 11.9,
          it = [R.put('sideTable', x, 0, z, { ry: -PI / 2, h: 1.6 }), R.put('sideTop', x, 0, z, { ry: -PI / 2, h: 1.6 })],
          v = [
            R.put('urn', x, 1.045, z, { s: 0.42, h: 2 }),
            R.put('stems', x, 1.62, z, { h: 2.4 }),
            R.put('flowers', x, 1.66, z, { h: 2.4 }),
          ];
        solid(R, [...it, ...v], {
          x,
          z,
          hw: 0.42,
          hd: 1.1,
          hp: 1,
          kind: 'marble',
          n: 26,
          y: 1.0,
          extra: () => crash(R, 'marble', x, 1.7, z, 12, -1, 0, 2, { size: 0.6 }),
        });
        setLeaf(K, [0.03, 0.07, 0.02], [0.1, 0.18, 0.05]);
      }
      for (const [x, z] of [
        [-11.4, 2.5],
        [-11.4, -4.9],
        [-9.6, 10.9],
        [9.6, 10.9],
      ])
        candelabrum(R, x, z, level < 3);
      if (level < 3) {
        brazier(R, -8.8, -8.4);
        brazier(R, 8.8, -8.4);
        rubbleLine(R, by(R, 24, 8, 0));
      }
      for (const [x, z] of [
        [-4.6, 11.6],
        [4.6, 11.6],
      ]) {
        const it = both(R, ['armchair', 'armFeet'], x, z, { ry: PI + (x > 0 ? 0.3 : -0.3), mat: undefined });
        solid(R, it, { x, z, r: 0.72, hp: 2, kind: 'cloth', deb: 'wood', n: 14, y: 0.6 });
      }
      // the queen has fallen. Nothing holds the house together any more
      unfold(R, K, walls, {
        look: {
          sun: [-0.78, 0.42, -0.48],
          sunCol: [1, 0.66, 0.3],
          sunK: 11,
          sky: [0.2, 0.28, 0.55],
          ground: [0.2, 0.13, 0.06],
          fillK: 1.15,
          exposure: 0.98,
          vol: 1.9,
          contrast: 1.12,
          shadows: [0.88, 0.97, 1.14],
          highs: [1.05, 1.0, 0.9],
          win: { tex: 'grand', n: 'sun', o: [R.X, 0, R.Z + 1], w: 106, fl: 118, k: 0.94 },
        },
        onFall: (side) => {
          if (side === 'e')
            mirrors.forEach(([z, a, b]) => {
              a.on = b.on = false;
              a.b.dirty = b.b.dirty = true;
              crash(R, 'glass', 12.3, 2.8, z, 34, -1, 0, 3);
              crash(R, 'brass', 12.4, 2.4, z, 6, -1, 0, 2);
              const [X, Z] = W(R, 12.2, z);
              R.G.fx?.sparks?.(X, 3.0, Z, { n: 40, dx: -1, dz: 0, power: 3 });
            });
          if (side === 'w') {
            const F = R.G.fx?.weather;
            F?.turn?.('petals', { x: R.X, z: R.Z, k: 0.8, wind: [1.1, 0.4], half: 15 }, { into: 2.5 });
            if (F) F.grow = 1;
            R.bye.push(() => F?.set?.(null));
          }
        },
      });
    },
  },

  // ================================================================== a lawn. The queen used to walk here
  garden: {
    id: 'garden',
    name: 'Garden',
    decor: 'plain',
    floor: (l, li) => ({
      ...FLOORS.lawn(l),
      light: {
        tl: V(l, [0.75, 0.84, 0.95], [1.1, 0.92, 0.62], [1.02, 1.08, 0.86]),
        td: V(l, [0.72, 0.74, 0.8], [0.84, 0.76, 0.66], [0.98, 0.93, 0.82]),
      },
      dark: {
        tl: V(l, [0.54, 0.66, 0.76], [0.7, 0.58, 0.37], [0.6, 0.72, 0.48]),
        td: V(l, [0.38, 0.4, 0.45], [0.42, 0.385, 0.35], [0.5, 0.48, 0.44]),
      },
      scat: l === 1 ? { set: 'ash', sc: 3.0, tint: [1.5, 1.6, 1.8], bump: 1.0, k: 0.75 } : null,
      dirt: V(l, 0.4, 0.5, 0.1),
    }),
    look: (l) => ({
      ...V(
        l,
        { sunCol: 0xbcd0ff, sunK: 4.4, fillK: 1.15 },
        { sun: [-0.62, 0.62, -0.38], sunCol: 0xffc27a, sunK: 8.4, sky: 0x8ea4cc, ground: 0x4a3a22, fillK: 1.75 },
        { sun: [-0.52, 0.72, -0.36], sunCol: 0xfff0cc, sunK: 8.0, sky: 0xa8cdf0, ground: 0x4a5a2a, fillK: 1.35 },
      ),
      win: { tex: 'open', n: [-0.6, -0.4], o: [0, 0, 0], w: 90, h: 90, k: V(l, 0.55, 0.7, 0.8), leaves: 1, tile: 8, all: 1 },
    }),
    build(R, K) {
      const { rng, level } = R;
      setLeaf(
        K,
        ...V(
          level,
          [[0.022, 0.034, 0.024], [0.075, 0.095, 0.075], 1],
          [[0.045, 0.045, 0.012], [0.21, 0.16, 0.035], 0],
          [[0.022, 0.06, 0.012], [0.12, 0.215, 0.04], 0],
        ),
      );
      R.weather = V(
        level,
        { kind: 'snow', k: 0.55, wind: [0.4, 0.2] },
        { kind: 'leaves', k: 1, wind: [1.0, 0.4] },
        { kind: 'petals', k: 0.9, wind: [0.9, 0.35] },
      );
      shell(R, K, { north: null, west: null, east: null, south: null, posts: false });
      const hedge = (x, z, ry) => R.put('hedge', x, -0.05, z, { ry, h: 3.4, s: [1, 0.92 + rng() * 0.16, 1], delay: 0.2 + rng() * 0.3 });
      for (let i = 0; i < 10; i++) if (i !== 4 && i !== 5) hedge(-13.2 + i * 2.94, -13.3, rng() < 0.5 ? 0 : PI);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) hedge(s * 13.4, -11.6 + i * 2.94, PI / 2 + (rng() < 0.5 ? 0 : PI));
      for (let i = 0; i < 13; i++) if (i !== 6) R.put('hedgeLow', -12 + i * 2, -0.02, 13.4, { ry: rng() < 0.5 ? 0 : PI, h: 1, delay: 0.3 });
      for (const x of [-1.9, 1.9]) {
        R.put('pedestal', x, 0, -13.1, { s: 0.72, h: 1.6 });
        R.put('sl_b', x, 1.12, -13.1, { s: 2.1, h: 4, mat: 'marble' });
        R.collider({ x, z: -13.1, r: 0.8 });
      }
      // the art of cutting bushes. The animal in the corner is the best thing in the whole garden
      const cut = (key, x, z, s, ry, r) => {
        const it = R.put(key, x, s > 1.8 ? 0 : 0.42, z, { s, ry, h: s + 0.4 }),
          t = s > 1.8 ? null : R.put('tub', x, 0, z, { s: 0.92, h: 1 });
        solid(R, t ? [it, t] : [it], {
          x,
          z,
          r,
          hp: 2,
          kind: 'cloth',
          deb: 'paper',
          n: 10,
          y: s * 0.5,
          extra: (dx, dz, p) => leafBurst(R, K, x, s * 0.5, z, 26, dx, dz, p),
        });
        it.leafy = true;
        return it;
      };
      cut('bushN', -8.8, -8.6, 4.2, -PI / 2 + 0.5, 1.15);
      cut('bushN', 8.8, -8.6, 4.2, -PI / 2 - 0.5, 1.15);
      {
        const x = 8.8,
          z = 6.8,
          it = [
            R.put('hedgehog', x, 0, z, { s: 1.75, ry: 0.55 + PI, h: 1.8 }),
            R.put('hogFace', x, 0, z, { s: 1.75, ry: 0.55 + PI, h: 1.8 }),
          ];
        it[1].delay = it[0].delay;
        solid(R, it, {
          x,
          z,
          r: 1.05,
          hp: 4,
          kind: 'cloth',
          deb: 'paper',
          n: 12,
          y: 0.7,
          extra: (dx, dz, p) => leafBurst(R, K, x, 0.8, z, 40, dx, dz, p),
        });
      }
      for (const [k, x, z] of [
        ['bushP', -5.4, -10.9],
        ['bushP', 5.4, -10.9],
        ['bushR', -11.3, -4.0],
        ['bushR', 11.3, -4.0],
        ['bushQ', 11.2, 1.4],
        ['bushK', -11.2, 10.6],
        ['bushP', 11.3, 11.0],
      ])
        cut(k, x, z, 1.5, rng() * 6, 0.5);
      monument(R, 9.1, -4.9, { k: 'b', s: 3.1, ry: 0.4 });
      // water
      {
        const x = -8.6,
          z = 1.6,
          st = [R.put('basin', x, 0, z, { h: 1.6 }), R.put('basinTop', x, 0, z, { h: 3 })];
        if (level > 1) {
          R.put('pool', x, 0, z, { h: 1.6, cast: false });
          R.put('falls', x, 0, z, { h: 1.6, cast: false });
          let t = 0;
          R.anim.push((dt, g) => {
            if (g < 0.9 || !(dt > 0)) return;
            t += dt;
            while (t > 0.05) {
              t -= 0.05;
              const a = Math.random() * TAU,
                [X, Z] = W(R, x + Math.cos(a) * 1.12, z + Math.sin(a) * 1.12);
              R.G.fx?.P?.emit?.(
                7,
                X,
                0.52,
                Z,
                Math.cos(a) * 0.4,
                0.8 + Math.random(),
                Math.sin(a) * 0.4,
                0.35,
                0.02,
                0.012,
                [0.7, 0.8, 0.9],
                0.5,
                6,
                0.2,
              );
            }
          });
        }
        R.collider({
          x,
          z,
          r: 1.92,
          hp: 40,
          prop: {
            kind: 'stone',
            hit: (dx, dz, p) => {
              st[1].sh = 0.4;
              crash(R, 'stone', x - dx * 1.7, 0.6, z - dz * 1.7, 4, dx, dz, p * 0.6);
              const [X, Z] = W(R, x, z);
              for (let i = 0; i < 26 && level > 1; i++) {
                const a = Math.random() * TAU;
                R.G.fx?.P?.emit?.(
                  7,
                  X + Math.cos(a) * 1.2,
                  0.6,
                  Z + Math.sin(a) * 1.2,
                  Math.cos(a) * 1.5 + dx * 2,
                  2.5 + Math.random() * 2.5,
                  Math.sin(a) * 1.5 + dz * 2,
                  0.8,
                  0.05,
                  0.02,
                  [0.75, 0.85, 0.95],
                  0.7,
                  9,
                  0.2,
                );
              }
            },
          },
        });
      }
      // a small bed, a small fence, a small plant. There is a sign. Nobody reads signs
      {
        const x = -7.5,
          z = 7.5;
        R.put('soil', x, 0, z, { h: 0.4, s: [0.9, 1, 1.5] });
        for (const [a, b, r] of [
          [0, 0.86, 0],
          [0, -0.86, PI],
          [1.02, 0, PI / 2],
          [-1.02, 0, -PI / 2],
        ])
          R.put('fence', x + a, 0, z + b, { ry: r, s: a ? [0.86, 0.8, 1] : [1, 0.8, 1], h: 0.8 });
        const p = R.put('bushP', x - 0.15, 0.1, z, { s: 0.95, h: 1.2 }),
          si = R.put('signPost', x + 0.62, 0, z + 0.28, { ry: 0.1, h: 1.4, s: 0.95 }),
          pic = picture(R, K, {
            x: x + 0.62,
            y: 0.875,
            z: z + 0.36,
            ry: 0.1,
            rz: 0.06,
            w: 0.54,
            h: 0.34,
            px: 360,
            draw: skull,
            rough: 0.8,
          });
        solid(R, [p, si], {
          x,
          z,
          r: 0.95,
          hp: 1,
          low: true,
          kind: 'wood',
          deb: 'boxwood',
          n: 14,
          y: 0.5,
          extra: (dx, dz, q) => {
            pic.mesh.visible = false;
            leafBurst(R, K, x, 0.6, z, 14, dx, dz, q);
            const [X, Z] = W(R, x, z);
            for (let i = 0; i < 5; i++) R.G.fx?.smoke?.(X, 0.5, Z, { n: 4, r: 0.9, col: [0.36, 0.22, 0.62], a: 0.45, up: 1, life: 2.4 });
          },
        });
      }
      for (const [x, z, ry] of [
        [3.4, -11.2, 0],
        [-3.4, -11.2, 0],
        [11.4, 4.2, -PI / 2],
      ]) {
        const it = [R.put('stoneBench', x, 0, z, { ry, h: 1 })],
          t = Math.abs(Math.sin(ry)) > 0.7;
        solid(R, it, { x, z, hw: t ? 0.36 : 1.1, hd: t ? 1.1 : 0.36, hp: 4, low: true, kind: 'stone', deb: 'marble', n: 18, y: 0.4 });
      }
      for (const [x, z] of [
        [-10.9, -10.8],
        [10.9, -10.8],
        [-11.2, 6.0],
        [6.2, 11.4],
      ]) {
        const it = [R.put('gardenLamp', x, 0, z, { h: 3.6 })],
          gl = level < 3 ? R.put('lampGlass', x, 0, z, { h: 3.6, cast: false }) : null,
          li = level < 3 ? R.lamp(x, 2.9, z, { k: V(level, 60, 46, 0), r: 14, col: 0xffb868 }) : null;
        if (gl) it.push(gl);
        solid(R, it, {
          x,
          z,
          r: 0.26,
          hp: 3,
          kind: 'iron',
          n: 10,
          y: 1.4,
          extra: () => {
            if (li) li.out = true;
          },
        });
      }
      if (level > 1)
        for (const [x, z] of [
          [-13.0, -9.4],
          [13.2, -7.0],
          [-13.6, 9.0],
        ]) {
          const o = { ry: rng() * 6, s: 1.05 + rng() * 0.15, h: 7, delay: 0.25 };
          R.put('trunk', x, 0, z, o);
          R.put(level === 3 ? 'blossom' : 'crown', x, 0, z, o);
        }
      else
        for (const [x, z] of [
          [-13.0, -9.4],
          [13.2, -7.0],
        ])
          R.put('trunk', x, 0, z, { ry: rng() * 6, s: 1.1, h: 7 });
      for (let i = 0; i < V(level, 40, 64, 70); i++) {
        const a = rng() * TAU,
          d = 6.5 + rng() * 6.5,
          x = Math.cos(a) * d * 1.1,
          z = Math.sin(a) * d;
        if (Math.abs(x) > 12.6 || Math.abs(z) > 12.8) continue;
        const c = (Math.floor((x + 12) / 3) + Math.floor((z + 12) / 3)) % 2;
        if (c && rng() < 0.85) continue;
        R.put('tufts', x, 0, z, { ry: rng() * 6, s: 0.8 + rng() * 0.8, h: 0.5, cast: false });
      }
      if (level === 3)
        for (let i = 0; i < 26; i++) {
          const x = rng.range(-12, 12),
            z = rng.range(-12, 12.5);
          if (Math.hypot(x, z) < 5) continue;
          R.put('daisies', x, 0, z, { ry: rng() * 6, h: 0.3, cast: false });
        }
      mess(R, ['bucket', 'apple', 'apple', 'pw', 'nw', 'bw', 'cup'], 12, { r0: 5 });
    },
  },

  // light through coloured glass, along the diagonals
  chapel: {
    id: 'chapel',
    name: 'Chapel',
    boost: [1, 1.55, 1.35, 1],
    decor: 'chapel',
    floor: (l, li) => ({
      ...FLOORS.flags(l),
      inlay: 'stone',
      cols: li
        ? [
            [0.5, 0.37, 0.14],
            [0.13, 0.12, 0.13],
            [0.64, 0.57, 0.45],
          ]
        : [
            [0.46, 0.34, 0.13],
            [0.42, 0.38, 0.32],
            [0.085, 0.08, 0.09],
          ],
    }),
    look: (l) => ({
      sun: [-0.56, 0.62, -0.3],
      sunCol: V(l, 0xc8d6ff, 0xffd0a0, 0xfff2dc),
      sunK: V(l, 10, 14, 17),
      fillK: V(l, 0.95, 1.25, 0.72),
      vol: 1.7,
      volD: 0.0062,
      exposure: V(l, 1.12, 1.08, 1.0),
      win: { tex: 'glass', n: [-1, 0], o: [0.4, 0, 0.6], w: 11.0, h: 9.6, k: 0.94 },
    }),
    build(R, K) {
      const { rng, level, light } = R;
      stained();
      shell(R, K, { north: 'blind', west: 'tall', east: 'blind', south: 'low', h: 9.4, ruin: by(R, 0.6, 0.12, 0) });
      // the organ. Whoever is thrown against it plays
      {
        const x = 0,
          z = -12.2,
          it = both(R, ['organCase', 'organPipes', 'organKeys', 'organBlack'], x, z, { h: 8, delay: 0.25 });
        let hum = 0;
        const play = (p = 2) => {
          hum = 1;
          for (const i of it) i.sh = Math.min(1, 0.35 + p * 0.08);
          const [X, Z] = W(R, x, z);
          R.G.bus?.emit?.('prop', { kind: 'organ', x: X, z: Z, power: p });
          for (let i = 0; i < 7; i++) R.G.fx?.dust?.(X + rng.range(-3, 3), 5 + rng() * 2, Z + 0.6, { n: 2, r: 0.8, a: 0.25, dz: 0.6 });
        };
        R.collider({ x, z: z + 1.35, hw: 0.8, hd: 0.42, low: true });
        R.collider({
          x,
          z: z - 0.1,
          hw: 3.35,
          hd: 0.8,
          hp: 99,
          prop: {
            kind: 'wood',
            hit: (dx, dz, p) => {
              crash(R, 'wood', x + rng.range(-2, 2), 1, z + 0.9, 3, dx, dz, p * 0.5);
              play(p);
            },
          },
        });
        R.onWall.push((wx, wz, p) => {
          if (wz < -10.5 && Math.abs(wx) < 5) play(p);
        });
        void hum;
      }
      for (const s of [-1, 1])
        picture(R, K, {
          x: s * 7.6,
          y: 5.0,
          z: -12.86,
          w: 2.3,
          h: 6.2,
          px: 90,
          glow: V(level, 1.5, 2.2, 2.6),
          draw: (g, w, h) => lancet(g, w, h, s),
          rise: 9,
        });
      for (const s of [-1, 1]) {
        R.lamp(s * 7.4, 4.0, -10.6, { k: V(level, 34, 48, 40), r: 13, col: s < 0 ? 0x9ab8ff : 0xffb46a, halo: 0 });
      }
      bell(R, 4.4, -2.6, [6.0, -6.4]);
      // rows of benches, all looking at the same thing
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++) {
          if (level === 1 && rng() < 0.3) continue;
          const x = s * 9.2 + rng.range(-0.1, 0.1),
            z = -5.6 + i * 2.55,
            ry = PI + (level === 3 ? 0 : rng.range(-0.13, 0.13)),
            it = R.put('pew', x, 0, z, { ry, h: 1.6 }),
            c = solid(R, [it], { x, z, hw: 1.5, hd: 0.36, hp: 2, kind: 'wood', n: 30, y: 0.7 });
          for (let k = 0; k < 3; k++)
            if (rng() < 0.7) {
              const u = (k - 1) * 0.82 + rng.range(-0.13, 0.13),
                w = -0.46;
              R.loose.add('book', x + u * Math.cos(ry) + w * Math.sin(ry), z - u * Math.sin(ry) + w * Math.cos(ry), {
                y: 0.946,
                on: c.id,
                lie: true,
                ry: ry + Math.sin(u * 40) * 0.3,
              });
            }
        }
      // smoke on a chain, swinging. When it is hit it swings wider
      {
        const x = 0,
          z = -7.3,
          it = R.put('censer', x, 1.9, z, { h: 6, delay: 0.5 });
        let a = 0.26,
          t = 0,
          acc = 0;
        R.anim.push((dt, g) => {
          if (g < 0.4) return;
          t += dt;
          a = 0.24 + (a - 0.24) * Math.exp(-dt * 0.12);
          const q = Math.sin(t * 1.35) * a,
            L = 9.0;
          it.rz = q;
          it.x = x + Math.sin(q) * L;
          it.y = 1.9 + (1 - Math.cos(q)) * L;
          it.b.dirty = true;
          if ((acc += dt) > 0.16 && dt > 0) {
            acc = 0;
            const [X, Z] = W(R, it.x, it.z);
            R.G.fx?.smoke?.(X, it.y + 0.6, Z, { n: 1, r: 0.35, a: 0.2, up: 0.45, life: 3.4, size: 0.8 });
          }
        });
        R.onWall.push((_, __, p) => {
          a = Math.min(0.62, a + p * 0.09);
        });
        R.swing = (p) => {
          a = Math.min(0.62, a + p * 0.09);
        };
        const [X, Z] = W(R, x, z);
        void X;
        void Z;
      }
      for (const [x, z, ry] of [
        [-10.8, -9.9, 0.5],
        [10.8, -9.9, -0.5],
      ]) {
        const it = both(R, ['candleRack', 'candleRows'], x, z, { ry, h: 1.8 }),
          fl = [];
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 4; i++)
            if (rng() < 0.75) {
              const u = -0.72 + (i * 2 + (j % 2)) * 0.205,
                v = 0.27 - j * 0.18;
              fl.push(
                R.fire(x + Math.cos(ry) * u + Math.sin(ry) * v, 0.9 + j * 0.17, z - Math.sin(ry) * u + Math.cos(ry) * v, {
                  size: 0.13,
                  big: false,
                  light: false,
                }),
              );
            }
        fl.push(R.fire(x, 1.3, z, { size: 0.16, big: false, light: true, k: 46, r: 12 }));
        solid(R, it, { x, z, r: 0.75, hp: 1, kind: 'iron', deb: 'wax', n: 16, y: 1, fires: fl });
      }
      {
        const x = 8.4,
          z = 9.4,
          it = both(R, ['fontBowl', 'fontWater'], x, z, { s: 1.15 });
        solid(R, it, { x, z, r: 0.7, hp: 3, kind: 'stone', deb: 'marble', n: 24, y: 0.8 });
      }
      {
        const x = -8.3,
          z = 9.6,
          it = [R.put('lectern', x, 0, z, { ry: PI - 0.5, h: 1.6 }), R.put('openBook', x, 0, z, { ry: PI - 0.5, h: 2 })];
        solid(R, it, { x, z, r: 0.45, hp: 1, kind: 'wood', n: 12, y: 0.9 });
      }
      figure(R, 'b', -4.9, -10.9, 3.0, { mat: light ? 'marble' : 'ebony', ry: 0.4 });
      figure(R, 'b', 4.9, -10.9, 3.0, { mat: light ? 'ebony' : 'marble', ry: -0.4 });
      R.put('hymnBoard', 11.0, 3.3, -12.78, { h: 5 });
      picture(R, K, { x: 11.0, y: 3.3, z: -12.73, w: 0.78, h: 1.3, px: 200, draw: hymns, rough: 0.8 });
      for (const [x, z] of [
        [-11.3, 11.0],
        [11.2, 5.9],
      ])
        candelabrum(R, x, z, true);
      if (level < 3) rubbleLine(R, by(R, 18, 5, 0));
      mess(R, ['paper', 'paper', 'book', 'candleStub', 'candleStub', 'bw', 'bb', 'pw', 'coin'], 24, { r0: 4 });
    },
  },

  // the inside of the thing on the table. It does not stop
  clockwork: {
    id: 'clockwork',
    name: 'Clockwork',
    decor: 'dial',
    floor: (l, li) => ({
      ...FLOORS.plates(l),
      inlay: 'stone',
      cols: li
        ? [
            [0.62, 0.42, 0.15],
            [0.1, 0.075, 0.05],
            [0.5, 0.45, 0.36],
          ]
        : [
            [0.62, 0.42, 0.15],
            [0.02, 0.02, 0.022],
            [0.5, 0.45, 0.36],
          ],
    }),
    look: (l) => ({
      sun: [-0.62, 0.62, -0.2],
      ...(l === 1
        ? {
            sky: 0x5e5a50,
            ground: 0x2a2216,
            shadows: [0.95, 0.99, 1.06],
            highs: [1.05, 1.0, 0.9],
            volSun: 0xc0a070,
            volAmb: 0x181510,
            fogCol: 0x100e0a,
            fogSun: 0x2c2416,
          }
        : {}),
      sunCol: V(l, 0xffe6c4, 0xffc890, 0xffe6bc),
      sunK: V(l, 13.0, 14.0, 14.0),
      fillK: V(l, 0.9, 1.1, 0.95),
      env: V(l, 'night', 'dusk', 'morning'),
      envK: 1.0,
      vol: 1.4,
      volD: 0.0052,
      win: live('dial', { o: [0.2, 0, 0.3], k: 0.93 }),
    }),
    build(R, K) {
      const { rng, level } = R;
      shell(R, K, {
        north: 'blind',
        west: null,
        east: 'blind',
        south: 'low',
        h: 8.8,
        ruin: 0,
        posts: false,
        body: K.mats.iron,
        trim: K.mats.brass,
      });
      const rate = V(level, 0.45, 1, 1.25);
      let T = rng() * 100;
      R.anim.push((dt) => {
        T += dt * rate;
        R.T = T;
      }); // the pendulum is in the middle whenever R.T is a whole number
      // everything hangs together: one tooth moves, all move. The escapement lets go twice a second
      const tick = () => {
        const f = Math.floor(T * 2),
          u = Math.min(1, (T * 2 - f) * 5);
        return (f + 1 - (1 - u) * (1 - u) * (1 + 1.6 * u * (1 - u) * 3)) / 2;
      };
      const g = (key, x, y, z, ry, w, o = {}) => {
        const ph = o.ph || 0,
          it = R.put(key, x, y, z, { ry, h: y + 3, delay: 0.3 + rng() * 0.2, ...o });
        return spin(R, it, (i) => {
          i.rz = ph + tick() * w;
        });
      };
      for (const [key, y, z, w, ph] of [
        ['gearL', 3.3, -6.2, 0.3, 0],
        ['gearM', 5.75, -3.55, -0.51, 0.08],
        ['gearS', 4.15, -2.35, 0.95, 0],
        ['gearL', 3.0, 5.6, -0.3, 0.03],
        ['gearM', 6.0, 7.6, 0.51, 0],
        ['gearM', 1.75, 2.35, 0.51, 0.05],
      ])
        g(key, 12.55, y, z, -PI / 2, w, { ph });
      R.put('bridgeP', 12.35, 3.3, -4.6, { ry: -PI / 2, h: 6 });
      R.put('bridgeP', 12.35, 4.4, 5.9, { ry: -PI / 2, rz: 0.4, h: 6 });
      for (const [y, z] of [
        [3.3, -6.2],
        [5.75, -3.55],
        [3.0, 5.6],
        [6.0, 7.6],
      ])
        R.put('ruby', 12.22, y, z, { ry: -PI / 2, h: 7, cast: false });
      // the west side is open: the great wheels stand between the light and us
      g('gearL', -13.6, 5.2, -4.8, PI / 2, 0.22, { s: 1.75, cast: false });
      g('gearL', -13.9, 6.6, 2.6, PI / 2, -0.22, { s: 1.55, ph: 0.04, cast: false });
      g('gearM', -13.5, 2.0, 7.7, PI / 2, 0.4, { s: 1.5, cast: false });
      /* (the light falls through a dial, play.js: they would only smear it) */ for (const z of [-8.8, -0.6, 6.0, 11.6]) {
        R.put('pillarP', -12.6, 0, z, { s: [1, 1.45, 1], h: 9, cast: false });
        R.collider({ x: -12.6, z, r: 0.45 });
      }
      for (const y of [0.45, 1.05]) R.put('beam', -12.9, y, 0, { s: [0.45, 0.45, 4.2], h: 2, mat: 'brass' });
      // two faces. One has less time than the other
      const faces = [
        [-5.7, 0.62],
        [5.7, 0.975],
      ].map(([x, m], i) => {
        picture(R, K, {
          x,
          y: 4.5,
          z: -12.8,
          w: 4.9,
          h: 4.9,
          round: true,
          px: 128,
          glow: V(level, 0.75, 0.85, 0.95),
          draw: dialFace,
          rise: 8,
        });
        R.put('dialRim', x, 4.5, -12.78, { h: 8 });
        const h = R.put('handH', x, 4.5, -12.66, { h: 8 }),
          mi = R.put('handM', x, 4.5, -12.62, { h: 8 }),
          fl = R.put('dialFlag', x - 0.02, 6.62, -12.6, { h: 8 });
        R.lamp(x, 4.2, -10.6, { k: V(level, 90, 95, 60), r: 17, col: 0xffc47c, halo: 0 });
        return { i, h, mi, fl, m };
      });
      R.anim.push((dt, q) => {
        if (q < 0.4) return;
        const k = Math.floor(T) + Math.min(1, (T % 1) * 8);
        faces.forEach((f) => {
          const a = f.m + (f.i ? k / 2600 : k / 5200);
          const v = f.i ? Math.min(a % 1, 0.9985) : a % 1;
          f.mi.rz = -v * TAU;
          f.h.rz = (-((f.i ? 11 : 9) + v) / 12) * TAU;
          f.fl.rz = f.i ? 0.1 + 1.25 * Math.max(0, (v - 0.955) / 0.045) + Math.sin(T * 12.566) * 0.012 : 0;
          f.mi.b.dirty = f.h.b.dirty = f.fl.b.dirty = true;
        });
      });
      {
        const it = R.put('pendulum', 0, 8.2, -12.35, { h: 9 });
        let kick = 0;
        spin(R, it, (i, dt) => {
          kick = Math.max(0, kick - dt * 0.3);
          i.rz = Math.sin(T * PI) * (0.2 + kick * 0.2);
        });
        R.put('bridgeP', 0, 8.3, -12.5, { h: 9, s: 0.8 });
        R.onWall.push((x, z, p) => {
          kick = 1;
          const [X, Z] = W(R, x, z);
          R.G.fx?.sparks?.(X, 1.5, Z, { n: 16 + p * 8, power: p });
          R.G.bus?.emit?.('prop', { kind: 'bell', x: X, z: Z, power: p });
        });
      }
      // the spring. It has waited for this
      {
        const x = 8.2,
          z = -7.2,
          b = R.put('springBox', x, 0, z, { h: 1.2 }),
          s = R.put('spring', x, 0.06, z, { h: 1.2 });
        let v = 0,
          on = false,
          hop = 0;
        R.anim.push((dt) => {
          if (!on) return;
          v -= dt * 9.8;
          s.y += v * dt;
          if (!hop) {
            s.ry += dt * 9;
            s.rx = Math.min(2 * PI, s.rx + dt * 3.42);
          }
          if (s.y < 0 && v < 0) {
            s.y = 0;
            s.rx = 0;
            v = ++hop < 3 ? -v * 0.3 : 0;
            if (hop === 1) {
              const [X, Z] = W(R, x, z);
              R.G.fx?.dust?.(X, 0.1, Z, { r: 1.6, n: 8 });
            }
          }
          s.s = [1, s.s[1] + ((hop ? 0.35 : 3) - s.s[1]) * (1 - Math.exp(-dt * (hop ? 13 : 5))), 1];
          if (hop > 2 && s.s[1] < 0.36) on = false;
          s.b.dirty = true;
        });
        /* it turns over once in the air and lies down flat */ s.s = [1, 1, 1];
        R.collider({
          x,
          z,
          r: 1.46,
          hp: 4,
          low: true,
          prop: {
            kind: 'iron',
            hit: (dx, dz, p) => {
              b.sh = s.sh = 0.8;
              crash(R, 'brass', x - dx, 0.5, z - dz, 3, dx, dz, p);
            },
            break: (dx, dz, p) => {
              b.on = false;
              b.b.dirty = true;
              on = true;
              v = 9;
              crash(R, 'brass', x, 0.4, z, 26, dx, dz, p + 1);
              const [X, Z] = W(R, x, z);
              R.G.fx?.sparks?.(X, 0.6, Z, { n: 60, power: 4, up: 1.5 });
            },
          },
        });
      }
      {
        const x = -7.6,
          z = -8.2,
          it = R.put('key', x, 0, z, { s: 1.5, ry: 0.5, h: 2.8 });
        spin(R, it, (i) => {
          i.ry = 0.5 - tick() * 0.12;
        });
        solid(R, [it], { x, z, r: 0.75, hp: 5, kind: 'iron', deb: 'brass', n: 20, y: 1.2 });
      }
      for (const [x, z, w, k] of [
        [9.4, 8.6, 0.2, 'gearL'],
        [-9.3, 9.2, -0.26, 'gearM'],
      ]) {
        const it = R.put(k, x, -0.02, z, { rx: -PI / 2, h: 0.5, cast: false });
        (R.steps ||= []).push({ x, z, r: k === 'gearL' ? 2.4 : 1.45, h: 0 }); // (nobody writes across its rim: sim.js page())
        it.ry = 0;
        R.anim.push((dt, q) => {
          if (q < 0.4) return;
          it.rx = -PI / 2;
          it.rz = tick() * w;
          it.b.dirty = true;
        });
      }
      for (const [i, x] of [-2.7, 2.7, -9.9, 9.9].entries()) {
        const it = R.put('drumW', x, 2, -11.9, { h: 5 }),
          c = R.put('arbor', x, 6.4, -11.9, { rx: PI / 2, s: [0.25, 0.25, 7], h: 9, cast: false });
        void c;
        spin(R, it, (o) => {
          o.y = 1.3 + (i % 2 ? 1 : -1) * 0.7 * Math.sin(T * 0.12 + i) + 0.7;
        });
        R.collider({
          x,
          z: -11.9,
          r: 0.42,
          hp: 6,
          prop: {
            kind: 'iron',
            hit: (dx, dz, p) => {
              it.sh = 0.8;
              crash(R, 'brass', x, 1.4, -11.5, 3, dx, dz, p);
            },
          },
        });
      }
      sawWheel(R, 8.5, 0.4, { dir: -1, L: 18.6 });
      for (const [x, z] of [
        [10.9, 3.6],
        [-10.2, 4.6],
      ]) {
        const it = R.put('pillarP', x, 0, z, { s: [1.1, 0.42, 1.1], h: 3 });
        solid(R, [it], { x, z, r: 0.5, hp: 4, kind: 'iron', deb: 'brass', n: 20, y: 1 });
      }
      let st = 0;
      R.anim.push((dt) => {
        if ((st -= dt) < 0 && dt > 0) {
          st = 2 + Math.random() * 3;
          const [X, Z] = W(R, Math.random() < 0.5 ? -11.6 : 11.8, -9 + Math.random() * 18);
          for (let i = 0; i < 4; i++) R.G.fx?.smoke?.(X, 0.2 + i * 0.3, Z, { n: 2, r: 0.7, a: 0.22, up: 2.6, life: 1.8 });
        }
      });
      mess(R, ['cog', 'cog', 'cog', 'coin', 'clock', 'pw', 'rb'], 34, { r0: 5 });
    },
  },
};

// ================================================================== small things
/** leaves fly when a bush is hit for the last time */
function leafBurst(R, K, x, y, z, n, dx, dz, p) {
  const [X, Z] = W(R, x, z),
    u = K.mats.leaf.userData.u,
    a = u.uLf.value,
    b = u.uLg.value,
    P = R.G.fx?.P;
  if (!P) return;
  for (let i = 0; i < n * 2; i++) {
    const t = Math.random(),
      q = Math.random() * TAU,
      s = 1 + Math.random() * 3.5,
      c = [(a.r + (b.r - a.r) * t) * 7, (a.g + (b.g - a.g) * t) * 7, (a.b + (b.b - a.b) * t) * 7];
    P.emit(
      7,
      X + Math.cos(q) * 0.4,
      y * (0.4 + Math.random()),
      Z + Math.sin(q) * 0.4,
      Math.cos(q) * s + dx * p,
      1 + Math.random() * 3.5,
      Math.sin(q) * s + dz * p,
      1.8 + Math.random() * 1.6,
      0.09 + Math.random() * 0.08,
      0.055 + Math.random() * 0.02,
      c,
      1,
      3.2,
      1.6,
      0,
      0.5,
    );
  }
}
const skull = (g, w, h) => {
  g.fillStyle = '#c9a56b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#17100a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${h * 0.62}px ${FONT}`;
  g.fillText('b2', w * 0.7, h * 0.54);
  const x = w * 0.28,
    y = h * 0.44,
    r = h * 0.25;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.fillRect(x - r * 0.62, y + r * 0.6, r * 1.24, r * 0.72);
  g.fillStyle = '#c9a56b';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(x + s * r * 0.42, y + r * 0.05, r * 0.27, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.moveTo(x, y + r * 0.3);
  g.lineTo(x - r * 0.14, y + r * 0.58);
  g.lineTo(x + r * 0.14, y + r * 0.58);
  g.fill();
  for (let i = -1; i < 2; i++) g.fillRect(x + i * r * 0.3 - 1.5, y + r * 0.86, 3, r * 0.4);
};
// numbers of songs. Those who play know what is sung
const hymns = (g, w, h) => {
  g.fillStyle = '#120c08';
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${h * 0.165}px ${FONT}`;
  ['B 90', 'C 42', 'E 60', 'A 00'].forEach((t, i) => {
    g.fillStyle = '#e9dcbc';
    g.fillRect(w * 0.12, h * (0.05 + i * 0.235), w * 0.76, h * 0.195);
    g.fillStyle = '#1b1410';
    g.fillText(t, w / 2, h * (0.155 + i * 0.235));
  });
};
const dialFace = (g, w, h) => {
  const c = w / 2,
    q = g.createRadialGradient(c, c, 0, c, c, c);
  q.addColorStop(0, '#fff0cf');
  q.addColorStop(0.75, '#f6d9a2');
  q.addColorStop(1, '#a9793c');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = q;
  g.beginPath();
  g.arc(c, c, c * 0.985, 0, 7);
  g.fill();
  g.strokeStyle = g.fillStyle = '#1c130b';
  for (let i = 0; i < 60; i++) {
    const a = (i * PI) / 30,
      l = i % 5 ? 0.9 : 0.865;
    g.lineWidth = i % 5 ? 2.5 : 7;
    g.beginPath();
    g.moveTo(c + Math.sin(a) * c * 0.94, c - Math.cos(a) * c * 0.94);
    g.lineTo(c + Math.sin(a) * c * l, c - Math.cos(a) * c * l);
    g.stroke();
  }
  g.lineWidth = 2;
  g.beginPath();
  g.arc(c, c, c * 0.955, 0, 7);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${w * 0.088}px ${FONT}`;
  'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((n, i) => {
    const a = (i * PI) / 6;
    g.save();
    g.translate(c + Math.sin(a) * c * 0.73, c - Math.cos(a) * c * 0.73);
    g.rotate(a);
    g.fillText(n, 0, 0);
    g.restore();
  });
};
// ---- coloured glass
const GL = {
  b: ['#2f62d8', '#4f86f0', '#86b0ff'],
  g: ['#2fa878', '#5fd0a0', '#a8ecc8'],
  y: ['#ffb52e', '#ffd060', '#ffe9a8'],
  r: ['#e8542e', '#f58058', '#ffb898'],
  w: ['#efe9dc', '#fbf7ee', '#ffffff'],
  v: ['#7a52e0', '#a080f4', '#ccb8ff'],
};
function glassPane(x, X, Y, w, h, cols, k, r) {
  const lead = 5;
  for (let j = 0; j * k * 0.5 < h + k; j++)
    for (let i = -1; i * k < w + k; i++) {
      const cx = X + i * k + (j % 2 ? k / 2 : 0),
        cy = Y + j * k * 0.5;
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      x.beginPath();
      x.moveTo(cx, cy - k * 0.5);
      x.lineTo(cx + k * 0.5, cy);
      x.lineTo(cx, cy + k * 0.5);
      x.lineTo(cx - k * 0.5, cy);
      x.closePath();
      x.fill();
      x.lineWidth = lead;
      x.strokeStyle = '#000';
      x.stroke();
    }
}
const seeded = (a) => () => (a = (a * 48271 + 11) % 2147483647) / 2147483647;
/** the picture in the glass: a mitre with its slit, a board turned on its corner around it */
function glassArt(x, cx, cy, s, r) {
  const L = 7;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const u = (i - j) * s * 0.155,
        v = (i + j - 7) * s * 0.155;
      x.fillStyle = (i + j) % 2 ? GL.y[Math.floor(r() * 3)] : i < 4 === j < 4 ? GL.b[Math.floor(r() * 3)] : GL.v[Math.floor(r() * 3)];
      x.beginPath();
      x.moveTo(cx + u, cy + v - s * 0.155);
      x.lineTo(cx + u + s * 0.155, cy + v);
      x.lineTo(cx + u, cy + v + s * 0.155);
      x.lineTo(cx + u - s * 0.155, cy + v);
      x.closePath();
      x.fill();
      x.lineWidth = L;
      x.strokeStyle = '#000';
      x.stroke();
    }
  x.lineWidth = L * 1.6;
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.moveTo(cx, cy - s * 0.66);
  x.bezierCurveTo(cx + s * 0.52, cy - s * 0.25, cx + s * 0.44, cy + s * 0.12, cx + s * 0.26, cy + s * 0.3);
  x.lineTo(cx - s * 0.26, cy + s * 0.3);
  x.bezierCurveTo(cx - s * 0.44, cy + s * 0.12, cx - s * 0.52, cy - s * 0.25, cx, cy - s * 0.66);
  x.closePath();
  x.fill();
  x.stroke();
  x.fillStyle = GL.r[0];
  x.beginPath();
  x.rect(cx - s * 0.36, cy + s * 0.32, s * 0.72, s * 0.13);
  x.fill();
  x.stroke();
  x.beginPath();
  x.moveTo(cx + s * 0.1, cy - s * 0.4);
  x.lineTo(cx + s * 0.02, cy - s * 0.02);
  x.lineWidth = L * 2.4;
  x.stroke();
}
function stained() {
  addWindow('glass', () => {
    const n = 1024,
      c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d'),
      r = seeded(41);
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    const lights = [
      [60, 280, 0.72],
      [372, 280, 1],
      [684, 280, 0.72],
    ];
    for (const [X, w, hk] of lights) {
      x.save();
      const top = 40 + (1 - hk) * 420,
        B = n - 40;
      x.beginPath();
      x.moveTo(X, B);
      x.lineTo(X, top + w * 0.8);
      x.quadraticCurveTo(X, top + w * 0.25, X + w / 2, top);
      x.quadraticCurveTo(X + w, top + w * 0.25, X + w, top + w * 0.8);
      x.lineTo(X + w, B);
      x.closePath();
      x.clip();
      glassPane(
        x,
        X,
        top,
        w,
        B - top,
        X === 372
          ? [GL.w[0], GL.w[1], GL.b[2], GL.y[2], GL.y[1], GL.b[1]]
          : [GL.b[1], GL.b[2], GL.w[1], GL.g[1], GL.g[2], GL.y[1], GL.v[1], GL.v[2], GL.r[2]],
        62,
        r,
      );
      x.lineWidth = 16;
      x.strokeStyle = '#000';
      for (let y = top + 180; y < B; y += 190) {
        x.beginPath();
        x.moveTo(X, y);
        x.lineTo(X + w, y);
        x.stroke();
      }
      if (X === 372) glassArt(x, X + w / 2, n * 0.47, w * 0.44, r);
      else {
        x.fillStyle = GL.r[1];
        x.beginPath();
        x.arc(X + w / 2, n * 0.62, w * 0.27, 0, 7);
        x.fill();
        x.lineWidth = 10;
        x.stroke();
        x.fillStyle = GL.y[1];
        x.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i * PI) / 8,
            q = (i % 2 ? 0.11 : 0.24) * w;
          x[i ? 'lineTo' : 'moveTo'](X + w / 2 + Math.sin(a) * q, n * 0.62 - Math.cos(a) * q);
        }
        x.closePath();
        x.fill();
        x.lineWidth = 6;
        x.stroke();
      }
      x.restore();
    }
    const d = document.createElement('canvas');
    d.width = d.height = n;
    const y = d.getContext('2d');
    y.fillStyle = '#000';
    y.fillRect(0, 0, n, n);
    y.filter = 'blur(4px)';
    y.drawImage(c, 0, 0);
    return d;
  });
}
const lancet = (x, w, h, s) => {
  const r = seeded(s > 0 ? 9 : 17);
  x.fillStyle = '#000';
  x.fillRect(0, 0, w, h);
  x.save();
  x.beginPath();
  x.moveTo(w * 0.06, h * 0.98);
  x.lineTo(w * 0.06, w * 0.75);
  x.quadraticCurveTo(w * 0.06, w * 0.22, w / 2, h * 0.015);
  x.quadraticCurveTo(w * 0.94, w * 0.22, w * 0.94, w * 0.75);
  x.lineTo(w * 0.94, h * 0.98);
  x.closePath();
  x.clip();
  glassPane(
    x,
    0,
    0,
    w,
    h,
    s > 0 ? ['#c9861f', '#e0a83a', '#8f3a22', '#f0c566', '#b5552c'] : ['#2f55a8', '#4a77c8', '#23407e', '#7fa2dc', '#3b7d74'],
    w * 0.16,
    r,
  );
  glyph(x, s > 0 ? 'q' : 'b', 'w', w / 2, h * 0.52, w * 0.78);
  x.strokeStyle = '#000';
  x.lineWidth = w * 0.03;
  for (let i = 1; i < 5; i++) {
    x.beginPath();
    x.moveTo(0, (h * i) / 5);
    x.lineTo(w, (h * i) / 5);
    x.stroke();
  }
  x.restore();
};
void THREE;
void at;
