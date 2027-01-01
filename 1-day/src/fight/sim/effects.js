// Every power's effect in a fight, by id. n = how often you took it.
// Rule for a good power: you FEEL it the first time it goes off, and it does something else together with another one.
import { clamp, fx, fz, yawOf, wrap, dist, snapYaw, TAU, HALF } from './util.js';
import { val } from '../../run/powers-fight.js';

const v = (f, key) => val(f.id, key, f.n); // the numbers of a card stand with its text: run/powers-fight.js
export const burn = (S, src, t, dps, time, kind = 'burn', o2 = false) => {
  const D = (t.dots ||= {});
  const d = (D[kind] ||= { dps: 0, left: 0, tick: 0 });
  d.dps = Math.max(d.dps, dps);
  d.left = Math.max(d.left, time);
  d.src = src;
  S.emit('dot', { ent: t, kind, time });
  if (S.powers?.has('opposite') && t.side === 'b' && !o2)
    (S.powers.tell('opposite', 2), burn(S, src, t, dps, time, kind === 'burn' ? 'poison' : 'burn', true));
};
const bolt = (S, e, yaw, o = {}) =>
  S.proj({
    side: e.side,
    owner: e,
    kind: 'blade',
    x: e.x + fx(yaw) * 0.8,
    z: e.z + fz(yaw) * 0.8,
    yaw,
    speed: 30,
    r: 0.45,
    dmg: 12,
    poise: 10,
    kb: 0.4,
    pow: 2,
    life: 0.9,
    pierce: true,
    y: 1,
    ...o,
  });
const boom = (S, e, x, z, r, dmg, o = {}) => {
  S.emit('land', { ent: null, x, z, r, power: o.pow || 3, kind: o.kind || 'blast', side: e.side });
  let n = 0;
  for (const t of S.enemiesOf(e)) {
    const d = Math.hypot(t.x - x, t.z - z);
    if (
      d < r + t.r &&
      S.hurt(e, t, {
        dmg,
        poise: o.poise ?? 30,
        pow: o.pow || 3,
        kb: o.kb ?? 2,
        kind: 'blast',
        dx: d > 0.05 ? (t.x - x) / d : 0,
        dz: d > 0.05 ? (t.z - z) / d : -1,
        multi: o.multi,
      }) === 'hit'
    )
      n++;
  }
  if (e.side === 'w' && !o.again && S.powers?.has('doublesac'))
    S.support.later(0.32, null, (cut) => {
      if (!cut) (S.powers.tell('doublesac'), boom(S, e, x, z, r * 1.4, dmg * (1 + val('doublesac', 'pct') / 100), { ...o, again: true }));
    });
  return n;
};

const ray = (S, x) => x.src?.role === 'hero' && S.powers.has('xray'); // his walls don't stop you
const counts = (h) => !h.multi && !h.echo && !h.dot && (h.melee || h.proj || h.move);

