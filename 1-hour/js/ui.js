// PASSED PAWN - the interface: everything that is text, icon or menu. One modal stack, one focus, one tooltip. See notes/ui-api.md
import { G, on, emit, sqName, PIECE_NAMES, clamp } from './g.js';
import { icon, key, piecePath } from './icons.js';
import { POWERS, COMBOS, FOE_POWERS } from './powers.js';

const $ = (h, p) => { const t = document.createElement('template'); t.innerHTML = h.trim(); const e = t.content.firstElementChild; if (p) p.append(e); return e; };
const name = t => PIECE_NAMES[t] || '';
const low = t => name(t).toLowerCase();
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const LV = ['', 'One', 'Two', 'Three'];
const KIND = { endgame: 'Endgame', middlegame: 'Middlegame', opening: 'Opening' };
const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else if (k === 'w') e.style.width = v; else e.style.setProperty(k, v); } };
const cls = (e, c, v) => { v = !!v; const k = '_c' + c; if (e[k] !== v) { e[k] = v; e.classList.toggle(c, v); } };

// how each piece fights, in the words of the interface (js/fight has the rest)
export const KITS = {
  p: { move: 'One step forward. Attacks straight ahead and to both sides.', atk: ['Pike', 'Two quick thrusts and a lunge.'], sp: ['En Passant', 'Slip past and cut from behind. Against a blow that is on its way, it hits far harder.'], ds: ['Side Step', 'Nothing hits you on the way. At the last moment, time slows down.'], one: 'Small, quick, stubborn.' },
  n: { move: 'Jumps in an L, over everything.', atk: ['Sabre', 'Two wide cuts and a slam.'], sp: ['The Leap', 'Two ahead, one aside, and down hard on whoever is there.'], ds: ['Gallop', 'A long rush. Nothing hits you on the way.'], one: 'Jumps over trouble and lands on it.' },
  b: { move: 'As far as it likes along the diagonals.', atk: ['Long Bow', 'Shots that carry far. Along a diagonal they go through everything and hit twice as hard.'], sp: ['Fianchetto', 'Jump back into your corner and leave five arrows behind.'], ds: ['Slip', 'Slides along a diagonal. Nothing hits you on the way.'], one: 'A sniper. Keep your distance.' },
  r: { move: 'As far as it likes in straight lines.', atk: ['Battering Ram', 'A wide swing and a slam. Slow, but it breaks any guard.'], sp: ['Open File', 'Run in a straight line and take everything along, into the wall.'], ds: ['Step', 'Short and heavy.'], one: 'A tower that walks.' },
  q: { move: 'As far as she likes, in every direction.', atk: ['Eight Blades', 'Two cuts, and a spin that throws blades.'], sp: ['All Eight Lines', 'Light shoots out along every line at once.'], ds: ['Flash', 'Gone here, there at once.'], one: 'Everything at once.' },
};
const ABOUT = { p: 'Small, quick, with a long pike.', n: 'Leaps at you from afar.', b: 'A sniper. Mostly along the diagonals.', r: 'Slow and heavy. Charges in straight lines.', q: 'Everything at once.' };
const TEMPO = ['Tempo', 'For three seconds everyone but you stands nearly still. It fills up when you hit and when you dodge at the last moment.'];
// what a piece reaches, seen on a small 5x5 board
const REACH = { p: [[2, 1]], n: [[1, 0], [3, 0], [0, 1], [4, 1], [0, 3], [4, 3], [1, 4], [3, 4]], b: [[0, 0], [1, 1], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]], r: [[2, 0], [2, 1], [2, 3], [2, 4], [0, 2], [1, 2], [3, 2], [4, 2]] };
const moveMap = t => { let s = ''; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const h = (REACH[t] || []).some(q => q[0] === x && q[1] === y), me = x === 2 && y === 2; s += `<rect x="${x * 14}" y="${y * 14}" width="13" height="13" fill="${me ? '#f1e9d6' : h ? '#e8c987' : (x + y) % 2 ? '#2c2823' : '#1a1816'}"/>`; } return `<svg viewBox="0 0 69 69" style="width:calc(118*var(--u));height:calc(118*var(--u))">${s}</svg>`; };

