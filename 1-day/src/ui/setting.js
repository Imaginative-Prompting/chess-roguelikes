// The pieces are being set up. Whoever starts before the graphics card knows its work (world/warm.js, ui/warm.js) waits a few seconds in front of a board that stands still, and a pawn walks his eight squares
// to the crown: that is what this game is about. Whoever has looked at the title for a while never sees it. flow.setting() and the box (run/box.js) say when: G.ui.setting(true, p), G.ui.setting(false); all 0..1 = the whole way by itself, 1 = he is there
import { h, setCls, icon } from './dom.js';

export function createSetting(ui) {
  const el = h(
      'setting',
      `<div class="way">${'<i></i>'.repeat(8)}<b class="lastsq">${icon('crown')}</b><b class="walker">${icon('p')}</b></div><span class="disp">Setting up the pieces</span>`,
      ui.root,
    ),
    sq = [...el.querySelectorAll('.way i')],
    pw = el.querySelector('.walker');
  let on = false,
    q = 0,
    at = -1;
  return (v, p = 0, all) => {
    if (!v) {
      if (on) {
        on = false;
        setCls(el, 'on', false);
      }
      return;
    }
    if (!on) {
      on = true;
      q = 0;
      at = -1;
      setCls(el, 'on', true);
      ui.G.bus.emit('ui:setting', { on: true });
    }
    q = Math.max(q, all ?? 0.62 * p + 0.38 * (ui.warm?.done ? 1 : (ui.warm?.p ?? 1)));
    const n = Math.min(7, Math.floor(q * 7.99));
    if (n === at) return;
    at = n;
    sq.forEach((e, i) => setCls(e, 'by', i < n));
    pw.style.left = `${(n + 0.5) * 12.5}%`;
    if (n) {
      ui.G.bus.emit('ui:setting', { step: n });
      pw.classList.remove('hop');
      void pw.offsetWidth;
      pw.classList.add('hop');
    }
    setCls(el, 'home', n === 7);
  };
}
