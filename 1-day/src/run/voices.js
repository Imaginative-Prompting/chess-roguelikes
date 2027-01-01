// Who says what, and when. The pieces talk to YOU, about what you just did. The arbiter calls the game that goes on outside.
// One voice at a time. A line only comes back when all the others that would fit have been heard too.
//   say(id | [ids], {prio, delay, wait, pos, vol, far, chance, gap})      call(record, {far, prio})
//   prio 0 filler   1 bark (dropped when somebody speaks)   2 answer to something you did (waits, cuts a bark)   3 story (always)
import { LINES, CAST } from './lines.js';
import { sqName, sqX, sqZ } from '../core/math.js';

const PAWNS = ['pa', 'pb', 'pc'];
const has = (id) => !!LINES[id];
/** all lines whose id is stem or stem + number */
const family = (stem, from = 1) => {
  const out = [];
  if (from === 1 && has(stem)) out.push(stem);
  for (let i = from; has(stem + i); i++) out.push(stem + i);
  return out;
};
const WHO = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
/** a move the way he says it, for whoever doesn't read chess: "Knight takes f6. Check." */
export const inWords = (r) =>
  (r.castle
    ? `Castles ${(r.to & 7) === 6 ? 'short' : 'long'}`
    : `${WHO[r.kind]}${r.capture ? ' takes' : ''} ${sqName(r.to)}${r.promo ? ', queen' : ''}`) + (r.check ? '. Check.' : '.');
export const clean = (text) =>
  text
    .replace(/\[[^\]]*\]\s*/g, '')
    .replace(/([.!?])\s*\.\.\.\s*/g, '$1 ')
    .replace(/\s*\.\.\.\s*/g, '… ')
    .replace(/…\s([.,!?])/g, '…$1')
    .trim();

// A few lines are only true at certain times: you did it as a pawn, he has castled (or did it before your eyes), he didn't castle long, it was you who came in
const home = (V, ...Q) => Q.includes(V.kingAt),
  TRUE = {
    a_mate2: (V) => V.run?.form === 'p',
    a_offer3: (V) => V.run?.level === 1,
    a_mate2_3: (V) => home(V, 57, 58, 62, 63),
    k2_hit1: (V) => home(V, 57, 58, 62, 63) || /k[rq]/.test(V.foe?.guard || ''),
    k2_die1: (V) => !home(V, 56, 57, 58),
    k1_enter3: (V) => !V.foe?.came,
  };

export class Voices {
  constructor(G) {
    this.G = G;
    this.t = 0;
    this.queue = [];
    this.now = null;
    this.heard = { ...(G.settings.get('stats').heard || {}) };
    this.next = {};
    this.dur = {};
    this.lately = [];
    this.sprite = null;
    this.foe = null;
    this.run = null;
    const get = (f) =>
      fetch(new URL('../../assets/voices/' + f, import.meta.url))
        .then((r) => r.json())
        .catch(() => null);
    get('voices.json').then((j) => {
      if (j) this.dur = j;
    });
    get('arbiter.json').then((j) => {
      this.words = j;
    });
    const on = (t, f) =>
      G.bus.on(t, (e) => {
        try {
          f.call(this, e || {});
        } catch (x) {
          console.warn('[voices]', t, x);
        }
      });
    for (const t in BOARD) on(t, BOARD[t]);
    on('fight', (e) => {
      const f = FIGHT[e.t];
      if (f) f.call(this, e);
    });
  }

  // --- the one channel -------------------------------------------------------------------------------------------------
  // blow: the line belongs to a great blow of his: it cuts off whatever is being chatted.  only: () => is it still true when his turn to speak comes?
  say(id, { prio = 1, delay = 0, wait, pos = null, vol = 1, far = false, chance = 1, then, only, blow = false } = {}) {
    if (Array.isArray(id)) id = this.pick(id);
    if (!id || !has(id) || (chance < 1 && Math.random() > chance)) return 0;
    this.queue.push({
      id,
      prio,
      at: this.t + delay,
      until: this.t + delay + (wait ?? [0.05, 0.25, 2.2, 9][prio]),
      pos,
      vol,
      far,
      then,
      only,
      blow,
    });
    return delay + (this.dur[id] || 2);
  }
  /** the least heard of these lines, and not one of the last thirty */
  pick(ids) {
    let best = 1e9,
      list = [];
    for (const id of ids) {
      if (!has(id) || (TRUE[id] && !TRUE[id](this))) continue;
      const n = this.heard[id] || 0;
      if (n < best) {
        best = n;
        list = [id];
      } else if (n === best) list.push(id);
    }
    const L = list.filter((id) => !this.lately.includes(id));
    if (L.length) list = L;
    return list[Math.floor(Math.random() * list.length)];
  }
  /** not more often than every sec seconds */
  every(key, sec) {
    if (this.t < (this.next[key] || 0)) return false;
    this.next[key] = this.t + sec;
    return true;
  }
  hush() {
    this.queue.length = 0;
    this.now?.h?.stop?.(0.15);
    this.now?.cap?.stop();
    this.now = null;
  }

