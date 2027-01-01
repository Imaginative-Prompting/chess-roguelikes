// A BLOW THAT ONLY HE HAS (S2's idea; the rules are in src/fight/sim/boss.js, the poses in clips.js: seal, skewer, stuck, unstick, crown, catch). Here is what poses can't say:
//   king1  THE SEALED MOVE   he bends over his lantern and draws his cloak round it. ent.sealed 0..1 as long as it lies under there, whatever else he does. The light of the hall goes out by itself: it is his lamp
//   king2  THE SKEWER        action 'stuck': the blade stays in the room where it is, and he hangs on it with both hands and pulls
//   king3  THE CROWN         he takes it off by its rim, holds it up into the light, throws it. ent.crown = {x, y (its middle), z, spin} in metres of the room as long as it flies; caught, it goes back on his head, a little askew
import { qrot, qmul, qslerp, qypr, qaxis, qbasis, lerp } from './rig.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v),
  io = (v) => {
    v = clamp01(v);
    return v * v * (3 - 2 * v);
  },
  span = (t, a, b) => io((t - a) / (b - a));
const v = new Float32Array(12),
  q = new Float32Array(16),
  D = Math.PI / 180;
/** when the hand has the crown (share of the windup), when the cloak begins and ends to close, when it is on his head again (share of 'catch') */
export const TAKE = 0.215,
  CLOSE = [0.44, 0.93],
  PUT = 0.62;
const RIM = 0.118,
  BAND = 0.03,
  FLY = 2.0,
  HAT = 1.24; // half the crown, how high the hand holds it above the bone; so much bigger it is while it flies (what is that dangerous must be seen); and when it sits over his eyes

export function royal(A, ent, dt, p, CH) {
  if (A.cape && A.model.name === 'king1') seal(A, ent, dt);
  stuck(A, ent, dt, p, CH);
  if (A.id.crown !== undefined) crown(A, ent, dt, p, CH);
}

// ---------------------------------------------------------------- the lamp under the cloak
/** how far the cloak is closed, 0..1 (also for the pose: clips.js kingPose) */
export function hood(A, ent) {
  const s = ent.sealed || 0;
  return ent.action !== 'seal'
    ? s
    : ent.phase === 'windup'
      ? Math.max(s, span(ent.pt || 0, CLOSE[0], CLOSE[1]))
      : ent.phase === 'active' || s > 0
        ? 1
        : 0;
} // (sealed begins to rise only with the blow itself)
function seal(A, ent, dt) {
  const covers = ent.action === 'seal' && ent.phase === 'windup';
  if (A.covers && !covers && ent.stag > 0 && ent.sealHurt >= 3) burnt(A);
  A.covers = covers; // struck out of it: 'Refutation !!'
  const w = A.dead || (ent.stag > 0 && !(ent.sealed > 0)) ? 0 : hood(A, ent),
    k0 = A.hoodK || 0;
  let k = k0;
  k = w > k ? Math.min(w, k + dt * 5) : Math.max(w, k - dt * 7);
  A.hoodK = k;
  A.cape.wrapK = k;
  if (k0 > 0.55) A.hooded = true;
  if (A.hooded && w < 0.05 && k < 0.7) {
    A.hooded = false;
    A.flare = Math.max(A.flare || 0, 0.8);
    sparks(A, 16);
  } // open: the flame has had no air
  A.flare = Math.max(0, (A.flare || 0) - dt * 2.4);
  if (A.singe) smoulder(A, dt);
}
const lampAt = (A) => A.fires[0];
function sparks(A, n) {
  const f = lampAt(A),
    o = A.root.parent?.position;
  if (f) A.G.fx?.embers?.(f.x + (o?.x || 0), f.y, f.z + (o?.z || 0), { n, r: 0.6, up: 2.4 });
}
/** struck while he covers it: the flame leaps up at him, and it finds the beard. It burns half way up, he shakes it out, and black and short it stays for the rest of the evening (material.js: vPart < 0) */
export function burnt(A) {
  A.flare = 2.4;
  sparks(A, 40);
  const S = (A.singe ||= { cut: 1.36, to: 0, from: 0, t: 0, smoke: 0 });
  S.from = S.cut;
  S.to = S.to ? Math.min(2.14, S.to + 0.1) : 1.95;
  S.t = 0;
}
const BURNS = 1.5;
function smoulder(A, dt) {
  const S = A.singe,
    b = A.id.beard,
    F = A.G.fx;
  if (b === undefined || S.t > 5) return;
  S.t += dt;
  S.cut = lerp(S.from, S.to, io(S.t / BURNS));
  const g = Math.max(0, S.t < BURNS ? 1 : 1 - (S.t - BURNS) / 2.2) * (0.86 + 0.14 * Math.sin(S.t * 41));
  (A.part ||= new Float32Array(A.nb))[b] = -(S.cut + 4 * Math.round(60 * g));
  if (S.t > 4.4 || (S.smoke += dt) < 0.045 || !F?.P) return;
  S.smoke = 0;
  const M = A.scale,
    c = Math.cos(A.ry),
    s = Math.sin(A.ry),
    o = A.root.position,
    w = A.root.parent?.position,
    B = b * 3;
  qrot(v, 0, A.Q, b * 4, 0, S.cut - A.bind[B + 1], -0.03, A.P[B], A.P[B + 1], A.P[B + 2]);
  const x = o.x + (c * v[0] + s * v[2]) * M + (w?.x || 0),
    y = o.y + v[1] * M,
    z = o.z + (-s * v[0] + c * v[2]) * M + (w?.z || 0);
  if (S.t < BURNS + 0.25) {
    F.flare(x, y + 0.16, z + 0.15, 0.8 + 0.6 * Math.random(), [1.0, 0.42, 0.09], 0.12, 1.3);
    F.embers(x, y, z + 0.1, { n: 2, r: 0.26, up: 2.9, life: 1.1 });
  }
  F.smoke(x, y + 0.15, z, { n: 1, r: 0.18, a: S.t < BURNS ? 0.34 : 0.26, life: 1.7, up: 1.7, size: 0.42 });
}
/** how hard he shakes his head to put it out, 0..1 (clips.js royalPose) */
export function shakes(A) {
  const S = A.singe;
  return S && S.t < 2.1 ? span(S.t, 0.12, 0.3) * (1 - span(S.t, 1.55, 2.1)) : 0;
}

