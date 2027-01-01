// ONE BLOW FOR EACH KING THAT ONLY HE HAS. He uses it from his second act on, at most every 14 seconds.
//   I    THE SEALED MOVE   the old one draws his cloak round his lantern. The hall goes dark, he makes two moves nobody sees, and uncovers it with the third.
//                          The marks on the floor stay as bright as ever: the dark takes away the room, never the warning. Strike him hard while he bends over it, and the flame leaps up at him
//   II   THE BLOCKADE      he shuts you in with eight of his stone pawns, then he thrusts through the ring. The pawn behind you holds the blade: he has pinned himself
//   III  THE CROWN         he takes it off and throws it: along the path on the floor, off the walls and back into his hand. Strike it on its way, and it comes down on his own head
import { HALF, TAU, clamp, lerp, smooth, fx, fz, yawOf, wrap, inShape, distToPath } from './util.js';
import { SCRIPTS } from './scripts.js';

export const OWN = { every: 14, first: 8, dark: 1, ring: 3.15, pawns: 8, wide: 2.0, fly: 15.5, r: 0.85, hilt: 8.3, up: 0.4 };
const W = HALF - 0.95;

/** the way of the crown: along yaw, off the walls (two at most) and home */
function crownPath(e, yaw) {
  const pts = [],
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  let x = clamp(e.x + fx(yaw) * 2.0 - c * 1.2, -W, W),
    z = clamp(e.z + fz(yaw) * 2.0 + s * 1.2, -W, W),
    dx = fx(yaw),
    dz = fz(yaw);
  pts.push([x, z]);
  for (let n = 0; n < 2; n++) {
    const tx = Math.abs(dx) < 1e-4 ? 1e9 : ((dx > 0 ? W : -W) - x) / dx,
      tz = Math.abs(dz) < 1e-4 ? 1e9 : ((dz > 0 ? W : -W) - z) / dz,
      t = Math.max(0, Math.min(tx, tz));
    x += dx * t;
    z += dz * t;
    pts.push([x, z]);
    if (tx < tz) dx = -dx;
    else dz = -dz;
    const kx = e.x - x,
      kz = e.z - z,
      al = kx * dx + kz * dz;
    if (al > 0 && Math.abs(kx * dz - kz * dx) < 2.6) break; // it is on its way home already
  }
  const [ax, az] = pts[pts.length - 1],
    L = Math.hypot(e.x - ax, e.z - az) || 1,
    R = e.r * 0.6;
  if (L > R + 0.5) pts.push([e.x - ((e.x - ax) / L) * R, e.z - ((e.z - az) / L) * R]);
  return pts;
}
/** the blade is stuck: his arms are 3.6 m long, so he steps up to his hilt (or back from it), as far as the walls let him. In metres along his yaw */
function hilt(e) {
  const R = HALF - e.r,
    sx = fx(e.yaw),
    sz = fz(e.yaw),
    max = (d) => {
      const s = Math.sign(d);
      let m = Math.abs(d);
      for (const [p, v] of [
        [e.x, sx * s],
        [e.z, sz * s],
      ])
        if (Math.abs(v) > 1e-4) m = Math.min(m, Math.max(0, ((v > 0 ? R : -R) - p) / v));
      return m * s;
    };
  return { d: max(Math.hypot(e.reach.x - e.x, e.reach.z - e.z) - OWN.hilt), k: 0 };
}
const lengths = (pts) => {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return L;
};

/** does anything of yours go through this place right now? (a blow, a leap, a shot. Whoever strikes at what flies towards him hits it, also a breath too early) */
function struckBy(S, x, z, r, near) {
  const h = S.hero,
    m = h.mv;
  if (h.dead || h.held) return false;
  if (m && m.hit && h.phase === 'active' && inShape(m.hit, h.x, h.z, m.hit.back ? wrap(h.yaw + Math.PI) : h.yaw, x, z, r)) return true;
  if (
    m &&
    near &&
    h.phase !== 'recover' &&
    Math.hypot(x - h.x, z - h.z) < r + h.r + 0.5 &&
    Math.abs(wrap(yawOf(x - h.x, z - h.z) - h.yaw)) < 1.25
  )
    return true;
  if (m?.slam && h.phase === 'recover' && h.pT < 0.06 && Math.hypot(x - h.x, z - h.z) < m.slam + r) return true;
  for (const p of S.projs)
    if (p.side === 'w' && !p.dead && !(p.wait > 0) && Math.hypot(p.x - x, p.z - z) < p.r + r) {
      p.dead = true;
      S.emit('projEnd', { proj: p, x: p.x, z: p.z, hit: null });
      S.projs.splice(S.projs.indexOf(p), 1);
      return true;
    }
  return false;
}

