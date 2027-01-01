// The world: textures, materials, light, the board on its table, the rooms.
import { sight } from './sight.js';
import * as THREE from 'three';
import { createBaker } from '../render/textures.js';
import { createSurfaceFactory, createMaterials } from '../render/materials.js';
import { createEnvs } from '../render/env.js';
import { U } from '../render/patch.js';
import { setWindow, toPane } from '../render/windows.js';
import { createFlames } from '../fx/flames.js';
import { createPhotos } from '../fx/photo.js';
import { createBoard, loadHand } from './board.js';
import { MOODS } from './moods.js';
import { warmUp, makeCase } from './warm.js';
import { createTruce } from './truce.js';

const FIRES = 5,
  FLASHES = 3; // the number of lights never changes: it is compiled into every shader

export async function createWorld(G) {
  const { view } = G,
    { scene, look, key, halo } = view;
  const baker = createBaker(view.renderer, view.quality === 'low' ? 512 : 1024);
  G.tick?.('baked');
  const surface = createSurfaceFactory(G, baker);
  G.mat = createMaterials(G, surface);
  G.surface = surface;
  G.baker = baker;
  const envs = createEnvs(view.renderer);
  G.tick?.('envs');
  const flames = createFlames(G);
  G.flames = flames;
  G.photo = createPhotos(G);

  // ---- light rig
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.5);
  scene.add(hemi);
  const fires = Array.from({ length: FIRES }, () => {
    const l = new THREE.PointLight(0xff8a3a, 0, 30, 2);
    scene.add(l);
    return { l, x: 0, y: 3, z: 0, k: 0, r: 16, col: new THREE.Color(1, 0.5, 0.2), seed: Math.random() * 99, halo: 1, room: null };
  });
  const flashes = Array.from({ length: FLASHES }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 24, 2);
    scene.add(l);
    return { l, t: 9, dur: 0.2, k: 0 };
  });
  let fi = 0;

  // ---- moods
  const num = (o) => {
    const r = {};
    for (const k in o) {
      const v = o[k];
      r[k] = Array.isArray(v)
        ? [...v]
        : typeof v === 'number' && /Col|sky|ground|Sun$|Amb$|^fire$|^table$/.test(k)
          ? new THREE.Color(v).toArray()
          : v;
    }
    return r;
  };
  const flat = {};
  for (const m in MOODS) flat[m] = { board: num(MOODS[m].board), room: num({ fogHeight: 6, candleK: 0, ...MOODS[m].room }) };
  for (const m in flat)
    for (const w of ['board', 'room']) {
      const o = flat[m][w];
      o.fogHeight ??= 6;
      o.candleK ??= 1;
      o.fire ??= [1, 0.5, 0.2];
      o.fireK ??= 1;
      o.win ??= null;
      o.table ??= [0.332, 0.181, 0.093];
      o.inlay ??= 0;
      o.wallAmb ??= [0.06, 0.042, 0.03];
      o.winCol ??= [0.02, 0.04, 0.1];
      o.lampK ??= 0.4;
      o.ours ??= 0;
    }
  let truce = null;
  const mix = (a, b, t) => {
    const r = {};
    for (const k in a) {
      const x = a[k],
        y = b[k];
      r[k] = Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * t) : typeof x === 'number' ? x + (y - x) * t : t < 0.5 ? x : y;
    }
    return r;
  };
  let from = flat.title,
    to = flat.title,
    mt = 1,
    mdur = 1,
    cur = flat.title.board,
    name = 'title';
  const B = { t: 9, k: 0, soft: false, dir: [0, 1, 0] },
    BOLT = new THREE.Color(0.72, 0.84, 1.0); // lightning: for a moment there is another sun
  const hangs = new Set(),
    s01 = (x) => {
      x = Math.min(1, Math.max(0, x));
      return x * x * (3 - 2 * x);
    };
  // a column whose shaft is cut open (patch.js, the round window): its head would hang in the air, so it goes as well. h.y: where the head begins
  const shaft = (h, wx, wz, c, wide) => {
    const dx = c.x - wx,
      dz = c.z - wz,
      L = dx * dx + dz * dz || 1,
      u = ((h.x - wx) * dx + (h.z - wz) * dz) / L;
    if (u <= 0 || u >= 1) return 0;
    return (
      (1 - s01((Math.hypot(wx + dx * u - h.x, wz + dz * u - h.z) - 0.5 * wide) / 0.9)) *
      s01((u * Math.sqrt(L) - 0.6) / 0.8) *
      (1 - s01((1.15 + (c.y - 1.15) * u - h.y) / 1.2))
    );
  };
  function ghosts(dt) {
    const S = U.gStage.value,
      H = U.gHang.value,
      c = view.camera.position,
      fight = U.gStageK.value.x > 0.5;
    let a = null,
      b = null;
    for (const h of hangs) {
      let k = 0;
      if (fight && h.on())
        for (let i = 0; i < 2; i++) {
          const wx = i ? S.z : S.x,
            wz = i ? S.w : S.y;
          if (h.shaft) {
            k = Math.max(k, shaft(h, wx, wz, c, i ? 1 + U.gStageK.value.w : 1));
            continue;
          }
          const u = (h.y - 1.15) / Math.max(1, c.y - 1.15);
          k = Math.max(k, 1 - s01((Math.hypot(wx + (c.x - wx) * u - h.x, wz + (c.z - wz) * u - h.z) - h.r * 0.75) / 1.9));
        }
      h.k += (k - h.k) * Math.min(1, dt * (k > h.k ? 8 : 12));
      if (h.k < 0.02) continue;
      if (!a || h.k > a.k) {
        b = a;
        a = h;
      } else if (!b || h.k > b.k) b = h;
    }
    [a, b].forEach((h, i) => (h ? H[i].set(h.x, h.z, h.r + 0.6, h.k) : H[i].set(0, 0, 0, 0)));
  }
  // rooms on dark squares: the floor swallows a third of the light, so there is more of it (sun and sky; the fires stay as they are and win)
  const stronger = (o) => {
    if (o.sunK !== undefined) o.sunK *= api.boost;
    if (o.fillK !== undefined) o.fillK *= api.boost;
    return o;
  };
  const EVENING = {
    wallAmb: [0.8, 0.42, 0.25],
    winCol: [2.6, 1.02, 0.34],
    fogCol: [0.44, 0.262, 0.15],
    fogSun: [0.66, 0.34, 0.12],
    dusk: [0.09, 0.052, 0.088],
  }; // gold over the edge of the table, dusk above
  const AIR = ['fogD', 'fogH', 'fogHeight', 'fogStart', 'fogCol', 'fogSun', 'vol', 'volD', 'volH', 'volAmb', 'volSun'];
  let lookFrom = null,
    lt = 1,
    ldur = 1; // the light of a room may change while you are in it
  // ...and somebody holds a lamp for him, on our side and a little to the left: where the candle and the sun stand behind him he would be a black shape in his finest moment
  const lamp = (dt, t) => {
    const S = star,
      c = view.camera.position,
      f = fires[1];
    S.l = Math.min(1, Math.max(0, S.l + dt * (S.off ? -1.4 : 0.9)));
    let dx = c.x - S.x,
      dz = c.z - S.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    f.x = S.x + (dx * 0.8 + dz * 0.6) * 44;
    f.z = S.z + (dz * 0.8 - dx * 0.6) * 44;
    f.y = 42;
    f.r = 170;
    f.halo = 0;
    f.k = (api.lampK ?? { 1: 9000, 2: 8000, 3: 3000 }[name] ?? 4000) * s01(S.l) * t;
    f.col.setRGB(1, 0.8, 0.56);
  };
  // whoever the picture is about stands in the light: the window of the board moves by the few metres that put its nearest pane on him
  let star = null;
  const starred = (win, dt) => {
    const S = star;
    if (!S) return null;
    S.t = Math.min(1, S.t + dt / S.dur);
    const q = s01(S.t),
      k = S.off ? 1 - q : q;
    if (S.off && S.t >= 1 && (S.l <= 0 || rooms.size)) star = null;
    return win === S.win ? [S.m[0], S.m[1], k] : null;
  };
  function applyMood(dt) {
    if (mt < 1) mt = Math.min(1, mt + dt / mdur);
    const e = mt * mt * (3 - 2 * mt),
      t = view.modeT,
      s = t * t * (3 - 2 * t);
    const b = mt < 1 ? mix(from.board, to.board, e) : to.board,
      r = mt < 1 ? mix(from.room, to.room, e) : to.room;
    if (lt < 1 && api.roomLook) lt = Math.min(1, lt + dt / ldur);
    const le = lt * lt * (3 - 2 * lt);
    const rr = !api.roomLook ? r : lt < 1 ? mix({ ...r, ...lookFrom }, { ...r, ...api.roomLook }, le) : { ...r, ...api.roomLook },
      m = s <= 0 ? b : s >= 1 ? { ...rr } : mix(b, rr, s);
    cur = m;
    // the air of a room is thick: 24 metres of it are a mood, 300 metres of it are milk. On the way in and out it comes with the nearness of the camera, not with the clock
    if (s > 0) {
      let R = null;
      for (const r of rooms) R = r.R;
      const c = view.camera.position,
        q = !R ? s : Math.min(s, 1 - s01((Math.hypot(c.x - R.X, c.y, c.z - R.Z) - 26) / 58));
      if (q < s - 0.002) {
        const a = mix(b, rr, q);
        for (const k of AIR) m[k] = a[k];
      }
    }
    view.setSun(...m.sun);
    setWindow(
      m.win,
      view.sunDir,
      (mt < 1 && from.board.win !== to.board.win ? Math.abs(2 * e - 1) : 1) * Math.abs(2 * s - 1) * (lt < 1 ? Math.abs(2 * le - 1) : 1),
      starred(m.win, dt),
    );
    key.color.fromArray(m.sunCol);
    key.intensity = m.sunK;
    hemi.color.fromArray(m.sky);
    hemi.groundColor.fromArray(m.ground);
    hemi.intensity = m.fillK;
    scene.environment = envs[m.env];
    scene.environmentIntensity = m.envK;
    if (board) {
      board.tableMat.userData.u.uTint.value.setRGB(...b.table);
      board.frameMat.userData.u.uInlay.value = b.inlay;
      if (board.study) {
        const q = api.open * s;
        lampsOut = Math.max(0, Math.min(1, lampsOut + (rooms.size ? dt / 0.35 : -dt / 1.2)));
        if (q > 0.002) {
          const o = { ...b };
          for (const k of ['wallAmb', 'winCol']) o[k] = b[k].map((v, i) => v + (EVENING[k][i] - v) * q);
          for (const k of ['fogCol', 'fogSun']) m[k] = m[k].map((v, i) => v + (EVENING[k][i] - v) * q);
          board.study.set(o, s, EVENING.dusk, q, lampsOut);
        } else board.study.set(b, s, null, 0, lampsOut);
      } /* the walls of the last hall are down: it has become evening out there */
    }
    if (truce?.k) {
      key.intensity *= truce.sun;
      hemi.intensity *= truce.sky;
    }
    let bk = 0;
    if (B.t < 0.9) {
      B.t += dt;
      const q = B.t;
      bk =
        B.k *
        (B.soft
          ? 0.3 * Math.sin(Math.min(1, q / 0.5) * Math.PI)
          : Math.max(Math.exp(-q / 0.035), q > 0.11 ? 0.75 * Math.exp(-(q - 0.11) / 0.085) : 0));
      if (bk * 24 > m.sunK * 0.8) view.setSun(...B.dir);
      if (bk > 0.01) {
        key.color.lerp(BOLT, Math.min(1, (bk * 24) / (m.sunK + 0.01)));
        key.intensity += 24 * bk;
        hemi.intensity += 0.9 * bk;
      }
    }
    const U = view.U;
    U.gFogCol.value.fromArray(m.fogCol);
    U.gFogSun.value.fromArray(m.fogSun);
    U.gFogP.value.set(m.fogD, m.fogH, m.fogHeight, m.fogStart);
    look.exposure = m.exposure * api.exposure;
    look.bloom = m.bloom;
    look.contrast = m.contrast;
    look.saturation = m.sat;
    look.lift.fromArray(m.lift);
    look.gain.fromArray(m.gain);
    look.shadows.fromArray(m.shadows);
    look.highs.fromArray(m.highs);
    if (truce?.k) {
      look.saturation *= 1 - 0.1 * truce.k;
    }
    look.vignette = m.vig + (truce?.k ? 0.22 * truce.k : 0);
    look.sunSoft = m.soft;
    look.volume = m.vol;
    look.volDensity = m.volD;
    look.volFalloff = m.volH;
    look.volAmbient.fromArray(m.volAmb).multiplyScalar(1 + 2 * bk);
    look.volSun.fromArray(m.volSun).multiplyScalar(1 + 2.5 * bk);
  }

  let time = 0;
  const n1 = (t) => Math.sin(t) * 0.5 + Math.sin(t * 2.31 + 1.3) * 0.3 + Math.sin(t * 5.17 + 0.7) * 0.2;
  function lights(dt) {
    time += dt;
    halo.n = 0;
    for (const f of fires) {
      const fl = 1 + 0.1 * n1(time * 7 + f.seed) + 0.07 * n1(time * 17 + f.seed * 3);
      f.l.position.set(f.x + 0.06 * n1(time * 9 + f.seed), f.y, f.z);
      f.l.color.copy(f.col);
      f.l.intensity = f.k * fl;
      f.l.distance = f.r;
      if (f.k > 0 && f.halo > 0 && halo.n < 8) {
        const i = halo.n++;
        halo.pos[i].set(f.x, f.y, f.z, f.r * 0.012 + 0.12);
        const h = f.k * fl * f.halo * 0.00062;
        halo.col[i].set(f.col.r * h, f.col.g * h, f.col.b * h);
      }
    }
    for (const f of flashes) {
      f.t += dt;
      const a = f.t / f.dur;
      f.l.intensity = a < 1 ? f.k * (1 - a) * (1 - a) : 0;
    }
  }

  let board = null,
    warmed = null,
    caseP = null,
    hallK = 0,
    airK = 0,
    lampsOut = 0;
  const rooms = new Set();
  let mkRoom = null;
  truce = createTruce(G, rooms);
  const api = {
    envs,
    surface,
    baker,
    fires,
    flames,
    exposure: 1,
    board: null,
    /** the opening view: paint only what it uses. Call it when everything it shows exists */
    prepare() {
      const S = G.pieces?.set;
      S?.worn?.fit?.(G.pieces.hero?.kind || 'p'); // the scarf: made now, so that its program is linked with all the others
      // the demo begins in the box: the first picture is its dark inside, and not the table (which would take the graphics card a second and a half)
      if (G.query?.has?.('demo') && !G.query.has('nowarm'))
        api.staged = import('../run/box.js').then((m) => m.firstBox(G).ready).catch((e) => console.warn('first box:', e.message));
      return Promise.all([Promise.resolve(api.staged).then(() => baker.need()), envs.ready()]).then(() => {
        if (G.firstBox) api.setMood(3, 0);
      });
    },
    staged: null,
    get mood() {
      return cur;
    },
    get moodName() {
      return name;
    },
    /** how high the fires burn: less while the king waits for your answer (truce.js) */
    get fireNow() {
      return truce.fire;
    },
    createBoard() {
      board = createBoard(G, surface);
      api.board = board;
      api.clock = board.clock;
      api.sheet = board.sheet;
      api.candle = board.candle;
      const c = board.candle,
        p = c.group.position;
      c.setHeight(30);
      c.flame = flames.add(p.x, p.y + c.tip, p.z, 15, false, 1);
      return board.group;
    },
    /** the sealed move: 1 = it is brought and opened (1.5 s), 0 = taken away. envelopeView: a camera that looks at it (orbit numbers) */
    envelope(k, a, b) {
      if (!board) return;
      board.later();
      if (a !== undefined) board.envelope.write(a, b);
      board.envelope.set(k);
    },
    get envelopeView() {
      board.later();
      const p = board.envelope.at;
      return { tx: p.x, ty: p.y + 2, tz: p.z - 20, yaw: 0.1, pitch: 0.98, dist: 250, fov: 32 };
    },
    /** name: 'title' | 1 | 2 | 3; seconds: how long the light takes to change */
    setMood(n, seconds = 1) {
      if (!flat[n]) return;
      const cb = mt < 1 ? { board: mix(from.board, to.board, mt), room: mix(from.room, to.room, mt) } : to;
      from = cb;
      to = flat[n];
      name = n;
      mdur = Math.max(seconds, 0.001);
      mt = seconds <= 0 ? 1 : 0;
      board?.candle.setHeight({ title: 30, 1: 9, 2: 34, 3: 58, won: 5 }[n]);
      if (board) board.floorMat.userData.u.uAge.value = { title: 0, 1: 1, 2: 0.6, 3: 0, won: 0 }[n];
      if (seconds <= 0) applyMood(0);
    },
    /** the light finds somebody on the board: at the end of a king (at once, while we are still in his hall), when a pawn is crowned (it wanders to her). still: only the lamp, the window stays. null = back to where it was (when the game goes on) */
    star(x, z, seconds = 0, { still = false } = {}) {
      if (x == null) {
        if (star && !star.off) Object.assign(star, { off: true, t: 1 - star.t, dur: Math.max(0.001, seconds) });
        return;
      }
      const b = to.board,
        m = !still && b.win && toPane(b.win, b.sun, [x, 12, z]);
      star = { win: b.win, m: m || [0, 0], t: seconds > 0 ? 0 : 1, dur: Math.max(0.001, seconds), off: false, x, z, l: 0 };
    },
    /** a place may have its own light: numbers like in moods.js, only those that differ. null = the light of the level */
    setRoomLook(o, boost = 1) {
      api.boost = boost;
      api.roomLook = o ? stronger({ sunK: to.room.sunK, fillK: to.room.fillK, ...num(o) }) : null;
      lt = 1;
      api.open = 0;
    },
    roomLook: null,
    boost: 1,
    /** the light of the place turns into another one: only the numbers that change. open 0..1: how much of the board outside lies in the light (its walls are gone) */
    changeLook(o, seconds = 2) {
      const now = api.roomLook || {};
      lookFrom = lt < 1 ? mix({ ...cur, ...lookFrom }, { ...cur, ...now }, lt) : { ...now };
      api.roomLook = { ...now, ...stronger(num(o)) };
      lt = 0;
      ldur = Math.max(0.01, seconds);
    },
    open: 0,
    /** the walls of the hall at x, z lie in the dust of their own: k 0..1 (unfold.js). It is blown away when the hall has gone */
    fallout(x, z, k) {
      board?.floorMat.userData.u.uDust.value.set(x, z, k, 0);
    },
    /** lightning, k 0..1; dir: where it stands, seen from the middle of the room. Whoever has turned bright flashes off gets a soft, slow one */
    bolt(k = 1, dir = [0.4, 1, -0.5]) {
      const l = Math.hypot(...dir) || 1;
      B.t = 0;
      B.k = k;
      B.soft = !((G.settings?.get?.('flashes') ?? 1) > 0);
      B.dir = dir.map((v) => v / l);
      if (B.dir[1] < 0.45) B.dir[1] = 0.45;
    },
    /** a short light out of the fixed pool */
    flash(x, y, z, col = 0xffffff, power = 60, dur = 0.18, dist = 22) {
      const f = flashes[fi++ % FLASHES];
      f.l.position.set(x, y, z);
      f.l.color.set(col);
      f.k = power * ((G.settings?.get?.('flashes') ?? 1) > 0 ? 1 : 0.35);
      f.dur = dur;
      f.t = 0;
      f.l.distance = dist;
      return f;
    },
    /** up to 5 fires that really light the scene: [{x,y,z,k,r}] world metres */
    setFires(list) {
      fires.forEach((f, i) => {
        const s = list[i];
        if (!s) {
          f.k = 0;
          return;
        }
        f.x = s.x;
        f.y = s.y;
        f.z = s.z;
        f.k = s.k ?? 60;
        f.r = s.r ?? 16;
        f.halo = s.halo ?? 1;
        if (s.col) f.col.set(s.col);
        else f.col.fromArray(cur.fire);
      });
    },
    /** everything a room, a fighter or an effect needs is made while the title is on the screen, in small bites: see warm.js */
    warm() {
      return (warmed ||= warmUp(G, api, { scene, view, baker, envs }).catch((e) => {
        console.warn('warm:', e.message);
        api.warm.p = 1;
      }));
    },
    /** ...but first of all the box (run/box.js), because the first game begins with its lid: whoever starts at once looks into it, and the rest is made meanwhile. api.warm.box says that it is ready: its stones, the light in it, its programs */
    theCase() {
      return (caseP ||= makeCase(G, { scene, view, baker, light: () => envs[flat[3].board.env] })
        .catch((e) => console.warn('case:', e.message))
        .then(() => {
          api.warm.box = true;
        }));
    },
    /** what hangs up there: {x, z, r, y (its middle), on()}, or a column with a head: {..., shaft: true, y (where the head begins)}. When it gets between us and somebody who fights it becomes a ghost, as a whole. Returns a function that forgets it */
    hang(o) {
      o.k = 0;
      hangs.add(o);
      return () => hangs.delete(o);
    },
    createRoom(o) {
      const r = mkRoom(G, api, o);
      rooms.add(r);
      const d = r.dispose;
      r.dispose = () => {
        rooms.delete(r);
        d.call(r);
        if (!rooms.size) {
          api.roomLook = null;
          api.open = 0;
        }
      };
      return r;
    },
    update(dt, rdt = dt) {
      applyMood(rdt);
      if (board) {
        board.clock.update(rdt);
        board.scars.update(rdt);
        board.goal.update(rdt);
        board.calls.update(rdt);
        board.envelope?.update(rdt);
        const p = board.candle.group.position,
          t = 1 - view.modeT;
        {
          const q = Math.max(0, view.modeT * 1.6 - 0.6);
          let hall = false,
            rm = null;
          for (const r of rooms) {
            hall ||= !!r.R?.boss;
            rm = r.R || rm;
          }
          airK = Math.max(
            0,
            Math.min(
              1,
              airK + (rm && view.modeT >= 1 ? rdt / 2 : -rdt / 2.4) /* it comes back when the air is that of the board again, not before */,
            ),
          );
          if (rm) look.volRoom.set(rm.X, rm.Z, 13.5, 1);
          look.volRoom.w = 1 - 0.75 * airK * airK * (3 - 2 * airK) * (1 - api.open);
          hallK = Math.max(0, Math.min(1, hallK + (hall && view.modeT >= 1 ? rdt / 2 : -rdt / 0.7)));
          board.far(1 + (({ 1: 0.26, 2: 0.42, 3: 0.72 }[name] ?? 0.4) - 1) * q * q * (3 - 2 * q) * (1 - api.open), hallK);
        }
        {
          const d = board.floorMat.userData.u.uDust.value;
          if (d.z > 0 && !rooms.size) d.z = Math.max(0, d.z - rdt / 1.6);
        }
        if (t > 0.35) {
          fires[0].x = p.x;
          fires[0].y = p.y + board.candle.tip + 5;
          fires[0].z = p.z;
          fires[0].k = 26000 * cur.candleK * t;
          fires[0].r = 420;
          fires[0].halo = 0.36;
          fires[0].col.setRGB(1, 0.56, 0.22);
          board.candle.flame.k = cur.candleK > 0.02 ? 1 : 0;
          for (let i = 1; i < FIRES; i++) if (!rooms.size) fires[i].k = 0;
          if (star && !rooms.size) lamp(rdt, t);
        }
      }
      for (const r of rooms) r.update(dt);
      truce.update(rdt);
      lights(rdt);
      flames.update(truce.fire);
      G.photo.update();
      ghosts(rdt);
    },
    dispose() {},
  };
  try {
    ({ createRoom: mkRoom } = await import('./rooms.js'));
  } catch (e) {
    console.warn('rooms:', e.message);
    window.first?.again?.(); // (without rooms there is no fight: index.html)
  }
  /** the statues that stand in rooms: await this before the first room if there was no board before it */
  api.ready = () => import('./blocks.js').then((b) => b.loadStatues());
  api.warm.p = G.query?.has?.('nowarm') ? 1 : 0;
  api.warm.box = !!api.warm.p;
  view.before?.push(sight(G));
  applyMood(0);
  if (!api.warm.p) G.bus?.on?.('first-frame', () => setTimeout(() => api.theCase()));
  G.bus?.on?.('fight:won', (e) => {
    if (e.boss) api.star(((e.sq & 7) - 3.5) * 30, (3.5 - (e.sq >> 3)) * 30);
  });
  G.bus?.on?.('piece:crown', (e) => api.star(e.x, e.z, 1.7));
  G.bus?.on?.('state', (e) => {
    if (/^(board|enemy|rewind|intro|box|menu|title|pushin)$/.test(e.to)) api.star(null, 1.8);
  });
  G.bus?.on?.('loaded', () =>
    setTimeout(async () => {
      while (G.flow?.busyLid) await new Promise((r) => setTimeout(r, 50));
      /* (not while the lid of the box moves) */ if (board) {
        board.later();
        loadHand(board);
      }
      api.ready();
      api.warm();
    }, 400),
  );
  return api;
}
