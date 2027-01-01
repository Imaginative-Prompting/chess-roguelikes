// The floor you fight on. One program for all rooms: marble slabs, planks, parquet, street stones, tiles, iron plates, a lawn. What a room looks like is only numbers.
import * as THREE from 'three';
import { decor } from './drawings.js';
export { decor };

const pool = [],
  V2 = (a, b) => ({ value: new THREE.Vector2(a, b) }),
  V3 = (a = 1, b = 1, c = 1) => ({ value: new THREE.Vector3(a, b, c) }),
  V4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) }),
  F1 = (v) => ({ value: v });
/** eight by eight panes of glass with light under them (the machine hall): r = how bright, g = whole (255) or broken (0). Row 0 is the far side of the room */
export const cells = { data: new Uint8Array(256).fill(255), tex: null };
cells.tex = new THREE.DataTexture(cells.data, 8, 8, THREE.RGBAFormat, THREE.UnsignedByteType);
cells.tex.needsUpdate = true;
/** who stands on it: x, z, how thick he is, how high he is above it. A body keeps the light of the sky from the floor under it: without that everybody floats (rooms.js touch) */
export const bodies = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) };
const PAT = { slabs: 0, planks: 1, herring: 2, whole: 3, tiles: 4, plates: 5, lawn: 6 };
/** spec of a floor (all optional): pat, geo [width, length, turned], mat [first, second] texture sets, sc [metres per repeat], tl/td tints of the two, tone [k, lo, hi, colA, colB] (paints a wood in other colours),
 *  vary, joint [half gap, bevel, dark, strength], bump, rough [mul, add], crack, scat { set, sc, tint, k, bump }, inlay 'stone' | 'rug' | 'paint', cols [r, g, b], metal, wet, light {...}, dark {...} (what differs on light and dark squares) */
