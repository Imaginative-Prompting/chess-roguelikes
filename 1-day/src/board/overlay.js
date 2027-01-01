// What the board tells you: one shader plane just above the squares (legal moves, danger, cover, last move)
// and glowing ribbons that run from a piece to the square it covers.
import * as THREE from 'three';
import { SQ, sqId, sqX, sqZ, damp, clamp } from '../core/math.js';
import { Way } from './way.js';

const N = 64;
export const COL = {
  ours: new THREE.Color(0xf0b63c),
  theirs: new THREE.Color(0xe8341c),
  neutral: new THREE.Color(0xf2e8d2),
  brilliant: new THREE.Color(0x2fd0ba),
};

const VERT = /* glsl */ `
varying vec2 vP; varying float vD;
void main(){ vP = position.xy / ${SQ.toFixed(1)} + 4.0; vec4 mv = modelViewMatrix * vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vP; varying float vD;
uniform sampler2D tA, tB; uniform float uT, uFade, uThreat, uK; uniform vec2 uOne;
uniform vec3 cOurs, cTheirs, cNeutral, cBrill;
vec4 O;                                                                  // premultiplied: rgb + coverage
void over(vec3 c, float a){ a = clamp(a, 0., 1.); O = vec4(c * a, a) + O * (1. - a); }
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float seg(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, abs(d)); }
float disc(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, d); }
void main(){
  if(vP.x < 0. || vP.y < 0. || vP.x > 8. || vP.y > 8.) discard;
  O = vec4(0.); vec2 c = floor(vP), p = fract(vP) - .5; float aa = max(fwidth(vP.x), fwidth(vP.y)) * .9;
  vec4 A = texture2D(tA, (c + .5) / 8.), B = texture2D(tB, (c + .5) / 8.);
  float kind = floor(A.r * 255. / 32. + .5), show = B.a, danger = floor(A.g * 255. / 16. + .5), help = floor(A.b * 255. / 16. + .5), hov = A.a;
  float d = box(p, vec2(.462), .02), r = length(p), m = max(abs(p.x), abs(p.y)), n = min(abs(p.x), abs(p.y)), inside = disc(d, 0., aa);
  vec3 ink = vec3(.012, .010, .008);
  // last move: two quiet ivory corners and a breath of light
  float lm = B.r; if(lm > 0.){ float cn = step(.30, n); over(cNeutral * .55, lm * inside * .07); over(ink, lm * .35 * seg(d + .030, .022, aa) * cn); over(cNeutral * .75, lm * .8 * seg(d + .030, .010, aa) * cn); }
  // everything they cover (held key): a crimson glaze, denser for every one of them who looks here, and the same teeth as on the squares one can go to. A thin edge runs around the whole region
  float th = B.g * uThreat; if(th > 0.){
    float t1 = smoothstep(.05, .30, B.g), t2 = smoothstep(.45, .65, B.g), t3 = smoothstep(.80, .98, B.g), many = floor(B.g * 3. + .5);
    // uOne: only the one piece one points at (x), and whether he is ours (y). Then gold instead of crimson for ours, and a small ring on every square he reaches instead of the teeth
    vec3 glaze = mix(vec3(.27, .014, .008), vec3(.17, .098, .014), uOne.y), line = mix(cTheirs * .60, cOurs * vec3(1., .84, .62) * .62, uOne.y), dark = mix(vec3(.055, .006, .005), vec3(.035, .022, .004), uOne.y);
    float light = mod(c.x + c.y, 2.); over(glaze * (1. - .25 * t3), disc(box(p, vec2(.496), .0), 0., aa) * uThreat * (mix(.50, .66, light) * t1 + mix(.16, .10, light) * t2 + mix(.12, .08, light) * t3));
    if(uOne.x > 0.){ float q = uOne.x * uThreat * t1; over(ink, q * .5 * disc(r, .088, aa)); over(line, q * seg(r - .062, .013, aa)); }
    else for(int i = 0; i < 3; i++){ float fi = float(i); if(fi < many){ vec2 e = p - vec2((fi - (many - 1.) * .5) * .150, .420); float q = max(e.y, abs(e.x) * 1.5 - e.y - .112); over(ink, uThreat * .7 * disc(q, .024, aa)); over(cTheirs * .60, uThreat * disc(q, 0., aa)); } }
    for(int i = 0; i < 4; i++){ vec2 e = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(0., -1.); vec2 nc = c + e;
      float out4 = (nc.x < 0. || nc.y < 0. || nc.x > 7. || nc.y > 7.) ? 0. : texture2D(tB, (nc + .5) / 8.).g; float q = .5 - dot(p, e);
      float ed = uThreat * t1 * (1. - smoothstep(.04, .2, out4)); over(dark, ed * .8 * disc(q, .046, aa)); over(line, ed * disc(q, .018, aa)); }
  }
  // the colours stay at half their strength: brighter, and the tone mapping washes gold out to lemon and crimson to salmon
  if(kind > .5){
    bool atk = kind > 1.5 && kind < 2.5; vec3 k = kind > 2.5 ? cBrill : cOurs * vec3(1., .84, .62); vec3 lit = k * (.50 + .42 * hov);
    float pulse = .5 + .5 * sin(uT * 2.0 + (c.x + c.y) * .7), cn = step(.25, n);
    over(ink, show * inside * (.16 + .34 * hov) * smoothstep(-.05, .5, m)); over(k * .62, show * inside * (.10 + .16 * hov + .05 * pulse) * (.35 + .65 * smoothstep(.10, .5, m)));
    // who waits there? Their side of the frame (top) is crimson when they cover the square: seen before one points at it
    vec3 red = cTheirs * (.52 + .38 * hov), rim = mix(lit, red, danger > .5 ? smoothstep(-.06, .02, p.y) : 0.);
    over(ink, show * .5 * (seg(d + .040, .030, aa) * mix(.45, 1., cn)));
    over(rim, show * seg(d + .040, .011, aa) * (.62 + .38 * hov));
    over(rim, show * seg(d + .046, .024, aa) * cn);
    if(atk){ // a ring to strike
      float R = .335 - .010 * pulse, an = fract(atan(p.y, p.x) / 6.2831853 * 4. + .5) - .5;
      over(ink, show * .45 * seg(r - R, .034, aa)); over(cTheirs * (.60 + .40 * hov), show * seg(r - R, .018, aa));
      over(cTheirs * (.60 + .40 * hov), show * seg(r - R + .035, .030, aa) * step(abs(an), .045));
    } else { // a stud to step on
      over(ink, show * .45 * disc(r, .070, aa)); over(lit, show * disc(r, .046, aa)); over(lit, show * .5 * seg(r - .092 - .012 * pulse, .005, aa));
    }
    // cover, seen before one points at it: a tooth from their side (top) for each of them, half a shield from ours (bottom) for each of us. Where somebody stands the teeth sit in the corners, beside him
    for(int i = 0; i < 5; i++){ float fi = float(i);
      if(fi < danger){ float x = atk ? (mod(fi, 2.) * 2. - 1.) * (.345 - .15 * floor(fi * .5)) : (fi - (danger - 1.) * .5) * .150; vec2 e = p - vec2(x, .420); float q = max(e.y, abs(e.x) * 1.5 - e.y - .112); over(ink, show * .8 * disc(q, .026, aa)); over(cTheirs * (.56 + .36 * hov), show * disc(q, 0., aa)); }
      if(fi < help){ vec2 e = p - vec2((fi - (help - 1.) * .5) * .150, -.420); float q = max(-e.y, length(e) - .064); over(ink, show * .8 * disc(q, .024, aa)); over(cOurs * vec3(1., .84, .62) * (.56 + .36 * hov), show * disc(q, 0., aa)); }
    }
  }
  // the king: he stands, or he is in check
  float ck = B.b; if(ck > 0.){ float w = .5 + .5 * sin(uT * 4.); over(cTheirs, ck * inside * .22 * (.4 + .6 * w)); over(ink, ck * .5 * seg(r - .415, .026, aa)); over(cTheirs * 1.5, ck * seg(r - .415, .014, aa) * (.7 + .3 * w)); }
  O *= uFade; if(O.a < .003) discard;
  gl_FragColor = vec4(O.rgb * uK, O.a);
}`;

