// PASSED PAWN - sound: effects, adaptive music, voices, the arbiter who calls the moves. Owner: session 5.
import { G, on, emit, clamp, damp } from './g.js';

const BASE = 'assets/audio/';
let ctx = null, M = null, sfxBin = null, voiceBin = null, ready = false;
const buf = new Map(), vbuf = new Map(), mbuf = new Map(), pending = new Set();
let master, limiter, musicBus, musicLP, musicHP, musicDuck, sfxBus, sfxLP, voiceBus, uiBus, room, hall, roomIn, hallIn, ambBus, muffle;
const vol = { master: .9, music: .62, sfx: 1, voice: 1 };
try { Object.assign(vol, JSON.parse(localStorage.getItem('pp-vol') || '{}')); } catch (e) { }
const L = { x: 0, z: 0, yaw: 0, r: 11 };
let blind = false;

// other names people use -> ours
const ALIAS = {
  move: 'piece-place', land: 'piece-place', capture: 'clash', swing: 'swing-light', swing1: 'swing-light', swing2: 'swing-light', swing3: 'swing-heavy', 'swing_heavy': 'swing-heavy',
  crit: 'hit-heavy', heavy: 'hit-heavy', hithard: 'hit-heavy', die: 'shatter', death: 'shatter', kill: 'shatter', ui_move: 'ui-hover', ui_ok: 'ui-ok', ui_back: 'ui-back', hover: 'ui-hover',
  click: 'ui-click', ok: 'ui-ok', back: 'ui-back', select: 'ui-click', open: 'gate-open', close: 'gate-close', dive: 'zoom-in', rise: 'zoom-out', charge_up: 'snipe-charge', shoot: 'shot', arrow: 'volley',
  arrows: 'volley', guard: 'block', shield: 'block', roll: 'dash', dodge: 'dash', stomp: 'giant-step', quake: 'slam', ground: 'slam', boom: 'explode', explosion: 'explode', ping: 'sense-ping', sense: 'sense-ping',
  power: 'reward', pickup: 'reward', gold: 'reward', slide: 'piece-slide', giant: 'giant-slide', clock: 'clock-press', horse: 'gallop', jump: 'leap', leap_land: 'leap-land', footstep: 'step', spark: 'zap', laser: 'beam-fire', whoosh: 'swing-heavy', whirl: 'blade-whirl', lunge: 'swing-heavy', impact: 'hit-heavy', break: 'shatter', crack: 'shatter',
};
const resolve = n => { if (!M) return null; if (M.sfx[n]) return n; n = String(n); const d = n.replace(/_/g, '-'); if (M.sfx[d]) return d; if (ALIAS[n] && M.sfx[ALIAS[n]]) return ALIAS[n]; if (ALIAS[d] && M.sfx[ALIAS[d]]) return ALIAS[d]; return null; };

// how one effect may repeat: [least seconds between two, most at once]
const LIMIT = { step: [.09, 2], hit: [.028, 5], 'hit-heavy': [.05, 3], shot: [.04, 4], zap: [.05, 3], telegraph: [.12, 2], warn: [.15, 2], 'ui-hover': [.035, 2], 'piece-place': [.05, 3], 'giant-slide': [.4, 2], shatter: [.06, 3], blades: [.3, 2], 'blade-whirl': [.08, 3], buzz: [1.2, 1], heartbeat: [.3, 2], 'sense-ping': [.12, 3], slam: [.07, 3], explode: [.07, 3] };
const last = new Map(), live = new Map(), lastVar = new Map();
const DRY = new Set(['ui-hover', 'ui-click', 'ui-back', 'ui-ok', 'buzz', 'buzz-short', 'heartbeat', 'blindfold-on', 'tick', 'clock-press']);
const HALL = new Set(['horn', 'applause', 'gasp', 'bell', 'bell-low', 'gong', 'slam', 'king-slam', 'giant-step', 'explode', 'snipe-shot', 'beam-fire', 'crown-fall', 'promote', 'giant-slide', 'gate-close', 'leap-land', 'parry']);

