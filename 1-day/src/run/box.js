// "After the game the king and the pawn go into the same box." The first game begins when the box is opened, and when the last one is won and the page is turned, it is closed.
// Seen from inside, where the pieces lie. It stands on the place of the board (which steps aside) as long as it is needed.
import * as THREE from 'three';
import { ease as E, clamp, smooth } from '../core/math.js';
import { orbit } from '../board/camera.js';
import { at, merge, rbox, mesh } from '../world/geo.js';
import { clothMaterial } from '../actors/cloth.js';
import { W, D, H, T, RAD, LEAN, LIE, cushion } from './box-lie.js';

const OPEN = 1.84;

/** the case itself: made once, under the title (world/warm.js asks for it, so that the first picture of the first game doesn't stop), and kept for the end of the evening */
export const caseOf = (G) => (G.case ||= make(G));
function make(G) {
  const C = {},
    S = G.surface;
  const g = (C.group = new THREE.Group());
  g.name = 'case';
  const w = W + T * 2,
    d = D + T * 2;
  const wood = S({ name: 'caseWood', set: 'walnut', scale: 70, bump: 0.5, space: 'object', tint: 0xc08a60, rough: [0.7, 0] }),
    brass = G.mat.brassObj;
  const velvet = S({
    name: 'caseVelvet',
    set: 'cloth',
    scale: 15,
    bump: 0.5,
    side: THREE.DoubleSide,
    uniforms: { uVel: { value: new THREE.Color(0.105, 0.0075, 0.016) } },
    body: '{ vec3 V = normalize( cameraPosition - vWPos ); float r = 1.0 - abs( dot( V, N0 ) ); sCol = uVel * ( 0.5 + 0.55 * s.h + 1.5 * r * r ); sRough = 0.85; }',
  });
  g.add(
    mesh(
      merge([
        at(rbox(w, H + 9, T, 1.6, 3), 0, (H - 9) / 2, (D + T) / 2),
        at(rbox(T, H + 9, D, 1.6, 3), -(W + T) / 2, (H - 9) / 2, 0),
        at(rbox(T, H + 9, D, 1.6, 3), (W + T) / 2, (H - 9) / 2, 0),
      ]),
      wood,
    ),
  );
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    gm = mesh(at(rbox(w, H + 9, T, 1.6, 1), 0, (H - 9) / 2, -(D + T) / 2), ghost);
  gm.receiveShadow = false;
  g.add(gm); // the front wall is there for the light only: the camera stands in its place
  // the cushion: soft, with the dents of a hundred years
  const c = new THREE.PlaneGeometry(W, D, 88, 56).rotateX(-Math.PI / 2),
    p = c.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, cushion(p.getX(i), p.getZ(i)));
  c.computeVertexNormals();
  g.add(mesh(c, velvet, { cast: false }));
  const lining = (a) => mesh(a, velvet, { cast: false }),
    side = (len, x, z, ry) => {
      const q = new THREE.PlaneGeometry(len, H - 3);
      at(q, x, (H - 3) / 2, z, 0, ry, 0);
      return q;
    };
  g.add(
    lining(
      merge([
        side(W, 0, D / 2 - 0.2, Math.PI),
        side(W, 0, -D / 2 + 0.2, 0),
        side(D, W / 2 - 0.2, 0, -Math.PI / 2),
        side(D, -W / 2 + 0.2, 0, Math.PI / 2),
      ]),
    ),
  );
  // the lid turns on the edge behind them. A brass plate on its inside
  const L = (C.lid = new THREE.Group());
  L.position.set(0, H, D / 2 + T);
  g.add(L);
  L.add(
    mesh(
      merge([
        at(rbox(w, 5, d, 1.6, 3), 0, 7.5, -d / 2),
        at(rbox(w, 8, T, 1.4, 3), 0, 4, -T / 2),
        at(rbox(T, 8, d, 1.4, 3), -w / 2 + T / 2, 4, -d / 2),
        at(rbox(T, 8, d, 1.4, 3), w / 2 - T / 2, 4, -d / 2),
      ]),
      wood,
    ),
  );
  const gl = mesh(at(rbox(w, 8, T, 1.4, 1), 0, 4, -d + T / 2), ghost);
  gl.receiveShadow = false;
  L.add(gl);
  // no light from the side at the end: the last of it belongs to the scarf
  C.skirt = mesh(new THREE.BoxGeometry(1, 34, d), ghost);
  C.skirt.receiveShadow = false;
  L.add(C.skirt);
  C.skirt.position.set(-w / 2, 0, -d / 2);
  // its lining is quilted: diamonds with a button in every corner, flat where the plate is
  const u = new THREE.PlaneGeometry(W, D, 132, 84),
    up = u.attributes.position,
    knobs = [];
  for (let i = 0; i < up.count; i++) {
    const x = up.getX(i),
      y = up.getY(i),
      m = smooth((Math.abs(x) - 40) / 8) + smooth((Math.abs(y - (D / 2 - 17)) - 8) / 7),
      a = Math.abs(Math.sin(((x / 14 + y / 10) * Math.PI) / 2)),
      b = Math.abs(Math.sin(((x / 14 - y / 10) * Math.PI) / 2));
    up.setZ(i, 2.6 * Math.pow(Math.min(a, b) * (0.5 + 0.5 * Math.max(a, b)), 0.5) * Math.min(1, m) - 0.6);
  }
  u.computeVertexNormals();
  L.add(lining(at(u, 0, 4.4, -d / 2, Math.PI / 2, 0, 0)));
  for (let i = -6; i <= 6; i++)
    for (let j = -5; j <= 5; j++)
      if ((i + j) % 2 === 0) {
        const x = i * 14,
          y = j * 10;
        if (Math.abs(x) > 86 || Math.abs(y) > 54 || (Math.abs(x) < 46 && Math.abs(y - (D / 2 - 17)) < 13)) continue;
        knobs.push(at(new THREE.SphereGeometry(1.15, 12, 8), x, 4.2, -d / 2 + y));
      }
  L.add(mesh(merge(knobs), velvet, { cast: false }));
  L.add(mesh(at(rbox(78, 15, 0.9, 0.4, 2), 0, 4.4, -T - 17, Math.PI / 2, 0, 0), brass));
  C.plate = new THREE.CanvasTexture(words());
  C.plate.colorSpace = THREE.SRGBColorSpace;
  C.plate.anisotropy = 8;
  const pm = new THREE.MeshStandardMaterial({ map: C.plate, transparent: true, roughness: 0.6, metalness: 0.2 });
  const pl = new THREE.Mesh(at(new THREE.PlaneGeometry(74, 13).rotateZ(Math.PI), 0, 3.9, -T - 17, Math.PI / 2, 0, 0), pm);
  pl.receiveShadow = true;
  L.add(pl);
  const hinge = [];
  for (const s of [-1, 1]) {
    hinge.push(at(new THREE.CylinderGeometry(1.5, 1.5, 17, 16), s * 52, 0, 0, 0, 0, Math.PI / 2));
    for (const q of [-5, 0, 5]) hinge.push(at(new THREE.SphereGeometry(0.8, 10, 8), s * 52 + q, -4, -T + 0.2));
  }
  const hg = mesh(merge(hinge), brass);
  hg.position.set(0, H, D / 2 + T);
  g.add(hg);
  document.fonts
    ?.load?.('600 52px "Marcellus"')
    .then(() => {
      C.plate.image = words();
      C.plate.needsUpdate = true;
    })
    .catch(() => {}); // (drawn before the letters were there)
  C.ready = scarf(G, C);
  return C;
}
// the scarf: it was laid down once and for all (notes/tools/box-scarf.mjs)
async function scarf(G, set) {
  const I = new Int16Array(await (await fetch(new URL('../../assets/board/boxscarf.bin', import.meta.url))).arrayBuffer());
  const n = I[0],
    size = 15.4,
    m = (set.cloth = clothMaterial(G, { scarf: true, size }));
  m.userData.u.uRim.value.w = 0.1;
  m.userData.u.uFill.value = 0.12;
  let o = 1 + n * 2;
  for (let k = 0; k < n; k++) {
    const nx = I[1 + k * 2],
      ny = I[2 + k * 2],
      c = nx * ny,
      p = new Float32Array(c * 3),
      C = new Float32Array(c * 4),
      ao = new Float32Array(c),
      ix = [];
    for (let i = 0; i < c * 3; i++) p[i] = I[o + i] / 400;
    o += c * 3;
    const end = k > 1,
      st = 0.28;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = j * nx + i;
        C[v * 4] = end ? (i - (nx - 1) / 2) * st : k ? i * 0.2 : i * 0.16;
        C[v * 4 + 1] = j * st;
        C[v * 4 + 2] = end ? Math.min(i, nx - 1 - i) * st : 9;
        C[v * 4 + 3] = end ? (ny - 1 - j) * st : 900;
        ao[v] = end ? 0.62 + 0.38 * smooth(j / 14) : 0.85;
        if (i < nx - 1 && j < ny - 1) ix.push(v, v + nx, v + 1, v + 1, v + nx, v + nx + 1);
      }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(p, 3));
    q.setAttribute('aC', new THREE.BufferAttribute(C, 4));
    q.setAttribute('aO', new THREE.BufferAttribute(ao, 1));
    q.setIndex(ix);
    q.computeVertexNormals();
    set.group.add(mesh(q, m));
  }
}
function words() {
  const c = document.createElement('canvas');
  c.width = 1184;
  c.height = 208;
  const x = c.getContext('2d');
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const line = (s, y) => {
    x.fillStyle = 'rgba(255,226,160,.55)';
    x.fillText(s, 592, y + 2.5);
    x.fillStyle = 'rgba(30,14,4,.92)';
    x.fillText(s, 592, y);
  };
  x.font = '600 52px "Marcellus", "Cormorant Garamond", Georgia, serif';
  line('AFTER THE GAME THE KING AND THE PAWN', 66);
  line('GO INTO THE SAME BOX', 142);
  return c;
}

