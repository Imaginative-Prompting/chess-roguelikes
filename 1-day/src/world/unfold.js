// The last act: the walls of a hall let go, one after the other, and fall outwards like the sides of an opened box.
// What follows is fought under the open sky, between the giants who have been standing there all the time.
import * as THREE from 'three';
import { mesh } from './geo.js';
import { crash } from './blocks.js';
import { acts } from './acts.js';
import { SMOKE, DUST } from '../fx/particles.js';

const BACK = -1.4,
  FRONT = 0.05,
  G0 = 21,
  LOW = 0.45,
  B = 2; // (B: a normal of length two tells the surface that this face is broken stone) a wall reaches from BACK to FRONT; how hard they are pulled; what always stays standing
const RAD = { p: 8, n: 9, b: 8.5, r: 9.5, q: 9.5, k: 10 },
  FOOT = 2.6; // the feet of the giants next door (metres): a wall may come to rest on one of them

// a flat piece of a surface, cut at a height / a length. points: [x, y, z, nx, ny, nz]
const clip = (p, ax, v, s) => {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      da = (a[ax] - v) * s,
      db = (b[ax] - v) * s;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      out.push(a.map((q, k) => q + (b[k] - q) * t));
    }
  }
  return out;
};
class Bag {
  constructor() {
    this.p = [];
    this.n = [];
  }
  poly(q) {
    for (let i = 1; i + 1 < q.length; i++)
      for (const v of [q[0], q[i], q[i + 1]]) {
        this.p.push(v[0], v[1], v[2]);
        this.n.push(v[3], v[4], v[5]);
      }
  }
  quad(a, b, c, d, n) {
    this.poly([a, b, c, d].map((v) => [...v, ...n]));
  }
  /** m only turns and moves. (applyMatrix4 would make every normal one long, and the broken faces are marked by theirs) */
  geo(m, long = 1) {
    const g = new THREE.BufferGeometry(),
      e = m.elements,
      turn = (l, w) => {
        const o = new Float32Array(l.length);
        for (let i = 0; i < l.length; i += 3)
          for (let k = 0; k < 3; k++) o[i + k] = e[k] * l[i] + e[4 + k] * l[i + 1] + e[8 + k] * l[i + 2] + w * e[12 + k];
        return new THREE.BufferAttribute(o, 3);
      };
    g.setAttribute('position', turn(this.p, 1));
    const N = turn(this.n, 0);
    if (long !== 1) for (let i = 0; i < N.array.length; i++) N.array[i] *= long;
    g.setAttribute('normal', N);
    return g;
  }
}
const G_shock = (fx, x, z) => fx?.shockwave?.(x, 0.6, z, 15, 0.7, 0.42);
/** cuts a wall along a line of steps: what stays, what falls. segs: [{ a, b, y, open }] along the wall */
function cut(g, segs, solid) {
  const lo = new Bag(),
    hi = new Bag(),
    P = g.attributes.position,
    N = g.attributes.normal,
    I = g.index,
    n = I ? I.count : P.count,
    min = Math.min(...segs.map((s) => s.y)),
    max = Math.max(...segs.map((s) => s.y));
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((k) => {
        const j = I ? I.getX(i + k) : i + k;
        return [P.getX(j), P.getY(j), P.getZ(j), N.getX(j), N.getY(j), N.getZ(j)];
      }),
      y0 = Math.min(t[0][1], t[1][1], t[2][1]),
      y1 = Math.max(t[0][1], t[1][1], t[2][1]);
    if (y1 <= min) {
      lo.poly(t);
      continue;
    }
    if (y0 >= max) {
      hi.poly(t);
      continue;
    }
    const x0 = Math.min(t[0][0], t[1][0], t[2][0]),
      x1 = Math.max(t[0][0], t[1][0], t[2][0]);
    for (const s of segs) {
      if (s.b < x0 || s.a > x1) continue;
      let q = t;
      if (x0 < s.a) q = clip(q, 0, s.a, 1);
      if (x1 > s.b) q = clip(q, 0, s.b, -1);
      if (q.length < 3) continue;
      if (y0 < s.y) {
        const l = clip(q, 1, s.y, -1);
        if (l.length > 2) lo.poly(l);
      }
      if (y1 > s.y) {
        const h = clip(q, 1, s.y, 1);
        if (h.length > 2) hi.poly(h);
      }
    }
  }
  if (solid)
    segs.forEach((s, i) => {
      // the broken edge
      if (!s.open) {
        lo.quad([s.a, s.y, FRONT], [s.b, s.y, FRONT], [s.b, s.y, BACK], [s.a, s.y, BACK], [0, B, 0]);
        hi.quad([s.a, s.y, BACK], [s.b, s.y, BACK], [s.b, s.y, FRONT], [s.a, s.y, FRONT], [0, -B, 0]);
      }
      const r = segs[i + 1];
      if (!r || r.open || s.open || r.y === s.y) return;
      const x = s.b,
        up = r.y > s.y,
        a = Math.min(r.y, s.y),
        b = Math.max(r.y, s.y),
        left = [
          [x, a, BACK],
          [x, a, FRONT],
          [x, b, FRONT],
          [x, b, BACK],
        ],
        right = [
          [x, a, FRONT],
          [x, a, BACK],
          [x, b, BACK],
          [x, b, FRONT],
        ];
      lo.quad(...(up ? left : right), [up ? -B : B, 0, 0]);
      hi.quad(...(up ? right : left), [up ? B : -B, 0, 0]);
    });
  return [lo, hi];
}