// ---------------------------------------------------------------- the blade in the stone
function stuck(A, ent, dt, p, CH) {
  const on = ent.action === 'stuck' && !A.dead,
    st = A.stk;
  if (!on && !st) return;
  const { P, Q, id, scale: S } = A,
    h = id.handR * 3,
    H = id.handR * 4,
    G = A.model.meta.grip ?? 0.078,
    o = A.root.position,
    c = Math.cos(A.ry),
    s = Math.sin(A.ry);
  if (on && !st) {
    // from now on: grip and direction, in the room. The point is where the fight says
    qrot(v, 0, Q, H, 0, -G, 0, P[h], P[h + 1], P[h + 2]);
    qrot(v, 3, Q, H, 0, 0, -1);
    A.stk = {
      g: [o.x + (c * v[0] + s * v[2]) * S, o.y + v[1] * S, o.z + (-s * v[0] + c * v[2]) * S],
      d: [c * v[3] + s * v[5], v[4], -s * v[3] + c * v[5]],
      w: 0,
      t: 0,
      pull: 0,
      ring: 9,
    };
    qrot(v, 6, Q, H, 0, 1, 0);
    A.stk.u = [c * v[6] + s * v[8], v[7], -s * v[6] + c * v[8]];
    const R = ent.reach,
      g = A.stk.g,
      d = A.stk.d;
    if (R) {
      const x = R.x - g[0],
        y = (R.y ?? 1.35) - g[1],
        z = R.z - g[2],
        l = Math.hypot(x, y, z) || 1;
      d[0] = x / l;
      d[1] = y / l;
      d[2] = z / l;
      for (let i = 0; i < 3; i++) g[i] = (i === 0 ? R.x : i === 1 ? (R.y ?? 1.35) : R.z) - d[i] * 2.25 * S;
    }
  }
  const T = A.stk;
  T.w = on ? Math.min(1, T.w + dt * 12) : T.w - dt * 9;
  if (T.w <= 0) {
    A.stk = null;
    if (id.wp !== undefined) {
      const W = id.wp * 4;
      A.L[W] = A.L[W + 1] = A.L[W + 2] = 0;
      A.L[W + 3] = 1;
    }
    return;
  }
  T.t += dt;
  // how hard he pulls is how far he leans back. When he lets go of it for a moment the blade sings
  const f = clamp01(-p[CH.hp] / 30);
  T.ring += dt;
  if (f < T.pull - 0.1 && T.pull > 0.45) T.ring = 0;
  T.pull = f;
  const bend = (f * 2.2 + Math.sin(T.ring * 74) * Math.exp(-T.ring * 7) * 1.5) * D,
    L = 2.25 * S;
  let dx = T.d[0],
    dy = T.d[1],
    dz = T.d[2];
  const l = Math.hypot(dx, dz) || 1,
    a = Math.atan2(dy, l) - bend,
    ux = dx / l,
    uz = dz / l;
  const nx = ux * Math.cos(a),
    ny = Math.sin(a),
    nz = uz * Math.cos(a);
  const gx = T.g[0] + (dx - nx) * L,
    gy = T.g[1] + (dy - ny) * L,
    gz = T.g[2] + (dz - nz) * L; // the tip stays, the hilt goes up
  const X = gx - o.x,
    Z = gz - o.z,
    x = (c * X - s * Z) / S,
    y = (gy - o.y) / S,
    z = (s * X + c * Z) / S,
    ex = c * nx - s * nz,
    ey = ny,
    ez = s * nx + c * nz,
    k = io(T.w),
    [A1, A2] = A.arm;
  qrot(v, 0, Q, H, 0, -G, 0, P[h], P[h + 1], P[h + 2]);
  qrot(v, 3, Q, H, 0, 0, -1);
  let wx = lerp(v[3], ex, k),
    wy = lerp(v[4], ey, k),
    wz = lerp(v[5], ez, k);
  const wl = Math.hypot(wx, wy, wz) || 1;
  wx /= wl;
  wy /= wl;
  wz /= wl;
  const rx = lerp(v[0], x, k),
    ry = lerp(v[1], y, k),
    rz = lerp(v[2], z, k);
  A.hand(id.armR, id.foreR, id.handR, rx, ry, rz, wx, wy, wz, p[CH.ro] * D, A1, A2, G, 1, p[CH.re]);
  // the wrist turns when he leans back, the blade doesn't: it is in the stone
  if (id.wp !== undefined) {
    const U = T.u,
      ux = c * U[0] - s * U[2],
      uy = U[1],
      uz = s * U[0] + c * U[2];
    qrot(v, 0, Q, H, 0, 1, 0);
    qrot(v, 3, Q, H, 0, 0, 1);
    const cx = v[1] * uz - v[2] * uy,
      cy = v[2] * ux - v[0] * uz,
      cz = v[0] * uy - v[1] * ux;
    qaxis(A.L, id.wp * 4, 0, 0, 1, Math.atan2(cx * v[3] + cy * v[4] + cz * v[5], v[0] * ux + v[1] * uy + v[2] * uz) * k);
  }
  const l2 = clamp01(p[CH.l2]);
  if (l2 > 0.02) {
    const d = p[CH.ld],
      b = id.handL * 3;
    qrot(v, 6, Q, id.handL * 4, 0, -G, 0, P[b], P[b + 1], P[b + 2]);
    const m = l2 * k;
    A.hand(
      id.armL,
      id.foreL,
      id.handL,
      lerp(v[6], rx + wx * d, m),
      lerp(v[7], ry + wy * d, m),
      lerp(v[8], rz + wz * d, m),
      wx,
      wy,
      wz,
      p[CH.lo] * D,
      A1,
      A2,
      G,
      -1,
      p[CH.le],
    );
  }
}

