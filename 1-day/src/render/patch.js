// Global shader patch. Import this before any material is compiled.
// Every built-in three.js material then gets, without further work:
//   - screen-space ambient occlusion on the indirect light (last frame's, reprojected)
//   - soft contact-hardening shadows from the one key light
//   - distance + height fog in the colour of the current mood
//   - range-compressed output, so MSAA edges stay clean next to very bright things
// and, with material.defines.USE_SSR, reflections of the last frame (floors).
import * as THREE from 'three';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });

/** how much of a point stands in the way of our eyes: a round window around each of the two who fight, and everything that hangs in front of them. wide: the same, for a softer rim */
export const VEIL_GLSL = (eye) => /* glsl */ `
float gCut( vec3 p, vec2 who, float wide ) { vec3 h = vec3( who.x, 1.15, who.y ), a = normalize( ${eye} - h ), v = p - h; float t = dot( v, a ); return ( 1.0 - smoothstep( 0.95 * wide, 1.75 * wide, length( v - a * t ) ) ) * smoothstep( 1.3, 2.1, t ); }
float gVeil( vec3 p, float wide ) {
  if ( gStageK.x < 0.5 || p.y < 0.4 ) return 0.0;
  float v = max( gCut( p, gStage.xy, wide ), gCut( p, gStage.zw, wide * ( 1.0 + gStageK.w ) ) );
  if ( p.y > 2.4 ) { v = max( v, gHang[ 0 ].w * step( distance( p.xz, gHang[ 0 ].xy ), gHang[ 0 ].z ) ); v = max( v, gHang[ 1 ].w * step( distance( p.xz, gHang[ 1 ].xy ), gHang[ 1 ].z ) ); }
  return v;
}`;

/** Uniforms shared by all materials: one object, never copied. */
export const U = {
  gTime: { value: 0 },
  gRes: { value: new THREE.Vector4(1920, 1080, 1 / 1920, 1 / 1080) },
  gEncode: { value: 1 },
  gPrevVP: { value: new THREE.Matrix4() },
  gPrevColor: { value: null },
  gPrevDepth: { value: null },
  gAO: { value: null },
  gAOAmt: { value: 1 }, // 0 = no occlusion
  gBlk: { value: null }, // nearest occluder seen from the key light (small)
  gShadow: v4(0.02, 1, 0.0015, 12), // softness (uv per unit depth), min radius px, blocker bias, max radius px
  gFogCol: { value: new THREE.Color(0.02, 0.025, 0.03) },
  gFogSun: { value: new THREE.Color(0, 0, 0) },
  gFogP: v4(0, 0, 10, 0), // distance density, height density, height falloff (m), start distance
  gSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  gSSR: v4(30, 1.2, 1, 0), // reach (m), thickness (m), strength, frame jitter
  gFocus: v4(0, 0, 0, 0), // centre xz, radius, darkness outside (blindfold / spotlight)
  gStage: v4(0, 0, 0, 0), // the two who fight: hero xz, foe xz. The floor is brighter around them
  gStageK: v4(0, 7, 0, 0), // strength, radius, blindfold (what is cut away is cut clean), how much wider the second window is (fx/fight.js: what he writes on the floor)
  gHang: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // what hangs between us and somebody who fights: x, z, radius, how much of a ghost it is (world.js)
  gShK: { value: 0.2 }, // width of the shadow map / its depth, metres: how steep a surface may lean away from the light
  // the window the key light falls through (windows.js): two planes that turn a place in the world into a place in the picture; strength, leaves, size of the leaves, leaves everywhere
  gWin: { value: null },
  gLeaf: { value: null },
  gWinU: v4(),
  gWinV: v4(),
  gWinP: v4(0, 0, 1.6, 0),
  // the figures as soft pills, for the shadows that fires and flashes throw (src/actors/shade.js writes them): how many, pills of each | the ball around each | how much each is there | the pills, two ends of x y z thickness
  gCapN: v4(0, 4, 0.9, 0),
  gCapB: { value: new Float32Array(16) },
  gCapK: v4(),
  gCapS: { value: new Float32Array(256) },
  gQ: { value: new THREE.Vector3(10, 18, 0) }, // shadow taps, reflection steps: numbers, not defines, so that a change of quality compiles nothing. z: where the grain of soft edges sits in this picture (it moves only while pictures are gathered)
};

