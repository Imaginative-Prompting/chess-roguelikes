// PASSED PAWN - every texture in the game is painted here by the graphics card in the first second: marble, obsidian, stone, wood, metal, cloth, leather, tiles.
import * as THREE from 'three';
import { G } from './g.js';

const LIB = /* glsl */`
precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform float mode; uniform float bump; uniform float seed;
float h1(vec2 p){ p = fract(p*vec2(.1031,.1030)+seed*.137); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+seed*.071); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*f*(f*(f*6.-15.)+10.); 
  #define GR(a) (normalize(h2(mod(i+a, per)+.5)*2.-1.+1e-4))
  return mix(mix(dot(GR(vec2(0,0)), f), dot(GR(vec2(1,0)), f-vec2(1,0)), u.x), mix(dot(GR(vec2(0,1)), f-vec2(0,1)), dot(GR(vec2(1,1)), f-vec2(1,1)), u.x), u.y); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(mod(i,per)), h1(mod(i+vec2(1,0),per)), f.x), mix(h1(mod(i+vec2(0,1),per)), h1(mod(i+vec2(1,1),per)), f.x), f.y); }
float fbm(vec2 uv, float per, int n){ float a = .5, s = 0.; for (int i=0;i<n;i++){ s += a*gn(uv*per, per); per *= 2.; a *= .5; } return s; }
float rdg(vec2 uv, float per, int n){ float a = .5, s = 0.; for (int i=0;i<n;i++){ float g = 1.-abs(gn(uv*per, per))*2.2; s += a*g*g*g; per *= 2.; a *= .5; } return s; }
vec3 vor(vec2 uv, float per){ vec2 p = uv*per, i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = vec2(x,y); vec2 c = mod(i+g, per); vec2 r = g + h2(c)*.86+.07 - f; float d = dot(r,r); if (d<a){ b = a; a = d; id = h1(c+7.7); } else if (d<b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
float line(float d, float w){ return 1.-smoothstep(w*.4, w, abs(d)); }
float box(vec2 p, vec2 b){ vec2 q = abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
`;
// each surface: c = colour (linear), h = height, r = roughness, m = metal, e = emissive mask
const SURF = {
  marbleW: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 w = uv + .09*vec2(fbm(uv,3.,5), fbm(uv+.37,3.,5)); float cl = fbm(w,4.,6)*.5+.5; float v1 = rdg(w+.11,2.,5); float v2 = rdg(w*1.+.53,5.,4);
    c = mix(vec3(.60,.545,.455), vec3(.83,.775,.68), smoothstep(.2,.8,cl)); c = mix(c, vec3(.40,.35,.29), smoothstep(.52,.86,v1)*.62); c = mix(c, vec3(.52,.44,.34), smoothstep(.55,.9,v2)*.35);
    float cr = vor(w,3.).y-vor(w,3.).x; vec3 vv = vor(uv+.05*vec2(fbm(uv,6.,4),fbm(uv+.7,6.,4)), 2.); float seam = line(vv.y-vv.x, .022)*smoothstep(-.08,.12, fbm(uv+.21,3.,3));
    c = mix(c, vec3(.95,.60,.22), seam); m = seam; h = cl*.12 + seam*.55 - smoothstep(.6,.9,v1)*.10 + fbm(uv,64.,3)*.05; r = mix(.26+.14*cl + fbm(uv,24.,3)*.10, .24, seam); e = 0.; }`,
  marbleB: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 w = uv + .10*vec2(fbm(uv,3.,5), fbm(uv+.37,3.,5)); float cl = fbm(w,4.,6)*.5+.5; float v1 = rdg(w+.31,2.,6); float v2 = rdg(w+.83,4.,5);
    c = mix(vec3(.0105,.0105,.0125), vec3(.036,.035,.040), smoothstep(.25,.8,cl)); c = mix(c, vec3(.20,.18,.16), smoothstep(.74,.96,v1)*.38); c = mix(c, vec3(.10,.09,.085), smoothstep(.62,.95,v2)*.30);
    vec3 vv = vor(uv+.06*vec2(fbm(uv,6.,4),fbm(uv+.7,6.,4)), 2.); float gate = smoothstep(-.02,.16, fbm(uv+.61,3.,3)); float d = vv.y-vv.x; float seam = line(d,.020)*gate;
    c *= 1.-seam; m = 0.; h = cl*.12 - seam*.8 + fbm(uv,64.,3)*.05; r = .20+.16*cl + fbm(uv,24.,3)*.10 + seam*.5; e = seam*(.55+.45*fbm(uv,12.,3)) + (1.-smoothstep(0.,.10,d))*gate*.10; }`,
  floorW: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 w = uv + .08*vec2(fbm(uv,2.,6), fbm(uv+.37,2.,6)); float cl = fbm(w,3.,7)*.5+.5; float v1 = rdg(w+.11,2.,6); float v2 = rdg(w+.53,5.,5);
    c = mix(vec3(.46,.405,.325), vec3(.70,.635,.53), smoothstep(.2,.8,cl)); c = mix(c, vec3(.27,.225,.175), smoothstep(.5,.88,v1)*.75); c = mix(c, vec3(.42,.33,.22), smoothstep(.55,.9,v2)*.45);
    vec3 vv = vor(uv+.05*vec2(fbm(uv,7.,5),fbm(uv+.7,7.,5)), 5.); float ck = line(vv.y-vv.x,.016)*smoothstep(.05,.24, fbm(uv+.4,3.,3)); c *= 1.-ck*.75; float g = fbm(uv+.2,6.,6);
    c *= .86+.3*g; h = cl*.05 - ck*.7 + fbm(uv,48.,4)*.05; r = .30 + .22*smoothstep(-.2,.3,g) + ck*.4 + fbm(uv,40.,3)*.12; m = 0.; e = 0.; }`,
  floorB: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 w = uv + .09*vec2(fbm(uv,2.,6), fbm(uv+.37,2.,6)); float cl = fbm(w,3.,7)*.5+.5; float v1 = rdg(w+.31,2.,7); float v2 = rdg(w+.83,4.,6);
    c = mix(vec3(.020,.024,.028), vec3(.062,.068,.074), smoothstep(.25,.85,cl)); c = mix(c, vec3(.33,.30,.25), smoothstep(.76,.97,v1)*.55); c = mix(c, vec3(.17,.12,.07), smoothstep(.66,.96,v2)*.45);
    vec3 vv = vor(uv+.05*vec2(fbm(uv,7.,5),fbm(uv+.7,7.,5)), 5.); float ck = line(vv.y-vv.x,.014)*smoothstep(.06,.26, fbm(uv+.4,3.,3)); c *= 1.-ck*.7; float g = fbm(uv+.2,6.,6);
    h = cl*.05 - ck*.7 + fbm(uv,48.,4)*.05; r = .24 + .22*smoothstep(-.2,.3,g) + ck*.4 + fbm(uv,40.,3)*.12; m = 0.; e = 0.; }`,
  stone: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 p = uv*vec2(4.,8.); float row = floor(p.y); p.x += mod(row,2.)*.5; vec2 id = vec2(mod(floor(p.x),4.), mod(row,8.)); vec2 f = fract(p)-.5; f.y *= .5; vec2 jit = (h2(id)-.5)*.02; float d = box(f+jit, vec2(.468,.218)-.03)-.03 + fbm(uv,18.,4)*.03;
    float in_ = smoothstep(.012,-.03,d); float n = fbm(uv+h1(id)*.3,8.,6); float pit = smoothstep(.25,.5,fbm(uv+.5,30.,3)); float ton = h1(id+3.);
    c = mix(vec3(.115,.108,.100), vec3(.235,.215,.185), ton*.7+.3*(n+.5)); c *= .75+.55*(fbm(uv,40.,4)+.5); c = mix(vec3(.035,.032,.030), c, in_); c = mix(c, vec3(.08,.10,.07), smoothstep(.1,.4,fbm(uv+.9,4.,5))*.35);
    h = in_*.62 + n*.22*in_ - pit*.12 + fbm(uv,60.,3)*.08; r = .78 + n*.15; m = 0.; e = 0.; }`,
  wood: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    float pl = floor(uv.x*6.); float fx = fract(uv.x*6.); float yo = h1(vec2(pl,3.)); vec2 q = vec2(uv.x*1., uv.y + yo); float jn = floor(q.y*2.); float fy = fract(q.y*2.); float id = h1(vec2(pl, mod(jn,2.)+pl*2.));
    vec2 g = vec2(uv.x*12., uv.y*2.); float gr = fbm(vec2(uv.x*8., uv.y)+id, 8., 5); float ring = sin((uv.x*90.+gr*22.+id*40.))*.5+.5; float fine = gn(vec2(uv.x*256., uv.y*16.), 256.);
    c = mix(vec3(.105,.048,.022), vec3(.27,.145,.066), .25+.4*id+.35*ring); c *= .82+.35*fine; float gap = min(min(fx,1.-fx)*.55, min(fy,1.-fy)*1.8); float ed = smoothstep(.0,.022,gap); c *= .25+.75*ed;
    h = ed*.6 + ring*.10 + fine*.10; r = .42+.2*(1.-ring)+.15*fine; m = 0.; e = 0.; }`,
  walnut: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    float gr = fbm(vec2(uv.x*1., uv.y*4.), 4., 6); float ring = sin((uv.y*70.+gr*26.))*.5+.5; float fine = gn(vec2(uv.x*16., uv.y*256.), 256.); c = mix(vec3(.030,.0135,.0070), vec3(.125,.058,.026), .15+.6*ring+.2*gr); c *= .85+.3*fine; h = ring*.06+fine*.06; r = .26+.12*(1.-ring)+.1*fine; m = 0.; e = 0.; }`,
  gold: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    float n = fbm(uv,8.,6); vec3 v = vor(uv,14.); float s = gn(vec2(uv.x*160., uv.y*10.),160.); c = mix(vec3(.80,.47,.165), vec3(1.,.70,.32), .5+n); c *= .82+.25*smoothstep(-.3,.2,n); h = v.x*.28 + n*.12 + s*.03; r = .27+.16*(n+.4)+.05*s; m = 1.; e = 0.; }`,
  iron: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    float n = fbm(uv,8.,6); vec3 v = vor(uv,14.); float ru = smoothstep(.12,.4,fbm(uv+.3,6.,6)); c = mix(vec3(.17,.165,.165), vec3(.30,.285,.275), .5+n); c = mix(c, vec3(.13,.055,.028), ru*.65); h = v.x*.32 + n*.2; r = .36+.2*(n+.4)+ru*.3; m = 1.-ru*.75; e = 0.; }`,
  cloth: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    float a = sin(uv.x*6.2831853*96.), b = sin(uv.y*6.2831853*96.); float n = fbm(uv,6.,5); c = vec3(.94+.06*a*b)*(.74+.7*n); h = a*b*.07+n*.5; r = .92; m = 0.; e = 0.; }`,
  carpet: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 p = uv*2.-1.; vec2 q = abs(p); float ed = max(q.x,q.y); vec3 red = vec3(.21,.022,.018), blu = vec3(.012,.030,.062), gld = vec3(.42,.255,.085); 
    float cb = ed; c = red; float bd = smoothstep(.01,.0,abs(cb-.93)-.012)+smoothstep(.01,.0,abs(cb-.72)-.010); c = mix(c, blu, step(.74,cb)*step(cb,.915));
    float t = (q.x>q.y? p.y : p.x)*14.; float fl = smoothstep(.36,.30, length(vec2(fract(t)-.5, (cb-.825)*7.))); c = mix(c, gld, fl*.8*step(.74,cb)*step(cb,.915)); c = mix(c, gld, clamp(bd,0.,1.));
    float dm = q.x+q.y; float ang = atan(p.y,p.x); float rr = length(p); float ros = .40+.055*cos(ang*8.); c = mix(c, blu, smoothstep(.01,-.01, rr-ros)*step(cb,.72)); c = mix(c, gld, line(rr-ros,.016)*step(cb,.72)); c = mix(c, red*1.5, smoothstep(.01,-.01, rr-(.24+.05*cos(ang*8.+3.14159)))); c = mix(c, gld, line(rr-(.24+.05*cos(ang*8.+3.14159)),.012)); c = mix(c, gld, smoothstep(.01,-.01, rr-(.07+.02*cos(ang*8.))));
    vec2 g = fract(p*7.)-.5; float lf = smoothstep(.17,.12, abs(length(g)-.22+.10*cos(atan(g.y,g.x)*4.))); c = mix(c, gld*.62, lf*.5*step(cb,.70)*smoothstep(.0,.03,rr-.47)); 
    float a = sin(uv.x*6.2831853*128.), b = sin(uv.y*6.2831853*128.); float n = fbm(uv,5.,6); float wear = smoothstep(.10,.42,fbm(uv+.7,3.,6)); c = mix(c, vec3(.17,.125,.09), wear*.42); c *= (.95+.05*a*b)*(.80+.5*n); h = a*b*.08+n*.4; r = .95; m = 0.; e = 0.; }`,
  stained: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){ vec2 q = uv*2.-1.; vec2 w = uv + .02*vec2(fbm(uv,6.,3), fbm(uv+.4,6.,3)); vec3 v = vor(w, 9.); float an = atan(q.y,q.x), rr = length(q); float ringL = min(min(abs(rr-.30), abs(rr-.62)), abs(rr-.93)); float ray = rr < .30 ? 1. : abs(sin(an*(rr < .62 ? 4. : 8.)))*rr/(rr < .62 ? 4. : 8.); float lead = min(min(v.y-v.x, ringL*3.), ray*3.); float id = fract(v.z*7.13 + floor(rr*3.3)*.37);
    vec3 a = vec3(.05,.16,.62), b = vec3(.62,.045,.035), g = vec3(.05,.36,.16), y = vec3(.86,.50,.10), p2 = vec3(.32,.08,.46); c = id < .30 ? a : id < .56 ? b : id < .70 ? g : id < .90 ? y : p2; if (rr < .30) c = mix(y, vec3(1.,.82,.45), .4+.4*id); c *= .55 + .9*fract(v.z*31.7); c *= .75 + .7*(fbm(uv,14.,4)+.4); c *= smoothstep(.02,.055, lead); c += vec3(.012,.010,.010); h = 0.; r = .4; m = 0.; e = 0.; }`,
  steel: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){ float a = gn(vec2(uv.x*160., uv.y*5.+gn(uv*3.,3.)*.6), 160.), b = gn(vec2(uv.x*6., uv.y*96.), 96.); float n = fbm(uv,5.,6); float sc = smoothstep(.32,.5,a); c = mix(vec3(.44,.45,.47), vec3(.74,.75,.77), .5+n*.9); c *= .9+.2*a; h = a*.045 + n*.22 - sc*.05; r = .20 + .14*(n+.4) + .10*sc + .05*b; m = 1.; e = 0.; }`,
  straw: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){ float a = gn(vec2(uv.x*8.+gn(uv*6.,6.)*1.2, uv.y*128.), 128.), b = gn(vec2(uv.x*16.-gn(uv*5.+.3,5.)*1.6, uv.y*64.), 64.); float n = fbm(uv,5.,5); float k = max(a, b*.9); c = mix(vec3(.13,.075,.022), vec3(.62,.44,.17), smoothstep(-.25,.55,k)); c *= .8+.5*n; h = k*.9; r = .9; m = 0.; e = 0.; }`,
  slab: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){
    vec2 p = uv*vec2(2.,4.); float row = floor(p.y); p.x += mod(row,2.)*.5; vec2 id = vec2(mod(floor(p.x),2.), mod(row,4.)); vec2 f = fract(p)-.5; vec2 q = (.5-abs(f))*vec2(1.,.5); float gap = min(q.x,q.y) + fbm(uv,22.,4)*.012; float in_ = smoothstep(.004,.020,gap); vec2 w = uv + .08*vec2(fbm(uv+h1(id),3.,5), fbm(uv+.37,3.,5)); float cl = fbm(w,4.,6)*.5+.5; float v = rdg(w+h1(id+3.),3.,5); float t = h1(id+5.);
    c = mix(vec3(.050,.052,.056), vec3(.115,.112,.108), cl*.7+t*.3); c = mix(c, vec3(.24,.215,.18), smoothstep(.7,.95,v)*.4); c *= .35+.65*in_; h = in_*.5 + fbm(uv,40.,4)*.10*in_ + cl*.08; r = .34 + .25*smoothstep(-.2,.3,fbm(uv+.2,6.,6)) + (1.-in_)*.4; m = 0.; e = 0.; }`,
  leather: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){ vec3 v = vor(uv,40.); float n = fbm(uv,6.,5); c = vec3(.85+.35*n)*(.75+.35*smoothstep(0.,.25,v.y-v.x)); h = smoothstep(0.,.3,v.y-v.x)*.5+n*.3; r = .48+.2*n; m = 0.; e = 0.; }`,
  plaster: `void surf(vec2 uv, out vec3 c, out float h, out float r, out float m, out float e){ float n = fbm(uv,4.,7); float st = smoothstep(.08,.45,fbm(uv+.4,3.,6)); c = mix(vec3(.36,.335,.30), vec3(.22,.20,.18), st); c *= .85+.35*n; vec3 v = vor(uv+.04*n,4.); float ck = line(v.y-v.x,.012)*smoothstep(.1,.3,fbm(uv+.8,3.,3)); c *= 1.-ck*.6; h = n*.4-ck*.5+fbm(uv,50.,3)*.15; r = .85; m = 0.; e = 0.; }`,
};
const VS = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const MAIN = /* glsl */`
void main(){ vec3 c; float h, r, m, e; surf(vUv, c, h, r, m, e);
  if (mode < .5) { o = vec4(c, 1.); return; }
  if (mode < 1.5) { float d = 1./1024.; vec3 t; float hx, hy, a, b, g; surf(vUv+vec2(d,0.), t, hx, a, b, g); surf(vUv+vec2(0.,d), t, hy, a, b, g); vec3 n = normalize(vec3((h-hx)*bump, (h-hy)*bump, 1.)); o = vec4(n*.5+.5, 1.); return; }
  if (mode < 2.5) { o = vec4(1., clamp(r,.04,1.), clamp(m,0.,1.), 1.); return; }
  o = vec4(vec3(e), 1.); }`;
