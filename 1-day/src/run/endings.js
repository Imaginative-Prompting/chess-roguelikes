// The moments a run is remembered by. Their king falls and his army goes down like a wave. A pawn becomes a queen.
// A pawn is taken, and the game goes on without it. All of it happens on the board, with the real pieces.
import { orbit, mix } from '../board/camera.js';
import { STATUE, FIGHTER, RAD, pullOut } from '../board/dive.js';
export { STATUE };
import { compose, statue, TABLE } from '../board/compose.js';
import { rate, signed } from './rating.js';
import { sqX, sqZ, clamp, lerp, smooth, angleDiff, ease as E, TAU } from '../core/math.js';

const GOLD = [2.4, 1.5, 0.5],
  HOT = [3, 2.6, 2];

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax,
    dz = bz - az,
    t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
/** the direction in which a falling statue hits the fewest others: near `want` (radians) if it can */
function freeWay(x, z, len, others, want, spread = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
  let best = want,
    bs = 1e9;
  for (const o of spread) {
    const a = want + o,
      bx = x + Math.cos(a) * (len + 8),
      bz = z + Math.sin(a) * (len + 8);
    let s = Math.abs(o) * 8;
    for (const p of others) {
      const d = segDist(p.x, p.z, x, z, bx, bz);
      if (d < 15) s += (15 - d) * (p.side === 'w' ? 5 : 1.4);
    }
    if (s < bs) {
      bs = s;
      best = a;
    }
  }
  return best;
}

/** A statue tips over the edge of its foot, hits the board, jumps once and rolls. a0: how far it already leans */
async function topple(F, h, ang, { dur = 0.9, delay = 0, a0 = 0, weight = 0.5, roll = 0.6 } = {}) {
  const { G } = F,
    tw = F.tw;
  if (delay) await F.guard(tw.wait(delay));
  const dx = Math.cos(ang),
    dz = Math.sin(ang),
    x0 = h.x,
    z0 = h.z,
    R = RAD[h.kind],
    end = Math.PI / 2 + 0.09,
    r0 = h.ry,
    way = Math.random() < 0.5 ? -1 : 1;
  const put = (a, side = 0) => {
    h.tiltX = dz * a;
    h.tiltZ = -dx * a;
    h.x = x0 + dx * R * (1 - Math.cos(a)) - dz * side;
    h.z = z0 + dz * R * (1 - Math.cos(a)) + dx * side;
    h.y = R * Math.sin(Math.min(a, Math.PI / 2));
  };
  h._put = put;
  await F.guard(tw.to(dur, (_, t) => put(a0 + (end - a0) * (0.12 * t + 0.88 * t ** 3.1))));
  G.bus.emit('piece:land', {
    kind: h.kind,
    side: h.side,
    x: h.x + dx * STATUE[h.kind] * 0.5,
    z: h.z + dz * STATUE[h.kind] * 0.5,
    pace: 1,
    weight,
    fallen: true,
  });
  G.fx?.boardThud?.(h.x + dx * STATUE[h.kind] * 0.55, h.z + dz * STATUE[h.kind] * 0.55, weight * 1.6);
  G.cam.shake(0.12 + weight * 0.45);
  F.guard(
    tw.to(1.5, (_, t) => {
      const b = Math.abs(Math.sin(t * 11)) * Math.exp(-5.5 * t) * 0.11,
        ro = roll * way * (1 - Math.exp(-3 * t));
      h.ry = r0 + ro;
      put(end - b, ro * 6.5);
    }),
  ).catch(() => {});
}

/** his whole army lays itself down, from the king outwards */
function wave(F, cx, cz, army, stay, hero) {
  const lying = [],
    jobs = [],
    list = army.map((h) => ({ h, d: Math.hypot(h.x - cx, h.z - cz) })).sort((a, b) => a.d - b.d);
  for (const { h, d } of list) {
    const out = d < 1 ? Math.random() * TAU : Math.atan2(h.z - cz, h.x - cx),
      ang = freeWay(h.x, h.z, STATUE[h.kind] * 0.85, [...stay, ...lying, ...(hero ? [hero] : [])], out + (Math.random() - 0.5) * 0.5);
    lying.push({ x: h.x + Math.cos(ang) * STATUE[h.kind] * 0.55, z: h.z + Math.sin(ang) * STATUE[h.kind] * 0.55, side: 'b' });
    jobs.push(topple(F, h, ang, { delay: 0.1 + d / 150 + Math.random() * 0.1, dur: 0.5 + STATUE[h.kind] * 0.007, weight: 0.32 }));
  }
  return Promise.all(jobs);
}

