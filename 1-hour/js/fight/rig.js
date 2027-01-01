// Brings a fighter to life. Chess pieces have no legs: they glide, lean, hop, twist and swing.
import * as THREE from 'three';
import { damp, clamp, lerp } from '../g.js';

// a pose: l lean forward, r roll, t twist, y hop, s squash, f forward shift, R right arm [x,y,z], L left arm, W weapon [x,y,z], h head nod
const P = (o) => Object.assign({ l: 0, r: 0, t: 0, y: 0, s: 0, f: 0, R: [0, 0, 0], L: [0, 0, 0], W: [0, 0, 0], h: 0 }, o);
const out = t => 1 - Math.pow(1 - t, 3), inn = t => t * t * t, io = t => t * t * (3 - 2 * t), lin = t => t, back = t => { t -= 1; return t * t * (2.7 * t + 1.7) + 1; };
// clips: [time 0..1, pose, ease]
export const CLIPS = {
  windup: [[0, P({})], [1, P({ l: -.22, t: -.75, s: -.1, f: -.25, R: [.5, 0, -.9], L: [.5, 0, .5] }), out]],
  windupHigh: [[0, P({})], [1, P({ l: -.38, s: .1, y: .15, R: [2.7, 0, -.2], L: [2.4, 0, .3], W: [.5, 0, 0], h: -.2 }), out]],
  windupLow: [[0, P({})], [1, P({ l: .34, s: -.24, f: -.3, R: [-.7, 0, -.3], L: [-.6, 0, .3], h: .1 }), out]],
  windupThrust: [[0, P({})], [1, P({ l: .06, t: -.95, s: -.08, f: -.35, R: [.75, 0, -.35], L: [1.2, 0, .3] }), out]],
  aim: [[0, P({})], [1, P({ l: -.04, t: -.35, R: [1.5, .2, 0], L: [1.35, -.3, 0], s: .03 }), out]],
  thrustL: [[0, P({ t: -.6, f: -.2, R: [.8, 0, -.3], L: [.7, 0, .4] })], [.32, P({ l: .3, t: .55, f: .45, R: [1.62, .1, 0], L: [-.3, 0, .5], s: .06 }), out], [1, P({ l: .1, t: .2, f: .1, R: [.9, 0, -.1] }), io]],
  thrustR: [[0, P({ t: .5, f: -.2, R: [.9, .3, .1], L: [.7, 0, .4] })], [.32, P({ l: .3, t: -.35, f: .45, R: [1.62, -.2, 0], L: [-.3, 0, .5], s: .06 }), out], [1, P({ l: .1, t: -.1, f: .1, R: [.9, 0, -.1] }), io]],
  lunge: [[0, P({ t: -.8, f: -.4, l: -.1, s: -.12, R: [.6, 0, -.5], L: [.9, 0, .4] })], [.28, P({ l: .52, t: .6, f: .8, R: [1.75, .05, 0], L: [-.9, 0, .7], s: .12, y: .12 }), out], [.6, P({ l: .45, t: .5, f: .6, R: [1.7, .05, 0], L: [-.8, 0, .6] }), lin], [1, P({}), io]],
  sweepL: [[0, P({ t: -1.05, R: [1.35, 0, -1.2], L: [.6, 0, .5], l: .05 })], [.36, P({ t: 1.05, l: .26, f: .3, R: [1.5, 0, .9], L: [-.3, 0, .8], W: [0, .2, 0] }), out], [1, P({ t: .35, l: .08, R: [.8, 0, .3] }), io]],
  sweepR: [[0, P({ t: 1.1, R: [1.4, 0, 1.0], L: [.6, 0, .5], l: .05 })], [.36, P({ t: -1.1, l: .26, f: .3, R: [1.5, 0, -1.1], L: [-.3, 0, .8], W: [0, -.2, 0] }), out], [1, P({ t: -.3, l: .08, R: [.8, 0, -.3] }), io]],
  slam: [[0, P({ l: -.38, y: .25, s: .12, R: [2.8, 0, -.1], L: [2.5, 0, .2] })], [.24, P({ l: .62, y: 0, s: -.26, f: .45, R: [.95, 0, 0], L: [.9, 0, 0], h: .3 }), inn], [.6, P({ l: .5, s: -.12, f: .35, R: [.85, 0, 0], L: [.8, 0, 0], h: .2 }), out], [1, P({}), io]],
  spin: [[0, P({ t: -1.2, R: [1.45, 0, -1.3], L: [1.2, 0, .9], s: -.08 })], [.6, P({ t: 5.6, R: [1.5, 0, -1.2], L: [1.4, 0, 1.2], l: .12, y: .15 }), io], [1, P({ t: 6.283 }), out]],
  bash: [[0, P({ t: .5, f: -.3, L: [.9, 0, .2], l: -.1 })], [.3, P({ l: .4, t: -.55, f: .6, L: [1.6, 0, -.1], R: [-.5, 0, -.5] }), out], [1, P({}), io]],
  shoot: [[0, P({ t: -.35, R: [1.5, .2, 0], L: [1.35, -.3, 0] })], [.12, P({ t: -.15, l: -.3, f: -.4, R: [1.95, .2, 0], L: [1.7, -.3, 0], s: .08 }), out], [1, P({}), io]],
  cast: [[0, P({ R: [1.2, 0, -.6], L: [1.2, 0, .6] })], [.3, P({ l: -.3, y: .35, s: .14, R: [2.9, 0, -.7], L: [2.9, 0, .7], h: -.35 }), out], [.75, P({ l: -.24, y: .3, s: .1, R: [2.8, 0, -.8], L: [2.8, 0, .8], h: -.3 }), lin], [1, P({}), io]],
  leap: [[0, P({ l: .3, s: -.3 })], [.2, P({ l: -.3, s: .24, R: [2.2, 0, -.5], L: [2.2, 0, .5] }), out], [.7, P({ l: .3, s: .12, R: [2.6, 0, -.3], L: [2.2, 0, .5] }), io], [1, P({ l: .55, s: -.32, R: [.8, 0, -.2], L: [.4, 0, .5] }), inn]],
  land: [[0, P({ l: .5, s: -.34, R: [.8, 0, -.3], L: [.3, 0, .6] })], [.4, P({ l: .2, s: .08 }), out], [1, P({}), io]],
  dash: [[0, P({ l: .2, s: -.12 })], [.2, P({ l: .62, s: .14, R: [-.9, 0, -.4], L: [-.9, 0, .4] }), out], [.75, P({ l: .5, s: .08, R: [-.7, 0, -.3], L: [-.7, 0, .3] }), lin], [1, P({}), io]],
  hit: [[0, P({ l: -.5, s: -.14, f: -.25, R: [.6, 0, -.7], L: [.6, 0, .7], h: -.3 })], [1, P({}), back]],
  hitSide: [[0, P({ l: -.2, r: .4, t: .5, s: -.1, R: [.3, 0, -.8], L: [.3, 0, .6], h: -.2 })], [1, P({}), back]],
  stagger: [[0, P({ l: -.5, s: -.1, R: [.2, 0, -.9], L: [.2, 0, .9], h: -.4 })], [.18, P({ l: .35, s: -.16, r: .12, R: [.15, 0, -.25], L: [.15, 0, .25], h: .5 }), out], [.5, P({ l: .3, s: -.12, r: -.12, R: [.1, 0, -.2], L: [.1, 0, .2], h: .45 }), io], [.8, P({ l: .34, s: -.14, r: .08, R: [.1, 0, -.2], L: [.1, 0, .2], h: .45 }), io], [1, P({}), io]],
  taunt: [[0, P({})], [.3, P({ l: -.2, R: [2.4, 0, -1], L: [.3, 0, .9], y: .1, s: .08 }), back], [.75, P({ l: -.2, R: [2.4, 0, -1], L: [.3, 0, .9], s: .05 }), lin], [1, P({}), io]],
};
const lp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function mix(a, b, k, o) { for (const n of ['l', 'r', 't', 'y', 's', 'f', 'h']) o[n] = a[n] + (b[n] - a[n]) * k; o.R = lp(a.R, b.R, k); o.L = lp(a.L, b.L, k); o.W = lp(a.W, b.W, k); return o; }

