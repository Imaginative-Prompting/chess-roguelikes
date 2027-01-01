// The iron between a pawn and the one he covers. It hangs, it swings, it runs taut. When one of the two is gone the links fall where they are, and lie there.
import * as THREE from 'three';

const N = 14,
  MAX = 4,
  LEN = 2.9,
  NOM = LEN / N,
  TAU = Math.PI * 2,
  rr = (a, b) => a + (b - a) * Math.random();
const M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0),
  D = new THREE.Vector3(),
  P = new THREE.Vector3(),
  S1 = new THREE.Vector3(),
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  E = new THREE.Euler();
let geo = null;
const link = () => geo || (geo = new THREE.TorusGeometry(0.094, 0.03, 6, 9).scale(1, 1.5, 1));

/** body(e) -> {x, y, z, h, r} in world metres */
export function createChains(G, fx, body) {
  const list = [];
  let mesh = null,
    dirty = 0;
  const make = () => {
    mesh = new THREE.InstancedMesh(link(), G.mat.ironObj, N * MAX);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    G.view.scene.add(mesh);
  };
  // where it is fastened: at the belt, on the side of the other one
  const ends = (c) => {
    const a = body(c.a),
      b = body(c.b),
      dx = b.x - a.x,
      dz = b.z - a.z,
      d = Math.hypot(dx, dz) || 1;
    A.set(a.x + (dx / d) * a.r * 0.7, a.y + Math.min(1.25, a.h * 0.5), a.z + (dz / d) * a.r * 0.7);
    B.set(b.x - (dx / d) * b.r * 0.7, b.y + Math.min(1.25, b.h * 0.5), b.z - (dz / d) * b.r * 0.7);
  };
  const put = (i, x, y, z, q, s) => {
    M4.compose(P.set(x, y, z), q, S1.set(1, s, 1));
    mesh.setMatrixAt(i, M4);
  };
  return {
    /** a covers b */
    add(a, b) {
      const old = list.find((c) => c.a === a && !c.down);
      if (old) {
        old.b = b;
        return;
      }
      if (!mesh) make();
      if (list.length >= MAX) list.shift();
      const c = { a, b, k: 0, down: null, t: 0 };
      ends(c);
      c.p = A.clone().add(B).multiplyScalar(0.5);
      c.o = c.p.clone();
      list.push(c);
      dirty = 2;
    },
    cut(a) {
      for (const c of list) if (c.a === a && !c.down) this.fall(c);
    },
    // somebody has taken: the blow runs along the chain to the one behind
    pulse(a) {
      const c = list.find((q) => q.a === a && !q.down);
      if (!c) return;
      ends(c);
      const m = c.p;
      for (const [u, v] of [
        [B, m],
        [m, A],
      ])
        fx.S.add({ a: [u.x, u.y, u.z], b: [v.x, v.y, v.z], w: 0.3, col: [9, 1.1, 0.5], k: 0.8, kind: 2, life: 0.2 });
      fx.sparks(A.x, A.y, A.z, { n: 8, power: 1.4, col: [9, 1.4, 0.6] });
      c.o.y -= 0.05;
    },
    fall(c) {
      if (!mesh) return;
      const i0 = list.indexOf(c) * N;
      c.down = [];
      c.t = 0;
      for (let i = 0; i < N; i++) {
        mesh.getMatrixAt(i0 + i, M4);
        const e = M4.elements,
          u = (i + 0.5) / N;
        c.down.push({
          x: e[12],
          y: e[13],
          z: e[14],
          vx: rr(-1.3, 1.3),
          vy: rr(0.6, 2.8) * (0.5 + 2 * u * (1 - u)),
          vz: rr(-1.3, 1.3),
          rx: rr(0, TAU),
          ry: rr(0, TAU),
          wx: rr(-14, 14),
          wy: rr(-9, 9),
          s: 1,
          on: false,
        });
      }
      ends(c);
      fx.sparks(c.p.x, c.p.y, c.p.z, { n: 12, power: 1.6, col: [6, 4, 2.4] });
      dirty = 2;
    },
    update(dt) {
      if (!mesh || !list.length) return;
      let busy = false;
      list.forEach((c, k) => {
        const i0 = k * N;
        if (!c.down && (c.a.dead || c.a.out || c.b.dead)) this.fall(c);
        if (c.down) {
          // each link by itself: it falls, jumps once, lies flat
          if (c.t > 2.2) return;
          c.t += dt;
          busy = true;
          c.down.forEach((l, i) => {
            if (!l.on) {
              l.vy -= 13 * dt;
              l.x += l.vx * dt;
              l.y += l.vy * dt;
              l.z += l.vz * dt;
              l.rx += l.wx * dt;
              l.ry += l.wy * dt;
              if (l.y < 0.035) {
                l.y = 0.035;
                if (l.vy < -1.6) {
                  l.vy *= -0.32;
                  l.vx *= 0.55;
                  l.vz *= 0.55;
                  l.wx *= 0.5;
                  l.wy *= 0.6;
                } else {
                  l.on = true;
                  l.rx = Math.PI / 2;
                }
              }
            }
            put(i0 + i, l.x, l.y, l.z, Q.setFromEuler(E.set(l.rx, 0, l.ry, 'YXZ')), 1);
          });
          return;
        }
        busy = true;
        ends(c);
        c.k = Math.min(1, c.k + dt * 5);
        const p = c.p,
          o = c.o,
          h = Math.min(dt, 0.033);
        {
          const vx = (p.x - o.x) * 0.965,
            vy = (p.y - o.y) * 0.965,
            vz = (p.z - o.z) * 0.965;
          o.copy(p);
          p.x += vx;
          p.y += vy - 9.8 * h * h;
          p.z += vz;
        }
        const half = Math.max(LEN / 2, A.distanceTo(B) / 2 + 0.02);
        for (let n = 0; n < 4; n++)
          for (const e of [A, B]) {
            D.subVectors(p, e);
            const d = D.length();
            if (d > half) p.addScaledVector(D, half / d - 1);
          }
        if (p.y < 0.12) p.y = 0.12;
        for (let i = 0; i < N; i++) {
          // a parabola through both belts and the weight in the middle
          const t = (i + 0.5) / N,
            w = 4 * t * (1 - t),
            w1 = 4 * (1 - 2 * t),
            mx = (A.x + B.x) / 2,
            my = (A.y + B.y) / 2,
            mz = (A.z + B.z) / 2;
          const x = A.x + (B.x - A.x) * t + (p.x - mx) * w,
            y = A.y + (B.y - A.y) * t + (p.y - my) * w,
            z = A.z + (B.z - A.z) * t + (p.z - mz) * w;
          D.set(B.x - A.x + (p.x - mx) * w1, B.y - A.y + (p.y - my) * w1, B.z - A.z + (p.z - mz) * w1);
          const seg = D.length() / N;
          D.normalize();
          Q.setFromUnitVectors(UP, D);
          Q2.setFromAxisAngle(UP, ((i % 2) * Math.PI) / 2 + 0.4);
          Q.multiply(Q2);
          put(i0 + i, x, Math.max(0.04, y), z, Q, Math.min(2.4, Math.max(0.8, seg / NOM)) * c.k);
        }
      });
      if (busy || dirty > 0) {
        dirty--;
        mesh.count = list.length * N;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      list.length = 0;
      if (mesh) {
        mesh.removeFromParent();
        mesh.dispose();
        mesh = null;
      }
    },
  };
}
