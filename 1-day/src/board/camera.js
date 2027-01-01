// One camera for the whole game. A view is an orbit: what it looks at + yaw, pitch, distance, fov, roll.
// Between two views the distance is blended logarithmically, so a dive from 480 m to 28 m feels like one even fall.
import { lerp, clamp, damp, angleDiff, ease as E } from '../core/math.js';

export const orbit = (tx, ty, tz, yaw, pitch, dist, fov = 30, roll = 0) => ({ tx, ty, tz, yaw, pitch, dist, fov, roll });
export function fromPosTarget(p, t, fov, roll = 0) {
  const dx = p[0] - t[0],
    dy = p[1] - t[1],
    dz = p[2] - t[2],
    dist = Math.hypot(dx, dy, dz) || 1e-3;
  return orbit(t[0], t[1], t[2], Math.atan2(dx, dz), Math.asin(clamp(dy / dist, -1, 1)), dist, fov, roll);
}
export function mix(a, b, k, out = {}) {
  out.tx = lerp(a.tx, b.tx, k);
  out.ty = lerp(a.ty, b.ty, k);
  out.tz = lerp(a.tz, b.tz, k);
  out.yaw = a.yaw + angleDiff(a.yaw, b.yaw) * k;
  out.pitch = lerp(a.pitch, b.pitch, k);
  out.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), k));
  out.fov = lerp(a.fov, b.fov, k);
  out.roll = lerp(a.roll || 0, b.roll || 0, k);
  return out;
}

export class CamRig {
  constructor(G) {
    this.G = G;
    this.cur = orbit(0, 0, 0, 0, 0.9, 480, 30);
    this.src = null;
    this.from = null;
    this.t = 1;
    this.dur = 0;
    this.ease = E.io3;
    this.trauma = 0;
    this.seed = 0;
    this.par = { x: 0, y: 0 };
    this.parallax = 0;
    this.res = null;
    this.kick = { x: 0, y: 0, z: 0 };
  }
  // src: a view or a function(dt) -> view. Returns a promise that resolves when the blend is over.
  set(src, dur = 0, ease = E.io3) {
    if (this.res) {
      this.res();
      this.res = null;
    }
    this.from = { ...this.cur };
    this.src = src;
    this.dur = dur;
    this.t = dur > 0 ? 0 : 1;
    this.ease = ease;
    if (dur <= 0) {
      this.eval(0);
      Object.assign(this.cur, this.last);
      return Promise.resolve();
    }
    return new Promise((r) => {
      this.res = r;
    });
  }
  eval(dt) {
    this.last = typeof this.src === 'function' ? this.src(dt) : this.src;
    return this.last;
  }
  shake(p) {
    this.trauma = Math.min(1, this.trauma + p);
  }
  update(dt, rdt) {
    if (!this.src) return;
    const b = this.eval(dt);
    if (this.t < 1) {
      this.t = Math.min(1, this.t + ((this.G.time.paused ? 0 : rdt) * (this.speed || 1)) / this.dur);
      mix(this.from, b, this.ease(this.t), this.cur);
      if (this.t >= 1 && this.res) {
        const r = this.res;
        this.res = null;
        r();
      }
    } else Object.assign(this.cur, b);
    this.apply(rdt);
  }
  apply(rdt) {
    const { camera } = this.G.view,
      c = this.cur,
      m = this.G.input.mouse,
      time = this.G.time;
    // the board view breathes a little with the mouse
    this.par.x = damp(this.par.x, this.parallax * m.nx, 4, rdt);
    this.par.y = damp(this.par.y, this.parallax * m.ny, 4, rdt);
    const yaw = c.yaw + this.par.x * 0.035,
      pitch = clamp(c.pitch - this.par.y * 0.02, -0.2, 1.55),
      cp = Math.cos(pitch);
    let px = c.tx + Math.sin(yaw) * cp * c.dist,
      py = c.ty + Math.sin(pitch) * c.dist,
      pz = c.tz + Math.cos(yaw) * cp * c.dist;
    camera.position.set(px, py, pz);
    camera.up.set(0, 1, 0);
    camera.lookAt(c.tx, c.ty, c.tz);
    let roll = c.roll || 0;
    const amt = this.G.settings.get('shake');
    this.trauma = Math.max(0, this.trauma - rdt * 1.5);
    if (this.trauma > 0 && amt > 0) {
      const s = this.trauma * this.trauma * amt,
        t = time.rt * 31,
        n = (k) => Math.sin(t * 1.13 + k * 17.7) * 0.6 + Math.sin(t * 2.37 + k * 5.1) * 0.4;
      camera.rotateY(n(1) * s * 0.02);
      camera.rotateX(n(2) * s * 0.02);
      roll += n(3) * s * 0.025;
    }
    if (roll) camera.rotateZ(roll);
    // a window that is narrower than a screen (half a screen, a square one) sees more above and below, never less at the sides
    const need = 1.5 - 0.2 * (this.G.view.modeT || 0),
      fov =
        camera.aspect < need
          ? Math.min(100, (360 / Math.PI) * Math.atan((Math.tan((c.fov * Math.PI) / 360) * need) / camera.aspect))
          : c.fov;
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(); // now, not when the picture is drawn: whatever the interface pins to the world asks before that, and would hang one picture behind (notes/tools/s4/lag.mjs)
    this.G.view.setFocus?.(c.tx, c.ty, c.tz, c.dist);
  }
}
