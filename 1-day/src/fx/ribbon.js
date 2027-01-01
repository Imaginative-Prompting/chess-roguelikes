// A RIBBON OF YOUR SCARF (S2, sim/favour.js). It flies in from the edge of the room to your neck, and along it he comes, winding it up.
// Real cloth to look at: green outside, darker inside, a gold hem, the chequered border at its head. Drawn in the effect pass, one strip, no allocation.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export function createRibbon(G, N = 84) {
  const u = {
    ...depthUniforms(G.view),
    uA: { value: new THREE.Vector3() },
    uB: { value: new THREE.Vector3() },
    uSpan: { value: new THREE.Vector2() },
    uT: { value: 0 },
    uL: { value: 1 },
    uW: { value: 0.42 },
    uK: { value: 1 },
  };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, N, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `uniform vec3 uA, uB; uniform vec2 uSpan; uniform float uT, uL, uW; varying vec3 vN, vP; varying vec2 vM; varying float vZ;
      vec3 way( float s ) { vec3 d = uB - uA, sd = normalize( vec3( - d.z, 0.0, d.x ) ), p = mix( uA, uB, s ); float q = s * uL, e = smoothstep( 0.0, 0.10, s ) * smoothstep( 1.0, 0.84, s );
        p += sd * ( sin( q * 0.85 - uT * 7.5 ) * 0.42 + sin( q * 2.1 - uT * 12.0 ) * 0.11 ) * e; p.y += ( sin( q * 1.15 - uT * 8.5 + 1.0 ) * 0.24 + 0.55 * 4.0 * s * ( 1.0 - s ) ) * e; return p; }
      void main() { float s = mix( uSpan.x, uSpan.y, position.x + 0.5 ), h = 0.05 / uL; vec3 p = way( s ), t = normalize( way( s + h ) - way( s - h ) ), sd = normalize( cross( t, vec3( 0.0, 1.0, 0.0 ) ) ), up = cross( sd, t ); float w = s * uL, tw = sin( w * 0.75 - uT * 6.5 ) * 0.95 + sin( w * 0.31 + 2.0 ) * 0.4;
        vec3 ac = cos( tw ) * up + sin( tw ) * sd; p += ac * position.y * uW * smoothstep( 0.0, 0.25, ( s - uSpan.x ) * uL + 0.06 ); vN = cross( t, ac ); vP = p; vM = vec2( ( uSpan.y - s ) * uL, position.y * 2.0 ); vec4 v = viewMatrix * vec4( p, 1.0 ); vZ = - v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform float uK; varying vec3 vN, vP; varying vec2 vM; varying float vZ;
      void main() { vec3 V = normalize( cameraPosition - vP ), n = normalize( vN ); float f = dot( n, V ), y = abs( vM.y ); n *= sign( f );
        vec3 c = f > 0.0 ? vec3( 0.0075, 0.254, 0.122 ) : vec3( 0.0050, 0.150, 0.082 ); float ck = step( vM.x, 0.62 ) * step( 0.10, vM.x ), sq = mod( floor( vM.x * 9.0 ) + floor( ( vM.y + 1.0 ) * 2.5 ), 2.0 ); c = mix( c, mix( vec3( 0.003, 0.050, 0.030 ), vec3( 0.42, 0.40, 0.31 ), sq ), ck * step( y, 0.80 ) );
        float hem = smoothstep( 0.80, 0.86, y ); c = mix( c, vec3( 0.50, 0.30, 0.07 ), hem * 0.9 );
        float l = 0.42 + 0.75 * max( dot( n, normalize( vec3( 0.35, 0.85, 0.40 ) ) ), 0.0 ) + 0.55 * pow( 1.0 - abs( f ), 3.0 ), wv = 0.90 + 0.10 * sin( vM.y * 9.0 + vM.x * 2.2 );
        float a = smoothstep( 1.0, 0.95, y ) * smoothstep( 0.0, 0.03, vM.x ) * smoothstep( -0.02, 0.03, sceneZ() - vZ ); gl_FragColor = vec4( c * l * wv * 2.3 * uK * a, a ); }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 12;
  G.view.fxScene.add(m);
  return {
    /** from a to b (world metres) */
    show(a, b) {
      u.uA.value.set(...a);
      u.uB.value.set(...b);
      u.uL.value = Math.max(0.5, u.uA.value.distanceTo(u.uB.value));
      u.uSpan.value.set(0, 0);
      m.visible = true;
    },
    /** tail and head: where the piece that can be seen begins and ends, 0..1 of the way. t: seconds */
    set(tail, head, t) {
      u.uSpan.value.set(Math.min(tail, head), head);
      u.uT.value = t;
      m.visible = head - tail > 0.002;
    },
    hide() {
      m.visible = false;
    },
  };
}
