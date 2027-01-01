// PASSED PAWN - renderer: light, shadows, planar reflections, volumetric haze, AO, depth of field, bloom, film grade, blindfold echo.
import * as THREE from 'three';
import { G, clamp, lerp, damp, smooth } from './g.js';
import { texReady } from './texgen.js';

const VS = /* glsl */`out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
in vec2 vUv; out vec4 o;
#define TX(s, u) textureLod(s, u, 0.)
bool bad(vec3 c){ uvec3 b = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(b, uvec3(0x7f800000u))); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;

const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
fsGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsScene = new THREE.Scene();
const fsMesh = new THREE.Mesh(fsGeo); fsMesh.frustumCulled = false; fsScene.add(fsMesh);

function mk(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: COMMON + frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
}
const HF = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

// ------------------------------------------------------------------ moods
const C = hex => new THREE.Color(hex);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MOODS = {
  title: { exp: 1.06, key: C(0xffdcae), keyI: 5.2, dir: V(-0.62, 0.9, 0.18), rim: C(0x6fb0d8), rimI: 2.4, env: 0.62, amb: 0.2, fog: 0.78, fogC: C(0x2a5064), sun: C(0xffcf9c), sunI: 0.85, bloom: 0.55, sat: 1.03, vig: 1.0, dof: 0.75, teal: 1 },
  board: { exp: 1.08, key: C(0xffdfb4), keyI: 4.9, dir: V(-0.62, 1.0, 0.2), rim: C(0x74b0d4), rimI: 2.2, env: 0.64, amb: 0.24, fog: 0.62, fogC: C(0x2a5064), sun: C(0xffcf9c), sunI: 0.75, bloom: 0.5, sat: 1.04, vig: 0.8, dof: 0.12, teal: 1 },
  fight: { exp: 1.16, key: C(0xffdcae), keyI: 3.6, dir: V(-0.5, 1.28, -0.34), rim: C(0x5f9cc0), rimI: 1.25, env: 0.5, amb: 0.3, fog: 0.85, fogC: C(0x24404e), sun: C(0xffc88a), sunI: 1.35, bloom: 0.62, sat: 1.06, vig: 0.95, dof: 0.55, teal: 1 },
  tempo: { exp: 1.02, key: C(0xa8d4ea), keyI: 3.3, dir: V(-0.5, 1.28, -0.34), rim: C(0x4fa0d0), rimI: 1.9, env: 0.5, amb: 0.3, fog: 1.05, fogC: C(0x2a5468), sun: C(0x86bcd8), sunI: 1.1, bloom: 0.8, sat: 0.28, vig: 1.25, dof: 0.55, teal: 1 },
  boss: { exp: 1.16, key: C(0xffc49c), keyI: 3.7, dir: V(0.42, 1.2, -0.5), rim: C(0x5f94bc), rimI: 1.9, env: 0.46, amb: 0.24, fog: 0.95, fogC: C(0x2c2630), sun: C(0xff9a60), sunI: 0.95, bloom: 0.68, sat: 1.05, vig: 1.05, dof: 0.45, teal: 0.6 },
  win: { exp: 1.24, key: C(0xffe6c0), keyI: 6.0, dir: V(-0.5, 1.05, 0.3), rim: C(0xa8d4ee), rimI: 2.4, env: 0.8, amb: 0.34, fog: 0.5, fogC: C(0x4a6068), sun: C(0xffdca8), sunI: 1.25, bloom: 0.75, sat: 1.1, vig: 0.7, dof: 0.35, teal: 0.5 },
  lose: { exp: 0.8, key: C(0x9fb4c4), keyI: 2.2, dir: V(-0.4, 1.1, -0.3), rim: C(0x35505e), rimI: 1.0, env: 0.3, amb: 0.2, fog: 1.4, fogC: C(0x16242c), sun: C(0x7d9ab0), sunI: 0.8, bloom: 0.45, sat: 0.42, vig: 1.5, dof: 0.8, teal: 1 },
};
const cloneMood = m => { const r = {}; for (const k in m) r[k] = m[k].clone ? m[k].clone() : m[k]; return r; };

const st = {
  w: 1, h: 1, pr: 1, q: 0, auto: true, mood: cloneMood(MOODS.title), moodTo: MOODS.title, moodFrom: null, moodT: 1, moodDur: 1,
  shake: 0, shakeT: 0, flash: 0, flashMax: 1, flashC: C(0xffffff), ab: 0, blind: 0, blindTo: 0, hurt: 0, black: 0, blackTo: 0, blackK: 6,
  focus: V(0, 0, 0), radius: 130, focusTo: V(0, 0, 0), radiusTo: 130, frames: [], qCool: 3, zoomBlur: 0, warm: 0,
};
const QUAL = [
  { pr: 1.0, msaa: 4, ao: true, refl: 0.5, vol: 0.34, dof: true, shadow: 2048 },
  { pr: 0.9, msaa: 4, ao: true, refl: 0.42, vol: 0.28, dof: true, shadow: 2048 },
  { pr: 0.8, msaa: 2, ao: true, refl: 0.34, vol: 0.25, dof: true, shadow: 1536 },
  { pr: 0.72, msaa: 2, ao: false, refl: 0.3, vol: 0.22, dof: false, shadow: 1024 },
  { pr: 0.6, msaa: 0, ao: false, refl: 0.25, vol: 0.18, dof: false, shadow: 1024 },
];

let R, scene, camera, key, rim, hemi, RT = {}, M = {}, pool = [], poolNext = 0, roomLights = [];
const reflCam = new THREE.PerspectiveCamera();
const texMat = new THREE.Matrix4();
export const reflUniforms = { tReflect: { value: null }, uReflM: { value: texMat }, uReflOn: { value: 1 } };
const pings = [];
const MAXP = 10;

// ------------------------------------------------------------------ planar reflection for any floor material lying on y = 0
export function addReflection(mat, { strength = 1, blur = 2.2, bump = 0.03 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev.call(mat, s, r);
    Object.assign(s.uniforms, reflUniforms, { uReflS: { value: strength }, uReflB: { value: blur }, uReflN: { value: bump } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflM; varying vec4 vRefl;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wpR = modelMatrix * vec4(transformed, 1.); vRefl = uReflM * wpR; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReflect; uniform float uReflS, uReflB, uReflN, uReflOn; varying vec4 vRefl;')
      .replace('#include <opaque_fragment>', /* glsl */`
      if (uReflOn > .5) {
        vec2 ruv = vRefl.xy / vRefl.w;
        vec3 wN = inverseTransformDirection(normal, viewMatrix);
        ruv += wN.xz * uReflN;
        float rlod = uReflB * (0.35 + 1.6 * material.roughness);
        vec2 rpx = exp2(rlod) / vec2(textureSize(tReflect, 0)) * 0.75;
        vec3 rc = textureLod(tReflect, ruv, rlod).rgb * .36;
        rc += textureLod(tReflect, ruv + rpx * vec2(.9, .4), rlod).rgb * .16 + textureLod(tReflect, ruv + rpx * vec2(-.4, .9), rlod).rgb * .16;
        rc += textureLod(tReflect, ruv + rpx * vec2(-.9, -.4), rlod).rgb * .16 + textureLod(tReflect, ruv + rpx * vec2(.4, -.9), rlod).rgb * .16;
        float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        float rs = uReflS * mix(.16, .92, fr) * (1. - material.roughness * .8);
        rs *= step(0., vRefl.w);
        outgoingLight = outgoingLight * (1. - rs * .55) + min(rc, vec3(6.)) * rs;
      }
      #include <opaque_fragment>`);
  };
  const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => pk() + '|refl';
  return mat;
}

