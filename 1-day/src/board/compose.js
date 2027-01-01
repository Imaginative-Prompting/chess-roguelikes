// Where does the camera stand? Whoever matters is seen whole: nobody in front of him, nobody who fills the picture, nothing cut off.
// Tries a fan of places around the one we would like and takes the best.
import { STATUE, RAD } from './dive.js';

const UPPER = { p: 0.66, n: 0.95, b: 0.66, r: 0.9, q: 0.85, k: 0.72 }; // how wide a statue is above its foot, as a share of the foot
export const TABLE = [
  { x: 44, z: -212, H: 74, R: 15, by: 95 },
  { x: -262, z: -118, H: 76, R: 52, by: 40 },
]; // the candle (its glow fogs the lens) and the clock
export const statue = (h, w = 1) => ({ x: h.x, z: h.z, y0: 0, y1: STATUE[h.kind], r: RAD[h.kind] * 0.8, w });

/** who: [{x, z, y0, y1, r, w}]   want: an orbit   o.reach: how far to the sides (radians)   o.up: how much steeper   o.cost: what turning away costs   o.line: {x0, z0, x1, z1}, something that should be seen from the side
 *  o.order: {a, b, side, cost}: who[a] should stand on that side of who[b] (-1 left, 1 right; the nearer to 0, the less it matters) */
export function compose(
  P,
  who,
  want,
  { reach = 1.1, up = 0.42, cost = 0.3, skip = [], steps = 13, line = null, far = 1, front = 0.5, steep = 1.3, order = null } = {},
) {
  const L = [...P.map.values()].filter((h) => h.visible && !skip.includes(h)),
    asp = innerWidth / innerHeight,
    ty = Math.tan((want.fov * Math.PI) / 360),
    tx = ty * asp;
  let best = null;
  const W = who.map(() => ({})),
    pr = (o, C, F, R, U, x, z, y0, y1, r) => {
      // a box on the screen, -1..1 both ways
      const ax = x - C[0],
        az = z - C[2],
        d = ax * F[0] + (y0 - C[1]) * F[1] + az * F[2],
        e = ax * F[0] + (y1 - C[1]) * F[1] + az * F[2],
        sx = (ax * R[0] + az * R[2]) / (Math.max(d, 4) * tx);
      o.d = d;
      o.x = sx;
      o.r = r / (Math.max(d, 4) * tx);
      o.a = (ax * U[0] + (y0 - C[1]) * U[1] + az * U[2]) / (Math.max(d, 4) * ty);
      o.b = (ax * U[0] + (y1 - C[1]) * U[1] + az * U[2]) / (Math.max(e, 4) * ty);
      return o;
    },
    q = {},
    share = (s, x, r, a, b) =>
      (Math.max(0, Math.min(s.x + s.r, x + r) - Math.max(s.x - s.r, x - r)) * Math.max(0, Math.min(s.b, b) - Math.max(s.a, a))) /
      (2 * s.r * (s.b - s.a) || 1);
  for (let i = -steps; i <= steps; i++)
    for (let j = 0; j <= 5; j++)
      for (const k of far > 1 ? [1, far] : [1]) {
        const yaw = want.yaw + (i / steps) * reach,
          pitch = want.pitch + (j / 5) * up,
          dist = want.dist * k;
        let bad = Math.abs(i / steps) * reach * cost + (j / 5) * up * steep + (k - 1) * 0.8 + (front * (1 - Math.cos(yaw))) / 2;
        if (best && bad >= best.bad) continue;
        const sy = Math.sin(yaw),
          cy = Math.cos(yaw),
          sp = Math.sin(pitch),
          cp = Math.cos(pitch),
          C = [want.tx + sy * cp * dist, want.ty + sp * dist, want.tz + cy * cp * dist],
          F = [-sy * cp, -sp, -cy * cp],
          R = [cy, 0, -sy],
          U = [-sy * sp, cp, -cy * sp];
        who.forEach((s, n) => {
          const o = pr(W[n], C, F, R, U, s.x, s.z, s.y0, s.y1, s.r);
          bad += s.w * (Math.max(0, Math.abs(o.x) + o.r - 0.86) * 3 + Math.max(0, o.b - 0.84) * 3 + Math.max(0, -0.8 - o.a) * 2);
        });
        if (line) {
          const a = pr({}, C, F, R, U, line.x0, line.z0, 0, 1, 1),
            b = pr({}, C, F, R, U, line.x1, line.z1, 0, 1, 1),
            len = Math.hypot(line.x1 - line.x0, line.z1 - line.z0) / (dist * tx);
          bad += 1.8 * (1 - Math.min(1, Math.abs(a.x - b.x) / len));
        }
        if (order) bad += order.cost * Math.max(0, Math.min(1, -4 * order.side * (W[order.a].x - W[order.b].x)));
        for (let n = 1; n < W.length; n++)
          for (let m = 0; m < n; m++) {
            const a = W[n],
              b = W[m];
            if (who[n].alone !== false && who[m].alone !== false)
              bad += 2.5 * (a.d < b.d ? share(b, a.x, a.r, a.a, a.b) : share(a, b.x, b.r, b.a, b.b));
          } // nor in front of each other
        for (const t of TABLE) {
          const c = Math.hypot(C[0] - t.x, C[2] - t.z) - t.R;
          if (c < t.by) bad += ((t.by - c) / t.by) * 2.5;
          const o = pr(q, C, F, R, U, t.x, t.z, -10, t.H, t.R);
          if (o.d < 6) continue;
          W.forEach((s, n) => {
            if (o.d < s.d) bad += who[n].w * 5 * share(s, o.x, o.r, o.a, o.b);
          });
        }
        for (const h of L) {
          if (best && bad >= best.bad) break;
          const H = STATUE[h.kind],
            r = RAD[h.kind],
            o = pr(q, C, F, R, U, h.x, h.z, 0, H, r);
          if (o.d < -r) continue;
          const near = Math.hypot(C[0] - h.x, C[2] - h.z) - r;
          if (near < 14 && C[1] < H + 12) bad += (14 - near) * 0.25;
          if (o.d < 6) continue;
          const mid = o.a + (o.b - o.a) * 0.3,
            u = o.r * UPPER[h.kind];
          W.forEach((s, n) => {
            if (o.d < s.d - 3) bad += who[n].w * 5 * (share(s, o.x, o.r, o.a, mid) * 0.8 + share(s, o.x, u, mid, o.b));
          });
          if (2 * o.r > 0.34 && Math.abs(o.x) - o.r < 1 && o.b > -0.9)
            bad += (2 * o.r - 0.34) * 1.6 * (o.b > 0.2 ? 1.5 : 1) * (Math.abs(o.x) < 0.6 ? 1.4 : 0.8); // a tower right in front of the lens
        }
        if (!best || bad < best.bad) best = { ...want, yaw, pitch, dist, bad };
      }
  return best;
}
