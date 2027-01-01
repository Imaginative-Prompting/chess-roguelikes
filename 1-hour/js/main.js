// PASSED PAWN - the flow of the whole game: title, runs, the dive into a square and back, the demo.
import * as THREE from 'three';
import { G, on, emit, setState, S, sqX, sqZ, sqName, fileOf, rankOf, clamp, lerp, damp, smooth, smoother, easeOut, easeIn, angDiff, rnd, makeRng, PIECE_NAMES } from './g.js';
import { board, attackersOf } from './board.js';
import { ai } from './ai.js';

const Q = new URLSearchParams(location.search);
// THE OPENING VIEW. Never changes.
const TITLE_FEN = 'r1bq1rk1/1p1n1pbp/2p1pnp1/p7/3PP3/1PNBBP2/P3N1PP/R2Q1R1K w - - 2 13';
const TITLE_CAM = { yaw: .42, pitch: .56, dist: 350, look: [-5, 0, 14], fov: 34 };

const veil = document.getElementById('veil'), bar = veil.firstElementChild;
const progress = p => bar.style.setProperty('--p', Math.round(p * 100) + '%');
const load = async (p, get) => { try { return get(await import(p)); } catch (e) { console.warn('module ' + p, e); return null; } };

// ------------------------------------------------------------------ camera: a point it looks at, yaw, pitch, distance
const cam = { x: 0, y: 4, z: 0, yaw: 0, pitch: .9, dist: 200, fov: 34 };
const orbit = { yaw: 0, pitch: 0, zoom: 1 };
function applyCam() {
  const c = G.camera, cp = Math.cos(cam.pitch); c.position.set(cam.x + Math.sin(cam.yaw) * cp * cam.dist, cam.y + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * cp * cam.dist);
  c.lookAt(cam.x, cam.y, cam.z); if (Math.abs(c.fov - cam.fov) > .001) { c.fov = cam.fov; c.updateProjectionMatrix(); }
}
function camFrom(pos, look, fov) { const dx = pos.x - look.x, dy = pos.y - look.y, dz = pos.z - look.z, d = Math.hypot(dx, dy, dz); return { x: look.x, y: look.y, z: look.z, yaw: Math.atan2(dx, dz), pitch: Math.asin(clamp(dy / d, -1, 1)), dist: d, fov }; }
function mix(a, b, k, kl = k) { for (const p of ['x', 'y', 'z']) cam[p] = lerp(a[p], b[p], kl); cam.yaw = a.yaw + angDiff(a.yaw, b.yaw) * k; cam.pitch = lerp(a.pitch, b.pitch, k); cam.dist = a.dist * Math.pow(b.dist / a.dist, k); cam.fov = lerp(a.fov, b.fov, k); }
const boardCam = () => {
  const ps = board.playerSq, x = ps >= 0 ? sqX(ps) : 0, z = ps >= 0 ? sqZ(ps) : 0; const h = board.targets.get(board.hover); const hx = h ? sqX(h.to) : x, hz = h ? sqZ(h.to) : z;
  return { x: lerp(x * .2, hx * .2, .4), y: 2, z: lerp(z * .16, hz * .16, .4) - 1, yaw: orbit.yaw + x * .0011, pitch: .94 + orbit.pitch, dist: 296 * orbit.zoom, fov: 36 };
};
const titleCam = () => ({ x: TITLE_CAM.look[0], y: TITLE_CAM.look[1], z: TITLE_CAM.look[2], yaw: TITLE_CAM.yaw, pitch: TITLE_CAM.pitch, dist: TITLE_CAM.dist, fov: TITLE_CAM.fov });
const wait = s => board.wait(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let world = null, Fight = null, room = null, root = null, fight = null, clearing = 0, epoch = 0, entry = null;
const P = await_json();
async function await_json() { return (await fetch('positions.json')).json(); }

// ------------------------------------------------------------------ boot
async function boot() {
  let n = 0; const step = p => p.then(v => { progress(++n / 12); return v; });
  const [gfx, pieces, rooms, bs, audio, ui, powers, input, F, boss] = await Promise.all([
    step(load('./gfx.js', m => m.gfx || m)), step(load('./pieces.js', m => m.pieces || m)), step(load('./rooms.js', m => m.rooms || m)), step(load('./boardscene.js', m => m.boardscene || m)), step(load('./audio.js', m => m.audio || m)),
    step(load('./ui.js', m => m.ui || m)), step(load('./powers.js', m => m.powers || m)), step(load('./input.js', m => new m.Input())), step(load('./fight/fight.js', m => m.Fight)), step(load('./boss.js', m => m.boss || m)), step(document.fonts?.ready || Promise.resolve())]);
  G.gfx = gfx; G.pieces = pieces; G.rooms = rooms; G.audio = audio; G.ui = ui; G.powers = powers; G.input = input; G.boss = boss; Fight = F; G.board = board;
  await gfx.init(document.getElementById('gl')); G.scene = G.scene || gfx.scene; G.camera = G.camera || gfx.camera;
  try { world = bs?.buildWorld?.(); } catch (e) { console.error('world', e); } if (world) G.scene.add(world.group); G.world = world; board.init(); ai.init(); ui?.init?.({ root: '#ui' });
  const seed = +(Q.get('seed') || 0) || (Math.random() * 1e9 | 0); G.run = { level: 1, hp: 100, maxHp: 100, type: 'p', wins: 0, moves: 0, turns: 0, seed };
  const direct = Q.has('demo') || Q.has('skip') || Q.has('fight') || Q.has('boss') || Q.has('level');
  if (!direct) { board.show(TITLE_FEN); mix(titleCam(), titleCam(), 1); setState('title'); gfx.mood?.('title', 0); }
  applyCam(); try { await gfx.prepare?.(); } catch (e) { console.warn('prepare', e); } last = performance.now(); requestAnimationFrame(frame); await sleep(60); progress(1); veil.classList.add('off');
  addEventListener('keydown', wake, { once: true }); addEventListener('pointerdown', wake, { once: true });
  if (direct) quick(); else title();
}
function wake() { G.audio?.unlock?.(); G.audio?.init?.(); }

async function title() {
  const me = ++epoch; board.token++; endFight(); board.enabled = false; G.flags.demo = G.flags.practice = G.flags.blind = false; board.auto = false; board.playerSq = -1; board.lastMove = null; board.targets.clear(); G.gfx.blind?.(0);
  if (G.state !== 'title') { board.show(TITLE_FEN); setState('title'); G.gfx.mood?.('title', 1.2); const a = { ...cam }; await board.tw.run(1.6, k => mix(a, titleCam(), k), smoother); if (me !== epoch) return; }
  G.audio?.music?.('title');
  let r; if (G.ui?.title) r = await G.ui.title(); else { await new Promise(res => { addEventListener('keydown', res, { once: true }); addEventListener('pointerdown', res, { once: true }); }); r = { mode: 'run' }; }
  if (me !== epoch) return; wake(); newRun(r.mode);
}
function quick() {
  const mode = Q.has('demo') ? 'demo' : Q.has('blind') ? 'blind' : Q.has('practice') ? 'practice' : 'run';
  newRun(mode, { level: +(Q.get('level') || Q.get('boss') || 1), fight: Q.get('fight'), as: Q.get('as') || 'p', boss: Q.get('boss') });
}

async function newRun(mode = 'run', test = {}) {
  const me = ++epoch; board.token++; board.phase = 'idle'; endFight(); G.paused = false; G.flags.demo = mode === 'demo'; G.flags.practice = mode === 'practice' || mode === 'demo'; G.flags.blind = mode === 'blind'; G.mode = mode; board.auto = G.flags.demo || Q.has('auto'); G.input?.flush?.();
  const seed = +(Q.get('seed') || 0) || (Math.random() * 1e9 | 0); G.run = { level: 1, hp: 100, maxHp: 100, type: 'p', wins: 0, moves: 0, turns: 0, fights: 0, seed, t0: G.time, mode }; G.rng = makeRng(seed); G.powers?.reset?.(seed); emit('newrun', G.run); orbit.yaw = orbit.pitch = 0; orbit.zoom = 1;
  for (const id of (Q.get('powers') || '').split(',').filter(Boolean)) G.powers?.add?.(id);
  await startLevel(test.level || 1, test);
}
const KINDS = ['endgame', 'middlegame', 'opening'];
async function startLevel(n, test = {}) {
  const me = epoch; G.run.level = n; const kind = KINDS[n - 1]; const all = await P, list = all[kind].filter(e => { const b = e.fen.split(' ')[0]; return (b.match(/P/g) || []).length > 1 && (n > 1 || /[nbr]/.test(b)) && (n < 2 || /q/.test(b)); });
  entry = G.rng.shuffle(list).slice(0, 14).map(e => [board.homeScore(e.fen), e]).sort((x, y) => y[0] - x[0])[G.rng.int(0, 3)][1]; G.powers?.newLevel?.(); setState('setup'); G.gfx.mood?.('board', 1.5); G.audio?.music?.('board' + n);
  const a = { ...cam }, b0 = { x: 0, y: 0, z: 6, yaw: .5, pitch: .78, dist: 275, fov: 34 }; const old = board.statues.size ? board.sweep() : null; board.tw.run(1.2, k => mix(a, b0, k), smoother); await old; if (me !== epoch) return;
  const bd = entry.fen.split(' ')[0]; G.run.type = 'p'; G.run.entry = entry; const card = G.ui?.levelCard?.({ level: n, kind, opening: entry.opening.replace(/ #\d+$/, ''), white: (bd.match(/[A-Z]/g) || []).length, black: (bd.match(/[a-z]/g) || []).length, blind: G.flags.blind, move: entry.move });
  const up = board.setup(entry, n); await up; if (me !== epoch) return; G.audio?.say?.('round' + n);
  if (!test.fight && !test.boss) await Promise.race([card || wait(1), wait(3.2)]); if (me !== epoch) return;
  const s = { ...cam }; await board.tw.run(1.5, k => mix(s, boardCam(), k), smoother); if (me !== epoch) return;
  setState('board'); G.input?.flush?.();
  if (test.fight || test.boss) return stage(test); if (G.flags.blind) await remember(me); if (me !== epoch) return; board.start();
}
// tests: jump straight into a fight or a boss
function stage({ fight: f, as = 'p', boss }) {
  if (G.flags.blind) { G.gfx.blind?.(1); G.audio?.blind?.(true); }
  const e = boss ? 'k' : f, b = board.pos.b; if (as !== 'p') { board.playerType = as; b[board.playerSq] = as.toUpperCase(); const o = board.statues.get(board.playerSq); board.drop(o); board.statues.set(board.playerSq, board.makeStatue(as.toUpperCase(), board.playerSq)); G.run.type = as; }
  const from = boss ? b.indexOf('k') : [27, 28, 35, 36, 26, 29, 34, 37].find(s => !b[s] && s !== board.playerSq); if (!boss) { b[from] = e; board.statues.set(from, board.makeStatue(e, from)); }
  board.phase = 'choose'; board.targets.set(from, { to: from, kind: 'fight', enemy: e, king: e === 'k', danger: [], support: [{ type: 'b', sq: 2 }, { type: 'r', sq: 0 }], score: 0 }); board.play(from);
}
// blindfold: you may look once, then it gets dark
async function remember(me) { board.seeing = true; G.ui?.toast?.('Remember where everything stands', { sec: 5 }); await wait(5.5); if (me !== epoch) return; G.audio?.play?.('blindfold-on'); G.audio?.blind?.(true); G.audio?.say?.('blind'); board.seeing = false; await board.tw.run(1.4, k => G.gfx.blind?.(k)); }

// ------------------------------------------------------------------ the dive: board -> room, one shot
function statuesAround(sq, on) {
  const x = sqX(sq), z = sqZ(sq); for (const [s, st] of board.statues) { const dx = Math.abs(st.x - x), dz = st.z - z; st.fadeT = on && dz > S * .5 && dz < S * 2.6 && dx < S * (1 + dz / S * .7) ? 0 : 1; }
}
function fadeStatues(dt) { for (const st of board.statues.values()) { if (Math.abs(st.fade - st.fadeT) < .004) { if (st.fade !== st.fadeT) { st.fade = st.fadeT; setFade(st); } continue; } st.fade = damp(st.fade, st.fadeT, 7, dt); setFade(st); } }
function setFade(st) { if (st.obj.userData.dissolve) st.obj.userData.dissolve(1 - st.fade); else st.obj.visible = st.fade > .4; }
const FIGHT_CAM = sq => ({ x: sqX(sq), y: 1, z: sqZ(sq) + 1.2, yaw: 0, pitch: .92, dist: 25, fov: 36 });

on('contact', async c => {
  if (G.state !== 'board') return; const me = epoch; G.contact = c; setState('dive'); G.run.fights = (G.run.fights || 0) + 1; const { hero, enemy } = board.pair, att = c.by === 'player' ? hero : enemy, def = att === hero ? enemy : hero, bossy = !!c.king;
  G.ui?.hint?.(null); G.gfx.mood?.(bossy ? 'boss' : 'fight', 1.6);
  root = new THREE.Group(); root.position.set(sqX(c.sq), 0, sqZ(c.sq)); G.scene.add(root);
  room = G.rooms?.buildRoom?.({ sq: c.sq, type: c.enemy, seed: (G.run.seed ^ (c.sq * 7919) ^ G.run.fights * 104729) >>> 0, level: G.run.level, boss: bossy, light: ((c.sq & 7) + (c.sq >> 3)) % 2 === 1 }); if (room) { root.add(room.group); room.rise?.(0); }
  const foe = G.powers?.foePowers?.(c.enemy, G.run.level) || [];
  fight = G.fight = new Fight({ scene: root, camera: G.camera, art: G.pieces, audio: G.audio, ui: G.ui, input: G.input, room, half: room?.half || 11, colliders: room?.colliders || [], hero: { type: c.player, hp: G.run.hp, maxHp: G.run.maxHp }, enemy: { type: c.enemy, powers: foe, boss: bossy }, attacker: c.by === 'player' ? 'hero' : 'enemy', support: { hero: c.allies.map(a => a.type), enemy: c.foes.map(a => a.type) }, allies: c.allies, foes: c.foes, contact: c,
    powers: G.powers, square: sqName(c.sq), sq: c.sq, level: G.run.level, practice: G.flags.practice, blind: G.flags.blind, auto: G.flags.demo || Q.has('auto'), onEnd: r => fightEnd(r, me) });
  fight.cameraEnabled = false; if (fight.group) fight.group.visible = false; fight.frozen = true;
  G.ui?.vs?.({ hero: c.player, enemy: c.enemy, enemyPowers: foe, attacker: c.by === 'player' ? 'hero' : 'enemy', square: sqName(c.sq), allies: c.allies.map(a => a.type), foes: c.foes.map(a => a.type), king: bossy });
  // the attacker comes in and hits
  const dx = def.x - att.x, dz = def.z - att.z, d = Math.hypot(dx, dz) || 1, gap = S * .56, a = { ...cam }, b0 = { x: def.x - dx / d * 6, y: 9, z: def.z - dz / d * 6, yaw: clamp(-dx / d, -1, 1) * .5, pitch: .5, dist: 92, fov: 38 };
  board.tw.run(.95, k => { if (me === epoch) mix(a, b0, k); }, smoother); G.audio?.say?.(c.sac ? 'rookSac' : c.by === 'player' ? 'fightAttack' : 'fightDefend');
  await board.travel(att, c.sq, att.type, null, false, { stop: clamp(1 - gap / d, 0, 1), dur: .8 }); if (me !== epoch) return;
  G.gfx.flash?.(c.by === 'player' ? 0xffd9a0 : 0xff5a2a, .22); G.gfx.shake?.(.8); G.audio?.play?.('clash', { x: def.x, z: def.z, vol: 1 }); G.input?.rumble?.(.9, .6, 260); board.puff(def.x, def.z, 26, 9); def.leanA = att.leanA; board.tw.run(.6, (k, r) => { def.lean = .34 * Math.sin(r * Math.PI) * (1 - r); }, x => x);
  await wait(.14); if (me !== epoch) return;
  // down into the square
  for (const o of [hero, enemy]) o.obj.userData.dissolve?.(0);
  G.audio?.play?.('zoom-in'); G.audio?.music?.(bossy ? (G.run.level === 2 ? 'queen' : 'king') : 'fight' + (1 + G.run.fights % 2)); statuesAround(c.sq, true);
  const c0 = { ...cam }, c1 = fight.cameraGoal ? (g => camFrom(g.pos, g.look, g.fov || 36))(fight.cameraGoal()) : FIGHT_CAM(c.sq); const hp = fight.hero || { x: 0, z: 6 }, ep = fight.enemies?.[0] || { x: 0, z: -5 };
  const from = [hero, enemy].map(s => ({ x: s.x, z: s.z })), to = [{ x: root.position.x + hp.x, z: root.position.z + hp.z }, { x: root.position.x + ep.x, z: root.position.z + ep.z }], sc = [2 / hero.h, (bossy ? 5 : 2.6) / enemy.h];
  await board.tw.run(1.75, (k, r) => {
    if (me !== epoch) return; mix(c0, c1, smoother(r), smooth(clamp(r * 1.7))); const q = smooth(clamp(r * 1.25)); [hero, enemy].forEach((s, i) => { s.x = lerp(from[i].x, to[i].x, q); s.z = lerp(from[i].z, to[i].z, q); s.sc = Math.pow(sc[i], q); s.lean *= .9; });
    room?.rise?.(easeOut(clamp((r - .22) / .7), 3)); G.gfx.focus?.(root.position, lerp(110, 20, smooth(r)));
  }, x => x); if (me !== epoch) return;
  hero.obj.visible = enemy.obj.visible = false; if (fight.group) fight.group.visible = true; fight.frozen = false; fight.cameraEnabled = true; setState('fight'); G.input?.flush?.(); board.background(true); fight.begin?.();
});

async function fightEnd(r, me) {
  if (me !== epoch || !fight) return; const c = G.contact, f = fight, bossy = !!c.king; board.background(false); const win = !!(r.won ?? r.win); if (win) G.run.wins++; emit('fightover', { win });
  G.run.hp = win ? Math.max(1, Math.round(r.hp ?? f.hero?.hp ?? G.run.hp)) : G.run.maxHp; G.run.maxHp = f.hero?.maxHp || G.run.maxHp;
  let become = null; setState('choice'); G.audio?.say?.(win ? (r.hitless ? 'perfect' : 'win') : 'death'); await wait(win ? .9 : 1.3); if (me !== epoch) return;
  if (!win && c.player === 'p') { G.audio?.music?.('death'); setState('over'); G.gfx.mood?.('lose', 1.5); const what = G.ui?.over ? await G.ui.over({ level: G.run.level, run: G.run }) : 'again'; if (me !== epoch) return; return what === 'title' ? title() : newRun(G.mode); }
  if (win && !bossy) {
    const offers = G.powers?.offer?.(3, { enemy: c.enemy }) || []; const ch = G.ui?.choice ? await G.ui.choice({ player: board.playerType, enemy: c.enemy, canBecome: c.enemy !== 'q' && c.enemy !== board.playerType, offers, reroll: () => G.powers?.offer?.(3, { enemy: c.enemy }) }) : { power: offers[0] }; if (me !== epoch) return;
    if (ch.become) { become = c.enemy; G.audio?.play?.('reward'); G.audio?.say?.('become'); } else if (ch.power) { G.powers?.add?.(ch.power); G.audio?.play?.('reward'); }
    G.run.maxHp = 100 + (G.powers?.stats?.maxHpAdd || 0); G.run.hp = Math.min(G.run.maxHp, G.run.hp + Math.round(G.run.maxHp * (become ? .35 : .22)));
  }
  await rise({ win, become, bossy }, me); if (me !== epoch) return;
  if (win && bossy) return levelDone(me);
  if (!win) G.ui?.demote?.({ from: c.player }); G.run.type = board.playerType; G.run.hp = Math.min(G.run.hp, G.run.maxHp); setState('board'); G.input?.flush?.();
  if (board.playerType === 'p' && rankOf(board.playerSq) === 7) { board.phase = 'promote'; return emit('promote', { sq: board.playerSq, won: true }); }      // took its way onto the last row
  board.resume();
}
// and back up: the one who won grows until it stands on the board again
async function rise({ win, become, bossy }, me) {
  setState('rise'); await board.settle(); const { hero, enemy } = board.pair, sq = board.pair.sq, f = fight; const hp = f?.hero || { x: 0, z: 2 }, ep = f?.enemies?.[0] || f?.lastEnemy || { x: 0, z: -2 };
  G.audio?.play?.('zoom-out'); if (f?.group) f.group.visible = false; f.cameraEnabled = false; let w = win ? hero : enemy; const other = win ? enemy : hero;
  if (win && become) { board.drop(hero); w = board.pair.hero = board.makeStatue(become.toUpperCase(), sq); } const s0 = (win ? 2 : 2.6) / w.h, from = win ? hp : ep; other.obj.visible = false; w.obj.userData.dissolve?.(0); w.obj.visible = true; w.sc = s0; w.x = root.position.x + from.x; w.z = root.position.z + from.z; w.lean = 0; const x0 = w.x, z0 = w.z;
  const p = G.camera.position, look = f?.cameraGoal ? f.cameraGoal().look : { x: root.position.x, y: 1, z: root.position.z }, a = camFrom(p, look, G.camera.fov); G.gfx.mood?.('board', 1.6); board.statues.forEach(s => { s.fadeT = 1; });
  await board.tw.run(1.7, (k, r) => { if (me !== epoch) return; mix(a, boardCam(), smoother(r), smooth(r)); const q = smooth(clamp(r * 1.25)); w.sc = Math.pow(s0, 1 - q); w.x = lerp(x0, sqX(sq), q); w.z = lerp(z0, sqZ(sq), q); room?.rise?.(1 - smooth(clamp(r * 1.7))); G.gfx.focus?.(root.position, lerp(20, 110, smooth(r))); }, x => x); if (me !== epoch) return;
  board.thud(w, 1.4); G.gfx.shake?.(.4); await board.resolve({ win, become }); endFight(); G.audio?.music?.('board' + G.run.level);
}
function endFight() { if (fight) { try { fight.dispose?.(); } catch (e) { console.warn(e); } fight = G.fight = null; } if (room) { room.dispose?.(); room = null; } if (root) { G.scene.remove(root); root = null; } board.background(false); G.audio?.blind?.(G.flags.blind); }

async function levelDone(me) {
  setState('won'); G.run.hp = G.run.maxHp; const last = G.run.level >= 3; if (last) { G.gfx.mood?.('win', 1.8); G.audio?.music?.('victory'); }
  // Black resigns
  const c0 = { ...cam }, sq = board.playerSq, c1 = last ? { x: sqX(sq), y: 13, z: sqZ(sq), yaw: .5, pitch: .3, dist: 118, fov: 34 } : { x: sqX(sq) * .5, y: 6, z: sqZ(sq) * .5, yaw: .22, pitch: .5, dist: 200, fov: 34 }; board.topple(); await board.tw.run(last ? 2.6 : 1.9, k => { if (me === epoch) mix(c0, c1, k); }, smoother); if (me !== epoch) return;
  if (last) { setState('win'); const what = G.ui?.win ? await G.ui.win({ run: G.run }) : 'title'; if (me !== epoch) return; return what === 'again' ? newRun(G.mode === 'demo' ? 'run' : G.mode) : title(); }
  const offers = G.powers?.offer?.(3, { enemy: 'k' }) || []; if (offers.length && G.ui?.choice) { const ch = await G.ui.choice({ player: 'p', enemy: 'k', canBecome: false, offers }); if (me !== epoch) return; if (ch?.power) G.powers.add(ch.power); G.run.maxHp = 100 + (G.powers?.stats?.maxHpAdd || 0); G.run.hp = G.run.maxHp; }
  startLevel(G.run.level + 1);
}
on('promote', async ({ sq, won }) => {
  const me = epoch; setState('promote'); G.audio?.play?.('promote'); G.audio?.say?.('promote'); const a = { ...cam }, near = { x: sqX(sq), y: 16, z: sqZ(sq), yaw: .5, pitch: .3, dist: 105, fov: 34 }; await board.tw.run(1.1, k => mix(a, near, k), smoother); if (me !== epoch) return; G.gfx.flash?.(0xffe2ac, .5); G.gfx.shake?.(.5); const s = board.promotePlayer(); G.run.type = 'q'; G.run.hp = G.run.maxHp;
  board.tw.run(1.1, k => { s.sc = lerp(.5, 1, k); s.rot = (1 - k) * 5; }, x => easeOut(x, 4)); await Promise.race([G.ui?.promote?.() || wait(2), wait(4.5)]); if (me !== epoch) return; s.rot = 0; s.sc = 1; const b = { ...cam }; await board.tw.run(1, k => mix(b, boardCam(), k), smoother); if (me !== epoch) return; setState('board'); G.input?.flush?.(); if (won) board.resume(); else board.blackTurn();
});
on('menu', w => { G.paused = false; if (w === 'title') title(); else if (w === 'restart') newRun(G.mode || 'run'); });
on('ui:hold', () => { if (G.state === 'board') board.hold(); });
on('hold', () => { G.run.turns++; }); on('chessmove', m => { if (m.player) G.run.moves++; });

// ------------------------------------------------------------------ the board under your hands
let navT = 0, navOn = false, lastM = [0, 0], tipOn = null, tipT = 0;
function tip(s) { const b = board.pos.b, t = board.targets.get(s.sq); return { type: s.type, color: s.color, sq: sqName(s.sq), you: s.sq === board.playerSq, powers: s.color === 'b' ? G.powers?.foePowers?.(s.type, G.run.level) || [] : [], coveredByBlack: attackersOf(b, s.sq, 'b').length, coveredByWhite: attackersOf(b, s.sq, 'w').length, isKing: s.type === 'k', canReach: t ? (t.kind === 'fight' ? 'fight' : 'move') : 'no' }; }
const names = l => [...new Set(l.map(x => PIECE_NAMES[x.type]))].join(' and ');
on('boardinfo', i => {
  if (G.state !== 'board' || !G.ui?.hint) return; if (G.flags.demo) return G.ui.hint(null); const h = i.hover, army = '     [support] Let your army move';
  if (i.phase === 'choose') {
    if (!i.targets.size) return G.ui.hint(i.check ? 'Your king is in check. The army has to answer.' : 'No way forward. The army moves.');
    const go = h ? (h.king ? '[attack] Attack the King' : h.kind === 'fight' ? '[attack] Attack' : h.promo ? '[attack] Promote' : '[attack] Go there') : 'Choose a square'; return G.ui.hint(go + army + (G.flags.blind ? `   [ult] Listen (${i.pings})` : '')); }
  G.ui.hint(i.phase === 'black' ? 'Black moves' : null);
});
on('illegal', () => { G.ui?.toast?.('Illegal move', { tone: 'red' }); });
function boardInput(dt) {
  const I = G.input; if (!I || G.ui?.modal || board.auto) return; const m = I.mouse;
  if (I.down?.('special') && I.device !== 'pad') { orbit.yaw = clamp(orbit.yaw - (m.px - lastM[0]) * .004, -1.2, 1.2); orbit.pitch = clamp(orbit.pitch + (m.py - lastM[1]) * .003, -.45, .45); }
  if (I.aim?.on && I.device === 'pad') { orbit.yaw = clamp(orbit.yaw - I.aim.x * dt * 1.6, -1.2, 1.2); orbit.pitch = clamp(orbit.pitch + I.aim.y * dt * 1.1, -.45, .45); }
  const pc = !G.flags.blind && I.device !== 'pad' ? board.pieceAt(m.px, m.py) : null; if (pc !== tipOn) { tipOn = pc; tipT = .18; if (!pc) G.ui?.hoverPiece?.(null); } if (pc && (tipT -= dt) < 0) G.ui?.hoverPiece?.(tip(pc), m.px, m.py);
  const moved = Math.abs(m.px - lastM[0]) + Math.abs(m.py - lastM[1]) > 1; lastM = [m.px, m.py]; if (board.phase !== 'choose') return;
  if (I.device !== 'pad' && !I.down?.('special') && (moved || (!board.nav && board.hover < 0))) { board.nav = false; board.setHover(board.pointer(m.px, m.py)); }
  const l = Math.hypot(I.move.x, I.move.y); navT -= dt; const kx = (I.pressed('right') ? 1 : 0) - (I.pressed('left') ? 1 : 0), ky = (I.pressed('down') ? 1 : 0) - (I.pressed('up') ? 1 : 0);
  if (l > .5) { if (!navOn || navT <= 0) { board.nav = true; board.dir(I.move.x / l, I.move.y / l); navT = navOn ? .22 : .36; navOn = true; } } else { if (!navOn && (kx || ky)) { board.nav = true; board.dir(kx, ky); } navOn = false; }
  if (I.pressed('support') || I.pressed('cancel')) return board.hold(); if (G.flags.blind && I.pressed('ult')) return board.listen();
  const click = I.pressed('attack'), ok = I.pressed('confirm') || I.pressed('dash'); if ((click || ok) && board.hover >= 0) { if (click && I.device !== 'pad') { const h = board.pointer(m.px, m.py); if (h < 0) return; board.setHover(h); } G.audio?.play?.('ui-click', { vol: .5 }); board.play(board.hover); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && !G.paused && !G.flags.demo && ['fight', 'board'].includes(G.state)) G.ui?.pause?.(); });
addEventListener('wheel', e => { if (G.state === 'board') orbit.zoom = clamp(orbit.zoom * (1 + e.deltaY * .0008), .55, 1.25); }, { passive: true });

// ------------------------------------------------------------------ every frame
let last = performance.now();
const turbo = +(Q.get('turbo') || 1);      // tests: more steps for every picture
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.05, Math.max(.0005, (now - last) / 1000)); last = now; G.raw = dt;
  if (G.paused) { G.input?.update?.(dt); G.ui?.update?.(dt); G.gfx.render(0); G.input?.endFrame?.(); return; }
  if (turbo > 1) { for (let i = 0; i < turbo; i++) { tick(1 / 30); G.input?.endFrame?.(); } } else tick(dt);
  G.gfx.render(dt); G.input?.endFrame?.();
}
function tick(dt) {
  G.dt = dt; G.time += dt; G.input?.update?.(dt); const st = G.state;
  if (st === 'board') { boardInput(dt); const b = boardCam(); for (const p of ['x', 'y', 'z', 'yaw', 'pitch', 'dist', 'fov']) cam[p] = damp(cam[p], b[p], 3.2, dt); }
  board.update(dt); if (fight && !fight.frozen) fight.update(dt); fadeStatues(dt); room?.update?.(dt, G.time); world?.update?.(dt, G.time);
  if (st === 'win') cam.yaw += dt * .05;
  if (st !== 'fight' && st !== 'choice' && st !== 'over') applyCam(); else if (fight) { cam.fov = G.camera.fov; }
  if (st === 'board' || st === 'title' || st === 'setup') G.gfx.focus?.({ x: 0, y: 0, z: 0 }, 125);
  if (st === 'fight' && root) G.audio?.focus?.(root.position.x + (fight?.hero?.x || 0), root.position.z + (fight?.hero?.z || 0)); else if (st !== 'title') G.audio?.focus?.(cam.x, cam.z);
  G.audio?.update?.(dt); G.ui?.update?.(dt);
}
boot().catch(e => { console.error('boot', e); veil.classList.remove('off'); veil.innerHTML = '<p style="font:20px/1.6 Marcellus,Georgia,serif;color:#efe6d2;text-align:center">The board could not be set up.<br><span style="font-size:15px;color:#a99c84">This game needs a desktop browser with WebGL 2 and hardware acceleration switched on.</span></p>'; });
