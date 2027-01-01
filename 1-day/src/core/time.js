// Real time and game time. Hitstop and slow motion live here, nowhere else.
export function createTime() {
  let stop = 0; // seconds of hitstop left
  let slowScale = 1,
    slowLeft = 0,
    slowOut = 0.12;
  return {
    t: 0,
    rt: 0,
    dt: 0,
    rdt: 0,
    scale: 1,
    paused: false,
    warp: 1,
    // freeze everything for a few ms (longest one wins)
    hitstop(ms) {
      stop = Math.max(stop, ms / 1000);
    },
    // slow motion: scale 0..1 for ms, then eases back
    slow(scale, ms, out = 0.12) {
      if (slowLeft <= 0 || scale <= slowScale) {
        slowScale = scale;
        slowLeft = ms / 1000;
        slowOut = out;
      }
    },
    clear() {
      stop = 0;
      slowLeft = 0;
      slowScale = 1;
    },
    get frozen() {
      return stop > 0;
    },
    update(rdt) {
      this.rdt = rdt;
      this.rt += rdt;
      let s = 1;
      if (this.paused) s = 0;
      else if (stop > 0) {
        stop -= rdt;
        s = 0;
      } else if (slowLeft > -slowOut) {
        slowLeft -= rdt;
        s = slowLeft > 0 ? slowScale : slowScale + (1 - slowScale) * Math.min(1, -slowLeft / slowOut);
      }
      this.scale = s;
      this.dt = rdt * s * this.warp;
      this.t += this.dt;
      return this.dt;
    },
  };
}
