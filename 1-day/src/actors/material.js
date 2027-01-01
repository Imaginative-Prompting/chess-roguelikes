// One material for everything that is a chess piece: statues on the board and fighters in the rooms.
// The mesh says per vertex what it is made of (aDat.x), how deep it lies (ao) and how worn it is; wood is a solid texture:
// growth rings run through the whole block, so turned shapes show the ovals and flames real turned wood shows.
import * as THREE from 'three';
import { paintLater } from '../render/later.js';
import { sayWay } from './motion.js';
import { attach } from '../render/patch.js';
import { windowTexture } from '../render/windows.js';

// a hole in the giant when he stands between the camera and the hero: pixel x, y, radius in pixels (0 = none), view depth of the hero
export const SEE = { value: new THREE.Vector4(0, 0, 0, 0) };
// and when you stand IN FRONT of him, gold and brown before red and gold, he is darker behind you: a soft shadow on whatever of him lies further away than you, seen from the camera (S4, round 8). uYou: your feet, > 0 = you are there
export const YOU = { value: new THREE.Vector4(0, 0, 0, 0) };
export const FRONT =
  'float behind = 0.0; if ( uYou.w > 0.0 ) { vec3 yh = ( viewMatrix * vec4( uYou.xyz + vec3( 0.0, 1.2, 0.0 ), 1.0 ) ).xyz; float ys = vViewPosition.z / max( - yh.z, 0.1 ); vec2 yd = - vViewPosition.xy / ys - yh.xy; behind = smoothstep( 3.1, 1.2, length( yd * vec2( 1.0, 0.82 ) ) ) * smoothstep( 0.1, 0.8, vViewPosition.z + yh.z ); }';
export const HOLE =
  'if ( uSee.z > 0.0 && vViewPosition.z < uSee.w ) { float q = distance( gl_FragCoord.xy, uSee.xy ) / uSee.z, ig = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); if ( ig > smoothstep( 0.45, 1.0, q ) * 0.94 + 0.06 ) discard; }';
export const M = { wood: 0, brass: 1, felt: 2, steel: 3, ember: 4, dark: 5, wood2: 6, leather: 7, ivory: 8, gold: 9, fur: 10, lacquer: 11 };
const C = (h) => new THREE.Color(h); // sRGB hex -> linear
// [main, second, roughness, metalness]
const PAL = {
  w: {
    wood: [0xe2ba78, 0xb07a3e, 0.3, 0],
    brass: [0xe3b45c, 0x7a5220, 0.24, 1],
    felt: [0x1e5a3c, 0x0c2a1c, 0.95, 0],
    steel: [0xc9ccd0, 0x5d6066, 0.26, 1],
    ember: [0xffc466, 0xff8a24, 0.6, 0],
    dark: [0x120c08, 0x070504, 0.8, 0],
    wood2: [0x7a3f22, 0x3c1a0e, 0.3, 0],
    leather: [0x5a3420, 0x2c170d, 0.6, 0],
    ivory: [0xf2ead8, 0xb08d5c, 0.3, 0],
    gold: [0xffcf6a, 0xb07a24, 0.2, 1],
    fur: [0xf6f0e4, 0xb9a284, 0.95, 0],
    lacquer: [0x1c6a49, 0x0e3a28, 0.3, 0],
  },
  b: {
    wood: [0x2d1c16, 0x0e0807, 0.27, 0],
    brass: [0xa9803f, 0x35210f, 0.3, 1],
    felt: [0x8c1a1c, 0x3a0a0c, 0.95, 0],
    steel: [0x8f9096, 0x2c2c32, 0.28, 1],
    ember: [0xff4a22, 0xff1c08, 0.6, 0],
    dark: [0x090605, 0x040303, 0.8, 0],
    wood2: [0x64190f, 0x280a07, 0.28, 0],
    leather: [0x2a1a15, 0x120a08, 0.55, 0],
    ivory: [0xeae0cc, 0x8d6a44, 0.32, 0],
    gold: [0xffb75a, 0x9a5a1c, 0.22, 1],
    fur: [0xf1e9da, 0x9c7f62, 0.95, 0],
    lacquer: [0x8e1614, 0x3e0808, 0.28, 0],
  },
};
// fighters: the rooms are lit colder and brighter than the board, so the same wood needs a deeper colour there
const FIGHTER = {
  w: { wood: [0xcb944c, 0x794419, 0.27, 0], wood2: [0x6b2f18, 0x2f120a, 0.27, 0], brass: [0xf2b94e, 0x7a4a16, 0.22, 1] },
  b: { wood: [0x2f1d17, 0x0d0706, 0.24, 0] },
};
const names = Object.keys(M);
function paletteArrays(side) {
  const c = [],
    d = [],
    r = [];
  for (const s of side === 'both' ? ['w', 'b'] : [side, side])
    for (const n of names) {
      const p = (side !== 'both' && FIGHTER[s][n]) || PAL[s][n];
      c.push(C(p[0]));
      d.push(C(p[1]));
      r.push(new THREE.Vector2(p[2], p[3]));
    }
  return { c, d, r };
}

