// What a fighter carries shows on his body: stone skin, spikes, a burning blade, hot joints, rage in the cracks, gold in the seams of whoever came back,
// and the age of the level (charred, split wood in the ruins, soot in the battle, gilded edges in the palace).
import * as THREE from 'three';
import { clamp, sat, damp } from './rig.js';
import { dustStep } from './dust.js';

const RED = [1.0, 0.13, 0.03],
  VIOLET = [0.42, 0.1, 1.0];
// which bones carry the fire
const BLADES = { p: ['wp'], n: ['wp'], b: ['wp'], r: ['handR', 'handL'], q: ['wp', 'wq'], k: ['wp'] };

export function ageOf(actor, level) {
  // [char, soot, gilt]
  const a = actor.u.uAge.value;
  const foe = actor.side === 'b';
  if (actor.role === 'hero') {
    a.set(0, 0, 0, a.w);
    actor.crk0 = 0;
    return;
  }
  const k = foe ? 1 : 0.55;
  a.x = level === 1 ? k * (actor.kind === 'k' ? 0.8 : 1) : 0;
  a.y = level === 2 ? k * 0.9 : 0;
  a.z = level === 3 ? k : 0;
  actor.u.uFx.value.z = [0, 0.45, 0.4, 0][level] ?? 0;
  actor.crk0 = foe ? ([0, 0.07, 0.03, 0][level] ?? 0) : 0;
  if (actor.model?.name === 'king1') {
    a.x = 0.45;
    actor.crk0 = 0;
    actor.u.uFx.value.z = 0.25;
    actor.u.uWK.value.w = 1;
  } // the old one is not on fire, he is old
}
/** gold in his seams, 0..1: what this run has cost him so far, on top of every run you lost before it: he was put together again each time */
export function scars(run, stats) {
  if (!run) return 0;
  const old = run.mode === 'demo' ? 0 : Math.min(0.3, (stats?.losses || 0) * 0.045);
  return clamp(old + (run.fights || 0) * 0.055 + (run.level > 1 ? run.level - 1 : 0) * 0.12, 0, 0.85);
}

export function marks(A, ent, dt) {
  const u = A.u,
    M = u.uMark.value,
    H = u.uHotK.value,
    ps = A.pw || ent.pw;
  const has = (id) => !!ps && (Array.isArray(ps) ? ps.includes(id) : ps[id] > 0);
  u.uAge.value.w = A.t;
  const foe = A.side === 'b';
  M.x = damp(M.x, ent.stone || 0, 16, dt);
  if (M.x < 0.004) M.x = 0;
  if (A.cape && M.x !== A.stoneK) {
    A.stoneK = M.x;
    A.cape.stone(M.x);
  }
  const rage = Math.max(ent.rage ? 1 : 0, 0);
  A.rage = damp(A.rage || 0, rage, 5, dt);
  const pois = has('poisoned') ? 0.55 + 0.35 * Math.sin(A.t * 1.7) : 0;
  const v = Math.max(A.rage, pois * (1 - A.rage));
  M.y = v < 0.004 ? 0 : v;
  const vc = u.uVein.value,
    c = A.rage > 0.3 || !pois ? RED : VIOLET;
  vc.set(c[0], c[1], c[2]);
  M.w = damp(M.w, ent.spin || 0, 4, dt);
  if (M.w < 0.004) M.w = 0;
  const burn = has('dragon') || has('opposite') ? (foe ? 1 : 0.35 + 0.65 * (ent.hot ?? 0.5)) : 0,
    feet = has('accelerated') ? 0.9 : 0;
  if (burn !== A.burnK || feet !== A.feetK) {
    A.burnK = burn;
    A.feetK = feet;
    const B = u.uHot.value,
      id = A.id,
      w = BLADES[A.kind] || [];
    B.set(id[w[0]] ?? -9, id[w[1]] ?? -9, id.footR ?? -9, id.footL ?? -9);
    H.set(burn, burn, feet, feet);
  }
  if (foe && has('deeper')) u.uEye.value.set(0.1, 0.42, 1.0, 1);
  // immortal: he was broken once and put together again
  if (A.halo && !ent.halo && !ent.dead) A.kin = 1;
  A.halo = ent.halo;
  if (A.kin !== undefined) u.uFx.value.w = damp(u.uFx.value.w, A.kin, 3, dt);
  const sp = ent.spikes || 0;
  if (sp > 0 || A.spikes) {
    if (!A.spikes) A.spikes = new Spikes(A);
    A.spikes.update(sp, dt);
  }
}

