// THE FIGHT, without pictures. Pure JS: runs in the page and in node (thousands of bot fights for balance).
// Fixed steps of 1/120 s. Everything that happens goes out through emit(); nobody outside changes anything in here.
import { createRng } from '../../core/rng.js';
import {
  DT,
  HALF,
  TAU,
  clamp,
  lerp,
  smooth,
  outCubic,
  outQuad,
  fx,
  fz,
  yawOf,
  wrap,
  turnTo,
  dist,
  inShape,
  inRoom,
  snapYaw,
  boltPath,
  distToPath,
  pushOut,
  onColour,
  rayGap,
  rayHalf,
  steer,
  hides,
  victoryView,
} from './util.js';
import { HERO, FOE, CHAIN, TELL } from './moves.js';
import { SCRIPTS } from './scripts.js';
import { BRAINS } from './brains.js';
import { Support } from './support.js';
import { Powers } from './powers.js';
import { Boss } from './boss.js';
import { stepOwn } from './kings.js';
import { TURN, walls } from './turns.js';
import { Favour } from './favour.js';

const STOP = [0, 0.045, 0.075, 0.115, 0.165]; // hitstop by weight
const LOUD = new Set(['step', 'swing', 'land', 'dash', 'leap', 'move', 'hit', 'block', 'chargeGo', 'spawn', 'say', 'wallHit', 'breath']); // blindfolded: whoever did one of these has given himself away
const PERFECT = 0.2; // a dodge this fresh is a perfect one
const LATE = 0.14; // ... and this fresh when the blow lands where you stood, and you are gone already
const BUTTONS = ['light', 'heavy', 'dash', 'call', 'ult', 'listen'];
const TURNS = [[0.52], [0.68, 0.32]]; // when he changes the game: at half his life, a strong player twice
const BUFFER = { light: 0.25, dash: 0.28, heavy: 0.36, call: 0.3, ult: 1.1, listen: 0.3 }; // a button pressed this early still counts. The brilliant move is never lost
export const LEVEL = [
  null,
  { hp: 1, dmg: 0.85, speed: 1, rest: 1 },
  { hp: 1.65, dmg: 1.45, speed: 0.95, rest: 0.8 },
  { hp: 2.95, dmg: 2.42, speed: 0.9, rest: 0.66 },
]; // measured with whole runs (notes/CARDS.md): with 12 to 18 cards level III was easier than level II. Round 9 (S3): a pawn who stays a pawn grows, and every blow is announced in time now, so they strike harder; the hand of 0.65 wins about 70 %, whichever way it plays
const DIFF = {
  rapid: { hp: 0.85, dmg: 0.65, rest: 1.25 },
  classical: { hp: 1, dmg: 1, rest: 1 },
  blitz: { hp: 1.15, dmg: 1.35, rest: 0.75 },
};

// whoever moves onto the other one's square comes flying in
const ARRIVE = {
  name: 'enter',
  clip: 'enter',
  w: 0.55,
  a: 0.42,
  r: 0.5,
  dmg: 18,
  pow: 4,
  kb: 3,
  kind: 'blunt',
  script: 'landing',
  slam: 3,
  h: 6,
  tough: true,
  land: true,
};
const ARM = { p: 1.6, n: 2.0, b: 2.0, r: 1.9, q: 1.5 },
  NEAR = { p: 0.75, n: 0.75, b: 0.75, r: 0.3, q: 0.5 }; // from the middle of the body to where the weapon strikes (notes/tests/touch.mjs)
export class Sim {
  constructor(o) {
    this.o = o;
    this.rng = createRng(o.seed ?? 1);
    this.level = clamp(o.level ?? 1, 1, 3);
    this.lv = LEVEL[this.level];
    this.diff = DIFF[o.difficulty] || DIFF.classical;
    this.t = 0;
    this.acc = 0;
    this.half = HALF;
    this.fns = [];
    this.nid = 1;
    this.ents = [];
    this.projs = [];
    this.zones = [];
    this.rings = [];
    this.rays = [];
    this.teles = [];
    this.cols = (o.colliders || []).map((c, i) => ({
      id: c.id ?? i,
      x: c.x,
      z: c.z,
      r: c.r || 0,
      hw: c.hw ?? (c.w || 0) / 2,
      hd: c.hd ?? (c.d || 0) / 2,
      hp: c.prop && !c.prop.break ? 99 : (c.hp ?? (c.prop ? 2 : 99)),
      low: !!c.low,
      gone: false,
      coals: c.coals ?? (c.prop?.kind === 'iron' ? (c.r > 0.7 ? 1.9 : 1) : 0),
      trap: c.trap || null,
      stump: c.stump || 0,
    }));
    this.steps = o.steps; // flat things one walks over: a coin, a wheel in the floor (only page() asks)
    this.in = { mx: 0, mz: 0, ax: 0, az: 0, aim: false };
    this.was = {};
    this.buf = {};
    this.bufIn = {};
    this.gauge = o.hero?.gauge ?? 0;
    this.over = null;
    this.endT = 0;
    this.combo = 0;
    this.comboT = 0;
    this.stats = { time: 0, dealt: 0, taken: 0, hits: 0, hurt: 0, perfect: 0, marks: {}, calls: 0 };
    const hb = o.hero?.habit;
    this.habit = { n: 0, left: 0, right: 0, back: 0, fwd: 0, early: 0 }; // how you dodge. They watch you, and they talk to each other: half of it is known in the next fight
    if (hb) for (const k of ['n', 'left', 'right', 'back', 'fwd']) this.habit[k] = (hb[k] || 0) * 0.5;
    if (hb) this.habit.early = hb.early || 0;
    this.studied = this.habit.n >= 4;
    this.markCd = {};
    this.guide = null;
    this.lastHurt = -9;
    this.blind = !!o.blind;
    this.listenCd = 0;
    this.callNext = 0;
    this.stageT = 0;
    this.sceneT = this.sceneE = 0;
    this.novice = o.boss ? 0 : clamp(o.novice || 0); // the first fights of somebody's life: blows come a little slower and hurt a little less
    // how strong the one on the other side plays: -0.5 (he has 800) .. 0 (1200, the balance the game was made for) .. 1.25 (2200). Below 0 he is gentler, above it quicker and harder, from 0.4 on he has new manners (wily): feints, longer chains, two turns in one fight
    {
      const E = (this.edge = clamp(o.skill || 0, -0.6, 1.3)),
        lo = Math.max(0, -E),
        hi = Math.max(0, E);
      this.wind = 1 + 0.5 * lo - 0.16 * hi;
      this.harm = 1 - 0.55 * lo + 0.24 * hi + 0.12 * hi * hi;
      this.slack = (1 + 0.9 * lo) * (1 - 0.4 * hi);
      this.tough = 1 - 0.3 * lo + 0.14 * hi;
      this.wily = clamp((E - 0.35) / 0.65);
    }
    this.powers = new Powers(this, o.hero?.powers || [], o.enemy?.powers || []);
    this.hero = this.makeHero(o.hero || { form: 'p' });
    this.foe = o.boss ? null : this.makeFoe(o.enemy?.kind || 'p', { role: 'enemy', hpMul: this.worth(o), sacrifice: o.enemy?.sacrifice });
    if (o.enemy?.passed && this.foe && this.novice < 0.6) this.foe.mem.runner = true;
    if (o.boss) this.boss = new Boss(this, o.boss, { flight: o.flight });
    this.support = new Support(this, o.support || {});
    this.favour = new Favour(this, o.favours, o.favourAt); // who owes you one
    this.polite = o.first && !o.boss ? 6 : 0;
    if (o.enemy?.nemesis) (this.boss?.e || this.foe).nemesis = o.enemy.nemesis; // the one who has your scarf
    this.setup();
  }
  on(fn) {
    this.fns.push(fn);
    return () => {
      this.fns = this.fns.filter((f) => f !== fn);
    };
  }
  emit(t, d = {}) {
    d.t = t;
    this.sent = (this.sent || 0) + 1;
    if (this.blind && LOUD.has(t)) {
      const e = d.ent || d.dst;
      if (e) e.heard = { x: e.x, z: e.z, t: this.t };
    }
    for (const f of this.fns)
      try {
        f(d);
      } catch (err) {
        const k = t + ' ' + err?.message,
          F = (this.faults ||= new Set());
        if (!F.has(k)) {
          F.add(k);
          console.error('fight event, ' + t + ':', err);
        }
      }
  } // whoever listens may fail: the fight goes on

  // ------------------------------------------------------------------------------------------------ who fights
  ent(o) {
    const e = Object.assign(
      {
        id: this.nid++,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        vx: 0,
        vz: 0,
        kx: 0,
        kz: 0,
        wx: 0,
        wz: 0,
        speed: 0,
        action: 'idle',
        phase: 'loop',
        pt: 0,
        pd: 1,
        at: 0,
        pT: 0,
        mv: null,
        script: null,
        freeze: 0,
        inv: 0,
        stag: 0,
        stagT: 0,
        stun: 0,
        armor: 0,
        hurt: { t: 9, dx: 0, dz: 0, power: 0 },
        aimYaw: 0,
        charge: 0,
        glow: 0,
        dead: false,
        deadT: 0,
        ghost: false,
        hitSet: new Set(),
        tele: null,
        guard: 0,
        slowT: 0,
        dash: null,
        dashAge: 9,
        cds: {},
        mem: {},
        rx: 0,
        ry: 0,
        rz: 0,
        ryaw: 0,
      },
      o,
    );
    e.px = e.rx = e.x;
    e.py = e.ry = e.y;
    e.pz = e.rz = e.z;
    e.pyaw = e.ryaw = e.yaw;
    this.ents.push(e);
    return e;
  }
  makeHero(h) {
    const form = h.form || h.kind || 'p',
      s = HERO[form].stats;
    const maxHp = h.maxHp ?? s.hp;
    const e = this.ent({
      kind: form,
      side: 'w',
      role: 'hero',
      hp: h.hp ?? maxHp,
      maxHp,
      poise: 0,
      maxPoise: 60,
      ...pick(s),
      moves: HERO[form],
      st: s,
      z: 4,
      chain: 0,
      chainT: 0,
      charges: s.charges,
      chargeT: 0,
      heavyN: HERO[form].heavy.charges || 1,
      heavyT: 0,
      riposte: 0,
      dashStrike: 0,
    });
    e.pawnMaxHp = h.pawnMaxHp ?? Math.max(100, h.pawnHp || 0);
    e.pawnHp = h.pawnHp == null ? null : Math.min(h.pawnHp, e.pawnMaxHp); /* (the Gambit can have made him smaller meanwhile) */
    e.pw = this.powers.ids;
    this.powers.onHero(e); // what he carries shows on his body (S3)
    return e;
  }
  // The farther a pawn has come, the more he is worth. And from the second level on nobody sends a recruit alone
  worth(o) {
    const E = o.enemy || {},
      k = E.hpMul ?? 1;
    if ((E.kind || 'p') !== 'p') return k;
    const alone = !(o.support?.theirs || []).some((s) => s.kind === 'p');
    return k * (1 + 0.09 * clamp(E.came || 0, 0, 5)) * (this.level > 1 ? (alone ? 1.3 : 0.95) : 1);
  }
  makeFoe(kind, o = {}) {
    const s = FOE[kind].stats,
      hp = Math.round(s.hp * this.lv.hp * this.diff.hp * this.tough * (o.hpMul ?? 1) * (o.sacrifice ? 0.55 : 1));
    const e = this.ent({
      kind,
      side: 'b',
      hp,
      maxHp: hp,
      ...pick(s),
      poise: s.poise,
      maxPoise: s.poise,
      front: s.front || 1,
      moves: FOE[kind],
      st: s,
      turn: s.turn,
      z: -4,
      yaw: Math.PI,
      ...o,
    });
    e.brain = BRAINS[o.brain || (o.sacrifice ? 'sacrifice' : kind)](e, this);
    if (e.role === 'enemy' || e.role === 'boss') e.pw = this.powers.theirs;
    this.powers.onFoe(e);
    return e;
  }
  makeAlly(kind, o = {}) {
    const s = FOE[kind].stats;
    const e = this.ent({
      kind,
      side: 'w',
      role: 'ally',
      hp: 60,
      maxHp: 60,
      ...pick(s),
      poise: s.poise,
      maxPoise: s.poise,
      front: 1,
      moves: FOE[kind],
      st: s,
      turn: s.turn,
      ...o,
    });
    e.brain = BRAINS.ally(e, this);
    return e;
  }
  // COVER. e stands diagonally behind f from now on, and takes back whoever takes (brains.js: coverer)
  cover(e, f, dx, dz, jump) {
    if (!f || f.dead || f.boss || e.dead) return;
    e.covers = f;
    e.place = { dx: dx || 1, dz: dz || -1 };
    e.brain = BRAINS.cover(e, this);
    this.emit('cover', { ent: e, of: f, on: true });
    if (jump) this.begin(e, { ...e.moves.comeIn, w: 0.1 + 0.12 * this.rng() });
  }
  // When the pawn in front is taken, the one who covered him stands on the square. The others cover him now
  heir(e) {
    if (this.boss || this.over || e.role !== 'enemy' || e.kind !== 'p') return null;
    let c = this.ents.find((x) => x.covers === e && !x.dead && !x.out && !x.leave);
    if (!c) {
      const s = this.support.list.find((q) => q.side === 'b' && q.kind === 'p' && !q.ent && !q.dead);
      if (!s) return null;
      this.support.enter(s);
      c = s.ent;
    }
    e.role = 'add';
    c.role = 'enemy';
    c.covers = null;
    this.foe = c;
    this.emit('cover', { ent: c, of: e, on: false });
    this.emit('heir', { ent: c, of: e });
    this.emit('slowmo', { scale: 0.35, time: 260 });
    for (const x of this.ents) if (x.covers === e && !x.dead) this.cover(x, c, x.place.dx, x.place.dz);
    return c;
  }
  // the colour of the square on the big board where this room is: a bishop only ever stands on his own
  get squareLight() {
    const q = this.support.sq;
    return ((q & 7) + (q >> 3)) % 2 === 1;
  }
  enemiesOf(e) {
    return this.ents.filter((x) => !x.dead && x.side !== e.side && !x.out);
  }
  nearestFoe(e) {
    let b = null,
      bd = 1e9;
    for (const x of this.ents)
      if (!x.dead && !x.out && x.side !== e.side) {
        const d = dist(e, x);
        if (d < bd) {
          bd = d;
          b = x;
        }
      }
    return b;
  }

  // ------------------------------------------------------------------------------------------------ the beginning
  // Whoever moved onto the other one's square comes flying in, from where he stood on the board.
  setup() {
    // where the two stand when the camera arrives
    const { hero, foe } = this,
      o = this.o,
      d = (this.dir0 = norm(o.from?.x ?? 0, o.from?.z ?? (o.initiative === 'enemy' ? -1 : 1)));
    if (this.boss) {
      this.place(hero, 0, 8.5, 0);
      return;
    }
    if (o.initiative === 'enemy') {
      this.place(hero, 0, 1.5, 0);
      this.place(foe, clamp(d.x * 9.5, -10, 10), clamp(d.z * 9.5, -10, 10));
      hero.yaw = hero.pyaw = hero.ryaw = yawOf(foe.x - hero.x, foe.z - hero.z);
      foe.yaw = foe.pyaw = foe.ryaw = wrap(hero.yaw + Math.PI);
    } else {
      this.place(foe, 0, -1.5, 0);
      this.place(hero, clamp(d.x * 8.5, -10, 10), clamp(d.z * 8.5, -10, 10));
      foe.yaw = foe.pyaw = foe.ryaw = yawOf(hero.x - foe.x, hero.z - foe.z);
      hero.yaw = hero.pyaw = hero.ryaw = wrap(foe.yaw + Math.PI);
    }
  }
  start() {
    const { hero, foe } = this,
      o = this.o;
    this.started = true;
    if (this.boss) {
      this.boss.start();
      this.emit('start', { initiative: 'hero', boss: true });
      return;
    }
    if (o.initiative === 'enemy' && this.polite > 0) {
      /* he waits until you are ready (step) */
    } else if (o.initiative === 'enemy') this.begin(foe, { ...ARRIVE });
    else
      (this.begin(hero, {
        name: 'enter',
        clip: 'enter',
        w: 0.12,
        a: 0.46,
        r: 0.24,
        next: 0.12,
        dmg: Math.round(foe.maxHp * (foe.kind === 'p' ? 0.15 : 0.25)),
        poise: 0,
        pow: 4,
        kb: 3.4,
        kind: 'blunt',
        script: 'landing',
        slam: 3,
        h: 6,
        inv: 1.1,
        land: true,
        opening: true,
      }),
        (foe.sees = true),
        (foe.action = foe.sacrifice && foe.kind === 'r' ? 'offer' : 'brace')); // he sees you coming (stepEnt: sees; the poses: actors/clips.js). Whoever wants to be taken opens his arms
    this.emit('start', { initiative: o.initiative || 'hero' });
    this.support.later(1.9, null, (cut) => {
      if (!cut && !foe.dead)
        this.talk(foe, foe.sacrifice ? 'sacrifice' : this.studied && this.expect(foe) && this.rng() < 0.5 ? 'studied' : 'meet');
    });
  }
  // The very first fight of all: he stands and looks at you until you have moved, struck or dodged once (at most six seconds)
  courtesy(dt) {
    const I = this.in;
    if (this.t < 0.9) return;
    if (this.polite > 0.45 && (Math.hypot(I.mx || 0, I.mz || 0) > 0.3 || I.light || I.heavy || I.dash)) this.polite = 0.45;
    this.polite -= dt;
    if (this.polite <= 0) {
      const s = this.o;
      this.emit('ready');
      if (s.initiative === 'enemy' && !this.foe.mv && !this.foe.dead) this.begin(this.foe, { ...ARRIVE });
    }
  }
  place(e, x, z, yaw) {
    e.x = e.px = e.rx = x;
    e.z = e.pz = e.rz = z;
    if (yaw !== undefined) e.yaw = e.pyaw = e.ryaw = yaw;
  }

