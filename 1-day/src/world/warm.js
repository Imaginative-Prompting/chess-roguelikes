// Everything is made before it is needed: the pictures on the stones, the mirrored lights, the programs of the graphics card, the parts of the rooms.
// A program costs the graphics process 40 to 100 ms when it draws for the first time, and nothing at all is shown meanwhile, not even the mouse on a button. So
//  - there are few of them: the materials of all rooms are branches of a handful of programs (families in render/materials.js; who shares with whom: kit.js);
//  - they are linked side by side by the driver and then drawn once, far too small to be seen, one bite per picture, while the title stands;
//  - as soon as somebody does something, every bite is followed by three times as long nothing.
// api.warm.done says when it is over, api.warm.p (0..1) how far it is (whoever starts sooner waits on the still opening picture: flow.setting), api.warm.log what took how long.
import * as THREE from 'three';

/** the box for the first picture of the first game: made, lit, linked and drawn once, far below the table */
export async function makeCase(G, { scene, view, baker, light }) {
  if (G.firstBox || G.flow?.lidded) return; // the demo: it is in the picture already
  const { caseOf } = await import('../run/box.js'),
    set = caseOf(G),
    g = set.group,
    pic = () => new Promise((r) => requestAnimationFrame(r));
  await Promise.all([set.ready, baker.need()]);
  G.tick?.('box: made');
  await view.link(g);
  G.tick?.('box: linked');
  await pic();
  light();
  await pic();
  if (G.flow?.lidded) return; // (somebody very quick has opened it meanwhile: hands off)
  const cull = [];
  g.traverse((o) => {
    cull.push([o, o.frustumCulled]);
    o.frustumCulled = false;
  });
  g.position.set(0, -900, 0);
  scene.add(g);
  for (let i = 0; i < 3 && !G.flow?.lidded; i++) await pic();
  if (!G.flow?.lidded) g.removeFromParent();
  for (const [o, c] of cull) o.frustumCulled = c; // three pictures: the shadows are not drawn in every one
}

