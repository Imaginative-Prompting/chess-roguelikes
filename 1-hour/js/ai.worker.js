// PASSED PAWN - chess engine for both armies (0x88, alpha-beta, quiescence, move ordering). Runs in its own thread.
const VAL = { 1: 100, 2: 320, 3: 330, 4: 500, 5: 930, 6: 20000 };
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, W = 8, BL = 16;
const OFF = { 2: [31, 33, 14, 18, -31, -33, -14, -18], 3: [15, 17, -15, -17], 4: [1, -1, 16, -16], 5: [15, 17, -15, -17, 1, -1, 16, -16], 6: [15, 17, -15, -17, 1, -1, 16, -16] };
const L = { p: P, n: N, b: B, r: R, q: Q, k: K };
const PST = {
  1: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, -22, -22, 10, 10, 5, 5, -5, -8, 4, 4, -8, -5, 5, 0, 0, 6, 24, 24, 4, 0, 0, 6, 6, 12, 28, 28, 12, 6, 6, 14, 14, 24, 34, 34, 24, 14, 14, 60, 60, 60, 60, 60, 60, 60, 60, 0, 0, 0, 0, 0, 0, 0, 0],
  2: [-50, -38, -30, -30, -30, -30, -38, -50, -38, -18, 0, 5, 5, 0, -18, -38, -30, 5, 12, 15, 15, 12, 5, -30, -30, 2, 16, 21, 21, 16, 2, -30, -30, 6, 17, 22, 22, 17, 6, -30, -30, 2, 12, 17, 17, 12, 2, -30, -40, -20, 0, 0, 0, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  3: [-20, -10, -14, -10, -10, -14, -10, -20, -10, 8, 0, 2, 2, 0, 8, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 2, 12, 12, 12, 12, 2, -10, -10, 6, 6, 12, 12, 6, 6, -10, -10, 2, 6, 10, 10, 6, 2, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  4: [0, 0, 4, 8, 8, 4, 0, 0, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 8, 14, 14, 14, 14, 14, 14, 8, 2, 2, 2, 4, 4, 2, 2, 2],
  5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 4, 0, 0, 0, 0, -10, -10, 4, 5, 5, 5, 5, 0, -10, 0, 0, 5, 6, 6, 5, 0, -5, -5, 0, 5, 6, 6, 5, 0, -5, -10, 0, 5, 5, 5, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  6: [22, 32, 12, -4, 0, 10, 34, 24, 16, 14, -8, -14, -14, -8, 14, 16, -14, -22, -24, -26, -26, -24, -22, -14, -24, -32, -34, -42, -42, -34, -32, -24, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30],
};
const KEND = [-50, -30, -26, -20, -20, -26, -30, -50, -26, -14, 0, 6, 6, 0, -14, -26, -20, 0, 20, 28, 28, 20, 0, -20, -18, 4, 30, 40, 40, 30, 4, -18, -18, 6, 30, 40, 40, 30, 6, -18, -18, 4, 24, 32, 32, 24, 4, -18, -26, -8, 6, 10, 10, 6, -8, -26, -50, -36, -28, -22, -22, -28, -36, -50];
let bd = new Uint8Array(128), side = W, cas = 0, ep = -1, kings = { 8: -1, 16: -1 }, nodes = 0, stopAt = 0, locks = new Set(), pinned = -1, stop = false;
const s64 = s => (s >> 4) * 8 + (s & 7), s88 = s => ((s >> 3) << 4) + (s & 7);
function load(fen) {
  const [b, t, c, e] = fen.split(' '); bd.fill(0); let r = 7, f = 0; kings = { 8: -1, 16: -1 };
  for (const ch of b) { if (ch === '/') { r--; f = 0; } else if (ch > '0' && ch < '9') f += +ch; else { const l = ch.toLowerCase(), s = r * 16 + f, cc = ch === l ? BL : W; bd[s] = L[l] | cc; if (l === 'k') kings[cc] = s; f++; } }
  side = t === 'b' ? BL : W; cas = 0; for (const ch of c) { if (ch === 'K') cas |= 1; if (ch === 'Q') cas |= 2; if (ch === 'k') cas |= 4; if (ch === 'q') cas |= 8; } ep = e && e !== '-' ? ('abcdefgh'.indexOf(e[0]) + (e.charCodeAt(1) - 49) * 16) : -1;
}
function attacked(s, by, skip = -1) {
  if (s < 0) return false; const pd = by === W ? -16 : 16;
  for (const d of [pd - 1, pd + 1]) { const t = s + d; if (!(t & 0x88) && t !== skip && bd[t] === (P | by)) return true; }
  for (const d of OFF[2]) { const t = s + d; if (!(t & 0x88) && t !== skip && bd[t] === (N | by)) return true; }
  for (let i = 0; i < 8; i++) { const d = OFF[6][i]; let t = s + d, n = 1; while (!(t & 0x88)) { const p = bd[t]; if (p) { if ((p & 24) === by && t !== skip) { const k = p & 7; if (k === Q || (k === B && i < 4) || (k === R && i >= 4) || (k === K && n === 1)) return true; } break; } t += d; n++; } }
  return false;
}
function gen(capsOnly) {
  const out = [], c = side, o = c ^ 24; const add = (f, t, pr, e) => { const cap = e ? P : bd[t] & 7; out.push({ f, t, pr: pr || 0, e: e || 0, cap, sc: cap ? 1000 + VAL[cap] * 10 - VAL[bd[f] & 7] : pr ? 900 : 0 }); };
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; } const p = bd[s]; if (!p || (p & 24) !== c) continue; const k = p & 7;
    if (k === P) { const d = c === W ? 16 : -16, last = c === W ? 7 : 0, home = c === W ? 1 : 6; let t = s + d; const pr = (t >> 4) === last ? Q : 0;
      if (!(t & 0x88) && !bd[t]) { if (!capsOnly || pr) add(s, t, pr); if (!capsOnly && (s >> 4) === home && !bd[t + d]) add(s, t + d); }
      for (const e of [d - 1, d + 1]) { t = s + e; if (t & 0x88) continue; if (bd[t] && (bd[t] & 24) === o) add(s, t, pr); else if (t === ep && !bd[t]) add(s, t, 0, 1); } continue; }
    for (const d of OFF[k]) { let t = s + d; while (!(t & 0x88)) { const q = bd[t]; if (q) { if ((q & 24) === o) add(s, t); break; } if (!capsOnly) add(s, t); if (k === N || k === K) break; t += d; } }
    if (k === K && !capsOnly) { const w = c === W, a = w ? 1 : 4, bq = w ? 2 : 8, h = w ? 4 : 116; if (s === h && !attacked(s, o)) { if ((cas & a) && !bd[s + 1] && !bd[s + 2] && bd[s + 3] === (R | c) && !attacked(s + 1, o)) add(s, s + 2); if ((cas & bq) && !bd[s - 1] && !bd[s - 2] && !bd[s - 3] && bd[s - 4] === (R | c) && !attacked(s - 1, o)) add(s, s - 2); } }
  }
  return out;
}
function make(m) {
  const p = bd[m.f], c = p & 24, u = { m, p, x: bd[m.t], cas, ep, side }; const cs = m.e ? m.t + (c === W ? -16 : 16) : -1; if (cs >= 0) { u.xs = cs; u.xp = bd[cs]; bd[cs] = 0; }
  bd[m.t] = m.pr ? (m.pr | c) : p; bd[m.f] = 0; if ((p & 7) === K) { kings[c] = m.t; if (Math.abs(m.f - m.t) === 2) { const ks = m.t > m.f, a = ks ? m.t + 1 : m.t - 2, b = ks ? m.t - 1 : m.t + 1; bd[b] = bd[a]; bd[a] = 0; u.ra = a; u.rb = b; } cas &= c === W ? 12 : 3; }
  for (const [s, b] of CR) if (m.f === s || m.t === s) cas &= ~b; ep = (p & 7) === P && Math.abs(m.f - m.t) === 32 ? (m.f + m.t) >> 1 : -1; side ^= 24; return u;
}
const CR = [[0, 2], [7, 1], [112, 8], [119, 4]];
function undo(u) { const m = u.m; bd[m.f] = u.p; bd[m.t] = u.x; if (u.xs !== undefined) bd[u.xs] = u.xp; if (u.ra !== undefined) { bd[u.ra] = bd[u.rb]; bd[u.rb] = 0; } if ((u.p & 7) === K) kings[u.p & 24] = m.f; cas = u.cas; ep = u.ep; side = u.side; }
let wantPlayer = -1, hunger = 0;
function evalu() {
  let v = 0, mat = 0; for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = bd[s]; if (p && (p & 7) !== K && (p & 7) !== P) mat += VAL[p & 7]; } const end = mat < 2600;
  for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = bd[s]; if (!p) continue; const k = p & 7, w = (p & 24) === W, i = s64(s), j = w ? i : i ^ 56; let x = (k === K ? 0 : VAL[k]) + (k === K && end ? KEND[j] : PST[k][j]);
    if (k === P) { const r = j >> 3; if (end) x += r * r * 2; } v += w ? x : -x; }
  return side === W ? v : -v;
}
function qs(a, b, d) {
  nodes++; if ((nodes & 1023) === 0 && performance.now() > stopAt) stop = true; if (stop) return 0; const e = evalu(); if (e >= b) return b; if (e > a) a = e; if (d <= 0) return a;
  const ms = gen(true); ms.sort((x, y) => y.sc - x.sc); for (const m of ms) { if (m.cap === K) return 19000; const u = make(m); if (attacked(kings[u.side], u.side ^ 24)) { undo(u); continue; } const v = -qs(-b, -a, d - 1); undo(u); if (stop) return 0; if (v >= b) return b; if (v > a) a = v; } return a;
}
const hist = new Int32Array(128 * 128);
function search(d, a, b, ply) {
  if (d <= 0) return qs(a, b, 5); nodes++; if (stop) return 0; const chk = attacked(kings[side], side ^ 24); if (chk && ply < 6) d++; const ms = gen(false); for (const m of ms) if (!m.sc) m.sc = Math.min(800, hist[m.f * 128 + m.t] >> 4); ms.sort((x, y) => y.sc - x.sc); let any = false;
  for (const m of ms) { if (m.cap === K) return 19000 - ply; const u = make(m); if (attacked(kings[u.side], u.side ^ 24)) { undo(u); continue; } any = true; const v = -search(d - 1, -b, -a, ply + 1); undo(u); if (stop) return 0; if (v >= b) { if (!m.cap) hist[m.f * 128 + m.t] += d * d; return b; } if (v > a) a = v; }
  if (!any) return chk ? -18000 + ply : 0; return a;
}
// player = the square of the player's piece. Black's king never runs from it: a check by the player can only be answered by taking or stepping in between.
function best(o) {
  load(o.fen); nodes = 0; stop = false; stopAt = performance.now() + (o.ms || 400); hist.fill(0); const me = side, op = me ^ 24, lock = new Set((o.lock || []).map(s88)), pl = o.player >= 0 ? s88(o.player) : -1; const ks = kings[me];
  const playerChecks = me === BL && pl >= 0 && attacked(ks, op) && !attacked(ks, op, pl);
  let ms = gen(false).filter(m => !lock.has(m.f) && !lock.has(m.t) && m.cap !== K && !(m.e && lock.has(m.t + (me === W ? -16 : 16))));
  if (o.pinned && !attacked(ks, op)) { const pn = new Set(o.pinned.map(s88)), free = ms.filter(m => !pn.has(m.f)); if (free.length) ms = free; }
  const ok = []; let soft = [];
  for (const m of ms) { const king = (bd[m.f] & 7) === K; if (playerChecks && king) continue; const u = make(m); const bad = attacked(kings[me], op), badOther = bad && attacked(kings[me], op, m.t === pl ? -1 : pl); const gives = me === BL && attacked(kings[W], BL), mates = gives && !escape(); undo(u); m.chk = gives; if (mates) continue; if (!bad) ok.push(m); else if (me === BL && !badOther) soft.push(m); }
  let root = ok.length ? ok : soft; if (!root.length) return null; const answered = ok.length > 0;
  for (const m of root) { m.sc += m.t === pl ? 5000 : 0; m.b = (m.t === pl ? (o.level || 1) * 14 + 30 : 0) - (m.chk ? 90 * (o.checks || 0) * (o.checks || 0) : 0); m.n = Math.random() * 18; } let bestM = root[0]; root.sort((x, y) => y.sc - x.sc);
  if (!answered) { // the player gives check and nothing can stop it: play a useful move anyway, the king stays
    const caps = root.filter(m => m.cap); return pack((caps.length ? caps : root)[Math.floor(Math.random() * (caps.length || root.length))], 0, false); }
  let depthDone = 0; for (let d = 1; d <= 5; d++) { let a = -30000, bm = null; for (const m of root) { const u = make(m); const v = -search(d - 1, -30000, -a + 60, 1) + m.b + m.n; undo(u); if (stop) break; m.v = v; if (v > a) { a = v; bm = m; } } if (stop && !bm) break; if (bm && !stop) { bestM = bm; depthDone = d; } if (stop) break; root.sort((x, y) => y.v - x.v); }
  return pack(bestM, bestM.v || 0, playerChecks, depthDone);
}
function escape() { for (const m of gen(false)) { const u = make(m); const k = attacked(kings[u.side], u.side ^ 24); undo(u); if (!k) return true; } return false; }
const pack = (m, v, answered, d) => ({ from: s64(m.f), to: s64(m.t), promo: m.pr ? 'q' : null, score: Math.round(v), answered: !!answered, depth: d, nodes });
if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined') self.onmessage = e => { let r = null, err = null; try { r = best(e.data); } catch (x) { err = String(x && x.stack || x); } self.postMessage({ id: e.data.id, r, err }); };
export { best };
