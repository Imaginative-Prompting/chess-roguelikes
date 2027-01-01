// Shared materials. No UVs needed: every surface is mapped from its position in the world (or in the object, for things that move).
//   surface(G, {...}) builds one. G.mat.<name> are the ready ones.
import * as THREE from 'three';
import { attach } from './patch.js';

const SAMPLE = /* glsl */ `
struct Surf { vec3 col; float rough; vec3 n; float h; float ext; };
uniform highp sampler2DArray tSetA; uniform highp sampler2DArray tSetB;
Surf surfTap( float A, float B, vec2 uv, vec2 gx, vec2 gy ) {
  vec4 a = textureGrad( tSetA, vec3( uv, A ), gx, gy ), b = textureGrad( tSetB, vec3( uv, B ), gx, gy ); vec2 t = b.xy * 2.0 - 1.0;
  Surf s; s.col = a.rgb; s.rough = a.a; s.n = vec3( t, sqrt( max( 1.0 - dot( t, t ), 0.0 ) ) ); s.h = b.z; s.ext = b.w; return s;
}
// only colour + roughness, only one read
vec4 surfA( float A, vec2 uv, vec2 gx, vec2 gy ) { return textureGrad( tSetA, vec3( uv, A ), gx, gy ); }
// three projections; only the ones that count are read. n comes back in the space of N
Surf surfTri( float A, float B, vec3 p, vec3 N, float str ) {
  vec3 gx = dFdx( p ), gy = dFdy( p ); vec3 w = pow( abs( N ), vec3( 6.0 ) ); w /= w.x + w.y + w.z; w = max( w - 0.06, 0.0 ); w /= w.x + w.y + w.z;
  Surf r; r.col = vec3( 0.0 ); r.rough = 0.0; r.n = vec3( 0.0 ); r.h = 0.0; r.ext = 0.0; vec3 sg = sign( N );
  if ( w.y > 0.0 ) { Surf s = surfTap( A, B, p.xz, gx.xz, gy.xz ); r.col += s.col * w.y; r.rough += s.rough * w.y; r.h += s.h * w.y; r.ext += s.ext * w.y; r.n += vec3( s.n.x * str, 0.0, s.n.y * str ) * w.y; }
  if ( w.x > 0.0 ) { Surf s = surfTap( A, B, p.zy, gx.zy, gy.zy ); r.col += s.col * w.x; r.rough += s.rough * w.x; r.h += s.h * w.x; r.ext += s.ext * w.x; r.n += vec3( 0.0, s.n.y * str, s.n.x * str ) * w.x; }
  if ( w.z > 0.0 ) { Surf s = surfTap( A, B, p.xy, gx.xy, gy.xy ); r.col += s.col * w.z; r.rough += s.rough * w.z; r.h += s.h * w.z; r.ext += s.ext * w.z; r.n += vec3( s.n.x * str, s.n.y * str, 0.0 ) * w.z; }
  r.n = normalize( N + r.n ); return r;
}
vec3 worldN( vec3 vn ) { return normalize( ( vec4( vn, 0.0 ) * viewMatrix ).xyz ); }
vec3 viewN( vec3 wn ) { return normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz ); }
float hash12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
`;

/**
 * set        texture set name                    scale   metres per repeat
 * space      'world' (static things) | 'object'  (things that move: position before any animation)
 * swap       order of axes, e.g. 'zyx': turns the grain
 * family     materials with the same word here share one program (see join below)          bare   true: no texture at all, only colour and roughness
 * body       GLSL that may change: vec3 sCol; float sRough, sMetal, sAO; vec3 sN (world / object normal); vec3 sEmi.  Knows: Surf s, vec3 P (metres), vec3 N0
 */
