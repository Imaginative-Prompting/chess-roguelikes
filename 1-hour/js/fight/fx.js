// Everything that flies, glows, warns and breaks in a fight. One pool each, no allocation while it runs.
import * as THREE from 'three';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), S = new THREE.Vector3();
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const C = (c) => c instanceof THREE.Color ? c : new THREE.Color(c);

// ---------- floor decals: warnings, shocks, slashes ----------
const DECAL_VS = `
uniform vec3 uBox; varying vec2 vP;
void main(){ vP = vec2(position.x*uBox.x, position.z*uBox.y + uBox.z);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(vP.x, 0., vP.y, 1.); }`;

const TELE_FS = `
uniform int uShape; uniform vec4 uS; uniform float uT, uA, uFlash, uTime, uBlind; uniform vec3 uCol; varying vec2 vP;
float box(vec2 p, vec2 b){ vec2 q = abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
void main(){
  float d, t; float l = length(vP);
  if(uShape==0){ d = l-uS.x; t = l/uS.x; }
  else if(uShape==1){ d = abs(l-uS.x)-uS.y*.5; t = 1.-smoothstep(0.,uS.y*.5,abs(l-uS.x)); t = 1.-t; }
  else if(uShape==2){ d = box(vP-vec2(0.,uS.x*.5), vec2(uS.y*.5,uS.x*.5)); t = vP.y/uS.x; }
  else { float a = abs(atan(vP.x,vP.y)); d = max(l-uS.x, (a-uS.y*.5)*max(l,.001)); t = l/uS.x; }
  float px = fwidth(d)*1.2+.012;
  float inside = 1.-smoothstep(-px,px,d);
  float line = 1.-smoothstep(.035,.035+px*1.6,abs(d+.05));
  float fill = inside*(1.-smoothstep(uT-.015,uT+.015,t));
  if(uShape==2 && uS.y<.4){ line = inside*(.35+.65*step(t,uT)); }
  float edge = inside*exp(-abs(t-uT)*22.)*step(.02,uT);
  float glow = inside*exp(d*2.6)*.55;
  float hatch = inside*smoothstep(.42,.5,abs(fract((vP.x+vP.y)*.9-uTime*.5)-.5))*.10;
  float soft = (1.-smoothstep(0.,.55,d))*(1.-inside)*.28;
  float a = inside*.20 + fill*.34 + line*.95 + edge*.55 + glow*.5 + hatch + soft;
  vec3 c = mix(uCol*.72, uCol*2.4, clamp(line+edge*.8+uFlash,0.,1.));
  c = mix(c, vec3(3.2,2.7,2.2), uFlash*.7*inside);
  a = mix(a, inside*.62, uFlash*.8);
  // blindfolded you hear it begin, have to remember where, and hear it again just before it lands
  if(uBlind>.5){ float heard = max(exp(-uT*4.5), pow(clamp(uT,0.,1.),5.)*.9)+.10; c = uCol*mix(6.,30.,clamp(line+uFlash,0.,1.)*heard); a = clamp(line*.95*heard + edge*.25 + uFlash*inside*.5, 0., 1.); }
  gl_FragColor = vec4(c, clamp(a,0.,1.)*uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SHOCK_FS = `
