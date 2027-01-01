// Sparks, embers, smoke, dust, glows. One draw call. The graphics card moves them; we only say how each one starts.
import * as THREE from 'three';
import { DEPTH_GLSL, depthUniforms } from './common.js';

export const SPARK = 0,
  EMBER = 1,
  SMOKE = 2,
  DUST = 3,
  GLOW = 4,
  FLARE = 5,
  MOTE = 6,
  FEATHER = 7,
  SLASH = 8,
  CUT = 9,
  NEEDLE = 10,
  PUFF = 11,
  STRAW = 12; // FEATHER: a leaf
export function createParticles(G, N = 3200) {
  const S = 20,
    data = new Float32Array(N * S),
    buf = new THREE.InstancedInterleavedBuffer(data, S, 1);
  buf.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) data[i * S + 3] = -1e3;
  const geo = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  for (let i = 0; i < 5; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
  geo.instanceCount = N;
  const uT = { value: 0 },
    uRT = { value: 0 },
    uGone = { value: new THREE.Vector2(-1e9, 1) },
    uAmb = { value: new THREE.Color(0.2, 0.22, 0.26) };
  const shared = { ...depthUniforms(G.view), uT, uRT, uGone, uAmb, uKeyV: { value: new THREE.Vector3(0.4, 0.8, 0.4) } },
    make = (cover) =>
      new THREE.ShaderMaterial({
        name: 'particles',
        uniforms: { ...shared, uCover: { value: cover } },
        side: THREE.DoubleSide /* sparks and slashes turn along their way: half of them show their back */,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute vec4 a3; attribute vec4 a4; uniform float uT; uniform float uRT; uniform vec2 uGone; uniform float uCover; uniform vec4 uProj;
      varying vec2 vU; varying vec4 vC; varying vec4 vI; varying float vZ; varying vec2 vB; flat varying int vType;
      void main() {
        vType = int( a4.x + 0.5 ); bool now = vType == ${FLARE} || ( vType >= ${SLASH} && vType <= ${PUFF} ) || vType == ${GLOW}; /* flashes run on real time: slow motion is there to see the parts fly, not the flash */ float t = ( now ? uRT : uT ) - a0.w, life = a1.w, k = t / life; vU = uv; gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); bool covers = vType == ${SMOKE} || vType == ${DUST} || vType == ${PUFF}; if ( t < 0.0 || k >= 1.0 || covers != ( uCover > 0.5 ) ) return;
        float dr = max( a2.w, 0.001 ), e = ( 1.0 - exp( - dr * t ) ) / dr; vec3 p = a0.xyz + a1.xyz * e, v = a1.xyz * exp( - dr * t ); float g = a2.z; p.y -= 0.5 * g * t * t * ( dr > 1.5 ? 0.6 : 1.0 ); v.y -= g * t;
        // turbulence for light things
        float tb = a4.w; if ( tb > 0.0 ) p += tb * vec3( sin( t * 2.1 + a4.y * 40.0 + p.y * 1.3 ), 0.4 * sin( t * 1.7 + a4.y * 23.0 ), cos( t * 1.9 + a4.y * 31.0 + p.y ) ) * min( t, 1.0 );
        // sparks jump off the floor
        if ( a4.z > 0.0 && p.y < 0.03 ) { p.y = 0.03 + abs( p.y ) * a4.z * exp( - t * 1.5 ); v.y = abs( v.y ) * a4.z; }
        bool flat1 = vType == ${FEATHER} || vType == ${STRAW}; float gnd = 0.012 + 0.03 * fract( a4.y * 57.0 ); bool down = flat1 && p.y < gnd; if ( down ) p.y = gnd;
        float size = mix( a2.x, a2.y, vType == ${SMOKE} || vType == ${DUST} || vType == ${PUFF} ? 1.0 - ( 1.0 - k ) * ( 1.0 - k ) : k ); vec4 c = viewMatrix * vec4( p, 1.0 ); vec2 o = position.xy;
        if ( vType == ${SPARK} ) { vec3 vv = ( viewMatrix * vec4( v, 0.0 ) ).xyz; float sp = length( vv.xy ); vec2 d = sp > 0.01 ? vv.xy / sp : vec2( 0.0, 1.0 ); float L = size + min( length( v ) * 0.045, 1.6 ); vec2 q = d * o.y * L + vec2( - d.y, d.x ) * o.x * size; c.xy += q; }
        else if ( vType == ${SLASH} ) { p = a0.xyz; c = viewMatrix * vec4( p, 1.0 ); vec2 h2 = ( viewMatrix * vec4( a1.xyz, 0.0 ) ).xy; float L = length( h2 ), g2 = 1.0 - pow( 1.0 - k, 4.0 ); vec2 d = L > 0.01 ? h2 / L : vec2( 0.0, 1.0 ); L = max( L, 0.35 * length( a1.xyz ) ); c.xy += d * o.y * 2.0 * L * ( 0.45 + 0.55 * g2 ) + vec2( - d.y, d.x ) * o.x * size; }
        else if ( vType == ${CUT} || vType == ${NEEDLE} ) { // the mark of a blade, the way of a point: a strip along the blow, as wide as its bow
          p = a0.xyz; c = viewMatrix * vec4( p, 1.0 ); vec2 h2 = ( viewMatrix * vec4( a1.xyz, 0.0 ) ).xy; float L = length( h2 ); vec2 d = L > 0.01 ? h2 / L : vec2( 0.0, 1.0 ); L = max( L, 0.35 * length( a1.xyz ) ); size = a2.x * 3.0 + 2.0 * abs( a2.y ); c.xy += d * o.y * 2.0 * L + vec2( - d.y, d.x ) * o.x * size; }
        else if ( flat1 ) { // straws and leaves: s0 long, s1 broad. They tumble in the air, turn about themselves, and lie flat where they land
          float q = a4.y * 6.2831853, w = q * 5.0 + t * ( 4.0 + 9.0 * fract( a4.y * 7.3 ) ), w2 = q * 3.0 + t * ( 5.0 + 8.0 * fract( a4.y * 13.1 ) ); if ( down ) w = w2 = 0.12; vec3 h2 = vec3( cos( q ), 0.0, sin( q ) ), A = h2 * cos( w ) + vec3( 0.0, sin( w ), 0.0 ), s2 = vec3( - h2.z, 0.0, h2.x ), B = s2 * cos( w2 ) + cross( A, s2 ) * sin( w2 ), Nn = cross( A, B );
          float px = - c.z / uProj.z; c = viewMatrix * vec4( p + A * o.y * a2.x + B * o.x * max( a2.y, 2.7 * px ), 1.0 ); vB = vec2( Nn.y, abs( dot( Nn, normalize( vec3( 0.42, 0.72, 0.55 ) ) ) ) ); }
        else { float r = a4.y * 6.2831853 + ( a4.y - 0.5 ) * 1.6 * t; mat2 R = mat2( cos( r ), sin( r ), - sin( r ), cos( r ) ); vec2 ro = R * o; c.xy += ro * size; vB = ro * 2.0; }
        float mpx = - c.z / uProj.z; vC = a3; if ( vType == ${SMOKE} && a0.w < uGone.x ) vC.a *= uGone.y; if ( ! flat1 && ! covers ) vB = a2.xy; vI = vec4( k, a4.y, size, t ); vZ = - c.z; if ( covers ) { float cov = size * projectionMatrix[ 1 ][ 1 ] / ( 2.0 * max( vZ, 0.05 ) ); vC.a *= mix( 1.0, 0.16, smoothstep( 0.40, 0.90, cov ) ) * smoothstep( 0.4, 1.8, vZ ); } /* near a lens that stands low (the last blow) one lump of dust fills the whole picture and washes it out: the more of the picture it covers, the thinner it is. From above nothing changes */ gl_Position = projectionMatrix * c; }`,
        fragmentShader:
          DEPTH_GLSL +
          /* glsl */ `varying vec2 vU; varying vec4 vC; varying vec4 vI; varying float vZ; varying vec2 vB; flat varying int vType; uniform vec3 uAmb; uniform vec3 uKeyV;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() {
        vec2 u = vU * 2.0 - 1.0; float r = length( u ), k = vI.x; vec3 c = vC.rgb; float a = vC.a;
        if ( vType == ${SPARK} ) { float w = ( 1.0 - smoothstep( 0.0, 1.0, abs( u.x ) ) ) * ( 1.0 - smoothstep( 0.2, 1.0, abs( u.y ) ) ); w *= w; float f = ( 1.0 - k ) * ( 1.0 - k ); gl_FragColor = vec4( mix( c * vec3( 1.0, 0.45, 0.25 ), c, f ) * w * a * ( 0.35 + 0.65 * f ) * step( 0.0, sceneZ() - vZ + 0.15 ), 0.0 ); return; }
        if ( vType == ${SLASH} ) { float w = pow( max( 1.0 - abs( u.y ), 0.0 ), 0.8 ), f = 1.0 - k; float th = max( w * f, 0.02 ); float x = abs( u.x ) / th; float core = exp( - x * x * 9.0 ), hal = exp( - x * x * 1.6 ); gl_FragColor = vec4( ( mix( c, vec3( 11.0, 10.0, 8.6 ), 0.55 ) * core + c * hal * 0.16 ) * a * smoothstep( 0.0, 0.15, w ) * ( 0.3 + 0.7 * f ), 0.0 ); return; }
        if ( vType == ${CUT} ) { // runs along the edge from one end to the other and closes behind itself. vB = width of the line and bow in metres, vI.z = width of the strip
          float go = 1.0 - pow( 1.0 - min( k * 2.4, 1.0 ), 2.0 ), hd = mix( -1.0, 1.04, go ), tl = mix( -1.5, 1.0, k * k * 1.2 ); float bow = 2.0 * vB.y / vI.z, x = u.x - bow * ( 0.5 - u.y * u.y ), e = ( 1.0 - u.y * u.y ), in1 = smoothstep( tl, tl + 0.5, u.y ) * ( 1.0 - smoothstep( hd - 0.10, hd, u.y ) );
          float th = max( 1.15 * vB.x / vI.z * pow( max( e, 0.0 ), 0.7 ) * ( 1.0 - k * 0.75 ), 0.004 ), q = x / th, core = exp( - q * q * 5.0 ), hal = exp( - abs( q ) * 0.85 ) * e, hot = exp( - pow( ( u.y - hd ) * 5.0, 2.0 ) );
          gl_FragColor = vec4( ( mix( c, vec3( 11.0, 10.2, 9.0 ), 0.6 ) * core * ( 0.7 + hot ) + c * hal * 0.10 ) * in1 * a, clamp( hal * 0.42 * in1 * a, 0.0, 0.6 ) ); return; }
        if ( vType == ${NEEDLE} ) { // goes in broad and comes out like a hair on the far side
          float go = 1.0 - pow( 1.0 - min( k * 2.8, 1.0 ), 3.0 ), hd = mix( -0.5, 1.02, go ), tl = mix( -1.2, 0.85, k * k ); float w = smoothstep( -1.0, -0.42, u.y ) * pow( max( 1.0 - smoothstep( -0.42, 1.0, u.y ), 0.0 ), 0.8 );
          float in1 = smoothstep( tl, tl + 0.35, u.y ) * ( 1.0 - smoothstep( hd - 0.06, hd, u.y ) ), th = max( w * 0.34 * ( 1.0 - 0.7 * k ), 0.022 ), q = u.x / th, core = exp( - q * q * 3.0 ), hal = exp( - abs( q ) * 0.9 ) * smoothstep( 1.0, 0.5, abs( u.y ) ) * smoothstep( 1.0, 0.6, abs( u.x ) );
          gl_FragColor = vec4( ( mix( c, vec3( 11.0, 10.2, 9.0 ), 0.6 ) * core + c * hal * 0.12 ) * in1 * a, clamp( hal * 0.40 * in1 * a, 0.0, 0.6 ) ); return; }
        if ( vType == ${EMBER} || vType == ${MOTE} ) { float w = exp( - r * r * 5.0 ) - 0.007; float fl = vType == ${EMBER} ? 0.6 + 0.4 * sin( vI.w * 23.0 + vI.y * 60.0 ) : 0.75 + 0.25 * sin( vI.w * 2.0 + vI.y * 30.0 ); float f = smoothstep( 0.0, 0.12, k ) * ( 1.0 - smoothstep( 0.6, 1.0, k ) ); gl_FragColor = vec4( c * max( w, 0.0 ) * a * f * fl * softDepth( vZ, 0.2 ), 0.0 ); return; }
        if ( vType == ${GLOW} ) { float w = exp( - r * r * 4.0 ) * ( 1.0 - smoothstep( 0.8, 1.0, r ) ); float f = ( 1.0 - k ); gl_FragColor = vec4( c * w * a * f * f * softDepth( vZ, 0.8 ), 0.0 ); return; }
        if ( vType == ${FLARE} ) { // a hard star: the instant of the blow
          float s = pow( max( 1.0 - r, 0.0 ), 2.0 ); float ang = atan( u.y, u.x ); float ray = pow( abs( cos( ang * 2.0 + vI.y * 9.0 ) ), 26.0 ) * pow( max( 1.0 - r, 0.0 ), 1.2 ) + 0.6 * pow( abs( cos( ang * 3.0 + vI.y * 17.0 ) ), 40.0 ) * pow( max( 1.0 - r * 1.25, 0.0 ), 1.2 ); float f = 1.0 - k; gl_FragColor = vec4( c * ( s * s * 1.6 + ray ) * a * f * f, 0.0 ); return; }
        if ( vType == ${FEATHER} || vType == ${STRAW} ) { // lit by the room, brighter when it turns its face to the lamp, dark underneath
          float w, m = 1.0; if ( vType == ${STRAW} ) { w = smoothstep( 1.0, 0.45, abs( u.x ) ) * smoothstep( 1.0, 0.97, abs( u.y ) ); m = 0.72 + 0.5 * ( 1.0 - abs( u.x ) ) - 0.22 * step( 0.93, fract( u.y * 1.4 + vI.y * 3.0 ) ); }
          else { float e = ( 1.0 - u.y * u.y ) * ( 0.80 + 0.25 * u.y ), x = abs( u.x ) / max( e, 0.02 ), aa = fwidth( x ) + 0.02; w = 1.0 - smoothstep( 1.0 - aa, 1.0, x ); m = 0.78 + 0.34 * smoothstep( 0.0, 0.22, x ) - 0.16 * smoothstep( 0.55, 1.0, x ); }
          float li = 0.30 + 1.05 * vB.y; li *= gl_FrontFacing == ( vB.x > 0.0 ) ? 1.0 : 0.62; w *= a * smoothstep( 1.0, 0.82, k ) * step( 0.0, sceneZ() - vZ + 0.05 ); gl_FragColor = vec4( c * ( uAmb * 3.2 + 0.06 ) * li * m * w, w ); return; }
        // smoke, dust: soft lumps, lit from above
        vec2 q = u * 1.25 + vI.y * 19.0; float m = n( q * 1.7 + vI.w * 0.25 ) * 0.6 + n( q * 3.9 - vI.w * 0.3 ) * 0.4; float d = smoothstep( 1.0, 0.15, r + ( m - 0.5 ) * 0.9 ); float f = smoothstep( 0.0, 0.10, k ) * pow( 1.0 - k, vType == ${SMOKE} ? 1.4 : 1.8 );
        float al = d * f * a * softDepth( vZ, 0.9 ); float sh = dot( normalize( vec3( vB * ( 0.70 + 0.6 * m ), sqrt( max( 1.0 - r * r * 0.9, 0.04 ) ) ) ), uKeyV ), li = 0.44 + 0.62 * smoothstep( -0.40, 1.0, sh ) * ( 0.58 + 0.84 * m ); /* each lump is a ball of dust: one side of it lies in the light */ gl_FragColor = vec4( c * uAmb * li * al, al );
      }`,
      });
  const mesh = new THREE.Mesh(geo, make(0));
  mesh.name = 'sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  G.view.fxScene.add(mesh);
  // smoke and dust are drawn first, UNDER the danger marks: nothing dangerous may ever hide in a cloud
  const cloud = new THREE.Mesh(geo, make(1)),
    kv = new THREE.Vector3();
  cloud.name = 'smoke';
  cloud.frustumCulled = false;
  cloud.renderOrder = 0.8;
  G.view.fxScene.add(cloud);
  cloud.onBeforeRender = (r, sc, cam) => {
    const k = G.view.key;
    if (k) shared.uKeyV.value.copy(kv.subVectors(k.position, k.target.position).transformDirection(cam.matrixWorldInverse));
  };
  let head = 0,
    lo = N,
    hi = 0,
    gentle = 1;
  const R = Math.random;
  G.settings?.on?.(
    'flashes',
    (v) => {
      gentle = (v ?? 1) > 0 ? 1 : 0.35;
    },
    true,
  ); // 'bright flashes' turned off: whoever can't stand them gets a third
  buf.onUpload(() => {
    lo = N;
    hi = 0;
  }); // only when it has really reached the graphics card: several steps may lie between two pictures
  let left = 0,
    full = 1;
  const sweep = (cut) => {
    left = 0;
    for (let i = 0; i < N; i++) {
      const t = data[i * S + 16],
        b = data[i * S + 3];
      if ((t === SMOKE && b < uGone.value.x) || (cut && t === DUST && b < uGone.value.x - 0.08)) data[i * S + 3] = -1e3;
    }
    uGone.value.set(-1e9, 1);
    lo = 0;
    hi = N;
  };
  const api = {
    uT,
    uAmb,
    mesh,
    /** one particle. col: [r,g,b] linear, may be far above 1. wait: seconds until it is born. CUT: (vx vy vz) half its length, s0 width, s1 bow. NEEDLE: the same without a bow. PUFF: dust that flies in real time, also while the two stand still for the blow */
    emit(type, x, y, z, vx, vy, vz, life, s0, s1, col, a = 1, grav = 0, drag = 0, bounce = 0, turb = 0, wait = 0) {
      const o = head * S,
        d = data;
      if (gentle < 1 && (type === FLARE || type === GLOW)) a *= gentle;
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = z;
      d[o + 3] = (type === FLARE || (type >= SLASH && type <= PUFF) || type === GLOW ? uRT.value : uT.value) + wait;
      d[o + 4] = vx;
      d[o + 5] = vy;
      d[o + 6] = vz;
      d[o + 7] = life;
      d[o + 8] = s0;
      d[o + 9] = s1;
      d[o + 10] = grav;
      d[o + 11] = drag;
      d[o + 12] = col[0];
      d[o + 13] = col[1];
      d[o + 14] = col[2];
      d[o + 15] = a;
      d[o + 16] = type;
      d[o + 17] = R();
      d[o + 18] = bounce;
      d[o + 19] = turb;
      if (head < lo) lo = head;
      if (head + 1 > hi) hi = head + 1;
      head = (head + 1) % N;
      if (head === 0) {
        lo = 0;
        hi = N;
      }
    },
    update(dt, rdt = dt) {
      uT.value += dt;
      uRT.value += rdt;
      if (left > 0) {
        left -= rdt;
        uGone.value.y = Math.max(0, left / full);
        if (left <= 0) sweep();
      }
      if (hi > lo) {
        buf.clearUpdateRanges();
        buf.addUpdateRange(lo * S, (hi - lo) * S);
        buf.needsUpdate = true;
      }
    },
    clear() {
      for (let i = 0; i < N; i++) data[i * S + 3] = -1e3;
      lo = 0;
      hi = N;
    },
    /** the smoke that hangs in the air goes out within T real seconds (0: at once, for a hard cut), what is struck from now on stays: the last blow */
    bare(T = 0) {
      if (left > 0) sweep();
      uGone.value.set(uT.value - 0.04, 1);
      left = full = T;
      if (!(T > 0)) sweep(true); /* a hard cut: the dust of earlier blows, too, or the lens may stand in the middle of it */
    },
  };
  return api;
}
