// The rooms. Every square of the board is one: 30 x 30 m, 24 x 24 m of floor to fight on, 3 m of border for walls and what stands along them.
// Everything rises out of the marble when you fall into the square (grow 0..1) and sinks back when you leave.
import * as THREE from 'three';
import { createRng } from '../core/rng.js';
import { sqX, sqZ, sqFrom, clamp, ease } from '../core/math.js';
import { floorMaterial, bodies } from './floor.js';
import { kit } from './kit.js';
import { STYLES, pickStyle, forgetStyles } from './styles.js';
import { createLoose } from './loose.js';
import { stage } from './play.js';
import { stonesAside } from './blocks.js';

let hooked = false;
const NONE = [];
// while a room is put back into the state it was left in, nothing may be heard or seen
const MUTE = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : MUTE), apply: () => undefined }),
  r2 = (v) => Math.round((v || 0) * 100) / 100;

/** something solid has been broken: it is gone, or (stump: a radius, or how it was struck -> {x, z, r}) what is left of it stays in the way, low. The sim does the same with its own copy */
const fell = (c, dx, dz) => {
  if (!c.stump) {
    c.gone = true;
    return;
  }
  const s = typeof c.stump === 'function' ? c.stump(dx, dz) : { r: c.stump };
  if (!s) {
    c.gone = true;
    return;
  }
  Object.assign(c, s, { hw: 0, hd: 0, low: true, hp: 99, stump: 0, trap: null, prop: c.prop && { kind: c.prop.kind, hit: null } });
};
/** o.memory: what room.memory() gave when this square was left. The same place, and everything as it was: what is broken stays broken, cracks, chips, the dead */
export function createRoom(G, world, o) {
  if (!hooked) {
    hooked = true;
    G.bus?.on?.('run:start', forgetStyles);
  }
  const mem = o.memory?.v === 1 && STYLES[o.memory.style] ? o.memory : null,
    { light = true, level = 1, boss = false } = o,
    seed = mem ? mem.seed : (o.seed ?? 1),
    sq = typeof o.sq === 'string' ? sqFrom(o.sq) : (o.sq ?? 27);
  const rng = createRng(`room${seed}:${sq}`),
    X = sqX(sq),
    Z = sqZ(sq);
  const group = new THREE.Group();
  group.position.set(X, 0, Z);
  group.name = 'room';
  const K = kit(G);
  world.baker.need?.();
  const style = mem
    ? STYLES[mem.style]
    : STYLES[o.style] ||
      pickStyle({
        sq,
        light,
        level,
        boss,
        rng: createRng(`place${seed}:${sq}`),
        kind: o.kind || (typeof o.enemy === 'string' ? o.enemy : o.enemy?.kind),
        attacker: o.attacker,
      });
  const R = {
    group,
    X,
    Z,
    sq,
    light,
    level,
    rng,
    style: style.id,
    boss,
    colliders: [],
    half: 12,
    spots: [],
    fires: [],
    anim: [],
    onWall: [],
    bye: [],
    win: null,
    weather: null,
    ents: [],
    props: new Map(),
    K,
    G,
    world,
    g: 0,
    lift: 0,
    slam: 0,
    /** a solid thing: rises out of the floor. delay 0..1 = when */
    add(obj, { delay = 0, h = 9, up = 0 } = {}) {
      obj.userData.rise = { delay, h, y: obj.position.y + up };
      group.add(obj);
      return obj;
    },
    collider(c) {
      c.id = c.id || 'c' + R.colliders.length;
      R.colliders.push(c);
      return c;
    },
    fire(
      x,
      y,
      z,
      {
        size = 1.5,
        k = 70,
        r = 17,
        light: li = true,
        big = true,
        delay = 0.6,
        col,
        off = null /* where the light comes from, seen from the flame */,
      } = {},
    ) {
      const f = { x, y, z, k, r, li, delay, col, off, h: world.flames.add(X + x, y, Z + z, size, big, 0) };
      f.h.own = true;
      R.fires.push(f);
      return f;
    },
    /** a light without a flame: lamps, screens, windows */
    lamp(x, y, z, { k = 60, r = 15, col = 0xffd9a0, halo = 0.5, delay = 0.7 } = {}) {
      const f = { x, y, z, k, r, li: true, lamp: true, delay, col, halo, h: { k: 0, size: 0, x: X + x, y, z: Z + z, remove() {} } };
      R.fires.push(f);
      return f;
    },
  };

  R.loose = createLoose(R, K);

  // ---- floor
  const age = { 1: { wear: 0.85, ash: 0.55, wet: 0.5 }, 2: { wear: 0.6, ash: 0.45, wet: 0.38 }, 3: { wear: 0.0, ash: 0.0, wet: 0.0 } }[
      level
    ],
    spec = typeof style.floor === 'function' ? style.floor(level, light) : style.floor || {};
  const fm = floorMaterial(G, world, spec, { light, age: { ...age, ...spec.age }, drawing: spec.decor || style.decor || 'plain' }),
    fu = fm.userData.u;
  const floor = new THREE.Mesh(K.floorGeo, fm);
  floor.receiveShadow = true;
  floor.position.y = 0.012;
  floor.renderOrder = 1; /* the big ones last: figures and things (0), the floor, the board (2), the table (3), the study (5). The library sorts by material, and what is painted first and covered later has been computed for nothing */
  group.add(floor);
  fu.uC.value.set(X, Z);
  fu.uGrow.value = 0;
  fu.uSeed.value.set(rng() * 7, rng() * 7);

  G.fx?.setGround?.(
    spec.mat?.[0] === 'cloth'
      ? 'cloth'
      : { planks: 'wood', herring: 'wood', lawn: 'earth', plates: spec.metal ? 'metal' : 'stone' }[spec.pat] || 'stone',
    spec.pat === 'planks' ? (spec.geo?.[2] ? 'z' : 'x') : spec.pat === 'herring' ? 'herring' : spec.mat?.[0] === 'cloth' ? 'cloth' : null,
    { runner: [X, Z, 2.1, 12], rugA: [X, Z, 7.3, 5.1] }[style.decor] || null,
  );
  K.room(R);
  const put0 = R.put;
  R.names = [];
  R.put = (n, x, y, z, o) => {
    R.names.push([n, x, y, z]);
    return put0(n, x, y, z, o);
  }; // what stands where: for the ears (S5)
  style.build(R, K);
  stonesAside(R);
  R.finish();
  R.loose.finish();
  const look = style.look?.(level, light) || {};
  if (look.win === undefined) look.win = R.win || null;
  else if (look.win) look.win = { ...look.win, o: [X + look.win.o[0], look.win.o[1], Z + look.win.o[2]] };
  if (look.win?.play) stage(R, look.win.play, look.win.w, look.win.fl);
  world.setRoomLook(look, light ? 1 : (style.boost?.[level] ?? [1, 1.35, 1.25, 1][level])); // the light of this place; its windows have bars. The place of the light is in metres from the middle of the room

  const sky = R.weather ? G.fx?.weather : null;
  if (sky) {
    sky.set(R.weather.kind, { x: X, z: Z, ...R.weather });
    sky.grow = 0;
  }

  // ---- colliders of the outer walls are the half size; props bring their own
  for (const c of R.colliders) if (c.prop) R.props.set(c.id, c.prop);
  const broken = [];
  let marks = null,
    laid = false;
  if (mem) {
    const real = R.G;
    R.G = { ...G, fx: MUTE, bus: MUTE };
    R.quiet = true;
    for (const [id, dx, dz, p] of mem.broken || []) {
      const q = R.props.get(id),
        c = R.colliders.find((k) => k.id === id);
      if (!q || q.broken) continue;
      q.broken = true;
      if (c) fell(c, dx, dz);
      try {
        q.break?.(dx, dz, p);
      } catch (e) {
        console.warn('memory', id, e.message);
      }
      R.loose.free(id);
      broken.push([id, dx, dz, p]);
    }
    for (let i = 0; i < 40; i++) for (const f of R.anim) f(0.1, 1);
    R.loose.restore(mem.loose);
    R.G = real;
    R.quiet = false;
    for (const d of mem.remains || []) {
      const m = G.actors?.createRemains?.(d);
      if (m) {
        m.userData.own = false;
        m.userData.gone = () => m.userData.dispose?.();
        R.add(m, { delay: 0.25, h: 1.5 });
      }
    }
  }
  G.view.scene.add(group);

  // a room may have twenty flames; five real lights go to those that matter for where the camera looks, and change over softly
  const slots = Array.from({ length: 5 }, () => ({ f: null, w: 0 })),
    lit = [];
  const lights = (dt) => {
    const c = G.cam?.cur,
      fx = c && G.view.modeT > 0.5 ? clamp(c.tx - X, -12, 12) : 0,
      fz = c && G.view.modeT > 0.5 ? clamp(c.tz - Z, -12, 12) : 0;
    lit.length = 0;
    for (const L of [R.fires, G.actors?.fires || NONE])
      for (const f of L)
        if (f.li && !f.out && f.h?.k > 0.01) {
          const d2 = (f.x - fx) ** 2 + (f.z - fz) ** 2;
          f.score = ((f.k * f.h.k) / (1 + d2 / 70)) * (f.slot ? 1.35 : 1);
          lit.push(f);
        }
    lit.sort((a, b) => b.score - a.score);
    lit.length = Math.min(5, lit.length);
    for (const s of slots) {
      if (s.f && !lit.includes(s.f)) {
        s.w -= dt * 2.5;
        if (s.w <= 0 || s.f.out) {
          s.f.slot = null;
          s.f = null;
          s.w = 0;
        }
      } else if (s.f) s.w = Math.min(1, s.w + dt * 2.5);
    }
    for (const f of lit)
      if (!f.slot) {
        const s = slots.find((q) => !q.f);
        if (s) {
          s.f = f;
          f.slot = s;
          s.w = R.settled ? 0 : 1;
        }
      }
    R.settled = true;
    world.setFires(
      slots.map((s) =>
        s.f
          ? {
              x: X + s.f.x + (s.f.off?.[0] || 0),
              y: s.f.y + (s.f.lamp ? 0 : 0.7) + (s.f.off?.[1] || 0),
              z: Z + s.f.z + (s.f.off?.[2] || 0),
              k: s.f.k * s.f.h.k * s.w * (s.f.lamp ? 1 : world.mood.fireK) * (s.f.calm ? 1 : (world.fireNow ?? 1)),
              r: s.f.r,
              col: s.f.col,
              halo: s.f.halo,
            }
          : null,
      ),
    );
  };

  // walls and furniture rise a hand too high and drop at the moment you arrive: the whole room lands
  const LIFT = 0.42,
    place = (g) => {
      for (const c of group.children) {
        const r = c.userData.rise;
        if (!r) continue;
        const t = clamp((g * 1.45 - r.delay * 0.45 - 0.06) / 0.94),
          e = ease.out3(t);
        c.visible = t > 0;
        c.position.y =
          r.y -
          (1 - e) * (r.h + 0.4) +
          R.lift * t -
          (R.sunk ? R.sunk(c.position.x, c.position.z, c.userData.wallSide) * (r.h + 0.4 + Math.max(0, r.y)) : 0);
      }
      R.replace?.(g);
    };
  // on the way out the lens may go through a wall (one flight in thirty): that wall, and whatever hangs on it, is under the floor before it gets there. Otherwise one looks at its black back
  const cut = { n: 0, e: 0, w: 0 },
    sunk = (x, z, side) => (side ? cut[side] || 0 : Math.max(z < -11 ? cut.n : 0, x > 11 ? cut.e : 0, x < -11 ? cut.w : 0));
  const leaving = (dt) => {
    const c = G.view.camera.position,
      x = c.x - X,
      z = c.z - Z;
    let was = false;
    for (const [k, d] of [
      ['n', -z],
      ['e', x],
      ['w', -x],
    ])
      if (d > 8 && c.y < 11 && cut[k] < 1) {
        cut[k] = Math.min(1, cut[k] + dt * 5);
        was = true;
      }
    if (was) {
      R.sunk = sunk;
      place(R.g);
      R.loose.grow(R.g, sunk);
    }
  };
  const thud = () => {
    const fx = G.fx;
    if (!fx?.dust) return;
    for (let i = 0; i < 44; i++) {
      const s = i % 4,
        u = -12 + 24 * Math.random(),
        d = 11.9;
      const [x, z, dx, dz] = s === 0 ? [u, -d, 0, 1] : s === 1 ? [-d, u, 1, 0] : s === 2 ? [d, u, -1, 0] : [u, d + 0.6, 0, -1];
      fx.dust(X + x, 0.15, Z + z, { n: 1, r: 1.5, dx: dx * 0.9, dz: dz * 0.9, a: 0.26, life: 1.4 });
    }
    for (const c of R.colliders.slice(0, 14)) fx.dustRing(X + c.x, Z + c.z, (c.r || 1) * 1.1, { n: 5, a: 0.24 });
    R.loose.blast(0, 0, 17, 0.28);
  };

  const api = {
    get names() {
      return R.names;
    },
    get T() {
      return R.T || 0;
    },
    group,
    colliders: R.colliders.filter((c) => !c.gone),
    steps: R.steps || [] /* flat things one stands on: {x, z, r, h} */,
    half: R.half,
    spots: R.spots,
    style: style.id,
    name: style.name,
    R,
    grow(g) {
      if (g === R.g) return;
      const up = g > R.g;
      if (up && g >= 1 && R.g > 0.3) R.slam = 0.075;
      else if (!R.slam || R.slam <= 0 || !up) {
        R.lift = up && g < 1 ? LIFT * clamp((g - 0.45) / 0.4) : 0;
        R.slam = 0;
      }
      R.g = g;
      fu.uGrow.value = g;
      place(g);
      if (sky) sky.grow = clamp(g * 1.6 - 0.6);
      R.loose.grow(g, R.sunk);
      for (const f of R.fires) f.h.k = f.out ? 0 : clamp((g - f.delay) * 4);
      if (!up) {
        const k = clamp((g - 0.6) * 3);
        world.flames.dim(X, Z, k);
        G.fx?.D?.dim?.(X, Z, k);
      }
      if (mem && G.fx) {
        if (g > 0.4 && !marks) marks = G.fx.D?.restore?.(mem.marks || [], X, Z) || [];
        if (marks) for (const m of marks) G.fx.D.move(m[0], m[1], m[2], m[3] * clamp((g - 0.45) / 0.45));
        if (up && g > 0.8 && !laid) {
          laid = true;
          G.fx.B?.restore?.(mem.chips || {}, X, Z);
        }
      }
    },
    /** ents: who is in the room (metres from its middle): what they run into flies */
    touch(ents, dt) {
      R.ents = ents;
      if (R.g > 0.98) R.loose.touch(ents, dt);
      let n = 0;
      for (const e of ents) {
        if (n > 5) break;
        if (e.out || e.dead) continue;
        bodies.value[n++].set(
          X + (e.rx ?? e.x),
          Z + (e.rz ?? e.z),
          Math.min(1.7, 0.36 + e.r * 0.5) * clamp(1 - (e.ry || 0) / 7),
          Math.max(0, e.ry || 0),
        );
      }
      if (n < 6) bodies.value[n].z = 0;
    },
    /** somebody was thrown against the outer wall: shelves lose books, curtains wave */
    wall(x, z, p = 2) {
      for (const f of R.onWall) f(x, z, p);
      R.loose.blast(x, z, 2.2, 0.3 + p * 0.12);
    },
    /** a blow or a landing at x z: everything loose within r jumps */
    blast(x, z, r, p, dx, dz) {
      R.loose.blast(x, z, r, p, dx, dz);
    },
    update(dt) {
      R.loose.update(dt);
      if (R.g > 0.15) lights(dt);
      if (R.leave && R.g > 0.02) leaving(dt);
      if (R.slam > 0) {
        R.slam -= dt;
        const k = clamp(R.slam / 0.075);
        R.lift = LIFT * k * (2 - k);
        place(R.g);
        if (R.slam <= 0) {
          R.lift = 0;
          place(R.g);
          thud();
        }
      }
      for (const a of R.anim) a(dt, R.g);
    },
    /** something hit a prop: it shivers. returns the prop */
    hit(id, dx = 0, dz = 0, power = 1) {
      const p = R.props.get(id);
      p?.hit?.(dx, dz, power);
      return p;
    },
    break(id, dx = 0, dz = 0, power = 1) {
      const p = R.props.get(id);
      if (!p || p.broken) return;
      p.broken = true;
      broken.push([id, r2(dx), r2(dz), r2(power)]);
      const c = R.colliders.find((q) => q.id === id);
      if (c) fell(c, dx, dz);
      p.break?.(dx, dz, power);
      if (c) {
        R.loose.release(id, c.x, c.z, dx, dz, power);
        R.loose.blast(c.x, c.z, 2.4, 0.9 + power * 0.25, dx, dz);
      }
    },
    /** everything one has to know to find this room as it is now: plain numbers, 2-6 kB. Before the fight is disposed (that sweeps the floor). more.remains: what is left of the dead, [G.actors remains] */
    memory(more = {}) {
      return {
        v: 1,
        style: style.id,
        seed,
        broken,
        loose: R.loose.dump(),
        marks: G.fx?.D?.dump?.(X, Z) || [],
        chips: G.fx?.B?.dump?.(X, Z) || {},
        remains: [...(mem?.remains || []), ...(more.remains || [])].slice(-4),
      };
    },
    event(e) {
      if (e.t === 'propHit') this.hit(e.id, e.dx, e.dz, e.power);
      else if (e.t === 'propBreak') this.break(e.id, e.dx, e.dz, e.power);
    },
    dispose() {
      bodies.value[0].z = 0;
      off?.();
      off2?.();
      off3?.();
      for (const f of R.bye) f?.();
      if (sky) sky.set(null);
      for (const f of R.fires) f.h.remove();
      R.loose.dispose();
      world.setFires([]);
      group.removeFromParent();
      group.traverse((m) => {
        m.userData.gone?.();
        if (m.isInstancedMesh) m.dispose();
        if (m.userData.own) m.geometry?.dispose();
        if (m.userData.ownMat) {
          m.material.map?.dispose();
          m.material.emissiveMap?.dispose();
          m.material.dispose();
        }
      });
      fm.userData.free();
    },
  };
  const off = G.bus?.on?.('fight', (e) => {
    if (e.t === 'wallHit' && !e.col) api.wall(e.x, e.z, e.power);
  });
  const off2 = G.bus?.on?.('pushout:start', () => {
    R.leave = true;
  });
  const off3 = G.bus?.on?.('state', (e) => {
    if (e.to === 'gameover') R.leave = true;
  }); // a defeat flies out as well
  api.grow(0.0001);
  api.grow(0);
  return api;
}
