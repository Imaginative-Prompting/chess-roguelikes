// The room around the table: far away, out of focus, only seen when the camera comes down low. Shelves, windows, a lamp, a door that stands open.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from '../render/patch.js';

const W = 3072,
  H = 768,
  R = 1500,
  Y0 = -330,
  Y1 = 1180;
const cv = () => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return [c, c.getContext('2d')];
};
const rand = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const X = (deg) => ((((deg / 360) % 1) + 1) % 1) * W,
  Y = (m) => H * (1 - (m - Y0) / (Y1 - Y0)),
  PX = W / 360; // deg: 0 = behind the enemy, positive = to the right

function paint() {
  const [c, x] = cv(),
    [e, g] = cv(),
    Q = rand(5);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  // wall: dark green cloth above, panels below; ceiling
  const w = x.createLinearGradient(0, 0, 0, H);
  w.addColorStop(0, '#5a4c3a');
  w.addColorStop(0.1, '#4a4a3a');
  w.addColorStop(0.55, '#4d5140');
  w.addColorStop(1, '#3a2c1e');
  x.fillStyle = w;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#3d2817';
  x.fillRect(0, Y(130), W, H);
  x.fillStyle = '#5b3d22';
  x.fillRect(0, Y(142), W, 10);
  x.fillRect(0, Y(1010), W, 14);
  for (let i = 0; i < 90; i++) {
    x.fillStyle = i % 2 ? '#4a3019' : '#33210f';
    x.fillRect((i / 90) * W + 5, Y(112), W / 90 - 10, H);
  }
  const shelf = (a, b) => {
    const x0 = X(a),
      wd = (b - a) * PX;
    x.fillStyle = '#2b1a0d';
    x.fillRect(x0, Y(860), wd, H);
    const cols = Math.round(wd / 92),
      rows = 8,
      cw = wd / cols,
      rh = (Y(-60) - Y(845)) / rows;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const X0 = x0 + i * cw + 5,
          Y0b = Y(845) + j * rh + 4;
        x.fillStyle = '#150c06';
        x.fillRect(X0, Y0b, cw - 9, rh - 8);
        let p = X0 + 1;
        if (Q() < 0.07) continue;
        while (p < X0 + cw - 14) {
          const bw = 3 + Q() * 6,
            bh = (0.62 + Q() * 0.33) * (rh - 9),
            hue = [14, 24, 34, 100, 215, 350, 40, 30][Math.floor(Q() * 8)],
            s = 18 + Q() * 38,
            l = 20 + Q() * 26;
          x.fillStyle = `hsl(${hue},${s}%,${l}%)`;
          x.fillRect(p, Y0b + rh - 8 - bh, bw - 0.7, bh);
          if (Q() < 0.5) {
            x.fillStyle = 'rgba(214,170,84,.75)';
            x.fillRect(p, Y0b + rh - 8 - bh * 0.8, bw - 0.7, 2);
          }
          p += bw;
          if (Q() < 0.04) p += 9;
        }
      }
    x.fillStyle = '#5a3a1e';
    x.fillRect(x0 - 4, Y(876), wd + 8, 10);
    for (let i = 0; i <= cols; i++) x.fillRect(x0 + i * cw - 2, Y(860), 5, H);
  };
  const window_ = (a, wd) => {
    const x0 = X(a) - (wd * PX) / 2,
      w2 = wd * PX,
      top = Y(930),
      bot = Y(150),
      r = w2 / 2,
      path = (k) => {
        k.beginPath();
        k.moveTo(x0, bot);
        k.lineTo(x0, top + r * 0.7);
        k.ellipse(x0 + r, top + r * 0.7, r, r * 0.7, 0, Math.PI, 0);
        k.lineTo(x0 + w2, bot);
        k.closePath();
      };
    x.fillStyle = '#6a4a2a';
    x.save();
    x.translate(x0 + r, bot);
    x.scale(1.13, 1.04);
    x.translate(-x0 - r, -bot);
    path(x);
    x.fill();
    x.restore();
    g.save();
    path(g);
    g.clip();
    const s = g.createLinearGradient(0, top, 0, bot);
    s.addColorStop(0, '#ffffff');
    s.addColorStop(0.6, '#e8e8e8');
    s.addColorStop(0.78, '#8a8f80');
    s.addColorStop(1, '#5a6350');
    g.fillStyle = s;
    g.fillRect(x0, top - 10, w2, bot - top + 20);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${70 + Q() * 60},${90 + Q() * 60},${60 + Q() * 40},.35)`;
      g.beginPath();
      g.arc(x0 + Q() * w2, bot - Q() * (bot - top) * 0.42, 6 + Q() * 16, 0, 7);
      g.fill();
    }
    g.fillStyle = '#000';
    g.fillRect(x0 + r - 5, top - 10, 10, bot);
    for (const f of [0.25, 0.75]) g.fillRect(x0 + w2 * f - 2, top - 10, 4, bot);
    for (let i = 1; i < 5; i++) g.fillRect(x0, top + ((bot - top) * i) / 5 - 2, w2, 4);
    g.restore();
    // curtains
    for (const s2 of [-1, 1]) {
      const cx = x0 + r + s2 * (r * 1.22),
        cw = r * 0.62;
      for (let i = 0; i < 9; i++) {
        x.fillStyle = i % 2 ? '#5a1712' : '#7c241a';
        x.fillRect(cx - cw / 2 + (i * cw) / 9, Y(985), cw / 9 + 1, Y(-100) - Y(985));
      }
    }
    x.fillStyle = '#8a6a34';
    x.fillRect(x0 - r * 0.6, Y(992), w2 + r * 1.2, 7);
  };
  shelf(-24, 34);
  shelf(80, 118);
  shelf(-118, -88);
  shelf(150, 206);
  window_(-53, 26);
  window_(-140, 22);
  window_(128, 0.01);
  // a door that stands open, and light behind it
  {
    const a = X(56),
      dw = 15 * PX;
    x.fillStyle = '#5b3d22';
    x.fillRect(a - 8, Y(700), dw + 16, H);
    x.fillStyle = '#20140a';
    x.fillRect(a, Y(686), dw, H);
  }
  // pictures on the wall
  for (const [a, h, pw, ph, col] of [
    [42, 520, 60, 80, '#6b5a3c'],
    [-76, 560, 70, 54, '#5d4a3a'],
    [138, 520, 90, 66, '#56604c'],
    [-160, 0, 1, 1, '#000'],
  ]) {
    x.fillStyle = '#a0803c';
    x.fillRect(X(a) - pw / 2 - 6, Y(h) - ph / 2 - 6, pw + 12, ph + 12);
    x.fillStyle = col;
    x.fillRect(X(a) - pw / 2, Y(h) - ph / 2, pw, ph);
  }
  return [c, e];
}
/** lamps: angle, height, size. They glow when the evening comes */
const LAMPS = [
  [40, 330, 34, 1],
  [-30, 420, 16, 0.5],
  [97, 380, 30, 0.9],
  [-98, 300, 22, 0.7],
  [176, 350, 34, 0.9],
  [62, 300, 30, 0.22],
];

export function createStudy() {
  const [c, e] = paint();
  const t = (k, s) => {
    const q = new THREE.CanvasTexture(k);
    q.colorSpace = THREE.SRGBColorSpace;
    q.wrapS = THREE.RepeatWrapping;
    q.generateMipmaps = true;
    q.minFilter = THREE.LinearMipmapLinearFilter;
    q.anisotropy = s;
    return q;
  };
  const u = {
    tP: { value: t(c, 2) },
    tE: { value: t(e, 2) },
    uAmb: { value: new THREE.Color(0.1, 0.07, 0.05) },
    uWin: { value: new THREE.Color(0.02, 0.04, 0.09) },
    uLampK: { value: 0.5 },
    uBlur: { value: 0 },
    gEncode: U.gEncode,
    gFocus: U.gFocus,
    gFogCol: U.gFogCol,
    gFogSun: U.gFogSun,
    gFogP: U.gFogP,
    gSunDir: U.gSunDir,
    uAir: {
      value: new THREE.Vector4(
        16,
        10,
        280,
        0.38,
      ) /* how high the haze lies, where the dusk begins and where it is full (metres up the wall), how much of a glow it swallows */,
    },
    uDusk: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLamp: { value: LAMPS.map(([a, h, s, k]) => new THREE.Vector4(a / 360, h, s, k)) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.BackSide,
    name: 'study',
    defines: { NL: LAMPS.length },
    vertexShader:
      'varying vec2 vA; varying vec2 vC; varying vec3 vW; void main(){ vA = vec2( uv.x, position.y ); vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vC = position.xz / ' +
      R +
      '.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tP, tE; uniform vec3 uAmb, uWin; uniform float uLampK, gEncode, uBlur; uniform vec4 uLamp[ NL ]; varying vec2 vA; varying vec2 vC; varying vec3 vW; uniform vec4 gFocus, gFogP, uAir, uDusk; uniform vec3 gFogCol, gFogSun, gSunDir;
      // As small as we are then, there are 1500 metres of air before these walls. At the edge of the table it is exactly the haze the table ends in (gApplyFog in patch.js: no line between the two), the higher one looks the thinner it gets; what shines shines through
      vec3 air( vec3 c, vec3 glow ) {
        if ( uBlur < 0.002 ) return c + glow; vec3 d = vW - cameraPosition; float far = length( d ), q = max( d.y, 0.0 ) / uAir.x, thin = q < 0.001 ? 1.0 : ( 1.0 - exp( - q ) ) / q, f = ( 1.0 - exp( - ( gFogP.x + gFogP.y * 0.5 ) * far * thin ) ) * uBlur;
        vec3 a = mix( gFogCol + gFogSun * pow( max( dot( d / far, gSunDir ), 0.0 ), 6.0 ), uDusk.rgb, uDusk.w * smoothstep( uAir.y, uAir.z, d.y ) );
        return mix( c, a, f ) + glow * ( 1.0 - f * uAir.w );
      }
      // seen from inside a square: enormous, and far out of focus
      vec3 tap( sampler2D t, vec2 uv ) { if ( uBlur < 0.01 ) return texture2D( t, uv ).rgb; float l = uBlur * 3.4; vec2 o = exp2( l ) * vec2( 1.0 / ${W}.0, 1.0 / ${H}.0 ); return 0.2 * ( textureLod( t, uv, l ).rgb + textureLod( t, uv + o * vec2( 0.9, 0.4 ), l ).rgb + textureLod( t, uv + o * vec2( -0.4, 0.9 ), l ).rgb + textureLod( t, uv + o * vec2( -0.9, -0.4 ), l ).rgb + textureLod( t, uv + o * vec2( 0.4, -0.9 ), l ).rgb ); }
      void main() {
        vec2 uv = vec2( vA.x, ( vA.y - ( ${Y0}.0 ) ) / ${Y1 - Y0}.0 ); vec3 p = tap( tP, uv ), w = tap( tE, uv );
        vec3 l = uAmb * ( 0.35 + 0.65 * uv.y ), e = w * uWin;
        // the ceiling: plaster, two mouldings, a rose in the middle; the window throws light along it
        float r = length( vC ); if ( r < 0.995 ) { float bl = 0.012 + 0.03 * uBlur, m = smoothstep( bl, 0.0, abs( r - 0.80 ) - 0.012 ) + smoothstep( bl, 0.0, abs( r - 0.74 ) - 0.006 ) + 0.7 * smoothstep( bl * 2.0, 0.0, abs( r - 0.17 - 0.012 * cos( atan( vC.y, vC.x ) * 12.0 ) ) - 0.012 ); vec2 wd = vec2( -0.799, -0.602 ); float k = max( dot( vC, wd ), 0.0 ), sd = abs( dot( vC, vec2( - wd.y, wd.x ) ) ); vec3 c = vec3( 0.50, 0.45, 0.36 ) * ( 1.0 - 0.30 * m ) * ( uAmb * 1.05 + uWin * 0.075 * k * k * exp( - sd * 2.2 ) + vec3( 1.0, 0.55, 0.24 ) * uLampK * 0.16 ); c = air( mix( c, tap( tP, vec2( vA.x, 0.985 ) ) * uAmb, 0.5 * uBlur * smoothstep( 0.955, 1.0, r ) ), vec3( 0.0 ) ) * ( 1.0 - gFocus.w ); if ( gEncode > 0.5 ) c = c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); gl_FragColor = vec4( c, 1.0 ); return; }
        for ( int i = 0; i < NL; i ++ ) {
          float a = abs( fract( vA.x - uLamp[ i ].x + 0.5 ) - 0.5 ) * 6.2831853 * ${R}.0; vec2 d = vec2( a, vA.y - uLamp[ i ].y ); float r2 = dot( d, d ) / ( 230.0 * 230.0 );
          l += vec3( 1.0, 0.55, 0.24 ) * uLampK * uLamp[ i ].w * 0.9 / ( 0.25 + r2 * 3.0 );
          // the shade itself
          float s = uLamp[ i ].z * 1.6, wd = s * ( 1.0 - 0.35 * clamp( d.y / s, -1.0, 1.0 ) ); e += vec3( 1.0, 0.62, 0.28 ) * uLampK * uLamp[ i ].w * 5.0 * ( 1.0 - smoothstep( 0.85 - 0.75 * uBlur, 1.0 + 0.8 * uBlur, abs( d.y ) / s ) ) * ( 1.0 - smoothstep( 0.9 - 0.8 * uBlur, 1.0 + 0.8 * uBlur, a / wd ) );
        }
        // daylight that comes in runs along the wall
        float dw = abs( fract( vA.x + 53.0 / 360.0 + 0.5 ) - 0.5 ) * 360.0; l += uWin * 0.10 * exp( - dw / 26.0 );
        vec3 c = mix( p * l, vec3( 0.50, 0.45, 0.36 ) * uAmb * 1.05, 0.5 * uBlur * smoothstep( ${Y1 - 75}.0, ${Y1}.0, vA.y ) ); c = air( c, e * ( 1.0 - 0.5 * uBlur * smoothstep( ${Y1 - 75}.0, ${Y1}.0, vA.y ) ) ) * ( 1.0 - gFocus.w ); if ( gEncode > 0.5 ) c = c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); gl_FragColor = vec4( c, 1.0 );
      }`,
  });
  const g = new THREE.CylinderGeometry(R, R, Y1 - Y0, 96, 1, true);
  g.translate(0, (Y0 + Y1) / 2, 0);
  // u: 0 = behind the enemy (-z), growing to the right (+x) for somebody who looks at it
  {
    const p = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const k = i % 97;
      const a = (k / 96) * Math.PI * 2;
      p.setX(i, Math.sin(a) * R);
      p.setZ(i, -Math.cos(a) * R);
      uv.setX(i, k / 96);
    }
  }
  const cap = new THREE.CircleGeometry(R, 64);
  cap.rotateX(Math.PI / 2);
  cap.translate(0, Y1 - 1, 0);
  m.side = THREE.DoubleSide;
  const o = new THREE.Mesh(mergeGeometries([g, cap]), m);
  o.name = 'study';
  o.castShadow = o.receiveShadow = false;
  o.frustumCulled = false;
  o.renderOrder = 5;
  return {
    mesh: o,
    u,
    set(b, blur = 0, dusk = null, k = 0, out = 0) {
      u.uBlur.value = blur;
      if (dusk) u.uDusk.value.set(...dusk, k);
      else u.uDusk.value.w = 0;
      u.uAmb.value.setRGB(...b.wallAmb);
      u.uWin.value.setRGB(...b.winCol);
      u.uLampK.value = b.lampK * (1 - out);
    },
  }; // out 1 = we are in a room: nobody down there knows that the pale thing in his sky is a lampshade
}
