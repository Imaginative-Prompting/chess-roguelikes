// PASSED PAWN - the world round the game: the board itself, its frame, and the dark hall it stands in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, S, makeRng } from './g.js';
import { surfMat, tex } from './texgen.js';
import { addReflection } from './gfx.js';
import { lathe_, bbox_, extr_, T_, tor_, cyl_, sph_ } from './kit.js';

function tiles(dark, rng) {
  // one tile = bevelled slab, top at y = 0, worn edges; every tile shows another piece of the marble
  const pos = [], nor = [], uv = [], col = [], idx = [], h = S / 2 - .22, b = .34; let n = 0;
  const rings = [[h, -1.6, 0], [h, -b, 0], [h - b * .35, -b * .28, .5], [h - b, 0, 1], [h - 2.2, 0, 1], [h - 5.5, 0, 1]];
  for (let s = 0; s < 64; s++) {
    if ((((s & 7) + (s >> 3)) % 2 === 0) !== dark) continue; const cx = ((s & 7) - 3.5) * S, cz = (3.5 - (s >> 3)) * S, ou = rng() * 3, ov = rng() * 3, ro = Math.floor(rng() * 4) * Math.PI / 2, co = Math.cos(ro), si = Math.sin(ro), tint = .86 + rng() * .24;
    const st = n; const put = (x, y, z, nx, ny, nz, k) => { pos.push(cx + x, y, cz + z); nor.push(nx, ny, nz); uv.push((x * co - z * si) / 17 + ou, (x * si + z * co) / 17 + ov); const v = k * tint; col.push(v, v, v); n++; };
    for (let side = 0; side < 4; side++) { const a = side * Math.PI / 2, dx = Math.round(Math.sin(a)), dz = Math.round(Math.cos(a)), tx = dz, tz = -dx;
      const base = n; rings.forEach(([r, y, up], i) => { const k = i === 0 ? .1 : i === 1 ? .35 : i === 2 ? .8 : i === 3 ? 1.12 : i === 4 ? .93 : 1.0; for (const e of [-1, 1]) put(dx * r + tx * r * e, y, dz * r + tz * r * e, dx * (1 - up), up, dz * (1 - up), k); });
      for (let i = 0; i < rings.length - 1; i++) { const a0 = base + i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); } }
    const c = n, r = rings[5][0]; put(-r, 0, r, 0, 1, 0, 1); put(r, 0, r, 0, 1, 0, 1); put(-r, 0, -r, 0, 1, 0, 1); put(r, 0, -r, 0, 1, 0, 1); idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// thin serif figures for the frame, drawn as strokes
function letters() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '62px Marcellus, "Times New Roman", serif';
  'ABCDEFGH12345678'.split('').forEach((l, i) => c.fillText(l, i * 64 + 32, 68)); const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
}
export function buildWorld() {
  const g = new THREE.Group(); g.name = 'world'; const rng = makeRng(20260), add = (geo, mat, layer, cast = false, rec = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = rec; if (layer) m.layers.set(layer); g.add(m); return m; };
  const mL = addReflection(surfMat('floorW', { bump: 7, vertexColors: true, env: .75 }), { strength: .85, blur: 2.0 }), mD = addReflection(surfMat('floorB', { bump: 7, vertexColors: true, env: 1.0 }), { strength: 1.0, blur: 1.6 });
  const tl = add(tiles(false, rng), mL, 1), td = add(tiles(true, rng), mD, 1); tl.name = 'tilesLight'; td.name = 'tilesDark';
  const brass = surfMat('gold', { size: 512, bump: 6, env: 1.2, tint: 0xc9a878 }), wal = surfMat('walnut', { size: 1024, bump: 5, env: .9 }), dark = surfMat('slab', { bump: 9, env: .9 });
  const B = S * 4;   // half a board
  { const p = new THREE.PlaneGeometry(S * 8 + .6, S * 8 + .6); p.rotateX(-Math.PI / 2); p.translate(0, -.42, 0); add(p, brass, 1); }
  // frame: brass lip, walnut, brass inlay, walnut, outer moulding
  const ring = (r0, r1, y0, y1, mat, bev = .2) => { const gs = []; for (let i = 0; i < 4; i++) { const w = r1 - r0, L = r1 * 2; const sh = new THREE.Shape(); sh.moveTo(-L / 2, r1); sh.lineTo(L / 2, r1); sh.lineTo(r0, r0); sh.lineTo(-r0, r0); sh.closePath(); const e = new THREE.ExtrudeGeometry(sh, { depth: Math.abs(y1 - y0) - bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .6, bevelOffset: -bev * .6, bevelSegments: 2 }); e.rotateX(Math.PI / 2); e.translate(0, y1 - bev, 0); e.rotateY(i * Math.PI / 2); const p = e.attributes.position, u = e.attributes.uv; for (let k = 0; k < p.count; k++) { const a = i % 2 ? p.getZ(k) : p.getX(k), b = i % 2 ? p.getX(k) : p.getZ(k); u.setXY(k, a / 60 + i * .31, b / 60 + p.getY(k) / 60); } gs.push(e); } return add(mergeGeometries(gs), mat, 1, false); };
  ring(B + .1, B + 1.3, -6, .35, brass, .15); ring(B + 1.3, B + 15, -9, .15, wal, .3); ring(B + 11.6, B + 12.3, -3, .32, brass, .08); ring(B + 15, B + 17.4, -11, .8, wal, .8); ring(B + 17.4, B + 18.2, -12, -.4, brass, .2);
  // coordinates
  { const t = letters(), m = new THREE.MeshStandardMaterial({ color: 0xe0b064, metalness: 1, roughness: .34, transparent: true, alphaMap: t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.6, emissive: 0x3a2408 }), gs = []; const put = (i, x, z, r) => { const p = new THREE.PlaneGeometry(9, 9 * 2); const u = p.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + u.getX(k)) / 16, u.getY(k)); p.rotateX(-Math.PI / 2); p.rotateY(r); p.scale(1, 1, 1); p.translate(x, .2, z); gs.push(p); }; for (let i = 0; i < 8; i++) { put(i, (i - 3.5) * S, B + 6.5, 0); put(i, (i - 3.5) * S, -B - 6.5, Math.PI); put(8 + i, -B - 6.5, (3.5 - i) * S, 0); put(8 + i, B + 6.5, (3.5 - i) * S, 0); } const me = add(mergeGeometries(gs), m, 1); me.renderOrder = 2; }
  // steps down to the floor of the hall
  const steps = []; for (let i = 0; i < 4; i++) { const r = B + 24 + i * 13, y = -11 - i * 5; steps.push(T_(bbox_(r * 2, 5.2, r * 2, .5, { uv: 1 / 64 }), 0, y - 2.6, 0)); } add(mergeGeometries(steps), dark, 1);
  { const p = new THREE.PlaneGeometry(1500, 1500); p.rotateX(-Math.PI / 2); p.translate(0, -31, 0); const u = p.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 15, u.getY(k) * 15); add(p, dark, 1); }
  // the hall: colossal columns, tall cold windows
  const colG = mergeGeometries([lathe_([{ p: [[19, 0], [19.4, 1], [19.4, 7], [18.6, 8]], n: 2 }, { p: [[17.2, 8], [18.4, 10], [18.4, 13], [16.6, 15.5]], n: 4 }, { p: [[15.2, 15.5], [14.6, 22], [13.4, 120], [12.4, 214]], n: 3, nr: 80, flute: [10, 1.1, .25] }, { p: [[12.6, 214], [14.2, 216], [14.2, 219], [12.8, 221]], n: 3 }, { p: [[12.8, 221], [16, 229], [23, 238]], n: 4 }], 40, { uv: 1 / 60, ao: 9 }), T_(bbox_(50, 9, 50, 1, { uv: 1 / 60 }), 0, 242, 0)]);
  const spots = []; for (let z = -5; z <= 2; z++) for (const s of [-1, 1]) spots.push([s * 232, z * 78 + 20]); for (let x = -2; x <= 2; x++) if (x) spots.push([x * 78, -370]); for (const s of [-1, 1]) for (let z = -5; z <= 2; z++) spots.push([s * 350, z * 78 - 18]);
  const colM = surfMat('plaster', { bump: 9, env: .5, tint: 0x9aa0a6, vertexColors: true }), ci = new THREE.InstancedMesh(colG, colM, spots.length), mt = new THREE.Matrix4(); spots.forEach(([x, z], i) => ci.setMatrixAt(i, mt.makeTranslation(x, -31, z))); ci.frustumCulled = false; ci.receiveShadow = false; ci.castShadow = false; g.add(ci);
  // arches between the columns at the far end and the great round window behind Black's king
  const winM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; uniform float t;
    float ln(float d, float w){ return smoothstep(w*1.6, w*.7, abs(d)); }
    void main(){ vec2 p = u*2.-1.; p.x *= .42; float ar = p.y > .58 ? length(vec2(p.x, p.y-.58)) - .42 : abs(p.x)-.42; float in_ = smoothstep(.0,-.02, ar); float m = 1.; m *= 1.-ln(p.x,.012); m *= 1.-ln(abs(p.x)-.21,.008); float r = fract((p.y+1.)*4.5); m *= 1.-ln(r-.5,.05); m *= 1.-ln(ar+.03,.014);
      vec3 c = mix(vec3(.10,.22,.30), vec3(.55,.78,.92), smoothstep(-1.,.9,p.y)); c = mix(c, vec3(1.,.72,.40), .30*smoothstep(.2,.95,p.y)); gl_FragColor = vec4(c*in_*m*(.55+.45*smoothstep(-1.,.4,p.y))*1.5, 1.); }` });
  const wg = []; const win = (x, y, z, ry, w, h) => { const p = new THREE.PlaneGeometry(w, h); p.rotateY(ry); p.translate(x, y, z); wg.push(p); }; for (let z = -5; z <= 1; z++) for (const s of [-1, 1]) win(s * 392, 78, z * 78 + 59 - 18, -s * Math.PI / 2, 46, 178); for (let x = -2; x <= 1; x++) win((x + .5) * 78 , 78, -430, 0, 46, 178); { const m = add(mergeGeometries(wg), winM, 0, false, false); m.renderOrder = -1; }
  // light falling out of the windows, long and soft
  const shM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }', fragmentShader: `varying vec2 u; varying vec3 w; uniform float t; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ float a = smoothstep(0.,.35,u.x)*smoothstep(1.,.65,u.x)*smoothstep(0.,.55,u.y)*smoothstep(1.02,.9,u.y); a *= .55+.45*n(vec2(u.x*9.+t*.05, u.y*2.-t*.03)); gl_FragColor = vec4(vec3(.30,.46,.56)*a*.115, 1.); }` });
  { const gs = []; for (let z = -5; z <= 1; z++) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const p = new THREE.PlaneGeometry(60, 330); p.rotateY(s * (Math.PI / 2 - .3 + k * .5)); p.rotateZ(s * -.72); p.translate(s * 268, 60, z * 78 + 41); gs.push(p); } add(mergeGeometries(gs), shM, 1, false, false).renderOrder = 3; }
  // four great candle stands at the corners of the board
  const stand = [], wax = [], fl = []; const lamp = (x, z) => { stand.push(T_(lathe_([{ p: [[7, 0], [7.2, .6], [7, 1.8], [4, 3]], n: 3 }, { p: [[2.2, 3], [1.4, 8], [1.9, 14], [1.2, 24], [1.7, 34], [1.1, 44]], n: 5 }, { p: [[1.1, 44], [5, 46.5], [8.4, 47.4], [8.6, 48.2], [7.6, 48]], n: 3 }], 24, { uv: 1 / 20 }), x, -11, z)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + x, r = i ? 5.2 : 0, h = 5 + ((i * 7) % 5) * 1.5 + (i ? 0 : 5); wax.push(T_(cyl_(1.15, 1.25, h, 12), x + Math.sin(a) * r, 37 + h / 2, z + Math.cos(a) * r)); fl.push([x + Math.sin(a) * r, 37 + h + 1.9, z + Math.cos(a) * r, 2.3]); } };
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamp(x * (B + 33), z * (B + 33)); add(mergeGeometries(stand), brass, 0); add(mergeGeometries(wax), new THREE.MeshStandardMaterial({ color: 0xe9d9b8, roughness: .5, emissive: 0xff9a48, emissiveIntensity: .35 }), 0);
  const flames = makeFlames(fl); g.add(flames);
  // fallen giants from other games, half in the dark
  if (G.pieces) { const f = (t, c, x, z, ry, tilt, s = 1.12) => { const o = G.pieces.makeStatue(t, c), w = new THREE.Group(); o.rotation.set(0, 0, 0); o.position.y = 0; const inner = new THREE.Group(); inner.add(o); inner.rotation.z = tilt; w.add(inner); w.position.set(x, -31 + 8.6 * s, z); w.rotation.y = ry; w.scale.setScalar(s); g.add(w); }; f('r', 'w', -186, 44, .7, 1.5); f('n', 'b', 188, -30, 2.4, -1.45); f('b', 'b', 196, 58, 2.0, 1.52); f('p', 'w', -196, -62, 2.6, 1.5); f('p', 'b', -178, 104, .2, 1.52); f('q', 'w', 178, -128, .8, 1.5); }
  // dust in the light
  const N = 520, dp = new Float32Array(N * 3), ds = new Float32Array(N); for (let i = 0; i < N; i++) { dp[i * 3] = (rng() - .5) * 330; dp[i * 3 + 1] = rng() * 95; dp[i * 3 + 2] = (rng() - .5) * 330; ds[i] = rng(); } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('s', new THREE.BufferAttribute(ds, 1));
  const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 1080 } }, vertexShader: 'attribute float s; uniform float t, h; varying float a; void main(){ vec3 p = position; p.x += sin(t*.11+s*40.)*9.; p.y = mod(p.y + t*(.5+s), 95.); p.z += cos(t*.09+s*70.)*9.; vec4 v = modelViewMatrix*vec4(p,1.); a = (.25+.75*fract(s*13.))*(.5+.5*sin(t*.7+s*90.))*smoothstep(8.,40.,-v.z); gl_PointSize = clamp((.35+s*.5)*h/-v.z, 1.2, 7.); gl_Position = projectionMatrix*v; }', fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.82,.55)*smoothstep(.5,.05,d)*a*.75, 1.); }' }); const dust = new THREE.Points(dg, dm); dust.frustumCulled = false; dust.layers.set(1); g.add(dust);
  let lampT = 0;
  return { group: g, tiles: [tl, td], update(dt, t) { winM.uniforms.t.value = shM.uniforms.t.value = dm.uniforms.t.value = t; flames.material.uniforms.t.value = t; G.pieces?.update?.(dt);
    // the three warm lamps belong to the hall while nobody fights
    if (!G.rooms?.active && G.gfx?.roomLights) { const L = G.gfx.roomLights, P = [[-B - 33, 44, B + 33], [B + 33, 44, -B - 33], [-B - 33, 44, -B - 33]]; for (let i = 0; i < 3; i++) { const l = L[i]; l.position.set(...P[i]); l.color.set(0xff9c50); l.distance = 230; l.decay = 1.5; l.intensity = 1500 * (.9 + .1 * Math.sin(t * 9 + i * 7) * Math.sin(t * 5.3 + i)); } }
  } };
}
// candle and torch flames: one draw call for a whole list of [x,y,z,size]
export function makeFlames(list, { color = 0xffa347, layer = 0 } = {}) {
  const n = list.length, g = new THREE.InstancedBufferGeometry(); const p = new THREE.PlaneGeometry(1, 2.3); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); const o = new Float32Array(n * 4); list.forEach((f, i) => o.set(f, i * 4)); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) }, k: { value: 1 } }, vertexShader: `attribute vec4 o; uniform float t, k; varying vec2 u; varying float s; void main(){ u = uv; s = fract(o.x*1.37+o.z*2.11); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])*.45+vec3(0.,1.,0.)); vec2 q = position.xy; q.x += sin(t*8.+s*50.+q.y*2.)*.07*(uv.y); vec3 w = (modelMatrix*vec4(o.xyz,1.)).xyz + (r*q.x + up*(q.y+.45)*(.92+.12*sin(t*13.+s*90.)))*o.w*k; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec2 u; varying float s; uniform float t; uniform vec3 c; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ vec2 p = u*2.-1.; float y = u.y; float nn = n(vec2(u.x*3.+s*9., y*3.-t*3.2-s*20.))*.6+n(vec2(u.x*7., y*7.-t*5.))*.3; float w = .62*pow(max(1.-y,0.),.62)*smoothstep(-.02,.22,y); float d = abs(p.x + (nn-.45)*.55*y) - w; float f = smoothstep(.10,-.34,d); float core = smoothstep(.0,-.42,d+.18+y*.32); vec3 k = c*f*2.6 + vec3(1.,.86,.55)*core*5. + vec3(.12,.25,.9)*smoothstep(.18,.0,y)*f*.9; float halo = exp(-dot(p*vec2(1.1,1.),p*vec2(1.1,1.))*3.2)*.22; gl_FragColor = vec4(k + c*halo, 1.); }` });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; if (layer) me.layers.set(layer); return me;
}
G.boardscene = { buildWorld, makeFlames };
