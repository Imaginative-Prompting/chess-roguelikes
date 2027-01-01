// Textures are painted by shaders once, at load. Every set tiles seamlessly and has two maps:
//   a: colour (sRGB) + roughness      b: normal xy, height, extra mask (gold, metal, wetness: depends on the set)
import * as THREE from 'three';

const LIB = /* glsl */ `
precision highp float; precision highp int; in vec2 vUv;
#define PI 3.14159265359
uint h1( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v.x ^ v.y ^ v.z; }
float H( ivec2 p, int s ) { return float( h1( uvec3( ivec3( p, s ) + 4096 ) ) ) / 4294967295.0; }
vec2 H2( ivec2 p, int s ) { return vec2( H( p, s ), H( p, s + 57 ) ); }
ivec2 W( ivec2 p, ivec2 n ) { return ( ( p % n ) + n ) % n; }
// gradient noise that repeats after per cells, -1..1
float gn( vec2 p, ivec2 per, int s ) {
  ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  float a[ 4 ];
  for ( int k = 0; k < 4; k ++ ) { ivec2 o = ivec2( k & 1, k >> 1 ); float t = H( W( i + o, per ), s ) * 6.2831853; a[ k ] = dot( vec2( cos( t ), sin( t ) ), f - vec2( o ) ); }
  return 1.55 * mix( mix( a[ 0 ], a[ 1 ], u.x ), mix( a[ 2 ], a[ 3 ], u.x ), u.y );
}
float fbm( vec2 p, ivec2 per, int oct, int s ) { float a = 0.5, r = 0.0; for ( int i = 0; i < oct; i ++ ) { r += a * gn( p, per, s + i * 17 ); p *= 2.0; per *= 2; a *= 0.5; } return r; }
float ridge( vec2 p, ivec2 per, int oct, int s ) { float a = 0.5, r = 0.0, w = 1.0; for ( int i = 0; i < oct; i ++ ) { float n = 1.0 - abs( gn( p, per, s + i * 17 ) ); n *= n; r += a * n * w; w = clamp( n * 1.4, 0.0, 1.0 ); p *= 2.0; per *= 2; a *= 0.5; } return r; }
// distance to the nearest and second nearest point, and the id of the cell
vec3 wor( vec2 p, ivec2 per, int s, float jit ) {
  ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); float a = 9.0, b = 9.0, id = 0.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { ivec2 o = ivec2( x, y ), q = W( i + o, per ); vec2 r = vec2( o ) + 0.5 + ( H2( q, s ) - 0.5 ) * jit - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; id = H( q, s + 99 ); } else if ( d < b ) b = d; }
  return vec3( sqrt( a ), sqrt( b ), id );
}
vec3 lin( float r, float g, float b ) { return pow( vec3( r, g, b ) / 255.0, vec3( 2.2 ) ); }
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
`;

