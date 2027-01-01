// What is laid into, painted on or woven over the floors. 24 m = 2048 px. Three colours: red, green, blue mean what the floor's numbers say (brass / dark / pale stone, or the wools of a carpet).
import * as THREE from 'three';

export const N = 2048,
  U = N / 24,
  R = '#f00',
  D = '#0f0',
  L = '#00f',
  PI = Math.PI;
// a drawing is big: only a few stay in memory, the one that has not been used for longest is drawn over
const POOL = 5,
  slots = [];
let clock = 0;
export function decor(name) {
  if (!DRAW[name]) name = 'plain';
  let s = slots.find((q) => q.name === name);
  if (s) {
    s.t = ++clock;
    return s.tex;
  }
  if (slots.length < POOL) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    s = { c, x: c.getContext('2d'), tex };
    slots.push(s);
  } else s = slots.reduce((a, b) => (a.t < b.t ? a : b));
  const x = s.x;
  x.save();
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#000';
  x.fillRect(0, 0, N, N);
  x.lineJoin = x.lineCap = 'round';
  DRAW[name](x);
  x.restore();
  s.name = name;
  s.t = ++clock;
  s.tex.needsUpdate = true;
  return s.tex;
}
const cx = (f) => (f + 0.5) * 3 * U,
  cy = (r) => (7 - r + 0.5) * 3 * U,
  C = N / 2; // middle of a tile, file/rank