/** how steep must we look so that nobody stands in the way? */
function clearPitch(F, x, z, yaw, dist, least = 0.2, skip = [], aim = 12) {
  let p = least;
  const sx = Math.sin(yaw),
    sz = Math.cos(yaw);
  for (const h of F.G.pieces.map.values()) {
    if (skip.includes(h) || !h.visible) continue;
    const dx = h.x - x,
      dz = h.z - z,
      along = dx * sx + dz * sz,
      off = Math.abs(dx * sz - dz * sx);
    if (along > 6 && along < dist * 0.9 && off < 15 + along * 0.1)
      p = Math.max(p, Math.atan((STATUE[h.kind] + 2 - aim) / Math.max(8, along)) + 0.03);
  }
  return Math.min(p, 0.72);
}
/** from where is the view free? near `want`, as low as the others allow -> [yaw, pitch] */
function bestView(F, x, z, want, dist, least, skip, aim, reach = 1.1, cost = 0.22) {
  let b = null;
  for (let i = -10; i <= 10; i++) {
    const yaw = want + (i / 10) * reach,
      p = clearPitch(F, x, z, yaw, dist, least, skip, aim),
      s = p * 1.5 + Math.abs(i / 10) * reach * cost;
    if (!b || s < b.s) b = { yaw, p, s };
  }
  return [b.yaw, b.p];
}
const pillar = (F, x, z, h = 220, w = 26, life = 1.1) => {
  const S = F.G.fx?.S;
  S?.add?.({ a: [x, -0.2, z], b: [x, h, z], w, col: GOLD, k: 1.1, kind: 2, life });
  S?.add?.({ a: [x, -0.2, z], b: [x, h, z], w: w * 0.3, col: HOT, k: 1, kind: 2, life: life * 0.6 });
};

/** where somebody stands on the king who lies there, `u` metres from his foot, with a base of radius `b`: from rim to rim of what is under him -> [height, slope] */
function ridge(P, u, b, a = LYING) {
  const h = (v) => RAD.k + v * Math.cos(a) + P.set.girth('k', v) * Math.sin(a);
  let y = h(u),
    k = 0;
  for (let i = 1; i <= b; i++)
    for (let j = 1; j <= b; j++) {
      const p = h(u - i),
        q = h(u + j),
        m = (p * j + q * i) / (i + j);
      if (m > y) {
        y = m;
        k = (q - p) / (i + j);
      }
    }
  return [y, k];
}
const LYING = Math.PI / 2 + 0.09,
  NECK = 33,
  FELL = Math.PI / 2 - 0.1; // a fallen king rests on the rim of his foot and on his crown; between his collar and his crown there is room for a small one

/** Mate. In the room the little one stands on the fallen giant, and this picture stays while the walls sink: the same two, made of wood, on the board.
 *  He bends down to have a look at him. Then he hops off onto the square, and when he lands their whole army falls. */