/** each body writes: col (linear), rough, hgt (0..1), ext */
const SETS = {
  // warm white marble, soft grey clouds, honey and grey veins
  marbleLight: {
    size: 2048,
    bump: 0.9,
    body: /* glsl */ `
    vec2 p = uv * 4.0; ivec2 P = ivec2( 4 );
    vec2 q = vec2( fbm( p, P, 5, 1 ), fbm( p + 3.7, P, 5, 2 ) );
    vec2 r = vec2( fbm( p + q * 1.5, P, 5, 3 ), fbm( p + q * 1.5 + 9.1, P, 5, 4 ) );
    float cloud = sat( 0.5 + 0.9 * fbm( p + r * 1.7, P, 6, 5 ) );
    float v1 = abs( gn( uv * 3.0 + r * 0.9 + q * 0.4, ivec2( 3 ), 7 ) ), v2 = abs( gn( uv * 7.0 + r * 1.4, ivec2( 7 ), 8 ) ), v3 = abs( gn( uv * 17.0 + r * 1.7, ivec2( 17 ), 9 ) );
    float wob = 0.55 + 0.45 * fbm( uv * 6.0, ivec2( 6 ), 3, 12 );
    float vein = pow( sat( 1.0 - v1 * 11.0 ), 2.0 ) * wob + 0.5 * pow( sat( 1.0 - v2 * 15.0 ), 2.0 ) * wob, thin = pow( sat( 1.0 - v3 * 22.0 ), 2.0 ) * wob * wob;
    float halo = pow( sat( 1.0 - v1 * 3.2 ), 2.0 );
    float honey = sat( 0.5 + 1.3 * fbm( uv * 2.0 + 4.0, ivec2( 2 ), 4, 21 ) );
    col = mix( lin( 240., 234., 221. ), lin( 213., 204., 187. ), cloud * 0.8 );
    col = mix( col, lin( 196., 184., 164. ), halo * 0.45 * honey );
    col = mix( col, mix( lin( 104., 100., 98. ), lin( 158., 118., 70. ), honey * honey ), sat( vein * 0.75 + thin * 0.35 ) );
    float grit = gn( uv * 220.0, ivec2( 220 ), 31 ) * 0.5 + 0.5; col *= 0.97 + 0.05 * grit;
    rough = 0.16 + 0.10 * cloud + 0.12 * sat( vein ) + 0.05 * fbm( uv * 24.0, ivec2( 24 ), 4, 40 );
    hgt = 0.6 - 0.22 * sat( vein ) - 0.10 * thin + 0.02 * grit; ext = sat( vein * honey );
  `,
  },
  // deep green-black marble with white lightning and gold in the cracks
  marbleDark: {
    size: 2048,
    bump: 0.9,
    body: /* glsl */ `
    vec2 p = uv * 3.0; ivec2 P = ivec2( 3 );
    vec2 q = vec2( fbm( p + 1.3, P, 5, 51 ), fbm( p + 5.7, P, 5, 52 ) );
    vec2 r = vec2( fbm( p + q * 1.6, P, 5, 53 ), fbm( p + q * 1.6 + 2.1, P, 5, 54 ) );
    float cloud = sat( 0.5 + 0.95 * fbm( p + r * 1.6, P, 6, 55 ) );
    vec3 w = wor( uv * 3.0 + r * 0.9, ivec2( 3 ), 60, 1.0 ); float crack = pow( sat( 1.0 - ( w.y - w.x ) * 13.0 ), 2.0 );
    float v1 = pow( sat( 1.0 - abs( gn( uv * 3.0 + r * 1.0, ivec2( 3 ), 57 ) ) * 17.0 ), 2.0 ), v2 = pow( sat( 1.0 - abs( gn( uv * 7.0 + r * 1.5, ivec2( 7 ), 58 ) ) * 20.0 ), 2.0 ), v3 = pow( sat( 1.0 - abs( gn( uv * 19.0 + q * 2.0, ivec2( 19 ), 59 ) ) * 26.0 ), 2.0 );
    float m = sat( 0.42 + 1.3 * fbm( uv * 2.0 + 7.0, ivec2( 2 ), 4, 61 ) ), m2 = sat( 0.5 + 1.5 * fbm( uv * 5.0 + 1.0, ivec2( 5 ), 4, 63 ) );
    col = mix( lin( 11., 20., 17. ), lin( 27., 52., 42. ), cloud * cloud );
    col = mix( col, lin( 52., 84., 68. ), pow( cloud, 4.0 ) * 0.5 );
    float halo = pow( sat( 1.0 - abs( gn( uv * 3.0 + r * 1.0, ivec2( 3 ), 57 ) ) * 4.0 ), 2.0 ); col = mix( col, lin( 58., 92., 76. ), halo * 0.35 * m );
    float white = sat( v1 * 0.95 * m * ( 0.4 + 0.6 * m2 ) + v2 * 0.42 * m2 * m + v3 * 0.14 * m2 );
    col = mix( col, lin( 188., 198., 180. ), white * 0.7 );
    float gold = sat( crack * smoothstep( 0.52, 0.8, m ) * smoothstep( 0.35, 0.7, m2 ) );
    col = mix( col, lin( 204., 152., 66. ), gold * 0.9 );
    float grit = gn( uv * 220.0, ivec2( 220 ), 71 ) * 0.5 + 0.5; col *= 0.95 + 0.1 * grit;
    rough = 0.12 + 0.06 * cloud + 0.10 * white + 0.05 * fbm( uv * 24.0, ivec2( 24 ), 4, 70 );
    hgt = 0.6 - 0.14 * white - 0.12 * gold + 0.02 * grit; ext = gold;
  `,
  },
  // walnut: long boards, open pores, satin lacquer. grain runs along u
  walnut: {
    size: 2048,
    bump: 1.0,
    body: /* glsl */ `
    vec2 g = vec2( uv.x * 2.0, uv.y * 10.0 );
    float w1 = fbm( vec2( uv.x * 2.0, uv.y * 4.0 ), ivec2( 2, 4 ), 4, 101 );
    float rings = uv.y * 14.0 + w1 * 3.4 + 0.35 * gn( uv * vec2( 6.0, 40.0 ), ivec2( 6, 40 ), 103 );
    float ring = 0.5 + 0.5 * sin( rings * 6.2831853 ); ring = pow( ring, 1.6 );
    float fig = fbm( vec2( uv.x * 9.0, uv.y * 3.0 ), ivec2( 9, 3 ), 3, 104 );
    float fib = fbm( vec2( uv.x * 12.0, uv.y * 260.0 ), ivec2( 12, 260 ), 3, 105 ) * 0.5 + 0.5;
    float pore = smoothstep( 0.66, 0.9, gn( vec2( uv.x * 26.0, uv.y * 420.0 ), ivec2( 26, 420 ), 106 ) * 0.5 + 0.5 + ring * 0.12 );
    col = mix( lin( 58., 34., 20. ), lin( 118., 74., 44. ), sat( ring * 0.65 + fib * 0.35 + fig * 0.35 ) );
    col = mix( col, lin( 146., 92., 52. ), sat( w1 * 0.7 ) * 0.5 );
    col *= 1.0 - 0.62 * pore;
    rough = 0.30 + 0.14 * fib + 0.25 * pore; hgt = 0.62 + 0.05 * fib - 0.3 * pore - 0.05 * ring; ext = pore;
  `,
  },
  // straight-grown oak: long fibres along u, open pores in rows. Floors, furniture
  oak: {
    size: 1024,
    bump: 0.9,
    body: /* glsl */ `
    float w1 = fbm( vec2( uv.x, uv.y * 3.0 ), ivec2( 1, 3 ), 3, 1401 );
    float rings = uv.y * 19.0 + w1 * 1.5 + 0.10 * gn( uv * vec2( 4.0, 44.0 ), ivec2( 4, 44 ), 1403 );
    float ring = 0.5 + 0.5 * sin( rings * 6.2831853 ); ring = pow( ring, 2.0 );
    float fib = fbm( vec2( uv.x * 5.0, uv.y * 210.0 ), ivec2( 5, 210 ), 3, 1405 ) * 0.5 + 0.5, fig = fbm( vec2( uv.x * 2.0, uv.y * 9.0 ), ivec2( 2, 9 ), 3, 1404 );
    float pore = smoothstep( 0.60, 0.88, gn( vec2( uv.x * 13.0, uv.y * 320.0 ), ivec2( 13, 320 ), 1406 ) * 0.5 + 0.5 + ring * 0.20 - 0.06 );
    col = mix( lin( 60., 36., 21. ), lin( 118., 76., 45. ), sat( 0.12 + ring * 0.34 + fib * 0.52 + fig * 0.42 ) ); col = mix( col, lin( 140., 92., 54. ), sat( w1 * 0.6 ) * 0.4 );
    col *= 1.0 - 0.45 * pore;
    rough = 0.32 + 0.12 * fib + 0.22 * pore; hgt = 0.62 + 0.05 * fib - 0.26 * pore - 0.04 * ring; ext = pore;
  `,
  },
  // old brass: brushed along u, tarnish in the hollows
  brass: {
    size: 1024,
    bump: 0.6,
    body: /* glsl */ `
    float br = fbm( vec2( uv.x * 4.0, uv.y * 190.0 ), ivec2( 4, 190 ), 3, 201 ) * 0.5 + 0.5, br2 = gn( vec2( uv.x * 14.0, uv.y * 380.0 ), ivec2( 14, 380 ), 203 ) * 0.5 + 0.5;
    float tar = sat( 0.5 + 1.2 * fbm( uv * 5.0, ivec2( 5 ), 6, 204 ) ), sp = smoothstep( 0.62, 0.85, fbm( uv * 34.0, ivec2( 34 ), 4, 205 ) * 0.5 + 0.5 );
    float scr = 0.0; for ( int i = 0; i < 3; i ++ ) { vec2 k = uv * mat2( float( 3 + i ), float( i * 2 - 3 ), float( 1 - i ), float( 4 + i ) ); scr = max( scr, pow( sat( 1.0 - abs( gn( k * vec2( 2.0, 30.0 ), ivec2( 512 ), 210 + i ) ) * 60.0 ), 2.0 ) * step( 0.2, gn( k * 3.0, ivec2( 512 ), 220 + i ) ) ); }
    col = mix( lin( 228., 178., 92. ), lin( 176., 122., 54. ), tar * 0.8 ); col = mix( col, lin( 92., 70., 42. ), sp * 0.7 ); col = mix( col, lin( 250., 214., 140. ), scr * 0.4 );
    rough = 0.24 + 0.16 * br * 0.8 + 0.22 * tar * 0.6 + 0.3 * sp; hgt = 0.5 + 0.10 * br + 0.05 * br2 - 0.18 * sp - 0.12 * scr; ext = sp;
  `,
  },
  // cut stone blocks, running bond, worn edges and mortar. 1 tile = 4 courses
  blocks: {
    size: 2048,
    bump: 2.2,
    body: /* glsl */ `
    // a tile is 6 m: four pairs of courses, a high one and a low one. Joints as thin as masons make them, edges worn round
    vec2 w = vec2( fbm( uv * 9.0, ivec2( 9 ), 4, 301 ), fbm( uv * 9.0 + 3.0, ivec2( 9 ), 4, 302 ) ); vec2 p = uv + w * 0.0022; float pr = p.y * 4.0, pi = floor( pr ), t = pr - pi, lo2 = step( 0.56, t ), hh = lo2 > 0.5 ? 0.66 : 0.84, fy = lo2 > 0.5 ? ( t - 0.56 ) / 0.44 : t / 0.56; int row = int( mod( pi, 4.0 ) ) * 2 + int( lo2 );
    float n = 4.0, x = p.x * n + H( ivec2( 3, row ), 303 ) * 0.9 + float( row & 1 ) * 0.5; ivec2 id = ivec2( int( mod( floor( x ), n ) ), row ); float fx = fract( x ), k = H( id, 305 ), sx = 0.36 + 0.28 * H( id, 306 ), bw = 1.5, sid = 0.0; if ( k > 0.52 ) { if ( fx < sx ) { fx /= sx; bw *= sx; } else { fx = ( fx - sx ) / ( 1.0 - sx ); bw *= 1.0 - sx; sid = 1.0; } }
    ivec2 bid = id + ivec2( int( sid ) * 11, 0 ); vec2 q = vec2( fx * bw, fy * hh ), e2 = min( q, vec2( bw, hh ) - q ); float chip = fbm( uv * 40.0, ivec2( 40 ), 4, 307 ) * 0.5 + 0.5, big = smoothstep( 0.60, 0.80, fbm( uv * 15.0, ivec2( 15 ), 3, 317 ) * 0.5 + 0.5 );
    vec2 rc = max( 0.055 - e2, 0.0 ); float ed = min( min( e2.x, e2.y ), 0.055 - length( rc ) + step( rc.x * rc.y, 0.0 ) * 9.0 ) - 0.010 - 0.012 * chip - 0.034 * big * smoothstep( 0.12, 0.0, min( e2.x, e2.y ) ) * H( bid, 318 );
    float body = smoothstep( -0.004, 0.006, ed ), arris = smoothstep( 0.0, 0.055, ed ), deep = smoothstep( -0.016, -0.004, ed );
    float tone = H( bid, 308 ), hu = H( bid, 319 ); vec2 bo = vec2( H( bid, 320 ), H( bid, 321 ) );
    float r1 = fbm( uv * 14.0 + floor( bo * 14.0 ), ivec2( 14 ), 6, 309 ) * 0.5 + 0.5, r2 = fbm( uv * 80.0, ivec2( 80 ), 4, 310 ) * 0.5 + 0.5, bed = fbm( vec2( uv.x * 9.0, uv.y * 64.0 + tone * 5.0 ), ivec2( 9, 64 ), 4, 322 ) * 0.5 + 0.5; float pit = smoothstep( 0.70, 0.86, fbm( uv * 52.0, ivec2( 52 ), 3, 311 ) * 0.5 + 0.5 ) * step( 0.35, hu );
    float tool = 0.5 + 0.5 * sin( ( uv.x * 1.0 + uv.y * ( hu > 0.5 ? 1.0 : -1.0 ) ) * 6.2831853 * 128.0 + r1 * 5.0 ); float dressed = step( 0.6, tone ) * smoothstep( 0.035, 0.05, min( e2.x, e2.y ) );
    vec3 wo = wor( uv * 6.0 + w * 0.10, ivec2( 6 ), 312, 1.0 ); float crack = pow( sat( 1.0 - ( wo.y - wo.x ) * 38.0 ), 2.0 ) * step( 0.86, H( bid, 313 ) );
    col = mix( lin( 138., 129., 113. ), lin( 176., 164., 142. ), sat( r1 * 0.6 + tone * 0.6 ) ); col = mix( col, lin( 150., 146., 140. ), step( 0.72, hu ) * 0.55 ); col = mix( col, lin( 158., 134., 104. ), step( hu, 0.16 ) * 0.6 ); col *= 0.90 + 0.16 * r2; col *= 0.94 + 0.10 * bed; col *= 1.0 - 0.30 * pit; col *= 1.0 - 0.5 * crack; col *= 0.90 + 0.10 * arris;
    vec3 mortar = lin( 122., 113., 98. ) * ( 0.70 + 0.35 * r2 ); col = mix( mix( lin( 58., 52., 45. ), mortar, 1.0 - deep * 0.55 ), col, body ); col *= 1.0 - 0.28 * ( 1.0 - body ) ;
    rough = 0.80 + 0.12 * r2 - 0.10 * tone; hgt = 0.36 + body * ( 0.16 + 0.12 * arris + 0.10 * r1 + 0.035 * r2 + 0.03 * bed + ( tone - 0.5 ) * 0.07 ) + dressed * tool * 0.022 * body - 0.10 * pit * body - 0.22 * crack * body - 0.05 * deep * ( 1.0 - body ); ext = body;
  `,
  },
  // broken natural stone: rubble, cliffs, foundations
  rock: {
    size: 1024,
    bump: 3.2,
    body: /* glsl */ `
    vec2 w = vec2( fbm( uv * 4.0, ivec2( 4 ), 5, 401 ), fbm( uv * 4.0 + 5.0, ivec2( 4 ), 5, 402 ) );
    vec3 a = wor( uv * 4.0 + w * 0.7, ivec2( 4 ), 403, 1.0 ), b = wor( uv * 11.0 + w * 1.6, ivec2( 11 ), 404, 1.0 );
    float fac = a.x * 0.8 + b.x * 0.3, r = ridge( uv * 5.0 + w, ivec2( 5 ), 6, 405 ), n = fbm( uv * 40.0, ivec2( 40 ), 4, 406 ) * 0.5 + 0.5;
    col = mix( lin( 84., 80., 74. ), lin( 142., 134., 120. ), sat( 1.0 - fac * 0.9 + 0.3 * r ) ); col *= 0.8 + 0.4 * n; col = mix( col, lin( 118., 98., 74. ), sat( w.x ) * 0.5 );
    rough = 0.84 + 0.1 * n; hgt = sat( 0.95 - fac * 0.75 + 0.22 * r + 0.05 * n ); ext = n;
  `,
  },
  // fine plaster / worn floor stone, used as an overlay and for smooth carved stone
  carved: {
    size: 1024,
    bump: 1.4,
    body: /* glsl */ `
    float a = fbm( uv * 6.0, ivec2( 6 ), 6, 451 ) * 0.5 + 0.5, b = fbm( uv * 52.0, ivec2( 52 ), 4, 452 ) * 0.5 + 0.5, pit = smoothstep( 0.7, 0.88, fbm( uv * 38.0, ivec2( 38 ), 3, 453 ) * 0.5 + 0.5 );
    float v = pow( sat( 1.0 - abs( gn( uv * 5.0 + a * 1.4, ivec2( 5 ), 454 ) ) * 9.0 ), 2.0 ), tool = gn( vec2( uv.x * 90.0 + a * 3.0, uv.y * 9.0 ), ivec2( 90, 9 ), 455 ) * 0.5 + 0.5;
    col = mix( lin( 150., 140., 122. ), lin( 196., 184., 160. ), a ); col *= 0.9 + 0.16 * b; col = mix( col, lin( 120., 106., 84. ), v * 0.4 ); col *= 1.0 - 0.4 * pit;
    rough = 0.62 + 0.2 * b - 0.12 * a; hgt = 0.6 + 0.12 * a + 0.05 * b + 0.05 * tool - 0.3 * pit - 0.05 * v; ext = a;
  `,
  },
  // ash, dust, soot and small gravel lying on things
  ash: {
    size: 1024,
    bump: 2.0,
    body: /* glsl */ `
    float a = fbm( uv * 5.0, ivec2( 5 ), 6, 501 ) * 0.5 + 0.5, b = fbm( uv * 70.0, ivec2( 70 ), 3, 502 ) * 0.5 + 0.5; vec3 g = wor( uv * 46.0, ivec2( 46 ), 503, 1.0 ), G = wor( uv * 17.0, ivec2( 17 ), 504, 1.0 );
    float peb = smoothstep( 0.32, 0.12, g.x ) * step( 0.7, g.z ), Peb = smoothstep( 0.34, 0.16, G.x ) * step( 0.86, G.z );
    col = mix( lin( 46., 43., 40. ), lin( 96., 91., 84. ), a ); col *= 0.75 + 0.5 * b; col = mix( col, lin( 120., 110., 96. ) * ( 0.5 + g.z * 0.6 ), max( peb, Peb ) * 0.8 );
    rough = 0.92 - 0.1 * max( peb, Peb ); hgt = 0.35 + 0.25 * a + 0.08 * b + 0.18 * peb + 0.34 * Peb; ext = sat( a * 1.3 - 0.2 );
  `,
  },
  // how a floor grows old. colour = (cracks, chips, stains), roughness = where water would stand, height = plates that have shifted
  wear: {
    size: 2048,
    bump: 2.2,
    body: /* glsl */ `
    vec2 w = vec2( fbm( uv * 6.0, ivec2( 6 ), 5, 701 ), fbm( uv * 6.0 + 4.0, ivec2( 6 ), 5, 702 ) );
    vec3 a = wor( uv * 5.0 + w * 0.8, ivec2( 5 ), 703, 1.0 ), b = wor( uv * 13.0 + w * 1.3, ivec2( 13 ), 704, 1.0 ), c = wor( uv * 34.0 + w * 2.0, ivec2( 34 ), 705, 1.0 );
    float A = a.y - a.x, B = b.y - b.x, C = c.y - c.x; float reg = fbm( uv * 3.0, ivec2( 3 ), 4, 706 ) * 0.5 + 0.5, reg2 = fbm( uv * 5.0 + 2.0, ivec2( 5 ), 4, 707 ) * 0.5 + 0.5;
    float k1 = pow( sat( 1.0 - A * 42.0 ), 1.5 ), k2 = pow( sat( 1.0 - B * 30.0 ), 1.5 ) * smoothstep( 0.48, 0.62, reg ), k3 = pow( sat( 1.0 - C * 22.0 ), 1.5 ) * smoothstep( 0.60, 0.74, reg );
    float crack = max( k1 * smoothstep( 0.30, 0.5, reg2 ), max( k2, k3 * 0.8 ) );
    float chip = smoothstep( 0.62, 0.70, fbm( uv * 30.0, ivec2( 30 ), 4, 708 ) * 0.5 + 0.5 + 0.22 * sat( 1.0 - A * 9.0 ) + 0.10 * k2 );
    float stain = sat( 0.5 + 1.3 * fbm( uv * 4.0 + w, ivec2( 4 ), 6, 709 ) );
    float water = sat( 0.5 + 1.15 * fbm( uv * 3.0 + 1.7, ivec2( 3 ), 5, 710 ) );
    col = vec3( crack, chip, stain ); rough = water; float tilt = a.z * 0.5 + 0.12 * b.z * smoothstep( 0.48, 0.62, reg );
    hgt = 0.55 + ( tilt - 0.3 ) * 0.22 - crack * 0.36 - chip * 0.16; ext = reg;
  `,
  },
  // hammered dark iron
  iron: {
    size: 1024,
    bump: 1.6,
    body: /* glsl */ `
    vec3 w = wor( uv * 15.0, ivec2( 15 ), 551, 0.9 ); float a = fbm( uv * 7.0, ivec2( 7 ), 5, 552 ) * 0.5 + 0.5, b = fbm( uv * 60.0, ivec2( 60 ), 3, 553 ) * 0.5 + 0.5; float rust = smoothstep( 0.56, 0.78, a + b * 0.12 );
    col = mix( lin( 66., 64., 64. ), lin( 104., 100., 96. ), w.x ); col = mix( col, lin( 92., 50., 28. ), rust * 0.65 ); rough = 0.42 + 0.16 * b + 0.32 * rust; hgt = 0.35 + 0.35 * w.x * w.x + 0.05 * b; ext = rust;
  `,
  },
  // rough timber: beams, crates. grain along u
  timber: {
    size: 1024,
    bump: 2.0,
    body: /* glsl */ `
    float w = fbm( vec2( uv.x * 2.0, uv.y * 5.0 ), ivec2( 2, 5 ), 4, 601 ), f = fbm( vec2( uv.x * 6.0, uv.y * 110.0 ), ivec2( 6, 110 ), 4, 602 ) * 0.5 + 0.5; float r = 0.5 + 0.5 * sin( ( uv.y * 9.0 + w * 2.6 ) * 6.2831853 );
    float cr = pow( sat( 1.0 - abs( gn( vec2( uv.x * 3.0, uv.y * 38.0 ), ivec2( 3, 38 ), 603 ) ) * 12.0 ), 3.0 ) * step( 0.0, gn( vec2( uv.x * 5.0, uv.y * 12.0 ), ivec2( 5, 12 ), 604 ) );
    col = mix( lin( 74., 52., 34. ), lin( 134., 100., 66. ), sat( f * 0.7 + r * 0.35 ) ); col *= 1.0 - 0.75 * cr; rough = 0.72 + 0.18 * f; hgt = 0.6 + 0.16 * f - 0.08 * r - 0.5 * cr; ext = f;
  `,
  },
  // felt and heavy cloth: neutral, tinted by the material
  cloth: {
    size: 1024,
    bump: 1.4,
    body: /* glsl */ `
    vec2 g = uv * 128.0; float wx = 0.5 + 0.5 * sin( g.x * 6.2831853 ), wy = 0.5 + 0.5 * sin( g.y * 6.2831853 ); float ck = mod( floor( g.x ) + floor( g.y ), 2.0 ); float wv = mix( wx, wy, ck );
    float a = fbm( uv * 6.0, ivec2( 6 ), 5, 651 ) * 0.5 + 0.5, b = fbm( uv * 90.0, ivec2( 90 ), 3, 652 ) * 0.5 + 0.5; col = vec3( 0.55 + 0.25 * b + 0.12 * a ) * ( 0.7 + 0.3 * wv ); rough = 0.93; hgt = 0.4 + 0.3 * wv + 0.2 * b; ext = a;
  `,
  },
  // round street stones, dirt and moss between them. 1 tile = 12 stones
  cobble: {
    size: 1024,
    bump: 3.0,
    body: /* glsl */ `
    vec2 w = vec2( fbm( uv * 8.0, ivec2( 8 ), 4, 801 ), fbm( uv * 8.0 + 3.0, ivec2( 8 ), 4, 802 ) ) * 0.22; vec3 a = wor( uv * 12.0 + w, ivec2( 12 ), 803, 0.70 ); float gap = a.y - a.x, st = smoothstep( 0.05, 0.22, gap ), dome = sqrt( sat( 1.0 - a.x * a.x * 1.7 ) );
    float n = fbm( uv * 40.0, ivec2( 40 ), 4, 804 ) * 0.5 + 0.5, n2 = fbm( uv * 120.0, ivec2( 120 ), 3, 805 ) * 0.5 + 0.5; vec3 c = mix( lin( 88., 88., 90. ), lin( 150., 141., 126. ), a.z ); c = mix( c, lin( 122., 92., 74. ), step( 0.84, a.z ) * 0.6 ); c *= 0.78 + 0.38 * n;
    col = mix( mix( lin( 38., 32., 25. ), lin( 72., 60., 45. ), n ), c, st ); float ms = smoothstep( 0.52, 0.72, fbm( uv * 4.0, ivec2( 4 ), 5, 806 ) * 0.5 + 0.5 + 0.22 * ( 1.0 - st ) ); col = mix( col, lin( 58., 70., 32. ) * ( 0.6 + 0.8 * n2 ), ms * ( 0.75 - 0.55 * st ) );
    rough = mix( 0.95, 0.58 + 0.22 * n, st ); hgt = mix( 0.16 + 0.08 * n2, 0.36 + 0.48 * dome + 0.06 * n + 0.03 * n2, st ); ext = st;
  `,
  },
  // smooth wall plaster: trowel, hairlines, damp. ext = where it falls off first
  plaster: {
    size: 1024,
    bump: 0.9,
    body: /* glsl */ `
    float a = fbm( uv * 3.0, ivec2( 3 ), 6, 851 ) * 0.5 + 0.5, b = fbm( uv * vec2( 9.0, 14.0 ), ivec2( 9, 14 ), 4, 852 ) * 0.5 + 0.5, c = fbm( uv * 90.0, ivec2( 90 ), 3, 853 ) * 0.5 + 0.5; float tr = abs( gn( vec2( uv.x * 5.0 + b * 0.8, uv.y * 13.0 + a * 1.2 ), ivec2( 5, 13 ), 854 ) );
    vec2 w = vec2( fbm( uv * 5.0, ivec2( 5 ), 4, 855 ), fbm( uv * 5.0 + 2.0, ivec2( 5 ), 4, 856 ) ); vec3 v = wor( uv * 4.0 + w * 0.9, ivec2( 4 ), 857, 1.0 ); float hair = pow( sat( 1.0 - ( v.y - v.x ) * 46.0 ), 2.0 ) * smoothstep( 0.45, 0.65, a );
    col = mix( lin( 206., 198., 182. ), lin( 232., 226., 212. ), b ); col *= 0.90 + 0.12 * c; col = mix( col, lin( 168., 150., 120. ), smoothstep( 0.55, 0.9, a ) * 0.35 ); col *= 1.0 - 0.45 * hair;
    rough = 0.78 + 0.1 * c; hgt = 0.6 + 0.10 * smoothstep( 0.0, 0.25, tr ) + 0.05 * c + 0.12 * b - 0.35 * hair; ext = sat( 0.5 + 1.4 * fbm( uv * 4.0 + w * 0.6, ivec2( 4 ), 6, 858 ) );
  `,
  },
  // a lawn from above, blade by blade. 1 tile = 2 m
  grass: {
    size: 1024,
    bump: 1.6,
    body: /* glsl */ `
    float best = -1.0, sh = 0.3, hu = 0.5; float lo = fbm( uv * 3.0, ivec2( 3 ), 4, 901 ) * 0.5 + 0.5;
    for ( int L = 0; L < 5; L ++ ) { int per = 38 + L * 5; vec2 p = uv * float( per ); ivec2 i = ivec2( floor( p ) ); vec2 fr = fract( p ); int S = 910 + L * 20;
      for ( int y = -2; y <= 2; y ++ ) for ( int x = -2; x <= 2; x ++ ) { ivec2 o = ivec2( x, y ), q = W( i + o, ivec2( per ) ); vec2 v = fr - vec2( o ) - H2( q, S ); float an = H( q, S + 3 ) * 6.2831853, len = 1.0 + 1.1 * H( q, S + 4 ); vec2 d = vec2( cos( an ), sin( an ) ); float t = clamp( dot( v, d ) / len, 0.0, 1.0 ); vec2 c = d * len * t + vec2( - d.y, d.x ) * ( H( q, S + 5 ) - 0.5 ) * 0.7 * t * t; float wd = 0.13 * ( 1.0 - 0.85 * t ), dd = length( v - c );
        if ( dd < wd ) { float z = float( L ) * 0.45 + t * 0.9 + H( q, S + 6 ) * 0.7; if ( z > best ) { best = z; sh = mix( 0.35, 1.0, t ) * ( 0.75 + 0.4 * H( q, S + 7 ) ) * ( 1.0 - 0.35 * dd / wd ); hu = H( q, S + 8 ); } } } }
    col = best < 0.0 ? lin( 26., 26., 14. ) : mix( mix( lin( 62., 88., 34. ), lin( 112., 132., 52. ), hu ), lin( 164., 150., 84. ), step( 0.9, hu ) * 0.7 ) * sh; col *= 0.8 + 0.4 * lo; rough = 0.72; hgt = best < 0.0 ? 0.1 : 0.2 + 0.2 * best; ext = lo;
  `,
  },
  // loose straw: ext = where there is some. 1 tile = 2 m
  straw: {
    size: 1024,
    bump: 1.8,
    body: /* glsl */ `
    float best = -1.0, sh = 0.3, hu = 0.5; 
    for ( int L = 0; L < 4; L ++ ) { int per = 13 + L * 3; vec2 p = uv * float( per ); ivec2 i = ivec2( floor( p ) ); vec2 fr = fract( p ); int S = 1010 + L * 20;
      for ( int y = -2; y <= 2; y ++ ) for ( int x = -2; x <= 2; x ++ ) { ivec2 o = ivec2( x, y ), q = W( i + o, ivec2( per ) ); vec2 v = fr - vec2( o ) - H2( q, S ); float an = H( q, S + 3 ) * 6.2831853, len = 0.8 + 1.2 * H( q, S + 4 ); vec2 d = vec2( cos( an ), sin( an ) ); float t = clamp( dot( v, d ) / len, 0.0, 1.0 ); vec2 c = d * len * t + vec2( - d.y, d.x ) * ( H( q, S + 5 ) - 0.5 ) * 0.25 * t * t; float wd = 0.034 + 0.02 * H( q, S + 9 ), dd = length( v - c );
        if ( dd < wd ) { float z = float( L ) * 0.5 + H( q, S + 6 ) * 0.9; if ( z > best ) { best = z; sh = ( 0.7 + 0.45 * H( q, S + 7 ) ) * ( 1.0 - 0.45 * dd / wd ); hu = H( q, S + 8 ); } } } }
    float g = fbm( uv * 60.0, ivec2( 60 ), 3, 1099 ) * 0.5 + 0.5; col = best < 0.0 ? lin( 70., 54., 30. ) * ( 0.5 + 0.7 * g ) : mix( lin( 176., 138., 66. ), lin( 226., 196., 116. ), hu ) * sh; rough = 0.7; hgt = best < 0.0 ? 0.08 + 0.1 * g : 0.3 + 0.2 * best; ext = best < 0.0 ? 0.0 : 1.0;
  `,
  },
};

