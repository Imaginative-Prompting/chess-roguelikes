// A fighter: one mesh, every part rigidly tied to one bone. Bones are computed here from a pose of ~40 numbers (clips.js),
// feet are planted in the room, everything loose (slats, cape, head, broken pieces) is simulated.
import * as THREE from 'three';
import { createActorMaterial, SEE } from './material.js';
import { DEG, clamp, lerp, sat, damp, wrap, qmul, qrot, qypr, qslerp, qbasis, qaxis, solve2, Bend, Spring, hash, wob } from './rig.js';
import { CH, NC, clipOf, KIND, VARIANT } from './clips.js';
import { Cape, Scarf } from './cape.js';
import { Debris } from './debris.js';
import { Fall } from './fall.js';
import { marks, wounds, ageOf, scars } from './marks.js';
import { speakStep } from './speak.js';
import { remainsOf } from './remains.js';
import { Outline, lightShadow } from './outline.js';
import { rims } from './rim.js';
import { writeDown, moveText } from './note.js';
import { mimeNow, seesYou } from './mime.js';
import { perchOn } from './perch.js';
import { React, Draw } from './react.js';
import { burnt, hatSide } from './royal.js';
import { twice, follow, forget, whoIs } from './motion.js';

// where somebody ties the scarf he took from you: under the blade, around the shaft. The rook has only his arm
const TROPHY = {
  p: { bone: 'wp', at: [0.23, 0.72, -0.665], axis: 'z', rx: 0.03, rz: 0.03, th: 0.024, w: 0.13, len: 0.74 },
  n: { bone: 'wp', at: [0.38, 0.87, -0.84], axis: 'z', rx: 0.037, rz: 0.037, th: 0.03, w: 0.155, len: 0.9 },
  b: { bone: 'wp', at: [0.26, 1.01, -0.9], axis: 'z', rx: 0.026, rz: 0.026, th: 0.026, w: 0.145, len: 0.86 },
  r: { bone: 'armR', at: [0.7, 1.7, 0], rx: 0.128, rz: 0.128, th: 0.042, w: 0.175, len: 0.95 },
  q: { bone: 'wq', at: [-0.21, 1.04, -0.105], axis: 'z', rx: 0.034, rz: 0.05, th: 0.024, w: 0.13, len: 0.8 },
  k: { bone: 'wp', at: [0.5, 0.93, 0.27], axis: 'z', rx: 0.05, rz: 0.05, th: 0.034, w: 0.165, len: 0.98 },
};
const _q = new Float32Array(16),
  _v = new Float32Array(12),
  I4 = new THREE.Matrix4();

export class Actor {
  constructor(
    G,
    model,
    {
      kind,
      side = 'w',
      role = 'enemy',
      scale = 1,
      cape = true,
      cloth = null,
      level = 0,
      powers = null,
      trophy = false,
      favour = false,
      bands = null,
    } = {},
  ) {
    this.G = G;
    this.model = model;
    this.kind = kind;
    this.side = side;
    this.role = role;
    this.K = VARIANT[model.name] || KIND[kind];
    this.scale = scale;
    this.t = hash(role.length + kind.charCodeAt(0) + (Actor.n = (Actor.n || 0) + 1)) * 50;
    const nb = (this.nb = model.bones.length);
    this.id = {};
    model.bones.forEach((b, i) => (this.id[b.name] = i));
    this.parent = model.bones.map((b) => (b.parent ? this.id[b.parent] : -1));
    this.bind = new Float32Array(nb * 3);
    model.bones.forEach((b, i) => this.bind.set(b.pos, i * 3));
    this.off = new Float32Array(nb * 3);
    for (let i = 0; i < nb; i++) {
      const p = this.parent[i];
      for (let k = 0; k < 3; k++) this.off[i * 3 + k] = this.bind[i * 3 + k] - (p < 0 ? 0 : this.bind[p * 3 + k]);
    }
    this.P = new Float32Array(nb * 3);
    this.Q = new Float32Array(nb * 4);
    for (let i = 0; i < nb; i++) this.Q[i * 4 + 3] = 1;
    this.P.set(this.bind);
    this.L = new Float32Array(nb * 4);
    this.LO = new Float32Array(nb * 3);
    for (let i = 0; i < nb; i++) this.L[i * 4 + 3] = 1; // local rotations of free bones (slats, extras)
    // mesh
    this.root = new THREE.Group();
    this.root.name = 'actor ' + kind;
    this.mat = createActorMaterial(G, { side, scale: 26 / scale, see: kind === 'k' });
    this.u = this.mat.userData.u;
    this.u.uSide.value = side === 'b' ? 1 : 0;
    this.u.uWK.value.y = 0.0022;
    if (side === 'b') {
      this.u.uRim.value.set(1, 0.22, 0.11, 1.0);
      this.u.uFill.value = 0.75;
    } else {
      this.u.uRim.value.set(1, 0.74, 0.38, 0.85);
      this.u.uFill.value = 0.3;
    }
    this.u.uWK.value.z = model.size;
    this.u.uWnd.value.z = (scale > 1.5 ? 2.3 : 1.55) / model.size;
    this.pw = powers;
    this.level = level;
    ageOf(this, level);
    if (role === 'hero') this.u.uFx.value.w = scars(G.run, G.settings?.get?.('stats'));
    const sk = (this.skel = twice(nb));
    this.who = whoIs(model.bones, role === 'hero'); // (and behind them where they were in the last picture: motion.js)
    const m = (this.mesh = new THREE.SkinnedMesh(model.geometry, this.mat));
    m.bindMode = 'detached';
    m.bind(sk, I4);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.boundingSphere = model.geometry.boundingSphere;
    /* or three walks through every vertex once */ m.scale.setScalar(scale);
    this.root.add(m);
    lightShadow(m);
    follow(
      G,
      m,
      sk,
      nb,
      this.bind,
      Object.values(model.sockets).map((s) => ({ b: this.id[s.bone], p: s.pos })),
    );
    this.sockets = {};
    for (const k in model.sockets) {
      const o = new THREE.Object3D();
      this.root.add(o);
      this.sockets[k] = o;
    }
    this.sock = Object.entries(model.sockets).map(([k, s]) => ({ o: this.sockets[k], b: this.id[s.bone], p: s.pos }));
    this.height = model.size * scale;
    this.radius = this.K.radius || 0.4;
    this.outline = kind !== 'k' && G.view?.fxScene ? new Outline(G, this) : null; // the king hides others, nobody hides him
    this.moon = G.view?.fxScene ? rims(G) : null;
    this.rim = side === 'b' && this.moon ? this.moon.add(this) : null;
    // pose
    this.pose = new Float32Array(NC);
    this.base = new Float32Array(NC);
    this.prev = new Float32Array(NC);
    this.inert = new Float32Array(NC);
    this.key = '';
    this.first = true;
    // locomotion
    this.phi = 0;
    this.gait = 0;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.ax = new Spring(90, 14);
    this.az = new Spring(90, 14);
    this.bank = new Spring(120, 16);
    this.feet = [0, 1].map((i) => ({ i, x: 0, z: 0, y: 0, yaw: 0, sw: -1, dur: 0.18, x0: 0, z0: 0, y0: 0, pitch: 0, hold: 0 }));
    // reactions
    this.sq = new Spring(320, 20);
    this.flashT = 0;
    this.dtF = 0;
    // slats
    const sm = model.meta.skirt;
    this.slats = [];
    if (sm)
      for (let i = 0; i < sm.n; i++) {
        const a = ((i + 0.5) / sm.n) * Math.PI * 2;
        this.slats.push({ b: this.id['sk' + i], sx: Math.sin(a), cz: Math.cos(a), a: 0, v: 0 });
      }
    this.vy = 0;
    this.hipV = [0, 0, 0];
    this.hipL = null;
    this.arm = model.meta.arm || [0.245, 0.245];
    this.leg = model.meta.leg || [0.365, 0.367];
    this.footH = model.meta.foot || 0.088;
    this.hock = model.meta.hock || 0;
    this.piv = model.meta.piv ?? 0.1;
    this.size = model.size / 1.75;
    this.lost = new Uint8Array(nb);
    this.hid = new Uint8Array(nb);
    this.part = null;
    /* the glow of every single part, for whoever takes him over (become.js) */ this.eyes = 1;
    this.debris = null;
    this.shell = 0;
    this.gone = false;
    this.dead = false;
    this.ry = 0;
    this.freezeJ = 0;
    const K = this.K,
      foe = side === 'b';
    this.cape = !cape
      ? null
      : role === 'hero' && K.scarf
        ? new Scarf(G, this, { caps: K.cape?.caps, skirt: K.cape?.skirt, head: K.cape?.head, bands, ...K.scarf })
        : K.cape
          ? new Cape(G, this, K.cape, { torn: foe ? [0, 0.55, 0.32, 0][level] * (kind === 'k' ? 0.6 : 1) || 0 : 0 })
          : null;
    this.trailP = new Float32Array(6);
    this.pennant =
      trophy && TROPHY[kind]
        ? new Scarf(G, this, { caps: K.cape?.caps, skirt: K.cape?.skirt, trophy: true, knot: 0, bands, ...TROPHY[kind] })
        : favour && role !== 'hero' && K.scarf
          ? new Scarf(G, this, {
              caps: K.cape?.caps,
              skirt: K.cape?.skirt,
              head: K.cape?.head,
              ...K.scarf,
              th: K.scarf.th * 0.62,
              w: K.scarf.w * 0.7,
              len: K.scarf.len * 0.3,
              rows: 7,
              knot: 40,
            })
          : null; // your scarf, on his weapon; or a strip of it round the neck of one of yours (run/favour.js)
    this.fires = (model.meta.fires || []).map(([b, x, y, z, size, big = true, front = 0]) => ({
      b: this.id[b],
      p: [x, y, z],
      size,
      front: front * scale,
      h: G.flames?.add(0, -50, 0, size * scale, big, 0) || null,
      w: 0,
      x: 0,
      y: -50,
      z: 0,
      li: true,
      lamp: !big,
      k: (big ? 17 : 25) * scale,
      r: (big ? 8.5 : 6.5) * scale,
      halo: big ? 0.4 : 0.6,
      h0: big ? 0.4 : 0.6,
      s0: size * scale,
      cut: 1,
    }));
    this.react = new React(this);
    this.draw = new Draw(this);
    this.ent0 = {
      action: 'idle',
      phase: 'loop',
      pt: 0,
      pd: 1,
      at: 0,
      vx: 0,
      vz: 0,
      speed: 0,
      freeze: 0,
      hurt: { t: 9 },
      charge: 0,
      glow: 0,
      armor: 4,
    };
  }

