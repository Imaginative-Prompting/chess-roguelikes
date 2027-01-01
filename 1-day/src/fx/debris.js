// Solid bits that fly, bounce and lie around: chips of wood, stone, marble, brass, paper. Most sink away after a while; of furniture and walls many stay until the room is gone.
import * as THREE from 'three';
import { rbox } from '../world/geo.js';

const G9 = 21;
export function createDebris(G) {
  const S = G.surface; // a real chip: a lump cut by a few random planes, hard edges
  const chunk = (seed, cuts = 9) => {
    let r = seed * 77.7;
    const rnd = () => {
      r = Math.sin(r * 12.9898 + 4.1) * 43758.5453;
      return (r -= Math.floor(r));
    };
    const g = new THREE.IcosahedronGeometry(1, 1),
      p = g.attributes.position,
      v = new THREE.Vector3();
    const pl = Array.from({ length: cuts }, () => {
      const n = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      return [n, 0.34 + rnd() * 0.42];
    });
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (let k = 0; k < 2; k++)
        for (const [n, d] of pl) {
          const e = v.dot(n) - d;
          if (e > 0) v.addScaledVector(n, -e);
        }
      v.y *= 0.72;
      p.setXYZ(i, v.x * 1.35, v.y * 1.35, v.z * 1.1);
    }
    g.computeVertexNormals();
    return g;
  };
  const splinter = (() => {
    const g = new THREE.CylinderGeometry(0.0, 0.26, 2, 5, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setX(i, p.getX(i) * (1 + 0.5 * Math.sin(i * 7.1)));
      p.setZ(i, p.getZ(i) * 0.55);
    }
    g.computeVertexNormals();
    return g;
  })();
  const plank = rbox(0.5, 2, 0.18, 0.03, 1);
  const sheet = new THREE.PlaneGeometry(1.5, 2, 2, 3);
  {
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 1.8) * 0.18);
    sheet.computeVertexNormals();
  }
  const mat = (o) => S({ space: 'object', instanceScale: true, ...o });
  const KIND = {
    stone: { geo: chunk(3), mat: mat({ name: 'dbStone', set: 'carved', scale: 1.6 }), n: 150, size: [0.04, 0.15], e: 0.32 },
    marble: { geo: chunk(8), mat: mat({ name: 'dbMarble', set: 'marbleLight', scale: 1.2 }), n: 90, size: [0.05, 0.16], e: 0.36 },
    onyx: { geo: chunk(8), mat: mat({ name: 'dbOnyx', set: 'marbleDark', scale: 1.2 }), n: 60, size: [0.05, 0.17], e: 0.36 },
    boxwood: {
      geo: splinter,
      mat: mat({ name: 'dbBox', set: 'timber', scale: 0.7, tint: 0xf2c68a, rough: [0.7, 0] }),
      n: 90,
      size: [0.05, 0.16],
      e: 0.42,
    },
    ebony: {
      geo: splinter,
      mat: mat({ name: 'dbEbony', set: 'timber', scale: 0.7, tint: 0x46342c, rough: [0.6, 0] }),
      n: 120,
      size: [0.05, 0.17],
      e: 0.42,
    },
    wood: { geo: plank, mat: mat({ name: 'dbWood', set: 'timber', scale: 1.2 }), n: 130, size: [0.12, 0.34], e: 0.35 },
    brass: { geo: chunk(5), mat: mat({ name: 'dbBrass', set: 'brass', scale: 0.8, metalness: 1 }), n: 64, size: [0.03, 0.08], e: 0.55 },
    earth: { geo: chunk(12), mat: mat({ name: 'dbEarth', set: 'ash', scale: 0.8, tint: 0x4e3624 }), n: 60, size: [0.03, 0.11], e: 0.08 },
    splint: {
      geo: splinter,
      mat: mat({ name: 'dbSplint', set: 'timber', scale: 0.7, tint: 0xa8835c }),
      n: 110,
      size: [0.05, 0.17],
      e: 0.4,
    },
    glass: {
      geo: chunk(21, 7),
      mat: new THREE.MeshStandardMaterial({
        name: 'dbGlass',
        color: 0xf4f2ec,
        metalness: 1,
        roughness: 0.04,
        emissive: 0xffd9a0,
        emissiveIntensity: 0.14,
        flatShading: true,
      }),
      n: 110,
      size: [0.02, 0.075],
      e: 0.42,
    },
    paper: {
      geo: sheet,
      mat: new THREE.MeshStandardMaterial({ color: 0xe4d8bc, roughness: 0.9, side: THREE.DoubleSide }),
      n: 80,
      size: [0.1, 0.16],
      e: 0.05,
      light: true,
    },
  };
  const M = new THREE.Matrix4(),
    dq = new THREE.Quaternion(),
    V = new THREE.Vector3(),
    SC = new THREE.Vector3(),
    AX = new THREE.Vector3();
  const R = Math.random;
  for (const k in KIND) {
    const K = KIND[k];
    const m = new THREE.InstancedMesh(K.geo, K.mat, K.n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.visible = false;
    M.makeScale(0, 0, 0);
    for (let i = 0; i < K.n; i++) m.setMatrixAt(i, M);
    K.mesh = m;
    K.items = Array.from({ length: K.n }, () => ({
      on: false,
      p: [0, 0, 0],
      v: [0, 0, 0],
      q: new THREE.Quaternion(),
      w: new THREE.Vector3(),
      s: 0.1,
      t: 0,
      life: 6,
      rest: false,
      still: false,
    }));
    K.head = 0;
    K.alive = 0;
    G.view.scene.add(m);
  }
  return {
    /** kind, position, {n, dx, dz: direction of the blow, power 1..5, size: factor, up} */
    burst(kind, x, y, z, { n = 10, dx = 0, dz = 0, power = 2, size = 1, up = 1, spread = 0.35, life = 2.6, stay = 0 } = {}) {
      const K = KIND[kind] || KIND.stone;
      K.mesh.visible = true;
      for (let i = 0; i < n; i++) {
        const o = K.items[K.head];
        K.head = (K.head + 1) % K.n;
        if (!o.on) K.alive++;
        const a = R() * 6.283,
          sp = (1.2 + R() * 3.2) * (0.6 + power * 0.32),
          f = (1 + R() * 3.4) * power * 0.85;
        o.on = true;
        o.rest = o.still = false;
        o.t = 0;
        o.life = R() < stay ? 1e9 : life * (0.7 + R() * 0.6);
        o.p[0] = x + (R() - 0.5) * spread * 2;
        o.p[1] = Math.max(0.05, y + (R() - 0.5) * spread * 2);
        o.p[2] = z + (R() - 0.5) * spread * 2;
        o.v[0] = Math.cos(a) * sp + dx * f;
        o.v[1] = (2.2 + R() * 4.2) * up * (0.7 + power * 0.14);
        o.v[2] = Math.sin(a) * sp + dz * f;
        o.w.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(26);
        o.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
        const [a0, a1] = K.size;
        o.s = (a0 + (a1 - a0) * R() * R()) * size;
      }
    },
    update(dt) {
      if (dt <= 0) return;
      for (const k in KIND) {
        const K = KIND[k];
        let any = false;
        if (!K.alive) {
          if (K.mesh.visible) K.mesh.visible = false;
          continue;
        }
        for (let i = 0; i < K.n; i++) {
          const o = K.items[i];
          if (!o.on || (o.still && o.t < o.life)) {
            if (o.on) o.t += dt;
            continue;
          }
          o.t += dt;
          any = true;
          let sink = 0;
          if (!o.rest) {
            o.v[1] -= (K.light ? 5 : G9) * dt;
            if (K.light) {
              o.v[0] *= 1 - 1.6 * dt;
              o.v[2] *= 1 - 1.6 * dt;
              o.v[1] = Math.max(o.v[1], -1.4);
            }
            for (let j = 0; j < 3; j++) o.p[j] += o.v[j] * dt;
            const fl = o.s * 0.35;
            if (o.p[1] < fl) {
              o.p[1] = fl;
              if (Math.abs(o.v[1]) < 1.3) {
                o.rest = o.still = true;
              }
              o.v[1] = -o.v[1] * K.e;
              o.v[0] *= 0.62;
              o.v[2] *= 0.62;
              o.w.multiplyScalar(0.55);
            }
            const a = o.w.length();
            if (a > 0.01) {
              AX.copy(o.w).divideScalar(a);
              dq.setFromAxisAngle(AX, a * dt);
              o.q.premultiply(dq);
            }
          }
          if (o.t > o.life) {
            sink = (o.t - o.life) * 0.35;
            if (sink > o.s * 1.4) {
              o.on = false;
              K.alive--;
              M.makeScale(0, 0, 0);
              K.mesh.setMatrixAt(i, M);
              continue;
            }
          }
          M.compose(V.set(o.p[0], o.p[1] - sink, o.p[2]), o.q, SC.set(o.s, o.s, o.s));
          K.mesh.setMatrixAt(i, M);
        }
        if (any) K.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    /** somebody wades through it (metres of the world, speed): what lies there jumps aside */
    stir(x, z, r, vx, vz) {
      const sp = Math.hypot(vx, vz);
      for (const k in KIND) {
        const K = KIND[k];
        if (K.alive)
          for (const o of K.items) {
            if (!o.on || !o.still || o.t > o.life) continue;
            const dx = o.p[0] - x,
              dz = o.p[2] - z,
              d2 = dx * dx + dz * dz;
            if (d2 > r * r) continue;
            const d = Math.sqrt(d2) || 1,
              f = sp * (0.18 + 0.3 * R());
            o.v[0] = (dx / d) * f + vx * 0.25;
            o.v[1] = 0.8 + R() * 0.22 * sp;
            o.v[2] = (dz / d) * f + vz * 0.25;
            o.w.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(18);
            o.rest = o.still = false;
          }
      }
    },
    /** what lies there to stay: { kind: [[x, y, z, quaternion, size]] } in cm and hundredths */
    dump(X, Z, max = 80) {
      const out = {};
      let n = 0;
      for (const k in KIND) {
        const l = [],
          h = (v) => Math.round(v * 100);
        if (KIND[k].alive)
          for (const o of KIND[k].items)
            if (o.on && o.life > 1e8 && n < max && Math.max(Math.abs(o.p[0] - X), Math.abs(o.p[2] - Z)) < 14) {
              n++;
              l.push([h(o.p[0] - X), h(o.s * 0.35), h(o.p[2] - Z), h(o.q.x), h(o.q.y), h(o.q.z), h(o.q.w), h(o.s)]);
            }
        if (l.length) out[k] = l;
      }
      return out;
    },
    restore(d, X, Z) {
      for (const k in d) {
        const K = KIND[k];
        if (!K) continue;
        K.mesh.visible = true;
        for (const [x, y, z, a, b, c, w, s] of d[k]) {
          const i = K.head,
            o = K.items[i];
          K.head = (i + 1) % K.n;
          if (!o.on) K.alive++;
          o.on = o.rest = o.still = true;
          o.t = 0;
          o.life = 1e9;
          o.p[0] = X + x / 100;
          o.p[1] = y / 100;
          o.p[2] = Z + z / 100;
          o.v[0] = o.v[1] = o.v[2] = 0;
          o.q.set(a, b, c, w).normalize();
          o.s = s / 100;
          K.mesh.setMatrixAt(i, M.compose(V.set(o.p[0], o.p[1], o.p[2]), o.q, SC.set(o.s, o.s, o.s)));
        }
        K.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    clear() {
      for (const k in KIND) {
        const K = KIND[k];
        K.alive = 0;
        M.makeScale(0, 0, 0);
        for (let i = 0; i < K.n; i++) {
          K.items[i].on = false;
          K.mesh.setMatrixAt(i, M);
        }
        K.mesh.instanceMatrix.needsUpdate = true;
        K.mesh.visible = false;
      }
    },
  };
}
