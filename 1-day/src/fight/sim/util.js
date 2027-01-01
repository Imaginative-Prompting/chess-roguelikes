// Small maths for the fight. Yaw follows three.js: 0 looks to -z (the enemy's side), + turns left.
export const TAU = Math.PI * 2;
export const DT = 1 / 120; // the fight always runs in steps of this size
export const HALF = 12; // walkable half of a room
export const TILE = 3; // 8 x 8 tiles

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export const outCubic = (t) => 1 - (1 - clamp(t)) ** 3;
export const outQuad = (t) => 1 - (1 - clamp(t)) ** 2;
export const fx = (yaw) => -Math.sin(yaw);
export const fz = (yaw) => -Math.cos(yaw);
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
export const wrap = (a) => {
  a %= TAU;
  if (a > Math.PI) a -= TAU;
  else if (a < -Math.PI) a += TAU;
  return a;
};
export const turnTo = (y, target, max) => {
  const d = wrap(target - y);
  return Math.abs(d) <= max ? wrap(target) : wrap(y + Math.sign(d) * max);
};
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const tileOf = (v) => clamp(Math.floor((v + HALF) / TILE), 0, 7);
export const tileMid = (i) => -HALF + TILE * (i + 0.5);
const tileIsLight = (x, z) => (tileOf(x) + (7 - tileOf(z))) % 2 === 1; // a1 (left, near) is dark
export const inRoom = (x, z, m = 0) => Math.abs(x) <= HALF - m && Math.abs(z) <= HALF - m;

// nearest of n directions (n = 4: ranks and files, 8: all queen lines); off = 0.5 -> only the diagonals for n = 4
export const snapYaw = (yaw, n, off = 0) => {
  const s = TAU / n;
  return wrap((Math.round(yaw / s - off) + off) * s);
};

