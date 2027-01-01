// The fight on a square: real time, seen from above at an angle. Owner: session 2. API: notes/fight-api.md
import * as THREE from 'three';
import { G, clamp, lerp, damp, angDiff, TAU, rnd, pick, emit } from '../g.js';
import { FX, COL } from './fx.js';
import { Rig } from './rig.js';
import { HERO } from './kits.js';
import { FOES, SUPPORT } from './foes.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), RAY = new THREE.Raycaster(), NDC = new THREE.Vector2();
export function* wait(t) { while (t > 0) t -= (yield) || 0; }
export const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const STATS = { dmg: 1, atkSpeed: 1, moveSpeed: 1, range: 1, heavy: 1, specialCd: 1, dashAdd: 0, dashCd: 1, maxHpAdd: 0, crit: 0, critMult: 1.8, knock: 1, taken: 1, windup: 1, allyRate: 1, perfect: 0, xray: 0 };
const STONE = { w: 0xe6d9bb, b: 0x26242c };
export const LEVEL_HP = [1, 1, 1.22, 1.45], LEVEL_DMG = [1, 1.05, 1.35, 1.65];

const css = `#fight-text{font-family:'Alegreya Sans','Marcellus',sans-serif;font-weight:800;color:#fff6e2}
.ft{position:absolute;left:0;top:0;white-space:nowrap;will-change:transform,opacity;text-shadow:0 1px 2px #000c,0 0 14px #0009;font-size:25px;letter-spacing:.01em}
.ft-crit{font-size:40px;color:#ffd27a}.ft-heal{color:#a6f0a0;font-size:26px}.ft-hero{color:#ff8d78;font-size:31px}.ft-block{color:#b9c4d6;font-size:21px;font-weight:600}
.ft-note{font-family:'Marcellus',serif;font-size:74px;color:#7fe0ff;font-weight:400}.ft-note2{font-family:'Marcellus',serif;font-size:58px;color:#ffd27a;font-weight:400}.ft-bad{font-family:'Marcellus',serif;font-size:62px;color:#ff5a44;font-weight:400}.ft-ally{color:#8fdcff;font-size:29px}
body.fighting #gl{cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44' fill='none' stroke-linecap='round'%3E%3Cg stroke='%23000' stroke-opacity='.55' stroke-width='4.4'%3E%3Ccircle cx='22' cy='22' r='11'/%3E%3Cpath d='M22 4v7M22 33v7M4 22h7M33 22h7'/%3E%3C/g%3E%3Cg stroke='%23f0d39a' stroke-width='1.9'%3E%3Ccircle cx='22' cy='22' r='11'/%3E%3Cpath d='M22 4v7M22 33v7M4 22h7M33 22h7'/%3E%3C/g%3E%3Ccircle cx='22' cy='22' r='1.8' fill='%23fff6e2'/%3E%3C/svg%3E") 22 22,crosshair}
body.fighting.pad #gl{cursor:none}`;

