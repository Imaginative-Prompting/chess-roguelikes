// Still more parts: the computer hall, the kitchen, the stable, the box the taken pieces lie in, the dig, the park. Same rules as parts.js.
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe, rough } from './geo.js';
import { tube, hoop, ball, extr, rnd, drape } from './parts.js';
import { tint, tinted } from './parts2.js';
import { leafy } from './blocks.js';
import { HORSE } from './drawings.js';

const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos;
const each = (l, f) => l.map(f);
const horseHead = (s, d) => {
  const sh = new THREE.Shape(),
    P = HORSE.map(([a, b]) => [(a - 0.5) * s, (0.92 - b) * s]);
  sh.moveTo(...P[0]);
  for (let i = 1; i < P.length; i++) {
    const [c, e] = P[i - 1],
      [f, g] = P[i];
    sh.quadraticCurveTo(c, e, (c + f) / 2, (e + g) / 2);
  }
  sh.lineTo(...P[P.length - 1]);
  sh.closePath();
  return new THREE.ExtrudeGeometry(sh, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: d * 0.4,
    bevelSize: s * 0.03,
    bevelSegments: 3,
    curveSegments: 5,
  }).translate(0, 0, -d / 2);
};

export const PARTS3 = {
  // ---------------------------------------------------------------- the computer hall
  rackCab: [
    'cabinet',
    () =>
      merge([
        at(rbox(1.0, 2.24, 0.95, 0.03), 0, 1.16, 0),
        at(rbox(0.94, 0.08, 0.9, 0.01, 1), 0, 0.05, 0),
        ...each([0, 1, 2, 3, 4, 5], (i) => at(rbox(0.8, 0.02, 0.05, 0.005, 1), 0, 2.29, -0.32 + i * 0.13)),
        at(rbox(0.05, 0.36, 0.05, 0.01, 1), 0.44, 1.2, 0.49),
      ]),
  ],
  rackLed: ['leds', () => at(new THREE.PlaneGeometry(0.8, 1.96), 0, 1.18, 0.482)],
  // a tube of cold light on its forehead, and the bright profiles it is screwed together with
  rackBar: ['tube', () => at(rbox(0.84, 0.05, 0.05, 0.015, 1), 0, 2.325, 0.42)],
  rackRim: [
    'steelL',
    () =>
      merge([
        ...each([-1, 1], (s) => at(rbox(0.045, 2.26, 0.045, 0.01, 1), s * 0.49, 1.16, 0.468)),
        at(rbox(1.02, 0.045, 0.045, 0.01, 1), 0, 2.285, 0.468),
        at(rbox(1.02, 0.04, 0.04, 0.01, 1), 0, 2.285, -0.46),
        ...each([-1, 1], (s) => at(rbox(0.04, 0.04, 0.92, 0.01, 1), s * 0.49, 2.285, 0)),
      ]),
  ],
  tapeCab: [
    'cabinetL',
    () =>
      merge([
        at(rbox(1.05, 2.24, 0.9, 0.04), 0, 1.16, 0),
        at(rbox(0.9, 1.16, 0.05, 0.02), 0, 1.6, 0.45),
        at(rbox(0.8, 0.3, 0.05, 0.02), 0, 0.72, 0.45),
        ...each([0, 1, 2, 3, 4], (i) => at(rbox(0.07, 0.07, 0.05, 0.01, 1), -0.26 + i * 0.13, 0.72, 0.48)),
      ]),
  ],
  reel: [
    'steelO',
    () => {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.23, 0, TAU, false);
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3,
          p = new THREE.Path();
        p.absarc(cos(a) * 0.125, sin(a) * 0.125, 0.052, 0, TAU, true);
        s.holes.push(p);
      }
      return merge([
        new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false, curveSegments: 20 }),
        at(cyl(0.05, 0.05, 0.05, 14), 0, 0, 0.02, PI / 2),
      ]);
    },
  ],
  // his back and his lid: the camera stands behind him. Louvres for the warm air, a foot, a dark band round the shoulders
  tapeTrim: [
    'cabinet',
    () =>
      merge([
        at(rbox(1.1, 0.16, 0.95, 0.03), 0, 0.08, 0),
        at(rbox(1.08, 0.1, 0.93, 0.02), 0, 2.13, 0),
        at(rbox(0.93, 0.04, 0.78, 0.015, 1), 0, 2.29, 0),
        ...each([0, 1, 2, 3, 4, 5, 6], (i) => at(rbox(0.8, 0.03, 0.035, 0.008, 1), 0, 2.32, -0.3 + i * 0.1)),
        ...[-0.245, 0.245].flatMap((x) => [
          at(rbox(0.45, 1.72, 0.03, 0.015, 1), x, 1.16, -0.455),
          ...each([0, 1, 2, 3, 4, 5, 6, 7, 8], (i) => at(rbox(0.36, 0.05, 0.03, 0.008, 1), x, 1.3 + i * 0.075, -0.475, 0.5, 0, 0)),
        ]),
        ...each([-1, 1], (s) => at(rbox(0.03, 0.22, 0.045, 0.01, 1), s * 0.055, 0.98, -0.49)),
      ]),
  ],
  tapeWound: ['ebony', () => at(cyl(0.18, 0.18, 0.03, 30), 0, 0, -0.012, PI / 2)],
  terminal: [
    'cabinetL',
    () =>
      merge([
        at(rbox(0.84, 0.66, 0.62, 0.07, 3), 0, 0.4, -0.05),
        at(rbox(0.5, 0.08, 0.44, 0.03), 0, 0.04, 0),
        at(rbox(0.86, 0.06, 0.32, 0.02), 0, 0.04, 0.52, 0.1),
        ...each([0, 1, 2, 3], (r) => at(rbox(0.76, 0.03, 0.05, 0.008, 1), 0, 0.085 + r * 0.007, 0.61 - r * 0.062, 0.1)),
      ]),
  ],
  printer: [
    'cabinetL',
    () =>
      merge([
        at(rbox(1.1, 0.86, 0.8, 0.05), 0, 0.43, 0),
        at(rbox(1.0, 0.16, 0.56, 0.05), 0, 0.92, -0.05, -0.12),
        at(rbox(0.9, 0.03, 0.06, 0.01, 1), 0, 0.98, 0.18),
      ]),
  ],
  fanfold: [
    'paper',
    () => {
      const p = [];
      let x = 0;
      const pts = [
        [0, 0.98, 0.1],
        [0, 1.06, 0.26],
        [0, 0.96, 0.44],
        [0, 0.5, 0.5],
        [0, 0.07, 0.62],
      ];
      for (let i = 0; i < 11; i++) pts.push([0.04 * sin(i * 1.7), 0.04 + (i % 2) * 0.05 * Math.max(0, 1 - i / 9), 0.86 + i * 0.27]);
      const w = 0.36,
        pos = [],
        c = new THREE.CatmullRomCurve3(
          pts.map((q) => new THREE.Vector3(...q)),
          false,
          'centripetal',
        ).getPoints(60);
      for (let i = 0; i < 60; i++) {
        const a = c[i],
          b = c[i + 1];
        pos.push(a.x - w, a.y, a.z, a.x + w, a.y, a.z, b.x + w, b.y, b.z, a.x - w, a.y, a.z, b.x + w, b.y, b.z, b.x - w, b.y, b.z);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.computeVertexNormals();
      void p;
      void x;
      return g;
    },
  ],
  cableA: [
    'rubber',
    () =>
      merge(
        each([0, 1, 2, 3], (i) =>
          tube(
            [
              [-3.4, 0.03, i * 0.09],
              [-2.0, 0.03, 0.3 + i * 0.08],
              [-0.6, 0.03, -0.35 + i * 0.1],
              [0.9, 0.03, 0.25 + i * 0.07],
              [2.2, 0.03, -0.1 + i * 0.09],
              [3.5, 0.03, 0.2 + i * 0.05],
            ],
            0.026,
            6,
            44,
          ),
        ),
      ),
  ],
  cableB: [
    'rubber',
    () =>
      merge([
        tube(
          [
            [0, 0.028, 0],
            [0.7, 0.028, 0.5],
            [0.4, 0.028, 1.3],
            [-0.5, 0.028, 1.2],
            [-0.6, 0.04, 0.3],
            [0.3, 0.075, 0.2],
            [1.3, 0.028, 0.9],
            [2.2, 0.028, 0.6],
          ],
          0.026,
          6,
          60,
        ),
        at(rbox(0.26, 0.1, 0.14, 0.03), 2.34, 0.05, 0.56, 0, 0.3),
        ...each([-0.035, 0.035], (z) => at(cyl(0.012, 0.012, 0.11, 8), 2.52, 0.05, 0.505 + z, 0, 0.3, PI / 2)),
      ]),
  ],
  // a cabinet from another century, doors open, wheels inside, and there is room for somebody who can sit very still
  automat: [
    'trimWood',
    () =>
      merge([
        at(rbox(2.3, 0.07, 1.3, 0.02), 0, 1.16, 0),
        at(rbox(2.2, 0.06, 1.2, 0.02), 0, 0.17, 0),
        at(rbox(2.2, 0.95, 0.05, 0.01), 0, 0.66, -0.58),
        ...each([-1.08, -0.24, 1.08], (x) => at(rbox(0.05, 0.95, 1.16, 0.01), x, 0.66, 0)),
        at(rbox(2.16, 0.16, 0.05, 0.01), 0, 0.26, 0.58),
        ...each(
          [
            [-1.06, 0.5, 1.9],
            [-0.22, 0.4, 1.2],
            [1.06, 0.62, -2.0],
          ],
          ([x, w, a]) =>
            at(
              at(merge([rbox(w, 0.74, 0.04, 0.01), at(rbox(w - 0.12, 0.6, 0.02, 0.01), 0, 0, 0.022)]), (a > 0 ? w : -w) / 2, 0, 0),
              x,
              0.73,
              0.6,
              0,
              -a,
              0,
            ),
        ),
        ...each(
          [
            [-1, -0.5],
            [1, -0.5],
            [-1, 0.5],
            [1, 0.5],
          ],
          ([x, z]) => at(cyl(0.07, 0.07, 0.06, 14), x, 0.07, z, 0, 0, PI / 2),
        ),
        at(rbox(0.5, 0.05, 0.44, 0.02), 0.45, 0.36, 0.0),
        ...each([-0.18, 0.18], (z) => at(rbox(0.4, 0.14, 0.04, 0.01), 0.45, 0.27, z)),
      ]),
  ],

  // ---------------------------------------------------------------- the kitchen
  range: [
    'iron',
    () =>
      merge([
        at(rbox(4.6, 0.92, 1.15, 0.04), 0, 0.5, 0),
        at(rbox(4.75, 0.09, 1.3, 0.03), 0, 0.99, 0),
        ...each([-1.75, -0.6, 0.6, 1.75], (x) => at(rbox(0.86, 0.56, 0.06, 0.03), x, 0.5, 0.58)),
        ...each([-1.75, -0.6, 0.6, 1.75], (x) =>
          at(
            lathe(
              [
                [0, 0],
                [0.3, 0, 1],
                [0.31, 0.025],
                [0.24, 0.03],
                [0.22, 0.02],
                [0.1, 0.03],
                [0, 0.03],
              ],
              26,
              2,
            ),
            x,
            1.035,
            0.16,
          ),
        ),
        ...each([-1.2, 0, 1.2], (x) =>
          at(
            lathe(
              [
                [0, 0],
                [0.2, 0, 1],
                [0.21, 0.025],
                [0.14, 0.03],
                [0, 0.028],
              ],
              22,
              2,
            ),
            x,
            1.035,
            -0.32,
          ),
        ),
        at(rbox(4.6, 0.5, 0.08, 0.03), 0, 1.28, -0.58),
      ]),
  ],
  rangeBrass: [
    'brass',
    () =>
      merge([
        at(cyl(0.028, 0.028, 4.7, 10), 0, 0.94, 0.76, 0, 0, PI / 2),
        ...each([-2.3, -0.77, 0.77, 2.3], (x) => at(cyl(0.02, 0.02, 0.16, 8), x, 0.94, 0.68, PI / 2)),
        ...each([-1.75, -0.6, 0.6, 1.75], (x) => at(cyl(0.018, 0.018, 0.4, 8), x, 0.72, 0.65, 0, 0, PI / 2)),
        ...each([-2.05, -1.45, -0.9, -0.3, 0.3, 0.9, 1.45, 2.05], (x) => at(cyl(0.045, 0.045, 0.05, 12), x, 0.87, 0.62, PI / 2)),
      ]),
  ],
  hood: [
    'copper',
    () => {
      const s = new THREE.Shape();
      s.moveTo(-0.75, 0);
      s.lineTo(0.62, 0);
      s.lineTo(0.62, 0.22);
      s.bezierCurveTo(0.2, 0.5, -0.2, 0.9, -0.28, 1.9);
      s.lineTo(-0.75, 1.9);
      s.closePath();
      return merge([
        at(
          new THREE.ExtrudeGeometry(s, {
            depth: 4.7,
            bevelEnabled: true,
            bevelThickness: 0.03,
            bevelSize: 0.03,
            bevelSegments: 2,
            curveSegments: 14,
          }),
          2.35,
          3.1,
          0,
          0,
          -PI / 2,
          0,
        ),
        ...each([-2.0, -1.0, 0, 1.0, 2.0], (x) => at(ball(0.045, 8, 6), x, 3.22, 0.66)),
      ]);
    },
  ],
  pot: [
    'copper',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.27, 0, 1],
            [0.29, 0.03],
            [0.29, 0.34, 1],
            [0.305, 0.35],
            [0.3, 0.365, 1],
            [0.27, 0.35, 1],
            [0.27, 0.05],
            [0, 0.04],
          ],
          30,
          2,
        ),
        ...each([-1, 1], (s) =>
          at(
            tube(
              [
                [s * 0.29, 0.26, -0.07],
                [s * 0.37, 0.27, -0.05],
                [s * 0.37, 0.27, 0.05],
                [s * 0.29, 0.26, 0.07],
              ],
              0.014,
              6,
              12,
            ),
            0,
            0,
            0,
          ),
        ),
      ]),
  ],
  lid: [
    'copper',
    () =>
      merge([
        lathe(
          [
            [0.3, 0, 1],
            [0.29, 0.02],
            [0.16, 0.055],
            [0, 0.065],
          ],
          28,
          3,
        ),
        at(
          tube(
            [
              [-0.06, 0.06, 0],
              [-0.05, 0.12, 0],
              [0.05, 0.12, 0],
              [0.06, 0.06, 0],
            ],
            0.012,
            6,
            12,
          ),
          0,
          0,
          0,
        ),
      ]),
  ],
  skillet: [
    'iron',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.21, 0, 1],
            [0.27, 0.065],
            [0.275, 0.07, 1],
            [0.255, 0.068, 1],
            [0.2, 0.015],
            [0, 0.012],
          ],
          28,
          2,
        ),
        at(rbox(0.42, 0.025, 0.05, 0.01, 1), 0.46, 0.085, 0, 0, 0, 0.12),
      ]),
  ],
  liver: ['meat', () => at(rough(new THREE.SphereGeometry(0.15, 18, 12), 0.06, 7, 3), 0, 0.045, 0, 0, 0, 0, [1.05, 0.28, 0.72])],
  hangPans: [
    'copper',
    () =>
      merge(
        each([-1.6, -1.05, -0.5, 0.1, 0.75, 1.45], (x, i) => {
          const r = 0.16 + (i % 3) * 0.055;
          return at(
            merge([
              at(
                lathe(
                  [
                    [0, 0],
                    [r * 0.85, 0, 1],
                    [r, 0.07],
                    [r * 0.93, 0.07, 1],
                    [r * 0.8, 0.012],
                    [0, 0.012],
                  ],
                  24,
                  2,
                ),
                0,
                -0.42 - r,
                0.02,
                PI / 2,
              ),
              at(rbox(0.045, 0.4, 0.02, 0.008, 1), 0, -0.22, 0.03),
            ]),
            x,
            0,
            0.1,
            0,
            i % 2 ? 0.25 : -0.2,
            0,
          );
        }),
      ),
  ],
  panRail: [
    'iron',
    () =>
      merge([
        at(cyl(0.022, 0.022, 3.9, 8), 0, 0, 0.1, 0, 0, PI / 2),
        ...each([-1.8, 0, 1.8], (x) => at(rbox(0.05, 0.05, 0.14, 0.01, 1), x, 0, 0.05)),
        ...each([-1.6, -1.05, -0.5, 0.1, 0.75, 1.45], (x) => at(new THREE.TorusGeometry(0.03, 0.007, 5, 10), x, -0.03, 0.12)),
      ]),
  ],
  butcher: [
    'pine',
    () =>
      merge([
        at(rbox(3.3, 0.16, 1.25, 0.03), 0, 0.92, 0),
        at(rbox(3.0, 0.06, 1.0, 0.02), 0, 0.3, 0),
        ...each(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ],
          ([a, b]) => at(rbox(0.16, 0.86, 0.16, 0.02), a * 1.42, 0.43, b * 0.46),
        ),
        at(rbox(2.9, 0.14, 0.05, 0.01), 0, 0.78, 0.5),
        at(rbox(2.9, 0.14, 0.05, 0.01), 0, 0.78, -0.5),
      ]),
  ],
  boardCut: ['pine', () => merge([rbox(0.74, 0.05, 0.46, 0.02), at(rbox(0.16, 0.05, 0.12, 0.02), 0.44, 0, 0)])],
  cleaver: [
    'steelO',
    () =>
      merge([
        at(
          extr(
            [
              [-0.17, -0.07],
              [0.15, -0.07],
              [0.16, 0.08],
              [-0.17, 0.08],
            ],
            0.012,
            0.004,
          ),
          0,
          0.1,
          0,
        ),
        at(rbox(0.18, 0.035, 0.03, 0.01, 1), 0.25, 0.14, 0),
      ]),
  ],
  cabbage: [
    'leaf',
    () => {
      const r = rnd(5),
        p = [new THREE.SphereGeometry(0.13, 14, 10)];
      for (let i = 0; i < 9; i++) {
        const g = new THREE.SphereGeometry(0.155, 9, 6, r() * 6, 1.9, 0.5, 1.6);
        p.push(at(g, 0, 0, 0, r() * 0.8, i * 0.7, 0, 1 + r() * 0.2));
      }
      return at(merge(p), 0, 0.15, 0);
    },
  ],
  carrots: [
    'carrot',
    () => {
      const r = rnd(8),
        p = [];
      for (let i = 0; i < 6; i++)
        p.push(
          tint(
            at(
              new THREE.ConeGeometry(0.032, 0.3, 9),
              -0.12 + i * 0.05,
              0.03 + (i % 2) * 0.03,
              (r() - 0.5) * 0.08,
              PI / 2,
              (r() - 0.5) * 0.4,
              0,
            ),
            [0.92, 0.36, 0.07],
          ),
          tint(
            at(new THREE.ConeGeometry(0.03, 0.16, 5), -0.12 + i * 0.05, 0.04 + (i % 2) * 0.03, -0.22, -PI / 2, 0, 0),
            [0.18, 0.36, 0.08],
          ),
        );
      return merge(p);
    },
  ],
  bread: [
    'crust',
    () => {
      const g = at(rough(new THREE.SphereGeometry(0.2, 22, 14), 0.02, 9, 2), 0, 0.1, 0, 0, 0, 0, [1.35, 0.62, 0.85]);
      return g;
    },
  ],
  cheese: [
    'cheeseM',
    () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.absarc(0, 0, 0.3, 0.5, TAU, false);
      s.closePath();
      return at(
        new THREE.ExtrudeGeometry(s, {
          depth: 0.17,
          bevelEnabled: true,
          bevelSize: 0.012,
          bevelThickness: 0.012,
          bevelSegments: 2,
          curveSegments: 28,
        }),
        0,
        0.012,
        0,
        -PI / 2,
      );
    },
  ],
  sack: [
    'linen',
    () => {
      const g = lathe(
          [
            [0, 0],
            [0.34, 0.02],
            [0.44, 0.16],
            [0.42, 0.5],
            [0.33, 0.8],
            [0.17, 0.92],
            [0.12, 0.98],
            [0.2, 1.1],
            [0.16, 1.12],
            [0, 1.02],
          ],
          30,
          4,
        ),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i),
          a = Math.atan2(z, x),
          k = 1 + 0.06 * sin(a * 5 + y * 3) + 0.05 * sin(a * 11 - y * 7) * (y > 0.75 ? 2 : 0.6);
        p.setX(i, x * k);
        p.setZ(i, z * k * 0.9);
      }
      g.computeVertexNormals();
      return g;
    },
  ],
  rope1: ['timber', () => at(hoop(0.135, 0.02, 20), 0, 0.965, 0)],
  jars: [
    'glassMix',
    () => {
      const r = rnd(31),
        p = [],
        C = [
          [0.42, 0.1, 0.03],
          [0.55, 0.36, 0.06],
          [0.16, 0.26, 0.07],
          [0.4, 0.03, 0.08],
          [0.62, 0.55, 0.36],
        ];
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 15; i++) {
          if (r() < 0.12) continue;
          const h = 0.2 + r() * 0.12,
            q = 0.07 + r() * 0.03,
            x = -1.62 + i * 0.23;
          p.push(
            tint(
              at(
                lathe(
                  [
                    [0, 0],
                    [q, 0, 1],
                    [q, h * 0.78],
                    [q * 0.7, h * 0.9],
                    [q * 0.7, h, 1],
                    [0, h],
                  ],
                  12,
                  2,
                ),
                x,
                row * 0.62,
                0,
              ),
              C[Math.floor(r() * 5)],
            ),
            tint(at(cyl(q * 0.76, q * 0.76, 0.03, 12), x, row * 0.62 + h, 0), [0.45, 0.38, 0.28]),
          );
        }
      return merge(p);
    },
  ],
  jarShelf: [
    'trimWood',
    () =>
      merge([
        ...each([0, 1], (i) => at(rbox(3.6, 0.05, 0.34, 0.01), 0, -0.03 + i * 0.62, 0)),
        ...each([-1.6, 0, 1.6], (x) => at(rbox(0.05, 0.24, 0.3, 0.01), x, -0.16, -0.02)),
      ]),
  ],
  slate: [
    'trimWood',
    () => {
      const w = 0.95,
        h = 1.3,
        t = 0.09;
      return merge([
        at(rbox(w * 2, t, 0.07, 0.02), 0, h - t / 2, 0),
        at(rbox(w * 2, t, 0.07, 0.02), 0, -h + t / 2, 0),
        at(rbox(t, h * 2, 0.07, 0.02), -w + t / 2, 0, 0),
        at(rbox(t, h * 2, 0.07, 0.02), w - t / 2, 0, 0),
      ]);
    },
  ],

  // ---------------------------------------------------------------- the stable
  stall: [
    'timber',
    () => {
      const p = [];
      for (const x of [-1.5, 1.5]) p.push(at(rbox(0.2, 3.3, 0.2, 0.03), x, 1.65, 0));
      for (let i = 0; i < 7; i++) p.push(at(rbox(2.84, 0.205, 0.07, 0.015), 0, 0.15 + i * 0.215, (i % 2) * 0.012));
      p.push(at(rbox(3.2, 0.2, 0.24, 0.03), 0, 3.36, 0), at(rbox(2.9, 0.13, 0.16, 0.03), 0, 1.7, 0));
      return merge(p);
    },
  ],
  stallSide: [
    'timber',
    () => {
      const p = [];
      for (let i = 0; i < 8; i++) p.push(at(rbox(0.07, 0.205, 3.4, 0.015), 0, 0.15 + i * 0.215, -1.7));
      p.push(at(rbox(0.14, 0.13, 3.5, 0.03), 0, 1.88, -1.7), at(rbox(0.2, 3.3, 0.2, 0.03), 0, 1.65, -3.4));
      return merge(p);
    },
  ],
  stallIron: [
    'iron',
    () =>
      merge([
        ...each([-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2], (x) => at(cyl(0.018, 0.018, 0.86, 8), x, 2.18, 0)),
        at(rbox(2.8, 0.05, 0.05, 0.01, 1), 0, 2.62, 0),
        at(hoop(0.09, 0.016, 16), 1.1, 1.2, 0.08, PI / 2),
      ]),
  ],
  hay: ['strawM', () => leafy(rough(at(rbox(1.25, 0.6, 0.64, 0.06, 4), 0, 0.3, 0), 0.05, 5, 3), 420, 0.2, 9)],
  hayTwine: ['timber', () => merge(each([-0.34, 0.34], (x) => at(rbox(0.018, 0.63, 0.67, 0.008, 1), x, 0.3, 0)))],
  haystack: [
    'strawM',
    () =>
      leafy(
        rough(
          at(
            lathe(
              [
                [1.7, 0],
                [1.6, 0.3],
                [1.15, 0.85],
                [0.55, 1.35],
                [0, 1.55],
              ],
              30,
              5,
            ),
            0,
            0,
            0,
          ),
          0.3,
          1.4,
          7,
        ),
        1500,
        0.32,
        19,
      ),
  ],
  fork: ['timber', () => at(cyl(0.022, 0.026, 1.7, 8), 0, 0.85, 0)],
  forkIron: [
    'iron',
    () =>
      merge([
        at(
          tube(
            [
              [-0.13, 2.08, 0],
              [-0.12, 1.8, 0.02],
              [0, 1.72, 0],
              [0.12, 1.8, 0.02],
              [0.13, 2.08, 0],
            ],
            0.012,
            6,
            20,
          ),
          0,
          0,
          0,
        ),
        at(cyl(0.012, 0.012, 0.38, 6), 0, 1.9, 0),
      ]),
  ],
  trough: [
    'timber',
    () =>
      merge([
        at(rbox(2.2, 0.09, 0.62, 0.02), 0, 0.18, 0),
        ...each([-1, 1], (s) => at(rbox(2.2, 0.5, 0.08, 0.02), 0, 0.42, s * 0.31, s * -0.12)),
        ...each([-1.06, 1.06], (x) => at(rbox(0.08, 0.5, 0.62, 0.02), x, 0.42, 0)),
        ...each([-0.8, 0.8], (x) => at(rbox(0.12, 0.16, 0.7, 0.02), x, 0.07, 0)),
      ]),
  ],
  troughWater: ['water', () => at(new THREE.PlaneGeometry(2.06, 0.6), 0, 0.55, 0, -PI / 2)],
  saddleRack: [
    'timber',
    () =>
      merge([
        at(rbox(1.0, 0.12, 0.16, 0.03), 0, 1.06, 0),
        ...each([-0.4, 0.4], (x) =>
          merge([at(rbox(0.08, 1.16, 0.08, 0.02), x, 0.54, 0.22, -0.36), at(rbox(0.08, 1.16, 0.08, 0.02), x, 0.54, -0.22, 0.36)]),
        ),
      ]),
  ],
  saddle: [
    'leather',
    () => {
      const g = new THREE.CylinderGeometry(0.3, 0.34, 0.74, 26, 8, true, -PI * 0.62, PI * 1.24),
        p = g.attributes.position;
      g.rotateZ(PI / 2);
      g.rotateX(-PI / 2 + PI);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setY(i, p.getY(i) + 0.55 * x * x + (x > 0.2 ? (x - 0.2) * 0.5 : 0));
      }
      g.computeVertexNormals();
      return merge([
        at(g, 0, 0.94, 0),
        at(ball(0.07, 10, 8), 0.36, 1.42, 0),
        ...each([-1, 1], (s) =>
          at(
            tube(
              [
                [0.05, 1.0, s * 0.33],
                [0.06, 0.72, s * 0.4],
                [0.06, 0.52, s * 0.41],
              ],
              0.018,
              5,
              8,
            ),
            0,
            0,
            0,
          ),
        ),
      ]);
    },
  ],
  // somebody's first horse
  toyHorse: [
    'pine',
    () =>
      merge([
        at(new THREE.CapsuleGeometry(0.25, 0.62, 8, 18), 0, 0.98, 0, 0, 0, PI / 2),
        at(horseHead(0.92, 0.13), 0.52, 1.12, 0, 0, PI, 0.12),
        ...each(
          [
            [-0.34, 0.14, 0.1],
            [-0.34, -0.14, 0.1],
            [0.36, 0.14, -0.08],
            [0.36, -0.14, -0.08],
          ],
          ([x, z, r]) =>
            at(
              lathe(
                [
                  [0.05, 0],
                  [0.055, 0.07],
                  [0.038, 0.16],
                  [0.045, 0.4],
                  [0.085, 0.72],
                  [0, 0.76],
                ],
                12,
                3,
              ),
              x + r * 0.9,
              0.16,
              z,
              0,
              0,
              r,
            ),
        ),
        at(rbox(1.36, 0.08, 0.56, 0.02), 0, 0.14, 0),
      ]),
  ],
  toyTrim: [
    'crimsonNo',
    () =>
      merge([
        at(new THREE.CylinderGeometry(0.262, 0.262, 0.34, 22, 1, true, PI * 0.18, PI * 0.64), 0.0, 0.985, 0, 0, 0, PI / 2),
        ...each(
          [
            [-0.5, -0.31],
            [0.5, -0.31],
            [-0.5, 0.31],
            [0.5, 0.31],
          ],
          ([x, z]) => at(cyl(0.12, 0.12, 0.06, 20), x, 0.12, z, PI / 2),
        ),
      ]),
  ],
  toyMane: [
    'strawM',
    () =>
      leafy(
        merge([at(rbox(0.12, 0.62, 0.06, 0.02), 0.2, 1.62, 0, 0, 0, 0.42), at(rbox(0.12, 0.46, 0.06, 0.02), -0.66, 0.92, 0, 0, 0, -0.35)]),
        260,
        0.17,
        5,
      ),
  ],
  cartWheel: [
    'timber',
    () =>
      merge([
        at(new THREE.TorusGeometry(0.62, 0.055, 8, 36), 0, 0, 0),
        at(cyl(0.11, 0.11, 0.2, 14), 0, 0, 0, PI / 2),
        ...each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], (i) =>
          at(rbox(0.05, 0.54, 0.05, 0.015, 1), cos((i * TAU) / 10) * 0.35, sin((i * TAU) / 10) * 0.35, 0, 0, 0, (i * TAU) / 10 + PI / 2),
        ),
      ]),
  ],
  lanternS: [
    'iron',
    () =>
      merge([
        at(cyl(0.17, 0.17, 0.05, 14), 0, 0, 0),
        at(
          lathe(
            [
              [0.17, 0],
              [0.15, 0.06],
              [0.07, 0.12],
              [0.05, 0.17],
              [0, 0.18],
            ],
            14,
            3,
          ),
          0,
          0.36,
          0,
        ),
        ...each([0, 1, 2, 3], (i) => at(cyl(0.008, 0.008, 0.36, 5), cos((i * PI) / 2) * 0.15, 0.18, sin((i * PI) / 2) * 0.15)),
        at(new THREE.TorusGeometry(0.1, 0.012, 6, 18), 0, 0.62, 0),
      ]),
  ],
  lanternGlow: ['glow', () => at(cyl(0.075, 0.09, 0.24, 12), 0, 0.18, 0)],

  // ---------------------------------------------------------------- in the box: things people keep with their chessmen
  pencil: [
    'varnish',
    () =>
      merge([
        tint(at(cyl(0.34, 0.34, 8.2, 6), 0, 0, 0), [0.86, 0.5, 0.045]),
        tint(at(cyl(0.34, 0.075, 1.15, 24), 0, 4.67, 0), [0.74, 0.53, 0.32]),
        tint(at(cyl(0.078, 0.004, 0.32, 14), 0, 5.4, 0), [0.03, 0.03, 0.035]),
        tint(
          at(
            lathe(
              [
                [0.36, 0, 1],
                [0.37, 0.08],
                [0.34, 0.14],
                [0.37, 0.22],
                [0.34, 0.3],
                [0.37, 0.38],
                [0.36, 0.6, 1],
              ],
              26,
              2,
            ),
            0,
            -4.68,
            0,
          ),
          [0.62, 0.5, 0.24],
        ),
        tint(at(cyl(0.31, 0.33, 0.6, 24), 0, -4.95, 0), [0.8, 0.36, 0.32]),
      ]),
  ],
  matchS: [
    'varnish',
    () =>
      merge([
        tint(at(rbox(0.26, 5.0, 0.26, 0.02, 1), 0, 0, 0), [0.78, 0.6, 0.38]),
        tint(at(rough(new THREE.SphereGeometry(0.27, 16, 12), 0.05, 6, 4), 0, 2.62, 0, 0, 0, 0, [1, 1.45, 1]), [0.17, 0.1, 0.09]),
      ]),
  ],
  // a man of another game: draughts
  draught: [
    'boxwood',
    () =>
      lathe(
        [
          [0, 0],
          [1.38, 0, 1],
          [1.45, 0.07],
          [1.45, 0.43],
          [1.39, 0.5, 1],
          [1.28, 0.5, 1],
          [1.21, 0.42],
          [1.12, 0.42, 1],
          [1.07, 0.48, 1],
          [0.97, 0.48, 1],
          [0.92, 0.41],
          [0.62, 0.41, 1],
          [0.57, 0.47, 1],
          [0.45, 0.47, 1],
          [0.4, 0.4],
          [0, 0.4],
        ],
        72,
        2,
      ),
  ],
  coinBig: [
    'brass',
    () => {
      const p = [
        lathe(
          [
            [0, 0],
            [1.24, 0, 1],
            [1.3, 0.03],
            [1.3, 0.17],
            [1.24, 0.2, 1],
            [1.12, 0.2, 1],
            [1.08, 0.165, 1],
            [0, 0.165],
          ],
          72,
          2,
        ),
      ];
      for (let i = 0; i < 60; i++)
        p.push(
          at(
            rbox(0.05, 0.13, 0.03, 0.005, 1),
            cos((i * TAU) / 60) * 1.305,
            0.1,
            sin((i * TAU) / 60) * 1.305,
            0,
            (-i * TAU) / 60 + PI / 2,
            0,
          ),
        );
      const s = new THREE.Shape(),
        H = [
          [0.52, -0.74],
          [0.52, -0.6],
          [0.4, -0.54],
          [0.3, -0.36],
          [0.19, -0.1],
          [0.15, 0.12],
          [0.31, 0.18],
          [0.31, 0.27],
          [0.17, 0.31],
        ];
      s.moveTo(-0.52, -0.74);
      for (const [x, y] of H) s.lineTo(x, y);
      s.absarc(0, 0.5, 0.255, -0.85, PI + 0.85, false);
      for (const [x, y] of H.reverse()) s.lineTo(-x, y);
      s.closePath();
      p.push(
        at(
          new THREE.ExtrudeGeometry(s, {
            depth: 0.035,
            bevelEnabled: true,
            bevelSize: 0.045,
            bevelThickness: 0.045,
            bevelSegments: 3,
            curveSegments: 20,
          }),
          0,
          0.165,
          0,
          -PI / 2,
        ),
      );
      for (let i = 0; i < 44; i++)
        p.push(at(new THREE.SphereGeometry(0.035, 6, 4), cos((i * TAU) / 44) * 0.98, 0.17, sin((i * TAU) / 44) * 0.98));
      return merge(p);
    },
  ],
  clip: [
    'steelO',
    () =>
      at(
        tube(
          [
            [-0.3, 0, 1.2],
            [-0.3, 0, -1.0],
            [-0.12, 0, -1.35],
            [0.18, 0, -1.35],
            [0.34, 0, -1.0],
            [0.34, 0, 1.3],
            [0.16, 0, 1.62],
            [-0.36, 0, 1.62],
            [-0.52, 0, 1.3],
            [-0.52, 0, -0.7],
          ],
          0.055,
          8,
          90,
        ),
        0,
        0.06,
        0,
      ),
  ],
  buttonB: [
    'varnish',
    () => {
      const s = new THREE.Shape();
      s.absarc(0, 0, 1.0, 0, TAU, false);
      for (const [x, y] of [
        [-0.24, -0.24],
        [0.24, -0.24],
        [-0.24, 0.24],
        [0.24, 0.24],
      ]) {
        const h = new THREE.Path();
        h.absarc(x, y, 0.12, 0, TAU, true);
        s.holes.push(h);
      }
      return tint(
        at(
          new THREE.ExtrudeGeometry(s, {
            depth: 0.12,
            bevelEnabled: true,
            bevelSize: 0.09,
            bevelThickness: 0.07,
            bevelSegments: 3,
            curveSegments: 40,
          }),
          0,
          0.07,
          0,
          -PI / 2,
        ),
        [0.1, 0.15, 0.2],
      );
    },
  ],
  hingeB: [
    'brass',
    () =>
      merge([
        ...each([-1, 1], (s) => at(rbox(2.2, 1.7, 0.09, 0.04), 0, s * 0.95, 0)),
        at(cyl(0.17, 0.17, 2.24, 18), 0, 0, 0.1, 0, 0, PI / 2),
        ...each([-0.75, 0, 0.75], (x) =>
          [-1, 1].map((s) =>
            at(
              lathe(
                [
                  [0, 0],
                  [0.15, 0, 1],
                  [0.11, 0.05],
                  [0, 0.06],
                ],
                16,
                2,
              ),
              x,
              s * 1.15,
              0.04,
              PI / 2,
            ),
          ),
        ).flat(),
      ]),
  ],
};