function gain(v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
function filt(type, f, to, q = .7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
function impulse(sec, damping, pre = .012) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; const p = Math.floor(pre * ctx.sampleRate);
    for (let i = p; i < n; i++) { const t = (i - p) / (n - p), k = Math.min(.95, damping + t * .5); lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = lp * Math.pow(1 - t, 2.6) * 2.2; }
    for (let e = 0; e < 9; e++) { const i = p + Math.floor(Math.random() * .055 * ctx.sampleRate); d[i] += (Math.random() < .5 ? -1 : 1) * (.55 - e * .045); } }
  return b;
}
function graph() {
  limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -9; limiter.knee.value = 9; limiter.ratio.value = 9; limiter.attack.value = .003; limiter.release.value = .16; limiter.connect(ctx.destination);
  master = gain(vol.master, limiter);
  muffle = filt('lowpass', 21000, master);                 // everything but voice and ui goes through here (blindfold, slow motion, near death)
  musicDuck = gain(1, muffle); musicHP = filt('highpass', 20, musicDuck); musicLP = filt('lowpass', 21000, musicHP); musicBus = gain(vol.music, musicLP);
  sfxLP = filt('lowpass', 21000, muffle); sfxBus = gain(vol.sfx, sfxLP); ambBus = gain(0, muffle);
  voiceBus = gain(vol.voice * 1.15, master); uiBus = gain(vol.sfx, master);
  room = ctx.createConvolver(); room.buffer = impulse(.9, .25); room.connect(gain(.42, muffle)); roomIn = gain(1, room);
  hall = ctx.createConvolver(); hall.buffer = impulse(3.4, .42, .03); hall.connect(gain(.5, muffle)); hallIn = gain(1, hall);
}
const slice = (bin, o) => bin.slice(o[0], o[0] + o[1]);
async function getBuf(name, i) {
  const k = name + '|' + i; if (buf.has(k)) return buf.get(k); if (!sfxBin || pending.has(k)) return null;
  pending.add(k); try { const b = await ctx.decodeAudioData(slice(sfxBin, M.sfx[name].v[i])); buf.set(k, b); return b; } catch (e) { return null; } finally { pending.delete(k); }
}
async function getVoice(name) {
  if (vbuf.has(name)) return vbuf.get(name); if (!voiceBin || !M.voice[name]) return null;
  try { const b = await ctx.decodeAudioData(slice(voiceBin, M.voice[name].o)); vbuf.set(name, b); return b; } catch (e) { return null; }
}