export const FX = {
  // ------------------------------------------------------------------------------------------------ strike
  dragon: {
    // every third strike breathes fire
    hit(S, x, f) {
      if (!x.mine || (!x.h.melee && !x.h.proj) || x.h.dot) return;
      if (x.dst.dead) return;
      f.s.n = (f.s.n || 0) + 1;
      x.src.hot = (f.s.n % 3) / 2;
      if (f.s.n % 3 === 0) {
        burn(S, x.src, x.dst, v(f, 'burn'), 3);
        S.emit('fx', { kind: 'fire', x: x.dst.x, z: x.dst.z, dx: x.h.dx, dz: x.h.dz });
      }
    },
  },
  fianchetto: {
    // every third strike sends a blade down both diagonals
    hit(S, x, f) {
      if (!x.mine || !x.h.melee || x.h.multi) return;
      f.s.n = (f.s.n || 0) + 1;
      if (f.s.n % 3 === 0) {
        const e = x.src,
          y = snapYaw(e.yaw, 4, 0.5);
        const other = wrap(y + ((wrap(e.yaw - y) > 0 ? 1 : -1) * TAU) / 4);
        for (const k of [y, other]) bolt(S, e, k, { dmg: v(f, 'dmg'), bounce: f.n - 1 });
      }
    },
  },
  greek: {
    // your special leaves a present on whoever it hits
    hit(S, x, f) {
      if (!x.mine || x.h.move?.name !== 'heavy' || x.dst.dead || x.dst.gift) return;
      const t = x.dst;
      t.gift = true;
      S.emit('gift', { ent: t, time: 1.3 });
      S.support.later(1.3, null, (cut) => {
        t.gift = false;
        if (!cut && !t.dead) boom(S, S.hero, t.x, t.z, 3, v(f, 'dmg'), { kb: 1.6, poise: 45 });
      });
    },
  },
  windmill: {
    mods: { dmg: (S, n) => 1 + Math.min(val('windmill', 'max', n), S.combo * val('windmill', 'pct', n)) / 100 },
    hit(S, x, f) {
      if (x.mine && S.combo > 1 && S.combo % 4 === 0) S.powers.lit(f);
    },
  },
  xray: {
    hit(S, x, f) {
      if (!x.mine || x.h.multi || x.h.echo) return;
      for (const t of S.enemiesOf(x.src))
        if (t !== x.dst && dist(t, x.dst) < 7) {
          S.hurt(x.src, t, {
            dmg: (x.dmg * v(f, 'pct')) / 100,
            poise: 10,
            pow: 1,
            kb: 0.4,
            kind: 'cut',
            dx: x.h.dx,
            dz: x.h.dz,
            echo: true,
            multi: true,
          });
          const B = x.dst.dots?.burn;
          if (B?.left > 0) burn(S, x.src, t, B.dps, B.left);
          S.emit('arc', { x0: x.dst.x, z0: x.dst.z, x1: t.x, z1: t.z });
          break;
        }
    },
  },
  gun: {
    // three in line: the special fires twice more, weaker
    hit(S, x, f) {
      if (!x.mine || x.h.move?.name !== 'heavy' || x.h.echo) return;
      if (f.s.t && S.t - f.s.t < 0.5) return;
      f.s.t = S.t;
      const e = x.src,
        y = e.yaw;
      for (let i = 1; i <= 2; i++)
        S.support.later(0.13 * i, null, (cut) => {
          if (!cut) bolt(S, e, y, { dmg: (x.h.dmg * v(f, 'pct')) / 100, speed: 40, r: 0.7, pow: 2 });
        });
    },
  },
  threefold: {
    hit(S, x, f) {
      if (!x.mine || !x.h.move?.end || x.h.echo || x.h.multi || x.dst.dead) return;
      const t = x.dst,
        e = x.src;
      S.support.later(0.17, null, (cut) => {
        if (cut || t.dead) return;
        S.emit('fx', { kind: 'echo', x: t.x, z: t.z, dx: x.h.dx, dz: x.h.dz });
        S.hurt(e, t, {
          dmg: (x.h.dmg * v(f, 'pct')) / 100,
          poise: 14,
          pow: 2,
          kb: 0.6,
          kind: x.h.kind,
          dx: x.h.dx,
          dz: x.h.dz,
          echo: true,
          melee: false,
        });
      });
    },
  },
  smothered: {
    deal(S, x, f) {
      const t = x.dst,
        m = HALF - 1.9 - t.r;
      if (
        Math.abs(t.x) > m ||
        Math.abs(t.z) > m ||
        S.cols.some((c) => !c.gone && Math.hypot(c.x - t.x, c.z - t.z) < (c.r || c.hw) + t.r + 1.1)
      )
        return { dmg: x.dmg * (1 + v(f, 'pct') / 100), crit: x.crit || 'smothered' };
    },
  },
  turk: {
    // a brass hand of its own: it strikes at whoever is near, whatever you do yourself
    tick(S, dt, f) {
      const e = S.hero;
      f.s.w = (f.s.w ?? 0.8) - dt;
      if (f.s.w > 0 || e.held || e.dead || S.stageT > 0) return;
      const t = S.nearestFoe(e);
      if (!t || t.y > 1 || t.out || dist(e, t) - t.r - e.r > (e.kind === 'b' ? 7 : 2.4)) return;
      f.s.w = v(f, 'gap');
      const d = dist(e, t) || 1,
        dx = (t.x - e.x) / d,
        dz = (t.z - e.z) / d;
      S.emit('fx', { kind: 'turk', ent: e, x: e.x, z: e.z, tx: t.x - dx * t.r * 0.7, tz: t.z - dz * t.r * 0.7 });
      S.hurt(e, t, { dmg: v(f, 'dmg'), poise: 9, pow: 1, kb: 0.25, kind: 'cut', dx, dz, echo: true, multi: true });
    },
  },
  // ------------------------------------------------------------------------------------------------ special
  pin: {
    deal(S, x, f) {
      if (x.h.move?.name === 'heavy' && x.h.kb) x.h.kb *= 1.7;
    },
    pin(S, t, f) {
      S.pinned(t, v(f, 'sec'));
    },
    wallslam(S, t, f) {
      S.pinned(t, v(f, 'sec'));
    },
  },
  // ------------------------------------------------------------------------------------------------ dash
  accelerated: {
    tick(S, dt, f) {
      const e = S.hero;
      if (e.dash && (f.s.d = (f.s.d || 0) - dt) <= 0) {
        f.s.d = 0.055;
        S.zone({ side: 'w', owner: e, x: e.x, z: e.z, r: 1.3, life: 3, dmg: v(f, 'dps'), kind: 'burn', trail: true });
      }
    },
  },
  swindle: {
    perfect(S, x, f) {
      const h = S.hero;
      S.heal(h, v(f, 'hp') * (h.hp < h.maxHp * 0.34 ? 2 : 1));
    },
  },
  enpassant: {
    mods: {},
    deal(S, x, f) {
      if (x.crit === 'riposte') return x.dmg * (1 + v(f, 'pct') / 100);
    },
    dash(S, e) {
      e.passed = new Set();
    },
    tick(S, dt, f) {
      const e = S.hero;
      if (!e.dash || !e.passed) return;
      for (const t of S.enemiesOf(e))
        if (!e.passed.has(t.id) && dist(e, t) < e.r + t.r + 0.5) {
          e.passed.add(t.id);
          S.hurt(e, t, { dmg: v(f, 'cut'), poise: 12, pow: 1, kb: 0, kind: 'cut', dx: e.dash.dx, dz: e.dash.dz, echo: true });
        }
    },
  },
  smoke: {
    dashEnd(S, e, f) {
      boom(S, e, e.x, e.z, 2.7, v(f, 'dmg'), { pow: 2, kb: 2.2, poise: 26, multi: true });
    },
  },
  luft: {
    mods: { dash: 1.15 },
    onHero(S, e, f) {
      e.st = { ...e.st, charges: e.st.charges + f.n };
      e.charges = e.st.charges;
    },
    dash(S, e, f) {
      if (e.charges < f.n) S.powers.lit(f);
    },
  },
  poisoned: {
    // whoever hits you is poisoned
    hit(S, x, f) {
      if (x.dst.role === 'hero' && x.src && x.src.role !== 'support' && !x.src.dead && x.h.melee)
        burn(S, S.hero, x.src, v(f, 'dps'), 5, 'poison');
    },
  },
  decoy: {
    dash(S, e, f) {
      if (f.s.t && S.t - f.s.t < 5) return;
      f.s.t = S.t;
      const D = { x: e.x, z: e.z, vx: 0, vz: 0, r: 0.5, y: 0, dead: false, decoy: true };
      S.emit('decoy', { x: e.x, z: e.z, time: 1.8, id: f.s.t });
      for (const t of S.enemiesOf(e)) t.aggro = D;
      S.support.later(1.8, null, () => {
        D.dead = true;
        for (const t of S.ents) if (t.aggro === D) t.aggro = null;
        if (!S.over) {
          boom(S, S.hero, D.x, D.z, 2.4, v(f, 'dmg'), { pow: 2, kb: 1 });
          for (const t of S.enemiesOf(S.hero)) if (Math.hypot(t.x - D.x, t.z - D.z) < 3) burn(S, S.hero, t, 7, 4, 'poison');
        }
      });
    },
  },
  // ------------------------------------------------------------------------------------------------ perfect dodge
  zwischenzug: {
    perfect(S, { src }, f) {
      S.emit('slowmo', { scale: 0.22, time: 420 + 260 * f.n });
      if (src?.brain && !src.dead && !src.fixed && src.stag <= 0) {
        src.poise -= 26 * f.n;
      }
    },
    plus: { inv: (S, n) => 0.03 * n },
  },
  buzzer: { plus: { inv: (S, n) => 0.05 * n } }, // the view lets it buzz: controller, screen edge
  // ------------------------------------------------------------------------------------------------ holding on
  stonewall: {
    // stand still, or draw back your weapon: a wall in front of you. Whoever runs into it stumbles
    tick(S, dt, f) {
      const e = S.hero;
      if (!e.dash && (e.mv ? e.mv.hold && e.phase === 'windup' : e.speed < 0.6)) f.s.still = (f.s.still || 0) + dt;
      else f.s.still = 0;
      if (f.s.cd > 0) f.s.cd -= dt;
      if (!f.s.up && !(f.s.cd > 0) && f.s.still > 0.4) {
        f.s.up = true;
        S.emit('wall', { up: true });
      }
    },
    take(S, x, f) {
      if (!f.s.up) return;
      f.s.up = false;
      f.s.cd = v(f, 'cd');
      S.emit('wall', { up: false, broken: true });
      S.hero.inv = 0.6;
      const t = x.src;
      if (t && t.side === 'b' && t.role !== 'support' && !t.dead && !t.fixed && x.h.melee && dist(t, S.hero) < 6) {
        t.poise -= 40;
        if (t.poise <= 0 && !(t.stag > 0) && t.role !== 'boss') S.stagger(t, null, 1.4);
      }
      return 0;
    },
  },
  berlin: {
    fired(S, { m }, f) {
      if (m.name === 'heavy' && f.s.left > 0) {
        f.s.left--;
        S.emit('wall', { up: f.s.left > 0, broken: true });
      }
    },
    start(S, f) {
      f.s.left = f.n;
      S.emit('wall', { up: true, n: f.n });
    },
    take(S, x, f) {
      if (f.s.left > 0) {
        f.s.left--;
        S.emit('wall', { up: f.s.left > 0, broken: true });
        S.hero.inv = 0.8;
        return 0;
      }
    },
  },
  hedgehog: {
    hit(S, x, f) {
      if (x.dst.role === 'hero' && x.src && !x.src.dead) {
        const e = S.hero;
        S.emit('fx', { kind: 'spikes', x: e.x, z: e.z });
        boom(S, e, e.x, e.z, 3.6, v(f, 'dmg'), { pow: 3, kb: 3, poise: 40 });
      }
    },
  },
  immortal: {
    save(S, e, f) {
      if (S.usedImmortal) return false;
      S.usedImmortal = true;
      e.hp = Math.round((e.maxHp * v(f, 'pct')) / 100);
      e.inv = 2;
      e.stag = e.stun = 0;
      S.idle(e);
      S.emit('slowmo', { scale: 0.15, time: 700 });
      S.mark('!!', 'Immortal', e, 0);
      S.clearAround(e, 9, 6);
      S.emit('immortal', { ent: e });
      boom(S, e, e.x, e.z, 7, 60, { pow: 4, kb: 4, poise: 90 });
      return true;
    },
  },
  liver: {
    kill(S, { src }, f) {
      S.heal(S.hero, v(f, 'kill'));
    },
    hit(S, x, f) {
      if (x.mine && x.h.pow >= 3 && !x.h.multi) S.heal(S.hero, v(f, 'hit'));
    },
  },
  yogurt: {
    tick(S, dt, f) {
      if (!f.s.done && S.hero.hp < S.hero.maxHp * 0.4) {
        f.s.done = true;
        S.emit('pickup', { kind: 'yogurt' });
        S.support.later(1.2, null, (cut) => {
          if (!cut) S.heal(S.hero, v(f, 'hp'));
        });
      }
    },
  },
  bongcloud: {
    start(S, f) {
      f.s.on = true;
      S.emit('cloud', { on: true });
    },
    dash(S, e, f) {
      if (f.s.on) {
        f.s.on = false;
        S.emit('cloud', { on: false });
      }
    },
    deal(S, x, f) {
      if (f.s.on) return x.dmg * 1.4;
    },
    take(S, x, f) {
      if (f.s.on) return x.dmg * 0.5;
    },
  },
  exchange: {
    shell(S, e, f) {
      boom(S, e, e.x, e.z, 6.5, v(f, 'dmg'), { pow: 4, kb: 4, poise: 90 });
      S.heal(e, v(f, 'hp'));
    },
  },
  evergreen: {
    ult(S, e) {
      S.heal(e, e.maxHp / 2);
    },
  },
  // ------------------------------------------------------------------------------------------------ giving something up
  gambit: { mods: { dmg: (S, n) => 1 + val('gambit', 'pct', n) / 100 } }, // S1 takes the life away
  hanging: {
    // you play on his time. The clock is above him: a red flag, first it lifts, then it hangs, and it falls with him (actors/flag.js). A king has more time than his people
    tick(S, dt, f) {
      const e = S.boss?.e || main(S);
      if (!e || e.dead || S.stageT > 0 || S.truce || S.t < v(f, 'sec')) {
        if (e) e.flag = S.t > 1 ? clamp(S.t / v(f, 'sec')) * 0.5 : 0;
        return;
      }
      if (!f.s.on) {
        f.s.on = true;
        f.s.w = 0.5;
        S.emit('flag', { ent: e, on: 'hang' });
      }
      if ((f.s.w -= dt) > 0) return;
      f.s.w = 0.5;
      const king = e.role === 'boss',
        d = ((e.maxHp * v(f, 'pct')) / 200) * (king ? 0.12 : 1),
        last = !king && e.hp <= d + 0.5;
      S.chip(S.hero, e, d, 'flag');
      e.flag = 0.5 + 0.5 * (1 - e.hp / e.maxHp);
      if (last && e.dead) {
        S.emit('flag', { ent: e, on: 'fall' });
        S.mark('!', 'On time', e, 0);
      }
    },
  },
  desperado: {
    mods: { dmg: (S, n) => 1 + ((1 - S.hero.hp / S.hero.maxHp) * val('desperado', 'pct', n)) / 100 },
    hit(S, x, f) {
      if (x.mine && S.hero.hp < S.hero.maxHp * 0.4) S.powers.lit(f, 2);
    },
  },
  // ------------------------------------------------------------------------------------------------ the army
  battery: { mods: { support: (S, n) => 1 + val('battery', 'dmg', n) / 100, supportRate: (S, n) => 1 + val('battery', 'rate', n) / 100 } },
  discovered: {
    // your army hits (a piece from outside, or the pawn at your side): your next blow
    on(S, f) {
      if (f.s.ready > 0 || S.t - (f.s.t ?? -9) < 3.5) return;
      f.s.t = S.t;
      f.s.ready = 6;
      S.mark('!', 'Discovered attack', S.hero, 4);
    },
    support(S, s, f) {
      f.s.t = -9;
      FX.discovered.on(S, f);
    },
    tick(S, dt, f) {
      if (f.s.ready > 0) f.s.ready -= dt;
    },
    hit(S, x, f) {
      if (x.src?.role === 'ally' && x.dst.side === 'b') FX.discovered.on(S, f);
    },
    deal(S, x, f) {
      if (f.s.ready > 0 && counts(x.h)) {
        f.s.ready = 0;
        f.s.t = S.t;
        return { dmg: x.dmg * v(f, 'x'), crit: 'discovered' };
      }
    },
  },
  overprotect: {
    tick(S, dt, f) {
      if ((f.s.w = (f.s.w || 0) - dt) > 0) return;
      f.s.w = 0.25;
      const n = S.t > 0.6 ? S.support.count('w') : 0;
      if (n !== f.s.n) {
        if (n > (f.s.n || 0)) S.powers.lit(f);
        f.s.n = n;
      }
    },
    mods: {
      dmg: (S, n) => 1 + (val('overprotect', 'pct', n) / 100) * (S.support?.count('w') || 0),
      soak: (S, n) => 1 / (1 + (val('overprotect', 'pct', n) / 100) * (S.support?.count('w') || 0)),
    },
  },
  // his own army mates him: what his helpers throw at you strikes him, too, wherever he stands in it. (theirs: support.js fire, also when they take back)
  helpmate: {
    theirs(S, x, f) {
      for (const t of S.enemiesOf(S.hero)) {
        if (t.y > 1.7 || !x.hits(t)) continue;
        const [dx, dz] = x.at(t);
        S.hurt(S.hero, t, { dmg: v(f, 'dmg'), poise: 90, pow: 4, kb: 1.2, kind: 'bolt', dx, dz, echo: true, multi: true });
        if (!t.dead && !t.fixed && t.role !== 'boss') S.stagger(t, null, v(f, 'sec'));
        S.mark('!', 'Helpmate', t, 2);
      }
    },
  },
  phalanx: {
    start(S, f) {
      for (let i = 0; i < f.n; i++) {
        const a = S.makeAlly('p', { x: clamp(S.hero.x + (i ? 2.4 : -2.4), -11, 11), z: clamp(S.hero.z + 1.5, -11, 11) });
        a.hp = a.maxHp = 120;
        a.harm = 1.4;
        S.emit('spawn', { ent: a });
      }
    },
  },
  ladder: {
    support(S, s, f) {
      if (f.s.t && S.t - f.s.t < 3) return;
      f.s.t = S.t;
      const t = S.foe && !S.foe.dead ? S.foe : S.nearestFoe(S.hero);
      if (!t) return;
      const z = t.z;
      S.support.later(0.45, null, (cut) => {
        if (cut) return;
        S.emit('ladder', { ent: S.hero, k: 0, z, dir: 1, time: 0.5 });
        for (const q of S.enemiesOf(S.hero))
          if (Math.abs(q.z - z) < 2 + q.r)
            S.hurt({ side: 'w', role: 'support', kind: 'r', x: -20, z }, q, {
              dmg: v(f, 'dmg'),
              poise: 60,
              pow: 4,
              kb: 2,
              kind: 'blunt',
              dx: 1,
              dz: 0,
              support: 'r',
            });
      });
    },
  },
  // ------------------------------------------------------------------------------------------------ time
  zugzwang: {
    foemove(S, e, f) {
      if (e.side === 'b' && !e.mv?.silent) {
        S.chip(S.hero, e, v(f, 'dmg'), 'zugzwang');
      }
    },
  },
  deeper: { mods: { foeWind: (S, n) => 1 + val('deeper', 'pct', n) / 100 } },
  increment: {
    mods: { gauge: (S, n) => 1 + val('increment', 'pct', n) / 100 },
    hit(S, x, f) {
      const h = S.hero;
      if (x.mine && counts(x.h) && x.h.move?.name !== 'heavy' && h.heavyN < (h.moves.heavy.charges || 1)) {
        const was = h.heavyT;
        h.heavyT -= v(f, 'sec');
        if (was > 0 && h.heavyT <= 0) S.powers.lit(f);
      }
    },
  },
  sealed: {
    start(S, f) {
      S.gauge = Math.max(S.gauge, v(f, 'pct') / 100);
      S.support.later(0.7, null, (cut) => {
        if (!cut) S.powers.lit(f);
      });
    },
  },
  tempo: { mods: { cd: (S, n) => 1 - val('tempo', 'cd', n) / 100, charge: (S, n) => 1 - val('tempo', 'ch', n) / 100, rest: 0.3 } },

  // ------------------------------------------------------------------------------------------------ two families that found each other
  // Each one changes what you DO, not only what comes out of it.
  triangulation: {
    // every dash leaves a corner. Three corners shut on whoever stands between them, or walks in later
    start(S, f) {
      f.s.c = [];
      f.s.id = 0;
    },
    dashEnd(S, e, f) {
      const C = f.s.c,
        L = C[C.length - 1];
      if (L && Math.hypot(L.x - e.x, L.z - e.z) < 1.4) return;
      if (C.length === 3) C.shift();
      C.push({ x: e.x, z: e.z, t: S.t, id: ++f.s.id });
      S.emit('corner', { x: e.x, z: e.z, n: C.length, pts: C.map((c) => ({ x: c.x, z: c.z, id: c.id })) });
    },
    tick(S, dt, f) {
      const C = f.s.c;
      if (!C.length) return;
      if (S.t - C[C.length - 1].t > 6.5) {
        C.length = 0;
        S.emit('corner', { n: 0, pts: [] });
        return;
      }
      if (C.length < 3) return;
      const [a, b, c] = C,
        side = (p, q, x, z) => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
      if (Math.abs(side(a, b, c.x, c.z)) < 5) return;
      const got = S.enemiesOf(S.hero).filter((t) => {
        if (t.y > 1) return false;
        const u = side(a, b, t.x, t.z),
          v = side(b, c, t.x, t.z),
          w = side(c, a, t.x, t.z);
        return (u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0);
      });
      if (!got.length) return;
      C.length = 0;
      S.emit('triangle', {
        pts: [
          [a.x, a.z],
          [b.x, b.z],
          [c.x, c.z],
        ],
        n: got.length,
      });
      for (const t of got) {
        S.hurt(S.hero, t, { dmg: v(f, 'dmg'), poise: 45, pow: 3, kb: 0, kind: 'cut', dx: 0, dz: -1, echo: true, multi: true });
        if (!t.dead && t.role !== 'boss' && !t.fixed) S.stagger(t, null, v(f, 'sec'));
      }
      S.mark('!!', 'Triangulation', got[0], 0);
    },
  },
  perpetual: {
    // the special is ready again, and drawn back already
    perfect(S, x, f) {
      const h = S.hero;
      h.heavyN = h.moves.heavy.charges || 1;
      h.heavyT = 0;
      h.drawn = S.t + 3;
      S.emit('charged', { ent: h });
    },
    deal(S, x, f) {
      if (x.h.move?.name === 'heavy' && !x.h.move.hold && S.hero.drawn > S.t - 1.5) return x.dmg * (1 + v(f, 'pct') / 100);
    },
  },
  boden: {
    perfect(S, { src }, f) {
      const t = src?.moves && !src.dead ? src : S.foe && !S.foe.dead ? S.foe : S.nearestFoe(S.hero);
      if (!t) return;
      for (const dx of [1, -1])
        S.support.fire(
          { side: 'w', kind: 'b', line: 'diag', dx, dz: -1, from: null, key: 'boden' + dx, k: v(f, 'dmg') / 32, nail: v(f, 'sec') },
          t,
          0.5,
        );
    },
  },
  doublecheck: {
    // you and your army in the same second: he has no answer to both
    hit(S, x, f) {
      const b = (x.src?.role === 'support' || x.src?.role === 'ally') && x.src.side === 'w' && x.src.kind !== 'trap';
      if ((!b && (!x.mine || x.h.dot || x.h.echo)) || x.dst.side !== 'b') return;
      f.s[b ? 'a' : 'm'] = { t: S.t, e: x.dst };
      const { a, m } = f.s;
      if (!a || !m || a.e !== m.e || Math.abs(a.t - m.t) > 1.1 || S.t - (f.s.t ?? -9) < 4 || a.e.dead) return;
      f.s.t = S.t;
      f.s.a = f.s.m = null;
      const t = x.dst;
      S.emit('fx', { kind: 'cross', x: t.x, z: t.z });
      S.mark('!!', 'Double check', t, 0);
      if (t.role === 'boss' || t.fixed)
        S.hurt({ side: 'w', role: 'support', kind: 'trap', x: t.x, z: t.z + 1 }, t, {
          dmg: 30,
          poise: 60,
          pow: 3,
          kb: 0,
          kind: 'blunt',
          dx: 0,
          dz: -1,
          echo: true,
        });
      else S.stagger(t, null, 2.2);
    },
  },
  pawnstorm: {
    // when your brilliant move is over, the pawns come: a whole row, through the whole room
    ult(S, e, f) {
      const M = e.moves.brilliant,
        T = 1.35,
        hit = new Set();
      S.support.later(M.w + M.a * 0.8, null, (cut) => {
        if (cut) return;
        S.emit('storm', { time: T, z0: 13.5, z1: -13.5 });
        S.support.later(
          T,
          (p) => {
            const z = 13.5 - 27 * p;
            for (const t of S.enemiesOf(S.hero))
              if (!hit.has(t.id) && t.y < 1.5 && Math.abs(t.z - z) < 0.9 + t.r) {
                hit.add(t.id);
                S.hurt({ side: 'w', role: 'support', kind: 'p', x: t.x, z: z + 2 }, t, {
                  dmg: v(f, 'dmg'),
                  poise: 70,
                  pow: 4,
                  kb: 5,
                  kind: 'blunt',
                  dx: 0,
                  dz: -1,
                  support: 'p',
                });
              }
            for (const c of S.cols)
              if (!c.gone && !hit.has(c) && Math.abs(c.z - z) < 1) {
                hit.add(c);
                S.breakCol(c, 0, -1, 3);
              }
          },
          () => {},
        );
      });
    },
  },
  compensation: {
    // what a blow costs you is written down, and paid back threefold with your next one
    hit(S, x, f) {
      if (x.dst.role === 'hero' && x.dmg > 0) {
        f.s.owed = Math.min(300, (f.s.owed || 0) + x.dmg * v(f, 'x'));
        S.hero.owed = f.s.owed;
      }
    },
    deal(S, x, f) {
      if (!(f.s.owed > 0) || x.h.multi || x.h.echo || x.h.dot || !(x.h.melee || x.h.proj || x.h.move)) return;
      const n = f.s.owed;
      f.s.owed = S.hero.owed = 0;
      S.emit('paid', { ent: x.dst, n });
      S.mark('!', 'Compensation', x.dst, 0);
      return { dmg: x.dmg + n, crit: 'paid' };
    },
  },
  doublesac: {}, // everything that goes off, goes off twice: see boom()
  opposite: {
    // fire and poison call each other (see burn()); your special is the match: all that was still to come, at once, and more
    hit(S, x, f) {
      const D = x.dst.dots;
      if (!D || !x.mine || x.h.move?.name !== 'heavy' || x.h.echo || x.dst.dead) return;
      let sum = 0;
      for (const k of ['burn', 'poison'])
        if (D[k]?.left > 0) {
          sum += D[k].dps * D[k].left;
          D[k].left = 0;
        }
      if (sum < 4) return;
      const t = x.dst;
      S.mark('!!', 'Opposite bishops', t, 0);
      S.emit('fx', { kind: 'fire', x: t.x, z: t.z, dx: x.h.dx, dz: x.h.dz });
      S.support.later(0.08, null, (cut) => {
        if (!cut && !t.dead) boom(S, S.hero, t.x, t.z, 2.6, sum * v(f, 'x'), { pow: 4, kb: 1.6, poise: 45 });
      });
    },
  },
  // ------------------------------------------------------------------------------------------------ and two on their own
  scholar: {
    // 1. e4  2. Qh5  3. Bc4  and then
    deal(S, x, f) {
      if (f.s.n === 3 && counts(x.h)) {
        S.mark('!!', 'Scholar’s mate', x.dst, 0);
        return { dmg: x.dmg * 4, crit: 'scholar' };
      }
    },
    hit(S, x, f) {
      if (!x.mine || !counts(x.h) || f.s.n >= 4 || S.t === f.s.t) return;
      f.s.t = S.t;
      f.s.n = (f.s.n || 0) + 1;
      S.emit('count', { ent: x.dst, n: f.s.n, of: 4, text: ['1. e4', '2. Qh5', '3. Bc4', '4. Qxf7#'][f.s.n - 1] });
    },
  },
  excelsior: {
    mods: { dmg: (S, n) => (S.hero.kind === 'p' ? 1 + 0.08 * n * Math.min(12, S.o.hero.won || 0) : 1) },
    start(S, f) {
      if (S.hero.kind === 'p' && S.o.hero.won > 0) S.emit('fx', { kind: 'rise', x: S.hero.x, z: S.hero.z, n: Math.min(12, S.o.hero.won) });
    },
  },

  // ------------------------------------------------------------------------------------------------ STYLE: three of a family (n = 1), five (n = 2). Names and texts: run/style.js
  style_strike: {
    // the last blow of a chain flies on (a bishop has no chain: every fifth shot)
    fired(S, { e, m }, f) {
      if (e.kind === 'b' ? m.name !== 'light1' || (f.s.n = (f.s.n || 0) + 1) % 5 : !m.end) return;
      const d = e.kind === 'b' ? 18 : m.dmg * 0.7;
      for (const a of f.n > 1 ? [0, 0.42, -0.42] : [0])
        bolt(S, e, e.yaw + a, { dmg: d, poise: 16, kb: 0.8, r: 0.8, speed: 27, life: 0.8, wave: true });
    },
  },
  style_special: {
    // it hits: the next one is ready, and drawn. As long as none misses (or waits too long), they grow
    hit(S, x, f) {
      if (!x.mine || x.h.move?.name !== 'heavy' || x.h.echo || S.t - (f.s.t ?? -9) < 0.45) return;
      f.s.row = S.t - (f.s.t ?? -9) < 4.5 ? (f.s.row || 0) + 1 : 1;
      f.s.t = S.t;
      const h = S.hero;
      h.heavyN = h.moves.heavy.charges || 1;
      h.heavyT = 0;
      h.drawn = S.t + 3.5;
      S.emit('charged', { ent: h, free: true, n: f.s.row });
    },
    deal(S, x, f) {
      if (f.n > 1 && f.s.row && x.h.move?.name === 'heavy' && !x.h.echo && S.t - f.s.t < 4.5)
        return x.dmg * (1 + 0.25 * Math.min(4, f.s.row));
    },
  },
  style_dash: {
    dash(S, e, f) {
      f.s.t = S.t + 1.5;
    },
    deal(S, x, f) {
      if (!(f.s.t > S.t) || x.h.multi || x.h.echo || x.h.dot || !(x.h.melee || x.h.proj || x.h.move)) return;
      f.s.t = 0;
      return { dmg: x.dmg * (1 + 0.5 * f.n), crit: x.crit || 'swindle' };
    },
  },
  style_guard: { mods: { soak: (S, n) => 1 - 0.15 * n } }, // (that nothing stops him: heroHurt in sim.js)
  style_life: {
    start(S, f) {
      f.s.hp = S.hero.hp;
      f.s.k = S.hero.kind;
    },
    form(S, e, f) {
      f.s.hp = e.hp;
      f.s.k = e.kind;
    },
    won(S, e, f) {
      const d = f.s.hp - e.hp;
      if (d > 0.5) S.heal(e, (d * f.n) / 3);
    },
  },
  style_army: {}, // (whoever stands ready: Support.set)
  style_time: {
    tick(S, dt, f) {
      if (S.gauge < 1 && !(S.stageT > 0) && S.hero.mv?.name !== 'brilliant') S.gauge = Math.min(1, S.gauge + dt / (f.n > 1 ? 15 : 30));
    },
  },

  // ================================================================================================ what THEY carry
  // Each of them changes HOW you fight him. All are announced or visible. main(S) = the one who carries it.
  foe_dragon: {
    // his blows burn, and where a heavy one lands the floor burns too
    foehit(S, x) {
      if (x.dst.role === 'hero' && x.src === main(S) && !x.dst.dead) burn(S, x.src, S.hero, 4, 2.6);
    },
    foefire(S, e, f) {
      if (e !== main(S) || (e.mv.pow || 0) < 3) return;
      const r = e.mv.hit?.off || e.mv.hit?.len * 0.6 || 1.5;
      S.support.later(0.12, null, (cut) => {
        if (!cut && !e.dead)
          S.zone({
            x: clamp(e.x + fx(e.yaw) * r, -11, 11),
            z: clamp(e.z + fz(e.yaw) * r, -11, 11),
            r: 1.7,
            life: 3.2,
            dmg: 4,
            side: 'b',
            owner: e,
            kind: 'burn',
          });
      });
    },
  },
  foe_berlin: {
    // a wall in front of everything. Break it, and he stands there without it for a while
    onFoe(S, e, f) {
      f.s.e = e;
      f.s.max = 46 + 16 * S.level;
      f.s.wall = f.s.max;
      f.s.t = 0;
      e.wall01 = 1;
    },
    start(S, f) {
      S.emit('foeWall', { ent: f.s.e, up: true });
    },
    take(S, x, f) {
      if (f.s.wall <= 0) return;
      f.s.wall -= x.dmg * (x.h.pow >= 3 ? 1.6 : 1);
      x.dst.wall01 = Math.max(0, f.s.wall / f.s.max);
      if (f.s.wall <= 0) {
        f.s.t = 0;
        S.emit('foeWall', { ent: x.dst, up: false });
        S.stagger(x.dst, x.h, 1.7);
        S.mark('!', 'Open file', x.dst, 2);
      } else if (!ray(S, x))
        S.emit('block', {
          src: x.src,
          dst: x.dst,
          x: x.h.x ?? x.dst.x,
          z: x.h.z ?? x.dst.z,
          dx: x.h.dx,
          dz: x.h.dz,
          power: x.h.pow,
          wall: true,
        });
      return ray(S, x) ? undefined : 0;
    },
    tick(S, dt, f) {
      const e = f.s.e;
      if (e && !e.dead && f.s.wall <= 0 && (f.s.t += dt) > 13) {
        f.s.wall = f.s.max;
        e.wall01 = 1;
        S.emit('foeWall', { ent: e, up: true });
      }
    },
  },
  foe_hedgehog: {
    // every fifth hit the spikes come out: count, and step back
    take(S, x, f) {
      const e = x.dst;
      if (x.h.dot || (e.stag > 0 && f.s.n === 4)) return;
      f.s.n = (f.s.n || 0) + 1;
      e.spikes = f.s.n / 5;
      if (f.s.n >= 5) {
        f.s.n = 0;
        const T = S.trap(e, e.x, e.z, 3.3, 0.5, 16, {
          kind: 'spikes',
          kb: 3.6,
          then: () => {
            e.spikes = 0;
            S.emit('fx', { kind: 'spikes', x: e.x, z: e.z, side: 'b' });
          },
        });
        f.s.T = T;
      }
    },
    tick(S, dt, f) {
      const T = f.s.T,
        e = main(S);
      if (T?.live && e) {
        T.x = T.px = e.x;
        T.z = T.pz = e.z;
      }
    },
  },
  foe_stonewall: {
    // standing, he is a wall. Hit him while he strikes, or right after
    take(S, x, f) {
      const e = x.dst;
      if (!e.mv && e.stag <= 0 && e.stun <= 0.05 && !ray(S, x)) {
        S.emit('block', { src: x.src, dst: e, x: x.h.x ?? e.x, z: x.h.z ?? e.z, dx: x.h.dx, dz: x.h.dz, power: 1, wall: true });
        return x.dmg * 0.25;
      }
    },
    tick(S, dt, f) {
      const e = main(S);
      if (e) e.stone = clamp((e.stone || 0) + (e.mv || e.stag > 0 ? -5 : 4) * dt);
    },
  },
  foe_fianchetto: {
    // every blow sends blades down the diagonals
    foefire(S, e, f) {
      if (e !== main(S)) return;
      for (let i = 0; i < 4; i++)
        bolt(S, e, TAU / 8 + (i * TAU) / 4, { dmg: 12, speed: 11.5, r: 0.55, kb: 1.4, life: 2.4, pow: 2, poise: 0 });
    },
  },
  foe_greek: {
    // where he strikes, he leaves something
    foespent(S, e, f) {
      if (e !== main(S) || e.dead) return;
      const T = S.hero,
        n = 1 + (S.level > 1 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const a = S.rng() * TAU,
          r = i ? 2.6 : 0.4;
        S.trap(e, clamp(T.x + Math.sin(a) * r, -11, 11), clamp(T.z + Math.cos(a) * r, -11, 11), 2.1, 1.15 + i * 0.25, 13, { kind: 'gift' });
      }
    },
  },
  foe_windmill: {
    // faster and faster, until a heavy blow stops him
    onFoe(S, e, f) {
      f.s.e = e;
      f.s.v = 1;
    },
    foespent(S, e, f) {
      if (e === f.s.e) {
        f.s.v = Math.max(0.58, f.s.v * 0.9);
        e.quick = f.s.v;
        e.spin = 1 - (f.s.v - 0.58) / 0.42;
      }
    },
    hit(S, x, f) {},
    foehit(S, x, f) {
      if (x.dst === f.s.e && x.h.pow >= 3) {
        f.s.v = 1;
        x.dst.quick = 1;
        x.dst.spin = 0;
        S.emit('fx', { kind: 'halt', x: x.dst.x, z: x.dst.z });
      }
    },
  },
  foe_poisoned: {
    // a cloud around him that comes and goes
    tick(S, dt, f) {
      const e = main(S);
      if (!e || e.dead) return;
      f.s.t = (f.s.t || 0) + dt;
      const on = f.s.t % 7.5 > 4.2;
      if (on !== !!f.s.on) {
        f.s.on = on;
        if (on)
          f.s.Z = S.zone({
            x: e.x,
            z: e.z,
            r: 3,
            life: 3.3,
            dmg: 4,
            every: 0.45,
            tick: 0.7,
            side: 'b',
            owner: e,
            kind: 'poison',
            follow: e,
          });
      }
      if (f.s.Z && on) {
        f.s.Z.x = e.x;
        f.s.Z.z = e.z;
      }
    },
  },
  foe_zugzwang: {
    // whoever stands still, loses
    tick(S, dt, f) {
      const h = S.hero;
      if (S.t < 2 || h.held || h.mv?.name === 'brilliant') return;
      f.s.t = h.speed > 1 || h.dash || h.inv > 0.3 ? Math.max(0, (f.s.t || 0) - dt * 4) : (f.s.t || 0) + dt;
      h.zug = clamp(f.s.t / 0.9);
      if (f.s.t > 0.9) {
        f.s.t = 0.55;
        S.chip(main(S), h, 5, 'zugzwang');
      }
    },
  },
  foe_smoke: {
    // after every blow he pushes you off. Go through it, or lose your moment
    foespent(S, e, f) {
      if (e !== main(S) || e.stag > 0) return;
      S.emit('burst', { ent: e, x: e.x, z: e.z, r: 3.4, side: 'b' });
      const h = S.hero,
        d = dist(e, h);
      if (d < 3.4 + h.r && h.inv <= 0 && !h.dash) {
        const k = 1 / (d || 1);
        S.push(h, (h.x - e.x) * k, (h.z - e.z) * k, 3.6);
      }
    },
  },
  foe_desperado: {
    // nearly lost, he throws himself at you
    tick(S, dt, f) {
      const e = main(S);
      if (!e || f.s.on || e.hp > e.maxHp * 0.36) return;
      f.s.on = true;
      e.quick = 0.7;
      e.speedMax *= 1.35;
      e.rage = 1;
      S.emit('rage', { ent: e });
      S.diff = { ...S.diff, rest: S.diff.rest * 0.35 };
    },
  },
  foe_zwischenzug: {
    // there is always one more move in between
    foespent(S, e, f) {
      if (e !== main(S) || f.s.busy || e.mv?.crash || S.rng() > 0.62) return;
      f.s.busy = true;
      const n = { p: 'bash', n: 'sweep2', b: 'sweep', r: 'fist2', q: 'cut2' }[e.kind];
      S.support.later(0.22, null, (cut) => {
        if (!cut && !e.dead && e.stag <= 0 && e.stun <= 0 && dist(e, S.hero) < 5 && e.moves[n]) {
          S.begin(e, e.moves[n], null, { w: 0.42 });
          e.yaw = yawOf(S.hero.x - e.x, S.hero.z - e.z);
        }
        S.support.later(1.4, null, () => {
          f.s.busy = false;
        });
      });
    },
  },
  foe_phalanx: {
    start(S, f) {
      const e = main(S);
      if (!e) return;
      const a = S.makeFoe('p', { role: 'add', x: clamp(e.x + 3, -11, 11), z: clamp(e.z - 1, -11, 11), yaw: Math.PI, hpMul: 0.55 });
      S.emit('spawn', { ent: a, summon: true });
      S.cover(a, e, e.x > 0 ? -1 : 1, -1);
    },
  },
  foe_immortal: {
    onFoe(S, e, f) {
      e.halo = 1;
    },
    foesave(S, e, f) {
      if (f.s.used || e.role !== 'enemy') return false;
      f.s.used = true;
      e.halo = 0;
      e.hp = Math.round(e.maxHp * 0.35);
      S.emit('immortal', { ent: e });
      S.stagger(e, null, 1.2);
      e.inv = 1.2;
      S.emit('slowmo', { scale: 0.3, time: 500 });
      S.mark('!!', 'Immortal', e, 0);
      S.trap(e, e.x, e.z, 4.5, 1.1, 18, { kind: 'blast', kb: 4 });
      return true;
    },
  },
  foe_accelerated: {
    tick(S, dt, f) {
      const e = main(S);
      if (!e || e.dead || e.y > 1) return;
      f.s.d = (f.s.d || 0) + Math.hypot(e.x - (f.s.x ?? e.x), e.z - (f.s.z ?? e.z));
      f.s.x = e.x;
      f.s.z = e.z;
      if (f.s.d > 2.3) {
        f.s.d = 0;
        S.zone({ side: 'b', owner: e, x: e.x, z: e.z, r: 1.05, life: 2.3, dmg: 3, tick: 0.45, kind: 'burn', trail: true });
      }
    },
  },
  foe_liver: {
    foehit(S, x) {
      const e = main(S);
      if (x.dst.role === 'hero' && x.src === e && !e.dead) {
        S.heal(e, x.dmg * 2.5);
      }
    },
  },
  foe_deeper: {
    onFoe(S, e) {
      e.reads = true;
    },
  },
};
const main = (S) => (S.foe && S.foe.role === 'enemy' && !S.foe.dead ? S.foe : null);

// damage over time runs here
export function stepDots(S, dt) {
  for (const e of S.ents)
    if (e.dots && !e.dead)
      for (const k in e.dots) {
        const d = e.dots[k];
        if (d.left <= 0) continue;
        d.left -= dt;
        d.tick -= dt;
        if (d.tick <= 0) {
          d.tick += 0.5;
          S.chip(d.src, e, d.dps * 0.5, k);
        }
      }
}