  update(rdt) {
    if (this.G.time.paused) return;
    this.t += rdt;
    if (this.now && this.t >= this.now.end) {
      const n = this.now;
      this.now = null;
      this.ended = n.end;
      n.then?.();
    }
    // The lines deserve silence around them: in a fight nobody chats before it has been quiet for three seconds (what you have to hear, 2.4 and more, never waits)
    if (!this.queue.length) return;
    let pick = null;
    const quiet = this.G.flow?.name === 'fight' && this.foe && !this.foe.dead ? this.t - (this.ended ?? -9) : 9;
    for (const q of this.queue)
      if (q.at <= this.t && (!pick || q.prio > pick.prio) && (quiet > 3 || q.prio >= 2.4) && (!q.only || q.only())) pick = q;
    if (pick) {
      const n = this.now,
        cuts = (a, b) => (a.prio > b.prio + 0.9 && !a.words) || (a.blow && !b.blow && b.prio < 2.5);
      // Nobody begins a sentence that will be broken off: is a weightier one already waiting for his time, this one keeps quiet. And the arbiter lets you finish when you have little left to say (himself he hardly ever interrupts)
      const soon = pick.id && this.queue.some((q) => q.at > this.t && q.at < this.t + (this.dur[pick.id] || 2) * 0.8 && cuts(q, pick));
      const arb = (q) => q?.id && LINES[q.id][0] === 'arb',
        left = n ? n.end - this.t : 0,
        polite = n?.id && arb(pick) && left < (arb(n) ? 2.8 : 1.3) && pick.until - this.t > left + 0.1;
      if (!soon && !polite && (!n || cuts(pick, n))) {
        this.queue.splice(this.queue.indexOf(pick), 1);
        this.start(pick);
      }
    }
    this.queue = this.queue.filter((q) => q.until > this.t || q.at > this.t);
  }
  start(q) {
    this.now?.h?.stop?.(0.1);
    this.now?.cap?.stop();
    const { G } = this,
      A = G.audio;
    if (q.words) {
      // chess words out of the sprite, laid one behind the other
      let d = 0;
      for (const w of q.words) {
        const c = this.words?.[w];
        if (!c) continue;
        if (d) d += w === 'check' || w === 'mate' ? 0.16 : w === 'promo' ? 0.1 : 0.02;
        if (this.sprite && A?.live?.())
          A.buffer(this.sprite, c[0], c[1], { bus: 'voice', delay: d, vol: q.vol, send: q.far ? 0.8 : 0.06, lp: q.far ? 2600 : 0 });
        d += c[1];
      }
      this.now = { prio: q.prio, end: this.t + d + 0.12 };
      if (q.sq != null) G.bus.emit('voice:square', { sq: q.sq, side: q.side, dur: d });
      if (q.text && G.run?.blindfold) this.now.cap = G.ui?.caption?.('Arbiter', q.text, d + 0.9);
      return;
    }
    const who = LINES[q.id][0],
      cast = CAST[who],
      d = this.dur[q.id] || 2;
    this.heard[q.id] = (this.heard[q.id] || 0) + 1;
    if (this.lately.push(q.id) > 30) this.lately.shift();
    const h = A?.voice?.(q.id, { pos: q.pos, vol: q.vol, prio: q.prio, far: q.far, who: 'one' });
    this.now = { id: q.id, prio: q.prio, blow: q.blow, end: this.t + d + 0.1, h, then: q.then };
    this.now.cap = G.ui?.caption?.(cast.name, clean(LINES[q.id][1]), d + 0.4, {
      side: who === 'arb' ? '' : who[0] === 'o' || who === 'you' ? 'w' : 'b',
    });
    G.bus.emit('voice', { id: q.id, who, dur: d, pos: q.pos });
  }

  // --- the arbiter calls a move: "Knight takes f6. Check." ------------------------------------------------------------------
  call(rec, { far = false, prio = 0.6, delay = 0, wait = 0.6 } = {}) {
    if (!this.words) return;
    const w = [],
      to = sqName(rec.to);
    if (rec.castle) w.push((rec.to & 7) === 6 ? 'short' : 'long');
    else w.push(rec.kind + (rec.capture ? 'x' : ''), to);
    if (rec.promo) w.push('promo');
    if (rec.check) w.push('check');
    this.words2(w, inWords(rec), { far, prio, delay, wait, sq: rec.to, side: rec.side });
  }
  words2(words, text, { far = false, prio = 0.6, delay = 0, wait = 0.6, vol, sq, side } = {}) {
    if (!this.sprite && !this.loading && this.G.audio?.fetchBuf) {
      this.loading = true;
      this.G.audio
        .fetchBuf('../voices/arbiter.mp3')
        .then((b) => {
          this.sprite = b;
        })
        .catch((e) => console.warn('arbiter', e.message));
    }
    this.queue.push({ words, text, prio, far, at: this.t + delay, until: this.t + delay + wait, vol: vol ?? (far ? 0.5 : 0.8), sq, side });
  }

  // --- who is he? -----------------------------------------------------------------------------------------------------------
  // every pawn keeps the voice he was born with
  voiceOf(kind, sq, level) {
    return kind === 'p' ? PAWNS[(sq * 7 + (level || 1) * 3 + (this.run?.seed || 0)) % 3] : kind === 'k' ? 'k' + (level || 1) : kind;
  }
  fam(stem) {
    return this.foe ? family(this.foe.v + '_' + stem) : [];
  }
  at(e) {
    const c = this.foe;
    return e && c ? { x: c.cx + e.x, y: 2, z: c.cz + e.z } : null;
  }
  bark(stem, { p = 0.5, gap = 6, ...o } = {}) {
    const f = this.foe;
    if (!f || f.dead || !this.every('bark', gap) || Math.random() > p) return;
    this.say(this.fam(stem), { prio: 1, pos: this.at(f.ent), ...o });
  }

  // the first words, while the square is still opening under us: what is it about you that he notices?
  greeting(e) {
    const { run } = this,
      f = this.foe,
      k = e.enemy,
      me = run.form,
      L = [],
      add = (stem, w) => {
        const l = this.fam(stem);
        if (l.length) L.push([l, w]);
      };
    if (e.nemesis) return this.fam('again'); // he wears your scarf, and knows it
    if (e.boss) {
      const n = run.level,
        g = e.guard;
      if (n === 2 && g === 'kq') return ['k2_enterq'];
      if (n > 1 && g === 'k') return this.fam('alone');
      add('as_' + me, 2);
      add('enter', 3);
    } else if (e.sacrifice) return this.fam('sac');
    else if (k === 'q' && this.afterSac) {
      this.afterSac = false;
      return this.fam('sac');
    } else if (e.again && Math.random() < 0.7 && this.fam('room').length) return this.fam('room');
    else {
      if (k !== 'p' && k === me && this.fam('same').length) return this.fam('same');
      if (this.took[k] && this.fam('pair').length && !this.saidPair[k]) {
        this.saidPair[k] = true;
        return this.fam('pair');
      }
      if (k === 'p' && me !== 'p') add('big', 3);
      if (run.fights >= 5) add('fame', 1.5);
      if (run.hp < run.maxHp * 0.35) add('weak', 2.5);
      if (f.carry) add('gift', 2);
      add(e.initiative === 'enemy' ? 'att' : 'enter', 3);
      if (e.initiative === 'enemy') add('enter', 0.6);
    }
    let s = 0;
    for (const x of L) s += x[1];
    let r = Math.random() * s;
    for (const [l, w] of L) if ((r -= w) <= 0) return l;
    return this.fam('enter');
  }
}

