// Blindfold is a game of remembering, and this is where the game notices. It keeps count of when you last saw or heard each of them.
//   You strike at somebody far away who has not made a sound for a while: 'From memory !'          -> bus 'blind:knew' {kind, sq, age}
//   You step, without having listened, onto a square one of them covers, and he comes: 'You forgot the knight ?'      -> 'blind:forgot' {kind, sq, age}
// age = so many of your turns he had been silent.
import { NAME } from './text.js';

const AT = (sq) => ({ x: ((sq & 7) - 3.5) * 30, y: 36, z: (3.5 - (sq >> 3)) * 30 }),
  far = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
const REACH = 3.7,
  LISTENED = 700; // how far a knock carries, in squares; and how long one has to point at a square to have heard who is there

export function createMemory(G, mark) {
  const { bus } = G;
  let heard = new Map(),
    n = 0,
    at = null,
    since = 0,
    ear = null,
    step = null;
  const on = () => !!G.run?.blindfold,
    now = () => performance.now(),
    hear = (sq) => heard.set(sq, n),
    me = () => G.flow?.game?.heroSq ?? -1,
    his = () => G.flow?.game?.pieces?.().filter((p) => p.side === 'b') || [];
  const near = (sq, r) => {
    for (const p of his()) if (far(p.sq, sq) <= r) hear(p.sq);
  };
  bus.on('blind:look', () => {
    heard = new Map();
    n = 0;
    step = null;
    for (const p of his()) hear(p.sq);
  });
  bus.on('board:turn', () => {
    if (!on()) return;
    n++;
    near(me(), 1);
  }); // whoever stands beside you is in your light
  bus.on('board:knock', () => near(me(), REACH));
  bus.on('board:hover', ({ sq, move }) => {
    if (!on()) return;
    if (at !== null && now() - since > LISTENED) {
      ear = at;
      for (const s of at.list) hear(s);
    }
    at = sq === null || !move ? null : { sq, list: [...(move.threats || []), ...(move.theirs || []).map((t) => t.from)] };
    since = now();
  });
  bus.on('board:chosen', (e) => {
    step = null;
    if (!on() || e?.type !== 'move') return;
    const m = e.move,
      z = m.victimSq ?? m.to;
    if (m.kind === 'attack' && !m.boss) {
      const age = n - (heard.get(z) ?? 0);
      if (far(me(), z) > 1 && age >= 3) {
        mark(age >= 5 ? '!!' : '!', 'From memory', AT(z), { sec: 1.9 });
        bus.emit('blind:knew', { kind: m.victim, sq: z, age });
      }
    } else if (m.kind === 'move' && ear?.sq !== m.to)
      step = { to: m.to, threats: new Map((m.threats || []).map((s) => [s, n - (heard.get(s) ?? 0)])) };
    ear = null;
  });
  bus.on('board:move', (e) => {
    if (!on()) return;
    if (e.by === 'enemy' && e.attacksHero && step?.to === e.to && step.threats.has(e.from)) {
      const age = step.threats.get(e.from);
      if (age >= 1) {
        mark('?', `You forgot the ${NAME[e.kind].toLowerCase()}`, AT(e.to), { sec: 2.2 });
        bus.emit('blind:forgot', { kind: e.kind, sq: e.from, age });
      }
    }
    if (e.side === 'b') {
      heard.delete(e.from);
      hear(e.to);
      if (e.castle) hear(e.castle.rookTo);
    }
    if (e.by !== 'enemy' && e.by !== 'hero') return;
    if (e.by === 'enemy') step = null;
  });
}
