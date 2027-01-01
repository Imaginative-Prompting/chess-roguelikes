// Small modelling tools: everything in the world is built from these.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  V = new THREE.Vector3(),
  S = new THREE.Vector3();
/** move / turn / scale a geometry in place */
export function at(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  if (typeof s === 'number') S.set(s, s, s);
  else S.set(s[0], s[1], s[2]);
  return g.applyMatrix4(M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S));
}
const strip = (g) => {
  const h = g.index ? g : g;
  for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') h.deleteAttribute(k);
  return h;
};
export function merge(list) {
  const l = list.filter(Boolean).map((g) => (g.index ? strip(g).toNonIndexed() : strip(g)));
  if (!l.length) {
    const e = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) e.setAttribute(k, new THREE.BufferAttribute(new Float32Array(0), 3));
    return e;
  }
  const r = mergeGeometries(l, false);
  l.forEach((g) => g.dispose());
  return r;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = 0.05, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.49, h * 0.49, d * 0.49));
export const cyl = (r0, r1, h, n = 24, open = false) => new THREE.CylinderGeometry(r1, r0, h, n, 1, open);
/** turned on a lathe. pts: [r, y] from bottom to top; a third value 1 = sharp edge there */
export function lathe(pts, n = 48, smoothness = 6) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 2) {
      const c = new THREE.SplineCurve(run.map((p) => new THREE.Vector2(p[0], p[1])));
      for (const p of c.getPoints((run.length - 1) * smoothness)) out.push(p);
    } else for (const p of run) out.push(new THREE.Vector2(p[0], p[1]));
  };
  for (const p of pts) {
    run.push(p);
    if (p[2]) {
      flush();
      run = [p];
    }
  }
  if (run.length > 1 || !out.length) flush();
  const u = [];
  for (const p of out) {
    p.x = Math.max(p.x, 0);
    const l = u[u.length - 1];
    if (!l || l.distanceToSquared(p) > 1e-10) u.push(p);
  }
  const g = new THREE.LatheGeometry(u, n);
  creased(g, 0.6);
  return g;
}
/** hard edges where the surface really bends, smooth everywhere else (lathe profiles) */
function creased(g) {
  g.computeVertexNormals();
  return g;
}
/** a shape pushed up along y with a small bevel */
export function slab(shape, h, bevel = 0.05, seg = 2, curve = 12) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: seg,
    curveSegments: curve,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}
/** a moulding (profile [out, up]) running around a rectangle, mitred corners */
export function moulding(hw, hd, prof, closed = true) {
  const c = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    pos = [],
    n = prof.length;
  for (let i = 0; i < 4; i++) {
    const a = c[i],
      b = c[(i + 1) % 4];
    for (let j = 0; j < n - 1 + (closed ? 0 : 0); j++) {
      const p = prof[j],
        q = prof[j + 1],
        P = (k, u) => [k[0] * (hw + u[0]), u[1], k[1] * (hd + u[0])];
      const A = P(a, p),
        B = P(b, p),
        C = P(b, q),
        D = P(a, q);
      pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}
const ONE = new THREE.Matrix4();
/** one thing. What is drawn in numbers everywhere else (material.userData.inst) is drawn as one of one: the same program */
export function mesh(g, m, o = {}) {
  const x = m.userData?.inst ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m);
  if (x.isInstancedMesh) x.setMatrixAt(0, ONE);
  x.castShadow = o.cast ?? !m.map;
  /* a printed sheet throws none: it would need shadow programs of its own */ x.receiveShadow = o.receive ?? true;
  if (o.pos) x.position.set(...o.pos);
  return x;
}
/** displace vertices along the normal: rocks, dents */
export function rough(g, amp, freq, seed = 1) {
  g = mergeVertices(strip(g), 1e-4);
  const p = g.attributes.position,
    n = g.attributes.normal;
  const h = (x, y, z) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x, y, z) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z),
      f = (t) => t * t * (3 - 2 * t),
      u = f(x - i),
      v = f(y - j),
      w = f(z - k),
      L = (a, b, t) => a + (b - a) * t;
    return L(
      L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v),
      L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v),
      w,
    );
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * freq,
      y = p.getY(i) * freq,
      z = p.getZ(i) * freq,
      d = (vn(x, y, z) - 0.5) * amp + (vn(x * 2.7, y * 2.7, z * 2.7) - 0.5) * amp * 0.45;
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}
/** what a column ends in when it carries no roof: a cushion and a round head, like a pawn's (in units of the shaft's radius) */
export const FINIAL = [
  [1.12, 0, 1],
  [1.16, 0.1],
  [1.1, 0.2, 1],
  [0.78, 0.26],
  [0.6, 0.42],
  [0.52, 0.62],
  [0.6, 0.74, 1],
  [0.86, 0.8],
  [0.88, 0.88, 1],
  [0.5, 0.92],
  [0.74, 1.08],
  [0.9, 1.32],
  [0.95, 1.58],
  [0.88, 1.86],
  [0.68, 2.1],
  [0.38, 2.27],
  [0, 2.33],
];
