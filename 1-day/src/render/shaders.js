// All full-screen passes. GLSL 3.00, one big triangle.
import { WINDOW_GLSL, VEIL_GLSL } from './patch.js';
import { UNPACK } from '../actors/motion.js';
export const VERT = /* glsl */ `
in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }
`;
const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
in vec2 vUv; out vec4 o;
uniform vec4 uRes; uniform float uTime; uniform float uFrame;
uniform vec4 uProj;   // tan(fovx/2), tan(fovy/2), pixels per metre at 1 m
uniform vec2 uNF; uniform mat4 uInvV; uniform vec3 uCam;
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float linZ( float d ) { return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
vec3 vpos( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 ) * uProj.xy * z, - z ); }
vec3 wpos( vec2 uv, float z ) { return ( uInvV * vec4( vpos( uv, z ), 1.0 ) ).xyz; }
`;

/* nearest occluder in blocks of 4x4 texels of the shadow map */
export const BLOCKER = /* glsl */ `
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tDepth; uniform float uTexel;
void main() {
  float m = 1.0;
  for ( int y = 0; y < 4; y ++ ) for ( int x = 0; x < 4; x ++ ) m = min( m, textureLod( tDepth, vUv + ( vec2( x, y ) - 1.5 ) * uTexel, 0.0 ).r );
  o = vec4( m );
}`;

export const LINEAR_DEPTH =
  HEAD +
  /* glsl */ `
uniform sampler2D tDepth;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ) * 2; ivec2 m = ivec2( uRes.xy ) - 1;
  // checkerboard min / max keeps thin things and still has both sides of every edge
  float a = texelFetch( tDepth, min( p, m ), 0 ).r, b = texelFetch( tDepth, min( p + ivec2( 1, 0 ), m ), 0 ).r;
  float c = texelFetch( tDepth, min( p + ivec2( 0, 1 ), m ), 0 ).r, d = texelFetch( tDepth, min( p + ivec2( 1, 1 ), m ), 0 ).r;
  float mn = min( min( a, b ), min( c, d ) ), mx = max( max( a, b ), max( c, d ) );
  ivec2 q = ivec2( gl_FragCoord.xy );
  o = vec4( linZ( ( ( q.x + q.y ) & 1 ) == 0 ? mn : mx ) );
}`;

/* ground-truth style ambient occlusion: horizons in two slices */
export const AO =
  HEAD +
  /* glsl */ `
uniform sampler2D tLin; uniform float uRadius; uniform float uPower;
#define PI 3.14159265
float Z( vec2 uv ) { return textureLod( tLin, uv, 0.0 ).r; }
void main() {
  vec2 tx = uRes.zw * 2.0;
  float z = Z( vUv );
  if ( z > uNF.y * 0.6 ) { o = vec4( 1.0 ); return; }
  vec3 P = vpos( vUv, z );
  vec3 r = vpos( vUv + vec2( tx.x, 0.0 ), Z( vUv + vec2( tx.x, 0.0 ) ) ), l = vpos( vUv - vec2( tx.x, 0.0 ), Z( vUv - vec2( tx.x, 0.0 ) ) );
  vec3 u = vpos( vUv + vec2( 0.0, tx.y ), Z( vUv + vec2( 0.0, tx.y ) ) ), d = vpos( vUv - vec2( 0.0, tx.y ), Z( vUv - vec2( 0.0, tx.y ) ) );
  vec3 dx = abs( r.z - P.z ) < abs( P.z - l.z ) ? r - P : P - l;
  vec3 dy = abs( u.z - P.z ) < abs( P.z - d.z ) ? u - P : P - d;
  vec3 N = normalize( cross( dx, dy ) );
  vec3 V = normalize( - P );
  float rad = clamp( uRadius * uProj.z / z * 0.5, 3.0, uRes.y * 0.14 );   // in half-res pixels
  float n1 = ign( gl_FragCoord.xy + 5.588238 * mod( uFrame, 6.0 ) ), n2 = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  float ao = 0.0;
  for ( int s = 0; s < 2; s ++ ) {
    float phi = ( float( s ) + n1 ) * PI * 0.5;
    vec2 dir = vec2( cos( phi ), sin( phi ) );
    vec3 D = vec3( dir, 0.0 ), O = D - dot( D, V ) * V, A = normalize( cross( D, V ) );
    vec3 pN = N - A * dot( N, A ); float lN = max( length( pN ), 1e-4 );
    float cN = clamp( dot( pN, V ) / lN, -1.0, 1.0 ), g = sign( dot( O, pN ) ) * acos( cN );
    vec2 h = vec2( cos( g + PI * 0.5 ), cos( g - PI * 0.5 ) );
    vec2 low = h;
    for ( int i = 0; i < STEPS; i ++ ) {
      float t = ( float( i ) + n2 ) / float( STEPS ); t = t * t + 1.2 / rad;
      vec2 off = dir * t * rad * tx;
      for ( int k = 0; k < 2; k ++ ) {
        vec2 q = k == 0 ? vUv + off : vUv - off;
        vec3 S = vpos( q, Z( q ) ) - P; float ls = length( S );
        float w = clamp( 1.0 - ls * ls / ( uRadius * uRadius ), 0.0, 1.0 );
        float c = dot( S / max( ls, 1e-4 ), V );
        if ( k == 0 ) h.x = max( h.x, mix( low.x, c, w ) ); else h.y = max( h.y, mix( low.y, c, w ) );
      }
    }
    float h0 = - acos( clamp( h.y, -1.0, 1.0 ) ), h1 = acos( clamp( h.x, -1.0, 1.0 ) );
    h0 = g + max( h0 - g, - PI * 0.5 ); h1 = g + min( h1 - g, PI * 0.5 );
    ao += lN * 0.25 * ( ( cN + 2.0 * h0 * sin( g ) - cos( 2.0 * h0 - g ) ) + ( cN + 2.0 * h1 * sin( g ) - cos( 2.0 * h1 - g ) ) );
  }
  ao = clamp( ao * 0.5, 0.0, 1.0 );
  o = vec4( pow( ao, uPower ), 0.0, 0.0, 1.0 );
}`;

export const AO_BLUR =
  HEAD +
  /* glsl */ `
