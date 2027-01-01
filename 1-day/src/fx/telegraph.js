// Danger, drawn as light on the floor. Everything that will hurt you is crimson, everything of ours is gold. You read: where, and how soon.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export const SIDE = {
  b: new THREE.Color(1.0, 0.075, 0.03),
  w: new THREE.Color(1.0, 0.62, 0.17),
  t: new THREE.Color(0.06, 0.95, 0.72),
  n: new THREE.Color(0.31, 0.27, 0.215),
};
const SHAPES = {
    circle: 0,
    ring: 1,
    cone: 2,
    lane: 3,
    cross: 4,
    star: 4,
    path: 5,
    square: 6,
    run: 7,
    board: 8,
    rays: 9,
    rank: 10,
    tri: 11,
    clock: 12,
    hand: 13,
  },
  MAXP = 10;
// THE LOOK (hour 9, art director's round): not a box with a border, but a seam that burns in the floor. The ground itself turns dark red (it is tinted, not painted over: veins and planks stay), a wire as thin as
// a hair glows along the edge, a hand's breadth of hot air stands over it, and the blow eats its way out from where it starts like fire through paper. When it has eaten everything, it falls.
const FRAG =
  DEPTH_GLSL +
  /* glsl */ `
  varying vec3 vP; uniform sampler2D tFloor; uniform float uSee; uniform float uTime; uniform int uShape; uniform vec4 uO; /* x z yaw prog */ uniform vec4 uS; /* r r0 len w */ uniform vec4 uM; /* arc n lock fade */ uniform vec3 uCol; uniform float uFire; uniform float uLive; uniform float uDir; uniform float uHeavy; uniform float uBig; uniform vec2 uPts[ ${MAXP} ]; uniform int uN; uniform vec2 uC; uniform float uBox;
  float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
  float ns( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  float ridge( vec2 p ) { return 1.0 - abs( ns( p ) * 2.0 - 1.0 ); }
  // coal: a net of fine cracks with a glow in some of them, and sparks between
  float coal( vec2 p, float k ) {
    vec2 q = p * 1.75 + 0.55 * vec2( ns( p * 1.3 ), ns( p * 1.3 + 7.7 ) ), g = floor( q ), f = fract( q ); float a = 9.0, b = 9.0;
    for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 o = vec2( x, y ), r = o + vec2( hash( g + o ), hash( g + o + 31.7 ) ) - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d; }
    float e = sqrt( b ) - sqrt( a ), n = ns( p * 1.1 + uTime * vec2( 0.31, -0.22 ) ), th = 0.018 + 0.050 * n * k;
    vec2 c = floor( p * 5.3 ), u = fract( p * 5.3 ) - 0.5 - 0.7 * ( vec2( hash( c + 3.0 ), hash( c + 9.0 ) ) - 0.5 ); float h1 = hash( c + 17.0 ), sp = step( 0.62, h1 ) * exp( - dot( u, u ) * 130.0 * ( 0.6 + h1 ) ) * ( 0.55 + 0.45 * sin( uTime * ( 3.0 + 9.0 * h1 ) + h1 * 80.0 ) );
    return exp( - e * e / ( th * th ) ) * smoothstep( 0.30, 0.80, n + 0.25 * k ) + sp * ( 0.25 + k ) + 0.09 * exp( - e * 7.0 ) * n;
  }
  // the shadow of his hand, fingers away from him, the thumb on the side uM.y (metres)
  float cap( vec2 p, vec2 a, vec2 b, float r ) { vec2 u = p - a, v = b - a; return length( u - v * clamp( dot( u, v ) / dot( v, v ), 0.0, 1.0 ) ) - r; }
  float hand( vec2 p ) { p.x *= uM.y; p *= 1.6 / uS.x; vec2 q = abs( p - vec2( 0.0, -0.46 ) ) - vec2( 0.30, 0.22 ); float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 0.28; float f = min( min( cap( p, vec2( -0.42, -0.16 ), vec2( -0.80, 0.62 ), 0.165 ), cap( p, vec2( -0.15, -0.04 ), vec2( -0.30, 1.00 ), 0.182 ) ), min( cap( p, vec2( 0.15, -0.04 ), vec2( 0.26, 1.04 ), 0.182 ), cap( p, vec2( 0.42, -0.16 ), vec2( 0.76, 0.72 ), 0.170 ) ) ); return min( min( d, f ), cap( p, vec2( 0.38, -0.62 ), vec2( 1.10, -0.18 ), 0.195 ) ) * uS.x / 1.6; }
  float lane( vec2 p, float len, float w ) { vec2 d = abs( p - vec2( 0.0, len * 0.5 ) ) - vec2( w * 0.5, len * 0.5 ); return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ); }
  // how far to the edge (inside negative). t: 0..1 from where the blow starts to where it ends, M: how many metres that is, p: the place as the blow sees it (y = forward)
  float sd( vec2 w, out float t, out float M, out vec2 p ) {
    p = w - uO.xy; float c = cos( uO.z ), s = sin( uO.z ), d; p = vec2( c * p.x - s * p.y, - ( s * p.x + c * p.y ) ); M = 1.0; t = 0.0;
    if ( uShape == 0 || uShape == 12 || uShape == 13 ) { float r = length( p ); d = r - uS.x; M = uS.x; t = r / uS.x; }
    else if ( uShape == 1 ) { float r = length( p ); d = max( r - uS.x, uS.y - r ); M = max( uS.x - uS.y, 0.01 ); t = ( r - uS.y ) / M; }
    else if ( uShape == 2 ) { float r = length( p ), a = abs( atan( p.x, p.y ) ); d = max( max( r - uS.x, uS.y - r ), ( a - uM.x * 0.5 ) * min( r, 3.0 ) ); M = uS.x - uS.y; t = ( r - uS.y ) / M; }
    else if ( uShape == 3 || uShape == 7 ) { d = lane( p, uS.z, uS.w ); M = uS.z; t = p.y / uS.z; }
    else if ( uShape == 4 ) { M = uS.z; t = length( p ) / uS.z; float da = 6.2831853 / uM.y, a = atan( p.x, p.y ); a = a - da * floor( a / da + 0.5 ); vec2 q = length( p ) * vec2( sin( a ), cos( a ) ); d = lane( q, uS.z, uS.w ); }
    else if ( uShape == 8 ) { vec2 g = ( w + 12.0 ) / 3.0, q = abs( fract( g ) - 0.5 ) * 3.0; vec2 ij = floor( g ); float lit = mod( ij.x + 7.0 - ij.y, 2.0 ), m = max( q.x, q.y ); d = abs( lit - uM.y ) < 0.5 ? m - 1.38 : 1.62 - m; if ( max( abs( w.x ), abs( w.y ) ) > 12.0 ) d = 9.0; M = 22.0; t = length( p ) / 22.0; }
    else if ( uShape == 9 ) { float da = 6.2831853 / uM.y, a = atan( p.x, p.y ), r = length( p ); a = a - da * floor( a / da + 0.5 ); vec2 q = r * vec2( sin( a ), cos( a ) ); d = max( abs( q.x ) - uS.w * 0.5 * smoothstep( 0.0, 2.4, q.y - uS.y ), uS.y - q.y ); M = 14.0; t = ( r - uS.y ) / 14.0; }
    else if ( uShape == 10 ) { vec2 g = ( w + 12.0 ) / 3.0, q = abs( fract( g ) - 0.5 ) * 3.0; d = g.y < 0.0 || g.y >= 1.0 || abs( w.x ) > 12.0 ? 9.0 : max( q.x, q.y ) - 1.34; }
    else if ( uShape == 11 ) { vec2 A = uPts[ 0 ], B = uPts[ 1 ], C1 = uPts[ 2 ], e0 = B - A, e1 = C1 - B, e2 = A - C1, v0 = w - A, v1 = w - B, v2 = w - C1; vec2 q0 = v0 - e0 * clamp( dot( v0, e0 ) / dot( e0, e0 ), 0.0, 1.0 ), q1 = v1 - e1 * clamp( dot( v1, e1 ) / dot( e1, e1 ), 0.0, 1.0 ), q2 = v2 - e2 * clamp( dot( v2, e2 ) / dot( e2, e2 ), 0.0, 1.0 );
      float sg = sign( e0.x * e2.y - e0.y * e2.x ); vec2 m = min( min( vec2( dot( q0, q0 ), sg * ( v0.x * e0.y - v0.y * e0.x ) ), vec2( dot( q1, q1 ), sg * ( v1.x * e1.y - v1.y * e1.x ) ) ), vec2( dot( q2, q2 ), sg * ( v2.x * e2.y - v2.y * e2.x ) ) ); d = - sqrt( m.x ) * sign( m.y ); M = 1.6; t = clamp( - d / 1.6, 0.0, 1.2 ); }
    else if ( uShape == 6 ) { vec2 q = abs( p ) - vec2( uS.x ); d = max( q.x, q.y ); M = uS.x; t = max( abs( p.x ), abs( p.y ) ) / uS.x; }
    else { d = 1e3; float L = 0.0, tot = 0.0; for ( int i = 0; i + 1 < uN; i ++ ) tot += distance( uPts[ i ], uPts[ i + 1 ] ); for ( int i = 0; i + 1 < uN; i ++ ) { vec2 a = uPts[ i ], b = uPts[ i + 1 ], ab = b - a; float l = length( ab ), h = clamp( dot( w - a, ab ) / ( l * l ), 0.0, 1.0 ); float q = length( w - a - ab * h ) - uS.w * 0.5; if ( q < d ) { d = q; t = ( L + h * l ) / tot; } L += l; } M = tot; }
    return d;
  }
  float room( vec2 w ) { return uBox > 0.0 ? step( max( abs( w.x ), abs( w.y ) ), uBox ) : 1.0; }
  void main() {
    float sz = sceneZ(); vec3 S = sceneP(), E = uInvV[ 3 ].xyz; float pr = uO.w, lock = uM.z, px = sz / uProj.z, aa = px * 1.2;
    bool foe = uCol.r > 0.5 && uCol.g < 0.5, hint = uDir > 1.5 && uShape != 9;
    // what stands on the floor stays clean
    float up = smoothstep( 0.42, 0.12, S.y ) * step( -0.6, S.y ), d = 9.0, t = 0.0, M = 1.0; vec2 w = S.xz - uC, p = vec2( 0.0 ); up *= room( w ); if ( up > 0.0 ) d = sd( w, t, M, p );
    // hot air over the seam: three slices of it, between your eye and the ground
    float air = 0.0;
    if ( foe && ! hint && uShape != 9 && d > -1.0 && ( up <= 0.0 || d < 1.3 ) ) for ( int i = 0; i < 3; i ++ ) {
      float h = 0.09 + 0.14 * float( i ) + 0.03 * float( i * i ); if ( h < S.y - 0.02 ) continue; vec2 q = mix( E.xz, S.xz, ( E.y - h ) / ( E.y - S.y ) ) - uC, pp; float tt, MM, e = sd( q, tt, MM, pp );
      float fl = ns( q * 3.1 + vec2( h * 6.0 - uTime * 2.3, uTime * 0.9 ) ); air += exp( - abs( e + 0.03 ) * ( 11.0 - 9.0 * h ) ) * ( 0.42 - 0.75 * h ) * ( 0.35 + 1.3 * fl * fl ) * room( q );
    }
    if ( d > 1.1 && air < 0.004 ) discard;
    float ins = 1.0 - smoothstep( - aa, aa, d );
    // the wire: as thin as a hair, never thinner than the picture can show, hotter here and cooler there
    float cw = 0.011 + 0.008 * uHeavy + px * 0.55, de = d + 0.035, line = exp( - de * de / ( cw * cw ) ), d2 = d + 0.16, line2 = exp( - d2 * d2 / ( cw * cw * 0.35 ) ) * 0.55;
    float heat = 0.50 + 0.85 * ns( vec2( w.x + w.y, w.x - w.y ) * 1.9 + vec2( - uTime * 1.2, uTime * 0.8 ) ), sp = ns( w * 8.0 + uTime * vec2( 1.3, -1.1 ) ); sp = pow( sp, 6.0 ) * 3.0;
    float glow = exp( - abs( de ) * ( d > 0.0 ? 8.0 : 6.0 ) );
    float hatch = 0.5 + 0.5 * sin( ( w.x + w.y ) * 9.0 - uTime * 3.0 ); hatch = smoothstep( 0.35, 0.75, hatch ); float dust = ns( w * 5.0 + uTime * 0.4 );
    float blink = lock * ( 0.5 + 0.5 * sin( uTime * 44.0 ) ), front = pr * 1.02, edge = ins * exp( - pow( ( front - t ) * M / 0.028, 2.0 ) );
    vec3 F = texelFetch( tFloor, ivec2( gl_FragCoord.xy ), 0 ).rgb; F = clamp( F, 0.0, 1.0 ); F = F / max( 1.0 - max( F.r, max( F.g, F.b ) ), 0.02 ) * uSee; float pale = max( F.r, max( F.g, F.b ) ); F /= 1.0 + 0.85 * pale; pale = smoothstep( 0.25, 1.1, pale ); // the ground, as it is lit; white marble doesn't shine through
    vec3 L = vec3( 0.0 ), T = vec3( 0.0 ); float a = 0.0, ka = 0.0; // light that is added, the tint of the ground, how much of the ground is taken away, the hot air
    float dk = mix( 0.62, 0.50 + 0.50 * smoothstep( 0.0, 0.26, F.r + F.g + F.b ), uSee ); /* the glow lies ON the ground: a black floor gives little of it back */
    if ( foe ) {
      // the front eats its way along: ragged where it still has far to go, exactly on the edge when it is over
      float rag = ( ( ns( w * 1.7 + 3.1 ) - 0.5 ) * 0.55 + ( ns( w * 6.3 ) - 0.5 ) * 0.20 ) * ( 1.0 - pr ) * min( 1.0, M * 0.3 ), tm = ( front - t ) * M + rag * smoothstep( 0.0, 0.12, pr );
      float burnt = ins * smoothstep( -0.02, 0.05, tm ), lip = ins * ( exp( - tm * tm * 1100.0 ) + 0.13 * exp( - abs( tm ) * 9.0 ) ), warm = burnt * exp( - max( tm, 0.0 ) * 1.05 );
      float v = burnt > 0.0 ? coal( w, warm ) : 0.0;
      float k = mix( 1.0, 0.62, uBig ); a = ins * mix( mix( 0.80, 0.93, pale ), mix( 0.58, 0.74, pale ), uBig ); T = mix( mix( vec3( 0.66, 0.074, 0.052 ), vec3( 0.52, 0.044, 0.030 ), pale ), vec3( 0.13, 0.010, 0.009 ), burnt * 0.9 ) * a;
      a = max( a, exp( - max( d, 0.0 ) * 12.0 ) * ( 1.0 - ins ) * 0.42 ); // scorched a finger's breadth outside: so the edge is seen on white marble too
      L += uCol * ( ins * 0.045 * k + warm * 0.085 * k ) + vec3( 1.0, 0.30, 0.055 ) * burnt * v * ( 0.30 + 0.50 * pr + 1.5 * warm ) * k + vec3( 1.0, 0.40, 0.11 ) * lip * ( 0.9 + 1.1 * pr ) * ( 0.45 + 0.75 * heat ) * mix( 1.0, 0.75, uBig );
      L += uCol * glow * ( 0.20 + 0.34 * pr ) * heat * ( 1.0 + 0.35 * uHeavy ) * dk + mix( vec3( 1.0, 0.24, 0.07 ), vec3( 1.0, 0.62, 0.30 ), clamp( heat - 0.45 + lock * 0.3, 0.0, 1.0 ) ) * line * ( 1.15 + 1.5 * pr + 1.4 * lock ) * heat + vec3( 1.0, 0.72, 0.36 ) * line * sp * 1.6;
      L += uCol * line2 * uHeavy * 0.8 + ( vec3( 1.0, 0.50, 0.20 ) * line * 1.8 + uCol * ins * 0.13 * k ) * blink;
      ka = ( 0.55 + 0.80 * pr + 0.5 * lock ) * ( 1.0 + 0.4 * uHeavy );
      if ( uShape == 13 ) { float hd = hand( p ), bl = mix( 0.42, 0.018, pr * pr ), sh = ( 1.0 - smoothstep( - bl, bl, hd ) ) * ins; T *= 1.0 - 0.96 * sh; L *= 1.0 - 0.97 * sh; a = max( a, 0.95 * sh ); L += vec3( 1.0, 0.36, 0.10 ) * ins * exp( - hd * hd / ( 0.0007 + bl * bl * 0.05 ) ) * pr * pr * ( 0.30 + 0.62 * heat ); }
    } else if ( uCol.g > 0.5 ) { // what is ours is only good to know: a fine line and a breath of light. Danger must always win against it
      L += uCol * ( ins * 0.022 + line * ( 0.75 + 0.8 * pr ) + line2 * 0.28 + glow * ( 0.05 + 0.10 * pr ) + edge * 0.45 + ins * smoothstep( 0.0, 0.03, front - t ) * ( 0.025 + 0.05 * dust ) ); a = ins * 0.10 + line * 0.55 + line2 * 0.25; T = vec3( 0.0 );
    } else { // what belongs to nobody (a cannon, a chandelier) hurts whoever stands there: two pale lines and a breath of dust. Crimson stays the brightest
      L += uCol * ( ins * 0.03 + line * ( 1.7 + 1.5 * pr ) + line2 * 0.6 + glow * ( 0.10 + 0.14 * pr ) + edge * 0.7 + ins * smoothstep( 0.0, 0.03, front - t ) * ( 0.05 + 0.08 * dust ) + blink * line * 1.4 ); a = ins * 0.16 + line * 0.6 + line2 * 0.3; T = vec3( 0.0 );
    }
    // it goes off: the wire flashes, the embers flare up and cool. The area itself never turns white: you must see who stands in it
    if ( uFire > 0.0 ) {
      float f = uFire, f2 = smoothstep( 0.45, 1.0, f ), fp = ( 1.0 - f2 ) * 1.2, q = ( t - fp ) * 8.0, band = ins * exp( - q * q ); bool n = ! foe; float v = n ? 0.0 : coal( w, 0.6 );
      L = n ? uCol * ( line * 2.6 * f2 + band * 0.7 * f2 + glow * 0.4 * f2 + ins * 0.12 * f2 ) : vec3( 1.0, 0.36, 0.09 ) * ( line * 5.0 * f2 + band * 0.55 * f2 ) + vec3( 1.0, 0.30, 0.055 ) * ins * v * 2.2 * f * f + uCol * ( ins * 0.30 * f2 * ( 0.5 + dust ) + glow * 0.7 * f2 ); ka = n ? 0.0 : 1.6 * f2;
      a = n ? ( ins * 0.12 + line * 0.5 ) * f2 : ins * mix( 0.66, 0.84, pale ) * f; T = n ? vec3( 0.0 ) : vec3( 0.40, 0.045, 0.030 ) * a;
      if ( uShape == 13 ) { float hd = hand( p ), sh = ( 1.0 - smoothstep( -0.03, 0.03, hd ) ) * ins * f; T *= 1.0 - 0.8 * sh; L = L * ( 1.0 - 0.75 * sh ) + vec3( 1.0, 0.44, 0.14 ) * exp( - hd * hd * 700.0 ) * 1.6 * f2 * ins; a = max( a, 0.8 * sh ); }
    }
    // it burns, and goes on burning
    if ( uLive > 0.0 ) {
      if ( uShape == 9 ) { // the blade of a giant sabre: point, two edges, a fuller, light that runs along it, and a tail on the side it comes from
        float da = 6.2831853 / uM.y, a0 = atan( p.x, p.y ), r = length( p ), k = floor( a0 / da + 0.5 ), an = a0 - da * k, lat = sin( an ) * r, al = cos( an ) * r - uS.y, hw = uS.w * 0.5 * smoothstep( 0.0, 2.4, al );
        float cut = 1.0 - smoothstep( 0.016, 0.016 + aa * 1.6, abs( abs( lat ) - hw + 0.03 ) ), ful = exp( - lat * lat * 500.0 ), side = mix( 0.62, 1.25, smoothstep( -0.02, 0.02, lat * ( uDir < 0.0 ? -1.0 : 1.0 ) ) ), st = ns( vec2( lat * 7.0 + k * 9.0, al * 0.55 - uTime * 7.0 ) ), gl = fract( al / 15.0 - uTime * 0.9 + k * 0.29 ) - 0.5; gl = exp( - gl * gl * 160.0 );
        float beh = an * uDir, tail = step( 0.0, beh ) * exp( - beh * 6.0 ) * smoothstep( 0.0, 1.5, al ) * step( hw * 0.8, abs( lat ) ) * abs( uDir ), on = step( 0.0, al );
        L = uCol * ( ins * ( 0.20 + 0.34 * st ) * side + on * ( cut * 1.5 + ful * 0.7 * ins ) + ins * gl * 1.1 + tail * 0.20 * ( 0.5 + dust ) + glow * 0.22 ) + vec3( 1.0, 0.62, 0.36 ) * ( on * cut * 0.5 + ins * gl * 0.45 + ins * ful * 0.18 ); a = clamp( ins * mix( 0.78, 0.90, pale ) + on * cut * 0.3 + tail * 0.22, 0.0, 0.92 ); T = vec3( 0.50, 0.055, 0.042 ) * a; }
      else { // embers under the stone: thin cracks that glow and breathe, a hot rim
        float br = 0.45 + 0.55 * ns( w * 0.45 + uTime * 0.7 ), rim = ins * exp( d * 6.0 ), v = ins > 0.0 ? clamp( coal( w, br ), 0.0, 1.5 ) * br : 0.0;
        L = uCol * ( ins * ( 0.05 + 0.08 * br ) + rim * 0.24 + glow * 0.14 ) + vec3( 1.0, 0.34, 0.08 ) * line * 1.5 * heat + vec3( 1.0, 0.34, 0.05 ) * ins * v * 1.15 + vec3( 1.0, 0.7, 0.3 ) * ins * v * v * 0.35; a = ins * mix( 0.74, 0.90, pale ); T = vec3( 0.32, 0.030, 0.022 ) * a; ka = 0.7; }
      L *= uLive; a *= uLive; T *= uLive; ka *= uLive;
    }
    if ( uShape == 7 ) { // the way to the last rank: squares, chevrons that run there, a crown on the last one
      vec2 q = vec2( p.x, p.y - uS.z + 1.5 ); float far = smoothstep( 0.0, 1.0, t ), ch = fract( ( p.y + 0.55 * abs( p.x ) ) / 1.5 - uTime * 1.7 ); float cv = smoothstep( 0.0, 0.04, ch ) * smoothstep( 0.17, 0.12, ch ) * smoothstep( 0.72, 0.62, abs( p.x ) ) * step( 0.0, d * -1.0 ) * step( p.y, uS.z - 3.1 ); float sq = 1.0 - smoothstep( 0.012, 0.012 + aa * 1.4, abs( fract( ( uS.z - p.y ) / 3.0 + 0.5 ) - 0.5 ) * 3.0 );
      float cd = 9.0; { vec2 c0 = vec2( abs( q.x ), - q.y ); float body = max( max( c0.x - 0.80 - 0.10 * ( - c0.y ), c0.y - 0.62 ), - 9.0 ); float top = c0.x < 0.42 ? mix( - 0.72, 0.05, c0.x / 0.42 ) : mix( 0.05, - 0.45, ( c0.x - 0.42 ) / 0.42 ); body = max( body, ( top - c0.y ) * 0.6 ); float slot = abs( c0.y - 0.36 ) - 0.045; cd = max( body, - slot ); }
      float cr = ( 1.0 - smoothstep( - aa, aa, cd ) ), cg = exp( - max( cd, 0.0 ) * 3.0 ) * ( 1.0 - cr ); float last = step( uS.z - 3.0, p.y ) * ins, pulse = 0.75 + 0.25 * sin( uTime * 9.0 );
      L = uCol * ( line * 0.9 + ins * ( 0.02 + 0.07 * far ) + cv * ( 0.25 + 0.7 * far ) + sq * ins * 0.25 + glow * 0.10 + last * ( 0.16 + cg * 0.7 ) * pulse + cr * last * 2.4 * pulse ) + vec3( 1.0, 0.8, 0.6 ) * cr * last * 0.8 * pulse; a = ins * 0.10 + cv * 0.25 + line * 0.55 + sq * ins * 0.25 + cr * last * 0.6; T = vec3( 0.0 ); }
    if ( uShape == 10 ) { // THE LAST RANK, lit for a pawn: eight golden frames, a crown in each. Where he stands (uS.z) the crown fills with light
      vec2 g = ( w + 12.0 ) / 3.0, q = ( fract( g ) - 0.5 ) * 3.0; float mine = uS.w * step( abs( floor( g.x ) - floor( ( uS.z + 12.0 ) / 3.0 ) ), 0.5 ), on = smoothstep( 0.0, 0.5, uLive * 9.0 - floor( g.x ) );
      vec2 c0 = vec2( abs( q.x ), q.y + 0.05 ); float body = max( c0.x - 0.80 + 0.10 * c0.y, c0.y - 0.62 ), top = c0.x < 0.42 ? mix( - 0.72, 0.05, c0.x / 0.42 ) : mix( 0.05, - 0.45, ( c0.x - 0.42 ) / 0.42 ); body = max( body, ( top - c0.y ) * 0.6 ); float cd = max( body, 0.045 - abs( c0.y - 0.36 ) );
      float cr = 1.0 - smoothstep( - aa, aa, cd ), cl = 1.0 - smoothstep( 0.02, 0.02 + aa * 1.5, abs( cd + 0.02 ) ), cg = exp( - max( cd, 0.0 ) * 3.4 ) * ( 1.0 - cr ), full = smoothstep( 0.03, -0.03, ( 0.66 - q.y ) / 1.36 - pr * 1.04 );
      float sw = fract( w.x / 30.0 - uTime * 0.22 ) - 0.5; sw = exp( - sw * sw * 90.0 ); float br = 0.8 + 0.2 * sin( uTime * 3.0 + g.x * 1.7 );
      L = uCol * ( ( line * 1.7 + line2 * 1.0 ) * br + ins * ( 0.07 + 0.09 * dust + 0.16 * sw ) + glow * 0.22 + cl * ( 0.55 + sw ) + cr * 0.10 + mine * ( cr * full * 2.6 + cg * ( 0.35 + pr ) + line * 1.5 + ins * 0.12 ) ) + vec3( 1.0, 0.8, 0.6 ) * ( ( line * 0.35 + cl * 0.2 ) * ( 0.4 + sw ) + mine * cr * full * 0.8 ); a = ins * 0.16 + line * 0.7 + cl * 0.4 + cr * mine * full * 0.6; T = vec3( 0.0 );
      L *= on; a *= on; if ( uFire > 0.0 ) { L *= 1.0 + 2.0 * uFire; L += vec3( 1.0, 0.8, 0.6 ) * ins * uFire * 0.5; } }
    if ( hint ) { float q = uShape == 0 ? atan( p.y, p.x ) * uS.x : ( abs( abs( p.x ) - uS.w * 0.5 ) < 0.14 ? p.y : p.x ), da = smoothstep( 0.44, 0.52, abs( fract( q * 1.15 - uTime * 0.25 ) - 0.5 ) * 2.0 ); L = uCol * ( line * da * 2.0 + glow * 0.05 ); a = line * da * 0.55; T = vec3( 0.0 ); }      // only a hint: what would come down here
    if ( uShape == 11 && uFire <= 0.0 ) { L = uCol * ( line * 0.95 + glow * 0.10 + ins * ( 0.03 + 0.05 * hatch ) ); a = line * 0.5 + ins * 0.05; T = vec3( 0.0 ); }      // the triangle waits quietly
    if ( uShape == 12 ) { // HE OFFERS A DRAW: a clock lies around his open hand. The gold runs round it while you stand in it, the hair line outside is his patience (uS.z: how much of it is left)
      float r = length( p ), h = fract( atan( p.x, p.y ) / 6.2831853 + 1.0 ), R = uS.x, k12 = abs( fract( h * 12.0 + 0.5 ) - 0.5 ) / 12.0 * 6.2831853 * r, q4 = 1.0 - step( 0.03, abs( fract( h * 4.0 + 0.5 ) - 0.5 ) );
      float tick = ( 1.0 - smoothstep( 0.013 + 0.008 * q4, 0.013 + 0.008 * q4 + aa * 1.4, k12 ) ) * step( R - 0.17 - 0.10 * q4, r ) * step( r, R - 0.06 ), rim = 1.0 - smoothstep( 0.009, 0.009 + aa * 1.4, abs( r - R ) ), on = step( h, pr ) * step( 0.002, pr ), arc = ( 1.0 - smoothstep( 0.038, 0.038 + aa * 1.4, abs( r - R ) ) ) * on, soft = exp( - abs( r - R ) * 6.0 );
      float run = ( h - pr ) * 6.2831853 * R, head = exp( - ( run * run + ( r - R ) * ( r - R ) ) * 24.0 ) * step( 0.002, pr ), pat = ( 1.0 - smoothstep( 0.007, 0.007 + aa * 1.4, abs( r - R - 0.16 ) ) ) * step( h, uS.z );
      L = vec3( 1.0, 0.84, 0.58 ) * ( rim * 0.75 + tick * 0.85 + pat * 0.75 ) + uCol * ( arc * 1.9 + soft * ( 0.07 + 0.32 * on ) + ins * ( 0.030 + 0.11 * pr ) * ( 0.5 + 0.8 * dust ) ) + vec3( 1.0, 0.80, 0.50 ) * head * 2.4; a = ins * 0.20 + rim * 0.45 + tick * 0.45 + arc * 0.6 + pat * 0.35; T = vec3( 0.0 );
      if ( uFire > 0.0 ) { L = uCol * ( ( arc * 3.4 + soft * 1.1 + ins * 0.22 ) * uFire ) + vec3( 1.0, 0.80, 0.50 ) * arc * uFire * uFire * 2.0; a = ( arc * 0.6 + ins * 0.12 ) * uFire; } }
    ka *= air; gl_FragColor = vec4( ( L * up + uCol * ka + F * T * up ) * uM.w, clamp( clamp( a, 0.0, 0.94 ) * up + ka * 0.30, 0.0, 0.95 ) * uM.w );
  }`;