// ---------------------------------------------------------------------------------------------------- the crown in the air
class Crown {
  constructor(S, e, pts, tele) {
    this.S = S;
    this.e = e;
    this.pts = pts;
    this.L = lengths(pts);
    this.all = this.L[this.L.length - 1];
    this.s = 0;
    this.leg = 0;
    this.tele = tele;
    this.hits = new Map();
    this.mode = 'fly';
    this.t = 0;
    this.y0 = 6.6;
    this.told = 0;
    const [x, z] = pts[0];
    e.crown = { x, y: this.y0, z, spin: 0, rx: x, ry: this.y0, rz: z, rspin: 0 };
    if (tele) {
      tele.travels = true;
      tele.locked = true;
    }
  }
  at(s) {
    const { pts, L } = this;
    let i = 0;
    while (i < L.length - 2 && s > L[i + 1]) i++;
    const k = clamp((s - L[i]) / (L[i + 1] - L[i] || 1));
    return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), i];
  }
  // in how many seconds is it at this place? (9: not any more)
  when(x, z) {
    if (this.mode !== 'fly') return 9;
    const D = distToPath(x, z, this.pts);
    let b = 9;
    for (let i = this.leg; i + 1 < this.pts.length; i++) {
      const [ax, az] = this.pts[i],
        [cx, cz] = this.pts[i + 1],
        l = this.L[i + 1] - this.L[i] || 1,
        u = clamp(((x - ax) * (cx - ax) + (z - az) * (cz - az)) / (l * l)),
        q = Math.hypot(ax + (cx - ax) * u - x, az + (cz - az) * u - z),
        s = this.L[i] + u * l;
      if (q < OWN.wide / 2 + 0.6 && s > this.s - 0.6) b = Math.min(b, Math.max(0, (s - this.s) / OWN.fly));
    }
    return D.d < 9 ? b : 9;
  }
  end(fired) {
    if (this.tele) {
      this.S.teleEnd(this.tele, fired);
      this.tele = null;
    }
  }
  step(dt) {
    const S = this.S,
      e = this.e,
      C = e.crown,
      h = S.hero;
    if (!C) return true;
    this.t += dt;
    C.qx = C.x;
    C.qy = C.y;
    C.qz = C.z;
    C.qs = C.spin;
    C.spin += dt * (this.mode === 'fly' ? 13 : 24);
    if (this.mode !== 'fly') {
      // struck back at him, or called home
      const k = clamp(this.t / this.T),
        [x0, y0, z0] = this.from,
        hx = e.x + fx(e.yaw) * 0.2,
        hz = e.z + fz(e.yaw) * 0.2,
        hy = e.height * 0.86;
      C.x = lerp(x0, hx, k);
      C.z = lerp(z0, hz, k);
      C.y = lerp(y0, hy, k) + (this.mode === 'home' ? 1.2 : 0.5) * 4 * k * (1 - k);
      if (k < 1) return false;
      const hit = this.mode === 'hit';
      e.crown = null;
      S.emit('crown', { on: hit ? 'hit' : 'home', ent: e, x: hx, y: hy, z: hz });
      if (hit && !e.dead && !S.over) this.lands(hx, hy, hz);
      return true;
    }
    const v = OWN.fly;
    this.s = Math.min(this.all, this.s + v * dt);
    const [x, z, i] = this.at(this.s);
    if (i !== this.leg) {
      this.leg = i;
      for (const [id, got] of this.hits) if (got !== 'hit') this.hits.delete(id);
      /* one throw strikes nobody twice */ const [bx, bz] = this.pts[i];
      S.emit('crown', { on: 'bounce', ent: e, x: bx, y: C.y, z: bz, n: i });
      for (const c of S.cols) if (!c.gone && c.hp < 99 && Math.hypot(c.x - bx, c.z - bz) < 1.4) S.breakCol(c, fx(e.yaw), fz(e.yaw), 3);
    }
    C.x = x;
    C.z = z;
    const left = this.all - this.s;
    C.y = left < 5 ? lerp(e.height * 0.62, 1.15, smooth(left / 5)) : lerp(this.y0, 1.15, smooth(clamp(this.s / 6)));
    if (this.tele) {
      const w = this.when(h.x, h.z);
      this.tele.prog = clamp(this.s / this.all);
      this.tele.left = w;
      if (w < 0.55 && w > 0.1 && this.near !== this.leg + 1 && C.y < 3.4 && S.inTele(this.tele, h.x, h.z, h.r + 0.6)) {
        this.near = this.leg + 1;
        S.emit('crown', { on: 'near', ent: e, left: w, x, y: C.y, z });
      }
      if (w < 0.24 && w > 0.02 && this.told !== this.leg + 1 && S.inTele(this.tele, h.x, h.z, h.r)) {
        this.told = this.leg + 1;
        S.emit('tell', { ent: e, left: w, power: 3, crown: true, x, y: C.y, z });
      }
    }
    if (C.y < 2.9) {
      if (this.s > 1.5 && struckBy(S, x, z, 1.35, true)) {
        this.back();
        return false;
      }
      for (const t of S.ents)
        if (!t.dead && !t.out && t.side === 'w' && t.y < 1.9 && !this.hits.has(t.id) && Math.hypot(t.x - x, t.z - z) < OWN.r + t.r * 0.8) {
          const [a, b] = [this.pts[i], this.pts[i + 1] || this.pts[i]],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            got = S.hurt(e, t, {
              dmg: 25,
              poise: 30,
              pow: 3,
              kb: 3,
              kind: 'blunt',
              dx: (b[0] - a[0]) / l,
              dz: (b[1] - a[1]) / l,
              crown: true,
              x,
              z,
            });
          this.hits.set(t.id, got);
          if (S.over) return true;
        }
      for (const c of S.cols)
        if (!c.gone && !c.low && c.hp < 99 && Math.hypot(c.x - x, c.z - z) < OWN.r + (c.r || Math.min(c.hw, c.hd)) * 0.7)
          S.breakCol(c, (this.pts[i + 1]?.[0] ?? x) - x, (this.pts[i + 1]?.[1] ?? z) - z, 3);
    }
    if (this.s >= this.all) {
      this.end(true);
      e.crown = null;
      S.emit('crown', { on: 'catch', ent: e, x, y: C.y, z });
      S.talk(e, 'crownCatch');
      return true;
    }
    return false;
  }
  // struck in flight: straight back at his head
  back() {
    const S = this.S,
      C = this.e.crown,
      d = Math.hypot(C.x - this.e.x, C.z - this.e.z);
    this.end(false);
    this.mode = 'hit';
    this.t = 0;
    this.from = [C.x, C.y, C.z];
    this.T = clamp(d / 27, 0.2, 0.55);
    S.hero.freeze = Math.max(S.hero.freeze, 0.07);
    S.hero.whiff = false;
    S.gauge = Math.min(1, S.gauge + 0.15);
    S.emit('crown', { on: 'deflect', ent: this.e, x: C.x, y: C.y, z: C.z, time: this.T });
    S.emit('slowmo', { scale: 0.35, time: 240 });
  }
  /** which way to strike so that you meet it (null: it is not coming at you now) */
  meets(h) {
    const C = this.e.crown;
    if (this.mode !== 'fly' || !C || C.y > 3.4 || this.s < 1.5) return null;
    const [bx, bz] = this.pts[this.leg + 1] || this.pts[this.leg],
      dx = C.x - h.x,
      dz = C.z - h.z,
      d = Math.hypot(dx, dz),
      l = Math.hypot(bx - C.x, bz - C.z) || 1,
      to = -(dx * (bx - C.x) + dz * (bz - C.z)) / l;
    return d < 5.2 && to > -1.2 && Math.abs(dx * (bz - C.z) - dz * (bx - C.x)) / l < 3 ? yawOf(dx, dz) : null;
  }
  beam(pts, w) {
    const C = this.e.crown;
    if (this.mode === 'fly' && C && C.y < 2.9 && this.s > 1.5 && distToPath(C.x, C.z, pts).d < w / 2 + 1.4) this.back();
  }
  /** it is over for this throw (he is in check, he fell, the house comes down): it flies home and hurts nobody */
  home(T = 0.3) {
    if (this.mode !== 'fly') return;
    const C = this.e.crown;
    this.end(false);
    this.mode = 'home';
    this.t = 0;
    this.from = [C.x, C.y, C.z];
    this.T = T;
  }
  lands(x, y, z) {
    // ...and down over his eyes
    const S = this.S,
      e = this.e,
      h = S.hero,
      d = Math.hypot(e.x - h.x, e.z - h.z) || 1,
      dx = (e.x - h.x) / d,
      dz = (e.z - h.z) / d;
    S.mark('!!', 'Deflection', e, 0);
    S.emit('slowmo', { scale: 0.3, time: 420 });
    S.hurt({ side: 'w', role: 'support', kind: h.kind, x: h.x, z: h.z }, e, {
      dmg: e.seg * 0.12,
      poise: 0,
      pow: 4,
      kb: 0,
      kind: 'blunt',
      dx,
      dz,
      x,
      y,
      z,
      crown: true,
    });
    if (S.over || e.dead || e.boss.checked) return;
    if (e.mv) S.cancel(e);
    S.stagger(e, null, 2.3);
    e.hat = 1;
    S.talk(e, 'crownHit', true);
  }
}