export function floorMaterial(G, world, spec = {}, { light = true, age = { wear: 0, ash: 0, wet: 0 }, drawing = 'plain' } = {}) {
  let m = pool.find((q) => !q.userData.busy);
  if (!m) {
    m = make(G, world);
    pool.push(m);
  }
  m.userData.busy = true;
  m.userData.free = () => {
    m.userData.busy = false;
  };
  const S = {
      geo: [3, 3, 0],
      sc: [5, 5],
      tl: [1, 1, 1],
      td: [1, 1, 1],
      tone: null,
      vary: 0.24,
      joint: [0.006, 0.02, 0.8, 0.2],
      bump: 0.6,
      rough: [1, 0],
      crack: 0,
      scat: null,
      inlay: 'stone',
      cols: null,
      metal: 0,
      ...spec,
      ...(light ? spec.light : spec.dark),
    },
    u = m.userData.u,
    L = (n) => world.baker.layer(n);
  u.uPat.value = PAT[S.pat || 'slabs'];
  u.uGeo.value.set(S.geo[0], S.geo[1] ?? S.geo[0], S.geo[2] || 0, 0);
  const mt = S.mat || ['walnut'];
  u.uLay.value.set(L(mt[0]), L(mt[1] || mt[0]));
  u.uSc.value.set(S.sc[0], S.sc[1] ?? S.sc[0]);
  u.uTL.value.set(...S.tl);
  u.uTD.value.set(...S.td);
  u.uVar.value = S.vary;
  if (S.tone) {
    u.uTone.value.set(S.tone[0], S.tone[1], S.tone[2]);
    u.uToneA.value.set(...S.tone[3]);
    u.uToneB.value.set(...S.tone[4]);
  } else u.uTone.value.set(0, 0, 1);
  u.uJoint.value.set(...S.joint);
  u.uBmp.value.set(S.bump, S.metal);
  u.uRgh.value.set(...S.rough);
  u.uAge.value.set(age.wear * (S.pat && S.pat !== 'slabs' ? S.crack : 1), age.ash, age.wet * (S.wet ?? 1), light ? 1 : 0);
  const c = S.scat || { set: 'ash', sc: 3.4, tint: [0.75, 0.72, 0.675], bump: 0.9 };
  u.uScat.value.set(L(c.set), c.sc || 3.4, c.bump ?? 0.9, c.set === 'straw' ? 1 : 0);
  u.uScatT.value.set(...(S.screws && !c.k ? [-1, -1, -1] : c.tint || [1, 1, 1]));
  if (S.glow) u.uToneB.value.set(...S.glow);
  if (c.k != null) u.uAge.value.y = c.k;
  u.uDirt.value = S.dirt ?? (age.wear > 0.3 ? 0.55 : 0.15);
  u.uCells.value = S.cells || 0;
  u.uInl.value = { stone: 1, rug: 2, paint: 3 }[S.inlay] || 0;
  const k = S.cols || [
    [0.5, 0.36, 0.13],
    [0.16, 0.02, 0.02],
    [0.55, 0.47, 0.34],
  ];
  ['uRA', 'uRB', 'uRC'].forEach((n, i) => u[n].value.set(...k[i]));
  u.tDecor.value = decor(drawing);
  return m;
}
function make(G, world) {
  return world.surface({
    name: 'roomFloor',
    set: 'marbleLight',
    sets: { d: 'marbleDark', m: 'brass', w: 'wear', c: 'cloth' },
    ssr: true,
    defines: { SSR_BUMP: '0.55', SURFACE_F0: '0.05', ENV_SPEC: '0.55', SPEC_MAX: '1.8' },
    uniforms: {
      uBody: bodies,
      uC: V2(0, 0),
      uGrow: F1(0),
      uAge: V4(),
      uSeed: V2(0, 0),
      tDecor: { value: decor('plain') },
      tCells: { value: cells.tex },
      uCells: F1(0),
      uPat: F1(0),
      uGeo: V4(3, 3),
      uLay: V2(0, 0),
      uSc: V2(5, 5),
      uTL: V3(),
      uTD: V3(),
      uTone: V3(0, 0, 1),
      uToneA: V3(),
      uToneB: V3(),
      uVar: F1(0.2),
      uJoint: V4(0.01, 0.05, 0.8, 0.2),
      uBmp: V2(0.6, 0),
      uRgh: V2(1, 0),
      uScat: V4(0, 3.4, 0.9, 0),
      uScatT: V3(),
      uDirt: F1(0.3),
      uInl: F1(1),
      uRA: V3(),
      uRB: V3(),
      uRC: V3(),
    },
    // the gold in the dark marble: on the board it is jewellery, under the fires of a room it would glow like lava. In rooms it is old and pale, and more gone the older the place
    pars: /* glsl */ `vec3 quietVein( vec3 c, float wear ) { float hot = smoothstep( 0.03, 0.16, c.r - c.b ); return mix( c, vec3( dot( c, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 1.05, 1.0, 0.86 ) * ( 0.62 - 0.22 * wear ), hot * 0.95 ); }`,
    custom: /* glsl */ `
      vec2 q = P.xz - uC; vec2 gx = dFdx( P.xz ), gy = dFdy( P.xz ); float px = max( length( gx ), length( gy ) );
      // the room spreads from the middle of the square
      if ( uGrow < 0.999 ) { float edge = surfA( tA_w, q / 11.0, gx / 11.0, gy / 11.0 ).a; float d = length( q ) + ( edge - 0.5 ) * 7.0; if ( d > uGrow * 27.0 - 2.0 ) discard; }
      bool lightRoom = uAge.w > 0.5, inside = max( abs( q.x ), abs( q.y ) ) < 12.0, dk = false; float mid = smoothstep( 3.5, 12.0, max( abs( q.x ), abs( q.y ) ) + ( hash12( floor( q / 3.0 ) + 9.0 ) - 0.5 ) * 2.0 );  // the middle, where people fight, is quiet
      vec2 cell, f, sz = vec2( 3.0 ), nn, jt = vec2( 0.012, 0.075 ); mat2 F = mat2( 1.0 ); vec4 rnd; float eo = 9.0, metal = 0.0, jd = 0.75, jb = 0.22, jr = 0.5, soft = 0.0; Surf s;
      if ( uPat < 0.5 ) { // ---- eight by eight slabs of marble
        vec2 t = q / 3.0 + 4.0; cell = floor( t ); f = ( t - cell ) * 3.0; dk = mod( cell.x + 7.0 - cell.y, 2.0 ) < 0.5;
        if ( ! inside ) { // border: long slabs around the field
          bool ns = abs( q.y ) >= 12.0; vec2 b = ns ? vec2( q.x, abs( q.y ) - 12.0 ) : vec2( q.y, abs( q.x ) - 12.0 ); sz = vec2( 2.5, 1.5 ); float row = floor( b.y / 1.5 ); b.x += row * 1.25; cell = vec2( floor( b.x / 2.5 ), row + ( ns ? 20.0 : 40.0 ) + sign( ns ? q.y : q.x ) * 5.0 ); f = vec2( mod( b.x, 2.5 ), mod( b.y, 1.5 ) ); dk = false;
        }
        rnd = vec4( hash12( cell + uSeed * 9.0 + 3.1 ), hash12( cell + uSeed * 5.0 + 17.7 ), hash12( cell + 41.3 ), hash12( cell + 77.9 ) );
        float ang = floor( rnd.x * 4.0 ) * 1.5707963; mat2 M = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) ); vec2 uv = M * P.xz / 6.5 + rnd.zw * 5.0, ux = M * gx / 6.5, uy = M * gy / 6.5;
        if ( lightRoom ) s = surfTap( tA, tB, uv, ux, uy ); else { s = surfTap( tA_d, tB_d, uv, ux, uy ); s.col = quietVein( s.col, uAge.x ); }
        nn = s.n.xy * M * 0.14;
        // two close tints, like a real board, only quieter
        if ( lightRoom ) { s.col = mix( vec3( dot( s.col, vec3( 0.3, 0.6, 0.1 ) ) ), s.col, 0.7 ); s.col *= dk ? vec3( 0.375, 0.35, 0.315 ) : vec3( 0.56, 0.535, 0.49 ); if ( ! inside ) s.col *= vec3( 0.62, 0.58, 0.52 ); s.rough += 0.10; }
        else { s.col = dk ? s.col * 0.95 : s.col * 1.5 + vec3( 0.016, 0.021, 0.018 ); if ( ! inside ) s.col = s.col * 0.8 + 0.006; }
        if ( uTone.x > 0.0 && inside ) { float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); s.col = mix( s.col, mix( uToneA, uToneB, smoothstep( uTone.y, uTone.z, l ) ), uTone.x ); }
        s.col *= ( 0.86 + 0.24 * rnd.z ) * ( dk ? uTD : uTL ); s.rough = s.rough * 0.9 + 0.05 + rnd.y * 0.05;
      } else { // ---- everything else: planks, parquet, street stones, tiles, plates, a lawn
        mat2 M = mat2( 1.0 ); float sc = uSc.x, lay = uLay.x, own = 1.0; float W = uGeo.x, Ln = uGeo.y; jt = uJoint.xy; jd = uJoint.z; jb = uJoint.w; jr = 0.8;
        if ( uPat < 1.5 ) { if ( uGeo.z > 0.5 ) M = mat2( 0.0, 1.0, 1.0, 0.0 ); vec2 a = M * q; float r = floor( a.y / W ), o = hash12( vec2( r, 3.7 ) + uSeed ) * Ln, c = floor( ( a.x + o ) / Ln ); cell = vec2( r, c ); f = vec2( a.x + o - c * Ln, a.y - r * W ); sz = vec2( Ln, W ); F = M; }
        else if ( uPat < 2.5 ) { float n = floor( Ln / W + 0.5 ); mat2 R4 = mat2( 0.7071068, 0.7071068, - 0.7071068, 0.7071068 ); vec2 b = R4 * q / W, ij = floor( b ), fr = b - ij; float k = mod( ij.x - ij.y, 2.0 * n ); sz = vec2( n, 1.0 ) * W; if ( k < n ) { f = vec2( k + fr.x, fr.y ) * W; cell = vec2( ij.x - k, ij.y ); M = R4; } else { k = 2.0 * n - 1.0 - k; f = vec2( k + fr.y, fr.x ) * W; cell = vec2( ij.x, ij.y - k ) + 100.0; M = mat2( 0.0, 1.0, 1.0, 0.0 ) * R4; } F = M; }
        else if ( uPat < 3.5 ) { cell = vec2( 0.0 ); sz = vec2( 2.0 ); f = vec2( 1.0 ); own = 0.0; }
        else if ( uPat < 4.5 ) { cell = floor( q / W ); f = q - cell * W; sz = vec2( W ); dk = mod( cell.x + cell.y, 2.0 ) > 0.5;
          if ( uGeo.z > 0.0 ) { vec2 c2 = floor( q / W + 0.5 ), d2 = q - c2 * W; float dg = abs( d2.x ) + abs( d2.y ) - uGeo.z; dk = dg < 0.0; if ( dk ) { cell = c2 + 0.5; sz = vec2( uGeo.z * 1.4142136 ); f = vec2( d2.x + d2.y, d2.y - d2.x ) * 0.7071068 + sz * 0.5; } else eo = dg * 0.7071068; } }   // octagons, a small square on every corner
        else if ( uPat < 5.5 ) { float r = floor( q.y / W ), o = mod( r, 2.0 ) * Ln * 0.5; cell = vec2( floor( ( q.x + o ) / Ln ), r ); f = vec2( q.x + o - cell.x * Ln, q.y - r * W ); sz = vec2( Ln, W ); }
        else { cell = floor( q / 3.0 ); f = q - cell * 3.0; dk = inside && mod( cell.x + cell.y, 2.0 ) > 0.5; if ( ! dk ) { own = 0.0; f = vec2( 1.5 ); } }
        rnd = vec4( hash12( cell + uSeed * 9.0 + 3.1 ), hash12( cell + uSeed * 5.0 + 17.7 ), hash12( cell + 41.3 ), hash12( cell + 77.9 ) );
        if ( dk ) { sc = uSc.y; lay = uLay.y; } vec2 uv = M * P.xz / sc + rnd.zw * 7.0 * own, ux = M * gx / sc, uy = M * gy / sc; s = surfTap( lay, lay, uv, ux, uy ); if ( abs( lay - tA_d ) < 0.5 ) s.col = quietVein( s.col, uAge.x );
        if ( uTone.x > 0.0 && ! dk ) { float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); s.col = mix( s.col, mix( uToneA, uToneB, smoothstep( uTone.y, uTone.z, l + ( rnd.w - 0.5 ) * 0.03 * own ) ), uTone.x ); }
        s.col *= ( dk ? uTD : uTL ) * ( 1.0 + uVar * ( rnd.z - 0.5 ) * 2.0 * own ); s.rough = clamp( s.rough * uRgh.x + uRgh.y + ( rnd.y - 0.5 ) * 0.07 * own, 0.05, 1.0 ); nn = s.n.xy * M * uBmp.x; metal = uBmp.y * ( 1.0 - s.ext * 0.8 );
        if ( uPat < 2.5 ) { // every plank lies a little differently; two nails at each end
          nn += ( vec2( rnd.x - 0.5, ( rnd.y - 0.5 ) * 1.6 + ( f.y / sz.y - 0.5 ) * 0.9 ) * F ) * 0.045; if ( uPat < 1.5 ) { vec2 nl = vec2( min( f.x, sz.x - f.x ) - 0.07, abs( f.y - sz.y * 0.5 ) - sz.y * 0.27 ); float nd = length( nl ); float hd = 1.0 - smoothstep( 0.011, 0.011 + px, nd ); s.col = mix( s.col, vec3( 0.03, 0.026, 0.024 ), hd ); metal = max( metal, hd * 0.6 ); s.rough = mix( s.rough, 0.45, hd ); } }
        if ( uPat > 4.5 && uPat < 5.5 && uBmp.y > 0.05 ) { vec2 rv = min( f, sz - f ) - 0.11; float along = abs( fract( ( rv.x < rv.y ? f.y : f.x ) / 0.5 ) - 0.5 ) * 0.5; float nd = length( vec2( min( rv.x, rv.y ), along ) ); float hd = 1.0 - smoothstep( 0.024, 0.024 + px, nd ); vec2 dr = rv.x < rv.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ); nn += dr * hd * clamp( min( rv.x, rv.y ) / 0.024, -1.0, 1.0 ) * 0.5; s.col *= 1.0 + 0.35 * hd - 0.45 * smoothstep( 0.045, 0.024, nd ) * ( 1.0 - hd );
          // finished like the inside of a watch: every groove shines where the light lies across it, so a turned spot carries a bow of light, and all bows point the same way
          vec3 hv = normalize( normalize( cameraPosition - P ) + gSunDir ); vec2 hd2 = normalize( hv.xz + 1e-4 ); float worn = 1.0 - 0.75 * uAge.x * smoothstep( 0.35, 0.8, s.h );
          if ( lightRoom ) { float g = 0.46; vec2 pq = f / g, pi = floor( pq ); vec2 best = vec2( 0.0 ); float hit = 0.0; for ( int j = 1; j >= -1; j -- ) for ( int i = 1; i >= -1; i -- ) { if ( hit > 0.5 ) continue; vec2 c = pi + vec2( i, j ); vec2 r = pq - c - 0.5; if ( dot( r, r ) < 0.56 ) { best = r; hit = 1.0; } }
            float rl = length( best ), bow = pow( abs( dot( best / max( rl, 1e-3 ), hd2 ) ), 5.0 ) * smoothstep( 0.02, 0.16, rl ), rim = smoothstep( 0.70, 0.748, rl ), fine = 1.0 - smoothstep( 0.05, 0.16, px / g ); s.col *= mix( 1.0, 0.80 + 0.62 * bow - 0.22 * rim, worn * mix( 0.45, 1.0, fine ) ); s.rough = mix( s.rough, s.rough * 0.8 - 0.05 * bow, worn ); nn += best * 0.07 * worn * fine; }
          else { float w = 0.62, u = ( mod( cell.x + cell.y, 2.0 ) < 0.5 ? f.x + f.y * 0.18 : f.x - f.y * 0.18 ) / w, k = fract( u ), ramp = k * ( 1.0 - smoothstep( 0.93, 1.0, k ) ); s.col *= mix( 1.0, 0.72 + 0.62 * ramp, worn ); nn.x += ( ramp - 0.45 ) * 0.10 * worn; s.rough = mix( s.rough, s.rough * 0.82, worn ); }
          if ( uScatT.x < -0.5 ) { vec2 sc2 = min( f, sz - f ) - 0.30; float sr = length( sc2 ); if ( sr < 0.17 ) { float top = 1.0 - smoothstep( 0.108, 0.108 + px, sr ), a = rnd.x * 3.0, slot = 1.0 - smoothstep( 0.012, 0.012 + px, abs( sc2.x * cos( a ) + sc2.y * sin( a ) ) ); s.col = mix( s.col, mix( s.col * 0.22, mix( vec3( 0.030, 0.075, 0.34 ), vec3( 0.004 ), slot ), top ), 1.0 - smoothstep( 0.135, 0.135 + px, sr ) ); s.rough = mix( s.rough, 0.26, top ); nn = mix( nn, normalize( sc2 + 1e-4 ) * smoothstep( 0.07, 0.108, sr ) * 0.5, top ); } } }
        if ( uPat > 5.5 ) { // slabs in the grass: worn round, blades hang over their edges
          vec2 e3 = min( f, sz - f ); float e = min( e3.x, e3.y ); vec2 cc = max( 0.32 - e3, 0.0 ); float ed = e - 0.10 - 0.32 * step( 0.001, cc.x * cc.y ) * ( length( cc ) / 0.32 - 1.0 ) * step( 0.32, length( cc ) ); Surf gr = surfTap( uLay.x, uLay.x, P.xz / uSc.x, gx / uSc.x, gy / uSc.x ); float mask = dk ? smoothstep( 0.0, 0.03, ed - ( gr.h - 0.35 ) * 0.22 - 0.03 ) : 0.0; vec3 gc = gr.col * uTL; vec2 gn2 = gr.n.xy * 0.8;
          if ( dk ) { vec2 sd = ( e3.x < e3.y ) ? vec2( f.x < 1.5 ? -1.0 : 1.0, 0.0 ) : vec2( 0.0, f.y < 1.5 ? -1.0 : 1.0 ); nn += sd * smoothstep( 0.22, 0.06, ed ) * 0.35; s.col = mix( gc * 0.75, s.col, mask ); nn = mix( gn2, nn, mask ); s.rough = mix( 0.75, s.rough, mask ); sAO = mix( 0.8, 1.0, smoothstep( 0.0, 0.12, abs( ed - 0.02 ) ) ); } else { nn = gn2; } soft = 1.0 - mask; f = vec2( 1.5 ); sz = vec2( 3.0 ); jd = 0.0; jb = 0.0; }
      }
      // joints: a small bevel, dirt in the gap
      float gap = 0.0; if ( jd > 0.0 ) { vec2 e2 = min( f, sz - f ); float e = min( min( e2.x, e2.y ), eo ), aa = max( px * 0.7, 0.003 ); gap = ( 1.0 - smoothstep( jt.x, jt.x + aa * 1.6, e ) ) * min( 1.0, jt.x * 3.0 / max( px, 1e-4 ) );
        vec2 side = ( e2.x < e2.y ) ? vec2( f.x < sz.x * 0.5 ? -1.0 : 1.0, 0.0 ) : vec2( 0.0, f.y < sz.y * 0.5 ? -1.0 : 1.0 ); float bev = smoothstep( jt.y, jt.x, e ) * ( 1.0 - gap ); nn += ( side * F ) * bev * jb * ( 1.0 - smoothstep( 0.02, 0.10, px ) ); s.rough = mix( s.rough, jr, bev * 0.6 + 0.4 * bev * step( uPat, 0.5 ) ); }
      // the drawing of this room: laid into the stone, painted on the boards or woven into a carpet
      if ( inside && uInl > 0.5 ) {
        vec4 dc = textureGrad( tDecor, vec2( q.x, - q.y ) / 24.0 + 0.5, vec2( gx.x, - gx.y ) / 24.0, vec2( gy.x, - gy.y ) / 24.0 );
        if ( uInl < 1.5 ) {
          if ( dc.g > 0.004 ) { vec4 o = surfA( tA_d, P.xz / 5.0, gx / 5.0, gy / 5.0 ); o.rgb = quietVein( o.rgb, uAge.x ); s.col = mix( s.col, lightRoom ? o.rgb * 2.4 + 0.012 : o.rgb * 0.40, dc.g * ( uPat > 3.5 && uPat < 4.5 ? 1.0 : lightRoom ? 0.72 : 0.85 ) ); }
          if ( dc.b > 0.004 ) { vec4 l = surfA( tA, P.xz / 5.0, gx / 5.0, gy / 5.0 ); s.col = mix( s.col, l.rgb * ( lightRoom ? vec3( 0.66, 0.63, 0.58 ) * ( uPat > 0.5 ? 0.62 : 1.0 ) : vec3( 0.135, 0.145, 0.14 ) ), dc.b * ( uPat > 3.5 && uPat < 4.5 ? 1.0 : 0.9 ) ); }
          if ( uPat > 3.5 && uPat < 4.5 ) { float k = clamp( dc.g + dc.b, 0.0, 1.0 ); gap *= 1.0 - k; nn *= 1.0 - k; s.rough = mix( s.rough, 0.34, k ); }  // laid over the small tiles, not cut by them
          if ( dc.r > 0.3 ) { Surf b = surfTap( tA_m, tB_m, P.xz / 2.6, gx / 2.6, gy / 2.6 ); float mk = smoothstep( 0.35, 0.65, dc.r ) * 0.86; metal = max( metal, mk ); s.col = mix( s.col, b.col * 0.72, mk ); s.rough = mix( s.rough, b.rough * 0.9 + 0.16, mk ); nn = mix( nn, b.n.xy * 0.3, mk ); }
        } else { float cov = clamp( dc.r + dc.g + dc.b, 0.0, 1.0 ); if ( cov > 0.004 ) { vec3 pc = ( uRA * dc.r + uRB * dc.g + uRC * dc.b ) / max( dc.r + dc.g + dc.b, 1e-3 );
          if ( uInl < 2.5 ) { Surf b = surfTap( tA_c, tB_c, P.xz / 1.1, gx / 1.1, gy / 1.1 ); vec3 cc = pc * ( 0.45 + 0.85 * b.col.r ); float mt = surfA( tA_w, q / 9.0 + uSeed, gx / 9.0, gy / 9.0 ).b; cc *= 1.0 - 0.35 * uAge.x * mt - 0.1 * mt; float k = smoothstep( 0.4, 0.6, cov ); s.col = mix( s.col, cc, k ); s.rough = mix( s.rough, 0.96, k ); nn = mix( nn, b.n.xy * 0.55, k ); metal *= 1.0 - k; gap *= 1.0 - k; sAO *= mix( 1.0, 0.62, 4.0 * k * ( 1.0 - k ) ); soft = max( soft, k ); }
          else { vec4 wr = surfA( tA_w, q / 7.0 + uSeed, gx / 7.0, gy / 7.0 ); float k = cov * smoothstep( 0.02, 0.62, 1.0 - wr.b * 0.62 - wr.g * 0.35 + s.h * 0.2 - 0.25 * uAge.x ) * 0.9; float l = dot( s.col, vec3( 0.3, 0.6, 0.1 ) ); s.col = mix( s.col, pc * ( 0.7 + 2.0 * l ), k ); s.rough = mix( s.rough, 0.55, k * 0.6 ); } } }
      }
      // age: cracks, chips, stains
      Surf w = surfTap( tA_w, tB_w, q / 13.0 + uSeed, gx / 13.0, gy / 13.0 ); float age = uAge.x * ( 0.30 + 0.70 * mid ), crack = 0.0, chip = 0.0, dirt = uPat < 0.5 ? age : uDirt * ( 0.5 + 0.5 * mid );
      if ( age > 0.0 ) { crack = w.col.r * smoothstep( 1.0 - age, 1.25 - age, w.ext + 0.25 ); chip = w.col.g * age * mid;
        nn += w.n.xy * age * ( 0.03 + ( 0.05 + 0.5 * mid ) * smoothstep( 0.05, 0.5, max( w.col.r, w.col.g ) ) ); s.col *= 1.0 - 0.82 * crack; s.col = mix( s.col, s.col * 0.62 + 0.03, chip * 0.8 ); s.rough = mix( s.rough, 0.85, max( crack, chip ) ); metal *= 1.0 - max( crack, chip * 0.8 ); }
      s.col *= 1.0 - dirt * 0.30 * w.col.b; s.rough = mix( s.rough, s.rough + 0.22, dirt * w.col.b );
      sAO *= ( 1.0 - 0.7 * gap * min( jd * 1.3, 1.0 ) ) * ( 1.0 - 0.6 * crack );
      s.col *= 1.0 - jd * gap; s.rough = mix( s.rough, 0.9, gap );
      // ash, dust, straw, snow: in corners, along walls, blown over the floor
      float wall = smoothstep( 8.5, 13.5, max( abs( q.x ), abs( q.y ) ) );
      float ash = 0.0; if ( uAge.y > 0.0 ) { float drift = surfA( tA_w, q / 29.0 + uSeed.yx, gx / 29.0, gy / 29.0 ).b; if ( drift * 0.75 + wall * 0.55 > ( uScat.w > 0.5 ? 0.0 : 0.26 ) ) { float k = uScat.y; Surf a = surfTap( uScat.x, uScat.x, P.xz / k, gx / k, gy / k );
        if ( uScat.w > 0.5 ) { float dens = uAge.y * ( 0.12 + 0.88 * mid ) * smoothstep( 0.10, 0.75, drift * 0.8 + wall * 0.8 ); ash = max( a.ext * step( hash12( floor( P.xz * 9.0 ) ) * 0.0 + 1.0 - a.h * 0.9 - 0.25, dens + 0.05 ), smoothstep( 0.72, 0.95, dens ) ); }
        else { ash = uAge.y * smoothstep( 0.62, 0.95, drift * 0.75 + wall * 0.55 + a.h * 0.30 + gap * 0.1 - 0.06 ); ash = clamp( ash * 1.9, 0.0, 0.96 ); }
        s.col = mix( s.col, a.col * uScatT, ash ); s.rough = mix( s.rough, 0.96, ash ); nn = mix( nn, a.n.xy * uScat.z, ash ); metal *= 1.0 - ash; sAO = mix( sAO, 1.0, ash ); } }
      // water that stands in the hollows: black mirrors
      float pool = uAge.z * ( 1.0 - ash ) * ( 1.0 - soft ) * smoothstep( 0.60, 0.66, w.rough + ( 0.55 - w.h ) * 0.25 + ( uAge.z - 0.5 ) * 0.25 ), damp = uAge.z * smoothstep( 0.42, 0.62, w.rough );
      if ( uAge.z > 0.0 ) { s.col *= mix( 1.0, 0.55, max( damp, pool ) ); s.rough = mix( mix( s.rough, max( s.rough * 0.85, 0.26 ), damp ), 0.06, pool ); nn *= 1.0 - 0.75 * damp * ( 1.0 - soft ); }
      if ( pool > 0.0 ) { vec2 rp = P.xz * 3.1; vec2 rip = vec2( sin( rp.x * 2.3 + gTime * 1.1 + sin( rp.y * 1.7 ) ), cos( rp.y * 2.1 - gTime * 0.9 + sin( rp.x * 1.3 ) ) ) * 0.004; nn = mix( nn, rip, pool ); metal *= 1.0 - pool * 0.6; }
      if ( uCells > 0.0 && inside ) { // glass over light, steel between. Two tubes lie half a metre below: they move under the frost as you look along
        vec4 ce = textureLod( tCells, ( floor( q / 3.0 ) + 4.5 ) / 8.0, 0.0 ); vec2 e2 = min( f, sz - f ); float fr = min( e2.x, e2.y ), aa = px * 0.8, pane = smoothstep( 0.17 - aa, 0.19 + aa, fr ), lip = exp( - pow( ( fr - 0.18 ) / 0.02, 2.0 ) ), dead = 1.0 - ce.g;
        vec3 vw = normalize( cameraPosition - P ); vec2 u = f - 1.5 - vw.xz / max( vw.y, 0.35 ) * 0.42; float tb = exp( - pow( ( abs( u.x ) - 0.62 ) / 0.17, 2.0 ) ) * smoothstep( 1.36, 1.16, abs( u.y ) ), haze = exp( - dot( u, u ) * 0.55 );
        vec4 fz = surfA( tA_w, P.xz / 4.3 + 0.37 * cell, gx / 4.3, gy / 4.3 ); float web = 0.0; if ( dead > 0.01 ) { vec2 vq = P.xz * 1.3 + cell * 3.7, vi = floor( vq ), vf = vq - vi; float a = 9.0, b = 9.0; for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 o = vec2( x, y ), r = o + vec2( hash12( vi + o ), hash12( vi + o + 57.3 ) ) - vf; float d = dot( r, r ); if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d; } web = 1.0 - smoothstep( 0.012, 0.035 + px, sqrt( b ) - sqrt( a ) ); }
        float open = pane * ( 1.0 - ash ) * ( 1.0 - 0.75 * dirt * fz.b ); s.col = mix( vec3( dot( s.col, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 0.96, 1.0, 1.05 ), s.col, 0.35 * uAge.x ); s.col = mix( s.col, dk ? vec3( 0.030, 0.034, 0.040 ) : vec3( 0.105, 0.118, 0.130 ), open * 0.92 ); s.col = mix( s.col, vec3( 0.42, 0.47, 0.50 ), web * dead * open * 0.75 ); nn = mix( nn, nn * 0.25 + web * dead * 0.12, open ); metal = mix( 0.75, 0.0, open ); s.rough = mix( 0.42, mix( 0.24, 0.5, dead ), open ) + 0.2 * dirt * fz.b;
        float lit = pow( ce.r, 1.6 ) * 2.4, idle = dk ? 0.016 : 0.050; vec3 glow = uToneB * ( idle * ( 0.5 + 1.6 * tb ) * ce.g + lit * ( dk ? 0.62 : 1.0 ) * ( 0.13 + 0.42 * haze + 1.0 * tb ) ) * ( 0.80 + 0.35 * fz.r ); sEmi += glow * open * ( 1.0 - 0.7 * web * dead ) * uCells + uToneB * lip * lit * 0.35 * uCells; }
      { vec2 d0 = ( P.xz - gStage.xy ) / gStageK.y, d1 = ( P.xz - gStage.zw ) / gStageK.y; float st = max( exp( - dot( d0, d0 ) ), exp( - dot( d1, d1 ) ) ); s.col *= mix( 1.0, 0.58 + 0.60 * st, gStageK.x ); }
      { float oc = 1.0; for ( int i = 0; i < 6; i ++ ) { vec4 b = uBody[ i ]; if ( b.z <= 0.0 ) break; float h = b.z * 1.35 + b.w; vec2 d = P.xz - b.xy + gSunDir.xz * h * 0.42; float w = h * h + dot( d, d ); oc *= 1.0 - min( 1.25 * b.z * b.z * h / ( w * sqrt( w ) ), 0.80 ); } sAO *= oc; s.col *= 0.40 + 0.60 * oc; }
      s.n = normalize( vec3( nn.x, 1.0, nn.y ) ); sMetal = metal; s.rough = clamp( s.rough, pool > 0.5 ? 0.05 : 0.22, 1.0 );`,
  });
}
