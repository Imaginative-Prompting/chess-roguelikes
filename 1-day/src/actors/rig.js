// Small allocation-free maths for bones: quaternions in Float32Arrays, two-bone IK, springs.
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t,
  sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

// q = a * b   (offsets into arrays)
export function qmul(o, oi, a, ai, b, bi) {
  const ax = a[ai],
    ay = a[ai + 1],
    az = a[ai + 2],
    aw = a[ai + 3],
    bx = b[bi],
    by = b[bi + 1],
    bz = b[bi + 2],
    bw = b[bi + 3];
  o[oi] = ax * bw + aw * bx + ay * bz - az * by;
  o[oi + 1] = ay * bw + aw * by + az * bx - ax * bz;
  o[oi + 2] = az * bw + aw * bz + ax * by - ay * bx;
  o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
// o = q * v + p
export function qrot(o, oi, q, qi, x, y, z, px = 0, py = 0, pz = 0) {
  const qx = q[qi],
    qy = q[qi + 1],
    qz = q[qi + 2],
    qw = q[qi + 3],
    ix = qw * x + qy * z - qz * y,
    iy = qw * y + qz * x - qx * z,
    iz = qw * z + qx * y - qy * x,
    iw = -qx * x - qy * y - qz * z;
  o[oi] = ix * qw - iw * qx - iy * qz + iz * qy + px;
  o[oi + 1] = iy * qw - iw * qy - iz * qx + ix * qz + py;
  o[oi + 2] = iz * qw - iw * qz - ix * qy + iy * qx + pz;
}
// yaw (+ left), pitch (+ forward), roll (+ to his right), applied roll first, then pitch, then yaw
export function qypr(o, i, yaw, pitch, roll) {
  const cy = Math.cos(yaw / 2),
    sy = Math.sin(yaw / 2),
    cx = Math.cos(-pitch / 2),
    sx = Math.sin(-pitch / 2),
    cz = Math.cos(-roll / 2),
    sz = Math.sin(-roll / 2);
  // Y * X * Z
  const x = sx * cz,
    y = -sx * sz,
    z = cx * sz,
    w = cx * cz; // X*Z
  o[i] = cy * x + sy * z;
  o[i + 1] = cy * y + sy * w;
  o[i + 2] = cy * z - sy * x;
  o[i + 3] = cy * w - sy * y;
}
export function qslerp(o, oi, a, ai, b, bi, t) {
  // nlerp is enough here
  let d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3];
  const s = d < 0 ? -1 : 1;
  let x = a[ai] + (s * b[bi] - a[ai]) * t,
    y = a[ai + 1] + (s * b[bi + 1] - a[ai + 1]) * t,
    z = a[ai + 2] + (s * b[bi + 2] - a[ai + 2]) * t,
    w = a[ai + 3] + (s * b[bi + 3] - a[ai + 3]) * t;
  const l = 1 / Math.hypot(x, y, z, w);
  o[oi] = x * l;
  o[oi + 1] = y * l;
  o[oi + 2] = z * l;
  o[oi + 3] = w * l;
}
// quaternion from an orthonormal basis (columns X, Y, Z)
export function qbasis(o, i, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const t = xx + yy + zz;
  let s;
  if (t > 0) {
    s = 0.5 / Math.sqrt(t + 1);
    o[i + 3] = 0.25 / s;
    o[i] = (yz - zy) * s;
    o[i + 1] = (zx - xz) * s;
    o[i + 2] = (xy - yx) * s;
  } else if (xx > yy && xx > zz) {
    s = 2 * Math.sqrt(1 + xx - yy - zz);
    o[i + 3] = (yz - zy) / s;
    o[i] = 0.25 * s;
    o[i + 1] = (yx + xy) / s;
    o[i + 2] = (zx + xz) / s;
  } else if (yy > zz) {
    s = 2 * Math.sqrt(1 + yy - xx - zz);
    o[i + 3] = (zx - xz) / s;
    o[i] = (yx + xy) / s;
    o[i + 1] = 0.25 * s;
    o[i + 2] = (zy + yz) / s;
  } else {
    s = 2 * Math.sqrt(1 + zz - xx - yy);
    o[i + 3] = (xy - yx) / s;
    o[i] = (zx + xz) / s;
    o[i + 1] = (zy + yz) / s;
    o[i + 2] = 0.25 * s;
  }
}
export function qaxis(o, i, x, y, z, a) {
  const s = Math.sin(a / 2);
  o[i] = x * s;
  o[i + 1] = y * s;
  o[i + 2] = z * s;
  o[i + 3] = Math.cos(a / 2);
}

