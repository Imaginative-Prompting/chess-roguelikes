// The king has fallen. Where can one stand on him?
// His whole skin goes into a map of heights of the room (cells of 7 cm), then every place is tried: two feet of the right size, how level it is,
// whether anything of him is in the way of the one who stands there, and whether anything hides those feet from the camera.
// Shared out over five frames (`next()` until it is done), 2-3 ms each: he lies still by then.
import { KIND } from './clips.js';

const CELL = 0.07,
  N = 168,
  HALF = (N * CELL) / 2;
const THIN = /^(wp|wq|crown|gem|th|lamp|keyp|beard|head|hand|fore|cape)/; // of these nothing carries anybody, but they can be in the way

export function* perchOn(A, who) {
  const g = A.mesh.geometry,
    p = g.attributes.position.array,
    d = g.attributes.aDat.array,
    ix = g.index.array,
    n = p.length / 3,
    M = A.skel.boneMatrices,
    S = A.scale;
  const kind = A.model.bones.map((b, i) => (A.lost[i] || A.hid[i] ? 0 : THIN.test(b.name) ? 1 : 2)),
    trunk = A.model.bones.map((b) => (/^(chest|spine|hips|pad|collar)/.test(b.name) ? 0.22 : /^arm/.test(b.name) ? 0.08 : 0));
  const c = Math.cos(A.ry),
    s = Math.sin(A.ry),
    r = A.root.position,
    ch = A.id.chest,
    b0 = A.bind.subarray(ch * 3, ch * 3 + 3),
    m0 = M.subarray(ch * 16, ch * 16 + 16),
    cx0 = (m0[0] * b0[0] + m0[4] * b0[1] + m0[8] * b0[2] + m0[12]) * S,
    cz0 = (m0[2] * b0[0] + m0[6] * b0[1] + m0[10] * b0[2] + m0[14]) * S,
    mx = r.x + c * cx0 + s * cz0,
    mz = r.z - s * cx0 + c * cz0;
  // 1. where every point of him is now (metres of the room, seen from his chest)
  const W = new Float32Array(n * 3),
    [fx, fz] = A.topD; // he still rocks a little: every point is turned on to where it will rest
  for (let part = 0; part < 2; part++) {
    const cr = Math.cos(A.topRest || 0),
      sr = Math.sin(A.topRest || 0);
    for (let i = (n * part) >> 1, e = (n * (part + 1)) >> 1; i < e; i++) {
      const o = d[i * 4 + 3] * 16,
        x = p[i * 3],
        y = p[i * 3 + 1],
        z = p[i * 3 + 2],
        x1 = M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12],
        y1 = M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13],
        z1 = M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14];
      const e1 = x1 * fx + z1 * fz - 0.4,
        de = e1 * cr + y1 * sr - e1,
        X = (x1 + de * fx) * S,
        Z = (z1 + de * fz) * S;
      W[i * 3] = r.x + c * X + s * Z - mx;
      W[i * 3 + 1] = (y1 * cr - e1 * sr) * S;
      W[i * 3 + 2] = r.z - s * X + c * Z - mz;
    }
    yield;
  }
  // 2. the map: H = what carries, O = everything, B = which part of him it is
  const H = new Float32Array(N * N).fill(-1),
    O = new Float32Array(N * N).fill(-1),
    B = new Uint8Array(N * N),
    T = ix.length / 3;
  for (let part = 0; part < 2; part++) {
    for (let t = Math.floor((T * part) / 2), e = Math.floor((T * (part + 1)) / 2); t < e; t++) {
      const a = ix[t * 3],
        b = ix[t * 3 + 1],
        q = ix[t * 3 + 2],
        bone = d[a * 4 + 3],
        k = kind[bone];
      if (!k) continue;
      const ax = W[a * 3],
        az = W[a * 3 + 2],
        bx = W[b * 3],
        bz = W[b * 3 + 2],
        cx = W[q * 3],
        cz = W[q * 3 + 2];
      const u0 = Math.ceil((Math.min(ax, bx, cx) + HALF) / CELL - 0.5),
        u1 = Math.floor((Math.max(ax, bx, cx) + HALF) / CELL - 0.5),
        v0 = Math.ceil((Math.min(az, bz, cz) + HALF) / CELL - 0.5),
        v1 = Math.floor((Math.max(az, bz, cz) + HALF) / CELL - 0.5);
      if (u0 > u1 || v0 > v1 || u0 < 0 || v0 < 0 || u1 >= N || v1 >= N) continue;
      const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (D > -1e-9 && D < 1e-9) continue;
      for (let v = v0; v <= v1; v++)
        for (let u = u0; u <= u1; u++) {
          const x = (u + 0.5) * CELL - HALF,
            z = (v + 0.5) * CELL - HALF,
            l = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D,
            m = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D;
          if (l < 0 || m < 0 || l + m > 1) continue;
          const y = l * W[a * 3 + 1] + m * W[b * 3 + 1] + (1 - l - m) * W[q * 3 + 1],
            i = v * N + u;
          if (y > O[i]) O[i] = y;
          if (k === 2 && y > H[i]) {
            H[i] = y;
            B[i] = bone;
          }
        }
    }
    yield;
  }
  // 3. every place, for feet of his size (he looks to us: his left foot is on the right, +x)
  const K = KIND[who?.kind || 'p'] || KIND.p,
    k = (who?.height || 1.75) / 1.75,
    f = Math.round(((K.stance ?? 0.105) + 0.09) / CELL),
    sw = Math.max(1, Math.round((0.045 * k) / CELL)),
    sl = Math.max(1, Math.round((0.12 * k) / CELL)),
    bw = Math.round((0.32 * k) / CELL),
    bd = Math.round((0.26 * k) / CELL),
    sole = [0, 0];
  const foot = (u, v) => {
    let hi = -1,
      m = 0,
      q = 0;
    for (let j = -sl; j <= sl; j++)
      for (let i = -sw; i <= sw; i++) {
        const h = H[(v + j) * N + u + i];
        if (h > hi) hi = h;
      }
    for (let j = -sl; j <= sl; j++)
      for (let i = -sw; i <= sw; i++) {
        m++;
        if (H[(v + j) * N + u + i] > hi - 0.09 * k) q++;
      }
    sole[0] = hi;
    sole[1] = q / m;
  };
  let best = -1e9,
    P = null;
  const E = N - 12 - Math.max(bw, bd);
  for (let v = 12 + bd; v < E; v += 2)
    for (let u = 12 + bw; u < E; u += 2) {
      if (H[v * N + u] < 0.7) continue;
      foot(u + f, v);
      const hl = sole[0],
        gl = sole[1];
      if (hl < 0.7) continue;
      foot(u - f, v);
      const hr = sole[0],
        gr = sole[1];
      if (hr < 0.7) continue;
      const y = Math.min(hl, hr),
        step = Math.abs(hl - hr);
      if (step > 0.34 * k) continue;
      let q =
        y +
        trunk[B[v * N + u]] -
        1.1 * Math.max(0, step - 0.1 * k) -
        1.3 * (2 - gl - gr) -
        0.05 * Math.hypot((u + 0.5) * CELL - HALF, (v + 0.5) * CELL - HALF);
      if (q < best) continue;
      let top = 0;
      for (let j = -bd; j <= bd; j += 2) for (let i = -bw; i <= bw; i += 2) top = Math.max(top, O[(v + j) * N + u + i]);
      q -= 2.2 * Math.max(0, top - Math.max(hl, hr) - 0.1 * k);
      if (q < best) continue; // his hand, a blade: not where I stand
      const X = (u + 0.5) * CELL - HALF,
        Z = (v + 0.5) * CELL - HALF,
        yw = X + mx > 0 ? -0.3 : 0.3,
        dx = Math.sin(yw),
        dz = Math.cos(yw);
      let hide = 0;
      for (let a = 0.22 * k; a < 4.2; a += 0.11)
        for (let w = -1; w <= 1; w++) {
          const i = Math.floor((X + dx * a + w * 0.16 * k + HALF) / CELL),
            j = Math.floor((Z + dz * a + HALF) / CELL);
          if (i < 0 || j < 0 || i >= N || j >= N) break;
          hide = Math.max(hide, O[j * N + i] - y - a * 0.13 - 0.03);
        }
      q -= 2.6 * Math.min(hide, 1.2);
      if (q > best) {
        best = q;
        P = { x: X + mx, y: y - 0.012, z: Z + mz, l: hl - y, r: hr - y, dx: c * fx + s * fz, dz: c * fz - s * fx };
      }
    }
  return P || { x: mx, y: Math.max(1, O[(N >> 1) * N + (N >> 1)]), z: mz, l: 0, r: 0, dx: c * fx + s * fz, dz: c * fz - s * fx }; // dx, dz: the way he lies
}
