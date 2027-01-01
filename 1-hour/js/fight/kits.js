// How the hero fights as each piece. melee() in fight.js runs the plain blows; everything special is a generator here.
import { COL } from './fx.js';
import { clamp, angDiff, rnd } from '../g.js';
import { melee, wait, angTo, dist } from './fight.js';

const IVORY = 0xffe6b8, GOLD = 0xffc558;
const slash = (r, arc, dir, o = {}) => (f, h, s, R) => f.fx.slash(h.x, h.z, h.ang, Object.assign({ r: r * R, arc, dir, color: IVORY, time: .27, y: 1.1 }, o));
const thrust = (len, o = {}) => (f, h, s, R) => { f.fx.thrust(h.x + Math.sin(h.ang) * .35, h.z + Math.cos(h.ang) * .35, h.ang, len * R * 1.12, Object.assign({ width: 1.7 * R, color: IVORY, time: .24, y: 1.15 }, o)); };

// ---- pawn: en passant. Slips past and cuts from behind; against a blow that is on its way it hits three times as hard
function* enPassant(f, h) {
  const a = f.aimAngle(6, .9), t = f.aimT; h.ang = a; h.noCancel = true; h.rig.play('dash', .3); f.sfx('dash', { x: h.x, z: h.z, rate: 1.25 }); h.inv = Math.max(h.inv, .34); h.dashT = Math.min(h.dashT, .05);
  const winding = t && t.teles && t.teles.some(w => !w.dead && w.fade === undefined); let D = 5.2, dirX = Math.sin(a), dirZ = Math.cos(a);
  if (t) { const side = Math.random() < .5 ? 1 : -1, bx = t.x + Math.sin(a + side * .42) * (t.radius + 1.6), bz = t.z + Math.cos(a + side * .42) * (t.radius + 1.6); dirX = bx - h.x; dirZ = bz - h.z; D = Math.hypot(dirX, dirZ) || 1; dirX /= D; dirZ /= D; D = Math.min(D, 8); }
  f.fx.thrust(h.x, h.z, Math.atan2(dirX, dirZ), D * 1.05, { width: 2, color: winding ? 0x7fe0ff : GOLD, time: .4, y: .7 }); h.ghost = true; let T = .17; const V = D / T; h.dashing = 0; while (T > 0) { h.x = clamp(h.x + dirX * V * f.dt, -f.half + .7, f.half - .7); h.z = clamp(h.z + dirZ * V * f.dt, -f.half + .7, f.half - .7); T -= f.dt; h.slow = 0; yield; } h.ghost = false;
  if (t && !t.dead) { h.ang = angTo(h, t); } h.rig.play('sweepL', .34); f.fx.slash(h.x, h.z, h.ang, { r: 3.6, arc: 2.6, color: winding ? 0x9fe8ff : GOLD, time: .34, thick: .8 }); f.sfx('swing-heavy', { x: h.x, z: h.z }); f.powersEmit('swing', { kind: 'special', step: 0, x: h.x, z: h.z, angle: h.ang });
  if (winding) { f.fx.text('en passant!', h.x, 3, h.z, { cls: 'note', size: .55, time: 1.1 }); f.slowmo(.3, .3); }
  f.strike({ by: 'hero', shape: 'cone', x: h.x, z: h.z, angle: h.ang, r: 3.8, arc: 2.6, dmg: winding ? 54 : 24, knock: 4, kind: 'special', heavy: true, force: true, poise: winding ? 90 : 30 }); h.noCancel = false; yield* wait(.16); h.canChain = true; h.slow = .5; yield* wait(.12);
}
// ---- knight: the leap, two forward and one aside. Where it lands, the floor jumps
function* leap(f, h) {
  const c = f.ctl, a0 = f.aimAngle(9, .8), t = f.aimT; h.noCancel = true; h.rig.play('windupLow', .1); f.sfx('gallop', { x: h.x, z: h.z, rate: 1.3 }); yield* wait(.09);
  let tx, tz; if (t) { tx = t.x; tz = t.z; } else { const D = Math.min(8, c.aimD || 7); tx = h.x + Math.sin(a0) * D; tz = h.z + Math.cos(a0) * D; } tx = clamp(tx, -f.half + 1, f.half - 1); tz = clamp(tz, -f.half + 1, f.half - 1);
  const sx = h.x, sz = h.z, dx = tx - sx, dz = tz - sz; const kx = Math.abs(dx) > Math.abs(dz) ? sx + dx : sx + dx * 0, kz = Math.abs(dx) > Math.abs(dz) ? sz : sz + dz;   // the corner of the L
  h.rig.play('leap', .44); h.inv = Math.max(h.inv, .5); h.ghost = true; let u = 0; f.fx.smoke(h.x, .1, h.z, { n: 8 }); h.ang = Math.atan2(dx, dz); const mark = f.telegraph({ by: 'hero', shape: 'circle', x: tx, z: tz, r: 3.3, time: .42, quiet: true });
  while (u < 1) { u = Math.min(1, u + f.dt / .42); const q = u; const ax = sx + (kx - sx) * q, az = sz + (kz - sz) * q, bx = kx + (tx - kx) * q, bz = kz + (tz - kz) * q; h.x = ax + (bx - ax) * q; h.z = az + (bz - az) * q; h.y = Math.sin(u * Math.PI) * 4.2; h.slow = 0; yield; }
  h.y = 0; h.ghost = false; mark.flash(); h.rig.play('land', .3); f.shake(.55); f.sfx('leap-land', { x: h.x, z: h.z }); f.fx.crack(h.x, h.z, 3.4, { color: GOLD }); f.fx.shock(h.x, h.z, { r: 4.6, color: GOLD, w: 1.6 }); f.fx.smoke(h.x, .1, h.z, { n: 14, size: 1.3, speed: 6 }); f.fx.chips(h.x, .2, h.z, { n: 9, color: 0xb8a888, up: 7, size: .2 }); f.powersEmit('swing', { kind: 'special', step: 0, x: h.x, z: h.z, angle: h.ang });
  f.strike({ by: 'hero', shape: 'circle', x: h.x, z: h.z, r: 3.5, dmg: 36, knock: 6, kind: 'special', heavy: true, poise: 60 }); h.noCancel = false; yield* wait(.12); h.canChain = true; h.slow = .5; yield* wait(.12);
}
// ---- bishop: bolts. On the diagonals of the board they fly far, pierce, and hit twice as hard
const snapDiag = (a, tol) => { const q = Math.PI / 4, d = Math.round((a - q) / (q * 2)) * q * 2 + q; return Math.abs(angDiff(a, d)) < tol ? d : null; };
function* bolt(f, h, s) {
  const sp = f.stats.atkSpeed; let a = f.aimAngle(22, .16); h.slow = .62; h.rig.play('aim', .1 / sp); h.ang = a; yield* wait((s.heavyShot ? .16 : .07) / sp); a = f.aimAngle(22, .16); let d = snapDiag(a, .15); const T = f.aimT; if (d !== null && T && !f.inShape({ shape: 'line', x: h.x, z: h.z, angle: d, len: 32, width: .5 }, T.x, T.z, T.radius)) d = null; if (d !== null) a = d; h.ang = a; const x = h.x + Math.sin(a) * .9, z = h.z + Math.cos(a) * .9, R = f.stats.range;
  h.rig.play('shoot', .24); h.kx -= Math.sin(a) * (d !== null ? 4 : 1.6); h.kz -= Math.cos(a) * (d !== null ? 4 : 1.6); f.powersEmit('swing', { kind: 'light', step: h.stepIx, last: !!s.heavyShot, x: h.x, z: h.z, angle: a }); f.ping(h.x, h.z, .3);
  if (d !== null) { f.projectile({ by: 'hero', x, z, angle: a, speed: 44, r: .42 * R, stretch: 4.5, dmg: s.dmg * 1.7, pierce: true, color: 0x9fe4ff, kind: 'light', heavy: true, w: .8, poise: 16, life: 1.1, knock: 3.5 }); f.fx.beam(x, z, a, 9, { width: 1.1, color: 0x9fe4ff, time: .28 }); f.sfx('snipe-shot', { x, z, vol: .8, rate: rnd(1.1, 1.2) }); f.shake(.2); }
  else { f.projectile({ by: 'hero', x, z, angle: a, speed: 30, r: (s.heavyShot ? .36 : .26) * R, dmg: s.dmg, kind: 'light', w: s.heavyShot ? .55 : .25, poise: 10, life: 1.2 }); f.sfx('swing-light', { x, z, vol: .6, rate: 1.7 }); }
  f.fx.burst(x, 1.1, z, { color: d !== null ? 0x9fe4ff : GOLD, n: d !== null ? 12 : 5, speed: 7, dirX: Math.sin(a), dirZ: Math.cos(a), spread: .4 }); yield* wait(s.rec * .7 / sp); h.canChain = true; h.stepT = .5; yield* wait(s.rec * .3 / sp);
}
function* fianchetto(f, h) {   // jumps back into its corner and leaves five bolts behind
  const a = f.aimAngle(12, .8); h.ang = a; h.noCancel = true; h.inv = Math.max(h.inv, .4); h.dashT = Math.min(h.dashT, .08); h.rig.play('cast', .4); f.sfx('dash', { x: h.x, z: h.z }); f.fx.shock(h.x, h.z, { r: 4, color: 0x9fe4ff }); f.strike({ by: 'hero', shape: 'circle', x: h.x, z: h.z, r: 3.4, dmg: 14, knock: 11, kind: 'special', poise: 40 });
  for (let i = -2; i <= 2; i++) f.projectile({ by: 'hero', x: h.x + Math.sin(a) * .8, z: h.z + Math.cos(a) * .8, angle: a + i * .2, speed: 27, r: .32, dmg: 10, kind: 'special', w: .4, color: 0x9fe4ff, life: 1.3, poise: 12 }); f.sfx('volley', { x: h.x, z: h.z, vol: .8 }); f.powersEmit('swing', { kind: 'special', step: 0, x: h.x, z: h.z, angle: a });
  let T = .24; h.y = 0; while (T > 0) { T -= f.dt; h.x = clamp(h.x - Math.sin(a) * 25 * f.dt, -f.half + .8, f.half - .8); h.z = clamp(h.z - Math.cos(a) * 25 * f.dt, -f.half + .8, f.half - .8); h.y = Math.sin(clamp(1 - T / .24, 0, 1) * Math.PI) * 1.2; h.slow = 0; yield; } h.y = 0; h.noCancel = false; h.canChain = true; yield* wait(.05);
}
// ---- rook: an open file. Runs in a straight line and takes along whatever stands there
function* charge(f, h) {
  const a0 = f.aimAngle(16, .7), q = Math.PI / 2, a = Math.round(a0 / q) * q; h.noCancel = true; h.guardMul = .35; h.rig.play('windupLow', .16); h.ang = a; f.sfx('rumble', { x: h.x, z: h.z, vol: .8, rate: 1.3 }); const T0 = f.nearest(h.x, h.z, 14);
  if (T0) { const s = Math.sin(a), c = Math.cos(a), v = (T0.x - h.x) * c - (T0.z - h.z) * s; if (Math.abs(v) < 4) { h.kx += c * v * 5; h.kz -= s * v * 5; } } yield* wait(.17); h.rig.play('dash', .8); let run = 0; const hit = new Set(); f.powersEmit('swing', { kind: 'special', step: 0, x: h.x, z: h.z, angle: a });
  while (run < 20) { const d = 27 * f.dt; run += d; h.x += Math.sin(a) * d; h.z += Math.cos(a) * d; h.slow = 0; f.fx.smoke(h.x, .1, h.z, { n: 1, size: 1.1, speed: 2 }); f.shake(.05);
    for (const e of f.enemies) if (!e.dead && dist(h, e) < h.radius + e.radius + .7) { if (!hit.has(e)) { hit.add(e); f.hurt(e, 24 + Math.min(18, run * 1.6), { kind: 'special', heavy: true, kx: Math.sin(a), kz: Math.cos(a), knock: 8, poise: 60 }); } if (!e.anchored && e.mass < 4) { e.x += Math.sin(a) * d * .96; e.z += Math.cos(a) * d * .96; } }
    const L = f.half - h.radius - .1; let block = false; if (h.wall === 1 && h.hitCol && run > 1) { block = !f.smash(h.hitCol, Math.sin(a), Math.cos(a)); h.hitCol = null; h.wall = 0; } if (block || Math.abs(h.x) > L || Math.abs(h.z) > L) { h.x = clamp(h.x, -L, L); h.z = clamp(h.z, -L, L); f.shake(.8); f.sfx('slam', { x: h.x, z: h.z }); f.fx.chips(h.x, 1, h.z, { n: 16, color: 0xb8a888, dirX: -Math.sin(a) * .6, dirZ: -Math.cos(a) * .6 }); f.fx.shock(h.x, h.z, { r: 5.5, color: GOLD, w: 1.8 }); for (const e of hit) if (!e.dead) f.hurt(e, 26, { kind: 'special', heavy: true, knock: 2, poise: 80 }); f.strike({ by: 'hero', shape: 'circle', x: h.x, z: h.z, r: 4, dmg: 14, knock: 3, kind: 'special' }); break; } yield; }
  h.guardMul = 0; h.noCancel = false; h.rig.play('land', .3); yield* wait(.18); h.canChain = true; yield* wait(.1);
}
// ---- queen: all eight lines at once
function* star(f, h) {
  h.noCancel = true; h.inv = Math.max(h.inv, .5); h.rig.play('cast', .6); f.sfx('blades', { x: h.x, z: h.z }); f.fx.motes(h.x, .3, h.z, { n: 24, rise: 4, r: 1.6 }); yield* wait(.24); f.shake(.6); f.sfx('beam', { x: h.x, z: h.z }); f.light(h.x, h.z, GOLD, 160, .5); f.powersEmit('swing', { kind: 'special', step: 0, x: h.x, z: h.z, angle: h.ang });
  const near = f.nearest(h.x, h.z), off = near ? (() => { const a = angTo(h, near), q = Math.PI / 4; return angDiff(Math.round(a / q) * q, a); })() : 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + off; f.fx.beam(h.x, h.z, a, 17, { width: 1.9, color: i % 2 ? 0x9fe4ff : GOLD, time: .5 }); } for (const e of f.enemies) if (!e.dead) for (let i = 0; i < 8; i++) if (f.inShape({ shape: 'line', x: h.x, z: h.z, angle: i * Math.PI / 4 + off, len: 17, width: 2 }, e.x, e.z, e.radius)) { const a = angTo(h, e); f.hurt(e, 46, { kind: 'special', heavy: true, kx: Math.sin(a), kz: Math.cos(a), knock: 7, poise: 70 }); break; }
  f.fx.shock(h.x, h.z, { r: 8, color: GOLD, w: 2.2 }); h.noCancel = false; yield* wait(.16); h.canChain = true; yield* wait(.12);
}

