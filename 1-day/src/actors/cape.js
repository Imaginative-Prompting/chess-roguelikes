// Heavy felt and light ribbons: a small grid of points (Verlet), pinned to the body, pushed by movement and kept out of it by capsules.
// Cape = what everybody wears on his back. Scarf = what only you wear, whatever piece you are: two ribbons behind a knot.
// A Scarf with {trophy: true} is yours too, but somebody took it: dirty, torn, one ribbon ripped off, tied to his weapon like a flag. When he is beaten it comes loose and flies home (fly).
import * as THREE from 'three';
import { qrot, clamp } from './rig.js';
import { clothMaterial, cleanse, Skin } from './cloth.js';
import { growth } from './bands.js';
import { followCloth, forget } from './motion.js';
const _p = new Float32Array(9),
  ZERO = [0, 0, 0];
const CAPS = [
  ['hips', 'chest', 0.155],
  ['legR', 'shinR', 0.095],
  ['legL', 'shinL', 0.095],
  ['shinR', 'footR', 0.075],
  ['shinL', 'footL', 0.075],
  ['armR', 'foreR', 0.07],
  ['armL', 'foreL', 0.07],
];

export class Cape {
  constructor(G, actor, o, { torn = 0 } = {}) {
    this.A = actor;
    this.o = o;
    const S = (this.S = actor.scale),
      W = (this.W = o.cols),
      H = (this.H = o.rows),
      n = W * H;
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    this.init = false;
    this.freeT = -1;
    this.rl = (o.len / (H - 1)) * S;
    this.rw = new Float32Array(H);
    for (let j = 0; j < H; j++) {
      const k = j / (H - 1);
      this.rw[j] = ((o.w * (1 + ((o.flare || 1) - 1) * k)) / Math.max(1, W - 1)) * S;
    }
    this.t = Math.random() * 9;
    this.b = actor.id[o.bone];
    this.wind = 1;
    this.drag = 2.6;
    this.grav = 17;
    this.carry = o.carry ?? 0.42;
    this.caps = (o.caps || CAPS).map(([a, b, r]) => [actor.id[a], actor.id[b], r]).filter((c) => c[0] !== undefined && c[1] !== undefined);
    if (actor.id.head !== undefined && o.head !== 0)
      this.caps.push([actor.id.neck, actor.id.head, o.head || (0.13 * actor.model.size) / 1.75]);
    if (actor.slats.length) {
      const M = actor.model.meta.skirt;
      this.caps.push([actor.id.hips, -1, o.skirt || 0.215]);
      this.rear = actor.slats.filter((s) => s.cz > 0.7);
      this.sl = M.len;
      this.sf = (M.flare * Math.PI) / 180;
      this.sr = M.r;
      this.hinge = actor.bind[actor.slats[0].b * 3 + 1] - actor.bind[actor.id.hips * 3 + 1];
    }
    this.build(G, torn);
  }
  build(G, torn) {
    const { o, S, W, H, A } = this,
      k = (A.model.size / 1.75) * S;
    this.mat = clothMaterial(G, {
      side: A.side,
      look: o.look,
      merlon: o.merlon,
      dirt: o.dirt,
      see: A.kind === 'k',
      size: k,
      torn: o.torn ?? torn,
      hem: o.hem,
    });
    this.skin = new Skin(W, H, {
      len: o.len * S,
      w0: o.w * S,
      w1: o.w * o.flare * S,
      folds: o.folds || 4.4,
      amp: o.amp ?? 1,
      su: o.su || 3,
      sv: o.sv || 2,
    });
    this.g = this.skin.g;
    this.add();
  }
  add() {
    this.mesh = new THREE.Mesh(this.g, this.mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.A.root.add(this.mesh);
    followCloth(this.G || this.A.G, this.mesh, this.g, this.g.attributes.position);
  }
  // point of the body -> room
  room(o, i, x, y, z) {
    const A = this.A,
      r = A.root.position,
      S = this.S,
      c = Math.cos(A.ry),
      s = Math.sin(A.ry);
    x *= S;
    y *= S;
    z *= S;
    o[i] = r.x + c * x + s * z;
    o[i + 1] = r.y + y;
    o[i + 2] = r.z - s * x + c * z;
  }
  pin(i, out, k) {
    const { A, o, b } = this,
      u = i / (this.W - 1) - 0.5,
      bx = A.bind[b * 3],
      by = A.bind[b * 3 + 1],
      bz = A.bind[b * 3 + 2];
    const cur = o.curve ?? 0.1;
    let x = o.at[0] + u * o.w,
      y = o.at[1] - (o.sag ?? 0.02) * (4 * u * u),
      z = o.at[2] - cur * 4 * u * u;
    const w = this.wrapK || 0;
    if (w > 0 && o.wrap) {
      // drawn round him: every point slides round his shoulders over the left one to the front (a = angle, 0 behind, 90 left, 180 before him)
      const R = o.wrap,
        e = w * w * (3 - 2 * w),
        a0 = Math.atan2(-x, z),
        a1 = (R.to[0] + (R.to[1] - R.to[0]) * (0.5 - u)) * 0.0174533,
        a = a0 + (a1 - a0) * e,
        s = Math.sin(a),
        c = Math.cos(a),
        r0 = Math.hypot(x, z),
        r1 = 1 / Math.hypot(s / R.rx, c / R.rz),
        r = r0 + (r1 - r0) * e,
        y1 = R.y - R.dip * s * s - R.fall * Math.max(0, -c);
      x = -s * r;
      z = c * r;
      y += (y1 - y) * e;
    }
    qrot(_p, 0, A.Q, b * 4, x - bx, y - by, z - bz, A.P[b * 3], A.P[b * 3 + 1], A.P[b * 3 + 2]);
    this.room(out, k, _p[0], _p[1], _p[2]);
  }
  start() {
    const { A, W, H, p, q, S } = this;
    for (let i = 0; i < W; i++) {
      this.pin(i, p, i * 3);
      for (let j = 1; j < H; j++) {
        const a = (j * W + i) * 3;
        const u = W > 1 ? i / (W - 1) - 0.5 : 0;
        p[a] = p[i * 3] + Math.sin(A.ry) * 0.05 * j * S + Math.cos(A.ry) * u * 0.02 * j;
        p[a + 1] = p[i * 3 + 1] - this.rl * j * 0.98;
        p[a + 2] = p[i * 3 + 2] + Math.cos(A.ry) * 0.05 * j * S;
      }
    }
    q.set(p);
    this.init = true;
  }
  update(dt) {
    const { A } = this;
    if (A.root.visible === false || this.off) {
      this.init = false;
      this.mesh.visible = !this.off;
      return;
    }
    this.mesh.visible = !this.gone;
    if (!this.init) {
      this.start();
      this.rx = undefined;
    } // wherever he was before: nothing pulls at it
    this.simulate(dt);
    this.draw();
  }
  simulate(dt) {
    const { A, W, H, p, q, S, loose } = this,
      n = W * H;
    // the cloth is carried along: only a part of a dash and hardly anything of a leap pulls at it (otherwise it lands on his head)
    {
      const r = A.root.position;
      if (this.rx !== undefined && this.freeT < 0) {
        const dx = (r.x - this.rx) * this.carry,
          dy = (r.y - this.ry) * 0.92,
          dz = (r.z - this.rz) * this.carry;
        if (dx || dy || dz)
          for (let i = W; i < n; i++) {
            const a = i * 3;
            p[a] += dx;
            p[a + 1] += dy;
            p[a + 2] += dz;
            q[a] += dx;
            q[a + 1] += dy;
            q[a + 2] += dz;
          }
      }
      this.rx = r.x;
      this.ry = r.y;
      this.rz = r.z;
    }
    if (this.o.wrap && this.freeT < 0) this.slide();
    this.t += dt;
    const pinned = this.freeT < 0;
    if (!pinned) this.freeT += dt;
    dt = Math.min(dt, 0.034);
    const sub = dt > 0.02 ? 3 : dt > 0 ? 2 : 0,
      h = sub ? dt / sub : 0;
    const fl = A.root.position.y > 0.3 ? -1e3 : A.root.position.y + 0.012;
    const cv = this.capV || (this.capV = new Float32Array(this.caps.length * 7));
    this.caps.forEach(([a, b, r], i) => {
      if (b < 0) {
        if (A.dead && !A.limp) {
          cv[i * 7 + 6] = 0;
          return;
        }
        const h = a * 3;
        let an = 0;
        for (const s of this.rear) an = Math.max(an, s.a);
        an += this.sf;
        const L = this.sl * 0.96,
          y1 = this.hinge - L * Math.cos(an),
          z1 = Math.max(0, this.sr + L * Math.sin(an) + 0.03 - r);
        qrot(_p, 0, A.Q, a * 4, 0, y1, z1, A.P[h], A.P[h + 1], A.P[h + 2]);
        qrot(_p, 3, A.Q, a * 4, 0, this.hinge, Math.max(0, this.sr + 0.03 - r), A.P[h], A.P[h + 1], A.P[h + 2]);
        this.room(cv, i * 7, _p[3], _p[4], _p[5]);
        this.room(cv, i * 7 + 3, _p[0], _p[1], _p[2]);
        cv[i * 7 + 6] = r * S;
        return;
      }
      if (A.dead && !A.limp) {
        cv[i * 7 + 6] = 0;
        return;
      }
      this.room(cv, i * 7, A.P[a * 3], A.P[a * 3 + 1], A.P[a * 3 + 2]);
      this.room(cv, i * 7 + 3, A.P[b * 3], A.P[b * 3 + 1], A.P[b * 3 + 2]);
      cv[i * 7 + 6] = r * S;
    });
    // the coat itself: a cone whose opening changes with every slat
    let coat = null;
    if (this.rear && !A.dead) {
      coat = this.ct || (this.ct = new Float32Array(8));
      const h = A.id.hips;
      this.room(coat, 0, A.P[h * 3], A.P[h * 3 + 1] + this.hinge, A.P[h * 3 + 2]);
      qrot(_p, 0, A.Q, h * 4, 1, 0, 0);
      const l = Math.hypot(_p[0], _p[2]) || 1,
        X = _p[0] / l,
        Z = _p[2] / l,
        c = Math.cos(A.ry),
        sn = Math.sin(A.ry);
      coat[3] = c * X + sn * Z;
      coat[4] = -sn * X + c * Z;
    }
    const fv = loose && pinned ? this.flutter() : null,
      br = this.gust ? this.breeze() : ZERO;
    // The air brakes with the square of the speed: from 8 m/s on it holds the cloth back, or in a dash its own swing would carry it past him. And p - q is the way of the LAST step: when time slows down it must become as short as this one (hr)
    const US = Math.sqrt(S),
      wr = this.o.wrap ? this.wrapK || 0 : 0,
      arc = wr ? ((this.o.wrap.to[1] - this.o.wrap.to[0]) * 0.0174533 * (this.o.wrap.in[0] + 0.03) * S) / (W - 1) : 0; // drawn round him it has no folds left: as wide as the way round
    for (let s = 0; s < sub; s++) {
      const hr = this.h0 > 0 ? Math.min(3, h / this.h0) : 1;
      this.h0 = h;
      const dr0 = Math.exp(-(this.drag + 7 * (this.wrapK || 0)) * h) * hr,
        gr = -this.grav * h * h * Math.sqrt(S),
        wx = Math.sin(this.t * 1.3) * 0.5 + Math.sin(this.t * 3.1) * 0.25,
        wz = Math.cos(this.t * 0.9) * 0.4;
      for (let i = pinned ? W : 0; i < n; i++) {
        const a = i * 3,
          ex = p[a] - q[a],
          ey = p[a + 1] - q[a + 1],
          ez = p[a + 2] - q[a + 2],
          sp = (Math.sqrt(ex * ex + ey * ey + ez * ez) * hr) / h - 8 * US,
          dr = sp > 0 ? dr0 / (1 + ((2.5 * sp) / US) * h) : dr0,
          vx = ex * dr,
          vy = ey * dr,
          vz = ez * dr;
        q[a] = p[a];
        q[a + 1] = p[a + 1];
        q[a + 2] = p[a + 2];
        const f = Math.sin(this.t * 5 + i * 0.7) * 0.6;
        p[a] += vx + ((wx + f * 0.4) * this.wind * 1.6 + br[0]) * h * h;
        p[a + 1] += vy + gr + br[1] * h * h;
        p[a + 2] += vz + ((wz + f * 0.4) * this.wind * 1.6 + br[2]) * h * h;
        if (fv) {
          const j = (i / W) | 0,
            k = j / H,
            w = Math.sin(this.t * fv[3] - j * 0.85 + (i % W) * 2.3) * k * h * h,
            u = Math.sin(this.t * fv[3] * 0.83 - j * 0.8 + (i % W) * 1.1) * k * h * h;
          p[a] += fv[0] * w;
          p[a + 1] += fv[2] * u;
          p[a + 2] += fv[1] * w;
        }
      }
      if (pinned) this.pins();
      for (let it = 0; it < 3; it++) {
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            const a = j * W + i;
            if (j < H - 1) this.link(a, a + W, this.rl, j === 0 && pinned, 1);
            if (i < W - 1 && !(j === 0 && pinned)) {
              if (loose) this.link(a, a + 1, this.apart, false, 0.3, true);
              else this.link(a, a + 1, this.rw[j] + (arc - this.rw[j]) * wr, false, 0.7);
            }
            if (j < H - 2) this.link(a, a + 2 * W, this.rl * (loose ? 1.75 : 1.9), j === 0 && pinned, 0.15, true);
          }
        this.collide(cv, fl, pinned ? W : 0);
        if (coat) this.coat(coat);
        if (this.wrapK > 0.25 && this.o.wrap) this.around();
        if (pinned && !loose && !A.limp && !(this.wrapK > 0.02)) this.behind();
      }
      if (pinned) this.short();
    }
  }
  pins() {
    for (let i = 0; i < this.W; i++) this.pin(i, this.p, i * 3);
  }
  draw() {
    this.skin.update(this.p, this.A.root.position, Math.cos(this.A.ry), Math.sin(this.A.ry));
  }
  link(a, b, L, pa, k, onlyShort) {
    const p = this.p;
    a *= 3;
    b *= 3;
    const dx = p[b] - p[a],
      dy = p[b + 1] - p[a + 1],
      dz = p[b + 2] - p[a + 2],
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    if (onlyShort && d > L) return;
    const f = ((d - L) / d) * k,
      wa = pa ? 0 : 0.5,
      wb = pa ? 1 : 0.5;
    p[a] += dx * f * wa;
    p[a + 1] += dy * f * wa;
    p[a + 2] += dz * f * wa;
    p[b] -= dx * f * wb;
    p[b + 1] -= dy * f * wb;
    p[b + 2] -= dz * f * wb;
  }
  // cloth does not stretch: nobody is further from his pin than the cloth between them
  short() {
    const { p, W, rl } = this,
      n = W * this.H;
    for (let i = W; i < n; i++) {
      const a = i * 3,
        b = (i % W) * 3,
        m = ((i / W) | 0) * rl * 1.05,
        dx = p[a] - p[b],
        dy = p[a + 1] - p[b + 1],
        dz = p[a + 2] - p[b + 2],
        d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > m * m) {
        const k = m / Math.sqrt(d2);
        p[a] = p[b] + dx * k;
        p[a + 1] = p[b + 1] + dy * k;
        p[a + 2] = p[b + 2] + dz * k;
      }
    }
  }
  // it stays his cape: in front of the shoulders only as far as it hangs below them, and never a sail above his head
  behind() {
    const { p, W, S } = this,
      n = W * this.H,
      m = (W >> 1) * 3,
      cx = p[m],
      cy = p[m + 1],
      cz = p[m + 2],
      bx = Math.sin(this.A.ry),
      bz = Math.cos(this.A.ry),
      top = 0.1 * S;
    for (let i = W; i < n; i++) {
      const a = i * 3,
        h = cy - p[a + 1],
        f = -((p[a] - cx) * bx + (p[a + 2] - cz) * bz),
        lim = 0.02 * S + (h > 0 ? h * 0.45 : 0);
      if (f > lim) {
        const k = (f - lim) * 0.8;
        p[a] += bx * k;
        p[a + 2] += bz * k;
      }
      if (-h > top) {
        const k = (-h - top) * 0.8;
        p[a + 1] -= k;
      }
    }
  }
  // when he draws it round him the whole cloth goes with its upper edge, the lower end a little later (otherwise it would stay hanging on his elbow)
  slide() {
    const { p, q, A, W, H, S, o } = this,
      w = this.wrapK,
      e = w * w * (3 - 2 * w);
    if (e === this.wrapE) return;
    const d = e - (this.wrapE || 0),
      c = Math.cos(A.ry),
      s = Math.sin(A.ry),
      h = A.id.hips * 3,
      hx = A.P[h] * S,
      hz = A.P[h + 2] * S,
      ox = A.root.position.x + c * hx + s * hz,
      oz = A.root.position.z - s * hx + c * hz;
    this.wrapE = e;
    if (Math.abs(d) > 0.5) return;
    for (let i = 0; i < W; i++) {
      const u = i / (W - 1) - 0.5,
        a0 = Math.atan2(-(o.at[0] + u * o.w), o.at[2] - (o.curve ?? 0.1) * 4 * u * u),
        a1 = (o.wrap.to[0] + (o.wrap.to[1] - o.wrap.to[0]) * (0.5 - u)) * 0.0174533,
        D = (a1 - a0) * d;
      for (let j = 1; j < H; j++) {
        const k = D * (d > 0 ? 1 - (0.16 * j) / (H - 1) : 0.9 - (0.5 * j) / (H - 1)),
          cs = Math.cos(k),
          sn = Math.sin(k),
          a = (j * W + i) * 3;
        for (const v of [p, q]) {
          const X = v[a] - ox,
            Z = v[a + 2] - oz;
          v[a] = ox + X * cs - Z * sn;
          v[a + 2] = oz + X * sn + Z * cs;
        }
      }
    }
  }
  // drawn round him: whatever he hides under it is inside, the cloth never slips behind it
  around() {
    const { p, A, W, S } = this,
      n = W * this.H,
      R = this.o.wrap,
      k = Math.min(1, (this.wrapK - 0.25) * 1.8),
      c = Math.cos(A.ry),
      s = Math.sin(A.ry),
      h = A.id.hips * 3,
      hx = A.P[h] * S,
      hz = A.P[h + 2] * S,
      ox = A.root.position.x + c * hx + s * hz,
      oz = A.root.position.z - s * hx + c * hz;
    for (let i = W; i < n; i++) {
      const a = i * 3,
        X = p[a] - ox,
        Z = p[a + 2] - oz,
        x = (c * X - s * Z) / S,
        z = (s * X + c * Z) / S;
      if (x > 0.2 && z > -0.1) continue;
      const d = Math.hypot(x, z) || 1e-4,
        m = k / Math.hypot(x / d / R.in[0], z / d / R.in[1]);
      if (d < m) {
        const f = (m - d) / d;
        p[a] += X * f;
        p[a + 2] += Z * f;
      }
    }
  }
  collide(cv, fl, from) {
    const p = this.p,
      n = this.W * this.H,
      m = this.caps.length;
    for (let i = from; i < n; i++) {
      const a = i * 3;
      for (let c = 0; c < m; c++) {
        const o = c * 7,
          r = cv[o + 6];
        if (r <= 0) continue;
        const bx = cv[o + 3] - cv[o],
          by = cv[o + 4] - cv[o + 1],
          bz = cv[o + 5] - cv[o + 2],
          px = p[a] - cv[o],
          py = p[a + 1] - cv[o + 1],
          pz = p[a + 2] - cv[o + 2];
        const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1);
        const dx = px - bx * t,
          dy = py - by * t,
          dz = pz - bz * t,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 1e-5,
            k = (r - d) / d;
          p[a] += dx * k;
          p[a + 1] += dy * k;
          p[a + 2] += dz * k;
        }
      }
      if (p[a + 1] < fl) {
        p[a + 1] = fl;
        this.q[a] += (p[a] - this.q[a]) * 0.3;
        this.q[a + 2] += (p[a + 2] - this.q[a + 2]) * 0.3;
      }
    }
  }
  coat(c) {
    // c: hinge centre x,y,z and the direction of his right hand (x,z)
    const { p, S, A, sl, sf, sr } = this,
      W = this.W,
      n = W * this.H,
      sls = A.slats,
      N = sls.length,
      xx = c[3],
      xz = c[4];
    for (let i = W; i < n; i++) {
      const a = i * 3,
        h = (c[1] - p[a + 1]) / S;
      if (h < 0.02 || h > sl * 1.02) continue;
      const dx = (p[a] - c[0]) / S,
        dz = (p[a + 2] - c[2]) / S,
        lx = dx * xx + dz * xz,
        lz = -dx * xz + dz * xx,
        d = Math.hypot(lx, lz) || 1e-4;
      let u = (Math.atan2(lx, lz) / (2 * Math.PI)) * N - 0.5;
      if (u < 0) u += N;
      const i0 = Math.floor(u) % N,
        f = u - Math.floor(u),
        an = sf + sls[i0].a + (sls[(i0 + 1) % N].a - sls[i0].a) * f;
      if (h > sl * Math.cos(an) * 1.03) continue;
      const r = sr + h * Math.tan(Math.min(1.25, an)) + 0.03;
      if (d < r) {
        const k = ((r - d) / d) * S;
        p[a] += dx * k;
        p[a + 2] += dz * k;
      }
    }
  }
  release(dx = 0, dz = 0, k = 1) {
    this.freeT = 0;
    const { p, q } = this;
    if (k < 1) q.set(p);
    for (let i = 0; i < p.length; i += 3) {
      q[i] -= (dx * 0.05 + (Math.random() - 0.5) * 0.02) * k;
      q[i + 1] -= (0.045 + Math.random() * 0.02) * k;
      q[i + 2] -= dz * 0.05 * k;
    }
  }
  setDissolve(k) {
    this.gone = k >= 0.98;
    this.mat.userData.u.uFx.value.x = k;
    this.mesh.visible = !this.gone;
    this.mesh.castShadow = k < 0.6;
  }
  stone(k) {
    this.mat.userData.u.uFx.value.y = k;
  }
  dispose() {
    forget(this.mesh);
    this.g.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}

