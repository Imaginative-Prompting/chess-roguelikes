// All effects. World metres. G.fx.bindFight(root, o) turns the events of a fight into pictures.
import * as THREE from 'three';
import { createParticles, SPARK, EMBER, SMOKE, DUST, GLOW, FLARE, MOTE, SLASH, CUT as BLADE, NEEDLE, PUFF } from './particles.js';
import { createTelegraphs } from './telegraph.js';
import { createDecals, CRACK, SCORCH, CUT, LIGHT, RING } from './decals.js';
import { createDebris } from './debris.js';
import { createTrails, createStreaks } from './trails.js';
import { createCrescents } from './crescent.js';
import { createGhosts } from './ghosts.js';
import { createWeather } from './weather.js';
import { createGuide } from './guide.js';
import { createThread } from './thread.js';
import { createRibbon } from './ribbon.js';
import { createDark } from './dark.js';
import { bindFight } from './fight.js';

export const C = {
  gold: [9, 5, 1.5],
  hot: [13, 9.5, 6],
  ivory: [7, 6.2, 4.8],
  crimson: [10, 1.0, 0.42],
  ember: [9, 2.6, 0.5],
  teal: [0.8, 8.5, 6.2],
  poison: [3.4, 1.0, 7.5],
  ash: [0.75, 0.72, 0.68],
  sand: [1.0, 0.92, 0.8],
  smoke: [0.32, 0.31, 0.32],
};
const R = Math.random,
  rr = (a, b) => a + (b - a) * R(),
  TAU = Math.PI * 2;

