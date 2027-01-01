// Places out of the world of chess, fourth part. Nothing explains them.
import * as THREE from 'three';
import { at, mesh, rbox, merge } from './geo.js';
import {
  PI,
  W,
  shell,
  brazier,
  crate,
  barrel,
  candelabrum,
  candles,
  rubbleLine,
  torch,
  crash,
  solid,
  both,
  chessTable,
  game,
  picture,
  FONT,
} from './blocks.js';
import { addWindow } from '../render/windows.js';
import { house, by, mess } from './places.js';
import { V, spin, setLeaf } from './places2.js';
import { FLOORS } from './floors.js';
import { cells } from './floor.js';
import { Pos, mvFrom, mvTo } from '../chess/rules.js';
import { dominoes, flourSack, haySling, topple } from './traps.js';
import { live } from './play.js';

const TAU = PI * 2;
const own = (R, g, m, x, y, z, o = {}) => {
  const w = mesh(g, m);
  w.userData.own = true;
  w.position.set(x, y, z);
  if (o.ry) w.rotation.y = o.ry;
  R.add(w, { delay: o.delay ?? 0.2, h: o.h ?? 9 });
  return w;
};
const bus = (R, kind, x, z, p) => {
  const [X, Z] = W(R, x, z);
  R.G.bus?.emit?.('prop', { kind, x: X, z: Z, power: p });
};
const puff = (R, x, y, z, o) => {
  const [X, Z] = W(R, x, z);
  R.G.fx?.smoke?.(X, y, Z, o);
};
const lamp = (R, x, z, k, col, o = {}) => {
  const l = R.put('floorLamp', x, 0, z),
    sh = R.put('lampShade', x, 1.72, z, { h: 3 }),
    li = R.lamp(x, 2.0, z, { k, r: 13, col, ...o });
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
  return li;
};

// the floor of the machine: under the glass runs the move it is looking at, square by square, and the next, and the next. When the game out there goes on, those two squares stay lit.
// It feels every step. A blow confuses it; a brilliant one it had not seen, and for a moment it is dark
function calculating(R) {
  const L = new Float32Array(64),
    D = new Float32Array(64),
    ok = new Float32Array(64),
    jobs = [];
  let fen = '',
    pos = null,
    all = [],
    wait = 0.4,
    stun = 0,
    last = null,
    lastT = 0,
    storm = 0;
  const id = (f, r) => (7 - r) * 8 + f,
    of = (s) => id(s & 7, s >> 4);
  for (let i = 0; i < 64; i++) ok[i] = R.rng() < [0.34, 0.1, 0][R.level - 1] ? 0 : 1;
  for (const i of [27, 28, 35, 36]) ok[i] = 1;
  const path = (a, b) => {
    const df = Math.sign((b & 7) - (a & 7)),
      dr = Math.sign((b >> 4) - (a >> 4)),
      out = [of(a)];
    if (Math.abs((b & 7) - (a & 7)) * Math.abs((b >> 4) - (a >> 4)) !== 2)
      for (let s = a + df + dr * 16; s !== b && !(s & 0x88); s += df + dr * 16) out.push(of(s));
    out.push(of(b));
    return out;
  };
  const read = () => {
    const now = window.fen?.() || 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3';
    if (now === fen) return;
    const old = fen.split(' ')[0];
    fen = now;
    try {
      pos = new Pos(now);
      all = pos.legal();
      if (!all.length) {
        const p = now.split(' ');
        p[1] = p[1] === 'w' ? 'b' : 'w';
        p[3] = '-';
        all = new Pos(p.join(' ')).legal();
      }
    } catch {
      all = [];
    }
    if (old) {
      const g = (x) => {
          const o = [];
          for (const r of x.split('/'))
            for (const c of r) {
              if (c > '0' && c < '9') for (let k = 0; k < +c; k++) o.push('');
              else o.push(c);
            }
          return o;
        },
        a = g(old),
        b = g(now.split(' ')[0]),
        ch = [];
      for (let i = 0; i < 64; i++) if (a[i] !== b[i]) ch.push(i);
      if (ch.length && ch.length < 5) {
        last = ch;
        lastT = 3.2;
      }
    }
  };
  R.bye.push(
    R.G.bus?.on?.('fight', (e) => {
      if (e.t === 'mark' && e.glyph === '!!') {
        stun = 1.5;
        jobs.length = 0;
      } else if (e.t === 'hit') {
        storm = Math.min(6, storm + 1.5);
        if (e.power >= 3 && R.rng() < 0.35) api.kill(e.x - R.X, e.z - R.Z);
      }
    }),
  );
  R.anim.push((dt) => {
    read();
    stun = Math.max(0, stun - dt);
    storm = Math.max(0, storm - dt * 2.5);
    if ((wait -= dt) < 0 && dt > 0 && all.length && stun <= 0) {
      wait = storm > 0.2 ? 0.11 : 0.32 + Math.random() * 0.5;
      const m = all[Math.floor(Math.random() * all.length)];
      if (jobs.length < 7) jobs.push({ p: path(mvFrom(m), mvTo(m)), t: 0, k: storm > 0.2 ? 0.62 : 0.52 + Math.random() * 0.22 });
    }
    D.fill(0);
    for (let j = jobs.length - 1; j >= 0; j--) {
      const J = jobs[j];
      J.t += dt;
      const n = J.p.length;
      let live = false;
      J.p.forEach((c, i) => {
        const u = J.t - i * 0.055,
          end = i === 0 || i === n - 1;
        if (u < 0) {
          live = true;
          return;
        }
        const v = Math.min(1, u * 14) * Math.exp(-Math.max(0, u - (end ? 0.42 : 0.08)) * 3.4) * J.k * (end ? 1 : 0.66);
        if (v > 0.02) live = true;
        D[c] = Math.max(D[c], v);
      });
      if (!live) jobs.splice(j, 1);
    }
    if (last && (lastT -= dt) > 0) for (const c of last) D[c] = Math.max(D[c], 0.86 * Math.min(1, lastT));
    for (const e of R.ents || []) {
      const f = Math.floor(e.rx / 3 + 4),
        r = Math.floor(e.rz / 3 + 4);
      if (f >= 0 && f < 8 && r >= 0 && r < 8) D[r * 8 + f] = Math.max(D[r * 8 + f], e.role === 'hero' ? 0.4 : 0.3);
    }
    const J = api.jam;
    for (let i = 0; i < 64; i++) {
      let v = stun > 0 ? (stun < 0.6 && Math.random() < 0.25 ? 0.5 : 0) : D[i];
      if (J > 0) v = Math.random() < 0.3 ? Math.random() * 0.8 : v * 0.3;
      if (!ok[i]) v = Math.random() < 0.004 ? 0.7 : v * 0.1;
      L[i] += (v - L[i]) * Math.min(1, dt * (v > L[i] ? 26 : 11));
      cells.data[i * 4] = Math.round(Math.min(1, L[i]) * 255);
      cells.data[i * 4 + 1] = ok[i] * 255;
    }
    cells.tex.needsUpdate = true;
  });
  const api = {
    jam: 0,
    /* a pane that has had enough */ kill(x, z) {
      const f = Math.floor(x / 3 + 4),
        r = Math.floor(z / 3 + 4);
      if (f >= 0 && f < 8 && r >= 0 && r < 8) ok[r * 8 + f] = 0;
    },
  };
  return api;
}

