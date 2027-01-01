// A blow that has left the weapon and flies on through the room (the Attacker, run/style.js): a crescent of light that lies in the air at the height of the blade.
// Its front is a thin white-hot edge with two points; behind it the light tears off in fibres that run back along its way. One mesh, one draw call, eight at once.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export function createCrescents(G, N = 8) {
  const geo = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 2);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  const at = ['c0', 'c1', 'c2'].map((n) => {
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
    // c0: where, half its width.  c1: which way (x, z), how far it has gone out 0..1, seed + seconds.  c2: colour, strength
    vertexShader: /* glsl */ `attribute vec4 c0; attribute vec4 c1; attribute vec4 c2; varying vec2 vQ; varying vec4 vC; varying vec3 vI; varying float vD;
      void main() { float W = c0.w; vec2 q = vec2( position.x * W * 1.25, position.y * W * 1.05 - W * 0.45 ), d = c1.xy, s = vec2( - d.y, d.x ); vQ = q / W; vC = c2; vI = vec3( c1.z, c1.w, W ); vec3 p = c0.xyz + vec3( s.x * q.x + d.x * q.y, 0.0, s.y * q.x + d.y * q.y ); vec4 v = viewMatrix * vec4( p, 1.0 ); vD = - v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec3 vI; varying float vD;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { // in parts of its half width; the front of the circle lies at y = 0.35
        const float R = 1.08; vec2 c = vQ - vec2( 0.0, 0.35 - R ); float d = length( c ) - R, a = atan( c.x, c.y ), th = abs( a ) / 1.32, age = vI.x, t = vI.y, W = vI.z, px = max( fwidth( d ), 1e-4 );
        float tip = pow( clamp( 1.0 - th, 0.0, 1.0 ), 0.55 ), T = 0.07 + 0.92 * tip * tip, b = - d, u = clamp( b / T, 0.0, 1.0 ), in_ = smoothstep( - px, px, b );
        float f = n( vec2( a * 11.0 + t * 0.3, b * 2.2 + t * 7.0 ) ) * 0.60 + n( vec2( a * 27.0 - t * 0.5, b * 4.0 + t * 12.0 ) ) * 0.40, tear = smoothstep( u * 0.95 + age * 0.7 - 0.10, u * 0.95 + age * 0.7 + 0.28, f + 0.16 );
        float e = 0.014 + 0.012 * tip, core = exp( - ( d + e ) * ( d + e ) / ( e * e + px * px ) ) * smoothstep( 0.0, 0.25, tip ), body = ( 1.0 - u ) * ( 1.0 - u ) * in_ * tear * tip, sheath = exp( - max( b, 0.0 ) / 0.11 ) * in_ * tip, halo = exp( - max( d, 0.0 ) / 0.075 ) * ( 1.0 - in_ ) * tip;
        float top = max( vC.r, max( vC.g, vC.b ) ); vec3 hot = mix( vC.rgb / top, vec3( 1.0 ), 0.55 ) * top; float live = 1.0 - age;
        vec3 o = hot * core * 0.75 * live + vC.rgb * ( sheath * 0.42 * live + body * ( 0.35 + 1.8 * f * f ) * 0.95 * ( 0.4 + 0.6 * live ) + halo * 0.16 * live ); float al = clamp( ( body * 0.55 + sheath * 0.45 + core * 0.4 ) * live, 0.0, 0.8 );
        float k = clamp( sceneZ() - vD + 0.3, 0.0, 1.0 ) * vC.a; if ( abs( vQ.x ) > 1.24 ) k = 0.0; gl_FragColor = vec4( o * k, clamp( al * min( k, 1.0 ), 0.0, 0.8 ) ); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'crescents';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  G.view.fxScene.add(mesh);
  const list = [];
  let seed = 0;
  return {
    /** {x, y, z, ux, uz (which way), w (half its width), col, k}: move it by writing x, z; gone(h) lets it go out */
    add(o) {
      const h = { x: 0, y: 1, z: 0, ux: 0, uz: 1, w: 1.3, col: [9, 5, 1.5], k: 0.6, age: 0, off: 0, t: (seed = (seed + 7.3) % 50), ...o };
      list.push(h);
      return h;
    },
    gone(h, time = 0.16) {
      h.off = 1 / time;
    },
    update(dt) {
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const h = list[i];
        h.t += dt;
        if (h.off && (h.age += h.off * dt) >= 1) {
          list.splice(i, 1);
          continue;
        }
        if (n >= N) continue;
        at[0].setXYZW(n, h.x, h.y, h.z, h.w);
        at[1].setXYZW(n, h.ux, h.uz, h.age, h.t);
        at[2].setXYZW(n, h.col[0], h.col[1], h.col[2], h.k);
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
