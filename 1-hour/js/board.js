// PASSED PAWN - the living game: position, statues, turns, what covers what, choosing a move.
import * as THREE from 'three';
import { G, on, emit, S, sqX, sqZ, sqName, sqOf, fileOf, rankOf, clamp, lerp, damp, smooth, smoother, easeOut, easeIn, backOut, rnd, pick, makeRng, PIECE_NAMES } from './g.js';
import { ai } from './ai.js';

const DIRS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
DIRS.q = DIRS.k = [...DIRS.r, ...DIRS.b];
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const col = c => c ? (c === c.toUpperCase() ? 'w' : 'b') : null;
const on8 = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

// squares a piece covers (attacks), board = array of 64 fen letters
export function covers(b, sq, ch = b[sq]) {
  const out = [], t = ch.toLowerCase(), f = sq & 7, r = sq >> 3;
  if (t === 'p') { const d = col(ch) === 'w' ? 1 : -1; for (const df of [-1, 1]) if (on8(f + df, r + d)) out.push((r + d) * 8 + f + df); return out; }
  if (t === 'n') { for (const [x, y] of KN) if (on8(f + x, r + y)) out.push((r + y) * 8 + f + x); return out; }
  if (t === 'k') { for (const [x, y] of DIRS.k) if (on8(f + x, r + y)) out.push((r + y) * 8 + f + x); return out; }
  for (const [x, y] of DIRS[t]) { let F = f + x, R = r + y; while (on8(F, R)) { const s = R * 8 + F; out.push(s); if (b[s]) break; F += x; R += y; } }
  return out;
}
export function attackersOf(b, sq, color) { const out = []; for (let s = 0; s < 64; s++) if (b[s] && col(b[s]) === color && s !== sq && covers(b, s).includes(sq)) out.push(s); return out; }

export function parseFen(fen) {
  const [bd, turn, cas, ep, half, full] = fen.split(' '); const b = new Array(64).fill(null); let r = 7, f = 0;
  for (const ch of bd) { if (ch === '/') { r--; f = 0; } else if (ch > '0' && ch < '9') f += +ch; else { b[r * 8 + f] = ch; f++; } }
  return { b, turn: turn || 'w', cas: cas && cas !== '-' ? cas : '', ep: ep && ep !== '-' ? sqOf(ep) : -1, half: +half || 0, full: +full || 1 };
}
export function toFen(p) {
  const rows = [];
  for (let r = 7; r >= 0; r--) { let s = '', e = 0; for (let f = 0; f < 8; f++) { const c = p.b[r * 8 + f]; if (!c) e++; else { if (e) s += e; e = 0; s += c; } } if (e) s += e; rows.push(s); }
  return `${rows.join('/')} ${p.turn} ${p.cas || '-'} ${p.ep >= 0 ? sqName(p.ep) : '-'} ${p.half} ${p.full}`;
}
function applyMove(p, from, to, promo) {      // plain chess, returns {captured, capSq, castle:{from,to}}
  const b = p.b, ch = b[from], t = ch.toLowerCase(), c = col(ch); let capSq = to, castle = null;
  if (t === 'p' && to === p.ep && !b[to] && fileOf(from) !== fileOf(to)) capSq = to + (c === 'w' ? -8 : 8);
  const captured = b[capSq]; if (captured) b[capSq] = null;
  b[to] = ch; b[from] = null;
  if (t === 'p' && (rankOf(to) === 7 || rankOf(to) === 0)) b[to] = c === 'w' ? (promo || 'q').toUpperCase() : (promo || 'q');
  if (t === 'k' && Math.abs(from - to) === 2 && !captured) { const ks = to > from; const rf = ks ? to + 1 : to - 2, rt = ks ? to - 1 : to + 1; b[rt] = b[rf]; b[rf] = null; castle = { from: rf, to: rt }; }
  let cas = p.cas; const drop = l => { cas = cas.replace(l, ''); };
  if (ch === 'K') { drop('K'); drop('Q'); } if (ch === 'k') { drop('k'); drop('q'); }
  for (const [s, l] of [[0, 'Q'], [7, 'K'], [56, 'q'], [63, 'k']]) if (from === s || to === s) drop(l);
  p.cas = cas; p.ep = t === 'p' && Math.abs(to - from) === 16 ? (from + to) / 2 : -1;
  p.half = t === 'p' || captured ? 0 : p.half + 1; if (c === 'b') p.full++; p.turn = c === 'w' ? 'b' : 'w';
  return { captured, capSq, castle };
}
function san(p, from, to, promo) {
  const ch = p.b[from], t = ch.toLowerCase(), cap = p.b[to] || (t === 'p' && to === p.ep && fileOf(from) !== fileOf(to));
  if (t === 'k' && Math.abs(from - to) === 2 && !cap) return to > from ? 'O-O' : 'O-O-O';
  let s = t === 'p' ? (cap ? 'abcdefgh'[fileOf(from)] : '') : t.toUpperCase();
  if (t !== 'p' && t !== 'k') { const same = []; for (let q = 0; q < 64; q++) if (q !== from && p.b[q] === ch && covers(p.b, q).includes(to)) same.push(q); if (same.length) s += same.some(q => fileOf(q) === fileOf(from)) ? ((from >> 3) + 1) : 'abcdefgh'[fileOf(from)]; }
  return s + (cap ? 'x' : '') + sqName(to) + (promo ? '=' + promo.toUpperCase() : '');
}

// ---------------------------------------------------------------- overlay: one plane, one shader, says what every square is
const OV_FRAG = `
precision highp float; uniform sampler2D tA,tB; uniform float t,uA,uB; varying vec2 vP;
float box(vec2 p,float h){vec2 d=abs(p)-h;return length(max(d,0.))+min(max(d.x,d.y),0.);}
void main(){
  vec2 c=floor(vP),f=fract(vP)-.5; vec4 a=texture2D(tA,(c+.5)/8.),b=texture2D(tB,(c+.5)/8.);
  vec3 gold=vec3(1.75,.98,.27),ember=vec3(1.9,.34,.10),ivory=vec3(1.25,1.15,.95),teal=vec3(.25,1.5,1.25);
  float d=box(f,.40)-.05, r=length(f), fw=fwidth(vP.x)*1.2+.002; vec3 col=vec3(0.); float al=0.;
  #define PUT(C,A) {float q=clamp(A,0.,1.);col=mix(col,C,q);al=al+(1.-al)*q;}
  // covered by the enemy: ember rim and fine hatching
  float h=abs(fract((f.x+f.y)*7.)-.5)*2.; float inside=1.-smoothstep(-.02,.0,d);
  float rim=smoothstep(-.17,.0,d)*inside; PUT(ember*.8,a.r*(rim*.55+smoothstep(.62,.78,h)*inside*.20));
  // last move
  PUT(ivory*.55,b.g*(smoothstep(fw,0.,abs(d+.01)-.004))*.6);
  // covered by us: small ivory corners
  float corner=step(.27,min(abs(f.x),abs(f.y))); PUT(ivory,b.b*corner*smoothstep(fw,0.,abs(d+.035)-.010)*.9);
  // free to go: gold ring and point
  PUT(vec3(.05,.035,.02),a.g*.55*smoothstep(.31,.19,r)); PUT(vec3(.05,.035,.02),b.r*.5*smoothstep(.49,.44,r)*smoothstep(.33,.40,r)); PUT(vec3(.05,.015,.01),a.b*.55*smoothstep(.45,.41,r)*smoothstep(.27,.33,r)); float br=.5+.5*sin(t*2.6-r*9.); PUT(gold,a.g*(smoothstep(fw,0.,abs(r-.20)-.011)+smoothstep(fw,0.,r-.045)+.16*smoothstep(.3,.0,r)*br));
  // to be attacked: ember blades turning round the square
  float an=atan(f.y,f.x)+t*.7; float seg=step(.28,abs(fract(an/1.5708)-.5)*1.); 
  PUT(ember*1.25,a.b*(smoothstep(fw,0.,abs(r-.40)-.022)*seg+smoothstep(fw,0.,abs(r-.34)-.005)));
  // strong move (the thing in your pocket)
  float pr=fract(t*1.2); PUT(teal,b.a*smoothstep(.02,.0,abs(r-.12-pr*.34)-.008)*(1.-pr));
  // you
  PUT(gold*1.25,b.r*(smoothstep(fw,0.,abs(r-.44)-.012)+smoothstep(fw,0.,abs(r-.405)-.004)+.22*smoothstep(.5,.2,r)));
  // under the cursor
  PUT(mix(gold,ember*1.2,step(.5,a.b)),a.a*(smoothstep(fw,0.,abs(d)-.016)+.20*inside));
  gl_FragColor=vec4(col*uB,al*uA);
}`;
const RIB_FRAG = `
precision highp float; uniform vec3 c; uniform float t,a,len,dash; varying vec2 vU;
void main(){ float e=smoothstep(.5,.12,abs(vU.y-.5)); float core=smoothstep(.16,.0,abs(vU.y-.5)); float fl=.35+.65*smoothstep(.35,.0,abs(fract(vU.x*len/14.-t*1.6)-.5));
  float ends=smoothstep(0.,.06,vU.x)*smoothstep(1.,.94,vU.x); gl_FragColor=vec4(c*(.6+core*1.6),(e*.28+core*fl)*ends*a); }`;

