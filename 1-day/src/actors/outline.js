// Nobody disappears. Whatever stands in front of a fighter (the king's robe, a pillar, a bookcase) lets his outline through: a thin line of light, gold for you, crimson for him.
// It is drawn in the effect scene from the light version of the figure (format.js: geometry.userData.low) and needs no picture of its own: the alpha channel of the
// colour target is free after the compose pass, so it holds the mask.  1 wipe  2 the figure, grown by some pixels in 16 directions: 1  3 the figure itself: 0  4 what is left gets the colour.
// All that only while something hides him: a probe (the light figure once, nothing written) asks the graphics card every frame whether any piece of him is covered.
// The same light version throws all the shadows: a shadow does not show the difference, and the big meshes are drawn only once.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from '../fx/common.js';
import { YOU } from './material.js';

/** the shadow pass takes the light mesh */
export function lightShadow(mesh) {
  const g = mesh.geometry,
    low = g.userData.low;
  if (!low) return;
  const full = g.index;
  mesh.onBeforeShadow = () => {
    g.index = low;
  };
  mesh.onAfterShadow = () => {
    g.index = full;
  };
}

const RING = 16;
const SKIN = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec4 gRes; varying vec4 vP;
void main() {
  #include <skinbase_vertex>
  vec3 transformed = position;
  #include <skinning_vertex>
  vec4 v = modelViewMatrix * vec4( transformed, 1.0 ); vP = vec4( v.xyz, 0.0 ); gl_Position = projectionMatrix * v;
  #ifdef HULL
    // two rings: a clear line and a faint one around it
    float i = float( gl_InstanceID ), outer = step( 7.5, i ), a = ( i + outer * 0.5 ) * 0.7853982, px = ( outer > 0.5 ? 3.0 : 1.5 ) * gRes.y / 1080.0; vP.w = outer > 0.5 ? 0.25 : 1.0;
    gl_Position.xy += vec2( cos( a ), sin( a ) ) * px * 2.0 * gRes.zw * gl_Position.w;
  #endif
}`;
const MASK =
  DEPTH_GLSL +
  /* glsl */ `
