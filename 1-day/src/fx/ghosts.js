// Pieces made of light: our army reaching into the room, doubles, the rook that rolls over a whole rank. The same shapes as the statues on the board.
import * as THREE from 'three';
import { loadModel } from '../actors/format.js';
import { DEPTH_GLSL, depthUniforms } from './common.js';

const FILE = { p: 'st_pawn', n: 'st_knight', b: 'st_bishop', r: 'st_rook', q: 'st_queen', k: 'st_king' };
export function createGhosts(G) {
  const geo = {},
    live = [],
    pool = [];
  const uT = G.view.U.gTime;
  for (const k in FILE)
    loadModel(FILE[k])
      .then((m) => {
        const g = new THREE.BufferGeometry();
        for (const a of ['position', 'normal']) g.setAttribute(a, m.geometry.attributes[a]);
        g.setIndex(m.geometry.index);
        g.boundingBox = m.geometry.boundingBox;
        geo[k] = { g, h: m.geometry.boundingBox.max.y };
      })
      .catch(() => {});
  {
    const g = new THREE.TorusGeometry(0.34, 0.022, 8, 48);
    g.rotateX(Math.PI / 2);
    g.computeBoundingBox();
    geo.halo = { g, h: 1 };
  }
  const mk = () => {
    const u = {
      ...depthUniforms(G.view),
      uT,
      uCol: { value: new THREE.Color() },
      uA: { value: 0 },
      uH: { value: 30 },
      uCut: { value: 1 },
      uOut: { value: 0 },
      uF: { value: 1 },
      uN: { value: 0 },
    };
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vZ; void main() { vP = position; vN = normalize( normalMatrix * normal ); vec4 v = modelViewMatrix * vec4( position, 1.0 ); vV = v.xyz; vZ = - v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader:
          DEPTH_GLSL +
          /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vZ; uniform vec3 uCol; uniform float uA; uniform float uH; uniform float uCut; uniform float uOut; uniform float uF; uniform float uN; uniform float uT;
        float h( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); } float n( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
        void main() { float y = vP.y / uH; float m = n( vec3( vP.x, vP.y - uT * uH * 0.14, vP.z ) / uH * 9.0 ); float f = uOut * 1.25 - 0.25 * m; if ( y > uCut * 1.15 - 0.15 * m || ( uOut > 0.0 && y < f ) ) discard; float nv = abs( dot( normalize( vN ), normalize( vV ) ) ); float rim = pow( 1.0 - nv, mix( 5.4, 2.2, uF ) ); float edge = smoothstep( 0.10, 0.0, uCut * 1.15 - 0.15 * m - y ) * step( uCut, 0.99 ) + smoothstep( 0.14, 0.0, y - f ) * step( 0.001, uOut );
          float k = clamp( ( sceneZ() - vZ ) / 0.25, 0.0, 1.0 ) * uA * ( 1.0 - uN * ( 1.0 - smoothstep( 4.0, 10.0, vZ ) ) );      // (whoever is tall and leaps past the lens is glass there: in slow motion a knight's mane filled the picture for a second)
          vec3 c = uCol * ( rim * 1.5 + ( 0.10 + 0.16 * m * m ) * uF ) * ( 0.55 + 0.6 * y ) + uCol * edge * 2.5; gl_FragColor = vec4( c * k, clamp( 0.10 * uF + rim * 0.35, 0.0, 1.0 ) * k ); }`,
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 4;
    G.view.fxScene.add(m);
    return { m, u, busy: false };
  };
  return {
    /** kind p n b r q k. h: height in metres. step(g, t, dt) moves it and returns false when it is over. g: {x,y,z,ry,a (0..2),cut (0..1 how much of it exists, from the foot up), out (0..1 it goes, the foot first: the other way round a golden bowl was left on the floor)}. fill: how much of it is glass between its outlines (whoever runs through the room must not hide the fight) */
    add(kind, { x = 0, y = 0, z = 0, ry = 0, h = 6, col = [2.2, 1.35, 0.42], a = 0, cut = 1, fill = 1, step }) {
      const q = geo[kind];
      if (!q) return null;
      const s = pool.find((p) => !p.busy) || (pool.push(mk()), pool[pool.length - 1]);
      s.busy = true;
      const g = {
        x,
        y,
        z,
        ry,
        rx: 0,
        rz: 0,
        a,
        cut,
        out: 0,
        h,
        s,
        t: 0,
        step,
        stop() {
          g.dead = true;
        },
      };
      s.m.geometry = q.g;
      s.m.scale.setScalar(h / q.h);
      s.u.uH.value = q.h;
      s.u.uF.value = fill;
      s.u.uN.value = Math.max(0, Math.min(1, (h - 3) / 1.5));
      s.u.uCol.value.setRGB(col[0], col[1], col[2]);
      live.push(g);
      return g;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const g = live[i],
          { m, u } = g.s;
        g.t += dt;
        if (g.dead || g.step?.(g, g.t, dt) === false) {
          m.visible = false;
          g.s.busy = false;
          live.splice(i, 1);
          continue;
        }
        m.visible = g.a > 0.003;
        m.position.set(g.x, g.y, g.z);
        m.rotation.set(g.rx, g.ry, g.rz);
        u.uA.value = g.a;
        u.uCut.value = g.cut;
        u.uOut.value = g.out;
      }
    },
    clear() {
      for (const g of live) {
        g.s.m.visible = false;
        g.s.busy = false;
      }
      live.length = 0;
    },
    warm() {
      if (!pool.length) for (let i = 0; i < 3; i++) pool.push(mk());
    },
  };
}
