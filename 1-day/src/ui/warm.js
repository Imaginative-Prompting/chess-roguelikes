// Every kind of thing the interface can show is painted once while the title stands (or in a menu nobody touches), all but unseen. Never while anything moves: a stop of 0.1 to 0.4 s is what it costs.
// The first time a browser draws a new kind of box, shadow, mask or gradient it builds a small program for it, 50 to 300 ms, and the picture stands still: the first card, the first
// fight, the first reward. The list (assets/ui/warm.json) is collected from real runs by notes/tools/ui-warm.sh: [where it was seen, the classes of #ui at that moment, its html].
import { h, icon } from './dom.js';
import { drawNote } from '../actors/note.js';
import { rows } from './chart.js';

/** ui.warm = {p 0..1, done}. It only goes on while the picture stands still anyway: title, setting (ui/setting.js), a menu, a pause or a last page nobody has touched for half a second, and whenever the picture is black */
export async function warmUI(G, root, W8 = {}) {
  if (G.query?.has?.('nowarmui')) {
    W8.done = true;
    return;
  }
  let L;
  try {
    L = await (await fetch(new URL('../../assets/ui/warm.json', import.meta.url))).json();
  } catch {
    W8.done = true;
    return;
  }
  let touched = -1e9;
  const touch = () => {
      touched = performance.now();
    },
    TOUCH = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
  for (const e of TOUCH) addEventListener(e, touch, { passive: true });
  const still = () => {
    const F = G.flow,
      n = F?.name || 'title';
    if (F?.busyLid || F?.flight > performance.now()) return false;
    if (F?.hush) return !document.hidden;
    /* the box (run/box.js): never while its lid moves, always behind the open one */ if (G.world?.warm?.box === false) return false;
    /* the box itself comes first */ if (G.input?.device === 'pad' && (G.input.any || G.input.nav?.x || G.input.nav?.y)) touch();
    return (
      !document.hidden &&
      (n === 'title' ||
        G.view?.look?.fade > 0.995 ||
        ((['menu', 'gameover', 'won'].includes(n) || G.time?.paused) && performance.now() - touched > 450))
    );
  };
  const log = (W8.log = []);
  let last = performance.now(),
    worst = 0;
  const pics = (n) =>
      new Promise((r) => {
        const f = (t) => {
          if (t) {
            worst = Math.max(worst, t - last);
            last = t;
          }
          if (n-- > 0) requestAnimationFrame(f);
          else r();
        };
        f();
      }),
    W = h('warm', '', root),
    t0 = performance.now(),
    R = rows().sort((a, b) => (b[0] === 'word') - (a[0] === 'word')),
    all = L.length + R.length + 10;
  let done = 0;
  const calm = async () => {
    while (!still()) {
      W.replaceChildren();
      await new Promise((r) => setTimeout(r, 200));
    }
    W8.p = done / all;
  };
  const piece = async (x) => {
    const [, cls, html] = x;
    await calm();
    const d = document.createElement('div');
    d.className = 'on ' + cls;
    d.innerHTML = html;
    W.replaceChildren(d);
    done++;
    worst = 0;
    await pics(2);
    log.push([L.indexOf(x), Math.round(worst)]);
  };
  const show = async (cls, html, n) => {
    await calm();
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    W.replaceChildren(d);
    done++;
    await pics(n);
    return d;
  };
  // the first words of a level come sliding, half seen: that is another program again than words that stand
  const slide = async () => {
    for (const [, cls, html] of L.filter(([w]) => /^intro/.test(w)).slice(0, 3)) {
      const d = await show('on ' + cls, html.replace(/ on"/g, '"'), 1),
        M = d.querySelectorAll('.layer, .wsign, .cap');
      void d.offsetWidth;
      for (const e of M) e.classList.add('on');
      await pics(13);
    }
  };
  // first of all what somebody meets at once who presses a key: the menu, and the pawn who walks. Then the world has its turn (world/warm.js): a fight must never stutter, and both at the same time take each other's breath away
  const early = G.query?.has?.('demo')
    ? []
    : L.filter(([, , html]) => /class="(menu|setting)/.test(html.slice(0, 260)) && !/class="layer pz/.test(html.slice(0, 60)));
  for (const x of early) await piece(x);
  const world = G.world?.warm;
  while (world && !world.done && !(world.p >= 1)) {
    W.replaceChildren();
    await new Promise((r) => setTimeout(r, 100));
  }
  // what the first minutes show, just as it is: whoever starts at once has only a few seconds behind the open lid of the box
  // (first of all the first second of a level: its sign, and the board. The box waits for that, W8.first: these letters would hold up the picture anyway, and here nobody minds)
  const left = L.filter((x) => !early.includes(x)),
    rank = ([w]) => ['intro', 'board', 'which', 'gift'].findIndex((k) => w.startsWith(k)) + 1 || 9,
    soon = left
      .filter(([w, , html]) => /^(intro|board|which|gift|fight|first fight|reward)/.test(w) && !/ boss/.test(html.slice(0, 120)))
      .sort((a, b) => rank(a) - rank(b));
  let slid = false;
  for (const x of soon) {
    if (rank(x) > 1 && !slid) {
      slid = true;
      await slide();
    }
    if (rank(x) > 2) W8.first = true;
    await piece(x);
  }
  W8.first = true;
  // then the test card (chart.js): nearly every program there is, small, side by side
  for (const [name, html, again] of R) {
    await calm();
    const d = document.createElement('div');
    d.className = 'on chart';
    d.innerHTML = html;
    W.replaceChildren(d);
    done++;
    worst = 0;
    await pics(2);
    if (again) {
      const S = d.querySelectorAll('.cs');
      for (let i = 0; i < 5; i++) {
        for (const e of S) e.classList.toggle('re');
        await pics(2);
      }
    }
    log.push([name, Math.round(worst)]);
  }
  // then what is really shown, piece by piece: pictures and letters, and whatever the card does not know
  for (const x of left) if (!soon.includes(x)) await piece(x);
  // Two things need programs of their own again: cards while they are dealt (turned, half seen, darkened, a seal stamped on, the portrait growing), and the move he writes into the floor
  const seal = `<div class="seal">${icon('nemesis')}</div>`,
    of = (re) => L.filter(([w, , h]) => re.test(w) && h.length > 4000).slice(0, 2);
  for (const [, cls, html] of [...of(/^gift/), ...of(/^reward/)])
    await show('on live ' + cls, html.replace('<div class="face">', '<div class="face">' + seal), 14);
  try {
    const d = await show('on', '<canvas width="1024" height="384"></canvas>', 1);
    for (const k of 'pnq') {
      drawNote(d.firstChild, k, 'e×d5');
      await pics(2);
    }
  } catch {
    /* another time */
  }
  await pics(2);
  W.remove();
  for (const e of TOUCH) removeEventListener(e, touch);
  W8.p = 1;
  W8.done = true;
  G.tick?.('interface painted');
  return { done, ms: Math.round(performance.now() - t0), log };
}