uniform sampler2D tAO; uniform sampler2D tLin; uniform vec2 uDir;
void main() {
  vec2 tx = uRes.zw * 2.0 * uDir;
  float z = textureLod( tLin, vUv, 0.0 ).r, s = textureLod( tAO, vUv, 0.0 ).r, w = 1.0, k = 26.0 / z;
  for ( int i = 1; i <= 3; i ++ ) for ( int g = -1; g <= 1; g += 2 ) {
    vec2 q = vUv + tx * float( i * g );
    float zz = textureLod( tLin, q, 0.0 ).r, ww = exp( - float( i * i ) * 0.12 ) * max( 0.0, 1.0 - abs( zz - z ) * k );
    s += textureLod( tAO, q, 0.0 ).r * ww; w += ww;
  }
  o = vec4( s / w );
}`;

/* light in the air: the key light through the shadow map, fires in closed form */
export const VOLUME =
  HEAD +
  /* glsl */ `
uniform sampler2D tLin; uniform sampler2DShadow tShadow; uniform mat4 uShadowM; uniform vec3 uSunDir; uniform vec4 uDens; uniform vec3 uAmb; uniform vec3 uSunC;
uniform sampler3D tNoise; uniform float gTime; ${WINDOW_GLSL}
uniform float uMax; uniform float uNoiseAmt; uniform vec4 uRoom; uniform vec4 uLP[ MAXL ]; uniform vec3 uLC[ MAXL ];
float dens( vec3 p ) {
  float d = uDens.x * exp( - max( p.y, 0.0 ) / uDens.y );
  if ( uRoom.w < 1.0 ) { vec2 q = abs( p.xz - uRoom.xy ) - uRoom.z; d *= mix( 1.0, uRoom.w, smoothstep( 0.0, 9.0, max( q.x, q.y ) ) ); }      // the mist belongs to the room, not to the table outside (x, z, half its width, how much is left out there)
  if ( uNoiseAmt > 0.0 ) {
    float n = textureLod( tNoise, p * 0.035 + vec3( uTime * 0.008, - uTime * 0.012, uTime * 0.005 ), 0.0 ).r;
    n = n * 0.65 + 0.35 * textureLod( tNoise, p * 0.11 + vec3( - uTime * 0.02, - uTime * 0.03, 0.0 ), 0.0 ).r;
    d *= mix( 1.0, smoothstep( 0.3, 0.75, n ) * 2.2, uNoiseAmt );
  }
  return d;
}
void main() {
  float z = textureLod( tLin, vUv, 0.0 ).r;
  vec3 v = vpos( vUv, 1.0 ); float vl = length( v );
  vec3 dir = ( uInvV * vec4( v / vl, 0.0 ) ).xyz;
  float d = min( z * vl, uMax );
  // skip the empty air above everything
  float t0 = 0.0, top = uDens.y * 3.2;
  if ( uCam.y > top && dir.y < 0.0 ) t0 = min( ( uCam.y - top ) / - dir.y, d );
  float seg = ( d - t0 ) / float( STEPS ), j = ign( gl_FragCoord.xy + 5.588238 * mod( uFrame, 8.0 ) );
  float c = dot( dir, uSunDir ), g = 0.55, ph = ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * c, 1.5 ) * 0.25 + 0.35;
  vec3 L = vec3( 0.0 ); float T = 1.0;
  for ( int i = 0; i < STEPS; i ++ ) {
    vec3 p = uCam + dir * ( t0 + ( float( i ) + j ) * seg );
    vec3 s = ( uShadowM * vec4( p, 1.0 ) ).xyz;
    float lit = all( greaterThan( s.xy, vec2( 0.0 ) ) ) && all( lessThan( s.xy, vec2( 1.0 ) ) ) && s.z < 1.0 ? texture( tShadow, vec3( s.xy, s.z - 0.002 ) ) : 1.0;
    float a = 1.0 - exp( - dens( p ) * seg );
    L += T * a * ( uSunC * ( lit > 0.0 ? lit * gWindow( p ) : vec3( 0.0 ) ) * ph + uAmb );
    T *= 1.0 - a;
  }
  // every fire has a halo: integral of 1/(h^2+t^2) along the ray
  for ( int i = 0; i < MAXL; i ++ ) {
    if ( uLC[ i ] == vec3( 0.0 ) ) continue;
    vec3 q = uCam - uLP[ i ].xyz; float b = dot( dir, q ), h = sqrt( max( dot( q, q ) - b * b, uLP[ i ].w * uLP[ i ].w ) );
    L += uLC[ i ] * ( atan( ( d + b ) / h ) - atan( b / h ) ) / h;
  }
  o = vec4( L * uDens.z, mix( 1.0, T, uDens.z ) );
}`;

export const VOLUME_BLUR =
  HEAD +
  /* glsl */ `
uniform sampler2D tVol; uniform sampler2D tLin; uniform vec2 uDir;
void main() {
  vec2 tx = uRes.zw * 4.0 * uDir;
  float z = textureLod( tLin, vUv, 0.0 ).r, w = 1.0; vec4 s = textureLod( tVol, vUv, 0.0 );
  for ( int i = 1; i <= 3; i ++ ) for ( int g = -1; g <= 1; g += 2 ) {
    vec2 q = vUv + tx * float( i * g ); float zz = textureLod( tLin, q, 0.0 ).r;
    float ww = exp( - float( i * i ) * 0.14 ) * exp( - abs( zz - z ) / ( 0.08 * z + 0.2 ) ); s += textureLod( tVol, q, 0.0 ) * ww; w += ww;
  }
  o = s / w;
}`;

/* solid world + air. Blindfolded: a cloth, and what sound draws on the dark behind it */
export const COMPOSE =
  HEAD +
  /* glsl */ `
