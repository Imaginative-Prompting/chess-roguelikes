// PASSED PAWN - powers: what they are, what they do in a room, what they do on the board, how they combine.
// The fight multiplies by powers.stats and calls powers.emit(event, data) with mutable data. See notes/powers-api.md
import * as THREE from 'three';
import { G, on, emit as gemit, makeRng } from './g.js';

const pct = v => Math.round(v * 100) + '%';
const L = (a, l) => a[Math.min(l, a.length) - 1];

// mark: '!' good   '!!' brilliant (rare)   '!?' interesting (has a price)
// room / board: what the card says, for level l
export const POWERS = {
  enpassant: { name: 'In Passing', mark: '!', max: 3, icon: 'enpassant', color: '#e8c987',
    room: l => `Dash through an enemy to cut it for ${L([24, 38, 54], l)}.`,
    board: () => 'As a pawn, slip diagonally past an enemy beside you. It is wounded as you pass.' },
  luft: { name: 'Luft', mark: '!', max: 2, icon: 'luft', color: '#9fd8e8',
    room: l => `${l > 1 ? 'Two more dashes' : 'One more dash'} before you have to breathe.`,
    board: () => 'As a pawn, you may also step straight back.' },
  zwischenzug: { name: 'Zwischenzug', mark: '!!', max: 1, icon: 'zwischenzug', color: '#c9a6ff',
    room: () => 'Dodge at the last moment: time slows down, and your next hit lands three times as hard.',
    board: () => 'After you win a fight, you move again before Black can answer.' },
  pin: { name: 'Pin', mark: '!', max: 3, icon: 'pin', color: '#f0a35e',
    room: l => `Your special nails enemies to the floor for ${L([1.3, 1.9, 2.5], l)} seconds.`,
    board: () => 'Pieces you attack cannot move away.' },
  fork: { name: 'Fork', mark: '!', max: 3, icon: 'fork', color: '#e8c987',
    room: l => `Every third hit strikes again from the other side, for ${L([14, 22, 32], l)}.`,
    board: () => 'Move so that you attack two pieces at once, and both are wounded.' },
  xray: { name: 'X-Ray', mark: '!!', max: 1, icon: 'xray', color: '#9fd8e8',
    room: () => 'Reach a third further, and strike straight through shields and guards.',
    board: () => 'As a bishop or rook, slide through one piece of your own.' },
  desperado: { name: 'Desperado', mark: '!?', max: 3, icon: 'desperado', color: '#ff7a55',
    room: l => `The closer you are to falling, the harder you hit: up to +${L([70, 110, 150], l)}%.`,
    board: () => 'A piece that attacks you finds you ready. It has no advantage.' },
  fianchetto: { name: 'Long Diagonal', mark: '!', max: 3, icon: 'fianchetto', color: '#c9a6ff',
    room: l => `Every ${L([5, 4, 3], l)} seconds a bolt flies in from the corner, down the long diagonal, for ${L([40, 50, 60], l)}.` },
  poison: { name: 'Poisoned Pawn', mark: '!', max: 3, icon: 'poison', color: '#8fd66b',
    room: l => `Your hits poison. It adds up, to ${L([3, 5, 8], l)} doses at once.`,
    board: () => 'A piece that comes to take you starts the fight wounded.' },
  hedgehog: { name: 'Hedgehog', mark: '!', max: 3, icon: 'hedgehog', color: '#d8b38a',
    room: l => `Whoever hits you takes ${L([22, 36, 52], l)} back and is thrown off.` },
  alekhine: { name: 'Alekhine\u2019s Gun', mark: '!!', max: 2, icon: 'gun', color: '#ff9f5a',
    room: l => `Your special is followed by ${l > 1 ? 'four' : 'two'} more shots, one behind the other, down the same line.` },
  mirrored: { name: 'Mirrored Glasses', mark: '!', max: 1, icon: 'glasses', color: '#bfe3f2',
    room: () => 'Swing at a shot and it flies back to whoever fired it, twice as strong.' },
  yogurt: { name: 'Blueberry Yogurt', mark: '!', max: 3, icon: 'yogurt', color: '#a99bff',
    room: l => `Once in each fight, when you drop below half, somebody brings you one. It heals ${L([25, 40, 55], l)}.` },
  device: { name: 'Small Device', mark: '!!', max: 1, icon: 'device', color: '#e8c987',
    room: () => 'It buzzes just before a blow lands. Perfect dodges are much easier.',
    board: () => 'It buzzes when you are about to make a strong move.' },
  turk: { name: 'The Turk', mark: '!!', max: 2, icon: 'turk', color: '#d8a35e',
    room: l => `A cabinet stands in the room. It hits whoever comes near for ${L([28, 44], l)}. Do not ask how it works.` },
  scholars: { name: 'Scholar\u2019s Mate', mark: '!', max: 3, icon: 'scholar', color: '#f2d06b',
    room: l => `Your first four hits in every fight do ${L(['double', 'two and a half times the', 'triple'], l)} damage.` },
  fifty: { name: 'Fifty-Move Rule', mark: '!!', max: 1, icon: 'fifty', color: '#efe6d2',
    room: () => 'Every fiftieth hit takes away half of all the health the enemy has left.' },
  blitz: { name: 'Rapid', names: ['Rapid', 'Blitz', 'Bullet'], mark: '!', max: 3, icon: 'blitz', color: '#ffd35a',
    room: l => `You strike ${L([14, 26, 40], l)}% faster.`,
    board: l => `While you fight, Black needs ${L([15, 25, 35], l)}% longer for every move.` },
  increment: { name: 'Increment', mark: '!', max: 3, icon: 'increment', color: '#9fd8e8',
    room: l => `Every hit gives you time back: your special returns ${L([5, 8, 11], l)}% sooner.` },
  zeitnot: { name: 'Zeitnot', mark: '!!', max: 1, icon: 'zeitnot', color: '#ff7a55',
    room: () => 'Below a third of your health, time runs slower for everyone but you.' },
  berlin: { name: 'Berlin Wall', mark: '!', max: 3, icon: 'berlin', color: '#c4c9d0',
    room: l => `Every fight begins behind a wall that takes ${L([22, 36, 50], l)} damage for you.` },
  castling: { name: 'Castling', mark: '!!', max: 1, icon: 'castling', color: '#e8c987',
    room: () => 'The first time you drop below half, a rook stands around you. Nothing hurts you for 3 seconds.',
    board: () => 'Once in each level, change places with one of your rooks.' },
  adjourn: { name: 'Sealed Move', mark: '!!', max: 1, icon: 'envelope', color: '#efe6d2',
    room: () => 'Once in each level, when you would fall, the game is adjourned. You come back with 40% health.' },
  jadoube: { name: 'J\u2019adoube', mark: '!', max: 2, icon: 'hand', color: '#efe6d2',
    room: l => `${L([12, 22], l)}% of your hits land just right, for double damage.`,
    board: () => 'After each win you may adjust the offer, once.' },
  smothered: { name: 'Smothered Mate', mark: '!', max: 3, icon: 'smothered', color: '#f0a35e',
    room: l => `Enemies with their back to a wall take ${L([40, 60, 85], l)}% more damage.` },
  greek: { name: 'Greek Gift', mark: '!?', max: 3, icon: 'gift', color: '#ff9f5a',
    room: l => `You begin every fight by giving up 8 health. The enemy loses ${L([22, 30, 38], l)}% of its own.` },
  brilliancy: { name: 'Brilliancy Prize', mark: '!!', max: 1, icon: 'brilliancy', color: '#6fd6d0',
    room: () => 'Win a fight without being hit: +8 health and +6% damage, for the rest of the run.' },
  underpromotion: { name: 'Underpromotion', mark: '!!', max: 1, icon: 'underpromotion', color: '#e8c987',
    room: () => 'Every time you stay what you are instead of becoming more: +7% damage.' },
  prophylaxis: { name: 'Prophylaxis', mark: '!', max: 3, icon: 'eye', color: '#9fd8e8',
    room: l => `You see every attack coming ${L([18, 32, 46], l)}% earlier.`,
    board: () => 'You see what Black is going to play next.' },
  bongcloud: { name: 'Bongcloud', mark: '!?', max: 1, icon: 'cloud', color: '#f2b8d0',
    room: () => '25% more damage. 20 less health. No regrets.',
    board: () => 'Walk like a king: one step in any direction, whatever you are.' },
  dragon: { name: 'Dragon Variation', mark: '!!', max: 2, icon: 'dragon', color: '#ff7a55',
    room: l => `The last blow of your combination breathes fire, for ${L([30, 48], l)}.` },
  isolani: { name: 'Isolani', mark: '!', max: 3, icon: 'isolani', color: '#efe6d2',
    room: l => `+${L([28, 44, 60], l)}% damage while none of your army covers the square.` },
  overprotection: { name: 'Overprotection', mark: '!', max: 2, icon: 'overprotection', color: '#e8c987',
    room: l => `Pieces that cover your square strike ${L(['twice', 'three times'], l)} as often, and you take ${L([10, 18], l)}% less damage for each of them.` },
  passed: { name: 'Passed Pawn', mark: '!', max: 2, icon: 'passed', color: '#ffe9b0',
    room: l => `You move ${L([16, 28], l)}% faster.`,
    board: () => 'As a pawn, you may always go two squares.' },
  hippo: { name: 'Hippopotamus', mark: '!', max: 3, icon: 'hippo', color: '#b7a99a',
    room: l => `+${L([25, 50, 75], l)} health. A little slower. It is a hippopotamus.` },
  immortal: { name: 'The Immortal', mark: '!!', max: 1, icon: 'immortal', color: '#ffe9b0',
    room: () => '+7% damage for every one of your own pieces that falls in this level.' },
};
for (const k in POWERS) POWERS[k].id = k;

