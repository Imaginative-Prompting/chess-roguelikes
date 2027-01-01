// Building blocks of the rooms: walls, columns, furniture that breaks, tables with a game on them, pictures, lamps.
import * as THREE from 'three';
import { at, mesh, rbox } from './geo.js';
import { loadSculptures } from './sculpt.js';
import { allIcons } from '../ui/icons.js';
import { addWindow } from '../render/windows.js';

export const PI = Math.PI;

// ================================================================== building blocks
// the same stone by night (cold, so that firelight does not turn it into brick), at dusk and in the morning
const TONE = [
  [0.66, 0.77, 0.95],
  [0.68, 0.71, 0.76],
  [1.12, 1.12, 1.12],
];
/** four walls: north and sides high, south low so that the camera sees in */
export function shell(
  R,
  K,
  {
    h = 8,
    ruin = [0.95, 0.5, 0][R.level - 1],
    north = 'arches',
    west = 'windows',
    east = 'windows',
    south = 'rail',
    body = K.mats.blocks,
    trim = K.mats.carved,
    posts = true,
  } = {},
) {
  const { rng } = R;
  const own = (g, m, x, z, ry, delay) => {
    const w = mesh(g, m);
    w.userData.own = true;
    w.position.set(x, 0, z);
    w.rotation.y = ry;
    R.add(w, { delay, h: h + 1 });
    return w;
  };
  const age = [1, 0.85, 0][R.level - 1];
  for (const m of [K.mats.blocks, K.mats.carved]) {
    m.userData.u.uAge2.value.set(age, [1, 0.8, 0][R.level - 1], 1);
    m.userData.u.uTone.value.set(...TONE[R.level - 1]);
  }
  const open = {
    arches: [-10, -5, 0, 5, 10].map((u) => ({ u, w: 2.6, h: 5.2, sill: 0 })),
    door: [{ u: 0, w: 4.2, h: 6.2, sill: 0 }],
    windows: [-9, -3, 3, 9].map((u) => ({ u, w: 2.1, h: 4.6, sill: 1.9 })),
    tall: [-9.6, -4.8, 0, 4.8, 9.6].map((u) => ({ u, w: 1.7, h: 5.8, sill: 1.2 })),
    door2: [
      { u: 0, w: 3.6, h: 5.4, sill: 0 },
      { u: -8.4, w: 1.9, h: 4.4, sill: 2.0 },
      { u: 8.4, w: 1.9, h: 4.4, sill: 2.0 },
    ],
    slits: [-10, -6, -2, 2, 6, 10].map((u) => ({ u, w: 0.8, h: 2.6, sill: 2.6 })),
    blind: [],
  };
  if (open[west]?.length && west !== 'arches' && R.level > 1) R.win = panes(R, open[west], h * 0.92, west);
  const res = {};
  for (const [side, kind, x, z, ry, dl] of [
    ['n', north, 0, -12.95, 0, 0.1],
    ['w', west, -12.95, 0, PI / 2, 0.25],
    ['e', east, 12.95, 0, -PI / 2, 0.35],
  ]) {
    if (!kind) continue;
    const w = K.wall({
      len: side === 'n' ? 30 : 26,
      h: side === 'n' ? h : h * 0.92,
      open: open[kind],
      ruin: ruin * (side === 'n' ? 0.8 : 1),
      rng,
    });
    res[side] = w;
    w.meshes = [own(w.body, body, x, z, ry, dl), own(w.trim, trim, x, z, ry, dl + 0.05)];
    w.at = [x, z, ry];
    for (const m of w.meshes) Object.assign(m.userData, { wallSide: side, wallH: side === 'n' ? h : h * 0.92 }); // (a wall that comes between the lens and the hero goes: rooms.js, cut)
  }
  if (south === 'rail')
    for (let i = 0; i < 9; i++) {
      const x = -12 + i * 3;
      if (i === 4 || rng() < ruin * 0.75) {
        if (rng() < 0.5)
          R.put(rng() < 0.5 ? 'blockHalf' : 'rubble', x + rng.range(-0.8, 0.8), 0, 13.5 + rng.range(-0.2, 0.3), { ry: rng() * 6 });
        continue;
      }
      R.put('rail', x, 0, 13.5, { delay: 0.3, h: 1.5 });
    }
  if (south === 'low') {
    for (let i = 0; i < 9; i++) {
      if (rng() < ruin * 0.5) continue;
      const g = at(rbox(2.98, 1.0, 0.34, 0.03), 0, 0.5, 0);
      own(g, body, -12 + i * 3, 13.0, 0, 0.3);
    }
    own(at(rbox(27, 0.1, 0.5, 0.03), 0, 1.04, 13.0), trim, 0, 0, 0, 0.32);
  }
  if (posts) for (const x of [-13.9, 13.9]) if (ruin < 0.8 || rng() < 0.5) R.put('post', x, 0, 13.6, { delay: 0.3, h: 2.2 });
  return res;
}
/** small panes in the windows of the western wall: only their shadow is real */
function panes(R, list, H, name) {
  const T = 9.5,
    id = `panes_${name}`;
  addWindow(id, () => {
    const c = document.createElement('canvas');
    c.width = 1536;
    c.height = 560;
    const x = c.getContext('2d'),
      k = c.width / 26,
      q = c.height / T,
      y = (m) => c.height - m * q;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.filter = 'blur(1.5px)';
    x.fillStyle = '#000';
    for (const o of list) {
      const u = c.width / 2 + o.u * k,
        a = u - (o.w / 2) * k,
        b = o.w * k,
        n = Math.max(2, Math.round(o.w / 0.55)),
        m = Math.max(3, Math.round(o.h / 0.72));
      for (let i = 1; i < n; i++) x.fillRect(a + (b * i) / n - 2, y(o.sill + o.h), 4, o.h * q);
      for (let j = 1; j < m; j++) x.fillRect(a, y(o.sill + (o.h * j) / m) - 2, b, 4);
    }
    return c;
  });
  return { tex: id, n: [-1, 0], o: [R.X - 12.95, T / 2, R.Z], w: 26, h: T, k: 0.9 };
}
export const W = (R, x, z) => [R.X + x, R.Z + z];
export const crash = (R, kind, x, y, z, n, dx, dz, p, o = {}) => {
  const [X, Z] = W(R, x, z),
    fx = R.G.fx;
  fx?.debris?.(kind, X, y, Z, { n, dx, dz, power: p, stay: 0.6, ...o });
  fx?.dust?.(X, y * 0.6, Z, { r: o.r ?? 1.6, n: 10 });
};

