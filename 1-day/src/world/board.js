// The chess set on its table: marble, brass, walnut, and the things chess players leave lying around.
import * as THREE from 'three';
import { SQ } from '../core/math.js';
import { createEnvelope } from './envelope.js';
import { createStudy } from './study.js';
import { createScars, SCAR } from './scars.js';
import { createGoal, CROWN } from './goal.js';
import { createCalls } from './calls.js';
import { crackTexture } from '../actors/material.js';
import { at, merge, rbox, cyl, lathe, moulding, mesh, slab } from './geo.js';

const TABLE_Y = -9; // top of the table (the marble is at 0)
export const FRAME = 138; // half width of the frame

export function createBoard(G, surface) {
  const g = new THREE.Group();
  g.name = 'board';
  const scars = createScars(G),
    goal = createGoal(G);

  // ---------------------------------------------------------------- the 64 squares: one plane, one material
  const floor = surface({
    name: 'board',
    set: 'marbleLight',
    sets: { d: 'marbleDark', m: 'brass' },
    ssr: true,
    defines: { SSR_BUMP: '0.35', SURFACE_F0: '0.06', ENV_SPEC: '0.22', SPEC_MAX: '1.1', SHADOW_MUL: 2 },
    uniforms: {
      uAge: { value: 0 },
      uFar: { value: 1 },
      uHall: { value: 0 },
      uDust: { value: new THREE.Vector4() },
      tCrk: { value: crackTexture(G.view.renderer) },
      tScar: { value: scars.tex },
      uCrown: goal.u,
    },
    custom: /* glsl */ `
      vec2 bp = P.xz / 30.0 + 4.0; vec2 cell = clamp( floor( bp ), 0.0, 7.0 ), f = bp - cell;
      bool light = mod( cell.x + 7.0 - cell.y, 2.0 ) > 0.5;
      // every square is its own slab: cut from another place, turned another way
      vec4 rnd = vec4( hash12( cell + 3.1 ), hash12( cell + 17.7 ), hash12( cell + 41.3 ), hash12( cell + 77.9 ) );
      float ang = floor( rnd.x * 4.0 ) * 1.5707963 + ( rnd.y - 0.5 ) * 0.5; mat2 R = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) );
      vec2 uvM = R * P.xz / 46.0 + rnd.zw * 7.0, uvD = R * P.xz / 9.0 + rnd.yx * 3.0;
      vec2 gx = dFdx( P.xz ), gy = dFdy( P.xz ); vec2 mx = R * gx, my = R * gy;
      Surf s, d;
      if ( light ) { s = surfTap( tA, tB, uvM, mx / 46.0, my / 46.0 ); d = surfTap( tA, tB, uvD, mx / 9.0, my / 9.0 ); }
      else { s = surfTap( tA_d, tB_d, uvM, mx / 46.0, my / 46.0 ); d = surfTap( tA_d, tB_d, uvD, mx / 9.0, my / 9.0 ); }
      float px = max( length( gx ), length( gy ) );                       // metres per pixel
      float near = 1.0 - smoothstep( 0.03, 0.22, px );
      s.col = mix( s.col, s.col * 0.45 + d.col * 0.55, near * 0.7 ); s.rough = mix( s.rough, d.rough, 0.5 * near );
      s.col *= 0.92 + 0.16 * rnd.z;
      vec2 nn = ( s.n.xy * R ) * 0.25 + ( d.n.xy * R ) * near * 0.6;
      // polish: wiped, touched, a little uneven
      float wipe = surfA( tA_m, P.xz / 71.0, gx / 71.0, gy / 71.0 ).a; s.rough = clamp( s.rough * 0.85 + ( wipe - 0.35 ) * 0.22, 0.05, 0.6 );
      // brass inlay between the squares
      vec2 e2 = min( f, 1.0 - f ) * 30.0; float e = min( e2.x, e2.y ); float aa = max( px, 0.015 );
      float inlay = 1.0 - smoothstep( 0.34 - aa * 0.5, 0.34 + aa * 0.5, e );
      float seam = ( 1.0 - smoothstep( 0.0, 0.10 + aa, abs( e - 0.40 ) ) ) * ( 1.0 - 0.6 * smoothstep( 0.1, 0.5, px ) );
      if ( inlay > 0.0 ) {
        bool alongX = e2.y < e2.x; vec2 uvb = ( alongX ? P.xz : P.zx ) / 5.0; vec2 bx = ( alongX ? gx : gx.yx ) / 5.0, by = ( alongX ? gy : gy.yx ) / 5.0;
        Surf b = surfTap( tA_m, tB_m, uvb, bx, by );
        s.col = mix( s.col, b.col, inlay ); s.rough = mix( s.rough, b.rough * 0.8, inlay ); nn = mix( nn, vec2( 0.0 ), inlay );
      }
      s.col *= 1.0 - 0.55 * seam; s.rough = mix( s.rough, 0.7, seam * 0.6 );
      sMetal = inlay;
      // the endgame is the oldest: cracked slabs, some mended with gold, dull and dirty at the edges. In the opening it has just been laid
      if ( uAge > 0.0 ) {
        vec2 uvC = ( R * P.xz ) / 52.0 + rnd.wz; vec4 ck = texture2D( tCrk, uvC ); float thin = 0.012 + px * 0.030, ex = ck.r;
        float broken = step( rnd.z, uAge * 0.62 ), gone = step( fract( ck.a * 7.31 + rnd.x ), 0.55 );
        float line = ( 1.0 - smoothstep( thin, thin * 2.6, ex ) ) * broken * gone * ( 1.0 - inlay ), chip = ( 1.0 - smoothstep( 0.03, 0.16, ex ) ) * broken * gone * ( 1.0 - inlay );
        float gold = step( rnd.w, 0.42 ) * line; s.col *= 1.0 - 0.72 * line - 0.16 * chip; s.rough = mix( s.rough, 0.75, max( line, chip * 0.5 ) );
        s.col = mix( s.col, vec3( 0.80, 0.52, 0.20 ), gold ); s.rough = mix( s.rough, 0.32, gold ); sMetal = max( sMetal, gold );
        float dirt = uAge * ( 0.55 * ( 1.0 - smoothstep( 0.3, 4.5, e + 2.6 * ck.g ) ) + 0.30 * smoothstep( 0.45, 0.85, wipe ) ); s.col = mix( s.col, s.col * vec3( 0.46, 0.38, 0.28 ), dirt * ( 1.0 - gold ) ); s.rough = min( s.rough + uAge * 0.10 + dirt * 0.25, 0.9 );
        s.col = mix( s.col, vec3( 0.13, 0.12, 0.075 ), inlay * uAge * 0.55 * smoothstep( 0.30, 0.55, wipe ) );   // brass that nobody has polished for years
      }
      ${SCAR}
      ${CROWN}
      // the walls of a hall have come down on the squares next door: their dust lies there, thick at the foot, blown thin further out. And what is white out there may not be brighter than who stands in the middle
      if ( uDust.z > 0.0 ) {
        vec2 dq = abs( P.xz - uDust.xy ); float dd = max( dq.x, dq.y ) - 13.0;
        if ( light ) s.col *= 1.0 - 0.40 * uDust.z;
        if ( dd > -1.0 && dd < 16.0 ) {
          float n1 = surfA( tA_m, P.zx / 23.0, gx.yx / 23.0, gy.yx / 23.0 ).a, n2 = surfA( tA_m, P.xz / 4.1, gx / 4.1, gy / 4.1 ).a;
          float lie = uDust.z * ( 1.0 - smoothstep( 1.5, 11.5, dd + ( n1 - 0.42 ) * 16.0 + ( n2 - 0.42 ) * 4.0 ) ); lie *= 1.0 - inlay * 0.4;
          s.col = mix( s.col, vec3( 0.330, 0.292, 0.235 ) * ( 0.72 + 0.62 * n2 ), lie * 0.86 ); s.rough = mix( s.rough, 0.93, lie ); sMetal *= 1.0 - lie; nn *= 1.0 - lie * 0.5;
        }
      }
      s.col *= uFar;      // seen through a door of a room the other squares lie in the dark
      // over the broken walls of a hall one sees them for minutes: there the white ones are darker still, and without a shine. By moonlight one of them was the brightest thing in the first king's hall
      if ( uHall > 0.0 ) { s.rough = mix( s.rough, 0.95, ( 1.0 - uFar ) * uHall ); if ( light ) s.col *= mix( 1.0, uFar, uHall ); }
      s.n = normalize( vec3( nn.x, 1.0, nn.y ) );`,
  });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(SQ * 8, SQ * 8).rotateX(-Math.PI / 2), floor);
  fl.receiveShadow = true;
  fl.name = 'squares';
  fl.renderOrder = 2;
  /* (rooms.js says why) */ g.add(fl);

  // ---------------------------------------------------------------- walnut frame, brass lip, brass letters
  const prof = [
    [1.15, 0.55],
    [1.7, 0.95],
    [2.6, 1.25],
    [13.6, 1.25],
    [15.2, 1.0],
    [16.6, 0.2],
    [17.5, -1.2],
    [18, -3],
    [18, -6.6],
    [17.2, -7.2],
    [17.2, TABLE_Y],
  ];
  const lip = [
    [0, 0],
    [0, 0.42],
    [0.2, 0.62],
    [0.95, 0.62],
    [1.15, 0.42],
    [1.15, 0],
  ];
  const letters = glyphs();
  const frameMat = surface({
    // the grain runs along each side; the change is hidden in the mitre. uInlay: by day the letters are gilt, not bare brass, so that one can read them in the shade of the window, too (moods.js, inlay)
    name: 'frame',
    set: 'walnut',
    scale: 74,
    bump: 0.45,
    rough: [0.8, 0],
    tint: 0xc9a07c,
    defines: { SPEC_MAX: '1.3' },
    // ...and close to it, behind the last king when the walls of his hall are down, the fine fibres of it, and the dust of those walls (uDust of the squares)
    custom: /* glsl */ `bool zs = abs( vWPos.x ) > abs( vWPos.z ); vec3 pw = ( zs ? P.zyx : P ) * uS, nw = zs ? N0.zyx : N0; Surf s = surfTri( tA, tB, pw, nw, uBump );
      float px = max( length( dFdx( P ) ), length( dFdy( P ) ) ), near = 1.0 - smoothstep( 0.02, 0.11, px );
      if ( near > 0.0 ) { Surf d = surfTri( tA, tB, pw * vec3( 5.3, 8.7, 8.7 ) + 0.31, nw, uBump ); s.col = mix( s.col, s.col * 0.42 + d.col * 0.58, near * 0.85 ); s.rough = mix( s.rough, d.rough, 0.6 * near ); s.n = normalize( s.n + ( d.n - nw ) * near * 0.9 ); }
      if ( zs ) s.n = s.n.zyx;
      if ( uDust.z > 0.0 && N0.y > 0.5 ) {
        vec2 dq = abs( P.xz - uDust.xy ); float dd = max( dq.x, dq.y ) - 13.0;
        if ( dd < 20.0 ) { vec2 gx = dFdx( P.xz ), gy = dFdy( P.xz ); float n1 = surfA( tA_m, P.zx / 23.0, gx.yx / 23.0, gy.yx / 23.0 ).a, n2 = surfA( tA_m, P.xz / 4.1, gx / 4.1, gy / 4.1 ).a;
          float lie = uDust.z * ( 1.0 - smoothstep( 1.0, 12.0, dd + ( n1 - 0.42 ) * 18.0 + ( n2 - 0.42 ) * 6.0 ) ); s.col = mix( s.col, vec3( 0.330, 0.292, 0.235 ) * ( 0.80 + 0.70 * n2 ), lie * 0.72 ); s.rough = mix( s.rough, 0.93, lie ); s.n = normalize( mix( s.n, N0, lie * 0.6 ) ); }
      }`,
    sets: { m: 'brass' },
    uniforms: { tGlyph: { value: letters }, uDust: floor.userData.u.uDust, uInlay: { value: 0 } },
    body: /* glsl */ `{
      vec2 q = vWPos.xz; vec2 a = abs( q ); float out1 = max( a.x, a.y ) - 120.0;
      if ( N0.y > 0.7 && out1 > 0.0 ) {
        bool xs = a.y > a.x; float along = xs ? q.x : q.y; float idx = floor( along / 30.0 + 4.0 );
        if ( idx >= 0.0 && idx < 8.0 ) {
          vec2 c = xs ? vec2( along - ( idx - 3.5 ) * 30.0, ( q.y > 0.0 ? 1.0 : -1.0 ) * ( 128.0 - a.y ) ) : vec2( ( q.x > 0.0 ? 1.0 : -1.0 ) * ( a.x - 128.0 ), - ( along - ( idx - 3.5 ) * 30.0 ) );
          if ( xs && q.y < 0.0 ) c = - c * vec2( 1.0, 1.0 ); if ( ! xs && q.x < 0.0 ) c = c;
          vec2 uv = c / 11.0 + 0.5;
          if ( all( greaterThan( uv, vec2( 0.02 ) ) ) && all( lessThan( uv, vec2( 0.98 ) ) ) ) {
            float col = idx, row = xs ? 1.0 : 0.0; if ( ! xs ) col = 7.0 - idx;
            float m = texture2D( tGlyph, vec2( ( col + uv.x ) / 8.0, ( row + uv.y ) / 2.0 ) ).r; m = smoothstep( 0.42, 0.58, m );
            Surf b = surfTap( tA_m, tB_m, q / 7.0, dFdx( q ) / 7.0, dFdy( q ) / 7.0 );
            sCol = mix( sCol, b.col, m ); sRough = mix( sRough, b.rough, m ); sMetal = m * ( 1.0 - uInlay ); sN = normalize( mix( sN, N0, m ) );
          }
        }
        // a thin brass line around the letters
        float ln = min( abs( out1 - 3.4 ), abs( out1 - 12.6 ) ); float w = max( length( fwidth( q ) ) * 0.5, 0.02 ); float lm = 1.0 - smoothstep( 0.13 - w, 0.13 + w, ln );
        sCol = mix( sCol, vec3( 0.72, 0.46, 0.17 ), lm ); sMetal = max( sMetal, lm ); sRough = mix( sRough, 0.3, lm );
      } }`,
  });
  const full = moulding(120, 120, prof);
  g.add(mesh(full, frameMat));
  const lipMat = surface({ name: 'lip', set: 'brass', scale: 6, metalness: 1, bump: 0.5, space: 'object' });
  g.add(mesh(moulding(120, 120, lip), lipMat));
  // brass corners
  {
    const parts = [];
    for (const [x, z, r] of [
      [1, 1, 0],
      [1, -1, Math.PI / 2],
      [-1, -1, Math.PI],
      [-1, 1, -Math.PI / 2],
    ]) {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(-13, 0);
      s.quadraticCurveTo(-10, 2.6, -9.4, 5.2);
      s.quadraticCurveTo(-7, 4.4, -5.6, 5.6);
      s.quadraticCurveTo(-4.4, 7, -5.2, 9.4);
      s.quadraticCurveTo(-2.6, 10, 0, 13);
      s.closePath();
      const c = slab(s, 0.5, 0.12, 2, 8);
      at(c, 0, 0, 0, 0, r, 0);
      at(c, x * 137.2, 1.15, z * 137.2);
      parts.push(c);
      for (const [a, b] of [
        [-3, 3],
        [-9, 1.4],
        [-1.4, 9],
      ]) {
        const k = new THREE.SphereGeometry(0.55, 12, 8);
        at(k, a, 0.42, -b, 0, 0, 0, [1, 0.55, 1]);
        at(k, 0, 0, 0, 0, r, 0);
        at(k, x * 137.2, 1.2, z * 137.2);
        parts.push(k);
      }
    }
    g.add(mesh(merge(parts), lipMat));
  }

  // ---------------------------------------------------------------- the table
  const table = surface({
    name: 'table',
    set: 'walnut',
    sets: { c: 'carved' },
    scale: 330,
    bump: 0.35,
    ssr: true,
    tint: 0x9c7656,
    rough: [0.72, 0.0],
    defines: { SSR_BUMP: '0.15', SURFACE_F0: '0.03', SPEC_MAX: '1.3' },
    body: /* glsl */ `{
      // planks, and the finer grain that shows when the camera comes close
      float pl = floor( ( P.z + 40.0 ) / 96.0 ), pf = fract( ( P.z + 40.0 ) / 96.0 ) * 96.0; float r = hash12( vec2( pl, 5.0 ) );
      vec2 uv = vec2( P.x / 520.0 + r * 5.0, P.z / 520.0 + r * 3.0 ), ddx = dFdx( P.xz ), ddy = dFdy( P.xz ); Surf t = surfTap( tA, tB, uv, ddx / 520.0, ddy / 520.0 ), d = surfTap( tA, tB, uv * 3.3 + 0.37, ddx / 157.0, ddy / 157.0 );
      sCol = mix( t.col, d.col, 0.5 ) * uTint * ( 0.78 + 0.4 * r ); float gap = 1.0 - smoothstep( 0.0, 0.7, min( pf, 96.0 - pf ) ); sCol *= 1.0 - 0.7 * gap;
      float wipe = surfTap( tA_c, tB_c, P.xz / 610.0, ddx / 610.0, ddy / 610.0 ).rough; sRough = clamp( 0.30 + ( d.rough - 0.35 ) * 0.18 + ( wipe - 0.62 ) * 0.55 + gap * 0.3, 0.12, 1.0 );
      sN = normalize( N0 + vec3( t.n.x + d.n.x, 0.0, t.n.y + d.n.y ) * 0.035 );
    }`,
  });
  const tb = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), table);
  tb.position.y = TABLE_Y;
  tb.receiveShadow = true;
  tb.name = 'table';
  tb.renderOrder = 3;
  g.add(tb);

  const clock = createClock(G, surface);
  clock.group.position.set(-262, TABLE_Y, -118);
  clock.group.rotation.y = 0.52;
  g.add(clock.group);
  const candle = createCandle(G, surface);
  candle.group.position.set(44, TABLE_Y, -212);
  g.add(candle.group);
  const sheet = createSheet(G, surface);
  sheet.group.position.set(232, TABLE_Y, -92);
  sheet.group.rotation.y = -0.13;
  g.add(sheet.group);

  G.view?.scene.add(g);
  const { uFar, uHall } = floor.userData.u,
    rims = [frameMat, lipMat].map((m) => ({
      u: m.userData.u.uTint.value,
      c: m.userData.u.uTint.value.clone(),
      r: m.userData.u.uRough.value,
      r0: m.userData.u.uRough.value.y,
    }));
  return {
    envelope: null,
    study: null,
    scars,
    goal,
    calls: createCalls(G, letters),
    /** how much light the board has left while somebody is in a room. hall 0..1: he is in front of a king and sees over the walls: its white squares, its frame and its brass go darker still */
    far(k, hall) {
      if (uFar.value === k && uHall.value === hall) return;
      uFar.value = k;
      uHall.value = hall;
      const d = (1 - k) * hall;
      for (const r of rims) {
        r.u.copy(r.c).multiplyScalar(1 - 0.65 * d);
        r.r.y = r.r0 + 0.6 * d;
      }
    },
    /** what the opening view doesn't show: made while you look at it */
    later() {
      if (this.study) return;
      this.study = createStudy();
      const st = this.study.mesh;
      st.visible = false;
      g.add(st);
      Promise.resolve(G.view.link?.(st)).then(() => {
        st.visible = true;
      });
      /* (seen as soon as the driver has its program: 0.7 s of standing still otherwise) */ this.envelope = createEnvelope(G);
      this.envelope.at.set(26, TABLE_Y, 200);
      g.add(this.envelope.group);
    },
    group: g,
    floor: fl,
    floorMat: floor,
    table: tb,
    tableMat: table,
    frameMat,
    clock,
    candle,
    sheet,
  };
}