export class Box {
  constructor(F, k = 1) {
    const { G } = (this.F = F),
      C = (this.C = caseOf(G)),
      g = C.group;
    this.G = G;
    Object.assign(this, { group: g, lid: C.lid, skirt: C.skirt, ready: C.ready });
    // everything else steps aside
    const P = G.pieces;
    this.was = [...P.set.handles].map((h) => [h, h.visible]);
    for (const [h] of this.was) h.visible = false;
    this.wearer = P.set.wearer;
    this.thief = P.set.thief;
    P.set.thief = null;
    this.own = LIE.map(([k, s, x, z, a, r]) => {
      const h = P.set.add(k, s),
        q = LEAN;
      Object.assign(h, { x, z, y: RAD[k] - 0.7, ry: r, tiltX: Math.sin(a) * q, tiltZ: -Math.cos(a) * q, wear: 0.6 });
      return h;
    });
    P.set.wearer = null;
    this.board = G.world.board?.group;
    if (this.board) this.board.visible = false;
    G.overlay.show(false);
    g.position.set(0, 0, 0);
    G.view.scene.add(g);
    G.view.scene.traverse((o) => {
      if (o.isHemisphereLight) this.hemi = o;
    });
    this.dof = G.view.look.dof;
    this.set(k);
  }
  /** 1 open .. 0 closed */
  set(k) {
    this.k = k;
    this.lid.rotation.x = OPEN * k;
    const q = smooth((0.34 - k) / 0.17);
    this.skirt.visible = q > 0.01;
    this.skirt.scale.y = q + 0.001;
    this.skirt.position.y = 4 - 17 * q;
    if (this.on) this.G.view.look.fade = 1 - smooth((k - 0.004) / 0.03);
  }
  /** after the world has set its light (main.js): what the sun does not reach goes black, and the eye follows the light */
  light() {
    const { view, world } = this.G,
      k = this.k,
      l = 0.05 + 0.95 * smooth((k - 0.03) / 0.5),
      e = 0.16 + 0.84 * smooth((k - 0.05) / 0.36);
    view.look.exposure *= e;
    view.key.intensity *= Math.pow(e, -0.9);
    view.scene.environmentIntensity *= l;
    if (this.hemi) this.hemi.intensity *= l;
    for (const f of world.fires || []) f.l.intensity = 0;
    if (this.C.cloth) this.C.cloth.userData.u.uFill.value = 0.12 * e * l;
    view.look.lift.multiplyScalar(l * l);
    view.look.volAmbient.multiplyScalar(l * l);
    view.look.dof = 1.6;
    view.look.vignette = Math.max(view.look.vignette, 0.42);
  }
  dispose() {
    const { G } = this,
      P = G.pieces;
    this.gone = true;
    for (const h of this.own) P.set.remove(h);
    for (const [h, v] of this.was) h.visible = v;
    P.set.wearer = this.wearer;
    P.set.thief = this.thief;
    if (this.board) this.board.visible = true;
    this.group.removeFromParent();
    G.view.look.dof = this.dof;
    G.overlay.show(true);
  }
}
const inside = (t, far = 0) => orbit(-3 - t * 0.5, 17.5, -4, Math.PI + 0.1 - t * 0.008, 0.105 + far * 0.1, 60, 43.5);
/** the camera drifts, very slowly. go 0..1: how much of that (it comes to rest before anything is made behind the picture) */
const drift = (G) => {
  const d = { t: 0, v: 1, go: 1 };
  let last = G.time.rt;
  d.view = () => {
    const now = G.time.rt,
      dt = Math.min(0.1, now - last);
    last = now;
    d.v += (d.go - d.v) * Math.min(1, dt * 3.2);
    d.t += dt * d.v;
    return inside(d.t);
  };
  return d;
};

