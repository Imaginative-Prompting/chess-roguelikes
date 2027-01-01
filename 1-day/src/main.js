// PASSED PAWN. Boot, frame loop. The way through the game itself is in run/flow.js.
import * as THREE from 'three';
import './core/soft.js';
import { createBus } from './core/bus.js';
import { createInput } from './core/input.js';
import { createTime } from './core/time.js';
import { createSettings } from './core/settings.js';
import { createRng } from './core/rng.js';
import { CANCEL } from './core/tween.js';
import { createPace } from './core/pace.js';
import { OPENING_FEN, OPENING_HERO, OPENING_CAM } from './board/opening-view.js';
import { CamRig, fromPosTarget } from './board/camera.js';
import { Pieces } from './board/pieces.js';
import { Overlay } from './board/overlay.js';

const canvas = document.getElementById('view');
const query = new URLSearchParams(location.search);
const G = (window.G = { THREE, query, ready: false, updaters: [], ticks: [] });
G.tick = (n) => G.ticks.push([n, Math.round(performance.now())]); // where the time goes at the start (notes/tests/load.mjs prints it)
// what stands there while the first picture is made (index.html): G.boot(0..1) moves its line, the first frame takes it away
const cover = document.getElementById('cover');
G.boot = (k) => {
  document.documentElement.style.setProperty('--k', Math.max(0.04, Math.min(1, k)));
};
let fen = () => OPENING_FEN;
window.fen = () => fen();
G.setFen = (fn) => {
  fen = fn;
};

// The graphics card can go away for a moment (sleep, a second screen, its driver). What was painted on it is lost: begin again; the run is written down before every move
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  G.manual = true;
  try {
    G.audio?.ctx?.suspend?.();
  } catch {
    /* it is dark anyway */
  }
  const d = document.createElement('div');
  d.textContent = 'The light went out. One moment.';
  d.style.cssText =
    'position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#0b0705;color:#e9d9b8;font:400 28px "Marcellus",Georgia,serif';
  document.body.append(d);
  const again = () => {
    try {
      if (Date.now() - Number(sessionStorage.getItem('dark') || 0) < 20000) return;
      sessionStorage.setItem('dark', Date.now());
    } catch {
      /* a browser that keeps nothing */
    }
    location.reload();
  };
  canvas.addEventListener('webglcontextrestored', () => setTimeout(again, 300));
  setTimeout(again, 6000);
});

async function boot() {
  G.bus = createBus();
  G.settings = createSettings();
  G.input = createInput(G.bus, canvas);
  G.time = createTime();
  G.rng = createRng(query.get('seed') || Date.now());
  G.root = document.getElementById('ui');

  import('./actors/format.js').then((m) => {
    for (const k of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']) m.loadModel('st_' + k).catch(() => {});
  }); // on their way while the light is set up
  // --- what the first picture needs -------------------------------------------------------------------------------
  const [{ createView }, { createWorld }, { createStatueSet }] = await Promise.all([
    import('./render/view.js'),
    import('./world/world.js'),
    import('./actors/statues.js'),
  ]);
  G.boot(0.15);
  G.tick('modules');
  await new Promise((r) => setTimeout(r));
  try {
    G.view = await createView(G, canvas);
  } catch (e) {
    console.error('view:', e);
    document.getElementById('fatal').style.display = 'grid';
    return;
  } // no WebGL 2 here
  G.tick('view');
  G.world = await createWorld(G);
  G.tick('world');
  G.boot(0.55);
  G.world.createBoard(G);
  G.tick('board');
  G.boot(0.7);
  await new Promise((r) => setTimeout(r));
  G.pieces = new Pieces(G, await createStatueSet(G));
  G.pieces.load(OPENING_FEN, OPENING_HERO);
  G.overlay = new Overlay(G);
  G.cam = new CamRig(G);
  const o = OPENING_CAM;
  G.openingView = fromPosTarget(o.pos, o.target, o.fov);
  G.cam.set(G.openingView);
  G.view.setMode?.('board');
  G.world.setMood?.('title', 1);
  G.tick('pieces');
  G.boot(0.8);
  await Promise.all([G.world.prepare?.().then(() => G.tick('painted')), G.view.compile?.().then(() => G.tick('compiled'))]).catch((e) =>
    console.warn('prepare:', e.message),
  );
  G.boot(0.92);
  requestAnimationFrame(frame);

  // --- the rest arrives while you look at the board -----------------------------------------------------------------
  const { startFlow } = await import('./run/flow.js');
  await startFlow(G);
}

// For tests: G.manual = true stops the clock; await G.advance(ms) then runs exactly that much game time in 1/60 s steps
// and draws only the last frame. (notes/tools/strip.sh makes picture strips with it.)
G.manual = false;
G.advance = async (ms) => {
  const n = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < n; i++) {
    step(1 / 60, i === n - 1);
    await null;
    if (i % 4 === 3) await new Promise((r) => setTimeout(r));
  }
};

