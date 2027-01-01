// The pictures on the cards: diagrams out of an old chess book, five by five squares, drawn from one line of notation. Point at a card and its little pieces play it.
//   H = you (gold)  W = ours (outlined)  B = theirs (solid)  G / g = the ghost of one of ours / theirs      then kind and square: Hbb1  Bkd5
//   Hbb1/1e4      on beat 1 it goes to e4 (three beats, then it starts again)      Bpe4/x1  is taken on beat 1      Hpe1<c3/1e1  stands on e1, but plays from c3
//   b1>e4  arrow (a knight's jump bends by itself; b1>c3^ round the other corner)   b1~e4 dashed   b1)d1 an arc   g. t. r. in front: gold, teal, red
//   name@sq  a sign on a square, ^ small in its corner, *2 bigger, /2 comes on beat 2: burst fire drop heart clock cup env cloud eye hand shield x nail spikes ring ball(moves: ball@c1/3c5)  "word"@sq
//   wall@3 bricks along a rank   box@a1-c3   line@a3-b4-c4   inv  the corner is a light square (the cut of the real board it was taken from)
import { FIG, icon } from './icons.js';

const DIAGRAM = {
  // --- strike
  dragon: 'Wpa3 Wpb4 Wpc4 Wpd3 Wpe4 line@a3-b4-c4-d3-e4 Hbd4 g.d4>a1 fire@c3/1 fire@b2/2 fire@a1/3',
  fianchetto: 'Wpa2 Wpb3 Wpc2 Hbb2 Bre5/x1 g.b2>e5 g.b2>a3 burst@e5/1',
  windmill: 'Bke5 Wbc3 Hrd4/1c4/2d4/3b4 Bnc4/x1 Bpb4/x3 Bqa4 g.d4>a4 c3~e5',
  threefold: 'Hnc2/1d4/2c2/3d4 Brd4 Bpc5 Bpe5 g.c2>d4 d4>c2 burst@d4/3',
  xray: 'Hra3 Bnc3 Bqe3 Bpd4 g.a3>e3 burst@c3/1 burst@e3/2',
  smothered: 'Bke5 Brd5 Bpd4 Bpe4 Hnc4<d2/1c4 g.d2>c4 burst@e5/1',
  turk: 'Gkc3*2.9 Hpc2 Bnc5/x2 g.c3>c5/1 burst@c5/2',
  opposite: 'Hbb2 Wbc2 g.b2>e5 g.c2>a4 fire@d4/1 fire@e5/2 drop@b3/1 drop@a4/2',
  // --- special
  greek: 'Hbb1/1e4 Bpe4/x1 Bpc4 Bpd4 Bkd5 Brc5 g.b1>e4 burst@e4/2',
  gun: 'Hrc3 Wrc2 Wqc1 Bqc5/x3 Bpb5 Bpd5 g.c3>c5 ball@c3/1c5 ball@c2/2c5 ball@c1/3c5',
  tempo: 'Hnb1/1c3 Wpd2 Wpc2 Bqd5/2a5 Bpe5 g.b1>c3 r.d5~a5',
  pin: 'inv Hbb2 Bnc3 Bke5 Bpd3 Bpb4 g.b2>e5 nail@c3/1',
  // --- dash
  enpassant: 'gpb5 Bpb3/x1 Hpc3/1b4 r.b5~b3 g.c3>b4 burst@b3/1',
  luft: 'inv Hkd1/2e2 Wpc2 Wpd2 Wpe2/1e3 Bra1 r.a1>c1 e2>e3 g.d1>e2',
  smoke: 'inv Hpd2/1d4 Brc4/2a4 Bne5 Wpc2 Wpe2 g.d2>d4 c4>a4 cloud@d4*1.5/1',
  decoy: 'Hpe1<c3/1e1 Gpc3 Bqa5/2c3 g.c3~e1 r.a5>c3 drop@c3^/3',
  zwischenzug: 'Hrb1/1b5 Bkd5 Bne3/3c2 g.b1>b5 r.e3~c2 "1"@a3 "2"@d4',
  swindle: 'Hka1 Bqb3 Bkd4 x@a2 x@b2 x@b1 "½"@d2*1.5 heart@b5/1',
  accelerated: 'inv Wpa2 Wpb4 Wpc4 Wpd4 Wpe3 line@a2-b4-c4-d4-e3 Hbe4/1b1 g.e4>b1 fire@d3/1 fire@c2/1 fire@b1/2',
  // --- guard
  berlin: 'wall@3 Hkc1 Wpb2 Wpc2 Wpd2 Brc5/1c4/2c5 r.c5>c4 burst@c4/1',
  stonewall: 'Wpb2 Hpc3 Wpd2 Wpe3 Brc5/1c4/2c5 r.c5>c4 shield@c3*1.25/1',
  hedgehog: 'Wpa3 Wpb3 Wpd3 Wpe3 Hqc2 Bnc4/1c5 r.c4>c5 spikes@a3/1 spikes@b3/1 spikes@d3/1 spikes@e3/1',
  poisoned: 'Hpb2/x1 Wra1 Wnc3 Bqb5/1b2 Bpd5 r.b5>b2 drop@b2^/2',
  bongcloud: 'cloud@c2*2.2 Hkc1/1c2 Wqb1 Wbd1 Wpb2 Wpd2 Wpc4 Bqe5 g.c1>c2',
  immortal: 'inv Bkb5 Bba5 Bpb4 Bpd4 Wnb2 Wne4 Hbd3/1c4 g.d3>c4 t.c4>b5/2',
  // --- life
  liver: 'Hnd2/1c4 Bpc4/x1 Bkb5 Bqa5 Bre5 Bpd4 Bpe4 g.d2>c4 heart@b3/2',
  yogurt: 'Wkb1 Hpb2 Bkb5 Bpb4 cup@e2*1.2/1c2 g.e2>c2 heart@a2/2',
  gambit: 'inv Hpc4 Wpb4/x1 Bpc5/1b4 Wqc1 Wbb1 Wkd1 r.c5>b4 ring@b4',
  desperado: 'Hnc3/1d5 Bpb4 Brd5/x1 Bpe4 r.b4~c3 g.c3>d5 burst@d5/1',
  exchange: 'Hrc1/1c4 Bbc4/x1 Bpb5/2c4 Bpd3 g.c1>c4 r.b5>c4 burst@c4/2',
  evergreen: 'inv Hba2/1c4 Bnc4/x1 Wbb4 Wpd3 Bkd5 Bre5 g.a2>c4 t.c4>d5/2',
  // --- army
  battery: 'Wqa1 Hbb2 Bke5 Bpc5 Bpe4 g.b2>e5 a1>b2 burst@e5/1',
  discovered: 'Wra3 Hnc3/1d5 Bqd5/x1 Bke3 g.c3>d5 t.a3>e3/2',
  overprotect: 'Hpc3 Wrc1 Wba1 Wne2 Wqa5 c1>c3 a1>c3 e2>c3 a5>c3 ring@c3*1.15',
  helpmate: 'Bbe5 Bkc3 Hnb2/1d1 Bpb4 Bpd3 r.e5>b2 g.b2>d1 burst@c3/1 "h#"@a5*1.3', // the problem in which Black helps to mate his own king is written h#
  phalanx: 'Hpc2/1c3/2c4 Wpb2/1b3/2b4 Bnb5 Bpd5 g.c2>c4 b2>b4',
  ladder: 'Hra4/1e4 Bpb4/x1 Bpc4/x1 Bpd4/x1 Bke5 Wkc1 g.a4>e4 burst@b4/1 burst@c4/1 burst@d4/1',
  // --- time
  zugzwang: 'Hpc3 Wkb4 Bpc4 Bkd3/2e4 r.d3~e4 r.d3~e2 drop@d3^/1',
  hanging: 'clock@c4*2.5 Hpa1/1e1 g.a1>e1',
  deeper: 'Hpc2/1d2 Brc5/2c2 r.c5~c2 g.c2>d2 eye@a4*1.12',
  increment: 'Hpc1/1c2/2c3/3c4 clock@a5*1.2 g.c1>c5 "+2"@d2/1 "+2"@d3/2 "+2"@d4/3',
  sealed: 'env@c4*2.6 Hpc1 Bpa5 Bpe5 g.c1~c3',
  // --- two that found each other
  '?': '"?"@c3*3.4/2', // a page nobody has written on yet
  scholar: 'Hqd4<e3/1d4 Wba1 Wpc1 Bkc5 Bqb5 Bbd5 Bpa4 Bpb4 Bpe4 Bpc2 Bna3 Bnd3 g.e3>d4 t.a1>d4 "×4"@e1*.9/1',
  excelsior: 'Hpb1/1b2/2b3/3b5 Gpb2 Gpb3 Gpb4 g.b1>b5 Bkd5 Brc5 Bpe4',
  triangulation: 'Hkc3/1d2/2c2/3c3 Bkc5/1b5/2c5 Wpa4 Bpa5 Wpe3 Bpe4 g.c3>d2 g.d2>c2 g.c2>c3 drop@c5^/3',
  perpetual: 'Hqe2/1b5/2e2/3b5 Bkd5/1e4/2d5/3e4 Bpd4 Wka1 g.e2>b5 g.b5>e2 "+"@b2*1.5',
  boden: 'Hba3 Hbe2 Bkc5 Brd5 Bpd4 Bpa4 g.a3>c5 g.e2>b5 burst@c5/1',
  doublesac: 'Hbb1/1e4 Hba1/2d4 Bpe4/x1 Bpd4/x2 Bkd5 Brc5 Bpc4 g.b1>e4 g.a1>d4 burst@e4/1 burst@d4/2 "1"@e2 "2"@a3',
  compensation: 'Hrc2/2c5 Wpd3/x1 Bbe4/1d3 Bnc5/x2 Bpb5 r.e4>d3 g.c2>c5 "−1"@e2/1 "+3"@b4*1.2/2',
  doublecheck: 'Wre1 Hne3/1c4 Bke5 Bpa4 Bqb5 g.e3>c4 t.c4>e5^/1 t.e1>e5/1 "++"@b2*1.4/1',
  pawnstorm:
    'Wpa2/1a3/2a4 Wpb2/1b3/2b4 Hpc2/1c3/2c4 Wpd2/1d3/2d4 Wpe2/1e3/2e4 Bnb4/x2 Bpd4/x2 Bkc5 g.a2>a4 g.c2>c4 g.e2>e4 burst@b4/2 burst@d4/2',
  // --- on the board
  race: 'Hpb2/1b4 Bpd4/1d3 Gqb5/2 g.b2>b4 d4>d3 Wke1',
  nightrider: 'Hna1/1b3/2c5 g.a1>b3 g.b3>c5 Bpb2 Bpc4 Bpd5',
  illegal: 'Hrc2/1d3 g.c2~d3 "?!"@e4*1.2/1 Bqb5 Wkb1',
  castling: 'inv Hkb2/1d2 Wre2/1c2 g.b2)d2 e2)c2 Bbc5 Bqe5',
  jadoube: 'Hnb1<c3/1b1 Gnc3 Bpb4 Bqd5 g.c3~b1',
  touchmove: 'Hpb2 Bnd3/2e5 hand@d2*1.25/1 r.d3>e5 Bpb5',
  draw: 'Hpc2 Brc4/2c5 "½–½"@c3*1.1/1 r.c4~c5 Wkb1',
  adjourn: 'Wka1 Hpc1 Bkd5 Bpb5 env@c3*2 "II"@e1*1.2',
  device: 'Hpc2/1c4 device@a2*1.5 "!!"@d4*1.3 Bqe5 g.c2>c4',
  prep: 'Hnb1/1c3 Bpd5/2d4 g.b1>c3 r.d5~d4 eye@a4*1.12',
  fortress: 'Hpb2 Wra2 Wbc2 box@a1-c3 Bqe5/1d4/2e5 r.e5>d4',
  intermezzo: 'Hrb1/1b4/2e4 Bnb4/x1 Bbe4/x2 Bpd5 g.b1>b4 g.b4>e4 "1"@a3 "2"@d3',
  simul: 'Hpc2/1c3 Wna1/1b3 Wre1/1e4 Bqc5 g.c2>c3 a1>b3 e1>e4',
  underpromotion: 'Hpc4/x1 Hnc5/1 Bka4 Bqe4 g.c4>c5 t.c5>a4/2 t.c5>e4/2',
  odds: 'Wra1 Hnb1/1c3 Wbc1 Wqd1 Wke1 Wpa2 Wpb2 Wpc2 Wpd2 Wpe2 Bra5 ring@b5 Bbc5 Bqd5 Bke5 g.b1>c3',
};

