// What a fight leaves behind on the floor: cracks, soot, cuts, light. They stay until the room is gone.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export const CRACK = 0,
  SCORCH = 1,
  CUT = 2,
  LIGHT = 3,
  RING = 4,
  TILE = 5,
  SPLIT = 6;
export function createDecals(G, N = 96) {
  const geo = new THREE.InstancedBufferGeometry(),
    b = new THREE.BoxGeometry(1, 1, 1);
  geo.index = b.index;
  geo.setAttribute('position', b.attributes.position);
  const A = ['d0', 'd1', 'd2'].map((n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(n, a);
    return a;
  });
  geo.instanceCount = N;
  const uT = { value: 0 },
    uGround = { value: new THREE.Vector4(0, 0, 0, 1) },
    uGrain = { value: new THREE.Vector3(1, 0, 0) },
    uRug = { value: new THREE.Vector4(0, 0, 0, 0) },
    uDark = { value: 0 };
  for (let i = 0; i < N; i++) A[1].setX(i, -1e3);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...depthUniforms(G.view), uT, uGround, uGrain, uRug, uDark },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute vec4 d0; attribute vec4 d1; attribute vec4 d2; varying vec4 v0; varying vec4 v1; varying vec4 v2; uniform float uT;
      void main() { v0 = d0; v1 = d1; v2 = d2; float t = uT - d1.x; if ( t < 0.0 || t > d1.y ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; } vec3 p = vec3( d0.x, 0.0, d0.y ) + position * vec3( d0.z * 2.0, 0.8, d0.z * 2.0 ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `varying vec4 v0; varying vec4 v1; varying vec4 v2; uniform float uT; uniform float uDark; /* blindfolded */ uniform vec3 uGrain; uniform vec4 uRug; /* a carpet on another floor: middle, half its size */ uniform vec4 uGround; /* what is under the floor: earth, wood, stone; w: how deep it breaks */
      vec2 h2( vec2 p ) { return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ).x, h2( i + vec2( 1, 0 ) ).x, f.x ), mix( h2( i + vec2( 0, 1 ) ).x, h2( i + vec2( 1, 1 ) ).x, f.x ), f.y ); }
      float vor( vec2 p ) { vec2 i = floor( p ), f = fract( p ); float a = 9.0, b = 9.0; for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 o = vec2( x, y ), r = o + h2( i + o ) - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d; } return sqrt( b ) - sqrt( a ); }
      float splitT( float x, float t ) { return smoothstep( 1.0, 0.62, abs( x ) ) * smoothstep( x - 0.15, x + 0.02, t * 9.0 - 1.0 ); }
      float splitY( vec2 p, float R ) { return abs( p.y * R + ( n( vec2( p.x * R * 0.55, v1.w + 3.0 ) ) - 0.5 ) * min( 1.3, R * 0.16 ) + ( n( vec2( p.x * R * 2.6, v1.w ) ) - 0.5 ) * 0.22 + ( n( vec2( p.x * R * 9.0, v1.w + 7.0 ) ) - 0.5 ) * 0.06 ); }
      float splitW( float x, float R, float t ) { return ( 0.045 + 0.23 * n( vec2( x * R * 0.9, v1.w + 11.0 ) ) ) * splitT( x, t ); }
      void main() {
        vec3 S = sceneP(); if ( S.y > 0.3 || S.y < -0.4 ) discard; vec2 p = ( S.xz - v0.xy ) / v0.z; float r = length( p ); if ( r > 1.0 ) discard; float c = cos( v0.w ), s = sin( v0.w ); p = mat2( c, s, - s, c ) * p;
        float t = uT - v1.x, k = t / v1.y; int ty = int( v1.z + 0.5 ); float fade = ( 1.0 - smoothstep( 0.8, 1.0, k ) ) * smoothstep( 0.3, 0.1, S.y ); if ( S.y > 0.05 ) { vec3 sn = cross( dFdx( S ), dFdy( S ) ); fade *= smoothstep( 0.5, 0.8, abs( sn.y ) / ( length( sn ) + 1e-9 ) ); }      // not on the sides of what stands there
        float gz = abs( S.x - uRug.x ) < uRug.z && abs( S.z - uRug.y ) < uRug.w ? 3.0 : uGrain.z; float a = 0.0, lipK = 0.0; vec3 col = vec3( 0.0 );
        if ( ty == ${CRACK} ) { // plates burst outwards from the blow
          float grow = 1.0 - exp( - t * 26.0 ); float w = r + 0.10 * ( n( p * 7.0 + v1.w ) - 0.5 ); float ang = atan( p.y, p.x ); float rays = abs( sin( ang * ( 3.0 + floor( v1.w * 0.03 ) ) + n( p * 3.0 + v1.w ) * 3.4 + v1.w ) ); float ray = 1.0 - smoothstep( 0.0, 0.055 / ( w + 0.10 ), rays ); ray *= smoothstep( 1.0, 0.25, w / grow );
          vec2 pg = p * 4.6; if ( gz > 0.5 && gz < 2.5 ) { vec2 q = S.xz - v0.xy, gr = gz > 1.5 ? vec2( 0.7071, fract( v1.w ) > 0.5 ? 0.7071 : -0.7071 ) : uGrain.xy; q = vec2( dot( q, gr ), dot( q, vec2( - gr.y, gr.x ) ) ); pg = vec2( q.x * 0.55, q.y * 4.2 ); ray *= 0.25; }      // wood splits along its planks
          float v = vor( pg + v1.w ), wd = mix( 0.095, 0.028, smoothstep( 0.05, 0.75, w ) ), reach = smoothstep( 0.80 * grow, 0.16, w ); float net = ( 1.0 - smoothstep( wd * 0.25, wd, v ) ) * reach; float cr = clamp( ray + net, 0.0, 1.0 ) * mix( 1.0, 0.62, smoothstep( 0.1, 0.8, w ) ); float hole = smoothstep( 0.16, 0.05, w ); a = max( cr * 0.86, hole * 0.6 ) * v2.w; a = max( a, smoothstep( 0.75, 0.0, w ) * 0.16 * v2.w );
          vec2 gv = vec2( dFdx( v ), dFdy( v ) ); float lip = ( 1.0 - smoothstep( wd, wd * 2.4, v ) ) * smoothstep( wd * 0.8, wd, v ) * reach * dot( gv / ( length( gv ) + 1e-5 ), vec2( 0.55, -0.83 ) );
          float hot = ( exp( - t * 11.0 ) * 1.6 + 0.05 * exp( - t * 1.1 ) ) * ( gz > 0.5 && gz < 2.5 ? 0.22 : 1.0 ); /* stone glows for a moment, wood only splits */ col = v2.rgb * cr * hot * smoothstep( 0.95, 0.1, w ); a = max( a, - lip * 0.30 * v2.w ); lipK = max( lip, 0.0 ) * v2.w;
          if ( gz > 2.5 ) { vec2 dd = ( S.xz - v0.xy ) / max( length( S.xz - v0.xy ), 1e-3 ); float side = dot( dd, vec2( 0.64, 0.77 ) ), wall = smoothstep( 0.12, 0.36, w ) * smoothstep( 0.72, 0.40, w ), fold = pow( abs( sin( ang * 3.5 + n( p * 2.0 + v1.w ) * 3.0 ) ), 9.0 ) * smoothstep( 0.95, 0.35, w ) * smoothstep( 0.1, 0.3, w ); a = ( wall * max( - side, 0.0 ) * 0.62 + smoothstep( 0.42, 0.0, w ) * 0.30 + fold * 0.16 ) * v2.w; lipK = ( wall * max( side, 0.0 ) * 1.3 + fold * 0.25 ) * v2.w; col = v2.rgb * exp( - t * 12.0 ) * 0.7 * smoothstep( 0.8, 0.1, w ); } }      // cloth does not crack, it dents      // the edge towards the light shines, the other one lies in shadow
        else if ( ty == ${SCORCH} ) { float m = n( p * 3.1 + v1.w ) * 0.6 + n( p * 8.0 + v1.w ) * 0.4; a = smoothstep( 1.0, 0.2, r + ( m - 0.5 ) * 0.7 ) * v2.w * 0.85; float vv = vor( p * 9.0 + v1.w ); float seam = 1.0 - smoothstep( 0.02, 0.11, vv ); col = v2.rgb * seam * smoothstep( 0.45, 0.75, n( p * 5.0 + v1.w ) + 0.25 * exp( - t * 2.0 ) ) * smoothstep( 0.75, 0.15, r ) * ( 0.10 * exp( - t * 0.8 ) + 0.55 * exp( - t * 5.0 ) ); }
        else if ( ty == ${CUT} ) { // the blade went through the floor: a long shallow arc around whoever struck, chipped at its edge, and for a moment there is heat in it
          float x = p.x, e = 1.0 - x * x, y = p.y - 0.15 * ( x * x - 0.33 ) + 0.012 * ( n( vec2( x * 13.0, v1.w ) ) - 0.5 ), w = 0.021 * e * ( 0.45 + 1.0 * n( vec2( x * 27.0, v1.w + 5.0 ) ) ), l = ( 1.0 - smoothstep( w * 0.5, w + 0.009, abs( y ) ) ) * step( abs( x ), 0.97 );
          a = l * v2.w * 0.85; lipK = ( 1.0 - smoothstep( 0.0, 0.016, abs( y - w - 0.012 ) ) ) * e * 0.8 * v2.w; col = v2.rgb * l * exp( - t * 6.5 ) * 0.42 * smoothstep( -1.1, 0.6, x ); }
        else if ( ty == ${TILE} ) { // a slab of the floor gives way: 1 cracked, 2 in pieces, 3 gone, fire underneath. d0.w = which neighbours are broken, too (join), v2.w = state
          vec2 q = ( S.xz - v0.xy ) / v0.z; float e = 0.707 - max( abs( q.x ), abs( q.y ) ); if ( e < 0.0 ) discard; float st = v2.w, grow = 1.0 - exp( - t * 9.0 );
          int nb = int( v0.w + 0.5 ); vec4 sd = vec4( 0.707 + q.x, 0.707 - q.x, 0.707 + q.y, 0.707 - q.y ) + 9.0 * vec4( float( nb & 1 ), float( ( nb >> 1 ) & 1 ), float( ( nb >> 2 ) & 1 ), float( ( nb >> 3 ) & 1 ) );
          float eo = min( min( sd.x, sd.y ), min( sd.z, sd.w ) ), pn = smoothstep( 0.0, 0.11, eo - 0.07 * n( S.xz * 1.3 ) );      // towards a whole slab the cracks close, towards a broken one they run on
          float cool = mix( 0.55 - 0.27 * uDark, 1.0, exp( - t * 0.14 ) );      // the fresh one glows, the old one only waits: a new red mark has to be the brightest thing on the floor
          vec2 g = S.xz * 0.62 + v1.w; vec2 ww = vec2( n( S.xz * 1.6 ), n( S.xz * 1.6 + 9.0 ) ) - 0.5; float v = vor( g + ww * 0.5 ), v3 = vor( S.xz * 1.7 + v1.w + ww * 0.6 );
          float w0 = max( 0.002, ( st < 1.5 ? 0.030 : 0.075 ) * grow * pn ); float c1 = 1.0 - smoothstep( w0 * 0.4, w0, v ); float c2 = ( st > 1.5 ? 1.0 : 0.35 ) * ( 1.0 - smoothstep( 0.02, 0.045, v3 ) ) * smoothstep( 0.35, 0.7, n( S.xz * 0.9 + 3.0 ) ) * pn; float cr = max( c1, c2 );
          float rim = smoothstep( 0.0, st > 2.5 ? 0.10 : 0.03, st > 2.5 ? e : eo ); a = cr * 0.92 * rim; col = v2.rgb * c1 * rim * ( exp( - t * 5.0 ) * 1.0 + ( st > 1.5 ? ( 0.30 + 0.12 * sin( uT * 3.0 + S.x ) ) * cool : 0.0 ) );
          if ( st > 1.5 && st < 2.5 ) { // in pieces: between them you look down into the fire that waits for it
            vec3 rd = normalize( S - uInvV[ 3 ].xyz ); vec2 sh = rd.xz / max( - rd.y, 0.25 ) * 0.36; float wall = 0.0, dp = 0.0; for ( int i = 1; i <= 3; i ++ ) { dp = float( i ) / 3.0; vec2 P = S.xz + sh * dp; vec2 w2 = vec2( n( P * 1.6 ), n( P * 1.6 + 9.0 ) ) - 0.5; if ( vor( P * 0.62 + v1.w + w2 * 0.5 ) > w0 * ( 1.0 - 0.25 * dp ) ) { wall = 1.0; break; } }
            vec2 Q = S.xz + sh; float m = n( Q * 2.7 + vec2( 0.0, uT * 0.20 ) ) * 0.62 + n( Q * 8.0 - uT * 0.3 ) * 0.38, heat = ( 0.75 + 0.25 * sin( uT * 2.1 + S.x * 0.7 ) ) * cool + 1.2 * exp( - t * 2.5 ); vec3 lava = mix( vec3( 0.40, 0.035, 0.008 ), mix( vec3( 3.0, 0.52, 0.06 ), vec3( 7.5, 3.0, 0.7 ), smoothstep( 0.60, 0.85, m ) ), smoothstep( 0.32, 0.64, m ) ) * heat, rock = vec3( 0.030, 0.025, 0.022 ) * ( 0.4 + n( S.xz * 9.0 ) ) + vec3( 1.6, 0.28, 0.04 ) * dp * dp * heat * 0.8;
            float c3 = 1.0 - smoothstep( w0 * 0.80, w0, v ); col = mix( lava, rock, wall ) * c3 + v2.rgb * c1 * exp( - t * 6.0 ) + vec3( 1.4, 0.26, 0.04 ) * exp( - max( v - w0, 0.0 ) * 16.0 ) * ( 1.0 - c3 ) * 0.10 * heat * pn; a = max( a, c3 ); }
          if ( st > 2.5 ) { // look down into it: march along the view ray until the wall or the ground
            vec3 cam = uInvV[ 3 ].xyz, rd = normalize( S - cam ); float edgeN = 0.10 + 0.16 * n( S.xz * 2.1 + 5.0 ); float open = smoothstep( edgeN - 0.02, edgeN, e * 2.0 * grow ); float deep = 2.3; vec3 P = S; float wall = 0.0, hitY = -deep;
            for ( int i = 0; i < 12; i ++ ) { P += rd * ( deep / 12.0 ) / max( - rd.y, 0.15 ); vec2 r2 = ( P.xz - v0.xy ) / v0.z; float ee = ( 0.707 - max( abs( r2.x ), abs( r2.y ) ) ) * 2.0; if ( ee < 0.10 + 0.16 * n( P.xz * 2.1 + 5.0 ) ) { wall = 1.0; hitY = P.y; break; } }
            float dep = clamp( - hitY / deep, 0.0, 1.0 );
            // a black skin that drifts and tears: the glow is only in the seams, and wherever it has just torn
            vec2 Q = P.xz, dr = vec2( uT * 0.070, - uT * 0.045 ), wv = vec2( n( Q * 0.9 + dr ), n( Q * 0.9 + 7.0 - dr ) ) - 0.5; float big = vor( Q * 0.72 + wv * 1.1 + dr ), fine = vor( Q * 2.3 + wv * 2.2 + 3.0 + dr * 1.7 ), warm = n( Q * 0.55 - dr * 1.3 + 4.0 );
            float hot = exp( - big * mix( 15.0, 5.0, warm * warm ) ) + 0.42 * exp( - fine * 13.0 ) * smoothstep( 0.25, 0.75, warm ), skin = n( Q * 5.0 + dr * 3.0 ) * 0.5 + n( Q * 15.0 + dr * 6.0 ) * 0.5; hot *= 0.82 + 0.18 * sin( uT * 1.7 + Q.x * 0.8 + Q.y );
            vec3 fire = vec3( 0.050, 0.030, 0.024 ) * ( 0.35 + skin ) + vec3( 0.80, 0.075, 0.010 ) * ( 0.06 + 0.50 * warm * skin ) + mix( vec3( 3.0, 0.42, 0.045 ), vec3( 8.0, 3.1, 0.62 ), smoothstep( 0.55, 1.05, hot ) ) * hot * hot;
            float str = n( vec2( ( P.x + P.z ) * 1.1, P.y * 7.0 ) ) * 0.55 + n( vec2( P.x + P.z, P.y ) * 6.5 ) * 0.45; vec3 rock = vec3( 0.050, 0.041, 0.038 ) * ( 0.25 + str * 1.3 ) + vec3( 1.7, 0.26, 0.035 ) * dep * dep * dep * ( 0.10 + 1.1 * str * str ); vec3 pit = wall > 0.5 ? rock : fire; col = mix( col, pit, open ); a = max( a, open ); col += vec3( 2.2, 0.5, 0.08 ) * exp( - max( edgeN - e * 2.0, 0.0 ) * 16.0 ) * 0.22 * ( 1.0 - open ) * smoothstep( 0.0, 0.05, e ) + v2.rgb * exp( - t * 4.0 ) * 0.4 * open; } }
        else if ( ty == ${SPLIT} ) { // one long crack: p.x runs along it. The stone is open: you look down along its walls, at the bottom it glows, and it cools
          float R = v0.z, heat = exp( - t * 1.5 ) + 0.30 * exp( - t * 0.16 ), flash = exp( - t * 13.0 ); vec3 rd = normalize( S - uInvV[ 3 ].xyz ); vec2 sh = mat2( c, s, - s, c ) * ( rd.xz / max( - rd.y, 0.25 ) ) / R;
          float w = splitW( p.x, R, t ), y = splitY( p, R ), tp = splitT( p.x, t ), gap = 1.0 - smoothstep( w * 0.82, w + 0.012, y ), deep = 0.0, wall = 0.0; vec2 q = p;
          for ( int i = 1; i <= 6; i ++ ) { deep = float( i ) / 6.0; q = p + sh * deep * 0.62; if ( splitY( q, R ) > splitW( q.x, R, t ) * ( 1.0 - 0.45 * deep ) ) { wall = 1.0; break; } }
          vec2 P = S.xz + rd.xz / max( - rd.y, 0.25 ) * 0.62; float m = n( P * 3.1 + vec2( 0.0, uT * 0.22 ) + v1.w ) * 0.62 + n( P * 9.0 - uT * 0.35 ) * 0.38;
          vec3 lava = mix( vec3( 0.42, 0.035, 0.008 ), mix( vec3( 3.4, 0.62, 0.07 ), vec3( 8.5, 3.6, 0.9 ), smoothstep( 0.62, 0.85, m ) ), smoothstep( 0.34, 0.66, m ) ) * heat;
          vec3 rock = vec3( 0.030, 0.025, 0.023 ) * ( 0.4 + n( vec2( ( q.x + q.y ) * R * 7.0, deep * 6.0 ) ) ) + vec3( 1.9, 0.34, 0.05 ) * deep * deep * heat * 0.8;
          float side = vor( S.xz * 1.5 + v1.w ), net = ( 1.0 - smoothstep( 0.012, 0.045, side ) ) * smoothstep( 1.25, 0.15, y ) * tp, lip = ( 1.0 - smoothstep( w, w * 1.7 + 0.09, y ) ) * tp;
          a = max( max( gap * 0.985, net * 0.6 ), lip * 0.5 * ( 0.4 + 0.6 * n( S.xz * 9.0 ) ) ) * v2.w; col = mix( lava, rock, wall ) * gap + v2.rgb * ( gap * flash * 0.9 + net * exp( - t * 7.0 ) * 0.35 + exp( - y * y * 5.0 ) * tp * ( 1.0 - gap ) * 0.035 * heat ); }
        else if ( ty == ${LIGHT} ) { float g = exp( - r * r * 3.6 ) - 0.027; col = v2.rgb * max( g, 0.0 ) * v2.w * ( 1.0 - k ); fade = 1.0; }
        else { float q = abs( r - ( 1.0 - ( 1.0 - k ) * ( 1.0 - k ) ) * 0.92 ); float w = 0.055 / v0.z; float g = exp( - q * q / ( w * w ) ) * 0.8 + 0.07 * exp( - q * q / ( w * w * 40.0 ) ); g *= 0.45 + 0.9 * n( vec2( atan( p.y, p.x ) * 6.0, v1.w + t * 2.0 ) ); float kk = 1.0 - k; col = v2.rgb * g * v2.w * kk * kk; fade = 1.0; }
        if ( ty == ${CRACK} || ty == ${SPLIT} || ty == ${CUT} ) { a *= uGround.w; col += uGround.rgb * a + vec3( 0.050, 0.046, 0.040 ) * lipK * uGround.w; }
        gl_FragColor = vec4( col * fade, a * fade );
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  G.view.fxScene.add(mesh);
  let head = 0;
  const was = new Map();
  return {
    uT,
    uGround,
    uGrain,
    uRug,
    /** light on the floor and the broken slabs of the king go out with the room (k: how much of it is left). Cracks and soot stay */
    dim(X, Z, k) {
      for (let i = 0; i < N; i++) {
        const ty = A[1].getZ(i),
          life = A[1].getY(i);
        if ((ty !== LIGHT && ty !== TILE) || life < 0 || Math.abs(A[0].getX(i) - X) > 15 || Math.abs(A[0].getY(i) - Z) > 15) continue;
        if (ty === TILE) {
          A[1].setY(i, k >= 1 ? 1e6 : (uT.value - A[1].getX(i)) / (1 - 0.2 * k));
          A[1].needsUpdate = true;
        } // its age stands where it fades (0.8 to 1 of its life): the pits of the king close while the hall sinks, they do not stand on the board and are gone in one picture
        else if (life > 1e5) {
          if (!was.has(i)) was.set(i, A[2].getW(i));
          A[2].setW(i, was.get(i) * k);
          A[2].needsUpdate = true;
        }
      }
    },
    // a blow on an old wound: the same crack flashes again and grows a little. Never a second net on top of the first (that is how floors turn into ink)
    again(x, z, r, col, a) {
      let best = -1,
        bd = 1e9;
      for (let i = 0; i < N; i++) {
        if (A[1].getZ(i) !== CRACK || A[1].getY(i) < 1e5 || A[2].getW(i) <= 0.05) continue;
        const R = A[0].getZ(i),
          d = Math.hypot(A[0].getX(i) - x, A[0].getY(i) - z);
        if (d < 0.34 * (R + r) && d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best < 0) return -1;
      const R = A[0].getZ(best);
      A[0].setZ(best, Math.min(Math.max(R, r) * 1.05, Math.max(R, 2.6)));
      A[1].setX(best, uT.value - 0.05);
      A[2].setXYZW(best, col[0], col[1], col[2], Math.min(1, Math.max(A[2].getW(best), a) + 0.04));
      for (const q of A) q.needsUpdate = true;
      return best;
    },
    add(type, x, z, r, { life = 1e6, col = [0, 0, 0], a = 1, rot = Math.random() * 6.28, seed = Math.random() * 100 } = {}) {
      if (type === CRACK && a > 0 && life > 1e5) {
        const j = this.again(x, z, r, col, a);
        if (j >= 0) return j;
      }
      let i = head;
      for (let k = 0; k < N && A[1].getZ(i) === TILE && A[1].getY(i) > 1e5; k++) i = (i + 1) % N;
      /* a ring: the oldest makes room, but never a slab of the king's floor (its fire still burns) */ head = (i + 1) % N;
      was.delete(i);
      A[0].setXYZW(i, x, z, r, rot);
      A[1].setXYZW(i, uT.value, life, type, seed);
      A[2].setXYZW(i, col[0], col[1], col[2], a);
      for (const q of A) q.needsUpdate = true;
      return i;
    },
    /** slabs side by side (indices of TILE): which of its neighbours are at least as broken? 1 left, 2 right, 4 far, 8 near */
    join(list) {
      for (const i of list) {
        const x = A[0].getX(i),
          z = A[0].getY(i),
          w = A[0].getZ(i) * Math.SQRT2,
          st = Math.min(2, A[2].getW(i));
        let m = 0;
        for (const j of list) {
          if (A[2].getW(j) < st) continue;
          const dx = Math.round(((A[0].getX(j) - x) / w) * 8) / 8,
            dz = Math.round(((A[0].getY(j) - z) / w) * 8) / 8;
          if (!dz) m |= dx === -1 ? 1 : dx === 1 ? 2 : 0;
          else if (!dx) m |= dz === -1 ? 4 : dz === 1 ? 8 : 0;
        }
        A[0].setW(i, m);
      }
      A[0].needsUpdate = true;
    },
    /** what will still be there tomorrow, the biggest first: [type, x, z, r, turn, seed, strength], in metres from the middle of the room */
    dump(X, Z, n = 26) {
      const out = [],
        LAST = [CRACK, SCORCH, CUT, SPLIT];
      for (let i = 0; i < N; i++) {
        const ty = A[1].getZ(i);
        if (A[1].getY(i) < 1e5 || !LAST.includes(ty)) continue;
        const x = A[0].getX(i) - X,
          z = A[0].getY(i) - Z;
        if (Math.max(Math.abs(x), Math.abs(z)) < 14.5)
          out.push([ty, x, z, A[0].getZ(i), A[0].getW(i), A[1].getW(i), A[2].getW(i)].map((v) => Math.round(v * 100) / 100));
      }
      return out.sort((a, b) => b[3] * b[6] - a[3] * a[6]).slice(0, n);
    },
    /** cold and still invisible: [[index, x, z, strength]] for move() */
    restore(list, X, Z) {
      return list.map(([ty, x, z, r, rot, seed, a]) => {
        const i = this.add(ty, X + x, Z + z, r, { rot, seed, a: 0 });
        A[1].setX(i, uT.value - 90);
        return [i, X + x, Z + z, a];
      });
    },
    move(i, x, z, a) {
      A[0].setX(i, x);
      A[0].setY(i, z);
      if (a != null) A[2].setW(i, a);
      A[0].needsUpdate = A[2].needsUpdate = true;
    },
    kill(i) {
      A[1].setY(i, -1);
      A[1].needsUpdate = true;
    },
    update(dt, rdt = dt) {
      uDark.value = G.view.blind || 0;
      uT.value += dt > 0 ? Math.max(dt, Math.min(rdt, 0.033) * 0.55) : 0;
    },
    clear() {
      for (let i = 0; i < N; i++) A[1].setY(i, -1);
      A[1].needsUpdate = true;
    },
  };
}
