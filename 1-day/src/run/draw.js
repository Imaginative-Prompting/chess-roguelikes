// HALF A POINT EACH (notes/DRAW.md). Their king held out his hand, and you took it. Nobody falls and nobody leaves anything behind: both of you grow back
// onto your own squares, and then the two kings are set down side by side in the middle of the board, as it is done after a draw. Everybody bows.
import { sqX, sqZ, lerp, clamp, smooth, ease as E } from '../core/math.js';
import { orbit } from '../board/camera.js';
import { compose, statue } from '../board/compose.js';
import { pullOut, STATUE, FIGHTER } from '../board/dive.js';
import { rate, signed } from './rating.js';

/** two squares in the middle, one behind the other and both free: ours below, theirs above (one is light and one is dark: that is the sign) */
function middle(P, kings) {
  const free = (sq) => {
    const h = P.at(sq);
    return !h || kings.includes(h);
  };
  let best = [28, 36],
    b = 1e9;
  for (let r = 1; r < 6; r++)
    for (let f = 0; f < 8; f++) {
      const a = r * 8 + f,
        s = Math.abs(f - 3.6) + Math.abs(r - 3) * 1.1;
      if (s < b && free(a) && free(a + 8)) {
        b = s;
        best = [a, a + 8];
      }
    }
  return best;
}