const S = 50,
  F = (s) => s.charCodeAt(0) - 97,
  X = (s) => F(s) * S + 25,
  Y = (s) => 275 - s[1] * S,
  n1 = (v) => Math.round(v * 10) / 10;
const beat = (t) => {
  const o = {};
  for (const m of t.matchAll(/\/(x?)([123])([a-e][1-5])?/g))
    if (m[1]) o.out = +m[2];
    else if (m[3]) (o.go ||= {})[m[2]] = m[3];
    else o.in = +m[2];
  return o;
};

// where it is on every beat, seen from where it stands in the picture
function motion(at, from, go) {
  let p = from || at,
    s = '';
  const v = (q) => [X(q) - X(at), Y(q) - Y(at)];
  [0, 1, 2, 3].forEach((i) => {
    if (go?.[i]) p = go[i];
    const [x, y] = v(p);
    s += `--x${i}:${x}px;--y${i}:${y}px;`;
  });
  return s;
}
const wrap = (inner, o, extra = '') =>
  `<g class="${[o.go || o.from ? 'mv' : '', o.in ? 'in' + o.in : '', o.out ? 'out' + o.out : '', extra].filter(Boolean).join(' ')}"${o.style ? ` style="${o.style}"` : ''}>${inner}</g>`;

function arrow(c, a, b, how, o, full, turn) {
  let x0 = X(a),
    y0 = Y(a),
    x1 = X(b),
    y1 = Y(b);
  const dx = x1 - x0,
    dy = y1 - y0,
    L = Math.hypot(dx, dy),
    knight = (Math.abs(dx) === S && Math.abs(dy) === 2 * S) || (Math.abs(dx) === 2 * S && Math.abs(dy) === S);
  const stop = full.has(b) ? 21 : 6,
    go = full.has(a) ? 19 : full.ends.has(a) ? (L > 100 ? 24 : 11) : 4;
  let d, ex, ey; // the last piece of the way decides where the head points
  if (how === ')') {
    const mx = (x0 + x1) / 2,
      my = y0 - 96,
      top = 25;
    ex = (x1 - mx) * 0.42;
    ey = 56;
    const l = Math.hypot(ex, ey);
    ex /= l;
    ey /= l;
    y1 -= top;
    d = `M${x0} ${y0 - 25}Q${mx} ${my} ${n1(x1 - ex * 11)} ${n1(y1 - ey * 11)}`;
  } else if (knight) {
    const long = Math.abs(dy) > Math.abs(dx),
      sg = Math.sign,
      on = (px, py) => +full.has('abcde'[(px - 25) / S] + (275 - py) / S),
      A1 = long ? on(x0, y1) + on(x0, y0 + sg(dy) * S) : on(x1, y0) + on(x0 + sg(dx) * S, y0),
      A2 = long ? on(x1, y0) + on(x1, y0 + sg(dy) * S) : on(x0, y1) + on(x0 + sg(dx) * S, y1),
      up = (A2 < A1 ? !long : long) !== !!turn,
      kx = up ? x0 : x1,
      ky = up ? y1 : y0;
    ex = up ? Math.sign(dx) : 0;
    ey = up ? 0 : Math.sign(dy);
    const fx = up ? 0 : Math.sign(dx),
      fy = up ? Math.sign(dy) : 0;
    x1 -= ex * stop;
    y1 -= ey * stop;
    d = `M${n1(x0 + fx * go)} ${n1(y0 + fy * go)}L${n1(kx - fx * 9)} ${n1(ky - fy * 9)}Q${kx} ${ky} ${n1(kx + ex * 9)} ${n1(ky + ey * 9)}L${n1(x1 - ex * 11)} ${n1(y1 - ey * 11)}`;
  } else {
    ex = dx / L;
    ey = dy / L;
    x1 -= ex * stop;
    y1 -= ey * stop;
    d = `M${n1(x0 + ex * go)} ${n1(y0 + ey * go)}L${n1(x1 - ex * 11)} ${n1(y1 - ey * 11)}`;
  }
  const hx = x1 - ex * 16,
    hy = y1 - ey * 16,
    head = `M${n1(x1)} ${n1(y1)}L${n1(hx - ey * 9)} ${n1(hy + ex * 9)}L${n1(hx + ey * 9)} ${n1(hy - ex * 9)}Z`;
  return wrap(
    `<path class="hal" d="${d}"/><path class="hal" d="${head}"/><path class="sh${how === '~' ? ' da' : ''}" d="${d}"/><path class="hd" d="${head}"/>`,
    o,
    'ar ' + ({ g: 'go', t: 'te', r: 're' }[c] || ''),
  );
}