varying vec4 vP; uniform vec2 uGap; uniform vec4 uHero;
void main() {
  // his own arm in front of his own chest is not "something in front of him": it has to be nearer by a good deal
  float k = smoothstep( uGap.x, uGap.x * 1.5, - vP.z - sceneZ() ) * uGap.y;
  #ifdef FOE
    // you in front of him are not something that covers him: no red line ever runs across your back
    if ( k > 0.0 && uHero.w > 0.0 ) { vec3 d = sceneP() - uHero.xyz; if ( dot( d.xz, d.xz ) < uHero.w * uHero.w && d.y < 3.4 ) k = 0.0; }
  #endif
  #ifndef BODY
    if ( k < 0.004 ) discard; gl_FragColor = vec4( 0.0, 0.0, 0.0, k * vP.w );
  #else
    gl_FragColor = vec4( 0.0, 0.0, 0.0, k * 0.02 );
  #endif
}`;
// a rectangle around the figure on the screen, that is all the wiping and colouring touches. uBox.w = 0: nothing at all. Outside of the wiped rectangle the alpha is no mask but the
// distance (compose), so the colour must never be laid on without its own wipe, whoever draws it (world.warm draws stand-ins of everything that is invisible)
const RECT =
  'uniform vec4 uBox; void main() { if ( uBox.w <= 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; } vec4 c = projectionMatrix * viewMatrix * vec4( uBox.xyz, 1.0 ); vec2 r = uBox.w * vec2( projectionMatrix[0][0], projectionMatrix[1][1] ) / max( c.w - uBox.w, 0.05 ); gl_Position = vec4( clamp( c.xy / c.w + position.xy * 2.0 * r, -1.0, 1.0 ), 0.0, 1.0 ); }';
const COL = { hero: [1.75, 1.18, 0.46], ally: [0.8, 0.56, 0.24], foe: [1.3, 0.17, 0.07] },
  AMT = { hero: 1, ally: 0.5, foe: 0.62 };
const HERO = YOU,
  PLANE = new THREE.PlaneGeometry(1, 1);

const {
  ZeroFactor: O,
  OneFactor: I,
  AddEquation: ADD,
  MaxEquation: MAX,
  MinEquation: MIN,
  DstAlphaFactor: DA,
  OneMinusDstAlphaFactor: NDA,
} = THREE;
const mat = (name, uniforms, vertexShader, fragmentShader, defines, eqA, sA, dA, s = O, d = I) =>
  new THREE.ShaderMaterial({
    name,
    uniforms,
    vertexShader,
    fragmentShader,
    defines,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: ADD,
    blendSrc: s,
    blendDst: d,
    blendEquationAlpha: eqA,
    blendSrcAlpha: sA,
    blendDstAlpha: dA,
  });

// two more views of the same vertices: the light mesh once, and sixteen times
function lightGeometry(g) {
  if (g.userData.body) return g.userData;
  const make = (geo) => {
    for (const k of ['position', 'skinIndex', 'skinWeight']) geo.setAttribute(k, g.attributes[k]);
    geo.setIndex(g.userData.low || g.index);
    geo.boundingBox = g.boundingBox;
    geo.boundingSphere = g.boundingSphere;
    return geo;
  };
  g.userData.body = make(new THREE.BufferGeometry());
  const h = make(new THREE.InstancedBufferGeometry());
  h.instanceCount = RING;
  g.userData.hull = h;
  return g.userData;
}

const slots = new Uint8Array(20); // the four steps of one figure must not mix with those of another: everybody who is shown has his own place in the order
export class Outline {
  constructor(G, actor) {
    const src = actor.mesh,
      L = lightGeometry(src.geometry),
      who = actor.side === 'b' ? 'foe' : actor.role === 'hero' ? 'hero' : 'ally',
      F = who === 'foe' ? { FOE: 1 } : {},
      H = actor.height;
    this.A = actor;
    this.G = G;
    this.who = who;
    this.n = 3; // drawn three times before the first update, so that the programs are there (world.warm)
    const D = { ...depthUniforms(G.view), uGap: { value: new THREE.Vector2(Math.max(0.85, H * 0.42), AMT[who]) }, uHero: HERO };
    this.box = new THREE.Vector4(0, 0, 0, 0);
    const B = { uBox: { value: this.box } };
    const flat = (m) => new THREE.Mesh(PLANE, m),
      skin = (g, m) => {
        const o = new THREE.SkinnedMesh(g, m);
        o.boundingSphere = g.boundingSphere;
        o.bindMode = 'detached';
        o.bind(actor.skel, src.bindMatrix);
        return o;
      };
    this.set = [
      flat(mat('outWipe', B, RECT, 'void main() { gl_FragColor = vec4( 0.0 ); }', {}, ADD, O, O)),
      skin(L.hull, mat('outHull', D, SKIN, MASK, { HULL: 1, ...F }, MAX, I, I)),
      skin(L.body, mat('outBody', D, SKIN, MASK, { BODY: 1, ...F }, MIN, I, I)),
      // the colour is laid on, not added: a line on white marble has to be seen as well.  a * colour + (1 - a) * picture
      flat(
        mat(
          'outLight',
          { ...B, uCol: { value: new THREE.Vector3(...COL[who]) } },
          RECT,
          'uniform vec3 uCol; void main() { gl_FragColor = vec4( uCol, 0.0 ); }',
          {},
          ADD,
          O,
          I,
          DA,
          NDA,
        ),
      ),
    ];
    const P = (this.probe = skin(
        L.body,
        mat('outProbe', { ...D, uGap: { value: new THREE.Vector2(D.uGap.value.x, 1) } }, SKIN, MASK, F, ADD, O, I),
      )),
      gl = (this.gl = G.view.renderer.getContext()),
      T = gl.ANY_SAMPLES_PASSED_CONSERVATIVE;
    this.gap = D.uGap.value;
    this.amt = AMT[who];
    this.k = 0;
    this.want = 0;
    this.q = gl.createQuery?.() || null;
    let asks = false;
    P.frustumCulled = false;
    P.matrixAutoUpdate = false;
    P.renderOrder = 2.9;
    G.view.fxScene.add(P);
    P.onBeforeRender = () => {
      P.matrixWorld.copy(src.matrixWorld);
      if (this.q && !this.busy) {
        gl.beginQuery(T, this.q);
        asks = true;
      }
    };
    P.onAfterRender = () => {
      if (asks) {
        gl.endQuery(T);
        asks = false;
        this.busy = true;
      }
    };
    this.slot = -1;
    this.set.forEach((m, i) => {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = 3 + i * 0.01;
      G.view.fxScene.add(m);
    });
    for (const i of [1, 2]) this.set[i].onBeforeRender = () => this.set[i].matrixWorld.copy(src.matrixWorld);
    this.set[3].onAfterRender = () => {
      if (this.n > 0 && --this.n === 0) this.show(false);
    };
  }
  show(v) {
    if (this.on === v) return;
    this.on = v;
    for (const m of this.set) m.visible = v;
    if (this.slot >= 0) {
      slots[this.slot] = 0;
      this.slot = -1;
    }
    if (!v) {
      this.box.w = 0;
      return;
    }
    this.slot = slots.indexOf(0);
    if (this.slot >= 0) slots[this.slot] = 1;
    const at = 3 + (this.slot < 0 ? 19 : this.slot) * 0.05;
    this.set.forEach((m, i) => (m.renderOrder = at + i * 0.01));
  }
  update(dt) {
    const A = this.A,
      r = A.root,
      e = A.mesh.matrixWorld.elements,
      hero = this.who === 'hero';
    this.n = 0;
    const v = (this.probe.visible =
      r.visible && r.parent !== null && !A.dead && A.bornT === undefined && !(this.G.view.blind > 0.01 && !hero)); // (blindfolded you have to listen for the others, but yourself you feel, behind a king too: S4)
    if (this.busy && this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT_AVAILABLE)) {
      this.want = this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT) ? 1 : 0;
      this.busy = false;
    }
    if (!this.q) this.want = 1;
    this.k += ((v ? this.want : 0) - this.k) * (1 - Math.exp(-(dt || 0) * 16));
    this.gap.y = this.amt * this.k;
    this.show(v && this.k > 0.03);
    if (this.on) this.box.set(e[12], e[13] + A.height * 0.5, e[14], A.height * 1.25);
    if (hero) HERO.value.set(e[12], e[13], e[14], v ? 0.75 + A.radius : 0);
  }
  dispose() {
    this.show(false);
    if (this.who === 'hero') HERO.value.w = 0;
    if (this.q) this.gl.deleteQuery(this.q);
    for (const m of [this.probe, ...this.set]) {
      m.removeFromParent();
      m.material.dispose();
    }
  }
}
