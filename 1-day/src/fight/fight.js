// createFight(G, opts): what the rest of the game sees of a fight. Contract: notes/FIGHT-API.md
import * as THREE from 'three';
import { Sim } from './sim/sim.js';
import { Auto } from './sim/auto.js';
import { FightCam } from './camera.js';
import { FightView } from './view.js';
import { Blind } from './blind.js';
import { Lesson } from './lesson.js';

const low = (k) => (k ? String(k).toLowerCase() : k);
const sq = (s) => (typeof s === 'string' ? s.charCodeAt(0) - 97 + ((s.charCodeAt(1) - 49) << 3) : s);
const sup = (s) => ({
  ours: (s?.w || s?.ours || []).map((p) => ({ kind: low(p.kind), from: sq(p.square ?? p.from), ...(p.asked ? { asked: true } : {}) })),
  theirs: (s?.b || s?.theirs || []).map((p) => ({ kind: low(p.kind), from: sq(p.square ?? p.from) })),
});

export function createFight(G, o) {
  const here = sq(o.square ?? o.sq ?? 27),
    from = o.from !== undefined && o.from !== null ? sq(o.from) : null,
    mode = o.mode || {};
  const dir = from === null || from === here ? null : { x: (from & 7) - (here & 7), z: (here >> 3) - (from >> 3) };
  const sim = new Sim({
    seed: o.seed ?? 1,
    level: o.level ?? 1,
    sq: here,
    from: dir,
    initiative: o.attacker === 'b' || o.initiative === 'enemy' ? 'enemy' : 'hero',
    difficulty: G.settings?.get('difficulty'),
    novice: mode.auto || G.settings?.get('difficulty') === 'blitz' ? 0 : 1 - (G.settings?.get('fights') || 0) / 4,
    skill: o.skill ?? 0,
    first: o.first ?? (!mode.auto && !mode.practice && !(G.settings?.get('fights') > 0)),
    practice: mode.practice,
    gentle: !!G.run?.first,
    boss: low(o.boss) || null,
    flight: o.flight,
    blind: !!mode.blindfold,
    hero: {
      form: low(o.hero?.kind || o.hero?.form || 'p'),
      hp: o.hero?.hp,
      maxHp: o.hero?.maxHp,
      pawnHp: o.hero?.pawnHp,
      pawnMaxHp: o.hero?.pawnMaxHp,
      powers: o.hero?.powers,
      gauge: o.hero?.gauge,
      habit: o.hero?.habit,
      won: o.hero?.won,
    },
    enemy: {
      kind: low(o.enemy?.kind || 'p'),
      powers: o.enemy?.powers,
      nemesis: o.enemy?.nemesis,
      sacrifice: !!o.enemy?.sacrifice,
      came: o.enemy?.came,
      passed: o.enemy?.passed,
    },
    support: sup(o.support),
    opens: !!o.room?.R?.unfold,
    noDraw: !!mode.noDraw,
    favours: o.favours,
    favourAt: o.favourAt,
    colliders: o.room?.colliders || [],
    steps: o.room?.steps,
  });
  const cam = new FightCam(sim, o),
    view = new FightView(G, sim, o, cam),
    marks = [],
    blind = mode.blindfold ? new Blind(G, sim, o, cam) : null;
  let lesson = Lesson.wanted(G, mode) ? new Lesson(G, sim, o) : null,
    auto = mode.auto ? new Auto(sim, mode.skill ?? 0.9) : null;
  const inp = { mx: 0, mz: 0, ax: 0, az: 0, aim: false, light: false, heavy: false, dash: false, call: false, ult: false, listen: false };
  const ray = new THREE.Raycaster(),
    nd = new THREE.Vector2();
  // events for everybody else (ui, audio, blindfold) also go over the bus
  sim.on((e) => {
    if (e.t === 'mark') marks.push(e.glyph);
    if (e.t === 'propHit') o.room?.hit?.(e.id, e.dx, e.dz, e.power);
    if (e.t === 'propBreak') (o.room?.break || o.room?.hit)?.call(o.room, e.id, e.dx, e.dz, e.power);
    G.bus?.emit('fight', e);
  });

  // the cards lie to the right of him: he looks at the one you point at (S5: 'reward:look', x = 0..1 of the picture)
  let gaze = null;
  const offLook = G.bus?.on?.('reward:look', (v) => {
    gaze = v?.x ?? null;
  });
  const lookAt = () => {
    const h = sim.hero,
      c = cam.out,
      fx = c.tx - c.x,
      fz = c.tz - c.z,
      L = Math.hypot(fx, fz) || 1,
      s = (gaze - 0.24) * 8,
      b = 3.2;
    h.aimYaw = Math.atan2(-((-fz / L) * s - (fx / L) * b), -((fx / L) * s - (fz / L) * b));
  };

  let keyed = false,
    mx0 = 0,
    my0 = 0;
  const aimAt = (i) => {
    if (i.aiming) {
      inp.ax = i.ax;
      inp.az = i.az;
      inp.aim = true;
      return;
    }
    inp.aim = false;
    if (i.device === 'pad' || !i.mouse || !G.view?.camera) return;
    // whoever strikes with the keys has no hand on the mouse: then he turns to the enemy by himself, as with a controller, until the mouse really moves
    const K = G.input,
      m = i.mouse;
    if (K?.key && (K.key('KeyJ') || K.key('KeyK'))) {
      keyed = true;
      mx0 = m.x;
      my0 = m.y;
    } else if (keyed && (i.light || i.heavy || Math.hypot(m.x - mx0, m.y - my0) > 40)) keyed = false;
    if (keyed) return;
    // the mouse points at the floor (a little above it, so that you can aim at bodies)
    nd.set(i.mouse.nx, i.mouse.ny);
    ray.setFromCamera(nd, G.view.camera);
    const r = ray.ray,
      t = (0.9 - r.origin.y) / r.direction.y;
    if (!(t > 0 && t < 300)) return; // (a camera that looks level: there is no such place, and Infinity * 0 would be his yaw for the rest of the fight)
    const x = r.origin.x + r.direction.x * t - (o.origin?.x || 0),
      z = r.origin.z + r.direction.z * t - (o.origin?.z || 0);
    inp.ax = x - sim.hero.x;
    inp.az = z - sim.hero.z;
    inp.aim = Math.hypot(inp.ax, inp.az) > 0.3;
  };
  const ft = {
    sim,
    view,
    room: o.room,
    cam: cam.out,
    camera: cam,
    result: null,
    state: {
      get hero() {
        return sim.hero;
      },
      get enemy() {
        return sim.foe || sim.boss?.e || { x: 0, z: -6 };
      },
    },
    marks,
    start() {
      view.show(true);
      sim.start();
    },
    // dt = game time (slow motion, hitstop), rdt = real time
    update(dt, i, rdt = dt) {
      if (!dt && !rdt) return;
      if (lesson) {
        if (auto) {
          lesson.dispose();
          lesson = null;
        } else lesson.update(rdt);
      }
      let use = inp;
      if (auto) use = auto.update(Math.max(dt, 1e-4));
      else if (i) {
        aimAt(i);
        inp.mx = i.mx;
        inp.mz = i.mz;
        inp.light = i.light;
        inp.heavy = i.heavy;
        inp.dash = i.dash;
        inp.call = i.call;
        inp.ult = i.ult;
        inp.listen = !!i.listen;
      } else {
        inp.mx = inp.mz = 0;
        inp.aim = inp.light = inp.heavy = inp.dash = inp.call = inp.ult = inp.listen = false;
      }
      sim.assist = !!auto || G.settings?.get('aimAssist') !== false;
      sim.patient = !!auto;
      sim.update(sim.favour.holds ? rdt : dt, use);
      if (gaze !== null && sim.over?.win) lookAt();
      try {
        view.update(dt, rdt);
      } catch (err) {
        view.fault('update', err);
      }
      /* what the eye sees may fail, the fight goes on and ends */ cam.aspect = G.view?.camera?.aspect || 1.777;
      cam.update(dt, rdt);
      blind?.update(dt);
      if (sim.result && !ft.result) {
        const r = sim.result;
        if (!mode.auto) G.settings?.set('fights', (G.settings.get('fights') || 0) + 1);
        ft.result = {
          win: r.won,
          won: r.won,
          hp: r.hp,
          maxHp: r.maxHp,
          form: r.form,
          pawnHp: r.pawnHp,
          gauge: r.gauge,
          marks,
          stats: r.stats,
          by: r.by,
          kind: r.kind,
          promoted: r.promoted,
          ...(r.draw ? { draw: true } : {}),
          habit: r.habit,
          also: r.also,
          favour: r.favour === null ? null : String.fromCharCode(97 + (r.favour & 7)) + ((r.favour >> 3) + 1),
        };
      }
    },
    on: (fn) => sim.on(fn),
    setSupport: (s) => sim.setSupport(sup(s)),
    /** who would come: [{id, kind, square}], the nearest first */ setFavours: (list) => sim.favour.set(list),
    hideHero() {
      const a = view.of(sim.hero);
      if (a) {
        view.hidden = true;
        a.root.visible = false;
      }
    },
    /** after the choice: he becomes the one he has beaten. A promise; fast: () => true as soon as somebody presses something */
    become: (kind, fast) => view.become(kind, fast),
    harden: () => view.harden(),
    /** what lies on the floor when he is gone (S3's remains, for the room's memory) */
    remains: () =>
      [...view.actors.values(), ...view.husks]
        .filter((a) => a.dead && a.remains && a.role !== 'hero')
        .map((a) => a.remains())
        .filter(Boolean),
    autoplay(skill = 0.9) {
      auto = skill ? new Auto(sim, skill) : null;
    },
    dispose() {
      view.dispose();
      blind?.dispose();
      lesson?.dispose();
      offLook?.();
    },
  };
  return ft;
}