// two powers that together are more than two
export const COMBOS = {
  philidor: { name: 'Philidor\u2019s Legacy', needs: ['pin', 'smothered'], text: 'Pinned against a wall and under a third of its health, an enemy is finished at once.' },
  windmill: { name: 'Windmill', needs: ['enpassant', 'zwischenzug'], text: 'Every cut in passing gives you the dash back.' },
  poisonhog: { name: 'Do Not Touch', needs: ['poison', 'hedgehog'], text: 'Whoever hits you gets every dose of poison at once.' },
  flagfall: { name: 'Flag Fall', needs: ['blitz', 'fifty'], text: 'You no longer need fifty. Twenty-five will do.' },
  longdiag: { name: 'Perpetual', needs: ['fianchetto', 'mirrored'], text: 'Every bolt turns round at the wall and comes back.' },
  swindle: { name: 'Swindle', needs: ['desperado', 'adjourn'], text: 'After the adjournment you do triple damage for 8 seconds.' },
  battery: { name: 'Battery', needs: ['alekhine', 'xray'], text: 'The shots down the line hit twice as hard.' },
  yugoslav: { name: 'Yugoslav Attack', needs: ['dragon', 'poison'], text: 'Fire sets off all the poison in an enemy at once.' },
  centaur: { name: 'Centaur', needs: ['device', 'prophylaxis'], text: 'Half human, half machine: +25% damage, +10% speed.' },
  fortress: { name: 'Fortress', needs: ['berlin', 'castling'], text: 'Every four seconds without being hit, the wall grows back a little.' },
  miniature: { name: 'Miniature', needs: ['scholars', 'greek'], text: 'Win in under 15 seconds and heal 25.' },
  hanging: { name: 'Hanging Pieces', needs: ['fork', 'jadoube'], text: 'The second strike of the fork always lands just right.' },
};
for (const k in COMBOS) COMBOS[k].id = k;

