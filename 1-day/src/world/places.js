// Places out of the world of chess, second part. Nothing explains them.
import {
  PI,
  shell,
  crate,
  barrel,
  urn,
  candelabrum,
  candles,
  rubbleLine,
  crash,
  solid,
  both,
  chessTable,
  game,
  picture,
  glyph,
  FONT,
} from './blocks.js';
import { HORSE } from './drawings.js';
import { FLOORS } from './floors.js';
import { greatBook, unfinished, scaffold } from './wonders.js';
import { bookcase, moon, rig } from './traps.js';
import { live } from './play.js';

export const by = (R, a, b, c) => [a, b, c][R.level - 1];
/** walls of a house: wood below, paper above. col, col2 the paper; kind 0 paint 1 damask 2 stripes 3 tiles 4 */
export function house(
  R,
  K,
  {
    north = 'blind',
    west = 'tall',
    east = 'blind',
    south = 'low',
    h = 7.2,
    wain = 1.55,
    kind = 1,
    col = [0.13, 0.025, 0.02],
    col2 = [0.22, 0.05, 0.035],
    wood = null,
    tileTo = 2.4,
    worn = 1,
    ruin = by(R, 0.85, 0.3, 0),
    core = [0.42, 0.36, 0.32],
    gild = false,
  } = {},
) {
  const u = K.mats.interior.userData.u,
    t = K.mats.trimWood.userData.u,
    k = by(R, 0.72, 0.85, 1.15);
  u.uWAt.value.set(R.X, R.Z);
  u.uCore.value.setRGB(...core);
  u.uWall.value.set(wain, kind, by(R, 0.9, 0.42, 0) * worn, gild ? -(h - 0.7) : tileTo);
  u.uWC.value.setRGB(...col.map((v) => v * k));
  u.uWD.value.setRGB(...col2.map((v) => v * k));
  const [a, b] = wood || [
    [0.022, 0.011, 0.007],
    [0.125, 0.062, 0.032],
  ];
  for (const m of [u, t]) {
    m.uWA.value.setRGB(...a);
    m.uWB.value.setRGB(...b);
  }
  t.uWR.value = by(R, 0.3, 0.12, 0);
  return shell(R, K, { h, ruin, north, west, east, south, posts: false, body: K.mats.interior, trim: K.mats.trimWood });
}
/** loose things around the edge and a few in the middle */
export const mess = (R, list, n, o = {}) => R.loose.scatter(list, Math.round(n * by(R, 1.15, 1, 0.6)), { r0: 4.5, r1: 12, ...o });