/** all sets in two texture arrays: every material reads all of them through two texture units */
export function createBaker(renderer, size = 1024) {
  const names = Object.keys(SETS),
    n = size,
    L = names.length;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo);
  mesh.frustumCulled = false;
  const sc = new THREE.Scene();
  sc.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const VERT = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.,1.); }';
  const mat = (frag, uniforms = {}) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: frag,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const opt = {
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  };
  const A = new THREE.WebGLArrayRenderTarget(n, n, L, { ...opt, colorSpace: THREE.SRGBColorSpace }),
    B = new THREE.WebGLArrayRenderTarget(n, n, L, opt);
  const T = new THREE.WebGLRenderTarget(n, n, { ...opt, minFilter: THREE.LinearFilter, count: 2, type: THREE.HalfFloatType });
  const copy = mat(
    'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; void main(){ o = texelFetch( t, ivec2( gl_FragCoord.xy ), 0 ); }',
    { t: { value: T.textures[0] } },
  );
  const normal = mat(
    /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform float uN; uniform float uB;
    float h( vec2 d ) { return texture( tH, vUv + d / uN ).r; }
    void main() { vec4 c = texture( tH, vUv );
      float x = ( h( vec2( 1., 0. ) ) - h( vec2( -1., 0. ) ) ) * 2. + h( vec2( 1., 1. ) ) - h( vec2( -1., 1. ) ) + h( vec2( 1., -1. ) ) - h( vec2( -1., -1. ) );
      float y = ( h( vec2( 0., 1. ) ) - h( vec2( 0., -1. ) ) ) * 2. + h( vec2( 1., 1. ) ) - h( vec2( 1., -1. ) ) + h( vec2( -1., 1. ) ) - h( vec2( -1., -1. ) );
      vec3 n = normalize( vec3( - x * uB * uN / 1024., - y * uB * uN / 1024., 1. ) ); o = vec4( n.xy * 0.5 + 0.5, c.r, c.g ); }`,
    { tH: { value: T.textures[1] }, uN: { value: n }, uB: { value: 1 } },
  );
  // nothing is painted here: the opening view asks for the handful it uses (need), the rest follows in slices while it is on the screen (all)
  const done = new Set(),
    used = new Set(),
    progs = {},
    prog = (name) =>
      (progs[name] ||= mat(
        LIB +
          `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; void main(){ vec2 uv = vUv; vec3 col = vec3(0.5); float rough = 0.5, hgt = 0.5, ext = 0.0; ${SETS[name].body} o0 = vec4( max( col, 0.0 ), clamp( rough, 0.0, 1.0 ) ); o1 = vec4( hgt, ext, 0., 1. ); }`,
      ));
  const run = (m, t, l = 0) => {
    mesh.material = m;
    renderer.setRenderTarget(t, l);
    renderer.render(sc, cam);
  };
  const paint = (name) => {
    if (done.has(name)) return;
    done.add(name);
    const old = renderer.getRenderTarget(),
      i = names.indexOf(name),
      m = prog(name);
    run(m, T);
    run(copy, A, i);
    normal.uniforms.uB.value = (SETS[name].bump * 1024) / n;
    run(normal, B, i);
    m.dispose();
    delete progs[name];
    renderer.setRenderTarget(old);
  };
  const mips = () => {
    const gl = renderer.getContext(),
      old = renderer.getRenderTarget();
    for (const t of [A, B]) {
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(t.texture).__webglTexture);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    }
    renderer.setRenderTarget(old);
  };
  // all programs are built side by side by the driver, then the painting itself takes a millisecond each
  const bake = async (list, slice) => {
    const l = list.filter((k) => !done.has(k));
    if (!l.length) return;
    const all = new THREE.Scene();
    for (const k of l) all.add(new THREE.Mesh(geo, prog(k)));
    for (const m of [copy, normal]) all.add(new THREE.Mesh(geo, m));
    all.children.forEach((o) => {
      o.frustumCulled = false;
    });
    const old = renderer.getRenderTarget();
    let p;
    try {
      renderer.setRenderTarget(T);
      p = renderer.compileAsync(all, cam);
    } finally {
      renderer.setRenderTarget(old);
    }
    await p;
    for (const k of l) {
      if (slice) await slice();
      paint(k);
    }
    if (slice) await slice();
    mips();
  };
  const old0 = renderer.getRenderTarget();
  for (const t of [A, B]) {
    renderer.setRenderTarget(t, 0);
  }
  renderer.setRenderTarget(old0);
  return {
    a: A.texture,
    b: B.texture,
    need: () => bake([...used]),
    all: async (slice) => {
      await bake(names, slice);
      T.dispose();
      copy.dispose();
      normal.dispose();
    },
    layer: (name) => {
      const i = names.indexOf(name);
      if (i < 0) throw new Error('no texture set ' + name);
      used.add(name);
      return i;
    },
    dispose() {
      A.dispose();
      B.dispose();
    },
  };
}
