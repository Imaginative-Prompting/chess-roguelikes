// The photographer. He watches every game, and when something happens that nobody would believe he presses the button:
// the same moment, seen from near the ground by a camera of its own (view.still), in the running picture nothing changes.
//   G.photo.best(3)            -> [{canvas (480 x 360), text, score, level, move, key}]  the best first. Read it when the game is over
//   G.photo.take(score, text, {key, at: {x, z, h} | null = the camera as it stands, who: [{x, z, h}], delay})      by hand (world metres)
// How good a moment is: 40 = nice, 70 = one tells it to a friend, 90 = nobody believes it.
import { clamp } from '../core/math.js';

const W = 480,
  H = 360,
  KEEP = 7,
  PI = Math.PI;
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
// what the fight itself remarks (mark events) -> [score, what is written under it]
const MARK = {
  Checkmate: [84, ['Checkmate.', 'And no square left.']],
  'Smothered mate': [96, ['Smothered. No air left.']],
  'Back rank': [94, ['The back rank, again.']],
  Promotion: [88, ['A pawn becomes a queen.', 'The eighth rank.']],
  'Scholar’s mate': [78, ['Four moves. It still works.']],
  Triangulation: [72, ['He walks a triangle.']],
  'Brilliant move': [50, ['Two exclamation marks.', 'Nobody saw it coming.']],
  'En passant': [34, ['Not quite.', 'A moment too late.', 'He was just here.']],
  Fork: [52, ['Both at once.', 'The fork.']],
  Skewer: [54, ['Two in a row.', 'One behind the other.']],
  Pin: [44, ['Nowhere to go.', 'The pin.']],
  Blockade: [64, ['Nobody gets past.']],
  'At the base': [62, ['At the base of the chain.']],
  Sacrifice: [58, ['He wanted to lose.']],
  Check: [46, ['Check.']],
  'Discovered attack': [48, ['The one behind moved.']],
  'Double check': [60, ['From two sides.']],
  Exchange: [38, ['One for one.']],
};
const SECRET = { fist: 'The other hand.', horse: 'Somebody finished the horse.', book: 'The book is closed.', cage: 'He may go.' };

