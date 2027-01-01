// One way through every screen for mouse, keys and controller, and one tooltip for everything.
//   el[data-nav]  can be chosen: el._go() on confirm / click, el._lr(dir) for left / right on it
//   tip(el, () => ({icon, title, text, tags}))   explains itself when pointed at or focused
import { h, setCls, setHTML } from './dom.js';
import { icon } from './icons.js';

export class Nav {
  constructor(G, root) {
    this.G = G;
    this.root = root;
    this.stack = [];
    this.cur = null;
    this.tips = new WeakMap();
    this.tipEl = h('tip plate', '', root);
    this.over = null;
    this.overT = 0;
    this.shown = null;
    const inside = (e) => e.target instanceof Element && e.target !== root && root.contains(e.target);
    addEventListener(
      'pointermove',
      (e) => {
        G.input.mouse.overUI = inside(e);
        this.point(e);
      },
      { passive: true, capture: true },
    );
    addEventListener(
      'pointerdown',
      (e) => {
        G.input.mouse.overUI = inside(e);
      },
      { capture: true },
    );
    root.addEventListener('click', (e) => {
      const t = e.target.closest?.('[data-nav]');
      if (t && (this.usable(t) || t.dataset.nav === 'free')) {
        this.focus(t);
        this.go(t, e);
      }
    });
  }
  tip(el, fn) {
    el.dataset.tip = '';
    this.tips.set(el, fn);
    return el;
  }

  point(e) {
    const t = e.target instanceof Element ? e.target : null;
    const n = t?.closest('[data-nav]');
    if (n && n !== this.cur && this.usable(n)) this.focus(n, true);
    const o = t?.closest('[data-tip]');
    if (o !== this.over) {
      this.over = o;
      this.overT = 0;
    }
  }
  usable(el) {
    const s = this.stack.at(-1);
    return !!s && s.el.contains(el) && !el.classList.contains('off');
  }
  list() {
    const s = this.stack.at(-1);
    return s
      ? [...s.el.querySelectorAll('[data-nav]')].filter((e) => e.offsetParent !== null && e.offsetWidth > 0 && !e.classList.contains('off'))
      : [];
  } // (a sign that is empty at the moment is not there)

  /** Opens a screen for input. o: {back, first, tabs(dir), any} */
  open(el, o = {}) {
    this.stack.push({ el, ...o, prev: this.cur });
    this.focus(o.first || (this.list()[0] ?? null), true);
    this.G.input.swallow();
  }
  close(el) {
    const i = this.stack.findIndex((s) => s.el === el);
    if (i < 0) return;
    const [s] = this.stack.splice(i, 1);
    this.focus(null, true);
    if (this.stack.length) this.focus(s.prev && s.prev.isConnected ? s.prev : this.list()[0], true);
    this.G.input.swallow();
    this.G.input.mouse.overUI = false;
  }
  get busy() {
    return this.stack.length > 0;
  }

  focus(el, quiet = false) {
    if (el === this.cur) return;
    if (this.cur) {
      this.cur.classList.remove('focus');
      this.cur._blur?.();
    }
    this.cur = el;
    if (el) {
      el.classList.add('focus');
      el._focus?.();
      if (!quiet) this.G.bus.emit('ui:tick', {});
    }
    if (el && quiet && this.stack.length) this.G.bus.emit('ui:hover', {});
  }
  go(el, e) {
    if (!el || !el._go) return;
    this.G.bus.emit('ui:go', {});
    this.G.input.swallow();
    el._go(e);
  }

