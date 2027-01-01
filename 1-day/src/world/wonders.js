// The one thing in a room that nobody forgets. Every one of them answers when somebody touches it.
import * as THREE from 'three';
import { mesh } from './geo.js';
import { PI, W, crash, solid, both, picture, glyph, twin, FONT } from './blocks.js';
import { spin } from './places2.js';
import { BOOK, sheetGeo } from './parts4.js';
import { trap } from './traps.js';
import { clamp } from '../core/math.js';

const say = (R, kind, x, z, p, more) => {
  const [X, Z] = W(R, x, z);
  R.G.bus?.emit?.('prop', { kind, x: X, z: Z, power: p, ...more });
};
/** something only this room can do has happened: { id, ... }. The voices and the scorebook may care */
export const secret = (R, id, more = {}) => {
  if (!R.quiet) R.G.bus?.emit?.('room:secret', { id, style: R.style, ...more });
};
const hero = (R) => R.ents.find((e) => e.role === 'hero') || R.ents[0];
const on = (list, v) => {
  for (const i of list) {
    i.on = v;
    i.b.dirty = true;
  }
};

/** a small figure gets up, looks round, and leaves in hops */
export function leaves(R, it, path, { wait = 1.1, hop = 0.8, time = 0.3, end = () => {} } = {}) {
  let t = -1,
    seg = 0,
    d = 0,
    from = null,
    to = null;
  const s = it.s,
    step = () => {
      const [px, pz] = path[seg];
      const dx = px - it.x,
        dz = pz - it.z,
        l = Math.hypot(dx, dz);
      if (l < 0.12) {
        seg++;
        if (seg >= path.length) return false;
        return step();
      }
      const k = Math.min(1, hop / l);
      from = [it.x, it.z];
      to = [it.x + dx * k, it.z + dz * k];
      it.ry = Math.atan2(dx, dz);
      return true;
    };
  R.anim.push((dt) => {
    if (t < 0 || !it.on || dt <= 0) return;
    t += dt;
    it.b.dirty = true;
    if (t < wait) {
      const k = t / wait;
      it.ry += Math.sin(k * 14) * dt * 2.2;
      it.s = [s, s * (1 + 0.03 * Math.sin(t * 9)), s];
      return;
    }
    if (!from && !step()) {
      it.on = false;
      t = -1;
      end();
      return;
    }
    d += dt / time;
    if (d >= 1) {
      it.x = to[0];
      it.z = to[1];
      it.y = 0;
      from = null;
      d = 0;
      say(R, 'hop', it.x, it.z, 0.4);
      return;
    }
    it.x = from[0] + (to[0] - from[0]) * d;
    it.z = from[1] + (to[1] - from[1]) * d;
    it.y = Math.sin(d * PI) * 0.42 * (s / 1.4);
    const q = Math.sin(d * PI);
    it.s = [s * (1 - 0.05 * q), s * (0.93 + 0.12 * q), s * (1 - 0.05 * q)];
  });
  return {
    go() {
      if (R.quiet) {
        it.on = false;
        it.b.dirty = true;
        end();
      } else t = 0;
    },
  };
}