  update(dt, ent, rdt) {
    ent = ent || this.ent0;
    const K = this.K,
      S = this.scale,
      r = this.root,
      frozen = ent.freeze > 0,
      dt0 = Math.min(dt, 0.05);
    if (frozen) dt = 0;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const rx = r.position.x,
      rz = r.position.z,
      yaw = (this.ry = r.rotation.y);
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    if (this.promoT !== undefined && !this.dead) {
      this.promoT += rdt ?? dt;
      const k = sat(this.promoT / 0.42);
      this.pw = null;
      this.u.uMark.value.y = k;
      this.u.uVein.value.set(1, 0.25 + 0.4 * k, 0.05 + 0.2 * k);
      this.u.uFx.value.y = k * k * 1.6;
      if (this.promoT > 0.42) {
        this.shatter(0, 0, 4.4);
        this.cape?.release(0, 0);
      }
    }
    if (this.bornT !== undefined) {
      this.bornT += rdt ?? dt;
      const k = sat((this.bornT - 0.3) / 0.95);
      this.dissolve(1 - k * k * (3 - 2 * k));
      this.u.uFx.value.y = 1.3 * (1 - sat((this.bornT - 0.5) / 1.4));
      if (this.bornT > 1.95) {
        this.bornT = undefined;
        this.tone(0);
        this.dissolve(0);
        this.u.uFx.value.y = 0;
      }
    }
    if (this.cool) {
      let k = 0;
      for (let i = 0; i < this.nb; i++)
        if (this.part[i] > 0) k = Math.max(k, (this.part[i] = Math.max(0, this.part[i] - (rdt ?? dt) * (this.part[i] > 1 ? 4.5 : 1.5))));
      if (!k) this.cool = false;
    }
    if (this.dead) {
      const F = this.fallen,
        f = F ? this.falling(F, dt0, rdt ?? dt0) : (rdt ?? dt);
      if (this.fires.length) this.burn(rdt ?? dt);
      wounds(this, ent, rdt ?? dt);
      this.debris?.step(f);
      const still = (!F || F.done || F.still) && (!this.debris || this.debris.still);
      this.gone = (!F || F.done) && (!this.debris || this.debris.done);
      if (!still || !this.wasStill) this.write();
      this.wasStill = still;
      this.cape?.update(F ? f : dt);
      this.pennant?.update(rdt ?? dt, dt);
      this.outline?.update(rdt ?? dt);
      return;
    }
    if (ent.fade || this.faded) this.dissolve((this.faded = ent.fade || 0)); // he slips away through the wall
    // ---- velocity as seen on the floor (measured: the simulation may push, lunge, knock back)
    if (this.first || dt <= 0) {
      this.lx = rx;
      this.lz = rz;
    } // (pushed while his own clock stands still: that is no speed of his. It was 60 m/s for one picture, and his head went over 1.4 m)
    const jump = Math.hypot(rx - this.lx, rz - this.lz) > 4 * S;
    if (dt > 0) {
      const ivx = jump ? 0 : (rx - this.lx) / dt,
        ivz = jump ? 0 : (rz - this.lz) / dt;
      const px = this.vx,
        pz = this.vz;
      this.vx = damp(this.vx, ivx, 28, dt);
      this.vz = damp(this.vz, ivz, 28, dt);
      this.speed = Math.hypot(this.vx, this.vz);
      this.lx = rx;
      this.lz = rz;
      const ax = clamp((this.vx - px) / dt, -60, 60),
        az = clamp((this.vz - pz) / dt, -60, 60);
      this.ax.step(ax, dt);
      this.az.step(az, dt);
    }
    const lvx = cy * this.vx - sy * this.vz,
      lvz = sy * this.vx + cy * this.vz; // velocity in his own frame (x right, z back)
    if (dt > 0) {
      this.yr = damp(this.yr || 0, this.first ? 0 : clamp(wrap(yaw - this.ryP) / dt, -14, 14), 9, dt);
      this.ryP = yaw;
    }
    // ---- which pose
    const act =
      ent.hat && ent.action === 'stagger' && K.clips.hat
        ? hatSide(this, ent)
        : (ent.promoRun || ent.flee) && K.clips.flee && (ent.action === 'run' || ent.action === 'idle')
          ? 'flee'
          : ent.action === 'step' && ent.mv?.wide && K.clips.castles
            ? 'castles'
            : K.clips[ent.action]
              ? ent.sideArc < 0 && K.clips[ent.action + 'L']
                ? ent.action + 'L'
                : ent.action
              : ent.action === 'run' || ent.action === 'idle' || !ent.action
                ? ''
                : clipOf(K, ent.action);
    const run = sat((this.speed / S - 0.5) / 2.2);
    this.gait = damp(this.gait, run, 14, dt);
    this.basePose(this.base, ent, dt);
    const pose = this.pose,
      mm = this.mime && act === 'win' ? mimeNow(this, ent, rdt ?? dt) : null,
      key = mm ? mm.key : act + (act ? (ent.phase === 'loop' ? 'L' : '') : ''),
      clip = mm ? mm.clip : act ? K.clips[act] : null,
      E = mm ? mm.ent : ent;
    if (clip) clip.eval(pose, this.base, E, this);
    else pose.set(this.base);
    this.draw.step(pose, this.base, clip, E, dt, key);
    K.post?.(this, pose, ent, dt);
    const iv = (this.inV ||= new Float32Array(NC)),
      pv = (this.preV ||= new Float32Array(NC));
    if (this.first) {
      this.prev.set(pose);
      this.key = key;
      this.inert.fill(0);
      iv.fill(0);
      pv.fill(0);
    }
    // (a blow that ends before its time: he charges, and you stand right in front of him. Or one that ends with a posed show. Its end begins somewhere else than the blow itself ended: his arms went over 1.5 m in one picture)
    const cut = act && ent.phase === 'recover' && this.left > Math.max(dt, 1 / 60) * 1.6;
    this.left = ent.phase !== 'active' ? 0 : clip?.soft ? 1 : (1 - (ent.pt ?? 1)) * (ent.pd || 0);
    if (key !== this.key || cut || (act && ent.at < this.at - 0.001)) {
      this.key = key;
      for (let i = 0; i < NC; i++) this.inert[i] = this.prev[i] - pose[i];
      for (const i of ANG) this.inert[i] = wrapDeg(this.inert[i]);
      iv.set(pv);
      this.inT = 0;
    }
    this.at = ent.at || 0;
    this.inT = (this.inT || 0) + dt;
    {
      // what he was just doing goes over into the new thing: with the speed it had, turned round softly (a critically damped spring), not cut off. As quick as before at the end, but the first picture is no leap
      const w = 1.7 * (clip?.snap || 20),
        eI = Math.exp(-dt * w),
        x = this.inert;
      for (let i = 0; i < NC; i++) {
        const a = iv[i] + w * x[i],
          x1 = (x[i] + a * dt) * eI;
        iv[i] = (iv[i] - w * a * dt) * eI;
        x[i] = x1;
        pose[i] += x1;
      }
      if (dt > 0.001) for (let i = 0; i < NC; i++) pv[i] = (pose[i] - this.prev[i]) / dt;
      if (dt > 0.001) for (const i of ANG) pv[i] = clamp(wrapDeg(pose[i] - this.prev[i]) / dt, -1500, 1500);
      this.prev.set(pose);
    }
    this.reactions(ent, dt, lvx, lvz, dt0, frozen);
    const loud = this.say || this.talk || this.kind === 'n' ? speakStep(this, pose, act, ent, rdt ?? dt) : 0;
    {
      const w = act ? (act === 'castles' ? 1 : act === 'win' ? 0.9 : act === 'guard' || act === 'shot' ? 0.6 : 0.15) : 1,
        most = 62 + 0.35 * Math.abs(this.flankA || 0),
        t = ent.aimYaw === undefined || ent.stag > 0 ? 0 : clamp(wrap(ent.aimYaw - yaw) * 57.3, -most, most) * w;
      this.look = damp(this.look || 0, t, 9, dt);
    }
    this.solve(ent, dt, lvx, lvz, cy, sy, rx, rz, act);
    if (this.topT !== undefined) {
      this.toppleStep(dt);
    }
    // ---- light in the eyes
    if (ent.sees && ent.at > 0.08 !== this.saw) {
      this.saw = !this.saw;
      if (this.saw) seesYou(this);
    }
    const g = (ent.glow || 0) + (ent.sees && ent.at < 0.5 ? 0.45 : 0);
    this.glow = damp(this.glow ?? 1, 1 + g * 5 + (ent.charge || 0) * 1.5, 30, rdt ?? dt);
    this.u.uEmber.value.x = (this.side === 'b' ? 3.0 : 2.2) * this.glow * this.eyes * (1 + 0.1 * wob(this.t * 9)) * (1 + 1.7 * loud);
    this.flashStep(rdt ?? dt);
    if (this.promoT === undefined) marks(this, ent, rdt ?? dt);
    wounds(this, ent, rdt ?? dt);
    // hitstop: hold the pose and tremble
    const j = frozen ? Math.min(0.055, 0.014 + 0.012 * (ent.hurt?.power || 1)) * S * (ent.hurt?.t < 0.25 ? 1 : 0.25) : 0;
    this.freezeJ = j;
    this.mesh.position.set(j * (hash((this.jn = (this.jn || 0) + 1)) - 0.5) * 2, 0, j * (hash(this.jn + 77) - 0.5) * 2);
    if (this.cape?.light) {
      if (this.homeT > 0) this.homeT -= rdt ?? dt;
      this.gl = damp(this.gl || 0, this.homeT > 0 ? 2.2 : ent.gauge >= 1 ? 1 : 0, 5, rdt ?? dt);
      this.cape.light(this.gl, this.t);
    }
    if (this.fires.length) this.burn(rdt ?? dt);
    if (this.debris) this.debris.step(rdt ?? dt);
    this.write();
    if (this.topT > 2.3 && !ent.perch) {
      const q = (this.perchJob ||= perchOn(this, ent.climber)).next();
      if (q.done) ent.perch = q.value;
    }
    if (act === 'win' && K.clips.win.note && this.role === 'hero') writeDown(this, ent, K.clips.win, dt);
    else this.note?.update(dt);
    this.cape?.update(dt);
    this.pennant?.update(dt);
    this.outline?.update(rdt ?? dt);
    if (this.moon) {
      if (this.role === 'hero')
        this.moon.you.set(
          this.mesh.matrixWorld.elements[12],
          this.mesh.matrixWorld.elements[14],
          0.75 + this.radius,
          this.mesh.matrixWorld.elements[13] + this.height * 1.5,
        );
      this.moon.update();
    }
    this.first = false;
  }

