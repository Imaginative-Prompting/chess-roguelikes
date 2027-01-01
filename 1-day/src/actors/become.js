// YOU BECOME WHAT YOU HAVE BEATEN. What is left of him stirs, lifts off the floor, whirls round the pawn and closes about him piece by piece, from the feet up.
// The last piece is the head. Then he drops, and the floor knows who he is now. Two seconds; a button hurries everything except the landing.
//   const b = new Become(view, kind, fast)     view: fight/view.js, kind: n b r q, fast: () => true as soon as somebody can't wait
//   b.owns(entity, actor)                       these two figures belong to the scene: the view leaves them alone
//   b.update(dt, rdt)                           every picture      b.over: a promise, he stands there      b.dispose()
// On the bus 'actor': {t:'gather', x, z, dur} the pieces stir and lift off · {t:'snap', i, n, stage, x, y, z} one of them is in its place (i of n) · {t:'become', kind, x, z} he lands
import { qrot, qmul, qslerp, qaxis, sat, lerp, damp } from './rig.js';

const FIRST = 0.6,
  LAST = 1.4,
  DROP = 1.5,
  LAND = 1.66,
  END = 2.2,
  FLOAT = 0.5,
  TAU = Math.PI * 2,
  R = Math.random,
  sm = (t) => (t = sat(t)) * t * (3 - 2 * t);
// from the feet up: in which order they come
const STAGE = [
    [/^foot/, 0],
    [/^shin/, 1],
    [/^leg/, 2],
    [/^(hips|sk\d|tail|cens|key|root)/, 3],
    [/^(spine|chest|gate)/, 4],
    [/^(arm|pad|gun)/, 5],
    [/^fore/, 6],
    [/^(hand|wp|wq|fan|sh$)/, 7],
    [/^(neck|collar|crn)/, 8],
    [/./, 9],
  ],
  stageOf = (n) => STAGE.find(([r]) => r.test(n))[1];
const GOLD = 0xffc46a,
  _v = new Float32Array(9),
  _q = new Float32Array(12);

// a set of loose bones that goes where the scene wants it (the same shape as debris.js, so that the figure draws it by itself)
class Loose {
  constructor(A) {
    const n = A.nb;
    this.P = A.P.slice();
    this.Q = A.Q.slice();
    this.scale = new Float32Array(n);
    this.on = new Uint8Array(n);
    this.keep = new Uint8Array(n);
    this.still = this.done = false;
  }
  step() {}
  settle() {}
}

