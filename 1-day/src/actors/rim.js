// Black on black (the art director, round 6): in the rooms of the night and of the dusk a cold hard line of moonlight runs along the black pieces, two to three pixels wide,
// only on the side the light comes from, and the darker the ground behind him, the stronger. In the morning palace there is none.
// It is found in the picture itself: a pixel belongs to him when what the solid world shows there stands inside his cylinder and above the floor, and it lies on his edge when the world
// is suddenly farther away a few pixels towards the moon. So it follows his real outline with weapon and cape, whatever he does. All of them together are one draw call of small rectangles.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from '../fx/common.js';

const N = 14,
  K = { 1: 1, 2: 0.8 };
export const MOON = { value: new THREE.Vector4(0.43, 0.65, 1.0, 1.15) }; // colour, strength
const V = new THREE.Vector3();
let one = null;

export function rims(G) {
  if (one) return one;
  const geo = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 2);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  const at = ['c0', 'c1'].map((n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(n, a);
    return a;
  });
  geo.instanceCount = 0;
  const u = {
    ...depthUniforms(G.view),
    tShown: G.view.fxColor,
    uL: { value: new THREE.Vector2(-0.6, 0.8) },
    uYou: { value: new THREE.Vector4() },
    uMoon: MOON,
  };
  const mat = new THREE.ShaderMaterial({
    name: 'moonRim',
    uniforms: u,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    // c0: his middle, radius of the ball around him.  c1: foot x, z, radius of the cylinder, strength
    vertexShader: /* glsl */ `attribute vec4 c0; attribute vec4 c1; varying vec4 vA; varying vec2 vB;
      void main() { vA = c1; vB = vec2( c0.y - c0.w * 0.8, c0.w ); vec4 c = projectionMatrix * viewMatrix * vec4( c0.xyz, 1.0 ); vec2 r = c0.w * vec2( projectionMatrix[0][0], projectionMatrix[1][1] ) / max( c.w - c0.w, 0.05 ); gl_Position = c1.w > 0.0 ? vec4( clamp( c.xy / c.w + position.xy * r, -1.0, 1.0 ), 0.0, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    // one depth per pixel, but soft colours: a line drawn pixel by pixel would be a staircase of dots. So each pixel asks its eight neighbours, too, and takes the average
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `varying vec4 vA; varying vec2 vB; uniform sampler2D tShown; uniform vec2 uL; uniform vec4 uYou; uniform vec4 uMoon;
      ivec2 at( vec2 q ) { return clamp( ivec2( q ), ivec2( 0 ), ivec2( gRes.xy ) - 1 ); }
      float zAt( vec2 q ) { float d = texelFetch( tDepth, at( q ), 0 ).r; return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
      float edge( vec2 q, vec2 l ) {      // is this pixel his, and the world suddenly far behind it, towards the moon?
        float z = zAt( q ), f = max( zAt( q + l ), zAt( q + l * 0.5 ) ) - z; if ( f < 0.3 ) return 0.0;
        vec3 P = ( uInvV * vec4( ( q * gRes.zw * 2.0 - 1.0 ) * uProj.xy * z, - z, 1.0 ) ).xyz; vec2 d = P.xz - vA.xy, h = P.xz - uYou.xy;
        vec2 wall = abs( fract( P.xz / 30.0 ) - 0.5 );      // (a square is 30 m: where the walls of his room stand, 12.6 m from its middle, it isn't him any more)
        return P.y < vB.x + 0.09 || dot( d, d ) > vA.z * vA.z || max( wall.x, wall.y ) > 0.42 || ( dot( h, h ) < uYou.z * uYou.z && P.y < uYou.w ) ? 0.0 : smoothstep( 0.3, 0.8, f ) * smoothstep( 80.0, 50.0, z );
      }
      void main() {
        vec2 p = gl_FragCoord.xy; float s = max( gRes.y / 1080.0, 0.8 ), t = max( 1.0, floor( s + 0.35 ) ); vec2 l = uL * 2.5 * s;
        float z0 = zAt( p - uL * 1.7 * t ), z1 = zAt( p ), z2 = zAt( p + l * 0.6 ), z3 = zAt( p + l + uL * t ); if ( max( z1, max( z2, z3 ) ) - min( z0, z1 ) < 0.3 ) discard;      // (most of him: no edge near)
        float rim = edge( p, l ) * 0.25 + ( edge( p + vec2( t, 0.0 ), l ) + edge( p - vec2( t, 0.0 ), l ) + edge( p + vec2( 0.0, t ), l ) + edge( p - vec2( 0.0, t ), l ) ) * 0.125
          + ( edge( p + vec2( t, t ), l ) + edge( p - vec2( t, t ), l ) + edge( p + vec2( t, - t ), l ) + edge( p - vec2( t, - t ), l ) ) * 0.0625; if ( rim < 0.01 ) discard;
        vec3 g = texelFetch( tShown, at( p + uL * 11.0 * s ), 0 ).rgb; g /= max( 1.0 - max( g.r, max( g.g, g.b ) ), 0.02 ); float dark = 1.0 - smoothstep( 0.035, 0.42, dot( g, vec3( 0.30, 0.55, 0.15 ) ) );
        gl_FragColor = vec4( uMoon.rgb * ( uMoon.a * vA.w * rim * mix( 0.12, 1.0, dark ) ), 0.0 );
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'moonRims';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.85;
  G.view.fxScene.add(mesh);
  const list = new Set();
  let n = 0,
    frame = -1;
  mesh.onBeforeRender = () => {
    frame = -1;
  };
  const fill = () => {
    const m = K[G.world?.moodName] || 0,
      L = G.view.key;
    n = 0;
    if (m && !(G.view.blind > 0.01))
      for (const h of list) {
        const A = h.A,
          r = A.root;
        const want = r.visible && r.parent !== null && !A.dead && A.bornT === undefined ? 1 : 0;
        h.k += (want - h.k) * 0.2;
        if (h.k < 0.02 || n >= N) continue;
        const e = A.mesh.matrixWorld.elements,
          H = A.height;
        at[0].setXYZW(n, e[12], e[13] + H * 0.55, e[14], H * 0.95 + 0.4);
        at[1].setXYZW(n, e[12], e[14], Math.max(1.5, H * 0.62), h.k * m);
        n++;
      }
    geo.instanceCount = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const a of at) a.needsUpdate = true;
    if (L) {
      V.copy(L.position).sub(L.target.position).transformDirection(G.view.camera.matrixWorldInverse);
      const y = Math.max(V.y, 0.35),
        l = Math.hypot(V.x, y) || 1;
      u.uL.value.set(V.x / l, y / l);
    }
  };
  return (one = {
    add(A) {
      const h = { A, k: 0 };
      list.add(h);
      return h;
    },
    remove(h) {
      list.delete(h);
      geo.instanceCount = 0;
      mesh.visible = false;
    } /* (whoever is still there is drawn again with the next picture; otherwise the last places would stay for ever, as blue discs on the board) */,
    you: u.uYou.value,
    mesh,
    /** once per frame, by whoever is first */
    update() {
      if (frame === (G.view.renderer.info.render.frame | 0)) return;
      frame = G.view.renderer.info.render.frame | 0;
      fill();
    },
  });
}