// what enemy pieces can have (the fight reads the ids, the interface explains them)
export const FOE_POWERS = {
  blitz: { name: 'Blitz Player', icon: 'blitz', text: 'Attacks a quarter faster.' },
  berlin: { name: 'Berlin Wall', icon: 'berlin', text: 'Starts behind a wall. Break it, and the enemy reels.' },
  poison: { name: 'Poisoned', icon: 'poison', text: 'Its blows poison you. It leaves a cloud when it falls.' },
  hedgehog: { name: 'Hedgehog', icon: 'hedgehog', text: 'Bristles after a few hits in a row. Step back in time.' },
  desperado: { name: 'Desperado', icon: 'desperado', text: 'Below half its health it gets faster and hits harder.' },
  zeitnot: { name: 'Zeitnot', icon: 'zeitnot', text: 'Leaves you less time to see its attacks coming.' },
  fianchetto: { name: 'Long Diagonal', icon: 'fianchetto', text: 'Bolts fly in from all four corners.' },
  overprotection: { name: 'Overprotected', icon: 'overprotection', text: 'Its friends strike more often.' },
  hippo: { name: 'Hippopotamus', icon: 'hippo', text: 'Much more health.' },
};

const BASE = () => ({ dmg: 1, atkSpeed: 1, moveSpeed: 1, range: 1, heavy: 1, specialCd: 1, dashAdd: 0, dashCd: 1, maxHpAdd: 0, crit: 0, critMult: 2,
  knock: 1, taken: 1, windup: 1, allyRate: 1, perfect: 0, xray: 0, foeSpeed: 1, blackClock: 1 });

class Powers {
  constructor() { this.POWERS = POWERS; this.COMBOS = COMBOS; this.FOE = FOE_POWERS; this.reset(1); on('chessmove', m => this._chess(m)); }

  reset(seed = 1) {
    this.seed = seed; this.rngF = null;
    this.owned = new Map(); this.order = []; this.combos = new Set(); this.rng = makeRng((seed ^ 0x5bd1e995) >>> 0);
    this.count_ = { fifty: 0, brilliancy: 0, under: 0, fallen: 0 }; this.used_ = {}; this.f = null; this.fs = {}; this.stats = BASE(); this.recompute();
  }
  newLevel() { this.used_ = {}; this.count_.fallen = 0; this.recompute(); gemit('powers', this); }
  has(id) { return this.owned.has(id); }
  level(id) { return this.owned.get(id) || 0; }
  count(id) { return this.level(id); }
  combo(id) { return this.combos.has(id); }
  list() { return this.order.map(id => ({ id, level: this.level(id), def: POWERS[id] })); }
  nameOf(id, l) { const d = POWERS[id]; return d.names ? d.names[Math.max(0, (l || this.level(id) || 1) - 1)] : d.name; }

  add(id) {
    const d = POWERS[id]; if (!d) return null;
    const l = Math.min(d.max, this.level(id) + 1); this.owned.set(id, l); if (!this.order.includes(id)) this.order.push(id);
    let combo = null;
    for (const c of Object.values(COMBOS)) if (!this.combos.has(c.id) && c.needs.every(n => this.has(n))) { this.combos.add(c.id); combo = c; }
    this.recompute(); gemit('power', { id, level: l }); if (combo) gemit('combo', { id: combo.id, name: combo.name, text: combo.text, needs: combo.needs });
    gemit('powers', this);
    return { id, level: l, combo };
  }
  // which combination would this power complete?
  completes(id) { if (this.has(id)) return null; return Object.values(COMBOS).find(c => c.needs.includes(id) && c.needs.every(n => n === id || this.has(n))) || null; }

  // three different offers; a power that completes a combination comes up more often
  offer(n = 3, ctx = {}) {
    const bag = [];
    for (const d of Object.values(POWERS)) {
      const l = this.level(d.id); if (l >= d.max || (ctx.not && ctx.not.includes(d.id))) continue;
      let w = d.mark === '!' ? 10 : d.mark === '!?' ? 6 : 5;
      if (l) w *= 1.25; if (this.completes(d.id)) w *= 2.6;
      if (ctx.enemy === 'b' && (d.id === 'mirrored' || d.id === 'fianchetto')) w *= 1.8;
      if (ctx.enemy === 'r' && (d.id === 'castling' || d.id === 'berlin' || d.id === 'alekhine')) w *= 1.6;
      if (ctx.enemy === 'n' && (d.id === 'fork' || d.id === 'smothered')) w *= 1.8;
      if (ctx.enemy === 'p' && (d.id === 'enpassant' || d.id === 'passed' || d.id === 'isolani' || d.id === 'poison')) w *= 1.6;
      bag.push([d.id, w]);
    }
    const out = [];
    while (out.length < n && bag.length) {
      let sum = 0; for (const b of bag) sum += b[1];
      let r = this.rng() * sum, i = 0; while (i < bag.length - 1 && (r -= bag[i][1]) > 0) i++;
      out.push(bag[i][0]); bag.splice(i, 1);
    }
    return out;
  }
  // what an enemy piece brings along; more of it the deeper you are
  // it belongs to the piece (its statue), so you can see it on the board before you choose the fight
  foePowers(type, level = 1, st) {
    st = st || (G.state === 'dive' && G.board && G.board.pair && G.board.pair.enemy) || null; if (!st) return []; if (st.foe && st.foeL === level && st.foeT === type) return st.foe;
    const by = { p: ['poison', 'hedgehog', 'blitz', 'desperado'], n: ['blitz', 'desperado', 'hippo', 'zeitnot'], b: ['fianchetto', 'poison', 'zeitnot', 'overprotection'], r: ['berlin', 'hedgehog', 'overprotection', 'desperado'], q: ['blitz', 'fianchetto', 'berlin'], k: [] }[type] || [];
    const r = this.rngF || (this.rngF = makeRng((this.seed ^ 0x2545f491) >>> 0)), n = level === 1 ? (r() < .35 ? 1 : 0) : level === 2 ? (r() < .75 ? 1 : 0) : r() < .4 ? 2 : 1; st.foeL = level; st.foeT = type; return st.foe = r.shuffle(by).slice(0, n);
  }
  stayed() { if (this.has('underpromotion')) { this.count_.under++; this.recompute(); gemit('powers', this); } }