export class Fight {
  constructor(o) {
    this.o = o; this.time = 0; this.over = null; this.half = 11; this.timeScale = 1; this.slowT = 0; this.stopT = 0; this.tempoT = 0; this.trauma = 0; this.cameraEnabled = true; this.paused = false;
    if (!document.getElementById('fight-css')) { const s = document.createElement('style'); s.id = 'fight-css'; s.textContent = css; document.head.appendChild(s); }
    this.group = new THREE.Group(); this.group.name = 'fight'; (o.scene || G.scene).add(this.group); this.group.updateWorldMatrix(true, false); this.org = new THREE.Vector3().setFromMatrixPosition(this.group.matrixWorld);
    this.fx = new FX(this.group); this.camera = o.camera || G.camera; this.input = o.input || G.input;
    this.powers = o.powers || null; this.room = o.room || null; this.colliders = (this.room && this.room.colliders) || o.colliders || []; if (this.room && this.room.half) this.half = this.room.half - (this.room.half > 11.5 ? .5 : 0);
    this.level = o.level || 1; this.auto = !!o.auto; this.practice = !!o.practice; this.blind = !!o.blind;
    this.enemies = []; this.shots = []; this.tasks = []; this.allies = []; this.hits = 0; this.taken = 0; this.combo = 0; this.comboT = 0;
    this.ctl = { mx: 0, mz: 0, ax: 0, az: 1, aimOn: false, attack: false, attackP: false, specialP: false, dashP: false, ultP: false, supportP: false };
    const adv = o.attacker || 'hero'; this.attacker = adv;
    // the one who steps onto the square comes from its own side
    const from = o.from || { x: 0, z: 1 }; const fl = Math.hypot(from.x, from.z) || 1; const hx = from.x / fl * 6.2, hz = from.z / fl * 6.2;
    this._hero(o.hero || { type: 'p' }, hx, hz); const e = o.enemy || { type: 'p' };
    this.root = this.group; const bossy = e.boss && G.boss && G.boss.setup;
    if (!o.noEnemy && !bossy) this.main = this.spawn({ type: e.type, x: -hx * .75, z: -hz * .75, powers: e.powers || [], main: true, name: e.name, hp: e.hp, sacrifice: e.sacrifice || !!(o.contact && o.contact.sac && e.type === 'r') });
    // pawns who cover each other come together
    if (this.main) { const np = (o.support && o.support.enemy || []).filter(t => (t.type || t) === 'p').length, n = Math.min(np, e.type === 'p' ? Math.min(2, this.level) : this.level > 1 ? 1 : 0); for (let i = 0; i < n; i++) { const sd = i ? -1 : 1; this.spawn({ type: 'p', minion: true, x: clamp(-hx * .8 + sd * 4.2, -9, 9), z: clamp(-hz * .8 - (Math.abs(hx) > Math.abs(hz) ? sd * 4 : 1.5), -9, 9) }); } }
    this.support = { hero: [], enemy: [] }; this.setSupport(o.support || {});
    this.cam = { x: 0, z: 0, d: 1, look: new THREE.Vector3(), pos: new THREE.Vector3(), fov: 38, zoom: 1, zoomT: 1, kx: 0, kz: 0 };
    this.hud = {}; this.bestCombo = 0; this.enemyStrikeT = 7.5; this.introT = .55;
    if (adv === 'hero') { this.hero.ult = Math.min(1, this.hero.ult + .3); for (const s of this.enemies) this.stagger(s, 1.7, true); }
    else for (const s of this.enemies) { s.rush = true; }
    // a small arc on the floor: where you aim. Blue when a bishop's shot will follow the long diagonal
    const am = this.aimMark = new THREE.Group(), mm = this.aimMat = new THREE.MeshBasicMaterial({ color: 0xffc870, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const arc = new THREE.Mesh(new THREE.RingGeometry(1.36, 1.44, 24, 1, -Math.PI / 2 - .5, 1).rotateX(-Math.PI / 2), mm), tip = new THREE.Mesh(new THREE.CircleGeometry(.17, 3, -Math.PI / 2).rotateX(-Math.PI / 2), mm); tip.position.z = 1.68; tip.scale.x = .8; arc.renderOrder = tip.renderOrder = 3; am.add(arc, tip); am.position.y = .045; am.visible = false; this.group.add(am);
    this.frozen = false; this._cam(0, true); this._hud(); if (bossy) this.bossCtl = G.boss.setup(this, { level: this.level, contact: o.contact });
    this.powersEmit('fightstart', { f: this }); for (const e of this.enemies) { e.rig.root.position.set(e.x, e.y, e.z); e.rig.root.rotation.y = e.ang; e.rig.update(.016, 0, 0, e.ang); } this.hero.rig.root.position.set(this.hero.x, 0, this.hero.z); this.hero.rig.root.rotation.y = this.hero.ang; this.hero.rig.update(.016, 0, 0, this.hero.ang);
  }
  // the dive has landed
  begin() { this.frozen = false; this.cameraEnabled = true; this._cam(0, true); const h = this.hero, e = this.main; if (!this.auto && typeof document !== 'undefined' && document.body && document.body.classList) document.body.classList.add('fighting'); this.fx.smoke(h.x, .1, h.z, { n: 10, speed: 4 }); if (e) { this.fx.smoke(e.x, .1, e.z, { n: 12, speed: 5 }); if (this.attacker === 'hero') { if (!this.bossCtl) this.fx.text('surprised', e.x, e.rig.height * e.rig.scale + .8, e.z, { cls: 'note2', size: .6, time: 1.4 }); for (const s of this.enemies) s.rig.play('stagger', 1.6); } else e.rig.play('taunt', .5); } if (this.blind) this.ping(h.x, h.z, 1.4); }
  // where the fight camera stands right now, in world coordinates
  cameraGoal() { this._goal = this._goal || { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 38 }; const was = this.cameraEnabled; this.cameraEnabled = false; if (this.frozen) this._cam(0, true); this.cameraEnabled = was; this._goal.pos.copy(this.cam.pos); this._goal.look.copy(this.cam.look); this._goal.fov = this.cam.fov; return this._goal; }
  invulnerable(sec) { this.hero.inv = Math.max(this.hero.inv, sec); }
  get projectiles() { return this.shots; }
  // sends their bolts back where they came from
  reflect(x, z, r, angle, arc, mult = 2) { let n = 0; for (const s of this.shots) { if (s.hero) continue; const p = s.g.position; if (!this.inShape({ shape: 'cone', x, z, r, angle, arc }, p.x, p.z, .6)) continue; s.hero = true; s.by = 'hero'; s.hitSet.clear(); s.life = 2; s.dmg *= mult; s.vx *= -1.7; s.vz *= -1.7; const e = this.nearest(p.x, p.z); if (e) { const v = Math.hypot(s.vx, s.vz), a = angTo(p, e); s.vx = Math.sin(a) * v; s.vz = Math.cos(a) * v; } s.g.rotation.y = Math.atan2(s.vx, s.vz); s.kind = 'special'; this.fx.burst(p.x, 1.1, p.z, { color: 0x9fe4ff, n: 12 }); n++; } return n; }
  get stats() { return (this.powers && this.powers.stats) || STATS; }
  powersEmit(ev, d) { d.f = this; if (this.powers && this.powers.emit) { try { this.powers.emit(ev, d); } catch (e) { console.error('power ' + ev, e); } } return d; }
  sfx(name, o = {}) { const a = this.o.audio || G.audio; if (a && a.play) { try { a.play(name, { vol: o.vol === undefined ? 1 : o.vol, rate: o.rate || 1, x: o.x === undefined ? undefined : o.x + this.org.x, z: o.z === undefined ? undefined : o.z + this.org.z }); } catch {} } }
  ping(x, z, strength = 1, color) { const g = G.gfx; if (this.blind && g && g.ping) { try { g.ping(x + this.org.x, z + this.org.z, { strength, color }); } catch {} } }
  light(x, z, color, power = 60, time = .3, y = 2) { const g = G.gfx; if (g && g.light) { try { g.light(x + this.org.x, y, z + this.org.z, color instanceof THREE.Color ? color.getHex() : color, power, 14, time); } catch {} } }
  shake(a) { this.trauma = Math.min(1, this.trauma + a * .75); }
  kick(x, z, a = .5) { this.cam.kx += x * a; this.cam.kz += z * a; }
  hitstop(s) { this.stopT = Math.max(this.stopT, s); }
  slowmo(scale, sec) { this.timeScale = scale; this.slowT = sec; }
  burst(x, y, z, o) { this.fx.burst(x, y, z, o); }
  shock(x, z, o) { this.fx.shock(x, z, o); }
  task(gen) { this.tasks.push(gen); return gen; }

  // ---------- people ----------
  _hero(def, x, z) {
    const kit = HERO[def.type] || HERO.p, rig = new Rig(def.type, 'w'); this.group.add(rig.root);
    const maxHp = (def.maxHp || kit.hp) + 0; this.kit = kit;
    this.hero = { isHero: true, type: def.type, side: 'hero', x, z, vx: 0, vz: 0, kx: 0, kz: 0, ang: Math.atan2(-x, -z), radius: kit.radius, hp: def.hp === undefined ? maxHp : Math.min(def.hp, maxHp), maxHp, shield: 0, inv: .4, rig, act: null, lock: 0, dashN: 1 + this.stats.dashAdd, dashCdT: 0, dashT: 9, dashing: 0, dx: 0, dz: 0, firstDash: true, specialT: 0, ult: def.ult || 0, step: 0, stepT: 0, status: {}, dead: false, riposte: 0, mass: 1, stepAcc: 0, y: 0 };
  }
  // def: {type, x, z, hp, radius, scale, brain, name, boss, powers}
  spawn(def) {
    const kit = Object.assign({}, FOES[def.type] || FOES.p, def.kit || {}); const rig = def.rig || new Rig(def.type, def.color || 'b', { fighter: def.fighter }); rig.scale = def.scale || kit.scale || 1; this.group.add(rig.root);
    const hp = def.hp || Math.round(kit.hp * (LEVEL_HP[this.level] || 1.4) * (def.minion ? .45 : 1));
    const s = Object.assign({ status: {}, dead: false, side: 'enemy', type: def.type, name: def.name || kit.name, kit, boss: !!def.boss, main: !!def.main, minion: !!def.minion, x: def.x || 0, z: def.z || 0, vx: 0, vz: 0, kx: 0, kz: 0, ang: 0, hp, maxHp: hp, radius: def.radius || kit.radius * rig.scale, mass: def.mass || kit.mass || 1, poise: def.poise || kit.poise, maxPoise: def.poise || kit.poise, rig, turn: kit.turn || 5, state: 'idle', guard: null, inv: 0, teles: [], powers: def.powers || [], y: 0, stagT: 0, open: 0, sacrifice: !!def.sacrifice, tx: 0, tz: 0, stepAcc: 0 }, def.data || {});
    s.ang = angTo(s, this.hero || { x: 0, z: 5 }); s.brain = def.brain || kit.brain; this.enemies.push(s); s.gen = null; if (kit.init) kit.init(this, s);
    for (const p of s.powers) if (ENEMY_POWERS[p] && ENEMY_POWERS[p].init) ENEMY_POWERS[p].init(this, s);
    return s;
  }
  nearest(x, z, max = 99) { let b = null, bd = max; for (const e of this.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - x, e.z - z) - e.radius; if (d < bd) { bd = d; b = e; } } return b; }

  blocked(x, z, r = .6) { for (const c of this.colliders) { if (c.off) continue; if (c.r !== undefined ? Math.hypot(x - c.x, z - c.z) < c.r + r : (Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r)) return true; } return Math.abs(x) > this.half - r || Math.abs(z) > this.half - r; }
  // furniture breaks when something heavy goes through it. Big stone does not
  smash(c, kx = 0, kz = 0) {
    if (c.off) return true; const g = this.room && this.room.group, R = c.r !== undefined ? c.r : Math.max(c.hx, c.hz); if (!g || c.solid || (c.r !== undefined ? c.r > 1.25 : c.hx * c.hz > 2.3) || Math.abs(c.x) > this.half - .6 || Math.abs(c.z) > this.half - .6) return false;
    c.off = true; const RR = (R + .75) * (R + .75); let top = 1;
    g.traverse(m => { const a = m.geometry && m.geometry.attributes; if (!a) return; if (a.o && a.o.isInstancedBufferAttribute) { const o = a.o.array; let any = false; for (let i = 0; i < o.length; i += 4) { const x = o[i] - c.x, z = o[i + 2] - c.z; if (x * x + z * z < RR) { o[i + 3] = 0; any = true; } } if (any) { a.o.needsUpdate = true; this.fx.smoke(c.x, 1.6, c.z, { color: 0x555555, n: 5, up: 3, speed: 1 }); } return; }
      if (!a.aP || !a.aQ || !a.position) return; const A = a.aP.array, B = a.aQ.array, p = a.position.array, n = a.position.count; let lo = 1e9, hi = -1; for (let i = 0; i < n; i++) { const q = B[i * 4 + 1]; if (q > .5 && q < 1.5) continue; const px = A[i * 4], pz = A[i * 4 + 2], x = px - c.x, z = pz - c.z; if (x * x + z * z > RR || Math.abs(px) > this.half - .9 || Math.abs(pz) > this.half - .9) continue; if (p[i * 3 + 1] > top) top = p[i * 3 + 1]; p[i * 3 + 1] = -70; if (i < lo) lo = i; if (i > hi) hi = i; }
      if (hi >= 0) { a.position.addUpdateRange(lo * 3, (hi - lo + 1) * 3); a.position.needsUpdate = true; } });
    const y = Math.min(1.6, top * .5); this.fx.chips(c.x, y, c.z, { n: 16, color: 0x5a3a22, speed: 6, up: 8, size: .3, dirX: kx * .8, dirZ: kz * .8, life: 6 }); this.fx.chips(c.x, y, c.z, { n: 6, color: 0xc08f45, speed: 7, up: 8, size: .16, dirX: kx * .6, dirZ: kz * .6, life: 5 }); this.fx.smoke(c.x, .5, c.z, { n: 9, size: 1.1, speed: 4 }); this.fx.burst(c.x, y, c.z, { color: 0xffc070, n: 12, speed: 8 });
    this.sfx('shatter', { x: c.x, z: c.z, vol: .6, rate: rnd(1.25, 1.5) }); this.shake(.28); this.ping(c.x, c.z, 1, 0xffd0a0); this.hero.ult = Math.min(1, this.hero.ult + .04); this.broken = (this.broken || 0) + 1; return true;
  }
  // what a blow does to the room
  hitRoom(o, heavy) { for (const c of this.colliders) { if (c.off || (c.r === undefined ? !this.inShape(o, c.x, c.z, Math.min(c.hx, c.hz)) : !this.inShape(o, c.x, c.z, c.r))) continue; const a = angTo(o, c); if (heavy || (c.hits = (c.hits || 0) + 1) >= 2) this.smash(c, Math.sin(a), Math.cos(a)); else { this.fx.chips(c.x, .8, c.z, { n: 4, color: 0x5a3a22, size: .14 }); this.sfx('hit', { x: c.x, z: c.z, vol: .5, rate: .7 }); } } }
  // ---------- areas ----------
  inShape(o, x, z, r = .5) {
    const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz), R = r * .7;
    if (o.shape === 'circle') return l < o.r + R;
    if (o.shape === 'ring') return Math.abs(l - o.r) < o.width / 2 + R;
    const s = Math.sin(o.angle || 0), c = Math.cos(o.angle || 0);
    if (o.shape === 'line') { const u = dx * s + dz * c, v = dx * c - dz * s; return u > -R && u < o.len + R && Math.abs(v) < o.width / 2 + R; }
    if (o.shape === 'cone') return l < o.r + R && (l < r || Math.abs(angDiff(o.angle || 0, Math.atan2(dx, dz))) < o.arc / 2 + Math.asin(Math.min(1, R / l)));
    return false;
  }
  telegraph(o) {
    const time = (o.time || .6) * (o.by === 'hero' || o.ally ? 1 : this.stats.windup * (o.from && o.from.hurry || 1)); const t = this.fx.telegraph(Object.assign({}, o, { time, color: o.color || (o.by === 'hero' || o.ally ? COL.ally : COL.danger) })); t.time = time; t.dur = time;
    if (o.from && o.from.teles) o.from.teles.push(t); t.enemy = !(o.by === 'hero' || o.ally); (this.warn = this.warn || []).push(t);
    if (!o.quiet) this.sfx('telegraph', { x: o.x, z: o.z, vol: o.vol || .5 }); if (this.blind && t.enemy) this.ping(o.x, o.z, .7, 0xff3a22); return t;
  }
  // hits what stands in the shape now (or after o.delay, with a warning)
  strike(o) {
    if (o.delay) { const t = this.telegraph(Object.assign({}, o, { time: o.delay })); const self = this; this.task(function* () { yield* wait(t.dur); if (!self.over) { t.flash(); self.strike(Object.assign({}, o, { delay: 0 })); } else t.cancel(); }()); return t; }
    const hero = o.by === 'hero' || o.ally; let n = 0; if (o.heavy || o.dmg >= 18) this.hitRoom(o, true);
    if (hero) { for (const e of this.enemies) if (!e.dead && this.inShape(o, e.x, e.z, e.radius)) { const a = o.angle !== undefined && o.shape !== 'circle' ? o.angle : angTo(o, e); if (this.hurt(e, o.dmg, Object.assign({}, o, { ox: o.x, oz: o.z, kx: Math.sin(a), kz: Math.cos(a) }))) n++; } }
    else if (this.inShape(o, this.hero.x, this.hero.z, this.hero.radius)) { const h = this.hero, a = o.angle !== undefined && o.shape === 'line' ? o.angle : angTo(o, h); if (this.hurtHero(o.dmg, Object.assign({}, o, { kx: Math.sin(a), kz: Math.cos(a) }))) n++; }
    if (o.sfx) this.sfx(o.sfx, { x: o.x, z: o.z, vol: o.vol || 1 }); return n;
  }
  projectile(o) {
    const g = new THREE.Group(), col = o.color instanceof THREE.Color ? o.color : new THREE.Color(o.color || (o.by === 'hero' || o.ally ? 0xffd890 : 0xff4a20)); const r = o.r || .3;
    const m = new THREE.Mesh(Fight.shotGeo || (Fight.shotGeo = new THREE.OctahedronGeometry(1, 1)), shotMat(col)); m.scale.set(r * .75, r * .75, r * (o.stretch || 2.6)); g.add(m); const halo = new THREE.Mesh(Fight.haloGeo || (Fight.haloGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), haloMat(col)); halo.scale.set(r * 6, 1, r * 9); halo.position.y = -.2; halo.renderOrder = 6; g.add(halo);
    g.position.set(o.x, o.y || 1.05, o.z); g.rotation.y = o.angle; this.group.add(g);
    const s = Object.assign({ g, vx: Math.sin(o.angle) * o.speed, vz: Math.cos(o.angle) * o.speed, t: 0, life: o.life || 2.5, r, hitSet: new Set(), hero: o.by === 'hero' || !!o.ally, col, tr: 0 }, o); this.shots.push(s); return s;
  }