const audio = {
  ready: false, get ctx() { return ctx; }, vol, manifest: () => M, stats: { played: 0, said: 0, unknown: {} },

  async load() {                                           // everything small, before the first key; needs no permission to sound
    if (M || audio._loading) return audio._loading;
    return audio._loading = (async () => {
      try {
        M = await (await fetch(BASE + 'manifest.json')).json();
        sfxBin = await (await fetch(BASE + 'sfx.bin')).arrayBuffer();
        fetch(BASE + 'voice.bin').then(r => r.arrayBuffer()).then(b => { voiceBin = b; }).catch(() => { });
        if (ctx) warm();
      } catch (e) { console.debug('audio: not loaded', e); }
    })();
  },
  init() {                                                 // call after the first key or click; may be called again and again
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => { }); return audio; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return audio;
    try { ctx = new C({ latencyHint: 'interactive' }); graph(); ctx.resume?.().catch(() => { }); } catch (e) { ctx = null; console.debug('audio: no context', e); return audio; }
    audio.load().then(() => warm());
    return audio;
  },
  unlock() { return audio.init(); },

  // ---------- effects
  play(name, o = {}) {
    if (!ctx || !M || ctx.state !== 'running') return null;
    const n = resolve(name); if (!n) { if (!audio.stats.unknown[name]) { audio.stats.unknown[name] = 1; console.debug('audio: no sound called', name); } return null; }
    const now = ctx.currentTime, lim = LIMIT[n] || [.03, 4]; if (!o.delay && now - (last.get(n) ?? -9) < lim[0]) return null; if ((live.get(n) || 0) >= lim[1]) return null;
    last.set(n, now); const def = M.sfx[n]; let i = Math.floor(Math.random() * def.v.length); if (def.v.length > 1 && i === lastVar.get(n)) i = (i + 1) % def.v.length; lastVar.set(n, i);
    const b = buf.get(n + '|' + i); if (!b) { getBuf(n, i).then(b => { if (b && ctx.currentTime - now < .12) fire(n, b, def, o); }); return null; }
    return fire(n, b, def, o);
  },
  listener(x, z, yaw = 0, r = 11) { L.x = x; L.z = z; L.yaw = yaw; L.r = r; },
  // a tone made here and now: for counting down, combos, and anything that has to be in tune with the music
  tone(f = 440, d = .2, o = {}) { if (!ctx) return; const g = gain(0, uiBus), v = (o.gain ?? .2), t = ctx.currentTime + (o.delay || 0), a = ctx.createOscillator(); a.type = o.type || 'triangle'; a.frequency.setValueAtTime(f, t); if (o.to) a.frequency.exponentialRampToValueAtTime(o.to, t + d); a.connect(g); g.connect(gain(.3, hallIn)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); a.start(t); a.stop(t + d + .02); },
  combo(n) { const sc = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19]; audio.tone(293.7 * 2 ** (sc[Math.min(n, sc.length - 1)] / 12), .28, { gain: .085, type: 'triangle' }); },

  // ---------- music.  music(name) or music('fight', 0..1)
  music(name, intensity) {
    if (intensity !== undefined) audio.intensity(intensity);
    if (name === 'board' || name === 'board1') name = 'title'; if (name && !M?.music?.[name] && /^board/.test(name)) name = 'title'; if (/^fight/.test(name || '')) { fightN = (fightN + 1) % 3; name = ['fight1', 'fight2', 'fight3'][fightN]; if (M && !M.music[name]) name = 'fight1'; } if (name === 'boss' || name === 'boss1' || name === 'boss3') name = 'king'; if (name === 'boss2') name = 'queen'; if (name === 'win') name = 'victory'; if (name === 'lose' || name === 'over') name = 'death';
    want = name || null; if (ctx && M) startMusic(want);
  },
  intensity(v) { target.int = clamp(v); },
  duck(depth = .4, sec = .4) { if (!ctx) return; const g = musicDuck.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, .03); g.setTargetAtTime(1, t + sec, .35); },
  muffle(on, k = .08) { target.muf = on ? (typeof on === 'number' ? on : 600) : 21000; if (ctx) muffle.frequency.setTargetAtTime(blind ? Math.min(target.muf, 9000) : target.muf, ctx.currentTime, k); },
  blind(onoff) { blind = !!onoff; if (!ctx) return; const t = ctx.currentTime; muffle.frequency.setTargetAtTime(blind ? 9000 : 21000, t, .5); musicBus.gain.setTargetAtTime(vol.music * (blind ? .35 : 1), t, .8); },
  ambience(name, v = 1) { amb.want = name; amb.v = v; if (ctx && M) startAmb(); },
  get nodes() { return { out: limiter, music: musicBus, sfx: sfxBus, voice: voiceBus, ui: uiBus, amb: ambBus }; },
  volume(k, v) { if (typeof k === 'object') { for (const q in k) audio.volume(q, k[q]); return; } vol[k] = clamp(v); try { localStorage.setItem('pp-vol', JSON.stringify(vol)); } catch (e) { } if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(vol.master, t, .03); musicBus.gain.setTargetAtTime(vol.music * (blind ? .35 : 1), t, .03); sfxBus.gain.setTargetAtTime(vol.sfx, t, .03); uiBus.gain.setTargetAtTime(vol.sfx, t, .03); voiceBus.gain.setTargetAtTime(vol.voice * 1.15, t, .03); },

  // ---------- voices.  say('knight') picks a line nobody has heard for a while; say('king-8') says exactly that one
  say(cat, o = {}) {
    if (!M) return null; if (cat === 'become' && M.voice['arb-be-' + G.contact?.enemy]?.t) cat = 'arb-be-' + G.contact.enemy;
    if (cat === 'death') { const c = G.contact, t = 'arb-by-' + (c?.king ? (G.run?.level === 2 || G.run?.level === 3 && (G.boss?.cur?.hud?.phase || 3) < 3 ? 'q' : 'k') : c?.enemy); if (M.voice[t]?.t && chance(.85)) cat = t; }
    if (cat.startsWith('arb-be-')) RUN.forms++; else if (cat === 'perfect') RUN.clean++; else if (cat === 'round2' || cat === 'round3') { const l = style(); if (l) setTimeout(() => { if (G.state === 'board') audio.say(l, { force: true }); }, 7600); }
    const lead = 'arb-' + cat; if (/^round\d$/.test(cat) && !used.get(lead) && M.voice[lead]) { used.set(lead, 1); cat = lead; }   // the first time it is always the full introduction
    const id = pickLine(cat); if (!id) { console.debug('audio: no line', cat); return null; }
    const v = M.voice[id], pr = o.force ? 3 : PRIO[catOf(id)] ?? 1, now = performance.now() / 1000;
    if (speaking && now < speaking.end && speaking.pr >= pr && !o.force) return null;
    if (!o.force && pr < 2 && now - lastSaid < 3.2) return null;
    lastSaid = now; if (speaking?.src && now < speaking.end) { try { speaking.g.gain.setTargetAtTime(0, ctx.currentTime, .04); speaking.src.stop(ctx.currentTime + .2); } catch (e) { } }
    const who = whoOf(id), fx = FX[who] || FX.piece, dur = v.d / fx.rate, line = { id, who, name: NAME[who] || who, text: clean(v.t), dur, pr }; const s = speaking = { end: now + dur, pr, id, src: null, g: null };
    if (ctx && ctx.state === 'running') getVoice(id).then(b => { if (b && speaking === s) utter(b, fx, o, s); });
    audio.stats.said++; emit('subtitle', line); try { window.dispatchEvent(new CustomEvent('subtitle', { detail: line })); } catch (e) { }
    return line;
  },
  voice(name, o) { return audio.say(name, o); },
  speaking() { return !!speaking && performance.now() / 1000 < speaking.end; },
  // the arbiter calls a move out loud, like at a blindfold simul. {side,piece,to,takes,check,mate,castle,promote}
  callMove(m) {
    if (!ctx || !M || !voiceBin) return 0; const P = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, q = [];
    if (m.castle) q.push(m.side === 'w' ? 'white' : 'black', 'castles'); else { q.push(P[m.piece] || 'pawn'); if (m.takes) q.push('takes'); q.push(m.to); if (m.promote) q.push('queen'); }
    if (m.mate) q.push('checkmate'); else if (m.check) q.push('check');
    const ids = q.map(w => 'c-' + w).filter(k => M.voice[k]); if (callQ.length > 2) callQ.shift(); callQ.push({ ids, m }); pumpCalls(); return ids.length;
  },

  update(dt) {
    direct(dt); if (!ctx || !M) return; const t = ctx.currentTime; target.cur = damp(target.cur, target.int, 1.4, dt);
    if (Math.abs(target.cur - target.set) > .004) { target.set = target.cur; const v = target.cur; musicLP.frequency.setTargetAtTime(700 * Math.pow(30, clamp(v * 1.15)), t, .1); music.now?.g && (music.now.level = .62 + .38 * v, music.now.g.gain.setTargetAtTime(music.now.level * music.now.on, t, .1)); }
    if (G.camera && !audio.manualListener) { const c = G.camera, e = c.matrixWorld.elements; L.yaw = Math.atan2(-e[8], e[10]) ; L.cy = c.position.y; if (!audio._lf || t - audio._lf > .25) { audio._lf = -1; L.x = c.position.x - e[8] * Math.max(4, c.position.y * 1.1); L.z = c.position.z - e[10] * Math.max(4, c.position.y * 1.1); } }
  },
  focus(x, z) { L.x = x; L.z = z; audio._lf = ctx ? ctx.currentTime : 0; },    // whoever moves the camera may say what it looks at
};

