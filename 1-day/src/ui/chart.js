// The interface's test card. Chrome builds a small program for every new pair of shape and paint, three times over: for things with few lines, with many lines (4 samples), and for such a thing that is painted
// again in part; and one more for every way a finished sheet is laid on the picture (turned, half seen, darkened, cut round). 50 to 200 ms each, and the picture stands still.
// So here they are all, small, one row after the other, and warm.js shows them while the title stands. Which ones the game needs: notes/tests/ui-pipes.mjs with &nowarmui; what each row gives: notes/tests/ui-chart.mjs
import { icon } from './dom.js';

const G4 = '#8a6a2f, #3a2a18',
  T4 = 'rgba(232,194,106,.5), rgba(20,14,8,.2)',
  G8 = 'rgba(232,194,106,.6), rgba(90,60,30,.5) 20%, rgba(60,40,20,.4) 45%, rgba(40,26,14,.3) 70%, rgba(20,14,8,.2) 85%, transparent';
const box = (css, inner = '') => `<i style="${css}">${inner}</i>`,
  svg = (inner, css = '') => `<svg viewBox="0 0 48 48" style="${css}">${inner}</svg>`;
const STAR = 'M24 4L29 18L44 18L32 27L37 42L24 33L11 42L16 27L4 18L19 18Z',
  RINGS = 'M24 4a20 20 0 1 0 .01 0ZM24 14a10 10 0 1 1 -.01 0Z';
/** the things that are drawn on a sheet, by themselves and inside something with round corners */
const PAINT = {
  flat:
    box('background:#241a10') +
    box('background:rgba(232,194,106,.4)') +
    box('background:#241a10;border-radius:.4rem') +
    box('background:rgba(14,9,6,.9);border-radius:.4rem;box-shadow:0 .2rem .8rem rgba(0,0,0,.7)'),
  cast:
    box('width:9rem;height:7rem;background:rgba(14,9,6,.9);border-radius:.4rem;box-shadow:0 .2rem .8rem rgba(0,0,0,.7)') +
    box('width:9rem;height:7rem;background:#241a10;box-shadow:0 0 1rem rgba(0,0,0,.7)') +
    box('width:7rem;height:7rem;border-radius:50%;box-shadow:0 0 1rem rgba(232,194,106,.7)') +
    box('width:5rem;height:4rem;border-radius:1.6rem .3rem 1rem .2rem;box-shadow:0 .05rem .19rem rgba(0,0,0,.8)'),
  inner:
    box('width:7rem;height:5rem;border-radius:.5rem;box-shadow:inset 0 0 1.4rem rgba(0,0,0,.8)') +
    box('width:7rem;height:5rem;border-radius:.5rem;box-shadow:inset 0 0 .5rem rgba(232,194,106,.6),0 0 .4rem rgba(232,194,106,.4)') +
    box('width:7rem;height:5rem;box-shadow:inset 0 0 .2rem rgba(232,194,106,.6)'),
  grad:
    box(`background:linear-gradient(${G4})`) +
    box(`background:linear-gradient(${T4})`) +
    box(`background:linear-gradient(${G4});border-radius:.4rem`) +
    box(`background:linear-gradient(${G8})`),
  glow:
    box(`background:radial-gradient(${G4})`) +
    box(`background:radial-gradient(${T4})`) +
    box(`background:radial-gradient(${T4});border-radius:.4rem`) +
    box(`background:radial-gradient(${G8})`) +
    box(`background:radial-gradient(${G8});border-radius:.4rem`),
  turn:
    box(`background:conic-gradient(${T4})`) +
    box(`background:conic-gradient(${T4});border-radius:50%`) +
    box('border:.1rem solid #e8c26a;border-radius:50%') +
    box('border:.1rem solid #e8c26a;border-radius:.4rem;box-shadow:inset 0 0 .5rem rgba(232,194,106,.6)'),
  word: `<b class="disp">Rd8!</b><b style="text-shadow:0 .08rem .4rem #000,0 0 1.2rem #000">Nf6</b><b style="font-family:Hand">e4</b><b style="text-shadow:0 .05rem .15rem #000">c5</b><b style="text-shadow:0 .05rem .25rem #000">d4</b><b style="text-shadow:0 .05rem .19rem #000">a6</b><b style="font-size:4rem;text-shadow:0 .06rem .2rem rgba(0,0,0,.8)">0</b>`,
  star:
    svg(`<path d="${STAR}" fill="#e8c26a"/>`) + svg(`<path d="${STAR}" fill="#e8c26a" fill-opacity=".5"/>`, 'width:1.4rem;height:1.4rem'),
  line:
    svg(`<path d="${STAR}" fill="#e8c26a" fill-opacity=".5"/>`) +
    svg(`<path d="${RINGS}" fill="#e8c26a" fill-rule="evenodd"/>`) +
    svg(`<path d="M8 40L24 8L40 40Z" fill="#e8c26a"/><path d="M8 40L24 8L40 40Z" fill="#37c8b4" fill-opacity=".4"/>`),
  bow:
    svg(
      `<path d="M6 40C14 4 34 4 42 40" fill="none" stroke="#e8c26a" stroke-width="3"/><path d="M6 30L24 10L42 30" fill="none" stroke="#e8c26a" stroke-opacity=".5" stroke-width="3" stroke-linejoin="round"/>`,
    ) +
    svg(
      `<circle cx="24" cy="24" r="18" fill="none" stroke="#e8c26a" stroke-width="4" stroke-dasharray="60 200"/><circle cx="24" cy="24" r="10" fill="none" stroke="#e8c26a" stroke-opacity=".6" stroke-width="3" pathLength="100" stroke-dasharray="40 100" stroke-linecap="round"/>`,
    ),
  icon: icon('crown') + icon('fork') + icon('army'),
  pic: '<img src="assets/ui/portraits/w_n.webp">',
  large: `<i style="width:11rem;height:11rem">${icon('crown')}</i><i style="width:11rem;height:11rem">${icon('n')}</i>`,
  half:
    box(`background:radial-gradient(${G8});opacity:.5`) +
    box(`background:linear-gradient(${G8});opacity:.5`) +
    `<i style="opacity:.5">${icon('crown')}<b>e4</b></i>` +
    `<i style="opacity:.6;background:rgba(232,194,106,.4);border-radius:.4rem">${box('background:#241a10;width:1rem;height:1rem')}</i>`,
  soft:
    `<i style="filter:drop-shadow(0 .1rem .1rem rgba(0,0,0,.9))">${icon('crown')}</i>` +
    `<i style="filter:drop-shadow(0 .05rem .18rem rgba(0,0,0,.9))">${icon('crown')}</i>` +
    `<i style="filter:drop-shadow(0 0 .6rem rgba(0,0,0,.8))">${icon('crown')}</i>` +
    `<i style="filter:drop-shadow(0 .5rem 1.4rem rgba(0,0,0,.8))">${icon('crown')}</i>`,
  mask:
    box('background:linear-gradient(rgba(16,9,5,.9),rgba(16,9,5,.7));-webkit-mask:linear-gradient(90deg,transparent,#000 30%)') +
    `<i style="-webkit-mask:linear-gradient(90deg,transparent,#000 30%,#000 70%,transparent)">${icon('crown')}</i>`,
};
/** ways a finished sheet comes into the picture */
const WAY = {
  turn: 'transform:rotate(4deg)',
  big: 'transform:scale(1.06)',
  half: 'opacity:.5',
  halfturn: 'opacity:.5;transform:rotate(4deg)',
  dark: 'filter:brightness(.8)',
  dark2: 'filter:brightness(.8) saturate(.9)',
  darkturn: 'filter:brightness(.8);transform:rotate(4deg)',
  dark2turn: 'filter:brightness(.8) saturate(.9);transform:rotate(4deg)',
  dark2half: 'filter:brightness(.8) saturate(.9);opacity:.5',
  dark2halfturn: 'filter:brightness(.8) saturate(.9);opacity:.5;transform:rotate(4deg)',
  cast: 'filter:drop-shadow(0 .3rem .6rem #000)',
  castturn: 'filter:drop-shadow(0 .3rem .6rem #000);transform:rotate(4deg)',
  mask: '-webkit-mask:linear-gradient(90deg,transparent,#000 30%)',
  maskturn: '-webkit-mask:linear-gradient(90deg,transparent,#000 30%);transform:rotate(4deg)',
};
const MANY = svg(
    Array.from({ length: 8 }, (_, i) => `<path transform="translate(${i * 5} ${i * 3}) scale(.2)" d="${STAR}" fill="#e8c26a"/>`).join(''),
  ),
  round = (x) => `<u>${x}</u>`;