export async function kingFalls(F, { room, ft, hero, foe, f }) {
  const { G, run } = F,
    P = G.pieces,
    cx = sqX(f.sq),
    cz = sqZ(f.sq),
    form = run.form;
  F.to('pushout');
  G.ui.hide?.(true);
  G.ui.board(null);
  G.bus.emit('pushout:start', { boss: true });
  if (hero.kind !== form) P.set.become(hero, form);
  P.map.delete(f.sq);
  const others = [...P.map.values()],
    black = others.filter((p) => p.side === 'b'),
    white = others.filter((p) => p.side === 'w');
  const K = ft.sim?.boss?.e,
    ks = ft.state?.enemy || { x: 0, z: -4 },
    at = (ft.sim?.peak?.up && K?.perch) || null,
    d0 = at ? Math.atan2(at.dz, at.dx) : ks.x > 0 ? Math.PI : 0,
    p0 = at || { x: ks.x + Math.cos(d0) * 5.6, y: 3.4, z: ks.z + Math.sin(d0) * 5.6 };
  // on the board he lies the same way. Only our own people make him turn: his own he flattens
  const d1 = freeWay(cx, cz, STATUE.k + 14, white, d0, [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, Math.PI, Math.PI + 0.35, Math.PI - 0.35]),
    turn = ((d1 - d0 + Math.PI * 3) % TAU) - Math.PI,
    dx = Math.cos(d1),
    dz = Math.sin(d1),
    s0 = FIGHTER.k / STATUE.k,
    h0 = FIGHTER[form] / STATUE[form],
    b1 = RAD[form] * 0.82;
  const [y0, k0] = ridge(P, NECK, (b1 * h0) / s0, FELL),
    [y1, k1] = ridge(P, NECK, b1),
    along = RAD.k * (1 - Math.cos(LYING)) + NECK * Math.sin(LYING),
    X1 = cx + dx * (3 + along),
    Z1 = cz + dz * (3 + along);
  const lean = (a, d = d1) => {
    hero.tiltX = Math.sin(d) * a;
    hero.tiltZ = -Math.cos(d) * a;
  };
  const pose = (g) => {
    // g: 0 = as in the room, 1 = as on the board
    const s = Math.exp(lerp(Math.log(s0), 0, g)),
      d = d0 + turn * g,
      up = (p0.y - y0 * s0) * (1 - g) ** 3,
      c = Math.cos(d),
      z = Math.sin(d),
      a = lerp(FELL, LYING, g),
      b = NECK * Math.sin(a) * s;
    hero.s = Math.exp(lerp(Math.log(h0), 0, g));
    hero.x = lerp(cx + p0.x, X1, g);
    hero.z = lerp(cz + p0.z, Z1, g);
    hero.y = lerp(y0, y1, g) * s + up;
    lean(-Math.atan(lerp(k0, k1, g)), d);
    if (foe) Object.assign(foe, { s, x: hero.x - c * b, z: hero.z - z * b, y: RAD.k * s + up, tiltX: z * a, tiltZ: -c * a });
  };
  Object.assign(hero, { visible: true, sy: 1, glowColor: 'ours', gTo: 0, ry: P.rest?.(form, 'w') || 0 });
  if (foe) Object.assign(foe, { visible: true, sy: 1, wear: 1, gTo: 0, glowColor: 'theirs' });
  pose(0);
  // from where do we see all of it: him up there, the king from foot to crown, and the square where he will land
  let cs = -dz,
    cc = dx;
  if (cc < 0) {
    cs = -cs;
    cc = -cc;
  }
  const view = (hit) =>
    compose(
      P,
      [
        { x: X1, z: Z1, y0: y1, y1: y1 + STATUE[form], r: RAD[form] * 0.8, w: 1.2 },
        { x: cx + dx * 22, z: cz + dz * 22, y0: 0, y1: 19, r: 10, w: 0.8, alone: false },
        { x: cx + dx * 53, z: cz + dz * 53, y0: 0, y1: 14, r: 8, w: 1, alone: false },
        { x: cx, z: cz, y0: 0, y1: 16, r: 8, w: 0.7, alone: false },
      ],
      orbit(cx + dx * 29, 21, cz + dz * 29, Math.atan2(cs, cc + 0.3), 0.17, 132, 33),
      {
        reach: 3.1,
        up: 0.5,
        cost: 0.07,
        steps: 31,
        far: 1.2,
        front: 1.5,
        steep: 0.8,
        skip: [hero, foe, ...hit],
        line: { x0: cx + dx * 13, z0: cz + dz * 13, x1: cx + dx * 60, z1: cz + dz * 60 },
      },
    );
  // whoever stands where he lies goes down with him, and whoever would stand between him and us
  const hit = foe ? black.filter((h) => segDist(h.x, h.z, cx + dx * 13, cz + dz * 13, cx + dx * 58, cz + dz * 58) < RAD[h.kind] + 7.5) : [];
  const see = view(hit),
    ex = see.tx + Math.sin(see.yaw) * Math.cos(see.pitch) * see.dist,
    ez = see.tz + Math.cos(see.yaw) * Math.cos(see.pitch) * see.dist,
    ey = see.ty + Math.sin(see.pitch) * see.dist;
  if (foe)
    for (const h of black)
      if (
        !hit.includes(h) &&
        [18, 27, 36, 45, 54].some((u) => {
          const x = cx + dx * u - ex,
            z = cz + dz * u - ez,
            t = ((h.x - ex) * x + (h.z - ez) * z) / (x * x + z * z);
          return t > 0.1 && t < 0.97 && Math.hypot(ex + x * t - h.x, ez + z * t - h.z) < RAD[h.kind] + 1 && lerp(ey, 5, t) < STATUE[h.kind];
        })
      )
        hit.push(h);
  // the same picture, now in wood
  const two = at ? [ft.view.of(ft.sim.hero), ft.view.of(K)].filter(Boolean) : [];
  if (two.length) {
    hero.dissolve = 1;
    if (foe) foe.dissolve = 1;
    const o = { x: cx + p0.x, z: cz + p0.z },
      X = G.fx;
    X?.embers?.(o.x, p0.y + 0.6, o.z, { n: 26, r: 0.9, up: 1.6, life: 1.5, size: 0.06, col: X.C?.gold });
    G.bus.emit('king:wood', { x: o.x, z: o.z });
    await F.guard(
      F.tw.to(0.55, (_, t) => {
        const a = smooth(t * 1.55),
          b = smooth((t - 0.04) * 1.75);
        /* one comes as the other goes: never two of them side by side */ hero.dissolve = 1 - a;
        hero.glow = 0.9 * Math.sin(Math.PI * clamp(t * 0.8 + 0.1));
        if (foe) {
          foe.dissolve = 1 - a;
          foe.glow = 0.5 * Math.sin(Math.PI * t);
        }
        for (const q of two) q.dissolve(b);
      }),
    );
  }
  ft.view?.show?.(false);
  ft.hideHero?.();
  hero.dissolve = 0;
  if (foe) foe.dissolve = foe.glow = 0;
  for (const h of hit) {
    const side = Math.sign((h.z - cz) * dx - (h.x - cx) * dz) || 1,
      a = Math.atan2(side * dx, -side * dz) + ((h.x - cx) * dx + (h.z - cz) * dz > 36 ? -0.35 : 0.35) * side,
      x0 = h.x,
      z0 = h.z,
      u = (h.x - cx) * dx + (h.z - cz) * dz,
      off = side * Math.max(RAD[h.kind] + 9, Math.abs((h.z - cz) * dx - (h.x - cx) * dz));
    F.guard(
      F.tw.to(
        0.5,
        (e) => {
          h.x = lerp(x0, cx + dx * u - dz * off, e);
          h.z = lerp(z0, cz + dz * u + dx * off, e);
        },
        E.out3,
        { delay: 1.05 },
      ),
    )
      .then(() => topple(F, h, a, { dur: 0.55, a0: 0.1, weight: 0.4 }))
      .catch(() => {});
  }
  const t0 = G.time.rt,
    near = () => ({ ...see, yaw: see.yaw + (G.time.rt - t0) * 0.022 }),
    out = pullOut(F, {
      room,
      view: near,
      dur: 2.4,
      dip: -0.24,
      rise: 5,
      sink: [0.04, 0.42],
      bodies: [{ h: hero, x: cx + p0.x, z: cz + p0.z, x1: X1, z1: Z1, s: h0, glow: 0 }],
    });
  F.guard(F.tw.to(2.4, (_, t) => pose(E.io2(clamp((t - 0.05) / 0.8))))).catch(() => {});
  await out;
  pose(1);
  ft.dispose?.();
  room.dispose();
  F.ft = F.room = null;
  G.view.setMode('board');
  F.fast = false;
  if (F.clothK) {
    F.cloth(0, 1.8).catch(() => {});
    await F.wait(1.6);
  } // this you may see
  // so that was the king
  const a0 = -Math.atan(k1),
    bend = (a) => {
      lean(a);
      const q = Math.max(0, a - a0);
      hero.y = y1 + b1 * 0.8 * Math.sin(q);
      hero.x = X1 + dx * q * 3;
      hero.z = Z1 + dz * q * 3;
    };
  await F.guard(F.tw.to(0.42, (e) => bend(lerp(a0, a0 + 0.27, e)), E.io2));
  await F.wait(0.45);
  G.bus.emit('piece:lift', { kind: form, side: 'w', x: X1, z: Z1, pace: 1 });
  await F.guard(
    F.tw.to(
      0.22,
      (e) => {
        bend(lerp(a0 + 0.27, a0 * 0.4, e));
        hero.sy = 1 - 0.1 * e;
      },
      E.io2,
    ),
  );
  const xj = hero.x,
    yj = hero.y,
    zj = hero.z,
    aj = a0 * 0.4;
  await F.guard(
    F.tw.to(0.6, (_, t) => {
      hero.x = lerp(xj, cx, t);
      hero.z = lerp(zj, cz, t);
      hero.y = yj * (1 - t) + 62 * t * (1 - t);
      hero.sy = 1 + 0.08 * Math.sin(Math.PI * clamp(t * 1.5));
      lean(aj * (1 - t) - 0.3 * Math.sin(Math.PI * t) * (1 - t * 0.7));
    }),
  );
  hero.x = cx;
  hero.z = cz;
  hero.y = 0;
  hero.sy = 1;
  hero.tiltX = hero.tiltZ = 0;
  G.bus.emit('piece:land', { kind: form, side: 'w', sq: f.sq, x: cx, z: cz, pace: 1, weight: 1.5 });
  G.cam.shake(0.9);
  G.input.rumble?.(1, 1, 600);
  G.fx?.boardThud?.(cx, cz, 3.2);
  F.guard(
    F.tw.to(0.7, (_, t) => {
      hero.sy = 1 - 0.15 * Math.exp(-5 * t) * Math.cos(t * 14);
    }),
  )
    .then(() => {
      hero.sy = 1;
    })
    .catch(() => {});
  if (foe)
    F.guard(
      F.tw.to(0.8, (_, t) => {
        foe.y = RAD.k + 2.4 * Math.abs(Math.sin(t * 8.5)) * Math.exp(-5 * t);
      }),
    )
      .then(() => {
        foe.y = RAD.k;
      })
      .catch(() => {});
  G.bus.emit('king:fallen', { n: run.level, x: cx, z: cz });
  G.bus.emit('level:won', { n: run.level });
  const lies = foe ? [20, 36, 52].map((u) => ({ x: cx + dx * u, z: cz + dz * u, side: 'b' })) : [],
    down = wave(
      F,
      cx,
      cz,
      black.filter((h) => !hit.includes(h)),
      [...white, ...lies],
      hero,
    );
  for (const w of white) {
    w.glowColor = 'ours';
    w.gTo = 0.55;
  }
  await F.wait(0.35);
  G.ui.hide?.(false);
  G.cam.set(orbit(cx * 0.12, 4, cz * 0.12 + 14, Math.sin(see.yaw) * 0.35, 0.7, 470, 29), 3.4, E.io2);
  const r = rate(G, run, 1);
  G.ui.banner?.('Checkmate', { kind: 'mate', sub: r ? `1–0 · your rating ${r.me} (${signed(r.diff)})` : '' });
  await F.guard(Promise.all([down, F.wait(3.6)]));
  for (const w of white) w.gTo = 0;
  P.map.set(f.sq, hero);
  hero.sq = f.sq;
  P.hero = hero;
  hero.y = 0;
  F.fallen = foe;
  await F.wait(0.5);
}