export function createFX(G) {
  const { view, world } = G;
  const P = createParticles(G),
    T = createTelegraphs(G),
    D = createDecals(G),
    B = createDebris(G),
    W = createTrails(G),
    S = createStreaks(G),
    A = createCrescents(G),
    H = createGhosts(G),
    Q = createGuide(G),
    TH = createThread(G),
    Y = createWeather(G);
  const flash = (x, y, z, col, k = 50, dur = 0.16, dist = 16) =>
    world?.flash?.(x, y, z, new THREE.Color(col[0], col[1], col[2]).multiplyScalar(1 / Math.max(col[0], col[1], col[2])), k, dur, dist);
  // what the floor is made of: a landing throws up earth, splinters, sparks or stone
  const GROUND = {
    stone: { kind: 'stone', col: [0, 0, 0], k: 1 },
    wood: { kind: 'splint', col: [0.01, 0.006, 0.004], k: 0.8 },
    earth: { kind: 'earth', col: [0.05, 0.03, 0.016], k: 0.72 },
    cloth: { kind: 'splint', col: [0, 0, 0], k: 0.8 },
    metal: { kind: 'brass', col: [0.004, 0.004, 0.005], k: 0.5, sparks: true },
  };
  let ground = GROUND.stone;
  const floor = (x, z, p) => {
    if (ground.sparks) fx.sparks(x, 0.1, z, { n: 8 + p * 6, power: p, up: 0.7, col: C.hot });
  };
  const fx = {
    // grain: which way the planks run ('x', 'z', 'herring' = both diagonals), so that wood splits along them
    /** rug: [x, z, half width, half length] of a carpet that lies on it */
    setGround(k, grain, rug) {
      D.uRug.value.set(...(rug || [0, 0, 0, 0]));
      ground = GROUND[k] || GROUND.stone;
      D.uGround.value.set(...ground.col, ground.k);
      D.uGrain.value.set(grain === 'z' ? 0 : 1, grain === 'z' ? 1 : 0, grain === 'herring' ? 2 : grain === 'cloth' ? 3 : grain ? 1 : 0);
    },
    P,
    T,
    D,
    B,
    W,
    S,
    A,
    H,
    Q,
    TH,
    C,
    weather: Y,
    ribbon: createRibbon(G),
    dark: createDark(G),
    sparks(x, y, z, { n = 14, dx = 0, dz = 0, power = 2, col = C.gold, up = 1 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = R() * TAU,
          s = rr(1, 7) * (0.55 + power * 0.22),
          f = rr(1, 9) * power * 0.55,
          l = rr(0.18, 0.62) * (0.8 + power * 0.12);
        P.emit(
          SPARK,
          x,
          y,
          z,
          Math.cos(a) * s + dx * f,
          rr(-0.5, 7.5) * up * (0.6 + power * 0.14),
          Math.sin(a) * s + dz * f,
          l,
          rr(0.018, 0.05),
          0.012,
          col,
          rr(0.6, 1.3),
          17,
          1.1,
          0.34,
        );
      }
    },
    embers(x, y, z, { n = 8, r = 0.6, col = C.ember, up = 1.5, life = 2.4, size = 0.1 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = R() * TAU,
          q = Math.sqrt(R()) * r;
        P.emit(
          EMBER,
          x + Math.cos(a) * q,
          y + rr(-0.2, 0.3),
          z + Math.sin(a) * q,
          rr(-0.8, 0.8),
          up * rr(0.5, 1.6),
          rr(-0.8, 0.8),
          life * rr(0.5, 1.2),
          size * rr(0.6, 1.4),
          size * 0.4,
          col,
          1,
          -0.35,
          0.35,
          0,
          0.32,
        );
      }
    },
    dust(x, y, z, { n = 8, r = 1.2, dx = 0, dz = 0, col = C.ash, a = 0.34, life = 0.95, size = 1 } = {}) {
      for (let i = 0; i < n; i++) {
        const g = R() * TAU,
          s = rr(0.6, 3.2) * r;
        P.emit(
          DUST,
          x + Math.cos(g) * r * 0.25,
          Math.max(0.12, y + rr(-0.1, 0.25)),
          z + Math.sin(g) * r * 0.25,
          Math.cos(g) * s + dx * 2.4,
          rr(0.15, 1.1),
          Math.sin(g) * s + dz * 2.4,
          life * rr(0.7, 1.3),
          0.35 * size,
          rr(1.0, 1.9) * r * size,
          col,
          a,
          0.1,
          3.4,
        );
      }
    },
    dustRing(x, z, r, { n = 22, a = 0.36, col = C.ash, life = 0.9 } = {}) {
      for (let i = 0; i < n; i++) {
        const g = ((i + R() * 0.7) / n) * TAU,
          s = r * rr(3.0, 4.6);
        P.emit(
          DUST,
          x + Math.cos(g) * r * 0.2,
          0.2,
          z + Math.sin(g) * r * 0.2,
          Math.cos(g) * s,
          rr(0.1, 0.8),
          Math.sin(g) * s,
          life * rr(0.7, 1.3),
          r * 0.16,
          r * rr(0.42, 0.7),
          col,
          a,
          0,
          4.0,
        );
      }
    },
    smoke(x, y, z, { n = 5, r = 0.7, col = C.smoke, a = 0.4, life = 2.2, up = 1.4, size = 1 } = {}) {
      for (let i = 0; i < n; i++)
        P.emit(
          SMOKE,
          x + rr(-r, r) * 0.5,
          y + rr(0, 0.4),
          z + rr(-r, r) * 0.5,
          rr(-0.5, 0.5),
          up * rr(0.6, 1.3),
          rr(-0.5, 0.5),
          life * rr(0.7, 1.3),
          0.5 * size,
          2.2 * r * size,
          col,
          a,
          0,
          0.5,
          0,
          0.2,
        );
    },
    flare(x, y, z, size, col = C.hot, life = 0.13, k = 1) {
      P.emit(FLARE, x, y, z, 0, 0, 0, life, size, size * 1.5, col, k);
      P.emit(GLOW, x, y, z, 0, 0, 0, life * 1.6, size * 1.3, size * 1.8, col, 0.035 * k);
    },
    /** a line of light through a point: the mark of a blow. (dx dy dz) = half its length */
    slash(x, y, z, dx, dy, dz, w, col = C.gold, life = 0.16, k = 1) {
      P.emit(SLASH, x, y, z, dx, dy, dz, life, w, w, col, k);
    },
    glow(x, y, z, size, col, life = 0.3, k = 0.3) {
      P.emit(GLOW, x, y, z, 0, 0, 0, life, size, size * 1.3, col, k);
    },
    motes(x, y, z, { n = 14, r = 0.8, col = C.teal, up = 2.4, life = 1.1 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = R() * TAU;
        P.emit(
          EMBER,
          x + Math.cos(a) * r * R(),
          y + rr(0, 1.3),
          z + Math.sin(a) * r * R(),
          Math.cos(a) * 0.6,
          up * rr(0.4, 1.4),
          Math.sin(a) * 0.6,
          life * rr(0.5, 1.2),
          rr(0.08, 0.17),
          0.03,
          col,
          1,
          -0.6,
          1.2,
          0,
          0.2,
        );
      }
    },
    light(x, z, r, col, life = 0.3, k = 0.35) {
      D.add(LIGHT, x, z, r, { life, col: [col[0] * 0.12, col[1] * 0.12, col[2] * 0.12], a: k * 3 });
    },
    ring(x, z, r, col = C.ivory, life = 0.4, k = 0.45) {
      D.add(RING, x, z, r, { life, col, a: k });
    },
    crack(x, z, r, { hot = null, a = 1 } = {}) {
      D.add(CRACK, x, z, r, { col: hot || [0, 0, 0], a });
    },
    scorch(x, z, r, { hot = C.ember, a = 0.8 } = {}) {
      D.add(SCORCH, x, z, r, { col: hot, a });
    },
    cut(x, z, r, rot, { hot = C.ember } = {}) {
      D.add(CUT, x, z, r, { col: hot, a: 0.8, rot });
    },
    debris(kind, x, y, z, o) {
      B.burst(kind, x, y, z, o);
    },
    flash,
    shockwave: (...a) => view.shockwave?.(...a),
    telegraph: (t, cx, cz, box) => T.add(t, cx, cz, box),
    /** a blow lands. side: whose body is hit. Every weapon leaves its own mark, so that one sees what it was: a blade a thin line the way it went, a point a needle through him,
        a hammer no line at all, only air and splinters. The star is kept for what is rare: star = a perfect answer, the last blow.   way: +1 / -1, from which side the blade came (move.side) */
    impact(x, y, z, dx, dz, p = 2, side = 'b', { kind = 'cut', crit = false, by = null, star = false, way = 0 } = {}) {
      const mine = side === 'b',
        col = by || (mine ? C.gold : C.crimson),
        hotC = mine ? C.hot : [13, 3.6, 2.0],
        w = way || (R() < 0.5 ? 1 : -1),
        k = crit ? 1.25 : 1,
        body = mine ? 'ebony' : 'boxwood',
        E = view.camera.position,
        ex = E.x - x,
        ey = E.y - y,
        ez = E.z - z,
        el = 1.1 / (Math.hypot(ex, ey, ez) || 1),
        gx = x + ex * el - dx * 0.2,
        gy = y + ey * el,
        gz = z + ez * el - dz * 0.2; // (gx, gy, gz): the same place, but in front of a broad body
      let fx0 = dx,
        fz0 = dz,
        wide = 0.15; // (fx0, fz0): where the splinters fly
      if (kind === 'cut') {
        const tx = dz * w,
          tz = -dx * w,
          L = (0.72 + p * 0.34) * k,
          up = rr(-0.28, 0.28) * L,
          bow = -w * 0.16 * L;
        P.emit(BLADE, x + dx * 0.1, y, z + dz * 0.1, tx * L, up, tz * L, 0.15 + p * 0.028, 0.075 + p * 0.03, bow, col, 1);
        if (p >= 2)
          P.emit(
            BLADE,
            x + dx * 0.1,
            y - 0.26,
            z + dz * 0.1,
            tx * L * 0.7,
            up * 0.7,
            tz * L * 0.7,
            0.13 + p * 0.02,
            0.05 + p * 0.015,
            bow * 0.6,
            col,
            0.8,
            0,
            0,
            0,
            0,
            0.032,
          );
        fx0 = tx * 0.85 + dx * 0.45;
        fz0 = tz * 0.85 + dz * 0.45;
        fx.sparks(x + tx * 0.35, y, z + tz * 0.35, { n: 4 + p * 5, dx: fx0, dz: fz0, power: p, col });
        fx.glow(gx, gy, gz, 0.7 + p * 0.25, col, 0.12, 0.05);
      } else if (kind === 'pierce' || kind === 'bolt') {
        const L = (kind === 'bolt' ? 0.62 + p * 0.3 : 0.95 + p * 0.42) * k;
        P.emit(NEEDLE, x + dx * L * 0.35, y, z + dz * L * 0.35, dx * L, -0.05 * L, dz * L, 0.13 + p * 0.025, 0.125 + p * 0.036, 0, col, 1);
        fx.glow(gx, gy, gz, 0.55 + p * 0.2, hotC, 0.1, 0.1);
        for (let i = 0; i < 4 + p * 6; i++) {
          const s = rr(3, 11) * (0.7 + p * 0.3),
            q = rr(-0.22, 0.22);
          P.emit(
            SPARK,
            x + dx * 0.7,
            y + rr(-0.1, 0.1),
            z + dz * 0.7,
            (dx - dz * q) * s,
            rr(-1, 3.2),
            (dz + dx * q) * s,
            rr(0.16, 0.5),
            rr(0.018, 0.05),
            0.012,
            col,
            rr(0.6, 1.3),
            17,
            1.1,
            0.34,
          );
        }
        wide = 0.05; // out on the far side, in a narrow jet
      } else {
        // the air between hammer and body has to go somewhere: a crown of dust, square to the blow, fast and gone at once
        const g = kind === 'hoof',
          n = 12 + p * 5,
          pale = world?.moodName === 3,
          light = mine ? [1.5, 1.34, 1.16] : [1.8, 1.32, 1.02],
          dark = mine ? [0.24, 0.2, 0.18] : [0.52, 0.33, 0.22];
        wide = 0.4; // two kinds of dust: one is always seen, on marble or on black wood
        for (let i = 0; i < n; i++) {
          const q = ((i + R() * 0.8) / n) * TAU,
            c = Math.cos(q),
            u = Math.sin(q),
            v = rr(7, 13) * (0.62 + p * 0.17),
            b = rr(-1.5, 0.6);
          P.emit(
            PUFF,
            x - dz * c * 0.3,
            y + u * 0.3,
            z + dx * c * 0.3,
            -dz * c * v + dx * b,
            u * v * 0.9 + 0.4,
            dx * c * v + dz * b,
            rr(0.24, 0.46) + p * 0.03,
            0.14 + p * 0.04,
            (0.4 + p * 0.12) * rr(0.7, 1.3),
            i % 3 < (pale ? 2 : 1) ? dark : light,
            rr(0.55, 0.95),
            0.6,
            8.0,
          );
        }
        fx.glow(gx, gy, gz, 0.62 + p * 0.24, by || hotC, 0.09, 0.3);
        fx.glow(gx, gy, gz, 1.5 + p * 0.5, col, 0.12, 0.05);
        fx0 *= 0.6;
        fz0 *= 0.6;
        fx.dustRing(x + dx * 0.4, z + dz * 0.4, 0.55 + p * 0.22, { n: 7 + p * 2, a: 0.16 + p * 0.03, life: 0.6 });
        fx.sparks(x, y, z, { n: 3 + p * 3, dx: dx * 0.7, dz: dz * 0.7, power: p, col });
        if (g) B.burst(ground.kind, x, 0.2, z, { n: 2 + p * 2, power: 0.8 + p * 0.4, up: 1.4, spread: 0.4, size: 0.8 });
      }
      if (star) {
        const a = Math.atan2(dz, dx) + 0.7,
          L = 0.9 + p * 0.42,
          cx = Math.cos(a),
          cz = Math.sin(a);
        fx.slash(x, y, z, cx * L, 0.4 * L, cz * L, 0.11 + p * 0.032, col, 0.15 + p * 0.026);
        fx.slash(x, y, z, -cz * L * 0.8, 0.32 * L, cx * L * 0.8, 0.08 + p * 0.026, col, 0.16 + p * 0.026);
        fx.flare(x, y, z, 0.22 + p * 0.1, hotC, 0.06 + p * 0.01, 0.5);
      }
      B.burst(body, x, y, z, { n: 2 + p * 4, dx: fx0, dz: fz0, power: 0.8 + p * 0.55, size: 0.8 + p * 0.12, spread: wide });
      if (p >= 3) B.burst('brass', x, y, z, { n: p, dx: fx0, dz: fz0, power: p, spread: 0.1 });
      fx.dust(x, y - 0.3, z, { n: 1 + p, r: 0.3 + p * 0.14, dx: fx0, dz: fz0, a: 0.16, col: mine ? [0.36, 0.3, 0.28] : [1.0, 0.82, 0.6] });
      if (p < 3) flash(x - dx * 0.6, y + 1.9, z - dz * 0.6, col, 12 + 9 * p, 0.09 + p * 0.025, 8 + p);
      else {
        const m = Math.max(...col),
          to = Math.max(0, dz);
        flash(
          x - dx * 0.35,
          y + 0.35 + 2.3 * to,
          z - dz * 0.35 + 0.7 * to,
          [col[0] / m + 1, col[1] / m + 0.86, col[2] / m + 0.62],
          (24 + 18 * p) * (1 - 0.35 * to),
          0.18 + p * 0.05,
          17.6 + 2.2 * p,
        );
      } // a great blow lights the whole room, from where it lands: the shadows of both fly apart (S3)
      const heavy = kind !== 'cut' && kind !== 'pierce' && kind !== 'bolt';
      if ((p >= 3 && heavy) || p >= 4 || star) view.shockwave?.(x, y, z, 1.3 + p * 0.7, 0.28, 0.2 + p * 0.09);
      if (p >= 3 && kind !== 'cut') fx.crack(x + dx * 0.6, z + dz * 0.6, 0.5 + p * 0.26, { a: 0.8 });
      if (kind === 'cut' && p >= 2 && R() < 0.5)
        fx.cut(x + dx * 0.8, z + dz * 0.8, 0.5 + p * 0.26, -Math.atan2(dz, dx) - Math.PI / 2 + rr(-0.35, 0.35), { hot: col });
    },
    land(x, z, p = 3, r = 2.5, col = null) {
      fx.dustRing(x, z, r, { n: 12 + p * 5, a: 0.24 + p * 0.05 });
      fx.crack(x, z, r * (0.42 + p * 0.1), { hot: col, a: p >= 3 ? 1 : 0.7 });
      floor(x, z, p);
      B.burst(ground.kind, x, 0.2, z, { n: 3 + p * 4, power: 0.7 + p * 0.45, up: 1.2, spread: r * 0.3, size: 0.7 + p * 0.1 });
      view.shockwave?.(x, 0.4, z, r * 1.5, 0.38, 0.22 + p * 0.1);
      fx.ring(x, z, r * 1.15, col || C.ivory, 0.3, 0.05 + p * 0.025);
      if (p >= 3) flash(x, 2.6, z, col || C.ivory, 13 * p, 0.16, 12);
    },
    // a statue lands on the board: seen from 400 m, felt by everyone
    boardThud(x, z, p = 1) {
      fx.dustRing(x, z, 9 * (0.8 + p * 0.25), { n: 20, a: 0.1 + 0.06 * p, life: 1.5, col: C.sand });
    },
    /** the push-in is over: both have landed in the room. list: [{x, z, side, kind}] */
    enterBurst(list) {
      for (const e of list || []) {
        const big = { p: 1, n: 1.35, b: 1.1, r: 1.6, q: 1.3, k: 2.2 }[e.kind] || 1,
          c = e.side === 'w' ? C.gold : C.crimson;
        fx.dustRing(e.x, e.z, 1.9 * big, { n: 22, a: 0.34 });
        fx.crack(e.x, e.z, 1.1 * big, { hot: c, a: 0.8 });
        floor(e.x, e.z, 2);
        B.burst(ground.kind, e.x, 0.15, e.z, { n: 8, power: 1.5, up: 1.1, spread: 0.7 });
        fx.embers(e.x, 0.3, e.z, { n: 10, r: 0.8 * big, col: c, up: 2 });
        view.shockwave?.(e.x, 0.4, e.z, 4 * big, 0.45, 0.4);
      }
    },
    update(dt, rdt) {
      const m = world?.mood;
      if (m)
        P.uAmb.value
          .setRGB(...m.fogCol)
          .multiplyScalar(2.2)
          .add(tmpC.setRGB(...m.sunCol).multiplyScalar(0.035 * m.sunK))
          .add(tmpC.setRGB(...m.sky).multiplyScalar(0.18 * m.fillK));
      if (m) {
        const a = P.uAmb.value,
          l = a.r * 0.3 + a.g * 0.55 + a.b * 0.15;
        a.setRGB(a.r + (l - a.r) * 0.72, a.g + (l - a.g) * 0.72, a.b + (l - a.b) * 0.72);
      }
      const sd = dt > 0 ? Math.max(dt, Math.min(rdt, 0.033) * 0.45) : 0;
      ambient(dt);
      P.update(dt, rdt);
      T.update(dt, rdt);
      D.update(dt, rdt);
      B.update(dt);
      W.update(sd, rdt);
      S.update(sd);
      A.update(sd);
      H.update(dt);
      Y.update(
        view.blind > 0.6 ? 0 : dt,
        wAmb
          .setRGB(...(m?.sunCol || [1, 1, 1]))
          .multiplyScalar(0.12 * (m?.sunK || 1))
          .add(tmpC.setRGB(...(m?.sky || [1, 1, 1])).multiplyScalar(0.42 * (m?.fillK || 1))),
        view.blind > 0.6 ? 0 : (Y.grow ?? 1),
      );
    },
    clear() {
      P.clear();
      T.clear();
      D.clear();
      B.clear();
      W.clear();
      S.clear();
      A.clear();
      H.clear();
      Q.off();
      TH.off();
    },
    bindFight: (root, o) => bindFight(G, fx, o || {}),
  };
  const tmpC = new THREE.Color(),
    wAmb = new THREE.Color();
  let acc = 0,
    fa = 0;
  // the air is never empty
  function ambient(dt) {
    if (dt <= 0 || view.blind > 0.6) return;
    const t = view.modeT,
      f = G.cam?.cur || { tx: 0, tz: 0 },
      lv = world?.moodName;
    if (t > 0.9) {
      const rate = lv === 2 ? 34 : lv === 3 ? 20 : 15;
      acc += dt * rate;
      while (acc > 1) {
        acc--;
        const x = f.tx + rr(-17, 17),
          z = f.tz + rr(-14, 11),
          y = rr(0.2, 6);
        if (lv === 2 && R() < 0.6)
          P.emit(EMBER, x, y, z, rr(0.6, 2.2), rr(0.1, 0.9), rr(0.2, 1.1), rr(2, 4.5), rr(0.05, 0.1), 0.03, C.ember, 0.8, 0, 0.1, 0, 0.5);
        else
          P.emit(
            MOTE,
            x,
            y,
            z,
            rr(-0.25, 0.25),
            rr(-0.1, 0.16),
            rr(-0.25, 0.25),
            rr(3, 6),
            rr(0.035, 0.07),
            0.035,
            lv === 3 ? [2.6, 2.1, 1.4] : lv === 2 ? [0.9, 0.5, 0.3] : [0.55, 0.75, 1.1],
            0.55,
            0,
            0.1,
            0,
            0.4,
          );
      }
    } else if (t < 0.1) {
      acc += dt * 5;
      while (acc > 1) {
        acc--;
        P.emit(
          MOTE,
          f.tx + rr(-190, 190),
          rr(15, 120),
          f.tz + rr(-150, 190),
          rr(-2, 2),
          rr(-1, 1.4),
          rr(-2, 2),
          rr(5, 10),
          rr(0.8, 1.5),
          0.9,
          [0.9, 0.7, 0.45],
          0.3,
          0,
          0.1,
          0,
          3,
        );
      }
    }
    fa += dt;
    if (fa > 0.05) {
      const st = fa;
      fa = 0;
      for (const h of G.flames?.list || [])
        if (h.big && h.k * h.dim > 0.4 && R() < st * 7)
          P.emit(
            EMBER,
            h.x + rr(-0.3, 0.3) * h.size,
            h.y + 0.5 * h.size,
            h.z + rr(-0.3, 0.3) * h.size,
            rr(-0.5, 0.5),
            rr(1.6, 3.4),
            rr(-0.5, 0.5),
            rr(0.8, 2.0),
            rr(0.05, 0.1),
            0.02,
            C.ember,
            0.9,
            -0.4,
            0.4,
            0,
            0.35,
          );
    }
  }
  return fx;
}