export class Overlay {
  constructor(G) {
    this.G = G;
    this.a = new Uint8Array(N * 4);
    this.b = new Uint8Array(N * 4);
    const tex = (d) => {
      const t = new THREE.DataTexture(d, 8, 8, THREE.RGBAFormat);
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    this.ta = tex(this.a);
    this.tb = tex(this.b);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation,
      toneMapped: false,
      uniforms: {
        tA: { value: this.ta },
        tB: { value: this.tb },
        uT: { value: 0 },
        uFade: { value: 0 },
        uThreat: { value: 0 },
        uK: { value: 1 },
        uOne: { value: new THREE.Vector2() },
        cOurs: { value: COL.ours },
        cTheirs: { value: COL.theirs },
        cNeutral: { value: COL.neutral },
        cBrill: { value: COL.brilliant },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SQ * 8, SQ * 8), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.12;
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'overlay';
    G.view.scene.add(this.mesh);
    this.s = Array.from({ length: N }, () => ({ kind: 0, danger: 0, help: 0, hov: 0, show: 0, last: 0, threat: 0, king: 0 }));
    this.t = Array.from({ length: N }, () => ({ kind: 0, danger: 0, help: 0, last: 0, threat: 0, king: 0 }));
    this.hover = -1;
    this.fade = 0;
    this.fadeTo = 0;
    this.threat = 0;
    this.held = this.one = false;
    this.all = null;
    this.only = null;
    this.many = false;
    this.lines = new Lines(G);
    this.way = new Way(G);
  }
  // targets: [{to, kind:'move'|'attack'|'power', threats:[], support:[]}]
  // the squares one only reaches with a power stand back behind one's own steps (`many`); whoever points at the sign of a power sees its squares alone (`only`)
  setTargets(list) {
    this.only = null;
    const w = list.filter((m) => m.kind === 'power' && m.power !== 'race').length;
    this.many = w > 2 && w < list.length;
    for (const t of this.t) {
      t.kind = 0;
      t.danger = t.help = 0;
      t.power = null;
    }
    for (const m of list) {
      const t = this.t[sqId(m.to)];
      t.power = m.power || null;
      t.kind = m.kind === 'attack' ? 2 : m.kind === 'power' ? 3 : 1;
      t.danger = Math.min(5, m.threats?.length || 0);
      t.help = Math.min(5, m.support?.length || 0);
      if (m.kind === 'attack') t.danger = Math.min(5, m.theirs?.length || 0);
    }
  }
  setLast(from, to) {
    for (const t of this.t) t.last = 0;
    if (from != null) this.t[sqId(from)].last = 0.7;
    if (to != null) this.t[sqId(to)].last = 1;
  }
  setKing(sq, on = 1) {
    for (const t of this.t) t.king = 0;
    if (sq != null) this.t[sqId(sq)].king = on;
  }
  // map: Map(sq -> [from..]) as ChessGame.covered() gives it
  setThreats(map) {
    this.all = map;
    if (!this.one) this.threatsOf(map);
  }
  threatsOf(map) {
    for (let i = 0; i < N; i++) this.t[i].threat = Math.min(1, (map?.get(i)?.length || 0) / 3);
  }
  /** only the squares of one piece (where he hits, where he helps); null = nobody any more */
  setReach(list, ours) {
    const u = this.mat.uniforms.uOne.value;
    this.one = !!list?.length;
    if (!this.one) return;
    u.set(1, ours ? 1 : 0);
    for (let i = 0; i < N; i++) this.t[i].threat = 0;
    for (const q of list) this.t[q].threat = 0.34;
    for (let i = 0; i < N; i++) this.s[i].threat = this.t[i].threat;
  }
  setHover(sq) {
    this.hover = sq != null ? sqId(sq) : -1;
  }
  /** a square lights up for a moment: something has changed there. teeth: how many of them look at it from now on */
  flash(sq, teeth) {
    const i = sqId(sq);
    this.s[i].flash = 1;
    if (teeth != null) this.t[i].danger = Math.min(5, teeth);
  }
  show(on) {
    this.fadeTo = on ? 1 : 0;
  }
  showThreats(on) {
    this.held = on;
    if (on) {
      this.one = false;
      this.mat.uniforms.uOne.value.set(0, 0);
      this.threatsOf(this.all);
    }
  }
  update(dt) {
    this.fade = damp(this.fade, this.fadeTo, 9, dt);
    this.threat = damp(this.threat, this.held ? 1 : this.one ? 0.8 : 0, this.one || this.held ? 12 : 16, dt);
    this.mesh.visible = this.fade > 0.004;
    this.lines.update(dt);
    this.way.update(dt, this.fade);
    if (!this.mesh.visible) return;
    const { a, b } = this;
    for (let i = 0; i < N; i++) {
      const s = this.s[i],
        t = this.t[i];
      if (t.kind) {
        s.kind = t.kind;
        s.danger = t.danger;
        s.help = t.help;
      }
      s.show = damp(
        s.show,
        !t.kind
          ? 0
          : this.only
            ? t.power === this.only
              ? 1
              : 0.1
            : this.many && t.kind === 3 && t.power !== 'race' && i !== this.hover
              ? 0.34
              : 1,
        10,
        dt,
      );
      s.hov = damp(s.hov, i === this.hover && t.kind ? 1 : 0, 16, dt);
      if (s.flash) {
        s.flash = damp(s.flash, 0, 2.4, dt);
        if (s.flash < 0.01) s.flash = 0;
      }
      s.last = damp(s.last, t.last, 8, dt);
      s.threat = damp(s.threat, t.threat, 10, dt);
      s.king = damp(s.king, t.king, 8, dt);
      const o = i * 4;
      a[o] = s.show > 0.01 ? s.kind * 32 : 0;
      a[o + 1] = s.danger * 16;
      a[o + 2] = s.help * 16;
      a[o + 3] = clamp(Math.max(s.hov, s.flash || 0)) * 255;
      b[o] = clamp(s.last) * 255;
      b[o + 1] = clamp(s.threat) * 255;
      b[o + 2] = clamp(s.king) * 255;
      b[o + 3] = clamp(s.show) * 255;
    }
    this.ta.needsUpdate = this.tb.needsUpdate = true;
    const u = this.mat.uniforms;
    u.uK.value = 1 / (this.G.view.look?.exposure || 1);
    u.uT.value += dt;
    u.uFade.value = this.fade;
    u.uThreat.value = this.threat;
  }
}

// Ribbons of light along the real lines of the pieces: gold = helps you there, crimson = will hit you there.
const LV = /* glsl */ `
attribute float aLen, aSide; uniform float uW; varying float vL, vS; 
void main(){ vL = aLen; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const LF = /* glsl */ `
precision highp float; varying float vL, vS; uniform float uT, uA, uLen, uK; uniform vec3 uC;
void main(){ float e = clamp(1. - abs(vS), 0., 1.); float core = smoothstep(0., .5, e), run = fract(vL / 9. - uT * 1.6); float dash = smoothstep(.0, .12, run) * (1. - smoothstep(.5, .75, run));
 float ends = smoothstep(0., 8., vL) * smoothstep(0., 6., uLen - vL + 3.); float a = uA * ends * clamp(e * e * .34 + core * dash * .95, 0., 1.), k = uA * ends * .62 * smoothstep(0., .7, e); if(a + k < .004) discard; gl_FragColor = vec4(uC * a * uK, a + k * (1. - a)); }`;
class Lines {
  constructor(G) {
    this.G = G;
    this.group = new THREE.Group();
    G.view.scene.add(this.group);
    this.pool = [];
    this.live = [];
  }
  path(from, to, kind) {
    const x0 = sqX(from),
      z0 = sqZ(from),
      x1 = sqX(to),
      z1 = sqZ(to);
    if (kind === 'n') {
      const lx = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      return lx
        ? [
            [x0, z0],
            [x1, z0],
            [x1, z1],
          ]
        : [
            [x0, z0],
            [x0, z1],
            [x1, z1],
          ];
    }
    return [
      [x0, z0],
      [x1, z1],
    ];
  }
  build(m, pts, w) {
    // cut the ends so that the line starts at the base of the piece and stops inside the square
    const pos = [],
      len = [],
      side = [],
      idx = [];
    let L = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      const d1 = norm(p[0] - a[0], p[1] - a[1]),
        d2 = norm(b[0] - p[0], b[1] - p[1]);
      let nx = -(d1[1] + d2[1]),
        nz = d1[0] + d2[0];
      const l = Math.hypot(nx, nz) || 1;
      nx /= l;
      nz /= l;
      const k = i > 0 && i < pts.length - 1 ? Math.SQRT2 : 1;
      if (i) L += Math.hypot(p[0] - a[0], p[1] - a[1]);
      for (const s of [-1, 1]) {
        pos.push(p[0] + nx * s * w * k, 0, p[1] + nz * s * w * k);
        len.push(L);
        side.push(s);
      }
      if (i) {
        const j = i * 2;
        idx.push(j - 2, j - 1, j, j - 1, j + 1, j);
      }
    }
    const g = m.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLen', new THREE.Float32BufferAttribute(len, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    m.material.uniforms.uLen.value = L;
  }
  // list: [{from,to,kind,side:'ours'|'theirs', a?: how strong}]
  set(list) {
    const key = list.map((l) => `${l.from}-${l.to}${l.side}${l.a || ''}`).join();
    if (key === this.key) return;
    this.key = key;
    for (const m of this.live) m.userData.to = 0;
    for (const l of list) {
      const m = this.pool.pop() || this.make();
      const pts = this.path(l.from, l.to, l.kind);
      const [p, q] = [pts[0], pts[1]],
        d = norm(q[0] - p[0], q[1] - p[1]);
      pts[0] = [p[0] + d[0] * 9, p[1] + d[1] * 9];
      this.build(m, pts, 1.7);
      m.material.uniforms.uC.value = COL[l.side];
      m.userData.to = l.a ?? (l.side === 'theirs' ? 1 : 0.85);
      m.userData.a = 0;
      m.visible = true;
      this.live.push(m);
    }
  }
  make() {
    const mat = new THREE.ShaderMaterial({
      vertexShader: LV,
      fragmentShader: LF,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uA: { value: 0 }, uLen: { value: 1 }, uK: { value: 1 }, uC: { value: COL.ours } },
    });
    const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    m.position.y = 0.35;
    m.renderOrder = 6;
    m.frustumCulled = false;
    this.group.add(m);
    return m;
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const m = this.live[i],
        u = m.material.uniforms;
      m.userData.a = damp(m.userData.a, m.userData.to, 12, dt);
      u.uA.value = m.userData.a;
      u.uT.value += dt;
      u.uK.value = 0.86 / (this.G.view.look?.exposure || 1);
      if (!m.userData.to && m.userData.a < 0.01) {
        m.visible = false;
        this.live.splice(i, 1);
        this.pool.push(m);
      }
    }
  }
}
const norm = (x, y) => {
  const l = Math.hypot(x, y);
  return l ? [x / l, y / l] : [0, 0];
};
