// The two flights between the board and a room: into a square, and out of it again.
// Whoever we follow never leaves the picture: the view turns away from him only as fast as we get away from him. And the way is looked for between
// the statues, so that nobody stands right in front of the lens.
import { mix } from './camera.js';
import { lerp, clamp, smooth, ease as E } from '../core/math.js';

export const STATUE = { p: 27, n: 36, b: 40, r: 32, q: 44, k: 48 },
  FIGHTER = { p: 1.7, n: 2.3, b: 2.4, r: 2.9, q: 2.6, k: 9 }; // heights in metres, on the board and in the room
export const RAD = { p: 8, n: 9, b: 8.5, r: 9.5, q: 9.5, k: 10 };

const fall = (t) => lerp(smooth(t), E.io3(t), 0.4); // no waiting at the beginning: it pulls at once

/** The view at k (0..1) on the arc from a to b. arc: {swing, dip, wide, rise}, all of them largest half way. dx, dz: how far the one we follow has walked since */
export function fly(a, b, k, arc, out = {}, dx = 0, dz = 0) {
  mix(a, b, k, out);
  const w = Math.abs(b.dist - a.dist) > 1 ? clamp((out.dist - a.dist) / (b.dist - a.dist)) : k,
    s = Math.sin(Math.PI * clamp(k));
  out.tx = lerp(a.tx + dx, b.tx, w);
  out.ty = lerp(a.ty, b.ty, w) + s * (arc.rise || 0);
  out.tz = lerp(a.tz + dz, b.tz, w);
  out.pitch -= s * arc.dip;
  out.yaw += s * arc.swing;
  out.fov += s * (arc.wide || 0);
  if (arc.wall) {
    // out of a low picture in the middle of a room: first up, and over the wall, never through it. wall = how high it still is
    const cp = Math.cos(out.pitch) * out.dist,
      y = out.ty + Math.sin(out.pitch) * out.dist,
      d = Math.hypot(out.tx + Math.sin(out.yaw) * cp - arc.wx, out.tz + Math.cos(out.yaw) * cp - arc.wz),
      least = arc.wall * smooth((d - 6) / 8),
      up = 0.5 * (y + least + Math.sqrt((y - least) ** 2 + 4 * smooth((d - 6) / 8) * Math.min(1, arc.wall)));
    if (up > y + 1e-3) out.pitch = Math.asin(clamp((up - out.ty) / out.dist, -0.99, 0.99));
  }
  if (arc.cx !== undefined) {
    // the glide path: never below the frame of the board, never behind the low wall of the room. cx, cz: the middle of the room
    const cp = Math.cos(out.pitch) * out.dist,
      y = out.ty + Math.sin(out.pitch) * out.dist,
      d = Math.hypot(out.tx + Math.sin(out.yaw) * cp - arc.cx, out.tz + Math.cos(out.yaw) * cp - arc.cz),
      least = 1.25 + 0.125 * Math.max(0, d - 14),
      soft = 0.07 * d * (1 - k) * Math.min(1, 6 * k),
      up = 0.5 * (y + least + Math.sqrt((y - least) ** 2 + soft * soft));
    if (up > y + 1e-3) out.pitch = Math.asin(clamp((up - out.ty) / out.dist, -0.99, 0.99));
  }
  return out;
}

/** Which arc is free? Both sides, wider and narrower, lower and higher. x, z: what we want to see all the time. grow: the ones who become statues on the way (bodies of pullOut): the lens doesn't go through them either.
 *  him: the one pullOut follows. The lens walks along with him, so the way is tried exactly as it will be flown. arc.high: if no low one is free, over their heads */
export function clearArc(P, a, b, arc, x, z, skip = [], grow = [], him = null) {
  const L = [...P.map.values()].filter((h) => h.visible && !skip.includes(h)),
    v = {};
  let best = null;
  for (const m of [1, 0.6, 1.4, 0.25, 1.8])
    for (const side of [1, -1])
      for (const d of arc.high ? [1, 0.7, 0.4, -0.3, -1] : [1, 0.7, 0.4]) {
        const o = { ...arc, swing: arc.swing * m * side, dip: arc.dip * d };
        let bad = Math.abs(m - 1) * 0.5 + (side < 0 ? 0.3 : 0) + (1 - d) * 1.1;
        for (let i = 1; i < 16 && (!best || bad < best.bad); i++) {
          const g = him ? E.io2(clamp((i / 16 - 0.05) / 0.8)) : 0;
          if (him) {
            x = lerp(him.x, him.x1, g);
            z = lerp(him.z, him.z1, g);
          }
          fly(a, b, him ? E.io3(i / 16) : i / 16, o, v, him ? x - him.x : 0, him ? z - him.z : 0);
          const cp = Math.cos(v.pitch) * v.dist,
            px = v.tx + Math.sin(v.yaw) * cp,
            py = v.ty + Math.sin(v.pitch) * v.dist,
            pz = v.tz + Math.cos(v.yaw) * cp,
            ex = x - px,
            ez = z - pz,
            L2 = ex * ex + ez * ez || 1,
            low = him ? 6 * Math.exp(lerp(Math.log(him.s), 0, g)) : 6;
          const hides = (hx, hz, R, H) => {
            const t = ((hx - px) * ex + (hz - pz) * ez) / L2,
              q = t > 0.02 && t < 0.98 ? Math.hypot(px + ex * t - hx, pz + ez * t - hz) : R;
            return q < R && lerp(py, low, t) < H ? (1 - q / R) * 0.9 : 0;
          }; // does it hide the one we follow
          for (const b of grow) {
            const q = Math.exp(lerp(Math.log(b.s), 0, g)),
              hx = lerp(b.x, b.x1, g),
              hz = lerp(b.z, b.z1, g),
              dh = Math.hypot(px - hx, pz - hz),
              R = RAD[b.h.kind] * q,
              H = STATUE[b.h.kind] * q,
              c = py > H ? Math.hypot(Math.max(0, dh - R * 0.6), py - H) : dh - R,
              w = 15 * q;
            bad += hides(hx, hz, R, H);
            if (c < w) bad += ((w - c) / w) ** 2 * 5;
          }
          for (const h of L) {
            const R = RAD[h.kind],
              H = STATUE[h.kind],
              dh = Math.hypot(px - h.x, pz - h.z),
              c = py > H ? Math.hypot(Math.max(0, dh - R * 0.6), py - H) : dh - R;
            bad += hides(h.x, h.z, R, H);
            if (c < 15) bad += ((15 - c) / 15) ** 2 * 5; // how close to the lens
          }
        }
        if (!best || bad < best.bad) best = Object.assign(o, { bad });
      }
  return best;
}

