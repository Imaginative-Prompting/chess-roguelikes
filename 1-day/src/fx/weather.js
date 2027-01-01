// What comes down in a place without a roof: snow, ash, rain, leaves, petals. One draw call; the graphics card moves everything, we only say what it is and where the wind goes.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

// speed (m/s), rest (seconds on the ground), sway, size, spin, colours a..b (linear)
export const KINDS = {
  snow: { id: 0, n: 700, speed: 1.15, rest: 0.5, sway: 0.5, size: 0.034, spin: 0, a: [0.95, 1.0, 1.08], b: [0.8, 0.9, 1.05] },
  ash: { id: 1, n: 260, speed: 0.55, rest: 4, sway: 0.8, size: 0.05, spin: 1.6, a: [0.1, 0.1, 0.1], b: [0.42, 0.4, 0.38] },
  leaves: { id: 2, n: 150, speed: 1.0, rest: 9, sway: 1.1, size: 0.12, spin: 2.6, a: [0.62, 0.2, 0.03], b: [0.7, 0.42, 0.06] },
  petals: { id: 3, n: 240, speed: 0.75, rest: 8, sway: 1.0, size: 0.062, spin: 3.2, a: [0.95, 0.62, 0.68], b: [1.0, 0.9, 0.9] },
  rain: {
    id: 4,
    n: 1000,
    speed: 15,
    rest: 0.32,
    sway: 0,
    size: 0.011,
    spin: 0,
    len: 0.55,
    al: 0.2,
    a: [0.55, 0.62, 0.75],
    b: [0.7, 0.75, 0.85],
  },
  blizzard: {
    id: 5,
    n: 1100,
    speed: 4.4,
    rest: 0,
    sway: 0.12,
    size: 0.02,
    spin: 0,
    len: 0.26,
    al: 0.62,
    a: [0.95, 1.0, 1.08],
    b: [0.8, 0.9, 1.05],
  }, // snow that flies
};
export function createWeather(G, N = 1100) {
  const q = new THREE.PlaneGeometry(2, 2),
    geo = new THREE.InstancedBufferGeometry();
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  const r = new Float32Array(N * 4);
  for (let i = 0; i < r.length; i++) r[i] = Math.random();
  geo.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4));
  geo.instanceCount = 0;
  const u = {
    ...depthUniforms(G.view),
    uT: { value: 0 },
    uC: { value: new THREE.Vector3() },
    uW: { value: new THREE.Vector2(0.4, 0.2) },
    uP: { value: new THREE.Vector4() },
    uS: { value: new THREE.Vector4() },
    uA: { value: new THREE.Vector3() },
    uB: { value: new THREE.Vector3() },
    uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) },
    uId: { value: 0 },
    uAl: { value: 0.2 },
    uK: { value: 0 },
    uH: { value: 10 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute vec4 aR; uniform float uT, uId, uK, uH; uniform vec3 uC; uniform vec2 uW; uniform vec4 uP, uS; uniform vec4 uProj; varying vec2 vU; varying vec4 vI; varying float vZ; varying vec3 vNo;
      float h( float x ) { return fract( sin( x * 91.345 ) * 47453.5453 ); }
      void main() {
        vU = position.xy; float sp = uP.x * ( 0.7 + 0.6 * aR.w ), fall = uH / sp, cyc = fall + uP.y * ( 0.6 + 0.8 * aR.z ), T = uT + aR.w * 173.0, c = floor( T / cyc ), t = T - c * cyc, down = max( t - fall, 0.0 ), air = min( t, fall );
        vec2 xz = vec2( h( aR.x * 13.0 + c * 0.71 ), h( aR.y * 17.0 + c * 0.37 ) ) * 2.0 * uP.w - uP.w; xz += uW * ( air - fall ) * ( 0.75 + 0.5 * aR.z ); float y = uH - air * sp;
        float a = aR.x * 6.28 + air * uS.y * ( aR.y - 0.5 ) * 2.0, b = aR.z * 6.28 + air * uS.y * ( 0.5 + aR.x ); xz += uP.z * vec2( sin( air * 1.3 + aR.x * 40.0 ), cos( air * 1.1 + aR.y * 40.0 ) ) * smoothstep( 0.0, 0.7, y );
        vec3 p = uC + vec3( xz.x, max( y, 0.03 ) , xz.y ); float s = uS.x * ( 0.65 + 0.8 * aR.z ), ground = smoothstep( 0.25, 0.0, y ), life = smoothstep( 0.0, 0.6, t ) * ( 1.0 - smoothstep( 0.7, 1.0, down / max( cyc - fall, 0.01 ) ) );
        vec3 view = ( viewMatrix * vec4( p, 1.0 ) ).xyz; vNo = vec3( 0.0, 1.0, 0.0 ); vI = vec4( aR.x, down, aR.z, life );
        if ( uId < 0.5 || uId > 3.5 ) {
          if ( uId > 3.5 && down > 0.0 ) { p.y = 0.04; float w = 0.05 + down * 0.55; p.xz += vU * w; view = ( viewMatrix * vec4( p, 1.0 ) ).xyz; vI.y = down / max( cyc - fall, 0.01 ); }
          else if ( uId > 3.5 ) { vec3 v = normalize( ( viewMatrix * vec4( uW.x, - sp, uW.y, 0.0 ) ).xyz ); vec2 d = normalize( v.xy + 1e-4 ); view.xy += d * vU.y * uS.z * ( 0.6 + 0.6 * aR.z ) + vec2( - d.y, d.x ) * vU.x * s; vI.y = -1.0; }
          else view.xy += vU * s; }
        else { b *= 1.0 - ground; vec3 X = vec3( cos( a ), 0.0, sin( a ) ), Z = vec3( - sin( a ) * cos( b ), sin( b ), cos( a ) * cos( b ) ); vNo = cross( Z, X ); vec3 o = X * vU.x * s + Z * vU.y * s * 1.35; o.y += ground * 0.012; view = ( viewMatrix * vec4( p + o, 1.0 ) ).xyz; }
        vZ = - view.z; vI.w *= smoothstep( 1.2, 3.6, vZ ); /* nothing flies right in front of the lens: a snowflake would be as thick as an arm */ gl_Position = projectionMatrix * vec4( view, 1.0 ); if ( aR.y * 1.02 > uK || life <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    fragmentShader:
      DEPTH_GLSL +
      /* glsl */ `uniform float uId, uAl; uniform vec3 uA, uB, uAmb; varying vec2 vU; varying vec4 vI; varying float vZ; varying vec3 vNo;
      void main() { float r = length( vU ), a = 0.0; vec3 c = mix( uA, uB, vI.x ); float li = 0.6 + 0.5 * abs( vNo.y );
        if ( uId < 0.5 ) { a = smoothstep( 1.0, 0.35, r ) * 0.85; li = 1.15; }
        else if ( uId < 1.5 ) { float e = 0.62 + 0.3 * sin( atan( vU.y, vU.x ) * 3.0 + vI.x * 20.0 ) * cos( atan( vU.y, vU.x ) * 5.0 + vI.z * 9.0 ); a = smoothstep( e, e - 0.25, r ) * 0.9; }
        else if ( uId < 2.5 ) { float y = vU.y, w = 0.62 * pow( max( 1.0 - y * y, 0.0 ), 0.8 ) * ( 1.0 - 0.32 * y ); w *= 0.86 + 0.14 * cos( y * 22.0 ); a = smoothstep( w, w - 0.10, abs( vU.x ) ); float vein = smoothstep( 0.05, 0.0, abs( vU.x ) ) + 0.5 * smoothstep( 0.10, 0.0, abs( fract( y * 3.5 - abs( vU.x ) * 1.6 ) - 0.5 ) - 0.42 ); c *= 0.82 + 0.35 * vein + 0.25 * sin( vI.z * 50.0 + y * 3.0 ); }
        else if ( uId < 3.5 ) { float y = vU.y, w = 0.78 * sqrt( max( 1.0 - y * y, 0.0 ) ) * ( 0.75 + 0.25 * y ); a = smoothstep( w, w - 0.15, abs( vU.x ) ) * ( 1.0 - smoothstep( 0.10, 0.0, abs( vU.x ) ) * step( 0.72, y ) ); c = mix( c, vec3( 0.95, 0.45, 0.55 ), 0.45 * smoothstep( 0.0, -1.0, y ) ); }
        else if ( vI.y < 0.0 ) { a = ( 1.0 - abs( vU.x ) ) * ( 1.0 - vU.y * vU.y ) * uAl; li = 1.0; }
        else { float w = abs( r - 0.80 ); a = smoothstep( 0.16, 0.0, w ) * ( 1.0 - vI.y ) * 0.30; li = 1.0; }
        a *= vI.w * step( 0.0, sceneZ() - vZ + 0.06 ); if ( a < 0.004 ) discard; gl_FragColor = vec4( c * uAmb * li * a, a ); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.visible = false;
  G.view.fxScene.add(mesh);
  let kind = null,
    next = null,
    turnK = 1,
    turnIn = 1;
  const api = {
    mesh,
    get kind() {
      return kind;
    },
    k: 0,
    /** kind: one of KINDS or null; x z: middle of the place; half: how far it reaches; k: how much of it, 0..1; wind [x, z] m/s; a, b: other colours */
    set(name, { x = 0, z = 0, half = 14, k = 1, wind = [0.5, 0.25], a, b, size = 1, height = 10 } = {}) {
      const s = KINDS[name];
      kind = s ? name : null;
      mesh.visible = false;
      if (!next) turnK = 1;
      if (!s) {
        next = null;
        api.k = 0;
        geo.instanceCount = 0;
        return;
      }
      geo.instanceCount = Math.min(N, s.n);
      api.amount = k;
      u.uId.value = s.id;
      u.uC.value.set(x, 0, z);
      u.uW.value.set(...wind);
      u.uP.value.set(s.speed, s.rest, s.sway, half);
      u.uS.value.set(s.size * size, s.spin, s.len || 0, 0);
      u.uAl.value = s.al || 0.2;
      u.uA.value.set(...(a || s.a));
      u.uB.value.set(...(b || s.b));
      u.uH.value = height;
    },
    /** it changes while one stands in it: what falls now thins out, then the other comes. (The wind can't simply be turned up: everything in the air would jump) */
    turn(name, o, { out = 0.6, into = 1.4 } = {}) {
      next = { name, o, out, into };
      G.bus?.emit?.('weather', { kind: name, k: o?.k ?? 1, wind: o?.wind || [0, 0], out, into });
    },
    /** grow: 0..1, the room is there */
    update(dt, amb, grow = 1) {
      if (next) {
        turnK -= dt / next.out;
        if (turnK <= 0 || !kind) {
          api.set(next.name, next.o);
          turnIn = next.into;
          next = null;
          turnK = 0;
        }
      } else if (turnK < 1) turnK = Math.min(1, turnK + dt / turnIn);
      if (!kind) return;
      api.k = grow * api.amount * Math.max(0, turnK);
      u.uK.value = api.k;
      mesh.visible = api.k > 0.01;
      u.uT.value += dt;
      u.uAmb.value.copy(amb).multiplyScalar(1 - 0.86 * (G.fx?.dark?.k || 0)); /* (what falls through a dark hall is dark: dark.js) */
    },
  };
  return api;
}