function glyphs() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d');
  const draw = () => {
    x.fillStyle = '#000';
    x.fillRect(0, 0, 1024, 256);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.filter = 'blur(1.2px)';
    [...'abcdefgh'].forEach((s, i) => {
      x.font = 'italic 600 104px "Cormorant Garamond", "Cormorant", Georgia, serif';
      x.fillText(s, i * 128 + 64, 62);
    });
    [...'12345678'].forEach((s, i) => {
      x.font = '600 100px "Cormorant Garamond", "Cormorant", Georgia, serif';
      x.fillText(s, i * 128 + 64, 194);
    });
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  document.fonts?.ready.then(() => {
    draw();
    t.needsUpdate = true;
  });
  return t;
}

// ==================================================================== chess clock
function createClock(G, surface) {
  const g = new THREE.Group();
  g.name = 'clock';
  const wood = surface({ name: 'clockWood', set: 'walnut', scale: 46, space: 'object', bump: 0.5, tint: 0xb98658, rough: [0.7, 0] });
  const W = 128,
    H = 62,
    D = 34;
  const parts = [
    at(rbox(W, H, D, 5, 4), 0, H / 2 + 5, 0),
    at(rbox(W + 9, 5.5, D + 9, 2, 3), 0, 4.4, 0),
    at(rbox(W + 4, 3.4, D + 4, 1.4, 3), 0, H + 4.6, 0),
  ];
  g.add(mesh(merge(parts), wood));
  const brass = [];
  const R = 23.5;
  for (const s of [-1, 1]) {
    brass.push(
      at(
        lathe(
          [
            [R - 1.6, 0],
            [R + 2.6, 0],
            [R + 2.8, 1.4],
            [R + 1.4, 3.2],
            [R - 0.6, 3.4],
            [R - 1.4, 2.4],
            [R - 1.6, 0],
          ],
          64,
          4,
        ),
        s * 31,
        H / 2 + 5.4,
        D / 2,
        Math.PI / 2,
        0,
        0,
      ),
    );
    for (const [x, z] of [
      [s * (W / 2 - 2), D / 2 - 2],
      [s * (W / 2 - 2), -D / 2 + 2],
    ])
      brass.push(
        at(
          lathe(
            [
              [0, 0],
              [2.6, 0],
              [3.2, 0.9],
              [2.4, 1.9],
              [0, 2],
            ],
            24,
            4,
          ),
          x,
          0,
          z,
        ),
      );
  }
  brass.push(at(new THREE.TorusGeometry(3.1, 0.5, 12, 24), 0, H + 6.6, 0, Math.PI / 2));
  g.add(mesh(merge(brass), G.mat.brassObj));
  const btn = [-1, 1].map((s) => {
    const b = mesh(
      merge([
        lathe(
          [
            [0, -2],
            [1.7, -2],
            [1.7, 5],
            [3.9, 5.4],
            [5.2, 6.6],
            [5.2, 8.2],
            [4.2, 9.3],
            [0, 9.7],
          ],
          32,
          5,
        ),
      ]),
      G.mat.brassObj,
    );
    b.position.set(s * 31, H + 6, 0);
    g.add(b);
    return b;
  });
  const dials = [-1, 1].map((s) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    drawDial(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const d = new THREE.Mesh(
      new THREE.CircleGeometry(R - 1, 48),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.28, metalness: 0 }),
    );
    d.position.set(s * 31, H / 2 + 5.4, D / 2 + 0.3);
    d.receiveShadow = true;
    g.add(d);
    const steel = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.35, metalness: 0.7 });
    const hand = (len, w, z) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w * 0.45, -3);
      sh.lineTo(w * 0.45, -3);
      sh.lineTo(w * 0.5, len * 0.55);
      sh.lineTo(w, len * 0.66);
      sh.lineTo(0, len);
      sh.lineTo(-w, len * 0.66);
      sh.lineTo(-w * 0.5, len * 0.55);
      sh.closePath();
      const h = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false }), steel);
      h.position.set(s * 31, H / 2 + 5.4, D / 2 + z);
      g.add(h);
      return h;
    };
    const hub = mesh(at(cyl(1.3, 1.1, 1.6, 20), s * 31, H / 2 + 5.4, D / 2 + 1.4, Math.PI / 2), G.mat.brassObj);
    g.add(hub);
    // the flag: red, falls when the time is up
    const fl = new THREE.Shape();
    fl.moveTo(0, 0);
    fl.lineTo(1.4, -6.5);
    fl.lineTo(4.6, -6.0);
    fl.lineTo(3.4, 0.4);
    fl.closePath();
    const flag = mesh(
      new THREE.ExtrudeGeometry(fl, { depth: 0.2, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xb3121a, roughness: 0.5 }),
    );
    flag.position.set(s * 31 - 3.2, H / 2 + 5.4 + R - 3.6, D / 2 + 0.9);
    g.add(flag);
    return { hour: hand(12.5, 1.15, 0.55), min: hand(19, 0.85, 0.95), flag };
  });
  const api = {
    group: g,
    dials,
    btn,
    active: 0,
    /** seconds on both clocks; active 0 = white's runs, 1 = black's */
    set(sec, active = api.active) {
      api.active = active;
      sec.forEach((s, i) => {
        const m = s / 60;
        dials[i].min.rotation.z = (-m / 60) * Math.PI * 2;
        dials[i].hour.rotation.z = (-m / 720) * Math.PI * 2;
      });
    },
    update(dt) {
      btn.forEach((b, i) => {
        const y = 68 + (i === api.active ? 0.6 : -2.6);
        b.position.y += (y - b.position.y) * Math.min(1, dt * 18);
      });
    },
  };
  api.set([(2 * 60 + 14) * 60, (1 * 60 + 52) * 60], 0);
  return api;
}
function drawDial(x) {
  const g = x.createRadialGradient(256, 240, 40, 256, 256, 260);
  g.addColorStop(0, '#f4ead2');
  g.addColorStop(0.8, '#e9dbb8');
  g.addColorStop(1, '#c9b587');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  x.translate(256, 256);
  x.strokeStyle = x.fillStyle = '#17130e';
  for (let i = 0; i < 60; i++) {
    x.save();
    x.rotate((i * Math.PI) / 30);
    x.lineWidth = i % 5 ? 2 : 6;
    x.beginPath();
    x.moveTo(0, -232);
    x.lineTo(0, i % 5 ? -220 : -210);
    x.stroke();
    x.restore();
  }
  x.lineWidth = 2;
  x.beginPath();
  x.arc(0, 0, 234, 0, 7);
  x.stroke();
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '600 52px "Cormorant Garamond", Georgia, serif';
  'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((n, i) => {
    x.save();
    x.rotate((i * Math.PI) / 6);
    x.translate(0, -174);
    x.fillText(n, 0, 0);
    x.restore();
  });
}