  // standing and running
  basePose(o, ent, dt) {
    const K = this.K,
      g = this.gait,
      a = K.idle,
      b = K.run,
      t = this.t;
    for (let i = 0; i < NC; i++) o[i] = a[i] + (b[i] - a[i]) * g;
    const br = Math.sin(t * 2.1) * (1 - g);
    o[CH.tp] += br * 1.1;
    o[CH.hy] += br * 0.004 - 0.004;
    o[CH.ry] += br * 0.008;
    o[CH.ly] += Math.sin(t * 2.1 - 0.5) * 0.008 * (1 - g);
    o[CH.hx] += wob(t * 0.7) * 0.012 * (1 - g);
    o[CH.rp] += wob(t * 1.1, 3) * 1.6;
    o[CH.dw] += wob(t * 0.45, 8) * 5 * (1 - g);
    o[CH.tw] += wob(t * 0.6, 5) * 2 * (1 - g);
    // arms and trunk swing with the steps
    const s = Math.sin(this.phi * Math.PI * 2),
      c = Math.cos(this.phi * Math.PI * 2),
      w = K.swing ?? 1;
    o[CH.ra] += s * 9 * g * w;
    o[CH.rr] += s * 0.03 * g * w;
    o[CH.la] += s * 8 * g * w;
    o[CH.tw] += s * 7 * g * w;
    o[CH.hw] -= s * 8 * g * w;
    o[CH.ry] += Math.abs(c) * 0.022 * g;
    o[CH.ly] += Math.abs(c) * 0.02 * g;
    o[CH.rp] += Math.abs(c) * 3 * g;
    o[CH.tr] += c * 2.4 * g * w;
    this.weary(o, ent, dt, g);
  }
  // How much life is left shows in how he stands, yours and theirs: under two fifths he bends, the breath goes deep and fast, point and shield sink, and when he runs one leg drags.
  // So everybody sees that one more blow is enough, and nobody has to look at a bar. (Blows and marks start from here, but have poses of their own: they look the same as ever)
  weary(o, ent, dt, g) {
    const l = ent.maxHp > 0 ? ent.hp / ent.maxHp : 1,
      want = this.kind === 'k' || this.dead ? 0 : sat((0.42 - l) / 0.3);
    this.wy = this.first ? want : damp(this.wy ?? want, want, 1.8, dt);
    const w = this.wy;
    if (w < 0.01) return;
    this.wt = (this.wt || 0) + dt * (2.4 + 2.2 * w);
    const b = Math.sin(this.wt),
      b2 = Math.sin(this.wt - 0.7),
      st = 1 - g,
      z = this.size,
      drag = g * Math.max(0, Math.sin((this.phi + 0.3) * Math.PI * 2));
    o[CH.hy] -= (0.055 * st + 0.018) * w * z - b * 0.012 * w * z;
    o[CH.hp] += (3 + 5 * st) * w;
    o[CH.tp] += (9 + 5 * st + b * 4.2) * w;
    o[CH.tr] += (wob(this.t * 0.8, 4) * 2.6 * st + 6 * drag) * w;
    o[CH.hx] += wob(this.t * 0.9, 11) * 0.022 * st * w;
    o[CH.dp] += (-6 + b2 * 3.4) * w;
    o[CH.dr] += (wob(this.t * 0.6, 2) * 3 - 5 * drag) * w;
    o[CH.ry] -= (0.095 + b2 * 0.014) * w * z;
    o[CH.rp] -= 10 * w;
    o[CH.ly] -= (0.19 + b2 * 0.018) * w * z;
    o[CH.la] += 15 * w;
    o[CH.lp] -= 14 * w;
    o[CH.hy] -= 0.05 * drag * w * z;
    o[CH.hp] += 3 * drag * w;
  }

  reactions(ent, dt, lvx, lvz, dt0, frozen) {
    const p = this.pose;
    this.dtF = this.react.step(p, ent, dt0, frozen);
    p[CH.hy] += clamp(this.sq.step(0, dt), -0.2, 0.08); // blows: react.js; sq = he lands
    // lean into acceleration
    const cy = Math.cos(this.ry),
      sy = Math.sin(this.ry),
      ax = this.ax.x,
      az = this.az.x,
      lax = cy * ax - sy * az,
      laz = sy * ax + cy * az,
      w = this.K.lean ?? 1;
    p[CH.hp] += clamp(-laz * 0.34 - lvz * 0.9 * this.gait, -16, 18) * w;
    p[CH.hr] += clamp(lax * 0.3 + lvx * 1.0 * this.gait, -15, 15) * w;
  }

  solve(ent, dt, lvx, lvz, cy, sy, rx, rz, act) {
    const { P, Q, id, off, L } = this,
      p = this.pose,
      K = this.K;
    const hipB = id.hips * 3;
    {
      const B = (this.bend ||= [new Bend(), new Bend(), new Bend(), new Bend()]),
        d = this.react.on ? this.dtF : dt;
      for (const b of B) b.next(d, this.first);
    } // right arm, left arm, right leg, left leg
    // ---- feet first: they decide how high the hips can be
    this.footwork(ent, this.react.on ? this.dtF : dt, lvx, lvz, cy, sy, rx, rz, act);
    const bob = this.gait * (K.bob ?? 0.045) * this.bobbing();
    let hy = this.bind[hipB + 1] + p[CH.hy] + bob + this.react.up;
    const hx = p[CH.hx],
      hz = -p[CH.hz];
    qypr(Q, 0, 0, 0, 0);
    P[0] = P[1] = P[2] = 0;
    qypr(Q, id.hips * 4, p[CH.hw] * DEG, p[CH.hp] * DEG, p[CH.hr] * DEG);
    // lower the hips until planted feet can be reached
    const legs = K.legs !== false;
    if (legs) {
      const Lm = (this.leg[0] + this.leg[1]) * 0.995;
      let drop = 0;
      for (const f of this.feet) {
        const b = f.i ? id.legL : id.legR;
        qrot(_v, 0, Q, id.hips * 4, off[b * 3], off[b * 3 + 1], off[b * 3 + 2], hx, hy, hz);
        const dx = f.lx - _v[0],
          dz = f.lz - _v[2],
          h2 = Lm * Lm - dx * dx - dz * dz;
        const top = f.ly + (h2 > 0.02 ? Math.sqrt(h2) : 0.14);
        drop = Math.max(drop, _v[1] - top);
      }
      this.drop = this.first ? drop : Math.max(drop, damp(this.drop || 0, drop, 18, dt));
      hy -= Math.min(this.drop, 0.3);
    }
    P[hipB] = hx;
    P[hipB + 1] = hy;
    P[hipB + 2] = hz;
    // ---- trunk: hips -> spine -> chest, neck and head look where he fights
    const chain = (b, par, y, pi, r) => {
      qypr(_q, 0, y, pi, r);
      qmul(Q, b * 4, Q, par * 4, _q, 0);
      this.place(b, par);
    };
    chain(id.spine, id.hips, p[CH.tw] * DEG * 0.4, p[CH.tp] * DEG * 0.45, p[CH.tr] * DEG * 0.45);
    chain(id.chest, id.spine, p[CH.tw] * DEG * 0.6, p[CH.tp] * DEG * 0.55, p[CH.tr] * DEG * 0.55);
    qypr(_q, 8, (p[CH.dw] + (this.look || 0)) * DEG, p[CH.dp] * DEG, p[CH.dr] * DEG);
    this.place(id.neck, id.chest);
    qslerp(Q, id.neck * 4, Q, id.chest * 4, _q, 8, 0.35);
    this.place(id.head, id.neck);
    qslerp(Q, id.head * 4, Q, id.chest * 4, _q, 8, K.headFree ?? 0.86);
    if (id.collar !== undefined) this.follow(id.collar, id.neck, 0.3, id.chest);
    // ---- arms
    this.arms(p);
    this.legsIK(legs);
    if (this.model.meta.padFollow) {
      this.swing(id.padR, id.chest, id.armR, id.foreR, this.model.meta.padFollow);
      this.swing(id.padL, id.chest, id.armL, id.foreL, this.model.meta.padFollow);
    }
    this.extra?.(ent, dt, p);
    if (K.extra) K.extra(this, ent, dt, p);
    this.skirt(dt, lvx, lvz);
    if (this.model.meta.tail) this.tailStep(dt, lvx, lvz);
    if (this.model.meta.pend) this.pendStep(dt, lvx, lvz);
    for (const s of this.free || (this.free = this.freeBones())) {
      qmul(Q, s.b * 4, Q, s.p * 4, L, s.b * 4);
      const a = s.b * 3,
        o = this.LO;
      qrot(P, a, Q, s.p * 4, off[a] + o[a], off[a + 1] + o[a + 1], off[a + 2] + o[a + 2], P[s.p * 3], P[s.p * 3 + 1], P[s.p * 3 + 2]);
    }
  }
  // bones nobody drives: they simply follow their parent (weapon, pads, trinkets)
  freeBones() {
    const driven = new Set([
      'root',
      'hips',
      'spine',
      'chest',
      'neck',
      'head',
      'collar',
      'armR',
      'armL',
      'foreR',
      'foreL',
      'handR',
      'handL',
      'legR',
      'legL',
      'shinR',
      'shinL',
      'footR',
      'footL',
    ]);
    for (const s of this.slats) driven.add(this.model.bones[s.b].name);
    for (let i = 0; i < (this.model.meta.tail || 0); i++) driven.add('tail' + i);
    if (this.model.meta.padFollow) {
      driven.add('padR');
      driven.add('padL');
    }
    for (const [n] of this.model.meta.pend || []) driven.add(n);
    for (const n of this.model.meta.driven || []) driven.add(n);
    return this.model.bones.map((b, i) => ({ b: i, p: this.parent[i], n: b.name })).filter((s) => !driven.has(s.n));
  }
  place(b, par) {
    qrot(
      this.P,
      b * 3,
      this.Q,
      par * 4,
      this.off[b * 3],
      this.off[b * 3 + 1],
      this.off[b * 3 + 2],
      this.P[par * 3],
      this.P[par * 3 + 1],
      this.P[par * 3 + 2],
    );
  }
  // a shoulder plate on the chest gives way when the arm lifts: turned by a share w of the arm's swing
  swing(b, par, a, f, w) {
    const { P, Q } = this;
    this.place(b, par);
    const q = par * 4;
    let x = P[f * 3] - P[a * 3],
      y = P[f * 3 + 1] - P[a * 3 + 1],
      z = P[f * 3 + 2] - P[a * 3 + 2];
    const l = 1 / Math.hypot(x, y, z);
    _q[12] = -Q[q];
    _q[13] = -Q[q + 1];
    _q[14] = -Q[q + 2];
    _q[15] = Q[q + 3];
    qrot(_v, 0, _q, 12, x * l, y * l, z * l);
    const an = Math.acos(clamp(-_v[1], -1, 1));
    let ax = -_v[2],
      az = _v[0];
    const al = Math.hypot(ax, az) || 1;
    qaxis(_q, 8, ax / al, 0, az / al, an * w * (1 - (0.25 * an) / Math.PI));
    qmul(Q, b * 4, Q, q, _q, 8);
  }
  follow(b, par, w, other) {
    this.place(b, par);
    qslerp(this.Q, b * 4, this.Q, par * 4, this.Q, other * 4, 1 - w);
  }

