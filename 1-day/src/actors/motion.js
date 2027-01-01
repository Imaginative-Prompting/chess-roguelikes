// WHERE WAS THIS POINT A MOMENT AGO?
// The filter that gathers the picture over time (render/shaders.js GATHER) knows how the camera goes, but not how bodies go: whatever moved lost its memory and stood there
// with stairs on its edges and small dark dashes inside. Now everybody who moves says it himself: his shader writes how far this point has come by its OWN motion since the last picture
// (on top of what the camera did) into the ALPHA of the scene. Nobody else uses it, it is always 1. No pass more, no draw call more, no program more.
//   bones:   the last picture's matrices lie behind this picture's in the same texture, already in metres of the world; how far behind stands in a cell nobody needs ([1][3], M[o + 7])
//   cloth:   a second set of points (aWas), in metres of the world too
//   statues: three rows of the last picture's matrix for each of them (iWa, iWb, iWc)
import * as THREE from 'three';

// ---- shaders. Two numbers, -86 to 86 each, finer for small ways than for big ones, in the bits of a NEGATIVE half float: whoever writes nothing has 1 there.
// Who is fast (more than 12 pixels in one picture) also says WHAT he is, in whether his two numbers are odd or even: nobody sees half a pixel at that speed. 0 a weapon, or something that flies; 1 a body; 2 our hero, and the pieces on the board
const WRITE = /* glsl */ `
highp float gPackWay( highp vec2 v, float who ) {      // v: pixels of a picture 1080 lines high
  uvec2 q = uvec2( floor( sign( v ) * sqrt( min( abs( v ), vec2( 127.0 ) ) / 127.0 ) * 86.0 + 86.5 ) ); if ( dot( v, v ) > 144.0 ) { uint w = uint( who + 0.5 ); q = ( q & 254u ) | uvec2( w & 1u, w >> 1u ); }
  uint n = q.x * 174u + q.y; return uintBitsToFloat( 0x80000000u | ( ( 113u + n / 1024u ) << 23 ) | ( ( n & 1023u ) << 13 ) );
}`;
const PACK =
  WRITE +
  /* glsl */ `
float gMotion() {
  if ( vWas.z <= 0.0 ) return 1.0;
  highp vec4 now = gPrevVP * vec4( vWPos, 1.0 ); highp vec2 v = ( vWas.xy / vWas.z - now.xy / now.w ) * vec2( 540.0 * gRes.x * gRes.w, 540.0 );
  return gPackWay( v, vWas.w );
}
float gAOwas() {      // the shadows in the corners go with him, too
  if ( vWas.z <= 0.0 || gAOAmt <= 0.0 ) return gSampleAO( vWPos );
  vec2 uv = vWas.xy / vWas.z * 0.5 + 0.5; if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 1.0;
  return mix( 1.0, textureLod( gAO, uv, 0.0 ).r, gAOAmt );
}`;
/** his own way in parts of the picture, to be added to where the camera says this point was. a: the alpha of the scene (only if it is < 0), res: the size of the picture */
export const UNPACK =
  WRITE +
  /* glsl */ `
uvec2 gCell( highp float a ) { uint b = floatBitsToUint( a ), n = ( ( ( b >> 23 ) & 255u ) - 113u ) * 1024u + ( ( b >> 13 ) & 1023u ); return uvec2( n / 174u, n % 174u ); }
float gSmears( highp float a ) { uvec2 q = gCell( a ) & 1u; return q.y == 1u ? 0.25 : q.x == 1u ? 0.5 : 1.0; }      // how much a blow may draw him out (only asked of whoever is fast): weapons fully, bodies half, the hero must stay readable in every picture
vec2 gWay( highp float a, vec2 res ) { vec2 q = vec2( gCell( a ) ) - 86.0; return sign( q ) * q * q * ( 127.0 / 7396.0 / 1080.0 ) * vec2( res.y / res.x, 1.0 ); }`;