// ---- the scarf
const TW = 5; // points across a ribbon
/** the part around the neck, in metres of the wearer, around `at`: two turns of cloth and a knot. -> {pos, c, ao, ix} */
export function wrap(o) {
  const s = o.th / 0.04,
    pos = [],
    c = [],
    ao = [],
    ix = [];
  const ka = ((o.knot ?? 24) * Math.PI) / 180,
    NA = 40,
    NB = 9;
  const tube = (y, r, th, sag, ph) => {
    const i0 = pos.length / 3;
    for (let a = 0; a <= NA; a++) {
      const t = (a / NA) * Math.PI * 2,
        cx = Math.sin(t),
        cz = Math.cos(t);
      for (let b = 0; b <= NB; b++) {
        const f = (b / NB) * Math.PI * 2,
          q = th * (0.92 + 0.17 * Math.sin(f * 3 + t * 5 + ph) + 0.08 * Math.sin(t * 9 + ph)),
          rr = Math.cos(f) * q * 0.86,
          yy = Math.sin(f) * q * 1.05,
          front = Math.max(0, -cz);
        pos.push(cx * (o.rx + r + rr), y + yy - sag * front * front, cz * (o.rz + r * (1 + 0.6 * front) + rr));
        c.push(t * o.rx, (b / NB) * th * 6 + 0.5, 0.05 * s, 9);
        ao.push(0.45 + 0.55 * Math.max(0, 0.45 + 0.55 * Math.cos(f)) * (0.75 + 0.25 * Math.sin(f * 3 + t * 5 + ph)));
      }
    }
    for (let a = 0; a < NA; a++)
      for (let b = 0; b < NB; b++) {
        const i = i0 + a * (NB + 1) + b;
        ix.push(i, i + NB + 1, i + 1, i + 1, i + NB + 1, i + NB + 2);
      }
  };
  tube(0.018 * s, -0.006 * s, o.th * 0.8, 0.006 * s, 0);
  tube(-0.034 * s, 0.022 * s, o.th, 0.034 * s, 2.2);
  {
    const i0 = pos.length / 3,
      kx = Math.sin(ka) * (o.rx + 0.05 * s),
      kz = Math.cos(ka) * (o.rz + 0.05 * s),
      ky = -0.012 * s,
      r = o.th * 1.15;
    for (let a = 0; a <= 9; a++)
      for (let b = 0; b <= 7; b++) {
        const t = (a / 9) * Math.PI * 2,
          f = (b / 7) * Math.PI,
          q = r * (1 + 0.13 * Math.sin(t * 4 + f * 3));
        pos.push(kx + Math.cos(t) * Math.sin(f) * q, ky + Math.cos(f) * q * 1.15, kz + Math.sin(t) * Math.sin(f) * q * 0.85);
        c.push(t * r, f * r + 0.7, 0.05 * s, 9);
        ao.push(0.65 + 0.35 * Math.sin(t * 4 + f * 3));
      }
    for (let a = 0; a < 9; a++)
      for (let b = 0; b < 7; b++) {
        const i = i0 + a * 8 + b;
        ix.push(i, i + 8, i + 1, i + 1, i + 8, i + 9);
      }
  }
  const R = {
    pos,
    c,
    ao,
    ix,
    knot: [Math.sin(ka) * (o.rx + 0.075 * s), -0.02 * s, Math.cos(ka) * (o.rz + 0.075 * s)],
    out: [Math.sin(ka), 0, Math.cos(ka)],
    side: [Math.cos(ka), 0, -Math.sin(ka)],
    down: [0, -1, 0],
  };
  if (o.axis === 'z')
    for (const v of [pos, R.knot, R.out, R.side, R.down])
      for (let i = 0; i < v.length; i += 3) {
        const y = v[i + 1];
        v[i + 1] = -v[i + 2];
        v[i + 2] = y;
      }
  return R;
}

