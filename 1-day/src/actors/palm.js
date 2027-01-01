// HE OFFERS A DRAW (S2's idea, src/fight/sim/boss.js offer). The first two kings, on their last square: he lays the sword on the floor beside him, turns his right hand over, opens it finger by finger and
// puts it down before you. In the palm lies an ivory square. Whoever stands on it is lifted up to his face: a draw means that two are at eye level.
// The fists of the kings are solid, so the open hand is a model of its own (notes/bake/models/palm.mjs) that grows out of the fist while it unfolds.
//   ent.action offer (windup, then loop), offerTake (active, then loop), offerNo (active).   A.palm = {x, y, z, r}: the middle of the square, metres of the room, as long as the hand is open
import * as THREE from 'three';
import { qmul, qrot, qaxis, qslerp, qbasis, solve2, lerp, DEG } from './rig.js';
import { twice, follow, forget } from './motion.js';

const I4 = new THREE.Matrix4(),
  clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v),
  io = (v) => {
    v = clamp01(v);
    return v * v * (3 - 2 * v);
  },
  span = (t, a, b) => io((t - a) / (b - a)),
  out = (v) => 1 - (1 - clamp01(v)) ** 3;
const BIG = 1.22,
  SMALL = 0.42; // how big the open hand is, and how big it is while it is still a fist
const F = ['f0', 'f1', 'f2', 'f3', 't'],
  FAN = [7, 1.5, -5, -13]; // the fingers spread, degrees
const REST = [0.1, 0.13, 0.17, 0.24, 0.16],
  RAIL = [0.4, 0.43, 0.45, 0.47, 0.42],
  FLAT = [0.05, 0.07, 0.1, 0.15, 0.1]; // how far each finger is bent: offered, around you while he lifts you, and at the top, where nothing may stand before you
const q0 = new Float32Array(16),
  v0 = new Float32Array(9);

