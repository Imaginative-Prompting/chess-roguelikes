// What the key light has to pass before it reaches the room: a window with bars, leaves in front of it, coloured glass.
// A picture on a wall far away; every surface and the light in the air look up what falls on them (patch.js: gWindow).
import * as THREE from 'three';
import { U } from './patch.js';

const cv = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export const rnd = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** soft copy of a canvas: a sharp picture would need a filter for every pixel on the floor */
const soft = (c, px) => {
  const d = cv(c.width, c.height),
    x = d.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, d.width, d.height);
  x.filter = `blur(${px}px)`;
  x.drawImage(c, 0, 0);
  return d;
};
/** old glass is not flat: it gathers the light here and there */
export function wavy(x, X, Y, w, h, R, base = 226) {
  x.save();
  x.beginPath();
  x.rect(X, Y, w, h);
  x.clip();
  x.fillStyle = `rgb(${base},${base},${base})`;
  x.fillRect(X, Y, w, h);
  for (let i = 0; i < 7; i++) {
    const cx = X + R() * w,
      cy = Y + R() * h,
      r = (0.2 + R() * 0.5) * Math.max(w, h),
      g = x.createRadialGradient(cx, cy, 0, cx, cy, r),
      up = R() > 0.45;
    g.addColorStop(0, up ? 'rgba(255,255,255,.34)' : 'rgba(150,150,150,.30)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(X, Y, w, h);
  }
  x.restore();
}
const DRAW = {
  // tall window: two wings, small panes, round at the top. y up in the texture = up in the wall
  sash() {
    const n = 1024,
      c = cv(n),
      x = c.getContext('2d'),
      R = rnd(7);
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    const L = 96,
      W = n - 2 * L,
      T = 40,
      B = n - 40,
      r = W / 2;
    x.save();
    x.beginPath();
    x.moveTo(L, B);
    x.lineTo(L, T + r * 0.62);
    x.ellipse(n / 2, T + r * 0.62, r, r * 0.62, 0, Math.PI, 0);
    x.lineTo(n - L, B);
    x.closePath();
    x.clip();
    const cols = [L, L + W * 0.23, L + W * 0.46, L + W * 0.54, L + W * 0.77, L + W],
      rows = 4,
      ph = (B - T) / rows,
      bar = 25;
    for (const i of [0, 1, 3, 4])
      for (let j = 0; j < rows; j++) wavy(x, cols[i] + bar / 2, T + j * ph + bar / 2, cols[i + 1] - cols[i] - bar, ph - bar, R);
    x.restore();
    return soft(c, 6);
  },
  // narrow slits with iron bars: ruins, prison
  bars() {
    const n = 512,
      c = cv(n),
      x = c.getContext('2d'),
      R = rnd(3);
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    x.save();
    x.beginPath();
    x.moveTo(60, n - 30);
    x.lineTo(60, 190);
    x.quadraticCurveTo(80, 60, n / 2, 26);
    x.quadraticCurveTo(n - 80, 60, n - 60, 190);
    x.lineTo(n - 60, n - 30);
    x.closePath();
    x.clip();
    wavy(x, 0, 0, n, n, R, 238);
    x.fillStyle = '#000';
    for (let i = 1; i < 5; i++) x.fillRect(60 + i * 78.4 - 8, 0, 16, n);
    for (const y of [170, 330]) x.fillRect(0, y, n, 13);
    x.restore();
    return soft(c, 6);
  },
  // the window of the room in which the board stands, seen by somebody who is as small as a coin: one pane lights a whole square, a bar is as wide as a street
  grand() {
    const n = 512,
      c = cv(n),
      x = c.getContext('2d'),
      R = rnd(5),
      p = n * 0.32,
      b = n * 0.05;
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) wavy(x, n * 0.02 + i * p + b / 2, n * 0.02 + j * p + b / 2, p - b, p - b, R, 234);
    return soft(c, 4);
  },
  // a follow spot: hard edge, a little brighter in the middle, a trace of its lens
  follow() {
    const n = 256,
      c = cv(n),
      x = c.getContext('2d'),
      g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (const [t, v] of [
      [0, 255],
      [0.55, 235],
      [0.8, 214],
      [0.86, 226],
      [0.885, 90],
      [0.93, 14],
      [0.97, 0],
      [1, 0],
    ])
      g.addColorStop(t, `rgb(${v},${Math.round(v * 0.98)},${Math.round(v * 0.95)})`);
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
    return c;
  },
  open() {
    const c = cv(8),
      x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 8, 8);
    return c;
  },
};
/** leaves on twigs, a tile. White = light */
function leaves() {
  const n = 512,
    c = cv(n),
    x = c.getContext('2d'),
    R = rnd(21);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, n, n);
  x.fillStyle = x.strokeStyle = '#000';
  const put = (f) => {
    for (const a of [-n, 0, n])
      for (const b of [-n, 0, n]) {
        x.save();
        x.translate(a, b);
        f();
        x.restore();
      }
  };
  for (let t = 0; t < 17; t++) {
    let px = R() * n,
      py = R() * n,
      a = R() * 6.28;
    const pts = [[px, py]],
      lv = [];
    for (let i = 0; i < 9; i++) {
      a += (R() - 0.5) * 0.7;
      px += Math.cos(a) * 17;
      py += Math.sin(a) * 17;
      pts.push([px, py]);
      for (const s of [-1, 1]) if (R() > 0.18) lv.push([px, py, a + s * (0.7 + R() * 0.5), 17 + R() * 15]);
    }
    put(() => {
      x.lineWidth = 3;
      x.beginPath();
      pts.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v)));
      x.stroke();
      for (const [u, v, b, l] of lv) {
        x.save();
        x.translate(u, v);
        x.rotate(b);
        x.beginPath();
        x.moveTo(0, 0);
        x.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0);
        x.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0);
        x.fill();
        x.restore();
      }
    });
  }
  const d = cv(n),
    y = d.getContext('2d');
  y.filter = 'blur(3px)';
  for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) y.drawImage(c, a, b);
  return d;
}
const made = {};
const tex = (c, wrap) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 2;
  return t;
};
/** add a picture of your own (stained glass): name, () => canvas. Black at its edge = wall */
export const addWindow = (name, draw) => {
  DRAW[name] ||= draw;
};
/** a window that is drawn anew all the time (world/play.js) */
export const liveWindow = (name, t) => {
  made[name] = t;
};
export const windowTexture = (name) => (made[name] ||= tex((DRAW[name] || DRAW.open)(), false));