  // ---------- damage ----------
  hurt(t, dmg, o = {}) {
    if (t === this.hero || t.isHero) return this.hurtHero(dmg, o);
    if (t.dead || this.over || (t.inv > 0 && !o.force)) return false;
    const st = this.stats, proc = !!o.proc, h = this.hero; let crit = false;
    if (!proc && !o.ally) {
      dmg *= st.dmg * (o.kind === 'special' ? st.heavy : 1); crit = Math.random() < st.crit + (h.riposte > 0 ? 1 : 0) || !!o.crit; if (crit && h.riposte > 0) h.riposte = 0;
      const d = this.powersEmit('beforehit', { target: t, dmg, kind: o.kind || 'light', crit, x: t.x, z: t.z }); dmg = d.dmg; crit = d.crit; if (crit) dmg *= st.critMult;
    }
    const w = o.heavy || o.kind === 'special' || crit ? 1 : (o.w === undefined ? .35 : o.w);
    if (t.guard && !o.force && !st.xray && !proc) {
      const g = t.guard(this, t, o); if (g < 1) {
        dmg *= g; t.poise -= (o.poise || 14) * 1.15; const bx = t.x - Math.sin(angTo(h, t)) * t.radius, bz = t.z - Math.cos(angTo(h, t)) * t.radius;
        this.fx.burst(bx, 1.1, bz, { color: 0xbcd4ff, n: 12, speed: 8, size: .06 }); this.sfx('parry', { x: t.x, z: t.z, vol: .8, rate: rnd(.9, 1.1) }); this.fx.text('blocked', t.x, t.rig.height + .4, t.z, { cls: 'block' }); this.hitstop(.045); this.shake(.12); t.rig.shudder = .12; if (!o.ranged) { h.kx -= Math.sin(h.ang) * 5; h.kz -= Math.cos(h.ang) * 5; }
        if (t.poise <= 0) { this.fx.chips(bx, 1.1, bz, { color: 0x3a3844, n: 9 }); this.fx.text('guard broken', t.x, t.rig.height + 1, t.z, { cls: 'crit', size: .75, time: 1.1 }); this.stagger(t, 2); }
        if (dmg < 1) return true;
      }
    }
    if (t.status.expose > 0) dmg *= 1.4; if (t.open > 0 || t.state === 'stagger') dmg *= 1.25; if (t.armor) dmg *= t.armor;
    if (t.onHurt) { const r = t.onHurt(this, t, dmg, o); if (typeof r === 'number') dmg = r; }
    dmg = Math.max(1, Math.round(dmg)); t.hp -= dmg; t.lastHit = this.time; if (this.blind) this.ping(t.x, t.z, .8, 0xffc070);
    const kx = o.kx || 0, kz = o.kz || 0, kn = (o.knock === undefined ? 3 : o.knock) * st.knock / t.mass; if (!t.anchored) { t.kx += kx * kn; t.kz += kz * kn; }
    t.rig.flash(proc ? .2 : lerp(.34, .6, w)); const py = Math.min(1.5, t.rig.height * .5);
    if (!proc) {
      this.combo++; this.comboT = 2.2; this.hits++; h.ult = Math.min(1, h.ult + (o.ally ? .02 : .035 + w * .03)); this.hitstop(o.ally ? .05 : lerp(.035, .1, w) * (crit ? 1.25 : 1)); this.shake(lerp(.14, .42, w)); this.kick(kx, kz, .12 + w * .3);
      this.fx.burst(t.x - kx * t.radius * .6, py, t.z - kz * t.radius * .6, { color: crit ? COL.gold : COL.white, n: Math.round(lerp(9, 24, w)), speed: lerp(8, 15, w), dirX: kx * .9, dirZ: kz * .9, spread: .55 });
      this.fx.chips(t.x, py, t.z, { color: STONE.b, n: Math.round(lerp(2, 7, w)), speed: lerp(3, 7, w), dirX: kx, dirZ: kz, size: lerp(.12, .24, w) });
      if (w > .6) this.fx.shock(t.x, t.z, { r: 2.3, w: .5, color: crit ? COL.gold : COL.white, time: .26, y: .9 }); this.light(t.x, t.z, crit ? COL.gold : COL.white, lerp(8, 26, w), .16);
      this.sfx(w > .6 ? 'hit-heavy' : 'hit', { x: t.x, z: t.z, vol: .9, rate: rnd(.92, 1.1) }); if (this.input && this.input.rumble) this.input.rumble(w * .6, .35, 60 + w * 80);
      if (t.state !== 'stagger' && !t.armored) { if (w > .6 || (t.kit.light && Math.random() < .5)) t.rig.play(Math.random() < .5 ? 'hit' : 'hitSide', .28); else t.rig.shudder = .1; }
      if (!t.armored || w > .6) t.poise -= (o.poise || 12) * (t.state === 'stagger' ? 0 : 1);
    }
    this.fx.text(String(dmg) + (crit ? '!' : ''), t.x + rnd(-.5, .5), t.rig.height * t.rig.scale + .3, t.z, { cls: o.ally ? 'ally' : crit ? 'crit' : 'num', size: clamp(.72 + dmg / 55, .75, 1.5), color: o.color && proc ? (typeof o.color === 'number' ? '#' + o.color.toString(16).padStart(6, '0') : '') : '' });
    if (!proc && !o.ally) this.powersEmit('hit', { target: t, dmg, kind: o.kind || 'light', crit, x: t.x, z: t.z });
    if (t.hp <= 0) { if (t.onDeath && t.onDeath(this, t)) { t.hp = Math.max(t.hp, 1); } else this.kill(t, kx, kz); }
    else if (t.poise <= 0 && t.state !== 'stagger') this.stagger(t, t.kit.stagTime || 1.6);
    return true;
  }
  stagger(t, sec, quiet) {
    if (t.dead) return; this.stopBrain(t); t.state = 'stagger'; t.stagT = sec; if (!quiet) t.maxPoise *= 1.3; t.poise = t.maxPoise; t.guardUp = false; t.rig.guard = 0; t.rig.play('stagger', sec); t.y = 0; t.anchored = false; t.armored = false;
    if (!quiet) { this.sfx('parry', { x: t.x, z: t.z, rate: .6 }); this.fx.shock(t.x, t.z, { r: 3.6, color: COL.gold }); this.hitstop(.09); this.shake(.3); }
  }
  stopBrain(t) { if (t.gen) { try { t.gen.return(); } catch {} t.gen = null; } for (const x of t.teles) if (!x.dead && !x.fade) x.cancel(); t.teles.length = 0; t.vx = t.vz = 0; if (t.onStop) { t.onStop(); t.onStop = null; } }
  status(t, kind, sec, n = 1) { if (!t || t.dead) return; if (t.boss && kind === 'pin') sec *= .35; if (kind === 'poison') { const p = t.status.poison || (t.status.poison = { t: 0, n: 0, tick: 0 }); p.t = Math.max(p.t, sec); p.n = Math.min(12, p.n + n); } else t.status[kind] = Math.max(t.status[kind] || 0, sec); }
  heal(n) { const h = this.hero; if (h.dead) return; n = Math.round(Math.min(n, h.maxHp - h.hp)); if (n <= 0) return; h.hp += n; this.fx.text('+' + n, h.x, 2.6, h.z, { cls: 'heal' }); this.fx.motes(h.x, .5, h.z, { color: 0x9cf08c, n: 10 }); }
  shield(n) { this.hero.shield = Math.max(this.hero.shield, 0) + n; this.fx.motes(this.hero.x, .6, this.hero.z, { color: 0x9cd0ff, n: 8 }); }
  _mood(on) { const g = G.gfx; if (!g || !g.mood || !(g.moods && g.moods.tempo)) return; if (on) { this.wasMood = g.moodName && g.moodName !== 'tempo' ? g.moodName : this.bossCtl ? 'boss' : 'fight'; g.mood('tempo', .12); } else if (g.moodName === 'tempo') g.mood(this.wasMood || 'fight', .35); }
  resetDash() { const h = this.hero; h.dashN = Math.min(1 + this.stats.dashAdd, h.dashN + 1); }
  resetSpecial(fr) { this.hero.specialT = Math.max(0, this.hero.specialT - this.kit.special.cd * fr); }
  perfect(o = {}) {
    const h = this.hero; if (h.perfT > this.time) return; h.perfT = this.time + .6; h.riposte = 1.6; h.ult = Math.min(1, h.ult + .2); this.slowmo(.28, .42); this.fx.text('!!', h.x, 2.9, h.z, { cls: 'note', time: 1, rise: 1.1, vx: .01 });
    this.fx.shock(h.x, h.z, { r: 5.5, color: 0x7fe0ff, time: .55 }); this.fx.motes(h.x, .6, h.z, { color: 0x7fe0ff, n: 16, rise: 3 }); this.light(h.x, h.z, 0x7fe0ff, 70, .4); this.sfx('perfect', { x: h.x, z: h.z, vol: .9 }); this.perfects = (this.perfects || 0) + 1; this.powersEmit('perfect', { x: h.x, z: h.z }); emit('perfect', {}); if (G.audio && G.audio.say && Math.random() < .2) try { G.audio.say('perfect', {}); } catch {}
  }
  hurtHero(dmg, o = {}) {
    const h = this.hero; if (h.dead || this.over) return false;
    if (h.dashing > 0 || h.dashT < .24 + this.stats.perfect) { if (h.dashT < .26 + this.stats.perfect) this.perfect(o); return false; }
    if (h.inv > 0) return false; dmg *= this.stats.taken * (LEVEL_DMG[this.level] || 1); if (h.guardMul) dmg *= h.guardMul; if (this.auto && this.skill === undefined) dmg *= .55;
    const d = this.powersEmit('hurt', { from: o.from, dmg, cancel: false }); if (d.cancel) { h.inv = .35; return false; } dmg = Math.max(1, Math.round(d.dmg));
    if (h.shield > 0) { const a = Math.min(h.shield, dmg); h.shield -= a; dmg -= a; this.fx.burst(h.x, 1, h.z, { color: 0x9cd0ff, n: 10 }); if (dmg <= 0) { this.sfx('parry', { x: h.x, z: h.z }); h.inv = .3; return true; } }
    if (o.from && o.from.venom) h.venomT = 3; h.hp -= dmg; this.taken += dmg; h.inv = .62; const big = dmg >= 20, kx = o.kx || 0, kz = o.kz || 0, kn = o.knock === undefined ? 7 : o.knock; h.kx += kx * kn; h.kz += kz * kn; this.combo = 0;
    if (!h.guardMul) { this.stopHero(); h.rig.play('hit', big ? .42 : .28); h.lock = big ? .26 : .14; h.lockKind = 'hurt'; } h.rig.flash(.34); this.hitstop(big ? .13 : .075); this.shake(big ? .8 : .45); this.kick(kx, kz, big ? 1 : .5);
    this.fx.burst(h.x, 1, h.z, { color: 0xff5a38, n: big ? 26 : 14, speed: 11, dirX: kx, dirZ: kz, spread: .6 }); this.fx.chips(h.x, 1, h.z, { color: STONE.w, n: big ? 9 : 4, speed: 5, dirX: kx, dirZ: kz, size: .18 }); this.fx.text('-' + dmg, h.x, 2.4, h.z, { cls: 'hero' }); if (big) this.fx.text('??', h.x + .8, 3, h.z, { cls: 'bad', time: .9, rise: .8 });
    this.sfx('hurt', { x: h.x, z: h.z, vol: big ? 1 : .8, rate: big ? .85 : 1 }); if (big) this.sfx('hit-heavy', { x: h.x, z: h.z, vol: .7, rate: .8 }); const g = G.gfx; if (g && g.aberration) try { g.aberration(big ? 1 : .5); } catch {}
    if (this.input && this.input.rumble) this.input.rumble(big ? 1 : .6, .6, big ? 260 : 150); emit('herohurt', { dmg, hp: h.hp, big, from: o.from }); if (this.blind) this.ping(h.x, h.z, .8, 0xff4020);
    if (h.hp <= 0) {
      const l = this.powersEmit('lethal', { from: o.from, cancel: false }); if (l.cancel) { if (h.hp < 1) h.hp = 1; h.inv = 1.4; }
      else if (this.practice) { h.hp = Math.round(h.maxHp * .5); h.inv = 1.5; this.fx.text('practice', h.x, 3, h.z, { cls: 'heal' }); }
      else if (this.auto) { h.hp = Math.round(h.maxHp * .35); h.inv = 1.5; }
      else { h.hp = 0; this.heroDies(kx, kz); }
    }
    return true;
  }
  kill(t, kx = 0, kz = 0) {
    if (t.dead) return; t.dead = true; t.hp = 0; this.stopBrain(t); this.powersEmit('kill', { target: t }); for (const p of t.powers) if (ENEMY_POWERS[p] && ENEMY_POWERS[p].death) ENEMY_POWERS[p].death(this, t);
    if (t.onDie) t.onDie(t); const last = !this.bossCtl && !this.enemies.some(e => !e.dead && !e.minion); const big = last || t.boss;
    this.fx.chips(t.x, t.rig.height * .5, t.z, { color: STONE.b, n: big ? 22 : 12, speed: 9, up: 9, size: .3, dirX: kx * .5, dirZ: kz * .5, life: 4 }); this.fx.burst(t.x, 1.2, t.z, { color: 0xff7a30, n: 40, speed: 16, up: 9, life: .8, size: .12 }); this.fx.smoke(t.x, .8, t.z, { color: 0x3a3436, n: 14, size: 1.5, speed: 5 }); this.fx.shock(t.x, t.z, { r: big ? 9 : 5, color: 0xffb060, time: .7, w: 1.8 }); this.light(t.x, t.z, 0xff9a50, 160, .6); this.sfx('shatter', { x: t.x, z: t.z }); this.shake(big ? .9 : .5); if (this.blind) this.ping(t.x, t.z, 1.6, 0xffb060);
    // the body falls over, glows through its cracks and is gone
    const rig = t.rig, self = this; rig.topple(kx || rnd(-1, 1), kz || rnd(-1, 1), big ? .75 : .5); rig.onFall = () => { self.shake(big ? .5 : .25); self.fx.smoke(t.x + kx, .1, t.z + kz, { n: big ? 14 : 7, size: 1.2, speed: 4 }); self.sfx('slam', { x: t.x, z: t.z, vol: .7, rate: 1.1 }); self.fx.crack(t.x + kx * 1.2, t.z + kz * 1.2, 2.6); }; (this.bodies = this.bodies || []).push({ rig, t: 0, l: big ? 1.7 : 1.1, a: t.ang });
    if (last) {
      for (const e of this.enemies) if (!e.dead) { e.minion = false; this.kill(e, 0, 0); } for (const s of this.shots) if (!s.hero) s.life = 0; for (const w of this.warn || []) if (!w.dead) w.cancel();
      if (!this.o.manualEnd) this.finish(true); else if (this.o.onLast) this.o.onLast(t);
    } else this.hitstop(.08);
  }
  finish(won) {
    if (this.over) return; const h = this.hero; if (this.tempoT > 0) { this.tempoT = 0; this._mood(false); emit('tempo', { on: false }); } this.over = { won, t: 0, hitless: this.taken === 0 }; if (typeof document !== 'undefined' && document.body && document.body.classList) document.body.classList.remove('fighting'); this.stopHero(); h.inv = 9; this.slowmo(won ? .18 : .22, won ? 1 : 1.6); this.hitstop(.16); this.cam.zoomT = won ? .7 : .58; if (won && G.gfx && G.gfx.flash) try { G.gfx.flash(0xfff0d0, .3); } catch {}
    if (won) { this.fx.text(this.over.hitless ? '!!' : '!', h.x, 3.1, h.z, { cls: this.over.hitless ? 'note' : 'note2', time: 1.8, rise: .8, vx: .01 }); }
    this.powersEmit('fightend', { win: won, hitless: this.over.hitless });
    for (const w of this.warn || []) if (!w.dead && w.fade === undefined) w.cancel(); for (const s of this.shots) if (!s.hero) s.life = Math.min(s.life, .05); this.cam.lowT = 1;
  }
  heroDies(kx, kz) { const h = this.hero; h.dead = true; this.stopHero(); h.rig.stop(); h.rig.topple(kx || .3, kz || 1, 1.15); h.rig.onFall = () => { this.shake(.35); this.fx.smoke(h.x, .1, h.z, { n: 12, speed: 3 }); this.sfx('crown-fall', { x: h.x, z: h.z }); }; this.fx.chips(h.x, 1, h.z, { color: STONE.w, n: 26, speed: 6, up: 8, size: .26, dirX: kx, dirZ: kz, life: 5 }); this.sfx('shatter', { x: h.x, z: h.z, rate: .7 }); this.finish(false); }