export const PLACES = {
  // small tables, a game on each, everybody left in a hurry. Somebody has thrown gold on the floor
  cafe: {
    id: 'cafe',
    name: 'Café',
    decor: 'salon',
    floor: (l) => FLOORS.checker(l),
    look: (l) => ({
      sun: [-0.44, 0.6, 0.46],
      win: live('shop', { o: [0.3, 0, -0.4] }),
      ...(l === 2
        ? { sunK: 8.6, fillK: 1.4, exposure: 1.2 }
        : l === 1
          ? {
              sunCol: 0xbcd8d8,
              sunK: 9.0,
              sky: 0x4c7466,
              ground: 0x2a2818,
              fillK: 1.12,
              shadows: [0.91, 1.01, 1.06],
              highs: [1.04, 1.01, 0.92],
              volSun: 0x84a8a0,
              volAmb: 0x111c1a,
              fogCol: 0x0b1412,
              fogSun: 0x1b2e28,
            }
          : { sunK: 10.5 }),
    }),
    build(R, K) {
      const { rng, level } = R;
      house(R, K, { north: 'blind', west: 'tall', east: 'blind', kind: 1, col: [0.035, 0.085, 0.06], col2: [0.07, 0.15, 0.105], h: 6.6 });
      {
        const x = 4.6,
          z = -11.5,
          it = both(R, ['bar', 'barTop', 'barRail'], x, z, { delay: 0.3 });
        const c = solid(R, it, { x, z, hw: 3.7, hd: 0.5, hp: 5, kind: 'wood', n: 40, y: 0.7 });
        both(R, ['barShelf'], x, -12.7, { y: 1.5, h: 4 });
        R.put('bottles', x, 1.5, -12.62, { h: 4 });
        for (let i = 0; i < 9; i++)
          R.loose.add(rng.pick(['cup', 'bottle', 'bottle', 'plate']), x - 3.2 + rng() * 6.2, z + rng.range(-0.25, 0.3), {
            y: 1.21,
            on: c.id,
            s: 0.8,
          });
        for (let i = 0; i < 4; i++)
          R.loose.add('stool', x - 2.6 + i * 1.7 + rng.range(-0.3, 0.3), z + 1.25 + rng() * 0.4, { lie: level < 3 && rng() < 0.3 });
        R.lamp(x, 3.4, -11.6, { k: 55, r: 12, col: 0xffc27a });
      }
      const spots = [
        [-6.6, -5.4],
        [-10.2, -0.6],
        [-6.4, 5.6],
        [6.8, -4.6],
        [10.1, 1.8],
        [5.8, 6.4],
        [-1.2, 10.8],
        [-10.4, -9.6],
      ];
      const gold = rng.int(spots.length);
      spots.forEach(([x, z], i) => {
        if (level === 1 && i !== gold && rng() < 0.18) return;
        chessTable(R, x + rng.range(-0.3, 0.3), z + rng.range(-0.3, 0.3), { cups: 1 + rng.int(2) });
        if (i === gold)
          for (let k = 0; k < 34; k++) {
            const a = rng() * 6.28,
              d = 0.7 + Math.pow(rng(), 0.7) * 2.6;
            R.loose.add('coin', x + Math.cos(a) * d, z + Math.sin(a) * d, { lie: true });
          }
      });
      for (const [x, z] of [
        [-11.4, -11.3],
        [11.3, 11.2],
      ]) {
        const it = both(R, ['coatStand', 'hats', 'coat'], x, z, { ry: rng() * 6 });
        solid(R, it, { x, z, r: 0.4, hp: 1, kind: 'wood', n: 10, y: 1 });
      }
      for (const z of [-7.8, 0, 7.8]) {
        R.put('spot', 11.6, 3.6, z, { h: 6 });
        R.lamp(10.4, 3.0, z, { k: by(R, 42, 85, 30), r: 13, col: 0xffb060 });
      }
      for (const [x, z] of [
        [-6.6, -5.4],
        [-6.4, 5.6],
      ]) {
        R.put('spot', x, 3.9, z, { h: 6 });
        R.lamp(x, 3.2, z, { k: by(R, 26, 80, 24), r: 12, col: 0xffb060 });
      }
      if (level === 1) candles(R, -5.4, 11.2, true);
      mess(R, ['paper', 'paper', 'cup', 'plate', 'bottle', 'pw', 'pb', 'nw', 'rb', 'bw', 'qb'], 34, { r0: 2.2 });
      if (level < 3) rubbleLine(R, by(R, 16, 6, 0));
    },
  },

  // books. more books. The five fat ones are lettered A to E
  library: {
    id: 'library',
    name: 'Library',
    decor: 'rugA',
    floor: (l, li) => ({
      ...FLOORS.parquet(l),
      inlay: 'rug',
      cols: li
        ? [
            [0.088, 0.112, 0.14],
            [0.105, 0.034, 0.03],
            [0.4, 0.31, 0.19],
          ]
        : [
            [0.046, 0.104, 0.088],
            [0.105, 0.028, 0.03],
            [0.36, 0.29, 0.17],
          ],
    }),
    look: (l) => ({
      win: live('lead', { o: [0.2, 0, 0.2] }),
      ...(l === 2 ? { sunK: 9.0, fillK: 1.5, exposure: 1.2 } : l === 1 ? { sunK: 9.0, fillK: 1.15 } : { sunK: 11.5 }),
    }),
    build(R, K) {
      const { rng, level } = R;
      house(R, K, { north: 'blind', west: 'tall', east: 'blind', kind: 0, col: [0.055, 0.085, 0.062], wain: 1.2, h: 7.4 });
      for (let i = 0; i < 46; i++) R.loose.add('book', 0, 0, { gone: true });
      const rows = [];
      const shelf = (x, z, ry) => {
        if (level === 1 && rng() < 0.14) return;
        const o = { ry, h: 5.6, delay: 0.25 + rng() * 0.2, rz: level === 1 && rng() < 0.2 ? rng.range(-0.09, 0.09) : 0 },
          a = R.put('shelfTall', x, 0, z, o),
          b = R.put('shelfTallBooks', x, 0, z, o);
        rows.push({ x, z, ry, a, b, left: 16 });
      };
      for (let i = 0; i < 7; i++) shelf(-9.15 + i * 3.05, -12.5, 0);
      for (let i = 0; i < 7; i++) shelf(12.5, -9.15 + i * 3.05, -PI / 2);
      // books fall when somebody is thrown against them
      R.onWall.push((x, z, p) => {
        for (const r of rows) {
          const d = Math.hypot(r.x - x, r.z - z);
          if (d > 2.3) continue;
          r.a.sh = r.b.sh = Math.min(1, 0.5 + p * 0.1);
          const n = Math.min(r.left, 2 + Math.round(p * 1.6)),
            ox = Math.sin(r.ry),
            oz = Math.cos(r.ry);
          r.left -= n;
          for (let i = 0; i < n; i++) {
            const u = rng.range(-1.2, 1.2);
            R.loose.toss(
              'book',
              r.x + ox * 0.6 + oz * u,
              1.6 + rng() * 3.2,
              r.z + oz * 0.6 - ox * u,
              ox * (1.5 + rng() * 2) + rng.range(-1, 1),
              rng() * 1.5,
              oz * (1.5 + rng() * 2) + rng.range(-1, 1),
            );
          }
          if (p > 2) crash(R, 'paper', r.x + ox, 3, r.z + oz, 10, ox, oz, 1.4);
        }
      });
      {
        const ry = 0.16,
          x = 3.4,
          z = -11.35;
        R.put('ladder', x, 0, z, { rx: -0.19, ry, h: 5 });
      }
      const readTable = (x, z, ry) => {
        const it = [R.put('deskBig', x, 0, z, { ry, h: 1.5 })],
          turned = Math.abs(Math.sin(ry)) > 0.7,
          c = solid(R, it, {
            x,
            z,
            hw: turned ? 0.8 : 1.65,
            hd: turned ? 1.65 : 0.8,
            hp: 2,
            kind: 'wood',
            n: 26,
            y: 0.8,
            extra: () => {
              for (const l of ls) l.out = true;
            },
          }),
          p = (u, v) => [x + Math.cos(ry) * u + Math.sin(ry) * v, z - Math.sin(ry) * u + Math.cos(ry) * v],
          ls = [];
        for (const u of [-1.0, 1.0]) {
          const [lx, lz] = p(u, -0.35);
          it.push(R.put('bankLamp', lx, 0.97, lz, { ry, h: 2 }), R.put('bankShade', lx, 0.97, lz, { ry, h: 2 }));
          const q = p(u, 0.1);
          ls.push(R.lamp(q[0], 1.72, q[1], { k: by(R, 22, 25, 14), r: 7.8, col: 0xffdf9a, halo: 0 }));
        }
        {
          const [bx, bz] = p(0.05, 0.05);
          it.push(R.put('openBookT', bx, 0.972, bz, { ry: ry + 0.15, h: 2 }));
        }
        for (let i = 0; i < 9; i++) {
          const [bx, bz] = p(rng.range(-1.4, 1.4), rng.range(-0.55, 0.5));
          if (Math.abs(bx - x) < 0.45 && Math.abs(bz - z) < 0.4) continue;
          R.loose.add(rng.pick(['book', 'book', 'paper', 'paper', 'mp', 'mn']), bx, bz, { y: 0.98, on: c.id, lie: rng() < 0.8 });
        }
        for (const s of [-1, 1]) {
          const [cx, cz] = p(rng.range(-0.7, 0.7), s * 1.35);
          R.loose.add('chair', cx, cz, { ry: ry + (s > 0 ? PI : 0) + rng.range(-0.4, 0.4), lie: level < 3 && rng() < 0.4 });
        }
      };
      readTable(-7.6, -5.2, PI / 2 + 0.06);
      readTable(7.8, 4.8, PI / 2 - 0.05);
      bookcase(R, 9.4, -3.9, PI / 2, { to: [-1, 0] });
      bookcase(R, -9.4, 1.7, PI / 2, { to: [1, 0] }); // tall things stand at the sides: what is behind them nobody can see (notes/tests/infront.mjs)
      {
        const x = 9.7,
          z = -7.4,
          it = both(R, ['globe', 'globeStand', 'globeRing'], x, z, { ry: rng() * 6 });
        solid(R, it, { x, z, r: 0.85, hp: 1, kind: 'wood', n: 14, y: 1.2, extra: () => crash(R, 'paper', x, 1.2, z, 10, 0, 1, 2) });
        R.anim.push((dt) => {
          it[0].ry += dt * 0.1 * (1 + it[0].sh * 90);
          it[0].b.dirty = true;
        });
      }
      {
        const x = -6.8,
          z = 6.2,
          ry = 0.7,
          it = [R.put('lectern', x, 0, z, { ry, h: 1.6 }), R.put('openBook', x, 0, z, { ry, h: 2 })];
        solid(R, it, { x, z, r: 0.45, hp: 1, kind: 'wood', n: 12, y: 0.9 });
      }
      {
        const x = -1.5,
          z = 11.2,
          it = both(R, ['cardCase', 'cardKnobs'], x, z, { ry: PI, h: 1.7 }),
          c = solid(R, it, {
            x,
            z,
            hw: 1.25,
            hd: 0.4,
            hp: 2,
            kind: 'wood',
            n: 24,
            y: 0.9,
            extra: () => crash(R, 'paper', x, 1.3, z, 30, 0, -1, 3),
          });
        R.loose.add('kb', x - 0.7, z, { y: 1.6, on: c.id });
        R.loose.add('candleStub', x + 0.6, z, { y: 1.6, on: c.id });
      }
      // the game outside is written down in here, while it is played
      greatBook(R, K, 0, -8.5);
      for (const s of [-1, 1]) candelabrum(R, s * 2.75, -9.0, true);
      for (const [x, z, ry] of [
        [-10.5, -1.3, 1.2],
        [10.5, 0.7, -1.4],
      ]) {
        const it = both(R, ['armchair', 'armFeet'], x, z, { ry });
        solid(R, it, { x, z, r: 0.72, hp: 2, kind: 'cloth', deb: 'wood', n: 14, y: 0.6 });
        const lx = x + Math.cos(ry) * 1.15,
          lz = z - Math.sin(ry) * 1.15,
          l = both(R, ['floorLamp'], lx, lz),
          sh = R.put('lampShade', lx, 1.72, lz, { h: 3, delay: 0.4 }),
          li = R.lamp(lx, 2.0, lz, { k: by(R, 40, 62, 26), r: 13, col: 0xffb868 });
        solid(R, [...l, sh], {
          x: lx,
          z: lz,
          r: 0.3,
          hp: 1,
          kind: 'iron',
          deb: 'brass',
          n: 8,
          y: 1.2,
          extra: () => {
            li.out = true;
          },
        });
      }
      if (level < 3) candelabrum(R, -10.9, -10.6, true);
      if (level === 1) {
        candles(R, 10.9, 10.7, true);
        rubbleLine(R, 8);
      }
      for (let i = 0; i < 9; i++)
        R.put('bookPile', rng.range(-11.4, 11.0), 0, rng.pick([rng.range(-11.7, -11.0), rng.range(10.6, 11.6)]), { ry: rng() * 6, h: 0.8 });
      mess(R, ['book', 'book', 'paper', 'paper', 'paper', 'pw', 'nb', 'qw', 'bb'], 40, { r0: 3.4 });
    },
  },

  // a match is on. Two thousand people do not breathe, and somebody has asked for another chair
  match: {
    id: 'match',
    name: 'Playing hall',
    decor: 'runner',
    floor: (l, li) => ({
      ...FLOORS.parquet(l),
      inlay: 'rug',
      cols: li
        ? [
            [0.04, 0.104, 0.083],
            [0.018, 0.046, 0.038],
            [0.38, 0.29, 0.15],
          ]
        : [
            [0.036, 0.06, 0.128],
            [0.017, 0.027, 0.062],
            [0.38, 0.3, 0.17],
          ],
    }),
    look: (l) => ({
      sun: [0.38, 0.62, 0.5],
      win: live('salon', { o: [0.2, 0, -1.4], k: [0.8, 0.74, 0.7][l - 1] }),
      ...(l === 3 ? { sunK: 9.5, fillK: 1.0 } : l === 2 ? { sunK: 8.6, fillK: 1.62, exposure: 1.2 } : { sunK: 8.0 }),
    }),
    build(R, K) {
      const { rng, level, light } = R;
      house(R, K, {
        north: 'blind',
        west: 'tall',
        east: 'tall',
        kind: 2,
        col: light ? [0.2, 0.165, 0.115] : [0.045, 0.06, 0.09],
        col2: light ? [0.25, 0.21, 0.15] : [0.06, 0.08, 0.115],
        wain: 1.7,
        h: 8.2,
      });
      // the stage, the table, the clock. Two chairs, and they are not the same
      {
        const x = 0,
          z = -9.9;
        R.put('podium', x, 0, z, { h: 0.6, delay: 0.3 });
        R.collider({
          x,
          z,
          hw: 3.8,
          hd: 1.7,
          low: false,
          prop: { kind: 'wood', hit: (dx, dz, p) => crash(R, 'wood', x - dx * 3, 0.3, z - dz * 1.6, 3, dx, dz, p * 0.6) },
        });
        const t = [R.put('deskBig', x, 0.34, z, { h: 2, s: [0.72, 1, 0.8] })];
        const b = game(R, x, 0.34 + 0.985, z, { ry: PI / 2, fen: window.fen?.() || undefined, fallen: 0 });
        t.push(b);
        R.loose.add('clock', x, z - 0.42, { y: 1.325, ry: 0, s: 0.7 });
        for (const s of [-1, 1]) {
          R.loose.add('cup', x + s * 0.95, z + 0.3, { y: 1.325, s: 0.8 });
          R.loose.add('paper', x + s * 0.72, z + 0.18, { y: 1.33, s: 0.8, ry: 0.1 });
        }
        const a = both(R, ['armchair', 'armFeet'], x - 1.75, z, { ry: PI / 2, y: 0.34, h: 1.6 });
        a.forEach((i) => (i.b.dirty = true));
        R.loose.add('chair', x + 1.7, z + 0.1, { y: 0.34, ry: -PI / 2 });
        R.lamp(x, 5.2, z + 1.2, { k: by(R, 60, 130, 60), r: 14, col: 0xfff0d0, halo: 0.6 });
        R.put('spot', x, 4.9, z + 1.2, { h: 7 });
      }
      // the game goes on out there: two boards show it
      const boards = [];
      const shown = { fen: '', last: [] };
      const face = (g, w, h) => {
        const s = w / 8,
          f = (shown.fen || '8/8/8/8/8/8/8/8').split(' ')[0].split('/');
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++) {
            g.fillStyle = (r + c) % 2 ? '#6d7f5a' : '#e4dbbd';
            g.fillRect(c * s, r * s, s + 1, s + 1);
            if (shown.last.includes(r * 8 + c)) {
              g.fillStyle = 'rgba(232,190,80,.45)';
              g.fillRect(c * s, r * s, s + 1, s + 1);
            }
          }
        f.forEach((row, r) => {
          let c = 0;
          for (const ch of row) {
            if (ch > '0' && ch < '9') {
              c += +ch;
              continue;
            }
            glyph(g, ch.toLowerCase(), ch === ch.toLowerCase() ? 'b' : 'w', (c + 0.5) * s, (r + 0.52) * s, s * 0.98);
            c++;
          }
        });
      };
      const demo = (x, z, ry, s, tilt) => {
        const it = [R.put('demoFrame', x, 3.15 * s + 0.35, z, { ry, rx: tilt, s, h: 7 })],
          b = picture(R, K, {
            x: x + Math.sin(ry) * 0.07 * s,
            y: 3.15 * s + 0.35 - 0.02,
            z: z + Math.cos(ry) * 0.07 * s,
            ry,
            rx: tilt,
            w: 5.8 * s,
            h: 5.8 * s,
            px: 128 / Math.max(s, 0.5),
            draw: face,
            rough: 0.7,
            rise: 7,
          });
        boards.push(b);
        return it;
      };
      demo(0, -12.62, 0, 0.98, 0.06);
      for (const [x, z, ry] of [
        [-8.0, -6.6, 0.62],
        [8.0, -6.6, -0.62],
      ]) {
        const it = demo(x, z, ry, 0.42, -0.1),
          b = boards[boards.length - 1],
          legs = R.put('easel', x - Math.sin(ry) * 0.2, 0, z - Math.cos(ry) * 0.2, { ry, h: 3 });
        solid(R, [...it, legs], {
          x,
          z,
          r: 0.95,
          hp: 2,
          kind: 'wood',
          n: 26,
          y: 1.6,
          extra: () => {
            b.mesh.visible = false;
          },
        });
      }
      let tt = 0;
      const look = () => {
        const f = window.fen?.() || 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R';
        if (f === shown.fen) return;
        const ex = (q) =>
            q
              .split(' ')[0]
              .replace(/\//g, '')
              .replace(/\d/g, (n) => '.'.repeat(+n)),
          a = ex(shown.fen),
          b = ex(f);
        shown.last =
          a.length === 64
            ? [...b]
                .map((c, i) => (c !== a[i] ? i : -1))
                .filter((i) => i >= 0)
                .slice(0, 4)
            : [];
        shown.fen = f;
        for (const b2 of boards) b2.redraw(face);
      };
      look();
      R.anim.push((dt) => {
        if ((tt += dt) > 0.7) {
          tt = 0;
          look();
        }
      });
      // ropes keep the public away
      for (const s of [-1, 1]) {
        const X = s * 6.9,
          posts = [];
        for (let i = 0; i < 5; i++) {
          const z = -4.4 + i * 3;
          const p = { it: R.put('ropePost', X, 0, z, { h: 1.2 }), ropes: [] };
          posts.push(p);
        }
        const rope = (a, z) => {
          const r = R.put('rope', X, 0, z, { ry: PI / 2, h: 1.2 });
          posts[a].ropes.push(r);
          posts[a + 1].ropes.push(r);
        };
        for (let i = 0; i < 4; i++) if (level > 1 || rng() < 0.6) rope(i, -2.9 + i * 3);
        posts.forEach((p, i) =>
          solid(R, [p.it], {
            x: X,
            z: -4.4 + i * 3,
            r: 0.22,
            hp: 1,
            kind: 'iron',
            deb: 'brass',
            n: 7,
            y: 0.7,
            low: true,
            extra: () => {
              for (const r of p.ropes) {
                r.on = false;
                r.b.dirty = true;
              }
            },
          }),
        );
        for (let i = 0; i < 11; i++) {
          const row = i % 2,
            z = -4.6 + Math.floor(i / 2) * 2.35 + rng.range(-0.15, 0.15);
          R.loose.add('chair', s * (8.6 + row * 1.55) + rng.range(-0.15, 0.15), z, {
            ry: (-s * PI) / 2 + rng.range(-0.2, 0.2),
            lie: level < 3 && rng() < by(R, 0.55, 0.28, 0),
          });
        }
      }
      // a chair, seen through: a light box on a crate. It goes when the crate goes
      {
        const x = -11.5,
          z = 9.4,
          y = 1.845,
          ry = 0.72,
          it = [R.put('crate', x, 0, z, { h: 1.2, s: 0.8 }), R.put('slate', x, y, z, { ry, s: [0.72, 0.68, 1.6], delay: 0.5, h: 3.5 })],
          film = picture(R, K, {
            x: x + Math.sin(ry) * 0.012,
            y,
            z: z + Math.cos(ry) * 0.012,
            ry,
            w: 1.3,
            h: 1.7,
            px: 200,
            glow: by(R, 1.4, 1.5, 1.2),
            draw: xray,
            rise: 3.5,
          }),
          li = R.lamp(x + 0.8, 1.8, z + 0.9, { k: 26, r: 7, col: 0x9fd0ff, halo: 0.2 });
        solid(R, it, {
          x,
          z,
          r: 0.75,
          hp: 3,
          kind: 'wood',
          n: 14,
          extra: (dx, dz, p) => {
            film.mesh.visible = false;
            li.out = true;
            crash(R, 'glass', x, y, z, 12, dx, dz, p);
          },
        });
      }
      // under the lamp: two flies
      {
        const x = 10.9,
          z = 9.6,
          l = R.put('floorLamp', x, 0, z),
          sh = R.put('lampShade', x, 1.72, z, { h: 3 }),
          li = R.lamp(x - 0.2, 2.0, z, { k: by(R, 46, 70, 30), r: 12, col: 0xffc27a });
        solid(R, [l, sh], {
          x,
          z,
          r: 0.3,
          hp: 1,
          kind: 'iron',
          deb: 'brass',
          n: 8,
          y: 1.2,
          extra: () => {
            li.out = true;
          },
        });
        picture(R, K, { x: x - 1.0, y: 0.03, z: z + 0.4, rx: -PI / 2, ry: 0.3, w: 0.62, h: 0.44, px: 220, draw: flies, rough: 0.9 });
      }
      rig(R, -2.6, -4.4, [-5.4, -7.0], { k: by(R, 44, 80, 40) });
      for (const [x, z] of [
        [-10.6, -10.8],
        [10.6, -10.8],
      ])
        urn(R, x, z, 1.05);
      mess(R, ['paper', 'paper', 'paper', 'pw', 'bb', 'rw', 'mp', 'cup'], 30, { r0: 2.6 });
      if (level === 1) {
        rubbleLine(R, 10);
        candles(R, -4.6, 11.3, true);
      }
    },
  },

  // the curtain is up. It is always up
  opera: {
    id: 'opera',
    name: 'Stage',
    decor: 'marks',
    floor: (l, li) => ({
      ...FLOORS.stage(l),
      inlay: 'paint',
      cols: li
        ? [
            [0.58, 0.38, 0.08],
            [0.1, 0.02, 0.02],
            [0.235, 0.205, 0.155],
          ]
        : [
            [0.58, 0.43, 0.1],
            [0.1, 0.02, 0.02],
            [0.17, 0.155, 0.13],
          ],
    }),
    look: (l) => ({
      sun: [0.22, 0.86, 0.46],
      sunCol: l === 1 ? 0xd6e2ff : 0xfff0d4,
      sunK: by({ level: l }, 8.6, 9.6, 8.0),
      fillK: by({ level: l }, 0.62, 0.66, 0.85),
      env: 'night',
      envK: 0.55,
      exposure: 1.08,
      vol: 1.6,
      volD: 0.007,
      volSun: l === 1 ? 0x8fa6d8 : 0xd8b888,
      fogCol: 0x0c0a0c,
      fogSun: 0x140c0c,
      soft: 0.03,
      vig: 0.5,
      win: { tex: 'follow', n: [0.2, 1], o: [0, 0, 0], w: 11.5, h: 10.5, k: 0.8 },
    }),
    build(R, K) {
      const { rng, level, light } = R,
        vel = K.mats.velvet.userData.u.uVel.value;
      vel.setRGB(...(light ? [0.3, 0.018, 0.02] : [0.035, 0.06, 0.2]));
      shell(R, K, { h: 9.4, ruin: by(R, 0.5, 0.12, 0), north: 'blind', west: 'blind', east: 'blind', south: 'low', posts: false });
      // somebody up there follows you with the light
      let fx = 0,
        fz = 0;
      R.anim.push((dt) => {
        const a = R.ents.find((e) => e.role === 'hero' || e.hero) || R.ents[0],
          b = R.ents.find((e) => e !== a && !e.dead && !e.out);
        if (a) {
          const ax = a.rx ?? a.x,
            az = a.rz ?? a.z,
            k = b ? 0.36 : 0,
            tx = ax + ((b?.rx ?? b?.x ?? ax) - ax) * k,
            tz = az + ((b?.rz ?? b?.z ?? az) - az) * k,
            q = 1 - Math.exp(-dt * 3.2);
          fx += (tx - fx) * q;
          fz += (tz - fz) * q;
        }
        const w = R.G.world.mood.win;
        if (w?.tex === 'follow') {
          w.o[0] = R.X + fx;
          w.o[2] = R.Z + fz;
        }
      });
      picture(R, K, { x: 0, y: 3.9, z: -12.72, w: 12.5, h: 7.8, px: 72, rough: 0.95, draw: backdrop(level, light, rng), rise: 8 });
      for (const s of [-1, 1]) R.put('curtain', s * 9.0, 0, -12.15, { s: [0.62, 1, 1], h: 8, delay: 0.3 });
      const vl = R.put('valance', 0, 5.85, -11.95, { h: 8, delay: 0.35, s: [1.75, 1, 1] }),
        fr = R.put('fringe', 0, 5.7, -11.92, { h: 8, delay: 0.35, s: [2.1, 1, 1] });
      R.onWall.push((x, z) => {
        if (z < -10) {
          vl.sh = fr.sh = 0.5;
        }
      });
      // painted woods in the wings
      for (const s of [-1, 1])
        for (let i = 0; i < 2; i++) {
          const x = s * (11.6 - i * 0.2),
            z = -8.2 + i * 5.2,
            ry = -s * (0.95 + i * 0.12),
            at2 = (d) => ({ x: x + Math.sin(ry) * d, y: 2.6, z: z + Math.cos(ry) * d }),
            wood = wings(rng, light, level);
          if (level === 1 && rng() < 0.2) continue;
          R.put('flat', x, 0, z, { ry, h: 5.6, delay: 0.3 + i * 0.05 });
          for (const u of [-1.45, -0.65, 0.15]) R.collider({ x: x + Math.cos(ry) * u * s, z: z - Math.sin(ry) * u * s, r: 0.4, hp: 99 });
          R.collider({ x: s * 12.35, z: z - 0.85, r: 1.05, hp: 99 });
          /* nobody walks through painted woods, and nobody hides behind them */ picture(R, K, {
            ...at2(0.012),
            ry,
            w: 3.2,
            h: 5.2,
            px: 70,
            rough: 0.95,
            draw: wood,
            rise: 5.8,
          });
          picture(R, K, {
            ...at2(-0.004),
            ry: ry + PI,
            w: 3.2,
            h: 5.2,
            px: 70,
            rough: 1,
            glow: 0.3,
            draw: behind(wood, s < 0 ? i * 2 + 1 : i * 2 + 2),
            rise: 5.8,
          });
        }
      for (const [x, z] of [
        [-6.9, -6.7],
        [6.9, -6.7],
        [-10.1, 2.6],
        [10.1, 2.6],
      ]) {
        if (level === 1 && rng() < 0.25) continue;
        const it = both(R, ['falseColumn'], x, z, { h: 4.2 });
        solid(R, it, {
          x,
          z,
          r: 0.62,
          hp: 1,
          kind: 'wood',
          deb: 'wood',
          n: 30,
          y: 1.8,
          extra: (dx, dz, p) => crash(R, 'marble', x, 2.6, z, 10, dx, dz, p),
        });
      }
      moon(R, K, 4.0, -4.2, [8.9, -3.4], { level });
      {
        const x = -3.9,
          z = -9.8,
          ry = 0.35,
          it = both(R, ['stageThrone', 'cushion'], x, z, { ry });
        solid(R, it, { x, z, r: 0.75, hp: 2, kind: 'wood', deb: 'wood', n: 22, y: 1.0 });
      }
      for (const [x, z, ry] of [
        [8.9, 8.6, 0.6],
        [-9.6, 8.9, -0.4],
      ]) {
        const it = both(R, ['chest', 'chestIron'], x, z, { ry });
        solid(R, it, {
          x,
          z,
          hw: 0.85,
          hd: 0.6,
          hp: 2,
          kind: 'wood',
          n: 18,
          y: 0.5,
          extra: (dx, dz, p) => crash(R, 'cloth', x, 0.9, z, 12, dx, dz, p),
        });
      }
      for (const [x, z] of [
        [-10.5, -10.6],
        [-11.6, -11.3],
        [-10.9, -11.9],
        [10.5, -10.6],
        [11.6, -11.3],
        [10.9, -11.9],
        [10.9, 6.2],
      ])
        R.put('sandbag', x, 0, z, { ry: rng() * 6 });
      for (const s of [-1, 1])
        R.collider({ x: s * 11.5, z: -11.3, r: 1.6, hp: 99 }); /* (behind the woods, where nobody would see you, the bags lie) */
      for (let i = 0; i < 5; i++) {
        const x = 4.6 + i * 1.25,
          z = -10.4 + Math.abs(i - 2) * 0.35,
          it = both(R, ['musicStand'], x, z, { ry: rng.range(-0.3, 0.3) });
        solid(R, it, { x, z, r: 0.3, hp: 1, kind: 'iron', n: 4, y: 0.9, low: true });
        R.loose.add('paper', x, z + 0.05, { y: 1.12, on: 'c' + (R.colliders.length - 1), s: 0.8 });
        if (i % 2) R.loose.add('chair', x, z - 0.9, { ry: rng.range(-0.3, 0.3) });
      }
      // lights along the edge, and the box of the one who whispers what comes next
      for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 0) R.put('footlight', -8.8 + i * 2.2, 0, 11.55, { ry: PI, h: 0.6 });
      R.put('prompt', 0, 0, 11.4, { ry: PI, h: 1 });
      R.collider({ x: 0, z: 11.4, r: 0.75, low: true });
      for (const x of [-6.6, 6.6]) R.lamp(x, 0.7, 10.9, { k: by(R, 60, 88, 60), r: 13, col: 0xffb25a, halo: 0.25 });
      R.lamp(-10.2, 3.4, -4, { k: 60, r: 13, col: light ? 0xff5a3a : 0x4a7cff, halo: 0.2 });
      R.lamp(10.2, 3.4, -2, { k: 60, r: 13, col: light ? 0xffa050 : 0x8a5cff, halo: 0.2 });
      mess(R, ['paper', 'paper', 'shoe', 'helmet', 'kw', 'qb', 'pw', 'nw', 'cup', 'candleStub'], 26, { r0: 5.4 });
      if (level === 1) rubbleLine(R, 7);
    },
  },

  // where they are made. One is missing
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    decor: 'chalk',
    floor: (l, li) => ({
      ...FLOORS.oak(l),
      inlay: 'paint',
      cols: [[0.6, 0.5, 0.3], [0.1, 0.05, 0.05], li ? [0.62, 0.6, 0.55] : [0.42, 0.41, 0.38]],
      scat: { set: 'straw', sc: 2.4, tint: [1.0, 0.82, 0.6], k: by({ level: l }, 0.5, 0.42, 0.34), bump: 0.8 },
    }),
    look: (l) => ({
      sun: [-0.4, 0.62, 0.48],
      win: live('work', { o: [0, 0, -0.6], k: [0.8, 0.74, 0.68][l - 1] }),
      ...(l === 3
        ? { sunK: 10.5, volD: 0.0062 }
        : l === 2
          ? { sunK: 9.5, fillK: 1.5, exposure: 1.2, volD: 0.0055 }
          : {
              volD: 0.0055,
              sunK: 7.0,
              sky: 0x96683c,
              ground: 0x301e10,
              fillK: 1.1,
              shadows: [1.02, 0.98, 0.97],
              highs: [1.07, 1.0, 0.86],
              fogCol: 0x140e08,
              fogSun: 0x33200e,
              volAmb: 0x1c140c,
            }),
    }),
    build(R, K) {
      const { rng, level } = R;
      house(R, K, { north: 'blind', west: 'windows', east: 'blind', kind: 0, col: [0.34, 0.3, 0.235], wain: 0.0, h: 6.8 });
      // the lathe: treadle, wheel, and something that was going to be a bishop
      {
        const x = -7.4,
          z = -5.6,
          ry = 0.32,
          it = [R.put('latheBed', x, 0, z, { ry, h: 1.6 })],
          wh = R.put('latheWheel', x - Math.sin(ry) * 0.55, 0.86, z - Math.cos(ry) * 0.55, { ry, h: 2 }),
          wk = R.put('latheWork', x, 1.22, z, { ry, rz: PI / 2, h: 2, s: 0.95 });
        it.push(wh, wk);
        let sp = level === 1 ? 0.4 : 5;
        R.anim.push((dt) => {
          if (!wh.on) return;
          if (wh.sh > 0.3) sp = Math.min(14, sp + dt * 30);
          wh.rz -= sp * dt * 0.7;
          wk.rx += sp * dt * 2.4;
          wh.b.dirty = wk.b.dirty = true;
        });
        solid(R, it, { x, z, hw: 1.75, hd: 0.75, hp: 3, kind: 'wood', n: 34, y: 0.9 });
      }
      // the biggest order they ever had. Everybody who comes in here helps a little
      unfinished(R, K, 6.9, -6.2);
      scaffold(R, 4.1, -6.6);
      {
        const x = -1.2,
          z = -11.4;
        const it = both(R, ['workbench'], x, z, { h: 1.4 }),
          c = solid(R, it, { x, z, hw: 1.75, hd: 0.55, hp: 3, kind: 'wood', n: 30, y: 0.8 });
        both(R, ['toolBoard'], x, -12.75, { h: 3 });
        R.put('toolWall', x, 0, -12.74, { h: 3 });
        for (let i = 0; i < 9; i++)
          R.loose.add(
            rng.pick(['pw', 'nb', 'bw', 'rw', 'shaving', 'candleStub', 'paper', 'mk', 'mq']),
            x + rng.range(-1.5, 1.5),
            z + rng.range(-0.3, 0.35),
            { y: 1.0, on: c.id, lie: rng() < 0.5 },
          );
        it.push(R.put('gluePot', x + 1.35, 1.0, z - 0.1, { h: 2 }));
        R.lamp(x, 2.6, z + 0.6, { k: by(R, 40, 74, 24), r: 11, col: 0xffc070 });
      }
      // everything in its place, and one place empty
      const racks = [];
      for (const [x, z, ry, n] of [
        [4.4, -12.3, 0, 0],
        [12.3, 2.2, -PI / 2, 1],
        [12.3, 5.4, -PI / 2, 2],
      ]) {
        R.put('rack', x, 0, z, { ry, h: 2.8, s: 1.05 });
        const id = 'rack' + n,
          gap = rng.int(8),
          H = { p: 0.2, n: 0.27, b: 0.3, r: 0.24, q: 0.34, k: 0.37 };
        racks.push({ x, z, ry, id });
        for (let r = 0; r < 4; r++)
          for (let i = 0; i < 8; i++) {
            const k = r > 1 ? 'p' : 'rnbqkbnr'[i];
            if (n === 1 && r === 3 && i === gap) continue;
            const u = (i - 3.5) * 0.345;
            R.loose.add(k + ((r + n) % 2 ? 'w' : 'b'), x + Math.cos(ry) * u, z - Math.sin(ry) * u, {
              y: 0.158 + r * 0.714,
              on: id,
              s: k === 'k' || k === 'q' ? 0.72 : 0.78,
            });
          }
        void H;
      }
      R.onWall.push((x, z, p) => {
        for (const r of racks)
          if (!r.done && Math.hypot(r.x - x, r.z - z) < 2.4 && p >= 1.5) {
            r.done = true;
            R.loose.release(r.id, r.x + Math.sin(r.ry) * -1, r.z - Math.cos(r.ry), Math.sin(r.ry), Math.cos(r.ry), 1);
            crash(R, 'wood', r.x, 1.4, r.z, 8, Math.sin(r.ry), Math.cos(r.ry), 1);
          }
      });
      {
        const x = 9.6,
          z = 9.4,
          it = both(R, ['logPile'], x, z, { ry: 0.2 });
        solid(R, it, { x, z, hw: 1.2, hd: 1.1, hp: 3, kind: 'wood', n: 26, y: 0.7 });
        for (let i = 0; i < 4; i++) R.loose.add('log', x - 2.2 + rng() * 0.9, z - 1.4 + rng() * 2, { lie: true });
      }
      {
        const x = -10.7,
          z = 7.2,
          it = both(R, ['stove'], x, z, { h: 5 }),
          f = R.fire(x, 0.44, z + 0.58, { size: 0.5, k: 50, r: 12, off: [0, 0.25, 0.9] });
        solid(R, it, { x, z, r: 0.6, hp: 4, kind: 'iron', n: 14, y: 1, fires: [f] });
      }
      for (const [x, z, ry] of [
        [-6.0, 7.6, 0.5],
        [6.2, 6.8, -2.4],
      ]) {
        const it = both(R, ['easel'], x, z, { ry }),
          b = picture(R, K, {
            x: x + Math.sin(ry) * 0.22,
            y: 1.62,
            z: z + Math.cos(ry) * 0.22,
            ry,
            rx: -0.1,
            w: 1.15,
            h: 1.5,
            px: 150,
            draw: plan(rng),
            rough: 0.95,
          });
        solid(R, it, {
          x,
          z,
          r: 0.5,
          hp: 1,
          kind: 'wood',
          n: 14,
          y: 1.2,
          extra: () => {
            b.mesh.visible = false;
          },
        });
      }
      for (const [x, z] of [
        [-9.9, 10.6],
        [3.2, 11.3],
      ])
        crate(R, x, z, 0.95);
      barrel(R, 11.1, -9.6, 0.95);
      R.loose.add('bucket', -8.8, 9.6);
      R.loose.add('bucket', 2.6, -8.9);
      R.loose.add('stool', -6.4, -3.9);
      R.loose.add('stool', 0.7, -9.9);
      R.loose.scatter(['shaving'], 70, { r0: 0.4, r1: 4.6, x: -7.2, z: -4.6 });
      R.loose.scatter(['shaving'], 50, { r0: 0.4, r1: 4.2, x: 6.8, z: -4.4 });
      mess(R, ['shaving', 'shaving', 'pw', 'pb', 'nw', 'bb', 'rw', 'kb', 'mp', 'mn', 'paper'], 44, { r0: 2.6 });
      if (level === 1) rubbleLine(R, 6);
    },
  },
};

