// Every icon of the game, drawn here: figurines (solid) and signs (engraved lines). Grid 48 x 48.
//   icon('n')  icon('hold')  icon('power-id')      colour = currentColor, accent = var(--accent, currentColor)
// class f: filled   class l: line   class a: filled in the accent colour   class b: line in the accent colour

const BASE = '<rect class="f" x="10.5" y="39" width="27" height="5" rx="1.8"/>';
export const FIG = {
  p: `<circle class="f" cx="24" cy="13.2" r="6.9"/><rect class="f" x="16.4" y="21" width="15.200" height="3.200" rx="1.600"/>
      <path class="f" d="M20.300 25.400C20.300 31 17.600 34.600 13.600 37.800H34.400C30.400 34.600 27.700 31 27.700 25.400Z"/>${BASE}`,
  n: `<path class="f" fill-rule="evenodd" d="M35.900 37.800C38.300 26.800 37 14.200 26 9L23.400 4.200L20.400 9.200C17.200 10.700 15.400 13.200 14 16.400L9.300 23.200C8.500 24.500 8.700 25.900 9.700 26.900L11.500 28.600C12.500 29.400 13.900 29.300 14.900 28.500L17 26.700C19 26.900 21 26.300 22.600 24.900C22.900 29 14.500 31 13.900 37.800ZM18.300 15.300A1.500 1.500 0 1 0 21.300 15.300A1.500 1.500 0 1 0 18.300 15.300Z"/>
      <path d="M27.400 13.600C31.300 17 32.700 23.600 32 31.500" fill="none" stroke="var(--cut,#14110e)" stroke-width="1.500" stroke-linecap="round"/>${BASE}`,
  b: `<circle class="f" cx="24" cy="6.300" r="2.700"/><path class="f" fill-rule="evenodd" d="M24 9.200C29.800 12.900 32.200 17 32.200 20.400C32.200 24.700 28.500 27 24 27C19.500 27 15.800 24.700 15.800 20.400C15.800 17 18.200 12.900 24 9.200ZM26.500 13.400L21.800 20.700L23.800 22L28.600 14.700Z"/>
      <rect class="f" x="16.800" y="28.400" width="14.400" height="2.800" rx="1.400"/><path class="f" d="M20.600 32.400C20.500 34.600 18 36.400 14.400 37.800H33.600C30 36.400 27.500 34.600 27.400 32.400Z"/>${BASE}`,
  r: `<path class="f" d="M12.500 7H18.300V11.200H21.300V7H26.700V11.200H29.700V7H35.500V16.200L31.800 19.600H16.200L12.500 16.200Z"/><path class="f" d="M17.300 21.200H30.700C30.900 28 32 33.500 34.600 37.800H13.400C16 33.500 17.100 28 17.300 21.200Z"/>${BASE}`,
  q: `<circle class="f" cx="24" cy="6.200" r="2.800"/><circle class="f" cx="9.600" cy="13" r="2.300"/><circle class="f" cx="38.400" cy="13" r="2.300"/><circle class="f" cx="16.500" cy="8.600" r="2.100"/><circle class="f" cx="31.500" cy="8.600" r="2.100"/>
      <path class="f" d="M10.400 15.700L15.800 27.600H32.200L37.600 15.700L30.800 21.200L31 11.300L25.800 19.800L24 9.800L22.200 19.800L17 11.300L17.200 21.200Z"/><rect class="f" x="15.600" y="29" width="16.800" height="2.800" rx="1.400"/><path class="f" d="M18.800 33C18.500 35.200 16.600 36.700 13.600 37.800H34.400C31.400 36.700 29.500 35.200 29.200 33Z"/>${BASE}`,
  k: `<path class="f" d="M22.300 3.400H25.700V6.500H28.900V9.700H25.700V13.200H22.300V9.700H19.100V6.500H22.300Z"/><path class="f" d="M24 18.600C22 15.800 19.200 14.400 16.300 14.700C12.500 15.100 10.300 18 11 21.400C11.500 23.900 13.800 25.500 15.900 27.600H32.100C34.200 25.500 36.500 23.900 37 21.400C37.700 18 35.500 15.100 31.700 14.700C28.800 14.400 26 15.800 24 18.600Z"/>
      <rect class="f" x="15.600" y="29" width="16.800" height="2.800" rx="1.400"/><path class="f" d="M18.800 33C18.500 35.200 16.600 36.700 13.600 37.800H34.400C31.400 36.700 29.500 35.200 29.200 33Z"/>${BASE}`,
};