export const HERO = {
  p: { name: 'Pike', hp: 100, speed: 7.6, radius: .55, want: 1.7, dash: { dist: 4.3, time: .16, cd: .85 }, attack: [
      { clip: 'thrustL', shape: 'line', reach: 3.5, width: 1.7, wind: .06, chain: .15, rec: .3, dmg: 12, knock: 2.2, push: 1.1, w: .28, poise: 13, fx: thrust(3.5) },
      { clip: 'thrustR', shape: 'line', reach: 3.5, width: 1.7, wind: .06, chain: .16, rec: .32, dmg: 12, knock: 2.2, push: 1.1, w: .3, poise: 13, fx: thrust(3.5) },
      { clip: 'lunge', shape: 'line', reach: 4.4, width: 2, wind: .11, chain: .3, rec: .46, dmg: 24, knock: 7, push: 2, w: .85, poise: 30, rate: .8, sfx: 'swing-heavy', last: true, fx: thrust(4.7, { width: 2.7, color: GOLD, time: .32 }) }],
    special: { name: 'En passant', cd: 3.4, want: 4, run: enPassant } },
  n: { name: 'Sabre', hp: 120, speed: 8.6, radius: .75, want: 1.6, dash: { dist: 5.2, time: .17, cd: .75 }, attack: [
      { clip: 'sweepL', reach: 3.7, arc: 2.5, wind: .08, chain: .2, rec: .36, dmg: 17, knock: 4, push: 1.4, w: .45, poise: 18, fx: slash(3.7, 2.7, 1) },
      { clip: 'sweepR', reach: 3.7, arc: 2.5, wind: .08, chain: .2, rec: .36, dmg: 17, knock: 4, push: 1.4, w: .45, poise: 18, fx: slash(3.7, 2.7, -1) },
      { clip: 'slam', shape: 'circle', fwd: 2, r: 2.5, wind: .16, chain: .3, rec: .48, dmg: 30, knock: 7, push: 1.6, w: 1, heavy: true, poise: 36, sfx: 'swing-heavy', last: true, fx: (f, h) => { const x = h.x + Math.sin(h.ang) * 2, z = h.z + Math.cos(h.ang) * 2; f.fx.crack(x, z, 2.2, { color: GOLD, time: 6 }); f.fx.shock(x, z, { r: 3.2, color: GOLD }); f.fx.smoke(x, .1, z, { n: 8, speed: 4 }); f.shake(.25); f.sfx('leap-land', { x, z, vol: .6, rate: 1.2 }); } }],
    special: { name: 'The leap', cd: 3, want: 8, run: leap } },
  b: { name: 'Long bow', hp: 95, speed: 7.8, radius: .6, ranged: true, want: 7, dash: { dist: 5, time: .16, cd: .8, snap: true }, attack: [
      { run: bolt, rec: .27, dmg: 9 }, { run: bolt, rec: .27, dmg: 9 }, { run: bolt, rec: .62, dmg: 16, heavyShot: true }],
    special: { name: 'Fianchetto', cd: 4, want: 4.5, run: fianchetto } },
  r: { name: 'Battering ram', hp: 160, speed: 6.3, radius: .95, want: 1.7, dash: { dist: 3.9, time: .17, cd: 1 }, attack: [
      { clip: 'sweepL', reach: 4, arc: 2.6, wind: .15, chain: .3, rec: .5, dmg: 26, knock: 8, push: 1, w: .8, heavy: true, poise: 34, sfx: 'swing-heavy', fx: slash(4, 2.8, 1, { thick: .9, time: .32 }) },
      { clip: 'slam', shape: 'circle', fwd: 2.2, r: 3.1, wind: .24, chain: .36, rec: .58, dmg: 42, knock: 9, push: .8, w: 1, heavy: true, poise: 60, sfx: 'swing-heavy', rate: .8, last: true, fx: (f, h) => { const x = h.x + Math.sin(h.ang) * 2.2, z = h.z + Math.cos(h.ang) * 2.2; f.fx.crack(x, z, 3.2, { color: GOLD }); f.fx.shock(x, z, { r: 4.4, color: GOLD, w: 1.6 }); f.fx.smoke(x, .1, z, { n: 14, speed: 6, size: 1.2 }); f.fx.chips(x, .2, z, { n: 10, color: 0xb8a888, up: 8 }); f.shake(.55); f.sfx('slam', { x, z, vol: .9 }); } }],
    special: { name: 'Open file', cd: 5, want: 9, run: charge } },
  q: { name: 'Eight blades', hp: 170, speed: 9, radius: .7, want: 1.8, dash: { dist: 6.2, time: .15, cd: .6, snap: true }, attack: [
      { clip: 'sweepL', reach: 4.2, arc: 2.7, wind: .06, chain: .16, rec: .3, dmg: 24, knock: 3, push: 1.8, w: .5, poise: 20, fx: slash(4.2, 2.9, 1, { color: GOLD }) },
      { clip: 'sweepR', reach: 4.2, arc: 2.7, wind: .06, chain: .16, rec: .3, dmg: 24, knock: 3, push: 1.8, w: .5, poise: 20, fx: slash(4.2, 2.9, -1, { color: GOLD }) },
      { clip: 'spin', shape: 'circle', fwd: 0, r: 4.4, wind: .12, chain: .3, rec: .46, dmg: 40, knock: 8, push: 1, w: 1, heavy: true, poise: 44, sfx: 'swing-heavy', last: true, fx: (f, h, s, R) => { f.fx.slash(h.x, h.z, h.ang, { r: 4.5 * R, arc: 6.2, dir: 1, color: 0x9fe4ff, time: .36, thick: 1 }); f.fx.shock(h.x, h.z, { r: 5, color: GOLD }); for (let i = -1; i <= 1; i++) f.projectile({ by: 'hero', x: h.x, z: h.z, angle: h.ang + i * .3, speed: 28, r: .34, dmg: 12, w: .3, color: GOLD, life: .9 }); } }],
    special: { name: 'All eight lines', cd: 4.5, want: 9, run: star } },
};
HERO.k = Object.assign({}, HERO.r, { name: 'Sceptre' });