const GEO = {};
function fallback(type, color) {   // only until the real fighters are there
  const root = new THREE.Group(), white = color === 'w'; const mat = new THREE.MeshStandardMaterial({ color: white ? 0xe9dcc0 : 0x1b1a20, roughness: .35, metalness: white ? .1 : .5 });
  const h = { p: 1.7, n: 2.1, b: 2.3, r: 2.6, q: 2.6, k: 3 }[type] || 2; const add = (g, p, x, y, z) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  const base = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group(), weapon = new THREE.Group(); root.add(base, body); body.position.y = h * .42; body.add(head, armL, armR); armR.add(weapon);
  add(new THREE.CylinderGeometry(.28, .62, h * .45, 20), base, 0, h * .22, 0); add(new THREE.CylinderGeometry(.42, .26, h * .3, 16), body, 0, h * .16, 0); add(new THREE.SphereGeometry(.3, 16, 12), head, 0, 0, 0); head.position.y = h * .44;
  armL.position.set(-.46, h * .28, 0); armR.position.set(.46, h * .28, 0); add(new THREE.CapsuleGeometry(.1, .4, 4, 8), armL, 0, -.26, 0); add(new THREE.CapsuleGeometry(.1, .4, 4, 8), armR, 0, -.26, 0); weapon.position.set(0, -.55, 0); const w = add(new THREE.BoxGeometry(.08, .16, 2), weapon, 0, 0, -.8);
  let f = 0; return { root, parts: { base, body, head, armL, armR, weapon }, height: h, radius: .6, flash(v) { mat.emissive.setRGB(v, v * .9, v * .8); }, dissolve(v) { root.visible = v < .98; root.scale.setScalar(1 - v * .3); } };
}

