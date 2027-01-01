// The renderer: HDR scene -> occlusion, light shafts, reflections, effects, bloom, depth of field, grade -> screen.
// view.scene    everything solid. Materials: G.mat.* or MeshStandard/Physical (patched in patch.js).
// view.fxScene  everything that glows or is transparent (src/fx). Drawn after the solid world, without depth buffer:
//               its shaders read the scene depth themselves (soft particles, floor telegraphs).
import * as THREE from 'three';
import { U } from './patch.js';
import * as S from './shaders.js';

export const TIERS = {
  low: {
    msaa: 0,
    taa: true,
    px: 1280 * 720,
    out: 1920 * 1080,
    shadow: 1024,
    taps: 6,
    ssr: 0,
    ao: 1,
    aoSteps: 3,
    vol: 0,
    dofTaps: 16,
    bloom: 5,
  },
  medium: {
    msaa: 0,
    taa: true,
    px: 1600 * 900,
    out: 1920 * 1080,
    shadow: 1536,
    taps: 8,
    ssr: 12,
    ao: 1,
    aoSteps: 3,
    vol: 10,
    dofTaps: 24,
    bloom: 5,
  },
  high: {
    msaa: 0,
    taa: true,
    px: 1920 * 1080,
    out: 2560 * 1440,
    shadow: 2048,
    taps: 10,
    ssr: 18,
    ao: 1,
    aoSteps: 4,
    vol: 14,
    dofTaps: 36,
    bloom: 6,
    smear: 8,
  },
  ultra: {
    msaa: 0,
    taa: true,
    px: 2560 * 1440,
    out: 3840 * 2160,
    shadow: 4096,
    taps: 16,
    ssr: 28,
    ao: 1,
    aoSteps: 6,
    vol: 24,
    dofTaps: 48,
    bloom: 6,
    smear: 12,
  },
};
const SCALES = [1, 0.88, 0.77, 0.67, 0.58, 0.5];