export function createSurfaceFactory(G, baker) {
  const shared = { tSetA: { value: baker.a }, tSetB: { value: baker.b } };
  return function surface(o) {
    if (o.bare) o = { ...o, custom: BARE };
    const Mat = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const m = new Mat({
      color: o.color ?? 0xffffff,
      roughness: o.roughness ?? 1,
      metalness: o.metalness ?? 0,
      side: o.side ?? THREE.FrontSide,
      vertexColors: !!o.vertexColors,
      ...(o.params || {}),
    });
    m.name = o.name || o.set || 'surface';
    m.defines = {
      ...(m.defines || {}),
      SURFACE_AO: 1,
      ...(o.ssr ? { USE_SSR: 1 } : {}),
      ...(o.family ? { FIRE_SHADOW: '( ! fObj )' } : o.space === 'object' ? {} : { FIRE_SHADOW: 'true' }),
      ...(o.defines || {}),
    }; // FIRE_SHADOW: whoever stands still shows the shadows that the fires throw (patch.js)
    const u = {
      ...shared,
      uS: { value: 1 / (o.scale ?? 4) },
      uBump: { value: o.bump ?? 1 },
      uTint: { value: new THREE.Color(o.tint ?? 0xffffff) },
      uRough: { value: new THREE.Vector2(o.rough?.[0] ?? 1, o.rough?.[1] ?? 0) },
      ...(o.uniforms || {}),
    };
    // which texture is a number, not a piece of the program: all plain materials share one program per space
    const layers = Object.entries({
      '': o.set || 'carved',
      ...Object.fromEntries(Object.entries(o.sets || {}).map(([k, n]) => ['_' + k, n])),
    })
      .map(([k, n]) => {
        u['tA' + k] = { value: baker.layer(n) };
        return `uniform float tA${k};\n#define tB${k} tA${k}`;
      })
      .join('\n');
    m.userData.u = u;
    if (o.family) return join(m, o, u);
    const obj = o.space === 'object';
    const swz = o.swap || 'xyz';
    m.onBeforeCompile = (sh) => {
      attach(sh);
      Object.assign(sh.uniforms, u);
      if (obj) {
        sh.vertexShader = objVertex(sh.vertexShader);
        if (o.instanceScale)
          sh.vertexShader = sh.vertexShader.replace(
            'vOP = position;',
            'vOP = position * vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );',
          );
      }
      const decl = Object.entries(o.uniforms || {})
        .map(
          ([k, x]) =>
            `uniform ${glType(Array.isArray(x.value) ? x.value[0] : x.value)} ${k}${Array.isArray(x.value) ? `[ ${x.value.length} ]` : ''};`,
        )
        .join('\n');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <clipping_planes_pars_fragment>',
          `#include <clipping_planes_pars_fragment>
          uniform float uS; uniform float uBump; uniform vec3 uTint; uniform vec2 uRough;
          ${obj ? 'varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;' : ''}
          ${decl} ${layers} ${SAMPLE} ${o.pars || ''}`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec3 P = ${obj ? 'vOP' : 'vWPos'}.${swz};
          vec3 N0 = ${obj ? `normalize( vON ).${swz}` : o.noflip ? `worldN( vNormal ).${swz}` : `( worldN( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 ) ).${swz}`};
          vec3 sEmi = vec3( 0.0 ); float sMetal = metalness, sAO = 1.0;
          ${o.custom || `Surf s = surfTri( tA, tB, P * uS, N0, uBump );`}
          vec3 sCol = s.col * uTint; float sRough = clamp( s.rough * uRough.x + uRough.y, 0.03, 1.0 ); vec3 sN = s.n;
          ${o.body || ''}
          diffuseColor.rgb *= sCol;`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal; float surfaceAO = sAO;')
        .replace(
          '#include <normal_fragment_maps>',
          obj
            ? `{ vec3 k = sN; vec3 on = ${unswizzle('k', swz)}; vec3 ox = normalize( vOX ), oy = normalize( vOY ), oz = cross( ox, oy ); normal = normalize( ox * on.x + oy * on.y + oz * on.z );
             #ifdef DOUBLE_SIDED
               normal *= faceDirection;
             #endif
             }`
            : `{ vec3 k = sN; normal = viewN( ${unswizzle('k', swz)} ); }`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += sEmi;')
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
          #ifdef SURFACE_F0
            material.specularColor = vec3( SURFACE_F0 ); material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
          #endif`,
        );
      m.userData.shader = sh;
    };
    const key = 'surf|' + [obj, o.noflip ? 1 : 0, swz, o.body, o.custom, o.pars, o.instanceScale, layers].join('|');
    m.customProgramCacheKey = () => key;
    return m;
  };
}
// ---------------------------------------------------------------- families: one program for many materials
// Whatever draws for the first time stops the whole picture while the driver builds its program: about 80 ms each, however small the difference to the last one. One more branch in a
// program that is built anyway costs 7 ms. So the materials of the rooms are branches of one program (per side and per use of colours), uKind chooses. For whoever writes a body nothing
// changes: names of uniforms and functions stay private, userData.u works as before. A family is complete when its first member is drawn; whoever comes later starts a new one.
const BARE = 'Surf s; s.col = vec3( 1.0 ); s.rough = 1.0; s.n = N0; s.h = 0.5; s.ext = 0.0;';
const families = new Map();
let born = 0;
const NONE = { value: 0 };
function join(m, o, u) {
  if (o.physical || o.ssr || o.instanceScale) throw new Error('family: ' + o.name + ' is too special');
  const key = [o.family, m.side, +m.vertexColors, +m.transparent].join('|');
  let f = families.get(key);
  if (!f || f.src) families.set(key, (f = { id: key + '#' + ++born, list: [], src: null }));
  const code = [o.space, o.noflip, o.swap, o.custom, o.body, o.pars, ...Object.keys(o.sets || {})].join('|');
  let i = o.uniforms ? -1 : f.list.findIndex((x) => x.code === code); // same code, no numbers of its own: the same branch
  if (i < 0) i = f.list.push({ o, u, code: o.uniforms ? null : code }) - 1;
  u.uKind = { value: i };
  m.userData.family = f;
  m.customProgramCacheKey = () => {
    f.src ||= weave(f.list);
    return 'family|' + f.id;
  };
  m.onBeforeCompile = (sh) => {
    attach(sh);
    const W = (f.src ||= weave(f.list));
    Object.assign(sh.uniforms, W.uniforms);
    for (const k of ['tSetA', 'tSetB', 'uS', 'uBump', 'uTint', 'uRough', 'uKind', 'tA', ...W.layers]) sh.uniforms[k] = u[k] || NONE;
    if (W.obj) sh.vertexShader = objVertex(sh.vertexShader);
    sh.fragmentShader = W.fragment(sh.fragmentShader);
    m.userData.shader = sh;
  };
  return m;
}
const objVertex = (v) =>
  v.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;').replace(
    '#include <defaultnormal_vertex>',
    /* glsl */ `#include <defaultnormal_vertex>
            { vec3 ox = vec3( 1.0, 0.0, 0.0 ), oy = vec3( 0.0, 1.0, 0.0 );
            #ifdef USE_SKINNING
              ox = mat3( skinMatrix ) * ox; oy = mat3( skinMatrix ) * oy;
            #endif
            #ifdef USE_INSTANCING
              ox = mat3( instanceMatrix ) * ox; oy = mat3( instanceMatrix ) * oy;
            #endif
            vOX = normalMatrix * ox; vOY = normalMatrix * oy; vOP = position; vON = normal; }`,
  );
