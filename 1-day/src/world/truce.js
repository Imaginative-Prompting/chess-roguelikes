// HE OFFERS A DRAW (S2: bus fight {t: 'draw', on: 'offer' | 'open' | 'agreed' | 'declined', x, z, ent}). The room holds its breath: the fires sink, the colours step back,
// and where his hand lies light falls from above, as it falls on a board at night when everybody else has gone home. What dust there is in the air comes down in it.
// When you strike him instead, the fires leap up and the light tears off.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from '../fx/common.js';
import { MOTE } from '../fx/particles.js';

const H = 15,
  R0 = 1.15,
  R1 = 2.75,
  WARM = [1.0, 0.72, 0.4],
  rnd = (a, b) => a + (b - a) * Math.random();

export function createTruce(G, rooms) {
  const view = G.view,
    u = { ...depthUniforms(view), uAt: { value: new THREE.Vector4() }, uK: { value: 0 }, uT: view.U.gTime };
  const g = new THREE.CylinderGeometry(R0 * 2.6, R1 * 2.1, H, 24, 1, true);
  g.translate(0, H / 2, 0);
  const beam = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      name: 'truce',
      uniforms: u,
      side: THREE.BackSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader:
        'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      // how close does the ray of this pixel come to the axis, and is that place in front of the solid world
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `varying vec3 vW; uniform vec4 uAt; uniform float uK, uT;
      float h1( float p ) { return fract( sin( p * 91.7 ) * 43758.5453 ); } float n1( float x ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( h1( i ), h1( i + 1.0 ), f ); }
      void main() {
        vec3 ro = cameraPosition, rd = normalize( vW - ro ); vec2 o = ro.xz - uAt.xz; float dd = max( dot( rd.xz, rd.xz ), 1e-4 ), t = - dot( o, rd.xz ) / dd; vec3 q = ro + rd * t; vec2 e = q.xz - uAt.xz;
        float y = ( q.y - uAt.y ) / ${H.toFixed(1)}, r = mix( ${R1.toFixed(2)}, ${R0.toFixed(2)}, clamp( y, 0.0, 1.0 ) ), d = length( e ) / r, side = dot( e, vec2( - rd.z, rd.x ) ) / sqrt( dd ) / r;
        vec3 fw = - vec3( uInvV[2] ); float zs = sceneZ() / max( dot( rd, fw ), 0.1 ), see = smoothstep( - 1.6, 1.0, ( zs - t ) / r );
        // threads in it, slowly wandering: light in dusty air is never even
        float th = 0.62 + 0.38 * n1( side * 5.0 + uT * 0.11 + 7.0 ) + 0.22 * ( n1( side * 14.0 - uT * 0.17 ) - 0.5 );
        float a = exp( - d * d * 2.3 ) * smoothstep( 1.0, 0.55, y ) * smoothstep( -0.06, 0.34, y ) * mix( 1.0, 0.55, clamp( y * 1.6, 0.0, 1.0 ) ) * th * see;
        gl_FragColor = vec4( vec3( ${WARM.map((v) => v.toFixed(3)).join(', ')} ) * a * uK, 0.0 );
      }`,
    }),
  );
  beam.name = 'truce';
  beam.frustumCulled = false;
  beam.renderOrder = 4.6;
  beam.visible = false;
  view.fxScene.add(beam);
  const T = {
    k: 0,
    want: 0,
    speed: 1,
    flare: 0,
    R: null,
    e: null,
    x: 0,
    z: 0,
    y: 0,
    lamp: null,
    acc: 0,
    /** 1 = as always. How much sun, sky and fire are left while he waits for an answer */
    get sun() {
      return 1 - 0.46 * T.k;
    },
    get sky() {
      return 1 - 0.36 * T.k;
    },
    get fire() {
      return Math.max(0.2, 1 - 0.62 * T.k + 0.9 * T.flare) * (1 - 0.72 * T.seal);
    },
    seal: 0,
    sealed: 0,
  };
  const end = (speed) => {
    T.want = 0;
    T.speed = speed;
  };
  G.bus?.on?.('fight', (v) => {
    if (v.t === 'start' || v.t === 'end') {
      T.sealed = 0;
      if (T.want) end(1.4);
      return;
    }
    // he covers his lantern (fx/dark.js takes the light out of the picture): every fire in the hall ducks with it, and they all leap up when he opens it again
    if (v.t === 'seal') {
      if (v.on === 'dark') T.sealed = 1;
      else if (v.on === 'light' || v.on === 'burn') {
        if (T.sealed) T.flare = Math.max(T.flare, v.on === 'burn' ? 1 : 0.6);
        T.sealed = 0;
      }
      return;
    }
    if (v.t !== 'draw') return;
    if (v.on === 'offer') {
      const r = [...rooms].pop();
      if (!r || view.blind > 0.01) return;
      Object.assign(T, { want: 1, speed: 0.95, flare: 0, R: r.R, e: v.ent, x: v.x, z: v.z, y: 0 });
      T.lamp = r.R.lamp?.(v.x, 4.4, v.z + 3, { k: 0, r: 15, col: 0xffc48a, halo: 0 }) || null;
      if (T.lamp) {
        T.lamp.calm = 1;
        T.lamp.h.k = 1;
      }
    } else if (v.on === 'agreed') {
      T.up = true;
      T.speed = 1.2;
    } else if (v.on === 'declined') {
      end(7);
      T.flare = 1;
      const R = T.R;
      if (R) {
        R.loose?.blast(T.x, T.z, 9, 0.7);
        G.fx?.embers?.(R.X + T.x, 0.4, R.Z + T.z, { n: 26, r: 2.4, up: 2.4 });
      }
    }
  });
  T.update = (rdt) => {
    if (T.sealed !== T.seal) {
      T.seal += (T.sealed - T.seal) * (1 - Math.exp(-rdt * (T.sealed ? 7 : 16)));
      if (Math.abs(T.sealed - T.seal) < 0.004) T.seal = T.sealed;
    }
    if (!T.R && !T.k && !T.flare) return;
    if (T.R && ![...rooms].some((r) => r.R === T.R)) {
      T.R = null;
      T.k = T.want = T.flare = 0;
      T.lamp = null;
      beam.visible = false;
      return;
    }
    T.k += (T.want - T.k) * (1 - Math.exp(-rdt * T.speed * 1.6));
    if (T.want === 0 && T.k < 0.004) T.k = 0;
    T.flare = Math.max(0, T.flare - rdt / 0.9);
    const p = T.e?.A?.palm || null; // the hand carries the light with it
    if (p && T.want) {
      T.x += (p.x - T.x) * Math.min(1, rdt * 4);
      T.z += (p.z - T.z) * Math.min(1, rdt * 4);
      T.y += (Math.max(0, p.y - 0.6) - T.y) * Math.min(1, rdt * 5);
    }
    const R = T.R,
      X = R ? R.X + T.x : 0,
      Z = R ? R.Z + T.z : 0;
    if (T.lamp) {
      const L = T.lamp;
      L.x = T.x - 1.4;
      L.z = T.z + 3.2; /* in front of his white beard, not above it */
      L.y = 4.4 + T.y * 0.8;
      L.k = (105 - 45 * Math.min(1, T.y / 3)) * T.k * T.k;
      if (!T.want && T.k < 0.02) {
        L.out = true;
        T.lamp = null;
      }
    }
    beam.visible = T.k > 0.01;
    if (!beam.visible) {
      if (!T.want && !T.flare) T.R = null;
      return;
    }
    u.uAt.value.set(X, T.y * 0.6, Z, 0);
    beam.position.set(X, T.y * 0.6, Z);
    beam.updateMatrixWorld();
    u.uK.value = (0.17 * T.k * T.k) / (view.look.exposure || 1);
    T.acc += rdt * 20 * T.k;
    while (T.acc > 1) {
      T.acc--;
      const a = Math.random() * 6.283,
        q = Math.sqrt(Math.random()) * 1.9;
      G.fx?.P?.emit?.(
        MOTE,
        X + Math.cos(a) * q,
        T.y + rnd(1.2, 7.5),
        Z + Math.sin(a) * q,
        rnd(-0.12, 0.12),
        rnd(-0.75, -0.3),
        rnd(-0.12, 0.12),
        rnd(3.2, 5.4),
        rnd(0.035, 0.075),
        0.03,
        [2.6, 1.9, 1.05],
        0.85,
        0,
        0.05,
        0,
        0.35,
      );
    }
  };
  return T;
}