export const WINDOW_GLSL = /* glsl */ `
uniform sampler2D gWin; uniform sampler2D gLeaf; uniform vec4 gWinU; uniform vec4 gWinV; uniform vec4 gWinP;
vec3 gWindow( vec3 p ) {
  if ( gWinP.x <= 0.0 ) return vec3( 1.0 );
  vec4 q = vec4( p, 1.0 ); vec2 w = vec2( dot( gWinU, q ), dot( gWinV, q ) );
  vec3 c = textureLod( gWin, w, 0.0 ).rgb;
  if ( gWinP.y > 0.0 ) {
    float k = gWinP.y * clamp( ( dot( w, vec2( 0.55, 0.65 ) ) - 0.42 ) * 2.6 + gWinP.w * 9.0, 0.0, 1.0 );
    vec2 sw = vec2( sin( gTime * 0.31 ) + 0.5 * sin( gTime * 0.83 + 1.0 ), sin( gTime * 0.23 + 2.0 ) + 0.5 * sin( gTime * 0.71 ) ) * 0.010, l = w * gWinP.z;
    float a = textureLod( gLeaf, l + sw + 0.006 * sin( l.yx * 7.0 + gTime * 1.3 ), 0.7 ).r, b = textureLod( gLeaf, l * 0.57 + 0.37 - sw * 0.7, 2.4 ).r;
    c *= 1.0 - k * ( 1.0 - a * smoothstep( 0.15, 0.75, b ) );
  }
  return mix( vec3( 1.0 ), c, gWinP.x );
}`;

export function attach(shader) {
  for (const k in U) shader.uniforms[k] = U[k];
}

const C = THREE.ShaderChunk;

// ---------------------------------------------------------------- vertex: world position
C.fog_pars_vertex = /* glsl */ `
varying highp vec3 vWPos;
`;
C.fog_vertex = /* glsl */ `
vWPos = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
`;

