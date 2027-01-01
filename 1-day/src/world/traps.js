// What holds until somebody hits it. A column falls on whoever stands behind it; what hangs on a pale rope comes down when the rope is cut.
// The fight knows where and when (c.trap on the collider: S2 springs it, draws the floor and hurts whoever stands there); here is what one sees.
import * as THREE from 'three';
import { mesh } from './geo.js';
import { clamp } from '../core/math.js';
import { W, crash, both, twin, FONT } from './blocks.js';
import { CANDLES, rag as empty, sackPrint } from './parts5.js';
import { DUST } from '../fx/particles.js';

const PI = Math.PI,
  TAU = PI * 2,
  rnd = Math.random,
  sin = Math.sin,
  cos = Math.cos;
export const say = (R, kind, x, z, p, more) => {
  const [X, Z] = W(R, x, z);
  R.G.bus?.emit?.('prop', { kind, x: X, z: Z, power: p, ...more });
};
export const on = (list, v) => {
  for (const i of list) {
    i.on = v;
    i.b.dirty = true;
  }
};
const FX = (R) => R.G.fx,
  nearest = (R, x, z) => {
    let b = null,
      bd = 1e9;
    for (const e of R.ents) {
      if (e.dead || e.out) continue;
      const d = Math.hypot((e.rx ?? e.x) - x, (e.rz ?? e.z) - z) - (e.r || 0.5);
      if (d < bd) {
        bd = d;
        b = e;
      }
    }
    return b;
  };
const inside = (R, x, z, r) => R.ents.find((e) => !e.dead && !e.out && Math.hypot((e.rx ?? e.x) - x, (e.rz ?? e.z) - z) < r);

/** something comes down at x z after `time`. prop: goes on the collider that holds it up. fall(k): 0..1 while it falls, land(): it has arrived */
export function trap(R, { x, z, r = 2.2, time = 0.7, dmg = 26, kind = 'trap', name = null, fall = () => {}, land = () => {} }) {
  let t = -1;
  R.anim.push((dt) => {
    if (t < 0 || dt <= 0) return;
    t += dt / time;
    fall(Math.min(1, t));
    if (t >= 1) {
      t = -2;
      land();
      const [X, Z] = W(R, x, z),
        f = FX(R);
      f?.dustRing?.(X, Z, r * 0.7, { n: 26, a: 0.5 });
      R.loose.blast(x, z, r + 2.2, 1.7);
      R.G.view?.shockwave?.(X, 0.6, Z, 4, 0.35, 0.4);
      say(R, kind, x, z, 4, { act: 'land' });
    }
  });
  return {
    trap: { x, z, r, time, dmg, kind, name },
    go() {
      t = 0;
      if (R.quiet) {
        t = -2;
        fall(1);
        land();
      }
    },
  };
}

const q0 = new THREE.Quaternion(),
  q1 = new THREE.Quaternion(),
  eu = new THREE.Euler(),
  v = new THREE.Vector3(),
  ax = new THREE.Vector3();
/** leans what stood at b over by a towards (dx, dz). It turns about the point p */
export function lean(it, b, dx, dz, a, p) {
  q1.setFromAxisAngle(ax.set(dz, 0, -dx), a);
  q0.setFromEuler(eu.set(b.rx, b.ry, b.rz)).premultiply(q1);
  eu.setFromQuaternion(q0);
  it.rx = eu.x;
  it.ry = eu.y;
  it.rz = eu.z;
  v.set(b.x - p[0], b.y - p[1], b.z - p[2]).applyQuaternion(q1);
  it.x = p[0] + v.x;
  it.y = p[1] + v.y;
  it.z = p[2] + v.z;
  it.b.dirty = true;
}
const stand = (it) => ({ x: it.x, y: it.y, z: it.z, rx: it.rx, ry: it.ry, rz: it.rz });
/** it falls the way it was hit; if there is no room for it there, it turns towards the middle until there is */
const fits = (x, z, a, L) => Math.abs(x + sin(a) * L) < 12.2 && Math.abs(z + cos(a) * L) < 12.2;
export const within = (x, z, L) => (dx, dz) => {
  const a = Math.atan2(dx, dz),
    end = (b) => Math.hypot(x + sin(b) * L, z + cos(b) * L);
  for (let i = 0; i < 13; i++) {
    const c = (i ? [a + (i * PI) / 12, a - (i * PI) / 12] : [a]).filter((b) => fits(x, z, b, L)).sort((p, q) => end(p) - end(q));
    if (c.length) return [sin(c[0]), cos(c[0])];
  }
  return [dx, dz];
};

/** something tall falls over. items: R.put; L: how long it lies, w: how wide, foot: how far from the middle it tips over, py: how high (a stump stays), a1: how far it turns */
export function topple(
  R,
  items,
  {
    x,
    z,
    r,
    hw,
    hd,
    hp = 3,
    L = 6,
    w = 1.8,
    foot = 0.6,
    py = 0,
    a1 = PI / 2,
    time = 0.85,
    dmg = 26,
    kind = 'stone',
    what = 'column',
    name = null,
    deb = kind,
    dir = null,
    start = null,
    land = null,
    hitY = 1.4,
    stump = 0,
  },
) {
  let last = null,
    t = -1,
    d = null,
    base = null;
  const pick = dir || within(x, z, L + 0.4);
  const fin = () => {
    t = -2;
    on(items, false);
    land?.(d);
    if (R.quiet) return;
    for (const k of [0.35, 0.65, 0.95]) {
      R.loose.blast(x + d[0] * L * k, z + d[1] * L * k, w + 1.2, 1.5);
      const [X, Z] = W(R, x + d[0] * L * k, z + d[1] * L * k);
      FX(R)?.dust?.(X, 0.3, Z, { n: 16, r: 2.3, a: 0.5, life: 1.7 });
    }
    say(R, what, x + d[0] * L * 0.7, z + d[1] * L * 0.7, 4, { act: 'land' });
  };
  R.anim.push((dt) => {
    if (t < 0 || dt <= 0) return;
    t += dt / time;
    const k = Math.min(1, t),
      a = a1 * (0.06 * Math.min(1, k * 4) + 0.94 * Math.pow(Math.max(0, (k - 0.16) / 0.84), 2.3));
    items.forEach((it, i) => lean(it, base[i], d[0], d[1], a, [x + d[0] * foot, py, z + d[1] * foot]));
    if (t >= 1) fin();
  });
  return R.collider({
    x,
    z,
    ...(hw ? { hw, hd } : { r }),
    hp,
    stump,
    trap: { x, z, r: 2, topple: L, w, time, dmg, kind: what, name, dir: (a, b) => (last = pick(a, b)) },
    prop: {
      kind,
      hit: (dx, dz, p) => {
        for (const i of items) i.sh = Math.min(1, 0.4 + p * 0.13);
        crash(R, deb, x - dx * (r || Math.min(hw, hd)), hitY, z - dz * (r || Math.min(hw, hd)), 4, dx, dz, p * 0.7);
      },
      break: (dx, dz, p) => {
        d = last || pick(dx, dz);
        start?.(d, p);
        base = items.map(stand);
        if (R.quiet) return fin();
        t = 0;
        crash(R, deb, x, hitY, z, 12, dx, dz, p + 1, { size: 1.3 });
        say(R, what, x, z, p, { act: 'crack' });
      },
    },
  });
}