uniform vec4 gStage; uniform vec4 gStageK; uniform vec4 gHang[ 2 ];
${VEIL_GLSL('uCam')}
uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tLin; uniform sampler2D tVol; uniform float uVolOn;
uniform vec4 uPulse[ 16 ]; uniform vec4 uPulseC[ 16 ]; uniform vec4 uPulseY[ 16 ]; uniform vec4 uHero; uniform vec4 uHand; uniform vec4 uCloth;   // cloth: how far it is pulled down (0 = off), breath, 1 / exposure, how faint the lines of small things on the floor are
vec4 volume( float z ) {
  // nearest-depth upsampling from quarter resolution
  vec2 tx = uRes.zw * 4.0, b = vUv / tx - 0.5, f = fract( b ); b = ( floor( b ) + 0.5 ) * tx;
  vec4 s = vec4( 0.0 ); float w = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 k = vec2( i & 1, i >> 1 ), q = b + k * tx; vec2 a = mix( 1.0 - f, f, k );
    float ww = a.x * a.y / ( 0.02 + abs( textureLod( tLin, q, 0.0 ).r - z ) / z ); s += textureLod( tVol, q, 0.0 ) * ww; w += ww;
  }
  return s / max( w, 1e-5 );
}
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// second difference of 1/z: zero on every flat surface, however steep it is seen
float bend( float iz, vec2 e ) {
  return abs( 1.0 / linZ( textureLod( tDepth, vUv - vec2( e.x, 0.0 ), 0.0 ).r ) + 1.0 / linZ( textureLod( tDepth, vUv + vec2( e.x, 0.0 ), 0.0 ).r ) - 2.0 * iz ) + abs( 1.0 / linZ( textureLod( tDepth, vUv + vec2( 0.0, e.y ), 0.0 ).r ) + 1.0 / linZ( textureLod( tDepth, vUv - vec2( 0.0, e.y ), 0.0 ).r ) - 2.0 * iz );
}
vec3 dark( vec3 c, float z, vec2 uv ) {
  vec3 p = wpos( vUv, z ); vec2 e = uRes.zw * 1.0;
  float zl = linZ( textureLod( tDepth, vUv - vec2( e.x, 0.0 ), 0.0 ).r ), zr = linZ( textureLod( tDepth, vUv + vec2( e.x, 0.0 ), 0.0 ).r );
  float zd = linZ( textureLod( tDepth, vUv - vec2( 0.0, e.y ), 0.0 ).r ), zu = linZ( textureLod( tDepth, vUv + vec2( 0.0, e.y ), 0.0 ).r );
  // a line drawn by hand: hard in the middle, soft on both sides
  float iz = 1.0 / z, ed = abs( 1.0 / zl + 1.0 / zr - 2.0 * iz ) + abs( 1.0 / zu + 1.0 / zd - 2.0 * iz ), edge = smoothstep( 0.0012, 0.008, ed * z ) * 0.58 + smoothstep( 0.0030, 0.016, bend( iz, uRes.zw * vec2( 1.45, -1.45 ) ) * z ) * 0.27 + smoothstep( 0.0040, 0.020, bend( iz, uRes.zw * 2.2 ) * z ) * 0.15;
  // a pebble makes no sound: what lies lower than a hand above the floor (chips, papers, splinters) has a faint line, whoever walks there a full one
  vec3 pm = wpos( vUv, min( z, min( min( zl, zr ), min( zd, zu ) ) ) ); edge *= mix( uCloth.w, 1.0, smoothstep( 0.12, 0.45, pm.y ) );
  // the side of the surface: from the nearer neighbour in both directions, so that it is right up to the edge
  vec3 px = abs( zl - z ) < abs( zr - z ) ? p - wpos( vUv - vec2( e.x, 0.0 ), zl ) : wpos( vUv + vec2( e.x, 0.0 ), zr ) - p, py = abs( zd - z ) < abs( zu - z ) ? p - wpos( vUv - vec2( 0.0, e.y ), zd ) : wpos( vUv + vec2( 0.0, e.y ), zu ) - p;
  vec3 n = normalize( cross( px, py ) + 1e-9 ); if ( dot( n, uCam - p ) < 0.0 ) n = - n;
  float lum = dot( c, vec3( 0.3, 0.5, 0.2 ) ) / uCloth.z, mat = 0.35 + 0.65 * clamp( lum * 2.2, 0.0, 1.0 ); vec3 ink = vec3( 0.0 );
  for ( int i = 0; i < 16; i ++ ) {
    float t = uTime - uPulse[ i ].z, reach = uPulse[ i ].w; if ( t < 0.0 || t > uPulseY[ i ].y ) continue;
    vec3 L = vec3( uPulse[ i ].x, uPulseY[ i ].x, uPulse[ i ].y ) - p; float r = length( L ), sp = uPulseC[ i ].w;
    if ( sp < 0.0 ) { r = length( L.xz ); float f = reach + sp * t, q = ( r - f ) / 0.055; if ( f > 0.0 ) ink += uPulseC[ i ].rgb * ( exp( - q * q ) * 1.5 + 0.10 * exp( - max( q, 0.0 ) * 0.10 ) * step( 0.0, q ) ) * ( 0.35 + 0.65 * ( 1.0 - f / reach ) ) * mat * step( abs( n.y ), 1.0 ); continue; }      // a held breath: it closes in
    float behind = t * sp - r; if ( behind < 0.0 || r > reach ) continue;
    float W = uPulseY[ i ].z, age = behind / sp, fall = 1.0 - r / reach; fall *= sqrt( fall ); float nd = max( dot( n, L / r ), 0.0 );
    // the wave: a thin front, finer and finer ripples after it, a breath of light on the stone it has just touched
    float x = behind / W, fw = clamp( fwidth( r ) / W, 0.02, 1.0 ), line = exp( - x * x * 7.0 ), rip = smoothstep( 0.90 - fw, 0.995 + fw * 0.3, cos( x * 3.4 ) ) * exp( - x * 0.26 ) * step( 0.6, x );
    ink += uPulseC[ i ].rgb * fall * ( edge * 1.55 * exp( - age * 2.1 ) + ( line * 1.25 + rip * 0.34 ) * ( 0.25 + 0.75 * nd ) * mat + nd * mat * 0.10 * exp( - x * 0.42 ) );
  }
  // what hangs between you and the two who fight makes no lines (nor does the rim where it is cut away), and ropes end in the dark
  ink *= ( 1.0 - smoothstep( 0.0, 0.55, gVeil( pm, 1.55 ) ) ) * ( 1.0 - smoothstep( 6.5, 10.5, pm.y ) );
  // what you can touch: a warm breath of light around yourself
  float d = distance( p.xz, uHero.xy ) / uHero.z, near = exp( - d * d * 1.7 ) * uHero.w; if ( uHand.w > 0.0 ) { float g = distance( p.xz, uHand.xy ) / uHand.z; near = max( near, exp( - g * g * 1.7 ) * uHand.w ); }      // and around whom you hold by the hand
  vec3 self = ( ( lum + 0.020 + 0.06 * clamp( n.y, 0.0, 1.0 ) * lum / ( lum + 0.05 ) ) * vec3( 1.22, 0.74, 0.40 ) * 1.05 + c / uCloth.z * 0.10 ) * near;
  return ( self + ink ) * uCloth.z;
}
/* felt: you see it only because it is so close. A little light comes in at the bottom, where the nose is */
vec3 felt( vec2 uv ) {
  vec2 q = uv * vec2( uProj.x / uProj.y, 1.0 ) * 1080.0; float a = n2( vec2( q.x * 0.33, q.y * 0.011 ) ), b = n2( vec2( q.x * 0.011 + 40.0, q.y * 0.33 ) ); float over = step( 0.5, fract( ( floor( q.x / 3.0 ) + floor( q.y / 3.0 ) ) * 0.5 ) );
  float weave = mix( a, b, over ), fold = n2( vec2( uv.x * 5.0 + uv.y * 1.6, uv.y * 1.3 ) ) * 0.7 + n2( uv * vec2( 13.0, 3.0 ) ) * 0.3;
  float nose = exp( - uv.y * 9.0 ) * ( 0.35 + 0.65 * exp( - pow( ( uv.x - 0.5 ) * 2.6, 2.0 ) ) ) * ( 0.72 + 0.28 * uCloth.y );
  return ( vec3( 0.0230, 0.0165, 0.0135 ) * ( 0.12 + 0.88 * weave ) * ( 0.22 + fold ) + vec3( 0.150, 0.070, 0.028 ) * nose * ( 0.45 + 0.55 * weave ) ) * uCloth.z;
}
void main() {
  vec3 c = textureLod( tScene, vUv, 0.0 ).rgb;
  c = min( max( c, vec3( 0.0 ) ), vec3( 1.0 ) ); c = c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 0.0025 );
  float d = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r, z = linZ( d );
  if ( uVolOn > 0.5 ) { vec4 v = volume( z ); c = c * v.a + v.rgb; }
  if ( uCloth.x > 0.0 ) {
    // it is drawn down over the picture: a hem with a shadow under it
    float hem = 1.12 - uCloth.x * 1.30 + 0.014 * sin( vUv.x * 7.0 + uTime * 2.1 ) + 0.007 * sin( vUv.x * 19.0 - uTime * 1.4 ), y = vUv.y - hem, on = smoothstep( 0.0, 0.004, y );
    vec3 b = vec3( 0.0 ); if ( on > 0.0 ) { b = dark( c, z, vUv ) + felt( vUv ) + vec3( 0.050, 0.034, 0.024 ) * uCloth.z * exp( - y * 90.0 ) * step( uCloth.x, 0.999 ); }
    c = mix( c * mix( 1.0, 1.0 - 0.85 * exp( y * 16.0 ), step( y, 0.0 ) ), b, on );
  }
  o = vec4( c, 0.0 );      // alpha: nothing. The outlines (actors/outline.js) use it as their mask; the distance used to stand here, and a colour laid on without its wipe became a wall of light (15 m = 15 times gold)
}`;

export const DOWN_HALF =
  HEAD +
  /* glsl */ `