const pace = (G.pace = createPace()); // an even beat on screens of 120 pictures a second and more
let last = 0,
  frames = 0,
  owed = 0,
  slow = 0; // owed: time that has passed since the last picture (steps without a picture)
function frame(now) {
  requestAnimationFrame(frame);
  if (G.manual) {
    last = now;
    return;
  }
  if (!pace.due(now, G.flow?.fightNow ? 'room' : 'table')) return;
  const el = last ? (now - last) / 1000 : 0.016;
  last = now;
  // No step is longer than 50 ms: during a stall time stands still, and on a machine with fewer than 20 pictures a second whoever plays gets slow motion. Where the game plays itself (the demo) such a machine leaves out pictures, not time: voices, music and fight stay together
  slow = el > 0.052 ? Math.min(16, slow + 1) : Math.max(0, slow - 2);
  const all = slow > 8 && G.run?.demo ? Math.min(el, 0.5) : Math.min(el, 0.05),
    n = Math.ceil(all / 0.05 - 1e-6) || 1;
  for (let i = 1; i <= n; i++) step(all / n, i === n);
}
// One part of a picture. If it breaks, the others go on: one bad particle must not freeze the game. (Every fault is written down once. Tests, which hold the clock themselves, stop at it.)
const broken = new Set();
function part(name, o, f, a, b) {
  if (!f) return;
  try {
    f.call(o, a, b);
  } catch (e) {
    if (G.manual) throw e;
    const k = name + e.message;
    if (!broken.has(k)) {
      broken.add(k);
      console.error(name + ':', e);
    }
  }
}
/** The live picture stands: the still one goes. Where there is no graphics card (a virtual machine, a robot) the live one is small and soft: there the sharp one stays under the title until somebody presses a key */
function uncover() {
  const go = () => {
    cover?.classList.add('off');
    setTimeout(() => {
      cover?.remove();
      G.root.style.zIndex = '';
    }, 1200);
  };
  if (!G.view.noCard || !document.documentElement.classList.contains('pic') || G.eager) return go();
  G.root.style.zIndex = 6;
  G.bus.on('title:leave', go);
}
function step(rdt, draw) {
  part('input', G.input, G.input.update, rdt);
  const dt = G.time.update(rdt);
  for (const u of G.updaters) part('update', G, u, dt, rdt);
  part('pieces', G.pieces, G.pieces.update, dt, rdt);
  part('overlay', G.overlay, G.overlay.update, rdt);
  part('world', G.world, G.world.update, dt, rdt);
  const lid = G.flow?.lidded;
  if (lid) part('lid', lid, lid.light); // the lid of the box takes the light away (box.js)
  part('camera', G.cam, G.cam.update, dt, rdt);
  if (G.fx) part('effects', G.fx, G.fx.update, dt, rdt);
  if (G.ui) part('interface', G.ui, G.ui.update, dt, rdt);
  if (G.audio) part('sound', G.audio, G.audio.update, dt, rdt);
  owed += rdt;
  if (draw) {
    part('picture', G.view, G.view.render, Math.min(owed, 0.25), dt);
    owed = 0;
  }
  if (!G.flow && (window.first?.key || (frames > 2 && G.input.any))) G.eager = true; // the picture is there, the game not yet: the key counts all the same (flow.title)
  G.input.endFrame();
  if (++frames === 2) {
    G.tick('first frame');
    G.ready = true;
    G.boot(1);
    uncover();
    G.bus.emit('first-frame');
  }
}

addEventListener('error', (e) => {
  console.error('[uncaught]', e.message, e.filename, e.lineno);
});
addEventListener('unhandledrejection', (e) => {
  if (e.reason === CANCEL) e.preventDefault();
}); // somebody left in the middle of something: that's all it means
boot().catch((e) => {
  console.error('boot failed:', e);
  window.first?.again?.(); // (index.html: a file was lost on its way)
});
