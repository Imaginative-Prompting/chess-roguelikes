// THE CHALK (S5, round 8). Whoever plays chess at a screen plans with the right button: press on a square, pull to another, and an arrow stands there. Here it is a piece of chalk on real marble: a stroke with a grain,
// a head of two quick strokes, the knight's way bent like his move, and around a single square a ring that doesn't quite close. At most eight; the same one drawn again is wiped; a left click on nothing wipes them all.
//
// AND THEY ARE READ (round 9). The colour says by whom:
//   gold    from one of ours: he looks at it and bows. That is the plan now, in the order you drew it: whenever the army has a move of its own (while you are in a room, or when you let it go first) it plays the first arrow that is a move
//           and no nonsense (chess/game.js noted(), the measure of the orders). Asked for nonsense he shakes his head and says why, and it stays chalk
//   red     from one of theirs: what you think he will do. Three at most. If he then really does it before it is your turn again, you saw it coming: a '!', and a quarter of the ring
//   green   anything else: it is only chalk, and wiped with your move
// Whoever does what you drew has the arrow burn up under him in gold, on the board at once, after a fight while the moves are shown again. What is left of the plan stands until it is done, or you wipe it.
//
// With the right button, or with one of ours in the hand and the special (Y, K); not in the dark, not while a square is asked for (which.js). One draw call per layer, and none while nothing is drawn. The input is Chalk.update(), called by Board.
import * as THREE from 'three';
import { SQ, sqX, sqZ, damp, clamp } from '../core/math.js';

const MAX = 9,
  FREE = 10.6,
  W = 1.9,
  PULL = 9; // eight and the one in the hand; how far from the middle a stroke ends where somebody stands; half its width in metres; pixels until a press is a pull
const FEARS = 3,
  FORESEEN = 0.25,
  INK = [0.075, 0.345, 0.18],
  OURS = [0.47, 0.165, 0.004],
  THEIRS = [0.37, 0.012, 0.006],
  LIT = [0.86, 0.36, 0.03]; // so many guesses; so much of the ring for a right one; the chalks (linear)
