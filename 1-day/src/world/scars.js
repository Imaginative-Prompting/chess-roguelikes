// The board remembers. Where you have fought, the slab is cracked and black with soot; when the clock runs back to the next level, it heals.
import * as THREE from 'three';
import { sqFrom, clamp } from '../core/math.js';

export function createScars(G) {
  const data = new Uint8Array(8 * 8 * 4),
    tex = new THREE.DataTexture(data, 8, 8, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  const list = new Map();
  let last = null,
    heal = 0; // square -> { k: wanted, s: strength now, seed, x, z }
  const cell = (sq) => ((7 - (sq >> 3)) * 8 + (sq & 7)) * 4; // row 0 of the picture = rank 8 = -z
  const write = (sq, o) => {
    const i = cell(sq);
    data[i] = Math.round(clamp(o.s) * 255);
    data[i + 1] = o.seed;
    data[i + 2] = o.x;
    data[i + 3] = o.z;
    tex.needsUpdate = true;
  };
  const api = {
    tex,
    list,
    /** a fight took place on this square; k 0..1 how hard */
    add(sq, k = 1, seed = 1 + Math.floor(Math.random() * 254)) {
      if (typeof sq === 'string') sq = sqFrom(sq);
      const o = list.get(sq) || { k: 0, s: 0, seed, x: 96 + Math.floor(Math.random() * 64), z: 96 + Math.floor(Math.random() * 64) };
      o.k = Math.min(1, o.k + k * (o.k ? 0.4 : 1));
      list.set(sq, o);
      heal = 0;
    },
    heal(sec = 3) {
      heal = sec;
      for (const o of list.values()) o.k = 0;
    },
    clear() {
      for (const [sq, o] of list) {
        o.s = 0;
        write(sq, o);
      }
      list.clear();
    },
    dump() {
      return [...list].map(([sq, o]) => [sq, Math.round(o.k * 100), o.seed, o.x, o.z]);
    },
    restore(l) {
      api.clear();
      for (const [sq, k, seed, x, z] of l || []) {
        const o = { k: k / 100, s: k / 100, seed, x, z };
        list.set(sq, o);
        write(sq, o);
      }
    },
    update(dt) {
      for (const [sq, o] of list) {
        if (o.s === o.k) continue;
        const v = heal ? dt / heal : dt / 0.9;
        o.s = o.s < o.k ? Math.min(o.k, o.s + v) : Math.max(o.k, o.s - v);
        write(sq, o);
        if (!o.s && !o.k) list.delete(sq);
      }
    },
  };
  G.bus?.on?.('fight:won', (e) => {
    last = e;
  });
  G.bus?.on?.('pushout:start', () => {
    if (last?.sq != null) api.add(last.sq, last.boss ? 1 : clamp(0.62 + (last.time || 0) / 90, 0.62, 1));
    last = null;
  });
  G.bus?.on?.('rewind', () => api.heal(3));
  G.bus?.on?.('level:start', ({ resumed }) => {
    if (!resumed) api.clear();
  });
  G.bus?.on?.('run:start', () => api.clear());
  return api;
}
/** in the floor of the board, after the slabs and before the brass. f: place within the square 0..1, cell, tScar, tCrk */
export const SCAR = /* glsl */ `
  { vec4 sc = texelFetch( tScar, ivec2( cell ), 0 ); if ( sc.r > 0.0 ) {
    vec2 c = ( f - 0.5 - ( sc.ba - 0.5 ) * 0.5 ) * 30.0; float r = length( c ), an = sc.g * 40.0; mat2 q = mat2( cos( an ), sin( an ), - sin( an ), cos( an ) ); vec4 ck = texture2D( tCrk, q * c / 34.0 + sc.g * 7.0 ), ck2 = texture2D( tCrk, q * c / 74.0 + sc.g * 3.0 );
    float reach = sc.r * ( 13.0 + 6.0 * ( ck2.b - 0.5 ) ), in1 = smoothstep( reach, reach * 0.35, r ), th = 0.024 + px * 0.075, big = ( 1.0 - smoothstep( th, th * 2.8, ck2.r * 2.0 ) ) * smoothstep( reach * 1.45, reach * 0.5, r ), fine = ( 1.0 - smoothstep( th, th * 2.6, ck.g ) ) * smoothstep( reach * 0.62, reach * 0.12, r ), mid = ( 1.0 - smoothstep( th, th * 2.4, ck.r ) ) * in1;
    float line = max( max( big, mid ), fine ) * ( 1.0 - inlay ), hole = smoothstep( 1.6, 0.5, r + ck.r * 0.8 ) * sc.r;
    vec2 tip = vec2( fract( ck.b * 7.3 ), fract( ck.b * 13.7 ) ) - 0.5; nn += tip * 0.16 * in1 * ( 1.0 - inlay );                                    // every piece lies a little differently
    s.col *= 1.0 - 0.10 * in1 * fract( ck.b * 5.1 ); s.rough = mix( s.rough, 0.8, max( line, hole ) );
    float soot = in1 * in1 * ( 0.55 + 0.45 * ck2.g ) * sc.r; s.col = mix( s.col, s.col * vec3( 0.36, 0.32, 0.30 ), max( soot, hole * 0.8 ) * ( 1.0 - 0.6 * inlay ) ); s.rough = min( s.rough + soot * 0.30, 0.95 );
    s.col = light ? s.col * ( 1.0 - 0.88 * line ) : mix( s.col, vec3( 0.21, 0.205, 0.185 ), 0.80 * line );                                      // black in white marble, dusty grey in black
  } }`;