let noise = null;
export function noiseTexture(renderer) {
  // R fibres along v, G pores along v, B slow blotches, A fine even grain. Tiles.
  if (noise) return noise;
  const n = 512,
    rt = new THREE.WebGLRenderTarget(n, n, {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    });
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    vertexShader: 'in vec3 position; out vec2 u; void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
    precision highp float; precision highp int; in vec2 u; out vec4 o;
    uint h1(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v.x^v.y^v.z;}
    float H(ivec2 p,int s){return float(h1(uvec3(ivec3(p,s)+4096)))/4294967295.;}
    float gn(vec2 p,ivec2 P,int s){ivec2 i=ivec2(floor(p));vec2 f=fract(p),w=f*f*f*(f*(f*6.-15.)+10.);float a[4];for(int k=0;k<4;k++){ivec2 c=ivec2(k&1,k>>1);float t=H(((i+c)%P+P)%P,s)*6.2831853;a[k]=dot(vec2(cos(t),sin(t)),f-vec2(c));}return 1.55*mix(mix(a[0],a[1],w.x),mix(a[2],a[3],w.x),w.y);}
    float fb(vec2 p,ivec2 P,int n,int s){float a=.5,r=0.;for(int i=0;i<n;i++){r+=a*gn(p,P,s+i*17);p*=2.;P*=2;a*=.5;}return r;}
    void main(){ vec2 w=vec2(fb(u*4.,ivec2(4),3,3)*.012,0.);
      float fib=.5+.9*fb((u+w)*vec2(48.,3.),ivec2(48,3),3,11);
      float por=smoothstep(.62,.9,.5+.8*gn((u+w)*vec2(120.,9.),ivec2(120,9),23))+.6*smoothstep(.66,.92,.5+.8*gn((u+w)*vec2(200.,16.),ivec2(200,16),29));
      o=vec4(clamp(fib,0.,1.),clamp(por,0.,1.),clamp(.5+.95*fb(u*3.,ivec2(3),5,41),0.,1.),clamp(.5+.8*fb(u*40.,ivec2(40),3,57),0.,1.)); }`,
  });
  const q = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
    mat,
  );
  q.frustumCulled = false;
  return (noise = paintLater(renderer, q, rt));
}

let cracks = null;
export function crackTexture(renderer) {
  // R distance to the nearest crack (big pieces), G the same for small pieces, B a number per big piece, A a number per big crack (so that one crack after the other can open). Tiles.
  if (cracks) return cracks;
  const n = 512,
    rt = new THREE.WebGLRenderTarget(n, n, {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    });
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    vertexShader: 'in vec3 position; out vec2 u; void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
    precision highp float; precision highp int; in vec2 u; out vec4 o;
    uvec3 h3(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
    vec3 H(ivec2 p,int s){return vec3(h3(uvec3(ivec3(p,s)+4096))&0xffffffu)/16777215.;}
    float gn(vec2 p,ivec2 P,int s){ivec2 i=ivec2(floor(p));vec2 f=fract(p),w=f*f*(3.-2.*f);float a[4];for(int k=0;k<4;k++){ivec2 c=ivec2(k&1,k>>1);float t=H(((i+c)%P+P)%P,s).x*6.2831853;a[k]=dot(vec2(cos(t),sin(t)),f-vec2(c));}return 1.5*mix(mix(a[0],a[1],w.x),mix(a[2],a[3],w.x),w.y);}
    // distance to the border between the two nearest pieces, number of the piece, number of the border
    vec3 vor(vec2 p,ivec2 P,int s){ivec2 n=ivec2(floor(p));vec2 f=fract(p),mr=vec2(0.);ivec2 mg=ivec2(0);float md=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 g=ivec2(i,j);vec2 r=vec2(g)+.1+.8*H(((n+g)%P+P)%P,s).xy-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
      ivec2 a=((n+mg)%P+P)%P;float e=8.,id=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ivec2 g=mg+ivec2(i,j),q=((n+g)%P+P)%P;vec2 r=vec2(g)+.1+.8*H(q,s).xy-f;vec2 dr=r-mr;if(dot(dr,dr)>1e-5){float d=dot(.5*(mr+r),normalize(dr));if(d<e){e=d;id=fract(H(a,s+5).z+H(q,s+5).z);}}}return vec3(e,H(a,s+9).x,id);}
    void main(){vec2 w=vec2(gn(u*9.,ivec2(9),1)+.5*gn(u*22.,ivec2(22),2),gn(u*9.,ivec2(9),3)+.5*gn(u*22.,ivec2(22),4))*.022;vec3 a=vor((u+w)*5.,ivec2(5),11),b=vor((u+w*.8)*13.,ivec2(13),12);o=vec4(clamp(a.x*3.,0.,1.),clamp(b.x*3.,0.,1.),a.y,a.z);}`,
  });
  const q = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
    mat,
  );
  q.frustumCulled = false;
  return (cracks = paintLater(renderer, q, rt));
}

