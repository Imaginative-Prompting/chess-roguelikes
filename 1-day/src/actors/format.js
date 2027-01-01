// Reads the baked meshes (assets/actors/*.bin, made by notes/bake/bake.mjs).
import * as THREE from 'three';
const cache = new Map();
export function loadModel(name) {
  if (!cache.has(name))
    cache.set(
      name,
      fetch(new URL(`../../assets/actors/${name}.bin`, import.meta.url))
        .then((r) => {
          if (!r.ok) throw new Error(name + ' ' + r.status);
          return r.arrayBuffer();
        })
        .then((b) => parse(b)),
    );
  return cache.get(name);
}
export function parse(buf) {
  const dv = new DataView(buf),
    jl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)).trim());
  let o = 8 + jl;
  const n = head.nv;
  const take = (T, c) => {
    const a = new T(buf, o, c);
    o += a.byteLength;
    return a;
  };
  const pos = take(Int16Array, n * 4),
    nor = take(Int8Array, n * 4),
    dat = take(Uint8Array, n * 4),
    idx = take(head.i32 ? Uint32Array : Uint16Array, head.ni),
    low = head.nl ? take(head.i32 ? Uint32Array : Uint16Array, head.nl) : null;
  const g = new THREE.BufferGeometry();
  // positions stay in 16 bit and are scaled in the vertex stream by three (normalized) * R on the mesh: we expand once here, it is cheap and keeps every pass simple
  const P = new Float32Array(n * 3),
    k = head.R / 32767;
  for (let i = 0, a = 0, b = 0; i < n; i++, a += 3, b += 4) {
    P[a] = pos[b] * k;
    P[a + 1] = pos[b + 1] * k;
    P[a + 2] = pos[b + 2] * k;
  }
  const seed = new Uint8Array(n * 4),
    si = new Uint8Array(n * 4),
    sw = new Uint8Array(n * 4); // aSeed: random of the part, grain axis
  for (let i = 0; i < n; i++) {
    const w = pos[4 * i + 3];
    seed[4 * i] = w & 0xff;
    seed[4 * i + 1] = (w >> 8) & 3;
    si[4 * i] = dat[4 * i + 3];
    sw[4 * i] = 255;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  if (head.bones.length > 1) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (low) g.userData.low = new THREE.BufferAttribute(low, 1); // the light version: for shadows and outlines (outline.js)
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...head.lo), new THREE.Vector3(...head.hi));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return { ...head, geometry: g };
}