export const PLACES3 = {
  // two hundred million positions a second, and somebody has to carry the pieces for it. You stand on its board, and it is thinking
  machine: {
    id: 'machine',
    name: 'Machine hall',
    decor: 'lanes',
    floor: (l) => ({ ...FLOORS.glass(l), inlay: 'none' }),
    look: (l) => ({
      sun: [-0.18, 0.94, -0.28],
      sunCol: V(l, 0x9fc4ff, 0xd6e4ff, 0xeef4ff),
      sunK: V(l, 4.2, 3.6, 3.2),
      sky: V(l, 0x406498, 0x5d7ea8, 0x9fb6cc),
      ground: 0x4a5a72,
      fillK: V(l, 1.9, 1.6, 1.15),
      env: 'night',
      envK: V(l, 1.1, 1.1, 1.1),
      vol: 0.8,
      volD: 0.0036,
      volSun: 0x7d9cc4,
      fogCol: 0x0a0e15,
      fogSun: 0x101824,
      exposure: V(l, 1.16, 1.1, 1.0),
      soft: 0.1,
      vig: 0.42,
      shadows: [0.88, 0.99, 1.13],
      highs: [1.0, 1.0, 1.0],
      win: { tex: 'tubes', n: [0, -1], o: [0, 0, 0], w: 26, h: 26, k: 0.55 },
    }),
    build(R, K) {
      const { rng, level } = R,
        floor = calculating(R);
      addWindow('tubes', () => {
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        const x = c.getContext('2d');
        x.fillStyle = '#555';
        x.fillRect(0, 0, 512, 512);
        x.filter = 'blur(14px)';
        x.fillStyle = '#fff';
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) x.fillRect(40 + i * 120, 30 + j * 165, 70, 122);
        return c;
      });
      house(R, K, {
        north: 'blind',
        west: null,
        east: 'blind',
        south: 'low',
        kind: 0,
        wain: 0,
        h: 7.0,
        col: [0.17, 0.205, 0.25],
        wood: [
          [0.03, 0.032, 0.036],
          [0.09, 0.095, 0.105],
        ],
        worn: 0.3,
        ruin: by(R, 0.35, 0, 0),
      });
      K.mats.leds.userData.u.uLed.value = V(level, 0.75, 1, 1.05);
      let jam = 0;
      R.anim.push((dt) => {
        jam = Math.max(0, jam - dt);
        floor.jam = jam;
        K.mats.leds.userData.u.uLed.value = V(level, 0.75, 1, 1.05) * (jam > 0 && Math.random() < 0.6 ? 0.12 : 1);
      });
      const rack = (x, z, ry, free = true) => {
        const it = both(R, ['rackCab', 'rackLed', 'rackRim', ...(rng() < V(level, 0.45, 0.85, 1) ? ['rackBar'] : [])], x, z, {
          ry,
          h: 2.6,
          delay: 0.25 + rng() * 0.3,
        });
        if (free)
          solid(R, it, {
            x,
            z,
            r: 0.66,
            hp: 3,
            kind: 'iron',
            deb: 'brass',
            n: 16,
            y: 1.2,
            extra: (dx, dz, p) => {
              const [X, Z] = W(R, x, z),
                f = R.G.fx;
              f?.sparks?.(X, 1.3, Z, { n: 60, dx, dz, power: p + 1, col: [5, 9, 14] });
              f?.flash?.(X, 1.8, Z, [5, 9, 14], 60, 0.2, 14);
              puff(R, x, 1.2, z, { n: 8, r: 0.9, a: 0.5, up: 1.6 });
              jam = 0.8;
            },
          });
        return it;
      };
      for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) rack(-9.2 + i * 2.3 * 1.0, -12.2, 0, false);
      for (let i = 0; i < 9; i++) rack(12.3, -9.8 + i * 2.35, -PI / 2, false);
      for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) rack(-12.4, -9.8 + i * 2.6, PI / 2, false);
      R.collider({ x: 12.4, z: 0, hw: 0.55, hd: 11 });
      for (const z of [-7.2, 7.4]) R.collider({ x: -12.4, z, hw: 0.55, hd: 3.3 });
      for (const [s, z] of [
        [-1, -6.4],
        [-1, -5.2],
        [-1, 3.6],
        [-1, 4.8],
        [1, 4.2],
        [1, 5.4],
      ]) {
        if (level === 1 && rng() < 0.25) continue;
        rack(s * 9.9, z, ((s * PI) / 2) * (z < 0 ? -1 : 1));
      }
      for (const [x, z, k] of [
        [10.9, -7.6, 1],
        [10.9, 1.2, 0.9],
        [-11.0, -6.0, 1],
        [-11.0, 7.0, 0.9],
      ])
        R.lamp(x, 3.0, z, { k: V(level, 30, 40, 34) * k, r: 11, col: 0xa9cdff, halo: 0.12 }); // what the tubes on their foreheads throw on the walls
      // four more, a little too close together
      dominoes(R, 8.8, -4.6, {
        n: 4,
        step: 1.52,
        d: 1.0,
        make: (x, z) => both(R, ['rackCab', 'rackLed', 'rackRim', 'rackBar'], x, z, { ry: -PI / 2, h: 2.6 }),
        burst: (x, z, dx, dz) => {
          const [X, Z] = W(R, x, z),
            f = R.G.fx;
          f?.sparks?.(X, 0.6, Z, { n: 110, dx, dz, power: 4, col: [5, 9, 14] });
          f?.flash?.(X, 1.6, Z, [5, 9, 14], 110, 0.22, 18);
          crash(R, 'brass', x, 0.6, z, 26, dx, dz, 3, { size: 1.6, r: 2.2 });
          puff(R, x, 0.8, z, { n: 12, r: 1.4, a: 0.5, up: 1.6 });
          jam = 1.6;
        },
      });
      // drums of tape, turning a little, stopping, turning back
      for (const [i, x] of [-10.4, 9.8].entries()) {
        const z = 9.6,
          ry = PI - (i ? -0.35 : 0.35),
          it = [
            R.put('tapeCab', x, 0, z, { ry, h: 2.6 }),
            R.put('tapeTrim', x, 0, z, { ry, h: 2.6 }),
            R.put('rackRim', x, 0.015, z, { ry, h: 2.6, s: [1.05, 1, 0.945] }),
          ],
          c = Math.cos(ry),
          s = Math.sin(ry);
        for (const u of [-0.24, 0.24]) {
          const X = x + c * u + s * 0.5,
            Z = z - s * u + c * 0.5;
          it.push(R.put('tapeWound', X, 1.62, Z, { ry, h: 2.6 }));
          const w = R.put('reel', X, 1.62, Z, { ry, h: 2.6 });
          let v = 0,
            t = rng() * 3;
          it.push(
            spin(R, w, (o, dt) => {
              if ((t -= dt) < 0) {
                t = 0.4 + Math.random() * 2.2;
                v = Math.random() < 0.35 ? 0 : Math.random() < 0.7 ? 7 : -9;
              }
              o.rz += v * dt;
            }),
          );
        }
        solid(R, it, { x, z, r: 0.75, hp: 3, kind: 'iron', deb: 'paper', n: 18, y: 1.3 });
      }
      // the board, the empty chair, the glass that counts
      {
        const x = 0,
          z = -9.7,
          it = [R.put('desk', x, 0, z, { h: 1.4, s: [1.35, 1, 1.05] })];
        it.push(game(R, x - 0.35, 0.945, z, { ry: PI / 2, fen: window.fen?.(), fallen: 0 }));
        it.push(R.put('terminal', x + 0.78, 0.94, z - 0.05, { ry: -0.25, h: 2 }));
        const c = solid(R, it, {
          x,
          z,
          hw: 1.3,
          hd: 0.62,
          hp: 4,
          kind: 'wood',
          n: 26,
          y: 0.9,
          extra: () => {
            scr.mesh.visible = false;
            glow.out = true;
            jam = 1.4;
          },
        });
        R.loose.add('clock', x - 0.35, z - 0.42, { y: 0.945, on: c.id, s: 0.6 });
        R.loose.add('cup', x - 1.05, z + 0.3, { y: 0.945, on: c.id, s: 0.8 });
        R.loose.add('chair', x - 1.9, z + 0.1, { ry: PI / 2 + 0.2 });
        R.loose.add('chair', x + 2.0, z + 0.2, { ry: -PI / 2 - 0.9, lie: level === 1 });
        const scr = picture(R, K, {
          x: x + 0.78 - Math.sin(0.25) * 0.262,
          y: 1.35,
          z: z - 0.05 + Math.cos(0.25) * 0.262,
          ry: -0.25,
          w: 0.68,
          h: 0.5,
          px: 420,
          glow: V(level, 1.7, 1.9, 1.7),
          draw: phosphor,
        });
        const glow = R.lamp(x + 0.5, 1.7, z + 1.2, { k: 26, r: 7, col: 0x8dffb0, halo: 0 });
      }
      const big = picture(R, K, {
        x: 0,
        y: 4.25,
        z: -12.84,
        w: 6.4,
        h: 3.6,
        px: 150,
        glow: V(level, 1.25, 1.35, 1.2),
        rough: 1,
        draw: () => {},
        rise: 7,
      });
      R.put('slate', 0, 4.25, -12.82, { s: [3.42, 1.44, 1], mat: 'cabinet', h: 7 });
      R.lamp(0, 3.6, -10.8, { k: V(level, 60, 60, 46), r: 15, col: 0x9fe8c0, halo: 0 });
      let t = 1,
        n = 0;
      R.anim.push((dt) => {
        t += dt;
        n += dt;
        if (t > 0.5 && !(jam > 0)) {
          t = 0;
          big.redraw((g, w, h) => thinking(g, w, h, n, window.fen?.()));
        }
      });
      // the older machine. It never lost its temper, and it was always warm inside
      {
        const x = -7.4,
          z = 1.0,
          ry = PI / 2 - 0.25,
          c = Math.cos(ry),
          s = Math.sin(ry),
          P = (u, v) => [x + c * u + s * v, z - s * u + c * v],
          it = [
            R.put('automat', x, 0, z, { ry, h: 1.6 }),
            game(R, x, 1.2, z, { ry, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR', fallen: 0 }),
          ];
        for (const [u, y, k, q] of [
          [-0.82, 0.62, 0.36, 1],
          [-0.52, 0.86, 0.24, -1.5],
          [-0.46, 0.5, 0.26, -1.4],
        ]) {
          const [gx, gz] = P(u, 0.1),
            g = R.put('gearS', gx, y, gz, { ry, s: k * 1.25, h: 1.6 });
          it.push(
            spin(R, g, (o, dt) => {
              o.rz += dt * q * 0.7;
            }),
          );
        }
        const [cx, cz] = P(0.45, 0.05);
        it.push(R.put('candleFloor', ...[P(0.82, 0.2)[0], 0.2, P(0.82, 0.2)[1]], { s: 0.45, h: 1, cast: false }));
        const f = R.fire(P(0.82, 0.2)[0], 0.44, P(0.82, 0.2)[1], { size: 0.17, big: false, light: false }),
          li = R.lamp(cx, 0.75, cz, { k: 14, r: 4.5, col: 0xffb060, halo: 0 });
        solid(R, it, {
          x,
          z,
          hw: 0.8,
          hd: 1.2,
          hp: 3,
          kind: 'wood',
          n: 36,
          y: 0.8,
          fires: [f],
          extra: (dx, dz, p) => {
            li.out = true;
            crash(R, 'brass', x, 0.7, z, 16, dx, dz, p);
          },
        });
        R.loose.add('apple', ...P(0.35, 0.1), { y: 0.4, s: 0.8 });
      }
      {
        const x = 9.6,
          z = 1.0,
          it = both(R, ['printer', 'fanfold'], x, z, { ry: -PI / 2 + 0.3, h: 1.4 });
        solid(R, it, { x, z, r: 0.66, hp: 2, kind: 'iron', deb: 'paper', n: 34, y: 0.8 });
        let q = 0;
        R.anim.push((dt) => {
          if ((q -= dt) < 0) {
            q = 3 + Math.random() * 5;
            it[1].sh = 0.3;
          }
        });
      }
      R.put('cableA', -3.2, 0, -7.3, { ry: 0.25, h: 0.3, cast: false });
      R.put('cableA', 4.0, 0, -7.1, { ry: -0.2, h: 0.3, cast: false });
      R.put('cableA', -8.6, 0, -1.9, { ry: PI / 2 + 0.2, h: 0.3, cast: false });
      R.put('cableB', 8.9, 0, 2.2, { ry: PI / 2, h: 0.3, cast: false });
      if (level === 1) {
        let k = 0;
        R.anim.push((dt) => {
          if ((k -= dt) < 0 && dt > 0) {
            k = 1.2 + Math.random() * 4;
            const [X, Z] = W(R, 8.6, 4.6);
            R.G.fx?.sparks?.(X, 0.2, Z, { n: 14, power: 1.4, col: [6, 9, 14] });
            R.G.fx?.flash?.(X, 0.6, Z, [6, 9, 14], 18, 0.12, 9);
          }
        });
      }
      mess(R, ['paper', 'paper', 'paper', 'cup', 'pw', 'pb', 'cog', 'coin'], 30, { r0: 4.5 });
    },
  },

  // everything on the board outside tastes of something in here
  kitchen: {
    id: 'kitchen',
    name: 'Kitchen',
    decor: 'plain',
    floor: (l, li) => ({ ...FLOORS.kitchen(l), inlay: 'none' }),
    look: (l) => ({
      ...V(
        l,
        {
          sunK: 9.0,
          sky: 0x8c5a3c,
          ground: 0x301a10,
          fillK: 1.05,
          shadows: [1.02, 0.97, 1.0],
          highs: [1.06, 1.0, 0.88],
          fogCol: 0x150c08,
          fogSun: 0x381a0c,
          volAmb: 0x1e120c,
        },
        { sunK: 10.0, fillK: 1.6, exposure: 1.18, sunCol: 0xffc890 },
        { sunK: 11.5, fillK: 0.95 },
      ),
      vol: 1.3,
      sun: [-0.6, 0.62, 0.32],
      win: live('sill', { o: [0.2, 0, 0.2] }),
    }),
    build(R, K) {
      const { rng, level } = R;
      house(R, K, {
        north: 'blind',
        west: 'windows',
        east: 'blind',
        south: 'low',
        kind: 3,
        tileTo: 2.7,
        wain: 0,
        h: 6.8,
        col: [0.4, 0.36, 0.27],
        col2: R.light ? [0.52, 0.49, 0.41] : [0.1, 0.2, 0.3],
      });
      setLeaf(K, [0.045, 0.1, 0.02], [0.2, 0.33, 0.09]);
      // the big range. One pan is on fire; that is how the dish is made
      {
        const x = -2.6,
          z = -12.1,
          it = both(R, ['range', 'rangeBrass', 'hood'], x, z, { h: 5.6, delay: 0.25 });
        const c = solid(R, it.slice(0, 2), { x, z, hw: 2.35, hd: 0.7, hp: 99, kind: 'iron', n: 10, y: 0.8 });
        void c;
        for (const [u, v, k] of [
          [-1.75, 0.16, 'pot'],
          [-0.6, 0.16, 'pot'],
          [0, -0.32, 'pot'],
          [1.2, -0.32, 'pot'],
        ]) {
          it.push(R.put(k, x + u, 1.06, z + v, { ry: rng() * 6, s: 0.85 + rng() * 0.35, h: 2 }));
          if (u < -1) R.put('lid', x + u, 1.06 + 0.36, z + v, { h: 2, s: 0.9 });
          R.fire(x + u, 1.04, z + v + 0.12, { size: 0.14, big: false, light: false });
        }
        const [px, pz] = [x + 1.75, z + 0.16];
        it.push(R.put('skillet', px, 1.06, pz, { ry: -1.0, h: 2 }), R.put('liver', px, 1.075, pz, { h: 2 }));
        const f = R.fire(px, 1.12, pz, { size: 0.62, light: true, k: 70, r: 12 });
        for (const u of [-0.6, 0.6]) R.fire(x + u, 0.34, z + 0.62, { size: 0.34, big: false, light: false });
        R.lamp(x - 0.6, 1.0, z + 1.6, { k: 27, r: 8.5, col: 0xff9a50, halo: 0.16 });
        let big = 0,
          st = 0;
        R.anim.push((dt) => {
          big = Math.max(0, big - dt * 1.4);
          f.h.size = 0.62 + big * 1.5;
          f.k = 70 + big * 150;
          if ((st += dt) > 0.22 && dt > 0) {
            st = 0;
            const u = [-0.6, 0, 1.2][Math.floor(Math.random() * 3)];
            puff(R, x + u, 1.7, z, { n: 1, r: 0.4, a: 0.16, up: 1.5, life: 1.8, col: [0.8, 0.8, 0.8] });
          }
        });
        const flare = (p) => {
          big = Math.min(1, 0.5 + p * 0.15);
          for (const i of it) i.sh = 0.4;
          const [X, Z] = W(R, px, pz);
          R.G.fx?.embers?.(X, 1.4, Z, { n: 14, r: 0.4, up: 3 });
          bus(R, 'pan', x, z, p);
        };
        R.colliders[R.colliders.length - 1].prop.hit = (dx, dz, p) => {
          crash(R, 'brass', x + rng.range(-2, 2), 1.1, z + 0.8, 3, dx, dz, p);
          flare(p);
        };
        R.onWall.push((wx, wz, p) => {
          if (wz < -10.4 && wx < 1.5) flare(p);
        });
      }
      {
        const x = 4.1,
          z = -12.72;
        R.put('panRail', x, 3.9, z, { h: 5 });
        const it = R.put('hangPans', x, 3.9, z + 0.03, { h: 5 });
        let a = 0,
          t = 0;
        spin(R, it, (o, dt) => {
          t += dt;
          a *= Math.exp(-dt * 0.9);
          o.rx = Math.sin(t * 6) * a;
        });
        R.onWall.push((wx, wz, p) => {
          if (wz < -10.4 && wx > 0) {
            a = 0.1 + p * 0.05;
            bus(R, 'pan', x, z, p);
          }
        });
      }
      {
        const x = 9.6,
          z = -12.66;
        R.put('jarShelf', x, 1.9, z, { h: 4 });
        const it = R.put('jars', x, 1.9, z, { h: 4 });
        let n = 6;
        R.onWall.push((wx, wz, p) => {
          if (wz < -10.4 && wx > 6.5 && n > 0) {
            n--;
            it.sh = 0.7;
            for (let i = 0; i < 1 + p; i++) crash(R, 'marble', x + rng.range(-1.5, 1.5), 2.0, z + 0.5, 8, 0, 1, 1.6, { size: 0.6 });
          }
        });
      }
      R.put('slate', 6.7, 4.0, -12.78, { h: 6, s: 1.08 });
      picture(R, K, { x: 6.7, y: 4.0, z: -12.74, w: 1.86, h: 2.6, px: 230, draw: menu, rough: 0.95, rise: 6 });
      const table = (x, z, ry, full) => {
        const t = Math.abs(Math.sin(ry)) > 0.7,
          it = [R.put('butcher', x, 0, z, { ry, h: 1.5 })],
          P = (u, v) => [x + Math.cos(ry) * u + Math.sin(ry) * v, z - Math.sin(ry) * u + Math.cos(ry) * v];
        const c = solid(R, it, { x, z, hw: t ? 0.68 : 1.7, hd: t ? 1.7 : 0.68, hp: 3, kind: 'wood', n: 34, y: 0.8 });
        const top = (k, u, v, y = 1.0, o = {}) => {
          const [a, b] = P(u, v);
          const i = R.put(k, a, y, b, { ry: ry + rng.range(-0.5, 0.5), h: 2, ...o });
          it.push(i);
          return i;
        };
        top('boardCut', -0.6, 0.1, 1.025);
        if (full) {
          top('cabbage', -1.25, -0.25);
          top('cabbage', -1.0, 0.32, 1.0, { s: 0.85 });
          top('carrots', 0.25, 0.3);
          top('bread', 0.75, -0.2);
          top('cleaver', -0.55, 0.1, 1.05);
          top('cheese', 1.25, 0.2);
        } else {
          top('bread', -0.55, 0.1, 1.05);
          top('bread', -0.95, -0.3);
          top('cheese', 0.4, 0.1);
          top('pot', 1.2, -0.1);
        }
        for (let i = 0; i < 6; i++) {
          const [a, b] = P(rng.range(-1.5, 1.5), rng.range(-0.5, 0.5));
          R.loose.add(rng.pick(['cup', 'plate', 'plate', 'apple', 'bottle', 'pw']), a, b, { y: 1.0, on: c.id, s: 0.85 });
        }
      };
      table(-7.9, -3.4, PI / 2 + 0.05, true);
      table(8.0, 4.4, PI / 2 - 0.06, false);
      table(1.2, -8.9, 0.0, true);
      for (const [x, z] of [
        [-10.9, 4.6],
        [-11.3, 5.8],
        [-10.2, 5.7],
        [10.8, -4.0],
        [11.3, -2.9],
      ]) {
        const it = both(R, ['sack', 'rope1'], x, z, { ry: rng() * 6, s: 1.05, h: 1.5 });
        solid(R, it, {
          x,
          z,
          r: 0.48,
          hp: 1,
          kind: 'cloth',
          deb: 'paper',
          n: 6,
          y: 0.5,
          extra: (dx, dz) => {
            const [X, Z] = W(R, x, z);
            for (let i = 0; i < 4; i++)
              R.G.fx?.dust?.(X, 0.5 + i * 0.4, Z, {
                n: 9,
                r: 1.7 + i * 0.3,
                dx: dx * 0.5,
                dz: dz * 0.5,
                col: [1.9, 1.85, 1.75],
                a: 0.62,
                life: 2.4,
              });
          },
        });
      }
      {
        const x = 11.6,
          z = -9.6,
          s = R.put('stove', x, 0, z, { ry: -PI / 2, h: 2.4 });
        const f = R.fire(x - 0.58, 0.44, z, { size: 0.5, k: 50, r: 11, off: [-0.9, 0.25, 0] });
        solid(R, [s], { x, z, r: 0.75, hp: 9, kind: 'iron', n: 10, y: 0.8, fires: [f] });
      }
      barrel(R, -11.2, -8.6);
      barrel(R, -10.2, -9.4);
      crate(R, 10.9, 9.2, 1.0);
      crate(R, 9.7, 10.2, 0.85);
      crate(R, -10.6, 9.6, 0.9);
      flourSack(R, K, 4.2, -3.0, [7.7, -1.6]);
      // the small dish nobody should order: a pawn, all alone
      {
        const x = 6.6,
          z = 9.6,
          it = both(R, ['marbleTop', 'ironFoot'], x, z, { s: 0.9 });
        const p = R.put('sl_p', x, 0.86, z, { s: 0.42, h: 2, mat: 'boxwood' });
        solid(R, [...it, p], {
          x,
          z,
          r: 0.6,
          hp: 1,
          kind: 'marble',
          n: 14,
          y: 0.8,
          extra: () => {
            const [X, Z] = W(R, x, z);
            for (let i = 0; i < 6; i++) R.G.fx?.smoke?.(X, 0.6, Z, { n: 4, r: 1.0, col: [0.36, 0.22, 0.62], a: 0.45, up: 1, life: 2.6 });
          },
        });
      }
      mess(R, ['plate', 'plate', 'apple', 'apple', 'cup', 'bottle', 'bucket', 'pw', 'nb'], 30, { r0: 5 });
      if (level < 3) rubbleLine(R, by(R, 14, 5, 0));
      if (level === 1) candles(R, -5.0, 11.4, true);
    },
  },

  // two of them live here on each side, and they always go home the same way
  stable: {
    id: 'stable',
    name: 'Stable',
    decor: 'plain',
    floor: (l, li) => ({
      ...FLOORS.pavers(l),
      scat: { set: 'straw', sc: 2.2, tint: li ? [1.0, 0.95, 0.85] : [0.72, 0.66, 0.56], bump: 0.9, k: V(l, 0.55, 0.62, 0.66) },
    }),
    look: (l) => ({
      ...V(
        l,
        { sunCol: 0xbcd0ff, sunK: 6.2, fillK: 0.95 },
        { sunCol: 0xffb878, sunK: 9.0, fillK: 1.4 },
        { sunCol: 0xffe9c0, sunK: 11.5, fillK: 0.9 },
      ),
      sun: [-0.72, 0.62, -0.18],
      vol: 2.0,
      volD: 0.0075,
      exposure: V(l, 1.16, 1.12, 0.98),
      win: { tex: 'slats', n: [-1, 0], o: [0.5, 0, 0], w: 27, h: 15.5, k: 0.9 },
    }),
    build(R, K) {
      const { rng, level } = R;
      slats();
      shell(R, K, { north: null, west: null, east: null, south: 'low', posts: false, body: K.mats.timber, trim: K.mats.timber });
      // walls of boards
      const boards = (len, x, z, ry, h = 6.4) => {
        const g = [],
          n = Math.round(len / 0.42);
        for (let i = 0; i < n; i++) {
          if (level === 1 && rng() < 0.1) continue;
          g.push(
            at(
              rbox(0.405, h - (level < 3 ? rng() * 0.25 : 0), 0.08, 0.01, 1),
              -len / 2 + (i + 0.5) * 0.42,
              h / 2,
              (rng() - 0.5) * 0.02,
              0,
              0,
              level < 3 ? rng.range(-0.012, 0.012) : 0,
            ),
          );
        }
        for (const y of [1.1, 3.4, 5.8]) g.push(at(rbox(len, 0.24, 0.14, 0.02), 0, y, 0.11));
        for (let u = -len / 2 + 1.5; u < len / 2; u += 3) g.push(at(rbox(0.3, h + 0.2, 0.3, 0.03), u, h / 2, 0.14));
        own(R, merge(g), K.mats.timberV, x, 0, z, { ry });
      };
      boards(27, 0, -13.1, 0);
      boards(25, -13.1, 0, PI / 2);
      boards(25, 13.1, 0, -PI / 2);
      // the boxes. Two names on the doors
      for (let i = 0; i < 4; i++) {
        const x = -9.0 + i * 3.2 + (i > 1 ? 5.2 : 0);
        const z = -9.2,
          it = both(R, ['stall', 'stallIron'], x, z, { h: 3.8, delay: 0.3 });
        R.put('stallSide', x - 1.6, 0, z, { h: 3.8 });
        if (i === 1 || i === 3) R.put('stallSide', x + 1.6, 0, z, { h: 3.8 });
        R.collider({
          x,
          z,
          hw: 1.6,
          hd: 0.22,
          hp: 99,
          prop: {
            kind: 'wood',
            hit: (dx, dz, p) => {
              for (const q of it) q.sh = 0.6;
              crash(R, 'wood', x, 1.2, z + 0.3, 4, dx, dz, p);
              if (Math.random() < 0.5) bus(R, 'neigh', x, z, p);
            },
          },
        });
        R.put('haystack', x + 0.4, 0, z - 2.6, { s: [0.7, 0.55, 0.6], ry: rng() * 6, h: 2 });
        if (i === 1 || i === 2)
          picture(R, K, {
            x,
            y: 1.36,
            z: z + 0.1,
            w: 0.62,
            h: 0.34,
            px: 300,
            rough: 0.35,
            draw: (g, w, h) => plate(g, w, h, i === 1 ? 'b8' : 'g8'),
          });
      }
      for (const [x, s, ry] of [
        [-6.2, 3.3, -0.35],
        [5.4, 3.3, 0.4 + PI],
      ])
        R.put('st_n', x, 0, -11.2, { s, ry, h: 4, mat: 'ebony' });
      for (const [x, hw] of [
        [-8.25, 4.1],
        [4.2, 3.25],
      ])
        R.collider({ x, z: -11.2, hw, hd: 1.95 });
      R.put('haystack', -11.3, 0, -10.35, {
        s: [0.5, 0.85, 0.85],
        ry: 2,
        h: 2,
        delay: 0.4,
      }); /* hay fills the gap beside the first box: nobody squeezes in there (what he wrote down lay behind the door) */
      const heaps = [],
        bale = (x, z, ry, y = 0) => {
          const it = both(R, ['hay', 'hayTwine'], x, z, { ry, y, h: 1.4 + y });
          if (y) {
            heaps.push({ x, z, it });
            return it;
          }
          const c = solid(R, it, {
            x,
            z,
            r: 0.72,
            hp: 1,
            kind: 'cloth',
            deb: 'splint',
            n: 18,
            y: 0.4,
            extra: (dx, dz, p) => {
              straw(R, x, 0.5, z, 40, dx, dz, p);
              const h = heaps.find((q) => !q.down && Math.hypot(q.x - x, q.z - z) < 1.2);
              if (!h) return;
              h.down = true;
              const put = (k) => {
                for (const i of h.it) {
                  i.x = h.x + (x - h.x) * k;
                  i.z = h.z + (z - h.z) * k;
                  i.y = 0.6 * (1 - k * k);
                  i.rz = 0.22 * Math.sin(k * PI);
                  i.b.dirty = true;
                }
              };
              if (R.quiet) return put(1);
              let t = -0.06;
              R.anim.push((dt) => {
                if (t >= 1 || dt <= 0) return;
                t = Math.min(1, t + dt / 0.34);
                put(Math.max(0, t));
                if (t >= 1) {
                  straw(R, x, 0.3, z, 24, 0, 0, 1);
                  const [X, Z] = W(R, x, z);
                  R.G.fx?.dust?.(X, 0.2, Z, { n: 10, r: 1.2, a: 0.4 });
                }
              });
            },
          });
          /* the one on top comes down in its place, once */ c.stump = () =>
            heaps.some((q) => !q.down && Math.hypot(q.x - x, q.z - z) < 1.2) ? { r: 0.72 } : null;
          return it;
        };
      for (const [x, z, r, y] of [
        [-10.6, 5.0, 0.2],
        [-10.9, 6.4, 1.4],
        [-10.7, 5.6, 0.7, 0.6],
        [10.6, 7.6, 0.1],
        [11.0, 9.0, 1.7],
        [10.7, 8.2, 0.5, 0.6],
        [-7.6, -5.9, 0.4],
        [8.3, 1.4, 1.2],
      ])
        bale(x, z, r, y || 0);
      {
        const x = 10.4,
          z = -4.6;
        const it = [R.put('haystack', x, 0, z, { s: 1.15, ry: 1, h: 2.2 })];
        solid(R, it, {
          x,
          z,
          r: 1.7,
          hp: 3,
          kind: 'cloth',
          deb: 'splint',
          n: 30,
          y: 0.8,
          extra: (dx, dz, p) => {
            straw(R, x, 1, z, 90, dx, dz, p);
            for (const f of fork) {
              f.y = 0.045;
              f.rx = PI / 2;
              f.ry = 0;
              f.rz = 1;
              f.b.dirty = true;
            }
          },
        });
        const fork = both(R, ['fork', 'forkIron'], x - 0.6, z + 1.0, { rx: 0.5, rz: 0.5, y: 0.2, h: 2.4 });
      } /* no hay, no hold: the fork lies on the floor */
      {
        const x = -11.0,
          z = -1.0,
          it = both(R, ['trough', 'troughWater'], x, z, { ry: PI / 2, h: 1 });
        solid(R, it, {
          x,
          z,
          hw: 0.42,
          hd: 1.15,
          hp: 2,
          kind: 'wood',
          n: 24,
          y: 0.5,
          extra: () => {
            const [X, Z] = W(R, x, z);
            for (let i = 0; i < 40; i++) {
              const a = Math.random() * TAU;
              R.G.fx?.P?.emit?.(
                7,
                X,
                0.5,
                Z,
                Math.cos(a) * 3,
                2 + Math.random() * 3,
                Math.sin(a) * 3,
                0.8,
                0.05,
                0.02,
                [0.7, 0.8, 0.9],
                0.7,
                9,
                0.2,
              );
            }
          },
        });
      }
      {
        const x = 8.4,
          z = -1.6;
        const it = [R.put('saddleRack', x, 0, z, { ry: 1.2, h: 1.7 }), R.put('saddle', x, 0.03, z, { ry: 1.2, h: 1.7 })];
        solid(R, it, { x, z, r: 0.6, hp: 1, kind: 'wood', n: 14, y: 0.9 });
      }
      haySling(R, -3.4, -4.2, [-6.6, -2.6], { straw });
      // the first one anybody ever had
      {
        const x = -7.9,
          z = 9.0,
          it = both(R, ['toyHorse', 'toyTrim', 'toyMane'], x, z, { ry: -0.6, s: 1.05, h: 2 });
        let t = 0;
        solid(R, it, { x, z, r: 0.75, hp: 2, kind: 'wood', deb: 'boxwood', n: 24, y: 0.9 });
        const h = R.colliders[R.colliders.length - 1].prop,
          old = h.hit;
        h.hit = (dx, dz, p) => {
          old(dx, dz, p);
          t = 1;
        };
        R.anim.push((dt) => {
          if (t > 0) {
            t -= dt * 0.7;
            for (const i of it) {
              i.x = x + Math.sin(t * 9) * 0.1 * t;
              i.b.dirty = true;
            }
          }
        });
      }
      for (const [x, y, z, rz] of [
        [-12.7, 0.62, 2.6, 0],
        [12.7, 0.62, 3.6, 0.4],
      ])
        R.put('cartWheel', x, y, z, { ry: PI / 2, rx: 0, rz, h: 1.6 });
      for (const [x, y, z, k] of [
        [-4.0, 2.9, -8.9, 1],
        [4.4, 2.9, -8.9, 1],
        [-11.8, 2.6, 8.2, 1],
        [11.8, 2.6, 0.4, 0],
      ]) {
        const l = both(R, ['lanternS', 'lanternGlow'], x, z, { y, h: 4 });
        let a = rng() * 6;
        spin(R, l[0], (o, dt) => {
          a += dt;
          o.rz = Math.sin(a * 1.3) * 0.05;
        });
        if (level < 3 || k) R.lamp(x, y + 0.1, z + 0.4, { k: V(level, 70, 62, 26), r: 13, col: 0xffa850, halo: 0.5 });
        else l[1].on = false;
      }
      mess(R, ['shoe', 'shoe', 'shoe', 'bucket', 'apple', 'nw', 'nb', 'nw', 'log'], 26, { r0: 4 });
    },
  },

  // it is dark, it smells of varnish, and the lid is not quite closed
  box: {
    id: 'box',
    name: 'The box',
    boost: [1, 2.15, 1.8, 1.1],
    decor: 'baize',
    floor: (l, li) => ({
      ...FLOORS.felt(l),
      inlay: 'paint',
      cols: [[0.4, 0.29, 0.11], li ? [0.015, 0.075, 0.045] : [0.01, 0.022, 0.06], [0.4, 0.4, 0.3]],
    }),
    look: (l) => ({
      ...V(
        l,
        { sunCol: 0xc4d4ff, sunK: 6.0, fillK: 0.95 },
        { sunCol: 0xffc48c, sunK: 7.6, fillK: 1.55 },
        { sunCol: 0xffedcc, sunK: 9.5, fillK: 1.05 },
      ),
      sun: [-0.5, 0.8, -0.3],
      vol: 1.9,
      volD: 0.0068,
      exposure: V(l, 1.18, 1.14, 1.0),
      win: { tex: 'lid', n: [-0.86, -0.5], o: [-0.5, 0, 0.5], w: 30, h: 17, k: 0.84 },
    }),
    build(R, K) {
      const { rng, level, light } = R;
      addWindow('lid', () => {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 512;
        const x = c.getContext('2d');
        x.fillStyle = '#000';
        x.fillRect(0, 0, 1024, 512);
        x.filter = 'blur(13px)';
        x.fillStyle = '#fff';
        x.beginPath();
        x.moveTo(10, 210);
        x.lineTo(1014, 80);
        x.lineTo(1014, 420);
        x.lineTo(10, 300);
        x.closePath();
        x.fill();
        return c;
      });
      // walls: one board each, fingers at the corners
      const wall = (len, x, z, ry, h = 8.4) => {
        const g = [at(rbox(len, h, 1.5, 0.12), 0, h / 2, -0.75)];
        for (let i = 0; i < 5; i++)
          if (i % 2 === 0)
            for (const s of [-1, 1]) g.push(at(rbox(1.5, h / 5 - 0.03, 1.52, 0.05), s * (len / 2 + 0.72), ((i + 0.5) * h) / 5, -0.75));
        own(R, merge(g), K.mats.boxWood, x, 0, z, { ry, h: h + 1, delay: 0.15 });
      };
      wall(27, 0, -13.0, 0);
      wall(26, -13.5, 0, PI / 2, 8.0);
      wall(26, 13.5, 0, -PI / 2, 8.0);
      own(R, at(rbox(30, 0.9, 1.4, 0.12), 0, 0.4, 0), K.mats.boxWood, 0, 0, 14.0, { h: 2 });
      for (const x of [-7.4, 7.4]) R.put('hingeB', x, 6.2, -12.94, { h: 9 });
      K.mats.boxWood.userData.u.uTint.value.setRGB(...(light ? [1.25, 1.1, 0.95] : [0.62, 0.42, 0.34]));
      // those who are out of the game. They lie where somebody let them fall
      const lie = (k, x, z, s, ry, mat, r, len, o = {}) => {
        const it = R.put((o.hi ? 'st_' : 'sl_') + k, x, (o.y ?? 0.2) * s, z, {
          s,
          ry,
          rz: PI / 2 - (o.tip ?? 0.05),
          mat,
          h: s * 0.5,
          delay: 0.25 + rng() * 0.2,
        });
        const dx = -Math.cos(ry),
          dz = Math.sin(ry);
        for (let i = 0; i < len; i++)
          R.collider({
            x: x + dx * s * (0.12 + (i * 0.76) / Math.max(1, len - 1)),
            z: z + dz * s * (0.12 + (i * 0.76) / Math.max(1, len - 1)),
            r: r * (i === 0 ? 1.15 : i === len - 1 ? 0.75 : 0.85),
            hp: 99,
            prop: {
              kind: 'wood',
              hit: (ax, az, p) => {
                it.sh = 0.25;
                crash(R, mat === 'ebony' ? 'ebony' : 'boxwood', x + dx * s * 0.4, 1, z + dz * s * 0.4, 3, ax, az, p * 0.6);
              },
            },
          });
        return it;
      };
      lie('n', -6.4, -9.8, 8.6, 0.28 + PI, light ? 'boxwood' : 'ebony', 1.7, 4, { hi: true, y: 0.21 });
      lie('b', 12.1, -3.4, 8.4, -PI / 2 + 0.16, light ? 'ebony' : 'boxwood', 1.45, 4, { y: 0.185 });
      lie('p', -11.6, 1.2, 6.0, PI / 2 + 0.3, light ? 'ebony' : 'boxwood', 1.25, 3, { y: 0.225 });
      lie('r', 1.7, -11.7, 5.6, PI + 0.06, light ? 'ebony' : 'boxwood', 1.2, 3, { y: 0.235 });
      {
        const s = 6.2,
          it = R.put('sl_p', 9.2, 0, -9.8, { s, mat: 'boxwood', h: 6.4, ry: 1 });
        void it;
        R.collider({
          x: 9.2,
          z: -9.8,
          r: 1.75,
          hp: 99,
          prop: { kind: 'wood', hit: (dx, dz, p) => crash(R, 'boxwood', 8.4, 1.4, -8.6, 4, dx, dz, p) },
        });
      }
      // one of them is still standing
      {
        const x = -10.3,
          z = -6.3,
          s = 4.7,
          m = light ? 'boxwood' : 'ebony',
          it = R.put('sl_p', x, 0, z, { s, mat: m, h: 5, ry: 2 });
        topple(R, [it], {
          x,
          z,
          r: 1.32,
          hp: 5,
          L: 5.2,
          w: 2.4,
          foot: 1.0,
          time: 0.95,
          kind: 'wood',
          what: 'giant',
          deb: m,
          name: 'Krejcik Trap',
          hitY: 1.6,
          land: (d) => {
            for (let i = 0; i < 6; i++) {
              const u = 0.8 + i * 0.85;
              crash(R, m, x + d[0] * u, 0.9, z + d[1] * u, 14, d[0] * 0.5 + rng.range(-0.6, 0.6), d[1] * 0.5 + rng.range(-0.6, 0.6), 2.8, {
                size: 2.3,
                r: 2.2,
              });
            }
          },
        });
      }
      // what else ends up in such a box
      {
        const it = R.put('pencil', -1.0, 0.34, 9.9, { rz: PI / 2, ry: 0.13, h: 1 });
        let v = 0;
        for (const u of [-4, -2, 0, 2, 4])
          R.collider({
            x: -1.0 + Math.cos(0.13) * u,
            z: 9.9 - Math.sin(0.13) * u,
            r: 0.42,
            hp: 99,
            low: true,
            prop: {
              kind: 'wood',
              hit: (dx, dz, p) => {
                v += dz * p * 0.7;
                crash(R, 'boxwood', -1 + u, 0.6, 9.4, 3, dx, dz, p * 0.5);
              },
            },
          });
        R.anim.push((dt) => {
          if (Math.abs(v) < 0.01) return;
          v *= Math.exp(-dt * 3);
          it.rx += (v * dt) / 0.34;
          it.b.dirty = true;
        });
      }
      for (const [x, y, z, rx, rz] of [
        [-8.6, 0.02, 4.4, 0, 0],
        [7.6, 0.02, 2.6, 0, 0],
        [8.7, 0.2, 3.5, 0.06, -0.1],
        [5.6, 0.02, 10.9, 0, 0],
      ]) {
        R.put('coinBig', x, y, z, { ry: rng() * 6, rx, rz, h: 0.6 });
        (R.steps ||= []).push({ x, z, r: 1.3, h: y + 0.2 });
      }
      R.steps.push({ x: -8.0, z: -2.6, r: 1.09, h: 0.26 });
      // nobody writes across the paper clip or where the pencil hides it (sim.js page()): one walks there as on the floor
      for (const u of [-0.8, 0.1, 1.0]) R.steps.push({ x: 7.0 + 0.644 * u, z: -5.4 + 0.765 * u, r: 0.62, h: 0 });
      for (let u = -4; u < 5; u += 0.8) R.steps.push({ x: -1.0 + Math.cos(0.13) * u, z: 9.5 - Math.sin(0.13) * u, r: 0.6, h: 0 });
      R.put('coinBig', 13.087, 1.271, 7.0, { rx: 1.9358, ry: -0.2813, rz: 1.6765, h: 3 });
      /* leans against the board of the east side, 17 degrees */ R.put('clip', 7.0, 0, -5.4, { ry: 0.7, h: 0.4 });
      R.put('buttonB', -8.0, 0, -2.6, { ry: 0.6, h: 0.5 });
      // a few men of another game: low, for they lie in the south, before the picture
      for (const [x, z, y, m] of [
        [-9.7, 9.8, 0, 'ebony'],
        [-9.45, 9.6, 0.5, 'boxwood'],
        [9.9, 9.7, 0, light ? 'ebony' : 'boxwood'],
      ]) {
        const it = R.put('draught', x, y, z, { ry: rng() * 6, mat: m, h: 1 });
        if (!y)
          R.collider({
            x,
            z,
            r: 1.4,
            low: true,
            hp: 99,
            prop: {
              kind: 'wood',
              hit: (dx, dz, p) => {
                it.sh = 0.2;
                crash(R, m, x - dx, 0.5, z - dz, 3, dx, dz, p * 0.6);
              },
            },
          });
      }
      R.put('matchS', 3.0, 0.2, -8.2, { rz: PI / 2, ry: 0.5, h: 0.8 });
      for (const u of [-2.3, -1.15, 0, 1.15, 2.3])
        R.collider({ x: 3.0 + Math.cos(0.5) * u, z: -8.2 - Math.sin(0.5) * u, r: 0.3, low: true });
      // the game they came from, folded once
      picture(R, K, {
        x: 0.8,
        y: 0.035,
        z: -11.0,
        rx: -PI / 2 + 0.02,
        ry: -0.09,
        w: 8.6,
        h: 3.6,
        px: 110,
        draw: sheetGiant,
        rough: 0.95,
        rise: 0.3,
      });
      if (level < 3)
        for (let i = 0; i < 9; i++) {
          const x = rng.range(-11, 11),
            z = rng.pick([-1, 1]) * rng.range(7.5, 11.5);
          R.put('tufts', x, 0, z, { s: [1.4, 0.35, 1.4], ry: rng() * 6, h: 0.4, mat: 'felt', cast: false });
        }
      R.lamp(-9, 5.0, -8, { k: V(level, 26, 30, 0), r: 16, col: V(level, 0x9fb8e8, 0xffc090, 0xffe0b0), halo: 0 });
      mess(R, ['shaving', 'shaving', 'coin', 'paper'], 22, { r0: 5 });
    },
  },
};

