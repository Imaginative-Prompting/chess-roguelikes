// Small things that lie around. Origin = middle of the thing. half: half size (box), up: which sides it can come to rest on
// (0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z), m: how heavy, snd: what it sounds like, brk: what it breaks into when it's hit really hard.
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe, slab, rough } from './geo.js';

const PI = Math.PI;
const mid = (g, h) => at(g, 0, -h / 2, 0);
// ---- a small chess set: turned on a lathe; the knight is sawn from a board
const base = (r) => [
  [0, 0],
  [r, 0, 1],
  [r, 0.03],
  [r * 0.96, 0.05],
  [r * 0.74, 0.09],
  [r * 0.56, 0.12, 1],
];
const PIECE = {
  p: () =>
    lathe(
      [
        ...base(0.115),
        [0.05, 0.18],
        [0.042, 0.24, 1],
        [0.072, 0.25],
        [0.06, 0.27, 1],
        [0.045, 0.275],
        [0.075, 0.315],
        [0.07, 0.37],
        [0.03, 0.395],
        [0, 0.398],
      ],
      18,
      3,
    ),
  b: () =>
    lathe(
      [
        ...base(0.125),
        [0.052, 0.22],
        [0.04, 0.33, 1],
        [0.078, 0.34],
        [0.062, 0.365, 1],
        [0.045, 0.37],
        [0.066, 0.42],
        [0.052, 0.48],
        [0.018, 0.525, 1],
        [0.024, 0.54],
        [0, 0.56],
      ],
      18,
      3,
    ),
  r: () =>
    merge([
      lathe(
        [...base(0.13), [0.066, 0.2], [0.064, 0.29, 1], [0.095, 0.31], [0.098, 0.4, 1], [0.066, 0.4, 1], [0.064, 0.36], [0, 0.36]],
        18,
        3,
      ),
    ]),
  q: () =>
    lathe(
      [
        ...base(0.14),
        [0.056, 0.26],
        [0.042, 0.42, 1],
        [0.09, 0.43],
        [0.07, 0.455, 1],
        [0.05, 0.47],
        [0.088, 0.565, 1],
        [0.05, 0.56],
        [0.03, 0.6],
        [0, 0.615],
      ],
      20,
      3,
    ),
  k: () =>
    merge([
      lathe(
        [
          ...base(0.145),
          [0.06, 0.28],
          [0.046, 0.46, 1],
          [0.094, 0.47],
          [0.074, 0.495, 1],
          [0.054, 0.51],
          [0.086, 0.6, 1],
          [0.05, 0.62],
          [0, 0.63],
        ],
        20,
        3,
      ),
      at(box(0.026, 0.11, 0.026), 0, 0.685, 0),
      at(box(0.075, 0.026, 0.026), 0, 0.695, 0),
    ]),
  n: () => {
    const s = new THREE.Shape();
    const P = [
      [-0.07, 0],
      [0.07, 0],
      [0.075, 0.05],
      [0.055, 0.12],
      [0.06, 0.2],
      [0.085, 0.27],
      [0.075, 0.33],
      [0.03, 0.385],
      [0.012, 0.42],
      [-0.012, 0.385],
      [-0.055, 0.345],
      [-0.105, 0.285],
      [-0.118, 0.245],
      [-0.095, 0.222],
      [-0.055, 0.238],
      [-0.02, 0.232],
      [-0.05, 0.17],
      [-0.062, 0.1],
    ];
    P.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 4,
    });
    g.translate(0, 0.1, -0.0275);
    return merge([lathe([...base(0.125), [0, 0.12]], 18, 3), g]);
  },
};
// the same pieces, a hand high, for the boards on the tables
const MINI = { p: [0.075, 0.1], n: [0.085, 0.13], b: [0.08, 0.14], r: [0.08, 0.11], q: [0.085, 0.16], k: [0.09, 0.18] };
const miniGeo = (k) => {
  const [w, h] = MINI[k],
    r = w * 0.38,
    g = [
      lathe(
        [
          [0, 0],
          [r, 0, 1],
          [r * 0.95, h * 0.12],
          [r * 0.45, h * 0.3],
          [r * 0.36, h * 0.62],
          ...(k === 'p'
            ? [
                [r * 0.62, h * 0.72],
                [r * 0.6, h * 0.9],
                [0, h],
              ]
            : k === 'r'
              ? [
                  [r * 0.75, h * 0.72, 1],
                  [r * 0.75, h, 1],
                  [0, h],
                ]
              : k === 'b'
                ? [
                    [r * 0.6, h * 0.72],
                    [r * 0.4, h * 0.9],
                    [0, h],
                  ]
                : k === 'q'
                  ? [
                      [r * 0.8, h * 0.88, 1],
                      [0, h * 0.95],
                    ]
                  : [
                      [r * 0.7, h * 0.82, 1],
                      [0, h * 0.86],
                    ]),
        ],
        9,
        1,
      ),
    ];
  if (k === 'k') g.push(at(box(0.008, 0.03, 0.008), 0, h * 0.94, 0), at(box(0.024, 0.008, 0.008), 0, h * 0.95, 0));
  if (k === 'n')
    g[0] = merge([
      lathe(
        [
          [0, 0],
          [r, 0, 1],
          [r * 0.95, h * 0.12],
          [r * 0.5, h * 0.3],
          [0, h * 0.32],
        ],
        9,
        1,
      ),
      at(box(r * 0.8, h * 0.6, r * 1.1), 0, h * 0.55, 0, 0.12),
      at(box(r * 0.7, h * 0.3, r * 1.5), 0, h * 0.78, r * 0.7, 0.45),
    ]);
  return mid(merge(g), h);
};
const HP = { p: 0.4, b: 0.56, r: 0.4, q: 0.615, k: 0.74, n: 0.53 };
const gear = (r, t, n, hub = 0.28) => {
  const s = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2,
      w = PI / n;
    for (const [d, k] of [
      [-0.9, 0.86],
      [-0.45, 1],
      [0.45, 1],
      [0.9, 0.86],
    ]) {
      const b = a + w * d;
      s[i === 0 && d === -0.9 ? 'moveTo' : 'lineTo'](Math.cos(b) * r * k, Math.sin(b) * r * k);
    }
  }
  s.closePath();
  const spokes = r > 0.3 ? 5 : 0;
  for (let i = 0; i < spokes; i++) {
    const h = new THREE.Path(),
      a0 = ((i + 0.14) / spokes) * PI * 2,
      a1 = ((i + 0.86) / spokes) * PI * 2;
    h.absarc(0, 0, r * 0.7, a0, a1, false);
    h.absarc(0, 0, r * hub, a1 - 0.1, a0 + 0.1, true);
    h.closePath();
    s.holes.push(h);
  }
  const c = new THREE.Path();
  c.absarc(0, 0, r * 0.1, 0, PI * 2, true);
  s.holes.push(c);
  const g = slab(s, t, Math.min(0.02, t * 0.2), 1, 10);
  return at(g, 0, -t / 2, 0);
};
export { gear };

