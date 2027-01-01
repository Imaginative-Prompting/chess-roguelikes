// The big sculptures (assets/world/s_*.bin, made by notes/sculpt/sculpt.mjs): position, normal and the shade of every corner, one mesh each.
import * as THREE from 'three';
import { at, rbox } from './geo.js';

const NAMES = ['handOpen', 'handShut', 'handBroken', 'halfHorse'],
  got = {};
let coming = null;
export const loadSculptures = () =>
  (coming ||= Promise.all(
    NAMES.map(async (n) => {
      try {
        const r = await fetch(new URL(`../../assets/world/s_${n}.bin`, import.meta.url));
        if (!r.ok) throw new Error(r.status);
        got[n] = read(await r.arrayBuffer());
      } catch (e) {
        console.warn('sculpture', n, e.message);
      }
    }),
  ));
function read(b) {
  const dv = new DataView(b),
    nv = dv.getUint32(0, true),
    ni = dv.getUint32(4, true),
    R = dv.getFloat32(8, true),
    up = (v) => (v + 3) & ~3;
  let o = 16;
  const p = new Int16Array(b, o, nv * 3);
  o += up(nv * 6);
  const n = new Int8Array(b, o, nv * 4);
  o += nv * 4;
  const I = nv < 65536 ? new Uint16Array(b, o, ni) : new Uint32Array(b, o, ni);
  const P = new Float32Array(nv * 3),
    N = new Float32Array(nv * 3),
    C = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) {
      P[3 * i + k] = (p[3 * i + k] / 32767) * R;
      N[3 * i + k] = n[4 * i + k] / 127;
    }
    C[3 * i] = C[3 * i + 1] = C[3 * i + 2] = n[4 * i + 3] / 127;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
export const white = (g) => {
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
};
/** a copy; a block of about its size while (or if) it isn't there */
export const sculpture = (n) => got[n]?.clone() || white(at(rbox(0.6, 0.5, 0.9, 0.05), 0, 0.25, 0));
/** the shade of the corners goes to the sky light, and a little of it to the sun. colour(s): what it is made of */
export const SHADE = /* glsl */ `float shade = 1.0;
  #ifdef USE_COLOR
    shade = vColor.r; sCol /= max( shade, 0.05 ); sCol *= 0.45 + 0.55 * shade;
  #endif
  sAO = shade;`;