// ------------------------------------------------------------------ environment: a dark hall with tall cold windows and warm lamps, only seen in reflections
function buildEnv() {
  const es = new THREE.Scene();
  const box = (x, y, z, sx, sy, sz, col, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); return m; };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ float y = p.y; vec3 c = mix(vec3(.030,.026,.024), vec3(.055,.085,.105), smoothstep(-.1,.7,y)); c = mix(vec3(.018,.013,.010), c, smoothstep(-.35,.05,y)); c += vec3(.16,.10,.05) * exp(-pow((y-.02)*7.,2.)); gl_FragColor = vec4(c, 1.); }' }));
  es.add(dome);
  box(-26, 34, 14, 20, 16, .1, 0xffdcb0, 9);        // key softbox
  for (let i = 0; i < 5; i++) box(30, 12, -22 + i * 11, 4.2, 20, .1, 0x9fd0ee, 2.6);      // cold windows
  for (let i = 0; i < 4; i++) box(-18 + i * 12, 14, -36, 3.4, 17, .1, 0x86bcdc, 1.9);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; box(Math.cos(a) * 34, 3 + (i % 3) * 3, Math.sin(a) * 34, 1.3, 1.6, .1, 0xffa04c, 14); }
  box(0, 46, 0, 12, 12, .1, 0xfff0d8, 2.4);
  const pm = new THREE.PMREMGenerator(R);
  const t = pm.fromScene(es, 0.025, 0.1, 200).texture;
  pm.dispose();
  return t;
}

