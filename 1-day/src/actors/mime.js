// HE SHOWS YOU THE CARD. On the page after a won fight he stands beside the cards, and what you point at he acts out: a strike card = two blows into the air, a dash card = he hops from side to side,
// life = his heart beats against his hand, time = he is a metronome... and the piece he could become he plays as well as his own body lets him.
// Only his body does it: no rule, no light, no sound of a blow. It stops at once when you point elsewhere. (S5: 'reward:look' { x, v }; actors.js picks the scene)
// The language of the poses: clips.js. Every scene begins and ends in the pose in which he has stood there since he wrote the move down (REST = the last key of 'win')
const NONE = {
  hx: 0,
  hy: 0,
  hz: 0,
  hw: 0,
  hp: 0,
  hr: 0,
  tw: 0,
  tp: 0,
  tr: 0,
  dw: 0,
  dp: 0,
  dr: 0,
  re: 0,
  le: 0,
  ro: 0,
  lo: 0,
  l2: 0,
  ld: 0,
  fx: 0,
  fz: 0,
  fy: 0,
  fw: 0,
  gx: 0,
  gz: 0,
  gy: 0,
  gw: 0,
  air: 0,
};
const REST = {
  p: {
    hw: -8,
    hy: 0.005,
    hp: -2,
    tw: -12,
    tp: -5,
    dw: 8,
    dp: -10,
    ra: -52,
    rr: 0.38,
    ry: 0.99,
    rw: 0,
    rp: 88,
    re: 0.15,
    la: 70,
    lr: 0.36,
    ly: 1.0,
    lw: 74,
    lp: 0,
    fz: -0.04,
    fx: 0.03,
    gz: 0.05,
  },
  n: {
    hy: -0.02,
    hp: -4,
    hw: -12,
    tp: -6,
    tw: -10,
    dp: -10,
    dw: 8,
    ra: -34,
    rr: 0.36,
    ry: 1.58,
    rw: 168,
    rp: 34,
    re: 0.55,
    la: 58,
    lr: 0.46,
    ly: 1.12,
    lw: 60,
    lp: 0,
    le: 0.3,
    gz: 0.2,
    fz: -0.1,
  },
  b: {
    hp: 0,
    tp: -3,
    dw: 4,
    dp: -4,
    ra: -66,
    rr: 0.42,
    ry: 1.49,
    rw: 0,
    rp: -89,
    re: 0.1,
    la: 26,
    lr: 0.44,
    ly: 1.7,
    lw: 0,
    lp: 86,
    le: 0.4,
    fz: -0.04,
    gz: 0.04,
  },
  r: {
    hp: -4,
    tp: -6,
    dp: -10,
    ra: -72,
    rr: 1.0,
    ry: 1.18,
    rw: 28,
    rp: -40,
    la: 72,
    lr: 1.0,
    ly: 1.18,
    lw: -28,
    lp: -40,
    re: 0.4,
    le: 0.4,
    fz: -0.06,
    gz: 0.08,
    x1: 1,
    x2: 0,
    x3: 4,
  },
  q: {
    hw: -14,
    tw: 4,
    tp: -5,
    dw: 6,
    dp: -7,
    ra: -70,
    rr: 0.5,
    ry: 1.26,
    rw: -60,
    rp: -31,
    re: 0.4,
    la: 92,
    lr: 0.5,
    ly: 1.2,
    lw: 110,
    lp: -28,
    fz: -0.1,
    gz: 0.08,
    x1: 1.2,
  },
};
const SIZE = { p: 1, n: 1.35, b: 1.3, r: 1.45, q: 1.3 };
// where the hands go. up: the weapon to the sky; fwd: it points at somebody; heart / off: the left hand on the chest and a little before it; brow: over the eyes; wide: both arms open; aim: whatever he has, held like a rifle; hoof: both hands up like forelegs; big: arms like a tower's
const HAND = {
  p: {
    up: { ra: -46, rr: 0.36, ry: 1.84, rw: 0, rp: 88, re: 0.9 },
    fwd: { ra: -10, rr: 0.6, ry: 1.24, rw: 0, rp: 2, re: 0.3 },
    heart: { la: 4, lr: 0.27, ly: 1.16, lw: -4, lp: 0, le: 0.4 },
    off: { la: 16, lr: 0.44, ly: 1.16, lw: 6, lp: 0, le: 0.4 },
    brow: { la: 6, lr: 0.34, ly: 1.6, lw: 0, lp: 66, le: 0.7 },
    wide: { ra: -86, rr: 0.52, ry: 1.18, rw: -30, rp: 70, la: 90, lr: 0.54, ly: 1.18, lw: 100, lp: 10 },
    aim: { ra: -20, rr: 0.24, ry: 1.3, rw: 0, rp: 1, re: 0.6, la: 62, lr: 0.44, ly: 1.04, lw: 70, lp: 0, le: 0.2 },
    hoof: { ra: -22, rr: 0.4, ry: 1.34, rw: 0, rp: 60, re: 0.5, la: 22, lr: 0.4, ly: 1.36, lw: 30, lp: 40, le: 0.5 },
    big: { ra: -84, rr: 0.5, ry: 1.02, rw: -40, rp: 62, re: 0.8, la: 84, lr: 0.52, ly: 1.02, lw: 84, lp: 0, le: 0.8 },
  },
  n: {
    up: { ra: -26, rr: 0.44, ry: 2.3, rw: 180, rp: 82, re: 0.9 },
    fwd: { ra: -8, rr: 0.72, ry: 1.56, rw: 0, rp: 4, re: 0.3 },
    heart: { la: 8, lr: 0.36, ly: 1.52, lw: -70, lp: 20, le: 0.4 },
    off: { la: 16, lr: 0.52, ly: 1.52, lw: -60, lp: 20, le: 0.4 },
    brow: { la: 16, lr: 0.44, ly: 2.12, lw: -76, lp: 8, le: 0.8 },
    wide: { ra: -86, rr: 0.66, ry: 1.6, rw: 200, rp: 60, la: 88, lr: 0.72, ly: 1.6, lw: 96, lp: 10 },
    aim: { ra: -18, rr: 0.34, ry: 1.72, rw: 0, rp: 0, re: 0.6, l2: 1, ld: 0.42, le: 0.2 },
    hoof: { ra: -24, rr: 0.56, ry: 1.86, rw: 160, rp: 50, re: 0.5, la: 24, lr: 0.56, ly: 1.86, lw: 0, lp: 30, le: 0.5 },
    big: { ra: -84, rr: 0.66, ry: 1.44, rw: 190, rp: 66, re: 0.8, la: 84, lr: 0.68, ly: 1.44, lw: 84, lp: -30, le: 0.8 },
  },
  b: {
    up: { ra: -54, rr: 0.42, ry: 2.04, rw: 0, rp: -89, re: 0.9 },
    fwd: { ra: -10, rr: 0.4, ry: 1.52, rw: 0, rp: 2, re: 0.5, l2: 1, ld: 0.38 },
    heart: { la: 4, lr: 0.27, ly: 1.52, lw: -70, lp: 20, le: 0.4 },
    off: { la: 12, lr: 0.42, ly: 1.52, lw: -60, lp: 20, le: 0.4 },
    brow: { la: 12, lr: 0.34, ly: 2.02, lw: -78, lp: 8, le: 0.8 },
    wide: { ra: -86, rr: 0.58, ry: 1.58, rw: 0, rp: -89, la: 86, lr: 0.64, ly: 1.6, lw: 90, lp: 20 },
    aim: { ra: -16, rr: 0.27, ry: 1.62, rw: 0, rp: 0, re: 0.6, l2: 1, ld: 0.4, le: 0.2 },
    hoof: { ra: -24, rr: 0.46, ry: 1.7, rw: 0, rp: -80, re: 0.5, la: 24, lr: 0.46, ly: 1.8, lw: 0, lp: 30, le: 0.5 },
    big: { ra: -84, rr: 0.56, ry: 1.42, rw: 0, rp: -89, re: 0.8, la: 84, lr: 0.6, ly: 1.36, lw: 84, lp: -30, le: 0.8 },
  },
  r: {
    up: { ra: -36, rr: 0.84, ry: 2.62, rw: 0, rp: 78, re: 0.8 },
    fwd: { ra: -12, rr: 1.3, ry: 1.84, rw: 0, rp: 0, re: 0.3 },
    heart: { la: 12, lr: 0.7, ly: 1.62, lw: -84, lp: 0, le: 0.5 },
    off: { la: 20, lr: 0.98, ly: 1.62, lw: -80, lp: 0, le: 0.5 },
    brow: { la: 18, lr: 0.76, ly: 2.36, lw: -84, lp: 8, le: 0.8 },
    wide: { ra: -86, rr: 1.2, ry: 1.8, rw: -80, rp: 6, la: 86, lr: 1.2, ly: 1.8, lw: 80, lp: 6 },
    aim: { ra: -8, rr: 1.1, ry: 2.1, rw: 0, rp: 0, re: 0.6, la: 14, lr: 0.78, ly: 1.8, lw: -20, lp: 10, le: 0.4 },
    hoof: { ra: -24, rr: 0.92, ry: 2.1, rw: 0, rp: 40, re: 0.5, la: 24, lr: 0.92, ly: 2.1, lw: 0, lp: 40, le: 0.5 },
    big: { ra: -74, rr: 1.1, ry: 1.4, rw: 10, rp: -40, re: 0.9, la: 74, lr: 1.1, ly: 1.4, lw: -10, lp: -40, le: 0.9 },
  },
  q: {
    up: { ra: -26, rr: 0.38, ry: 2.12, rw: 0, rp: 84, re: 0.6 },
    fwd: { ra: -6, rr: 0.62, ry: 1.6, rw: 0, rp: 4, re: 0.3 },
    heart: { la: 6, lr: 0.28, ly: 1.5, lw: 30, lp: 66, le: 0.4 },
    off: { la: 16, lr: 0.42, ly: 1.5, lw: 40, lp: 60, le: 0.4 },
    brow: { la: 24, lr: 0.38, ly: 1.98, lw: -84, lp: 2, le: 0.8 },
    wide: { ra: -88, rr: 0.62, ry: 1.62, rw: -70, rp: 18, la: 88, lr: 0.62, ly: 1.62, lw: 70, lp: 18 },
    aim: { ra: -12, rr: 0.3, ry: 1.72, rw: 0, rp: 0, re: 0.6, la: 10, lr: 0.5, ly: 1.5, lw: -40, lp: 20, le: 0.2 },
    hoof: { ra: -24, rr: 0.48, ry: 1.7, rw: 10, rp: 50, re: 0.5, la: 24, lr: 0.48, ly: 1.7, lw: -10, lp: 50, le: 0.5 },
    big: { ra: -84, rr: 0.62, ry: 1.36, rw: -30, rp: -40, re: 0.8, la: 84, lr: 0.62, ly: 1.36, lw: 30, lp: -40, le: 0.8 },
  },
};
// his real blows, one after the other: [clip, windup, active, recover] in seconds
const BLOWS = {
  p: {
    strike: [
      ['light1', 0.2, 0.11, 0.09],
      ['light2', 0.11, 0.11, 0.36],
    ],
    special: [['heavy', 0.46, 0.13, 0.46]],
  },
  n: {
    strike: [
      ['light1', 0.24, 0.13, 0.12],
      ['light2', 0.15, 0.13, 0.42],
    ],
    special: [],
  },
  b: { strike: [['sweep', 0.24, 0.12, 0.34]], special: [['shot', 0.62, 0.1, 0.44]] },
  r: {
    strike: [
      ['light1', 0.22, 0.11, 0.1],
      ['light2', 0.14, 0.11, 0.42],
    ],
    special: [],
  },
  q: {
    strike: [
      ['light1', 0.17, 0.1, 0.08],
      ['light2', 0.1, 0.1, 0.36],
    ],
    special: [['line', 0.42, 0.1, 0.5]],
  },
};

