// The events of a fight, drawn. Coordinates of the fight are metres from the middle of the room; everything here is world metres.
// Rules: danger is crimson, ours is gold, teal only for the perfect moment (dodge, brilliant). A blow is small and hard. Nothing covers the two who fight.
import * as THREE from 'three';
import { SCORCH, LIGHT, TILE, SPLIT } from './decals.js';
import { EMBER, SMOKE } from './particles.js';
import { C } from './fx.js';
import { at, merge, rbox, rough } from '../world/geo.js';
import { createChains } from './chain.js';
import { statueLow } from '../world/blocks.js';
import { AIR } from './trails.js';
import { createDark } from './dark.js';
import { FAMILY } from '../actors/bands.js';
import { byId } from '../run/powers.js';

const R = Math.random,
  rr = (a, b) => a + (b - a) * R(),
  TAU = Math.PI * 2,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const OURS = [2.3, 1.42, 0.46],
  THEIRS = [2.6, 0.34, 0.16];
const LICK = [
    [-0.7, 0.16, 0.85, 0.52],
    [0.6, 0.46, 0.75, 0.44],
  ],
  LICKS = [
    [-0.55, 0.04, 0.98, 1.15],
    [0.75, 0.22, 0.95, 0.95],
    [0.05, 0.48, 0.82, 0.75],
  ]; // where he burns: hem, hip, breast [angle to the camera, height, how far out, size]. Small, on his surface: one still sees him

let SG = null;
const stoneGeo = () => SG || (SG = at(rough(rbox(0.62, 1.5, 0.42, 0.06, 3), 0.05, 2.4, 3), 0, 0.75, 0));
let WG = null;
const wallGeo = () =>
  WG ||
  (WG = merge(
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2,
        h = 0.5 + 0.3 * Math.abs(Math.sin(i * 2.7));
      return at(
        rough(rbox(0.54, h, 0.24, 0.05, 2), 0.035, 3, i + 1),
        Math.cos(a) * 1.16,
        h / 2,
        Math.sin(a) * 1.16,
        0.05 * Math.sin(i * 5),
        Math.PI / 2 - a + 0.13 * Math.sin(i * 3),
        0.05 * Math.sin(i * 7),
      );
    }),
  ));
// a piece of a battlement: a low wall with merlons
let BG = null;
const battlement = () =>
  BG ||
  (BG = merge([
    at(rough(rbox(4.6, 1.05, 0.86, 0.07, 3), 0.045, 1.6, 7), 0, 0.52, 0),
    at(rough(rbox(4.76, 0.2, 1.06, 0.05, 2), 0.03, 2.2, 3), 0, 1.12, 0),
    at(rough(rbox(4.8, 0.3, 1.1, 0.06, 2), 0.04, 2, 5), 0, 0.12, 0),
    ...[-1.86, -0.62, 0.62, 1.86].map((x, i) =>
      at(rough(rbox(0.72, 0.62 - 0.12 * (i % 3 === 1), 0.8, 0.06, 2), 0.04, 2.4, i + 11), x, 1.46, 0),
    ),
  ]));
let HG = null;
const headGeo = () => HG || (HG = rough(new THREE.SphereGeometry(0.46, 20, 14), 0.03, 3, 5));
let SM = null,
  PM = null,
  KM = null;
const blackMarble = (G) =>
  KM || (KM = G.surface ? G.surface({ name: 'pawnMarble', set: 'marbleDark', scale: 0.92, bump: 0.35, space: 'object' }) : G.mat.carvedObj);
const stoneOf = (G) =>
    SM ||
    (SM = G.surface
      ? G.surface({ name: 'battlement', set: 'blocks', scale: 3.1, bump: 1, space: 'object', tint: 0xb9bcc4 })
      : G.mat.carvedObj),
  paleOf = (G) =>
    PM ||
    (PM = G.surface
      ? G.surface({ name: 'pale', set: 'carved', scale: 1.6, bump: 0.8, space: 'object', tint: 0xffe9c4, color: 0xffffff })
      : G.mat.carvedObj);
// the family you have collected most of colours your blows: one card tints them, three of a kind make the whole blow of it
const SAME = { special: 'line', army: 'pawn', strike: 'combo' },
  STAND = [1.7, 3.6, 10];
