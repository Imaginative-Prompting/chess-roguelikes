// PASSED PAWN - the bosses. Owner: session 5. The arena is a chessboard of its own and every attack is chess: files, ranks, diagonals,
// a king's one step, a knight's fork, check, castling, zugzwang. Runs inside js/fight/fight.js (S2): G.boss.setup(f, opts).
import * as THREE from 'three';
import { G, emit, clamp, lerp, damp, rnd, pick, TAU, angDiff, smooth, easeOut, easeIn, backOut } from './g.js';
import { Rig } from './fight/rig.js';

const N = 8, HALF = 15, T = HALF * 2 / N, EDGE = 11.6;   // bosses keep off the furniture along the walls
const EMBER = [1.0, .15, .055], CROWN = [1.0, .30, .05], GOLD = [1.0, .72, .28], VIOLET = [.78, .22, 1.0];   // danger is always red to orange; gold is only light, violet only zugzwang
const cx = i => -HALF + (i + .5) * T, ti = x => clamp(Math.floor((x + HALF) / T), 0, N - 1);
const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N, key = (i, j) => j * N + i;

// ---------- the floor that warns you: 64 squares in one draw call
// the boss's entrance and his fall: bars above and below, no interface, his name in large letters
const CINE = `#ui.cine #hud{opacity:0!important}#ui.cine #toasts,#ui.cine #pops{opacity:0}#cine{position:absolute;inset:0;pointer-events:none}#cine::before,#cine::after{content:'';position:absolute;left:0;right:0;height:9.5%;background:#060607;transform:scaleY(0);transition:transform .6s cubic-bezier(.2,.8,.2,1)}#cine::before{top:0;transform-origin:top}#cine::after{bottom:0;transform-origin:bottom}#ui.cine #cine::before,#ui.cine #cine::after{transform:none}
#cine .nm{position:absolute;left:6.2%;bottom:16.5%;opacity:0;transition:opacity .4s;font-family:Marcellus,serif;color:var(--ivory);font-size:calc(88*var(--u));letter-spacing:.03em;line-height:1;text-shadow:0 2px 26px rgba(0,0,0,.75)}#ui.cine #cine .nm{opacity:1;transition:opacity .9s .55s}#cine .nm i{display:block;height:1px;width:calc(460*var(--u));margin:calc(18*var(--u)) 0 calc(14*var(--u));background:linear-gradient(90deg,var(--gold),transparent);transform:scaleX(0);transform-origin:left;transition:transform 1.1s .7s cubic-bezier(.2,.8,.2,1)}#ui.cine #cine .nm i{transform:none}#cine .nm small{display:block;font:400 calc(28*var(--u))/1.2 'Alegreya Sans',sans-serif;letter-spacing:.01em;color:var(--ivory);opacity:.86}`;
const NAMES = { 'THE BARE KING': 'The Bare King', 'THE KING': 'The King', 'THE QUEEN': 'The Queen', 'KING AND QUEEN': 'King and Queen' };
class Tiles {
  constructor(parent) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const pos = new Float32Array(N * N * 2); this.a = new Float32Array(N * N * 4); this.c = new Float32Array(N * N * 3);   // a = fill 0..1, alpha, flash, kind
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { pos[key(i, j) * 2] = cx(i); pos[key(i, j) * 2 + 1] = cx(j); }
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(pos, 2)); this.at = new THREE.InstancedBufferAttribute(this.a, 4); this.ct = new THREE.InstancedBufferAttribute(this.c, 3); this.at.setUsage(THREE.DynamicDrawUsage); this.ct.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.at); g.setAttribute('iC', this.ct); g.instanceCount = N * N;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uT: { value: 0 } },
      vertexShader: `attribute vec2 iP; attribute vec4 iA; attribute vec3 iC; varying vec2 vU; varying vec4 vA; varying vec3 vC; void main(){ vU=uv*2.-1.; vA=iA; vC=iC; vec3 p=position*${(T * .97).toFixed(3)}; p.xz+=iP; p.y+=.045; if(iA.y<.004) p.y=-90.; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uT; varying vec2 vU; varying vec4 vA; varying vec3 vC;
        float box(vec2 p,float b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
        void main(){ float d=box(vU,.97,.1); float w=fwidth(d); float in_=1.-smoothstep(-w,w,d); float line=1.-smoothstep(.035,.035+w*1.5,abs(d+.05));
          float f=box(vU,max(.001,vA.x*.97),.1*vA.x); float fill=1.-smoothstep(-w,w*1.5,f); float edge=exp(-abs(f)*22.)*step(.03,vA.x);
          float hat=smoothstep(.40,.5,abs(fract((vU.x-vU.y)*1.6+uT*.55)-.5))*.12; float cor=smoothstep(.62,.9,max(abs(vU.x),abs(vU.y)))*.35;
          float a=in_*(.40+cor*.4+hat)+fill*.30+line*.9+edge*.55*in_; vec3 c=mix(vC*(.22+hat*2.),vC*1.45,fill*.9); c=mix(c,vC*2.7+.10,clamp(line+edge*.7,0.,1.)); float r=length(vU), an=atan(vU.y,vU.x); float ck=1.-smoothstep(0.,.07+.09*r,abs(sin(an*3.5+sin(r*8.+vC.y*20.)*1.1))*r*.8); ck*=smoothstep(.05,.2,r+vA.z*.5); vec3 hot=vC*(1.1+1.5*(1.-r*.6))+vec3(1.5,1.15,.8)*ck; c=mix(c,hot,vA.z); a=mix(a,in_*(.42+.55*ck+.25*(1.-r)),min(1.,vA.z*1.1));
          gl_FragColor=vec4(c,clamp(a,0.,1.)*vA.y);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 3; parent.add(this.m); this.live = new Map();
  }
  // warn a square: after `delay` it goes off. Later warnings of the same square wait their turn.
  set(i, j, delay, col, tag, pre = 0) { if (!inside(i, j)) return; const k = key(i, j), o = { t: -pre, d: delay, col, tag, done: 0 }; if (!this.live.has(k)) this.live.set(k, []); this.live.get(k).push(o); return o; }
  soon(i, j) { let s = 99; const l = this.live.get(key(i, j)); if (l) for (const o of l) if (o.t < o.d) s = Math.min(s, o.d - o.t); return s; }
  update(dt) {
    this.m.material.uniforms.uT.value += dt; let any = false;
    for (const [k, l] of this.live) {
      let a = 0, fill = 0, fl = 0, col = null;
      for (let n = l.length - 1; n >= 0; n--) { const o = l[n]; o.t += dt; if (o.t < 0) continue;
        if (o.t < o.d) { const u = o.t / o.d; if (u >= fill) { fill = u; col = col || o.col; if (u > fill) col = o.col; } a = Math.max(a, Math.min(1, o.t * 9)); }
        else { const u = (o.t - o.d) / .34; if (u >= 1) { l.splice(n, 1); continue; } fl = Math.max(fl, 1 - u); a = Math.max(a, (1 - u) * 1.1); fill = 1; col = o.col; } }
      const p = k * 4; this.a[p] = fill; this.a[p + 1] = a; this.a[p + 2] = fl * fl; col = col || EMBER; this.c[k * 3] = col[0]; this.c[k * 3 + 1] = col[1]; this.c[k * 3 + 2] = col[2]; any = true; if (!l.length) { this.a[p + 1] = 0; this.live.delete(k); }
    }
    if (any) { this.at.needsUpdate = true; this.ct.needsUpdate = true; }
  }
  clear() { this.live.clear(); this.a.fill(0); this.at.needsUpdate = true; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); }
}

// ---------- chess geometry
const ray = (i, j, di, dj) => { const r = []; for (let a = i + di, b = j + dj; inside(a, b); a += di, b += dj) r.push([a, b]); return r; };
const file = i => Array.from({ length: N }, (_, j) => [i, j]), rank = j => Array.from({ length: N }, (_, i) => [i, j]);
const lineThrough = (i, j, di, dj) => [...ray(i, j, -di, -dj).reverse(), [i, j], ...ray(i, j, di, dj)];
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

const idle = function* () { for (;;) yield; };
function* wait(s) { while (s > 0) s -= yield; }
function* until(fn, max = 9) { while (!fn() && max > 0) max -= yield; }
function* all(...gs) { const l = gs.map(g => ({ g, d: false })); let dt = 0; for (;;) { let left = 0; for (const o of l) if (!o.d) { if (o.g.next(dt).done) o.d = true; else left++; } if (!left) return; dt = yield; } }

class Boss {
  constructor(f, opts) {
    this.f = f; this.level = clamp(opts.level || G.run?.level || 1, 1, 3); this.t = 0; this.tasks = []; this.acts = []; this.dead = false; this.adds = []; this.over = false; this.freed = [];
    this.hard = [0, .74, .92, 1][this.level]; f.half = HALF; this.root = f.group || f.root || f.scene; this.tiles = new Tiles(this.root);
    this.hud = { name: '', sub: '', hp: 1, max: 1, phase: 1, phases: 1 }; this.view = { pitch: .84, dist: 25, fov: 38, w: .4, lift: 0, ox: 0, oz: 0 }; this.v = { ...this.view }; this.shot = null; this.shotK = 0; this.adj = 0;
    const hud0 = f._hud; f._hud = () => { hud0.call(f); this.hud.title = this.hud.sub; f.hud.boss = this.dead ? null : this.hud; }; f._cam = (dt, snap) => this.cam(dt, snap); f.cameraGoal = () => this.goal(); this.hx = f.hero.x; this.hz = f.hero.z; f.o.noEnemySupport = true; const ss0 = f.setSupport; f.setSupport = s => { s = { ...s, enemy: [] }; if (this.cineOn) this.late = s; else ss0.call(f, s); };
    this.main = this.run(this['level' + this.level]());
  }
  get H() { return this.f.hero || this.f.player; }
  run(gen) { const o = { gen, dt: 0 }; this.tasks.push(o); o.r = gen.next(0); return o; }
  stop(o) { const i = this.tasks.indexOf(o); if (i >= 0) this.tasks.splice(i, 1); }
  update(dt) {
    if (this.dead || !(dt >= 0)) return; if (this.f.over) { if (!this.gone) { this.gone = true; this.tiles.clear(); this.tasks.length = 0; } this.tiles.update(dt); return; } this.t += dt; if (this.f.support?.enemy?.length) this.f.support.enemy.length = 0; const H = this.H; if (H) { this.hx = H.x; this.hz = H.z; this.hsp = Math.hypot(H.vx || 0, H.vz || 0); }
    for (const o of [...this.tasks]) { let r; try { r = o.gen.next(dt); } catch (e) { console.error('boss', e); r = { done: true }; } if (r.done) this.stop(o); }
    this.tiles.update(dt); for (const a of this.acts) a.update?.(dt);
  }
  dispose() { if (this.dead) return; this.dead = true; this.cine(false); this.tiles.dispose(); for (const a of this.acts) a.dispose?.();  if (boss.cur === this) boss.cur = null; }

  // ---------- small words
  say(id, o) { G.audio?.say?.(id, o); }
  sfx(n, x, z, o = {}) { G.audio?.play?.(n, x === undefined ? o : { x: x + this.f.org.x, z: z + this.f.org.z, ...o }); }
  originX() { return this.f.org.x; }
  originZ() { return this.f.org.z; }
  shake(a) { this.f.shake?.(a); }
  burst(x, y, z, o) { if (Array.isArray(o.color)) o.color = o.color.c || (o.color.c = new THREE.Color(...o.color)); this.f.burst(x, y, z, o); }
  // hurts the hero if she isn't dashing: S2's strike decides that
  hit(dmg, o = {}) { const H = this.H, a = o.ox === undefined ? rnd(0, TAU) : Math.atan2(H.x - o.ox, H.z - o.oz); return this.f.hurtHero(dmg * this.hard, { kx: Math.sin(a), kz: Math.cos(a), knock: o.knock ?? 6, from: o.from && o.from.rig ? o.from : this.cur }); }

  // squares go off after `delay`; ripple = seconds from one square to the next
  *strikeTiles(list, { delay = .8, dmg = 16, col = EMBER, ripple = 0, sfx = null, from = null, knock = 7, burst = true, quiet = false } = {}) {
    list = list.filter(([i, j]) => inside(i, j)); if (!list.length) return; delay *= this.f.stats?.windup || 1; if (!quiet) this.sfx('telegraph', cx(list[0][0]), cx(list[0][1]));
    list.forEach(([i, j], n) => this.tiles.set(i, j, delay, col, from, n * ripple)); let t = 0, n = 0, hitDone = false; const end = delay + ripple * (list.length - 1);
    while (t < end + .06) {
      t += yield; let heard = false;
      while (n < list.length && t >= delay + n * ripple) { const [i, j] = list[n++], x = cx(i), z = cx(j); if (burst) this.burst(x, .2, z, { n: ripple ? 7 : 4, color: col, speed: 6 }); if (!hitDone && ti(this.hx) === i && ti(this.hz) === j && Math.abs(this.hx) <= HALF && Math.abs(this.hz) <= HALF) { hitDone = true; this.hit(dmg, { from, knock }); } if (sfx && !heard) { heard = true; this.sfx(sfx, x, z); } }
    }
    return hitDone;
  }
  // a ring that runs over the floor: dash through it
  *wave(x, z, { speed = 13, dmg = 14, max = 30, width = 1.1, from = null } = {}) { let r = 1.2, done = false; this.f.shock?.(x, z, { r: max * .75, color: 0xff5a22 }); while (r < max) { const dt = yield; r += speed * dt; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.hypot(cx(i) - x, cx(j) - z); if (d <= r + .4 && d > r - speed * dt + .4) this.tiles.set(i, j, .02, EMBER, from); } if (!done && Math.abs(Math.hypot(this.hx - x, this.hz - z) - r) < width * .5 + .35) { done = true; this.hit(dmg, { from, knock: 5 }); } } }

  // ---------- actors: king or queen at a size you can fight
  actor(type, { hp, scale, radius, name, title, x = 0, z = -9 }) {
    const f = this.f; const e = f.spawn({ type, color: 'b', hp, radius, scale, x, z, name, boss: true, main: true, mass: 9, poise: 1e9, brain: idle, powers: [], data: { armored: true, isBoss: true, onHurt: (f2, t, d) => { if (t.gate && t.hp - d < t.gate) { t.gateHit = true; return Math.max(1, t.hp - t.gate); } }, onDeath: () => { e.fallen = true; e.inv = 1e9; return true; } } }); e.ang = 0; e.guard = null; f.main = this.cur = e; return e;
  }
  face(e, dt, k = 9) { const a = Math.atan2(this.hx - e.x, this.hz - e.z); e.ang += angDiff(e.ang, a) * (1 - Math.exp(-k * dt)); }
  play(e, c, d, hold) { e.rig?.play(c, d, hold); }
  open(e, s) { e.open = s; }
  cine(on, name = '', sub = '') {
    this.cineOn = !!on; if (!on && this.late && !this.over && !this.dead) { const s = this.late; this.late = null; this.f.setSupport(s); }
    const r = typeof document === 'undefined' ? null : document.getElementById?.('ui'); if (!r?.classList) return; let c = document.getElementById('cine');
    if (!c) { if (!on) return; const st = document.createElement('style'); st.textContent = CINE; document.head.append(st); c = document.createElement('div'); c.id = 'cine'; c.innerHTML = '<div class="nm"><span></span><i></i><small></small></div>'; r.prepend(c); }
    if (on) { c.querySelector('.nm').style.display = name ? '' : 'none'; c.querySelector('span').textContent = name; c.querySelector('small').textContent = sub; void c.offsetWidth; } r.classList.toggle('cine', !!on);
  }
  worn(pawn, piece, queen) { const t = this.f.hero.type; return t === 'q' ? queen : t && t !== 'p' ? piece : pawn; }          // what they say depends on whose body you come in
  *turn(e, s, k = 8) { while (s > 0) { const dt = yield; s -= dt; this.face(e, dt, k); } }
  *glide(e, x, z, s, { ease = smooth, face = true, hop = 0 } = {}) { const x0 = e.x, z0 = e.z; let t = 0; x = clamp(x, -EDGE, EDGE); z = clamp(z, -EDGE, EDGE); while (t < s) { const dt = yield; t += dt; const u = ease(clamp(t / s)), nx = lerp(x0, x, u), nz = lerp(z0, z, u); if (dt > 0) { const lim = 90; e.vx = clamp((nx - e.x) / dt, -lim, lim); e.vz = clamp((nz - e.z) / dt, -lim, lim); } e.y = Math.sin(clamp(t / s) * Math.PI) * hop; if (face) this.face(e, dt); } e.vx = e.vz = 0; e.y = 0; }
  *cone(e, r, arc, delay, dmg, { clip = 'sweepL', wind = 'windup', dash = 0, sfx = 'swing-heavy', knock = 9, track = .55 } = {}) {
    this.play(e, wind, delay, true); const tr = delay * track; yield* this.turn(e, tr, 12); const a = e.ang, tg = this.f.telegraph({ shape: 'cone', x: e.x, z: e.z, angle: a, r, arc, time: delay - tr, from: e }); yield* wait(tg.dur); tg.flash?.();
    this.play(e, clip, .42); this.sfx(sfx, e.x, e.z); this.f.fx.slash?.(e.x, e.z, a, { r, arc, color: 0xff6a30, dir: clip === 'sweepR' ? -1 : 1 }); this.f.strike({ shape: 'cone', x: e.x, z: e.z, angle: a, r, arc, dmg: dmg * this.hard, knock, from: e }); if (dash) yield* this.glide(e, e.x + Math.sin(a) * dash, e.z + Math.cos(a) * dash, .18, { ease: easeOut, face: false }); yield* wait(.16);
  }
  // the entrance. Whoever has seen it once may cut it short with a blow or a dash
  *intro(gen) { const k = 'pp-seen' + this.level; let seen = false, t = 0; try { seen = !!localStorage.getItem(k); localStorage.setItem(k, '1'); } catch { } const c = this.f.ctl, me = this; this.cine(true, NAMES[this.hud.name] || this.hud.name, this.hud.sub); yield* this.cut(gen, () => { t += me.f.dt || 0; return seen && !me.f.auto && t > .9 && (c.attackP || c.dashP); }); this.cine(false); this.unlook(); }
  // plays a script until it's over or until cond() says stop: then at once, wherever it is
  *cut(gen, cond) { let dt = 0; for (;;) { if (cond()) { gen.return(); return true; } const r = gen.next(dt); if (r.done) return false; dt = yield; } }
  *phase(e, gate, gen) { e.gate = gate; e.gateHit = false; yield* this.cut(gen, () => e.gateHit || !this.alive(e)); e.gate = 0; this.hush(e); }
  // nothing that was announced goes off any more
  hush(e) { this.tasks = this.tasks.filter(o => o === this.main); this.tiles.clear(); for (const g of this.stormG || []) g.visible = false; if (this.zz) { this.zz = false; G.gfx?.aberration?.(0); G.audio?.muffle?.(false, .2); } if (this.rookM) this.rookM.visible = false; for (const w of this.f.warn || []) if (!w.dead && w.enemy) w.cancel?.(); for (const q of this.f.shots) if (!q.hero) q.life = 0; if (e) { e.vx = e.vz = 0; e.y = 0; e.open = 0; } }
  alive(e) { return !e.fallen && !e.dead && e.hp > 0; }
  *phaseBreak(e, line) { e.inv = 1e9; this.hush(e); this.f.slowmo?.(.25, .5); this.sfx('gong', e.x, e.z); this.shake(.7); this.f.shock?.(e.x, e.z, { r: 14, color: 0xffb060 }); this.play(e, 'cast', 1.5); if (line) this.say(line, { force: true }); this.knockHero(e.x, e.z, 13); yield* wait(.7); this.f.heal?.(25); this.sfx('heal'); yield* wait(1); e.inv = 0; }
  knockHero(x, z, v) { const H = this.H, d = Math.hypot(H.x - x, H.z - z) || 1; H.kx += (H.x - x) / d * v; H.kz += (H.z - z) / d * v; }

  // ---------- the camera: further back than in a small fight, and it can look up at a giant
  goal() { const v = this.v, c = this.f.cam || { x: 0, z: 0 }, o = this.f.org, lx = o.x + c.x + v.ox, lz = o.z + c.z + v.oz, ly = o.y + .8 + v.lift; return { pos: { x: lx, y: ly + Math.sin(v.pitch) * v.dist, z: lz + Math.cos(v.pitch) * v.dist }, look: { x: lx, y: ly, z: lz }, fov: v.fov }; }
  cam(dt, snap) {
    const f = this.f, c = f.cam, h = f.hero, e = this.cur || h, w = this.view.w; for (const k in this.view) this.v[k] = snap ? this.view[k] : damp(this.v[k], this.view[k], 2.2, dt);
    const L = HALF - 5.5, tx = clamp(lerp(h.x, e.x ?? 0, w), -L, L), tz = clamp(lerp(h.z, e.z ?? 0, w), -L, L), k = snap ? 1 : 1 - Math.exp(-3.8 * dt); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; f.trauma = Math.max(0, f.trauma - dt * 1.7); c.kx *= Math.exp(-14 * dt); c.kz *= Math.exp(-14 * dt);
    const g = this.goal(), P = new THREE.Vector3(g.pos.x + c.kx * .35, g.pos.y, g.pos.z + c.kz * .35), Q = new THREE.Vector3(g.look.x + c.kx * .35, g.look.y, g.look.z + c.kz * .35); let fov = g.fov * (f.over ? .9 : 1);
    const s = this.shot; this.shotK = damp(this.shotK, s ? 1 : 0, s ? 3.4 : 2.2, dt); if (s) this.shotV = s; if (this.shotK > .003 && this.shotV) { const q = smooth(this.shotK), o = f.org, z = this.shotV; z.t = (z.t || 0) + dt; const dr = z.drift || [0, 0, 0]; P.lerp(new THREE.Vector3(o.x + z.pos[0] + dr[0] * z.t, z.pos[1] + dr[1] * z.t, o.z + z.pos[2] + dr[2] * z.t), q); Q.lerp(new THREE.Vector3(o.x + z.look[0], z.look[1], o.z + z.look[2]), q); fov = lerp(fov, z.fov || 40, q); }
    const m = f.trauma * f.trauma, t = performance.now() * .001, n = (a, b) => Math.sin(t * a + b) * .6 + Math.sin(t * a * 1.7 + b * 2) * .4; if (!f.cameraEnabled) return; const C = f.camera; C.position.set(P.x + n(41, 1) * m * .8, P.y + n(47, 4) * m * .65, P.z + n(37, 7) * m * .8); C.lookAt(Q.x + n(41, 1) * m * .5, Q.y, Q.z + n(37, 7) * m * .5); if (m > .001) C.rotateZ(n(29, 2) * m * .022); if (Math.abs(C.fov - fov) > .01) { C.fov = fov; C.updateProjectionMatrix(); } C.updateMatrixWorld(); G.gfx?.focus?.(new THREE.Vector3(f.org.x + c.x, 1, f.org.z + c.z), 22);
  }
  look(pos, look, o = {}) { this.shot = { pos, look, t: 0, ...o }; } unlook() { this.shot = null; }
  // the demo and the tests: get off squares that are about to go off
  steer(c) {
    if (this.zz) { c.mx = c.mz = 0; c.attack = c.attackP = c.specialP = c.dashP = c.ultP = false; return; } const H = this.H, i = ti(H.x), j = ti(H.z), soon = this.tiles.soon(i, j); const nx = ti(H.x + c.mx * 2.2), nz = ti(H.z + c.mz * 2.2);
    if (soon > 1.05) { if (this.tiles.soon(nx, nz) < .5) { c.mx *= -.2; c.mz *= -.2; } return; } let b = null, bs = 99; for (let a = i - 3; a <= i + 3; a++) for (let d = j - 3; d <= j + 3; d++) { if (!inside(a, d) || this.tiles.soon(a, d) < 1.4) continue; const q = Math.hypot(cx(a) - H.x, cx(d) - H.z); if (q < bs) { bs = q; b = [a, d]; } } if (!b) { if (soon < .16) c.dashP = true; return; }
    const dx = cx(b[0]) - H.x, dz = cx(b[1]) - H.z, l = Math.hypot(dx, dz) || 1; c.mx = dx / l; c.mz = dz / l; if (soon < .35 || l > soon * 7) c.dashP = true; c.attack = c.attackP = false;
  }
  guards(n, type = 'p', hp = 34) { this.say('king-4'); for (let i = 0; i < n; i++) { const s = n === 1 ? 0 : i / (n - 1) * 2 - 1, x = s * 9 + rnd(-1, 1), z = -11 + rnd(0, 2); const e = this.f.spawn({ type, hp, x, z, minion: true }); if (e) { this.adds.push(e); this.sfx('gate-close', x, z, { gain: .4 }); this.f.shock?.(x, z, { r: 3, color: 0xff5a22 }); } } }
  addsLeft() { this.adds = this.adds.filter(e => !e.dead && e.hp > 0); return this.adds.length; }
  clearAdds() { for (const e of this.adds) if (!e.dead) this.f.kill(e); this.adds.length = 0; }

  // ---------- attacks both know
  // CHECK: the square you stand on is attacked. You must move out of it. Again. And again. Then mate, with one way out.
  *check(e, n = 3, { mate = true, gap = .62, dmg = 15 } = {}) {
    this.play(e, 'taunt', .8); this.say('arb-check', { force: true }); this.sfx('bell', e.x, e.z, { gain: .5 });
    for (let k = 0; k < n; k++) { const i = ti(this.hx), j = ti(this.hz); this.run(this.strikeTiles([[i, j]], { delay: .82, dmg, sfx: 'zap', from: e, col: CROWN })); yield* wait(gap); }
    if (mate) { const i = clamp(ti(this.hx), 1, N - 2), j = clamp(ti(this.hz), 1, N - 2), ex = pick(D8), l = [[i, j], ...D8.filter(d => d !== ex).map(d => [i + d[0], j + d[1]]), ...D8.flatMap(d => [[i + d[0] * 2, j + d[1] * 2]]).filter(q => q[0] !== i + ex[0] * 2 || q[1] !== j + ex[1] * 2)]; yield* this.strikeTiles(l, { delay: 1.15, dmg: dmg * 1.4, sfx: 'slam', from: e, col: CROWN, knock: 10 }); this.shake(.45); }
  }
  // ZUGZWANG: whoever moves, loses. Everything is dark, a clock ticks: stand still.
  *zugzwang(e, s = 2) {
    e.inv = 1e9; this.play(e, 'taunt', .7); this.say('arb-zug', { force: true }); G.ui?.toast?.('ZUGZWANG  -  do not move', { tone: 'red', sec: 1.6 }); G.audio?.muffle?.(500, .1); this.f.telegraph?.({ shape: 'circle', x: this.hx, z: this.hz, r: 2.4, time: 1.05 }); yield* wait(1.05);
    this.zz = true; let t = 0, tick = 0, hits = 0, px = this.hx, pz = this.hz, cool = 0; G.gfx?.aberration?.(.6);
    while (t < s) { const dt = yield; t += dt; tick -= dt; cool -= dt; if (tick <= 0) { tick = .5; this.sfx('tick', undefined, undefined, { gain: 2 }); for (let q = 0; q < N * N; q++) { const i = q % N, j = q >> 3; if (Math.random() < .3 && (i !== ti(this.hx) || j !== ti(this.hz))) this.tiles.set(i, j, .5, VIOLET, 'z'); } } const mv = Math.hypot(this.hx - px, this.hz - pz) / Math.max(dt, .001); px = this.hx; pz = this.hz; if (t > .12 && mv > 1.6 && cool <= 0 && hits < 2) { hits++; cool = .8; this.f.light?.(this.hx, this.hz, 0xc060ff, 40, .4); this.burst(this.hx, 1, this.hz, { n: 26, color: VIOLET, speed: 9 }); this.sfx('snipe-shot', this.hx, this.hz); this.hit(17, { from: e, knock: 0 }); this.shake(.4); } }
    this.zz = false; G.gfx?.aberration?.(0); G.audio?.muffle?.(false, .2); e.inv = 0; this.sfx('clock-press'); return hits;
  }
  // PAWN STORM: eight files, shades march down them, one file is open.
  *storm({ rows = 1, speed = 11, dmg = 15, from = null } = {}) {
    let gap = clamp(ti(this.hx) + pick([-3, -2, 2, 3]), 0, N - 1);
    for (let r = 0; r < rows; r++) { const g = gap; this.run(this.stormRow(g, speed, dmg, from)); gap = clamp(gap + pick([-3, -2, 2, 3]), 0, N - 1); if (gap === g) gap = (g + 3) % N; yield* wait(1.75); } yield* wait(1.2);
  }
  *stormRow(gap, speed, dmg, from) {
    this.sfx('shieldwall', 0, -HALF); const g = this.shades(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (i !== gap) this.tiles.set(i, j, .75 + (j + .5) * T / speed, EMBER, from, 0); g.visible = true; let z = -HALF - 1, hit = false, st = 0; g.position.z = z; g.children.forEach((c, i) => { c.visible = i !== gap; });
    yield* wait(.75); while (z < HALF + 1) { const dt = yield; const pz = z; z += speed * dt; st -= dt; if (st <= 0) { st = .16; this.sfx('step', cx(ti(this.hx)), z, { gain: 3 }); } g.position.z = z; g.children.forEach((c, i) => { c.position.y = Math.abs(Math.sin(this.t * 14 + i * .8)) * .28; c.rotation.x = .16; }); if (!hit && this.hz > pz - .9 && this.hz < z + .7 && ti(this.hx) !== gap) { hit = true; this.hit(dmg, { from, knock: 9 }); } } g.visible = false; this.freed.push(g);
  }
  shades() {     // seven pawns that aren't there
    if (this.freed.length) return this.freed.pop(); const g = new THREE.Group(); if (!this.shadeGeo) { const p = [[0, 0], [.95, 0], [1, .22], [.78, .4], [.8, .55], [.42, 1.0], [.32, 1.7], [.56, 1.84], [.3, 1.98], [.5, 2.2], [.56, 2.5], [.4, 2.86], [0, 3.02]].map(v => new THREE.Vector2(v[0], v[1])); this.shadeGeo = new THREE.LatheGeometry(p, 20); this.shadeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, vertexShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ y=position.y; vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*p; }', fragmentShader: `varying vec3 n; varying vec3 v; varying float y; void main(){ float f=pow(max(1.-abs(dot(normalize(n),normalize(v))),0.),2.2); vec3 c=vec3(.05,.012,.01)+vec3(2.6,.55,.14)*f; gl_FragColor=vec4(c,.55+f*.45);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }); }
    for (let i = 0; i < N; i++) { const m = new THREE.Mesh(this.shadeGeo, this.shadeMat); m.position.x = cx(i); m.scale.setScalar(1.12); g.add(m); } this.root.add(g); g.visible = false; (this.stormG = this.stormG || []).push(g); this.acts.push({ dispose: () => g.removeFromParent() }); return g;
  }
  // FORK: a knight's jumps from the square you stand on
  *fork(e, dmg = 14) { const i = ti(this.hx), j = ti(this.hz); this.sfx('gallop', cx(i), cx(j), { gain: .6 }); yield* all(this.strikeTiles(KN.map(d => [i + d[0], j + d[1]]), { delay: 1.0, dmg, sfx: 'leap-land', from: e, ripple: .03 }), (function* (b) { yield* wait(.5); yield* b.strikeTiles([[i, j]], { delay: .75, dmg, sfx: 'leap-land', from: e, quiet: true }); })(this)); }
  // his bishops and rooks shoot in from outside
  *linesIn(n = 2, { diag = true, dmg = 15, delay = 1.0, from = null } = {}) { for (let k = 0; k < n; k++) { const i = ti(this.hx), j = ti(this.hz), d = diag ? pick([[1, 1], [1, -1]]) : pick([[1, 0], [0, 1]]); let l = lineThrough(i, j, d[0], d[1]); if (Math.random() < .5) l = l.reverse(); this.run(this.strikeTiles(l, { delay, dmg, sfx: k % 2 ? 'zap' : 'snipe-shot', ripple: .025, from, col: diag ? CROWN : EMBER })); yield* wait(.5); } yield* wait(delay); }

  // ---------- the KING at five units: slow, one square at a time, and each step breaks the floor
  *kingStep(e, times = 2, dmg = 17) {
    for (let k = 0; k < times && this.alive(e); k++) { const i = ti(e.x), j = ti(e.z), di = Math.sign(ti(this.hx) - i), dj = Math.sign(ti(this.hz) - j); if (!di && !dj) break; const a = clamp(i + di, 0, 7), b = clamp(j + dj, 0, 7), l = [[a, b], ...D8.map(d => [a + d[0], b + d[1]])]; this.play(e, 'windupLow', .5, true); this.run(this.strikeTiles(l, { delay: .92, dmg, from: e, burst: true, knock: 10 })); yield* this.turn(e, .45); this.play(e, 'leap', .5); this.sfx('swing-heavy', e.x, e.z); yield* this.glide(e, cx(a), cx(b), .5, { hop: 2.6, ease: easeIn }); this.play(e, 'land', .5); this.sfx('giant-step', e.x, e.z); this.sfx('slam', e.x, e.z, { gain: .6 }); this.shake(.55); this.f.shock?.(e.x, e.z, { r: T * 1.6, color: 0xffa050 }); yield* wait(.34); }
  }
  *kingCombo(e, n = 3, dmg = 16) { const s = ['sweepL', 'sweepR', 'slam']; for (let k = 0; k < n && this.alive(e); k++) { const last = k === n - 1; if (last) { yield* this.cone(e, 7.6, .9, .85, dmg * 1.5, { clip: 'slam', wind: 'windupHigh', dash: 1.2, sfx: 'king-slam', knock: 14 }); this.shake(.6); this.burst(e.x + Math.sin(e.ang) * 5, .3, e.z + Math.cos(e.ang) * 5, { n: 40, color: GOLD, speed: 11 }); } else yield* this.cone(e, 6.6, 2.3, k ? .55 : .75, dmg, { clip: s[k % 2], dash: 2.2 }); } this.play(e, 'stagger', 1.6); e.open = 1.6; yield* wait(1.6); }
  // CASTLING: he slides away, and the rook stands where he was
  *castle(e, dmg = 18) {
    this.say('king-5', { force: true }); this.sfx('giant-slide', e.x, e.z); const j = ti(e.z), side = this.hx > 0 ? -1 : 1, x0 = e.x, z0 = e.z; e.inv = 1e9; this.play(e, 'taunt', .7); yield* wait(.45);
    const row = rank(ti(this.hz)); if (side < 0) row.reverse(); this.run(this.strikeTiles(row, { delay: .95, dmg, ripple: .035, sfx: 'rumble', from: e })); const t = this.tower(side > 0 ? HALF + 3 : -HALF - 3, cx(ti(this.hz))); yield* all(this.glide(e, side * 10.5, -9, .55, { hop: 1.2 }), (function* (b) { yield* wait(.93); let u = 0; const xa = t.position.x, xb = -xa * .72; b.sfx('charge', 0, t.position.z); while (u < 1) { u += (yield) / .34; t.position.x = lerp(xa, xb, clamp(u)); t.rotation.z = Math.sin(u * 20) * .03; } b.shake(.6); b.sfx('slam', t.position.x, t.position.z); b.burst(t.position.x, .5, t.position.z, { n: 30, color: EMBER, speed: 10 }); yield* wait(.5); u = 0; while (u < 1) { u += (yield) / .6; t.position.y = -6 * easeIn(u); } t.visible = false; })(this)); e.inv = 0;
  }
  tower(x, z) { if (!this.rookM) { const f = G.pieces?.makeFighter?.('r', 'b'); const g = new THREE.Group(); if (f) { f.root.scale.setScalar(1.9); g.add(f.root); } else g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 5, 20).translate(0, 2.5, 0), new THREE.MeshStandardMaterial({ color: 0x17161c, roughness: .4 }))); this.root.add(g); this.rookM = g; this.acts.push({ dispose: () => g.removeFromParent() }); } this.rookM.visible = true; this.rookM.position.set(x, 0, z); this.rookM.rotation.set(0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0); return this.rookM; }

  // ---------- the QUEEN: every line is hers
  *queenLines(e, n = 3, dmg = 15, t = .62) {
    for (let k = 0; k < n && this.alive(e); k++) {
      const i = ti(e.x), j = ti(e.z), hi = ti(this.hx), hj = ti(this.hz); let best = null, bd = 99; for (const d of D8) for (const q of ray(i, j, d[0], d[1])) { const m = Math.hypot(q[0] - hi, q[1] - hj); if (m < bd) { bd = m; best = d; } } if (!best) return; const l = ray(i, j, best[0], best[1]), end = l[l.length - 1]; if (!l.length) return; e.ang = Math.atan2(best[0], best[1]); this.play(e, 'windupThrust', t, true); this.run(this.strikeTiles([[i, j], ...l], { delay: t, dmg, ripple: .022, from: e, col: EMBER, knock: 8 })); yield* wait(t); this.play(e, 'dash', .3); this.sfx('dash', e.x, e.z); this.sfx('blade-whirl', e.x, e.z); yield* this.glide(e, cx(end[0]), cx(end[1]), .1 + l.length * .028, { ease: easeOut, face: false }); this.play(e, 'spin', .35); yield* this.turn(e, .24, 14);
    }
  }
  // the STAR: she covers eight directions. The squares she can't reach are a knight's jump away from her.
  *star(e, n = 1, dmg = 19) {
    for (let k = 0; k < n && this.alive(e); k++) { const i = k ? clamp(ti(this.hx) + pick([-1, 0, 1]), 1, 6) : pick([3, 4]), j = k ? clamp(ti(this.hz) + pick([-1, 1]), 1, 6) : pick([3, 4]); this.sfx('swing-heavy', e.x, e.z); this.play(e, 'leap', .5); yield* this.glide(e, cx(i), cx(j), .5, { hop: 4.5 }); this.play(e, 'cast', 1.5); this.sfx('snipe-charge', e.x, e.z, { rate: .8 }); const l = [[i, j]]; D8.forEach(d => l.push(...ray(i, j, d[0], d[1]))); l.sort((a, b) => Math.max(Math.abs(a[0] - i), Math.abs(a[1] - j)) - Math.max(Math.abs(b[0] - i), Math.abs(b[1] - j))); const near = D8.map(d => [i + d[0], j + d[1]]); yield* this.strikeTiles([...l, ...near.filter(q => !l.some(p => p[0] === q[0] && p[1] === q[1]))], { delay: k ? 1.0 : 1.3, dmg, ripple: .008, sfx: 'beam-fire', from: e, col: EMBER, knock: 11 }); this.shake(.6); this.f.light?.(e.x, e.z, 0xff5a30, 90, .5); yield* wait(.25); }
  }
  *fan(e, n = 7, spread = 1.5, dmg = 11, sp = 15) { this.play(e, 'windup', .5, true); yield* this.turn(e, .5, 12); this.play(e, 'sweepR', .4); this.sfx('blades', e.x, e.z); for (let k = 0; k < n; k++) { const a = e.ang + (k / (n - 1) - .5) * spread; this.f.projectile?.({ x: e.x + Math.sin(a) * 1.4, z: e.z + Math.cos(a) * 1.4, angle: a, speed: sp, dmg: dmg * this.hard, r: .45, color: 0xff3a20, from: e, life: 3 }); } yield* wait(.3); }
  *spiral(e, s = 2.6, dmg = 10) { this.play(e, 'cast', s + .4); this.sfx('blades', e.x, e.z); let t = 0, a = rnd(0, TAU), n = 0; const dir = pick([-1, 1]); while (t < s && this.alive(e)) { const dt = yield; t += dt; n -= dt; if (n <= 0) { n = .1; a += .37 * dir; for (let q = 0; q < 3; q++) { const b = a + q * TAU / 3; this.f.projectile?.({ x: e.x + Math.sin(b) * 1.2, z: e.z + Math.cos(b) * 1.2, angle: b, speed: 9.5, dmg: dmg * this.hard, r: .4, color: 0xff3a20, from: e, life: 4 }); } this.sfx('zap', e.x, e.z, { gain: .5 }); } } }
  *dance(e, n = 4, dmg = 13) { yield* this.approach(e, 3.2, 12, .9); const c = ['sweepL', 'sweepR', 'thrustL', 'spin']; for (let k = 0; k < n && this.alive(e); k++) { const last = k === n - 1; yield* this.cone(e, last ? 5 : 4.4, last ? TAU * .999 : 1.9, k ? (last ? .7 : .4) : .62, last ? dmg * 1.4 : dmg, { clip: last ? 'spin' : c[k % 3], dash: last ? 0 : 1.9, sfx: last ? 'blade-whirl' : 'swing-light', knock: last ? 12 : 5, track: .5 }); } this.play(e, 'stagger', 1.35); e.open = 1.35; yield* wait(1.35); }
  *approach(e, d, sp, max) { let t = 0; while (t < max) { const dt = yield; t += dt; const dx = this.hx - e.x, dz = this.hz - e.z, l = Math.hypot(dx, dz) || 1; this.face(e, dt); if (l < d) break; e.vx = dx / l * sp; e.vz = dz / l * sp; } e.vx = e.vz = 0; }
  *strafe(e, s, sp = 5) { const d = pick([-1, 1]); while (s > 0) { const dt = yield; s -= dt; const dx = this.hx - e.x, dz = this.hz - e.z, l = Math.hypot(dx, dz) || 1, k = clamp((l - 6.5) * .4, -1, 1); e.vx = (dx / l * k - dz / l * d) * sp; e.vz = (dz / l * k + dx / l * d) * sp; if (Math.abs(e.x) > EDGE) e.vx = -Math.sign(e.x) * sp * .6; if (Math.abs(e.z) > EDGE) e.vz = -Math.sign(e.z) * sp * .6; this.face(e, dt); } e.vx = e.vz = 0; }

  // ---------- ending: a king that gives up is laid on his side
  *topple(rig, s = 1.5, { big = false } = {}) {
    const r = rig.inner || rig, o = big ? r.position : this.cur; let t = 0; this.sfx('topple-groan', o.x, o.z, { delay: Math.max(0, s - 1.7), rate: big ? 1 : 1.25, vol: big ? 1 : .7 }); while (t < s) { const dt = yield; t += dt; const u = Math.pow(clamp(t / s), 3.2); r.rotation.z = -u * Math.PI * .485; r.position.y = big ? -u * .6 : 0; }
    this.sfx('topple-crash', o.x, o.z, { rate: big ? 1 : 1.3, vol: big ? 1 : .7 }); this.sfx('crown-fall', o.x + 3, o.z, { delay: .5 }); this.shake(big ? 1 : .8); this.f.shock?.(o.x + (big ? 10 : 3), o.z, { r: 16, color: 0xffd090 }); this.burst(o.x + (big ? 9 : 3), .6, o.z, { n: 60, color: GOLD, speed: 12 }); let b = 0; while (b < .7) { const dt = yield; b += dt; r.rotation.z = -Math.PI * .485 + Math.abs(Math.sin(b * 9)) * .06 * (1 - b / .7); }
  }
  finish() { if (this.over) return; this.over = true; this.cine(false); this.tiles.clear(); const f = this.f; if (f.finish) f.finish(true); else f.end?.(true); }
  bar(name, sub, phases = 1) { Object.assign(this.hud, { name, sub, phases, phase: 1 }); }
  track(get) { this.acts.push({ update: () => { const v = get(); this.hud.hp = Math.max(0, v[0]); this.hud.max = v[1]; } }); }

  // ================= LEVEL 1: the bare king. An endgame: he walks himself.
  *level1() {
    const HP = this.hpFor(1), e = this.actor('k', { hp: HP, scale: 1.75, radius: 1.35, name: 'The King', x: 0, z: -8 }); e.inv = 1e9; const bare = !(G.board?.pos?.b || []).some(p => p && p !== 'k' && p === p.toLowerCase() && /[a-z]/.test(p)); this.bar(bare ? 'THE BARE KING' : 'THE KING', bare ? 'He has nobody left' : 'In the endgame he fights for himself', 2); this.track(() => [e.hp, HP]); G.audio?.music?.('king', .8); this.say('bossIntro1', { force: true });
    yield* this.intro((function* (b) { b.look([-5.5, 1.6, 1.5], [0, 3.9, -8], { fov: 42, drift: [.7, .1, -.3] }); yield* wait(2.2); b.say(b.worn('king-1', 'king-t1', 'king-1'), { force: true }); b.play(e, 'taunt', 1.2); yield* wait(1.5); })(this)); yield* wait(.5); e.inv = 0;
    yield* this.phase(e, HP * .5, this.king1(e)); if (this.alive(e)) { this.hud.phase = 2; yield* this.phaseBreak(e, 'king-4'); this.guards(2); yield* wait(.8); yield* this.phase(e, 0, this.king2(e)); }
    yield* this.kingFalls(e);
  }
  *king1(e) { let n = 0; for (;;) { n++; yield* this.kingStep(e, 2); yield* this.kingCombo(e, 2 + n % 2); if (n % 2) yield* this.check(e, 3, { mate: n > 2 }); else yield* this.castle(e); yield* wait(.3); if (Math.random() < .4) this.say('kingTaunt'); } }
  *king2(e) { let n = 0; for (;;) { n++; const w = n % 4; if (w === 1) yield* this.zugzwang(e, 1.8); else if (w === 2) yield* this.castle(e); else if (w === 3) yield* this.check(e, 4, { mate: true, gap: .52 }); yield* this.kingStep(e, 3); yield* this.kingCombo(e, 3); if (n % 4 === 0 && !this.addsLeft()) this.guards(2); } }
  *kingFalls(e) { this.cine(true); this.clearAdds(); e.inv = 1e9; this.hush(e); this.f.slowmo?.(.2, .9); G.audio?.music?.(null); this.sfx('gong', e.x, e.z); this.play(e, 'stagger', 2.2, true); this.say('king-d1', { force: true }); yield* wait(1.9); yield* this.topple(e.rig || e, 1.3); this.say('kingfall', { force: true }); yield* wait(2.4); this.finish(); }
  hpFor(l) { const H = this.H, base = this.f.bossHp ? this.f.bossHp(l) : [0, 780, 1600, 2700][l]; return Math.round(base * (l === 2 ? 1 + .07 * Math.min(8, G.powers?.list?.().length || 0) : 1) * (this.f.practice ? .7 : 1)); }

  // ================= LEVEL 2: the queen throws herself in front of him
  *level2() {
    const HP = this.hpFor(2), e = this.actor('q', { hp: HP, scale: 1.35, radius: .95, name: 'The Queen', x: 0, z: -9 }); e.inv = 1e9; this.bar('THE QUEEN', 'Eight directions', 3); this.track(() => [e.hp, HP]); G.audio?.music?.('queen', .8); this.say('bossIntro2', { force: true }); yield* this.intro((function* (b) { b.look([4.6, 1.5, -1.5], [0, 2.7, -9], { fov: 40, drift: [-.8, .1, -.25] }); yield* wait(2.4); b.say(b.worn(pick(['queen-1', 'queen-3']), 'queen-t1', 'queen-11'), { force: true }); b.play(e, 'taunt', 1.1); yield* wait(1.5); })(this)); yield* wait(.5); e.inv = 0;
    yield* this.phase(e, HP * .66, this.queenLoop(e, () => true, 1)); if (this.alive(e)) { this.hud.phase = 2; yield* this.phaseBreak(e, 'queen-6'); yield* this.phase(e, HP * .33, this.queenLoop(e, () => true, 2)); }
    if (this.alive(e)) { this.hud.phase = 3; yield* this.phaseBreak(e, 'queen-10'); G.audio?.intensity?.(1); yield* this.phase(e, 0, this.queenLoop(e, () => true, 3)); }
    yield* this.queenFalls(e, true);
  }
  *queenLoop(e, on, heat) {
    let n = 0; const seq = heat > 2 ? ['tour', 'fan2', 'dance', 'tour', 'storm', 'star2', 'spiral'] : heat > 1 ? ['star2', 'dance', 'storm', 'lines5', 'fan2', 'dance', 'spiral', 'lines4'] : ['lines3', 'dance', 'fan', 'star', 'dance', 'lines3', 'spiral'];
    while (this.alive(e) && on()) { const s = seq[n++ % seq.length]; if (s === 'lines3') yield* this.queenLines(e, 3); else if (s === 'lines4') yield* this.queenLines(e, 4, 15, .52); else if (s === 'lines5') yield* this.queenLines(e, 5, 15, .5); else if (s === 'dance') yield* this.dance(e, 3 + (heat > 1 ? 1 : 0)); else if (s === 'tour') { yield* this.queenLines(e, 7, 14, .48); if (!this.alive(e)) break; this.play(e, 'stagger', 2.3, true); this.open(e, 2.3); G.ui?.toast?.('She is out of breath', { tone: 'gold', sec: 1.5 }); yield* wait(2.3); continue; } else if (s === 'fan') { yield* this.fan(e); yield* this.fan(e, 6, 1.3); } else if (s === 'fan2') { yield* this.fan(e, 9, 1.9); yield* this.fan(e, 8, 1.7); yield* this.fan(e, 11, 2.4); } else if (s === 'star') yield* this.star(e, 1); else if (s === 'star2') yield* this.star(e, 2); else if (s === 'spiral') { yield* this.star(e, 1); yield* this.spiral(e, 2.4); } else if (s === 'storm') { this.say('queen-12'); yield* this.storm({ rows: 2, from: e }); } if (!this.alive(e)) break; yield* this.strafe(e, heat > 1 ? .45 : .75, 6); if (Math.random() < .3) this.say('queenTaunt'); }
  }
  *queenFalls(e, end) { if (end) this.cine(true); this.clearAdds(); e.inv = 1e9; this.hush(e); this.f.slowmo?.(.2, .9); this.sfx('gong', e.x, e.z); this.play(e, 'stagger', 2.4, true); this.say(end ? 'queen-d1' : 'queen-d2', { force: true }); if (end) G.audio?.music?.(null); let t = 0; yield* wait(1.7); this.sfx('shatter', e.x, e.z); this.sfx('dissolve', e.x, e.z); this.burst(e.x, 1.6, e.z, { n: 70, color: VIOLET, speed: 10 }); while (t < 1.2) { t += yield; e.rig?.dissolve?.(clamp(t / 1.2)); } e.rig.root.visible = false; e.dead = true; this.f.group.remove(e.rig.root); if (end) { this.say(this.worn('queenfall', 'arb-win3', 'arb-win3'), { force: true }); yield* wait(1.9); this.finish(); } }

  // ================= LEVEL 3: king and queen. One boss, a whole game of chess: opening, middlegame, endgame.
  *level3() {
    const total = this.hpFor(3), QH = Math.round(total * .42), KH = total - QH; const K = this.K = this.colossus(KH), e = this.actor('q', { hp: QH, scale: 1.35, radius: .95, name: 'King and Queen', x: 0, z: -8 }); this.bar('KING AND QUEEN', 'The Opening', 3); this.track(() => [Math.max(0, this.alive(e) ? e.hp : 0) + Math.max(0, K.hp), total]); e.inv = 1e9; G.audio?.music?.('queen', .9);
    this.say('bossIntro3', { force: true }); this.view = { pitch: .66, dist: 27, fov: 43, w: .4, lift: 1.4, ox: 0, oz: -1.6 }; yield* this.intro((function* (b) { b.look([-7, 1.4, 10], [0, 12, -20], { fov: 58, drift: [1.1, .25, -.5] }); K.rise(2.6); b.shake(.5); b.sfx('giant-slide', 0, -18); yield* wait(3.1); b.say('king-11', { force: true }); K.play('taunt', 2.2); yield* wait(2.6); b.look([3.4, 1.5, -2], [0, 2.8, -8], { fov: 42, drift: [-.6, .1, -.2] }); b.say('queen-4', { force: true }); b.play(e, 'taunt', 1); yield* wait(1.6); })(this)); K.rs = 0; K.holder.position.y = 0; yield* wait(.4); e.inv = 0;
    this.run(this.kingCommands(K, e)); yield* this.phase(e, QH * .52, this.queenLoop(e, () => true, 1)); if (this.alive(e)) { this.hud.phase = 2; this.hud.sub = 'The Middlegame'; yield* this.phaseBreak(e, 'queen-9'); K.angry = true; this.run(this.kingCommands(K, e)); yield* this.phase(e, 0, this.queenLoop(e, () => true, 2)); } yield* this.queenFalls(e, false);
    this.f.heal?.(30); this.sfx('heal'); this.hud.phase = 3; this.hud.sub = 'The Endgame'; K.play('cast', 2.4); this.say('king-14', { force: true }); this.shake(1); this.sfx('king-slam', 0, -14); G.audio?.music?.('king', 1); this.look([5, 1.5, 9], [0, 13, -20], { fov: 60, drift: [-1, .2, -.6] }); yield* wait(2.8); this.say('king-8', { force: true }); yield* wait(2.2); this.unlook(); this.view = { pitch: .6, dist: 36, fov: 50, w: .22, lift: 2.4, ox: 0, oz: -3.5 }; yield* wait(.6); K.begin(); yield* this.cut(this.colossusFight(K), () => K.fallen); this.hush(null);
    this.cine(true); this.clearAdds(); this.tiles.clear(); K.close(); this.f.slowmo?.(.18, 1.1); G.audio?.music?.(null); this.sfx('gong', 0, -12); this.say('mate', { force: true }); K.play('stagger', 3, true); this.look([-9, 2, 11], [3, 9, -18], { fov: 60, drift: [.5, .1, -.3] }); yield* wait(2.2); this.say('king-d1', { force: true }); yield* wait(2.3); yield* this.topple(K.holder, 2.2, { big: true }); yield* wait(.9); this.say('king-d2', { force: true }); yield* wait(2.8); this.say('kingfall', { force: true }); yield* wait(2.2); this.finish();
  }
  // while she fights, he plays: a command every few seconds
  *kingCommands(K, e) { let n = 0; yield* wait(6); for (;;) { const c = K.angry ? ['slam', 'rooks', 'fork', 'bishops'] : ['bishops', 'fork', 'pawns', 'rooks'], s = c[n++ % 4]; K.play('taunt', 1.4); if (s === 'bishops') { this.say(pick(['king-9', 'king-12'])); yield* this.linesIn(3, { diag: true, from: e }); } else if (s === 'rooks') yield* this.linesIn(3, { diag: false, from: e }); else if (s === 'fork') yield* this.fork(e); else if (s === 'pawns') { if (this.addsLeft() < 2) this.guards(2); } else yield* K.slam(ti(this.hx), 1.25, false); yield* wait(K.angry ? 4.6 : 6.4); } }

  // ---------- the king at the size of a statue, behind the edge of the board
  colossus(hp) {
    const b = this, SC = 8.2; let fighter = null; try { fighter = G.pieces?.makeFighter?.('k', 'b'); } catch (e) { console.error(e); } const rig = new Rig('k', 'b', { fighter }); const holder = new THREE.Group(); holder.add(rig.root); rig.scale = SC; if (rig.lift === undefined) rig.lift = 0; holder.position.set(0, -26, -HALF - 6.5); this.root.add(holder);
    const K = { hp, max: hp, holder, rig, x: 0, tx: 0, y: -26, ty: 0, angry: false, zone: null, kv: 5,
      play: (c, d, h) => rig.play(c, d, h), rise(s) { K.rs = s; K.rt = 0; },
      update(dt) { if (K.rs) { K.rt += dt; const u = clamp(K.rt / K.rs); holder.position.y = lerp(-26, 0, easeOut(u)); if (u >= 1) K.rs = 0; else if (Math.random() < dt * 14) b.burst(rnd(-7, 7), .3, -HALF - 1, { n: 4, color: GOLD, speed: 5 }); } const px = K.x; K.x = damp(K.x, K.tx, 2.4, dt); holder.position.x = K.x; rig.update(dt, (K.x - px) / Math.max(dt, .001) * .12, 0, 0); K.dip = damp(K.dip || 0, K.dipTo || 0, K.dipTo ? 22 : 6, dt); if (rig.parts.armR) rig.parts.armR.rotation.x -= K.dip; },
      // what you can hit: the blade, while it's stuck. Damage goes to the one king.
      begin() { const root = new THREE.Group(), dummy = { root, inner: root, height: 1.2, scale: 1, guard: 0, shudder: 0, lift: 0, play() { }, stop() { }, update() { }, dissolve() { }, flash(v) { rig.flash(v * .8); } }; const q = K.zone = b.f.spawn({ type: 'k', hp: K.max, radius: 2.3, rig: dummy, boss: true, main: true, mass: 1e6, poise: 1e9, brain: idle, name: 'The King', data: { armored: true, anchored: true, ghost: true, isBoss: true, inv: 1e9, onHurt: (f, t, d) => { K.hp = Math.max(0, t.hp - d); }, onDeath: () => { K.hp = 0; K.fallen = true; q.inv = 1e9; return true; } } }); q.guard = null; b.f.main = b.cur = q; K.close(); return q; },
      open(x, z) { const q = K.zone; if (!q) return; K.zx = x; K.zz = z; q.x = x; q.z = z; q.inv = 0; q.ghost = false; q.open = 9; },
      close() { K.dipTo = 0; const q = K.zone; if (!q) return; q.inv = 1e9; q.ghost = true; q.open = 0; q.x = clamp(K.x, -HALF + 3, HALF - 3); q.z = -HALF + 2.6; },
      // the sword comes down on a whole file
      *slam(i, delay = 1.35, stuck = true) { const two = K.angry || stuck, i2 = i + 1 < N ? i + 1 : i - 1, x = two ? (cx(i) + cx(i2)) / 2 : cx(i); K.tx = clamp(x + 4.4, -9.5, 16); rig.play('windupHigh', delay * .8, true); b.sfx('king-drag', cx(i), -10); const l = [...file(i), ...(two ? file(i2) : [])].sort((a, c) => a[1] - c[1]); b.run(b.strikeTiles(l, { delay, dmg: 26, ripple: .018, from: K.zone || b.cur, knock: 14 })); yield* wait(delay - .16); rig.play('slam', .5, true); K.dipTo = .34; yield* wait(.17); b.sfx('king-slam', x, -4); b.shake(.95); b.f.hitstop?.(.05); b.f.shock?.(x, -5, { r: 11, color: 0xffa050 }); b.f.fx.crack?.(x, -3, 4.5); b.f.fx.crack?.(x, 4, 3); for (let k = 0; k < 7; k++) b.burst(x + rnd(-1.5, 1.5), .4, -12 + k * 3.6, { n: 9, color: GOLD, speed: 9 }); if (stuck) K.open(x, -4); else { yield* wait(.45); K.dipTo = 0; } },
      // the sword sweeps over the far half of the board
      *sweep(side = pick([-1, 1]), rows = 5) { K.tx = 0; rig.play(side > 0 ? 'windup' : 'windupThrust', 1.0, true); b.sfx('king-drag', side * 10, -8); const l = []; for (let q = 0; q < N; q++) for (let j = 0; j < rows; j++) l.push([side > 0 ? q : N - 1 - q, j]); b.run(b.strikeTiles(l, { delay: 1.35, dmg: 24, ripple: .011, from: b.cur, knock: 13 })); yield* wait(1.2); rig.play(side > 0 ? 'sweepL' : 'sweepR', .7); b.sfx('swing-heavy', 0, -8, { rate: .6 }); yield* wait(.2); b.shake(.6); b.sfx('clash', side * 8, -8); yield* wait(.5); },
      *stomp(n = 2) { for (let k = 0; k < n; k++) { rig.play('windupLow', .8, true); yield* wait(.8); rig.play('land', .6); b.sfx('giant-step', K.x, -14); b.shake(.7); b.run(b.wave(K.x, -HALF - 1, { from: b.cur, speed: 13.5 })); yield* wait(.55); } yield* wait(.9); },
    }; this.acts.push({ update: K.update, dispose: () => { holder.removeFromParent(); } }); return K;
  }
  *colossusFight(K) {
    let n = 0; const seq = ['slam', 'sweep', 'slam2', 'stomp', 'slam', 'zug', 'storm', 'slam3', 'check'];
    while (!K.fallen) { const s = seq[n++ % seq.length], low = K.hp < K.max * .4; K.angry = low; const dummy = K.zone; this.cur = dummy;
      if (s.startsWith('slam')) { const k = s === 'slam3' ? 3 : s === 'slam2' ? 2 : 1; for (let q = 0; q < k && !K.fallen; q++) { const last = q === k - 1; K.close(); yield* K.slam(ti(this.hx), last ? 1.3 : 1.0, last); if (!last) yield* wait(.1); } const hp0 = K.hp; let t = 0, lim = low ? 3.1 : 3.8; this.f.telegraph({ shape: 'circle', x: K.zx, z: K.zz, r: 2.9, time: lim, by: 'hero', color: 0xffc860, quiet: true }); this.sfx('blade-stuck', K.zx, K.zz, { delay: .1 }); if (n < 3) G.ui?.toast?.('His blade is stuck. Strike it!', { tone: 'gold', sec: 1.8 }); while (t < lim && !K.fallen) { t += yield; if (Math.random() < .12) this.burst(K.zx + rnd(-1, 1), 1.2, K.zz + rnd(-2, 2), { n: 1, color: GOLD, speed: 3 }); } K.close(); if (K.fallen) break; K.play('windupLow', .5); this.sfx('swing-heavy', K.x, -8, { rate: .7 }); yield* wait(.4); if (hp0 === K.hp) this.say('king-13'); }
      else if (s === 'sweep') yield* K.sweep(); else if (s === 'stomp') yield* K.stomp(low ? 4 : 3); else if (s === 'storm') { this.say('king-4'); K.play('taunt', 1.6); yield* this.storm({ rows: low ? 3 : 2, speed: 12 }); } else if (s === 'check') yield* this.check(dummy, 4, { mate: true, gap: .5 }); else if (s === 'zug') { this.say('king-10', { force: true }); yield* this.zugzwang(dummy, 1.9); }
      if (!K.fallen) yield* wait(low ? .35 : .7); if (Math.random() < .25) this.say('kingTaunt'); }
  }
}

export const boss = { cur: null, setup(f, opts = {}) { const b = new Boss(f, opts); boss.cur = b; return b; }, HALF };
G.boss = boss;
export default boss;