export { column } from './traps.js';
export function stump(R, x, z, half = false) {
  const s = R.put(half ? 'columnHalf' : 'stump', x, 0, z, { ry: R.rng() * 6, h: 4 });
  R.collider({
    x,
    z,
    r: 0.95,
    hp: 6,
    prop: {
      kind: 'stone',
      hit: (dx, dz, p) => {
        s.sh = 0.5;
        crash(R, 'stone', x, 1.2, z, 3, dx, dz, p * 0.7);
      },
      break: (dx, dz, p) => {
        s.on = false;
        s.b.dirty = true;
        crash(R, 'stone', x, 1, z, 18, dx, dz, p + 1, { size: 1.5 });
        R.put;
      },
    },
  });
}
export function brazier(R, x, z, { k = 95, r = 18, size = 2.1 } = {}) {
  const a = R.put('brazier', x, 0, z, { ry: R.rng() * 6, h: 2.2 }),
    b = R.put('coals', x, 0, z, { h: 2.2, cast: false }),
    f = R.fire(x, 1.42, z, { size, k, r });
  R.collider({
    x,
    z,
    r: 0.85,
    hp: 2,
    stump: (dx, dz) => ({ x: x + dx * 1.25, z: z + dz * 1.25, r: 0.62 }) /* it lies where it was knocked to */,
    prop: {
      kind: 'iron',
      hit: (dx, dz, p) => {
        a.sh = b.sh = 0.8;
        const [X, Z] = W(R, x, z);
        R.G.fx?.sparks?.(X, 1.6, Z, { n: 26, dx, dz, power: p });
      },
      break: (dx, dz, p) => {
        a.rx = dz * 1.45;
        a.rz = -dx * 1.45;
        a.x += dx * 0.7;
        a.z += dz * 0.7;
        a.y = 0.35;
        b.on = false;
        a.b.dirty = b.b.dirty = true;
        f.h.x += dx * 1.5;
        f.h.z += dz * 1.5;
        f.x += dx * 1.5;
        f.z += dz * 1.5;
        f.h.y = 0.05;
        f.y = 0.2;
        f.h.size = 1.5;
        f.k *= 0.75;
        const [X, Z] = W(R, x, z);
        R.G.fx?.sparks?.(X, 1.2, Z, { n: 90, dx, dz, power: p + 2 });
      },
    },
  });
  return f;
}
export function crate(R, x, z, s = 1, y = 0) {
  const c = R.put('crate', x, y, z, { ry: R.rng() * 0.5 - 0.25, s, h: 1.6 });
  if (y > 0) {
    (R.upper ||= []).push({ c, x, y, z, s });
    return c;
  }
  R.collider({
    x,
    z,
    r: 0.78 * s,
    hp: 1,
    prop: {
      kind: 'wood',
      hit: () => {
        c.sh = 0.6;
      },
      break: (dx, dz, p) => {
        c.on = false;
        c.b.dirty = true;
        crash(R, 'wood', x, 0.6 * s, z, 20, dx, dz, p + 1);
        for (const u of R.upper || [])
          if (u.c.on && Math.hypot(u.x - x, u.z - z) < 0.6) {
            u.c.on = false;
            u.c.b.dirty = true;
            crash(R, 'wood', u.x, u.y + 0.5 * u.s, u.z, 12, dx, dz, p + 1);
          }
      },
    },
  });
  return c;
} // (what stood on it goes with it)
export function barrel(R, x, z, s = 1) {
  const ry = R.rng() * 6,
    a = R.put('barrel', x, 0, z, { s, ry, h: 1.6 }),
    b = R.put('hoops', x, 0, z, { s, ry, h: 1.6 });
  b.delay = a.delay;
  R.collider({
    x,
    z,
    r: 0.62 * s,
    hp: 1,
    prop: {
      kind: 'wood',
      hit: () => {
        a.sh = b.sh = 0.6;
      },
      break: (dx, dz, p) => {
        a.on = b.on = false;
        a.b.dirty = b.b.dirty = true;
        crash(R, 'wood', x, 0.6, z, 18, dx, dz, p + 1);
      },
    },
  });
}
export function urn(R, x, z, s = 1) {
  const ry = R.rng() * 6,
    a = R.put('urn', x, 0, z, { s, ry, h: 2 }),
    b = R.put('handles', x, 0, z, { s, ry, h: 2 });
  b.delay = a.delay;
  R.collider({
    x,
    z,
    r: 0.6 * s,
    hp: 1,
    prop: {
      kind: 'stone',
      hit: () => {
        a.sh = b.sh = 0.7;
      },
      break: (dx, dz, p) => {
        a.on = b.on = false;
        a.b.dirty = b.b.dirty = true;
        crash(R, 'marble', x, 0.9 * s, z, 22, dx, dz, p, { size: 0.7 });
      },
    },
  });
}
export function candelabrum(R, x, z, light = false) {
  const ry = R.rng() * 6,
    a = R.put('candelabrum', x, 0, z, { ry, h: 2.4 }),
    b = R.put('candles', x, 0, z, { ry, h: 2.4 });
  b.delay = a.delay;
  const fl = [0, 1, 2, 3].map((i) => {
    const ax = Math.cos((i * PI) / 2) * 0.6,
      az = Math.sin((i * PI) / 2) * 0.6;
    return R.fire(x + ax * Math.cos(ry) + az * Math.sin(ry), 2.0 + (i % 3) * 0.05, z - ax * Math.sin(ry) + az * Math.cos(ry), {
      size: 0.24,
      big: false,
      light: false,
    });
  });
  fl.push(R.fire(x, 2.26, z, { size: 0.26, big: false, light, k: 34, r: 11 }));
  R.collider({
    x,
    z,
    r: 0.5,
    hp: 1,
    prop: {
      kind: 'iron',
      hit: () => {
        a.sh = b.sh = 0.8;
      },
      break: (dx, dz, p) => {
        a.on = b.on = false;
        a.b.dirty = b.b.dirty = true;
        for (const f of fl) {
          f.h.k = 0;
          f.out = true;
        }
        crash(R, 'brass', x, 1.2, z, 10, dx, dz, p);
        const [X, Z] = W(R, x, z);
        R.G.fx?.sparks?.(X, 1.8, Z, { n: 30, dx, dz, power: p });
      },
    },
  });
}
export function candles(R, x, z, light = false) {
  R.put('candleFloor', x, 0, z, { ry: 0, h: 0.6, cast: false });
  R.fire(x, 0.42, z, { size: 0.24, big: false, light, k: 16, r: 8 });
  R.fire(x + 0.24, 0.28, z + 0.1, { size: 0.2, big: false, light: false });
  R.fire(x + 0.05, 0.32, z - 0.24, { size: 0.2, big: false, light: false });
}
export function rubbleLine(R, n) {
  const { rng } = R;
  for (let i = 0; i < n; i++) {
    const side = rng.int(3),
      u = rng.range(-12.4, 12.4),
      d = rng.range(12.1, 12.9) - (rng() < 0.25 ? 0.2 : 0);
    const [x, z] = side === 0 ? [u, -d] : side === 1 ? [-d, u] : [d, u];
    const it = R.put(rng.pick(['rubble', 'rubble', 'rubble', 'blockHalf', 'block', 'boulder']), x, -0.05, z, {
      ry: rng() * 6.3,
      s: rng.range(0.6, 1.15),
      h: 1.4,
      rx: rng.range(-0.15, 0.15),
    });
    (R.stones ||= []).push([it, side === 0 ? 'x' : 'z']);
  }
}
/** when everything has its place: a stone that lies in a table or a bed slides along its wall until it lies beside it */
export function stonesAside(R) {
  const size = { rubble: 0.85, boulder: 0.7, block: 0.65, blockHalf: 0.45 };
  for (const [it, along] of R.stones || []) {
    const r = size[it.b.key] * it.s,
      at = { x: it.x, z: it.z },
      inside = (c) =>
        c.r
          ? Math.hypot(at.x - c.x, at.z - c.z) < c.r + r - 0.1
          : c.hw && Math.hypot(Math.max(0, Math.abs(at.x - c.x) - c.hw), Math.max(0, Math.abs(at.z - c.z) - c.hd)) < r - 0.1;
    for (let i = 0; i < 40; i++) {
      at[along] = it[along] + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.25;
      if (Math.abs(at[along]) > 12.4 || R.colliders.some(inside)) continue;
      it[along] = at[along];
      break;
    }
  }
}
export function torch(R, side, u, y = 2.9) {
  const [x, z, ry] = side === 'n' ? [u, -12.85, 0] : side === 'w' ? [-12.85, u, PI / 2] : [12.85, u, -PI / 2];
  R.put('torch', x, y, z, { ry, h: 5 });
  const o = 0.72;
  R.fire(x + Math.sin(ry) * o, y + 0.62, z + Math.cos(ry) * o, { size: 1.0, k: 42, r: 13 });
}
export function fallenColumn(R, x, z, ry) {
  R.put('drum2', x, 0, z, { ry, h: 1.6 });
  const c = Math.cos(ry),
    s = Math.sin(ry);
  R.put('drum', x + s * 3.4, 0, z + c * 3.4, { ry: ry + 0.35, h: 1.6 });
  R.put('capitalFallen', x + s * 5.6, 0, z + c * 5.6, { ry: ry + 1, h: 1.6 });
  for (const [k, r] of [
    [-0.65, 0.78],
    [0.65, 0.78],
    [2.0, 0.6],
    [3.4, 0.8],
  ])
    R.collider({ x: x + s * k, z: z + c * k, r });
  R.collider({ x: x + s * 5.6, z: z + c * 5.6, r: 0.9 });
}

