// Whoever speaks, moves. The loudness of every line was measured beforehand (notes/bake/speech.mjs), so mouth and voice are one:
// the horse opens his jaw, the tower lifts his gate, the king's beard jumps, the bishop raises a hand, everybody's eyes flare up with the words.
import { CH } from './clips.js';
import { damp, sat, qaxis } from './rig.js';

// how he stands while he speaks (only while he stands): laid over his normal pose
const TALK = {
  p: { la: 40, ly: 0.92, lw: 34, tp: -2, dp: -7 },
  n: { dp: -10, tp: -4, ry: 1.02 },
  b: { l2: 0, la: 40, lr: 0.52, ly: 1.78, lw: 20, lp: 84, le: 0.3, dp: -5 },
  r: { hp: 1, tp: 2, dp: -6 },
  q: { la: 22, lr: 0.5, ly: 1.34, lw: 6, lp: 12, le: 0.3, x1: 1.12, dp: -7 },
  k: { la: 38, lr: 0.74, ly: 2.02, lw: 14, lp: 62, le: 0.35, dp: 8 },
};
const NOD = { p: 9, n: 7, b: 6, r: 5, q: 6, k: 5 };

export class Speech {
  constructor(G) {
    this.G = G;
    this.live = new Set();
    this.lines = {};
    this.hz = 25;
    this.ready = fetch(new URL('../../assets/actors/speech.json', import.meta.url))
      .then((r) => r.json())
      .then((j) => {
        this.lines = j.v;
        this.hz = j.hz;
      })
      .catch(() => {});
    G.bus?.on?.('voice', (e) => {
      try {
        this.start(e);
      } catch (x) {
        console.warn('[speak]', x);
      }
    });
  }
  // whose voice is it: you, one of ours (o..), a pawn with one of three voices, a king with one of three
  find(who) {
    if (!who || who === 'arb') return null;
    let best = null,
      bs = -1;
    const you = who === 'you',
      side = you || who[0] === 'o' ? 'w' : 'b',
      kind = you ? '' : side === 'w' ? who[1] : who[0];
    for (const a of this.live) {
      if (a.dead || a.side !== side || a.root.visible === false || !a.root.parent) continue;
      const hero = a.role === 'hero';
      if (you !== hero) continue;
      const s = (a.kind === kind ? 4 : 0) + (a.role === 'boss' || a.role === 'enemy' ? 2 : a.role === 'guard' ? 1 : 0);
      if (!you && a.kind !== kind) continue;
      if (s > bs) {
        bs = s;
        best = a;
      }
    }
    return best;
  }
  start({ id, who, dur }) {
    for (const a of this.live) if (a.say) a.say.t = Math.max(a.say.t, a.say.dur - 0.05);
    const a = this.find(who);
    if (a) a.say = { e: this.lines[id] || null, hz: this.hz, t: 0, dur: dur || 2 };
  }
}

// every frame, before the body is solved: p = his pose
export function speakStep(A, p, act, ent, dt) {
  const S = A.say;
  let to = 0,
    on = 0;
  if (S && !(ent.freeze > 0)) {
    S.t += dt;
    if (S.t >= S.dur || A.dead) A.say = null;
    else {
      on = 1;
      const i = S.t * S.hz,
        k = i | 0;
      if (S.e) {
        const a = S.e.charCodeAt(k) - 48 || 0,
          b = S.e.charCodeAt(k + 1) - 48 || 0;
        to = (a + (b - a) * (i - k)) / 9;
        if (!(to >= 0)) to = 0;
      } else to = Math.max(0, Math.sin(S.t * 17) * 0.6 + Math.sin(S.t * 7.3) * 0.5);
    }
  }
  const m0 = A.mouth || 0;
  A.mouth = damp(m0, to, to > m0 ? 38 : 20, dt);
  A.talk = damp(A.talk || 0, on, on ? 9 : 5, dt);
  if (A.mouth < 0.004 && A.talk < 0.004) {
    A.mouth = A.talk = 0;
  }
  const m = A.mouth,
    t = A.talk,
    k = A.kind;
  if (t > 0) {
    const w = act ? 0 : t * (1 - A.gait),
      T = TALK[k];
    if (w > 0.01 && T) for (const c in T) p[CH[c]] += (T[c] - p[CH[c]]) * w;
    const n = NOD[k] || 6;
    p[CH.dp] += m * n - t * 1.5;
    p[CH.dw] += Math.sin(A.t * 1.9) * 5 * t;
    p[CH.dr] += Math.sin(A.t * 2.7 + 1) * 2.5 * t;
    p[CH.tp] += m * 1.6 * (act ? 0.4 : 1);
    if (w > 0.01) {
      p[CH.ly] += ((m * 0.05 * A.model.size) / 1.75) * w;
      p[CH.lp] += m * 10 * w;
    }
  }
  // the mouths
  if (k === 'n') {
    const cry = Math.max(sat((ent.glow || 0) - 0.35) * 0.55, ent.stag > 0 ? 0.35 : 0, ent.hurt && ent.hurt.t < 0.28 ? 0.8 : 0);
    A.jaw = damp(A.jaw || 0, Math.max(m, cry), 24, dt);
    qaxis(A.L, A.id.jaw * 4, 1, 0, 0, -A.jaw * 0.42);
  } else if (k === 'r') {
    p[CH.x2] = Math.max(p[CH.x2], m * 0.72);
    p[CH.x3] += m * 3;
  } else if (k === 'k' && A.pn) {
    const u = Math.max(0, m - m0);
    for (const s of A.pn) {
      s.vx += s.ox * u * 9;
      s.vz += s.oz * u * 9;
    }
  }
  return m;
}