const WAY = {
  bones: [
    '',
    /* glsl */ `
#ifdef USE_SKINNING
  { float nb = boneMatX[ 1 ][ 3 ];
    if ( nb > 0.5 ) { vec4 q = vec4( position, 1.0 ), w = getBoneMatrix( skinIndex.x + nb ) * q * skinWeight.x;
      if ( skinWeight.y > 0.0 ) w += getBoneMatrix( skinIndex.y + nb ) * q * skinWeight.y; if ( skinWeight.z > 0.0 ) w += getBoneMatrix( skinIndex.z + nb ) * q * skinWeight.z; if ( skinWeight.w > 0.0 ) w += getBoneMatrix( skinIndex.w + nb ) * q * skinWeight.w;
      vWas = vec4( ( gPrevVP * vec4( w.xyz, 1.0 ) ).xyw, boneMatX[ 2 ][ 3 ] ); } }
#endif`,
  ],
  cloth: [
    'attribute vec3 aWas; uniform float uWho;\n',
    'if ( dot( aWas, aWas ) > 0.0 ) vWas = vec4( ( gPrevVP * vec4( aWas, 1.0 ) ).xyw, uWho );',
  ], // (cloth that nobody follows has no such points: it lies still)
  statues: [
    'attribute vec4 iWa; attribute vec4 iWb; attribute vec4 iWc;\n',
    '{ vec4 q = vec4( position, 1.0 ); vWas = vec4( ( gPrevVP * vec4( dot( iWa, q ), dot( iWb, q ), dot( iWc, q ), 1.0 ) ).xyw, 2.0 ); }',
  ],
};
/** teaches a standard material to say where it was. kind: 'bones' | 'cloth' | 'statues'. Call it last in onBeforeCompile */
export function sayWay(sh, kind) {
  const one = (k, a, b) => {
      if (!sh[k].includes(a)) console.error('motion: no ' + a);
      sh[k] = sh[k].replace(a, b);
    },
    [pars, main] = WAY[kind];
  one('vertexShader', '#include <common>', '#include <common>\nvarying highp vec4 vWas;\nuniform highp mat4 gPrevVP;\n' + pars);
  one('vertexShader', '#include <fog_vertex>', '#include <fog_vertex>\nvWas = vec4( 0.0, 0.0, -1.0, 0.0 );\n' + main);
  one(
    'fragmentShader',
    '#include <clipping_planes_pars_fragment>',
    '#include <clipping_planes_pars_fragment>\nvarying highp vec4 vWas;\n' + PACK,
  );
  one('fragmentShader', '#include <aomap_fragment>', '#define gSampleAO( p ) gAOwas()\n#include <aomap_fragment>\n#undef gSampleAO');
  one('fragmentShader', '#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = gMotion();');
}

// ---- where everybody's points were in the last picture
const live = new Map();
let on = null;
const shown = (o) => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};
const same = (a, b) => {
  for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false;
  return true;
};
// WHO IS FAST, AND WHERE: the renderer smears blows (render/shaders.js SMEAR), but only when somebody is fast, and only in that part of the picture. view.fast: the farthest way of anybody in this picture
// (pixels of a picture 1080 lines high), view.box: where they are (x0 y0 x1 y1, 0 to 1). Who runs has a way of 9 or 10: that is not fast
export const FAST = 18;
let top = 0,
  E = null,
  K = 0,
  KX = 0;
const box = new Float32Array(4);
/** somebody was at x y z in the last picture and has come dx dy dz since. r: how thick he is there (metres) */
export function went(x, y, z, dx, dy, dz, r) {
  if (!E) return;
  const w = E[3] * x + E[7] * y + E[11] * z + E[15];
  if (w < 0.5) return;
  const p = (540 * K * Math.hypot(dx, dy, dz)) / w;
  if (p > top) top = p;
  if (p < FAST) return;
  for (let i = 0; i < 2; i++) {
    const a = x + dx * i,
      b = y + dy * i,
      c = z + dz * i,
      v = E[3] * a + E[7] * b + E[11] * c + E[15];
    if (v < 0.5) continue;
    const X = ((E[0] * a + E[4] * b + E[8] * c + E[12]) / v) * 0.5 + 0.5,
      Y = ((E[1] * a + E[5] * b + E[9] * c + E[13]) / v) * 0.5 + 0.5,
      rx = ((KX * r) / v) * 0.5,
      ry = ((K * r) / v) * 0.5;
    box[0] = Math.min(box[0], X - rx);
    box[1] = Math.min(box[1], Y - ry);
    box[2] = Math.max(box[2], X + rx);
    box[3] = Math.max(box[3], Y + ry);
  }
}
function step(m, s) {
  if (!shown(m)) {
    s.fresh = true;
    return;
  }
  m.updateWorldMatrix(true, false);
  const W = m.matrixWorld.elements,
    src = s.sk ? s.sk.boneTexture : s.pos;
  if (!s.fresh && s.v === src.version && same(W, s.W)) {
    if (s.quiet) return;
    s.quiet = true;
  } else s.quiet = false;
  s.W.set(W); // he lies still: once more, then nothing is sent any longer
  const L = s.last,
    a = W[0],
    b = W[1],
    c = W[2],
    d = W[4],
    e = W[5],
    f = W[6],
    g = W[8],
    h = W[9],
    k = W[10],
    x = W[12],
    y = W[13],
    z = W[14];
  if (s.sk) {
    const M = s.sk.boneMatrices,
      n = s.nb * 16,
      th = 0.42 * Math.hypot(a, b, c);
    if (!s.fresh) M.set(L, n);
    for (let o = 0; o < n; o += 4) {
      const p = M[o],
        q = M[o + 1],
        r = M[o + 2],
        t = (o & 15) === 12 ? 1 : 0;
      L[o] = a * p + d * q + g * r + x * t;
      L[o + 1] = b * p + e * q + h * r + y * t;
      L[o + 2] = c * p + f * q + k * r + z * t;
      L[o + 3] = t;
    }
    if (s.fresh) M.set(L, n);
    src.needsUpdate = true;
    if (s.at && !s.fresh)
      for (let i = 0, A = s.at; i < A.length; i += 4) {
        const o = A[i] * 16,
          p = A[i + 1],
          q = A[i + 2],
          r = A[i + 3],
          v = n + o,
          X = M[v] * p + M[v + 4] * q + M[v + 8] * r + M[v + 12],
          Y = M[v + 1] * p + M[v + 5] * q + M[v + 9] * r + M[v + 13],
          Z = M[v + 2] * p + M[v + 6] * q + M[v + 10] * r + M[v + 14];
        went(
          X,
          Y,
          Z,
          L[o] * p + L[o + 4] * q + L[o + 8] * r + L[o + 12] - X,
          L[o + 1] * p + L[o + 5] * q + L[o + 9] * r + L[o + 13] - Y,
          L[o + 2] * p + L[o + 6] * q + L[o + 10] * r + L[o + 14] - Z,
          th,
        );
      }
  } else {
    const P = s.pos.array,
      A = s.was.array;
    if (!s.fresh) A.set(L);
    for (let i = 0, n = P.length; i < n; i += 3) {
      const p = P[i],
        q = P[i + 1],
        r = P[i + 2];
      L[i] = a * p + d * q + g * r + x;
      L[i + 1] = b * p + e * q + h * r + y;
      L[i + 2] = c * p + f * q + k * r + z;
    }
    if (s.fresh) A.set(L);
    s.was.needsUpdate = true;
  }
  s.v = src.version;
  s.fresh = false;
}
const every = [
  () => {
    for (const [m, s] of live) step(m, s);
  },
];
const last = (v) => {
  const B = on.before;
  if (B[B.length - 1] !== last) {
    B.splice(B.indexOf(last), 1);
    B.push(last);
    return;
  }
  /* after everybody else who still has something to put right (world/sight.js) */ if (v.photo) return;
  /* (a photograph beside the film: nobody has moved for it) */ top = 0;
  E = v.VP.elements;
  K = Math.hypot(E[1], E[5], E[9]);
  KX = Math.hypot(E[0], E[4], E[8]);
  box[0] = box[1] = 9;
  box[2] = box[3] = -9;
  for (const f of every) f();
  on.fast = top;
  on.box = box;
};
const hook = (G) => {
  if (on || !G?.view?.before) return;
  on = G.view;
  on.before.push(last);
};
/** f: called before every picture of the film */
export function everyPicture(G, f) {
  every.push(f);
  hook(G);
}

