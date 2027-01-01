// Things that are not nailed down. They sleep until somebody runs into them or a blow goes off nearby; then they fly, tumble, roll,
// bounce off the walls and come to rest on one of their sides. One draw call per kind.
import * as THREE from 'three';
import { BITS } from './bits.js';
import { clamp, ease } from '../core/math.js';

const Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  V = new THREE.Vector3(),
  W = new THREE.Vector3(),
  M = new THREE.Matrix4(),
  S = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  E = new THREE.Euler();
const AXIS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
].map((a) => new THREE.Vector3(...a));
const R = Math.random,
  geos = {};

export function createLoose(room, K) {
  const { G, group } = room,
    kinds = new Map(),
    awake = new Set();
  let g0 = 0,
    sndT = 0;
  const HALF = 12.15;
  const bus = (kind, act, o, p) => {
    if (room.quiet || (sndT > 0 && act !== 'break')) return;
    sndT = 0.045;
    G.bus?.emit('prop', { kind, act, x: room.X + o.x, z: room.Z + o.z, power: p });
  };
  const ext = (B, o, q) => {
    let h = 0;
    for (let i = 0; i < 3; i++) {
      V.copy(AXIS[i * 2]).applyQuaternion(q);
      h += Math.abs(V.y) * B.half[i];
    }
    return h * o.s;
  };
  const add = (
    kind,
    x,
    z,
    { y = null, ry = R() * 6.283, s = 1, lie = false, on = null, delay = 0.25 + R() * 0.5, col = null, gone = false } = {},
  ) => {
    const B = BITS[kind];
    if (!B) return null;
    let k = kinds.get(kind);
    if (!k) kinds.set(kind, (k = { B, kind, items: [], mesh: null }));
    const o = {
      k,
      x,
      z,
      y: 0,
      s,
      q: new THREE.Quaternion(),
      vx: 0,
      vy: 0,
      vz: 0,
      w: new THREE.Vector3(),
      on,
      delay,
      col,
      gone,
      t: 0,
      i: k.items.length,
    };
    const up = lie || !B.stand ? B.up[Math.floor(R() * B.up.length)] : 2;
    o.q.setFromUnitVectors(AXIS[up], UP);
    Q.setFromAxisAngle(UP, ry);
    o.q.premultiply(Q);
    if (B.light) {
      Q.setFromEuler(E.set((R() - 0.5) * 0.12, 0, (R() - 0.5) * 0.12));
      o.q.multiply(Q);
    }
    o.y = (y ?? 0) + ext(B, o, o.q);
    o.y0 = y ?? 0;
    k.items.push(o);
    return o;
  };
  const write = (o, rise = 0) => {
    const m = o.k.mesh;
    if (!m) return;
    if (o.gone) M.makeScale(0, 0, 0);
    else M.compose(V.set(o.x, o.y - rise, o.z), o.q, S.setScalar(o.s));
    m.setMatrixAt(o.i, M);
    m.instanceMatrix.needsUpdate = true;
  };
  const kick = (o, vx, vy, vz, spin) => {
    const B = o.k.B;
    if (o.gone) return;
    o.on = null;
    o.moved = true;
    o.vx += vx;
    o.vy += vy;
    o.vz += vz;
    o.w.set((R() - 0.5) * spin, (R() - 0.5) * spin * 0.6, (R() - 0.5) * spin);
    if (!awake.has(o)) {
      awake.add(o);
      o.t = 0;
    }
    const p = Math.hypot(vx, vy, vz);
    if (B.brk && p * B.m > (B.brkAt || 6.5) && R() < 0.75) shatter(o, vx, vz, p);
    else bus(B.snd, 'kick', o, p);
  };
  const shatter = (o, dx, dz, p) => {
    const B = o.k.B,
      l = Math.hypot(dx, dz) || 1;
    o.gone = o.moved = true;
    awake.delete(o);
    write(o);
    G.fx?.debris?.(B.brk, room.X + o.x, o.y, room.Z + o.z, {
      n: B.m > 2 ? 12 : 6,
      dx: dx / l,
      dz: dz / l,
      power: Math.min(4, p * 0.4),
      size: B.m > 2 ? 0.8 : 0.4,
    });
    bus(B.snd, 'break', o, p);
  };
  return {
    add,
    kinds,
    /** n things scattered in a ring band, away from the middle */
    scatter(list, n, { r0 = 3, r1 = 11.6, x = 0, z = 0, lie = true, s } = {}) {
      for (let i = 0; i < n; i++) {
        const a = room.rng() * 6.283,
          r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * room.rng()),
          px = clamp(x + Math.cos(a) * r, -11.8, 11.8),
          pz = clamp(z + Math.sin(a) * r, -11.8, 11.8);
        if (room.colliders.some((c) => Math.hypot(c.x - px, c.z - pz) < (c.r || Math.max(c.hw, c.hd)) + 0.25)) continue;
        add(list[Math.floor(room.rng() * list.length)], px, pz, { lie, s: s ?? 1 });
      }
    },
    finish() {
      for (const k of kinds.values()) {
        const B = k.B,
          m = new THREE.InstancedMesh((geos[k.kind] ||= B.geo()), K.mats[B.mat], k.items.length);
        m.castShadow = !B.tiny && k.kind !== 'paper';
        m.receiveShadow = true;
        m.frustumCulled = false;
        if (B.mat === 'bookLoose' || B.mat === 'mini') {
          const c = new THREE.Color(),
            P = B.mat === 'mini' ? [0xffffff] : [0x6e1f1a, 0x1f3b2c, 0x24304e, 0x7a5a24, 0x57231d, 0x20403e, 0x8a7448];
          k.items.forEach((o, i) => m.setColorAt(i, c.set(o.col ?? P[i % P.length])));
        }
        /* these two always have colours, the others never: one program each */ k.mesh = m;
        group.add(m);
      }
      this.grow(0);
    },
    /** sunk(x, z): 0..1, how far what stands there has gone into the floor (rooms.js: a wall in the way of the lens). What stood on it goes down with it: nothing hangs in the air in neat rows */
    grow(g, sunk = null) {
      g0 = g;
      for (const k of kinds.values())
        for (const o of k.items) {
          const t = clamp((g * 1.45 - o.delay * 0.45 - 0.06) / 0.94),
            e = ease.out3(t);
          let r = (1 - e) * (o.y0 + 2);
          if (sunk && o.y0 > 0.02 && !o.moved) {
            if (!o.at) {
              const c = o.on != null ? room.colliders.find((q) => q.id === o.on) : null;
              o.at = c ? [c.x, c.z] : [o.x * 1.04, o.z * 1.04];
            }
            r += sunk(o.at[0], o.at[1]) * (o.y0 + 2);
          }
          write(o, r);
        }
    },
    /** ents: whoever is in the room {rx, rz, vx, vz, r, y}. Runs, dashes and charges throw things about */
    touch(ents, dt) {
      if (dt <= 0) return;
      for (const e of ents) {
        if (e.dead || e.out || (e.y || 0) > 0.9) continue;
        const ex = e.rx ?? e.x,
          ez = e.rz ?? e.z,
          lx = e._lx ?? ex,
          lz = e._lz ?? ez;
        e._lx = ex;
        e._lz = ez;
        const vx = clamp((ex - lx) / dt, -22, 22),
          vz = clamp((ez - lz) / dt, -22, 22),
          sp = Math.hypot(vx, vz);
        if (sp < 0.4) continue;
        const er = (e.r || 0.5) + 0.12;
        if (sp > 2.5) G.fx?.B?.stir?.(room.X + ex, room.Z + ez, er, vx, vz);
        for (const k of kinds.values()) {
          const B = k.B,
            br = Math.max(B.half[0], B.half[2]);
          for (const o of k.items) {
            if (o.gone || o.on != null || o.y > 1.1 || o.t < 0) continue;
            const dx = o.x - ex,
              dz = o.z - ez,
              d = Math.hypot(dx, dz);
            if (B.light && sp > 4 && d < er + 1.3 && d >= er + br && R() < dt * 9) {
              kick(o, vx * 0.12 + dx * 0.6, 1.6 + R() * 1.4, vz * 0.12 + dz * 0.6, 5);
              continue;
            }
            if (d > er + br * o.s) continue;
            const nx = d > 1e-3 ? dx / d : 1,
              nz = d > 1e-3 ? dz / d : 0;
            if (o.cool > 0) {
              o.cool -= dt;
              continue;
            }
            if (sp < 2.2) {
              o.x += nx * (er + br * o.s - d);
              o.z += nz * (er + br * o.s - d);
              o.moved = true;
              write(o);
              continue;
            }
            const f = (sp * (0.55 + R() * 0.55)) / Math.sqrt(B.m + 0.35);
            kick(
              o,
              nx * f * 0.62 + vx * 0.4,
              Math.min(6, ((0.9 + R() * 2.0) * (0.5 + sp * 0.07)) / Math.sqrt(B.m + 0.2)),
              nz * f * 0.62 + vz * 0.4,
              9 + sp,
            );
            o.cool = 0.18;
          }
        }
      }
    },
    /** a blow at x z: everything near jumps */
    blast(x, z, r, p = 2, dx = 0, dz = 0) {
      for (const k of kinds.values())
        for (const o of k.items) {
          if (o.gone || o.on != null) continue;
          const ax = o.x - x,
            az = o.z - z,
            d = Math.hypot(ax, az);
          if (d > r) continue;
          const f = (1 - d / r) * p,
            m = Math.sqrt(k.B.m + 0.25),
            n = d || 1;
          kick(o, (((ax / n) * 2.6 + dx * 2.4) * f) / m, ((1.4 + R() * 1.6) * f) / m, (((az / n) * 2.6 + dz * 2.4) * f) / m, 10 * f);
        }
    },
    /** the table under them is gone */
    release(id, x, z, dx, dz, p) {
      for (const k of kinds.values())
        for (const o of k.items)
          if (o.on === id) {
            const ax = o.x - x,
              az = o.z - z;
            kick(
              o,
              dx * (1.5 + R() * 3) * (0.5 + p * 0.3) + ax * 3 + (R() - 0.5) * 2,
              2.2 + R() * 3.4,
              dz * (1.5 + R() * 3) * (0.5 + p * 0.3) + az * 3 + (R() - 0.5) * 2,
              16,
            );
          }
    },
    /** the same without anybody seeing it */
    free(id) {
      for (const k of kinds.values()) for (const o of k.items) if (o.on === id) o.on = null;
    },
    /** where everything lies that somebody has moved: { kind: [[number, x, y, z, quaternion] | [number]] } (cm, hundredths; a number alone = in pieces) */
    dump() {
      const out = {};
      for (const k of kinds.values()) {
        const l = [];
        for (const o of k.items)
          if (o.moved) {
            const n = (v) => Math.round(v * 100);
            l.push(o.gone ? [o.i] : [o.i, n(o.x), n(ext(k.B, o, o.q)), n(o.z), n(o.q.x), n(o.q.y), n(o.q.z), n(o.q.w)]);
          }
        if (l.length) out[k.kind] = l;
      }
      return out;
    },
    restore(d = {}) {
      for (const kind in d) {
        const k = kinds.get(kind);
        if (k)
          for (const [i, x, y, z, a, b, c, w] of d[kind]) {
            const o = k.items[i];
            if (!o) continue;
            o.moved = true;
            o.on = null;
            if (x === undefined) {
              o.gone = true;
              continue;
            }
            o.gone = false;
            o.x = x / 100;
            o.y = y / 100;
            o.y0 = 0;
            o.z = z / 100;
            o.q.set(a, b, c, w).normalize();
          }
      }
      this.grow(g0);
    },
    /** things thrown in later: loose items in flight */
    toss(kind, x, y, z, vx = 0, vy = 0, vz = 0) {
      const k = kinds.get(kind),
        o = k?.items.find((q) => q.gone);
      if (!o) return;
      o.gone = false;
      o.x = x;
      o.y = y;
      o.z = z;
      o.vx = o.vy = o.vz = 0;
      kick(o, vx, vy, vz, 12);
    },
    update(dt) {
      if (dt <= 0) return;
      if (sndT > 0) sndT -= dt;
      if (!awake.size) return;
      for (const o of awake) {
        const B = o.k.B,
          lt = !!B.light;
        o.t += dt;
        o.vy -= (lt ? 6 : 20) * dt;
        if (lt) {
          const d = Math.exp(-2.2 * dt);
          o.vx *= d;
          o.vz *= d;
          o.vy = Math.max(o.vy, -1.6);
        }
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.z += o.vz * dt;
        const a = o.w.length();
        if (a > 0.01) {
          Q.setFromAxisAngle(W.copy(o.w).divideScalar(a), a * dt);
          o.q.premultiply(Q).normalize();
        }
        const h = ext(B, o, o.q);
        let ground = false;
        if (o.y <= h) {
          o.y = h;
          if (o.vy < -1.5 && !lt) {
            const p = -o.vy;
            o.vy = p * 0.34;
            o.vx *= 0.72;
            o.vz *= 0.72;
            o.w.multiplyScalar(0.62);
            if (p > 2.4) bus(B.snd, 'bounce', o, p);
          } else {
            o.vy = 0;
            ground = true;
          }
        }
        if (Math.abs(o.x) > HALF) {
          o.x = Math.sign(o.x) * HALF;
          o.vx *= -0.45;
        }
        if (Math.abs(o.z) > HALF) {
          o.z = Math.sign(o.z) * HALF;
          o.vz *= -0.45;
        }
        for (const c of room.colliders) {
          if (c.gone) continue;
          const r = (c.r || Math.max(c.hw, c.hd)) + 0.1,
            dx = o.x - c.x,
            dz = o.z - c.z,
            d = Math.hypot(dx, dz);
          if (d < r && d > 1e-3 && o.y < 1.4) {
            o.x = c.x + (dx / d) * r;
            o.z = c.z + (dz / d) * r;
            const n = (o.vx * dx) / d + (o.vz * dz) / d;
            if (n < 0) {
              o.vx -= (1.4 * n * dx) / d;
              o.vz -= (1.4 * n * dz) / d;
            }
          }
        }
        if (ground) {
          const fr = Math.exp(-(B.roll ? 1.3 : 4.5) * dt);
          o.vx *= fr;
          o.vz *= fr;
          const sp = Math.hypot(o.vx, o.vz);
          if (B.roll && sp > 0.3) {
            const r = B.half[1] * o.s;
            o.w.set(o.vz / r, 0, -o.vx / r).multiplyScalar(0.8);
          } else {
            o.w.multiplyScalar(Math.exp(-7 * dt));
            let best = B.up[0],
              by = -2;
            for (const u of B.up) {
              V.copy(AXIS[u]).applyQuaternion(o.q);
              if (V.y > by) {
                by = V.y;
                best = u;
              }
            }
            V.copy(AXIS[best]).applyQuaternion(o.q);
            Q.setFromUnitVectors(V, UP);
            Q2.identity().slerp(Q, 1 - Math.exp(-11 * dt));
            o.q.premultiply(Q2).normalize();
            if (sp < 0.12 && by > 0.998 && o.t > 0.3) {
              awake.delete(o);
              o.vx = o.vz = 0;
            }
          }
        }
        write(o);
      }
    },
    dispose() {
      for (const k of kinds.values()) k.mesh?.dispose();
      awake.clear();
    },
  };
}
