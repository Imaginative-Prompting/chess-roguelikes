// Fire: candle flames, torches, braziers. One instanced draw for all of them.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

const MAX = 96;
export function createFlames(G) {
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  q.translate(0, 0.5, 0);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4),
    b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  a.setUsage(THREE.DynamicDrawUsage);
  b.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iA', a);
  geo.setAttribute('iB', b);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...depthUniforms(G.view), uT: G.view.U.gTime },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute vec4 iA; attribute vec4 iB; varying vec2 vU; varying vec4 vB; varying float vZ; varying float vS;
      void main() { vU = uv; vB = iB; vS = iA.w; vec3 c = iA.xyz; vec3 r = normalize( vec3( viewMatrix[0][0], 0.0, viewMatrix[2][0] ) );
        vec3 up = normalize( vec3( 0.0, 1.0, 0.0 ) + 0.55 * vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ) );
        float w = iA.w * ( iB.y > 0.5 ? 1.15 : 0.62 ); vec3 p = c + r * position.x * w * 1.6 + up * ( position.y - 0.08 ) * iA.w * 1.9; vec4 v = viewMatrix * vec4( p, 1.0 ); vZ = - v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `varying vec2 vU; varying vec4 vB; varying float vZ; varying float vS; uniform float uT;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() {
        vec2 u = vU; float t = uT + vB.x * 17.0; float big = vB.y; float y = u.y;
        float sway = ( n( vec2( t * 1.3, vB.x * 9.0 ) ) - 0.5 ) * mix( 0.10, 0.22, big ) * y * y;
        float x = ( u.x - 0.5 + sway ) * 2.0; float d;
        if ( big < 0.5 ) {
          // candle: a still drop with a dark root
          float yy = ( y - 0.05 ) / 0.62; float w = 0.36 * pow( clamp( yy, 0.0, 1.0 ), 0.42 ) * pow( clamp( 1.0 - yy, 0.0, 1.0 ), 0.75 ) * 1.75; d = 1.0 - smoothstep( w * 0.55, w + 0.02, abs( x ) ); d *= step( 0.0, yy ) * step( yy, 1.0 );
          float core = d * smoothstep( 0.02, 0.4, yy ); vec3 c = mix( vec3( 1.0, 0.34, 0.06 ), vec3( 1.0, 0.78, 0.40 ), core ); c = mix( c, vec3( 0.12, 0.22, 0.9 ) * 0.5, ( 1.0 - smoothstep( 0.0, 0.22, yy ) ) * 0.8 );
          float glow = exp( - dot( vec2( x, ( y - 0.36 ) * 1.7 ), vec2( x, ( y - 0.36 ) * 1.7 ) ) * 7.0 ); vec3 o = c * d * ( 0.35 + core ) * 11.0 + vec3( 1.0, 0.42, 0.12 ) * glow * 0.34;
          float k = softDepth( vZ, vS * 0.2 ); gl_FragColor = vec4( o * k * vB.z, d * 0.6 * k ); return;
        }
        // fire: tongues torn off by rising noise
        vec2 p = vec2( x * 1.4, y * 1.55 - t * 1.5 ); float a = n( p * 2.6 ) * 0.55 + n( p * 5.4 + 3.1 ) * 0.3 + n( p * 11.0 ) * 0.15;
        float w = 0.92 * pow( max( 1.0 - y, 0.0 ), 0.72 ) * smoothstep( -0.04, 0.16, y ); float s = w - abs( x ) * 1.05 + ( a - 0.56 ) * mix( 0.35, 1.5, y );
        d = smoothstep( 0.0, 0.34, s ); float hot = smoothstep( 0.18, 0.95, s + ( 0.42 - y ) * 0.5 );
        vec3 c = mix( vec3( 0.75, 0.10, 0.012 ), vec3( 1.0, 0.42, 0.06 ), smoothstep( 0.0, 0.5, hot ) ); c = mix( c, vec3( 1.0, 0.86, 0.48 ), smoothstep( 0.45, 1.0, hot ) );
        float k = softDepth( vZ, vS * 0.35 ); gl_FragColor = vec4( c * d * ( 0.7 + 5.5 * hot * hot ) * k * vB.z, d * 0.4 * k );
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  G.view.fxScene.add(mesh);
  const list = [];
  return {
    list,
    /** big: false = candle flame, true = fire. Returns a handle: change x,y,z,size,k freely; k 0 = out */
    add(x, y, z, size = 1, big = true, k = 1) {
      const h = {
        x,
        y,
        z,
        size,
        big,
        k,
        dim: 1,
        seed: Math.random(),
        remove() {
          const i = list.indexOf(h);
          if (i >= 0) list.splice(i, 1);
        },
      };
      list.push(h);
      return h;
    },
    /** a room that goes takes along whatever still burns in it: patches of fire on the floor stood on the board beside the fallen pawn. Its own fires (own) know it already */
    dim(X, Z, k) {
      for (const h of list) if (!h.own && Math.abs(h.x - X) < 15 && Math.abs(h.z - Z) < 15) h.dim = k;
    },
    /** low: how high they all burn right now (1 = as always) */
    update(low = 1) {
      let m = 0;
      for (let i = 0; i < list.length && m < MAX; i++) {
        const h = list[i],
          k = h.k * h.dim;
        if (k <= 0.001) continue;
        a.setXYZW(m, h.x, h.y, h.z, h.size * (h.big ? low : 1));
        b.setXYZW(m, h.seed, h.big ? 1 : 0, k, 0);
        m++;
      }
      geo.instanceCount = m;
      a.needsUpdate = b.needsUpdate = true;
      mesh.visible = m > 0 && !(G.view.blind > 0.6); // blindfolded: you hear it crackle (src/fight/blind.js)
    },
  };
}
