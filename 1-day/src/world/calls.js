// In the dark the arbiter calls every move once. While he says "b6", the b and the 6 light up on the frame, a thread of light runs along the file and another one along the rank,
// and where they meet, there it is. Whoever has never played chess learns in five moves how one finds a square; and whoever stands in the way of the light shows that he stands there.
// The square you point at has a thin frame, and its letter and number glow; the squares you (or whoever you hold by the hand) can go to have corners. These lie over everybody: pointing betrays nobody.
import * as THREE from 'three';
import { SQ, clamp } from '../core/math.js';
import { DEPTH_GLSL, depthUniforms } from '../fx/common.js';

const N = 3,
  GOLD = [1.0, 0.66, 0.26],
  RED = [1.0, 0.2, 0.13];
export function createCalls(G, glyphs) {
  const u = {
    ...depthUniforms(G.view),
    tGlyph: { value: glyphs },
    uSq: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
    uCol: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
    uAt: { value: new THREE.Vector4() },
    uWay: { value: new Float32Array(8) },
    uWayK: { value: 0 },
  };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(276, 276).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      name: 'calls',
      uniforms: u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader:
        'varying vec2 vXZ; void main() { vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform sampler2D tGlyph; uniform vec4 uSq[ ${N} ]; uniform vec4 uCol[ ${N} ]; uniform vec4 uAt; uniform float uWay[ 8 ]; uniform float uWayK; varying vec2 vXZ;
      float glyph( vec2 c, float col, float row, float l ) { vec2 uv = c / 11.0 + 0.5; if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 0.0; return textureLod( tGlyph, vec2( ( col + uv.x ) / 8.0, ( row + uv.y ) / 2.0 ), l ).r; }
      /* a thread of light: it runs from the frame to the square, its head is bright */
      float thread( float side, float along, float len, float t ) { float head = min( t * 5.5, 1.0 ) * len, w = 0.42; if ( along < 0.0 || along > head ) return 0.0; return exp( - side * side / ( w * w ) ) * ( 0.30 + 0.70 * exp( - ( head - along ) * 0.055 ) ) * smoothstep( 0.0, 14.0, along ) + 0.10 * exp( - abs( side ) * 0.42 ) * exp( - ( head - along ) * 0.03 ); }
      void main() { vec3 p = sceneP(); vec3 o = vec3( 0.0 ); vec2 w = vXZ;
        if ( uAt.z > 0.0 ) { vec2 m = vec2( ( uAt.x - 3.5 ) * ${SQ}.0, ( 3.5 - uAt.y ) * ${SQ}.0 ), a = vec2( w.x - m.x, 128.0 - w.y ), b = vec2( 128.0 + w.x, m.y - w.y ), e = abs( w - m ); float d = max( e.x, e.y );
          float s = smoothstep( 0.40, 0.60, glyph( a, uAt.x, 1.0, 0.0 ) ) * 1.7 + glyph( a, uAt.x, 1.0, 4.0 ) * 0.5 + smoothstep( 0.40, 0.60, glyph( b, uAt.y, 0.0, 0.0 ) ) * 1.7 + glyph( b, uAt.y, 0.0, 4.0 ) * 0.5;
          s += exp( - pow( ( d - 14.0 ) / 0.42, 2.0 ) ) * ( 0.22 + 0.75 * smoothstep( 6.0, 9.0, min( e.x, e.y ) ) ) + step( d, 14.0 ) * 0.018; o += vec3( 1.0, 0.76, 0.42 ) * s * uAt.z; }
        if ( uWayK > 0.0 ) { vec2 g = vec2( w.x, - w.y ) / ${SQ}.0 + 4.0; if ( g.x > 0.0 && g.y > 0.0 && g.x < 8.0 && g.y < 8.0 ) { float on = mod( floor( uWay[ int( g.y ) ] / exp2( floor( g.x ) ) ), 2.0 ); vec2 e = abs( fract( g ) - 0.5 ) * ${SQ}.0; o += vec3( 1.0, 0.66, 0.26 ) * on * uWayK * exp( - pow( ( max( e.x, e.y ) - 11.5 ) / 0.40, 2.0 ) ) * smoothstep( 6.5, 8.5, min( e.x, e.y ) ); } }
        if ( p.y <= 3.2 && p.y >= -2.0 ) for ( int i = 0; i < ${N}; i ++ ) { vec4 q = uSq[ i ], c = uCol[ i ]; if ( c.w <= 0.0 ) continue; float x = ( q.x - 3.5 ) * ${SQ}.0, z = ( 3.5 - q.y ) * ${SQ}.0, s = 0.0;
          if ( q.z > 0.0 ) { vec2 a = vec2( p.x - x, 128.0 - p.z ); float on = min( q.z * 7.0, 1.0 ); s += on * ( smoothstep( 0.40, 0.60, glyph( a, q.x, 1.0, 0.0 ) ) * 2.6 + glyph( a, q.x, 1.0, 4.0 ) * 0.9 ); s += thread( p.x - x, 120.0 - p.z, 120.0 - z - 15.0, q.z ); }
          if ( q.w > 0.0 ) { vec2 a = vec2( p.z - z, 0.0 ).yx; a = vec2( - ( - 128.0 - p.x ), - ( p.z - z ) ); float on = min( q.w * 7.0, 1.0 ); s += on * ( smoothstep( 0.40, 0.60, glyph( a, q.y, 0.0, 0.0 ) ) * 2.6 + glyph( a, q.y, 0.0, 4.0 ) * 0.9 ); s += thread( p.z - z, p.x + 120.0, x + 120.0 - 15.0, q.w );
            float got = clamp( ( q.w - 0.18 ) * 5.0, 0.0, 1.0 ); vec2 e = abs( vec2( p.x - x, p.z - z ) ); float d = max( e.x, e.y ), rim = exp( - pow( ( d - 14.0 ) / 0.55, 2.0 ) ), corner = smoothstep( 6.0, 9.0, min( e.x, e.y ) ); s += got * ( rim * ( 0.35 + 1.5 * corner ) + step( d, 14.0 ) * ( 0.050 + 0.12 * exp( - ( q.w - 0.18 ) * 3.0 ) ) ); }
          o += c.rgb * s * c.w; }
        gl_FragColor = vec4( o, 0.0 ); }`,
    }),
  );
  m.position.y = 1.3;
  m.frustumCulled = false;
  m.renderOrder = 3.8;
  m.visible = false;
  m.name = 'calls';
  G.view.fxScene.add(m);
  const live = [];
  let next = 0;
  G.bus?.on?.('voice:square', ({ sq, side, dur }) => {
    if (!G.run?.blindfold || G.view.modeT > 0.2) return;
    const d = dur || 1.2;
    live[next] = { sq, col: side === 'w' ? GOLD : RED, t: -0.28 * d, end: d + 1.1 };
    next = (next + 1) % N;
  });
  // where you point, and where one can go
  let at = null,
    atK = 0,
    ways = [],
    own = [],
    wayK = 0;
  const lay = (L) => {
      ways = L;
      const W = u.uWay.value.fill(0);
      for (const q of L) W[q >> 3] += 2 ** (q & 7);
    },
    on = (n, f) => G.bus?.on?.(n, f);
  on('board:hover', ({ sq }) => {
    at = sq ?? null;
  });
  on('board:turn', ({ moves }) => lay((own = moves.map((x) => x.to))));
  on('board:chosen', () => {
    at = null;
    own = [];
    ways = [];
  });
  on('board:hand', (e) => {
    if (!e.on) lay(own);
    else if (e.map) lay([...e.map.values()].filter((x) => x.ok).map((x) => x.to));
    else ways = [];
  });
  return {
    mesh: m,
    live,
    update(dt) {
      let any = false;
      const ex = 1 / (G.view.look?.exposure || 1),
        gone = G.view.modeT > 0.2;
      const dark = !!G.run?.blindfold && !gone && !!G.board?.active && G.view.blind > 0.6,
        point = dark && at !== null,
        go = dark && ways.length > 0;
      atK += ((point ? 1 : 0) - atK) * Math.min(1, dt * 16);
      wayK += ((go ? 1 : 0) - wayK) * Math.min(1, dt * 7);
      if (point) {
        u.uAt.value.x = at & 7;
        u.uAt.value.y = at >> 3;
      }
      if (atK < 0.01 || gone) {
        atK = 0;
        u.uAt.value.z = 0;
      } else {
        u.uAt.value.z = atK * 0.62 * ex;
        any = true;
      }
      if (wayK < 0.01 || gone) {
        wayK = 0;
        u.uWayK.value = 0;
      } else {
        u.uWayK.value = wayK * 0.42 * ex;
        any = true;
      }
      for (let i = 0; i < N; i++) {
        const o = live[i],
          c = u.uCol.value[i];
        if (!o || gone) {
          c.w = 0;
          if (gone) live[i] = null;
          continue;
        }
        o.t += dt;
        const a = clamp((o.end - o.t) / 0.9, 0, 1);
        if (a <= 0) {
          live[i] = null;
          c.w = 0;
          continue;
        }
        any = true;
        u.uSq.value[i].set(o.sq & 7, o.sq >> 3, Math.max(0, o.t), Math.max(0, o.t - 0.26));
        c.set(o.col[0], o.col[1], o.col[2], a * a * 0.85 * ex);
      }
      m.visible = any;
    },
  };
}