/**
 * walls: what shell() / house() gave back. order: which one goes first; body, trim: the same materials in object space (a pattern that turns with the wall)
 * look: the light afterwards; onFall(side): when one lets go; onLand(side, x, z)
 */
export function unfold(
  R,
  K,
  walls,
  {
    order = ['w', 'n', 'e'],
    body = K.mats.interiorF,
    trim = K.mats.trimWoodF,
    gap = 0.34,
    wait = 0.16,
    look = null,
    deb = 'marble',
    onFall,
    onLand,
  } = {},
) {
  const { rng } = R,
    list = [],
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    one = new THREE.Vector3(1, 1, 1),
    V = new THREE.Vector3();
  const own = (g, m) => {
    const o = mesh(g, m);
    o.userData.own = true;
    return o;
  };
  for (const side of order) {
    const w = walls[side];
    if (!w?.meshes) continue;
    const [x, z, ry] = w.at,
      len = w.top.length * w.step,
      half = len / 2;
    // the steps of the break, like the courses of the stones; under a window it breaks at the sill
    const holes = w.holes.filter((o) => o.sill > 0 && o.sill < 2.3 && o.sill + o.h > 2.4).sort((p, q) => p.u - q.u),
      segs = [],
      course = () => LOW + 0.06 + Math.floor(Math.pow(rng(), 1.5) * 6) * 0.19;
    const plain = (a, b) => {
      for (let u = a; u < b - 0.01;) {
        let e = u + 0.55 + rng() * 1.1;
        if (b - e < 0.5) e = b;
        segs.push({ a: u, b: e, y: course() });
        u = e;
      }
    };
    let u0 = -half - 1;
    for (const o of holes) {
      const l = o.u - o.w / 2,
        r = o.u + o.w / 2;
      plain(u0, l - 0.44);
      segs.push(
        { a: l - 0.44, b: l + 0.08, y: course() },
        { a: l + 0.08, b: r - 0.08, y: o.sill + 0.06, open: true },
        { a: r - 0.08, b: r + 0.44, y: course() },
      );
      u0 = r + 0.44;
    }
    plain(u0, half + 1);
    M.compose(V.set(R.X + x, 0, R.Z + z), Q.setFromAxisAngle(Y, ry), one); // in metres of the world: exactly where the pattern lies on the standing wall
    const [bl, bh] = cut(w.body, segs, true),
      [tl, th] = cut(w.trim, segs, false),
      c = Math.cos(ry),
      s = Math.sin(ry),
      px = x + s * BACK,
      pz = z + c * BACK,
      h = (w.top.reduce((p, q) => Math.max(p, q), 0) || 8) - LOW;
    const stay = [own(bl.geo(M), body), own(tl.geo(M), trim)],
      hinge = new THREE.Group(),
      fall = [own(bh.geo(M, 1.3), body), own(th.geo(M, 1.3), trim)];
    hinge.position.set(px, LOW, pz);
    for (const o of fall) {
      o.position.set(-R.X - px, -LOW, -R.Z - pz);
      hinge.add(o);
    }
    for (const o of stay) o.position.set(-R.X, 0, -R.Z);
    // away from the room: the way its top goes
    list.push({ side, w, stay, hinge, h, half, dx: -s, dz: -c, ax: [-c, 0, s], px, pz, a: 0, v: 0, state: 0, end: 1.7, dust: 0 });
  }
  const gone = body.userData.u.uGone;
  if (gone) gone.value = 0;
  let t = -1,
    done = false,
    dust = -0.9,
    acc = 0;
  const bye = () => {
    for (const f of list) for (const o of [...f.stay, ...f.hinge.children]) o.geometry.dispose();
  };
  R.bye.push(bye);
  const at = (f, u, d) => [f.px + f.dx * d + f.dz * u, f.pz + f.dz * d - f.dx * u];
  /** where it comes to rest: flat on the board, or against the foot of whoever stands next door */
  const rest = (f) => {
    const N = R.G.pieces?.at?.(R.sq + { n: 8, w: -1, e: 1, s: -8 }[f.side]),
      edge = { n: R.sq >= 56, w: R.sq % 8 === 0, e: R.sq % 8 === 7 }[f.side];
    if (!N || edge) return Math.PI / 2 + Math.asin((LOW - (edge ? 1.1 : 0)) / f.h);
    const d = 30 - 13.0 + BACK - RAD[N.kind];
    return Math.PI / 2 - Math.atan2(FOOT - LOW, Math.max(d, 1));
  };
  // what a wall leaves when its dust has blown away: stones, most of them at its foot and out there where its crest came down
  const left = [];
  for (const f of list) {
    const edge = { n: R.sq >= 56, w: R.sq % 8 === 0, e: R.sq % 8 === 7 }[f.side];
    for (let i = 0; i < 30; i++) {
      const d = i % 5 < 2 ? f.h * rng.range(0.74, 1.04) : 0.5 + Math.pow(rng(), 1.6) * f.h * 0.62;
      if (edge && d > 1.5 && d < 5.2) continue;
      const u = rng.range(-0.95, 0.95) * f.half,
        [x, z] = at(f, u, d),
        big = i % 3 > 0,
        it = R.put(big ? rng.pick(['block', 'blockHalf', 'blockHalf']) : 'rubble', x, (edge && d > 5 ? 1.2 : 0) - (big ? 0.06 : 0.1), z, {
          ry: rng() * 6.3,
          rx: big ? rng.range(-0.22, 0.22) : 0,
          rz: big ? rng.range(-0.3, 0.3) : 0,
          s: big ? rng.range(0.55, 1.1) : rng.range(0.7, 1.35),
          h: 1,
          mat: 'carved',
        });
      it.on = false;
      left.push([d, it, f]);
    }
  }
  const PALE = [0.92, 0.87, 0.78],
    rnd = (a, b) => a + (b - a) * Math.random();
  const go = () => {
    if (t >= 0) return;
    t = 0;
    R.open = true;
  };
  const let_go = (f) => {
    // the crack runs along it, it leans, dust falls out of the break
    f.state = 1;
    f.v = 0.1;
    f.end = rest(f);
    for (const m of f.w.meshes) {
      m.visible = false;
      delete m.userData.rise;
    }
    R.add(f.hinge, { h: 3 });
    for (const o of f.stay) R.add(o, { h: 3 });
    f.hinge.userData.rise.y = f.hinge.position.y;
    const fx = R.G.fx;
    for (let i = 0; i < 22; i++) {
      const [x, z] = at(f, ((i / 21) * 2 - 1) * f.half * 0.92, -1.5);
      fx?.dust?.(R.X + x, 1.7, R.Z + z, { n: 2, r: 0.9, dx: -f.dx * 0.5, dz: -f.dz * 0.5, a: 0.42, life: 1.7, col: PALE });
    }
    for (let i = 0; i < 6; i++) {
      const [x, z] = at(f, (rng() * 2 - 1) * f.half * 0.85, -1.5);
      crash(R, deb, x, 1.9, z, 5, -f.dx * 0.5, -f.dz * 0.5, 1.6);
    }
    R.loose.blast(f.px * 0.9, f.pz * 0.9, 9, 0.5);
    R.G.cam?.shake?.(0.28);
    R.G.bus?.emit?.('prop', { kind: 'wall', act: 'break', x: R.X + f.px, z: R.Z + f.pz, side: f.side, power: 4 });
    onFall?.(f.side, f);
  };
  const land = (f) => {
    const fx = R.G.fx,
      d = Math.sin(f.end) * f.h,
      k = Math.min(1, f.v / 1.6),
      y1 = Math.max(0.3, LOW + Math.cos(f.end) * f.h);
    // out there a cloud goes up along the whole edge, one rolls away over the next squares, one creeps back under the slab
    const puff = (u, q, y, vo, vu, s0, s1, a, life, type = DUST, drag = 2.3) => {
      const [x, z] = at(f, u, q),
        w = rnd(-1, 1) * 1.4;
      fx?.P?.emit?.(
        type,
        R.X + x,
        y,
        R.Z + z,
        f.dx * vo + f.dz * w,
        vu,
        f.dz * vo - f.dx * w,
        life,
        s0,
        s1,
        PALE,
        a * k,
        type === DUST ? 0.6 : 0,
        drag,
        0,
        type === DUST ? 0.1 : 0.25,
      );
    };
    for (let i = 0; i < 26; i++) {
      const u = ((i / 25) * 2 - 1) * f.half;
      puff(u + rnd(-0.5, 0.5), d * rnd(0.92, 1.05), y1, rnd(3, 11), rnd(2.5, 8), 1.5, rnd(4.5, 7.5), 0.62, rnd(1.5, 2.7));
      puff(u, d * rnd(0.95, 1.1), y1, rnd(9, 20), rnd(0.4, 1.6), 1.2, rnd(5, 8), 0.5, rnd(1.6, 2.6));
      if (i % 2) puff(u, d * rnd(0.5, 0.95), y1 + 1.2, rnd(-1, 2), rnd(1.6, 3.4), 1.4, rnd(4, 6), 0.36, rnd(2.6, 4), SMOKE, 0.8);
      if (i % 2) puff(u, 1.0, 1.7, rnd(-4, -1), rnd(1, 3.4), 0.8, rnd(2.6, 4), 0.42, rnd(1.2, 2.0));
    }
    for (let i = 0; i < 9; i++) {
      const [x, z] = at(f, rnd(-1, 1) * f.half * 0.9, d * rnd(0.7, 1));
      crash(R, deb, x, y1 + 0.4, z, 7, f.dx, f.dz, 3, { size: 2.2 });
    }
    // the draught: it comes back through the break and over the floor of the hall, and what lies loose jumps
    for (let i = 0; i < 26; i++) {
      const [x, z] = at(f, ((i / 25) * 2 - 1) * f.half * 0.88, -1.9);
      fx?.dust?.(R.X + x, 0.25, R.Z + z, { n: 2, r: 1.5, dx: -f.dx * 2.6, dz: -f.dz * 2.6, a: 0.26, life: 1.9, size: 1.5, col: PALE });
    }
    {
      const [x, z] = at(f, 0, 0);
      G_shock(fx, R.X + x, R.Z + z);
    }
    R.loose.blast(f.px * 0.7, f.pz * 0.7, 14, 1.1);
    R.G.cam?.shake?.(0.75);
    for (const g of R.onWall) g(f.px * 0.92, f.pz * 0.92, 4);
    const [X, Z] = at(f, 0, d);
    R.G.bus?.emit?.('prop', { kind: 'wall', act: 'land', x: R.X + X * 0.8, z: R.Z + Z * 0.8, side: f.side, power: 5 });
    onLand?.(f.side, X, Z, f);
  };
  // Nobody has painted a wall to look at it lying on its back. What has landed goes to dust, the far edge first, the wind takes it, and there is the board: the squares next door and who stands there
  const crumble = (dt) => {
    const d0 = dust;
    dust += dt;
    if (dust <= 0) return;
    if (d0 <= 0)
      for (const f of list) {
        const [X, Z] = at(f, 0, f.h * 0.6);
        R.G.bus?.emit?.('prop', { kind: 'wall', act: 'dust', x: R.X + X * 0.8, z: R.Z + Z * 0.8, side: f.side, power: 2 });
      }
    const k = Math.min(1, dust / 2.1),
      front = 13 - 14.5 * k;
    gone.value = k;
    R.world.fallout?.(R.X, R.Z, Math.min(1, k * 1.15));
    for (const e of left)
      if (e[1] && e[0] > front) {
        const [, it, f] = e,
          N = R.G.pieces?.at?.(R.sq + { n: 8, w: -1, e: 1, s: -8 }[f.side]),
          s = { n: [0, -30], w: [-30, 0], e: [30, 0], s: [0, 30] }[f.side];
        e[1] = null;
        if (N && Math.hypot(it.x - s[0], it.z - s[1]) < RAD[N.kind] + 0.9) continue;
        it.on = true;
        it.b.dirty = true;
      }
    if (k > 0.45) for (const f of list) for (const o of f.hinge.children) o.castShadow = false;
    acc += dt * 95;
    while (acc > 1) {
      acc--;
      for (const f of list) {
        const d = front - LOW + rnd(-0.8, 0.5);
        if (d < 0 || d > f.h) continue;
        const [x, z] = at(f, rnd(-1, 1) * f.half, Math.sin(f.a) * d),
          y = LOW + Math.cos(f.a) * d + rnd(0.6, 1.5),
          P = R.G.fx?.P;
        if (!P) continue;
        P.emit(
          DUST,
          R.X + x,
          Math.max(0.4, y),
          R.Z + z,
          rnd(0.6, 3.2),
          rnd(0.8, 3.0),
          rnd(-0.6, 1.4),
          rnd(1.4, 2.8),
          1.0,
          rnd(2.8, 4.6),
          PALE,
          0.27,
          0,
          0.9,
          0,
          0.14,
        );
        if (Math.random() < 0.5) R.G.fx?.embers?.(R.X + x, Math.max(0.6, y), R.Z + z, { n: 2, r: 0.8, up: 0.9 });
      }
    }
    if (k >= 1) {
      for (const f of list) f.hinge.visible = false;
      done = true;
    }
  };
  // and what hangs under the roof comes down with it, one after the other: they have the whole picture, and nothing is left before his face
  R.anim.push((dt, g) => {
    if (t < 0 || done || g < 0.98 || !(dt > 0)) return;
    t += dt;
    let rest = true;
    (R.hung || []).forEach((h, i) => {
      if (!h.let && t > 0.42 + i * 0.52) {
        h.let = true;
        h.drop();
      }
    });
    list.forEach((f, i) => {
      if (f.state === 0) {
        rest = false;
        if (t > wait + i * gap) let_go(f);
        return;
      }
      if (f.state === 2) return;
      rest = false;
      // a slab that turns around its lower edge: slow, slower than one can bear, and then all at once
      for (let n = Math.max(1, Math.ceil(dt / 0.012)), q = 0; q < n; q++) {
        const h = dt / n;
        f.v += ((1.5 * G0) / f.h) * Math.sin(Math.min(f.a + 0.035, 1.75)) * h;
        f.a += f.v * h;
        if (f.a >= f.end) {
          f.a = f.end;
          if (f.v > 0.5) {
            if (!f.hit) {
              f.hit = true;
              land(f);
            }
            f.v *= -0.085;
          } else {
            f.v = 0;
            f.state = 2;
            break;
          }
        }
      }
      f.hinge.rotation.set(0, 0, 0);
      f.hinge.quaternion.setFromAxisAngle(V.set(...f.ax), f.a);
      f.hinge.rotation.setFromQuaternion(f.hinge.quaternion);
      if (!f.hit && (f.dust += dt) > 0.07 && f.a > 0.05) {
        f.dust = 0;
        const [x, z] = at(f, (rng() * 2 - 1) * f.half, -1.2);
        R.G.fx?.dust?.(R.X + x, 1.8, R.Z + z, { n: 2, r: 0.9, a: 0.34, life: 1.6, col: PALE });
      }
    });
    R.world.open = Math.min(1, Math.max(R.world.open, list.reduce((p, f) => p + Math.min(1, f.a / 1.2), 0) / list.length));
    if (rest) {
      if (gone) crumble(dt);
      else done = true;
    }
  });
  // the queen has fallen; or he has nobody and was in check for the first time
  acts(R, (n, type) => {
    if (n === 'king' || (n === 1 && type !== 'kq')) {
      if (t < 0 && look) R.world.changeLook(look, 2.6);
      go();
    }
  });
  R.unfold = go;
  return { go, list };
}
