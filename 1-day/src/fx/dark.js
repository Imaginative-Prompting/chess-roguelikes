// HE COVERS HIS LANTERN (S2, sim/kings.js: the sealed move). The hall goes dark. What is left: whatever glows by itself, a breath of light round you and round him, and every blow that lands lights
// the place for a moment. One pane over the whole picture, drawn before all other effects: it takes light away (dst * src). The marks on the floor come after it and stay as bright as ever.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

const N = 6;
export function createDark(G) {
  const u = {
    ...depthUniforms(G.view),
    tScene: G.view.fxColor,
    uK: { value: 0 },
    uP: { value: Array.from({ length: N }, () => new THREE.Vector4(0, -99, 0, 1)) },
    uC: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
  };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform float uK; uniform vec4 uP[ ${N} ]; uniform vec3 uC[ ${N} ]; uniform sampler2D tScene;
      void main() {
        vec3 S = sceneP(), c = texelFetch( tScene, ivec2( gl_FragCoord.xy ), 0 ).rgb, L = vec3( 0.022, 0.028, 0.044 ); float top = max( c.r, max( c.g, c.b ) );
        for ( int i = 0; i < ${N}; i ++ ) { float q = clamp( 1.0 - distance( S, uP[ i ].xyz ) / uP[ i ].w, 0.0, 1.0 ); L += uC[ i ] * q * q * ( 3.0 - 2.0 * q ); }
        float hot = smoothstep( 0.50, 0.80, top ) * smoothstep( 1.25, 2.0, top / ( dot( c, vec3( 0.3333 ) ) + 0.01 ) ); // bright and coloured: embers, flames, eyes. White marble in the light of the moon is not
        L = max( min( L, vec3( 1.0 ) ), vec3( 0.80 * hot ) ); gl_FragColor = vec4( mix( vec3( 1.0 ), L, uK ), 1.0 );
      }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = -20;
  G.view.fxScene.add(m);
  const fl = [],
    P = u.uP.value,
    K = u.uC.value;
  let k = 0;
  return {
    get k() {
      return k;
    },
    set(v) {
      k = v;
      u.uK.value = v;
      m.visible = v > 0.002;
      if (!v) {
        for (const f of fl) f.t = 9;
        for (const c of K) c.set(0, 0, 0);
      }
    },
    /** a pool of light that stays: i = 0 you, 1 him. World metres, r: how far, c: how much of the picture comes back */
    pool(i, x, y, z, r, c) {
      P[i].set(x, y, z, r);
      K[i].set(c[0], c[1], c[2]);
    },
    /** a blow lights the place */
    flash(x, y, z, r, c, time = 0.3) {
      if (k < 0.02) return;
      let f = fl.find((q) => q.t >= q.T);
      if (!f) {
        if (fl.length >= N - 2) f = fl.reduce((a, b) => (a.T - a.t < b.T - b.t ? a : b));
        else {
          f = { i: 2 + fl.length };
          fl.push(f);
        }
      }
      f.t = 0;
      f.T = time;
      f.c = c;
      P[f.i].set(x, y, z, r);
    },
    update(dt) {
      if (!m.visible) return;
      for (const f of fl) {
        f.t += dt;
        const q = Math.max(0, 1 - f.t / f.T);
        K[f.i].set(f.c[0] * q * q, f.c[1] * q * q, f.c[2] * q * q);
      }
    },
  };
}