uniform float uT, uR, uW; uniform vec3 uCol; varying vec2 vP;
void main(){ float l = length(vP); float r = uR*(1.-pow(1.-uT,3.)); float w = max(.05, min(uW*(1.-uT*.6), r*.42)); // never wider than the ring itself, or it fills up in slow motion
  float a = smoothstep(r-w,r,l); a = a*a*(1.-smoothstep(r,r+.09,l)); a *= pow(1.-uT,1.3);
  float in_ = (1.-smoothstep(0.,r,l))*.10*pow(1.-uT,3.); a *= .8;
  gl_FragColor = vec4(uCol*(1.+a*2.2), clamp(a+in_,0.,1.)); 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SLASH_FS = `
uniform float uT, uR, uArc, uDir, uThick; uniform vec3 uCol; varying vec2 vP;
float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ float l = length(vP); float a = atan(vP.x,vP.y)*uDir; float u = (a+uArc*.5)/uArc;
  if(u<0.||u>1.) discard;
  float head = clamp(.5+uT*2.6,0.,1.2); float tail = head-u; 
  float body = smoothstep(0.,.03,tail)*exp(-max(tail,0.)*1.5);
  float th = uThick*sin(clamp(u,0.,1.)*3.14159)*.9+.05; float rr = uR;
  float in0 = smoothstep(rr-th*3.9, rr-th*.1, l)*(1.-smoothstep(rr-.02, rr+.05, l));
  float streak = .55+.65*n(vec2(l*9.,a*3.+uT*4.));
  float fade = pow(1.-clamp((uT-.35)/.65,0.,1.),1.6);
  float e = exp(-abs(l-rr+.06)*9.);
  float al = in0*body*streak*fade;
  vec3 c = mix(uCol*1.5, vec3(3.4), clamp(e*body*1.2,0.,1.));
  gl_FragColor = vec4(c*al*1.6, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BEAM_FS = `
uniform float uT, uL, uW, uTime; uniform vec3 uCol; varying vec2 vP;
void main(){ float x = abs(vP.x)/(uW*.5); float y = vP.y/uL; float k = pow(1.-uT,1.5);
  float w = mix(1.,.22,uT); float core = 1.-smoothstep(0.,.34*w,x); float gl = exp(-x*3.2/w);
  float ends = smoothstep(0.,.02,y)*(1.-smoothstep(.985,1.,y));
  float fl = .85+.15*sin(vP.y*7.-uTime*60.);
  float a = (core+gl*.8)*k*ends*fl; vec3 c = mix(uCol*2.2, vec3(4.), core);
  gl_FragColor = vec4(c*a, a); 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// a thrust: a blade of light, wide behind and sharp in front
const THRUST_FS = `
uniform float uT, uL, uW; uniform vec3 uCol; varying vec2 vP;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ float y = vP.y/uL; float x = abs(vP.x)/(uW*.5); float head = clamp(.62+uT*3.,0.,1.); float yy = y/max(head,.001); if(yy>1.||y<0.) discard;
  float prof = pow(yy,.55)*pow(max(0.,1.-yy),.42)*1.75; float w = prof*mix(1.,.35,uT); if(w<.001) discard;
  float body = 1.-smoothstep(w*.55,w,x); float core = 1.-smoothstep(0.,w*.33+.001,x); float lines = .6+.55*h(floor((vP.x/uW)*22.)+7.);
  float tail = smoothstep(uT*1.25-.35,uT*1.25+.25,yy); float fade = pow(1.-uT,1.25);
  float a = (body*lines*.75+core)*tail*fade; vec3 c = mix(uCol*1.7, vec3(3.6), core*.9*tail);
  gl_FragColor = vec4(c*a, a*.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// broken floor under a heavy blow. Stays for a while and glows at first
const CRACK_FS = `
uniform float uT, uR, uSeed; uniform vec3 uCol; varying vec2 vP;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+uSeed)*43758.5453); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec2 vor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h(i+g),h(i+g+31.7)); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }
void main(){ float l = length(vP)/uR; if(l>1.) discard; vec2 q = vP*1.15/(.35+.4*l*2.); q += (vec2(n(vP*2.),n(vP*2.+9.))-.5)*.5; vec2 v = vor(q+uSeed);
  float e = v.y-v.x; float w = .11*(1.-l)*(1.-l)+.006; float c = (1.-smoothstep(w*.4,w,e))*(1.-smoothstep(.55,.98,l+n(vP*1.5)*.35)); float dust = (1.-smoothstep(0.,.75,l))*.32*n(vP*3.);
  float life = 1.-smoothstep(.72,1.,uT); float hot = exp(-uT*26.); vec3 col = mix(vec3(.012,.010,.009), uCol*2.6, hot*c); 
  gl_FragColor = vec4(col, clamp(c*.88+dust,0.,1.)*life);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class DecalPool {
  constructor(parent, fs, uniforms, { additive = false, order = 3, depthTest = true } = {}) {
    this.parent = parent; this.free = []; this.live = []; this.order = order;
    this.geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.make = () => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: DECAL_VS, fragmentShader: fs, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide,
        blending: additive ? THREE.CustomBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: Object.assign({ uBox: { value: new THREE.Vector3(1, 1, 0) } }, uniforms()),
      });
      if (additive) { mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendEquation = THREE.AddEquation; }
      const m = new THREE.Mesh(this.geo, mat); m.frustumCulled = false; m.renderOrder = this.order; m.visible = false; m.castShadow = m.receiveShadow = false;
      parent.add(m); return m;
    };
  }
  get() { const m = this.free.pop() || this.make(); m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(1); this.live.push(m); return m; }
  put(m) { m.visible = false; const i = this.live.indexOf(m); if (i >= 0) this.live.splice(i, 1); this.free.push(m); }
  warm(n) { const a = []; for (let i = 0; i < n; i++) a.push(this.get()); a.forEach(m => this.put(m)); }
}

