// Light that tells something. In some rooms the big light falls through a window, and in that window things happen: the hands of a tower clock go round, a cat sits among the chessmen on the sill, somebody
// stops in the street and looks on. One sees it where everybody looks: on the floor between the two who fight. It hides nothing, nobody bumps into it, and it answers to what they do.
// How: a picture of 512 x 512 is put together by the graphics card before every picture of the room, glass (light) times silhouettes (dark, shapes.js), and the key light looks into it (render/windows.js: gWindow).
//   in a place (places*.js):  look: { win: live('sill', { o: [x, 0, z], k: 0..1 }) }      rooms.js does the rest (stage)
import * as THREE from 'three';
import { SHAPES } from './shapes.js';
import { liveWindow, wavy, rnd } from '../render/windows.js';
import { SIZE2, GLASS2, acts, cloth } from './play2.js';

/** metres across and along the floor */
const SIZE = { dial: [14.5, 14.5], sill: [12.5, 10.5], shop: [16, 10.5], lead: [11, 12], bars: [10.5, 11], ...SIZE2 };
export const live = (play, o) => ({ tex: 'live', play, n: 'sun', o: [0, 0, 0], w: SIZE[play][0], fl: SIZE[play][1], k: 0.86, ...o });

const N = 512,
  PX = 0.7,
  SOFT = 2.6,
  TAU = Math.PI * 2,
  ease = (x) => {
    x = Math.min(1, Math.max(0, x));
    return x * x * (3 - 2 * x);
  },
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const cv = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
};
const blurred = (c, px, bg) => {
  const d = cv(c.width, c.height),
    x = d.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, d.width, d.height);
  x.filter = `blur(${px}px)`;
  x.drawImage(c, 0, 0);
  return d;
};
const quad = new THREE.PlaneGeometry(1, 1),
  textures = {};
