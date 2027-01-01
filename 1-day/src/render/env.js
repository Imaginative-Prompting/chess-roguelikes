// What polished things mirror: small painted rooms, turned into light by PMREM. One per mood.
import * as THREE from 'three';
import { U } from './patch.js';

const box = (sc, w, h, d, x, y, z, col, k = 1, ry = 0, rx = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) }));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  sc.add(m);
  return m;
};
function dome(sc, top, mid, low, k = 1) {
  const g = new THREE.SphereGeometry(60, 48, 24),
    n = g.attributes.position.count,
    c = new Float32Array(n * 3),
    p = g.attributes.position,
    a = new THREE.Color(top),
    b = new THREE.Color(mid),
    d = new THREE.Color(low),
    t = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = p.getY(i) / 60;
    t.copy(b)
      .lerp(y > 0 ? a : d, Math.pow(Math.abs(y), 0.6))
      .multiplyScalar(k);
    c.set([t.r, t.g, t.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
}
const ENVS = {
  // a study at night: green lamp overhead, fire on the left, moon through a window on the right, books all around
  study(sc) {
    dome(sc, 0x141820, 0x1c1a1c, 0x120c08, 0.7);
    box(sc, 16, 1, 10, -9, 24, -12, 0xffd9a0, 13, 0.3);
    box(sc, 26, 1, 5, 6, 27, 14, 0xffcf96, 2.2, 0.1);
    box(sc, 9, 6, 1, -40, -2, -16, 0xff7a28, 9, 1.1);
    box(sc, 15, 1.4, 1, -39, -5, -18, 0xffb050, 10, 1.1);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) box(sc, 4.6, 6, 0.5, 34 + i * 2, 5 + j * 7, 12 + i * 5.8, 0x86b0ee, 5.2, -1.2);
    for (let i = 0; i < 26; i++) {
      const a = -2.5 + i * 0.2;
      box(sc, 6, 0.6, 1, Math.sin(a) * 46, 4 + (i % 4) * 5, Math.cos(a) * -46, i % 3 ? 0x6b3a1e : 0x8a6a34, 0.5, -a);
    }
    box(sc, 1.6, 2.6, 1.6, 22, 4, -30, 0xffc070, 26);
    box(sc, 1.2, 2.2, 1.2, -26, 3, 26, 0xffb060, 18);
  },
  studyDusk(sc) {
    ENVS.study(sc);
    box(sc, 18, 22, 1, -44, 12, -14, 0xff8a48, 5.5, 1.3);
    box(sc, 60, 2, 30, 0, 32, 0, 0x4a3440, 0.7);
  },
  studyMorning(sc) {
    dome(sc, 0x6a6458, 0x8a7a62, 0x2e2117, 0.55);
    for (let i = 0; i < 3; i++) box(sc, 9, 24, 1, -42, 12, -26 + i * 13, 0xfff0d4, 9, 1.35);
    box(sc, 9, 20, 1, 44, 10, 6, 0xcfe0f4, 2, -1.4);
    for (let i = 0; i < 18; i++) {
      const a = -2.2 + i * 0.26;
      box(sc, 6, 0.6, 1, Math.sin(a) * 46, 4 + (i % 4) * 5, Math.cos(a) * -46, i % 3 ? 0x8b5a2e : 0xa08044, 0.8, -a);
    }
  },
  // I: night, ruins. a cold moon, embers near the ground
  night(sc) {
    dome(sc, 0x22304a, 0x18202e, 0x0c0a09, 0.8);
    box(sc, 9, 9, 1, -20, 38, -26, 0xc6dcff, 16, 0.6, 0.8);
    box(sc, 60, 5, 1, 0, 12, -48, 0x41597c, 0.7);
    for (const [x, z, k] of [
      [-30, 14, 12],
      [26, -22, 10],
      [34, 20, 8],
    ])
      box(sc, 3, 3, 3, x, 1, z, 0xff8030, k);
    for (let i = 0; i < 9; i++) box(sc, 5, 26 + (i % 3) * 8, 3, Math.sin(i * 0.7) * 42, 8, Math.cos(i * 0.7) * 42, 0x07080b, 1, i * 0.7);
  },
  // II: the hour of the storm. fire below, a torn red sky
  dusk(sc) {
    dome(sc, 0x3c4668, 0x7a5a58, 0x1c120f, 0.85);
    box(sc, 70, 7, 1, -14, 9, -46, 0xff8a40, 2.8, 0.25);
    box(sc, 34, 3, 1, 30, 16, -40, 0xffb878, 2.4, -0.5);
    box(sc, 12, 9, 1, -34, 22, -28, 0xffa050, 9, 0.9, 0.4);
    for (const [x, z, k] of [
      [-34, 8, 16],
      [30, -18, 14],
      [24, 28, 10],
      [-12, 36, 9],
    ])
      box(sc, 5, 5, 5, x, 1, z, 0xff6a1c, k);
    box(sc, 30, 1, 18, 8, 34, 14, 0x46506a, 1.4);
  },
  // III: first light in the palace. big windows in the east, pale stone, gold
  morning(sc) {
    dome(sc, 0xb9c8d6, 0xe2cfae, 0x7a6248, 0.62);
    for (let i = 0; i < 5; i++) box(sc, 6, 22, 1, -44, 14, -26 + i * 12, 0xffedc8, 8.5, 1.57);
    for (let i = 0; i < 5; i++) box(sc, 5, 16, 1, 44, 12, -26 + i * 12, 0xcfe0f2, 1.7, 1.57);
    box(sc, 60, 1, 40, 0, 40, 0, 0xf4e4c6, 0.8);
    for (let i = 0; i < 6; i++) box(sc, 2, 26, 2, -30 + i * 12, 10, -42, 0xc8a468, 0.7);
  },
};
/** every painted room is made when it is first asked for. all(slice): the rest, in slices */
export function createEnvs(renderer) {
  const cache = {},
    out = {},
    used = [];
  let gen = null; // one generator for all of them, and nothing is thrown away before the last one is done: a program dies with its last user and would have to be built again
  const tidy = () => {
    for (const sc of used)
      sc.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    used.length = 0;
    gen?.dispose();
    gen = null;
  };
  let first = null,
    ready = null;
  const paint = (sc) => {
    const old = renderer.getRenderTarget();
    const e = U.gEncode.value,
      f = U.gFogP.value.clone(),
      a = U.gAOAmt.value;
    U.gEncode.value = 0;
    U.gFogP.value.set(0, 0, 10, 0);
    U.gAOAmt.value = 0;
    const t = gen.fromScene(sc, 0.012, 0.1, 200).texture;
    used.push(sc);
    U.gEncode.value = e;
    U.gFogP.value.copy(f);
    U.gAOAmt.value = a;
    renderer.setRenderTarget(old);
    return t;
  };
  // The very first one: its six programs would hold up the start one after the other (0.4 s). So the driver links them side by side while the table is laid, and ready() paints. Until then the texture is there but empty: its shape is all
  // that the other programs want to know. (_allocateTargets, _backgroundBox, _blurMaterial, _ggxMaterial: the insides of three 0.186's generator; if they ever look different, it is painted at once as before)
  const ahead = (k, sc) => {
    try {
      gen._setSize(256);
      const rt = gen._allocateTargets(),
        cam = new THREE.PerspectiveCamera(90, 1, 0.1, 200),
        own = new THREE.Scene(),
        old = renderer.getRenderTarget();
      rt.depthBuffer = true;
      const bg = (gen._backgroundBox ||= new THREE.Mesh(
        new THREE.BoxGeometry(),
        new THREE.MeshBasicMaterial({ name: 'PMREM.Background', side: THREE.BackSide, depthWrite: false, depthTest: false }),
      ));
      own.add(bg);
      const flat = new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(9), 3),
      ); /* (a program knows whether the thing has a position and normals) */
      for (const m of [gen._blurMaterial, gen._ggxMaterial]) own.add(new THREE.Mesh(flat, m));
      renderer.setRenderTarget(rt);
      const p = Promise.all([renderer.compileAsync(sc, cam), renderer.compileAsync(own, cam)]);
      renderer.setRenderTarget(old);
      bg.removeFromParent();
      ready = p
        .catch(() => 0)
        .then(() => {
          gen._allocateTargets = () => rt;
          try {
            paint(sc);
          } finally {
            delete gen._allocateTargets;
            ready = null;
          }
        });
      return rt.texture;
    } catch (e) {
      console.warn('env:', e.message);
      return null;
    }
  };
  const build = (k) => {
    if (cache[k]) return cache[k];
    gen ||= new THREE.PMREMGenerator(renderer);
    const sc = new THREE.Scene();
    ENVS[k](sc);
    if (!first) {
      first = k;
      const t = ahead(k, sc);
      if (t) return (cache[k] = t);
    }
    return (cache[k] = paint(sc));
  };
  for (const k in ENVS) Object.defineProperty(out, k, { get: () => build(k), enumerable: true });
  Object.defineProperty(out, 'ready', { value: () => ready, enumerable: false });
  Object.defineProperty(out, 'all', {
    value: async (slice) => {
      for (const k in ENVS)
        if (!cache[k]) {
          await slice();
          build(k);
        }
      tidy();
    },
    enumerable: false,
  });
  return out;
}