/** The kings you have beaten stay on the table for the rest of the run, lying down in front of our own losses. at: now, without a flight */
export async function trophy(F, h, n, at = false) {
  const x1 = -144 - n * 3,
    z1 = 54 + n * 26,
    a1 = Math.PI + (n === 1 ? 0.22 : -0.13),
    a = Math.PI / 2 + 0.09,
    s1 = 0.86,
    y1 = -9 + RAD.k * s1;
  h.sq = null;
  h.carry = null;
  const lie = (g) => {
    h.tiltX = Math.sin(g) * a;
    h.tiltZ = -Math.cos(g) * a;
  };
  if (at) {
    Object.assign(h, { x: x1, y: y1, z: z1, s: s1, sy: 1, visible: true, dissolve: 0, wear: 1 });
    lie(a1);
    return;
  }
  const x0 = h.x,
    y0 = h.y,
    z0 = h.z,
    a0 = Math.atan2(h.tiltX, -h.tiltZ),
    turn = ((a1 - a0 + Math.PI * 3) % TAU) - Math.PI;
  h.gTo = 0;
  await F.tw.to(
    2.1,
    (k, t) => {
      h.x = lerp(x0, x1, k);
      h.z = lerp(z0, z1, k);
      h.y = lerp(y0, y1, k) + 46 * Math.sin(Math.PI * clamp(t));
      h.s = lerp(1, s1, k);
      lie(a0 + turn * k);
      h.ry += 0.004;
    },
    E.io3,
    { delay: 0.35 },
  );
  F.G.bus.emit('piece:land', { kind: 'k', side: 'b', x: x1, z: z1, pace: 1, weight: 0.7, rewind: true, fallen: true });
}