/** the stump stays, the rest comes down */
export function column(R, x, z, { kind = 'column', r = 0.95, hp = 4 } = {}) {
  if (R.level === 1) kind += 'Worn';
  const tall = kind.startsWith('columnTall'),
    H = R.level === 1 ? (tall ? 8.2 : 5.9) : tall ? 9.25 : 6.65,
    k = tall ? 0.8 : 0.72,
    ry = R.level === 1 ? R.rng() * 6 : 0,
    whole = R.put(kind, x, 0, z, { h: 9.5, ry, delay: 0.3 + R.rng() * 0.3 }),
    up = R.put(kind + 'Up', x, 0, z, { h: 9.5 }),
    stub = R.put('stump', x, 0, z, { h: 2, ry: R.rng() * 6 });
  up.on = stub.on = false;
  const bits = [0, 1, 2, 3].map(() => {
      const i = R.put('rubble', x, 0, z, { ry: R.rng() * 6, s: [0.62, 0.42, 0.62], h: 1 });
      i.on = false;
      return i;
    }),
    L = H - 1.5 + k;
  let first = true;
  const c = topple(R, [up], {
    x,
    z,
    r,
    hp,
    L,
    stump: 1.05,
    w: 2.0,
    foot: k * 0.9,
    py: 1.5,
    a1: PI / 2 + Math.asin(Math.min(0.9, 1.3 / (H - 1.5))),
    time: tall ? 1.0 : 0.9,
    what: 'column',
    name: 'Tarrasch Trap',
    kind: 'stone',
    start: () => {
      on([whole], false);
      on([up, stub], true);
    },
    land: (d) => {
      bits.forEach((b, i) => {
        const u = 1.6 + ((i + 0.5) / 4) * (L - 1.4),
          o = (R.rng() - 0.5) * 1.3;
        b.x = clamp(x + d[0] * u + d[1] * o, -12.3, 12.3);
        b.z = clamp(z + d[1] * u - d[0] * o, -12.3, 12.3);
        b.on = true;
        b.b.dirty = true;
      });
      for (let i = 0; i < 6; i++) {
        const u = 1.2 + (i / 5) * (L - 1.0);
        crash(R, 'stone', x + d[0] * u, 0.7, z + d[1] * u, i === 5 ? 16 : 11, d[0] * 0.5 + (rnd() - 0.5), d[1] * 0.5 + (rnd() - 0.5), 2.6, {
          size: i === 5 ? 2.4 : 1.9,
          r: 2.2,
        });
      }
    },
  });
  const h = c.prop.hit;
  c.prop.hit = (dx, dz, p) => {
    if (first) whole.sh = Math.min(1, 0.45 + p * 0.15);
    h(dx, dz, p);
  };
  return c;
}

/** something heavy on a pale rope that runs up into the dark and down again to a post. y: how high it hangs; mid: its middle, where one looks whether it hides somebody (up counts the loop and the chain above it, too: whoever has much of those says it himself). items: [item, height of its own zero above y]. post [x, z] */
export function hang(
  R,
  items,
  {
    x,
    z,
    y = 4.4,
    top = 10.4,
    ry = 0,
    r = 2.2,
    time = 0.72,
    dmg = 26,
    name = null,
    what = 'weight',
    post,
    hp = 2,
    up = 1,
    gone = true,
    hold = 1,
    follow = null,
    land = null,
    see = r + 0.4,
    mid = y + up * 0.5,
  },
) {
  const ghost = { k: 0 };
  let sx = 0,
    sz = 0,
    vx = 0,
    vz = 0,
    t = rnd() * 9,
    down = false,
    cut = -1,
    slack = 0,
    tw = 0,
    free = false,
    fy = 0,
    fv = 0,
    lost = false;
  const list = items.map(([it, oy]) => ({ it, oy, ry: it.ry })),
    rope = R.put('ropeL', x, top, z, { h: 10, delay: 0.42 }),
    LR = (d) => [1, Math.max(0.01, d) / 8, 1];
  const [px, pz] = post,
    line = R.put('ropeL', px, top, pz, { h: 10, delay: 0.42 }),
    it2 = both(R, ['bitt', 'bittRope'], px, pz, { h: 1.6, delay: 0.35 }),
    lowEnd = 1.75;
  line.s = LR(top - lowEnd);
  const sky = [
    [x, z],
    [px, pz],
  ].map(([a, b]) => {
    const o = R.put('ropeL', a, top + 48, b, { h: 10, delay: 0.42, s: LR(48) });
    o.on = false;
    return o;
  }); // nobody has ever seen what they hang from
  const place = (drop = 0) => {
    for (const { it, oy, ry: r0 } of list) {
      const d = top - y - oy;
      it.rx = sx;
      it.rz = sz;
      it.ry = r0 + tw;
      it.x = x + sin(sz) * d;
      it.z = z - sin(sx) * d;
      it.y = Math.max(oy, top - cos(sx) * cos(sz) * d - drop);
      it.b.dirty = true;
    }
    rope.rx = sx;
    rope.rz = sz;
    rope.s = LR(top - y - up + drop);
    rope.b.dirty = true;
    follow?.(list, drop, ghost.k);
  };
  place();
  R.anim.push((dt, g) => {
    const see = g > 0.985 && !lost;
    if (sky[0].on !== see) {
      on([sky[0]], see);
      on([sky[1]], see && line.on);
    }
    if (dt <= 0 || g < 0.98) return;
    t += dt;
    if (down) {
      if (sky[1].on && !line.on) on([sky[1]], false);
      if (free && cut >= 0 && !lost) {
        fv += 38 * dt;
        fy += fv * dt;
        rope.y = top - fy;
        sky[0].y = top + 48 - fy;
        rope.b.dirty = sky[0].b.dirty = true;
        if (fy > top + 48) {
          lost = true;
          on([rope, sky[0]], false);
        }
      } // the roof has gone, nobody holds it any more: under an open sky a rope can't hang from nothing
      if (cut >= 0 && slack > 0) {
        slack = Math.max(0, slack - dt * 0.55);
        rope.rx = sin(t * 5) * 0.09 * slack;
        rope.rz = cos(t * 3.7) * 0.07 * slack;
        rope.b.dirty = true;
      }
      return;
    }
    const w = 1.6;
    vx += (-w * w * sx - vx * 0.3) * dt + sin(t * 0.7) * dt * 0.012;
    vz += (-w * w * sz - vz * 0.3) * dt + cos(t * 0.53) * dt * 0.012;
    sx = clamp(sx + vx * dt, -0.16, 0.16);
    sz = clamp(sz + vz * dt, -0.16, 0.16);
    tw += sin(t * 0.21) * dt * 0.05;
    place();
  });
  const push = (dx, dz, p) => {
    vz += dx * p * 0.05;
    vx -= dz * p * 0.05;
  };
  R.onWall.push((wx, wz, p) => push((x - wx) * 0.03, (z - wz) * 0.03, p));
  {
    const [X, Z] = W(R, x, z),
      un = R.world?.hang?.(Object.assign(ghost, { x: X, z: Z, r: see, y: mid, on: () => !down }));
    if (un) R.bye.push(un);
  } // it never hides who fights
  const tr = trap(R, {
    x,
    z,
    r,
    time,
    dmg,
    kind: what,
    name,
    fall: (k) => {
      const s0 = sx,
        s1 = sz;
      sx *= 1 - k * 0.3;
      sz *= 1 - k * 0.3;
      place(y * k * k);
      line.s = LR(Math.max(0.02, top - lowEnd - y * 1.6 * k));
      line.b.dirty = true;
      void s0;
      void s1;
    },
    land: () => {
      sx = sz = 0;
      place(y);
      for (const l of list) {
        l.it.y = l.oy;
      }
      rope.s = LR(top - 2.6);
      slack = 1;
      cut = 0;
      on([line], false);
      if (gone)
        on(
          items.map((i) => i[0]),
          false,
        );
      land?.(hold);
    },
  });
  const c = R.collider({
    x: px,
    z: pz,
    r: 0.46,
    hp,
    trap: tr.trap,
    prop: {
      kind: 'wood',
      hit: (dx, dz, p) => {
        for (const i of it2) i.sh = Math.min(1, 0.5 + p * 0.12);
        crash(R, 'splint', px - dx * 0.3, 0.8, pz - dz * 0.3, 4, dx, dz, p * 0.7);
        push(dx, dz, p);
        say(R, 'rope', px, pz, p);
      },
      break: (dx, dz, p) => {
        on([it2[1]], false);
        crash(R, 'splint', px, 0.9, pz, 12, dx, dz, p + 1);
        if (!down) {
          down = true;
          say(R, 'rope', px, pz, p + 1, { act: 'cut' });
          tr.go();
        }
        on([it2[0]], false);
        crash(R, 'wood', px, 0.6, pz, 9, dx, dz, p + 1);
      },
    },
  });
  /** what it hangs from lets go: it comes down by itself, the fight knows nothing of it (and it is no trap any more) */
  const drop = () => {
      free = true;
      if (down) return false;
      down = true;
      c.trap = null;
      on([it2[1]], false);
      crash(R, 'splint', px, 1.0, pz, 6, 0, 0, 2);
      say(R, 'rope', px, pz, 3, { act: 'cut' });
      tr.go();
      return true;
    },
    one = { c, push, x, z, drop };
  (R.hung ||= []).push(one);
  return one;
}