function airOf(powers) {
  const n = {};
  let best = null;
  for (const id of powers || []) {
    const T = byId[id]?.tags || [],
      t = FAMILY.find(([q]) => T.includes(q))?.[0],
      f = SAME[t] || t;
    if (!AIR[f]) continue;
    n[f] = (n[f] || 0) + 1;
    if (!best || n[f] > n[best]) best = f;
  }
  if (!best) return null;
  const [c, f] = AIR[best],
    i = Math.min(3, n[best]),
    k = [0, 0.62, 0.85, 1][i];
  return { tag: best, n: n[best], col: C.gold.map((g, j) => g + (c[j] - g) * k), look: { f, n: [0, 0.5, 0.8, 1][i] } };
}
// blows without a blade: a shot, a kick, a foot. The barrel only jumps, and its way through the air is nobody's business
const BARE = { bolt: 1, blast: 1, step: 1, stomp: 1, quake: 1, castle: 1, kick: 1, brilliant: 1 }; // in the brilliant moves the lines themselves are the picture
export function bindFight(G, fx, o) {
  const at = o.origin || { x: 0, z: 0 },
    X = at.x,
    Z = at.z,
    U = G.view.U,
    swings = new Map(),
    dots = new Map(),
    walls = new Map(),
    battle = new Map(),
    blades = new Map(),
    after = [],
    tiles = new Map(),
    helpers = new Map();
  let S = null,
    view = null,
    cloud = false,
    cloudT = 0,
    tick = 0;
  const wood = (e) => (e?.side === 'w' ? 'boxwood' : 'ebony'),
    colOf = (s) => (s === 'w' ? C.gold : C.crimson);
  const V = new THREE.Vector3();
  const later = (t, f) => after.push({ t, f });
  let air;
  const airBy = (e) => (e?.role !== 'hero' ? null : air !== undefined ? air : (air = airOf(S?.o?.hero?.powers))),
    colBy = (e, side) => airBy(e)?.col || colOf(side || e?.side);
  const sock = (e, n) => {
    const a = view?.of?.(e),
      s = a?.sockets?.[n];
    if (s) {
      s.getWorldPosition(V);
      return V;
    }
    return V.set(X + (e.rx ?? e.x), (e.y || 0) + (e.height || 2) * 0.6, Z + (e.rz ?? e.z));
  };
  const beam = (pts, w, side, p, y = 1.25, col = colOf(side)) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i],
        b = pts[i + 1],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      fx.S.add({
        a: [X + a[0], y, Z + a[1]],
        b: [X + b[0], y, Z + b[1]],
        w: 0.34 + w * 0.36 + p * 0.09,
        col,
        k: 0.7 + p * 0.2,
        kind: 2,
        life: 0.15 + p * 0.045,
      });
      const n = Math.min(14, 2 + Math.round(L * 0.7));
      for (let k = 0; k <= n; k++) {
        const q = k / n,
          x = X + a[0] + (b[0] - a[0]) * q,
          z = Z + a[1] + (b[1] - a[1]) * q;
        if (k % 2 === 0) fx.light(x, z, 1.3 + w * 0.45, col, 0.26, 0.16);
        fx.embers(x, y, z, { n: 1, r: 0.2, col, up: 0.5, life: 0.8, size: 0.06 });
      }
      if (i > 0) {
        fx.sparks(X + a[0], y, Z + a[1], { n: 14, power: 2, col });
        fx.flare(X + a[0], y, Z + a[1], 0.7, col);
      }
    }
    const e = pts[pts.length - 1];
    fx.sparks(X + e[0], y, Z + e[1], { n: 8 + p * 5, power: p, col });
    fx.flare(X + e[0], y, Z + e[1], 0.5 + p * 0.2, col);
    fx.flash(X + e[0], 2.4, Z + e[1], col, 14 * p, 0.14, 11);
  };
  // our (or their) piece from outside the room becomes visible at its edge, waits, strikes. When the fight is over nobody needs it any more: it goes at once, in the time of the clock on the wall (in slow motion it stood in front of the lens for two seconds, S3)
  const helper = (v) => {
    let there = 1.3;
    const own = (step) => (g, t, dt) => {
      if (S?.over && (there -= G.time.rdt * 3.2) <= 0) return false;
      const on = step(g, t, dt);
      g.a *= Math.min(1, there);
      return on;
    };
    const c = v.side === 'w' ? OURS : THEIRS,
      h = { n: 4.6, b: 5.6, r: 5.2, q: 6.4, k: 7 }[v.kind] || 5;
    if (v.shape === 'drop') {
      // a knight jumps in from its own square
      const x0 = X - v.dx * 17,
        z0 = Z - v.dz * 17,
        g = fx.H.add('n', {
          x: x0,
          y: 0,
          z: z0,
          h,
          col: c,
          fill: 0.35,
          ry: Math.atan2(-v.dx, -v.dz) + Math.PI,
          a: 0,
          step: own((g, t, dt) => {
            const k = clamp(t / v.time),
              T = g.T;
            const tx = X + (T ? T.px : v.x),
              tz = Z + (T ? T.pz : v.z),
              e = k * k * (3 - 2 * k);
            if (g.land == null) {
              g.x = x0 + (tx - x0) * e;
              g.z = z0 + (tz - z0) * e;
              g.y = Math.sin(Math.PI * Math.pow(k, 1.25)) * 9;
              g.a = clamp(t * 5) * 0.85;
              g.rx = -0.35 * Math.cos(Math.PI * k);
              if (k >= 1) {
                g.land = t;
                g.y = 0;
                g.rx = 0;
              }
            } else {
              const q = t - g.land;
              g.a = 0.85 * clamp(1.4 - q / 0.36);
              g.out = clamp(q / 0.42);
              if (q > 0.06 && (g.e = (g.e || 0) - dt) <= 0) {
                g.e = 0.03;
                fx.embers(g.x + rr(-0.9, 0.9), 0.5 + g.out * h * 0.8, g.z + rr(-0.9, 0.9), {
                  n: 1,
                  r: 0.3,
                  col: c,
                  up: 1.6,
                  life: 0.8,
                  size: 0.07,
                });
              }
            }
            return g.land == null || t - g.land < 0.5;
          }),
        });
      if (g && S) g.T = S.teles?.[S.teles.length - 1];
      return;
    }
    if (v.shape !== 'line') return;
    const a = v.pts[0],
      b = v.pts[1],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      ux = (b[0] - a[0]) / L,
      uz = (b[1] - a[1]) / L,
      runs = v.kind === 'r' || v.kind === 'q',
      bx = X + a[0] - ux * 0.6,
      bz = Z + a[1] - uz * 0.6;
    const g = fx.H.add(v.kind, {
      x: bx,
      z: bz,
      h,
      col: c,
      fill: runs ? 0.3 : 1,
      ry: Math.atan2(-ux, -uz),
      step: own((g, t, dt) => {
        if (g.bye) {
          g.a -= dt * 2;
          g.out += dt * 2.6;
          return g.a > 0.02 && g.out < 1;
        }
        if (g.go == null) {
          const k = clamp(t / 0.3);
          g.a = k * 0.8;
          g.cut = clamp(t / 0.34);
          g.x = bx - ux * 1.2 * clamp(t / v.time);
          g.z = bz - uz * 1.2 * clamp(t / v.time);
          return t < v.time + 1.5;
        }
        g.go += dt;
        if (!runs) {
          g.a = 0.8 * clamp(1 - g.go / 0.4);
          return g.go < 0.4;
        }
        const k = clamp(g.go / 0.17);
        g.x = bx + ux * (L + 1) * k;
        g.z = bz + uz * (L + 1) * k;
        g.rx = 0;
        g.a = 0.9 * clamp(1.3 - (g.go - 0.17) / 0.28);
        g.cut = 1;
        g.out = clamp((g.go - 0.17) / 0.34);
        g.d = (g.d || 0) - dt;
        if (k < 1 && g.d <= 0) {
          g.d = 0.02;
          fx.dust(g.x, 0.2, g.z, { n: 3, r: 1.6, a: 0.3 });
        }
        return g.go < 0.55;
      }),
    });
    if (g) {
      helpers.set(v.key || v.side + v.kind, g);
      if (!v.key) fx.dustRing(bx, bz, 1.5, { n: 12, a: 0.25 });
    }
  };
  // a ring of broken stones that goes with you. Whoever hits it first, hits stone
  // your wall lies in the floor: it stands up once, so that you know it, and then it is a ring of stones that goes with you. When the blow comes it shoots up, takes it, and bursts (S3)
  const wall = (e, v) => {
    const old = walls.get(e.id);
    if (v.up && !old && e.side === 'w') {
      const m = new THREE.Mesh(wallGeo(), paleOf(G));
      m.castShadow = m.receiveShadow = true;
      m.position.set(X + e.x, 0, Z + e.z);
      m.scale.y = 0.01;
      G.view.scene.add(m);
      walls.set(e.id, { e, t: 0, hit: -1, m });
    }
    if (old && v.broken) {
      old.hit = 0;
      old.last = !v.up;
      fx.dustRing(X + e.x, Z + e.z, 1.5, { n: 12, a: 0.3 });
      return;
    }
    if (!v.up && old) {
      old.m.removeFromParent();
      walls.delete(e.id);
    }
    if (v.broken || (!v.up && old && !v.quiet)) crumble(X + e.x, Z + e.z);
  };
  const crumble = (x, z) => {
    fx.B.burst('stone', x, 1, z, { n: 22, power: 2.8, up: 1.1, spread: 1.0, size: 1.2 });
    fx.dustRing(x, z, 2.0, { n: 18, a: 0.36 });
    fx.ring(x, z, 2.6, C.ivory, 0.35, 0.5);
    G.view.shockwave(x, 1, z, 3.2, 0.35, 0.5);
  };
  // a wall of five stones in front of him, a halo over him, a clock at your feet
  const heads = [],
    glints = [],
    chains = createChains(G, fx, (e) => body(e));
  const guards = new Map(),
    runs = new Map(),
    GREEN = [1.3, 6.4, 3.4];
  let zug = null,
    rank = null,
    home = null,
    deal = null;
  const carrier = (e, dt) => {
    let g = guards.get(e.id);
    if (!g && !(e.wall01 > 0) && !e.halo) return;
    if (!g) guards.set(e.id, (g = { n: 0, stones: null, halo: null }));
    const b = body(e),
      yaw = e.ryaw ?? e.yaw,
      n = e.dead ? 0 : Math.ceil((e.wall01 || 0) * 5);
    if (n && !g.stones) {
      g.stones = [0, 1, 2, 3, 4].map((i) => {
        const m = new THREE.Mesh(stoneGeo(), G.mat.carvedObj);
        m.castShadow = m.receiveShadow = true;
        m.userData.a = (i - 2) * 0.42;
        m.scale.setScalar(0.9 + 0.12 * Math.sin(i * 5.3));
        G.view.scene.add(m);
        return m;
      });
    }
    if (g.stones)
      g.stones.forEach((m, i) => {
        const k = [2, 1, 3, 0, 4].indexOf(i),
          on = k < n,
          a = yaw + m.userData.a,
          r = b.r + 0.85;
        if (m.visible && !on && g.n) fx.B.burst('stone', m.position.x, 0.8, m.position.z, { n: 12, power: 2.2, size: 1.2 });
        m.visible = on;
        m.position.set(b.x - Math.sin(a) * r, b.y + 0.02 * Math.sin(k), b.z - Math.cos(a) * r);
        m.rotation.y = a + 0.1 * Math.sin(i * 9);
      });
    g.n = n;
    if (e.halo && !g.halo)
      g.halo = fx.H.add('halo', {
        h: 1,
        col: THEIRS,
        step: (q, t) => {
          const c = body(e);
          q.x = c.x;
          q.y = c.y + c.h * 1.12 + 0.05 * Math.sin(t * 2.2);
          q.z = c.z;
          q.ry = t;
          q.rx = 0.12;
          q.a = 1.0 * clamp(t * 2);
          return e.halo && !e.dead;
        },
      });
    if (!e.halo) g.halo = null;
  };
  // the triangle: a small king waits on every corner, a thread of light between them. It shuts on whoever stands inside
  const tri = { c: new Map(), line: null };
  const corner = (v) => {
    const ids = new Set(v.pts.map((p) => p.id));
    for (const [id, c] of tri.c)
      if (!ids.has(id)) {
        c.off = true;
        fx.D.kill(c.l);
        tri.c.delete(id);
      }
    for (const p of v.pts)
      if (!tri.c.has(p.id)) {
        const x = X + p.x,
          z = Z + p.z,
          c = { off: false, l: fx.D.add(LIGHT, x, z, 1.5, { life: 1e6, col: dim(C.gold, 0.05), a: 1 }) };
        tri.c.set(p.id, c);
        fx.H.add('k', {
          x,
          z,
          h: 1.3,
          col: OURS,
          step: (g, t, dt) => {
            if (c.off) g.o = (g.o ?? 1) - dt * 6;
            const k = clamp(t * 7);
            g.a = 1.15 * k * (g.o ?? 1);
            g.y = 0.5 * (1 - k) * (1 - k) + (c.up ? (1 - (g.o ?? 1)) * 1.6 : 0);
            g.ry = 0.6 * Math.sin(t * 1.3 + x);
            return (g.o ?? 1) > 0;
          },
        });
        fx.ring(x, z, 1.2, C.gold, 0.3, 0.35);
        fx.motes(x, 0.1, z, { n: 7, r: 0.4, col: C.gold, up: 1.4, life: 0.8 });
      }
    tri.line?.end(false);
    const P = v.pts.map((p) => [p.x, p.z]);
    tri.line =
      P.length === 2
        ? fx.T.add({ shape: 'path', pts: P, w: 0.1, side: 'w' }, X, Z)
        : P.length === 3
          ? fx.T.add({ shape: 'tri', pts: P, side: 'w' }, X, Z)
          : null;
  };
  const shut = (v) => {
    for (const c of tri.c.values()) {
      c.off = c.up = true;
      fx.D.kill(c.l);
    }
    tri.c.clear();
    tri.line?.end(true);
    tri.line = null;
    const P = v.pts,
      mx = X + (P[0][0] + P[1][0] + P[2][0]) / 3,
      mz = Z + (P[0][1] + P[1][1] + P[2][1]) / 3;
    for (let i = 0; i < 3; i++) {
      const a = P[i],
        b = P[(i + 1) % 3];
      fx.S.add({ a: [X + a[0], 0.3, Z + a[1]], b: [X + b[0], 0.3, Z + b[1]], w: 0.42, col: C.gold, k: 0.62, kind: 2, life: 0.26 });
      fx.S.add({ a: [X + a[0], 0.2, Z + a[1]], b: [X + a[0], 2.6, Z + a[1]], w: 0.4, col: C.gold, k: 0.4, kind: 2, life: 0.3 });
      fx.sparks(X + a[0], 0.6, Z + a[1], { n: 10, power: 2, col: C.gold });
    }
    fx.flash(mx, 2.6, mz, C.gold, 46, 0.35, 13);
    fx.motes(mx, 0.2, mz, { n: 26, r: 1.6, col: C.gold, up: 2.6, life: 1.0 });
  };
  // what the rope is for: stand beside it, and a dashed line shows where it would come down
  let hintC = null,
    hintT = null;
  const hint = (h) => {
    let c = null,
      bd = 2.5;
    if (!S.over && !S.blind && !h.dead)
      for (const q of S.cols)
        if (q.trap && !q.gone) {
          const d = Math.hypot(Math.max(0, Math.abs(q.x - h.x) - (q.r || q.hw)), Math.max(0, Math.abs(q.z - h.z) - (q.r || q.hd)));
          if (d < bd) {
            bd = d;
            c = q;
          }
        }
    if (c !== hintC) {
      hintT?.end(false);
      hintT = null;
      hintC = c;
      if (c) {
        const Q = S.trapZone(c, c.x - h.x, c.z - h.z);
        hintT = fx.T.add(
          Q.L
            ? { shape: 'lane', side: 'n', x: c.x, z: c.z, yaw: Q.yaw, len: Q.L, w: Q.w }
            : { shape: 'circle', side: 'n', x: Q.x, z: Q.z, r: Q.r },
          X,
          Z,
        );
        hintT.set({ dir: 2 });
      }
    } else if (c && c.trap.topple) hintT.set({ yaw: S.trapZone(c, c.x - h.x, c.z - h.z).yaw });
  };
  // a whole row of pawns runs through the room
  const storm = (v) => {
    for (let i = 0; i < 8; i++) {
      const x = X - 10.5 + i * 3 + rr(-0.25, 0.25),
        o2 = rr(-0.35, 0.35),
        ph = R() * 6;
      let d = 0;
      fx.H.add('p', {
        x,
        z: Z + v.z0,
        h: 2.7 + rr(-0.15, 0.2),
        col: OURS,
        step: (g, t, dt) => {
          const k = t / v.time;
          g.z = Z + v.z0 + (v.z1 - v.z0) * k + o2;
          g.y = 0.42 * Math.abs(Math.sin(t * 13 + ph));
          g.rx = -0.13;
          g.rz = 0.09 * Math.sin(t * 13 + ph);
          g.a = 1.05 * clamp((12.8 - Math.abs(g.z - Z)) * 0.8);
          if ((d -= dt) <= 0) {
            d = 0.07;
            const pz = g.z + 0.4;
            if (Math.abs(pz - Z) < 11.8) {
              fx.dust(x, 0.12, pz, { n: 2, r: 0.8, a: 0.26, dz: 1 });
              fx.light(x, pz, 1.7, C.gold, 0.26, 0.22);
            }
          }
          return k < 1;
        },
      });
    }
  };
  // blows that go four or eight ways at once, from where he stands to the walls: a bishop's volley, a rook's guns, a queen's star
  const rays = (e, m) => {
    const q = m.hit,
      star = q.shape === 'star',
      guns = m.kind === 'blast',
      n = star ? 8 : 4,
      c = colOf(e.side),
      x0 = X + e.x,
      z0 = Z + e.z;
    for (let i = 0; i < n; i++) {
      const a = e.yaw + (q.diag ? TAU / 8 : 0) + (i * TAU) / n,
        dx = -Math.sin(a),
        dz = -Math.cos(a),
        L = Math.min(
          Math.abs(dx) > 1e-3 ? (Math.sign(dx) * 11.9 - e.x) / dx : 99,
          Math.abs(dz) > 1e-3 ? (Math.sign(dz) * 11.9 - e.z) / dz : 99,
        ),
        x1 = x0 + dx * L,
        z1 = z0 + dz * L;
      if (L < 1) continue;
      if (guns) {
        // the crown of a rook: four muzzles, four balls, and what they do to the walls
        const h = (e.height || 3) * 0.9,
          mx = x0 + dx * 1.2,
          mz = z0 + dz * 1.2;
        fx.S.add({ a: [mx, h, mz], b: [x1, 0.9, z1], w: 2.1, col: C.ember, k: 1.35, kind: 2, life: 0.27 });
        fx.flare(mx, h, mz, 1.9, C.hot, 0.13);
        fx.sparks(mx, h, mz, { n: 16, dx, dz, power: 3.2, up: 0.4, col: C.hot });
        fx.smoke(mx + dx * 0.6, h - 0.2, mz + dz * 0.6, { n: 7, r: 0.9, a: 0.55, life: 2.0, up: 0.6 });
        fx.embers(mx + dx * 1.4, h - 0.5, mz + dz * 1.4, { n: 8, r: 0.8, up: 0.8, life: 1.1 });
        for (let k = 1.8; k < L; k += 1.5) {
          fx.dust(x0 + dx * k, 0.15, z0 + dz * k, { n: 2, r: 1.1, dx, dz, a: 0.36 });
          fx.light(x0 + dx * k, z0 + dz * k, 2.2, C.ember, 0.34, 0.2);
        }
        fx.B.burst('stone', x1, 1.0, z1, { n: 10, dx: -dx, dz: -dz, power: 2.4, up: 1.3, size: 1.2 });
        fx.dust(x1, 0.9, z1, { n: 8, r: 1.3, dx: -dx, dz: -dz, a: 0.42 });
        fx.flare(x1, 0.9, z1, 1.1, C.ember, 0.12);
        fx.sparks(x1, 0.9, z1, { n: 14, dx: -dx, dz: -dz, power: 2.6, col: C.ember });
        o.room?.wall?.(e.x + dx * L, e.z + dz * L, 3);
      } else if (star) {
        fx.S.add({ a: [x0 + dx * 0.8, 1.6, z0 + dz * 0.8], b: [x1, 1.1, z1], w: 0.62, col: c, k: 1.05, kind: 2, life: 0.19 });
        fx.sparks(x1, 1.1, z1, { n: 9, dx: -dx, dz: -dz, power: 2, col: c });
        fx.flare(x1, 1.1, z1, 0.55, c);
        fx.light(x0 + dx * L * 0.5, z0 + dz * L * 0.5, 1.9, c, 0.3, 0.16);
      } else
        beam(
          [
            [e.x + dx * 0.7, e.z + dz * 0.7],
            [e.x + dx * L, e.z + dz * L],
          ],
          q.w,
          e.side,
          m.pow,
          1.35,
        );
    }
    if (guns) {
      fx.flash(x0, 3.4, z0, C.ember, 85, 0.2, 18);
      G.view.shockwave(x0, 1.4, z0, 8, 0.45, 0.8);
      fx.dustRing(x0, z0, 2.6, { n: 18, a: 0.36 });
    } else fx.flash(x0, 2.6, z0, c, 40, 0.16, 13);
  };
  const body = (e) => ({ x: X + (e.rx ?? e.x), y: e.ry || e.y || 0, z: Z + (e.rz ?? e.z), h: e.height || 2, r: e.r || 0.5 });

  const out = () => {
    rank?.end(false);
    rank = null;
    for (const r of runs.values()) r.end(false);
    runs.clear();
  }; // it is decided: the row that waits for a pawn goes out, and nobody runs for one any more
  const shake = (v) => {
    const r = o.room;
    if (!r?.blast) return;
    const x = v.x ?? v.ent?.x ?? 0,
      z = v.z ?? v.ent?.z ?? 0;
    if (v.t === 'hit' && v.power >= 3) r.blast(x, z, 0.9 + v.power * 0.45, 0.35 + v.power * 0.16, v.dx, v.dz);
    else if (v.t === 'land') r.blast(x, z, (v.r || 2.4) + 0.8, 0.5 + v.power * 0.22, 0, 0);
    else if (v.t === 'burst') r.blast(x, z, v.r * 1.2, 1.5, 0, 0);
    else if (v.t === 'death') r.blast(x, z, 3.4, 1.2, v.dx, v.dz);
    else if (v.t === 'shell') r.blast(x, z, 4.5, 1.6, 0, 0);
  };

  let note = null; // the move he writes on the floor when he has won: no furniture may stand before it
  // what S3's giants do by themselves (world metres)
  const off = G.bus?.on('actor', (v) => {
    if (v.t === 'note') {
      note = { x: v.x, z: v.z, k: 0 };
      return;
    }
    if (v.t === 'kingDown') {
      // he lies where he fell: a line of dust and broken stone, the whole hall jumps
      const n = 9,
        L = v.len || 9;
      for (let i = 0; i <= n; i++) {
        const q = i / n,
          x = v.x + v.dx * L * q,
          z = v.z + v.dz * L * q;
        later(0.02 * i, () => {
          fx.dustRing(x, z, 1.8 + q, { n: 12, a: 0.4 });
          fx.crack(x, z, 1.7, { a: 1 });
          if (i % 2) fx.B.burst('stone', x, 0.3, z, { n: 10, power: 2.4, up: 1.4, spread: 1.2, size: 1.3 });
        });
      }
      const mx = v.x + v.dx * L * 0.5,
        mz = v.z + v.dz * L * 0.5;
      G.view.shockwave(mx, 0.6, mz, 16, 0.8, 0.8);
      fx.flash(mx, 5, mz, C.gold, 70, 0.6, 26);
      G.cam?.shake?.(1.4);
      G.input?.rumble?.(1, 1, 700);
      o.room?.blast?.(mx - X, mz - Z, 9, 1.2, v.dx, v.dz);
    } else if (v.t === 'throneBreaks') {
      fx.dustRing(v.x, v.z, 4.5, { n: 40, a: 0.42 });
      fx.B.burst('stone', v.x, 2, v.z, { n: 26, power: 3, up: 1.6, spread: 2, size: 1.7 });
      fx.B.burst('brass', v.x, 3, v.z, { n: 18, power: 3.4, spread: 1.6, size: 1.4 });
      fx.ring(v.x, v.z, 10, C.crimson, 0.8, 0.7);
      G.view.shockwave(v.x, 2, v.z, 11, 0.6, 0.7);
      G.cam?.shake?.(1);
      G.input?.rumble?.(0.8, 0.8, 400);
      o.room?.blast?.(v.x - X, v.z - Z, 7, 0.9, 0, 1);
    } else if (v.t === 'gemOut') {
      const s = v.actor?.sockets?.head;
      if (s) {
        s.getWorldPosition(V);
        fx.flare(V.x, V.y + 1.4, V.z, 2.2, C.crimson, 0.3);
        fx.sparks(V.x, V.y + 1.4, V.z, { n: 40, power: 3, col: C.crimson, up: 1.6 });
        fx.flash(V.x, V.y + 3, V.z, C.crimson, 60, 0.45, 16);
      }
    }
  });

  // what falls from the blade while it flies
  const shed = (A, x, y, z) => {
    const f = A.look.f;
    if (f === 1)
      fx.P.emit(
        EMBER,
        x,
        y,
        z,
        rr(-0.9, 0.9),
        rr(0.3, 1.8),
        rr(-0.9, 0.9),
        rr(0.35, 0.8),
        rr(0.05, 0.1),
        0.02,
        C.ember,
        1,
        -0.5,
        0.8,
        0,
        0.3,
      );
    else if (f === 2) {
      if (R() < 0.45) fx.smoke(x, y - 0.2, z, { n: 1, r: 0.5, a: 0.16, up: 0.3, life: 0.8, size: 0.6, col: [0.4, 0.2, 0.62] });
      if (R() < 0.4) fx.embers(x, y, z, { n: 1, r: 0.1, col: C.poison, up: -0.6, life: 0.7, size: 0.07 });
    } else if (f === 3) {
      if (R() < 0.6) fx.sparks(x, y, z, { n: 1, power: 1.4, col: A.col, up: 0.6 });
    } else if (f === 7) {
      if (R() < 0.35) fx.embers(x, y, z, { n: 1, r: 0.2, col: A.col, up: 0.5, life: 0.6, size: 0.045 });
    } else if (f === 8) {
      if (R() < 0.3) fx.smoke(x, y - 0.1, z, { n: 1, r: 0.35, a: 0.4, up: 0.2, life: 0.7, size: 0.5, col: [0.02, 0.018, 0.016] });
    }
  };
  // HE WEARS YOUR COLOUR (sim/favour.js): a thread of the scarf's green shoots in from where he really stands, green dust stays hanging in the air on its way, and along it he comes. The world stands still: all of this goes by the real clock
  let fav = null;
  const favour = (v) => {
    if (v.n === 'call') {
      fav?.end();
      const N = fx.ribbon,
        h = body(S.hero),
        a = [X + v.x0, 1.25, Z + v.z0],
        b = [h.x, h.y + h.h * 0.74, h.z],
        L = Math.hypot(v.x1 - v.x0, v.z1 - v.z0) || 1;
      let t = 0,
        n = 0,
        head = 0,
        tail = 0,
        off = 0;
      N.show(a, b);
      fav = {
        come: false,
        step(dt) {
          t += dt;
          const k = clamp(t / (v.wait * 0.85)),
            e = v.ent,
            on = this.come && !e.out;
          head = 1 - (1 - k) * (1 - k);
          if (on && !off) tail = Math.max(tail, clamp(Math.hypot(e.rx - v.x0, e.rz - v.z0) / L) * 0.88);
          if (off) {
            off += dt;
            tail = Math.min(1, tail + dt * 5);
          }
          N.set(tail, head, t);
          while (n < head * 22) {
            n++;
            const u = n / 22;
            fx.motes(a[0] + (b[0] - a[0]) * u, 0.7, a[2] + (b[2] - a[2]) * u, { n: 1, r: 0.5, col: GREEN, up: 1.2, life: 1.3 });
          }
          if (off > 0.5) this.end();
        },
        go() {
          off = 1e-4;
        },
        end() {
          N.hide();
          if (fav === this) fav = null;
        },
      };
      return;
    }
    if (v.n === 'come') {
      if (fav) fav.come = true;
      const x = X + v.x0,
        z = Z + v.z0;
      if (v.kind === 'b' && v.foe) {
        const c = body(v.foe);
        fx.S.add({ a: [x, 1.5, z], b: [c.x, 1.5, c.z], w: 0.5, col: GREEN, k: 0.5, kind: 2, life: 0.012 });
        fx.flare(c.x, 1.5, c.z, 0.9, GREEN, 0.02);
      }
      fx.dustRing(x, z, 2.0, { n: 18, a: 0.36 });
      fx.flash(x, 2.6, z, GREEN, 60, 0.5, 12);
      fx.crack(x, z, 1.4, { a: 0.7 });
    } else if (v.n === 'hit') {
      fav?.go();
      const x = X + v.x1,
        z = Z + v.z1,
        u = v.u,
        r = v.kind === 'n' || v.kind === 'r' ? 3.6 : 2.8;
      fx.land(x, z, 4, r, C.gold);
      fx.impact(x + u.x * 0.9, 1.35, z + u.z * 0.9, u.x, u.z, 3, 'b', { kind: 'blunt' });
      fx.ring(x, z, 6.5, GREEN, 0.7, 0.7);
      fx.motes(x, 0.2, z, { n: 40, r: 1.4, col: GREEN, up: 3.4, life: 1.5 });
      fx.flash(x, 3.2, z, GREEN, 34, 0.45, 14);
      G.view.shockwave(x, 1, z, 11, 0.6, 1);
      o.room?.blast?.(v.x1, v.z1, 5, 1.2, u.x, u.z);
      const c = v.foe ? body(v.foe) : { x: x + u.x * 2, z: z + u.z * 2 };
      if (v.kind === 'q')
        for (const g of [-0.5, 0.5]) fx.slash(c.x, 1.5, c.z, Math.cos(g) * 1.9, g * 0.5, Math.sin(g) * 1.9, 0.1, C.gold, 0.22);
    } else if (v.n === 'even') {
      fx.motes(X + v.x, 1.2, Z + v.z, { n: 16, r: 0.5, col: GREEN, up: 1.2 });
    }
  };
  // the last blow of a chain that flies on (the Attacker, run/style.js): a crescent as wide as he is with a thread of light behind it, close over the floor
  const wave = (p, col) => {
    const h = fx.A.add({ x: X + p.rx, y: p.y, z: Z + p.rz, col, w: 0.5, k: 0.6 }),
      l = fx.D.add(LIGHT, 0, 0, 2.7, { life: 1e6, col: dim(col, 0.09), a: 1 });
    let t = 0;
    return {
      update(dt) {
        t += dt;
        const sp = Math.hypot(p.vx, p.vz) || 1,
          ux = p.vx / sp,
          uz = p.vz / sp,
          x = X + p.rx,
          z = Z + p.rz,
          W = 1.55 * Math.min(1, 0.4 + t * 7);
        h.x = x;
        h.z = z;
        h.y = p.y;
        h.ux = ux;
        h.uz = uz;
        h.w = W;
        fx.D.move(l, x, z, 1);
        if (dt > 0 && R() < dt * 70) {
          const q = rr(-W, W) * 0.8;
          fx.embers(x - uz * q - ux * 0.5, p.y, z + ux * q - uz * 0.5, { n: 1, r: 0.1, col, up: 0.3, life: 0.6, size: 0.05 });
        }
      },
      end(hit) {
        fx.A.gone(h, 0.18);
        fx.D.kill(l);
        if (!hit) fx.sparks(X + p.x, p.y, Z + p.z, { n: 14, dx: -p.vx * 0.02, dz: -p.vz * 0.02, power: 2, col });
        fx.flare(X + p.x, p.y, Z + p.z, 0.6, col);
      },
    };
  };
  // III: HIS CROWN IN THE AIR (sim/kings.js). A band of red heat behind the gold while it is his, pure gold when you have sent it back; its own light runs along under it
  let cf = null;
  const crownFly = (e, back) => {
    cf?.end();
    const col = back ? [6.4, 3.6, 0.9] : [5.2, 1.0, 0.26],
      s = fx.S.add({ w: 1.5, col, k: 1.0, kind: 1 }),
      s2 = fx.S.add({ w: 0.7, col: back ? C.gold : [5.4, 3.0, 0.8], k: 0.8, kind: 1 }),
      l = fx.D.add(LIGHT, 0, 0, 3.2, { life: 1e6, col: dim(back ? C.gold : C.crimson, 0.1), a: 1 });
    let x0 = null,
      y0 = 0,
      z0 = 0,
      ux = 0,
      uy = 0,
      uz = 0,
      n = 0,
      d = 0;
    cf = {
      e,
      back,
      update(dt) {
        const q = e.crown;
        if (!q) {
          this.end();
          return;
        }
        const x = X + (q.rx ?? q.x),
          y = q.ry ?? q.y,
          z = Z + (q.rz ?? q.z);
        if (x0 !== null && dt > 0) {
          const vx = x - x0,
            vy = y - y0,
            vz = z - z0,
            L = Math.hypot(vx, vy, vz);
          if (L > 1e-4) {
            ux = vx / L;
            uy = vy / L;
            uz = vz / L;
            n = Math.min(4.6, n + L);
          }
        }
        x0 = x;
        y0 = y;
        z0 = z;
        for (const [q1, L, o] of [
          [s, n, 0],
          [s2, n * 0.62, 0.16],
        ]) {
          q1.b[0] = x + ux * 0.3;
          q1.b[1] = y + o;
          q1.b[2] = z + uz * 0.3;
          q1.a[0] = x - ux * L;
          q1.a[1] = y + o - uy * L;
          q1.a[2] = z - uz * L;
        }
        fx.D.move(l, x, z, clamp(1.6 - y * 0.24));
        d += dt * 60;
        while (d > 1) {
          d--;
          const a = R() * TAU;
          fx.embers(x + Math.cos(a) * 0.7, y + rr(-0.2, 0.3), z + Math.sin(a) * 0.7, {
            n: 1,
            r: 0.05,
            col: back || R() < 0.6 ? C.gold : C.ember,
            up: 0.5,
            life: 0.7,
            size: 0.05,
          });
        }
      },
      end() {
        fx.S.remove(s);
        fx.S.remove(s2);
        fx.D.kill(l);
        if (cf === this) cf = null;
      },
    };
  };
  // I: the dark. A pool of cold light goes with you, his own is warm and faint: it leaks out from under the cloak
  /** how small he is in the picture: 0 up to 21 m from the camera, 1 from 26 m on (then the ring lies under him, as beside a king: on a lawn one loses a pawn easily) */
  const far = (h) => {
    const c = G.view.camera.position,
      d = Math.hypot(c.x - X - h.rx, c.y - 1, c.z - Z - h.rz),
      k = S.t > 1 ? clamp((d - 21) / 5) : 0;
    return k * k * (3 - 2 * k);
  };
  const dark = (fx.dark ||= createDark(G)),
    darkness = (dt, h) => {
      const e = S.boss?.e,
        k = e?.sealed || 0;
      if (!k && !dark.k) return;
      dark.set(k * k * (3 - 2 * k));
      const a = body(h),
        b = e ? body(e) : a;
      dark.pool(0, a.x, 1.2, a.z, 6.2, [0.4, 0.43, 0.52]);
      dark.pool(1, b.x, 2.4, b.z, 4.6, [0.34, 0.15, 0.05]);
      dark.update(dt);
      if (R() < dt * 9) fx.embers(b.x + rr(-0.6, 0.6), 2.2, b.z + rr(-0.6, 0.6), { n: 1, r: 0.3, up: 0.9, life: 1.0, size: 0.05 });
    };
  const F = {
    tele(T0, vw) {
      bind(vw);
      const h = fx.T.add({ ...T0, ...(T0.hand ? { shape: 'hand' } : null), x: T0.px ?? T0.x, z: T0.pz ?? T0.z }, X, Z);
      let pts = T0.pts;
      if (pts) h.set({ pts });
      if (T0.decree && pts)
        helper({
          key: 'd' + T0.id,
          side: T0.side,
          kind: pts[0][0] !== pts[1][0] && pts[0][1] !== pts[1][1] ? 'b' : 'r',
          shape: 'line',
          pts,
          w: T0.w,
          time: T0.time,
        });
      if (T0.trap === 'gift')
        fx.H.add('n', {
          x: X + T0.px,
          z: Z + T0.pz,
          h: 1.1,
          col: THEIRS,
          step: (g, t) => {
            g.a = 1.1 * clamp(t * 6);
            g.y = 0.05 + 0.06 * Math.abs(Math.sin(t * 9));
            g.ry = t * 1.4;
            g.x = X + T0.px;
            g.z = Z + T0.pz;
            return T0.live !== false && t < 6;
          },
        });
      let d = 0;
      const SP = [0, 0],
        hot = T0.side === 'b';
      return {
        update(dt) {
          h.set({
            x: T0.rx ?? T0.px,
            z: T0.rz ?? T0.pz,
            yaw: T0.ryaw ?? T0.yaw,
            prog: T0.rprog ?? T0.prog,
            lock: T0.locked && T0.left < 0.26,
            r: T0.r,
            len: T0.shape === 'lane' ? T0.len : undefined,
            pts: T0.pts !== pts ? (pts = T0.pts) : undefined,
          });
          // sparks out of the burning seam, more and more of them
          if (hot && dt > 0 && !G.view.blind) {
            d += dt * Math.min(46, h.long * (0.35 + 1.5 * T0.prog));
            while (d > 1) {
              d--;
              if (h.seam(SP) && Math.max(Math.abs(SP[0]), Math.abs(SP[1])) < 12.4)
                fx.embers(X + SP[0], 0.12, Z + SP[1], { n: 1, r: 0.05, col: C.ember, up: 0.9 + 0.8 * T0.prog, life: 0.9, size: 0.05 });
            }
          }
        },
        end(fired) {
          h.end(fired);
          if (!fired && T0.decree) {
            const g = helpers.get('d' + T0.id);
            if (g) {
              g.bye = true;
              helpers.delete('d' + T0.id);
            }
          }
        },
      };
    }, // called off: the ghost at the wall goes, too
    proj(p) {
      const col = colBy(p.src, p.side),
        blade = p.kind === 'blade',
        cannon = p.kind === 'cannon' || p.r > 0.6;
      if (p.wave) return wave(p, col);
      const s = fx.S.add({ w: blade ? 0.8 : cannon ? 1.4 : 0.55, col, k: 1.15, kind: 1 }),
        l = fx.D.add(LIGHT, 0, 0, cannon ? 3.0 : 1.9, { life: 1e6, col: dim(col, 0.09), a: 1 });
      let n = 0;
      return {
        update(dt) {
          const L = blade ? 1.7 : cannon ? 2.6 : 2.9,
            sp = Math.hypot(p.vx, p.vz) || 1,
            ux = p.vx / sp,
            uz = p.vz / sp,
            run = Math.min(L, (n += sp * dt));
          s.b[0] = X + p.rx + ux * 0.25;
          s.b[1] = p.y;
          s.b[2] = Z + p.rz + uz * 0.25;
          s.a[0] = X + p.rx - ux * run;
          s.a[1] = p.y;
          s.a[2] = Z + p.rz - uz * run;
          fx.D.move(l, X + p.rx, Z + p.rz, 1);
          if (dt > 0 && R() < dt * 34) fx.embers(X + p.rx, p.y, Z + p.rz, { n: 1, r: 0.12, col, up: 0.25, life: 0.7, size: 0.06 });
        },
        end(hit) {
          fx.S.remove(s);
          fx.D.kill(l);
          if (!hit) fx.sparks(X + p.x, p.y, Z + p.z, { n: 12, dx: -p.vx * 0.02, dz: -p.vz * 0.02, power: 2, col });
          fx.flare(X + p.x, p.y, Z + p.z, 0.5, col);
        },
      };
    },
    ring(r) {
      const h = fx.T.add({ shape: 'ring', x: r.x, z: r.z, r: r.r, r0: 0, side: r.side, heavy: true }, X, Z);
      let d = 0;
      return {
        update(dt) {
          const q = r.rr ?? r.r;
          h.set({ r: q + (r.w || 0.8) * 0.5, r0: Math.max(0, q - (r.w || 0.8) * 0.5), prog: 1 });
          d += dt;
          if (d > 0.05) {
            d = 0;
            for (let i = 0; i < 5; i++) {
              const a = R() * TAU;
              fx.dust(X + r.x + Math.cos(a) * r.r, 0.2, Z + r.z + Math.sin(a) * r.r, {
                n: 1,
                r: 0.6,
                a: 0.28,
                dx: Math.cos(a),
                dz: Math.sin(a),
              });
            }
          }
        },
        end() {
          h.end(false);
        },
      };
    },
    zone(z) {
      if (z.shape === 'board' || z.square) {
        // squares that burn
        const board = z.shape === 'board',
          pit = z.life > 100,
          h = pit
            ? null
            : fx.T.add(
                {
                  shape: board ? 'board' : 'square',
                  x: z.x,
                  z: z.z,
                  r: board ? 12 : z.r - 0.1,
                  light: z.light,
                  side: 'b',
                  burning: true,
                  heavy: !board,
                },
                X,
                Z,
              );
        h?.set({ live: 0 });
        const f = board || z.r > 2 ? null : G.flames.add(X + z.x + rr(-0.6, 0.6), 0, Z + z.z + rr(-0.6, 0.6), 0.6, true, 0);
        let d = 0;
        const cell = () => {
          for (let i = 0; i < 9; i++) {
            const a = Math.floor(R() * 8),
              b = Math.floor(R() * 8);
            if (((a + 7 - b) % 2 === 1) === !!z.light) return [-12 + 3 * a + R() * 3, -12 + 3 * b + R() * 3];
          }
          return [0, 0];
        };
        return {
          update(dt) {
            const k = Math.min(1, z.age * 5, (z.life - z.age) * 2.5);
            h?.set({ live: Math.max(0, k) });
            if (f) f.k = Math.max(0, k) * 0.8;
            d += dt;
            if (d > (board ? 0.022 : 0.16)) {
              d = 0;
              const [a, b] = board ? cell() : [z.x + rr(-1, 1) * z.r * 0.9, z.z + rr(-1, 1) * z.r * 0.9];
              fx.embers(X + a, 0.1, Z + b, { n: 1, r: 0.1, up: 1.3, size: 0.07, life: 1.1 });
            }
          },
          end() {
            h?.set({ live: 0 });
            h?.end(false);
            f?.remove();
            if (z.tile) {
              const t = tiles.get(z.tile);
              if (t) {
                fx.D.kill(t);
                tiles.delete(z.tile);
              }
            }
          },
        };
      }
      const kind = z.kind || 'burn',
        smoke = /smoke|censer|incense|cloud/.test(kind),
        poison = kind === 'poison',
        col = poison ? C.poison : smoke ? [0.9, 0.35, 0.5] : z.side === 'w' ? [9, 3.6, 0.7] : C.ember,
        x = X + z.x,
        y = Z + z.z;
      if (!smoke && !poison) fx.D.add(SCORCH, x, y, z.r * 1.1, { life: z.life + 6, col: z.trail ? dim(col, 0.5) : col, a: 0.75 });
      const l = fx.D.add(LIGHT, x, y, z.r * 1.7, { life: 1e6, col: dim(col, z.trail ? 0.02 : 0.045), a: 1 }),
        fl = smoke || poison ? [] : z.trail ? (R() < 0.35 ? [0] : []) : [0, 1, 2];
      const off = (i) => [Math.cos(i * 2.1 + z.id) * z.r * 0.5, Math.sin(i * 2.1 + z.id) * z.r * 0.5];
      const H = fl.map((i) => G.flames.add(x + off(i)[0], 0, y + off(i)[1], z.trail ? 0.55 : 0.75 + z.r * 0.18, true, 0));
      let d = R() * 0.1;
      return {
        update(dt) {
          const x = X + z.x,
            y = Z + z.z;
          const k = Math.min(1, z.age * 5, (z.life - z.age) * 2);
          H.forEach((f, i) => {
            f.k = Math.max(0, k) * 0.8;
            f.x = x + off(i)[0];
            f.z = y + off(i)[1];
          });
          fx.D.move(l, X + z.x, Z + z.z, k);
          d += dt;
          if (d > (z.trail ? 0.16 : 0.08)) {
            d = 0;
            const a = R() * TAU,
              q = Math.sqrt(R()) * z.r;
            const px = x + Math.cos(a) * q,
              pz = y + Math.sin(a) * q;
            if (smoke) fx.smoke(px, 0.3, pz, { n: 1, r: 1.1, a: 0.3, col: [0.55, 0.42, 0.5] });
            else if (poison) {
              fx.smoke(px, 0.2, pz, { n: 1, r: 0.9, a: 0.24, up: 0.7, col: [0.42, 0.22, 0.62] });
              fx.embers(px, 0.2, pz, { n: 1, r: 0.2, col, up: 0.9, size: 0.07 });
            } else fx.embers(px, 0.2, pz, { n: 1, r: 0.2, col, size: 0.08 });
          }
        },
        end() {
          for (const f of H) f.remove();
          fx.D.kill(l);
        },
      };
    },
    /** the hard cut of the last blow: clouds, decoys and helpers of light go out in the same moment. Nothing stands before the one picture everybody waits for */
    bare(T = 0) {
      fx.P.bare?.(T);
      if (!T) fx.H.clear();
    },
    event(v, vw) {
      bind(vw);
      const e = v.ent,
        x = X + (v.x ?? e?.x ?? 0),
        z = Z + (v.z ?? e?.z ?? 0);
      shake(v);
      if (dark.k > 0.02 && (v.t === 'hit' || v.t === 'land' || v.t === 'dodge'))
        dark.flash(x, 1.6, z, v.t === 'land' ? 8 : 5.5, v.t === 'dodge' ? [0.2, 0.6, 0.5] : [0.55, 0.44, 0.3], v.t === 'hit' ? 0.28 : 0.5);
      switch (v.t) {
        // ---------------------------------------------------------- blows
        case 'hit':
          fx.impact(x, v.y, z, v.dx, v.dz, v.power, v.dst.side, {
            kind: v.kind,
            crit: v.crit,
            by: airBy(v.src)?.col,
            way: v.src?.mv?.side || 0,
            star: !!v.lethal || v.crit === 'riposte',
          });
          if (v.src) swings.get(v.src.id)?.land();
          if (v.wall) fx.dust(x, 1, z, { n: 8, r: 1.4 });
          break;
        case 'block':
          fx.slash(x, 1.3, z, -v.dz * 0.7, 0.5, v.dx * 0.7, 0.2, C.ivory, 0.12);
          fx.flare(x, 1.3, z, 0.6, C.ivory, 0.09);
          fx.sparks(x, 1.3, z, { n: 14, dx: -v.dx, dz: -v.dz, power: 1.6, col: C.ivory });
          fx.B.burst('brass', x, 1.3, z, { n: 2, dx: -v.dx, dz: -v.dz, power: 1 });
          break;
        case 'swing': {
          if (v.move === 'kick' && e.mv?.hit) {
            /* his hind hooves: the air goes with them, as far as the shape on the floor */ const H = e.mv.hit,
              a0 = e.yaw + Math.PI,
              bx = -Math.sin(a0),
              bz = -Math.cos(a0),
              ex = X + e.x,
              ez = Z + e.z;
            later(e.mv.due || 0, () => {
              for (let i = 0; i < 6; i++) {
                const g = a0 + ((i + rr(0.2, 0.8)) / 6 - 0.5) * H.arc * 0.86,
                  ux = -Math.sin(g),
                  uz = -Math.cos(g),
                  l = rr(0.7, 1.3),
                  m = rr(1.7, H.r - 0.9);
                fx.slash(ex + ux * m, rr(0.4, 1.2), ez + uz * m, ux * l, 0.05, uz * l, rr(0.1, 0.2), colOf(e.side), rr(0.1, 0.16), 0.55);
              }
              fx.dust(ex + bx * 1.5, 0.3, ez + bz * 1.5, { n: 18, r: 1.4, dx: bx * 3.6, dz: bz * 3.6, a: 0.5, size: 1.4 });
              fx.sparks(ex + bx * 1.6, 0.8, ez + bz * 1.6, { n: 12, dx: bx, dz: bz, power: 3 });
            });
          }
          if (e.mv?.hit && (e.mv.hit.shape === 'cross' || e.mv.hit.shape === 'star')) rays(e, e.mv);
          const a = vw?.of(e),
            s = a?.sockets;
          if (s?.base && s?.tip && !BARE[v.kind] && !BARE[v.move]) {
            swings.get(e.id)?.stop();
            const A = airBy(e),
              look = A?.look,
              col = A?.col || colOf(e.side),
              k = 0.75 + v.power * 0.16,
              fist = e.kind === 'r' && e.mv?.hit?.shape === 'cone',
              w1 =
                v.kind === 'pierce'
                  ? fx.W.lance(s.base, s.tip, col, k, 0.6 + 0.2 * v.power + 0.05 * (e.height || 2), look)
                  : fx.W.start(s.base, fist && v.side < 0 && s.off ? s.off : s.tip, col, k, a.root, fist ? e.mv.hit.r * 0.82 : 0, look),
              w2 = s.tip2 && v.kind === 'cut' ? fx.W.start(s.base2, s.tip2, col, k * 0.8, a.root, 0, look) : null;
            swings.set(e.id, {
              ent: e,
              tip: s.tip,
              tip2: w2 && s.tip2,
              A,
              n: 0,
              stop() {
                w1.stop();
                w2?.stop();
              },
              land() {
                w1.land?.();
              },
            });
          }
          if (v.power >= 3) fx.dust(x, 0.2, z, { n: 6, r: 1.1, a: 0.24 });
          break;
        }
        case 'dash':
          fx.dust(x, 0.15, z, { n: 7, r: 0.8, a: 0.28 });
          break;
        case 'step':
          if (v.weight > 1.4 || R() < 0.5)
            fx.dust(x, 0.06, z, { n: v.weight > 3 ? 7 : 1, r: 0.22 + Math.min(2.2, v.weight * 0.16), a: 0.15, life: 0.6 });
          if (v.weight > 6) fx.crack(x, z, 1.5, { a: 0.6 });
          break;
        case 'land':
          if (v.topple && (v.what === 'cannon' || v.what === 'gear')) {
            G.view.shockwave(X + v.x0 + v.dx * v.topple, 1, Z + v.z0 + v.dz * v.topple, 5, 0.5, 0.6);
            break;
          }
          if (v.topple) {
            // something long has fallen: its whole length hits the floor
            for (let i = 0; i < 6; i++) {
              const q = ((i + 0.7) / 6) * v.topple,
                px = X + v.x0 + v.dx * q,
                pz = Z + v.z0 + v.dz * q;
              fx.dustRing(px, pz, 1.1 + 0.25 * v.w, { n: 9, a: 0.36 });
              if (i % 2) fx.crack(px, pz, 1.1 + R() * 0.5, { a: 0.9 });
              fx.B.burst('stone', px, 0.3, pz, { n: 5, power: 2.0, up: 1.4, spread: 0.8, size: 1.3 });
            }
            G.view.shockwave(x, 0.6, z, 6, 0.5, 0.6);
            fx.flash(x, 2.6, z, C.ivory, 18, 0.2, 10);
            break;
          }
          fx.land(x, z, v.power, v.r || 2.4, v.side === 'b' || e?.side === 'b' ? C.crimson : v.power >= 3 ? C.gold : null);
          if (v.kind === 'blast') {
            fx.flare(x, 0.9, z, 1.6, C.hot, 0.14);
            fx.smoke(x, 0.3, z, { n: 6, r: v.r * 0.6, a: 0.3 });
            fx.embers(x, 0.5, z, { n: 14, r: v.r * 0.6, up: 2 });
          }
          break;
        case 'leap':
          fx.dustRing(x, z, v.big ? 2.6 : 1.4, { n: 16, a: 0.28 });
          fx.crack(x, z, v.big ? 1.8 : 1.0, { a: 0.7 });
          break;
        case 'dodge':
          fx.ring(x, z, 2.7, C.teal, 0.45, 0.45);
          fx.motes(x, 0.4, z, { n: 18, r: 0.9, col: C.teal });
          fx.flash(x, 3, z, C.teal, 34, 0.35, 11);
          G.view.shockwave(x, 1, z, 3.0, 0.5, 0.35);
          break;
        case 'tell': {
          if (v.ray) break;
          const s = 0.55 + (v.power || 2) * 0.16,
            col = e.side === 'w' ? C.gold : [14, 2.2, 1.2];
          if (e.script?.lands && e.leap) {
            glints.push({ e, t: 0, s, col });
            break;
          }
          const p = sock(e, 'tip');
          fx.flare(p.x, p.y, p.z, s, col, 0.2);
          break;
        } // (he is on his way through the air: the flash flies with his weapon)
        case 'charged': {
          const p = sock(e, 'tip');
          fx.flare(p.x, p.y, p.z, 1.0, C.hot, 0.22);
          fx.motes(p.x, p.y - 0.5, p.z, { n: 10, r: 0.4, col: C.gold });
          break;
        }
        case 'chargeGo':
          fx.dust(x, 0.2, z, { n: 12, r: 1.6, a: 0.34 });
          fx.crack(x, z, 1.1, { a: 0.7 });
          break;
        case 'armorBreak': {
          const big = v.part || 1;
          fx.B.burst(wood(e), x, e.height * 0.6, z, { n: 10 + big * 4, dx: v.dx, dz: v.dz, power: 2.4, size: 1.35 });
          fx.B.burst('brass', x, e.height * 0.6, z, { n: 6, dx: v.dx, dz: v.dz, power: 2.4 });
          fx.flare(x, e.height * 0.6, z, 0.85, C.hot, 0.1, 0.7);
          fx.flash(x, 3, z, C.hot, 26, 0.18, 11);
          fx.ring(x, z, 2.2, C.ivory, 0.3, 0.32);
          break;
        }
        case 'stagger':
          fx.flare(x, e.height * 0.95, z, 0.6, C.ivory, 0.15, 0.6);
          fx.ring(x, z, 2.2, C.ivory, 0.4, 0.26);
          break;
        case 'pinned':
          fx.B.burst('stone', x, 1.4, z, { n: 12, power: 1.6 });
          fx.ring(x, z, 1.8, C.ivory, 0.4, 0.3);
          break;
        case 'guardBreak':
          fx.flare(x, 1.4, z, 1.3, C.hot, 0.14);
          fx.sparks(x, 1.4, z, { n: 30, power: 3, col: C.gold });
          fx.B.burst('brass', x, 1.4, z, { n: 12, power: 3 });
          break;
        case 'whiff':
          break;
        // ---------------------------------------------------------- bodies
        case 'shell':
          fx.B.burst('boxwood', x, 1.4, z, { n: 60, power: 4, size: 1.5, spread: 0.6 });
          fx.B.burst('brass', x, 1.4, z, { n: 16, power: 4 });
          fx.flare(x, 1.5, z, 2.2, C.gold, 0.22);
          fx.dustRing(x, z, 4, { n: 30, a: 0.38 });
          fx.flash(x, 3.4, z, C.gold, 90, 0.4, 18);
          G.view.shockwave(x, 1, z, 6, 0.6, 0.8);
          break;
        case 'form':
          fx.flare(x, 1.6, z, 1.4, C.hot, 0.18);
          fx.ring(x, z, 2.6, C.gold, 0.5, 0.5);
          break;
        case 'burst':
          fx.ring(x, z, v.r * 1.1, colOf(v.side || 'w'), 0.5, 0.6);
          fx.dustRing(x, z, v.r * 0.7, { n: 34, a: 0.36 });
          G.view.shockwave(x, 0.8, z, v.r * 1.3, 0.55, 0.7);
          fx.flash(x, 3.4, z, colOf(v.side || 'w'), 60, 0.35, 16);
          break;
        case 'death': {
          if (e.role === 'hero') out();
          const h = e.height || 2,
            big = e.role === 'boss' ? 3 : e.role === 'add' ? 0.5 : 1;
          if (!v.topple && !v.dx && !v.dz) {
            fx.embers(x, h * 0.5, z, { n: 16, r: 0.4 * big, up: 1.4, life: 2.2 });
            fx.smoke(x, h * 0.3, z, { n: 5, r: 0.9 * big, a: 0.34 });
            fx.flash(x, h + 1.4, z, C.ember, 22 * big, 0.5, 11);
            break;
          }
          /* nobody struck him: poison, fire, or his king has fallen. The rest happens where the body lands (S3: actor.crash) */ fx.B.burst(
            wood(e),
            x,
            h * 0.55,
            z,
            {
              n: Math.round((v.topple ? 40 : 20) * Math.min(big, 1.8)),
              dx: v.dx,
              dz: v.dz,
              power: 3 + big * 0.5,
              size: 1.1 + big * 0.35,
              spread: 0.4 * big + 0.2,
            },
          );
          fx.B.burst('brass', x, h * 0.55, z, { n: Math.round(12 * Math.min(big, 2)), dx: v.dx, dz: v.dz, power: 3, spread: 0.3 });
          fx.sparks(x, h * 0.55, z, { n: 36 * Math.min(big, 1.5), dx: v.dx, dz: v.dz, power: 4, col: e.side === 'b' ? C.ember : C.gold });
          fx.embers(x, h * 0.5, z, { n: 26, r: 0.7 * big, up: 2.4, life: 2.6 });
          fx.smoke(x, h * 0.3, z, { n: 9, r: 1.2 * big, a: 0.42 });
          fx.slash(x, h * 0.55, z, -v.dz * 2.2 * big, 0.9 * big, v.dx * 2.2 * big, 0.34 * big, e.side === 'b' ? C.gold : C.crimson, 0.12);
          fx.flare(x, h * 0.55, z, 1.0 * big, C.hot, 0.08);
          fx.flash(x, h + 2, z, C.ember, 80 * big, 0.5, 16);
          G.view.shockwave(x, h * 0.5, z, 5 * big, 0.5, 0.7);
          fx.scorch(x, z, 1.5 * big, { a: 0.6, hot: dim(C.ember, 0.4) });
          break;
        }
        case 'gone':
          fx.dustRing(x, z, 1.5, { n: 14, a: 0.3 });
          break;
        case 'spawn':
          if (e) {
            const c = colOf(e.side);
            fx.dustRing(x, z, 1.7, { n: 16, a: 0.32 });
            fx.ring(x, z, 2.2, c, 0.5, 0.45);
            fx.flash(x, 3, z, c, 30, 0.3, 10);
          }
          break;
        // ---------------------------------------------------------- lines and shots
        case 'beam':
          beam(v.pts, v.w, v.side, v.power, 1.25, colBy(e, v.side));
          break;
        case 'longBeam':
          beam(v.pts, v.w * 1.4, 'w', 5, 1.3);
          break;
        case 'arc':
          fx.S.add({ a: [X + v.x0, 1.2, Z + v.z0], b: [X + v.x1, 1.2, Z + v.z1], w: 0.35, col: C.gold, k: 1, kind: 2, life: 0.18 });
          fx.sparks(X + v.x1, 1.2, Z + v.z1, { n: 8, power: 1.5 });
          break;
        case 'support':
          helper(v);
          break;
        case 'supportFire': {
          const hk = v.key || v.side + v.kind,
            g = helpers.get(hk);
          if (g) {
            g.go = 0;
            helpers.delete(hk);
          }
          if (v.kind === 'b') beam(v.pts, v.side === 'w' ? v.w * 0.5 : v.w * 1.2, v.side, v.side === 'w' ? 3.2 : 4.4, 1.6);
          else {
            const [a, b] = v.pts,
              n = 7;
            for (let i = 0; i <= n; i++)
              later((0.17 * i) / n, () => {
                const px = X + a[0] + ((b[0] - a[0]) * i) / n,
                  pz = Z + a[1] + ((b[1] - a[1]) * i) / n;
                fx.crack(px, pz, 1.1 + R() * 0.7, { hot: colOf(v.side) });
                fx.B.burst('stone', px, 0.2, pz, { n: 5, power: 1.8, spread: 0.8 });
                fx.light(px, pz, 2.6, colOf(v.side), 0.3, 0.3);
              });
            G.view.shockwave(X + (a[0] + b[0]) / 2, 1, Z + (a[1] + b[1]) / 2, 8, 0.4, 0.5);
          }
          break;
        }
        case 'decreeFire': {
          // the lines he names: a rook runs down every rank and file, a bishop shoots along the diagonal
          const g = helpers.get('d' + v.id),
            [a, b] = v.pts,
            diag = a[0] !== b[0] && a[1] !== b[1];
          if (g) {
            g.go = 0;
            helpers.delete('d' + v.id);
          }
          if (diag) {
            beam(v.pts, v.w * 0.7, 'b', 3, 1.2);
            break;
          }
          for (let i = 0; i < 5; i++)
            later((0.17 * i) / 5, () => {
              const q = (i + 0.5) / 5,
                px = X + a[0] + (b[0] - a[0]) * q,
                pz = Z + a[1] + (b[1] - a[1]) * q;
              fx.dust(px, 0.2, pz, { n: 5, r: 1.5, a: 0.3 });
              if (i % 2) fx.crack(px, pz, 1.0, { a: 0.7 });
            });
          break;
        }
        case 'line':
          beam(
            [
              [v.x, v.z],
              [v.x - Math.sin(v.yaw) * v.len, v.z - Math.cos(v.yaw) * v.len],
            ],
            1,
            v.side,
            v.ult ? 4 : 2,
            1.2,
            v.ult ? C.teal : colBy(e, v.side),
          );
          break;
        case 'ladder': {
          const d = v.dir || 1,
            T = Math.max(0.16, v.time || 0.4),
            z0 = Z + v.z;
          let k0 = 0;
          fx.H.add('r', {
            x: X - d * 14,
            z: z0,
            h: 5.2,
            col: OURS,
            fill: 0.3,
            ry: 0,
            step: (g, t) => {
              const k = clamp(t / T);
              g.x = X - d * 14 + d * 28 * k;
              g.rz = -d * k * 9;
              g.y = 0.15 * Math.abs(Math.sin(k * 18));
              g.a = 0.9 * clamp(k * 8) * clamp((1 - k) * 6);
              while (k0 < k * 12) {
                k0++;
                const px = X - d * 13 + (d * 26 * k0) / 13;
                if (Math.abs(px - X) < 12) {
                  fx.dust(px, 0.2, z0, { n: 3, r: 1.5, a: 0.3 });
                  fx.light(px, z0, 2.4, C.gold, 0.35, 0.25);
                  if (k0 % 3 === 0) fx.crack(px, z0, 1.3, { hot: C.gold, a: 0.7 });
                }
              }
              return k < 1;
            },
          });
          break;
        }
        case 'ricochet':
          fx.sparks(x, 1.3, z, { n: 12, power: 2, col: colOf(v.proj?.side) });
          fx.flare(x, 1.3, z, 0.6, colOf(v.proj?.side));
          break;
        case 'lob': {
          const t0 = v.time || 0.8,
            x0 = X + v.x0,
            z0 = Z + v.z0;
          let q = 0;
          fx.H.add('p', {
            x: x0,
            y: 2,
            z: z0,
            h: 0.7,
            col: [2.4, 0.8, 1.0],
            step: (g, t) => {
              const k = clamp(t / t0);
              g.x = x0 + (x - x0) * k;
              g.z = z0 + (z - z0) * k;
              g.y = 1.6 * (1 - k) + Math.sin(k * Math.PI) * 3.6;
              g.rz = t * 9;
              g.rx = t * 5;
              g.a = 1.2;
              if ((q += 1) % 3 === 0) fx.smoke(g.x, g.y, g.z, { n: 1, r: 0.6, a: 0.3, up: 0.3, col: [0.55, 0.42, 0.5], life: 1.2 });
              return k < 1;
            },
          });
          break;
        }
        // ---------------------------------------------------------- the room answers
        case 'wallHit':
          fx.dust(x, 1, z, { n: 9 + v.power * 2, r: 1.0 + v.power * 0.25, dx: v.nx, dz: v.nz, a: 0.34 });
          fx.B.burst('stone', x, 1.2, z, { n: 5 + v.power * 5, dx: v.nx, dz: v.nz, power: v.power * 0.8 });
          break;
        case 'tile': {
          const i = v.i ?? `${v.x},${v.z}`;
          if (tiles.has(i)) fx.D.kill(tiles.get(i));
          tiles.set(i, fx.D.add(TILE, x, z, ((v.size || 6) / 2) * Math.SQRT2, { col: C.ember, a: v.state || 1, rot: 0, seed: 7 }));
          fx.D.join([...tiles.values()]);
          fx.dustRing(x, z, 3, { n: 18, a: 0.32 });
          fx.B.burst('stone', x, 0.2, z, { n: 10 + (v.state || 1) * 8, power: 1.6 + (v.state || 1) * 0.4, spread: 2.2, size: 1.3 });
          if (v.state >= 3) {
            fx.embers(x, 0.2, z, { n: 40, r: 2.6, up: 3, life: 2.4 });
            fx.flash(x, 3, z, C.ember, 70, 0.6, 14);
          }
          break;
        }
        case 'turn': {
          const h = e.height || 2,
            hc = [2.4, 0.35, 0.16];
          fx.ring(x, z, 9, C.crimson, 0.8, 0.8);
          fx.ring(x, z, 4.6, C.hot, 0.4, 0.4);
          fx.dustRing(x, z, 3, { n: 26, a: 0.36 });
          fx.flare(x, h * 0.6, z, 2.0, C.crimson, 0.26);
          fx.flash(x, 3, z, C.crimson, 70, 0.6, 16);
          fx.embers(x, h * 0.5, z, { n: 34, r: 0.8, up: 3.2 });
          G.view.shockwave(x, 1, z, 7, 0.6, 0.8);
          fx.H.add(e.kind, {
            x,
            z,
            h: h * 1.35,
            col: hc,
            step: (g, t) => {
              g.a = 0.5 * clamp(t * 7) * clamp((0.8 - t) * 2.2);
              g.y = t * (2.2 + h);
              g.ry = e.ryaw ?? 0;
              g.x = X + e.rx;
              g.z = Z + e.rz;
              return t < 0.8;
            },
          });
          break;
        }
        case 'wallUp':
          if (v.col.pawn) {
            // one of the three in front of the king
            const c = v.col,
              m = new THREE.Mesh(statueLow('p'), blackMarble(G)),
              px = X + c.x,
              pz = Z + c.z,
              h = 2.75;
            m.castShadow = m.receiveShadow = true;
            m.scale.set(h * 1.12, h, h * 1.12);
            m.position.set(px, -h, pz);
            m.rotation.y = R() * 6;
            G.view.scene.add(m);
            battle.set(c.id, { m, c, t: 0, y: -h, h });
            fx.dustRing(px, pz, 1.5, { n: 14, a: 0.34 });
            fx.B.burst('stone', px, 0.1, pz, { n: 10, power: 2.1, up: 1.7, spread: 0.7 });
            fx.crack(px, pz, 1.4, { a: 0.9 });
            break;
          }
          {
            const c = v.col,
              m = new THREE.Mesh(battlement(), stoneOf(G)),
              up = c.hd > c.hw;
            m.castShadow = m.receiveShadow = true;
            m.position.set(X + c.x, -1.9, Z + c.z);
            m.rotation.order = 'YXZ';
            m.rotation.y = up ? Math.PI / 2 : 0;
            G.view.scene.add(m);
            battle.set(c.id, { m, c, t: 0, y: -1.9 });
            for (let i = -2; i <= 2; i++) {
              const px = X + c.x + (up ? 0 : i),
                pz = Z + c.z + (up ? i : 0);
              fx.dust(px, 0.2, pz, { n: 5, r: 1.1, a: 0.36 });
              if (i % 2 === 0) {
                fx.B.burst('stone', px, 0.1, pz, { n: 6, power: 2.0, up: 1.6, spread: 0.7 });
                fx.crack(px, pz, 1.1, { a: 0.9 });
              }
            }
            break;
          }
        case 'ram': {
          // his own wall goes down the file: from the fists on, and into whatever stops it
          const go = v.on === 'go',
            dx = v.dx,
            dz = v.dz,
            px = X + v.x,
            pz = Z + v.z;
          for (let i = -2; i <= 2; i++) {
            const u = (i / 2) * v.half * 0.9;
            fx.dust(px + dz * u, 0.5, pz + dx * u, { n: go ? 4 : 7, r: go ? 1.2 : 1.7, a: 0.42 });
            if (!go)
              fx.B.burst('stone', px + dz * u, 0.8, pz + dx * u, { n: 9, dx: -dx, dz: -dz, power: 2.6, up: 1.5, spread: 0.9, size: 1.5 });
          }
          fx.sparks(px - dx * 0.6, 1.4, pz - dz * 0.6, { n: go ? 34 : 16, dx: -dx, dz: -dz, power: 2.2, up: 0.8, col: [8, 5.2, 2.2] });
          if (go) {
            fx.flare(px - dx * 0.6, 1.4, pz - dz * 0.6, 1.9, C.ember, 0.14);
            fx.flash(px - dx, 2.2, pz - dz, C.ember, 46, 0.2, 13);
            fx.dustRing(px, pz, 2.6, { n: 20, a: 0.32 });
          }
          G.view.shockwave(px, 1.2, pz, go ? 6 : 9, 0.5, go ? 0.7 : 0.95);
          break;
        }
        case 'wallDown': {
          const b = battle.get(v.id);
          if (!b) break;
          b.down = 0.01;
          b.now = v.over;
          const up = b.c.hd > b.c.hw;
          if (!b.c.pawn && !v.over)
            for (let i = -2; i <= 2; i += 2) fx.dust(X + b.c.x + (up ? 0 : i), 0.2, Z + b.c.z + (up ? i : 0), { n: 4, r: 1.1, a: 0.3 });
          break;
        }
        case 'propBreak': {
          const b = battle.get(v.id);
          if (!b) break;
          b.m.removeFromParent();
          battle.delete(v.id);
          if (b.c.pawn) {
            // it bursts, and the round head rolls away over the floor
            const px = X + b.c.x,
              pz = Z + b.c.z,
              hd = new THREE.Mesh(headGeo(), blackMarble(G)),
              a = Math.atan2(v.dx || rr(-1, 1), v.dz || rr(-1, 1)) + rr(-0.6, 0.6),
              sp = 3.2 + 1.2 * (v.power || 2);
            hd.castShadow = hd.receiveShadow = true;
            hd.position.set(px, 2.2, pz);
            G.view.scene.add(hd);
            heads.push({ m: hd, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 2.4, t: 0 });
            for (const y of [0.3, 0.9, 1.6])
              fx.B.burst('onyx', px, y, pz, {
                n: 16,
                dx: v.dx,
                dz: v.dz,
                power: 2.6 + 0.4 * (v.power || 2),
                up: 1.1,
                spread: 0.5,
                size: 1.6,
                stay: 0.4,
              });
            fx.dust(px, 0.8, pz, { n: 12, r: 1.7, a: 0.42 });
            fx.dustRing(px, pz, 1.8, { n: 14, a: 0.3 });
            G.view.shockwave(px, 0.9, pz, 4.5, 0.5, 0.6);
            break;
          }
          const up = b.c.hd > b.c.hw;
          for (let i = -2; i <= 2; i++) {
            const px = X + b.c.x + (up ? 0 : i),
              pz = Z + b.c.z + (up ? i : 0);
            fx.B.burst('stone', px, 0.7, pz, { n: 15, dx: v.dx, dz: v.dz, power: 3.2, up: 1.2, spread: 0.6, size: 1.7 });
            fx.dust(px, 0.5, pz, { n: 6, r: 1.6, a: 0.42 });
          }
          G.view.shockwave(X + b.c.x, 0.8, Z + b.c.z, 6, 0.5, 0.7);
          break;
        }
        case 'triumph':
          o.room?.blast?.(v.ent.x, v.ent.z + 1.7, 3.1, 0.42);
          break; // whatever still lies on the page rolls off it
        case 'propHit': {
          const b = battle.get(v.id);
          if (b) {
            fx.B.burst(b.c.pawn ? 'onyx' : 'stone', X + v.x, 1.1, Z + v.z, { n: 7, dx: v.dx, dz: v.dz, power: 1.8, spread: 0.8 });
            fx.dust(X + v.x, 0.8, Z + v.z, { n: 4, r: 1.2, a: 0.3 });
            b.j = 1;
          }
          break;
        }
        case 'rays': {
          const r = v.rays,
            h = fx.T.add(
              {
                shape: 'rays',
                x: r.x,
                z: r.z,
                yaw: r.yaw,
                n: r.n,
                r: 30,
                r0: r.r0,
                len: 34,
                w: r.w,
                side: r.side,
                burning: true,
                heavy: true,
              },
              X,
              Z,
            );
          blades.set(r.id, { r, h, k: 0, d: 0, dir: 0 });
          fx.ring(x || X + r.x, z || Z + r.z, 10, C.crimson, 0.5, 0.6);
          break;
        }
        case 'raysEnd': {
          const b = blades.get(v.rays.id);
          if (b) b.off = true;
          break;
        }
        case 'crack': {
          const L = v.len || 6,
            sx = -Math.sin(v.yaw),
            sz = -Math.cos(v.yaw),
            x0 = X + v.x0,
            z0 = Z + v.z0;
          fx.D.add(SPLIT, x0 + sx * L * 0.55, z0 + sz * L * 0.55, L * 0.55, { col: C.ember, a: 1, rot: Math.atan2(-sz, sx) });
          for (let i = 1; i <= 6; i++)
            later(i * 0.018, () => {
              const d = (i / 6) * L;
              fx.B.burst('stone', x0 + sx * d, 0.1, z0 + sz * d, { n: 5, power: 1.8, up: 1.4 });
              fx.dust(x0 + sx * d, 0.2, z0 + sz * d, { n: 3, r: 1.0, a: 0.3 });
            });
          G.view.shockwave(x0 + sx * L * 0.6, 0.3, z0 + sz * L * 0.6, 5, 0.4, 0.5);
          break;
        }
        // ---------------------------------------------------------- powers
        case 'heal':
          fx.motes(x, 0.3, z, { n: 6 + Math.min(16, v.n || 6), r: 0.7, col: [7, 6.4, 2.4], up: 2.0 });
          break;
        case 'dot': {
          const id = e.id + (v.kind || 'burn'),
            old = dots.get(id);
          if (old) {
            old.left = Math.max(old.left, v.time || 2);
            break;
          }
          dots.set(id, {
            e,
            kind: v.kind || 'burn',
            left: v.time || 2,
            d: 0,
            a: 0,
            L: v.kind === 'poison' ? [] : (e.height > 5 ? LICKS : LICK).map(() => G.flames.add(0, 0, 0, 0.8, true, 0)),
          });
          break;
        }
        case 'gift': {
          const g = { e, t: v.time || 1.3, d: 0, n: 0 };
          const s = fx.H.add('b', {
            h: 0.9,
            col: [3.2, 2.0, 0.6],
            step: (h, t, dt) => {
              const b = body(e);
              h.x = b.x;
              h.y = b.h * 0.95 + 0.15 * Math.sin(t * 6);
              h.z = b.z;
              h.ry = t * 5;
              const k = t / g.t;
              h.a = 0.7 + 0.7 * (Math.sin(t * t * 26) > 0 ? 1 : 0);
              g.d -= dt;
              if (g.d <= 0) {
                g.d = 0.32 * (1 - k) + 0.05;
                fx.glow(h.x, h.y + 0.4, h.z, 0.9, C.gold, 0.12, 0.25);
              }
              return t < g.t && !e.dead;
            },
          });
          if (!s) fx.glow(x, 2, z, 1, C.gold, v.time, 0.3);
          break;
        }
        case 'decoy': {
          const kind = S?.hero?.kind || 'p';
          let there = 1;
          /* won meanwhile: he is not needed any more, and goes without his cloud */ fx.H.add(kind, {
            x,
            z,
            h: 2.1,
            col: [2.0, 1.0, 2.4],
            step: (g, t, dt) => {
              if (S?.over) there -= dt * 5;
              g.a = 0.9 * clamp(t * 8) * clamp((v.time - t) * 8 + 0.2) * clamp(there);
              g.ry = 0.3 * Math.sin(t * 5);
              g.x = x + 0.05 * Math.sin(t * 40) * clamp(t / v.time);
              return t < v.time && there > 0;
            },
          });
          later(v.time, () => {
            if (S?.over) return;
            fx.smoke(x, 0.4, z, { n: 14, r: 1.8, a: 0.42, col: [0.42, 0.22, 0.62] });
            fx.motes(x, 0.4, z, { n: 24, r: 1.6, col: C.poison, up: 1.6 });
            fx.ring(x, z, 2.8, C.poison, 0.4, 0.5);
          });
          break;
        }
        case 'wall':
          if (S?.hero) wall(S.hero, v);
          break;
        case 'foeWall':
          wall(e, v);
          break;
        case 'immortal': {
          const c = colOf(e?.side || 'w'),
            hc = e?.side === 'b' ? THEIRS : OURS;
          fx.ring(x, z, 7.5, c, 0.9, 0.9);
          fx.ring(x, z, 4, C.hot, 0.6, 0.6);
          fx.motes(x, 0.2, z, { n: 60, r: 1.6, col: c, up: 5, life: 1.6 });
          fx.flare(x, 1.4, z, 2.2, C.hot, 0.3);
          fx.flash(x, 4, z, c, 110, 0.8, 20);
          G.view.shockwave(x, 1, z, 9, 0.9, 0.9);
          fx.H.add('k', {
            x,
            z,
            h: 7.5,
            col: hc,
            step: (g, t) => {
              g.a = 0.9 * clamp(t * 6) * clamp((1.3 - t) * 2);
              g.y = t * 0.8;
              g.ry = t * 0.8;
              return t < 1.3;
            },
          });
          break;
        }
        case 'rage':
          fx.ring(x, z, 3.6, C.crimson, 0.6, 0.8);
          fx.embers(x, 1, z, { n: 30, r: 0.8, up: 3 });
          fx.flash(x, 3, z, C.crimson, 50, 0.5, 12);
          G.view.shockwave(x, 1, z, 4, 0.5, 0.5);
          break;
        case 'pickup': {
          const h = S?.hero;
          if (!h) break;
          const sx = h.x > 0 ? -14 : 14,
            sz = h.z - 3;
          fx.H.add('p', {
            x: X + sx,
            y: 1.2,
            z: Z + sz,
            h: 0.8,
            col: [1.0, 1.1, 3.4],
            step: (g, t, dt) => {
              const k = clamp(t / 1.15),
                b = body(h),
                e2 = k * k;
              g.x = X + sx + (b.x - X - sx) * e2;
              g.z = Z + sz + (b.z - Z - sz) * e2;
              g.y = 1.2 + Math.sin(k * Math.PI) * 1.6;
              g.ry = t * 8;
              g.a = 1.4;
              g.d = (g.d || 0) - dt;
              if (g.d <= 0) {
                g.d = 0.03;
                fx.motes(g.x, g.y, g.z, { n: 1, r: 0.2, col: [1.4, 1.4, 8], up: 0.4, life: 0.7 });
              }
              if (k >= 1) {
                fx.motes(g.x, 0.8, g.z, { n: 22, r: 0.7, col: [2.2, 2.0, 9] });
                fx.B.burst('stone', g.x, 1.3, g.z, { n: 6, power: 1, size: 0.6 });
              }
              return k < 1;
            },
          });
          break;
        }
        case 'takeback':
          fx.ring(x, z, 6, C.teal, 0.7, 0.7);
          fx.motes(x, 0.2, z, { n: 40, r: 1.6, col: C.teal, up: 3 });
          G.view.shockwave(x, 1, z, 8, 0.8, 0.8);
          break;
        case 'fx':
          if (v.kind === 'cross') {
            for (const q of [1, -1]) fx.slash(x, 1.5, z, 2.6 * q, 1.3, -1.1, 0.42, C.gold, 0.3);
            fx.ring(x, z, 3.4, C.gold, 0.45, 0.5);
            fx.flare(x, 1.5, z, 1.5, C.hot, 0.16);
            fx.sparks(x, 1.5, z, { n: 26, power: 2.8, col: C.gold });
            fx.flash(x, 3, z, C.gold, 40, 0.3, 12);
          } else if (v.kind === 'turk') {
            const tx = X + v.tx,
              tz = Z + v.tz,
              dx = tx - x,
              dz = tz - z,
              l = Math.hypot(dx, dz) || 1;
            fx.S.add({
              a: [x - (dx / l) * 0.3, 1.5, z - (dz / l) * 0.3],
              b: [tx, 1.25, tz],
              w: 0.34,
              col: C.gold,
              k: 0.5,
              kind: 2,
              life: 0.2,
            });
            fx.slash(tx, 1.25, tz, (-dz / l) * 0.7, 0.35, (dx / l) * 0.7, 0.18, C.gold, 0.16);
            fx.sparks(tx, 1.2, tz, { n: 7, dx: dx / l, dz: dz / l, power: 1.4, col: C.gold });
            fx.B.burst('brass', tx, 1.2, tz, { n: 3, power: 1.6, up: 1, spread: 0.2 });
          } // the Automaton: a brass hand
          else if (v.kind === 'stood') {
            fx.slash(x - (v.dx || 0) * 0.6, 1.15, z - (v.dz || 0) * 0.6, -(v.dz || 0) * 1.2, 0, (v.dx || 0) * 1.2, 0.34, STAND, 0.24);
            fx.slash(x - (v.dx || 0) * 0.6, 1.15, z - (v.dz || 0) * 0.6, 0, 1.15, 0, 0.26, STAND, 0.24);
            fx.sparks(x - (v.dx || 0) * 0.5, 1.1, z - (v.dz || 0) * 0.5, {
              n: 18,
              power: 2.2,
              dx: -(v.dx || 0),
              dz: -(v.dz || 0),
              col: STAND,
            });
            fx.ring(x, z, 1.7, STAND, 0.35, 0.5);
          } // the Defender: he took it standing
          else if (v.kind === 'rise') {
            fx.motes(x, 0.1, z, { n: 6 + 5 * v.n, r: 0.7, col: C.gold, up: 2.4 + 0.15 * v.n, life: 1.3 });
            fx.ring(x, z, 1.4 + 0.14 * v.n, C.gold, 0.5, 0.4);
          } else if (v.kind === 'fire') {
            fx.embers(x, 1, z, { n: 16, r: 0.5, up: 2.4 });
            fx.slash(x, 1.1, z, 0, 1.0, 0, 0.5, C.ember, 0.2);
          } else if (v.kind === 'halt') {
            fx.sparks(x, 1.2, z, { n: 26, power: 2.4, col: C.ivory });
            fx.ring(x, z, 2.4, C.ivory, 0.3, 0.4);
          } else if (v.kind === 'spikes') {
            const c = colOf(v.side || 'w');
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * TAU + 0.1;
              fx.slash(x + Math.cos(a) * 1.7, 0.5, z + Math.sin(a) * 1.7, Math.cos(a) * 1.3, 0.5, Math.sin(a) * 1.3, 0.16, c, 0.2);
            }
            fx.ring(x, z, 3.4, c, 0.35, 0.5);
            fx.sparks(x, 0.4, z, { n: 26, power: 3, col: c });
          } else {
            fx.slash(x, 1.2, z, -v.dz * 1.0, 0.5, v.dx * 1.0, 0.24, C.gold, 0.16);
            fx.sparks(x, 1.2, z, { n: 12, power: 2 });
          }
          break;
        case 'chip':
          if (v.kind === 'zugzwang') {
            fx.slash(x, 1.8, z, 0.5, 0, 0, 0.14, C.gold, 0.2);
            fx.sparks(x, 1.6, z, { n: 6, power: 1 });
          }
          break;
        case 'promoRun': {
          const old = runs.get(e.id);
          if (old) {
            old.end(false);
            runs.delete(e.id);
          }
          if (!v.on) break;
          const L = Math.max(3.2, v.z + 1.4 - e.z);
          runs.set(
            e.id,
            Object.assign(
              fx.T.add({ shape: 'run', x: v.x, z: v.z + 1.4 - L, yaw: Math.PI, len: L, w: 3, side: e.side === 'w' ? 'w' : 'b' }, X, Z),
              { e },
            ),
          );
          break;
        }
        case 'lastRank': {
          // eight squares, a light that waits for a pawn
          rank?.end(v.done);
          rank = null;
          if (!v.on) break;
          const z0 = Z + v.z,
            h = fx.T.add({ shape: 'rank', x: 0, z: v.z, len: 0, w: 0, side: 'w', burning: true }, X, Z),
            L = [];
          h.set({ live: 0 });
          let d = 0,
            age = 0,
            go = true;
          for (let i = 0; i < 8; i++)
            later(0.07 * i, () => {
              if (!go) return;
              const x = X - 10.5 + i * 3;
              L.push(fx.D.add(LIGHT, x, z0, 2.6, { life: 1e6, col: dim(C.gold, 0.035), a: 1 }));
              fx.ring(x, z0, 1.7, C.gold, 0.5, 0.5);
              fx.motes(x, 0.1, z0, { n: 9, r: 1.2, col: C.gold, up: 2.6, life: 1.4 });
            });
          rank = {
            update(dt) {
              age += dt;
              const k = vw.S.last?.t / (vw.S.last?.need || 1) || 0;
              h.set({ prog: k, live: Math.min(1, age * 1.3), at: vw.S.hero.rx, there: k > 0 ? 1 : 0 });
              d += dt;
              if (d > 0.05) {
                d = 0;
                fx.motes(X + rr(-11.8, 11.8), 0.1, z0 + rr(-1.3, 1.3), { n: 1, r: 0.2, col: C.gold, up: 1.5 + k * 3, life: 1.5 });
                if (k > 0) {
                  const q = vw.S.hero;
                  fx.motes(X + q.x, 0.2, Z + q.z, { n: 2, r: 0.9, col: C.gold, up: 2.5 + k * 4, life: 0.8 });
                }
              }
            },
            end(done) {
              go = false;
              h.end(!!done);
              for (const l of L) fx.D.kill(l);
            },
          };
          break;
        }
        case 'promote': {
          const c = colOf(e.side),
            hc = e.side === 'b' ? THEIRS : OURS;
          runs.get(e.id)?.end(true);
          runs.delete(e.id);
          fx.S.add({ a: [x, -0.2, z], b: [x, 12, z], w: 3.4, col: c, k: 0.42, kind: 3, life: 0.9 });
          fx.S.add({ a: [x, -0.2, z], b: [x, 8, z], w: 0.7, col: C.hot, k: 0.5, kind: 3, life: 0.45 });
          fx.ring(x, z, 9, c, 0.9, 0.9);
          /* she is what you are meant to see, not the light */ fx.dustRing(x, z, 3.4, { n: 30, a: 0.4 });
          fx.motes(x, 0.2, z, { n: 70, r: 1.8, col: c, up: 6, life: 1.7 });
          fx.crack(x, z, 2.6, { hot: c });
          fx.B.burst(wood(e), x, 1.2, z, { n: 50, power: 4, size: 1.4, spread: 0.6 });
          fx.flash(x, 4, z, c, e.side === 'b' ? 105 : 66, 0.8, 20);
          G.view.shockwave(x, 1, z, 9, 0.8, 0.9);
          fx.H.add('q', {
            x,
            z,
            h: 7,
            col: hc,
            step: (g, t) => {
              g.a = 0.9 * clamp(t * 5) * clamp((1.5 - t) * 2);
              g.y = t * 0.9;
              g.ry = t * 1.2;
              return t < 1.5;
            },
          });
          break;
        }
        case 'favour':
          favour(v);
          break;
        case 'loose':
          home = { v, t: 0, d: 0, p: [0, 0, 0] };
          fx.flare(x, v.at(0)[1], z, 1.0, GREEN, 0.2);
          fx.motes(x, v.at(0)[1] - 0.3, z, { n: 14, r: 0.5, col: GREEN, up: 1.4 });
          break;
        case 'scarfHome':
          home = null;
          fx.ring(x, z, 3.6, C.gold, 0.7, 0.7);
          fx.motes(x, 0.4, z, { n: 44, r: 0.9, col: GREEN, up: 3.2, life: 1.6 });
          fx.flare(x, e.height * 0.8, z, 1.5, GREEN, 0.24);
          fx.flash(x, 3, z, GREEN, 44, 0.6, 12);
          G.view.shockwave(x, 1.2, z, 3.4, 0.5, 0.4);
          break;
        case 'cover':
          if (v.on) chains.add(e, v.of);
          else chains.cut(e);
          break;
        case 'move':
          if (v.move === 'recapture') chains.pulse(e);
          break;
        case 'corner':
          corner(v);
          break;
        case 'triangle':
          shut(v);
          break;
        case 'storm':
          storm(v);
          break;
        case 'paid': {
          const h = body(e),
            p = Math.min(1, v.n / 90),
            y = h.y + h.h * 0.6;
          fx.B.burst('brass', h.x, y, h.z, { n: Math.round(12 + 22 * p), power: 2.6 + p, up: 1.3, spread: 0.3 });
          fx.flare(h.x, y, h.z, 1.2 + p, C.gold, 0.2);
          fx.sparks(h.x, y, h.z, { n: 20 + 24 * p, power: 2.6, col: C.gold });
          fx.ring(h.x, h.z, 2.4 + 1.6 * p, C.gold, 0.4, 0.5);
          fx.flash(h.x, 3, h.z, C.gold, 30 + 40 * p, 0.3, 12);
          break;
        }
        case 'cloud':
          cloud = v.on;
          if (!v.on && S) fx.smoke(x, 0.3, z, { n: 14, r: 1.6, a: 0.4, col: [1.6, 1.6, 1.7] });
          break;
        case 'ult':
          fx.flare(x, 1.6, z, 2.0, C.teal, 0.26);
          fx.ring(x, z, 6, C.teal, 0.7, 0.6);
          fx.motes(x, 0.3, z, { n: 40, r: 1.6, col: C.teal, up: 3.5 });
          fx.flash(x, 3.4, z, C.teal, 60, 0.5, 16);
          G.view.shockwave(x, 1, z, 6, 0.7, 0.55);
          break;
        // ---------------------------------------------------------- the king
        case 'phase':
          fx.ring(X, Z, 13, C.crimson, 1.1, 0.7);
          fx.dustRing(X, Z, 8, { n: 40, a: 0.34 });
          break;
        case 'check':
          fx.ring(x, z, 9, C.crimson, 0.9, 0.7);
          break;
        case 'draw': {
          // he offers a draw (sim/boss.js): his hand comes down, a clock runs around it, and when you have taken it gold dust goes up with you
          if (v.on === 'offer') deal = { e, x, z, t: 0, d: 0, p: 0, left: 1, down: false, h: null };
          if (!deal) break;
          if (v.on === 'open') {
            deal.h = fx.T.add({ shape: 'clock', x: v.x, z: v.z, r: 2.3, len: 1, side: 'w' }, X, Z);
            fx.motes(x, 0.5, z, { n: 16, r: 0.6, col: C.gold, up: 0.9, life: 1.6 });
          } else if (v.on === 'agreed') {
            deal.h?.set({ prog: 1 });
            deal.h?.end(true);
            deal.h = null;
            deal.up = 0.01;
            fx.ring(x, z, 5.4, C.gold, 1.3, 0.55);
            fx.motes(x, 0.5, z, { n: 46, r: 1.5, col: C.gold, up: 2.2, life: 2.2 });
            fx.flash(x, 3.5, z, C.gold, 34, 1.2, 12);
          } else if (v.on === 'declined') {
            deal.h?.end(false);
            if (v.by === 'strike') {
              fx.sparks(x, 0.8, z, { n: 26, power: 2.6, up: 1, col: C.gold });
              fx.ring(x, z, 4.6, C.crimson, 0.5, 0.6);
            }
            fx.dustRing(x, z, 1.6, { n: 14, a: 0.28 });
            deal = null;
          }
          break;
        }
        // ---------------------------------------------------------- one blow for each king (sim/kings.js)
        case 'crown': {
          const y = v.y || 0;
          switch (v.on) {
            case 'off':
              later((v.time || 1) * 0.5, () => {
                const b = body(e);
                fx.flare(b.x, b.h * 1.02, b.z, 1.0, C.gold, 0.35);
                fx.sparks(b.x, b.h, b.z, { n: 10, power: 1.4, col: C.gold });
              });
              break;
            case 'throw':
              crownFly(e, false);
              fx.flare(x, y, z, 1.3, C.gold, 0.16);
              break;
            case 'bounce':
              fx.sparks(x, 1.2, z, { n: 34, power: 3.2, up: 0.9, col: [6.4, 3.4, 0.8] });
              fx.flare(x, 1.2, z, 1.4, C.ember, 0.14);
              fx.flash(x, 2.4, z, C.gold, 34, 0.22, 12);
              fx.dust(x, 0.9, z, { n: 8, r: 1.3, a: 0.36 });
              fx.B.burst('stone', x, 1.1, z, { n: 9, power: 2.2, up: 1.1 });
              G.view.shockwave(x, 1.1, z, 4, 0.35, 0.5);
              G.cam?.shake?.(0.22);
              o.room?.wall?.(v.x, v.z, 3);
              break;
            case 'deflect':
              crownFly(e, true);
              fx.sparks(x, y, z, { n: 60, power: 3.6, up: 1.0, col: [9, 6.6, 2.4] });
              fx.flare(x, y, z, 2.4, C.gold, 0.16);
              fx.ring(x, z, 4.4, C.gold, 0.4, 0.6);
              fx.flash(x, 2.6, z, C.gold, 70, 0.26, 15);
              G.view.shockwave(x, y, z, 7, 0.45, 1.0);
              G.cam?.shake?.(0.5);
              G.input?.rumble?.(0.7, 0.5, 160);
              break;
            case 'hit':
              fx.flare(x, y, z, 3.0, C.gold, 0.2);
              fx.sparks(x, y, z, { n: 70, power: 3.4, up: 1.4, col: [9, 6.0, 1.8] });
              fx.B.burst('brass', x, y, z, { n: 10, power: 3, up: 1.2, size: 1.0 });
              fx.flash(x, y + 1, z, C.gold, 90, 0.4, 20);
              G.view.shockwave(x, y, z, 9, 0.5, 1);
              G.cam?.shake?.(0.7);
              G.input?.rumble?.(1, 0.6, 260);
              break;
            case 'catch':
              fx.flare(x, y, z, 1.1, C.gold, 0.16);
              fx.sparks(x, y, z, { n: 14, power: 1.8, col: C.gold });
              break;
          }
          break;
        }
        case 'seal': {
          const b = body(e);
          if (v.on === 'cover') {
            for (let i = 0; i < 6; i++)
              later(i * 0.13, () => {
                const c = body(e);
                fx.embers(c.x + rr(-0.8, 0.8), 2.4, c.z + rr(-0.6, 0.9), { n: 3, r: 0.5, up: 1.6, life: 0.9 });
              });
            break;
          }
          if (v.on === 'dark') {
            fx.smoke(b.x, 2.0, b.z + 0.8, { n: 12, r: 1.4, a: 0.4, up: 0.8, life: 1.8 });
            fx.dustRing(b.x, b.z, 3, { n: 18, a: 0.24 });
            break;
          }
          if (v.on === 'light') {
            fx.flash(b.x, 4, b.z, [6, 3.4, 1.2], 130, 0.5, 30);
            fx.flare(b.x, 3.2, b.z, 2.6, C.ember, 0.2);
            fx.embers(b.x, 2.6, b.z, { n: 44, r: 1.2, up: 3.4, life: 1.6 });
            G.view.shockwave(b.x, 2.4, b.z, 12, 0.6, 0.8);
            break;
          }
          fx.flash(b.x, 4, b.z, C.ember, 120, 0.5, 24);
          fx.flare(b.x, 4.2, b.z, 2.8, C.ember, 0.24);
          fx.embers(b.x, 3.6, b.z, { n: 90, r: 1.1, up: 5, life: 1.9 });
          fx.smoke(b.x, 5, b.z, { n: 14, r: 1.6, a: 0.5, up: 2.2, life: 2.2 });
          G.view.shockwave(b.x, 3.4, b.z, 9, 0.5, 1);
          G.cam?.shake?.(0.7);
          break;
        }
        case 'blockade': {
          const b = body(e);
          fx.land(b.x, b.z, 4, 3.6, C.crimson);
          const dx = x - b.x,
            dz = z - b.z;
          for (let i = 1; i <= 6; i++)
            later(0.05 * i, () => {
              const px = b.x + (dx * i) / 6,
                pz = b.z + (dz * i) / 6;
              fx.crack(px, pz, 1.5, { a: 0.9 });
              fx.dust(px, 0.2, pz, { n: 5, r: 1.2, a: 0.32 });
            });
          later(0.34, () => {
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * TAU;
              fx.dust(x + Math.cos(a) * 3.1, 0.15, z + Math.sin(a) * 3.1, { n: 2, r: 0.8, a: 0.3, up: 0.6 });
            }
          });
          break;
        }
        case 'stuck': {
          const n = v.on === 'in' ? 3 : v.on === 'out' ? 2 : 1,
            b = body(e),
            dx = x - b.x,
            dz = z - b.z,
            L = Math.hypot(dx, dz) || 1,
            px = x - (dx / L) * 0.7,
            pz = z - (dz / L) * 0.7;
          fx.sparks(px, 1.5, pz, { n: 14 * n * n, dx: -dx / L, dz: -dz / L, power: 1.4 + n * 0.7, up: 0.8, col: [8, 5.6, 2.6] });
          fx.dust(px, 1.2, pz, { n: 5 * n, r: 0.7 + 0.3 * n, a: 0.34 });
          if (v.on === 'in') {
            fx.B.burst('onyx', x + (dx / L) * 0.8, 1.5, z + (dz / L) * 0.8, {
              n: 18,
              dx: dx / L,
              dz: dz / L,
              power: 3.2,
              up: 0.8,
              size: 1.1,
            });
            fx.flare(px, 1.5, pz, 1.8, [9, 7, 4], 0.12);
            fx.flash(px, 2.4, pz, C.ivory, 40, 0.18, 12);
            G.view.shockwave(px, 1.4, pz, 7, 0.45, 0.9);
            G.cam?.shake?.(0.8);
            G.input?.rumble?.(1, 0.4, 260);
          } else {
            const w = battle.get(v.id);
            if (w) w.j = 1.6;
            G.cam?.shake?.(0.1);
          }
          break;
        }
        case 'mate':
          out();
          fx.ring(x, z, 13, C.gold, 1.6, 0.9);
          fx.motes(x, 0.2, z, { n: 80, r: 5, col: C.gold, up: 5, life: 2.6 });
          break;
      }
    },
    update(dt, rdt = dt) {
      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.t += rdt;
        if (g.t > 0.2 || g.e.dead || g.e.phase === 'recover') {
          glints.splice(i, 1);
          continue;
        }
        if (!(rdt > 0)) continue;
        const p = sock(g.e, 'tip');
        fx.flare(p.x, p.y, p.z, g.s, g.col, 0.05, Math.min(1, rdt / 0.05) * 1.3);
      }
      fav?.step(rdt);
      for (const [id, s] of swings) {
        if (!s.ent.mv || s.ent.dash || s.ent.phase !== 'active' || s.ent.dead) {
          s.stop();
          swings.delete(id);
        } else if (s.A && s.A.n > 1 && dt > 0) {
          s.n += dt * (s.A.n > 2 ? 90 : 50);
          while (s.n > 1) {
            s.n--;
            for (const t of [s.tip, s.tip2])
              if (t) {
                t.getWorldPosition(V);
                shed(s.A, V.x, V.y, V.z);
              }
          }
        }
      }
      for (let i = after.length - 1; i >= 0; i--) {
        const a = after[i];
        if ((a.t -= dt) <= 0) {
          after.splice(i, 1);
          a.f();
        }
      }
      for (const [id, d] of dots) {
        const b = body(d.e);
        d.left -= dt;
        d.a += dt;
        if (d.left <= 0 || d.e.dead) {
          for (const f of d.L) f.remove();
          dots.delete(id);
          continue;
        }
        for (let i = 0; i < d.L.length; i++) {
          const f = d.L[i],
            [w, y, q, z] = (d.L.length > 2 ? LICKS : LICK)[i],
            u = w + 0.25 * Math.sin(d.a * 0.9 + i * 2.1);
          f.x = b.x + Math.sin(u) * b.r * q;
          f.y = b.y + b.h * y;
          f.z = b.z + Math.cos(u) * b.r * q;
          f.size = z;
          f.k = clamp(d.left * 3) * 0.6;
        }
        d.d += dt;
        if (d.d > 0.06) {
          d.d = 0;
          const a = R() * TAU;
          if (d.kind === 'poison') {
            fx.P.emit(
              EMBER,
              b.x + Math.cos(a) * b.r,
              b.y + rr(0.2, b.h),
              b.z + Math.sin(a) * b.r,
              0,
              rr(0.5, 1.3),
              0,
              rr(0.4, 0.9),
              0.1,
              0.03,
              C.poison,
              0.9,
              -0.3,
              0.5,
              0,
              0.2,
            );
            if (R() < 0.3) fx.smoke(b.x, b.y + 0.4, b.z, { n: 1, r: 0.8, a: 0.2, col: [0.42, 0.22, 0.62] });
          } else fx.embers(b.x + Math.cos(a) * b.r, b.y + b.h * 0.5, b.z + Math.sin(a) * b.r, { n: 1, r: 0.2, up: 1.8, size: 0.07 });
        }
      }
      for (const [id, b] of battle) {
        b.t += dt;
        if (b.down) {
          b.down += b.now ? rdt * 2.6 : dt;
          b.y = -(b.h || 2.0) * Math.min(1, b.down / 0.8) ** 2;
          if (b.down > 0.8) {
            b.m.removeFromParent();
            battle.delete(id);
            continue;
          }
        } else b.y = -(b.h || 1.9) * (1 - clamp(b.t / 0.28)) ** 3;
        b.j = Math.max(0, (b.j || 0) - dt * 6);
        b.m.position.y = b.y;
        b.m.rotation.z = Math.sin(b.t * 70) * 0.012 * b.j;
        if (b.c.fly) {
          const F = b.c.fly,
            px = X + (b.c.rx ?? b.c.x),
            pz = Z + (b.c.rz ?? b.c.z),
            k = Math.min(1, (b.f = (b.f || 0) + dt) / 0.12);
          b.m.position.x = px;
          b.m.position.z = pz;
          b.m.rotation.x = -(F.dx + F.dz) * 0.1 * k;
          b.m.position.y = b.y + 0.05 + 0.04 * Math.abs(Math.sin(b.f * 46));
          b.m.rotation.z = 0.014 * Math.sin(b.f * 61);
          b.way = (b.way || 0) + F.v * dt;
          if (b.way > 0.9) {
            b.way -= 0.9;
            b.n = (b.n || 0) + 1;
            for (let i = -1; i <= 1; i++) {
              const u = i * F.half * 0.86 + rr(-0.4, 0.4),
                qx = px + F.dz * u - F.dx * 0.4,
                qz = pz + F.dx * u - F.dz * 0.4;
              fx.dust(qx, 0.3, qz, { n: 5, r: 1.5, a: 0.46 });
              fx.sparks(qx + F.dx * 0.9, 0.08, qz + F.dz * 0.9, { n: 9, dx: -F.dx, dz: -F.dz, power: 1.9, up: 0.6, col: [9, 5.4, 2.2] });
              if (b.n % 2) fx.crack(qx, qz, 1.0, { a: 0.7 });
            }
            fx.B.burst('stone', px, 0.15, pz, { n: 8, dx: F.dx, dz: F.dz, power: 2.4, up: 1.2, spread: 1.8 });
            G.cam?.shake?.(0.12);
          }
        }
      }
      for (const q of heads) {
        if (q.t > 7) continue;
        q.t += dt;
        const m = q.m,
          p = m.position,
          r = 0.46;
        q.vy -= 14 * dt;
        p.x += q.vx * dt;
        p.y += q.vy * dt;
        p.z += q.vz * dt;
        if (p.y < r) {
          p.y = r;
          if (q.vy < -2.4) {
            fx.dust(p.x, 0.1, p.z, { n: 4, r: 0.7, a: 0.3 });
            q.vy *= -0.34;
          } else q.vy = 0;
        }
        const f = Math.exp(-(p.y > r + 0.02 ? 0.1 : 0.75) * dt);
        q.vx *= f;
        q.vz *= f;
        if (Math.abs(p.x - X) > 11.5) {
          p.x = X + Math.sign(p.x - X) * 11.5;
          q.vx *= -0.45;
        }
        if (Math.abs(p.z - Z) > 11.5) {
          p.z = Z + Math.sign(p.z - Z) * 11.5;
          q.vz *= -0.45;
        }
        const v = Math.hypot(q.vx, q.vz);
        if (v > 0.05) {
          V.set(q.vz / v, 0, -q.vx / v);
          m.rotateOnWorldAxis(V, (v * dt) / r);
        }
      }
      for (const [id, b] of blades) {
        const r = b.r;
        b.k = clamp(b.k + (b.off ? -dt * 5 : dt * 6));
        if (b.off && b.k <= 0) {
          b.h.end(false);
          blades.delete(id);
          continue;
        }
        b.dir += (Math.max(-1, Math.min(1, (r.om || (r.next || 0) * 0.1) * 5)) - b.dir) * (1 - Math.exp(-dt * 7));
        b.h.set({ x: r.x, z: r.z, yaw: r.ryaw ?? r.yaw, live: b.k, dir: b.dir });
        b.d += dt;
        if (b.d > 0.03) {
          b.d = 0;
          const a = r.yaw + (Math.floor(R() * r.n) * TAU) / r.n,
            sx = -Math.sin(a),
            sz = -Math.cos(a),
            lim = Math.min(
              Math.abs(sx) > 1e-3 ? (12 - r.x * Math.sign(sx)) / Math.abs(sx) : 99,
              Math.abs(sz) > 1e-3 ? (12 - r.z * Math.sign(sz)) / Math.abs(sz) : 99,
            );
          fx.sparks(X + r.x + sx * lim, 0.4, Z + r.z + sz * lim, { n: 3, dx: -sx, dz: -sz, power: 1.6, col: C.ember });
          const q = rr(r.r0, lim);
          fx.embers(X + r.x + sx * q, 0.2, Z + r.z + sz * q, { n: 1, r: 0.2, col: C.crimson, up: 1.0, size: 0.07 });
        }
      }
      if (deal) {
        // his open hand
        const q = deal,
          O = q.e.offer;
        q.t += dt;
        if (!O) {
          q.h?.end(false);
          deal = null;
        } else if (!q.down && q.e.pt > 0.84) {
          q.down = true;
          fx.dustRing(q.x, q.z, 1.9, { n: 26, a: 0.34 });
          fx.dust(q.x, 0.2, q.z, { n: 8, r: 1.2, a: 0.24 });
          G.cam?.shake?.(0.22);
          G.input?.rumble?.(0.4, 0.05, 160);
        } else if (q.h) {
          q.p += (O.p - q.p) * (1 - Math.exp(-dt * 22));
          q.left += (clamp(O.left / 9) - q.left) * (1 - Math.exp(-dt * 8));
          q.h.set({ prog: q.p, len: q.left });
          q.d += dt * (5 + 34 * q.p);
          while (q.d > 1) {
            q.d--;
            fx.motes(q.x, 0.5, q.z, { n: 1, r: 0.95, col: C.gold, up: 0.7 + 1.1 * q.p, life: 1.5 });
          }
        } else if (q.up && S) {
          q.up += dt;
          q.d += dt * 15;
          const h = S.hero;
          while (q.d > 1) {
            q.d--;
            fx.motes(X + h.rx, h.ry, Z + h.rz, { n: 1, r: 1.2, col: C.gold, up: 0.8, life: 1.7 });
          }
        }
      }
      if (home) {
        home.t += dt;
        home.d += dt;
        if (home.d > 0.016) {
          home.d = 0;
          const p = home.v.at(Math.min(1, home.t / home.v.time), home.p);
          fx.motes(X + p[0], p[1], Z + p[2], { n: 2, r: 0.16, col: R() < 0.4 ? C.gold : GREEN, up: 0.3, life: 0.9 });
        }
      }
      for (const [id, r] of runs)
        if (r.e.dead) {
          r.end(false);
          runs.delete(id);
        }
      for (const w of walls.values()) {
        const m = w.m,
          up = w.hit >= 0,
          q = 1 - Math.exp(-dt * (up ? 60 : 16)),
          s = (x) => {
            const y = clamp(x);
            return y * y * (3 - 2 * y);
          };
        w.t += dt;
        const k = up ? Math.min(1.3, w.hit * 26) : s(w.t / 0.3) * (1 - s((w.t - 0.75) / 0.4));
        m.scale.y = 0.07 + 0.93 * k;
        m.position.set(
          m.position.x + (X + (w.e.rx ?? w.e.x) - m.position.x) * q,
          0.008,
          m.position.z + (Z + (w.e.rz ?? w.e.z) - m.position.z) * q,
        );
        if (!up) m.rotation.y += dt * 0.35;
        if (up && (w.hit += Math.max(dt, 0.012)) > 0.15) {
          crumble(m.position.x, m.position.z);
          w.hit = -1;
          w.t = 9;
          if (w.last) {
            m.removeFromParent();
            walls.delete(w.e.id);
            continue;
          }
        }
        if (w.e.dead) {
          m.removeFromParent();
          walls.delete(w.e.id);
        }
      }
      if (S) {
        o.room?.touch?.(S.ents, dt);
        for (const e of S.ents) if (e.side === 'b' || guards.has(e.id)) carrier(e, dt);
        const zk = S.over ? 0 : S.hero.zug || 0;
        if (zk > 0.02 && !S.hero.dead) {
          zug ||= fx.T.add({ shape: 'cone', x: 0, z: 0, r: 1.5, arc: 0.1, side: 'b' }, X, Z);
          zug.set({ x: S.hero.rx, z: S.hero.rz, yaw: -Math.PI * zk, arc: TAU * zk * 0.999, prog: zk, lock: zk > 0.85 });
        } else if (zug) {
          zug.end(false);
          zug = null;
        }
        const h = S.hero,
          f = S.foe && !S.foe.dead ? S.foe : h,
          big = f.height > 5 ? 1.7 : 1;
        let wx = X + f.rx,
          wz = Z + f.rz,
          wide = 0;
        if (note && S.over) {
          note.k = Math.min(1, note.k + rdt * 1.7);
          const c = G.view.camera.position,
            a = 1.15 / Math.max(3, c.y),
            k = note.k * note.k * (3 - 2 * note.k);
          wx += (note.x + (c.x - note.x) * a - wx) * k;
          wz += (note.z + (c.z - note.z) * a - wz) * k;
          wide = 0.55 * k;
        } // (the enemy lies in pieces: the second window through columns and cupboards goes from him to the writing)
        U.gStage.value.set(X + h.rx, Z + h.rz, wx, wz);
        U.gStageK.value.set(1, 6.5 * big, 0, wide);
        cf?.update(dt);
        darkness(rdt, h);
        rank?.update(dt);
        fx.TH.update(dt, S, X, Z);
        fx.Q.update(
          dt,
          h.dead || S.over ? null : S.guide,
          X,
          Z,
          h,
          S.over || h.dead || S.blind
            ? 0
            : S.boss
              ? 0.9
              : S.ents.some((e) => e.side === 'w' && e !== h && !e.dead && e.kind === h.kind)
                ? 0.8
                : 0.8 * far(h),
          S.blind ? null : S.ents,
        );
        if (tri.line && (S.over || h.dead)) corner({ pts: [] });
        hint(h);
        chains.update(dt);
        if (h.owed > 0 && !h.dead && !S.over) {
          tick += dt * (8 + h.owed * 0.5);
          while (tick > 1) {
            tick--;
            const p = sock(h, 'tip');
            fx.embers(p.x, p.y, p.z, { n: 1, r: 0.22, col: R() < 0.5 ? C.gold : C.crimson, up: 1.1, life: 0.7, size: 0.07 });
          }
        }
        if (cloud) {
          cloudT += dt;
          if (cloudT > 0.07) {
            cloudT = 0;
            const a = R() * TAU,
              b = body(h);
            fx.P.emit(
              SMOKE,
              b.x + Math.cos(a) * 0.7,
              0.25,
              b.z + Math.sin(a) * 0.7,
              Math.cos(a) * 0.3,
              0.12,
              Math.sin(a) * 0.3,
              rr(0.8, 1.5),
              0.8,
              1.5,
              [1.8, 1.8, 1.9],
              0.34,
              0,
              1,
              0,
              0.1,
            );
          }
        }
      }
    },
    dispose() {
      cf?.end();
      dark.set(0);
      deal?.h?.end(false);
      deal = null;
      fav?.end();
      off?.();
      chains.dispose();
      for (const q of heads) q.m.removeFromParent();
      heads.length = 0;
      hintT?.end(false);
      hintT = hintC = null;
      tri.line?.end(false);
      for (const c of tri.c.values()) {
        c.off = true;
        fx.D.kill(c.l);
      }
      tri.c.clear();
      rank?.end(false);
      rank = null;
      for (const s of swings.values()) s.stop();
      swings.clear();
      for (const d of dots.values()) for (const f of d.L) f.remove();
      dots.clear();
      for (const w of walls.values()) w.m.removeFromParent();
      walls.clear();
      for (const b of battle.values()) b.m.removeFromParent();
      battle.clear();
      for (const b of blades.values()) b.h.end(false);
      blades.clear();
      after.length = 0;
      for (const g of guards.values()) g.stones?.forEach((m) => m.removeFromParent());
      guards.clear();
      for (const r of runs.values()) r.end(false);
      runs.clear();
      U.gStageK.value.x = U.gStageK.value.w = 0;
      fx.clear();
    },
  };
  function bind(vw) {
    if (vw && !view) {
      view = vw;
      S = vw.S;
    }
  }
  return F;
}