// two bones a -> mid -> target. pole = direction the middle joint points to. kind +1 arms (elbow back), -1 legs (knee forward).
// writes the quaternions of both bones (bind: limb hangs along -y) and the positions of mid and end
// The side a limb bends to. When the direction it should bend to (the pole) and the limb itself come to lie in one line, the answer goes over to the other side, and elbow and knee would stand
// somewhere else in the next picture (measured: 64 cm). So every limb of a figure remembers where it bent to a picture ago; that is carried along with the limb, and from there it may turn round the limb by `max`
// a picture, the less the less the pole has to say. Hand and foot are always exact: only the joint between them travels. S2, notes/tests/anim-audit.mjs
export class Bend {
  constructor() {
    this.on = false;
    this.max = 0;
    this.o = new Float64Array(6);
    this.n = new Float64Array(6);
    this.set = false;
  }
  next(dt, fresh) {
    if (this.set && !fresh) {
      this.o.set(this.n);
      this.on = true;
    } else this.on = false;
    this.set = false;
    this.max = 26 * dt;
  }
}
export function solve2(P, Q, ia, ib, ic, L1, L2, tx, ty, tz, px, py, pz, kind, mem) {
  const a = ia * 3,
    ax = P[a],
    ay = P[a + 1],
    az = P[a + 2];
  let dx = tx - ax,
    dy = ty - ay,
    dz = tz - az,
    d = Math.hypot(dx, dy, dz) || 1e-5;
  const max = (L1 + L2) * 0.9985;
  const D = clamp(d, Math.abs(L1 - L2) * 1.02 + 0.001, max);
  dx /= d;
  dy /= d;
  dz /= d;
  const pn = mem ? Math.hypot(px, py, pz) || 1 : 1,
    k = px * dx + py * dy + pz * dz;
  px -= dx * k;
  py -= dy * k;
  pz -= dz * k;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-4) {
    px = 0;
    py = 0;
    pz = kind;
    const k2 = pz * dz;
    px -= dx * k2;
    py -= dy * k2;
    pz -= dz * k2;
    pl = Math.hypot(px, py, pz) || 1;
  }
  px /= pl;
  py /= pl;
  pz /= pl;
  if (mem) {
    const o = mem.o,
      n = mem.n;
    if (mem.on) {
      const c = o[3] * dx + o[4] * dy + o[5] * dz;
      if (c > -0.9) {
        // the old side, carried along with the limb
        const wx = o[4] * dz - o[5] * dy,
          wy = o[5] * dx - o[3] * dz,
          wz = o[3] * dy - o[4] * dx,
          x = o[0],
          y = o[1],
          z = o[2],
          ax1 = wy * z - wz * y,
          ay1 = wz * x - wx * z,
          az1 = wx * y - wy * x,
          q = 1 / (1 + c);
        let qx = x + ax1 + (wy * az1 - wz * ay1) * q,
          qy = y + ay1 + (wz * ax1 - wx * az1) * q,
          qz = z + az1 + (wx * ay1 - wy * ax1) * q;
        const e = qx * dx + qy * dy + qz * dz;
        qx -= e * dx;
        qy -= e * dy;
        qz -= e * dz;
        const l = Math.hypot(qx, qy, qz);
        if (l > 0.2) {
          qx /= l;
          qy /= l;
          qz /= l;
          const sx = dy * qz - dz * qy,
            sy = dz * qx - dx * qz,
            sz = dx * qy - dy * qx,
            an = Math.atan2(px * sx + py * sy + pz * sz, px * qx + py * qy + pz * qz),
            mx = mem.max * (0.2 + 0.8 * sat((pl / pn - 0.08) / 0.3));
          if (Math.abs(an) > mx) {
            const a1 = an < 0 ? -mx : mx,
              cc = Math.cos(a1),
              ss = Math.sin(a1);
            px = qx * cc + sx * ss;
            py = qy * cc + sy * ss;
            pz = qz * cc + sz * ss;
          }
        }
      }
    }
    n[0] = px;
    n[1] = py;
    n[2] = pz;
    n[3] = dx;
    n[4] = dy;
    n[5] = dz;
    mem.set = true;
  }
  const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1),
    sa = Math.sqrt(1 - ca * ca);
  const mx = ax + (dx * ca + px * sa) * L1,
    my = ay + (dy * ca + py * sa) * L1,
    mz = az + (dz * ca + pz * sa) * L1,
    ex = ax + dx * D,
    ey = ay + dy * D,
    ez = az + dz * D;
  // hinge axis
  let hx = (py * dz - pz * dy) * kind,
    hy = (pz * dx - px * dz) * kind,
    hz = (px * dy - py * dx) * kind;
  limb(Q, ia * 4, hx, hy, hz, mx - ax, my - ay, mz - az, L1);
  limb(Q, ib * 4, hx, hy, hz, ex - mx, ey - my, ez - mz, L2);
  P[ib * 3] = mx;
  P[ib * 3 + 1] = my;
  P[ib * 3 + 2] = mz;
  P[ic * 3] = ex;
  P[ic * 3 + 1] = ey;
  P[ic * 3 + 2] = ez;
  return D;
}
function limb(Q, i, hx, hy, hz, dx, dy, dz, L) {
  const yx = -dx / L,
    yy = -dy / L,
    yz = -dz / L;
  qbasis(Q, i, hx, hy, hz, yx, yy, yz, hy * yz - hz * yy, hz * yx - hx * yz, hx * yy - hy * yx);
}

export class Spring {
  constructor(k = 220, c = 20) {
    this.k = k;
    this.c = c;
    this.x = 0;
    this.v = 0;
  }
  step(target, dt) {
    const n = dt > 0.012 ? 2 : 1,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(v) {
    this.v += v;
  }
}
export const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
export const wob = (t, s = 0) => Math.sin(t + s) * 0.5 + Math.sin(t * 2.17 + s * 1.7) * 0.3 + Math.sin(t * 3.73 + s * 2.9) * 0.2;