// ---------------------------------------------------------------- fragment: shared tools
C.fog_pars_fragment = /* glsl */ `
varying highp vec3 vWPos;
uniform float gTime;
uniform vec4 gRes;
uniform float gEncode;
uniform highp mat4 gPrevVP;
uniform sampler2D gAO;
uniform float gAOAmt;
uniform vec3 gFogCol;
uniform vec3 gFogSun;
uniform vec4 gFogP;
uniform vec3 gSunDir;
uniform vec4 gFocus;
uniform vec4 gStage;
uniform vec4 gStageK;
uniform vec4 gHang[ 2 ];
uniform vec3 gQ;

${WINDOW_GLSL}

#ifdef FIRE_SHADOW
uniform vec4 gCapN; uniform vec4 gCapB[ 4 ]; uniform vec4 gCapK; uniform vec4 gCapS[ 64 ];
// p: the stone, L: the way from there to the flame, soft: how big the flame is, far: how long a shadow gets before it is lost in the light of everything else
float gFireShade( vec3 p, vec3 L, float soft, float far ) {
  float LL = dot( L, L ), lit = 1.0, way = length( L.xz );
  for ( int f = 0; f < 4; f ++ ) {
    if ( float( f ) >= gCapN.x ) break;
    vec4 ball = gCapB[ f ]; vec3 q = ball.xyz - p; q -= L * clamp( dot( q, L ) / LL, 0.0, 1.0 ); if ( dot( q, q ) > ball.w * ball.w ) continue;
    float dark = 0.0;
    for ( int k = 0; k < 8; k ++ ) {
      if ( float( k ) >= gCapN.y ) break;
      vec4 A = gCapS[ f * 16 + k * 2 ], B = gCapS[ f * 16 + k * 2 + 1 ]; vec3 d = B.xyz - A.xyz, r = p - A.xyz; float e = dot( d, d ) + 1e-4, b = dot( L, d ), c = dot( L, r ), h = dot( d, r );
      // where the way to the flame passes the axis of the pill: s along the way, u along the pill
      float s = clamp( ( b * h - c * e ) / max( LL * e - b * b, 1e-4 ), 0.0, 1.0 ), u = clamp( ( b * s + h ) / e, 0.0, 1.0 ); s = clamp( ( b * u - c ) / LL, 0.0, 1.0 );
      float rad = mix( A.w, B.w, u ), w = 0.10 + soft * s;      // half the soft edge, there where he stands
      float v = min( 1.0, 1.25 * rad / w ) * ( 1.0 - smoothstep( abs( w - rad ), w + rad, length( r + L * s - d * u ) ) );
      dark = max( dark, v * ( 1.0 - smoothstep( 0.84, 0.99, s ) ) * ( 1.0 - 0.75 * smoothstep( far * 0.45, far, s * way ) ) );
    }
    lit *= 1.0 - dark * gCapK[ f ] * gCapN.z;
  }
  return lit;
}
#endif

float gIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

// what stands between the camera and somebody who fights becomes a veil: a round window through columns, cages, statues (materials with the define ROOM_CUT)
${VEIL_GLSL('cameraPosition')}

float gSampleAO( vec3 wp ) {
  if ( gAOAmt <= 0.0 ) return 1.0;
  vec4 c = gPrevVP * vec4( wp, 1.0 );
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  if ( c.w <= 0.0 || any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 1.0;
  return mix( 1.0, textureLod( gAO, uv, 0.0 ).r, gAOAmt );
}

vec3 gApplyFog( vec3 col, vec3 wp, vec3 camPos ) {
  vec3 d = wp - camPos;
  float dist = length( d );
  vec3 dir = d / max( dist, 1e-4 );
  float t = max( dist - gFogP.w, 0.0 );
  float od = gFogP.x * t;
  // closed form of exponential height fog along the ray
  float k = 1.0 / max( gFogP.z, 0.01 );
  float dy = ( max( wp.y, 0.0 ) - max( camPos.y, 0.0 ) ) * k;      // (below the floor it gets no thicker: the table lies nine metres down)
  float h = abs( dy ) < 1e-3 ? 1.0 : ( 1.0 - exp( - dy ) ) / dy;
  od += gFogP.y * dist * exp( - max( camPos.y, 0.0 ) * k ) * h;
  float f = 1.0 - exp( - od );
  float s = pow( max( dot( dir, gSunDir ), 0.0 ), 6.0 );
  return mix( col, gFogCol + gFogSun * s, f );
}

#ifdef USE_SSR
uniform sampler2D gPrevColor;
uniform sampler2D gPrevDepth;
uniform vec4 gSSR;
vec4 gTraceSSR( vec3 P, vec3 N, vec3 V, float rough ) {
  vec3 R = reflect( - V, N );
  float reach = gSSR.x;
  vec4 c0 = gPrevVP * vec4( P + N * 0.004 * reach, 1.0 );
  vec4 c1 = gPrevVP * vec4( P + R * reach, 1.0 );
  if ( c1.w < 0.2 ) c1 = mix( c0, c1, ( c0.w - 0.2 ) / ( c0.w - c1.w ) );
  vec3 s0 = vec3( c0.xy / c0.w * 0.5 + 0.5, 1.0 / c0.w );
  vec3 s1 = vec3( c1.xy / c1.w * 0.5 + 0.5, 1.0 / c1.w );
  vec3 ds = s1 - s0;
  // stop at the edge of the picture
  vec2 lim = ( step( 0.0, ds.xy ) - s0.xy ) / ( ds.xy + vec2( 1e-6 ) );
  ds *= clamp( min( lim.x, lim.y ), 0.0, 1.0 );
  float j = gIGN( gl_FragCoord.xy + gSSR.w * 5.588238 );
  float tPrev = 0.0, hitT = -1.0;
  for ( int i = 0; i < 28; i ++ ) {
    if ( float( i ) >= gQ.y ) break;
    float t = ( float( i ) + j + 0.15 ) / gQ.y;
    t = t * ( 0.35 + 0.65 * t );
    vec3 s = s0 + ds * t;
    float rz = 1.0 / s.z;
    float sz = textureLod( gPrevDepth, s.xy, 0.0 ).r;
    float df = rz - sz;
    float th = gSSR.y + ( rz * 0.02 );
    if ( df > 0.0 && df < th + ( t - tPrev ) * reach * 0.6 ) { hitT = t; break; }
    tPrev = t;
  }
  if ( hitT < 0.0 ) return vec4( 0.0 );
  float a = tPrev, b = hitT;
  for ( int i = 0; i < 4; i ++ ) {
    float m = 0.5 * ( a + b );
    vec3 s = s0 + ds * m;
    float df = 1.0 / s.z - textureLod( gPrevDepth, s.xy, 0.0 ).r;
    if ( df > 0.0 ) b = m; else a = m;
  }
  vec3 s = s0 + ds * b;
  float df = 1.0 / s.z - textureLod( gPrevDepth, s.xy, 0.0 ).r;
  if ( df > gSSR.y + 0.02 / s.z || df < -0.5 ) return vec4( 0.0 );
  vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.08 ), s.xy ) * smoothstep( vec2( 0.0 ), vec2( 0.08 ), 1.0 - s.xy );
  float fade = e.x * e.y * ( 1.0 - smoothstep( 0.6, 1.0, b ) );
  // rough floors blur what is far away, not what stands on them
  float spread = rough * rough * b * reach * 1.4;
  float lod = clamp( log2( max( spread * gRes.y * 0.5 * s.z * 1.6, 1.0 ) ), 0.0, 6.0 );
  vec3 c = textureLod( gPrevColor, s.xy, lod ).rgb;
  return vec4( min( c, vec3( 12.0 ) ), fade );
}
#endif
`;