/** shifts a view so that its subject stands left of the page that opens on the right */
const aside = (v, share = 0.2) => {
  const w = 2 * v.dist * Math.tan((v.fov * Math.PI) / 360) * (innerWidth / innerHeight) * share;
  v.tx += Math.cos(v.yaw) * w;
  v.tz -= Math.sin(v.yaw) * w;
  return v;
};

/** The run is won: down to the pawn, in the morning, between everything that has fallen. Goes on turning until you choose. */
export async function finale(F) {
  const { G } = F,
    h = G.pieces.hero,
    x = sqX(h.sq),
    z = sqZ(h.sq),
    x0 = h.x,
    z0 = h.z;
  F.cine = true;
  F.sheetDirty = true;
  F.plies.push('1–0');
  F.writeSheet();
  G.ui.hide?.(true);
  await F.guard(G.cam.set(orbit(6, 14, 0, 0.62, 0.2, 300, 30), 3.8, E.io3));
  await F.wait(1.5); // the sun comes up over the board: first we look at that
  await F.guard(
    F.tw.to(
      0.5,
      (e, t) => {
        h.x = lerp(x0, x, e);
        h.z = lerp(z0, z, e);
        h.y = 9 * 4 * t * (1 - t);
      },
      E.io2,
    ),
  );
  G.bus.emit('piece:land', { kind: h.kind, side: 'w', sq: h.sq, x, z, pace: 1, weight: 0.8 });
  h.glowColor = 'ours';
  h.gTo = 0.5;
  pillar(F, x, z, 260, 22, 1.8);
  // into the light: he stands in front of the sun, and we sway a little around him until you choose
  const t0 = G.time.rt,
    y0 = 0.5;
  let p = 0.17;
  const view = () => {
    const t = G.time.rt - t0,
      yaw = y0 + Math.sin(t * 0.11 - 0.5) * 0.3;
    return aside(orbit(x, 13, z, yaw, p, 118, 33));
  };
  const down = [...G.pieces.map.values()].filter((o) => o.side === 'b');
  for (let i = -3; i <= 3; i++) p = Math.max(p, clearPitch(F, x, z, y0 + i * 0.1, 114, 0.17, [h, F.fallen, ...down], 13));
  await F.guard(G.cam.set(view, 4.2, E.io3));
  F.cine = false;
}

/** a new queen: her own people bow to her, one after the other, and the others shrink back */
function bow(F, q) {
  for (const h of F.G.pieces.map.values()) {
    if (h === q || !h.visible) continue;
    const dx = q.x - h.x,
      dz = q.z - h.z,
      l = Math.hypot(dx, dz) || 1,
      mine = h.side === q.side,
      a = mine ? 0.34 : -0.1,
      free = () => {
        h.busy = false;
      };
    h.busy = true;
    h.tiltX = h.tiltZ = 0;
    F.guard(
      F.tw.to(
        mine ? 2.6 : 1.6,
        (_, t) => {
          const k = smooth(t * 4.2) * (1 - smooth((t - 0.66) / 0.34));
          h.tiltX = (dz / l) * a * k;
          h.tiltZ = -(dx / l) * a * k;
        },
        undefined,
        { delay: mine ? 1.5 + l / 300 : 0.3 + l / 500 },
      ),
    ).then(free, free);
  }
}