// ------------------------------------------------------------------ passes
function buildMaterials() {
  const u = v => ({ value: v });
  M.half = mk(/* glsl */`uniform sampler2D t; uniform vec2 px;
    void main(){ vec3 c = vec3(0.); for (int i=0;i<4;i++){ vec2 d = vec2(i&1, i>>1) * 2. - 1.; vec3 k = TX(t, vUv + d*px*.5).rgb; c += bad(k) ? vec3(0.) : clamp(k, 0., 40.); } o = vec4(c*.25, 1.); }`, { t: u(null), px: u(new THREE.Vector2()) });
  M.bright = mk(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float thr;
    vec3 s(vec2 d){ vec3 c = TX(t, vUv + d*px).rgb; float l = max(c.r, max(c.g, c.b)); float k = max(l - thr, 0.); k = k*k/(k+1.2); return c * k / max(l, 1e-4) / (1. + .10*l); }
    void main(){ vec3 c = s(vec2(0.))*.5 + (s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125; o = vec4(c,1.); }`, { t: u(null), px: u(new THREE.Vector2()), thr: u(1.0) });
  M.down = mk(/* glsl */`uniform sampler2D t; uniform vec2 px;
    vec3 s(float x,float y){ return TX(t, vUv + vec2(x,y)*px).rgb; }
    void main(){ vec3 c = s(0.,0.)*.125 + (s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125 + (s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625 + (s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125; o = vec4(c,1.); }`, { t: u(null), px: u(new THREE.Vector2()) });
  M.up = mk(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float k;
    vec3 s(float x,float y){ return TX(t, vUv + vec2(x,y)*px).rgb; }
    void main(){ vec3 c = s(0.,0.)*4. + (s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2. + s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); o = vec4(c/16.*k,1.); }`, { t: u(null), px: u(new THREE.Vector2()), k: u(1) }, { blending: THREE.AdditiveBlending, transparent: true });
  const VIEW = /* glsl */`uniform sampler2D tD; uniform mat4 iP; vec3 vpos(vec2 uv){ float d = TX(tD, uv).r; vec4 p = iP * vec4(uv*2.-1., d*2.-1., 1.); return p.xyz / p.w; }`;
  M.ao = mk(VIEW + /* glsl */`uniform float rad; uniform float projS; uniform vec2 res;
    void main(){ vec3 p = vpos(vUv); if (p.z < -900.) { o = vec4(1., 900., 0., 1.); return; }
      vec2 e = 1./res; vec3 a = vpos(vUv+vec2(e.x,0.))-p, b = p-vpos(vUv-vec2(e.x,0.)), c = vpos(vUv+vec2(0.,e.y))-p, d = p-vpos(vUv-vec2(0.,e.y));
      vec3 n = normalize(cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d));
      float phi = ign(gl_FragCoord.xy) * 6.2831853; float pr = min(rad * projS / -p.z, 140.); float s = 0.;
      for (int i=0;i<11;i++){ float al = (float(i)+.6)/11.; float an = al*6.2831853*2.7 + phi; vec2 q = vUv + vec2(cos(an), sin(an)) * al * pr * e;
        vec3 v = vpos(q) - p; float vv = dot(v,v); float vn = dot(v,n) - .012*rad - .0012*-p.z; float f = max(rad*rad - vv, 0.) / (rad*rad); s += f*f*max(vn/(sqrt(vv)+.02*rad), 0.); }
      float ao = clamp(1. - s*2.6/11.*1.55, 0., 1.); o = vec4(ao, -p.z, 0., 1.); }`, { tD: u(null), iP: u(new THREE.Matrix4()), rad: u(1), projS: u(1), res: u(new THREE.Vector2()) });
  M.aoBlur = mk(/* glsl */`uniform sampler2D t; uniform vec2 px;
    void main(){ vec2 c = TX(t, vUv).rg; float s = 0., w = 0.; for (int x=-2;x<=1;x++) for (int y=-2;y<=1;y++){ vec2 q = TX(t, vUv + (vec2(x,y)+.5)*px).rg; float k = 1./(1. + 24.*abs(q.g-c.g)/c.g*4.); s += q.r*k; w += k; } o = vec4(s/w, c.g, 0., 1.); }`, { t: u(null), px: u(new THREE.Vector2()) });
  M.vol = mk(/* glsl */`uniform sampler2D tD; uniform mat4 iVP; uniform mat4 sM; uniform sampler2DShadow tS; uniform vec3 cam, sunC, fogC, sunD; uniform float dens, hgt, tm, scl, maxD, sOn; uniform vec4 lp[4]; uniform vec3 lc[4];
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 u = i.xy + vec2(37.,17.)*i.z;
      float a = mix(mix(hash(u),hash(u+vec2(1.,0.)),f.x), mix(hash(u+vec2(0.,1.)),hash(u+vec2(1.,1.)),f.x), f.y); u += vec2(37.,17.);
      float b = mix(mix(hash(u),hash(u+vec2(1.,0.)),f.x), mix(hash(u+vec2(0.,1.)),hash(u+vec2(1.,1.)),f.x), f.y); return mix(a,b,f.z); }
    float sh(vec3 p){ vec4 c = sM * vec4(p,1.); if (c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.||c.z<0.) return 1.; return TX(tS, vec3(c.xy, c.z - .0008)); }
    void main(){ float d = TX(tD, vUv).r; vec4 w = iVP * vec4(vUv*2.-1., d*2.-1., 1.); vec3 p = w.xyz/w.w; vec3 v = p - cam; float L = min(length(v), maxD); v = normalize(v);
      const int N = 18; float dt = L/float(N); float j = ign(gl_FragCoord.xy + 5.588*fract(tm*3.)*0.); vec3 acc = vec3(0.); float T = 1.;
      float mu = dot(v, sunD); float g = .62; float ph = (1.-g*g)/pow(1.+g*g-2.*g*mu, 1.5)*.25 + .12;
      for (int i=0;i<N;i++){ vec3 q = cam + v*dt*(float(i)+j); float h = exp(-max(q.y,0.)*hgt); if (q.y < -2.*scl) h = 1.;
        float de = dens*h*(.45 + 1.1*n3(q/scl*.42 + vec3(tm*.12, -tm*.05, tm*.09))); float s = sOn > .5 ? sh(q) : 1.;
        vec3 li = sunC*s*ph + fogC;
        for (int k=0;k<4;k++){ vec3 dl = lp[k].xyz - q; float r2 = dot(dl,dl); li += lc[k] * lp[k].w / (r2 + .35*scl*scl*.02 + .4); }
        float e = exp(-de*dt); acc += T*(1.-e)*li; T *= e; }
      if (!(T >= 0. && T <= 1.) || !(acc.r + acc.g + acc.b < 1e4)) { acc = vec3(0.); T = 1.; } o = vec4(acc, T); }`, { tD: u(null), iVP: u(new THREE.Matrix4()), sM: u(new THREE.Matrix4()), tS: u(null), cam: u(new THREE.Vector3()), sunC: u(new THREE.Color()), fogC: u(new THREE.Color()), sunD: u(new THREE.Vector3()), dens: u(0.01), hgt: u(0.05), tm: u(0), scl: u(1), maxD: u(400), sOn: u(1), lp: u([0, 1, 2, 3].map(() => new THREE.Vector4())), lc: u([0, 1, 2, 3].map(() => new THREE.Color(0))) });
  M.volBlur = mk(/* glsl */`uniform sampler2D t; uniform vec2 px; void main(){ vec4 s = vec4(0.); for (int x=-2;x<=1;x++) for (int y=-2;y<=1;y++) s += TX(t, vUv + (vec2(x,y)+.5)*px); o = s/16.; }`, { t: u(null), px: u(new THREE.Vector2()) });
  M.dof = mk(/* glsl */`uniform sampler2D t, tD; uniform vec2 px; uniform mat4 iP; uniform float fd, fr, fo, amt;
    float coc(vec2 uv){ float d = TX(tD, uv).r; vec4 p = iP * vec4(uv*2.-1., d*2.-1., 1.); float z = -p.z/p.w; return clamp((abs(z-fd)-fr)/fo, 0., 1.)*amt; }
    void main(){ float c0 = coc(vUv); vec3 s = TX(t, vUv).rgb; float w = 1.; float R0 = 11.*max(c0,.12);
      for (int i=0;i<22;i++){ float r = sqrt((float(i)+.5)/22.); float a = float(i)*2.3999632 + ign(gl_FragCoord.xy)*1.2; vec2 q = vUv + vec2(cos(a),sin(a))*r*R0*px; float c = coc(q); float k = smoothstep(r*R0-2., r*R0+1., c*11.) ; k = max(k, .001); vec3 cl = TX(t, q).rgb; k *= 1. + min(dot(cl, vec3(.3)), 3.); s += cl*k; w += k; }
      o = vec4(s/w, c0); }`, { t: u(null), tD: u(null), px: u(new THREE.Vector2()), iP: u(new THREE.Matrix4()), fd: u(10), fr: u(4), fo: u(30), amt: u(1) });
  M.final = mk(/* glsl */`uniform sampler2D t, tB, tAO, tV, tDof, tD; uniform mat4 iVP, iP; uniform vec2 res; uniform float exp_, bloom, sat, vig, ab, flash, tm, aoOn, dofOn, blind, hurt, black, teal, zb, scl; uniform vec3 flashC, cam;
    uniform vec4 pg[${MAXP}]; uniform vec4 pc[${MAXP}];
    vec3 aces(vec3 v){ const mat3 a = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v = a*v; vec3 x = v*(v+.0245786)-.000090537; vec3 y = v*(.983729*v+.4329510)+.238081; return clamp(b*(x/y),0.,1.); }
    float dz(vec2 uv){ float d = TX(tD, uv).r; vec4 p = iP * vec4(uv*2.-1., d*2.-1., 1.); return -p.z/p.w; }
    vec3 wp(vec2 uv){ float d = TX(tD, uv).r; vec4 p = iVP * vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }
    vec3 C(vec2 uv){ vec3 k = TX(t, uv).rgb; if (bad(k)) { k = vec3(0.); float n = 0.; for (int i=0;i<4;i++){ vec3 q = TX(t, uv + (vec2(i&1, i>>1)*2.-1.)*2.5/res).rgb; if (!bad(q)) { k += q; n += 1.; } } k /= max(n, 1.); } return k; }
    void main(){ vec2 c = vUv - .5; float r2 = dot(c,c); vec2 e = 1./res; vec3 col;
      float A = ab * (.35 + r2*3.);
      if (A + zb > .0004) { col = vec3(0.); vec3 wt = vec3(0.); for (int i=0;i<7;i++){ float f = float(i)/6.; vec2 q = vUv - c*(A*(f-.5)*.09 + zb*f*.16*(0.4+ign(gl_FragCoord.xy)*.6)); vec3 k = vec3(max(0.,1.-abs(f-.0)*2.2)+.12, max(0.,1.-abs(f-.5)*2.2)+.12, max(0.,1.-abs(f-1.)*2.2)+.12); col += C(q)*k; wt += k; } col /= wt; }
      else col = C(vUv);
      float ao = 1.; if (aoOn > .5) { ao = TX(tAO, vUv).r; vec3 aoc = mix(vec3(.02,.05,.065), vec3(1.), ao); float hot = clamp(dot(col, vec3(.33))*.25, 0., .75); col *= mix(aoc, vec3(1.), hot); }
      if (dofOn > .5) { vec4 df = TX(tDof, vUv); col = mix(col, df.rgb, smoothstep(.12, .5, df.a)); }
      vec4 vl = TX(tV, vUv); col = col*vl.a + vl.rgb;
      vec3 bl = TX(tB, vUv).rgb; col += bl*bloom;
      if (blind > .003) {
        vec3 P = wp(vUv); float z0 = dz(vUv); float zx = dz(vUv+vec2(e.x*1.4,0.)), zX = dz(vUv-vec2(e.x*1.4,0.)), zy = dz(vUv+vec2(0.,e.y*1.4)), zY = dz(vUv-vec2(0.,e.y*1.4));
        float lap = abs(zx+zX-2.*z0) + abs(zy+zY-2.*z0); float ed = smoothstep(.0035, .03, lap/z0*(1.+z0*.02)*3.);
        float lum = dot(col, vec3(.3,.55,.15)); vec3 rv = vec3(0.); float rr = 0.;
        for (int i=0;i<${MAXP};i++){ if (pg[i].w <= 0.) continue; float d = distance(P.xz, pg[i].xy); float R0 = pg[i].z; float wv = .035*R0 + .25*scl*.4; float ring = exp(-pow((d-R0)/wv, 2.)); float tr = d < R0 ? exp(-(R0-d)/(pc[i].w)) : 0.; float k = pg[i].w*(ring*1.0 + tr*.55); rv += pc[i].rgb*k; rr += k; }
        vec3 ink = rv*(ed*1.5 + .10*lum + .035) ;
        // cloth: weave of the blindfold, a little light leaks in below
        float wv2 = sin(gl_FragCoord.x*1.15+sin(gl_FragCoord.y*.31)*.8)*sin(gl_FragCoord.y*1.35+sin(gl_FragCoord.x*.27)*.8); float fold = sin(vUv.y*17.+sin(vUv.x*3.1+1.)*1.7)*.5+.5;
        vec3 cloth = vec3(.030,.010,.011)*(.55+.45*wv2)*(.35+.65*fold)*smoothstep(-.05,.6,r2*2.2+.12);
        float leak = smoothstep(.16, 0., vUv.y)*.05; vec3 dark = cloth + ink + col*leak + col*smoothstep(3.2, 9., lum)*.25;
        col = mix(col, dark, blind);
      }
      col *= exp_;
      col = mix(col, col*vec3(1.18,.52,.44) + vec3(.09,.0,.0), hurt*smoothstep(.06,.42,r2)*.9);
      float v = 1. - vig*smoothstep(.12, .82, r2*1.75)*.72; col *= v;
      col = aces(col*1.12);
      float l = dot(col, vec3(.2126,.7152,.0722)); col = mix(vec3(l), col, sat);
      vec3 sh = mix(vec3(1.), vec3(.86,1.02,1.10), teal*.75), hi = mix(vec3(1.), vec3(1.055,1.0,.93), .8); col *= mix(sh, hi, smoothstep(.04,.62,l));
      { float fl = flash * mix(.14, .72, smoothstep(.03, .40, r2)); col = mix(col, flashC, fl); }
      col *= 1. - black;
      col = pow(max(col, 0.), vec3(1./2.2));
      float gr = hash(gl_FragCoord.xy*.731 + fract(tm)*91.7) - .5; col += gr*.022*(1.-l*.6);
      o = vec4(col, 1.); }`,
  { t: u(null), tB: u(null), tAO: u(null), tV: u(null), tDof: u(null), tD: u(null), iVP: u(new THREE.Matrix4()), iP: u(new THREE.Matrix4()), res: u(new THREE.Vector2()), exp_: u(1), bloom: u(.5), sat: u(1), vig: u(1), ab: u(0), flash: u(0), tm: u(0), aoOn: u(1), dofOn: u(1), blind: u(0), hurt: u(0), black: u(0), teal: u(1), zb: u(0), scl: u(1), flashC: u(new THREE.Color(1, 1, 1)), cam: u(new THREE.Vector3()),
    pg: u(Array.from({ length: MAXP }, () => new THREE.Vector4(0, 0, 0, 0))), pc: u(Array.from({ length: MAXP }, () => new THREE.Vector4(1, 1, 1, 4))) });
}
function pass(mat, target) { fsMesh.material = mat; R.setRenderTarget(target); R.render(fsScene, fsCam); }

function resize(force) {
  const cw = window.innerWidth, ch = window.innerHeight, q = QUAL[st.q];
  // never draw more than about 1080p worth of pixels: the film grade hides the rest
  let pr = Math.min(window.devicePixelRatio || 1, 2); const cap = Math.sqrt(2.3e6 / (cw * ch)); pr = Math.min(pr, Math.max(1, cap)) * q.pr;
  const w = Math.max(320, Math.round(cw * pr)), h = Math.max(180, Math.round(ch * pr));
  if (!force && w === st.w && h === st.h) return;
  st.w = w; st.h = h;
  R.setPixelRatio(1); R.setSize(w, h, false); R.domElement.style.width = '100%'; R.domElement.style.height = '100%';
  for (const k in RT) { const r = RT[k]; if (Array.isArray(r)) r.forEach(x => x.dispose()); else { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); } }
  const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
  RT.main = HF(w, h, { depthBuffer: true, samples: q.msaa, depthTexture: dt });
  RT.half = HF(w / 2, h / 2); RT.dof = HF(w / 2, h / 2);
  RT.ao = HF(w / 2, h / 2); RT.aoB = HF(w / 2, h / 2);
  RT.vol = HF(w * q.vol, h * q.vol); RT.volB = HF(w * q.vol, h * q.vol);
  RT.bloom = []; let bw = w / 2, bh = h / 2; for (let i = 0; i < 6; i++) { RT.bloom.push(HF(bw, bh)); bw /= 2; bh /= 2; }
  RT.refl = HF(w * q.refl, h * q.refl, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  reflUniforms.tReflect.value = RT.refl.texture;
  if (key.shadow.mapSize.x !== q.shadow) { key.shadow.mapSize.set(q.shadow, q.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
  camera.aspect = cw / ch; camera.updateProjectionMatrix();
}

const _v = V(0, 0, 0), _v2 = V(0, 0, 0), _sun = V(0, 1, 0), _q = new THREE.Vector4(), _pl = new THREE.Plane(), _cp = new THREE.Vector4(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function renderReflection() {
  // mirror the camera at y = 0 (same math as a planar mirror with an oblique near plane)
  camera.updateMatrixWorld();
  const cp = _v.setFromMatrixPosition(camera.matrixWorld); if (cp.y < 0.05) return false;
  const look = _v2.set(0, 0, -1).applyQuaternion(camera.quaternion).add(cp);
  reflCam.position.set(cp.x, -cp.y, cp.z); reflCam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); reflCam.up.y *= -1; reflCam.up.multiplyScalar(-1);
  reflCam.lookAt(look.x, -look.y, look.z); reflCam.near = camera.near; reflCam.far = camera.far; reflCam.updateMatrixWorld(); reflCam.projectionMatrix.copy(camera.projectionMatrix);
  texMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
  _pl.set(_v2.set(0, 1, 0), 0.0).applyMatrix4(reflCam.matrixWorldInverse); _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
  const p = reflCam.projectionMatrix.elements; _q.set((Math.sign(_cp.x) + p[8]) / p[0], (Math.sign(_cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); _cp.multiplyScalar(2 / _cp.dot(_q));
  p[2] = _cp.x; p[6] = _cp.y; p[10] = _cp.z + 1 - 0.0; p[14] = _cp.w;
  reflCam.projectionMatrixInverse.copy(reflCam.projectionMatrix).invert();
  reflCam.layers.set(0);
  reflUniforms.uReflOn.value = 0; R.setRenderTarget(RT.refl); R.clear(); R.render(scene, reflCam); reflUniforms.uReflOn.value = 1;
  return true;
}

const px = (m, rt) => m.uniforms.px.value.set(1 / rt.width, 1 / rt.height);

const gfx = {
  st, addReflection, QUAL, moods: MOODS,
  async init(canvas) {
    R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false });
    R.info.autoReset = false; R.debug.checkShaderErrors = !!navigator.webdriver || /[?&]debug/.test(location.search); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.setClearColor(0x05080a, 1);
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080a);
    camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.5, 1400); camera.position.set(0, 150, 190); camera.lookAt(0, 0, 0); camera.layers.enable(1);
    key = new THREE.DirectionalLight(0xffffff, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 2.2; scene.add(key, key.target);
    rim = new THREE.DirectionalLight(0x6fa8c8, 1.4); rim.position.set(0.7, 0.5, -1); scene.add(rim, rim.target);
    hemi = new THREE.HemisphereLight(0x9fc4d8, 0x3a2a1c, 0.25); scene.add(hemi);
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffa050, 0, 30, 1.8); l.position.set(0, -500, 0); l.userData.t = 0; scene.add(l); (i < 3 ? roomLights : pool).push(l); }
    scene.environment = buildEnv();
    buildMaterials(); await texReady;
    G.renderer = R; G.scene = scene; G.camera = camera;
    const m = /[?&]q=(\d)/.exec(location.search); if (m) { st.q = clamp(+m[1], 0, QUAL.length - 1); st.auto = false; }
    if (navigator.webdriver) st.auto = false;     // measured by hand, not by a busy test machine
    resize(true); addEventListener('resize', () => resize(true));
    gfx.key = key; gfx.rim = rim; gfx.roomLights = roomLights; gfx.scene = scene; gfx.camera = camera; gfx.renderer = R; gfx.ready = true;
    return gfx;
  },
  mood(name, sec = 1.2) { const m = MOODS[name] || MOODS.board; if (st.moodTo === m) return; st.moodFrom = cloneMood(st.mood); st.moodTo = m; st.moodT = 0; st.moodDur = Math.max(sec, 0.001); gfx.moodName = name; },
  shake(a = 0.3) { st.shake = Math.min(1, Math.max(st.shake, a)); },
  flash(hex = 0xffffff, sec = 0.15, k = 0.6) { st.flashC.set(hex); st.flash = k; st.flashMax = Math.max(sec, 0.01); st.flashK = k; },
  hurt(k = 1) { st.hurt = Math.max(st.hurt, k); },
  aberration(x) { st.ab = Math.max(st.ab, Math.min(x, 1) * .38); },
  zoomBlur(x) { st.zoomBlur = x; },                     // 0..1 radial blur for the dive (set every frame)
  black(k, speed = 6) { st.blackTo = k; st.blackK = speed; },
  blind(k) { st.blindTo = k; },
  focus(v, radius, now) { st.focusTo.set(v.x, v.y || 0, v.z); st.radiusTo = radius || st.radiusTo; if (now) { st.focus.copy(st.focusTo); st.radius = st.radiusTo; } },
  // pooled transient point light (never create PointLights: a new light count recompiles every shader)
  light(x, y, z, color = 0xffb060, intensity = 60, range = 14, life = 0.25) { const l = pool[poolNext = (poolNext + 1) % pool.length]; l.position.set(x, y, z); l.color.set(color); l.userData.i = intensity; l.userData.t = l.userData.life = life; l.distance = range; l.intensity = intensity; return l; },
  // blindfold: a wave that draws the world in chalk lines where it passes
  ping(x, z, { strength = 1, color = 0xcfe6f2, speed = 14, range = 16, trail = 3.2 } = {}) { const c = new THREE.Color(color); pings.push({ x, z, r: 0.2, s: strength, c, speed, range, trail }); if (pings.length > MAXP) pings.shift(); },
  info() { return { calls: R.info.render.calls, tris: R.info.render.triangles, geos: R.info.memory.geometries, tex: R.info.memory.textures, programs: R.info.programs.length, q: st.q, w: st.w, h: st.h }; },
  setQuality(q, auto = false) { st.q = clamp(q, 0, QUAL.length - 1); st.auto = auto; resize(true); },
  compile() { try { R.compile(scene, camera); } catch (e) { /* first frame compiles */ } },

  // every shader the first picture needs, compiled side by side before it is drawn (one after the other they take three times as long)
  async prepare() {
    if (!R.compileAsync) return; const post = new THREE.Scene(); for (const k in M) { const m = new THREE.Mesh(fsGeo, M[k]); m.frustumCulled = false; post.add(m); }
    try { await Promise.race([Promise.all([R.compileAsync(scene, camera), R.compileAsync(post, fsCam)]), new Promise(r => setTimeout(r, 9000))]); } catch (e) { console.debug('prepare', e); }
  },
  async warm() {
    if (st.warm) return; st.warm = 1; try {
      const g = new THREE.Group(), P = G.pieces, f = [P.makeFighter('p', 'w'), P.makeFighter('q', 'b')]; f.forEach(x => g.add(x.root)); if (G.rooms?.warmGroup) g.add(G.rooms.warmGroup()); if (P.makeStatue) { const s = P.makeStatue('p', 'b'); s.userData.dissolve(.01); g.add(s); }
      g.traverse(o => { o.frustumCulled = false; }); g.position.set(0, -600, 0); g.scale.setScalar(.01);
      if (R.compileAsync) await R.compileAsync(g, camera, scene); scene.add(g); st.warmG = g; st.warmN = 3; f.forEach(x => { st.warmF = f; });
    } catch (e) { console.debug('warm', e); }
  },
  render(dt) {
    if (st.warmN) { if (--st.warmN === 0) { scene.remove(st.warmG); st.warmF.forEach(f => f.dispose()); st.warmG = null; } }
    if (!st.warm && (st.fc = (st.fc || 0) + 1) > 6 && G.pieces) gfx.warm();
    dt = Math.min(dt, 0.1); const t = G.time || performance.now() / 1000; const now = performance.now();
    // quality governor
    if (st.last) { const ms = now - st.last; if (ms < 250) st.frames.push(ms); if (st.frames.length >= 90) { const a = st.frames.slice().sort((x, y) => x - y); const med = a[45]; st.frames.length = 0; st.med = med; if (st.auto && document.visibilityState === 'visible') { if (med > 21.5 && st.q < QUAL.length - 1) { st.q++; resize(true); st.slow = (st.slow || 0) + 1; } else if (med < 11 && st.q > 0 && !st.slow) { st.q--; resize(true); } } } } st.last = now;
    const q = QUAL[st.q];
    // mood
    if (st.moodT < 1) { st.moodT = Math.min(1, st.moodT + dt / st.moodDur); const k = smooth(st.moodT), a = st.moodFrom, b = st.moodTo; for (const n in b) { if (b[n].isColor) st.mood[n].copy(a[n]).lerp(b[n], k); else if (b[n].isVector3) st.mood[n].copy(a[n]).lerp(b[n], k).normalize(); else st.mood[n] = lerp(a[n], b[n], k); } }
    const m = st.mood;
    st.focus.lerp(st.focusTo, 1 - Math.exp(-7 * dt)); st.radius = damp(st.radius, st.radiusTo, 5, dt);
    const rad = st.radius, scl = clamp(rad / 13, 1, 10);
    // lights
    const blindDim = 1;
    const d = _sun.copy(m.dir).normalize(); key.color.copy(m.key); key.intensity = m.keyI * blindDim;
    const sc = key.shadow.camera, ext = rad * 1.18; const texel = 2 * ext / key.shadow.mapSize.x;
    if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 10; sc.far = 520; sc.updateProjectionMatrix(); }
    key.shadow.normalBias = texel * 1.5; key.shadow.bias = -0.0002 - texel * 0.0009; key.shadow.radius = 2.4;
    const fx = Math.round(st.focus.x / texel / 4) * texel * 4, fz = Math.round(st.focus.z / texel / 4) * texel * 4;
    key.target.position.set(fx, 0, fz); key.position.set(fx + d.x * 260, d.y * 260, fz + d.z * 260);
    rim.color.copy(m.rim); rim.intensity = m.rimI; rim.target.position.set(st.focus.x, 0, st.focus.z); rim.position.set(st.focus.x + 70, 62, st.focus.z - 110);
    hemi.intensity = m.amb; scene.environmentIntensity = m.env;
    for (const l of pool) if (l.userData.t > 0) { l.userData.t -= dt; const k = clamp(l.userData.t / l.userData.life); l.intensity = l.userData.i * k * k; if (l.userData.t <= 0) { l.intensity = 0; l.position.y = -500; } }
    // decays
    st.shake = Math.max(0, st.shake - dt * (1.5 + st.shake * 2.2)); st.flash = Math.max(0, st.flash - dt / st.flashMax * (st.flashK || .6)); st.ab = damp(st.ab, 0, 6, dt); st.hurt = damp(st.hurt, 0, 2.6, dt);
    st.blind = damp(st.blind, st.blindTo, 3.2, dt); if (Math.abs(st.blind - st.blindTo) < .002) st.blind = st.blindTo; st.black = damp(st.black, st.blackTo, st.blackK, dt); if (Math.abs(st.black - st.blackTo) < .002) st.black = st.blackTo;
    // camera shake: only for the picture, the owner of the camera never notices
    const cp = camera.position, ox = cp.x, oy = cp.y, oz = cp.z, oq = camera.quaternion.clone();
    if (st.shake > 0.001) { const s = st.shake * st.shake, tt = t * 34, amp = s * clamp(scl, 1, 4) * 0.62; const n = (a, b) => Math.sin(tt * a + b) * .6 + Math.sin(tt * a * 1.93 + b * 2.7) * .4; _v2.set(n(1, 0) * amp, n(1.13, 4) * amp, 0).applyQuaternion(camera.quaternion); cp.add(_v2); camera.rotateZ(n(.9, 9) * s * 0.018); }
    camera.updateMatrixWorld();

    R.info.reset(); R.shadowMap.autoUpdate = true;
    if (renderReflection()) R.shadowMap.autoUpdate = false;
    R.setRenderTarget(RT.main); R.clear(); R.render(scene, camera);
    const depth = RT.main.depthTexture, iP = camera.projectionMatrixInverse; _m.copy(camera.matrixWorld).multiply(iP);
    // half colour
    M.half.uniforms.t.value = RT.main.texture; px(M.half, RT.main); pass(M.half, RT.half);
    // AO
    const aoOn = q.ao && st.blind < .95;
    if (aoOn) { const a = M.ao.uniforms; a.tD.value = depth; a.iP.value.copy(iP); a.rad.value = 0.95 * clamp(scl * .9, 1, 8); a.res.value.set(RT.ao.width, RT.ao.height); a.projS.value = RT.ao.height * .5 * camera.projectionMatrix.elements[5]; pass(M.ao, RT.ao); M.aoBlur.uniforms.t.value = RT.ao.texture; px(M.aoBlur, RT.ao); pass(M.aoBlur, RT.aoB); }
    // haze
    { const a = M.vol.uniforms; a.tD.value = depth; a.iVP.value.copy(_m); a.sM.value.copy(key.shadow.matrix); a.tS.value = key.shadow.map ? key.shadow.map.depthTexture : null; a.sOn.value = key.shadow.map ? 1 : 0; a.cam.value.copy(camera.position); a.sunC.value.copy(m.sun).multiplyScalar(m.sunI * 1.5); a.fogC.value.copy(m.fogC).multiplyScalar(.85); a.sunD.value.copy(d); a.dens.value = m.fog * .0105 / Math.pow(scl, .82); a.hgt.value = .085 / Math.pow(scl, .92); a.tm.value = t; a.scl.value = scl; a.maxD.value = 60 + rad * 4.5;
      for (let i = 0; i < 4; i++) { const l = i < 3 ? roomLights[i] : pool[poolNext]; a.lp.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity > 0 ? 1 : 0); a.lc.value[i].copy(l.color).multiplyScalar(l.intensity * .045); }
      pass(M.vol, RT.vol); M.volBlur.uniforms.t.value = RT.vol.texture; px(M.volBlur, RT.vol); pass(M.volBlur, RT.volB); }
    // bloom
    M.bright.uniforms.t.value = RT.half.texture; px(M.bright, RT.half); pass(M.bright, RT.bloom[0]);
    for (let i = 1; i < 6; i++) { M.down.uniforms.t.value = RT.bloom[i - 1].texture; px(M.down, RT.bloom[i - 1]); pass(M.down, RT.bloom[i]); }
    R.autoClear = false; for (let i = 5; i > 0; i--) { M.up.uniforms.t.value = RT.bloom[i].texture; px(M.up, RT.bloom[i]); M.up.uniforms.k.value = .92; pass(M.up, RT.bloom[i - 1]); } R.autoClear = true;
    // dof
    const dofOn = q.dof && m.dof > .01 && st.blind < .5;
    if (dofOn) { const a = M.dof.uniforms; a.t.value = RT.half.texture; a.tD.value = depth; px(M.dof, RT.half); a.iP.value.copy(iP); a.fd.value = _v2.copy(st.focus).applyMatrix4(camera.matrixWorldInverse).z * -1; a.fr.value = rad * .82; a.fo.value = rad * 2.6; a.amt.value = m.dof; pass(M.dof, RT.dof); }
    // final
    { const a = M.final.uniforms; a.t.value = RT.main.texture; a.tB.value = RT.bloom[0].texture; a.tAO.value = RT.aoB.texture; a.tV.value = RT.volB.texture; a.tDof.value = RT.dof.texture; a.tD.value = depth; a.iVP.value.copy(_m); a.iP.value.copy(iP); a.res.value.set(st.w, st.h);
      a.exp_.value = m.exp; a.bloom.value = m.bloom * .34; a.sat.value = m.sat; a.vig.value = m.vig; a.ab.value = st.ab; a.flash.value = st.flash; a.flashC.value.copy(st.flashC); a.tm.value = t % 97; a.aoOn.value = aoOn ? 1 : 0; a.dofOn.value = dofOn ? 1 : 0; a.blind.value = st.blind; a.hurt.value = st.hurt; a.black.value = st.black; a.teal.value = m.teal; a.zb.value = st.zoomBlur; a.scl.value = scl; a.cam.value.copy(camera.position);
      for (let i = 0; i < MAXP; i++) { const p = pings[i]; if (p) { p.r += p.speed * dt; const f = clamp(1 - p.r / p.range); a.pg.value[i].set(p.x, p.z, p.r, p.s * Math.pow(f, .7)); a.pc.value[i].set(p.c.r, p.c.g, p.c.b, p.trail); } else a.pg.value[i].w = 0; }
      for (let i = pings.length - 1; i >= 0; i--) if (pings[i].r > pings[i].range) pings.splice(i, 1);
      pass(M.final, null); }
    R.setRenderTarget(null); R.shadowMap.autoUpdate = true;
    cp.set(ox, oy, oz); camera.quaternion.copy(oq);
  },
};
G.gfx = gfx;
export { gfx, THREE };
export default gfx;