uniform sampler2D tSrc;
void main() {
  vec2 t = uRes.zw;
  vec4 a = textureLod( tSrc, vUv + t * vec2( -1.0, -1.0 ) * 0.5, 0.0 ), b = textureLod( tSrc, vUv + t * vec2( 1.0, -1.0 ) * 0.5, 0.0 ), c = textureLod( tSrc, vUv + t * vec2( -1.0, 1.0 ) * 0.5, 0.0 ), d = textureLod( tSrc, vUv + t * vec2( 1.0, 1.0 ) * 0.5, 0.0 );
  a = clamp( a, 0.0, 400.0 ); b = clamp( b, 0.0, 400.0 ); c = clamp( c, 0.0, 400.0 ); d = clamp( d, 0.0, 400.0 );   // no NaN gets past here
  // tame single burning pixels
  vec4 w = 1.0 / ( 1.0 + vec4( max( a.r, max( a.g, a.b ) ), max( b.r, max( b.g, b.b ) ), max( c.r, max( c.g, c.b ) ), max( d.r, max( d.g, d.b ) ) ) );
  o = vec4( ( a.rgb * w.x + b.rgb * w.y + c.rgb * w.z + d.rgb * w.w ) / ( w.x + w.y + w.z + w.w ), 1.0 );
}`;

export const BLOOM_DOWN = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uTx;
vec3 S( float x, float y ) { return textureLod( tSrc, vUv + vec2( x, y ) * uTx, 0.0 ).rgb; }
void main() {
  vec3 a = S( -2., 2. ), b = S( 0., 2. ), c = S( 2., 2. ), d = S( -2., 0. ), e = S( 0., 0. ), f = S( 2., 0. ), g = S( -2., -2. ), h = S( 0., -2. ), i = S( 2., -2. ), j = S( -1., 1. ), k = S( 1., 1. ), l = S( -1., -1. ), m = S( 1., -1. );
  o = vec4( e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + k + l + m ) * 0.125, 1.0 );
}`;
export const BLOOM_UP = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTx; uniform float uMix;
vec3 S( float x, float y ) { return textureLod( tSrc, vUv + vec2( x, y ) * uTx, 0.0 ).rgb; }
void main() {
  vec3 s = S( 0., 0. ) * 4.0 + ( S( -1., 0. ) + S( 1., 0. ) + S( 0., -1. ) + S( 0., 1. ) ) * 2.0 + S( -1., -1. ) + S( 1., -1. ) + S( -1., 1. ) + S( 1., 1. );
  o = vec4( mix( textureLod( tBase, vUv, 0.0 ).rgb, s / 16.0, uMix ), 1.0 );
}`;

/* depth of field */
const COC = /* glsl */ `
// uFocus: distance of the sharp plane, depth that is sharp around it, ramp, widest blur (px)
float coc( float z, vec4 F ) { float d = abs( z - F.x ) - F.y; float s = z < F.x ? 0.62 : 1.0; return clamp( d / ( F.z * s ), 0.0, 1.0 ); }
`;
export const DOF_PRE =
  HEAD +
  COC +
  /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tLin; uniform vec4 uFocus;
void main() { float z = textureLod( tLin, vUv, 0.0 ).r; o = vec4( min( textureLod( tSrc, vUv, 0.0 ).rgb, vec3( 40.0 ) ), coc( z, uFocus ) * ( z < uFocus.x ? -1.0 : 1.0 ) ); }`;
export const DOF =
  HEAD +
  /* glsl */ `
uniform sampler2D tSrc; uniform float uMaxR;
void main() {
  vec2 tx = uRes.zw * 2.0; vec4 c0 = textureLod( tSrc, vUv, 0.0 ); float r0 = abs( c0.a ), R = r0, j = ign( gl_FragCoord.xy ) * 6.2831853;
  // something out of focus in front of the sharp plane may spill over this pixel
  for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 0.785398 + j, q = i % 2 == 0 ? 1.0 : 0.55; float ca = - textureLod( tSrc, vUv + vec2( cos( a ), sin( a ) ) * q * uMaxR * tx, 0.0 ).a; if ( ca > q * 0.8 ) R = max( R, ca ); }
  if ( R < 0.03 ) { o = vec4( c0.rgb, r0 ); return; }
  // near and far are gathered apart: the near one covers as much as it fills of the disc, the far one never spills over sharp things
  bool front = c0.a < 0.0; vec4 F = front ? vec4( 0.0 ) : vec4( c0.rgb, 1.0 ), N = front ? vec4( c0.rgb, 1.0 ) : vec4( 0.0 ); float soft = max( 0.10 * R, 0.6 / max( uMaxR, 1.0 ) );
  for ( int i = 0; i < TAPS; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / float( TAPS ) ) * R, a = float( i ) * 2.39996323 + j; vec4 c = textureLod( tSrc, vUv + vec2( cos( a ), sin( a ) ) * r * uMaxR * tx, 0.0 );
    if ( c.a < 0.0 ) N += vec4( c.rgb, 1.0 ) * smoothstep( r - soft, r + soft * 0.2, - c.a );
    else F += vec4( c.rgb, 1.0 ) * smoothstep( r - soft, r + soft * 0.2, front ? 1.0 : min( c.a, max( r0, step( c.a, c0.a ) ) ) );
  }
  float cover = clamp( N.a / float( TAPS ) * 1.12, 0.0, 1.0 ); vec3 far = F.a > 0.0 ? F.rgb / F.a : c0.rgb; if ( F.a <= 0.0 ) cover = 1.0;
  o = vec4( N.a > 0.0 ? mix( far, N.rgb / N.a, cover ) : far, max( front ? r0 : 0.0, cover ) );
}`;