export class Become {
  constructor(view, kind, fast) {
    const { G, S } = view,
      h = (this.h = S.hero),
      was = view.of(h);
    this.V = view;
    this.G = G;
    this.kind = kind;
    this.fast = fast;
    this.t = 0;
    this.i = 0;
    this.seen = new Set();
    this.over = new Promise((r) => {
      this.ok = r;
    });
    const own = (o) =>
        Object.assign(Object.create(h), {
          phase: 'loop',
          pt: 0,
          pd: 1,
          at: 0,
          seq: 0,
          vx: 0,
          vz: 0,
          speed: 0,
          freeze: 0,
          hurt: { t: 9 },
          charge: 0,
          glow: 0,
          stag: 0,
          aimYaw: undefined,
          sideArc: 0,
          mv: null,
          spin: 0,
          rage: 0,
          stone: 0,
          promoted: true,
          ...o,
        }),
      make = (k, ent) => {
        const a = G.actors.createFighter(k, 'w', { role: 'hero', ent, level: S.level, same: true });
        a.kind = k;
        view.root.add(a.root);
        return a;
      };
    // the one inside. If you were somebody else before, that shell bursts first
    this.pe = own({ action: 'receive' });
    if (was.kind === 'p') this.P = was;
    else {
      was.event({ t: 'shell', dx: 0, dz: 0, power: 2.6 });
      view.husks.push(was);
      this.P = make('p', this.pe);
      this.P.note = was.note;
      was.note = null;
      this.P.heir(was);
      this.t = -0.26;
    }
    // the one he will be: nobody sees him yet
    this.ne = own({ action: 'become', hp: h.maxHp, armor: 4 });
    const N = (this.N = make(kind, this.ne));
    N.lost.fill(1);
    N.debris = new Loose(N);
    N.part = new Float32Array(N.nb);
    N.eyes = 0;
    this.scarf = N.cape;
    N.cape = null;
    if (this.scarf) this.scarf.mesh.visible = false;
    view.actors.set(h.id, N);
    this.lift = (N.bind[N.id.chest * 3 + 1] - this.P.bind[this.P.id.chest * 3 + 1]) * 0.96;
    this.place(0);
    // the one he is made of
    let F = null,
      most = -1;
    for (const a of [...view.actors.values(), ...view.husks])
      if (a.dead && a.side === 'b' && a.kind === kind && a.nb === N.nb && !a.taken) {
        const D = a.debris;
        let n = 0;
        if (D) for (let i = 0; i < a.nb; i++) n += a.lost[i] ? D.on[i] : 1;
        if (n > most) {
          most = n;
          F = a;
        }
      }
    if (!F) {
      F = G.actors.createFighter(kind, 'b', { role: 'enemy', level: S.level, cape: false });
      F.root.position.set(h.rx, 0, h.rz - 2.5);
      view.root.add(F.root);
      F.dead = true;
      F.lost.fill(1);
      F.debris = new Loose(F);
      this.extra = F;
    }
    this.F = F;
    this.collect(F, N);
    F.taken = true;
    F.fallen = null;
    F.lost.fill(1);
    F.debris = new Loose(F);
    F.part = new Float32Array(F.nb);
    F.mesh.position.set(0, 0, 0);
    this.lamp = { x: h.rx, y: 2.9, z: h.rz, k: 40, r: 11, li: true, lamp: true, col: GOLD, halo: 0, h: { k: 0 } };
    G.actors.fires?.push(this.lamp);
    const o = view.root.position;
    G.bus?.emit?.('actor', { t: 'gather', kind, x: o.x + h.rx, z: o.z + h.rz, dur: LAST, actor: N });
  }
  owns(e, a) {
    return e === this.h || a === this.F;
  }
  // where every piece lies now, in metres of the room, when it sets out and when it arrives
  collect(F, N) {
    F.fallen?.finish();
    const h = this.h,
      D = F.debris,
      r = F.root.position,
      S = F.scale,
      c = Math.cos(F.ry),
      s = Math.sin(F.ry),
      B = F.model.boxes,
      G = N.model.boxes,
      L = (this.L = []);
    let cx = 0,
      cz = 0,
      n = 0;
    _q[8] = 0;
    _q[9] = Math.sin(F.ry / 2);
    _q[10] = 0;
    _q[11] = Math.cos(F.ry / 2);
    N.model.bones.forEach((b, i) => {
      const f = F.id[b.name];
      if (f === undefined || !G[i]) {
        N.lost[i] = 0;
        return;
      }
      const lost = F.lost[f],
        on = !lost || (D && D.on[f] && D.scale[f] > 0.5),
        P = lost && D ? D.P : F.P,
        Q = lost && D ? D.Q : F.Q,
        m = (B[f] || G[i]).c,
        q0 = new Float32Array(4),
        p = { i, f, name: b.name, st: stageOf(b.name), c: G[i].c, q0, s0: on ? 1 : 0, x: 0, y: 0, z: 0, off: false };
      if (on) {
        qrot(_v, 0, Q, f * 4, m[0], m[1], m[2], P[f * 3], P[f * 3 + 1], P[f * 3 + 2]);
        p.x = r.x + (c * _v[0] + s * _v[2]) * S;
        p.y = r.y + _v[1] * S;
        p.z = r.z + (-s * _v[0] + c * _v[2]) * S;
        qmul(q0, 0, _q, 8, Q, f * 4);
        cx += p.x;
        cz += p.z;
        n++;
      }
      L.push(p);
    });
    cx = n ? cx / n : r.x;
    cz = n ? cz / n : r.z;
    const Z = h.rz,
      X = h.rx,
      wide = 1 + 0.16 * (N.height - 2.4);
    for (const p of L) {
      if (!p.s0) {
        const a = R() * TAU,
          d = 0.3 + R() * 1.3;
        p.x = Math.max(-11.4, Math.min(11.4, cx + Math.sin(a) * d));
        p.z = Math.max(-11.4, Math.min(11.4, cz + Math.cos(a) * d));
        p.y = -0.12;
        qaxis(p.q0, 0, 0.6, 0, 0.8, R() * TAU);
      } // what had sunk into the dust comes up again
      const side = /R\d?$/.test(p.name) ? 0 : /L\d?$/.test(p.name) ? 0.45 : /\d$/.test(p.name) ? R() * 0.75 : 0.2,
        o = p.st === 9 ? 1 : Math.min(0.95, (p.st + side) / 9.2);
      p.t1 = lerp(FIRST, LAST, o);
      p.t0 = 0.04 + 0.15 * o + R() * 0.09;
      p.a0 = Math.atan2(p.x - X, p.z - Z);
      p.r0 = Math.hypot(p.x - X, p.z - Z);
      p.R = (1.25 + 0.75 * R()) * wide;
      p.w = (4.6 + 5.4 * R()) * (p.t1 - p.t0);
      p.up = 0.15 + 0.5 * R();
      const e = R() * TAU,
        u = R() * 2 - 1,
        k = Math.sqrt(1 - u * u);
      p.ax = [Math.cos(e) * k, u, Math.sin(e) * k];
      p.ws = (5 + 6 * R()) * (R() < 0.5 ? -1 : 1);
    }
    L.sort((a, b) => a.t1 - b.t1);
    this.n = new Set(L.map((p) => this.beat(p))).size;
  }
  beat(p) {
    return p.st === 3 ? 3 : p.st === 9 ? 9 : p.st + (/L\d?$/.test(p.name) ? 0.5 : 0);
  } // pieces that are heard as one
  place(y) {
    const h = this.h,
      N = this.N,
      P = this.P;
    N.root.position.set(h.rx, y, h.rz);
    N.root.rotation.y = h.ryaw;
    N.root.visible = true;
    P.root.position.set(h.rx, y + this.lift * sm(this.t / 0.55), h.rz);
    P.root.rotation.y = h.ryaw;
  }

