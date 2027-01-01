// The fight with a cloth over your eyes. One rule: SOUND MAKES LIGHT (notes/BLINDFOLD.md).
// Every event that can be heard sends a wave of light from where it happened. Whoever stands still and holds his breath is not there.
//   Loud = far and bright. Theirs are red, yours are gold, stone and wood are pale. So you can also play it without sound.
const HIS = [1.0, 0.3, 0.17],
  OURS = [1.0, 0.73, 0.36],
  PALE = [1.0, 0.94, 0.84],
  TEAL = [0.35, 1.0, 0.85],
  EMBER = [1.0, 0.5, 0.18];
export const SHOW = 0.35; // the shape on the floor appears only this long before the blow

export class Blind {
  constructor(G, sim, o, cam) {
    this.G = G;
    this.S = sim;
    this.X = o.origin?.x || 0;
    this.Z = o.origin?.z || 0;
    this.cam = cam;
    this.wait = [];
    this.hold = [];
    cam.blind = true;
    this.beat = 0;
    this.off = G.bus?.on('heart', (e) => {
      this.beat = Math.max(this.beat, 0.35 + 0.65 * (e.near || 0));
    });
    this.off2 = G.bus?.on('actor', (e) => {
      if (e.t === 'kingDown') this.down(e);
    });
    sim.on((e) => {
      const f = this[e.t];
      if (f) f.call(this, e);
    });
  }
  ping(x, z, r, power, col, dur, y) {
    this.G.view.pulse?.(this.X + x, this.Z + z, { r, power, col, dur: dur ?? 0.16 + r * 0.032, y });
  }
  // a sound that travels: along a shot, along a wall
  along(pts, r, power, col, time = 0.12) {
    let L = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push(l);
      L += l;
    }
    const n = Math.min(4, Math.max(2, Math.round(L / 7)));
    for (let k = 0; k < n; k++) {
      let q = ((k + 0.5) / n) * L,
        i = 0;
      while (i < seg.length - 1 && q > seg[i]) q -= seg[i++];
      const a = pts[i],
        b = pts[i + 1],
        u = q / (seg[i] || 1);
      this.wait.push({ t: (time * k) / n, f: () => this.ping(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, r, power, col) });
    }
  }
  update(dt) {
    for (let i = this.wait.length - 1; i >= 0; i--) if ((this.wait[i].t -= dt) <= 0) this.wait.splice(i, 1)[0].f();
    for (let i = this.hold.length - 1; i >= 0; i--) {
      const h = this.hold[i],
        p = h.q.p;
      if (p.z !== h.t0) {
        this.hold.splice(i, 1);
        continue;
      }
      p.x = this.X + h.e.rx;
      p.y = this.Z + h.e.rz;
      if (!h.T.live) {
        if (!h.T.fired) p.z = -100;
        this.hold.splice(i, 1);
      }
    }
    // a fire crackles: it is always where it was. That is how you know where you are
    this.fireT = (this.fireT || 0) - dt;
    if (this.fireT <= 0 && !this.fist) {
      this.fireT = 0.34;
      const L = (this.G.flames?.list || []).filter(
        (f) => f.k > 0.4 && f.size > 0.2 && Math.abs(f.x - this.X) < 15 && Math.abs(f.z - this.Z) < 15,
      );
      const f = L[(this.fireI = ((this.fireI || 0) + 1) % Math.max(1, L.length, 5))];
      if (f) this.G.view.pulse?.(f.x, f.z, { r: f.big ? 4.6 : 2.6, power: f.big ? 0.42 : 0.26, col: EMBER, dur: 0.45, y: f.y });
    }
    const F = this.fist;
    if (F) {
      if (!F.grab || F.dead) this.fist = null;
      else if ((this.airT -= dt) <= 0) {
        this.airT = 0.74;
        const y = F.ryaw;
        this.ping(F.rx - Math.sin(y) * 1.1, F.rz - Math.cos(y) * 1.1, 6.4, 1.0, HIS, 0.95, 7.0);
      }
    } // you hang before his mouth, and there is nothing else in the world: his breath, out and in
    // who covers him and is ready to take back (support.js) breathes, and his breath runs down his line to him: small lights on the floor, from the wall on, every two seconds (and S5's strings hum). A knight has no line: only his place at the wall
    for (const s of this.S.support.guards()) {
      if (s.heard !== s.since) {
        s.heard = s.since;
        s.airB = 0;
      }
      if ((s.airB -= dt) > 0) continue;
      s.airB = 2.1;
      const F = this.S.foe,
        p = s.kind === 'n' ? null : this.S.support.line(s, F.x, F.z, true)[0];
      if (!p) {
        this.ping(-s.dx * 11.4, -s.dz * 11.4, 6, 0.7, HIS, 1.25, 1.3);
        continue;
      }
      const L = Math.hypot(F.x - p[0], F.z - p[1]),
        n = Math.max(2, Math.round((L - 1.5) / 2.2));
      for (let k = 0; k < n; k++) {
        const q = ((k + 0.4) / n) * (1 - 1.5 / Math.max(3, L));
        this.wait.push({ t: 0.085 * k, f: () => this.ping(p[0] + (F.x - p[0]) * q, p[1] + (F.z - p[1]) * q, 2.9, 1.7, HIS, 0.7, 0.15) });
      }
    }
    if (this.falls) this.creak(this.falls, dt);
    const C = this.S.boss?.e.crown;
    if (C && (this.whirT = (this.whirT || 0) - dt) <= 0) {
      this.whirT = 0.085;
      this.ping(C.rx ?? C.x, C.rz ?? C.z, 4.6, 0.85, this.S.boss.crown?.mode === 'hit' ? OURS : HIS, 0.24, C.ry ?? C.y);
    }
    const A = this.G.audio?.EAR,
      h = this.S.hero;
    this.beat *= Math.exp(-dt * 5.5);
    this.G.view.blindSelf?.(
      this.X + h.rx,
      this.Z + h.rz,
      3.55 + 0.75 * this.beat,
      h.dead ? 0 : 0.7 + 0.26 * this.beat + (this.fist ? 0.25 : 0),
    ); // your heart beats (audio), and what you can feel around you beats with it: the nearer he is, the harder
    if (A) {
      A.x = h.rx;
      A.z = h.rz;
    }
  }
  // ---- feet: his are heavy, yours you know
  step({ ent: e, weight: w, x, z }) {
    if (e.role === 'hero') {
      this.ping(x, z, 2.6, 0.22, OURS, 0.3, 0.1);
      return;
    }
    const k = Math.min(3, Math.sqrt(w || 1));
    this.ping(x, z, 2.2 + k * 1.5, 0.42 + k * 0.16, e.side === 'b' ? HIS : OURS, undefined, 0.2);
    const h = this.S.hero,
      d = Math.hypot(e.x - h.x, e.z - h.z);
    if (e.side === 'b' && d < 6) this.G.input?.rumble?.(0.05 + 0.1 * k * (1 - d / 6), 0, 45); // near enough to be felt through the floor
  }
  breath({ ent: e, x, z }) {
    this.ping(x, z, 1.9 + e.height * 0.25, 0.3, HIS, 0.7, e.height * 0.8);
  }
  say({ ent: e }) {
    if (e) this.ping(e.x, e.z, 4.6, 0.5, e.side === 'b' ? HIS : OURS, 0.4, e.height * 0.8);
  }
  // ---- air
  move({ ent: e, power: p = 1 }) {
    if (e.role === 'hero') return;
    this.ping(e.x, e.z, 3.4 + p * 0.5, 0.55, HIS, 0.28, e.height * 0.7);
  } // leather, a grip, a breath drawn in
  tell({ ent: e, power: p = 1 }) {
    if (e.side === 'b') this.ping(e.x, e.z, 4.4 + p * 0.7, 1.0, HIS, 0.2, e.height * 0.7);
  }
  swing({ ent: e, power: p = 1, move }) {
    if (move === 'enter') return;
    const mine = e.side === 'w';
    this.ping(e.x, e.z, 3.4 + p * 0.9, 0.45 + p * 0.12, mine ? OURS : HIS, undefined, 1.2);
  }
  dash({ ent: e }) {
    this.ping(e.x, e.z, e.role === 'hero' ? 3.6 : 5, 0.5, e.side === 'w' ? OURS : HIS);
  }
  leap({ ent: e, big }) {
    this.ping(e.x, e.z, big ? 10 : 5, 0.8, e.side === 'w' ? OURS : HIS);
  }
  chargeGo({ ent: e }) {
    this.ping(e.x, e.z, 8, 1.0, HIS);
  }
  // a held breath: a thin ring closes in on him and is there when the blow falls. That is the beat you dodge on
  telegraph(T) {
    const e = T.owner;
    if (T.side !== 'b' || !e || T.opening) return;
    const q = this.G.view.pulse?.(this.X + e.x, this.Z + e.z, {
      r: 2.4 + e.r + e.height * 0.35,
      power: T.heavy ? 1.1 : 0.8,
      col: HIS,
      dur: Math.max(0.12, T.left),
      close: true,
      y: 0,
    });
    if (q) this.hold.push({ q, T, e, t0: q.p.z });
  }
  // ---- matter: a blow lights the room
  hit({ x, z, power: p, lethal, dst }) {
    const w = lethal ? 4 : p;
    this.ping(x, z, [3, 5, 7.5, 11, 17][w], 0.55 + 0.2 * w, dst.role === 'hero' ? HIS : PALE, undefined, 1.3);
  }
  block({ x, z }) {
    this.ping(x, z, 8, 0.95, PALE);
  }
  guardBreak({ x, z }) {
    this.ping(x, z, 13, 1.3, PALE);
  }
  armorBreak({ ent: e }) {
    this.ping(e.x, e.z, 8, 0.8, PALE);
  }
  land({ x, z, power: p, side, ent }) {
    this.ping(x, z, 7 + p * 3.2, 0.65 + p * 0.18, (ent?.side || side) === 'w' ? OURS : side === 'n' ? PALE : HIS, undefined, 0.4);
  }
  trap({ x, z, time = 0.7 }) {
    this.ping(x, z, 6.5, 1.0, PALE, time, 5);
  } // a chain rattles above you
  feint({ ent: e }) {
    this.ping(e.x, e.z, 3.2, 0.4, HIS, 0.3, e.height * 0.6);
  }
  // he offers a draw: iron is laid on stone, a hand comes to rest on the floor, and then the fingers call you, one after the other
  draw({ on, x, z, ent: e }) {
    if (on === 'offer') {
      this.deal = { x, z };
      this.wait.push(
        { t: 1.1, f: () => this.ping(x + (e.x - x) * 0.6, z + (e.z - z) * 0.6, 9, 0.9, PALE, 0.7, 0.3) },
        { t: 2.3, f: () => this.ping(x, z, 7, 0.9, OURS, 0.6, 0.3) },
      );
    } else if (on === 'open') {
      const call = () => {
        const D = this.deal;
        if (!D) return;
        this.ping(D.x, D.z, 4.2, 0.75, OURS, 0.8, 0.4);
        this.wait.push({ t: 1.25, f: call });
      };
      call();
    } else if (on === 'agreed') {
      this.deal = null;
      this.ping(x, z, 26, 1.3, OURS, 1.6, 1);
    } else if (on === 'declined') {
      this.deal = null;
      this.ping(x, z, 12, 1.2, HIS, 0.5, 0.6);
    }
  }
  // he picks you up. The fingers close: you hear leather. Each stab is steel on his face, and it shows him to you
  grab({ on, ent: e, who: h, x = h?.x ?? 0, y = 1, z = h?.z ?? 0 }) {
    if (on === 'take') {
      this.fist = e;
      this.airT = 0.42;
      this.ping(h.x, h.z, 7, 1.25, HIS, 0.5, 1.2);
    } else if (on === 'stab') this.ping(x, z, 5.6, 1.35, PALE, 0.34, y);
    else if (on === 'free') {
      this.fist = null;
      this.ping(e.x, e.z, 15, 1.35, OURS, 0.8, 6.5);
    } else if (on === 'throw') {
      this.fist = null;
      this.ping(e.x, e.z, 10, 1.15, HIS, 0.4, 6);
    } else if (on === 'miss') this.ping(x, z, 8, 0.95, PALE, undefined, 0.3);
  }
  // what only he does (sim/kings.js). His crown whirrs: you hear where it flies, and it rings when it strikes the wall. Steel in stone sings long
  crown({ on, ent: e, x = e.x, z = e.z }) {
    if (on === 'off') this.ping(e.x, e.z, 7, 0.9, PALE, 0.6, e.height);
    else if (on === 'bounce') this.ping(x, z, 12, 1.25, PALE, 0.45, 1.2);
    else if (on === 'deflect') this.ping(x, z, 15, 1.35, OURS, 0.5, 1.2);
    else if (on === 'hit') this.ping(x, z, 22, 1.5, PALE, 0.8, e.height);
    else if (on === 'catch') this.ping(e.x, e.z, 7, 0.9, HIS, 0.4, e.height * 0.7);
  }
  blockade({ ent: e }) {
    this.ping(e.x, e.z, 14, 1.2, HIS, 0.6, 0.3);
  }
  stuck({ on, x, z }) {
    this.ping(x, z, on === 'in' ? 17 : on === 'out' ? 10 : 6.5, on === 'tug' ? 0.9 : 1.3, PALE, on === 'in' ? 0.9 : 0.35, 1.4);
  }
  scarfHome({ ent: e }) {
    this.ping(e.x, e.z, 14, 1.2, TEAL, 0.7);
  }
  wallHit({ x, z, power: p }) {
    this.ping(x, z, 8 + p * 2.6, 0.7 + p * 0.15, PALE);
  }
  propHit({ x, z }) {
    this.ping(x, z, 7, 0.8, PALE);
  }
  propBreak({ x, z }) {
    this.ping(x, z, 14, 1.2, PALE);
  }
  death({ ent: e, topple }) {
    this.ping(e.x, e.z, 26, 1.5, PALE, 1.1);
    if (topple) this.falls = { x: e.rx, z: e.rz, h: e.height, d: e.rx > 0 ? -1 : 1, t: 0, next: 0.5 };
  }
  // a king goes down stiff, in one piece (toppleStep in actors/actor.js): nine metres of timber creak all the way, and the creaking draws him: lowest at his feet, loudest at the head that comes down
  creak(K, dt) {
    if ((K.t += dt) < K.next) return;
    K.next += 0.17;
    const u = Math.min(1, (K.t - 0.42) / 1.63),
      a = 1.42 * u ** 2.9,
      q = [0.35, 0.92, 0.65][(K.n = (K.n ?? -1) + 1) % 3] * K.h;
    this.ping(K.x + K.d * Math.sin(a) * q, K.z, 5.5 + 3 * u, 0.75 + 0.35 * u, PALE, 0.5, Math.max(0.5, Math.cos(a) * q));
    if (K.t > 1.95) this.falls = null;
  }
  // and where he hits the floor the whole hall rings
  down({ x, z, dx, dz, len }) {
    this.falls = null;
    this.ping(x, z, 36, 1.5, PALE, 1.5, 0.6);
    for (const k of [-0.45, 0.45]) this.ping(x + dx * len * k, z + dz * len * k, 9, 1.0, PALE, 0.8, 0.8);
  }
  shell({ ent: e }) {
    this.ping(e.x, e.z, 22, 1.5, OURS, 0.8);
  }
  spawn({ ent: e }) {
    if (e) this.ping(e.x, e.z, 6, 0.7, e.side === 'w' ? OURS : HIS);
  }
  dodge({ ent: e }) {
    this.ping(e.x, e.z, 12, 1.1, TEAL, 0.5);
  }
  // ---- shots
  beam({ pts, side, power: p }) {
    this.along(pts, 6 + p, 0.8, side === 'w' ? OURS : HIS);
  }
  longBeam({ pts, time }) {
    this.along(pts, 9, 1.1, OURS, time || 0.5);
  }
  shot({ proj: p }) {
    this.ping(p.x, p.z, 4.4, 0.55, p.side === 'w' ? OURS : HIS);
  }
  ricochet({ x, z, proj }) {
    this.ping(x, z, 6, 0.8, proj?.side === 'w' ? OURS : HIS);
  }
  projEnd({ x, z }) {
    this.ping(x, z, 4, 0.5, PALE);
  }
  support({ side, dx, dz, pts, x, z }) {
    const c = side === 'w' ? OURS : HIS;
    if (pts) this.ping(pts[0][0], pts[0][1], 11, 0.9, c, 0.7);
    else this.ping(x ?? -dx * 11, z ?? -dz * 11, 8, 0.8, c, 0.6);
  }
  supportFire({ pts, side }) {
    this.along(pts, 8, 1.1, side === 'w' ? OURS : HIS, 0.16);
  }
  decreeFire({ pts }) {
    this.along(pts, 6, 0.7, HIS, 0.1);
  }
  crack({ x0, z0, yaw, len = 6 }) {
    this.ping(x0 - Math.sin(yaw) * len * 0.6, z0 - Math.cos(yaw) * len * 0.6, 15, 1.1, HIS, 0.6, 0.2);
  }
  // ---- he changes the game: that is loud
  turn({ ent: e }) {
    this.ping(e.x, e.z, 24, 1.3, HIS, 0.9, e.height * 0.6);
  }
  wallUp({ col: c }) {
    this.ping(c.x, c.z, 9, 0.9, PALE, 0.5);
  }
  rays({ rays: r }) {
    this.ping(r.x, r.z, 16, 1.1, HIS, 0.6);
  }
  // ---- you listen
  listen({ x, z }) {
    this.cam.hear = 1.3;
    this.ping(x, z, 34, 1.25, PALE, 1.15, 1.6);
    this.G.audio?.play?.('knock', { x, z, vol: 0.8 });
  }
  dispose() {
    this.off?.();
    this.off2?.();
    this.wait.length = this.hold.length = 0;
    const A = this.G.audio?.EAR;
    if (A) {
      A.x = 0;
      A.z = 0;
    }
  }
}