// ---------------------------------------------------------------------------------------------------------------- on the board
const BOARD = {
  'run:start'({ mode }) {
    this.run = this.G.run;
    this.took = {};
    this.saidPair = {};
    this.holds = 0;
    this.afterSac = false;
    this.hush();
    this.began = true;
    const st = this.G.settings.get('stats'),
      again = st.runs > 0;
    this.G.settings.set('stats', { ...st, runs: st.runs + 1 });
    if (this.run.practice?.what === 'fight') return;
    if (mode === 'blindfold') this.say('a_blind1', { prio: 3, delay: 0.6 });
    else if (mode === 'demo') this.say('a_demo1', { prio: 3, delay: 0.5 });
    else if (mode === 'practice') this.say('a_practice1', { prio: 3, delay: 0.5 });
    else if (!this.G.flow?.opened) this.say(again ? family('a_again') : 'a_begin', { prio: 3, delay: 0.5 });
  },
  'level:start'({ n, resumed, great, manner, why }) {
    this.took = {};
    this.saidPair = {};
    this.holds = 0;
    this.level = n;
    this.near = this.checked = false;
    if (resumed) {
      this.say(
        family('a_adj').filter((x) => n < 3 || x !== 'a_adj3'),
        { prio: 3, delay: 1.3 },
      );
      return;
    }
    if (this.run?.blindfold && n === 1) this.say('a_blind2', { prio: 3, delay: 3.4 });
    else if (great) this.say('a_gg_' + great.id, { prio: 3, delay: 0.9 });
    else {
      this.say([...family('a_lv' + n), ...family('a_lv' + n + '_')], { prio: 3, delay: n === 1 ? 0.8 : 0.9 });
      if (manner) this.say(family((why ? 'a_read_' : 'a_man_') + manner), { prio: 3, delay: 4.2, wait: 6 });
      else
        this.say(n === 1 ? ['ok_go1', 'ok_go2', 'ok_go3'] : n === 2 ? ['ok_go1', 'ok_go3'] : ['ok_go4', 'ok_go4', 'ok_go3'], {
          prio: 2,
          delay: 5.4,
          wait: 5,
          chance: 0.75,
        });
    }
    this.near = this.checked = false;
    if (this.G.flow?.carriers().length) this.say(family('a_gifts'), { prio: 2, delay: 11, wait: 5, chance: n === 1 ? 0.7 : 0.3 });
    this.G.audio?.preload?.(['a_fight1']);
  },
  'nemesis:seen'() {
    this.say(family('a_scarf'), { prio: 3, delay: this.run?.blindfold ? 7 : 4.4, wait: 9 });
  },
  'nemesis:beaten'({ by }) {
    if (by === 'hero') this.say(family('a_gotback'), { prio: 2, delay: 1.6, wait: 5 });
    else this.say('o' + by + '_scarf', { prio: 2, delay: 0.5, wait: 6, far: this.G.flow?.name === 'fight' });
  },
  'hero:taken'() {
    const v = this.lastFoe;
    if (v && this.G.run?.robbed) this.say(family(v + (this.G.run.robbed.again ? '_twice' : '_keep')), { prio: 3, delay: 0.5, wait: 4 });
  },
  'board:move'(e) {
    const blind = this.run?.blindfold,
      fight = e.during === 'fight';
    if (e.by !== 'hero') this.pending = null;
    if (blind) {
      this.call(e, { far: fight, prio: 2.4, wait: 12 });
      return;
    }
    if (e.fight) return; // the meeting speaks for itself
    if (e.side === 'b' && e.capture && this.every('fall', 14))
      this.say(family('o' + e.capture + '_fall'), {
        prio: 2,
        delay: fight ? 1.2 : 1.45,
        wait: 1.5,
        far: fight,
        vol: 0.85,
        pos: fight ? null : { x: sqX(e.to), y: 10, z: sqZ(e.to) },
      });
    if (fight) {
      if (e.matters) this.call(e, { far: true, wait: 1.6 });
      return;
    }
    if (e.by === 'hero') {
      if (e.promo) this.say(family('a_promo'), { prio: 3, delay: 1.1 });
      else if (e.check) {
        this.words2(['check'], 'Check.', { delay: 0.7, wait: 2, prio: 2 });
        if (!this.checked) {
          this.checked = true;
          this.king('check', 1.6);
        }
      } else this.nearKing(e.to);
      this.mark(e);
      return;
    }
    this.call(e, { wait: 1.2 });
  },
  'board:chosen'(e) {
    if (e.type === 'hold') {
      if (e.asked && !e.asked.real) this.holds = 0;
      else if (++this.holds >= 3 && this.every('hold', 60)) {
        this.say(family('a_hold'), { prio: 2, delay: 1.6 });
        this.holds = 0;
      }
    } else if (e.type === 'move') {
      this.holds = 0;
      const m = e.move;
      this.pin = !!m?.victim && m.tied?.some((t) => t.side === 'b');
      if (m?.kind === 'move' && m.threats?.length && !m.support?.length && this.every('covered', 70))
        this.say(family('a_covered'), { prio: 2, delay: 1, chance: 0.7 });
    }
    this.turnT = 0;
  },
  'board:turn'() {
    this.turnT = 0;
    this.thought = 0;
  },
  'board:hover'(e) {
    // your own people tell you where they can reach
    const m = e.move;
    if (!m || !m.support?.length || this.run?.blindfold || !this.every('cover', 34) || Math.random() > 0.55) {
      return;
    }
    const s = m.support[Math.floor(Math.random() * m.support.length)];
    this.say(family('o' + s.kind + '_cover'), { prio: 1, delay: 0.25, pos: { x: sqX(s.from), y: 20, z: sqZ(s.from) }, vol: 0.8 });
  },
  gift({ from }) {
    this.say(family(from === 'king' ? 'a_left' : 'a_env'), { prio: 2, delay: 0.25, wait: 6 });
  },
  'king:stands'() {
    this.say(family('a_stands'), { prio: 3, delay: 0.5 });
    this.king('stands', 1, 3);
  },
  'board:noted'(e) {
    if (this.every('noted', 45)) this.say(family('a_plan'), { prio: 1.2, delay: 0.9, wait: 4, far: e.during === 'room' });
  }, // the army plays what you have drawn
  'board:foreseen'(e) {
    if (this.every('foreseen', 45)) this.say(family('a_saw'), { prio: 1.4, delay: 1, wait: 4, far: e.during === 'room' });
  }, // and he what you had seen coming
  'board:chalk'(e) {
    if (e.first) this.say('a_notes1', { prio: 1, delay: 0.5, wait: 3 });
  }, // the first arrow in somebody's life: a real rule of tournaments (the Laws, 11.3), and nobody keeps it here
  'board:letgo'(e) {
    if (this.run && !this.run.demo && e.sq === this.G.pieces.hero?.sq && this.every('touched', 200))
      this.say('a_touch1', { prio: 1, delay: 0.35, wait: 1 });
  }, // taken into the hand and put back: touch move, but nobody is that strict here
  'king:waits'() {
    if (this.every('waits', 20)) {
      if (this.level === 2) this.say('k2_stands2', { prio: 2, delay: 0.2, wait: 3 });
      else this.king('stall', 0.2);
    }
  }, // alone, and no move left that would be one: it is his turn, and he lets it pass
  'board:nope'({ sq, kind, side, hero }) {
    if (!kind || hero || this.run?.blindfold || !this.every('nope', 7)) return;
    this.say(family((side === 'w' ? 'o' + kind : this.voiceOf(kind, sq, this.level)) + '_no'), {
      prio: 1,
      delay: 0.1,
      wait: 0.5,
      pos: { x: sqX(sq), y: 20, z: sqZ(sq) },
      vol: 0.9,
    });
  },
  'board:power'({ id }) {
    if ((id === 'illegal' || id === 'castling' || id === 'nightrider') && this.every(id, 60))
      this.say(family('a_' + id), { prio: 2, delay: 0.5, wait: 4 });
  },
  'board:back'() {
    if (this.every('back', 45)) this.say(family('a_jadoube'), { prio: 2, delay: 0.4 });
  },
  'board:draw'() {
    this.say(family('a_draw'), { prio: 3, delay: 0.2 });
  },
  'board:touch'() {
    this.say(family('a_touch'), { prio: 2 });
  },
  'board:again'() {
    this.say(family('a_intermezzo'), { prio: 2, delay: 0.3 });
  },
  'run:style'({ id, step, main }) {
    if (main && this.run?.practice?.what !== 'fight')
      this.say(family(step > 1 ? 'a_st5_' : 'a_st_' + id), { prio: 3, delay: 1.2, wait: 6 });
  },
  'power:gained'() {
    if (this.run?.list().length === 6 && this.every('loaded', 600)) this.say(family('a_loaded'), { prio: 2, delay: 2.5, wait: 4 });
  },
  'room:secret'({ id }) {
    this.say(family('a_' + id), { prio: 2, delay: 0.9, wait: 4, far: true, vol: 0.95 });
  },
  'run:rest'() {
    this.say(family('you_rest'), { prio: 2, delay: 0.15, wait: 2 });
    if (this.every('rest', 500)) this.say(family('a_rest'), { prio: 2, delay: 2.6, wait: 4 });
  },
  'board:remark'() {
    if (this.every('remark', 40)) this.say(family('a_remark'), { prio: 2, delay: 0.5, wait: 4 });
  },
  'board:yours'({ real }) {
    if (this.greatYou === real?.id) return;
    this.greatYou = real?.id;
    this.say('a_gyou1', { prio: 2, delay: 1, wait: 6 });
  }, // a great game: here it was the pawn's move, and the pawn is you
  'board:real'(e) {
    // a great game: as it was, or not any more
    if (e.over) {
      if (e.over === 'end' || e.n > 1 || Math.random() < 0.5)
        this.say(family(e.over === 'end' ? 'a_tend' : 'a_tlost'), {
          prio: 2,
          delay: 1.2,
          wait: 6,
          far: this.G.flow?.name === 'fight',
          vol: 0.95,
        });
    } else if (e.by === 'hero' && this.every('real', 90)) this.say(family('a_real'), { prio: 2, delay: 1, wait: 4 });
  },
  'board:wish'(w) {
    // one of our own could do more now than you can
    if (w.real) {
      if (this.greatHint !== w.real.id) {
        this.greatHint = w.real.id;
        this.say('a_ghold1', { prio: 2, delay: 1.2, wait: 6 });
      }
      return;
    }
    if ((this.run?.demo && !this.run.fights) || !this.every('let', 26)) return;
    const P = (sq) => ({ x: sqX(sq), y: 20, z: sqZ(sq) }),
      own = w.hang && w.hang.sq !== w.from && Math.random() < 0.45 ? family('o' + w.hang.kind + '_hang') : [];
    if (own.length) this.say(own, { prio: 2, delay: 0.7, wait: 3, pos: P(w.hang.sq) });
    else this.say(family('o' + w.kind + (w.hang?.sq === w.from ? '_hang' : '_let')), { prio: 2, delay: 0.7, wait: 3, pos: P(w.from) });
  },
  // he wears your colour (run/favour.js): he thanks you, and once he comes
  'board:favour'({ sq, kind, why, during }) {
    if (why === 'heir') {
      this.say('o' + kind + '_heir1', {
        prio: 2,
        delay: 1,
        wait: 5,
        far: during === 'fight',
        pos: during === 'fight' ? undefined : { x: sqX(sq), y: 20, z: sqZ(sq) },
      });
      return;
    }
    this.say(family('o' + kind + '_colour'), { prio: 3, delay: 0.35, wait: 4, pos: { x: sqX(sq), y: 20, z: sqZ(sq) } });
    if (this.every('colour', 1200)) this.say('a_colour1', { prio: 2, delay: 3.2, wait: 6 });
    else if (this.every('colour2', 600)) this.say('a_colour2', { prio: 1, delay: 3.2, wait: 5 });
  },
  which({ level }) {
    // the question first; who sits over there is said when you know who you are
    this.kept = this.queue.filter((q) => /^a_(man|read)/.test(q.id || ''));
    this.queue = this.queue.filter((q) => !this.kept.includes(q));
    this.say(level > 1 && this.every('which', 1200) ? 'a_which3' : family('a_which').filter((x) => x !== 'a_which3'), {
      prio: 3,
      delay: 0.4,
      wait: 5,
    });
  },
  'which:chosen'({ quiet, hot, sq }) {
    const file = sq & 7;
    this.queue = this.queue.filter((q) => !/^a_which/.test(q.id || ''));
    for (const q of this.kept || []) this.queue.push({ ...q, at: this.t + 1.2, until: this.t + 9 });
    const said = this.kept?.length;
    this.kept = null;
    if (!said && (quiet || hot) && this.every('chose', 240))
      this.say(
        quiet ? (file === 0 || file === 7 ? family('a_quiet') : 'a_quiet2') : file > 1 && file < 6 ? family('a_thick') : 'a_thick2',
        { prio: 2, delay: 0.7, wait: 4 },
      );
  }, // ("from the edge", "from the middle": only if it is true)
  // the army listens (run/orders.js)
  'board:hand'({ on, sq, kind, map, ways }) {
    if (on && map && (ways ? this.every('hand', 9) : this.every('refuse', 2)))
      this.say(family('o' + kind + (ways ? '_hand' : '_bad')), {
        prio: 1,
        delay: 0.05,
        wait: 0.5,
        pos: { x: sqX(sq), y: 20, z: sqZ(sq) },
        vol: 0.9,
      });
  },
  'board:call'({ here, fate }) {
    if (!here && this.every('nobody', 1.6))
      this.say(fate === 'moved' ? 'a_moved1' : fate === 'fell' ? 'a_fell1' : family('a_nobody'), { prio: 2, delay: 0.2, wait: 0.7 });
  },
  'board:refuse'({ from, kind, no }) {
    if (this.every('refuse', 2))
      this.say(family('o' + kind + '_' + no).length ? family('o' + kind + '_' + no) : family('o' + kind + '_bad'), {
        prio: 2,
        delay: 0.05,
        wait: 0.5,
        pos: { x: sqX(from), y: 20, z: sqZ(from) },
      });
  },
  'board:order'({ kind, to, n }) {
    this.holds = 0;
    this.say(kind === 'k' ? ['ok_step1', 'ok_go3'] : family('o' + kind + '_go'), {
      prio: 2,
      delay: 0.1,
      wait: 1.5,
      pos: { x: sqX(to), y: 20, z: sqZ(to) },
    });
    if (n === 1 && this.every('order', 1500)) this.say('a_order1', { prio: 2, delay: 1.7, wait: 5 });
    else if (n > 2 && this.every('order2', 600)) this.say(family('a_order').slice(1), { prio: 1, delay: 1.7, wait: 4 });
  },
  'board:order:lost'({ during }) {
    if (this.every('sent', 90)) this.say(family('a_sent'), { prio: 2, delay: 1.7, wait: 5, far: during === 'fight' });
  },
  'board:favour:lost'() {
    this.say('a_wore1', { prio: 2, delay: 1.6, wait: 6, far: this.G.flow?.name === 'fight' });
  },
  'board:mercy'({ side }) {
    // somebody could have ended it, and left it to you
    if (side === 'w') {
      this.say('ok_mercy1', { prio: 2, delay: 0.4, wait: 3 });
      return;
    }
    this.king('mercy', 0.4, 2);
    if (this.every('mercy', 900)) this.say('a_mercy1', { prio: 1, delay: 3.4, wait: 5 });
  },
  'run:blind'({ on }) {
    this.say(on ? 'a_dark1' : 'a_dark2', { prio: 3, delay: on ? 0.1 : 0.9, wait: 3 });
  }, // the demo wears it once (flow.js darkOnce)
  'blind:knew'({ age }) {
    if (age >= 5 || this.every('knew', 90)) this.say(family('a_knew'), { prio: 2, delay: 0.5, wait: 3 });
  },
  'blind:forgot'({ kind }) {
    if (this.every('forgot', 60)) this.say('a_forgot_' + kind, { prio: 2, delay: 0.7, wait: 3 });
  },
  // the way has changed while you fought (board.js setNews)
  'board:changed'({ open, i, fight }) {
    if (i === 0 && fight && this.every('changed', 100))
      this.say(family(open ? 'a_opened' : 'a_closed'), { prio: 1, delay: 0.5, wait: 2.5 });
  },
  'board:judged'({ strong }) {
    if (strong && this.run?.has('device') && this.every('buzz', 150))
      this.say(family('a_buzz'), { prio: 1, delay: 0.7, wait: 1, chance: 0.6 });
  },
  'form:changed'({ from, to, why }) {
    if (why === 'taken' && !this.run.saidBecome) {
      this.run.saidBecome = true;
      this.say(family('a_become'), { prio: 2, delay: 2.4, wait: 4 });
    }
  },
  'pushin:start'(e) {
    this.queue = this.queue.filter((q) => q.prio >= 3);
    this.arrived = false;
    const { G, run } = this;
    this.foe = {
      kind: e.enemy,
      v: this.voiceOf(e.enemy, e.enemyFrom ?? e.sq, run.level),
      cx: sqX(e.sq),
      cz: sqZ(e.sq),
      ent: { x: 0, z: -4 },
      sacrifice: e.sacrifice,
      carry: e.carry,
      boss: e.boss,
      guard: e.guard,
      came: e.initiative === 'enemy',
      dead: false,
      t0: this.t,
    };
    if (e.boss) this.kingAt = e.sq;
    const v = (this.lastFoe = this.foe.v);
    G.audio?.preload?.([...family(v + '_hit'), ...family(v + '_die'), ...family(v + '_kill'), ...family(v + '_low')]);
    this.green = false;
    let arb = 0;
    if (e.boss && run.level === 3) this.say(family('a_luck'), { prio: 3 });
    else if (!G.settings.get('stats').met) {
      this.green = true;
      G.settings.set('stats', { ...G.settings.get('stats'), met: 1 });
      this.say('a_fight1', { prio: 3 });
    } else if (this.pin && e.initiative !== 'enemy' && this.every('pin', 60))
      arb = this.say(family('a_pin'), { prio: 2, delay: 0.15, wait: 1.5 });
    else if (e.again && this.every('room', 200)) arb = this.say(family('a_room'), { prio: 2, delay: 0.2, wait: 1.5, chance: 0.5 });
    this.helloAt = this.t + arb; // (the other one lets the arbiter finish)
    this.pin = false;
    this.hello = this.pick(this.greeting(e));
    if (this.hello) G.audio?.preload?.([this.hello]);
  },
  'pushin:dive'({ dur }) {
    // (the first fight of somebody's life: first he finds his hands, then the other one says something)
    this.say(this.hello, {
      prio: this.green ? 1.2 : 3,
      delay: this.green ? dur + 5.5 : Math.max(dur * 0.42, (this.helloAt || 0) - this.t + 0.2),
      wait: 5,
      pos: { x: this.foe.cx, y: 3, z: this.foe.cz - 4 },
    });
  },
  'pushin:arrive'() {
    this.arrived = true;
    this.stall = 0;
    this.next.bark = this.t + 5;
  },
  'fight:won'({ enemy, boss, time, hurt }) {
    this.took[enemy] = (this.took[enemy] || 0) + 1;
    const f = this.foe;
    if (f?.sacrifice) this.afterSac = true;
    this.foe = null;
    if (boss || this.run.practice?.what === 'fight') return;
    if (f?.sacrifice) this.say(family('a_queue'), { prio: 2, delay: 3.4, wait: 5 });
    else if (enemy === 'q' && this.every('her', 240)) this.say(family('a_her'), { prio: 2, delay: 2, wait: 5 });
    else if (hurt === 0 && time > 6) this.say(family('a_clean'), { prio: 2, delay: 1.4, chance: 0.7 });
    else if (time < 14) this.say(family('a_quick'), { prio: 2, delay: 1.4, chance: 0.6 });
    else if (time > 90) this.say(family('a_long'), { prio: 2, delay: 1.4, chance: 0.8 });
    else if (this.run.kills.length === 5) this.say(family('a_count'), { prio: 2, delay: 1.6 });
  },
  'level:won'({ n }) {
    this.say([...family('a_mate' + n), ...family('a_mate' + n + '_')], { prio: 3, delay: 0.35 });
    const alive =
      this.G.flow?.game
        ?.pieces()
        .filter((p) => p.side === 'w' && !p.hero)
        .map((p) => p.kind) || [];
    this.say(
      ['ok', ...(alive.includes('p') ? ['op'] : []), ...(alive.includes('n') ? ['on'] : [])].flatMap((k) => family(k + '_won')),
      { prio: 2, delay: 1, wait: 6 },
    );
  },
  'level:drawn'() {
    this.foe = null;
    this.say(family('a_agreed'), { prio: 3, delay: 0.35 });
  },
  rating({ score, best }) {
    if (score === 1 && best && this.every('peak', 900)) this.say(family('a_peak'), { prio: 2, delay: 6.5, wait: 8 });
    else if (!score && this.every('points', 1500)) this.say('a_points1', { prio: 2, delay: 9, wait: 8, chance: 0.6 });
  },
  'run:lost'({ by, level }) {
    const s = this.G.settings,
      st = s.get('stats');
    s.set('stats', {
      ...st,
      killer: by === 'k' ? 'k' + level : by,
      losses: (st.losses || 0) + 1,
      best: Math.max(st.best || 0, level),
      heard: this.heard,
    });
    this.say(family('a_lose'), { prio: 3, delay: 1.5 });
  },
  'run:won'() {
    const s = this.G.settings,
      st = s.get('stats');
    s.set('stats', {
      ...st,
      wins: (st.wins || 0) + 1,
      blindWins: (st.blindWins || 0) + (this.run.blindfold ? 1 : 0),
      killer: null,
      heard: this.heard,
    });
    this.say(family('a_win'), { prio: 3, delay: 2.2 });
  },
  pause({ on }) {
    if (on) {
      this.queue = this.queue.filter((q) => q.prio >= 2);
      this.now = null;
    } else if (this.every('resume', 400)) this.say('a_resume', { prio: 1 });
  },
};