C.fog_fragment = /* glsl */ `
#ifndef NO_FOG
  gl_FragColor.rgb = gApplyFog( gl_FragColor.rgb, vWPos, cameraPosition );
#endif
  if ( gFocus.w > 0.0 ) {
    float fd = length( vWPos.xz - gFocus.xy );
    gl_FragColor.rgb *= mix( 1.0, exp( - max( fd - gFocus.z * 0.35, 0.0 ) * 2.6 / gFocus.z ), gFocus.w );
  }
  if ( gEncode > 0.5 ) {
    vec3 gc = min( max( gl_FragColor.rgb, vec3( 0.0 ) ), vec3( 380.0 ) ); // also swallows NaN and infinity
    gl_FragColor.rgb = gc / ( 1.0 + max( gc.r, max( gc.g, gc.b ) ) );
  }
`;

C.clipping_planes_fragment += /* glsl */ `
#ifdef ROOM_CUT
  { float veil = max( 0.86 * gVeil( vWPos, 1.0 ), 1.0 - smoothstep( 1.6, 2.3, distance( vWPos, cameraPosition ) ) ); if ( veil > 0.0 && ( gStageK.z > 0.5 ? 0.12 : gIGN( gl_FragCoord.xy + gQ.z ) ) < veil ) discard; }
#endif
`;

// ---------------------------------------------------------------- ambient occlusion on indirect light
C.aomap_fragment = /* glsl */ `
{
  float ambientOcclusion = gSampleAO( vWPos );
  #ifdef USE_AOMAP
    ambientOcclusion *= ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
  #endif
  #ifdef SURFACE_AO
    ambientOcclusion *= surfaceAO;
  #endif
  // the low sun in a polished slab: a film would burn a hole there. It glows, and the stone under it can still be seen
  #ifdef SPEC_MAX
    { float sp = max( reflectedLight.directSpecular.r, max( reflectedLight.directSpecular.g, reflectedLight.directSpecular.b ) ), kn = SPEC_MAX * 0.45, ov = sp - kn; if ( ov > 0.0 ) reflectedLight.directSpecular *= ( kn + ov / ( 1.0 + ov / ( SPEC_MAX - kn ) ) ) / sp; }
  #endif
  // light that bounced inside a coloured crevice keeps its colour
  vec3 aoB = vec3( ambientOcclusion );
  #if defined( STANDARD )
    vec3 aoA = 2.0404 * material.diffuseColor - 0.3324;
    vec3 aoC = -4.7951 * material.diffuseColor + 0.6417;
    vec3 aoD = 2.7552 * material.diffuseColor + 0.6903;
    aoB = max( aoB, ( ( aoB * aoA + aoC ) * aoB + aoD ) * aoB );
  #endif
  reflectedLight.indirectDiffuse *= aoB;
  // the small unshadowed lights leak under things: let the occlusion hold them back a little
  reflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.35 );
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= ambientOcclusion;
  #endif
  #if defined( USE_SHEEN )
    sheenSpecularIndirect *= ambientOcclusion;
  #endif
  #if defined( STANDARD )
    float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
    float soao = saturate( pow( dotNVao + ambientOcclusion, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
    reflectedLight.indirectSpecular *= soao;
  #endif
}
`;

// ---------------------------------------------------------------- reflections on floors
C.lights_fragment_maps = C.lights_fragment_maps.replace(
  'radiance += iblRadiance;',
  /* glsl */ `
	radiance += iblRadiance * ENV_SPEC;
	#ifdef USE_SSR
	{
		vec3 ssrN = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz );
		vec3 ssrV = normalize( cameraPosition - vWPos );
		float ssrK = gSSR.z * ( 1.0 - smoothstep( 0.36, 0.50, material.roughness ) ) * ( 1.0 - metalnessFactor * smoothstep( 0.48, 0.74, ssrV.y ) );   // rough stone mirrors nothing you could recognise; seen from above a metal floor would have to show undersides that nobody drew
		if ( ssrK > 0.004 ) { vec4 ssr = gTraceSSR( vWPos, normalize( mix( vec3( 0.0, 1.0, 0.0 ), ssrN, SSR_BUMP ) ), ssrV, material.roughness ); radiance = mix( radiance, ssr.rgb, ssr.a * ssrK ); }
	}
	#endif
`,
);

