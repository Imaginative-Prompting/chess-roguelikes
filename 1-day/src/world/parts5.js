// Parts for everything that comes down when somebody cuts the wrong rope. Same rules as parts.js.
import * as THREE from 'three';
import { at, merge, rbox, cyl, lathe, FINIAL } from './geo.js';
import { tube, hoop, ball, rnd } from './parts.js';

const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  each = (l, f) => l.map(f),
  upto = (n, f) => Array.from({ length: n }, (_, i) => f(i)),
  V3 = (a) => new THREE.Vector3(...a);
/** a rope of two strands along y, from y = 0 down to y = -h */
const twine = (h, r, turns, seg) =>
  merge(
    each(
      [0, PI],
      (p) =>
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            upto(seg + 1, (i) => {
              const k = i / seg,
                a = p + k * turns * TAU;
              return new THREE.Vector3(cos(a) * r * 0.55, -k * h, sin(a) * r * 0.55);
            }),
          ),
          seg * 2,
          r * 0.62,
          5,
        ),
    ),
  );

// ---------------------------------------------------------------- the crowns of light in the palace
const ARMS = 10,
  R1 = 1.7,
  R2 = 0.92,
  Y2 = 0.95,
  TOP = 2.05;
const bead = (p, s, long = 1.5) => {
  const g = new THREE.OctahedronGeometry(s, 0);
  g.scale(1, long, 1);
  g.rotateY(p[0] * 7 + p[2] * 11);
  return g.translate(...p);
};
const strand = (a, b, sag, n, s) =>
  upto(n, (i) => {
    const k = (i + 0.5) / n,
      p = V3(a).lerp(V3(b), k);
    p.y -= sag * 4 * k * (1 - k);
    return bead([p.x, p.y, p.z], s * (0.8 + 0.4 * sin(k * PI)));
  });
/** where its candles are, from the middle */
export const CANDLES = [
  ...upto(ARMS, (i) => [cos((i * TAU) / ARMS) * R1, 0.36, sin((i * TAU) / ARMS) * R1]),
  ...upto(6, (i) => [cos((i * TAU) / 6 + 0.3) * R2, Y2 + 0.32, sin((i * TAU) / 6 + 0.3) * R2]),
];
const candle = (h) =>
    lathe(
      [
        [0, 0],
        [0.034, 0],
        [0.032, h * 0.95],
        [0.02, h],
        [0, h - 0.012],
      ],
      9,
      2,
    ),
  pan = () =>
    lathe(
      [
        [0, 0],
        [0.05, 0.0],
        [0.12, 0.03],
        [0.135, 0.07, 1],
        [0.04, 0.05],
        [0.05, 0.12, 1],
        [0, 0.12],
      ],
      14,
      2,
    );

