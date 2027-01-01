// The interface: createUI(G) -> what notes/UI-API.md promises. DOM and SVG on top of the picture.
import { h, setCls, setHTML, rehint, keyHTML, padCap, arrows, icon } from './dom.js';
import { Nav } from './nav.js';
import { warmUI } from './warm.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { Menu } from './menu.js';
import { createMemory } from './memory.js';
import { createWhich } from './which.js';
import { createOffer } from './match.js';
import { createFist } from './fist.js';
import { createSetting } from './setting.js';
import { createBlue } from './blue.js';
import { Chronicle } from './chronicle.js';
import { preload } from './cards.js';
import './power-icons.js';

export async function createUI(G) {
  await new Promise((r) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = new URL('./ui.css', import.meta.url).href;
    l.onload = l.onerror = r;
    document.head.append(l);
  });
  await Promise.all(
    ['400 20px Marcellus', '500 20px "Alegreya Sans"', '700 20px "Alegreya Sans"', '800 20px "Alegreya Sans"', '400 20px Hand'].map((f) =>
      document.fonts.load(f),
    ),
  ).catch(() => {});
  const root = G.root,
    ui = { G, root },
    V = new G.THREE.Vector3(),
    out = { x: 0, y: 0, behind: false };
  G.input.bindings.inspect ||= { keys: ['KeyI'], pad: ['BACK'], name: 'Explain what you see' };
  ui.project = (x, y, z) => {
    V.set(x, y, z).project(G.view.camera);
    out.x = ((V.x + 1) / 2) * innerWidth;
    out.y = ((1 - V.y) / 2) * innerHeight;
    out.behind = V.z > 1;
    return out;
  };
  ui.nav = new Nav(G, root);
  const hud = (ui.hud = new Hud(ui)),
    menu = (ui.menus = new Menu(ui)),
    scr = (ui.screens = new Screens(ui));
  ui.book = new Chronicle(ui);
  const which = createWhich(ui),
    offer = createOffer(ui),
    fist = createFist(ui);
  createMemory(G, (g, n, at, o) => scr.mark(g, n, at, o));
  const inspL = h('layer', '<div class="spot"></div><div class="waits"></div>', root),
    corner = h('corner', '', root),
    spot = inspL.children[0],
    how = inspL.children[1];
  let mute = 0,
    heard = false;
  // one small line in the corner: that somebody else is playing, and that the browser keeps the sound back until you touch something
  const note = (rdt) => {
    if (!heard && G.audio?.live) {
      if (G.audio.live()) heard = true;
      else mute += rdt;
    }
    const demo = !!G.run?.demo && !['title', 'menu', 'boot'].includes(G.flow?.name),
      ask = !heard && mute > 1.2 && !['title', 'boot'].includes(G.flow?.name);
    setHTML(
      corner,
      (ask ? `<span class="snd">${icon('sound')}Click for sound</span>` : '') +
        (demo ? `<span>Demo</span><span class="ky">${keyHTML(G, 'pause')}Menu</span>` : ''),
    );
    setCls(root, 'demo', demo);
  };
  root.append(ui.nav.tipEl);
  ui.warm = { p: 0, done: false };
  const setting = createSetting(ui);
  G.bus.on('loaded', () =>
    setTimeout(
      () =>
        warmUI(G, root, ui.warm)
          .then((r) => {
            ui.warmed = r;
          })
          .catch((e) => console.warn('warm:', e.message))
          .finally(() => {
            ui.warm.done = true;
          }),
      250,
    ),
  );

  G.settings.on('uiScale', (v) => document.documentElement.style.setProperty('--ui', v || 1), true);
  createBlue(G);
  G.settings.on(
    'vibration',
    (v) => {
      G.input.vibration = v !== false;
    },
    true,
  );
  G.bus.on('input:device', () => {
    rehint(G);
    hud.rekey();
  });
  G.bus.on('run:style', (f) => scr.stamp(f));
  G.bus.on('state', ({ from }) => {
    if (from === 'setting') setting(false);
  });
  G.bus.on('run:start', ({ mode }) => {
    scr.clear();
    menu.close();
    setCls(root, 'blind', (hud.blind = mode === 'blindfold' || !!G.run?.blindfold));
  });
  G.bus.on('run:blind', ({ on }) => {
    setCls(root, 'blind', !!on);
    hud.blind = !!on;
  }); // (the demo puts it on for one fight)

  // "what is this?": the game waits, everything gets dark but one thing, and that one explains itself. Left and right: the next one; with the mouse: whatever you point at
  let insp = false;
  const lit = () => {
    const e = ui.nav.cur;
    if (!e) return;
    const r = e.getBoundingClientRect(),
      g = e === hud.med ? 2 : 7;
    for (const [k, v] of [
      ['left', r.left - g],
      ['top', r.top - g],
      ['width', r.width + 2 * g],
      ['height', r.height + 2 * g],
    ]) {
      const p = Math.round(v) + 'px';
      if (spot.style[k] !== p) spot.style[k] = p;
    }
    setCls(spot, 'round', e === hud.med);
  };
  const inspect = (on) => {
    if (on === insp || (on && (ui.nav.busy || G.time.paused))) return;
    insp = on;
    if (on) hud.learnt('ask');
    G.time.paused = on;
    setCls(inspL, 'on', on);
    setCls(root, 'insp', on);
    if (on)
      setHTML(
        how,
        `<b class="disp">The game waits</b><span>${G.input.device === 'pad' ? padCap(G, 'L') : arrows()}Next</span><span>${keyHTML(G, 'inspect')}Go on</span>`,
      );
    if (on) ui.nav.open(hud.el, { back: () => inspect(false), inspect: true, first: hud.med });
    else ui.nav.close(hud.el);
  };

  Object.assign(ui, {
    title: (on) => menu.title(on),
    setting,
    menu: () => {
      scr.clear();
      return menu.open();
    },
    levelIntro: (o) => scr.levelIntro(o),
    board: (s) => hud.board(s),
    fight: (ft) => {
      const foe = ft?.sim?.o?.enemy?.kind;
      if (foe && foe !== 'k') preload(['w', foe]);
      hud.startFight(ft);
      setCls(root, 'infight', !!ft);
      if (!ft) setCls(root, 'owed', false);
    },
    reward: (o) => {
      setCls(root, 'away', false);
      return scr.reward(o);
    },
    ask: (o) => scr.ask(o),
    asking: () => !!scr.askL?.classList.contains('on'),
    banner: (t, o) => scr.banner(t, o),
    yours: (ids, by) => scr.yours(ids, by),
    mark: (g, name, pos) => {
      const two = g.includes('>');
      scr.mark(g, name, pos && { y: 0, ...pos }, two ? { cls: 'now', sec: 2.7 } : {});
      if (!two) G.bus.emit('ui:mark', { glyph: g });
    }, // 'a>b': a is struck out, b is written beside it
    inspect,
    pause: (on, o) => {
      if (insp) inspect(false);
      setCls(root, 'paused', on);
      menu.pause(on, o);
    },
    gameOver: (s) => scr.end(s),
    victory: (s) => scr.end({ ...s, won: true }),
    tip: (id) => scr.tip(id),
    meanwhile: (o) => hud.meanwhile(o),
    caption: (who, text, sec, o) => scr.caption(who, text, sec, o),
    hide: (on) => setCls(root, 'away', on),
    update(dt, rdt) {
      ui.nav.update(rdt);
      hud.frame(rdt);
      scr.frame(rdt);
      which.frame();
      offer.frame();
      fist.frame(rdt);
      note(rdt);
      if (G.input.pressed('inspect') && (insp || ['board', 'fight'].includes(G.flow?.name))) inspect(!insp);
      if (insp) lit();
    },
  });
  return ui;
}
