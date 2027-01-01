// WHOEVER IS PROTECTED HANGS ON A THREAD (S3, round 8). From the wall behind which his rook, his bishop, his queen stands, a hair of crimson light runs over the floor to his feet,
// for as long as that piece is ready to take back (a knight's goes round the corner, as knights do). On that side he has a small bow of light round his feet, like a shield.
// Strike him, and the thread becomes the mark along which they come (fight/sim/support.js, THEY TAKE BACK). Then it is gone for a few seconds, and he stands alone.
// One box over the room that reads the floor from the depth of the picture: one draw call for all of them.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';
import { SIDE } from './telegraph.js';
import { createFlag } from './flag.js';

const N = 4,
  HALF = 12;
export function createThread(G) {
  const V4 = () => Array.from({ length: N }, () => new THREE.Vector4()),
    u = {
      ...depthUniforms(G.view),
      uT: { value: 0 },
      uC: { value: new THREE.Vector2() },
      uP: { value: new THREE.Vector4() },
      uA: { value: V4() },
      uB: { value: V4() },
      uCol: { value: SIDE.b },
    };
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.5, 1),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( position, 1.0 ); }',
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform float uT; uniform vec2 uC; uniform vec4 uP; /* his feet x z, radius of the bow */ uniform vec4 uA[ ${N} ]; /* from the wall x z, the corner x z */ uniform vec4 uB[ ${N} ]; /* how much, the way he comes from x z, struck */ uniform vec3 uCol;
      vec2 seg( vec2 w, vec2 a, vec2 b ) { vec2 ab = b - a; float l = max( length( ab ), 1e-3 ), h = clamp( dot( w - a, ab ) / ( l * l ), 0.0, 1.0 ); return vec2( length( w - a - ab * h ), h * l ); }
      void main() {
        vec3 S = sceneP(); float up = smoothstep( 0.30, 0.08, S.y ) * step( -0.4, S.y ); if ( up <= 0.0 ) discard; vec2 w = S.xz - uC; if ( max( abs( w.x ), abs( w.y ) ) > ${HALF}.0 ) discard;
        float px = sceneZ() / uProj.z, e = 0.0, r = length( w - uP.xy ), R = uP.z;
        for ( int i = 0; i < ${N}; i ++ ) { float k = uB[ i ].x; if ( k <= 0.002 ) continue; vec2 a = uA[ i ].xy, c = uA[ i ].zw; vec2 s1 = seg( w, a, c ), s2 = seg( w, c, uP.xy ); float l1 = distance( a, c ); vec2 q = s1.x < s2.x ? s1 : vec2( s2.x, l1 + s2.y ); if ( r < R ) q.x = 9.0;
          float hair = 1.0 - smoothstep( 0.012, 0.012 + px * 1.5, q.x ), run = fract( q.y * 0.42 - uT * 0.9 ), bead = smoothstep( 0.72, 0.97, run ) * ( 1.0 - smoothstep( 0.97, 1.0, run ) );
          float grow = smoothstep( 0.0, 0.6, k * ( l1 + distance( c, uP.xy ) + 0.6 ) - q.y );      // it comes out of the wall
          e += grow * min( k * 2.0, 1.0 ) * ( hair * ( 0.20 + 1.05 * bead ) + exp( - q.x * 11.0 ) * ( 0.035 + 0.13 * bead ) );
          vec2 d = ( w - uP.xy ) / max( r, 1e-3 ); float al = acos( clamp( dot( d, uB[ i ].yz ), -1.0, 1.0 ) ), arc = 1.0 - smoothstep( 0.62, 0.70, al ), th = abs( r - R );      // the bow at his feet
          e += k * k * arc * ( ( 1.0 - smoothstep( 0.022, 0.022 + px * 1.5, th ) ) * 0.95 + exp( - th * 9.0 ) * 0.10 ); }
        if ( e < 0.002 ) discard; gl_FragColor = vec4( uCol * e * up * 1.5, 0.0 ); }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 0.6;
  m.userData.aim = true;
  /* not on photographs */ G.view.fxScene.add(m);
  const K = new Map(),
    flag = createFlag(G);
  let X = 0,
    Z = 0;
  return {
    /** S: the fight, x z: the middle of its room */
    update(dt, S, x, z) {
      flag.update(dt, S, x, z);
      u.uT.value += dt;
      X = x;
      Z = z;
      const F = S?.foe,
        L = S && !S.over && !S.blind && F && !F.dead ? S.support?.guards?.() : null;
      if (L)
        for (const s of L) {
          let g = K.get(s.key);
          if (!g) K.set(s.key, (g = { k: 0 }));
          g.s = s;
          g.on = true;
        }
      let n = 0;
      const A = u.uA.value,
        B = u.uB.value;
      for (const [key, g] of K) {
        const to = g.on ? 1 : 0;
        g.on = false;
        g.k += (to - g.k) * (1 - Math.exp(-dt * (to ? 4.5 : 14)));
        if (!to && g.k < 0.01) {
          K.delete(key);
          continue;
        }
        if (n >= N || !F) continue;
        const s = g.s,
          fx = F.rx ?? F.x,
          fz = F.rz ?? F.z;
        let cx,
          cz,
          ax,
          az,
          bx = -s.dx,
          bz = -s.dz;
        if (s.kind === 'n') {
          // two along, one across: he comes round the corner
          const long = Math.abs(s.dx) > Math.abs(s.dz),
            sx = Math.sign(s.dx),
            sz = Math.sign(s.dz),
            a = 2.4;
          if (long) {
            cx = fx;
            cz = clampR(fz - sz * a);
            ax = -sx * HALF;
            az = cz;
            bx = 0;
            bz = -sz;
          } else {
            cx = clampR(fx - sx * a);
            cz = fz;
            ax = cx;
            az = -sz * HALF;
            bx = -sx;
            bz = 0;
          }
        } else {
          const t = Math.min(
              s.dx ? (s.dx > 0 ? fx + HALF : HALF - fx) / Math.abs(s.dx) : 99,
              s.dz ? (s.dz > 0 ? fz + HALF : HALF - fz) / Math.abs(s.dz) : 99,
            ),
            l = Math.hypot(s.dx, s.dz) || 1;
          ax = fx - s.dx * t;
          az = fz - s.dz * t;
          cx = (ax + fx) / 2;
          cz = (az + fz) / 2;
          bx /= l;
          bz /= l;
        }
        A[n].set(ax, az, cx, cz);
        B[n].set(g.k, bx, bz, 0);
        n++;
      }
      for (let i = n; i < N; i++) B[i].x = 0;
      m.visible = n > 0;
      if (!n) return;
      m.position.set(X, 0, Z);
      m.scale.set(24.4, 1, 24.4);
      u.uC.value.set(X, Z);
      u.uP.value.set(F.rx ?? F.x, F.rz ?? F.z, (F.r || 0.6) + 0.38, 0);
    },
    off() {
      m.visible = false;
      K.clear();
      flag.off();
    },
  };
}
const clampR = (v) => Math.max(-HALF + 0.4, Math.min(HALF - 0.4, v));
