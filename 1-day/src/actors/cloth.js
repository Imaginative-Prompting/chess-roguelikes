// Everything woven. One material for capes and for the scarf: felt outside, silk inside, a gold hem, a chequered border.
// Skin lays a finer surface with folds through the few points that are simulated (cape.js).
import * as THREE from 'three';
import { attach } from '../render/patch.js';
import { noiseTexture, SEE, HOLE, YOU, FRONT } from './material.js';
import { MAXB } from './bands.js';
import { sayWay } from './motion.js';

const C = (h) => new THREE.Color(h);
// out, in, hem, the two colours of the border, rim light
const LOOK = {
  w: { out: 0xc7a873, in: 0x8d6a2c, hem: 0xf0c263, c1: 0xefe2c4, c2: 0x4a2c16, rim: [1, 0.8, 0.45, 0.42], fill: 0.36 }, // linen: green is only what the hero wears
  b: { out: 0xa31b1d, in: 0x4e0e13, hem: 0xc0913f, c1: 0xc0913f, c2: 0x150a09, rim: [1, 0.24, 0.12, 0.6], fill: 0.55 },
  old: { out: 0x5a231c, in: 0x33201a, hem: 0x3a2119, c1: 0x6a5a3c, c2: 0x1c0f0c, rim: [1, 0.34, 0.18, 0.42], fill: 0.46 },
  castle: { out: 0x6d1416, in: 0x2a1512, hem: 0xb98c3c, c1: 0xb98c3c, c2: 0x120a09, rim: [1, 0.26, 0.12, 0.6], fill: 0.5 },
  // the same scarf after a run on his spear: soot, sweat, and nobody washed it
  trophy: { out: 0x107050, in: 0x0c523c, hem: 0xa87f38, c1: 0xb0a68a, c2: 0x07281e, rim: [0.4, 0.9, 0.66, 0.34], fill: 0.5 },
  scarf: { out: 0x158a62, in: 0x0f7352, hem: 0xf6cd6c, c1: 0xf6ecd4, c2: 0x0b3f30, rim: [0.55, 1.0, 0.78, 0.42], fill: 0.55 },
};
const VERT = 'attribute vec4 aC; attribute float aO; varying vec4 vC; varying float vO;';
const FRAG = /* glsl */ `
  varying vec4 vC; varying float vO; // metres across, metres along, metres to the side edge, metres to the lower end; how deep it lies
  uniform sampler2D tAct; uniform vec3 uOut; uniform vec3 uIn; uniform vec3 uGold; uniform vec3 uC1; uniform vec3 uC2; uniform vec4 uHem; uniform vec4 uS; uniform vec4 uFx; uniform vec4 uGlow; uniform vec4 uRim; uniform float uFill; uniform vec4 uBn; uniform vec4 uDust; uniform vec4 uBand[ ${MAXB} ];
  #ifdef ACTOR_SEE
    uniform vec4 uSee; uniform vec4 uYou;
  #endif`;