// ================================================================== the hall: somebody hides a pawn in each hand and holds them out to you
export function hands(R, K, { z = -10.7 } = {}) {
  const { level } = R,
    S = 4.4,
    P = (x, ry, u, v = 0) => [x + Math.sin(ry) * u * S + Math.cos(ry) * v * S, z + Math.cos(ry) * u * S - Math.sin(ry) * v * S];
  K.mats.sculpt.userData.u.uOld.value = [1, 0.8, 0][level - 1];
  const nudge = (o) => {
    let a = 0,
      ax = 0,
      az = 1,
      t = 0;
    spin(R, o, (i, dt) => {
      if (a < 0.002) return;
      t += dt;
      a *= Math.exp(-dt * 1.5);
      i.rx = az * Math.sin(t * 8.5) * a;
      i.rz = -ax * Math.sin(t * 8.5) * a;
    });
    return (dx, dz, p) => {
      a = Math.min(0.42, a + 0.09 + p * 0.05);
      ax = dx;
      az = dz;
      t = 0;
    };
  };
  const chips = (x, zz, y) => (dx, dz, p) => crash(R, 'marble', x - dx * 0.8, y, zz - dz * 0.8, 4, dx, dz, p * 0.7, { size: 0.8, r: 0.9 });
  // open: white
  {
    const x = -5.05,
      ry = 0.15,
      y = 0.58,
      it = [R.put('handOpen', x, y, z, { ry, s: S, h: 4, delay: 0.3 })];
    if (level > 1) it.push(R.put('cuff', x, y, z, { ry, s: S, h: 4, delay: 0.3 }));
    const [px, pz] = P(x, ry, 0.3, 0.0),
      pawn = R.put('sl_p', px, y + 0.03 * S, pz, { s: 1.35, ry: 0.4, mat: 'boxwood', h: 4.4, delay: 0.42 }),
      rock = nudge(pawn);
    for (const [u, v, r] of [
      [-0.06, 0, 0.72],
      [0.18, -0.03, 0.95],
      [0.1, 0.12, 0.74],
      [0.42, -0.02, 0.98],
      [0.66, -0.05, 0.86],
      [0.36, -0.33, 0.5],
    ]) {
      const [cx, cz] = P(x, ry, u, v),
        ch = chips(cx, cz, 0.8);
      R.collider({
        x: cx,
        z: cz,
        r,
        hp: 99,
        low: u > 0.1,
        prop: {
          kind: 'stone',
          hit: (dx, dz, p) => {
            ch(dx, dz, p);
            rock(dx, dz, p);
          },
        },
      });
    }
  }
  // shut: you know what is in it. Look anyway
  {
    const x = 5.05,
      ry = -0.15,
      y = 1.56,
      o = { ry, s: S, h: 4.4, delay: 0.36 },
      shut = R.put('handShut', x, y, z, o),
      open = R.put('handBroken', x, y, z, o),
      [px, pz] = P(x, ry, 0.33),
      pawn = R.put('sl_p', px, y - 0.15 * S, pz, { s: 1.35, ry: -0.4, mat: 'ebony', h: 4, delay: 0.36 }),
      rock = nudge(pawn);
    if (level > 1) R.put('cuff', x, y + 0.012 * S, z, { ry, s: S, h: 4.4, delay: 0.36 });
    open.on = pawn.on = false;
    const [hx, hz] = P(x, ry, 0.36),
      ch = chips(hx, hz, 1.5);
    R.collider({
      x: hx,
      z: hz,
      r: 1.42,
      hp: 5,
      prop: {
        kind: 'stone',
        hit: (dx, dz, p) => {
          shut.sh = Math.min(1, 0.3 + p * 0.1);
          ch(dx, dz, p);
          crash(R, 'marble', hx - dx, 1.9, hz - dz, 3, dx, dz, p * 0.5);
        },
        break: (dx, dz, p) => {
          on([shut], false);
          on([open, pawn], true);
          for (const [u, h] of [
            [0.2, 1.7],
            [0.36, 1.5],
            [0.5, 1.2],
          ]) {
            const [a, b] = P(x, ry, u);
            crash(R, 'marble', a, h, b, 16, dx * 0.5, 0.6, p + 1, { size: 2.0, r: 2 });
          }
          const [X, Z] = W(R, px, pz);
          R.G.fx?.flash?.(X, 2.2, Z, [8, 6, 3], 60, 0.35, 12);
          rock(dx, dz, 3);
          secret(R, 'fist');
        },
      },
    });
    for (const [u, r] of [
      [-0.05, 0.72],
      [0.16, 0.95],
      [0.42, 1.05],
    ]) {
      const [cx, cz] = P(x, ry, u);
      R.collider({
        x: cx,
        z: cz,
        r,
        hp: 99,
        prop: {
          kind: 'stone',
          hit: (dx, dz, p) => {
            ch(dx, dz, p);
            if (pawn.on) rock(dx, dz, p);
          },
        },
      });
    }
  }
  // the arms come in through the arches; in the ruins they have fallen off
  if (level === 3)
    for (const [x, ry, y] of [
      [-5.05, 0.15, 0.58],
      [5.05, -0.15, 1.56],
    ])
      R.put('forearm', x, y, z, { ry, s: S, h: 4.4, delay: 0.25 });
  else
    for (const s of [-1, 1]) {
      R.put('rubble', s * 5.4, 0, z - 1.5, { ry: s, s: 1.0, h: 1.4 });
      R.put(s > 0 ? 'block' : 'boulder', s * 4.6, 0, z - 1.4, { ry: s * 0.4, s: 1.05, h: 1.4 });
    }
}

