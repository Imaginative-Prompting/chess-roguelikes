// HE HOLDS YOU IN HIS FIST (S2: fight {t: 'grab', on}, src/fight/sim/boss.js). For 1.4 seconds there is one thing to do, and nothing else is on the screen: the button, struck again and again,
// round it as many marks as it takes, and outside, in his red, the time he lets you have.   on: take {ent, who, need, time} · stab {n, need} · free · throw
import { h, keyHTML, rem } from './dom.js';

const arc = (r, a, b) => {
  const p = (t) => `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`;
  return `M${p(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b)}`;
};
export function createFist(ui) {
  const { G, root } = ui,
    L = h('fist', '', root);
  let o = null,
    plate = null,
    marks = [],
    clock = null;
  const punch = (k, ms) => plate?.animate([{ scale: k }, { scale: 1 }], { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' });
  const end = (cls) => {
    if (!o) return;
    o = null;
    L.className = 'fist ' + cls;
    root.classList.remove('clutch');
  };
  G.bus.on('fight', (e) => {
    if (e.t === 'end' || e.t === 'start') {
      end('');
      return;
    }
    if (e.t !== 'grab') return;
    if (e.on === 'take') {
      ui.screens?.hush();
      o = { ent: e.ent, who: e.who, time: e.time || 1.4, side: 0, k: null };
      const n = e.need,
        w = (Math.PI * 2) / n,
        gap = 0.17;
      L.innerHTML = `<div class="fk"><svg viewBox="-60 -60 120 120">${Array.from({ length: n }, (_, i) => `<path class="m" d="${arc(44, i * w + gap / 2, (i + 1) * w - gap / 2)}"/>`).join('')}<path class="c" pathLength="100" d="${arc(55.5, 0, Math.PI)}${arc(55.5, Math.PI, Math.PI * 2).replace('M', 'L')}"/></svg><i>${keyHTML(G, 'strike')}</i><b class="disp">Stab him!</b></div>`;
      plate = L.firstChild;
      marks = [...L.querySelectorAll('.m')];
      clock = L.querySelector('.c');
      L.className = 'fist';
      frame();
      void L.offsetWidth;
      L.className = 'fist on';
      root.classList.add('clutch');
      punch(1.5, 190);
    } else if (e.on === 'stab' && o) {
      marks.forEach((m, i) => m.classList.toggle('did', i < e.n));
      punch(1.17, 120);
    } else if (e.on === 'free') {
      marks.forEach((m) => m.classList.add('did'));
      end('free');
    } else if (e.on === 'throw') end('lost');
  });
  G.bus.on('run:start', () => {
    o = null;
    L.className = 'fist';
    root.classList.remove('clutch');
    quit();
  });

  // WHAT ONLY ONE KING DOES (sim/kings.js), and what can be done about it: until you have done it once, a word stands beside the thing itself, with the key. It rides on the crown from his head to yours
  const C = h('cue', '', root);
  let c = null,
    plateC = null;
  const known = () => G.settings.get('known') || {};
  const quit = (cls = '') => {
    if (c) {
      c = null;
      C.className = 'cue ' + cls;
    }
  };
  const say = (id, ent, text, y) => {
    if (known()[id] || ui.hud.fight?.sim?.blind) return;
    c = { id, ent, y, t: 0, e: C };
    C.innerHTML = `<div><i>${keyHTML(G, 'strike')}</i><b class="disp">${text}</b></div>`;
    plateC = C.firstChild;
    C.className = 'cue';
    place();
    void C.offsetWidth;
    C.className = 'cue on';
  };
  const done = (id) => {
    if (!G.run?.demo && !known()[id]) G.settings.set('known', { ...known(), [id]: 1 });
    if (c?.id === id) quit('did');
  };
  G.bus.on('fight', (e) => {
    if (e.t === 'end' || e.t === 'start') return quit();
    if (e.t === 'crown') {
      if (e.on === 'off') say('crown', e.ent, 'Strike it back!', 6.4);
      else if (e.on === 'deflect') done('crown');
      else if (e.on === 'near' && c) plateC.animate([{ scale: 1.45 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)' });
      else if (e.on !== 'throw' && e.on !== 'bounce') quit();
    } else if (e.t === 'seal') {
      if (e.on === 'cover') say('seal', e.ent, 'Strike his lantern!', 3);
      else if (e.on === 'burn') done('seal');
      else quit();
    }
  });
  function place() {
    // over the thing itself, never outside the picture, and never across the little board or the keys
    const e = c.ent,
      K = e.crown,
      at = ui.hud.over(e),
      u = rem(),
      p = ui.project((K ? K.x : e.x) + at.X, K ? K.y + 1.3 : c.y, (K ? K.z : e.z) + at.Z),
      x = p.x + (K || c.id === 'crown' ? 0 : (p.x > innerWidth * 0.36 ? -17 : 17) * u),
      y = Math.max(9 * u, Math.min(innerHeight - 12 * u, p.y - (K ? 1.5 : c.id === 'crown' ? 3 : 0) * u)),
      S = ui.screens;
    C.style.transform = `translate(${Math.max(12 * u, S.left(c, y), Math.min(innerWidth - 12 * u, S.right(c, y), x)).toFixed(1)}px,${y.toFixed(1)}px)`; // (beside the lantern, not in front of it)
  }
  /** beside you, on the side where he is not (the picture dives up to his face meanwhile: it slides over if that is the other one) */
  function frame(rdt = 0) {
    if (c) {
      c.t += rdt;
      if (c.t > 7 || c.ent.dead || (!c.ent.crown && c.ent.mv?.name !== c.id)) quit();
      else place();
    }
    if (!o) return;
    const at = ui.hud.over(o.who),
      u = rem(),
      P = ui.project;
    let p = P(o.ent.x + at.X, 4.6, o.ent.z + at.Z);
    const kx = p.x;
    p = P(o.who.x + at.X, (o.who.y || 0) + 1, o.who.z + at.Z);
    o.side = p.x < kx - 1.5 * u ? -1 : p.x > kx + 1.5 * u ? 1 : o.side || (p.x < innerWidth / 2 ? -1 : 1);
    o.k = o.k === null ? o.side : o.k + (o.side - o.k) * (1 - Math.exp(-13 * rdt));
    L.style.transform = `translate(${Math.max(10 * u, Math.min(innerWidth - 10 * u, p.x + o.k * 11 * u)).toFixed(1)}px,${Math.max(12 * u, Math.min(innerHeight - 14 * u, p.y)).toFixed(1)}px)`;
    clock.style.strokeDashoffset = (100 * Math.min(1, (o.ent.grab?.t || 0) / o.time)).toFixed(1);
  }
  return {
    frame,
    get open() {
      return !!o;
    },
  };
}