  recompute() {
    const s = BASE(), l = id => this.level(id);
    if (l('luft')) { s.dashAdd += l('luft'); }
    if (l('xray')) { s.range *= 1.33; s.xray = 1; }
    if (l('blitz')) { s.atkSpeed *= 1 + L([.14, .26, .40], l('blitz')); s.blackClock *= 1 + L([.15, .25, .35], l('blitz')); }
    if (l('jadoube')) s.crit += L([.12, .22], l('jadoube'));
    if (l('prophylaxis')) s.windup *= 1 + L([.18, .32, .46], l('prophylaxis'));
    if (l('device')) s.perfect += .12;
    if (l('bongcloud')) { s.dmg *= 1.25; s.maxHpAdd -= 20; }
    if (l('passed')) s.moveSpeed *= 1 + L([.16, .28], l('passed'));
    if (l('hippo')) { s.maxHpAdd += 25 * l('hippo'); s.moveSpeed *= 1 - .04 * l('hippo'); }
    if (l('overprotection')) s.allyRate *= L([2, 3], l('overprotection'));
    if (l('brilliancy')) { s.maxHpAdd += 8 * this.count_.brilliancy; s.dmg *= 1 + .06 * this.count_.brilliancy; }
    if (l('underpromotion')) s.dmg *= 1 + .07 * this.count_.under;
    if (l('immortal')) s.dmg *= 1 + .07 * this.count_.fallen;
    if (this.combo('centaur')) { s.dmg *= 1.25; s.moveSpeed *= 1.1; s.atkSpeed *= 1.1; }
    const f = this.f; // things that depend on the fight that is on
    if (f) {
      const h = f.hero, sup = (f.support && f.support.hero) || f.allies || [];
      if (l('isolani') && !sup.length) s.dmg *= 1 + L([.28, .44, .60], l('isolani'));
      if (l('overprotection')) s.taken *= Math.pow(1 - L([.10, .18], l('overprotection')), sup.length);
      if (h) { const low = 1 - Math.max(0, h.hp) / Math.max(1, h.maxHp);
        if (l('desperado')) s.dmg *= 1 + L([.7, 1.1, 1.5], l('desperado')) * Math.min(1, low * 1.15);
        if (l('zeitnot') && low > .667) { s.foeSpeed *= .62; s.windup *= 1.3; } }
      if (this.fs.swindle > 0) s.dmg *= 3;
    }
    Object.assign(this.stats, s); return this.stats;
  }

  // small number or word on the icon, for the interface
  badge(id) {
    const c = this.count_;
    if (id === 'fifty') return String((this.combo('flagfall') ? 25 : 50) - c.fifty);
    if (id === 'brilliancy') return c.brilliancy ? '+' + c.brilliancy : '';
    if (id === 'underpromotion') return c.under ? '+' + c.under : '';
    if (id === 'immortal') return c.fallen ? '+' + c.fallen : '';
    if (id === 'scholars' && this.f) return String(Math.max(0, 4 - (this.fs.hits || 0)));
    return '';
  }
  spent(id) { return !!this.used_[id] || (this.f && ((id === 'yogurt' && this.fs.yogurt) || (id === 'castling' && this.fs.castled) || (id === 'scholars' && this.fs.hits >= 4))); }
  flash(id, big) { gemit('powerfx', { id, big: !!big }); }

  // ------------------------------------------------------------------ the room
  emit(ev, d) { try { const h = this['on_' + ev]; if (h) h.call(this, d); } catch (e) { console.error('power ' + ev, e); } return d; }
  hook(ev, d) { return this.emit(ev, d); }
  _hurt(f, t, dmg, o = {}) { if (t && t.hp > 0 && f.hurt) f.hurt(t, dmg, { proc: true, kind: 'power', ...o }); }