  // ---------- hero ----------
  stopHero() { const h = this.hero; if (h.act) { try { h.act.return(); } catch {} h.act = null; } h.guardMul = 0; h.y = 0; h.free = true; h.canChain = true; }
  readInput() {
    const c = this.ctl, i = this.input, h = this.hero; if (!i || this.auto) return;
    c.mx = i.move.x; c.mz = i.move.y === undefined ? i.move.z : i.move.y; c.attack = i.down('attack'); c.attackP = i.peek ? i.peek('attack', .16) : i.pressed('attack');
    c.dashP = i.peek('dash', .16); c.specialP = i.peek('special', .16); c.ultP = i.pressed('ult'); c.supportP = i.pressed('support');
    if (i.device === 'pad') {
      const l = Math.hypot(c.mx, c.mz); c.aimOn = !!i.aim.on; if (i.aim.on) { c.ax = i.aim.x; c.az = i.aim.y === undefined ? i.aim.z : i.aim.y; if (h.type === 'b' || h.type === 'q') c.attack = c.attack || false; } else if (l > .2) { c.ax = c.mx / l; c.az = c.mz / l; }
    } else {
      NDC.set(i.mouse.x, i.mouse.y); RAY.setFromCamera(NDC, this.camera); const r = RAY.ray; if (r.direction.y < -.01) { const t = (this.org.y + .8 - r.origin.y) / r.direction.y; const x = r.origin.x + r.direction.x * t - this.org.x - h.x, z = r.origin.z + r.direction.z * t - this.org.z - h.z, l = Math.hypot(x, z); if (l > .3) { c.ax = x / l; c.az = z / l; c.aimD = l; } } c.aimOn = true;
    }
  }
  used(a) { if (this.auto) { this.ctl[a + 'P'] = false; return; } if (this.input) this.input.pressed(a, .3); }
  // where a blow should go: at the mouse, but it leans to an enemy who is nearly there
  aimAngle(reach = 4, soft = .6) {
    const h = this.hero, c = this.ctl; let a = Math.atan2(c.ax, c.az), best = null, bs = 9; const s = !c.aimOn ? 1.25 : soft;
    for (const e of this.enemies) { if (e.dead) continue; const d = dist(h, e) - e.radius; if (d > reach + 3) continue; const da = Math.abs(angDiff(a, angTo(h, e))); if (da < s + e.radius / Math.max(1, d + e.radius) && da + d * .08 < bs) { bs = da + d * .08; best = e; } }
    if (best) a = angTo(h, best); this.aimT = best; return a;
  }
  _dash() {
    const h = this.hero, c = this.ctl, k = this.kit; this.stopHero(); let x = c.mx, z = c.mz, l = Math.hypot(x, z); if (l < .15) { x = c.ax; z = c.az; l = 1; } x /= l; z /= l;
    if (k.dash.snap) { const st = Math.PI / 4, a = Math.round(Math.atan2(x, z) / st) * st; x = lerp(x, Math.sin(a), .5); z = lerp(z, Math.cos(a), .5); }
    let D = k.dash.dist; if (h.firstDash && h.type === 'p') { D *= 1.55; this.fx.motes(h.x, .4, h.z, { color: COL.gold, n: 10 }); } h.firstDash = false;   // a pawn's first step may be a double one
    h.dashing = h.dashD = k.dash.time * (D / k.dash.dist > 1.2 ? 1.25 : 1); h.dashV = D / h.dashD; h.dx = x; h.dz = z; h.dashT = 0; h.dashN--; h.lock = 0; h.dashSet = new Set(); if (h.dashCdT <= 0) h.dashCdT = k.dash.cd * this.stats.dashCd;
    h.rig.play('dash', h.dashD + .14); this.sfx('dash', { x: h.x, z: h.z, vol: .8, rate: rnd(.95, 1.08) }); this.fx.smoke(h.x, .2, h.z, { n: 6, size: .8, speed: 2.5, dirX: -x * .5, dirZ: -z * .5, color: 0xb8a98c }); this.fx.thrust(h.x, h.z, Math.atan2(x, z), D * 1.05, { width: 1.5, color: 0xcfae78, time: .34, y: .45 }); this.ping(h.x, h.z, .5); this.powersEmit('dash', { x: h.x, z: h.z, dx: x, dz: z });
  }
  _heroUpdate(dt) {
    const h = this.hero, c = this.ctl, k = this.kit, st = this.stats; h.dashT += dt; h.inv -= dt; h.riposte -= dt; h.specialT = Math.max(0, h.specialT - dt); h.stepT -= dt; h.lock -= dt; if (h.stepT <= 0) h.step = 0;
    const max = 1 + st.dashAdd; if (h.dashN < max) { h.dashCdT -= dt; if (h.dashCdT <= 0) { h.dashN++; h.dashCdT = k.dash.cd * st.dashCd; } }
    if (h.dead || this.over) { h.vx = damp(h.vx, 0, 8, dt); h.vz = damp(h.vz, 0, 8, dt); if (this.over && this.over.cheer) h.ang += angDiff(h.ang, .35) * (1 - Math.exp(-7 * (this.raw || dt))); return; }
    if (h.dashing > 0) { h.dashing -= dt; h.vx = h.dx * h.dashV; h.vz = h.dz * h.dashV; for (const e of this.enemies) if (!e.dead && !h.dashSet.has(e) && dist(h, e) < e.radius + h.radius + .5) { h.dashSet.add(e); this.powersEmit('dashthrough', { target: e }); } if (h.dashing <= 0) { h.vx *= .3; h.vz *= .3; } }
    if (c.dashP && h.dashN > 0 && h.dashing <= 0 && h.lock <= 0 && !h.noCancel) { this.used('dash'); this._dash(); return; }
    if (c.ultP && h.ult >= 1 && this.tempoT <= 0) { h.ult = 0; this.tempoT = 3.2; this.sfx('clock-press', { vol: 1 }); this.sfx('bell', { vol: .5, rate: .7 }); this.fx.shock(h.x, h.z, { r: 15, color: 0x9fd8ff, time: 1, w: 3 }); this.fx.text('tempo', h.x, 3, h.z, { cls: 'note', size: .8, time: 1.2 }); this.light(h.x, h.z, 0x9fd8ff, 60, .7); this.shake(.3); this._mood(true); emit('tempo', { on: true }); }
    if (c.supportP) this.callAlly();
    if (h.act) { const r = h.act.next(dt); if (r.done) { h.act = null; h.free = true; h.guardMul = 0; } }
    if (h.lock <= 0 && h.dashing <= 0 && (!h.act || h.canChain)) {
      if (c.specialP && h.specialT <= 0) { this.used('special'); this.stopHero(); h.specialT = k.special.cd * st.specialCd; h.free = false; h.canChain = false; h.act = k.special.run(this, h); h.act.next(0); }
      else if (c.attackP || c.attack) { this.used('attack'); this.stopHero(); h.free = false; h.canChain = false; const steps = k.attack, s = steps[h.step % steps.length]; h.stepIx = h.step % steps.length; h.step++; h.act = s.run ? s.run(this, h, s) : melee(this, h, s); h.act.next(0); }
    }
    if (h.dashing <= 0) {
      const sp = k.speed * st.moveSpeed * (h.free === false ? (h.slow === undefined ? .25 : h.slow) : 1) * (h.lock > 0 ? .15 : 1) * (this.tempoT > 0 ? 1.12 : 1); h.vx = damp(h.vx, c.mx * sp, h.free === false ? 9 : 16, dt); h.vz = damp(h.vz, c.mz * sp, h.free === false ? 9 : 16, dt);
      if (h.free !== false) { const l = Math.hypot(c.mx, c.mz); const face = c.aimOn && this.input && !this.auto && (k.ranged || this.input.device !== 'pad') ? Math.atan2(c.ax, c.az) : l > .15 ? Math.atan2(c.mx, c.mz) : h.ang; h.ang += angDiff(h.ang, face) * (1 - Math.exp(-15 * dt)); }
    } else h.ang += angDiff(h.ang, Math.atan2(h.dx, h.dz)) * (1 - Math.exp(-25 * dt));
    h.stepAcc += Math.hypot(h.vx, h.vz) * dt; if (h.stepAcc > 2.6) { h.stepAcc = 0; this.sfx('step', { x: h.x, z: h.z, vol: .28, rate: rnd(.9, 1.15) }); this.fx.smoke(h.x, .1, h.z, { n: 2, size: .4, speed: .8, a: .18, color: 0xb8a98c }); this.ping(h.x, h.z, .32); }
  }