async function warm() {                                    // decode the ones that must never come late first, then the rest, a few at a time
  if (audio.ready || !ctx || !M || !sfxBin) return; audio.ready = true;
  const first = ['ui-click', 'ui-hover', 'ui-ok', 'zoom-in', 'piece-place', 'hit', 'swing-light', 'dash', 'hurt', 'clash', 'telegraph', 'step']; const all = [...first, ...Object.keys(M.sfx).filter(k => !first.includes(k))];
  startMusic(want); startAmb();
  for (const n of all) await Promise.all((M.sfx[n]?.v || []).map((_, i) => getBuf(n, i)));
  for (const n of ['fight1', 'fight2', 'king', 'fight3', 'queen', 'board2', 'board3']) { if (!M.music[n]) continue; await new Promise(r => setTimeout(r, 1500)); await loadMusic(n); }
}
function fire(n, b, def, o) {
  const s = ctx.createBufferSource(); s.buffer = b; const t = ctx.currentTime + (o.delay || 0), dry = DRY.has(n), ui = dry && o.x === undefined;
  s.playbackRate.value = (o.rate || 1) * (dry ? 1 : 1 + (Math.random() - .5) * .07); let v = def.g * (o.gain ?? o.vol ?? 1), out = s, dist = 0;
  if (o.lp) { const f = filt('lowpass', o.lp); out.connect(f); out = f; }
  const g = ctx.createGain(); out.connect(g); let end = g;
  if (o.x !== undefined && !ui) {
    const dx = o.x - L.x, dz = (o.z ?? 0) - L.z, c = Math.cos(-L.yaw), si = Math.sin(-L.yaw), rx = dx * c - dz * si, rz = dx * si + dz * c; dist = Math.hypot(dx, dz);
    v *= 1 / (1 + Math.max(0, dist - 5) / (o.ref || 16));
    if (blind) { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.positionX.value = rx; p.positionY.value = 0; p.positionZ.value = rz + .001; if (rz > 3) { const f = filt('lowpass', 2400); g.connect(f); f.connect(p); } else g.connect(p); end = p; }
    else { const p = ctx.createStereoPanner(); p.pan.value = clamp(rx / 13, -.85, .85); g.connect(p); end = p; }
    if (dist > 16) { const f = filt('lowpass', Math.max(500, 14000 - (dist - 16) * 330)); end.connect(f); end = f; }
  }
  g.gain.value = v; end.connect(ui ? uiBus : sfxBus); if (!dry) { const w = gain(HALL.has(n) ? .34 : .16 + Math.min(.3, dist / 90)); end.connect(w); w.connect(HALL.has(n) ? hallIn : roomIn); }
  if (o.loop) s.loop = true; live.set(n, (live.get(n) || 0) + 1); s.onended = () => live.set(n, Math.max(0, live.get(n) - 1)); s.start(t); audio.stats.played++;
  if (n === 'hit-heavy' || n === 'slam' || n === 'king-slam' || n === 'explode' || n === 'zoom-in') audio.duck(.45, .22);
  return { stop(f = .1) { try { g.gain.setTargetAtTime(0, ctx.currentTime, f / 3); s.stop(ctx.currentTime + f + .1); } catch (e) { } }, gain: g, src: s };
}