  arms(p) {
    const { P, Q, id } = this,
      [A1, A2] = this.arm,
      G = this.model.meta.grip ?? 0.078;
    this.place(id.armR, id.chest);
    this.place(id.armL, id.chest);
    // right hand: position on a cylinder around him, weapon direction as yaw and pitch
    const ra = p[CH.ra] * DEG;
    let gx = -Math.sin(ra) * p[CH.rr] + P[id.hips * 3] * 0.6,
      gy = p[CH.ry],
      gz = -Math.cos(ra) * p[CH.rr] + P[id.hips * 3 + 2] * 0.6;
    const rw = p[CH.rw] * DEG,
      rp = p[CH.rp] * DEG;
    let dx = -Math.sin(rw) * Math.cos(rp),
      dy = Math.sin(rp),
      dz = -Math.cos(rw) * Math.cos(rp);
    // His blade never goes through the floor. Pointing down it STANDS there: when he bends over it the hand stays up at the hilt, and an arm that comes too close to his shoulder goes outwards, not down. Laid down or swung low it slides along the floor
    const B = this.K.blade;
    if (B) {
      const up = 0.07 + this.root.position.y / this.scale,
        k = sat((-dy - 0.8) / 0.15),
        w = k * k * (3 - 2 * k),
        y = -dy * B - up;
      if (gy < y) gy += (y - gy) * w;
      if (dy < -0.1) {
        const s = id.armR * 3,
          ex = gx - P[s],
          ey = gy - P[s + 1],
          ez = gz - P[s + 2],
          m = (A1 + A2) * 0.63,
          h = Math.hypot(ex, ez) || 1e-3,
          n = Math.sqrt(Math.max(0, m * m - ey * ey));
        if (h < n) {
          const f = (n / h - 1) * sat((-dy - 0.1) / 0.3);
          gx += ex * f;
          gz += ez * f;
        }
      }
      const low = Math.max(0, (gy + up) / B);
      if (-dy > low) {
        dy = -low;
        const c = Math.sqrt(1 - dy * dy) * (Math.cos(rp) < 0 ? -1 : 1);
        dx = -Math.sin(rw) * c;
        dz = -Math.cos(rw) * c;
      }
    }
    if (this.K.fists) {
      this.fist(id.armR, id.foreR, id.handR, gx, gy, gz, rw, rp, p[CH.ro] * DEG, A1, A2, G, 1, p[CH.re]);
      const l = p[CH.la] * DEG;
      this.fist(
        id.armL,
        id.foreL,
        id.handL,
        -Math.sin(l) * p[CH.lr] + P[id.hips * 3] * 0.6,
        p[CH.ly],
        -Math.cos(l) * p[CH.lr] + P[id.hips * 3 + 2] * 0.6,
        p[CH.lw] * DEG,
        p[CH.lp] * DEG,
        p[CH.lo] * DEG,
        A1,
        A2,
        G,
        -1,
        p[CH.le],
      );
      return;
    }
    this.hand(id.armR, id.foreR, id.handR, gx, gy, gz, dx, dy, dz, p[CH.ro] * DEG, A1, A2, G, 1, p[CH.re]);
    const la = p[CH.la] * DEG;
    let hx = -Math.sin(la) * p[CH.lr] + P[id.hips * 3] * 0.6,
      hy = p[CH.ly],
      hz = -Math.cos(la) * p[CH.lr] + P[id.hips * 3 + 2] * 0.6;
    const lw = p[CH.lw] * DEG,
      lp = p[CH.lp] * DEG;
    let ex = -Math.sin(lw) * Math.cos(lp),
      ey = Math.sin(lp),
      ez = -Math.cos(lw) * Math.cos(lp);
    const w2 = sat(p[CH.l2]);
    if (w2 > 0) {
      const a = id.handR * 4,
        b = id.handR * 3;
      qrot(_v, 0, Q, a, 0, -G, 0, P[b], P[b + 1], P[b + 2]);
      qrot(_v, 3, Q, a, 0, 0, -1);
      const d = p[CH.ld];
      hx = lerp(hx, _v[0] + _v[3] * d, w2);
      hy = lerp(hy, _v[1] + _v[4] * d, w2);
      hz = lerp(hz, _v[2] + _v[5] * d, w2);
      if (!this.K.shield) {
        /* the hand turns while it goes to the shaft: no leap */ ex = lerp(ex, _v[3], w2);
        ey = lerp(ey, _v[4], w2);
        ez = lerp(ez, _v[5], w2);
        let l = Math.hypot(ex, ey, ez);
        if (l < 0.35) {
          ex -= (0.35 - l) * (1 - Math.abs(_v[3]));
          ez -= (0.35 - l) * Math.abs(_v[3]);
          l = Math.hypot(ex, ey, ez) || 1;
        }
        ex /= l;
        ey /= l;
        ez /= l;
      }
    }
    if (this.K.shield) this.shieldHand(hx, hy, hz, ex, ey, ez, A1, A2, G, p[CH.le]);
    else this.hand(id.armL, id.foreL, id.handL, hx, hy, hz, ex, ey, ez, p[CH.lo] * DEG, A1, A2, G, -1, p[CH.le]);
  }
  pole(side, up) {
    // where the elbow points: down and back, or out and up when `up` is 1
    const q = this.id.chest * 4;
    qrot(_v, 9, this.Q, q, side * (0.55 + 0.6 * up), -0.62 + 0.75 * up, 0.75 - 0.35 * up);
    return _v;
  }
  // the hand closes around the shaft (direction d), its back towards the elbow. Worked out fresh from the pose every time: with a memory
  // the elbow could swing between two answers
  hand(a, f, h, gx, gy, gz, dx, dy, dz, roll, A1, A2, G, side, up) {
    const { P, Q } = this,
      Zx = -dx,
      Zy = -dy,
      Zz = -dz,
      pv = this.pole(side, up),
      px = pv[9],
      py = pv[10],
      pz = pv[11];
    let yx = 0,
      yy = 0,
      yz = 0;
    {
      const s = a * 3,
        d = Math.hypot(gx - P[s], gy - P[s + 1], gz - P[s + 2]),
        m = (A1 + A2) * 0.62;
      if (d < m) gy -= (m - d) * 1.1;
    } // never into his own shoulder: the elbow would not know where to go
    const mem = this.bend[side > 0 ? 0 : 1];
    for (let it = 0; it < 3; it++) {
      solve2(P, Q, a, f, h, A1, A2, gx + yx * G, gy + yy * G, gz + yz * G, px, py, pz, 1, mem);
      if (it === 2) break;
      let ux = P[f * 3] - P[h * 3],
        uy = P[f * 3 + 1] - P[h * 3 + 1],
        uz = P[f * 3 + 2] - P[h * 3 + 2],
        l = 1 / (Math.hypot(ux, uy, uz) || 1);
      ux *= l;
      uy *= l;
      uz *= l;
      let k = ux * Zx + uy * Zy + uz * Zz;
      ux -= k * Zx;
      uy -= k * Zy;
      uz -= k * Zz;
      l = Math.hypot(ux, uy, uz);
      if (l < 0.45) {
        const w = (0.45 - l) * 2;
        let vx = -Zx * Zy,
          vy = 1 - Zy * Zy,
          vz = -Zz * Zy;
        const vl = Math.hypot(vx, vy, vz) || 1;
        ux += (vx / vl) * w;
        uy += (vy / vl) * w;
        uz += (vz / vl) * w;
        k = ux * Zx + uy * Zy + uz * Zz;
        ux -= k * Zx;
        uy -= k * Zy;
        uz -= k * Zz;
        l = Math.hypot(ux, uy, uz) || 1;
      }
      ux /= l;
      uy /= l;
      uz /= l;
      if (it === 1) {
        const c = ux * yx + uy * yy + uz * yz;
        if (c < 0) continue;
        ux = ux * c + yx;
        uy = uy * c + yy;
        uz = uz * c + yz;
        l = Math.hypot(ux, uy, uz) || 1;
        ux /= l;
        uy /= l;
        uz /= l;
      }
      yx = ux;
      yy = uy;
      yz = uz;
    }
    if (roll) {
      const c = Math.cos(roll),
        sn = Math.sin(roll),
        cxx = Zy * yz - Zz * yy,
        cxy = Zz * yx - Zx * yz,
        cxz = Zx * yy - Zy * yx;
      yx = yx * c + cxx * sn;
      yy = yy * c + cxy * sn;
      yz = yz * c + cxz * sn;
    }
    qbasis(Q, h * 4, yy * Zz - yz * Zy, yz * Zx - yx * Zz, yx * Zy - yy * Zx, yx, yy, yz, Zx, Zy, Zz);
  }
  // a bare fist: it strikes along yaw/pitch, the thumb is on top; the wrist gives way a little towards the forearm
  fist(a, f, h, gx, gy, gz, yaw, pitch, roll, A1, A2, G, side, up) {
    const { P, Q } = this,
      pv = this.pole(side, up),
      px = pv[9],
      py = pv[10],
      pz = pv[11],
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      hx = -Math.sin(yaw),
      hz = -Math.cos(yaw);
    let dx = hx * cp,
      dy = sp,
      dz = hz * cp;
    solve2(P, Q, a, f, h, A1, A2, gx - dx * G, gy - dy * G, gz - dz * G, px, py, pz, 1, this.bend[side > 0 ? 0 : 1]);
    const ex = P[h * 3] - P[f * 3],
      ey = P[h * 3 + 1] - P[f * 3 + 1],
      ez = P[h * 3 + 2] - P[f * 3 + 2],
      el = 1 / Math.hypot(ex, ey, ez),
      w = 0.68;
    let yx = -(dx * (1 - w) + ex * el * w),
      yy = -(dy * (1 - w) + ey * el * w),
      yz = -(dz * (1 - w) + ez * el * w);
    let l = 1 / (Math.hypot(yx, yy, yz) || 1);
    yx *= l;
    yy *= l;
    yz *= l;
    let tx = -sp * hx,
      ty = cp,
      tz = -sp * hz;
    const k = tx * yx + ty * yy + tz * yz;
    tx -= k * yx;
    ty -= k * yy;
    tz -= k * yz;
    l = 1 / (Math.hypot(tx, ty, tz) || 1);
    tx *= l;
    ty *= l;
    tz *= l;
    if (roll) {
      const c = Math.cos(roll),
        s = Math.sin(roll),
        ux = yy * tz - yz * ty,
        uy = yz * tx - yx * tz,
        uz = yx * ty - yy * tx;
      tx = tx * c + ux * s;
      ty = ty * c + uy * s;
      tz = tz * c + uz * s;
    }
    const zx = -tx,
      zy = -ty,
      zz = -tz;
    qbasis(Q, h * 4, yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, yx, yy, yz, zx, zy, zz);
  }
  shieldHand(gx, gy, gz, dx, dy, dz, A1, A2, G, up) {
    const { P, Q, id } = this,
      pv = this.pole(-1, up);
    solve2(P, Q, id.armL, id.foreL, id.handL, A1, A2, gx - dx * G, gy - dy * G, gz - dz * G, pv[9], pv[10], pv[11], 1, this.bend[1]);
    const yx = -dx,
      yy = -dy,
      yz = -dz;
    let zx = -yx * yy,
      zy = 1 - yy * yy,
      zz = -yz * yy;
    let l = Math.hypot(zx, zy, zz);
    if (l < 0.2) {
      zx = -yx * yz;
      zy = -yy * yz;
      zz = 1 - yz * yz;
      l = Math.hypot(zx, zy, zz);
    }
    zx /= l;
    zy /= l;
    zz /= l;
    qbasis(Q, id.handL * 4, yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, yx, yy, yz, zx, zy, zz);
  }

