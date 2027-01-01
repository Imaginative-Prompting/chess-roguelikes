// He writes the move down. After a fight the square bears what happened on it, "e×d5", "N×f7!", each in his own way: the pawn writes it with his spear
// (it is a fountain pen), the knight stamps it in, the bishop burns it, the rook drives it in with his fists, the queen cuts it.
//   const n = new Note(G); n.write(form, text, x, z); n.k = 0..1 (how much of it is there); n.update(dt); n.dispose()      x, z = world metres, middle of the text
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from '../fx/common.js';

const W = 1024,
  H = 384;
const NOTE_W = 4.4,
  NOTE_H = (NOTE_W * H) / W;
const MODE = { p: 0, n: 1, b: 2, r: 3, q: 4 },
  SIZE = { p: 1, n: 1.22, b: 1.12, r: 1.5, q: 1.15 }; // big hands write big
// red = the strokes, green = when it is their turn (0..1), blue = below 0.44 a soft halo around them (soot, light), 1 = a thin ring right around every stroke
export function drawNote(c, form, text) {
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.shadowBlur = 0;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = g.lineCap = 'round';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const pen = form === 'p',
    size = pen ? 250 : 218,
    fat = pen ? 10 : form === 'r' ? 16 : form === 'q' ? 8 : 8,
    gap = pen ? 6 : form === 'r' ? 18 : 10;
  let base = pen ? 268 : 262;
  g.font = `${size}px ${pen ? 'Hand' : 'Marcellus'}, Georgia, serif`;
  // letter by letter; the × is two strokes of its own
  const ch = [...text].map((t) => ({
      t,
      w: t === '×' ? size * (pen ? 0.36 : 0.62) : t === '–' ? size * 0.5 : t === '6' && pen ? size * 0.4 : g.measureText(t).width,
    })),
    room = W - 120;
  let all = ch.reduce((s, q) => s + q.w + gap, -gap),
    k = Math.min(1, room / all);
  if (pen) {
    let up = 0,
      dn = 0;
    for (const q of ch) {
      const m = g.measureText(q.t);
      up = Math.max(up, m.actualBoundingBoxAscent + 10);
      dn = Math.max(dn, m.actualBoundingBoxDescent + 10);
    }
    if (base + dn > H - 6) {
      k = Math.min(k, (H - 12) / (up + dn));
      base = Math.min(268, H - 6 - dn * k + 70 * (1 - k));
    }
  } // the tail of a g needs room
  g.setTransform(k, 0, 0, k, (W - all * k) / 2, (base - 70) * (1 - k));
  let x = 0;
  for (const q of ch) {
    q.x = x;
    x += q.w + gap;
  }
  c.half = ((all * k) / 2 / W) * NOTE_W;
  c.letters = ch.length;
  const cross = (q, part) => {
    const r = q.w * 0.4,
      cx = q.x + q.w / 2,
      cy = base - size * (pen ? 0.2 : 0.3),
      b = pen ? 0.12 : 0.05;
    g.beginPath();
    if (part !== 1) {
      g.moveTo(cx + r, cy - r);
      g.quadraticCurveTo(cx - r * b, cy + r * b, cx - r, cy + r);
    }
    if (part !== 0) {
      g.moveTo(cx - r, cy - r);
      g.quadraticCurveTo(cx + r * b, cy + r * b * 0.5, cx + r, cy + r);
    }
    g.stroke();
  };
  // the pen's own 6: in this handwriting it looks like 'lo'
  const six = (q) => {
    const p = (x, y) => [q.x + x * size, base + y * size];
    g.beginPath();
    g.moveTo(...p(0.375, -0.635));
    g.bezierCurveTo(...p(0.2, -0.6), ...p(0.035, -0.36), ...p(0.035, -0.165));
    g.bezierCurveTo(...p(0.035, 0.035), ...p(0.315, 0.035), ...p(0.325, -0.165));
    g.bezierCurveTo(...p(0.33, -0.33), ...p(0.12, -0.345), ...p(0.045, -0.15));
    g.stroke();
  };
  const draw = (col, w) => {
    g.fillStyle = g.strokeStyle = col;
    g.lineWidth = w;
    for (const q of ch) {
      if (q.t === '×') {
        g.lineWidth = w + size * (pen ? 0.035 : form === 'r' ? 0.07 : 0.045);
        cross(q);
        g.lineWidth = w;
      } else if (q.t === '6' && pen) {
        g.lineWidth = w + size * 0.052;
        six(q);
        g.lineWidth = w;
      } else if (q.t === '–') {
        g.lineWidth = w + size * 0.05;
        g.beginPath();
        g.moveTo(q.x + size * 0.08, base - size * 0.29);
        g.lineTo(q.x + q.w - size * 0.08, base - size * 0.29);
        g.stroke();
        g.lineWidth = w;
      } else {
        g.fillText(q.t, q.x, base);
        if (w > 0) g.strokeText(q.t, q.x, base);
      }
    }
  };
  draw('rgb(255,0,0)', fat);
  g.globalCompositeOperation = 'lighten';
  g.shadowColor = 'rgb(0,0,110)';
  g.shadowBlur = 34;
  draw('rgb(0,0,110)', fat + 9);
  g.shadowBlur = 0;
  draw('rgb(0,0,255)', fat + 8);
  // a knight's stamp has a frame, worn at one corner; the pen leaves drops
  if (form === 'n') {
    const m = 26;
    for (const [col, w] of [
      ['rgb(255,0,0)', 13],
      ['rgb(0,0,110)', 34],
      ['rgb(0,0,255)', 21],
    ]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.roundRect(-m * 2, base - size * 0.92, all + m * 4, size * 1.24, 38);
      g.stroke();
    }
  }
  if (pen) {
    const last = ch[ch.length - 1],
      X = last.x + last.w;
    for (const [dx, dy, r] of [
      [26, 6, 11],
      [48, -16, 6],
      [58, 14, 4],
      [-all - 26, 10, 9],
      [-all - 40, -8, 4],
      [39, 30, 4],
    ])
      for (const [c2, m] of [
        ['rgb(255,0,0)', 0],
        ['rgb(0,0,255)', 3],
      ]) {
        g.fillStyle = c2;
        g.beginPath();
        g.ellipse(X + dx, base + dy, r + m, r * 0.8 + m, 0.5, 0, 7);
        g.fill();
      }
  }
  g.globalCompositeOperation = 'lighter';
  // when
  const T = g.getTransform();
  if (pen || form === 'n' || form === 'b') {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const a = T.e - 60,
      b = T.e + all * k + 60,
      s = g.createLinearGradient(a, base * 1.0, b, base * 1.0 + (pen ? (b - a) * 0.1 : 0));
    s.addColorStop(0, 'rgb(0,0,0)');
    s.addColorStop(1, 'rgb(0,255,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
  } else if (form === 'r') {
    ch.forEach((q, i) => {
      const o = Math.min(i, ch.length - 1 - i);
      g.fillStyle = `rgb(0,${o ? 247 : 0},0)`;
      g.fillRect(q.x - gap / 2 - (i ? 0 : 80), -80, q.w + gap + (i === 0 || i === ch.length - 1 ? 80 : 0), H + 160);
    });
  } else {
    const q = ch.find((c2) => c2.t === '×') || ch[0],
      cx = q.x + q.w / 2;
    const s = g.createLinearGradient(cx, 0, cx + all, 0),
      s2 = g.createLinearGradient(cx, 0, cx - all, 0);
    for (const l of [s, s2]) {
      l.addColorStop(0, 'rgb(0,140,0)');
      l.addColorStop(1, 'rgb(0,255,0)');
    }
    g.fillStyle = s;
    g.fillRect(cx, -200, W * 2, H * 2);
    g.fillStyle = s2;
    g.fillRect(cx - W * 2, -200, W * 2, H * 2);
    if (q.t === '×') {
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(255,0,255)';
      g.fillRect(q.x - gap / 2, -200, q.w + gap, H * 2);
      g.globalCompositeOperation = 'lighter';
      const r = q.w * 0.4,
        cy = base - size * 0.3;
      for (const [part, x0, a, b] of [
        [0, cx + r, 0, 60],
        [1, cx - r, 70, 125],
      ]) {
        const l = g.createLinearGradient(x0, cy - r, 2 * cx - x0, cy + r);
        l.addColorStop(0, `rgb(0,${a},0)`);
        l.addColorStop(1, `rgb(0,${b},0)`);
        g.strokeStyle = l;
        g.lineWidth = size * 0.16;
        g.globalCompositeOperation = 'lighten';
        cross(q, part);
      }
    }
  }
  return c;
}

// one material for all of them, compiled while the menu is up; the notes share its program
const VERT = /* glsl */ `uniform vec4 uAt; uniform vec4 uP; uniform vec4 uQ; void main() { if ( uP.x <= -0.05 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; } vec2 q = position.xz * vec2( NOTEW, NOTEH ) * uQ.w; vec3 p = vec3( uAt.x + q.x * uAt.z - q.y * uAt.w, position.y * 1.3, uAt.y + q.x * uAt.w + q.y * uAt.z ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`;
const FRAG =
  DEPTH_GLSL +
  /* glsl */ `
uniform sampler2D tNote; uniform float uPale; uniform vec4 uAt; uniform vec4 uP; /* how far, seconds since, strength, way */ uniform vec4 uQ; /* how long it took, blindfold, seed, size */ uniform vec3 uAmb;
vec2 h2( vec2 p ) { return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ).x, h2( i + vec2( 1, 0 ) ).x, f.x ), mix( h2( i + vec2( 0, 1 ) ).x, h2( i + vec2( 1, 1 ) ).x, f.x ), f.y ); }
void main() {
  vec3 S = sceneP(); if ( S.y > 0.62 || S.y < -0.30 ) discard; if ( S.y > 0.18 && abs( normalize( cross( dFdx( S ), dFdy( S ) ) ).y ) < 0.92 ) discard; /* like gold leaf it lies over whatever is flat: a coin, a pencil */ vec2 q = S.xz - uAt.xy, p = vec2( q.x * uAt.z + q.y * uAt.w, - q.x * uAt.w + q.y * uAt.z ) / ( vec2( NOTEW, NOTEH ) * uQ.w ) + 0.5; if ( min( p.x, p.y ) < 0.0 || max( p.x, p.y ) > 1.0 ) discard;
  float a1 = n( S.xz * 5.0 + uQ.z ), a2 = n( S.xz * 26.0 + uQ.z ), way = uP.w; vec2 uv = vec2( p.x, 1.0 - p.y ) + ( vec2( a2, n( S.xz * 26.0 + 9.0 + uQ.z ) ) - 0.5 ) * 0.0035; vec3 T = texture2D( tNote, uv ).rgb;
  float when = way > 1.5 && way < 2.5 ? a1 * 0.7 + 0.3 * n( S.xz * 17.0 + uQ.z ) : way > 0.5 && way < 1.5 ? 0.0 : T.g, on = smoothstep( when - 0.015, when + 0.015, uP.x ), since = max( 0.0, uP.x - when ) * uQ.x + uP.y;
  float worn = way > 0.5 && way < 1.5 ? smoothstep( 0.80, 0.55, a1 * 0.62 + a2 * 0.38 ) : 1.0, ink = smoothstep( 0.34, 0.62, T.r + ( a2 - 0.5 ) * 0.22 ) * on * worn, soot = min( T.b / 0.431, 1.0 ), halo = soot * soot * on * ( 1.0 - ink );
  vec2 g = vec2( dFdx( T.r ), dFdy( T.r ) ); float gl = length( g ), lip = gl > 1e-4 ? dot( g / gl, vec2( 0.55, -0.83 ) ) * smoothstep( 0.03, 0.25, T.r ) * smoothstep( 1.0, 0.7, T.r ) : 0.0; lip *= on * worn;
  float hot = exp( - since * 2.6 ), warm = exp( - since * 0.55 ), quill = on * smoothstep( 0.10, 0.0, uP.x - when ) * step( uP.x, 1.0 ) * ( way < 0.5 || way > 3.5 ? 1.0 : 0.4 );
  vec3 V = normalize( uInvV[ 3 ].xyz - S ); float glit = pow( n( S.xz * 58.0 + V.xz * 7.0 ), 9.0 ) * 5.0, sheen = pow( max( 0.0, 1.0 - abs( dot( normalize( V.xz + 1e-4 ), vec2( 0.45, 0.89 ) ) - 0.4 - ( a1 - 0.5 ) * 0.7 ) ), 5.0 );
  float rim = smoothstep( 0.10, 0.62, soot ) * on * ( 1.0 - ink ); vec3 amb = uAmb / ( 1.0 + 2.2 * dot( uAmb, vec3( 0.3, 0.6, 0.1 ) ) );      // on a light floor the gold is darker, and every letter has a burnt edge
  vec3 gold = vec3( 1.0, 0.60, 0.17 ), fire = way > 1.5 && way < 2.5 ? vec3( 9.0, 2.4, 0.4 ) : vec3( 8.0, 4.4, 1.2 );
  vec3 col = gold * ink * ( amb * ( 0.80 + 1.1 * sheen + 1.5 * glit ) + 0.070 + 0.09 * warm ) + fire * ( ink * ( hot * 0.55 + quill * 1.6 ) + halo * hot * 0.10 ) + vec3( 1.0, 0.86, 0.62 ) * max( lip, 0.0 ) * ( uAmb * 0.8 + 0.02 );
  float a = clamp( ink * 0.95 + rim * 0.66 + max( - lip, 0.0 ) * 0.35, 0.0, 1.0 ); 
  if ( uPale > 0.5 ) {      // on a pale floor gold is lost: there the letters are burnt in, with a golden edge
    float edge = smoothstep( 0.58, 0.80, T.b ) * ( 1.0 - ink ) * on * worn, scorch = smoothstep( 0.0, 0.85, soot + ( a2 - 0.5 ) * 0.25 ) * on * worn * ( 1.0 - ink ) * ( 1.0 - edge ), crack = smoothstep( 0.055, 0.0, abs( a2 - 0.5 ) ) * smoothstep( 0.35, 0.65, a1 );      // embers glow on in the cracks
    vec3 coal = vec3( 0.012, 0.0072, 0.0050 ) * ( 0.35 + 1.4 * a2 * a2 ) * ( 0.5 + amb * 1.6 ), ember = vec3( 6.5, 1.25, 0.10 );
    col = coal * ink + vec3( 1.0, 0.54, 0.12 ) * edge * ( amb * ( 1.8 + 1.6 * sheen + 1.1 * glit ) + 0.08 + 0.12 * warm ) + ember * ( ink * ( hot * hot * 0.40 + crack * warm * 0.24 + quill * 1.3 ) + edge * hot * 0.25 ) + vec3( 1.0, 0.86, 0.62 ) * max( - lip, 0.0 ) * amb * 0.35;
    a = clamp( ink * 0.95 + edge * 0.92 + scorch * ( 0.55 + 0.25 * hot ), 0.0, 1.0 );
  }
  gl_FragColor = vec4( col, a ) * uP.z * ( 1.0 - 0.6 * uQ.y ) * smoothstep( 0.62, 0.50, S.y );
}`;
let geo = null,
  proto = null,
  share = null;
const sized = (s) => s.replaceAll('NOTEW', NOTE_W.toFixed(4)).replaceAll('NOTEH', NOTE_H.toFixed(4));
const material = (G) =>
  new THREE.ShaderMaterial({
    name: 'note',
    uniforms: {
      ...depthUniforms(G.view),
      tNote: { value: null },
      uPale: { value: 0 },
      uAt: { value: new THREE.Vector4(0, 0, 1, 0) },
      uP: { value: new THREE.Vector4(-1, 0, 1, 0) },
      uQ: { value: new THREE.Vector4(0.6, 0, 0, 1) },
      uAmb: share,
    },
    vertexShader: sized(VERT),
    fragmentShader: sized(FRAG),
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
// How pale is the floor where he writes? One pixel, drawn from the last picture (fifteen points under the line) and fetched without waiting for it: once per note, so the hand never changes in the middle of a word
let eye = null;
const PALE = 0.075;
function open(G) {
  const u = { tFloor: G.view.fxColor, uAt: { value: new THREE.Vector4() }, uS: { value: 1 }, uVP: { value: new THREE.Matrix4() } },
    scene = new THREE.Scene(),
    m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        name: 'noteEye',
        uniforms: u,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: sized(`uniform sampler2D tFloor; uniform vec4 uAt; uniform float uS; uniform mat4 uVP;
    void main() { float l = 0.0, w = 0.0; for ( int i = 0; i < 15; i ++ ) { vec2 q = vec2( float( i % 5 ) - 2.0, float( i / 5 ) - 1.0 ) * vec2( 0.17, 0.26 ) * vec2( NOTEW, NOTEH ) * uS; vec4 c = uVP * vec4( uAt.x + q.x * uAt.z - q.y * uAt.w, 0.02, uAt.y + q.x * uAt.w + q.y * uAt.z, 1.0 ); vec2 e = c.xy / c.w * 0.5 + 0.5;
      float on = step( 0.0, min( min( e.x, e.y ), min( 1.0 - e.x, 1.0 - e.y ) ) ); vec3 f = textureLod( tFloor, e, 0.0 ).rgb; f /= max( 1.0 - max( f.r, max( f.g, f.b ) ), 0.02 ); l += on * min( dot( f, vec3( 0.25, 0.65, 0.10 ) ), 1.0 ); w += on; } gl_FragColor = vec4( l / max( w, 1.0 ), step( 3.5, w ), 0.0, 1.0 ); }`),
      }),
    );
  m.frustumCulled = false;
  scene.add(m);
  eye = { u, scene, cam: new THREE.Camera(), rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) };
  // built and drawn once while the title stands, not in the moment he writes
  const R = G.view.renderer,
    into = (f) => {
      const old = R.getRenderTarget();
      R.setRenderTarget(eye.rt);
      try {
        return f();
      } finally {
        R.setRenderTarget(old);
      }
    };
  into(() => R.compileAsync(scene, eye.cam))
    .then(() => into(() => R.render(scene, eye.cam)))
    .catch(() => {});
}
async function look(G, n) {
  const R = G.view.renderer,
    { u, scene, cam, rt } = eye,
    c = G.view.camera,
    old = R.getRenderTarget(),
    px = new Uint8Array(4);
  n.looked = true;
  u.uAt.value.copy(n.u.uAt.value);
  u.uS.value = n.u.uQ.value.w;
  u.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  R.setRenderTarget(rt);
  R.render(scene, cam);
  const p = R.readRenderTargetPixelsAsync(rt, 0, 0, 1, 1, px);
  R.setRenderTarget(old);
  try {
    await p;
  } catch {
    return;
  }
  if (px[1] < 128) return;
  n.light = px[0] / 255;
  n.pale = n.light > PALE ? 1 : 0;
  if (n.rec) n.rec.pale = n.pale;
}
/** called once at the start: the fonts, and a sleeping twin that the warm-up draws */
export function readyNotes(G) {
  if (geo || !G.view?.fxScene) return;
  geo = new THREE.BoxGeometry(1, 1, 1);
  share = { value: new THREE.Color(0.1, 0.09, 0.08) };
  proto = new THREE.Mesh(geo, material(G));
  proto.visible = false;
  proto.frustumCulled = false;
  proto.name = 'note';
  proto.renderOrder = 0.1;
  G.view.fxScene.add(proto);
  open(G);
  if (document.fonts) for (const f of ['200px Hand', '200px Marcellus']) document.fonts.load(f, 'e×d5').catch(() => {});
}
export class Note {
  constructor(G) {
    this.G = G;
    this.k = -1;
    this.age = 0;
    this.a = 1;
    readyNotes(G);
    this.mesh = null;
  }
  /** way: whose hand (p n b r q); x z: world metres; dur: how long the writing takes */
  write(way, text, x, z, { dur = 0.6, k = 0, age = 0, a = 1, yaw = 0, pale = null, fit = 1 } = {}) {
    const c = drawNote(Object.assign(document.createElement('canvas'), { width: W, height: H }), way, text),
      t = (this.tex = new THREE.CanvasTexture(c));
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    const m = (this.mat = material(this.G)),
      u = (this.u = m.uniforms);
    u.tNote.value = t;
    u.uP.value.w = MODE[way] ?? 0;
    u.uQ.value.set(dur, 0, (text.charCodeAt(0) * 7.31 + text.length * 3.7) % 50, (SIZE[way] || 1) * fit);
    this.at = [x, z, yaw];
    Object.assign(this, {
      way,
      text,
      k,
      age,
      a,
      half: c.half * (SIZE[way] || 1) * fit,
      letters: c.letters,
      ox: 0,
      oz: 0,
      pale,
      looked: pale != null,
      light: null,
    });
    const o = (this.mesh = new THREE.Mesh(geo, m));
    o.frustumCulled = false;
    o.renderOrder = 0.1;
    o.name = 'note ' + text;
    this.G.view.fxScene.add(o);
    this.put();
    return this;
  }
  put() {
    const [x, z, y] = this.at;
    this.u.uAt.value.set(x, z, Math.cos(y), Math.sin(y));
  }
  update(dt) {
    if (!this.mesh) return;
    const u = this.u,
      P = u.uP.value;
    if (!this.looked && this.G.view.fxColor.value && !(this.G.view.blind > 0.5)) look(this.G, this);
    u.uPale.value = this.pale || 0;
    if (this.k >= 1) this.age += dt;
    P.x = this.k < 0 ? -1 : this.k >= 1 ? 1.1 : this.k;
    P.y = this.age;
    P.z = this.a;
    u.uQ.value.y = this.G.view.blind || 0;
    const A = this.G.fx?.P?.uAmb?.value;
    if (A) share.value.copy(A);
  }
  dispose() {
    lying.delete(this);
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mat.dispose();
    this.tex.dispose();
    this.mesh = null;
  }
}
// the lines that lie in this room from before (remains.js). Two that cross can't be read, neither of them: where he writes now, the old gold goes
export const lying = new Set();
const box = (n) => {
  const s = n.u.uQ.value.w,
    stamp = n.way === 'n'; // (his has a frame)
  return [n.half + (stamp ? 0.25 * s : 0), (stamp ? 0.6 : 0.42) * s];
};
function makeRoom(n) {
  const [w, h] = box(n);
  for (const o of lying) {
    const [w2, h2] = box(o);
    if (Math.abs(o.at[0] - n.at[0]) < w + w2 + 0.1 && Math.abs(o.at[1] - n.at[1]) < h + h2) o.wipe?.();
  }
}