/** Into the square. Statues shrink exactly as fast as we come closer, so they stay the same size while the square grows into a hall. bodies: [{h, x1, z1, s1}] */
export async function diveIn(F, { room, bodies, to, x, z, dur = 2.3 }) {
  const { G } = F,
    a = { ...G.cam.cur },
    arc = clearArc(
      G.pieces,
      a,
      to(),
      { swing: (x > 0 ? -1 : 1) * 0.44, dip: 0.52, wide: 11, rise: 5, cx: x, cz: z },
      x,
      z,
      bodies.map((b) => b.h),
    ),
    v = {};
  let e = 0;
  for (const b of bodies) {
    b.x0 = b.h.x;
    b.z0 = b.h.z;
  }
  G.cam.set(() => fly(a, to(), e, arc, v));
  await F.guard(
    F.tw.to(dur, (_, t) => {
      e = fall(t);
      G.view.setMode('mix', smooth((e - 0.12) / 0.7));
      room.grow(smooth((e - 0.42) / 0.5));
      const w = smooth((e - 0.1) / 0.9);
      for (const b of bodies) {
        b.h.x = lerp(b.x0, b.x1, w);
        b.h.z = lerp(b.z0, b.z1, w);
        b.h.s = Math.pow(b.s1, e);
        b.h.tiltX = b.h.tiltZ = 0;
        b.h.glow = 0;
      }
    }),
  );
  G.view.setMode('room');
  room.grow(1);
  G.cam.set(to);
}

/** Out of the room and back onto the board: the hall shrinks to a square, the fighters grow to statues. bodies: [{h, x, z, x1, z1, s, glow, y?}], the first one is the one we follow. over: how high the walls are, if the picture we come from is a low one (then bodies[0].wx, wz: the middle of the room) */
export async function pullOut(
  F,
  { room, bodies, view, dur = 2.3, swing = 0.3, dip = 0.36, rise = 0, sink = [0.15, 0.55], over = 0, high = false },
) {
  const { G } = F,
    a = { ...G.cam.cur },
    to = typeof view === 'function' ? view : () => view,
    b0 = bodies[0],
    arc = clearArc(
      G.pieces,
      a,
      to(),
      { swing, dip, rise, high, ...(over ? { wall: over, wx: b0.wx, wz: b0.wz } : {}) },
      b0.x1,
      b0.z1,
      bodies.map((b) => b.h),
      bodies.slice(1),
      b0,
    ),
    v = {};
  let e = 0;
  G.cam.parallax = 0;
  G.cam.set(() => fly(a, to(), e, arc, v, b0.h.x - b0.x, b0.h.z - b0.z));
  await F.guard(
    F.tw.to(dur, (_, t) => {
      e = E.io3(t);
      if (over) arc.wall = over * (1 - smooth((t - sink[0]) / sink[1]));
      G.view.setMode('mix', 1 - smooth((t - 0.1) / 0.8));
      room.grow(1 - smooth((t - sink[0]) / sink[1]));
      const g = E.io2(clamp((t - 0.05) / 0.8));
      for (const b of bodies) {
        b.h.s = Math.exp(lerp(Math.log(b.s), 0, g));
        b.h.x = lerp(b.x, b.x1, g);
        b.h.z = lerp(b.z, b.z1, g);
        if (b.y) b.h.y = b.y * (1 - g) ** 2;
        if (b.glow) b.h.glow = b.glow * (1 - t);
      }
      // whoever stands right at the lens when it begins is not there for that moment: nobody wants to see a king from inside
      const c = G.view.camera.position;
      for (const b of bodies)
        if (b !== b0)
          b.h.visible = Math.hypot(c.x - b.h.x, c.z - b.h.z) > RAD[b.h.kind] * b.h.s * 1.25 || c.y > STATUE[b.h.kind] * b.h.s * 1.1;
    }),
  );
  for (const b of bodies) Object.assign(b.h, { s: 1, x: b.x1, z: b.z1, glow: 0, visible: true });
}
