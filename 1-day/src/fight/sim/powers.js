// What the powers do in a fight. Names, texts and icons live in src/run/powers.js (S1); here are only the effects, keyed by id.
// An effect may have: mods {dmg, haste, speed, dash, inv, cd, charge, gauge, soak, support, supportRate, bounces, hp}, and
//   onHero(e) start(S) tick(S,dt) hit(S,{src,dst,h,dmg,crit,lethal,mine}) dash(S,e) dashEnd(S,e) perfect(S,{e,src}) hurt(S,x) stagger kill fork pin support break
import { FX, stepDots } from './effects.js';
import { countOf, stepOf } from '../../run/style.js';

export class Powers {
  constructor(S, mine, theirs) {
    this.S = S;
    this.ids = mine.map((p) => (typeof p === 'string' ? p : p.id));
    this.theirs = theirs.map((p) => (typeof p === 'string' ? p : p.id));
    this.lvl = {};
    for (const p of mine) {
      const id = typeof p === 'string' ? p : p.id;
      this.lvl[id] = (this.lvl[id] || 0) + (p.level || 1);
    }
    for (const [v, n] of Object.entries(countOf(this.lvl))) if (stepOf(n)) this.lvl['style_' + v] = stepOf(n); // three of a family: a style (run/style.js)
    this.fx = [...new Set([...this.ids, ...Object.keys(this.lvl).filter((k) => k.startsWith('style_'))])]
      .map((id) => FX[id] && { id, n: this.lvl[id], ...FX[id] })
      .filter(Boolean);
    this.foe = this.theirs.map((id) => FX['foe_' + id] && { id, ...FX['foe_' + id] }).filter(Boolean);
    this.m = {};
    this.tempo = 0;
    for (const f of this.fx) {
      f.s = {};
      f.side = 'w';
    }
    for (const f of this.foe) {
      f.s = {};
      f.side = 'b';
    }
  }
  // a power that did something (sent out an event, healed, changed a blow) says so: its sign in the HUD lights up
  run(f, what, a, b) {
    const S = this.S,
      n = S.sent,
      was = this.cur;
    this.cur = f;
    f[what](S, a, b);
    this.cur = was;
    if (S.sent !== n) this.lit(f);
  }
  tell(id, gap) {
    for (const f of this.fx) if (f.id === id) this.lit(f, gap);
  } // for what is done elsewhere (a second explosion, a second helper)
  lit(f, gap = 0.5) {
    const S = this.S;
    if (S.t - (f.litT ?? -9) < gap) return;
    f.litT = S.t;
    S.emit('power', { id: f.id, side: f.side });
  }
  has(id) {
    return this.lvl[id] > 0;
  }
  n(id) {
    return this.lvl[id] || 0;
  }
  mul(k) {
    let v = 1;
    for (const f of this.fx) {
      const m = f.mods?.[k];
      if (m !== undefined) v *= typeof m === 'function' ? m(this.S, f.n) : m;
    }
    return v;
  }
  add(k) {
    let v = 0;
    for (const f of this.fx) {
      const m = f.plus?.[k];
      if (m !== undefined) v += typeof m === 'function' ? m(this.S, f.n) : m;
    }
    return v;
  }
  onHero(e, again) {
    for (const f of this.fx) f.onHero?.(this.S, e, f, again);
  }
  onFoe(e) {
    if (e.role === 'enemy' || e.role === 'boss') for (const f of this.foe) f.onFoe?.(this.S, e, f);
  }
  haste(e) {
    return this.mul('haste');
  }
  speed(e) {
    return this.mul('speed');
  }
  dash() {
    return this.mul('dash');
  }
  inv() {
    return this.add('inv');
  }
  cd(t) {
    return t * this.mul('cd');
  }
  charge() {
    return this.mul('charge');
  }
  bounces() {
    return this.add('bounces');
  }
  gaugeRate() {
    return this.mul('gauge');
  }
  supportRate() {
    return this.mul('supportRate');
  }
  supportPower() {
    return this.mul('support');
  }
  // all changes to one blow, in one place
  damage(src, dst, h, dmg, crit) {
    const S = this.S;
    let c = crit;
    if (src?.role === 'hero') {
      dmg *= this.mul('dmg');
      for (const f of this.fx)
        if (f.deal) {
          const r = f.deal(S, { src, dst, h, dmg, crit: c }, f);
          if (r !== undefined) {
            if (typeof r === 'object') {
              dmg = r.dmg ?? dmg;
              c = r.crit ?? c;
            } else dmg = r;
            this.lit(f);
          }
        }
    }
    if (dst.role === 'hero') {
      dmg *= this.mul('soak');
      if (S.support?.king('w')) dmg *= 0.8;
      for (const f of this.fx)
        if (f.take && dmg > 0) {
          const r = f.take(S, { src, dst, h, dmg }, f) ?? dmg;
          if (r !== dmg) this.lit(f);
          dmg = r;
        }
    }
    if (dst.side === 'b' && (dst.role === 'enemy' || dst.role === 'boss'))
      for (const f of this.foe)
        if (f.take && dmg > 0) {
          const r = f.take(S, { src, dst, h, dmg }, f) ?? dmg;
          if (r !== dmg) this.lit(f);
          dmg = r;
        }
    return { dmg, crit: c };
  }
  saves(e) {
    for (const f of this.fx)
      if (f.save?.(this.S, e, f)) {
        this.lit(f);
        return true;
      }
    return false;
  }
  foeSaves(e) {
    for (const f of this.foe)
      if (f.foesave?.(this.S, e, f)) {
        this.lit(f);
        return true;
      }
    return false;
  }
  on(what, x) {
    const theirs = 'foe' + what;
    for (const f of this.fx) if (f[what]) this.run(f, what, x, f);
    for (const f of this.foe) if (f[theirs]) this.run(f, theirs, x, f);
  }
  step(dt) {
    const S = this.S;
    if (S.over) return;
    stepDots(S, dt);
    if (!this.began) {
      this.began = true;
      for (const f of this.fx) if (f.start) this.run(f, 'start', f);
      for (const f of this.foe) if (f.start) this.run(f, 'start', f);
    }
    for (const f of this.fx) if (f.tick) this.run(f, 'tick', dt, f);
    for (const f of this.foe) if (f.tick) this.run(f, 'tick', dt, f);
  }
}