// ---------------------------------------------------------------------------------------------------- what he does
Object.assign(SCRIPTS, {
  crown: {
    start(S, e, m) {
      this.aim(S, e, m, true);
    },
    aim(S, e, m, first) {
      const y = e.yaw,
        pts = crownPath(e, y);
      if (first) {
        S.emit('crown', { on: 'off', ent: e, time: e.pd });
        S.talk(e, 'crown');
        e.tele2 = S.tele(
          { side: 'b', owner: e, heavy: true, time: e.pd + m.a, shape: 'path', pts, w: OWN.wide, off: 0, travels: true },
          e.x,
          e.z,
          0,
        );
      } else e.tele2.pts = pts;
      e.path = pts;
    },
    windup(S, e, m) {
      const T = e.tele2;
      if (!T) return;
      T.left = Math.max(0.05, e.pd + m.a - e.pT) + Math.max(0, Math.hypot(S.hero.x - e.x, S.hero.z - e.z) - 2) / OWN.fly;
      T.prog = 0.05 * e.pt;
      if (e.pt < m.track) {
        if ((e.aimN = (e.aimN || 0) + 1) % 4 === 0) this.aim(S, e, m);
      } else if (!T.locked) {
        this.aim(S, e, m);
        T.locked = true;
        S.emit('lock', { ent: e, tele: T });
      }
    },
    after(S, e) {
      const B = e.boss,
        T = e.tele2;
      e.tele2 = null;
      B.crown = new Crown(S, e, e.path, T);
      S.emit('crown', { on: 'throw', ent: e, x: e.path[0][0], y: B.crown.y0, z: e.path[0][1] });
    },
    cancel(S, e) {
      if (e.tele2) {
        S.teleEnd(e.tele2, false);
        e.tele2 = null;
      }
    },
  },
  // He draws his cloak round the light
  seal: {
    start(S, e) {
      e.sealHurt = 0;
      S.emit('seal', { on: 'cover', ent: e, time: e.pd });
      S.talk(e, 'seal');
    },
    windup(S, e) {
      if (e.hurt.t < 0.012 && e.hurt !== e.sealH) {
        e.sealH = e.hurt;
        e.sealHurt += e.hurt.power >= 3 ? 2 : 1;
      }
      if (e.sealHurt >= 3 && e.pt > 0.12) this.burn(S, e);
    },
    burn(S, e) {
      S.cancel(e);
      S.emit('seal', { on: 'burn', ent: e, x: e.x, z: e.z });
      S.mark('!!', 'Refutation', e, 0);
      S.gauge = Math.min(1, S.gauge + 0.12);
      S.stagger(e, null, 2.1);
      S.talk(e, 'sealBurn', true);
    },
    fire(S, e) {
      const B = e.boss;
      B.sealT = 9;
      S.emit('seal', { on: 'dark', ent: e });
    },
  },
  // Eight of his pawns come out of the floor around you
  blockade: {
    start(S, e) {
      e.ringAt = null;
    },
    fire(S, e) {
      const h = S.hero,
        B = e.boss,
        L = OWN.ring + 0.95,
        x = clamp(h.x + h.vx * 0.12, -HALF + 1.6, HALF - 1.6),
        z = clamp(h.z + h.vz * 0.12, -HALF + 1.6, HALF - 1.6);
      B.unring();
      B.ring = [];
      const R = B.ring,
        a0 = yawOf(x - e.x, z - e.z);
      B.ringAt = { x, z };
      S.emit('blockade', { on: 'plant', ent: e, x, z, r: L });
      for (let i = 0; i < OWN.pawns; i++) {
        const a = a0 + ((i % 2 ? (i + 1) / 2 : -i / 2) * TAU) / OWN.pawns,
          px = x + fx(a) * OWN.ring,
          pz = z + fz(a) * OWN.ring;
        if (
          Math.max(Math.abs(px), Math.abs(pz)) > HALF - 0.6 ||
          Math.hypot(px - e.x, pz - e.z) < e.r + 1.1 ||
          S.cols.some((c) => !c.gone && c.hp >= 99 && Math.hypot(c.x - px, c.z - pz) < 1.3)
        )
          continue;
        S.trap(e, px, pz, 1.0, 0.62 + 0.035 * i, 9, {
          kind: 'rise',
          kb: 2.2,
          pow: 2,
          then: () => {
            if (B.mated || B.ring !== R || B.checked) return;
            for (const c of S.cols) if (!c.gone && c.hp < 99 && Math.hypot(c.x - px, c.z - pz) < 1.6) S.breakCol(c, 0, 1, 4);
            R.push(S.raise({ x: px, z: pz, r: 0.85, hp: 4, pawn: true }, e));
          },
        });
      }
      B.ringT = S.t + 7.5;
    },
  },
  // Right through it. The lane ends at the pawn behind you, the one that will hold the blade (it stands in a golden ring): those before you burst
  skewer: {
    start(S, e, m) {
      m.hit = { ...m.hit };
      this.look(S, e, m);
    },
    look(S, e, m) {
      // which of the pawns stand in the way of the blade?
      const y = e.yaw,
        L = m.hit.len0 || (m.hit.len0 = m.hit.len),
        G = [];
      for (const c of S.boss.ring || [])
        if (!c.gone) {
          const dx = c.x - e.x,
            dz = c.z - e.z,
            al = dx * fx(y) + dz * fz(y);
          if (al > 1 && al < L + 0.6 && Math.abs(dx * fz(y) - dz * fx(y)) < m.hit.w / 2 + c.r * 0.55) G.push([al, c]);
        }
      const H = S.hero,
        ah = (H.x - e.x) * fx(y) + (H.z - e.z) * fz(y);
      G.sort((a, b) => a[0] - b[0]);
      const g = G.find((q) => q[0] > ah + 0.3);
      e.through = G.map((q) => q[1]);
      e.holds = g ? g[1] : null;
      m.hit.len = g ? g[0] - m.hit.off : L;
      if (e.tele) e.tele.len = m.hit.len;
      const c = e.holds,
        T = e.tele3;
      if (T && (!c || T.of !== c)) {
        S.teleEnd(T, false);
        e.tele3 = null;
      }
      if (c && !e.tele3) {
        e.tele3 = S.tele({ side: 'w', owner: null, heavy: false, time: 2, shape: 'circle', r: 1.25, off: 0, hold: true }, c.x, c.z, 0);
        e.tele3.of = c;
      }
    },
    windup(S, e, m) {
      if (e.tele && !e.tele.locked) this.look(S, e, m);
      else if (e.holds?.gone || e.through?.some((c) => c.gone)) this.look(S, e, m);
      if (e.tele3) e.tele3.prog = e.pt;
    },
    fire(S, e, m) {
      if (e.tele3) {
        S.teleEnd(e.tele3, !!e.holds);
        e.tele3 = null;
      }
      for (const c of e.through || []) if (c !== e.holds && !c.gone) S.breakCol(c, fx(e.yaw), fz(e.yaw), 4);
      const L = m.hit.off + m.hit.len;
      e.reach = { x: e.x + fx(e.yaw) * L, z: e.z + fz(e.yaw) * L, r: 0.5, y: 1.35 };
    },
    after(S, e, m) {
      const c = e.holds;
      if (c && !c.gone) {
        e.stuckIn = c;
        e.toHilt = hilt(e);
        S.emit('stuck', { on: 'in', ent: e, id: c.id, x: c.x, z: c.z, time: 2.4 });
        S.stagger(e, null, 2.4);
        e.action = 'stuck';
        S.mark('!!', 'Absolute pin', e, 0);
        S.talk(e, 'stuck', true);
      } else {
        e.boss.free1 = true;
      }
    },
    cancel(S, e) {
      if (e.tele3) {
        S.teleEnd(e.tele3, false);
        e.tele3 = null;
      }
    },
  },
  // it comes loose, and the pawn with it
  unstick: {
    fire(S, e) {
      const c = e.stuckIn;
      e.stuckIn = null;
      e.reach = null;
      S.emit('stuck', { on: 'out', ent: e, x: c?.x ?? e.x, z: c?.z ?? e.z });
      if (c && !c.gone) S.breakCol(c, -fx(e.yaw), -fz(e.yaw), 4);
    },
  },
});

