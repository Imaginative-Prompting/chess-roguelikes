// One run: who you are, what you carry, what happened.
import { createRng } from '../core/rng.js';
import { byId } from './powers.js';
import { families, styleOf } from './style.js';
import { usesOf } from './boardpowers.js';

export const FORM_HP = { p: 100, n: 110, b: 90, r: 160, q: 150 };
/** the further a pawn comes, the more he is worth: every win as a pawn who STAYS a pawn gives his pawn that much life for good (measured by S2: whoever never became anybody won 55 runs of 100, everybody else 69) */
export const STAY = 3;

export function createRun(G, { mode = 'run', seed, practice = null } = {}) {
  const s = seed ?? Math.floor(Math.random() * 1e9);
  const run = {
    mode,
    seed: s,
    rng: createRng('run' + s),
    practice,
    blindfold: mode === 'blindfold' || !!practice?.blindfold,
    demo: mode === 'demo',
    immortal: mode === 'practice',
    level: 0,
    form: 'p',
    hp: FORM_HP.p,
    pawnHp: FORM_HP.p,
    powers: {},
    tags: {},
    alive: true,
    won: false,
    fights: 0,
    kills: [],
    formsUsed: ['p'],
    san: [],
    t0: performance.now(),
    dealt: 0,
    taken: 0,
    marks: {},
    killedBy: null,
    stays: 0,
    stay() {
      if (this.form !== 'p') return;
      this.stays++;
      this.hp += STAY;
      G.bus.emit('run:stay', { n: this.stays, hp: STAY });
    },
    most(form) {
      let n = FORM_HP[form] + (form === 'p' ? STAY * this.stays : 0);
      for (const id in this.powers) n += (byId[id]?.maxHp || 0) * this.powers[id];
      return Math.max(30, n);
    },
    get maxHp() {
      return this.most(this.form);
    },
    has(id) {
      return this.powers[id] || 0;
    },
    gain(id) {
      const v = byId[id]?.verb,
        was = families(this.powers),
        had = was.find((f) => f.verb === v)?.step || 0,
        uses = usesOf(this.powers);
      this.powers[id] = (this.powers[id] || 0) + 1;
      this.hp = Math.min(this.hp, this.maxHp);
      if (this.charges) {
        const all = usesOf(this.powers);
        for (const k in all) this.charges[k] = (this.charges[k] || 0) + all[k] - (uses[k] || 0);
      } // whatever he has just got can be used at once
      for (const t of byId[id]?.tags || []) this.tags[t] = (this.tags[t] || 0) + 1;
      G.bus.emit('power:gained', { id, n: this.powers[id] });
      const now = families(this.powers),
        f = now.find((x) => x.verb === v);
      if (f?.step > had) G.bus.emit('run:style', { ...f, main: now[0] === f, first: !was.some((x) => x.step) });
    },
    /** what they call you: {verb, name, step, text ...} or null (style.js) */
    get style() {
      return styleOf(this.powers);
    },
    lose(id) {
      if (!this.powers[id]) return;
      this.powers[id]--;
      if (!this.powers[id]) delete this.powers[id];
      for (const t of byId[id]?.tags || []) this.tags[t] = Math.max(0, (this.tags[t] || 0) - 1);
      G.bus.emit('power:lost', { id });
    },
    become(kind, why) {
      const from = this.form;
      if (from === 'p') this.pawnHp = this.hp;
      this.form = kind;
      this.hp = kind === 'p' ? Math.min(this.maxHp, Math.max(this.pawnHp, 45)) : this.maxHp;
      if (!this.formsUsed.includes(kind)) this.formsUsed.push(kind);
      G.bus.emit('form:changed', { from, to: kind, why });
    },
    heal(n) {
      const h = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + n);
      return this.hp - h;
    },
    list() {
      return Object.entries(this.powers).map(([id, n]) => ({ ...byId[id], n }));
    },
  };
  return run;
}