export function createTelegraphs(G) {
  const geo = new THREE.BoxGeometry(1, 1.2, 1).translate(0, 0.3, 0),
    uSee = { value: 1 },
    pool = [],
    group = new THREE.Group();
  G.view.fxScene.add(group); // (no renderOrder on the group itself: that would put the marks on the floor over everything that flies)
  const uTime = { value: 0 };
  const mk = () => {
    const u = {
      ...depthUniforms(G.view),
      tFloor: G.view.fxColor,
      uSee,
      uTime,
      uShape: { value: 0 },
      uO: { value: new THREE.Vector4() },
      uS: { value: new THREE.Vector4() },
      uM: { value: new THREE.Vector4() },
      uCol: { value: new THREE.Color() },
      uFire: { value: 0 },
      uLive: { value: 0 },
      uDir: { value: 0 },
      uHeavy: { value: 0 },
      uBig: { value: 0 },
      uPts: { value: Array.from({ length: MAXP }, () => new THREE.Vector2()) },
      uN: { value: 0 },
      uC: { value: new THREE.Vector2() },
      uBox: { value: 12.9 },
    };
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader:
          'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: FRAG,
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 1;
    group.add(m);
    return { m, u, busy: false };
  };
  for (let i = 0; i < 4; i++) pool.push(mk());
  const live = [];
  return {
    uTime,
    live,
    /** T: {shape, x, z, yaw, r, r0, len, w, arc, n, pts, side, heavy}, cx, cz: middle of the room. Returns {set({x,z,yaw,prog,lock,r,r0,pts}), end(fired)} */
    add(T, cx = 0, cz = 0, box = 12.9) {
      const p = pool.find((q) => !q.busy) || (pool.push(mk()), pool[pool.length - 1]);
      p.busy = true;
      const u = p.u,
        h = { p, t: 0, fire: 0, ending: false };
      u.uShape.value = SHAPES[T.shape] ?? 0;
      u.uC.value.set(cx, cz);
      u.uBox.value = box;
      u.uCol.value.copy(SIDE[T.side] || SIDE.b);
      u.uHeavy.value = T.heavy ? 1 : 0;
      u.uFire.value = 0;
      u.uLive.value = T.burning ? 1 : 0;
      u.uDir.value = 0;
      u.uM.value.set(
        T.arc || 0,
        T.shape === 'hand' ? T.thumb || 1 : T.shape === 'board' ? (T.light ? 1 : 0) : T.n || (T.shape === 'cross' ? 4 : 8),
        0,
        0,
      );
      u.uS.value.set(T.r || 0, T.r0 || 0, T.len || 0, T.w || 1);
      {
        const n = T.n || (T.shape === 'cross' ? 4 : 8),
          w = T.w || 1;
        let A = 0;
        if (T.shape === 'circle') A = Math.PI * T.r * T.r;
        else if (T.shape === 'cone') A = 0.5 * T.arc * T.r * T.r;
        else if (T.shape === 'lane') A = T.len * w;
        else if (T.shape === 'cross' || T.shape === 'star') A = n * T.len * w;
        else if (T.shape === 'board') A = 64;
        else if (T.shape === 'path' && T.pts)
          for (let i = 1; i < T.pts.length; i++) A += w * Math.hypot(T.pts[i][0] - T.pts[i - 1][0], T.pts[i][1] - T.pts[i - 1][1]);
        u.uBig.value = Math.min(1, Math.max(0, (A - 14) / 50));
      }
      h.set = (o) => {
        const O = u.uO.value;
        O.set(o.x ?? O.x, o.z ?? O.y, o.yaw ?? O.z, o.prog ?? O.w);
        if (o.r != null) u.uS.value.x = o.r;
        if (o.r0 != null) u.uS.value.y = o.r0;
        if (o.len != null) u.uS.value.z = o.len;
        if (o.lock != null) u.uM.value.z = o.lock ? 1 : 0;
        if (o.arc != null) u.uM.value.x = o.arc;
        if (o.dir != null) u.uDir.value = o.dir;
        if (o.live != null) u.uLive.value = o.live;
        if (o.at != null) {
          u.uS.value.z = o.at;
          u.uS.value.w = o.there ? 1 : 0;
        }
        if (o.pts) {
          u.uN.value = Math.min(MAXP, o.pts.length);
          for (let i = 0; i < u.uN.value; i++) u.uPts.value[i].set(o.pts[i][0], o.pts[i][1]);
        }
        // the box it is drawn in lies as close around it as it can: every pixel of it costs
        const Q = u.uS.value,
          F = p.m;
        let X0 = 0,
          Z0 = 0,
          bx = box * 2 + 1,
          bz = bx,
          ry = 0;
        if (T.shape === 'lane' || T.shape === 'run') {
          ry = O.z;
          X0 = O.x - Math.sin(ry) * Q.z * 0.5;
          Z0 = O.y - Math.cos(ry) * Q.z * 0.5;
          bx = Q.w + 2.4;
          bz = Q.z + 2.4;
        } else if (T.shape === 'cross' || T.shape === 'star') {
          X0 = O.x;
          Z0 = O.y;
          bx = bz = (Q.z + 1.2) * 2;
        } else if (T.shape === 'path' && u.uN.value) {
          let a = 1e9,
            b = -1e9,
            c = 1e9,
            d = -1e9;
          for (let i = 0; i < u.uN.value; i++) {
            const v = u.uPts.value[i];
            a = Math.min(a, v.x);
            b = Math.max(b, v.x);
            c = Math.min(c, v.y);
            d = Math.max(d, v.y);
          }
          X0 = (a + b) / 2;
          Z0 = (c + d) / 2;
          bx = b - a + Q.w + 2.4;
          bz = d - c + Q.w + 2.4;
        } else if (T.shape !== 'board' && T.shape !== 'rays' && T.shape !== 'rank' && T.shape !== 'tri' && T.shape !== 'path') {
          X0 = O.x;
          Z0 = O.y;
          bx = bz = (Q.x + 1.2) * (T.shape === 'square' ? 2.9 : 2);
        }
        F.position.set(cx + X0, 0, cz + Z0);
        F.rotation.y = ry;
        F.scale.set(bx, 1, bz);
      };
      /** how long the edge is (m), and a place on it: out = [x, z] in the room. For the sparks that rise from it */
      const R = Math.random;
      h.long =
        {
          circle: 6.3 * (T.r || 0),
          hand: 6.3 * (T.r || 0),
          ring: 12.6 * (T.r || 0),
          cone: (2 + (T.arc || 0)) * (T.r || 0),
          lane: 2 * ((T.len || 0) + (T.w || 0)),
          square: 8 * (T.r || 0),
          cross: 8 * (T.len || 0),
          star: 16 * (T.len || 0),
          path: 14,
          board: 90,
        }[T.shape] || 0;
      h.seam = (out) => {
        const O = u.uO.value,
          Q = u.uS.value,
          M = u.uM.value,
          c = Math.cos(O.z),
          s = Math.sin(O.z),
          put = (a, f) => {
            out[0] = O.x + c * a - s * f;
            out[1] = O.y - s * a - c * f;
            return out;
          },
          side = R() < 0.5 ? -1 : 1; // a: to his right, f: forward
        switch (T.shape) {
          case 'circle':
          case 'ring': {
            const a = R() * 6.2832,
              r = T.shape === 'ring' && R() < 0.4 ? Q.y : Q.x;
            return put(Math.cos(a) * r, Math.sin(a) * r);
          }
          case 'cone': {
            if (R() < 2 / (2 + M.x)) {
              const f = Q.y + R() * (Q.x - Q.y),
                a = (side * M.x) / 2;
              return put(Math.sin(a) * f, Math.cos(a) * f);
            }
            const a = (R() - 0.5) * M.x;
            return put(Math.sin(a) * Q.x, Math.cos(a) * Q.x);
          }
          case 'lane':
            return R() < Q.w / (Q.w + Q.z) ? put((R() - 0.5) * Q.w, side < 0 ? 0 : Q.z) : put((side * Q.w) / 2, R() * Q.z);
          case 'square': {
            const q = (R() * 2 - 1) * Q.x;
            return R() < 0.5 ? put(side * Q.x, q) : put(q, side * Q.x);
          }
          case 'cross':
          case 'star': {
            const k = (Math.floor(R() * M.y) * 6.2832) / M.y,
              f = R() * Q.z,
              a = (side * Q.w) / 2;
            return put(Math.cos(k) * a + Math.sin(k) * f, Math.cos(k) * f - Math.sin(k) * a);
          }
          case 'path': {
            const i = Math.floor(R() * (u.uN.value - 1)),
              a = u.uPts.value[i],
              b = u.uPts.value[i + 1];
            if (!b) return null;
            const L = a.distanceTo(b) || 1,
              q = R(),
              e = (side * Q.w) / 2;
            out[0] = a.x + (b.x - a.x) * q - ((b.y - a.y) / L) * e;
            out[1] = a.y + (b.y - a.y) * q + ((b.x - a.x) / L) * e;
            return out;
          }
          case 'board':
            for (let i = 0; i < 9; i++) {
              const a = Math.floor(R() * 8),
                b = Math.floor(R() * 8);
              if ((a + 7 - b) % 2 === (M.y > 0.5 ? 1 : 0)) {
                const q = R() * 2.7 - 1.35;
                out[0] = -10.5 + 3 * a + (R() < 0.5 ? side * 1.35 : q);
                out[1] = -10.5 + 3 * b + (Math.abs(out[0] + 10.5 - 3 * a) > 1.34 ? q : side * 1.35);
                return out;
              }
            }
        }
        return null;
      };
      h.set({ x: T.x || 0, z: T.z || 0, yaw: T.yaw || 0, prog: 0, pts: T.pts });
      p.m.visible = true;
      h.end = (fired) => {
        h.ending = true;
        h.fire = fired ? 1 : 0;
        h.fired = fired;
        h.t = 0;
      };
      live.push(h);
      return h;
    },
    update(dt, rdt) {
      uTime.value += dt;
      uSee.value = 1 - (G.view.blind || 0);
      for (let i = live.length - 1; i >= 0; i--) {
        const h = live[i],
          u = h.p.u;
        h.t += h.fired ? rdt : dt;
        if (!h.ending) {
          u.uM.value.w = Math.min(1, u.uM.value.w + dt * 9);
          continue;
        }
        if (h.fired) {
          u.uFire.value = Math.max(0.001, 1 - h.t / 0.34);
          u.uO.value.w = 1;
        } else u.uM.value.w = Math.max(0, u.uM.value.w - rdt * 7);
        /* what will not come any more is gone at once, also in slow motion */ if (
          (h.fired && h.t > 0.34) ||
          (!h.fired && u.uM.value.w <= 0)
        ) {
          h.p.m.visible = false;
          h.p.busy = false;
          live.splice(i, 1);
        }
      }
    },
    clear() {
      for (const h of live) {
        h.p.m.visible = false;
        h.p.busy = false;
      }
      live.length = 0;
    },
  };
}