const VERT_PARS = /* glsl */ `
attribute vec4 aDat; attribute vec4 aSeed;
flat varying vec4 vKind; varying vec2 vAW; varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;
#ifndef ACTOR_INST
 flat varying float vPart;      // how much this one part glows: actor.part, carried in a cell of the bone's matrix nobody needs
#endif
#ifdef ACTOR_INST
 attribute vec4 iFx; attribute vec2 iSide; flat varying vec4 vFx; flat varying vec2 vSide; flat varying float vSc;
#endif`;
const FRAG_PARS = /* glsl */ `
flat varying vec4 vKind; varying vec2 vAW; varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;
uniform sampler2D tAct; uniform sampler2D tCr; uniform vec3 uCol[ 24 ]; uniform vec3 uCol2[ 24 ]; uniform vec2 uRM[ 24 ]; uniform vec4 uWK; uniform vec3 uGlowCol[ 4 ];
#ifdef ACTOR_SEE
 uniform vec4 uSee; uniform vec4 uYou;
#endif
#ifdef ACTOR_INST
 flat varying vec4 vFx; flat varying vec2 vSide; flat varying float vSc;
 uniform float uFill; uniform sampler2D tWin; uniform vec3 uWinN; uniform vec3 uWinA; uniform vec3 uWinB; uniform vec3 uWinL; uniform vec4 uCandle; uniform vec3 uCandleL; uniform vec3 uFloorL; uniform vec4 uCoat;
 #define SIDE vSide.x
#else
 flat varying float vPart;
 uniform vec4 uMark; uniform vec3 uVein; uniform vec4 uHot; uniform vec4 uHotK; uniform vec4 uDye; uniform vec4 uNight; uniform vec4 uEye; uniform vec4 uAge; uniform vec4 uWnd; uniform vec4 uDust; uniform vec4 uLow;
 uniform vec4 uFx; uniform vec4 uFlash; uniform float uSide; uniform vec2 uEmber; uniform vec4 uRim; uniform float uFill;
 #define SIDE uSide
#endif
float ah( float n ) { return fract( sin( n * 91.3458 ) * 47453.5453 ); }
// a line that glows e times brighter than white, c = how much of the pixel it covers: so that its edge is soft on the screen and not only in the numbers
float HOT( float c, float e ) { return c * e / ( 1.0 + e * ( 1.0 - c ) ); }
// y runs along the grain. returns colour factor (0 light wood .. 1 dark late wood), pores, height
vec4 solidWood( vec3 p, vec3 n, float sd ) {
  float k = uWK.x; // features per metre
  vec2 c = ( vec2( ah( sd ), ah( sd + 3.7 ) ) - 0.5 ) * 7.0 / k; vec3 q = p + vec3( 0.0, sd * 13.0 / k, 0.0 );
  vec4 A = texture2D( tAct, vec2( q.x + q.z * 0.6, q.y * 0.45 ) * k * 0.045 + sd ), B = texture2D( tAct, vec2( q.z - q.x * 0.6, q.y * 0.45 ) * k * 0.045 + sd * 1.7 );
  vec2 r2 = q.xz - c + ( vec2( A.b, B.b ) - 0.5 ) * 2.6 / k; float r = length( r2 ) * k * 0.62 + ( A.b - 0.5 ) * 0.8;
  float f = fract( r ), w = fwidth( r ); float ring = smoothstep( 0.05, 0.8, f ) * ( 1.0 - smoothstep( 0.84, 0.84 + max( 0.10, w * 1.5 ), f ) ); float tone = ah( floor( r ) + sd ); ring *= mix( 0.45, 1.0, tone ); ring = mix( ring, 0.33, clamp( w * 1.6 - 0.35, 0.0, 1.0 ) );
  vec3 b = n * n; b *= b; b /= b.x + b.y + b.z;
  vec4 X = texture2D( tAct, vec2( q.z, q.y ) * k * 0.21 + sd ), Z = texture2D( tAct, vec2( q.x, q.y ) * k * 0.21 + sd ), Y = texture2D( tAct, q.xz * k * 0.33 );
  float fib = X.r * b.x + Z.r * b.z + mix( 0.5, Y.a, 0.6 ) * b.y, por = X.g * b.x + Z.g * b.z + smoothstep( 0.72, 0.95, Y.a ) * b.y;
  return vec4( clamp( ring * 0.62 + ( fib - 0.5 ) * 0.75 + ( B.b - 0.5 ) * 0.5 + 0.12, 0.0, 1.0 ), por, fib, ring );
}`;
const FRAG_MAP = /* glsl */ `
  #ifdef ACTOR_INST
    #define CRK ( uWK.x * 0.040 )
    #define SEAM 0.115
  #else
    #define CRK uWnd.z
    #define SEAM 0.060
  #endif
  #ifdef ACTOR_SEE
    ${HOLE}
  #endif
  int kind = int( vKind.x + 0.5 ), pal = kind + ( SIDE > 0.5 ? 12 : 0 ); float sd = vKind.y * 0.0131, ao = vAW.x, wear = vAW.y * 2.0 - 1.0;
  float edge = clamp( wear * 1.25, 0.0, 1.0 ), cav = clamp( - wear * 1.4, 0.0, 1.0 );
  vec3 N0 = normalize( vON ); vec3 P0 = vOP, Pg = P0, Ng = N0; if ( vKind.z > 1.5 ) { Pg = P0.xzy; Ng = N0.xzy; } else if ( vKind.z > 0.5 ) { Pg = P0.yxz; Ng = N0.yxz; }
  #ifdef ACTOR_INST
    vec4 fx = vFx; vec3 glowC = uGlowCol[ int( vSide.y + 0.5 ) ];
  #else
    vec4 fx = uFx; vec3 glowC = uFlash.rgb;
  #endif
  vec3 cA = uCol[ pal ], cB = uCol2[ pal ], sCol = cA, sEmi = vec3( 0.0 ); float sRough = uRM[ pal ].x, sMetal = uRM[ pal ].y, sAO = ao; float grainV = 0.5;
  float jit = ah( sd * 7.0 ), lies = 0.0; bool dyed = false;
  if ( kind == 0 || kind == 6 ) {
    #ifndef ACTOR_INST
      dyed = kind == 6 && abs( vKind.y - uDye.w ) < 0.5; if ( dyed ) { cA = uDye.rgb; cB = uDye.rgb * vec3( 0.42, 0.30, 0.34 ); sRough = 0.52; }      // horsehair: mane, tail and crest
    #endif
    vec4 w = solidWood( Pg, Ng, sd ); grainV = w.z; float t = clamp( w.x + ( jit - 0.5 ) * 0.16, 0.0, 1.0 );
    sCol = mix( cA, cB, t ); sCol *= 1.0 - 0.5 * w.y;
    #ifdef ACTOR_INST
      sCol *= 0.92 + 0.16 * jit;
    #else
      sCol *= 0.80 + 0.34 * jit; // small and far away: the single turned parts have to be told apart
    #endif
    vec3 raw = dyed ? cA * 1.45 : mix( cA * 1.35 + 0.012, vec3( 0.17, 0.070, 0.036 ), SIDE * 0.62 ); // the lacquer is gone on the edges
    float wr = smoothstep( 0.18, 0.75, edge + ( w.z - 0.5 ) * 0.5 + fx.z * 0.35 * ( 0.4 + w.z ) ); sCol = mix( sCol, raw, wr * ( 0.45 + 0.3 * fx.z ) );
    sCol *= mix( 0.34, 1.0, ao ) * ( 1.0 - 0.5 * cav ); sRough = sRough + 0.10 * w.z + 0.25 * w.y + 0.22 * wr + 0.2 * ( 1.0 - ao );
  } else if ( kind == 1 || kind == 3 || kind == 9 ) {
    vec4 s = texture2D( tAct, ( Pg.xy + Pg.zz * 0.7 ) * uWK.x * 0.35 + sd ), l = texture2D( tAct, ( Pg.xy + Pg.zx * vec2( 0.8, 0.3 ) ) * uWK.x * 0.06 );
    float tar = clamp( ( 1.0 - ao ) * 1.5 + cav * 0.9 + ( l.b - 0.55 ) * 1.1 - edge * 0.9, 0.0, 1.0 ); sCol = mix( cA, cB, tar * 0.85 ); sCol = mix( sCol, cA * 1.18, edge * 0.6 );
    sRough = clamp( sRough + ( s.r - 0.5 ) * 0.22 + tar * 0.30 - edge * 0.08, 0.08, 1.0 ); sCol *= mix( 0.55, 1.0, ao ); grainV = s.r;
  } else if ( kind == 2 || kind == 7 ) {
    #ifndef ACTOR_INST
      if ( kind == 2 && P0.y < uWK.z * 0.52 ) { float ins = smoothstep( 0.05, -0.25, dot( normalize( N0.xz + 1e-4 ), normalize( P0.xz + 1e-4 ) ) ); ao *= 1.0 - 0.82 * ins; sAO = ao; }
    #endif
    vec4 s = texture2D( tAct, ( P0.xy + P0.zx * 0.71 ) * uWK.x * 0.9 ); sCol = mix( cB, cA, clamp( 0.35 + s.a * 0.9 - 0.3 * cav, 0.0, 1.0 ) ) * mix( 0.5, 1.0, ao ); sRough += ( s.a - 0.5 ) * 0.1; grainV = s.a;
    if ( kind == 7 ) sCol = mix( sCol, cA * 1.7, edge * 0.5 );
  } else if ( kind == 8 ) { // old ivory: yellow in the hollows, fine cracks
    vec4 s = texture2D( tAct, ( P0.xy + P0.zz * 0.6 ) * uWK.x * 0.10 + sd ), l = texture2D( tCr, ( P0.xy + P0.zz * vec2( 0.7, 0.4 ) ) * uWK.x * 0.055 + sd ); float cr = ( 1.0 - smoothstep( 0.0, 0.03 + fwidth( l.r ), l.r ) ) * step( l.a, 0.45 );
    sCol = mix( cA, cB, clamp( ( 1.0 - ao ) * 0.95 + cav * 0.8 + ( s.b - 0.5 ) * 0.30, 0.0, 1.0 ) ); sCol *= 1.0 - 0.45 * cr; sCol *= mix( 0.62, 1.0, ao ); sRough += 0.16 * ( s.a - 0.5 ) + 0.2 * cr;
  } else if ( kind == 10 ) { // ermine: short hair that lies downwards
    vec2 q1 = vec2( ( P0.x + P0.z * 0.6 ) * 1.0, ( P0.y ) * 0.34 ) * uWK.x * 0.42; vec4 s = texture2D( tAct, q1 + sd ), l = texture2D( tAct, q1.yx * 0.31 + 0.3 ); float h = clamp( s.r * 0.75 + l.a * 0.25, 0.0, 1.0 ); sCol = mix( cB, cA, clamp( 0.30 + h * 0.95 - 0.5 * cav, 0.0, 1.0 ) ) * mix( 0.45, 1.0, ao ); grainV = h * 2.6;
  } else if ( kind == 11 ) { // painted wood: where it is knocked the paint is gone, first at the edges
    vec4 s = texture2D( tAct, ( Pg.xy + Pg.zz * 0.7 ) * uWK.x * 0.12 + sd ), l = texture2D( tAct, ( Pg.xy + Pg.zx * vec2( 0.8, 0.3 ) ) * uWK.x * 0.030 + sd * 1.7 ); grainV = s.r;
    float ch = smoothstep( 0.79, 0.85, edge * 0.26 + l.b * 0.22 + s.a * 0.60 + fx.z * 0.08 ); vec3 bare = uCol[ SIDE > 0.5 ? 12 : 0 ] * mix( 1.05, 0.70, s.r );
    sCol = mix( cA, cB, clamp( 0.20 + 0.45 * ( 1.0 - s.r ) + 0.5 * cav + ( l.b - 0.5 ) * 0.4, 0.0, 1.0 ) ); sCol = mix( sCol, bare, ch ) * mix( 0.42, 1.0, ao ); sRough += 0.30 * ch + 0.08 * s.a;
  } else if ( kind == 4 ) {
    float fl = 1.0;
    #ifndef ACTOR_INST
      fl = uEmber.x;
    #endif
    sCol = vec3( 0.02 ); sEmi = mix( cB, cA, clamp( ao * 0.6 + 0.3, 0.0, 1.0 ) );
    #ifndef ACTOR_INST
      sEmi = mix( sEmi, uEye.rgb, uEye.w );
    #endif
    sEmi *= fl;
  } else { sCol = mix( cB, cA, ao ); }
  #ifndef ACTOR_INST
    // uWK.w = dust: cloth, fur and ivory of somebody who has been on the road for forty moves
    if ( uWK.w > 0.0 && ( kind == 2 || kind == 7 || kind == 8 || kind == 10 ) ) { float lu = dot( sCol, vec3( 0.35, 0.50, 0.15 ) ), up = clamp( N0.y * 0.6 + 0.4, 0.0, 1.0 ), k = uWK.w * ( kind == 8 ? 0.45 : 1.0 ); sCol = mix( sCol, vec3( 1.20, 0.96, 0.72 ) * lu, 0.34 * k ) * ( 1.0 - ( kind == 10 ? 0.38 : kind == 2 ? 0.42 : 0.16 ) * k ) + vec3( 0.0060, 0.0048, 0.0036 ) * up * k; }
  #else
    if ( kind == 2 && SIDE > 0.5 ) sCol *= vec3( 0.40, 0.50, 0.78 ); // claret under the black pieces
  #endif
  if ( fx.w > 0.0 && ( kind == 0 || kind == 6 || kind == 8 || kind == 11 ) ) { // broken once and mended with gold
    vec4 l = texture2D( tCr, ( P0.xy + P0.zz * vec2( 0.8, 0.5 ) ) * CRK + sd * 0.4 ); float w = fwidth( l.r );
    float on = step( l.a, fx.w ), ln = ( 1.0 - smoothstep( SEAM * 0.67, SEAM + w, l.r ) ) * on, sh = ( 1.0 - smoothstep( SEAM, SEAM * 2.0 + 0.03 + w, l.r ) ) * on; sCol *= 1.0 - 0.80 * sh; sCol = mix( sCol, vec3( 1.0, 0.56, 0.16 ), ln ); sMetal = mix( sMetal, 1.0, ln ); sRough = mix( sRough, 0.22, ln ); sEmi += vec3( 1.0, 0.50, 0.12 ) * ln * 0.30;
  }
  #ifndef ACTOR_INST
  if ( uWnd.x + uAge.x + uAge.y + uAge.z + uMark.x + uMark.y + uMark.z + uMark.w + uHotK.x + uHotK.z > 0.0 ) {
    float hy = P0.y / uWK.z; vec4 nA = texture2D( tAct, ( P0.xy + P0.zz * vec2( 0.7, 0.2 ) ) * uWK.x * 0.045 + sd * 0.3 ), nB = texture2D( tAct, ( P0.zy + P0.xx * vec2( 0.4, 0.3 ) ) * uWK.x * 0.11 ), nC = texture2D( tCr, ( P0.xy + P0.zz * vec2( 0.8, 0.5 ) ) * CRK + sd * 0.4 ); float blob = nA.b * 0.65 + nB.b * 0.35;
    if ( uAge.x > 0.0 && kind != 4 ) { // the ruins: verdigris and rust on the metal, the wood is charred
      if ( kind == 1 || kind == 9 || kind == 3 ) { float vg = smoothstep( 0.30, 0.85, ( 1.0 - ao ) * 1.3 + cav + ( blob - 0.52 ) * 1.5 - edge * 0.8 ) * uAge.x * 0.70; sCol = mix( sCol, kind == 3 ? vec3( 0.16, 0.065, 0.028 ) : vec3( 0.075, 0.21, 0.17 ), vg ); sMetal *= 1.0 - 0.85 * vg; sRough = mix( sRough, 0.9, vg ); }
      else if ( kind == 0 || kind == 6 || kind == 11 ) { float ch = smoothstep( 0.42, 0.66, blob + 0.25 * ( 1.0 - ao ) - 0.35 * edge ) * uAge.x; sCol *= 1.0 - ( 0.55 * ch + 0.10 ) * ( 0.4 + 0.6 * SIDE ) * uAge.x; sRough = mix( sRough, 0.80, ch * 0.7 ); }
    }
    if ( uAge.y > 0.0 && kind != 4 ) { float so = smoothstep( 0.80, 0.10, hy + ( blob - 0.5 ) * 0.9 ) * uAge.y; sCol *= 1.0 - 0.72 * so; sRough = mix( sRough, 0.92, so * 0.8 ); sMetal *= 1.0 - 0.6 * so; sEmi += vec3( 1.0, 0.22, 0.04 ) * edge * edge * so * smoothstep( 0.55, 0.75, nB.r ) * 0.55; }
    if ( uAge.z > 0.0 && ( kind == 0 || kind == 6 ) && ! dyed ) { float ge = smoothstep( 0.44, 0.70, edge + ( nB.a - 0.5 ) * 0.20 ) * uAge.z; sCol = mix( sCol, vec3( 0.95, 0.60, 0.22 ), ge ); sMetal = mix( sMetal, 1.0, ge ); sRough = mix( sRough * ( 1.0 - 0.25 * uAge.z ), 0.24, ge ); }
    if ( uWnd.x > 0.0 ) { // his wounds: he is hollow and there is fire in him. One crack after the other opens; the newest are the hottest, and what was mended with gold holds
      float fl = 0.78 + 0.22 * sin( uAge.w * 2.3 + nA.b * 19.0 ); vec3 fire = mix( vec3( 1.0, 0.40, 0.075 ), vec3( 1.0, 0.15, 0.016 ), SIDE );
      if ( kind == 0 || kind == 6 || kind == 8 || kind == 11 ) {
        float sh0 = fx.w + uWnd.x * ( 1.0 - fx.w ), dn = sh0 - nC.a, op = clamp( dn * 5.0, 0.0, 1.0 ) * step( fx.w, nC.a ), w = fwidth( nC.r ), wd = 0.028 + 0.10 * op;
        float ln = ( 1.0 - smoothstep( wd * 0.45, wd + w, nC.r ) ) * step( 0.002, op ), ha = ( 1.0 - smoothstep( 0.0, 0.14 + 0.30 * op, nC.r ) ) * op;
        sCol *= 1.0 - 0.88 * max( ln, ha * 0.85 ); sRough = mix( sRough, 0.85, ha );
        sEmi += ( mix( fire, vec3( 1.0, 0.50, 0.12 ), ln * op * 0.45 ) * HOT( ln, 1.5 + 2.2 * op ) + fire * ha * ha * 0.42 ) * fl * uWnd.w + vec3( 1.0, 0.66, 0.30 ) * ( HOT( ln, 5.0 ) + ha * ha * 0.8 ) * ( 1.0 - smoothstep( 0.0, 0.20, dn ) ) * uWnd.y;
      } else if ( kind == 2 || kind == 7 || kind == 10 ) { // cloth, leather and fur burn away from inside
        float e = 0.235 + 0.40 * uWnd.x - nA.b * 0.55 - nB.b * 0.45, bu = smoothstep( 0.0, 0.05, e ), rim = 1.0 - smoothstep( 0.0, 0.020 + fwidth( e ), abs( e - 0.006 ) );
        sCol = mix( sCol, vec3( 0.011, 0.008, 0.007 ), bu * 0.93 ); sRough = mix( sRough, 0.95, bu ); sEmi += fire * rim * ( 0.9 * fl * uWnd.w + 2.6 * uWnd.y );
      }
    }
    if ( uMark.x > 0.0 ) { // he turns to stone, from the feet upwards
      float e = uMark.x * 1.5 - hy - ( blob - 0.5 ) * 0.55 - 0.08, st = smoothstep( 0.0, 0.03, e ); float cr = ( 1.0 - smoothstep( 0.02, 0.05 + fwidth( nC.r ), nC.r ) ) * step( nC.a, 0.55 );
      vec3 sc = mix( vec3( 0.085, 0.080, 0.074 ), vec3( 0.30, 0.285, 0.26 ), clamp( nB.a * 0.8 + ( nA.b - 0.5 ) * 0.5 + 0.08 + ( nC.b - 0.5 ) * 0.2, 0.0, 1.0 ) ) * mix( 0.35, 1.0, ao ) * ( 1.0 - 0.75 * cr ) * ( 1.0 + 0.5 * edge );
      sCol = mix( sCol, sc, st ); sRough = mix( sRough, 0.94, st ); sMetal *= 1.0 - st; sEmi *= 1.0 - 0.8 * st; sEmi += vec3( 1.0, 0.78, 0.46 ) * ( 1.0 - smoothstep( 0.0, 0.020, abs( e - 0.006 ) ) ) * step( uMark.x, 0.97 ) * 1.15;
    }
    if ( uMark.y > 0.0 && kind != 4 ) { float w = fwidth( nC.r ), on = step( nC.a, 0.8 ), ln = ( 1.0 - smoothstep( 0.03, 0.08 + w, nC.r ) ) * on, ha = ( 1.0 - smoothstep( 0.0, 0.42, nC.r ) ) * on; float pu = 0.65 + 0.35 * sin( uAge.w * 7.0 - hy * 9.0 ); sCol *= 1.0 - 0.7 * ln * uMark.y; sEmi += uVein * ( HOT( ln, 4.2 ) + ha * 0.35 ) * uMark.y * pu; }
    if ( uMark.z > 0.0 && vKind.w > 255.5 ) sEmi += mix( vec3( 0.9, 0.05, 0.004 ), vec3( 1.0, 0.30, 0.05 ), ao ) * uMark.z * ( 0.25 + 1.5 * ao * ao );
    if ( uMark.w > 0.0 && ( kind == 1 || kind == 3 || kind == 9 ) ) sEmi += mix( vec3( 1.0, 0.10, 0.015 ), vec3( 1.0, 0.45, 0.10 ), uMark.w ) * uMark.w * uMark.w * ( 0.35 + ( 1.0 - ao ) * 1.3 + 0.5 * nB.r ) * 1.7;
    { vec4 hb = step( abs( vec4( mod( vKind.w, 256.0 ) ) - uHot ), vec4( 0.5 ) ) * uHotK; float hot = kind == 4 ? 0.0 : ( hb.x + hb.y ) * ( kind == 1 || kind == 3 || kind == 9 ? 1.0 : 0.22 ) + ( hb.z + hb.w ) * smoothstep( 0.13, 0.01, hy );
      if ( hot > 0.0 ) { vec2 fq = vec2( P0.x * 1.3 + P0.y * 0.6, P0.z + P0.y ) * uWK.x * 0.075; float f = texture2D( tAct, fq + vec2( 0.0, uAge.w * 0.55 ) ).b * 0.6 + texture2D( tAct, fq * 2.3 + vec2( uAge.w * 0.17, uAge.w * 0.95 ) ).a * 0.55; f = clamp( f * 1.25 - 0.18, 0.0, 1.0 ); sCol *= 1.0 - 0.8 * hot; sEmi += mix( vec3( 1.0, 0.09, 0.008 ), vec3( 1.0, 0.60, 0.17 ), f ) * hot * ( 0.5 + 4.6 * f * f ); } }
  }
    if ( uDust.w > 0.0 && kind != 4 ) { // what fell on him lies on him (dust.js): thick on everything that looks up and in every hollow, and gone first where he touches something. The eyes stay
      vec4 dA = texture2D( tAct, ( P0.xz + P0.yy * vec2( 0.8, 0.5 ) ) * uWK.x * 0.040 ), dB = texture2D( tAct, ( P0.zy + P0.xx * vec2( 0.4, 0.3 ) ) * uWK.x * 0.16 ); float up = N0.y * 0.5 + 0.5;
      lies = smoothstep( 0.0, 0.26, 0.20 + 0.78 * up * up + 0.40 * ( 1.0 - ao ) + 0.25 * cav - 0.42 * edge * ( 1.0 - 0.6 * up ) + ( dA.b - 0.5 ) * 0.75 + ( dB.a - 0.5 ) * 0.55 - ( 1.0 - uDust.w ) * 1.22 );
      sCol = mix( sCol, uDust.rgb * ( 0.80 + 0.34 * dB.a ) * mix( 0.55, 1.0, ao ), lies * 0.96 ); sRough = mix( sRough, 1.0, lies ); sMetal *= 1.0 - lies; sEmi *= 1.0 - 0.45 * lies; grainV = mix( grainV, dB.a * 1.6, lies ); }
  #endif
  if ( fx.y > 0.0 ) { vec3 vd = normalize( vViewPosition ); float fr = pow( 1.0 - clamp( abs( dot( normalize( vNormal ), vd ) ), 0.0, 1.0 ), 3.4 ); sEmi += glowC * fx.y * ( 0.02 + 2.3 * fr * ( 0.35 + 0.65 * ao ) ); }
  if ( fx.x > 0.0 ) { // splits along the grain, the edge glows
    vec4 a = texture2D( tAct, Pg.xy * uWK.x * vec2( 0.09, 0.05 ) + sd ), b2 = texture2D( tAct, Pg.zy * uWK.x * vec2( 0.09, 0.05 ) + 0.37 ); float m = ( a.r + b2.r ) * 0.13 + ( a.b + b2.b ) * 0.43 - 0.06; float e = m - fx.x * 1.12 + 0.03;
    if ( e < 0.0 ) discard; float g = 1.0 - smoothstep( 0.0, 0.075, e ); sEmi += mix( vec3( 1.0, 0.18, 0.03 ), vec3( 1.0, 0.50, 0.16 ), g ) * g * g * 1.9; sCol *= smoothstep( 0.0, 0.17, e );
  }
  #ifndef ACTOR_INST
    if ( vPart > 0.0 ) { // a part on its way to somebody else: golden along its edges, and for the moment in which it finds its place nothing but gold
      float pf = 1.0 - clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), k1 = min( vPart, 1.0 ), k2 = clamp( vPart - 1.0, 0.0, 1.0 ); pf *= pf;
      sEmi += vec3( 1.0, 0.50, 0.11 ) * k1 * ( 0.05 + 1.15 * pf * ( 0.4 + 0.6 * ao ) ); sCol *= 1.0 - 0.9 * k2; sMetal *= 1.0 - k2; sEmi = mix( sEmi, vec3( 1.0, 0.72, 0.34 ) * ( 0.8 + 1.3 * pf ), k2 * 0.92 ); }
  #endif
  #ifndef ACTOR_INST
    if ( vPart < 0.0 ) { // singed (royal.js: the old king's beard): what hung below this line is gone, its edge glows as long as it burns, and above it everything is black
      float s0 = - vPart, s1 = floor( s0 * 0.25 ), e0 = vOP.y - ( s0 - 4.0 * s1 ) + ( texture2D( tAct, vec2( vOP.x * 2.6 + vOP.z * 1.7, vOP.y * 0.9 ) ).b - 0.5 ) * 0.16; if ( e0 < 0.0 ) discard;
      float ch = 1.0 - smoothstep( 0.09, 0.30, e0 ), li = 1.0 - smoothstep( 0.0, 0.095, e0 ); sCol *= mix( 1.0, 0.03, ch ); sRough = mix( sRough, 1.0, ch ); sEmi += mix( vec3( 1.0, 0.10, 0.008 ), vec3( 1.0, 0.56, 0.16 ), li * li ) * li * ( s1 / 60.0 ) * 6.5; }
    if ( uFlash.a > 0.0 ) { float ff = 1.0 - clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ); sCol *= 1.0 - uFlash.a; sMetal *= 1.0 - uFlash.a; sEmi = mix( sEmi, mix( uFlash.rgb, vec3( 1.0, 0.93, 0.78 ), 0.6 ) * ( 0.62 + 1.4 * ff * ff ), uFlash.a ); }      // a pale shape, nothing else
    else if ( uFlash.a < 0.0 ) { sCol *= 1.0 + uFlash.a; sEmi *= 1.0 + 0.6 * uFlash.a; }
  #endif
  #ifdef ACTOR_SEE
    { ${FRONT} sCol *= 1.0 - 0.76 * behind; sEmi *= 1.0 - 0.60 * behind; sRough = mix( sRough, 1.0, 0.5 * behind ); }
  #endif
  diffuseColor.rgb = sCol;`;

