// Awaitable tweens and waits on the game's clock. A Tweens object can be cancelled as a whole (scene change):
// every pending promise then rejects with CANCEL, which the flow swallows.
export const CANCEL = Symbol('cancel');
export class Tweens {
  constructor() {
    this.list = [];
  }
  // fn(k, t) with k eased, t not, both 0..1; real:true runs on real time (not slowed, not stopped)
  to(dur, fn, ease = (t) => t, opts = {}) {
    return new Promise((res, rej) => {
      if (dur <= 0) {
        fn(1, 1);
        res();
        return;
      }
      this.list.push({ t: -(opts.delay || 0), dur, fn, ease, res, rej, real: !!opts.real, skip: !!opts.skip });
      if (!opts.delay) fn(ease(0), 0);
    });
  }
  wait(dur, opts) {
    return this.to(dur, () => {}, undefined, opts);
  }
  // finish everything marked skippable right now (player pressed a key)
  skip() {
    for (const w of this.list) if (w.skip) w.t = w.dur;
  }
  update(dt, rdt) {
    const l = this.list;
    if (!l.length) return;
    const done = [];
    for (let i = 0; i < l.length; i++) {
      const w = l[i];
      w.t += w.real ? rdt : dt;
      if (w.t < 0) continue;
      const k = Math.min(1, w.t / w.dur);
      w.fn(w.ease(k), k);
      if (k >= 1) done.push(w);
    }
    if (done.length) {
      this.list = l.filter((w) => !done.includes(w));
      for (const w of done) w.res();
    }
  }
  cancel() {
    const l = this.list;
    this.list = [];
    for (const w of l) w.rej(CANCEL);
  }
}
export const swallow = (p) =>
  p.catch((e) => {
    if (e !== CANCEL) throw e;
  });
