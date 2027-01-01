// What every effect shader needs: the depth of the solid world, read by hand (the effect pass has no depth buffer).
export const depthUniforms = (view) => ({
  tDepth: view.fxDepth,
  uNF: view.camUniforms.nf,
  gRes: view.U.gRes,
  uProj: view.camUniforms.proj,
  uInvV: view.camUniforms.invV,
});
export const DEPTH_GLSL = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uNF; uniform vec4 gRes; uniform vec4 uProj; uniform mat4 uInvV;
float sceneZ() { float d = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r; return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
/* 1 in front of the world, fades out over range metres where it goes in */
float softDepth( float z, float range ) { return clamp( ( sceneZ() - z ) / max( range, 1e-3 ), 0.0, 1.0 ); }
/* world position of what the solid world shows at this pixel */
vec3 sceneP() { float z = sceneZ(); vec2 uv = gl_FragCoord.xy * gRes.zw; return ( uInvV * vec4( ( uv * 2.0 - 1.0 ) * uProj.xy * z, - z, 1.0 ) ).xyz; }
`;
