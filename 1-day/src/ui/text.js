// Words of the interface: what the pieces are, first-time hints, small helpers.
export const NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
export const PIECE = {
  p: {
    move: 'One step forward. Takes diagonally, and here also straight ahead.',
    foe: 'Shield up, waits for you to come. Strikes diagonally.',
    me: 'Spear and shield. Quick and honest.',
  },
  n: {
    move: 'Leaps in an L, over everything in between.',
    foe: 'Leaps out of sight and slams down on you.',
    me: 'Leap up, slam down. Wide blows of the hammer.',
  },
  b: {
    move: 'Any distance, only diagonally.',
    foe: 'Runs until there is distance, then shoots along the diagonals.',
    me: 'A long rifle. The further away, the harder it hits.',
  },
  r: {
    move: 'Any distance, straight ahead or sideways.',
    foe: 'Slow and heavy. Charges in a straight line until something stops it.',
    me: 'Slow, heavy, hard to stop. Goes through walls.',
  },
  q: { move: 'Any distance, in all eight directions.', foe: 'Two blades, all eight lines. Never stands still.', me: 'Everything, faster.' },
  k: { move: 'One step at a time. He does not run from you.', foe: 'Every step is an earthquake.', me: '' },
};
// what your buttons do in each form
export const FORM = {
  p: { hp: 100, strike: 'Cut, cut, thrust', special: 'Hold: a leap with the spear' },
  n: { hp: 130, strike: 'Hammer, wide and heavy', special: 'Leap up, slam down' },
  b: { hp: 105, strike: 'Shots that bounce off walls', special: 'Hold: one shot through everything' },
  r: { hp: 190, strike: 'Fists that throw them back', special: 'Charge behind the shield' },
  q: { hp: 175, strike: 'Two sabres', special: 'Cut along a line, three times' },
};
export const LEVEL = [null, { num: 'I', name: 'Endgame' }, { num: 'II', name: 'Middlegame' }, { num: 'III', name: 'Opening' }];
// three levels, three kings
export const KING = [null, 'The old king', 'The castled king', 'The king'],
  KINGSAY = [
    null,
    'He has outlived everybody. Every step is an earthquake.',
    'He castled long ago and never came out again. Every step is an earthquake.',
    'All of this is his. Every step is an earthquake.',
  ];
// what a card is about: the tags of the powers, sign and word
export const TAG = {
  army: ['army', 'Army'],
  strike: ['strike', 'Strikes'],
  dash: ['dash', 'Dash'],
  clock: ['clock', 'Time'],
  line: ['lines', 'Lines'],
  special: ['special', 'Special'],
  poison: ['drop', 'Poison'],
  guard: ['wall', 'Guard'],
  blast: ['burst', 'Blasts'],
  heal: ['heart', 'Healing'],
};
export const TIPS = {
  way: {
    icon: 'k',
    on: 'board',
    also: 'move',
    text: 'That is your way to their king, if nobody moves. Choose a square: where an enemy stands, you will fight.',
  },
  here: {
    icon: 'threat',
    on: 'board',
    text: 'Red corners around you: they can come for you here. Move on, or let them: whoever comes, strikes first.',
  },
  move: { icon: 'move', on: 'board', text: 'Choose a square. Where an enemy stands, you will fight.' },
  threat: { icon: 'threat', on: 'board', text: 'Red teeth: who can come for you there. Gold shields: who will help you.' },
  hold: { icon: 'hold', on: 'board', text: 'You can also stay where you are and let your army move.' },
  ear: { icon: 'listen', on: 'board', text: 'Point at a square and listen: whoever you hear can strike there.' },
  knock: { icon: 'listen', on: 'board', text: 'Knock on the wood, and you hear where everybody stands. Three times per level.' },
  gift: { icon: 'fight', on: 'board', text: 'A red seal: he carries a power. Beat him, and it can be yours.' },
  leaves: { icon: 'fight', on: 'board', text: 'Each of them leaves something different behind. Point at them, and choose.' },
  queen3: { icon: 'q', on: 'board', text: 'Three more steps, and you are a queen.' },
  queen2: { icon: 'q', on: 'board', text: 'Two more steps, and you are a queen.' },
  queen1: { icon: 'q', on: 'board', text: 'One more step, and you are a queen.' },
  call: {
    icon: 'hand',
    on: 'board',
    text: 'You remember where one of yours stands? Click on his square: he answers, and goes where you send him.',
    pad: 'You remember where one of yours stands? {confirm} on his square: he answers, and goes where you send him.',
  },
  hand: { icon: 'hand', on: 'board', text: 'One of yours raises his hand: he could help you. Point at him.' },
  chain: { icon: 'chain', on: 'fight', text: 'They are chained: hit the one in front, and the one behind hits back.' },
  style: {
    icon: 'strike',
    on: 'reward',
    text: 'The coloured signs: three cards of one kind make a style, and a style is a rule of your own.',
  },
  become: { icon: 'crown', on: 'reward', text: 'Become what you beat: you move and fight like it, until it breaks.' },
  rank: { icon: 'crown', on: 'fight', text: 'The last row is lit. Stand on it.' },
  king: { icon: 'check', on: 'board', text: 'Give check. If nobody can help him, the king has to fight you himself.' },
  plan: {
    icon: 'plan',
    on: 'board',
    text: 'Pull with the right button from one of yours: that is a plan. When it is your army’s turn, he follows it.',
    pad: 'Take one of yours by the hand, then {special}: that is a plan. When it is your army’s turn, he follows it.',
  },
  favour: { icon: 'knot', on: 'board', cls: 'scarf', text: 'He wears your colour now. Once, when you are nearly beaten, he comes.' },
};
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const plural = (n, one, many = one + 's') => `${WORDS[n] ?? n} ${n === 1 ? one : many}`;
/** how it ended. crowned: their pawn had become a queen in there */
export const takenBy = (by, crowned) =>
  'Taken by ' + (crowned ? 'a new queen' : by === 'k' ? 'the king' : `a ${NAME[by]?.toLowerCase() || 'piece'}`);
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