// ------------------------------------------------------------------ pictures
/** a chair on the light box: joints, screws, and nothing else in it */
function xray(g, w, h) {
  g.fillStyle = '#0a1c2c';
  g.fillRect(0, 0, w, h);
  const q = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.8);
  q.addColorStop(0, 'rgba(120,190,235,.55)');
  q.addColorStop(1, 'rgba(10,30,50,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  const L = (a, b, c, d, t, al) => {
    g.strokeStyle = `rgba(225,244,255,${al})`;
    g.lineWidth = t * w;
    g.beginPath();
    g.moveTo(a * w, b * h);
    g.lineTo(c * w, d * h);
    g.stroke();
  };
  for (const [t, al] of [
    [0.075, 0.3],
    [0.045, 0.35],
  ]) {
    L(0.27, 0.13, 0.31, 0.9, t, al);
    L(0.7, 0.52, 0.74, 0.9, t, al);
    L(0.29, 0.53, 0.75, 0.53, t * 1.3, al);
    L(0.31, 0.74, 0.73, 0.74, t * 0.6, al);
    L(0.285, 0.18, 0.4, 0.17, t, al);
    L(0.29, 0.32, 0.4, 0.31, t * 0.8, al);
    L(0.4, 0.14, 0.42, 0.52, t, al);
    L(0.42, 0.55, 0.46, 0.86, t * 0.9, al * 0.7);
    L(0.6, 0.54, 0.62, 0.84, t * 0.9, al * 0.7);
  }
  g.fillStyle = '#fff';
  for (const [a, b, r] of [
    [0.3, 0.53, 0.2],
    [0.74, 0.53, -0.3],
    [0.31, 0.74, 0],
    [0.73, 0.74, 0],
    [0.29, 0.18, 0.4],
    [0.415, 0.52, 0.1],
  ]) {
    g.save();
    g.translate(a * w, b * h);
    g.rotate(r);
    g.fillRect(-w * 0.032, -h * 0.004, w * 0.064, h * 0.008);
    g.fillRect(-w * 0.036, -h * 0.01, w * 0.012, h * 0.02);
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,.5)';
  g.lineWidth = 2;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.font = `${w * 0.07}px monospace`;
  g.fillText('R  #1', w * 0.07, h * 0.075);
  g.fillText('0', w * 0.86, h * 0.965);
}
function flies(g, w, h) {
  g.fillStyle = '#e9e2cf';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b9ab88';
  g.strokeRect(3, 3, w - 6, h - 6);
  for (const [x, y, a] of [
    [0.33, 0.46, 0.7],
    [0.62, 0.55, -1.9],
  ]) {
    g.save();
    g.translate(x * w, y * h);
    g.rotate(a);
    const s = w * 0.055;
    g.strokeStyle = '#1b1714';
    g.lineWidth = 1.6;
    for (const k of [-1, 0, 1])
      for (const m of [-1, 1]) {
        g.beginPath();
        g.moveTo(k * s * 0.35, 0);
        g.lineTo(k * s * 0.8, m * s * 1.1);
        g.stroke();
      }
    g.fillStyle = 'rgba(120,130,140,.55)';
    for (const m of [-1, 1]) {
      g.beginPath();
      g.ellipse(-s * 0.6, m * s * 0.5, s * 1.0, s * 0.36, m * 0.45, 0, 7);
      g.fill();
    }
    g.fillStyle = '#15110f';
    g.beginPath();
    g.ellipse(0, 0, s * 0.95, s * 0.45, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.arc(s * 1.05, 0, s * 0.36, 0, 7);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#4a3a22';
  g.font = `${w * 0.09}px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('II', w / 2, h * 0.9);
}
/** a landscape for the last act: castle, moon, a road */
const backdrop = (level, light, rng) => (g, w, h) => {
  const night = level === 1 || !light,
    sky = g.createLinearGradient(0, 0, 0, h * 0.72);
  for (const [t, c] of night
    ? [
        [0, '#141d38'],
        [0.6, '#33456f'],
        [1, '#6d7ba0'],
      ]
    : [
        [0, '#50709c'],
        [0.55, '#c9a27c'],
        [1, '#e9c98c'],
      ])
    sky.addColorStop(t, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  if (night)
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(240,236,214,${0.25 + rng() * 0.7})`;
      g.fillRect(rng() * w, rng() * h * 0.5, 2 + rng() * 2, 2 + rng() * 2);
    }
  g.globalAlpha = 0.5;
  for (let i = 0; i < 16; i++) {
    g.fillStyle = night ? '#55659a' : '#ecd3ac';
    g.beginPath();
    g.ellipse(rng() * w, h * (0.1 + rng() * 0.36), w * (0.05 + rng() * 0.09), h * 0.016, 0, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  const hill = (y, a, c, f) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 60; i++) g.lineTo((i / 60) * w, h * (y + a * Math.sin(i * f + y * 40) + a * 0.5 * Math.sin(i * f * 2.3)));
    g.lineTo(w, h);
    g.fill();
  };
  hill(0.56, 0.035, night ? '#3b4a70' : '#a98d74', 0.13);
  hill(0.64, 0.03, night ? '#2b3857' : '#7f7356', 0.19);
  // the castle has the outline of a row of pieces
  g.fillStyle = night ? '#1b2440' : '#5d4c3c';
  const X = w * 0.34,
    Y = h * 0.66;
  g.fillRect(X - w * 0.13, Y - h * 0.12, w * 0.26, h * 0.16);
  for (let i = 0; i < 13; i++) g.fillRect(X - w * 0.13 + i * w * 0.02, Y - h * 0.145, w * 0.012, h * 0.03);
  for (const [u, s, k] of [
    [-0.13, 0.3, 'r'],
    [-0.055, 0.36, 'b'],
    [0.0, 0.46, 'q'],
    [0.06, 0.52, 'k'],
    [0.13, 0.3, 'r'],
  ]) {
    const tx = X + u * w,
      tw = w * 0.034,
      th = h * s * 0.72;
    g.fillRect(tx - tw / 2, Y - th, tw, th);
    if (k === 'r') for (const m of [-1, 0, 1]) g.fillRect(tx + m * tw * 0.42 - tw * 0.14, Y - th - h * 0.02, tw * 0.28, h * 0.03);
    else {
      g.beginPath();
      g.moveTo(tx - tw * 0.75, Y - th);
      g.lineTo(tx + tw * 0.75, Y - th);
      g.lineTo(tx, Y - th - h * 0.1);
      g.fill();
      if (k === 'k') {
        g.fillRect(tx - 2, Y - th - h * 0.15, 4, h * 0.06);
        g.fillRect(tx - 7, Y - th - h * 0.135, 14, 4);
      }
    }
  }
  g.fillStyle = '#f0c060';
  for (let i = 0; i < 15; i++) g.fillRect(X + (rng() - 0.5) * w * 0.26, Y - rng() * h * 0.22, 3, 5);
  hill(0.74, 0.022, night ? '#1a2434' : '#55603a', 0.26);
  g.fillStyle = night ? '#46536a' : '#c4ab7a';
  g.beginPath();
  g.moveTo(w * 0.42, h);
  g.quadraticCurveTo(w * 0.62, h * 0.86, w * 0.42, h * 0.78);
  g.quadraticCurveTo(w * 0.34, h * 0.74, w * 0.37, h * 0.69);
  g.lineTo(w * 0.375, h * 0.69);
  g.quadraticCurveTo(w * 0.37, h * 0.74, w * 0.46, h * 0.78);
  g.quadraticCurveTo(w * 0.72, h * 0.86, w * 0.6, h);
  g.fill();
  g.globalAlpha = 0.1;
  for (let i = 0; i < 200; i++) {
    g.fillStyle = i % 2 ? '#000' : '#fff';
    g.fillRect(rng() * w, rng() * h, 1 + rng() * 14, 1);
  }
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(0,0,0,.14)';
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo((w * i) / 6, 0);
    g.lineTo((w * i) / 6, h);
    g.stroke();
  }
};
/** trees for the wings */
const wings = (rng, light, level) => (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, light ? '#7c8f8c' : '#2a3652');
  s.addColorStop(1, light ? '#4a5a3c' : '#1a2230');
  g.fillStyle = s;
  g.fillRect(0, 0, w, h);
  const leaf = light
    ? level === 2
      ? ['#8a5a24', '#a4702c', '#6b4a20']
      : ['#3f5a2c', '#56733a', '#2e4422']
    : ['#1c2c34', '#26404a', '#142028'];
  for (let t = 0; t < 3; t++) {
    const x = w * (0.2 + t * 0.3 + rng() * 0.08);
    g.fillStyle = light ? '#33251a' : '#0f1118';
    g.beginPath();
    g.moveTo(x - w * 0.06, h);
    g.quadraticCurveTo(x - w * 0.02, h * 0.5, x - w * 0.03, 0);
    g.lineTo(x + w * 0.03, 0);
    g.quadraticCurveTo(x + w * 0.03, h * 0.5, x + w * 0.08, h);
    g.fill();
  }
  for (let i = 0; i < 420; i++) {
    const y = Math.pow(rng(), 1.7) * h * 0.72;
    g.fillStyle = leaf[Math.floor(rng() * 3)];
    g.beginPath();
    g.ellipse(rng() * w, y, w * (0.03 + rng() * 0.05), w * (0.02 + rng() * 0.03), rng() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = leaf[Math.floor(rng() * 3)];
    g.beginPath();
    g.ellipse(rng() * w, h * (0.92 + rng() * 0.1), w * 0.09, w * 0.05, rng(), 0, 7);
    g.fill();
  }
};
/** the same from behind: raw canvas, the light of the front comes through, and somebody has stencilled on it where it goes */
const behind = (front, n) => (g, w, h) => {
  g.save();
  g.translate(w, 0);
  g.scale(-1, 1);
  front(g, w, h);
  g.restore();
  g.fillStyle = 'rgba(176,142,92,.66)';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(60,40,20,.10)';
  for (let i = 0; i < h; i += 3) g.fillRect(0, i, w, 1);
  for (let i = 0; i < w; i += 3) g.fillRect(i, 0, 1, h);
  g.fillStyle = 'rgba(34,24,16,.86)';
  g.textAlign = 'center';
  g.font = `700 ${w * 0.17}px ${FONT}`;
  g.fillText('ACT II', w / 2, h * 0.3);
  g.font = `700 ${w * 0.3}px ${FONT}`;
  g.fillText(String(n), w / 2, h * 0.43);
};
/** a drawing on an easel */
const plan = (rng) => {
  const k = rng.int(3);
  return (g, w, h) => {
    g.fillStyle = '#dccfae';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,80,40,.25)';
    for (let i = 1; i < 12; i++) {
      g.beginPath();
      g.moveTo((w * i) / 12, 0);
      g.lineTo((w * i) / 12, h);
      g.moveTo(0, (h * i) / 14);
      g.lineTo(w, (h * i) / 14);
      g.stroke();
    }
    g.strokeStyle = '#4a2f1c';
    g.lineWidth = 2.6;
    if (k === 0) {
      g.beginPath();
      HORSE.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a * w * 0.9 + w * 0.05, b * h * 0.72 + h * 0.1));
      g.closePath();
      g.stroke();
    } else {
      const P =
        k === 1
          ? [
              [0.3, 0.9],
              [0.3, 0.84],
              [0.2, 0.8],
              [0.24, 0.74],
              [0.09, 0.6],
              [0.07, 0.36],
              [0.16, 0.34],
              [0.16, 0.3],
              [0.08, 0.28],
              [0.13, 0.2],
              [0.1, 0.14],
              [0.02, 0.09],
              [0, 0.07],
            ]
          : [
              [0.28, 0.9],
              [0.28, 0.83],
              [0.2, 0.79],
              [0.1, 0.64],
              [0.09, 0.42],
              [0.17, 0.4],
              [0.17, 0.36],
              [0.08, 0.34],
              [0.16, 0.24],
              [0.12, 0.15],
              [0, 0.11],
            ];
      for (const m of [-1, 1]) {
        g.beginPath();
        P.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](w / 2 + m * a * w, b * h));
        g.stroke();
      }
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(w / 2, h * 0.03);
      g.lineTo(w / 2, h * 0.95);
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = '#4a2f1c';
    g.font = `${w * 0.085}px "La Belle Aurore", cursive`;
    g.fillText(['a horse, once more', 'higher!', 'not yet'][k], w * 0.12, h * 0.965);
  };
};