// His life is written on his body: whole at the start, one glowing crack after the other opens with every blow, near the end the fire shines out of him everywhere.
export function wounds(A, ent, dt) {
  if (A.dusty) dustStep(A, ent, dt);
  const W = A.u.uWnd.value;
  A.heat = damp(A.heat || 0, 0, 2.4, dt);
  W.y = A.heat < 0.01 ? 0 : A.heat;
  if (A.dead) {
    const F = A.fallen,
      on = F && !F.done && !F.go[0] && !(F.whole && F.t > 0.55);
    W.x = damp(W.x, F?.whole ? Math.max(W.x, 0.52) : on ? (A.scale > 1.3 ? 0.68 : 0.86) : 1, on ? 2.0 : 20, dt);
    W.w = damp(W.w, on ? 0.62 : 0, on ? 12 : F?.whole ? 1.7 : 1.5, dt);
    return;
  } // they run over him while he falls, he bursts along them, and the pieces cool down
  const h = ent.maxHp > 0 ? clamp(ent.hp / ent.maxHp, 0, 1) : 1,
    to = A.crk0 + (0.7 - A.crk0) * Math.pow(1 - h, 1.1),
    t = ent.hurt?.t ?? 9;
  if (t < A.wndT) A.heat = Math.min(1.5, Math.max(A.heat, 0.35 + 0.28 * (ent.hurt.power || 1)));
  A.wndT = t;
  W.x = damp(W.x, to, to > W.x ? 14 : 2.2, dt);
  if (W.x < 0.002) W.x = 0;
  const low = A.role === 'hero' ? sat((0.32 - h) * 6) : 0;
  W.w = 1 + low * 0.9 * Math.pow(0.5 + 0.5 * Math.sin(A.t * 7.5), 3);
}

