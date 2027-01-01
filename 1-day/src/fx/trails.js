// The path of a blade through the air, and things that fly.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

// A blow lasts five frames. Between two of them a weapon goes round its owner, not straight on: points are kept as angle, distance and height
// around him and joined by a smooth curve, so two points already make an arc.
// The look: one thin hot line where the point went, thick in the middle, sharp at both ends; inside of it fine hairs of light, each as long as it likes.
const SUB = 9,
  KEEP = 14,
  SEG = SUB * (KEEP - 1) + 1,
  LIFE = 0.2;
// WHAT YOU HAVE COLLECTED IS IN YOUR BLOW. Every family of powers has its colour in the air and its own character:
// 1 flames, 2 fumes, 3 sparks, 4 fine lines, 5 the face of a clock (sixty strokes, every fifth longer), 6 a row of blades, 7 wind, 8 shade, 9 a pane of glass. Crimson belongs to the enemy, teal to a perfect moment
export const AIR = {
  fire: [[10, 4.0, 0.55], 1],
  poison: [[4.4, 1.2, 9.8], 2],
  blast: [[10, 6.6, 0.7], 3],
  heal: [[10, 4.4, 5.6], 7],
  sacrifice: [[7.4, 4.2, 1.3], 8],
  line: [[1.5, 5.0, 10.5], 4],
  clock: [[9, 7.6, 5.2], 5],
  pin: [[4.4, 5.8, 8.0], 4],
  crit: [[9.5, 9.5, 9.5], 3],
  brilliant: [[0.9, 8.5, 6.4], 3],
  pawn: [[9.5, 4.6, 1.1], 6],
  army: [[9.5, 4.6, 1.1], 6],
  combo: [[10, 4.8, 2.6], 6],
  sight: [[4.8, 6.8, 10], 4],
  step: [[4.6, 7.6, 1.7], 7],
  guard: [[1.2, 3.0, 10], 9],
  dash: [[6.8, 8.8, 7.8], 7],
  special: [[1.5, 5.0, 10.5], 4],
  strike: [[10, 4.8, 2.6], 6],
};
const AIR_GLSL = /* glsl */ `uniform int uF; uniform float uN; uniform float uT; uniform vec3 uHot; uniform vec3 uEnd;
    float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
    float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
    float dots( vec2 g ) { vec2 i = floor( g ), f = fract( g ) - 0.5, o = vec2( h( i ), h( i + 17.0 ) ) - 0.5; float r = length( f - o * 0.7 ), on = step( 0.52, h( i + 3.0 ) ) * ( 0.35 + 0.65 * sin( uT * 38.0 + h( i ) * 40.0 ) ); return ( exp( - r * r * 70.0 ) + 0.22 * exp( - r * r * 14.0 ) ) * max( on, 0.0 ); }
    vec3 burn( float v ) { return mix( vec3( 9.0, 1.75, 0.07 ), vec3( 11.0, 5.0, 0.72 ), v ); }
`;
export function createTrails(G, count = 14) {
  const uT = { value: 0 },
    pool = [];
  let seed = 0;
  const frag =
    DEPTH_GLSL +
    AIR_GLSL +
    /* glsl */ `varying vec2 vU; varying float vZ; varying vec2 vW; uniform vec3 uCol; uniform float uK; uniform float uS; uniform float uY; uniform vec2 uR; uniform vec2 uG; /* how much longer than a usual blade, how much longer than a usual way */
    void main() { // vU.x: 0 = now, 1 = oldest. vU.y: 0 = hilt side, 1 = just outside the tip
      float a = vU.x, y = 0.86 + ( vU.y * uY - 0.86 ) * uG.x, live = clamp( 1.0 - a, 0.0, 1.0 ), ah = a * uG.y;
      float fine = n( vec2( y * 41.0 + uS, a * 1.1 ) ), wide = n( vec2( y * 12.0 + uS * 2.0, a * 0.7 + 3.0 ) ), out01 = smoothstep( 0.18, 0.86, y );
      float reach = mix( 0.10, 1.0, out01 * out01 ) * ( 0.45 + 0.75 * wide ), from = 0.085 * ( 1.0 - out01 );
      float body = smoothstep( from, from + 0.07, a + 0.02 ) * smoothstep( reach, reach * 0.35, a ) * smoothstep( 1.0, 0.86, y ) * out01;
      float hair = pow( smoothstep( 0.42, 0.95, fine ), 1.6 );
      float ew = 0.010 + 0.036 * smoothstep( 0.0, 0.22, a + 0.05 ) * live, d = ( y - 0.86 ) / ( y < 0.86 ? ew * 2.3 : ew );
      float fib = 0.62 * n( vec2( y * 78.0 + uS, ah * 2.4 ) ) + 0.38 * n( vec2( y * 170.0 - uS, ah * 4.0 ) ), edge = exp( - d * d ) * smoothstep( 1.0, 0.5, a ) * mix( 1.0, 0.30 + 1.5 * smoothstep( 0.22 + 0.42 * a, 0.62 + 0.34 * a, fib ), smoothstep( 0.02, 0.30, ah ) ); /* it tears into fibres while it goes out */
      float k = softDepth( vZ, 0.10 ) * uK; vec3 hot = uHot;
      vec3 line = mix( mix( hot, uCol, smoothstep( 0.03, 0.50, ah ) ), uEnd, smoothstep( 0.5, 1.0, a ) );
      vec3 c = line * edge * 0.20 + mix( uCol, hot, 0.62 ) * body * ( 0.010 + 0.060 * hair ) * ( 0.45 + 0.55 * live ); float al = edge * 0.34 + body * ( 0.02 + 0.10 * hair );
      if ( uF == 1 ) { float t = uT * 6.5; vec2 q = vec2( a * 9.0 + uS + y * 1.6, y * 3.6 ); float f = n( q + vec2( t * 0.3, - t ) ) * 0.58 + n( q * vec2( 2.4, 2.0 ) + vec2( 3.0, - t * 1.8 ) ) * 0.42, v = smoothstep( 0.0, 0.20, f - 0.17 - ( y > 0.84 ? ( y - 0.84 ) * 1.05 : ( 0.84 - y ) * 1.05 ) - a * 0.30 ) * smoothstep( 1.0, 0.8, a ) * smoothstep( 1.22, 1.1, y ); c = c * ( 1.0 - 0.35 * uN * smoothstep( 0.1, 0.5, a ) ) + burn( v * v * live ) * v * 0.15 * uN; al += v * 0.42 * uN; }
      else if ( uF == 2 ) { vec2 q = vec2( a * 5.0 + uS, y * 4.4 ); float t = uT * 0.9, f = n( q + vec2( - t, t ) ) * 0.6 + n( q * 2.3 - t * 1.4 ) * 0.4, v = smoothstep( 0.34, 0.62, f + 0.30 * out01 - a * 0.36 ) * smoothstep( 0.16, 0.5, y ) * smoothstep( 1.0, 0.8, y ) * smoothstep( 1.0, 0.75, a ), rim = v * ( 1.0 - v ) * 4.0; c = c * ( 1.0 - 0.3 * v * uN ) + uCol * ( v * 0.016 + rim * 0.062 ) * uN; al += v * 0.46 * uN; }
      else if ( uF == 3 ) { float v = dots( vec2( a * 11.0 + uS, y * 10.0 ) ) + 0.7 * dots( vec2( a * 21.0 + uS * 3.0, y * 19.0 + 5.0 ) ); v *= smoothstep( 0.2, 0.6, y ) * smoothstep( 1.0, 0.95, y ) * smoothstep( 1.0, 0.6, a ); c += mix( uCol, hot, 0.45 ) * v * 0.42 * uN; al += v * 0.2 * uN; }
      else if ( uF == 4 ) { float v = 0.0; for ( int i = 1; i <= 4; i ++ ) { float j = float( i ), e = ( y - 0.86 + 0.085 * j ) / ( 0.006 + 0.010 * live ); v += exp( - e * e ) * ( 1.0 - 0.18 * j ) * smoothstep( 1.0 - 0.1 * j, 0.35, a ); } c = c * ( 1.0 - 0.25 * body * uN ) + mix( hot, uCol, 0.35 + 0.5 * a ) * v * 0.16 * uN; al += v * 0.22 * uN; }
      else if ( uF == 5 ) { vec2 R = vW - uR; float g = atan( R.y, R.x ) * 9.5492966 + 60.0, m = abs( fract( g ) - 0.5 ) * 2.0, i5 = abs( fract( ( floor( g ) + 0.5 ) / 5.0 ) - 0.5 ), big = step( i5, 0.12 ), w5 = length( R ) * 0.10472 * 0.5, on = smoothstep( 1.0 - ( 0.030 + 0.022 * big ) / w5, 1.0 - 0.008 / w5, 1.0 - ( 1.0 - m ) ) , lo = mix( 0.70, 0.50, big ); on = smoothstep( ( 0.022 + 0.020 * big ) / w5, 0.006 / w5, m ); float v = on * smoothstep( lo - 0.03, lo, y ) * smoothstep( 0.84, 0.82, y ) * smoothstep( 1.0, 0.55, a ); float rim = exp( - pow( ( y - 0.835 ) / 0.008, 2.0 ) ) * smoothstep( 1.0, 0.5, a ); c = c * ( 1.0 - 0.45 * body * uN ) + mix( hot, uCol, 0.4 ) * ( v * 0.30 + rim * 0.10 ) * uN; al += ( v * 0.5 + rim * 0.2 ) * uN; }
      else if ( uF == 6 ) { float v = 0.0; for ( int i = 1; i <= 2; i ++ ) { float j = float( i ), aj = a - 0.10 * j, e = ( y - 0.86 + 0.21 * j ) / ( 0.010 + 0.030 * smoothstep( 0.0, 0.2, aj ) * live ); v += exp( - e * e ) * smoothstep( 0.0, 0.05, aj ) * smoothstep( 1.0, 0.5, a ) * ( 1.0 - 0.28 * j ); } c += mix( hot, uCol, 0.3 + 0.6 * a ) * v * 0.18 * uN; al += v * 0.30 * uN; }
      else if ( uF == 7 ) { float t = uT * 1.6, s1 = n( vec2( y * 15.0 + uS, a * 1.6 - t ) ), s2 = n( vec2( y * 34.0 - uS, a * 2.6 - t * 1.6 ) ), v = smoothstep( 0.40, 0.85, s1 * 0.7 + s2 * 0.3 ) * smoothstep( 0.05, 0.6, y ) * smoothstep( 1.0, 0.9, y ) * smoothstep( 1.0, 0.25, a ); c = c * ( 1.0 - 0.3 * uN ) + uCol * v * 0.072 * uN; al = al * ( 1.0 - 0.3 * uN ) + v * 0.16 * uN; }
      else if ( uF == 8 ) { float v = smoothstep( 0.16, 0.55, out01 * live + ( wide - 0.5 ) * 0.7 ) * smoothstep( 1.0, 0.86, y ) * smoothstep( 0.10, 0.4, y ); c = c * ( 1.0 - 0.75 * v * uN * ( 1.0 - edge ) ); al = max( al, v * 0.86 * uN ); }
      else if ( uF == 9 ) { float v = smoothstep( 0.36, 0.40, y ) * smoothstep( 0.88, 0.85, y ) * smoothstep( 1.0, 0.7, a ), i1 = exp( - pow( ( y - 0.40 ) / 0.010, 2.0 ) ) * smoothstep( 1.0, 0.5, a ), f = abs( fract( y * 1.6 + a * 2.4 + uS ) - 0.5 ), g = smoothstep( 0.20, 0.0, f ) * 0.8 + smoothstep( 0.012, 0.0, abs( f - 0.26 ) ); c += uCol * ( v * ( 0.020 + 0.045 * g ) + i1 * 0.12 ) * uN; al += ( v * 0.20 + i1 * 0.2 ) * uN; }
      gl_FragColor = vec4( c * k, clamp( al * k, 0.0, 0.88 ) ); }`;
  for (let i = 0; i < count; i++) {
    const g = new THREE.BufferGeometry(),
      pos = new Float32Array(SEG * 6),
      uv = new Float32Array(SEG * 4),
      idx = [];
    for (let s = 0; s < SEG - 1; s++) idx.push(s * 2, s * 2 + 1, s * 2 + 2, s * 2 + 1, s * 2 + 3, s * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    const u = {
      ...depthUniforms(G.view),
      uCol: { value: new THREE.Color() },
      uK: { value: 1 },
      uS: { value: 0 },
      uT,
      uF: { value: 0 },
      uN: { value: 0 },
      uHot: { value: new THREE.Vector3(11, 10, 8.4) },
      uEnd: { value: new THREE.Vector3() },
      uY: { value: 1 },
      uR: { value: new THREE.Vector2() },
      uG: { value: new THREE.Vector2(1, 1) },
    };
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader:
          'varying vec2 vU; varying float vZ; varying vec2 vW; void main(){ vU = uv; vW = position.xz; vec4 v = viewMatrix * vec4( position, 1.0 ); vZ = - v.z; gl_Position = projectionMatrix * v; }',
        fragmentShader: frag,
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 6;
    G.view.fxScene.add(m);
    pool.push({ m, u, pos, uv, n: 0, p: Array.from({ length: KEEP }, () => new Float32Array(9)), busy: false, live: false }); // a point: time, hilt (angle, distance, height), tip (the same), where he stood x z
  }
  const A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    M = new THREE.Vector3(),
    a3 = [0, 0, 0],
    b3 = [0, 0, 0];
  const cr = (a, b, c, d, t) => {
    const t2 = t * t,
      t3 = t2 * t;
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  };
  const near = (x, ref) => {
    while (x - ref > Math.PI) x -= Math.PI * 2;
    while (x - ref < -Math.PI) x += Math.PI * 2;
    return x;
  };
  const far = (b, c) => {
    const m = (b[5] + c[5]) * 0.5;
    return Math.hypot((b[4] - c[4]) * m, b[5] - c[5], b[6] - c[6]) + Math.hypot(b[7] - c[7], b[8] - c[8]) * 0.5;
  };
  // o: 1 = hilt, 4 = tip. Round him where that makes sense, straight where the point goes past his middle
  const point = (P, n, i, q, o, r3) => {
    const a = P[i ? i - 1 : 0],
      b = P[i],
      c = P[i + 1],
      d = P[i + 2 < n ? i + 2 : n - 1],
      mx = b[7] + (c[7] - b[7]) * q,
      mz = b[8] + (c[8] - b[8]) * q;
    r3[1] = cr(a[o + 2], b[o + 2], c[o + 2], d[o + 2], q);
    if (b[o + 1] > 0.35 && c[o + 1] > 0.35 && Math.abs(b[o] - c[o]) < 2.5) {
      const w = cr(a[o], b[o], c[o], d[o], q),
        r = Math.max(0.1, cr(a[o + 1], b[o + 1], c[o + 1], d[o + 1], q));
      r3[0] = mx + Math.cos(w) * r;
      r3[2] = mz + Math.sin(w) * r;
    } else {
      const p = 1 - q;
      r3[0] = mx + Math.cos(b[o]) * b[o + 1] * p + Math.cos(c[o]) * c[o + 1] * q;
      r3[2] = mz + Math.sin(b[o]) * b[o + 1] * p + Math.sin(c[o]) * c[o + 1] * q;
    }
  };
  // a thrust draws no arc but a lance of light: from where it began to just before the point, sharp at both ends, a few fine lines beside it. When the thrust is over the light runs out at its point
  const lances = [],
    quad = new THREE.PlaneGeometry(1, 1),
    HOLD = 0.14;
  quad.translate(0.5, 0, 0);
  const lfrag =
    DEPTH_GLSL +
    AIR_GLSL +
    /* glsl */ `varying vec2 vU; varying float vZ; uniform vec3 uCol; uniform float uK; uniform float uS; uniform float uP; uniform float uL; uniform float uY;
    void main() { float y = ( vU.y * 2.0 - 1.0 ) * uY, from = uP * uP * 0.96, x = ( vU.x - from ) / ( 1.0 - from ); if ( x <= 0.0 ) discard;
      float head = smoothstep( 0.0, 1.0, ( 1.0 - x ) * uL / 0.75 ), w = max( 1e-3, 0.34 * pow( x, 0.75 ) * head * ( 1.0 - 0.55 * uP ) ), d = y / w, core = exp( - d * d * 5.0 ), glow = exp( - d * d * 0.9 ) * 0.22;
      float row = n( vec2( y * 11.0 + uS, x * 1.7 + uS ) ), side = smoothstep( 0.62, 0.92, row ) * smoothstep( 1.0, 0.55, abs( y ) ) * smoothstep( 0.10, 0.34, abs( y ) ) * smoothstep( 0.25, 0.6, x ) * smoothstep( 1.0, 0.8, x + abs( y ) * 0.16 ) * ( 1.0 - uP );
      vec3 hot = uHot, c = mix( uEnd, mix( uCol, hot, smoothstep( 0.45, 0.95, x ) ), smoothstep( 0.05, 0.5, x ) ); float k = softDepth( vZ, 0.10 ) * uK * smoothstep( 1.0, 0.75, uP );
      vec3 o = c * ( core * 0.24 + glow * 0.16 ) + mix( uCol, hot, 0.6 ) * side * 0.05; float al = core * 0.42 + glow * 0.2 + side * 0.09, ay = abs( y ), m = x * uL, end = smoothstep( 0.0, 0.12, x ) * smoothstep( 1.0, 0.75, uP );
      if ( uF == 1 ) { float t = uT * 6.5; vec2 q = vec2( m * 1.9 + t * 0.9, y * 2.6 + uS ); float f = n( q ) * 0.6 + n( q * 2.2 + t * 0.6 ) * 0.4, v = smoothstep( 0.0, 0.34, f - 0.14 - ay * 0.52 - ( 1.0 - x ) * 0.34 ) * end * head; o += burn( v * x ) * v * 0.12 * uN; al += v * 0.36 * uN; }
      else if ( uF == 2 ) { vec2 q = vec2( m * 1.3 + uT * 0.8, y * 2.0 + uS ); float f = n( q ) * 0.6 + n( q * 2.3 ) * 0.4, v = smoothstep( 0.30, 0.60, f + 0.26 - ay * 0.40 - ( 1.0 - x ) * 0.22 ) * end * head, rim = v * ( 1.0 - v ) * 4.0; o = o * ( 1.0 - 0.3 * v * uN ) + uCol * ( v * 0.016 + rim * 0.062 ) * uN; al += v * 0.46 * uN; }
      else if ( uF == 3 ) { float v = ( dots( vec2( m * 3.2 + uS, y * 2.6 ) ) + 0.7 * dots( vec2( m * 6.4, y * 5.0 + uS ) ) ) * smoothstep( 1.4, 0.7, ay ) * end * head; o += mix( uCol, hot, 0.45 ) * v * 0.42 * uN; al += v * 0.2 * uN; }
      else if ( uF == 4 ) { float v = 0.0; for ( int i = 1; i <= 2; i ++ ) { float j = float( i ), e = ( ay - 0.30 * j * smoothstep( 0.0, 0.3, x ) ) / 0.026; v += exp( - e * e ) * smoothstep( 0.05 + 0.12 * j, 0.4 + 0.12 * j, x ) * smoothstep( 1.0 - 0.10 * j, 0.96 - 0.10 * j, x ) * ( 1.0 - 0.25 * j ); } o += mix( uCol, hot, 0.5 * x ) * v * 0.22 * end * uN; al += v * 0.3 * end * uN; }
      else if ( uF == 5 ) { float g = m / 0.26, i5 = abs( fract( ( floor( g ) + 0.5 ) / 5.0 ) - 0.5 ), big = step( i5, 0.12 ), on = smoothstep( 0.075 + 0.05 * big, 0.02, abs( fract( g ) - 0.5 ) ), v = on * smoothstep( 0.42 + 0.42 * big, 0.36 + 0.42 * big, ay ) * smoothstep( 0.12, 0.35, x ) * step( x, 0.93 ); o += mix( uCol, hot, 0.5 ) * v * 0.26 * end * uN; al += v * 0.42 * end * uN; }
      else if ( uF == 6 ) { float x2 = clamp( x * 1.28 - 0.06, 0.0, 1.0 ), w2 = max( 1e-3, 0.20 * pow( x2, 0.75 ) * smoothstep( 0.0, 1.0, ( 1.0 - x2 ) * uL / 0.75 ) ), e = ( ay - 0.62 ) / w2, v = exp( - e * e * 5.0 ) + 0.18 * exp( - e * e * 0.9 ); o += mix( uCol, hot, 0.7 * x ) * v * 0.20 * end * uN; al += v * 0.34 * end * uN; }
      else if ( uF == 7 ) { float t = uT * 3.0, s1 = n( vec2( y * 5.0 + uS, m * 0.6 + t ) ), s2 = n( vec2( y * 11.0 - uS, m * 1.1 + t * 1.6 ) ), v = smoothstep( 0.40, 0.85, s1 * 0.65 + s2 * 0.35 ) * smoothstep( 1.4 * x + 0.1, 0.5 * x, ay ) * end * head; o = o * ( 1.0 - 0.25 * uN ) + uCol * v * 0.085 * uN; al += v * 0.16 * uN; }
      else if ( uF == 8 ) { float v = smoothstep( 1.0, 0.45, ay / max( 0.05, 1.05 * pow( x, 0.6 ) * head ) + ( row - 0.5 ) * 0.7 ) * end; o *= 1.0 - 0.75 * v * uN * ( 1.0 - core ); al = max( al, v * 0.84 * uN ); }
      else if ( uF == 9 ) { float b = 0.95 * min( x * 2.2, ( 1.0 - x ) * uL * 0.9 ), e = ( ay - min( b, 0.9 ) ) / 0.035, rim = exp( - e * e ), v = step( ay, min( b, 0.9 ) ), f = abs( fract( m * 0.5 + y * 0.6 + uS ) - 0.5 ), g = smoothstep( 0.20, 0.0, f ); o += uCol * ( v * ( 0.018 + 0.05 * g ) + rim * 0.16 ) * end * uN; al += ( v * 0.18 + rim * 0.25 ) * end * uN; }
      gl_FragColor = vec4( o * k, clamp( al * k, 0.0, 0.88 ) ); }`;
  for (let i = 0; i < 5; i++) {
    const u = {
      ...depthUniforms(G.view),
      uCol: { value: new THREE.Color() },
      uK: { value: 1 },
      uT,
      uF: { value: 0 },
      uN: { value: 0 },
      uHot: { value: new THREE.Vector3(11, 10, 8.4) },
      uEnd: { value: new THREE.Vector3() },
      uY: { value: 1 },
      uS: { value: i * 13.7 },
      uP: { value: 0 },
      uL: { value: 1 },
      uA: { value: new THREE.Vector3() },
      uB: { value: new THREE.Vector3() },
      uW: { value: 1 },
    };
    const m = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        fragmentShader: lfrag,
        vertexShader:
          'varying vec2 vU; varying float vZ; uniform vec3 uA; uniform vec3 uB; uniform float uW; void main(){ vU = vec2( position.x, position.y + 0.5 ); vec3 a = ( viewMatrix * vec4( uA, 1.0 ) ).xyz, b = ( viewMatrix * vec4( uB, 1.0 ) ).xyz, p = mix( a, b, position.x ), d = b - a; vec2 n = normalize( vec2( - d.y, d.x ) + 1e-5 ); p.xy += n * position.y * uW; vZ = - p.z; gl_Position = projectionMatrix * vec4( p, 1.0 ); }',
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 6;
    G.view.fxScene.add(m);
    lances.push({ m, u, from: new THREE.Vector3(), busy: false, live: false, t: 0 });
  }
  const stab = (l, first) => {
    l.base.getWorldPosition(A);
    l.tip.getWorldPosition(B);
    M.copy(B).sub(A).normalize();
    if (first) l.from.copy(A).addScaledVector(M, -0.5);
    l.u.uB.value.copy(B).addScaledVector(M, 0.32);
    const L = Math.max(0, A.copy(l.u.uB.value).sub(l.from).dot(M));
    l.u.uA.value.copy(l.u.uB.value).addScaledVector(M, -L);
    l.u.uL.value = L;
    l.m.visible = L > 0.9;
  }; // it always lies in the line of the weapon
  // look: {f, n}: what the family of his powers does to the air (see AIR), n how strongly 0..1
  const dress = (u, col, look) => {
    const [r, g, b] = col,
      m = Math.max(r, g, b);
    u.uF.value = look?.f || 0;
    u.uN.value = look?.n || 0;
    const q = look ? look.n : 0,
      w = 1 - 0.62 * q;
    if (r > g * 2.5 && r > b * 2.5 && !look) u.uHot.value.set(11, 4.0, 1.6); /* the enemy's steel burns, ours shines */
    else u.uHot.value.set(11 * w + r * 0.68 * q, 10 * w + g * 0.68 * q, 8.4 * w + b * 0.68 * q);
    if (r >= m && g > b * 2) u.uEnd.value.set(r * 0.85, g * 0.42, b * 0.32);
    else u.uEnd.value.set(r * 0.5, g * 0.5, b * 0.6);
  };
  return {
    uT,
    pool,
    /** a thrust: base and tip as below, w: how broad (metres). stop() when it is over */
    lance(base, tip, col, k = 1, w = 0.9, look = null) {
      const l = lances.find((q) => !q.busy);
      if (!l) return { stop() {} };
      Object.assign(l, { base, tip, busy: true, live: true, t: 0, hit: -1, k });
      l.u.uCol.value.set(col[0], col[1], col[2]);
      l.u.uK.value = k;
      const wide = look ? 1.75 : 1;
      l.u.uW.value = l.w = w * wide;
      l.u.uY.value = wide;
      dress(l.u, col, look);
      l.u.uP.value = 0;
      l.u.uS.value = seed = (seed + 7.31) % 97;
      stab(l, true);
      return {
        stop() {
          l.live = false;
        },
        land() {
          if (l.hit < 0) l.hit = 0;
        },
      };
    },
    /** base and tip: Object3D on the weapon, root: whoever swings it. reach: a fist pushes the air in front of it, the arc lies this far out. Call stop() when the blow is over; the ribbon dies by itself */
    start(base, tip, col, k = 1, root = null, reach = 0, look = null) {
      const t = pool.find((p) => !p.busy);
      if (!t) return { stop() {} };
      t.busy = t.live = true;
      t.off = 0;
      t.base = base;
      t.tip = tip;
      t.root = root;
      t.reach = reach;
      t.n = 0;
      t.u.uCol.value.set(col[0], col[1], col[2]);
      t.u.uK.value = t.k = k;
      t.over = look?.f === 1 ? 0.42 : 0.16;
      t.life = look && look.f < 3 ? 0.32 : LIFE;
      t.u.uY.value = 0.862 * (1 + t.over);
      dress(t.u, col, look);
      t.u.uS.value = seed = (seed + 7.31) % 97;
      return {
        stop() {
          t.live = false;
        },
      };
    },
    update(dt, rdt = dt) {
      uT.value += dt;
      if (dt > 0)
        for (const l of lances)
          if (l.busy) {
            if (l.live) stab(l, false);
            else if ((l.t += dt) >= HOLD) {
              l.busy = l.m.visible = false;
            }
            l.u.uP.value = Math.min(1, l.t / HOLD);
          }
      // it has gone into somebody: one picture at full strength, then the light draws itself together (in real time, everything else stands still) and you see him fold over the point
      for (const l of lances)
        if (l.busy && l.hit >= 0) {
          const q = Math.min(1, Math.max(0, l.hit - 0.012) / 0.034),
            s = q * q * (3 - 2 * q);
          l.hit += rdt;
          l.u.uW.value = l.w * (1 - 0.74 * s);
          l.u.uK.value = l.k * (1 - 0.66 * s);
        }
      for (const t of pool) {
        if (!t.busy) continue;
        const P = t.p;
        if (dt > 0) {
          let d = 9;
          const l = P[0];
          if (t.live) {
            t.base.getWorldPosition(A);
            t.tip.getWorldPosition(B);
            if (t.root) t.root.getWorldPosition(M);
            else M.set(0, 0, 0);
            if (t.n && t.root && Math.hypot(M.x - l[7], M.z - l[8]) > 1.6)
              t.n = 0; /* he is somewhere else all at once: no light between here and there */
            if (t.reach) {
              const hx = B.x - M.x,
                hz = B.z - M.z,
                q = Math.hypot(hx, hz) || 1,
                r = Math.max(q, t.reach);
              A.set(M.x + (hx / q) * (r - 1.15), B.y, M.z + (hz / q) * (r - 1.15));
              B.set(M.x + (hx / q) * r, B.y, M.z + (hz / q) * r);
            }
            if (t.n) d = Math.hypot(B.x - l[7] - Math.cos(l[4]) * l[5], B.y - l[6], B.z - l[8] - Math.sin(l[4]) * l[5]);
          }
          const age = dt * Math.min(1, Math.max(0.12, d / 0.08));
          for (let i = 0; i < t.n; i++) P[i][0] += age; // the blow stops for a moment when it lands: its light stops with it
          if (t.live) {
            if (d > 0.03) {
              const q = P.pop(),
                hx = A.x - M.x,
                hz = A.z - M.z,
                tx = B.x - M.x,
                tz = B.z - M.z;
              let wh = Math.atan2(hz, hx),
                wt = Math.atan2(tz, tx);
              if (t.n) {
                wh = near(wh, l[1]);
                wt = near(wt, l[4]);
              }
              P.unshift(q);
              q[0] = 0;
              q[1] = wh;
              q[2] = Math.hypot(hx, hz);
              q[3] = A.y;
              q[4] = wt;
              q[5] = Math.hypot(tx, tz);
              q[6] = B.y;
              q[7] = M.x;
              q[8] = M.z;
              t.n = Math.min(KEEP, t.n + 1);
            }
          }
          while (t.n && P[t.n - 1][0] > t.life + 0.05) t.n--;
          if (t.live) t.u.uR.value.set(M.x, M.z);
        }
        if (t.n < 2) {
          t.m.visible = false;
          if (!t.live) t.busy = false;
          continue;
        }
        // across: from a good hand's breadth inside (a spear has a short blade, its sweep is wider) to a little outside the tip
        let v = 0,
          run = 0,
          all = 1e-4,
          span = 0;
        t.off = t.live ? 0 : t.off + dt;
        const eat = Math.min(0.8, t.off * 8);
        for (let i = 0; i + 1 < t.n; i++) all += far(P[i], P[i + 1]); // old and young is a matter of the way, not of the number of points
        for (let i = 0; i + 1 < t.n; i++) {
          const N = i + 2 === t.n ? SUB + 1 : SUB,
            t0 = P[i][0],
            t1 = P[i + 1][0],
            s0 = run;
          run += far(P[i], P[i + 1]);
          for (let k = 0; k < N; k++) {
            const f = k / SUB;
            point(P, t.n, i, f, 1, a3);
            point(P, t.n, i, f, 4, b3);
            const u = Math.min(1, (s0 + (run - s0) * f) / all),
              w = Math.min(eat > 0 ? Math.min(1, u / eat) : 1, t.reach ? Math.min(1, u / 0.22) : 1),
              a = 1 - (1 - Math.min(1, (t0 + (t1 - t0) * f) / t.life)) * (1 - u * u * (3 - 2 * u)) * w * w,
              o = v * 6,
              q = v * 4;
            let dx = b3[0] - a3[0],
              dy = b3[1] - a3[1],
              dz = b3[2] - a3[2];
            const L = Math.hypot(dx, dy, dz) || 1,
              W = Math.max(0.9, L * 1.1) / L,
              O = t.over;
            if (L * W > span) span = L * W;
            dx *= W;
            dy *= W;
            dz *= W;
            t.pos[o] = b3[0] - dx;
            t.pos[o + 1] = b3[1] - dy;
            t.pos[o + 2] = b3[2] - dz;
            t.pos[o + 3] = b3[0] + dx * O;
            t.pos[o + 4] = b3[1] + dy * O;
            t.pos[o + 5] = b3[2] + dz * O;
            t.uv[q] = a;
            t.uv[q + 1] = 0;
            t.uv[q + 2] = a;
            t.uv[q + 3] = 1;
            v++;
          }
        }
        t.u.uG.value.set(Math.max(1, Math.pow(span / 1.45, 0.68)), Math.max(1, all / 4.2));
        {
          const s = Math.min(1, Math.max(0, (all / span - 0.38) / 0.75));
          t.u.uK.value = t.k * s * s * (3 - 2 * s);
        }
        /* it has only just begun: no light yet, or one sees a little box */ const g = t.m.geometry;
        g.setDrawRange(0, (v - 1) * 6);
        g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true;
        t.m.visible = true;
      }
    },
    clear() {
      for (const t of pool) {
        t.busy = t.live = false;
        t.n = 0;
        t.m.visible = false;
      }
      for (const l of lances) l.busy = l.live = l.m.visible = false;
    },
  };
}

/** Shots, beams, shafts: ribbons between two points that always face the camera. Light that flies has a point and a tail, light that lies there tears into fibres while it goes out: nothing here has a cut-off end.
    One thin white-hot thread in the middle, a sheath of moving fibres around it, a breath of glow. It takes a little of the ground away under it, so that it keeps its colour on white marble */
export function createStreaks(G, N = 48) {
  const geo = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1, 8, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const at = ['s0', 's1', 's2', 's3'].map((n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(n, a);
    return a;
  });
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...depthUniforms(G.view) },
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute vec4 s0; attribute vec4 s1; attribute vec4 s2; attribute vec4 s3; varying vec2 vU; varying vec4 vC; varying vec4 vI; varying vec3 vD;
      void main() { vC = s2; vI = vec4( s3.xyz, s1.w ); vec3 a = ( viewMatrix * vec4( s0.xyz, 1.0 ) ).xyz, b = ( viewMatrix * vec4( s1.xyz, 1.0 ) ).xyz, d = b - a; float l = max( length( d ), 1e-3 ), W = max( s0.w, 0.01 ), more = s1.w < 1.5 ? W * 0.45 : 0.0;
        b += d / l * more; d = b - a; vD = vec3( l + more, W, 0.0 ); vU = vec2( position.x + 0.5, position.y * 2.0 ); vec3 p = a + d * vU.x; vec2 n = normalize( vec2( - d.y, d.x ) + 1e-5 ); p.xy += n * position.y * W; vD.z = - p.z; gl_Position = projectionMatrix * vec4( p, 1.0 ); }`,
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `varying vec2 vU; varying vec4 vC; varying vec4 vI; varying vec3 vD; // vI: how old 0..1, seed, seconds, kind. vD: length, width in metres, depth
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() {
        float x = vU.x, y = vU.y, ay = abs( y ), L = vD.x, W = vD.y, m = x * L, r = L - m, ym = ay * W * 0.5, age = vI.x, sd = vI.y, t = vI.z, live = 1.0 - age; // m: metres from the start, r: to the end, ym: beside the middle
        float top = max( vC.r, max( vC.g, vC.b ) ); vec3 col = vC.rgb / top, hot = mix( col, vec3( 1.0 ), 0.62 ) * top, o = vec3( 0.0 ); /* the sheath keeps its colour: it must never be brighter than the colour can bear */ float al = 0.0, u = m / W, thin = W > 8.0 ? W * 0.03 : min( W * 0.07, 0.036 );
        if ( vI.w < 1.5 ) { // it flies: a round nose, white-hot, and a tail of fibres that tear off behind
          float env = sqrt( clamp( r / ( W * 0.42 ), 0.0, 1.0 ) ) * pow( x, 0.75 ), cw = thin * ( 0.35 + env ), core = exp( - ym * ym / ( cw * cw ) ) * smoothstep( 0.0, 0.25, r / W ), iw = W * 0.15 * env + 0.01, inner = exp( - ym * ym / ( iw * iw ) ) * smoothstep( 0.0, 0.3, r / W ), v = n( vec2( y * 4.5 + sd, u * 0.9 - t * 15.0 ) ) * 0.62 + n( vec2( y * 10.0 - sd, u * 1.7 - t * 24.0 ) ) * 0.38;
          float body = smoothstep( 1.0, 0.15, ym / ( W * 0.5 * env + 1e-3 ) ), tear = smoothstep( 0.02, 0.42, v + body * 0.35 - ( 1.0 - x ) * 0.95 ), g = length( vec2( r - W * 0.45, ym ) ) / ( W * 0.45 ), head = exp( - g * g * 3.2 );
          o = hot * core * x * x * 0.45 + col * inner * x * 1.1 + col * body * tear * ( 0.16 + 2.2 * v * v * v ) * x + ( hot * 0.30 + col ) * head * head * 0.9 + col * exp( - g * g * 1.6 ) * 0.30 * smoothstep( 1.0, 0.5, ay ) * smoothstep( 0.0, 0.30, r / W ); al = clamp( body * tear * 0.45 * x + head * 0.5 + inner * 0.5 * x, 0.0, 0.85 );
        } else if ( vI.w < 2.5 ) { // it lies there: sharp at both ends, and while it goes out the sheath tears and only the thread is left
          float env = pow( clamp( m / min( 2.2 * W, L * 0.35 ), 0.0, 1.0 ), 0.65 ) * pow( clamp( r / min( 1.3 * W, L * 0.25 ), 0.0, 1.0 ), 0.55 ), cw = thin * ( 0.25 + env ) * ( 1.0 - 0.6 * age ), core = exp( - ym * ym / ( cw * cw ) ) * smoothstep( 0.0, 0.05, env ), iw = min( W * 0.16, 0.16 + W * 0.03 ) * env * ( 1.0 - 0.8 * age ) + 0.01, inner = exp( - ym * ym / ( iw * iw ) );
          float s = y * ( 1.0 - 0.35 * age ), v = n( vec2( s * 4.2 + sd, u * 0.34 - t * 9.0 ) ) * 0.55 + n( vec2( s * 11.0 - sd, u * 0.62 - t * 15.0 ) ) * 0.45, q = ym / ( W * 0.5 * env + 1e-3 ), body = smoothstep( 1.0, 0.05, q ), cut = 0.27 + age * 0.90, tear = smoothstep( cut, cut + 0.30, v * 0.95 + body * 0.30 );
          float run = 0.75 + 0.6 * exp( - pow( fract( u * 0.11 - t * 3.6 + sd ) * 6.0 - 3.0, 2.0 ) );
          o = hot * core * 0.50 * run * ( 0.25 + 0.75 * live ) * smoothstep( 1.0, 0.75, age ) + col * inner * 1.15 * live + col * body * tear * ( 0.10 + 2.9 * v * v * v ) * ( 0.35 + 0.65 * live ) + col * exp( - q * q * 1.6 ) * 0.16 * live * live * smoothstep( 1.0, 0.7, ay ); al = clamp( ( body * tear * 0.55 + inner * 0.5 ) * live, 0.0, 0.85 );
        } else { // it stands on the floor and is gone before it reaches its end
          float foot = smoothstep( 0.0, 0.30, u ) * 0.65 + 0.35, up = pow( 1.0 - x, 1.7 ), v = n( vec2( y * 5.0 + sd, u * 0.5 - t * 1.6 ) ) * 0.6 + n( vec2( y * 13.0 - sd, u * 0.9 - t * 2.6 ) ) * 0.4, b = exp( - y * y * 5.0 / ( foot * foot ) ) * smoothstep( 1.0, 0.7, ay ) * smoothstep( 0.0, 0.10, u + 0.02 + 0.10 * ( 1.0 - ay ) );
          o = ( col * b * ( 0.5 + 3.4 * v * v ) + hot * exp( - y * y * 160.0 ) * 0.12 ) * up * pow( live, 1.5 ) * smoothstep( 0.0, 0.07, age + 0.01 ); al = 0.0;
        }
        float k = clamp( sceneZ() - vD.z + 0.3, 0.0, 1.0 ) * vC.a; gl_FragColor = vec4( o * k, clamp( al * min( k, 1.0 ), 0.0, 0.85 ) ); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  G.view.fxScene.add(mesh);
  const list = [];
  let seed = 0;
  return {
    /** kind 1: it flies (nose at b, tail at a); 2: beam, all along; 3: a shaft that stands on a and is gone before it reaches b */
    add(o) {
      const h = {
        a: [0, 0, 0],
        b: [0, 0, 0],
        w: 0.5,
        col: [1, 1, 1],
        k: 1,
        kind: 1,
        life: Infinity,
        t: 0,
        seed: (seed = (seed + 7.31) % 97),
        ...o,
      };
      list.push(h);
      return h;
    },
    remove(h) {
      const i = list.indexOf(h);
      if (i >= 0) list.splice(i, 1);
    },
    update(dt) {
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const h = list[i];
        h.t += dt;
        if (h.t >= h.life) {
          list.splice(i, 1);
          continue;
        }
        if (n >= N) continue;
        at[0].setXYZW(n, h.a[0], h.a[1], h.a[2], h.w);
        at[1].setXYZW(n, h.b[0], h.b[1], h.b[2], h.kind);
        at[2].setXYZW(n, h.col[0], h.col[1], h.col[2], h.k);
        at[3].setXYZW(n, h.life === Infinity ? 0 : h.t / h.life, h.seed, h.t, 0);
        n++;
      }
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n) for (const a of at) a.needsUpdate = true;
    },
    clear() {
      list.length = 0;
    },
  };
}
