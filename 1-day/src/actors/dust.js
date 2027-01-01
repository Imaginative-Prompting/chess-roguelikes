// What falls on somebody lies on him: the flour from S4's sack, the plaster when the last palace falls apart. He is white at once. With every step, dash and blow a little of it leaves him as a cloud,
// and after half a minute it lies only on his head, his shoulders and in the folds: there it stays until the fight is over.
// The layer itself: uDust (rgb, how much 0..1) in material.js (bodies) and cloth.js (capes, scarf). For another powder: one more line in KIND and whatever event brings it.
import * as THREE from 'three';
import { DUST } from '../fx/particles.js';

// col: how it looks lying there. cloud: as a particle. r: how far it reaches. k: how white he is at first, stay: how much of it never leaves him
const KIND = {
  flour: { col: [0.8, 0.765, 0.69], cloud: [1.6, 1.53, 1.42], r: 2.7, k: 1, stay: 0.42 },
  plaster: { col: [0.56, 0.52, 0.45], cloud: [1.1, 1.02, 0.9], r: 13, k: 0.5, stay: 0.3 },
};
const V = new THREE.Vector3(),
  R = Math.random,
  FROM = ['head', 'padR', 'padL', 'chest', 'handR', 'handL', 'hips'];

/** live = everybody who stands in a room (speak.js) */
export function dustFrom(G, live) {
  G.bus?.on?.('prop', (e) => {
    const D = e.act === 'land' ? KIND[e.kind] : e.kind === 'wall' && e.act === 'dust' ? KIND.plaster : null;
    if (!D) return;
    for (const a of live) {
      if (a.root.visible === false || !a.root.parent || a.dead) continue;
      a.root.getWorldPosition(V);
      if (Math.hypot(V.x - e.x, V.z - e.z) < D.r + (a.radius || 0.4)) powder(a, D);
    }
  });
}
export function powder(A, D, k = D.k) {
  A.dusty = { D, k: Math.max(k, A.dusty?.k || 0), n: 0, hurt: 0, dash: false, died: false };
  show(A);
}

function show(A) {
  // the scarf takes less: you have to find yourself
  const L = A.dusty,
    c = L.D.col,
    set = (u, w) => u?.uDust?.value.set(c[0], c[1], c[2], w);
  set(A.u, L.k);
  set(A.cape?.mat?.userData.u, A.cape?.loose ? L.k * 0.72 : L.k);
  set(A.pennant?.mat?.userData.u, L.k * 0.8);
}
// n clouds off him. to: which way they fly
function cloud(A, n, { size = 1, a = 0.4, vx = 0, vz = 0, spread = 0.8, up = 0.3 } = {}) {
  const G = A.G,
    P = G.fx?.P;
  if (!P?.emit || G.view?.blind > 0 || !A.root.parent) return;
  const S = A.scale,
    c = Math.cos(A.ry),
    s = Math.sin(A.ry),
    o = A.root.parent.position,
    r = A.root.position,
    col = A.dusty.D.cloud;
  for (let i = 0; i < n; i++) {
    let b = A.id[FROM[(R() * FROM.length) | 0]];
    if (b === undefined) b = A.id.chest;
    const x = A.P[b * 3] * S,
      y = A.P[b * 3 + 1] * S,
      z = A.P[b * 3 + 2] * S,
      g = R() * 6.283,
      q = spread * (0.4 + 0.6 * R());
    P.emit(
      DUST,
      o.x + r.x + c * x + s * z + Math.cos(g) * 0.1,
      r.y + y,
      o.z + r.z - s * x + c * z + Math.sin(g) * 0.1,
      vx * (0.5 + 0.7 * R()) + Math.cos(g) * q,
      up * (0.3 + R()),
      vz * (0.5 + 0.7 * R()) + Math.sin(g) * q,
      (0.7 + 0.7 * R()) * Math.sqrt(size),
      0.16 * size,
      (0.55 + 0.45 * R()) * size,
      col,
      a,
      0.9,
      2.6,
    );
  }
}
/** every picture as long as something lies on him (called by marks.js) */
export function dustStep(A, ent, dt) {
  const L = A.dusty,
    D = L.D;
  if (!(dt > 0)) return;
  if (A.dead) {
    if (!L.died) {
      L.died = true;
      cloud(A, 10 + 16 * L.k, { size: 1.5, a: 0.5, spread: 1.8, up: 1.2 });
    }
    return;
  }
  L.k += (D.stay * D.k - L.k) * (1 - Math.exp(-dt / 9));
  const loose = Math.min(1, Math.max(0, (L.k - D.stay * D.k) / (D.k * (1 - D.stay)))),
    much = 0.3 + 0.7 * loose;
  // a blow beats it out of him, the way the blow goes
  const h = ent.hurt;
  if (h) {
    if (h.t < L.hurt - 0.0005 && h.t < 0.2) {
      const p = h.power || 1;
      cloud(A, Math.round((3 + 4 * p) * much), {
        size: 0.8 + 0.22 * p,
        a: 0.5,
        vx: h.dx * 2.2 * p,
        vz: h.dz * 2.2 * p,
        spread: 0.6 + 0.3 * p,
        up: 0.8,
      });
      L.k = Math.max(D.stay * D.k, L.k - 0.045 * p);
    }
    L.hurt = h.t;
  }
  // and he leaves it behind when he dashes
  const d = !!ent.dash;
  if (d && !L.dash) {
    cloud(A, Math.round(9 * much), { size: 1.1, a: 0.42, spread: 0.7 });
    L.k = Math.max(D.stay * D.k, L.k - 0.05);
  }
  L.dash = d;
  L.n += dt * loose * (1.5 + 2.2 * A.speed);
  while (L.n > 1) {
    L.n--;
    cloud(A, 1, { size: 0.7, a: 0.22, spread: 0.3, up: 0.1 });
  }
  show(A);
}