class UI {
  constructor() { this.modal = false; this.stack = []; this.moves = []; this.t = 0; this.pops = []; this.items = {}; this.dev = 'kbm'; this.settings = { music: .7, sfx: .9, voice: .9, shake: 1, quality: 'auto', subs: true }; this.last = {}; this.demoN = 0;
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('passedpawn') || '{}')); } catch { } G.settings = this.settings; }

  init() {
    const r = this.root = document.getElementById('ui'); r.innerHTML = '';
    r.append($(`<div id="pops"></div>`), $(`<div id="hurtv"></div>`));
    const h = this.hud = $(`<div id="hud"></div>`, r);
    $(`<div id="inspbg"></div>`, h);
    this.me = $(`<div id="me" class="grp"><div class="form" data-tip="form"></div><div class="rows"><div class="pows"></div><div class="hpline" data-tip="hp"><div class="bar"><i class="lag"></i><i class="fill"></i><i class="sh"></i><div class="tk"></div></div><b></b></div></div></div>`, h);
    this.kit = $(`<div id="kit" class="grp hide">${[['attack', 'sword', ''], ['special', 'star', 'big'], ['dash', 'dash', ''], ['ult', 'hold', '']].map(([a, i, c]) => `<div class="ab ${c}" data-tip="ab:${a}"><div class="ring" data-a="${a}">${icon(i)}${a === 'dash' ? '<div class="pips"></div>' : ''}</div><span class="gl" data-k="${a}"></span></div>`).join('')}<div class="al" data-tip="ally:1"></div></div>`, h);
    this.foe = $(`<div id="foe" class="grp hide"><div class="nm"></div><div class="bar"><i class="lag"></i><i class="fill"></i><i class="sh"></i></div><div class="poise"><i></i></div><div class="ph"></div><div class="cn"></div><div class="uf"><div class="fp"></div><div class="fs" data-tip="foes:1"></div></div></div>`, h);
    this.game = $(`<div id="game" class="grp hide"><canvas width="424" height="424" data-tip="game"></canvas><div class="clk"><i></i></div><div id="sheet"></div></div>`, h);
    this.place = $(`<div id="place" class="grp hide"><div class="dsp"></div><div class="op"></div><div class="lv"></div><div class="goal"></div><div id="mode"></div></div>`, h); this.place.firstElementChild.dataset.tip = 'level:1'; this.place.children[3].dataset.tip = 'goal:1';
    this.fh = $(`<div id="fh" class="grp hide"></div>`, h);
    this.sq = $(`<div id="sq" class="grp plate hide"></div>`, h); this.hintEl = $(`<div id="hint" class="grp"></div>`, h);
    this.comboEl = $(`<div id="combo"><b></b><span>hits</span></div>`, h);
    this.vsEl = $(`<div id="vs"></div>`, r); this.toasts = $(`<div id="toasts"></div>`, r); this.subs = $(`<div id="subs"></div>`, r);
    this.insph = $(`<div id="insph"></div>`, r); this.insp = $(`<div id="insp"></div>`, r); this.tipEl = $(`<div id="tip"></div>`, r);
    this.popEl = r.querySelector('#pops'); this.hurtv = r.querySelector('#hurtv'); this.cv = this.game.querySelector('canvas'); this.cx = this.cv.getContext('2d');
    // pointing at things
    addEventListener('mousemove', e => this._mouse(e)); addEventListener('mouseleave', () => this._tip(null));
    r.addEventListener('click', e => { const s = this.top(); if (!s) return; const it = e.target.closest('[data-i]'); if (it && s.el.contains(it) && s.age > s.lock) this._go(it); });
    on('chessmove', m => this._move(m)); on('powers', () => this._pows()); on('power', () => this._pows()); on('powerfx', p => this._pfx(p)); on('combo', c => this.toast(c.name, { icon: 'combo', sub: c.text, sec: 4.5 }));
    on('contact', () => { const l = G.board && G.board.moves, m = l && l[l.length - 1]; if (m && m.capture) { this.moves.push({ ...m, level: G.run && G.run.level }); this._sheet(true); } }); on('stuck', d => this.toast(d && d.check ? 'Your King is in check' : 'No move for you here', { icon: d && d.check ? 'k' : 'hold', sub: 'Your army moves instead.' })); on('tempo', d => cls(this.root, 'tempo', !(d && d.on === false))); on('newrun', () => { this.moves = []; this.fights = []; }); on('state', s => this._state(s)); on('buzz', () => { cls(this.root, 'bz', true); const w = this.items.device; if (w) this._pfx({ id: 'device', big: 1 }); });
    addEventListener('subtitle', e => { const d = e.detail || {}; this.subtitle(d.who, d.text, d.dur || 2.5); });
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.top() && !e.repeat) this._back(); });
    this._glyphs(); this._pows(); this._apply();
  }
  top() { return this.stack[this.stack.length - 1]; }
  snd(n) { G.audio?.play?.(n, { vol: .6 }); }
  key(a) { return key(a, this.dev); }
  text(s) { return String(s).replace(/\[(\w+)\]/g, (_, a) => this.key(a)); }
  score(won) { let v = { w: 0, l: 0 }; try { v = Object.assign(v, JSON.parse(localStorage.getItem('passedpawn-score') || '{}')); if (won !== undefined && !G.flags.demo && !G.flags.practice && !(G.board && G.board.auto)) { v[won ? 'w' : 'l']++; localStorage.setItem('passedpawn-score', JSON.stringify(v)); } } catch { } return v; }
  save() { try { localStorage.setItem('passedpawn', JSON.stringify(this.settings)); } catch { } this._apply(); }
  _apply() { const s = this.settings; G.audio?.volume?.('music', s.music); G.audio?.volume?.('sfx', s.sfx); G.audio?.volume?.('voice', s.voice); if (this.lastQ !== undefined && s.quality !== this.lastQ && G.gfx?.setQuality) { if (s.quality === 'auto') G.gfx.setQuality(1, true); else G.gfx.setQuality({ high: 0, medium: 1, low: 2 }[s.quality], false); } else if (this.lastQ === undefined && s.quality !== 'auto') setTimeout(() => G.gfx?.setQuality?.({ high: 0, medium: 1, low: 2 }[s.quality], false), 50); this.lastQ = s.quality; emit('settings', s); }

  // ------------------------------------------------------------------ screens: a stack with one focus
  open(el, o = {}) {
    const s = { el, lock: .16, first: 0, ...o, age: 0, foc: null }; el.classList.add('scr'); this.root.append(el); el.offsetWidth; el.classList.add('on');
    this.stack.push(s); this.modal = true; this.root.classList.add('modal'); this._tip(null); this._inspect(false); G.input?.flush?.(); const it = this._list(s); if (it.length) this._focus(it[Math.min(s.first, it.length - 1)], true); return s;
  }
  close(s, slow) { const i = this.stack.indexOf(s); if (i >= 0) this.stack.splice(i, 1); s.el.classList.remove('on'); s.el.style.pointerEvents = 'none'; setTimeout(() => s.el.remove(), slow || 360); G.input?.flush?.(); this._tip(null);
    if (!this.stack.length) setTimeout(() => { if (!this.stack.length) { this.modal = false; this.root.classList.remove('modal'); G.input?.flush?.(); } }, 60); else if (this.top().foc) this._focus(this.top().foc, true); }
  _list(s) { return [...s.el.querySelectorAll('[data-i]')].filter(e => e.offsetParent); }
  _focus(e, quiet) { const s = this.top(); if (!s || !e || !s.el.contains(e) || s.foc === e && !quiet) return; if (s.foc) s.foc.classList.remove('foc'); s.foc = e; e.classList.add('foc'); if (!quiet) this.snd('ui-hover'); s.onFocus?.(e.dataset.i, e); }
  _go(e) { const s = this.top(); if (!s || s.done) return; this._focus(e, true); this.snd('ui-click'); s.pick?.(e.dataset.i, e); }
  _back() { const s = this.top(); if (s && s.back && s.age > s.lock) { this.snd('ui-back'); s.back(); } }
  _nav(d) {
    const s = this.top(); if (!s || !s.foc) return; if (s.adjust && (d === 'left' || d === 'right') && s.adjust(s.foc.dataset.i, d === 'right' ? 1 : -1, s.foc)) { this.snd('ui-hover'); return; }
    const a = s.foc.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let b = null, bd = 1e9;
    for (const e of this._list(s)) { if (e === s.foc) continue; const r = e.getBoundingClientRect(), dx = r.x + r.width / 2 - ax, dy = r.y + r.height / 2 - ay; const m = d === 'left' ? -dx : d === 'right' ? dx : d === 'up' ? -dy : dy, o = (d === 'left' || d === 'right') ? Math.abs(dy) : Math.abs(dx); if (m < 6) continue; const v = m + o * 2.2; if (v < bd) { bd = v; b = e; } }
    if (!b && (d === 'up' || d === 'down')) { const l = this._list(s); const i = l.indexOf(s.foc) + (d === 'down' ? 1 : -1); b = l[(i + l.length) % l.length]; }
    if (b) this._focus(b);
  }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    if (!this.root) return; dt = G.raw || dt || .016; this.t += dt; const I = G.input, s = this.top(), d = I && I.device || 'kbm'; if (d !== this.dev) { this.dev = d; this._glyphs(); if (d === 'pad') this._tip(null); }
    if (s) { s.age += dt; s.tick?.(dt);
      if (I && s.age > s.lock && !s.done) { if (s.any) { if (I.pressed('confirm') || I.pressed('dash') || I.pressed('attack') || I.pressed('pause') || I.pressed('special') || I.pressed('support')) s.any(); }
        else { for (const q of ['up', 'down', 'left', 'right']) if (I.pressed(q)) this._nav(q); for (let n = 1; n < 5; n++) if (I.pressed('slot' + n)) { const e = s.el.querySelector(`[data-n="${n}"]`); if (e) this._go(e); }
          if (I.pressed('confirm') && s.foc) this._go(s.foc); else if (d === 'pad' && I.pressed('cancel')) this._back(); else if (d === 'pad' && I.pressed('pause')) this._back(); else if (I.pressed('info') && s.reroll) s.reroll(); else if (s.again && I.pressed('restart')) s.again(); } }
      if ((G.flags.demo || (G.board && G.board.auto)) && s.demo && !s.done && s.age > (s.demoAt || 1.6)) { s.demo(); } }
    else if (I) {
      if (I.pressed('info')) this._inspect(!this.inspecting);
      else if (this.inspecting) { for (const q of ['up', 'down', 'left', 'right']) if (I.pressed(q)) this._inspNav(q); if (I.pressed('confirm') || I.pressed('cancel') || I.pressed('pause') || I.pressed('dash') || I.pressed('attack')) this._inspect(false); }
      else if (['board', 'fight', 'boss', 'dive'].includes(G.state) && !G.paused && I.pressed('pause')) this.pause();
    }
    this._hud(dt); this._pop(dt); if (this.vsT > 0 && (this.vsT -= dt) <= 0) this.vsEl.classList.remove('on'); if (this.subT > 0 && (this.subT -= dt) <= 0) this.subs.classList.remove('on');
  }
  _glyphs() { for (const e of this.root.querySelectorAll('[data-k]')) e.innerHTML = this.key(e.dataset.k); this._hint(true); if (this.fhText) set(this.fh, 'html', this.text(this.fhText)); this.top()?.glyphs?.(); this.insph.innerHTML = `<span>${this.key('choose')} point at anything</span><span>${this.key('back')} back to the game</span>`; }
  _state({ state, old }) { cls(this.toasts, 'side', state === 'fight' || state === 'boss' || state === 'dive'); if (state !== 'fight' && state !== 'boss') cls(this.root, 'tempo', false); if (state === 'dive') this.mvN = this.moves.length; if (state === 'board' && old === 'rise' && !G.flags.blind) { const l = this.moves.slice(this.mvN || 0).filter(m => m.bg || !m.player).filter(m => !m.player).slice(-5); if (l.length) this.toast('While you fought', { icon: 'board', sub: ['b', 'w'].map(c => [c, l.filter(m => m.color === c)]).filter(x => x[1].length).map(([c, q]) => (c === 'b' ? 'Black: ' : 'White: ') + q.map(m => m.san === 'O-O' || m.san === 'O-O-O' ? 'castled' : `${low(m.piece)} to ${sqName(m.to)}`).join(', ')).join('.  '), sec: 4.5 }); } cls(this.root, 'st-fight', state === 'fight' || state === 'boss' || state === 'dive'); if (state === 'fight' || state === 'boss') { this.last.hero = null; this._fightHint(); } if (state === 'board') this.fights ||= []; this._tip(null); if (this.inspecting) this._inspect(false); this._sheet(); }

  // the first fights, and the first fight as every new piece, say which button does what
  _fightHint() {
    const t = (G.board && G.board.playerType) || 'p', k = KITS[t] || KITS.p, n = (this.fightN = (this.fightN || 0) + 1); this.knows ||= {}; this.fhT = 0; if (G.flags.demo) return; let h = '';
    if (n === 1) h = `<span>[move] move</span><span>[attack] attack</span><span>[dash] dash out of the red</span>`; else if (n === 2) h = `<span>[special] ${k.sp[0]}</span><span>[dash] at the last moment: time slows down</span>`; else if (!this.knows[t]) h = `<span>[attack] ${k.atk[0]}</span><span>[special] ${k.sp[0]}</span>`; if (n !== 1) this.knows[t] = 1;
    if (h) { this.fhText = h; set(this.fh, 'html', this.text(h)); this.fhT = 9; }
  }
  _hud(dt) {
    const st = G.state, run = G.run, f = G.fight, fh = f && f.hud, inF = (st === 'fight' || st === 'boss') && fh, show = !!run && ['board', 'dive', 'fight', 'boss', 'rise'].includes(st) && !this.stack.some(s => s.hideHud);
    cls(this.hud, 'on', show); if (!show) { cls(this.hurtv, 'x', 0); this.hurtv.style.opacity = 0; return; }
    const blind = G.flags.blind, bi = G.board && G.board.info;
    cls(this.place, 'hide', st !== 'board'); cls(this.game, 'hide', st === 'dive' || st === 'rise'); cls(this.kit, 'hide', !inF); cls(this.foe, 'hide', !inF); cls(this.hintEl, 'hide', st !== 'board'); cls(this.me, 'hide', st === 'rise');
    this.cv.style.display = inF && !blind ? '' : 'none'; this.cv.nextElementSibling.style.display = inF ? '' : 'none';
    // you
    const type = (inF && f.hero && f.hero.type) || (G.board && G.board.playerType) || run.type || 'p', form = this.me.firstElementChild;
    if (form._t !== type) { form._t = type; form.innerHTML = icon(type); form.classList.remove('pop'); form.offsetWidth; form.classList.add('pop'); this._kit(type); }
    const hp = inF ? fh.heroHp : run.hp, mx = (inF ? fh.heroMax : run.maxHp) || 100; this._bar(this.me.querySelector('.bar'), hp, mx, inF ? fh.shield : 0, dt, 25);
    set(this.me.querySelector('.hpline b'), 'html', `${Math.max(0, Math.ceil(hp))} <small>/ ${Math.round(mx)}</small>`);
    if (this.last.hp !== undefined && hp < this.last.hp - .5 && inF) this.hv = Math.min(.85, .3 + (this.last.hp - hp) / mx * 2.4); this.last.hp = hp; this.hv = Math.max(0, (this.hv || 0) - dt * 1.7); const lowv = inF && hp / mx < .3 ? .32 + .12 * Math.sin(this.t * 6) : 0; this.hurtv.style.opacity = Math.max(this.hv, lowv).toFixed(3);
    // fight
    if (inF) {
      const cd = clamp(1 - (fh.special ?? 1)), rg = this.kit.querySelectorAll('.ring'), sp = rg[1]; set(sp, '--cd', cd.toFixed(3)); cls(sp, 'cool', cd > .01); if (cd <= .01 && this.last.cd > .01) { sp.classList.remove('ready'); sp.offsetWidth; sp.classList.add('ready'); } this.last.cd = cd;
      const n = Math.floor(fh.dash ?? 0), m = fh.dashMax || 2, pk = n + '/' + m, pp = rg[2].querySelector('.pips'); if (pp._k !== pk) { pp._k = pk; pp.innerHTML = Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); } cls(rg[2], 'cool', n < 1); set(rg[2], '--cd', n < m && fh.dashP !== undefined ? (1 - fh.dashP).toFixed(2) : '0');
      const u = clamp(fh.ult || 0), full = u >= 1 && !fh.ultOn; set(rg[3], '--cd', (1 - u).toFixed(3)); cls(rg[3], 'cool', !full && !fh.ultOn); cls(rg[3], 'full', full); if (full && !this.last.full) { rg[3].classList.remove('ready'); rg[3].offsetWidth; rg[3].classList.add('ready'); } this.last.full = full; this._allies(fh);
      const b = fh.boss, eh = b ? b.hp : fh.enemyHp, em = b ? b.max : fh.enemyMax, nm = b ? `${esc(b.name)}<small>${esc(b.title || '')}</small>` : `${icon((f.enemy && f.enemy.type) || (f.enemies && f.enemies[0] && f.enemies[0].type) || 'p')}${esc(fh.enemyName || 'Black')}`;
      cls(this.foe, 'boss', !!b); set(this.foe.firstElementChild, 'html', nm); this._bar(this.foe.querySelector('.bar'), eh || 0, em || 1, b ? b.shield : fh.enemyShield, dt); const ps = this.foe.querySelector('.poise'); ps.style.display = b || fh.enemyPoise === undefined ? 'none' : ''; set(ps.firstElementChild, 'w', (clamp(fh.enemyPoise || 0) * 100).toFixed(1) + '%');
      const ph = b && b.phases > 1 ? b.phase + '/' + b.phases : ''; const es = fh.enemyStatus || {}, pn = es.poison && es.poison.t > 0 ? es.poison.n : 0, sk = (es.pin > 0 ? 'n' : '') + (es.expose > 0 ? 'x' : '') + (fh.enemyStagger ? 's' : '') + pn; if (this.last.sk !== sk) { this.last.sk = sk; this.foe.querySelector('.cn').innerHTML = (fh.enemyStagger ? '<b class="st">Staggered</b>' : '') + (es.pin > 0 ? `<b style="color:#f0a35e">${icon('pin')}Pinned</b>` : '') + (es.expose > 0 ? `<b>${icon('target')}Exposed</b>` : '') + (pn ? `<b style="color:var(--green)">${icon('poison')}${pn}</b>` : ''); }
      if (this.last.ph !== ph) { this.last.ph = ph; this.foe.querySelector('.ph').innerHTML = b && b.phases > 1 ? Array.from({ length: b.phases }, (_, i) => `<i class="${i >= b.phase - 1 ? 'on' : ''}"></i>`).join('') : ''; }
      const fps = (fh.enemyPowers || f.enemyPowers || (f.enemy && f.enemy.powers) || this.vsPowers || []).filter(p => FOE_POWERS[p]), fk = b ? '' : fps.join(); const fe = this.foe.querySelector('.fp'); if (fe._k !== fk) { fe._k = fk; fe.innerHTML = b ? '' : fps.map(p => `<div class="pw" data-tip="foe:${p}">${icon(FOE_POWERS[p].icon)}</div>`).join(''); }
      const cb = fh.combo || 0; if (cb !== this.last.cb) { this.last.cb = cb; if (cb >= 4) { set(this.comboEl.firstElementChild, 'text', String(cb)); this.comboEl.classList.remove('k'); this.comboEl.offsetWidth; this.comboEl.classList.add('k'); } } cls(this.comboEl, 'on', cb >= 4);
      if ((this.mt = (this.mt || 0) - dt) < 0) { this.mt = .16; if (!blind) this._mini(); for (const id in this.items) { const e = this.items[id], q = e.querySelector('.bd'); set(q, 'text', G.powers.badge(id)); cls(e, 'spent', G.powers.spent(id)); } }
      const bg = G.board && G.board.bg; let c = this.clock || G.board && G.board.clock; if (!c && bg) { if (bg.t > (this.bgMax || 0) || !this.bgSeen) { this.bgMax = Math.max(1, bg.t); } this.bgSeen = bg.t > .05; if (bg.t <= .05) this.bgMax = 0; c = { side: G.board.pos && G.board.pos.turn, t: 1 - bg.t / (this.bgMax || 1) }; } const ck = this.game.querySelector('.clk'); if (c) { cls(ck, 'b', c.side === 'b'); set(ck.firstElementChild, 'w', (clamp(c.t) * 100).toFixed(1) + '%'); }
    } else { this.last.cd = 0; cls(this.comboEl, 'on', false); if ((this.mt = (this.mt || 0) - dt) < 0) { this.mt = .3; for (const id in this.items) { set(this.items[id].querySelector('.bd'), 'text', G.powers.badge(id)); cls(this.items[id], 'spent', G.powers.spent(id)); } } }
    if (this.fhT > 0) this.fhT -= dt; { const v = inF && this.fhT > 0; cls(this.fh, 'hide', !v); cls(this.root, 'fhon', v); }
    if (st === 'board') this._board(bi);
    else cls(this.sq, 'hide', true);
  }
  _bar(b, v, m, sh, dt, tick) {
    const p = clamp(v / Math.max(1, m)) * 100, k = b.children; if (tick) set(b, '--tick', (tick / m * 100).toFixed(2) + '%'); set(k[1], 'w', `calc(${p.toFixed(2)}% - calc(${(p * .06).toFixed(2)}*var(--u)))`);
    b._l = b._l === undefined || b._l < p ? p : (b._w = b._lp !== p ? .35 : (b._w || 0) - dt, b._w > 0 ? b._l : Math.max(p, b._l - dt * 70)); b._lp = p; set(k[0], 'w', `calc(${b._l.toFixed(1)}% - calc(${(b._l * .06).toFixed(2)}*var(--u)))`); set(k[2], 'w', clamp((sh || 0) / m) * 100 + '%'); cls(b, 'low', p < 30 && !!tick);
  }
  // the pieces that reach into the room: yours beside your buttons, theirs under the enemy
  _allies(fh) {
    const A = fh.supports || [], B = fh.foes || [], box = this.kit.querySelector('.al'), fb = this.foe.querySelector('.fs'); const k = A.map(a => a.type).join('') + '|' + this.dev, fk = B.map(a => a.type || a).join('');
    if (box._k !== k) { box._k = k; box.innerHTML = A.length ? A.map(a => `<span class="pc">${icon(a.type || a)}</span>`).join('') + `<span class="gl">${this.key('support')}</span>` : ''; } if (A.length) { const e = box.querySelectorAll('.pc'); A.forEach((a, i) => e[i] && cls(e[i], 'rd', !(a.t > 0))); }
    if (fb._k !== fk) { fb._k = fk; fb.innerHTML = B.map(a => `<span class="pc">${icon(a.type || a)}</span>`).join(''); } if (B.length && fh.foeT !== undefined) cls(fb, 'soon', fh.foeT < 1.4);
  }
  _kit(t) { const k = KITS[t] || KITS.p, ic = { p: ['sword', 'star'], n: ['sword', 'passed'], b: ['target', 'fianchetto'], r: ['berlin', 'dash'], q: ['star', 'smothered'] }[t] || ['sword', 'star']; const r = this.kit.querySelectorAll('.ring'); r[0].innerHTML = icon(ic[0]); r[1].innerHTML = icon(ic[1]); }

  // the line at the bottom and the plate about the square you point at
  _board(bi) {
    const h = bi && bi.hover, ph = bi && bi.phase; let html = '', foe = false;
    const L = (l) => l.map(q => `${low(q.type)} ${sqName(q.sq)}`).join(', ');
    if (h && h.kind === 'blind') html = `${icon('blindfold')}<div><div class="t">Go to ${sqName(h.to)}</div><div class="d"><span>What stood there? What looks at it?</span></div></div>`;
    else if (h && ph === 'choose') {
      const sq = sqName(h.to), dg = h.danger || [], su = h.support || []; foe = h.kind === 'fight';
      const t = h.king ? 'Attack the King' : h.promo ? 'The last row: become the Queen' : foe ? `Attack the ${name(h.enemy)}` : h.kind === 'swap' ? `Castle with the rook on ${sq}` : `Go to ${sq}`; let d = '';
      if (h.power && POWERS[h.power]) d += `<span class="good">${icon(POWERS[h.power].icon)}${G.powers.nameOf(h.power)}</span>`;
      if (foe) { d += dg.length ? `<span class="bad">${icon('shield')}Its friends reach in: ${L(dg)}</span>` : `<span class="good">${icon('shield')}Nobody defends it</span>`; if (su.length) d += `<span class="good">${icon('sword')}Yours reach in: ${L(su)}</span>`; }
      else d += dg.length ? `<span class="bad">${icon('eye')}Attacked by: ${L(dg)}</span>` : `<span class="good">${icon('eye')}Nobody attacks this square</span>`;
      const es = foe && !h.king && G.board.statues && G.board.statues.get(h.to), fp = es ? G.powers.foePowers(h.enemy, G.run.level, es) : []; const ab = foe && !h.king ? `<div class="d"><span>${ABOUT[h.enemy] || ''}</span>${fp.map(p => `<span class="bad">${icon(FOE_POWERS[p].icon)}${FOE_POWERS[p].name}</span>`).join('')}${es && es.wound ? `<span class="good">${icon('sword')}Wounded</span>` : ''}</div>` : ''; html = `${icon(h.king ? 'k' : h.promo ? 'q' : foe ? h.enemy : (G.board.playerType || 'p'))}<div><div class="t">${t}</div><div class="d">${d}</div>${ab}</div>`;
    } else if (bi && ph === 'choose' && bi.check) { foe = true; html = `${icon('k')}<div><div class="t">Your King is in check</div><div class="d"><span>Take the attacker, step in between, or let your army answer.</span></div></div>`; }
    else if (bi && ph === 'choose' && bi.under && bi.under.length) { foe = true; html = `${icon(bi.under[0].type)}<div><div class="t">The ${low(bi.under[0].type)} on ${sqName(bi.under[0].sq)} attacks you</div><div class="d"><span>Move away, strike first, or be ready.</span></div></div>`; }
    if (html) set(this.sq, 'html', html); cls(this.sq, 'hide', !html); cls(this.sq, 'foe', foe); this._hint();
    if (!G.flags.blind && G.board.pos && G.board.pos.b) { const k = G.board.pos.b.indexOf('k'); set(this.place.children[3], 'html', k >= 0 ? `${icon('k')}<span>Get to the King on ${sqName(k)}</span>` : ''); } else set(this.place.children[3], 'html', G.flags.blind ? `${icon('k')}<span>Get to the King</span>` : '');
    const r = G.run; const pk = r.level + '|' + (r.entry && r.entry.fen); if (this.last.pk !== pk) { this.last.pk = pk; const p = this.place.children; p[0].textContent = KIND[r.kind || ['', 'endgame', 'middlegame', 'opening'][r.level]] || ''; p[1].textContent = r.entry ? String(r.entry.opening || '').replace(/ #\d+$/, '') : ''; p[2].innerHTML = [1, 2, 3].map(i => `<i class="${i <= r.level ? 'on' : ''}"></i>`).join(''); p[4].innerHTML = G.flags.demo ? icon('film') + 'Demo' : G.flags.practice ? icon('shield') + 'Practice: you cannot fall' : G.flags.blind ? icon('blindfold') + 'Blindfold' : ''; }
  }
  _hint(force) {
    const bi = G.board && G.board.info, ph = bi && bi.phase; let h = this.hintText;
    if (!h) h = G.flags.demo ? '<span>The game is playing itself</span><span>[pause] menu</span>' : ph === 'choose' || !ph ? `<span>[pick] go there</span><span>[hold] wait, your army moves</span>${G.flags.blind ? '<span>[ult] listen</span>' : ''}<span>[info] what is what</span>` : ph === 'black' || ph === 'think' ? '<span>Black is thinking</span>' : '';
    set(this.hintEl, 'html', this.text(h));
  }
  hint(t) { if (t) t = t.replace(/\[attack\]/g, '[pick]'); this.hintText = t ? t.split(/\s{2,}/).map(x => `<span>${x}</span>`).join('') : null; }

  // ------------------------------------------------------------------ powers in the corner
  _pows() {
    if (!this.me) return; const box = this.me.querySelector('.pows'), P = G.powers; if (!P) return; const linked = new Set(); for (const c of P.combos) for (const n of COMBOS[c].needs) linked.add(n); this.items = {}; box.innerHTML = '';
    for (const { id, level, def } of P.list()) { const e = $(`<div class="pw ${linked.has(id) ? 'linked' : ''}" data-tip="pow:${id}" style="--c:${def.color}">${icon(def.icon)}<span class="bd"></span>${def.max > 1 ? `<span class="lv">${'<i></i>'.repeat(level)}</span>` : ''}</div>`, box); this.items[id] = e; }
  }
  _pfx({ id, big }) { const e = this.items[id]; if (!e) return; e.classList.remove('fx', 'big'); e.offsetWidth; e.classList.add(big ? 'big' : 'fx'); }

  // ------------------------------------------------------------------ the game that goes on
  _move(m) { this.moves.push({ ...m, level: G.run && G.run.level }); this._sheet(true); if (G.state === 'fight' && !G.flags.blind) this._mini(m); this.lastMove = m; }
  _sheet(fresh) {
    if (!this.game) return; const el = this.game.querySelector('#sheet'), lv = G.run && G.run.level, mv = this.moves.filter(m => m.level === lv); let n = (G.run && G.run.entry && G.run.entry.move) || 1; const rows = []; let row = null;
    for (const m of mv) { if (m.no) n = m.no; if (m.color === 'w' || !row) { row = { n: n, w: null, b: null }; rows.push(row); } row[m.color] = m; if (m.color === 'b') { n++; row = null; } }
    const show = rows.slice(G.flags.blind ? -1 : G.state === 'board' ? -9 : -4); const c = (m, k) => m ? `<i class="${k} ${m.player ? 'me' : ''} ${fresh && m === mv[mv.length - 1] ? 'new' : ''}">${esc(m.san)}</i>` : '<i></i>'; el.innerHTML = show.map(r => `<span>${r.n}</span>${c(r.w, 'w')}${c(r.b, 'b')}`).join('');
  }
  _mini() {
    const B = G.board, x = this.cx, q = 53; if (!B || !B.at) return; const lm = this.lastMove; x.clearRect(0, 0, 424, 424); const ps = B.playerSq, now = this.t;
    for (let s = 0; s < 64; s++) { const X = (s & 7) * q, Y = (7 - (s >> 3)) * q, l = ((s & 7) + (s >> 3)) % 2; x.fillStyle = l ? '#5b5145' : '#2b2622'; x.fillRect(X, Y, q, q); if (lm && (lm.from === s || lm.to === s)) { x.fillStyle = lm.color === 'w' ? 'rgba(232,201,135,.42)' : 'rgba(255,106,69,.42)'; x.fillRect(X, Y, q, q); } }
    const fs = (G.fight && G.fight.contact && G.fight.contact.sq) ?? (B.contact && B.contact.sq) ?? ps;
    for (let s = 0; s < 64; s++) { const p = B.at(s); if (!p) continue; const X = (s & 7) * q, Y = (7 - (s >> 3)) * q, me = s === ps; x.save(); x.translate(X + 5, Y + 4); x.scale(1.8, 1.8); x.fillStyle = me ? '#ffe19a' : p.color === 'w' ? '#f4ecda' : '#0b0a0a'; x.strokeStyle = me ? '#6b4a10' : p.color === 'w' ? '#0b0a0a' : '#ff7a55'; x.lineWidth = p.color === 'w' ? .5 : 1; x.stroke(piecePath(p.type)); x.fill(piecePath(p.type)); x.restore(); }
    if (fs !== undefined && fs >= 0) { const X = (fs & 7) * q, Y = (7 - (fs >> 3)) * q; x.strokeStyle = `rgba(255,220,140,${.65 + .35 * Math.sin(now * 5)})`; x.lineWidth = 5; x.strokeRect(X + 2, Y + 2, q - 4, q - 4); }
  }

  // ------------------------------------------------------------------ tooltips, for the mouse and the controller
  _tipHtml(k) {
    const [a, id] = k.split(':'), P = G.powers;
    if (a === 'pow') return this._powTip(id, P.level(id));
    if (a === 'foe') { const f = FOE_POWERS[id]; return `<h3 style="--c:var(--red)">${icon(f.icon)}${f.name}</h3><div class="ln">${icon('skull')}<span>${f.text}</span></div>`; }
    const t = (G.board && G.board.playerType) || (G.run && G.run.type) || 'p', kt = KITS[t] || KITS.p;
    if (a === 'form') return `<h3>${icon(t)}You are a ${low(t)}</h3><div class="ln">${icon('board')}<span>${kt.move}</span></div><div class="ln">${icon('sword')}<span>${kt.one}</span></div><div class="ln">${icon('heart')}<span>${t === 'p' ? 'If you fall as a pawn, the run is over. Reach the last row and you become the queen.' : 'If you fall, you are a pawn again.'}</span></div>`;
    if (a === 'hp') return `<h3>${icon('heart')}Health</h3><div class="ln">${icon('sword')}<span>It carries over from fight to fight. Each line is 25.</span></div>`;
    if (a === 'game') return `<h3>${icon('board')}The game goes on</h3><div class="ln">${icon('hold')}<span>While you fight, both armies keep moving. The gold frame is where you are. Look at it before you come out.</span></div>`;
    if (a === 'level') return `<h3>${icon('board')}Game ${LV[G.run ? G.run.level : 1]} of Three</h3><div class="ln">${icon('board')}<span>A real game, taken over in the middle: first an endgame, then a middlegame, then an opening. Each one has more pieces on the board.</span></div>`;
    if (a === 'goal') return `<h3 style="--c:var(--red)">${icon('k')}The Black King</h3><div class="ln">${icon('sword')}<span>He does not run from you. Move onto his square and beat him to finish this game.</span></div>`;
    if (a === 'ally') return `<h3>${icon('shield')}Your army covers this square<em>${this.key('support')}</em></h3><div class="ln">${icon('sword')}<span>These pieces reach into the room and strike with you. Call them when they are ready.</span></div>`;
    if (a === 'foes') return `<h3 style="--c:var(--red)">${icon('shield')}Their army covers this square</h3><div class="ln">${icon('skull')}<span>These pieces reach into the room. Watch the floor for red.</span></div>`;
    if (a === 'ab' && id === 'ult') return `<h3>${icon('hold')}${TEMPO[0]}<em>${this.key('ult')}</em></h3><div class="ln">${icon('star')}<span>${TEMPO[1]}</span></div>`;
    if (a === 'ab') { const v = id === 'attack' ? kt.atk : id === 'special' ? kt.sp : kt.ds; return `<h3>${icon(id === 'attack' ? 'sword' : id === 'special' ? 'star' : 'dash')}${v[0]}<em>${this.key(id)}</em></h3><div class="ln">${icon('sword')}<span>${v[1]}</span></div>`; }
    return '';
  }
  _powTip(id, l) {
    const d = POWERS[id], P = G.powers; let s = `<h3 style="--c:${d.color}">${icon(d.icon)}${P.nameOf(id, l)}<em>${d.mark}</em></h3>`; if (d.room) s += `<div class="ln">${icon('sword')}<span>${d.room(Math.max(1, l))}</span></div>`; if (d.board) s += `<div class="ln">${icon('board')}<span>${d.board(Math.max(1, l))}</span></div>`;
    for (const c of P.combos) if (COMBOS[c].needs.includes(id)) s += `<div class="ln cb">${icon('combo')}<span>${COMBOS[c].name}, with ${COMBOS[c].needs.filter(n => n !== id).map(n => P.nameOf(n)).join()}: ${COMBOS[c].text}</span></div>`; return s;
  }
  _mouse(e) {
    const s = this.top(); if (s) { const it = e.target.closest && e.target.closest('[data-i]'); if (it && s.el.contains(it) && it !== s.foc) this._focus(it); }
    if (this.inspecting) this._inspect(false, true); const t = e.target.closest && e.target.closest('[data-tip]'); this._tip(t);
  }
  _tip(el) {
    if (el === this.tipOn) return; this.tipOn = el; const T = this.tipEl; if (!T) return; if (!el) { T.classList.remove('on'); return; } const h = this._tipHtml(el.dataset.tip); if (!h) return; T.innerHTML = h; T.classList.add('on');
    const r = el.getBoundingClientRect(), w = T.offsetWidth, H = T.offsetHeight, g = 16; let x = clamp(r.x + r.width / 2 - w / 2, 16, innerWidth - w - 16), y = r.y - H - g; if (y < 12) y = r.bottom + g; if (y + H > innerHeight - 8) { y = clamp(r.y, 12, innerHeight - H - 12); x = r.x - w - g; if (x < 12) x = r.right + g; } T.style.left = x + 'px'; T.style.top = y + 'px';
  }
  // controller (or Tab): the game stops, a frame walks from icon to icon
  _inspect(v, keepPaused) {
    if (v === !!this.inspecting) return; if (v) { if (!['board', 'fight', 'boss'].includes(G.state) || G.paused) return; const l = this._tips(); if (!l.length) return; this.inspecting = l[0]; G.paused = true; this.root.classList.add('inspect'); this._inspTo(l[0]); }
    else { this.inspecting = null; G.paused = false; this.root.classList.remove('inspect'); this._tip(null); G.input?.flush?.(); }
  }
  _tips() { return [...this.hud.querySelectorAll('[data-tip]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest('.hide'); }); }
  _inspTo(e) { this.inspecting = e; const r = e.getBoundingClientRect(), s = this.insp.style; s.left = r.x - 6 + 'px'; s.top = r.y - 6 + 'px'; s.width = r.width + 12 + 'px'; s.height = r.height + 12 + 'px'; this.tipOn = null; this._tip(e); this.snd('ui-hover'); }
  _inspNav(d) { const a = this.inspecting.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let b = null, bd = 1e9; for (const e of this._tips()) { if (e === this.inspecting) continue; const r = e.getBoundingClientRect(), dx = r.x + r.width / 2 - ax, dy = r.y + r.height / 2 - ay, m = d === 'left' ? -dx : d === 'right' ? dx : d === 'up' ? -dy : dy, o = d === 'left' || d === 'right' ? Math.abs(dy) : Math.abs(dx); if (m < 4) continue; const v = m + o * 1.8; if (v < bd) { bd = v; b = e; } } if (b) this._inspTo(b); }

  // ------------------------------------------------------------------ small messages
  toast(t, o = {}) { const e = $(`<div class="toast ${o.tone || ''}">${o.icon ? icon(o.icon) : ''}<div>${esc(t)}${o.sub ? `<br><small>${esc(o.sub)}</small>` : ''}</div></div>`, this.toasts); while (this.toasts.children.length > 3) this.toasts.firstChild.remove(); setTimeout(() => { e.style.opacity = 0; setTimeout(() => e.remove(), 420); }, (o.sec || 2.4) * 1000); }
  subtitle(who, text, sec = 2.5) { if (!text || !this.settings.subs) return; const w = who ? (PIECE_NAMES[who] || who) : ''; this.subs.innerHTML = `${w ? `<b>${esc(w[0].toUpperCase() + w.slice(1))}</b>&ensp;` : ''}${esc(String(text).replace(/\[[^\]]*\]\s*/g, ''))}`; this.subs.classList.add('on'); this.subT = sec + .5; }
  vs(o) {
    this.vsPowers = o.enemyPowers || []; const me = o.attacker === 'hero', A = (l, w) => l && l.length ? `${w} ${l.map(low).join(', ')}` : ''; const fp = this.vsPowers.filter(p => FOE_POWERS[p]).map(p => FOE_POWERS[p].name).join(', ');
    this.vsEl.innerHTML = `<div class="s l"><div><div class="n">${name(o.hero)}</div>${me ? '<div class="m up">You strike first</div>' : ''}<div class="m">${A(o.allies, 'Backed by your')}</div></div>${icon(o.hero)}</div><div class="x">${o.square || ''}</div><div class="s r">${icon(o.enemy)}<div><div class="n">${name(o.enemy)}</div>${me ? '' : '<div class="m up">Strikes first</div>'}<div class="m">${fp}</div><div class="m">${A(o.foes, 'Backed by their')}</div></div></div>`;
    this.vsEl.offsetWidth; this.vsEl.classList.add('on'); this.vsT = 1.9; this.fights?.push(o);
  }
  demote(o) { this.toast('Back to a pawn', { icon: 'p', sub: `The ${low(o.from)} is lost. You are not.`, sec: 3.4, tone: 'red' }); }
  promote() { return new Promise(res => { const el = $(`<div class="card-lv"><div class="n">The last row</div><h1>Queen</h1><div class="rule"></div><div class="o">${KITS.q.move}</div></div>`); el.classList.add('scr'); this.root.append(el); el.offsetWidth; el.classList.add('on'); setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); res(); }, 2600); }); }
  // any piece you point at says what it is, how it moves and how it fights
  hoverPiece(o, x, y) {
    const T = this.tipEl; if (!o) { if (this.pcOn) { this.pcOn = null; if (!this.tipOn) T.classList.remove('on'); } return; } if (this.tipOn || this.stack.length || G.board && G.board.hover >= 0) return this.hoverPiece(null);
    const st = G.board && G.board.statues && G.board.statues.get(typeof o.sq === 'number' ? o.sq : 'abcdefgh'.indexOf(o.sq[0]) + (o.sq.charCodeAt(1) - 49) * 8), w = (st && st.wound) || o.wound, k = o.sq + o.type + o.color;
    if (this.pcOn !== k) { this.pcOn = k; const bl = o.color === 'b', me = !bl && G.board && (o.sq === G.board.playerSq || o.sq === sqName(G.board.playerSq)), mv = o.type === 'k' ? 'One step in any direction.' : (KITS[o.type] || KITS.p).move;
      T.innerHTML = `<h3 style="--c:${bl ? 'var(--red)' : 'var(--gold)'}">${icon(o.type)}${me ? 'You' : (bl ? 'Black ' : 'Your ') + low(o.type)}</h3><div class="ln">${icon('board')}<span>${mv}</span></div>${bl ? `<div class="ln">${icon('sword')}<span>${o.type === 'k' ? 'The end of this game. Beat him.' : ABOUT[o.type]}</span></div>` : me ? '' : `<div class="ln">${icon('shield')}<span>Helps you in fights on every square it covers.</span></div>`}${bl && st && G.powers ? G.powers.foePowers(o.type, G.run.level, st).map(p => `<div class="ln" style="color:var(--red)">${icon(FOE_POWERS[p].icon)}<span>${FOE_POWERS[p].name}: ${FOE_POWERS[p].text}</span></div>`).join('') : ''}${w ? `<div class="ln cb">${icon('sword')}<span>Wounded. It starts the fight with ${Math.round((1 - w) * 100)}% health.</span></div>` : ''}`; }
    T.classList.add('on'); const W = T.offsetWidth, H = T.offsetHeight; let X = x + 26, Y = y - H - 18; if (X + W > innerWidth - 14) X = x - W - 26; if (Y < 14) Y = y + 26; T.style.left = X + 'px'; T.style.top = Y + 'px';
  }
  bossBar(b) { if (G.fight && G.fight.hud) G.fight.hud.boss = b; }

  // numbers in the world
  pop(x, y, z, text, o = {}) { let p = this.pops.find(q => q.t <= 0); if (!p) { if (this.pops.length > 36) p = this.pops[0]; else { p = { el: $('<div class="num"></div>', this.popEl), t: 0 }; this.pops.push(p); } } p.x = x; p.y = y; p.z = z; p.t = p.T = o.kind === 'word' ? 1.3 : .8; p.vx = (Math.random() - .5) * 1.6; p.k = o.kind || 'hit'; p.el.className = 'num ' + p.k; p.el.style.color = o.color || ''; p.el.textContent = typeof text === 'number' ? Math.round(text) : text; }
  _pop(dt) { const c = G.camera; if (!c) return; for (const p of this.pops) { if (p.t <= 0) continue; if (!G.paused) p.t -= dt; const k = 1 - p.t / p.T, e = p.el; if (p.t <= 0) { e.style.opacity = 0; continue; } const v = (this._v ||= c.position.clone()).set(p.x + p.vx * k, p.y + 1.7 * (1 - (1 - k) ** 3), p.z).project(c); const s = k < .12 ? 1.6 - k * 5 : 1; e.style.opacity = k > .6 ? ((1 - k) / .4).toFixed(2) : 1; e.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(2)})`; } }

  // ------------------------------------------------------------------ title
  title() {
    this.stack.slice().forEach(s => this.close(s)); G.paused = false;
    return new Promise(res => {
      const M = [['run', 'play', 'Play', 'Three real games, three kings. You are one pawn.' + (() => { const v = this.score(); return v.w + v.l ? ` So far it stands ${v.w}\u2013${v.l}.` : ''; })()], ['blind', 'blindfold', 'Blindfold', 'See the board once, then never again. Listen, feel, remember.'], ['practice', 'shield', 'Practice', 'The whole game, but you cannot fall.'], ['demo', 'film', 'Watch', 'The game plays itself, from the first move to the last king.'], ['controls', 'pad', 'Controls', 'Keyboard and mouse, or a controller. Change at any time.'], ['settings', 'gear', 'Settings', 'Sound, picture, subtitles.']];
      const el = $(`<div id="title"><h1 class="name">Passed Pawn</h1><div class="any">Press any key</div><div class="menu">${M.map(m => `<button class="btn" data-i="${m[0]}">${icon(m[1])}${m[2]}</button>`).join('')}</div><div class="desc"></div></div>`); const desc = el.querySelector('.desc');
      const s = this.open(el, { lock: .25, any: () => go(), onFocus: i => { desc.textContent = (M.find(m => m[0] === i) || [])[3] || ''; }, pick: i => { if (i === 'controls') return this.controls(); if (i === 'settings') return this.settingsScreen(); s.done = true; this.close(s, 700); res({ mode: i }); }, demoAt: .5, demo: () => { s.done = true; this.close(s, 700); res({ mode: 'demo' }); } });
      const go = () => { if (!s.any) return; s.any = null; s.age = 0; removeEventListener('keydown', kd); removeEventListener('pointerdown', kd); el.classList.add('open'); this.snd('clock-press'); emit('gesture'); G.input?.flush?.(); this._focus(el.querySelector('[data-i]'), true); };
      const kd = e => { if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return; go(); };
      if (!this.seenTitle) { addEventListener('keydown', kd); addEventListener('pointerdown', kd); } else go(); this.seenTitle = true;
    });
  }
  controls() {
    const R = [['On the board'], ['Choose a square', 'choose'], ['Go there, or attack', 'pick'], ['Wait: your army moves instead', 'hold'], ['Look around', 'look'], ['Blindfold: listen', 'ult'], ['In a fight'], ['Move', 'move'], ['Aim', 'aim'], ['Attack', 'attack'], ['Special', 'special'], ['Dash', 'dash'], ['Tempo, when the hourglass glows', 'ult'], ['Call the pieces that cover your square', 'support'], ['Everywhere'], ['What is this icon?', 'info'], ['Menu', 'pause']];
    const el = $(`<div class="dark"><div class="panel"><h2>Controls</h2><div class="ctl">${R.map(r => r.length === 1 ? `<div class="h">${r[0]}</div><div class="h c">${r[0] === 'On the board' ? 'Keyboard, mouse' : ''}</div><div class="h c">${r[0] === 'On the board' ? 'Controller' : ''}</div>` : `<div>${r[0]}</div><div class="c">${key(r[1], 'kbm')}</div><div class="c">${key(r[1], 'pad')}</div>`).join('')}</div><button class="btn" data-i="back" style="margin-top:calc(22*var(--u));display:inline-flex">${icon('back')}Back</button></div></div>`);
    const s = this.open(el, { back: () => this.close(s), pick: () => this.close(s) });
  }
  settingsScreen() {
    const S = this.settings, V = [['music', 'Music'], ['sfx', 'Sounds'], ['voice', 'Voices'], ['shake', 'Camera shake']], Q = ['auto', 'high', 'medium', 'low'];
    const row = () => V.map(([k, n]) => `<button class="btn set" data-i="${k}"><span>${n}</span><span class="sl"><i style="width:${S[k] * 100}%"></i><b style="left:${S[k] * 100}%"></b></span></button>`).join('') + `<button class="btn set" data-i="quality"><span>Picture</span><span class="seg">${Q.map(q => `<span class="${S.quality === q ? 'on' : ''}">${q[0].toUpperCase() + q.slice(1)}</span>`).join('')}</span></button><button class="btn set" data-i="subs"><span>Subtitles</span><span class="seg"><span class="${S.subs ? 'on' : ''}">On</span><span class="${S.subs ? '' : 'on'}">Off</span></span></button>`;
    const el = $(`<div class="dark"><div class="panel" style="width:calc(920*var(--u))"><h2>Settings</h2><div class="rowz">${row()}</div><button class="btn" data-i="back" style="margin-top:calc(22*var(--u));display:inline-flex">${icon('back')}Back</button></div></div>`), box = el.querySelector('.rowz');
    const redo = i => { this.save(); box.innerHTML = row(); s.foc = null; this._focus(el.querySelector(`[data-i="${i}"]`), true); };
    const adj = (i, d) => { if (i === 'back') return false; if (i === 'quality') S.quality = Q[(Q.indexOf(S.quality) + d + 4) % 4]; else if (i === 'subs') S.subs = !S.subs; else S[i] = clamp(Math.round((S[i] + d * .1) * 10) / 10); redo(i); return true; };
    const s = this.open(el, { back: () => this.close(s), adjust: adj, pick: (i) => { if (i === 'back') return this.close(s); if (i === 'quality' || i === 'subs') return adj(i, 1); } });
    el.addEventListener('click', e => { const sl = e.target.closest('.sl'), b = e.target.closest('[data-i]'); if (!sl || !b) return; const r = sl.getBoundingClientRect(); S[b.dataset.i] = clamp(Math.round((e.clientX - r.x) / r.width * 20) / 20); redo(b.dataset.i); });
  }
  pause() {
    if (this.pausing) return this.pausing; G.paused = true; G.audio?.duck?.(true);
    return this.pausing = new Promise(res => {
      const el = $(`<div class="dark"><div class="panel nar"><h2>Adjourned</h2>${[['resume', 'play', 'Continue'], ['controls', 'pad', 'Controls'], ['settings', 'gear', 'Settings'], ['restart', 'again', 'New run'], ['title', 'back', 'Leave']].map(m => `<button class="btn" data-i="${m[0]}">${icon(m[1])}${m[2]}</button>`).join('')}</div></div>`);
      const end = v => { s.done = true; this.close(s); this.pausing = null; G.paused = false; G.audio?.duck?.(false); if (v !== 'resume') emit('menu', v); res(v); };
      const s = this.open(el, { back: () => end('resume'), pick: i => i === 'controls' ? this.controls() : i === 'settings' ? this.settingsScreen() : end(i) });
    });
  }

  // ------------------------------------------------------------------ the start of a level
  levelCard(o) {
    return new Promise(res => {
      const bd = ((o.fen || (G.run && G.run.entry && G.run.entry.fen) || '').split(' ')[0]).replace(/[^a-zA-Z]/g, ''), L = c => 'kqrbnp'.split('').map(t => { const k = c === 'w' ? t.toUpperCase() : t; return [...bd].filter(x => x === k).map(() => icon(t)).join(''); }).join('');
      const el = $(`<div class="card-lv"><div class="n">Game ${LV[o.level] || o.level} of Three</div><h1>${KIND[o.kind] || esc(o.kind)}</h1><div class="rule"></div><div class="o">${esc(o.opening || '')}</div><div class="c"><div>${L('w')}</div><div class="bl">${L('b')}</div></div>${o.level === 1 ? '<div class="go">You are one of the pawns. Get to the Black King.</div>' : ''}</div>`);
      const s = this.open(el, { lock: .7, any: () => end(), tick: () => { if (s.age > 3.4) end(); } }); const end = () => { if (s.done) return; s.done = true; this.close(s, 500); res(); }; el.style.pointerEvents = 'auto'; el.addEventListener('click', () => s.age > .7 && end());
    });
  }

  // ------------------------------------------------------------------ after a win
  choice(o) {
    return new Promise(res => {
      const P = G.powers, can = o.canBecome && KITS[o.enemy]; let offers = o.offers || [], rer = P.canReroll && P.canReroll(); this.demoN++;
      const powCard = (id, n) => { const d = POWERS[id], l = P.level(id) + 1, c = P.completes(id); return `<button class="card" data-i="${id}" data-n="${n}" style="--c:${d.color};animation-delay:${n * .07}s"><span class="no">${this.dev === 'pad' ? '' : key(String(n))}</span><span class="mk">${d.mark}</span><span class="med">${icon(d.icon)}</span><h3>${P.nameOf(id, l)}</h3>${d.max > 1 ? `<span class="lvl">${Array.from({ length: d.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>` : '<span class="lvl"></span>'}${d.room ? `<div class="ln">${icon('sword')}<span>${d.room(l)}</span></div>` : ''}${d.board ? `<div class="ln">${icon('board')}<span>${d.board(l)}</span></div>` : ''}${c ? `<div class="cbx">${icon('combo')}<span>With ${c.needs.filter(x => x !== id).map(x => P.nameOf(x)).join()}: ${c.name}. ${c.text}</span></div>` : ''}</button>`; };
      const k = KITS[o.enemy]; const bec = can ? `<button class="card become" data-i="become" data-n="1"><span class="no">${this.dev === 'pad' ? '' : key('1')}</span><span class="med">${icon(o.enemy)}</span><h3>Become the ${name(o.enemy)}</h3><div style="display:flex;gap:calc(20*var(--u));align-items:center;margin:calc(16*var(--u)) 0 calc(4*var(--u));text-align:left">${moveMap(o.enemy)}<span style="flex:1">${k.move}</span></div><div class="ln">${icon('sword')}<span><b>${k.atk[0]}.</b> ${k.atk[1]}</span></div><div class="ln">${icon('star')}<span><b>${k.sp[0]}.</b> ${k.sp[1]}</span></div></button><div class="or">or</div>` : '';
      const el = $(`<div id="choice" class="dark"><div class="hd"><h2>${o.enemy === 'k' ? 'The King has fallen' : `The ${name(o.enemy)} has fallen`}</h2><p>${can ? `Take its place, or stay a ${low(o.player)} and take a power.` : o.enemy === 'q' ? 'Only the last row makes a queen. Take a power with you.' : 'Take a power with you.'}</p></div><div class="cards"></div><div class="foot"></div></div>`), box = el.querySelector('.cards');
      const draw = () => { box.innerHTML = bec + offers.map((id, i) => powCard(id, i + (can ? 2 : 1))).join(''); }; draw(); const foot = () => { el.querySelector('.foot').innerHTML = `<span>${this.key('choose')} choose</span><span>${this.key('pick')} take it</span>${rer && o.reroll ? `<span>${this.key('info')} adjust the offer</span>` : ''}<span class="mkl"><b>!</b> good</span><span class="mkl"><b>!!</b> brilliant</span><span class="mkl"><b>!?</b> has a price</span>`; }; foot();
      const s = this.open(el, { lock: .75, hideHud: true, glyphs: foot, pick: (i, e) => { if (s.done) return; s.done = true; this.snd(i === 'become' ? 'promote' : 'reward'); for (const c of box.children) c.classList.add(c === e ? 'taken' : 'left'); setTimeout(() => { this.close(s); if (i !== 'become') P.stayed?.(); res(i === 'become' ? { become: true } : { power: i }); }, 480); },
        reroll: () => { if (!rer || !o.reroll) return; rer = false; offers = o.reroll(offers) || offers; draw(); s.foc = null; this._focus(this._list(s)[0], true); foot(); this.snd('ui-click'); },
        demoAt: 1.5, demo: () => { if (!s.dm) { s.dm = 1; const l = this._list(s); s.dt = can && o.player === 'p' && this.demoN % 2 === 1 ? l[0] : l[Math.min(l.length - 1, can ? 1 + (this.demoN % 3) : this.demoN % l.length)]; s.demoAt = 2.1; this._focus(s.dt); } else if (s.age > 3.4) this._go(s.dt); } });
    });
  }

  // ------------------------------------------------------------------ the end, one way or the other
  _end(won, o) {
    const sc = this.score(won);
    return new Promise(res => {
      const r = o.run || G.run || {}, B = G.board, F = this.fights || [], last = F[F.length - 1], P = G.powers, t = r.t0 !== undefined ? Math.max(0, G.time - r.t0) : 0, mm = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      const rows = []; let row = null, lv = 0, n = 1; for (const m of this.moves) { if (m.level !== lv) { lv = m.level; row = null; n = rows.length ? 1 : 1; rows.push({ lv }); } if (m.no) n = m.no; if (m.color === 'w' || !row) { row = { n: n++ }; rows.push(row); } row[m.color] = m; if (m.color === 'b') row = null; }
      const c = m => m ? `<i class="${m.player ? 'me' : ''}">${esc(m.san)}</i>` : '<i></i>'; const mv = rows.slice(-38).map(q => q.lv ? `<span></span><i><b>${KIND[['', 'endgame', 'middlegame', 'opening'][q.lv]]}</b></i><i></i>` : `<span>${q.n}</span>${c(q.w)}${c(q.b)}`).join('');
      const el = $(`<div id="end" class="dark ${won ? 'win' : ''}"><div><div class="res">${won ? '1\u2013<span class="z">0</span>' : '<span class="z">0</span>\u20131'}</div><div class="t">${won ? 'The King has resigned.' : last ? `You fell on ${last.square}, to the ${low(last.enemy)}.` : 'You fell.'}</div><div class="s">${won ? 'One pawn. Three games. All the way through.' : r.level >= 3 ? 'The last game. So close.' : r.level === 2 ? 'The middlegame. It gets crowded from here.' : 'The endgame. Every pawn counts.'}${sc.w + sc.l > 1 && !G.flags.demo ? ` You against Black so far: ${sc.w}\u2013${sc.l}.` : ''}</div><div class="st"><div><b>${r.wins || 0}</b>fights won</div><div><b>${this.moves.filter(m => m.player).length || r.moves || 0}</b>moves</div><div><b>${mm}</b>on the clock</div><div><b>${P.list().length}</b>powers</div></div><div class="pows" style="margin-bottom:calc(30*var(--u));pointer-events:auto">${P.list().map(({ id, def }) => `<div class="pw" data-tip="pow:${id}" style="--c:${def.color}">${icon(def.icon)}</div>`).join('')}</div><button class="btn" data-i="again">${icon('again')}${won ? 'Play again' : 'Set up the pieces again'}<span class="gl" data-k="restart" style="margin-left:auto;font-size:.8em"></span></button><button class="btn" data-i="title">${icon('back')}Leave the board</button></div><div class="paper"><h3><span>Score sheet</span><span>${won ? '1\u20130' : '0\u20131'}</span></h3><div class="mv">${mv}</div></div></div>`);
      for (const e of el.querySelectorAll('[data-k]')) e.innerHTML = this.key(e.dataset.k); const s = this.open(el, { lock: .7, hideHud: true, again: () => this._go(el.querySelector('[data-i="again"]')), pick: i => { if (s.done) return; s.done = true; this.close(s, 600); res(i); }, demoAt: 9, demo: () => this._go(el.querySelector('[data-i="title"]')) });
    });
  }
  over(o = {}) { return this._end(false, o); }
  win(o = {}) { return this._end(true, o); }
}

export const ui = new UI();
export default ui;