export function createPhotos(G) {
  const { bus, view } = G;
  let list = [],
    job = null,
    lastAt = -99,
    lastScore = 0,
    n = 0,
    move = 0,
    end = null,
    tmp = null;
  const pick = (a) => a[n++ % a.length];
  const fight = () => G.flow?.ft || G.photoFight || null;
  const on = () => !G.run || G.run.mode !== 'practice';
  const moveNo = () => {
    try {
      return +(window.fen?.() || '').split(' ')[5] || 0;
    } catch {
      return 0;
    }
  };

  /** where a photographer would stand: low, from the side, both in the picture, nothing in between, the high walls behind them */
  function place(A, B, room, others = []) {
    // others: who else is in the room {x, z, r}. Nobody's back in front of the lens
    const mx = (A.x + B.x) / 2,
      mz = (A.z + B.z) / 2,
      dx = B.x - A.x,
      dz = B.z - A.z,
      len = Math.hypot(dx, dz),
      up = A.y || 0,
      tall = Math.max(A.h, B.h),
      giant = !up && tall > 4.5,
      fov = up ? 40 : giant ? 46 : 33,
      tv = Math.tan((fov * PI) / 360),
      th = (tv * 4) / 3;
    let best = null;
    for (let i = -7; i <= 7; i++) {
      const a = i * 0.2 + (giant ? 0.1 : 0),
        s = Math.sin(a),
        c = Math.cos(a),
        across = Math.abs(dx * c - dz * s),
        deep = Math.abs(dx * s + dz * c); // the camera stands at (s, c) from the middle; how wide and how deep the two are from there
      const D = Math.max((across / 2 + 1.0) / (th * 0.86), (tall * 0.6) / (tv * 0.86), giant ? 8 : up ? 6.2 : 4.6) + deep * 0.35;
      let x = mx + s * D,
        z = mz + c * D;
      const lim = 11.7,
        out = Math.max(0, Math.abs(x) - lim) + Math.max(0, z - 13.4) * 0.6;
      x = clamp(x, -lim, lim);
      let score = across / (len + 0.8) + 0.3 * c - out * 0.35 - Math.abs(a) * 0.05;
      for (const o of room?.colliders || []) {
        if (o.gone || o.on === false) continue;
        const r = Math.min(3, o.r ?? Math.hypot(o.hw || 0.5, o.hd || 0.5) * 0.8) + 0.3;
        for (const q of [A, B]) {
          const ex = q.x - x,
            ez = q.z - z,
            L2 = ex * ex + ez * ez || 1,
            k = clamp(((o.x - x) * ex + (o.z - z) * ez) / L2),
            d = Math.hypot(x + ex * k - o.x, z + ez * k - o.z);
          if (k < 0.86 && d < r) score -= 0.9 * (1 - d / r) + 0.25;
        }
        if (Math.hypot(o.x - x, o.z - z) < r + 0.4) score -= 1.5;
      }
      for (const o of others) {
        const r = o.r * 1.15 + 0.3;
        for (const q of [A, B]) {
          const ex = q.x - x,
            ez = q.z - z,
            L2 = ex * ex + ez * ez || 1,
            k = clamp(((o.x - x) * ex + (o.z - z) * ez) / L2),
            d = Math.hypot(x + ex * k - o.x, z + ez * k - o.z);
          if (k < 0.93 && d < r) score -= 0.8 * (1 - d / r) + 0.4;
        }
        if (Math.hypot(o.x - x, o.z - z) < r + 0.5) score -= 1.5;
      }
      if (!best || score > best.score) best = { score, x, z, D, s, c };
    }
    const o = room?.group?.position,
      X = o?.x || 0,
      Z = o?.z || 0,
      y = up ? Math.max(0.9, up * 0.62) : giant ? 1.0 : 1.25 + 0.12 * len,
      ty = up ? up + 0.55 : giant ? tall * 0.52 : Math.max(0.95, tall * 0.5),
      d = Math.hypot(best.x - mx, y - ty, best.z - mz);
    return {
      score: best.score,
      x: X + best.x,
      y,
      z: Z + best.z,
      tx: X + mx,
      ty,
      tz: Z + mz,
      fov,
      roll: (n % 2 ? 1 : -1) * (giant ? 0.03 : 0.045),
      d,
      near: 2.2 + len * 0.5,
      far: giant ? 16 : 9,
      r: 0.0085,
    };
  }

  const api = {
    /** the same place for somebody else's camera (S2: the last blow of a fight). A, B: {x, z, h} in metres of the room -> {x,y,z,tx,ty,tz,fov,roll} in world metres, or null when something stands in the way everywhere */
    place(A, B, room) {
      const p = place(A, B, room);
      return p.score < 0.25 ? null : p;
    },
    get all() {
      return list;
    },
    best(k = 3) {
      const lost = G.run && !G.run.won && end,
        l = [...list].sort((a, b) => b.score - a.score).slice(0, lost ? k - 1 : k);
      if (lost) l.push(end);
      return l;
    },
    clear() {
      list = [];
      job = end = null;
      lastAt = -99;
      lastScore = 0;
    },
    worth(score, key) {
      const same = list.find((p) => p.key === key);
      if (same) return score > same.score;
      return list.length < KEEP || score > Math.min(...list.map((p) => p.score));
    },
    take(score, text, { key = text, who = null, delay = 0.1, last = false } = {}) {
      if (!on() || !view.still || (!last && !api.worth(score, key))) return false;
      const t = G.time.rt;
      if (!last && t - lastAt < 5 && score < lastScore + 12) return false;
      if (job && !last && score <= job.score) return false;
      job = { score, text, key, who, at: t + delay, step: 0, last, level: G.run?.level || 0, move: moveNo() || move };
      lastAt = t;
      lastScore = score;
      return true;
    },
    update() {
      const j = job;
      if (!j || G.time.rt < j.at || document.hidden) return;
      try {
        if (!j.step) {
          const f = fight(),
            S = f?.sim;
          if (j.who && !S) {
            job = null;
            return;
          }
          if (j.who) {
            const p = j.who.map((e) => (e.ent ? { x: e.ent.rx ?? e.ent.x, z: e.ent.rz ?? e.ent.z, h: e.ent.height || 2 } : e));
            const those = j.who.map((e) => e.ent),
              rest = S.ents
                .filter((e) => !e.dead && !e.out && !those.includes(e))
                .map((e) => ({ x: e.rx ?? e.x, z: e.rz ?? e.z, r: Math.max(e.r || 0.5, e.height > 5 ? 2.5 : 0) }));
            j.pose = place(p[0], p[1] || p[0], f.room || null, rest);
            if (j.pose.score < -0.15 && !j.last && !p[0].y) {
              j.tries = (j.tries || 0) + 1;
              if (j.tries > 5) job = null;
              else j.at = G.time.rt + 0.22;
              return;
            } /* somebody stands in the way everywhere: a moment later, or never */
          }
          j.step = 1;
          view.still(j.pose || null, false);
          return;
        }
        job = null;
        const p = view.still(j.pose || null, true);
        if (!p) return;
        p.then((im) => {
          tmp ||= document.createElement('canvas');
          tmp.width = im.width;
          tmp.height = im.height;
          tmp.getContext('2d').putImageData(im, 0, 0);
          const canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          const g = canvas.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(tmp, 0, 0, W, H);
          const e = { canvas, text: j.text, score: j.score, level: j.level, move: j.move, key: j.key };
          if (j.last) {
            end = e;
            return;
          }
          const i = list.findIndex((q) => q.key === j.key);
          if (i >= 0) list[i] = e;
          else {
            list.push(e);
            if (list.length > KEEP) list.splice(list.indexOf(list.reduce((a, b) => (b.score < a.score ? b : a))), 1);
          }
          bus.emit('photo', { score: e.score, text: e.text });
        }).catch(() => {});
      } catch (e) {
        job = null;
        console.warn('photo:', e.message);
      }
    },
  };

  const say = (t) => {
    const m = moveNo() || move;
    return m ? `Move ${m}. ${t}` : t;
  };
  bus.on('run:start', () => api.clear());
  bus.on('level:start', () => {
    job = null;
  });
  bus.on('pushin:start', () => {
    move = moveNo();
  });
  bus.on('fight', (e) => {
    const f = fight(),
      S = f?.sim;
    if (!S || !on()) return;
    const h = S.hero,
      late = (G.run?.level || 1) * 3,
      weak = h.hp / h.maxHp < 0.16 && !h.dead;
    if (e.t === 'mark') {
      const foe = e.ent === h ? S.foe || S.boss?.e : e.ent;
      if (!foe) return;
      const m = MARK[e.name] || (e.glyph === '!!' ? [90, [/^(the|a) /i.test(e.name) ? e.name + '.' : `The ${e.name}.`]] : null);
      if (!m) return;
      let [s, texts] = m,
        text = pick(texts);
      if (e.name === 'En passant' && weak) {
        s = 82;
        text = `With ${Math.max(1, Math.round(h.hp))} life left.`;
      }
      if (foe.role === 'boss' && s < 60) s += 10;
      if (e.name === 'Fork' && S.ents.filter((q) => q.side === 'b' && !q.dead && q.hurt?.t < 0.1).length > 2) {
        s = 74;
        text = 'Three at once.';
      }
      const queen = e.name === 'Promotion',
        theirs = queen && e.ent !== h;
      if (theirs) {
        s = 76;
        text = 'Their pawn becomes a queen.';
      } // the picture shows the one who became a queen, and theirs never keeps ours out
      api.take(s + late, say(text), {
        key: theirs ? 'promoted' : MARK[e.name] ? e.name : 'trap',
        who: queen ? [{ ent: e.ent }] : [{ ent: h }, { ent: foe }],
        delay: MARK[e.name] ? { Checkmate: 0.5, Promotion: 1.5 }[e.name] || 0.09 : 0.14,
      });
    } else if (e.t === 'death' && e.ent?.side === 'b' && e.ent.role === 'enemy') {
      const k = e.ent.kind;
      if (h.kind === 'p' && k === 'q')
        api.take(92 + late, say('Pawn takes queen.'), { key: 'pxq', who: [{ ent: h }, { ent: e.ent }], delay: 0.16 });
      else if (weak)
        api.take(80 + late, say(`Won, with ${Math.max(1, Math.round(h.hp))} life left.`), {
          key: 'close',
          who: [{ ent: h }, { ent: e.ent }],
          delay: 0.16,
        });
      else
        api.take(
          (k === 'q' ? 60 : k === 'p' ? 30 : 42) + late,
          say(
            k === 'q'
              ? 'The queen falls.'
              : k === 'n'
                ? 'His last jump.'
                : k === 'b'
                  ? 'A little too close.'
                  : k === 'r'
                    ? 'The tower comes down.'
                    : 'Pawn takes pawn.',
          ),
          { key: 'kill' + k, who: [{ ent: h }, { ent: e.ent }], delay: 0.16 },
        );
    } else if (e.t === 'peak') {
      const l = Math.min(3, G.run?.level || 1),
        p = { x: e.x, z: e.z, y: e.y, h: 2.2 };
      api.take([0, 80, 82, 98][l], say(['', 'Higher than a king.', 'Over the battlements.', 'The top of the board.'][l]), {
        key: 'peak' + l,
        who: [p, p],
        delay: 0.55,
      }); // he stands on him, the weapon to the sky
    } else if (e.t === 'death' && e.ent === h) {
      const by = e.src?.rx !== undefined && !e.src.dead ? e.src : S.foe || S.boss?.e;
      if (by) {
        const name = NAME[by.kind] || 'king',
          words = by.role === 'boss' ? 'One move short.' : by.role === 'enemy' ? `Taken by a ${name}.` : `A ${name} helped.`; // (the page names the one on the square; the last blow may be a helper's)
        api.take(99, say(words), {
          key: 'end',
          who: [{ ent: h }, { ent: by }],
          delay: 0.3,
          last: true,
        });
      }
    }
  });
  bus.on('room:secret', ({ id }) => {
    const f = fight(),
      S = f?.sim;
    if (S && SECRET[id]) api.take(76, say(SECRET[id]), { key: 'secret' + id, who: [{ ent: S.hero }], delay: 0.4 });
  });
  bus.on('king:fallen', ({ n: l }) =>
    api.take(
      [0, 66, 68, 97][l] || 66,
      say(['', 'The old king lies down.', 'The castle is empty.', 'The last move.'][l] || 'The last move.'),
      { key: 'king' + l, delay: 0.55 },
    ),
  );
  bus.on('piece:crown', ({ side }) => {
    if (side !== 'b') api.take(74, say('A pawn becomes a queen.'), { key: 'Promotion', delay: 0.5 });
  });
  return api;
}