// ---------- music
let want = null, fightN = Math.floor(Math.random() * 3); const music = { now: null }, target = { int: .7, cur: .7, set: -1, muf: 21000 };
async function loadMusic(n) { if (mbuf.has(n)) return mbuf.get(n); const p = fetch(BASE + 'mus-' + n + '.mp3').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(() => null); mbuf.set(n, p); const b = await p; if (!b) mbuf.delete(n); return b; }
async function startMusic(n) {
  if (music.now?.name === n || (n && music.loading === n)) return; music.loading = n; const old = music.now;
  const b = n ? await loadMusic(n) : null; if (music.loading !== n || want !== n) return; music.loading = null; if (music.now?.name === n && n) return;
  const t = ctx.currentTime, fast = n && n !== 'title', out = fast ? .25 : .9; if (old) { old.on = 0; old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, out); const s = old.s; setTimeout(() => { try { s.stop(); } catch (e) { } }, out * 6000); } music.now = null;
  if (!b) return; const s = ctx.createBufferSource(), g = gain(0, musicBus), d = M.music[n] || {}; s.buffer = b; const one = !d.loop; if (d.loop) { s.loop = true; s.loopStart = d.loop[0]; s.loopEnd = d.loop[1]; }
  s.connect(g); s.start(t, d.loop ? d.loop[0] : 0); music.now = { name: n, s, g, on: 1, level: one ? 1 : .62 + .38 * target.cur }; g.gain.setTargetAtTime(music.now.level, t, fast ? .12 : .8); target.set = -1;
}
const amb = { want: 'amb-hall', v: .7, now: null };
async function startAmb() { const n = amb.want; ambBus.gain.setTargetAtTime(amb.v * vol.sfx * .55, ctx.currentTime, .8); if (amb.now?.name === n) return; const old = amb.now; amb.now = { name: n }; if (old?.g) { old.g.gain.setTargetAtTime(0, ctx.currentTime, .8); const s = old.s; setTimeout(() => { try { s.stop(); } catch (e) { } }, 4000); } if (!n || !M.sfx[n]) return; const b = await getBuf(n, 0); if (!b || amb.now.name !== n) return; const s = ctx.createBufferSource(), g = gain(0, ambBus); s.buffer = b; s.loop = true; s.loopStart = .1; s.loopEnd = b.duration - .1; s.connect(g); s.start(); g.gain.setTargetAtTime(M.sfx[n].g, ctx.currentTime, 1); Object.assign(amb.now, { s, g }); }

