// THE OPENING VIEW. Fixed from the first version to the last: never change these numbers.
// A real game (lichess.org/kptrr878, Nimzo-Indian). White to move. The pawn on d5 is a passed pawn.
export const OPENING_FEN = 'r2q1rk1/1b1n1pbp/pp3np1/2pPp3/P1P1P3/2NB3P/1P2N1P1/R1B1QRK1 w - - 2 14';
export const OPENING_HERO = 'd5';
const rad = Math.PI / 180,
  yaw = 24 * rad,
  pitch = 34 * rad,
  D = 610;
export const OPENING_CAM = {
  target: [0, 6, 4],
  pos: [Math.sin(yaw) * Math.cos(pitch) * D, 6 + Math.sin(pitch) * D, 4 + Math.cos(yaw) * Math.cos(pitch) * D],
  fov: 28,
};