/** the scenes of one body, as clips.js wants them: { seq } or { chain } */
export function mimes(f) {
  const s = SIZE[f],
    R = { ...NONE, ...REST[f] },
    H = HAND[f],
    B = BLOWS[f],
    M = {};
  const start = [0, R],
    end = (t) => [t, R, 'io'];
  M.strike = { chain: B.strike };
  // his show piece: his own special, or (who jumps or charges for it) the weapon up high, and down it comes
  M.special = B.special.length
    ? { chain: B.special }
    : {
        seq: [
          start,
          [0.2, { hy: -0.14 * s, hp: 8, tp: 12, dp: -8 }, 'out'],
          [
            0.5,
            {
              hy: 0.05 * s,
              hp: -8,
              tp: -16,
              dp: -20,
              ...H.up,
              ...(f === 'r' ? { la: 36, lr: 0.84, ly: 2.62, lw: 0, lp: 78, le: 0.8, x2: 1 } : { l2: 1, ld: -0.3, le: 0.9 }),
            },
            'io',
          ],
          [0.66, { hy: 0.07 * s, tp: -19 }, 'lin'],
          [
            0.78,
            {
              hy: -0.26 * s,
              hz: 0.1 * s,
              hp: 20,
              tp: 30,
              dp: -16,
              ...(f === 'r'
                ? { ra: -20, rr: 1.3, ry: 0.4, rw: 0, rp: -78, la: 20, lr: 1.3, ly: 0.4, lw: 0, lp: -78 }
                : { ra: -6, rr: 0.72, ry: 0.8, rw: 0, rp: -28 }),
              gz: 0.26 * s,
            },
            'in2',
          ],
          [1.0, { hy: -0.23 * s, tp: 27 }, 'out'],
          end(1.5),
        ],
      };
  // from one foot to the other and back, light as a boxer
  {
    const hop = (d) => ({
        hx: 0.3 * d * s,
        hy: 0.05 * s,
        fx: 0.3 * d * s + 0.04,
        gx: -0.3 * d * s + 0.04,
        tr: 9 * d,
        dr: -7 * d,
        hw: -14 * d,
        fy: d > 0 ? 0.16 * s : 0.07 * s,
        gy: d > 0 ? 0.07 * s : 0.16 * s,
      }),
      land = { hy: -0.1 * s, fy: 0, gy: 0, tp: 9 };
    M.dash = {
      seq: [
        start,
        [0.1, { hy: -0.11 * s, hp: 6, tp: 10, dp: -10 }, 'out'],
        [0.22, hop(1), 'out2'],
        [0.31, land, 'in2'],
        [0.45, hop(-1), 'out2'],
        [0.54, land, 'in2'],
        [0.68, { ...hop(1), hx: 0.12 * s, fx: 0.16 * s, gx: -0.08 * s }, 'out2'],
        [0.77, land, 'in2'],
        end(1.1),
      ],
    };
  }
  // behind the shield (or whatever he has). Something hits it. Then he looks over the edge
  {
    const G = {
      p: {
        hy: -0.26,
        hw: -30,
        tw: -8,
        tp: 18,
        dp: 6,
        la: 0,
        lr: 0.42,
        ly: 1.12,
        lw: 0,
        lp: 0,
        le: 0.2,
        ra: -96,
        rr: 0.36,
        ry: 0.86,
        rw: 4,
        rp: 30,
        fz: -0.22,
        gz: 0.18,
      },
      n: {
        hy: -0.22,
        hw: -16,
        tw: -10,
        tp: 16,
        dp: 10,
        ra: -34,
        rr: 0.46,
        ry: 1.36,
        rw: 64,
        rp: 26,
        re: 0.4,
        l2: 1,
        ld: 0.45,
        le: 0.4,
        fz: -0.26,
        gz: 0.24,
      },
      b: {
        hy: -0.22,
        hw: -16,
        tw: -8,
        tp: 14,
        dp: 12,
        ra: -26,
        rr: 0.42,
        ry: 1.46,
        rw: 60,
        rp: 34,
        re: 0.3,
        l2: 1,
        ld: 0.38,
        le: 0.3,
        fz: -0.24,
        gz: 0.2,
      },
      r: {
        hy: -0.22,
        hp: 10,
        tp: 16,
        dp: 10,
        ra: -14,
        rr: 0.8,
        ry: 1.92,
        rw: 20,
        rp: 78,
        re: 0.2,
        la: 14,
        lr: 0.8,
        ly: 1.92,
        lw: -20,
        lp: 78,
        le: 0.2,
        fz: -0.2,
        gz: 0.2,
      },
      q: {
        hy: -0.2,
        tp: 12,
        dp: 8,
        ra: -12,
        rr: 0.48,
        ry: 1.5,
        rw: 46,
        rp: 38,
        la: 12,
        lr: 0.46,
        ly: 1.46,
        lw: -46,
        lp: 38,
        fz: -0.2,
        gz: 0.18,
        x1: 1,
      },
    }[f];
    M.guard = {
      seq: [
        start,
        [0.17, G, 'out'],
        [0.48, { hy: G.hy - 0.01 }, 'lin'],
        [0.54, { hz: -0.13 * s, hy: G.hy - 0.05 * s, tp: G.tp + 8, dp: G.dp + 10 }, 'out2'],
        [0.76, { hz: -0.03 * s, hy: G.hy, tp: G.tp, dp: G.dp }, 'io'],
        [1.06, { hy: G.hy + 0.15 * s, tp: 4, dp: -12, dw: 14 }, 'io'],
        [1.3, { dw: -16 }, 'io'],
        end(1.65),
      ],
    };
  }
  // a breath as deep as it goes, and his heart against his hand: twice two beats
  // (the pawn has a shield on that arm: he opens both, his face to the sky, and his chest beats)
  M.life =
    f === 'p'
      ? {
          seq: [
            start,
            [0.36, { ...H.wide, hy: 0.05, hp: -5, tp: -14, dw: 0, dp: -26 }, 'io'],
            [0.44, { tp: -4, hz: 0.03, ly: 1.24, ry: 1.24 }, 'in2'],
            [0.54, { tp: -15, hz: 0, ly: 1.18, ry: 1.18 }, 'out'],
            [0.62, { tp: -3, hz: 0.03, ly: 1.24, ry: 1.24 }, 'in2'],
            [0.9, { tp: -16, hz: 0, ly: 1.18, ry: 1.18 }, 'io'],
            [0.98, { tp: -4, hz: 0.03, ly: 1.24, ry: 1.24 }, 'in2'],
            [1.08, { tp: -14, hz: 0, ly: 1.18, ry: 1.18 }, 'out'],
            [1.16, { tp: -3, hz: 0.03, ly: 1.24, ry: 1.24 }, 'in2'],
            [1.45, { hy: -0.03, tp: 4, dp: 2 }, 'io'],
            end(1.9),
          ],
        }
      : {
          seq: [
            start,
            [0.34, { hy: 0.035 * s, hp: -4, tp: -12, dp: -14, dw: 0, ...H.off }, 'io'],
            [0.42, { ...H.heart, tp: -8 }, 'in2'],
            [0.52, { ...H.off, tp: -11 }, 'out'],
            [0.6, { ...H.heart, tp: -7 }, 'in2'],
            [0.86, { ...H.off, tp: -12 }, 'io'],
            [0.94, { ...H.heart, tp: -8 }, 'in2'],
            [1.04, { ...H.off, tp: -10 }, 'out'],
            [1.12, { ...H.heart, tp: -6 }, 'in2'],
            [1.42, { hy: -0.03 * s, tp: 5, dp: 8 }, 'io'],
            end(1.85),
          ],
        };
  // "To me!" over his shoulder, twice; then forward
  M.army = {
    seq: [
      start,
      [0.28, { ...H.up, hy: 0.04 * s, tp: -9, tw: 40, hw: 26, dw: 108, dp: -8 }, 'out'],
      [0.44, { ry: H.up.ry - 0.36 * s, tp: -4 }, 'io'],
      [0.58, { ry: H.up.ry, tw: 44, tp: -10 }, 'io'],
      [0.74, { ry: H.up.ry - 0.36 * s, tp: -4 }, 'io'],
      [0.88, { ry: H.up.ry, tp: -10 }, 'io'],
      [1.1, { ...H.fwd, hy: -0.1 * s, hz: 0.08 * s, hw: -8, tw: 6, tp: 12, dw: 0, dp: -6, gz: 0.24 * s, fz: -0.16 * s }, 'out2'],
      [1.42, { hy: -0.09 * s }, 'lin'],
      end(1.8),
    ],
  };
  // the metronome: head and foot, tick, tock
  {
    const L = [start];
    for (let i = 0; i < 6; i++) {
      const d = i & 1 ? -1 : 1,
        t = 0.12 + i * 0.25;
      L.push(
        [t, { dr: 25 * d, tr: 5 * d, hx: 0.04 * d * s, dw: 0, dp: -2, gy: 0.11 * s, gz: R.gz + 0.05 }, 'io'],
        [t + 0.085, { gy: 0 }, 'in2'],
      );
    }
    M.time = { seq: [...L, end(1.86)] };
  }
  // his hand over his eyes: who stands where, on both sides
  // (the pawn's hands are full: he stretches as far as he can and leans on his spear)
  M.board =
    f === 'p'
      ? {
          seq: [
            start,
            [
              0.28,
              {
                hy: 0.06,
                hz: 0.1,
                hp: 12,
                tp: 22,
                dp: -16,
                dw: 0,
                tw: 0,
                ra: -34,
                rr: 0.5,
                ry: 1.16,
                rp: 82,
                la: 112,
                lr: 0.42,
                ly: 0.92,
                lw: 130,
              },
              'out',
            ],
            [0.64, { dw: 58, tw: 26, hw: 10, dr: -6 }, 'io'],
            [0.84, { dw: 60 }, 'lin'],
            [1.28, { dw: -58, tw: -34, hw: -20, dr: 6 }, 'io'],
            [1.5, { dw: -60 }, 'lin'],
            end(1.9),
          ],
        }
      : {
          seq: [
            start,
            [0.26, { ...H.brow, hy: 0.02 * s, hz: 0.05 * s, hp: 5, tp: 12, dp: -4, dw: 0 }, 'out'],
            [0.62, { dw: 44, tw: 18, hw: 6 }, 'io'],
            [0.8, { dw: 46 }, 'lin'],
            [1.26, { dw: -40, tw: -26, hw: -14 }, 'io'],
            [1.46, { dw: -42 }, 'lin'],
            end(1.85),
          ],
        };
  // ---- and the one he could become, as well as his own body lets him
  {
    const up = (d) => ({
        hy: 0.07 * s,
        fy: d > 0 ? 0.26 * s : 0.02,
        gy: d > 0 ? 0.02 : 0.26 * s,
        fz: d > 0 ? 0.14 * s : -0.06,
        gz: d > 0 ? -0.06 : 0.14 * s,
        tr: 3 * d,
      }),
      down = { hy: -0.05 * s, fy: 0, gy: 0, fz: 0, gz: 0 }; // a horse: forelegs up, a toss of the head, and he prances
    M.asN = {
      seq: [
        start,
        [0.12, { hy: -0.12 * s, tp: 12, dp: 10 }, 'out'],
        [0.3, { ...H.hoof, hp: -12, tp: -14, dp: -30, dw: 14, ...up(1) }, 'out'],
        [0.44, { ...down, dp: 6, dw: -4, ry: H.hoof.ry - 0.14 * s, ly: H.hoof.ly + 0.06 * s }, 'in2'],
        [0.6, { ...up(-1), dp: -26, dw: -14, ry: H.hoof.ry + 0.06 * s, ly: H.hoof.ly - 0.14 * s }, 'out2'],
        [0.74, { ...down, dp: 6, dw: 4 }, 'in2'],
        [0.9, { ...up(1), dp: -28, dw: 14, ry: H.hoof.ry, ly: H.hoof.ly }, 'out2'],
        [1.04, { ...down, dp: 0, dw: 0 }, 'in2'],
        end(1.45),
      ],
    };
  }
  // the marksman: one eye shut, he takes aim, breathes out, the shot kicks him, and he looks whether it hit
  M.asB = {
    seq: [
      start,
      [0.3, { ...H.aim, hw: -34, tw: -6, hy: -0.09 * s, tp: 8, dw: 34, dp: 10, dr: 10, fz: -0.24 * s, gz: 0.18 * s, fw: -24 }, 'out'],
      [0.78, { hy: -0.11 * s, tp: 10 }, 'lin'],
      [0.83, { hz: -0.09 * s, tp: -5, rp: (H.aim.rp || 0) + 14, dp: -4 }, 'out2'],
      [1.02, { hz: -0.03 * s, tp: 4, rp: H.aim.rp || 0, dp: 6 }, 'io'],
      [1.24, { ry: H.aim.ry - 0.18 * s, dp: -12, dr: 0, hy: -0.02 * s }, 'io'],
      end(1.65),
    ],
  };
  // the tower: he makes himself broad, and the floor has to bear every step
  M.asR = {
    seq: [
      start,
      [0.24, { ...H.big, hy: 0.04 * s, hp: -6, tp: -10, dp: 6, dw: 0, hw: 0, tw: 0, fx: 0.12 * s, gx: 0.12 * s }, 'out'],
      [0.42, { tr: 10, hx: 0.08 * s, gy: 0.2 * s, hy: 0.05 * s }, 'io'],
      [0.52, { tr: 0, hx: 0, gy: 0, hy: -0.12 * s, tp: 6 }, 'in2'],
      [0.76, { tr: -10, hx: -0.08 * s, fy: 0.2 * s, hy: 0.05 * s, tp: -10 }, 'io'],
      [0.86, { tr: 0, hx: 0, fy: 0, hy: -0.12 * s, tp: 6 }, 'in2'],
      [1.1, { hy: 0.02 * s, tp: -12, dp: 4 }, 'io'],
      end(1.55),
    ],
  };
  // a bow, as at court, and once around with the arms open
  M.asQ = {
    seq: [
      start,
      [0.3, { ...H.wide, hy: 0.04 * s, tp: -10, dp: -18, dw: 0 }, 'out'],
      [0.7, { hy: -0.16 * s, hp: 10, tp: 26, dp: 18, fz: -0.3 * s, fx: -0.06 * s }, 'io'],
      [0.95, { dp: 20 }, 'lin'],
      [1.25, { hy: 0.03 * s, hp: -2, tp: -8, dp: -12, fz: -0.04, fx: 0 }, 'io'],
      end(1.65),
    ],
  };
  // nothing, please: he lets it all go, shoulders, head and all
  M.rest = {
    seq: [
      start,
      [0.4, { hy: 0.03 * s, tp: -12, dp: -20 }, 'io'],
      [0.95, { hy: -0.08 * s, hp: 6, tp: 18, dp: 22, ly: REST[f].ly - 0.12 * s, la: REST[f].la - 20 }, 'io'],
      [1.4, { hy: -0.07 * s, tp: 16 }, 'io'],
      [1.7, { tp: 18 }, 'lin'],
      end(2.2),
    ],
  };
  // what one hears of it, softly (src/audio/fight.js 'mime'): [second, what, how much]
  const T = {
    strike: B.strike.reduce((a, [, w, k, r], i) => {
      const t = B.strike.slice(0, i).reduce((q, [, x, y, z]) => q + x + y + z, 0) + w - 0.03;
      a.push([t, 'swing', 1]);
      return a;
    }, []),
    special: B.special.length
      ? [
          [0.1, 'gear', 1],
          [B.special[0][1] - 0.02, f === 'b' ? 'click' : 'swing', 2],
        ]
      : [
          [0.24, 'gear', 1],
          [0.68, 'swing', 2],
          [0.78, 'thud', 1.4],
        ],
    dash: [
      [0.12, 'swing', 0.5],
      [0.31, 'step', 1],
      [0.35, 'swing', 0.5],
      [0.54, 'step', 1],
      [0.77, 'step', 0.7],
    ],
    guard: [
      [0.12, 'gear', 1],
      [0.5, 'knock', 1],
      [1.0, 'gear', 0.5],
    ],
    life: [
      [0.42, 'heart', 1],
      [0.6, 'heart', 0.6],
      [0.94, 'heart', 1],
      [1.12, 'heart', 0.6],
    ],
    army: [
      [0.1, 'gear', 0.8],
      [0.4, 'swing', 0.4],
      [0.72, 'swing', 0.4],
      [1.0, 'swing', 1],
    ],
    time: [0, 1, 2, 3, 4, 5].map((i) => [0.12 + i * 0.25 + 0.08, 'tick', i & 1]),
    board: [[0.1, 'gear', 0.6]],
    asN: [
      [0.44, 'hoof', 1],
      [0.74, 'hoof', 0.9],
      [1.04, 'hoof', 1],
    ],
    asB: [
      [0.24, 'cock', 1],
      [0.8, 'click', 1],
    ],
    asR: [
      [0.12, 'gear', 1],
      [0.52, 'thud', 1],
      [0.86, 'thud', 1.1],
    ],
    asQ: [
      [0.16, 'cloth', 1],
      [0.42, 'gear', 0.5],
    ],
    rest: [[0.86, 'gear', 0.7]],
  };
  for (const k in M) M[k].beats = T[k] || [];
  return M;
}
/** which scene for which card. v: the id of a power, 'become' or 'rest'; foe: whom he has beaten */
export const sceneOf = (v, byId, foe) =>
  v === 'rest' ? 'rest' : v === 'become' ? { n: 'asN', b: 'asB', r: 'asR', q: 'asQ' }[foe] || null : byId[v]?.verb || null;