const small = (inner, css = '') => `<div class="cs" style="width:10rem;height:5rem;${css}">${inner}</div>`,
  sheet = (few, inner, css = '') =>
    `<div class="cs${few ? '' : ' x4'}" style="${css}">${few ? '' : MANY}${inner}${few ? '' : MANY + '<s></s>'}</div>`;

/** [name, html, again]: again = these sheets are painted again in part, a few times in a row (only then does the browser go on with an old sheet instead of a new one, and that is a third kind of program) */
export function rows() {
  const L = [],
    K = Object.entries(PAINT),
    W = Object.entries(WAY),
    ways = [];
  for (let i = 0; i < W.length; i += 3) {
    const part = W.slice(i, i + 3),
      name = part.map(([k]) => k).join(' ');
    ways.push(
      ['way ' + name, part.map(([, css]) => sheet(1, PAINT.flat, css) + `<u>${sheet(1, PAINT.flat, css)}</u>`).join(''), 0],
      [
        'ways ' + name,
        part
          .map(
            ([, css]) =>
              small(PAINT.flat, css) +
              small(small(PAINT.flat) + small(PAINT.word), css) +
              `<u>${small(small(PAINT.flat) + small(PAINT.word), css)}</u>`,
          )
          .join(''),
        0,
      ],
    );
  }
  for (const [k, x] of K) L.push([k, sheet(1, x) + sheet(1, round(x)), 0], [k + ' x4', sheet(0, x + round(x)), 0]);
  L.push(...ways);
  for (let i = 0; i < K.length; i += 3)
    L.push([
      'again ' +
        K.slice(i, i + 3)
          .map(([k]) => k)
          .join(' '),
      K.slice(i, i + 3)
        .map(([, x]) => sheet(0, x + round(x)))
        .join(''),
      1,
    ]);
  return L;
}
