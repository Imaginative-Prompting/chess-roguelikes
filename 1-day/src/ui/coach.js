// The first fights: what your hands can do, top left, never more than three things at once. In the very first seconds only two: move, strike. The dash is there from the moment when time stood still for it (fight/lesson.js); the rest when you know these.
// A line lights up and goes when you have done it often enough, and never comes back.
import { h, setCls, setHTML, keyHTML, keyCap, padCap } from './dom.js';
import { FORM } from './text.js';

const move = (G) => (G.input.device === 'pad' ? padCap(G, 'L') : ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyCap).join(''));
// id, how often until you know it, once for every shape you take?, title, text, when it makes sense
const LINES = [
  ['move', 1.6, false, 'Move', () => ''],
  ['strike', 4, true, 'Strike', (f) => FORM[f].strike],
  ['dash', 3, false, 'Dash', () => 'Nothing hits you while you dash', (s) => s.known.through || s.blind || s.t > 12],
  ['special', 2, true, 'Special', (f) => FORM[f].special, (s) => s.known.dash],
  ['army', 1, false, 'Call your army', () => 'Who can reach this square strikes with you', (s) => s.call && s.known.dash],
  ['brilliant', 1, false, 'Brilliant move', () => 'The clock around you is full', (s) => s.full],
  ['listen', 2, false, 'Listen', () => 'Hear everything around you', (s) => s.blind],
];
export class Coach {
  constructor(ui) {
    this.G = ui.G;
    this.el = h('coach', '', ui.root);
    this.rows = new Map();
    this.n = {};
    this.G.bus.on('input:device', () => {
      for (const r of this.rows.values()) r.dev = null;
    });
  }
  get known() {
    return this.G.settings.get('known') || {};
  }
  learn(k) {
    this.G.settings.set('known', { ...this.known, [k]: 1 });
  }
  stop() {
    for (const r of this.rows.values()) r.e.remove();
    this.rows.clear();
    this.n = {};
    this.t = 0;
    setCls(this.el, 'on', false);
  }
  /** every frame of a fight. s: {form, call, full, blind} */
  frame(dt, s) {
    const { G } = this,
      { input } = G;
    if (G.run?.demo) return;
    const known = (s.known = this.known),
      dev = input.device;
    s.t = this.t = (this.t || 0) + dt;
    setCls(this.el, 'on', true);
    for (const [id, times, each, title, text, when] of LINES) {
      const key = each ? id + ':' + s.form : id;
      let r = this.rows.get(id);
      if (r && r.key !== key) {
        r.e.remove();
        this.rows.delete(id);
        r = null;
      }
      if (known[key] || (when && !when(s) && !r)) {
        if (r && !r.out) {
          r.out = 0.9;
          setCls(r.e, 'did', true);
        }
        if (r && (r.out -= dt) <= 0) {
          r.e.remove();
          this.rows.delete(id);
        }
        continue;
      }
      if (!r) {
        const e = h('co', '<span class="ks"></span><span class="tx"></span>', this.el);
        r = { e, key, dev: null };
        this.rows.set(id, r);
        requestAnimationFrame(() => setCls(e, 'on', true));
      }
      if (r.dev !== dev) {
        r.dev = dev;
        setHTML(r.e.children[0], id === 'move' ? move(G) : keyHTML(G, id));
        setHTML(r.e.children[1], `<b>${title}</b>${text(s.form) ? `<i>${text(s.form)}</i>` : ''}`);
      }
      if (id === 'move') this.n[key] = (this.n[key] || 0) + (Math.hypot(input.move.x, input.move.y) > 0.3 ? dt : 0);
      else if (input.pressed(id)) this.n[key] = (this.n[key] || 0) + 1;
      if ((this.n[key] || 0) >= times) this.learn(key);
    }
  }
}
