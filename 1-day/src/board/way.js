// THE WAY. Every square one may go to explains itself, but where does the walk as a whole lead? Whoever points at their king, or at anybody he cannot reach yet, sees his own shortest way there:
// a coin with a number on every square where he would stop, small pins of brass in between, crimson where there would be a fight. It is the shortest way on the board as it stands, not the best one, and they answer.
// The search is ChessGame.way(). One draw call, and only while somebody points.
import * as THREE from 'three';
import { sqX, sqZ, damp } from '../core/math.js';
import { COL } from './overlay.js';

const MAX = 220,
  PIN = 7.4,
  R0 = 10.5,
  CELL = 64;
const V = /* glsl */ `
attribute vec4 aP; attribute vec4 aK; uniform float uT; varying vec2 vU; varying vec4 vK; varying float vIn, vOrd;
void main(){
  float on = clamp((uT - aP.w) / .16, 0., 1.), s = aP.z * (1. + .55 * (1. - on) * (1. - on)); vIn = on; vOrd = aP.w; vU = position.xy * 2.; vK = aK;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aP.x + position.x * s * 2., .34 + aK.w * .02, aP.y - position.y * s * 2., 1.);
}`;
const F = /* glsl */ `
precision highp float;
varying vec2 vU; varying vec4 vK; varying float vIn, vOrd; uniform sampler2D tN; uniform float uA, uK, uT, uEnd; uniform vec3 cOurs, cTheirs;
vec4 O; void over(vec3 c, float a){ a = clamp(a, 0., 1.); O = vec4(c * a, a) + O * (1. - a); }
float disc(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, d); }
void main(){
  O = vec4(0.); float r = length(vU), aa = max(fwidth(vU.x), fwidth(vU.y)) * .9; if(r > 1.05 || vIn <= 0.) discard;
  vec3 k = vK.y > .5 ? cTheirs * .86 : cOurs * vec3(1., .84, .62), ink = vec3(.012, .010, .008);
  float w = vOrd - mod(uT * .62, max(uEnd, .2) + .7), run = exp(-w * w * 90.);
  if(vK.x < .5){
    vec2 q = vU / .62; float z = sqrt(max(0., 1. - dot(q, q))), li = .42 + .75 * max(0., dot(vec3(q, z), normalize(vec3(-.45, .65, .62))));
    over(ink, .62 * (1. - smoothstep(.35, 1., r))); over(k * li * (1. + 1.3 * run), disc(r, .62, aa));
  } else {
    float n = texture2D(tN, vec2((vK.z - 1. + clamp(vU.x * .74 + .5, 0., 1.)) / 12., clamp(vU.y * .74 + .5, 0., 1.))).a;
    over(ink, .55 * (1. - smoothstep(.80, 1.04, r))); over(mix(ink * 1.6, k * .16, .5), .93 * disc(r, .84, aa)); over(k * (.92 + .7 * run), disc(abs(r - .80), .055, aa)); over(k * .5, .8 * disc(abs(r - .66), .016, aa));
    over(mix(k, vec3(1., .93, .80), .55) * (1.05 + .5 * run), n);
  }
  O *= uA * vIn; if(O.a < .004) discard; gl_FragColor = vec4(O.rgb * uK, O.a);
}`;