// The set on the board is lacquered, and lacquer is a mirror: the window with its bars, the flame behind Black's king, the squares a piece stands on.
// Every picture is filtered over the pixel by its own size (a statue is a hundred pixels high: without that every moulding would glitter).
const COAT = /* glsl */ `
#if defined( ACTOR_INST ) && ! defined( NO_COAT )
{
  vec3 V = normalize( cameraPosition - vWPos ), Nw = normalize( ( vec4( normalize( vNormal ), 0.0 ) * viewMatrix ).xyz );
  // how much the surface turns within one pixel: a ring thinner than a pixel must not glitter, it becomes a soft line
  vec3 nx = dFdx( Nw ), ny = dFdy( Nw ); float va = dot( nx, nx ) + dot( ny, ny ), calm = 1.0 / ( 1.0 + 40.0 * va ), nr = dot( Nw, V ), nv = clamp( nr, 0.0, 1.0 ); vec3 cd = uCandle.xyz - vWPos; float dl = length( cd ); vec3 cl = cd / dl;
  if ( uCoat.x > 0.0 ) {      // off at the lowest quality
    float lac = sMetal > 0.5 ? 0.55 : kind == 0 || kind == 6 || kind == 11 ? 1.0 - clamp( ( sRough - 0.44 ) * 2.4, 0.0, 0.9 ) : kind == 8 ? 0.7 : 0.0;
    vec3 R = reflect( - V, Nw ), F = mix( vec3( 0.05 ), sCol, sMetal ); float f1 = 1.0 - nv, f2 = f1 * f1; F += ( 1.0 - F ) * ( f2 * f2 * f1 * calm * ( 1.0 - 0.5 * sMetal ) );
    // the window, in its wall
    float rn = dot( R, uWinN ); vec2 q = vec2( dot( R, uWinA ), dot( R, uWinB ) ) / max( rn, 0.04 ) * 0.5 + 0.5, fw = max( fwidth( q ), 1e-4 ), cv = clamp( ( min( q + fw * 0.5, 1.0 ) - max( q - fw * 0.5, 0.0 ) ) / fw, 0.0, 1.0 );
    float lit = dot( directLight.color, vec3( 1.0 ) ) / max( dot( directionalLights[ 0 ].color, vec3( 1.0 ) ), 1e-4 );
    vec3 L = uWinL * ( texture2D( tWin, q ).g * cv.x * cv.y * step( 0.04, rn ) * mix( 0.45, 1.0, clamp( lit, 0.0, 1.0 ) ) );
    // the flame: small and hot, and the glow around it
    vec3 cs = normalize( vec3( - cl.z, 0.0, cl.x ) ); float rc = dot( R, cl ), gl = max( rc, 0.0 ); gl *= gl; gl *= gl; gl *= gl;
    vec2 k = vec2( dot( R, cs ), dot( R, cross( cs, cl ) ) ), kw = fwidth( k ), sg = vec2( 3.2, 7.5 ) / dl, s2 = sg * sg + 0.0011 + 0.3 * kw * kw;
    L += uCandleL * ( uCandle.w * ( exp( - dot( k * k / s2, vec2( 1.0 ) ) ) * sg.x * sg.y / sqrt( s2.x * s2.y ) * step( 0.0, rc ) + 0.010 * gl * gl ) );
    // below: the board, square by square. Above: the room
    vec2 hp = vWPos.xz + R.xz * ( max( vWPos.y, 0.0 ) / max( - R.y, 0.03 ) ), hq = hp / 30.0, hw = fwidth( hq ) + 0.05, ci = 2.0 * ( abs( fract( ( hq - 0.5 * hw ) * 0.5 ) - 0.5 ) - abs( fract( ( hq + 0.5 * hw ) * 0.5 ) - 0.5 ) ) / hw, ib = clamp( ( 4.0 - abs( hq ) ) / hw + 0.5, 0.0, 1.0 );
    vec3 dn = mix( vec3( 0.085, 0.036, 0.016 ), mix( vec3( 0.60, 0.53, 0.43 ), vec3( 0.022, 0.034, 0.026 ), 0.5 - 0.5 * ci.x * ci.y ), ib.x * ib.y ) * uFloorL;
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
      L += mix( textureCubeUV( envMap, envMapRotation * R, min( 0.18 + 0.7 * sqrt( va ), 1.0 ) ).rgb * envMapIntensity * uCoat.w, dn, smoothstep( 0.03, -0.10, R.y ) );
    #endif
    float un = 1.0 - lac * uCoat.x * ( 1.0 - sMetal ); reflectedLight.indirectSpecular *= mix( 0.30, 1.0, un ); reflectedLight.directSpecular *= mix( 0.60, 1.0, un );      // the raw wood under it does not shine a second time
    reflectedLight.indirectSpecular += L * F * ( lac * uCoat.x );
  }
  // and the edges burn: the candle stands behind Black's back rank, the window beside it. The further away, the more it takes to tell two black pieces apart
  float e = smoothstep( 0.42, 1.0, 1.0 - nv ); e = mix( 0.035, e * e * smoothstep( -0.12, 0.10, nr ), calm ) * mix( 0.45, 1.0, smoothstep( 190.0, 400.0, vViewPosition.z ) );   // nr < 0: the pixel's middle lies beside the piece
  vec3 rim = uCandleL * uCandle.w * 0.012 * clamp( dot( Nw, cl ) * 0.75 + Nw.y * 0.30 + 0.12, 0.0, 1.0 ) / ( 1.0 + dl * dl / 16000.0 ) + uWinL * 0.012 * clamp( dot( Nw, uWinN ) * 0.8 + Nw.y * 0.25, 0.0, 1.0 );
  reflectedLight.indirectSpecular += rim * e * mix( uCoat.z, uCoat.y, SIDE ) * ( 0.4 + 0.6 * sAO );
}
#endif
`;