/** Over her shoulder. She stands at a third of the picture; of all the places behind her the one from which one sees most of her army, and nobody of theirs in between */
function behind(F, h, D = 112, fov = 34) {
  const { G } = F,
    P = G.pieces,
    ours = [...P.map.values()].filter((p) => p !== h && p.visible && p.side === h.side),
    turn = Math.atan(0.5 * Math.tan((fov * Math.PI) / 360) * (innerWidth / innerHeight)),
    back = h.z < 0 ? Math.PI : 0;
  let b = null;
  for (let i = -9; i <= 9; i++)
    for (const s of [-1, 1])
      for (const p of [0.2, 0.28, 0.36]) {
        const a = back + i * 0.13,
          yaw = a + s * turn,
          cx = h.x + Math.sin(a) * D,
          cz = h.z + Math.cos(a) * D,
          want = orbit(cx - Math.sin(yaw) * Math.cos(p) * D, 28, cz - Math.cos(yaw) * Math.cos(p) * D, yaw, p, D, fov);
        const v = compose(P, [statue(h, 6), ...ours.map((o) => ({ ...statue(o, o.kind === 'k' ? 0.5 : 0.22), alone: false }))], want, {
            reach: 0,
            up: 0,
            steps: 1,
            skip: [h],
            front: 0,
          }),
          bad = v.bad + Math.abs(i) * 0.04 + (p - 0.2) * 1.5;
        if (!b || bad < b.bad) b = { ...want, bad, way: -s };
      }
  return b;
}

/** From one view to another, around whoever stands in the middle: a little closer and higher on the way, on the side where neither the candle nor the clock is. A function for a tween; at its end the camera follows `to` */
function around(G, a, to) {
  const m = {},
    d = angleDiff(a.yaw, to().yaw),
    at = (k, turn, out = m) => {
      mix(a, to(), k, out);
      const s = Math.sin(Math.PI * k);
      out.yaw = a.yaw + turn * k;
      out.dist *= 1 - 0.24 * s;
      out.pitch += 0.15 * s;
      return out;
    };
  const cost = (turn) => {
    let c = Math.abs(turn) * 0.12;
    for (let k = 0.1; k < 1; k += 0.1) {
      const o = at(k, turn, {}),
        x = o.tx + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist,
        z = o.tz + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist;
      for (const t of TABLE) c += Math.max(0, t.by + 10 - Math.hypot(x - t.x, z - t.z) + t.R) / 70;
    }
    return c;
  };
  const other = d - Math.sign(d || 1) * TAU,
    turn = Math.abs(other) < 4.4 && cost(other) < cost(d) ? other : d,
    off = turn - d;
  let k = 0;
  G.cam.set(() => (k < 1 ? at(k, turn + (angleDiff(a.yaw, to().yaw) - d)) : to()), 0);
  return (e) => {
    k = e;
    if (off && e >= 1) k = 1;
  };
}

/** A pawn on the last row. (h stands there already) */
export async function crowned(F, h) {
  const { G, run } = F,
    x = h.x,
    z = h.z,
    was = F.cine;
  F.cine = true;
  G.ui.hide?.(true);
  const [yaw, p] = bestView(F, x, z, x > 0 ? -0.5 : 0.5, 130, 0.24, [h], 14);
  G.cam.set(orbit(x, 30, z, yaw, p, 142, 32), 0.9, E.io3);
  await F.wait(0.75);
  G.bus.emit('piece:crown', { x, z, side: h.side });
  h.glowColor = h.side === 'w' ? 'ours' : 'theirs';
  pillar(F, x, z, 260, 24, 1.5);
  await F.guard(
    F.tw.to(
      0.7,
      (e, t) => {
        h.y = 16 * e;
        h.sy = 1 + 0.16 * e;
        h.glow = h.gTo = 0.8 * e;
        h.ry = e * 1.2;
      },
      E.io3,
    ),
  );
  G.pieces.set.become(h, 'q');
  G.bus.emit('piece:promote', { sq: h.sq, kind: 'q', side: h.side });
  await F.guard(
    F.tw.to(
      0.2,
      (e) => {
        h.y = 16 * (1 - e);
        h.sy = 1.16 - 0.24 * e;
      },
      E.in3,
    ),
  );
  G.cam.shake(0.7);
  G.fx?.boardThud?.(x, z, 2.4);
  G.bus.emit('piece:land', { kind: 'q', side: h.side, sq: h.sq, x, z, pace: 1, weight: 1.3 });
  F.guard(
    F.tw.to(0.5, (_, t) => {
      h.sy = 1 - 0.08 * Math.exp(-5 * t) * Math.cos(t * 13);
    }),
  ).catch(() => {});
  h.gTo = 0.06;
  bow(F, h);
  if (run.form !== 'q') run.become('q', 'promotion');
  G.ui.banner?.('Queen', { sub: 'The pawn has crossed the board', kind: 'brilliant' });
  h.y = 0;
  // around her, until we look over her shoulder: she stands big at one side, and beyond her the whole board, and how her army leans towards her
  const v = behind(F, h),
    t0 = G.time.rt;
  await F.guard(
    F.tw.to(
      2.3,
      around(G, { ...G.cam.cur }, () => ({ ...v, yaw: v.yaw + v.way * (G.time.rt - t0) * 0.016 })),
      E.io3,
    ),
  );
  await F.wait(2.7);
  h.gTo = 0;
  G.cam.set(G.board.view, 1.4, E.io3);
  G.ui.hide?.(false);
  F.cine = was;
}

/** Where can the fallen pawn come to lie on the board? Beside whoever stands on his square now, near where he fell (from: seen from the middle, lie: where his head points), and through nobody.
 *  For every direction the best place: [{x, z, lie, bad}] */
