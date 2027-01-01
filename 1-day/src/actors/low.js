// THE GROUND SHINES ON HIM. Where a blow is announced the floor burns red, and whoever stands in it has red light on his shins, under his arms, under his chin: one sees on one's own body that one stands in danger.
// The same for them, gold, when it is ours; and for coals and burning squares. One light from below for each figure: uLow of his material (material.js), reached through ent and sim, never through a lamp.
import { U } from '../render/patch.js';

const COL = { b: [1.0, 0.085, 0.03], w: [1.0, 0.56, 0.16], t: [0.1, 0.8, 0.62], n: [1.0, 0.5, 0.26] },
  FIRE = [1.0, 0.25, 0.045],
  K = 4.4;
/** live = everybody who stands in a room (speak.js) */
export function lowLight(G, live) {
  let last = 0;
  const c = [0, 0, 0];
  G.view.before.push(({ t }) => {
    const now = U.gTime.value,
      dt = Math.min(0.1, Math.max(0, now - last));
    last = now;
    if (t < 0.5) return;
    const S = (G.flow?.ft || window.FT)?.sim;
    for (const a of live) {
      const u = a.u.uLow;
      if (!u) continue;
      const L = u.value;
      if (a.root.visible === false) continue;
      c[0] = c[1] = c[2] = 0;
      let top = 0;
      const up = a.root.position.y;
      if (S && !a.dead && up < 2.5) {
        const x = a.root.position.x,
          z = a.root.position.z,
          r = a.radius * 0.4,
          add = (q, k) => {
            if (k > top) {
              top = k;
              c[0] = q[0] * k;
              c[1] = q[1] * k;
              c[2] = q[2] * k;
            }
          };
        for (const T of S.teles)
          if (T.live) {
            const p = T.prog || 0,
              k = (0.3 + 0.7 * p * p) * (T.heavy ? 1 : 0.7) * (T.side === 'w' && a.side === 'w' ? 0.4 : 1);
            if (k <= top) continue;
            if (S.inTele(T, x, z, -r)) add(COL[T.side] || COL.b, k);
            else if (k * 0.3 > top && S.inTele(T, x, z, 0.8)) add(COL[T.side] || COL.b, k * 0.3);
          }
        for (const Z of S.zones)
          if (Z.age < Z.life && Z.shape !== 'board') {
            const d = Math.hypot(Z.x - x, Z.z - z) - Z.r;
            if (d < 0.8) add(Z.side === 'w' ? COL.w : FIRE, d < 0 ? 0.8 : 0.8 * (1 - d / 0.8));
          }
        const k = K * Math.max(0, 1 - up / 2.5);
        c[0] *= k;
        c[1] *= k;
        c[2] *= k;
      }
      // it comes quickly and goes a little slower: when it lands, the light is still on him for a moment
      const on = c[0] + c[1] + c[2] > L.x + L.y + L.z,
        q = 1 - Math.exp(-dt * (on ? 16 : 7));
      L.x += (c[0] - L.x) * q;
      L.y += (c[1] - L.y) * q;
      L.z += (c[2] - L.z) * q;
      L.w = L.x + L.y + L.z < 0.01 ? 0 : 1.6 / a.height;
    }
  });
}