// ---------------------------------------------------------------- the crown
/** where the rim is that the left hand takes hold of, his own frame (o[0..2]), and which way the rim runs there (o[3..5]) */
function rim(A, o) {
  const C = A.crn;
  onHead(A, C, q, 0, v, 0);
  qrot(o, 0, q, 0, -RIM * C.s, BAND * C.s, 0, v[0], v[1], v[2]);
  qrot(o, 3, q, 0, 0, 0, -1);
}
function onHead(A, C, Qo, qi, Po, pi) {
  const { P, Q, id, off } = A,
    h = id.head,
    b = id.crown * 3,
    w = C.hat;
  qypr(q, 12, 0, (C.ask[0] + 9 * w) * D, C.ask[1] * D);
  qmul(Qo, qi, Q, h * 4, q, 12);
  qrot(
    Po,
    pi,
    Q,
    h * 4,
    off[b],
    off[b + 1] - Math.abs(C.ask[1]) * 0.0006 - 0.205 * w,
    off[b + 2] - 0.03 * w,
    P[h * 3],
    P[h * 3 + 1],
    P[h * 3 + 2],
  );
}
/** seconds since the crown sits over his eyes (-1: it doesn't). He strikes to the side where the hero is not */
export const hatT = (e) => (e.action === 'hat' || e.action === 'hatL' || (e.hat && e.action === 'stagger') ? e.at || 0 : -1);
export function hatSide(A, ent) {
  if (!A.hatS || ent.at < 0.05) {
    const h = ent.boss?.S?.hero,
      o = A.root.position;
    if (!h) A.hatS = 'hat';
    else {
      const dx = h.x - o.x,
        dz = h.z - o.z;
      A.hatS = Math.cos(A.ry) * dx - Math.sin(A.ry) * dz > 0 ? 'hatL' : 'hat';
    }
  }
  return A.hatS;
}
const qa = new Float32Array(8),
  pa = new Float32Array(8),
  r6 = new Float32Array(6);