// ---------- voices
let speaking = null, lastSaid = -9; const used = new Map(), callQ = []; let calling = false;
const FX = { arbiter: { rate: 1, gain: 1, hall: .22, hp: 170, lp: 6800 }, king: { rate: .8, gain: 1.35, hall: .55, sub: .6, lp: 5200 }, queen: { rate: .97, gain: 1.1, hall: .42, echo: 1 }, rook: { rate: .84, gain: 1.15, hall: .3, sub: .35 }, knight: { rate: 1, gain: 1, hall: .2 }, bishop: { rate: .97, gain: 1.15, hall: .34, echo: 1 }, pawn: { rate: 1.03, gain: .95, hall: .16 }, ally: { rate: 1, gain: .95, hall: .4 }, piece: { rate: 1, gain: 1, hall: .2 } };
const NAME = { arbiter: 'The Arbiter', king: 'The King', queen: 'The Queen', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', pawn: 'Pawn', ally: 'Your army' };
const CAT = {
  round1: ['arb-round1', 'arb-round1b', 'arb-round1c', 'arb-round1d', 'arb-round1e'], round2: ['arb-round2', 'arb-round2b'], round3: ['arb-round3', 'arb-round3c'], fightAttack: ['arb-touch', 'arb-touch2', 'arb-touch3', 'arb-touch4', 'arb-touch5'], fightDefend: ['arb-def', 'arb-def2', 'arb-def3', 'arb-def4', 'arb-def5'], win: ['arb-win', 'arb-win2', 'arb-win3', 'arb-win4', 'arb-win5', 'arb-win6', 'arb-win7'],
  perfect: ['arb-perfect', 'arb-perfect2'], lowhp: ['arb-low', 'arb-low2', 'arb-low3'], death: ['arb-death', 'arb-death2', 'arb-death3'], become: ['arb-become', 'arb-become2'], promote: ['arb-promote'], check: ['arb-check'], mate: ['arb-mate'], buzz: ['arb-buzz', 'arb-buzz2'],
  hall: ['arb-yog', 'arb-chair', 'arb-phone', 'arb-kick', 'arb-jeans', 'arb-jadoube', 'arb-draw', 'arb-rep', 'arb-fifty', 'arb-clock', 'arb-spec', 'arb-machine', 'arb-tea'], blind: ['arb-blind', 'arb-blind2'], title: ['arb-title'], hold: ['arb-hold'], ep: ['arb-ep'], castle: ['arb-castle'], bossIntro1: ['arb-boss1'], bossIntro2: ['arb-boss2'], bossIntro3: ['arb-boss3'], bossIntro: ['arb-boss1'], zugzwang: ['arb-zug'], won: ['arb-won'], sacseen: ['arb-sac'], fileopen: ['arb-open'], almost: ['arb-almost'], demote: ['arb-demote'], queenrun: ['arb-queenrun'], kingfall: ['arb-kingfall'], queenfall: ['arb-queenfall'],
  pawn: 12, pawnDie: ['pawn-d1', 'pawn-d2', 'pawn-d3'], knight: 8, knightDie: ['knight-d1', 'knight-d2', 'knight-d3'], bishop: 8, bishopDie: ['bishop-d1', 'bishop-d2', 'bishop-d3'], rook: 7, rookDie: ['rook-d1', 'rook-d2', 'rook-d3'], rookSac: ['sac-1', 'sac-2', 'sac-3', 'sac-4'], rookSacDie: ['sac-d1', 'sac-d2'], queen: ['queen-1', 'queen-2', 'queen-3', 'queen-4', 'queen-8'], queenTaunt: ['queen-2', 'queen-3', 'queen-4', 'queen-5', 'queen-7', 'queen-8', 'queen-10', 'queen-11', 'queen-14'], queenDie: ['queen-d1', 'queen-d2'],
  king: ['king-1', 'king-2', 'king-3', 'king-6', 'king-7', 'king-11'], kingTaunt: ['king-2', 'king-3', 'king-6', 'king-7', 'king-11', 'king-13', 'king-15', 'king-16'], kingDie: ['king-d1', 'king-d2'], ally: ['ally-1', 'ally-2', 'ally-3', 'ally-4', 'ally-8'], allyWin: ['ally-6'], whiteKing: ['ally-5'],
};
for (const k in CAT) if (typeof CAT[k] === 'number') CAT[k] = Array.from({ length: CAT[k] }, (_, i) => k + '-' + (i + 1));
const PRIO = { arb: 2, queen: 2, king: 2, sac: 2, ally: 1, pawn: 1, knight: 1, bishop: 1, rook: 1 };
const catOf = id => id.split('-')[0], whoOf = id => ({ arb: 'arbiter', sac: 'rook' })[catOf(id)] || catOf(id), clean = t => (t || '').replace(/\[[^\]]*\]\s*/g, '');
// lines that are only true if you come in one of these bodies
const ONLY = { 'queen-1': 'p', 'queen-3': 'pnbr', 'queen-7': 'p', 'queen-8': 'pnbr', 'pawn-4': 'p', 'pawn-5': 'p', 'pawn-7': 'p', 'ally-6': 'p', 'ally-8': 'p', 'knight-6': 'pbrq', 'king-16': 'p', 'sac-2': 'p' };
function pickLine(cat) { if (M.voice[cat]?.t) return cat; const long = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }; const me = G.fight?.hero?.type, l = (CAT[cat] || CAT[long[cat]] || []).filter(i => M.voice[i] && !(me && ONLY[i] && !ONLY[i].includes(me))); if (!l.length) return null; const m = Math.min(...l.map(i => used.get(i) || 0)), f = l.filter(i => (used.get(i) || 0) === m), id = f[Math.floor(Math.random() * f.length)]; used.set(id, m + 1); return id; }
function utter(b, fx, o, s) {
  const t = ctx.currentTime + .01, src = ctx.createBufferSource(), g = gain(fx.gain * (o.gain ?? 1)); src.buffer = b; src.playbackRate.value = fx.rate; let n = src;
  if (fx.hp) { const f = filt('highpass', fx.hp); n.connect(f); n = f; } if (fx.lp) { const f = filt('lowpass', fx.lp); n.connect(f); n = f; }
  n.connect(g); let out = g; if (o.x !== undefined) { const p = ctx.createStereoPanner(); p.pan.value = clamp((o.x - L.x) / 16, -.7, .7); g.connect(p); out = p; } out.connect(voiceBus); const w = gain(fx.hall, hallIn); out.connect(w);
  if (fx.sub) { const q = ctx.createBufferSource(); q.buffer = b; q.playbackRate.value = fx.rate * .985; const f = filt('lowpass', 240), a = gain(fx.sub * 1.6); q.connect(f); f.connect(a); a.connect(g); q.start(t + .013); }
  if (fx.echo) { const d = ctx.createDelay(.5), a = gain(.2); d.delayTime.value = .17; out.connect(d); d.connect(a); a.connect(voiceBus); }
  src.start(t); s.src = src; s.g = g; audio.duck(.5, b.duration / fx.rate * .9);
}
async function pumpCalls() {
  if (calling || !callQ.length) return; calling = true;
  while (callQ.length) {
    const c = callQ.shift(), bs = (await Promise.all(c.ids.map(getVoice))).filter(Boolean); let t = ctx.currentTime + .03; const t0 = t; const pan = ctx.createStereoPanner(); const f = c.m.to ? 'abcdefgh'.indexOf(c.m.to[0]) : 3.5; pan.pan.value = (f - 3.5) / 6; pan.connect(voiceBus); pan.connect(gain(.3, hallIn));
    for (const b of bs) { const s = ctx.createBufferSource(); s.buffer = b; const g = gain(c.m.side === 'w' ? .7 : 1, pan); s.connect(g); s.playbackRate.value = 1.12; s.start(t); t += b.duration / 1.12 - .1; }
    audio.duck(.35, t - t0); await new Promise(r => setTimeout(r, (t - t0) * 1000 + 220));
  } calling = false;
}