  // ---------- the army ----------
  setSupport(s) {
    if (this.time > 1 && !this.over) for (const side of ['hero', 'enemy']) { const had = {}; for (const x of this.support[side]) had[x.type] = (had[x.type] || 0) + 1; for (const x of s[side] || []) { const t = x.type || x; if (had[t]) { had[t]--; continue; } const h = this.hero, ours = side === 'hero', N = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[t]; this.fx.text(ours ? 'your ' + N + ' covers you now' : 'their ' + N + ' covers this square', h.x, 3.6, h.z, { cls: ours ? 'ally' : 'hero', size: .95, time: 2, rise: 1 }); this.sfx('bell', { vol: ours ? .5 : .3, rate: ours ? 1.4 : .7 }); break; } }
    for (const side of ['hero', 'enemy']) { const old = this.support[side] || []; const list = (s[side] || []).map(x => typeof x === 'string' ? { type: x } : x); this.support[side] = list.map((x, i) => { const o = old.find(q => q.type === x.type && !q.taken); if (o) { o.taken = true; return Object.assign({}, o, { taken: false }); } return { type: x.type, sq: x.sq, t: side === 'hero' ? 1.2 + i * 1.1 : 6 + i * 3, cd: SUPPORT[x.type] ? SUPPORT[x.type].cd : 10 }; }); old.forEach(o => { o.taken = false; }); }
    if (this.time > .5) emit('support', { support: this.support });
  }
  // blindfolded: everyone breathes, and breath can be heard
  _breath(dt) { const b = this.br || (this.br = { h: .2, e: 1 }); b.h -= dt; b.e -= dt; if (b.h <= 0) { b.h = 1.5; this.ping(this.hero.x, this.hero.z, .42, 0xcfe0ff); } if (b.e <= 0) { b.e = 1.9; for (const e of this.enemies) if (!e.dead) this.ping(e.x, e.z, .3, 0xff7040); } }
  callAlly() {
    const L = this.support.hero, a = L.find(x => x.t <= 0); if (!a) { this.sfx('ui-back', { vol: .4 }); if (!L.length) this.fx.text('no one covers this square', this.hero.x, 2.6, this.hero.z, { cls: 'block' }); return false; }
    const t = this.nearest(this.hero.x, this.hero.z); if (!t) return false; a.t = a.cd * this.stats.allyRate; this.sfx('bell', { vol: .5, rate: 1.3 }); this.task(SUPPORT[a.type].run(this, true, t)); emit('allystrike', { type: a.type }); return true;
  }
  _support(dt) {
    for (const a of this.support.hero) if (a.t > 0) a.t -= dt; if (this.o.noEnemySupport) return; const L = this.support.enemy; if (!L.length || this.over) return; this.enemyStrikeT -= dt;
    if (this.enemyStrikeT <= 0) { const a = pick(L); this.enemyStrikeT = Math.max(4.2, (a.cd * .95) / Math.sqrt(L.length)); this.task(SUPPORT[a.type].run(this, false, this.hero)); }
  }