function crown(A, ent, dt, p, CH) {
  const b = A.id.crown,
    act = ent.action,
    ph = ent.phase,
    t = ent.pt || 0,
    fly = ent.crown;
  if (A.lost[b]) return;
  const throwing = act === 'crown' && (ph === 'windup' || (ph === 'active' && !fly)),
    catching = act === 'catch',
    want = fly ? 'fly' : throwing && (ph === 'active' || t >= TAKE) ? 'hand' : catching && share(ent) < PUT ? 'hand' : 'head';
  let C = A.crn;
  if (!C) {
    if (want === 'head' && !throwing && !(hatT(ent) >= 0)) return;
    C = A.crn = { m: 'head', t: 9, T: 0.1, q: new Float32Array(4), p: new Float32Array(3), ask: [0, 0], s: 1, hat: 0 };
  }
  const { P, Q, id, scale: S } = A,
    h = id.handL,
    G = A.model.meta.grip ?? 0.078;
  // the hand goes to the rim itself, wherever the head is just now
  const hb = hatT(ent),
    near =
      hb >= 0
        ? span(hb, 1.44, 1.64) * (1 - span(hb, 1.95, 2.08))
        : throwing && ph === 'windup'
          ? span(t, 0.05, TAKE - 0.015) * (1 - span(t, TAKE, TAKE + 0.1))
          : 0;
  if (near > 0.001) {
    rim(A, r6);
    const H = h * 3;
    qrot(v, 6, Q, h * 4, 0, -G, 0, P[H], P[H + 1], P[H + 2]);
    qrot(v, 9, Q, h * 4, 0, 0, -1);
    let x = lerp(v[9], r6[3], near),
      y = lerp(v[10], r6[4], near),
      z = lerp(v[11], r6[5], near);
    const l = Math.hypot(x, y, z) || 1;
    A.hand(
      id.armL,
      id.foreL,
      h,
      lerp(v[6], r6[0], near),
      lerp(v[7], r6[1], near),
      lerp(v[8], r6[2], near),
      x / l,
      y / l,
      z / l,
      0,
      A.arm[0],
      A.arm[1],
      G,
      -1,
      p[CH.le],
    );
  }
  const bl = hatT(ent);
  C.hat = bl >= 0 ? 1 - span(bl, 1.72, 1.93) : ent.hat ? 1 : Math.max(0, C.hat - dt * 5);
  if (catching && fly) {
    // it comes back: the hand goes to meet it
    const o = A.root.position,
      c = Math.cos(A.ry),
      sn = Math.sin(A.ry),
      X = (fly.rx ?? fly.x) - o.x,
      Z = (fly.rz ?? fly.z) - o.z,
      tx = (c * X - sn * Z) / S - RIM * FLY * 0.7,
      ty = ((fly.ry ?? fly.y) - o.y) / S - 0.02,
      tz = (sn * X + c * Z) / S,
      a = id.armL * 3,
      d = Math.hypot(tx - P[a], ty - P[a + 1], tz - P[a + 2]),
      w = span(2.3 - d, 0, 1.1),
      H = h * 3;
    if (w > 0.001) {
      qrot(v, 6, Q, h * 4, 0, -G, 0, P[H], P[H + 1], P[H + 2]);
      qrot(v, 9, Q, h * 4, 0, 0, -1);
      A.hand(
        id.armL,
        id.foreL,
        h,
        lerp(v[6], tx, w),
        lerp(v[7], ty, w),
        lerp(v[8], tz, w),
        v[9],
        v[10],
        v[11],
        0,
        A.arm[0],
        A.arm[1],
        G,
        -1,
        p[CH.le],
      );
    }
  }
  if (want !== C.m) {
    C.t = 0;
    C.T = want === 'hand' ? (C.m === 'fly' ? 0.07 : 0.06) : want === 'fly' ? 0.12 : C.m === 'fly' ? 0.05 : catching ? 0.17 : 0.24;
    C.q0 = C.q.slice();
    C.p0 = C.p.slice();
    C.s0 = C.s;
    if (C.m === 'head') {
      onHead(A, C, C.q0, 0, C.p0, 0);
      C.s0 = 1;
    }
    if (want === 'head') {
      C.ask = C.m === 'fly' ? [-6, -17] : catching ? [-3, 9] : C.ask;
      if (C.m === 'fly') {
        A.sq?.kick(-1.6);
      } else if (catching) C.nod = 1;
    }
    C.m = want;
  }
  C.t += dt;
  const k = io(C.t / C.T);
  let s = 1;
  if (want === 'head') {
    onHead(A, C, qa, 0, pa, 0);
    s = 1 + (HAT - 1) * C.hat;
  } else if (want === 'fly') {
    const o = A.root.position,
      c = Math.cos(A.ry),
      sn = Math.sin(A.ry),
      X = (fly.rx ?? fly.x) - o.x,
      Z = (fly.rz ?? fly.z) - o.z;
    s = FLY;
    qypr(q, 0, -A.ry, 0.13, 0.05);
    qaxis(q, 4, 0, 1, 0, fly.rspin ?? fly.spin ?? 0);
    qmul(qa, 0, q, 0, q, 4);
    pa[0] = (c * X - sn * Z) / S;
    pa[1] = ((fly.ry ?? fly.y) - o.y) / S - 0.07 * s;
    pa[2] = (sn * X + c * Z) / S;
  } else {
    // in the hand: held by its rim, flat, turned by the hand, tilted by x1
    const H = h * 3;
    qrot(v, 0, Q, h * 4, 0, -G, 0, P[H], P[H + 1], P[H + 2]);
    qrot(v, 3, Q, h * 4, 0, 0, -1);
    const dx = v[3],
      dy = v[4],
      dz = v[5],
      tl = p[CH.x1] * D;
    let ux = -dx * dy,
      uy = 1 - dy * dy,
      uz = -dz * dy,
      l = Math.hypot(ux, uy, uz);
    if (l < 0.05) {
      ux = 0;
      uy = 0;
      uz = 1;
      l = 1;
    }
    ux /= l;
    uy /= l;
    uz /= l;
    let rx = uy * -dz - uz * -dy,
      ry = uz * -dx - ux * -dz,
      rz = ux * -dy - uy * -dx; // right = up x back
    const ct = Math.cos(tl),
      st = Math.sin(tl),
      Rx = rx * ct + ux * st,
      Ry = ry * ct + uy * st,
      Rz = rz * ct + uz * st,
      Ux = ux * ct - rx * st,
      Uy = uy * ct - ry * st,
      Uz = uz * ct - rz * st;
    qbasis(qa, 0, Rx, Ry, Rz, Ux, Uy, Uz, -dx, -dy, -dz);
    qrot(v, 6, qa, 0, -RIM, BAND, 0);
    pa[0] = v[0] - v[6];
    pa[1] = v[1] - v[7];
    pa[2] = v[2] - v[8];
  }
  if (k < 1) {
    qslerp(C.q, 0, C.q0, 0, qa, 0, k);
    for (let i = 0; i < 3; i++) C.p[i] = lerp(C.p0[i], pa[i], k);
    if (want === 'head' && C.T > 0.2) C.p[1] += 0.16 * Math.sin(Math.PI * k);
    C.s = lerp(C.s0, s, k);
  } else {
    for (let i = 0; i < 4; i++) C.q[i] = qa[i];
    for (let i = 0; i < 3; i++) C.p[i] = pa[i];
    C.s = s;
  }
  // the bone hangs on the head: the same place, said in the head's words
  const hd = id.head,
    L = A.L,
    O = A.LO,
    off = A.off,
    B = b * 3;
  v[0] = C.p[0] - P[hd * 3];
  v[1] = C.p[1] - P[hd * 3 + 1];
  v[2] = C.p[2] - P[hd * 3 + 2];
  q[8] = -Q[hd * 4];
  q[9] = -Q[hd * 4 + 1];
  q[10] = -Q[hd * 4 + 2];
  q[11] = Q[hd * 4 + 3];
  qmul(L, b * 4, q, 8, C.q, 0);
  qrot(v, 3, q, 8, v[0], v[1], v[2]);
  O[B] = v[3] - off[B];
  O[B + 1] = v[4] - off[B + 1];
  O[B + 2] = v[5] - off[B + 2];
  const bs = (A.bs ||= new Float32Array(A.nb).fill(1));
  bs[b] = C.s;
  for (let i = 0; i < 4; i++) bs[id['gem' + i]] = C.s;
}
const share = (e) =>
  e.phase === 'loop' ? clamp01((e.at || 0) / 0.5) : e.phase === 'windup' ? 0 : e.phase === 'active' ? 0.2 : 0.2 + 0.8 * (e.pt || 0);
