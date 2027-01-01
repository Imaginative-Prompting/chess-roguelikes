// The camera of a fight. From the south, looking north. It leads a little, it feels every blow, it never makes you search.
import { clamp, lerp, hides, victoryView } from './sim/util.js';

export const LEAD = { t: 0.22, m: 1.6, d: 0.9 }; // the camera looks ahead of him: seconds, at most metres, and a little air
const FAR = 40; // both in opposite corners of the hall: so far away the camera goes for a king
const smooth5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const BESIDE = { p: 2.7, b: 2.95, n: 3.2, q: 3.3, r: 3.6 }; // so far beside you stands the lens in the first picture of a king
// a spring without swing: it starts softly and arrives softly, whatever the target does
export class Soft {
  constructor(x = 0) {
    this.x = x;
    this.v = 0;
  }
  to(t, w, dt) {
    const e = Math.exp(-w * dt),
      d = this.x - t,
      q = (this.v + w * d) * dt;
    this.x = t + (d + q) * e;
    this.v = (this.v - w * q) * e;
    return this.x;
  }
}
export class FightCam {
  constructor(sim, o = {}) {
    this.S = sim;
    this.o = o;
    this.pitch = this.pitch0 = 0.78;
    this.dist = 14;
    this.x = 0;
    this.z = 0;
    this.kx = 0;
    this.kz = 0;
    this.vx = 0;
    this.vz = 0;
    this.punch = 0;
    this.pv = 0;
    this.yaw = 0;
    this.kill = 0;
    this.killAt = null;
    this.focus = 0;
    this.fov = 33;
    this.aspect = 1.777;
    this.ox = 0;
    this.oz = 0;
    this.boss = sim.boss || null;
    if (this.boss) {
      this.pitch = this.pitch0 = 0.8;
      this.intro = 0;
    }
    this.F = { rx: 0, rz: 0, height: 2, wide: 0, air: 0 };
    this.sx = new Soft();
    this.sz = new Soft();
    this.sd = new Soft(14);
    this.sp = new Soft(this.pitch0);
    this.fx = new Soft();
    this.fz = new Soft();
    this.sy = new Soft();
    this.rise = 0;
    this.lx = this.lz = 0;
    this.wide = 0;
    this.south = 0;
    this.out = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 33, roll: 0 };
    this.snap();
  }
  // The smallest distance at which both fighters are inside the safe frame: not under the life bar on top, not under the HUD below.
  // The first picture of a boss: from behind you, near the ground. That is how big he is
  low(o) {
    const S = this.S,
      h = S.hero,
      k = this.boss.e,
      t = this.intro,
      e = t < 1.05 ? 0 : t > 2.75 ? 1 : (t - 1.05) / 1.7,
      a = 1 - e * e * e * (e * (e * 6 - 15) + 10);
    if (a <= 0) return;
    // over the shoulder he does NOT stand behind, chosen once (the castled king leaps across during this picture), the wider you are the further aside: nobody hides a king.
    // The look goes along with him, but only as far as you stay in the picture
    // (and it follows him on a spring: when he darts off or is everywhere at once, it does not jerk along)
    const [hx, hz] = this.beside0 ? this.beside0.map((q) => q.x) : [h.rx, h.rz],
      s = (this.shoulder ??= k.x > hx ? -1 : 1),
      off = BESIDE[h.kind] || 3,
      push = t * 0.35,
      cx = hx + s * off,
      cy = 1.25 + t * 0.1,
      cz = hz + 5.6 - push,
      r = (cz - hz) / Math.max(8, cz - k.z),
      tx = hx + s * Math.min(s * (k.x - hx) * 0.72, (2.5 - off * (1 - r)) / r),
      ty = 4.9 + t * 0.12,
      tz = k.z;
    o.x = lerp(o.x, cx, a);
    o.y = lerp(o.y, cy, a);
    o.z = lerp(o.z, cz, a);
    o.tx = lerp(o.tx, tx, a);
    o.ty = lerp(o.ty, ty, a);
    o.tz = lerp(o.tz, tz, a);
    o.fov = lerp(o.fov, this.aspect < 1.6 ? (Math.atan(0.614 / Math.max(1.3, this.aspect)) * 360) / Math.PI : 42, a); // (a narrower window sees as far to both sides as 16:10)
  }
  want() {
    const S = this.S,
      h = S.hero,
      f0 = this.boss?.e.offer ? this.boss.e : this.whom(h),
      f = f0 && this.ghost(f0),
      w = this.W || (this.W = { x: 0, z: 0, d: 15 });
    const T = Math.tan((this.fov * Math.PI) / 360),
      sp = Math.sin(this.pitch),
      cp = Math.cos(this.pitch);
    const big = f && f.height > 5,
      MIN = big ? 18.5 : 10.8,
      TOP = big ? 0.9 : 0.6,
      LOW = 0.5,
      SIDE = this.aspect * 0.74;
    this.relax = this.flat = 0;
    if (!this.show) this.south = 0;
    {
      const U = h.mv?.name === 'brilliant' && h.st0;
      const T = U && (U.T || (h.kind === 'n' && (big || h.phase !== 'recover') ? f0 : null));
      this.show = T ? { x: T.rx, z: T.rz } : null;
    }
    const land = h.mv?.name === 'enter' ? h.land : f0?.mv?.name === 'enter' && !this.boss ? h : null;
    this.entering = !!land;
    if (land) {
      w.x = land.rx;
      w.z = land.rz - 0.2;
      w.d = big ? 22 : 10.4;
    } // the opening blow: the camera flies in with the one who comes and is there when it lands
    else if (this.show) {
      w.x = this.show.x;
      const air = h.kind === 'n' && !big;
      w.z = this.show.z + (big ? -0.6 : air ? -0.7 : 0.5);
      w.d = big ? 28 : air ? 19.5 : 18;
      if (air) {
        const ax = h.rx - w.x,
          az = h.rz - this.show.z,
          k = 0.5 * clamp((Math.hypot(ax, az) - 4) / 7);
        w.x += ax * k;
        w.z += az * k;
        w.d = Math.max(
          w.d,
          Math.abs(az) * 1.9,
        ); /* the other one may run away under the leaping horse: as far as he gets, both stay in the picture */
      }
      if (big) {
        this.south = Math.max(this.south, h.rz - 7 - w.z, 0);
        w.z += this.south * 0.75;
        w.d += this.south * 0.8;
      }
    } // a brilliant move: he is everywhere, the camera stands still and watches. If it began far south of a king, it stands further back
    else if (this.blind) {
      w.x = h.rx * 0.9;
      w.z = h.rz * 0.9 - 0.9;
      w.d = this.hear > 0 ? 25 : big ? 19 : 15.5;
    } // blindfolded: it stays with you. Where he is, it doesn't say
    else if (big) this.giant(w, this.soon(h), f, T, sp, cp, f0);
    else if (f) {
      // the hero counts more: far enemies pull the camera, they don't own it
      const H = this.soon(h);
      if (h.carry === f0 && H.run) {
        f.rx += H.rx - h.rx;
        f.rz += H.rz - h.rz;
      }
      /* he runs with him */ const dx = f.rx - H.rx,
        dz = f.rz - H.rz,
        sep = Math.hypot(dx, dz),
        k = 0.5 - clamp((sep - 13) / 26, 0, 0.12);
      let x = H.rx + dx * k,
        z = H.rz + dz * k;
      const up = big ? f.height * 0.94 : f.height + 0.4;
      // the whole floor speaks (his colour burns, her rays turn): the camera steps back and to the middle
      const all =
        !big &&
        (S.rays.length || S.zones.some((q) => q.shape === 'board') || (f0.mv && (f0.mv.name === 'rays' || f0.mv.name === 'colour')));
      if (all) {
        x *= 0.65;
        z *= 0.65;
      }
      // Both must be in the picture, always. Close together: wide margins. Far apart: first the margins give way, then the camera steps back and looks more flatly
      // across the room. TOP and LOW say how high his head and how low his feet may be (-1..1).
      const top = f.rz < H.rz ? f : H,
        bot = top === f ? H : f,
        x0 = x,
        air =
          h.mv && h.leap && (h.phase === 'active' || h.phase === 'windup') && (h.mv.name === 'heavy' || h.mv.name === 'leap') ? 15.5 : 0,
        LO = Math.max(all ? 18.5 : MIN, air);
      const y0 = 0.9 + this.rise,
        hT = (top === f ? up : 2) - y0,
        sepz = bot.rz - top.rz,
        above = (L, d) => (L * T * (d - sp * hT) - cp * hT) / (sp - L * T * cp),
        below = (L, d) => (L * T * (d + sp * y0) - cp * y0) / (sp + L * T * cp);
      const lt = (r) => lerp(TOP, top === f ? 0.84 : 0.79, r),
        lb = (r) => lerp(bot === f ? 0.8 : LOW, bot === f ? 0.92 : 0.62, r),
        far = (r) => {
          const a = lt(r),
            b = lb(r),
            k0 = above(a, 0) + below(b, 0),
            k1 = above(a, 1) + below(b, 1) - k0;
          return (sepz - k0) / k1;
        };
      // he leaps over you: his head stays in the picture on the whole way that is still before him, also at the very top
      const abv = (d, ht) => (0.85 * T * (d - sp * ht) - cp * ht) / (sp - 0.85 * T * cp),
        jump = [];
      if (f.air > 0.4)
        for (const t of [0.25, 0.4, 0.55, 0.7])
          if (f0.phase !== 'active' || t > f0.pt - 0.1)
            jump.push([lerp(f0.leap.z0, f0.leap.z1, t), f.air * 4 * t * (1 - t) + f.height * 0.9 - y0]);
      let r = 0;
      if (far(0) > 22) {
        let a = 0,
          b = 1;
        for (let i = 0; i < 7; i++) {
          r = (a + b) / 2;
          if (far(r) > 22) a = r;
          else b = r;
        }
      }
      this.relax = r;
      let d = LO,
        dy = far(r) + LEAD.d;
      for (const [jz, jh] of jump) {
        const k0 = abv(0, jh) + below(lb(r), 0),
          k1 = abv(1, jh) + below(lb(r), 1) - k0;
        dy = Math.max(dy, Math.min(24, (bot.rz - jz - k0) / k1));
      }
      this.flat = clamp((dy - 22) / 6);
      // to the side; twice, because how far it may go there depends on the distance
      const side = (q, ht, wide) => {
        const n = z - q.rz;
        return (Math.abs(q.rx - x) + wide) / (T * SIDE) - n * cp + ht * sp * 0.55;
      };
      for (let i = 0; i < 2; i++) {
        const lx = clamp(14.0 - d * T * 1.3, 2.5, 9.6);
        x = clamp(x0, -lx, lx);
        d = clamp(Math.max(dy, side(top, hT, top === f ? f.wide : 0), side(bot, 0, bot === f ? f.wide : 0)), LO, 33);
      }
      {
        const lo = bot.rz - below(lb(r), d);
        let hi = top.rz + above(lt(r), d);
        for (const [jz, jh] of jump) hi = Math.min(hi, jz + abv(d, jh));
        z = lo > hi ? (bot === f ? hi : lo) : clamp(z, lo, hi);
      }
      {
        const e = (q, k) => T * this.aspect * (d + (z - q.rz) * cp) * k,
          wt = e(top, 0.86),
          wb = e(bot, 0.86),
          lo = Math.max(top.rx - wt, bot.rx - wb),
          hi = Math.min(top.rx + wt, bot.rx + wb);
        x = lo > hi ? (lo + hi) / 2 : clamp(x, lo, hi);
      }
      if (H.up > 0.4) {
        const nA = z - H.rz,
          yA = (nA * sp + (2.2 + H.up) * cp) / ((d + nA * cp) * T);
        if (yA > 0.8) z -= (((yA - 0.8) * d * T) / sp) * 1.3;
      } // he is in the air: his head stays in the picture
      w.x = x;
      w.z = z;
      w.d = d;
    } else {
      w.x = h.rx;
      w.z = h.rz - 0.8;
      w.d = 12.5;
    }
    if (this.north > 0) {
      const k = Math.min(1, this.north * 2) * 0.75;
      w.z = lerp(w.z, Math.min(w.z, -4.5), k);
      w.d = lerp(w.d, Math.max(w.d, 26), k);
    } // something happens at the far side: look
    if (this.wide > 0) {
      const k = this.wideK(),
        m = f0 ? (h.rz + f0.rz) / 2 : h.rz;
      w.x *= 1 - 0.65 * k;
      w.z = lerp(w.z, clamp(m - 1.2, -6, 1), k);
      w.d = lerp(w.d, Math.max(w.d + 5, 41), k);
    } // something happens all around: the whole hall
    if (this.force) w.d = this.force;
    const lx = clamp((big ? 17.4 : 14.0) - w.d * T * 1.3, 2.5, 9.6);
    w.x = clamp(w.x, -lx, lx);
    w.z = clamp(w.z, big ? -14.5 : -9, 8.2 + (big || !f ? 0 : 1.5 * clamp((Math.max(h.rz, f0.rz) - 9.6) / 1.6) * clamp((17 - w.d) / 4)));
    return w; /* crushed against the near wall: a step further, or he lies under the lower edge */
  }
  // Whom the picture is made for. Beside a king there are others (the rook he castled with, his queen): as long as you fight near him it is he, or his head stands above the picture
  whom(h) {
    const f = this.S.foe && !this.S.foe.dead ? this.S.foe : null,
      K = this.boss?.e;
    if (!K || K === f || K.dead || K.out || this.blind) {
      this.near = false;
      return f;
    }
    const d = Math.hypot(K.rx - h.rx, K.rz - h.rz);
    this.near = d < (this.near ? 12.5 : 9.5) || (K.mv && K.mv.script === 'grab') || !!K.grab;
    return this.near || !f ? K : f;
  }
  // A giant: all of him, his crown below his life bar, and you at his feet. Solved, not guessed: whatever must stay under the upper edge and whatever must stay above the lower one
  // together ask for a distance; the greatest of them is it. Where he can't have both, you count more than his crown.
  giant(w, H, f, T, sp, cp, f0) {
    const y0 = 0.9 + this.rise,
      A = this.aspect,
      cx = f.rx - this.x,
      tall = f.height - y0,
      dep0 = Math.max(12, this.dist + (this.z - f.rz) * cp - tall * sp),
      side = Math.abs(cx) / (dep0 * T * A),
      L = 0.79 + 0.14 * clamp((side - 0.27) / 0.1); // beside the bar he may stand higher
    const top = [
        [f.rz, tall, L],
        [H.rz, 2.2 + (H.up || 0) - y0, 0.8],
      ],
      low = [
        [H.rz, -y0, 0.57],
        [f.rz, -y0, 0.9],
      ],
      run = this.S.ents.find((e) => e.promoRun && !e.dead);
    if (run) low.push([Math.min(run.rz + 2.2, 11.4), -y0, 0.9]);
    {
      const O = this.boss?.e.offer;
      if (O && !O.agreed) low.push([O.z + 1.8, -y0, 0.66]);
    }
    {
      const c = this.boss?.e.stuckIn;
      if (c && !c.gone) low.push([c.z + 0.9, -y0, 0.86]);
    } // a pawn runs for the last row: you must see him, and where he is going. The pawn that holds his blade, too: that is the joke
    // His guard is the one who strikes at you: he belongs into the picture, wherever he is. If that takes the camera too far away, the king's crown gives way, not he
    const g = this.boss?.guard,
      G = g && !g.dead && !g.out && g !== this.S.hero && f0 !== g ? g : null,
      gx = G ? clamp(G.rx + clamp((G.vx || 0) * LEAD.t, -LEAD.m, LEAD.m), -11.8, 11.8) : 0,
      gz = G ? clamp(G.rz + clamp((G.vz || 0) * LEAD.t, -LEAD.m, LEAD.m), -11.8, 11.8) : 0;
    if (G) {
      top.push([gz, G.height * 0.9 - y0, 0.9]);
      low.push([gz, -y0, 0.88]);
    }
    const up = (p, d) => (p[2] * T * d - p[1] * (cp + p[2] * T * sp)) / (sp - p[2] * T * cp),
      dn = (p, d) => (-p[2] * T * d + p[1] * (p[2] * T * sp - cp)) / (sp + p[2] * T * cp);
    const fit = () => {
      let d = 19;
      for (const a of top)
        for (const b of low) {
          const c = a[0] + up(a, 0) - b[0] - dn(b, 0),
            k = (a[2] * T) / (sp - a[2] * T * cp) + (b[2] * T) / (sp + b[2] * T * cp);
          d = Math.max(d, -c / k);
        }
      return d;
    };
    let d = fit();
    if (G && d > 32) {
      let a = 0.35,
        b = 1;
      for (let i = 0; i < 7; i++) {
        const m = (a + b) / 2;
        top[0][1] = tall * m;
        if (fit() > 32) b = m;
        else a = m;
      }
      top[0][1] = tall * a;
      d = fit();
    }
    const room = () => {
      let hi = 1e9,
        lo = -1e9;
      for (const a of top) hi = Math.min(hi, a[0] + up(a, d));
      for (const b of low) lo = Math.max(lo, b[0] + dn(b, d));
      w.z = lo > hi + 0.02 ? H.rz + dn(low[0], d) : lo > hi ? lo : clamp((H.rz + f.rz) * 0.5 + 0.4, lo, hi);
    }; /* (at the distance that just fits, both are the same but for the last digit) */
    for (let i = 0; i < 3; i++) {
      // to the side: he is broad, and on the right hangs the little board: whoever stands far back stays further to the left of it, and the camera steps back
      d = Math.min(d, FAR);
      room();
      const n = w.z - H.rz,
        ht = 2.2 + (H.up || 0) - y0,
        R = 0.76 - 0.17 * clamp(((n * sp + ht * cp) / ((d + n * cp - ht * sp) * T) - 0.34) / 0.12),
        rh = T * A * (d + n * cp),
        rf = T * A * (d + (w.z - f.rz) * cp - tall * 0.5 * sp),
        rg = G ? T * A * (d + (w.z - gz) * cp) : 0,
        lo = Math.max(H.rx - R * rh, f.rx + 1.6 - 0.62 * rf, G ? gx + 0.6 - 0.9 * rg : -99),
        hi = Math.min(H.rx + 0.76 * rh, f.rx - 1.6 + 0.8 * rf, G ? gx - 0.6 + 0.9 * rg : 99);
      w.x = lo > hi ? (lo + hi) / 2 : clamp((H.rx + f.rx) / 2, lo, hi);
      if (lo > hi) d += (lo - hi) / ((0.64 + R) * T * A);
      else break;
    }
    w.d = Math.min(d, FAR);
    return w;
  }
  // the hero, or where his dash or his leap will take him: the camera is on its way before he is
  soon(h) {
    const o = this.HH || (this.HH = { rx: 0, rz: 0 });
    let x = h.rx,
      z = h.rz,
      y = h.ry || 0;
    const D = h.dash,
      L = h.leap;
    o.run = !!h.mv && h.phase === 'active' && h.mv.script === 'charge';
    if (D && D.x0 !== undefined) {
      x = lerp(x, clamp(D.x0 + D.dx * D.d, -11.4, 11.4), 0.85);
      z = lerp(z, clamp(D.z0 + D.dz * D.d, -11.4, 11.4), 0.85);
    } else if (
      h.mv &&
      L &&
      (h.phase === 'active' || h.phase === 'windup') &&
      h.mv.script &&
      L.x1 !== undefined &&
      (h.phase === 'active' ? h.ry > 0.05 : h.mv.name === 'heavy' || h.mv.name === 'leap')
    ) {
      const k = h.phase === 'active' ? 0.8 : 0.45 * h.pt;
      x = lerp(x, L.x1, k);
      z = lerp(z, L.z1, k);
      y = Math.max(y, (h.mv.h || 4) * 0.8 * (h.phase === 'active' ? 1 : h.pt));
    } else if (h.mv && h.phase === 'active' && (h.mv.script === 'line' || (h.mv.through && h.lun))) {
      const r = (h.mv.script === 'line' ? h.lineL - h.lineRun : Math.max(0, h.lun.max - h.lun.run)) * 0.9;
      x = clamp(x - Math.sin(h.yaw) * r, -11.4, 11.4);
      z = clamp(z - Math.cos(h.yaw) * r, -11.4, 11.4);
    } // a queen's line, the pawn's great leap: straight through
    else if (o.run) {
      const m = 11.95 - h.r - (h.carry ? h.carry.r * 2 : 0),
        r = Math.min(3.4, (h.cv || 0) * 0.2);
      x = clamp(x - Math.sin(h.yaw) * r, Math.min(x, -m), Math.max(x, m));
      z = clamp(z - Math.cos(h.yaw) * r, Math.min(z, -m), Math.max(z, m));
    } // a rook runs until something stops him
    else {
      x += clamp((h.vx || 0) * 0.09, -0.8, 0.8);
      z += clamp((h.vz || 0) * 0.09, -0.8, 0.8);
    }
    o.rx = x;
    o.rz = z;
    o.up = y;
    return o;
  }
  // where he is, or where he will be in a moment
  ghost(e) {
    const o = this.F,
      m = e.mv,
      L = e.leap;
    o.rx = e.rx;
    o.rz = e.rz;
    o.height = e.offer ? 6.4 : e.height;
    o.wide = e.height > 5 ? 2.6 : 0;
    o.air = 0;
    if (e.height < 5 && !e.dead) {
      // his dash along a line, his jump back, his charge: the camera knows where it ends as soon as the floor shows it
      const c = m?.script,
        w = e.phase === 'windup',
        on = w || e.phase === 'active';
      let y = 0,
        len = 0,
        k = 0;
      if (on && c === 'foeLine') {
        y = e.yaw;
        len = e.lineL - (w ? 0 : e.lineRun);
        k = w ? 0.65 * e.pt : 1;
      } else if (on && c === 'hop') {
        y = e.hopY;
        len = e.hopL - (w ? 0 : e.hopR);
        k = w ? e.pt : 1;
      } else if (on && c === 'foeCharge') {
        y = e.yaw;
        len = 24;
        k = w ? 0.45 * e.pt : 0.85;
      }
      if (k > 0) {
        o.rx = clamp(e.rx - Math.sin(y) * len, -11, 11);
        o.rz = clamp(e.rz - Math.cos(y) * len, -11, 11);
        o.rx = lerp(e.rx, o.rx, k);
        o.rz = lerp(e.rz, o.rz, k);
      } else {
        const g = LEAD.t;
        o.rx = clamp(e.rx + clamp((e.vx || 0) * g, -LEAD.m, LEAD.m), -11.8, 11.8);
        o.rz = clamp(e.rz + clamp((e.vz || 0) * g, -LEAD.m, LEAD.m), -11.8, 11.8);
      }
    }
    if (m && L && e.height > 5 && m.script === 'kingStep') {
      const k = e.phase === 'windup' ? Math.min(1, e.pt * 1.6) * 0.75 : e.phase === 'active' ? 1 : 1;
      o.rx = lerp(e.rx, L.x1, k);
      o.rz = lerp(e.rz, L.z1, k);
    } else if (
      m &&
      L &&
      e.height < 5 &&
      L.x1 !== undefined &&
      m.script &&
      (e.phase === 'active' || e.phase === 'windup') &&
      (e.ry > 0.05 || e.phase === 'windup')
    ) {
      const k = e.phase === 'active' ? 0.75 : 0.4 * e.pt;
      o.rx = lerp(e.rx, L.x1, k);
      o.rz = lerp(e.rz, L.z1, k);
      if (m.h > 1.5 && L.z0 !== undefined) o.air = m.h * (e.phase === 'active' ? 1 : smooth5(clamp(e.pt * 1.4)));
    }
    return o;
  }
  // the whole hall for a few seconds: first the blow itself, then back, then in again
  look(t) {
    this.wide = this.wideT = t;
  }
  wideK() {
    return this.wide > 0 ? clamp((this.wideT - this.wide - 0.3) * 4) * clamp(this.wide * 1.6) : 0;
  }
  // a giant between you and the camera: it looks from higher up
  over(dt) {
    const S = this.S,
      h = S.hero,
      f = S.foe && !S.foe.dead ? S.foe : null;
    let k = 0;
    if (f && f.height > 5) {
      const q = this.ghost(f),
        dz = q.rz - h.rz,
        dx = Math.abs(q.rx - h.rx);
      k = clamp((dz - 0.5) / 3.5, 0, 1) * clamp((12 - dz) / 4, 0, 1) * clamp((7.5 - dx) / 4, 0, 1);
    }
    const W = this.wideK(),
      to = this.pitch0 + 0.3 * k * (1 - W) - 0.13 * W;
    this.pitch = this.sp.to(to, 3.4, dt);
  }
  snap() {
    const w = this.want();
    this.x = w.x;
    this.z = w.z;
    this.dist = w.d;
    this.sx.v = this.sz.v = this.sd.v = 0;
    this.write();
  }
  // he writes the move down: the picture goes over to him, and from the first second he stands where he will still stand when the cards come: on the left third, his move at his feet.
  // At the eastern wall the camera turns towards the wall, so that he can still be on the left. LEFT: his place, -1..1 of the picture (in a narrow window as many metres from the edge as in a wide one: S4).
  // And when a column or a cupboard would stand before him or before his writing, it goes round as far as it must
  toHero(h) {
    if (!this.killAt) {
      this.killAt = { x: h.rx, z: h.rz, s: 1, big: false, fall: null };
      this.kill = 0;
    } else this.killAt.off = false;
    const H = h.height,
      T = Math.tan((this.fov * Math.PI) / 360),
      nx = clamp(h.rx, -9.4, 9.4),
      nz = Math.min(h.rz + 1.55, 10.7);
    let bc = 1e9;
    for (let i = -3; i <= 7; i++) {
      const g = victoryView(h.rx, h.rz, H, this.aspect, T, i * 0.1),
        [ex, ey, ez] = g.e;
      let v = Math.abs(i) * 0.12 + Math.max(0, Math.abs(ex) - 11.4) * 1.2;
      for (let k = -2; k <= 2; k++) v += hides(this.S.cols, nx + k * 0.9, 0.05, nz, ex, ey, ez);
      for (const y of [0.3, 0.6, 0.95]) v += 1.5 * hides(this.S.cols, h.rx, y * H, h.rz, ex, ey, ez);
      if (v < bc) {
        bc = v;
        this.killAt.go = g;
      }
    }
  }
  /** back from the last blow to the whole room, gently (his scarf comes home) */
  release() {
    if (this.killAt) {
      if (this.shot) this.killAt = null;
      else this.killAt.off = true;
    }
  }
  // he becomes somebody else (S3, actors/become.js): the camera comes to him, low, and goes slowly round while the pieces find their places. H = how tall he will be
  toBecome(h, H) {
    const s = h.rx > 3 ? -1 : 1;
    this.turn = { x: h.rx, z: h.rz, H, t: 0, s, a: { ...this.out } };
  }
  turning(o, rdt) {
    const D = this.turn,
      A = D.a,
      H = D.H;
    D.t += rdt;
    const k = smooth5(clamp(D.t / 0.85)),
      q = clamp(D.t / 2.4),
      yaw = D.s * lerp(0.1, 0.7, smooth5(q)),
      pt = 0.31 - 0.1 * smooth5(q),
      d = 4.7 + H * 1.25 - 1.5 * smooth5(q),
      y = 0.26 + H * 0.47,
      ty = y + this.punch * 0.03;
    o.x = lerp(A.x, D.x + Math.sin(yaw) * Math.cos(pt) * d, k) + this.kx * 0.2;
    o.y = lerp(A.y, y + Math.sin(pt) * d, k) + this.punch * 0.05;
    o.z = lerp(A.z, D.z + Math.cos(yaw) * Math.cos(pt) * d, k);
    o.tx = lerp(A.tx, D.x, k) + this.kx * 0.2;
    o.ty = lerp(A.ty, ty, k);
    o.tz = lerp(A.tz, D.z, k);
    o.fov = lerp(A.fov, 34, k);
    o.roll = 0;
  }
  // somebody who wears your colour comes (sim/favour.js): while the world stands still the camera goes down to the two of you, from the side, so that he can step between; when it goes on it rises again
  toFavour(v) {
    const h = this.S.hero,
      f = v.foe,
      u = v.u,
      gap = f ? Math.hypot(f.rx - h.rx, f.rz - h.rz) : 3,
      tall = f ? Math.max(0, f.height - 2.6) : 0,
      side = Math.abs(u.x) > 0.25 ? Math.sign(u.x) : v.dx >= 0 ? -1 : 1,
      yaw = clamp(-Math.sign(u.z || -1) * side * (0.62 - 0.35 * Math.abs(u.x)), -0.62, 0.62);
    const m = Math.min(gap * 0.5, 2.2);
    this.fav = {
      t: 0,
      k: 0,
      go: false,
      x: h.rx + u.x * m,
      z: h.rz + u.z * m,
      y: 1.15 + tall * 0.33,
      d: 6.3 + gap * 0.45 + tall * 1.35,
      yaw,
      pt: 0.4,
    };
  }
  favouring(o, rdt) {
    const D = this.fav;
    D.t += rdt;
    if (D.go !== false && (D.go -= rdt) <= 0) D.k -= rdt / 0.55;
    else D.k = Math.min(1, D.k + rdt / 0.3);
    if (D.k <= 0) {
      this.fav = null;
      return;
    }
    const k = smooth5(D.k),
      d = D.d - 0.9 * Math.min(1, D.t / 0.9),
      cp = Math.cos(D.pt),
      px = this.kx * 0.25,
      pz = this.kz * 0.25;
    o.x = lerp(o.x, D.x + Math.sin(D.yaw) * cp * d + px, k);
    o.y = lerp(o.y, D.y + Math.sin(D.pt) * d + this.punch * 0.06, k);
    o.z = lerp(o.z, D.z + Math.cos(D.yaw) * cp * d + pz, k);
    o.tx = lerp(o.tx, D.x + px, k);
    o.ty = lerp(o.ty, D.y, k);
    o.tz = lerp(o.tz, D.z + pz, k);
    o.fov = lerp(o.fov, 34, k);
    o.roll = lerp(o.roll || 0, 0, k);
  }
  // THE HOUSE OPENS (world/unfold.js), in two pictures. First from the floor at the south side: the walls fall away from you. Then, when the last one has landed, a cut to the corner,
  // against the morning: he, you, the long shadows of the columns, and behind the stumps they who have been standing there all the time. Then back, and from now on lower than before
  toOpening(k, T) {
    const h = this.S.hero,
      s = Math.abs(k.x) > 1.2 ? -Math.sign(k.x) : h.x > k.x ? 1 : -1;
    this.house = {
      t: 0,
      T,
      cut: Math.max(0.9, T - 3.0),
      out: -1,
      x: s * (3.4 + 0.3 * Math.abs(k.x)),
      k: k.x,
      near: clamp((k.z + 4) / 8),
      b: this.corner(h, k),
    };
    this.pitch0 = 0.56;
    this.sp.x = this.pitch = 0.56;
    this.sp.v = 0;
  }
  // the place for the second picture: he from head to foot, you beside him and not hidden, to the left the west, where the sun stands and the next square lies
  corner(h, k) {
    const F = Math.tan((46 * Math.PI) / 360),
      tall = k.height || 9;
    let best = null,
      bs = 1e9;
    for (const x of [1, 3.5, 6, 8, 10, 12])
      for (const z of [9.4, 11, 13, 15, 17])
        for (const y of [2.6, 3.8, 5])
          for (const yaw of [0.2, 0.35, 0.55, 0.75, 0.95, 1.15])
            for (const w of [-1, 1]) {
              const sn = Math.sin(yaw),
                cs = Math.cos(yaw);
              let c = (z > 15 ? 0.8 : 0) + (x > 10 ? 0.5 : 0);
              for (const q of [0.1, 1]) {
                const [cx, cy, cz] = this.glide({ x, y, z, yaw, w }, q),
                  see = (px, py, pz) => {
                    const dx = px - cx,
                      dz = pz - cz,
                      d = -dx * sn - dz * cs,
                      r = dx * cs - dz * sn;
                    return [r / (d * F * this.aspect), (py - cy) / (d * F) - 0.12, d];
                  }; // yaw: how far it looks to the west of north. It has to be good at the beginning of the glide and at its end
                const K = see(k.x, tall, k.z),
                  K0 = see(k.x, 0, k.z),
                  H = see(h.x, 1, h.z),
                  G = see(-24, 6, 0);
                if (K[2] < 5 || H[2] < 3.5) {
                  c = 1e9;
                  break;
                }
                c +=
                  Math.max(0, Math.abs(K[0]) + 2.7 / (K[2] * F * this.aspect) - 0.74) * 26 +
                  Math.max(0, K[1] - 0.88) * 14 +
                  Math.max(0, -0.92 - K0[1]) * 5 +
                  Math.max(0, Math.abs(H[0]) - 0.58) * 14 +
                  Math.max(0, -0.8 - H[1]) * 8 +
                  Math.max(0, Math.abs(G[0]) - 0.8) * 4 +
                  Math.abs(yaw - 0.8) * 1.2 +
                  Math.max(0, 0.16 - Math.abs(K[0] - H[0])) * (H[2] > K[2] ? 14 : 4) -
                  Math.min(0.5, tall / K[2]) * 1.2;
                if (c >= bs) break;
                for (const q of this.S.cols) {
                  if (q.gone || q.low) continue;
                  const C = see(q.x, 1, q.z),
                    w = (q.r || 1) / (Math.max(0.5, C[2]) * F * this.aspect);
                  if (Math.hypot(q.x - cx, q.z - cz) < (q.r || 1) + 0.8) c += 6;
                  if (C[2] > 0.4 && C[2] < 4.5 && Math.abs(C[0]) < 1 + w) c += 3.5;
                  for (const P of [K, H]) if (C[2] > 0.4 && C[2] < P[2] && Math.abs(C[0] - P[0]) < w + 0.05) c += 2.2;
                }
                for (const hx of [-4.8, 4.8]) {
                  const C = see(hx, 5.4, -4.4),
                    w = 1.9 / (Math.max(0.5, C[2]) * F * this.aspect);
                  if (C[2] > 1 && C[2] < K[2]) c += Math.max(0, w + 0.1 - Math.abs(C[0] - K[0])) * 26;
                }
              } // the crowns of light over the floor: not before his face
              if (c < bs) {
                bs = c;
                best = { x, y, z, yaw, w };
              }
            }
    return best || { x: 8, y: 3.8, z: 9.6, yaw: 0.8, w: 1 };
  }
  glide(B, q) {
    const m = 1.5 * q * (2 - q),
      s = B.w * (q - 0.5) * 0.9,
      sn = Math.sin(B.yaw),
      cs = Math.cos(B.yaw);
    return [B.x - sn * m + cs * s, B.y + 0.35 * q, B.z - cs * m - sn * s];
  }
  openingOver() {
    const D = this.house;
    if (D && D.out < 0) {
      D.out = 0;
      const k = this.boss?.e || this.S.foe;
      if (k && k.z > this.S.hero.z + 1) this.house = null;
    }
  }
  opening(o, rdt) {
    const D = this.house,
      B = D.b,
      s = this.kx * 0.12;
    D.t += rdt;
    if (D.out >= 0) {
      D.out += rdt;
      const e = 1 - smooth5(D.out / 0.95);
      if (e <= 0) {
        this.house = null;
        return;
      }
      o.y = lerp(o.y, o.ty + (o.y - o.ty) * 0.62, e);
      o.x = lerp(o.x, lerp(o.x, o.tx, 0.14), e);
      o.z = lerp(o.z, lerp(o.z, o.tz, 0.14), e);
      return;
    }
    if (D.t < D.cut) {
      const q = smooth5(clamp(D.t / (D.cut + 1.0)));
      o.x = D.x * (1 - 0.35 * q) + s;
      o.y = 2.3 + 1.2 * q + 0.8 * D.near + this.punch * 0.05;
      o.z = 13.3 - 1.2 * q;
      o.tx = D.k * 0.35 + s;
      o.ty = 4.6 + 0.7 * q;
      o.tz = -20;
      o.fov = 45;
      o.roll = 0;
      return;
    }
    const q = clamp((D.t - D.cut) / 3.6),
      P = this.glide(B, q),
      sn = Math.sin(B.yaw),
      cs = Math.cos(B.yaw);
    o.x = P[0] + s;
    o.z = P[2];
    o.y = P[1] + this.punch * 0.05;
    o.tx = o.x - sn * 20;
    o.tz = o.z - cs * 20;
    o.ty = o.y + 20 * Math.tan((46 * Math.PI) / 360) * 0.12;
    o.fov = 46;
    o.roll = 0;
  }
  // HE OFFERS A DRAW (sim/boss.js), in two pictures. First from your side, near the floor: he goes down on his knee, his face comes down into the picture, and in front of it the hand opens.
  // Then, when you stand in it and he lifts you (S3, actors/palm.js): from the side, the two of you face to face, and the picture goes up with you. face() = where his face is, metres of the room
  toOffer(k, O) {
    this.grip = this.fav = null;
    this.deal = { t: 0, out: -1, p: this.vantage(k, O), a: { ...this.out } };
  }
  offerOver() {
    if (this.deal && this.deal.out < 0 && !this.deal.face) this.deal.out = 0;
  }
  toLift(k, O, face) {
    this.grip = this.fav = null;
    this.deal = { t: 0, out: -1, face, w: this.beside(k, O), a: { ...this.out } };
  }
  // HE PICKS YOU UP: with you, up to his face, from the side on which one sees you both; and when you fly, back to the hall
  toGrab(k, face) {
    const h = this.S.hero;
    this.grip = {
      t: 0,
      k: 0,
      go: false,
      face,
      w: this.beside(k, { yaw: k.yaw, x: k.x - Math.sin(k.yaw) * 3, z: k.z - Math.cos(k.yaw) * 3 }, 1),
      x: h.rx,
      y: 1.4,
      z: h.rz,
    };
  }
  grabOver() {
    if (this.grip) this.grip.go = true;
  }
  gripping(o, rdt) {
    const D = this.grip,
      h = this.S.hero;
    D.t += rdt;
    D.k = D.go ? D.k - rdt / 0.42 : Math.min(1, D.k + rdt / 0.46);
    if (D.k <= 0) {
      this.grip = null;
      return;
    }
    if (!D.go) {
      const F = D.face();
      D.x = (h.rx + F.x) / 2;
      D.y = (h.ry + 0.9 + F.y) / 2;
      D.z = (h.rz + F.z) / 2;
    }
    const k = smooth5(D.k),
      d = 9.0 - 0.9 * Math.min(1, D.t / 1.4) + this.punch * 0.25,
      sn = Math.sin(D.w),
      cs = Math.cos(D.w),
      sx = this.kx * 0.2,
      y = Math.max(1.5, D.y - 0.7) + this.punch * 0.05;
    o.x = lerp(o.x, D.x + sn * d + sx, k);
    o.y = lerp(o.y, y, k);
    o.z = lerp(o.z, D.z + cs * d, k);
    o.tx = lerp(o.tx, D.x + sx, k);
    o.ty = lerp(o.ty, D.y, k);
    o.tz = lerp(o.tz, D.z, k);
    o.fov = lerp(o.fov, 36, k);
    o.roll = lerp(o.roll || 0, 0.02 * Math.sin(D.t * 9), k);
  }
  // The last blow has fallen: until he writes his move down (toHero) both are in the picture, whoever won and whoever lies there, however far he has shot from
  both(k) {
    const A = this.killAt,
      h = this.S.hero;
    if (!A || A.big || A.go || h.dead) return;
    if (A.fx === undefined) {
      A.fx = A.x;
      A.fz = A.z;
      A.d = 9.5;
      A.f = 1;
    }
    const T = Math.tan((this.fov * Math.PI) / 360),
      w = 0.32 * A.s,
      dx = h.rx - A.fx,
      dz = h.rz - A.fz,
      sx = Math.abs(dx * Math.cos(w) - dz * Math.sin(w)) / 2,
      sz = Math.abs(dx * Math.sin(w) + dz * Math.cos(w)) / 2; /* (as the camera sees them: it turns a little) */
    const d = clamp(Math.max((sx + 1.5) / (T * this.aspect * 0.76), (sz + 1.1) / 0.27), 9.5, 29);
    A.x += ((h.rx + A.fx) / 2 - A.x) * k;
    A.z += ((h.rz + A.fz) / 2 + 0.3 - A.z) * k;
    A.d += (d - A.d) * k;
  }
  // whatever could stand before the picture: columns, and everybody who stands about
  block(k) {
    return [
      ...this.S.cols.filter((q) => !q.gone && !q.low),
      ...this.S.ents.filter((e) => e !== k && e !== this.S.hero && !e.dead && !e.out).map((e) => ({ x: e.x, z: e.z, r: e.r + 0.5 })),
    ];
  }
  // the place for the first one: his face, the open hand and you, and nobody and no column before them
  vantage(k, O) {
    const h = this.S.hero,
      F = Math.tan((42 * Math.PI) / 360),
      ux = -Math.sin(O.yaw),
      uz = -Math.cos(O.yaw),
      mx = k.x + ux * 2.3,
      mz = k.z + uz * 2.3,
      base = Math.atan2(ux, uz),
      B = this.block(k);
    let best = null,
      bs = 1e9;
    for (let i = -6; i <= 6; i++)
      for (const d of [9.2, 10.4, 11.6])
        for (const y of [1.9, 2.8, 3.8]) {
          const a = i * 0.17,
            w = base + a,
            sn = Math.sin(w),
            cs = Math.cos(w),
            x = mx + sn * d,
            z = mz + cs * d,
            tilt = (2.5 - y) / d,
            see = (px, py, pz) => {
              const dx = px - x,
                dz = pz - z,
                q = -dx * sn - dz * cs;
              return [(dx * cs - dz * sn) / (Math.max(0.3, q) * F * this.aspect), ((py - y) / Math.max(0.3, q) - tilt) / F, q];
            };
          const H = see(h.x, 1, h.z),
            P = see(O.x, 0.5, O.z),
            K = see(k.x + ux, 5.2, k.z + uz),
            lost = H[2] < 2.4 || Math.abs(H[0]) > 0.9 || H[1] < -0.9;
          let c =
            Math.max(0, Math.abs(x) - 11.2) * 6 +
            Math.max(0, z - 13) * 4 +
            Math.max(0, -11 - z) * 6 +
            Math.abs(Math.abs(a) - 0.34) * 0.8 +
            Math.max(0, Math.abs(Math.atan2(sn, cs)) - 0.9) * 2 +
            Math.max(0, -0.74 - P[1]) * 6 +
            (y - 1.9) * 0.12 +
            (d - 9.2) * 0.08 +
            (lost ? (H[2] > 0 && H[2] < 2.4 ? 2.5 : 1.1) : H[2] < P[2] ? Math.max(0, 0.17 - Math.abs(H[0] - P[0])) * 14 : 0);
          for (const q of B) {
            const C = see(q.x, 1, q.z),
              r = q.r || Math.hypot(q.hw, q.hd) * 0.8,
              s = r / (Math.max(0.5, C[2]) * F * this.aspect);
            if (Math.hypot(q.x - x, q.z - z) < r + 0.8) c += 6;
            for (const T of [K, P, H]) if (C[2] > 0.3 && C[2] < T[2] && Math.abs(C[0] - T[0]) < s + 0.06 && !(T === H && lost)) c += 2.4;
          }
          if (c < bs) {
            bs = c;
            best = { x, y, z, w };
          }
        }
    return best;
  }
  // and for the second one: from which side one sees them both. In profile, never from the front (there his fingers hide you), rather from his left (it is his right arm that holds you); and the world has no wall in the south: it looks to the north
  beside(k, O, left = 0) {
    // left: it is his left hand that holds you (S3: actors/grip.js), so the picture comes from his right
    const base = Math.atan2(-Math.sin(O.yaw), -Math.cos(O.yaw)),
      mx = (k.x + O.x) / 2,
      mz = (k.z + O.z) / 2,
      B = [
        ...this.block(k),
        ...this.S.cols.filter((c) => !c.gone && c.trap && !c.trap.topple).map((c) => ({ x: c.trap.x, z: c.trap.z, r: 1.7, up: true })),
      ];
    let best = 0,
      bs = 1e9; // (up there hang chandeliers, cages, sacks)
    for (let i = -7; i <= 7; i++) {
      const a = i * 0.19,
        w = base + a,
        sn = Math.sin(w),
        cs = Math.cos(w),
        x = mx + sn * 9,
        z = mz + cs * 9;
      let c =
        Math.abs(Math.abs(a) - 1.15) * 1.4 +
        (left ? (a > 0 ? 1.2 : 0) : a < 0 ? 0.3 : 0) +
        Math.max(0, Math.abs(x) - 11.3) * 1.6 +
        Math.max(0, z - 13.4) * 1.0 +
        Math.max(0, Math.abs(Math.atan2(sn, cs)) - 1.15) * 5;
      for (const q of B) {
        const ex = q.x - mx,
          ez = q.z - mz,
          r = (q.r || Math.hypot(q.hw, q.hd) * 0.8) + 1.3,
          t = ex * sn + ez * cs;
        if (t < 0.5 || t > 9.6) continue;
        const off = Math.abs(ex * cs - ez * sn);
        if (off < r) c += (1 - off / r) * (q.up ? 5 : 2.4);
      }
      if (c < bs) {
        bs = c;
        best = w;
      }
    }
    return best;
  }
  dealing(o, rdt) {
    const D = this.deal,
      A = D.a,
      s = this.kx * 0.12;
    D.t += rdt;
    if (D.face) {
      const h = this.S.hero,
        F = D.face(),
        hy = h.ry + 0.95,
        top = Math.max(F.y + 1.7, hy + 1.3),
        low = Math.min(F.y - 1.6, h.ry - 0.7),
        L = Math.hypot(h.rx - F.x, h.rz - F.z),
        T = Math.tan((17 * Math.PI) / 180),
        k = smooth5(clamp(D.t / 1.35)),
        d = Math.max(((top - low) * 0.5) / T, ((L + 3.6) * 0.5) / (T * this.aspect)) * (1.06 - 0.1 * smooth5(clamp((D.t - 1.2) / 3))),
        cx = (h.rx + F.x) / 2,
        cz = (h.rz + F.z) / 2,
        cy = (top + low) / 2,
        sn = Math.sin(D.w),
        cs = Math.cos(D.w);
      o.x = lerp(A.x, cx + sn * d, k) + s;
      o.y = lerp(A.y, Math.max(1.6, cy + 0.7), k) + this.punch * 0.04;
      o.z = lerp(A.z, cz + cs * d, k);
      o.tx = lerp(A.tx, cx, k) + s;
      o.ty = lerp(A.ty, cy, k);
      o.tz = lerp(A.tz, cz, k);
      o.fov = lerp(A.fov, 34, k);
      o.roll = 0;
      return;
    }
    let e = 1;
    if (D.out >= 0) {
      D.out += rdt;
      e = 1 - smooth5(clamp(D.out / 1.0));
      if (e <= 0) {
        this.deal = null;
        return;
      }
    }
    const P = D.p,
      k = smooth5(clamp(D.t / 1.2)),
      q = clamp(D.t / 3),
      m = 0.9 * q * (2 - q),
      sn = Math.sin(P.w),
      cs = Math.cos(P.w),
      x = P.x - sn * m,
      z = P.z - cs * m,
      ty = lerp(4.2, 2.5, smooth5(clamp(D.t / 2.1)));
    o.x = lerp(o.x, lerp(A.x, x, k) + s, e);
    o.y = lerp(o.y, lerp(A.y, P.y, k) + this.punch * 0.04, e);
    o.z = lerp(o.z, lerp(A.z, z, k), e);
    o.tx = lerp(o.tx, lerp(A.tx, x - sn * 9, k) + s, e);
    o.ty = lerp(o.ty, lerp(A.ty, ty, k), e);
    o.tz = lerp(o.tz, lerp(A.tz, z - cs * 9, k), e);
    o.fov = lerp(o.fov, lerp(A.fov, 42, k), e);
    o.roll = 0;
  }
  // he jumps up on the fallen king: down with the camera, he against the sky of the room, and nothing stands before him
  toPeak(h, P) {
    const D = (this.peak = { x: P.x, y: P.y, z: P.z, h: h.height, t: 0, w: 0, a: { ...this.out } }),
      to = P.x > 0 ? -0.42 : 0.42,
      B = this.block(null);
    let bs = 1e9;
    for (let i = -16; i <= 16; i++) {
      const w = to + i * 0.1;
      if (Math.abs(w) > 1.2) continue;
      const c = Math.abs(w - to) * 0.8 + this.before(D, w, B);
      if (c < bs) {
        bs = c;
        D.w = w;
      }
    }
  }
  // where the camera stands for that, t seconds after the jump, if it comes from the angle w: it goes on turning slowly, and comes nearer
  peakAt(D, w, t) {
    const yaw = w - Math.sign(w) * 0.14 * Math.min(1, t / 5),
      pitch = 0.13 + 0.0015 * t,
      d = 5.7 + D.h * 0.85 - 0.8 * smooth5(clamp((t - 0.8) / 4)),
      y = D.y + D.h * 0.5;
    return {
      x: D.x + Math.sin(yaw) * Math.cos(pitch) * d,
      y: y + Math.sin(pitch) * d,
      z: D.z + Math.cos(yaw) * Math.cos(pitch) * d,
      at: y,
      yaw,
      d,
    };
  }
  // how much of that picture is hidden by what stands about (B): most of all where he is, and never with the camera in a wall or in a column
  before(D, w, B) {
    let s = 0;
    for (const t of [0.95, 1.4, 5]) {
      const E = this.peakAt(D, w, t),
        sn = Math.sin(E.yaw),
        cs = Math.cos(E.yaw),
        F = Math.tan((17 * Math.PI) / 180) * this.aspect;
      s += Math.max(0, Math.abs(E.x) - 11.2) * 2 + Math.max(0, E.z - 14.5) * 0.5;
      for (const q of B) {
        const x = q.x - E.x,
          z = q.z - E.z,
          r = q.r || Math.hypot(q.hw, q.hd) * 0.85,
          far = -x * sn - z * cs;
        if (Math.hypot(x, z) < r + 0.7) s += 5;
        if (far < 0.3 || far > E.d) continue;
        const m = (x * cs - z * sn) / (far * F),
          b = r / (far * F),
          part = (a) => Math.max(0, Math.min(a, m + b) - Math.max(-a, m - b)) / (2 * a);
        s += part(0.34) * 4 + part(1) * 0.8;
      }
    }
    return s;
  }
  // you have fallen (S3): the camera sinks down to you, wherever the blow has thrown you, and behind you stands the one who did it. body() = {x, y, z} in the room
  toFallen(body, by) {
    this.down = { body, by, t: 0, yaw: null, x: 0, y: 0, z: 0, a: { ...this.out } };
  }
  fallen(o, rdt) {
    const D = this.down,
      p = D.body(),
      b = D.by;
    if (!D.t) {
      D.x = p.x;
      D.y = p.y;
      D.z = p.z;
    }
    D.t += rdt;
    D.x = damp(D.x, p.x, 10, rdt);
    D.y = damp(D.y, Math.max(0.2, p.y), 10, rdt);
    D.z = damp(D.z, p.z, 10, rdt);
    let wx = b ? b.rx - D.x : 0,
      wz = b ? b.rz - D.z : -1;
    const L = Math.hypot(wx, wz) || 1,
      big = b ? clamp((b.height - 1.8) / 7) : 0,
      near = clamp(1.6 - L / 9);
    let to = clamp(Math.atan2(-wx / L, -wz / L), -0.95, 0.95);
    if (D.z > 9) to *= 0.6;
    if (D.x > 9) to = Math.min(to, -0.2);
    else if (D.x < -9) to = Math.max(to, 0.2);
    const A = D.a,
      k = smooth5(clamp(D.t / 1.15)),
      q = Math.min(1, D.t / 4),
      pt = 0.43 - 0.03 * q + 0.04 * big + (D.up || 0),
      d = (5.0 + 4.6 * big - 0.5 * q + Math.min(1.4, L * 0.16)) * (D.in ?? 1),
      m = 0.13 * near,
      T0 = D.x + wx * m,
      T2 = D.z + wz * m,
      T1 = 0.4 + D.y * 0.5 + 1.6 * big;
    const P = this.freeYaw(D, to, d / (D.in ?? 1), wx * m, wz * m);
    D.yaw = D.yaw === null || D.t < 0.2 ? P.a : damp(D.yaw, P.a, 3.2, rdt);
    D.up = D.t < 0.2 ? P.up : damp(D.up, P.up, 3.2, rdt);
    D.in = D.t < 0.2 ? P.in : damp(D.in, P.in, 3.2, rdt);
    const e0 = T0 + Math.sin(D.yaw) * Math.cos(pt) * d,
      e1 = T1 + Math.sin(pt) * d,
      e2 = T2 + Math.cos(D.yaw) * Math.cos(pt) * d;
    o.x = lerp(A.x, e0, k) + this.kx * 0.4;
    o.y = lerp(A.y, e1, k) + this.punch * 0.1;
    o.z = lerp(A.z, e2, k);
    o.tx = lerp(A.tx, T0, k) + this.kx * 0.4;
    o.ty = lerp(A.ty, T1, k);
    o.tz = lerp(A.tz, T2, k);
    o.fov = lerp(A.fov, 33, k);
    o.roll = lerp(A.roll || 0, 0, k);
  }
  // from where nothing stands between the camera and the one who lies there: as near as possible to `to`, and it does not change its mind for a trifle.
  // No column, and nobody who turns his back on the picture, his queen, the helpers, whoever did it, there where their last leap ends: past them, from higher up over their heads, or from nearer by (a king is cut open: view.js hole)
  freeYaw(D, to, d, ox, oz) {
    // ox, oz: how far beside him the picture has its middle
    const F = Math.tan((16.5 * Math.PI) / 180) * this.aspect,
      who = this.S.ents
        .filter((e) => e !== this.S.hero && !e.dead && !e.out)
        .map((e) => {
          const g = this.ghost(e);
          return [g.rx - D.x - ox, g.rz - D.z - oz, e.r + 0.5, e.height * 0.95, e.height > 5 ? 0.3 : 1];
        });
    for (const q of this.S.cols)
      if (!q.gone) who.push([q.x - D.x - ox, q.z - D.z - oz, (q.r || Math.hypot(q.hw, q.hd) * 0.85) + 0.15, q.low ? 1.1 : 9, 1]);
    const cost = ({ a, up, in: n }) => {
      const s = Math.sin(a),
        c = Math.cos(a),
        D0 = d * n,
        l = D0 * Math.cos(0.42 + up),
        y = D0 * Math.sin(0.42 + up),
        x = Math.abs(D.x + ox + s * l),
        z = D.z + oz + c * l,
        th = -ox * s - oz * c,
        mh = (oz * s - ox * c) / ((l - th) * F);
      let v = Math.abs(a - to) * 0.8 + up * 1.4 + (1 - n) * 1.6 + Math.max(0, x - 11.4) * 1.2 + Math.max(0, z - 13.4) * 0.5;
      for (const [ex, ez, r, h, w] of who) {
        const t = ex * s + ez * c;
        if (t < th + 0.3 || t > l + r) continue;
        const far = Math.max(0.3, l - t) * F,
          m = (ex * c - ez * s) / far,
          b = r / far,
          part = (o, q) => Math.max(0, Math.min(o + q, m + b) - Math.max(o - q, m - b)) / (2 * q);
        v += (part(mh, 0.24) * 3 + part(0, 1) * 0.9) * clamp((h - 0.3 - (y * (t - th)) / (l - th)) / 0.6) * w;
      }
      return v;
    };
    let best = { a: to, up: 0, in: 1 },
      bc = cost(best);
    for (let i = -7; i <= 7; i++)
      for (const up of [0, 0.2, 0.4])
        for (const n of [1, 0.72]) {
          const P = { a: i * 0.2, up, in: n },
            v = cost(P);
          if (v < bc) {
            bc = v;
            best = P;
          }
        }
    if (!D.pick || bc < cost(D.pick) - 0.2) D.pick = best;
    return D.pick;
  }
  // a blow pushes the camera the way it goes
  hit(dx, dz, p) {
    this.vx += dx * p;
    this.vz += dz * p;
    this.pv -= p * 0.55;
  }
  zoom(v) {
    this.pv += v;
  }
  // THE LAST BLOW, from near the ground: a hard cut to the place where a photographer would stand (S4: G.photo.place), a slow push, and back again.
  // Nobody has to steer any more, so it costs nothing. p = pose in world metres, at = where the room is
  last(p, at, time = 0.78) {
    this.shot = {
      x: p.x - at.x,
      y: p.y,
      z: p.z - at.z,
      tx: p.tx - at.x,
      ty: p.ty,
      tz: p.tz - at.z,
      fov: p.fov,
      roll: p.roll || 0,
      t: 0,
      T: time,
    };
    this.kill = 0;
  }
  update(dt, rdt) {
    if (this.intro !== undefined) {
      this.intro += rdt;
      const H0 = this.S.hero,
        A = (this.beside0 ||= [new Soft(H0.rx), new Soft(H0.rz)]);
      A[0].to(H0.rx, 12, rdt);
      A[1].to(H0.rz, 12, rdt);
      if (this.intro < 1.05 && (H0.mv || H0.dash)) this.intro = 1.05;
      if (this.intro > 2.8) this.intro = undefined;
    }
    if (this.hear > 0) this.hear -= rdt;
    if (this.north > 0) this.north -= rdt;
    if (this.wide > 0) {
      this.wide -= rdt;
      dt = rdt;
    }
    if (this.boss) this.over(dt);
    const w = this.want();
    if (!this.boss) this.pitch = this.sp.to(this.pitch0 - 0.09 * this.flat + 0.11 * clamp((w.z - 4.5) / 3), 3.4, dt);
    const fm = this.S.foe && !this.S.foe.dead ? this.S.foe : null,
      go = this.show ? 11 : this.entering ? 10 : fm?.mv?.name === 'hop' && !this.blind ? 13 : 9,
      { sx, sz, sd } = this;
    sx.x = this.x;
    sz.x = this.z;
    sd.x = this.dist;
    this.x = sx.to(w.x, go, dt);
    this.z = sz.to(w.z, go, dt);
    this.dist = sd.to(w.d, this.entering ? 7.5 : w.d > this.dist ? 7 : 3.4, dt);
    this.leash(this.S.hero, dt);
    this.rise = this.sy.to((this.S.hero.ry || 0) * 0.55, 15, dt); // it rises with him when he leaps
    // springs run on real time: they still move while everything else stands still
    const k = 210,
      c = 21,
      h = Math.min(rdt, 0.033);
    this.vx += (-k * this.kx - c * this.vx) * h;
    this.vz += (-k * this.kz - c * this.vz) * h;
    this.kx += this.vx * h;
    this.kz += this.vz * h;
    this.pv += (-150 * this.punch - 17 * this.pv) * h;
    this.punch += this.pv * h;
    if (this.shot && (this.shot.t += rdt) >= this.shot.T) {
      this.shot = null;
      if (this.killAt && !this.killAt.fall) {
        this.kill = 1;
        this.both(1);
      }
    }
    if (this.peak) this.peak.t += rdt;
    if (this.killAt && !this.shot) {
      if (!this.killAt.off) this.kill = Math.min(1, this.kill + rdt * 1.5);
      else if ((this.kill -= rdt * 2.2) <= 0) {
        this.kill = 0;
        this.killAt = null;
      }
    }
    this.both(1 - Math.exp(-7 * rdt));
    {
      const A = this.killAt,
        g = A?.go;
      if (g) {
        A.x = damp(A.x, g.x, 6, rdt);
        A.z = damp(A.z, g.z, 6, rdt);
        A.s = damp(A.s, 0, 5, rdt);
        A.w = damp(A.w || 0, g.w, 5, rdt);
        A.y = damp(A.y ?? 1.2, g.y, 5, rdt);
        A.f = damp(A.f ?? 0.8, 1, 5, rdt);
        A.d = damp(A.d ?? 9.5, g.d, 4.5, rdt);
      }
    }
    const H = this.S.hero,
      F = H.riposte > 0 && !this.show ? 1 : 0;
    this.focus = damp(this.focus, F, 9, rdt);
    this.ox = this.fx.to(F ? (H.rx - this.x) * 0.3 : 0, 15, rdt);
    this.oz = this.fz.to(F ? (H.rz - this.z) * 0.3 : 0, 15, rdt);
    this.write();
    if (this.down && !this.shot) this.fallen(this.out, rdt);
    else if (this.turn) this.turning(this.out, rdt);
    else if (this.deal && !this.shot) this.dealing(this.out, rdt);
    else if (!this.shot && (this.grip || this.fav)) {
      if (this.fav) this.favouring(this.out, rdt);
      if (this.grip)
        this.gripping(this.out, rdt); /* one over the other: neither stands still under the other and jumps when that one goes */
    } else if (this.house && !this.shot) this.opening(this.out, rdt);
  }
  // However fast he dashes: the hero never leaves the part of the picture where nothing covers him
  leash(h, dt) {
    if (h.dead || this.killAt || (this.show && h.kind !== 'n')) return;
    const big = (this.boss?.e.offer || (this.S.foe && !this.S.foe.dead && this.S.foe.height > 5)) && !this.blind,
      R = this.relax || 0,
      LO = big ? 0.63 : lerp(0.5, 0.62, R),
      UP = lerp(0.56, 0.79, R);
    const T = Math.tan((this.fov * Math.PI) / 360),
      sp = Math.sin(this.pitch),
      cp = Math.cos(this.pitch),
      d = this.dist + Math.min(0, this.punch) - this.focus * 1.6;
    const low = (m) => (m * T * d) / (sp + m * T * cp),
      top = (m) => (m * T * d) / (sp - m * T * cp),
      n = this.z - h.rz,
      w = (d + n * cp) * T * this.aspect,
      dx = h.rx - this.x;
    const k = 1 - Math.exp(-9 * dt),
      most = 34 * dt,
      soft = (over, hard) => Math.min(most, hard > 0 ? hard + (over - hard) * k : over > 0 ? over * k : 0); // hurried, never a jump
    const vz = (soft(-n - low(LO), -n - low(LO + 0.12)) - soft(n - top(UP), n - top(UP + 0.12))) / (dt || 1),
      vx = Math.abs(dx) > w * 0.72 ? (Math.sign(dx) * soft(Math.abs(dx) - w * 0.72, Math.abs(dx) - w * 0.84)) / (dt || 1) : 0;
    const A = 430 * dt;
    this.lz += clamp(vz - this.lz, -A, A);
    this.lx += clamp(vx - this.lx, -A, A);
    this.z += this.lz * dt;
    this.x += this.lx * dt; // it gathers speed, and loses it again
  }
  write() {
    const o = this.out,
      C = this.shot;
    if (C) {
      const k = (0.075 * C.t) / C.T,
        s = Math.min(1, C.t * 9),
        j = this.kx * 0.05 * (1 - s * 0.5);
      o.x = lerp(C.x, C.tx, k) + j;
      o.y = lerp(C.y, C.ty, k * 0.7) + this.punch * 0.012;
      o.z = lerp(C.z, C.tz, k) + this.kz * 0.05;
      o.tx = C.tx + j;
      o.ty = C.ty;
      o.tz = C.tz;
      o.fov = C.fov;
      o.roll = C.roll;
      return;
    }
    let x = this.x + this.kx,
      z = this.z + this.kz,
      d = this.dist + this.punch - this.focus * 1.6,
      p = this.pitch,
      y = 0.9 + this.rise,
      yaw = this.yaw,
      fov = this.fov - this.focus * 1.5;
    x += this.ox;
    z += this.oz;
    if (this.killAt) {
      const A = this.killAt,
        k = this.kill * this.kill * (3 - 2 * this.kill);
      let D = A.d ?? (A.big ? 22 : 9.5),
        Y = A.y ?? 1.2;
      if (A.fall) {
        let q = clamp((A.fall.at - 0.7) / 1.35);
        q = q * q * (3 - 2 * q);
        D = lerp(27.5, 19.5, q);
        Y = lerp(4.1, 1.3, q);
      } // the king: all of him first, then the camera goes down with him
      x = lerp(x, A.x, k * (A.f ?? 0.8));
      z = lerp(z, A.z, k * (A.f ?? 0.8));
      d = lerp(d, D, k);
      p = lerp(p, 0.6, k);
      y = lerp(y, Y, k);
      yaw += k * (0.32 * A.s + (A.w || 0));
    }
    o.tx = x;
    o.ty = y;
    o.tz = z;
    o.x = x + Math.sin(yaw) * Math.cos(p) * d;
    o.y = y + Math.sin(p) * d;
    o.z = z + Math.cos(yaw) * Math.cos(p) * d;
    o.fov = fov;
    o.roll = this.kx * 0.006;
    if (this.intro !== undefined) this.low(o);
    if (this.peak) {
      const P = this.peak,
        A = P.a,
        k = smooth5(clamp(P.t / 1.25)),
        E = this.peakAt(P, P.w, P.t);
      o.x = lerp(A.x, E.x, k) + this.kx * 0.2;
      o.y = lerp(A.y, E.y, k) + this.punch * 0.06;
      o.z = lerp(A.z, E.z, k);
      o.tx = lerp(A.tx, P.x, k) + this.kx * 0.2;
      o.ty = lerp(A.ty, E.at, k);
      o.tz = lerp(A.tz, P.z, k);
      o.fov = lerp(A.fov, 34, k);
    }
  }
}