export async function drawAgreed(F, { room, ft, hero, foe, f }) {
  const { G, run } = F,
    P = G.pieces,
    cx = sqX(f.sq),
    cz = sqZ(f.sq),
    mine = F.game.heroSq,
    his = f.attacker === 'hero' ? f.sq : f.enemyFrom;
  F.to('pushout');
  G.ui.hide?.(true);
  G.ui.board(null);
  G.bus.emit('pushout:start', { draw: true });
  // you stand in his hand, face to face: the same picture, now in wood
  const A = ft.view?.of?.(ft.sim?.hero),
    K = ft.view?.of?.(ft.sim?.boss?.e),
    palm = K?.palm ? { ...K.palm } : null;
  if (!palm) await F.guard(ft.harden?.());
  const hs = palm || ft.state?.hero || { x: 0, z: 4 },
    ks = ft.state?.enemy || { x: 0, z: -4 };
  if (hero.kind !== run.form) P.set.become(hero, run.form);
  const body = (h, o, sq) => {
    Object.assign(h, {
      x: cx + o.x,
      z: cz + o.z,
      y: o.y || 0,
      s: FIGHTER[h.kind] / STATUE[h.kind],
      sy: 1,
      visible: true,
      tiltX: 0,
      tiltZ: 0,
      dissolve: 0,
      glow: 0.4,
      ry: P.rest?.(h.kind, h.side) || 0,
    });
    P.map.set(sq, h);
    h.sq = sq;
    return { h, x: h.x, y: h.y, z: h.z, x1: sqX(sq), z1: sqZ(sq), s: h.s, glow: 0.4, wx: cx, wz: cz };
  };
  const bodies = [body(hero, hs, mine), ...(foe ? [body(foe, ks, his)] : [])];
  P.hero = hero;
  F.plies.push('½–½');
  F.sheetDirty = true;
  F.writeSheet();
  if (palm) {
    hero.glowColor = 'ours';
    hero.dissolve = 1;
    if (foe) {
      foe.dissolve = 1;
      foe.ry = K.ry ?? foe.ry;
    }
    const X = G.fx;
    X?.embers?.(hero.x, palm.y + 0.6, hero.z, { n: 26, r: 0.9, up: 1.6, life: 1.5, size: 0.06, col: X.C?.gold });
    G.bus.emit('king:wood', { x: hero.x, z: hero.z });
    const c = { ...G.cam.cur };
    F.tw
      .wait(0.3)
      .then(() => G.cam.set({ ...c, tx: hero.x, ty: palm.y + 0.4, tz: hero.z, pitch: 0.66, dist: 17, fov: 36 }, 1.05, E.io2))
      .catch(() => {}); // and we rise already: the walls are high
    await F.guard(
      F.tw.to(0.95, (_, u) => {
        const t = clamp(u * 1.58),
          a = smooth(t * 1.7),
          b = smooth((t - 0.24) * 1.6);
        hero.dissolve = 1 - a;
        hero.glow = 0.9 * Math.sin(Math.PI * clamp(t * 0.8 + 0.1));
        if (foe) {
          foe.dissolve = 1 - a;
          foe.glow = 0.4 * Math.sin(Math.PI * t);
        }
        A?.dissolve?.(b);
        K.dissolve?.(b);
      }),
    );
  }
  ft.hideHero?.();
  ft.view?.show?.(false);
  hero.dissolve = 0;
  if (foe) foe.dissolve = foe.glow = 0;
  await pullOut(F, {
    room,
    view: G.board.view,
    swing: (cx > 0 ? -1 : 1) * 0.3,
    bodies,
    ...(palm ? { dur: 2.8, dip: 0, over: 11, sink: [0.2, 0.55] } : {}),
  });
  hero.y = 0;
  G.bus.emit('piece:land', { kind: hero.kind, side: 'w', sq: mine, x: hero.x, z: hero.z, pace: 1, weight: 1 });
  ft.dispose?.();
  room.dispose();
  F.ft = F.room = null;
  G.view.setMode('board');
  if (F.clothK) {
    F.cloth(0, 1.8).catch(() => {});
    await F.wait(1.6);
  }
  // the two of them, to the middle
  const W = [...P.map.values()].find((h) => h.side === 'w' && h.kind === 'k'),
    kings = [W, foe].filter(Boolean),
    [a, b] = middle(P, kings),
    go = async (h, sq, delay) => {
      const x0 = h.x,
        z0 = h.z,
        x1 = sqX(sq),
        z1 = sqZ(sq),
        d = Math.hypot(x1 - x0, z1 - z0);
      if (d < 1) return;
      h.busy = true;
      await F.wait(delay);
      G.bus.emit('piece:lift', { kind: 'k', side: h.side, x: x0, z: z0, pace: 1 });
      await F.guard(
        F.tw.to(
          0.75 + d / 260,
          (k, t) => {
            h.x = lerp(x0, x1, k);
            h.z = lerp(z0, z1, k);
            h.y = (54 + d * 0.06) * Math.sin(Math.PI * clamp(t));
            const l = 0.14 * Math.sin(Math.PI * t);
            h.tiltX = ((z1 - z0) / d) * -l;
            h.tiltZ = ((x1 - x0) / d) * l;
          },
          E.io2,
        ),
      );
      Object.assign(h, { x: x1, y: 0, z: z1, tiltX: 0, tiltZ: 0 });
      G.bus.emit('piece:land', { kind: 'k', side: h.side, sq, x: x1, z: z1, pace: 1, weight: 0.8 });
      G.fx?.boardThud?.(x1, z1, 0.9);
      G.cam.shake(0.12);
      F.guard(
        F.tw.to(0.5, (_, t) => {
          h.sy = 1 - 0.07 * Math.exp(-5 * t) * Math.cos(t * 13);
        }),
      )
        .then(() => {
          h.sy = 1;
        })
        .catch(() => {});
    };
  const m = (sq) => ({ kind: 'k', x: sqX(sq), z: sqZ(sq) }),
    mx = sqX(a),
    mz = (sqZ(a) + sqZ(b)) / 2,
    see = compose(P, [statue(m(a)), statue(m(b))], orbit(mx, 31, mz, 1.05, 0.2, 182, 30), { reach: 0.9, up: 0.5, skip: kings }),
    t0 = G.time.rt;
  G.cam.parallax = 0.3;
  G.cam.set(() => ({ ...see, yaw: see.yaw + (G.time.rt - t0) * 0.02 }), 2.2, E.io3);
  await F.guard(Promise.all([W ? go(W, a, 0.45) : 0, foe ? go(foe, b, 0.75) : 0]));
  G.bus.emit('level:drawn', { n: run.level, x: mx, z: mz });
  const r = rate(G, run, 0.5);
  G.ui.hide?.(false);
  G.ui.banner?.('Draw', { kind: 'mate', sub: '½–½' + (r ? ` · your rating ${r.me} (${signed(r.diff)})` : '') });
  // they bow to each other, and everybody else to them, from the middle outwards
  const bow = async (h, x, z, k, delay) => {
    const d = Math.hypot(x - h.x, z - h.z) || 1,
      ux = (x - h.x) / d,
      uz = (z - h.z) / d;
    h.busy = true;
    await F.wait(delay);
    await F.guard(
      F.tw.to(1.5, (_, t) => {
        const l = k * Math.sin(Math.PI * clamp(t)) ** 0.8;
        h.tiltX = uz * l;
        h.tiltZ = -ux * l;
      }),
    );
    h.tiltX = h.tiltZ = 0;
    h.busy = false;
  };
  const bows = [...P.map.values()].map((h) =>
    h === W
      ? bow(h, sqX(b), sqZ(b), 0.17, 0.35)
      : h === foe
        ? bow(h, sqX(a), sqZ(a), 0.2, 0.35)
        : bow(h, mx, mz, 0.12, 0.9 + Math.hypot(h.x - mx, h.z - mz) / 190),
  );
  await F.guard(Promise.all([...bows, F.wait(4.4)]));
  F.fallen = null;
  for (const h of P.map.values()) h.busy = false;
}
