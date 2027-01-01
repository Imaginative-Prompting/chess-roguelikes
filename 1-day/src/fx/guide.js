// The floor shows, very quietly, how your piece moves: a bishop's diagonals, a rook's files, the eight squares of a knight.
// Beside a giant you are small: then a thin ring lies around your feet, with a notch where you look.
// And whoever is in the air has a shadow right below him, the higher he is the smaller and the darker: so you read the height without looking up.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export function createGuide(G) {
  const u = {
    ...depthUniforms(G.view),
    uT: { value: 0 },
    uC: { value: new THREE.Vector2() },
    uP: { value: new THREE.Vector2() },
    uK: { value: 0 },
    uKind: { value: 0 },
    uN: { value: 4 },
    uOff: { value: 0 },
    uHot: { value: new THREE.Vector2(0, 0) },
    uLen: { value: 9 },
    uAim: { value: 0 },
    uDrop: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    uRing: { value: new THREE.Vector2() },
    uSpots: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -1)) },
  };
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.5, 1),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( position, 1.0 ); }',
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform float uT; uniform vec2 uC; uniform vec2 uP; uniform float uK; uniform int uKind; uniform float uN; uniform float uOff; uniform vec2 uHot; uniform float uLen; uniform float uAim; uniform vec2 uRing; /* how much, yaw */ uniform vec3 uSpots[ 8 ]; uniform vec4 uDrop[ 3 ]; /* x z r how dark */
      void main() { vec3 S = sceneP(); float up = smoothstep( 0.30, 0.08, S.y ) * step( -0.4, S.y ); if ( up <= 0.0 ) discard; vec2 w = S.xz - uC; if ( max( abs( w.x ), abs( w.y ) ) > 12.0 ) discard; vec2 p = w - uP; float r = length( p ); float px = sceneZ() / uProj.z; vec3 gold = vec3( 1.0, 0.66, 0.24 ); float e = 0.0;
        if ( uKind == 1 ) { // rays. yaw 0 looks to -z
          float a = atan( - p.x, - p.y ), da = 6.2831853 / uN; float q = a - uOff; q = q - da * floor( q / da + 0.5 ); float d = abs( sin( q ) ) * r; float al = cos( q ) * r; float base = ( 1.0 - smoothstep( 0.016, 0.016 + px * 1.4, d ) ) * smoothstep( 0.9, 2.2, al ) * ( 1.0 - smoothstep( uLen * 0.55, uLen, al ) ); base *= 0.55 + 0.45 * step( 0.5, fract( al * 1.25 ) ); e += base * mix( 0.13, 0.30, uAim );
          float h = a - uHot.x; h -= 6.2831853 * floor( h / 6.2831853 + 0.5 ); float hd = abs( sin( h ) ) * r, hl = cos( h ) * r; float hot = ( 1.0 - smoothstep( 0.028, 0.028 + px * 1.4, hd ) + 0.35 * exp( - hd * hd * 60.0 ) ) * smoothstep( 0.8, 1.6, hl ) * ( 1.0 - smoothstep( uLen * 0.7, uLen, hl ) ) * ( 0.65 + 0.35 * smoothstep( 0.3, 0.6, fract( hl * 0.8 - uT * 2.2 ) ) ); e += hot * uHot.y * mix( 0.34, 0.80, uAim ); }
        else { for ( int i = 0; i < 8; i ++ ) { if ( uSpots[ i ].z < -0.5 ) continue; vec2 v = w - uSpots[ i ].xy; float d = length( v ), pick = uSpots[ i ].z; float R = 0.62 + 0.10 * pick * sin( uT * 6.0 ); float ln = 1.0 - smoothstep( 0.02 + 0.015 * pick, 0.02 + 0.015 * pick + px * 1.4, abs( d - R ) ); e += ln * mix( mix( 0.05, 0.22, uAim ), mix( 0.26, 1.1, uAim ), pick ) + pick * exp( - d * d * 3.5 ) * 0.20 * uAim;
            if ( pick > 0.5 ) { vec2 t = uSpots[ i ].xy - uP; vec2 c = abs( t.x ) > abs( t.y ) ? vec2( uSpots[ i ].x, uP.y ) : vec2( uP.x, uSpots[ i ].y ); float d1 = 9.0; { vec2 a = uP, b = c, ab = b - a; float h = clamp( dot( w - a, ab ) / max( dot( ab, ab ), 1e-3 ), 0.0, 1.0 ); d1 = length( w - a - ab * h ); a = c; b = uSpots[ i ].xy; ab = b - a; h = clamp( dot( w - a, ab ) / max( dot( ab, ab ), 1e-3 ), 0.0, 1.0 ); d1 = min( d1, length( w - a - ab * h ) ); } e += ( 1.0 - smoothstep( 0.018, 0.018 + px * 1.4, d1 ) ) * smoothstep( 0.7, 1.2, r ) * smoothstep( R, R + 0.05, d ) * mix( 0.10, 0.55, uAim ); } } }
        vec3 c = gold * e * uK; float dark = 0.0;
        if ( uRing.x > 0.0 && r < 1.7 ) { float R = 0.86, d = abs( r - R ), h = atan( - p.x, - p.y ) - uRing.y; h -= 6.2831853 * floor( h / 6.2831853 + 0.5 ); float gapA = smoothstep( 0.30, 0.36, abs( h ) ), ln = ( 1.0 - smoothstep( 0.022, 0.022 + px * 1.5, d ) ) * gapA; vec2 q = vec2( sin( h ), cos( h ) ) * r; float tri = max( abs( q.x ) * 1.25 + ( q.y - 1.12 ) * 0.72, 0.90 - q.y ); float nt = 1.0 - smoothstep( 0.0, px * 1.5, tri );
          dark = max( exp( - pow( ( r - R ) / 0.20, 2.0 ) ) * 0.42, 0.85 * max( gapA * ( 1.0 - smoothstep( 0.050 + px * 1.5, 0.050 + px * 3.0, d ) ), 1.0 - smoothstep( 0.02 + px * 1.5, 0.02 + px * 3.0, tri ) ) ) * uRing.x; /* on marble a pale line needs a dark one on both sides, at least one and a half pixels of it, and so does the notch */ c = c * ( 1.0 - dark ) + vec3( 1.0, 0.84, 0.55 ) * ( max( ln, nt ) * 1.15 + exp( - d * d * 90.0 ) * 0.10 ) * uRing.x; }
        for ( int i = 0; i < 3; i ++ ) if ( uDrop[ i ].w > 0.0 ) { float q = length( w - uDrop[ i ].xy ) / uDrop[ i ].z; float s = uDrop[ i ].w * ( 1.0 - smoothstep( 0.35, 1.0, q ) ); c *= 1.0 - s * 0.7; dark = 1.0 - ( 1.0 - dark ) * ( 1.0 - s ); }
        gl_FragColor = vec4( c * up, dark * up ); }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 0.5;
  m.userData.aim = true;
  /* not on photographs */ G.view.fxScene.add(m);
  let k = 0,
    hk = 0,
    last = '';
  const RAYS = { b: [4, Math.PI / 4], r: [4, 0], q: [8, 0], k: [8, 0], p: [4, Math.PI / 4] };
  return {
    /** g: {kind, hot, spots, pick} of the fight, X Z: middle of the room, hero: {rx, rz} */
    update(dt, g, X, Z, hero, ring = 0, ents = null) {
      let n = 0;
      const D = u.uDrop.value;
      if (ents)
        for (const e of ents)
          if (e.ry > 0.2 && !e.dead && e.height < 5 && n < 3) {
            const q = Math.min(1, e.ry / 3.2);
            D[n++].set(e.rx, e.rz, (e.r || 0.6) * (2.1 - 1.0 * q), Math.min(1, (e.ry - 0.2) * 2.5) * (0.42 + 0.34 * q));
          }
      for (let i = n; i < 3; i++) D[i].w = 0;
      u.uT.value += dt;
      const on = !!g && !!hero && !hero.dead,
        R = u.uRing.value;
      R.x += ((ring && hero && !hero.dead ? ring : 0) - R.x) * (1 - Math.exp(-dt * (hero?.dead ? 16 : 5)));
      if (hero) R.y = hero.aiming === false ? (hero.ryaw ?? hero.yaw) : (hero.aimYaw ?? hero.yaw);
      if (on && g.kind !== last) {
        last = g.kind;
        k = 0;
      }
      const hot = on && g.hot != null && g.hot >= -7 && g.hot !== -1;
      const want = !on ? 0 : g.kind === 'p' ? (hot ? 1 : 0) : 1;
      k += (want - k) * (1 - Math.exp(-dt * 7));
      hk += ((hot ? 1 : 0) - hk) * (1 - Math.exp(-dt * 12));
      m.visible = k > 0.01 || R.x > 0.01 || n > 0;
      if (!m.visible) return;
      if (hero) {
        m.position.set(X, 0, Z);
        m.scale.set(24.4, 1, 24.4);
        u.uC.value.set(X, Z);
        if (!hero.dead) u.uP.value.set(hero.rx ?? hero.x, hero.rz ?? hero.z);
        /* a fallen one: his ring goes out where he was struck */ u.uK.value = k;
      }
      if (!on) return;
      u.uAim.value += ((g.aim ? 1 : 0) - u.uAim.value) * (1 - Math.exp(-dt * 14));
      m.position.set(X, 0, Z);
      m.scale.set(24.4, 1, 24.4);
      u.uC.value.set(X, Z);
      u.uP.value.set(hero.rx ?? hero.x, hero.rz ?? hero.z);
      u.uK.value = k;
      if (g.kind === 'n') {
        u.uKind.value = 2;
        const s = g.spots || [];
        for (let i = 0; i < 8; i++) {
          const q = s[i];
          if (!q) u.uSpots.value[i].z = -1;
          else {
            const x = q.x ?? q[0],
              z = q.z ?? q[1];
            const pk = g.pick && Math.abs((g.pick.x ?? g.pick[0]) - x) < 0.01 && Math.abs((g.pick.z ?? g.pick[1]) - z) < 0.01;
            u.uSpots.value[i].set(x, z, pk ? 1 : 0);
          }
        }
      } else {
        const r = RAYS[g.kind] || RAYS.q;
        u.uKind.value = 1;
        u.uN.value = r[0];
        u.uOff.value = r[1];
        u.uLen.value = g.kind === 'p' ? 5 : 11;
        if (hot) u.uHot.value.x = g.hot;
        u.uHot.value.y = hk;
      }
    },
    off() {
      m.visible = false;
      k = 0;
      u.uRing.value.x = 0;
    },
  };
}