export const PARTS5 = {
  // ---------------------------------------------------------------- pale rope: this one can be cut. Everywhere, always
  ropeL: ['ropeM', () => twine(8, 0.036, 34, 150)],
  bitt: [
    'timber',
    () =>
      merge([
        at(rbox(0.72, 0.13, 0.62, 0.03), 0, 0.065, 0),
        at(
          lathe(
            [
              [0, 0],
              [0.17, 0, 1],
              [0.17, 0.1],
              [0.13, 0.16],
              [0.125, 0.84],
              [0.16, 0.92, 1],
              [0.17, 1.02],
              [0.12, 1.1],
              [0, 1.12],
            ],
            18,
            3,
          ),
          0,
          0.12,
          0,
        ),
        at(cyl(0.032, 0.032, 0.78, 10), 0, 0.92, 0, 0, 0, PI / 2),
        at(cyl(0.032, 0.032, 0.62, 10), 0, 0.52, 0, 0, 0, PI / 2 + 0.02),
      ]),
  ],
  bittRope: [
    'ropeM',
    () => {
      const p = [],
        q = rnd(8);
      for (let i = 0; i < 9; i++)
        p.push(at(new THREE.TorusGeometry(0.158, 0.026, 6, 20), 0, 0.56 + i * 0.043, 0, PI / 2 + 0.1 * (i % 2 ? 1 : -1), 0, 0));
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? 1 : -1;
        p.push(
          tube(
            [
              [s * 0.17, 0.6 + i * 0.05, 0.12],
              [s * 0.36, 0.86, 0.06],
              [s * 0.36, 1.0, -0.04],
              [-s * 0.1, 0.8 + i * 0.03, -0.15],
            ],
            0.026,
            6,
            14,
          ),
        );
      }
      for (let i = 0; i < 5; i++)
        p.push(
          at(
            new THREE.TorusGeometry(0.2 + q() * 0.07, 0.026, 6, 22),
            0.4 + q() * 0.05,
            0.035 + i * 0.044,
            0.16 + q() * 0.04,
            PI / 2 + (q() - 0.5) * 0.12,
            0,
            0,
          ),
        );
      p.push(
        tube(
          [
            [0.14, 0.94, 0],
            [0.1, 1.1, 0.02],
            [0.0, 1.32, 0],
            [0, 1.6, 0],
          ],
          0.036,
          6,
          12,
        ),
      );
      return merge(p);
    },
  ],

  // ---------------------------------------------------------------- a column in two pieces: the stump stays, this goes
  columnUp: ['carvedO', () => shaftUp(0.72, 5.8)],
  columnTallUp: ['carvedO', () => shaftUp(0.8, 8.4)],
  columnWornUp: ['carvedO', () => shaftUp(0.72, 5.9, true)],
  columnTallWornUp: ['carvedO', () => shaftUp(0.8, 8.2, true)],

  // ---------------------------------------------------------------- the palace
  chandG: [
    'brassO',
    () => {
      const p = [
        hoopY(R1, 0.034, 0, 56),
        hoopY(R1 * 0.985, 0.016, -0.1, 56),
        hoopY(R2, 0.028, Y2, 40),
        hoopY(0.25, 0.03, TOP, 22),
        at(
          lathe(
            [
              [0, -0.5],
              [0.05, -0.48],
              [0.1, -0.4],
              [0.05, -0.3],
              [0.16, -0.22],
              [0.27, -0.06],
              [0.24, 0.08],
              [0.09, 0.2],
              [0.07, 0.42],
              [0.15, 0.56],
              [0.19, 0.72],
              [0.09, 0.88],
              [0.06, 1.12],
              [0.12, 1.26],
              [0.05, 1.44],
              [0.045, 1.86],
              [0.12, 1.98],
              [0.1, 2.1],
              [0.03, 2.18],
              [0, 2.2],
            ],
            26,
            5,
          ),
          0,
          0,
          0,
        ),
        at(new THREE.TorusGeometry(0.075, 0.02, 7, 16), 0, 2.27, 0),
      ];
      for (let i = 0; i < ARMS; i++) {
        const a = (i * TAU) / ARMS;
        p.push(
          at(
            tube(
              [
                [0.18, 0.02, 0],
                [0.52, -0.3, 0],
                [1.02, -0.38, 0],
                [1.46, -0.2, 0],
                [R1, 0.02, 0],
              ],
              0.026,
              7,
              20,
            ),
            0,
            0,
            0,
            0,
            -a,
          ),
          at(
            tube(
              [
                [0.3, -0.1, 0],
                [0.42, 0.1, 0],
                [0.62, 0.12, 0],
                [0.66, -0.04, 0],
                [0.54, -0.08, 0],
              ],
              0.014,
              5,
              14,
            ),
            0,
            0,
            0,
            0,
            -a,
          ),
          at(pan(), cos(a) * R1, 0.03, sin(a) * R1),
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        p.push(
          at(
            tube(
              [
                [0.1, 0.66, 0],
                [0.34, 0.6, 0],
                [0.7, 0.7, 0],
                [R2, Y2, 0],
              ],
              0.021,
              6,
              16,
            ),
            0,
            0,
            0,
            0,
            -a,
          ),
          at(pan(), cos(a) * R2, Y2 + 0.02, sin(a) * R2),
        );
      }
      return merge(p);
    },
  ],
  chandDrops: [
    'crystal',
    () => {
      const p = [];
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14;
        p.push(...strand([cos(a) * 0.25, TOP, sin(a) * 0.25], [cos(a) * R2, Y2, sin(a) * R2], 0.16, 9, 0.034));
      }
      for (let i = 0; i < 24; i++) {
        const a = ((i + 0.5) * TAU) / 24;
        p.push(...strand([cos(a) * R2, Y2, sin(a) * R2], [cos(a) * R1, 0, sin(a) * R1], 0.13, 9, 0.032));
      }
      for (let i = 0; i < 40; i++) {
        const a = ((i + 0.5) * TAU) / 40;
        p.push(bead([cos(a) * R1, -0.17 - (i % 2) * 0.05, sin(a) * R1], 0.038 + (i % 2) * 0.016, 2.2));
      }
      for (let i = 0; i < 18; i++) {
        const a = ((i + 0.5) * TAU) / 18;
        p.push(bead([cos(a) * R2, Y2 - 0.14, sin(a) * R2], 0.036, 2.2));
      }
      for (let i = 0; i < 20; i++) {
        const a = (i * TAU) / 20;
        p.push(...strand([cos(a) * R1, -0.1, sin(a) * R1], [cos(a) * 0.1, -0.46, sin(a) * 0.1], 0.2, 8, 0.032));
      }
      p.push(at(new THREE.IcosahedronGeometry(0.12, 1), 0, -0.62, 0), bead([0, -0.8, 0], 0.05, 2));
      return merge(p);
    },
  ],
  chandCandles: ['wax', () => merge(CANDLES.map(([x, y, z], i) => at(candle(0.2 + (i % 3) * 0.03), x, y - 0.22, z)))],

  // ---------------------------------------------------------------- the opera: he has a face, and he has seen every performance
  moonRim: [
    'gilt',
    () =>
      merge([
        at(hoop(1.3, 0.055, 60), 0, 0, 0, PI / 2),
        at(hoop(1.18, 0.018, 56), 0, 0, 0.035, PI / 2),
        ...upto(16, (i) => at(ball(0.045, 8, 6), cos((i * TAU) / 16) * 1.3, sin((i * TAU) / 16) * 1.3, 0.05)),
      ]),
  ],
  moonBack: [
    'pine',
    () =>
      merge([
        at(cyl(1.27, 1.27, 0.05, 48), 0, 0, -0.045, PI / 2),
        at(rbox(2.36, 0.12, 0.07, 0.01, 1), 0, 0.42, -0.1),
        at(rbox(2.36, 0.12, 0.07, 0.01, 1), 0, -0.42, -0.1),
        at(rbox(0.12, 2.36, 0.07, 0.01, 1), 0, 0, -0.1),
        ...each([-0.72, 0.72], (x) => at(cyl(0.035, 0.035, 0.16, 8), x, 1.1, -0.06)),
      ]),
  ],
  moonRope: [
    'ropeM',
    () =>
      merge(
        each([-1, 1], (s) =>
          tube(
            [
              [s * 0.72, 1.12, -0.04],
              [s * 0.36, 2.0, -0.02],
              [0, 2.9, 0],
            ],
            0.03,
            6,
            10,
          ),
        ),
      ),
  ],

  // ---------------------------------------------------------------- the kitchen: fifty kilos of flour, and whoever printed the sack was thinking of something else
  flour: ['linen', () => sackBody(56, 5)],
  flourNeck: [
    'ropeM',
    () =>
      merge([
        ...upto(5, (i) => at(new THREE.TorusGeometry(0.205, 0.028, 6, 22), 0, 1.8 + i * 0.045, 0, PI / 2 + (i % 2 ? 0.08 : -0.06))),
        tube(
          [
            [0.1, 2.0, 0.17],
            [0.05, 2.3, 0.05],
            [0, 2.62, 0],
          ],
          0.036,
          6,
          10,
        ),
        tube(
          [
            [-0.12, 1.98, -0.15],
            [-0.05, 2.3, -0.04],
            [0, 2.62, 0],
          ],
          0.036,
          6,
          10,
        ),
      ]),
  ],

  flourSpill: ['linen', spill],
  flourRag: ['linen', () => rag(1.75, 1.35, 40, 30)],

  // ---------------------------------------------------------------- the stable
  sling: [
    'ropeM',
    () => {
      const p = [];
      for (const x of [-0.42, 0.42]) {
        p.push(
          tube(
            [
              [x, -0.03, -0.4],
              [x, -0.05, 0],
              [x, -0.03, 0.4],
              [x, 0.62, 0.72],
              [x, 1.22, 0.4],
              [x * 0.6, 1.85, 0.12],
              [0, 2.4, 0],
            ],
            0.03,
            6,
            32,
          ),
        );
        p.push(
          tube(
            [
              [x, -0.03, -0.4],
              [x, 0.62, -0.72],
              [x, 1.22, -0.4],
              [x * 0.6, 1.85, -0.12],
              [0, 2.4, 0],
            ],
            0.03,
            6,
            26,
          ),
        );
      }
      return merge(p);
    },
  ],

  // ---------------------------------------------------------------- the chapel
  bell: [
    'bronze',
    () =>
      lathe(
        [
          [0, 1.3],
          [0.1, 1.32],
          [0.26, 1.29],
          [0.4, 1.19],
          [0.47, 1.02],
          [0.51, 0.72],
          [0.58, 0.42],
          [0.72, 0.17],
          [0.88, 0.02],
          [0.9, 0, 1],
          [0.8, 0.0, 1],
          [0.64, 0.17],
          [0.5, 0.42],
          [0.44, 0.72],
          [0.4, 1.0],
          [0.3, 1.14],
          [0, 1.18],
        ],
        56,
        5,
      ),
  ],
  bellBand: [
    'bronze',
    () =>
      merge([
        ...each(
          [
            [0.905, 0.035],
            [0.742, 0.17],
            [0.595, 0.41],
            [0.49, 0.98],
            [0.475, 1.03],
          ],
          ([r, y]) => at(hoop(r, 0.013, 56), 0, y, 0),
        ),
        ...upto(4, (i) =>
          at(
            tube(
              [
                [0.05, 1.28, 0],
                [0.24, 1.36, 0],
                [0.24, 1.58, 0],
                [0, 1.66, 0],
              ],
              0.042,
              7,
              12,
            ),
            0,
            0,
            0,
            0,
            (i * PI) / 2,
          ),
        ),
        at(cyl(0.03, 0.03, 1.0, 8), 0, 0.7, 0),
        at(ball(0.125, 14, 10), 0, 0.13, 0),
      ]),
  ],
  bellYoke: ['timber', () => merge([at(rbox(1.5, 0.26, 0.3, 0.04), 0, 1.78, 0), at(rbox(0.9, 0.16, 0.24, 0.04), 0, 1.98, 0)])],

  // ---------------------------------------------------------------- the match: somebody has to light them
  rig: [
    'iron',
    () => {
      const p = [],
        L = 2.05;
      for (const [y, z] of [
        [0, -0.17],
        [0, 0.17],
        [0.3, 0],
      ])
        p.push(at(cyl(0.03, 0.03, L * 2, 8), 0, y, z, 0, 0, PI / 2));
      for (let i = 0; i < 9; i++) {
        const x = -L + 0.1 + (i * (2 * L - 0.2)) / 8,
          n = i < 8 ? (2 * L - 0.2) / 8 : 0;
        if (n)
          for (const [z0, y0, z1, y1] of [
            [-0.17, 0, 0, 0.3],
            [0.17, 0, 0, 0.3],
            [-0.17, 0, 0.17, 0],
          ]) {
            const a = i % 2 ? [x, y0, z0] : [x, y1, z1],
              b = i % 2 ? [x + n, y1, z1] : [x + n, y0, z0];
            p.push(tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], 0.013, 5, 2));
          }
        p.push(
          tube(
            [
              [x, 0, -0.17],
              [x, 0.3, 0],
              [x, 0, 0.17],
            ],
            0.012,
            4,
            4,
          ),
        );
      }
      for (let i = 0; i < 5; i++) {
        const x = -1.64 + i * 0.82;
        p.push(
          at(rbox(0.06, 0.24, 0.05, 0.01, 1), x, -0.12, 0),
          at(
            lathe(
              [
                [0.02, 0],
                [0.13, 0.02],
                [0.17, 0.1],
                [0.2, 0.42, 1],
                [0.185, 0.42],
                [0.15, 0.1],
                [0.02, 0.05],
              ],
              18,
              3,
            ),
            x,
            -0.2,
            0.0,
            PI - 0.3,
            0,
            0,
          ),
        );
      }
      return merge(p);
    },
  ],
  rigLamp: [
    'glow',
    () => merge(upto(5, (i) => at(cyl(0.165, 0.165, 0.02, 18), -1.64 + i * 0.82, -0.2 - cos(0.3) * 0.36, sin(0.3) * 0.36, -0.3))),
  ],

  // ---------------------------------------------------------------- the clockwork: a wheel under tension
  wheelStand: [
    'iron',
    () => {
      const p = [];
      for (const s of [-1, 1])
        p.push(
          at(rbox(0.16, 1.62, 0.14, 0.03), -0.36, 0.8, s * 0.32, 0, 0, -0.42),
          at(rbox(0.16, 1.62, 0.14, 0.03), 0.36, 0.8, s * 0.32, 0, 0, 0.42),
          at(cyl(0.17, 0.17, 0.16, 20), 0, 1.5, s * 0.32, PI / 2),
        );
      p.push(at(rbox(1.9, 0.12, 1.0, 0.03), 0, 0.06, 0), at(rbox(0.3, 0.34, 0.6, 0.03), 0.86, 0.28, 0));
      return merge(p);
    },
  ],
  wheelPawl: [
    'brassO',
    () =>
      merge([
        at(rbox(0.1, 0.78, 0.12, 0.03), 0.98, 0.72, 0, 0, 0, 0.42),
        at(ball(0.1, 12, 8), 1.16, 1.12, 0),
        at(cyl(0.07, 0.07, 0.95, 14), 0, 1.5, 0, PI / 2),
      ]),
  ],
};