// how a hand lowers a lid: it lets it come, brakes (the last strip of light rests on the scarf), and for the last finger's breadth lets it go
const lid = (t) => 0.104 + 0.796 * (1 - smooth(t / 0.6)) + 0.1 * (1 - smooth((t - 0.42) / 0.45)),
  DROP = 0.94;
/** the page is turned: somebody lowers the lid on both of them */
export async function closeBox(F) {
  const { G } = F,
    look = G.view.look;
  await F.guard(
    F.tw.to(0.8, (e) => {
      look.fade = e;
    }),
  );
  G.world.setMood(3, 0);
  const b = (F.lidded = new Box(F));
  try {
    await F.guard(b.ready);
    const t0 = G.time.rt;
    G.cam.parallax = 0;
    G.cam.set(() => inside(G.time.rt - t0), 0);
    await F.guard(
      F.tw.to(1.2, (e) => {
        look.fade = 1 - e;
      }),
    );
    b.on = true;
    await F.wait(2.6);
    G.bus.emit('box:close', { dur: 6 });
    await F.guard(
      F.tw.to(6, (_, t) => {
        b.set(t < DROP ? lid(t) : lid(DROP) * (1 - ((t - DROP) / (1 - DROP)) ** 2));
      }),
    );
    G.bus.emit('box:shut', {});
    look.fade = 1;
    await F.wait(1.5);
  } finally {
    b.dispose();
    F.lidded = null;
    look.fade = 1;
  }
}
// how a hand lifts it: the latch, a finger's breadth at once (a strip of light, and it lies on the scarf), a moment to look, and up
const lift = (t) => 0.125 * E.out3(clamp(t / 0.07)) + 0.045 * smooth((t - 0.05) / 0.2) + 0.83 * smooth((t - 0.2) / 0.8);
/** The box is the waiting room, too. Whoever starts before the graphics card knows its work (world/warm.js, ui/warm.js) sees the lid go up at once; then the picture stands still, and behind it everything is made (F.hush says that it may).
 *  Whoever waits longer than a moment, or presses a key, sees the pawn walk his eight squares (ui/setting.js): the pieces are being set up, and here they lie. The world is made first (a fight must not stutter), then the
 *  interface; after GOOD seconds the world and the first words of a level are enough (cards that come a tenth of a second late once hurt nobody), and never longer than MOST */
