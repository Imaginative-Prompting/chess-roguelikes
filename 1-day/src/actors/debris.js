// Broken-off parts: every bone can become a small rigid body. Boxes with eight corners that bounce, slide and come to rest.
import { qrot, qmul } from './rig.js';
const _v = new Float32Array(6),
  _q = new Float32Array(8);
// what stays lying when he is dead; everything else sinks away after some seconds
const WRECK = {
  p: 'head sh wp chest hips shinR legL padL foreR sk5 sk0',
  n: 'wp chest neck head hips footR padR shinL foreL sk5 sk2',
  b: 'head wp chest sk5 sk9 sk2 foreL hips legR cens padL',
  r: 'chest head foreL handR padR footR hips shinL key sk8',
  q: 'head wp wq chest sk3 sk9 foreR fan0 fan3 legL hips',
};
export class Debris {
  constructor(actor) {
    const nb = actor.nb;
    this.A = actor;
    this.P = new Float32Array(nb * 3);
    this.Q = new Float32Array(nb * 4);
    this.V = new Float32Array(nb * 3);
    this.W = new Float32Array(nb * 3);
    this.on = new Uint8Array(nb);
    this.age = new Float32Array(nb);
    this.life = new Float32Array(nb);
    this.scale = new Float32Array(nb).fill(1);
    this.B = actor.model.boxes;
    this.done = false;
    this.still = false;
    this.rest = new Uint8Array(nb);
    this.keep = new Uint8Array(nb);
    this.wait = new Float32Array(nb);
    /* seconds it still holds */ this.drag = 0;
    this.wreck =
      actor.role === 'enemy' || actor.role === 'boss'
        ? (WRECK[actor.kind] || '')
            .split(' ')
            .map((n) => actor.id[n])
            .filter((i) => i !== undefined)
        : [];
    this.rootX = actor.root.position.x;
    this.rootZ = actor.root.position.z;
    this.rootY = actor.ry;
  }
  free(i, dx, dz, power, all) {
    const A = this.A,
      a = i * 3,
      b = i * 4;
    const cy = Math.cos(A.ry),
      sy = Math.sin(A.ry),
      lx = cy * dx - sy * dz,
      lz = sy * dx + cy * dz;
    this.P.set(A.P.subarray(a, a + 3), a);
    this.Q.set(A.Q.subarray(b, b + 4), b);
    this.on[i] = 1;
    this.age[i] = 0;
    this.scale[i] = 1;
    this.rest[i] = 0;
    this.wait[i] = 0;
    const R = Math.random,
      k = (all ? 1.5 : 1.9) + power * (all ? 1.15 : 0.7),
      y = A.P[a + 1];
    const ox = A.P[a] - A.P[0],
      oz = A.P[a + 2] - A.P[2];
    this.V[a] = lx * k * (0.5 + R()) + ox * 3.2 + (R() - 0.5) * 2.4;
    this.V[a + 1] = 1.4 + R() * 2.6 + y * 0.9 + power * 0.35;
    this.V[a + 2] = lz * k * (0.5 + R()) + oz * 3.2 + (R() - 0.5) * 2.4;
    for (let c = 0; c < 3; c++) this.W[a + c] = (R() - 0.5) * (all ? 15 : 22);
    this.life[i] = (all ? 3.2 : 2.6) + R() * 1.2;
    if (!this.B[i]) this.life[i] = 0;
    else if (all && this.wreck.includes(i) && A.promoT === undefined) {
      this.keep[i] = 1;
      this.life[i] = 1e9;
    }
    this.still = false;
  }
  step(dt) {
    dt = Math.min(dt, 0.034);
    if (dt <= 0 || this.still) return;
    const { P, Q, V, W, B, on, age, life } = this,
      A = this.A;
    let any = false,
      moves = false;
    // pieces lie in the room, he may walk on: undo the movement of his root
    const rx = A.root.position.x,
      rz = A.root.position.z,
      S = A.scale;
    if (!A.dead) {
      const c0 = Math.cos(this.rootY),
        s0 = Math.sin(this.rootY),
        c1 = Math.cos(A.ry),
        s1 = Math.sin(A.ry),
        dy = (this.rootY - A.ry) / 2;
      _q[4] = 0;
      _q[5] = Math.sin(dy);
      _q[6] = 0;
      _q[7] = Math.cos(dy);
      for (let i = 0; i < on.length; i++)
        if (on[i]) {
          const a = i * 3,
            wx = this.rootX + (c0 * P[a] + s0 * P[a + 2]) * S - rx,
            wz = this.rootZ + (-s0 * P[a] + c0 * P[a + 2]) * S - rz;
          P[a] = (c1 * wx - s1 * wz) / S;
          P[a + 2] = (s1 * wx + c1 * wz) / S;
          const vx = c0 * V[a] + s0 * V[a + 2],
            vz = -s0 * V[a] + c0 * V[a + 2];
          V[a] = c1 * vx - s1 * vz;
          V[a + 2] = s1 * vx + c1 * vz;
          qmul(_q, 0, _q, 4, Q, i * 4);
          Q.set(_q.subarray(0, 4), i * 4);
        }
    }
    this.rootX = rx;
    this.rootZ = rz;
    this.rootY = A.ry;
    const floor = -A.root.position.y / S;
    const n = 2,
      h = dt / n,
      air = Math.exp(-this.drag * h);
    for (let i = 0; i < on.length; i++) {
      if (!on[i]) continue;
      if (this.wait[i] > 0) {
        this.wait[i] -= dt;
        any = moves = true;
        continue;
      }
      const a = i * 3,
        b = i * 4;
      age[i] += dt;
      const left = life[i] - age[i];
      if (left <= 0) {
        on[i] = 0;
        this.scale[i] = 0;
        continue;
      }
      any = true;
      if (left < 0.6) {
        P[a + 1] -= dt * 0.35;
        moves = true;
        continue;
      }
      if (this.rest[i] > 20) {
        if (!this.keep[i]) moves = true;
        continue;
      }
      moves = true;
      const bx = B[i],
        r2 = bx.r2;
      for (let s = 0; s < n; s++) {
        if (air < 1) {
          V[a] *= air;
          V[a + 2] *= air;
        }
        V[a + 1] -= 15 * h;
        P[a] += V[a] * h;
        P[a + 1] += V[a + 1] * h;
        P[a + 2] += V[a + 2] * h;
        const wx = W[a],
          wy = W[a + 1],
          wz = W[a + 2],
          x = Q[b],
          y = Q[b + 1],
          z = Q[b + 2],
          w = Q[b + 3];
        Q[b] += 0.5 * h * (wx * w + wy * z - wz * y);
        Q[b + 1] += 0.5 * h * (wy * w + wz * x - wx * z);
        Q[b + 2] += 0.5 * h * (wz * w + wx * y - wy * x);
        Q[b + 3] += 0.5 * h * (-wx * x - wy * y - wz * z);
        const l = 1 / Math.hypot(Q[b], Q[b + 1], Q[b + 2], Q[b + 3]);
        Q[b] *= l;
        Q[b + 1] *= l;
        Q[b + 2] *= l;
        Q[b + 3] *= l;
        // corners against the floor. the centre of mass is the middle of the box
        qrot(_v, 3, Q, b, bx.c[0], bx.c[1], bx.c[2]);
        let pen = 0,
          hits = 0;
        for (let k = 0; k < 8; k++) {
          qrot(
            _v,
            0,
            Q,
            b,
            bx.c[0] + (k & 1 ? bx.h[0] : -bx.h[0]),
            bx.c[1] + (k & 2 ? bx.h[1] : -bx.h[1]),
            bx.c[2] + (k & 4 ? bx.h[2] : -bx.h[2]),
          );
          const wy2 = P[a + 1] + _v[1] - floor;
          if (wy2 >= 0) continue;
          hits++;
          pen = Math.max(pen, -wy2);
          const ox = _v[0] - _v[3],
            oy = _v[1] - _v[4],
            oz = _v[2] - _v[5];
          const vx = V[a] + W[a + 1] * oz - W[a + 2] * oy,
            vy = V[a + 1] + W[a + 2] * ox - W[a] * oz,
            vz = V[a + 2] + W[a] * oy - W[a + 1] * ox;
          if (vy > 0) continue;
          const I = r2,
            jn = ((-(1 + (vy < -1.2 ? 0.34 : 0)) * vy) / (1 + (ox * ox + oz * oz) / I)) * 0.6;
          const jt = 0.42 * jn,
            vt = Math.hypot(vx, vz) || 1e-5,
            f = Math.min(jt / vt, 0.5);
          const jx = -vx * f,
            jz = -vz * f;
          V[a] += jx;
          V[a + 1] += jn;
          V[a + 2] += jz;
          W[a] += (oy * jz - oz * jn) / I;
          W[a + 1] += (oz * jx - ox * jz) / I;
          W[a + 2] += (ox * jn - oy * jx) / I;
        }
        if (hits) {
          P[a + 1] += pen * 0.6;
          const d = Math.exp(-5 * h * hits * 0.5);
          W[a] *= d;
          W[a + 1] *= d;
          W[a + 2] *= d;
          if (
            Math.abs(V[a]) + Math.abs(V[a + 1]) + Math.abs(V[a + 2]) < 0.22 &&
            Math.abs(W[a]) + Math.abs(W[a + 1]) + Math.abs(W[a + 2]) < 0.5
          )
            this.rest[i]++;
          else this.rest[i] = 0;
        }
        for (let k = 0; k < 3; k++) W[a + k] = Math.max(-26, Math.min(26, W[a + k]));
      }
    }
    this.done = !any && A.dead;
    this.still = !moves && A.dead;
  }
  /** somebody walks into what lies here (x, z, r: metres of the room; what is lower than his knee he steps over): it slides and rolls out of his way.
   *  half: not one place but a line of writing, so far to the left and to the right of x; what lies on it goes off to its long sides */
  shove(x, z, r, knee, half = 0) {
    const { P, Q, V, W, B, on } = this,
      A = this.A,
      S = A.scale,
      c = Math.cos(A.ry),
      s = Math.sin(A.ry),
      wx = x - A.root.position.x,
      wz = z - A.root.position.z,
      X = (c * wx - s * wz) / S,
      Z = (s * wx + c * wz) / S;
    for (let i = 0; i < on.length; i++) {
      if (!on[i] || !B[i] || this.wait[i] > 0 || this.life[i] - this.age[i] < 0.6) continue;
      const a = i * 3,
        bx = B[i];
      qrot(_v, 3, Q, i * 4, bx.c[0], bx.c[1], bx.c[2]);
      const own = (bx.h[0] + bx.h[1] + bx.h[2]) / 3;
      let dx = P[a] + _v[3] - X,
        dz = P[a + 2] + _v[5] - Z;
      if (half) {
        const along = Math.max(-half / S, Math.min(half / S, c * dx + s * dz)); // (c, s: the x of the room as he sees it)
        dx -= along * c;
        dz -= along * s;
      }
      const d = Math.hypot(dx, dz),
        far = r / S + own * 1.15;
      if (d >= far || (P[a + 1] + _v[4] + own) * S < knee) continue;
      const ux = d > 1e-3 ? dx / d : half ? -s : 1,
        uz = d > 1e-3 ? dz / d : half ? c : 0,
        want = (1.6 + 5 * (1 - d / far)) / S,
        go = want - V[a] * ux - V[a + 2] * uz;
      if (go <= 0) continue;
      V[a] += ux * go * 0.5;
      V[a + 2] += uz * go * 0.5;
      V[a + 1] = Math.max(V[a + 1], 0.35 * want);
      W[a] += ((uz * want) / own - W[a]) * 0.25;
      W[a + 2] += ((-ux * want) / own - W[a + 2]) * 0.25;
      this.rest[i] = 0;
      this.still = false;
    }
  }
  /** let everything come to rest at once */
  settle() {
    for (let n = 0; n < 420 && !this.still; n++) this.step(1 / 60);
  }
}