/** once in every step: lantern, ring, crown (Boss.step) */
export function stepOwn(S, B, dt) {
  const e = B.e;
  if (e.unseal && (!e.mv || e.fired)) {
    e.unseal = false;
    B.light();
  } // he uncovers it with the blow itself
  if (B.sealT > 0) {
    B.sealT -= dt;
    if (B.sealT <= 0 || S.over || B.mated || B.checked || e.stag > 0) {
      B.sealT = 1e-6;
      B.light();
    }
  }
  const to = B.sealT > 0 ? 1 : 0;
  if ((e.sealed || 0) !== to) e.sealed = to ? Math.min(1, (e.sealed || 0) + dt / 0.28) : Math.max(0, (e.sealed || 0) - dt / 0.16);
  if (B.crown) {
    if ((B.checked || B.mated || S.over || S.sceneT > 0) && B.crown.mode === 'fly') B.crown.home(B.mated ? 0.12 : 0.3);
    if (B.crown.step(dt)) {
      B.crown.end?.(false);
      B.crown = null;
      e.crown = null;
    }
  }
  if (e.hat) {
    if (e.stag <= 0) e.hat = 0;
    else if (e.hat === 1 && e.at >= 1) {
      e.hat = 2;
      S.emit('crown', { on: 'miss', ent: e, x: e.x, y: e.height * 0.7, z: e.z });
    }
  } // (blind, he strikes at the empty air: S3's clip)
  if (B.ring && ((S.t > B.ringT && !e.stuckIn && e.mv?.name !== 'skewer') || B.checked || B.mated)) B.unring();
  if (e.stuckIn && (B.checked || B.mated || S.over)) {
    e.stuckIn = null;
    e.reach = null;
  }
  if (!e.stuckIn) e.toHilt = null;
  if (e.stuckIn) {
    if (e.stag > 0) {
      if (e.toHilt) {
        const g = e.toHilt,
          k = smooth(clamp(e.at / OWN.up));
        e.x += fx(e.yaw) * g.d * (k - g.k);
        e.z += fz(e.yaw) * g.d * (k - g.k);
        g.k = k;
        if (k >= 1) {
          e.toHilt = null;
          if (Math.abs(g.d) > 0.5) S.emit('step', { ent: e, weight: e.mass, x: e.x, z: e.z });
        }
      }
      const n = Math.floor(e.at / 0.45);
      if (n !== e.tug) {
        e.tug = n;
        if (n) S.emit('stuck', { on: 'tug', ent: e, id: e.stuckIn.id, n, x: e.stuckIn.x, z: e.stuckIn.z });
      }
      if (e.action === 'stagger') e.action = 'stuck';
      if (e.stuckIn.gone) {
        e.stuckIn = null;
        e.reach = null;
        S.emit('stuck', { on: 'out', ent: e, x: e.x, z: e.z });
        e.stag = Math.min(e.stag, 0.9);
        e.action = 'stagger';
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------- when he does it (boss.js: SAY)
const ready = (c, lv) =>
  c.lv === lv &&
  (c.B.force ||
    (c.S.patient && !c.B.ownN && c.S.t > 6) ||
    (c.S.t > OWN.first && c.S.t - (c.B.ownT ?? -99) > OWN.every && !(c.S.stageT > 0))); // (force: films and tests want to see it now)
const first = (c, w) => (c.B.force || (c.S.patient && !c.B.ownN) ? 1e6 : c.B.ownN ? w : w * 3); // everybody shall see it once
const said = (c) => {
  c.B.force = false;
  c.B.ownT = c.S.t;
  c.B.ownN = (c.B.ownN || 0) + 1;
};
export const OWNSAY = {
  sealed: [
    (c) => (ready(c, 1) && !c.S.blind && (c.ph > 0 || c.S.t > 16 || c.B.force) ? first(c, 5) : 0),
    function* (c, A, S, e) {
      const B = c.B,
        n = B.ownN || 0;
      said(c);
      yield* c.h.act('seal', { w: n ? 0.95 : 1.15 });
      if (!(B.sealT > 0)) return;
      B.ownT = S.t;
      yield* c.h.wait(0.25);
      for (let i = 0; i < 2 && B.sealT > 0; i++) {
        e.dest = B.behind(i);
        yield* c.h.act('step', { w: 0.82, a: 0.34, r: 0.22, quiet: true });
        if (B.sealT > 0) yield* c.h.watch(n ? 0.12 : 0.3);
      }
      if (!(B.sealT > 0)) return;
      const d = c.h.d(),
        last = d < 1.6 ? 'stomp' : d < 7 && c.h.R() < 0.6 ? 'sweep' : 'slam';
      S.begin(e, e.moves[last], null, { w: 1.0 });
      e.unseal = true;
      do yield;
      while (e.mv);
    },
  ],
  blockade: [
    (c) => (ready(c, 2) && c.d < 8.5 && Math.max(Math.abs(c.S.hero.x), Math.abs(c.S.hero.z)) < 8.8 ? first(c, 5) : 0),
    function* (c, A, S, e) {
      const B = c.B;
      said(c);
      S.talk(e, 'block', true);
      yield* c.h.act('block');
      yield* c.h.watch(0.42);
      if (!B.ring) return;
      S.talk(e, 'skewer');
      yield* c.h.act('skewer', { w: 1.12 });
      if (B.free1) {
        B.free1 = false;
        yield* A('back', 1, 1.2);
      }
    },
  ],
  crown: [
    (c) => (ready(c, 3) && c.d > 1 && !c.B.crown ? first(c, 5) : 0),
    function* (c, A, S, e) {
      const B = c.B;
      said(c);
      yield* c.h.act('crown', { w: 1.15 });
      const near = c.h.d() < 1.8;
      if (c.end && c.h.d() < 6) yield* A('sweep', 1, 0.3);
      else if (near && c.hot) yield* A('stomp', 1, 0.3);
      for (let s = 0; B.crown && s < 4; s += 1 / 120) {
        const C = B.crown;
        if (C.mode === 'fly' && C.all - C.s < OWN.fly * 0.34) {
          yield* c.h.act('catch');
          break;
        }
        const q = e.crown;
        if (q) c.h.look(yawOf(q.x - e.x, q.z - e.z), 0.55);
        yield;
      }
    },
  ],
};
export const OWNFIRST = { sealed: 'seal', blockade: 'block', crown: 'crown' };