// signs
const SIGN = {
  strike:
    '<path class="l" d="M9 39L33 15"/><path class="f" d="M41 7L38.200 19.600L28.400 9.800Z"/><path class="b" d="M10 27C12 17 19 10 27 8"/>',
  special:
    '<path class="l" d="M24 6V15M24 33V42M6 24H15M33 24H42M11.500 11.500L17 17M31 31L36.500 36.500M36.500 11.500L31 17M17 31L11.500 36.500"/><path class="a" d="M24 17.500L30.500 24L24 30.500L17.500 24Z"/>',
  dash: '<path class="l" d="M7 17H20M4 24H17M7 31H20"/><path class="f" d="M24 12L43 24L24 36L29 24Z"/>',
  army: '<path class="l" d="M12 42V8"/><path class="f" d="M12 8H37L31 15.500L37 23H12Z"/><path class="b" d="M22 42V33M31 42V33M40 42V33"/>',
  brilliant:
    '<path class="a" d="M13 6H21L19.300 29H14.700Z"/><circle class="a" cx="17" cy="37.500" r="4"/><path class="a" d="M27 6H35L33.300 29H28.700Z"/><circle class="a" cx="31" cy="37.500" r="4"/>',
  listen:
    '<path class="l" d="M17 33C13 28 12 24 12 20A12 12 0 0 1 36 20C36 27 29 28 28 34A5.500 5.500 0 0 1 17.500 36"/><path class="b" d="M19 21A5 5 0 0 1 29 21C29 24 25 25 24 28"/>',
  move: '<path class="l" d="M24 41V12"/><path class="l" d="M13 22L24 10L35 22"/>',
  attack:
    '<path class="l" d="M10 10L33 33M38 10L15 33"/><path class="l" d="M28 38L38 28M10 28L20 38"/><path class="l" d="M35 35L41 41M13 35L7 41"/>',
  sound: '<path class="f" d="M6 18H14L25 8V40L14 30H6Z"/><path class="b" d="M31 17A10 10 0 0 1 31 31M36 11.500A18 18 0 0 1 36 36.500"/>',
  photo:
    '<path class="l" d="M6 9H42V39H6Z"/><path class="b" d="M11 34L20 21L27 30L31 25L37 34Z"/><path class="a" d="M33 15.500A2.600 2.600 0 1 1 32.900 15.500Z"/>',
  chain:
    '<path class="l" d="M27 13L31.500 8.500A8 8 0 0 1 42.500 19.800L35 27.200A8 8 0 0 1 24.500 28.100M21 35L16.500 39.500A8 8 0 0 1 5.500 28.200L13 20.800A8 8 0 0 1 23.500 19.900"/>',
  cover: '<path class="l" d="M24 5L40 11V23C40 33 33 39.500 24 43C15 39.500 8 33 8 23V11Z"/><path class="b" d="M16 24L22 30L33 18"/>',
  threat: '<path class="l" d="M24 6L43 39H5Z"/><path class="b" d="M24 18V28"/><circle class="a" cx="24" cy="33.500" r="1.900"/>',
  hand: '<rect class="f" x="13.200" y="9.500" width="4.900" height="21" rx="2.450"/><rect class="f" x="19.300" y="4.500" width="4.900" height="25" rx="2.450"/><rect class="f" x="25.400" y="6.500" width="4.900" height="24" rx="2.450"/><rect class="f" x="31.500" y="12.500" width="4.500" height="19" rx="2.250"/><path class="f" d="M13.200 25.500H36V31C36 38.800 31.800 44 25 44C19.600 44 16.400 41.600 13.700 37.400L6.300 26.900C4.600 24.300 7.700 21.700 9.900 23.800L13.200 27.200Z"/>',
  hold: '<path class="l" d="M12 6H36M12 42H36"/><path class="l" d="M15 6C15 17 21 20 21 24C21 28 15 31 15 42M33 6C33 17 27 20 27 24C27 28 33 31 33 42"/><path class="a" d="M18.500 40C19 35 22 32.500 24 31.500C26 32.500 29 35 29.500 40Z"/>',
  plan: '<path class="l" d="M13 43V17H37"/><path class="l" d="M28 7L38.500 17L28 27"/>',
  check: '<path class="l" d="M24 4V14M19 9H29"/><path class="l" d="M10 40L7 22L17 29L24 17L31 29L41 22L38 40Z"/>',
  crown: '<path class="l" d="M9 38L6 15L17 24L24 10L31 24L42 15L39 38Z"/><path class="b" d="M10 43H38"/>',
  heart:
    '<path class="f" d="M24 41C10 31 6 24 6 17.500C6 11.500 10.500 8 15 8C19 8 22 10 24 13.500C26 10 29 8 33 8C37.500 8 42 11.500 42 17.500C42 24 38 31 24 41Z"/>',
  clock: '<circle class="l" cx="24" cy="26" r="16"/><path class="l" d="M24 10V5M19 5H29"/><path class="b" d="M24 26V16M24 26L31 30"/>',
  run: '<path class="l" d="M8 41H40"/><path class="f" d="M15 6L39 20L15 34Z"/>',
  again: '<path class="l" d="M39 24A15 15 0 1 1 33.500 12.500"/><path class="f" d="M38.500 5V17.500H26Z"/>',
  blindfold:
    '<path class="f" d="M5 18C15 14 33 14 43 18V28C37 28.500 33 30.500 30 30.500C27 30.500 26 27 24 27C22 27 21 30.500 18 30.500C15 30.500 11 28.500 5 28Z"/><path class="l" d="M41 19L46 13M41 27L46 35M42 24L45 26"/>',
  knot: '<path class="f" d="M7 12.500C12 20 18 22.500 22 22.500V30C13.500 30 6.500 26 3.500 18.500Z"/><path class="f" d="M41 12.500C36 20 30 22.500 26 22.500V30C34.500 30 41.500 26 44.500 18.500Z"/><path class="a" d="M21 33L13 43.500L19.500 42.800L22.500 46.500L25 34Z"/><path class="a" d="M27.500 33L36 41.500L30 42.300L28.500 46.500L24 34.500Z"/><rect class="f" x="18.800" y="20" width="10.400" height="13" rx="3.600"/>',
  scarf:
    '<path class="f" d="M8.500 10.500C15 15.500 33 15.500 39.500 10.500C41.500 12.500 42 16.500 41 19.500C33.500 26 14.500 26 7 19.500C6 16.500 6.500 12.500 8.500 10.500Z"/><path class="a" d="M20.500 27C23.500 27.600 27 27.500 29.500 27L28 43.500L23.500 40.500L19 43.500Z"/><path class="a" d="M31.500 26.600C33.300 26.200 35.300 25.500 37 24.600L43 38.500L38 37.500L35.500 41.500Z"/>',
  practice: '<circle class="l" cx="24" cy="24" r="17"/><circle class="l" cx="24" cy="24" r="9"/><circle class="a" cx="24" cy="24" r="3"/>',
  demo: '<rect class="l" x="5" y="9" width="38" height="26" rx="2.500"/><path class="a" d="M20 16L31 22L20 28Z"/><path class="l" d="M16 42H32"/>',
  settings:
    '<path class="l" d="M6 13H25M35 13H42M6 24H11M21 24H42M6 35H29M39 35H42"/><circle class="b" cx="30" cy="13" r="4.500"/><circle class="b" cx="16" cy="24" r="4.500"/><circle class="b" cx="34" cy="35" r="4.500"/>',
  controls:
    '<path class="l" d="M14 14H34C40 14 43 21 44 29C44.500 34 41 37 37.500 35L31 30H17L10.500 35C7 37 3.500 34 4 29C5 21 8 14 14 14Z"/><path class="b" d="M15 19V25M12 22H18"/><circle class="a" cx="31" cy="20" r="1.700"/><circle class="a" cx="35" cy="24" r="1.700"/>',
  book: '<path class="l" d="M24 12C19 8 12 7 6 8V38C12 37 19 38 24 42C29 38 36 37 42 38V8C36 7 29 8 24 12Z"/><path class="b" d="M24 13V41"/>',
  exit: '<path class="l" d="M20 6H8V42H20"/><path class="l" d="M17 24H42"/><path class="l" d="M32 14L42 24L32 34"/>',
  back: '<path class="l" d="M42 24H7"/><path class="l" d="M17 13L6 24L17 35"/>',
  sheet: '<path class="l" d="M10 5H38V43H10Z"/><path class="b" d="M15 13H22M26 13H33M15 20H22M26 20H33M15 27H22M26 27H33M15 34H22"/>',
  plus: '<path class="l" d="M24 9V39M9 24H39"/>',
  tick: '<path class="l" d="M8 25L19 36L41 12"/>',
  pin: '<path class="l" d="M24 27V44"/><path class="f" d="M14.500 4H33.500L31 8.500V17.500L36 24.500H12L17 17.500V8.500Z"/>',
  lock: '<rect class="l" x="10" y="21" width="28" height="21" rx="2.500"/><path class="l" d="M16 21V14A8 8 0 0 1 32 14V21"/><circle class="a" cx="24" cy="31" r="2.600"/>',
  device:
    '<rect class="l" x="15" y="9" width="18" height="30" rx="3"/><circle class="a" cx="24" cy="31.500" r="2.300"/><path class="b" d="M20 16H28"/><path class="l" d="M9 16V32M39 16V32M4 20V28M44 20V28"/>',
  // tags of powers
  lines: '<path class="l" d="M9 39L39 9M27 9H39V21M9 27V39H21"/><path class="b" d="M12 12L18 18M30 30L36 36"/>',
  drop: '<path class="f" d="M24 5C31 15 36 22 36 30A12 12 0 0 1 12 30C12 22 17 15 24 5Z"/><path class="c" d="M18 31A6.500 6.500 0 0 0 24 37" fill="none" stroke="var(--cut)" stroke-width="3"/>',
  wall: '<path class="f" d="M7 41V13H15V19H20V13H28V19H33V13H41V41Z"/><path class="c" d="M8 27H40M8 34H40M17 27V34M31 27V34M24 20V27M24 34V41" fill="none" stroke="var(--cut)" stroke-width="2.4"/>',
  burst:
    '<path class="f" d="M24 3L28.500 15L39 8L34 19.500L46 24L34 28.500L39 40L28.500 33L24 45L19.500 33L9 40L14 28.500L2 24L14 19.500L9 8L19.500 15Z"/><circle class="a" cx="24" cy="24" r="4.500"/>',
  // the manners of Black (the wall is above)
  hunter:
    '<path class="l" d="M10 8C31 9 39 17 40 38"/><path class="b" d="M10 8L40 38"/><path class="l" d="M8 40L34 14"/><path class="f" d="M43 5L39.500 17.500L30.500 8.500Z"/>',
  grabber:
    '<path class="l" d="M18 15.500C10 21 6.500 28 6.500 33.500C6.500 40 11.500 43 24 43C36.500 43 41.500 40 41.500 33.500C41.500 28 38 21 30 15.500"/><path class="f" d="M15.500 6.500L20 13H28L32.500 6.500C29.500 8 27 5.500 24 5.500C21 5.500 18.500 8 15.500 6.500Z"/><path class="b" d="M16.500 15.500H31.500"/><circle class="a" cx="24" cy="25.800" r="3.500"/><path class="a" d="M22 29.500H26C26 32.200 27.400 34.300 29.500 36.500H18.500C20.600 34.300 22 32.200 22 29.500Z"/>',
  gambler:
    '<rect class="l" x="9" y="13" width="26" height="26" rx="4.500" transform="rotate(-14 22 26)"/><circle class="a" cx="22" cy="26" r="2.700"/><circle class="a" cx="13.800" cy="21.200" r="2.700"/><circle class="a" cx="26.900" cy="17.900" r="2.700"/><circle class="a" cx="17.100" cy="34.200" r="2.700"/><circle class="a" cx="30.200" cy="30.900" r="2.700"/><path class="b" d="M38 9L43 5M40 16H46M34 7L35 2"/>',
  clockwork:
    '<path class="l" d="M24 4V10M24 38V44M4 24H10M38 24H44M9.900 9.900L14.200 14.200M33.800 33.800L38.100 38.100M38.100 9.900L33.800 14.200M14.200 33.800L9.900 38.100"/><circle class="l" cx="24" cy="24" r="13.500"/><circle class="a" cx="24" cy="24" r="3"/><path class="b" d="M24 24V15.500M24 24L30 27.500"/>',
  fight: '<path class="l" d="M10 38L34 14"/><path class="f" d="M40 8L37 19L29 11Z"/><path class="b" d="M8 28L20 40"/>',
  board:
    '<rect class="l" x="7" y="7" width="34" height="34" rx="1.500"/><path class="f" d="M9 9H16.500V16.500H9ZM24 9H31.500V16.500H24ZM16.500 16.500H24V24H16.500ZM31.500 16.500H39V24H31.500ZM9 24H16.500V31.500H9ZM24 24H31.500V31.500H24ZM16.500 31.500H24V39H16.500ZM31.500 31.500H39V39H31.500Z"/>',
};