const ring = (x, r, w, col, X = C, Y = C) => {
  x.strokeStyle = col;
  x.lineWidth = w * U;
  x.beginPath();
  x.arc(X, Y, r * U, 0, 7);
  x.stroke();
};
const disc = (x, r, col, X = C, Y = C) => {
  x.fillStyle = col;
  x.beginPath();
  x.arc(X, Y, r * U, 0, 7);
  x.fill();
};
const border = (x) => {
  x.strokeStyle = D;
  x.lineWidth = 0.34 * U;
  x.strokeRect(0.35 * U, 0.35 * U, N - 0.7 * U, N - 0.7 * U);
  x.strokeStyle = R;
  x.lineWidth = 0.05 * U;
  x.strokeRect(0.12 * U, 0.12 * U, N - 0.24 * U, N - 0.24 * U);
  x.strokeRect(0.58 * U, 0.58 * U, N - 1.16 * U, N - 1.16 * U);
};
const star = (x, n, r0, r1, col, rot = 0, X = C, Y = C) => {
  x.fillStyle = col;
  x.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * PI) / n,
      r = (i % 2 ? r0 : r1) * U;
    x[i ? 'lineTo' : 'moveTo'](X + Math.sin(a) * r, Y - Math.cos(a) * r);
  }
  x.closePath();
  x.fill();
};
const poly = (x, pts, w, col) => {
  x.strokeStyle = col;
  x.lineWidth = w * U;
  x.beginPath();
  pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](cx(p[0]), cy(p[1])));
  x.stroke();
};
const rect = (x, w, h, col, X = 0, Y = 0) => {
  x.fillStyle = col;
  x.fillRect(C + (X - w / 2) * U, C + (Y - h / 2) * U, w * U, h * U);
};
const frame = (x, w, h, t, col) => {
  x.strokeStyle = col;
  x.lineWidth = t * U;
  x.lineJoin = 'miter';
  x.strokeRect(C - (w / 2) * U, C - (h / 2) * U, w * U, h * U);
};
const frameAt = (x, X, Y, w, t, col) => {
  x.strokeStyle = col;
  x.lineWidth = t * U;
  x.lineJoin = 'miter';
  x.strokeRect(C + (X - w / 2) * U, C + (Y - w / 2) * U, w * U, w * U);
};
const line = (x, a, b, c, d, w, col) => {
  x.strokeStyle = col;
  x.lineWidth = w * U;
  x.beginPath();
  x.moveTo(C + a * U, C + b * U);
  x.lineTo(C + c * U, C + d * U);
  x.stroke();
};
function crown(x, X, Y, s, col = R) {
  x.fillStyle = col;
  x.beginPath();
  x.moveTo(X - s, Y + s * 0.6);
  x.lineTo(X - s * 1.05, Y - s * 0.5);
  x.lineTo(X - s * 0.5, Y + 0.05 * s);
  x.lineTo(X, Y - s * 0.85);
  x.lineTo(X + s * 0.5, Y + 0.05 * s);
  x.lineTo(X + s * 1.05, Y - s * 0.5);
  x.lineTo(X + s, Y + s * 0.6);
  x.closePath();
  x.fill();
}
function pawn(x, X, Y, s, col, rot = 0) {
  x.save();
  x.translate(X, Y);
  x.rotate(rot);
  x.fillStyle = col;
  x.beginPath();
  x.arc(0, -s * 0.52, s * 0.3, 0, 7);
  x.fill();
  x.beginPath();
  x.moveTo(-s * 0.36, -s * 0.24);
  x.lineTo(s * 0.36, -s * 0.24);
  x.lineTo(s * 0.2, -s * 0.1);
  x.quadraticCurveTo(s * 0.2, s * 0.35, s * 0.5, s * 0.6);
  x.lineTo(s * 0.5, s * 0.8);
  x.lineTo(-s * 0.5, s * 0.8);
  x.lineTo(-s * 0.5, s * 0.6);
  x.quadraticCurveTo(-s * 0.2, s * 0.35, -s * 0.2, -s * 0.1);
  x.closePath();
  x.fill();
  x.restore();
}
/** the head of a horse from the side, 0..1 */
export const HORSE = [
  [0.3, 0.92],
  [0.33, 0.8],
  [0.45, 0.67],
  [0.52, 0.53],
  [0.44, 0.5],
  [0.31, 0.575],
  [0.215, 0.565],
  [0.165, 0.5],
  [0.2, 0.42],
  [0.29, 0.31],
  [0.345, 0.215],
  [0.42, 0.165],
  [0.43, 0.06],
  [0.505, 0.125],
  [0.63, 0.17],
  [0.755, 0.31],
  [0.82, 0.52],
  [0.83, 0.74],
  [0.82, 0.92],
];
function horse(x, X, Y, s, col, cut) {
  const f = (p) => [X + (p[0] - 0.5) * 2 * s, Y + (p[1] - 0.5) * 2 * s];
  x.save();
  smooth(x, [...HORSE, HORSE[0]], f);
  x.closePath();
  x.fillStyle = col;
  x.fill();
  if (cut) {
    x.strokeStyle = cut;
    x.lineCap = 'round';
    x.lineWidth = s * 0.05; // mane, jaw, eye, nostril: thin cuts filled with the other stone
    x.lineWidth = s * 0.036;
    for (const [a, b, c, d] of [
      [0.67, 0.15, 0.575, 0.285],
      [0.79, 0.28, 0.65, 0.4],
      [0.86, 0.42, 0.695, 0.515],
      [0.89, 0.57, 0.71, 0.635],
      [0.9, 0.71, 0.705, 0.76],
    ]) {
      const p = f([a, b]),
        q = f([c, d]);
      x.beginPath();
      x.moveTo(p[0], p[1]);
      x.quadraticCurveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - s * 0.05, q[0], q[1]);
      x.stroke();
    }
    const e = f([0.4, 0.335]),
      n = f([0.225, 0.495]);
    x.fillStyle = cut;
    x.beginPath();
    x.ellipse(e[0], e[1], s * 0.065, s * 0.045, 0.5, 0, 7);
    x.fill();
    x.beginPath();
    x.arc(n[0], n[1], s * 0.032, 0, 7);
    x.fill();
  }
  x.restore();
}
const smooth = (x, P, f) => {
  x.beginPath();
  P.forEach((p, i) => {
    const [a, b] = f(p);
    if (!i) x.moveTo(a, b);
    else {
      const [c, d] = f(P[i - 1]);
      x.quadraticCurveTo(c, d, (a + c) / 2, (b + d) / 2);
      if (i === P.length - 1) x.lineTo(a, b);
    }
  });
};

