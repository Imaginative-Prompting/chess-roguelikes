// What is left of a dead one. When his square is entered again the room is as it was left, and he still lies there:
//   actor.remains()             plain numbers: which pieces, where they came to rest (metres of the room)
//   G.actors.createRemains(d)   one still object out of them, one draw call; userData.dispose() when it is no longer needed
import * as THREE from 'three';
import { createActorMaterial } from './material.js';
import { ageOf } from './marks.js';
import { lightShadow } from './outline.js';
import { qmul, qrot } from './rig.js';
import { Note, lastNote, lying } from './note.js';

const _q = new Float32Array(12),
  _v = new Float32Array(3),
  r3 = (v) => Math.round(v * 1000) / 1000;

export function remainsOf(A) {
  if (A.taken) {
    const note = lastNote(true);
    return note ? { v: 1, kind: A.kind, side: A.side, level: A.level || 0, s: 1, parts: [], note } : null;
  } // somebody else is made of him now: nothing is left but the line his conqueror wrote
  if (A.dead) A.fallen?.finish();
  const D = A.debris;
  if (!A.dead || !D) return null;
  D.settle();
  const { P, Q } = D,
    S = A.scale,
    r = A.root.position,
    c = Math.cos(A.ry),
    s = Math.sin(A.ry),
    parts = [];
  _q[4] = 0;
  _q[5] = Math.sin(A.ry / 2);
  _q[6] = 0;
  _q[7] = Math.cos(A.ry / 2);
  for (let i = 0; i < A.nb; i++) {
    if (!D.on[i] || !D.keep[i]) continue;
    const a = i * 3;
    qmul(_q, 0, _q, 4, Q, i * 4);
    parts.push([
      i,
      r3(r.x + (c * P[a] + s * P[a + 2]) * S),
      r3(r.y + P[a + 1] * S),
      r3(r.z + (-s * P[a] + c * P[a + 2]) * S),
      r3(_q[0]),
      r3(_q[1]),
      r3(_q[2]),
      r3(_q[3]),
    ]);
  }
  const note = parts.length && A.side === 'b' ? lastNote(true) : null; // and the line his conqueror wrote underneath
  return parts.length ? { v: 1, kind: A.kind, side: A.side, level: A.level || 0, s: r3(S), parts, ...(note && { note }) } : null;
}

// the line lies where it was written, and comes back softly. Written over, it goes for good: out of the room, and out of what the room remembers
function written(G, d, m) {
  const l = d.note;
  if (!l) return null;
  const n = new Note(G).write(l.way, l.text, 0, 0, { k: 1, age: 90, a: 0, pale: l.pale || 0, fit: l.fit || 1 }),
    up = m.updateMatrixWorld;
  n.wipe = () => {
    n.wiped = true;
    delete d.note;
  };
  lying.add(n);
  m.updateMatrixWorld = function (f) {
    up.call(this, f);
    const e = this.matrixWorld.elements;
    n.at[0] = e[12] + l.x;
    n.at[1] = e[14] + l.z;
    n.put();
    n.a = n.wiped ? Math.max(0, n.a - 0.05) : Math.min(1, n.a + 0.03);
    n.update(0);
  };
  return n;
}

export function buildRemains(G, model, d) {
  if (!d.parts.length) {
    const o = new THREE.Object3D(),
      n = written(G, d, o);
    o.name = 'plundered ' + d.kind;
    o.userData.dispose = () => n?.dispose();
    return o;
  }
  const g0 = model.geometry,
    D = g0.attributes.aDat,
    nb = model.bones.length,
    on = new Uint8Array(nb),
    S = d.s || 1;
  for (const p of d.parts) on[p[0]] = 1;
  // only the triangles of the pieces that are still there; the vertices are those of the living ones
  const cut = (x) => {
    const a = x.array,
      out = [];
    for (let i = 0; i < a.length; i += 3) if (on[D.getW(a[i])]) out.push(a[i], a[i + 1], a[i + 2]);
    return new THREE.BufferAttribute(new a.constructor(out), 1);
  };
  const g = new THREE.BufferGeometry();
  for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
  g.setIndex(cut(g0.index));
  if (g0.userData.low) g.userData.low = cut(g0.userData.low);
  const mat = createActorMaterial(G, { side: d.side, scale: 26 / S }),
    u = mat.userData.u;
  u.uSide.value = d.side === 'b' ? 1 : 0;
  u.uWK.value.y = 0.0022;
  u.uWK.value.z = model.size;
  u.uEmber.value.x = 0;
  u.uRim.value.set(1, 0.55, 0.35, 0.22);
  u.uFill.value = d.side === 'b' ? 0.5 : 0.25;
  ageOf({ u, side: d.side, role: 'enemy', kind: d.kind, model }, d.level);
  u.uWnd.value.set(0.85, 0, (S > 1.5 ? 2.3 : 1.55) / model.size, 0); // burst along all his cracks, and cold
  const bones = model.bones.map(() => new THREE.Bone()),
    sk = new THREE.Skeleton(
      bones,
      bones.map(() => new THREE.Matrix4()),
    ),
    M = sk.boneMatrices;
  sk.update = () => {};
  let cx = 0,
    cz = 0;
  for (const [i, x, y, z, qx, qy, qz, qw] of d.parts) {
    const b = model.bones[i].pos,
      o = i * 16;
    _q[8] = qx;
    _q[9] = qy;
    _q[10] = qz;
    _q[11] = qw;
    const l = Math.hypot(qx, qy, qz, qw) || 1;
    for (let k = 8; k < 12; k++) _q[k] /= l;
    for (let k = 0; k < 3; k++) {
      qrot(_v, 0, _q, 8, k === 0 ? S : 0, k === 1 ? S : 0, k === 2 ? S : 0);
      M[o + k * 4] = _v[0];
      M[o + k * 4 + 1] = _v[1];
      M[o + k * 4 + 2] = _v[2];
    }
    for (let k = 0; k < 3; k++) M[o + 12 + k] = [x, y, z][k] - (M[o + k] * b[0] + M[o + 4 + k] * b[1] + M[o + 8 + k] * b[2]);
    M[o + 15] = 1;
    cx += x / d.parts.length;
    cz += z / d.parts.length;
  }
  sk.computeBoneTexture?.();
  const m = new THREE.SkinnedMesh(g, mat);
  m.bindMode = 'detached';
  m.bind(sk, new THREE.Matrix4());
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 0.3, cz), 4);
  lightShadow(m);
  m.name = 'remains ' + d.kind;
  const n = written(G, d, m);
  m.userData.dispose = () => {
    n?.dispose();
    /* does not leave its parent by itself: the room walks through its children while it calls this */ for (const k of Object.keys(
      g.attributes,
    ))
      g.deleteAttribute(k);
    /* they belong to the living */ g.dispose();
    mat.dispose();
    sk.dispose();
  };
  return m;
}