// ---------------------------------------------------------------------------------------------------------------- in the square
const isFoe = (e) => e && e.side === 'b' && (e.role === 'enemy' || e.role === 'boss' || e.role === 'guard');
const FIGHT = {
  start() {
    if (this.foe) this.foe.t0 = this.t;
    const s = this.G.flow?.ft?.sim?.support?.list?.filter((x) => x.side === 'w');
    const mine = this.G.flow?.helper;
    if (mine) {
      this.G.flow.helper = null;
      this.say(family('o' + mine + '_asked'), { prio: 2, delay: 2.2, wait: 5 });
      this.every('ready', 25);
    } else {
      const b = s?.length && [...s].sort((a, c) => 'pkbnrq'.indexOf(c.kind) - 'pkbnrq'.indexOf(a.kind))[0];
      if (b && 'pk'.includes(b.kind) && this.every('ready', 25))
        this.say(family('o' + b.kind + '_ready'), { prio: 1.8, delay: 2.6, wait: 4 });
    }
    const g = this.foe?.guard;
    if (this.foe?.boss && this.run.level === 3 && g !== 'k') {
      const two = g !== 'kr' && (this.heard.k3_pair3 || 0) < (this.heard.k3_pair || 0);
      this.say(g === 'kr' ? family('r_guard') : two ? 'k3_pair3' : 'k3_pair', { prio: 3, delay: 1.2, wait: 8 });
      this.say(two ? 'k3_pair4' : 'k3_pair2', { prio: 3, delay: 1.4, wait: 12 });
    }
    if (this.foe?.boss && this.run.level === 2 && g === 'kq') this.say('q_pair2', { prio: 3, delay: 1, wait: 8 });
  },
  // 'Call me!' he says when you can call him, once in a fight, and only as long as it is true (he comes at once with your first blow, then he needs a while)
  supportReady(e) {
    const f = this.foe;
    if (e.side !== 'w' || 'pk'.includes(e.kind) || !f || f.dead || f.ready) return;
    const s = this.G.flow?.ft?.sim?.support?.list?.find((x) => x.side === 'w' && x.kind === e.kind && x.from === e.from);
    if (!s || s.now || !this.every('ready', 25)) return;
    f.ready = true;
    this.say(family('o' + e.kind + '_ready'), { prio: 1.8, delay: 0.2, wait: 4, only: () => s.cd <= 0 && !f.dead });
  },
  move(e) {
    if (e.ent?.role === 'hero') this.stall = 0;
    else if (this.foe && isFoe(e.ent)) this.foe.ent = e.ent;
  },
  hit(e) {
    const f = this.foe;
    if (!f) return;
    if (isFoe(e.dst)) {
      f.ent = e.dst;
      if (e.support && this.every('friends', 40)) this.bark('friends', { p: 0.6, gap: 0 });
      return;
    }
    if (e.dst?.role === 'hero' && isFoe(e.src)) {
      f.ent = e.src;
      f.hits = (f.hits || 0) + 1;
      this.stall = 0;
      if (e.dst.hp > 0)
        this.bark(e.dst.hp < e.dst.maxHp * 0.3 && this.fam('nearly').length ? 'nearly' : 'hit', { p: 0.55, gap: 8, delay: 0.35 });
    }
  },
  dodge(e) {
    if (e.perfect && this.every('missed', 22)) this.bark('missed', { p: 0.6, gap: 0, delay: 0.5 });
  },
  armorBreak(e) {
    if (isFoe(e.ent)) this.bark('broken', { p: 0.6, gap: 7, delay: 0.2 });
  },
  ult(e) {
    if (e.ent?.role !== 'hero') return;
    if (this.every('brill', 80)) this.say(family('a_brilliant'), { prio: 2, delay: 1.1, far: true, vol: 0.9 });
  },
  favour(e) {
    // {n: 'call' | 'come' | 'hit' | 'even', kind, x, z}
    const k = 'o' + String(e.kind).toLowerCase();
    if (!e.n || e.n === 'call') {
      this.queue = [];
      this.now = null;
      this.say(family(k + '_come'), {
        prio: 4,
        delay: 0,
        wait: 2,
        pos: e.dx !== undefined ? this.at({ x: e.dx * 9, z: e.dz * 9 }) : undefined,
      });
    } else if (e.n === 'even') {
      this.say(family(k + '_even'), { prio: 3, delay: 0.1, wait: 3, pos: e.ent ? this.at(e.ent) : undefined });
      if (this.every('owed', 300)) this.say(family('a_owed'), { prio: 2, delay: 1.8, wait: 6 });
    }
  },
  support(e) {
    if (e.side === 'w') {
      if (this.every('callus', 9)) this.say(family('o' + e.kind + '_call'), { prio: 2, wait: 0.4 });
    } else if (e.back && this.every('back_', 24)) this.say(family(e.kind + '_back'), { prio: 2, wait: 0.35, blow: true });
  }, // they take back: whoever covers him says so while his thread is on the floor
  mark(e) {
    if (e.name === 'Helpmate' && this.every('helpmate', 70)) this.say(family('a_helpmate'), { prio: 2, delay: 0.5, wait: 1.5 });
  },
  ram(e) {
    if (e.on === 'go' && this.foe?.kind === 'r' && this.every('ram', 40)) {
      this.stall = -3;
      this.say(family('r_ram'), { prio: 2.5, wait: 0.4, blow: true, pos: this.at(e.ent) });
    }
  },
  low(e) {
    const f = this.foe;
    if (isFoe(e.ent) && f && !f.low) {
      f.low = true;
      this.next.bark = this.t + 5;
      this.say(this.fam('low'), { prio: 2, delay: 0.25, pos: this.at(e.ent) });
    }
  },
  say(e) {
    // the brain of the enemy asks for a word: he has noticed something about you
    const f = this.foe;
    if (!f || f.dead) return;
    const L = e.line;
    if (L.startsWith('habit_')) {
      this.say(this.fam(L).length ? this.fam(L) : this.fam('habit'), { prio: 2, delay: 0.3, pos: this.at(e.ent) });
      return;
    }
    if (['grab', 'grabMiss', 'grabFree', 'seal', 'sealBurn', 'block', 'skewer', 'stuck', 'crown', 'crownHit', 'crownCatch'].includes(L)) {
      this.stall = -4;
      this.say(this.fam(L.toLowerCase()), { prio: 2.5, wait: 0.9, blow: true, pos: this.at(e.ent) });
      return;
    } // what he says to a great blow of his: now or never
    if (
      [
        'studied',
        'late',
        'smoke',
        'aim',
        'crash',
        'beckon',
        'between',
        'net',
        'backrank',
        'takeme',
        'lastrank',
        'crowned',
        'runner',
        'passant',
        'feinted',
        'corner',
      ].includes(L)
    ) {
      this.say(this.fam(L.toLowerCase()), { prio: L === 'late' ? 1 : 2, pos: this.at(e.ent) });
      return;
    }
    const third = this.run.level === 3;
    if (L === 'queenlost') this.say(third ? 'k3_qfall' : 'k2_qfall', { prio: 3, delay: 0.9 });
    else if (L === 'rooklost') {
      const l = this.pick(family(third ? 'k3_rfall' : 'k2_phase2'));
      this.say(l, {
        prio: 3,
        delay: 0.9,
        then: l === 'k2_phase22' ? () => this.say('a_five', { prio: 3, delay: 0.35, wait: 2, far: true, vol: 0.95 }) : null,
      });
    }
  },
  draw(e) {
    // {on: 'offer' | 'p' | 'agreed' | 'declined'}: he kneels and holds out his hand
    const f = this.foe;
    if (!f || e.on === 'p') return;
    const at = this.at(f.ent);
    this.queue = this.queue.filter((q) => q.prio >= 4);
    this.stall = -20;
    if (e.on === 'offer') {
      if (this.run) this.run.offered = true;
      this.say(this.fam('offer'), { prio: 3, delay: 0.7, wait: 4, pos: at });
      this.say(family('a_offer'), { prio: 2, delay: 4.6, wait: 2.5, far: true, vol: 0.95 });
    } else if (e.on === 'declined') {
      this.say(this.fam('declined'), { prio: 3, delay: 0.25, wait: 3, pos: at });
      this.say(family('a_declined'), { prio: 2, delay: 2.6, wait: 4, far: true, vol: 0.95, chance: 0.6 });
    } else if (e.on === 'agreed') {
      // blindfolded: he takes the cloth from your eyes himself (src/fight/view.js), and only then he speaks
      const veil = !!this.run?.blindfold;
      if (veil) this.say('a_unveil1', { prio: 3.2, delay: 0.3, wait: 3, far: true });
      this.say(this.fam('agreed'), { prio: 3, delay: veil ? 3 : 0.5, wait: 6, pos: at });
    }
  },
  check(e) {
    const f = this.foe;
    if (!f) return;
    this.words2(['check'], 'Check.', { prio: 2.9, wait: 3, far: false, vol: 0.9 });
    f.checks = (f.checks || 0) + 1;
    if (this.run.level === 3 && f.checks === 2 && this.run.offered && this.every('never', 900))
      this.say(family('a_never'), { prio: 2, delay: 5, wait: 6, far: true, vol: 0.95 });
    const l = f.checks === 1 && this.run.level !== 2 ? this.fam('phase2') : f.checks === 2 ? this.fam('low') : [];
    if (l.length) this.say(l, { prio: 3, delay: 1.1, pos: this.at(e.ent) });
  },
  mate(e) {
    const f = this.foe;
    if (!f) return;
    f.dead = true;
    this.hush();
    if (this.run.level === 3) this.say('you_mate', { prio: 3, delay: 0.75 });
    this.say(this.fam(e.net && this.fam('net').length ? 'net' : 'die'), {
      prio: 3,
      delay: this.run.level === 3 ? 2.6 : 0.9,
      pos: this.at(e.ent),
    });
  },
  death(e) {
    const f = this.foe;
    if (!f || e.ent?.role === 'hero') return;
    if (e.ent?.role === 'enemy' && !f.dead) {
      f.dead = true;
      this.queue = this.queue.filter((q) => q.prio >= 3);
      this.say(f.sacrifice && f.kind === 'r' ? family('r_sacdie') : this.fam('die'), {
        prio: 3,
        delay: 0.12,
        wait: 2,
        pos: this.at(e.ent),
      });
    }
  },
  turn(e) {
    const f = this.foe;
    if (!f || f.dead) return;
    f.ent = e.ent || f.ent;
    this.next.bark = this.t + 6;
    this.say(this.fam('turn'), { prio: 2.9, delay: 0.1, wait: 2.5, pos: this.at(f.ent) });
  }, // half his life is gone: now he shows what he is
  promoRun(e) {
    if (e.on !== false && this.foe && !this.foe.ran) {
      this.foe.ran = true;
      this.say(this.fam('run'), { prio: 3, pos: this.at(e.ent) });
    }
  },
  promote(e) {
    const f = this.foe;
    if (e.hero) {
      this.say(family('a_crown', 2), { prio: 2, delay: 3.4, wait: 5 });
      return;
    }
    if (!f) return;
    if (f.boss) {
      this.say(family('q_born'), { prio: 2, delay: 0.8, pos: this.at(e.ent) });
      return;
    }
    f.kind = f.v = 'q';
    f.low = false;
    f.ent = e.ent || f.ent;
    this.say(family('a_newq'), { prio: 2, delay: 0.9, far: true });
    this.say(family('q_born'), { prio: 3, delay: 1.6, pos: this.at(f.ent) });
  },
  shell() {
    this.say(family('a_break'), { prio: 2, delay: 1.5, far: true, vol: 0.9 });
    this.say(family('op_break'), { prio: 2, delay: 3.6, wait: 3, chance: 0.6 });
  },
  end(e) {
    if (e.won === false || e.win === false) {
      const f = this.foe;
      if (f) this.say(this.fam('kill'), { prio: 3, delay: 0.5 });
    }
  },
  callout(e) {
    const l = this.G.flow?.ft?.sim?.support?.list?.filter((x) => x.side === 'w').map((x) => x.kind) || [],
      w = l.includes('p') ? 'op' : l.includes('n') || l.includes('r') || l.includes('b') || l.includes('q') ? 'on' : 'ok';
    this.say(w + '_' + (e.dir === 'front' ? 'ahead' : e.dir), { prio: 2.95, wait: 0.2 });
  }, // the blow comes from there
  pickup(e) {
    if (e.kind === 'yogurt' && this.every('yogurt', 240)) this.say(family('a_yogurt'), { prio: 1, delay: 0.6, far: true, wait: 2 });
  },
  land(e) {
    if (e.kind !== 'trap' || !this.every('trap', 40)) return;
    const own = family('a_' + e.what);
    this.say(own.length ? own : family('a_trap'), { prio: 2, delay: 0.9, wait: 3, far: true, vol: 0.95 });
  },
  cloud(e) {
    if (e.on && this.every('cloud', 420)) this.say(family('a_cloud'), { prio: 1, delay: 5, far: true, wait: 3 });
  },
};