// ---- what he writes. o: { square 'd5', from 'e4' | null, mine (he came), form, foe 'q', boss }, how: { hurt, left 0..1, brilliant }
export function moveText(o, how = {}) {
  if (o.boss) return '1–0';
  // somebody came to you, and fell: then the move that was played was his, and it gets the sign it deserves (S1)
  if (o.mine === false && o.foe && o.from)
    return (o.foe === 'p' ? o.from[0] : o.foe.toUpperCase()) + '×' + o.square + (!how.hurt ? '??' : how.left < 0.2 ? '?!' : '?');
  const f = o.form === 'p' ? (o.mine && o.from ? o.from[0] : '') : o.form.toUpperCase();
  return f + '×' + o.square + (how.brilliant ? '!!' : !how.hurt ? '!' : how.left < 0.2 ? '?!' : ''); // with a flash of genius, untouched, or by the skin of his teeth
}
let last = null; // the last one written in this room: whoever fell here carries it in his remains (remains.js), so it is still there when you come back
export const lastNote = (take = false) => {
    const n = last;
    if (take) last = null;
    return n;
  },
  freshNote = () => {
    last = null;
  };
/** his victory gesture, every frame while it runs: the letters come where and when his clip says (clips.js: note = [from, to, metres in front of him]) */
export function writeDown(A, ent, clip, dt) {
  const [t0, t1, d] = clip.note,
    t = ent.at,
    S = A.scale,
    G = A.G,
    n = A.note,
    r = A.root.position,
    o = A.root.parent?.position || r;
  if (!n) {
    if (!A.told || t > t0) return;
    const q = (A.note = new Note(G));
    q.write(A.kind, A.told, 0, 0, { dur: t1 - t0, k: -1 });
    const H0 = 5.4 + 1.05 * A.height,
      pad = A.kind === 'n' ? 0.3 : 0.04,
      fit = Math.min(1, (0.385 * H0) / (2 * (q.half + pad)));
    if (fit < 1) {
      q.u.uQ.value.w *= fit;
      q.half *= fit;
    } // in a moment the cards lie to the right of him (camera.js toHero): the line is never longer than the room beside them, and a long one begins further left
    const over = Math.max(0, q.half + pad - 0.168 * H0);
    const x = Math.max(-11.3 + q.half, Math.min(11.3 - q.half, r.x - over)),
      z = Math.min(r.z + d * S, 10.7);
    q.at = [o.x + x, o.z + z, 0];
    q.ox = -(x - r.x) / S;
    q.oz = -(z - r.z - d * S) / S;
    q.put();
    last = {
      way: q.way,
      text: q.text,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      ...(fit < 1 && { fit: Math.round(fit * 1000) / 1000 }),
    };
    q.rec = last;
    q.beat = 0;
    G.bus?.emit?.('actor', { t: 'note', way: q.way, text: q.text, x: q.at[0], z: q.at[1], dur: t1 - t0, wait: t0 - t, actor: A });
    return;
  }
  n.k = t < t0 ? -1 : Math.min(1, (t - t0) / (t1 - t0));
  if (n.k > 0 && !n.roomy) {
    n.roomy = true;
    makeRoom(n);
  }
  n.update(dt);
  if (!dt) return;
  const F = G.fx,
    [X, Z] = n.at;
  if (!F || G.view.blind > 0.6) return;
  const C = F.C,
    beat = (i, at) => n.beat === i && t >= at && ((n.beat = i + 1), true);
  if (n.way === 'p') {
    if (n.k > 0 && n.k < 1 && A.sockets.tip) {
      const s = A.sockets.tip.position,
        c = Math.cos(A.ry),
        q = Math.sin(A.ry),
        x = o.x + r.x + c * s.x + q * s.z,
        z = o.z + r.z - q * s.x + c * s.z;
      F.sparks(x, 0.06, z, { n: 2, power: 0.5, up: 0.35, dx: 0.4 });
      if (Math.random() < 0.3) F.embers(x, 0.1, z, { n: 1, r: 0.1, col: C.gold, up: 0.6, life: 0.8, size: 0.05 });
    }
    if (beat(0, 1.36)) {
      F.dust(o.x + r.x - 0.35, 0.1, o.z + r.z + 0.25, { n: 5, r: 0.5, a: 0.16, life: 0.7, size: 0.6 });
      G.cam?.shake?.(0.05);
      G.bus?.emit?.('actor', { t: 'notePlant', way: 'p', x: X, z: Z, actor: A });
    }
  } else if (n.way === 'n') {
    if (beat(0, t0)) {
      F.land(X, Z, 2, 2.2, C.gold);
      F.sparks(X, 0.2, Z, { n: 26, power: 2.2, up: 0.8 });
      F.embers(X, 0.2, Z, { n: 10, r: 1.6, col: C.gold, up: 1.6, life: 1.4, size: 0.07 });
      G.cam?.shake?.(0.3);
      G.input?.rumble?.(0.6, 0.4, 160);
    }
  } else if (n.way === 'b') {
    if (beat(0, t0)) {
      F.ring(X, Z, 2.6, C.ember, 0.5, 0.25);
      F.dustRing(o.x + r.x, o.z + r.z, 0.9, { n: 8, a: 0.14 });
      G.cam?.shake?.(0.14);
    }
    if (n.k > 0 && n.k < 1) {
      const x = X + (Math.random() - 0.5) * 2 * n.half;
      F.embers(x, 0.1, Z, { n: 1, r: 0.5, col: C.ember, up: 1.6, life: 1.6, size: 0.07 });
      if (Math.random() < 0.25) F.smoke(x, 0.1, Z, { n: 1, r: 0.4, a: 0.1, life: 1.6, up: 1.0, size: 0.5 });
    }
  } else if (n.way === 'r') {
    const hit = (x, k) => {
      F.dustRing(X + x, Z, 0.9 * k, { n: 10, a: 0.22 });
      F.debris('stone', X + x, 0.15, Z, { n: 5, power: 1.4, up: 1.1, spread: 0.4, size: 0.8 });
      F.sparks(X + x, 0.15, Z, { n: 12, power: 1.8, up: 0.7 });
    };
    if (beat(0, t0)) {
      hit(-n.half * 0.72, 1);
      hit(n.half * 0.72, 1);
      G.cam?.shake?.(0.34);
      G.input?.rumble?.(0.6, 0.3, 130);
    }
    if (beat(1, t1 - 0.01)) {
      hit(0, 1.4);
      F.ring(X, Z, 3, C.gold, 0.4, 0.12);
      G.cam?.shake?.(0.42);
      G.input?.rumble?.(0.8, 0.4, 180);
    }
  } else if (n.way === 'q') {
    const cut = (s) => {
      F.slash(X - n.half * 0.2, 0.25, Z, s * 0.8, 0, 0.5, 0.1, C.gold, 0.16, 0.8);
      F.sparks(X - n.half * 0.2, 0.1, Z, { n: 10, dx: s, power: 1.5, up: 0.5 });
      G.cam?.shake?.(0.08);
    };
    if (beat(0, t0 + 0.05)) cut(-1);
    if (beat(1, t0 + 0.24)) cut(1);
  }
}