const N = new THREE.Vector3(),
  A = new THREE.Vector3();
/** the two planes of a window w under a sun s: what turns a place in the world into a place in its picture */
function planes(w, s, a, b) {
  if (w.n === 'sun') N.set(s.x, 0, s.z).normalize();
  else N.set(w.n[0], 0, w.n[1]).normalize();
  const ns = Math.max(0.12, N.dot(s));
  A.set(N.z, 0, -N.x);
  const as = A.dot(s) / ns,
    us = s.y / ns,
    o = w.o || [0, 0, 0],
    wh = w.fl ? w.fl * us : w.h;
  a.set((A.x - N.x * as) / w.w, 0, (A.z - N.z * as) / w.w, 0);
  b.set((-N.x * us) / wh, 1 / wh, (-N.z * us) / wh, 0);
  a.w = 0.5 - (a.x * o[0] + a.z * o[2]);
  b.w = 0.5 - (b.x * o[0] + b.y * o[1] + b.z * o[2]);
  return wh / us;
}
/** the middles of the panes of `sash`, and how far the window has to move so that the nearest of them lies on the place p: [u, v] */
const PANE_U = [0.187, 0.374, 0.626, 0.813],
  PANE_V = [0.154, 0.385, 0.615, 0.846],
  pa = new THREE.Vector4(),
  pb = new THREE.Vector4(),
  ps = new THREE.Vector3();
export function toPane(w, sun, p) {
  if (w?.tex !== 'sash') return null;
  ps.set(...sun).normalize();
  const long = planes(w, ps, pa, pb),
    u = pa.x * p[0] + pa.z * p[2] + pa.w,
    v = pb.x * p[0] + pb.y * p[1] + pb.z * p[2] + pb.w;
  let best = null,
    d0 = 1e9;
  for (const i of PANE_U)
    for (const j of PANE_V) {
      if (j > 0.8 && Math.abs(i - 0.5) > 0.3) continue;
      /* (round at the top: the outer ones are cut) */ const d = Math.hypot((i - u) * w.w, (j - v) * long);
      if (d < d0) {
        d0 = d;
        best = [i - u, j - v];
      }
    }
  return best;
}
/** w: { tex, n: [x, z] the wall's direction ('sun': square to the light), o: [x, y, z] the place where the middle of the window's light falls, w, h: its size (m) (fl instead of h: its length as it lies on the floor), k: strength 0..1, leaves 0..1, tile: leaf tiles across the window, all: 1 = leaves everywhere }
 *  f: fade, s: direction to the sun (unit length), move: [u, v, how much 0..1] moved by that (toPane) */
export function setWindow(w, s, f = 1, move = null) {
  const P = U.gWinP.value;
  if (!w || !(w.k * f > 0.002)) {
    P.x = 0;
    return;
  }
  const a = U.gWinU.value,
    b = U.gWinV.value;
  planes(w, s, a, b);
  const q = move ? move[2] : 0;
  if (q) {
    a.w += move[0] * q;
    b.w += move[1] * q;
  }
  P.set(w.k * f, (w.leaves || 0) * (1 - 0.6 * q), w.tile || 1.6, w.all || 0);
  U.gWin.value = windowTexture(w.tex || 'open');
  if (w.leaves) U.gLeaf.value = made.leaf ||= tex(leaves(), true);
}
U.gWin.value = windowTexture('open');
U.gLeaf.value = U.gWin.value;
