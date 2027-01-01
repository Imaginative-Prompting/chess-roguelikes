// STYLE as you see it (rules and numbers: src/run/style.js): what a card brings you closer to, what they call you now, and the stamp when you have got there.
import { h, icon } from './dom.js';
import { esc } from './text.js';
import { families, countOf, stepOf, STYLES, STEPS } from '../run/style.js';

/** a family has the sign you know already from everything else */
export const SIGN = {
  strike: 'strike',
  special: 'special',
  dash: 'dash',
  guard: 'wall',
  life: 'heart',
  army: 'army',
  time: 'clock',
  board: 'board',
};
export const hue = (verb) => '#' + STYLES[verb].col.toString(16).padStart(6, '0');
const chip = (verb) => `<span class="sg">${icon(SIGN[verb])}</span>`,
  pips = (n, of) =>
    `<span class="pp">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}${i === n - 1 ? ' new' : ''}"></i>`).join('')}</span>`;

/** on a card you could take (add = 1): 'Swindler ●●○', and the rule itself if this one completes it. On a card you hold (add = 0): how far you are */
export function styleLine(p, powers, add = 1) {
  const S = STYLES[p.verb];
  if (!S) return '';
  const n = (countOf(powers)[p.verb] || 0) + add,
    was = stepOf(n - add),
    now = stepOf(n),
    of = STEPS[add ? was : Math.min(was, 1)],
    done = add && now > was;
  return `<span class="sty${done ? ' now' : ''}" style="--sc:${hue(p.verb)}">${chip(p.verb)}<b>${S.name}</b>${of ? pips(Math.min(n, of), of) : ''}${done ? `<q>${esc(S.rule[now - 1])}</q>` : ''}</span>`;
}
/** beside your life: the name of the biggest one, the others only as a sign */
export const styleName = (fams) =>
  fams
    .filter((f) => f.step)
    .map(
      (f, i) =>
        `<span class="sty${f.step > 1 ? ' two' : ''}" data-verb="${f.verb}" style="--sc:${hue(f.verb)}">${chip(f.verb)}${i ? '' : `<b>${f.name}</b>`}</span>`,
    )
    .join('');
/** and what it means */
export function styleTip(fams) {
  const L = fams.filter((f) => f.step);
  if (!L.length) return null;
  const more = (f) =>
    f.next
      ? `<div class="kt fam" style="--sc:${hue(f.verb)}">${chip(f.verb)}<span><b>${f.next === 1 ? 'One more card' : `${['', 'One', 'Two'][f.next] || f.next} more cards`} of this kind</b>${esc(f.then)}</span></div>`
      : '';
  return {
    icon: SIGN[L[0].verb],
    cls: 'ours',
    title: L.map((f) => f.name).join(', '),
    text: L.map((f) => (L.length > 1 ? `<b>${f.name}.</b> ` : '') + esc(f.text) + more(f)).join('<br>'),
  };
}
/** the stamp on your card: from now on they call you that */
export function stamp(root, f) {
  root.querySelector('.stamp')?.remove();
  const of = STEPS[f.step - 1],
    e = h(
      'stamp',
      `<div class="slip"><div class="hd"><span>Style of play</span>${pips(of, of)}</div><div class="ink">${icon(SIGN[f.verb])}<b>${f.name}</b></div><p>${esc(f.text)}</p></div>`,
      root,
    );
  e.style.setProperty('--sc', hue(f.verb));
  setTimeout(() => e.remove(), 4600);
  return e;
}
export { families };