/** a carpet with a border of little crowns and pawns, a quiet field and a medallion */
function rug(x, w, h) {
  const v = w / 2,
    q = h / 2;
  for (let i = 0; i < w * 9; i++)
    for (const s of [-1, 1]) line(x, -v + 0.05 + i / 9, s * q, -v + 0.05 + i / 9 + Math.sin(i * 7.7) * 0.03, s * (q + 0.32), 0.03, L);
  rect(x, w, h, R);
  frame(x, w - 0.24, h - 0.24, 0.1, L);
  rect(x, w - 0.6, h - 0.6, D);
  frame(x, w - 0.62, h - 0.62, 0.05, L);
  frame(x, w - 2.5, h - 2.5, 0.06, L);
  frame(x, w - 2.74, h - 2.74, 0.05, L);
  rect(x, w - 2.9, h - 2.9, R);
  const bw = w - 1.56,
    bh = h - 1.56,
    step = 0.98;
  for (const [len, f] of [
    [bw, (t, s) => [C + t * U, C + ((s * bh) / 2) * U, s < 0 ? 0 : PI]],
    [bh, (t, s) => [C + ((s * bw) / 2) * U, C + t * U, s < 0 ? -PI / 2 : PI / 2]],
  ]) {
    const n = Math.round((len - 1.2) / step);
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) {
        const [X, Y, a] = f(-(len - 1.2) / 2 + ((len - 1.2) * i) / n, s);
        if (i % 2) pawn(x, X, Y, 0.3 * U, L, a);
        else {
          x.save();
          x.translate(X, Y);
          x.rotate(a);
          star(x, 4, 0.12, 0.38, R, 0, 0, 0);
          star(x, 4, 0.05, 0.19, L, PI / 4, 0, 0);
          x.restore();
        }
      }
  }
  // the field: small diamonds, a different colour in the corners
  const fw = w - 3.1,
    fh = h - 3.1;
  x.save();
  x.beginPath();
  x.rect(C - (fw / 2) * U, C - (fh / 2) * U, fw * U, fh * U);
  x.clip();
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const X = C + ((a * fw) / 2) * U,
      Y = C + ((b * fh) / 2) * U;
    for (let i = 9; i > 0; i--) {
      x.fillStyle = i % 2 ? D : R;
      if (i === 9 || i === 7 || i <= 6) {
        x.beginPath();
        const r = (1.35 + i * 0.13) * U;
        x.ellipse(X, Y, r * 1.25, r, 0, 0, 7);
        x.fill();
      }
    }
    ring(x, 2.42, 0.045, L, X, Y);
  }
  for (let i = -14; i <= 14; i++)
    for (let j = -9; j <= 9; j++) {
      const X = i * 0.62 + (j % 2) * 0.31,
        Y = j * 0.56,
        d = Math.hypot(X / 1.3, Y);
      if (Math.abs(X) > fw / 2 || Math.abs(Y) > fh / 2 || d < 2.35) continue;
      const cr = Math.hypot((fw / 2 - Math.abs(X)) / 1.25, fh / 2 - Math.abs(Y));
      if (cr < 2.65) continue;
      star(x, 4, 0.035, 0.105, D, 0, C + X * U, C + Y * U);
    }
  x.restore();
  for (const [r, col] of [
    [2.15, D],
    [1.92, L],
    [1.86, D],
    [1.35, R],
    [0.62, L],
    [0.55, D],
  ]) {
    x.fillStyle = col;
    x.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * 2 * PI,
        k = r * (1 + 0.075 * Math.cos(a * 16)) * U;
      x[i ? 'lineTo' : 'moveTo'](C + Math.cos(a) * k * 1.3, C + Math.sin(a) * k);
    }
    x.fill();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8;
    star(x, 4, 0.04, 0.17, L, a, C + Math.cos(a) * 1.62 * 1.3 * U, C + Math.sin(a) * 1.62 * U);
  }
  star(x, 8, 0.52, 1.18, L, 0);
  star(x, 8, 0.46, 1.06, R, 0);
  star(x, 8, 0.2, 0.5, L, PI / 8);
}
export const DRAW = {
  plain(x) {
    border(x);
  },
  // the path of a knight over all 64 squares and home again
  tour(x) {
    border(x);
    const T = knightsTour();
    const pts = T.map((s) => [s & 7, s >> 3]);
    pts.push(pts[0]);
    poly(x, pts, 0.042, R);
    for (const p of pts) disc(x, 0.11, R, cx(p[0]), cy(p[1]));
  },
  // eight queens, none of whom can take another
  queens(x) {
    border(x);
    [0, 4, 7, 5, 2, 6, 1, 3].forEach((r, f) => {
      disc(x, 1.05, D, cx(f), cy(r));
      ring(x, 1.05, 0.06, R, cx(f), cy(r));
      crown(x, cx(f), cy(r), 0.62 * U);
    });
  },
  rose(x) {
    border(x);
    disc(x, 7.4, D);
    ring(x, 7.4, 0.08, R);
    star(x, 16, 3.4, 7.0, L);
    star(x, 16, 3.0, 5.6, D, PI / 16);
    ring(x, 3.5, 0.1, R);
    disc(x, 3.0, L);
    star(x, 8, 1.1, 2.9, D);
    star(x, 8, 0.6, 1.5, R, PI / 8);
    ring(x, 7.0, 0.05, R);
  },
  // a round of eight pale stones in the middle of a busy floor: the calm place where the fight is
  salon(x) {
    border(x);
    disc(x, 7.55, D);
    ring(x, 7.55, 0.07, R);
    disc(x, 7.0, L);
    ring(x, 7.0, 0.05, R);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * PI) / 4;
      line(x, Math.cos(a) * 2.6, Math.sin(a) * 2.6, Math.cos(a) * 7, Math.sin(a) * 7, 0.035, D);
    }
    ring(x, 2.6, 0.05, R);
    ring(x, 2.42, 0.035, D);
    horse(x, C, C + 0.05 * U, 1.8 * U, D, L);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) * PI) / 8;
      disc(x, 0.075, R, C + Math.cos(a) * 7.28 * U, C + Math.sin(a) * 7.28 * U);
    }
  },
  compass(x) {
    border(x);
    ring(x, 8.6, 0.5, D);
    ring(x, 8.9, 0.05, R);
    ring(x, 8.3, 0.05, R);
    star(x, 4, 1.7, 8.2, D);
    star(x, 4, 1.5, 5.6, L, PI / 4);
    ring(x, 2.2, 0.08, R);
    star(x, 4, 0.55, 2.1, R);
    for (let i = 0; i < 64; i++) {
      const a = (i * PI) / 32,
        q = i % 8 ? 8.6 : 8.82;
      line(x, Math.cos(a) * 8.38, Math.sin(a) * 8.38, Math.cos(a) * q, Math.sin(a) * q, 0.04, R);
    }
  },
  // the way to the throne
  carpet(x) {
    border(x);
    x.fillStyle = D;
    x.fillRect(C - 3 * U, 0.7 * U, 6 * U, N - 1.4 * U);
    for (const d of [2.9, 2.6]) for (const s of [-1, 1]) line(x, s * d, -11.3, s * d, 11.3, 0.07, R);
    for (let i = 0; i < 6; i++) crown(x, C, (2.6 + i * 3.76) * U, 0.8 * U);
  },
  diag(x) {
    border(x);
    for (const s of [-1, 1]) {
      line(x, -11 * s, -11, 11 * s, 11, 0.7, D);
      for (const d of [-0.5, 0.5]) line(x, (-11 + d) * s, -11 - d, (11 + d) * s, 11 - d, 0.05, R);
    }
    disc(x, 2.4, L);
    ring(x, 2.4, 0.09, R);
    star(x, 8, 1.0, 2.2, D);
  },
  // wool
  rugA(x) {
    rug(x, 14.6, 10.2);
  },
  // a round board: four rings of sixteen
  round(x) {
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * 2 * PI;
      line(x, Math.cos(a) * 6.7, Math.sin(a) * 6.7, Math.cos(a) * 7.0, Math.sin(a) * 7.0, 0.035, L);
    }
    disc(x, 6.75, R);
    ring(x, 6.55, 0.08, L);
    ring(x, 6.1, 0.62, D);
    for (let i = 0; i < 24; i++) {
      const a = (i * PI) / 12;
      pawn(x, C + Math.cos(a) * 6.1 * U, C + Math.sin(a) * 6.1 * U, 0.27 * U, L, a + PI / 2);
    }
    ring(x, 5.65, 0.06, L);
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 16; i++) {
        if ((i + k) % 2) continue;
        const r0 = 1.9 + k * 0.92,
          r1 = r0 + 0.92,
          a = (i * PI) / 8;
        x.fillStyle = D;
        x.beginPath();
        x.arc(C, C, r1 * U, a, a + PI / 8);
        x.arc(C, C, r0 * U, a + PI / 8, a, true);
        x.fill();
      }
    for (let k = 0; k < 5; k++) ring(x, 1.9 + k * 0.92, 0.035, L);
    disc(x, 1.7, D);
    star(x, 8, 0.75, 1.55, L);
    star(x, 8, 0.6, 1.3, R);
    disc(x, 0.42, L);
  },
  runner(x) {
    x.fillStyle = R;
    x.fillRect(C - 2.1 * U, 0, 4.2 * U, N);
    for (const s of [-1, 1]) {
      line(x, s * 1.92, -12, s * 1.92, 12, 0.07, L);
      line(x, s * 1.66, -12, s * 1.66, 12, 0.24, D);
      line(x, s * 1.4, -12, s * 1.4, 12, 0.05, L);
    }
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) star(x, 4, 0.035, 0.09, L, 0, C + s * 1.66 * U, (0.46 + i * 0.93) * U);
  },
  // paint and tape on a stage: marks where they have to stand, a trap door, an old board somebody painted for a scene with living pieces
  marks(x) {
    x.globalAlpha = 0.6;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) rect(x, 1.5, 1.5, L, (i - 3.5) * 1.5, (j - 3.5) * 1.5);
    frame(x, 12.2, 12.2, 0.1, L);
    x.globalAlpha = 1;
    for (const [a, b, r] of [
      [-4.6, 2.2, 0.2],
      [3.9, -2.7, -0.1],
      [0.4, 4.1, 0.1],
      [6.9, 5.9, 0.4],
      [-7.2, -5.2, 0.5],
      [7.8, -7.4, 0],
    ]) {
      const c = Math.cos(r + PI / 4) * 0.34,
        s = Math.sin(r + PI / 4) * 0.34;
      x.lineCap = 'butt';
      line(x, a - c, b - s, a + c, b + s, 0.1, R);
      line(x, a + s, b - c, a - s, b + c, 0.1, R);
    }
    x.setLineDash([0.4 * U, 0.22 * U]);
    ring(x, 9.6, 0.09, R);
    x.setLineDash([]);
  },
  // chalk: how to turn a block into a horse
  chalk(x) {
    x.strokeStyle = L;
    x.lineWidth = 0.055 * U;
    const k = 9.6,
      f = ([a, b]) => [C + (a - 0.5) * k * U, C + (b - 0.52) * k * U];
    smooth(x, HORSE, f);
    x.stroke();
    x.lineWidth = 0.02 * U;
    x.globalAlpha = 0.65;
    for (const [a, b, r] of [
      [0.6, 0.34, 0.21],
      [0.255, 0.49, 0.1],
      [0.49, 0.31, 0.115],
      [0.66, 0.7, 0.3],
    ]) {
      x.beginPath();
      x.arc(...f([a, b]), r * k * U, 0, 7);
      x.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      x.beginPath();
      x.moveTo(...f([t, 0.0]));
      x.lineTo(...f([t, 1.0]));
      x.moveTo(...f([0, t]));
      x.lineTo(...f([1, t]));
      x.stroke();
    }
    x.globalAlpha = 1;
    x.lineWidth = 0.05 * U;
    x.beginPath();
    x.arc(...f([0.375, 0.335]), 0.022 * k * U, 0, 7);
    x.stroke();
    line(x, -4.8, 5.4, 4.8, 5.4, 0.03, L);
    for (const s of [-4.8, 4.8]) line(x, s, 5.2, s, 5.6, 0.03, L);
    x.fillStyle = L;
    x.font = `${0.62 * U}px "La Belle Aurore", cursive`;
    x.textAlign = 'center';
    x.fillText('1 : 1', C, C + 6.2 * U);
    x.save();
    x.translate(C + 6.8 * U, C - 1.8 * U);
    x.rotate(-0.12);
    x.fillText('ears!', 0, 0);
    x.restore();
    line(x, 5.4, -2.3, 0.2, -4.0, 0.035, L);
  },
  // the face of the clock you are in
  dial(x) {
    ring(x, 9.9, 0.1, R);
    ring(x, 8.1, 0.05, R);
    ring(x, 9.55, 0.3, D);
    x.fillStyle = R;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `600 ${1.55 * U}px Marcellus, Georgia, serif`;
    'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((n, i) => {
      x.save();
      x.translate(C, C);
      x.rotate((i * PI) / 6);
      x.translate(0, -8.82 * U);
      x.fillText(n, 0, 0);
      x.restore();
    });
    for (let i = 0; i < 60; i++) {
      const a = (i * PI) / 30,
        q = i % 5 ? 7.86 : 7.62;
      line(x, Math.cos(a) * 8.05, Math.sin(a) * 8.05, Math.cos(a) * q, Math.sin(a) * q, i % 5 ? 0.04 : 0.11, R);
    }
    ring(x, 1.5, 0.09, R);
    star(x, 12, 1.0, 1.4, D);
    disc(x, 0.5, R);
  },
  // king side
  castle(x) {
    border(x);
    for (const s of [-1, 1]) {
      ring(x, 2.35, 0.55, D, C + s * 4.1 * U);
      ring(x, 2.68, 0.07, R, C + s * 4.1 * U);
      ring(x, 2.02, 0.07, R, C + s * 4.1 * U);
    }
    rect(x, 1.7, 0.55, D);
    for (const s of [-1, 1]) line(x, -0.85, s * 0.3, 0.85, s * 0.3, 0.07, R);
    for (const [a, b] of [
      [-9.7, -9.7],
      [9.7, -9.7],
      [-9.7, 9.7],
      [9.7, 9.7],
    ]) {
      rect(x, 1.5, 1.5, D, a, b);
      frameAt(x, a, b, 1.5, 0.06, R);
      for (let i = -1; i < 2; i++) rect(x, 0.3, 0.45, R, a + i * 0.5, b - 0.35);
      rect(x, 1.3, 0.55, R, a, b + 0.12);
    }
  },
  // the sun is rising: thirty-two rays and sixteen men on each side
  sunburst(x) {
    border(x);
    ring(x, 10.2, 0.05, R);
    ring(x, 10.0, 0.05, R);
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16;
      pawn(x, C + Math.sin(a) * 9.25 * U, C - Math.cos(a) * 9.25 * U, 0.52 * U, i % 2 ? R : D, a);
    }
    ring(x, 8.5, 0.05, R);
    star(x, 32, 5.1, 8.2, D);
    star(x, 32, 5.1, 7.9, L, PI / 32);
    star(x, 16, 3.4, 5.6, R, 0);
    star(x, 16, 3.3, 5.3, L, 0);
    ring(x, 3.1, 0.07, R);
    disc(x, 2.9, D);
    star(x, 8, 1.3, 2.7, L);
    star(x, 8, 1.15, 2.35, D);
    crown(x, C, C, 0.85 * U, R);
  },
  // the long diagonals, and what lies under them
  chapel(x) {
    for (const s of [-1, 1])
      for (const [d, w, c] of [
        [0, 0.62, D],
        [0.48, 0.05, R],
        [-0.48, 0.05, R],
      ])
        line(x, (-11 + d) * s, -11 - d, (11 + d) * s, 11 - d, w, c);
    disc(x, 2.7, L);
    ring(x, 2.7, 0.09, R);
    ring(x, 2.35, 0.05, R);
    star(x, 4, 0.75, 2.25, D);
    star(x, 4, 0.62, 1.7, R, PI / 4);
    star(x, 4, 0.5, 1.4, L, PI / 4);
    for (const [a, b] of [
      [0, -7.4],
      [0, 7.4],
      [-7.4, 0],
      [7.4, 0],
    ]) {
      ring(x, 1.5, 0.06, R, C + a * U, C + b * U);
      star(x, 4, 0.42, 1.3, D, PI / 4, C + a * U, C + b * U);
    }
  },
  // what they wear off with their bases in a hundred years, and a price
  baize(x) {
    x.globalAlpha = 0.3;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        r = 2.5 + (((i * 7919) % 83) / 83) * 8.5,
        X = C + Math.cos(a) * r * U,
        Y = C + Math.sin(a) * r * U,
        q = 0.9 + (((i * 31) % 17) / 17) * 1.0;
      ring(x, q, 0.16, D, X, Y);
    }
    x.globalAlpha = 1;
    for (const s of [-1, 1]) {
      line(x, -11.6, s * 11.4, 11.6, s * 11.4, 0.05, R);
      line(x, s * 11.4, -11.6, s * 11.4, 11.6, 0.05, R);
    }
  },
  // yellow and black tape: where the cables run
  lanes(x) {
    for (const s of [-1, 1]) {
      rect(x, 0.16, 24, R, s * 5.4, 0);
      for (let i = 0; i < 64; i++) line(x, s * 5.4 - 0.08, -12 + i * 0.375, s * 5.4 + 0.08, -11.88 + i * 0.375, 0.09, D);
    }
    rect(x, 10.6, 0.16, R, 0, -7.6);
    for (let i = 0; i < 28; i++) line(x, -5.3 + i * 0.375, -7.68, -5.18 + i * 0.375, -7.52, 0.09, D);
  },
  // every tenth crossed out: somebody counts
  tally(x) {
    x.lineCap = 'round';
    let n = 0;
    for (let r = 0; r < 2; r++)
      for (let g = 0; g < 5; g++) {
        const X = -7.4 + g * 3.1 + (r % 2) * 0.5,
          Y = -1.7 + r * 3.4;
        for (let i = 0; i < 4; i++) {
          if (n >= 49) break;
          line(
            x,
            X + i * 0.42 + Math.sin(n * 3.1) * 0.05,
            Y - 0.75 + Math.sin(n * 1.7) * 0.08,
            X + i * 0.42 + Math.cos(n * 2.3) * 0.07,
            Y + 0.75,
            0.085,
            L,
          );
          n++;
        }
        if (n < 49) {
          line(x, X - 0.28, Y + 0.52, X + 1.52, Y - 0.5, 0.085, L);
          n++;
        }
      }
  },
};
function knightsTour() {
  // Warnsdorff's rule, closed by search over starting squares
  const D8 = [
      [1, 2],
      [2, 1],
      [2, -1],
      [1, -2],
      [-1, -2],
      [-2, -1],
      [-2, 1],
      [-1, 2],
    ],
    nb = (s) =>
      D8.map(([a, b]) => [(s & 7) + a, (s >> 3) + b])
        .filter(([f, r]) => f >= 0 && f < 8 && r >= 0 && r < 8)
        .map(([f, r]) => r * 8 + f);
  for (let k = 0; k < 4000; k++) {
    const seen = new Set(),
      p = [];
    let s = k % 64,
      z = k * 7919 + 1;
    const rnd = () => (z = (z * 48271) % 2147483647) / 2147483647;
    for (;;) {
      seen.add(s);
      p.push(s);
      const n = nb(s).filter((q) => !seen.has(q));
      if (!n.length) break;
      let best = null,
        bd = 99;
      for (const q of n) {
        const d = nb(q).filter((u) => !seen.has(u)).length + rnd() * 0.9;
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      s = best;
    }
    if (p.length === 64 && nb(p[63]).includes(p[0])) return p;
  }
  return [0];
}