/** a hanging cloth that moves in the draught */
const clothGeo = (() => {
  let g;
  return () => {
    if (g) return g;
    g = new THREE.PlaneGeometry(2.2, 4.6, 10, 18);
    g.translate(0, -2.3, 0);
    return g;
  };
})();
export function banner(R, K, side, u, y, col = 'red') {
  const [x, z, ry] = side === 'n' ? [u, -12.55, 0] : side === 'w' ? [-12.55, u, PI / 2] : [12.55, u, -PI / 2];
  R.put('bannerPole', x, y, z, { ry, h: y + 1 });
  const m = mesh(clothGeo(), bannerMat(R.G, K, col));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  R.add(m, { delay: 0.5, h: y + 1 });
}
const bm = {};
/** (the warm-up wants it too) */
export function bannerMat(G, K, col) {
  if (bm[col]) return bm[col];
  const base = G.surface({
    name: 'banner' + col,
    set: 'cloth',
    scale: 1.1,
    space: 'object',
    side: THREE.DoubleSide,
    tint: col === 'red' ? 0xa3201a : 0x1f5a3e,
    uniforms: { uB: { value: 1 } },
    body: /* glsl */ `{ vec2 b = vec2( P.x / 1.1, - P.y / 4.6 ); float ed = max( abs( b.x ), 0.0 ); float trim = smoothstep( 0.80, 0.82, ed ) * ( 1.0 - smoothstep( 0.90, 0.92, ed ) ); vec2 c = vec2( P.x, P.y + 1.75 ); float r = length( c );
      float em = smoothstep( 0.74, 0.72, r ) * smoothstep( 0.64, 0.66, r ); em = max( em, smoothstep( 0.02, 0.0, abs( abs( c.x ) + abs( c.y ) - 0.42 ) - 0.03 ) ); em = max( em, step( max( abs( c.x ), abs( c.y ) ), 0.09 ) ); sCol = mix( sCol, vec3( 0.78, 0.56, 0.24 ), max( trim, em ) * 0.9 ); if ( - P.y > 4.05 + abs( P.x ) * 0.42 ) discard; }`,
  });
  const old = base.onBeforeCompile;
  base.onBeforeCompile = (sh, r) => {
    old(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float gTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    { float k = - position.y / 4.6; vec3 wp = ( modelMatrix * vec4( position, 1.0 ) ).xyz; float ph = wp.x * 0.7 + wp.z * 0.7; transformed.z += ( sin( gTime * 1.6 + k * 4.2 + ph ) * 0.13 + sin( gTime * 2.9 + k * 7.0 + position.x * 2.4 + ph * 2.0 ) * 0.05 ) * k + 0.06 + 0.05 * sin( position.x * 5.5 ) * ( 0.4 + 0.6 * k ); }`,
    );
  };
  base.customProgramCacheKey = () => 'banner';
  return (bm[col] = base);
}

// ================================================================== things made of several parts
/** a solid thing out of parts that shivers when hit and goes to pieces. items: results of R.put. Returns the collider (its id: what lies on top says on: id) */
export function solid(
  R,
  items,
  {
    x,
    z,
    r,
    hw,
    hd,
    hp = 2,
    kind = 'wood',
    deb = kind,
    n = 18,
    y = 0.8,
    size = 1,
    fires = [],
    stub = null,
    stump = stub ? 1.05 : 0,
    low = false,
    extra = null,
  },
) {
  return R.collider({
    x,
    z,
    ...(hw ? { hw, hd } : { r }),
    hp,
    low,
    stump,
    prop: {
      kind,
      hit: (dx, dz, p) => {
        for (const i of items) i.sh = Math.min(1, 0.4 + p * 0.12);
        crash(R, deb, x - dx * (r || Math.min(hw, hd)), y, z - dz * (r || Math.min(hw, hd)), 3, dx, dz, p * 0.6, { size: 0.7, r: 0.8 });
      },
      break: (dx, dz, p) => {
        for (const i of items) {
          i.on = false;
          i.b.dirty = true;
        }
        if (stub) {
          stub.on = true;
          stub.b.dirty = true;
        }
        for (const f of fires) {
          f.h.k = 0;
          f.out = true;
        }
        const m = hw && hw > 1.2 ? Math.round(hw) : hd && hd > 1.2 ? -Math.round(hd) : 0;
        if (m)
          for (let i = 0; i < Math.abs(m); i++) {
            const o = ((i + 0.5) / Math.abs(m)) * 2 - 1;
            crash(R, deb, x + (m > 0 ? o * hw : 0), y, z + (m < 0 ? o * hd : 0), Math.round(n / Math.abs(m)) + 4, dx, dz, p + 1, { size });
          }
        else crash(R, deb, x, y, z, n, dx, dz, p + 1, { size });
        extra?.(dx, dz, p);
      },
    },
  });
}
/** two part keys at the same place */
export const both = (R, keys, x, z, o = {}) => {
  const d = 0.35 + R.rng() * 0.4;
  return keys.map((k) => R.put(k, x, o.y || 0, z, { delay: d, h: 2, ...o }));
};

// real positions. Whoever knows them will know them
export const GAMES = [
  'r1bk3r/p2pBpNp/n4n2/1p1NP2P/6P1/3P4/P1P1K3/q5b1',
  '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5',
  '1r3kr1/pbpBBp1p/1b3P2/8/8/2P2q2/P4PPP/3R2K1',
  '7K/8/k1P5/7p/8/8/8/8',
  '8/8/1KP5/3r4/8/8/8/k7',
  '1K1k4/1P6/8/8/8/8/r7/2R5',
  'rn1q1bnr/ppp1kB1p/3p2p1/3NN3/4P3/8/PPPP1PPP/R1BbK2R',
  'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR',
  'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR',
];
/** a small board with a game on it. The pieces are loose: whoever breaks the table sends them flying */
export function game(R, x, y, z, { fen = R.rng.pick(GAMES), ry = 0, on = null, fallen = 0.08 } = {}) {
  const b = R.put('boardS', x, y + 0.022, z, { ry, h: 2, cast: false }),
    c = Math.cos(ry),
    s = Math.sin(ry);
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (ch > '0' && ch < '9') {
          f += +ch;
          continue;
        }
        const u = (f - 3.5) * 0.076,
          v = (r - 3.5) * 0.076,
          k = ch.toLowerCase();
        R.loose.add('m' + k, x + u * c + v * s, z - u * s + v * c, {
          y: y + 0.045,
          on,
          ry: ry + (ch === k ? Math.PI : 0),
          col: ch === k ? 0x1c1310 : 0xc79a5e,
          lie: R.rng() < fallen,
          delay: 0.55,
        });
        f++;
      }
    });
  return b;
}
/** a round marble table on an iron foot, or a square wooden one, with a game, a clock, cups, and loose chairs */
export function chessTable(
  R,
  x,
  z,
  { a = R.rng() * 6.28, round = true, chairs = 2, clock = R.rng() < 0.5, cups = 1, fen, board = true, papers = 1, gone = 0 } = {},
) {
  const { rng } = R;
  let items, y, c;
  if (round) {
    items = both(R, ['marbleTop', 'ironFoot'], x, z, { s: 1.12 });
    y = 1.04;
    c = solid(R, items, { x, z, r: 0.78, hp: 1, kind: 'marble', n: 16, y: 0.9 });
  } else {
    items = [R.put('desk', x, 0, z, { ry: a, h: 1.5 })];
    y = 0.935;
    const sw = Math.abs(Math.sin(a)) > 0.7;
    c = solid(R, items, { x, z, hw: sw ? 0.6 : 1.0, hd: sw ? 1.0 : 0.6, hp: 1, kind: 'wood', n: 18, y: 0.8 });
  }
  if (board) items.push(game(R, x, y, z, { ry: a, on: c.id, fen }));
  const p = (d, w) => [x + Math.cos(a) * d + Math.sin(a) * w, z - Math.sin(a) * d + Math.cos(a) * w];
  if (clock) {
    const [cx, cz] = p(round ? 0.52 : 0.7, 0);
    R.loose.add('clock', cx, cz, { y, on: c.id, ry: a - PI / 2, s: 0.62 });
  }
  for (let i = 0; i < cups; i++) {
    const [cx, cz] = p(round ? -0.48 : -0.68, 0.25 - i * 0.4);
    R.loose.add('cup', cx, cz, { y, on: c.id, s: 0.8 });
  }
  for (let i = 0; i < papers; i++) {
    const [cx, cz] = p(round ? -0.42 : -0.62, -0.3 + i * 0.5);
    R.loose.add('paper', cx, cz, { y: y + 0.01, on: c.id, ry: a + rng.range(-0.3, 0.3), s: 0.7 });
  }
  for (let i = 0; i < chairs; i++) {
    if (rng() < gone) continue;
    const b = a + (i ? PI : 0) + rng.range(-0.15, 0.15),
      d = (round ? 1.25 : 1.2) + rng() * 0.25,
      fall = R.level < 3 && rng() < 0.35;
    R.loose.add('chair', x + Math.sin(b) * d, z + Math.cos(b) * d, { ry: b + PI + rng.range(-0.3, 0.3), lie: fall });
  }
  return { c, y, items };
}

// ---------------------------------------------------------------- pictures: signs, boards, papers. Drawn on a canvas when the room is made
const FONT = "'Marcellus', 'Palatino', serif";
const glyphs = {};
export async function loadGlyphs() {
  const { FIG } = allIcons();
  await Promise.all(
    Object.entries(FIG).flatMap(([k, v]) =>
      [
        ['w', '#f4ead2', '#1a1410'],
        ['b', '#17110e', '#e8dcc0'],
        ['g', '#c9973f', '#1a1410'],
      ].map(async ([s, c, cut]) => {
        const i = new Image();
        i.src =
          'data:image/svg+xml;utf8,' +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="192" height="192" style="--cut:${cut}"><style>.f{fill:${c}}.l{fill:none;stroke:${c}}</style>${v}</svg>`,
          );
        try {
          await i.decode();
          glyphs[s + k] = i;
        } catch {
          /* a letter will do */
        }
      }),
    ),
  );
}
export const glyph = (x, k, side, px, py, s) => {
  const g = glyphs[side + k];
  if (g) x.drawImage(g, px - s / 2, py - s / 2, s, s);
  else {
    x.fillStyle = side === 'w' ? '#f4ead2' : '#17110e';
    x.font = `${s * 0.8}px ${FONT}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(k.toUpperCase(), px, py);
  }
};
/** a copy that keeps the same program (three forgets the defines) */
export const twin = (m) => {
  const c = m.clone();
  c.defines = { ...m.defines };
  return c;
};
/** w h in metres, px pixels per metre. glow > 0: it shines by itself */
export function picture(
  R,
  K,
  {
    round = false,
    x = 0,
    y = 0,
    z = 0,
    ry = 0,
    rx = 0,
    rz = 0,
    w = 1,
    h = 1,
    px = 256,
    draw,
    glow = 0,
    delay = 0.5,
    rise = null,
    rough = null,
  },
) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = twin(glow ? K.mats.screen : K.mats.print);
  if (glow) {
    m.emissiveMap = t;
    m.emissiveIntensity = glow;
    if (rough != null) m.roughness = rough;
  } else {
    m.map = t;
    m.roughness = rough ?? 0.6;
  }
  const o = mesh(round ? new THREE.CircleGeometry(w / 2, 56) : new THREE.PlaneGeometry(w, h), m, { cast: false });
  o.userData.own = true;
  o.userData.ownMat = true;
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz, 'YXZ');
  R.add(o, { delay, h: rise ?? y + h });
  return {
    mesh: o,
    ctx: g,
    tex: t,
    redraw(f) {
      f(g, c.width, c.height);
      t.needsUpdate = true;
    },
  };
}
export { FONT };

// ---------------------------------------------------------------- the chess set itself, as furniture: unit height, foot at 0. R.put('st_n', x, y, z, { s: 3, mat: 'pine' })
const stat = {};
let coming = null;
export const loadStatues = () => (coming ||= load());
async function load() {
  const { loadModel } = await import('../actors/format.js');
  const low = Promise.all([loadLow(), loadSculptures()]);
  await Promise.all(
    Object.entries({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }).map(async ([k, name]) => {
      try {
        const g = (await loadModel('st_' + name)).geometry,
          p = g.attributes.position,
          n = g.attributes.normal,
          N = p.count,
          P = new Float32Array(N * 3),
          Q = new Float32Array(N * 3);
        let lo = 1e9,
          hi = -1e9;
        for (let i = 0; i < N; i++) {
          const y = p.getY(i);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        const f = 1 / (hi - lo);
        for (let i = 0; i < N; i++) {
          P[3 * i] = p.getX(i) * f;
          P[3 * i + 1] = (p.getY(i) - lo) * f;
          P[3 * i + 2] = p.getZ(i) * f;
          Q[3 * i] = n.getX(i);
          Q[3 * i + 1] = n.getY(i);
          Q[3 * i + 2] = n.getZ(i);
        }
        const o = new THREE.BufferGeometry();
        o.setAttribute('position', new THREE.BufferAttribute(P, 3));
        o.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
        o.setIndex(g.index.clone());
        stat[k] = o;
      } catch (e) {
        console.warn('statue:', e.message);
      }
    }),
  );
  await low;
}
export const statue = (k) => {
  if (stat[k]) return stat[k];
  const g = at(rbox(0.4, 1, 0.4, 0.05), 0, 0.5, 0);
  g.userData.standIn = true;
  return g;
};
/** the same with a fifth of the triangles, for places where many stand (assets/world/low.bin, notes/tools/lowstatues.mjs) */
const stlo = {};
async function loadLow() {
  try {
    const b = await (await fetch(new URL('../../assets/world/low.bin', import.meta.url))).arrayBuffer(),
      jl = new DataView(b).getUint32(0, true),
      h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, jl))),
      o = 4 + jl;
    for (const k in h) {
      const {
          nv,
          ni,
          o: [a, c, d],
        } = h[k],
        p = new Int16Array(b, o + a, nv * 3),
        n = new Int8Array(b, o + c, nv * 4),
        P = new Float32Array(nv * 3),
        Q = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++)
        for (let q = 0; q < 3; q++) {
          P[3 * i + q] = p[3 * i + q] / 32767;
          Q[3 * i + q] = n[4 * i + q] / 127;
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + d, ni), 1));
      stlo[k] = g;
    }
  } catch (e) {
    console.warn('low:', e.message);
  }
}
export const statueLow = (k) => stlo[k] || statue(k);
/** leaves all over a surface: the thing itself and n leaves of about the given length (m). bare: only the leaves */
export function leafy(g, n = 1500, leaf = 0.075, seed = 5, bare = false) {
  const src = g.index ? g.toNonIndexed() : g,
    p = src.attributes.position,
    N = p.count / 3,
    r = (() => {
      let a = seed;
      return () => (a = (a * 48271 + 11) % 2147483647) / 2147483647;
    })(),
    A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    C = new THREE.Vector3(),
    nn = new THREE.Vector3(),
    area = new Float32Array(N);
  let sum = 0;
  for (let i = 0; i < N; i++) {
    A.fromBufferAttribute(p, i * 3);
    B.fromBufferAttribute(p, i * 3 + 1);
    C.fromBufferAttribute(p, i * 3 + 2);
    sum += B.sub(A).cross(C.sub(A)).length();
    area[i] = sum;
  }
  const pos = [],
    nor = [],
    q = new THREE.Vector3(),
    t = new THREE.Vector3(),
    b = new THREE.Vector3(),
    E = new THREE.Vector3(),
    F = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const u = r() * sum;
    let lo = 0,
      hi = N - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (area[m] < u) lo = m + 1;
      else hi = m;
    }
    A.fromBufferAttribute(p, lo * 3);
    B.fromBufferAttribute(p, lo * 3 + 1);
    C.fromBufferAttribute(p, lo * 3 + 2);
    let a1 = r(),
      a2 = r();
    if (a1 + a2 > 1) {
      a1 = 1 - a1;
      a2 = 1 - a2;
    }
    E.copy(B).sub(A);
    F.copy(C).sub(A);
    q.copy(A).addScaledVector(E, a1).addScaledVector(F, a2);
    nn.copy(E).cross(F).normalize();
    if (!(nn.lengthSq() > 0.5)) continue;
    t.set(r() - 0.5, r() - 0.5, r() - 0.5)
      .cross(nn)
      .normalize();
    b.copy(nn)
      .multiplyScalar(0.45 + r() * 0.5)
      .add(t)
      .normalize();
    const l = leaf * (0.6 + r() * 0.7),
      w = l * 0.34,
      s = A.copy(b).cross(nn).normalize();
    if (!(s.lengthSq() > 0.5)) continue;
    const tip = [q.x + b.x * l, q.y + b.y * l, q.z + b.z * l],
      mid = (k2) => [q.x + b.x * l * 0.45 + s.x * w * k2, q.y + b.y * l * 0.45 + s.y * w * k2, q.z + b.z * l * 0.45 + s.z * w * k2],
      e = (r() - 0.5) * 0.9,
      nx = nn.x + s.x * e,
      ny = nn.y + 0.35 + s.y * e,
      nz = nn.z + s.z * e,
      ln = Math.hypot(nx, ny, nz) || 1;
    for (const v of [[q.x, q.y, q.z], mid(1), tip, [q.x, q.y, q.z], tip, mid(-1)]) {
      pos.push(...v);
      nor.push(nx / ln, ny / ln, nz / ln);
    }
  }
  const o = new THREE.BufferGeometry(),
    k = bare ? 0 : p.array.length,
    P = new Float32Array(k + pos.length),
    Q = new Float32Array(P.length);
  if (!bare) {
    P.set(p.array);
    Q.set(src.attributes.normal.array);
  }
  P.set(pos, k);
  Q.set(nor, k);
  o.setAttribute('position', new THREE.BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
  return o;
}
/** a bush cut into the shape of a piece */
export const bush = (k, n = 1500, leaf = 0.075, seed = 5) => leafy(statueLow(k).clone(), n, leaf, seed);