export async function warmUp(G, api, { scene, view, baker, envs }) {
  if (G.query?.has?.('nowarm')) return;
  const log = (api.warm.log = []),
    bites = (api.warm.bites = []),
    t00 = (api.warm.t0 = performance.now());
  let last = t00,
    worst = 0;
  const frame = () =>
    new Promise((r) =>
      requestAnimationFrame((t) => {
        worst = Math.max(worst, t - last);
        last = t;
        r();
      }),
    );
  // nobody notices when a picture that stands still stands still a little longer: under the title always, in the menu while nobody touches anything
  let touched = -1e9;
  const touch = () => {
      touched = performance.now();
    },
    TOUCH = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
  for (const e of TOUCH) addEventListener(e, touch, { passive: true });
  const calm = () => {
    const F = G.flow,
      f = F?.name || 'title';
    if (F?.hush) return true;
    if (G.input?.device === 'pad' && (G.input.any || G.input.nav?.x || G.input.nav?.y)) touch();
    return f === 'title' || view.look.fade > 0.995 || (f === 'menu' && performance.now() - touched > 450);
  };
  /** the lid of the box moves (run/box.js): not a single stop now. As soon as it is open the picture stands still (flow.hush), and everything goes on */
  const held = () => !!G.flow?.busyLid,
    go = async () => {
      do await frame();
      while (held());
    };
  /** the next bite may come: at once while all is calm, else only after a rest three times as long as the last one took */
  const rest = async (name) => {
    await frame();
    if (name) bites.push([name, Math.round(worst)]);
    let owe = worst > 24 ? worst * 3 : 34;
    while (held() || (owe > 0 && !calm())) {
      const t = last;
      await frame();
      owe -= last - t;
    }
    worst = 0;
  };
  /** the parts weigh what they usually take; on() = one more of n is done */
  let sum = 0,
    weight = 0,
    of = 1,
    got = 0;
  const part = (w, n = 1) => {
      sum += weight;
      weight = w;
      of = Math.max(1, n);
      got = 0;
    },
    on = () => {
      api.warm.p = Math.max(api.warm.p || 0, Math.min(0.99, sum + weight * Math.min(1, ++got / of)));
    };
  const done = (name, t0) => log.push([name, Math.round(t0 - t00), Math.round(performance.now() - t0), view.renderer.info.programs.length]);
  let t = performance.now();
  const step = (name) => {
    done(name, t);
    t = performance.now();
  };

  // ---- the order: first what the driver can do by itself (linking, side by side), and while it does that the stones are painted
  const boxed = !!G.firstBox || !!G.flow?.lidded;
  await api.theCase();
  step('the box');
  await go();
  if (boxed) {
    // the game began in the box: the table and all that lies on it has not been in any picture yet
    const g = api.board?.group,
      cull = [],
      v = g?.visible;
    await view.compile();
    if (g && G.flow?.lidded) {
      g.traverse((o) => {
        cull.push([o, o.frustumCulled]);
        o.frustumCulled = false;
      });
      g.position.y = -900;
      g.visible = true;
      for (let i = 0; i < 3 && G.flow?.lidded; i++) await frame();
      g.position.y = 0;
      if (G.flow?.lidded) g.visible = v;
      for (const [o, c] of cull) o.frustumCulled = c;
    }
    step('table');
  }
  const stones = baker.all(rest),
    [{ kit }, { decor, floorMaterial }, { loadGlyphs, loadStatues, statueLow, bannerMat, twin }] = await Promise.all([
      import('./kit.js'),
      import('./floor.js'),
      import('./blocks.js'),
    ]);
  await Promise.all([loadGlyphs(), loadStatues()]);
  await rest();
  const K = kit(G);
  step('kit');
  // how every material is really used: in numbers (nearly all), as one mesh (whole walls, printed things), with colours of its own (loose things)
  const tiny = new THREE.BoxGeometry(0.01, 0.01, 0.01),
    one = new THREE.Matrix4();
  tiny.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tiny.attributes.position.count * 3).fill(1), 3));
  const box = (m, geo = tiny) => {
    const inst = m.userData.inst,
      o = inst ? new THREE.InstancedMesh(geo, m, 1) : new THREE.Mesh(geo, m);
    if (inst) o.setMatrixAt(0, one);
    if (m.userData.family?.id.startsWith('loose')) o.setColorAt(0, new THREE.Color(1, 1, 1));
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    return o;
  };
  const props = view.renderer.properties,
    program = (o) => props.get(o.material).currentProgram?.id;
  const first = [],
    more = [],
    seen = new Set(),
    floor = floorMaterial(G, api);
  /** asks for the programs of these things; the first one of every program goes to the front, the others can come in groups */
  const ask = async (list, wait) => {
    const front = [],
      back = [];
    for (let i = 0; i < list.length; i += 4) {
      const part = list.slice(i, i + 4);
      for (const o of part) wait.push(view.link(o));
      for (const o of part) {
        const p = program(o),
          k = p === undefined ? o.material.uuid : p + (o.isInstancedMesh ? 'i' : '');
        (seen.has(k) ? back : front).push(o);
        seen.add(k);
      }
      await go();
      on();
    }
    return [front, back];
  };
  // printed things come in more ways than one: the back of a sheet, a screen that is a picture as well (each a program of its own)
  const also = (m, o) => Object.assign(twin(m), { ...o, name: m.name + '+' }),
    P = K.mats,
    ways = [
      also(P.print, { side: THREE.BackSide }),
      also(P.print, { side: THREE.DoubleSide }),
      also(P.screen, { map: P.screen.emissiveMap }),
    ];
  const wait = [];
  part(0.2, 19);
  {
    const [a, b] = await ask(
      [...Object.values(K.mats), ...ways, bannerMat(G, K, 'red'), floor]
        .map((m) => box(m))
        .concat(
          box(G.surface({ name: 'pawnMarble', set: 'marbleDark', scale: 0.92, bump: 0.35, space: 'object' }), statueLow('p')),
          Object.assign(new THREE.InstancedMesh(tiny, G.mat.ironObj, 1), {
            castShadow: true,
            receiveShadow: true,
            frustumCulled: false,
          }) /* the chain between two pieces (fx/chain.js) */,
        ),
      wait,
    );
    first.push(...a);
    more.push(...b);
  }
  // what is invisible now but will flash up later: a stand-in of each
  G.fx?.H?.warm?.();
  {
    const L = (G.overlay || G.board?.overlay)?.lines;
    if (L && !L.pool.length && !L.live.length) {
      const m = L.make();
      L.build?.(
        m,
        [
          [0, 0],
          [9, 0],
        ],
        1.7,
      );
      m.visible = false;
      L.pool.push(m);
    }
  }
  const known = new Set(),
    ghosts = [],
    home = new Map();
  for (const sc of [scene, view.fxScene])
    sc.traverse((o) => {
      if (
        !o.isMesh ||
        o.isSkinnedMesh ||
        !o.geometry ||
        !o.material ||
        Array.isArray(o.material) ||
        known.has(o.material) ||
        o.material.uniforms?.uBox?.value
          ?.isVector4 /* an outline (its rectangle on the screen; the danger marks have a uBox, too, but theirs is a number): its colour alone, without its wipe, is a wall of light, and the fighters below bring theirs along */
      )
        return;
      let v = true;
      for (let p = o; p; p = p.parent) v = v && p.visible;
      if (v && o.geometry.instanceCount !== 0) return;
      known.add(o.material);
      const g = Object.keys(o.geometry.attributes).length ? o.geometry : tiny /* (empty until it is used, like the figures of light) */,
        m = o.isInstancedMesh ? new THREE.InstancedMesh(g, o.material, 1) : new THREE.Mesh(g, o.material);
      m.castShadow = o.castShadow;
      m.receiveShadow = o.receiveShadow;
      m.frustumCulled = false;
      m.renderOrder = o.renderOrder;
      if (o.isInstancedMesh) m.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0));
      m.scale.setScalar(0);
      home.set(m, [sc, g.instanceCount, o]);
      ghosts.push(m);
    });
  part(0.17, ghosts.length / 4);
  const [gFirst, gMore] = await ask(ghosts, wait);
  step('asked for: ' + first.length + ' + ' + gFirst.length);
  part(0.02);
  await stones;
  on();
  step('stones');
  part(0.06, 6);
  await envs.all(async () => {
    await rest();
    on();
  });
  step('lights');
  part(0.04);
  await Promise.all(wait);
  on();
  step('linked');

  // ---- drawn once: every object stays for two pictures (the shadows are not drawn in every one)
  const there = [],
    away = (l) => {
      for (const o of l) {
        if (!o.parent) continue;
        o.removeFromParent();
        if (home.get(o)?.[1] === 0) o.geometry.instanceCount = 0;
      }
    };
  const used = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return o.geometry.instanceCount !== 0;
  };
  const show = async (list, name) => {
      for (const o of list) {
        const h = home.get(o);
        if (h && used(h[2])) continue;
        /* somebody was quicker: the real one is in the picture already, a second one would only be seen */ if (!h)
          o.position.set(0, -60, 0);
        else if (h[1] === 0) o.geometry.instanceCount = 1;
        (h ? h[0] : scene).add(o);
      }
      there.push(list);
      await rest(name || list.map((o) => o.material?.name || o.material?.type || o.name).join('+'));
      if (there.length > 1) away(there.shift());
      on();
    },
    clear = async () => {
      await frame();
      for (const l of there.splice(0)) away(l);
    };
  part(0.21, first.length);
  for (const o of first) await show([o]);
  step('rooms');
  part(0.09, gFirst.length / 2);
  for (let i = 0; i < gFirst.length; i += 2) await show(gFirst.slice(i, i + 2));
  step('effects');
  part(0.07, 12);
  for (let i = 0; i < 80 && !G.actors; i++) await new Promise((r) => setTimeout(r, 100));
  const cast = [],
    linked = [],
    lines = [];
  for (const c of (await G.actors?.cast?.()) || []) {
    try {
      const old = new Set(view.fxScene.children),
        a = G.actors.createFighter(c.kind, c.side, { role: 'enemy', level: c.level });
      if (a) {
        cast.push(a);
        a.root.traverse((o) => {
          o.frustumCulled = false;
        });
        linked.push(view.link(a.root));
        for (const o of view.fxScene.children.filter((x) => !old.has(x))) {
          lines.push(o);
          if (!o.visible) continue;
          o.visible = false;
          linked.push(
            view.link(o).then(() => {
              o.visible = true;
            }),
          );
        } // his outline: not before the driver has it
        await rest('make ' + c.kind + c.side);
        on();
      }
    } catch {
      /* the fight will tell */
    }
  }
  step('fighters made');
  part(0.02);
  await Promise.all(linked);
  on();
  step('linked');
  part(0.08, cast.length);
  for (const a of cast) await show([a.root], 'fighter');
  await rest();
  for (const o of lines) o.visible = false;
  /* nobody who was only made for this is ever looked for again */ step('fighters');
  {
    const l = [...more, ...gMore];
    part(0.02, l.length / 10);
    for (let i = 0; i < l.length; i += 10) await show(l.slice(i, i + 10));
    await clear();
    floor.userData.free();
    for (const o of ghosts) if (o.isInstancedMesh) o.dispose();
  }
  step('the others');

  // ---- the parts, as many as fit into a picture
  const makes = Object.keys(K.make);
  while (makes.length) {
    await frame();
    const t0 = performance.now(),
      room = calm() ? 12 : 4;
    do K.geo(makes.shift());
    while (makes.length && performance.now() - t0 < room);
  }
  step('parts');
  {
    const { jobs } = await import('./play.js'),
      l = jobs(G);
    while (l.length) {
      await frame();
      const t0 = performance.now(),
        room = calm() ? 12 : 4;
      do l.shift()();
      while (l.length && performance.now() - t0 < room);
    }
    step('windows');
  }
  view.renderer.initTexture(decor('plain'));
  for (const o of [...first, ...more]) if (o.isInstancedMesh) o.dispose();
  api.warm.cast = cast;
  api.warm.kept = first;
  /* kept on purpose: a program dies with its last user */ for (let i = 0; i < 2; i++) {
    await rest();
    view.still(null, false);
  }
  /* the photographer's camera */ step('camera');
  done('all', t00);
  for (const e of TOUCH) removeEventListener(e, touch);
  api.warm.done = true;
  api.warm.p = 1;
}
