// Furniture and strange machines for the places of places.js. Same rules as in kit.js: metres, y = 0 is the floor, made when first needed, one draw call per kind.
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe } from './geo.js';

const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos;
export const rnd = (seed) => {
  let s = seed * 9301 + 49297;
  return () => (s = (s * 48271 + 11) % 2147483647) / 2147483647;
};
/** a pipe, a rope, a cable along points */
export const tube = (pts, r = 0.04, seg = 8, n = null, closed = false) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      closed,
    ),
    n || pts.length * 5,
    r,
    seg,
    closed,
  );
export const hoop = (r, t, seg = 24, arc = TAU) => new THREE.TorusGeometry(r, t, 8, seg, arc).rotateX(PI / 2);
export const leg = (h, r = 0.045) =>
  lathe(
    [
      [0, 0],
      [r * 0.6, 0],
      [r * 0.55, h * 0.2],
      [r, h * 0.55],
      [r * 0.7, h * 0.72],
      [r * 1.1, h * 0.8, 1],
      [r * 1.15, h],
    ],
    10,
    2,
  );
export const ball = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
export const extr = (pts, d, b = 0.02) => {
  const s = new THREE.Shape();
  pts.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 8,
  }).translate(0, 0, -d / 2);
};
/** a cloth with folds: w wide, h high, hangs from y = h. deep folds */
export const drape = (w, h, folds, depth, nx = 60, ny = 10, gather = 0) => {
  const g = new THREE.PlaneGeometry(w, h, nx, ny),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5,
      v = 0.5 - p.getY(i) / h;
    const a = u * folds * TAU;
    const k = 0.35 + 0.65 * v;
    p.setZ(i, (sin(a) + 0.35 * sin(a * 2.13 + 1.7) + 0.2 * sin(a * 0.47)) * depth * k);
    p.setX(i, p.getX(i) + cos(a) * depth * 0.45 * k - gather * v * (1 - v) * 4 * (u - 0.5) * w * 0.2);
    p.setY(i, p.getY(i) + h / 2 + 0.03 * sin(a) * v);
  }
  g.computeVertexNormals();
  return g;
};

/** the two pages of an open book, flat, foot at 0 */
const spread = () => {
  const g = new THREE.PlaneGeometry(0.72, 0.46, 24, 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.36;
    p.setZ(i, 0.07 * Math.pow(Math.max(0, 1 - Math.abs(x)), 0.5) * (Math.abs(x) < 0.02 ? 0.3 : 1) + 0.012);
  }
  g.rotateX(-PI / 2);
  g.computeVertexNormals();
  return g;
};

