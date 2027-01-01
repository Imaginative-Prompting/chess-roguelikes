// More parts: palace, castle, garden, chapel, the inside of a clock. Same rules as parts.js: metres, y = 0 is the floor, one draw call per kind.
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe, rough, FINIAL } from './geo.js';
import { tube, hoop, ball, extr, rnd } from './parts.js';
import { bush, leafy, statueLow } from './blocks.js';

const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos;
const ringOf = (n, f, a0 = 0) => Array.from({ length: n }, (_, i) => f(a0 + (i * TAU) / n, i));
const merlons = (r, n, w, h, d, y) => ringOf(n, (a) => at(rbox(w, h, d, 0.04, 1), cos(a) * r, y + h / 2, sin(a) * r, 0, -a + PI / 2, 0));

/** a gear standing up, its middle at the origin, turning round z */
const wheel = (r, t, n, spokes, hole = 0.62, tooth = 0.085) => {
  const s = new THREE.Shape(),
    R = r,
    r0 = r - tooth * r * 1.1;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      d = TAU / n;
    for (const [k, q] of [
      [0, r0],
      [0.18, r0],
      [0.3, R],
      [0.62, R],
      [0.74, r0],
    ])
      s[i || k ? 'lineTo' : 'moveTo'](cos(a + d * k) * q, sin(a + d * k) * q);
  }
  s.closePath();
  const ri = r * hole,
    rh = r * 0.2;
  for (let i = 0; i < spokes; i++) {
    const d = TAU / spokes,
      a = i * d,
      g = (0.075 * r) / ri,
      g2 = (0.075 * r) / rh,
      p = new THREE.Path();
    p.absarc(0, 0, ri, a + g, a + d - g, false);
    const c = a + d / 2;
    p.lineTo(cos(a + d - Math.min(g2, d * 0.42)) * rh, sin(a + d - Math.min(g2, d * 0.42)) * rh);
    p.absarc(0, 0, rh, a + d - Math.min(g2, d * 0.42), a + Math.min(g2, d * 0.42), true);
    p.closePath();
    s.holes.push(p);
    void c;
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: t,
    bevelEnabled: true,
    bevelThickness: 0.02 * r,
    bevelSize: 0.012 * r,
    bevelSegments: 1,
    curveSegments: 10,
  });
  g.translate(0, 0, -t / 2);
  return merge([
    g,
    at(cyl(rh * 0.9, rh * 0.75, t * 1.9, 24), 0, 0, 0, PI / 2),
    at(cyl(rh * 0.42, rh * 0.42, t * 2.6, 16), 0, 0, 0, PI / 2),
    at(new THREE.TorusGeometry(ri * 1.13, r * 0.012, 6, 48), 0, 0, t / 2 + 0.02 * r),
  ]);
};