const MOST = 13,
  GOOD = 7;
async function setUp(F, least) {
  const { G } = F,
    W = G.world.warm,
    U = G.ui.warm,
    world = () => !W || !!W.done || W.p === 1,
    made = () => world() && (U?.done ?? true),
    enough = () => world() && (!U || U.done || U.first);
  if (G.manual || G.query.has('nowarm') || made()) return false;
  const t0 = performance.now();
  let on = false;
  F.hush = true;
  try {
    for (;;) {
      const t = (performance.now() - t0) / 1000;
      if (G.manual || t > MOST || (enough() && (F.fast || t > GOOD)) || (made() && t > least)) break;
      on ||= t > 2.1 || F.fast;
      if (on) G.ui.setting?.(true, 1, Math.min(0.99, 0.7 * (world() ? 1 : W.p) + 0.3 * Math.max(U?.done ? 1 : (U?.p ?? 1), t / GOOD)));
      await F.guard(new Promise((r) => requestAnimationFrame(r)));
    }
    if (on) {
      G.ui.setting?.(true, 1, 1);
      await F.wait(0.55, { real: true });
    }
  } finally {
    F.hush = false;
    if (on) G.ui.setting?.(false);
  }
  return on;
}
/** The demo begins in the box: it is there in the very first picture (world.prepare), so that its lid is the first thing that moves. The table comes later, behind the open lid (world/warm.js) */
export function firstBox(G) {
  const b = (G.firstBox = new Box({ G }, 0));
  G.cam.set(inside(0), 0);
  G.view.look.fade = 1;
  return b;
}
/** ...and if the game goes somewhere else after all */
export function noBox(G) {
  const b = G.firstBox;
  if (!b) return;
  G.firstBox = null;
  b.dispose();
  G.view.look.fade = 0;
  G.world.setMood('title', 0);
}
/** until everything that was asked of the graphics card is done, and the picture really is on the screen (nobody waits for it, one only looks from time to time) */
async function drained(F, most = 3) {
  const gl = F.G.view.renderer?.getContext?.();
  if (!gl?.fenceSync || F.G.manual) return;
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
    t0 = performance.now();
  gl.flush();
  try {
    while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t0 < most * 1000)
      await F.guard(new Promise((r) => requestAnimationFrame(r)));
  } finally {
    gl.deleteSync(s);
  }
}
/** the very beginning: dark, a latch, and light falls on somebody with a green scarf */
export async function openBox(F) {
  const { G } = F,
    look = G.view.look,
    first = G.firstBox;
  G.firstBox = null;
  const mood = first ? 'title' : G.world.moodName;
  if (!first && look.fade < 0.98)
    await F.guard(
      F.tw.to(0.6, (e) => {
        look.fade = Math.max(look.fade, e);
      }),
    );
  look.fade = 1;
  G.world.setMood(3, 0);
  const b = (F.lidded = first || new Box(F, 0));
  try {
    await F.guard(b.ready);
    b.on = true;
    const cam = drift(G);
    G.cam.parallax = 0;
    G.cam.set(cam.view, 0);
    await F.wait(0.1);
    await drained(F);
    await F.wait(0.2);
    G.bus.emit('box:open', { dur: 4.4 });
    await F.wait(0.22);
    const all = G.manual || (G.world.warm?.done && G.ui.warm?.done);
    await F.guard(
      F.tw.to(4.4, (_, t) => {
        b.set(lift(t));
        if (!all && t > 0.72) cam.go = 0;
      }),
    );
    const waited = await setUp(F, 2.0);
    cam.go = 1;
    await F.wait(waited ? 0.5 : all ? 2.0 : 0.3);
    await F.guard(
      F.tw.to(0.7, (e) => {
        look.fade = e;
      }),
    );
  } finally {
    b.dispose();
    F.lidded = null;
    look.fade = 1;
    G.world.setMood(mood, 0);
  }
}
