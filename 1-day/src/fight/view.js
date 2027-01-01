// The pictures of a fight: makes the actors, turns every event of the simulation into effects, camera, controller rumble.
// The simulation knows nothing of this file.
import * as THREE from 'three';
import { fx as fX, fz as fZ, lerp, wrap, DT } from './sim/util.js';
import { bindFX } from './fxmap.js';
import { SHOW } from './blind.js';
import { Become } from '../actors/become.js';

const V = new THREE.Vector3();
/** a long wall as a row of round things: the photographer (fx/photo.js) only knows round ones */
const beads = (c) => {
  const w = c.hw || 0,
    d = c.hd || 0;
  if (!w && !d) return [c];
  const L = Math.max(w, d),
    t = Math.max(0.3, Math.min(w, d)),
    n = Math.max(1, Math.round((L - t) / t)),
    out = [];
  for (let i = -n; i <= n; i++)
    out.push({ x: c.x + (w >= d ? ((L - t) * i) / n : 0), z: c.z + (w >= d ? 0 : ((L - t) * i) / n), r: t + 0.2 });
  return out;
};
export class FightView {
  constructor(G, sim, o, cam) {
    this.G = G;
    this.S = sim;
    this.o = o;
    this.cam = cam;
    this.root = new THREE.Group();
    this.root.name = 'fight';
    const at = o.origin || { x: 0, z: 0 };
    this.root.position.set(at.x, 0, at.z);
    G.view.scene.add(this.root);
    this.actors = new Map();
    this.teles = new Map();
    this.projs = new Map();
    this.rings = new Map();
    this.zones = new Map();
    this.husks = [];
    this.fx = bindFX(G, this.root, o);
    this.hidden = true;
    sim.on((e) => {
      try {
        this.event(e);
      } catch (x) {
        console.error('[fight view]', e.t, x);
      }
    });
    for (const e of sim.ents) this.actor(e);
    this.show(false);
  }
  actor(e) {
    let a = null;
    try {
      a =
        this.G.actors?.createFighter?.(e.kind, e.side, {
          role: e.role,
          ent: e,
          level: this.S.level,
          scale: e.big || undefined,
          trophy: !!e.nemesis,
        }) || null;
    } catch (x) {
      console.error('actor', e.kind, x);
    }
    a ||= {
      root: new THREE.Group(),
      sockets: {},
      update() {},
      event() {},
      dispose() {
        this.root.removeFromParent();
      },
    };
    a.kind = e.kind;
    this.root.add(a.root);
    this.actors.set(e.id, a);
    return a;
  }
  show(on) {
    this.hidden = !on;
    for (const a of this.actors.values()) a.root.visible = on;
  }
  of(e) {
    return e && this.actors.get(e.id);
  }
  // A fault in one body, one bolt, one mark must never stop a fight: it is written down once, and everybody else goes on
  fault(what, err) {
    const k = what + ' ' + err?.message,
      F = (this.faults ||= new Set());
    if (!F.has(k)) {
      F.add(k);
      console.error('fight view, ' + what + ':', err);
    }
  }
  each(list, what, dt) {
    for (const h of list.values())
      try {
        h.update(dt);
      } catch (err) {
        this.fault(what, err);
      }
  }
  body(e, dt, rdt) {
    try {
      this.draw(e, dt, rdt);
    } catch (err) {
      this.fault('body ' + e.kind, err);
    }
  }
  update(dt, rdt) {
    const S = this.S,
      O = S.boss?.e.offer,
      K = O ? S.boss.e : null;
    if (K) {
      this.body(K, dt, rdt);
      this.ride(O, rdt);
    } // he who holds you in his hand comes first
    const G = S.boss?.e.grab ? S.boss.e : null;
    if (G) {
      this.body(G, dt, rdt);
      this.hang(G, rdt);
    } else if (this.hung) this.hang(null, rdt);
    for (const e of S.ents) if (e !== K && e !== G) this.body(e, dt, rdt);
    if (dt > 0) for (const e of S.ents) if (e.dead) this.wreck(e);
    if (this.grey) {
      const L = this.G.view.look,
        Q = this.grey;
      if (!Q.back) L.desat += (1 - L.desat) * (1 - Math.exp(-rdt * 20));
      else {
        Q.r += rdt * (2.2 + Q.r * 5);
        V.set(Q.back.x, Q.back.y, Q.back.z).project(this.G.view.camera);
        L.back.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5, Q.r);
        if (Q.r > 2.4) this.colour();
      }
    } // the world loses its colour, only yours stays; it comes back as a wave from where he stands
    this.turn?.update(dt, rdt);
    if (this.lathe) this.spin(rdt);
    for (let i = this.husks.length - 1; i >= 0; i--) {
      const h = this.husks[i];
      h.update(dt, null, rdt);
      if (h.gone) {
        h.dispose();
        this.husks.splice(i, 1);
      }
    } // the shell he stepped out of stays where it broke
    this.each(this.teles, 'mark', dt);
    this.each(this.projs, 'bolt', dt);
    this.each(this.rings, 'ring', dt);
    this.each(this.zones, 'zone', dt);
    if (S.boss) this.hole(rdt);
    this.fx.update?.(dt, rdt);
  }
  // flat things one steps on: the coins in the box. Only for the eye: the fight goes on on the floor. Whoever is in the air comes down on them, whoever is a giant crushes them
  // And the fire pits in the last king's floor (S3): who wades through one stands in it up to the hips, who dashes or leaps is over it. Before, one walked across the hole as if on glass
  floor(e, a, dt) {
    const L = this.o.room?.steps,
      B = this.S.boss;
    if (e.height > 5 || !(L?.length || B)) return 0;
    let h = 0;
    if (L) for (const s of L) if (Math.hypot(e.rx - s.x, e.rz - s.z) < s.r + 0.12) h = Math.max(h, s.h);
    if (B && !a.dead && e.ry < 0.5 && e.action !== 'dash') {
      const i = B.tileAt(e.rx, e.rz);
      if (B.tiles[i] >= 3 && Math.max(Math.abs(e.rx + 9 - 6 * (i & 3)), Math.abs(e.rz + 9 - 6 * (i >> 2))) < 2.6) h = -0.42 * e.height;
    }
    const k = a.lift ?? h;
    return (a.lift = k + (h - k) * Math.min(1, dt * 16));
  }
  // you stand in the open hand of a king (S3: actors/palm.js), and go where it goes
  ride(O, dt) {
    const h = this.S.hero,
      P = this.of(this.S.boss.e)?.palm;
    if (!O.agreed || !P) {
      h.ry = h.y + (h.perch || 0) * (P ? P.y / O.y : 1);
      return;
    }
    const k = (O.ride = Math.min(1, (O.ride || 0) + dt * 1.7)),
      s = k * k * (3 - 2 * k);
    h.rx = lerp(h.rx, P.x, s);
    h.rz = lerp(h.rz, P.z, s);
    h.ry = P.y;
  }
  // he has picked you up: you are where his fist is (S3: actor.palm). When he throws you or lets you go, the way begins there and ends where the fight says
  hang(K, dt) {
    const h = this.S.hero,
      H = this.hung || (this.hung = { x: 0, y: 0, z: 0, k: 0 }),
      P = K && this.of(K)?.palm;
    if (P) {
      H.k = Math.min(1, H.k + dt * 5);
      const s = H.k * H.k * (3 - 2 * H.k);
      H.x = (P.x - h.rx) * s;
      H.y = (P.y - h.ry) * s;
      H.z = (P.z - h.rz) * s;
    } else if (!K) {
      const f = this.S.boss.fly,
        k = f ? (1 - f.t / f.T) ** 2 : 0;
      if (!f) {
        this.hung = null;
        return;
      }
      h.rx += H.x * k;
      h.ry += H.y * k;
      h.rz += H.z * k;
      return;
    }
    h.rx += H.x;
    h.ry += H.y;
    h.rz += H.z;
  }
  /** where the face of a king is, in metres of the room */
  face(a, e) {
    const o = this.F || (this.F = { x: 0, y: 5, z: 0 }),
      i = a?.id?.head;
    if (i === undefined || !a.P) {
      o.x = e.rx + fX(e.ryaw);
      o.z = e.rz + fZ(e.ryaw);
      return o;
    }
    const S = a.scale,
      X = a.P[i * 3] * S,
      Z = a.P[i * 3 + 2] * S,
      c = Math.cos(a.ry),
      s = Math.sin(a.ry),
      p = a.root.position;
    o.x = p.x + c * X + s * Z;
    o.y = p.y + a.P[i * 3 + 1] * S;
    o.z = p.z - s * X + c * Z;
    return o;
  }
  // whoever walks into the wreck of a fallen one pushes it out of his way: nobody shall look for himself in the breastplate of a rook (S4 saw it, S3)
  wreck(d) {
    const a = this.actors.get(d.id),
      D = a?.dead && a.debris,
      p = a?.root.position;
    if (!D) return;
    if (this.S.over) {
      // he has won: what he writes throws off whatever lies on it (the knight's stamp, the rook's fists; the pen where it is just now)
      const n = this.of(this.S.hero)?.note,
        o = this.root.position;
      if (n?.k > 0 && n.age < 0.6) {
        const half = n.half * (n.way === 'p' ? n.k : 1);
        D.shove(n.at[0] - o.x - n.half + half, n.at[1] - o.z + 0.1, n.way === 'r' || n.way === 'n' ? 0.62 : 0.52, 0.06, half);
      }
      return;
    }
    for (const e of this.S.ents)
      if (!e.dead && !e.out && e.ry < 0.5 && Math.abs(e.rx - p.x) < 7 && Math.abs(e.rz - p.z) < 7)
        D.shove(e.rx, e.rz, e.r + 0.25, Math.min(0.45, 0.26 * e.height));
  }
  draw(e, dt, rdt) {
    const S = this.S;
    let a = this.actors.get(e.id) || this.actor(e);
    if (this.turn?.owns(e, a)) return;
    if (a.kind !== e.kind) {
      const o = a;
      this.actors.delete(e.id);
      a = this.actor(e);
      a.heir?.(o);
      if (o.dead) this.husks.push(o);
      else o.dispose();
      if (e.promoted) a.event?.({ t: 'born' });
    }
    a.root.visible = !this.hidden && !e.out;
    if (e.out && e.favour) return;
    a.root.position.set(e.rx, e.ry + this.floor(e, a, dt), e.rz);
    {
      // he turns at once, that is what the hands want; the eye sees him turn: 180 degrees are four pictures, not one
      const d = a.vyaw === undefined || a.first ? 0 : wrap(e.ryaw - a.vyaw),
        m = 44 * dt;
      a.vyaw = Math.abs(d) <= m || !d ? e.ryaw : a.vyaw + Math.sign(d) * m;
      a.root.rotation.y = a.vyaw;
    }
    // the clock of his blow between two steps, like his place: without this a body moves only in every second to fourth picture of slow motion
    const at = e.at,
      pt = e.pt,
      k = S.acc / DT,
      d = at - e.qat;
    if (d >= 0 && d < DT * 1.01 && e.qac === e.action) {
      e.at = e.qat + d * k;
      e.pt = e.qph !== e.phase ? pt * k : pt > e.qpt ? e.qpt + (pt - e.qpt) * k : pt;
    }
    a.update(e.favour && S.favour.holds ? rdt : dt, e, rdt);
    e.at = at;
    e.pt = pt;
  }
  /** the fight is over and he is a piece again: arms in, he spins like a block on the lathe, shavings fly, and what comes out of the spin is the statue (flow.js). A promise */
  harden() {
    const h = this.S.hero,
      a = this.of(h);
    if (!a?.K?.clips?.turn || this.hidden || a.dead || this.lathe) return Promise.resolve();
    if (this.turn) this.turn.act('turn');
    else {
      h.held = true;
      h.action = 'turn';
      h.phase = 'loop';
      h.at = 0;
      h.aimYaw = undefined;
    }
    const o = this.root.position;
    this.G.bus?.emit?.('actor', { t: 'lathe', kind: a.kind, x: o.x + h.rx, z: o.z + h.rz, dur: 0.32, actor: a });
    return new Promise((ok) => {
      this.lathe = { a, h, t: 0, w: 0, n: 0, ok };
    });
  }
  spin(rdt) {
    const L = this.lathe,
      { a, h } = L,
      k = Math.min(1, (L.t += rdt) / 0.32),
      X = this.root.position.x + h.rx,
      Z = this.root.position.z + h.rz,
      F = this.G.fx,
      H = a.height;
    if (!this.turn) h.at += rdt;
    L.w += 62 * k * k * rdt;
    a.root.rotation.y += L.w;
    a.root.position.y += 0.05 * k;
    (a.part ||= new Float32Array(a.nb)).fill(1.15 * k * k);
    if (F && !this.S.blind)
      for (L.n += rdt * 120 * k; L.n > 1; L.n--) {
        const y = H * (0.1 + 0.85 * Math.random()),
          g = L.w + Math.random() * 6.28;
        F.debris?.('boxwood', X + Math.sin(g) * 0.2, y, Z + Math.cos(g) * 0.2, {
          n: 1,
          dx: Math.cos(g),
          dz: -Math.sin(g),
          power: 1.5,
          up: 0.5,
          size: 0.55,
          spread: 0.1,
        });
        if (Math.random() < 0.4) F.sparks?.(X, y, Z, { n: 1, dx: Math.cos(g), dz: -Math.sin(g), power: 1.4, up: 0.4 });
      }
    if (k < 1) return;
    this.lathe = null;
    if (F && !this.S.blind) {
      F.flare?.(X, H * 0.5, Z, H * 0.55, F.C.gold, 0.14, 0.5);
      F.dustRing?.(X, Z, 0.8 * Math.sqrt(H), { n: 14, a: 0.24 });
    }
    this.G.cam?.shake?.(0.1);
    L.ok();
  }
  /** what is left of the beaten one closes about the pawn: he is `kind` now. A promise: he stands there (S3: actors/become.js). fast: () => true = somebody can't wait */
  become(kind, fast) {
    if (!this.G.actors || !this.of(this.S.hero)) return Promise.resolve();
    this.turn?.dispose();
    this.turn = new Become(this, kind, fast);
    this.cam.toBecome(this.S.hero, this.turn.N.height);
    return this.turn.over;
  }
  // the king is a tower. When he stands between you and the camera, he is cut open around you, also when you have fallen
  hole(dt) {
    const { G, S } = this,
      K = S.boss.e,
      a = this.of(K);
    if (!a?.see) return;
    const h = S.hero,
      D = this.cam.down?.t ? this.cam.down : null,
      C = G.view.camera,
      px = this.root.position.x + (D ? D.x : h.rx),
      pz = this.root.position.z + (D ? D.z : h.rz),
      kx = this.root.position.x + K.rx,
      kz = this.root.position.z + K.rz;
    const vx = px - C.position.x,
      vz = pz - C.position.z,
      t = ((kx - C.position.x) * vx + (kz - C.position.z) * vz) / (vx * vx + vz * vz || 1);
    const off = Math.hypot(C.position.x + vx * t - kx, C.position.z + vz * t - kz),
      y = C.position.y + (1 - C.position.y) * t,
      on = !S.blind && !K.dead && (!h.dead || D) && t > 0.05 && t < 1.09 && off < 3.6 && y < K.height + 1 ? 1 : 0;
    this.holeK = (this.holeK || 0) + (on - (this.holeK || 0)) * (1 - Math.exp(-dt * (on ? 9 : 5)));
    if (this.holeK < 0.02) {
      if (this.holed) {
        this.holed = false;
        a.see(0, 0, 0, 0);
      }
      return;
    }
    this.holed = true;
    const W = G.view.U.gRes.value,
      z = -V.set(px, D ? 0.5 : 1.1, pz).applyMatrix4(C.matrixWorldInverse).z;
    V.applyMatrix4(C.projectionMatrix);
    a.see(
      (V.x * 0.5 + 0.5) * W.x,
      (V.y * 0.5 + 0.5) * W.y,
      (2.7 * this.holeK * W.y) / (2 * Math.tan((C.fov * Math.PI) / 360) * z),
      z - 0.45,
    );
  }
  // blindfolded: you hear him draw back, but where it will land you see only at the very last
  unseen(T) {
    let h = null;
    const F = this.fx;
    return {
      update: (dt) => {
        if (!h && T.left <= SHOW) h = F.tele(T, this);
        h?.update(dt);
      },
      end: (fired) => {
        if (!h && fired) h = F.tele(T, this);
        h?.end(fired);
      },
    };
  }
  // Kings, queens and whatever something fell on, always. The others one time in three. Never blindfolded
  lastBlow(e, src) {
    const { G, S, o } = this,
      h = S.hero,
      P = G.photo;
    if (S.blind || h.dead) return;
    this.fx.bare?.(0.35);
    if (!P?.place || o.still) return; // (the simulation says 'over' only after this event)
    const n = (G.blows = (G.blows || 0) + 1),
      big = e.kind === 'q' || e.role === 'boss' || src?.kind === 'trap';
    if (!big && n % 3 !== 1) return;
    const gap = Math.hypot(h.rx - e.rx, h.rz - e.rz),
      far = gap > 7.5,
      q = (e.role === 'boss' ? 5 : 2.8) / gap;
    try {
      const p = P.place(
        far ? { x: e.rx + (h.rx - e.rx) * q, z: e.rz + (h.rz - e.rz) * q, h: 1 } : { x: h.rx, z: h.rz, h: h.height },
        { x: e.rx, /* struck from far away: the picture belongs to him, and the shot comes in from the side */ z: e.rz, h: e.height },
        {
          group: o.room?.group,
          colliders: [
            ...(o.room?.colliders || []),
            ...S.cols.filter((c) => c.made && !c.gone).flatMap(beads),
            ...S.ents.filter((q) => q !== e && q !== h && !q.dead && !q.out).map((q) => ({ x: q.rx, z: q.rz, r: q.r + 0.35 })),
          ],
        },
      );
      if (p) this.fx.bare?.();
      if (p) this.cam.last(p, o.origin || { x: 0, z: 0 }, e.role === 'boss' ? 0.95 : 0.78);
    } catch (x) {
      console.warn('last blow:', x.message);
    }
  }
  rumble(a, b, ms) {
    this.G.input?.rumble?.(a, b, ms);
  }
  event(v) {
    const { G, S, cam } = this,
      F = this.fx,
      shake = (p) => G.cam?.shake?.(p);
    if (v.t === 'loose') this.of(v.ent)?.scarfAt?.(v.p0);
    F.event?.(v, this);
    switch (v.t) {
      case 'telegraph':
        if (!v.again) this.teles.set(v.id, S.blind && v.side === 'b' ? this.unseen(v) : F.tele(v, this));
        break;
      case 'telegraphEnd': {
        const h = this.teles.get(v.id);
        if (h) {
          h.end(v.fired);
          this.teles.delete(v.id);
        }
        break;
      }
      case 'shot':
        this.projs.set(v.proj.id, F.proj(v.proj, this));
        break;
      case 'projEnd': {
        const h = this.projs.get(v.proj.id);
        if (h) {
          h.end(v.hit);
          this.projs.delete(v.proj.id);
        }
        break;
      }
      case 'ring':
        this.rings.set(v.ring.id, F.ring(v.ring, this));
        break;
      case 'ringEnd':
        this.rings.get(v.ring.id)?.end();
        this.rings.delete(v.ring.id);
        break;
      case 'zone':
        this.zones.set(v.zone.id, F.zone(v.zone, this));
        break;
      case 'zoneEnd':
        this.zones.get(v.zone.id)?.end();
        this.zones.delete(v.zone.id);
        break;
      case 'beam':
        cam.hit(0, 0, v.power);
        shake(0.12 * v.power);
        if (v.side === 'w') this.rumble(0.2 * v.power, 0.4, 120);
        break;
      case 'longBeam':
        shake(0.7);
        break;
      case 'supportFire':
        shake(0.5);
        break;
      case 'line':
        break;
      case 'ladder':
        shake(0.35);
        break;
      case 'hit': {
        const p = v.power,
          heroHit = v.dst.role === 'hero';
        this.of(v.dst)?.event?.(v);
        if (heroHit || v.src?.role === 'hero' || p >= 3) {
          cam.hit(v.dx, v.dz, [0, 1.6, 3.4, 6.5, 10][p] * (heroHit ? 1.3 : 1));
          shake([0, 0.1, 0.2, 0.36, 0.55][p] * (heroHit ? 1.4 : 1));
        }
        if (heroHit) this.rumble(0.5 + p * 0.12, 0.8, 110 + p * 50);
        else if (v.src?.role === 'hero') this.rumble(0.12 * p, 0.25 * p, 40 + p * 25);
        break;
      }
      case 'block':
        shake(0.08);
        this.of(v.dst)?.event?.(v);
        break;
      case 'land':
        cam.hit(0, 0, v.power * 1.6);
        shake(0.13 * v.power);
        if (v.power >= 3) this.rumble(0.3 * v.power, 0.3, 150);
        break;
      case 'wallHit':
        shake(0.12 * v.power);
        cam.hit(-v.nx, -v.nz, v.power * 1.5);
        break;
      case 'turn':
        shake(0.6);
        cam.zoom(-6);
        this.rumble(0.7, 0.4, 260);
        this.of(v.ent)?.event?.(v);
        break;
      case 'lastRank':
        if (v.on) cam.north = 1.7;
        break;
      case 'phase':
        if (v.n === 'king' && !S.blind && !(S.o.opens && v.type === 'kq')) cam.look(v.type === 'kq' ? 3.7 : 3.1);
        break; // his guard has fallen: once round the whole hall
      case 'draw':
        if (v.on === 'agreed') {
          const A = this.of(v.ent);
          cam.toLift(v.ent, v.ent.offer, () => this.face(A, v.ent));
          G.ui?.hide?.(true);
          if (S.blind) {
            if (G.flow?.cloth) G.flow.cloth(0, 1.7).catch(() => {});
            else G.view.setBlind?.(0, 1.7);
          }
          /* and who was blindfolded sees his face: he takes the cloth from your eyes himself */ this.rumble(0.25, 0.1, 900);
        } else if (v.on === 'declined') {
          shake(0.35);
          this.rumble(0.6, 0.6, 180);
        }
        break; // he offers a draw
      case 'grab': // he picks you up (sim/boss.js): up to his face with the picture, and every stab is felt
        if (v.on === 'take') {
          const A = this.of(v.ent);
          cam.toGrab(v.ent, () => this.face(A, v.ent));
          /* also under the cloth: this once you know where he is */ shake(0.5);
          cam.hit(0, 0, 5);
          this.rumble(0.9, 0.3, 260);
        } else if (v.on === 'stab') {
          this.of(v.ent)?.event?.({ t: 'stab', n: v.n, need: v.need });
          cam.zoom(-1.6);
          shake(0.16 + 0.05 * v.n);
          this.rumble(0.35, 0.6, 70);
        } else if (v.on === 'throw') {
          cam.grabOver();
          shake(0.4);
          this.rumble(0.5, 0.9, 420);
        } else if (v.on === 'free') {
          cam.grabOver();
          shake(0.45);
          this.rumble(0.3, 0.7, 160);
        }
        break;
      case 'scene':
        if (v.kind === 'offer') {
          if (S.blind) break;
          if (v.on) cam.toOffer(v.ent, v.ent.offer);
          else cam.offerOver();
          this.G.ui?.hide?.(v.on);
          break;
        }
        if (v.on) {
          cam.toOpening(v.ent, v.time);
          G.fx?.H?.clear?.();
          this.G.ui?.hide?.(true);
        } else {
          cam.openingOver();
          this.G.ui?.hide?.(false);
        }
        break; // and in the palace the house comes down with him: seen from the floor, and from then on the fight is seen from lower, so that the giants outside stay in the picture
      case 'wallUp':
        shake(0.3);
        this.rumble(0.5, 0.2, 120);
        break;
      case 'ram':
        shake(v.on === 'go' ? 0.45 : 0.75);
        this.rumble(0.9, 0.4, v.on === 'go' ? 160 : 260);
        break;
      case 'burst':
        shake(0.6);
        break;
      case 'shell':
        shake(0.9);
        this.rumble(1, 1, 400);
        this.of(v.ent)?.event?.(v);
        break;
      case 'dodge':
        cam.zoom(-9);
        this.rumble(0.1, 0.5, 60);
        break;
      case 'death':
        this.of(v.ent)?.event?.(v);
        if (v.ent.role === 'hero') {
          const A = this.of(v.ent);
          if (A?.lies) cam.toFallen(() => A.lies(), v.src?.rx !== undefined && !v.src.dead && !v.src.out ? v.src : S.foe);
          /* (an army outside has no body) */ this.G.ui?.hide?.(true);
        }
        if (v.ent.role === 'enemy' || v.ent.role === 'boss') {
          const X = v.ent.x,
            big = v.ent.height > 5;
          cam.killAt = {
            x: big && v.topple ? X + (X > 0 ? -3.2 : 3.2) : X,
            z: v.ent.z,
            s: Math.abs(X) > 3 ? -Math.sign(X) : X > S.hero.x ? 1 : -1,
            big,
            fall: v.topple ? v.ent : null,
          };
          this.lastBlow(v.ent, v.src);
          this.genius = S.hero.mv?.name === 'brilliant';
          shake(0.8);
          this.rumble(1, 1, 350);
        }
        break;
      case 'triumph':
        cam.toHero(v.ent);
        this.of(v.ent)?.event?.({
          ...v,
          square: this.o.square,
          from: this.o.from,
          mine: this.o.attacker !== 'b',
          foe: S.foe?.kind,
          how: { hurt: S.stats.hurt, left: v.ent.hp / v.ent.maxHp, brilliant: this.genius },
        });
        break; // he writes the move down
      case 'climb':
        cam.toPeak(v.ent, v.to);
        break;
      case 'peak':
        this.of(v.ent)?.event?.(v);
        this.of(S.boss?.e)?.event?.(v);
        shake(0.5);
        cam.hit(0, 0, 4);
        this.rumble(0.7, 0.5, 220);
        break; // he stands on the king
      case 'loose':
        cam.release();
        this.of(v.ent)?.event?.(v);
        break; // your scarf comes home: the picture goes with it
      case 'scarfHome':
        this.of(v.ent)?.event?.(v);
        shake(0.25);
        this.rumble(0.5, 0.8, 260);
        break;
      case 'slowmo':
        G.time?.slow?.(v.scale, v.time);
        break;
      case 'favour':
        if (v.n === 'call') {
          cam.toFavour(v);
          this.grey = { r: 0, back: null };
          G.view.look.back.z = 0;
          this.rumble(0.1, 0.5, 90);
        } else if (v.n === 'hit') {
          if (this.grey) {
            const P = this.root.position;
            this.grey.back = { x: P.x + v.x1, y: 1.2, z: P.z + v.z1 };
          }
          if (cam.fav) cam.fav.go = 0.3;
          cam.hit(v.u.x, v.u.z, 9);
          shake(0.8);
          this.rumble(1, 0.8, 320);
        }
        break;
      case 'tell':
      case 'armorBreak':
      case 'stagger':
      case 'form':
      case 'swing':
      case 'dash':
      case 'guardBreak':
      case 'promoRun':
      case 'promote':
        this.of(v.ent)?.event?.(v);
        if (v.t === 'form') {
          /* a new body next frame */
        }
        break;
    }
  }
  colour() {
    const L = this.G.view.look;
    L.desat = 0;
    L.back.z = 0;
    this.grey = null;
  }
  dispose() {
    if (this.grey) this.colour();
    if (this.holed) this.of(this.S.boss.e)?.see?.(0, 0, 0, 0);
    for (const m of [this.teles, this.projs, this.rings, this.zones]) {
      for (const h of m.values()) h.end(false);
      m.clear();
    }
    this.fx.dispose?.();
    this.lathe?.ok();
    this.lathe = null;
    this.turn?.dispose();
    this.turn = null;
    for (const a of [...this.actors.values(), ...this.husks]) a.dispose();
    this.actors.clear();
    this.husks.length = 0;
    this.root.removeFromParent();
  }
}