// ---------- particles: quads that stretch along their speed ----------
const PART_VS = `
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec3 iSz; varying vec4 vC; varying vec2 vU; varying float vS;
void main(){ vC = iCol; vU = position.xy*2.; vec4 c = modelViewMatrix*vec4(iPos,1.); vec3 v = (modelViewMatrix*vec4(iVel,0.)).xyz;
  float sp = length(v.xy); vec2 d = sp>.01 ? v.xy/sp : vec2(0.,1.); vec2 n = vec2(-d.y,d.x);
  float len = iSz.x + sp*iSz.y; vS = step(.001,iSz.y);
  float ca = cos(iSz.z), sa = sin(iSz.z); vec2 q = position.xy; if(iSz.y<=0.) q = mat2(ca,sa,-sa,ca)*q;
  c.xy += d*q.y*len + n*q.x*iSz.x; gl_Position = projectionMatrix*c; }`;
const PART_FS = `
varying vec4 vC; varying vec2 vU; varying float vS;
void main(){ float r = length(vU); float a = vS>.5 ? (1.-smoothstep(.0,1.,abs(vU.x)))*(1.-smoothstep(.55,1.,abs(vU.y))) : pow(max(0.,1.-r),SOFT);
  if(a*vC.a<.004) discard; gl_FragColor = vec4(vC.rgb, a*vC.a); 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Particles {
  constructor(parent, max, additive) {
    this.max = max; this.n = 0; this.p = [];
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.a = {}; for (const [k, s] of [['iPos', 3], ['iVel', 3], ['iCol', 4], ['iSz', 3]]) { const at = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); this.a[k] = at; }
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, defines: { SOFT: additive ? '1.6' : '1.1' } });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 9 : 7; parent.add(this.mesh);
    for (let i = 0; i < max; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, a: 1, s0: 1, s1: 0, st: 0, t: 0, l: 1, gr: 0, dr: 0, rot: 0, vr: 0, bounce: 0 });
  }
  add() { if (this.n >= this.max) { const o = this.p[Math.floor(Math.random() * this.max)]; o.t = 0; return o; } const o = this.p[this.n++]; o.t = 0; o.rot = Math.random() * 6.28; o.vr = 0; o.bounce = 0; return o; }
  update(dt) {
    const { iPos, iVel, iCol, iSz } = this.a; const P = iPos.array, W = iVel.array, K = iCol.array, Z = iSz.array;
    for (let i = 0; i < this.n;) {
      const o = this.p[i]; o.t += dt;
      if (o.t >= o.l) { this.n--; this.p[i] = this.p[this.n]; this.p[this.n] = o; continue; }
      const dr = Math.exp(-o.dr * dt); o.vx *= dr; o.vz *= dr; o.vy = o.vy * dr - o.gr * dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rot += o.vr * dt;
      if (o.y < 0.04 && o.gr > 0) { o.y = 0.04; o.vy *= -o.bounce; o.vx *= 0.6; o.vz *= 0.6; }
      const u = o.t / o.l, f = o.fadeIn ? Math.min(1, u / o.fadeIn) * (1 - u) : (1 - u * u);
      const j = i * 3, k = i * 4; P[j] = o.x; P[j + 1] = o.y; P[j + 2] = o.z; W[j] = o.vx; W[j + 1] = o.vy; W[j + 2] = o.vz;
      K[k] = o.r; K[k + 1] = o.g; K[k + 2] = o.b; K[k + 3] = o.a * f; Z[j] = o.s0 + (o.s1 - o.s0) * u; Z[j + 1] = o.st; Z[j + 2] = o.rot; i++;
    }
    this.mesh.geometry.instanceCount = this.n;
    for (const at of [iPos, iVel, iCol, iSz]) { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; }
  }
}

// ---------- chips of stone and wood ----------
class Debris {
  constructor(parent, max) {
    this.max = max; this.i = 0; this.c = [];
    const g = new THREE.DodecahedronGeometry(0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.15, p.getY(i) * .62, p.getZ(i) * .85); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .55, metalness: .05 }), max);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh);
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < max; i++) { this.c.push({ on: false, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, t: 0, l: 1 }); M.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, c); }
  }
  add(x, y, z, vx, vy, vz, s, color, life = 3) {
    const i = this.i; this.i = (this.i + 1) % this.max; const o = this.c[i];
    Object.assign(o, { on: true, x, y, z, vx, vy, vz, rx: rnd(6), ry: rnd(6), rz: rnd(6), wx: rnd(-12, 12), wy: rnd(-12, 12), wz: rnd(-12, 12), s, t: 0, l: life });
    this.mesh.setColorAt(i, C(color)); this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const o = this.c[i]; if (!o.on) continue; any = true; o.t += dt;
      if (o.t > o.l) { o.on = false; M.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, M); continue; }
      o.vy -= 26 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const fl = o.s * .32; if (o.y < fl) { o.y = fl; if (Math.abs(o.vy) > 1.5) { o.vy *= -.38; } else o.vy = 0; o.vx *= .62; o.vz *= .62; o.wx *= .5; o.wy *= .5; o.wz *= .5; }
      if (Math.abs(o.x) > 10.8) { o.x = Math.sign(o.x) * 10.8; o.vx *= -.5; } if (Math.abs(o.z) > 10.8) { o.z = Math.sign(o.z) * 10.8; o.vz *= -.5; }
      o.rx += o.wx * dt; o.ry += o.wy * dt; o.rz += o.wz * dt;
      const k = Math.min(1, (o.l - o.t) * 2.5) * o.s; E.set(o.rx, o.ry, o.rz); Q.setFromEuler(E); M.compose(V.set(o.x, o.y, o.z), Q, S.setScalar(k)); this.mesh.setMatrixAt(i, M);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export const COL = { danger: new THREE.Color(0xff2a18), dangerAlt: new THREE.Color(0xff6a10), ally: new THREE.Color(0x58c8ff), gold: new THREE.Color(0xffc558), white: new THREE.Color(0xfff2dc), violet: new THREE.Color(0xa86bff), poison: new THREE.Color(0x7be04a), steel: new THREE.Color(0xbfd8ff), blood: new THREE.Color(0x8a0f12) };

export class FX {
  constructor(group, { textLayer } = {}) {
    this.group = group; this.time = 0;
    this.tele = new DecalPool(group, TELE_FS, () => ({ uShape: { value: 0 }, uS: { value: new THREE.Vector4() }, uT: { value: 0 }, uA: { value: 1 }, uFlash: { value: 0 }, uTime: { value: 0 }, uBlind: { value: 0 }, uCol: { value: new THREE.Color() } }), { order: 2 });
    this.shocks = new DecalPool(group, SHOCK_FS, () => ({ uT: { value: 0 }, uR: { value: 1 }, uW: { value: 1 }, uCol: { value: new THREE.Color() } }), { order: 4 });
    this.slashes = new DecalPool(group, SLASH_FS, () => ({ uT: { value: 0 }, uR: { value: 1 }, uArc: { value: 1 }, uDir: { value: 1 }, uThick: { value: .4 }, uCol: { value: new THREE.Color() } }), { additive: true, order: 8 });
    this.beams = new DecalPool(group, BEAM_FS, () => ({ uT: { value: 0 }, uL: { value: 1 }, uW: { value: 1 }, uTime: { value: 0 }, uCol: { value: new THREE.Color() } }), { additive: true, order: 8 });
    this.thrusts = new DecalPool(group, THRUST_FS, () => ({ uT: { value: 0 }, uL: { value: 1 }, uW: { value: 1 }, uCol: { value: new THREE.Color() } }), { additive: true, order: 8 });
    this.cracks = new DecalPool(group, CRACK_FS, () => ({ uT: { value: 0 }, uR: { value: 1 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color() } }), { order: 1 }); this.thrusts.warm(3); this.cracks.warm(4);
    this.tele.warm(10); this.shocks.warm(5); this.slashes.warm(4); this.beams.warm(4);
    this.sparks = new Particles(group, 900, true); this.dust = new Particles(group, 420, false);
    this.debris = new Debris(group, 170);
    this.anims = [];   // {m,pool,t,l,fn}
    this.layer = textLayer || (() => { let d = document.getElementById('fight-text'); if (!d) { d = document.createElement('div'); d.id = 'fight-text'; d.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:20'; document.body.appendChild(d); } return d; })();
    this.texts = []; this.textPool = [];
  }
  // a warning on the floor. returns a handle: {set(p), flash(), cancel()}
  telegraph(o) {
    const m = this.tele.get(), u = m.material.uniforms, P = 0.8;
    const shape = { circle: 0, ring: 1, line: 2, cone: 3 }[o.shape];
    u.uShape.value = shape; u.uBlind.value = this.blind ? 1 : 0; u.uT.value = 0; u.uA.value = 0; u.uFlash.value = 0; u.uCol.value.copy(C(o.color || COL.danger));
    const place = (o) => {
      if (shape === 0) { u.uS.value.set(o.r, 0, 0, 0); u.uBox.value.set(o.r + P, o.r + P, 0); }
      else if (shape === 1) { u.uS.value.set(o.r, o.width, 0, 0); u.uBox.value.set(o.r + o.width + P, o.r + o.width + P, 0); }
      else if (shape === 2) { u.uS.value.set(o.len, o.width, 0, 0); u.uBox.value.set(o.width / 2 + P, o.len / 2 + P, o.len / 2); }
      else { u.uS.value.set(o.r, o.arc, 0, 0); u.uBox.value.set(o.r + P, o.r + P, 0); }
      m.position.set(o.x, 0.035 + Math.random() * .01, o.z); m.rotation.y = o.angle || 0;
    };
    place(o);
    const h = { o, t: 0, time: o.time || .6, done: false, flashT: 0, m, u, place, dead: false };
    h.cancel = () => { if (!h.dead) { h.fade = h.fade || .14; } };
    h.flash = () => { h.flashT = .16; h.fade = .22; u.uT.value = 1.05; };
    h.kill = () => { if (!h.dead) { h.dead = true; this.tele.put(m); } };
    this.teles = this.teles || []; this.teles.push(h); return h;
  }
  _teles(dt) {
    const L = this.teles; if (!L) return;
    for (let i = L.length - 1; i >= 0; i--) {
      const h = L[i]; if (h.dead) { L.splice(i, 1); continue; }
      h.t += dt; const u = h.u; u.uTime.value = this.time;
      if (h.fade !== undefined) { h.fade -= dt; h.flashT -= dt; u.uFlash.value = Math.max(0, h.flashT / .16); u.uA.value = Math.max(0, Math.min(u.uA.value, h.fade / .14)); if (h.fade <= 0) { h.kill(); L.splice(i, 1); } continue; }
      u.uT.value = Math.min(1, h.t / h.time) * 1.02; u.uA.value = Math.min(1, h.t / .08);
      if (h.t > h.time + 1.2) h.cancel();
    }
  }
  _anim(pool, m, l, fn) { this.anims.push({ pool, m, t: 0, l, fn }); fn(0, m); }
  shock(x, z, { r = 4, w = 1.1, color = COL.white, time = .5, y = .05 } = {}) { const m = this.shocks.get(), u = m.material.uniforms; u.uR.value = r; u.uW.value = w; u.uCol.value.copy(C(color)); u.uBox.value.set(r + .3, r + .3, 0); m.position.set(x, y, z); this._anim(this.shocks, m, time, k => { u.uT.value = k; }); }
  slash(x, z, angle, { r = 3, arc = 2.2, time = .26, color = COL.steel, dir = 1, y = 1.05, tilt = 0, thick = .72 } = {}) {
    const m = this.slashes.get(), u = m.material.uniforms; u.uR.value = r; u.uArc.value = arc; u.uDir.value = dir; u.uThick.value = thick; u.uCol.value.copy(C(color)); u.uBox.value.set(r + .2, r + .2, 0);
    m.position.set(x, y, z); m.rotation.set(0, angle, tilt, 'YXZ'); this._anim(this.slashes, m, time, k => { u.uT.value = k; });
  }
  beam(x, z, angle, len, { width = 1.2, color = COL.white, time = .32, y = 1.1 } = {}) {
    const m = this.beams.get(), u = m.material.uniforms; u.uL.value = len; u.uW.value = width; u.uCol.value.copy(C(color)); u.uBox.value.set(width / 2, len / 2, len / 2);
    m.position.set(x, y, z); m.rotation.y = angle; this._anim(this.beams, m, time, k => { u.uT.value = k; u.uTime.value = this.time; });
  }
  thrust(x, z, angle, len, { width = 1.5, color = COL.white, time = .22, y = 1.1 } = {}) { const m = this.thrusts.get(), u = m.material.uniforms; u.uL.value = len; u.uW.value = width; u.uCol.value.copy(C(color)); u.uBox.value.set(width / 2, len / 2, len / 2); m.position.set(x, y, z); m.rotation.y = angle; this._anim(this.thrusts, m, time, k => { u.uT.value = k; }); }
  crack(x, z, r = 2.6, { color = 0xff7a30, time = 9 } = {}) { const m = this.cracks.get(), u = m.material.uniforms; u.uR.value = r; u.uSeed.value = Math.random() * 60; u.uCol.value.copy(C(color)); u.uBox.value.set(r, r, 0); m.position.set(x, .018 + Math.random() * .008, z); this._anim(this.cracks, m, time, k => { u.uT.value = k; }); }
  burst(x, y, z, { color = COL.gold, n = 14, speed = 9, up = 4, size = .09, life = .45, dirX = 0, dirZ = 0, spread = 1, grav = 16, streak = .035, hot = 2.2 } = {}) {
    const c = C(color);
    for (let i = 0; i < n; i++) { const o = this.sparks.add(), a = rnd(6.283), s = speed * rnd(.3, 1); o.x = x; o.y = y; o.z = z; o.vx = Math.sin(a) * s * spread + dirX * speed * rnd(.4, 1.3); o.vz = Math.cos(a) * s * spread + dirZ * speed * rnd(.4, 1.3); o.vy = rnd(-.2, 1) * up; const h = rnd(.6, 1) * hot; o.r = c.r * h; o.g = c.g * h; o.b = c.b * h; o.a = 1; o.s0 = size * rnd(.6, 1.3); o.s1 = 0; o.st = streak; o.l = life * rnd(.5, 1.2); o.gr = grav; o.dr = 1.5; o.bounce = .4; o.fadeIn = 0; }
  }
  motes(x, y, z, { color = COL.gold, n = 8, size = .14, life = .9, rise = 2.2, r = .6, hot = 2 } = {}) { const c = C(color); for (let i = 0; i < n; i++) { const o = this.sparks.add(), a = rnd(6.283), d = rnd(r); o.x = x + Math.sin(a) * d; o.z = z + Math.cos(a) * d; o.y = y + rnd(.4); o.vx = Math.sin(a) * .5; o.vz = Math.cos(a) * .5; o.vy = rise * rnd(.4, 1.2); o.r = c.r * hot; o.g = c.g * hot; o.b = c.b * hot; o.a = .9; o.s0 = size * rnd(.6, 1.2); o.s1 = 0; o.st = 0; o.l = life * rnd(.6, 1.2); o.gr = 0; o.dr = .8; o.fadeIn = .15; } }
  smoke(x, y, z, { color = 0x9a8f80, n = 8, size = .9, life = .7, speed = 3, up = 1, a = .32, dirX = 0, dirZ = 0 } = {}) { const c = C(color); for (let i = 0; i < n; i++) { const o = this.dust.add(), k = rnd(6.283), s = speed * rnd(.3, 1); o.x = x + Math.sin(k) * .2; o.y = y + rnd(.3); o.z = z + Math.cos(k) * .2; o.vx = Math.sin(k) * s + dirX * speed; o.vz = Math.cos(k) * s + dirZ * speed; o.vy = up * rnd(.3, 1); const h = rnd(.75, 1.1); o.r = c.r * h; o.g = c.g * h; o.b = c.b * h; o.a = a; o.s0 = size * rnd(.5, .9); o.s1 = size * rnd(1.5, 2.4); o.st = 0; o.l = life * rnd(.6, 1.2); o.gr = 0; o.dr = 2.6; o.vr = rnd(-1, 1); o.fadeIn = .12; } }
  chips(x, y, z, { color = 0xcbb894, n = 8, speed = 6, up = 6, size = .22, dirX = 0, dirZ = 0, life = 2.6 } = {}) { for (let i = 0; i < n; i++) { const a = rnd(6.283), s = speed * rnd(.2, 1); this.debris.add(x + rnd(-.3, .3), y + rnd(-.3, .3), z + rnd(-.3, .3), Math.sin(a) * s + dirX * speed, up * rnd(.4, 1.2), Math.cos(a) * s + dirZ * speed, size * rnd(.5, 1.5), color, life * rnd(.6, 1.2)); } }
  // words and numbers over the fight. cls: num crit heal note good bad
  text(str, x, y, z, { cls = 'num', time = .8, size = 1, vx = 0, rise = 1.6, color } = {}) {
    let e = this.textPool.pop(); if (!e) { e = document.createElement('div'); this.layer.appendChild(e); }
    e.className = 'ft ft-' + cls; e.textContent = str; e.style.opacity = 1; e.style.display = 'block'; e.style.color = color || '';
    this.texts.push({ e, x, y, z, t: 0, l: time, size, vx: vx || rnd(-.5, .5), rise });
    if (this.texts.length > 26) { const o = this.texts.shift(); o.e.style.display = 'none'; this.textPool.push(o.e); }
  }
  updateTexts(dt, camera) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const o = this.texts[i]; o.t += dt; const u = o.t / o.l;
      if (u >= 1) { o.e.style.display = 'none'; this.textPool.push(o.e); this.texts.splice(i, 1); continue; }
      const k = 1 - Math.pow(1 - u, 3); V.set(o.x + o.vx * k, o.y + o.rise * k, o.z).project(camera);
      const pop = u < .12 ? 1.7 - u / .12 * .7 : 1; const X = (V.x * .5 + .5) * innerWidth, Y = (-V.y * .5 + .5) * innerHeight;
      o.e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-50%) scale(${(o.size * pop).toFixed(3)})`; o.e.style.opacity = u > .65 ? ((1 - u) / .35).toFixed(2) : 1;
    }
  }
  update(dt) {
    this.time += dt; this._teles(dt);
    for (let i = this.anims.length - 1; i >= 0; i--) { const a = this.anims[i]; a.t += dt; const k = Math.min(1, a.t / a.l); a.fn(k, a.m); if (k >= 1) { a.pool.put(a.m); this.anims.splice(i, 1); } }
    this.sparks.update(dt); this.dust.update(dt); this.debris.update(dt);
  }
  dispose() {
    for (const t of this.texts) t.e.remove(); for (const e of this.textPool) e.remove(); this.texts = []; this.textPool = [];
    for (const p of [this.tele, this.shocks, this.slashes, this.beams, this.thrusts, this.cracks]) { for (const m of [...p.live, ...p.free]) m.material.dispose(); p.geo.dispose(); } for (const m of [this.sparks.mesh, this.dust.mesh, this.debris.mesh]) { m.geometry.dispose(); m.material.dispose(); if (m.dispose) m.dispose(); }
  }
}