function layDown(P, cx, cz, from, lie, foe) {
  const L = [...[...P.map.values()].filter((h) => h.visible).map((h) => [h.x, h.z, RAD[h.kind]]), [cx, cz, foe ? RAD[foe] : 0]],
    H = STATUE.p,
    all = [];
  for (let j = -6; j < 6; j++) {
    let b = null;
    const d = lie + (j / 6) * Math.PI,
      ux = Math.cos(d) * H,
      uz = Math.sin(d) * H;
    for (let i = -6; i < 6; i++) {
      const f = from + (i / 6) * Math.PI,
        x = cx + Math.cos(f) * 21,
        z = cz + Math.sin(f) * 21;
      let bad = Math.abs(i) * 0.07 + Math.abs(j) * 0.07 + (Math.max(0, Math.abs(x + ux) - 122) + Math.max(0, Math.abs(z + uz) - 122)) * 0.1;
      for (const [px, pz, r] of L)
        bad +=
          Math.max(0, r + 6.5 - segDist(px, pz, x, z, x + ux, z + uz)) * 1.5 +
          Math.max(0, r + RAD.p + 1 - Math.hypot(px - x, pz - z)) * 1.5;
      if (!b || bad < b.bad) b = { x, z, lie: d, bad };
    }
    all.push(b);
  }
  return all;
}

/** The last picture: him from the side, and the one who did it, neither before the other. Whoever stood right of him in the room stands there on the board, too, or he would walk right through the picture while we fly out.
 *  o: { cx, cz the square, ux, uz from the enemy to him, lie where his head points, kind of the enemy, skip, yaw from where we look now } -> { x, z, lie, see } */
function lastPicture(P, o) {
  const { cx, cz, ux, uz, kind } = o,
    side = -(ux * Math.cos(o.yaw) - uz * Math.sin(o.yaw)) / (Math.hypot(ux, uz) || 1),
    look = (q, steps, far = 1) => {
      const c = Math.cos(q.lie),
        z = Math.sin(q.lie),
        part = (u, y1, r) => ({ x: q.x + c * u, z: q.z + z * u, y0: 0, y1, r, w: 1.5 }),
        line = { x0: q.x, z0: q.z, x1: q.x + c * STATUE.p, z1: q.z + z * STATUE.p };
      return compose(
        P,
        [part(4, 15, 8), part(21, 11, 6), ...(kind ? [statue({ x: cx, z: cz, kind })] : [])],
        orbit((q.x + c * 13 + cx) / 2, 12, (q.z + z * 13 + cz) / 2, Math.atan2(ux * 0.4 + 0.25, uz * 0.4 + 0.9), 0.24, 150, 33),
        {
          reach: 2.6,
          up: 0.4,
          cost: 0.12,
          steps,
          far,
          front: 0.8,
          skip: o.skip,
          line,
          order: kind ? { a: 2, b: 0, side, cost: 1.5 } : null,
        },
      );
    };
  let best = null,
    least = 1e9;
  for (const q of layDown(P, cx, cz, Math.atan2(uz, ux), o.lie, kind)) {
    const b = q.bad + look(q, 7).bad;
    if (b < least) {
      least = b;
      best = q;
    }
  }
  return { x: best.x, z: best.z, lie: best.lie, see: look(best, 21, 1.15) };
}