export function createView(G, canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // our last pass writes display values itself
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  const gl = renderer.getContext(),
    asks = { on: false };
  // A program can fail without being wrong: under load a graphics compiler sometimes gives up (empty log, no error), three keeps the broken one for good, and a whole hall stays white.
  // This is asked before it is used for the first time: three more tries, and only then a complaint, with the lines it is about
  renderer.debug.onShaderError = (g, program, vs, fs) => {
    for (let i = 0; i < 3; i++) {
      for (const s of [vs, fs]) if (!g.getShaderParameter(s, g.COMPILE_STATUS)) g.compileShader(s);
      g.linkProgram(program);
      if (g.getProgramParameter(program, g.LINK_STATUS)) {
        renderer.healed = (renderer.healed || 0) + 1;
        return;
      }
    }
    asks.on = true;
    try {
      const why = (s) => {
        const log = g.getShaderInfoLog(s) || '',
          n = +(/ERROR: \d+:(\d+)/.exec(log)?.[1] || 0),
          l = (g.getShaderSource(s) || '').split('\n');
        return log
          ? `\n${log}${
              n
                ? l
                    .slice(Math.max(0, n - 4), n + 3)
                    .map((t, i) => `${Math.max(0, n - 4) + i + 1}: ${t}`)
                    .join('\n')
                : ''
            }`
          : '';
      };
      console.error('a program does not link: ' + (g.getProgramInfoLog(program) || 'no reason given') + why(vs) + why(fs));
    } finally {
      asks.on = false;
    }
  };
  // three asks every new program for its complaints (three questions, and each one waits until the graphics process has done everything that was asked of it before: together 5 to 8 s of the first minute). They are only of interest when it has failed
  if (!new URLSearchParams(location.search).has('fullask'))
    for (const n of ['getProgramInfoLog', 'getShaderInfoLog']) {
      const f = gl[n].bind(gl);
      gl[n] = (x) => (asks.on ? f(x) : '');
    }
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');

  const scene = new THREE.Scene();
  const fxScene = new THREE.Scene();
  fxScene.matrixWorldAutoUpdate = true;
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 4000);

  // ---- the key light: the only one that casts shadows
  const key = new THREE.DirectionalLight(0xffffff, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0;
  const kc = key.shadow.camera;
  scene.add(key, key.target);
  const sunDir = new THREE.Vector3(-0.45, 0.8, 0.25).normalize();

  // ---- look: moods write here (src/world/moods.js)
  const look = {
    exposure: 1,
    bloom: 0.06,
    bloomTint: new THREE.Color(1, 1, 1),
    contrast: 1.06,
    saturation: 1.05,
    pivot: 0.38,
    lift: new THREE.Vector3(0, 0, 0),
    gain: new THREE.Vector3(1, 1, 1),
    shadows: new THREE.Vector3(1, 1, 1),
    highs: new THREE.Vector3(1, 1, 1),
    vignette: 0.32,
    grain: 0.025,
    ca: 0.0,
    fade: 0,
    fadeCol: new THREE.Color(0, 0, 0),
    flash: 0,
    flashCol: new THREE.Color(1, 1, 1),
    aoStrength: 1.0,
    volRoom: new THREE.Vector4(0, 0, 13.5, 1),
    volume: 1,
    volDensity: 0.004,
    volFalloff: 9,
    volAmbient: new THREE.Color(0.02, 0.03, 0.05),
    volSun: new THREE.Color(1, 0.9, 0.7),
    volNoise: 0.6,
    dof: 1,
    sunSoft: 0.05,
    desat: 0,
    /* where colour comes back from: x, y on the screen, radius in screen heights */ back: new THREE.Vector3(),
    hurt: 0,
    blur: 0,
    blurCenter: new THREE.Vector2(0.5, 0.5),
    ssr: 1,
  };

  // ---- state of the picture between board (0) and room (1)
  const mode = { t: 0, focus: new THREE.Vector3(), shadowHalf: 175, aoRadius: 14 };
  const smoothLerp = (a, b, t) => a * Math.pow(b / a, t); // sizes are interpolated in log space

  let RS_busy = false; // the photographer is at work: no gathering
  // ---- render targets
  let tier = null,
    tierName = 'high',
    scaleIdx = 0,
    W = 0,
    H = 0,
    CW = 0,
    CH = 0;
  const RT = {};
  const HF = THREE.HalfFloatType;
  const rt = (w, h, o = {}) => {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
      type: HF,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
      ...o,
    });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  function free() {
    for (const k in RT) {
      const t = RT[k];
      for (const x of Array.isArray(t) ? t : [t]) {
        x.depthTexture?.dispose();
        x.dispose();
      }
      delete RT[k];
    }
  }

  function allocate() {
    free();
    const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    dt.minFilter = dt.magFilter = THREE.NearestFilter;
    RT.scene = rt(W, H, { depthBuffer: true, depthTexture: dt, samples: tier.msaa });
    RT.hdr = rt(W, H);
    const hw = Math.ceil(W / 2),
      hh = Math.ceil(H / 2),
      qw = Math.ceil(W / 4),
      qh = Math.ceil(H / 4);
    const near = { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    RT.lin = rt(hw, hh, near);
    RT.linPrev = rt(hw, hh, near);
    const r8 = { type: THREE.UnsignedByteType, format: THREE.RGFormat };
    RT.ao0 = rt(hw, hh, r8);
    RT.ao1 = rt(hw, hh, r8);
    RT.aoT = rt(hw, hh, r8);
    RT.vol0 = rt(qw, qh);
    RT.vol1 = rt(qw, qh);
    RT.half = rt(hw, hh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    RT.bd = [];
    RT.bu = [];
    let bw = hw,
      bh = hh;
    for (let i = 0; i < tier.bloom; i++) {
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
      RT.bd.push(rt(bw, bh));
      if (i < tier.bloom - 1) RT.bu.push(rt(bw, bh));
    }
    RT.dof0 = rt(hw, hh);
    RT.dof1 = rt(hw, hh);
    RT.ldr = rt(W, H, { type: THREE.UnsignedByteType });
    if (tier.taa && !RS_busy) {
      RT.all0 = rt(CW, CH);
      RT.all1 = rt(CW, CH);
      if (tier.smear) {
        const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter },
          a = Math.ceil(CW / 20),
          b = Math.ceil(CH / 20);
        RT.fast = rt(a, b, o);
      }
    }
    U.gRes.value.set(W, H, 1 / W, 1 / H);
    for (const t of [RT.linPrev]) {
      renderer.setRenderTarget(t);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear(true, false, false);
    }
    renderer.setRenderTarget(RT.ao0);
    renderer.clear(true, false, false);
    renderer.setRenderTarget(RT.ao1);
    renderer.clear(true, false, false);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(RT.half);
    renderer.clear(true, false, false);
    renderer.setRenderTarget(null);
    first = 2;
  }

  // occluder map for the soft shadows
  let RT_blk = null,
    blkSize = 0;
  function allocBlk() {
    if (RT_blk && blkSize === tier.shadow) return;
    RT_blk?.dispose();
    blkSize = tier.shadow;
    RT_blk = rt(tier.shadow / 4, tier.shadow / 4, {
      type: THREE.FloatType,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    renderer.setRenderTarget(RT_blk);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, false, false);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(null);
    U.gBlk.value = RT_blk.texture;
  }

  let cssW = 0,
    cssH = 0,
    forced = 1;
  function resize(force = false) {
    const w = canvas.clientWidth || window.innerWidth,
      h = canvas.clientHeight || window.innerHeight;
    if (!force && w === cssW && h === cssH) return;
    cssW = w;
    cssH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const full = w * h * dpr * dpr;
    const out = scaleIdx > 2 && tierName === 'low' ? 1280 * 720 : tier.out,
      s = Math.min(1, Math.sqrt(out / full)) * dpr; // gathered from many moments a small picture fills a big one
    CW = Math.round(w * s);
    CH = Math.round(h * s);
    renderer.setSize(CW, CH, false);
    const k = SCALES[scaleIdx] * forced * Math.min(1, Math.sqrt(tier.px / (CW * CH)));
    W = Math.max(64, Math.round(CW * k));
    H = Math.max(36, Math.round(CH * k));
    camera.aspect = w / h;
    allocate();
    allocBlk();
  }

  {
    const aa = new URLSearchParams(location.search).get('aa');
    if (aa !== null) for (const k in TIERS) TIERS[k].msaa = +aa;
  } // for tests: ?aa=0
  const FIX = (new URLSearchParams(location.search).get('picture') || '').split(':'); // for tests: ?picture=low or ?picture=medium:2 (tier : how much smaller)
  function setQuality(q, byItself = false) {
    if (TIERS[FIX[0]]) {
      if (tierName === FIX[0] && tier) return;
      q = FIX[0];
      byItself = false;
    }
    const auto = byItself || q === 'auto' || !TIERS[q];
    const name = auto && !byItself ? guess() : q;
    gpuMs = 0;
    view.auto = auto;
    if (tier === TIERS[name]) return;
    tier = TIERS[name];
    tierName = name;
    view.quality = name;
    scaleIdx = +FIX[1] || (auto && noCard ? 4 : 0);
    U.gQ.value.set(tier.taps, Math.max(tier.ssr, 1), 0);
    view.freeStill?.();
    key.shadow.mapSize.set(tier.shadow, tier.shadow);
    if (key.shadow.map) {
      key.shadow.map.depthTexture?.dispose();
      key.shadow.map.dispose();
      key.shadow.map = null;
    }
    build();
    resize(true);
  }
  let noCard = false; // everything is painted by the processor
  function guess() {
    let r = '';
    try {
      const e = gl.getExtension('WEBGL_debug_renderer_info');
      r = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch {
      /* no name, no guess */
    }
    if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(r)) {
      noCard = true;
      return 'low';
    }
    if (/Intel.*(HD|UHD) Graphics/i.test(r) || /Mali|Adreno|PowerVR/i.test(r)) return 'low';
    if (/Intel|Radeon\(TM\) Graphics|Vega \d\b|Radeon Graphics/i.test(r)) return 'medium';
    if (/Apple M\d+(?! ?(Pro|Max|Ultra))/i.test(r)) return 'medium'; // the small chips; whoever has room to spare is moved up in the title
    return 'high';
  }

  // ---- full-screen passes
  const quad = new THREE.Mesh(new THREE.BufferGeometry());
  quad.frustumCulled = false;
  quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fsScene = new THREE.Scene();
  fsScene.add(quad);
  fsScene.matrixWorldAutoUpdate = false;
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const P = {};
  const fs = (frag, uniforms, defines = {}) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: S.VERT,
      fragmentShader: frag,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const run = (mat, target) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(fsScene, fsCam);
  };

  const cam = {
    proj: { value: new THREE.Vector4() },
    nf: { value: new THREE.Vector2() },
    invV: { value: new THREE.Matrix4() },
    camPos: { value: new THREE.Vector3() },
  };
  const noise3 = makeNoise3D();
  const MAXL = 8;
  const shared = {
    uRes: U.gRes,
    uTime: U.gTime,
    uProj: cam.proj,
    uNF: cam.nf,
    uInvV: cam.invV,
    uCam: cam.camPos,
    uFrame: { value: 0 },
  };
  function build() {
    for (const k in P) P[k].dispose();
    const v = (x) => ({ value: x });
    P.blk = fs(S.BLOCKER, { tDepth: v(null), uTexel: v(1 / 2048) });
    P.lin = fs(S.LINEAR_DEPTH, { ...shared, tDepth: v(null) });
    P.ao = fs(S.AO, { ...shared, tLin: v(null), uRadius: v(1.5), uPower: v(1.6) }, { STEPS: tier.aoSteps });
    P.aoBlur = fs(S.AO_BLUR, { ...shared, tAO: v(null), tLin: v(null), uDir: v(new THREE.Vector2()) });
    P.vol = fs(
      S.VOLUME,
      {
        ...shared,
        tLin: v(null),
        tShadow: v(null),
        uShadowM: v(new THREE.Matrix4()),
        uSunDir: U.gSunDir,
        uDens: v(new THREE.Vector4()),
        uAmb: v(look.volAmbient),
        uSunC: v(look.volSun),
        tNoise: v(noise3),
        uMax: v(80),
        uLP: v(Array.from({ length: MAXL }, () => new THREE.Vector4())),
        uLC: v(Array.from({ length: MAXL }, () => new THREE.Vector3())),
        uNoiseAmt: v(0.6),
        uRoom: v(look.volRoom),
        gTime: U.gTime,
        gWin: U.gWin,
        gLeaf: U.gLeaf,
        gWinU: U.gWinU,
        gWinV: U.gWinV,
        gWinP: U.gWinP,
      },
      { STEPS: Math.max(tier.vol, 1), MAXL },
    );
    P.volBlur = fs(S.VOLUME_BLUR, { ...shared, tVol: v(null), tLin: v(null), uDir: v(new THREE.Vector2()) });
    P.compose = fs(S.COMPOSE, {
      ...shared,
      tScene: v(null),
      tDepth: v(null),
      tLin: v(null),
      tVol: v(null),
      uVolOn: v(1),
      uCloth: v(new THREE.Vector4(0, 0, 1, 1)),
      uPulse: v(Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -100, 0))),
      uPulseC: v(Array.from({ length: 16 }, () => new THREE.Vector4())),
      uPulseY: v(Array.from({ length: 16 }, () => new THREE.Vector4())),
      uHero: v(new THREE.Vector4(0, 0, 4, 1)),
      uHand: v(new THREE.Vector4(0, 0, 4, 0)),
      gStage: U.gStage,
      gStageK: U.gStageK,
      gHang: U.gHang,
    });
    P.down0 = fs(S.DOWN_HALF, { ...shared, tSrc: v(null) });
    P.down = fs(S.BLOOM_DOWN, { tSrc: v(null), uTx: v(new THREE.Vector2()) });
    P.up = fs(S.BLOOM_UP, { tSrc: v(null), tBase: v(null), uTx: v(new THREE.Vector2()), uMix: v(0.6) });
    P.dofPre = fs(S.DOF_PRE, { ...shared, tSrc: v(null), tLin: v(null), uFocus: v(new THREE.Vector4()) });
    P.dof = fs(S.DOF, { ...shared, tSrc: v(null), uMaxR: v(12) }, { TAPS: tier.dofTaps });
    P.final = fs(S.FINAL, {
      ...shared,
      tHdr: v(null),
      tBloom: v(null),
      tDof: v(null),
      tDepth: v(null),
      uDofOn: v(0),
      uFocus: v(new THREE.Vector4()),
      uBloom: v(0.06),
      uBloomTint: v(look.bloomTint),
      uExposure: v(1),
      uGrade: v(new THREE.Vector4()),
      uLift: v(look.lift),
      uGain: v(look.gain),
      uShadows: v(look.shadows),
      uHighs: v(look.highs),
      uVig: v(new THREE.Vector4()),
      uFade: v(new THREE.Vector4()),
      uFlash: v(new THREE.Vector4()),
      uHurt: v(0),
      uBlue: v(0),
      uDesat: v(0),
      uBack: v(new THREE.Vector3()),
      uWave: v(Array.from({ length: 4 }, () => new THREE.Vector4())),
      uBlur: v(new THREE.Vector4()),
      uAspect: v(16 / 9),
    });
    P.present = fs(
      S.PRESENT,
      { ...shared, tSrc: v(null), uSrc: v(new THREE.Vector4()), uSharp: v(0.35), uGrain: v(0) },
      { ...(tier.fxaa ? { FXAA: 1 } : {}), ...(tier.taa ? { GRAIN: 1 } : {}) },
    );
    if (tier.taa && tier.smear) {
      P.fast = fs(S.FAST, { ...shared, tSrc: v(null), uSrc: v(new THREE.Vector4()) });
      P.smear = fs(
        S.SMEAR,
        { ...shared, tSrc: v(null), uSrc: v(new THREE.Vector4()), uGrain: v(0.012), tFast: v(null), tLin: v(null), uSmear: v(0) },
        { TAPS: tier.smear },
      );
    }
    if (tier.taa)
      P.gather = fs(S.GATHER, {
        ...shared,
        tSrc: v(null),
        tHist: v(null),
        tDepth: v(null),
        tPrev: v(null),
        uSrc: v(new THREE.Vector4()),
        uOut: v(new THREE.Vector4()),
        uJit: v(new THREE.Vector3()),
        uToPrev: v(new THREE.Matrix4()),
        tScene: v(null),
        uWay: v(0),
      });
  }

  // ---- lights that make the air glow (fires, lamps): set by the light rig every frame
  const halo = {
    n: 0,
    pos: Array.from({ length: MAXL }, () => new THREE.Vector4()),
    col: Array.from({ length: MAXL }, () => new THREE.Vector3()),
  };
  const waves = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, t: -10, dur: 0.5, r: 6, s: 0 }));
  let waveI = 0;
  const pulses = Array.from({ length: 16 }, () => ({
      p: new THREE.Vector4(0, 0, -100, 0),
      c: new THREE.Vector4(),
      y: new THREE.Vector4(),
      k: 0,
    })),
    blind = { k: 0, to: 0, v: 1, self: new THREE.Vector4(0, 0, 4, 1), hand: new THREE.Vector4(0, 0, 4, 0), breath: 0 };

  // ---- timing of the graphics card, for the dynamic resolution
  let query = null,
    qPending = false,
    gpuMs = 0,
    slow = 0,
    acc = 0,
    nAcc = 0,
    first = 2,
    frame = 0,
    sinceChange = 0;
  function timerBegin() {
    if (!timerExt || qPending) return false;
    query = query || gl.createQuery();
    gl.beginQuery(timerExt.TIME_ELAPSED_EXT, query);
    return true;
  }
  function timerEnd() {
    gl.endQuery(timerExt.TIME_ELAPSED_EXT);
    qPending = true;
  }
  function timerPoll() {
    if (!qPending) return;
    if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timerExt.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        gpuMs = gpuMs ? gpuMs * 0.9 + ms * 0.1 : ms;
      }
      qPending = false;
    }
  }
  // per-pass times, for tests: await view.profile(30) -> {pass: ms}
  let prof = null;
  function mark(name) {
    if (!prof || prof.mute) return;
    if (prof.open) {
      gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      prof.open = false;
    }
    if (name) {
      const q = gl.createQuery();
      gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
      prof.open = true;
      prof.q.push([name, q]);
    }
  }
  async function profile(n = 24, dt = 0.016) {
    if (!timerExt) return null;
    const acc = {};
    prof = { q: [], open: false };
    const old = view.auto;
    view.auto = false;
    for (let i = 0; i < n; i++) {
      prof.q.length = 0;
      render(dt);
      mark(null);
      gl.flush();
      const qs = [...prof.q];
      for (let k = 0; k < 200; k++) {
        await new Promise((r) => setTimeout(r, 4));
        if (gl.getQueryParameter(qs[qs.length - 1][1], gl.QUERY_RESULT_AVAILABLE)) break;
      }
      if (gl.getParameter(timerExt.GPU_DISJOINT_EXT)) continue;
      const f = {};
      for (const [name, q] of qs) {
        f[name] = (f[name] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
      for (const k in f) (acc[k] ||= []).push(f[k]);
    }
    prof = null;
    view.auto = old;
    const out = {};
    let sum = 0;
    for (const k in acc) {
      const a = acc[k].sort((x, y) => x - y);
      out[k] = +a[Math.floor(a.length * 0.3)].toFixed(3);
      sum += out[k];
    }
    out.total = +sum.toFixed(2);
    return out;
  }
  /** true cost of a whole frame: many in one go under one clock (a clock per pass costs more than most passes) */
  async function bulk(n = 30, dt = 0.016) {
    if (!timerExt) return null;
    const old = view.auto;
    view.auto = false;
    const all = [];
    for (let r = 0; r < 5; r++) {
      prof = { q: [], open: false, mute: true };
      const q = gl.createQuery();
      gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) render(dt);
      const cpu = (performance.now() - t0) / n;
      gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      gl.flush();
      prof = null;
      for (let k = 0; k < 500 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((f) => setTimeout(f, 4));
      if (!gl.getParameter(timerExt.GPU_DISJOINT_EXT)) all.push([gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / n, cpu]);
    }
    view.auto = old;
    all.sort((a, b) => a[0] - b[0]);
    const m = all[Math.floor(all.length / 3)] || [0, 0];
    return { gpu: +m[0].toFixed(3), cpu: +m[1].toFixed(2), calls: renderer.info.render.calls, px: `${W}x${H}` };
  }
  // Automatic quality: one step to what fits, not ten small ones. What a frame costs at every setting was measured once (ms that are always there + ms per million pixels); after a second it is known how much slower
  // this machine is than that one. In play only the resolution moves (nobody sees it); the tier changes where a hitch doesn't matter (title, menu, between levels).
  const COST = { low: [0.62, 0.4], medium: [0.8, 0.46], high: [0.9, 0.5], ultra: [1.5, 0.85] },
    NAMES = Object.keys(TIERS);
  const LADDER = [
    ['high', 0],
    ['high', 1],
    ['medium', 0],
    ['medium', 1],
    ['medium', 2],
    ['low', 0],
    ['low', 1],
    ['low', 2],
    ['low', 3],
    ['low', 4],
    ['low', 5],
  ];
  const cost = (name, i, x = 1) =>
    COST[name][0] * x ** 0.6 +
    (x * COST[name][1] * Math.min(TIERS[name].px, cssW * cssH * Math.min(window.devicePixelRatio || 1, 2) ** 2) * SCALES[i] ** 2) / 1e6; // on a machine x times slower
  const slower = (ms) => {
    let a = 0.05,
      b = 400;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (cost(tierName, scaleIdx, m) < ms) a = m;
      else b = m;
    }
    return a;
  };
  let before = 0,
    futile = 0,
    rest = 0,
    calm = 0,
    best = -1;
  const safe = () => ['title', 'menu', 'intro'].includes(G?.flow?.name || 'title') && G?.world?.warm?.done;
  const go = ([name, i]) => {
    slow = calm = 0;
    sinceChange = 0;
    if (name !== tierName) setQuality(name, true);
    if (i !== scaleIdx) {
      scaleIdx = i;
      resize(true);
    }
  };
  let lastAt = 0,
    crawl = 0,
    crawled = 0;
  function adapt(rdt) {
    const at = performance.now(),
      gap = at - lastAt;
    lastAt = at;
    if (!view.auto || document.hidden) {
      crawl = crawled = 0;
      return;
    }
    // The game never lets more than 0.05 s pass in one picture, so rdt can't tell of a machine that needs a quarter of a second for each (a browser without a graphics card): that one gets the smallest picture at once.
    if (gap > 160 && gap < 5000 && !G?.manual && G?.world?.warm?.done && (view.blindTimer || !timerExt || !gpuMs || gpuMs > 60)) {
      crawl++;
      crawled += gap;
    } else crawl = crawled = 0;
    if (crawl >= 5 && crawled > 2500) {
      crawl = crawled = before = futile = 0;
      if (tierName !== 'low' || scaleIdx < 5) {
        go(LADDER[LADDER.length - 1]);
        return;
      }
    }
    sinceChange += rdt;
    acc += rdt;
    nAcc++;
    if (rest > 0) rest -= rdt;
    if (acc < 1) return;
    let ms = (acc / nAcc) * 1000,
      gpu = timerExt && !view.blindTimer ? gpuMs : 0;
    acc = 0;
    nAcc = 0;
    if (view.pretend) {
      const g = cost(tierName, scaleIdx, view.pretend);
      ms = Math.max(1, Math.ceil(g / 16.7)) * 16.7;
      gpu = view.blindTimer ? 0 : g;
    } // tests: a machine so many times slower
    if (before && sinceChange > 1.5) {
      if (ms > before * 0.93) {
        if (++futile >= 2) {
          rest = 90;
          futile = 0;
          if (scaleIdx) {
            scaleIdx = 0;
            resize(true);
          }
        }
      } else futile = 0;
      before = 0;
    } // smaller did not help: something else is slow
    if (rest > 0 || before || !NAMES.includes(tierName) || tierName === 'ultra') return;
    slow = ms > 19.2 && (!gpu || gpu > 12.5) ? slow + 1 : 0;
    calm = ms < 17.8 && !slow ? calm + 1 : 0;
    const free = safe(),
      list = free ? LADDER : SCALES.map((_, i) => [tierName, i]),
      x = slower(gpu || ms * 0.85),
      now = cost(tierName, scaleIdx, x),
      fits = (ms) => list.find((c) => cost(...c, x) <= ms) || list[list.length - 1];
    if (slow >= 2 && sinceChange > 2.5) {
      let to = fits(12.5);
      if (cost(...to, x) >= now) to = list.filter((c) => cost(...c, x) < now).pop();
      before = ms;
      if (to) {
        if (!gpu) best = Math.max(best, scaleIdx);
        go(to);
      } else {
        before = 0;
        slow = 0;
      }
    } else if (free && scaleIdx > 2 && tierName !== 'low' && sinceChange > 2.5)
      go(fits(12.5)); // too coarse for this tier: the next one down looks better at full size
    else if (gpu && calm >= 5 && sinceChange > (free ? 6 : 25)) {
      const to = fits(9.5);
      if (cost(...to, x) > now * 1.05) go(to);
      else calm = 0;
    } else if (!gpu && calm >= 25 && scaleIdx > 0 && scaleIdx - 1 > best && sinceChange > 30) go([tierName, scaleIdx - 1]); // no clock on this card: try, and remember where it was too much
  }

  const keepP = new THREE.Matrix4(),
    lastVP = new THREE.Matrix4(),
    jit = new THREE.Vector2();
  let jn = 0;
  const halton = (i, b) => {
    let f = 1,
      r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  };
  const tmpV = new THREE.Vector3(),
    tmpV2 = new THREE.Vector3(),
    VP = new THREE.Matrix4();
  const lq = new THREE.Quaternion(),
    lm = new THREE.Matrix4(),
    up = new THREE.Vector3(0, 1, 0),
    inv = new THREE.Quaternion();

  function placeShadow() {
    const half = mode.shadowHalf;
    const f = mode.focus;
    // keep the map still while the light follows: snap to whole texels, in light space
    lm.lookAt(sunDir, tmpV.set(0, 0, 0), up);
    lq.setFromRotationMatrix(lm);
    inv.copy(lq).invert();
    tmpV.copy(f).applyQuaternion(inv);
    const tx = (half * 2) / tier.shadow;
    tmpV.x = Math.round(tmpV.x / tx) * tx;
    tmpV.y = Math.round(tmpV.y / tx) * tx;
    tmpV.applyQuaternion(lq);
    key.target.position.copy(tmpV);
    const depth = smoothLerp(420, 110, mode.t);
    key.position.copy(tmpV).addScaledVector(sunDir, depth);
    kc.left = -half;
    kc.right = half;
    kc.top = half;
    kc.bottom = -half;
    kc.near = 1;
    kc.far = depth * 2;
    kc.updateProjectionMatrix();
    const range = kc.far - kc.near;
    U.gShK.value = (half * 2) / range;
    key.shadow.bias = (-smoothLerp(0.34, 0.026, mode.t) * (2048 / tier.shadow)) / range;
    // softness: width of the half shadow = distance to the occluder * angular size of the light
    U.gShadow.value.set(
      (look.sunSoft * (kc.far - kc.near)) / (half * 2),
      1.1,
      (smoothLerp(1.1, 0.13, mode.t) * (2048 / tier.shadow)) / range,
      (16 * tier.shadow) / 2048,
    );
    U.gSunDir.value.copy(sunDir);
  }

  function blockerPass() {
    const dt = key.shadow.map?.depthTexture;
    if (!dt) return;
    const t = renderer.properties.get(dt).__webglTexture;
    if (!t) return;
    const T = gl.TEXTURE_2D;
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(T, t);
    gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.NONE);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    P.blk.uniforms.tDepth.value = dt;
    P.blk.uniforms.uTexel.value = 1 / tier.shadow;
    run(P.blk, RT_blk);
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(T, t);
    gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  const view = {
    renderer,
    scene,
    fxScene,
    camera,
    key,
    look,
    halo,
    quality: 'high',
    auto: true,
    RT,
    P,
    U,
    /** the gathering follows everybody who says where he was in the last picture (actors/motion.js) */
    ways: new URLSearchParams(location.search).get('move') !== '0',
    /** how long the shutter is open, in parts of a picture: fast blows smear along their way (high and ultra). Hangs on the setting 'Camera shake' (off: nothing smears either); ?blur=0 for tests. fast: how far the fastest point of anybody has come in this picture, in pixels at 1080 lines (motion.js) */
    smear: 0.5,
    fast: 0,
    box: null,
    /** asked before every picture, when the camera has its place: f({ VP, t, focus, sun, half }) */
    before: [],
    /** 0 = the whole board, 1 = in a room. setMode('mix', t) in between. */
    setMode(m, t = 0) {
      mode.t = m === 'board' ? 0 : m === 'room' ? 1 : t;
    },
    get modeT() {
      return mode.t;
    },
    /** what the picture is about (world metres): shadows and sharpness follow it */
    setFocus(x, y, z) {
      mode.focus.set(x, y, z);
    },
    setSun(x, y, z) {
      sunDir.set(x, y, z).normalize();
    },
    sunDir,
    setQuality,
    resize,
    get noCard() {
      return noCard;
    }, // the processor paints the pictures (no graphics card, or none for this browser)
    get stats() {
      return {
        W,
        H,
        scale: SCALES[scaleIdx],
        tier: tierName,
        gpuMs,
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
      };
    },
    /** a ring that bends the picture. World position, radius in m, seconds, strength 0..1 */
    shockwave(x, y, z, r = 7, dur = 0.45, s = 0.6) {
      const w = waves[waveI++ % 4];
      w.x = x;
      w.y = y;
      w.z = z;
      w.r = r;
      w.dur = dur;
      w.s = s;
      w.t = U.gTime.value;
    },
    /** Blindfold. k 0..1: the cloth is drawn over the picture (or taken off) in so many seconds */
    setBlind(k, sec = 1.4) {
      if (sec > 0) {
        blind.to = k;
        blind.v = 1 / sec;
      } else view.blind = k;
    },
    /** the same by hand, 0..1 */
    get blind() {
      return blind.k;
    },
    set blind(k) {
      blind.k = blind.to = k;
      if (!k) for (const p of pulses) p.p.z = -100;
    },
    /** ...a sound makes light: a wave runs outward from here (world metres), draws edges and grazes the stone. r = how far, dur = seconds to get there (or speed). close: a ring that closes in instead, there in dur seconds */
    pulse(x, z, { r, reach, power = 1, col = [1, 0.93, 0.8], dur, speed, y = 1.1, close = false } = {}) {
      if (!(blind.k > 0)) return null;
      r ??= reach ?? 10;
      dur ??= speed ? r / speed : 0.5;
      const now = U.gTime.value;
      let q = pulses[0],
        bs = 1e9;
      for (const p of pulses) {
        const left = p.p.z + p.y.y - now,
          s = left <= 0 ? -1 : p.k * left;
        if (s < bs) {
          bs = s;
          q = p;
        }
      } // a free one, or the one that is missed least
      q.k = power * r;
      q.p.set(x, z, now, r);
      q.c.set(col[0] * power, col[1] * power, col[2] * power, (close ? -r : r) / dur);
      q.y.set(y, close ? dur : dur + 1.6, 0.05 + r * 0.023, 0);
      return q;
    },
    /** ...and what you can touch: the warm light around yourself */
    blindSelf(x, z, r = 3.5, k = 1) {
      blind.self.set(x, z, r, k);
    },
    hero: blind.self,
    /** ...and around somebody you hold by the hand (board/board.js) */
    blindHand(x, z, r = 3.5, k = 1) {
      blind.hand.set(x, z, r, k);
    },
    render,
    compile,
    link: (o) => one(o, scene),
    profile,
    bulk,
    force(i) {
      view.auto = false;
      scaleIdx = i;
      resize(true);
    },
    dispose() {
      free();
      renderer.dispose();
    },
  };

  /** asks the driver for the programs of one object (as part of the scene, or of its own); resolves when they are linked */
  async function one(o, target) {
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(RT.scene);
    try {
      const p = renderer.compileAsync(o, camera, target);
      renderer.setRenderTarget(old);
      await p;
    } catch (e) {
      renderer.setRenderTarget(old);
      console.warn('compile', e.message);
    }
  }
  /** builds the programs of everything in the scene (and of extra objects) without a stall; call it while nothing important moves */
  async function compile(...extra) {
    await G?.world?.staged;
    placeShadow();
    camera.updateMatrixWorld();
    const old = renderer.getRenderTarget();
    const post = (list, target) => {
      const sc = new THREE.Scene(),
        g = quad.geometry;
      for (const m of list) {
        const q = new THREE.Mesh(g, m);
        q.frustumCulled = false;
        sc.add(q);
      }
      renderer.setRenderTarget(target);
      const p = renderer.compileAsync(sc, fsCam);
      renderer.setRenderTarget(old);
      return p;
    }; // the passes: into textures, and the last ones to the screen
    const dark = new THREE.Scene(),
      g = new THREE.BoxGeometry();
    for (const [side, many] of [
      [THREE.BackSide, 0],
      [THREE.BackSide, 1],
      [THREE.DoubleSide, 0],
    ]) {
      const m = new THREE.MeshDepthMaterial({ side });
      dark.add(many ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m));
    } // what throws a shadow (three makes these only when it draws the first shadow: 0.4 s)
    const C = scene.children,
      all = [...C],
      table = G?.firstBox && G.world.board?.group;
    if (table) C.splice(C.indexOf(table), 1);
    const main = one(scene, null);
    if (table) C.splice(0, C.length, ...all); // (the demo begins in the box: what is on the table is linked later)
    await Promise.all([
      main,
      one(dark, scene),
      one(fxScene, null),
      post(Object.values(P), RT.hdr),
      post([P.final, P.present, ...(P.smear ? [P.smear] : [])], null),
      ...(renderer.waits || []),
      ...extra.map((o) => one(o, scene)),
    ]);
  }

  function render(rdt = 0.016) {
    resize();
    frame++;
    renderer.info.reset();
    timerPoll();
    adapt(rdt);
    U.gTime.value += rdt;
    shared.uFrame.value = frame % 64;
    const timed = !prof && timerBegin();
    draw(rdt);
    if (timed) timerEnd();
  }
  /** one picture of the world. photo: {target, dof: {d, near, far, r}} = beside the running film (see still) */
  function draw(rdt, photo = null) {
    const t = mode.t;
    mode.shadowHalf = smoothLerp(190, 21, t);
    mode.aoRadius = smoothLerp(15, 1.7, t);
    camera.near = smoothLerp(12, 1.2, t);
    camera.far = 5200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const f of view.before) f({ VP, t, focus: mode.focus, sun: sunDir, half: mode.shadowHalf, photo: !!photo }); // who is in the picture at all
    const gather = tier.taa && !photo && !!RT.all0;
    U.gQ.value.z = gather ? 5.588238 * (frame % 16) : 0;
    if (gather) {
      jn = (jn + 1) % 16;
      jit.set(halton(jn + 1, 2) - 0.5, halton(jn + 1, 3) - 0.5);
      keepP.copy(camera.projectionMatrix);
      const e = camera.projectionMatrix.elements;
      e[8] -= (2 * jit.x) / W;
      e[9] -= (2 * jit.y) / H;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    placeShadow();
    U.gStageK.value.z = blind.k > 0.5 ? 1 : 0;
    const th = Math.tan((camera.fov * Math.PI) / 360);
    cam.proj.value.set(th * camera.aspect, th, (H * 0.5) / th, 0);
    cam.nf.value.set(camera.near, camera.far);
    cam.invV.value.copy(camera.matrixWorld);
    cam.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    U.gSSR.value.set(
      smoothLerp(
        150 * Math.min(1, Math.max(0.36, camera.position.y / 170)),
        16,
        t,
      ) /* how far a mirrored ray looks: a camera close to the board sees near things, and short steps find their edges */,
      smoothLerp(9, 0.9, t),
      tier.ssr ? look.ssr : 0,
      frame % 8,
    );
    U.gAOAmt.value = tier.ao && first <= 0 ? 1 : 0;
    U.gPrevColor.value = RT.half.texture;
    U.gPrevDepth.value = RT.linPrev.texture;
    U.gAO.value = RT.ao0.texture;

    mark('scene');
    // 1. the solid world
    U.gEncode.value = 1;
    renderer.setRenderTarget(RT.scene);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    U.gPrevVP.value.copy(VP);
    mark('blocker');
    if (!photo) blockerPass();
    mark('depth+ao');
    // 2. depth, occlusion (used by the next frame)
    P.lin.uniforms.tDepth.value = RT.scene.depthTexture;
    run(P.lin, RT.lin);
    if (tier.ao) {
      P.ao.uniforms.tLin.value = RT.lin.texture;
      P.ao.uniforms.uRadius.value = mode.aoRadius;
      P.ao.uniforms.uPower.value = 1.5 * look.aoStrength;
      run(P.ao, RT.ao1);
      P.aoBlur.uniforms.tLin.value = RT.lin.texture;
      P.aoBlur.uniforms.tAO.value = RT.ao1.texture;
      P.aoBlur.uniforms.uDir.value.set(1, 0);
      run(P.aoBlur, RT.aoT);
      P.aoBlur.uniforms.tAO.value = RT.aoT.texture;
      P.aoBlur.uniforms.uDir.value.set(0, 1);
      run(P.aoBlur, RT.ao0);
    }
    // 3. light in the air
    mark('volume');
    const volOn = tier.vol > 0 && look.volume > 0 && key.shadow.map;
    if (volOn) {
      const u = P.vol.uniforms;
      u.tLin.value = RT.lin.texture;
      u.tShadow.value = key.shadow.map.depthTexture;
      u.uShadowM.value.copy(key.shadow.matrix);
      const far = (u.uMax.value = smoothLerp(1100, 70, t)),
        thick = look.volDensity * smoothLerp(1, 2.4, t);
      // on the way in and out one already (or still) sees far, and the mist is that of the room: never more of it along one look than there is in the room itself (or it stood over the table as a bright blue wall)
      u.uDens.value.set(
        Math.min(thick, Math.max(0.75, thick * 70) / far),
        (look.volFalloff / smoothLerp(1, 9, t)) * smoothLerp(5, 1, t),
        look.volume,
        0,
      );
      u.uNoiseAmt.value = look.volNoise * t;
      for (let i = 0; i < MAXL; i++) {
        u.uLP.value[i].copy(halo.pos[i]);
        if (i < halo.n) u.uLC.value[i].copy(halo.col[i]);
        else u.uLC.value[i].set(0, 0, 0);
      }
      run(P.vol, RT.vol1);
      P.volBlur.uniforms.tLin.value = RT.lin.texture;
      P.volBlur.uniforms.tVol.value = RT.vol1.texture;
      P.volBlur.uniforms.uDir.value.set(1, 0);
      run(P.volBlur, RT.vol0);
      P.volBlur.uniforms.tVol.value = RT.vol0.texture;
      P.volBlur.uniforms.uDir.value.set(0, 1);
      run(P.volBlur, RT.vol1);
    }
    mark('compose');
    {
      const u = P.compose.uniforms;
      u.tScene.value = RT.scene.texture;
      u.tDepth.value = RT.scene.depthTexture;
      u.tLin.value = RT.lin.texture;
      u.tVol.value = RT.vol1.texture;
      u.uVolOn.value = volOn ? 1 : 0;
      if (blind.k !== blind.to) blind.k += Math.max(-rdt * blind.v, Math.min(rdt * blind.v, blind.to - blind.k));
      blind.breath += rdt * 1.5;
      u.uCloth.value.set(blind.k, 0.5 + 0.5 * Math.sin(blind.breath), 1 / look.exposure, 0.22);
      u.uHero.value.copy(blind.self);
      u.uHand.value.copy(blind.hand);
      if (blind.k > 0)
        for (let i = 0; i < 16; i++) {
          u.uPulse.value[i].copy(pulses[i].p);
          u.uPulseC.value[i].copy(pulses[i].c);
          u.uPulseY.value[i].copy(pulses[i].y);
        }
      run(P.compose, RT.hdr);
    }
    // 4. effects
    mark('fx');
    U.gEncode.value = 0;
    if (fxScene.children.length) {
      view.fxDepth.value = RT.scene.depthTexture;
      view.fxColor.value = RT.scene.texture;
      renderer.setRenderTarget(RT.hdr);
      renderer.render(fxScene, camera);
    }
    // 5. small copies: reflections of the next frame, bloom
    mark('bloom');
    P.down0.uniforms.tSrc.value = RT.hdr.texture;
    run(P.down0, RT.half);
    let src = RT.half;
    for (let i = 0; i < tier.bloom; i++) {
      P.down.uniforms.tSrc.value = src.texture;
      P.down.uniforms.uTx.value.set(1 / src.width, 1 / src.height);
      run(P.down, RT.bd[i]);
      src = RT.bd[i];
    }
    for (let i = tier.bloom - 2; i >= 0; i--) {
      P.up.uniforms.tSrc.value = src.texture;
      P.up.uniforms.tBase.value = RT.bd[i].texture;
      P.up.uniforms.uTx.value.set(1 / src.width, 1 / src.height);
      run(P.up, RT.bu[i]);
      src = RT.bu[i];
    }
    mark('dof');
    // 6. depth of field: strong on the board (a table, seen through a lens), nearly none in a fight
    const lens = photo?.dof,
      focusD = lens ? lens.d : tmpV.copy(mode.focus).applyMatrix4(camera.matrixWorldInverse).z * -1;
    const dofAmt = lens ? 1 : look.dof * Math.max(0, 1 - t * 1.05);
    const maxR = (lens ? lens.r : 0.0105) * H * dofAmt;
    if (dofAmt > 0.02) {
      const F = P.final.uniforms.uFocus.value.set(
        focusD,
        lens ? lens.near : smoothLerp(125, 14, t),
        lens ? lens.far : smoothLerp(330, 30, t),
        maxR,
      );
      P.dofPre.uniforms.tSrc.value = RT.half.texture;
      P.dofPre.uniforms.tLin.value = RT.lin.texture;
      P.dofPre.uniforms.uFocus.value.copy(F);
      run(P.dofPre, RT.dof0);
      P.dof.uniforms.tSrc.value = RT.dof0.texture;
      P.dof.uniforms.uMaxR.value = maxR * 0.5;
      run(P.dof, RT.dof1);
    }
    // 7. final picture
    mark('final');
    {
      const u = P.final.uniforms;
      u.tHdr.value = RT.hdr.texture;
      u.tBloom.value = src.texture;
      u.tDof.value = RT.dof1.texture;
      u.tDepth.value = RT.scene.depthTexture;
      u.uDofOn.value = dofAmt > 0.02 ? 1 : 0;
      u.uBloom.value = look.bloom;
      u.uExposure.value = look.exposure;
      u.uGrade.value.set(look.contrast, look.saturation, look.pivot, look.grain);
      u.uVig.value.set(look.vignette, look.ca, 0, 0);
      u.uFade.value.set(look.fadeCol.r, look.fadeCol.g, look.fadeCol.b, look.fade);
      u.uFlash.value.set(look.flashCol.r, look.flashCol.g, look.flashCol.b, look.flash);
      u.uHurt.value = look.hurt;
      u.uBlue.value = view.danger === 'blue' ? 1 : 0;
      u.uDesat.value = look.desat;
      u.uBack.value.copy(look.back);
      u.uAspect.value = camera.aspect;
      u.uBlur.value.set(look.blurCenter.x, look.blurCenter.y, look.blur, 0);
      for (let i = 0; i < 4; i++) {
        const w = waves[i],
          a = (U.gTime.value - w.t) / w.dur,
          o = u.uWave.value[i];
        if (a >= 1 || a < 0) {
          o.set(0, 0, 0, 0);
          continue;
        }
        tmpV.set(w.x, w.y, w.z).project(camera);
        tmpV2.set(w.x, w.y, w.z).applyMatrix4(camera.matrixWorldInverse);
        o.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5, ((1 - (1 - a) * (1 - a)) * w.r) / (-tmpV2.z * th * 2), w.s * (1 - a));
      }
      const direct = W === CW && !tier.fxaa && !photo && !gather;
      run(P.final, direct ? null : RT.ldr);
      if (gather) {
        const g = P.gather.uniforms,
          q = P.present.uniforms;
        g.tSrc.value = RT.ldr.texture;
        g.tHist.value = RT.all1.texture;
        g.tDepth.value = RT.scene.depthTexture;
        g.tPrev.value = RT.linPrev.texture;
        g.uSrc.value.set(W, H, 1 / W, 1 / H);
        g.uOut.value.set(CW, CH, 1 / CW, 1 / CH);
        g.uJit.value.set(jit.x, jit.y, first > 0 ? 1 : 0);
        g.tScene.value = RT.scene.texture;
        g.uWay.value = view.ways && !tier.msaa ? 1 : 0; // (with several samples a pixel the ways in its alpha would be mixed)

        g.uToPrev.value.copy(VP).invert().premultiply(lastVP);
        run(P.gather, RT.all0);
        lastVP.copy(VP);
        // THE BLOW SMEARS: only when somebody is fast, only where he is (shaders.js SMEAR, actors/motion.js)
        const B = view.fast > 18 && RT.fast && view.ways && view.smear > 0 && first <= 0 ? view.box : null;
        let x0 = 0,
          y0 = 0,
          x1 = 0,
          y1 = 0;
        if (B) {
          const m = 0.012 * CH;
          x0 = Math.max(0, Math.floor(B[0] * CW - m));
          y0 = Math.max(0, Math.floor(B[1] * CH - m));
          x1 = Math.min(CW, Math.ceil(B[2] * CW + m));
          y1 = Math.min(CH, Math.ceil(B[3] * CH + m));
        }
        const some = x1 > x0 && y1 > y0;
        if (some) {
          const f = P.fast.uniforms,
            t = RT.fast;
          f.tSrc.value = RT.all0.texture;
          f.uSrc.value.set(CW, CH, 1 / CW, 1 / CH);
          t.scissorTest = true;
          t.scissor.set(Math.floor(x0 / 20) - 1, Math.floor(y0 / 20) - 1, Math.ceil((x1 - x0) / 20) + 3, Math.ceil((y1 - y0) / 20) + 3);
          run(P.fast, t);
        }
        q.tSrc.value = RT.all0.texture;
        q.uSrc.value.set(CW, CH, 1 / CW, 1 / CH);
        q.uSharp.value = 0.55;
        q.uGrain.value = 0.012;
        run(P.present, null);
        if (some) {
          const f = P.smear.uniforms;
          f.tSrc.value = RT.all0.texture;
          f.uSrc.value.copy(q.uSrc.value);
          f.tFast.value = RT.fast.texture;
          f.tLin.value = RT.lin.texture;
          f.uSmear.value = view.smear * 0.5;
          renderer.setScissor(x0, y0, x1 - x0, y1 - y0);
          renderer.setScissorTest(true);
          run(P.smear, null);
          renderer.setScissorTest(false);
        }
        const r = RT.all0;
        RT.all0 = RT.all1;
        RT.all1 = r;
      } else if (!direct) {
        P.present.uniforms.tSrc.value = RT.ldr.texture;
        P.present.uniforms.uSrc.value.set(W, H, 1 / W, 1 / H);
        P.present.uniforms.uSharp.value = W < CW && !photo ? 0.5 : 0.2;
        P.present.uniforms.uGrain.value = 0;
        run(P.present, photo ? photo.target : null);
      }
      if (gather) {
        camera.projectionMatrix.copy(keepP);
        camera.projectionMatrixInverse.copy(keepP).invert();
      }
    }
    // what was drawn now is "the last frame" of the next one
    const s = RT.lin;
    RT.lin = RT.linPrev;
    RT.linPrev = s;
    if (first > 0) first--;
  }

  // ---- photographs: the same moment seen by another camera, into targets of its own. The running picture and its memory (occlusion, reflections) stay as they are.
  // Two calls in two frames: the first one lays the shadows in the corners, the second one is the picture. pose: {x,y,z,tx,ty,tz,fov,roll,d,near,far,r}
  const SW = 800,
    SH = 600,
    SS = () => (tier.msaa ? 1 : 2); // it has no moments to gather: it is drawn twice as large and made smaller. (Never with other samples than the running picture: every program would have to be built again, 1 s)
  let RS = null,
    firstS = 2;
  const camS = new THREE.PerspectiveCamera(),
    prevVPs = new THREE.Matrix4(),
    keepVP = new THREE.Matrix4();
  function freeStill() {
    if (!RS) return;
    for (const k in RS) {
      const x = RS[k];
      for (const q of Array.isArray(x) ? x : [x]) {
        q.depthTexture?.dispose();
        q.dispose();
      }
    }
    RS = null;
  }
  function still(pose, last = true) {
    const old = { ...RT },
      sz = [W, H, CW, CH, first],
      L = [look.flash, look.hurt, look.blur, look.fade, look.vignette, look.grain],
      stage = U.gStageK?.value.x,
      au = renderer.shadowMap.autoUpdate,
      res = U.gRes.value.clone(),
      wv = waves.map((w) => w.t);
    camS.position.copy(camera.position);
    camS.quaternion.copy(camera.quaternion);
    camS.fov = camera.fov;
    camS.aspect = camera.aspect;
    camS.near = camera.near;
    keepVP.copy(U.gPrevVP.value);
    const hid = [];
    try {
      RS_busy = true;
      for (const k in RT) delete RT[k];
      CW = SW;
      CH = SH;
      W = SW * SS();
      H = SH * SS();
      if (!RS) {
        allocate();
        RT.out = rt(SW, SH, { type: THREE.UnsignedByteType });
        firstS = 2;
      } else {
        Object.assign(RT, RS);
        U.gRes.value.set(W, H, 1 / W, 1 / H);
      }
      first = firstS;
      if (pose) {
        camera.position.set(pose.x, pose.y, pose.z);
        camera.up.set(0, 1, 0);
        camera.lookAt(pose.tx, pose.ty, pose.tz);
        if (pose.roll) camera.rotateZ(pose.roll);
        camera.fov = pose.fov;
      }
      camera.aspect = SW / SH;
      look.flash = look.hurt = look.blur = look.fade = 0;
      look.vignette = Math.max(look.vignette, 0.42);
      if (stage !== undefined) U.gStageK.value.x = Math.min(stage, 0.5);
      for (const w of waves) w.t = -99;
      renderer.shadowMap.autoUpdate = false;
      for (const o of fxScene.children)
        if (
          o.visible &&
          (o.userData.aim || (pose?.d && o.renderOrder === 4 && Math.hypot(o.position.x - pose.x, o.position.z - pose.z) < pose.d * 0.9))
        ) {
          o.visible = false;
          hid.push(o);
        } // (4: a helper's glass horse between the lens and the two)
      if (firstS < 2) U.gPrevVP.value.copy(prevVPs);
      draw(0, { target: RT.out, dof: pose?.r ? { d: pose.d, near: pose.near, far: pose.far, r: pose.r } : null });
      prevVPs.copy(U.gPrevVP.value);
      firstS = first;
      RS = { ...RT };
    } finally {
      RS_busy = false;
      for (const k in RT) delete RT[k];
      Object.assign(RT, old);
      [W, H, CW, CH, first] = sz;
      [look.flash, look.hurt, look.blur, look.fade, look.vignette, look.grain] = L;
      if (stage !== undefined) U.gStageK.value.x = stage;
      renderer.shadowMap.autoUpdate = au;
      U.gRes.value.copy(res);
      waves.forEach((w, i) => {
        w.t = wv[i];
      });
      camera.position.copy(camS.position);
      camera.quaternion.copy(camS.quaternion);
      camera.fov = camS.fov;
      camera.aspect = camS.aspect;
      camera.near = camS.near;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      U.gPrevVP.value.copy(keepVP);
      for (const o of hid) o.visible = true;
    }
    if (last !== true) return null;
    const buf = new Uint8Array(SW * SH * 4);
    return renderer.readRenderTargetPixelsAsync(RS.out, 0, 0, SW, SH, buf).then(() => {
      const im = new ImageData(SW, SH),
        row = SW * 4;
      for (let y = 0; y < SH; y++) im.data.set(buf.subarray((SH - 1 - y) * row, (SH - y) * row), y * row);
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
      return im;
    });
  }
  view.still = still;
  view.freeStill = freeStill;

  view.fxDepth = { value: null }; // uniform for effect shaders: the scene's depth texture
  view.fxColor = { value: null }; // and its colours, as they are stored: c / ( 1 + max c ). For marks that tint what lies there
  view.camUniforms = cam;
  setQuality(G?.settings?.get?.('quality') ?? 'auto');
  const q = new URLSearchParams(location.search).get('q');
  if (q) setQuality(q);
  G?.settings?.on?.('quality', setQuality);
  {
    const b = +(new URLSearchParams(location.search).get('blur') ?? 1);
    G?.settings?.on?.(
      'shake',
      (v) => {
        view.smear = 0.5 * b * (v ?? 1);
      },
      true,
    );
  } // who gets sick of shaking gets sick of this, too
  G?.settings?.on?.(
    'danger',
    (v) => {
      view.danger = G.query?.get?.('danger') || v || 'red';
    },
    true,
  ); // 'red' or 'blue' (for red-green blindness): the final pass turns everything that is his
  window.addEventListener('resize', () => resize());
  return view;
}