export const PARTS2 = {
  // ---------------------------------------------------------------- the palace
  palShaft: [
    'marble',
    () =>
      at(
        lathe(
          [
            [0.6, 0, 1],
            [0.605, 0.05],
            [0.61, 1.6],
            [0.59, 3.4],
            [0.52, 6.2, 1],
          ],
          44,
          6,
        ),
        0,
        1.02,
        0,
      ),
  ],
  palPlinth: ['marbleD', () => merge([at(rbox(1.72, 0.42, 1.72, 0.03), 0, 0.21, 0), at(rbox(1.5, 0.16, 1.5, 0.03), 0, 0.5, 0)])],
  palGold: [
    'gilt',
    () =>
      merge([
        at(
          lathe(
            [
              [0.8, 0, 1],
              [0.86, 0.08],
              [0.8, 0.18, 1],
              [0.7, 0.2],
              [0.67, 0.27],
              [0.71, 0.33, 1],
              [0.76, 0.38],
              [0.7, 0.46, 1],
              [0.61, 0.48],
            ],
            40,
            4,
          ),
          0,
          0.57,
          0,
        ),
        at(
          lathe(
            [
              [0.52, 0, 1],
              [0.6, 0.05],
              [0.53, 0.11, 1],
              [0.5, 0.14],
              [0.54, 0.5],
              [0.72, 0.92],
              [0.8, 1.02, 1],
              [0, 1.02],
            ],
            32,
            4,
          ),
          0,
          7.12,
          0,
        ),
        at(rbox(1.72, 0.18, 1.72, 0.04), 0, 8.22, 0),
        at(
          lathe(
            FINIAL.map(([a, b, c]) => [a * 0.68, b * 0.68, c]),
            36,
            5,
          ),
          0,
          8.31,
          0,
        ),
        ...ringOf(8, (a) => at(leafCurl(0.74, 0.2), cos(a) * 0.5, 7.28, sin(a) * 0.5, 0, -a + PI / 2, 0)),
        ...ringOf(8, (a) => at(leafCurl(0.52, 0.18), cos(a) * 0.52, 7.24, sin(a) * 0.52, 0, -a + PI / 2, 0), PI / 8),
        ...ringOf(4, (a) => at(volute(), cos(a) * 0.86, 8.02, sin(a) * 0.86, 0, -a, 0), PI / 4),
      ]),
  ],
  mirrorFrame: [
    'gilt',
    () => {
      const w = 1.05,
        h = 2.5,
        p = [];
      const s = new THREE.Shape();
      s.moveTo(-w, 0);
      s.lineTo(w, 0);
      s.lineTo(w, h);
      s.absellipse(0, h, w, 0.8, 0, PI, false);
      s.closePath();
      const q = new THREE.Path(),
        a = 0.16;
      q.moveTo(-w + a, a);
      q.lineTo(w - a, a);
      q.lineTo(w - a, h);
      q.absellipse(0, h, w - a, 0.8 - a, 0, PI, false);
      q.closePath();
      s.holes.push(q);
      p.push(
        new THREE.ExtrudeGeometry(s, {
          depth: 0.1,
          bevelEnabled: true,
          bevelSize: 0.05,
          bevelThickness: 0.05,
          bevelSegments: 3,
          curveSegments: 20,
        }),
      );
      p.push(at(crownGeo(0.34), 0, h + 0.86, 0.06));
      for (const x of [-1, 1]) p.push(at(volute(1.3), x * (w + 0.02), 0.2, 0.08, 0, 0, x > 0 ? 0 : PI));
      return merge(p);
    },
  ],
  mirrorGlass: [
    'mirror',
    () => {
      const s = new THREE.Shape(),
        w = 0.92,
        h = 2.5;
      s.moveTo(-w, 0.12);
      s.lineTo(w, 0.12);
      s.lineTo(w, h);
      s.absellipse(0, h, w, 0.68, 0, PI, false);
      s.closePath();
      return at(new THREE.ShapeGeometry(s, 20), 0, 0, 0.05);
    },
  ],
  sideTable: [
    'gilt',
    () =>
      merge([
        at(rbox(2.1, 0.09, 0.62, 0.02), 0, 0.93, 0),
        ...[-1, 1].flatMap((s) => [
          tube(
            [
              [s * 0.95, 0.9, 0.18],
              [s * 1.06, 0.6, 0.24],
              [s * 0.86, 0.28, 0.12],
              [s * 0.94, 0.02, 0.22],
            ],
            0.05,
            8,
          ),
          tube(
            [
              [s * 0.95, 0.9, -0.2],
              [s * 0.98, 0.5, -0.2],
              [s * 0.94, 0.02, -0.2],
            ],
            0.045,
            8,
          ),
        ]),
        at(
          tube(
            [
              [-0.9, 0.28, 0.1],
              [0, 0.42, 0.05],
              [0.9, 0.28, 0.1],
            ],
            0.035,
            8,
          ),
          0,
          0,
          0,
        ),
        at(crownGeo(0.16), 0, 0.46, 0.07),
      ]),
  ],
  sideTop: ['marble', () => at(rbox(2.2, 0.07, 0.7, 0.03), 0, 1.01, 0)],
  flowers: ['petal', () => bouquet(46, 7)],
  stems: ['leaf', () => leafy(at(new THREE.SphereGeometry(0.27, 12, 8), 0, 0.28, 0), 240, 0.17, 3)],
  standardPole: [
    'gilt',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.34, 0, 1],
            [0.35, 0.05],
            [0.12, 0.12],
            [0.05, 0.22],
            [0.04, 4.5],
            [0.09, 4.56],
            [0.05, 4.64],
            [0, 4.66],
          ],
          16,
          4,
        ),
        at(crownGeo(0.17), 0, 4.72, 0),
        at(cyl(0.03, 0.03, 1.7, 8), 0, 4.32, 0, 0, 0, PI / 2),
        ...[-1, 1].map((s) => at(ball(0.06), s * 0.88, 4.32, 0)),
      ]),
  ],

  // ---------------------------------------------------------------- the castle
  // three metres of wall with a walk on top; inner face at z = 0
  rampart: [
    'blocks',
    () =>
      merge([
        at(rbox(3.0, 4.6, 2.5, 0.05), 0, 2.3, -1.25),
        at(rbox(3.0, 0.85, 0.55, 0.05), 0, 5.0, -2.2),
        ...[-0.75, 0.75].map((x) => at(rbox(0.92, 0.95, 0.55, 0.05), x, 5.85, -2.2)),
        at(rbox(3.0, 0.42, 0.34, 0.04), 0, 4.8, -0.1),
      ]),
  ],
  corbels: [
    'carved',
    () =>
      merge([
        at(rbox(3.0, 0.2, 0.42, 0.04), 0, 4.42, 0.12),
        ...[-1.12, -0.375, 0.375, 1.12].map((x) => at(rbox(0.3, 0.44, 0.34, 0.06), x, 4.14, 0.1)),
        at(rbox(3.0, 0.5, 0.26, 0.05), 0, 0.25, 0.06),
        ...[-0.75, 0.75].map((x) => at(rbox(1.02, 0.14, 0.68, 0.04), x, 6.38, -2.2)),
      ]),
  ],
  tower: [
    'blocks',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [3.05, 0, 1],
            [2.75, 1.4, 1],
            [2.62, 7.4, 1],
            [3.02, 8.0, 1],
            [3.02, 8.9, 1],
            [2.55, 8.9, 1],
            [2.55, 8.3, 1],
            [0, 8.3],
          ],
          40,
          2,
        ),
        ...merlons(2.78, 11, 0.95, 0.95, 0.5, 8.9),
      ]),
  ],
  towerTrim: [
    'carved',
    () =>
      merge([
        at(
          lathe(
            [
              [2.72, 0, 1],
              [2.86, 0.1],
              [2.72, 0.2, 1],
            ],
            40,
            3,
          ),
          0,
          1.36,
          0,
        ),
        at(
          lathe(
            [
              [2.6, 0, 1],
              [3.1, 0.1, 1],
              [3.1, 0.26, 1],
              [2.9, 0.3],
            ],
            40,
            2,
          ),
          0,
          7.86,
          0,
        ),
        ...ringOf(20, (a) => at(rbox(0.26, 0.5, 0.42, 0.05), cos(a) * 2.78, 7.55, sin(a) * 2.78, 0, -a + PI / 2, 0)),
        ...ringOf(11, (a) => at(rbox(1.05, 0.13, 0.6, 0.04), cos(a) * 2.78, 9.9, sin(a) * 2.78, 0, -a + PI / 2, 0)),
        ...[0.9, 1.9, 2.9].map((a, i) => at(slit(), cos(a) * 2.66, 3.0 + i * 1.1, sin(a) * 2.66, 0, -a + PI / 2, 0)),
      ]),
  ],
  portcullis: [
    'iron',
    () => {
      const p = [];
      for (let i = 0; i < 8; i++)
        p.push(
          at(rbox(0.11, 5.4, 0.11, 0.02, 1), -1.85 + i * 0.53, 2.9, 0),
          at(new THREE.ConeGeometry(0.1, 0.34, 4), -1.85 + i * 0.53, 0.06, 0, PI),
        );
      for (let j = 0; j < 7; j++) p.push(at(rbox(4.0, 0.1, 0.09, 0.02, 1), 0, 0.6 + j * 0.72, 0.03));
      return merge(p);
    },
  ],
  cannon: [
    'brassO',
    () =>
      at(
        merge([
          lathe(
            [
              [0, -0.72],
              [0.05, -0.7],
              [0.085, -0.64],
              [0.05, -0.57, 1],
              [0.2, -0.55, 1],
              [0.255, -0.5],
              [0.26, -0.4, 1],
              [0.235, -0.38],
              [0.22, 0.0],
              [0.235, 0.02],
              [0.235, 0.08],
              [0.215, 0.1],
              [0.185, 0.95],
              [0.2, 0.97],
              [0.2, 1.03],
              [0.18, 1.05],
              [0.17, 1.42],
              [0.235, 1.52],
              [0.24, 1.62, 1],
              [0.12, 1.62, 1],
              [0.11, 1.2],
            ],
            32,
            3,
          ),
          at(cyl(0.075, 0.075, 0.72, 14), 0, 0.12, 0, 0, 0, PI / 2),
          ...[-1, 1].map((s) =>
            at(
              tube(
                [
                  [s * 0.09, 0.05, 0.22],
                  [s * 0.09, 0.12, 0.34],
                  [s * 0.09, 0.28, 0.34],
                  [s * 0.09, 0.34, 0.2],
                ],
                0.028,
                7,
                14,
              ),
              0,
              0,
              0,
            ),
          ),
        ]),
        0,
        0.82,
        0,
        PI / 2 - 0.09,
        0,
        0,
      ),
  ],
  carriage: [
    'timber',
    () => {
      const cheek = extr(
        [
          [-0.75, 0.12],
          [0.95, 0.12],
          [0.95, 0.3],
          [0.62, 0.36],
          [0.62, 0.62],
          [0.2, 0.86],
          [-0.28, 0.86],
          [-0.42, 0.62],
          [-0.6, 0.62],
          [-0.75, 0.42],
        ],
        0.13,
        0.015,
      );
      return merge([
        ...[-1, 1].map((s) => at(cheek.clone(), s * 0.33, 0.02, 0.0, 0, -PI / 2, 0)),
        at(rbox(0.62, 0.1, 1.4, 0.02), 0, 0.22, 0.1),
        ...[-0.42, 0.68].map((z) => at(cyl(0.07, 0.07, 1.16, 12), 0, 0.22, -z + 0.12, 0, 0, PI / 2)),
        ...[-0.42, 0.68].flatMap((z) => [-1, 1].map((s) => at(cyl(0.22, 0.22, 0.13, 22), s * 0.5, 0.22, -z + 0.12, 0, 0, PI / 2))),
      ]);
    },
  ],
  balls: [
    'iron',
    () =>
      merge(
        [
          [0, 3],
          [1, 2],
          [2, 1],
        ].flatMap(([l, n]) => {
          const p = [];
          for (let i = 0; i < n; i++)
            for (let j = 0; j < n - i; j++)
              p.push(at(ball(0.135, 14, 10), (i * 0.5 + j - (n - 1) / 2) * 0.27, 0.135 + l * 0.218, (i * 0.866 - (n - 1) * 0.289) * 0.27));
          return p;
        }),
      ),
  ],
  halberdS: [
    'timber',
    () =>
      merge([
        at(rbox(2.0, 0.09, 0.1, 0.02), 0, 1.15, 0.14),
        at(rbox(2.0, 0.12, 0.3, 0.02), 0, 0.06, 0.12),
        ...[-1, 1].map((s) => at(rbox(0.1, 1.2, 0.12, 0.02), s * 0.95, 0.6, 0.12)),
        ...[-0.66, -0.33, 0, 0.33, 0.66].map((x) => at(cyl(0.024, 0.024, 2.9, 8), x, 1.5, 0.12, -0.06)),
      ]),
  ],
  halberd: [
    'iron',
    () =>
      merge(
        [-0.66, -0.33, 0, 0.33, 0.66].map((x, i) =>
          at(
            merge([
              at(new THREE.ConeGeometry(0.045, 0.5, 4), 0, 0.34, 0),
              at(
                extr(
                  [
                    [0.03, -0.14],
                    [0.26, -0.22],
                    [0.31, 0.02],
                    [0.26, 0.22],
                    [0.03, 0.1],
                  ],
                  0.02,
                  0.008,
                ),
                0,
                0,
                0,
              ),
              at(
                extr(
                  [
                    [-0.03, -0.05],
                    [-0.22, 0.0],
                    [-0.03, 0.05],
                  ],
                  0.02,
                  0.006,
                ),
                0,
                0,
                0,
              ),
            ]),
            x,
            2.95,
            0.03,
            0,
            i % 2 ? 0.3 : -0.2,
            0,
          ),
        ),
      ),
  ],
  beam: ['timber', () => rough(rbox(0.42, 0.42, 6.4, 0.05, 2), 0.05, 2.6, 4)],
  chandelier: [
    'iron',
    () =>
      merge([
        hoop(1.7, 0.055, 44),
        hoop(0.62, 0.045, 28),
        ...ringOf(8, (a) =>
          tube(
            [
              [cos(a) * 0.2, 0.34, sin(a) * 0.2],
              [cos(a) * 0.9, -0.08, sin(a) * 0.9],
              [cos(a) * 1.7, 0.0, sin(a) * 1.7],
            ],
            0.032,
            6,
            12,
          ),
        ),
        ...ringOf(8, (a) =>
          at(
            lathe(
              [
                [0, 0],
                [0.14, 0.03],
                [0.16, 0.08, 1],
                [0.05, 0.06],
                [0.05, 0.16],
                [0, 0.16],
              ],
              14,
              2,
            ),
            cos(a) * 1.7,
            0.05,
            sin(a) * 1.7,
          ),
        ),
        at(
          lathe(
            [
              [0, -0.32],
              [0.1, -0.26],
              [0.05, -0.12],
              [0.2, 0.1],
              [0.12, 0.34],
              [0.05, 0.5],
              [0.05, 1.1],
              [0, 1.12],
            ],
            18,
            4,
          ),
          0,
          0,
          0,
        ),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
          at(new THREE.TorusGeometry(0.075, 0.02, 6, 12), 0.05 * (i % 2), 1.18 + i * 0.1, 0, 0, i % 2 ? PI / 2 : 0, 0, [0.7, 1, 1]),
        ),
      ]),
  ],
  chandWax: [
    'wax',
    () =>
      merge(
        ringOf(8, (a, i) =>
          at(
            lathe(
              [
                [0, 0],
                [0.05, 0],
                [0.048, 0.1 + (i % 3) * 0.06],
                [0.03, 0.13 + (i % 3) * 0.06],
                [0, 0.12 + (i % 3) * 0.06],
              ],
              10,
              2,
            ),
            cos(a) * 1.7,
            0.2,
            sin(a) * 1.7,
          ),
        ),
      ),
  ],

  // ---------------------------------------------------------------- the garden
  hedge: ['leaf', () => leafy(rough(at(rbox(3.1, 3.0, 1.3, 0.16, 4), 0, 1.5, 0), 0.2, 1.6, 9), 2100, 0.15, 7)],
  hedgeLow: ['leaf', () => leafy(rough(at(rbox(2.0, 0.62, 0.56, 0.12, 4), 0, 0.31, 0), 0.1, 2.4, 4), 760, 0.1, 17)],
  bushP: ['leaf', () => bush('p', 1300, 0.05, 5)],
  bushN: ['leaf', () => bush('n', 2000, 0.042, 6)],
  bushB: ['leaf', () => bush('b', 1400, 0.045, 7)],
  bushR: ['leaf', () => bush('r', 1400, 0.045, 8)],
  bushQ: ['leaf', () => bush('q', 1500, 0.042, 9)],
  bushK: ['leaf', () => bush('k', 1500, 0.042, 10)],
  // unit length 1, nose at +x
  hedgehog: [
    'leaf',
    () => {
      const b = at(new THREE.SphereGeometry(1, 26, 18), 0, 0.42, 0, 0, 0, 0, [0.62, 0.44, 0.48]),
        n = at(new THREE.ConeGeometry(0.17, 0.42, 16), 0.66, 0.26, 0, 0, 0, -PI / 2 - 0.12);
      return merge([
        leafy(b, 2100, 0.17, 31),
        leafy(n, 160, 0.05, 32),
        ...[
          [0.3, 0.2],
          [0.3, -0.2],
          [-0.3, 0.2],
          [-0.3, -0.2],
        ].map(([x, z]) => at(ball(0.09), x, 0.06, z)),
      ]);
    },
  ],
  hogFace: ['ebony', () => merge([at(ball(0.055), 0.87, 0.235, 0), ...[-1, 1].map((s) => at(ball(0.035), 0.66, 0.37, s * 0.125))])],
  tub: [
    'terra',
    () =>
      merge([
        lathe(
          [
            [0, 0.05],
            [0.3, 0.05],
            [0.31, 0, 1],
            [0.33, 0],
            [0.44, 0.52],
            [0.49, 0.54],
            [0.49, 0.64, 1],
            [0.43, 0.64],
            [0.4, 0.55, 1],
            [0, 0.55],
          ],
          28,
          3,
        ),
      ]),
  ],
  trunk: [
    'timber',
    () =>
      merge([
        at(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(
              [
                [0, -0.1, 0],
                [0.12, 1.2, 0.05],
                [-0.06, 2.4, 0.1],
                [0.1, 3.5, 0],
              ].map((p) => new THREE.Vector3(...p)),
            ),
            14,
            0.21,
            9,
          ),
          0,
          0,
          0,
        ),
        ...ringOf(6, (a, i) =>
          tube(
            [
              [0.05, 2.3 + i * 0.2, 0.05],
              [cos(a) * 0.8, 3.2 + i * 0.16, sin(a) * 0.8],
              [cos(a) * 1.7, 3.8 + (i % 3) * 0.35, sin(a) * 1.7],
              [cos(a + 0.3) * 2.3, 4.0 + (i % 3) * 0.5, sin(a + 0.3) * 2.3],
            ],
            0.065,
            6,
            12,
          ),
        ),
        ...ringOf(
          9,
          (a, i) =>
            tube(
              [
                [cos(a) * 0.9, 3.3 + (i % 3) * 0.2, sin(a) * 0.9],
                [cos(a + 0.5) * 1.5, 4.0, sin(a + 0.5) * 1.5],
                [cos(a + 0.7) * 2.0, 4.8 + (i % 2) * 0.3, sin(a + 0.7) * 2.0],
              ],
              0.03,
              5,
              8,
            ),
          0.3,
        ),
      ]),
  ],
  crown: [
    'leaf',
    () => {
      const r = rnd(11),
        p = [];
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          q = Math.sqrt(i / 15) * 2.3;
        p.push(at(new THREE.IcosahedronGeometry(0.75 + r() * 0.45, 1), cos(a) * q, 4.2 + r() * 1.3 - q * 0.12, sin(a) * q));
      }
      return leafy(merge(p), 3000, 0.24, 13, true);
    },
  ],
  blossom: [
    'petal',
    () => {
      const r = rnd(15),
        p = [];
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          q = Math.sqrt(i / 15) * 2.35;
        p.push(at(new THREE.IcosahedronGeometry(0.8 + r() * 0.45, 1), cos(a) * q, 4.2 + r() * 1.3 - q * 0.12, sin(a) * q));
      }
      return tinted(
        leafy(merge(p), 3200, 0.15, 14, true),
        [
          [1.0, 0.6, 0.68],
          [1.0, 0.83, 0.85],
          [1.0, 0.93, 0.92],
        ],
        6,
      );
    },
  ],
  basin: [
    'marble',
    () =>
      merge([
        lathe(
          [
            [1.62, 0, 1],
            [1.86, 0, 1],
            [1.9, 0.1],
            [1.8, 0.18],
            [1.74, 0.42],
            [1.88, 0.52],
            [1.92, 0.62, 1],
            [1.58, 0.62, 1],
            [1.55, 0.2, 1],
            [0, 0.16],
          ],
          56,
          3,
        ),
        lathe(
          [
            [0, 0.16],
            [0.46, 0.16, 1],
            [0.44, 0.3],
            [0.26, 0.42],
            [0.2, 0.8],
            [0.3, 0.98],
            [0.76, 1.12],
            [0.92, 1.24, 1],
            [0.84, 1.22],
            [0.3, 1.12],
            [0, 1.12],
          ],
          40,
          4,
        ),
      ]),
  ],
  basinTop: ['marble', () => at(statueLow('q').clone(), 0, 1.05, 0, 0, 0, 0, 1.55)],
  pool: [
    'water',
    () => merge([at(new THREE.CircleGeometry(1.6, 48), 0, 0.5, 0, -PI / 2), at(new THREE.CircleGeometry(0.86, 36), 0, 1.215, 0, -PI / 2)]),
  ],
  falls: ['falls', () => at(new THREE.CylinderGeometry(0.9, 1.1, 0.74, 60, 6, true), 0, 0.86, 0)],
  stoneBench: [
    'marble',
    () =>
      merge([
        at(rbox(2.2, 0.14, 0.62, 0.04), 0, 0.52, 0),
        ...[-1, 1].map((s) =>
          at(
            extr(
              [
                [-0.24, 0],
                [0.24, 0],
                [0.16, 0.12],
                [0.12, 0.28],
                [0.22, 0.45],
                [-0.22, 0.45],
                [-0.12, 0.28],
                [-0.16, 0.12],
              ],
              0.2,
              0.015,
            ),
            s * 0.78,
            0,
            0,
            0,
            PI / 2,
            0,
          ),
        ),
      ]),
  ],
  gardenLamp: [
    'iron',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.22, 0, 1],
            [0.22, 0.1],
            [0.1, 0.2],
            [0.07, 0.5],
            [0.09, 0.56],
            [0.045, 0.64],
            [0.04, 2.6],
            [0.12, 2.7],
            [0.14, 2.74, 1],
            [0, 2.74],
          ],
          16,
          3,
        ),
        ...ringOf(6, (a) =>
          tube(
            [
              [cos(a) * 0.14, 2.74, sin(a) * 0.14],
              [cos(a) * 0.23, 3.18, sin(a) * 0.23],
            ],
            0.012,
            4,
            2,
          ),
        ),
        at(new THREE.ConeGeometry(0.3, 0.22, 6), 0, 3.28, 0),
        at(ball(0.05), 0, 3.42, 0),
      ]),
  ],
  lampGlass: ['glow', () => at(cyl(0.12, 0.21, 0.42, 6), 0, 2.97, 0)],
  tufts: [
    'leaf',
    () => {
      const r = rnd(41),
        pos = [],
        nor = [];
      for (let i = 0; i < 58; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * 0.26,
          x = cos(a) * d,
          z = sin(a) * d,
          l = 0.14 + r() * r() * 0.34,
          b = r() * TAU,
          w = 0.0065 + r() * 0.0065,
          k = 0.25 + r() * 0.6,
          sx = -sin(b) * w,
          sz = cos(b) * w,
          m = [x + cos(b) * l * k * 0.35, l * 0.62, z + sin(b) * l * k * 0.35],
          t = [x + cos(b) * l * k, l, z + sin(b) * l * k];
        for (const v of [
          [x - sx, 0, z - sz],
          [x + sx, 0, z + sz],
          [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8],
          [x - sx, 0, z - sz],
          [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8],
          [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8],
          [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8],
          [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8],
          t,
        ]) {
          pos.push(...v);
          nor.push(cos(b) * 0.3, 0.95, sin(b) * 0.3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      return g;
    },
  ],
  daisies: [
    'petal',
    () => {
      const r = rnd(23),
        p = [];
      for (let i = 0; i < 9; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * 0.55;
        p.push(
          tint(
            at(new THREE.CircleGeometry(0.052 + r() * 0.02, 7), cos(a) * d, 0.1 + r() * 0.1, sin(a) * d, -PI / 2 + (r() - 0.5) * 0.7, 0, 0),
            r() < 0.7 ? [1, 0.97, 0.9] : [1.0, 0.8, 0.18],
          ),
        );
      }
      return merge(p);
    },
  ],
  fence: [
    'pine',
    () =>
      merge([
        at(rbox(2.0, 0.07, 0.04, 0.01, 1), 0, 0.42, 0),
        at(rbox(2.0, 0.07, 0.04, 0.01, 1), 0, 0.16, 0),
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
          at(
            extr(
              [
                [-0.05, 0],
                [0.05, 0],
                [0.05, 0.5],
                [0, 0.58],
                [-0.05, 0.5],
              ],
              0.025,
              0.005,
            ),
            -0.94 + i * 0.235,
            0,
            0.035,
          ),
        ),
      ]),
  ],
  signPost: [
    'pine',
    () => merge([at(rbox(0.07, 1.0, 0.05, 0.01, 1), 0, 0.5, 0), at(rbox(0.62, 0.42, 0.04, 0.015, 1), 0, 0.92, 0.04, 0, 0, 0.06)]),
  ],
  soil: ['soil', () => at(rough(rbox(2.0, 0.14, 0.9, 0.06, 5), 0.1, 5, 3), 0, 0.05, 0)],

  // ---------------------------------------------------------------- the chapel
  pew: [
    'trimWood',
    () =>
      merge([
        at(rbox(3.0, 0.07, 0.46, 0.02), 0, 0.5, 0.02),
        at(rbox(3.0, 0.66, 0.06, 0.02), 0, 0.86, -0.24, -0.1),
        at(rbox(3.04, 0.09, 0.13, 0.03), 0, 1.2, -0.27),
        at(rbox(3.0, 0.05, 0.24, 0.015), 0, 0.92, -0.42),
        at(rbox(3.0, 0.08, 0.2, 0.02), 0, 0.14, 0.36),
        ...[-1.5, 1.5].map((x) =>
          at(
            extr(
              [
                [-0.34, 0],
                [0.3, 0],
                [0.3, 0.52],
                [0.22, 0.62],
                [0.02, 0.64],
                [-0.1, 0.9],
                [-0.16, 1.26],
                [-0.26, 1.34],
                [-0.36, 1.26],
                [-0.32, 0.5],
              ],
              0.08,
              0.02,
            ),
            x,
            0,
            0,
            0,
            -PI / 2,
            0,
          ),
        ),
      ]),
  ],
  organCase: [
    'trimWood',
    () =>
      merge([
        at(rbox(6.4, 2.0, 1.3, 0.04), 0, 1.0, -0.2),
        at(rbox(6.7, 0.2, 1.5, 0.05), 0, 2.08, -0.2),
        at(rbox(6.6, 0.24, 1.44, 0.05), 0, 0.12, -0.2),
        ...[-3.2, -1.1, 1.1, 3.2].map((x, i) =>
          at(rbox(0.26, i === 1 || i === 2 ? 5.2 : 4.0, 0.5, 0.04), x, 2.1 + (i === 1 || i === 2 ? 2.6 : 2.0), 0),
        ),
        ...[-2.15, 2.15].map((x) => at(rbox(2.2, 0.26, 0.6, 0.05), x, 6.1, 0)),
        at(rbox(2.5, 0.3, 0.7, 0.05), 0, 7.35, 0),
        at(rbox(1.7, 0.1, 0.62, 0.02), 0, 1.14, 0.72),
        at(rbox(1.7, 0.9, 0.1, 0.02), 0, 0.6, 0.5),
        at(rbox(1.5, 0.1, 0.4, 0.03), 0, 0.62, 1.36),
        ...[-1, 1].map((s) => at(rbox(0.08, 0.6, 0.34, 0.02), s * 0.6, 0.3, 1.36)),
      ]),
  ],
  organPipes: [
    'tin',
    () => {
      const p = [],
        pipe = (x, z, h, r) =>
          p.push(
            at(cyl(r, r, h, 16, true), x, 2.7 + h / 2, z),
            at(cyl(r * 0.22, r, 0.55, 14, true), x, 2.44, z),
            at(new THREE.SphereGeometry(r * 0.99, 14, 5, 0, TAU, 0, PI / 2), x, 2.7 + h, z, 0, 0, 0, [1, 0.12, 1]),
            at(rbox(r * 1.1, r * 0.55, 0.03, 0.005, 1), x, 2.86, z + r * 0.95),
          );
      for (let i = 0; i < 9; i++) pipe(-0.88 + i * 0.22, 0.16, 3.2 + (4 - Math.abs(i - 4)) * 0.28, 0.095);
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) pipe(s * (1.35 + i * 0.205), 0.16, 1.5 + i * 0.17, 0.085);
      return merge(p);
    },
  ],
  organKeys: [
    'ivoryM',
    () => {
      const p = [];
      for (let m = 0; m < 2; m++) {
        for (let i = 0; i < 28; i++) p.push(at(box(0.047, 0.02, 0.17), -0.68 + i * 0.05, 1.21 + m * 0.09, 0.9 - m * 0.16));
      }
      return merge(p);
    },
  ],
  organBlack: [
    'ebony',
    () => {
      const p = [];
      for (let m = 0; m < 2; m++)
        for (let i = 0; i < 28; i++)
          if (![2, 6].includes(i % 7)) p.push(at(box(0.026, 0.03, 0.1), -0.655 + i * 0.05, 1.23 + m * 0.09, 0.87 - m * 0.16));
      for (let i = 0; i < 9; i++) p.push(at(rbox(0.05, 0.04, 0.5, 0.01, 1), -0.5 + i * 0.125, 0.05, 0.98));
      return merge(p);
    },
  ],
  censer: [
    'brassO',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.09, 0, 1],
            [0.05, 0.05],
            [0.16, 0.12],
            [0.21, 0.24],
            [0.2, 0.3, 1],
            [0.21, 0.32],
            [0.15, 0.46],
            [0.09, 0.52],
            [0.09, 0.6],
            [0.04, 0.68],
            [0.03, 0.75],
            [0, 0.76],
          ],
          22,
          4,
        ),
        ...[0, 1, 2].map((i) => {
          const a = (i * TAU) / 3;
          return tube(
            [
              [cos(a) * 0.2, 0.31, sin(a) * 0.2],
              [cos(a) * 0.12, 1.1, sin(a) * 0.12],
              [0, 1.9, 0],
            ],
            0.009,
            5,
            4,
          );
        }),
        at(cyl(0.012, 0.012, 7, 5), 0, 5.4, 0),
      ]),
  ],
  hymnBoard: [
    'trimWood',
    () =>
      merge([
        at(rbox(0.92, 1.46, 0.07, 0.02), 0, 0, 0),
        at(rbox(1.06, 0.1, 0.12, 0.02), 0, 0.76, 0.01),
        at(rbox(0.6, 0.1, 0.1, 0.02), 0, 0.85, 0.01),
        at(rbox(1.0, 0.08, 0.1, 0.02), 0, -0.74, 0.01),
      ]),
  ],
  candleRack: [
    'iron',
    () =>
      merge([
        ...[0, 1, 2, 3].map((i) => at(rbox(1.7, 0.03, 0.2, 0.01, 1), 0, 0.72 + i * 0.17, 0.27 - i * 0.18)),
        ...[-0.8, 0.8].flatMap((x) => [
          at(rbox(0.04, 0.8, 0.04, 0.01, 1), x, 0.4, 0.3),
          at(rbox(0.04, 1.24, 0.04, 0.01, 1), x, 0.62, -0.28),
          at(rbox(0.04, 0.04, 0.6, 0.01, 1), x, 0.12, 0),
        ]),
      ]),
  ],
  candleRows: [
    'wax',
    () => {
      const r = rnd(3),
        p = [];
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 8; i++) {
          if (r() < 0.18) continue;
          const h = 0.05 + r() * 0.12;
          p.push(
            at(
              lathe(
                [
                  [0, 0],
                  [0.036, 0],
                  [0.034, h],
                  [0.02, h + 0.008],
                  [0, h],
                ],
                8,
                2,
              ),
              -0.72 + i * 0.205,
              0.735 + j * 0.17,
              0.27 - j * 0.18,
            ),
          );
        }
      return merge(p);
    },
  ],
  fontBowl: [
    'marble',
    () =>
      lathe(
        [
          [0, 0],
          [0.42, 0, 1],
          [0.44, 0.06],
          [0.3, 0.14],
          [0.17, 0.26],
          [0.16, 0.62],
          [0.26, 0.74],
          [0.56, 0.88],
          [0.62, 1.04, 1],
          [0.54, 1.05, 1],
          [0.46, 0.94],
          [0, 0.88],
        ],
        8,
        3,
      ),
  ],
  fontWater: ['water', () => at(new THREE.CircleGeometry(0.52, 8), 0, 0.99, 0, -PI / 2)],

  // ---------------------------------------------------------------- inside a clock
  gearL: ['brassO', () => wheel(2.3, 0.22, 48, 6)],
  gearM: ['steelO', () => wheel(1.35, 0.18, 30, 5)],
  gearS: ['brassO', () => wheel(0.72, 0.16, 18, 4, 0.58, 0.12)],
  arbor: ['iron', () => at(cyl(0.11, 0.11, 1, 14), 0, 0, 0.5, PI / 2)],
  bridgeP: [
    'brass',
    () =>
      merge([
        at(
          extr(
            [
              [-2.4, -0.28],
              [2.0, -0.28],
              [2.35, -0.12],
              [2.35, 0.12],
              [2.0, 0.28],
              [-2.4, 0.28],
              [-2.75, 0.1],
              [-2.75, -0.1],
            ],
            0.16,
            0.03,
          ),
          0,
          0,
          0,
        ),
        ...[-2.4, 0, 2.0].map((x) => at(cyl(0.13, 0.13, 0.12, 20), x, 0, 0.13, PI / 2)),
        ...[-2.4, 0, 2.0].map((x) => at(box(0.22, 0.03, 0.03), x, 0, 0.19, 0, 0, 0.6)),
      ]),
  ],
  pillarP: [
    'brass',
    () =>
      lathe(
        [
          [0, 0],
          [0.42, 0, 1],
          [0.44, 0.1],
          [0.3, 0.2],
          [0.2, 0.34],
          [0.17, 1.2],
          [0.26, 2.1],
          [0.26, 2.3],
          [0.17, 3.2],
          [0.17, 5.2],
          [0.3, 5.4, 1],
          [0.32, 5.5],
          [0.2, 5.6],
          [0.14, 5.9],
          [0, 5.95],
        ],
        28,
        4,
      ),
  ],
  dialRim: [
    'gilt',
    () =>
      merge([
        at(new THREE.TorusGeometry(2.42, 0.17, 12, 72), 0, 0, 0.05),
        at(new THREE.TorusGeometry(2.62, 0.06, 8, 72), 0, 0, 0.0),
        ...ringOf(12, (a) => at(rbox(0.16, 0.34, 0.12, 0.03), cos(a) * 2.5, sin(a) * 2.5, 0.12, 0, 0, a - PI / 2)),
      ]),
  ],
  handH: [
    'ebony',
    () => {
      const s = new THREE.Shape();
      s.moveTo(-0.07, -0.4);
      s.lineTo(0.07, -0.4);
      s.lineTo(0.06, 0.65);
      s.lineTo(0.24, 0.92);
      s.lineTo(0, 1.42);
      s.lineTo(-0.24, 0.92);
      s.lineTo(-0.06, 0.65);
      s.closePath();
      return merge([new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), at(cyl(0.16, 0.16, 0.1, 20), 0, 0, 0.03, PI / 2)]);
    },
  ],
  handM: [
    'ebony',
    () => {
      const s = new THREE.Shape();
      s.moveTo(-0.06, -0.5);
      s.lineTo(0.06, -0.5);
      s.lineTo(0.05, 1.4);
      s.lineTo(0.13, 1.6);
      s.lineTo(0, 2.12);
      s.lineTo(-0.13, 1.6);
      s.lineTo(-0.05, 1.4);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, 0.07);
    },
  ],
  dialFlag: [
    'flagRed',
    () =>
      at(
        extr(
          [
            [-0.05, 0.02],
            [0.05, 0.02],
            [0.1, -0.62],
            [0.16, -0.78],
            [-0.16, -0.78],
            [-0.1, -0.62],
          ],
          0.04,
          0.01,
        ),
        0,
        0,
        0,
      ),
  ],
  pendulum: [
    'brassO',
    () =>
      merge([
        at(rbox(0.09, 5.2, 0.04, 0.01, 1), 0, -2.6, 0),
        at(
          lathe(
            [
              [0, -0.12],
              [0.45, -0.09],
              [0.78, 0],
              [0.45, 0.09],
              [0, 0.12],
            ],
            48,
            3,
          ),
          0,
          -5.3,
          0,
          PI / 2,
        ),
        at(new THREE.TorusGeometry(0.62, 0.03, 8, 48), 0, -5.3, 0.075),
        at(cyl(0.05, 0.05, 0.4, 10), 0, -6.2, 0),
        at(cyl(0.12, 0.12, 0.08, 14), 0, -6.25, 0),
      ]),
  ],
  drumW: [
    'brassO',
    () =>
      merge([
        at(
          lathe(
            [
              [0, 0],
              [0.34, 0, 1],
              [0.36, 0.03],
              [0.36, 1.3],
              [0.34, 1.33, 1],
              [0.1, 1.36],
              [0.06, 1.5],
              [0, 1.52],
            ],
            30,
            2,
          ),
          0,
          0,
          0,
        ),
        ...[0.12, 1.2].map((y) => at(hoop(0.365, 0.02, 30), 0, y, 0)),
      ]),
  ],
  spring: [
    'steelO',
    () => {
      const p = [];
      for (let i = 0; i <= 260; i++) {
        const t = i / 260,
          a = t * TAU * 7.5,
          r = 0.18 + t * 1.12;
        p.push([cos(a) * r, 0, sin(a) * r]);
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), 330, 0.03, 4, false);
      g.scale(1, 7, 1);
      return at(g, 0, 0.3, 0);
    },
  ],
  springBox: [
    'brass',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [1.42, 0, 1],
            [1.46, 0.04],
            [1.46, 0.5, 1],
            [1.38, 0.5, 1],
            [1.38, 0.06, 1],
            [0, 0.06],
          ],
          56,
          2,
        ),
        at(cyl(0.16, 0.16, 0.62, 18), 0, 0.31, 0),
        at(cyl(0.26, 0.26, 0.08, 6), 0, 0.62, 0),
      ]),
  ],
  key: [
    'brassO',
    () =>
      merge([
        at(cyl(0.09, 0.09, 1.1, 16), 0, 0.55, 0),
        at(cyl(0.15, 0.15, 0.14, 16), 0, 1.02, 0),
        ...[-1, 1].map((s) => at(new THREE.TorusGeometry(0.3, 0.085, 10, 28), s * 0.36, 1.42, 0, 0, 0, 0, [1, 1, 0.8])),
      ]),
  ],
  ruby: ['ruby', () => at(new THREE.SphereGeometry(0.12, 16, 8, 0, TAU, 0, PI / 2), 0, 0, 0, PI / 2)],
};
function leafCurl(h, w) {
  const g = new THREE.PlaneGeometry(w * 2, h, 4, 8),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / h + 0.5,
      u = p.getX(i) / w;
    const k = Math.sin(Math.min(v * 1.25, 1) * PI * 0.5 + 0.5) * (1 - 0.55 * v * v);
    p.setXYZ(i, u * w * k, v * h * (1 - 0.12 * v * v), 0.1 * Math.pow(v, 3) * 2.6 - 0.05 * u * u - (v > 0.9 ? 0.03 : 0));
  }
  g.computeVertexNormals();
  const b = g.clone();
  b.index.array.reverse();
  const n = b.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return merge([g, b]);
}
function volute(s = 1) {
  const p = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18,
      a = t * TAU * 1.4,
      r = 0.16 * s * (1 - 0.8 * t);
    p.push([cos(a) * r, sin(a) * r, 0]);
  }
  return tube(p, 0.034 * s, 6, 34);
}
function crownGeo(s) {
  const p = [
    lathe(
      [
        [0.7 * s, 0, 1],
        [0.74 * s, 0.05 * s],
        [0.7 * s, 0.16 * s, 1],
        [0.66 * s, 0.16 * s, 1],
        [0.66 * s, 0],
      ],
      24,
      2,
    ),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    p.push(
      at(
        new THREE.ConeGeometry(0.17 * s, 0.62 * s, 4),
        cos(a) * 0.72 * s,
        0.42 * s,
        sin(a) * 0.72 * s,
        sin(a) * 0.22,
        PI / 4 - a,
        -cos(a) * 0.22,
      ),
      at(ball(0.085 * s, 8, 6), cos(a) * 0.86 * s, 0.76 * s, sin(a) * 0.86 * s),
    );
  }
  return merge(p);
}
function slit() {
  return merge([
    at(rbox(0.16, 1.5, 0.2, 0.02), -0.28, 0, 0),
    at(rbox(0.16, 1.5, 0.2, 0.02), 0.28, 0, 0),
    at(rbox(0.74, 0.2, 0.26, 0.03), 0, 0.82, 0),
    at(rbox(0.74, 0.16, 0.3, 0.03), 0, -0.8, 0),
  ]);
}
export function tint(g, c) {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < a.length; i += 3) {
    a[i] = c[0];
    a[i + 1] = c[1];
    a[i + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** every group of `per` vertices gets one of the colours */
export function tinted(g, cols, per) {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3),
    r = rnd(77);
  for (let i = 0; i < n; i += per) {
    const c = cols[Math.floor(r() * cols.length)],
      k = 0.8 + 0.3 * r();
    for (let j = i; j < Math.min(n, i + per); j++) {
      a[3 * j] = c[0] * k;
      a[3 * j + 1] = c[1] * k;
      a[3 * j + 2] = c[2] * k;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function bouquet(n, seed) {
  const r = rnd(seed),
    p = [],
    C = [
      [1, 0.93, 0.86],
      [1, 0.62, 0.55],
      [0.98, 0.78, 0.3],
      [0.86, 0.72, 0.95],
    ];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU,
      t = Math.acos(1 - r() * 1.15),
      R = 0.3 + r() * 0.05,
      x = Math.sin(t) * cos(a) * R,
      y = 0.3 + cos(t) * R,
      z = Math.sin(t) * sin(a) * R,
      c = C[Math.floor(r() * 4)],
      s = 0.06 + r() * 0.035;
    for (let k = 0; k < 2; k++)
      p.push(
        tint(
          at(
            new THREE.SphereGeometry(s * (1 - k * 0.35), 8, 5, 0, TAU, 0, PI * 0.62),
            x + (r() - 0.5) * 0.01,
            y + k * s * 0.45,
            z,
            sin(a) * -t * 0.9 * 0,
            0,
            0,
            [1, 0.75, 1],
          ),
          c.map((v) => v * (1 - k * 0.12)),
        ),
      );
  }
  return merge(p);
}

// ================================================================== materials
export function partMats2(S, G) {
  const V = (a, b, c) => ({ value: new THREE.Color(a, b, c) });
  return {
    leaf: S({
      name: 'leaf',
      set: 'grass',
      scale: 0.9,
      bump: 0.25,
      side: THREE.DoubleSide,
      noflip: true,
      uniforms: { uLf: V(0.03, 0.062, 0.016), uLg: V(0.13, 0.19, 0.045), uFrost: { value: 0 } },
      body: /* glsl */ `{ float c = hash12( floor( P.xz * 1.7 ) + floor( P.y * 1.7 ) * 7.0 ), n = clamp( s.h * 0.75 + ( c - 0.5 ) * 0.35 + 0.15, 0.0, 1.0 ); sCol = mix( uLf, uLg, n ); sRough = 0.55; float low = exp( - max( P.y, 0.0 ) * 1.1 ); sAO = 1.0 - 0.45 * low; float blade = step( P.y, 0.62 ) * step( 0.7, N0.y ), tip = smoothstep( 0.12, 0.44, P.y );      // a blade of grass is frozen blue, and only its tip is white
        sCol = mix( sCol, mix( vec3( 0.62, 0.68, 0.78 ), mix( vec3( 0.074, 0.088, 0.074 ), vec3( 0.42, 0.45, 0.46 ), tip * tip ), blade ), uFrost * smoothstep( 0.25, 0.9, N0.y + s.h * 0.5 - 0.25 ) ); }`,
    }),
    petal: S({
      name: 'petal',
      set: 'cloth',
      scale: 0.4,
      bump: 0.1,
      side: THREE.DoubleSide,
      noflip: true,
      vertexColors: true,
      body: /* glsl */ `{ sCol = vec3( 0.80 + 0.25 * s.h ); sRough = 0.6; }`,
    }),
    terra: S({
      name: 'terra',
      set: 'carved',
      scale: 1.4,
      bump: 0.5,
      body: /* glsl */ `{ sCol = mix( vec3( 0.26, 0.10, 0.055 ), vec3( 0.46, 0.21, 0.12 ), s.h ) * uTint; sRough = 0.75; }`,
    }),
    soil: S({ name: 'soil', set: 'ash', scale: 0.9, bump: 1.3, tint: 0x5a4334 }),
    linen: S({ name: 'linen', set: 'cloth', scale: 0.6, bump: 0.5, side: THREE.DoubleSide, tint: 0xf0e6d2 }),
    tin: S({
      name: 'tin',
      set: 'brass',
      scale: 1.8,
      metalness: 1,
      bump: 0.35,
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.33 ) ); sCol = vec3( 0.60, 0.58, 0.54 ) * ( 0.6 + 0.9 * l ); sRough = clamp( s.rough * 0.75, 0.16, 1.0 ); }`,
    }),
    steelO: S({
      name: 'steelObj',
      set: 'iron',
      scale: 1.1,
      metalness: 1,
      bump: 0.35,
      space: 'object',
      body: /* glsl */ `{ sCol = vec3( 0.42, 0.44, 0.48 ) * ( 0.75 + 0.5 * s.h ); sRough = clamp( s.rough * 0.62, 0.14, 1.0 ); }`,
    }),
    ivoryM: new THREE.MeshStandardMaterial({ name: 'ivory', color: 0xe9e0c8, roughness: 0.3 }),
    ruby: new THREE.MeshStandardMaterial({ name: 'ruby', color: 0xb0205a, emissive: 0x8a0f48, emissiveIntensity: 0.6, roughness: 0.06 }),
    flagRed: new THREE.MeshStandardMaterial({
      name: 'flagRed',
      color: 0xc3160e,
      emissive: 0x7a0a05,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    }),
    glow: new THREE.MeshStandardMaterial({ name: 'glow', color: 0x000000, emissive: 0xffc47a, emissiveIntensity: 5, roughness: 0.5 }),
    mirror: S({
      name: 'mirror',
      set: 'wear',
      scale: 3.0,
      metalness: 1,
      bump: 0.02,
      uniforms: { uGlass: V(0.34, 0.36, 0.34) },
      body: /* glsl */ `{ sCol = vec3( 0.86, 0.87, 0.86 ) * ( 1.0 - 0.25 * s.col.b ); sRough = 0.03 + 0.10 * s.col.b; float y = clamp( ( vWPos.y - 1.7 ) / 3.0, 0.0, 1.0 ); sEmi = uGlass * ( 0.35 + 0.65 * y ) * ( 0.85 + 0.15 * sin( P.x * 3.0 + P.z * 2.0 + P.y * 2.4 ) ); sMetal = 0.6; }`,
    }),
    water: S({
      name: 'water',
      set: 'cloth',
      scale: 1,
      bump: 0,
      body: /* glsl */ `{ vec2 q = P.xz; float t = gTime; vec2 g = vec2( 0.0 ); for ( int i = 0; i < 5; i ++ ) { float a = float( i ) * 2.4 + 0.5, f = 3.2 + float( i ) * 2.1; vec2 d = vec2( cos( a ), sin( a ) ); g += d * cos( dot( q, d ) * f + t * ( 1.6 + float( i ) * 0.55 ) + float( i ) * 1.9 ) * 0.065; } sN = normalize( vec3( g.x, 1.0, g.y ) ); sCol = vec3( 0.010, 0.032, 0.034 ) * uTint; sRough = 0.05; }`,
    }),
    falls: S({
      name: 'falls',
      set: 'cloth',
      scale: 1,
      bump: 0,
      side: THREE.DoubleSide,
      noflip: true,
      body: /* glsl */ `{ float a = atan( N0.z, N0.x ) * 11.0; vec2 q = vec2( a, P.y * 2.2 + gTime * 5.0 ); vec2 i = floor( q * vec2( 1.0, 0.8 ) ); float w = hash12( vec2( i.x, 3.0 ) ), d = abs( fract( q.x ) - 0.5 - 0.2 * sin( gTime * 3.0 + w * 40.0 ) ); float br = 0.5 + 0.5 * sin( q.y * 6.0 + w * 60.0 ); if ( w < 0.35 || d > 0.05 + 0.11 * br ) discard; sCol = vec3( 0.55, 0.66, 0.72 ); sRough = 0.08; sEmi = vec3( 0.02, 0.03, 0.035 ); }`,
    }),
  };
}