/** Taken. The one who did it stands on your square; you are lifted off the board, and the game goes on without you. */
export async function taken(F) {
  const { G, run, game } = F,
    c = F.last,
    P = G.pieces;
  if (!c) return;
  const { room, ft, hero, foe, f } = c,
    cx = sqX(f.sq),
    cz = sqZ(f.sq);
  F.cine = true;
  G.ui.hide?.(true);
  if (F.clothK) F.cloth(0, 2.4).catch(() => {});
  await F.wait(0.5);
  const body = ft.view?.of?.(ft.sim?.hero)?.lies?.(),
    hs = body ? { x: body.x - body.ux * 0.75, z: body.z - body.uz * 0.75 } : ft.state?.hero || { x: 0, z: 3 },
    es = ft.state?.enemy || { x: 0, z: -3 };
  let ux = hs.x - es.x,
    uz = hs.z - es.z;
  const L = Math.hypot(ux, uz) || 1;
  ux /= L;
  uz /= L;
  if (L < 0.1) {
    ux = 0.6;
    uz = 0.8;
  }
  if (body) {
    const X = cx + body.x,
      Z = cz + body.z;
    G.fx?.dust?.(X, 0.5, Z, { n: 16, r: 1.1, a: 0.34 });
    G.fx?.embers?.(X, 0.5, Z, { n: 30, r: 0.8, up: 1.5, life: 1.7 });
    G.fx?.debris?.('boxwood', X, 0.6, Z, { n: 10, power: 1.6, up: 1.4, size: 0.8, spread: 0.5 });
  }
  P.map.delete(hero.sq);
  if (hero.kind !== 'p') P.set.become(hero, 'p');
  ft.view?.show?.(false);
  P.map.delete(f.sq);
  if (foe) Object.assign(foe, { visible: true, y: 0, tiltX: 0, tiltZ: 0, dissolve: 0, sy: 1, glow: 0, gTo: 0 });
  const a = Math.PI / 2 + 0.09,
    lie = body && (body.ux || body.uz) ? Math.atan2(body.uz, body.ux) : Math.atan2(uz, ux); // the wooden piece lies where the body fell, and as it fell (S3)
  Object.assign(hero, {
    visible: true,
    y: RAD.p * 0.063,
    tiltX: Math.sin(lie) * a,
    tiltZ: -Math.cos(lie) * a,
    dissolve: 0,
    sy: 1,
    glow: 0,
    gTo: 0,
  });
  const k = FIGHTER[f.enemy] / STATUE[f.enemy],
    E1 = lastPicture(P, { cx, cz, ux, uz, lie, kind: foe && f.enemy, skip: [hero, foe], yaw: G.cam.cur.yaw }),
    see = E1.see,
    turn = angleDiff(lie, E1.lie);
  const out = pullOut(F, {
    room,
    view: see,
    dur: 2.6,
    swing: -0.25,
    high: true,
    sink: [0, 0.34],
    bodies: [
      { h: hero, x: cx + hs.x, z: cz + hs.z, x1: E1.x, z1: E1.z, s: ((body ? 0.84 : 1) * FIGHTER.p) / STATUE.p },
      ...(foe ? [{ h: foe, x: cx + es.x, z: cz + es.z, x1: cx, z1: cz, s: k }] : []),
    ],
  });
  // he lies there and grows, and on the way he rolls to where nobody stands. As long as there are walls he stays between them
  const roll = (_, t = 0) => {
    const s = hero.s,
      g = smooth((t - 0.06) / 0.72),
      d = lie + turn * g,
      w = 1 - smooth((t - 0.32) / 0.3),
      ex = Math.cos(d) * STATUE.p * s,
      ez = Math.sin(d) * STATUE.p * s;
    hero.y = RAD.p * s;
    hero.tiltX = Math.sin(d) * a;
    hero.tiltZ = -Math.cos(d) * a;
    if (w <= 0) return;
    const over = (v, e) => {
      const r = RAD.p * s,
        q = 5.5 * s;
      return Math.max(0, v + r - 11.7, v + e + q - 11.7) - Math.max(0, r - v - 11.7, q - v - e - 11.7);
    };
    hero.x -= over(hero.x - cx, ex) * w;
    hero.z -= over(hero.z - cz, ez) * w;
  };
  F.guard(F.tw.to(2.6, roll)).catch(() => {});
  await out;
  roll(0, 1);
  ft.dispose?.();
  room.dispose();
  F.ft = F.room = null;
  G.view.setMode('board');
  if (foe) {
    P.map.set(f.sq, foe);
    foe.sq = f.sq;
  }
  P.hero = null;
  if (run.robbed && foe) P.set.thief = foe;
  game.pos?.setHero(-1);
  G.bus.emit('hero:taken', { x: hero.x, z: hero.z, by: f.enemy });
  await F.wait(1.25);
  // a hand we never see picks it up and puts it with the others
  const x0 = hero.x,
    z0 = hero.z,
    i = (hero.slot = P.slot('w')),
    x1 = -(152 + Math.floor(i / 8) * 21),
    z1 = -(104 - (i % 8) * 21);
  P.taken.w.push(hero);
  hero.sq = null;
  const tx = hero.tiltX,
    tz = hero.tiltZ,
    r0 = hero.ry;
  G.cam.set(aside(orbit(x1 + 4, 6, z1, -0.62, 0.2, 128, 33)), 2.5, E.io3);
  G.bus.emit('piece:lift', { kind: 'p', side: 'w', x: x0, z: z0, pace: 1.2 });
  await F.guard(
    F.tw.to(
      1.9,
      (e, t) => {
        hero.x = lerp(x0, x1, e);
        hero.z = lerp(z0, z1, e);
        hero.y = lerp(RAD.p, -9, e) + 58 * Math.sin(Math.PI * clamp(t)) ** 0.8;
        const q = 1 - smooth(t * 1.7);
        hero.tiltX = tx * q;
        hero.tiltZ = tz * q;
        hero.s = lerp(1, 0.86, e);
        hero.ry = r0 + e * 1.5;
      },
      E.io3,
    ),
  );
  Object.assign(hero, { x: x1, z: z1, y: -9, tiltX: 0, tiltZ: 0 });
  G.fx?.boardThud?.(x1, z1, 0.5);
  G.bus.emit('piece:land', { kind: 'p', side: 'w', x: x1, z: z1, pace: 1, weight: 0.5 });
  await F.wait(0.9);
  F.cine = false;
}

/** behind the last page they play on */
export async function without(F) {
  const { G, game } = F,
    mine = F.game;
  try {
    for (let n = 0; n < 16; n++) {
      await F.wait(n ? 1.7 : 0.9);
      const rec = game.turn === 'w' ? await F.guard(game.hold()) : await F.guard(game.enemyReply({ noHero: true }));
      if (F.game !== mine || F.name !== 'gameover' || !rec || rec.kingStands) return;
      if (rec.pass) continue;
      F.scribe(rec);
      G.bus.emit('board:move', { ...rec, during: 'after' });
      await F.guard(G.pieces.move(rec, { pace: 1.25 }));
      F.writeSheet();
    }
  } catch {
    /* somebody pressed Again */
  }
}