// Black wood in the dark: where neither the sun nor a lamp reaches a fighter he gets a weak cold edge from above and behind. In the light it is not there.
// rgb, strength; one for all figures
export const NIGHT = { value: new THREE.Vector4(0.52, 0.7, 1.0, 6.5) };
const EDGE = /* glsl */ `
#if ! defined( ACTOR_INST ) && NUM_DIR_LIGHTS > 0
{
  vec3 V = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), bk = normalize( ( viewMatrix * vec4( 0.30, 0.75, -1.0, 0.0 ) ).xyz );
  float sun = clamp( dot( directLight.color, vec3( 1.0 ) ) / max( dot( directionalLights[ 0 ].color, vec3( 1.0 ) ), 1e-4 ), 0.0, 1.0 ), lamp = dot( reflectedLight.directDiffuse, vec3( 0.333 ) ) / ( dot( diffuseColor.rgb, vec3( 0.333 ) ) + 0.02 );
  float dark = ( 1.0 - sun ) * ( 1.0 - smoothstep( 0.10, 0.55, lamp ) ), nr = dot( normal, V ); vec3 gn = normalize( vNormal ), gx = dFdx( gn ), gy = dFdy( gn ); float gw = sqrt( max( dot( gx, gx ), dot( gy, gy ) ) );
  // where the surface turns away within one pixel the edge is thinner than the pixel: it gets what the pixel would see on average, or it would be a chain of white dots
  float nv = 1.0 - clamp( max( nr, 0.62 * min( gw, 0.8 ) ), 0.0, 1.0 ), e = nv * nv * nv * nv * smoothstep( -0.35, 0.02, nr ) * smoothstep( 0.05, 0.75, dot( normal, bk ) ) * mix( 0.08, 1.0, smoothstep( 0.006, 0.05, length( abs( gx ) + abs( gy ) ) ) );      // an edge: a flat board has none
  e *= uNight.a * dark * ( 0.35 + 0.65 * sAO ) * mix( 0.35, 1.0, uSide ) * ( kind == 2 || kind == 7 ? 0.22 : dyed ? 0.35 : 1.0 ); reflectedLight.indirectSpecular += uNight.rgb * ( e / ( 1.0 + 0.45 * e ) );
}
#endif
`;