class Tweens {
  constructor() { this.l = []; }
  run(dur, fn, ease = smooth) { return new Promise(res => this.l.push({ t: 0, dur: Math.max(dur, .001), fn, ease, res })); }
  update(dt) { for (let i = this.l.length - 1; i >= 0; i--) { const a = this.l[i]; a.t += dt; const k = clamp(a.t / a.dur); a.fn(a.ease(k), k); if (k >= 1) { this.l.splice(i, 1); a.res(); } } }
}

class Board {
  constructor() {
    this.group = new THREE.Group(); this.tw = new Tweens(); this.statues = new Map(); this.targets = new Map();
    this.pos = parseFen('8/8/8/8/8/8/8/8 w - - 0 1'); this.playerSq = -1; this.playerType = 'p'; this.enabled = false; this.auto = false;
    this.A = new Float32Array(256); this.B = new Float32Array(256); this.gA = new Float32Array(256); this.gB = new Float32Array(256);
    this.hover = -1; this.token = 0; this.phase = 'idle'; this.moves = []; this.level = 1; this.pick = null; this.freeMoves = 0; this.impatience = 0;
    this.pings = 0; this.known = new Map(); this.info = {}; this.bg = null; this.lines = [];
  }
  init() {
    const mk = d => { const t = new THREE.DataTexture(d, 8, 8, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.tA = mk(this.A); this.tB = mk(this.B);
    this.ovMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tA: { value: this.tA }, tB: { value: this.tB }, t: { value: 0 }, uA: { value: 1 }, uB: { value: 1 } }, fragmentShader: OV_FRAG,
      vertexShader: `varying vec2 vP; void main(){ vP=vec2(position.x/${S}.+4., -position.z/${S}.+4.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }` });
    const g = new THREE.PlaneGeometry(S * 8, S * 8); g.rotateX(-Math.PI / 2); this.ov = new THREE.Mesh(g, this.ovMat); this.ov.position.y = .12; this.ov.renderOrder = 3; this.ov.frustumCulled = false; this.group.add(this.ov);
    const rg = new THREE.PlaneGeometry(1, 1); rg.rotateX(-Math.PI / 2); rg.translate(.5, 0, 0);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 }, a: { value: 0 }, len: { value: 1 }, dash: { value: 0 } }, fragmentShader: RIB_FRAG, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }' }));
      m.visible = false; m.renderOrder = 4; m.frustumCulled = false; this.group.add(m); this.lines.push(m);
    }
    // marker over your own piece
    const mg = new THREE.ConeGeometry(2.7, 5.4, 4, 1); mg.rotateX(Math.PI);
    this.marker = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.02, .28) })); this.marker.visible = false; this.group.add(this.marker);
    // chunks of broken pieces
    const cg = new THREE.DodecahedronGeometry(1, 0); { const p = cg.attributes.position; const r = makeRng(4); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * r.range(.6, 1.1), p.getY(i) * r.range(.5, 1), p.getZ(i) * r.range(.6, 1.1)); cg.computeVertexNormals(); }
    this.chunkN = 260; this.chunks = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .1 }), this.chunkN); this.chunks.castShadow = true; this.chunks.frustumCulled = false; this.chunkI = 0;
    this.cd = Array.from({ length: this.chunkN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
    const m0 = new THREE.Matrix4().makeScale(0, 0, 0), cc = new THREE.Color(1, 1, 1); for (let i = 0; i < this.chunkN; i++) { this.chunks.setMatrixAt(i, m0); this.chunks.setColorAt(i, cc); } this.chunks.visible = false; this.group.add(this.chunks);
    // dust
    this.dustN = 220; const dg = new THREE.BufferGeometry(); this.dp = new Float32Array(this.dustN * 3); this.da = new Float32Array(this.dustN * 2); this.dd = Array.from({ length: this.dustN }, () => ({ life: 0, max: 1, v: [0, 0, 0], s: 1 })); this.dustI = 0;
    dg.setAttribute('position', new THREE.BufferAttribute(this.dp, 3)); dg.setAttribute('a', new THREE.BufferAttribute(this.da, 2));
    this.dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 1080 }, c: { value: new THREE.Color(.42, .37, .30) } }, vertexShader: 'attribute vec2 a; varying float vA; uniform float h; void main(){ vA=a.x; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=a.y*h/max(1.,-p.z); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float vA; uniform vec3 c; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=exp(-r*r*3.)-.05; if(k<=0.||vA<=0.) discard; gl_FragColor=vec4(c,k*vA*.33); }' }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 6; this.group.add(this.dust);
    G.scene.add(this.group);
    window.fen = () => this.fen();
  }
  fen() {      // while you fight the king he still stands on the board
    if (!this.pos.b.includes('K')) return 'r1bq1rk1/1p1n1pbp/2p1pnp1/p7/3PP3/1PNBBP2/P3N1PP/R2Q1R1K w - - 2 13';
    const g = this.kingGhost; const b = this.pos.b.slice(); for (let f = 0; f < 8; f++) { if (b[56 + f] === 'P') b[56 + f] = 'Q'; if (b[f] === 'p') b[f] = 'q'; } if (!g) return toFen({ ...this.pos, b }); if (b[g.me] === g.ch || b[g.me] === 'Q') b[g.me] = null; b[g.p] = g.ch; b[g.k] = 'k'; return toFen({ ...this.pos, b });
  }
  at(sq) { const c = this.pos.b[sq]; return c ? { type: c.toLowerCase(), color: col(c) } : null; }

  // ------------------------------------------------------------ statues
  makeStatue(ch, sq) {
    const type = ch.toLowerCase(), color = col(ch), obj = G.pieces.makeStatue(type, color);
    const box = obj.userData.height || new THREE.Box3().setFromObject(obj).max.y || 24;
    const s = { obj, type, color, sq, h: box, x: sqX(sq), z: sqZ(sq), y: 0, sc: 1, lean: 0, leanA: 0, rot: 0, fade: 1, fadeT: 1, busy: false };
    obj.position.set(s.x, 0, s.z); this.group.add(obj); return s;
  }
  drop(s) { this.group.remove(s.obj); s.dead = true; }
  clear() { for (const s of this.statues.values()) this.drop(s); this.statues.clear(); if (this.pair) { for (const s of [this.pair.hero, this.pair.enemy]) if (s && !s.dead) this.drop(s); this.pair = null; } }
  show(fen) { this.kingGhost = null; this.phase = 'idle'; this.clear(); this.pos = parseFen(fen); for (let s = 0; s < 64; s++) if (this.pos.b[s]) this.statues.set(s, this.makeStatue(this.pos.b[s], s)); }
  statueAt(sq) { return this.statues.get(sq); }
  // green felt under the foot, as it has to be
  felt(s) { if (s.felt) return; const F = this._felt || (this._felt = { g: new THREE.CircleGeometry(1, 40).rotateX(Math.PI / 2), m: new THREE.MeshStandardMaterial({ color: 0x1f5a3c, roughness: .95 }), b: {} }); if (!F.b[s.type]) { let r = 0; const v = new THREE.Vector3(); s.obj.traverse(o => { const p = o.geometry && o.geometry.attributes.position; if (p && !r) for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i); if (v.y < 1.2) r = Math.max(r, Math.hypot(v.x, v.z)); } }); F.b[s.type] = r || 7.6; } const m = new THREE.Mesh(F.g, F.m); m.scale.setScalar(F.b[s.type]); m.position.y = .12; s.obj.add(m); s.felt = m; }
  // the king has fallen: Black resigns, one piece after the other tips over
  topple() {
    const px = sqX(this.playerSq), pz = sqZ(this.playerSq); const l = [...this.statues.values()].filter(s => s.color === 'b');
    return Promise.all(l.map(async s => {
      const dx = s.x - px, dz = s.z - pz, d = Math.hypot(dx, dz) || 1, x0 = s.x, z0 = s.z; s.leanA = Math.atan2(dx, dz) + rnd(-.5, .5); this.felt(s); await this.wait(d / 150 + rnd(.12)); if (s.dead) return; const R = 7.6;
      await this.tw.run(.62, k => { s.lean = k * 1.58; s.y = Math.sin(s.lean) * R; const o = R * (1 - Math.cos(s.lean)); s.x = x0 + Math.sin(s.leanA) * o; s.z = z0 + Math.cos(s.leanA) * o; }, k => k * k); if (s.dead) return;
      this.puff(s.x + Math.sin(s.leanA) * 14, s.z + Math.cos(s.leanA) * 14, 8, 8); G.audio?.play('piece-place', { x: s.x, z: s.z, vol: .8, rate: rnd(.7, .95) }); G.gfx?.shake?.(.12); this.tw.run(.45, (k, r) => { s.lean = 1.58 - Math.abs(Math.sin(r * Math.PI * 2)) * .07 * (1 - r); }, x => x);
    }));
  }

  // pieces go back into the box, the next game is set up
  async sweep() { const all = [...this.statues.values()]; await Promise.all(all.map((s, i) => this.tw.run(.5 + rnd(.25), k => { s.y = -k * (s.h + 4); }, easeIn))); this.clear(); }
  async setup(entry, level) {
    const tk = ++this.token; this.enabled = false; this.phase = 'setup'; this.targets.clear(); this.level = level; this.entry = entry; this.pos = parseFen(entry.fen); this.moves = []; this.impatience = 0; this.freeMoves = 0; this.sacs = 0; this.vendetta = false; this.lastMove = null; this.hover = -1; this.pair = null;
    this.kingGhost = null; this.playerType = 'p'; this.playerSq = this.choosePawn(); this.pings = G.flags.blind ? 3 : 0; this.pawnHome = this.playerSq;
    const list = []; for (let s = 0; s < 64; s++) if (this.pos.b[s]) list.push(s);
    list.sort((a, b) => (Math.abs(sqX(a)) + Math.abs(sqZ(a))) - (Math.abs(sqX(b)) + Math.abs(sqZ(b))));
    const T = 1.5 / list.length;
    await Promise.all(list.map(async (sq, i) => {
      const s = this.makeStatue(this.pos.b[sq], sq); this.statues.set(sq, s); s.y = 130; s.obj.visible = false; s.land = true;
      await this.wait(i * T * .8 + rnd(.05)); if (tk !== this.token) return; s.obj.visible = true;
      await this.tw.run(.42, k => { s.y = 130 * (1 - k); }, k => k * k); s.y = 0; this.thud(s, .35);
    }));
    if (tk === this.token) this.phase = 'ready';
  }
  thud(s, vol = 1) { this.puff(s.x, s.z, 7, 7); if (G.flags.blind && G.state !== 'setup') G.gfx?.ping?.(s.x, s.z, { strength: 1.1, color: s.color === 'w' ? 0xf2e2bc : 0xff7a4a, speed: 34, range: 34, trail: 9 }); G.audio?.play('piece-place', { x: s.x, z: s.z, vol: .5 * vol + .1, rate: s.type === 'p' ? 1.15 : s.type === 'k' ? .8 : 1 }); if (G.state !== 'fight') G.gfx?.shake?.(.05 * vol); }
  wait(sec) { return this.tw.run(sec, () => { }); }

  // how good a home a position is for a lone pawn with a plan
  homeScore(fen) { const old = this.pos; this.pos = parseFen(fen); this.choosePawn(); const b = this.pos.b, m = c => b.reduce((v, x) => v + (x && col(x) === c ? VAL[x.toLowerCase()] : 0), 0); const s = this.pawnScore - Math.max(0, m('b') - m('w') - 1) * 2.2 - Math.max(0, m('w') - m('b') - 3); this.pos = old; return s; }
  choosePawn() {
    const b = this.pos.b; let best = -1, bs = -1e9; const bk = b.indexOf('k');
    for (let s = 0; s < 64; s++) if (b[s] === 'P') {
      const r = rankOf(s), f = fileOf(s); let v = 0; const front = b[s + 8];
      if (!front) v += 4; else if (col(front) === 'b') v += 2; else v -= 6;
      for (const t of covers(b, s)) if (b[t] && col(b[t]) === 'b') v += 3.6;
      v -= attackersOf(b, s, 'b').length * 1.1; v += Math.min(2, attackersOf(b, s, 'w').length); v -= Math.abs(r - 2.5) * 1.4; v -= Math.abs(f - fileOf(bk)) * .5; v -= Math.abs(f - 3.5) * .55; if (r >= 5) v -= 8;
      const seen = new Set([s]); let fr = [s]; for (let i = 0; i < 4; i++) { const n = []; for (const q of fr) { const c = []; if (q + 8 < 64 && (!b[q + 8] || col(b[q + 8]) === 'b')) c.push(q + 8); for (const t of covers(b, q, 'P')) if (b[t] && col(b[t]) === 'b') c.push(t); for (const t of c) if (!seen.has(t)) { seen.add(t); n.push(t); } } fr = n; } v += Math.min(9, seen.size) * .9;
      if (v > bs) { bs = v; best = s; }
    }
    if (best < 0) { best = 12; b[12] = 'P'; } this.pawnScore = bs;
    return best;
  }

  // ------------------------------------------------------------ what can you do
  rawTargets() {
    const b = this.pos.b, s = this.playerSq, t = this.playerType, out = []; const r = rankOf(s), f = fileOf(s);
    const push = (to, kind, extra) => out.push({ to, kind, ...extra });
    if (t === 'p') {
      const n = s + 8; if (n < 64) { if (!b[n]) { push(n, 'move'); if (r === 1 && !b[n + 8]) push(n + 8, 'move'); } else if (col(b[n]) === 'b') push(n, 'fight', { front: true }); }
      for (const c of covers(b, s, 'P')) if (b[c] && col(b[c]) === 'b') push(c, 'fight'); else if (c === this.pos.ep && !b[c]) push(c, 'fight', { ep: c - 8 });
    } else for (const c of covers(b, s, t.toUpperCase())) { if (!b[c]) push(c, 'move'); else if (col(b[c]) === 'b') push(c, 'fight'); }
    const extra = G.powers?.boardMoves?.(t, s, this) || [];
    for (const e of extra) if (e.kind === 'swap') push(e.to, 'swap', { power: e.power }); else if (e.to >= 0 && e.to < 64 && !out.some(o => o.to === e.to) && (!b[e.to] || col(b[e.to]) === 'b')) push(e.to, b[e.to] ? 'fight' : 'move', { power: e.power, over: e.over });
    return out;
  }
  legal(t) {      // your own king may not be left in check
    const b = this.pos.b.slice(), k = b.indexOf('K'); if (k < 0) return true; if (t.kind === 'swap') { b[this.playerSq] = b[t.to]; b[t.to] = 'P'; return !attackersOf(b, k, 'b').length; } b[this.playerSq] = null; if (t.ep !== undefined) b[t.ep] = null; b[t.to] = 'P'; return !attackersOf(b, k, 'b').length;
  }
  computeTargets() {
    this.targets.clear(); const b = this.pos.b; if (G.flags.blind && !this.auto) return this.blindTargets();
    for (const t of this.rawTargets()) {
      if (!this.legal(t)) continue;
      const cap = t.ep !== undefined ? t.ep : t.to; t.enemy = b[cap] && col(b[cap]) === 'b' ? b[cap].toLowerCase() : null; t.king = t.enemy === 'k';
      const b2 = b.slice(); b2[this.playerSq] = null; if (t.ep !== undefined) b2[t.ep] = null; b2[t.to] = this.playerType.toUpperCase();
      t.danger = attackersOf(b2, t.to, 'b').filter(s => b2[s] !== 'k' || !attackersOf(b2, t.to, 'w').length).map(s => ({ type: b2[s].toLowerCase(), sq: s }));
      t.support = attackersOf(b2, t.to, 'w').map(s => ({ type: b2[s].toLowerCase(), sq: s }));
      t.promo = this.playerType === 'p' && rankOf(t.to) === 7; t.score = this.rate(t, b2); this.targets.set(t.to, t);
    }
    let best = null; for (const t of this.targets.values()) if (!best || t.score > best.score) best = t; this.strong = best && best.score > 4 ? best.to : -1; this.best = best;
  }
  // blindfold: you know how your piece moves, not what stands there. Every square it could reach on an empty board, and every one it could take on
  blindTargets() {
    const s = this.playerSq, t = this.playerType, e = new Array(64).fill(null), add = to => this.targets.set(to, { to, kind: 'blind', enemy: null, danger: [], support: [], score: 0 });
    if (t === 'p') { if (s + 8 < 64) add(s + 8); if (rankOf(s) === 1) add(s + 16); for (const c of covers(e, s, 'P')) add(c); } else for (const c of covers(e, s, t.toUpperCase())) add(c);
    for (const x of G.powers?.boardMoves?.(t, s, this) || []) if (x.to >= 0 && x.to < 64) add(x.to); this.strong = -1; this.best = null;
  }
  // what really happens when you go there in the dark: null = an illegal move
  feel(to) {
    const raw = this.rawTargets(); let t = raw.find(o => o.to === to); const s = this.playerSq, b = this.pos.b;
    if (!t && 'brq'.includes(this.playerType)) { const dx = Math.sign(fileOf(to) - fileOf(s)), dy = Math.sign(rankOf(to) - rankOf(s)); let q = s; for (let i = 0; i < 7; i++) { q += dx + dy * 8; if (q === to) break; if (b[q]) { t = raw.find(o => o.to === q); break; } } }
    if (!t || !this.legal(t)) return null; const cap = t.ep !== undefined ? t.ep : t.to; t.enemy = b[cap] ? b[cap].toLowerCase() : null; t.king = t.enemy === 'k'; t.kind = t.enemy ? 'fight' : 'move'; const b2 = b.slice(); b2[s] = null; if (t.ep !== undefined) b2[t.ep] = null; b2[t.to] = this.playerType.toUpperCase();
    t.danger = attackersOf(b2, t.to, 'b').map(q => ({ type: b2[q].toLowerCase(), sq: q })); t.support = attackersOf(b2, t.to, 'w').map(q => ({ type: b2[q].toLowerCase(), sq: q })); t.promo = this.playerType === 'p' && rankOf(t.to) === 7; return t;
  }
  listen() { if (this.pings <= 0 || this.phase !== 'choose') { G.audio?.play('ui-back'); return; } this.pings--; const x = sqX(this.playerSq), z = sqZ(this.playerSq); G.audio?.play('sense-ping', { x, z }); G.gfx?.ping?.(x, z, { strength: 2.2, speed: 62, range: 130, trail: 34 }); this.pushInfo(); }
  kingDist(sq, type) { const k = this.pos.b.indexOf('k'); if (k < 0) return 0; const df = Math.abs(fileOf(k) - fileOf(sq)), dr = rankOf(k) - rankOf(sq); if (type === 'p') return dr <= 0 ? 6 + df : Math.max(df, dr) + df * .3; return Math.max(df, Math.abs(dr)); }
  rate(t, b2) {
    if (t.king) return 1000; let v = (this.kingDist(this.playerSq, this.playerType) - this.kingDist(t.to, this.playerType)) * 5; const mine = VAL[this.playerType];
    if (t.promo) v += 60; if (t.enemy) v += (this.auto ? 11 : 6) + VAL[t.enemy] * (this.playerType === 'p' ? 1.6 : .8) - (t.enemy === 'q' ? 9 : 0);
    const real = t.danger.filter(d => !(d.type === 'k' && t.support.length)); v -= real.length * (5 + mine * .5); if (real.length && t.support.length) v += 3; if (!real.length) v += 2; v += Math.min(2, t.support.length);
    if (covers(b2, t.to).includes(this.pos.b.indexOf('k'))) v += 14; return v;
  }

  // ------------------------------------------------------------ turns
  async start() { this.enabled = true; await this.whiteTurn(); }
  inCheck(color) { const k = this.pos.b.indexOf(color === 'w' ? 'K' : 'k'); return k >= 0 && attackersOf(this.pos.b, k, color === 'w' ? 'b' : 'w').length > 0; }
  // whatever goes wrong, the game goes on
  heal() { const s = this.playerSq, c = this.playerType.toUpperCase(); if (s >= 0 && this.pos.b[s] !== c) { console.warn('board: put the player back on ' + sqName(s)); this.pos.b[s] = c; } for (let q = 0; q < 64; q++) { const ch = this.pos.b[q], st = this.statues.get(q); if (st && !ch) { this.drop(st); this.statues.delete(q); } else if (ch && (!st || st.type !== ch.toLowerCase() || st.color !== col(ch))) { if (st) this.drop(st); this.statues.set(q, this.makeStatue(ch, q)); } } }
  async whiteTurn() {
    const tk = this.token; this.heal(); this.pos.turn = 'w'; this.phase = 'choose'; this.hover = -1; this.computeTargets(); this.showBlackPlan(); this.pushInfo(); emit('turn', { side: 'w' });
    if (this.auto) { await this.wait(G.flags.demo ? .55 : .5); if (tk !== this.token || this.phase !== 'choose') return; const b = this.best; this.impatience++; if (b && (b.score > -5 || this.impatience > 1)) { this.setHover(b.to); await this.wait(.55); if (tk !== this.token || this.phase !== 'choose') return; return this.play(b.to); } return this.hold(); }
    if (this.nav && this.targets.size) { let f = null; for (const t of this.targets.values()) if (!f || t.score > f.score) f = t; this.setHover(f.to); }
    if (!this.targets.size) { emit('stuck', { check: this.inCheck('w') }); await this.wait(1.1); if (tk === this.token && this.phase === 'choose') this.hold(); }
  }
  async hold() {
    if (this.phase !== 'choose') return; const tk = this.token; this.phase = 'think'; this.targets.clear(); this.pushInfo(); emit('hold');
    await this.engineMove('w'); if (tk === this.token) this.blackTurn();
  }
  async blackTurn() {
    const tk = this.token; this.phase = 'black'; this.pushInfo(); emit('turn', { side: 'b' }); await this.wait(.25); if (tk !== this.token) return;
    const r = await this.engineMove('b'); if (tk !== this.token || r === 'contact') return; this.whiteTurn();
  }
  // one sensible move of an army. lock = squares nobody may enter or leave
  async engineMove(side, { bg = false } = {}) {
    const tk = this.token, lock = [], p = this.pos; p.turn = side; const psq = this.playerSq;
    if (side === 'w' || bg) lock.push(psq); if (this.kingGhost) lock.push(this.kingGhost.p, this.kingGhost.k); if (bg && this.vendetta) lock.push(...this.queenLine());
    let mv = side === 'b' && !bg ? this.plot() : null; if (!mv) try { mv = await ai.best(toFen(p), { side, player: psq, lock, ms: bg ? 350 : 420, level: this.level, checks: this.checkRun || 0, pinned: side === 'b' && G.powers?.pinsOnBoard?.() && p.b[psq] ? covers(p.b, psq) : null }); } catch (e) { console.warn('ai', e); }
    if (tk !== this.token) return 'gone'; if (!mv || !p.b[mv.from] || col(p.b[mv.from]) !== side || (p.b[mv.to] && col(p.b[mv.to]) === side)) { p.turn = side === 'w' ? 'b' : 'w'; if (side === 'b') p.full++; return 'pass'; }
    // taken in passing: the pawn comes for you, not for the empty square
    if (side === 'b' && p.b[mv.from] === 'p' && mv.to === p.ep && !p.b[mv.to] && fileOf(mv.from) !== fileOf(mv.to) && mv.to + 8 === psq) mv = { from: mv.from, to: psq };
    if (side === 'b' && mv.to === psq) { this.enemyAttack(mv); return 'contact'; }
    await this.playArmy(mv, bg); return tk === this.token ? 'moved' : 'gone';
  }
  queenLine() { const q = this.pos.b.indexOf('q'), s = this.playerSq, out = [q]; if (q < 0) return []; const dx = Math.sign(fileOf(s) - fileOf(q)), dy = Math.sign(rankOf(s) - rankOf(q)); let c = q; for (let i = 0; i < 7; i++) { c += dx + dy * 8; if (c === s || c < 0 || c > 63) break; out.push(c); } return out; }
  // two things an engine would not do. The rook gives itself up to open the line of its queen, and then the queen comes
  plot() {
    const b = this.pos.b, s = this.playerSq, q = b.indexOf('q'); if (q < 0) { this.vendetta = false; return null; } const k = b.indexOf('k'); const safe = from => { const c = b.slice(); c[s] = c[from]; c[from] = null; return k < 0 || !attackersOf(c, k, 'w').length; };
    if (this.vendetta) { this.vendetta = false; if (covers(b, q).includes(s) && safe(q)) return { from: q, to: s }; }
    if ((this.sacs || 0) >= this.level || covers(b, q).includes(s)) return null; for (let r = 0; r < 64; r++) { if (b[r] !== 'r' || !covers(b, r).includes(s)) continue; const c = b.slice(); c[r] = null; if (covers(c, q).includes(s) && safe(r)) { this.sacs = (this.sacs || 0) + 1; return { from: r, to: s }; } } return null;
  }
  async playArmy({ from, to, promo }, bg) {
    const p = this.pos, side = col(p.b[from]), type = p.b[from].toLowerCase(), text = san(p, from, to, promo), st = this.statues.get(from);
    const res = applyMove(p, from, to, promo); this.lastMove = [from, to]; if (!bg && !G.flags.blind) { this.trailT = 2.2; this.line(10, from, to, side === 'b' ? 0xff4a1c : 0xf4e6c4, 3, .7); } const check = this.inCheck(side === 'w' ? 'b' : 'w'); if (side === 'b') this.checkRun = check ? (this.checkRun || 0) + 1 : 0; const victim = res.captured ? this.statues.get(res.capSq) : null;
    this.statues.delete(from); if (victim) this.statues.delete(res.capSq); if (st) { st.sq = to; this.statues.set(to, st); }
    const mv = { san: text + (check ? '+' : ''), color: side, side, piece: type, from, to, capture: !!res.captured, takes: !!res.captured, captured: res.captured?.toLowerCase(), check, bg, no: p.full }; this.moves.push(mv);
    if (G.flags.blind) G.audio?.callMove?.({ side, piece: type, to: sqName(to), takes: !!res.captured, check });
    if (st) await this.travel(st, to, type, victim, bg);
    if (res.castle) { const r = this.statues.get(res.castle.from); if (r) { this.statues.delete(res.castle.from); r.sq = res.castle.to; this.statues.set(res.castle.to, r); await this.travel(r, res.castle.to, 'n', null, bg); } }
    if (promo || (type === 'p' && (rankOf(to) === 7 || rankOf(to) === 0))) { const n = this.statues.get(to); if (n) { this.drop(n); const m = this.makeStatue(p.b[to], to); this.statues.set(to, m); this.puff(m.x, m.z, 24, 10); } }
    emit('chessmove', mv);
  }
  // heavy pieces: lean back, rush, stop hard
  async travel(s, to, type, victim, bg, { stop = 1, dur } = {}) {
    const x0 = s.x, z0 = s.z, x1 = lerp(x0, sqX(to), stop), z1 = lerp(z0, sqZ(to), stop), d = Math.hypot(x1 - x0, z1 - z0) || 1, leap = type === 'n'; const a = Math.atan2(x1 - x0, z1 - z0); s.leanA = a; s.busy = true;
    const D = dur || clamp(.34 + d / 320, .42, .95) * (bg ? 1.5 : 1); G.audio?.play(leap ? 'gallop' : 'piece-slide', { x: x1, z: z1, vol: bg ? .8 : .7, rate: s.type === 'p' ? 1.2 : s.type === 'k' ? .8 : 1 });
    let hit = false; const crash = () => { if (hit) return; hit = true; if (victim) this.shatter(victim, a); };
    await this.tw.run(D, (k, raw) => {
      s.x = lerp(x0, x1, k); s.z = lerp(z0, z1, k); s.y = leap ? Math.sin(Math.PI * k) * (20 + d * .16) : 0; s.lean = leap ? (raw < .5 ? -.22 : .2) * Math.sin(raw * Math.PI) : raw < .2 ? -.14 * raw / .2 : lerp(-.14, .17, clamp((raw - .2) / .6));
      if (!leap && Math.random() < .5) this.puff(s.x, s.z, 1, 5); if (raw > (leap ? .93 : .8)) crash();
    }, k => leap ? smooth(k) : k < .5 ? 4 * k * k * k * .9 : lerp(.45, 1, easeOut((k - .5) * 2, 2.2)));
    crash(); s.x = x1; s.z = z1; s.y = 0; s.busy = false; if (stop === 1) this.thud(s, leap || victim ? 1 : .55); this.tw.run(.5, (k, r) => { s.lean = .16 * Math.cos(r * 11) * (1 - r) * (1 - r); }, x => x);
    if (bg && G.state === 'fight') { const dx = s.x - sqX(this.playerSq), dz = s.z - sqZ(this.playerSq), near = clamp(1.6 - Math.hypot(dx, dz) / 90, .1, 1); G.gfx?.shake?.(.16 * near); emit('giantstep', { x: s.x, z: s.z, near, type: s.type, color: s.color }); }
  }
  shatter(s, a = 0) {
    this.drop(s); const n = s.type === 'p' ? 22 : 34; this.chunks.visible = true; const cw = new THREE.Color(s.color === 'w' ? 0xd9cbb0 : 0x16151a);
    for (let i = 0; i < n; i++) { const c = this.cd[this.chunkI], h = rnd(s.h), rr = (1 - h / s.h * .6) * 6; const an = rnd(Math.PI * 2); c.p.set(s.x + Math.cos(an) * rr, h + 1, s.z + Math.sin(an) * rr); const sp = rnd(14, 46); c.v.set(Math.sin(a) * sp + Math.cos(an) * 14, rnd(4, 34), Math.cos(a) * sp + Math.sin(an) * 14); c.w.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); c.s = rnd(.8, 2.8) * (s.type === 'p' ? .8 : 1.1); c.life = rnd(2.2, 4); this.chunks.setColorAt(this.chunkI, cw); this.chunkI = (this.chunkI + 1) % this.chunkN; }
    this.chunks.instanceColor.needsUpdate = true; this.puff(s.x, s.z, 18, 11); G.audio?.play('shatter', { x: s.x, z: s.z, vol: .9 }); G.gfx?.shake?.(G.state === 'fight' ? .12 : .3);
  }
  puff(x, z, n, size = 8) { for (let i = 0; i < n; i++) { const j = this.dustI, d = this.dd[j]; this.dustI = (j + 1) % this.dustN; const a = rnd(Math.PI * 2), r = rnd(4, 9); this.dp[j * 3] = x + Math.cos(a) * r; this.dp[j * 3 + 1] = rnd(.5, 3); this.dp[j * 3 + 2] = z + Math.sin(a) * r; d.v = [Math.cos(a) * rnd(5, 15), rnd(1, 6), Math.sin(a) * rnd(5, 15)]; d.max = d.life = rnd(.8, 1.9); d.s = size * rnd(.7, 1.5); } }

  // ------------------------------------------------------------ your move
  setHover(sq) { if (sq === this.hover) return; this.hover = sq; const t = this.targets.get(sq); if (t) { G.audio?.play('ui-hover', { vol: .35 }); if (G.powers?.buzzes?.() && sq === this.strong) { emit('buzz', { sq }); G.audio?.play('buzz', { vol: .8 }); G.input?.rumble?.(.7, 260); } } this.drawLines(); this.pushInfo(); }
  async play(sq) { const tk = this.token; try { return await this._play(sq); } catch (e) { console.error('move', e); await this.wait(.3); if (tk === this.token && G.state === 'board') this.whiteTurn(); } }
  async _play(sq) {
    let t = this.targets.get(sq); if (!t || this.phase !== 'choose') return; const tk = this.token;
    if (t.kind === 'blind') { t = this.feel(sq); if (!t) { this.phase = 'moving'; this.targets.clear(); this.clearLines(); emit('illegal', { sq }); G.audio?.play('ui-back'); G.audio?.play('bell-low', { vol: .5 }); G.gfx?.shake?.(.25); await this.wait(1.2); if (tk === this.token) this.blackTurn(); return; } }
    this.phase = 'moving'; this.impatience = 0; const from = this.playerSq, st = this.statues.get(from), p = this.pos; if (t.power) G.powers?.used?.(t.power);
    const text = san(p, from, t.to), b = p.b; this.plan = null; this.clearLines();
    if (t.kind === 'fight') {
      const cap = t.ep !== undefined ? t.ep : t.to, es = this.statues.get(cap), enemy = t.enemy; const allies = t.support, foes = t.danger.filter(d => d.sq !== cap);
      this.statues.delete(from); this.statues.delete(cap); const full = p.full; applyMove(p, from, t.to); b[cap] = cap === t.to ? b[cap] : null; b[t.to] = this.playerType.toUpperCase(); p.full = full; this.playerSq = t.to; this.lastMove = [from, t.to]; this.targets.clear();
      this.pair = { hero: st, enemy: es, sq: t.to }; st.sq = t.to; if (es) es.sq = t.to; this.moves.push({ san: text, color: 'w', side: 'w', piece: this.playerType, from, to: t.to, player: true, capture: true, no: p.full });
      if (enemy === 'k') this.kingGhost = { me: t.to, p: from, k: t.to, ch: this.playerType.toUpperCase() };
      emit('contact', { by: 'player', sq: t.to, from, enemy, player: this.playerType, allies, foes, king: enemy === 'k', ep: t.ep !== undefined, castled: this.pos.b[62] === 'k' || this.pos.b[58] === 'k' }); return;
    }
    if (t.kind === 'swap') {
      const o = this.statues.get(t.to), oc = b[t.to]; this.statues.set(from, o); this.statues.set(t.to, st); if (o) o.sq = from; st.sq = t.to; b[t.to] = this.playerType.toUpperCase(); b[from] = oc; p.ep = -1; p.half++; p.turn = 'b'; this.playerSq = t.to; this.lastMove = [from, t.to]; this.targets.clear(); this.pushInfo();
      const mv = { san: 'O-O', color: 'w', side: 'w', piece: this.playerType, from, to: t.to, player: true, castle: true, no: p.full }; this.moves.push(mv); await Promise.all([this.travel(st, t.to, this.playerType, null, false), o && this.travel(o, from, 'n', null, false)]); if (tk !== this.token) return; emit('chessmove', mv); if (this.freeMoves > 0) { this.freeMoves--; return this.whiteTurn(); } return this.blackTurn();
    }
    this.statues.delete(from); st.sq = t.to; this.statues.set(t.to, st); applyMove(p, from, t.to); b[t.to] = this.playerType.toUpperCase(); this.playerSq = t.to; this.lastMove = [from, t.to]; this.targets.clear(); this.pushInfo();
    const check = this.inCheck('b'), mv = { san: text + (t.promo ? '=Q' : '') + (check ? '+' : ''), color: 'w', side: 'w', piece: this.playerType, from, to: t.to, player: true, check, no: p.full }; this.moves.push(mv);
    if (G.flags.blind) G.audio?.callMove?.({ side: 'w', piece: this.playerType, to: sqName(t.to), check });
    await this.travel(st, t.to, t.over !== undefined ? 'n' : this.playerType, null, false); if (tk !== this.token) return; emit('chessmove', mv);
    if (t.promo) { emit('promote', { sq: t.to }); this.phase = 'promote'; return; }
    if (this.freeMoves > 0) { this.freeMoves--; return this.whiteTurn(); }
    this.blackTurn();
  }
  enemyAttack(mv) {
    const p = this.pos, sq = this.playerSq, ch = p.b[mv.from], enemy = ch.toLowerCase(), text = san(p, mv.from, sq, mv.promo), b = p.b;
    const foes = attackersOf(b, sq, 'b').filter(s => s !== mv.from).map(s => ({ type: b[s].toLowerCase(), sq: s })), allies = attackersOf(b, sq, 'w').map(s => ({ type: b[s].toLowerCase(), sq: s }));
    const es = this.statues.get(mv.from), hs = this.statues.get(sq), hero = this.playerType.toUpperCase(); this.statues.delete(mv.from); this.statues.delete(sq); applyMove(p, mv.from, sq, mv.promo); b[sq] = hero; this.lastMove = [mv.from, sq];
    this.pair = { hero: hs, enemy: es, sq }; if (es) es.sq = sq; this.phase = 'contact'; this.moves.push({ san: text, color: 'b', side: 'b', piece: enemy, from: mv.from, to: sq, capture: true, no: p.full });
    // the sacrifice: does this piece stand in the way of the queen?
    const q = b.indexOf('q'); let sac = false; if (enemy === 'r' && q >= 0) { const before = b.slice(); before[mv.from] = 'r'; before[sq] = null; sac = !covers(before, q).includes(sq) && covers(b, q).includes(sq); if (sac) this.vendetta = true; }
    if (enemy === 'k') this.kingGhost = { me: sq, p: sq, k: mv.from, ch: hero };
    emit('contact', { by: 'enemy', sq, from: mv.from, enemy, player: this.playerType, allies, foes, king: enemy === 'k', sac });
  }
  // after a fight. win: you stay (as what you were, or as what you beat). lost as a piece: you are a pawn again
  async resolve({ win, become }) {
    const p = this.pos, b = p.b, { hero, enemy, sq } = this.pair || {}; this.pair = null; this.phase = 'resolve';
    if (win) {
      if (enemy && !enemy.dead) this.drop(enemy); let h = hero; if (become && become !== this.playerType) { this.playerType = become; if (hero) this.drop(hero); h = this.makeStatue(become.toUpperCase(), sq); this.puff(h.x, h.z, 16, 9); }
      b[sq] = this.playerType.toUpperCase(); if (h) { h.sc = 1; h.x = sqX(sq); h.z = sqZ(sq); h.y = 0; h.obj.visible = true; h.sq = sq; this.statues.set(sq, h); }
      if (G.powers?.extraMoveAfterWin?.()) this.freeMoves = 1; this.pings = G.flags.blind ? this.pings + 1 : 0;
    } else {
      this.kingGhost = null; const ch = enemy ? enemy.type : 'p'; if (hero && !hero.dead) this.shatter(hero); b[sq] = ch; if (enemy) { enemy.sc = 1; enemy.x = sqX(sq); enemy.z = sqZ(sq); enemy.y = 0; enemy.obj.visible = true; this.statues.set(sq, enemy); }
      this.playerType = 'p'; let best = -1, bs = -1e9; for (let s = 8; s < 56; s++) if (b[s] === 'P') { const v = -attackersOf(b, s, 'b').length * 6 - Math.abs(fileOf(s) - fileOf(sq)) - Math.abs(rankOf(s) - 3) + (b[s + 8] ? -2 : 2); if (v > bs) { bs = v; best = s; } }
      if (best < 0) for (const f of [fileOf(sq), 3, 4, 2, 5, 1, 6, 0, 7]) if (!b[8 + f]) { best = 8 + f; b[best] = 'P'; const s = this.makeStatue('P', best); this.statues.set(best, s); break; }
      this.playerSq = best; emit('reborn', { sq: best });
    }
    this.lastMove = null; this.clearLines(); this.pushInfo();
  }
  promotePlayer() { const sq = this.playerSq, o = this.statues.get(sq); if (o) this.drop(o); this.playerType = 'q'; this.pos.b[sq] = 'Q'; const s = this.makeStatue('Q', sq); this.statues.set(sq, s); this.puff(s.x, s.z, 40, 14); return s; }
  async resume() { const tk = this.token; if (this.pos.turn === 'b') { this.phase = 'black'; await this.engineMove('b', { bg: true }); if (tk !== this.token) return; } this.whiteTurn(); }

  // both armies go on while you fight
  background(onoff) { if (!onoff) { this.bg = null; return; } this.bg = { t: 3.6, busy: false }; }
  async bgStep() { this.bg.busy = true; const me = this.bg; const side = this.pos.turn; await this.engineMove(side, { bg: true }); const sq = this.playerSq, L = c => attackersOf(this.pos.b, sq, c).map(q => ({ type: this.pos.b[q].toLowerCase(), sq: q })); if (this.bg === me) G.fight?.setSupport?.({ hero: L('w'), enemy: L('b') }); me.busy = false; me.t = rnd(4.2, 5.4) * (this.pos.turn === 'b' ? G.powers?.stats?.blackClock || 1 : 1); }
  async settle() { while (this.bg?.busy) await this.wait(.05); }

  // ------------------------------------------------------------ lines and squares
  clearLines() { this.lines.forEach((l, i) => { if (i !== 10 || !(this.trailT > 0)) l.want = 0; }); }
  line(i, a, b, color, w = 3.2, y = 1.2) { const l = this.lines[i]; if (!l) return; let x0 = sqX(a), z0 = sqZ(a); const x1 = sqX(b), z1 = sqZ(b), D = Math.hypot(x1 - x0, z1 - z0) || 1; x0 += (x1 - x0) / D * 8; z0 += (z1 - z0) / D * 8; const d = D - 8; l.position.set(x0, y, z0); l.rotation.y = -Math.atan2(z1 - z0, x1 - x0); l.scale.set(d, 1, w); l.material.uniforms.c.value.set(color).multiplyScalar(1.6); l.material.uniforms.len.value = d; l.want = 1; l.visible = true; }
  drawLines() {
    this.clearLines(); const t = this.targets.get(this.hover); let i = 1; if (this.plan) this.line(11, this.plan.from, this.plan.to, this.vendetta ? 0xff2a08 : 0x9a6bff, this.vendetta ? 6 : 4, 1.6);
    if (!t) return; this.line(0, this.playerSq, t.to, t.kind === 'fight' ? 0xff5a26 : 0xffc774, 4.5, 1.5); if (G.flags.blind) return; for (const d of t.danger) if (d.sq !== t.to && i < 7) this.line(i++, d.sq, t.to, 0xff3a12, 3.4, 1.1); i = 7; for (const d of t.support) if (d.sq !== this.playerSq && i < 10) this.line(i++, d.sq, t.to, 0xf4e6c4, 2.4, .9);
  }
  async showBlackPlan() { this.plan = null; if (this.vendetta) { const q = this.pos.b.indexOf('q'); if (q >= 0 && covers(this.pos.b, q).includes(this.playerSq)) { this.plan = { from: q, to: this.playerSq }; emit('queenline', this.plan); this.drawLines(); return; } } if (!G.powers?.showsBlackPlan?.()) return; const tk = this.token; const p = { ...this.pos, b: this.pos.b.slice(), turn: 'b', ep: -1 }; const m = await ai.best(toFen(p), { side: 'b', player: this.playerSq, lock: [], ms: 250, level: this.level }).catch(() => null); if (m && tk === this.token && this.phase === 'choose') { this.plan = m; this.drawLines(); } }
  pushInfo() { const t = this.targets.get(this.hover); this.info = { phase: this.phase, turn: this.pos.turn, level: this.level, player: { type: this.playerType, sq: this.playerSq }, targets: this.targets, hover: t || null, check: this.inCheck('w'), givesCheck: this.playerSq >= 0 && this.pos.b.includes('k') && this.pos.b[this.playerSq] ? covers(this.pos.b, this.playerSq).includes(this.pos.b.indexOf('k')) : false, moves: this.moves, under: this.playerSq >= 0 ? attackersOf(this.pos.b, this.playerSq, 'b').map(s => ({ type: this.pos.b[s].toLowerCase(), sq: s })) : [], pings: this.pings }; emit('boardinfo', this.info); }
  pointer(mx, my) {      // screen px -> nearest target
    const v = this._v || (this._v = new THREE.Vector3()); let best = -1, bd = 1e9; const W = innerWidth, H = innerHeight;
    for (const t of this.targets.values()) for (const h of t.enemy ? [0, (this.statues.get(t.to)?.h || 24) * .5] : [0]) { v.set(sqX(t.to), h, sqZ(t.to)).project(G.camera); const d = Math.hypot((v.x * .5 + .5) * W - mx, (-v.y * .5 + .5) * H - my); if (d < bd) { bd = d; best = t.to; } }
    return bd < W * .042 ? best : -1;
  }
  pieceAt(mx, my) { const v = this._v || (this._v = new THREE.Vector3()); let best = null, bd = 1e9; const W = innerWidth, H = innerHeight; for (const s of this.statues.values()) { for (const h of [.15, .5, .85]) { v.set(s.x, s.h * h, s.z).project(G.camera); const d = Math.hypot((v.x * .5 + .5) * W - mx, (-v.y * .5 + .5) * H - my); if (d < bd) { bd = d; best = s; } } } return bd < W * .021 ? best : null; }
  dir(dx, dz) { const s = this.hover >= 0 ? this.hover : this.playerSq, sx = sqX(s), sz = sqZ(s); let best = -1, bs = 1e9; for (const t of this.targets.values()) { if (t.to === this.hover) continue; const x = sqX(t.to) - sx, z = sqZ(t.to) - sz, d = Math.hypot(x, z) || 1, c = (x * dx + z * dz) / d; if (c < .35) continue; const v = d * (1 + (1 - c) * 3); if (v < bs) { bs = v; best = t.to; } } if (best < 0 && this.hover < 0) best = this.targets.keys().next().value ?? -1; if (best >= 0) this.setHover(best); }

  update(dt) {
    this.tw.update(dt); const t = G.time, sel = G.state === 'board' && this.phase === 'choose', b = this.pos.b, A = this.gA, B = this.gB; A.fill(0); B.fill(0);
    if (G.state === 'board' && !G.flags.blind) for (let s = 0; s < 64; s++) if (b[s] && col(b[s]) === 'b') for (const c of covers(b, s)) A[c * 4] = Math.min(1, A[c * 4] + (A[c * 4] ? .3 : .62));
    if (G.state === 'board') {
      if (sel) for (const g of this.targets.values()) { A[g.to * 4 + (g.kind === 'fight' ? 2 : 1)] = g.kind === 'blind' ? .55 : 1; if (g.support.length && !G.flags.blind) B[g.to * 4 + 2] = 1; }
      if (sel && this.hover >= 0) A[this.hover * 4 + 3] = 1; if (this.playerSq >= 0) B[this.playerSq * 4] = 1; const kq = b.indexOf('k'); if (kq >= 0 && !G.flags.blind) A[kq * 4 + 2] = Math.max(A[kq * 4 + 2], .30 + .14 * Math.sin(t * 2)); if (this.lastMove) for (const s of this.lastMove) B[s * 4 + 1] = 1;
      if (sel && this.strong >= 0 && G.powers?.buzzes?.()) B[this.strong * 4 + 3] = 1;
    }
    const k = 1 - Math.exp(-9 * dt); for (let i = 0; i < 256; i++) { this.A[i] += (A[i] - this.A[i]) * k; this.B[i] += (B[i] - this.B[i]) * k; } this.tA.needsUpdate = this.tB.needsUpdate = true; this.ovMat.uniforms.t.value = t; const boost = G.flags.blind && !this.seeing ? 7 : 1; this.ovMat.uniforms.uB.value = boost; this.marker.material.color.setRGB(1.9 * boost, 1.02 * boost, .28 * boost);
    if (G.flags.blind && !this.seeing && G.state === 'board' && this.playerSq >= 0) { this.near = (this.near || 0) - dt; if (this.near <= 0) { this.near = 1.7; G.gfx?.ping?.(sqX(this.playerSq), sqZ(this.playerSq), { strength: .8, speed: 26, range: 38, trail: 12 }); } }
    this.ov.visible = G.state === 'board' || G.state === 'dive' || G.state === 'rise' || G.state === 'choice';
    if (this.trailT > 0 && (this.trailT -= dt) <= 0) this.lines[10].want = 0;
    for (const l of this.lines) { const u = l.material.uniforms; u.t.value = t; l.material.uniforms.dash.value = 0; u.a.value = damp(u.a.value, l.want && G.state === 'board' ? 1 : 0, 12, dt); if (u.a.value < .01 && !l.want) l.visible = false; }
    const all = this.pair ? [...this.statues.values(), this.pair.hero, this.pair.enemy] : this.statues.values();
    for (const s of all) { if (!s || s.dead) continue; const o = s.obj; o.position.set(s.x, s.y, s.z); o.scale.setScalar(Math.max(s.sc, .0001)); const ax = Math.cos(s.leanA), az = -Math.sin(s.leanA); o.rotation.set(0, s.rot, 0); if (s.lean) { o.quaternion.setFromAxisAngle(this._ax || (this._ax = new THREE.Vector3()), 0); this._ax.set(ax, 0, az); o.quaternion.setFromAxisAngle(this._ax, s.lean); } }
    const ps = this.statues.get(this.playerSq); this.marker.visible = !!ps && G.state === 'board' && !ps.busy && this.hover < 0 && this.phase === 'choose'; if (this.marker.visible) { this.marker.position.set(ps.x, ps.h + 8.5 + Math.sin(t * 2.4) * 1.1, ps.z); this.marker.rotation.y = t * 1.4; }
    // chunks
    if (this.chunks.visible) { let any = false; const m = this._m || (this._m = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), sc = this._s || (this._s = new THREE.Vector3()); for (let i = 0; i < this.chunkN; i++) { const c = this.cd[i]; if (c.life <= 0) continue; any = true; c.life -= dt; c.v.y -= 62 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.s * .5) { c.p.y = c.s * .5; if (c.v.y < -6) c.v.y *= -.32; else c.v.y = 0; c.v.x *= .8; c.v.z *= .8; c.w.multiplyScalar(.8); } c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; const z = c.s * clamp(c.life * 1.6); m.compose(c.p, q.setFromEuler(c.r), sc.set(z, z, z)); this.chunks.setMatrixAt(i, m); } this.chunks.instanceMatrix.needsUpdate = true; if (!any) this.chunks.visible = false; }
    // dust
    for (let i = 0; i < this.dustN; i++) { const d = this.dd[i]; if (d.life <= 0) { this.da[i * 2] = 0; continue; } d.life -= dt; const f = Math.exp(-2.2 * dt); d.v[0] *= f; d.v[2] *= f; this.dp[i * 3] += d.v[0] * dt; this.dp[i * 3 + 1] += d.v[1] * dt; this.dp[i * 3 + 2] += d.v[2] * dt; const u = d.life / d.max; this.da[i * 2] = clamp(u * 1.4) * clamp((1 - u) * 8); this.da[i * 2 + 1] = d.s * (1.7 - u); } this.dust.geometry.attributes.position.needsUpdate = this.dust.geometry.attributes.a.needsUpdate = true;
    if (this.bg && !this.bg.busy && (G.state === 'fight')) { this.bg.t -= dt; if (this.bg.t <= 0) this.bgStep(); }
  }
}
export const board = new Board(); G.board = board;