// ==================================================================== candle: burns down as the game grows old
function createCandle(G, surface) {
  const g = new THREE.Group();
  g.name = 'candle';
  const holder = lathe(
    [
      [0, 0.2],
      [25, 0.2],
      [27, 1.0],
      [27.4, 2.2],
      [26, 3.0],
      [22, 2.4],
      [14, 1.8],
      [8.6, 2.6],
      [6.4, 5],
      [5.2, 9],
      [6.8, 12],
      [8.6, 13.4],
      [9.2, 15],
      [9, 19],
      [8.2, 19.4],
      [7.6, 18.6],
      [0, 18.4],
    ],
    64,
    5,
  );
  const ring = at(new THREE.TorusGeometry(6.4, 1.25, 12, 32), 29, 6.2, 0, 0, 0, 0, [1, 0.8, 1]);
  g.add(mesh(merge([holder, ring]), G.mat.brassObj));
  const wax = new THREE.MeshStandardMaterial({ color: 0xeadfc4, roughness: 0.42 });
  const uTop = { value: 40 },
    uGlow = { value: 1 };
  wax.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(wax, sh);
    sh.uniforms.uTop = uTop;
    sh.uniforms.uGlow = uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH; uniform float uTop; uniform float uGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        `float wd = max( uTop - vH, 0.0 ); totalEmissiveRadiance += ( vec3( 1.0, 0.42, 0.12 ) * exp( - wd * 0.09 ) * 1.5 + vec3( 1.0, 0.22, 0.04 ) * exp( - wd * 0.035 ) * 0.28 ) * uGlow;`,
      );
  };
  const body = new THREE.Mesh(new THREE.BufferGeometry(), wax);
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const wick = mesh(at(cyl(0.35, 0.28, 4.4, 8), 0, 2, 0, 0.12), new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1 }));
  g.add(wick);
  const api = {
    group: g,
    flame: null,
    height: 0,
    light: new THREE.Vector3(),
    /** h = wax above the holder in metres */
    setHeight(h) {
      api.height = h;
      const y0 = 17,
        y = y0 + h;
      uTop.value = y;
      body.geometry.dispose();
      const parts = [
        lathe(
          [
            [7.4, y0],
            [7.3, y - 2.4],
            [7.0, y - 0.6],
            [6.1, y],
            [4.9, y - 0.2],
            [2.4, y - 1.7],
            [0, y - 2.1],
          ],
          40,
          5,
        ),
      ];
      // runs of wax
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + 0.4,
          l = Math.min(h * 0.9, 5 + ((i * 7.3) % 1) * 4 + ((i * 37) % 11) * 1.8),
          r = 0.8 + ((i * 13) % 7) * 0.11;
        parts.push(
          at(
            lathe(
              [
                [0, -l],
                [r * 1.15, -l + 0.8],
                [r * 1.25, -l + 1.8],
                [r * 0.8, -l * 0.5],
                [r * 0.7, -1],
                [0, 0],
              ],
              10,
              4,
            ),
            Math.cos(a) * 6.9,
            y - 0.4,
            Math.sin(a) * 6.9,
            0,
            0,
            0,
          ),
        );
      }
      body.geometry = merge(parts);
      wick.position.y = y - 1.9;
      api.tip = y + 1.6;
      if (api.flame) api.flame.y = TABLE_Y + api.tip;
    },
  };
  api.setHeight(26);
  return api;
}

