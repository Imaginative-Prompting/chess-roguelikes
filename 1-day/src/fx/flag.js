// WINNING ON TIME (the card Hanging Flag, S3, round 8). Over his head hangs the face of an old chess clock: the long hand goes up to twelve and lifts a small red flag with it.
// There it trembles, and sinks as his life runs out; when it falls, he has lost on time. ent.flag: 0 .. 0.5 the hand rises, 0.5 .. 1 the flag hangs lower and lower (fight/sim/effects.js hanging)
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export function createFlag(G) {
  const u = {
    ...depthUniforms(G.view),
    uAt: { value: new THREE.Vector4() },
    uK: { value: new THREE.Vector4() },
    uS: { value: new THREE.Vector2() },
    uAmb: { value: new THREE.Color(0.1, 0.09, 0.08) },
  };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      name: 'clockFlag',
      uniforms: u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `uniform vec4 uAt; uniform vec2 uS; varying vec2 vP; varying float vZ; void main() { vP = position.xy * 1.12; vec4 c = viewMatrix * vec4( uAt.xyz, 1.0 ); c.xy += uS + position.xy * uAt.w * 1.12; vZ = - c.z; gl_Position = projectionMatrix * c; }`,
      fragmentShader:
        DEPTH_GLSL +
        /* glsl */ `uniform vec4 uK; /* the hand 0..1, the flag 0 down 1 level, how much, glow */ uniform vec3 uAmb; varying vec2 vP; varying float vZ;
      float seg( vec2 p, vec2 a, vec2 b ) { vec2 u = p - a, v = b - a; return length( u - v * clamp( dot( u, v ) / dot( v, v ), 0.0, 1.0 ) ); }
      void main() {
        vec2 p = vP; float r = length( p ), px = fwidth( vP.y ), aa = px * 0.9; if ( r > 1.0 + aa ) discard;
        // the light of the room, but never burnt out: it has to be read in the ruins and in the morning palace alike
        float al = dot( uAmb, vec3( 0.3, 0.55, 0.15 ) ); vec3 lit = mix( vec3( 1.0 ), uAmb / max( al, 1e-3 ), 0.45 ) * mix( 0.40, 0.62, smoothstep( 0.03, 0.5, al ) );
        vec3 ink = vec3( 0.022, 0.015, 0.012 ), c = vec3( 0.98, 0.86, 0.64 ) * ( 1.0 - 0.20 * r * r ); vec2 L = vec2( - 0.50, 0.866 );
        c *= 1.0 - 0.55 * smoothstep( 0.60, 0.84, length( p + L * 0.10 ) );      // the bezel throws its shadow on the enamel
        // twelve strokes and the track of the minutes
        float a = atan( p.x, p.y ), da = 6.2831853 / 12.0, n = floor( a / da + 0.5 ), q = abs( a - da * n ) * r, big = step( abs( mod( n + 12.0, 3.0 ) ), 0.5 ), w = max( mix( 0.024, 0.042, big ), px * 0.55 );
        c = mix( c, ink, 0.92 * ( 1.0 - smoothstep( w - aa, w + aa, q ) ) * smoothstep( - aa, aa, r - mix( 0.60, 0.53, big ) ) * smoothstep( - aa, aa, 0.745 - r ) );
        c = mix( c, ink, 0.55 * ( 1.0 - smoothstep( 0.0, px * 1.1, abs( r - 0.775 ) - 0.006 ) ) );
        // the hands: the short one stands on the full hour when the long one is up
        float th = mix( - 1.25, 0.0, uK.x ), hh = 2.0944 + th / 12.0; vec2 dl = vec2( sin( th ), cos( th ) ), ds = vec2( sin( hh ), cos( hh ) ), sh = vec2( 0.030, - 0.045 );
        float tl = clamp( dot( p, dl ) / 0.74, 0.0, 1.0 ), ts = clamp( dot( p, ds ) / 0.46, 0.0, 1.0 );
        float hl = seg( p, - 0.14 * dl, 0.74 * dl ) - mix( 0.046, 0.016, tl ), hs = seg( p, - 0.10 * ds, 0.46 * ds ) - mix( 0.030, 0.066, sin( 3.1416 * min( 1.0, ts * 1.15 ) ) );
        // the flag, on its pin
        vec2 o = vec2( 0.075, 0.66 ); float f = mix( - 1.50, 0.10, uK.y ); vec2 d = vec2( - cos( f ), sin( f ) ), e = p - o, m = vec2( - d.y, d.x ); float x = dot( e, d ), y = dot( e, m );
        float fd = max( max( - x, x - 0.60 ), abs( y ) - ( 0.030 + 0.20 * smoothstep( 0.12, 0.60, x ) ) ), x2 = dot( e - sh, d ), y2 = dot( e - sh, m ), fs = max( max( - x2, x2 - 0.60 ), abs( y2 ) - ( 0.030 + 0.20 * smoothstep( 0.12, 0.60, x2 ) ) );
        c *= 1.0 - 0.42 * ( 1.0 - smoothstep( - 0.03, 0.05, min( fs, min( seg( p - sh, vec2( 0.0 ), 0.74 * dl ) - 0.03, seg( p - sh, vec2( 0.0 ), 0.46 * ds ) - 0.04 ) ) ) );
        c = mix( c, ink, 1.0 - smoothstep( - aa, aa, min( min( hl, hs ), r - 0.088 ) ) );
        float on = 1.0 - smoothstep( - aa, aa, fd ); vec3 red = mix( vec3( 0.62, 0.010, 0.008 ), vec3( 1.0, 0.032, 0.018 ), smoothstep( - 0.20, 0.20, y ) ); c = mix( c, red, on ); c = mix( c, ink, 1.0 - smoothstep( - aa, aa, length( e ) - 0.045 ) );
        c *= lit; c += vec3( 1.0, 0.03, 0.012 ) * on * uK.w * 0.5;
        // the glass: a pale curve of a window in it
        float g = smoothstep( 0.80, 0.70, r ) * smoothstep( 0.86, 0.90, length( p - vec2( 0.34, - 0.42 ) ) ); c += lit * vec3( 0.95, 1.0, 1.05 ) * g * 0.16 * ( 1.0 - 0.75 * on );
        // the bezel: brass, turned on the lathe. It rises, has an edge, and falls to the glass
        float k = clamp( ( r - 0.82 ) / 0.18, 0.0, 1.0 ), up = mix( - 0.95, 0.95, smoothstep( 0.28, 0.62, k ) ), lam = 0.5 + 0.5 * dot( p / max( r, 1e-3 ), L ) * up; vec3 br = mix( vec3( 0.11, 0.052, 0.014 ), vec3( 0.92, 0.55, 0.17 ), lam * lam ) + vec3( 1.0, 0.82, 0.48 ) * pow( lam, 14.0 ) * 1.1;
        br *= 1.0 - 0.75 * smoothstep( 0.90, 1.0, k ); c = mix( c, br * lit * 1.25, smoothstep( 0.82 - aa, 0.82 + aa, r ) );
        al = ( 1.0 - smoothstep( 1.0 - aa, 1.0 + aa, r ) ) * uK.z * softDepth( vZ, 0.15 ); gl_FragColor = vec4( c * al, al ); }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 6;
  G.view.fxScene.add(m);
  let k = 0,
    hand = 0,
    flag = 0,
    v = 0,
    t = 0,
    side = 1,
    was = null,
    clear = 1;
  const V = new THREE.Vector3(),
    cam = G.view.camera;
  return {
    update(dt, S, x, z) {
      const e = S?.boss?.e || S?.foe,
        on =
          !!e &&
          !S.blind &&
          !S.boss?.e.grab /* (in his fist: the ring to stab him matters more) */ &&
          (e.flag || 0) > 0 &&
          !(S.over && !e.dead);
      if (e !== was) {
        was = e;
        hand = flag = v = 0;
        t = 0;
      }
      if (!on && k < 0.01) {
        m.visible = false;
        k = 0;
        return;
      }
      const gone = !on || e.dead;
      t = gone ? t + dt : 0;
      const want = on && t < 0.9 ? 1 : 0;
      k += (want - k) * (1 - Math.exp(-dt * (want ? 5 : 9)));
      const q = e?.flag || 0;
      hand += (Math.min(1, q * 2) - hand) * (1 - Math.exp(-dt * 8));
      const level = gone && e?.dead ? 0 : q < 0.5 ? Math.max(0, hand - 0.35) / 0.65 : 1 - 0.75 * (q - 0.5) * 2;
      v += ((level - flag) * 160 - v * 9) * Math.min(dt, 0.03);
      flag = Math.max(-0.12, flag + v * Math.min(dt, 0.03)); // it is a thin piece of metal: it swings
      const D = cam.position.distanceTo(V.set(x + (e.rx ?? e.x), (e.ry ?? e.y ?? 0) + e.height * 1.1, z + (e.rz ?? e.z))),
        r = (e.role === 'boss' ? 0.62 : 0.36) * Math.min(1, D / 13); // never larger in the picture than it is at 13 m (S2)
      u.uAt.value.set(
        x + (e.rx ?? e.x),
        (e.ry ?? e.y ?? 0) + e.height * (e.dead ? 0.95 : 1.08) + r + 0.12,
        z + (e.rz ?? e.z),
        r * (0.8 + 0.2 * k),
      );
      u.uK.value.set(
        hand,
        flag + (q >= 0.5 && !e.dead ? 0.05 * Math.sin(S.t * 41) : 0),
        k,
        q >= 0.5 && !e.dead ? 0.35 + 0.35 * Math.sin(S.t * 12.6) : 0,
      );

      // it never leaves the picture, nor hides behind the king's life at the top edge: there it hangs lower, and beside his crown
      const a = u.uAt.value;
      V.set(a.x, a.y, a.z).project(cam);
      const over =
        V.y +
        (r * 0.5) / Math.max(1, 0.268 * cam.position.distanceTo(a)) -
        (e.role === 'boss' ? 0.7 : 0.86 - 0.2 * Math.min(1, Math.max(0, (0.4 - Math.abs(V.x)) / 0.12)));
      side += ((V.x > 0.15 ? -1 : V.x < -0.15 ? 1 : Math.sign(side) || 1) - side) * (1 - Math.exp(-dt * 5));
      if (over > 0) {
        const h = Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(a),
          o = over * h;
        u.uS.value.set(side * Math.min(o * 1.5, r + (e.role === 'boss' ? 1.5 : 0.6)), -o);
      } else u.uS.value.set(0, 0);
      // and it never lies on the hero: where he stands behind it or in front of it, it is a breath on the glass (S2)
      const T = Math.tan((cam.fov * Math.PI) / 360),
        d = T * cam.position.distanceTo(a),
        px = V.x * cam.aspect + u.uS.value.x / d,
        py = V.y + u.uS.value.y / d,
        h = S.hero;
      V.set(x + (h.rx ?? h.x), (h.ry || 0) + h.height * 0.5, z + (h.rz ?? h.z));
      const dh = T * cam.position.distanceTo(V);
      V.project(cam);
      clear +=
        ((!h.dead && Math.hypot(V.x * cam.aspect - px, V.y - py) < r / d + (h.height * 0.42) / dh + 0.02 ? 0.18 : 1) - clear) *
        (1 - Math.exp(-dt * 10));
      u.uK.value.z = k * clear;
      const A = G.fx?.P?.uAmb?.value;
      if (A) u.uAmb.value.copy(A);
      m.visible = true;
    },
    off() {
      m.visible = false;
      k = 0;
      was = null;
      clear = 1;
    },
  };
}
