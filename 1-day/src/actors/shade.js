// FIRES THROW SHADOWS. There is one light with a real shadow map, the big one. The fires, the lamps and the flash of a blow lie on the floor without knowing that somebody stands in the way.
// So everybody who fights is told to the floors and walls as a handful of soft pills, taken from his real bones: whoever looks from the stone towards the flame sees how much of it they hide
// (patch.js: gFireShade, for every material that stands still). The two who fight come first; from the third on only where there is time for it.
import { U } from '../render/patch.js';
import { qrot } from './rig.js';

const FIGS = 4,
  PILLS = 8,
  TIER = { low: [0, 0], medium: [2, 4], high: [4, 8], ultra: [4, 8] };
// an end: [bone, x, y, z, thickness] in metres of the model as it was carved. 'mid' = between two bones. SKIRT and CAPE are worked out
const legs = (r0, r1) => [
    [
      ['legR', 0, 0.02, 0, r0],
      ['footR', 0, 0, -0.03, r1],
    ],
    [
      ['legL', 0, 0.02, 0, r0],
      ['footL', 0, 0, -0.03, r1],
    ],
  ],
  one = (r0, r1) => [
    ['legR+legL', 0, 0.02, 0, r0],
    ['footR+footL', 0, 0, -0.03, r1],
  ],
  SKIRT = [['SKIRT']],
  CAPE = [['CAPE']];
const BODY = {
  p: {
    trunk: [
      ['hips', 0, -0.1, 0, 0.16],
      ['chest', 0, 0.12, 0, 0.19],
    ],
    head: [
      ['neck', 0, 0.02, 0, 0.07],
      ['head', 0, 0.19, 0, 0.165],
    ],
    legs: legs(0.085, 0.08),
    one: one(0.17, 0.15),
    arm: [
      ['wp', 0, 0, -1.4, 0.022],
      ['wp', 0, 0, 0.7, 0.022],
    ],
    more: [
      [
        ['sh', 0, -0.12, 0, 0.2],
        ['foreL', 0, 0, 0, 0.09],
      ],
      [
        ['armR', 0, 0, 0, 0.07],
        ['handR', 0, 0, 0, 0.065],
      ],
      [
        ['armL', 0, 0, 0, 0.07],
        ['foreL', 0, 0, 0, 0.065],
      ],
    ],
  },
  n: {
    trunk: [
      ['hips', 0, -0.1, 0, 0.21],
      ['chest', 0, 0.18, 0, 0.27],
    ],
    head: [
      ['neck', 0, 0.02, 0, 0.17],
      ['head', 0, -0.02, -0.16, 0.12],
    ],
    legs: legs(0.12, 0.085),
    one: one(0.22, 0.18),
    arm: [
      ['wp', 0, 0, -1.15, 0.035],
      ['wp', 0, 0, 0.7, 0.03],
    ],
    more: [
      [
        ['wp', 0, -0.34, -1.18, 0.09],
        ['wp', 0, 0.24, -1.18, 0.07],
      ],
      [
        ['armR', 0, 0, 0, 0.09],
        ['handR', 0, 0, 0, 0.09],
      ],
      [
        ['armL', 0, 0, 0, 0.09],
        ['handL', 0, 0, 0, 0.09],
      ],
    ],
  },
  b: {
    trunk: [
      ['hips', 0, 0, 0, 0.16],
      ['chest', 0, 0.22, 0, 0.2],
    ],
    head: [
      ['head', 0, 0.08, 0, 0.13],
      ['head', 0, 0.48, 0, 0.05],
    ],
    one: SKIRT,
    legs: [SKIRT],
    arm: [
      ['wp', 0, 0, -1.4, 0.03],
      ['wp', 0, 0, 0.3, 0.025],
    ],
    more: [
      [
        ['armR', 0, 0, 0, 0.09],
        ['handR', 0, 0, 0, 0.08],
      ],
      [
        ['armL', 0, 0, 0, 0.09],
        ['handL', 0, 0, 0, 0.08],
      ],
      CAPE,
    ],
  },
  r: {
    trunk: [
      ['hips', 0, 0.02, 0, 0.36],
      ['chest', 0, 0.36, 0, 0.52],
    ],
    head: [
      ['head', 0, 0.05, 0, 0.42],
      ['head', 0, 0.42, 0, 0.42],
    ],
    legs: legs(0.2, 0.24),
    one: one(0.36, 0.36),
    arm: [
      ['foreR', 0, 0, 0, 0.17],
      ['handR', 0, -0.16, 0, 0.21],
    ],
    more: [
      [
        ['foreL', 0, 0, 0, 0.17],
        ['handL', 0, -0.16, 0, 0.21],
      ],
      [
        ['armR', 0, 0, 0, 0.15],
        ['foreR', 0, 0, 0, 0.16],
      ],
      [
        ['armL', 0, 0, 0, 0.15],
        ['foreL', 0, 0, 0, 0.16],
      ],
    ],
  },
  q: {
    trunk: [
      ['hips', 0, 0, 0, 0.14],
      ['chest', 0, 0.24, 0, 0.17],
    ],
    head: [
      ['head', 0, 0.08, 0, 0.13],
      ['head', 0, 0.28, 0, 0.17],
    ],
    one: SKIRT,
    legs: [SKIRT],
    arm: [
      ['wp', 0, 0, -1.0, 0.022],
      ['wp', 0, 0, 0, 0.03],
    ],
    more: [
      [
        ['wq', 0, 0, -1.0, 0.022],
        ['wq', 0, 0, 0, 0.03],
      ],
      [
        ['armR', 0, 0, 0, 0.06],
        ['handR', 0, 0, 0, 0.06],
      ],
      [
        ['armL', 0, 0, 0, 0.06],
        ['handL', 0, 0, 0, 0.06],
      ],
      CAPE,
    ],
  },
  k: {
    trunk: [
      ['hips', 0, 0, 0, 0.36],
      ['chest', 0, 0.4, 0, 0.44],
    ],
    head: [
      ['head', 0, -0.05, 0, 0.22],
      ['crown', 0, 0.2, 0, 0.19],
    ],
    one: SKIRT,
    legs: [SKIRT],
    arm: [
      ['wp', 0, 0, -2.15, 0.05],
      ['wp', 0, 0, 0.45, 0.05],
    ],
    more: [
      [
        ['armR', 0, 0, 0, 0.15],
        ['foreR', 0, 0, 0, 0.15],
      ],
      [
        ['foreR', 0, 0, 0, 0.15],
        ['handR', 0, -0.1, 0, 0.13],
      ],
      [
        ['armL', 0, 0, 0, 0.15],
        ['foreL', 0, 0, 0, 0.15],
      ],
      [
        ['foreL', 0, 0, 0, 0.15],
        ['handL', 0, -0.1, 0, 0.13],
      ],
    ],
  },
};
const v = new Float32Array(3);
function listOf(A, full) {
  const B = BODY[A.kind];
  return (full ? [B.trunk, ...B.legs, B.head, B.arm, ...B.more] : [B.trunk, B.one, B.head, B.arm]).slice(0, PILLS);
}