function makeNoise3D(n = 32) {
  // smooth value noise that repeats, three octaves
  const rnd = (s) => {
    let x = s | 0;
    return () => ((x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0) >>> 0) / 4294967296;
  };
  const out = new Uint8Array(n * n * n),
    acc = new Float32Array(n * n * n);
  let amp = 1,
    tot = 0;
  const r = rnd(1234);
  for (const f of [4, 8, 16]) {
    const g = new Float32Array(f * f * f);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (x, y, z) => g[(((x % f) + f) % f) + (((y % f) + f) % f) * f + (((z % f) + f) % f) * f * f];
    const s = (t) => t * t * (3 - 2 * t);
    for (let z = 0, i = 0; z < n; z++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++, i++) {
          const X = (x / n) * f,
            Y = (y / n) * f,
            Z = (z / n) * f,
            a = X | 0,
            b = Y | 0,
            c = Z | 0,
            u = s(X - a),
            v = s(Y - b),
            w = s(Z - c);
          const L = (p, q, t) => p + (q - p) * t;
          acc[i] +=
            amp *
            L(
              L(L(at(a, b, c), at(a + 1, b, c), u), L(at(a, b + 1, c), at(a + 1, b + 1, c), u), v),
              L(L(at(a, b, c + 1), at(a + 1, b, c + 1), u), L(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), u), v),
              w,
            );
        }
    tot += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (acc[i] / tot) * 255));
  const t = new THREE.Data3DTexture(out, n, n, n);
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