function hoopY(r, t, y, seg) {
  return at(hoop(r, t, seg), 0, y, 0);
}
/** what falls of a column: its broken end hangs down (worn: the upper end was broken off long ago as well) */
function shaftUp(r, h, worn = false) {
  const y0 = 1.55,
    n = 20,
    g = new THREE.CylinderGeometry(r * 0.86, r * 0.965, h - y0, n * 6, 14, false),
    p = g.attributes.position;
  g.translate(0, (h - y0) / 2 + y0, 0);
  const nz = (x, z) => sin(x * 5.1 + 1.7) * cos(z * 4.3 - 1.7) * 0.5 + sin((x + z) * 11 + 5) * 0.22;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const a = Math.atan2(z, x),
      q = Math.hypot(x, z),
      up = worn ? Math.max(0, (y - h + 2.0) / 2.0) : 0;
    if (q > 0.2) {
      const k = 1 - 0.075 * Math.pow(Math.abs(sin((a * n) / 2)), 0.7);
      x *= k;
      z *= k;
    }
    if (y < y0 + 0.9) y += (1 - (y - y0) / 0.9) * (nz(x, z) * 0.5 + x * 0.3);
    else if (up) y += up * (nz(z, x) * 0.62 + z * 0.32 - (q < 0.2 ? 0.2 : 0));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  if (worn) return merge([g]);
  return merge([
    g,
    at(
      lathe(
        [
          [0, 0],
          [r * 0.9, 0, 1],
          [r * 0.9, 0.06],
          [r * 1.0, 0.12],
          [r * 0.9, 0.18, 1],
          [r * 0.9, 0.24],
          [r * 1.05, 0.34],
          [r * 1.34, 0.52],
          [r * 1.36, 0.6, 1],
          [0, 0.6],
        ],
        40,
        5,
      ),
      0,
      h,
      0,
    ),
    at(rbox(r * 3.0, 0.26, r * 3.0, 0.03), 0, h + 0.72, 0),
    at(
      lathe(
        FINIAL.map(([a, b, c]) => [a * r, b * r, c]),
        36,
        5,
      ),
      0,
      h + 0.85,
      0,
    ),
  ]);
}
/** the empty sack on top of the heap. With `up` only the print on it, a little higher */
export function rag(w, h, a, b, up = 0) {
  const g = new THREE.PlaneGeometry(w, h, a, b).rotateX(-PI / 2),
    p = g.attributes.position,
    rd = (v) => 1 - Math.abs(sin(v));
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      z = p.getZ(i);
    const u = Math.abs(x) / 0.875,
      v = Math.abs(z) / 0.675,
      e = Math.pow(Math.max(u, v), 6),
      f =
        0.085 * Math.pow(rd(x * 2.6 + 0.8 * sin(z * 2.4 + 1) + 0.5), 3) +
        0.06 * Math.pow(rd(z * 3.7 - 1.1 * sin(x * 2.1) + 2.0), 4) +
        0.035 * Math.pow(rd((x + z) * 5.3 + sin(x * 4)), 3) +
        0.012 * sin(x * 13 + z * 5) * sin(z * 11);
    p.setY(i, 0.07 + 0.11 * Math.exp(-(x * x + z * z) / 0.7) + f * (1 - 0.5 * e) - 0.055 * e + up);
    p.setX(i, x * (0.94 + 0.05 * sin(z * 5 + 1)) + 0.05 * e * sin(z * 9));
    p.setZ(i, z * (0.94 + 0.06 * sin(x * 4)) + 0.05 * e * sin(x * 8 + 1));
  }
  g.computeVertexNormals();
  return g;
}
/** flour on the floor: a heap where it burst, thrown out in rays. A field of heights: whatever lies below the floor isn't there, so its edge frays like powder */
function spill() {
  const A = 260,
    B = 44,
    R = 3.8,
    p = [],
    ix = [],
    hs = (x, z) => {
      const v = sin(x * 127.1 + z * 311.7) * 43758.5453;
      return v - Math.floor(v);
    },
    no = (x, z) => {
      const i = Math.floor(x),
        j = Math.floor(z);
      let u = x - i,
        v = z - j;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const a = hs(i, j),
        b = hs(i + 1, j),
        c = hs(i, j + 1),
        d = hs(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  const ray = (a) => {
    const c = cos(a),
      s = sin(a),
      n1 = no(c * 3.1 + 9, s * 3.1 + 9),
      n2 = no(c * 9 + 31, s * 9 + 7),
      n3 = no(c * 24 + 3, s * 24 + 51);
    return 0.26 + 0.5 * n1 * n1 + 0.42 * Math.pow(n2, 3) + 0.34 * Math.pow(n3, 5);
  };
  for (let j = 0; j <= B; j++)
    for (let i = 0; i < A; i++) {
      const a = (i / A) * TAU,
        r = R * Math.pow(j / B, 1.2),
        x = cos(a) * r,
        z = sin(a) * r,
        k = Math.max(0, 1 - r / (ray(a) * 3.6)),
        l = (no(x * 2.2 + 5, z * 2.2 + 5) - 0.5) * 0.9 + (no(x * 6.5, z * 6.5) - 0.5) * 0.55 + (no(x * 17, z * 17) - 0.5) * 0.35;
      p.push(x, 0.1 * Math.exp((-r * r) / 0.7) + 0.052 * k + 0.046 * l * Math.min(1, k * 3 + 0.15) - 0.01 - (k <= 0 ? 0.03 : 0), z);
    }
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const a = j * A + i,
        b = j * A + ((i + 1) % A);
      ix.push(a, b, a + A, b, b + A, a + A);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  let s = 5;
  const rn = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return merge([
    g,
    ...upto(70, () => {
      const a = rn() * TAU,
        d = 1.3 + Math.sqrt(rn()) * 2.9,
        q = 0.02 + rn() * rn() * rn() * 0.12;
      return at(ball(q, 6, 4).scale(1, 0.4, 1), cos(a) * d, 0, sin(a) * d, 0, rn() * 6);
    }),
  ]);
}
const SACK = [
  [0.02, 0],
  [0.42, 0.02],
  [0.66, 0.16],
  [0.76, 0.46],
  [0.74, 0.86],
  [0.62, 1.26],
  [0.4, 1.58],
  [0.215, 1.76],
  [0.18, 1.88],
  [0.21, 1.98],
  [0.34, 2.14],
  [0.3, 2.18],
  [0.05, 2.06],
];
/** a full sack. phi: only a strip of it, a little further out: what is printed on it */
function sackBody(seg, smooth, phi = null) {
  const c = new THREE.SplineCurve(SACK.map((p) => new THREE.Vector2(...p))),
    pts = c.getPoints((SACK.length - 1) * smooth),
    cut = phi ? pts.filter((p) => p.y > 0.24 && p.y < 1.36 && p.x > 0.3) : pts,
    g = phi ? new THREE.LatheGeometry(cut, 26, -phi / 2, phi) : new THREE.LatheGeometry(cut, seg),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.atan2(z, x),
      up = Math.max(0, (y - 1.2) / 0.7),
      k =
        (phi ? 1.008 : 1) *
        (1 +
          0.022 * sin(a * 3 + 1 + y * 1.4) +
          0.014 * sin(a * 7 - y * 5) +
          up * 0.07 * sin(a * 13 + sin(y * 6)) -
          0.02 * Math.max(0, cos(a * 2)) * (y < 0.3 ? 1 : 0));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
export const sackPrint = () => sackBody(0, 5, 1.75);

export function partMats5(S, G) {
  void G;
  return {
    carvedO: S({ name: 'carvedObj', set: 'carved', scale: 3.0, bump: 0.9, space: 'object' }),
    ropeM: S({ name: 'ropeM', set: 'cloth', scale: 0.22, bump: 1.1, space: 'object', tint: 0xe9d7ae, rough: [0.92, 0] }),
    bronze: S({
      name: 'bronze',
      set: 'brass',
      scale: 1.1,
      metalness: 1,
      bump: 0.55,
      space: 'object',
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.33 ) ); sCol = mix( vec3( 0.085, 0.060, 0.032 ), vec3( 0.60, 0.40, 0.175 ), smoothstep( 0.12, 0.62, l ) ); float g = smoothstep( 0.30, 0.12, l ); sCol = mix( sCol, vec3( 0.075, 0.115, 0.085 ), g * 0.55 ); sMetal = 1.0 - 0.6 * g; sRough = clamp( s.rough * 0.9 + 0.08 + g * 0.3, 0.2, 1.0 ); }`,
    }),
    crystal: new THREE.MeshStandardMaterial({
      name: 'crystal',
      color: 0xf2f0ea,
      metalness: 1,
      roughness: 0.03,
      emissive: 0xffc98a,
      emissiveIntensity: 0.1,
      flatShading: true,
    }),
  };
}