const POWER = {};
/** more icons (powers.js of the ui adds its own) */
export function addIcons(o) {
  Object.assign(POWER, o);
}

const cache = new Map();
export function icon(id, cls = '') {
  const k = id + '|' + cls;
  let s = cache.get(k);
  if (!s) {
    const body = POWER[id] || FIG[id] || SIGN[id] || SIGN.special;
    s = `<svg class="ic ${cls}" viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
    cache.set(k, s);
  }
  return s;
}
export const allIcons = () => ({ FIG, SIGN, POWER });

// the marks of the annotator, drawn: one shape for ! and one for ?
const BANG = (x) => `<path d="M${x - 5.5} 6H${x + 5.5}L${x + 3} 31.500H${x - 3}Z"/><circle cx="${x}" cy="39.200" r="4.500"/>`;
const HUH = (x) =>
  `<path d="M${x - 9.5} 15.500C${x - 9.5} 9 ${x - 5.5} 5.500 ${x} 5.500C${x + 6} 5.500 ${x + 9.8} 9 ${x + 9.8} 14C${x + 9.8} 18.500 ${x + 7} 20.500 ${x + 4.8} 22.600C${x + 3} 24.400 ${x + 2.9} 26 ${x + 2.9} 31.500H${x - 2.9}C${x - 2.9} 25 ${x - 2.6} 22.500 ${x - 0.4} 20C${x + 1.3} 18 ${x + 3.8} 17 ${x + 3.8} 14.200C${x + 3.8} 12 ${x + 2.3} 10.800 ${x} 10.800C${x - 2.5} 10.800 ${x - 3.9} 12.500 ${x - 3.9} 15.500Z"/><circle cx="${x}" cy="39.200" r="4.500"/>`;
const MARK_KIND = { '!!': 'brilliant', '!': 'good', '!?': 'good', '?!': 'poor', '?': 'poor', '??': 'poor' };
/** 'a>b' = the annotator has changed his mind: a is crossed out, b stands beside it */
export function markSVG(g) {
  const k = g.indexOf('>');
  if (k > 0) return `<s class="was">${markSVG(g.slice(0, k))}</s>${markSVG(g.slice(k + 1))}`;
  const w = g.length === 1 ? 24 : 46,
    at = g.length === 1 ? [12] : g[0] === g[1] && g[0] === '!' ? [14, 31] : [12, 34];
  const body = [...g].map((c, i) => (c === '!' ? BANG(at[i]) : HUH(at[i]))).join('');
  return `<svg class="mk mk-${MARK_KIND[g] || 'good'}" viewBox="0 0 ${w} 46" aria-label="${g}">${body}</svg>`;
}
