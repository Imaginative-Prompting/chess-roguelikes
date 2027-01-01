// What a hall does when the fight in it turns. Every king has his own: the last fires go out, a tower falls with the rook, a house loses its walls (unfold.js).
import * as THREE from 'three';
import { W, crash } from './blocks.js';
import { SMOKE, DUST } from '../fx/particles.js';

const rnd = (a, b) => a + (b - a) * Math.random(),
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  SNOW = [0.8, 0.9, 1.05],
  PALE = [0.8, 0.76, 0.7];
/** f(turn, type): 1, 2, ... = he was in check and got away; 'king' = whoever stood in front of him has fallen; 'mate'. type: 'k' alone, 'kr' with the rook, 'kq' with the queen */
export function acts(R, f) {
  let type = 'k';
  R.bye.push(
    R.G.bus?.on?.('fight', (e) => {
      if (e.t === 'bossIntro') type = e.type;
      else if (e.t === 'phase') f(e.n, e.type || type);
      else if (e.t === 'mate') f('mate', type);
    }),
  );
}
const say = (R, kind, x, z, power, o = {}) => {
  const [X, Z] = W(R, x, z);
  R.G.bus?.emit?.('prop', { kind, x: X, z: Z, power, ...o });
};
/** a clock for things that happen one after the other, in the time of the fight */
export function later(R) {
  const L = [];
  R.anim.push((dt, g) => {
    if (g < 0.9 || !(dt > 0) || !L.length) return;
    for (const j of [...L])
      if ((j.t -= dt) <= 0) {
        L.splice(L.indexOf(j), 1);
        j.f();
      }
  });
  return (t, f) => L.push({ t, f });
}

// ------------------------------------------------------------------ I. the storm comes in and takes the light
/** every fire of the hall goes out, the ones at the windward side first. keep(f): these stay */
export function blowOut(R, wait, { from = [-1, -0.5], span = 1.5, keep = null } = {}) {
  const l = R.fires
      .filter((f) => !f.out && !f.lamp && !keep?.(f))
      .map((f) => ({ f, d: f.x * -from[0] + f.z * -from[1] + rnd(-2, 2) }))
      .sort((a, b) => a.d - b.d),
    d0 = l[0]?.d ?? 0,
    d1 = Math.max(d0 + 1, l.at(-1)?.d ?? 1);
  for (const { f, d } of l)
    wait(((d - d0) / (d1 - d0)) * span, () => {
      // it lies down in the wind once more, and is gone
      const s0 = f.h.size,
        k0 = f.h.k,
        big = s0 > 0.6;
      let t = 0;
      const T = big ? 0.55 : 0.16;
      f.dying = true;
      R.anim.push((dt) => {
        if (t > T || !(dt > 0)) return;
        t += dt;
        const q = clamp(t / T);
        f.h.k = k0 * (1 - q) * (0.75 + 0.25 * Math.sin(t * 60));
        f.h.size = s0 * (1 + 0.5 * Math.sin(q * 3.14)) * (1 - 0.6 * q);
        if (t >= T) {
          f.h.k = 0;
          f.out = true;
          const fx = R.G.fx,
            [X, Z] = W(R, f.x, f.z);
          if (big) {
            fx?.embers?.(X, f.y, Z, { n: 26, r: 0.7, up: 1.2 });
            for (let i = 0; i < 5; i++)
              fx?.P?.emit?.(
                SMOKE,
                X,
                f.y,
                Z,
                rnd(1, 3.4),
                rnd(0.7, 1.7),
                rnd(0.4, 1.6),
                rnd(1.8, 3),
                0.3,
                rnd(1.4, 2.2),
                [0.32, 0.33, 0.36],
                0.4,
                0,
                0.5,
                0,
                0.25,
              );
            say(R, 'fire', f.x, f.z, 3, { act: 'out' });
          } else fx?.P?.emit?.(SMOKE, X, f.y + 0.1, Z, 1.2, 0.5, 0.5, 1.2, 0.08, 0.5, [0.4, 0.4, 0.42], 0.3, 0, 0.6, 0, 0.2);
        }
      });
    });
}
/** snow that runs over the floor */
export function drift(R, { wind = [8, 3], rate = 9, col = SNOW, a = 0.13 } = {}) {
  const s = { k: 0 };
  let acc = 0;
  R.anim.push((dt, g) => {
    if (g < 0.98 || !(dt > 0) || s.k <= 0) return;
    acc += dt * rate * s.k;
    while (acc > 1) {
      acc--;
      const up = Math.random() < 0.6,
        x = up ? -13 : rnd(-13, 6),
        z = rnd(-13, 11),
        [X, Z] = W(R, x, z);
      R.G.fx?.P?.emit?.(
        DUST,
        X,
        rnd(0.15, 0.6),
        Z,
        wind[0] * rnd(0.8, 1.5),
        rnd(0, 0.35),
        wind[1] * rnd(0.6, 1.4),
        rnd(1.6, 2.8),
        0.7,
        rnd(2.0, 3.4),
        col,
        a * s.k,
        0,
        0.35,
        0,
        0.12,
      );
    }
  });
  return s;
}