function weave(list) {
  const uniforms = {},
    decl = [],
    pars = [],
    layers = new Set(),
    obj = list.some(({ o }) => o.space === 'object');
  const blocks = list.map(({ o, u }, i) => {
    const mine = new Set(Object.keys(o.uniforms || {})),
      is = o.space === 'object',
      swz = o.swap || 'xyz';
    for (const f of (o.pars || '').matchAll(/\b(?:float|vec[234]|mat[234]|void|int|bool|Surf)\s+(\w+)\s*\([^()]*\)\s*\{/g)) mine.add(f[1]);
    const own = (s) => {
      for (const n of mine) s = s.replace(new RegExp(`\\b${n}\\b`, 'g'), `k${i}_${n}`);
      return s;
    };
    for (const k in o.sets || {}) layers.add('tA_' + k);
    for (const [k, x] of Object.entries(o.uniforms || {})) {
      const l = Array.isArray(x.value);
      decl.push(`uniform ${glType(l ? x.value[0] : x.value)} k${i}_${k}${l ? `[ ${x.value.length} ]` : ''};`);
      uniforms[`k${i}_${k}`] = u[k];
    }
    if (o.pars) pars.push(own(o.pars));
    return /* glsl */ `{ // ${o.name}
          vec3 P = ${is ? 'vOP' : 'vWPos'}.${swz}, N0 = ${is ? `normalize( vON ).${swz}` : o.noflip ? `worldN( vNormal ).${swz}` : `( worldN( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 ) ).${swz}`};
          ${own(o.custom || 'Surf s = surfTri( tA, tB, P * uS, N0, uBump );')}
          vec3 sCol = s.col * uTint; float sRough = clamp( s.rough * uRough.x + uRough.y, 0.03, 1.0 ); vec3 sN = s.n;
          ${own(o.body || '')}
          fCol = sCol; fRough = sRough; fN = ${unswizzle('sN', swz)};${is && obj ? ' fObj = true;' : ''} }`;
  });
  const tree = (a, b) =>
    b - a === 1
      ? blocks[a]
      : `if ( uKind < ${((a + b) >> 1) - 0.5} ) ${tree(a, (a + b) >> 1).replace(/^(?!\{)[\s\S]*$/, '{ $& }')} else ${tree((a + b) >> 1, b).replace(/^(?!\{)[\s\S]*$/, '{ $& }')}`;
  const main = tree(0, blocks.length);
  return {
    uniforms,
    layers: [...layers],
    obj,
    fragment: (f) =>
      f
        .replace(
          '#include <clipping_planes_pars_fragment>',
          () => `#include <clipping_planes_pars_fragment>
          uniform float uKind; uniform float uS; uniform float uBump; uniform vec3 uTint; uniform vec2 uRough; uniform float tA;\n#define tB tA
          ${[...layers].map((k) => `uniform float ${k};\n#define ${k.replace('tA', 'tB')} ${k}`).join('\n')}
          ${obj ? 'varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;' : ''}
          ${decl.join(' ')} ${SAMPLE} ${pars.join('\n')}`,
        )
        .replace(
          '#include <map_fragment>',
          () => /* glsl */ `
          vec3 sEmi = vec3( 0.0 ), fCol = vec3( 1.0 ), fN = vec3( 0.0, 1.0, 0.0 ); float sMetal = metalness, sAO = 1.0, fRough = 1.0; bool fObj = false;
          ${main}
          diffuseColor.rgb *= fCol;`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * fRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal; float surfaceAO = sAO;')
        .replace(
          '#include <normal_fragment_maps>',
          `${
            obj
              ? `if ( fObj ) { vec3 ox = normalize( vOX ), oy = normalize( vOY ), oz = cross( ox, oy ); normal = normalize( ox * fN.x + oy * fN.y + oz * fN.z );
             #ifdef DOUBLE_SIDED
               normal *= faceDirection;
             #endif
             } else `
              : ''
          }normal = viewN( fN );`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += sEmi;'),
  };
}
function unswizzle(v, s) {
  const i = 'xyz';
  return `vec3( ${[...i].map((c) => v + '.' + i[s.indexOf(c)]).join(', ')} )`;
}
function glType(v) {
  if (typeof v === 'number') return 'float';
  if (v?.isTexture || v === null) return 'sampler2D';
  if (v.isColor || v.isVector3) return 'vec3';
  if (v.isVector2) return 'vec2';
  if (v.isVector4) return 'vec4';
  if (v.isMatrix4) return 'mat4';
  throw new Error('uniform type?');
}

/** the materials everybody can use */
export function createMaterials(G, surface) {
  const lazy = {
    boardLight: () => surface({ name: 'marbleLight', set: 'marbleLight', scale: 14, ssr: true }),
    walnut: () => surface({ name: 'walnut', set: 'walnut', scale: 60, bump: 0.5 }),
    walnutZ: () => surface({ name: 'walnutZ', set: 'walnut', scale: 60, bump: 0.5, swap: 'zyx' }),
    brass: () => surface({ name: 'brass', set: 'brass', scale: 6, metalness: 1, bump: 0.5 }),
    brassObj: () => surface({ name: 'brassObj', set: 'brass', scale: 1.2, metalness: 1, bump: 0.6, space: 'object' }),
    blocks: () => surface({ name: 'blocks', set: 'blocks', scale: 6, bump: 1 }),
    carved: () => surface({ name: 'carved', set: 'carved', scale: 3.2, bump: 0.8 }),
    carvedObj: () => surface({ name: 'carvedObj', set: 'carved', scale: 2.4, bump: 0.8, space: 'object' }),
    rock: () => surface({ name: 'rock', set: 'rock', scale: 4.5, bump: 1 }),
    rockObj: () => surface({ name: 'rockObj', set: 'rock', scale: 3, bump: 1, space: 'object' }),
    iron: () => surface({ name: 'iron', set: 'iron', scale: 1.6, metalness: 0.85, bump: 0.9 }),
    ironObj: () => surface({ name: 'ironObj', set: 'iron', scale: 1.4, metalness: 0.85, bump: 0.9, space: 'object' }),
    timber: () => surface({ name: 'timber', set: 'timber', scale: 2.4, bump: 1 }),
    timberObj: () => surface({ name: 'timberObj', set: 'timber', scale: 1.8, bump: 1, space: 'object' }),
  };
  const out = {};
  for (const k in lazy)
    Object.defineProperty(out, k, {
      get() {
        const m = lazy[k]();
        Object.defineProperty(out, k, { value: m, enumerable: true });
        return m;
      },
      configurable: true,
      enumerable: true,
    });
  return out;
}