// ==================================================================== score sheet and pen
function createSheet(G, surface) {
  const g = new THREE.Group();
  g.name = 'sheet';
  const W = 104,
    H = 150,
    c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1476;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(W, H, 24, 30).rotateX(-Math.PI / 2),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i) / W,
      Z = p.getZ(i) / H;
    const curl = Math.pow(Math.max(0, X + Z - 0.62), 2) * 46 + Math.pow(Math.max(0, -X - Z - 0.72), 2) * 60;
    p.setY(i, 0.5 + curl + 0.35 * Math.sin(X * 5 + Z * 3));
  }
  geo.computeVertexNormals();
  const paper = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0 }));
  paper.castShadow = paper.receiveShadow = true;
  g.add(paper);
  // fountain pen
  const black = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.16 });
  const pen = new THREE.Group();
  const L = (pts, m) => pen.add(mesh(at(lathe(pts, 28, 5), 0, 0, 0, 0, 0, Math.PI / 2), m));
  L(
    [
      [0, 0],
      [1.3, 0.2],
      [2.2, 2],
      [3.1, 14],
      [3.6, 30],
      [3.7, 44, 1],
      [3.7, 44],
    ],
    black,
  );
  L(
    [
      [3.75, 44],
      [4.2, 44.4],
      [4.2, 47.4],
      [3.75, 47.8],
    ],
    G.mat.brassObj,
  );
  L(
    [
      [3.7, 47.8, 1],
      [3.7, 47.8],
      [3.5, 70],
      [2.7, 84],
      [2.0, 86],
    ],
    black,
  );
  L(
    [
      [1.9, 86],
      [2.1, 86.4],
      [2.0, 92],
      [1.2, 93],
    ],
    G.mat.brassObj,
  );
  {
    const n = new THREE.Shape();
    n.moveTo(-1.4, 0);
    n.lineTo(1.4, 0);
    n.quadraticCurveTo(1.7, 4, 0, 11);
    n.quadraticCurveTo(-1.7, 4, -1.4, 0);
    pen.add(
      mesh(
        at(new THREE.ExtrudeGeometry(n, { depth: 0.4, bevelEnabled: false }), -92, 0, 0.6, -Math.PI / 2, 0, Math.PI / 2),
        G.mat.brassObj,
      ),
    );
  }
  pen.position.set(38, 3.8, 62);
  pen.rotation.set(0, 0.95, 0);
  g.add(pen);
  const api = {
    group: g,
    canvas: c,
    texture: tex,
    moves: [],
    /** moves in short notation, White first */
    write(moves, head = {}) {
      api.moves = moves;
      api.head = head;
      drawSheet(x, moves, head);
      tex.needsUpdate = true;
    },
  };
  api.write([]);
  document.fonts?.ready.then(() => api.write(api.moves, api.head));
  return api;
}
function drawSheet(x, moves, head) {
  const W = 1024,
    H = 1476;
  x.setTransform(1, 0, 0, 1, 0, 0);
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#efe6d0');
  g.addColorStop(1, '#e2d5b6');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.globalAlpha = 0.05;
  for (let i = 0; i < 700; i++) {
    x.fillStyle = i % 2 ? '#7a5a30' : '#fff';
    x.fillRect((i * 733) % W, (i * 947) % H, 2 + (i % 9), 1 + (i % 3));
  }
  x.globalAlpha = 1;
  // ring of a cup
  x.strokeStyle = 'rgba(120,78,34,.16)';
  x.lineWidth = 9;
  x.beginPath();
  x.arc(760, 1240, 120, 0.3, 5.7);
  x.stroke();
  x.lineWidth = 3;
  x.beginPath();
  x.arc(764, 1236, 128, 0, 6.3);
  x.stroke();
  x.fillStyle = '#4b3b28';
  x.textAlign = 'center';
  x.font = '600 58px "Cormorant Garamond", Georgia, serif';
  x.fillText('SCORE', W / 2, 92);
  x.strokeStyle = '#6b563a';
  x.lineWidth = 2.5;
  x.beginPath();
  x.moveTo(90, 118);
  x.lineTo(W - 90, 118);
  x.stroke();
  const top = 220,
    rh = 38,
    rows = 30;
  x.lineWidth = 1.4;
  x.strokeStyle = 'rgba(107,86,58,.6)';
  for (let i = 0; i <= rows; i++) {
    x.beginPath();
    x.moveTo(70, top + i * rh);
    x.lineTo(W - 70, top + i * rh);
    x.stroke();
  }
  for (const X of [70, 130, 330, 512, 572, 772, W - 70]) {
    x.beginPath();
    x.moveTo(X, top);
    x.lineTo(X, top + rows * rh);
    x.stroke();
  }
  x.fillStyle = '#6b563a';
  x.font = '26px "Cormorant Garamond", Georgia, serif';
  for (let i = 0; i < rows * 2; i++) x.fillText(i + 1, i < rows ? 100 : 542, top + (i % rows) * rh + 28);
  const hand = '"La Belle Aurore", "Caveat", "Segoe Script", "Bradley Hand", cursive';
  x.fillStyle = '#1c2850';
  x.textAlign = 'left';
  x.font = `36px ${hand}`;
  x.fillText(head.white || '', 110, 176);
  x.fillText(head.black || '', 560, 176);
  x.font = `33px ${hand}`;
  // the moves before this evening: written in a hurry, nobody can read them. Then ours
  const s0 = Math.max(0, (head.start || 1) - 1) * 2,
    all = s0 + moves.length,
    skip = Math.max(0, Math.ceil((all - rows * 4) / 2) * 2);
  const cell = (k) => {
    const n = k >> 1;
    return [
      (n < rows ? 144 : 586) + (k % 2) * 200 + ((k * 37) % 7) - 3,
      top + (n % rows) * rh + 28 - ((k * 17) % 5),
      (((k * 29) % 11) - 5) * 0.006,
    ];
  };
  x.strokeStyle = 'rgba(28,40,80,.62)';
  x.lineWidth = 2.3;
  x.lineCap = x.lineJoin = 'round';
  for (let k = 0; k < Math.min(s0, rows * 4); k++) {
    const [X, Y] = cell(k);
    let u = X,
      v = Y - 6;
    x.beginPath();
    x.moveTo(u, v - 12);
    const l = 5 + ((k * 7) % 6);
    for (let i = 0; i < l; i++) {
      const w = 7 + ((k * 13 + i * 5) % 7),
        up = ((k * 11 + i * 17) % 5) * 4;
      x.quadraticCurveTo(u + w * 0.2, v - 8 - up, u + w * 0.6, v - (i % 3 ? 2 : 13));
      u += w;
      x.lineTo(u, v + ((k + i) % 3) * 2);
    }
    x.stroke();
  }
  moves.forEach((m, i) => {
    const k = s0 + i - skip;
    if (k < 0) return;
    const [X, Y, r] = cell(k);
    x.save();
    x.translate(X, Y);
    x.rotate(r);
    x.fillText(m, 0, 0);
    x.restore();
  });
}
/** the pen's hand: comes after the first picture, then everything handwritten is written again */
export function loadHand(board) {
  const f = new FontFace('La Belle Aurore', `url(${new URL('../../assets/fonts/la-belle-aurore.woff2', import.meta.url).href})`);
  return f
    .load()
    .then((q) => {
      document.fonts.add(q);
      board.sheet.write(board.sheet.moves, board.sheet.head);
    })
    .catch((e) => console.warn('font:', e.message));
}