const ray = (n, r0, r1, a0 = 0, a1 = 360) => {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = ((a0 + (i / (a1 - a0 === 360 ? n : n - 1)) * (a1 - a0)) * Math.PI) / 180,
      r = r1 * (i % 2 ? 0.78 : 1);
    s += `M${n1(Math.cos(a) * r0)} ${n1(Math.sin(a) * r0)}L${n1(Math.cos(a) * r)} ${n1(Math.sin(a) * r)}`;
  }
  return s;
};
const use = (id, c = '') =>
  `<g class="${c}" transform="translate(-20 -20) scale(.833)">${icon(id).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
const SIGN = {
  burst: () => `<path class="bu" d="${ray(12, 15, 25)}"/>`,
  fire: () =>
    '<path class="fl" d="M0-19C2-11 12-6 12 5C12 14 6 19 0 19C-6 19-12 14-12 5C-12-1-8-4-7-9C-5-6-4-5-3-4C-3-10-2-14 0-19Z"/><path class="fi" d="M0-2C1 2 6 5 6 10C6 14 3 17 0 17C-3 17-6 14-6 10C-6 6-2 4 0-2Z"/>',
  drop: () => '<path class="po" d="M0-18C4-9 12-2 12 7A12 12 0 0 1-12 7C-12-2-4-9 0-18Z"/><path class="ph" d="M-6 7A6 6 0 0 0 0 13"/>',
  heart: () => use('heart', 'he'),
  clock: () => use('clock', 'ink'),
  device: () => use('device', 'ink'),
  eye: () =>
    '<path class="ln" d="M-21 0C-12-13 12-13 21 0C12 13-12 13-21 0Z"/><circle class="fu" r="7"/><path class="ln" d="M-16-13L-19-19M0-17V-23M16-13L19-19"/>',
  cup: () =>
    '<path class="pa" d="M-13-10H13L9 17H-9Z"/><path class="ln" d="M-13-10H13L9 17H-9Z"/><path class="ln" d="M-16-10H16M-11 2H11"/><path class="ln" d="M3-11L12-24"/><circle class="be" cx="-4" cy="-13" r="3.4"/><circle class="be" cx="3" cy="-15" r="3.4"/>',
  env: () =>
    '<path class="pa" d="M-21-13H21V13H-21Z"/><path class="ln" d="M-21-13H21V13H-21ZM-21-13L0 4L21-13M-21 13L-7-1M21 13L7-1"/><circle class="wx" cy="3" r="6"/>',
  cloud: () =>
    '<path class="pa" d="M-17 10A8 8 0 0 1-15-5A11 11 0 0 1 5-10A9 9 0 0 1 16-2A6.500 6.500 0 0 1 16 10Z"/><path class="ln th" d="M-17 10A8 8 0 0 1-15-5A11 11 0 0 1 5-10A9 9 0 0 1 16-2A6.500 6.500 0 0 1 16 10Z"/>',
  hand: () =>
    '<path class="pa" d="M-4 21L-7 13L-15 4C-17 1-13-2-10 0L-6 4V-15C-6-19 0-19 0-15V-3L9-1C13 0 14 3 13 7L10 21Z"/><path class="ln" d="M-4 21L-7 13L-15 4C-17 1-13-2-10 0L-6 4V-15C-6-19 0-19 0-15V-3L9-1C13 0 14 3 13 7L10 21M4-2V4"/>',
  shield: () => '<path class="ln sg" d="M-21-19C-9-25 9-25 21-19V2C21 13 11 20 0 24C-11 20-21 13-21 2Z"/>',
  x: () => '<path class="xx" d="M-9-9L9 9M9-9L-9 9"/>',
  nail: () => '<circle class="ln sr" r="23"/><path class="ln sr" d="M-23 0H-15M23 0H15M0-23V-15M0 23V15"/>',
  spikes: () => '<path class="bu" d="M-16-22L-19-33M-6-24L-7-37M6-24L7-37M16-22L19-33"/>',
  ring: () => '<circle class="ln da" r="21"/>',
  ball: () => '<circle class="ba" r="6"/>',
  waves: () => '<path class="ln" d="M-14-24A20 20 0 0 1 14-24M-9-19A13 13 0 0 1 9-19"/>',
};

let uid = 0;
/** the whole picture as SVG text. id: a power. '' if there is none */
export function diagram(id) {
  const src = DIAGRAM[id];
  if (!src) return '';
  const T = src.split(' ').filter((t) => !/[?]$|\.\.\.$/.test(t)),
    inv = T.includes('inv'),
    full = new Set(),
    P = [],
    A = [],
    U = [],
    O = [];
  let sq = '',
    wl = '';
  for (let f = 0; f < 5; f++)
    for (let r = 1; r <= 5; r++) if ((f + r) % 2 === (inv ? 0 : 1)) sq += `M${f * S} ${250 - r * S}h${S}v${S}h-${S}Z`;
  full.ends = new Set();
  for (const t of T) {
    let m = /^[HWB][pnbrqk]([a-e][1-5])/.exec(t);
    if (m) full.add(m[1]);
    m = /^(?:[gtr]\.)?[a-e][1-5][>~]([a-e][1-5])/.exec(t);
    if (m) full.ends.add(m[1]);
  }
  for (const t of T) {
    let m;
    const o = beat(t);
    if ((m = /^([HWBGg])([pnbrqk])([a-e][1-5])(?:<([a-e][1-5]))?(?:\*([\d.]+))?/.exec(t))) {
      const [, c, k, s, from, z] = m,
        k0 = (+z || 1) * 0.94;
      if (o.go || from) {
        o.from = from;
        o.style = motion(s, from, o.go);
      }
      P.push([
        c === 'H' ? 2 : +z > 1.5 ? 0 : 1,
        wrap(
          `<g class="${{ H: 'ph_', W: 'pw_', B: 'pb_', G: 'gh_', g: 'gh_ gb_' }[c]}" transform="translate(${n1(X(s) - 24 * k0)} ${n1(Y(s) - 24.5 * k0)}) scale(${n1(k0 * 100) / 100})">${FIG[k]}</g>`,
          o,
        ),
      ]);
    } else if ((m = /^(?:([gtr])\.)?([a-e][1-5])([>~)])([a-e][1-5])(\^)?/.exec(t)))
      A.push(arrow(m[1], m[2], m[4], m[3], { in: o.in }, full, m[5]));
    else if ((m = /^wall@(\d)/.exec(t))) {
      const y = 250 - m[1] * S;
      let b = '';
      for (let r = 0; r < 3; r++)
        for (let i = -1; i < 6; i++) {
          const x = i * 50 + (r % 2 ? 25 : 0),
            w = Math.min(250, x + 50) - Math.max(0, x);
          if (w > 0) b += `<rect x="${Math.max(0, x)}" y="${y + r * 16.7 + 0.6}" width="${w}" height="15.500"/>`;
        }
      wl += `<g class="wl">${b}</g>`;
    } else if ((m = /^box@([a-e][1-5])-([a-e][1-5])/.exec(t)))
      wl += `<path class="bx" d="M${X(m[1]) - 25} ${Y(m[2]) - 25}H${X(m[2]) + 25}V${Y(m[1]) + 25}"/>`;
    else if ((m = /^line@(.+)/.exec(t)))
      U.push(
        `<path class="st" d="M${m[1]
          .split('-')
          .map((s) => X(s) + ' ' + Y(s))
          .join('L')}"/>`,
      );
    else if ((m = /^"([^"]+)"@([a-e][1-5])(?:\*([\d.]+))?/.exec(t)))
      O.push(
        `<g transform="translate(${X(m[2])} ${Y(m[2])})">${wrap(/^\d$/.test(m[1]) ? `<circle class="pa" r="13"/><circle class="ln" r="13"/><text class="tx nh" y="7" style="font-size:20px">${m[1]}</text>` : `<text class="tx" y="9" style="font-size:${n1(27 * (+m[3] || 1))}px">${m[1]}</text>`, o)}</g>`,
      );
    else if ((m = /^(\w+)@([a-e][1-5])(\^)?(?:\*([\d.]+))?/.exec(t)) && SIGN[m[1]]) {
      const c = m[3] ? 15 : 0;
      if (o.go) o.style = motion(m[2], null, o.go);
      (m[1] === 'cloud' || m[1] === 'clock' || m[1] === 'env' ? U : O).push(
        `<g transform="translate(${X(m[2]) + c} ${Y(m[2]) - c})">${wrap(`<g transform="scale(${+m[4] || (c ? 0.66 : 1)})">${SIGN[m[1]]()}</g>`, o, m[1] === 'ball' ? 'shot s' + Object.keys(o.go || { 1: 1 })[0] : '')}</g>`,
      );
    }
  }
  return `<svg class="dg" viewBox="0 0 250 250" aria-hidden="true"><defs><pattern id="dgh${++uid}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7"/></pattern></defs><path class="dk" fill="url(#dgh${uid})" d="${sq}"/>${wl}<g class="all">${U.join('')}${P.filter(
    (p) => !p[0],
  )
    .map((p) => p[1])
    .join('')}${A.join('')}${P.filter((p) => p[0])
    .sort((a, b) => a[0] - b[0])
    .map((p) => p[1])
    .join('')}${O.join('')}</g></svg>`;
}