export const PARTS = {
  // ---------------------------------------------------------------- tables, chairs, things people sit at
  desk: [
    'trimWood',
    () =>
      merge([
        at(rbox(1.9, 0.07, 1.1, 0.02), 0, 0.9, 0),
        at(rbox(1.7, 0.13, 0.92, 0.015), 0, 0.8, 0),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(leg(0.75, 0.055), a * 0.8, 0, b * 0.42)),
      ]),
  ],
  deskBig: [
    'trimWood',
    () =>
      merge([
        at(rbox(3.2, 0.1, 1.5, 0.03), 0, 0.92, 0),
        at(rbox(2.9, 0.16, 1.2, 0.015), 0, 0.8, 0),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(leg(0.75, 0.085), a * 1.36, 0, b * 0.56)),
        at(rbox(2.7, 0.08, 0.12, 0.02), 0, 0.2, 0),
        ...[-1, 1].map((a) => at(rbox(0.1, 0.08, 1.1, 0.02), a * 1.36, 0.2, 0)),
      ]),
  ],
  marbleTop: [
    'marble',
    () =>
      at(
        lathe(
          [
            [0, 0],
            [0.62, 0, 1],
            [0.64, 0.03],
            [0.62, 0.07, 1],
            [0, 0.07],
          ],
          40,
          3,
        ),
        0,
        0.86,
        0,
      ),
  ],
  ironFoot: [
    'iron',
    () =>
      merge([
        at(
          lathe(
            [
              [0, 0],
              [0.09, 0],
              [0.05, 0.1],
              [0.045, 0.5],
              [0.08, 0.62],
              [0.05, 0.7],
              [0.12, 0.84],
              [0, 0.86],
            ],
            14,
            4,
          ),
          0,
          0,
          0,
        ),
        ...[0, 1, 2].map((i) => {
          const a = (i * TAU) / 3;
          return at(
            tube(
              [
                [0.04, 0.34, 0],
                [0.22, 0.3, 0],
                [0.34, 0.08, 0],
                [0.46, 0.03, 0],
              ],
              0.028,
              6,
              12,
            ),
            0,
            0,
            0,
            0,
            a,
            0,
          );
        }),
        ...[0, 1, 2].map((i) => at(ball(0.045, 8, 6), cos((i * TAU) / 3) * 0.47, 0.04, -sin((i * TAU) / 3) * 0.47)),
      ]),
  ],
  boardS: ['boardTop', () => rbox(0.7, 0.045, 0.7, 0.008, 1)],
  armchair: [
    'leather',
    () =>
      merge([
        at(rbox(1.0, 0.28, 0.9, 0.09, 3), 0, 0.42, 0.03),
        at(rbox(1.0, 0.95, 0.24, 0.11, 3), 0, 0.88, -0.42, -0.14),
        ...[-1, 1].map((s) => at(rbox(0.22, 0.42, 0.95, 0.1, 3), s * 0.52, 0.62, 0)),
        ...[-1, 1].map((s) => at(rbox(0.2, 0.7, 0.2, 0.09, 3), s * 0.48, 1.05, -0.36)),
        at(rbox(0.78, 0.14, 0.66, 0.06, 3), 0, 0.61, 0.08),
      ]),
  ],
  armFeet: [
    'trimWood',
    () =>
      merge(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(leg(0.3, 0.05), a * 0.42, 0, b * 0.36)),
      ),
  ],
  // ---------------------------------------------------------------- hall of the tournament
  ropePost: [
    'brass',
    () =>
      lathe(
        [
          [0, 0],
          [0.19, 0, 1],
          [0.2, 0.03],
          [0.12, 0.07],
          [0.035, 0.1],
          [0.03, 0.86],
          [0.055, 0.9],
          [0.03, 0.94],
          [0.065, 1.0],
          [0.05, 1.07],
          [0, 1.09],
        ],
        18,
        4,
      ),
  ],
  rope: [
    'red',
    () =>
      tube(
        Array.from({ length: 9 }, (_, i) => {
          const u = i / 8;
          return [-1.5 + 3 * u, 0.9 - 0.34 * (1 - (2 * u - 1) ** 2), 0];
        }),
        0.045,
        8,
        30,
      ),
  ],
  podium: ['trimWood', () => merge([at(rbox(7.6, 0.34, 3.4, 0.04), 0, 0.17, 0), at(rbox(8.2, 0.17, 3.9, 0.04), 0, 0.085, 0.2)])],
  demoFrame: [
    'trimWood',
    () =>
      merge([
        ...[-1, 1].map((s) => at(rbox(0.34, 6.5, 0.26, 0.05), s * 3.08, 0, 0)),
        ...[-1, 1].map((s) => at(rbox(6.5, 0.34, 0.26, 0.05), 0, s * 3.08, 0)),
        at(rbox(6.1, 6.1, 0.1, 0.02), 0, 0, -0.08),
        at(rbox(4.4, 0.5, 0.3, 0.06), 0, 3.6, 0.02),
      ]),
  ],
  spot: [
    'iron',
    () =>
      merge([
        at(
          lathe(
            [
              [0.02, 0],
              [0.12, 0.02],
              [0.16, 0.1],
              [0.2, 0.5, 1],
              [0.19, 0.5],
              [0.15, 0.1],
              [0.02, 0.05],
            ],
            18,
            3,
          ),
          0,
          0,
          0,
          PI,
          0,
          0,
        ),
        at(cyl(0.02, 0.02, 1.4, 6), 0, 0.6, 0),
      ]),
  ],
  floorLamp: [
    'brass',
    () =>
      lathe(
        [
          [0, 0],
          [0.22, 0, 1],
          [0.23, 0.03],
          [0.1, 0.07],
          [0.025, 0.12],
          [0.022, 1.0],
          [0.05, 1.04],
          [0.022, 1.08],
          [0.02, 1.95],
          [0, 1.96],
        ],
        18,
        4,
      ),
  ],
  lampShade: [
    'shade',
    () =>
      lathe(
        [
          [0.36, 0],
          [0.34, 0.02],
          [0.2, 0.38],
          [0.21, 0.4],
        ],
        28,
        3,
      ),
  ],
  bankLamp: [
    'brass',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.13, 0, 1],
            [0.135, 0.025],
            [0.05, 0.05],
            [0.018, 0.07],
            [0.016, 0.38],
            [0, 0.39],
          ],
          14,
          3,
        ),
        at(rbox(0.05, 0.03, 0.2, 0.01, 1), 0, 0.38, 0.03),
      ]),
  ],
  bankShade: [
    'shadeGreen',
    () => {
      const g = new THREE.CylinderGeometry(0.11, 0.11, 0.46, 18, 1, true, -PI / 2, PI);
      return at(g, 0, 0.36, 0.05, 0, 0, PI / 2).rotateY(0);
    },
  ],
  // ---------------------------------------------------------------- cafe
  bar: [
    'trimWood',
    () => {
      const p = [at(rbox(7.0, 1.12, 0.62, 0.02), 0, 0.56, 0), at(rbox(7.2, 0.14, 0.8, 0.03), 0, 0.07, 0.02)];
      for (let i = 0; i < 7; i++)
        p.push(at(rbox(0.82, 0.74, 0.06, 0.03), -3 + i, 0.6, 0.31), at(rbox(0.09, 1.0, 0.09, 0.02), -3.5 + i, 0.56, 0.33));
      p.push(at(rbox(0.09, 1.0, 0.09, 0.02), 3.5, 0.56, 0.33));
      return merge(p);
    },
  ],
  barTop: ['marble', () => at(rbox(7.4, 0.09, 0.92, 0.03), 0, 1.16, 0.02)],
  barRail: [
    'brass',
    () =>
      merge([
        at(cyl(0.035, 0.035, 7.1, 10), 0, 0.22, 0.56, 0, 0, PI / 2),
        ...[-3.3, -1.1, 1.1, 3.3].map((x) => at(cyl(0.02, 0.02, 0.24, 8), x, 0.22, 0.44, PI / 2)),
        at(
          lathe(
            [
              [0, 0],
              [0.16, 0, 1],
              [0.16, 0.05],
              [0.07, 0.1],
              [0.07, 0.34],
              [0.12, 0.4],
              [0.1, 0.55],
              [0, 0.6],
            ],
            18,
            3,
          ),
          2.6,
          1.2,
          -0.05,
        ),
        at(
          tube(
            [
              [2.6, 1.55, 0.05],
              [2.6, 1.62, 0.25],
              [2.6, 1.5, 0.3],
            ],
            0.02,
            6,
            10,
          ),
          0,
          0,
          0,
        ),
      ]),
  ],
  bottles: [
    'glassMix',
    () => {
      const r = rnd(7),
        p = [];
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 26; i++) {
          if (r() < 0.14) continue;
          const h = 0.3 + r() * 0.16,
            w = 0.045 + r() * 0.02,
            x = -2.5 + i * 0.2 + r() * 0.05;
          const g = at(
            lathe(
              [
                [0, 0],
                [w, 0, 1],
                [w, h * 0.6],
                [w * 0.4, h * 0.76],
                [w * 0.36, h, 1],
                [0, h],
              ],
              8,
              2,
            ),
            x,
            0.06 + row * 0.62,
            0,
          );
          const c = [
            [0.02, 0.09, 0.04],
            [0.12, 0.05, 0.01],
            [0.1, 0.015, 0.01],
            [0.16, 0.2, 0.2],
            [0.02, 0.03, 0.08],
          ][Math.floor(r() * 5)];
          const n = g.attributes.position.count,
            a = new Float32Array(n * 3);
          for (let k = 0; k < n; k++) a.set(c, k * 3);
          g.setAttribute('color', new THREE.BufferAttribute(a, 3));
          p.push(g);
        }
      return merge(p);
    },
  ],
  barShelf: [
    'trimWood',
    () =>
      merge([
        ...[0, 1, 2].map((i) => at(rbox(5.4, 0.06, 0.34, 0.015, 1), 0, 0.03 + i * 0.62, 0)),
        ...[-2.7, 2.7].map((x) => at(rbox(0.1, 2.2, 0.4, 0.02), x, 0.98, 0)),
        at(rbox(5.9, 0.2, 0.5, 0.05), 0, 2.15, 0),
      ]),
  ],
  coatStand: [
    'trimWood',
    () =>
      merge([
        lathe(
          [
            [0, 0.12],
            [0.05, 0.12],
            [0.035, 0.5],
            [0.05, 0.9],
            [0.035, 1.0],
            [0.032, 1.9],
            [0.06, 1.95],
            [0.03, 2.0],
            [0, 2.08],
          ],
          12,
          3,
        ),
        ...[0, 1, 2, 3].map((i) =>
          at(
            tube(
              [
                [0, 0.3, 0],
                [0.18, 0.2, 0],
                [0.32, 0.02, 0],
              ],
              0.025,
              6,
              8,
            ),
            0,
            0,
            0,
            0,
            (i * PI) / 2,
            0,
          ),
        ),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          at(
            tube(
              [
                [0, 1.75, 0],
                [0.16, 1.78, 0],
                [0.22, 1.9, 0],
              ],
              0.018,
              6,
              8,
            ),
            0,
            0,
            0,
            0,
            (i * PI) / 3,
            0,
          ),
        ),
      ]),
  ],
  hats: [
    'felt',
    () =>
      merge(
        [
          [0, 1.95, 0.24],
          [2.2, 1.92, 0.22],
          [4.1, 1.9, 0.23],
        ].map(([a, y, r]) =>
          at(
            lathe(
              [
                [0.001, 0.16],
                [0.08, 0.155],
                [0.1, 0.12],
                [0.105, 0.03, 1],
                [0.2, 0.02],
                [0.205, 0.0],
                [0.1, 0.0],
              ],
              18,
              3,
            ),
            cos(a) * r,
            y,
            sin(a) * r,
            0.2 * cos(a),
            0,
            -0.25,
          ),
        ),
      ),
  ],
  coat: ['felt', () => at(drape(0.55, 1.15, 3, 0.05, 24, 8), 0.24, 0.62, 0, 0, PI / 2, 0)],
  // ---------------------------------------------------------------- library
  shelfTall: [
    'trimWood',
    () => {
      const p = [
        at(rbox(2.98, 0.22, 0.66, 0.03), 0, 0.11, 0),
        at(rbox(3.1, 0.24, 0.78, 0.05), 0, 5.4, 0),
        at(box(2.8, 5.2, 0.05), 0, 2.7, -0.26),
      ];
      for (const x of [-1.42, 1.42]) p.push(at(rbox(0.13, 5.2, 0.6, 0.02), x, 2.7, 0));
      p.push(at(rbox(0.07, 5.2, 0.5, 0.015, 1), 0, 2.7, 0));
      for (let i = 0; i < 10; i++) p.push(at(rbox(2.8, 0.05, 0.5, 0.01, 1), 0, 0.24 + i * 0.52, 0));
      return merge(p);
    },
  ],
  ladder: [
    'trimWood',
    () => {
      const p = [-0.28, 0.28].map((x) => at(rbox(0.07, 5.2, 0.05, 0.015, 1), x, 2.6, 0));
      for (let i = 0; i < 13; i++) p.push(at(cyl(0.02, 0.02, 0.56, 8), 0, 0.3 + i * 0.38, 0, 0, 0, PI / 2));
      return at(merge(p), 0, 0, 0.9, -0.24);
    },
  ],
  globe: ['globe', () => at(ball(0.62, 36, 24), 0, 1.25, 0, 0, 0, 0.41)],
  globeStand: [
    'trimWood',
    () =>
      merge([
        ...[0, 1, 2, 3].map((i) => at(leg(1.12, 0.05), cos((i * PI) / 2 + 0.78) * 0.72, 0, sin((i * PI) / 2 + 0.78) * 0.72)),
        at(hoop(0.76, 0.045, 40), 0, 1.22, 0),
        at(hoop(0.4, 0.03, 24), 0, 0.28, 0),
      ]),
  ],
  globeRing: ['brass', () => at(new THREE.TorusGeometry(0.68, 0.022, 8, 48), 0, 1.25, 0, 0, 0.3, 0)],
  cardCase: [
    'trimWood',
    () => {
      const p = [at(rbox(2.4, 1.3, 0.62, 0.03), 0, 0.85, 0), at(rbox(2.5, 0.09, 0.7, 0.03), 0, 1.54, 0)];
      for (const x of [-1.05, 1.05]) for (const z of [-0.2, 0.2]) p.push(at(leg(0.24, 0.05), x, 0, z));
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++) p.push(at(rbox(0.35, 0.26, 0.04, 0.012, 1), -0.95 + i * 0.38, 0.38 + j * 0.31, 0.32));
      return merge(p);
    },
  ],
  cardKnobs: [
    'brass',
    () => {
      const p = [];
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          p.push(
            at(ball(0.026, 8, 6), -0.95 + i * 0.38, 0.35 + j * 0.31, 0.365),
            at(rbox(0.13, 0.06, 0.012, 0.005, 1), -0.95 + i * 0.38, 0.44 + j * 0.31, 0.345),
          );
      return merge(p);
    },
  ],
  lectern: [
    'trimWood',
    () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.32, 0, 1],
            [0.33, 0.05],
            [0.14, 0.1],
            [0.07, 0.2],
            [0.06, 0.8],
            [0.1, 0.95],
            [0, 0.98],
          ],
          16,
          3,
        ),
        at(rbox(0.86, 0.05, 0.6, 0.02), 0, 1.08, 0, 0.42),
        at(rbox(0.86, 0.07, 0.05, 0.02), 0, 0.98, 0.27, 0.42),
      ]),
  ],
  openBook: ['pages', () => at(spread(), 0, 1.11, 0, 0.42)],
  openBookT: ['pages', () => spread()], // the first belongs on a lectern: put it at the lectern's own foot (y 0, same ry). The second lies flat, foot at 0
  shelfTallBooks: [
    'book',
    () => {
      const r = rnd(23),
        cols = [0x6e1f1a, 0x1f3b2c, 0x24304e, 0x7a5a24, 0x3b2a1c, 0x57231d, 0x20403e, 0x8a7448, 0x4a1512, 0x2b2622],
        parts = [];
      const c = new THREE.Color();
      for (let row = 0; row < 10; row++)
        for (const s of [0, 1]) {
          let x = -1.33 + s * 1.38;
          const end = x + 1.26 - (r() < 0.3 ? r() * 0.5 : 0);
          let col = cols[Math.floor(r() * 10)],
            run = 0;
          while (x < end) {
            if (run-- <= 0) {
              col = cols[Math.floor(r() * 10)];
              run = r() < 0.35 ? 5 + r() * 6 : r() * 2.5;
            }
            const w = 0.04 + r() * 0.05,
              h = 0.26 + r() * 0.17,
              d = 0.26 + r() * 0.08,
              lean = r() < 0.05 ? 0.2 : 0;
            const g = at(box(w * 0.93, h, d), x + w / 2 + lean * 0.12, 0.29 + row * 0.52 + h / 2, 0.02, 0, 0, lean);
            c.set(col).multiplyScalar(0.75 + r() * 0.6);
            const n = g.attributes.position.count,
              a = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) c.toArray(a, i * 3);
            g.setAttribute('color', new THREE.BufferAttribute(a, 3));
            parts.push(g);
            x += w + (lean ? 0.09 : 0.001);
          }
        }
      return merge(parts);
    },
  ],
  // ---------------------------------------------------------------- the opera
  curtain: ['velvet', () => drape(11.6, 7.6, 15, 0.26, 220, 16, 0.0)],
  valance: [
    'velvet',
    () =>
      merge(
        [-2, -1, 0, 1, 2].map((i) => {
          const g = new THREE.PlaneGeometry(4.8, 1.8, 30, 10),
            q = g.attributes.position;
          for (let k = 0; k < q.count; k++) {
            const u = q.getX(k) / 2.4,
              v = 0.5 - q.getY(k) / 1.8;
            q.setY(k, 0.9 - v * (1.8 - 0.9 * u * u));
            q.setZ(k, 0.13 * sin(v * 16 - u * u * 6) * (0.3 + v) + 0.1);
          }
          g.computeVertexNormals();
          return at(g, i * 4.7, 0, 0);
        }),
      ),
  ],
  fringe: [
    'brassO',
    () => {
      const p = [],
        r = rnd(3);
      for (let i = 0; i < 160; i++)
        p.push(at(cyl(0.012, 0.02, 0.2, 5), -5.75 + i * 0.0723, 0.1 + r() * 0.02, 0.26 * sin((i / 160) * 15 * TAU) * 0.9));
      return merge(p);
    },
  ],
  footlight: [
    'brass',
    () =>
      merge([
        at(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 14, 1, true, PI * 0.5, PI), 0, 0.15, 0),
        at(rbox(0.42, 0.04, 0.3, 0.01, 1), 0, 0.02, 0),
      ]),
  ],
  prompt: [
    'trimWood',
    () =>
      merge([
        at(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 20, 1, false, 0, PI), 0, 0, 0, 0, 0, PI / 2, [1, 1, 0.8]),
        at(rbox(1.6, 0.08, 0.8, 0.02), 0, 0.02, 0),
      ]),
  ],
  stageThrone: [
    'gilt',
    () =>
      merge([
        at(rbox(1.0, 0.16, 0.9, 0.05), 0, 0.62, 0),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(leg(0.56, 0.07), a * 0.42, 0, b * 0.36)),
        at(
          extr(
            [
              [-0.5, 0],
              [0.5, 0],
              [0.56, 1.2],
              [0.36, 1.5],
              [0.2, 1.45],
              [0, 1.85],
              [-0.2, 1.45],
              [-0.36, 1.5],
              [-0.56, 1.2],
            ],
            0.1,
            0.03,
          ),
          0,
          0.66,
          -0.4,
          -0.08,
        ),
        ...[-1, 1].map((a) =>
          at(
            tube(
              [
                [a * 0.5, 0.7, 0.36],
                [a * 0.56, 1.05, 0.34],
                [a * 0.5, 1.1, -0.35],
              ],
              0.05,
              8,
              14,
            ),
            0,
            0,
            0,
          ),
        ),
        ...[-0.56, 0, 0.56].map((x) => at(ball(0.08), x, x ? 1.95 : 2.6, -0.52)),
      ]),
  ],
  cushion: [
    'velvet',
    () => merge([at(rbox(0.86, 0.14, 0.76, 0.06, 3), 0, 0.76, 0.02), at(rbox(0.7, 0.9, 0.1, 0.045, 3), 0, 1.35, -0.36, -0.08)]),
  ],
  chest: [
    'timber',
    () =>
      merge([
        at(rbox(1.5, 0.62, 0.86, 0.02), 0, 0.33, 0),
        at(new THREE.CylinderGeometry(0.43, 0.43, 1.5, 20, 1, false, 0, PI), 0, 0.64, 0, 0, 0, PI / 2, [0.7, 1, 1]),
      ]),
  ],
  chestIron: [
    'iron',
    () =>
      merge(
        [-0.55, 0.55]
          .flatMap((x) => [
            at(rbox(0.09, 0.64, 0.9, 0.01, 1), x, 0.33, 0),
            at(new THREE.CylinderGeometry(0.445, 0.445, 0.09, 20, 1, false, 0, PI), x, 0.64, 0, 0, 0, PI / 2, [0.7, 1, 1]),
          ])
          .concat([at(rbox(0.16, 0.2, 0.05, 0.015, 1), 0, 0.6, 0.44)]),
      ),
  ],
  musicStand: [
    'iron',
    () =>
      merge([
        at(cyl(0.02, 0.02, 1.1, 8), 0, 0.62, 0),
        ...[0, 1, 2].map((i) =>
          at(
            cyl(0.014, 0.014, 0.42, 6),
            cos((i * TAU) / 3) * 0.15,
            0.1,
            sin((i * TAU) / 3) * 0.15,
            sin((i * TAU) / 3) * -1.0,
            0,
            cos((i * TAU) / 3) * 1.0,
          ),
        ),
        at(rbox(0.56, 0.38, 0.02, 0.01, 1), 0, 1.28, 0.02, -0.42),
        at(rbox(0.56, 0.03, 0.07, 0.01, 1), 0, 1.11, 0.12),
      ]),
  ],
  falseColumn: [
    'painted',
    () =>
      merge([
        at(rbox(1.3, 0.3, 1.3, 0.03), 0, 0.15, 0),
        at(
          lathe(
            [
              [0.62, 0],
              [0.62, 0.12],
              [0.48, 0.2],
              [0.45, 0.3],
              [0.42, 3.4],
              [0.5, 3.5],
              [0.62, 3.75, 1],
              [0.62, 3.9],
            ],
            28,
            3,
          ),
          0,
          0.3,
          0,
        ),
        at(rbox(1.36, 0.2, 1.36, 0.03), 0, 4.3, 0),
      ]),
  ],
  flat: [
    'pine',
    () =>
      merge([
        ...[-1, 1].flatMap((s) => [
          at(rbox(0.11, 5.3, 0.07, 0.01, 1), s * 1.56, 2.6, -0.035),
          at(rbox(3.2, 0.11, 0.07, 0.01, 1), 0, 2.6 + s * 2.58, -0.035),
        ]),
        at(rbox(3.1, 0.1, 0.05, 0.01, 1), 0, 2.6, -0.05),
        at(rbox(0.1, 4.1, 0.045, 0.01, 1), 0, 2.6, -0.075, 0, 0, 0.62),
        at(rbox(0.09, 3.3, 0.07, 0.01, 1), 1.4, 1.35, -0.92, 0.55),
        at(rbox(0.5, 0.16, 0.5, 0.05), 1.4, 0.08, -1.7),
      ]),
  ],
  sandbag: [
    'ropeM',
    () => {
      const bag = lathe(
          [
            [0, 0],
            [0.34, 0.02],
            [0.44, 0.16],
            [0.43, 0.45],
            [0.35, 0.7],
            [0.17, 0.9],
            [0.115, 0.98],
            [0.21, 1.12],
            [0.24, 1.2],
            [0, 1.04],
          ],
          52,
          3,
        ),
        p = bag.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i),
          a = Math.atan2(z, x),
          up = Math.min(1, Math.max(0, (y - 0.45) / 0.45)),
          top = y > 1.0 ? 1 : 0,
          k =
            1 +
            0.035 * sin(a * 3 + 1) +
            0.02 * sin(a * 7 - y * 9) +
            up * 0.11 * sin(a * 11 + sin(y * 7) * 0.6) +
            top * 0.22 * sin(a * 6 + 1);
        p.setXYZ(i, x * k, y + top * 0.05 * sin(a * 5) - 0.03 * sin(a * 4 + 2) * (y < 0.2 ? 1 : 0), z * k);
      }
      bag.computeVertexNormals();
      return at(
        merge([bag, at(hoop(0.128, 0.028, 18), 0, 0.965, 0), at(hoop(0.128, 0.024, 18), 0, 0.925, 0, 0.12)]),
        0.34,
        0.205,
        0,
        0,
        0.3,
        PI / 2,
        [0.46, 0.66, 0.7],
      );
    },
  ], // lying on its side, tied. (It was a ball of the darkest felt: a black hole in the floor)
  // ---------------------------------------------------------------- the turner's workshop
  latheBed: [
    'timber',
    () =>
      merge([
        ...[-1.5, 1.5].map((x) =>
          at(
            extr(
              [
                [-0.45, 0],
                [0.45, 0],
                [0.22, 0.92],
                [-0.22, 0.92],
              ],
              0.2,
              0.02,
            ),
            x,
            0,
            0,
            0,
            PI / 2,
            0,
          ),
        ),
        ...[-0.13, 0.13].map((z) => at(rbox(3.7, 0.2, 0.15, 0.02), 0, 0.98, z)),
        at(rbox(0.36, 0.62, 0.46, 0.04), -1.35, 1.36, 0),
        at(rbox(0.3, 0.58, 0.4, 0.04), 1.05, 1.34, 0),
        at(rbox(1.5, 0.05, 0.12, 0.015), -0.1, 1.26, 0.34),
        at(rbox(0.12, 0.3, 0.12, 0.02), -0.1, 1.12, 0.34),
        at(rbox(2.4, 0.08, 0.24, 0.02), 0, 0.16, 0.5, 0.12),
      ]),
  ],
  latheWheel: [
    'timber',
    () => {
      const p = [new THREE.TorusGeometry(0.72, 0.075, 8, 40), new THREE.CylinderGeometry(0.12, 0.12, 0.2, 16).rotateX(PI / 2)];
      for (let i = 0; i < 6; i++) p.push(at(rbox(0.07, 0.7, 0.06, 0.015, 1), 0, 0.36, 0).rotateZ((i * PI) / 3));
      return merge(p);
    },
  ],
  latheWork: [
    'pine',
    () =>
      at(
        lathe(
          [
            [0, 0],
            [0.06, 0],
            [0.06, 0.12, 1],
            [0.31, 0.12, 1],
            [0.31, 0.3],
            [0.26, 0.38],
            [0.2, 0.42],
            [0.12, 0.62],
            [0.1, 0.9, 1],
            [0.19, 0.95],
            [0.12, 1.02, 1],
            [0.24, 1.2],
            [0.24, 1.42],
            [0.1, 1.56, 1],
            [0.1, 1.9],
            [0, 1.9],
          ],
          32,
          4,
        ),
        0,
        0,
        0,
      ),
  ],
  workbench: [
    'timber',
    () =>
      merge([
        at(rbox(3.4, 0.16, 1.0, 0.02), 0, 0.92, 0),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(rbox(0.17, 0.86, 0.17, 0.02), a * 1.45, 0.43, b * 0.34)),
        at(rbox(3.0, 0.07, 0.8, 0.02), 0, 0.26, 0),
        at(rbox(0.5, 0.3, 0.2, 0.03), 1.2, 0.86, 0.56),
        at(cyl(0.035, 0.035, 0.5, 10), 1.2, 0.84, 0.76, PI / 2),
        at(cyl(0.02, 0.02, 0.44, 8), 1.2, 0.84, 0.96, 0, 0, PI / 2),
      ]),
  ],
  toolWall: [
    'iron',
    () => {
      const p = [],
        r = rnd(9);
      for (let i = 0; i < 16; i++) {
        const x = -1.5 + i * 0.2,
          h = 0.3 + r() * 0.3,
          k = i % 4;
        if (k === 0) p.push(at(rbox(0.05, h, 0.02, 0.008, 1), x, 1.9 - h / 2, 0.05));
        else if (k === 1) p.push(at(rbox(0.12, 0.5, 0.012, 0.004, 1), x, 1.7, 0.05), at(rbox(0.12, 0.06, 0.03, 0.01, 1), x, 1.98, 0.05));
        else if (k === 2) p.push(at(rbox(0.04, 0.42, 0.03, 0.01, 1), x, 1.72, 0.05), at(rbox(0.2, 0.09, 0.08, 0.015, 1), x, 1.96, 0.06));
        else p.push(at(hoop(0.12, 0.018, 18), x, 1.8, 0.05, PI / 2));
      }
      return merge(p);
    },
  ],
  toolBoard: ['timber', () => merge([at(rbox(3.5, 1.3, 0.05, 0.01, 1), 0, 1.75, 0), at(rbox(3.6, 0.07, 0.2, 0.015), 0, 1.06, 0.08)])],
  rack: [
    'trimWood',
    () => {
      const p = [-1.45, 1.45].map((x) => at(rbox(0.09, 2.5, 0.5, 0.015), x, 1.25, 0));
      for (let i = 0; i < 4; i++) p.push(at(rbox(2.9, 0.06, 0.5, 0.012), 0, 0.12 + i * 0.68, 0));
      p.push(at(box(2.8, 2.4, 0.03), 0, 1.25, -0.24));
      return merge(p);
    },
  ],
  logPile: [
    'timber',
    () => {
      const p = [];
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < 5 - r; i++)
          p.push(at(cyl(0.2, 0.19, 2.3 + sin(i * 3 + r) * 0.12, 14), 0, 0.2 + r * 0.345, -0.8 + i * 0.4 + r * 0.2, 0, i * 0.7 + r, PI / 2));
      return merge(p);
    },
  ],
  stove: [
    'iron',
    () =>
      merge([
        at(
          lathe(
            [
              [0, 0.3],
              [0.42, 0.3, 1],
              [0.46, 0.36],
              [0.46, 1.1],
              [0.5, 1.14, 1],
              [0.5, 1.22],
              [0.3, 1.32],
              [0.14, 1.36, 1],
              [0.14, 5.2],
              [0, 5.2],
            ],
            24,
            3,
          ),
          0,
          0,
          0,
        ),
        ...[0, 1, 2].map((i) => at(leg(0.34, 0.06), cos(i * 2.1) * 0.3, 0, sin(i * 2.1) * 0.3)),
        at(rbox(0.42, 0.34, 0.06, 0.02), 0, 0.66, 0.45),
        at(rbox(0.5, 0.05, 0.3, 0.02), 0, 0.4, 0.56),
      ]),
  ],
  gluePot: [
    'brass',
    () =>
      lathe(
        [
          [0, 0],
          [0.13, 0, 1],
          [0.16, 0.05],
          [0.15, 0.2, 1],
          [0.17, 0.21],
          [0.13, 0.21],
          [0.12, 0.1],
          [0, 0.09],
        ],
        18,
        3,
      ),
  ],
  easel: [
    'timber',
    () =>
      merge([
        at(rbox(0.09, 2.9, 0.07, 0.015), -0.55, 1.4, 0.1, -0.1, 0, 0.12),
        at(rbox(0.09, 2.9, 0.07, 0.015), 0.55, 1.4, 0.1, -0.1, 0, -0.12),
        at(rbox(0.08, 2.7, 0.07, 0.015), 0, 1.3, -0.5, 0.24),
        at(rbox(1.5, 0.09, 0.2, 0.02), 0, 0.9, 0.2),
      ]),
  ],
};