// ---------- blindfold: everybody who stands near you can be heard, each kind in its own way, from where it stands
const NEAR = { t: 1, i: 0 };
function presence(dt) {
  if (!blind || !G.flags.blind || G.ui?.modal) return; NEAR.t -= dt; if (NEAR.t > 0) return; const f = G.fight;
  if (G.state === 'fight' && f && !f.over && f.hero) { const l = (f.enemies || []).filter(e => !e.dead); if (!l.length) return; const e = l[NEAR.i++ % l.length], o = f.org || { x: 0, z: 0 }, d = Math.hypot(e.x - f.hero.x, e.z - f.hero.z); L.x = o.x + f.hero.x; L.z = o.z + f.hero.z; NEAR.t = (.75 + Math.min(1, d / 14)) / Math.min(3, l.length); audio.play('near-' + (LONG[e.type] || 'pawn'), { x: o.x + e.x, z: o.z + e.z, vol: 1.25, ref: 9 }); return; }
  const b = G.board?.pos?.b, s = G.board?.playerSq; if (G.state !== 'board' || !b || !(s >= 0)) return; const c = []; for (let q = 0; q < 64; q++) { const p = b[q]; if (!p || p !== p.toLowerCase()) continue; const d = Math.max(Math.abs((q & 7) - (s & 7)), Math.abs((q >> 3) - (s >> 3))); if (d <= 2) c.push([d, q, p]); }
  if (!c.length) { NEAR.t = 1.5; return; } c.sort((x, y) => x[0] - y[0] || x[1] - y[1]); const k = c[NEAR.i++ % c.length]; L.x = ((s & 7) - 3.5) * 24; L.z = (3.5 - (s >> 3)) * 24; L.yaw = 0; NEAR.t = Math.max(.7, 2.2 / Math.min(3, c.length)); const x = ((k[1] & 7) - 3.5) * 24, z = (3.5 - (k[1] >> 3)) * 24; audio.play('near-' + LONG[k[2]], { x, z, vol: k[0] === 1 ? 1.5 : .8, ref: 20 }); G.gfx?.ping?.(x, z, { strength: .5, color: 0xff6a3a, speed: 14, range: 15, trail: 6 });
}