export const cache = {}; const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), me = new THREE.Mesh(geo); me.frustumCulled = false; sc.add(me);

export function tex(name, { size = 1024, bump = 9, seed = 0, emissive = false } = {}) {
  const id = [name, size, bump, seed, emissive ? 'e' : 'n'].join('_'); if (cache[id]) return cache[id];
  const R = G.renderer, mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: LIB + SURF[name] + MAIN, uniforms: { mode: { value: 0 }, bump: { value: bump }, seed: { value: seed } }, depthTest: false, depthWrite: false, toneMapped: false });
  me.material = mat; const old = R.getRenderTarget(); const out = {};
  const bake = (mode, half) => { const rt = new THREE.WebGLRenderTarget(size, size, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); mat.uniforms.mode.value = mode; R.setRenderTarget(rt); R.render(sc, cam); rt.texture.userData.rt = rt; return rt.texture; };
  out.map = bake(0, true); out.normalMap = bake(1, false); out.orm = bake(2, false); if (emissive) out.emissiveMap = bake(3, false);
  R.setRenderTarget(old); mat.dispose(); return cache[id] = out;
}
// a standard material with a painted surface. rep = texture repeats, tint = colour multiplier
export function surfMat(name, { rep = 1, tint = 0xffffff, bump = 9, size = 1024, seed = 0, rough = 1, metal = 1, nscale = 1, emissive = 0, emissiveI = 0, env = 1, ...extra } = {}) {
  const t = tex(name, { size, bump, seed, emissive: !!emissiveI });
  const cl = x => { if (rep === 1) return x; const k = x.uuid + '|' + rep; if (cache[k]) return cache[k]; const c = x.clone(); c.isRenderTargetTexture = x.isRenderTargetTexture; c.repeat.set(rep, rep); return x; };
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, roughness: rough, metalness: metal, color: tint, envMapIntensity: env, ...extra });
  m.normalScale.set(nscale, nscale);
  if (emissiveI) { m.emissiveMap = t.emissiveMap; m.emissive.set(emissive); m.emissiveIntensity = emissiveI; }
  m.userData.surf = name; m.userData.rep = rep;
  return m;
}

// The same paintings, done once and kept as pictures in assets/tex (notes/bake-textures.mjs makes them), so the game starts at once
// on slow graphics drivers. If a picture is missing, the graphics card paints it as above.
const MAPS = { map: 'c', normalMap: 'n', orm: 'o', emissiveMap: 'e' };
export const texReady = (async () => {
  if (/[?&]bake/.test(location.search)) return; let list; try { const r = await fetch('assets/tex/list.json'); if (!r.ok) return; list = await r.json(); } catch (e) { return; }
  await Promise.all(list.map(async id => { try { const o = {}; await Promise.all(Object.keys(MAPS).map(async k => { if (k === 'emissiveMap' && !id.endsWith('_e')) return; const r = await fetch(`assets/tex/${id}.${MAPS[k]}.webp`); if (!r.ok) throw 0; const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; if (k === 'map') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; o[k] = t; })); cache[id] = o; } catch (e) { /* painted live instead */ } }));
})();