  /** one after the other, round and round */
  next(d) {
    const L = this.list();
    if (L.length) this.focus(L[(L.indexOf(this.cur) + (d > 0 ? 1 : L.length - 1)) % L.length]);
  }
  step(nx, ny) {
    const L = this.list();
    if (!L.length) return;
    if (!this.cur || !L.includes(this.cur)) return this.focus(L[0]);
    const a = this.cur.getBoundingClientRect(),
      ax = (a.left + a.right) / 2,
      ay = (a.top + a.bottom) / 2;
    let best = null,
      bs = 1e9;
    for (const e of L) {
      if (e === this.cur) continue;
      const b = e.getBoundingClientRect();
      const along = nx
        ? nx > 0
          ? b.left + b.width / 2 - ax
          : ax - b.left - b.width / 2
        : ny > 0
          ? ay - b.top - b.height / 2
          : b.top + b.height / 2 - ay;
      if (along <= 2) continue;
      const [p, q, r, u] = nx ? [a.left, a.right, b.left, b.right] : [a.top, a.bottom, b.top, b.bottom];
      if (Math.min(q, u) - Math.max(p, r) > 0.5 * Math.min(q - p, u - r)) continue; // side by side is not above or below
      const side = nx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right),
        off = nx ? Math.abs(b.top + b.height / 2 - ay) : Math.abs(b.left + b.width / 2 - ax);
      const s = along + side * 3 + off * 0.25;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    if (!best && ny) best = ny < 0 ? L[0] : L.at(-1); // round and round
    if (best) this.focus(best);
  }

  update(rdt) {
    const { input } = this.G,
      s = this.stack.at(-1);
    if (s) {
      const { x, y } = input.nav;
      if (input.device === 'kbm' && !this.keys && (x || y)) this.keys = true;
      if (x && this.cur?._lr) this.cur._lr(x);
      else if ((x || y) && s.inspect) this.next(x || -y);
      else if (x || y) this.step(x, y);
      if (s.tabs) {
        if (input.pressed('tabLeft')) s.tabs(-1);
        else if (input.pressed('tabRight')) s.tabs(1);
      }
      if (
        input.keyHit('Enter') ||
        input.keyHit('Space') ||
        input.keyHit('NumpadEnter') ||
        (input.device === 'pad' && input.pressed('confirm'))
      )
        this.go(this.cur);
      else if (input.pressed('back') || (s.pauseCloses && input.pressed('pause'))) {
        if (s.back) {
          this.G.bus.emit('ui:back', {});
          input.swallow();
          s.back();
        }
      }
    }
    // tooltip: what the mouse rests on, or what the controller has chosen
    if (this.over && !this.over.isConnected) this.over = null;
    this.overT += rdt;
    const busy = this.G.flow?.name === 'fight' && !this.G.time.paused,
      pad = input.device === 'pad' || (this.cur?.classList.contains('focus') && s?.inspect);
    let t = pad
      ? this.cur?.dataset.tip !== undefined
        ? this.cur
        : null
      : this.over && this.overT > (busy ? 0.4 : 0.06)
        ? this.over
        : null;
    if (t && t.offsetParent === null) t = null;
    if (t !== this.shown) {
      this.shown = t;
      if (t) this.place(t);
      setCls(this.tipEl, 'on', !!t);
    }
  }
  place(t) {
    const d = this.tips.get(t)?.();
    if (!d?.title) {
      this.shown = null;
      return;
    }
    setHTML(
      this.tipEl,
      `<div class="hd">${d.icon ? `<span class="${d.cls || ''}">${icon(d.icon)}</span>` : ''}<span class="disp">${d.title}</span></div>${d.text ? `<p>${d.text}</p>` : ''}${d.tags ? `<div class="tg">${d.tags}</div>` : ''}`,
    );
    const r = t.getBoundingClientRect(),
      W = innerWidth,
      H = innerHeight,
      w = this.tipEl.offsetWidth,
      hh = this.tipEl.offsetHeight,
      g = 12;
    let x = r.left + r.width / 2 - w / 2,
      y = r.top - hh - g;
    if (y < 10) y = r.bottom + g;
    if (r.width > W * 0.4) x = r.left;
    x = Math.max(12, Math.min(W - w - 12, x));
    y = Math.max(10, Math.min(H - hh - 10, y));
    this.tipEl.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
}
