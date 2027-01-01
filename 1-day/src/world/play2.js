// More of what happens in the windows (play.js), three that look at the fight itself:
//   salon  the playing hall: an audience along the lower edge of the window. In the opening the hall is full, in the endgame three are left. A brilliant move brings them to their feet, a heavy blow makes them duck,
//          they lean to where you are, and when nothing happens for long somebody goes home. The press may only take pictures in the first minutes (level III), and when something great happens
//   work   the workshop: a turner at his lathe. Every blow of yours drives his chisel: out of the raw block comes the very piece you are fighting, from the top down, as his strength goes. When he falls it is finished
//   flag   the hall: his banner on its pole. It sinks with his strength; with him it falls
// Everything in metres of the floor, y up = away from the window; silhouettes in shapes.js; tools (put, ease, clamp) come from play.js
import * as THREE from 'three';
import { wavy, rnd } from '../render/windows.js';

export const SIZE2 = { salon: [15.5, 11.5], work: [14.5, 11], flag: [12, 13] };
const any = (l) => l[Math.floor(Math.random() * l.length)],
  arch = (x, X, Y, w, h) => {
    x.beginPath();
    x.moveTo(X, Y);
    x.lineTo(X + w, Y);
    x.lineTo(X + w, Y + h - w / 2);
    x.arc(X + w / 2, Y + h - w / 2, w / 2, 0, Math.PI);
    x.closePath();
  };

export const GLASS2 = {
  // three tall windows, round at the top
  salon: (W, L) => (x) => {
    const R = rnd(41),
      w = (W - 1.9) / 3;
    for (let i = 0; i < 3; i++) {
      const X = 0.35 + i * (w + 0.6);
      x.save();
      arch(x, X, 0.3, w, L - 0.6);
      x.clip();
      wavy(x, X, 0.3, w, L - 0.6, R, 236);
      x.fillStyle = '#000';
      x.fillRect(X + w / 2 - 0.035, L * 0.5, 0.07, L);
      for (const v of [0.5, 0.74]) x.fillRect(X, L * v - 0.035, w, 0.07);
      x.restore();
    }
  },
  // one broad window of a workshop, a pane mended with paper; a saw hangs in it
  work: (W, L) => (x) => {
    const R = rnd(53),
      nx = 3,
      ny = 2,
      y0 = 0.35,
      w = (W - 0.7) / nx,
      h = (L - 0.7) / ny;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) wavy(x, 0.35 + i * w + 0.075, y0 + j * h + 0.075, w - 0.15, h - 0.15, R, i === 2 && j === 1 ? 175 : 238);
    x.fillStyle = x.strokeStyle = '#000';
    const top = L - 0.5;
    x.save();
    x.translate(W * 0.225, top);
    x.rotate(0.05);
    x.beginPath();
    x.moveTo(-0.16, 0);
    x.lineTo(0.16, 0);
    x.lineTo(0.42, -2.05);
    x.lineTo(-0.22, -2.05);
    x.closePath();
    x.fill();
    x.lineWidth = 0.17;
    x.strokeRect(-0.3, -2.75, 0.66, 0.66);
    x.restore(); // a saw
  },
  // a tall pointed window
  flag: (W, L) => (x) => {
    const R = rnd(61),
      w = W * 0.92,
      X = W * 0.04,
      h = L - 0.6,
      a = h * 0.62;
    x.beginPath();
    x.moveTo(X, 0.3);
    x.lineTo(X + w, 0.3);
    x.lineTo(X + w, a);
    x.quadraticCurveTo(X + w, h * 0.86, X + w / 2, h + 0.3);
    x.quadraticCurveTo(X, h * 0.86, X, a);
    x.closePath();
    x.clip();
    wavy(x, 0, 0, W, L, R, 238);
    x.fillStyle = '#000';
    x.fillRect(X + w / 2 - 0.08, 0, 0.16, L);
    for (let i = 1; i < 4; i++) x.fillRect(0, (L * i) / 4 - 0.04, W, 0.08);
  },
};

/** who you are fighting: { kind, k: what is left of him, 0..1 } */
const foeOf = (R) => {
  let b = null;
  for (const e of R.ents || [])
    if (e.side === 'b' && e.maxHp && (!b || (e.role === 'enemy' && b.role !== 'enemy') || (e.role === b.role && e.maxHp > b.maxHp))) b = e;
  return b && { kind: b.kind, k: b.dead ? 0 : Math.max(0, Math.min(1, b.hp / b.maxHp)) };
};
const heroOf = (R) => R.ents?.find((e) => e.role === 'hero') || null;