export class Scarf extends Cape {
  constructor(G, actor, o) {
    const n = o.bands?.length || 0;
    super(G, actor, { cols: 2, rows: 14 + Math.round(Math.min(14, n) * 0.6), flare: 1, skirt: 0.2, ...o, len: o.len * growth(n) });
    this.drag = 4.4;
    this.grav = 13;
    this.carry = 0.2;
    this.wind = 2.2;
    this.loose = true;
    this.apart = o.w * 0.8 * this.S;
  }
  build(G) {
    const { o, S, A, H } = this,
      k = (A.model.size / 1.75) * S;
    this.mat = clothMaterial(G, {
      scarf: true,
      trophy: o.trophy,
      torn: o.trophy ? 0.42 : 0,
      size: k,
      hem: [0.009, 0.03, 0.0262, 0.005],
      bands: o.bands,
      len: o.len * S,
    });
    this.G = G;
    const R = (this.ring = wrap(o)),
      nr = (this.nr = R.pos.length / 3),
      rows = (this.RH = (H - 1) * 2 + 1),
      nt = rows * TW * 2,
      n = nr + nt;
    const g = (this.g = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    const c = new Float32Array(n * 4),
      ao = new Float32Array(n),
      ix = [...R.ix];
    for (let i = 0; i < nr; i++) {
      for (let q = 0; q < 3; q++) c[i * 4 + q] = R.c[i * 4 + q] * S;
      c[i * 4 + 3] = 9;
      ao[i] = R.ao[i];
    }
    const len = o.len * S,
      w = o.w * S,
      cut = o.trophy ? Math.round((rows - 1) * 0.52) : rows - 1;
    for (let e = 0; e < 2; e++)
      for (let b = 0; b < rows; b++)
        for (let a = 0; a < TW; a++) {
          const i = nr + (e * rows + b) * TW + a,
            u = a / (TW - 1),
            v = b / (rows - 1);
          c[i * 4] = (u - 0.5) * w;
          c[i * 4 + 1] = v * len + e * 0.37;
          c[i * 4 + 2] = Math.min(u, 1 - u) * w;
          c[i * 4 + 3] = e && o.trophy ? 20 + (cut / (rows - 1) - v) * len : (1 - v) * len;
          /* 20 +: ripped off here, no hem and no checks */ ao[i] = 0.7 + 0.3 * Math.min(1, v * 6);
          if (b < (e ? cut : rows - 1) && a < TW - 1) ix.push(i, i + TW, i + 1, i + 1, i + TW, i + TW + 1);
        }
    g.setAttribute('aC', new THREE.BufferAttribute(c, 4));
    g.setAttribute('aO', new THREE.BufferAttribute(ao, 1));
    g.setIndex(ix);
    // normals of the wrapped part, once
    const N = (this.rn = new Float32Array(nr * 3)),
      P = R.pos;
    for (let t = 0; t < R.ix.length; t += 3) {
      const a = R.ix[t] * 3,
        b = R.ix[t + 1] * 3,
        d = R.ix[t + 2] * 3,
        ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[d] - P[a],
        vy = P[d + 1] - P[a + 1],
        vz = P[d + 2] - P[a + 2],
        nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      for (const i of [a, b, d]) {
        N[i] += nx;
        N[i + 1] += ny;
        N[i + 2] += nz;
      }
    }
    for (let i = 0; i < nr * 3; i += 3) {
      const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1);
      N[i] *= l;
      N[i + 1] *= l;
      N[i + 2] *= l;
    }
    this.RP = new Float32Array(P);
    this.shrink = 1;
    this.fl = [0, 0, 0, 9];
    this.add();
  }
  at(i, j) {
    const {
        ring: { knot, side, out, down },
        o,
      } = this,
      sd = (i - 0.5) * o.w * 0.42,
      dn = Math.abs(sd) * 0.4,
      q = this.aq || (this.aq = [0, 0, 0]);
    for (let k = 0; k < 3; k++) q[k] = o.at[k] + knot[k] + side[k] * sd + out[k] * j + down[k] * dn;
    return q;
  }
  pin(i, out, k, j = 0) {
    const { A, b } = this,
      q = this.at(i, j),
      B = b * 3,
      L = A.lost?.[b] && A.debris ? A.debris : A;
    qrot(_p, 0, L.Q, b * 4, q[0] - A.bind[B], q[1] - A.bind[B + 1], q[2] - A.bind[B + 2], L.P[B], L.P[B + 1], L.P[B + 2]);
    this.room(out, k, _p[0], _p[1], _p[2]);
  }
  // the first link stands off the knot, so the ribbon falls in an arc and does not stick to the back
  pins() {
    const { p, W } = this;
    if (this.way) return this.lead();
    for (let i = 0; i < W; i++) {
      this.pin(i, p, i * 3);
      const a = (W + i) * 3;
      this.pin(i, _t, 0, (this.rl / this.S) * 0.75);
      p[a] += (_t[0] - p[a]) * 0.22;
      p[a + 1] += (_t[1] - this.rl * 0.45 - p[a + 1]) * 0.22;
      p[a + 2] += (_t[2] - p[a + 2]) * 0.22;
    }
  }
  // like a flag: waves run down the ribbon, the faster he is the harder they beat
  flutter() {
    const { fl } = this,
      A = this.way || this.A,
      v = Math.min(11, Math.hypot(A.vx, A.vz)),
      k = v > 0.2 ? 1 / Math.max(v, 1e-3) : 0;
    fl[0] = -A.vz * k * (6 + v * 7.5);
    fl[1] = A.vx * k * (6 + v * 7.5);
    fl[2] = 2 + v * 4.6;
    if (v < 0.2) {
      fl[0] = 3.2;
      fl[1] = 2.4;
    }
    fl[3] = 5.5 + v * 1.15;
    return fl;
  }
  // the wind over the board: it comes from the left, in long gusts
  breeze() {
    const t = this.t,
      g = 0.62 + 0.3 * Math.sin(t * 0.83) + 0.2 * Math.sin(t * 1.9 + 1.3),
      b = this.br || (this.br = [0, 0, 0]);
    b[0] = 9.5 * g;
    b[1] = 3.4 * g + 1.2 * Math.sin(t * 2.7);
    b[2] = 3.6 * g;
    return b;
  }
  draw() {
    const { A, b, p, S, H, W, nr, RP, rn, RH } = this,
      P = this.pos.array,
      N = this.nor.array,
      r = A.root.position,
      c = Math.cos(A.ry),
      s = Math.sin(A.ry),
      B = b * 3;
    if (this.freeT >= 0) this.shrink = Math.max(0, 1 - this.freeT * 7);
    // around the neck
    const L = A.lost?.[b] && A.debris ? A.debris : A,
      K = this.shrink,
      o = this.o,
      ox = o.at[0] - A.bind[B],
      oy = o.at[1] - A.bind[B + 1],
      oz = o.at[2] - A.bind[B + 2];
    for (let i = 0; i < nr * 3; i += 3) {
      qrot(P, i, L.Q, b * 4, RP[i] * K + ox, RP[i + 1] * K + oy, RP[i + 2] * K + oz, L.P[B], L.P[B + 1], L.P[B + 2]);
      P[i] *= S;
      P[i + 1] *= S;
      P[i + 2] *= S;
      qrot(N, i, L.Q, b * 4, rn[i], rn[i + 1], rn[i + 2]);
    }
    // the two ribbons: along the simulated points, turning in themselves
    const hw = o.w * S * 0.5,
      wv = this.wv || (this.wv = new Float32Array(H * 3)),
      v = Math.min(1, Math.hypot(A.vx, A.vz) / 7);
    for (let e = 0; e < W; e++) {
      let wx = c,
        wy = 0.15,
        wz = -s;
      for (let j = 0; j < H; j++) {
        const u = (Math.max(0, j - 1) * W + e) * 3,
          d = (Math.min(H - 1, j + 1) * W + e) * 3;
        let tx = p[d] - p[u],
          ty = p[d + 1] - p[u + 1],
          tz = p[d + 2] - p[u + 2];
        let l = 1 / (Math.hypot(tx, ty, tz) || 1e-6);
        tx *= l;
        ty *= l;
        tz *= l;
        let k = wx * tx + wy * ty + wz * tz;
        wx -= tx * k;
        wy -= ty * k;
        wz -= tz * k;
        l = 1 / (Math.hypot(wx, wy, wz) || 1e-6);
        wx *= l;
        wy *= l;
        wz *= l;
        const an = (0.16 + 0.13 * v) * Math.sin(this.t * (1.1 + v * 5) - j * 0.55 + e * 2.4) + 0.05,
          ca = Math.cos(an),
          sa = Math.sin(an),
          nx = ty * wz - tz * wy,
          ny = tz * wx - tx * wz,
          nz = tx * wy - ty * wx;
        wx = wx * ca + nx * sa;
        wy = wy * ca + ny * sa;
        wz = wz * ca + nz * sa;
        wv[j * 3] = wx;
        wv[j * 3 + 1] = wy;
        wv[j * 3 + 2] = wz;
      }
      for (let b2 = 0; b2 < RH; b2++) {
        const j = Math.min(H - 2, b2 >> 1),
          f = b2 / 2 - j,
          i0 = (Math.max(0, j - 1) * W + e) * 3,
          i1 = (j * W + e) * 3,
          i2 = ((j + 1) * W + e) * 3,
          i3 = (Math.min(H - 1, j + 2) * W + e) * 3,
          f2 = f * f,
          f3 = f2 * f,
          w0 = -0.5 * f3 + f2 - 0.5 * f,
          w1 = 1.5 * f3 - 2.5 * f2 + 1,
          w2 = -1.5 * f3 + 2 * f2 + 0.5 * f,
          w3 = 0.5 * f3 - 0.5 * f2;
        const X = p[i0] * w0 + p[i1] * w1 + p[i2] * w2 + p[i3] * w3,
          Y = p[i0 + 1] * w0 + p[i1 + 1] * w1 + p[i2 + 1] * w2 + p[i3 + 1] * w3,
          Z = p[i0 + 2] * w0 + p[i1 + 2] * w1 + p[i2 + 2] * w2 + p[i3 + 2] * w3;
        let tx = p[i2] - p[i1],
          ty = p[i2 + 1] - p[i1 + 1],
          tz = p[i2 + 2] - p[i1 + 2];
        const l = 1 / (Math.hypot(tx, ty, tz) || 1e-6);
        tx *= l;
        ty *= l;
        tz *= l;
        const q = j * 3,
          ux = wv[q] + (wv[q + 3] - wv[q]) * f,
          uy = wv[q + 1] + (wv[q + 4] - wv[q + 1]) * f,
          uz = wv[q + 2] + (wv[q + 5] - wv[q + 2]) * f;
        const nx = ty * uz - tz * uy,
          ny = tz * ux - tx * uz,
          nz = tx * uy - ty * ux;
        const vv = b2 / (RH - 1),
          h = hw * (0.42 + 0.58 * Math.min(1, vv * 5.5)) * (0.86 + 0.2 * vv),
          curl = 0.3 + 0.2 * Math.sin(vv * 7 + e * 2),
          endc = b2 === RH - 1 ? hw * 0.75 : 0;
        for (let a = 0; a < TW; a++) {
          const x = (a / (TW - 1)) * 2 - 1,
            d = (0.34 - x * x) * h * curl,
            t = (Math.abs(x) - 1) * endc,
            i = (nr + (e * RH + b2) * TW + a) * 3,
            wx2 = X + ux * x * h + nx * d + tx * t - r.x,
            wy2 = Y + uy * x * h + ny * d + ty * t - r.y,
            wz2 = Z + uz * x * h + nz * d + tz * t - r.z;
          P[i] = c * wx2 - s * wz2;
          P[i + 1] = wy2;
          P[i + 2] = s * wx2 + c * wz2;
          const m = 2 * x * curl,
            qx = nx + ux * m,
            qy = ny + uy * m,
            qz = nz + uz * m,
            l2 = 1 / (Math.hypot(qx, qy, qz) || 1);
          N[i] = (c * qx - s * qz) * l2;
          N[i + 1] = qy * l2;
          N[i + 2] = (s * qx + c * qz) * l2;
        }
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  /** it changes its wearer: the same cloth, just where it is in this moment */
  take(a) {
    if (!a?.init || a.p.length !== this.p.length) return;
    this.p.set(a.p);
    this.q.set(a.q);
    this.t = a.t;
    this.rx = undefined;
    this.init = true;
  } // (he does not stand in his place yet: his first step must not pull at it)
  // cdt: the clock of the fight (slow in slow motion), so cloth, light and sound keep together on the way
  update(dt, cdt = dt) {
    if (this.way && this.init) {
      this.way.t += Math.max(0, cdt);
      if (this.way.t >= this.way.T) this.gone = this.off = true;
    }
    super.update(dt);
  }
  /** it comes loose and flies: at(k, out) = the way in room metres, k 0..1; time in seconds. On the way it becomes what it was: clean, whole, bright */
  fly(at, time = 1.1) {
    if (this.way || !this.init) return;
    const { p } = this;
    this.way = { at, T: time, t: 0, x: (p[0] + p[3]) / 2, y: (p[1] + p[4]) / 2, z: (p[2] + p[5]) / 2, o: [0, 0, 0], vx: 0, vz: 0, n: 0 };
    at(0, this.way.o);
    this.way.dx = this.way.x - this.way.o[0];
    this.way.dy = this.way.y - this.way.o[1];
    this.way.dz = this.way.z - this.way.o[2];
    this.freeT = -1;
    this.grav = 2.5;
    this.drag = 3.2;
    this.carry = 0;
  }
  lead() {
    const w = this.way,
      { p, W, S, o } = this,
      k = Math.min(1, w.t / w.T),
      e = 1 - Math.min(1, k / 0.42),
      f = e * e * (3 - 2 * e),
      x0 = w.x,
      z0 = w.z;
    w.at(k, w.o);
    const x = w.o[0] + w.dx * f,
      y = w.o[1] + w.dy * f,
      z = w.o[2] + w.dz * f;
    if (w.n !== w.t) {
      const h = Math.max(1e-3, w.t - w.n);
      w.vx += ((x - x0) / h - w.vx) * 0.4;
      w.vz += ((z - z0) / h - w.vz) * 0.4;
      w.n = w.t;
      w.x = x;
      w.y = y;
      w.z = z;
      this.shrink = Math.max(0, 1 - w.t * 7);
      cleanse(this.mat, Math.min(1, k * 1.25));
      this.light(0.32 * Math.min(1, k * 4), w.t * 2);
    }
    const l = Math.hypot(w.vx, w.vz) || 1,
      sx = (-w.vz / l) * o.w * S * 0.35,
      sz = (w.vx / l) * o.w * S * 0.35;
    for (let i = 0; i < W; i++) {
      const s = i ? 1 : -1;
      p[i * 3] = x + sx * s;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = z + sz * s;
    }
  }
  // k 0..1: the brilliant move is near / ready
  light(k, t) {
    const u = this.mat.userData.u;
    u.uGlow.value.w = k;
    u.uFx.value.w = t;
  }
}
const _t = new Float32Array(3);