const V = /* glsl */ `
attribute vec4 aA, aB, aC, aD; varying vec2 vP; varying vec4 vA, vB, vC, vD;
void main(){
  vA = aA; vB = aB; vC = aC; vD = aD; vec2 a = aA.xy, b = aA.zw, q = position.xy * 2., c, p; float m = 10.5;
  if(aC.w > .5){ p = a + q * 19.; }                                                              // a ring
  else if(aB.z > .5){ vec2 lo = min(a, min(b, aB.xy)), hi = max(a, max(b, aB.xy)); c = (lo + hi) * .5; p = c + q * ((hi - lo) * .5 + m); }      // the knight's
  else { vec2 d = b - a; float l = max(length(d), .001); d /= l; c = (a + b) * .5; p = c + d * q.x * (l * .5 + m) + vec2(-d.y, d.x) * q.y * m; }
  vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, .35 + aC.z * .012, p.y, 1.);
}`;
const F = /* glsl */ `
precision highp float;
varying vec2 vP; varying vec4 vA, vB, vC, vD; uniform float uK, uA, uT;      // uT: seen through somebody: plain, without grain and edge. vD: the colour, and how much it burns. vB.w: how many metres of it are burnt already
float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
// one stroke from a to b, drawn as far as "far" metres. x: how far from its middle line, y: metres along it, z: metres past its end
vec3 stroke(vec2 p, vec2 a, vec2 b, float far){ vec2 d = b - a; float l = length(d); d /= max(l, .001); float t = dot(p - a, d), e = min(l, far), u = clamp(t, 0., e); return vec3(length(p - a - d * u), t, far <= 0. ? 99. : 0.); }
void main(){
  vec2 p = vP; float seed = vC.z * 7.3, wob = (vn(p * .16 + seed) - .5) * 1.1; p += vec2(wob, (vn(p * .16 + seed + 40.) - .5) * 1.1);      // nobody draws with a ruler
  float far = vC.x, life = vC.y, d = 99., al = 0.; vec2 dir = vec2(1., 0.);
  if(vC.w > .5){                                                                                   // the ring: a turn and a little more, and it comes back a bit further in
    vec2 q = p - vA.xy; float r = length(q), an = atan(q.y, q.x) + 2.2, turn = mod(an, 6.2832); float R = 12.6 - .9 * turn / 6.2832; float g = far / 12.;
    if(turn < g) { d = abs(r - R); al = turn * 12.; } if(turn + 6.2832 < g) { float e = abs(r - (R - 1.0)); if(e < d){ d = e; al = (turn + 6.2832) * 12.; } }
    dir = vec2(-q.y, q.x) / max(r, .01);
  } else {
    vec2 a = vA.xy, b = vA.zw, c = vB.xy; float L1 = vB.z > .5 ? length(c - a) : 0., L = L1 + length(b - (vB.z > .5 ? c : a)); vec2 s = vB.z > .5 ? c : a;
    if(vB.z > .5){ vec3 k = stroke(p, a, c, far); d = k.x + k.z; al = k.y; dir = normalize(c - a + 1e-4); }
    vec3 k = stroke(p, s, b, far - L1); if(k.x + k.z < d){ d = k.x + k.z; al = L1 + k.y; dir = normalize(b - s + 1e-4); }
    // the head: first the one side, then the other
    vec2 D = normalize(b - s + 1e-4), N = vec2(-D.y, D.x); float f = far - L, hl = 8.4;
    vec3 h1 = stroke(p, b, b - D * 6.6 + N * 5.4, f * 1.), h3 = stroke(p, b, b - D * 6.6 - N * 5.4, f - hl); if(h1.x + h1.z < d){ d = h1.x + h1.z; al = L + h1.y; dir = normalize(-D * 6.6 + N * 5.4); } if(h3.x + h3.z < d){ d = h3.x + h3.z; al = L + h3.y; dir = normalize(-D * 6.6 - N * 5.4); }
  }
  float w = ${W.toFixed(2)} * (1. + .16 * (vn(vec2(al * .22, seed)) - .5)), aa = max(fwidth(vP.x), fwidth(vP.y)) * .8; if(d > w + 2.2) discard;
  // the grain: the marble takes the chalk where it stands proud, streaks run along the hand
  vec2 along = vC.w > .5 ? vec2(al, length(vP - vA.xy)) : vec2(dot(vP, dir), dot(vP, vec2(-dir.y, dir.x))); float g = vn(vP * 1.9 + seed) * .55 + vn(vP * 4.1 - seed) * .45, st = vn(along * vec2(.32, 2.6) + seed), soft = clamp(aa * .55, 0., 1.);
  float edge = 1. - smoothstep(w - .75 - aa, w + aa * .5, d + (g - .5) * 1.5 * (1. - soft)), core = 1. - smoothstep(0., w, d);
  float body = edge * mix(smoothstep(.27, .56, g * .60 + st * .40 + core * .17), .80, soft), wipe = smoothstep(0., .25, life - (1. - life) * g);
  float dark = (1. - smoothstep(w - .4, w + 2.1, d)) * .58, cut = 1.; if(uT > .5){ body = 1. - smoothstep(w - 1.3, w + .3, d); dark = 0.; st = .5; } vec3 fire = vec3(0.);
  if(vB.w > 0.){ float q = al + (g - .5) * 7. - vB.w; cut = smoothstep(-1.5, 1.5, q); fire = vec3(1.5, .50, .05) * exp(-max(q, 0.) * .30) * vD.a; }      // it burns away behind him
  vec3 c = vD.rgb * (.74 + .52 * st) * (1. + vD.a * .35 * core) + fire * body; float a = body * wipe * cut * uA, b = dark * (1. - body) * life * cut * uA; if(a + b < .004) discard;
  gl_FragColor = vec4((c * a + vD.rgb * vec3(.05) * b) * uK, a + b * (1. - a));
}`;

