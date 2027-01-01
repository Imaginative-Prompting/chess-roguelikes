// One sign for every power (ids as in src/run/powers.js). Same grid and classes as icons.js: f solid, l line, a / b the same in gold.
import { addIcons } from './icons.js';
addIcons({
  // strikes
  dragon:
    '<path class="l" d="M7 34C12 36 15 32 15 27C15 18 21 11 31 11L41 8L38 15L42 19L33 21C35 27 31 33 25 34"/><circle class="a" cx="31" cy="15.500" r="1.900"/><path class="a" d="M25 44C20 44 17 41 17 37.500C17 34 21 33 21 29C25 31 26 33 26 35C27 34 27.500 33 27.500 32C31 35 32 37 32 39C32 42 29 44 25 44Z"/>',
  fianchetto:
    '<path class="b" d="M6 42L42 6"/><path class="b" d="M6 6L42 42"/><path class="f" d="M42 6L39 17L31 9ZM6 6L17 9L9 17Z"/><path class="f" d="M24 17L31 24L24 31L17 24Z"/>',
  greek:
    '<path class="l" d="M8 40H40V20H8Z"/><path class="l" d="M5 20H43V13H5Z"/><path class="b" d="M24 13V40M24 13C20 4 12 5 14 10C15 12 19 13 24 13ZM24 13C28 4 36 5 34 10C33 12 29 13 24 13Z"/>',
  windmill:
    '<path class="l" d="M24 24V44"/><path class="f" d="M24 22L20 5H28ZM26 24L43 20V28ZM24 26L28 43H20ZM22 24L5 28V20Z"/><circle class="a" cx="24" cy="24" r="4"/>',
  xray: '<circle class="l" cx="16" cy="24" r="8"/><circle class="l" cx="36" cy="24" r="6"/><path class="b" d="M3 24H45"/><path class="a" d="M46 24L38.500 28V20Z"/>',
  gun: '<path class="l" d="M12 5V43M24 5V43M36 5V43" stroke-opacity=".35"/><path class="f" d="M24 4L30 14H18Z"/><path class="a" d="M24 17L30 27H18Z"/><path class="a" d="M24 30L30 40H18Z"/>',
  // moving
  enpassant:
    '<circle class="f" cx="33" cy="17" r="5"/><path class="f" d="M27 36C31 32 31 28 31 24H35C35 28 35 32 39 36Z"/><path class="b" d="M6 40C6 24 14 12 26 8"/><path class="a" d="M30 6L20 5.500L24.500 14Z"/>',
  smoke:
    '<path class="l" d="M9 38H35A7 7 0 0 0 36 24A9 9 0 0 0 20 19A8 8 0 0 0 10 25A6.500 6.500 0 0 0 9 38Z"/><path class="b" d="M26 13C26 9 30 9 30 5M35 14C35 11 38 11 38 8"/>',
  luft: '<path class="l" d="M8 42V18C8 9 15 6 24 6C33 6 40 9 40 18V42Z"/><path class="b" d="M24 38V18M16 26L24 17L32 26"/>',
  poisoned:
    '<circle class="l" cx="24" cy="12" r="6.500"/><path class="l" d="M20 20C20 28 17 33 12 37H36C31 33 28 28 28 20"/><path class="l" d="M10 43H38"/><path class="a" d="M24 23C27 27 28 29 28 31A4 4 0 0 1 20 31C20 29 21 27 24 23Z"/>',
  decoy:
    '<path class="f" d="M30 13A5.500 5.500 0 1 1 41 13A5.500 5.500 0 1 1 30 13ZM33 21H38C38 28 40 33 44 38H27C31 33 33 28 33 21Z"/><path class="b" d="M7 13A5.500 5.500 0 1 1 18 13A5.500 5.500 0 1 1 7 13ZM10 21C10 28 8 33 4 38H21C17 33 15 28 15 21" stroke-dasharray="3 5"/>',
  zwischenzug:
    '<path class="l" d="M10 24H4M44 24H38"/><path class="l" d="M12 8H36M12 40H36M15 8C15 18 22 19 22 24C22 29 15 30 15 40M33 8C33 18 26 19 26 24C26 29 33 30 33 40"/><circle class="a" cx="24" cy="24" r="4"/>',
  device:
    '<rect class="l" x="15" y="9" width="18" height="30" rx="3"/><circle class="a" cx="24" cy="31.500" r="2.500"/><path class="b" d="M20 16H28"/><path class="l" d="M9 16V32M39 16V32M4 20V28M44 20V28"/>',
  step: '<circle class="l" cx="24" cy="13" r="6"/><path class="l" d="M20.500 21C20.500 28 18 33 14 37H34C30 33 27.500 28 27.500 21"/><path class="b" d="M5 26H12M36 26H43"/><path class="a" d="M2 26L8.500 21.500V30.500ZM46 26L39.500 30.500V21.500Z"/><path class="l" d="M12 43H36"/>',
  // holding on
  stonewall:
    '<path class="l" d="M6 12H42V38H6Z"/><path class="l" d="M6 21H42M6 29.500H42M18 12V21M31 12V21M12 21V29.500M25 21V29.500M37 21V29.500M18 29.500V38M31 29.500V38"/><path class="a" d="M25 21H37V29.500H25Z"/>',
  berlin: '<path class="l" d="M6 42V18H12V12H18V18H21V12H27V18H30V12H36V18H42V42Z"/><path class="b" d="M19 42V33A5 5 0 0 1 29 33V42"/>',
  hedgehog:
    '<path class="l" d="M5 37C5 24 14 16 26 16C36 16 43 23 43 31C43 35 41 37 38 37Z"/><path class="b" d="M12 21L8 14M18 17L16 9M26 15V7M33 17L36 9M39 22L44 16"/><circle class="a" cx="37" cy="29" r="2"/>',
  immortal:
    '<path class="l" d="M24 24C19 15 14 13 10 16C5 19 5 29 10 32C14 35 19 33 24 24C29 15 34 13 38 16C43 19 43 29 38 32C34 35 29 33 24 24Z"/><path class="b" d="M24 4V9M24 39V44"/>',
  liver:
    '<path class="f" d="M5 23C5 14 13 10 23 11C33 12 43 12 43 18C43 25 34 25 28 29C23 32 19 38 13 36C7 34 5 29 5 23Z"/><path d="M24 12C24 19 22 24 17 28" fill="none" stroke="#14110e" stroke-width="2"/><path class="b" d="M34 34V43M30 38.500H38"/>',
  yogurt:
    '<path class="l" d="M12 16H36L33.500 41H14.500Z"/><path class="l" d="M9 16H39"/><circle class="a" cx="20" cy="25" r="2.700"/><circle class="a" cx="28" cy="26" r="2.700"/><circle class="a" cx="23" cy="33.500" r="2.700"/><path class="l" d="M29 15L37 5"/>',
  vegetables:
    '<path class="l" d="M24 43C18 34 16 27 18 21C20 17 28 17 30 21C32 27 30 34 24 43Z"/><path class="b" d="M24 17C24 11 20 7 15 7C15 12 18 16 24 17ZM24 17C24 11 28 7 33 7C33 12 30 16 24 17Z"/>',
  // giving something up
  gambit:
    '<circle class="b" cx="14" cy="16" r="5" stroke-dasharray="3 4"/><path class="b" d="M11 24C11 30 9 34 5 38H23C19 34 17 30 17 24" stroke-dasharray="3 4"/><path class="f" d="M34 6L45 21H38V38H30V21H23Z"/>',
  hanging:
    '<circle class="l" cx="24" cy="25" r="18"/><path class="l" d="M24 25L16 14"/><path class="l" d="M24 25V11"/><path class="a" d="M24 9H37L33 13.500L37 18H24Z"/>',
  desperado:
    '<path class="l" d="M4 26C10 22 14 23 16 22C16 14 19 9 24 9C29 9 32 14 32 22C34 23 38 22 44 26C38 32 10 32 4 26Z"/><path class="b" d="M12 37L36 43M36 37L12 43"/>',
  // the army
  battery:
    '<path class="l" d="M8 6H40M8 42H40" stroke-opacity=".5"/><path class="f" d="M24 5L31 15H17Z"/><path class="l" d="M24 15V43"/><path class="a" d="M17 22H31V27H17ZM17 32H31V37H17Z"/>',
  discovered:
    '<path class="b" d="M4 24H44" stroke-dasharray="4 5"/><path class="a" d="M46 24L37 29V19Z"/><path class="l" d="M22 36V8M14 15L22 6L30 15"/>',
  helpmate:
    '<circle class="f" cx="24" cy="28" r="5.500"/><path class="f" d="M15 45C20 40 21 37 21 33H27C27 37 28 40 33 45Z"/><path class="b" d="M24 3V13M6 9L13.500 17M42 9L34.500 17"/><path class="a" d="M24 20L19.500 12H28.500ZM18 22L10.500 18.500L17 12.500ZM30 22L37.500 18.500L31 12.500Z"/>',
  overprotect:
    '<circle class="f" cx="24" cy="24" r="5"/><path class="b" d="M24 4V13M24 35V44M4 24H13M35 24H44M10 10L16 16M38 38L32 32M38 10L32 16M10 38L16 32"/>',
  phalanx:
    '<circle class="f" cx="14" cy="14" r="5.500"/><circle class="f" cx="34" cy="14" r="5.500"/><path class="f" d="M11 21H17C17 28 19 33 23 38H5C9 33 11 28 11 21ZM31 21H37C37 28 39 33 43 38H25C29 33 31 28 31 21Z"/><path class="b" d="M20 14H28"/>',
  // time
  increment:
    '<circle class="l" cx="21" cy="27" r="15"/><path class="l" d="M21 27V17M21 27L28 31M17 6H25"/><path class="b" d="M39 5V17M33 11H45"/>',
  sealed: '<path class="l" d="M5 11H43V38H5Z"/><path class="l" d="M5 12L24 27L43 12"/><circle class="a" cx="24" cy="29" r="6"/>',
  tempo:
    '<path class="l" d="M15 42L20 7H28L33 42Z"/><path class="b" d="M24 34L36 11"/><path class="a" d="M31.500 14L36 19L39 12Z"/><path class="l" d="M17 31H31"/>',
  // a second row: the rest of the fight
  threefold:
    '<path class="l" d="M39 20A16 16 0 0 0 11 15M9 28A16 16 0 0 0 37 33"/><path class="f" d="M7 9V20H18ZM41 39V28H30Z"/><path class="a" d="M14 24L18 20L22 24L18 28ZM24 24L28 20L32 24L28 28Z" transform="translate(1 0)"/>',
  smothered:
    '<path class="l" d="M7 7H17V17H7ZM31 7H41V17H31ZM7 31H17V41H7ZM19 31H29V41H19ZM31 31H41V41H31ZM7 19H17V29H7ZM31 19H41V29H31Z"/><path class="a" d="M17.500 29L16.500 18L21 22L24 15L27 22L31.500 18L30.500 29Z"/>',
  turk: '<path class="l" d="M6 21H42V43H6Z"/><path class="b" d="M9 21V15H39V21M16 15V21M24 15V21M32 15V21"/><circle class="l" cx="17" cy="32" r="5"/><path class="l" d="M17 24.500V27M17 37V39.500M9.500 32H12M22 32H24.500"/><circle class="a" cx="33" cy="32" r="3.400"/><path class="b" d="M26 32C29 27.500 37 27.500 40 32C37 36.500 29 36.500 26 32Z"/><path class="l" d="M24 4V10M19 8L24 3.500L29 8"/>',
  pin: '<path class="f" d="M27 5L43 21L38.500 22.500L31 30L30 38L10 18L18 17L25.500 9.500Z"/><path class="b" d="M19 29L6 42"/>',
  swindle:
    '<path class="f" fill-rule="evenodd" d="M4 16C12 13 18 14 24 18C30 14 36 13 44 16C45 27 40 34 33 34C28 34 26 30 24 28C22 30 20 34 15 34C8 34 3 27 4 16ZM11 22.500C13 28 19 28 21 24.500C18 21 14 20.500 11 22.500ZM37 22.500C34 20.500 30 21 27 24.500C29 28 35 28 37 22.500Z"/><path class="b" d="M9 41H39"/>',
  bongcloud:
    '<path class="l" d="M9 41H36A8 8 0 0 0 38 25A10 10 0 0 0 20 20A8.500 8.500 0 0 0 9.500 27A7 7 0 0 0 9 41Z"/><path class="a" d="M22 14L20 4L24.500 7.500L28 2L31.500 7.500L36 4L34 14Z"/>',
  exchange:
    '<path class="l" d="M6 17H34"/><path class="f" d="M43 17L32 24V10Z"/><path class="b" d="M42 32H14"/><path class="a" d="M5 32L16 39V25Z"/>',
  zugzwang:
    '<circle class="f" cx="24" cy="14" r="5.500"/><path class="f" d="M20.500 20.500H27.500C27.500 27 29.500 32 33 36H15C18.500 32 20.500 27 20.500 20.500Z"/><path class="b" d="M14 24H9M34 24H39"/><path class="l" d="M4 14V34M44 14V34M10 42H38"/>',
  deeper:
    '<path class="l" d="M12 12H36V36H12Z"/><path class="l" d="M18 12V5M24 12V5M30 12V5M18 43V36M24 43V36M30 43V36M12 18H5M12 24H5M12 30H5M43 18H36M43 24H36M43 30H36"/><path class="b" d="M16 24C19 19.500 29 19.500 32 24C29 28.500 19 28.500 16 24Z"/><circle class="a" cx="24" cy="24" r="2.300"/>',
  scholar:
    '<path class="f" d="M24 9L46 18.500L24 28L2 18.500Z"/><path class="l" d="M12 25V34C17 39.500 31 39.500 36 34V25"/><path class="b" d="M42 20.500V33"/><circle class="a" cx="42" cy="36.500" r="3"/>',
  excelsior:
    '<path class="l" d="M3 42L19 21L26.500 31L32 24.500L45 42Z"/><path class="l" d="M19 21V4"/><path class="a" d="M19 4.500H38L33 10L38 15.500H19Z"/>',
  triangulation:
    '<path class="l" d="M24 9L42 39H6Z"/><circle class="a" cx="24" cy="8.500" r="4.600"/><circle class="a" cx="42" cy="39" r="4.600"/><circle class="a" cx="6" cy="39" r="4.600"/><path class="l" d="M24 21V33M19.500 25.500H28.500"/>',
  perpetual:
    '<path class="l" d="M8 20C12 8 33 7 39 17"/><path class="f" d="M43.500 24L33.500 19.500L43 12.500Z"/><path class="l" d="M40 28C36 40 15 41 9 31"/><path class="f" d="M4.500 24L14.500 28.500L5 35.500Z"/><path class="b" d="M24 18V30M18 24H30"/>',
  boden:
    '<path class="l" d="M7 41L37 11M41 41L11 11"/><path class="a" d="M43 5L40.500 16.500L31.500 7.500ZM5 5L7.500 16.500L16.500 7.500Z"/><circle class="f" cx="7" cy="41" r="4"/><circle class="f" cx="41" cy="41" r="4"/>',
  doublesac:
    '<path class="f" d="M18.9 2.8L20.2 10.8L28.1 9.0L23.4 15.6L30.2 19.9L22.2 21.2L24.0 29.1L17.4 24.4L13.1 31.2L11.8 23.2L3.9 25.0L8.6 18.4L1.8 14.1L9.8 12.8L8.0 4.9L14.6 9.6Z"/><path class="b" d="M33.4 18.1L35.5 25.4L42.8 23.1L39.2 29.8L45.9 33.4L38.6 35.5L40.9 42.8L34.2 39.2L30.6 45.9L28.5 38.6L21.2 40.9L24.8 34.2L18.1 30.6L25.4 28.5L23.1 21.2L29.8 24.8Z"/>',
  compensation:
    '<path class="l" d="M24 8V41M15 42H33M8 18L40 11"/><path class="l" d="M8 18L3 31M8 18L13 31M40 11L35 22M40 11L45 22" stroke-width="2"/><path class="a" d="M1.500 31H14.500C14.500 40 1.500 40 1.500 31Z"/><path class="f" d="M33.500 22H46.500C46.500 29 33.500 29 33.500 22Z"/><circle class="a" cx="24" cy="7" r="3.200"/>',
  doublecheck: '<path class="l" stroke-width="4.600" d="M15 9V31M4 20H26"/><path class="b" stroke-width="4.600" d="M34 17V39M23 28H45"/>',
  pawnstorm:
    '<path class="b" d="M4 13L10 7L16 13M18 9L24 3L30 9M32 13L38 7L44 13"/><circle class="f" cx="10" cy="22" r="4.400"/><circle class="f" cx="38" cy="22" r="4.400"/><circle class="f" cx="24" cy="18.500" r="4.800"/><path class="f" d="M7.500 27.500H12.500C12.500 34 14 38 17 42H3C6 38 7.500 34 7.500 27.500ZM35.500 27.500H40.500C40.500 34 42 38 45 42H31C34 38 35.500 34 35.500 27.500ZM21.300 24.500H26.700C26.700 32 28 37 30 42H18C20 37 21.300 32 21.300 24.500Z"/>',
  accelerated:
    '<path class="a" d="M31 43C22 43 17 37 17 30C17 23 24 20 24 11C31 14 34 19 34 24C36 23 37 21 37 19C42 24 43 28 43 31C43 38 38 43 31 43Z"/><path class="l" d="M4 16H14M4 25H11M4 34H12"/>',
  opposite:
    '<path class="f" d="M15 6C20 11 22 15 22 20C22 25 19 27 15 27C11 27 8 25 8 20C8 15 10 11 15 6ZM11 30H19C19 34 21 36 24 38H6C9 36 11 34 11 30Z"/><path class="b" d="M34 8C38 12 40 16 40 20C40 24 37.500 26 34 26C30.500 26 28 24 28 20C28 16 30 12 34 8ZM31 31C31 34 29.500 36 28 37.500H41C39 36 37 34 37 31"/><path class="l" d="M6 43H42"/>',
  ladder:
    '<path class="f" d="M5 9H10V13H13V9H18V13H21V9H26V18L23 21V34H8V21L5 18Z"/><path class="b" d="M30 15H39M30 24H39M30 33H39"/><path class="a" d="M46 15L38 20V10ZM46 24L38 29V19ZM46 33L38 38V28Z"/><path class="l" d="M4 42H44"/>',
  evergreen: '<path class="f" d="M24 4L34 17H29L38 29H31L41 39H7L17 29H10L19 17H14Z"/><path class="b" d="M24 39V45"/>',
  // the board
  race: '<circle class="f" cx="24" cy="25" r="5"/><path class="f" d="M21 31H27C27 36 28.500 39 32 43H16C19.500 39 21 36 21 31Z"/><path class="b" d="M15 17L24 9L33 17M15 10L24 2.500L33 10"/>',
  nightrider:
    '<path class="b" d="M9 43V19H23"/><path class="b" d="M23 19V7H36" stroke-dasharray="1 5.500"/><path class="a" d="M45 7L34 13V1Z"/><circle class="f" cx="9" cy="43" r="3.500"/><circle class="f" cx="23" cy="19" r="4.500"/><path class="f" d="M30 41C30 34 34 31 34 27C38 28 42 32 42 37V41Z"/>',
  illegal:
    '<path class="l" d="M4 20C12 31 36 31 44 20"/><path class="l" d="M10 27L6 33M18 30L16 37M30 30L32 37M38 27L42 33"/><path class="b" d="M14 11L24 5L34 11"/>',
  jadoube:
    '<circle class="f" cx="29" cy="19" r="5"/><path class="f" d="M26 25H32C32 31 34 35 38 39H20C24 35 26 31 26 25Z"/><path class="b" d="M9 35C3 24 8 11 20 8"/><path class="a" d="M25 7L15 2.500V13Z"/>',
  touchmove:
    '<path class="l" d="M17 27V9A4 4 0 0 1 25 9V22L37 24.500A4 4 0 0 1 40 29L38 38C37 41 35 43 32 43H23C21 43 19 42 18 40.500L10 30A3.600 3.600 0 0 1 16 26Z"/><path class="b" d="M8 12L11 13M10 4L13 7M33 5L30 8M35 12H31"/>',
  draw: '<text class="f" x="24" y="37" text-anchor="middle" font-family="Marcellus,Georgia,serif" font-size="42">½</text>',
  adjourn:
    '<circle class="l" cx="24" cy="26" r="17"/><path class="l" d="M24 9V4M19 4H29"/><path class="b" d="M20 20V32M28 20V32" stroke-width="4"/>',
  prep: '<path class="l" d="M5 23L24 7L43 23M10 20V42H38V20"/><path class="b" d="M17 28L24 34L31 24"/>',
  fortress:
    '<path class="l" d="M24 4L31 13L42 13L38 24L42 35L31 35L24 44L17 35L6 35L10 24L6 13L17 13Z"/><path class="a" d="M24 17L31 24L24 31L17 24Z"/>',
  intermezzo:
    '<path class="l" d="M16 36V10L38 5V31"/><circle class="f" cx="11.500" cy="36.500" r="5.500"/><circle class="f" cx="33.500" cy="31.500" r="5.500"/><path class="b" d="M16 18L38 13"/>',
  simul:
    '<circle class="f" cx="24" cy="37" r="5"/><path class="b" d="M4 25H12V33H4ZM8.500 10.500H16.500V18.500H8.500ZM20 4H28V12H20ZM31.500 10.500H39.500V18.500H31.500ZM36 25H44V33H36Z"/>',
  underpromotion:
    '<path class="l" d="M10 6L13 21H35L38 6L30 13L24 4L18 13Z" stroke-opacity=".5"/><path class="b" d="M24 25V41M16 34L24 42L32 34"/><path class="l" d="M7 7L41 21"/>',
  odds: '<g transform="translate(-3 3) scale(.86)"><path class="f" d="M35.900 37.800C38.300 26.800 37 14.200 26 9L23.400 4.200L20.400 9.200C17.200 10.700 15.400 13.200 14 16.400L9.300 23.200C8.500 24.500 8.700 25.900 9.700 26.900L11.500 28.600C12.500 29.400 13.900 29.300 14.900 28.500L17 26.700C19 26.900 21 26.300 22.600 24.900C22.900 29 14.500 31 13.900 37.800ZM10.500 40H37.500V45H10.500Z"/></g><path class="b" d="M39 5V17M33 11H45"/>',
  bishops:
    '<path class="f" d="M15 8C19 12 21 15 21 19C21 23 18 25 15 25C12 25 9 23 9 19C9 15 11 12 15 8ZM33 8C37 12 39 15 39 19C39 23 36 25 33 25C30 25 27 23 27 19C27 15 29 12 33 8Z"/><path class="l" d="M8 38H22M26 38H40M12 31H18M30 31H36"/>',
  castling:
    '<path class="l" d="M6 40V22H10V17H14V22H17V17H21V22H25V40Z"/><path class="b" d="M29 14C36 8 43 13 43 21M43 23V24"/><path class="a" d="M43 31L37.500 22H48Z"/>',
  promotion: '<path class="l" d="M10 20L14 38H34L38 20L30 27L24 14L18 27Z"/><path class="b" d="M24 4V9M20 6.500H28"/>',
  prophylaxis: '<path class="l" d="M24 5L40 11V23C40 33 33 39.500 24 43C15 39.500 8 33 8 23V11Z"/><path class="b" d="M17 24H31M24 17V31"/>',
  passed:
    '<circle class="f" cx="24" cy="26" r="5.500"/><path class="f" d="M20.500 32H27.500C27.500 36 29 39 32 43H16C19 39 20.500 36 20.500 32Z"/><path class="b" d="M24 17V5M17 11L24 4L31 11"/><path class="l" d="M7 43V9M41 43V9" stroke-opacity=".45"/>',
});