  // ------------------------------------------------------------------------------------------------ time
  // input: {mx,mz, ax,az, aim:bool, light,heavy,dash,call,ult}: held buttons, directions in room axes
  update(dt, input) {
    if (!this.started) return;
    if (input) {
      const I = this.in;
      Object.assign(I, input);
      for (const k of BUTTONS) {
        if (I[k] && !this.was[k]) {
          this.buf[k] = this.t;
          this.bufIn[k] = this.hero?.mv || null;
          this.fresh = k;
        }
        this.was[k] = !!I[k];
      }
    }
    this.acc = Math.min(this.acc + dt, 0.12);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.step(DT);
    }
    const a = this.acc / DT;
    for (const e of this.ents) {
      e.rx = lerp(e.px, e.x, a);
      e.ry = lerp(e.py, e.y, a);
      e.rz = lerp(e.pz, e.z, a);
      e.ryaw = e.pyaw + wrap(e.yaw - e.pyaw) * a;
    }
    for (const T of this.teles) {
      T.rx = lerp(T.qx, T.px, a);
      T.rz = lerp(T.qz, T.pz, a);
      T.ryaw = T.qyaw + wrap(T.yaw - T.qyaw) * a;
      T.rprog = T.prog > T.qprog ? lerp(T.qprog, T.prog, a) : T.prog;
    }
    for (const R of this.rings) R.rr = lerp(R.q ?? R.r, R.r, a);
    for (const R of this.rays) R.ryaw = R.q === undefined ? R.yaw : R.q + wrap(R.yaw - R.q) * a;
    for (const p of this.projs) {
      p.rx = lerp(p.px, p.x, a);
      p.rz = lerp(p.pz, p.z, a);
    }
    const C = this.boss?.e.crown;
    if (C) {
      C.rx = lerp(C.qx ?? C.x, C.x, a);
      C.ry = lerp(C.qy ?? C.y, C.y, a);
      C.rz = lerp(C.qz ?? C.z, C.z, a);
      C.rspin = lerp(C.qs ?? C.spin, C.spin, a);
    }
    if (this.flying)
      for (const F of this.flying) {
        F.c.rx = lerp(F.qx ?? F.c.x, F.c.x, a);
        F.c.rz = lerp(F.qz ?? F.c.z, F.c.z, a);
      }
  }
  step(dt) {
    this.before();
    if (this.favour.step(dt)) return; // the world stands still, and one comes
    this.t += dt;
    if (!this.over) this.stats.time += dt;
    if (this.polite > 0) this.courtesy(dt);
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;
    this.hero.gauge = this.over ? 0 : clamp(this.gauge); // (his scarf shows it; when it is decided the light goes out, so that it is the same scarf the wooden piece wears)
    if (this.blind) {
      if (this.listenCd > 0) this.listenCd -= dt;
      for (const e of this.ents)
        if (e.side === 'b' && !e.dead && !e.out && this.t - (e.heard?.t ?? 0) > 1.9) this.emit('breath', { ent: e, x: e.x, z: e.z });
    }
    for (let i = 0; i < this.ents.length; i++) this.stepEnt(this.ents[i], dt);
    if (this.made) walls(this, dt);
    this.collide(dt);
    this.stepProjs(dt);
    this.stepRings(dt);
    if (this.rays.length) this.stepRays(dt);
    this.stepZones(dt);
    if (this.stageT > 0) this.stageT -= dt;
    if (this.sceneT > 0) this.sceneStep(dt);
    else if (this.sceneE > 0) this.sceneE -= dt;
    this.support.step(dt);
    this.powers.step(dt);
    if (this.boss && !this.over) {
      this.boss.slim(dt);
      this.boss.step(dt);
      this.lastRank(dt);
    } else if (this.boss) {
      stepOwn(this, this.boss, dt);
      if (this.boss.fly) this.boss.soar(dt);
    } /* (mated by the stab of somebody he was holding: down comes the hand, and he must stand on the floor again before he can climb) */
    for (let i = this.teles.length - 1; i >= 0; i--) if (!this.teles[i].live) this.teles.splice(i, 1);
    this.end(dt);
  }
  // Pictures fall between two steps (slow motion, screens of 120 and 144 pictures): the eye gets what lies between, of every place and every clock. view.js body() does it for the clock of a blow
  before() {
    for (const e of this.ents) {
      e.px = e.x;
      e.py = e.y;
      e.pz = e.z;
      e.pyaw = e.yaw;
      e.qat = e.at;
      e.qpt = e.pt;
      e.qph = e.phase;
      e.qac = e.action;
    }
    for (const T of this.teles) {
      T.qx = T.px;
      T.qz = T.pz;
      T.qyaw = T.yaw;
      T.qprog = T.prog;
    }
    for (const R of this.rings) R.q = R.r;
    for (const R of this.rays) R.q = R.yaw;
    if (this.flying)
      for (const F of this.flying) {
        F.qx = F.c.x;
        F.qz = F.c.z;
      }
  }
  stepEnt(e, dt) {
    e.hurt.t += dt;
    if (e.dead) {
      if (e.freeze > 0) e.freeze -= dt;
      e.deadT += dt;
      e.at += dt;
      e.pt = clamp(e.at / e.pd);
      this.drift(e, dt);
      return;
    }
    if (e.freeze > 0) {
      e.freeze -= dt;
      if (e.role === 'hero') {
        for (const k of BUTTONS) if (this.buf[k] > 0) this.buf[k] = Math.min(this.t, this.buf[k] + dt);
        this.heroMind(e, 0);
      }
      return;
    } // (while a hit holds everything still, no button grows old)
    if (e.inv > 0) e.inv -= dt;
    if (e.guard > 0) e.guard -= dt;
    if (e.stagIm > 0) e.stagIm -= dt;
    if (e.press > 0 && e.hurt.t > 0.9) e.press = 0;
    e.dashAge += dt;
    for (const k in e.cds) if (e.cds[k] > 0) e.cds[k] -= dt;
    if (e.poise < e.maxPoise && e.stag <= 0 && e.hurt.t > 1.6 && e.role !== 'hero')
      e.poise = Math.min(e.maxPoise, e.poise + e.maxPoise * 0.22 * dt);
    e.wx = e.wz = 0;
    if (e.role === 'hero') this.heroMind(e, dt);
    if (e.stag > 0) {
      e.stag -= dt;
      e.at += dt;
      e.pt = clamp(e.at / e.pd);
      if (e.stag <= 0) {
        e.stagIm = 1.4;
        e.poise = e.maxPoise;
        this.idle(e);
        if (e.brain) e.brain.reset('up');
      }
    } else if (e.stun > 0) {
      e.stun -= dt;
      e.at += dt;
      e.pt = clamp(e.at / e.pd);
      if (e.stun <= 0) {
        this.idle(e);
        if (e.brain) e.brain.reset();
      }
    } else if (e.dash) this.stepDash(e, dt);
    else if (e.mv) this.stepMove(e, dt);
    else if (e.sees) {
      e.at += dt;
      if (!e.fixed) e.yaw = turnTo(e.yaw, yawOf(this.hero.x - e.x, this.hero.z - e.z), 7 * dt);
      if (!this.hero.mv?.opening || e.at > 1) {
        e.sees = false;
        this.idle(e);
      }
    } else if (e.flee || e.goes) this.away(e, dt);
    else if (e.cheer) this.joy(e, dt);
    else if (e.brain && (this.sceneT + this.sceneE > 0 || this.truce) && !this.over) {
      if (!e.fixed) e.yaw = turnTo(e.yaw, yawOf(this.hero.x - e.x, this.hero.z - e.z), 2 * dt);
    } else if (e.brain && !this.over && this.polite > 0 && e.side === 'b')
      e.yaw = turnTo(e.yaw, yawOf(this.hero.x - e.x, this.hero.z - e.z), 3 * dt);
    else if (e.brain && !this.over && !(this.boss && this.t < this.boss.hold && e.side === 'b')) e.brain.step(dt);
    this.walk(e, dt);
    this.drift(e, dt);
  }
  idle(e) {
    if (e.tele) {
      this.teleEnd(e.tele, false);
      e.tele = null;
    }
    e.action = 'idle';
    e.phase = 'loop';
    e.mv = null;
    e.script = null;
    e.at = e.pT = 0;
    e.pt = 0;
    e.pd = 1;
    e.charge = 0;
    e.glow = 0;
    e.ghost = false;
    e.y = 0;
  }

  // ------------------------------------------------------------------------------------------------ feet
  walk(e, dt) {
    const s = e.slowT > 0 ? ((e.slowT -= dt), 0.6) : 1;
    let tx = e.wx * s,
      tz = e.wz * s;
    const a = e.accel * dt;
    const dx = tx - e.vx,
      dz = tz - e.vz,
      d = Math.hypot(dx, dz);
    if (d <= a) {
      e.vx = tx;
      e.vz = tz;
    } else {
      e.vx += (dx / d) * a;
      e.vz += (dz / d) * a;
    }
    e.speed = Math.hypot(e.vx, e.vz);
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    if (!e.mv && !e.dash && e.stag <= 0 && e.stun <= 0) {
      const run = e.speed > 0.6;
      if (run !== (e.action === 'run')) {
        e.action = run ? 'run' : e.guard > 0 ? 'guard' : 'idle';
        e.at = 0;
      }
    }
    // footsteps: the blindfolded live on these
    if (e.speed > 0.6 && e.y < 0.05) {
      e.stride = (e.stride || 0) + e.speed * dt;
      const L = e.height * 0.62;
      if (e.stride > L) {
        e.stride -= L;
        e.foot = !e.foot;
        this.emit('step', { ent: e, weight: e.mass, x: e.x, z: e.z });
      }
    }
  }
  drift(e, dt) {
    if (!e.kx && !e.kz) return;
    e.x += e.kx * dt;
    e.z += e.kz * dt;
    const f = Math.exp(-9 * dt);
    e.kx *= f;
    e.kz *= f;
    if (Math.abs(e.kx) + Math.abs(e.kz) < 0.15) e.kx = e.kz = 0;
  }
  push(e, dx, dz, metres) {
    const v = (metres * 9) / Math.sqrt(Math.max(0.6, e.mass));
    e.kx = dx * v;
    e.kz = dz * v;
  }
  collide(dt) {
    const E = this.ents;
    for (const e of E) {
      if (e.out || e.fixed) continue;
      // each other
      if (!e.ghost && e.y < 1.2 && !e.dead)
        for (const f of E) {
          if (f.id <= e.id || f.dead || f.ghost || f.out || f.y >= 1.2) continue;
          const dx = f.x - e.x,
            dz = f.z - e.z,
            R = (e.body ?? e.r) + (f.body ?? f.r),
            d = Math.hypot(dx, dz);
          if (d < R && d <= 1e-4) {
            e.x += 0.01;
            continue;
          }
          if (d < R) {
            const p = R - d,
              me = e.fixed ? 1e9 : e.mass,
              mf = f.fixed ? 1e9 : f.mass,
              a = mf / (me + mf);
            e.x -= (dx / d) * p * a;
            e.z -= (dz / d) * p * a;
            f.x += (dx / d) * p * (1 - a);
            f.z += (dz / d) * p * (1 - a);
          }
        }
      // things
      if (e.y < 1.6)
        for (const c of this.cols) {
          if (c.gone || (c.fly && (e.dash || e.inv > 0) && !c.fly.hit.has(e))) continue;
          const n = pushOut(e, c);
          if (!n) continue;
          const v = -(e.kx * n.x + e.kz * n.z);
          if (v > 9) {
            this.slamInto(e, n, v, c);
            if (this.cols.indexOf(c) < 0 || c.gone) continue;
          }
          e.x += n.x * n.p;
          e.z += n.z * n.p;
        }
      // walls
      const L = this.half - e.r;
      let nx = 0,
        nz = 0;
      if (e.x > L) {
        e.x = L;
        nx = -1;
      } else if (e.x < -L) {
        e.x = -L;
        nx = 1;
      }
      if (e.z > L) {
        e.z = L;
        nz = -1;
      } else if (e.z < -L) {
        e.z = -L;
        nz = 1;
      }
      if (nx || nz) {
        e.wall = this.t;
        e.wnx = nx;
        e.wnz = nz;
        const v = -(e.kx * nx + e.kz * nz);
        if (v > 9 && !e.dead) this.slamInto(e, { x: nx, z: nz }, v, null);
        if (nx && e.kx * nx < 0) e.kx = 0;
        if (nz && e.kz * nz < 0) e.kz = 0;
      }
    }
  }
  // thrown against a wall or a column: that hurts too
  slamInto(e, n, v, col) {
    const p = v > 22 ? 4 : v > 15 ? 3 : 2;
    e.kx = n.x * v * 0.12;
    e.kz = n.z * v * 0.12;
    this.emit('wallHit', { ent: e, x: e.x - n.x * e.r, z: e.z - n.z * e.r, nx: n.x, nz: n.z, power: p, col: col?.id });
    if (col) this.breakCol(col, -n.x, -n.z, p);
    if (e.side === 'b' && e.kbBy) {
      this.hurt(e.kbBy, e, { dmg: 8 + v * 0.45, poise: 24, pow: 2, kb: 0, kind: 'blunt', dx: n.x, dz: n.z, wall: true });
      this.mark('!', 'Pin', e, 3);
      if (!e.dead) this.powers.on('wallslam', e);
    }
  }
  /** by: he knocks it over himself, so it does not fall on him */
  breakCol(c, dx, dz, power, by = null) {
    if (c.gone || c.hp >= 99) return;
    c.hp -= power >= 4 ? 10 : c.pawn ? Math.max(1, power) : power >= 3 ? 2 : 1;
    if (c.hp <= 0) {
      const X = c.x,
        Z = c.z,
        s = typeof c.stump === 'function' ? c.stump(dx, dz) : c.stump ? { r: c.stump } : null;
      if (s) Object.assign(c, s, { hw: 0, hd: 0, low: true, hp: 99, stump: 0 });
      else c.gone = true;
      /* what is left of a column stays in the way: low, bolts fly over it. A brazier that has toppled lies somewhere else */ this.emit(
        'propBreak',
        { id: c.id, x: X, z: Z, dx, dz, power },
      );
      if (c.coals) this.spill(c, dx, dz);
      if (c.trap) {
        this.springs(c, dx, dz, by);
        c.trap = null;
      }
      if (c.pawn) this.boss?.tear(c);
      this.powers.on('break', c);
    } else this.emit('propHit', { id: c.id, x: c.x, z: c.z, dx, dz, power });
  }

  // What hangs over a square comes down on whoever stands below, friend or foe: the cage, the chandelier, the scaffold. What stands topples the way
  // it was struck: columns, bookcases (S4 draws it falling). An enemy loses a good fifth of his life and his breath, you a fifth of a pawn's.
  // Whoever knows the names of the traps laughs
  trapZone(c, dx, dz) {
    const t = c.trap,
      L = t.topple || 0;
    if (L && t.dir) [dx, dz] = t.dir(dx, dz);
    const n = norm(dx, dz),
      r = L ? L / 2 : t.r || 2.2;
    return { L, w: t.w || 1.7, r, dx: n.x, dz: n.z, yaw: yawOf(n.x, n.z), x: L ? c.x + n.x * r : t.x, z: L ? c.z + n.z * r : t.z };
  }
  springs(c, dx = 0, dz = -1, by = null) {
    const t = c.trap,
      time = t.time || 0.7,
      { L, w, r, x, z, yaw, ...n1 } = this.trapZone(c, dx, dz),
      n0 = { x: n1.dx, z: n1.dz },
      at = { trap: t.kind || 'trap', side: 'n', owner: null, heavy: true, time, off: 0 };
    const T = L ? this.tele({ ...at, shape: 'lane', len: L, w }, c.x, c.z, yaw) : this.tele({ ...at, shape: 'circle', r }, x, z, 0);
    T.locked = true;
    const more = { x, z, r, time, kind: t.kind, topple: L, w, x0: c.x, z0: c.z, dx: n0.x, dz: n0.z };
    if (L)
      (this.heaps ||= []).push([
        [c.x, c.z],
        [c.x + n0.x * L, c.z + n0.z * L],
      ]); // (there lie its stones, or its books: page())
    this.emit('trap', { ...more, id: c.id });
    this.support.later(
      time,
      (p) => {
        T.prog = p;
        T.left = time * (1 - p);
      },
      (cut) => {
        this.teleEnd(T, !cut);
        this.emit('land', { ...more, ent: null, power: 4, kind: 'trap', what: t.kind, side: 'n' });
        if (cut) return;
        for (const e of [...this.ents])
          if (
            e !== by &&
            !e.dead &&
            !e.out &&
            e.y < 1.2 &&
            (L
              ? distToPath(e.x, e.z, [
                  [c.x, c.z],
                  [c.x + n0.x * L, c.z + n0.z * L],
                ]).d <
                w / 2 + e.r * 0.55
              : Math.hypot(e.x - x, e.z - z) < r + e.r * 0.55)
          ) {
            const d = L
                ? {
                    x: -n0.z * Math.sign((e.z - z) * n0.x - (e.x - x) * n0.z || 1),
                    z: n0.x * Math.sign((e.z - z) * n0.x - (e.x - x) * n0.z || 1),
                  }
                : norm(e.x - x, e.z - z),
              foe = e.side === 'b',
              k = (t.dmg || 26) / 26;
            const dmg = foe ? (e.boss ? e.seg * 0.3 : e.maxHp * (e.role === 'enemy' ? 0.2 : 0.5)) * k : 20 * k;
            const got = this.hurt({ side: foe ? 'w' : 'b', role: 'support', kind: 'trap', x, z }, e, {
              dmg,
              poise: 0,
              pow: foe ? 4 : 3,
              kb: foe ? 1.5 : 3,
              kind: 'blast',
              dx: d.x,
              dz: d.z,
            });
            if (!foe || got === 'miss' || got === 'block' || e.dead) continue;
            this.mark('!!', t.name || 'It was a trap', e, 0);
            if (!e.fixed && e.role !== 'boss') this.stagger(e, null, 1.9);
          }
      },
    );
  }
  // a brazier falls the way it was hit, and its coals burn whoever stands in them, friend or foe
  spill(c, dx, dz) {
    const x = clamp(c.x + dx * 1.5, -11, 11),
      z = clamp(c.z + dz * 1.5, -11, 11);
    this.zone({ x, z, r: c.coals, life: 7, dmg: 4, foe: 5, every: 0.4, tick: 0.1, kind: 'coals', side: 'n' });
  }

  // ------------------------------------------------------------------------------------------------ the hero
  // Checkmate: ten metres of king fall along x. The little one steps out of the way, turns round and watches
  makeRoom(e, dt) {
    const K = this.boss.e,
      d = K.x > 0 ? -1 : 1,
      al = (e.x - K.x) * d,
      off = e.z - K.z;
    let s = off >= 0 ? 1 : -1;
    if (Math.abs(K.z + s * 3.6) > 10.8) s = -s;
    if (al > -3.4 && al < 11.5 && off * s < 3.5) {
      const v = Math.min(e.st.speed, 5.6),
        side = Math.abs(off) < 1.6 && Math.abs(al) < 2.8 ? 0.5 : 0;
      e.wz = s * v;
      e.wx = side * v * d;
      e.yaw = turnTo(e.yaw, yawOf(e.wx, e.wz), 14 * dt);
    } else e.yaw = turnTo(e.yaw, yawOf(K.x + d * 5 - e.x, K.z - e.z), 6 * dt);
  }
  // Won: he turns to us and writes the move down (S3: 'win' in clips.js, note.js). When most of it is there, any button brings the cards at once
  // ...but first a few steps to where there is floor to write on: nothing stands on the words, nothing between them and us. Only to where he can walk, round whatever stands about: e.way
  page(e) {
    const W = e.kind === 'r' ? 3.0 : e.kind === 'n' ? 2.6 : 2.3,
      H = e.height,
      C = 0.6,
      N = 38,
      at = (i) => -11.1 + i * C,
      K = this.ents.find((o) => o.dead && o.side === 'b' && (o.role === 'enemy' || o.role === 'guard')),
      hung = this.cols.filter((c) => !c.gone && c.trap && !c.trap.topple).map((c) => c.trap); // (hung: a chandelier, a moon... between the eye and him)
    const on = (x, z, m, gone) =>
      this.cols.some(
        (c) =>
          (gone ? c.gone && (c.r || c.hw) > 1.2 : !c.gone) &&
          (c.r
            ? Math.hypot(c.x - x, c.z - z) < c.r + m
            : Math.hypot(Math.max(0, Math.abs(c.x - x) - c.hw), Math.max(0, Math.abs(c.z - z) - c.hd)) < m),
      );
    // (worse than `lim` is bad enough: it only grows, and the search has a better place already)
    const bad = (x, z, lim = 99) => {
      if (!inRoom(x, z, 0.8) || z > 7.4 || on(x, z, e.r + 0.35)) return 99;
      const nx = clamp(x, W - 11.3, 11.3 - W),
        E = victoryView(x, z, H).e,
        up = (px, py, pz) =>
          hung.some((t) => {
            const u = clamp(
              ((t.x - px) * (E[0] - px) + (t.z - pz) * (E[2] - pz)) / ((E[0] - px) ** 2 + (E[2] - pz) ** 2),
              clamp((3 - py) / (E[1] - py)),
              1,
            );
            return Math.hypot(px + (E[0] - px) * u - t.x, pz + (E[2] - pz) * u - t.z) < 1.4;
          });
      const h = -0.21 * W;
      let s = Math.max(0, Math.abs(x) - 11.7 + W) * 1.5;
      for (let i = -2; i <= 2; i++)
        for (const b of [1.2, 1.9]) {
          if (s > lim) return s;
          const px = nx + i * 0.42 * W,
            pz = z + b;
          s +=
            on(px, pz, 0.15) || on(px + h, pz, 0.1) || on(px, pz + 0.35, 0.1) || on(px + h, pz + 0.35, 0.1)
              ? 1
              : 0.6 * hides(this.cols, px, 0.05, pz, ...E); // (and half way to the next one, to the left, where the line begins: a match is thin)
          if (on(px, pz, 0.1, true)) s += 0.5;
          if (K && Math.hypot(K.x - px, K.z - pz) < 1) s += 0.4;
          if (this.zones.some((q) => Math.hypot(q.x - px, q.z - pz) < 1)) s += 0.3;
          if (this.heaps?.some((l) => distToPath(px, pz, l).d < 1.1)) s += 0.5;
          if (this.steps?.some((c) => Math.hypot(Math.max(0, px + h - c.x, c.x - px), c.z - pz) < c.r + 0.1)) s += 0.7; // (the letters would break at its rim)
          if (up(px, 0.05, pz)) s += 0.35;
        }
      for (const y of [0.3, 0.6, 0.95]) s += hides(this.cols, x, y * H, z, ...E) + (up(x, y * H, z) ? 0.7 : 0);
      return s;
    };
    let best = [e.x, Math.min(e.z, 7.4)],
      bs = bad(e.x, e.z) - 0.6,
      to = -1;
    e.way = [best];
    if (bs <= 0) return best;
    const far = new Float32Array(N * N).fill(1e9),
      from = new Int16Array(N * N).fill(-1),
      shut = new Int8Array(N * N),
      cell = (v) => clamp(Math.round((v + 11.1) / C), 0, N - 1),
      Q = [cell(e.x) * N + cell(e.z)];
    far[Q[0]] = 0;
    const open = (i, j) => {
      const k = i * N + j;
      if (!shut[k]) shut[k] = on(at(i), at(j), e.r + 0.12) ? 1 : 2;
      return shut[k] === 2;
    };
    for (let n = 0; n < Q.length; n++) {
      const k = Q[n],
        i = (k / N) | 0,
        j = k % N;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const p = i + a,
            q = j + b,
            m = p * N + q,
            d = far[k] + C * Math.hypot(a, b);
          if (
            (!a && !b) ||
            p < 0 ||
            q < 0 ||
            p >= N ||
            q >= N ||
            d > 8.6 ||
            d > far[m] - 0.001 ||
            !open(p, q) ||
            (a && b && !(open(p, j) && open(i, q)))
          )
            continue;
          far[m] = d;
          from[m] = k;
          Q.push(m);
        }
    }
    for (const k of new Set(Q)) {
      const c = far[k] * 0.16;
      if (c > bs - 0.01) continue;
      const x = at((k / N) | 0),
        z = at(k % N),
        s = bad(x, z, bs - c) + c;
      if (s < bs - 0.01) {
        bs = s;
        best = [x, z];
        to = k;
      }
    }
    // nothing there (he stands south of the giant pencil, shut in): the best place as the crow flies, he squeezes through
    if (bs > 50)
      for (let k = 0; k < N * N; k++) {
        const x = at((k / N) | 0),
          z = at(k % N),
          c = Math.hypot(x - e.x, z - e.z) * 0.16;
        if (c > 1.4 || c > bs - 0.01) continue;
        const s = bad(x, z, bs - c) + c;
        if (s < bs - 0.01) {
          bs = s;
          best = [x, z];
        }
      }
    const P = [];
    for (let k = to; k >= 0; k = from[k]) P.unshift([at((k / N) | 0), at(k % N)]);
    const clear = (a, b) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
      for (let i = 1; i <= n; i++) if (on(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), e.r + 0.08)) return false;
      return true;
    };
    e.way = [];
    for (let p = [e.x, e.z], i = 0; i < P.length - 1; e.way.push(p)) {
      let j = P.length - 1;
      while (j > i + 1 && !clear(p, P[j])) j--;
      p = P[(i = j)];
    }
    if (!e.way.length) e.way.push(best);
    return best;
  }
  triumph(e, dt) {
    if (e.dead || e.held || this.homeE || this.endT < 0.16 || (this.done && e.action !== 'win')) return;
    if (e.action !== 'win') {
      if (e.dash || e.stun > 0 || e.stag > 0 || (e.mv && (e.phase !== 'recover' || e.y > 0.05))) {
        if (this.endT < 4) this.endDelay = Math.max(this.endDelay || 0.9, this.endT + 0.4);
        return;
      }
      if (e.mv) {
        this.cancel(e);
        this.idle(e);
      }
      const P = (e.page ||= this.page(e)),
        d = Math.hypot(P[0] - e.x, P[1] - e.z),
        Y = e.way;
      e.pageT = (e.pageT || 0) + dt;
      if (Y.length > 1 && Math.hypot(Y[0][0] - e.x, Y[0][1] - e.z) < 0.4) Y.shift();
      if (d > 0.35 && e.pageT < 1.5) {
        const dx = Y[0][0] - e.x,
          dz = Y[0][1] - e.z,
          l = Math.hypot(dx, dz) || 1,
          v = Math.min(e.st.speed * 1.1, 8.5) * clamp(d / 0.9, 0.35);
        e.wx = (dx / l) * v;
        e.wz = (dz / l) * v;
        e.yaw = turnTo(e.yaw, yawOf(e.wx, e.wz), 13 * dt);
        this.endDelay = this.endT + 1.6;
        return;
      }
      this.idle(e);
      e.action = 'win';
      this.endDelay = Math.max(this.endDelay || 0, this.endT + 1.25);
      this.emit('triumph', { ent: e });
    }
    e.at += dt;
    e.yaw = turnTo(e.yaw, Math.PI, 11 * dt);
    if (!this.done && e.at > 0.55)
      for (const k of ['light', 'heavy', 'dash']) if (this.t - (this.buf[k] ?? -9) < 0.05) this.endDelay = this.endT;
  }
  // The giant lies there. As soon as he has come to rest, the little one jumps up on him, and there he stands (K.perch: where one can, S3's actor works it out)
  climb(e, dt) {
    const K = this.boss.e,
      P = K.perch,
      C = (this.peak ||= { t: -1 }),
      W = 0.2,
      A = 0.58,
      R = 0.24;
    K.climber = e;
    this.boss.crush();
    if (C.t < 0) {
      if (e.mv || e.dash || e.stun > 0) return;
      if (!P || this.endT < 2.5 || this.homeE || this.done) {
        this.makeRoom(e, dt);
        return;
      }
      C.t = 0;
      C.x = e.x;
      C.z = e.z;
      C.yaw = yawOf(P.x - e.x, P.z - e.z);
      e.ghost = true;
      e.kx = e.kz = 0;
      e.action = 'enter';
      e.phase = 'windup';
      e.at = 0;
      this.endDelay = Math.max(this.endDelay || 0, this.endT + 3.6);
      this.emit('climb', { ent: e, to: P });
    }
    const t = (C.t += dt);
    e.vx = e.vz = 0;
    if (t < W + A + R) e.at = t;
    else e.at += dt;
    if (t < W) {
      e.pt = t / W;
      e.yaw = turnTo(e.yaw, C.yaw, 14 * dt);
    } else if (t < W + A) {
      const k = (t - W) / A;
      e.phase = 'active';
      e.pt = k;
      e.x = lerp(C.x, P.x, k);
      e.z = lerp(C.z, P.z, k);
      e.y = P.y * k + 4 * (1.2 + 0.25 * P.y) * k * (1 - k);
      if (k > 0.35) e.yaw = turnTo(e.yaw, Math.PI, 9 * dt);
    } else {
      if (!C.up) {
        C.up = true;
        e.x = P.x;
        e.z = P.z;
        e.y = e.floor = P.y;
        e.stand = P;
        e.phase = 'recover';
        this.emit('peak', { ent: e, x: P.x, y: P.y, z: P.z });
      }
      e.yaw = turnTo(e.yaw, Math.PI, 12 * dt);
      if (t < W + A + R) e.pt = (t - W - A) / R;
      else if (e.action !== 'peak') {
        e.action = 'peak';
        e.phase = 'loop';
        e.at = 0;
        e.pt = 0;
      } else if (!this.done && e.at > 1)
        for (const k of ['light', 'heavy', 'dash']) if (this.t - (this.buf[k] ?? -9) < 0.05) this.endDelay = this.endT;
    }
  }
  heroMind(e, dt) {
    const I = this.in,
      st = e.st,
      M = e.moves;
    const buf = (k) =>
      this.buf[k] !== undefined &&
      (this.t - this.buf[k] <= BUFFER[k] || (this.buf[k] > 0 && e.mv && this.bufIn[k] === e.mv && (k === 'light' || k === 'heavy'))); // a blow pressed within a blow counts until that one lets go of him, however long it takes
    if (this.sceneT > 0 && !this.over) {
      e.aimYaw = this.boss ? yawOf(this.boss.e.x - e.x, this.boss.e.z - e.z) : e.yaw;
      if (!e.mv && !e.dash && e.stag <= 0) e.yaw = turnTo(e.yaw, e.aimYaw, 5 * dt);
      return;
    }
    if (this.over || e.held) {
      if (this.boss?.mated && !e.dead && !e.held) this.climb(e, dt);
      else if (this.over?.win && !this.boss) this.triumph(e, dt);
      return;
    }
    if (e.riposte > 0) e.riposte -= dt;
    if (e.dashStrike > 0) e.dashStrike -= dt;
    if (e.chainT > 0 && !e.mv && (e.chainT -= dt) <= 0) e.chain = 0;
    if (e.charges < st.charges && (e.chargeT -= dt) <= 0) {
      e.charges++;
      e.chargeT = st.dashCd;
    }
    const hN = M.heavy.charges || 1;
    if (e.heavyN < hN && (e.heavyT -= dt) <= 0) {
      e.heavyN++;
      e.heavyT = this.powers.cd(M.heavy.cd || 0);
    }
    // where he wants to look
    const moving = Math.hypot(I.mx, I.mz) > 0.15;
    const moveYaw = moving ? yawOf(I.mx, I.mz) : e.yaw;
    e.aimYaw = I.aim && Number.isFinite(I.ax + I.az) ? yawOf(I.ax, I.az) : this.autoAim(e, moveYaw, moving);
    this.heroGuide(e);
    const F = this.fresh;
    if (F) {
      this.fresh = null;
      if (
        F === 'ult'
          ? this.gauge < 1
          : F === 'heavy'
            ? e.heavyN <= 0 && e.heavyT > BUFFER.heavy
            : F === 'dash' && e.charges <= 0 && e.chargeT > BUFFER.dash
      ) {
        this.buf[F] = -9;
        this.emit('notYet', { what: F, ent: e });
      }
    } // a button that can't answer says so
    if (e.stag > 0 || (e.stun > 0 && e.at < 0.16)) return;
    const m = e.mv,
      ph = e.phase;
    // DASH: gets you out of everything except the instant of your own blow
    if (
      buf('dash') &&
      e.charges > 0 &&
      !e.dash &&
      !(m && ((ph === 'active' && !m.free) || m.locked || m.name === 'brilliant' || m.name === 'enter'))
    ) {
      if (e.stun <= 0 || e.at > 0.16) {
        this.buf.dash = -9;
        this.dash(e, moving ? moveYaw : I.aim && e.kind === 'b' ? wrap(e.aimYaw + Math.PI) : e.yaw);
        return;
      }
    }
    if (e.stun > 0) return;
    if (buf('call')) {
      this.buf.call = -9;
      this.support.call(e);
    }
    if (this.blind && buf('listen') && this.listenCd <= 0) {
      this.buf.listen = -9;
      this.listen(e);
    }
    const next = m ? (m.next ?? 9) * this.powers.haste(e) : 0,
      open = !e.dash && (!m || (ph === 'recover' && e.pT >= next)); // (who strikes 60% faster also strikes again 60% sooner)
    const soft =
      !e.dash &&
      (!m || (ph === 'recover' && e.pT >= Math.min(next, 0.05)) || (ph === 'windup' && m.name.startsWith('light') && e.pT < 0.06));
    if (buf('ult') && this.gauge >= 1 && soft) {
      this.buf.ult = -9;
      this.gauge = 0;
      e.chain = 0;
      this.begin(e, M.brilliant);
      this.powers.on('ult', e);
      this.mark('!!', 'Brilliant move', e, 0);
      this.stats.brilliant = (this.stats.brilliant || 0) + 1;
      return;
    }
    // (a special after a special takes its full time: hammering it must never be worth more than drawing back. Whoever still holds it after a dash or a blow draws back again)
    {
      const press = buf('heavy');
      if ((press || (I.heavy && M.heavy.hold)) && (m?.name === 'heavy' ? open : soft) && e.heavyN > 0) {
        this.buf.heavy = -9;
        e.idleDraw = !press && this.byLight;
        this.byLight = false;
        this.useHeavy(e);
        return;
      }
    }
    if ((buf('light') || I.light) && open) {
      this.buf.light = -9;
      this.strike(e);
      return;
    }
    // walking
    const w = m ? (ph === 'windup' && m.aimWalk ? m.aimWalk : m.walk || (ph === 'recover' && e.pT > next ? 0.6 : 0)) : 1;
    if (!e.dash && moving && w > 0) {
      const mag = Math.min(1, Math.hypot(I.mx, I.mz)),
        v = st.speed * mag * w * this.powers.speed(e);
      const n = Math.hypot(I.mx, I.mz);
      e.wx = (I.mx / n) * v;
      e.wz = (I.mz / n) * v;
    }
    if (!m && !e.dash) {
      const look = e.kind === 'b' ? e.aimYaw : moving ? moveYaw : e.yaw;
      e.yaw = turnTo(e.yaw, look, (e.kind === 'r' ? 9 : 18) * dt);
    }
  }
  // Blindfolded: hold your breath and listen. A wave runs through the whole room, and somebody who can see calls where the next blow comes from
  listen(e) {
    this.listenCd = 5;
    this.callNext = 1;
    for (const f of this.enemiesOf(e)) f.heard = { x: f.x, z: f.z, t: this.t };
    this.stats.listened = (this.stats.listened || 0) + 1;
    this.emit('listen', { ent: e, x: e.x, z: e.z });
  }
  callOut(T) {
    const h = this.hero,
      x = T.owner?.x ?? T.px,
      z = T.owner?.z ?? T.pz,
      dx = x - h.x,
      dz = z - h.z;
    this.callNext--;
    this.emit('callout', {
      dir: Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 'left' : 'right') : dz < 0 ? 'ahead' : 'behind',
      time: T.left,
      ent: T.owner,
      x,
      z,
    });
  }
  // Without a mouse he turns to whoever is in front of him, or to the only one there is. (Blindfolded: to where he last heard him)
  // assist: the setting 'Aim assist'. Off: every blow goes exactly where you point, or where you walk
  autoAim(e, yaw, moving) {
    if (this.assist === false) return yaw;
    let best = null,
      bs = 1e9;
    const far = e.kind === 'b';
    for (const f of this.ents) {
      if (f.dead || f.out || f.side === e.side) continue;
      const d = dist(e, f);
      let q = f;
      if (this.blind && d > 3.6) {
        q = f.heard;
        if (!q || this.t - q.t > 4) continue;
      }
      const a = Math.abs(wrap(yawOf(q.x - e.x, q.z - e.z) - yaw));
      const s = d * (far ? 0.5 : 1) + a * (moving ? 3 : 1);
      if (s < bs) {
        bs = s;
        best = q;
      }
    }
    if (!best) return yaw;
    const d = Math.hypot(best.x - e.x, best.z - e.z);
    return far || d < 9 ? yawOf(best.x - e.x, best.z - e.z) : yaw;
  }
  lockOn(e, yaw, range, cone) {
    let best = null,
      bs = 1e9;
    if (this.assist === false && e.role === 'hero' && cone < 1.5) return null;
    for (const f of this.ents) {
      if (f.dead || f.out || f.side === e.side || f.y > 2.2) continue;
      const d = dist(e, f) - f.r,
        a = Math.abs(wrap(yawOf(f.x - e.x, f.z - e.z) - yaw));
      if (d > range || a > cone) continue;
      const s = d + a * 2.5;
      if (s < bs) {
        bs = s;
        best = f;
      }
    }
    return best;
  }
  strike(e) {
    const M = e.moves;
    if (e.riposte > 0) {
      const f = e.riposteOn && !e.riposteOn.dead ? e.riposteOn : this.nearestFoe(e);
      if (f && dist(e, f) < (M.riposte.beam ? 40 : 10)) {
        e.riposte = 0;
        e.chain = 0;
        this.begin(e, M.riposte, f);
        return;
      }
    }
    if (e.kind === 'b') {
      const near = this.lockOn(e, e.aimYaw, 2.2, 1.6);
      this.begin(e, near && near.y < 1 ? M.sweep : M.light1, near);
      return;
    }
    let i = e.chain;
    if (e.dashStrike > 0) {
      i = CHAIN[e.kind].length - 1;
      e.dashStrike = 0;
    }
    this.begin(e, M[CHAIN[e.kind][i]]);
    e.chain = (i + 1) % CHAIN[e.kind].length;
    e.chainT = 0.5;
  }
  useHeavy(e) {
    const m = e.moves.heavy;
    if (m.cd) {
      if (e.heavyN === (m.charges || 1)) e.heavyT = this.powers.cd(m.cd);
      e.heavyN--;
    }
    e.chain = 0;
    this.begin(e, m);
  }
  dash(e, yaw) {
    const st = e.st;
    if (e.mv) this.cancel(e);
    e.charges--;
    if (e.charges === st.charges - 1) e.chargeT = st.dashCd;
    e.stun = 0;
    e.dash = { t: 0, T: st.dashT, d: st.dash * this.powers.dash(e), yaw, dx: fx(yaw), dz: fz(yaw), run: 0, x0: e.x, z0: e.z };
    e.from = { x: e.x, z: e.z };
    e.dashAge = 0;
    e.inv = Math.max(e.inv, st.inv + this.powers.inv(e));
    e.ghost = true;
    e.yaw = yaw;
    e.action = 'dash';
    e.phase = 'active';
    e.at = 0;
    e.pd = st.dashT;
    e.pt = 0;
    e.kx = e.kz = 0;
    e.y = 0;
    // remember how he dodges
    const T = this.threat(e);
    if (T) {
      const f = this.nearestFoe(e);
      if (f) {
        const rel = wrap(yaw - yawOf(f.x - e.x, f.z - e.z));
        const H = this.habit;
        H.n++;
        const k = Math.abs(rel) < 0.8 ? 'fwd' : Math.abs(rel) > 2.35 ? 'back' : rel > 0 ? 'left' : 'right';
        H[k]++;
        H.last = k;
        H.early = lerp(H.early, T.left, 0.35);
        if (H.n >= 6 && k !== 'fwd' && H[k] / H.n > 0.62) this.talk(f, 'habit_' + k);
      }
    }
    this.emit('dash', { ent: e, yaw });
    this.powers.on('dash', e);
  }
  stepDash(e, dt) {
    const D = e.dash;
    D.t += dt;
    e.at += dt;
    e.pt = clamp(D.t / D.T);
    const s = D.d * (1 - (1 - e.pt) ** 1.6),
      st = s - D.run;
    D.run = s;
    e.x += D.dx * st;
    e.z += D.dz * st;
    if (e.st.over) e.y = Math.sin(e.pt * Math.PI) * 1.7;
    if (D.t >= D.T) {
      this.passed(e, D);
      e.dash = null;
      e.ghost = false;
      e.y = 0;
      e.dashStrike = 0.16;
      e.vx = D.dx * e.speedMax * 0.7;
      e.vz = D.dz * e.speedMax * 0.7;
      this.idle(e);
      this.powers.on('dashEnd', e);
    }
  }
  // from the second level on the pawns know the rule nobody believes in: hurry past one, or come to a stop at his shoulder, and he takes you in passing. (Those who only help: in the last level, and only when you go close by)
  passed(e, D) {
    if (this.level < 2 || this.blind || this.o.gentle || this.support.taking()) return;
    const vx = e.x - D.x0,
      vz = e.z - D.z0,
      L = Math.hypot(vx, vz);
    if (L < 2) return;
    for (const f of this.ents)
      if (
        f.side === 'b' &&
        f.kind === 'p' &&
        f.brain &&
        !f.dead &&
        !f.out &&
        f.stag <= 0 &&
        f.stun <= 0 &&
        f.mv?.name !== 'passant' &&
        !f.promoRun &&
        !(f.cds.passant > 0) &&
        e.riposte <= 0
      ) {
        const al = ((f.x - D.x0) * vx + (f.z - D.z0) * vz) / L,
          off = Math.abs((f.x - D.x0) * vz - (f.z - D.z0) * vx) / L,
          dx = e.x - f.x,
          dz = e.z - f.z,
          end = Math.hypot(dx, dz) || 1,
          by = al > 0.3 && al < L - 0.2,
          add = f.role === 'add';
        if (
          add
            ? this.level > 2 && by && off < 1.9
            : by
              ? off < 2.6
              : al >= L - 0.2 && end < 2.6 && (dx * fx(f.yaw) + dz * fz(f.yaw)) / end < 0.2
        ) {
          if (f.mv && f.phase !== 'recover') {
            if (!add) f.passT = this.t;
          } else this.takes(f);
          return;
        }
      }
  }
  takes(f) {
    f.passT = 0;
    f.cds.passant = 6;
    if (f.mv) this.cancel(f);
    f.brain.reset('passed');
  } // (in the middle of a blow he remembers it, and takes when the blow is over: toRecover)
  // the floor shows how your piece moves
  heroGuide(e) {
    if (this.blind) {
      this.guide = null;
      return;
    } // the floor must not tell what you haven't heard
    const f = this.nearestFoe(e);
    let hot = -1;
    const g = (this.guide ||= {});
    g.kind = e.kind;
    g.aim = e.mv === e.moves.heavy ? e.phase === 'windup' : !!this.in.heavy && !e.mv;
    if (f) {
      const a = yawOf(f.x - e.x, f.z - e.z),
        d = dist(e, f);
      if (e.kind === 'p') {
        const k = snapYaw(a, 4, 0.5);
        if (Math.abs(wrap(a - k)) < 0.25 && d < 6) hot = k;
      } else if (e.kind === 'b') {
        const k = snapYaw(a, 4, 0.5);
        if (Math.abs(Math.sin(wrap(a - k))) * d < 0.9 + f.r * 0.5) hot = k;
      } else if (e.kind === 'r') {
        const k = snapYaw(a, 4);
        if (Math.abs(Math.sin(wrap(a - k))) * d < 1.2 + f.r) hot = k;
      } else if (e.kind === 'q') {
        const k = snapYaw(a, 8);
        if (Math.abs(Math.sin(wrap(a - k))) * d < 1.2 + f.r) hot = k;
      }
    }
    g.hot = hot;
    if (e.kind === 'n') {
      const L = SCRIPTS.leap.spots(this, e);
      g.spots = L.all;
      g.pick = L.best;
    }
  }

  // ------------------------------------------------------------------------------------------------ blows
  // Begin a move. target: only for warps and lock-on
  begin(e, m, target, opt = {}) {
    e.mv = opt.w || opt.r || opt.dmg || opt.to || opt.walls || opt.W || opt.n || opt.burn ? { ...m, ...opt } : m;
    m = e.mv;
    e.script = m.script ? SCRIPTS[m.script] : null;
    e.action = m.clip || m.name;
    e.phase = 'windup';
    e.at = 0;
    e.pT = 0;
    e.pt = 0;
    e.feintAt = 0;
    e.pd = Math.max(
      1e-3,
      m.w *
        (e.role === 'hero'
          ? this.powers.haste(e)
          : this.lv.speed *
            (e.quick || 1) *
            (e.side === 'b'
              ? this.powers.mul('foeWind') *
                (this.blind ? 1.25 : 1) *
                (1 + 0.32 * this.novice) *
                this.wind *
                (m.scaled ? 1 + (m.scaled - 1) * 0.35 : 1)
              : 1)),
    );
    if (this.wind < 1 && e.side === 'b') e.pd = Math.max(e.pd, Math.min(m.w, 0.33));
    e.charge = 0;
    e.hitSet.clear();
    e.fired = false;
    e.told = false;
    e.late = 0;
    e.lun = null;
    e.glow = 0;
    e.sideArc = m.side || 1;
    e.whiff = true;
    if (m.inv) e.inv = Math.max(e.inv, m.inv + m.w);
    if (e.role === 'hero') {
      e.yaw = this.aimOf(e, m, target);
      if (m.lunge) e.lun = { max: m.lunge, run: 0 };
    } else if (m.lunge) e.lun = { max: m.lunge, run: 0 };
    if (m.axis && e.role !== 'hero') e.yaw = snapYaw(e.yaw, m.hit?.shape === 'star' ? 8 : 4); // a rook's guns never point along a diagonal
    e.script?.start?.(this, e, m);
    if (e.role !== 'hero' && !m.silent && m.hit && !e.tele) e.tele = this.teleFor(e, m); // a script may have announced its own
    this.emit('move', { ent: e, move: m.name, clip: e.action, power: m.pow });
    if (e.role !== 'hero') this.powers.on('foemove', e);
  }
  // where a blow of yours goes: to whom you point at, if he is in reach, or else exactly where you point
  aimOf(e, m, target) {
    const c = !target && !m.axis && this.boss?.crown?.meets(e);
    if (c && (!this.in.aim || Math.abs(wrap(c - e.aimYaw)) < 1.1)) {
      e.lock = null;
      return c;
    } // his crown comes flying: the blow goes there
    const lock = (e.lock =
        target || (m.beam || m.shot ? null : this.lockOn(e, e.aimYaw, (m.lunge1 || m.lunge || 0) + (m.hit?.r || m.hit?.len || 2), 1.15))),
      y = lock ? yawOf(lock.x - e.x, lock.z - e.z) : e.aimYaw;
    return m.axis ? snapYaw(y, m.hit?.shape === 'star' ? 8 : 4) : y;
  }
  // nailed to the wall
  pinned(e, time) {
    if (e.dead || e.fixed || e.role === 'boss') return;
    this.stagger(e, null, time);
    e.kx = e.kz = 0;
    this.emit('pinned', { ent: e, time });
  }
  teleFor(e, m) {
    const h = m.hit,
      L = m.lunge || 0;
    const T = { side: e.side, owner: e, heavy: (m.pow || 1) >= 3, time: e.pd + (m.due || 0), shape: h.shape };
    if (h.shape === 'cone') Object.assign(T, { r: h.r, r0: h.r0 || 0, arc: h.arc, off: L });
    else if (h.shape === 'circle') Object.assign(T, { r: h.r, off: (h.off || 0) + L });
    else if (h.shape === 'lane') Object.assign(T, { len: m.teleLen || h.len + L, w: h.w, off: m.teleLen ? 0 : h.off || 0 });
    else Object.assign(T, { len: h.len, w: h.w, off: 0 });
    T.back = !!h.back;
    return this.tele(T, e.x, e.z, this.shapeYaw(e, h));
  }
  shapeYaw(e, h) {
    return h?.back ? wrap(e.yaw + Math.PI) : h?.diag ? wrap(e.yaw + Math.PI / 4) : e.yaw;
  }
  tele(T, x, z, yaw = 0) {
    Object.assign(T, { id: this.nid++, x, z, yaw, prog: 0, live: true, left: T.time, locked: false });
    T.px = x + fx(yaw) * (T.off || 0);
    T.pz = z + fz(yaw) * (T.off || 0);
    T.qx = T.rx = T.px;
    T.qz = T.rz = T.pz;
    T.qyaw = T.ryaw = yaw;
    T.qprog = T.rprog = 0;
    this.teles.push(T);
    this.emit('telegraph', T);
    if (this.callNext > 0 && T.side === 'b') this.callOut(T);
    return T;
  }
  // "Now!": 0.24 s before it hits. What still has a way to go after he lets go (a jump, a hand that comes down: script.lands) is measured to the moment it is there, and his mark fills up until then
  flash(e, left, pow) {
    if (e.told || left > TELL) return;
    e.told = true;
    this.emit('tell', { ent: e, left: TELL, power: pow });
  }
  nearing(e, T, left, pow) {
    if (!T) return;
    T.left = Math.max(0, left);
    T.prog = clamp(1 - T.left / T.time);
    this.flash(e, left, pow);
  }
  teleSet(T, x, z, yaw) {
    T.x = x;
    T.z = z;
    T.yaw = yaw;
    T.px = x + fx(yaw) * (T.off || 0);
    T.pz = z + fz(yaw) * (T.off || 0);
  }
  teleEnd(T, fired) {
    if (!T || !T.live) return;
    T.live = false;
    T.fired = fired;
    this.emit('telegraphEnd', { id: T.id, fired, tele: T });
    if (fired && T.side !== 'w') this.close(T);
  }
  // He strikes where you stood a moment ago. Whoever left in the last instant has dodged perfectly, also when his dash has already carried him out of the zone
  close(T) {
    const h = this.hero,
      q = h?.from;
    if (!q || h.dead || h.held || T.travels || this.over || h.dashAge >= LATE + this.powers.inv(h)) return;
    if (this.inTele(T, q.x, q.z, h.r * 0.5)) this.perfect(h, T.owner);
  }

  stepMove(e, dt) {
    const m = e.mv;
    e.at += dt;
    e.pT += dt;
    if (e.phase === 'windup') {
      if (e.feintAt && e.pT >= e.feintAt) {
        e.feintAt = 0;
        e.fell = this.hero.dashAge < 0.4;
        this.cancel(e);
        this.idle(e);
        this.emit('feint', { ent: e, move: m.name, fell: e.fell });
        return;
      } // (fell: you jumped, and he saw it)
      const foe = e.role !== 'hero';
      e.pt = clamp(e.pT / e.pd);
      e.glow = foe ? smooth(e.pt) : e.charge;
      if (foe && m.track && e.pt < (e.reads ? Math.min(0.86, m.track + 0.28) : m.track)) {
        const T = this.targetOf(e);
        if (T) e.yaw = turnTo(e.yaw, yawOf(T.x - e.x, T.z - e.z), (m.turn || e.turn * 1.4) * dt);
      }
      if (!foe && (m.aimWalk || m.hold)) e.yaw = turnTo(e.yaw, this.aimOf(e, m), 22 * dt); // hold, aim, let go: he turns with you as long as he draws back
      e.script?.windup?.(this, e, m, dt);
      if (e.mv !== m) return;
      if (e.tele) {
        this.teleSet(e.tele, e.x, e.z, this.shapeYaw(e, m.hit));
        e.tele.left = e.pd + (m.due || 0) - e.pT;
        e.tele.prog = m.due ? 1 - e.tele.left / (e.pd + m.due) : e.pt;
        if (!e.tele.locked && e.pt >= (e.reads && m.track ? Math.min(0.86, m.track + 0.28) : m.track || 0)) {
          e.tele.locked = true;
          this.emit('lock', { ent: e, tele: e.tele });
        }
      }
      if (foe && !m.silent && !e.script?.lands) this.flash(e, e.pd + (m.due || 0) - e.pT, m.pow);
      if (e.lun && !foe) this.lungeStep(e, m, 0.22 * outQuad(e.pt));
      if (e.pT >= e.pd) {
        if (m.hold && e.drawn > this.t) {
          e.drawn = 0;
          e.charge = 1;
        } else if (m.hold && this.in.heavy && !this.over) {
          const was = e.charge;
          e.charge = clamp((e.pT - e.pd) / (m.hold * this.powers.charge(e)));
          if (was < 1 && e.charge >= 1) this.emit('charged', { ent: e });
          if (!(this.t - (this.buf.light ?? -9) < 0.2 && this.bufIn.light === m)) return;
          this.buf.light = -9;
          this.byLight = true;
        } else if (m.hold && e.idleDraw && e.charge < 0.3 && !foe) {
          this.cancel(e);
          this.idle(e);
          return;
        } // held with one hand, let go with the other: aim with the right button, shoot with the left
        if (m.hold && !foe) e.yaw = this.aimOf(e, m);
        this.fire(e, m);
      }
    } else if (e.phase === 'active') {
      e.pt = clamp(e.pT / e.pd);
      if (e.lun) this.lungeStep(e, m, e.role === 'hero' ? 0.22 + 0.78 * outCubic(e.pt) : outCubic(e.pt));
      e.script?.active?.(this, e, m, dt);
      if (e.mv !== m) return;
      if (m.due && !e.struck) {
        if (e.pT < m.due) {
          if (e.tele) {
            e.tele.left = m.due - e.pT;
            e.tele.prog = 1 - e.tele.left * 0.8;
          }
          return;
        }
        this.arrive(e, m);
        if (e.mv !== m) return;
      }
      if (m.hit) this.sweepHit(e, m);
      if (e.pT >= e.pd) this.toRecover(e, m);
    } else {
      e.pt = clamp(e.pT / e.pd);
      e.glow = Math.max(0, e.glow - dt * 5);
      e.script?.recover?.(this, e, m, dt);
      if (e.mv !== m) return;
      if (e.pT >= e.pd) {
        e.script?.end?.(this, e, m);
        if (e.mv === m) this.idle(e);
      }
    }
  }
  fire(e, m) {
    e.phase = 'active';
    e.pT = 0;
    e.pt = 0;
    e.pd = m.a;
    e.fired = true;
    e.lunFrom = 0;
    const LU = e.side === 'b' && m.hit && (m.hit.shape === 'cone' || m.hit.shape === 'circle') && !m.script ? m.lunge || 0 : -1;
    e.hx = LU >= 0 ? e.x + fx(e.yaw) * LU : null;
    e.hz = e.z + fz(e.yaw) * LU;
    if (m.through) e.ghost = true;
    // He throws himself into the blow: the shape stays exactly where it was drawn, but his body goes as far as his weapon needs to touch you
    if (LU > 0 && (m.hit.shape === 'cone' || m.kind === 'cut') && !m.hit.back && e.lun) {
      const T = this.targetOf(e),
        d = T ? dist(e, T) : 99;
      if (T && d < LU + m.hit.r + T.r) e.lun.max = clamp(d - T.r - (ARM[e.kind] || 2) * (e.height / e.st.height), LU, LU + 1.6);
    }
    e.struck = !m.due;
    if (e.tele && e.struck) {
      this.teleEnd(e.tele, true);
      e.tele = null;
    }
    if (m.hold && e.lun) e.lun.max = lerp(m.lunge, m.lunge1 ?? m.lunge, e.charge);
    this.emit('swing', {
      ent: e,
      power: lerp(m.pow || 1, m.pow1 ?? m.pow ?? 1, e.charge),
      kind: m.kind,
      move: m.name,
      side: e.sideArc,
      charge: e.charge,
    });
    if (m.shot) this.shoot(e, m);
    if (m.beam && !m.script) this.beam(e, m);
    e.script?.fire?.(this, e, m);
    if (e.mv !== m) return;
    if (e.side === 'b' && !m.silent) this.powers.on('fire', e);
    if (e.struck) this.impact(e, m);
  }
  // A blow that comes down from above (m.due: so many seconds after it began to fall): now it is there, and only now it hits. Before, the picture froze with the sword still in the air
  arrive(e, m) {
    e.struck = true;
    if (e.tele) {
      this.teleEnd(e.tele, true);
      e.tele = null;
      if (e.mv !== m) return;
    }
    this.impact(e, m);
  }
  impact(e, m) {
    if (m.land && m.hit)
      this.emit('land', { ent: e, x: e.x + fx(e.yaw) * (m.hit.off || 0), z: e.z + fz(e.yaw) * (m.hit.off || 0), power: m.pow, r: m.hit.r });
    if (m.crack && e.boss) {
      const x = clamp(e.x + fx(e.yaw) * m.crack, -11, 11),
        z = clamp(e.z + fz(e.yaw) * m.crack, -11, 11);
      e.boss.crack(x, z, 1);
      this.emit('crack', { ent: e, x0: e.x, z0: e.z, yaw: e.yaw, len: m.hit.len });
    }
    if (m.ring)
      this.ring(
        e,
        e.x + fx(e.yaw) * (m.hit?.off || 0),
        e.z + fz(e.yaw) * (m.hit?.off || 0),
        m.ring.arc ? { ...m.ring, yaw: e.yaw } : m.ring,
      );
    if (e.role === 'hero') this.powers.on('fired', { e, m });
  }
  toRecover(e, m) {
    if (e.passT) {
      const ok =
        this.t - e.passT < 0.5 && !this.over && !this.support.taking() && this.hero.riposte <= 0 && dist(e, this.hero) < 4.4 && e.stag <= 0;
      e.passT = 0;
      if (ok) {
        this.takes(e);
        return;
      }
    }
    if (e.role === 'hero' && m.name === 'heavy') this.powers.tell('tempo');
    e.phase = 'recover';
    e.pT = 0;
    e.pt = 0;
    e.pd = m.r * (e.role === 'hero' ? this.powers.haste(e) * (m.name === 'heavy' ? this.powers.mul('rest') : 1) : 1);
    if (m.through) e.ghost = false;
    e.script?.after?.(this, e, m);
    if (e.role === 'hero' && e.whiff && m.hit) this.emit('whiff', { ent: e, power: m.pow });
    if (e.side === 'b' && !m.silent) this.powers.on('spent', e);
  }
  cancel(e) {
    if (e.role === 'hero' && e.phase === 'windup' && e.mv?.name === 'heavy' && e.mv.cd && !this.over) {
      e.heavyN = Math.min(e.mv.charges || 1, e.heavyN + 1);
    }
    /* what was never let go has not been spent */ if (e.tele) {
      this.teleEnd(e.tele, false);
      e.tele = null;
    }
    const s = e.script,
      m = e.mv;
    e.mv = null;
    e.script = null;
    s?.cancel?.(this, e, m);
    e.ghost = false;
    e.charge = 0;
    e.y = 0;
  }
  // A lunge ends where the blow lands best
  lungeStep(e, m, k) {
    const L = e.lun;
    let max = L.max;
    if (e.role === 'hero') {
      const T = e.lock;
      if (T && !T.dead) {
        if (L.run === 0 || m.warp) e.yaw = yawOf(T.x - e.x, T.z - e.z);
        const gap = dist(e, T) - T.r - e.r - (m.hit?.shape === 'lane' ? 1.1 : (NEAR[e.kind] ?? 0.75));
        max = m.through ? max : clamp(L.run + gap, 0, max);
        if (m.warp) max = clamp(L.run + gap, 0, L.max);
      } else max *= 0.6;
    }
    const s = max * k - L.run;
    if (s <= 0) return;
    L.run += s;
    e.x += fx(e.yaw) * s;
    e.z += fz(e.yaw) * s;
  }
  targetOf(e) {
    if (e.side === 'w') return this.nearestFoe(e);
    if (e.aggro && !e.aggro.dead) return e.aggro;
    return this.hero.dead ? null : this.hero;
  }

  // everything a blow touches while it lasts
  sweepHit(e, m) {
    const h0 = m.hit,
      h = m.kind === 'pierce' && h0.shape === 'lane' ? thrust(h0, e.pt) : h0,
      yaw = h0.back ? wrap(e.yaw + Math.PI) : e.yaw;
    const ex = e.hx ?? e.x,
      ez = e.hx != null ? e.hz : e.z; // theirs: exactly the shape on the floor
    for (const t of this.ents) {
      if (t.dead || t.out || t.side === e.side || e.hitSet.has(t.id) || t.y > 1.7) continue;
      if (!inShape(h, ex, ez, yaw, t.x, t.z, t.r)) continue;
      if (m.side && h.shape === 'cone' && !h.back) {
        // the blade travels: it hits when it gets there (side 1 = from his right to his left)
        const rel = wrap(yawOf(t.x - ex, t.z - ez) - yaw) * m.side,
          blade = (h.arc / 2) * (2 * bladeAt(e.pt) - 1);
        if (rel > blade + 0.12) continue;
      }
      const c = e.charge,
        dx = t.x - e.x,
        dz = t.z - e.z,
        d = Math.hypot(dx, dz) || 1,
        f = h.shape === 'lane' ? 1 : 0;
      let nx = f ? fx(yaw) : dx / d,
        nz = f ? fz(yaw) : dz / d;
      if (m.toss) {
        const s = dx * -fz(yaw) + dz * fx(yaw) < 0 ? -1 : 1;
        nx = fx(yaw) * 0.36 - fz(yaw) * s * 0.93;
        nz = fz(yaw) * 0.36 + fx(yaw) * s * 0.93;
      } // whoever stands in a tower's way is thrown aside, he does not run through you
      const got = this.hurt(e, t, {
        dmg: lerp(m.dmg, m.dmg1 ?? m.dmg, c),
        poise: lerp(m.poise || 0, m.poise1 ?? m.poise ?? 0, c),
        pow: Math.round(lerp(m.pow, m.pow1 ?? m.pow, c)),
        kb: lerp(m.kb || 0, m.kb1 ?? m.kb ?? 0, c),
        kind: m.kind,
        dx: nx,
        dz: nz,
        move: m,
        melee: true,
      });
      if (got !== 'miss') e.hitSet.add(t.id);
      if (e.mv !== m) return;
    }
    if (!e.propT || this.t - e.propT > 0.25)
      for (const c of this.cols)
        if (!c.gone && !(c.pawn && e.boss) && inShape(h, ex, ez, yaw, c.x, c.z, (c.r || Math.min(c.hw, c.hd)) * 0.8)) {
          e.propT = this.t;
          const dx = c.x - e.x,
            dz = c.z - e.z,
            d = Math.hypot(dx, dz) || 1;
          this.breakCol(c, dx / d, dz / d, m.pow);
          e.whiff = false;
          if (e.role === 'hero') e.freeze = Math.max(e.freeze, 0.04);
        }
  }

  // ------------------------------------------------------------------------------------------------ damage: the one place
  // h: {dmg, poise, pow, kb, kind, dx, dz, move?, melee?, proj?, support?, x?, z?}    -> 'hit' | 'block' | 'miss'
  hurt(src, dst, h) {
    if (dst.dead || this.over) return 'miss';
    const hero = dst.role === 'hero',
      mine = src?.role === 'hero';
    if (hero && (dst.inv > 0 || dst.held)) {
      if (dst.dashAge < PERFECT + this.powers.inv(dst) && dst.dash && !h.soft) this.perfect(dst, src, h);
      return 'miss';
    }
    if (!hero && dst.inv > 0) return 'miss';
    if (dst.offer) {
      const o = dst.offer,
        real = src?.side === 'w' && (mine ? !!(h.move || h.melee || h.proj || h.beam) && !h.echo && !h.dot : !!h.support);
      if (real && !o.agreed) {
        this.emit('block', { src, dst, x: dst.x - h.dx * dst.r, z: dst.z - h.dz * dst.r, dx: h.dx, dz: h.dz, power: 1 });
        if (src?.mv) src.whiff = false;
        if (o.open && o.t > 3.4) dst.boss.decline('strike');
      }
      return 'miss';
    }
    // a shield in front
    const toSrc = src ? yawOf(src.x - dst.x, src.z - dst.z) : yawOf(-h.dx, -h.dz),
      front = Math.abs(wrap(toSrc - dst.yaw));
    const ray = mine && this.powers.has('xray'); // X-Ray: shields and walls don't stop you
    if (dst.guard > 0 && front < 0.95 && h.kind !== 'blast' && !h.wall && !ray) {
      if (h.pow >= 3) {
        dst.guard = 0;
        this.emit('guardBreak', { ent: dst, x: dst.x, z: dst.z });
        h = { ...h, poise: (h.poise || 0) + dst.maxPoise * 0.5 };
        if (mine) this.mark('!', 'Open file', dst, 4);
      } else {
        this.emit('block', { src, dst, x: dst.x - h.dx * dst.r, z: dst.z - h.dz * dst.r, dx: h.dx, dz: h.dz, power: h.pow });
        dst.freeze = 0.05;
        if (src && h.melee) {
          src.freeze = 0.07;
          this.push(src, -h.dx, -h.dz, 0.7);
        }
        dst.hurt = { t: 0, dx: h.dx, dz: h.dz, power: 0.5 };
        if (mine) {
          src.whiff = false;
          dst.mem.blocked = this.t;
        }
        return 'block';
      }
    }
    let dmg = h.dmg * (src?.harm || 1),
      crit = null;
    if (mine) {
      if (dst.stag > 0) {
        dmg *= 1.35;
        crit = 'open';
      }
      if (h.melee && Math.abs(wrap(toSrc - dst.yaw)) > 1.95 && dst.stag <= 0) {
        dmg *= 1.25;
        crit = 'behind';
      }
      if (src.kind === 'p' && h.melee) {
        const a = yawOf(dst.x - src.x, dst.z - src.z);
        if (Math.abs(wrap(a - snapYaw(a, 4, 0.5))) < 0.25) {
          dmg *= 1.35;
          crit = 'diagonal';
        }
      }
      if (h.diag) {
        dmg *= 1.5;
        crit = 'diagonal';
      }
      if (h.move?.name === 'riposte') crit = 'riposte';
    }
    if (dst.front && dst.front < 1 && front < 1.1 && dst.stag <= 0 && !h.wall && !ray) dmg *= dst.front;
    if (src?.side === 'b' && dst.side === 'w')
      dmg *= this.lv.dmg * this.diff.dmg * (this.blind ? 0.85 : 1) * (1 - 0.3 * this.novice) * this.harm;
    if (hero && dst.st.soak) dmg *= dst.st.soak;
    if (this.patient && this.boss && !hero && src?.side === 'w' && this.t > 45) dmg *= 1 + 0.035 * (this.t - 45); // the demo: whoever only watches has seen everything after a minute and a half
    if (dst.boss && !this.patient && this.t > 110) dmg *= 1 + 0.012 * (this.t - 110); // after two minutes even a king grows tired
    const P = this.powers.damage(src, dst, h, dmg, crit);
    dmg = P.dmg;
    crit = P.crit ?? crit;
    if (dmg <= 0) return 'miss';
    if (dst.boss) {
      dmg *= dst.boss.factor();
      dmg = dst.boss.cap(dst, dmg);
      if (dmg < 0.5) {
        this.emit('block', { src, dst, x: h.x ?? dst.x, z: h.z ?? dst.z, dx: h.dx, dz: h.dz, power: 1 });
        if (src) src.whiff = false;
        return 'block';
      }
    }
    dmg = Math.max(1, Math.round(dmg));
    if (hero && this.favour.stops(dst, dmg, src, h)) return 'miss';
    if ((src?.favour && !dst.boss) || (src?.role === 'ally' && dst.role === 'enemy')) dmg = Math.min(dmg, Math.max(0, dst.hp - 1)); // (whoever helps you leaves the last blow to you)
    dst.hp -= dmg;
    const lethal = dst.hp <= 0 && !dst.boss,
      pow = lethal && !hero ? Math.max(3, h.pow) : h.pow;
    const y = h.y ?? dst.height * (h.kind === 'hoof' ? 0.75 : 0.58),
      hx = h.x ?? dst.x - h.dx * dst.r * 0.8,
      hz = h.z ?? dst.z - h.dz * dst.r * 0.8;
    // weight: both stand still for an instant, then he flies
    const stop = STOP[clamp(pow, 0, 4)] * (crit ? 1.25 : 1) * (h.multi ? 0.4 : 1);
    let ds = stop * (lethal ? 1.8 : 1);
    if (!hero && !lethal && dst.mv && dst.phase === 'windup') {
      ds = Math.min(ds * 0.5, Math.max(0, 0.09 - (dst.late || 0)));
      dst.late = (dst.late || 0) + ds;
    } // an announced blow may not come much later than announced
    if (dst.height > 5 && !lethal) ds *= pow >= 4 ? 0.8 : pow >= 3 ? 0.45 : 0; // ten metres of king don't flinch at a pinprick: only you feel the stop
    dst.freeze = Math.max(dst.freeze, ds);
    if (src && h.melee) {
      src.freeze = Math.max(src.freeze, stop * 0.85);
      src.whiff = false;
    }
    dst.hurt = { t: 0, dx: h.dx, dz: h.dz, power: pow };
    dst.kbBy = src;
    if (h.kb && !dst.fixed)
      this.push(
        dst,
        h.dx,
        h.dz,
        h.kb * (dst.stag > 0 ? 1.25 : 1) * (dst.mv?.tough || dst.st.tough || (hero && this.powers.has('style_guard')) ? 0.35 : 1),
      );
    this.emit('hit', {
      src,
      dst,
      dmg,
      power: pow,
      kind: h.kind,
      x: hx,
      y,
      z: hz,
      dx: h.dx,
      dz: h.dz,
      crit,
      lethal,
      wall: h.wall,
      support: h.support,
      dot: h.dot,
      move: h.move?.name,
    });
    if (hero) this.heroHurt(dst, src, h, lethal, pow, dmg);
    else this.foeHurt(dst, src, h, lethal, pow, mine, dmg);
    this.powers.on('hit', { src, dst, h, dmg, crit, lethal, mine });
    if (mine && !lethal && dst === this.foe && !h.dot && !h.echo && (h.move || h.melee || h.proj || h.beam)) this.support.struck(); // his piece is protected: they take back
    return 'hit';
  }
  heroHurt(e, src, h, lethal, pow, dmg) {
    this.stats.taken += dmg;
    this.stats.hurt++;
    this.combo = 0;
    this.gauge = Math.max(0, this.gauge - 0.08);
    const quick = this.t - this.lastHurt < 1.6;
    this.lastHurt = this.t;
    e.inv = Math.max(e.inv, 0.65);
    if (lethal) {
      this.heroFalls(e, src, h);
      return;
    }
    if (e.hp / e.maxHp < 0.25) this.emit('low', { ent: e });
    this.mark(
      quick ? '??' : '?',
      h.grab ? 'Trapped' : h.move?.name === 'passant' ? 'In passing' : quick ? 'Blunder' : 'Mistake',
      e,
      h.grab ? 0 : quick ? 3 : 1.2,
    );
    const stands = this.powers.has('style_guard'),
      tough = e.st.tough || e.mv?.tough || e.mv?.name === 'brilliant' || stands;
    if (stands && pow < 4) this.emit('fx', { kind: 'stood', x: e.x, z: e.z, dx: h.dx, dz: h.dz });
    if (!tough || pow >= 4) {
      if (e.mv) this.cancel(e);
      e.dash = null;
      e.ghost = false;
      e.y = 0;
      e.stag = 0;
      e.stun = pow >= 4 ? 0.5 : pow >= 3 ? 0.36 : 0.24;
      e.action = 'hurt';
      e.phase = 'active';
      e.at = 0;
      e.pd = e.stun;
      e.pt = 0;
      e.yaw = yawOf(-h.dx, -h.dz);
    }
  }
  heroFalls(e, src, h) {
    if (this.powers.saves(e)) return;
    if (this.o.practice) {
      e.hp = e.maxHp;
      e.inv = 1.4;
      this.emit('takeback', { ent: e });
      this.clearAround(e, 5, 6);
      return;
    }
    if (e.kind !== 'p') {
      this.shellBurst(e, src);
      return;
    }
    e.hp = 0;
    this.die(e, h, src);
    this.over = { win: false, by: src?.kind };
    const K = this.boss?.e || this.foe;
    if (K && !K.dead) this.support.timers.push({ t: 0, time: 0.8, done: () => this.talk(K, 'kill', true), always: true });
    this.support.timers.push({ t: 0, time: 0.36, done: () => this.still(), always: true });
    /* the wave of the last blow still runs out, then his fires go out too: none of them burns on under the fallen one, or on the board afterwards (S3) */ this.emit(
      'slowmo',
      { scale: 0.18, time: 1100 },
    );
  }
  // A form is a second life: the shell bursts, the pawn steps out of it, the fight goes on
  shellBurst(e, src) {
    const from = e.kind;
    this.emit('shell', { ent: e, from, x: e.x, z: e.z });
    this.emit('slowmo', { scale: 0.25, time: 500 });
    if (e.mv) this.cancel(e);
    this.setForm(e, 'p', e.pawnHp ?? e.pawnMaxHp, e.pawnMaxHp);
    e.burst = true;
    e.promoted = false;
    e.inv = 1.8;
    e.stag = e.stun = 0;
    this.idle(e);
    this.clearAround(e, 7, 5);
    this.powers.on('shell', e);
    this.mark('?!', 'Exchange', e, 0);
  }
  // his pawn has reached your side of the room: a queen, young and proud. Beat her, and you can be one
  promote(e) {
    if (e.dead || e.kind !== 'p') return;
    if (e.mv) this.cancel(e);
    const s = FOE.q.stats,
      hp = Math.round(s.hp * (e.role === 'add' ? 0.28 : 0.5) * this.lv.hp * this.diff.hp);
    Object.assign(e, pick(s), {
      kind: 'q',
      moves: FOE.q,
      st: s,
      turn: s.turn,
      hp,
      maxHp: hp,
      poise: s.poise,
      maxPoise: s.poise,
      front: 1,
      guard: 0,
      armor: 0,
      promoted: true,
      press: 0,
    });
    e.brain = BRAINS.q(e, this);
    this.idle(e);
    for (const x of this.ents)
      if (x.covers === e && !x.dead) {
        x.covers = null;
        this.emit('cover', { ent: x, of: e, on: false });
        if (!x.mv) this.idle(x);
        x.brain = BRAINS.p(x, this);
      } // a queen needs nobody behind her: she tears her chains
    this.emit('promote', { ent: e, x: e.x, z: e.z });
    this.emit('slowmo', { scale: 0.25, time: 700 });
    this.mark('!?', 'Promotion', e, 0);
    this.clearAround(e, 5, 4);
    this.stagger(e, null, 1.5);
    e.action = 'enter';
    this.talk(e, 'promoted', true);
  }
  // THE LAST RANK. In the king's own hall it is lit for a pawn, once: after the first check, or when his borrowed form has burst. Stand on it, and be a queen
  lastRank(dt) {
    const h = this.hero,
      L = (this.last ||= { on: false, used: false, t: 0, z: -HALF + 1.5, need: 1.3 }),
      open =
        !L.used &&
        !h.dead &&
        !this.truce &&
        h.kind === 'p' &&
        (L.on || (!this.boss.checked && (this.boss.phase > 0 || (h.burst && h.inv <= 0.4))));
    if (open !== L.on) {
      L.on = open;
      L.t = 0;
      this.emit('lastRank', { on: open, z: L.z, w: 3 });
      if (open) this.talk(this.boss.e, 'lastrank');
    }
    if (!open) return;
    const there = h.z < L.z + 1.55 && !h.dash && h.stun <= 0;
    L.t = clamp(L.t + (there ? dt : -dt * 0.7), 0, L.need);
    if (there && L.t >= L.need) {
      L.used = true;
      L.on = false;
      this.emit('lastRank', { on: false, done: true, z: L.z, w: 3 });
      this.crown(h);
    }
  }
  crown(h) {
    if (h.mv) this.cancel(h);
    const s = HERO.q.stats;
    h.pawnHp = h.hp;
    h.pawnMaxHp = h.maxHp;
    this.setForm(h, 'q', Math.round(s.hp * 0.7), s.hp);
    h.inv = 1.9;
    h.stag = h.stun = 0;
    this.idle(h);
    h.promoted = true;
    h.crowned = true;
    this.gauge = 1;
    this.emit('promote', { ent: h, x: h.x, z: h.z, hero: true });
    this.emit('slowmo', { scale: 0.25, time: 800 });
    this.mark('!!', 'Promotion', h, 0);
    this.clearAround(h, 6, 4);
    this.powers.on('promote', h);
    this.talk(this.boss.e, 'crowned', true);
  }
  setForm(e, kind, hp, maxHp) {
    const s = HERO[kind].stats;
    Object.assign(e, pick(s), {
      kind,
      moves: HERO[kind],
      st: s,
      hp,
      maxHp,
      chain: 0,
      charges: s.charges,
      heavyN: HERO[kind].heavy.charges || 1,
      heavyT: 0,
      dash: null,
      riposte: 0,
    });
    this.powers.onHero(e, true);
    this.powers.on('form', e);
    this.emit('form', { ent: e, kind });
  }
  clearAround(e, r, kb) {
    for (const f of this.ents)
      if (!f.dead && f.side !== e.side && !f.fixed) {
        const d = dist(e, f);
        if (d < r) {
          if (f.mv) this.cancel(f);
          const n = norm(f.x - e.x, f.z - e.z);
          this.push(f, n.x, n.z, kb);
          if (f.role === 'hero') {
            f.dash = null;
            f.ghost = false;
            f.y = 0;
          }
          f.stun = f.role === 'hero' ? 0.35 : 0.7;
          f.action = 'hurt';
          f.phase = 'active';
          f.at = 0;
          f.pd = f.stun;
        }
      }
    for (const p of this.projs) if (p.side !== e.side) p.dead = true;
    this.emit('burst', { ent: e, x: e.x, z: e.z, r });
  }
  foeHurt(e, src, h, lethal, pow, mine, dmg) {
    if (mine || src?.side === 'w') {
      this.stats.dealt += dmg;
      if (mine) {
        this.stats.hits++;
        this.combo++;
        this.comboT = 1.6;
        this.gauge = clamp(this.gauge + (h.multi ? 0.004 : 0.012 * pow) * this.powers.gaugeRate(), 0, 1);
      }
    }
    if (e.boss) {
      e.boss.hurt(e);
      if (e.dead || e.boss.checked) return;
    }
    if (e.role === 'guard' && this.boss?.saves(e)) {
      this.emit('armorBreak', { ent: e, part: Math.max(e.armor, 1), dx: h.dx, dz: h.dz });
      return;
    }
    if (e.hp > 0) lethal = false;
    if (lethal) {
      if (this.powers.foeSaves?.(e)) return;
      this.die(e, h, src);
      return;
    }
    if (e.hp < e.maxHp * 0.24 && (e.role === 'enemy' || e.role === 'guard')) this.talk(e, 'hurtlow');
    if (mine) for (const x of this.ents) if (x.covers === e && !x.dead) x.mem.answer = this.t; // whoever takes is taken back
    if (
      e.hp < e.maxHp * (TURNS[this.wily > 0.6 ? 1 : 0][e.turned || 0] ?? -1) &&
      TURN[e.kind] &&
      e.brain &&
      !e.sacrifice &&
      !e.promoted &&
      (e.role === 'enemy' || (e.role === 'guard' && e.kind === 'q'))
    ) {
      this.turn(e);
      return;
    }
    // armour: it falls off for good
    const left = e.hp / e.maxHp,
      want = left < 0.25 ? 3 : left < 0.5 ? 2 : left < 0.75 ? 1 : 0;
    if (e.armor < want) {
      e.armor = want;
      this.emit('armorBreak', { ent: e, part: want, dx: h.dx, dz: h.dz });
    }
    // out of balance
    if (e.stag <= 0 && !(e.stagIm > 0)) {
      e.poise -= h.poise || 0;
      const wind = e.mv && e.phase === 'windup' && !e.fired;
      if (wind && pow >= 3 && !e.mv.tough && mine) {
        this.mark('!', 'Zwischenzug', e, 2);
        this.stagger(e, h, Math.min(1, e.st.stagger * 0.6));
      } else if (e.poise <= 0) this.stagger(e, h, e.st.stagger);
      else if (
        e.brain &&
        !e.mv &&
        e.role !== 'boss' &&
        (e.press = (e.press || 0) + 1) >= (e.st.nerve || 5) &&
        this.t - (e.pressT || -9) > 3.5
      ) {
        e.press = 0;
        e.pressT = this.t;
        e.stun = 0;
        this.idle(e);
        e.brain.reset('pressed');
        this.emit('pressed', { ent: e });
      } else if (!e.mv && pow >= 2 && !e.st.front) {
        e.stun = 0.12 + pow * 0.05;
        e.action = 'hurt';
        e.phase = 'active';
        e.at = 0;
        e.pd = e.stun;
      }
    }
  }
  // the middlegame: once, at half of his life, he changes the game (turns.js)
  turn(e) {
    e.turned = (e.turned || 0) + 1;
    if (e.mv) this.cancel(e);
    e.stag = e.stun = 0;
    e.poise = e.maxPoise;
    e.stagIm = 1.2;
    e.guard = 0;
    e.inv = 0.45;
    this.idle(e);
    const h = this.hero,
      d = dist(e, h);
    if (d < 4.2 + e.r && !h.ghost) {
      const n = norm(h.x - e.x, h.z - e.z);
      this.push(h, n.x, n.z, 2.6);
    }
    this.emit('turn', { ent: e, kind: e.kind, x: e.x, z: e.z });
    this.emit('slowmo', { scale: 0.35, time: 380 });
    this.talk(e, 'turn', true);
    e.brain.reset('turn');
  }
  // what he has set on fire goes out when he loses his balance, or his life
  calm(e) {
    this.stageT = 0;
    for (const Z of this.zones) if (Z.turn && Z.owner === e) Z.life = Math.min(Z.life, Z.age + 0.35);
    for (const T of this.teles) if (T.owner === e && T.live) this.teleEnd(T, false);
  }
  stagger(e, h, time) {
    if (e.mv) this.cancel(e);
    e.guard = 0;
    e.y = 0;
    e.stun = 0;
    e.stag = time;
    e.action = 'stagger';
    e.phase = 'loop';
    e.at = 0;
    e.pd = time;
    e.pt = 0;
    e.poise = 0;
    this.emit('stagger', { ent: e, time });
    this.powers.on('stagger', e);
    if (e.turned) this.calm(e);
  }
  die(e, h, src) {
    this.heir(e);
    if (e.side === 'b' && e.sup) (this.also ||= []).push(e.sup.from);
    if (e.covers) {
      this.emit('cover', { ent: e, of: e.covers, on: false });
      if (!e.covers.dead && !this.over && src?.side === 'w') this.mark('!', 'At the base', e, 0);
      e.covers = null;
    }
    if (e.mv) this.cancel(e);
    e.hp = 0;
    e.dead = true;
    e.deadT = 0;
    e.stag = e.stun = 0;
    e.guard = 0;
    e.dash = null;
    e.y = 0;
    e.action = 'death';
    e.phase = 'active';
    e.at = 0;
    e.pd = 1.1;
    e.pt = 0;
    if (h?.dx !== undefined) this.push(e, h.dx, h.dz, 2.2);
    if (e.side === 'b')
      for (const c of this.cols)
        if (c.made && c.by === e && !c.gone) {
          c.gone = true;
          this.emit('wallDown', { id: c.id, over: e.role === 'enemy' });
        } // what he raised goes down with him (and nothing stands before the last picture)
    this.emit('death', { ent: e, dx: h?.dx || 0, dz: h?.dz || 0, power: h?.pow || 2, src });
    if (e !== this.hero) this.powers.on('kill', { e, src });
    if (e.nemesis && !h?.quiet) this.homeE = e;
    if (e.role === 'enemy' || e.role === 'guard') this.talk(e, 'death', true);
    if (e.turned) this.calm(e);
    if (e.role === 'enemy' && !this.over) {
      this.over = { win: true, kind: e.kind };
      this.powers.on('won', this.hero);
      this.emit('slowmo', { scale: 0.16, time: 850 });
      this.scatter();
      this.still();
    } else if (e.role === 'add') this.support.lost(e);
    else if (e.role === 'guard') this.boss?.died(e);
  }
  // Their leader has fallen: the others run for the wall they came in by. Ours, who came to help, jump for joy
  // THE HOUSE COMES DOWN and for a few seconds nobody fights: the picture belongs to what falls (camera.js `opening`). Whatever was announced does not come, nothing hurts, and who has seen enough presses a button
  scene(time, ent, kind = 'house') {
    if (kind === 'house') for (const c of this.cols) if (c.trap?.kind === 'chandelier') c.trap = null; // (they come down with the house)
    if (this.over || (this.blind && kind === 'house') || this.sceneT > 0) return;
    this.sceneT = this.sceneN = time;
    this.hero.inv = Math.max(this.hero.inv, 0.12);
    this.sceneK = kind;
    this.stageT = Math.max(this.stageT, time + 0.4);
    this.fresh = null;
    for (const k of BUTTONS) this.buf[k] = -9;
    this.hush();
    this.emit('scene', { time, ent, kind, on: true });
  }
  // whatever was announced does not come
  hush() {
    for (const f of this.ents)
      if (f.side === 'b' && !f.boss && !f.dead && f.mv && !(f.y > 0.05)) {
        this.cancel(f);
        this.idle(f);
      }
    for (const T of [...this.teles]) if (T.side === 'b') this.teleEnd(T, false);
    for (const R of [...this.rays]) if (R.side === 'b') this.rayEnd(R);
    for (const R of this.rings) if (R.side === 'b') this.emit('ringEnd', { ring: R });
    this.rings = this.rings.filter((R) => R.side !== 'b');
    for (const p of this.projs) if (p.side === 'b') p.dead = true;
    for (const Z of this.zones) if (Z.side === 'b' && !Z.square) Z.life = Math.min(Z.life, Z.age + 0.5);
    this.support.hush('lane');
    this.support.hush('foe');
  }
  sceneStep(dt) {
    const h = this.hero,
      gone = this.sceneN - this.sceneT;
    h.inv = Math.max(h.inv, 0.12);
    this.sceneT -= dt;
    const F = this.fresh;
    this.fresh = null;
    if (F && gone > 2.2 && !this.patient && this.sceneT > 0.05) this.sceneT = 0.05;
    if (this.sceneT <= 0) {
      this.sceneT = 0;
      this.sceneE = 0.8;
      for (const k of BUTTONS) this.buf[k] = -9;
      h.inv = Math.max(h.inv, 0.5);
      this.stageT = Math.max(this.stageT, 0.7);
      this.emit('scene', { kind: this.sceneK, on: false });
    }
  }
  scatter() {
    for (const f of this.ents)
      if (!f.dead && !f.out && !f.boss && f !== this.hero) {
        if (f.favour) {
          f.guard = 0;
          if (f.mv && !(f.y > 0.05)) {
            this.cancel(f);
            this.idle(f);
          }
          this.favour.even();
          f.goes = null;
          f.cheer = { t: 0, n: 9 };
          continue;
        }
        if (f.role === 'ally') f.cheer = { t: -0.2 - this.rng() * 0.3, n: 4 + Math.floor(this.rng() * 3) };
        else if (f.role === 'add') {
          f.flee = { t: 0, w: 0.05 + this.rng() * 0.22, to: null };
          f.guard = 0;
        } else continue;
        if (f.covers) {
          this.emit('cover', { ent: f, of: f.covers, on: false });
          f.covers = null;
        }
        if (f.mv && !(f.y > 0.05)) {
          this.cancel(f);
          this.idle(f);
        }
      }
  }
  // the nearest way out that crosses neither his words nor the picture: to the sides rather than to the back, never towards the camera
  wayOut(e) {
    const h = this.hero,
      X = h.x,
      Z = h.z + 1.4;
    let best = null,
      bs = 1e9;
    for (let i = 0; i < 21; i++) {
      const s = (i % 7) * 3 - 9,
        x = i < 7 ? -11.2 : i < 14 ? 11.2 : s,
        z = i < 14 ? s : -11.2,
        dx = x - e.x,
        dz = z - e.z,
        L = Math.hypot(dx, dz),
        t = clamp(((X - e.x) * dx + (Z - e.z) * dz) / (L * L || 1)),
        near = Math.hypot(e.x + dx * t - X, e.z + dz * t - Z);
      const v = L + Math.max(0, 3.6 - near) * (t > 0.02 ? 5 : 1) + (i < 14 ? 0 : 4) + Math.max(0, z - h.z - 3) * 1.5;
      if (v < bs) {
        bs = v;
        best = [x, z];
      }
    }
    return best;
  }
  away(e, dt) {
    const F = e.flee || e.goes,
      h = this.hero;
    F.t += dt;
    if (F.go !== undefined) {
      const k = (F.go += dt) / 0.46;
      e.vx = e.vz = 0;
      e.action = 'enter';
      e.at = F.go;
      e.pt = clamp(k);
      e.ghost = true;
      e.x = clamp(F.x + F.dx * k * 1.3, -11.6, 11.6);
      e.z = clamp(F.z + F.dz * k * 1.3, -11.6, 11.6);
      e.y = 2.3 * Math.sin(clamp(k) * 1.9);
      e.fade = clamp((k - 0.2) / 0.8);
      if (k >= 1) {
        e.out = true;
        e.flee = e.goes = null;
        e.y = 0;
      }
      return;
    }
    if (F.t < F.w) {
      e.yaw = turnTo(e.yaw, yawOf(h.x - e.x, h.z - e.z), 9 * dt);
      return;
    } // one look at what has happened
    const to = (F.to ||= this.wayOut(e)),
      dx = to[0] - e.x,
      dz = to[1] - e.z,
      d = Math.hypot(dx, dz) || 1,
      wall = Math.max(Math.abs(e.x), -e.z) > 10.7;
    if (d < 0.8 || (wall && d < 2.5) || F.t > 4) {
      F.go = 0;
      F.x = e.x;
      F.z = e.z;
      F.dx = Math.abs(e.x) > -e.z ? Math.sign(e.x) : 0;
      F.dz = F.dx ? 0 : -1;
      e.yaw = yawOf(F.dx, F.dz);
      e.vx = e.vz = 0;
      e.action = 'enter';
      e.phase = 'active';
      e.at = 0;
      this.emit('gone', { ent: e, x: e.x, z: e.z });
      return;
    }
    const v = 7.6 * clamp((F.t - F.w) / 0.22, 0.4),
      w = steer(this.cols, e, dx / d, dz / d, 1.6);
    e.wx = w.x * v;
    e.wz = w.z * v;
    e.yaw = turnTo(e.yaw, yawOf(e.wx, e.wz), 13 * dt);
  }
  joy(e, dt) {
    const C = e.cheer,
      h = this.hero;
    C.t += dt;
    if (C.t < 0) {
      e.yaw = turnTo(e.yaw, yawOf(h.x - e.x, h.z - e.z), 9 * dt);
      return;
    }
    // first they come running to him, one on each side, a step behind, so that they are in the picture and nobody treads on his words
    if (!C.there) {
      if (!C.s) {
        const L = this.ents.filter((o) => o !== e && o.cheer?.s).map((o) => o.cheer.s),
          s = Math.sign(e.x - h.x) || 1;
        C.s = L.includes(s) && !L.includes(-s) ? -s : s;
        C.row = L.filter((v) => v === C.s).length;
        C.run = 0;
      }
      const P = h.page || [h.x, h.z],
        x = clamp(P[0] + C.s * (0.7 + e.r + C.row * 0.8), -11.2, 11.2),
        z = Math.max(-11.2, P[1] - 0.85 - e.r * 0.6 - C.row * 0.9),
        dx = x - e.x,
        dz = z - e.z,
        d = Math.hypot(dx, dz);
      C.run += dt;
      C.t = 0;
      if (d > 0.3 && C.run < 2.4 && !this.boss) {
        const v = Math.min(e.kind === 'r' ? 5.2 : 7.4, 2.2 + d * 3) * clamp(C.run / 0.18, 0.3),
          w = steer(this.cols, e, dx / d, dz / d, 1.6);
        e.wx = w.x * v;
        e.wz = w.z * v;
        e.yaw = turnTo(e.yaw, yawOf(e.wx, e.wz), 13 * dt);
        return;
      }
      C.there = true;
      e.wx = e.wz = 0;
    }
    e.yaw = turnTo(e.yaw, yawOf(h.x - e.x, h.z + 0.9 - e.z), 9 * dt);
    if (C.t > 0.64 * C.n) {
      e.cheer = null;
      this.idle(e);
      return;
    }
    if (e.kind !== 'p') return;
    if (e.action !== 'cheer') {
      e.vx = e.vz = 0;
      e.action = 'cheer';
      e.phase = 'loop';
      e.at = 0;
      e.pt = 0;
    }
    e.at += dt;
    const b = Math.floor(C.t / 0.64);
    if (b !== C.b) {
      C.b = b;
      if (b) this.emit('step', { ent: e, weight: e.mass * 1.4, x: e.x, z: e.z });
    }
  }
  // It is over: whatever he had under way falls with him, marks, waves, shots, blades of light. What burns goes out
  still() {
    for (const T of [...this.teles]) this.teleEnd(T, false);
    for (const R of [...this.rays]) if (R.side === 'b') this.rayEnd(R);
    for (const R of this.rings) if (R.side === 'b') this.emit('ringEnd', { ring: R });
    this.rings = this.rings.filter((R) => R.side !== 'b');
    for (const p of this.projs) if (p.side === 'b') p.dead = true;
    for (const Z of this.zones) if (Z.side === 'b' || Z.life < 100) Z.life = Math.min(Z.life, Z.age + 0.6); // every fire goes out, also the coals of a brazier and your own: nobody shall read cards in flames
  }
  // En passant: you were already gone when it landed
  perfect(e, src, h) {
    if (e.perfT && this.t - e.perfT < 0.35) return;
    e.perfT = this.t;
    e.riposte = 1.3;
    e.riposteOn = src?.moves && !src.dead ? src : null;
    this.stats.perfect++; // an army outside has no body: then the riposte goes to whoever is nearest
    this.gauge = clamp(this.gauge + 0.2 * this.powers.gaugeRate(), 0, 1);
    e.inv = Math.max(e.inv, 0.28);
    this.emit('dodge', { ent: e, perfect: true, src });
    this.emit('slowmo', { scale: 0.28, time: 340 });
    this.mark('!!', 'En passant', e, 0);
    this.powers.on('perfect', { e, src });
  }
  // They speak seldom, and never while a blow is about to land
  talk(e, line, force) {
    if (!e || (this.said ||= {})[line]) return;
    if (!force && (this.t < (this.talkT || 0) || (e.tele && e.tele.left < 0.5))) return;
    this.said[line] = true;
    this.talkT = this.t + 7;
    this.emit('say', { who: e.kind, line, ent: e, sacrifice: !!e.sacrifice });
  }
  // Where you will be when you dodge the way you always do. null = you are not that easy
  expect(e) {
    const H = this.habit,
      h = this.hero;
    if (H.n < 5) return null;
    let k = null;
    for (const q of ['left', 'right', 'back', 'fwd']) if (H[q] / H.n > 0.55) k = q;
    if (!k) return null;
    const y = yawOf(e.x - h.x, e.z - h.z) + { left: 1.4, right: -1.4, back: Math.PI, fwd: 0 }[k],
      L = h.st.dash * 0.8;
    return { x: clamp(h.x + fx(y) * L, -11.3, 11.3), z: clamp(h.z + fz(y) * L, -11.3, 11.3), k };
  }
  mark(glyph, name, at, cd = 0) {
    if (cd && this.markCd[name] > this.t) return;
    this.markCd[name] = this.t + cd;
    this.stats.marks[glyph] = (this.stats.marks[glyph] || 0) + 1;
    if (glyph === '!' && name !== 'Brilliant move') this.gauge = clamp(this.gauge + 0.08 * this.powers.gaugeRate(), 0, 1);
    this.emit('mark', { glyph, name, x: at.x, z: at.z, ent: at });
  }

  // ------------------------------------------------------------------------------------------------ what flies, what burns
  shoot(e, m) {
    const s = m.shot;
    let yaw = e.aimYaw;
    const T = this.lockOn(e, yaw, 40, this.in.aim ? 0.11 : 0.5);
    if (T) yaw = yawOf(T.x + T.vx * 0.12 - e.x, T.z + T.vz * 0.12 - e.z);
    else if (this.assist !== false) {
      const k = snapYaw(yaw, 4, 0.5);
      if (Math.abs(wrap(yaw - k)) < 0.12) yaw = k;
    }
    e.yaw = yaw;
    const diag = Math.abs(wrap(yaw - snapYaw(yaw, 4, 0.5))) < 0.13;
    if (diag) yaw = lerp(yaw, yaw + wrap(snapYaw(yaw, 4, 0.5) - yaw), 0.5);
    this.proj({
      side: e.side,
      owner: e,
      kind: 'bolt',
      x: e.x + fx(yaw) * 0.9,
      z: e.z + fz(yaw) * 0.9,
      y: 1.4,
      yaw,
      speed: s.speed,
      r: s.r,
      dmg: s.dmg,
      far: s.far,
      poise: s.poise,
      kb: s.kb,
      pow: 1,
      life: s.len / s.speed,
      diag,
      pierce: diag,
      bounce: diag ? 1 : 0,
      homing: 0,
    });
  }
  proj(o) {
    const p = Object.assign({ id: this.nid++, run: 0, hits: new Set(), bounce: 0, r: 0.3, life: 1, pow: 1, y: 1.3 }, o);
    p.vx = fx(p.yaw) * p.speed;
    p.vz = fz(p.yaw) * p.speed;
    p.px = p.rx = p.x;
    p.pz = p.rz = p.z;
    this.projs.push(p);
    this.emit('shot', { proj: p });
    return p;
  }
  stepProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p) continue;
      p.px = p.x;
      p.pz = p.z;
      if (p.wait > 0) {
        p.wait -= dt;
        continue;
      }
      p.life -= dt;
      const s = p.speed * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.run += s;
      let hit = null;
      for (const t of this.ents) {
        if (t.dead || t.out || t.side === p.side || p.hits.has(t.id) || t.y > p.y + 0.6) continue;
        const ax = p.px,
          az = p.pz,
          ex = p.x - ax,
          ez = p.z - az,
          L2 = ex * ex + ez * ez || 1e-9,
          k = clamp(((t.x - ax) * ex + (t.z - az) * ez) / L2);
        if (Math.hypot(t.x - ax - ex * k, t.z - az - ez * k) < t.r + p.r) {
          const n = norm(p.vx, p.vz),
            dmg = p.dmg + (p.far ? p.far * clamp(p.run / 13) : 0);
          const got = this.hurt(p.owner, t, {
            dmg,
            poise: p.poise || 0,
            pow: p.pow,
            kb: p.kb || 0,
            kind: p.kind === 'ball' ? 'blast' : 'bolt',
            dx: n.x,
            dz: n.z,
            proj: p,
            diag: p.diag,
            support: p.support,
            x: p.x,
            z: p.z,
          });
          if (got === 'miss') continue;
          p.hits.add(t.id);
          hit = t;
          if (got === 'block' || !p.pierce) {
            p.dead = true;
            break;
          }
        }
      }
      if (!p.dead)
        for (const c of this.cols)
          if (!c.gone && !c.low && !p.over) {
            const n = pushOut({ x: p.x, z: p.z, r: p.r }, c);
            if (n) {
              this.breakCol(c, fx(p.yaw), fz(p.yaw), p.pow);
              p.dead = true;
              break;
            }
          }
      const L = this.half - 0.1;
      if (!p.dead && (Math.abs(p.x) > L || Math.abs(p.z) > L)) {
        if (p.bounce > 0) {
          p.bounce--;
          if (Math.abs(p.x) > L) {
            p.x = clamp(p.x, -L, L);
            p.vx = -p.vx;
          }
          if (Math.abs(p.z) > L) {
            p.z = clamp(p.z, -L, L);
            p.vz = -p.vz;
          }
          p.yaw = yawOf(p.vx, p.vz);
          p.hits.clear();
          this.emit('ricochet', { proj: p, x: p.x, z: p.z });
        } else p.dead = true;
      }
      if (p.dead || p.life <= 0) {
        this.emit('projEnd', { proj: p, x: p.x, z: p.z, hit });
        this.projs.splice(i, 1);
      }
    }
  }
  // One flash along a line, off the walls: the bishop's real shot
  beam(e, m, opt = {}) {
    const b = m.beam,
      c = e.charge;
    let yaw = opt.yaw ?? e.yaw;
    if (e.role === 'hero') {
      yaw = e.aimYaw;
      const k = snapYaw(yaw, 4, 0.5);
      const T = this.lockOn(e, yaw, 40, this.in.aim ? 0.09 : 0.5);
      if (T) yaw = yawOf(T.x - e.x, T.z - e.z);
      if (this.assist !== false && Math.abs(wrap(yaw - k)) < 0.16) yaw = k;
      e.yaw = yaw;
    }
    const diag = Math.abs(wrap(yaw - snapYaw(yaw, 4, 0.5))) < 0.02;
    const P = opt.pts
      ? { pts: opt.pts, col: null }
      : boltPath(
          e.x + fx(yaw) * 0.6,
          e.z + fz(yaw) * 0.6,
          fx(yaw),
          fz(yaw),
          b.len,
          diag ? b.bounces + this.powers.bounces(e) : 0,
          e.role === 'hero' ? [] : this.cols,
        );
    this.emit('beam', { ent: e, pts: P.pts, w: b.w, side: e.side, power: lerp(m.pow, m.pow1 ?? m.pow, c), diag });
    if (P.col) this.breakCol(P.col, fx(yaw), fz(yaw), 3);
    this.beamHits(e, m, P.pts, b.w, diag);
    if (m.recoil) this.push(e, -fx(yaw), -fz(yaw), m.recoil * (0.4 + 0.6 * c));
    if (e.role === 'hero')
      for (const col of this.cols)
        if (!col.gone && distToPath(col.x, col.z, P.pts).d < (col.r || col.hw) + b.w / 2) this.breakCol(col, fx(yaw), fz(yaw), 3);
    return P.pts;
  }
  beamHits(e, m, pts, w, diag, extra = {}) {
    let n = 0;
    const c = e.charge;
    if (e.role === 'hero') this.boss?.crown?.beam(pts, w);
    for (const t of this.ents) {
      if (t.dead || t.out || t.side === e.side || t.y > 2.4) continue;
      const D = distToPath(t.x, t.z, pts);
      if (D.d > w / 2 + t.r * 0.75) continue;
      const got = this.hurt(e, t, {
        dmg: lerp(m.dmg, m.dmg1 ?? m.dmg, c),
        poise: lerp(m.poise || 0, m.poise1 ?? m.poise ?? 0, c),
        pow: Math.round(lerp(m.pow, m.pow1 ?? m.pow, c)),
        kb: lerp(m.kb || 0, m.kb1 ?? m.kb ?? 0, c),
        kind: m.kind || 'bolt',
        dx: D.dx,
        dz: D.dz,
        move: m,
        diag: diag && e.role === 'hero',
        ...extra,
      });
      if (got === 'hit') n++;
    }
    if (n >= 2 && e.side === 'w') this.mark('!', 'Skewer', e, 1);
    return n;
  }
  ring(e, x, z, r) {
    const R = {
      id: this.nid++,
      side: e.side,
      owner: e,
      x,
      z,
      r: r.r0 || 0.5,
      speed: r.speed,
      max: r.max,
      w: r.w || 0.8,
      dmg: r.dmg,
      pow: r.pow || 2,
      hits: new Set(),
      wait: r.wait || 0,
      arc: r.arc || 0,
      yaw: r.yaw || 0,
    };
    this.rings.push(R);
    this.emit('ring', { ring: R });
    return R;
  }
  stepRings(dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const R = this.rings[i];
      if (!R) continue;
      /* (one of them has just ended the fight: still()) */ if (R.wait > 0) {
        R.wait -= dt;
        continue;
      }
      R.r += R.speed * dt;
      for (const t of this.ents)
        if (!t.dead && !t.out && t.side !== R.side && !R.hits.has(t.id) && t.y < 0.5) {
          const d = Math.hypot(t.x - R.x, t.z - R.z);
          if (
            Math.abs(d - R.r) < R.w / 2 + t.r * 0.4 &&
            (!R.arc || Math.abs(wrap(yawOf(t.x - R.x, t.z - R.z) - R.yaw)) < R.arc / 2 + 0.3 / Math.max(1, d))
          ) {
            const n = norm(t.x - R.x, t.z - R.z);
            const got = this.hurt(R.owner, t, { dmg: R.dmg, poise: 12, pow: R.pow, kb: 1.6, kind: 'blast', dx: n.x, dz: n.z });
            if (got !== 'miss' || t.inv > 0) R.hits.add(t.id);
          }
        }
      if (R.r > R.max) {
        this.emit('ringEnd', { ring: R });
        this.rings.splice(i, 1);
      }
    }
  }
  // something announced on the floor that goes off by itself
  trap(e, x, z, r, time, dmg, o = {}) {
    const T = this.tele({ side: e.side, owner: null, heavy: false, time, shape: 'circle', r, off: 0, trap: o.kind || true }, x, z, 0);
    T.locked = true;
    this.support.later(
      time,
      (p) => {
        T.prog = p;
        T.left = time * (1 - p);
      },
      (cut) => {
        this.teleEnd(T, !cut);
        if (cut) return;
        this.emit('land', { ent: null, x, z, r, power: o.pow || 3, kind: o.kind || 'blast', side: e.side });
        for (const t of this.enemiesOf(e)) {
          const d = Math.hypot(t.x - x, t.z - z);
          if (d < r + t.r * 0.6 && t.y < 1.7)
            this.hurt(e, t, {
              dmg,
              poise: 0,
              pow: o.pow || 3,
              kb: o.kb ?? 2.4,
              kind: 'blast',
              dx: d > 0.05 ? (t.x - x) / d : 0,
              dz: d > 0.05 ? (t.z - z) / d : 1,
            });
        }
        o.then?.();
      },
    );
    return T;
  }
  zone(o) {
    const Z = Object.assign({ id: this.nid++, side: 'b', r: 1.8, life: 4, age: 0, dmg: 5, every: 0.5, tick: 0.25 }, o);
    this.zones.push(Z);
    this.emit('zone', { zone: Z });
    return Z;
  }
  inZone(Z, x, z, r) {
    return Z.shape === 'board'
      ? onColour(x, z, Z.light)
      : Z.square
        ? Math.max(Math.abs(x - Z.x), Math.abs(z - Z.z)) < Z.r - 0.12
        : Math.hypot(x - Z.x, z - Z.z) < Z.r + r * 0.3;
  }
  // blades of light that turn around somebody
  rayStar(o) {
    const R = Object.assign({ id: this.nid++, n: 8, len: 34, w: 1, r0: 2.4, yaw: 0, om: 0, dmg: 14, age: 0, hits: new Map() }, o);
    this.rays.push(R);
    this.emit('rays', { rays: R });
    return R;
  }
  rayEnd(R) {
    const i = this.rays.indexOf(R);
    if (i >= 0) {
      this.rays.splice(i, 1);
      this.emit('raysEnd', { rays: R });
    }
  }
  stepRays(dt) {
    for (const R of this.rays) {
      R.age += dt;
      R.yaw = wrap(R.yaw + R.om * dt);
      if (this.over) continue;
      if (R.told > 0) R.told -= dt;
      else {
        const h = this.hero,
          l = h.dead ? 9 : this.rayTime(R, h.x, h.z, h.r);
        if (l < 0.24 && l > 0.02) {
          R.told = 0.6;
          this.emit('tell', { ent: R.owner, left: l, power: 2, ray: true });
        }
      }
      for (const t of this.ents) {
        if (t.dead || t.out || t.side === R.side || t.y > 1.7 || (R.hits.get(t.id) || 0) > this.t) continue;
        if (rayGap(R, R.x, R.z, R.yaw, t.x, t.z) < rayHalf(R, Math.hypot(t.x - R.x, t.z - R.z)) + t.r * 0.45) {
          const y = yawOf(t.x - R.x, t.z - R.z),
            s = R.om < 0 ? -1 : 1;
          if (
            this.hurt(R.owner, t, { dmg: R.dmg, poise: 0, pow: 2, kb: 1.5, kind: 'cut', dx: fx(y + s * 1.2), dz: fz(y + s * 1.2) }) !==
              'miss' ||
            t.inv > 0
          )
            R.hits.set(t.id, this.t + 0.5);
        }
      }
    }
  }
  // when does the next one reach this place? (9 = not soon)
  rayTime(R, x, z, r = 0.45) {
    const dx = x - R.x,
      dz = z - R.z,
      d = Math.hypot(dx, dz);
    if (d < R.r0 - 0.1) return 9;
    const s = TAU / R.n,
      half = (rayHalf(R, d) + r * 0.45) / d;
    let a = (((yawOf(dx, dz) - R.yaw) % s) + s) % s;
    const near = Math.min(a, s - a);
    if (near < half) return 0;
    const om = R.om || (R.next || 0) * 0.2;
    if (!om) return 9;
    return ((om > 0 ? a : s - a) - half) / Math.abs(om);
  }
  // a wall rises out of the floor
  raise(w, by) {
    const c = {
      id: 'w' + this.nid++,
      x: w.x,
      z: w.z,
      r: w.r || 0,
      hw: w.hw || 0,
      hd: w.hd || 0,
      hp: w.hp || 5,
      low: false,
      gone: false,
      made: true,
      pawn: !!w.pawn,
      by,
    };
    this.made = true;
    this.cols.push(c);
    this.emit('wallUp', { col: c });
    return c;
  }
  stepZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const Z = this.zones[i];
      if (!Z) continue;
      Z.age += dt;
      Z.tick -= dt;
      if (Z.tick <= 0) {
        Z.tick = Z.every;
        for (const t of this.ents)
          if (!t.dead && !t.out && t.side !== Z.side && t.y < 1 && this.inZone(Z, t.x, t.z, t.r)) {
            if (Z.slow) t.slowT = 0.6;
            if (Z.dmg && !(t.role === 'hero' && (t.inv > 0 || this.truce))) {
              this.chip(Z.owner, t, Z.dmg * (t.side === 'b' ? Z.foe || 1 : 1), Z.kind || 'burn');
              if (Z.kind === 'coals' && t.side === 'b') this.mark('!', 'Fire on board', t, 7);
            }
          }
      }
      if (Z.age > Z.life) {
        this.emit('zoneEnd', { zone: Z });
        this.zones.splice(i, 1);
      }
    }
  }
  // small damage without a blow: fire, poison. Never kills the hero outright (it leaves 1)
  chip(src, t, dmg, kind) {
    if (t.dead || this.over || t.offer) return;
    const hero = t.role === 'hero';
    dmg = Math.max(1, Math.round(dmg));
    if (hero) dmg = Math.min(dmg, Math.max(0, Math.ceil(t.hp) - 1));
    if (t.boss) dmg = Math.round(t.boss.cap(t, dmg * t.boss.factor()));
    if (dmg <= 0) return;
    t.hp -= dmg;
    if (hero) this.stats.taken += dmg;
    else this.stats.dealt += dmg;
    this.emit('chip', { src, dst: t, dmg, kind, x: t.x, z: t.z });
    if (t.boss) {
      t.boss.hurt(t);
      return;
    }
    if (t.hp <= 0) this.die(t, { dx: 0, dz: 0, pow: 2 }, src);
  }
  heal(e, n) {
    n = Math.min(Math.round(n), e.maxHp - e.hp);
    if (n > 0) {
      e.hp += n;
      this.emit('heal', { ent: e, n });
    }
  }

  // What is about to hit me, and when? (for the habit reader and the autopilot)
  threat(e, margin = 0.25) {
    let best = null;
    for (const T of this.teles)
      if (T.live && T.side !== e.side && T.left < (best?.left ?? 9) && this.inTele(T, e.x, e.z, e.r + margin))
        best = { left: T.left, tele: T };
    for (const p of this.projs)
      if (p.side !== e.side) {
        const dx = e.x - p.x,
          dz = e.z - p.z,
          al = (dx * p.vx + dz * p.vz) / p.speed;
        if (al > 0 && Math.abs(dx * p.vz - dz * p.vx) / p.speed < e.r + p.r + margin) {
          const left = al / p.speed + Math.max(0, p.wait || 0);
          if (left < (best?.left ?? 9)) best = { left, proj: p };
        }
      }
    for (const R of this.rings)
      if (R.side !== e.side && !R.hits.has(e.id)) {
        const d = Math.hypot(e.x - R.x, e.z - R.z);
        if (d > R.r - 0.3 && d < R.max && (!R.arc || Math.abs(wrap(yawOf(e.x - R.x, e.z - R.z) - R.yaw)) < R.arc / 2 + 0.15)) {
          const left = (d - R.r) / R.speed + R.wait;
          if (left < (best?.left ?? 9)) best = { left, ring: R };
        }
      }
    for (const R of this.rays)
      if (R.side !== e.side) {
        const left = this.rayTime(R, e.x, e.z, e.r + margin * 0.5);
        if (left < (best?.left ?? 9)) best = { left, ray: R };
      }
    return best;
  }
  inTele(T, x, z, r) {
    return inShape(T, T.x, T.z, T.yaw, x, z, r);
  }

  end(dt) {
    if (!this.over) return;
    this.endT += dt;
    if (this.homeE) this.homecoming();
    if (!this.done && this.endT > (this.endDelay || (this.over.win ? 0.9 : 1.1))) {
      this.done = true;
      const h = this.hero;
      this.result = {
        won: this.over.win,
        kind: this.over.kind,
        by: this.over.by,
        form: h.kind,
        hp: Math.max(0, h.hp),
        maxHp: h.maxHp,
        pawnHp: h.kind === 'p' ? h.hp : h.pawnHp,
        gauge: this.gauge,
        stats: this.stats,
        also: this.also || [],
        favour: this.favour.used ? this.favour.who.from : null,
        habit: { ...this.habit },
        promoted: this.over.kind === 'q' && this.o.enemy?.kind === 'p',
        ...(this.over.draw ? { draw: true } : {}),
      };
      this.emit('end', this.result);
    }
    if (this.over.draw && this.boss?.e.offer) this.boss.stepOffer(dt);
  }
  // The one who had your scarf is beaten: it comes loose from his neck and flies home. `loose.at(k, out)` is the way it takes (0..1), the same for cloth, light and sound
  homecoming() {
    const e = this.homeE,
      h = this.hero,
      T0 = e.role === 'boss' ? 2.1 : 0.42,
      T = 1.1;
    this.endDelay = Math.max(this.endDelay || 0, T0 + T + 0.55);
    if (!this.homeT && this.endT > T0) {
      this.homeT = this.endT;
      const p0 = [e.x, e.role === 'boss' ? 2.4 : e.height * 0.8, e.z];
      const at = (k, o = [0, 0, 0]) => {
        const u = k * k * (2.2 - 1.2 * k),
          v = 1 - u,
          dx = h.rx - p0[0],
          dz = h.rz - p0[2],
          d = Math.hypot(dx, dz) || 1,
          y1 = h.height * 0.78,
          b = Math.min(2.4, d * 0.4),
          sx = (-dz / d) * b,
          sz = (dx / d) * b;
        const c = (a, p, q, w) => v * v * v * a + 3 * v * v * u * p + 3 * v * u * u * q + u * u * u * w;
        o[0] = c(p0[0], p0[0] + sx, h.rx + sx, h.rx);
        o[1] = c(p0[1], p0[1] + 3.4, y1 + 2.6, y1);
        o[2] = c(p0[2], p0[2] + sz, h.rz + sz, h.rz);
        return o;
      };
      this.emit('loose', { ent: e, to: h, time: T, at, p0 });
    } // p0: the view puts in where the knot really is
    else if (this.homeT && this.endT > this.homeT + T) {
      this.homeE = null;
      this.emit('scarfHome', { ent: h, from: e, loot: e.nemesis.loot || [] });
    }
  }
  setSupport(s) {
    this.support.set(s);
  }
}

// where a cut is after u of its active time (the animation uses the same curve)
const bladeAt = (u) => clamp((u - 0.33) / 0.58);
// a thrust reaches its full length after 60 % of it
const REACH = { shape: 'lane', len: 0, w: 0, off: 0 };
const thrust = (h, u) => {
  REACH.w = h.w;
  REACH.off = h.off || 0;
  REACH.len = h.len * (0.4 + 0.6 * outQuad(Math.min(1, u / 0.6)));
  return REACH;
};
function pick(s) {
  return { r: s.r, speedMax: s.speed, accel: s.accel, height: s.height, mass: s.mass };
}
export function norm(x, z) {
  const d = Math.hypot(x, z);
  return d > 1e-6 ? { x: x / d, z: z / d } : { x: 0, z: 1 };
}