/* everything together, on film */
export const FINAL =
  HEAD +
  COC +
  /* glsl */ `
uniform sampler2D tHdr; uniform sampler2D tBloom; uniform sampler2D tDof; uniform sampler2D tDepth; uniform float uDofOn; uniform vec4 uFocus; uniform float uBloom; uniform vec3 uBloomTint; uniform float uExposure; uniform vec4 uGrade;
uniform vec3 uLift; uniform vec3 uGain; uniform vec3 uShadows; uniform vec3 uHighs; uniform vec4 uVig; uniform vec4 uFade; uniform vec4 uFlash; uniform float uHurt; uniform float uBlue; uniform float uDesat; uniform vec3 uBack; uniform vec4 uWave[ 4 ]; uniform vec4 uBlur; uniform float uAspect;
const mat3 IN = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
const mat3 OUT = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
vec3 film( vec3 c ) { c = IN * c; c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 ); return clamp( OUT * c, 0.0, 1.0 ); }
vec3 srgb( vec3 c ) { return mix( 12.92 * c, 1.055 * pow( max( c, vec3( 1e-6 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec3 grab( vec2 uv ) {
  vec3 c = clamp( textureLod( tHdr, uv, 0.0 ).rgb, 0.0, 400.0 );
  if ( uDofOn > 0.5 ) {
    float z = linZ( textureLod( tDepth, uv, 0.0 ).r ); vec2 h = uRes.zw * 1.1; vec4 d = 0.25 * ( textureLod( tDof, uv + h, 0.0 ) + textureLod( tDof, uv - h, 0.0 ) + textureLod( tDof, uv + vec2( h.x, - h.y ), 0.0 ) + textureLod( tDof, uv + vec2( - h.x, h.y ), 0.0 ) );
    c = mix( c, d.rgb, smoothstep( 0.04, 0.22, max( coc( z, uFocus ), d.a ) ) );
  }
  return c;
}
void main() {
  vec2 uv = vUv;
  float ring = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    if ( uWave[ i ].w <= 0.0 ) continue;
    vec2 d = ( uv - uWave[ i ].xy ) * vec2( uAspect, 1.0 ) * vec2( 1.0, 1.35 ); float l = length( d ), x = ( l - uWave[ i ].z ) / ( 0.035 + uWave[ i ].z * 0.25 );
    float k = exp( - x * x ) * uWave[ i ].w * smoothstep( 0.03, 0.12, uWave[ i ].z ) * smoothstep( 0.0, 0.75, l / max( uWave[ i ].z, 1e-3 ) ); uv -= d / max( l, 1e-4 ) * k * min( 0.028, l * 0.22 ) / vec2( uAspect, 1.35 ); ring += k;
  }
  vec3 c;
  float ca = uVig.y + ring * 0.6;
  vec2 q = uv - 0.5;
  if ( uBlur.z > 0.001 ) {
    // rushing in: radial blur
    vec3 s = vec3( 0.0 ); float w = 0.0; float j = ign( gl_FragCoord.xy );
    for ( int i = 0; i < 12; i ++ ) { float t = ( float( i ) + j ) / 12.0; float k = 1.0 - t * 0.7; s += grab( mix( uv, uBlur.xy, t * uBlur.z ) ) * k; w += k; }
    c = s / w;
  } else if ( ca > 0.01 ) {
    vec2 k = q * dot( q, q ) * ca * 0.05;
    c = vec3( grab( uv - k ).r, grab( uv ).g, grab( uv + k ).b );
  } else c = grab( uv );
  vec3 b = textureLod( tBloom, uv, 0.0 ).rgb;
  c = mix( c, b * uBloomTint, uBloom );
  c *= uExposure;
  c += uFlash.rgb * uFlash.a;
  // lens falloff
  float v = dot( q * vec2( 1.0, 0.86 ), q * vec2( 1.0, 0.86 ) ) * 2.4; c *= mix( 1.0, 1.0 / ( ( 1.0 + v ) * ( 1.0 + v ) ), uVig.x );
  c = film( c * 1.55 );
  // grade on display-linear values
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c *= mix( uShadows, uHighs, smoothstep( 0.02, 0.55, l ) );
  c = c * uGain + uLift * ( 1.0 - c );
  l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  // uDesat: the world loses its colour, the green of the scarf keeps it (S2, sim/favour.js)
  float keep = 0.0, rim = 0.0; if ( uDesat > 0.0 ) { keep = smoothstep( 0.42, 0.20, c.r / max( c.g, 1e-3 ) ) * smoothstep( 0.92, 0.70, c.b / max( c.g, 1e-3 ) ) * smoothstep( 0.02, 0.09, c.g ); if ( uBack.z > 0.0 ) { float x = length( ( vUv - uBack.xy ) * vec2( uAspect, 1.0 ) ) - uBack.z; keep = max( keep, smoothstep( 0.05, -0.05, x ) ); rim = exp( - x * x * 700.0 ) * uDesat * smoothstep( 1.3, 0.15, uBack.z ); } }
  c = max( mix( vec3( l ), c, uGrade.y * ( 1.0 - uDesat * ( 1.0 - keep ) ) ), 0.0 ) + vec3( 0.02, 0.10, 0.055 ) * rim;
  c = srgb( c );
  c = clamp( ( c - uGrade.z ) * uGrade.x + uGrade.z, 0.0, 1.0 );
  // for eyes that take red and gold for the same colour (one man in twelve): whatever is crimson, his marks, his cloth, the squares he covers, turns blue. Red wood is weaker in colour and stays wood, fire is nearer to gold and stays fire
  if ( uBlue > 0.0 ) { float hi = max( c.r, max( c.g, c.b ) ), ch = hi - min( c.g, c.b ), hu = c.r >= hi ? abs( c.g - c.b ) / max( ch, 1e-3 ) : 9.0, t = mix( 0.15, 0.36, smoothstep( 0.12, 0.40, ch ) ); c = mix( c, vec3( mix( min( c.g, c.b ), c.r, 0.20 ), mix( min( c.g, c.b ), c.r, 0.46 ), min( c.r * 1.12 + 0.03, 1.0 ) ), uBlue * smoothstep( t + 0.07, t - 0.07, hu ) * smoothstep( 0.05, 0.12, ch ) ); }
  // pain: the edges close in, red
  if ( uHurt > 0.0 ) { float e = smoothstep( 0.18, 0.72, length( q * vec2( 1.0, 0.9 ) ) ); c = mix( c, mix( vec3( 0.42, 0.03, 0.02 ), vec3( 0.05, 0.12, 0.46 ), uBlue ) * ( 0.35 + l ), e * uHurt ); }
  c = mix( c, uFade.rgb, uFade.a );
  float g = hash( gl_FragCoord.xy + fract( uTime * 7.13 ) * 517.0 ) - 0.5;
  c += g * ( uGrade.w * ( 1.0 - 0.6 * l ) + 1.0 / 255.0 );
  o = vec4( c, 1.0 );
}`;