/** o: {instanced, side:'w'|'b', scale: features per metre} */
export function createActorMaterial(G, o = {}) {
  const pal = paletteArrays(o.instanced ? 'both' : o.side || 'w');
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.name = 'actor';
  m.defines = { ...(m.defines || {}), SURFACE_AO: 1, ...(o.instanced ? { ACTOR_INST: 1 } : {}), ...(o.see ? { ACTOR_SEE: 1 } : {}) };
  const u = {
    tAct: { value: noiseTexture(G.view.renderer) },
    tCr: { value: crackTexture(G.view.renderer) },
    uCol: { value: pal.c },
    uCol2: { value: pal.d },
    uRM: { value: pal.r },
    uWK: { value: new THREE.Vector4(o.scale ?? 26, 0, 0, 0) },
    uGlowCol: { value: [C(0xefe6d2), C(0xffd08a), C(0xe8301a), C(0x37c8b4)] },
    uFx: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFlash: { value: new THREE.Vector4(1, 0.9, 0.7, 0) },
    uSide: { value: 0 },
    uRim: { value: new THREE.Vector4(1, 0.72, 0.36, 0.55) },
    uFill: { value: 0.35 },
    uEmber: { value: new THREE.Vector2(1.6, 0) },
    uMark: { value: new THREE.Vector4(0, 0, 0, 0) },
    uVein: { value: new THREE.Vector3(1, 0.13, 0.03) },
    uHot: { value: new THREE.Vector4(-9, -9, -9, -9) },
    uHotK: { value: new THREE.Vector4(0, 0, 0, 0) },
    uNight: NIGHT,
    uDye: { value: o.side === 'b' ? new THREE.Vector4(...C(0xa8201c), 212) : new THREE.Vector4(0, 0, 0, -9) },
    uEye: { value: new THREE.Vector4(0, 0, 0, 0) },
    uAge: { value: new THREE.Vector4(0, 0, 0, 0) },
    uWnd: { value: new THREE.Vector4(0, 0, 0.8, 1) },
    uDust: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLow: { value: new THREE.Vector4(0, 0, 0, 0) }, // marks.js, dust.js, low.js. uWnd: share of open cracks, heat of the newest, cracks per metre, glow
  };
  if (o.see) {
    u.uSee = SEE;
    u.uYou = YOU;
  }
  m.userData.u = u;
  if (o.instanced)
    Object.assign(u, {
      uFill: { value: 0 },
      tWin: { value: windowTexture('sash') },
      uWinN: { value: new THREE.Vector3(0, 0, -1) },
      uWinA: { value: new THREE.Vector3(1, 0, 0) },
      uWinB: { value: new THREE.Vector3(0, 1, 0) },
      uWinL: { value: new THREE.Color(0, 0, 0) },
      uCandle: { value: new THREE.Vector4(44, 60, -212, 0) },
      uCandleL: { value: new THREE.Color(90, 48, 17) },
      uFloorL: { value: new THREE.Color(0, 0, 0) },
      uCoat: { value: new THREE.Vector4(1, 2.4, 0.5, 0.85) },
    });
  m.onBeforeCompile = (sh) => {
    attach(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace(
      '#include <defaultnormal_vertex>',
      /* glsl */ `#include <defaultnormal_vertex>
      { vec3 ox = vec3( 1.0, 0.0, 0.0 ), oy = vec3( 0.0, 1.0, 0.0 );
      #ifdef USE_SKINNING
        ox = mat3( skinMatrix ) * ox; oy = mat3( skinMatrix ) * oy; vPart = boneMatX[ 0 ][ 3 ];
      #elif ! defined( ACTOR_INST )
        vPart = 0.0;
      #endif
      #ifdef USE_INSTANCING
        ox = mat3( instanceMatrix ) * ox; oy = mat3( instanceMatrix ) * oy;
      #endif
      vOX = normalMatrix * ox; vOY = normalMatrix * oy; vOP = position; vON = normal; vKind = vec4( aDat.x, aSeed.x, aSeed.y, aDat.w + 256.0 * aSeed.z ); vAW = aDat.yz / 255.0;
      #ifdef ACTOR_INST
        vFx = iFx; vSide = iSide; vSc = min( 1.0, length( instanceMatrix[ 1 ].xyz ) );      // a statue that is small for a moment has finer grain, not deeper
      #endif
      }`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( sRough, 0.06, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal; float surfaceAO = sAO;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        if ( kind == 0 || kind == 6 || kind == 10 ) { vec3 dpx = dFdx( - vViewPosition ), dpy = dFdy( - vViewPosition ); float hx = dFdx( grainV ), hy = dFdy( grainV ); vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx ); float det = dot( dpx, r1 ); vec3 gr = sign( det ) * ( hx * r1 + hy * r2 ); float dp = uWK.y;
        #ifdef ACTOR_INST
          dp *= vSc;
        #endif
          normal = normalize( abs( det ) * normal - gr * dp ); }
        if ( kind == 2 || kind == 10 ) { float fz = pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 3.0 ); diffuseColor.rgb *= 1.0 + 1.6 * fz; }`,
      )
      .replace('#include <aomap_fragment>', COAT + EDGE + '#include <aomap_fragment>')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += sEmi;
        #ifndef ACTOR_INST
        { // a fighter has to stand out from every floor: own fill light, and an edge in the colour of his side that comes from above and behind
          vec3 V = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), bk = normalize( ( viewMatrix * vec4( 0.25, 0.35, -1.0, 0.0 ) ).xyz );
          float nv = 1.0 - clamp( dot( normal, V ), 0.0, 1.0 ), e = smoothstep( 0.60, 1.0, nv ); e *= e * 1.25 * ( 0.35 + 0.65 * clamp( dot( normal, bk ) * 0.6 + dot( normal, up ) * 0.5 + 0.3, 0.0, 1.0 ) ) * ( 0.35 + 0.65 * sAO );
          totalEmissiveRadiance += uRim.rgb * uRim.a * e + diffuseColor.rgb * uFill * ( 1.0 - 0.45 * lies ) * ( 0.55 + 0.45 * dot( normal, up ) ) * sAO * ( 1.0 - 0.6 * sMetal );
          if ( uLow.w > 0.0 ) { // the floor under him burns (low.js): what looks down is lit by it, and whatever shines shows it
            float ny = dot( normal, up ), dn = smoothstep( 0.25, -0.75, dot( reflect( - V, normal ), up ) ), fr = nv * nv; fr *= fr * nv; vec3 F = mix( vec3( 0.055 ), diffuseColor.rgb, sMetal ); F += ( 1.0 - F ) * fr * 0.6 * ( 1.0 - sRough );
            totalEmissiveRadiance += uLow.rgb * exp( - max( vWPos.y, 0.0 ) * uLow.w ) * ( 0.35 + 0.65 * sAO ) * ( diffuseColor.rgb * ( 1.0 - sMetal ) * ( 0.62 - 0.38 * ny ) + F * dn * ( 1.0 - 0.6 * sRough ) );
          }
        }
        #else
        if ( uFill * ( 1.0 - SIDE ) > 0.0 ) { // the candle and the moon stand behind our pieces: a soft lamp on our side of the table shows that they are boxwood (moods.js: ours; nothing in the opening view)
          float l = 0.5 + 0.5 * dot( normal, normalize( ( viewMatrix * vec4( -0.42, 0.62, 0.66, 0.0 ) ).xyz ) );
          totalEmissiveRadiance += diffuseColor.rgb * uFill * l * l * sAO * ( 1.0 - 0.6 * sMetal );
        }
        #endif`,
      );
    sayWay(sh, o.instanced ? 'statues' : 'bones');
  };
  m.customProgramCacheKey = () => 'actor' + (o.instanced ? 'I' : 'S') + (o.see ? 'K' : '');
  return m;
}