// ================================================================== what hangs on them
/** ten candles below, six above, and four hundred pieces of cut glass that have never been still */
export function chandelier(R, x, z, post, { y = 4.9, s = 1.12, lit = true } = {}) {
  const it = ['chandG', 'chandDrops', 'chandCandles'].map((k) => R.put(k, x, y, z, { s, h: 9, delay: 0.4 })),
    fl = CANDLES.filter((_, i) => i % 2 === 0 || i > 9).map((c) => ({
      c,
      f: R.fire(x + c[0] * s, y + c[1] * s, z + c[2] * s, { size: 0.21, big: false, light: false, delay: 0.7 }),
    })),
    li = R.lamp(x, y + 0.4, z, { k: lit ? 74 : 40, r: 15, col: 0xffc883, halo: 0.35 });
  const e2 = new THREE.Euler(),
    p2 = new THREE.Vector3();
  let still = 0;
  return hang(
    R,
    it.map((i) => [i, 0.95 * s]),
    {
      x,
      z,
      y: y - 0.95 * s,
      post,
      r: 2.5,
      time: 0.8,
      dmg: 28,
      name: 'Lasker Trap',
      what: 'chandelier',
      see: 2.4 * s,
      up: 0.95 * s + 2.3 * s,
      mid: y,
      gone: false,
      follow: (l, _, g) => {
        const o = l[0].it;
        if (++still % 2) return;
        for (const { c, f } of fl) {
          f.h.size = 0.21 * (1 - 0.75 * g);
          p2.set(c[0] * s, c[1] * s, c[2] * s).applyEuler(e2.set(o.rx, o.ry, o.rz));
          f.h.x = R.X + o.x + p2.x;
          f.h.y = o.y + p2.y;
          f.h.z = R.Z + o.z + p2.z;
        }
        li.y = o.y + 0.4;
      },
      land: () => {
        on([it[1], it[2]], false);
        {
          const o = it[0];
          o.s = [s * 0.7, s * 0.24, s * 0.58];
          o.y = 0.2;
          o.rx = 0.13;
          o.rz = -0.1;
          o.ry += 0.5;
          o.b.dirty = true;
        }
        li.out = true;
        /* it folds up. (As a whole golden wheel of six metres it lay under the fight for the rest of the evening, and a golden hero on it was not to be found) */ for (const {
          f,
        } of fl) {
          f.out = true;
          f.h.k = 0;
        }
        const [X, Z] = W(R, x, z),
          f = FX(R);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU;
          crash(R, 'brass', x + cos(a) * 1.4, 0.6, z + sin(a) * 1.4, 7, cos(a), sin(a), 2.4, { size: 1.7, r: 1.6 });
          crash(R, 'glass', x + cos(a) * 1.1, 0.8, z + sin(a) * 1.1, 13, cos(a), sin(a), 3.2, { size: 1, r: 0.6 });
        }
        f?.sparks?.(X, 0.7, Z, { n: 90, power: 4.5, up: 1.2, col: [9, 8, 6.5] });
        f?.embers?.(X, 0.4, Z, { n: 30, r: 2, up: 1.6 });
        f?.flash?.(X, 2, Z, [12, 8, 4], 110, 0.22, 18);
        for (let i = 0; i < 9; i++)
          f?.smoke?.(X + (rnd() - 0.5) * 3, 0.4, Z + (rnd() - 0.5) * 3, { n: 1, r: 0.4, a: 0.25, up: 1.1, life: 2.4 });
      },
    },
  );
}