// ================================================================== materials for them
// the grain runs along x on what lies and along y on what stands
const GRAIN = /* glsl */ `vec3 gA = abs( N0 ), gT = vec3( 1.0, 0.0, 0.0 ), gB = vec3( 0.0, 0.0, 1.0 ); vec2 guv = P.xz; if ( gA.y < 0.6 ) { gT = vec3( 0.0, 1.0, 0.0 ); if ( gA.z > gA.x ) { guv = P.yx; gB = vec3( 1.0, 0.0, 0.0 ); } else guv = P.yz; } guv *= vec2( 0.42, 1.0 ) * uS; Surf s = surfTap( tA, tB, guv, dFdx( guv ), dFdy( guv ) ); s.n = normalize( N0 + ( gT * s.n.x + gB * s.n.y ) * uBump );`;
export function partMats(S, G) {
  const tone = /* glsl */ `{ float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); sCol = mix( uWA, uWB, smoothstep( 0.006, 0.10, l ) ) * uTint; sRough = clamp( s.rough * 0.85 + uWR, 0.1, 1.0 ); }`;
  const trimO = {
    name: 'trimWood',
    set: 'oak',
    scale: 1.5,
    bump: 0.55,
    custom: GRAIN,
    uniforms: {
      uWA: { value: new THREE.Color(0.022, 0.011, 0.007) },
      uWB: { value: new THREE.Color(0.125, 0.062, 0.032) },
      uWR: { value: 0 },
    },
    body: tone,
  };
  // walls of rooms people live in: wood below, paper or paint above, bricks where it has come off
  const wallO = {
    name: 'interior',
    set: 'plaster',
    scale: 3.4,
    bump: 0.7,
    sets: { b: 'blocks', k: 'oak', w: 'wear' },
    uniforms: {
      uWall: { value: new THREE.Vector4(1.5, 1, 0, 0) },
      uWC: { value: new THREE.Color(0.2, 0.05, 0.04) },
      uWD: { value: new THREE.Color(0.3, 0.09, 0.06) },
      uWA: { value: new THREE.Color(0.022, 0.011, 0.007) },
      uWB: { value: new THREE.Color(0.125, 0.062, 0.032) },
      uWAt: { value: new THREE.Vector2(0, 0) },
      uCore: { value: new THREE.Color(0.42, 0.36, 0.32) },
    },
    pars: /* glsl */ `float damask( vec2 p ) { p.x += 0.5 * mod( floor( p.y ), 2.0 ); vec2 f = fract( p ) - 0.5; float r = length( f * vec2( 1.5, 1.0 ) ), a = atan( f.x, f.y ); float px = fwidth( r ) + 1e-4; float l = smoothstep( px, - px, r - ( 0.28 + 0.10 * cos( a * 4.0 ) + 0.045 * cos( a * 8.0 + 3.14 ) ) ), i = smoothstep( px, - px, r - ( 0.15 + 0.06 * cos( a * 4.0 + 3.14 ) ) ), d = smoothstep( px, - px, r - 0.05 ); vec2 g = fract( p + 0.5 ) - 0.5; float o = smoothstep( px, - px, length( g ) - 0.07 ); return clamp( l - i + d + o, 0.0, 1.0 ); }`,
    body: /* glsl */ `{ float y = vWPos.y; bool fz = abs( N0.z ) > abs( N0.x ); float u = fz ? P.x : P.z; vec3 T = fz ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 ); bool face = abs( N0.y ) < 0.5; vec3 base = s.col / vec3( 0.72, 0.68, 0.58 ); vec3 wc = uWC; float gild = 0.0; vec3 gN = vec3( 0.0 );
        if ( face && uWall.y > 0.5 && uWall.y < 1.5 ) { float d = damask( vec2( u, y ) / vec2( 0.95, 1.25 ) ); wc = mix( uWC, uWD, d ); sRough = mix( 0.85, 0.5, d );
          // gilded frames on the silk (uWall.w < 0: up to that height)
          if ( uWall.w < 0.0 ) { float W = 2.4, cx = ( fract( ( u - ( fz ? uWAt.x : uWAt.y ) ) / W + 0.5 ) - 0.5 ) * W, cy = y - ( uWall.x - uWall.w ) * 0.5; vec2 q = vec2( abs( cx ) - 0.98, abs( cy ) - ( - uWall.w - uWall.x ) * 0.5 + 0.34 ); float m = max( q.x, q.y ), px = fwidth( m ); gild = max( smoothstep( 0.055 + px, 0.055, abs( m ) ), 0.8 * smoothstep( 0.012 + px, 0.012, abs( m + 0.17 ) ) ); gN = ( q.x > q.y ? T * sign( cx ) : vec3( 0.0, sign( cy ), 0.0 ) ) * clamp( m / 0.055, - 1.0, 1.0 ); } } else if ( face && uWall.y > 1.5 && uWall.y < 2.5 ) { float q = abs( fract( u / 0.42 ) - 0.5 ); wc = mix( uWC, uWD, smoothstep( 0.25 - fwidth( u ), 0.25 + fwidth( u ), q ) ); }
        else if ( face && uWall.y > 2.5 ) { vec2 t = vec2( u, y ) / 0.3; t.x += 0.5 * mod( floor( t.y ), 2.0 ); vec2 f = abs( fract( t ) - 0.5 ); float g = smoothstep( 0.46, 0.48, max( f.x, f.y ) ); if ( y < uWall.w ) { wc = mix( uWD * ( 0.9 + 0.2 * hash12( floor( t ) ) ), vec3( 0.12, 0.11, 0.09 ), g ); base = vec3( 1.0 ); sRough = mix( 0.12, 0.9, g ); sN = N0; } }
        sCol = base * wc; if ( gild > 0.0 ) { sCol = mix( sCol, vec3( 0.80, 0.50, 0.17 ), gild ); sRough = mix( sRough, 0.34, gild ); sN = normalize( mix( sN, N0 + gN * 0.9, gild ) ); }
        // the face behind which one can not look: outside, and what is broken. The sides of the windows are painted like their frames
        vec2 op = vWPos.xz - uWAt, oa = abs( op ); float outer = step( 0.5, oa.y > oa.x ? N0.z * sign( op.y ) : N0.x * sign( op.x ) ); if ( N0.y > 0.5 && y > 0.3 ) outer = 1.0; if ( outer < 0.5 && face && max( oa.x, oa.y ) > 13.03 ) { sCol = mix( uWA, uWB, 0.72 + 0.2 * s.h ); sRough = 0.6; }
        Surf bk = surfTri( tA_b, tB_b, P / 2.6, N0, 1.0 ); vec4 wr = surfA( tA_w, ( fz ? P.xy : P.zy ) / 9.0, dFdx( fz ? P.xy : P.zy ) / 9.0, dFdy( fz ? P.xy : P.zy ) / 9.0 ); float th = 1.0 - uWall.z * 0.62 - ( uWall.z > 0.0 ? 0.13 * sin( u * 0.83 + uWAt.x * 0.11 + 1.3 * sin( y * 0.55 + u * 0.31 ) ) * ( 1.0 - 0.45 * sin( u * 0.37 + y * 0.7 + uWAt.y * 0.07 ) ) + 0.12 * smoothstep( 4.4, 7.4, y ) - 0.05 : 0.0 ) /* it does not come off evenly like a camouflage net: in some places and at the broken top much, in others not at all */, fv = s.ext * 0.72 + wr.b * 0.36; float fall = max( outer, smoothstep( th, th + 0.025, fv ) ), rim = smoothstep( th - 0.05, th, fv ) * ( 1.0 - fall ); if ( uWall.z > 0.0 || outer > 0.5 ) { sCol = mix( sCol * ( 1.0 - 0.45 * uWall.z * wr.b ), vec3( 0.55, 0.50, 0.42 ), rim * 0.7 ); sCol = mix( sCol, bk.col * mix( vec3( 0.80, 0.52, 0.42 ), uCore, outer ), fall ); sN = normalize( mix( sN, bk.n, fall ) ); sRough = mix( sRough, 0.9, fall ); gild *= 1.0 - fall; } sMetal = gild;
        if ( face && y < uWall.x && outer < 0.5 ) { float W = 1.25; float cx = ( fract( u / W ) - 0.5 ) * W, cy = y - uWall.x * 0.5; vec2 d = vec2( W * 0.5 - 0.15 - abs( cx ), uWall.x * 0.5 - 0.17 - abs( cy ) ); float m = min( d.x, d.y ); vec2 dir = d.x < d.y ? vec2( - sign( cx ), 0.0 ) : vec2( 0.0, - sign( cy ) ); float sl = smoothstep( 0.0, 0.012, m ) * smoothstep( 0.05, 0.038, m ) * 0.85 - smoothstep( 0.085, 0.10, m ) * smoothstep( 0.22, 0.12, m ) * 0.35; vec2 wuv = vec2( m > 0.05 || d.y < d.x ? y : u, m > 0.05 || d.y < d.x ? u : y ) / 1.9 + hash12( vec2( floor( u / W ), 3.0 ) ) * 4.0; Surf k = surfTap( tA_k, tB_k, wuv, dFdx( vec2( y, u ) ) / 1.9, dFdy( vec2( y, u ) ) / 1.9 );
          sCol = mix( uWA, uWB, smoothstep( 0.006, 0.10, dot( k.col, vec3( 0.3, 0.6, 0.1 ) ) ) ) * ( 1.0 - 0.45 * uWall.z * wr.b ); sRough = k.rough * 0.85 + 0.25 * uWall.z * wr.b; sN = normalize( N0 + T * dir.x * sl + vec3( 0.0, dir.y * sl, 0.0 ) ); sAO = 1.0 - 0.5 * smoothstep( 0.03, 0.0, abs( m - 0.02 ) ); }
        sAO *= mix( 1.0, 0.6, exp( - max( y, 0.0 ) * 1.4 ) ); }`,
  };
  // what has fallen goes to dust, from its far edge inwards (P.y: how high it was when the wall still stood). uGone 0..1, set by unfold.js; the normals of the slabs are 1.3 (or 2.6) long: so the surface knows them from what stays
  const GONE = { uGone: { value: 0 } },
    DUSTY = /* glsl */ ` float nl = length( vON ); if ( uGone > 0.0 && ( nl > 2.3 || ( nl > 1.1 && nl < 1.5 ) ) ) { float w = P.x + P.z, q = P.y + 0.8 * sin( w * 0.7 + 1.3 ) + 0.5 * sin( w * 1.9 ) + 0.25 * sin( w * 4.7 ) + 0.9 * ( s.h - 0.5 ) - mix( 13.0, - 1.5, uGone ); if ( q > 0.0 ) discard; float e = smoothstep( - 0.55, 0.0, q ); sCol = mix( sCol, vec3( 0.62, 0.55, 0.44 ), smoothstep( - 3.0, - 0.5, q ) * 0.8 ); sEmi += vec3( 1.0, 0.66, 0.30 ) * e * e * 2.2; }`;
  return {
    trimWood: S(trimO),
    interior: S(wallO),
    // the same two for walls that fall: the pattern turns with them
    trimWoodF: S({ ...trimO, name: 'trimWoodF', space: 'object', uniforms: { ...trimO.uniforms, ...GONE }, body: trimO.body + DUSTY }),
    interiorF: S({
      ...wallO,
      name: 'interiorF',
      space: 'object',
      uniforms: { ...wallO.uniforms, ...GONE },
      body:
        wallO.body
          .replaceAll('vWPos', 'P')
          .replace(
            'if ( N0.y > 0.5 && y > 0.3 ) outer = 1.0;',
            'if ( abs( N0.y ) > 0.5 && y > 0.3 ) outer = 1.0; outer = max( outer, step( 1.5, length( vON ) ) );',
          ) +
        ` if ( length( vON ) > 1.5 && N0.y > 0.5 ) sCol = mix( sCol, vec3( 0.50, 0.46, 0.40 ), 0.25 + 0.5 * smoothstep( 0.25, 0.75, s.h ) );` +
        DUSTY,
    }),
    leather: S({
      name: 'leather',
      set: 'carved',
      scale: 0.8,
      bump: 0.5,
      body: /* glsl */ `{ sCol = mix( vec3( 0.045, 0.012, 0.008 ), vec3( 0.14, 0.042, 0.022 ), s.h ) * uTint; sRough = 0.32 + 0.25 * ( 1.0 - s.h ); }`,
    }),
    // eight by eight on a small wooden board, seen from above
    boardTop: S({
      name: 'boardTop',
      set: 'walnut',
      scale: 0.9,
      bump: 0.2,
      space: 'object',
      body: /* glsl */ `{ vec2 q = P.xz / 0.076; float in8 = step( max( abs( q.x ), abs( q.y ) ), 4.0 ) * step( 0.5, N0.y ); float c = mod( floor( q.x ) + floor( q.y ), 2.0 ); float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); vec3 lt = mix( vec3( 0.42, 0.27, 0.125 ), vec3( 0.66, 0.47, 0.25 ), smoothstep( 0.01, 0.11, l ) ), dk = mix( vec3( 0.03, 0.013, 0.008 ), vec3( 0.12, 0.055, 0.028 ), smoothstep( 0.01, 0.11, l ) ); sCol = mix( dk * 0.8, mix( lt, dk, c ), in8 ); sRough = 0.28; }`,
    }),
    mini: S({
      name: 'mini',
      set: 'walnut',
      scale: 0.5,
      bump: 0.1,
      space: 'object',
      body: /* glsl */ `{ sCol = vec3( 0.85 + 0.3 * s.h ); sRough = 0.3; }`,
    }),
    felt: S({ name: 'felt', set: 'cloth', scale: 0.7, bump: 0.7, tint: 0x3a322c, side: THREE.DoubleSide }),
    velvet: S({
      name: 'velvet',
      set: 'cloth',
      scale: 0.9,
      bump: 0.35,
      side: THREE.DoubleSide,
      uniforms: { uVel: { value: new THREE.Color(0.3, 0.018, 0.02) } },
      body: /* glsl */ `{ vec3 V = normalize( cameraPosition - vWPos ); float r = 1.0 - abs( dot( V, N0 ) ); sCol = uVel * ( 0.35 + 0.5 * s.h + 1.6 * r * r ); sRough = 0.75; }`,
    }),
    gilt: S({ name: 'gilt', set: 'brass', scale: 1.1, metalness: 1, bump: 0.8, tint: 0xffd9a0 }),
    painted: S({
      name: 'painted',
      set: 'plaster',
      scale: 2.2,
      bump: 0.4,
      sets: { k: 'walnut', w: 'wear' },
      uniforms: { uPC: { value: new THREE.Color(0.55, 0.5, 0.4) } },
      body: /* glsl */ `{ vec4 w = surfA( tA_w, P.xy / 5.0 + P.z * 0.2, dFdx( P.xy ) / 5.0, dFdy( P.xy ) / 5.0 ); float v = fract( ( P.x + P.y * 0.35 + s.ext * 0.8 ) * 0.9 ); float vein = smoothstep( 0.04, 0.0, abs( v - 0.5 ) ) * 0.5; sCol = mix( uPC * ( 0.8 + 0.3 * s.h ), uPC * vec3( 0.55, 0.6, 0.62 ), vein ); float off = smoothstep( 0.80, 0.83, w.b * 0.6 + s.ext * 0.4 + 0.25 * exp( - P.y * 1.6 ) ); sCol = mix( sCol, vec3( 0.26, 0.17, 0.09 ), off ); sRough = 0.8; }`,
    }),
    pine: S({
      name: 'pine',
      set: 'oak',
      scale: 1.3,
      bump: 0.3,
      custom: GRAIN,
      body: /* glsl */ `{ float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); sCol = mix( vec3( 0.42, 0.265, 0.125 ), vec3( 0.68, 0.49, 0.27 ), smoothstep( 0.008, 0.11, l ) ); sRough = 0.55; }`,
    }),
    shade: new THREE.MeshStandardMaterial({
      name: 'shade',
      color: 0xd8b98a,
      emissive: 0xffa04a,
      emissiveIntensity: 1.6,
      roughness: 0.8,
      side: THREE.DoubleSide,
    }),
    shadeGreen: new THREE.MeshStandardMaterial({
      name: 'shadeGreen',
      color: 0x0c4a2c,
      emissive: 0x1d9a55,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      side: THREE.DoubleSide,
    }),
    glassMix: new THREE.MeshStandardMaterial({ name: 'glassMix', color: 0xffffff, vertexColors: true, roughness: 0.06 }),
    pages: S({
      name: 'pages',
      set: 'cloth',
      scale: 0.5,
      bump: 0.1,
      side: THREE.DoubleSide,
      body: /* glsl */ `{ sCol = vec3( 0.66, 0.60, 0.46 ) * ( 0.92 + 0.1 * s.h ); sRough = 0.9; }`,
    }),
    globe: S({
      name: 'globe',
      set: 'wear',
      scale: 2.4,
      bump: 0.1,
      space: 'object',
      body: /* glsl */ `{ vec3 d = normalize( P ); float n = s.col.b + 0.35 * s.rough; float land = smoothstep( 0.62, 0.66, n ); float la = asin( clamp( d.y, -1.0, 1.0 ) ) / 0.2618, lo = atan( d.x, d.z ) / 0.2618; float g = min( abs( fract( la ) - 0.5 ), abs( fract( lo ) - 0.5 ) * 2.0 ); g = smoothstep( 0.47, 0.49, 0.5 - min( abs( fract( la + 0.5 ) - 0.5 ), abs( fract( lo + 0.5 ) - 0.5 ) ) ); sCol = mix( vec3( 0.10, 0.18, 0.17 ), mix( vec3( 0.42, 0.29, 0.13 ), vec3( 0.55, 0.42, 0.20 ), s.h ), land ); sCol = mix( sCol, vec3( 0.12, 0.08, 0.04 ), max( smoothstep( 0.02, 0.0, abs( n - 0.64 ) ) * 0.7, g * 0.4 ) ); sRough = 0.22; sN = N0; }`,
    }),
  };
}