  on_fightstart(d) {
    const f = this.f = d.f; this.fs = { hits: 0, third: 0, t: 0, fia: 2.2, turk: 1.6, wall: 0, clean: 0 }; this.recompute();
    const c = G.contact || {}, main = f.enemies && f.enemies[0]; if (main && !main.boss && c.sq !== undefined) {      // wounds from the board
      let w = this._wound(c); if (c.by === 'enemy' && this.has('poison')) { w = Math.max(w, .3); this.flash('poison', 1); }
      if (w > 0) { main.hp = Math.max(1, Math.round(main.maxHp * (1 - w))); G.ui?.toast?.('Already wounded', { icon: c.by === 'enemy' && this.has('poison') ? 'poison' : 'sword', sec: 1.8 }); }
      if (c.by === 'enemy' && this.has('desperado')) { for (const e of f.enemies) e.rush = false; this.flash('desperado', 1); }
    }
    if (this.has('berlin')) f.shield?.(L([22, 36, 50], this.level('berlin')));
    if (this.has('greek')) this.fs.greek = .9;
    if (this.has('turk')) this._cabinet(f);
  }
  on_tick(d) {
    const f = d.f, dt = d.dt, s = this.fs, h = f.hero; if (!h) return; s.t += dt; s.clean += dt;
    if ((s.rc = (s.rc || 0) + dt) > .2) { s.rc = 0; this.recompute(); }
    if (s.swindle > 0) s.swindle -= dt;
    if (s.greek > 0 && (s.greek -= dt) <= 0) { const p = L([.22, .30, .38], this.level('greek'));
      if (h.hp > 9) { h.hp -= 8; }
      for (const e of f.enemies || []) if (e.hp > 0) { this._hurt(f, e, (e.boss ? .07 : p) * e.hp, { color: '#ff9f5a' }); f.shock?.(e.x, e.z, { r: 4, color: 0xff9f5a }); f.burst?.(e.x, 1.4, e.z, { color: 0xff9f5a, n: 40, speed: 9 }); }
      f.shake?.(.5); f.hitstop?.(.08); G.audio?.play?.('explode', { x: h.x, z: h.z }); this.flash('greek', 1); }
    if (this.has('fianchetto') && (s.fia -= dt) <= 0) { s.fia = L([5, 4, 3], this.level('fianchetto')); this._fianchetto(f); }
    if (this.combo('fortress') && s.clean > 4) { s.clean = 0; f.shield?.(10); }
    if (this.has('turk') && s.cab) this._turk(f, dt);
    if (s.yog > 0 && (s.yog -= dt) <= 0) { const n = L([25, 40, 55], this.level('yogurt')); f.heal?.(n); f.burst?.(h.x, 1.5, h.z, { color: 0xa99bff, n: 26, speed: 4 }); G.audio?.play?.('reward', { vol: .7 }); this.flash('yogurt', 1); }
    if (s.gun && s.gun.length) { s.gt -= dt; if (s.gt <= 0) { s.gt = .13; const g = s.gun.shift(); this._gunShot(f, g); } }
    if (s.fires && s.fires.length) for (const q of s.fires) q.t -= dt;
  }
  on_swing(d) {
    const f = d.f;
    if (this.has('mirrored')) { const n = f.reflect ? f.reflect(d.x, d.z, 4.2 * this.stats.range, d.angle, 2.4, 2) : this._reflect(f, d); if (n) { this.flash('mirrored'); f.hitstop?.(.05); G.audio?.play?.('parry', { x: d.x, z: d.z }); } }
    if (d.kind === 'special') { this._lastAngle = d.angle; if (this.has('alekhine')) { const n = this.level('alekhine') > 1 ? 4 : 2; this.fs.gun = Array.from({ length: n }, () => ({ a: d.angle })); this.fs.gt = .16; this.flash('alekhine'); } }
    if (this.has('dragon') && d.kind !== 'special' && d.last) this._breathe(f, d);
  }
  on_beforehit(d) {
    const f = d.f, t = d.target, s = this.fs;
    if (this.has('scholars') && s.hits < 4 && d.kind !== 'power') { d.dmg *= L([2, 2.5, 3], this.level('scholars')); if (s.hits === 0) this.flash('scholars'); }
    if (this.has('smothered') && this._atWall(f, t)) { d.dmg *= 1 + L([.40, .60, .85], this.level('smothered')); d.wall = true; }
    if (s.zz) { s.zz = false; d.dmg *= 3; d.crit = true; f.hitstop?.(.09); f.shake?.(.45); this.flash('zwischenzug', 1); }
  }
  on_hit(d) {
    const f = d.f, t = d.target, s = this.fs, c = this.count_; if (!t) return; s.hits++;
    if (this.has('pin') && d.kind === 'special' && !t.boss) { f.status?.(t, 'pin', L([1.3, 1.9, 2.5], this.level('pin'))); this.flash('pin'); }
    else if (this.has('pin') && d.kind === 'special') f.status?.(t, 'expose', 1.6);
    if (this.has('poison')) { const mx = L([3, 5, 8], this.level('poison')); const n = t.status && t.status.poison ? t.status.poison.n || 0 : 0; if (n < mx) f.status?.(t, 'poison', 4, 1); else f.status?.(t, 'poison', 4, 0); }
    if (this.has('fork') && ++s.third >= 3) { s.third = 0; let dm = L([14, 22, 32], this.level('fork')); if (this.combo('hanging')) dm *= 2;
      const h = f.hero, a = Math.atan2(t.x - h.x, t.z - h.z); f.burst?.(t.x, 1.3, t.z, { color: 0xffe2a0, n: 14, speed: 8 });
      this._hurt(f, t, dm * this.stats.dmg, { color: '#ffe2a0', kx: -Math.sin(a) * 2, kz: -Math.cos(a) * 2 });
      for (const e of f.enemies || []) if (e !== t && e.hp > 0 && Math.hypot(e.x - t.x, e.z - t.z) < 7) this._hurt(f, e, dm * this.stats.dmg, { color: '#ffe2a0' });
      this.flash('fork'); }
    if (this.has('increment')) f.resetSpecial?.(L([.05, .08, .11], this.level('increment')));
    if (this.has('fifty') && t.hp > 0) { c.fifty++; if (c.fifty >= (this.combo('flagfall') ? 25 : 50)) { c.fifty = 0; this._hurt(f, t, t.boss ? Math.min(t.hp * .5, t.maxHp * .10) : t.hp * .5, { color: '#ffffff' }); f.shock?.(t.x, t.z, { r: 6, color: 0xffffff }); f.slowmo?.(.3, .5); f.shake?.(.7); G.audio?.play?.('bell', {}); this.flash('fifty', 1); } }
    if (this.combo('philidor') && t.status && t.status.pin > 0 && t.hp > 0 && t.hp < t.maxHp * .34 && !t.boss && this._atWall(f, t)) { this._hurt(f, t, t.hp + 1, { color: '#f0a35e' }); f.slowmo?.(.25, .5); f.shake?.(.6); this.flash('smothered', 1); }
  }
  on_kill() {}
  on_dash(d) { this.fs.cut = new Set(); }
  on_dashthrough(d) {
    if (!this.has('enpassant') || !d.target) return; const f = d.f, t = d.target;
    this._hurt(f, t, L([24, 38, 54], this.level('enpassant')) * this.stats.dmg, { color: '#e8c987' }); f.burst?.(t.x, 1.2, t.z, { color: 0xffe2a0, n: 18, speed: 9 }); f.hitstop?.(.04); G.audio?.play?.('swing-light', { x: t.x, z: t.z, rate: 1.3 }); this.flash('enpassant');
    if (this.combo('windmill')) f.resetDash?.();
  }
  on_perfect(d) { const f = d.f; if (this.has('zwischenzug')) { this.fs.zz = true; f.slowmo?.(.32, 1.1); this.flash('zwischenzug'); } }
  on_hurt(d) {
    const f = d.f, s = this.fs, h = f.hero; s.clean = 0;
    if (s.rook > s.t) { d.cancel = true; d.dmg = 0; return; }
    const after = h.hp - d.dmg, half = h.maxHp * .5;
    if (this.has('hedgehog') && d.from && d.from.hp > 0) { const q = d.from, a = Math.atan2(q.x - h.x, q.z - h.z), near = Math.hypot(q.x - h.x, q.z - h.z) < 6;
      this._hurt(f, q, L([22, 36, 52], this.level('hedgehog')) * this.stats.dmg, { color: '#d8b38a', kx: near && !q.boss ? Math.sin(a) * 12 : 0, kz: near && !q.boss ? Math.cos(a) * 12 : 0 }); f.burst?.(h.x, 1, h.z, { color: 0xd8b38a, n: 24, speed: 10 }); this.flash('hedgehog');
      if (this.combo('poisonhog')) f.status?.(q, 'poison', 5, L([3, 5, 8], this.level('poison'))); }
    if (this.has('castling') && !s.castled && after < half) { s.castled = true; s.rook = s.t + 3; f.shock?.(h.x, h.z, { r: 5, color: 0xe8c987 }); f.invulnerable?.(3); G.audio?.play?.('gate-close', { x: h.x, z: h.z }); this.flash('castling', 1); if (after <= 0) { d.dmg = Math.max(0, h.hp - 1); } }
    if (this.has('yogurt') && !s.yogurt && after < half && after > 0) { s.yogurt = true; s.yog = 1.4; }
  }
  on_lethal(d) {
    if (!this.has('adjourn') || this.used_.adjourn) return; const f = d.f, h = f.hero;
    this.used_.adjourn = true; d.cancel = true; h.hp = Math.max(1, Math.round(h.maxHp * .4)); f.slowmo?.(.06, 1.3); f.invulnerable?.(2.2); f.shock?.(h.x, h.z, { r: 9, color: 0xfff2cf }); G.gfx?.flash?.(0xfff2cf, .5); G.audio?.play?.('clock-press', {}); this.flash('adjourn', 1);
    if (this.combo('swindle')) this.fs.swindle = 8; this.recompute();
  }
  on_fightend(d) {
    const s = this.fs, f = d.f || this.f;
    if (d.win && d.hitless && this.has('brilliancy')) { this.count_.brilliancy++; this.flash('brilliancy', 1); }
    if (d.win && this.combo('miniature') && s.t < 15 && f && f.heal) f.heal(25);
    if (s.cab && s.cab.col && f && f.colliders) { const i = f.colliders.indexOf(s.cab.col); if (i >= 0) f.colliders.splice(i, 1); }
    this.f = null; this.fs = {}; this.recompute(); gemit('powers', this);
  }

