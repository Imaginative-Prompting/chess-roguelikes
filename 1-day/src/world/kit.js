// The parts rooms are made of. Geometry is built once and shared; everything that stands around is instanced.
//   R.put('column', x, y, z, {ry, s, delay, h}) -> item     (one draw call per kind of part, however many there are)
import * as THREE from 'three';
import { at, merge, box, rbox, cyl, lathe, rough, FINIAL } from './geo.js';
import { clamp, ease } from '../core/math.js';
import { PARTS, partMats } from './parts.js';
import { PARTS2, partMats2 } from './parts2.js';
import { PARTS3, partMats3 } from './parts3.js';
import { PARTS4, partMats4 } from './parts4.js';
import { PARTS5, partMats5 } from './parts5.js';
import { statue, statueLow } from './blocks.js';

let K = null;
export function kit(G) {
  return K || (K = build(G));
}

const blank = () => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
function build(G) {
  // the same stone for things that fall over: the pattern turns with them
  const turns = (o, name) => ({ ...o, name, space: 'object', body: o.body.replaceAll('vWPos', 'P') });
  const blocksO = {
      name: 'wall',
      set: 'blocks',
      scale: 6,
      bump: 1.0,
      sets: { w: 'wear', s: 'ash' },
      uniforms: { uAge2: { value: new THREE.Vector3(1, 1, 1) }, uTone: { value: new THREE.Vector3(1, 1, 1) } },
      body: /* glsl */ `{ float g = surfTri( tA_w, tB_w, P / 17.0, N0, 0.0 ).col.b; float low = exp( - max( vWPos.y, 0.0 ) * 0.5 ); sCol *= mix( 1.0, 0.55 + 0.45 * ( 1.0 - g ), uAge2.x ); sCol *= mix( 1.0, 0.55, low * uAge2.x * 0.9 );
        float top = smoothstep( 0.55, 0.85, N0.y ) * uAge2.y; Surf a = surfTap( tA_s, tB_s, P.xz / 3.0, dFdx( P.xz ) / 3.0, dFdy( P.xz ) / 3.0 ); sCol = mix( sCol, a.col, top * smoothstep( 0.2, 0.7, a.h + g * 0.5 ) ); sAO = mix( 1.0, 0.75, low ); sCol *= uTone; }`,
    },
    carvedO = {
      name: 'carvedRoom',
      set: 'carved',
      scale: 3.0,
      bump: 0.9,
      sets: { w: 'wear' },
      uniforms: { uAge2: { value: new THREE.Vector3(1, 1, 1) }, uTone: { value: new THREE.Vector3(1, 1, 1) } },
      body: /* glsl */ `{ Surf w = surfTri( tA_w, tB_w, P / 7.0, N0, 0.0 ); float low = exp( - max( vWPos.y, 0.0 ) * 0.7 ); sCol *= 1.0 - uAge2.x * ( 0.5 * w.col.b + 0.7 * w.col.r * step( 0.4, w.ext ) ); sCol *= mix( 1.0, 0.6, low * uAge2.x ); sRough = clamp( sRough - ( 1.0 - uAge2.x ) * 0.18, 0.1, 1.0 ); sCol *= uTone; }`,
    };
  // who shares a program with whom (see families in materials.js). Alone: what is a whole wall (big on the screen, drawn as one mesh)
  const FALL = new Set(['wallF', 'carvedF', 'trimWoodF', 'interiorF']),
    LOOSE = new Set(['mini', 'bookObj']),
    ALONE = new Set(['wall', 'interior', 'boxWood']);
  const S = (o) => {
      const m = G.surface(
        G.query?.has?.('nofam') || ALONE.has(o.name)
          ? o
          : { ...o, family: FALL.has(o.name) ? 'fall' : LOOSE.has(o.name) ? 'loose' : 'room' },
      );
      if (o.name !== 'interior' && o.name !== 'boxWood') m.userData.inst = true;
      return m;
    },
    mats = {
      blocks: S(blocksO),
      carved: S(carvedO),
      blocksF: S(turns(blocksO, 'wallF')),
      carvedF: S(turns(carvedO, 'carvedF')),
      rock: S({ name: 'rock', set: 'rock', scale: 4.5, bump: 1 }),
      iron: S({ name: 'iron', set: 'iron', scale: 1.6, metalness: 0.85, bump: 0.9 }),
      timber: S({ name: 'timber', set: 'timber', scale: 2.4, bump: 1 }),
      timberV: S({ name: 'timberV', set: 'timber', scale: 2.4, bump: 1, swap: 'yxz' }),
      brass: S({ name: 'brassRoom', set: 'brass', scale: 1.6, metalness: 1, bump: 0.6 }),
      marble: S({ name: 'marbleRoom', set: 'marbleLight', scale: 3.5, bump: 0.4 }),
      marbleD: S({ name: 'marbleDRoom', set: 'marbleDark', scale: 3.5, bump: 0.4 }),
      wood: S({ name: 'woodRoom', set: 'walnut', scale: 2.6, bump: 0.7 }),
      coal: S({
        name: 'coal',
        set: 'rock',
        scale: 0.75,
        bump: 1.2,
        tint: 0x100d0b,
        uniforms: { uHot: { value: 1 } },
        body: /* glsl */ `{ float up = smoothstep( -0.1, 0.95, N0.y ), n = 0.5 + 0.5 * sin( gTime * 1.7 + P.x * 4.0 + P.z * 3.0 ), c = smoothstep( 0.55, 0.20, s.h ), k = clamp( ( 1.0 - up ) * 0.8 + c * ( 0.95 - 0.35 * up ), 0.0, 1.0 ); sCol = mix( sCol, vec3( 0.015, 0.0135, 0.0125 ), up * ( 1.0 - c ) * 0.6 ); sEmi = mix( vec3( 0.9, 0.07, 0.008 ), vec3( 1.0, 0.36, 0.08 ), k * k ) * k * k * ( 3.4 + 1.8 * n ) * uHot; }`,
      }), // it glows where the air gets to it: from underneath, between one and the next, in its cracks. What looks up is dark stone with a breath of ash: the fire's own lamp stands right above it, anything paler burns out to white (when the storm has blown the fire out one sees them bare)
      wax: new THREE.MeshStandardMaterial({
        color: 0xe9ddc2,
        roughness: 0.46,
        emissive: 0xffa560,
        emissiveIntensity: 0.045,
      }) /* (more, and redder, and a candle that has gone out stands there like pink plastic) */,
      red: S({ name: 'clothRed', set: 'cloth', scale: 1.5, tint: 0xa01f18, side: THREE.DoubleSide }),
      green: S({ name: 'clothGreen', set: 'cloth', scale: 1.5, tint: 0x1d4a34, side: THREE.DoubleSide }),
      book: S({ name: 'books', set: 'cloth', scale: 0.8, vertexColors: true }),
      paper: new THREE.MeshStandardMaterial({ color: 0xe2d6ba, roughness: 0.9, side: THREE.DoubleSide }),
      // ---- things that move: mapped in their own space
      woodO: S({ name: 'woodObj', set: 'walnut', scale: 1.7, bump: 0.6, space: 'object' }),
      boxwood: S({
        name: 'boxwoodObj',
        set: 'walnut',
        scale: 0.9,
        bump: 0.25,
        space: 'object',
        swap: 'yxz',
        body: /* glsl */ `{ float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); sCol = mix( vec3( 0.40, 0.235, 0.095 ), vec3( 0.66, 0.46, 0.235 ), smoothstep( 0.01, 0.11, l ) ); sRough = 0.30; }`,
      }),
      ebony: S({
        name: 'ebonyObj',
        set: 'walnut',
        scale: 0.9,
        bump: 0.25,
        space: 'object',
        swap: 'yxz',
        body: /* glsl */ `{ sCol = s.col * 0.20 + vec3( 0.006, 0.005, 0.005 ); sRough = 0.24; }`,
      }),
      bookLoose: S({
        name: 'bookObj',
        set: 'cloth',
        scale: 0.7,
        bump: 0.6,
        space: 'object',
        body: /* glsl */ `{ float sheet = step( abs( P.y ), 0.037 ) * max( step( 0.19, P.x ), step( 0.137, abs( P.z ) ) ); vec3 pg = vec3( 0.62, 0.53, 0.37 ) * ( 0.72 + 0.28 * sin( P.y * 900.0 ) ) * ( 0.85 + 0.15 * s.h );
      float gilt = step( abs( abs( P.x ) - 0.17 ), 0.006 ) + step( abs( abs( P.z ) - 0.12 ), 0.006 ); gilt *= step( 0.045, abs( P.y ) ) * step( abs( P.x ), 0.176 ) * step( abs( P.z ), 0.126 ); vec3 vc = vec3( 1.0 );
      #ifdef USE_COLOR
        vc = max( vColor.rgb, vec3( 0.02 ) );
      #endif
      sCol = mix( mix( sCol, vec3( 0.62, 0.42, 0.14 ) / vc, min( gilt, 1.0 ) * 0.85 ), pg / vc, sheet ); sRough = mix( sRough * 0.8, 0.35, gilt * 0.8 ); }`,
      }),
      // two faces, one player always has less time than the other. The little flag is about to fall
      clockO: S({
        name: 'clockObj',
        set: 'walnut',
        scale: 0.8,
        bump: 0.3,
        space: 'object',
        body: /* glsl */ `{ vec2 q = vec2( abs( P.x ) - 0.11, P.y ); float r = length( q ); if ( P.z > 0.07 && r < 0.092 ) { float a = atan( q.x, q.y ) / 6.2831853; float px = fwidth( r ); float t = smoothstep( 0.010 + px * 14.0, 0.0, abs( fract( a * 12.0 + 0.5 ) - 0.5 ) * 0.5 ) * step( 0.062, r ) * step( r, 0.080 ); float A = P.x > 0.0 ? 0.985 : 0.72; vec2 h = vec2( sin( A * 6.2831853 ), cos( A * 6.2831853 ) ); float al = dot( q, h ), ac = abs( dot( q, vec2( h.y, - h.x ) ) ); t = max( t, step( 0.0, al ) * step( al, 0.072 ) * smoothstep( 0.006 + px, 0.003, ac ) ); float B = P.x > 0.0 ? 0.30 : 0.31; h = vec2( sin( B * 6.2831853 ), cos( B * 6.2831853 ) ); al = dot( q, h ); ac = abs( dot( q, vec2( h.y, - h.x ) ) ); t = max( t, step( 0.0, al ) * step( al, 0.046 ) * smoothstep( 0.008 + px, 0.004, ac ) );
      sCol = mix( vec3( 0.74, 0.70, 0.60 ), vec3( 0.02 ), t ); if ( P.x > 0.0 && abs( q.x + 0.012 ) < 0.010 && q.y > 0.058 && q.y < 0.086 ) sCol = vec3( 0.6, 0.02, 0.01 ); sRough = 0.12; sN = vec3( 0.0, 0.0, 1.0 ); if ( r > 0.084 ) { sCol = vec3( 0.62, 0.42, 0.14 ); sMetal = 0.8; sRough = 0.3; } } }`,
      }),
      // a score sheet: two columns, somebody wrote the moves down in ink
      sheet: S({
        name: 'sheet',
        set: 'cloth',
        scale: 0.5,
        bump: 0.15,
        space: 'object',
        side: THREE.DoubleSide,
        body: /* glsl */ `{ vec2 q = P.xz / vec2( 0.17, 0.23 ); float px = max( fwidth( q.y ), 0.004 ); vec3 pc = vec3( 0.68, 0.62, 0.49 ) * ( 0.92 + 0.12 * s.h ); float rows = q.y * 11.0, rl = smoothstep( 0.5 - 0.06 - px * 6.0, 0.5 - 0.02, abs( fract( rows ) - 0.5 ) ); float body = step( - 0.72, q.y ) * step( abs( q.x ), 0.86 );
      float ln = body * max( rl, max( step( abs( q.x ), 0.012 ), step( abs( abs( q.x ) - 0.86 ), 0.012 ) ) ) * 0.35; vec2 g = vec2( q.x * 13.0, floor( rows ) ); float w = hash12( vec2( floor( g.x ), g.y ) + 3.0 ); float fy = fract( rows ) - 0.5; float ink = step( abs( fy + 0.16 * sin( g.x * 6.2831 * ( 1.0 + w ) + w * 9.0 ) ), 0.10 ) * step( 0.22, abs( fract( g.x * 0.15 + 0.1 ) - 0.5 ) ) * body * step( g.y, 6.0 + 3.0 * step( q.x, 0.0 ) );
      float head = step( abs( q.y + 0.84 ), 0.035 ) * step( abs( q.x ), 0.5 ); sCol = mix( pc, vec3( 0.03, 0.035, 0.10 ), clamp( ln + ink * 0.9 * ( 1.0 - smoothstep( 0.02, 0.09, px ) ) + ink * 0.35 * smoothstep( 0.02, 0.09, px ) + head * 0.8, 0.0, 0.95 ) ); sRough = 0.9; }`,
      }),
      ironO: S({ name: 'ironObj', set: 'iron', scale: 1.4, metalness: 0.85, bump: 0.9, space: 'object' }),
      brassO: S({ name: 'brassObj', set: 'brass', scale: 1.2, metalness: 1, bump: 0.6, space: 'object' }),
      timberO: S({ name: 'timberObj', set: 'timber', scale: 1.8, bump: 1, space: 'object' }),
      china: new THREE.MeshStandardMaterial({ name: 'china', color: 0xe4ddcf, roughness: 0.16 }),
      glass: new THREE.MeshStandardMaterial({ name: 'glass', color: 0x0d1d12, roughness: 0.07 }),
      apple: new THREE.MeshStandardMaterial({ name: 'apple', color: 0x9c1a10, roughness: 0.28 }),
      bone: S({ name: 'boneObj', set: 'carved', scale: 0.9, bump: 0.5, space: 'object', tint: 0xf2dfb4 }),
      shaving: new THREE.MeshStandardMaterial({ name: 'shaving', color: 0xd9a25c, roughness: 0.55, side: THREE.DoubleSide }),
    };
  // ---------------------------------------------------------------- geometry, made when first needed
  const flute = (g, n, depth, y0, y1) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      if (y < y0 || y > y1) continue;
      const a = Math.atan2(z, x),
        r = Math.hypot(x, z);
      if (r < 0.2) continue;
      const k = 1 - depth * Math.pow(Math.abs(Math.sin((a * n) / 2)), 0.7) * clamp((y - y0) * 5) * clamp((y1 - y) * 5);
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const shaft = (r, h, n = 20) => {
    const g = new THREE.CylinderGeometry(r * 0.86, r, h, n * 6, 6, true);
    g.translate(0, h / 2, 0);
    return flute(g, n, 0.075, 0.03, h - 0.03);
  };
  const capital = (r, y) => [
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
      y,
      0,
    ),
    at(rbox(r * 3.0, 0.26, r * 3.0, 0.03), 0, y + 0.72, 0),
  ];
  const base = (r) => [
    at(rbox(r * 2.9, 0.28, r * 2.9, 0.03), 0, 0.14, 0),
    at(
      lathe(
        [
          [r * 1.36, 0, 1],
          [r * 1.4, 0.1],
          [r * 1.36, 0.2, 1],
          [r * 1.18, 0.22],
          [r * 1.12, 0.3],
          [r * 1.18, 0.36, 1],
          [r * 1.22, 0.44],
          [r * 1.16, 0.52, 1],
          [r, 0.56],
        ],
        40,
        5,
      ),
      0,
      0.27,
      0,
    ),
  ];
  // what a column ends in when there is no roof to carry: a head, like a pawn's
  const finial = (r, y) =>
    at(
      lathe(
        FINIAL.map(([a, b, c]) => [a * r, b * r, c]),
        36,
        5,
      ),
      0,
      y,
      0,
    );
  const nz = (x, z, s) =>
    Math.sin(x * 5.1 + s) * Math.cos(z * 4.3 - s) * 0.5 + Math.sin((x + z) * 11 + s * 3) * 0.22 + Math.cos((x - z) * 19 + s) * 0.1;
  // a broken shaft: rings right up to the middle, so that the break is a surface and not a fan
  const broken = (r, h, seed) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(r * (1 - (0.12 * i) / 8), (h * i) / 8));
    for (const k of [0.8, 0.68, 0.52, 0.36, 0.2, 0.08, 0]) pts.push(new THREE.Vector2(r * k, h));
    const g = new THREE.LatheGeometry(pts, 80),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i);
      if (y > h * 0.55) {
        const k = (y - h * 0.55) / (h * 0.45);
        p.setY(i, y + k * (nz(x, z, seed) * 0.62 + x * 0.32 - (Math.hypot(x, z) < r * 0.75 ? 0.1 : 0)));
      }
    }
    return flute(g, 20, 0.075, 0.03, h * 0.7);
  };
  const chunk = (s, seed) => rough(at(new THREE.IcosahedronGeometry(s, 2), 0, 0, 0, 0, 0, 0, [1, 0.72, 0.86]), s * 0.75, 1.7 / s, seed);
  const books = (n, seed) => {
    let x = 0;
    const parts = [];
    const cols = [0x6e1f1a, 0x1f3b2c, 0x24304e, 0x7a5a24, 0x3b2a1c, 0x57231d, 0x20403e, 0x8a7448];
    const r = (i) => {
      const s = Math.sin(i * 91.7 + seed * 7.3) * 43758.5;
      return s - Math.floor(s);
    };
    for (let i = 0; i < n; i++) {
      const w = 0.045 + r(i) * 0.055,
        h = 0.27 + r(i + 50) * 0.13,
        d = 0.22 + r(i + 90) * 0.05;
      if (n > 1 && r(i + 200) < 0.06) {
        x += 0.1;
        continue;
      }
      const g = rbox(w * 0.94, h, d, 0.008, 1),
        c = new THREE.Color(cols[Math.floor(r(i + 300) * cols.length)]).multiplyScalar(0.7 + r(i + 12) * 0.7),
        a = new Float32Array(g.attributes.position.count * 3);
      for (let k = 0; k < a.length; k += 3) c.toArray(a, k);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      parts.push(at(g, x + w / 2, h / 2, 0, 0, 0, r(i + 7) < 0.12 ? 0.16 : 0));
      x += w + (r(i + 7) < 0.12 ? 0.06 : 0);
    }
    const g = merge(parts);
    g.translate(-x / 2, 0, 0);
    return g;
  };
  const make = {
    column: () => merge([...base(0.72), at(shaft(0.72, 5.0), 0, 0.8, 0), ...capital(0.72, 5.8), finial(0.72, 6.65)]),
    columnTall: () => merge([...base(0.8), at(shaft(0.8, 7.6), 0, 0.8, 0), ...capital(0.8, 8.4), finial(0.8, 9.25)]),
    columnWorn: () => merge([...base(0.72), at(broken(0.72, 5.1, 3.3), 0, 0.8, 0)]),
    columnTallWorn: () => merge([...base(0.8), at(broken(0.8, 7.4, 6.1), 0, 0.8, 0)]), // nothing rests on them any more
    columnHalf: () => merge([...base(0.72), at(broken(0.72, 2.4, 1.7), 0, 0.8, 0)]),
    stump: () => merge([...base(0.72), at(broken(0.72, 0.95, 4.2), 0, 0.8, 0)]),
    drum: () => {
      const g = broken(0.7, 1.5, 7.1);
      return at(g, 0, 0.7, 0.75, -Math.PI / 2, 0, 0);
    },
    drum2: () => at(broken(0.7, 2.6, 2.3), 0, 0.7, 1.3, -Math.PI / 2, 0, 0),
    capitalFallen: () => {
      const g = merge(capital(0.72, 0));
      return at(g, 0, 0.62, 0, 0.9, 0.3, 0.25);
    },
    brazier: () =>
      merge([
        lathe(
          [
            [0, 0.98],
            [0.32, 1.0],
            [0.62, 1.16],
            [0.8, 1.42],
            [0.84, 1.5],
            [0.9, 1.52],
            [0.9, 1.6],
            [0.8, 1.6],
            [0.74, 1.48],
            [0.5, 1.3],
            [0, 1.26],
          ],
          40,
          5,
        ),
        ...[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3 + 0.5;
          return at(
            rbox(0.09, 1.72, 0.09, 0.02, 1),
            Math.cos(a) * 0.62,
            0.8,
            Math.sin(a) * 0.62,
            Math.sin(a) * -0.32,
            0,
            Math.cos(a) * 0.32,
          );
        }),
        at(new THREE.TorusGeometry(0.46, 0.035, 8, 32), 0, 0.62, 0, Math.PI / 2),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i * Math.PI) / 4;
          return at(new THREE.ConeGeometry(0.05, 0.22, 8), Math.cos(a) * 0.86, 1.7, Math.sin(a) * 0.86);
        }),
      ]),
    coals: () =>
      merge(
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) =>
          at(
            chunk(0.17 + (i % 3) * 0.04, i + 3),
            Math.cos(i * 2.4) * 0.19 * Math.sqrt(i),
            1.46 + (i % 4) * 0.04,
            Math.sin(i * 2.4) * 0.19 * Math.sqrt(i),
          ),
        ),
      ),
    torch: () =>
      merge([
        at(cyl(0.05, 0.07, 0.95, 12), 0, 0.05, 0.36, 0.45),
        at(
          lathe(
            [
              [0.07, 0],
              [0.13, 0.05],
              [0.15, 0.2],
              [0.19, 0.3],
              [0.15, 0.31],
              [0.1, 0.18],
              [0, 0.15],
            ],
            20,
            4,
          ),
          0,
          0.45,
          0.56,
          0.45,
        ),
        at(rbox(0.26, 0.5, 0.06, 0.03), 0, -0.1, 0.03),
        at(new THREE.TorusGeometry(0.11, 0.022, 8, 20), 0, -0.12, 0.2, 0.45),
      ]),
    crate: () => {
      const p = [box(1.06, 1.06, 1.06)];
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          p.push(
            at(rbox(1.2, 0.14, 0.09, 0.015, 1), 0, t * 0.53, s * 0.56),
            at(rbox(0.09, 0.14, 1.2, 0.015, 1), s * 0.56, t * 0.53, 0),
            at(rbox(0.14, 1.2, 0.09, 0.015, 1), t * 0.53, 0, s * 0.56),
            at(rbox(0.09, 1.2, 0.14, 0.015, 1), s * 0.56, 0, t * 0.53),
          );
        }
      for (const s of [-1, 1])
        p.push(
          at(rbox(0.13, 1.36, 0.06, 0.01, 1), 0, 0, s * 0.555, 0, 0, 0.78),
          at(rbox(0.06, 1.36, 0.13, 0.01, 1), s * 0.555, 0, 0, 0.78),
        );
      return at(merge(p), 0, 0.6, 0);
    },
    barrel: () =>
      merge([
        lathe(
          [
            [0, 0.05],
            [0.4, 0.05],
            [0.42, 0, 1],
            [0.44, 0],
            [0.53, 0.35],
            [0.56, 0.62],
            [0.53, 0.9],
            [0.44, 1.25],
            [0.42, 1.25, 1],
            [0.4, 1.19],
            [0, 1.19],
          ],
          28,
          5,
        ),
      ]),
    hoops: () =>
      merge(
        [
          [0.16, 0.485],
          [0.42, 0.55],
          [0.82, 0.55],
          [1.08, 0.485],
        ].map(([y, r]) => at(new THREE.CylinderGeometry(r, r, 0.07, 28, 1, false), 0, y, 0)),
      ),
    urn: () =>
      lathe(
        [
          [0, 0],
          [0.34, 0, 1],
          [0.34, 0.06],
          [0.24, 0.12],
          [0.17, 0.22],
          [0.24, 0.3],
          [0.46, 0.62],
          [0.54, 0.95],
          [0.46, 1.22],
          [0.28, 1.36],
          [0.24, 1.46],
          [0.36, 1.56],
          [0.38, 1.6, 1],
          [0.3, 1.58],
          [0.2, 1.42],
          [0, 1.4],
        ],
        40,
        6,
      ),
    handles: () =>
      merge(
        [-1, 1].map((s) =>
          at(new THREE.TorusGeometry(0.24, 0.035, 10, 24, Math.PI * 1.25), s * 0.46, 1.16, 0, 0, 0, s > 0 ? -1.2 : Math.PI - 0.7),
        ),
      ),
    rubble: () => {
      const p = [];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.399,
          r = 0.28 * Math.sqrt(i) * 1.15;
        p.push(
          at(
            chunk(0.16 + ((i * 7) % 5) * 0.06 * (1.4 - i / 16), i + 11),
            Math.cos(a) * r,
            0.12 + Math.max(0, 0.5 - r * 0.45),
            Math.sin(a) * r,
            i,
            i * 2,
            0,
          ),
        );
      }
      return merge(p);
    },
    boulder: () => at(chunk(0.8, 31), 0, 0.42, 0),
    block: () => {
      const g = rough(rbox(1.5, 0.72, 0.8, 0.07, 3), 0.05, 2.2, 5);
      return at(g, 0, 0.36, 0);
    },
    blockHalf: () => at(rough(rbox(0.8, 0.7, 0.78, 0.09, 3), 0.09, 2.6, 9), 0, 0.35, 0),
    pedestal: () =>
      merge([
        at(rbox(1.7, 0.3, 1.7, 0.04), 0, 0.15, 0),
        at(rbox(1.3, 1.1, 1.3, 0.03), 0, 0.85, 0),
        at(rbox(1.62, 0.22, 1.62, 0.05), 0, 1.5, 0),
      ]),
    candelabrum: () =>
      merge([
        lathe(
          [
            [0, 0],
            [0.36, 0, 1],
            [0.38, 0.05],
            [0.2, 0.12],
            [0.08, 0.2],
            [0.06, 0.8],
            [0.12, 0.9],
            [0.05, 1.0],
            [0.045, 1.7],
            [0.1, 1.8],
            [0.05, 1.9],
            [0, 1.95],
          ],
          24,
          5,
        ),
        ...[0, 1, 2, 3].map((i) => {
          const c = new THREE.TorusGeometry(0.3, 0.026, 8, 20, Math.PI);
          return at(c, Math.cos((i * Math.PI) / 2) * 0.3, 1.72, Math.sin((i * Math.PI) / 2) * 0.3, Math.PI, (-i * Math.PI) / 2, 0);
        }),
        ...[0, 1, 2, 3].map((i) =>
          at(
            lathe(
              [
                [0, 0],
                [0.09, 0.02],
                [0.1, 0.06],
                [0.06, 0.05],
                [0, 0.05],
              ],
              16,
              3,
            ),
            Math.cos((i * Math.PI) / 2) * 0.6,
            1.72,
            Math.sin((i * Math.PI) / 2) * 0.6,
          ),
        ),
        at(
          lathe(
            [
              [0, 0],
              [0.09, 0.02],
              [0.1, 0.06],
              [0.06, 0.05],
              [0, 0.05],
            ],
            16,
            3,
          ),
          0,
          1.93,
          0,
        ),
      ]),
    candles: () =>
      merge([
        ...[0, 1, 2, 3].map((i) =>
          at(
            cyl(0.045, 0.043, 0.26 + (i % 3) * 0.05, 12),
            Math.cos((i * Math.PI) / 2) * 0.6,
            1.89 + (i % 3) * 0.025,
            Math.sin((i * Math.PI) / 2) * 0.6,
          ),
        ),
        at(cyl(0.045, 0.043, 0.3, 12), 0, 2.12, 0),
      ]),
    candleFloor: () =>
      merge(
        [
          [0, 0, 0.42, 0.1],
          [0.24, 0.1, 0.28, 0.08],
          [-0.2, 0.16, 0.2, 0.09],
          [0.05, -0.24, 0.32, 0.075],
          [-0.18, -0.12, 0.13, 0.1],
        ].map(([x, z, h, r]) =>
          at(
            lathe(
              [
                [0, 0],
                [r * 1.5, 0],
                [r * 1.2, 0.025],
                [r, 0.06],
                [r * 0.96, h - 0.02],
                [r * 0.7, h],
                [0, h - 0.03],
              ],
              16,
              3,
            ),
            x,
            0,
            z,
          ),
        ),
      ),
    shelf: () => {
      const p = [
        at(rbox(2.8, 0.12, 0.55, 0.02), 0, 0.06, 0),
        at(rbox(2.9, 0.16, 0.62, 0.03), 0, 3.12, 0),
        at(box(2.7, 3.0, 0.05), 0, 1.55, -0.24),
      ];
      for (const x of [-1.36, 0, 1.36]) p.push(at(rbox(0.09, 3.0, 0.5, 0.015), x, 1.55, 0));
      for (let i = 1; i < 6; i++) p.push(at(rbox(2.7, 0.05, 0.48, 0.01), 0, 0.1 + i * 0.5, 0));
      return merge(p);
    },
    bookPile: () =>
      mergeC(
        [0, 1, 2, 3, 4, 5]
          .map((i) => at(books(1, i * 5 + 2), 0, 0, 0, 0, 0, Math.PI / 2, 1.25))
          .map((g, i) => at(g, (i % 3) * 0.03, 0.06 + i * 0.085, (i % 2) * 0.04, 0, i * 0.7, 0)),
      ),
    table: () =>
      merge([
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
        at(
          lathe(
            [
              [0, 0],
              [0.3, 0, 1],
              [0.3, 0.04],
              [0.08, 0.1],
              [0.055, 0.4],
              [0.08, 0.76],
              [0.2, 0.85],
              [0, 0.86],
            ],
            24,
            5,
          ),
          0,
          0,
          0,
        ),
      ]),
    chair: () =>
      merge([
        at(rbox(0.56, 0.07, 0.54, 0.02), 0, 0.5, 0),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => at(rbox(0.055, b < 0 ? 1.24 : 0.5, 0.055, 0.01, 1), a * 0.24, b < 0 ? 0.62 : 0.25, b * 0.23)),
        at(rbox(0.5, 0.11, 0.04, 0.015), 0, 1.16, -0.23),
        at(rbox(0.5, 0.07, 0.03, 0.015), 0, 0.94, -0.23),
        ...[-0.14, 0, 0.14].map((x) => at(rbox(0.05, 0.6, 0.025, 0.01, 1), x, 0.82, -0.23)),
      ]),
    bars: () => {
      const p = [
        at(rbox(4.2, 0.14, 0.16, 0.02), 0, 0.12, 0),
        at(rbox(4.2, 0.12, 0.12, 0.02), 0, 2.2, 0),
        at(rbox(4.2, 0.14, 0.16, 0.02), 0, 4.2, 0),
      ];
      for (let i = 0; i < 13; i++)
        p.push(
          at(cyl(0.045, 0.045, 4.5, 10), -1.98 + i * 0.33, 2.25, 0),
          at(new THREE.ConeGeometry(0.08, 0.26, 8), -1.98 + i * 0.33, 4.62, 0),
        );
      return merge(p);
    },
    chain: () => {
      const p = [];
      for (let i = 0; i < 22; i++)
        p.push(at(new THREE.TorusGeometry(0.075, 0.02, 6, 12), 0, -i * 0.115, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, [0.7, 1, 1]));
      return merge(p);
    },
    bannerPole: () =>
      merge([
        at(cyl(0.045, 0.045, 2.5, 12), 0, 0, 0, 0, 0, Math.PI / 2),
        ...[-1, 1].map((s) => at(new THREE.SphereGeometry(0.09, 12, 10), s * 1.28, 0, 0)),
      ]),
    rail: () => {
      const p = [at(rbox(3.0, 0.18, 0.62, 0.04), 0, 0.09, 0), at(rbox(3.0, 0.16, 0.54, 0.05), 0, 0.98, 0)];
      for (let i = 0; i < 6; i++)
        p.push(
          at(
            lathe(
              [
                [0.09, 0],
                [0.1, 0.05, 1],
                [0.06, 0.08],
                [0.115, 0.26],
                [0.05, 0.48],
                [0.085, 0.56, 1],
                [0.1, 0.62],
                [0.1, 0.72],
              ],
              14,
              4,
            ),
            -1.25 + i * 0.5,
            0.18,
            0,
          ),
        );
      return merge(p);
    },
    post: () =>
      merge([
        at(rbox(0.8, 1.3, 0.8, 0.04), 0, 0.65, 0),
        at(rbox(0.96, 0.16, 0.96, 0.04), 0, 1.36, 0),
        at(new THREE.SphereGeometry(0.3, 24, 16), 0, 1.7, 0),
      ]),
    step: () => at(rbox(4, 0.32, 1.3, 0.05), 0, 0.16, 0),
  };
  function mergeC(list) {
    const l = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0;
    for (const g of l) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      col = new Float32Array(n * 3);
    let o = 0;
    for (const g of l) {
      pos.set(g.attributes.position.array, o);
      nor.set(g.attributes.normal.array, o);
      if (g.attributes.color) col.set(g.attributes.color.array, o);
      else col.fill(1, o, o + g.attributes.position.array.length);
      o += g.attributes.position.array.length;
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    r.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return r;
  }
  const cache = {};
  const geo = (k) => {
    if (cache[k]) return cache[k];
    const g = make[k]();
    if (!g.userData.standIn) cache[k] = g;
    return g;
  }; // (a statue that has not been loaded yet is a block of wood for this one room, not for ever)
  const matOf = {
    column: 'carved',
    columnTall: 'carved',
    columnWorn: 'carved',
    columnTallWorn: 'carved',
    columnHalf: 'carved',
    stump: 'carved',
    drum: 'carved',
    drum2: 'carved',
    capitalFallen: 'carved',
    brazier: 'iron',
    coals: 'coal',
    torch: 'iron',
    crate: 'timber',
    barrel: 'timber',
    hoops: 'iron',
    urn: 'marble',
    handles: 'brass',
    rubble: 'rock',
    boulder: 'rock',
    block: 'carved',
    blockHalf: 'carved',
    pedestal: 'carved',
    candelabrum: 'brass',
    candles: 'wax',
    candleFloor: 'wax',
    shelf: 'wood',
    bookPile: 'book',
    table: 'marble',
    chair: 'wood',
    bars: 'iron',
    chain: 'iron',
    bannerPole: 'brass',
    rail: 'carved',
    post: 'carved',
    step: 'carved',
  };

  Object.assign(mats, partMats(S, G), partMats2(S, G), partMats3(S, G), partMats4(S, G), partMats5(S, G), {
    print: new THREE.MeshStandardMaterial({ name: 'print', map: blank(), roughness: 0.6 }),
    screen: new THREE.MeshStandardMaterial({ name: 'screen', color: 0x000000, emissive: 0xffffff, emissiveMap: blank(), roughness: 0.25 }),
  });
  // china, wax, apples: only a colour. They are branches of the same program too
  if (!G.query?.has?.('nofam'))
    for (const k in mats) {
      const m = mats[k];
      if (m.userData.u || m.map || m.emissiveMap || m.transparent) continue;
      mats[k] = S({
        name: m.name || k,
        bare: true,
        color: m.color,
        roughness: m.roughness,
        metalness: m.metalness,
        side: m.side,
        vertexColors: m.vertexColors,
        params: { emissive: m.emissive, emissiveIntensity: m.emissiveIntensity },
        ...(m.flatShading ? { body: 'sN = normalize( cross( dFdx( vWPos ), dFdy( vWPos ) ) );' } : {}),
      });
    }
  for (const k in mats) if (k !== 'blocks' && k !== 'interior') (mats[k].defines ||= {}).ROOM_CUT = 1;
  for (const L of [PARTS, PARTS2, PARTS3, PARTS4, PARTS5])
    for (const n in L) {
      matOf[n] = L[n][0];
      make[n] = L[n][1];
    }
  for (const k of 'pnbrqk') {
    matOf['st_' + k] = 'marble';
    make['st_' + k] = () => statue(k);
    matOf['sl_' + k] = 'marble';
    make['sl_' + k] = () => statueLow(k).clone();
  }

  // ---------------------------------------------------------------- walls
  /** w: length, h: height, open: [{u, w, h, sill}] arches, ruin 0..1. The wall stands on y=0, its inner face at z=0, the body behind it (-z) */
  function wall({ len = 30, h = 9, open = [], ruin = 0, depth = 1.35, rng }) {
    const step = 0.75,
      n = Math.round(len / step),
      top = [];
    let lvl = h,
      run = 0;
    for (let i = 0; i < n; i++) {
      if (run <= 0) {
        run = 1 + Math.floor(rng() * 4);
        const cut = Math.pow(rng(), 1.6) * ruin;
        lvl = Math.max(0.75, Math.round((h * (1 - cut * 0.95)) / 0.75) * 0.75);
      }
      run--;
      top.push(ruin > 0 ? lvl : h);
    }
    const holes = [];
    for (const o of open) {
      const a = Math.floor((o.u - o.w / 2 - 0.5 + len / 2) / step),
        b = Math.ceil((o.u + o.w / 2 + 0.5 + len / 2) / step);
      let mn = 99;
      for (let i = Math.max(0, a); i < Math.min(n, b); i++) mn = Math.min(mn, top[i]);
      const need = o.sill + o.h + 0.9;
      if (mn < need) {
        if (rng() < 0.45 * ruin && o.sill > 0.8) {
          for (let i = Math.max(0, a); i < Math.min(n, b); i++) top[i] = Math.max(0.75, Math.min(top[i], o.sill - 0.2 + (i % 3) * 0.4));
          continue;
        }
        for (let i = Math.max(0, a); i < Math.min(n, b); i++) top[i] = Math.max(top[i], need);
      }
      holes.push(o);
    }
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0);
    const doors = holes.filter((o) => o.sill <= 0).sort((p, q) => p.u - q.u);
    for (const o of doors) {
      s.lineTo(o.u - o.w / 2, 0);
      s.lineTo(o.u - o.w / 2, o.h - o.w / 2);
      s.absarc(o.u, o.h - o.w / 2, o.w / 2, Math.PI, 0, true);
      s.lineTo(o.u + o.w / 2, 0);
    }
    s.lineTo(len / 2, 0);
    for (let i = n - 1; i >= 0; i--) {
      const x1 = -len / 2 + (i + 1) * step,
        x0 = x1 - step,
        j = ruin > 0 ? (rng() - 0.5) * 0.14 : 0;
      s.lineTo(x1, top[i] + j);
      s.lineTo(x0, top[i] - j);
    }
    s.closePath();
    for (const o of holes)
      if (o.sill > 0) {
        const q = new THREE.Path();
        q.moveTo(o.u - o.w / 2, o.sill);
        q.lineTo(o.u + o.w / 2, o.sill);
        q.lineTo(o.u + o.w / 2, o.sill + o.h - o.w / 2);
        q.absarc(o.u, o.sill + o.h - o.w / 2, o.w / 2, 0, Math.PI, false);
        q.closePath();
        s.holes.push(q);
      }
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelOffset: -0.05,
      bevelSegments: 1,
      curveSegments: 14,
    });
    g.translate(0, 0, -depth);
    // carved surrounds and the plinth
    const trim = [];
    const surround = (o) => {
      const a = o.w / 2,
        b = a + 0.34,
        y0 = Math.max(o.sill, 0),
        y1 = o.sill + o.h - a,
        t = new THREE.Shape();
      t.moveTo(o.u - b, y0);
      t.lineTo(o.u - a, y0);
      t.lineTo(o.u - a, y1);
      t.absarc(o.u, y1, a, Math.PI, 0, true);
      t.lineTo(o.u + a, y0);
      t.lineTo(o.u + b, y0);
      t.lineTo(o.u + b, y1);
      t.absarc(o.u, y1, b, 0, Math.PI, false);
      t.closePath();
      const e = new THREE.ExtrudeGeometry(t, {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 2,
        curveSegments: 14,
      });
      trim.push(e);
      if (o.sill > 0) trim.push(at(rbox(o.w + 1.1, 0.24, 0.62, 0.05), o.u, o.sill - 0.08, 0.02));
      trim.push(at(rbox(0.5, 0.7, 0.42, 0.05), o.u, y1 + a + 0.14, 0.1));
    };
    holes.forEach(surround);
    const seg = [];
    let u = -len / 2;
    for (const o of doors) {
      if (o.u - o.w / 2 - 0.36 > u) seg.push([u, o.u - o.w / 2 - 0.36]);
      u = o.u + o.w / 2 + 0.36;
    }
    seg.push([u, len / 2]);
    for (const [a, b] of seg)
      if (b - a > 0.3) {
        trim.push(at(rbox(b - a, 0.62, 0.3, 0.04), (a + b) / 2, 0.31, 0.06), at(rbox(b - a, 0.14, 0.4, 0.05), (a + b) / 2, 0.66, 0.06));
      }
    if (ruin <= 0) trim.push(at(rbox(len, 0.4, 0.55, 0.06), 0, h - 0.2, 0.12), at(rbox(len, 0.22, 0.85, 0.06), 0, h + 0.1, 0.16));
    return { body: g, trim: merge(trim), holes, top, step };
  }

  // ---------------------------------------------------------------- instancing
  const M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    V = new THREE.Vector3(),
    SC = new THREE.Vector3();
  function room(R) {
    const batches = new Map();
    R.put = (key, x, y, z, { ry = 0, rx = 0, rz = 0, s = 1, delay = 0.35 + R.rng() * 0.5, h = 3, mat, cast = true } = {}) => {
      const id = key + '|' + (mat || matOf[key]);
      let b = batches.get(id);
      if (!b) batches.set(id, (b = { key, mat: mats[mat || matOf[key]], items: [], cast }));
      const it = { x, y, z, rx, ry, rz, s, delay, h, on: true, sh: 0, sx: 0, sz: 0, b };
      b.items.push(it);
      return it;
    };
    R.finish = () => {
      for (const b of batches.values()) {
        const m = new THREE.InstancedMesh(geo(b.key), b.mat, b.items.length);
        m.castShadow = b.cast;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.userData.key = b.key;
        b.mesh = m;
        R.group.add(m);
        b.dirty = true;
      }
      // (what isn't there, the broken column of one that still stands, costs nothing: only what is there is drawn)
      const place = (b, g) => {
        let n = 0;
        for (const it of b.items) {
          const t = it.on ? clamp((g * 1.45 - it.delay * 0.45 - 0.06) / 0.94) : 0,
            e = ease.out3(t);
          if (t <= 0) continue;
          M.compose(
            V.set(
              it.x + it.sx,
              it.y - (1 - e) * (it.h + 0.3) + R.lift * t - (R.sunk ? R.sunk(it.x, it.z) * (it.h + 0.3 + Math.max(0, it.y)) : 0),
              it.z + it.sz,
            ),
            Q.setFromEuler(E.set(it.rx + it.sz * 0.4, it.ry, it.rz - it.sx * 0.4)),
            typeof it.s === 'number' ? SC.set(it.s, it.s, it.s) : SC.set(...it.s),
          );
          b.mesh.setMatrixAt(n++, M);
        }
        b.mesh.count = n;
        b.mesh.visible = n > 0;
        b.mesh.instanceMatrix.needsUpdate = true;
        b.dirty = false;
      };
      let last = -1;
      R.replace = (g) => {
        for (const b of batches.values()) place(b, g);
        last = g;
      };
      R.anim.push((dt, g) => {
        for (const b of batches.values()) {
          for (const it of b.items)
            if (it.sh > 0) {
              it.sh = Math.max(0, it.sh - dt * 3.2);
              const a = it.sh * it.sh * 0.1;
              it.sx = Math.sin(it.sh * 70) * a;
              it.sz = Math.cos(it.sh * 57) * a;
              b.dirty = true;
            }
          if (b.dirty || g !== last) place(b, g);
        }
        last = g;
      });
      for (const b of batches.values()) place(b, 0);
    };
  }
  const floorGeo = new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2);
  return { mats, geo, wall, room, floorGeo, make, matOf };
}