/** live = everybody who stands in a room (speak.js) */
export function shadeFrom(G, live) {
  const view = G.view,
    N = U.gCapN.value,
    B = U.gCapB.value,
    K = U.gCapK.value,
    S = U.gCapS.value,
    slots = Array.from({ length: FIGS }, () => ({ a: null, w: 0, on: false })),
    rank = [];
  // one end of a pill into the world: x y z thickness at o
  function put(A, e, o) {
    const i = e[0].indexOf('+'),
      b = A.id[i < 0 ? e[0] : e[0].slice(0, i)],
      P = A.P,
      Q = A.Q;
    if (b === undefined) return false;
    let x, y, z;
    if (A.hid[b] || A.lost[b]) return false;
    if (i >= 0) {
      const c = A.id[e[0].slice(i + 1)];
      x = (P[b * 3] + P[c * 3]) / 2;
      y = (P[b * 3 + 1] + P[c * 3 + 1]) / 2 + e[2];
      z = (P[b * 3 + 2] + P[c * 3 + 2]) / 2;
    } else {
      qrot(v, 0, Q, b * 4, e[1], e[2], e[3], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
      x = v[0];
      y = v[1];
      z = v[2];
    }
    set(A, x, y, z, e[4], o);
    return true;
  }
  let ox = 0,
    oy = 0,
    oz = 0,
    cs = 1,
    sn = 0;
  function set(A, x, y, z, r, o) {
    const k = A.scale;
    x *= k;
    z *= k;
    S[o] = ox + cs * x + sn * z;
    S[o + 1] = oy + y * k;
    S[o + 2] = oz - sn * x + cs * z;
    S[o + 3] = r * k;
  }
  function pill(A, p, o) {
    if (p[0][0] === 'SKIRT') {
      const M = A.model.meta.skirt,
        h = A.id.hips,
        H = h * 3;
      if (!M) return false;
      const y = A.bind[A.slats[0].b * 3 + 1] - A.bind[H + 1];
      qrot(v, 0, A.Q, h * 4, 0, y, 0, A.P[H], A.P[H + 1], A.P[H + 2]);
      set(A, v[0], v[1], v[2], M.r * 0.95, o);
      const L = Math.min(M.len, A.P[H + 1] - 0.05),
        r = M.r + L * Math.tan(M.flare / 57.3);
      qrot(v, 0, A.Q, h * 4, 0, y - L + r * 0.5, 0, A.P[H], A.P[H + 1], A.P[H + 2]);
      set(A, v[0], v[1], v[2], r, o + 4);
      return true;
    }
    if (p[0][0] === 'CAPE') {
      const c = A.cape;
      if (!c?.init || c.off || !c.p || c.light) return false;
      const m = c.W >> 1,
        t = m * 3,
        e = ((c.H - 1) * c.W + m) * 3,
        g = A.root.parent?.position,
        r = (c.o.w || 0.3) * 0.4 * A.scale,
        X = g?.x || 0,
        Z = g?.z || 0;
      for (const [i, q, f] of [
        [t, o, 0.8],
        [e, o + 4, c.o.flare || 1],
      ]) {
        S[q] = c.p[i] + X;
        S[q + 1] = c.p[i + 1];
        S[q + 2] = c.p[i + 2] + Z;
        S[q + 3] = r * f;
      }
      return true;
    }
    return put(A, p[0], o) && put(A, p[1], o + 4);
  }
  const gone = (a) => !live.has(a) || a.dead || a.root.visible === false || !a.root.parent || !a.mesh.visible || !a.mesh.castShadow;
  let last = 0;
  const api = { /** for tests: false = as if nobody stood in the light */ on: true };
  view.before.push(({ t }) => {
    const [n, per] = TIER[view.quality] || TIER.high,
      now = U.gTime.value,
      dt = Math.min(0.1, Math.max(0, now - last));
    last = now;
    const c = G.cam?.cur;
    if (!n || !api.on || t < 0.5 || !c || U.gStageK.value.z > 0.5) {
      N.x = 0;
      for (const s of slots) {
        s.a = null;
        s.w = 0;
      }
      return;
    }
    // who counts: you, the one you fight, then whoever is near you
    rank.length = 0;
    let hx = c.tx,
      hz = c.tz;
    for (const a of live)
      if (!gone(a)) {
        const g = a.root.parent.position,
          x = g.x + a.root.position.x,
          z = g.z + a.root.position.z;
        a._sx = x;
        a._sz = z;
        if (Math.hypot(x - c.tx, z - c.tz) > 26) continue;
        rank.push(a);
        if (a.role === 'hero') {
          hx = x;
          hz = z;
        }
      }
    for (const a of rank)
      a._sk =
        a.role === 'hero'
          ? -99
          : a.role === 'boss'
            ? -9
            : Math.hypot(a._sx - hx, a._sz - hz) - (a.role === 'enemy' ? 3 : 0) - (slots.some((s) => s.a === a && s.on) ? 1.5 : 0);
    rank.sort((a, b) => a._sk - b._sk);
    if (rank.length > n) rank.length = n;
    for (const s of slots) {
      s.on = !!s.a && rank.includes(s.a);
      if (!s.a) continue;
      s.w += (s.on ? 1 : -1) * dt * 6;
      if (s.w > 1) s.w = 1;
      if (s.w <= 0) {
        s.a = null;
        s.w = 0;
      }
    }
    for (const a of rank)
      if (!slots.some((s) => s.a === a)) {
        const s = slots.find((q, i) => !q.a && i < n);
        if (s) {
          s.a = a;
          s.on = true;
          s.w = 0.01;
        }
      }
    let top = 0;
    for (let f = 0; f < FIGS; f++) {
      const s = slots[f],
        a = s.a,
        o = f * PILLS * 8,
        b = f * 4;
      if (!a) {
        B[b + 3] = 0;
        continue;
      }
      top = f + 1;
      K.setComponent(f, s.w * (1 - Math.min(1, a.u.uFx.value.x)));
      if (gone(a)) continue; // (who is dead stays where he was until his shadow has faded)
      const g = a.root.parent.position,
        r = a.root.position,
        full = per > 4,
        L = full ? (a._pillF ||= listOf(a, true)) : (a._pillM ||= listOf(a, false));
      ox = g.x + r.x;
      oy = g.y + r.y;
      oz = g.z + r.z;
      cs = Math.cos(a.ry);
      sn = Math.sin(a.ry);
      let x0 = 1e9,
        y0 = 1e9,
        z0 = 1e9,
        x1 = -1e9,
        y1 = -1e9,
        z1 = -1e9;
      for (let k = 0; k < per; k++) {
        const q = o + k * 8;
        if (!L[k] || !pill(a, L[k], q)) {
          for (let i = 0; i < 8; i++) S[q + i] = i % 4 === 1 ? -99 : 0;
          continue;
        }
        for (let e = q; e < q + 8; e += 4) {
          const R = S[e + 3];
          if (S[e] - R < x0) x0 = S[e] - R;
          if (S[e] + R > x1) x1 = S[e] + R;
          if (S[e + 1] - R < y0) y0 = S[e + 1] - R;
          if (S[e + 1] + R > y1) y1 = S[e + 1] + R;
          if (S[e + 2] - R < z0) z0 = S[e + 2] - R;
          if (S[e + 2] + R > z1) z1 = S[e + 2] + R;
        }
      }
      B[b] = (x0 + x1) / 2;
      B[b + 1] = (y0 + y1) / 2;
      B[b + 2] = (z0 + z1) / 2;
      B[b + 3] = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.35;
    }
    N.x = top;
    N.y = per;
  });
  return api;
}
