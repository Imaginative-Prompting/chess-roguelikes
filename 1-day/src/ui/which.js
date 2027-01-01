// Which one are you? (notes/WHICH.md) The scarf flies from neck to neck, and beside the board stands what waits for the one who has it:
// the question on top, the card on the right, the keys below, each where such a thing always stands.
import { h, setCls, setHTML, icon, hint, padCap, arrows } from './dom.js';

const WORTH = 'qrbnp',
  row = (L) =>
    [...L]
      .sort((a, b) => WORTH.indexOf(a.kind) - WORTH.indexOf(b.kind))
      .map((x) => icon(x.kind))
      .join('');

export function createWhich(ui) {
  const { G, root } = ui,
    L = h(
      'layer which',
      '<div class="turn w"><i class="d"></i><span class="wh">Which one are you?</span></div><div class="lead"></div><div class="card plate"></div><div class="acts plate"></div>',
      root,
    ),
    [, lead, card, acts] = L.children;
  const me = hint(G, 'confirm', 'That is me', 'act go'),
    other = h('act', '', null);
  acts.append(me, other);
  let at = null,
    order = [];
  const keys = () => setHTML(other, `${G.input.device === 'pad' ? padCap(G, 'L') : arrows()}<span>Another one</span>`);
  G.bus.on('which', ({ list }) => {
    order = list.map((w) => w.sq);
    at = null; // the quietest first
    keys();
    setCls(card, 'on', false);
    setCls(lead, 'on', false);
    setCls(L, 'on', true);
  });
  G.bus.on('which:point', (w) => {
    const quiet = w.sq === order[0],
      hot = w.sq === order.at(-1);
    at = w;
    setHTML(
      card,
      `<div class="hd"><span class="ours">${icon('p')}</span><span class="disp">The ${'abcdefgh'[w.sq & 7]}-pawn</span></div><div class="how">${quiet ? 'The quiet way: few fights, few cards.' : hot ? 'The thick of it: many fights, many cards.' : 'In between: some fights, some cards.'}</div>
      <div class="ln n">${icon('crown')}${w.steps === 1 ? 'One step' : `${w.steps} steps`}, and he is a queen</div>${w.foes.length ? `<div class="ln theirs">${icon('threat')}On his way<span class="pcs${w.foes.length > 6 ? ' many' : ''}">${row(w.foes)}</span></div>` : `<div class="ln n">${icon('tick')}Nobody on his way</div>`}${w.ours.length ? `<div class="ln ours">${icon('cover')}With him<span class="pcs${w.ours.length > 6 ? ' many' : ''}">${row(w.ours)}</span></div>` : `<div class="ln n">${icon('cover')}Nobody helps him</div>`}`,
    );
    setCls(card, 'on', true);
    setCls(lead, 'on', true);
    setCls(lead, 'bad', hot);
    place();
  });
  const off = () => {
    at = null;
    for (const e of [L, card, lead]) setCls(e, 'on', false);
  };
  G.bus.on('which:chosen', off);
  G.bus.on('state', ({ to }) => {
    if (to !== 'which') off();
  });
  G.bus.on('input:device', keys);
  const place = () => ui.hud.beside(card, lead, at.sq);
  return {
    frame() {
      if (at) place();
    },
  };
}