export const acts = ({ put, ease, clamp, black }) => ({
  /** the audience of the playing hall */
  salon(st, R, { say, hear }) {
    const n = [3, 8, 13][R.level - 1],
      s = 0.0285,
      crowd = [],
      names = ['manA', 'ladyA', 'manB', 'ladyB', 'manC', 'manD', 'ladyC'],
      hats = [];
    let quiet = 0,
      mood = null,
      mt = 0,
      over = null,
      shots = R.level === 3 ? [0.8, 2.3, 3.1, 5.2, 6.6] : [],
      t = 0,
      side = 0;
    const seats =
      R.level === 1
        ? [
            [1, 0],
            [4, 0],
            [5, 0],
          ]
        : [...[0, 1, 2, 3, 4, 5, 6].map((i) => [i, 0]), ...[0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((i) => [i, 1])];
    seats.slice(0, n).forEach(([i, row], k) => {
      // the ones behind first, a little lighter
      const g = new THREE.Group(),
        kind = names[(k * 3 + (R.seed || 0)) % 7],
        w = row ? 0.92 : 1,
        arms = [-1, 1].map((d) => {
          const a = put(st, g, 'arm', d * 21, 26);
          a.k(0);
          return a;
        }),
        body = put(st, g, kind);
      body.k(row ? 0.86 : 1);
      st.root.add(g);
      crowd.push({
        g,
        arms,
        x: 1.55 + i * 2.06,
        y: 0.25 + row * 0.95,
        s: s * w * (kind.startsWith('lady') ? 0.95 : 1),
        ph: k * 2.1,
        slow: 0.7 + ((k * 0.37) % 0.6),
        late: (k * 0.29) % 0.22,
        up: 0,
        lean: 0,
        gone: 0,
        away: 0,
        dir: i < 3 ? -1 : 1,
        keen: (k * 0.53) % 1,
      });
    });
    const flash = () => {
      const d = Math.random() < 0.5 ? -1 : 1;
      R.G.fx?.flash?.(R.X + d * (7.4 + Math.random() * 2), 2.6, R.Z + 6.5 + Math.random() * 3, [1, 0.96, 0.88], 95, 0.13, 26);
      say('press', 'flash', { x: R.X + d * 8, z: R.Z + 8 });
    };
    hear((p, e) => {
      if (e.t === 'end' || (e.t === 'death' && e.hero)) {
        over = e.t === 'end' && e.won ? 'won' : 'lost';
        mood = over;
        mt = 0;
        if (over === 'won') {
          for (let i = 0; i < Math.min(4, crowd.length); i++) {
            const c = crowd[(i * 5 + 2) % crowd.length],
              h = put(st, st.root, 'hat', c.x, c.y + 2, s);
            hats.push({
              h,
              x: c.x,
              y: c.y + 2,
              vx: (Math.random() - 0.5) * 1.6,
              vy: 6.5 + Math.random() * 2.5,
              r: (Math.random() - 0.5) * 7,
              wait: 0.25 + i * 0.16,
            });
            h.k(0);
          }
          if (R.level > 1) shots.push(t + 0.7, t + 1.5);
        }
        return;
      }
      if (over) return;
      if (e.t === 'hit' || p > 0.5) quiet = 0;
      if (e.best) {
        mood = 'up';
        mt = 0;
        if (R.level > 1 && !(shots[0] < t + 1.2)) shots.unshift(t + 0.35);
      } else if (e.t === 'perfect' || e.t === 'good') {
        if (mood !== 'up') {
          mood = 'clap';
          mt = 0;
        }
      } else if (p > 0.6 && mood !== 'up' && mood !== 'clap') {
        mood = 'duck';
        mt = 0;
      }
    });
    return (dt) => {
      t += dt;
      mt += dt;
      quiet += dt;
      if (shots.length && t > shots[0]) {
        shots.shift();
        flash();
      }
      const h = heroOf(R);
      side += ((h ? clamp(h.rx / 9, -1, 1) : 0) - side) * Math.min(1, dt * 2);
      if (quiet > 13 && !over && crowd.length > 4) {
        const c = any(crowd.filter((q) => !q.gone));
        if (c) c.gone = 1;
        quiet = 6;
      } // nothing happens here. Good night
      for (const c of crowd) {
        const u = mt - c.late * (mood === 'duck' ? 0.4 : 1);
        let up = 0,
          arm = 0;
        if (mood === 'up') {
          up = ease(u * 6) * ease((1.9 - u) * 2);
          arm = up;
        } else if (mood === 'clap') {
          up = c.keen > 0.4 ? 0.45 * ease(u * 7) * ease((0.9 - u) * 3) : 0;
          arm = c.keen > 0.7 ? up * 2 : 0;
        } else if (mood === 'duck') up = -0.42 * ease(u * 14) * ease((0.42 - u) * 5);
        else if (mood === 'won') {
          up = ease(u * 4);
          arm = up;
        } else if (mood === 'lost') up = -0.5 * ease(u * 1.4);
        if (mood && !over && mt > 2.4) mood = null;
        if (c.gone && quiet < 1 && !over) c.gone = 0;
        c.away = clamp(c.away + (c.gone ? dt * 0.42 : -dt * 0.7), 0, 1);
        c.up += (up - c.up) * Math.min(1, dt * 22);
        const tt = st.t || 0,
          hop = arm > 0.3 ? Math.abs(Math.sin(tt * 7 + c.ph)) * 0.1 : 0,
          walk = c.away > 0 && c.away < 1 ? Math.abs(Math.sin(tt * 6)) * 0.07 : 0;
        c.g.position.set(
          c.x + side * 0.24 + Math.sin(tt * 0.5 * c.slow + c.ph) * 0.05 + c.dir * ease(c.away) * 11,
          c.y + c.up * 1.15 + hop + walk + ease(c.away * 5) * 0.5,
          0,
        );
        c.g.scale.set(c.s, c.s * (1 + Math.min(0, c.up) * 0.25), 1);
        c.g.rotation.z = -side * 0.09 + Math.sin(tt * 0.37 * c.slow + c.ph) * 0.025;
        c.g.visible = c.away < 1;
        c.arms.forEach((a, i) => {
          const d = i ? 1 : -1;
          a.k(arm > 0.05 ? Math.min(1, arm * 1.4) : 0);
          a.rotation.z = -d * (1.5 - 1.2 * Math.min(1, arm)) + Math.sin(tt * 11 + c.ph + i) * 0.16 * arm;
        });
      }
      for (const q of hats) {
        q.wait -= dt;
        if (q.wait > 0) continue;
        q.h.k(1);
        q.vy -= 9 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.h.position.set(q.x, q.y, 0);
        q.h.rotation.z += q.r * dt;
        if (q.y < 0) q.h.k(0);
      }
    };
  },

  /** the turner. What stands between his two centres is whoever you are fighting */
  work(st, R, { say, hear }) {
    const s = 0.0335,
      ax = [5.55, 3.42],
      x0 = ax[0] - 106 * s,
      len = 201 * s,
      base = put(st, st.root, 'lathe', ax[0], ax[1], s),
      tail = put(st, st.root, 'tail', x0 + len, ax[1], s),
      wheel = put(st, st.root, 'wheel', 1.75, 1.75, 0.0125),
      stuff = new THREE.Group(),
      block = put(st, stuff, 'block'),
      man = new THREE.Group(),
      legs = put(st, man, 'turner'),
      up = put(st, st.root, 'limb'),
      low = put(st, st.root, 'limb'),
      tool = put(st, st.root, 'chisel');
    void base;
    void legs;
    st.root.add(stuff, man);
    const NAME = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' },
      HIGH = { p: 97, r: 99, n: 131, b: 121, q: 127, k: 148 },
      WIDE = { p: 26, r: 29, n: 45, b: 28, q: 29, k: 30 },
      chips = Array.from({ length: 14 }, () => {
        const c = put(st, st.root, 'chip', 0, 0, 0.024);
        c.k(0);
        return { c, t: 9 };
      });
    let long = len * 0.95,
      piece = null,
      kind = null,
      q = 1,
      k = 1,
      wide = 28,
      push = 0,
      spin = 0,
      speed = 1,
      slip = 0,
      over = null,
      ot = 0,
      look = 0,
      at = 0;
    stuff.position.set(x0, ax[1], 0);
    /** an arm of two parts from a to b, the elbow hanging */
    const reach = (A, B) => {
      const dx = B[0] - A[0],
        dy = B[1] - A[1],
        d = Math.min(Math.hypot(dx, dy), 2.7),
        a = Math.atan2(dy, dx),
        half = 1.38,
        w = -Math.acos(clamp(d / 2 / half, 0, 1)),
        e = [A[0] + Math.cos(a + w) * half, A[1] + Math.sin(a + w) * half],
        set = (o, p, r) => {
          o.position.set(p[0], p[1], 0);
          o.rotation.z = Math.atan2(r[1] - p[1], r[0] - p[0]) - Math.PI / 2;
          const l = Math.hypot(r[0] - p[0], r[1] - p[1]);
          o.scale.set(s, l / 40, 1);
        };
      set(up, A, e);
      set(low, e, B);
    };
    const fly = (n, x, y) => {
      for (let i = 0; i < n; i++) {
        const c = chips.find((v) => v.t > 1.4);
        if (!c) return;
        Object.assign(c, { t: 0, x, y, vx: 0.8 + Math.random() * 2.6, vy: 2 + Math.random() * 3.4, r: (Math.random() - 0.5) * 16 });
      }
    };
    hear((p, e) => {
      if (e.t === 'end') {
        over = e.won ? 'won' : 'lost';
        ot = 0;
        return;
      }
      if (e.t !== 'hit') return;
      if (e.hero) slip = 1;
      else {
        push = 1;
        fly(3 + Math.round(p * 6), at, ax[1] + 0.5);
      }
    });
    return (dt) => {
      const f = foeOf(R);
      if (f && f.kind !== kind && !over) {
        kind = f.kind;
        piece?.removeFromParent();
        piece = put(st, stuff, NAME[kind] || 'pawn', 0, 0, 1, -Math.PI / 2);
        const m = Math.min((len * 0.93) / HIGH[kind], 1.12 / WIDE[kind]);
        piece.scale.set(m, m, 1);
        wide = WIDE[kind] * m;
        long = HIGH[kind] * m * 1.03;
      }
      if (f && !over) k = f.k;
      if (over === 'won') k = 0;
      q += (k - q) * Math.min(1, dt * 5);
      push = Math.max(0, push - dt * 2.4);
      slip = Math.max(0, slip - dt * 1.2);
      speed += ((over || slip > 0.4 ? 0 : 1 + push * 1.4) - speed) * Math.min(1, dt * 3);
      spin += dt * speed * 5;
      wheel.rotation.z = -spin * 0.55;
      const tt = st.t || 0;
      const left = clamp(0.02 + q),
        flut = kind === 'n' ? 0 : 0.05 * Math.sin(spin * 4.5) * Math.min(1, speed),
        front = left * long;
      block.scale.set(Math.max(0.001, front / 100), ((wide || 28 * s) / 28) * (1.04 + flut), 1);
      block.visible = front > 0.3;
      tail.position.x += (x0 + long * 1.01 - tail.position.x) * Math.min(1, dt * (st.t < 0.2 ? 60 : 5));
      at = x0 + front;
      // he stands beside the place he works at, the chisel lies on the edge of the raw wood; for every blow he leans into it. When you are hurt he slips and looks up
      const T = [at - 0.1 + push * 0.16, ax[1] + (wide || 28 * s) * 0.8 + Math.sin(tt * 7) * 0.02 * speed + slip * 0.5],
        mx = clamp(at - 3.0 + push * 0.35, 1.0, 12.6);
      man.position.x += (mx - man.position.x) * Math.min(1, dt * (st.t < 0.2 ? 60 : 3));
      man.position.y = 0.1;
      man.scale.set(s, s, 1);
      man.rotation.z = -0.08 - push * 0.09 + slip * 0.08 - (over === 'lost' ? 0.1 : 0);
      if (over === 'won') {
        // finished: he takes it off and holds it against the light
        ot += dt;
        const u = ease((ot - 0.25) * 1.3),
          h = [ax[0] + 0.7, 6.2];
        stuff.position.set(x0 + (h[0] - x0) * u, ax[1] + (h[1] - 0.2 - ax[1]) * u, 0);
        stuff.rotation.z = (u * Math.PI) / 2;
        stuff.scale.setScalar(1 - 0.36 * u);
        if (ot - dt < 0.3 && ot >= 0.3) say('turner', 'done');
        const S = [man.position.x + 0.55, 4.75];
        reach(S, [stuff.position.x - 0.35 * u + 0.4 * (1 - u), stuff.position.y - 0.1 + 0.5 * (1 - u)]);
        tool.k(0);
        man.rotation.z = -0.04;
        man.position.x += (h[0] - 2.5 - man.position.x) * Math.min(1, dt * 4);
      } else {
        const S = [man.position.x + 0.7 + push * 0.2, 4.72],
          a = Math.atan2(S[1] + 0.25 - T[1], S[0] - T[0]),
          H = [T[0] + Math.cos(a) * 1.55, T[1] + Math.sin(a) * 1.55];
        reach(S, H);
        tool.position.set(H[0] + Math.cos(a) * 0.3, H[1] + Math.sin(a) * 0.3, 0);
        tool.scale.set(s, s, 1);
        tool.rotation.z = a + Math.PI / 2;
      }
      for (const c of chips) {
        if (c.t > 1.4) continue;
        c.t += dt;
        c.vy -= 8 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.c.position.set(c.x, c.y, 0);
        c.c.rotation.z += c.r * dt;
        c.c.k(c.t > 1.4 || c.y < 0 ? 0 : 1);
      }
      void look;
    };
  },

  /** his banner */
  flag(st, R, { hear }) {
    const px = st.W * 0.235,
      H = st.L * 0.9,
      pole = put(st, st.root, 'pole', px, H, 0.022);
    pole.scale.set(0.03, H / 100, 1);
    const n = 18,
      geo = new THREE.PlaneGeometry(1, 1, n, 2),
      P = geo.attributes.position,
      m = black(st.cloth);
    const flag = new THREE.Mesh(geo, m);
    flag.frustumCulled = false;
    st.mine.push(m, geo);
    st.root.add(flag);
    const w = st.W * 0.56,
      h = st.L * 0.27;
    let y = H - h * 0.62,
      k = 1,
      gust = 0,
      over = null,
      vy = 0,
      t = 0,
      limp = 0;
    hear((p, e) => {
      if (e.t === 'end') over = e.won ? 'won' : 'lost';
      else gust = Math.min(1.4, gust + p * 0.7);
    });
    return (dt) => {
      t += dt * (1 + gust * 0.8);
      gust = Math.max(0, gust - dt * 0.7);
      const f = foeOf(R);
      if (f && !over) k = f.k;
      const low = h * 0.55,
        top = H - h * 0.62;
      if (over === 'won') {
        vy -= 14 * dt;
        y += vy * dt;
        limp = Math.min(1, limp + dt * 2.5);
      } else y += ((over === 'lost' ? top : low + (top - low) * k) - y) * Math.min(1, dt * 1.7);
      flag.visible = y > -h;
      const amp = (0.3 + gust * 0.28) * (1 - limp * 0.6);
      for (let j = 0; j <= 2; j++)
        for (let i = 0; i <= n; i++) {
          const u = i / n,
            v = 1 - j / 2,
            a = u * (0.35 + 0.65 * u) * amp,
            q = u * 7.2 - t * 5.2,
            sag = (0.55 + limp * 3.2) * u * u;
          P.setXYZ(
            j * (n + 1) + i,
            px + u * w * (1 - limp * 0.55) * (0.985 - 0.02 * Math.cos(q)),
            y + (v - 0.5) * h * (1 - 0.1 * Math.sin(q + 0.8) * u) + Math.sin(q) * a - sag,
            0,
          );
        }
      P.needsUpdate = true;
    };
  },
});

/** the cloth of the banner: heavy, with his sign cut out of it, forked at its end */
export function cloth() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 256, 128);
  x.filter = 'blur(2px)';
  x.fillStyle = '#000';
  x.beginPath();
  x.moveTo(-6, 8);
  x.lineTo(247, 8);
  x.lineTo(196, 64);
  x.lineTo(247, 120);
  x.lineTo(-6, 120);
  x.closePath();
  x.fill();
  x.strokeStyle = x.fillStyle = '#c9c9c9';
  x.lineWidth = 6;
  x.beginPath();
  x.moveTo(92, 24);
  x.lineTo(132, 64);
  x.lineTo(92, 104);
  x.lineTo(52, 64);
  x.closePath();
  x.stroke();
  x.beginPath();
  x.arc(92, 64, 13, 0, 7);
  x.fill();
  return c;
}