/** the moon of the last act. He is asleep and has been hit by nobody yet */
export function moon(R, K, x, z, post, { y = 3.7, level = 3 } = {}) {
  const rim = R.put('moonRim', x, y, z, { h: 9, delay: 0.4 }),
    back = R.put('moonBack', x, y, z, { h: 9, delay: 0.4 }),
    rope = R.put('moonRope', x, y, z, { h: 9, delay: 0.4 }),
    c = document.createElement('canvas');
  c.width = c.height = 512;
  moonFace(c.getContext('2d'), 512, level);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = twin(K.mats.screen);
  m.color.set(0xffffff);
  m.map = t;
  m.emissive.set(0xffffff);
  m.emissiveMap = t;
  m.emissiveIntensity = [0.85, 0.7, 0.62][level - 1];
  m.roughness = 0.8;
  const f = mesh(new THREE.CircleGeometry(1.265, 56), m);
  f.userData.own = f.userData.ownMat = true;
  f.position.set(x, y, z);
  R.add(f, { delay: 0.4, h: 9 });
  const li = R.lamp(x, y - 0.2, z + 1.6, { k: [40, 34, 26][level - 1], r: 11, col: 0xffe9b8, halo: 0.12 }),
    n = new THREE.Vector3();
  return hang(
    R,
    [
      [rim, 1.3],
      [back, 1.3],
      [rope, 1.3],
    ],
    {
      x,
      z,
      y: y - 1.3,
      post,
      r: 2.0,
      time: 0.72,
      name: 'Légal Trap',
      what: 'moon',
      up: 1.3 + 2.9,
      mid: y,
      follow: (l, drop) => {
        const o = l[0].it,
          k = clamp(drop / (y - 1.3));
        for (const i of l) i.it.rx += -k * k * 1.2;
        f.rotation.set(o.rx, o.ry, o.rz);
        n.set(0, 0, 0.022).applyEuler(f.rotation);
        f.position.set(o.x + n.x, o.y + n.y, o.z + n.z);
        li.y = o.y;
        li.k = Math.max(0, 40 * (1 - k));
      },
      land: () => {
        f.visible = false;
        li.out = true;
        const [X, Z] = W(R, x, z),
          fx = FX(R);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          crash(R, i % 2 ? 'wood' : 'boxwood', x + cos(a) * 0.8, 0.5, z + sin(a) * 0.8, 9, cos(a), sin(a), 2.4, { size: 1.5, r: 1.5 });
        }
        fx?.motes?.(X, 0.6, Z, { n: 70, r: 1.8, col: [7, 5, 2.2], up: 2.6, life: 2.4 });
        fx?.sparks?.(X, 0.5, Z, { n: 40, power: 3, up: 1.3 });
        fx?.flash?.(X, 1.6, Z, [10, 9, 6], 70, 0.25, 14);
      },
    },
  );
}
function moonFace(g, n, level) {
  const c = n / 2,
    q = g.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c * 1.05);
  q.addColorStop(0, '#fff3cf');
  q.addColorStop(0.55, '#f0d596');
  q.addColorStop(1, '#b98f4a');
  g.fillStyle = q;
  g.fillRect(0, 0, n, n);
  let a = 71;
  const r = () => (a = (a * 48271 + 11) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const x = r() * n,
      y = r() * n,
      s = 8 + r() * 34;
    if (Math.abs(x - c) < 110 && y > 150 && y < 400) continue;
    g.fillStyle = `rgba(150,108,48,${0.1 + r() * 0.12})`;
    g.beginPath();
    g.arc(x, y, s, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,244,214,.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x + 1, y + 2, s, 0.3, 2.4);
    g.stroke();
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const L = (w, col, f) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      f();
      g.stroke();
    },
    ink = '#4a2c12';
  // cheeks
  for (const s of [-1, 1]) {
    const k = g.createRadialGradient(c + s * 118, 322, 4, c + s * 118, 322, 62);
    k.addColorStop(0, 'rgba(214,96,58,.50)');
    k.addColorStop(1, 'rgba(214,96,58,0)');
    g.fillStyle = k;
    g.fillRect(0, 0, n, n);
  }
  // eyes, shut; long lashes; brows
  for (const s of [-1, 1]) {
    const x = c + s * 88,
      y = 226;
    g.fillStyle = 'rgba(120,76,30,.28)';
    g.beginPath();
    g.ellipse(x, y - 4, 52, 34, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f3dba2';
    g.beginPath();
    g.ellipse(x, y - 4, 46, 28, 0, PI, TAU);
    g.fill();
    L(9, ink, () => {
      g.moveTo(x - 50, y - 4);
      g.quadraticCurveTo(x, y + 34, x + 50, y - 4);
    });
    for (let i = 0; i < 5; i++) {
      const u = (i - 2) / 2,
        ex = x + u * 40,
        ey = y + 16 - Math.abs(u) * 12;
      L(5, ink, () => {
        g.moveTo(ex, ey);
        g.lineTo(ex + u * 12, ey + 18);
      });
    }
    L(11, ink, () => {
      g.moveTo(x - 46 * s, y - 62);
      g.quadraticCurveTo(x + 6 * s, y - 88, x + 50 * s, y - 56);
    });
  }
  // nose and a smile that knows how it ends
  L(8, ink, () => {
    g.moveTo(c - 14, 196);
    g.quadraticCurveTo(c - 26, 262, c - 34, 306);
    g.quadraticCurveTo(c - 26, 330, c + 2, 324);
    g.quadraticCurveTo(c + 24, 326, c + 28, 306);
  });
  L(10, ink, () => {
    g.moveTo(c - 76, 366);
    g.quadraticCurveTo(c, 424, c + 82, 356);
  });
  L(6, ink, () => {
    g.moveTo(c - 86, 356);
    g.quadraticCurveTo(c - 80, 366, c - 66, 368);
    g.moveTo(c + 74, 348);
    g.quadraticCurveTo(c + 86, 352, c + 92, 344);
    g.moveTo(c - 24, 412);
    g.quadraticCurveTo(c, 422, c + 26, 410);
  });
  if (level === 1) {
    g.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 24; i++) {
      g.strokeStyle = 'rgba(80,60,40,.35)';
      g.lineWidth = 1 + r() * 2.5;
      let x = r() * n,
        y = r() * n;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (r() - 0.5) * 70;
        y += r() * 40;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
}

/** whoever printed the sack has misunderstood the order, or the piece */
export function flourSack(R, K, x, z, post, { y = 3.3 } = {}) {
  const s = 1.0,
    it = [R.put('flour', x, y, z, { s, h: 9, delay: 0.4, ry: 0.12 }), R.put('flourNeck', x, y, z, { s, h: 9, delay: 0.4, ry: 0.12 })],
    c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  elephant(c.getContext('2d'), 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = twin(K.mats.printC);
  m.map = t;
  const f = mesh(sackPrint(), m, { cast: false });
  f.userData.own = f.userData.ownMat = true;
  f.position.set(x, y, z);
  R.add(f, { delay: 0.4, h: 9 });
  const floor = R.put('flourSpill', x, 0, z, { ry: R.rng() * 6, h: 1 }),
    turn = (R.rng() - 0.5) * 1.1,
    rag = R.put('flourRag', x + 0.15, 0, z + 0.1, { ry: turn, h: 1 });
  floor.on = rag.on = false;
  let k = -1;
  const size = (v) => {
    floor.s = [v, 0.25 + 0.75 * v, v];
    floor.b.dirty = true;
  };
  R.anim.push((dt) => {
    if (k < 0 || k >= 1 || !(dt > 0)) return;
    k = Math.min(1, k + dt / 0.22);
    size(0.35 + 0.65 * (1 - (1 - k) * (1 - k)));
  }); // it is thrown out in a fifth of a second
  return hang(
    R,
    it.map((i) => [i, 0]),
    {
      x,
      z,
      y,
      post,
      r: 2.4,
      time: 0.66,
      dmg: 24,
      name: 'Elephant Trap',
      what: 'flour',
      up: 2.6,
      follow: (l) => {
        const o = l[0].it;
        f.rotation.set(o.rx, o.ry, o.rz);
        f.position.set(o.x, o.y, o.z);
      },
      land: () => {
        f.geometry.dispose();
        f.geometry = empty(0.95, 0.95, 26, 26, 0.006);
        f.position.set(x + 0.15, 0, z + 0.1);
        f.rotation.set(0, turn, 0);
        on([floor, rag], true);
        if (R.quiet) {
          k = 1;
          return size(1);
        }
        k = 0;
        size(0.35);
        const [X, Z] = W(R, x, z),
          fx = FX(R),
          P = fx?.P,
          w = [1.62, 1.56, 1.46];
        if (!P) return;
        // out along the floor, flat and fast; up in the middle, and down again; a little of it hangs in the air. After half a second one sees again who stands where
        for (let i = 0; i < 28; i++) {
          const a = ((i + rnd() * 0.9) / 28) * TAU,
            v = 8 + rnd() * 9;
          P.emit(
            DUST,
            X + cos(a) * 0.5,
            0.25,
            Z + sin(a) * 0.5,
            cos(a) * v,
            0.3 + rnd() * 1.1,
            sin(a) * v,
            0.55 + rnd() * 0.45,
            0.6,
            1.7 + rnd() * 1.0,
            w,
            0.78,
            0.8,
            4.4,
          );
        }
        for (let i = 0; i < 26; i++) {
          const a = rnd() * TAU,
            q = rnd();
          P.emit(
            DUST,
            X + cos(a) * q * 0.9,
            0.4 + rnd() * 1.1,
            Z + sin(a) * q * 0.9,
            cos(a) * q * 3.8,
            1.5 + rnd() * 7.5 * (1 - q * 0.8),
            sin(a) * q * 3.8,
            0.65 + rnd() * 0.45,
            1.3,
            2.2 + rnd() * 1.2,
            w,
            0.85,
            5.0,
            2.6,
          );
        }
        for (let i = 0; i < 5; i++)
          fx.smoke(X + (rnd() - 0.5) * 2.6, 0.7 + rnd() * 1.4, Z + (rnd() - 0.5) * 2.6, {
            n: 1,
            r: 1.5,
            col: w,
            a: 0.09,
            up: 0.35,
            life: 2.8,
          });
        crash(R, 'paper', x, 1.0, z, 12, 0, 0, 2.5);
      },
    },
  );
}
function elephant(g, w, h) {
  const ink = '#7a2417';
  g.clearRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(w / 2, h * 0.47, w * 0.4, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(w / 2, h * 0.47, w * 0.375, 0, 7);
  g.stroke();
  g.save();
  g.translate(w / 2 - 6, h * 0.5);
  g.scale(1.02, 1.02);
  g.beginPath();
  g.moveTo(-104, 62);
  g.lineTo(-108, -6);
  g.bezierCurveTo(-112, -62, -62, -82, -10, -78);
  g.bezierCurveTo(16, -78, 30, -84, 46, -92);
  g.bezierCurveTo(74, -104, 108, -86, 112, -52);
  g.bezierCurveTo(116, -20, 112, 10, 116, 34);
  g.bezierCurveTo(118, 50, 132, 48, 134, 36);
  g.lineTo(148, 40);
  g.bezierCurveTo(144, 70, 104, 74, 98, 38);
  g.bezierCurveTo(94, 10, 92, 0, 84, -10);
  g.bezierCurveTo(76, 6, 66, 12, 60, 14);
  g.lineTo(58, 82);
  g.lineTo(22, 82);
  g.lineTo(20, 32);
  g.bezierCurveTo(0, 38, -24, 38, -44, 30);
  g.lineTo(-48, 82);
  g.lineTo(-86, 82);
  g.lineTo(-88, 40);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-108, -8);
  g.quadraticCurveTo(-128, 6, -122, 34);
  g.lineWidth = 6;
  g.stroke();
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(46, -76);
  g.bezierCurveTo(14, -80, 6, -30, 30, -12);
  g.bezierCurveTo(48, -4, 60, -26, 58, -50);
  g.stroke();
  g.beginPath();
  g.arc(86, -54, 5, 0, 7);
  g.fill();
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(98, -2);
  g.quadraticCurveTo(112, 10, 126, 2);
  g.stroke();
  // what he carries: a blanket of squares, and a mitre
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(-76 + i * 13, -68 + j * 13, 13, 13);
  g.globalCompositeOperation = 'source-over';
  g.beginPath();
  g.moveTo(-60, -84);
  g.lineTo(-18, -84);
  g.bezierCurveTo(-8, -112, -26, -130, -39, -146);
  g.bezierCurveTo(-52, -130, -70, -112, -60, -84);
  g.fill();
  g.beginPath();
  g.arc(-39, -152, 7, 0, 7);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-28, -132);
  g.lineTo(-40, -106);
  g.stroke();
  g.globalCompositeOperation = 'source-over';
  g.restore();
  g.font = `700 ${h * 0.082}px ${FONT}`;
  g.fillText('ELEPHANT', w / 2, h * 0.755);
  g.font = `600 ${h * 0.05}px ${FONT}`;
  g.fillText('FINEST FLOUR', w / 2, h * 0.935);
  g.globalCompositeOperation = 'destination-out';
  let a = 9;
  for (let i = 0; i < 700; i++) {
    a = (a * 48271 + 11) % 2147483647;
    const x = a % w;
    a = (a * 48271 + 11) % 2147483647;
    g.globalAlpha = 0.55;
    g.fillRect(x, a % h, 1.6 + (a % 3), 1.4);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

/** three bales on their way up to the loft */
export function haySling(R, x, z, post, { y = 3.6, straw } = {}) {
  const o = { h: 9, delay: 0.4 },
    it = [
      [R.put('hay', x, y, z, { ...o, ry: 0.0 }), 0],
      [R.put('hayTwine', x, y, z, { ...o, ry: 0 }), 0],
      [R.put('hay', x, y + 0.6, z, { ...o, ry: 0.1 }), 0.6],
      [R.put('hayTwine', x, y + 0.6, z, { ...o, ry: 0.1 }), 0.6],
      [R.put('sling', x, y, z, o), 0],
    ];
  return hang(R, it, {
    x,
    z,
    y,
    post,
    r: 2.1,
    time: 0.66,
    name: 'Magnus Smith Trap',
    what: 'hay',
    up: 2.4,
    land: () => {
      for (let i = 0; i < 4; i++)
        straw?.(R, x + (rnd() - 0.5) * 1.6, 0.5 + i * 0.3, z + (rnd() - 0.5) * 1.6, 60, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2, 3);
      crash(R, 'splint', x, 0.6, z, 26, 0, 0, 3, { size: 1.3, r: 2.4 });
      const [X, Z] = W(R, x, z);
      FX(R)?.dust?.(X, 0.5, Z, { n: 26, r: 3, col: [1.6, 1.2, 0.7], a: 0.6, life: 2.2 });
    },
  });
}

/** a ton of bronze. Whoever is under it hears it from inside */
export function bell(R, x, z, post, { y = 3.5 } = {}) {
  const o = { h: 9, delay: 0.4 },
    s = 1.18,
    it = [
      [R.put('bell', x, y, z, { ...o, s }), 0],
      [R.put('bellBand', x, y, z, { ...o, s }), 0],
      [R.put('bellYoke', x, y, z, { ...o, s }), 0],
    ];
  let t = -1,
    k = 0,
    ring = 0;
  const burst = () => {
    t = -1;
    on(
      it.map((i) => i[0]),
      false,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      crash(R, 'brass', x + cos(a) * 0.7, 0.7 + (i % 3) * 0.5, z + sin(a) * 0.7, 6, cos(a), sin(a), 3, { size: 3.4, r: 1.6 });
    }
    crash(R, 'wood', x, 1.8, z, 12, 0, 0, 2);
    const [X, Z] = W(R, x, z);
    FX(R)?.dustRing?.(X, Z, 2, { n: 26, a: 0.45 });
    say(R, 'bell', x, z, 3, { act: 'crack' });
  };
  R.anim.push((dt) => {
    if (t < 0 || dt <= 0) return;
    t += dt;
    k *= Math.exp(-dt * 1.3);
    if ((ring -= dt) <= 0 && t < 1.6) {
      ring = 0.4 + rnd() * 0.12;
      if (inside(R, x, z, 1.4)) {
        k = 0.12;
        say(R, 'bell', x, z, 1.4, { act: 'inside' });
      }
    }
    for (const [i] of it) {
      i.rx = sin(t * 15) * k;
      i.rz = cos(t * 13) * k * 0.8;
      i.b.dirty = true;
    }
    if (t > 1.75) burst();
  });
  const h = hang(R, it, {
    x,
    z,
    y,
    post,
    r: 1.9,
    time: 0.7,
    dmg: 28,
    name: 'Monticelli Trap',
    what: 'bell',
    up: 2.0 * s,
    gone: false,
    land: () => {
      if (R.quiet) {
        on(
          it.map((i) => i[0]),
          false,
        );
        return;
      }
      t = 0;
      k = 0.16;
      ring = 0.5;
      const [X, Z] = W(R, x, z),
        f = FX(R);
      f?.sparks?.(X, 0.2, Z, { n: 50, power: 4 });
      f?.ring?.(X, Z, 5, [5, 4, 2.4], 0.7, 0.5);
      f?.ring?.(X, Z, 8, [4, 3.2, 2], 1.0, 0.3);
      f?.shockwave?.(X, 1, Z, 9, 0.8, 0.5);
    },
  });
  R.onWall.push((_, __, p) => {
    if (t < 0 && p > 2) say(R, 'bell', x, z, 0.8);
  });
  return h;
}

/** five lamps on an iron beam. They have been up there since the tournament before last */
export function rig(R, x, z, post, { y = 5.0, k = 60 } = {}) {
  const o = { h: 9, delay: 0.4, ry: 0.1 },
    it = [
      [R.put('rig', x, y, z, o), 0.55],
      [R.put('rigLamp', x, y, z, { ...o, cast: false }), 0.55],
    ],
    li = R.lamp(x, y - 0.6, z + 0.6, { k, r: 14, col: 0xfff0d0, halo: 0.6 });
  return hang(R, it, {
    x,
    z,
    y: y - 0.55,
    post,
    r: 2.4,
    time: 0.76,
    name: 'Marshall Trap',
    what: 'rig',
    see: 3.4,
    up: 0.85,
    follow: (l) => {
      li.y = l[0].it.y - 0.6;
    },
    land: () => {
      li.out = true;
      const [X, Z] = W(R, x, z),
        f = FX(R);
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) * 0.85;
        crash(R, 'brass', x + u, 0.4, z, 5, (rnd() - 0.5) * 2, rnd() - 0.5, 2.6, { size: 1.8, r: 1.2 });
        crash(R, 'glass', x + u, 0.4, z, 9, 0, 0.6, 2.6, { r: 0.5 });
        f?.flare?.(X + u, 0.5, Z, 0.9, [10, 11, 14], 0.1 + i * 0.02);
      }
      f?.sparks?.(X, 0.5, Z, { n: 110, power: 4.5, col: [9, 10, 13] });
      f?.flash?.(X, 1.6, Z, [9, 11, 14], 130, 0.18, 18);
      let n = 0;
      const tick = (dt) => {
        if (n > 7 || dt <= 0) return;
        if (rnd() < dt * 5) {
          n++;
          const u = (rnd() - 0.5) * 3.6;
          f?.sparks?.(X + u, 0.25, Z, { n: 16, power: 2, col: [7, 9, 14] });
          f?.flash?.(X + u, 0.7, Z, [7, 9, 14], 26, 0.1, 8);
          say(R, 'spark', x + u, z, 1);
        }
      };
      R.anim.push(tick);
    },
  });
}

// ================================================================== what does not fall
/** three of them on one file. Two blows light the fuse. Then it is too late to discuss it */
export function cannon(R, x, z, ry, s = 1, L = 21.5) {
  const dx = sin(ry),
    dz = cos(ry),
    it = [R.put('cannon', x, 0, z, { ry, s, h: 1.6 }), R.put('carriage', x, 0, z, { ry, s, h: 1.6 })],
    T = 0.95;
  it[1].delay = it[0].delay;
  let t = -1,
    back = 0,
    vb = 0,
    wall = -1;
  const f = () => FX(R),
    at = (u, y) => {
      const [X, Z] = W(R, x + dx * u, z + dz * u);
      return [X, y, Z];
    };
  R.loose.add('ironBall', 0, 0, { gone: true, s: 0.9 });
  const lie = (k) => {
    const e = Math.min(1, k),
      B = it[0],
      C = it[1];
    B.x = x - dx * back;
    B.z = z - dz * back;
    C.x = x - dx * back * 0.8;
    C.z = z - dz * back * 0.8;
    B.y = -0.42 * e * s;
    B.rx = -0.1 * e;
    B.rz = 0.55 * e;
    C.rz = -0.12 * e;
    B.b.dirty = C.b.dirty = true;
  };
  const shoot = () => {
    back = 0.01;
    vb = 6.5;
    const [X, Y, Z] = at(1.75 * s, 1.0 * s),
      F = f();
    F?.flare?.(X, Y, Z, 2.6, [16, 9, 3.4], 0.12);
    F?.flash?.(X, 1.9, Z, [14, 8, 3], 240, 0.24, 30);
    F?.sparks?.(X, Y, Z, { n: 90, dx, dz, power: 5.5 });
    for (let i = 0; i < 9; i++) {
      const [a, b, c] = at(2 + i * 0.75, 1.0 * s);
      F?.smoke?.(a, b, c, { n: 4, r: 0.9 + i * 0.16, a: 0.55, up: 0.6, life: 2.6, col: [1.5, 1.44, 1.36] });
    }
    for (let i = 0; i < 12; i++) {
      const [a, b, c] = at(8 + i, 1.0 * s);
      F?.smoke?.(a, b, c, { n: 1, r: 0.4, a: 0.3, up: 0.3, life: 1.5, col: [1.5, 1.44, 1.36] });
    }
    {
      const [a, b, c] = at(L * 0.5 + 1, 1.0 * s);
      F?.slash?.(a, b, c, dx * L * 0.48, 0, dz * L * 0.48, 0.42, [12, 8, 4], 0.14, 0.9);
    }
    R.loose.toss('ironBall', x + dx * 2, 1.0 * s, z + dz * 2, dx * 62, 1.2, dz * 62);
    for (const u of [3, 7, 11, 15]) R.loose.blast(x + dx * u, z + dz * u, 2.6, 1.5, dx, dz);
    R.G.view?.shockwave?.(X, 1, Z, 5, 0.4, 0.5);
    say(R, 'cannon', x + dx * 1.7, z + dz * 1.7, 5, { act: 'shot' });
    wall = 0.26;
  };
  R.anim.push((dt) => {
    if (dt <= 0) return;
    if (t >= 0) {
      t += dt / T;
      const [X, Y, Z] = at(-0.62 * s, 1.14 * s);
      if (rnd() < dt * 60) f()?.sparks?.(X, Y, Z, { n: 4, power: 1.4, up: 1.1, dx: -dx * 0.4, dz: -dz * 0.4 });
      if (rnd() < dt * 12) f()?.smoke?.(X, Y + 0.1, Z, { n: 1, r: 0.25, a: 0.3, up: 1.2, life: 1.0 });
      it[0].sh = 0.35 * t;
      if (t >= 1) {
        t = -2;
        shoot();
      }
    }
    if (vb > 0) {
      back = Math.min(back + vb * dt, 1.5);
      vb = Math.max(0, vb - dt * 13);
      lie(back / 1.1);
      if (vb <= 0) crash(R, 'wood', x - dx * back, 0.5, z - dz * back, 8, -dx, -dz, 1.6);
    }
    if (wall > 0 && (wall -= dt) <= 0) {
      const u = Math.min(
        ...[dx > 0.1 ? (12.6 - x) / dx : dx < -0.1 ? (-12.6 - x) / dx : 99, dz > 0.1 ? (12.6 - z) / dz : dz < -0.1 ? (-12.6 - z) / dz : 99],
      );
      crash(R, 'stone', x + dx * u, 1.1, z + dz * u, 30, -dx, -dz, 3.2, { size: 1.9, r: 2.6 });
      const [X, Y, Z] = at(u - 0.3, 1.1);
      f()?.sparks?.(X, Y, Z, { n: 50, dx: -dx, dz: -dz, power: 4 });
      f()?.flash?.(X, 1.6, Z, [12, 8, 4], 60, 0.14, 12);
      say(R, 'column', x + dx * u, z + dz * u, 3, { act: 'land' });
    }
  });
  return R.collider({
    x,
    z,
    stump: () => ({ x: x - dx * 1.4, z: z - dz * 1.4, r: 0.85 * s }) /* it rolls back and stays there */,
    hw: Math.abs(dx) > 0.7 ? 1.05 * s : 0.62 * s,
    hd: Math.abs(dx) > 0.7 ? 0.62 * s : 1.05 * s,
    hp: 2,
    trap: { x, z, r: 1, topple: L, w: 1.5, time: T, dmg: 30, kind: 'cannon', name: 'Mortimer Trap', dir: () => [dx, dz] },
    prop: {
      kind: 'iron',
      hit: (ax2, az2, p) => {
        for (const i of it) i.sh = 0.6;
        crash(R, 'brass', x - ax2 * 0.6, 1, z - az2 * 0.6, 3, ax2, az2, p * 0.5);
      },
      break: () => {
        if (R.quiet) {
          back = 1.5;
          lie(1);
          return;
        }
        t = 0;
        say(R, 'fuse', x, z, 2);
      },
    },
  });
}

/** a wheel that has been wound up for a hundred years and is only waiting for somebody to take the pawl away */
export function sawWheel(R, x, z, { dir = -1, L = 17 } = {}) {
  const r = 1.36,
    wh = R.put('gearM', x, r + 0.14, z, { h: 3.4, delay: 0.35 }),
    st = both(R, ['wheelStand', 'wheelPawl'], x, z, { h: 2, ry: dir < 0 ? 0 : PI, delay: 0.35 }),
    T = 0.9;
  let t = -1,
    far = 0,
    flat = -1,
    hum = 0,
    side = 1,
    v0 = 0;
  R.anim.push((dt, g) => {
    if (dt <= 0 || g < 0.9) return;
    const f = FX(R);
    if (t === -1) {
      hum += dt;
      wh.rz = 0.012 * sin(hum * 31) * (0.5 + 0.5 * sin(hum * 0.9));
      wh.b.dirty = true;
      return;
    }
    if (t >= 0) {
      t += dt / T;
      const s = t < 0.52 ? 0 : L * Math.pow((t - 0.52) / 0.62, 1.7),
        was = far;
      far = Math.min(L, s);
      const sp = (far - was) / dt;
      wh.rz += dir * -(t < 0.52 ? 30 * t * dt * 1.6 : (sp * dt) / r);
      wh.x = x + dir * far;
      wh.y = r + 0.05 + (far > 0 ? Math.abs(sin(far * 1.9)) * 0.1 : 0.09);
      wh.b.dirty = true;
      const [X, Z] = W(R, wh.x, z);
      f?.sparks?.(X - dir * 0.5, 0.12, Z, { n: far > 0 ? 9 : 3, dx: -dir, dz: 0, power: far > 0 ? 4 : 2.4, col: [12, 8.5, 4] });
      if (far > 0) {
        R.loose.blast(wh.x, z, 1.7, 1.3, dir, 0);
        if (rnd() < dt * 40) f?.dust?.(X, 0.2, Z, { n: 2, r: 0.9, a: 0.3 });
      }
      if (far >= L) {
        t = -3;
        flat = 0;
        v0 = 3.2;
        side = rnd() < 0.5 ? 1 : -1;
        const [A, B] = W(R, x + dir * (L + r), z);
        f?.sparks?.(A, 1.2, B, { n: 80, dx: -dir, dz: 0, power: 5 });
        f?.flash?.(A, 1.6, B, [12, 9, 5], 70, 0.15, 14);
        say(R, 'gear', x + dir * L, z, 4, { act: 'land' });
        crash(R, 'brass', x + dir * (L + r * 0.8), 1.2, z, 12, -dir, 0, 3, { size: 1.3 });
      }
    } else if (flat >= 0) {
      // it lies down the way a coin does: slower and slower, faster and faster
      flat += dt;
      const k = Math.min(1, flat / 1.7),
        a = Math.min(PI / 2, (Math.pow(k, 1.5) * PI) / 2 + 0.05),
        w = 5 + 26 * k * k;
      wh.x = x + dir * (L - Math.min(1.5, v0 * flat * 0.6));
      const ph = flat * w;
      wh.rx = -side * a + (1 - k) * 0.12 * sin(ph);
      wh.rz += dt * 2.4 * (1 - k);
      wh.ry = (1 - k) * 0.1 * cos(ph);
      wh.y = 0.12 + r * cos(a) + 0.03 * Math.abs(sin(ph * 2)) * (1 - k);
      wh.b.dirty = true;
      if (k >= 1) {
        flat = -1;
        wh.rx = (-side * PI) / 2;
        wh.ry = 0;
        wh.y = 0.1;
        const [X, Z] = W(R, wh.x, z);
        f?.dustRing?.(X, Z, 1.5, { n: 20, a: 0.35 });
        say(R, 'gear', wh.x, z, 2, { act: 'rest' });
      }
    }
  });
  return R.collider({
    x,
    z,
    r: 0.95,
    hp: 3,
    trap: { x, z, r: 1, topple: L + 1, w: 1.5, time: T, dmg: 30, kind: 'gear', name: 'Würzburger Trap', dir: () => [dir, 0] },
    prop: {
      kind: 'iron',
      hit: (dx, dz, p) => {
        for (const i of [...st, wh]) i.sh = 0.6;
        crash(R, 'brass', x - dx * 0.8, 1.1, z - dz * 0.8, 3, dx, dz, p);
        say(R, 'gear', x, z, p);
      },
      break: (dx, dz, p) => {
        on(st, false);
        if (R.quiet) {
          t = -3;
          wh.x = x + dir * (L - 1.5);
          wh.y = 0.1;
          wh.rx = -PI / 2;
          wh.b.dirty = true;
          return;
        }
        t = 0;
        crash(R, 'brass', x, 0.6, z, 14, dx, dz, p + 1, { size: 1.2 });
        say(R, 'gear', x, z, p, { act: 'crack' });
      },
    },
  });
}

/** one falls against the next. (ax, az): along the row; put(i): makes the items of the i-th; step: how far apart, h: how high, d: how deep */
export function dominoes(
  R,
  x,
  z,
  { n = 4, step = 1.5, h = 2.28, d = 0.95, axis = [0, 1], make, name = 'Siberian Trap', what = 'cabinet', hp = 3, burst = null },
) {
  const [ax2, az2] = axis,
    pos = Array.from({ length: n }, (_, i) => {
      const u = (i - (n - 1) / 2) * step;
      return { x: x + ax2 * u, z: z + az2 * u, u };
    });
  for (const p of pos) p.it = make(p.x, p.z);
  const half = ((n - 1) / 2) * step + d / 2,
    T = 0.95;
  let s = 1,
    last = null,
    t = -1,
    base = null;
  const dt0 = 0.17,
    one = 0.44;
  const rest = Math.PI / 2 - Math.asin(Math.min(0.95, d / step)),
    touchA = Math.asin(Math.min(1, (step - d) / h));
  const order = () => (s > 0 ? pos : [...pos].reverse()),
    dir = (a, b) => {
      const e = nearest(R, x, z),
        q = e ? ((e.rx ?? e.x) - x) * ax2 + ((e.rz ?? e.z) - z) * az2 : -(a * ax2 + b * az2);
      s = q > 0 ? -1 : 1;
      last = [ax2 * s, az2 * s];
      return last;
    };
  const angle = (i, T2) => {
    const k = (T2 - i * dt0) / one;
    if (k <= 0) return 0;
    const end = i === n - 1 ? PI / 2 : rest;
    return Math.min(
      end,
      i === n - 1
        ? end * Math.pow(Math.min(1, k), 2)
        : k < 0.39
          ? touchA * Math.pow(k / 0.39, 2)
          : touchA + (end - touchA) * Math.min(1, (k - 0.39) / 1.1),
    );
  };
  const place = (T2) =>
    order().forEach((p, i) => {
      const a = angle(i, T2);
      p.it.forEach((it, j) => lean(it, base.get(p)[j], ax2 * s, az2 * s, a, [p.x + (ax2 * s * d) / 2, 0, p.z + (az2 * s * d) / 2]));
    });
  const end = () => {
    t = -2;
    place(9);
    const l = order()[n - 1];
    on(l.it, false);
    burst?.(l.x + ax2 * s * 1.3, l.z + az2 * s * 1.3, ax2 * s, az2 * s);
    if (!R.quiet) say(R, what, l.x + ax2 * s, l.z + az2 * s, 4, { act: 'land' });
  };
  let hits = 0;
  R.anim.push((dt) => {
    if (t < 0 || dt <= 0) return;
    t += dt;
    place(t);
    while (hits < n - 1 && t > hits * dt0 + one * 0.39) {
      hits++;
      const p = order()[hits];
      const [X, Z] = W(R, p.x, p.z);
      FX(R)?.sparks?.(X, 1.7, Z, { n: 14, dx: ax2 * s, dz: az2 * s, power: 2.4, col: [6, 9, 14] });
      say(R, what, p.x, p.z, 2, { act: 'knock' });
    }
    if (t >= T) end();
  });
  // the row stays where it lies: two colliders, one that falls and one that holds
  const L = half + h + 0.2,
    c = R.collider({
      x,
      z,
      hw: Math.abs(ax2) > 0.5 ? half : d / 2 + 0.03,
      hd: Math.abs(ax2) > 0.5 ? d / 2 + 0.03 : half,
      hp,
      trap: { x, z, r: 2, topple: L, w: 1.5, time: T, dmg: 28, kind: what, name, dir },
      prop: {
        kind: 'iron',
        hit: (dx, dz, p) => {
          const e = nearest(R, x, z),
            q = e ? (e.rx ?? e.x) * ax2 + (e.rz ?? e.z) * az2 - (x * ax2 + z * az2) : 0;
          let b = pos[0];
          for (const o of pos) if (Math.abs(o.u - q) < Math.abs(b.u - q)) b = o;
          for (const i of b.it) i.sh = 0.7;
          crash(R, 'brass', b.x - dx * 0.5, 1.2, b.z - dz * 0.5, 4, dx, dz, p * 0.7);
          const [X, Z] = W(R, b.x, b.z);
          FX(R)?.sparks?.(X, 1.4, Z, { n: 12, dx, dz, power: p, col: [6, 9, 14] });
        },
        break: (dx, dz) => {
          if (!last) dir(dx, dz);
          base = new Map(pos.map((p) => [p, p.it.map(stand)]));
          if (R.quiet) return end();
          t = 0;
          hits = 0;
          say(R, what, x, z, 3, { act: 'crack' });
        },
      },
    });
  R.collider({ x, z, hw: Math.abs(ax2) > 0.5 ? half - 0.12 : d / 2 - 0.12, hd: Math.abs(ax2) > 0.5 ? d / 2 - 0.12 : half - 0.12, hp: 99 });
  return c;
}

/** four hundred kilos of theory */
export function bookcase(R, x, z, ry, { s = [0.84, 0.82, 0.92], hp = 4, to = null } = {}) {
  const c = Math.cos(ry),
    q = Math.sin(ry),
    o = { h: 5, delay: 0.3 + R.rng() * 0.2, s },
    it = [],
    turned = Math.abs(q) > 0.7;
  for (const k of [0, PI]) {
    const dx = Math.sin(ry + k) * 0.3,
      dz = Math.cos(ry + k) * 0.3;
    it.push(
      R.put('shelfTall', x + dx, 0, z + dz, { ...o, ry: ry + k, mat: 'woodO' }),
      R.put('shelfTallBooks', x + dx, 0, z + dz, { ...o, ry: ry + k }),
    );
  }
  const len = 1.55 * s[0],
    H = 5.5 * s[1],
    piles = [0, 1, 2].map(() => {
      const i = R.put('bookPile', x, 0, z, { ry: R.rng() * 6, h: 1, s: [1, 0.55, 1] });
      i.on = false;
      return i;
    });
  void c;
  return topple(R, it, {
    x,
    z,
    ...(turned ? { hw: 0.62, hd: len } : { hw: len, hd: 0.62 }),
    hp,
    L: H + 0.4,
    w: 2.7,
    foot: 0.45,
    time: 0.9,
    kind: 'wood',
    what: 'shelf',
    deb: 'paper',
    name: 'Rubinstein Trap',
    hitY: 2.0,
    dir: (dx, dz) => {
      if (to) return to;
      const a = Math.sin(ry),
        b = Math.cos(ry),
        e = nearest(R, x, z),
        k = e ? ((e.rx ?? e.x) - x) * a + ((e.rz ?? e.z) - z) * b : -(dx * a + dz * b);
      return k > 0 ? [-a, -b] : [a, b];
    }, // a shelf falls to the side its books look at
    start: () => {
      for (let i = 0; i < 9; i++)
        R.loose.toss(
          'book',
          x + (R.rng() - 0.5) * 1.4,
          2 + R.rng() * 2.4,
          z + (R.rng() - 0.5) * 1.4,
          (R.rng() - 0.5) * 5,
          1.5,
          (R.rng() - 0.5) * 5,
        );
    },
    land: (d) => {
      piles.forEach((b, i) => {
        const u = 1.4 + i * 1.3,
          o2 = (R.rng() - 0.5) * 1.6;
        b.x = x + d[0] * u + d[1] * o2;
        b.z = z + d[1] * u - d[0] * o2;
        b.on = true;
        b.b.dirty = true;
      });
      for (let i = 0; i < 4; i++) {
        const u = 0.8 + i * 1.1;
        crash(R, 'wood', x + d[0] * u, 0.6, z + d[1] * u, 12, d[0] * 0.6 + (rnd() - 0.5), d[1] * 0.6 + (rnd() - 0.5), 2.6, {
          size: 1.7,
          r: 2.2,
        });
        crash(R, 'paper', x + d[0] * u, 0.8, z + d[1] * u, 12, d[0], d[1], 2.4, { r: 1 });
      }
      for (let i = 0; i < 16; i++) {
        const u = 0.6 + R.rng() * 3.8,
          w = (R.rng() - 0.5) * 2.4;
        R.loose.toss(
          'book',
          x + d[0] * u + d[1] * w,
          0.7,
          z + d[1] * u - d[0] * w,
          d[0] * 3 + (R.rng() - 0.5) * 7,
          2.5 + R.rng() * 3,
          d[1] * 3 + (R.rng() - 0.5) * 7,
        );
      }
    },
  });
}

/** somebody of stone on a pedestal */
export function monument(R, x, z, { k = 'q', s = 3.0, ry = 0, mat = 'marble', name = 'Kieninger Trap', deb = 'marble' } = {}) {
  const PS = 0.82,
    o = { h: 5, delay: 0.35 },
    ped = R.put('pedestal', x, 0, z, { ...o, s: PS }),
    st = R.put('sl_' + k, x, 1.61 * PS, z, { ...o, s, ry, mat }),
    bits = [0, 1].map(() => {
      const i = R.put('rubble', x, 0, z, { ry: R.rng() * 6, s: [0.6, 0.4, 0.6], h: 1 });
      i.on = false;
      return i;
    }),
    L = s + 1.0;
  return topple(R, [st], {
    x,
    z,
    r: 0.92,
    hp: 4,
    L,
    w: 1.8,
    foot: 0.52,
    py: 1.61 * PS,
    a1: PI / 2 + Math.asin(Math.min(0.8, 0.9 / s)),
    time: 0.8,
    kind: 'stone',
    what: 'column',
    name,
    deb,
    hitY: 1.2,
    start: (d) => {
      void d;
    },
    land: (d) => {
      on([ped], false);
      crash(R, 'stone', x, 0.8, z, 22, d[0] * 0.4, d[1] * 0.4, 2.2, { size: 1.8, r: 2 });
      bits.forEach((b, i) => {
        b.x = x + d[0] * i * 0.7;
        b.z = z + d[1] * i * 0.7;
        b.on = true;
        b.b.dirty = true;
      });
      for (let i = 0; i < 5; i++) {
        const u = 1 + (i / 4) * (L - 1);
        crash(R, deb, x + d[0] * u, 0.7, z + d[1] * u, 11, d[0] * 0.5 + (rnd() - 0.5), d[1] * 0.5 + (rnd() - 0.5), 2.6, {
          size: i > 2 ? 2.3 : 1.8,
          r: 1.8,
        });
      }
    },
  });
}