const ALL = [0, 1, 2, 3, 4, 5],
  LIE = [0, 1, 4, 5],
  FLAT = [2, 3];
export const BITS = {
  ...Object.fromEntries(
    'pbrqkn'.split('').flatMap((k) =>
      ['w', 'b'].map((s) => [
        k + s,
        {
          geo: () => mid(PIECE[k](), HP[k]),
          of: k,
          mat: s === 'w' ? 'boxwood' : 'ebony',
          half: [0.12, HP[k] / 2, 0.12],
          up: LIE,
          stand: true,
          m: 0.6,
          snd: 'wood',
        },
      ]),
    ),
  ),
  ...Object.fromEntries(
    'pbrqkn'.split('').map((k) => [
      'm' + k,
      {
        geo: () => miniGeo(k),
        mat: 'mini',
        half: [MINI[k][0] * 0.38, MINI[k][1] / 2, MINI[k][0] * 0.38],
        up: LIE,
        stand: true,
        m: 0.25,
        snd: 'wood',
        tiny: true,
      },
    ]),
  ),
  book: {
    geo: () => {
      const g = merge([at(rbox(0.44, 0.1, 0.32, 0.012, 1), 0, 0, 0)]);
      return g;
    },
    mat: 'bookLoose',
    half: [0.22, 0.05, 0.16],
    up: FLAT,
    m: 0.9,
    snd: 'book',
  },
  paper: {
    geo: () => {
      const g = new THREE.PlaneGeometry(0.34, 0.46, 3, 4);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.018 * Math.sin(p.getX(i) * 9 + 1) * Math.cos(p.getY(i) * 6));
      g.rotateX(-PI / 2);
      g.computeVertexNormals();
      return g;
    },
    mat: 'sheet',
    half: [0.17, 0.02, 0.23],
    up: FLAT,
    m: 0.12,
    light: true,
    snd: 'paper',
  },
  cup: {
    geo: () =>
      mid(
        merge([
          lathe(
            [
              [0, 0],
              [0.055, 0, 1],
              [0.062, 0.02],
              [0.095, 0.09],
              [0.105, 0.16, 1],
              [0.095, 0.16],
              [0.085, 0.09],
              [0, 0.03],
            ],
            18,
            3,
          ),
          at(new THREE.TorusGeometry(0.045, 0.012, 6, 12), 0.12, 0.09, 0),
        ]),
        0.16,
      ),
    mat: 'china',
    half: [0.105, 0.08, 0.105],
    up: LIE,
    stand: true,
    m: 0.4,
    snd: 'china',
    brk: 'marble',
  },
  bottle: {
    geo: () =>
      mid(
        lathe(
          [
            [0, 0],
            [0.085, 0, 1],
            [0.09, 0.03],
            [0.09, 0.26],
            [0.06, 0.34],
            [0.03, 0.39],
            [0.03, 0.47, 1],
            [0.038, 0.475],
            [0.038, 0.5, 1],
            [0, 0.5],
          ],
          16,
          3,
        ),
        0.5,
      ),
    mat: 'glass',
    half: [0.09, 0.25, 0.09],
    up: LIE,
    stand: true,
    m: 0.6,
    snd: 'glass',
    brk: 'marble',
  },
  plate: {
    geo: () =>
      mid(
        lathe(
          [
            [0, 0],
            [0.09, 0, 1],
            [0.1, 0.012],
            [0.17, 0.035],
            [0.175, 0.042, 1],
            [0.1, 0.024],
            [0, 0.018],
          ],
          22,
          3,
        ),
        0.042,
      ),
    mat: 'china',
    half: [0.175, 0.021, 0.175],
    up: FLAT,
    m: 0.4,
    snd: 'china',
    brk: 'marble',
  },
  apple: {
    geo: () => {
      const g = lathe(
        [
          [0, 0.02],
          [0.05, 0],
          [0.085, 0.05],
          [0.09, 0.1],
          [0.06, 0.15],
          [0.02, 0.135],
          [0, 0.125],
        ],
        16,
        3,
      );
      return mid(g, 0.15);
    },
    mat: 'apple',
    half: [0.085, 0.075, 0.085],
    up: ALL,
    roll: true,
    m: 0.4,
    snd: 'soft',
  },
  shoe: {
    geo: () => {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.16, -0.6, PI + 0.6, false);
      s.absarc(0, 0, 0.1, PI + 0.6, -0.6, true);
      s.closePath();
      return at(slab(s, 0.03, 0.006, 1, 14), 0, -0.015, 0);
    },
    mat: 'ironO',
    half: [0.16, 0.015, 0.13],
    up: FLAT,
    m: 0.7,
    snd: 'metal',
  },
  cog: { geo: () => gear(0.2, 0.05, 14), mat: 'brassO', half: [0.2, 0.025, 0.2], up: FLAT, m: 0.8, snd: 'metal' },
  bucket: {
    geo: () =>
      mid(
        merge([
          lathe(
            [
              [0, 0.02],
              [0.15, 0.02],
              [0.155, 0, 1],
              [0.165, 0.0],
              [0.21, 0.34, 1],
              [0.195, 0.34],
              [0.155, 0.04],
              [0, 0.04],
            ],
            20,
            2,
          ),
          at(new THREE.TorusGeometry(0.2, 0.012, 6, 20, PI), 0, 0.33, 0, 0.5, 0, 0),
        ]),
        0.36,
      ),
    mat: 'timberO',
    half: [0.2, 0.18, 0.2],
    up: [0, 1, 2, 4, 5],
    stand: true,
    m: 1.4,
    snd: 'wood',
    brk: 'wood',
  },
  stool: {
    geo: () =>
      mid(
        merge([
          at(cyl(0.22, 0.22, 0.06, 20), 0, 0.5, 0),
          ...[0, 1, 2].map((i) => {
            const a = (i * PI * 2) / 3;
            return at(cyl(0.032, 0.026, 0.5, 8), Math.cos(a) * 0.17, 0.25, Math.sin(a) * 0.17, Math.sin(a) * -0.16, 0, Math.cos(a) * 0.16);
          }),
          at(new THREE.TorusGeometry(0.16, 0.014, 6, 20), 0, 0.2, 0, PI / 2),
        ]),
        0.53,
      ),
    mat: 'woodO',
    half: [0.22, 0.265, 0.22],
    up: [0, 1, 2, 3, 4, 5],
    stand: true,
    m: 2.2,
    snd: 'wood',
    brk: 'wood',
  },
  chair: {
    geo: () =>
      at(
        merge([
          at(rbox(0.56, 0.07, 0.54, 0.02, 1), 0, 0.5, 0),
          ...[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([a, b]) => at(rbox(0.055, b < 0 ? 1.24 : 0.5, 0.055, 0.01, 1), a * 0.24, b < 0 ? 0.62 : 0.25, b * 0.23)),
          at(rbox(0.5, 0.11, 0.04, 0.015, 1), 0, 1.16, -0.23),
          at(rbox(0.5, 0.07, 0.03, 0.015, 1), 0, 0.94, -0.23),
          ...[-0.14, 0, 0.14].map((x) => at(rbox(0.05, 0.6, 0.025, 0.01, 1), x, 0.82, -0.23)),
        ]),
        0,
        -0.6,
        0,
      ),
    mat: 'woodO',
    half: [0.27, 0.6, 0.27],
    up: [0, 1, 2, 4, 5],
    stand: true,
    m: 3.0,
    snd: 'wood',
    brk: 'wood',
    brkAt: 9,
  },
  lantern: {
    geo: () =>
      mid(
        merge([
          at(rbox(0.24, 0.04, 0.24, 0.01, 1), 0, 0.02, 0),
          at(rbox(0.24, 0.04, 0.24, 0.01, 1), 0, 0.36, 0),
          ...[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([a, b]) => at(box(0.02, 0.32, 0.02), a * 0.1, 0.19, b * 0.1)),
          at(new THREE.ConeGeometry(0.13, 0.1, 4), 0, 0.43, 0, 0, PI / 4),
          at(new THREE.TorusGeometry(0.05, 0.01, 6, 14), 0, 0.52, 0),
        ]),
        0.52,
      ),
    mat: 'ironO',
    half: [0.12, 0.26, 0.12],
    up: [0, 1, 2, 4, 5],
    stand: true,
    m: 1,
    snd: 'metal',
  },
  helmet: {
    geo: () =>
      mid(
        merge([
          lathe(
            [
              [0.17, 0, 1],
              [0.18, 0.02],
              [0.17, 0.12],
              [0.15, 0.22],
              [0.08, 0.3],
              [0.02, 0.33],
              [0, 0.345],
            ],
            20,
            4,
          ),
          at(rbox(0.035, 0.16, 0.03, 0.006, 1), 0, 0.08, 0.175),
        ]),
        0.34,
      ),
    mat: 'ironO',
    half: [0.18, 0.17, 0.18],
    up: [0, 1, 2, 4, 5],
    stand: true,
    m: 1.2,
    snd: 'metal',
  },
  skull: {
    geo: () => {
      const g = rough(at(new THREE.SphereGeometry(0.13, 18, 14), 0, 0.03, -0.02, 0, 0, 0, [0.86, 0.95, 1.12]), 0.02, 9, 5);
      return merge([g, at(rbox(0.13, 0.1, 0.1, 0.03, 2), 0, -0.09, 0.06), at(rbox(0.05, 0.045, 0.03, 0.01, 1), 0, -0.02, 0.125)]);
    },
    mat: 'bone',
    half: [0.12, 0.14, 0.15],
    up: [2, 0, 1],
    stand: true,
    m: 0.7,
    snd: 'wood',
  },
  bone: {
    geo: () =>
      merge([
        at(cyl(0.022, 0.022, 0.38, 8), 0, 0, 0, 0, 0, PI / 2),
        ...[-1, 1].flatMap((s) => [0.025, -0.025].map((z) => at(new THREE.SphereGeometry(0.036, 8, 6), s * 0.2, 0, z))),
      ]),
    mat: 'bone',
    half: [0.23, 0.035, 0.05],
    up: FLAT,
    m: 0.4,
    snd: 'wood',
  },
  log: {
    geo: () => at(cyl(0.15, 0.14, 0.9, 14), 0, 0, 0, 0, 0, PI / 2),
    mat: 'timberO',
    half: [0.45, 0.145, 0.145],
    up: [2, 3, 4, 5],
    roll: true,
    m: 3,
    snd: 'wood',
    brk: 'wood',
    brkAt: 9,
  },
  shaving: {
    geo: () => {
      const pos = [],
        n = 26;
      for (let i = 0; i < n; i++) {
        const a = i * 0.62,
          r = 0.05 + i * 0.0014,
          x = (i - n / 2) * 0.012;
        pos.push([x - 0.025, Math.cos(a) * r, Math.sin(a) * r], [x + 0.045, Math.cos(a) * r, Math.sin(a) * r]);
      }
      const v = [];
      for (let i = 0; i < n - 1; i++) {
        const [a, b, c, d] = [pos[i * 2], pos[i * 2 + 1], pos[i * 2 + 2], pos[i * 2 + 3]];
        v.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
      g.computeVertexNormals();
      return g;
    },
    mat: 'shaving',
    half: [0.17, 0.07, 0.07],
    up: ALL,
    m: 0.1,
    light: true,
    snd: 'paper',
  },
  candleStub: {
    geo: () =>
      mid(
        lathe(
          [
            [0, 0],
            [0.085, 0],
            [0.06, 0.02],
            [0.05, 0.05],
            [0.048, 0.17],
            [0.03, 0.18],
            [0, 0.165],
          ],
          14,
          3,
        ),
        0.18,
      ),
    mat: 'wax',
    half: [0.07, 0.09, 0.07],
    up: LIE,
    stand: true,
    m: 0.4,
    snd: 'soft',
  },
  coin: { geo: () => cyl(0.085, 0.085, 0.02, 20), mat: 'brassO', half: [0.085, 0.01, 0.085], up: FLAT, m: 0.25, snd: 'metal' },
  clock: {
    geo: () =>
      mid(
        merge([
          rbox(0.46, 0.24, 0.17, 0.02, 2),
          at(cyl(0.02, 0.02, 0.05, 8), -0.11, 0.145, 0),
          at(cyl(0.02, 0.02, 0.05, 8), 0.11, 0.145, 0),
        ]),
        0,
      ),
    mat: 'clockO',
    half: [0.23, 0.12, 0.085],
    up: [2, 4, 5],
    stand: true,
    m: 0.9,
    snd: 'wood',
    brk: 'wood',
    brkAt: 8,
  },
  pumpkin: null,
};
delete BITS.pumpkin;