// ---------------------------------------------------------------- the small lights: a real loop instead of eight copies of the code. Half the program, and a light that is off or far away costs nothing
C.lights_fragment_begin = C.lights_fragment_begin.replace(
  /#if \( NUM_POINT_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/,
  /* glsl */ `
	#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
		for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
			PointLight pl = pointLights[ i ];
			vec3 plv = pl.position - geometryPosition;
			if ( pl.color.r + pl.color.g <= 0.0 || dot( plv, plv ) > pl.distance * pl.distance ) continue;
			getPointLightInfo( pl, geometryPosition, directLight );
			#ifdef FIRE_SHADOW
				if ( gCapN.x > 0.5 && FIRE_SHADOW && max( directLight.color.r, directLight.color.g ) > 0.04 && dot( plv, geometryNormal ) > 0.0 ) directLight.color *= i < 5 ? gFireShade( vWPos, plv * mat3( viewMatrix ), 0.30, 5.0 ) : gFireShade( vWPos, plv * mat3( viewMatrix ), 0.14, 9.0 );
			#endif
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	#endif`,
);
// ---------------------------------------------------------------- the key light comes through a window
C.lights_fragment_begin = C.lights_fragment_begin
  .replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight ); { vec3 wl = gWindow( vWPos ); directLight.color *= wl; if ( max( wl.r, max( wl.g, wl.b ) ) < 0.004 ) directLight.visible = false; }',
  )
  .replace('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow )');
if (!C.lights_fragment_begin.includes('gWindow')) console.warn('patch: key light not found');
if (!C.lights_fragment_begin.includes('PointLight pl = ')) console.warn('patch: point light loop not found');

// ---------------------------------------------------------------- shadows: contact hardening (PCSS) with the nearest-occluder map
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(
  /#if defined\( SHADOWMAP_TYPE_PCF \)\s*float getShadow\([\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/,
  /* glsl */ `
	#if defined( SHADOWMAP_TYPE_PCF )

		uniform sampler2D gBlk;
		uniform vec4 gShadow;
		uniform float gShK;

		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			vec3 sc = shadowCoord.xyz / shadowCoord.w;
			// the surface itself, as a plane in the light's space: every tap is compared with it, so that the bias can be tiny and shadows start where things touch the floor
			vec3 qx = dFdx( sc ), qy = dFdy( sc ); float det = qx.x * qy.y - qx.y * qy.x; vec2 gr = abs( det ) > 1e-14 ? vec2( qx.z * qy.y - qy.z * qx.y, qy.z * qx.x - qx.z * qy.x ) / det : vec2( 0.0 ); { float gl = length( gr ), gm = 2.6 * gShK; if ( gl > gm ) gr *= gm / gl; }
			sc.z += shadowBias;
			if ( sc.x <= 0.0 || sc.x >= 1.0 || sc.y <= 0.0 || sc.y >= 1.0 || sc.z > 1.0 ) return 1.0;
			float phi = gIGN( gl_FragCoord.xy + gQ.z ) * 6.2831853;
			vec2 texel = 1.0 / shadowMapSize;
			// how far away is what stands in the light?
			float sum = 0.0, n = 0.0;
			float sr = gShadow.w * 1.05;
			for ( int i = 0; i < 6 * SHADOW_MUL; i ++ ) {
				vec2 o = vogelDiskSample( i, 6 * SHADOW_MUL, phi ) * sr * texel; float b = textureLod( gBlk, sc.xy + o, 0.0 ).r;
				float w = step( b, sc.z + dot( gr, o ) - gShadow.z );
				sum += b * w; n += w;
			}
			float pen = gShadow.y;
			if ( n > 0.0 ) pen = clamp( ( sc.z - sum / n ) * gShadow.x * shadowMapSize.x, gShadow.y, gShadow.w );
			float s = 0.0;
			int TAPS = int( gQ.x ) * SHADOW_MUL;
			for ( int i = 0; i < 32; i ++ ) {
				if ( i >= TAPS ) break;
				vec2 o = vogelDiskSample( i, TAPS, phi ) * pen * texel; s += textureLod( shadowMap, vec3( sc.xy + o, sc.z + dot( gr, o ) ), 0.0 ); }
			s /= float( TAPS );
			return mix( 1.0, s, shadowIntensity );
		}

	#elif defined( SHADOWMAP_TYPE_VSM )`,
);

C.common =
  `#ifndef SSR_BUMP\n#define SSR_BUMP 0.25\n#endif\n#ifndef ENV_SPEC\n#define ENV_SPEC 1.0\n#endif\n#ifndef SHADOW_MUL\n#define SHADOW_MUL 1\n#endif\n` +
  C.common;

// materials without their own onBeforeCompile get the shared uniforms by themselves
THREE.Material.prototype.onBeforeCompile = function patched(shader) {
  if (!this.isShaderMaterial) attach(shader);
};