/* small picture -> big screen: anti-aliasing (tiers without MSAA), sharpening */
/* the pictures of the last moments, each taken a fraction of a pixel aside, laid over one another in full size. Where something moved they are held to what is there now, so nothing drags a ghost.
   A thin thing that flashes up (a spark, a line of light, a splinter) counts at once: it is compared with everything the memory holds around this spot, so a gold line that was always there never flickers */
export const GATHER =
  HEAD +
  UNPACK +
  /* glsl */ `
uniform sampler2D tSrc, tHist, tDepth, tPrev; uniform vec4 uSrc, uOut; uniform vec3 uJit; uniform mat4 uToPrev; uniform highp sampler2D tScene; uniform float uWay;
vec3 Y( vec3 c ) { return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), 0.5 * ( c.r - c.b ), dot( c, vec3( -0.25, 0.5, -0.25 ) ) ); }
vec3 C( vec3 y ) { float t = y.x - y.z; return vec3( t + y.y, y.x + y.z, t - y.y ); }
float hLo = 9.0, hHi = -9.0;
vec3 H( vec2 p ) { vec3 c = textureLod( tHist, p, 0.0 ).rgb; float l = dot( c, vec3( 0.25, 0.5, 0.25 ) ); hLo = min( hLo, l ); hHi = max( hHi, l ); return c; }
vec3 hist( vec2 uv ) {
  vec2 p = uv * uOut.xy, c = floor( p - 0.5 ) + 0.5, f = p - c;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2, a = ( c - 1.0 ) * uOut.zw, b = ( c + w2 / w12 ) * uOut.zw, d = ( c + 2.0 ) * uOut.zw;
  vec3 s = H( vec2( b.x, a.y ) ) * w12.x * w0.y + H( vec2( a.x, b.y ) ) * w0.x * w12.y + H( b ) * w12.x * w12.y + H( vec2( d.x, b.y ) ) * w3.x * w12.y + H( vec2( b.x, d.y ) ) * w12.x * w3.y;
  return max( s / ( w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y ), 0.0 );
}
void main() {
  vec2 q = vUv * uSrc.xy + uJit.xy, c = floor( q ) + 0.5; ivec2 sz = ivec2( uSrc.xy ) - 1; float kw = mix( 0.95, 2.4, smoothstep( 0.72, 1.0, uSrc.x * uOut.z ) );
  vec3 sum = vec3( 0.0 ), wide = vec3( 0.0 ), m1 = vec3( 0.0 ), m2 = vec3( 0.0 ), mn = vec3( 9.0 ), mx = vec3( -9.0 ); float ws = 0.0, wb = 0.0, near = 1.0, best = 0.0; ivec2 np = ivec2( c );
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 k = c + vec2( x, y ); ivec2 p = clamp( ivec2( k ), ivec2( 0 ), sz ); vec3 s = Y( texelFetch( tSrc, p, 0 ).rgb ); vec2 d = k - q; float e = dot( d, d ), w = exp( -2.4 * e ), b = exp( - kw * e );
    sum += s * w; ws += w; wide += s * b; wb += b; best = max( best, w ); m1 += s; m2 += s * s; mn = min( mn, s ); mx = max( mx, s ); float z = texelFetch( tDepth, p, 0 ).r; if ( z < near ) { near = z; np = p; }
  }
  vec3 cur = sum / ws, soft = wide / wb; vec4 P = uToPrev * vec4( vUv * 2.0 - 1.0, near * 2.0 - 1.0, 1.0 ); vec2 h = P.xy / P.w * 0.5 + 0.5;
  highp float gone2 = 1.0;
  if ( uWay > 0.5 ) { highp float m = texelFetch( tScene, np, 0 ).a; if ( m < 0.0 ) { vec2 g = gWay( m, uSrc.xy ), px = vec2( uSrc.x * uSrc.w, 1.0 ) * 1080.0, all = ( h + g - vUv ) * px; float l0 = length( g * px ), l1 = length( all ), l = min( l0, l1 ); if ( l > 13.0 ) gone2 = gPackWay( all / l1 * min( l * smoothstep( 13.0, 30.0, l ), 34.5 ) * gSmears( m ), 0.0 );      // (for the smear: his way over the screen, but never longer than his own: whom the camera follows stays sharp, and so does who walks or runs)
    h += max( abs( g.x ) * uSrc.x * uSrc.w, abs( g.y ) ) > 0.114 ? vec2( 9.0 ) : g; } }      // whoever moves by himself says how far he has come (actors/motion.js). Further than the number goes: no memory at all
  float move = length( ( h - vUv ) * uOut.xy );
  // somebody stood here a moment ago, nearer than what we see now: the memory is of him, not of this
  ivec2 ps = textureSize( tPrev, 0 ), pi = ivec2( floor( h * vec2( ps ) - 0.5 ) ); float was = 0.0; for ( int i = 0; i < 4; i ++ ) was = max( was, texelFetch( tPrev, clamp( pi + ivec2( i & 1, i >> 1 ), ivec2( 0 ), ps - 1 ), 0 ).r ); float hid = step( was, P.w * linZ( near ) * 0.975 );
  float a = 1.0; vec3 old = soft;
  if ( uJit.z < 0.5 && hid < 0.5 && h.x > 0.0 && h.x < 1.0 && h.y > 0.0 && h.y < 1.0 ) {
    old = Y( hist( h ) ); m1 /= 9.0; vec3 sd = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) ), ctr, ext; float g = mix( 1.9, 1.15, smoothstep( 0.05, 1.5, move ) );
    vec3 lo = max( mn - sd * 0.12, m1 - g * sd ), hi = min( mx + sd * 0.12, m1 + g * sd ); ctr = 0.5 * ( lo + hi ); ext = 0.5 * ( hi - lo ) + 0.0015;
    vec3 dv = ( old - ctr ) / ext; float far = max( max( abs( dv.x ), abs( dv.y ) ), abs( dv.z ) ); if ( far > 1.0 ) old = ctr + ( old - ctr ) / far;
    float gone = smoothstep( 1.6, 6.0, far ), flash = smoothstep( 0.24, 0.55, max( cur.x - hHi, hLo - cur.x ) );
    a = mix( 0.035, 0.15, best * best ); a = mix( a, 0.45, 0.6 * gone ); a = mix( a, max( a, 0.22 ), smoothstep( 2.0, 24.0, move ) ); a = max( a, 0.92 * flash );
    cur = mix( cur, soft, smoothstep( 0.10, 0.30, a ) * ( 1.0 - 0.7 * flash ) );      // the more this one picture has to carry alone, the softer it is rebuilt from its coarse pixels
  } else cur = soft;
  vec3 r = C( mix( old, cur, a ) ); if ( ! ( r.x + r.y + r.z < 99.0 ) ) r = C( cur ); o = vec4( max( r, 0.0 ), gone2 );   // a number that isn't one would stay for ever
}`;

