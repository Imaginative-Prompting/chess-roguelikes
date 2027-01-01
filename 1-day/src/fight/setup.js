// Who waits at the back? What is really still standing on the board decides it, so hunting his queen or his rook before pays off.
//   level I: the old king alone.   level II: his rook fights for him (or his queen, or nobody).   level III: his queen (or his rook, or nobody).
// flight = how many free squares he really has around him (2..4): that many times he can get out of check.
export function bossFor(game, level) {
  const P = game.pieces(),
    k = P.find((p) => p.side === 'b' && p.kind === 'k'),
    has = (kind) => P.some((p) => p.side === 'b' && p.kind === kind);
  let type = 'k';
  if (level === 2) type = has('r') ? 'kr' : has('q') ? 'kq' : 'k';
  else if (level >= 3) type = has('q') ? 'kq' : has('r') ? 'kr' : 'k';
  let free = 0;
  if (k) {
    const f = k.sq & 7,
      r = k.sq >> 3;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const x = f + i,
          y = r + j;
        if ((!i && !j) || x < 0 || y < 0 || x > 7 || y > 7) continue;
        const s = y * 8 + x;
        if (P.some((p) => p.side === 'b' && p.sq === s)) continue;
        if (game.support(s).ours.length) continue;
        free++;
      }
  }
  return { type, flight: Math.max(2, Math.min(4, free)) };
}

// What a pawn is worth is where he stands. came = how many squares he has already gone (0..5). passed = none of our pawns can stop him any more: then he runs.
export function pawnFor(game, from) {
  const f = from & 7,
    r = from >> 3;
  return {
    came: Math.max(0, 6 - r),
    passed: !game
      .pieces()
      .some((p) => p.side === 'w' && p.kind === 'p' && !p.hero && p.sq !== game.heroSq && Math.abs((p.sq & 7) - f) < 2 && p.sq >> 3 < r),
  };
}