// the same hand as a left one: the model in the mirror (grip.js)
function mirrored(model) {
  if (model.other) return model.other;
  const a = model.geometry,
    g = (model.other = new THREE.BufferGeometry()),
    flip = (at) => {
      const b = at.clone(),
        n = b.itemSize;
      for (let i = 0; i < b.array.length; i += n) b.array[i] = -Math.max(b.array[i], b.array instanceof Int8Array ? -127 : -Infinity);
      return b;
    },
    turned = (ix) => {
      const b = ix.clone();
      for (let i = 0; i < b.array.length; i += 3) {
        const k = b.array[i];
        b.array[i] = b.array[i + 1];
        b.array[i + 1] = k;
      }
      return b;
    };
  for (const k in a.attributes) g.setAttribute(k, k === 'position' || k === 'normal' ? flip(a.attributes[k]) : a.attributes[k]);
  g.setIndex(turned(a.index));
  if (a.userData.low) g.userData.low = turned(a.userData.low);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export class Palm {
  constructor(A, model, left = false) {
    this.A = A;
    this.model = model;
    this.left = left;
    const nb = (this.nb = model.bones.length);
    this.id = {};
    model.bones.forEach((b, i) => (this.id[b.name] = i));
    this.par = model.bones.map((b) => (b.parent ? this.id[b.parent] : -1));
    this.bind = new Float32Array(nb * 3);
    model.bones.forEach((b, i) => this.bind.set(b.pos, i * 3));
    this.P = new Float32Array(nb * 3);
    this.Q = new Float32Array(nb * 4);
    this.curl = new Float32Array(5).fill(1);
    this.vel = new Float32Array(5);
    this.grow = 1;
    const sk = (this.skel = twice(nb));
    const m = (this.mesh = new THREE.SkinnedMesh(left ? mirrored(model) : model.geometry, A.mat));
    m.bindMode = 'detached';
    m.bind(sk, I4);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.boundingSphere = m.geometry.boundingSphere;
    m.scale.setScalar(A.scale);
    m.visible = false;
    m.name = 'open hand';
    A.root.add(m);
    follow(A.G, m, sk, nb);
    // the arm: where the wrist was when it let go, where it goes
    this.w = new Float32Array(3);
    this.wq = new Float32Array(4);
    this.from = new Float32Array(3);
    this.fromQ = new Float32Array(4);
    this.sword = new Float32Array(7);
    this.loose = false;
    this.on = false;
    this.act = '';
    this.place = { x: 0, y: 0, z: 0, r: 1.35 };
  }
  dispose() {
    forget(this.mesh);
    this.mesh.removeFromParent();
    this.skel.dispose();
  }

  /** fingers + wrist -> matrices */
  write(x, y, z, q, g, dry = false) {
    const { P, Q, bind, par, id, nb, curl } = this,
      M = this.skel.boneMatrices;
    P[0] = x;
    P[1] = y;
    P[2] = z;
    Q.set(q, 0);
    const J = this.joints;
    F.forEach((f, i) => {
      // joints: every joint its own bend (grip.js)
      const th = i === 4;
      for (let k = 0; k < 3; k++) {
        const c = J ? J[i * 3 + k] : curl[i];
        const b = id[f + 'abc'[k]],
          a = par[b];
        let bend;
        if (th) {
          if (k === 0) {
            qaxis(q0, 0, 1, 0, 0, lerp(50, 20, c) * DEG);
            qaxis(q0, 4, 0, 0, 1, -lerp(8, 60, c) * DEG);
            qmul(q0, 8, q0, 0, q0, 4);
            qaxis(q0, 4, 0, 1, 0, 42 * DEG);
            qmul(q0, 0, q0, 8, q0, 4);
          } else {
            bend = k === 1 ? lerp(6, 46, c) : lerp(6, 50, c);
            qaxis(q0, 0, 0, 0, 1, -bend * DEG);
          }
        } else {
          bend = k === 0 ? lerp(-3, 86, c) : k === 1 ? lerp(2, 98, c) : lerp(2, 62, c);
          qaxis(q0, 0, 0, 0, 1, -bend * DEG);
          if (k === 0) {
            qaxis(q0, 4, 1, 0, 0, FAN[i] * (1 - c) * DEG);
            qmul(q0, 8, q0, 4, q0, 0);
            q0[0] = q0[8];
            q0[1] = q0[9];
            q0[2] = q0[10];
            q0[3] = q0[11];
          }
        }
        qmul(Q, b * 4, Q, a * 4, q0, 0);
        qrot(
          P,
          b * 3,
          Q,
          a * 4,
          (bind[b * 3] - bind[a * 3]) * g,
          (bind[b * 3 + 1] - bind[a * 3 + 1]) * g,
          (bind[b * 3 + 2] - bind[a * 3 + 2]) * g,
          P[a * 3],
          P[a * 3 + 1],
          P[a * 3 + 2],
        );
      }
    });
    if (dry) return;
    for (let i = 0; i < nb; i++) {
      const a = i * 3,
        b = i * 4,
        o = i * 16,
        X = Q[b],
        Y = Q[b + 1],
        Z = Q[b + 2],
        W = Q[b + 3],
        x2 = X + X,
        y2 = Y + Y,
        z2 = Z + Z,
        xx = X * x2,
        xy = X * y2,
        xz = X * z2,
        yy = Y * y2,
        yz = Y * z2,
        zz = Z * z2,
        wx = W * x2,
        wy = W * y2,
        wz = W * z2;
      const m0 = (1 - yy - zz) * g,
        m1 = (xy + wz) * g,
        m2 = (xz - wy) * g,
        m4 = (xy - wz) * g,
        m5 = (1 - xx - zz) * g,
        m6 = (yz + wx) * g,
        m8 = (xz + wy) * g,
        m9 = (yz - wx) * g,
        m10 = (1 - xx - yy) * g,
        bx = bind[a],
        by = bind[a + 1],
        bz = bind[a + 2];
      M[o] = m0;
      M[o + 1] = m1;
      M[o + 2] = m2;
      M[o + 3] = 0;
      M[o + 4] = m4;
      M[o + 5] = m5;
      M[o + 6] = m6;
      M[o + 7] = nb;
      M[o + 8] = m8;
      M[o + 9] = m9;
      M[o + 10] = m10;
      M[o + 11] = this.A.role === 'hero' ? 2 : 1;
      M[o + 12] = P[a] - (m0 * bx + m4 * by + m8 * bz);
      M[o + 13] = P[a + 1] - (m1 * bx + m5 * by + m9 * bz);
      M[o + 14] = P[a + 2] - (m2 * bx + m6 * by + m10 * bz);
      M[o + 15] = 1;
    }
    if (this.left)
      for (let o = 0; o < nb * 16; o += 16) {
        M[o + 1] = -M[o + 1];
        M[o + 2] = -M[o + 2];
        M[o + 4] = -M[o + 4];
        M[o + 8] = -M[o + 8];
        M[o + 12] = -M[o + 12];
      } // seen in the mirror
    if (this.skel.boneTexture) this.skel.boneTexture.needsUpdate = true;
  }
  // orientation of the hand: f = where the fingers point, b = where its back looks
  turn(o, fx, fy, fz, bx, by, bz) {
    let l = 1 / Math.hypot(fx, fy, fz);
    fx *= l;
    fy *= l;
    fz *= l;
    const k = bx * fx + by * fy + bz * fz;
    bx -= k * fx;
    by -= k * fy;
    bz -= k * fz;
    l = 1 / Math.hypot(bx, by, bz);
    bx *= l;
    by *= l;
    bz *= l;
    const yx = -fx,
      yy = -fy,
      yz = -fz;
    qbasis(o, 0, bx, by, bz, yx, yy, yz, by * yz - bz * yy, bz * yx - bx * yz, bx * yy - by * yx);
  }

  /** from kingParts: the arms are solved, the free bones are not yet. p = the pose */
  step(ent, dt) {
    const A = this.A,
      { P, Q, id } = A,
      act = ent.action,
      mine = act === 'offer' || act === 'offerTake' || act === 'offerNo';
    if (!mine && !this.on) return;
    if (!mine) {
      this.end();
      return;
    }
    const t = ent.phase === 'loop' ? 1 : clamp01(ent.pt || 0),
      h = id.handR,
      H3 = h * 3,
      H4 = h * 4,
      wp = id.wp;
    if (act !== this.act) {
      if (act === 'offer') {
        this.on = true;
        this.loose = false;
        this.curl.fill(1);
        this.vel.fill(0);
        this.ang = false;
      }
      this.act = act;
      this.from.set(this.w);
      this.fromQ.set(this.wq);
      this.c0 = this.curl.slice();
      if (act === 'offerTake') this.tell('handTake');
      else if (act === 'offerNo') this.tell('handNo');
    }
    let k = 1,
      mx = 0,
      my = 0,
      mz = 0,
      g = BIG;
    const T = v0,
      tq = this.tq || (this.tq = new Float32Array(4)),
      a = A.t;
    if (act === 'offer') {
      const L = 0.44; // here the sword lies on the floor, and he lets go
      if (t < L) {
        this.w.set([P[H3], P[H3 + 1], P[H3 + 2]]);
        for (let i = 0; i < 4; i++) this.wq[i] = Q[H4 + i];
        this.fist();
        return;
      }
      if (!this.loose) {
        this.loose = true;
        this.from.set([P[H3], P[H3 + 1], P[H3 + 2]]);
        for (let i = 0; i < 4; i++) this.fromQ[i] = Q[H4 + i];
        const G = A.off,
          w3 = wp * 3;
        qrot(v0, 0, Q, H4, G[w3], G[w3 + 1], G[w3 + 2], P[H3], P[H3 + 1], P[H3 + 2]);
        this.sword.set([v0[0], v0[1], v0[2], Q[H4], Q[H4 + 1], Q[H4 + 2], Q[H4 + 3]]);
        A.free = (A.free || A.freeBones()).filter((s) => s.b !== wp);
        this.tell('swordDown');
        this.told = false;
      }
      k = span(t, L, 0.86);
      g = lerp(SMALL, BIG, span(t, L, 0.72));
      const up = Math.sin(Math.PI * k);
      mx = -0.1 * up;
      my = 0.42 * up;
      mz = -0.1 * up;
      if (t > 0.6 && !this.told) {
        this.told = true;
        this.tell('handOpen');
      }
      for (let i = 0; i < 5; i++) {
        const s = 0.6 + 0.045 * (i === 4 ? 0 : 3 - i);
        this.curl[i] = lerp(1, REST[i], out((t - s) / 0.24));
      }
      if (t >= 1) {
        const beat = (a * 0.36) % 1;
        for (let i = 0; i < 5; i++)
          this.curl[i] =
            REST[i] +
            0.018 * Math.sin(a * 1.5 - i * 0.55) +
            (i < 4 ? 0.2 : 0.05) * Math.max(0, Math.sin(Math.PI * clamp01((beat - 0.62 - 0.035 * (3 - i)) / 0.26))) ** 2;
      } // come: the fingers call you, one after the other
      T[0] = 0.255;
      T[1] = 0.195;
      T[2] = -1.05;
      this.turn(tq, -0.05, -0.15, -1, 0.06, -1, 0.1);
    } else if (act === 'offerTake') {
      // the fingers rise around you, he lifts you up, slowly, until you are eye to eye
      const u = span(t, 0.15, 0.71);
      k = 1;
      for (let i = 0; i < 5; i++)
        this.curl[i] =
          lerp(
            lerp(this.c0[i], RAIL[i], span(t, 0.02 * i, 0.2 + 0.02 * i)),
            FLAT[i],
            span(t, 0.5 + 0.025 * (3 - (i & 3)), 0.72 + 0.025 * (3 - (i & 3))),
          ) +
          0.01 * Math.sin(a * 1.1 - i * 0.5) * u;
      T[0] = lerp(this.from[0], 0.15, u);
      T[1] = lerp(this.from[1], 1.2, u) + 0.01 * Math.sin(a * 1.3) * u;
      T[2] = lerp(this.from[2], -1.01, u) - 0.12 * Math.sin(Math.PI * u);
      this.turn(tq, lerp(-0.05, -0.42, u), lerp(-0.15, 0.02, u), -1, lerp(0.06, 0.02, u), -1, lerp(0.1, 0, u));
      this.from[3] = 0;
    } else {
      // struck: the hand flies back, open, he looks at it, it closes, and it takes the sword again
      const e1 = out(t / 0.24),
        e2 = span(t, 0.4, 0.72);
      for (let i = 0; i < 5; i++)
        this.curl[i] =
          t < 0.26
            ? lerp(this.c0[i], -0.1, out(t / 0.12))
            : lerp(-0.1, 1, span(t, 0.27 + 0.022 * (3 - (i & 3)), 0.44 + 0.02 * (3 - (i & 3))));
      g = lerp(BIG, SMALL, span(t, 0.42, 0.7));
      const G = A.off,
        w3 = wp * 3,
        sx = this.sword[0],
        sy = this.sword[1],
        sz = this.sword[2];
      q0.set(this.sword.subarray(3, 7), 12);
      qrot(v0, 3, q0, 12, G[w3], G[w3 + 1], G[w3 + 2]);
      const wx = sx - v0[3],
        wy = sy - v0[4],
        wz = sz - v0[5];
      if (t < 0.74) {
        T[0] = lerp(lerp(this.from[0], 0.6, e1), wx, e2);
        T[1] = lerp(lerp(this.from[1], 1.12, e1), wy, e2);
        T[2] = lerp(lerp(this.from[2], -0.62, e1), wz, e2);
        this.turn(q0, -0.3, 0.55, -1, 0.5, -0.8, -0.5);
        qslerp(tq, 0, q0, 0, q0, 12, e2);
        if (e1 < 1) {
          q0.set(this.fromQ, 4);
          qslerp(tq, 0, q0, 4, tq, 0, e1);
        }
      } else {
        this.grab(t);
        return;
      }
    }
    if (act === 'offer') {
      this.w[0] = lerp(this.from[0], T[0], k) + mx;
      this.w[1] = lerp(this.from[1], T[1], k) + my;
      this.w[2] = lerp(this.from[2], T[2], k) + mz;
      q0.set(this.fromQ, 0);
      q0.set(tq, 4);
      qslerp(this.wq, 0, q0, 0, q0, 4, span(t, 0.46, 0.8));
    } else {
      this.w.set([T[0], T[1], T[2]]);
      this.wq.set(tq);
    }
    this.grow = g;
    this.arm();
    A.hid[h] = 1;
    this.mesh.visible = A.mesh.visible;
    this.write(this.w[0], this.w[1], this.w[2], this.wq, g);
    this.lay();
    const sq = this.model.meta.square.at,
      o = A.root.position,
      S = A.scale,
      c = Math.cos(A.ry),
      s = Math.sin(A.ry);
    qrot(v0, 0, this.Q, 0, sq[0] * g, sq[1] * g, sq[2] * g, this.w[0], this.w[1], this.w[2]);
    const X = v0[0] * S,
      Z = v0[2] * S,
      pl = this.place;
    pl.x = o.x + c * X + s * Z;
    pl.y = o.y + v0[1] * S;
    pl.z = o.z - s * X + c * Z;
    pl.r = 1.35;
    A.palm = (act !== 'offerNo' && t > 0.8) || act === 'offerTake' ? pl : null;
  }
  arm() {
    const A = this.A,
      { P, Q, id } = A,
      [A1, A2] = A.arm,
      pv = A.pole(1, 0.12),
      q = id.handR * 4;
    solve2(P, Q, id.armR, id.foreR, id.handR, A1, A2, this.w[0], this.w[1], this.w[2], pv[9], pv[10], pv[11], 1);
    this.w[0] = P[id.handR * 3];
    this.w[1] = P[id.handR * 3 + 1];
    this.w[2] = P[id.handR * 3 + 2];
    for (let i = 0; i < 4; i++) Q[q + i] = this.wq[i];
  }
  // the sword lies where he put it
  lay() {
    const A = this.A,
      w = A.id.wp;
    if (!this.loose) return;
    for (let i = 0; i < 3; i++) A.P[w * 3 + i] = this.sword[i];
    for (let i = 0; i < 4; i++) A.Q[w * 4 + i] = this.sword[3 + i];
  }
  fist() {
    const A = this.A;
    A.hid[A.id.handR] = 0;
    this.mesh.visible = false;
    A.palm = null;
  }
  // the fist is around the hilt again: hand and sword come back into the clip's own pose
  grab(t) {
    const A = this.A,
      { P, Q, id } = A,
      h3 = id.handR * 3,
      h4 = id.handR * 4,
      w = id.wp,
      G = A.off;
    this.fist();
    const e = span(t, 0.74, 1);
    q0.set(this.sword.subarray(3, 7), 12);
    qrot(v0, 3, q0, 12, G[w * 3], G[w * 3 + 1], G[w * 3 + 2]);
    const x = P[h3],
      y = P[h3 + 1],
      z = P[h3 + 2];
    this.wq.set(Q.subarray(h4, h4 + 4));
    q0.set(this.wq, 0);
    qslerp(this.wq, 0, q0, 12, q0, 0, e);
    this.w[0] = lerp(this.sword[0] - v0[3], x, e);
    this.w[1] = lerp(this.sword[1] - v0[4], y, e);
    this.w[2] = lerp(this.sword[2] - v0[5], z, e);
    this.arm();
    if (this.loose) {
      this.loose = false;
      A.free = null;
      this.tell('swordUp');
    }
  }
  tell(t) {
    const A = this.A;
    A.G.bus?.emit?.('actor', { t, x: A.root.position.x, z: A.root.position.z, actor: A });
  }
  end() {
    this.on = false;
    this.act = '';
    this.fist();
    if (this.loose) {
      this.loose = false;
      this.A.free = null;
    }
  }
}