// A bolt that runs along a line and comes off the walls at right angles. Returns the corner points and where it stopped.
//   cols: things that stop it (a column between you and the bishop is cover)
export function boltPath(x, z, dx, dz, len, bounces, cols, r = 0.12, lim = HALF - 0.05) {
  const pts = [[x, z]];
  let left = len,
    hitCol = null;
  const n = Math.hypot(dx, dz) || 1;
  dx /= n;
  dz /= n;
  for (let b = 0; b <= bounces && left > 0.01; b++) {
    const tx = dx > 1e-6 ? (lim - x) / dx : dx < -1e-6 ? (-lim - x) / dx : 1e9;
    const tz = dz > 1e-6 ? (lim - z) / dz : dz < -1e-6 ? (-lim - z) / dz : 1e9;
    let t = Math.min(tx, tz, left),
      col = null;
    for (const c of cols || []) {
      if (c.gone || c.low) continue;
      const h = rayCol(x, z, dx, dz, c, r);
      if (h >= 0 && h < t) {
        t = h;
        col = c;
      }
    }
    x += dx * t;
    z += dz * t;
    left -= t;
    pts.push([x, z]);
    if (col) {
      hitCol = col;
      break;
    }
    if (left <= 0.01) break;
    if (Math.abs(t - tx) < 1e-6) dx = -dx;
    if (Math.abs(t - tz) < 1e-6) dz = -dz;
  }
  return { pts, col: hitCol };
}
// distance along a ray to a collider (circle or box), -1 = passes by
export function rayCol(x, z, dx, dz, c, r = 0) {
  if (c.r) {
    const ox = c.x - x,
      oz = c.z - z,
      along = ox * dx + oz * dz,
      R = c.r + r;
    const off2 = ox * ox + oz * oz - along * along;
    if (off2 > R * R) return -1;
    const h = along - Math.sqrt(R * R - off2);
    return h > 0 ? h : -1;
  }
  const hx = c.hw + r,
    hz = c.hd + r;
  let t0 = 0,
    t1 = 1e9;
  for (const [o, d, h] of [
    [c.x - x, dx, hx],
    [c.z - z, dz, hz],
  ]) {
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(o) > h) return -1;
      continue;
    }
    let a = (o - h) / d,
      b = (o + h) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0 > 0 ? t0 : -1;
}
// distance of a point from a polyline, and the direction of the nearest piece
export function distToPath(px, pz, pts) {
  let best = 1e9,
    bx = 0,
    bz = 0,
    ddx = 0,
    ddz = -1,
    at = 0,
    run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i],
      [cx, cz] = pts[i + 1];
    const ex = cx - ax,
      ez = cz - az;
    const L2 = ex * ex + ez * ez || 1e-9;
    const t = clamp(((px - ax) * ex + (pz - az) * ez) / L2);
    const qx = ax + ex * t,
      qz = az + ez * t;
    const d = Math.hypot(px - qx, pz - qz);
    if (d < best) {
      best = d;
      bx = qx;
      bz = qz;
      const L = Math.sqrt(L2);
      ddx = ex / L;
      ddz = ez / L;
      at = run + Math.sqrt(L2) * t;
    }
    run += Math.sqrt(L2);
  }
  return { d: best, x: bx, z: bz, dx: ddx, dz: ddz, at };
}
// Is a body (circle) inside a shape that sits at x,z and looks along yaw?
export function inShape(s, x, z, yaw, tx, tz, tr) {
  const dx = tx - x,
    dz = tz - z,
    sx = fx(yaw),
    sz = fz(yaw);
  const along = dx * sx + dz * sz - (s.off || 0),
    across = dx * -sz + dz * sx;
  switch (s.shape) {
    case 'circle':
      return along * along + across * across < (s.r + tr) ** 2;
    case 'ring': {
      const d = Math.hypot(along, across);
      return d < s.r + tr && d > s.r0 - tr;
    }
    case 'cone': {
      const d = Math.hypot(along, across);
      if (d > s.r + tr || (s.r0 && d < s.r0 - tr * 0.4)) return false; // r0: too close to be hit
      if (d < tr + 0.35) return true; // standing in each other
      return Math.abs(Math.atan2(across, along)) < s.arc / 2 + Math.asin(Math.min(1, tr / d)) * 0.8;
    }
    case 'lane':
      return along > -tr * 0.5 && along < s.len + tr * 0.6 && Math.abs(across) < s.w / 2 + tr * 0.7;
    case 'cross':
    case 'star': {
      const n = s.shape === 'cross' ? 4 : 8;
      const d = Math.hypot(dx, dz);
      if (d > s.len + tr) return false;
      if (d < s.w) return true;
      const a = yawOf(dx, dz) - yaw,
        k = snapYaw(a, n, s.diag ? 0.5 : 0),
        off = Math.abs(Math.sin(a - k)) * d;
      return off < s.w / 2 + tr * 0.7;
    }
    case 'path':
      return distToPath(tx, tz, s.pts).d < s.w / 2 + tr * 0.7;
    case 'board':
      return onColour(tx, tz, s.light);
    case 'rays':
      return rayGap(s, x, z, yaw, tx, tz) < rayHalf(s, Math.hypot(dx, dz)) + tr * 0.45;
  }
  return false;
}
// Is this place on a square of that colour? The rim of a square belongs to nobody
export const onColour = (x, z, light) =>
  tileIsLight(x, z) === light &&
  Math.abs(x) < HALF &&
  Math.max(Math.abs(((x + HALF) % TILE) - TILE / 2), Math.abs(((z + HALF) % TILE) - TILE / 2)) < TILE / 2 - 0.24;