// their king watches the board too
Voices.prototype.king = function (stem, delay = 1, prio = 2) {
  const k = this.G.flow?.game?.pieces().find((p) => p.side === 'b' && p.kind === 'k');
  if (k) this.say(family('k' + (this.level || 1) + '_' + stem), { prio, delay, wait: 5, pos: { x: sqX(k.sq), y: 20, z: sqZ(k.sq) } });
};
Voices.prototype.nearKing = function (sq) {
  const k = this.G.flow?.game?.pieces().find((p) => p.side === 'b' && p.kind === 'k');
  if (!k || this.near || Math.max(Math.abs((k.sq & 7) - (sq & 7)), Math.abs((k.sq >> 3) - (sq >> 3))) > 2) return;
  this.near = true;
  this.king('near', 1.2);
};
// time that passes without you: on the board, and in front of him
Voices.prototype.tick = function (dt, state) {
  if (state === 'fight' && this.foe && this.arrived && !this.foe.dead) {
    this.stall = (this.stall || 0) + dt;
    if (this.stall > 9) {
      this.stall = -8;
      this.bark('stall', { p: 0.9, gap: 0 });
    }
  }
  if (state === 'board' && !this.run?.demo) {
    this.turnT = (this.turnT || 0) + dt;
    const lim = [35, 80, 180][this.thought || 0];
    if (lim && this.turnT > lim) {
      this.thought = (this.thought || 0) + 1;
      this.say(family('a_think'), { prio: 1 });
    }
  }
};
Voices.prototype.mark = function (e) {
  if (e.mark === '??' || e.mark === '?') {
    if (this.every('blunder', 40)) this.say(family('a_blunder'), { prio: 2, delay: 0.9 });
  } else if (e.mark === '!!') this.say(['a_brilliant1', 'a_brilliant2'], { prio: 2, delay: 0.8 });
};