// ------------------------------------------------------------------ II. the tower
/** a round tower tips over like a piece on a board. items: what turns (standing at x z), r: radius of its foot, h: height, (dx dz): which way */
export function topple(R, items, { x, z, r = 2.9, h = 9.5, dx, dz, deb = 'stone', col = PALE, end = Math.PI / 2 - 0.02, onLand } = {}) {
  const L = Math.hypot(dx, dz) || 1,
    ux = dx / L,
    uz = dz / L,
    ax = new THREE.Vector3(uz, 0, -ux),
    q = new THREE.Quaternion(),
    q0 = items.map((it) => new THREE.Quaternion().setFromEuler(new THREE.Euler(it.rx, it.ry, it.rz))),
    e = new THREE.Euler(),
    q1 = new THREE.Quaternion();
  let a = 0,
    v = 0.16,
    hit = false,
    done = false,
    acc = 0;
  const fx = R.G.fx;
  const at = (s, d) => W(R, x + ux * d - uz * s, z + uz * d + ux * s);
  for (let i = 0; i < 26; i++) {
    const g = (i / 26) * 6.283,
      [X, Z] = W(R, x + Math.cos(g) * r, z + Math.sin(g) * r);
    fx?.dust?.(X, 0.6, Z, { n: 2, r: 1.2, a: 0.4, life: 1.6, col });
  }
  R.G.cam?.shake?.(0.3);
  say(R, 'tower', x, z, 4, { act: 'break' });
  R.anim.push((dt) => {
    if (done || !(dt > 0)) return;
    for (let n = Math.max(1, Math.ceil(dt / 0.012)), i = 0; i < n; i++) {
      const s = dt / n;
      v += ((1.5 * 17) / h) * Math.sin(Math.min(a + 0.05, 1.6)) * s;
      a += v * s;
      if (a >= end) {
        a = end;
        if (v > 0.5) {
          if (!hit) land();
          hit = true;
          v *= -0.07;
        } else {
          v = 0;
          done = true;
          break;
        }
      }
    }
    q.setFromAxisAngle(ax, a);
    items.forEach((it, i) => {
      e.setFromQuaternion(q1.multiplyQuaternions(q, q0[i]));
      it.rx = e.x;
      it.ry = e.y;
      it.rz = e.z;
      it.x = x + ux * r * (1 - Math.cos(a));
      it.z = z + uz * r * (1 - Math.cos(a));
      it.y = r * Math.sin(a);
      it.b.dirty = true;
    });
    if (!hit && (acc += dt) > 0.05) {
      acc = 0;
      const [X, Z] = at(rnd(-r, r), r * 0.6);
      fx?.dust?.(X, 0.8, Z, { n: 1, r: 1.3, a: 0.36, life: 1.5, col });
    }
  });
  const land = () => {
    for (let i = 0; i < 26; i++) {
      const d = r + (i / 25) * h,
        s = i % 2 ? r : -r,
        [X, Z] = at(s, d),
        w = rnd(4, 11) * (s > 0 ? 1 : -1);
      fx?.P?.emit?.(DUST, X, 0.6, Z, -uz * w, rnd(1.5, 5), ux * w, rnd(1.5, 2.6), 1.3, rnd(4, 7), col, 0.6, 0.5, 2.3, 0, 0.1);
      if (i % 3 === 0) {
        crash(R, deb, x + ux * d - uz * s * 0.6, 1.6, z + uz * d + ux * s * 0.6, 7, -uz * Math.sign(s), ux * Math.sign(s), 3.4, {
          size: 2.4,
        });
        fx?.P?.emit?.(SMOKE, X, 1.2, Z, rnd(-1, 1), rnd(1.4, 3), rnd(-1, 1), rnd(2.6, 4), 1.4, rnd(4, 6), col, 0.34, 0, 0.8, 0, 0.25);
      }
    }
    const [X, Z] = at(0, h * 0.7);
    fx?.shockwave?.(X, 0.6, Z, 13, 0.6, 0.4);
    R.loose.blast(x * 0.75, z * 0.75, 13, 1.2);
    R.G.cam?.shake?.(0.8);
    for (const g of R.onWall) g(x * 0.9, z * 0.9, 4);
    say(R, 'tower', x + ux * h * 0.5, z + uz * h * 0.5, 5, { act: 'land' });
    onLand?.();
  };
}
/** lightning: a jagged line out of the sky down to x y z (metres of the room) and the light it throws */
export function lightning(R, x, y, z, { k = 1, near = true, from = [rnd(-5, 5), 30, rnd(-9, -3)] } = {}) {
  const fx = R.G.fx,
    [X, Z] = W(R, x, z),
    white = [11, 13, 19];
  R.world.bolt?.(k, [x + from[0], 16, z + from[2] + 6]);
  if (near) {
    const n = 17,
      pts = [[X + from[0], from[1], Z + from[2]]];
    let jx = 0,
      jz = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        e = 1 - t;
      jx = (jx * 0.55 + rnd(-1.5, 1.5)) * Math.min(1, e * 5);
      jz = (jz * 0.55 + rnd(-1.5, 1.5)) * Math.min(1, e * 5);
      pts.push([X + from[0] * e + jx, from[1] + (y - from[1]) * t, Z + from[2] * e + jz]);
    }
    const line = (a, b, w, l, c) =>
      fx?.slash?.(
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
        (b[0] - a[0]) * 0.95,
        (b[1] - a[1]) * 0.95,
        (b[2] - a[2]) * 0.95,
        w,
        white,
        l,
        c,
      );
    for (let i = 0; i < n; i++) {
      line(pts[i], pts[i + 1], 0.42, 0.3, 1.6);
      line(pts[i], pts[i + 1], 1.5, 0.2, 0.22);
      if (i % 4 === 2) {
        let p = pts[i];
        const dx = rnd(-1.4, 1.4),
          dz = rnd(-1, 1);
        for (let k = 0; k < 4; k++) {
          const b = [p[0] + dx + rnd(-0.6, 0.6), p[1] - rnd(0.7, 1.3), p[2] + dz + rnd(-0.6, 0.6)];
          line(p, b, 0.24 - k * 0.04, 0.2, 0.9);
          p = b;
        }
      }
    }
    fx?.flare?.(X, y, Z, 3.4, white, 0.16, 0.8);
    fx?.sparks?.(X, y, Z, { n: 80, power: 5, up: 0.9, col: [9, 10, 13] });
    fx?.flash?.(X, y + 1.5, Z, [9, 11, 16], 420, 0.24, 30);
  }
  say(R, 'thunder', x, z, near ? 5 : 2 + 2 * k, { act: near ? 'near' : 'far', wait: near ? 0 : rnd(0.5, 1.6) });
}
/** from now on it thunders every few seconds, somewhere behind the walls */
export function thunder(R, { every = [6, 11], k = [0.45, 0.8] } = {}) {
  const s = { on: true, every };
  let t = rnd(...every);
  R.anim.push((dt, g) => {
    if (!s.on || g < 0.98 || !(dt > 0) || (t -= dt) > 0) return;
    t = rnd(...s.every);
    lightning(R, rnd(-14, 14), 0, rnd(-30, -16), { k: rnd(...k), near: false });
  });
  return s;
}