const MAIN = /* glsl */ `
  #ifdef ACTOR_SEE
    ${HOLE}
  #endif
  vec3 sEmi = vec3( 0.0 ); float sAO = vO, sMetal = 0.0, sRough = 0.92;
  vec4 n1 = texture2D( tAct, vC.xy * uS.x * 1.7 ), n2 = texture2D( tAct, vC.xy * uS.x * 0.31 + 0.3 );
  if ( uS.y > 0.0 ) { float bite = ( n2.b * 0.8 + n1.b * 0.2 - 0.46 + 0.10 * sin( vC.x * uS.x * 31.0 ) ) * uS.y; float lw = vC.w > 15.0 ? vC.w - 20.0 : vC.w; if ( lw * uS.x < bite ) discard; if ( uS.z > 0.0 && n2.r * 0.55 + n1.b * 0.45 < 0.30 * uS.z ) discard; }
  float lo = vC.w; if ( uS.w > 0.0 ) { float q = abs( fract( vC.x / ( 2.0 * uS.w ) ) - 0.5 ) - 0.25; if ( q < 0.0 ) { lo = vC.w - uS.w; if ( lo < 0.0 ) discard; } lo = min( lo, vC.w < uS.w ? abs( q ) * 2.0 * uS.w : 9.0 ); } // embattled hem
  float eE = min( vC.z, vC.w > 15.0 ? 9.0 : lo ), aa = fwidth( eE ) + 1e-5;
  vec3 col = gl_FrontFacing ? uOut : uIn; col *= 0.60 + 0.62 * n1.a + 0.5 * ( n2.b - 0.5 ); if ( ! gl_FrontFacing ) { sRough = 0.62; sAO *= 0.72; }
  { float yb = vC.w - uHem.y; if ( uHem.z > 0.0 && yb > 0.0 && yb < 2.0 * uHem.z && vC.z > uHem.x ) { vec2 q = vec2( vC.x, yb ) / uHem.z, w = max( fwidth( q ), vec2( 0.01 ) ), i = 2.0 * ( abs( fract( ( q - 0.5 * w ) * 0.5 ) - 0.5 ) - abs( fract( ( q + 0.5 * w ) * 0.5 ) - 0.5 ) ) / w; col = mix( uC2, uC1, clamp( 0.5 - 0.5 * i.x * i.y, 0.0, 1.0 ) ) * ( 0.70 + 0.5 * n1.a ); } }
  if ( uBn.x > 0.0 && vC.w < 8.0 ) { // one woven stripe for every power
    float q = ( vC.w - uBn.z ) / uBn.y, i = floor( q ), f = q - i, w = fwidth( q ); if ( i >= 0.0 && i < uBn.x ) { vec4 B = uBand[ int( i ) ]; float k = smoothstep( 0.0, w + 0.03, f ) * ( 1.0 - smoothstep( uBn.w, uBn.w + w + 0.03, f ) ); col = mix( col, B.rgb * ( 0.60 + 0.62 * n1.a ), k ); sEmi += B.rgb * B.a * k * ( 0.42 + 0.16 * sin( uFx.w * 2.6 + i * 1.7 ) ); } }
  { float hem = 1.0 - smoothstep( uHem.x - aa * 0.5, uHem.x + aa * 0.5, eE ); float ln = uHem.w > 0.0 ? ( 1.0 - smoothstep( 0.0, uHem.w + aa, abs( vC.w - uHem.y - 2.0 * uHem.z - uHem.w ) ) ) * step( uHem.x, vC.z ) : 0.0; hem = max( hem, ln ); col = mix( col, uGold * ( 0.72 + 0.6 * n1.a ), hem ); sMetal = hem * 0.85; sRough = mix( sRough, 0.36, hem ); }
  if ( uS.z > 0.0 ) { col *= mix( 1.0, 0.30 + 0.95 * smoothstep( 0.30, 0.72, n2.b * 0.7 + n1.g * 0.1 + 0.3 * n1.b ), uS.z ); sMetal *= 1.0 - 0.6 * uS.z; } // dirt
  if ( uDust.w > 0.0 ) { float d = smoothstep( 0.0, 0.34, 0.92 - vC.y * uS.x * 0.62 + ( 1.0 - vO ) * 0.8 + ( n2.b - 0.5 ) * 1.1 + ( n1.b - 0.5 ) * 0.5 - ( 1.0 - uDust.w ) * 1.30 ); col = mix( col, uDust.rgb * ( 0.74 + 0.40 * n1.a ), d * 0.92 ); sMetal *= 1.0 - d; sRough = mix( sRough, 1.0, d ); } // flour (dust.js): thick at the shoulders and in the folds
  if ( uFx.y > 0.0 ) { col = mix( col, vec3( 0.21, 0.20, 0.185 ) * ( 0.55 + 0.9 * n2.b ), uFx.y ); sMetal *= 1.0 - uFx.y; }
  { float fz = pow( 1.0 - clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), 3.0 ); col *= 1.0 + 1.1 * fz; sEmi += col * uGlow.rgb * uGlow.a * 0.0; }
  if ( uGlow.a > 0.0 ) { float w = fract( vC.w * uS.x * 0.55 - uFx.w * 0.9 ); w = w * w * w; float fr = pow( 1.0 - clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), 2.0 ); sEmi += uGlow.rgb * uGlow.a * ( 0.20 + 1.5 * w * ( 0.4 + 0.6 * n1.a ) + 0.9 * fr ); }
  if ( uFx.x > 0.0 ) { // cloth smoulders away from its loose end
    float lw = vC.w > 15.0 ? 1.0 : clamp( vC.w * uS.x / 1.1, 0.0, 1.0 ), e = n1.b * 0.42 + n2.b * 0.26 + lw * 0.32 - uFx.x * 1.06 + 0.06; if ( e < 0.0 ) discard; float g = 1.0 - smoothstep( 0.0, 0.085, e ); col *= smoothstep( 0.02, 0.20, e ); sEmi *= smoothstep( 0.02, 0.20, e ); sEmi += mix( vec3( 1.0, 0.16, 0.02 ), vec3( 1.0, 0.46, 0.13 ), g ) * g * g * 1.25; }
  #ifdef ACTOR_SEE
    { ${FRONT} col *= 1.0 - 0.76 * behind; sEmi *= 1.0 - 0.60 * behind; sRough = mix( sRough, 1.0, 0.5 * behind ); }
  #endif
  diffuseColor.rgb = col * mix( 0.5, 1.0, vO );`;