export class Way {
  constructor(G) {
    this.G = G;
    const g = (this.geo = new THREE.InstancedBufferGeometry()),
      q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    g.setAttribute('aP', this.p);
    g.setAttribute('aK', this.k);
    g.instanceCount = 0;
    this.tex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.tex.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: V,
      fragmentShader: F,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        tN: { value: this.tex },
        uA: { value: 0 },
        uK: { value: 1 },
        uT: { value: 0 },
        uEnd: { value: 1 },
        cOurs: { value: COL.ours },
        cTheirs: { value: COL.theirs },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 7;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'way';
    G.view.scene.add(this.mesh);
    this.a = 0;
    this.want = null;
    this.shown = null;
    this.made = false;
  }
  /** the numbers, struck into the coins with the letters of the game */
  digits() {
    this.made = true;
    const c = document.createElement('canvas');
    c.width = CELL * 12;
    c.height = CELL;
    const x = c.getContext('2d');
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff';
    for (let i = 1; i <= 12; i++) {
      const t = String(i);
      x.font = `${t.length > 1 ? 46 : 58}px Marcellus, Georgia, serif`;
      const m = x.measureText(t),
        h = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent;
      x.fillText(t, (i - 0.5) * CELL, CELL / 2 + h / 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    this.mat.uniforms.tN.value = this.tex = t;
  }
  /** w: what ChessGame.way() gives, or null. The coin lies in the middle of an empty square; where somebody stands it lies at his feet, on our side, to the right */
  set(w) {
    if (w && (w.never || !w.stops.length)) w = null;
    const key = w ? w.from + '>' + w.stops.map((s) => s.sq).join() : '';
    if (key === this.key) return;
    this.key = key;
    this.want = w;
    if (!w) return;
    if (!this.made) this.digits();
    this.shown = w;
    const { p, k } = this;
    let n = 0,
      len = 0,
      at = w.from,
      form = w.kind;
    const add = (x, z, size, d, kind, red, num) => {
      if (n >= MAX) return;
      p.setXYZW(n, x, z, size, 0.1 + d * 0.0052);
      k.setXYZW(n, kind, red ? 1 : 0, num, kind);
      n++;
    };
    w.stops.forEach((s, i) => {
      const x0 = sqX(at),
        z0 = sqZ(at),
        x1 = sqX(s.sq),
        z1 = sqZ(s.sq),
        L =
          form === 'n'
            ? Math.abs(x1 - x0) > Math.abs(z1 - z0)
              ? [
                  [x0, z0],
                  [x1, z0],
                  [x1, z1],
                ]
              : [
                  [x0, z0],
                  [x0, z1],
                  [x1, z1],
                ]
            : [
                [x0, z0],
                [x1, z1],
              ];
      let all = 0;
      for (let j = 1; j < L.length; j++) all += Math.hypot(L[j][0] - L[j - 1][0], L[j][1] - L[j - 1][1]);
      const a = i ? 9.4 : R0 + 1,
        b = s.fight ? R0 + 2.6 : 9.4,
        m = Math.max(1, Math.round((all - a - b) / PIN));
      for (let j = 0; j <= m; j++) {
        let d = a + ((all - a - b) * j) / m;
        const D = d;
        if (all - a - b < 1 && j) break;
        for (let q = 1; q < L.length; q++) {
          const l = Math.hypot(L[q][0] - L[q - 1][0], L[q][1] - L[q - 1][1]);
          if (d <= l || q === L.length - 1) {
            const f = d / l;
            add(
              L[q - 1][0] + (L[q][0] - L[q - 1][0]) * f,
              L[q - 1][1] + (L[q][1] - L[q - 1][1]) * f,
              2.05,
              len + D,
              0,
              !!s.fight && all - D < 15,
              0,
            );
            break;
          }
          d -= l;
        }
      }
      len += all;
      const twice = w.stops.findIndex((y) => y.sq === s.sq) < i,
        side = s.fight || twice ? 9.6 : 0;
      add(x1 + side, z1 + side, 5.7 + 0.13 * (s.sq >> 3), len, 1, !!s.fight, Math.min(12, i + 1));
      at = s.sq;
      if (s.queen) form = 'q';
    });
    this.geo.instanceCount = n;
    p.needsUpdate = k.needsUpdate = true;
    this.mat.uniforms.uT.value = 0;
    this.mat.uniforms.uEnd.value = 0.1 + len * 0.0052;
    this.a = 0;
  }
  update(dt, fade = 1) {
    const u = this.mat.uniforms;
    this.a = damp(this.a, this.want ? 1 : 0, this.want ? 22 : 16, dt);
    const a = this.a * fade;
    this.mesh.visible = a > 0.01;
    if (!this.mesh.visible) return;
    u.uT.value += dt;
    u.uA.value = a;
    u.uK.value = 1.25 / (this.G.view.look?.exposure || 1);
  }
}