// THE BLOW SMEARS (S3): whoever moves by himself, fast, is drawn out along his way, half as long as he goes in one picture (a shutter of 180 degrees). Never the camera, never the floor.
// In the hit stop nobody moves: the swing smears, and the moment of the hit stands razor-sharp. The figures say beforehand whether anybody is fast and where (view.fast, view.box: actors/motion.js):
// if nobody is, none of this happens; if somebody is, only that part of the finished picture is drawn once more. FAST: the longest way in the neighbourhood of every field of 20 x 20 pixels
export const FAST =
  HEAD +
  UNPACK +
  /* glsl */ `
uniform sampler2D tSrc; uniform vec4 uSrc;
void main() { ivec2 a = ivec2( gl_FragCoord.xy ) * 20 - 20, sz = ivec2( uSrc.xy ) - 1; float best = 0.0; vec2 w = vec2( 0.0 );
  for ( int y = 0; y < 12; y ++ ) for ( int x = 0; x < 12; x ++ ) { float m = texelFetch( tSrc, clamp( a + ivec2( x * 5 + ( y * 2 ) % 5, y * 5 + 2 ), ivec2( 0 ), sz ), 0 ).a; if ( m < 0.0 ) { vec2 v = gWay( m, uSrc.xy ) * uSrc.xy; float l = dot( v, v ); if ( l > best ) { best = l; w = v; } } }
  o = vec4( w, 0.0, 1.0 ); }`;