/** a: {side:'w'|'b', look, merlon: metres, scarf, see, size: metres of the wearer / 1.75, hem:[edge, checks from, size of a check, line], torn 0..1} */
export function clothMaterial(G, a = {}) {
  const L = a.trophy ? LOOK.trophy : a.scarf ? LOOK.scarf : LOOK[a.look || a.side || 'w'],
    k = a.size || 1,
    h = a.hem || [0.016, 0.034, 0.03, 0.006];
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.name = 'cloth';
  m.defines = { ...(m.defines || {}), SURFACE_AO: 1, ...(a.see ? { ACTOR_SEE: 1 } : {}) };
  const u = {
    uWho: { value: a.scarf && !a.trophy ? 2 : 1 },
    tAct: { value: noiseTexture(G.view.renderer) },
    uOut: { value: C(L.out) },
    uIn: { value: C(L.in) },
    uGold: { value: C(L.hem) },
    uC1: { value: C(L.c1) },
    uC2: { value: C(L.c2) },
    uHem: { value: new THREE.Vector4(h[0] * k, h[1] * k, h[2] * k, h[3] * k) },
    uS: { value: new THREE.Vector4(1 / k, a.torn || 0, a.trophy ? 1 : a.dirt || 0, (a.merlon || 0) * k) },
    uFx: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGlow: { value: new THREE.Vector4(0.12, 1.0, 0.72, 0) },
    uRim: { value: new THREE.Vector4(...L.rim) },
    uFill: { value: L.fill },
    uBn: { value: new THREE.Vector4() },
    uDust: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBand: { value: Array.from({ length: MAXB }, () => new THREE.Vector4()) },
  };
  // the newest stripe sits right above the chequered end. len: of the ribbon, in metres
  if (a.bands?.length) {
    const B = a.bands,
      y0 = (h[1] + 2 * h[2] + 2 * h[3] + 0.02) * k,
      room = (a.len || 1) * 0.9 - y0;
    u.uBn.value.set(B.length, Math.min(0.078 * k, room / B.length), y0, 0.6);
    B.forEach((b, i) => u.uBand.value[B.length - 1 - i].set(...b));
  }
  if (a.see) {
    u.uSee = SEE;
    u.uYou = YOU;
  }
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    attach(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vO = aO;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG)
      .replace('#include <map_fragment>', MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( sRough + 0.12 * ( n1.r - 0.5 ), 0.06, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal; float surfaceAO = sAO;')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += sEmi;
        { vec3 V = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float nv = 1.0 - clamp( dot( normal, V ), 0.0, 1.0 ), e = smoothstep( 0.55, 1.0, nv );
          totalEmissiveRadiance += uRim.rgb * uRim.a * e * e * ( 0.35 + 0.65 * sAO ) * ( 1.0 - 0.7 * uFx.y ) + diffuseColor.rgb * uFill * ( 0.60 + 0.40 * dot( normal, up ) ) * sAO; }`,
      );
    sayWay(sh, 'cloth');
  };
  m.customProgramCacheKey = () => 'cloth' + (a.see ? 'K' : '');
  return m;
}

const _a = new THREE.Color(),
  _b = new THREE.Color();
/** the stolen scarf on its way home: k 0 = his trophy .. 1 = yours again */
export function cleanse(m, k) {
  const u = m.userData.u,
    A = LOOK.trophy,
    B = LOOK.scarf,
    mix = (q, a, b) => u[q].value.copy(_a.set(a)).lerp(_b.set(b), k);
  mix('uOut', A.out, B.out);
  mix('uIn', A.in, B.in);
  mix('uGold', A.hem, B.hem);
  mix('uC1', A.c1, B.c1);
  mix('uC2', A.c2, B.c2);
  u.uFill.value = A.fill + (B.fill - A.fill) * k;
  const r = u.uRim.value;
  r.set(
    A.rim[0] + (B.rim[0] - A.rim[0]) * k,
    A.rim[1] + (B.rim[1] - A.rim[1]) * k,
    A.rim[2] + (B.rim[2] - A.rim[2]) * k,
    A.rim[3] + (B.rim[3] - A.rim[3]) * k,
  );
  u.uS.value.z = 1 - k;
  u.uS.value.y = 0.42 * (1 - k);
}

const weights = (n, k) => {
  const R = (n - 1) * k + 1,
    i = new Int16Array(R * 4),
    w = new Float32Array(R * 4);
  for (let a = 0; a < R; a++) {
    let s = Math.floor(a / k);
    if (s > n - 2) s = n - 2;
    const t = a / k - s,
      t2 = t * t,
      t3 = t2 * t;
    w[a * 4] = -0.5 * t3 + t2 - 0.5 * t;
    w[a * 4 + 1] = 1.5 * t3 - 2.5 * t2 + 1;
    w[a * 4 + 2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
    w[a * 4 + 3] = 0.5 * t3 - 0.5 * t2;
    for (let q = 0; q < 4; q++) i[a * 4 + q] = Math.max(0, Math.min(n - 1, s - 1 + q));
  }
  return { R, i, w };
};

/** the visible surface of a cape: W x H simulated points -> a finer sheet with folds */
export class Skin {
  // o: {len, w0, w1 (metres, already scaled), folds, amp}
  constructor(W, H, o) {
    this.W = W;
    this.H = H;
    this.o = o;
    const U = (this.U = weights(W, o.su || 3)),
      V = (this.V = weights(H, o.sv || 2)),
      RW = U.R,
      RH = V.R,
      n = RW * RH;
    this.n = n;
    this.L = new Float32Array(W * H * 3);
    this.T = new Float32Array(RW * H * 3);
    this.B = new Float32Array(n * 3);
    this.row = new Float32Array(H);
    this.F = new Float32Array(n);
    this.G = new Float32Array(RH);
    const g = (this.g = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    const c = new Float32Array(n * 4),
      ao = new Float32Array(n),
      f = o.folds || 4.5;
    for (let b = 0; b < RH; b++) {
      const v = b / (RH - 1),
        w = o.w0 + (o.w1 - o.w0) * v;
      this.G[b] = Math.min(1, 0.22 + v * 1.5) * (0.75 + 0.25 * v);
      for (let a = 0; a < RW; a++) {
        const u = a / (RW - 1),
          i = b * RW + a,
          x = u * f + 0.13 + 0.16 * Math.sin(v * 2.6 + u * 2) + 0.1 * v;
        const s = Math.cos(x * 6.2832) * 0.68 + Math.cos(x * 2.9531 + 2.1) * 0.32;
        this.F[i] = Math.sign(s) * Math.pow(Math.abs(s), 0.85);
        c[i * 4] = (u - 0.5) * w;
        c[i * 4 + 1] = v * o.len;
        c[i * 4 + 2] = Math.min(u, 1 - u) * w;
        c[i * 4 + 3] = (1 - v) * o.len;
        ao[i] = (0.62 + 0.38 * Math.min(1, v * 5)) * (0.78 + 0.22 * this.F[i]);
      }
    }
    g.setAttribute('aC', new THREE.BufferAttribute(c, 4));
    g.setAttribute('aO', new THREE.BufferAttribute(ao, 1));
    const ix = [];
    for (let b = 0; b < RH - 1; b++)
      for (let a = 0; a < RW - 1; a++) {
        const i = b * RW + a;
        ix.push(i, i + RW, i + 1, i + 1, i + RW, i + RW + 1);
      }
    g.setIndex(ix);
  }
  // p: points in the room; r: where the wearer stands; c, s: his turn
  update(p, r, c, s) {
    const { W, H, U, V, L, T, B, F, G, o, row } = this,
      RW = U.R,
      RH = V.R;
    for (let i = 0, n = W * H * 3; i < n; i += 3) {
      const x = p[i] - r.x,
        z = p[i + 2] - r.z;
      L[i] = c * x - s * z;
      L[i + 1] = p[i + 1] - r.y;
      L[i + 2] = s * x + c * z;
    }
    for (let j = 0; j < H; j++) {
      let d = 0;
      for (let i = 1; i < W; i++) {
        const a = (j * W + i) * 3;
        d += Math.hypot(L[a] - L[a - 3], L[a + 1] - L[a - 2], L[a + 2] - L[a - 1]);
      }
      row[j] = d;
    }
    const ui = U.i,
      uw = U.w,
      vi = V.i,
      vw = V.w;
    for (let j = 0; j < H; j++)
      for (let a = 0; a < RW; a++) {
        const q = a * 4,
          A = (j * W + ui[q]) * 3,
          D = (j * W + ui[q + 1]) * 3,
          E = (j * W + ui[q + 2]) * 3,
          K = (j * W + ui[q + 3]) * 3,
          w0 = uw[q],
          w1 = uw[q + 1],
          w2 = uw[q + 2],
          w3 = uw[q + 3],
          t = (j * RW + a) * 3;
        T[t] = L[A] * w0 + L[D] * w1 + L[E] * w2 + L[K] * w3;
        T[t + 1] = L[A + 1] * w0 + L[D + 1] * w1 + L[E + 1] * w2 + L[K + 1] * w3;
        T[t + 2] = L[A + 2] * w0 + L[D + 2] * w1 + L[E + 2] * w2 + L[K + 2] * w3;
      }
    for (let b = 0; b < RH; b++) {
      const q = b * 4,
        A = vi[q] * RW,
        D = vi[q + 1] * RW,
        E = vi[q + 2] * RW,
        K = vi[q + 3] * RW,
        w0 = vw[q],
        w1 = vw[q + 1],
        w2 = vw[q + 2],
        w3 = vw[q + 3];
      for (let a = 0; a < RW; a++) {
        const t = (b * RW + a) * 3,
          i = (A + a) * 3,
          j = (D + a) * 3,
          k = (E + a) * 3,
          l = (K + a) * 3;
        B[t] = T[i] * w0 + T[j] * w1 + T[k] * w2 + T[l] * w3;
        B[t + 1] = T[i + 1] * w0 + T[j + 1] * w1 + T[k + 1] * w2 + T[l + 1] * w3;
        B[t + 2] = T[i + 2] * w0 + T[j + 2] * w1 + T[k + 2] * w2 + T[l + 2] * w3;
      }
    }
    // folds: deep where the cloth is pushed together, gone where it is pulled tight
    const P = this.pos.array,
      N = this.nor.array;
    this.normals(B, N);
    const lam = 1 / (o.folds || 4.5);
    for (let b = 0; b < RH; b++) {
      const j = Math.min(H - 1, b / (o.sv || 2)),
        j0 = Math.floor(j),
        f = j - j0,
        len = row[j0] + (row[Math.min(H - 1, j0 + 1)] - row[j0]) * f,
        w = o.w0 + (o.w1 - o.w0) * (b / (RH - 1)),
        sq = 1 - len / w;
      const am = w * lam * (0.085 + 0.42 * Math.sqrt(Math.max(0, Math.min(0.5, sq + 0.04)))) * G[b] * (o.amp ?? 1);
      for (let a = 0; a < RW; a++) {
        const i = b * RW + a,
          t = i * 3,
          d = F[i] * am;
        P[t] = B[t] + N[t] * d;
        P[t + 1] = B[t + 1] + N[t + 1] * d;
        P[t + 2] = B[t + 2] + N[t + 2] * d;
      }
    }
    this.normals(P, N);
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  normals(P, N) {
    const RW = this.U.R,
      RH = this.V.R;
    for (let b = 0; b < RH; b++)
      for (let a = 0; a < RW; a++) {
        const i = (b * RW + a) * 3,
          l = a ? i - 3 : i,
          r = a < RW - 1 ? i + 3 : i,
          u = b ? i - RW * 3 : i,
          d = b < RH - 1 ? i + RW * 3 : i;
        const x1 = P[r] - P[l],
          y1 = P[r + 1] - P[l + 1],
          z1 = P[r + 2] - P[l + 2],
          x2 = P[d] - P[u],
          y2 = P[d + 1] - P[u + 1],
          z2 = P[d + 2] - P[u + 2];
        const x = y2 * z1 - z2 * y1,
          y = z2 * x1 - x2 * z1,
          z = x2 * y1 - y2 * x1,
          k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        N[i] = x * k;
        N[i + 1] = y * k;
        N[i + 2] = z * k;
      }
  }
  dispose() {
    this.g.dispose();
  }
}