export function partMats3(S, G) {
  const V = (a, b, c) => ({ value: new THREE.Color(a, b, c) }),
    M = (name, color, roughness, o = {}) => new THREE.MeshStandardMaterial({ name, color, roughness, ...o });
  return {
    cabinet: S({
      name: 'cabinet',
      set: 'iron',
      scale: 1.6,
      metalness: 0.35,
      bump: 0.1,
      body: /* glsl */ `{ sCol = vec3( 0.040, 0.047, 0.060 ) * ( 0.75 + 0.5 * s.h ) * ( 1.0 + 0.6 * smoothstep( 0.6, 0.9, N0.y ) ); sRough = 0.36 + 0.1 * s.h; }`,
    }),
    tube: M('tube', 0x000000, 0.5, { emissive: 0xb4dcff, emissiveIntensity: 4.2 }),
    steelL: S({
      name: 'steelL',
      set: 'iron',
      scale: 1.1,
      metalness: 0.7,
      bump: 0.15,
      body: /* glsl */ `{ sCol = vec3( 0.36, 0.39, 0.43 ) * ( 0.75 + 0.45 * s.h ); sRough = 0.36; }`,
    }),
    cabinetL: S({
      name: 'cabinetL',
      set: 'plaster',
      scale: 1.2,
      bump: 0.08,
      body: /* glsl */ `{ sCol = vec3( 0.50, 0.47, 0.40 ) * ( 0.85 + 0.2 * s.h ); sRough = 0.45; }`,
    }),
    // rows of little lamps; each thinks at its own speed
    leds: S({
      name: 'leds',
      set: 'iron',
      scale: 1,
      bump: 0,
      space: 'object',
      uniforms: { uLed: { value: 1 } },
      body: /* glsl */ `{ vec2 q = P.xy / vec2( 0.050, 0.0653 ); vec2 id = floor( q ), f = fract( q ) - 0.5; vec2 w = floor( vWPos.xz * 1.1 + 0.5 ); float h0 = hash12( id + w * 13.0 ), row = hash12( vec2( id.y, w.x + w.y * 7.0 ) ); float rate = 1.0 + 9.0 * hash12( vec2( id.y * 3.0, w.x ) ); float on = step( 0.52, hash12( id + w * 5.0 + floor( gTime * rate + h0 * 7.0 ) * 1.7 ) ) * step( 0.22, row ); float px = fwidth( q.y ) * 0.7; float d = max( abs( f.x ) * 1.5, abs( f.y ) * 2.6 ); float a = smoothstep( 0.42 + px, 0.42 - px, d );
      vec3 c = row < 0.62 ? vec3( 0.10, 0.75, 1.0 ) : row < 0.88 ? vec3( 0.30, 1.0, 0.42 ) : vec3( 1.0, 0.62, 0.14 ); sCol = vec3( 0.012 ); sRough = 0.18; sMetal = 0.0; sEmi = c * a * on * 2.6 * uLed + c * a * 0.03 * uLed; }`,
    }),
    rubber: M('rubber', 0x0e0e10, 0.55),
    copper: S({
      name: 'copper',
      set: 'brass',
      scale: 1.0,
      metalness: 1,
      bump: 0.45,
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.33 ) ); sCol = vec3( 0.88, 0.42, 0.25 ) * ( 0.55 + 0.9 * l ); sRough = clamp( s.rough * 0.85, 0.12, 1.0 ); }`,
    }),
    meat: M('meat', 0x4a1c12, 0.28),
    carrot: M('carrot', 0xffffff, 0.6, { vertexColors: true }),
    varnish: S({
      name: 'varnish',
      set: 'cloth',
      scale: 0.8,
      bump: 0.06,
      space: 'object',
      vertexColors: true,
      body: /* glsl */ `{ sCol = vec3( 0.86 + 0.2 * s.h ); sRough = 0.24; }`,
    }),
    crust: S({
      name: 'crust',
      set: 'carved',
      scale: 0.5,
      bump: 1.0,
      body: /* glsl */ `{ sCol = mix( vec3( 0.20, 0.075, 0.022 ), vec3( 0.58, 0.32, 0.12 ), s.h ); sRough = 0.7; }`,
    }),
    cheeseM: M('cheese', 0xd9a441, 0.45),
    strawM: S({
      name: 'strawM',
      set: 'straw',
      scale: 1.1,
      bump: 0.6,
      side: THREE.DoubleSide,
      noflip: true,
      body: /* glsl */ `{ sCol = mix( vec3( 0.24, 0.155, 0.055 ), vec3( 0.68, 0.51, 0.23 ), s.h ) * uTint; sRough = 0.7; sAO = 1.0 - 0.35 * exp( - max( P.y, 0.0 ) * 2.0 ); }`,
    }),
    crimsonNo: M('toyPaint', 0x1f5f6e, 0.4),
    felt2: S({
      name: 'felt2',
      set: 'cloth',
      scale: 1.1,
      bump: 0.6,
      uniforms: { uFl: V(0.03, 0.12, 0.07) },
      body: /* glsl */ `{ sCol = uFl * ( 0.75 + 0.5 * s.h ); sRough = 0.95; }`,
    }),
    boxWood: S({
      name: 'boxWood',
      set: 'oak',
      scale: 7.0,
      bump: 0.7,
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); sCol = mix( vec3( 0.10, 0.045, 0.018 ), vec3( 0.40, 0.215, 0.095 ), smoothstep( 0.006, 0.11, l ) ) * uTint; sRough = 0.38; float low = exp( - max( vWPos.y, 0.0 ) * 0.5 ); sAO = 1.0 - 0.5 * low; }`,
    }),
  };
}
void tinted;
void drape;
void box;