export const SMEAR =
  HEAD +
  UNPACK +
  /* glsl */ `
uniform sampler2D tSrc, tFast, tLin; uniform vec4 uSrc; uniform float uSmear, uGrain;
vec2 way( vec4 q ) { return q.a < 0.0 ? gWay( q.a, uSrc.xy ) * uSrc.xy * uSmear : vec2( 0.0 ); }      // GATHER has said who smears, and how far: a weapon 1.6 % of the height of the picture at most, a body half of that, our hero a quarter
void main() {
  float r = ign( gl_FragCoord.xy ); ivec2 X = ivec2( gl_FragCoord.xy ), sz = ivec2( uSrc.xy ) - 1; vec2 v = texelFetch( tFast, clamp( ( X + ivec2( ( r - 0.5 ) * 12.0 ) ) / 20, ivec2( 0 ), textureSize( tFast, 0 ) - 1 ), 0 ).xy * uSmear; float l = length( v ); if ( l < 0.8 ) discard;
  vec4 me = texelFetch( tSrc, X, 0 ); vec2 mine = way( me ); float lx = length( mine ); if ( lx > 0.5 * l ) { v = mine; l = lx; }
  float z = texture( tLin, vUv ).r, own = 0.0; vec3 sum = me.rgb * me.rgb;
  for ( int i = 0; i < TAPS; i ++ ) { float t = ( float( i ) + 0.5 + ( r - 0.5 ) * 0.9 ) / float( TAPS ) * 2.0 - 1.0; ivec2 Y = clamp( ivec2( gl_FragCoord.xy + v * t ), ivec2( 0 ), sz ); vec4 q = texelFetch( tSrc, Y, 0 ); float d = abs( t ) * l, ly = length( way( q ) );
    bool over = ly >= d * 0.95 && texture( tLin, ( vec2( Y ) + 0.5 ) * uSrc.zw ).r < z * 1.03 + 0.05, his = lx >= d; if ( over || his ) own += 1.0; vec3 k = over || his ? q.rgb : me.rgb; sum += k * k; }      // he passes over this point, or this point is his and he uncovers what lies behind
  if ( own < 0.5 ) discard; vec3 c = sqrt( sum / float( TAPS + 1 ) ); c += ( ign( gl_FragCoord.xy + fract( uTime * 7.13 ) * 61.0 ) - 0.5 ) * uGrain; o = vec4( c, 1.0 );
}`;

export const PRESENT =
  HEAD +
  /* glsl */ `
uniform sampler2D tSrc; uniform vec4 uSrc; uniform float uSharp, uGrain;
float L( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
vec3 T( vec2 p ) { return textureLod( tSrc, p, 0.0 ).rgb; }
// Catmull-Rom in 5 fetches: sharper than bilinear when the internal picture is smaller
vec3 cubic( vec2 uv ) {
  vec2 p = uv * uSrc.xy, c = floor( p - 0.5 ) + 0.5, f = p - c;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2, a = ( c - 1.0 ) * uSrc.zw, b = ( c + w2 / w12 ) * uSrc.zw, d = ( c + 2.0 ) * uSrc.zw;
  vec3 s = T( vec2( b.x, a.y ) ) * w12.x * w0.y + T( vec2( a.x, b.y ) ) * w0.x * w12.y + T( b ) * w12.x * w12.y + T( vec2( d.x, b.y ) ) * w3.x * w12.y + T( vec2( b.x, d.y ) ) * w12.x * w3.y;
  float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max( s / w, 0.0 );
}
void main() {
  vec2 t = uSrc.zw; vec2 uv = vUv;
  #ifdef FXAA
    vec3 m = T( uv ); float lm = L( m ), nw = L( T( uv + t * vec2( -1., -1. ) ) ), ne = L( T( uv + t * vec2( 1., -1. ) ) ), sw = L( T( uv + t * vec2( -1., 1. ) ) ), se = L( T( uv + t * vec2( 1., 1. ) ) );
    float mn = min( lm, min( min( nw, ne ), min( sw, se ) ) ), mx = max( lm, max( max( nw, ne ), max( sw, se ) ) );
    vec3 c;
    if ( mx - mn < max( 0.04, mx * 0.1 ) ) c = cubic( uv );
    else {
      vec2 d = vec2( - ( ( nw + ne ) - ( sw + se ) ), ( nw + sw ) - ( ne + se ) ); float r = max( ( nw + ne + sw + se ) * 0.03125, 0.0078125 );
      d = clamp( d / ( min( abs( d.x ), abs( d.y ) ) + r ), -8.0, 8.0 ) * t;
      vec3 a = 0.5 * ( T( uv + d * ( 1.0 / 3.0 - 0.5 ) ) + T( uv + d * ( 2.0 / 3.0 - 0.5 ) ) ), b = a * 0.5 + 0.25 * ( T( uv - d * 0.5 ) + T( uv + d * 0.5 ) );
      float lb = L( b ); c = ( lb < mn || lb > mx ) ? a : b;
    }
  #else
    vec3 c = cubic( uv );
  #endif
  // contrast-adaptive sharpening
  vec3 n = T( uv + vec2( 0., t.y ) ), s = T( uv - vec2( 0., t.y ) ), e = T( uv + vec2( t.x, 0. ) ), w = T( uv - vec2( t.x, 0. ) );
  vec3 lo = min( c, min( min( n, s ), min( e, w ) ) ), hi = max( c, max( max( n, s ), max( e, w ) ) );
  vec3 k = sqrt( clamp( min( lo, 1.0 - hi ) / max( hi, vec3( 1e-3 ) ), 0.0, 1.0 ) ) * ( -1.0 / mix( 8.0, 5.0, uSharp ) ) * step( 0.001, uSharp );
  c = clamp( ( c + ( n + s + e + w ) * k ) / ( 1.0 + 4.0 * k ), 0.0, 1.0 );
  #ifdef GRAIN
    c += ( ign( gl_FragCoord.xy + fract( uTime * 7.13 ) * 61.0 ) - 0.5 ) * uGrain;
  #endif
  o = vec4( c, 1.0 );
}`;