export class Chalk {
  constructor(board) {
    this.B = board;
    const G = (this.G = board.G),
      g = (this.geo = new THREE.InstancedBufferGeometry()),
      q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    this.at = ['aA', 'aB', 'aC', 'aD'].map((n) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
      return a;
    });
    g.instanceCount = 0;
    const make = (o) => {
      const m = new THREE.ShaderMaterial({
          vertexShader: V,
          fragmentShader: F,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          side: THREE.DoubleSide,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          uniforms: { uK: { value: 1 }, uA: { value: 1 }, uT: { value: o.depthFunc ? 1 : 0 } },
          ...o,
        }),
        e = new THREE.Mesh(g, m);
      e.frustumCulled = false;
      e.visible = false;
      G.view.scene.add(e);
      return e;
    };
    this.top = make({});
    this.top.renderOrder = 8;
    this.top.name = 'chalk';
    this.through = make({ depthFunc: THREE.GreaterDepth });
    this.through.renderOrder = 8;
    this.through.name = 'chalk, behind somebody';
    this.through.material.uniforms.uA.value = 0.2; // where a figure stands in front of it, it shines through a little: an arrow nobody sees is no plan
    this.list = [];
    this.gone = [];
    this.pen = null;
    this.n = 0;
    this.sent = this.late = this.told = false;
    const { bus } = G;
    bus.on('board:turn', () => this.again());
    bus.on('board:order', () => {
      this.told = true;
    });
    bus.on('board:move', (e) => this.moved(e));
    bus.on('board:replay', (e) => {
      if (e.noted || e.foreseen) this.burn(e.from, e.to);
    });
    bus.on('level:start', () => this.wipe(true));
    bus.on('pushin:start', () => this.wipe(true));
    bus.on('voice', (e) => {
      if (e.id === 'a_notes1') G.settings.set('known', { ...(G.settings.get('known') || {}), notes: 1 });
    }); // the arbiter has said it (he may have been busy at the first arrow): never again
  }
  get any() {
    return this.list.length > 0;
  }
  /** the arrow the army will follow first */
  get plan() {
    return this.list.find((l) => l.as === 'plan' && l.sure) || null;
  }
  tell() {
    const p = this.plan,
      k = p ? p.a * 64 + p.b : -1;
    if (k === this.was) return;
    this.was = k;
    this.G.bus.emit('board:plan', p ? { from: p.a, to: p.b, kind: this.G.pieces.at(p.a)?.kind || 'p' } : null);
    if (this.B.active) this.B.draw();
  }
  /** a line from square a to square b, or a ring around a */
  line(a, b) {
    const { pieces } = this.G,
      x0 = sqX(a),
      z0 = sqZ(a);
    if (a === b) return { a, b, ring: true, x0, z0, x1: x0, z1: z0, len: 12 * (Math.PI * 2 + 0.34) };
    let x1 = sqX(b),
      z1 = sqZ(b),
      cx = 0,
      cz = 0;
    const dx = x1 - x0,
      dz = z1 - z0,
      X = Math.abs(dx),
      Z = Math.abs(dz),
      bent = Math.round((X * Z) / (SQ * SQ)) === 2 && Math.max(X, Z) < SQ * 2.5;
    if (bent) {
      if (X > Z) {
        cx = x1;
        cz = z0;
      } else {
        cx = x0;
        cz = z1;
      }
    }
    const sx = bent ? cx : x0,
      sz = bent ? cz : z0,
      l = Math.hypot(x1 - sx, z1 - sz) || 1,
      ux = (x1 - sx) / l,
      uz = (z1 - sz) / l,
      stop = pieces.at(b) ? FREE : 0.5;
    x1 -= ux * stop;
    z1 -= uz * stop;
    const fx = bent ? cx - x0 : ux,
      fz = bent ? cz - z0 : uz,
      fl = Math.hypot(fx, fz) || 1,
      go = pieces.at(a) ? 8.6 : 0,
      X0 = x0 + (fx / fl) * go,
      Z0 = z0 + (fz / fl) * go;
    return {
      a,
      b,
      bent,
      x0: X0,
      z0: Z0,
      x1,
      z1,
      cx,
      cz,
      len: (bent ? Math.hypot(cx - X0, cz - Z0) : 0) + Math.hypot(x1 - (bent ? cx : X0), z1 - (bent ? cz : Z0)),
    };
  }
  /** the hand is on a piece of chalk: press(sq) when the right button went down there */
  press(sq) {
    const m = this.G.input.mouse;
    this.pen = { sq, at: sq, mx: m.x, my: m.y, on: false, away: false, l: null };
  }
  /** once a frame while it is your turn. true: the right button is drawing. down(): what a click of it means here, if it means something */
  update(rdt, down) {
    const { G, B } = this,
      { input } = G,
      p = this.pen;
    if (!p) return false;
    const held = input.button(2),
      sq = B.square(input.mouse.nx, input.mouse.ny);
    if (input.pressed('back') || input.device !== 'kbm') {
      this.drop();
      input.swallow();
      return true;
    }
    if (!p.on && Math.hypot(input.mouse.x - p.mx, input.mouse.y - p.my) >= PULL * Math.max(1, innerHeight / 1080) && p.sq != null) {
      p.on = true;
      B.setHover(null);
    }
    if (p.on && sq !== p.at) {
      p.at = sq;
      if (sq != null && sq !== p.sq) {
        p.away = true;
        const l = this.line(p.sq, sq),
          o = p.l;
        p.l = {
          ...l,
          id: o?.id ?? ++this.n,
          far: o ? (o.far / (o.len + 17)) * (l.len + 17) : 0,
          life: 1,
          now: o ? { x: o.now.x, z: o.now.z } : { x: l.x1, z: l.z1 },
        };
        if (!o || o.bent !== l.bent) p.l.now = { x: l.x1, z: l.z1 };
        G.bus.emit('board:draws', { from: p.sq, to: sq, len: l.len });
      } else {
        if (p.l) this.gone.push(p.l);
        p.l = null;
      }
    }
    if (held) return true;
    const l = p.l;
    this.pen = null;
    if (!p.on || p.at === p.sq) {
      if (!p.on && down) down();
      else if (!down && p.sq != null && !p.away) this.put({ ...this.line(p.sq, p.sq), id: ++this.n, far: 0, life: 1 });
      return true;
    }
    if (l) this.put(l);
    return true;
  }
  /** an arrow without a mouse: he is in the hand, and instead of sending him now it is written down */
  write(a, b) {
    const l = this.line(a, b);
    this.G.bus.emit('board:draws', { from: a, to: b, len: l.len });
    this.put({ ...l, id: ++this.n, far: 0, life: 1 });
  }
  put(l) {
    const old = this.list.findIndex((o) => o.a === l.a && o.b === l.b);
    if (old >= 0) {
      this.gone.push(this.list[old], l);
      this.list.splice(old, 1);
      this.G.bus.emit('board:wipe', { n: 1 });
      this.tell();
      return;
    }
    if (l.now) {
      l.now.x = l.x1;
      l.now.z = l.z1;
    }
    this.list.push(l);
    while (this.list.length > MAX - 1) this.gone.push(this.list.shift());
    this.G.bus.emit('board:chalk', {
      n: this.list.length,
      first: !this.G.settings.get('known')?.notes,
      from: l.a,
      to: l.b,
      ring: !!l.ring,
    });
    this.read(l);
  }
  /** who is meant by it? as: 'plan' (one of ours; sure: he has nodded) | 'fear' (one of theirs) | null: only chalk */
  async read(l) {
    const { G, B } = this,
      p = l.ring ? null : G.pieces.at(l.a);
    if (!p || p === G.pieces.hero || !G.flow?.game?.could(l.a, l.b)) return;
    if (p.side === 'b') {
      l.as = 'fear';
      const F = this.list.filter((x) => x.as === 'fear');
      if (F.length > FEARS) F[0].as = null;
      G.bus.emit('board:reads', { from: l.a, to: l.b, side: 'b', kind: p.kind });
      return;
    }
    l.as = 'plan';
    const info = B.info,
      map = info?.ask ? await info.ask(l.a).catch(() => null) : null;
    if (!this.list.includes(l) || l.sure || B.info !== info) return; // (my move was quicker: it stands all the same, and the army looks at it when the time comes)
    const o = map?.get(l.b);
    if (o && !o.ok) {
      l.as = null;
      if (B.active) {
        p.no = 0.55;
        G.bus.emit('board:refuse', { from: l.a, to: l.b, kind: p.kind, no: o.no, by: o.by, best: o.best });
      } else {
        const N = G.flow.game.notes,
          i = N.findIndex((n) => n.from === l.a && n.to === l.b);
        if (i >= 0) N.splice(i, 1);
      }
      return;
    }
    l.sure = true;
    p.thanks = 0.95;
    G.bus.emit('board:reads', { from: l.a, to: l.b, side: 'w', kind: p.kind });
    this.tell();
  }
  /** my move is made: what was only chalk is wiped, what somebody has read stands until he has gone */
  settle() {
    this.drop();
    const game = this.G.flow?.game,
      L = (as) => this.list.filter((l) => l.as === as).map((l) => ({ from: l.a, to: l.b, kind: this.G.pieces.at(l.a)?.kind }));
    if (game) {
      game.notes = L('plan');
      game.fears = L('fear');
      this.sent = true;
      this.late = false;
    }
    this.gone.push(...this.list.filter((l) => !l.as));
    this.list = this.list.filter((l) => l.as);
  }
  /** and it is my turn again: what is left of the plan is still there. What I was afraid of didn't happen */
  again() {
    if (!this.sent) return;
    this.sent = false;
    const { game } = this.G.flow,
      N = game.notes.filter((n) => {
        const p = game.at(n.from);
        return p && p.side === 'w' && !p.hero && p.kind === n.kind && game.could(n.from, n.to);
      }),
      at = (l) => (n) => n.from === l.a && n.to === l.b;
    this.list = this.list.filter((l) => {
      const stay = l.as === 'fear' ? !this.late : N.some(at(l));
      if (!stay) this.gone.push(l);
      else Object.assign(l, this.line(l.a, l.b));
      return stay;
    });
    for (const n of N)
      if (!this.list.some((l) => at(l)(n)))
        this.list.push({ ...this.line(n.from, n.to), id: ++this.n, far: 0, life: 1, as: 'plan', sure: true });
    this.tell();
  }
  /** somebody moves. Is it what I drew? */
  moved(e) {
    const { G } = this,
      room = e.during === 'fight',
      told = this.told;
    this.told = false;
    if (e.by === 'hero') return;
    if (e.side === 'b' && !room) this.late = true;
    if (e.noted || e.foreseen) {
      if (!room) this.burn(e.from, e.to);
    }
    this.list = this.list.filter((l) => {
      const off = l.a === e.from || l.a === e.captureSq;
      if (off) this.gone.push(l);
      return !off;
    });
    const w = { san: e.san, from: e.from, to: e.to, kind: e.kind, during: room ? 'room' : 'board' };
    if (e.during === 'after') return;
    /* you have fallen, and they still play what you drew: nobody says a word about it */ if (e.noted && !told)
      G.bus.emit('board:noted', w);
    if (!e.foreseen) return;
    const run = G.flow.run,
      sim = room ? G.flow.fightNow?.sim : null;
    if (sim) {
      sim.gauge = Math.min(1, sim.gauge + FORESEEN);
      G.ui.hud.note({ glyph: '!', name: `${e.san}: you saw it coming`, ent: sim.hero });
    } else {
      if (run) run.gauge = Math.min(1, (run.gauge || 0) + FORESEEN);
      G.ui.mark('!', 'You saw it coming', { x: sqX(e.to), y: 34, z: sqZ(e.to) });
    }
    G.bus.emit('board:foreseen', w);
  }
  /** it burns up in gold under the one who goes there */
  burn(a, b) {
    const i = this.list.findIndex((l) => l.a === a && l.b === b),
      l = i >= 0 ? this.list.splice(i, 1)[0] : { ...this.line(a, b), id: ++this.n, life: 1, c: [...LIT] };
    l.far = l.len + 17;
    l.t = 0;
    this.gone.push(l);
  }
  /** the chalk is laid down again, with nothing drawn */
  drop() {
    const l = this.pen?.l;
    if (l) this.gone.push(l);
    this.pen = null;
  }
  wipe(quiet = false) {
    this.drop();
    if (!this.list.length) return;
    const n = this.list.length;
    this.gone.push(...this.list);
    this.list = [];
    this.tell();
    if (!quiet) this.G.bus.emit('board:wipe', { n });
  }

  /** every frame: the strokes grow, and are wiped */
  move(rdt, fade = 1) {
    // (what burns is seen in any case: after a fight the moves are shown again while the rest of the board still sleeps)
    const { list, gone, pen, at } = this;
    if (!list.length && !gone.length && !pen?.l) {
      if (this.top.visible) this.top.visible = this.through.visible = false;
      return;
    }
    for (let i = gone.length; i--;) {
      const l = gone[i];
      if (l.t !== undefined) {
        l.t += rdt;
        l.tail = Math.max(0.01, clamp((l.t - 0.22) / 0.85) ** 1.3 * (l.len + 30));
        if (l.t > 1.15) gone.splice(i, 1);
      } else if ((l.life -= rdt / 0.2) <= 0) gone.splice(i, 1);
    }
    if (gone.some((l) => l.t !== undefined)) fade = 1;
    let n = 0;
    for (const l of [...gone, ...list, ...(pen?.l ? [pen.l] : [])]) {
      const all = l.len + (l.ring ? 0 : 17);
      l.far = Math.min(all, l.far + rdt * Math.max(210, all * 5.5));
      let x = l.x1,
        z = l.z1;
      if (l.now && l === pen?.l && !l.bent) {
        l.now.x = damp(l.now.x, x, 30, rdt);
        l.now.z = damp(l.now.z, z, 30, rdt);
        x = l.now.x;
        z = l.now.z;
      }
      const C = l.t !== undefined ? LIT : l.as === 'fear' ? THEIRS : l.as && l.sure ? OURS : INK,
        c = (l.c ||= [...C]),
        k = 1 - Math.exp(-(l.t !== undefined ? 26 : 9) * rdt);
      for (let i = 0; i < 3; i++) c[i] += (C[i] - c[i]) * k;
      const hot = l.t !== undefined ? Math.min(1, l.t * 12) : 0;
      if (n >= MAX) break;
      at[3].setXYZW(n, c[0], c[1], c[2], hot);
      at[0].setXYZW(n, l.x0, l.z0, x, z);
      at[1].setXYZW(n, l.cx || 0, l.cz || 0, l.bent ? 1 : 0, l.tail || 0);
      at[2].setXYZW(n, l.far, clamp(l.life), l.id % 9, l.ring ? 1 : 0);
      n++;
    }
    this.geo.instanceCount = n;
    for (const a of at) a.needsUpdate = true;
    const k = 1.12 / (this.G.view.look?.exposure || 1);
    this.top.visible = n > 0 && fade > 0.01;
    this.through.visible = this.top.visible;
    this.top.material.uniforms.uK.value = this.through.material.uniforms.uK.value = k;
    this.top.material.uniforms.uA.value = fade;
    this.through.material.uniforms.uA.value = 0.2 * fade;
  }
}
