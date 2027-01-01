// Parts for the one thing in each room that nobody forgets: the hands, the horse that is not finished, the great book, the cage. Same rules as parts.js.
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe, rough } from './geo.js';
import { tube, hoop, ball, extr, rnd, leg } from './parts.js';
import { tint } from './parts2.js';
import { sculpture, SHADE, white } from './sculpt.js';
import { BITS } from './bits.js';

const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  each = (l, f) => l.map(f),
  upto = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// ---------------------------------------------------------------- the great book. x across, z down the page, y up from the paper; 2.9 m wide when open
export const BOOK = {
  w: 1.42,
  d: 0.96,
  y: (x) => {
    const u = Math.abs(x);
    return 0.055 + 0.215 * (1 - Math.exp(-u * 8.5)) - 0.075 * u;
  },
};
/** both pages, or one of them. side -1 left, 1 right; the picture runs across both */
export function sheetGeo(side) {
  const n = 22,
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const u = Math.pow(i / n, 1.5),
      x = side * u * BOOK.w;
    for (const v of [0, 1]) {
      pos.push(x, BOOK.y(x) + 0.004, (v * 2 - 1) * BOOK.d);
      uv.push(0.5 + side * u * 0.5, 1 - v);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    if (side > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    else idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const blockSide = (s) => {
  const sh = new THREE.Shape(),
    n = 26;
  sh.moveTo(0, 0);
  for (let i = 0; i <= n; i++) {
    const x = Math.pow(i / n, 1.5) * BOOK.w;
    sh.lineTo(s * x, BOOK.y(x));
  }
  sh.lineTo(s * BOOK.w * 0.985, 0);
  sh.closePath();
  return at(new THREE.ExtrudeGeometry(sh, { depth: BOOK.d * 2, bevelEnabled: false }), 0, 0, -BOOK.d);
};

const CAGE = { r: 0.8, h: 2.25, n: 12 };
const flat = (r, y, h = 0.07, t = 0.022, n = 36) =>
  at(
    new THREE.LatheGeometry(
      [
        [r - t, -h / 2],
        [r + t, -h / 2],
        [r + t, h / 2],
        [r - t, h / 2],
        [r - t, -h / 2],
      ].map((p) => new THREE.Vector2(...p)),
      n,
    ),
    0,
    y,
    0,
  );

export const PARTS4 = {
  // ---------------------------------------------------------------- the hall: two hands, one of them already open
  handOpen: ['sculpt', () => sculpture('handOpen')],
  handShut: ['sculpt', () => sculpture('handShut')],
  handBroken: ['sculpt', () => sculpture('handBroken')],
  forearm: [
    'sculpt',
    () => white(at(new THREE.CylinderGeometry(0.1, 0.15, 1.05, 30, 5, true), 0, -0.012, -0.7, PI / 2, 0, 0, [1.1, 1, 0.86])),
  ],
  cuff: [
    'gilt',
    () => {
      const g = lathe(
        [
          [0.112, 0, 1],
          [0.15, 0, 1],
          [0.156, 0.018],
          [0.15, 0.036, 1],
          [0.138, 0.044, 1],
          [0.136, 0.12, 1],
          [0.15, 0.128, 1],
          [0.156, 0.146],
          [0.15, 0.164, 1],
          [0.112, 0.164, 1],
        ],
        40,
        3,
      );
      return at(g, 0, -0.008, -0.2, PI / 2, 0, 0, [1.06, 1, 0.86]);
    },
  ],

  // ---------------------------------------------------------------- the workshop: more than half of it is still wood
  halfHorse: ['carving', () => sculpture('halfHorse')],
  // long side along z; the poles stand at x = +-0.55
  scaffold: [
    'timber',
    () => {
      const p = [],
        W = 2.0,
        D = 0.55;
      for (const x of [-W, W])
        for (const z of [-D, D]) p.push(at(cyl(0.055, 0.06, 4.5, 8), x + (x + z) * 0.012, 2.25, z, 0, 0, (x - z) * 0.006));
      for (const y of [1.55, 3.05]) {
        for (const z of [-D, D]) p.push(at(cyl(0.045, 0.045, 2 * W + 0.7, 7), 0, y - 0.05, z + 0.08, 0, 0, PI / 2 + 0.01));
        for (const x of [-W, 0, W]) p.push(at(cyl(0.04, 0.04, 2 * D + 0.5, 7), x + 0.08, y, 0, PI / 2, 0, 0));
        for (let i = 0; i < 4; i++)
          p.push(
            at(
              rbox(2 * W + 0.5 - ((i * 37) % 5) * 0.08, 0.045, 0.27, 0.01, 1),
              (i % 2) * 0.12 - 0.05,
              y + 0.065,
              -0.42 + i * 0.285,
              0,
              (i - 1.5) * 0.006,
              0,
            ),
          );
      }
      p.push(at(cyl(0.04, 0.04, 4.6, 7), 0, 2.3, D + 0.06, 0, 0, 0.93), at(cyl(0.035, 0.035, 2 * W, 7), 0, 4.0, -D, 0, 0, PI / 2));
      return at(merge(p), 0, 0, 0, 0, PI / 2, 0);
    },
  ],
  scaffoldRope: [
    'linen',
    () => {
      const p = [];
      for (const x of [-2, 2])
        for (const z of [-0.55, 0.55])
          for (const y of [1.5, 3.0])
            for (let i = 0; i < 3; i++)
              p.push(
                at(
                  new THREE.TorusGeometry(0.075, 0.014, 5, 12),
                  x + (x + z) * 0.012,
                  y - 0.03 + i * 0.026,
                  z + 0.03,
                  PI / 2 + 0.25,
                  0,
                  0.3,
                ),
              );
      return at(merge(p), 0, 0, 0, 0, PI / 2, 0);
    },
  ],
  // the same after it has come down: lies towards -x, flat enough to run over
  scaffoldDown: [
    'timber',
    () => {
      const q = rnd(12),
        p = [];
      for (let i = 0; i < 7; i++)
        p.push(
          at(
            cyl(0.05, 0.05, 2.2 + q() * 2.2, 7),
            -2.2 + (q() - 0.5) * 2.4,
            0.06 + (i % 3) * 0.05,
            (q() - 0.5) * 3.4,
            0,
            (q() - 0.5) * 1.5,
            PI / 2,
          ),
        );
      for (let i = 0; i < 7; i++)
        p.push(
          at(
            rbox(1.6 + q() * 1.8, 0.045, 0.27, 0.01, 1),
            -2.0 + (q() - 0.5) * 2.6,
            0.05 + (i % 4) * 0.055,
            (q() - 0.5) * 3.2,
            (q() - 0.5) * 0.06,
            q() * 3.1,
            (q() - 0.5) * 0.07,
          ),
        );
      return merge(p);
    },
  ],

  // ---------------------------------------------------------------- the library: the book that writes itself
  bookStand: [
    'trimWood',
    () => {
      const T = 0.56,
        p = [
          at(rbox(3.35, 0.1, 2.25, 0.03), 0, 1.22, 0, T),
          at(rbox(3.35, 0.16, 0.1, 0.03), 0, 1.22 - sin(T) * 1.1 + 0.09, cos(T) * 1.1 + 0.05, T),
          at(rbox(2.7, 0.2, 0.9, 0.04), 0, 0.1, 0),
          at(rbox(2.3, 0.14, 0.7, 0.04), 0, 0.27, 0),
        ];
      for (const x of [-0.95, 0.95])
        p.push(
          at(
            lathe(
              [
                [0.17, 0],
                [0.19, 0.05, 1],
                [0.12, 0.09],
                [0.1, 0.22],
                [0.16, 0.34],
                [0.17, 0.46],
                [0.1, 0.62],
                [0.13, 0.7, 1],
                [0.13, 0.8],
              ],
              20,
              4,
            ),
            x,
            0.3,
            0.02,
          ),
          at(rbox(0.16, 0.13, 1.7, 0.03), x, 1.13, 0, T),
        );
      for (const s of [-1, 1])
        p.push(
          at(
            extr(
              [
                [-0.8, 0],
                [0.8, 0],
                [0.62, 0.24],
                [0.42, 0.5],
                [0.1, 0.66],
                [-0.34, 1.1],
                [-0.52, 1.16],
                [-0.46, 0.66],
                [-0.62, 0.3],
              ],
              0.09,
              0.02,
            ),
            s * 1.36,
            0.16,
            0,
            0,
            -PI / 2,
            0,
          ),
        );
      p.push(at(rbox(2.6, 0.34, 0.07, 0.02), 0, 0.72, 0));
      return merge(p);
    },
  ],
  bookCover: [
    'leather',
    () =>
      merge([
        ...each([-1, 1], (s) => at(rbox(1.52, 0.05, 2.06, 0.02), s * 0.78, 0.0, 0, 0, 0, s * 0.018)),
        at(rbox(0.22, 0.05, 2.06, 0.02), 0, -0.01, 0),
      ]),
  ],
  bookBrass: [
    'gilt',
    () => {
      const p = [];
      for (const s of [-1, 1])
        for (const t of [-1, 1])
          p.push(
            at(rbox(0.26, 0.075, 0.26, 0.02), s * 1.44, 0.013, t * 0.93, 0, 0, s * 0.018),
            at(ball(0.045, 10, 8), s * 1.44, 0.05, t * 0.93),
          );
      for (const t of [-0.5, 0.5]) p.push(at(rbox(0.16, 0.02, 0.13, 0.006, 1), 1.55, 0.02, t));
      return merge(p);
    },
  ],
  bookBlock: ['pageEdge', () => merge([blockSide(-1), blockSide(1)])],
  bookRibbon: [
    'velvet',
    () => {
      const g = new THREE.PlaneGeometry(0.075, 1.0, 1, 18),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 0.5 - p.getY(i);
        p.setXYZ(
          i,
          p.getX(i) + 0.03 * sin(k * 5),
          k < 0.18 ? -0.03 - 0.0 * k : -0.03 - (k - 0.18) * 0.93,
          0.9 + Math.min(k, 0.18) * 0.7 + 0.02 * sin(k * 9),
        );
      }
      g.computeVertexNormals();
      return g;
    },
  ],

  // ---------------------------------------------------------------- the prison
  cageBody: [
    'iron',
    () => {
      const { r, h, n } = CAGE,
        p = [];
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        p.push(at(rbox(0.06, h, 0.022, 0.006, 1), sin(a) * r, h / 2 + 0.05, cos(a) * r, 0, a, 0));
      }
      for (const y of [0.1, 0.82, 1.55, h]) p.push(flat(r + 0.015, y));
      for (let i = 0; i < n / 2; i++) {
        const a = (i * TAU) / (n / 2);
        p.push(
          at(
            tube(
              [
                [r, 0, 0],
                [r * 0.93, 0.26, 0],
                [r * 0.62, 0.5, 0],
                [r * 0.22, 0.64, 0],
                [0.05, 0.8, 0],
              ],
              0.028,
              6,
              14,
            ),
            0,
            h,
            0,
            0,
            a,
          ),
        );
      }
      p.push(
        at(cyl(r + 0.02, r + 0.02, 0.05, 28), 0, 0.06, 0),
        at(hoop(0.13, 0.03, 18), 0, h + 0.9, 0, PI / 2),
        at(ball(0.075, 12, 8), 0, h + 0.79, 0),
        at(rbox(0.15, 0.2, 0.1, 0.02), 0, 0.95, r + 0.05),
      );
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        for (const y of [0.1, 0.82, 1.55, h]) p.push(at(ball(0.02, 6, 4), sin(a) * (r + 0.04), y, cos(a) * (r + 0.04)));
      }
      return merge(p);
    },
  ],
  // what is left of it on the floor
  cageWreck: [
    'iron',
    () => {
      const { r, n } = CAGE,
        p = [at(cyl(r + 0.02, r + 0.02, 0.05, 28), 0, 0.05, 0, 0.03, 0, 0.02), at(flat(r + 0.02, 0), 0, 0.13, 0)],
        q = rnd(4);
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n,
          l = 0.22 + q() * 0.6,
          bend = 0.7 + q() * 0.8;
        p.push(at(at(rbox(0.06, l, 0.022, 0.006, 1), 0, l / 2, 0), sin(a) * r, 0.1, cos(a) * r, 0, 0, 0));
        void bend;
        if (i % 2)
          p.push(
            at(
              rbox(0.06, 1.3 + q() * 0.6, 0.022, 0.006, 1),
              sin(a) * (r + 0.75),
              0.03 + q() * 0.03,
              cos(a) * (r + 0.75),
              PI / 2,
              0,
              a + q() * 0.9,
            ),
          );
      }
      return merge(p);
    },
  ],
  cageTop: [
    'iron',
    () => {
      const { r, n } = CAGE,
        p = [flat(r + 0.015, 0)];
      for (let i = 0; i < n / 2; i++) {
        const a = (i * TAU) / (n / 2);
        p.push(
          at(
            tube(
              [
                [r, 0, 0],
                [r * 0.93, 0.26, 0],
                [r * 0.62, 0.5, 0],
                [r * 0.22, 0.64, 0],
                [0.05, 0.8, 0],
              ],
              0.028,
              6,
              14,
            ),
            0,
            0,
            0,
            0,
            a,
          ),
        );
      }
      p.push(at(ball(0.075, 12, 8), 0, 0.79, 0));
      return merge(p);
    },
  ],
  chainL: [
    'iron',
    () =>
      merge(
        upto(30, (i) => at(new THREE.TorusGeometry(0.088, 0.024, 6, 12), 0, -0.1 - i * 0.135, 0, 0, i % 2 ? PI / 2 : 0, 0, [0.68, 1, 1])),
      ),
  ],
  beamP: [
    'timber',
    () =>
      merge([
        at(rbox(0.34, 0.34, 6.2, 0.04), 0, 0, 0),
        at(rbox(0.2, 0.2, 2.4, 0.03), 0, -0.8, -2.0, -0.75),
        at(new THREE.TorusGeometry(0.13, 0.035, 8, 18), 0, -0.26, 2.55, 0, PI / 2),
      ]),
  ],
  winch: [
    'timber',
    () =>
      merge([
        ...each([-0.42, 0.42], (x) => at(rbox(0.13, 1.25, 0.42, 0.02), x, 0.62, 0)),
        at(rbox(1.15, 0.12, 0.62, 0.03), 0, 0.06, 0),
        at(cyl(0.15, 0.15, 0.72, 16), 0, 0.92, 0, 0, 0, PI / 2),
      ]),
  ],
  winchIron: [
    'iron',
    () =>
      merge([
        ...upto(8, (i) => at(new THREE.TorusGeometry(0.17, 0.026, 6, 18), -0.24 + i * 0.068, 0.92, 0, 0, PI / 2 + 0.12, 0)),
        at(cyl(0.03, 0.03, 1.15, 8), 0.05, 0.92, 0, 0, 0, PI / 2),
        at(rbox(0.05, 0.46, 0.05, 0.01, 1), 0.62, 0.74, 0.1, 0.5),
        at(cyl(0.028, 0.028, 0.24, 8), 0.73, 0.55, 0.2, 0, 0, PI / 2),
        ...upto(10, (i) =>
          at(rbox(0.06, 0.07, 0.07, 0.01, 1), -0.54, 0.92 + cos((i * TAU) / 10) * 0.21, sin((i * TAU) / 10) * 0.21, (i * -TAU) / 10),
        ),
        at(cyl(0.2, 0.2, 0.05, 20), -0.54, 0.92, 0, 0, 0, PI / 2),
      ]),
  ],
  // door with a hatch: hinge at x = 0, 1.8 wide
  doorFrame: [
    'carved',
    () =>
      merge([
        ...each([-0.16, 1.96], (x) => at(rbox(0.32, 3.25, 0.5, 0.04), x, 1.62, 0.05)),
        at(rbox(2.5, 0.42, 0.56, 0.05), 0.9, 3.36, 0.06),
        at(rbox(2.3, 0.12, 0.8, 0.03), 0.9, 0.05, 0.12),
      ]),
  ],
  doorDark: ['ebony', () => at(box(1.8, 3.15, 0.02), 0.9, 1.6, 0)],
  doorIron: [
    'iron',
    () => {
      const p = [],
        W = 1.78,
        H = 3.08;
      const hole = [0.52, 1.8, 0.76, 0.3],
        A = new THREE.Shape();
      A.moveTo(0, 0);
      A.lineTo(W, 0);
      A.lineTo(W, H);
      A.lineTo(0, H);
      A.closePath();
      const h = new THREE.Path();
      h.moveTo(hole[0], hole[1]);
      h.lineTo(hole[0], hole[1] + hole[3]);
      h.lineTo(hole[0] + hole[2], hole[1] + hole[3]);
      h.lineTo(hole[0] + hole[2], hole[1]);
      h.closePath();
      A.holes.push(h);
      p.push(
        at(
          new THREE.ExtrudeGeometry(A, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 }),
          0,
          0.04,
          0,
        ),
      );
      for (const y of [0.42, 1.52, 2.48]) {
        p.push(at(rbox(W - 0.06, 0.17, 0.05, 0.012, 1), W / 2, y, 0.115));
        for (let i = 0; i < 8; i++) p.push(at(ball(0.03, 8, 6), 0.13 + i * 0.217, y, 0.145));
      }
      for (const [x, y, w, k] of [
        [0.9, 1.75, 0.92, 0.07],
        [0.9, 2.2, 0.92, 0.07],
      ])
        p.push(at(rbox(w, k, 0.07, 0.012, 1), x, y, 0.12));
      for (const x of [0.46, 1.34]) p.push(at(rbox(0.07, 0.5, 0.07, 0.012, 1), x, 1.97, 0.12));
      p.push(at(new THREE.TorusGeometry(0.12, 0.022, 8, 20), 1.56, 1.22, 0.17), at(rbox(0.16, 0.24, 0.04, 0.01), 1.56, 1.32, 0.12));
      return merge(p);
    },
  ],
  hatch: ['iron', () => merge([at(rbox(0.8, 0.34, 0.035, 0.008, 1), 0, 0, 0), at(rbox(0.22, 0.045, 0.06, 0.01, 1), 0, -0.02, 0.04)])],
  eyeball: ['eyeM', () => at(ball(0.055, 14, 10), 0, 0, 0)],
  bunk: [
    'timber',
    () =>
      merge([
        ...upto(4, (i) => at(rbox(2.25, 0.06, 0.225, 0.012, 1), 0, 0.56 + (i % 2) * 0.006, -0.36 + i * 0.238)),
        ...each([-0.95, 0.95], (x) => at(rbox(0.1, 0.1, 1.0, 0.02), x, 0.49, 0)),
        ...each([-1.0, 1.0], (x) => at(rbox(0.09, 0.5, 0.09, 0.015), x, 0.25, 0.42)),
      ]),
  ],
  bunkChain: [
    'iron',
    () => {
      const p = [];
      for (const x of [-1.07, 1.07]) {
        for (let i = 0; i < 21; i++) {
          const k = i / 20;
          p.push(
            at(
              new THREE.TorusGeometry(0.055, 0.014, 5, 10),
              x,
              0.57 + k * 1.09,
              0.44 - k * 1.16,
              -0.817,
              i % 2 ? PI / 2 : 0,
              0,
              [0.7, 1, 1],
            ),
          );
        }
        p.push(at(rbox(0.2, 0.2, 0.06, 0.015), x, 1.66, -0.69));
      }
      return merge(p);
    },
  ],
  blanket: [
    'checkCloth',
    () => {
      const g = new THREE.PlaneGeometry(1.2, 1.55, 26, 34),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          v = p.getY(i) + 0.42;
        let y = 0.005 * sin(x * 7 + v * 3) + 0.004 * sin(v * 9 - x * 4),
          z = v;
        if (v > 0.93) {
          const d = v - 0.93;
          z = 0.93 + 0.05 * Math.min(1, d * 6) + 0.03 * sin(x * 9) * d;
          y -= d * 1.0;
        }
        p.setXYZ(i, x, 0.608 + y, z - 0.45);
      }
      g.rotateX(0);
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        const t = idx[i];
        idx[i] = idx[i + 1];
        idx[i + 1] = t;
      }
      g.computeVertexNormals();
      return g;
    },
  ],
  pillow: [
    'linen',
    () => {
      const g = rough(rbox(0.5, 0.15, 0.72, 0.07, 5), 0.03, 4, 6);
      return at(g, 0, 0.66, 0);
    },
  ],
  bucketP: [
    'timber',
    () =>
      merge([
        lathe(
          [
            [0, 0.02],
            [0.18, 0.02],
            [0.185, 0, 1],
            [0.2, 0],
            [0.26, 0.44, 1],
            [0.24, 0.44],
            [0.19, 0.05],
            [0, 0.05],
          ],
          22,
          2,
        ),
        at(
          lathe(
            [
              [0, 0],
              [0.24, 0, 1],
              [0.24, 0.03, 1],
              [0, 0.035],
            ],
            22,
            1,
          ),
          0,
          0.44,
          0,
        ),
      ]),
  ],
  ringWall: [
    'iron',
    () =>
      merge([
        at(rbox(0.22, 0.22, 0.05, 0.02), 0, 0, 0.03),
        at(new THREE.TorusGeometry(0.11, 0.02, 8, 18), 0, -0.1, 0.09, 0.3),
        ...upto(7, (i) =>
          at(new THREE.TorusGeometry(0.05, 0.014, 5, 10), 0.012 * i, -0.24 - i * 0.075, 0.09, 0, i % 2 ? PI / 2 : 0, 0, [0.7, 1, 1]),
        ),
        at(new THREE.TorusGeometry(0.1, 0.026, 7, 16, TAU * 0.82), 0.09, -0.88, 0.09, 0.2, 0.3),
      ]),
  ],
};
// somebody dragged it for years. It still rolls
BITS.ironBall = {
  geo: () => merge([ball(0.24, 20, 14), at(new THREE.TorusGeometry(0.07, 0.02, 6, 14), 0, 0.27, 0)]),
  mat: 'ironO',
  half: [0.24, 0.24, 0.24],
  up: [0, 1, 2, 4, 5],
  roll: true,
  m: 3.4,
  snd: 'metal',
};
BITS.crumb = {
  geo: () => rough(new THREE.SphereGeometry(0.035, 7, 5), 0.02, 40, 3),
  mat: 'crust',
  half: [0.035, 0.028, 0.035],
  up: [0, 1, 2, 3, 4, 5],
  m: 0.15,
  snd: 'soft',
  tiny: true,
};

