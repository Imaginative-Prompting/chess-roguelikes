// The cards you choose from: pages of an old chess book. A power is a diagram with its sign, a shell is a picture of yourself in it.
//   paper = common, gold leaf = rare, black lacquer = legendary, a red seal = it was his
import { h, icon } from './dom.js';
import { NAME, PIECE, FORM, esc } from './text.js';
import { diagram } from './diagram.js';
import { numbers } from '../run/powers.js';

/** level: three levels, three kings */
export const portrait = (side, kind, level = 3) =>
  new URL(`../../assets/ui/portraits/${side}_${kind}${kind === 'k' && level < 3 ? level : ''}.webp`, import.meta.url).href;
const ready = new Set();
export function preload(...list) {
  for (const [s, k] of list) {
    const u = portrait(s, k);
    if (!ready.has(u)) {
      ready.add(u);
      new Image().src = u;
    }
  }
}
const WHERE = { board: 'On the board', both: 'Fight and board', fight: 'In the fight' };

/** the numbers of the copy you would take now (run/powers.js, the fight reads the same ones): '7 → 10 for a kill'. have: how many you carry */
const TO =
  '<svg class="to" viewBox="0 0 24 12"><path d="M1 6H20M14 1.5L20.5 6L14 10.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export function numLine(id, have = 0, run = null) {
  const L = numbers(id, have, run);
  return L
    ? `<span class="nu">${L.map((x) => (x.t !== undefined ? esc(x.t) : `${x.was ? `<i>${esc(x.was)}</i>${TO}` : ''}<b${x.was ? ' class="up"' : ''}>${esc(x.n)}</b>`)).join('')}</span>`
    : '';
}
/** what it does with a card you carry (run/pairs.js: only what is true and tested): a slip pinned across the lower edge. w: {id, name, text, no: they are in each other's way} */
const slip = (w) =>
  w
    ? `<div class="pair${w.no ? ' no' : ''}"><i>${icon(w.id)}</i><span>${w.no ? '' : `<b>With ${esc(w.name)}</b>`}${esc(w.text)}</span></div>`
    : '';
/** the face of a card. nums: the line with its numbers. pair: what it does with one you carry, have: how often you have it already, his: kind of the piece it was taken from, fresh: you have never held it. In your hand: n: taken how often, left: how often it still works on this level */
export function powerCard(p, { have = 0, pair = null, his = null, fresh = false, n = 0, left, style = '', nums = '' } = {}) {
  const e = h(
    `pc ${p.rarity}${pair ? ' paired' : ''}${pair && style.includes('sty now') ? ' full' : ''}${have || fresh ? ' noted' : ''}`,
    `<div class="face"><div class="dia">${diagram(p.id)}<div class="im">${icon(p.icon || p.id)}</div></div><div class="rar">${{ common: '', rare: 'rare', legend: 'legendary' }[p.rarity]}</div><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>${nums}<div class="tg">${have ? (nums.includes('class="up"') ? '' : `<span class="syn">${have > 1 ? 'Stronger with every copy' : 'Stronger with a second one'}</span>`) : n > 1 ? `<span class="syn">Taken ${n === 2 ? 'twice' : `${n} times`}: stronger</span>` : ''}${left !== undefined ? `<span class="${left > 0 ? 'syn' : ''}">${left > 0 ? `${left} left on this level` : 'Used up on this level'}</span>` : ''}${style}<span class="wh">${icon(p.use === 'board' ? 'board' : 'fight')}${WHERE[p.use] || WHERE.fight}</span></div>${slip(pair)}</div>${his ? `<div class="seal" aria-label="his">${icon(his)}</div>` : ''}${fresh ? '<div class="fresh">new to you</div>' : have ? `<div class="fresh had">${have > 1 ? `you have ${['', 'one', 'two', 'three'][have] || have}` : 'you have one'}</div>` : ''}`,
  );
  e.dataset.verb = p.verb || 'strike';
  return e;
}
/** become him: never = his king stands on the other colour; me = this is what you are now */
export function formCard(k, { never = false, me = false, n = 0, nNow = 0, form = 'p' } = {}) {
  // n: how many moves from here to their king like this; nNow: as what I am
  const F = FORM[k],
    way =
      !me && !never && n
        ? `${icon('k')}<span>${n} ${n === 1 ? 'move' : 'moves'} to their king${nNow ? `. As a ${NAME[form].toLowerCase()}: ${nNow}` : ''}</span>`
        : '';
  return h(
    'pc form',
    `<div class="face"><div class="art"><img src="${portrait('w', k)}" alt="" draggable="false"></div><h3>${me ? `You: ${NAME[k].toLowerCase()}` : `Become the ${NAME[k].toLowerCase()}`}</h3><div class="stat">${icon('board')}<span>${PIECE[k].move}</span>${icon('strike')}<span>${F.strike}</span>${icon('special')}<span>${F.special}</span>${way}</div><div class="tg">${icon(never ? 'k' : 'heart')}<span>${never ? '<b>Their king stands on the other colour: like this you never reach him.</b>' : me && k === 'p' ? 'Lose as a pawn, and the run is over. Reach the last row, and you are the queen.' : me ? 'When it breaks, you are a pawn again.' : 'A life of its own. When it breaks, you are a pawn again.'}</span></div></div>`,
  );
}
/** a card leans towards the pointer */
export function lean(card) {
  const f = card.firstElementChild;
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    f.style.setProperty('--ry', (x * 13).toFixed(1) + 'deg');
    f.style.setProperty('--rx', (-y * 9).toFixed(1) + 'deg');
    f.style.setProperty('--lx', ((x + 0.5) * 100).toFixed(0) + '%');
    f.style.setProperty('--ly', ((y + 0.5) * 100).toFixed(0) + '%');
  });
  card.addEventListener('pointerleave', () => {
    for (const v of ['--ry', '--rx', '--lx', '--ly']) f.style.removeProperty(v);
  });
  return card;
}