export const LONG = (c) => (c.chain ? c.chain.reduce((a, [, w, b, r]) => a + w + b + r, 0) : c.seq[c.seq.length - 1][0]);
// ---- the player
// a foot that comes down hard raises dust; the rest is only heard
function beat(A, t, what, k) {
  const r = A.root.position,
    o = A.root.parent?.position || r,
    x = o.x + r.x,
    z = o.z + r.z,
    G = A.G;
  if (what === 'thud') {
    G.fx?.dustRing?.(x, z, 0.7 * A.scale * SIZE[A.kind], { n: 9, a: 0.16 });
    G.cam?.shake?.(0.1 * k);
  }
  G.bus?.emit?.('actor', { t: 'mime', what, k, kind: A.kind, x, z, actor: A });
}
/** he sees you come flying (clips.js brace): wood and brass, thrown up in a hurry */
export const seesYou = (A) => beat(A, 0, { p: 'knock', q: 'swing' }[A.kind] || 'gear', A.kind === 'r' ? 1.6 : 1.3);
const WAIT = 0.08,
  AGAIN = 3.2,
  TIMES = 3; // whoever only passes over a card sets nothing off; whoever stays on it sees it again
/** he begins (or stops: null). A = the actor */
export function mimeStart(A, name) {
  const c = name ? A.K.mime?.[name] : null;
  if (!c) {
    A.mime = null;
    return;
  }
  if (A.mime?.name === name) return;
  A.mime = {
    name,
    c,
    t: -WAIT,
    n: TIMES,
    b: 0,
    key: '',
    clip: null,
    ent: { action: 'mime', phase: 'loop', pt: 0, pd: 0.4, at: 0, charge: 0, stag: 0, stun: 0, hurt: { t: 9 } },
  };
}
/** every frame while he stands there: { key, clip, ent } or null (he only stands) */
export function mimeNow(A, ent, dt) {
  const m = A.mime,
    c = m.c,
    e = m.ent;
  if (ent.at < 1.9) {
    m.t = -WAIT;
    return null;
  } // first he writes his move down
  m.t += dt;
  if (m.t < 0) return null;
  while (m.b < c.beats.length && m.t >= c.beats[m.b][0]) beat(A, ...c.beats[m.b++]);
  if (m.t >= c.long) {
    m.t = --m.n > 0 ? -AGAIN : -1e9;
    m.b = 0;
    return null;
  }
  if (!c.chain) {
    e.phase = 'loop';
    e.at = m.t;
    m.clip = c.clip;
    m.key = 'm_' + m.name;
    return m;
  }
  let t = m.t;
  for (let i = 0; i < c.chain.length; i++) {
    const [n, w, a, r] = c.chain[i],
      end = i === c.chain.length - 1;
    if (!end && t >= w + a + r) {
      t -= w + a + r;
      continue;
    }
    e.phase = t < w ? 'windup' : t < w + a ? 'active' : 'recover';
    e.pt = t < w ? t / w : t < w + a ? (t - w) / a : Math.min(1, (t - w - a) / (end ? r : 0.36));
    e.pd = w;
    e.at = t;
    m.clip = A.K.clips[n];
    m.key = 'm' + i;
    return m;
  }
  return null;
}