  footwork(ent, dt, lvx, lvz, cy, sy, rx, rz, act) {
    const p = this.pose,
      S = this.scale,
      K = this.K,
      F = this.feet,
      v = this.speed / S,
      air = this.root.position.y - (ent.floor || 0) > 0.12 * S || p[CH.air] > 0.5;
    const wx = (x, z) => rx + (cy * x + sy * z) * S,
      wz = (x, z) => rz + (-sy * x + cy * z) * S;
    const st = K.stance ?? 0.105,
      Ls =
        (K.stride ? lerp(K.stride[0], K.stride[1], sat(v / (K.vmax || 7))) : lerp(1.1, 2.9, sat(v / 7))) *
        (1 - 0.34 * sat(Math.abs(lvx) / Math.max(this.speed, 0.5)) - 0.22 * sat(lvz / Math.max(this.speed, 0.5)));
    /* sideways and backwards the steps are short and quick */ /* a foot stands on the floor only as long as his leg reaches it (the hips may come down a little): the rest of the stride he flies */ const hip =
        this.bind[this.id.hips * 3 + 1] + this.off[this.id.legR * 3 + 1] + p[CH.hy] - this.footH - 0.1 * this.size,
      Lr = (this.leg[0] + this.leg[1]) * 0.985,
      stanceF = Math.min(lerp(0.62, 0.36, sat(v / 6)), (1.92 * Math.sqrt(Math.max(0.03, Lr * Lr - hip * hip))) / Ls);
    this.stanceF = stanceF;
    const R = this.react,
      moving = v > 0.55 && !p[CH.lock] && !R.thrown;
    if (moving && !this.moving && !this.first) {
      /* he sets off with the foot that stands behind him, not with whichever the clock says */ const d = (f) =>
          (f.x - rx) * this.vx + (f.z - rz) * this.vz,
        i = d(F[0]) <= d(F[1]) ? 0 : 1;
      this.phi = (i ? 0.5 : 0) + (1 - stanceF) * 0.18;
    }
    this.moving = moving;
    if (dt > 0 && moving && !(ent.freeze > 0)) this.phi = (this.phi + (v * dt) / Ls) % 1;
    const high = this.bind[this.id.hips * 3 + 1] + this.off[this.id.legR * 3 + 1] + p[CH.hy] - 0.34 * (this.leg[0] + this.leg[1]);
    for (const f of F) {
      const sd = f.i ? -1 : 1,
        fw = (f.i ? p[CH.gw] : p[CH.fw]) * DEG,
        ox = sd * st + (f.i ? p[CH.gx] : p[CH.fx]),
        oz = -(f.i ? p[CH.gz] : p[CH.fz]),
        lift = (f.i ? p[CH.gy] : p[CH.fy]) + (ent.stand ? (f.i ? ent.stand.l : ent.stand.r) / S : 0) + R.up * 0.9,
        aw = R.away(f.i);
      const hx = wx(ox, oz) + R.sx * aw,
        hz = wz(ox, oz) + R.sz * aw;
      if (this.first) {
        f.x = hx;
        f.z = hz;
        f.y = 0;
        f.sw = -1;
      }
      if (air) {
        const k = 1 - Math.exp(-22 * dt);
        f.x += (hx - f.x) * (this.first ? 1 : Math.max(k, 0.5));
        f.z += (hz - f.z) * Math.max(k, 0.5);
        f.y = damp(f.y, lift, 25, dt);
        f.sw = -1;
        f.pitch = damp(f.pitch, 0.5, 12, dt);
      } else if (moving) {
        const ph = (this.phi + (f.i ? 0.5 : 0)) % 1,
          swing = 1 - stanceF;
        if (ph < swing) {
          // in the air: towards where the hip will be when it lands
          const t = ph / swing;
          if (f.sw !== 1) {
            f.sw = 1;
            f.x0 = f.x;
            f.z0 = f.z;
            f.y0 = f.y;
            f.t0 = t;
          }
          const left = ((1 - t) * swing * Ls) / Math.max(v, 0.6),
            ahead = (stanceF * Ls * 0.5) / Math.max(v, 0.01);
          const tx = hx + this.vx * (left + ahead * 0.92),
            tz = hz + this.vz * (left + ahead * 0.92);
          const u = sat((t - f.t0) / Math.max(0.05, 1 - f.t0)),
            e = u * u * (3 - 2 * u);
          f.x = lerp(f.x0, tx, e);
          f.z = lerp(f.z0, tz, e);
          const up = (K.lift ?? 1) * this.size * lerp(0.1, 0.24, sat(v / 6));
          f.y = Math.sin(Math.PI * Math.min(1, u * 1.06)) * up + lerp(f.y0, lift, e);
          f.pitch = lerp(0.95, -0.35, sat(u * 1.25)) * sat(v / 3);
          f.yaw = yaw2(f.yaw, this.ry + fw, 0.35);
        } else {
          if (f.sw === 1) f.sw = -1;
          f.y = lift;
          const u = (ph - swing) / stanceF;
          f.pitch = u > 0.62 ? (u - 0.62) * 1.9 * sat(v / 3) : lerp(f.pitch, 0, 0.5);
        }
      } else {
        // standing: a foot that is too far from its place makes a quick step
        const ex = hx - f.x,
          ez = hz - f.z,
          e = Math.hypot(ex, ez) / S,
          other = F[1 - f.i];
        const yawE = Math.abs(wrap(this.ry + fw - f.yaw));
        const lim = R.thrown ? 0.2 : act ? 0.05 : 0.1;
        if (f.sw < 0 || f.sw === 1) {
          f.sw = -1;
          if ((e > lim || yawE > 0.5) && (other.sw < 0 || other.sw > 0.45 || e > 0.45)) {
            f.sw = 0;
            f.x0 = f.x;
            f.z0 = f.z;
            f.y0 = f.y;
            f.dur = (act ? clamp(0.05 + 0.1 * e, 0.06, 0.16) : clamp(0.13 + 0.12 * e, 0.14, 0.24)) * (K.stepDur || 1);
            f.big = Math.min(1, e * 2.5);
            f.hop = 0;
          }
        }
        if (f.sw >= 0 && f.sw < 1) {
          f.sw = Math.min(1, f.sw + dt / f.dur);
          const u = f.sw,
            k = u * u * (3 - 2 * u);
          f.x = lerp(f.x0, hx, k);
          f.z = lerp(f.z0, hz, k);
          f.y = Math.sin(Math.PI * u) * (0.05 + 0.09 * f.big + (f.hop || 0)) + lerp(f.y0, lift, k);
          f.pitch = Math.sin(Math.PI * u) * (f.hop > 0.15 ? -0.5 : 0.4);
          f.yaw = yaw2(f.yaw, this.ry + fw, 0.4);
          if (f.sw >= 1) f.sw = -1;
        } else {
          f.y = damp(f.y, lift, 30, dt);
          f.pitch = damp(f.pitch, lift > 0.03 ? 0.5 : 0, 20, dt);
        }
      }
      // into his own frame; a leg is only so long: what is dragged too far comes along
      let dx = (f.x - rx) / S,
        dz = (f.z - rz) / S;
      let lx = cy * dx - sy * dz,
        lz = sy * dx + cy * dz;
      const mx = lx - ox * 0.5,
        mz = lz - oz * 0.3,
        d = Math.hypot(mx, mz),
        lim = (this.leg[0] + this.leg[1]) * (K.reach ?? 0.86);
      if (d > lim) {
        const k = lim / d;
        lx = ox * 0.5 + mx * k;
        lz = oz * 0.3 + mz * k;
        f.x = wx(lx, lz);
        f.z = wz(lx, lz);
      }
      const th = f.pitch,
        H = this.footH,
        piv = this.piv,
        b = this.hock + piv,
        ct = Math.cos(th),
        st2 = Math.sin(th),
        back = th >= 0 ? b * ct - H * st2 - piv : this.hock * ct - H * st2,
        up = th >= 0 ? H * ct + b * st2 : H * ct,
        fa = f.yaw - this.ry;
      f.lx = lx + Math.sin(fa) * back;
      f.lz = lz + Math.cos(fa) * back;
      f.ly = f.y + up;
      if (!air) f.ly = Math.min(f.ly, Math.max(this.footH, high)); // struck down on his heels he does not lift a foot up to his hip: the knee would not know where to go
      // a foot is quick, but it does not vanish here and appear there
      if (f.px !== undefined && !this.first && dt > 0) {
        const ex = f.lx - f.px,
          ey = f.ly - f.py,
          ez = f.lz - f.pz,
          e = Math.hypot(ex, ey, ez),
          mx = this.model.size * 13 * dt;
        if (e > mx && e < this.model.size) {
          const k = mx / e;
          f.lx = f.px + ex * k;
          f.ly = f.py + ey * k;
          f.lz = f.pz + ez * k;
        }
      }
      f.px = f.lx;
      f.py = f.ly;
      f.pz = f.lz;
    }
  }
  // Running he is highest in the middle of the flight and lowest in the middle of the step; walking (a foot is always down) highest over the standing leg
  bobbing() {
    const s = this.stanceF ?? 0.36,
      w = 1 - s,
      run = sat((0.52 - s) / 0.1),
      walk = sat((s - 0.5) / 0.1) * 0.6,
      a = this.phi * 2;
    return run * Math.cos((a + 0.5 - w) * Math.PI * 2) + walk * Math.cos((a - w) * Math.PI * 2);
  }
  legsIK(on) {
    if (!on) return;
    const { P, Q, id } = this,
      [L1, L2] = this.leg;
    this.place(id.legR, id.hips);
    this.place(id.legL, id.hips);
    for (const f of this.feet) {
      const a = f.i ? id.legL : id.legR,
        b = f.i ? id.shinL : id.shinR,
        c = f.i ? id.footL : id.footR,
        sd = f.i ? -1 : 1;
      const fy = wrap(f.yaw - this.ry);
      qrot(_v, 0, Q, id.hips * 4, sd * 0.22, 0, -1);
      const yh = Math.atan2(-_v[0], -_v[2]),
        yk = yh + clamp(wrap(fy - yh), -1.6, 1.6) * 0.54;
      /* the knee looks between hip and toe: an angle, no sum (they can point away from each other) */ solve2(
        P,
        Q,
        a,
        b,
        c,
        L1,
        L2,
        f.lx,
        f.ly,
        f.lz,
        -Math.sin(yk) * 1.3 + sd * 0.1,
        0.12,
        -Math.cos(yk) * 1.3,
        -1,
        this.bend[f.i ? 3 : 2],
      );
      qypr(Q, c * 4, fy, f.pitch, 0);
    }
  }
  // how far the legs push every slat outwards: points along thigh and shin against the slat's own plane; neighbours follow like cloth
  pushed(M, fl) {
    const { P, Q, id, slats } = this,
      N = slats.length,
      h = id.hips * 3,
      need = this.need || (this.need = new Float32Array(N)),
      out = this.need2 || (this.need2 = new Float32Array(N)),
      tf = Math.tan(fl),
      rl = ((this.K.legR ?? 0.05) * this.model.size) / 1.75,
      hy = this.bind[slats[0].b * 3 + 1] - this.bind[h + 1],
      lim = M.long ? 1.08 : 1.35;
    need.fill(-9);
    qrot(_v, 0, Q, id.hips * 4, 1, 0, 0);
    qrot(_v, 3, Q, id.hips * 4, 0, 1, 0);
    qrot(_v, 6, Q, id.hips * 4, 0, 0, 1);
    for (let l = 0; l < 2; l++) {
      const a = (l ? id.legL : id.legR) * 3,
        b = (l ? id.shinL : id.shinR) * 3,
        c = (l ? id.footL : id.footR) * 3;
      for (let k = 0; k < 6; k++) {
        const lo = k > 2,
          t = k % 3 === 0 ? 0.4 : k % 3 === 1 ? 0.72 : 1,
          u = lo ? b : a,
          w = lo ? c : b,
          x = P[u] + (P[w] - P[u]) * t - P[h],
          y = P[u + 1] + (P[w + 1] - P[u + 1]) * t - P[h + 1],
          z = P[u + 2] + (P[w + 2] - P[u + 2]) * t - P[h + 2];
        const lx = x * _v[0] + y * _v[1] + z * _v[2],
          ly = x * _v[3] + y * _v[4] + z * _v[5],
          lz = x * _v[6] + y * _v[7] + z * _v[8],
          d = hy - ly;
        if (d < 0.04) continue;
        const half = ((Math.PI * (M.r + d * tf)) / N) * 1.03,
          soft = rl + (0.045 * this.model.size) / 1.75;
        for (let i = 0; i < N; i++) {
          const s = slats[i],
            L = M.lens ? M.lens[i] : M.len;
          if (d > L * 1.04) continue;
          const e = Math.abs(lx * s.cz - lz * s.sx) - half,
            r = lx * s.sx + lz * s.cz - M.r;
          if (e > soft || r < -M.r) continue;
          const g = e <= 0 ? rl : rl * Math.sqrt(1 - (e / soft) * (e / soft)) - (e / soft) * 0.03,
            an = Math.atan2(r + g, d) - fl;
          if (an > need[i]) need[i] = an;
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const m = Math.max(need[(i + 1) % N], need[(i + N - 1) % N]) * 0.55;
      out[i] = Math.min(lim, Math.max(need[i], m > 0 ? m : -9));
    }
    return out;
  }
  skirt(dt, lvx, lvz) {
    if (!this.slats.length) return;
    const { P, Q, id } = this,
      h = id.hips; // acceleration of the hips in his frame
    const py = P[h * 3 + 1];
    const M = this.model.meta.skirt,
      long = !!M.long,
      fl = M.flare * DEG,
      need = this.K.legs === false ? null : this.pushed(M, fl);
    const room = (P[h * 3 + 1] - 0.02) / M.len,
      aMin = room < 1 ? (Math.acos(clamp(room, 0.05, 1)) - fl) * (long ? 0.62 : 1) : -9;
    qrot(_v, 0, Q, h * 4, 0, 1, 0);
    const upx = _v[0],
      upz = _v[2];
    const cy = Math.cos(this.ry),
      sy = Math.sin(this.ry),
      ax = cy * this.ax.x - sy * this.az.x,
      az = sy * this.ax.x + cy * this.az.x;
    const dvy = dt > 0 ? (py - (this.py ?? py)) / dt : 0;
    this.py = py;
    const k = long ? 62 : 95,
      c = long ? 8.5 : 11,
      w = this.K.slat ?? 1;
    for (let j = 0; j < this.slats.length; j++) {
      const s = this.slats[j]; // outward angle of every slat
      qrot(_v, 3, Q, h * 4, s.sx, 0, s.cz);
      const rxn = _v[3],
        rzn = _v[5];
      let target = -(upx * rxn + upz * rzn) * 0.75 - (ax * rxn + az * rzn) * 0.012 - (lvx * rxn + lvz * rzn) * 0.035 - dvy * 0.09;
      target += Math.min(0.62, this.yr * this.yr * 0.021) * (1 + 0.16 * Math.sin(this.t * 7 + s.sx * 3 + s.cz * 2));
      target = clamp(target, -0.22, long ? 0.62 : 1.1) * w;
      for (let i = 0, n = dt > 0.011 ? 2 : 1, hs = dt / n; i < n; i++) {
        s.v += ((target - s.a) * k - s.v * c) * hs;
        s.a += s.v * hs;
      }
      if (this.seat && s.cz > -0.62) {
        s.a = -0.12;
        s.v = 0;
      } else if (aMin > s.a) {
        s.a = aMin;
        if (s.v < 0) s.v = 0;
      }
      if (need && need[j] > s.a && !(this.seat && s.cz > -0.62)) {
        s.a = need[j];
        if (s.v < 0) s.v = 0;
      }
      s.a = clamp(s.a, -0.25, 1.45); // hinge axis = tangent
      qaxis(_q, 4, -s.cz * -1, 0, -s.sx, -s.a);
      qmul(Q, s.b * 4, Q, h * 4, _q, 4);
      this.place(s.b, h);
    }
  }

  // a tail of stiff links, each lags behind the one before
  tailStep(dt, lvx, lvz) {
    const T =
      this.tl ||
      (this.tl = Array.from({ length: this.model.meta.tail }, (_, i) => ({
        b: this.id['tail' + i],
        p: i ? this.id['tail' + (i - 1)] : this.id.hips,
        a: 0,
        va: 0,
        s: 0,
        vs: 0,
      })));
    const cy = Math.cos(this.ry),
      sy = Math.sin(this.ry),
      ax = cy * this.ax.x - sy * this.az.x,
      az = sy * this.ax.x + cy * this.az.x;
    let yr = dt > 0 ? wrap(this.ry - (this.ryL ?? this.ry)) / dt : 0;
    this.ryL = this.ry;
    yr = clamp(yr, -9, 9);
    T.forEach((t, i) => {
      const back =
          (i ? 0.1 : 0.42) +
          clamp(-lvz * 0.055, -0.1, 0.5) * (i ? 0.45 : 1) +
          clamp(-az * 0.006, -0.3, 0.3) +
          Math.sin(this.t * 1.7 - i * 0.8) * 0.05,
        side = clamp(-lvx * 0.05 - ax * 0.005 - yr * 0.07, -0.6, 0.6) * (i ? 0.6 : 1) + Math.sin(this.t * 2.3 - i * 0.9) * 0.09,
        k = 150 - i * 25,
        c = 13;
      for (let n = 0; n < 2; n++) {
        const h = dt / 2;
        t.va += ((back - t.a) * k - t.va * c) * h;
        t.a += t.va * h;
        t.vs += ((side - t.s) * k - t.vs * c) * h;
        t.s += t.vs * h;
      }
      qaxis(_q, 0, -1, 0, 0, t.a);
      qaxis(_q, 4, 0, 0, 1, t.s);
      qmul(_q, 8, _q, 4, _q, 0);
      if (i) qmul(this.Q, t.b * 4, this.Q, t.p * 4, _q, 8);
      else qmul(this.Q, t.b * 4, this.Q, t.p * 4, _q, 8);
      this.place(t.b, t.p);
    });
  }

  // things that hang: censer, tassels, keys
  pendStep(dt, lvx, lvz) {
    const N =
      this.pn ||
      (this.pn = this.model.meta.pend.map(([n, w, out = 0.2]) => {
        const b = this.id[n],
          p = this.parent[b],
          x = this.off[b * 3],
          z = this.off[b * 3 + 2],
          l = Math.hypot(x, z) || 1;
        return { b, p, w, ox: (x / l) * out, oz: (z / l) * out, x: 0, z: 0, vx: 0, vz: 0 };
      }));
    const cy = Math.cos(this.ry),
      sy = Math.sin(this.ry),
      ax = cy * this.ax.x - sy * this.az.x,
      az = sy * this.ax.x + cy * this.az.x;
    for (const n of N) {
      const tx = n.ox - ax * 0.022 * n.w - lvx * 0.05,
        tz = n.oz - az * 0.022 * n.w - lvz * 0.05;
      for (let i = 0; i < 2; i++) {
        const h = dt / 2;
        n.vx += ((tx - n.x) * 46 - n.vx * 2.6) * h;
        n.x += n.vx * h;
        n.vz += ((tz - n.z) * 46 - n.vz * 2.6) * h;
        n.z += n.vz * h;
      }
      n.x = clamp(n.x, -1.6, 1.6);
      n.z = clamp(n.z, -1.6, 1.6);
      const l = Math.hypot(n.x, n.z) || 1e-5;
      this.place(n.b, n.p);
      qaxis(this.Q, n.b * 4, -n.z / l, 0, n.x / l, Math.atan(l));
    }
  }

  // real flames he carries (beacons, a lantern): model.meta.fires = [[bone, x, y, z, size, big, front]] (front: that much nearer to the camera, for a light inside a lantern). They go out when the bone breaks off or he falls
  burn(dt) {
    const o = this.root.position,
      g = this.root.parent?.position,
      c = Math.cos(this.ry),
      s = Math.sin(this.ry),
      S = this.scale,
      on = this.root.visible && !this.dead && this.bornT === undefined,
      E = SEE.value;
    for (const f of this.fires) {
      if (!f.h) continue;
      f.w = damp(f.w, on && !this.lost[f.b] ? 1 : 0, on ? 3 : 7, dt);
      const hk = f.w * (1 - sat((this.hoodK || 0) * 1.5 - 0.35)) * (1 + (this.flare || 0));
      f.h.k = hk < 0.02 ? 0 : hk;
      const b = f.b * 3;
      qrot(_v, 0, this.Q, f.b * 4, f.p[0], f.p[1], f.p[2], this.P[b], this.P[b + 1], this.P[b + 2]);
      const x = _v[0] * S,
        z = _v[2] * S;
      f.x = o.x + c * x + s * z;
      f.y = o.y + _v[1] * S;
      f.z = o.z - s * x + c * z;
      f.h.x = f.x + (g?.x || 0);
      f.h.y = f.y + (g?.y || 0);
      f.h.z = f.z + (g?.z || 0);
      if (f.front) {
        const C = this.G.view.camera.position,
          dx = C.x - f.h.x,
          dy = C.y - f.h.y,
          dz = C.z - f.h.z,
          l = f.front / (Math.hypot(dx, dy, dz) || 1);
        f.h.x += dx * l;
        f.h.y += dy * l;
        f.h.z += dz * l;
      }
      if (E.z > 0 || f.cut !== 1) {
        f.cut = E.z > 0 ? this.beside(f) : 1;
        f.h.size = f.s0 * f.cut;
        f.halo = f.h0 * f.cut;
      }
    }
  }

  // He is cut open around you when he stands between you and the camera (see()), but the torch on his shoulder burnt on, exactly on top of you. While it lies in the opening its flame draws in; its light stays. 0 = over you .. 1 = beside the opening
  beside(f) {
    const V = this.G.view,
      e = V.camera.matrixWorldInverse.elements,
      p = V.camera.projectionMatrix.elements,
      W = V.U.gRes.value,
      E = SEE.value,
      { x, z } = f.h,
      y = f.h.y + 0.7 * f.s0,
      d = -(e[2] * x + e[6] * y + e[10] * z + e[14]);
    if (d > E.w || d < 0.1) return 1;
    const k = sat(
      (Math.hypot(
        (((p[0] * (e[0] * x + e[4] * y + e[8] * z + e[12])) / d) * 0.5 + 0.5) * W.x - E.x,
        (((p[5] * (e[1] * x + e[5] * y + e[9] * z + e[13])) / d) * 0.5 + 0.5) * W.y - E.y,
      ) /
        E.z -
        0.75) /
        0.4,
    );
    return k * k * (3 - 2 * k);
  }

  // bones -> matrices of the mesh
  write() {
    const { P, Q, bind, nb, lost, part } = this,
      M = this.skel.boneMatrices,
      D = this.debris;
    for (let i = 0; i < nb; i++) {
      let p = P,
        q = Q,
        a = i * 3,
        b = i * 4;
      let sc = this.hid[i] ? 0 : this.bs ? this.bs[i] : 1;
      if (lost[i] && D) {
        p = D.P;
        q = D.Q;
        sc = D.scale[i];
      }
      const o = i * 16;
      const x = q[b],
        y = q[b + 1],
        z = q[b + 2],
        w = q[b + 3],
        x2 = x + x,
        y2 = y + y,
        z2 = z + z,
        xx = x * x2,
        xy = x * y2,
        xz = x * z2,
        yy = y * y2,
        yz = y * z2,
        zz = z * z2,
        wx = w * x2,
        wy = w * y2,
        wz = w * z2;
      const m0 = (1 - yy - zz) * sc,
        m1 = (xy + wz) * sc,
        m2 = (xz - wy) * sc,
        m4 = (xy - wz) * sc,
        m5 = (1 - xx - zz) * sc,
        m6 = (yz + wx) * sc,
        m8 = (xz + wy) * sc,
        m9 = (yz - wx) * sc,
        m10 = (1 - xx - yy) * sc,
        bx = bind[a],
        by = bind[a + 1],
        bz = bind[a + 2];
      M[o] = m0;
      M[o + 1] = m1;
      M[o + 2] = m2;
      M[o + 3] = part ? part[i] : 0;
      M[o + 4] = m4;
      M[o + 5] = m5;
      M[o + 6] = m6;
      M[o + 7] = nb;
      M[o + 8] = m8;
      M[o + 9] = m9;
      M[o + 10] = m10;
      M[o + 11] = lost[i] ? 0 : this.who[i];
      M[o + 12] = p[a] - (m0 * bx + m4 * by + m8 * bz);
      M[o + 13] = p[a + 1] - (m1 * bx + m5 * by + m9 * bz);
      M[o + 14] = p[a + 2] - (m2 * bx + m6 * by + m10 * bz);
      M[o + 15] = 1;
    }
    if (this.skel.boneTexture) this.skel.boneTexture.needsUpdate = true;
    const S = this.scale;
    for (const s of this.sock) {
      qrot(_v, 0, Q, s.b * 4, s.p[0], s.p[1], s.p[2], P[s.b * 3], P[s.b * 3 + 1], P[s.b * 3 + 2]);
      s.o.position.set(_v[0] * S, _v[1] * S, _v[2] * S);
      s.o.quaternion.set(Q[s.b * 4], Q[s.b * 4 + 1], Q[s.b * 4 + 2], Q[s.b * 4 + 3]);
    }
  }

  event(ev) {
    if (!ev) return;
    const t = ev.t;
    if (t === 'armorBreak') this.breakPiece(ev.dx ?? 0, ev.dz ?? 0, ev.power ?? 2);
    else if (t === 'hit') this.blow = ev;
    else if (t === 'stab') {
      this.hand6?.poke();
      this.sting = 1;
    } else if (t === 'death' && ev.topple) this.startTopple();
    else if (t === 'death') this.die(ev);
    else if (t === 'shell') this.open(ev.dx ?? 0, ev.dz ?? 0);
    else if (t === 'land') this.sq.kick(-1.2);
    else if (t === 'sealBurn') burnt(this);
    else if (t === 'turn') this.heat = 2.2;
    else if (t === 'loose') this.pennant?.fly(ev.at, ev.time);
    else if (t === 'scarfHome') this.homeT = 1.8;
    else if (t === 'peak') {
      if (this.role === 'hero') {
        const o = this.root.parent?.position || this.root.position,
          F = this.G.fx;
        F?.dust(o.x + ev.x, ev.y + 0.1, o.z + ev.z, { n: 14, r: 1.0, a: 0.26 });
        F?.sparks(o.x + ev.x, ev.y + 0.1, o.z + ev.z, { n: 30, power: 2.4, up: 0.9 });
        F?.embers(o.x + ev.x, ev.y + 0.2, o.z + ev.z, { n: 22, r: 1.6, up: 2.2 });
      } else this.heat = 2.6;
    } else if (t === 'triumph') {
      this.told = moveText({ form: this.kind, ...ev }, ev.how);
      this.beat = ev.foe;
    } else if (t === 'promote') {
      this.promoT = 0;
      this.tone(1);
    } else if (t === 'born') {
      this.bornT = 0;
      this.tone(1);
      this.dissolve(1);
    }
  }
  // mate: he falls the way a king is laid down, stiff, in one piece. The sword goes first, the crown rolls away
  startTopple() {
    if (this.topT !== undefined) return;
    this.topT = 0;
    const r = this.root.position,
      wx = r.x > 0 ? -1 : 1,
      cy = Math.cos(this.ry),
      sy = Math.sin(this.ry);
    this.topD = [cy * wx, sy * wx];
    this.topHit = false;
  }
  toppleStep(dt) {
    const t0 = this.topT,
      t = (this.topT += dt),
      { P, Q, id, lost } = this,
      [dx, dz] = this.topD;
    this.eyes = t < 0.5 ? (hash(Math.floor(t * 24)) > 0.35 ? 1 : 0.15) : Math.max(0, 1 - (t - 0.5) * 1.6);
    if (t0 < 0.16 && t >= 0.16 && !lost[id.wp]) {
      const D = this.ensureDebris(),
        a = id.wp * 3;
      D.free(id.wp, dx, dz, 0);
      D.V[a] = -dx * 0.5;
      D.V[a + 1] = 0.5;
      D.V[a + 2] = -dz * 0.5 - 0.35;
      D.W[a] = -0.9;
      D.W[a + 1] = 0.5;
      D.W[a + 2] = dx * 1.4;
      D.life[id.wp] = 60;
      lost[id.wp] = 1;
    }
    const T0 = 0.42,
      T1 = 2.05,
      END = 1.42,
      u = clamp((t - T0) / (T1 - T0), 0, 1);
    let th = END * Math.pow(u, 2.9) - (t < T0 ? 0.025 * Math.sin((Math.PI * t) / T0) : 0);
    if (t > T1) {
      const k = t - T1;
      th = END - 0.085 * Math.abs(Math.sin(k * 7.5)) * Math.exp(-k * 4.2);
    }
    this.topRest = END - th;
    qaxis(_q, 0, dz, 0, -dx, th);
    const px = dx * 0.4,
      pz = dz * 0.4;
    for (let i = 1; i < this.nb; i++) {
      if (lost[i]) continue;
      const a = i * 3;
      qrot(P, a, _q, 0, P[a] - px, P[a + 1], P[a + 2] - pz, px, 0, pz);
      qmul(Q, i * 4, _q, 0, Q, i * 4);
    }
    if (!this.topHit && t >= T1) {
      this.topHit = true;
      if (id.crown !== undefined) {
        const D = this.ensureDebris();
        D.free(id.crown, dx, dz, 1.4);
        D.life[id.crown] = 60;
        lost[id.crown] = 1;
        for (let i = 0; i < 4; i++) {
          const g = id['gem' + i];
          if (g !== undefined && !lost[g]) {
            D.free(g, dx, dz, 1.2 + i * 0.3);
            D.life[g] = 60;
            lost[g] = 1;
          }
        }
      }
      const c = Math.cos(this.ry),
        s = Math.sin(this.ry),
        L = this.height * 0.55,
        wx = c * dx + s * dz,
        wz = -s * dx + c * dz;
      this.G.bus?.emit?.('actor', {
        t: 'kingDown',
        x: this.root.position.x + wx * L,
        z: this.root.position.z + wz * L,
        dx: wx,
        dz: wz,
        len: this.height,
        actor: this,
      });
    }
  }
  // colour of the light he is made of when he changes: ember for them, gold for us; 0 = the white of a hit again
  tone(k) {
    const f = this.u.uFlash.value;
    if (!k) f.set(1, 0.9, 0.7, 0);
    else if (this.side === 'b') f.set(1, 0.2, 0.035, 0);
    else f.set(1, 0.62, 0.18, 0);
  }
  ensureDebris() {
    return (this.debris ||= new Debris(this));
  }
  breakPiece(dx, dz, power) {
    const list = this.model.meta.shell || [];
    const n = list[this.shell++];
    if (!n) return;
    const D = this.ensureDebris();
    this.model.bones.forEach((b, i) => {
      if (
        !this.lost[i] &&
        (b.name === n || (n.length < 4 && b.name.startsWith(n) && /\d$/.test(b.name) && +b.name.slice(n.length) % 2 === (this.shell & 1)))
      ) {
        D.free(i, dx, dz, power);
        this.lost[i] = 1;
      }
    });
  }
  // he dies by the blow that hit him last (fall.js): a body first, pieces only where it lands
  die(ev) {
    if (this.dead) return;
    const b = ev.dx || ev.dz ? this.blow : null;
    this.ry = this.root.rotation.y;
    try {
      this.fallen = new Fall(this, {
        dx: ev.dx || 0,
        dz: ev.dz || 0,
        power: Math.max(ev.power || 2, b?.lethal ? b.power : 0),
        kind: b?.kind,
        move: b?.move,
        wall: b?.wall,
        side: b?.src?.mv?.side,
        whole: this.role === 'hero',
        cols: (this.G.flow?.ft || this.G.photoFight)?.sim?.cols,
      });
    } catch (e) {
      console.warn('fall:', e.message);
      return this.shatter(ev.dx || 0, ev.dz || 0, ev.power || 3);
    }
    this.dead = this.limp = true;
    this.flashT = 1;
    this.heat = 0.7;
    this.tone(0);
  }
  falling(F, dt, rdt) {
    const f = F.tick(dt, rdt),
      r = this.root,
      S = this.scale,
      e = this.u.uEmber.value,
      j = F.rt < 0.11 ? 0.035 * S : 0;
    r.position.set(F.x0, F.y0, F.z0);
    r.rotation.y = this.ry = F.ry;
    F.step(f);
    this.mesh.position.set(j * (hash(F.rt * 97) - 0.5) * 2, 0, j * (hash(F.rt * 61 + 7) - 0.5) * 2);
    this.flashStep(rdt);
    const hot = !F.done && !F.go[0];
    if (hot && !F.whole) this.heat = Math.max(this.heat, 0.22);
    {
      const k = (this.lit = damp(this.lit ?? 1, hot ? 1 : 0, hot ? 30 : 2.2, rdt)),
        R = this.u.uRim.value;
      if (!this.rim0) {
        this.rim0 = R.clone();
        this.fill0 = this.u.uFill.value;
      }
      if (this.side === 'b') {
        R.set(1, 0.62, 0.3, 1.5);
        R.lerp(this.rim0, 1 - k);
        this.u.uFill.value = this.fill0 + 1.5 * k;
      }
    } // the fire of the blow lights him, or nobody would see black wood in a dark room
    e.x = F.t > 0.7 ? 0 : (hash(Math.floor(F.rt * 22)) > 0.4 ? 2.6 : 0.3) * (1 - F.t / 0.7);
    if (hot && f > 0 && (this.trail = (this.trail || 0) + f) > 0.035 && this.root.visible) {
      this.trail = 0;
      const w = F.world(3),
        g = r.parent?.position;
      this.G.fx?.embers?.(w[0] + (g?.x || 0), w[1], w[2] + (g?.z || 0), { n: 3, r: 0.18 * S, up: 0.5, life: 0.9 });
    }
    return f;
  }
  /** where his body is now, in metres of the room: {x, y, z, ux, uz} (u = where his head points). The camera, the light of the blindfold and the scene after a defeat go with it */
  lies() {
    const F = this.fallen,
      o = (this._lies ||= { x: 0, y: 0, z: 0, ux: 0, uz: 0 }),
      p = this.root.position;
    if (!F) {
      o.x = p.x;
      o.y = p.y;
      o.z = p.z;
      o.ux = o.uz = 0;
      return o;
    }
    const w = F.world(4),
      bx = w[0],
      by = w[1],
      bz = w[2],
      n = F.world(0),
      dx = n[0] - bx,
      dz = n[2] - bz,
      l = Math.hypot(dx, dz) || 1;
    o.x = bx + dx * 0.5;
    o.y = by;
    o.z = bz + dz * 0.5;
    o.ux = dx / l;
    o.uz = dz / l;
    return o;
  }
  loosen(vx, vz) {
    this.limp = false;
    const c = Math.cos(this.ry),
      s = Math.sin(this.ry),
      l = Math.hypot(vx, vz) || 1;
    this.cape?.release((c * vx + s * vz) / l, (-s * vx + c * vz) / l);
    this.eyes = 0;
    this.u.uEmber.value.x = 0;
    this.heat = Math.max(this.heat || 0, 1.3);
  }
  // he strikes the floor (n = up) or a wall and breaks: at = metres of the room, v = how fast
  crash(at, nx, ny, nz, v, F) {
    if (F.mute || !this.root.visible) return;
    const g = this.root.parent?.position,
      x = at[0] + (g?.x || 0),
      y = Math.max(0.1, at[1]),
      z = at[2] + (g?.z || 0),
      S = this.scale,
      p = clamp(v / 2.6, 1, 4) * (F.whole ? 0.5 : 1),
      X = this.G.fx,
      wood = this.side === 'b' ? 'ebony' : 'boxwood';
    X?.debris?.(wood, x, y, z, {
      n: Math.round((8 + 9 * p) * Math.min(1.6, S)),
      dx: nx,
      dz: nz,
      power: 1.8 + p * 0.45,
      up: 1.1,
      size: 1.1 * Math.sqrt(S),
      spread: 0.35 * S + 0.1,
    });
    if (!F.whole) X?.debris?.('brass', x, y, z, { n: Math.round(3 + 2.4 * p), dx: nx, dz: nz, power: 2.2 + 0.3 * p, spread: 0.3 });
    if (ny > 0.5) X?.dustRing?.(x, z, (1.0 + 0.35 * p) * S, { n: Math.round(9 + 4 * p), a: 0.26 + 0.03 * p });
    else X?.dust?.(x, y, z, { n: Math.round(6 + 3 * p), r: 1.0 * S, dx: nx, dz: nz, a: 0.34 });
    if (!F.whole) {
      X?.sparks?.(x, y + 0.1, z, { n: Math.round(8 + 6 * p), dx: nx, dz: nz, power: 2 + 0.4 * p, up: 0.8 });
      X?.embers?.(x, y + 0.2, z, { n: Math.round(8 + 5 * p), r: 0.6 * S, up: 1.6, life: 1.8 });
    }
    this.G.cam?.shake?.(0.1 + 0.07 * p);
    this.G.bus?.emit?.('actor', {
      t: 'crash',
      x: at[0],
      y,
      z: at[2],
      nx,
      ny,
      nz,
      power: p,
      kind: this.kind,
      side: this.side,
      whole: F.whole,
      style: F.style,
      actor: this,
    });
  }
  shatter(dx, dz, power = 3) {
    if (this.dead) return;
    const D = this.ensureDebris();
    this.dead = true;
    for (let i = 0; i < this.nb; i++)
      if (!this.lost[i]) {
        D.free(i, dx, dz, power, true);
        this.lost[i] = 1;
      }
    this.u.uEmber.value.x = 0.0;
    this.heat = 1.3;
    this.cape?.release(dx, dz);
  } // what he took from you stays tied to his weapon until it flies home ('loose')
  // a borrowed body breaks open, from the head down (as it once closed from the feet up, become.js): the pieces jump away from the one inside, glowing, and he stands there among them
  open(dx, dz) {
    if (this.dead) return;
    const D = this.ensureDebris(),
      P = this.P,
      c = Math.cos(this.ry),
      s = Math.sin(this.ry),
      px = (c * dx - s * dz) * 2.4,
      pz = (s * dx + c * dz) * 2.4,
      R = Math.random;
    const old = this.part;
    this.dead = true;
    this.part = new Float32Array(this.nb);
    this.cool = true;
    D.drag = 4.4;
    this.model.bones.forEach((b, i) => {
      if (this.lost[i]) return;
      D.free(i, 0, 0, 1, true);
      this.lost[i] = 1;
      const a = i * 3,
        x = P[a] - P[0],
        z = P[a + 2] - P[2],
        l = Math.hypot(x, z),
        g = l > 0.06 ? Math.atan2(x, z) + (R() - 0.5) * 0.7 : R() * 6.283,
        v = 8.5 + 4 * R(),
        y = P[a + 1] / this.model.size;
      D.V[a] = Math.sin(g) * v + px;
      D.V[a + 1] = 0.6 + 3.4 * y + 1.6 * R();
      D.V[a + 2] = Math.cos(g) * v + pz;
      D.wait[i] = 0.075 * (1 - y);
      this.part[i] = old?.[i] < 0 ? old[i] : 1.7;
    });
    this.u.uEmber.value.x = 0;
    if (!this.cape?.light) this.cape?.release(dx, dz); // (the scarf goes on with the one inside: heir)
  }
  /** the one who stands here now was `o` a moment ago: he wears the same scarf, and it does not even notice */
  heir(o) {
    if (!this.cape?.light || !o?.cape?.light) return;
    this.cape.take(o.cape);
    o.cape.off = true;
  }
  /** where the knot of the stolen scarf is, in metres of the room; null = he has none */
  scarfAt(o = [0, 0, 0]) {
    const c = this.pennant;
    if (!c?.init) return null;
    for (let i = 0; i < 3; i++) o[i] = (c.p[i] + c.p[i + 3]) / 2;
    return o;
  }
  /** what lies there when he is dead: plain numbers for G.actors.createRemains (remains.js); null while he lives */
  remains() {
    return remainsOf(this);
  }
  // the giant opens where he hides the hero. r 0 = closed
  see(x, y, r, depth) {
    SEE.value.set(x, y, r, depth);
  }
  dissolve(k) {
    this.u.uFx.value.x = k;
    this.cape?.setDissolve(k);
    this.pennant?.setDissolve(k);
    this.mesh.castShadow = k < 0.6;
  }
  // struck: for one picture he is a pale shape without colours, then himself again, darker than before, for a quarter of a second
  flashStep(rdt) {
    const t = this.flashT;
    if (t <= 0 && !this.u.uFlash.value.w) return;
    this.flashT = Math.max(0, t - rdt * 3.6);
    const age = (1 - t) / 3.6,
      big = this.height > 5,
      f = this.G.settings?.get?.('flashes') ?? 1;
    this.u.uFlash.value.w =
      t <= 0
        ? 0
        : age < 0.012 && f > 0.1
          ? (big ? 0.2 : this.dead ? 0.92 : ([0.3, 0.38, 0.55, 0.92, 0.92][this.react.pow] ?? 0.55)) * f
          : /* a pale shape only for a great blow: with four light ones a second one wants to see HOW he takes them */ -0.42 *
            t *
            (big ? 0.3 : 1);
  } // without bright flashes: only darker
  flash(c, k = 1) {
    if (c !== undefined && c !== null) this.u.uFlash.value.fromArray ? this.setFlash(c) : 0;
    this.flashT = k;
  }
  setFlash(c) {
    const q = new THREE.Color(c);
    this.u.uFlash.value.set(q.r, q.g, q.b, 0);
  }
  dispose() {
    this.onDispose?.(this);
    this.hand5?.dispose();
    this.hand6?.dispose();
    for (const f of this.fires) f.h?.remove();
    if (this.kind === 'k') SEE.value.z = 0;
    this.spikes?.dispose();
    this.root.removeFromParent();
    this.note?.dispose();
    this.outline?.dispose();
    if (this.rim) this.moon.remove(this.rim);
    this.mat.dispose();
    forget(this.mesh);
    this.skel.dispose();
    this.cape?.dispose();
    this.pennant?.dispose();
  }
}
const ANG = ['ra', 'rw', 'rp', 'la', 'lw', 'lp', 'hw', 'tw', 'dw'].map((k) => CH[k]);
const wrapDeg = (a) => {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
};
function yaw2(a, b, k) {
  return a + wrap(b - a) * k;
}