// ---------- the director: who speaks when, and how tense the music is
const D = { t: 0, taunt: 0, heart: 0, low: false, over: false, hall: 45, f: null, boss: false }, chance = p => Math.random() < p;
function foeOf(f) { return f && (f.enemies || []).find(e => !e.dead && !e.minion) || f?.main || null; }
function direct(dt) {
  presence(dt);
  const f = G.fight, fighting = G.state === 'fight' && f && !f.frozen; if (!fighting) { if (D.f) { D.f = null; audio.muffle(false, .3); } }
  if (fighting && D.f !== f) { Object.assign(D, { f, taunt: 1.5, heart: 0, low: false, over: false, boss: !!f.bossCtl }); }
  if (fighting) {
    const h = f.hero, e = foeOf(f), hp = h ? h.hp / h.maxHp : 1, eh = e ? e.hp / (e.maxHp || 1) : 1; audio.intensity(clamp(.62 + (1 - hp) * .3 + (1 - eh) * .3 + (D.boss ? .2 : 0)));
    if (f.over && !D.over) { D.over = true; audio.muffle(false, .3); if (f.over.won && e && !D.boss && chance(.6)) { const T = LONG[e.type]; audio.say(e.sacrifice ? 'rookSacDie' : T + 'Die', { x: (f.org?.x || 0) + e.x, z: (f.org?.z || 0) + e.z, force: true }); } }
    if (!f.over && !D.boss && e) { D.taunt -= dt; if (D.taunt <= 0) { D.taunt = 8 + Math.random() * 7; const first = !D.t++, own = first && !e.sacrifice && chance(.8) && knows(h.type, e.type); if (own || chance(first ? .8 : .55)) audio.say(own || (e.sacrifice ? 'rookSac' : LONG[e.type]), { x: (f.org?.x || 0) + e.x, z: (f.org?.z || 0) + e.z }); } }
    if (!f.over && hp < .3) { if (!D.low) { D.low = true; RUN.low++; audio.say('lowhp'); } D.heart -= dt; if (D.heart <= 0) { D.heart = .62 + hp * 1.3; audio.play('heartbeat', { vol: .8 }); } } else D.low = D.low && hp < .45;
  } else if (G.state === 'board') { audio.intensity(.5); D.think = (D.think || 0) + dt; if (G.board?.phase === 'choose' && !G.ui?.modal && D.think > 9) { D.tick = (D.tick || 0) - dt; if (D.tick <= 0) { D.tick = 1; D.tk = !D.tk; audio.play('tick', { vol: clamp((D.think - 9) / 14, .25, .9), rate: D.tk ? 1 : .86 }); } } D.hall -= dt; if (D.hall <= 0) { D.hall = 55 + Math.random() * 50; if (!G.flags.blind) audio.say('hall'); } }
  else if (G.state === 'title') audio.intensity(.35);
}
const LONG = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
// how you have been playing so far, in one sentence, at the start of the second and the third game
const RUN = { fights: 0, clean: 0, forms: 0, hold: 0, low: 0, said: new Set() };
function style() { const R = RUN, l = [[R.forms >= 2, 'forms'], [R.fights > 2 && R.clean / R.fights >= .5, 'clean'], [R.hold >= 4, 'hold'], [R.low >= 2, 'hurt'], [R.fights > 2 && !R.forms, 'pure'], [G.run?.turns && G.run.turns < 9, 'fast']].filter(x => x[0]).map(x => 'arb-st-' + x[1]).find(x => !R.said.has(x) && M.voice[x]?.t); if (l) R.said.add(l); return l; }
on('newrun', () => { Object.assign(RUN, { fights: 0, clean: 0, forms: 0, hold: 0, low: 0 }); RUN.said.clear(); });
on('fightover', () => { RUN.fights++; }); on('hold', () => { RUN.hold++; });
// they see whose body you wear
function knows(me, foe) { if (!M || !me || me === 'p') return null; if (me === 'q') return foe === 'p' ? 'pawn-t3' : null; if (foe === 'p') return chance(.5) ? 'pawn-t1' : 'pawn-t2'; const l = LONG[foe]; return l && M.voice[l + '-t1'] ? l + (me === foe ? '-t2' : '-t1') : null; }
// the arbiter has an opinion on what you take, and on what you leave
on('power', ({ id, level }) => { if (G.state !== 'choice' || !M) return; const own = 'arb-p-' + id, left = 'arb-stay-' + G.contact?.enemy, l = M.voice[left]?.t && G.board?.playerType === 'p' && chance(.3) ? left : level === 1 && M.voice[own]?.t ? own : null; if (l) setTimeout(() => audio.say(l, { force: true }), 420); });
on('allystrike', () => { if (chance(.4)) audio.say('ally'); });
on('tempo', d => { if (d && d.on === false) audio.muffle(false, .15); else audio.muffle(650, .05); });
on('buzz', () => { if (chance(.22)) setTimeout(() => audio.say('buzz'), 900); });
on('hold', () => { if (chance(.3)) audio.say('hold'); });
on('chessmove', m => { if (!m || G.flags.blind) return; const s = m.san || ''; if (G.state !== 'board') return; if (s.startsWith('O-O') && m.color === 'b') audio.say('castle'); else if (m.check && chance(.7)) audio.say('check'); else if (m.ep) audio.say('ep'); });
// the hall around the game: a clock that is pressed after every move and starts to be heard when you think for long
on('turn', t => { D.think = 0; D.tick = 0; if (G.state === 'board') audio.play('clock-press', { vol: t.side === 'b' ? .5 : .32, rate: t.side === 'b' ? 1 : 1.12 }); });
on('contact', c => { D.sac = !!c.sac; if (c.by === 'enemy' && c.enemy === 'q') setTimeout(() => audio.say('queenrun', { force: true }), 500); });
on('fightover', r => { if (r.win && D.sac) setTimeout(() => audio.say('fileopen', { force: true }), 4200); D.sac = false; });
on('chessmove', m => { if (m && m.player && m.piece === 'p' && m.to >= 48 && m.to < 56) setTimeout(() => { if (G.state === 'board') audio.say('almost'); }, 900); });
on('reborn', () => setTimeout(() => audio.say('demote'), 1200));
on('combo', () => { audio.play('gong', { vol: .3 }); audio.play('reward', { rate: .84, delay: .1 }); setTimeout(() => audio.say(chance(.5) ? 'arb-combo' : 'arb-combo2', { force: true }), 3300); });
on('state', ({ state, old }) => { if (state === 'title') { audio.blind(false); audio.ambience('amb-hall', .5); } if (state === 'board') { audio.ambience(G.flags.blind ? 'amb-hall' : 'amb-hall', .6); D.hall = Math.min(D.hall, 60); } if (state === 'fight') audio.ambience('war-distant', .9); if (state === 'win') { audio.play('applause', { delay: .6 }); setTimeout(() => audio.say('won', { force: true }), 3200); } if (state === 'over') audio.play('gasp', { vol: .7 }); if (state === 'board' && old === 'setup') audio.play('horn', { vol: .5, delay: .3 }); });

G.audio = audio; audio.load();
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, () => audio.init(), { passive: true, capture: true });
if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => { if (!ctx) return; (document.hidden ? ctx.suspend() : ctx.resume())?.catch?.(() => { }); });   // another tab: silence
export { audio };
export default audio;