  update(dt, rdt) {
    const { N, P, F, h, G, V } = this,
      hurry = !this.stands && this.fast?.() && this.t < LAST - 0.06,
      d = Math.min(0.09, dt * (hurry ? 4.5 : 1)),
      t0 = this.t,
      t = (this.t += d),
      o = V.root.position,
      X = o.x + h.rx,
      Z = o.z + h.rz,
      fx = G.fx,
      quiet = !!V.S.blind;
    {
      const k = (t - DROP) / (LAND - DROP),
        y = t < DROP ? FLOAT * sm((t - 0.06) / 0.55) + 0.025 * Math.sin(t * 8) * sm(t * 2) : t < LAND ? FLOAT * (1 - k * k) : 0;
      this.place(Math.max(0, y));
    }
    this.pe.at = Math.max(0, t);
    this.ne.at = Math.max(0, t - (this.since || 0));
    this.ne.glow = damp(this.ne.glow, t > LAST && t < LAND + 0.35 ? 1.4 : 0, 9, rdt);
    N.update(d, this.ne, rdt);
    if (P.root.visible) P.update(d, this.pe, rdt);
    else P.note?.update(d);
    for (let i = 0; i < N.nb; i++) if (N.part[i] > 0) N.part[i] = Math.max(0, N.part[i] - d * (N.part[i] > 1 ? 11 : 3.4));
    if (!this.all) this.fly(t, o, quiet);
    F.update(d, null, rdt); // (his cloak stays on the floor)
    if (N.cape) N.cape.grav = t > DROP && t < END ? 46 : 13; // he comes down faster than cloth falls: for a moment it is heavy, or it would hang before his face
    // the light he is made in
    {
      const L = this.lamp;
      L.x = h.rx - 0.9;
      L.z = h.rz - 1.5;
      L.h.k = damp(L.h.k, t < 0 ? 0 : t < LAND ? 0.25 + 0.5 * sm(t / LAST) : 0, t < LAND ? 9 : 4, rdt);
    }
    if (!quiet && t > 0.1 && t < DROP && fx) {
      this.e = (this.e || 0) + d * 46;
      while (this.e > 1) {
        this.e--;
        const a = R() * TAU,
          r = 0.4 + 1.3 * R();
        fx.embers(X + Math.sin(a) * r, 0.1 + 2.2 * R(), Z + Math.cos(a) * r, {
          n: 1,
          r: 0.2,
          col: fx.C.gold,
          up: 1.5,
          life: 0.9,
          size: 0.05,
        });
      }
      if (t0 < 0.3 && t >= 0.3) fx.dustRing(X, Z, 1.1, { n: 14, a: 0.18 });
    }
    if (!this.stands && t >= LAND) this.land(X, Z, quiet);
    if (t >= END) (this.ok?.(), (this.ok = null));
  }
  fly(t, o, quiet) {
    const { N, F, h, L } = this,
      D = F.debris,
      r = F.root.position,
      S = F.scale,
      c = Math.cos(F.ry),
      s = Math.sin(F.ry),
      H = N.root.position,
      SN = N.scale,
      cn = Math.cos(N.ry),
      sn = Math.sin(N.ry),
      k1 = SN / S;
    let left = 0;
    for (const p of L) {
      if (p.off) continue;
      left++;
      const i = p.i * 3,
        f = p.f,
        u = (t - p.t0) / (p.t1 - p.t0);
      // his place on the new body, in metres of the room
      qrot(_v, 0, N.Q, p.i * 4, p.c[0], p.c[1], p.c[2], N.P[i], N.P[i + 1], N.P[i + 2]);
      const tx = H.x + (cn * _v[0] + sn * _v[2]) * SN,
        ty = H.y + _v[1] * SN,
        tz = H.z + (-sn * _v[0] + cn * _v[2]) * SN;
      if (u >= 1) {
        this.snap(p, tx, ty, tz, o, quiet);
        continue;
      }
      let x = p.x,
        y = p.y,
        z = p.z,
        sc = p.s0,
        g;
      _q[0] = p.q0[0];
      _q[1] = p.q0[1];
      _q[2] = p.q0[2];
      _q[3] = p.q0[3];
      if (u <= 0) {
        const w = sat(t / p.t0),
          j = 0.014 * w;
        x += (R() - 0.5) * j;
        y += R() * j + 0.02 * w;
        z += (R() - 0.5) * j;
        g = 0.9 * w;
      } // it stirs
      else {
        const e = sm((t - p.t0) / 0.46),
          a = p.a0 + p.w * Math.pow(u, 1.25),
          q = lerp(p.r0, p.R, e),
          yy = lerp(p.y, ty + p.up, sm(u / 0.75)) + 0.5 * Math.sin(Math.PI * sat(u / 0.6)) * Math.min(1, p.r0 / 6);
        x = h.rx + Math.sin(a) * q;
        z = h.rz + Math.cos(a) * q;
        y = yy;
        const w = Math.pow(sat((u - 0.66) / 0.34), 2.3);
        x += (tx - x) * w;
        y += (ty - y) * w;
        z += (tz - z) * w;
        sc = lerp(p.s0, k1, sm(u * 1.7));
        g = 0.9 + 0.75 * w;
        qaxis(_q, 4, p.ax[0], p.ax[1], p.ax[2], p.ws * u * (p.t1 - p.t0));
        qmul(_q, 0, _q, 4, p.q0, 0);
        const v = sm((u - 0.42) / 0.46);
        if (v > 0) {
          _q[4] = 0;
          _q[5] = Math.sin(N.ry / 2);
          _q[6] = 0;
          _q[7] = Math.cos(N.ry / 2);
          qmul(_q, 4, _q, 4, N.Q, p.i * 4);
          qslerp(_q, 0, _q, 0, _q, 4, v);
        }
      }
      // into the frame of the one it belonged to
      const dx = x - r.x,
        dz = z - r.z,
        a = f * 3,
        b = f * 4;
      _q[8] = 0;
      _q[9] = -Math.sin(F.ry / 2);
      _q[10] = 0;
      _q[11] = Math.cos(F.ry / 2);
      qmul(D.Q, b, _q, 8, _q, 0);
      qrot(_v, 3, D.Q, b, p.c[0] * sc, p.c[1] * sc, p.c[2] * sc);
      D.P[a] = (c * dx - s * dz) / S - _v[3];
      D.P[a + 1] = (y - r.y) / S - _v[4];
      D.P[a + 2] = (s * dx + c * dz) / S - _v[5];
      D.scale[f] = sc;
      F.part[f] = g;
    }
    if (!left) {
      this.all = true;
      F.mesh.visible = false;
      D.still = true;
      this.P.root.visible = false;
    }
  }
  snap(p, x, y, z, o, quiet) {
    const { N, F, P, G } = this,
      D = F.debris,
      fx = G.fx,
      k = this.beat(p),
      first = !this.seen.has(k);
    p.off = true;
    D.scale[p.f] = 0;
    F.part[p.f] = 0;
    N.lost[p.i] = 0;
    N.part[p.i] = 2;
    P.model.bones.forEach((b, i) => {
      if (stageOf(b.name) === p.st && ((p.st > 2 && p.st < 5) || p.st > 7 || b.name.at(-1) === p.name.at(-1) || p.st === 7)) P.hid[i] = 1;
    });
    if (this.scarf && (this.scarf.o.bone === p.name || p.st === 9)) {
      N.cape = this.scarf;
      this.scarf = null;
      N.cape.take(P.cape);
      if (P.cape) P.cape.off = true;
    } // the scarf stays. It is what he is
    if (p.st === 9) N.eyes = 1;
    if (!first) return;
    this.seen.add(k);
    this.i++;
    N.sq.kick(-0.35 - 0.2 * R());
    P.sq.kick(-0.5);
    this.lamp.h.k += 0.35;
    const last = p.st === 9,
      wx = o.x + x,
      wz = o.z + z;
    if (fx && !quiet) {
      fx.sparks(wx, y, wz, { n: last ? 26 : 7, power: last ? 2.2 : 1.1, up: 0.7 });
      fx.flare(wx, y, wz, last ? 1.0 : 0.5, fx.C.gold, last ? 0.16 : 0.1, last ? 0.6 : 0.4);
    }
    G.cam?.shake?.(last ? 0.16 : 0.035);
    G.input?.rumble?.(last ? 0.35 : 0.08, 0.3, last ? 120 : 40);
    G.bus?.emit?.('actor', { t: 'snap', i: this.i, n: this.n, stage: p.st, last, x: wx, y, z: wz, kind: this.kind, actor: N });
  }
  land(X, Z, quiet) {
    const { N, G } = this,
      fx = G.fx,
      big = N.height / 2.45;
    this.stands = true;
    N.debris = null;
    N.lost.fill(0);
    for (let i = 0; i < N.nb; i++) N.part[i] = 1;
    N.sq.kick(-1.4 * big);
    if (fx && !quiet) {
      fx.land(X, Z, 3, 2.2 * big, fx.C.gold);
      fx.ring(X, Z, 3.6 * big, fx.C.gold, 0.45, 0.22);
      fx.light(X, Z, 4.6 * big, fx.C.gold, 0.7, 0.3);
      fx.dustRing(X, Z, 1.7 * big, { n: 26, a: 0.34 });
      fx.embers(X, 0.4, Z, { n: 34, r: 1.0 * big, col: fx.C.gold, up: 2.2, life: 1.6, size: 0.07 });
    }
    for (const a of this.V.husks) {
      const D = a.debris;
      if (!D || a === this.F) continue;
      const c = Math.cos(a.ry),
        s = Math.sin(a.ry),
        dx = a.root.position.x - this.h.rx,
        dz = a.root.position.z - this.h.rz,
        ox = c * dx - s * dz,
        oz = s * dx + c * dz;
      for (let i = 0; i < a.nb; i++)
        if (D.on[i]) {
          const q = i * 3,
            x = D.P[q] * a.scale + ox,
            z = D.P[q + 2] * a.scale + oz,
            l = Math.hypot(x, z),
            k = (5.5 * big) / (0.8 + l * l * 0.5);
          if (k < 0.4) continue;
          D.V[q] += (x / (l || 1)) * k;
          D.V[q + 2] += (z / (l || 1)) * k;
          D.V[q + 1] += k * 0.8;
          for (let j = 0; j < 3; j++) D.W[q + j] += (R() - 0.5) * k * 5;
          D.rest[i] = 0;
        }
      D.still = false;
    } // what he has shed jumps away from him
    this.V.o.room?.blast?.(this.h.rx, this.h.rz, 6.5 * big, 0.55);
    G.cam?.shake?.(0.5);
    this.V.cam.hit?.(0, 0, 3);
    G.input?.rumble?.(0.9, 0.5, 240);
    G.bus?.emit?.('actor', { t: 'become', kind: this.kind, x: X, z: Z, actor: N });
  }
  /** he does something else now (a clip that starts here) */
  act(name) {
    this.ne.action = name;
    this.since = this.t;
  }
  dispose() {
    const L = this.G.actors?.fires,
      i = L ? L.indexOf(this.lamp) : -1;
    if (i >= 0) L.splice(i, 1);
    this.ok?.();
    this.ok = null;
    if (![...this.V.actors.values(), ...this.V.husks].includes(this.P)) this.P.dispose();
    this.extra?.dispose();
    this.scarf?.dispose();
  }
}