// a blade: it starts with a point r0 metres from her and is w wide from r0 + 2.4 on
export const rayHalf = (s, d) => (s.w / 2) * smooth((d - s.r0) / 2.4);
// how far from the nearest of n rays that start r0 metres from x,z
export function rayGap(s, x, z, yaw, tx, tz) {
  const dx = tx - x,
    dz = tz - z,
    d = Math.hypot(dx, dz);
  if (d < s.r0) return 9;
  const a = yawOf(dx, dz) - yaw,
    k = snapYaw(a, s.n);
  return Math.abs(Math.sin(a - k)) * d;
}
// push a circle out of a thing: direction and depth, null = no contact
export function pushOut(e, c) {
  if (c.r) {
    const dx = e.x - c.x,
      dz = e.z - c.z,
      d = Math.hypot(dx, dz),
      R = e.r + c.r;
    return d < R && d > 1e-5 ? { x: dx / d, z: dz / d, p: R - d } : null;
  }
  const dx = e.x - c.x,
    dz = e.z - c.z,
    qx = clamp(dx, -c.hw, c.hw),
    qz = clamp(dz, -c.hd, c.hd),
    ox = dx - qx,
    oz = dz - qz,
    d = Math.hypot(ox, oz);
  if (d > 1e-5) return d < e.r ? { x: ox / d, z: oz / d, p: e.r - d } : null;
  const px = c.hw - Math.abs(dx),
    pz = c.hd - Math.abs(dz);
  return px < pz ? { x: Math.sign(dx) || 1, z: 0, p: px + e.r } : { x: 0, z: Math.sign(dz) || 1, p: pz + e.r };
}
// does anything the room is built of stand between two points? 1 or 0 (columns and cupboards; what is low is as high as a table)
export function hides(cols, ax, ay, az, bx, by, bz) {
  const dx = bx - ax || 1e-6,
    dz = bz - az || 1e-6,
    L = Math.hypot(dx, dz);
  for (const q of cols) {
    if (q.gone) continue;
    let u, v;
    if (q.r) {
      const t = ((q.x - ax) * dx + (q.z - az) * dz) / (L * L),
        m = Math.hypot(ax + dx * t - q.x, az + dz * t - q.z);
      if (m >= q.r) continue;
      const n = Math.sqrt(q.r * q.r - m * m) / L;
      u = t - n;
      v = t + n;
    } else {
      const x0 = (q.x - q.hw - ax) / dx,
        x1 = (q.x + q.hw - ax) / dx,
        z0 = (q.z - q.hd - az) / dz,
        z1 = (q.z + q.hd - az) / dz;
      u = Math.max(Math.min(x0, x1), Math.min(z0, z1));
      v = Math.min(Math.max(x0, x1), Math.max(z0, z1));
      if (u >= v) continue;
    }
    if (v > 0 && u < 1 && ay + (by - ay) * Math.max(0, u) < (q.low ? 1.1 : 5.5)) return 1;
  }
  return 0;
}
// The place of the camera when he has won and writes his move down (camera.js toHero): x, z, y = what it looks at, d = how far away, w = from which side, e = the eye itself.
//   aspect: how wide the window is, tan: of half the angle it sees, turn: from another side than usual
export function victoryView(x, z, H, aspect = 16 / 9, tan = 0.2962, turn = 0) {
  const left = Math.max(-0.52, 0.853 / aspect - 1),
    d = 5.4 + H * 1.05,
    f = 0.72 + H * 0.32,
    t = clamp((x - 2) / 8),
    w = -0.2 - 0.3 * t * t * t * (t * (t * 6 - 15) + 10) + turn,
    s = -left * (d + f * 0.825 - (H * 0.5 - 1.2) * 0.565) * tan * aspect;
  const sn = Math.sin(w),
    cs = Math.cos(w),
    g = { x: x + cs * s + sn * f, z: Math.min(z - sn * s + cs * f, 10.6), y: 1.2 + (H - 1.8) * 0.3, d, w };
  g.e = [g.x + sn * 0.825 * d, g.y + 0.565 * d, g.z + cs * 0.825 * d];
  return g;
}
// a direction that leads around what stands in the way (x, z: unit vector)
const W = { x: 0, z: 0 };
export function steer(cols, e, x, z, look = 2.4) {
  for (const c of cols) {
    if (c.gone) continue;
    if (c.r) {
      const t = rayCol(e.x, e.z, x, z, { x: c.x, z: c.z, r: c.r + e.r + 0.35 });
      if (t >= 0 && t < look) {
        const cx = c.x - e.x,
          cz = c.z - e.z,
          s = Math.sign(x * cz - z * cx) || 1,
          w = 1 - t / look,
          x0 = x;
        x += z * s * w * 1.4;
        z -= x0 * s * w * 1.4;
        const n = Math.hypot(x, z) || 1;
        x /= n;
        z /= n;
      }
      continue;
    }
    const t = rayCol(e.x, e.z, x, z, c, e.r + 0.2);
    if (t < 0 || t > look + 0.8) continue;
    let bx = 0,
      bz = 0,
      bs = 1e9; // a wall: to the end of it that lies on the way
    for (let i = 0; i < 4; i++) {
      const px = c.x + (i & 1 ? 1 : -1) * (c.hw + e.r + 0.45),
        pz = c.z + (i & 2 ? 1 : -1) * (c.hd + e.r + 0.45);
      if (Math.abs(px) > HALF - e.r || Math.abs(pz) > HALF - e.r) continue;
      const L = Math.hypot(px - e.x, pz - e.z) || 1e-3,
        ux = (px - e.x) / L,
        uz = (pz - e.z) / L,
        h = rayCol(e.x, e.z, ux, uz, c, e.r + 0.1);
      if (h >= 0 && h < L - 0.15) continue;
      const s = L * 0.15 - (ux * x + uz * z) * 2;
      if (s < bs) {
        bs = s;
        bx = ux;
        bz = uz;
      }
    }
    if (bs < 1e8) {
      x = bx;
      z = bz;
    }
  }
  W.x = x;
  W.z = z;
  return W;
}