  _atWall(f, t) { const w = (f.half || 11) - 2.3 - (t.radius || .8); return Math.abs(t.x) > w || Math.abs(t.z) > w; }
  _reflect(f, d) {
    let n = 0; const r = 4.2 * this.stats.range;
    for (const p of f.projectiles || []) { if (p.by === 'hero' || p.dead) continue; const dx = p.x - d.x, dz = p.z - d.z; if (dx * dx + dz * dz > r * r) continue;
      p.by = 'hero'; p.proc = true; if (p.vx !== undefined) { p.vx *= -1.4; p.vz *= -1.4; } if (p.angle !== undefined) p.angle += Math.PI; p.dmg = (p.dmg || 10) * 2; p.life = Math.max(p.life || 0, 1.6); n++; }
    return n;
  }
  _target(f) { let b = null, bd = 1e9; for (const e of f.enemies || []) if (e.hp > 0) { const q = Math.hypot(e.x - f.hero.x, e.z - f.hero.z); if (q < bd) { bd = q; b = e; } } return b; }
  _fianchetto(f) {
    const t = this._target(f); if (!t) return; const H = (f.half || 11) - .6, dmg = L([40, 50, 60], this.level('fianchetto')) * this.stats.dmg;
    // from the corner whose diagonal passes closest to the enemy
    let best = null, bd = 1e9; for (const [cx, cz] of [[-H, H], [H, H], [-H, -H], [H, -H]]) { const a = Math.atan2(t.x - cx, t.z - cz), l = Math.hypot(t.x - cx, t.z - cz); const off = Math.abs(((a * 180 / Math.PI) % 90 + 90) % 90 - 45); const v = off + l * .4; if (v < bd) { bd = v; best = [cx, cz, a]; } }
    const [cx, cz, a] = best; G.audio?.play?.('snipe-shot', { x: cx, z: cz, vol: .5, rate: 1.25 });
    f.projectile?.({ x: cx, z: cz, angle: a, speed: 34, dmg, r: .6, color: 0xc9a6ff, by: 'hero', proc: true, life: 2, bounce: this.combo('longdiag') ? 1 : 0 });
    if (this.combo('longdiag')) f.projectile?.({ x: -cx, z: -cz, angle: Math.atan2(t.x + cx, t.z + cz), speed: 34, dmg, r: .6, color: 0xc9a6ff, by: 'hero', proc: true, life: 2 });
    this.flash('fianchetto');
  }
  _gunShot(f, g) {
    const h = f.hero, dmg = 20 * this.stats.dmg * this.stats.heavy * (this.combo('battery') ? 2 : 1); const a = h.aim !== undefined ? h.aim : g.a;
    f.projectile?.({ x: h.x + Math.sin(a) * 1.2, z: h.z + Math.cos(a) * 1.2, angle: a, speed: 42, dmg, r: .55, color: 0xffb066, by: 'hero', proc: true, life: 1.2, pierce: this.has('xray') });
    f.shake?.(.16); G.audio?.play?.('snipe-shot', { x: h.x, z: h.z, vol: .6, rate: .8 });
  }
  _breathe(f, d) {
    const dm = L([30, 48], this.level('dragon')) * this.stats.dmg, a = d.angle; const h = f.hero;
    f.strike?.({ shape: 'cone', x: h.x, z: h.z, angle: a, r: 7, arc: 1.1, dmg: dm, knock: 4, by: 'hero', proc: true });
    for (let i = 0; i < 6; i++) f.burst?.(h.x + Math.sin(a + (i - 2.5) * .16) * (2 + i * .8), 1, h.z + Math.cos(a + (i - 2.5) * .16) * (2 + i * .8), { color: i % 2 ? 0xff5a22 : 0xffb347, n: 10, speed: 6 });
    f.light?.(h.x + Math.sin(a) * 3, h.z + Math.cos(a) * 3, 0xff6a2a, 90, .35); G.audio?.play?.('explode', { x: h.x, z: h.z, vol: .5, rate: 1.4 }); this.flash('dragon');
    if (this.combo('yugoslav')) for (const e of f.enemies || []) { const st = e.status && e.status.poison; if (st && st.n > 0 && Math.hypot(e.x - h.x, e.z - h.z) < 7.5) { this._hurt(f, e, st.n * 14 * this.stats.dmg, { color: '#8fd66b' }); f.burst?.(e.x, 1.4, e.z, { color: 0x8fd66b, n: 40, speed: 10 }); st.n = 0; st.t = 0; } }
  }
  // a cabinet with a chessboard on it, two doors, one candle and one arm. It stands in the way of both of you
  _cabinet(f) {
    const c = this.fs.cab = { x: -4.8, z: -2.2, cd: 2, a: 0, sw: 0 }; if (!f.group) return;
    const M = (col, r, m, e) => new THREE.MeshStandardMaterial({ color: col, roughness: r, metalness: m, emissive: e || 0, emissiveIntensity: e ? 2.4 : 0 }), wood = M(0x4a2a17, .5, 0), dark = M(0x24130b, .6, 0), brass = M(0xc99a4a, .3, 1), iv = M(0xe8dcc2, .5, 0), ink = M(0x171310, .5, 0), wax = M(0xf1e4c8, .6, 0, 0x201408), fl = M(0xffc070, 1, 0, 0xffa030);
    const g = new THREE.Group(), add = (geo, mat, x, y, z, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, R, h, n = 18) => new THREE.CylinderGeometry(r, R, h, n);
    add(B(2.3, 1.35, 1.35), wood, 0, .8, 0); add(B(2.46, .12, 1.5), dark, 0, .16, 0); add(B(2.5, .1, 1.55), dark, 0, 1.5, 0); for (const x of [-1.08, 1.08]) for (const z of [-.6, .6]) add(new THREE.SphereGeometry(.1, 12, 8), brass, x, .08, z);
    for (const x of [-.56, .56]) { add(B(1, 1.05, .06), dark, x, .82, .7); add(B(.86, .9, .05), wood, x, .82, .74); add(new THREE.SphereGeometry(.05, 10, 8), brass, x * .3, .84, .8); }
    for (let i = 0; i < 64; i++) add(B(.14, .03, .14), ((i & 7) + (i >> 3)) % 2 ? iv : ink, ((i & 7) - 3.5) * .14, 1.57, ((i >> 3) - 3.5) * .14);
    add(C(.09, .1, .34), wax, .95, 1.72, -.4); const flame = add(new THREE.ConeGeometry(.05, .18, 8), fl, .95, 1.98, -.4); flame.castShadow = false;
    const arm = new THREE.Group(); arm.position.set(0, 1.62, -.35); g.add(arm); add(C(.16, .2, .3), brass, 0, .1, 0, arm); const el = new THREE.Group(); el.position.y = .25; arm.add(el); const up = add(C(.09, .11, 1), dark, 0, .45, 0, el); up.rotation.x = 0; const fo = new THREE.Group(); fo.position.y = .95; el.add(fo); add(new THREE.SphereGeometry(.13, 14, 10), brass, 0, 0, 0, fo); const f2 = add(C(.07, .1, 1.1), dark, 0, 0, .5, fo); f2.rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(.17, 14, 10), iv, 0, 0, 1.1, fo);
    g.position.set(c.x, 0, c.z); f.group.add(g); c.obj = g; c.arm = arm; c.el = el; if (f.colliders) { c.col = { x: c.x, z: c.z, hx: 1.25, hz: .8 }; f.colliders.push(c.col); }
  }
  _turk(f, dt) {
    const c = this.fs.cab; c.cd -= dt; c.sw = Math.max(0, c.sw - dt * 2.6); if (c.arm) { const t = this._target(f); if (t) { let da = Math.atan2(t.x - c.x, t.z - c.z) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da)); c.a += da * Math.min(1, dt * 5); } c.arm.rotation.y = c.a; c.el.rotation.x = .15 + Math.sin(c.sw * Math.PI) * 1.05; } if (c.cd > 0) return; const R = 5.2; let any = null;
    for (const e of f.enemies || []) if (e.hp > 0 && Math.hypot(e.x - c.x, e.z - c.z) < R + (e.radius || 0)) any = e; if (!any) return;
    c.cd = 2.4; c.sw = 1; const dm = L([28, 44], this.level('turk')) * this.stats.dmg; f.strike?.({ shape: 'circle', x: any.x, z: any.z, r: 2.2, dmg: dm, knock: 6, by: 'hero', proc: true });
    f.shock?.(any.x, any.z, { r: 3, color: 0xd8a35e }); f.burst?.(any.x, 1, any.z, { color: 0xd8a35e, n: 18, speed: 7 }); G.audio?.play?.('slam', { x: any.x, z: any.z, vol: .6, rate: 1.3 }); this.flash('turk');
  }

  // ------------------------------------------------------------------ the board
  // extra squares the player may go to. at(sq) -> {type,color} | null
  boardMoves(type, sq, board) {
    const out = [], at = s => board.at(s), F = sq & 7, R = sq >> 3, add = (to, power, kind, extra) => { if (!out.some(o => o.to === to)) out.push({ to, power, kind, ...extra }); };
    const inb = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
    if (type === 'p') {
      if (this.has('enpassant')) for (const d of [-1, 1]) if (inb(F + d, R + 1)) { const side = at(R * 8 + F + d), to = (R + 1) * 8 + F + d; if (side && side.color === 'b' && side.type !== 'k' && !at(to)) add(to, 'enpassant', 'pass', { over: R * 8 + F + d, wound: .35 }); }
      if (this.has('luft') && R > 1 && !at(sq - 8)) add(sq - 8, 'luft', 'move');
      if (this.has('passed') && R > 1 && R < 6 && !at(sq + 8) && !at(sq + 16)) add(sq + 16, 'passed', 'move');
    }
    if (this.has('bongcloud')) for (let f = -1; f <= 1; f++) for (let r = -1; r <= 1; r++) if ((f || r) && inb(F + f, R + r)) { const to = (R + r) * 8 + F + f, p = at(to); if (type === 'p' && R + r === 0) continue; if (!p) add(to, 'bongcloud', 'move'); else if (p.color === 'b') add(to, 'bongcloud', 'fight'); }
    if (this.has('xray') && (type === 'b' || type === 'r')) for (const [df, dr] of type === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let f = F + df, r = R + dr, thru = false; while (inb(f, r)) { const s = r * 8 + f, p = at(s); if (p) { if (p.color === 'b') { if (thru) add(s, 'xray', 'fight'); break; } if (thru) break; thru = true; } else if (thru) add(s, 'xray', 'move'); f += df; r += dr; } }
    if (this.has('castling') && !this.used_.castling) for (let s = 0; s < 64; s++) { const p = at(s); if (p && p.color === 'w' && p.type === 'r' && s !== sq && !(type === 'p' && (s >> 3 === 0 || s >> 3 === 7))) add(s, 'castling', 'swap'); }
    return out;
  }
  used(id) { if (id === 'castling') this.used_.castling = true; this.flash(id, 1); gemit('powers', this); }
  extraMoveAfterWin() { return this.has('zwischenzug'); }
  showsBlackPlan() { return this.has('prophylaxis'); }
  buzzes() { return this.has('device'); }
  pinsOnBoard() { return this.has('pin'); }
  forkWound() { return this.has('fork') ? .25 : 0; }
  attackerWound() { return this.has('poison') ? .3 : 0; }
  noAmbush() { return this.has('desperado'); }
  canReroll() { return this.has('jadoube'); }
  // wounds stick to the piece, wherever it goes: they are kept on its statue
  _wound(c) { const st = G.board && G.board.pair && G.board.pair.enemy; return (st && st.wound) || 0; }
  _hurtStatue(sq, w) { const st = G.board && G.board.statues && G.board.statues.get(sq); if (!st || (st.wound || 0) >= w) return false; st.wound = w; return true; }
  _boardMoved(m) {
    const B = G.board; if (!m.player || !B || !B.at) return;
    if (this.has('enpassant') && m.piece === 'p') { const d = m.to - m.from; if (d === 7 || d === 9) { const side = m.from + (d === 9 ? 1 : -1), p = B.at(side); if (p && p.color === 'b' && this._hurtStatue(side, .35)) { this.flash('enpassant', 1); G.audio?.play?.('hit', { vol: .8 }); G.ui?.toast?.('Cut in passing', { icon: 'enpassant', sub: 'It will start the next fight wounded.', sec: 2.4 }); } } }
    if (this.has('fork')) { const t = this._attacked(B, m.to, B.playerType || m.piece); if (t.length > 1) { let n = 0; for (const q of t) if (this._hurtStatue(q, .25)) n++; if (n) { this.flash('fork', 1); G.audio?.play?.('hit', { vol: .8 }); G.ui?.toast?.('Fork', { icon: 'fork', sub: 'Both are wounded before the fight begins.', sec: 2.4 }); } } }
  }
  _attacked(B, sq, type) {
    const F = sq & 7, R = sq >> 3, out = [], hit = (f, r) => { if (f < 0 || f > 7 || r < 0 || r > 7) return true; const p = B.at(r * 8 + f); if (!p) return false; if (p.color === 'b') out.push(r * 8 + f); return true; };
    const D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], L_ = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (type === 'p') { hit(F - 1, R + 1); hit(F + 1, R + 1); hit(F, R + 1); } else if (type === 'n') for (const [a, b] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) hit(F + a, R + b);
    else for (const [a, b] of type === 'b' ? D : type === 'r' ? L_ : D.concat(L_)) { let f = F + a, r = R + b; while (!hit(f, r)) { f += a; r += b; } }
    return out;
  }
  _chess(m) { if (m) this._boardMoved(m); if (m && m.capture && m.color === 'b') { this.count_.fallen++; if (this.has('immortal')) { this.recompute(); this.flash('immortal'); gemit('powers', this); } } }
}

export const powers = new Powers();
G.powers = powers;
export default powers;