const toTex = (c, srgb) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
};
const mat = (t, over) =>
  new THREE.ShaderMaterial({
    name: 'play',
    uniforms: { t: { value: t }, k: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    transparent: true,
    ...(over
      ? { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }
      : { blending: THREE.NoBlending }),
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader:
      'varying vec2 u; uniform sampler2D t; uniform float k; void main() { gl_FragColor = vec4( mix( vec3( 1.0 ), texture2D( t, u ).rgb, k ), 1.0 ); }',
  });
/** the picture of one silhouette */
const shape = (n) =>
  (textures[n] ||= (() => {
    const [a, b, c, d] = SHAPES[n].box,
      s = cv((c - a) * PX, (d - b) * PX),
      x = s.getContext('2d');
    x.scale(PX, PX);
    x.translate(-a, -b);
    x.fillStyle = x.strokeStyle = '#000';
    SHAPES[n].draw(x);
    return toTex(blurred(s, SOFT, '#fff'), false);
  })());

// ================================================================== the glass: drawn in metres of the floor, y up = away from the window
const pane = (W, L, draw, soft = 5) => {
  const n = 1024,
    c = cv(n),
    x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, n, n);
  x.setTransform(n / W, 0, 0, -n / L, 0, n);
  draw(x, W, L);
  return blurred(c, soft, '#000');
};
const word = (x, t, px, py, size, o = {}) => {
  x.save();
  x.translate(px, py);
  if (o.rot) x.rotate(o.rot);
  x.scale(1, -1);
  x.font = `${o.w || 600} ${size}px Marcellus, 'Palatino', serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(t, 0, 0);
  x.restore();
};
const GLASS = {
  // the milk glass dial of a tower, seen from behind the works
  dial: (W, L) =>
    pane(W, L, (x) => {
      const c = W / 2,
        m = L / 2,
        r = Math.min(c, m) * 0.955,
        R = rnd(5);
      x.translate(c, m);
      x.scale(c / Math.max(c, m), m / Math.max(c, m));
      x.beginPath();
      x.arc(0, 0, r, 0, TAU);
      x.save();
      x.clip();
      wavy(x, -r, -r, 2 * r, 2 * r, R, 236);
      x.restore();
      const ring = (q, w, col = '#000') => {
        x.lineWidth = w;
        x.strokeStyle = col;
        x.beginPath();
        x.arc(0, 0, q, 0, TAU);
        x.stroke();
      };
      x.fillStyle = '#000';
      ring(r * 0.985, r * 0.05);
      ring(r * 0.86, r * 0.018);
      ring(r * 0.56, r * 0.014);
      for (let i = 0; i < 60; i++) {
        x.save();
        x.rotate((-i / 60) * TAU);
        const big = i % 5 === 0;
        x.fillRect(-r * (big ? 0.014 : 0.007), r * 0.86, r * (big ? 0.028 : 0.014), r * 0.12);
        x.restore();
      }
      ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => {
        x.save();
        x.rotate((-i / 12) * TAU);
        word(x, t, 0, r * 0.7, r * 0.215, { w: 700 });
        x.restore();
      });
    }),
  // four panes and a sill, small curtains
  sill: (W, L) =>
    pane(W, L, (x) => {
      const R = rnd(11),
        b = 0.17,
        y0 = 0.5,
        y1 = L - 0.35,
        c = [0.35, W * 0.345, W * 0.655, W - 0.35],
        r = [y0, y0 + (y1 - y0) * 0.6, y1];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++) wavy(x, c[i] + b / 2, r[j] + b / 2, c[i + 1] - c[i] - b, r[j + 1] - r[j] - b, R);
      for (const s of [0, 1]) {
        x.save();
        if (s) {
          x.translate(W, 0);
          x.scale(-1, 1);
        }
        x.beginPath();
        x.moveTo(0, L);
        x.lineTo(W * 0.3, L);
        x.bezierCurveTo(W * 0.27, L * 0.86, W * 0.17, L * 0.74, W * 0.085, L * 0.6);
        x.lineTo(W * 0.1, L * 0.4);
        x.lineTo(0, L * 0.38);
        x.closePath();
        x.fillStyle = 'rgba(22,20,18,.80)';
        x.fill();
        x.strokeStyle = 'rgba(0,0,0,.5)';
        x.lineWidth = 0.1;
        for (let i = 0; i < 5; i++) {
          x.beginPath();
          x.moveTo(W * (0.05 + i * 0.05), L);
          x.quadraticCurveTo(W * (0.05 + i * 0.035), L * 0.8, W * 0.075, L * 0.6);
          x.stroke();
        }
        x.restore();
      }
      x.fillStyle = '#000';
      x.fillRect(0, 0, W, 0.62);
      x.fillRect(0, L * 0.965, W, L * 0.04);
    }),
  // a big shop window with its name on it
  shop: (W, L) =>
    pane(W, L, (x) => {
      const R = rnd(17);
      wavy(x, 0.3, 0.42, W - 0.6, L - 0.75, R, 232);
      x.fillStyle = x.strokeStyle = '#000';
      const c = W / 2,
        r = W * 0.95,
        my = L * 0.835 - r,
        step = 0.108;
      ['C', 'A', 'F', 'É'].forEach((t, i) => {
        const a = -(i - 1.5) * step * 1.9;
        x.save();
        x.translate(c, my);
        x.rotate(a);
        word(x, t, 0, r, L * 0.235, { w: 700 });
        x.restore();
      });
      x.lineWidth = 0.055;
      for (const q of [L * 0.155, -L * 0.15]) {
        x.beginPath();
        x.arc(c, my, r + q, Math.PI / 2 - step * 3.7, Math.PI / 2 + step * 3.7);
        x.stroke();
      }
      for (const u of [0.115, 0.885]) x.fillRect(W * u - 0.1, 0, 0.2, L);
      x.fillRect(0, L * 0.615, W * 0.115, 0.16);
      x.fillRect(W * 0.885, L * 0.615, W * 0.115, 0.16);
    }),
  // two pointed lights of small diamonds, a twig in front of it
  lead: (W, L) =>
    pane(W, L, (x) => {
      const R = rnd(29),
        w = W * 0.43;
      for (const s of [0, 1]) {
        x.save();
        x.translate(s ? W * 0.535 : W * 0.035, 0.45);
        const h = L - 0.8,
          a = h * 0.7;
        x.beginPath();
        x.moveTo(0, 0);
        x.lineTo(w, 0);
        x.lineTo(w, a);
        x.quadraticCurveTo(w * 0.98, h * 0.9, w / 2, h);
        x.quadraticCurveTo(w * 0.02, h * 0.9, 0, a);
        x.closePath();
        x.clip();
        wavy(x, 0, 0, w, h, R, 234);
        x.strokeStyle = '#000';
        x.lineWidth = 0.065;
        const d = w / 4;
        for (let i = -14; i < 22; i++) {
          x.beginPath();
          x.moveTo(i * d, 0);
          x.lineTo(i * d + h * 0.62, h);
          x.moveTo(i * d, 0);
          x.lineTo(i * d - h * 0.62, h);
          x.stroke();
        }
        x.lineWidth = 0.14;
        x.beginPath();
        x.moveTo(0, a * 0.53);
        x.lineTo(w, a * 0.53);
        x.stroke();
        x.restore();
      }
      x.strokeStyle = '#000';
      x.lineCap = 'round';
      const twig = (l) => {
        for (const [k, ...p] of l) {
          x.lineWidth = k;
          x.beginPath();
          x.moveTo(p[0], p[1]);
          x.quadraticCurveTo(p[2], p[3], p[4], p[5]);
          x.stroke();
        }
      };
      twig([
        [0.22, W, L * 0.395, W * 0.88, L * 0.44, W * 0.64, L * 0.413],
        [0.13, W * 0.64, L * 0.413, W * 0.52, L * 0.395, W * 0.41, L * 0.44],
        [0.1, W * 0.9, L * 0.42, W * 0.82, L * 0.33, W * 0.69, L * 0.3],
        [0.08, W * 0.52, L * 0.405, W * 0.47, L * 0.35, W * 0.39, L * 0.335],
        [0.07, W * 0.8, L * 0.35, W * 0.8, L * 0.285, W * 0.76, L * 0.245],
      ]);
      x.fillStyle = '#000';
      for (const [u, v, r] of [
        [0.4, 0.447, 0.6],
        [0.43, 0.417, -0.7],
        [0.385, 0.331, 0.2],
        [0.42, 0.357, 0.9],
        [0.68, 0.293, 0.4],
        [0.72, 0.32, -0.8],
        [0.755, 0.235, -1.2],
        [0.6, 0.387, -0.5],
      ]) {
        x.save();
        x.translate(W * u, L * v);
        x.rotate(r);
        x.beginPath();
        x.moveTo(-0.34, 0);
        x.quadraticCurveTo(0, 0.2, 0.36, 0);
        x.quadraticCurveTo(0, -0.2, -0.34, 0);
        x.fill();
        x.restore();
      }
    }),
  // a barred window high up; the guard goes by behind it
  bars: (W, L) =>
    pane(W, L, (x) => {
      const R = rnd(3);
      x.beginPath();
      x.moveTo(0.5, 0.3);
      x.lineTo(0.5, L * 0.7);
      x.quadraticCurveTo(0.6, L * 0.9, W / 2, L - 0.3);
      x.quadraticCurveTo(W - 0.6, L * 0.9, W - 0.5, L * 0.7);
      x.lineTo(W - 0.5, 0.3);
      x.closePath();
      x.clip();
      wavy(x, 0, 0, W, L, R, 238);
      x.fillStyle = '#000';
      for (let i = 1; i < 6; i++) x.fillRect((W * i) / 6 - 0.11, 0, 0.22, L);
      for (const y of [0.3, 0.64]) x.fillRect(0, L * y, W, 0.18);
    }),
};

for (const n in GLASS2) GLASS[n] = (W, L) => pane(W, L, GLASS2[n](W, L));

// ================================================================== the machine
let RT = null,
  cam = null,
  now = null,
  keep = null;
/** makes the picture all windows of this kind share; draws it once (its program is there then) */
export function prepare(G) {
  if (RT) return;
  RT = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: false });
  RT.texture.name = 'live window';
  liveWindow('live', RT.texture);
  cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  G.view.before.push(({ t }) => {
    if (now && t > 0.05) paint(G, now);
  });
}
function paint(G, st) {
  const r = G.view.renderer,
    old = r.getRenderTarget();
  r.setRenderTarget(RT);
  r.render(st.scene, cam);
  r.setRenderTarget(old);
}
/** for looking at it: the light picture as a canvas */
export function peek(G) {
  const b = new Uint8Array(N * N * 4),
    c = cv(N),
    x = c.getContext('2d'),
    d = x.createImageData(N, N);
  if (now) paint(G, now);
  G.view.renderer.readRenderTargetPixels(RT, 0, 0, N, N, b);
  for (let y = 0; y < N; y++) d.data.set(b.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
  x.putImageData(d, 0, 0);
  return c;
}
/** everything is drawn and carried to the graphics card while the title stands: list of small jobs */
export const jobs = (G) => {
  prepare(G);
  return [
    ...Object.keys(SHAPES).map((n) => () => G.view.renderer.initTexture(shape(n))),
    ...Object.keys(GLASS).map((n) => () => G.view.renderer.initTexture(glassOf(n, ...SIZE[n]))),
    () => G.view.renderer.initTexture(clothOf()),
    () => {
      keep ||= blank(1, 1);
      put(keep, keep.root, 'pawn');
      paint(G, keep);
    },
  ];
}; // (never freed: with the last material its program would go, and be built anew in the middle of play)

function blank(W, L, glass) {
  const scene = new THREE.Scene(),
    root = new THREE.Group(),
    base = new THREE.Mesh(quad, mat(glass || shape('pawn'), false));
  base.position.set(0.5, 0.5, 0);
  base.renderOrder = -1;
  base.frustumCulled = false;
  root.scale.set(1 / W, 1 / L, 1);
  scene.add(base, root);
  const mine = [base.material];
  return {
    scene,
    root,
    base,
    W,
    L,
    mine,
    free() {
      for (const m of mine) m.dispose();
    },
  };
}
/** a silhouette: its zero at (x, y) metres, s = metres for one of its centimetres. Returns an Object3D (rotation.z, scale) with .k(0..1) = how dark */
function put(st, to, name, x = 0, y = 0, s = 1, rot = 0) {
  const [a, b, c, d] = SHAPES[name].box,
    m = new THREE.Mesh(quad, mat(shape(name), true)),
    o = new THREE.Object3D();
  st.mine.push(m.material);
  m.position.set((a + c) / 2, -(b + d) / 2, 0);
  m.scale.set(c - a, d - b, 1);
  m.frustumCulled = false;
  o.add(m);
  o.position.set(x, y, 0);
  o.scale.set(s, s, 1);
  o.rotation.z = rot;
  to.add(o);
  o.k = (v) => {
    m.material.uniforms.k.value = v;
    o.visible = v > 0.004;
  };
  return o;
}
const PLAY = { dial, sill: cat, shop: street, lead: bird, bars: guard, ...acts({ put, ease, clamp, black: (t) => mat(t, true) }) },
  clothOf = () => (textures.cloth ||= toTex(cloth(), false)),
  glassOf = (n, W, L) => (textures[`${n}:${W}:${L}`] ||= toTex(GLASS[n](W, L), true));
const QUIET = new Set(['window', 'press', 'turner', 'cat', 'owl', 'bird']);
/** the window of this room comes to life. W, L: how big it lies on the floor (as in look.win: w, fl) */
export function stage(R, name, W, L) {
  if (!R.G.view) return null;
  prepare(R.G);
  const st = blank(W, L, glassOf(name, W, L)),
    on = [];
  st.cloth = clothOf();
  const say = (kind, act, o) => {
      if (!R.quiet) R.G.bus?.emit?.('prop', { kind, act, x: R.X, z: R.Z, power: 1, ...o });
    },
    step = PLAY[name]?.(st, R, { say, hear: (f) => on.push(f) });
  // what can be heard through a window: p 0..1 how loud, who (hero | foe) did what
  const loud = (p, e) => {
    for (const f of on) f(p, e);
  };
  R.bye.push(
    R.G.bus?.on?.('fight', (e) => {
      if (e.t === 'hit')
        loud(Math.min(1, 0.1 + e.power * 0.18), {
          hero: e.dst?.role === 'hero' || e.dst?.side === 'w',
          t: 'hit',
          p: e.power,
          lethal: e.lethal,
        });
      else if (e.t === 'land') loud(0.15 + (e.power || 1) * 0.18, { t: 'land' });
      else if (e.t === 'wallHit') loud(0.8, { t: 'wall' });
      else if (e.t === 'dodge' && e.perfect) loud(0, { t: 'perfect' });
      else if (e.t === 'mark' && String(e.glyph).startsWith('!')) loud(0, { t: 'good', best: e.glyph === '!!' });
      else if (e.t === 'death') loud(0.6, { t: 'death', hero: e.ent?.role === 'hero' });
      else if (e.t === 'end') loud(0, { t: 'end', won: e.won });
    }),
  );
  R.bye.push(
    R.G.bus?.on?.('prop', (e) => {
      if (e.act !== 'flee' && !QUIET.has(e.kind)) loud(Math.min(1, 0.35 + (e.power || 1) * 0.12), { t: 'prop' });
    }),
  );
  now = st;
  st.quiet = 0;
  R.anim.push((dt, g) => {
    st.t = (st.t || 0) + dt;
    step?.(dt, g);
  });
  R.bye.push(() => {
    if (now === st) now = null;
    st.free();
  });
  return st;
}

// ================================================================== what happens in it
/** the clock of the two armies: while the long hand goes round, each side makes one move. When it stands on XII it is ours */
function dial(st, R) {
  const s = ((Math.min(st.W, st.L) / 2) * 0.955) / 500,
    c = [st.W / 2, st.L / 2],
    h = put(st, st.root, 'hour', ...c, s),
    m = put(st, st.root, 'minute', ...c, s);
  let half = 0.5,
    turn = 0,
    a = 0,
    kick = 0,
    free = 0;
  R.bye.push(
    R.G.bus?.on?.('board:move', (e) => {
      if (e.during !== 'fight') return;
      const b = e.side === 'w' ? 0 : 0.5;
      if (b < half) turn++;
      half = b;
    }),
  );
  return (dt) => {
    const f = R.G.flow,
      on = f?.fightNow && f.plyT > -1;
    free += dt;
    const p = on ? clamp(1 - f.plyT / 5, 0, 0.999) * 0.5 : (free * 0.1) % 0.5; // where it belongs
    const n = (turn + half + p) * 20,
      k = Math.floor(n) + 1 - Math.pow(1 - Math.min(1, (n - Math.floor(n)) * 4.5), 3);
    a += (k / 20 - a) * Math.min(1, dt * 26);
    kick = Math.max(0, kick - dt * 3); // it goes forward in ten small jumps for every move
    m.rotation.z = -a * TAU;
    h.rotation.z = (-(11 + a) / 12) * TAU;
  };
}

/** a cat on the sill, between a pawn, a rook and the parsley. It hates noise */
function cat(st, R, { say, hear }) {
  const y = 0.6,
    q = st.L / 9.4,
    X0 = st.W * 0.5,
    s = 0.0185 * q;
  put(st, st.root, 'herbs', st.W * 0.845, y, 0.021 * q);
  put(st, st.root, 'rook', st.W * 0.135, y, 0.021 * q);
  put(st, st.root, 'pawn', st.W * 0.7, y, 0.0195 * q);
  put(st, st.root, 'bishop', st.W * 0.265, y, 0.0215 * q);
  const sit = new THREE.Group(),
    body = put(st, sit, 'catBody'),
    tail = put(st, sit, 'catTail', 38, 9),
    tip = put(st, tail, 'catTip', 57, 10),
    head = put(st, sit, 'catHead', 0, 150);
  body.scale.x = 0.9;
  sit.position.set(X0, y, 0);
  st.root.add(sit);
  const run = new THREE.Group(),
    trunk = put(st, run, 'catWalk'),
    legs = [
      [-68, 50],
      [-54, 50],
      [44, 56],
      [56, 58],
    ].map(([a, b]) => put(st, run, 'catLeg', a, b));
  st.root.add(run);
  run.visible = false;
  let mode = 'sit',
    t = 0,
    calm = 9,
    fear = 0,
    look = 0,
    want = 0,
    next = 2,
    x = X0,
    dir = 1,
    ph = 0;
  const show = (w) => {
    sit.visible = !w;
    run.visible = w;
  };
  hear((p, e) => {
    if (e.t === 'end') {
      calm = 99;
      fear = 0;
      return;
    }
    if (p > 0.25 && mode === 'sit') {
      want = (Math.random() - 0.5) * 2;
      next = 0.8;
      fear = Math.max(fear, 0.25);
    }
    if (p > 0.6) {
      fear = Math.min(1.4, fear + p * 0.66);
      calm = 0;
    }
  }); // the clatter of blades it knows; what falls and breaks it can't stand
  return (dt) => {
    t += dt;
    calm += dt;
    fear = Math.max(0, fear - dt * 0.3);
    if (mode === 'sit') {
      next -= dt;
      if (next < 0) {
        next = 1.2 + Math.random() * 3.6;
        want = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2;
      }
      look += (want - look) * Math.min(1, dt * 9);
      const up = ease(fear * 1.2),
        tt = st.t || 0;
      head.position.set(look * 7, 150 + up * 9 + Math.sin(tt * 1.7) * 0.8, 0);
      head.scale.x = 1 - Math.abs(look) * 0.1;
      head.rotation.z = -look * 0.1;
      body.scale.y = 1 + 0.008 * Math.sin(tt * 1.7) + up * 0.05;
      const w = 0.35 + up * 1.2;
      tail.rotation.z = -0.1 + Math.sin(tt * (0.9 + up * 3)) * 0.1 * w;
      tip.rotation.z = Math.sin(tt * (0.9 + up * 3) - 1.1) * 0.75 * w;
      sit.scale.set(s, s, 1);
      if (fear > 0.95) {
        mode = 'leap';
        t = 0;
        dir = Math.random() < 0.5 ? -1 : 1;
        x = X0;
        show(true);
        say('cat', 'flee');
      }
    } else if (mode === 'leap') {
      // up, and away with it
      const u = t / 0.62;
      x = X0 + dir * u * st.W * 0.8;
      run.position.set(x, y + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 1.9 * q, 0);
      run.scale.set(s * dir, s, 1);
      run.rotation.z = dir * (0.42 - u * 0.9);
      legs.forEach((l, i) => {
        l.rotation.z = (i < 2 ? -1.15 : 1.05) * (1 - u * 0.4);
      });
      trunk.scale.x = 1.1;
      if (u >= 1) {
        mode = 'gone';
        t = 0;
        run.visible = false;
      }
    } else if (mode === 'gone') {
      if (t > 3.5 && calm > 2.2) {
        mode = 'back';
        t = 0;
        dir = Math.random() < 0.5 ? -1 : 1;
        x = X0 - dir * st.W * 0.62;
        run.visible = true;
        run.rotation.z = 0;
        trunk.scale.x = 1;
      }
    } else if (mode === 'back') {
      if (fear > 0.95 || calm < 0.2) {
        mode = 'leap';
        t = 0;
        dir = -dir;
        const x1 = x;
        t = 0;
        if (Math.abs(x1 - X0) > st.W * 0.3) {
          mode = 'gone';
          run.visible = false;
        }
        return;
      }
      const left = (X0 - x) * dir,
        v = 1.55 * q * ease(left / 0.8 + 0.25);
      x += dir * v * dt;
      ph += (v * dt * 3.4) / q;
      run.position.set(x, y + Math.abs(Math.sin(ph)) * 0.03, 0);
      run.scale.set(s * dir, s, 1);
      legs.forEach((l, i) => {
        l.rotation.z = Math.sin(ph + [0, 3.1, 1.6, 4.7][i]) * 0.42;
      });
      if (left < 0.06) {
        mode = 'sit';
        t = 0;
        show(false);
        fear = 0;
        next = 0.6;
        want = 0;
        say('cat', 'back');
      }
    }
  };
}

/** people pass by outside. One of them stops: there is a game on */
function street(st, R, { say, hear }) {
  const s = (st.L * 0.565) / 200,
    y = 0.3,
    W = st.W,
    list = [];
  let next = 0.3,
    called = false,
    kib = null,
    react = null,
    rt = 0,
    over = null;
  const walker = (kind, dir) => {
    const g = new THREE.Group();
    let legs = [],
      swing = null,
      extra = null;
    const v = { man: 1.45, lady: 1.15, player: 1.6, dog: 1.45 }[kind];
    if (kind === 'man' || kind === 'player') {
      legs = [put(st, g, 'leg', -4, 62), put(st, g, 'leg', 4, 62)];
      put(st, g, kind);
      if (kind === 'man') {
        put(st, g, 'hat', 1, 176);
        swing = put(st, g, 'cane', 21, 102);
      }
    } else if (kind === 'lady') {
      put(st, g, 'lady');
      extra = put(st, g, 'parasol', 21, 122);
    } else put(st, g, 'dog');
    st.root.add(g);
    const o = { g, kind, dir, v, x: dir > 0 ? -W * 0.12 : W * 1.12, ph: Math.random() * 6, legs, swing, extra };
    list.push(o);
    return o;
  };
  const drop = (o) => {
    st.root.remove(o.g);
    const i = list.indexOf(o);
    if (i >= 0) list.splice(i, 1);
  };
  const look = () => {
    const g = new THREE.Group(),
      peer = put(st, g, 'peer'),
      stand = put(st, g, 'stand'),
      arm = put(st, g, 'arm', 25, 136),
      hat = put(st, g, 'hat', 0, 177);
    st.root.add(g);
    stand.k(0);
    arm.k(0);
    return { g, peer, stand, hat, arm, x: 0, up: 0, lean: 1, off: 0 };
  };
  hear((p, e) => {
    if (!kib) return;
    if (e.t === 'end' || (e.t === 'death' && e.hero)) {
      over = e.t === 'death' ? 'lost' : e.won ? 'won' : 'lost';
      react = over;
      rt = 0;
    } else if (over) return;
    else if (e.t === 'perfect' || (e.t === 'good' && Math.random() < 0.6)) {
      react = 'hat';
      rt = 0;
    } else if (e.t === 'hit' && e.hero && e.p >= 2 && react !== 'hat') {
      react = 'ouch';
      rt = 0;
    }
  });
  return (dt) => {
    next -= dt;
    if (next < 0 && list.length < 3) {
      next = 4.5 + Math.random() * 6;
      const first = !called,
        kind = first ? 'man' : ['man', 'lady', 'player', 'lady'][Math.floor(Math.random() * 4)],
        o = walker(kind, Math.random() < 0.5 ? -1 : 1);
      if (first) {
        called = true;
        o.stop = W * ((Math.random() < 0.5 ? 0.27 : 0.73) + (Math.random() - 0.5) * 0.06);
        /* (beside the horse in the marble, or one would not see his head) */ o.v *= 1.25;
        o.x = o.dir > 0 ? 0 : W;
      } else if (kind === 'lady' && Math.random() < 0.7) {
        const d = walker('dog', o.dir);
        d.v = o.v;
        d.x = o.x + o.dir * 95 * s;
        d.lead = o;
      }
    }
    for (const o of [...list]) {
      let v = o.v * s * 62;
      if (o.stop !== undefined) {
        const left = (o.stop - o.x) * o.dir;
        v *= clamp(left / 1.1 + 0.12);
        if (left < 0.05) {
          kib = look();
          kib.x = o.x;
          kib.lean = 0;
          kib.dir = o.dir;
          drop(o);
          say('window', 'stops');
          continue;
        }
      }
      o.x += o.dir * v * dt;
      o.ph += ((v * dt) / s) * 0.05;
      const b = Math.abs(Math.sin(o.ph));
      o.g.position.set(o.x, y + b * 0.028 - 0.02, 0);
      o.g.scale.set(s * o.dir, s, 1);
      if (o.kind === 'lady') o.g.rotation.z = Math.sin(o.ph) * 0.012;
      o.legs.forEach((l, i) => {
        l.rotation.z = Math.sin(o.ph + i * Math.PI) * 0.46;
      });
      if (o.swing) o.swing.rotation.z = Math.sin(o.ph) * 0.34;
      if (o.extra) o.extra.rotation.z = Math.sin(o.ph * 0.5) * 0.05;
      if (o.kind === 'dog') o.g.position.y = y + b * 0.05;
      if (o.x < -W * 0.2 || o.x > W * 1.2) drop(o);
    }
    if (kib) {
      // he stands there with his hands against the glass; for a good move he lifts his hat, for a bad one he winces, for the end he takes it off
      rt += dt;
      const K = kib,
        hat =
          react === 'hat'
            ? Math.min(ease(rt * 5), ease((1.25 - rt) * 4))
            : react === 'won'
              ? ease(rt * 4)
              : react === 'lost'
                ? ease(rt * 1.2)
                : 0,
        ouch = react === 'ouch' ? Math.min(ease(rt * 9), ease((0.6 - rt) * 4)) : 0;
      if ((react === 'hat' && rt > 1.3) || (react === 'ouch' && rt > 0.7)) react = null;
      K.lean = Math.min(1, K.lean + dt * 2.2);
      K.off += ((hat > 0.02 ? 1 : 0) - K.off) * Math.min(1, dt * 14);
      K.peer.k(1 - K.off);
      K.stand.k(K.off);
      K.arm.k(hat > 0.02 ? K.off : 0);
      const lost = react === 'lost',
        won = react === 'won',
        wave = won ? Math.sin(rt * 9) : 0;
      // the hat goes where the hand takes it: up for a greeting, high and to and fro for a win, down to his side for the other thing. The arm follows
      const hx = (lost ? 47 : 21) * hat + wave * 15 * hat,
        hy = 177 + (lost ? -84 : won ? 26 - Math.abs(wave) * 4 : 21) * hat,
        tilt = (lost ? -1.5 : won ? -0.3 - wave * 0.42 : -0.42) * hat,
        ax = hx + Math.cos(tilt) * 9 - 25,
        ay = hy + Math.sin(tilt) * 9 - 136;
      K.hat.position.set(hx, hy, 0);
      K.hat.rotation.z = tilt;
      K.arm.rotation.z = -Math.atan2(ax, ay);
      K.arm.scale.y = clamp(Math.hypot(ax, ay) / 58, 0.4, 1.25);
      // he follows what goes on in there: leans to the side where we are, shifts from one foot to the other
      const tt = st.t || 0,
        w = R.ents?.find((e) => e.role === 'hero'),
        to = w ? clamp(w.rx / 9, -1, 1) : Math.sin(tt * 0.31) * 0.6;
      K.side = (K.side || 0) + (to - (K.side || 0)) * Math.min(1, dt * 1.6);
      const jump = won ? Math.abs(Math.sin(rt * 9)) * 0.1 : 0;
      K.g.position.set(K.x + K.side * 0.42 + Math.sin(tt * 0.53) * 0.08, y + ouch * -0.16 + jump, 0);
      K.g.scale.set(
        s * (1 + 0.012 * Math.sin(tt * 0.9) + ouch * 0.07),
        s * (0.96 + 0.04 * K.lean - ouch * 0.09 - (lost ? 0.03 * hat : 0)),
        1,
      );
      K.g.rotation.z = -K.side * 0.055 + Math.sin(tt * 0.41) * 0.01;
    }
  };
}

/** by day a small bird on the twig, by night an owl. It flies up when it gets loud, and comes back */
function bird(st, R, { say, hear }) {
  const night = R.level === 1,
    px = st.W * 0.752,
    py = st.L * 0.427,
    s = night ? 0.0255 : 0.04,
    sit = new THREE.Group(),
    fly = new THREE.Group(),
    b = put(st, sit, night ? 'owl' : 'bird', 0, night ? 8 : 3),
    head = night ? put(st, sit, 'owlHead', 0, 74) : null,
    fb = put(st, fly, 'flying'),
    wings = [put(st, fly, 'wing', -2, 4), put(st, fly, 'wing', 4, 4)];
  void b;
  void fb;
  st.root.add(sit, fly);
  fly.visible = false;
  if (night) for (const w of wings) w.scale.set(1.5, 1.35, 1);
  let mode = 'sit',
    t = 0,
    fear = 0,
    calm = 9,
    dir = 1,
    look = 0,
    want = 0,
    next = 1,
    hop = 0;
  hear((p, e) => {
    if (e.t === 'end') {
      calm = 99;
      fear = 0;
    } else if (p > 0.6) {
      fear = Math.min(1.5, fear + p * (night ? 0.6 : 0.9));
      calm = 0;
    }
  });
  return (dt) => {
    t += dt;
    calm += dt;
    fear = Math.max(0, fear - dt * 0.28);
    const tt = st.t || 0;
    if (mode === 'sit') {
      next -= dt;
      if (next < 0) {
        next = night ? 1.5 + Math.random() * 4 : 0.5 + Math.random() * 1.8;
        want = (Math.random() - 0.5) * 2;
        if (!night) {
          hop = 1;
          dir = Math.random() < 0.5 ? -1 : 1;
        }
      }
      look += (want - look) * Math.min(1, dt * (night ? 5 : 16));
      hop = Math.max(0, hop - dt * 5);
      sit.position.set(px, py + Math.sin(hop * Math.PI) * 0.22 + Math.sin(tt * 0.7) * 0.02, 0);
      sit.scale.set(s * (night ? 1 : dir), s * (1 + 0.01 * Math.sin(tt * 2)), 1);
      if (head) {
        head.position.x = look * 7;
        head.scale.x = 1 - Math.abs(look) * 0.16;
        head.rotation.z = -look * 0.14;
      }
      if (fear > 0.9) {
        mode = 'off';
        t = 0;
        dir = Math.random() < 0.5 ? -1 : 1;
        sit.visible = false;
        fly.visible = true;
        say(night ? 'owl' : 'bird', 'flee');
      }
    } else if (mode === 'off' || mode === 'home') {
      const T = night ? 1.5 : 0.95,
        u = clamp(t / T),
        k = mode === 'off' ? u : 1 - u,
        e = k * k * 0.75 + k * 0.25;
      fly.position.set(px + dir * e * st.W * 0.85, py + 0.9 + e * st.L * 0.42, 0);
      const d = mode === 'off' ? dir : -dir;
      fly.scale.set(s * d * (night ? 1.25 : 1), s * (night ? 1.25 : 1), 1);
      fly.rotation.z = d * (mode === 'off' ? 0.35 : -0.25);
      const beat = Math.sin(t * (night ? 17 : 40));
      wings.forEach((w, i) => {
        w.scale.y = (night ? 1.35 : 1) * beat * (i ? 0.92 : 1);
        w.rotation.z = 0.3 - i * 0.25;
      });
      if (u >= 1) {
        if (mode === 'off') {
          mode = 'gone';
          t = 0;
          fly.visible = false;
        } else {
          mode = 'sit';
          sit.visible = true;
          fly.visible = false;
          fear = 0;
        }
      }
    } else if (t > 4 && calm > 2.5) {
      mode = 'home';
      t = 0;
      dir = Math.random() < 0.5 ? -1 : 1;
      fly.visible = true;
    }
  };
}

/** the guard goes by behind the bars, there and back. He is a tower himself. When it gets loud he stops and looks in */
function guard(st, R, { hear }) {
  const g = new THREE.Group(),
    s = (st.L * 0.8) / 240,
    y = -0.5;
  const boots = [put(st, g, 'boot', -8, 62), put(st, g, 'boot', 9, 62)];
  put(st, g, 'guard');
  st.root.add(g);
  let x = -st.W * 0.35,
    dir = 1,
    wait = 1.2,
    ph = 0,
    stop = 0,
    once = 0;
  hear((p, e) => {
    if (e.t !== 'end' && p > 0.6 && once <= 0 && x > st.W * 0.15 && x < st.W * 0.85) {
      stop = 1.6;
      once = 9;
    }
  });
  return (dt) => {
    once -= dt;
    if (wait > 0) {
      wait -= dt;
      g.visible = wait <= 0;
      return;
    }
    stop = Math.max(0, stop - dt);
    const v = stop > 0 ? 0 : 1.7;
    x += dir * v * dt;
    ph += v * dt * 2.1;
    g.position.set(x, y + Math.abs(Math.sin(ph)) * 0.05, 0);
    g.scale.set(s * dir, s * (1 + (stop > 0 ? 0.015 : 0)), 1);
    boots.forEach((b, i) => {
      b.rotation.z = stop > 0 ? 0 : Math.sin(ph + i * Math.PI) * 0.34;
    });
    g.rotation.z = Math.sin(ph) * 0.015;
    if (dir > 0 ? x > st.W * 1.35 : x < -st.W * 0.35) {
      dir = -dir;
      wait = 6 + Math.random() * 6;
      g.visible = false;
    }
  };
}