export class Rig {
  constructor(type, color, { fighter } = {}) {
    let m = fighter;
    try { if (!m && window.G && G.pieces && G.pieces.makeFighter) m = G.pieces.makeFighter(type, color); } catch (e) { console.error('makeFighter', e); }
    this.m = m || fallback(type, color); this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner); this.inner.add(this.m.root);
    this.m.root.rotation.y = Math.PI;   // fighters look to -z; an angle of 0 in the fight looks to +z
    this.parts = this.m.parts || {}; this.rest = {};
    for (const k in this.parts) { const p = this.parts[k]; if (p && p.position) this.rest[k] = { p: p.position.clone(), r: p.rotation.clone() }; }
    this.height = this.m.height || 2; this.clip = null; this.t = 0; this.d = 1; this.hold = false; this.pose = P({}); this.cur = P({}); this.time = Math.random() * 9; this.speed = 0; this.moveLean = { x: 0, z: 0 }; this.flashV = 0; this.scale = 1; this.lift = 0; this.guard = 0; this.shudder = 0;
  }
  play(name, dur = .4, hold = false) { const c = CLIPS[name]; if (!c) return; this.clip = c; this.name = name; this.t = 0; this.d = Math.max(.05, dur); this.hold = hold; this.snap = name === 'windup' || name.startsWith('windup') || name === 'aim' ? 14 : 34; }
  stop() { this.clip = null; }
  // a chess piece that is beaten falls over. dx, dz: where to, in the room
  topple(dx, dz, dur = .8) { const a = this.root.rotation.y, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; this.tip = { x: dx * c - dz * s, z: dx * s + dz * c, t: 0, d: dur }; }
  flash(v = 1) { this.flashV = Math.max(this.flashV, v); }
  // vx, vz: speed in the room, ang: where it looks
  update(dt, vx, vz, ang, raw) {
    this.time += dt; const c = this.clip, tgt = this.pose;
    if (c) {
      this.t += dt / this.d; const t = Math.min(1, this.t); let i = 1; while (i < c.length - 1 && c[i][0] < t) i++;
      const a = c[i - 1], b = c[i]; mix(a[1], b[1], (b[2] || io)(clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]))), tgt);
      if (this.t >= 1 && !this.hold) this.clip = null;
    } else Object.assign(tgt, P({}));
    // a full turn (spin) ends where it began: don't unwind
    if (!c && this.cur.t > 3.2) this.cur.t -= 6.283;
    const k = c ? this.snap : 12; const q = 1 - Math.exp(-k * dt); mix(this.cur, tgt, q, this.cur);
    const sp = Math.hypot(vx, vz), s = Math.sin(ang), co = Math.cos(ang); const fw = vx * s + vz * co, sd = vx * co - vz * s;
    this.moveLean.x = damp(this.moveLean.x, clamp(fw * .035, -.3, .34), 10, dt); this.moveLean.z = damp(this.moveLean.z, clamp(sd * .032, -.28, .28), 10, dt); this.speed = damp(this.speed, sp, 10, dt);
    const run = clamp(this.speed / 7), b = Math.sin(this.time * 2.1) * .5 + .5, g = Math.sin(this.time * 11), u = this.cur, p = this.parts, R = this.rest;
    const bob = Math.abs(Math.sin(this.time * 9)) * .07 * run;
    if (this.shudder > 0) this.shudder = Math.max(0, this.shudder - dt);
    this.inner.position.set(this.shudder > 0 ? Math.sin(this.time * 90) * .07 : 0, u.y + bob + this.lift, 0);
    this.m.root.position.z = u.f;
    const sq = u.s + b * .012 * (1 - run); this.inner.scale.set(this.scale * (1 - sq * .5), this.scale * (1 + sq), this.scale * (1 - sq * .5));
    this.inner.rotation.set(u.l * .28 + this.moveLean.x * .75, 0, -this.moveLean.z * .8 + u.r * .4, 'YXZ');
    const set = (n, x, y, z) => { const o = p[n], r = R[n]; if (o && r) o.rotation.set(r.r.x + x, r.r.y + y, r.r.z + z); };
    // the model is turned by pi: its own forward is -z, so a lean forward is a negative turn around x
    set('body', -(u.l * .72 + this.moveLean.x * .35) + b * .015, u.t, u.r * .6 + g * .02 * run);
    set('head', -(u.h) + this.moveLean.x * .5 + u.l * .35, -u.t * .55 + Math.sin(this.time * .7) * .06 * (1 - run), 0);
    set('armR', u.R[0] + .12 * run * g + b * .05, u.R[1], -u.R[2]);
    set('armL', u.L[0] - .12 * run * g + b * .05 + this.guard * 1.25, u.L[1] - this.guard * .25, -u.L[2]);
    set('weapon', u.W[0], u.W[1], u.W[2]);
    if (this.tip) { const q = this.tip; q.t += (raw === undefined ? dt : raw) / q.d; const k = Math.min(1, q.t), e = k < .62 ? Math.pow(k / .62, 2.4) : 1 - Math.abs(Math.sin((k - .62) / .38 * Math.PI * 2)) * .13 * (1 - (k - .62) / .38), an = e * 1.5; this.inner.rotation.set(an * q.z, 0, -an * q.x, 'YXZ'); this.inner.position.y += .38 * e * this.scale; if (k > .6 && !q.hit) { q.hit = true; if (this.onFall) this.onFall(); } }
    if (this.flashV > 0) { this.flashV = Math.max(0, this.flashV - (raw === undefined ? dt : raw) * 9); if (this.m.flash) this.m.flash(this.flashV); }
  }
  dissolve(v) { if (this.m.dissolve) this.m.dissolve(v); }
}