const cache = new Map();
// points on his back, shoulders and arms where a spike can grow
function sites(model) {
  if (cache.has(model)) return cache.get(model);
  const g = model.geometry,
    P = g.attributes.position.array,
    N = g.attributes.normal,
    D = g.attributes.aDat,
    S = model.size / 1.75,
    ids = {};
  model.bones.forEach((b, i) => (ids[i] = b.name));
  const use = { chest: 1, padR: 1, padL: 1, armR: 0.6, armL: 0.6, hips: 0.7, head: 0.8, spine: 0.5, foreR: 0.45, foreL: 0.45 };
  const out = [],
    gap = 0.125 * S;
  for (let k = 0, n = P.length / 3, i = 0; k < n && out.length < 58; k++) {
    i = (i + 7919) % n;
    const nm = ids[D.getW(i)],
      w = use[nm];
    if (!w) continue;
    const nx = N.getX(i),
      ny = N.getY(i),
      nz = N.getZ(i),
      x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2];
    if (D.getY(i) < 150 || ny < -0.35) continue;
    if (nm === 'head' && (nz < 0.1 || ny < 0)) continue;
    if (nm === 'chest' && nz < -0.5) continue;
    const r = gap / Math.sqrt(w);
    let ok = true;
    for (const o of out)
      if ((o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2 < r * r) {
        ok = false;
        break;
      }
    if (!ok) continue;
    const l = Math.hypot(nx, ny + 0.25, nz) || 1;
    out.push({
      x: x - nx * 0.012 * S,
      y: y - ny * 0.012 * S,
      z: z - nz * 0.012 * S,
      nx: nx / l,
      ny: (ny + 0.25) / l,
      nz: nz / l,
      b: D.getW(i),
      len: (0.2 + 0.14 * ((out.length * 0.618) % 1)) * S * (0.75 + 0.35 * w),
      r: 0.03 * S,
    });
  }
  cache.set(model, out);
  return out;
}
class Spikes {
  constructor(A) {
    this.A = A;
    this.k = 0;
    this.last = -1;
    const L = (this.L = sites(A.model)),
      K = 5,
      n = L.length * K * 3,
      pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      dat = new Uint8Array(n * 4),
      seed = new Uint8Array(n * 4),
      si = new Uint8Array(n * 4),
      sw = new Uint8Array(n * 4);
    this.pos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.base = [];
    let v = 0;
    for (const s of L) {
      const ux = Math.abs(s.ny) > 0.9 ? 1 : 0,
        uy = ux ? 0 : 1;
      let ax = uy * s.nz - 0 * s.ny,
        ay = 0 * s.nx - ux * s.nz,
        az = ux * s.ny - uy * s.nx;
      const l = Math.hypot(ax, ay, az) || 1;
      ax /= l;
      ay /= l;
      az /= l;
      const bx = s.ny * az - s.nz * ay,
        by = s.nz * ax - s.nx * az,
        bz = s.nx * ay - s.ny * ax;
      const pt = (i) => {
        const a = (i / K) * Math.PI * 2,
          c = Math.cos(a),
          t = Math.sin(a);
        return [ax * c + bx * t, ay * c + by * t, az * c + bz * t];
      };
      for (let i = 0; i < K; i++) {
        const p = pt(i),
          q = pt(i + 1),
          m = pt(i + 0.5);
        for (const [d, tip] of [
          [p, 0],
          [q, 0],
          [m, 1],
        ]) {
          this.base.push([s, d, tip]);
          const e = tip ? m : d;
          const nl = Math.hypot(e[0] + s.nx * 0.15, e[1] + s.ny * 0.15, e[2] + s.nz * 0.15);
          nor[v * 3] = (e[0] + s.nx * 0.15) / nl;
          nor[v * 3 + 1] = (e[1] + s.ny * 0.15) / nl;
          nor[v * 3 + 2] = (e[2] + s.nz * 0.15) / nl;
          dat[v * 4] = 3;
          dat[v * 4 + 1] = tip ? 255 : 90;
          dat[v * 4 + 2] = tip ? 235 : 100;
          dat[v * 4 + 3] = s.b;
          seed[v * 4] = (v * 37) & 255;
          seed[v * 4 + 2] = 1;
          si[v * 4] = s.b;
          sw[v * 4] = 255;
          v++;
        }
      }
    }
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    const m = (this.mesh = new THREE.SkinnedMesh(g, A.mat));
    m.bindMode = 'detached';
    m.bind(A.skel, new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    A.mesh.add(m);
  }
  update(target, dt) {
    // every blow drives them out a good piece with a jerk; at the fifth they stand and glow
    this.k = damp(this.k, target, target > this.k ? 26 : 30, dt);
    const hot = sat((target - 0.75) * 4);
    this.A.u.uMark.value.z = damp(this.A.u.uMark.value.z, hot, 12, dt);
    if (Math.abs(this.k - this.last) < 0.004) return;
    this.last = this.k;
    this.mesh.visible = this.k > 0.02;
    const p = this.pos.array,
      k = this.k * (0.55 + 0.45 * this.k),
      r = sat(this.k * 5);
    let o = 0;
    for (const [s, d, tip] of this.base) {
      const h = tip ? s.len * k : 0,
        w = tip ? 0 : s.r * r;
      p[o++] = s.x + s.nx * h + d[0] * w;
      p[o++] = s.y + s.ny * h + d[1] * w;
      p[o++] = s.z + s.nz * h + d[2] * w;
    }
    this.pos.needsUpdate = true;
  }
  dispose() {
    this.g.dispose();
    this.mesh.removeFromParent();
  }
}