// ================================================================== the workshop: every blow sets him free a little more
export function unfinished(R, K, x, z, { s = 3.5, ry = 0.55 } = {}) {
  void K;
  const a = ry + PI,
    raw = R.put('halfHorse', x, 0, z, { s, ry: a, h: s + 0.5, delay: 0.3 }),
    done = R.put('st_n', x, 0, z, { s: s * 0.907, ry: a, mat: 'pine', h: s + 0.5, delay: 0.3 });
  done.on = false;
  let left = 7,
    nod = 0;
  const chips = (dx, dz, p, n) => {
    for (const y of [0.7, 1.5, 2.3])
      crash(R, 'boxwood', x - dx * 0.9, (y * s) / 3.3, z - dz * 0.9, n, dx * -0.4, dz * -0.4, p * 0.8 + 0.6, { size: 1.2, r: 1.2 });
  };
  R.collider({
    x,
    z,
    r: 0.4 * s,
    hp: 15,
    prop: {
      kind: 'wood',
      hit: (dx, dz, p) => {
        chips(dx, dz, p, 5);
        if (raw.on) {
          raw.sh = Math.min(1, 0.3 + p * 0.12);
          left -= p;
          for (let i = 0; i < 3; i++)
            R.loose.toss('shaving', x + (R.rng() - 0.5) * 2, 1.4 + R.rng() * 1.5, z + (R.rng() - 0.5) * 2, -dx * 2, 2, 2);
          if (left > 0) return;
          on([raw], false);
          on([done], true);
          for (const y of [0.4, 1.1, 1.9, 2.7])
            for (const q of [-0.7, 0.7])
              crash(R, y > 1.5 ? 'splint' : 'wood', x + q, (y * s) / 3.3, z + 0.4, 9, q, 0.6, 2.6, { size: 1.6, r: 2.2 });
          const [X, Z] = W(R, x, z);
          for (let i = 0; i < 5; i++) R.G.fx?.dust?.(X, 0.4 + i * 0.6, Z, { n: 10, r: 2.4, col: [1.5, 1.1, 0.7], a: 0.5, life: 2.2 });
          nod = 1;
          say(R, 'neigh', x, z, 3);
          secret(R, 'horse');
        } else {
          done.sh = Math.min(1, 0.4 + p * 0.12);
          nod = Math.max(nod, 0.4);
        }
      },
      break: (dx, dz, p) => {
        on([raw, done], false);
        for (const y of [0.6, 1.5, 2.4, 3.1])
          crash(R, 'wood', x + dx * y * 0.3, y, z + dz * y * 0.3, 14, dx, dz, p + 1, { size: 1.8, r: 2 });
      },
    },
  });
  spin(R, done, (o, dt) => {
    if (nod <= 0) {
      if (o.rx) o.rx = 0;
      return;
    }
    nod = Math.max(0, nod - dt * 0.7);
    o.rx = Math.sin(nod * 16) * 0.045 * nod;
  });
}

/** poles, planks and ropes. Cut one pole and the whole thing comes down towards the middle of the room (-x) */
export function scaffold(R, x, z) {
  const it = [R.put('scaffold', x, 0, z, { h: 4.8, delay: 0.35 }), R.put('scaffoldRope', x, 0, z, { h: 4.8, delay: 0.35 })],
    down = R.put('scaffoldDown', x, 0, z, { h: 0.6 });
  down.on = false;
  for (let i = 0; i < 5; i++) R.loose.add('log', 0, 0, { gone: true });
  const tr = trap(R, {
    x: x - 2.6,
    z,
    r: 2.3,
    time: 0.8,
    kind: 'scaffold',
    name: 'Fishing Pole Trap',
    fall: (k) => {
      const a = 1.48 * k * k * k + 0.1 * Math.sin(k * 9) * (1 - k);
      for (const i of it) {
        i.rz = a;
        i.x = x - 0.55 + 0.55 * Math.cos(a);
        i.y = 0.55 * Math.sin(a);
        i.b.dirty = true;
      }
    },
    land: () => {
      on(it, false);
      on([down], true);
      for (let i = 0; i < 4; i++)
        crash(R, 'wood', x - 1.2 - i * 0.9, 0.7, z + (i % 2 ? 1 : -1), 16, -0.5, i % 2 ? 0.6 : -0.6, 2.6, { size: 1.7, r: 2.2 });
      for (let i = 0; i < 5; i++)
        R.loose.toss('log', x - 1 - R.rng() * 3, 0.8, z + (R.rng() - 0.5) * 3, -2 - R.rng() * 3, 3, (R.rng() - 0.5) * 6);
    },
  });
  const c = solid(R, it, {
    x,
    z,
    hw: 0.72,
    hd: 2.15,
    hp: 2,
    kind: 'wood',
    n: 6,
    y: 1.0,
    extra: () => {
      on(it, true);
      tr.go();
    },
  });
  c.trap = tr.trap;
  return c;
}

// ================================================================== the library: the game that is being played outside is written down in here while it is played
const IMMORTAL =
  'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#'.split(
    ' ',
  );