const WN = new THREE.Vector3(),
  WA = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** what the lacquer of the set mirrors tonight: the window of the mood, the candle as high as it is, the light on the board. m: G.world.mood */
export const LACQUER = { coat: 1, win: 36, floor: 0.14, amb: 0.3, flame: 1.6, w: 0.42, h: 0.58 };
export function lacquer(G, u) {
  const m = G.world?.mood;
  if (!m) return;
  const S = G.view.U.gSunDir.value,
    c = G.world.candle;
  u.uFill.value = m.ours;
  if (m.win) WN.set(m.win.n[0], 0, m.win.n[1]);
  else WN.set(S.x, 0, S.z);
  WN.normalize();
  const ns = Math.max(0.15, WN.dot(S));
  WA.set(WN.z, 0, -WN.x);
  u.uWinN.value.copy(WN);
  u.uWinA.value
    .copy(WA)
    .addScaledVector(WN, -WA.dot(S) / ns)
    .divideScalar(LACQUER.w);
  u.uWinB.value
    .copy(UP)
    .addScaledVector(WN, -S.y / ns)
    .divideScalar(LACQUER.h);
  u.uWinL.value.fromArray(m.sunCol).multiplyScalar(LACQUER.win * Math.sqrt(m.sunK));
  u.uFloorL.value.fromArray(m.sunCol).multiplyScalar(m.sunK * S.y * LACQUER.floor);
  const h = m.fillK * LACQUER.amb,
    f = u.uFloorL.value;
  f.r += m.sky[0] * h;
  f.g += m.sky[1] * h;
  f.b += m.sky[2] * h;
  u.uCoat.value.x = G.view.quality === 'low' ? 0 : LACQUER.coat;
  if (c) {
    const p = c.group.position;
    u.uCandle.value.set(p.x, p.y + c.tip + 3, p.z, m.candleK * LACQUER.flame);
  }
}