// ================================================================== small things
const straw = (R, x, y, z, n, dx, dz, p) => {
  const [X, Z] = W(R, x, z),
    P = R.G.fx?.P;
  if (!P) return;
  for (let i = 0; i < n; i++) {
    const q = Math.random() * TAU,
      s = 1 + Math.random() * 4,
      k = 0.7 + Math.random() * 0.5;
    P.emit(
      12,
      X + Math.cos(q) * 0.4,
      y * (0.5 + Math.random()),
      Z + Math.sin(q) * 0.4,
      Math.cos(q) * s + dx * p,
      1 + Math.random() * 4,
      Math.sin(q) * s + dz * p,
      1.6 + Math.random() * 1.6,
      0.14 + Math.random() * 0.24,
      0.016,
      [1.1 * k, 0.8 * k, 0.36 * k],
      1,
      5,
      1.6,
      0,
      0.3,
    );
  }
};
const plate = (g, w, h, t) => {
  const q = g.createLinearGradient(0, 0, w, h);
  q.addColorStop(0, '#e9c878');
  q.addColorStop(0.5, '#b98d3c');
  q.addColorStop(1, '#dcb765');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4b3412';
  g.lineWidth = w * 0.02;
  g.strokeRect(w * 0.04, h * 0.08, w * 0.92, h * 0.84);
  g.fillStyle = '#2a1c0a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${h * 0.66}px ${FONT}`;
  g.fillText(t, w / 2, h * 0.54);
};
// today's card. Every dish exists; you have to know where
const menu = (g, w, h) => {
  g.fillStyle = '#1a201d';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(230,235,225,${0.008 + (i % 5) * 0.004})`;
    g.beginPath();
    g.ellipse((i * 97) % w, (i * 151) % h, w * 0.3, h * 0.05, i, 0, 7);
    g.fill();
  }
  g.fillStyle = '#e9e4d4';
  g.textAlign = 'center';
  g.font = `${w * 0.17}px "La Belle Aurore", cursive`;
  g.fillText('Today', w / 2, h * 0.13);
  g.font = `${w * 0.105}px "La Belle Aurore", cursive`;
  [
    ['Catalan', '1.d4'],
    ['Vienna', '1.e4'],
    ['Fried liver', '6.♘xf7'],
    ['Hedgehog', 'out'],
    ['Scotch', '3.d4'],
    ['Poisoned pawn', 'b2'],
  ].forEach(([a, b], i) => {
    const y = h * (0.25 + i * 0.115);
    g.textAlign = 'left';
    g.fillStyle = '#e9e4d4';
    g.fillText(a, w * 0.09, y);
    g.textAlign = 'right';
    g.fillStyle = i === 5 ? '#d9a0d0' : '#cfd6b0';
    g.fillText(b, w * 0.92, y);
    if (i === 3) {
      g.strokeStyle = '#e9e4d4';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w * 0.07, y - w * 0.03);
      g.lineTo(w * 0.5, y - w * 0.045);
      g.stroke();
    }
  });
  g.fillStyle = '#e9e4d4';
  g.textAlign = 'center';
  g.font = `${w * 0.085}px "La Belle Aurore", cursive`;
  g.fillText('no yoghurt during the game', w / 2, h * 0.955);
};
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const phosphor = (g, w, h) => {
  g.fillStyle = '#04120a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#6dffa0';
  g.font = `${h * 0.11}px ${MONO}`;
  ['READY', '> WHITE TO MOVE', '> THINKING ...', '>'].forEach((t, i) => g.fillText(t, w * 0.07, h * (0.2 + i * 0.17)));
  g.fillRect(w * 0.13, h * 0.64, w * 0.05, h * 0.09);
  for (let y = 0; y < h; y += 3) {
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(0, y, w, 1);
  }
};
/** the position outside in letters, as machines used to print it, and how many it has looked at */
const thinking = (g, w, h, t, fen) => {
  g.fillStyle = '#03100a';
  g.fillRect(0, 0, w, h);
  const rows = (fen || 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R').split(' ')[0].split('/'),
    VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let sum = 0;
  g.font = `${h * 0.098}px ${MONO}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  rows.forEach((r, j) => {
    let c = 0;
    for (const ch of r) {
      if (ch > '0' && ch < '9') {
        for (let k = 0; k < +ch; k++) {
          g.fillStyle = '#1d6b40';
          g.fillText('.', w * (0.07 + c * 0.052), h * (0.115 + j * 0.111));
          c++;
        }
        continue;
      }
      const mine = ch !== ch.toLowerCase();
      sum += (mine ? 1 : -1) * VAL[ch.toLowerCase()];
      g.fillStyle = mine ? '#d9ffe6' : '#4fd98a';
      g.fillText(ch, w * (0.07 + c * 0.052), h * (0.1 + j * 0.111));
      c++;
    }
  });
  g.textAlign = 'left';
  g.fillStyle = '#6dffa0';
  const n = Math.floor(t * 200e6 + 13)
    .toLocaleString('en-US')
    .replace(/,/g, ' ');
  g.font = `${h * 0.062}px ${MONO}`;
  g.fillText('POSITIONS', w * 0.55, h * 0.13);
  g.font = `${h * 0.1}px ${MONO}`;
  g.fillStyle = '#d9ffe6';
  g.fillText(n, w * 0.55, h * 0.24);
  g.fillStyle = '#6dffa0';
  g.font = `${h * 0.062}px ${MONO}`;
  g.fillText('DEPTH', w * 0.55, h * 0.4);
  g.fillText('SCORE', w * 0.78, h * 0.4);
  g.font = `${h * 0.12}px ${MONO}`;
  g.fillStyle = '#d9ffe6';
  g.fillText(String(6 + Math.min(12, Math.floor(Math.sqrt(t) * 1.6))), w * 0.55, h * 0.51);
  g.fillText((sum > 0 ? '+' : '') + sum.toFixed(1), w * 0.78, h * 0.51);
  g.fillStyle = '#1d6b40';
  g.fillRect(w * 0.55, h * 0.64, w * 0.38, h * 0.045);
  g.fillStyle = '#6dffa0';
  g.fillRect(w * 0.55, h * 0.64, w * 0.38 * Math.max(0.05, Math.min(0.95, 0.5 + sum * 0.03)), h * 0.045);
  g.font = `${h * 0.062}px ${MONO}`;
  g.fillText('PLUG: DO NOT PULL', w * 0.55, h * 0.8);
  if (Math.floor(t * 2) % 2) g.fillRect(w * 0.55, h * 0.87, w * 0.02, h * 0.06);
  for (let y = 0; y < h; y += 4) {
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.fillRect(0, y, w, 1.6);
  }
};
const sheetGiant = (g, w, h) => {
  g.fillStyle = '#d6cbb0';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(90,70,40,.10)';
  g.fillRect(w * 0.497, 0, w * 0.006, h);
  g.strokeStyle = 'rgba(60,70,90,.35)';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(0, (h * i) / 6);
    g.lineTo(w, (h * i) / 6);
    g.stroke();
  }
  for (const x of [0.08, 0.3, 0.52, 0.58, 0.8]) {
    g.beginPath();
    g.moveTo(w * x, 0);
    g.lineTo(w * x, h);
    g.stroke();
  }
  g.fillStyle = '#1d2440';
  g.font = `${h * 0.15}px "La Belle Aurore", cursive`;
  const M = window.G?.flow?.run?.san || [],
    last = M.slice(-10),
    pad = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
    S = last.length >= 10 ? last : pad;
  for (let i = 0; i < 5; i++) {
    g.fillText(S[i * 2], w * 0.11, h * (0.14 + i / 6));
    g.fillText(S[i * 2 + 1], w * 0.33, h * (0.14 + i / 6));
  }
  g.font = `${h * 0.12}px "La Belle Aurore", cursive`;
  g.fillText('draw offered?', w * 0.61, h * 0.3);
  g.fillText('no.', w * 0.72, h * 0.48);
};
/** light between the boards of a barn */
function slats() {
  addWindow('slats', () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const x = c.getContext('2d');
    let a = 77;
    const r = () => (a = (a * 48271 + 11) % 2147483647) / 2147483647;
    x.fillStyle = '#070707';
    x.fillRect(0, 0, 1024, 512);
    x.filter = 'blur(2.5px)';
    x.fillStyle = '#fff';
    for (let i = 0; i < 44; i++) {
      const u = 14 + i * 22.8,
        w = r() < 0.22 ? 11 : 3 + r() * 4;
      x.save();
      x.translate(u, 0);
      x.rotate((r() - 0.5) * 0.012);
      x.fillRect(0, 26 + r() * 30, w, 440);
      x.restore();
    }
    x.fillRect(396, 60, 232, 250);
    x.fillStyle = '#000';
    x.fillRect(396, 178, 232, 12);
    x.fillRect(506, 60, 12, 250);
    for (const y of [150, 330]) x.fillRect(0, y, 380, 9);
    return c;
  });
}
void THREE;
void brazier;
void torch;
void candelabrum;
void chessTable;
void lamp;