/** a skeleton with room behind it for the matrices of the last picture. nb: how many bones he has */
export function twice(nb) {
  const bones = Array.from({ length: nb * 2 }, () => new THREE.Bone()),
    sk = new THREE.Skeleton(
      bones,
      bones.map(() => new THREE.Matrix4()),
    );
  sk.update = () => {};
  sk.computeBoneTexture();
  sk.computeBoneTexture = function () {
    return this;
  };
  return sk;
}
/** from now on somebody remembers where this figure was. Whoever writes its matrices writes nb into M[o + 7]. bind, tips: where its bones are, and the points at the ends of them ({ b: bone, p: [x, y, z] }) */
export function follow(G, mesh, sk, nb, bind = null, tips = {}) {
  hook(G);
  let at = null;
  if (bind) {
    const f = Object.values(tips);
    at = new Float32Array((nb + f.length) * 4);
    for (let i = 0; i < nb; i++) at.set([i, bind[i * 3], bind[i * 3 + 1], bind[i * 3 + 2]], i * 4);
    f.forEach((s, i) => at.set([s.b, bind[s.b * 3] + s.p[0], bind[s.b * 3 + 1] + s.p[1], bind[s.b * 3 + 2] + s.p[2]], (nb + i) * 4));
  }
  live.set(mesh, { sk, nb, at, last: new Float32Array(nb * 16), W: new Float32Array(16), v: -1, fresh: true, quiet: false });
}
/** the same for cloth. pos: its points in the frame of the mesh; the geometry gets the attribute aWas */
export function followCloth(G, mesh, geometry, pos) {
  const was = new THREE.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aWas', was);
  hook(G);
  live.set(mesh, { pos, was, last: new Float32Array(pos.array.length), W: new Float32Array(16), v: -1, fresh: true, quiet: false });
}
export const forget = (mesh) => live.delete(mesh);
/** what every bone is, for the smear: a weapon (or whatever else he throws or swings on a chain) 0, a body 1; of our hero the weapon 1 and the body 2. Stands in M[o + 11] */
const THING = /^(wp|wq|sh|crn|cens|gun\d|key|keyp|gate|crown|gem\d|lamp|bit)$/;
export const whoIs = (bones, hero) => Float32Array.from(bones, (b) => (THING.test(b.name) ? 0 : 1) + (hero ? 1 : 0));
export const followed = () => live.size;
