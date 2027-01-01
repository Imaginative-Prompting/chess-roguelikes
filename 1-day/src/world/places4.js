// Places, fifth part: the hall and the cell, built anew.
import {
  PI,
  shell,
  column,
  stump,
  brazier,
  crate,
  barrel,
  urn,
  candelabrum,
  candles,
  rubbleLine,
  torch,
  banner,
  crash,
  solid,
  both,
  picture,
} from './blocks.js';
import { by, mess } from './places.js';
import { V, figure } from './places2.js';
import { FLOORS } from './floors.js';
import { hands, cage, cellDoor, marks, tallies, wanted } from './wonders.js';
import { live } from './play.js';

export const PLACES4 = {
  // before every game somebody holds out two fists
  hall: {
    id: 'hall',
    name: 'Hall',
    boost: [1, 1.35, 1.6, 1],
    decor: 'tour',
    floor: (l, li) => (li ? {} : { tone: [0.86, 0.012, 0.14, [0.06, 0.104, 0.084], [0.185, 0.235, 0.195]], td: [0.74, 0.74, 0.74] }),
    look: (l) => ({
      sun: [-0.38, 0.62, 0.5],
      win: live('flag', { o: [0.3, 0, -0.4], k: V(l, 0.8, 0.74, 0.7) }),
      ...V(l, { fillK: 1.1, sunK: 8.0 }, { fillK: 1.6, sunK: 9.5 }, { sunK: 10.5 }),
    }),
    build(R, K) {
      const { rng, level } = R;
      shell(R, K, { north: 'arches' });
      hands(R, K);
      if (level === 3) {
        for (const [x, z] of [
          [-10.2, -8.6],
          [10.2, -8.6],
          [-10.2, 0.4],
          [10.2, 0.4],
        ])
          column(R, x, z);
        for (const [x, z] of [
          [-10.5, 9.5],
          [10.5, 9.5],
        ])
          urn(R, x, z, 1.1);
        for (const u of [-8, 8]) banner(R, K, 'n', u, 6.6, 'red');
        brazier(R, 0, -11.4);
        candelabrum(R, -11, 5.4, true);
        candelabrum(R, 11, 5.4, true);
      } else {
        const c = rng.shuffle([-1, 1]);
        column(R, -10.2, -7.0);
        column(R, 10.2, -7.0);
        stump(R, c[0] * 10.6, 3.6, true);
        stump(R, c[1] * 9.8, 4.5);
        brazier(R, -11.0, -1.2);
        brazier(R, 11.0, 1.2);
        brazier(R, 0, -11.4);
        {
          const x = rng.chance(0.5) ? -8.2 : 8.0,
            z = 9.2,
            ry = rng.range(1.1, 2.0);
          R.put('drum2', x, 0, z, { ry, h: 1.6 });
          for (const k of [-0.65, 0.65])
            R.collider({
              x: x + Math.sin(ry) * k,
              z: z + Math.cos(ry) * k,
              r: 0.8,
              hp: 99,
              prop: { kind: 'stone', hit: (dx, dz, p) => crash(R, 'stone', x, 0.9, z, 3, dx, dz, p * 0.6) },
            });
        }
        if (level === 2) {
          banner(R, K, 'n', 8.0, 5.6, 'red');
          barrel(R, 10.8, 9.6);
          barrel(R, 11.4, 8.5);
        } else candles(R, -4.2, 11.2, true);
        rubbleLine(R, level === 1 ? 26 : 16);
      }
    },
  },

  // the book says where somebody like you belongs
  prison: {
    id: 'prison',
    name: 'Cell',
    decor: 'tally',
    floor: (l, li) => ({
      ...FLOORS.flags(l),
      light: { tl: [0.72, 0.79, 0.88] },
      dark: { tl: [0.4, 0.445, 0.51] },
      inlay: 'paint',
      cols: li
        ? [
            [0.62, 0.58, 0.5],
            [0.3, 0.3, 0.3],
            [0.62, 0.58, 0.5],
          ]
        : [
            [0.34, 0.33, 0.31],
            [0.2, 0.2, 0.2],
            [0.34, 0.33, 0.31],
          ],
    }),
    look: (l) => ({
      ...V(
        l,
        { sunK: 8.6, sunCol: 0xb4ccff, fillK: 1.12 },
        { sunK: 10.5, sunCol: 0xffb074, fillK: 1.25 },
        { sunK: 12.5, sunCol: 0xffe9c2, fillK: 0.85 },
      ),
      exposure: V(l, 1.18, 1.14, 1.0),
      vol: 1.5,
      volD: 0.0062,
      win: live('bars', { o: [-1.0, 0, 0.6], k: 0.93 }),
    }),
    build(R, K) {
      const { rng, level, light } = R;
      shell(R, K, { north: 'slits', west: 'slits', east: 'blind', h: 7, ruin: [0.55, 0.2, 0][level - 1] });
      R.win = null;
      const door = cellDoor(R, 3.2);
      cage(R, K, { x: -2.0, z: -7.2, wx: -2.0, wz: -11.6, door });
      // twenty-three steps long, somebody has counted. A bed, a blanket with squares on it, and men made of bread
      {
        const x = -7.9,
          z = -12.21,
          it = both(R, ['bunk', 'bunkChain', 'blanket', 'pillow'], x, z, { h: 1.6, delay: 0.35 });
        it[1].z = z;
        it[3].x = x + 0.78;
        const c = solid(R, it, {
          x,
          z,
          hw: 1.15,
          hd: 0.55,
          hp: 2,
          kind: 'wood',
          n: 26,
          y: 0.5,
          extra: () => crash(R, 'paper', x, 0.8, z, 14, 0, 1, 1.5),
        });
        const b = 0.115,
          N = [
            ['k', 6, 0, 0],
            ['r', 5, 0, 0],
            ['p', 5, 1, 0],
            ['p', 6, 1, 0],
            ['p', 7, 1, 0],
            ['n', 2, 2, 0],
            ['q', 3, 3, 1],
            ['b', 2, 4, 1],
            ['p', 4, 4, 1],
            ['n', 5, 5, 1],
            ['p', 1, 6, 1],
            ['p', 0, 6, 1],
            ['k', 6, 7, 1],
          ];
        for (const [k, f, r, w] of N)
          R.loose.add('m' + k, x + (f - 3.5) * b, z + (r - 3.5) * b, {
            y: 0.61,
            on: c.id,
            s: 1.35,
            col: w ? 0xd8c090 : 0x4a3a2a,
            lie: rng() < 0.12,
          });
        for (let i = 0; i < 7; i++) R.loose.add('crumb', x + rng.range(-0.9, 0.9), z + rng.range(-0.3, 0.45), { y: 0.605, on: c.id });
        R.loose.add('book', x - 0.86, z + 0.06, { y: 0.595, on: c.id, s: 0.7, col: 0x5a1c14 });
      }
      const lost = (R.G.settings?.get?.('book') || []).filter((b) => !b.won).length;
      marks(R, K, { x: -8.0, y: 2.75, z: -12.86, w: 3.3, h: 1.9, draw: tallies(Math.max(7, Math.min(120, lost + 4)), 3) });
      marks(R, K, { x: 12.86, y: 2.3, z: -1.2, ry: -PI / 2, w: 5.4, h: 2.4, draw: tallies(65, 8) });
      marks(R, K, { x: 12.86, y: 1.9, z: 6.6, ry: -PI / 2, w: 3.6, h: 1.7, draw: tallies(33, 5) });
      picture(R, K, { x: 6.35, y: 2.15, z: -12.8, rz: -0.03, w: 1.02, h: 1.42, px: 230, rough: 0.95, draw: wanted });
      // nobody ever kept a king safer than his own men
      {
        const m = light ? ['ebony', 'boxwood'] : ['boxwood', 'ebony'],
          f = (k, x, z, s, ry, mat) => figure(R, k, x, z, s, { ry, mat, r: 0.3, hp: 5 });
        f('k', 11.35, -11.3, 1.95, 0, m[0]);
        f('r', 9.85, -11.35, 1.42, 0, m[0]);
        f('p', 9.9, -9.85, 1.18, 0, m[0]);
        f('p', 11.4, -9.8, 1.18, 0, m[0]);
        f('n', 8.35, -9.8, 1.6, -2.3, m[1]);
      }
      for (const [x, z] of [
        [-9.6, 3.6],
        [-9.6, 7.9],
        [9.8, 4.6],
        [9.8, 8.9],
      ]) {
        if (level === 1 && rng() < 0.3) continue;
        const it = R.put('bars', x, 0, z, { ry: PI / 2, h: 5, s: [1, 0.46, 1] });
        /* only as high as a man: we look along these rows, and one bar behind the other is a black wall */ for (const k of [-1.4, 0, 1.4])
          R.collider({
            x,
            z: z + k,
            hw: 0.2,
            hd: 0.72,
            hp: 99,
            prop: {
              kind: 'iron',
              hit: (dx, dz, p) => {
                it.sh = Math.min(0.5, 0.15 + p * 0.07);
                const [X, Z] = [R.X + x, R.Z + z + k];
                R.G.fx?.sparks?.(X, 1.4, Z, { n: 10, dx, dz, power: p });
              },
            },
          });
      }
      for (const [x, y, z, ry] of [
        [-12.8, 2.1, -4.0, PI / 2],
        [-12.8, 2.1, 1.4, PI / 2],
        [12.8, 2.1, -4.8, -PI / 2],
        [-4.9, 2.1, -12.84, 0],
      ])
        R.put('ringWall', x, y, z, { ry, h: 4 });
      for (let i = 0; i < 8; i++) {
        const s = rng.pick(['e', 'w']),
          u = rng.range(-11, 11);
        R.put('chain', s === 'e' ? 12.7 : -12.7, rng.range(3.4, 5), u, { h: 5, ry: rng() * 3 });
      }
      {
        const x = -11.0,
          z = -8.6,
          it = [R.put('bucketP', x, 0, z, { h: 1 })];
        solid(R, it, { x, z, r: 0.36, hp: 1, kind: 'wood', n: 14, y: 0.4 });
      }
      barrel(R, -11.2, 5.0);
      barrel(R, -11.4, 6.3);
      crate(R, -11.1, 9.8, 0.95);
      crate(R, 11.3, 10.4, 1.0);
      crate(R, 11.5, 6.6, 0.85);
      torch(R, 'n', -5.0, 3.1);
      torch(R, 'n', 7.6, 3.1);
      if (level < 3) brazier(R, 11.0, 1.6, { k: 80 });
      if (level === 1) candles(R, -4.6, 11.3, true);
      for (const [x, z] of [
        [-6.2, -8.9],
        [7.0, 6.4],
        [-6.6, 5.2],
      ])
        R.loose.add('ironBall', x, z);
      R.loose.add('stool', -9.6, -9.9);
      mess(R, ['bone', 'bone', 'skull', 'cup', 'plate', 'crumb', 'crumb', 'pb', 'pw', 'candleStub', 'shoe'], 24, { r0: 4.6 });
      if (level < 3) rubbleLine(R, by(R, 18, 9, 0));
    },
  },
};