const TITLE = ['The End Game', 'The Middle Game', 'The Openings'];
function spread(g, w, h, { fen, moves, level, page }) {
  const pw = w / 2;
  g.fillStyle = '#e2d5b4';
  g.fillRect(0, 0, w, h);
  let q = g.createLinearGradient(pw - pw * 0.26, 0, pw + pw * 0.26, 0);
  q.addColorStop(0, 'rgba(70,45,20,0)');
  q.addColorStop(0.5, 'rgba(60,38,16,.62)');
  q.addColorStop(1, 'rgba(70,45,20,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  let a = 17 + page * 7;
  const r = () => (a = (a * 48271 + 11) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(120,80,35,${0.02 + r() * 0.045})`;
    g.beginPath();
    g.ellipse(r() * w, r() * h, 8 + r() * 46, 6 + r() * 34, r() * 3, 0, 7);
    g.fill();
  }
  g.fillStyle = '#23160d';
  g.strokeStyle = '#23160d';
  g.textBaseline = 'middle';
  const head = (x, t, n, side) => {
    g.textAlign = 'center';
    g.font = `${h * 0.034}px ${FONT}`;
    g.fillText(t.toUpperCase(), x + pw / 2, h * 0.068);
    g.textAlign = side < 0 ? 'left' : 'right';
    g.fillText(String(n), side < 0 ? x + pw * 0.1 : x + pw * 0.9, h * 0.068);
    g.fillRect(x + pw * 0.1, h * 0.092, pw * 0.8, 1.4);
  };
  // left: where they stand
  head(0, TITLE[level - 1] || TITLE[0], page, -1);
  const n = Math.min(pw * 0.74, h * 0.74),
    bx = (pw - n) / 2,
    by = h * 0.125,
    c = n / 8,
    [pos, turn] = (fen || 'r1bk3r/p2pBpNp/n4n2/1p1NP2P/6P1/3P4/P1P1K3/q5b1 b').split(' ');
  g.lineWidth = 1.1;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      if ((x + y) % 2) {
        g.save();
        g.beginPath();
        g.rect(bx + x * c, by + y * c, c, c);
        g.clip();
        g.globalAlpha = 0.62;
        for (let i = -8; i < 9; i++) {
          g.beginPath();
          g.moveTo(bx + x * c + (i * c) / 8, by + (y + 1) * c);
          g.lineTo(bx + x * c + (i * c) / 8 + c, by + y * c);
          g.stroke();
        }
        g.restore();
      }
  g.lineWidth = 2.6;
  g.strokeRect(bx, by, n, n);
  g.lineWidth = 1;
  g.strokeRect(bx - 5, by - 5, n + 10, n + 10);
  pos.split('/').forEach((row, y) => {
    let x = 0;
    for (const ch of row) {
      if (ch > '0' && ch < '9') {
        x += +ch;
        continue;
      }
      const k = ch.toLowerCase();
      const gx = bx + (x + 0.5) * c,
        gy = by + (y + 0.5) * c;
      if (ch !== k)
        for (const [ox, oy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
          [-0.7, -0.7],
          [0.7, 0.7],
          [-0.7, 0.7],
          [0.7, -0.7],
        ])
          glyph(g, k, 'b', gx + ox * c * 0.032, gy + oy * c * 0.032, c * 0.96);
      glyph(g, k, ch === k ? 'b' : 'w', gx, gy, c * 0.96);
      x++;
    }
  });
  g.fillStyle = '#23160d';
  g.textAlign = 'center';
  g.font = `italic ${h * 0.04}px ${FONT}`;
  g.fillText(turn === 'b' ? 'Black to move' : 'White to move', pw / 2, by + n + h * 0.052);
  // right: how they got there. The last move stands alone
  head(pw, 'Chess', page + 1, 1);
  const list = moves.length ? moves : IMMORTAL,
    pairs = [];
  for (let i = 0; i < list.length; i += 2) pairs.push([i / 2 + 1, list[i], list[i + 1]]);
  const show = pairs.slice(-13);
  g.textAlign = 'left';
  g.font = `${h * 0.041}px ${FONT}`;
  show.forEach(([no, u, v], i) => {
    const y = h * (0.15 + i * 0.052),
      last = i === show.length - 1;
    g.globalAlpha = last ? 1 : 0.86;
    g.fillText(`${no}`, pw * 1.12, y);
    g.fillText(u || '…', pw * 1.24, y);
    g.fillText(v || '', pw * 1.56, y);
    if (last) {
      g.fillRect(pw * (v ? 1.56 : 1.24), y + h * 0.022, g.measureText(v || u || '').width, 2);
    }
  });
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.font = `${h * 0.05}px ${FONT}`;
  g.fillText('❦', pw * 1.5, h * 0.9);
}
export function greatBook(R, K, x, z) {
  const { G } = R,
    T = 0.56,
    Y = 1.22 + 0.075,
    it = [
      R.put('bookStand', x, 0, z, { h: 2.6, delay: 0.35 }),
      ...['bookCover', 'bookBrass', 'bookBlock', 'bookRibbon'].map((k) => R.put(k, x, Y, z + 0.04, { rx: T, h: 2.6, delay: 0.35 })),
    ];
  const g = new THREE.Group();
  g.position.set(x, Y, z + 0.04);
  g.rotation.x = T;
  const cv = [0, 1].map(() => {
    const c = document.createElement('canvas');
    c.width = 1344;
    c.height = 908;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { c, x: c.getContext('2d'), t };
  });
  const paper = (side) => {
      const m = twin(K.mats.print);
      m.roughness = 0.92;
      m.side = side;
      m.map = cv[0].t;
      return m;
    },
    mL = paper(THREE.FrontSide),
    mR = paper(THREE.FrontSide),
    mF = paper(THREE.FrontSide),
    mB = paper(THREE.BackSide),
    left = mesh(sheetGeo(-1), mL, { cast: false }),
    right = mesh(sheetGeo(1), mR, { cast: false });
  // the leaf that turns
  const N = 16,
    pos = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3),
    nor = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3),
    idx = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const leaf = (m, s) => {
      const q = new THREE.BufferGeometry(),
        uv = [];
      for (let i = 0; i <= N; i++) for (const v of [0, 1]) uv.push(0.5 + ((s * i) / N) * 0.5, 1 - v);
      q.setAttribute('position', pos);
      q.setAttribute('normal', nor);
      q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      q.setIndex(idx);
      const o = mesh(q, m);
      o.frustumCulled = false;
      o.visible = false;
      return o;
    },
    front = leaf(mF, 1),
    back = leaf(mB, -1);
  g.add(left, right, front, back);
  const bend = (k) => {
    const th = PI * k,
      sn = Math.sin(th),
      b = Math.pow(sn, 0.55),
      P = pos.array,
      L = nor.array;
    let ax = 0,
      ay = 0.09;
    const pt = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N,
        u = s * BOOK.w,
        rx = (k < 0.5 ? 1 : -1) * u,
        ry = BOOK.y(rx) + 0.012;
      if (i) {
        const an = clamp(th + sn * (0.62 - s) * 1.15, 0, PI);
        ax += (Math.cos(an) * BOOK.w) / N;
        ay += (Math.sin(an) * BOOK.w) / N;
      }
      const px = rx + (ax - rx) * b,
        py = Math.max(ry + (ay - ry) * b, BOOK.y(Math.min(BOOK.w, Math.abs(px))) + 0.012);
      pt.push([px, py]);
    }
    for (let i = 0; i <= N; i++) {
      const [p0, p1] = [pt[Math.max(0, i - 1)], pt[Math.min(N, i + 1)]],
        dx = p1[0] - p0[0],
        dy = p1[1] - p0[1],
        l = Math.hypot(dx, dy) || 1;
      for (const v of [0, 1]) {
        const o = (i * 2 + v) * 3;
        P[o] = pt[i][0];
        P[o + 1] = pt[i][1];
        P[o + 2] = (v * 2 - 1) * BOOK.d;
        L[o] = -dy / l;
        L[o + 1] = dx / l;
        L[o + 2] = 0;
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  const what = () => ({ fen: window.fen?.(), moves: G.flow?.plies || [], level: R.level, page: page * 2 });
  let page = 40 + R.rng.int(60),
    cur = 0,
    k = -1,
    queue = 0,
    look = 0.6,
    seen = window.fen?.() || '',
    lift = 0;
  const draw = (i) => {
    spread(cv[i].x, cv[i].c.width, cv[i].c.height, what());
    cv[i].t.needsUpdate = true;
  };
  draw(0);
  if (document.fonts?.ready)
    document.fonts.ready.then(() => {
      if (g.parent && k < 0) draw(cur);
    });
  const start = () => {
    queue--;
    page++;
    draw(1 - cur);
    k = 0;
    mF.map = cv[cur].t;
    mR.map = cv[1 - cur].t;
    mB.map = cv[1 - cur].t;
    mL.map = cv[cur].t;
    front.visible = back.visible = true;
    say(R, 'page', x, z, 1);
  };
  R.anim.push((dt, gr) => {
    if (!g.visible || gr < 0.9 || dt <= 0) return;
    if ((look -= dt) < 0) {
      look = 0.5;
      const f = window.fen?.() || '';
      if (f !== seen) {
        seen = f;
        queue = Math.max(queue, 1);
      }
    }
    if (k < 0 && queue > 0) start();
    if (k >= 0) {
      k += dt / (queue > 0 ? 0.24 : 0.62);
      if (k >= 1) {
        k = -1;
        cur = 1 - cur;
        mL.map = mR.map = cv[cur].t;
        front.visible = back.visible = false;
      } else {
        const e = k * k * (3 - 2 * k);
        bend(e);
      }
      return;
    }
    // the draught of somebody running past
    let w = 0;
    for (const e of R.ents) {
      const d = Math.hypot((e.rx ?? 0) - x, (e.rz ?? 0) - z),
        v = Math.hypot(e.vx || 0, e.vz || 0);
      if (d < 4.2 && v > 4) w = Math.max(w, (1 - d / 4.2) * Math.min(1, v / 9));
    }
    lift += (w * 0.2 - lift) * Math.min(1, dt * 5);
    const vis = lift > 0.006;
    front.visible = back.visible = vis;
    if (vis) {
      mF.map = mB.map = cv[cur].t;
      bend(lift * (0.8 + 0.2 * Math.sin(performance.now() * 0.02)));
    }
  });
  R.onWall.push((wx, wz, p) => {
    if (Math.hypot(wx - x, wz - z) < 7) queue = Math.min(6, queue + 1 + Math.round(p));
  });
  for (let i = 0; i < 26; i++) R.loose.add('paper', 0, 0, { gone: true });
  solid(R, it, {
    x,
    z,
    hw: 1.62,
    hd: 0.92,
    hp: 6,
    kind: 'wood',
    n: 40,
    y: 1.0,
    size: 1.3,
    extra: (dx, dz, p) => {
      g.visible = false;
      for (let i = 0; i < 3; i++) crash(R, 'paper', x + (i - 1) * 0.9, 1.6, z, 26, dx * 0.6, dz * 0.6, p + 2.5);
      crash(R, 'brass', x, 1.3, z, 10, dx, dz, p);
      for (let i = 0; i < 26; i++)
        R.loose.toss(
          'paper',
          x + (Math.random() - 0.5) * 2.4,
          1.5 + Math.random(),
          z,
          (Math.random() - 0.5) * 9 + dx * 3,
          4 + Math.random() * 6,
          (Math.random() - 0.2) * 8 + dz * 3,
        );
      secret(R, 'book');
    },
  });
  const own = R.colliders[R.colliders.length - 1].prop,
    hit = own.hit;
  own.hit = (dx, dz, p) => {
    hit(dx, dz, p);
    queue = Math.min(6, queue + 1 + Math.round(p));
    crash(R, 'paper', x, 1.6, z, 6, dx, dz, p);
  };
  g.userData.gone = () => {
    for (const q of [left, right, front, back]) q.geometry.dispose();
    for (const m of [mL, mR, mF, mB]) m.dispose();
    for (const c of cv) c.t.dispose();
  };
  R.add(g, { delay: 0.35, h: 2.6 });
  return g;
}

// ================================================================== the prison
/** an iron door with a hatch. Somebody behind it looks at you, until you come too close */
export function cellDoor(R, x, z = -12.72) {
  const o = { h: 4, delay: 0.3 },
    leaf = R.put('doorIron', x, 0.04, z, o),
    hatch = R.put('hatch', x + 0.9, 1.99, z + 0.13, o),
    eyes = [-1, 1].map((s) => R.put('eyeball', x + 0.9 + s * 0.13, 2.0, z - 0.05, { ...o, cast: false }));
  R.put('doorFrame', x, 0, z - 0.1, o);
  R.put('doorDark', x, 0.05, z - 0.3, o);
  R.collider({
    x: x + 0.9,
    z: -12.6,
    hw: 1.2,
    hd: 0.5,
    hp: 99,
    prop: {
      kind: 'iron',
      hit: (dx, dz, p) => {
        leaf.sh = 0.4 + p * 0.1;
        shut = Math.max(shut, 3);
        R.G.fx?.sparks?.(...((q) => [q[0], 1.5, q[1]])(W(R, x + 0.9, -12)), { n: 14, dx, dz, power: p });
      },
    },
  });
  let shut = 0,
    s = 0,
    blink = 2,
    open = 0,
    go = 0;
  R.anim.push((dt) => {
    if (dt <= 0) return;
    go = clamp(go + (open ? dt * 2.6 : -dt * 4));
    const e = go * go * (3 - 2 * go);
    leaf.ry = -1.75 * e;
    leaf.b.dirty = true;
    const h = hero(R),
      hx = h?.rx ?? 0,
      hz = h?.rz ?? 4,
      d = Math.hypot(hx - x - 0.9, hz - z);
    if (h && d < 3.4 && shut <= 0) {
      shut = 2.5 + Math.random() * 3;
      if (s < 0.2) say(R, 'hatch', x, z, 1.5);
    }
    shut -= dt;
    const to = shut > 0 || go > 0.01 ? 1 : 0;
    s += (to - s) * Math.min(1, dt * (to ? 26 : 2.4));
    hatch.x = x + 0.9 + (1 - s) * 0.8;
    hatch.on = go < 0.02;
    hatch.b.dirty = true;
    if ((blink -= dt) < -0.12) blink = 1.4 + Math.random() * 4;
    const lx = clamp((hx - x - 0.9) / 7, -1, 1) * 0.07,
      ly = -clamp((hz - z) / 16) * -0.03 - 0.03;
    eyes.forEach((q, i) => {
      q.on = go < 0.02 && s < 0.9;
      q.x = x + 0.9 + (i ? 0.13 : -0.13) + lx;
      q.y = 1.99 + ly;
      q.s = [1, blink < 0 ? 0.06 : 0.82, 1];
      q.b.dirty = true;
    });
  });
  return {
    x: x + 0.9,
    z,
    open(v) {
      open = v;
      if (v) say(R, 'gate', x, z, 2);
    },
  };
}
/** he has been in there for a long time. Whoever cuts the chain at the wall lets him down, on whoever stands below */
export function cage(R, K, { x = -2.2, z = -7.4, wx = -2.2, wz = -11.7, door = null } = {}) {
  void K;
  const PY = 9.3,
    L = 4.05,
    H = 3.15,
    low = PY - L - H,
    chain = R.put('chainL', x, PY, z, { h: 9, delay: 0.4 }),
    o = { h: 9, delay: 0.4 },
    body = R.put('cageBody', x, low, z, o),
    king = R.put('sl_k', x, low + 0.08, z, { ...o, s: 1.55, mat: 'bone' }),
    wreck = R.put('cageWreck', x, 0, z, { ry: 0.4, h: 1 }),
    top = R.put('cageTop', x + 1.25, 0.34, z + 0.75, { rx: 1.9, rz: 0.5, h: 1 }),
    free = R.put('sl_k', x, 0, z, { s: 1.55, mat: 'bone', h: 2 });
  wreck.on = top.on = free.on = false;
  R.put('beamP', x, PY + 0.16, z - 2.3, { h: 9, delay: 0.3 });
  let ax = 0,
    az = 0,
    vx = 0,
    vz = 0,
    tw = 0,
    t = Math.random() * 9,
    down = false,
    cut = 0;
  const place = (y = 0) => {
    const D = L + H;
    chain.rx = body.rx = king.rx = ax;
    chain.rz = body.rz = king.rz = az;
    chain.ry = 0;
    body.ry = king.ry = tw;
    for (const [i, d] of [
      [body, D],
      [king, D - 0.08],
    ]) {
      i.x = x + Math.sin(az) * d;
      i.z = z - Math.sin(ax) * d;
      i.y = PY - Math.cos(ax) * Math.cos(az) * d - y;
    }
    chain.b.dirty = body.b.dirty = king.b.dirty = true;
  };
  R.anim.push((dt, g) => {
    if (dt <= 0 || g < 0.98) return;
    t += dt;
    const w = 1.75;
    vx += (-w * w * ax - vx * 0.35) * dt + Math.sin(t * 0.7) * dt * 0.012;
    vz += (-w * w * az - vz * 0.35) * dt + Math.cos(t * 0.53) * dt * 0.012;
    ax = clamp(ax + vx * dt, -0.17, 0.17);
    az = clamp(az + vz * dt, -0.17, 0.17);
    tw += Math.sin(t * 0.21) * dt * 0.1;
    if (!down) place();
    else if (cut > 0) {
      cut -= dt;
      chain.rx = ax * 2.6;
      chain.rz = az * 2.6;
      chain.b.dirty = true;
    }
  });
  const push = (dx, dz, p) => {
    vz += dx * p * 0.055;
    vx -= dz * p * 0.055;
    if (!down) say(R, 'cage', x, z, p * 0.6);
  };
  R.onWall.push((qx, qz, p) => {
    if (qz < -10) push((x - qx) * 0.1, 0.6, p);
  });
  const walk = leaves(
      R,
      free,
      door
        ? [
            [x + 1.4, z - 0.6],
            [door.x - 0.5, -10.6],
            [door.x, -11.9],
            [door.x, -13.2],
          ]
        : [[x + 3, -13.2]],
      {
        wait: 1.6,
        end: () => {
          door?.open(false);
        },
      },
    ),
    way = { t: -1 };
  R.anim.push((dt) => {
    if (way.t > 0 && (way.t -= dt) <= 0) door?.open(true);
  });
  const tr = trap(R, {
    x,
    z,
    r: 2.1,
    time: 0.75,
    kind: 'cage',
    name: "Noah's Ark Trap",
    fall: (k) => {
      down = true;
      const y = low * k * k;
      ax *= 0.9;
      az *= 0.9;
      body.y = Math.max(0, low - y);
      body.x = x;
      body.z = z;
      body.rx = 0.12 * k;
      body.rz = -0.1 * k;
      king.y = body.y + 0.08;
      king.x = x;
      king.z = z;
      body.b.dirty = king.b.dirty = true;
      cut = 6;
      if (k < 0.1) {
        vx = 0.5;
        vz = 0.4;
      }
    },
    land: () => {
      on([body, king], false);
      on([wreck, top, free], true);
      for (let i = 0; i < 3; i++) crash(R, 'brass', x + (i - 1) * 0.6, 0.8, z, 9, i - 1, 0.5, 3, { size: 1.6, r: 2 });
      const [X, Z] = W(R, x, z);
      R.G.fx?.sparks?.(X, 0.5, Z, { n: 70, dx: 0, dz: 0.4, power: 4 });
      way.t = 2.4;
      walk.go();
      secret(R, 'cage');
      if (R.quiet) door?.open(false);
    },
  });
  // the winch
  {
    const it = both(R, ['winch', 'winchIron'], wx, wz, { h: 1.6, delay: 0.35 }),
      ch = R.put('chainL', wx, PY, wz + 0.02, { h: 9, delay: 0.4, s: [1, 1.95, 1] });
    const c = solid(R, it, {
        x: wx,
        z: wz,
        r: 0.68,
        hp: 2,
        kind: 'iron',
        deb: 'wood',
        n: 16,
        y: 0.8,
        extra: () => {
          on([ch], false);
          say(R, 'chain', wx, wz, 3);
          tr.go();
        },
      }),
      h = c.prop.hit;
    c.trap = tr.trap;
    c.prop.hit = (dx, dz, p) => {
      h(dx, dz, p);
      push(0.4, 0.8, p);
    };
  }
}
/** marks on a wall, drawn on nothing */
export function marks(R, K, { x, y, z, ry = 0, w, h, px = 90, draw }) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = twin(K.mats.printC);
  m.map = t;
  const o = mesh(new THREE.PlaneGeometry(w, h), m, { cast: false });
  o.userData.own = o.userData.ownMat = true;
  o.position.set(x, y, z);
  o.rotation.y = ry;
  R.add(o, { delay: 0.4, h: y + h });
  return o;
}
/** one stroke for every game somebody has lost here */
export const tallies =
  (n, seed = 3) =>
  (g, w, h) => {
    let a = seed * 991;
    const r = () => (a = (a * 48271 + 11) % 2147483647) / 2147483647,
      S = h / 5.2;
    g.lineCap = 'round';
    const line = (x0, y0, x1, y1) => {
      for (const [k, al, lw] of [
        [2.2, 0.16, 0.13],
        [0, 0.62, 0.065],
      ]) {
        g.strokeStyle = k ? `rgba(20,16,12,${al * 2.4})` : `rgba(226,218,198,${al})`;
        g.lineWidth = S * lw;
        g.beginPath();
        g.moveTo(x0 + k, y0 + k);
        g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * S * 0.08, (y0 + y1) / 2, x1 + k, y1 + k);
        g.stroke();
      }
    };
    let x = S * 0.5,
      y = S * 0.6,
      i = 0;
    while (i < n && y < h - S * 0.6) {
      const five = i % 5 === 4;
      if (five) line(x - S * 1.02, y + S * 0.56 + (r() - 0.5) * S * 0.1, x - S * 0.02, y + S * 0.12);
      else {
        line(x + (r() - 0.5) * S * 0.05, y, x + (r() - 0.5) * S * 0.08, y + S * 0.68 + (r() - 0.5) * S * 0.1);
        x += S * 0.235;
      }
      i++;
      if (five) {
        x += S * 0.32;
        if (x > w - S * 1.4) {
          x = S * 0.5 + r() * S * 0.2;
          y += S * 1.02;
        }
      }
    }
  };
/** he is wanted, and everybody who has read the book knows what for */
export const wanted = (g, w, h) => {
  g.fillStyle = '#cdb98d';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 30; i++) {
    g.fillStyle = `rgba(90,60,20,${0.02 + (i % 4) * 0.012})`;
    g.beginPath();
    g.ellipse((i * 131) % w, (i * 197) % h, 20 + ((i * 17) % 60), 14 + ((i * 11) % 40), i, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#2a1a0e';
  g.lineWidth = w * 0.012;
  g.strokeRect(w * 0.05, h * 0.035, w * 0.9, h * 0.93);
  g.fillStyle = '#2a1a0e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${w * 0.185}px ${FONT}`;
  g.fillText('WANTED', w / 2, h * 0.125);
  g.fillRect(w * 0.12, h * 0.195, w * 0.76, h * 0.004);
  g.fillStyle = '#b39c6c';
  g.fillRect(w * 0.2, h * 0.225, w * 0.6, h * 0.43);
  g.strokeRect(w * 0.2, h * 0.225, w * 0.6, h * 0.43);
  for (let i = 1; i < 8; i++) {
    g.fillStyle = 'rgba(42,26,14,.32)';
    g.fillRect(w * 0.2, h * (0.225 + i * 0.0537), w * (i % 2 ? 0.05 : 0.08), h * 0.0022);
  }
  glyph(g, 'p', 'b', w * 0.5, h * 0.452, w * 0.56);
  g.fillStyle = '#2a1a0e';
  g.font = `600 ${w * 0.115}px ${FONT}`;
  g.fillText('A PASSED PAWN', w / 2, h * 0.715);
  g.font = `${w * 0.064}px ${FONT}`;
  g.fillText('to be kept under lock and key.', w / 2, h * 0.785);
  g.fillText('Mild measures', w / 2, h * 0.845);
  g.fillText('are not sufficient.', w / 2, h * 0.895);
};
void picture;
