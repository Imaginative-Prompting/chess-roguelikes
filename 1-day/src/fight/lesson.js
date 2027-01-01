// The first blow of somebody's life. Time almost stands still, the red shape lies on the floor, and at his feet stands one key.
// He presses it and goes through, and the world runs on: so the first dodge anybody ever makes in this game is a perfect one.
// Then, once, the answer: the enemy has lost his balance, and at HIS feet stands the other key. Whoever finds both by himself never sees any of this.
import { keyHTML } from '../ui/dom.js';

const THINK = 4.5,
  MOMENT = 0.17,
  SLOW = 0.022; // seconds he may think about it (real ones), how long before the blow, how slowly it goes on

export class Lesson {
  constructor(G, sim, o) {
    this.G = G;
    this.sim = sim;
    this.at = o.origin || { x: 0, z: 0 };
    this.now = null;
    this.next = null;
    this.tries = 0;
    this.off = sim.on((e) => this.hear(e));
  }
  static wanted(G, mode) {
    return !mode.auto && !mode.blindfold && !!G.ui?.project && !G.settings?.get('known')?.through;
  }
  learn() {
    const S = this.G.settings;
    S?.set('known', { ...(S.get('known') || {}), through: 1 });
    this.known = true;
  }

  hear(e) {
    const { sim } = this,
      h = sim.hero;
    if (e.t === 'tell' && e.ent?.side === 'b' && !this.known && !this.now && !this.next && this.tries < 3) {
      const T = [e.ent.tele, e.ent.keep, e.ent.tele2].find((q) => q?.live);
      /* (keep, tele2: he comes down in a leap) */ if (T?.live && !T.travels && !h.dash && sim.inTele(T, h.x, h.z, h.r * 0.6))
        this.next = T;
    } else if (e.t === 'dodge' && e.perfect && e.ent === h && !this.known) {
      this.learn();
      this.next = null;
      const f = e.src && !e.src.dead ? e.src : null;
      if (f && !sim.over) this.show('strike', f, 1.5, 0.24);
    } // (a little slower than the slow motion of a perfect dodge, so that this one counts)
    else if (e.t === 'swing' && e.ent === h && this.now?.id === 'strike') this.hide(true);
  }

  show(id, ent, sec, slow) {
    this.hide(false);
    const { G } = this;
    this.now = { id, ent, left: sec, sec, slow, t: 0 };
    G.time.slow(slow, sec * 1000, 0.18);
    const e = (this.el = document.createElement('div'));
    e.className = 'lesson ' + id; // looks: src/ui/ui.css .lesson
    e.innerHTML = `<div class="dark"></div><div class="lk">${keyHTML(G, id)}<b class="disp">${id === 'dash' ? 'Dash through it' : 'Strike now'}</b></div>`;
    G.root.append(e);
    requestAnimationFrame(() => e.classList.add('on'));
    G.bus?.emit('lesson', { id, on: true, x: ent.x + this.at.x, z: ent.z + this.at.z });
  }
  hide(done) {
    const n = this.now;
    if (!n) return;
    this.now = null;
    const e = this.el;
    this.el = null;
    if (e) {
      e.classList.remove('on');
      setTimeout(() => e.remove(), 220);
    }
    if (done) this.G.time.clear();
    this.G.bus?.emit('lesson', { id: n.id, on: false, done });
  }

  /** before the sim takes its step: whoever presses the key must not wait for the slow time */
  update(rdt) {
    const { G, sim } = this,
      h = sim.hero,
      T = this.next;
    if (G.time.paused) return;
    if (T) {
      if (!T.live || h.dash || h.dead || sim.over) this.next = null;
      else if (T.left <= MOMENT) {
        this.next = null;
        if (sim.inTele(T, h.x, h.z, h.r * 0.6)) {
          this.tries++;
          this.show('dash', h, THINK, SLOW);
        }
      }
    }
    const n = this.now;
    if (!n) return;
    n.t += rdt;
    n.left -= rdt;
    if (G.input.pressed(n.id) || sim.over || h.dead || n.ent.dead) {
      this.hide(true);
      return;
    }
    if (n.left <= 0) {
      this.hide(false);
      return;
    }
    // on the far side of the two: above his head when the other one stands below him on the screen, else at his feet
    const O = this.at,
      other = n.ent === h ? this.other() : h,
      p = { ...G.ui.project(n.ent.x + O.x, 0, n.ent.z + O.z) },
      H = innerHeight,
      W = innerWidth,
      up = !!other && G.ui.project(other.x + O.x, 0, other.z + O.z).y > p.y; // (project() always gives back the same object)
    const y = up ? G.ui.project(n.ent.x + O.x, 2.9, n.ent.z + O.z).y - H * 0.075 : p.y + H * 0.06,
      beat = 1 + 0.05 * Math.max(0, Math.sin(n.t * 7));
    if (this.el) {
      this.el.style.transform = `translate(${Math.max(W * 0.14, Math.min(W * 0.86, p.x)).toFixed(1)}px,${Math.max(H * 0.17, Math.min(H * 0.84, y)).toFixed(1)}px)`;
      this.el.lastChild.style.scale = beat.toFixed(3);
    }
  }
  other() {
    const h = this.sim.hero;
    let best = null,
      d = 1e9;
    for (const e of this.sim.ents)
      if (e.side === 'b' && !e.dead) {
        const k = Math.hypot(e.x - h.x, e.z - h.z);
        if (k < d) {
          d = k;
          best = e;
        }
      }
    return best;
  }
  dispose() {
    this.hide(true);
    this.off?.();
  }
}