  // ---------- the frame ----------
  update(raw) {
    if (this.paused || this.disposed || this.frozen) return; raw = Math.min(raw, .05); let dt = raw; if (this.slowT > 0) { this.slowT -= raw; dt *= this.timeScale; } if (this.stopT > 0) { this.stopT -= raw; dt *= .03; }
    if (this.introT > 0) { this.introT -= raw; }
    this.time += dt; this.dt = dt; this.readInput(); if (this.auto) autopilot(this, dt);
    let edt = dt; if (this.tempoT > 0) { this.tempoT -= dt; edt = dt * .08; if (this.tempoT <= 0) { this._mood(false); emit('tempo', { on: false }); this.sfx('clock-press', { vol: .6, rate: .8 }); } }
    if (this.combo > 0) { this.comboT -= dt; this.bestCombo = Math.max(this.bestCombo, this.combo); if (this.comboT <= 0) this.combo = 0; }
    this.dtE = edt; this.raw = raw; this.fx.blind = this.blind; if (this.blind && !this.over) this._breath(edt); h0(this); this._heroUpdate(dt); this._support(edt); if (!this.over) this.powersEmit('tick', { dt });
    for (const e of this.enemies) if (!e.dead) this._enemy(e, edt); if (this.enemies.length > 12) this.enemies = this.enemies.filter(e => !e.dead || e === this.main);
    for (let i = this.tasks.length - 1; i >= 0; i--) { let r; try { r = this.tasks[i].next(edt); } catch (e) { console.error(e); r = { done: true }; } if (r.done) this.tasks.splice(i, 1); }
    this._move(this.hero, dt); this._shots(dt, edt); if (this.bossCtl && this.bossCtl.update) this.bossCtl.update(edt, dt); if (this.warn && this.warn.length > 24) this.warn = this.warn.filter(w => !w.dead && w.fade === undefined);
    const h = this.hero; h.rig.root.position.set(h.x, h.y, h.z); h.rig.root.rotation.y = h.ang; h.rig.update(dt, h.vx, h.vz, h.ang, raw); if (h.inv > 0 && !this.over && h.dashing <= 0) h.rig.root.visible = this.time * 18 % 2 > .5 || h.inv < .1; else h.rig.root.visible = true;
    { const m = this.aimMark, on = !this.over && !this.auto && h.dashing <= 0; m.visible = on; if (on) { m.position.x = h.x; m.position.z = h.z; const a = Math.atan2(this.ctl.ax, this.ctl.az); m.rotation.y = a; const q = Math.PI / 4, d = Math.abs(angDiff(a, Math.round((a - q) / (q * 2)) * q * 2 + q)), dia = h.type === 'b' && d < .15; this.aimMat.color.setHex(dia ? 0x8fe0ff : 0xffc870).multiplyScalar(this.blind ? 14 : dia ? 2.4 : 1.25); m.scale.z = dia ? 1.25 : 1; if (this.input && document.body.classList) document.body.classList.toggle('pad', this.input.device === 'pad'); } }
    this.fx.update(dt); this._cam(raw); this._see(raw); this.fx.updateTexts(raw, this.camera); this._hud();
    if (this.bodies) for (let i = this.bodies.length - 1; i >= 0; i--) { const b = this.bodies[i]; b.t += raw; b.rig.update(dt, 0, 0, b.a, raw); if (b.t > b.l * .45) { b.rig.dissolve(clamp((b.t - b.l * .45) / (b.l * .55))); if (Math.random() < raw * 40) this.fx.motes(b.rig.root.position.x + rnd(-1, 1), .4, b.rig.root.position.z + rnd(-1, 1), { color: 0xff8a40, n: 1, rise: 3, size: .12 }); } if (b.t >= b.l) { this.group.remove(b.rig.root); this.bodies.splice(i, 1); } }
    if (this.over && this.over.won && !this.over.cheer && this.over.t > .55) { this.over.cheer = true; h.rig.play('taunt', 2.2); this.fx.motes(h.x, .2, h.z, { color: COL.gold, n: 26, rise: 4, r: 1.3 }); this.fx.shock(h.x, h.z, { r: 3.4, color: COL.gold }); this.light(h.x, h.z, COL.gold, 34, 1.2, 4); }
    if (this.over) { this.over.t += raw; if (this.over.t > (this.over.won ? 2 : 2.3) && !this.over.sent) { this.over.sent = true; const r = { won: this.over.won, win: this.over.won, hp: h.hp, time: this.time, hitless: this.over.hitless, combo: this.bestCombo, taken: this.taken, ult: h.ult }; if (this.o.onEnd) this.o.onEnd(r); emit('fightend', r); } }
  }
  _enemy(s, dt) {
    s.inv -= dt; s.open -= dt; s.anchor = false; const st = s.status; if (st.expose > 0) st.expose -= dt; if (st.pin > 0) st.pin -= dt; if (st.poison) { const p = st.poison; p.t -= dt; p.tick -= dt; if (p.tick <= 0) { p.tick = .5; this.hurt(s, 2 * p.n, { proc: true, color: 0x8fe05a, force: true, knock: 0 }); this.fx.motes(s.x, 1, s.z, { color: 0x7be04a, n: 4 }); } if (p.t <= 0) st.poison = null; } if (s.dead) return;
    for (const p of s.powers) { const q = ENEMY_POWERS[p]; if (q && q.tick) q.tick(this, s, dt); }
    if (s.state === 'stagger') { s.stagT -= dt; s.vx = damp(s.vx, 0, 10, dt); s.vz = damp(s.vz, 0, 10, dt); if (s.stagT <= 0) { s.state = 'idle'; s.rig.stop(); } }
    else if (this.over) { s.vx = s.vz = 0; }
    else if (s.noBrain) { s.anchored = s.anchored; }
    else { if (this.introT <= 0) { if (!s.gen) s.gen = s.brain(this, s); let r; try { r = s.gen.next(dt); } catch (e) { console.error('brain ' + s.type, e); r = { done: true }; } if (r.done) { s.gen = null; } } if (st.pin > 0) { s.vx = s.vz = 0; } }
    if (!s.dead) { this._move(s, dt); s.rig.root.position.set(s.x, s.y, s.z); s.rig.root.rotation.y = s.ang; s.rig.guard = damp(s.rig.guard, s.guardUp ? 1 : 0, 12, dt); s.rig.update(dt, s.vx, s.vz, s.ang, this.raw);
      s.stepAcc += Math.hypot(s.vx, s.vz) * dt; if (s.stepAcc > 2.6) { s.stepAcc = 0; this.sfx('step', { x: s.x, z: s.z, vol: .2 + s.mass * .12, rate: 1 / Math.sqrt(s.mass) }); if (this.blind) this.ping(s.x, s.z, .22 + s.mass * .1, 0xff8050); if (s.mass > 1.6) this.shake(.04); } }
  }
  _move(a, dt) {
    const d = Math.exp(-7.5 * dt); let x = a.x + (a.vx + a.kx) * dt, z = a.z + (a.vz + a.kz) * dt; a.kx *= d; a.kz *= d; a.wall = 0; const r = a.radius;
    if (a.y < .6 && !a.ghost) for (const c of this.colliders) {
      if (c.off) continue; if (c.r !== undefined) { const dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz), m = c.r + r * .8; if (l < m && l > .001) { x = c.x + dx / l * m; z = c.z + dz / l * m; a.wall = 1; a.hitCol = c; } }
      else { const dx = x - c.x, dz = z - c.z, ox = c.hx + r * .8 - Math.abs(dx), oz = c.hz + r * .8 - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) x += Math.sign(dx) * ox; else z += Math.sign(dz) * oz; a.wall = 1; a.hitCol = c; } }
    }
    const H = this.half - r; if (Math.abs(x) > H) { x = Math.sign(x) * H; a.wall = 2; } if (Math.abs(z) > H) { z = Math.sign(z) * H; a.wall = 2; }
    if (a.wall && !a.isHero && !a.anchored && !a.boss && !(a.slamT > this.time)) { const k = Math.hypot(a.kx, a.kz); if (k > 7.5) { a.slamT = this.time + .8; const nx = a.kx / k, nz = a.kz / k; a.kx *= -.25; a.kz *= -.25; if (a.wall === 1 && a.hitCol) this.smash(a.hitCol, nx, nz); this.fx.chips(a.x + nx, 1, a.z + nz, { n: 9, color: 0x9a8f80, dirX: -nx * .5, dirZ: -nz * .5 }); this.fx.smoke(a.x + nx * .6, .8, a.z + nz * .6, { n: 7 }); this.sfx('slam', { x: a.x, z: a.z, vol: .6, rate: 1.25 }); this.shake(.4); this.hurt(a, 9, { proc: true, knock: 0, force: true, color: 0xffd9a0 }); a.poise -= 25; } }
    if (!(a.isHero && a.dashing > 0) && !a.ghost && a.y < .6) for (const o of a.isHero ? this.enemies : [this.hero, ...this.enemies]) { if (o === a || o.dead || o.ghost || o.y > .6 || (o.isHero && o.dashing > 0)) continue; const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz), m = (r + o.radius) * .92; if (l < m && l > .001) { const p = (m - l) * (o.isHero ? 0 : a.isHero ? 1 : .5); x += dx / l * p; z += dz / l * p; } }
    x = clamp(x, -H, H); z = clamp(z, -H, H);
    if (Number.isFinite(x) && Number.isFinite(z)) { a.x = x; a.z = z; } else { a.vx = a.vz = a.kx = a.kz = 0; }
  }
  _shots(dt, edt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], t = s.hero ? dt : edt; s.t += t; s.life -= t; if (s.home) { const e = s.hero ? this.nearest(s.g.position.x, s.g.position.z) : this.hero; if (e) { const a = Math.atan2(s.vx, s.vz), b = angTo(s.g.position, e), n = a + clamp(angDiff(a, b), -s.home * t, s.home * t), v = Math.hypot(s.vx, s.vz); s.vx = Math.sin(n) * v; s.vz = Math.cos(n) * v; s.g.rotation.y = n; } }
      const p = s.g.position; p.x += s.vx * t; p.z += s.vz * t; s.tr -= t; if (s.tr <= 0 && t > 0) { s.tr = .022; this.fx.motes(p.x, p.y - .15, p.z, { color: s.col, n: 1, size: s.r * .8, life: .3, rise: 0, r: .05, hot: 1.6 }); }
      let gone = s.life <= 0; if (Math.abs(p.x) > this.half || Math.abs(p.z) > this.half) { gone = true; this.fx.burst(p.x, p.y, p.z, { color: s.col, n: 7, speed: 6 }); }
      if (!gone && !s.ghost) for (const c of this.colliders) { if (c.off || c.low) continue; if (c.r !== undefined ? Math.hypot(p.x - c.x, p.z - c.z) < c.r : (Math.abs(p.x - c.x) < c.hx && Math.abs(p.z - c.z) < c.hz)) { gone = true; this.fx.burst(p.x, p.y, p.z, { color: s.col, n: 8, speed: 6 }); this.fx.chips(p.x, p.y, p.z, { n: 2, size: .12 }); break; } }
      if (!gone) { const vl = Math.hypot(s.vx, s.vz) || 1; if (s.hero) { for (const e of this.enemies) if (!e.dead && !s.hitSet.has(e) && Math.hypot(e.x - p.x, e.z - p.z) < e.radius + s.r + .15) { s.hitSet.add(e); this.hurt(e, s.dmg, Object.assign({ knock: 2.5 }, s, { kx: s.vx / vl, kz: s.vz / vl, ox: p.x - s.vx, oz: p.z - s.vz, ranged: true })); if (s.onHit) s.onHit(e, s); if (!s.pierce) gone = true; } }
        else { const h = this.hero; if (!s.hitSet.has(h) && Math.hypot(h.x - p.x, h.z - p.z) < h.radius + s.r * .8) { const r = this.hurtHero(s.dmg, { kx: s.vx / vl, kz: s.vz / vl, knock: s.knock || 5, from: s.from }); s.hitSet.add(h); if (r) gone = true; } } }
      if (gone) { if (s.onEnd) s.onEnd(s); this.group.remove(s.g); this.shots.splice(i, 1); }
    }
  }
  _see(dt) {
    if (!G.see) return; const h = this.hero, e = this.nearest(h.x, h.z), [a, b] = G.see; a.set(this.org.x + h.x, this.org.y + 1.2, this.org.z + h.z, damp(a.w, 1, 5, dt)); // props between the camera and the fighters melt away (rooms.js)
      if (e && !e.dead) { const j = b.w < .05 ? 1 : 1 - Math.exp(-12 * dt); b.x += (this.org.x + e.x - b.x) * j; b.y = this.org.y + 1.2; b.z += (this.org.z + e.z - b.z) * j; } b.w = damp(b.w, e && !e.dead ? 1 : 0, 5, dt);
  }
  _cam(dt, snap) {
    if (!this.camera) return; const c = this.cam, h = this.hero, e = this.nearest(h.x, h.z) || (this.main && !this.main.dead ? this.main : null); let tx = h.x, tz = h.z, sep = 0; if (e && !this.over) { const w = e.boss ? .42 : .34; tx = lerp(h.x, e.x, w); tz = lerp(h.z, e.z, w); sep = dist(h, e); }
    if (!this.auto && !this.over) { tx += this.ctl.ax * .5; tz += this.ctl.az * .5; } const L = this.half - 2.8; tx = clamp(tx, -L, L); tz = clamp(tz, -L, L * .9); const k = snap ? 1 : 1 - Math.exp(-4.2 * dt); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k;
    const want = clamp(.85 + Math.max(0, sep - 5) * .045, .85, 1.34) * c.zoomT * (this.o.camScale || 1); c.zoom += (want - c.zoom) * (snap ? 1 : 1 - Math.exp(-2.6 * dt)); this.trauma = Math.max(0, this.trauma - dt * 1.9); c.kx *= Math.exp(-14 * dt); c.kz *= Math.exp(-14 * dt);
    const s = this.trauma * this.trauma, t = performance.now() * .001, n = (a, b) => Math.sin(t * a + b) * .6 + Math.sin(t * a * 1.7 + b * 2) * .4; const sx = n(41, 1) * s * .75, sy = n(47, 4) * s * .6, sz = n(37, 7) * s * .75;
    c.look.set(this.org.x + c.x + c.kx * .35, this.org.y + .8, this.org.z + c.z + c.kz * .35); c.low = damp(c.low || 0, c.lowT || 0, 2.6, dt); c.pos.set(c.look.x + c.low * 1.6, c.look.y + lerp(13.3, 8.2, c.low) * c.zoom, c.look.z + lerp(13.5, 14.2, c.low) * c.zoom); if (!this.cameraEnabled) return;
    this.camera.position.set(c.pos.x + sx, c.pos.y + sy, c.pos.z + sz); this.camera.lookAt(V.set(c.look.x + sx * .6, c.look.y, c.look.z + sz * .6)); if (this.trauma > 0) this.camera.rotateZ(n(29, 2) * s * .02); if (Math.abs(this.camera.fov - c.fov) > .01) { this.camera.fov = damp(this.camera.fov, c.fov, 5, Math.max(dt, .016)); this.camera.updateProjectionMatrix(); } this.camera.updateMatrixWorld();
    if (G.gfx && G.gfx.focus) try { G.gfx.focus(c.look, 12); } catch {}
  }
  _hud() {
    const h = this.hero, H = this.hud, live = this.enemies.filter(e => !e.dead && !e.minion), e = live[0] || this.main; H.heroHp = h.hp; H.heroMax = h.maxHp; H.shield = h.shield; H.heroType = h.type; H.dash = h.dashN; H.dashMax = 1 + this.stats.dashAdd; H.dashP = clamp(1 - h.dashCdT / (this.kit.dash.cd * this.stats.dashCd)); H.special = 1 - h.specialT / (this.kit.special.cd * this.stats.specialCd); H.specialName = this.kit.special.name; H.attackName = this.kit.name; H.ult = this.tempoT > 0 ? this.tempoT / 3.2 : h.ult; H.ultOn = this.tempoT > 0; H.combo = this.combo; H.time = this.time;
    if (e) { H.enemyHp = Math.max(0, e.hp); H.enemyMax = e.maxHp; H.enemyName = e.name; H.enemyType = e.type; H.enemyPoise = clamp(e.poise / e.maxPoise); H.enemyStagger = e.state === 'stagger'; H.enemyPowers = e.powers; H.enemyStatus = e.status; H.boss = e.boss; } H.enemies = live; H.supports = this.support.hero; H.foes = this.support.enemy; H.foeT = this.enemyStrikeT; H.attacker = this.attacker;
  }
  dispose() { if (this.disposed) return; this.disposed = true; if (G.see) G.see[0].w = G.see[1].w = 0; if (typeof document !== 'undefined' && document.body && document.body.classList) document.body.classList.remove('fighting'); this.aimMark.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.aimMat.dispose(); if (this.bossCtl && this.bossCtl.dispose) try { this.bossCtl.dispose(); } catch (e) { console.warn(e); } if (this.tempoT > 0) { this._mood(false); emit('tempo', { on: false }); } this.fx.dispose(); if (this.group.parent) this.group.parent.remove(this.group); }
}
const mats = new Map(); const shotMat = c => { const k = 's' + c.getHex(); if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6).lerp(new THREE.Color(3, 3, 3), .45) })); return mats.get(k); };
const haloMat = c => { const k = 'h' + c.getHex(); if (!mats.has(k)) mats.set(k, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: c.clone() } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying vec2 u;void main(){float a=pow(max(0.,1.-length(u)),2.2);gl_FragColor=vec4(c*a*1.5,a);}' })); return mats.get(k); };

// one blow of the hero: a short windup, a step into it, the hit, and a way out into the next one
export function* melee(f, h, s) {
  const sp = f.stats.atkSpeed, R = f.stats.range; h.ang = f.aimAngle(s.reach + 1.4); const T = f.aimT; h.slow = s.slow === undefined ? .22 : s.slow; h.rig.play(s.clip, (s.wind + s.rec) / sp); let push = s.push || 0; if (T) { const g = dist(h, T) - T.radius - h.radius - .55; push = clamp(g, 0, push * 1.35); }
  const d = s.wind / sp; h.kx += Math.sin(h.ang) * push * 7.5; h.kz += Math.cos(h.ang) * push * 7.5; f.sfx(s.sfx || 'swing-light', { x: h.x, z: h.z, vol: .7, rate: rnd(.93, 1.1) * (s.rate || 1) }); yield* wait(d);
  f.powersEmit('swing', { kind: 'light', step: h.stepIx, last: !!s.last, x: h.x, z: h.z, angle: h.ang }); if (s.fx) s.fx(f, h, s, R); const done = new Set(); f.ping(h.x, h.z, .35);
  const hit = () => { let any = 0; for (const e of f.enemies) if (!e.dead && !done.has(e)) { const sh = s.shape === 'line' ? { shape: 'line', x: h.x, z: h.z, angle: h.ang, len: s.reach * R, width: s.width * R } : s.shape === 'circle' ? { shape: 'circle', x: h.x + Math.sin(h.ang) * s.fwd, z: h.z + Math.cos(h.ang) * s.fwd, r: s.r * R } : { shape: 'cone', x: h.x, z: h.z, angle: h.ang, r: s.reach * R, arc: s.arc }; if (f.inShape(sh, e.x, e.z, e.radius * 1.15)) { done.add(e); any++; f.hurt(e, s.dmg, { kind: 'light', kx: Math.sin(h.ang), kz: Math.cos(h.ang), knock: s.knock, w: s.w, heavy: s.heavy, poise: s.poise, ox: h.x, oz: h.z }); } } return any; };
  f.hitRoom(s.shape === 'circle' ? { shape: 'circle', x: h.x + Math.sin(h.ang) * s.fwd, z: h.z + Math.cos(h.ang) * s.fwd, r: s.r * R * .8 } : { shape: 'cone', x: h.x, z: h.z, angle: h.ang, r: s.reach * R * .8, arc: 1.2 }, s.w > .7 || s.heavy);
  hit(); if (s.after) s.after(f, h, s); yield* wait(.045); hit(); yield* wait(Math.max(0, s.chain / sp - .045)); h.canChain = true; h.stepT = .55; h.slow = .55; yield* wait(Math.max(0, (s.rec - s.chain) / sp));
}

// ---------- powers of the enemies ----------
export const ENEMY_POWERS = {
  blitz: { init(f, s) { s.fast = (s.fast || 1) * 1.25; } },
  hippo: { init(f, s) { s.hp = s.maxHp = Math.round(s.maxHp * 1.45); s.rig.scale *= 1.1; } },
  zeitnot: { init(f, s) { s.hurry = .8; } },
  // a shield of stone: nothing gets through until it is broken
  berlin: { init(f, s) { s.wall_ = Math.round(s.maxHp * .3); const o0 = s.onHurt; s.onHurt = (f2, t, d, o) => { if (s.wall_ > 0) { s.wall_ -= d; f.fx.burst(s.x, 1.2, s.z, { color: 0x9cc8ff, n: 10, speed: 7 }); f.sfx('parry', { x: s.x, z: s.z, vol: .6 }); if (s.wall_ <= 0) { f.fx.chips(s.x, 1.2, s.z, { n: 20, color: 0x8fb4e0 }); f.fx.shock(s.x, s.z, { r: 5, color: 0x9cc8ff }); f.fx.text('wall broken', s.x, 3.4, s.z, { cls: 'crit', size: .7, time: 1.2 }); f.stagger(s, 1.8); } return 0; } return o0 ? o0(f2, t, d, o) : d; }; }, tick(f, s, dt) { if (s.wall_ > 0 && (s.wT = (s.wT || 0) - dt) <= 0) { s.wT = .25; f.fx.motes(s.x, .4, s.z, { color: 0x9cc8ff, n: 3, r: s.radius + .7, rise: 3, size: .12 }); } } },
  poison: { init(f, s) { s.venom = true; }, tick(f, s, dt) { const h = f.hero; if (h.venomT > 0) { h.venomT -= dt; h.venomK = (h.venomK || 0) - dt; if (h.venomK <= 0) { h.venomK = .7; if (h.hp > 3) { h.hp -= 2; f.fx.text('-2', h.x, 2.4, h.z, { cls: 'hero', size: .7, color: '#9be86a' }); f.fx.motes(h.x, .8, h.z, { color: 0x7be04a, n: 4 }); } } } }, death(f, s) { f.strike({ shape: 'circle', x: s.x, z: s.z, r: 3, delay: .8, dmg: 8, color: COL.poison }); } },
  hedgehog: { init(f, s) { s.quills = 0; s.quillCd = 0; s.wasHit = 0; }, tick(f, s, dt) { s.quillCd -= dt; s.quills = Math.max(0, s.quills - dt * .9); if (s.lastHit !== s.wasHit) { s.wasHit = s.lastHit; s.quills++; } if (s.quills > 4.2 && s.quillCd <= 0) { s.quills = 0; s.quillCd = 5; f.fx.motes(s.x, 1, s.z, { color: 0xff8a50, n: 16, r: 1 }); f.strike({ shape: 'circle', x: s.x, z: s.z, r: 3.7, delay: .62, dmg: 13, knock: 13, from: s, sfx: 'blades' }); } } },
  desperado: { tick(f, s) { if (!s.desp && s.hp < s.maxHp * .5) { s.desp = true; s.fast = (s.fast || 1) * 1.25; s.power = (s.power || 1) * 1.25; f.fx.shock(s.x, s.z, { r: 5, color: 0xff4020 }); f.fx.motes(s.x, .5, s.z, { color: 0xff4020, n: 24, r: 1.2, rise: 5 }); f.sfx('explode', { x: s.x, z: s.z, vol: .5 }); } } },
  fianchetto: { init(f, s) { s.cornerT = 5; }, tick(f, s, dt) { s.cornerT -= dt; if (s.cornerT <= 0) { s.cornerT = 6.5; const H = f.half - .8, h = f.hero; for (const [x, z] of [[-H, -H], [H, -H], [-H, H], [H, H]]) { const a = Math.atan2(h.x - x, h.z - z); f.telegraph({ shape: 'line', x, z, angle: a, len: 7, width: .7, time: .8, quiet: true }); f.task(function* () { yield* wait(.8); if (!f.over) { f.projectile({ x, z, angle: a, speed: 14, r: .34, dmg: 10, life: 2.4, from: s }); f.sfx('swing-light', { x, z, rate: 1.6 }); } }()); } } } },
  overprotection: { tick(f, s, dt) { f.enemyStrikeT -= dt * .7; } },
};

// ---------- plays by itself: for the demo and for tests ----------
function autopilot(f, dt) {
  const c = f.ctl, h = f.hero, A = f.ai || (f.ai = { t: 0, side: 1, dodge: 0 }); c.mx = c.mz = 0; c.attack = c.attackP = c.specialP = c.dashP = c.ultP = c.supportP = false; const e = f.nearest(h.x, h.z); if (!e || f.over) return; A.t -= dt; A.dodge -= dt; if (A.t <= 0) { A.t = rnd(.7, 1.8); A.side = Math.random() < .5 ? -1 : 1; }
  const d = dist(h, e), a = angTo(h, e), gap = d - e.radius - h.radius; c.aimOn = true; c.ax = Math.sin(a); c.az = Math.cos(a); let danger = null, soon = 9;
  for (const w of f.warn || []) { if (w.dead || w.fade !== undefined || !w.enemy) continue; if (f.inShape(w.o, h.x, h.z, h.radius + .45)) { const left = w.dur - w.t; if (left < soon) { soon = left; danger = w; } } }
  for (const s of f.shots) if (!s.hero) { const p = s.g.position, dx = h.x - p.x, dz = h.z - p.z, v = Math.hypot(s.vx, s.vz), u = (dx * s.vx + dz * s.vz) / v, o = Math.abs(dx * s.vz - dz * s.vx) / v; if (u > 0 && u < 5 && o < 1.1 && u / v < soon) { soon = u / v; danger = { o: { shape: 'line', angle: Math.atan2(s.vx, s.vz), x: p.x, z: p.z } }; } }
  const out = w => { const o = w.o; let x, z; if (o.shape === 'line') { const s = Math.sin(o.angle), k = Math.cos(o.angle), v = (h.x - o.x) * k - (h.z - o.z) * s, g = v >= 0 ? 1 : -1; x = k * g; z = -s * g; } else { const l = Math.hypot(h.x - o.x, h.z - o.z) || 1; x = (h.x - o.x) / l; z = (h.z - o.z) / l; if (o.shape === 'ring' && l < o.r) { x = -x; z = -z; } } if (Math.abs(h.x + x * 3) > f.half - .8) x = -x * .3; if (Math.abs(h.z + z * 3) > f.half - .8) z = -z * .3; const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const K = f.skill === undefined ? 1 : f.skill; if (danger && K < 1) { if (danger !== A.seen) { A.seen = danger; A.react = Math.random() < K * .85 + .1 ? rnd(.16, .5 - K * .2) : 9; } A.react -= dt; if (A.react > 0) danger = null; } if (K < 1 && Math.random() < dt * (1.4 - K)) A.lazy = rnd(.2, .7); A.lazy = (A.lazy || 0) - dt;
  if (danger && soon < .75) { const [x, z] = out(danger); c.mx = x; c.mz = z; if (soon < .17 && h.dashN > 0) c.dashP = true; else if (soon > .45 && gap < f.kit.want + .3) { c.attack = true; } }
  else {
    const want = f.kit.want || 1.1; if (f.kit.ranged) { const b = Math.PI / 4, s = Math.round((a - b) / (b * 2)) * b * 2 + b, off = angDiff(a, s); c.mx = Math.cos(a) * (off > .05 ? -1 : off < -.05 ? 1 : A.side * .3); c.mz = -Math.sin(a) * (off > .05 ? -1 : off < -.05 ? 1 : A.side * .3); if (gap < 4) { c.mx -= Math.sin(a); c.mz -= Math.cos(a); } if (gap > 9) { c.mx += Math.sin(a); c.mz += Math.cos(a); } c.attack = true; }
    else if (gap > want) { c.mx = Math.sin(a + (e.guardUp ? A.side * .7 : 0)); c.mz = Math.cos(a + (e.guardUp ? A.side * .7 : 0)); if (gap > 6 && h.dashN > 0 && Math.random() < dt * 1.2) c.dashP = true; }
    else { c.attack = true; if (e.guardUp && !f.stats.xray) { c.mx = Math.sin(a + A.side * 1.5); c.mz = Math.cos(a + A.side * 1.5); if (h.dashN > 0 && Math.random() < dt * 2) c.dashP = true; } }
    if (h.specialT <= 0 && gap < (f.kit.special.want || 4) && Math.random() < dt * 5) c.specialP = true; if (h.ult >= 1 && gap < 3) c.ultP = true; if (f.support.hero.some(x => x.t <= 0) && Math.random() < dt * 1.5) c.supportP = true;
  }
  if (A.lazy > 0 && !danger) { c.attack = false; c.specialP = false; } if (f.bossCtl && f.bossCtl.steer) f.bossCtl.steer(c, dt);
  const l = Math.hypot(c.mx, c.mz); if (l > 1) { c.mx /= l; c.mz /= l; } if (c.attack) c.attackP = true;
}
const h0 = f => { f.hero.aim = Math.atan2(f.ctl.ax, f.ctl.az); };
// all my shaders are built while the title is on, so the first blow of the game does not stutter
Fight.warm = async () => {
  if (Fight.warmed || !G.renderer || !G.scene || !G.camera) return; Fight.warmed = true;
  try {
    const g = new THREE.Group(); g.position.y = -600; const fx = Fight.warmFx = new FX(g); for (const p of [fx.tele, fx.shocks, fx.slashes, fx.beams, fx.thrusts, fx.cracks]) p.get().scale.setScalar(.001);
    for (const p of [fx.sparks, fx.dust]) { const o = p.add(); o.l = 99; o.s0 = .001; o.a = .01; p.update(.001); } fx.chips(0, 0, 0, { n: 1, size: .001 });
    const q = new THREE.PlaneGeometry(.001, .001), c = new THREE.Color(0xffd890); g.add(new THREE.Mesh(q, shotMat(c)), new THREE.Mesh(q, haloMat(c))); try { const f = G.pieces && G.pieces.makeFighter && G.pieces.makeFighter('p', 'w'); if (f && f.ghost) { f.ghost(0x7fd8ff); f.root.scale.setScalar(.01); g.add(f.root); } } catch {}
    if (G.renderer.compileAsync) await G.renderer.compileAsync(g, G.camera, G.scene); G.scene.add(g); setTimeout(() => G.scene.remove(g), 500);
  } catch (e) { console.debug('fight warm', e); }
};
if (typeof window !== 'undefined') { let n = 0; const t = setInterval(() => { n++; if (Fight.warmed || n > 200) return clearInterval(t); if (G.renderer && G.scene && G.camera && G.state !== 'load' && n > 6) Fight.warm(); }, 250); }
G.Fight = Fight;