const clear = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
export function partMats4(S, G) {
  void G;
  const C = (a, b, c) => ({ value: new THREE.Color(a, b, c) });
  return {
    // a statue somebody found, or that has never been anywhere else. uOld: how much of the ground is still in its hollows
    sculpt: S({
      name: 'sculpt',
      set: 'marbleLight',
      scale: 3.2,
      bump: 0.35,
      sets: { w: 'wear' },
      vertexColors: true,
      uniforms: { uOld: { value: 1 } },
      body: /* glsl */ `{ sCol = mix( sCol, vec3( 0.80, 0.755, 0.66 ), 0.62 ); sRough = mix( 0.34, 0.62, uOld ); ${SHADE}
      Surf w = surfTri( tA_w, tB_w, P / 5.0, N0, 0.0 ); float hol = smoothstep( 0.80, 0.30, shade + 0.22 * ( w.col.b - 0.5 ) ); sCol *= mix( vec3( 1.0 ), vec3( 0.40, 0.35, 0.27 ), hol * ( 0.35 + 0.55 * uOld ) ); float run = smoothstep( 0.45, 0.85, w.col.b ) * smoothstep( 0.6, -0.3, N0.y ); sCol *= 1.0 - 0.42 * uOld * run; sRough += 0.25 * hol; }`,
    }),
    // fresh from the chisel: pale, matt, and pencil lines where nobody has cut yet
    carving: S({
      name: 'carving',
      set: 'oak',
      scale: 1.5,
      bump: 0.5,
      swap: 'yxz',
      vertexColors: true,
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); sCol = mix( vec3( 0.36, 0.205, 0.085 ), vec3( 0.66, 0.455, 0.235 ), smoothstep( 0.008, 0.11, l ) ); sRough = 0.6; ${SHADE} sCol *= mix( vec3( 0.62, 0.42, 0.28 ), vec3( 1.0 ), smoothstep( 0.25, 0.85, shade ) ); }`,
    }),
    pageEdge: S({
      name: 'pageEdge',
      set: 'cloth',
      scale: 0.5,
      bump: 0.0,
      space: 'object',
      body: /* glsl */ `{ float a = 0.5 + 0.5 * sin( P.y * 520.0 + 6.0 * s.h ), b = 0.5 + 0.5 * sin( P.y * 97.0 + s.h * 3.0 ); sCol = vec3( 0.60, 0.50, 0.335 ) * ( 0.66 + 0.24 * a * ( 1.0 - smoothstep( 0.0, 0.012, fwidth( P.y ) ) ) + 0.18 * b ); sRough = 0.92; }`,
    }),
    checkCloth: S({
      name: 'checkCloth',
      set: 'cloth',
      scale: 0.55,
      bump: 0.8,
      space: 'object',
      side: THREE.DoubleSide,
      uniforms: { uKa: C(0.42, 0.37, 0.29), uKb: C(0.085, 0.075, 0.085) },
      body: /* glsl */ `{ vec2 q = P.xz / 0.115; q.y += max( 0.0, 0.60 - P.y ) / 0.115 * step( 0.47, P.z ); float c = mod( floor( q.x + 40.0 ) + floor( q.y + 40.0 ), 2.0 ); vec2 f = abs( fract( q ) - 0.5 ); float st = smoothstep( 0.40, 0.44, max( f.x, f.y ) ) * 0.25; sCol = mix( uKa, uKb, c ) * ( 0.65 + 0.6 * s.h ) * ( 1.0 - st ); sRough = 0.95; }`,
    }),
    printC: new THREE.MeshStandardMaterial({
      name: 'printC',
      map: clear(),
      roughness: 0.95,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    eyeM: new THREE.MeshStandardMaterial({ name: 'eyeM', color: 0x201400, emissive: 0xffb84a, emissiveIntensity: 3.2, roughness: 0.2 }),
  };
}
void tint;
void leg;
void box;
