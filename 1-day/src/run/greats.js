// Great games. Now and then a level is one of them: you are one of its pawns, and the game goes on around you as it once did (game.js tell()), for as long as
// you don't break it. The last mate they leave to you. The moves are facts, checked by our own rules; the data below is written by notes/tests/greats.mjs.
const DATA = {
  newyork24: {
    level: 1,
    move: 35,
    hero: 27,
    fen: '5k2/p1p4R/1pr5/3p1pP1/P2P1P2/2P2K2/8/8 w - - 0 35',
    next: 'f3g3 c6c3 g3h4 c3f3 g5g6 f3f4 h4g5 f4e4 g5f6 f8g8 h7g7 g8h8 g7c7 e4e8 f6f5 e8e4 f5f6 e4f4 f6e5 f4g4 g6g7 h8g8 c7a7 g4g1 e5d5 g1c1 d5d6 c1c2 d4d5 c2c1 a7c7 c1a1 d6c6 a1a4 d5d6',
  },
  avro38: {
    level: 1,
    move: 27,
    hero: 37,
    fen: '6k1/p6p/1p2rnp1/3p1P2/q1pP4/1nP3N1/1B3QPP/6K1 w - - 0 27',
    next: 'f5e6 g8g7 f2f4 a4e8 f4e5 e8e7 b2a3 e7a3 g3h5 g6h5 e5g5 g7f8 g5f6 f8g8 e6e7 a3c1 g1f2 c1c2 f2g3 c2d3 g3h4 d3e4 h4h5 e4e2 h5h4 e2e4 g2g4 e4e1 h4h5',
  },
  immortal: {
    level: 2,
    move: 19,
    hero: 39,
    fen: 'rnb1k1nr/p2p1ppp/3B4/1p1N1N1P/4P1P1/3P1Q2/PqP5/R4Kb1 w kq - 0 19',
    next: 'e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7',
  },
  evergreen: {
    level: 2,
    move: 17,
    hero: 18,
    fen: '1r2k2r/pbppnppp/1bn5/4P2q/Q3N3/B1PB1N2/P4PPP/R3R1K1 w k - 1 17',
    next: 'e4f6 g7f6 e5f6 h8g8 a1d1 h5f3 e1e7 c6e7 a4d7 e8d7 d3f5 d7e8 f5d7 e8f8 a3e7',
  },
  wijk99: {
    level: 2,
    move: 24,
    hero: 10,
    fen: 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 1 24',
    next: 'd1d4 c5d4 e1e7 a7b6 f4d4 b6a5 b2b4 a5a4 d4c3 d6d5 e7a7 a8b7 a7b7 d5c4 c3f6 a4a3 f6a6 a3b4 c2c3 b4c3 a6a1 c3d2 a1b2 d2d1 h3f1 d8d2 b7d7 d2d7 f1c4 b5c4 b2h8 d7d3 h8a8 c4c3 a8a4 d1e1 f3f4 f7f5 b1c1 d3d2 a4a7',
  },
  reykjavik72: {
    level: 2,
    move: 30,
    hero: 36,
    fen: '1r1q3k/4r1pn/7p/p1p1PR2/2Bp4/1P4Q1/P5PP/5RK1 w - - 5 30',
    next: 'h2h4 b8b7 e5e6 b7c7 g3e5 d8e8 a2a4 e8d8 f1f2 d8e8 f2f3 e8d8 c4d3 d8e8 e5e4 h7f6 f5f6 g7f6 f3f6 h8g8 d3c4 g8h8 e4f4',
  },
  tilburg91: {
    level: 2,
    move: 31,
    hero: 26,
    fen: '4rrk1/1bpR1p2/1pq1pQp1/p3P2p/P1PR3P/5N2/2P2PP1/6K1 w - - 0 31',
    next: 'g1h2 e8c8 h2g3 c8e8 g3f4 b7c8 f4g5',
  },
  century: {
    level: 2,
    move: 18,
    hero: 27,
    fen: 'r3r1k1/pp3pbp/1qp1b1p1/2B5/2BP4/Q1n2N2/P4PPP/3R1K1R w - - 4 18',
    next: 'c5b6 e6c4 f1g1 c3e2 g1f1 e2d4 f1g1 d4e2 g1f1 e2c3 f1g1 a7b6 a3b4 a8a4 b4b6 c3d1 h2h3 a4a2 g1h2 d1f2 h1e1 e8e1 b6d8 g7f8 f3e1 c4d5 e1f3 f2e4 d8b8 b7b5 h3h4 h7h5 f3e5 g8g7 h2g1 f8c5 g1f1 e4g3 f1e1 c5b4 e1d1 d5b3 d1c1 g3e2 c1b1 e2c3 b1c1 a2c2',
  },
  amsterdam89: {
    level: 2,
    move: 14,
    hero: 17,
    fen: 'r4rk1/1b2bppp/ppq1pn2/2ppB3/5P2/1P1BP1N1/P1PPQ1PP/R4RK1 w - - 0 14',
    next: 'g3h5 f6h5 d3h7 g8h7 e2h5 h7g8 e5g7 g8g7 h5g4 g7h7 f1f3 e6e5 f3h3 c6h6 h3h6 h7h6 g4d7 e7f6 d7b7 h6g7 a1f1 a8b8 b7d7 f8d8 d7g4 g7f8 f4e5 f6g7 e5e6 b8b7 g4g6 f7f6 f1f6 g7f6 g6f6 f8e8 f6h8 e8e7 h8g7',
  },
  sanremo30: {
    level: 2,
    move: 26,
    hero: 29,
    fen: '1r3k2/p1rqn1p1/Ppn1p2p/1B1pPp2/1P1P1P2/2R1QN2/2R3PP/6K1 w - - 12 26',
    next: 'e3c1 b8c8 b5a4 b6b5 a4b5 f8e8 b5a4 e8d8 h2h4',
  },
  hastings95: {
    level: 2,
    move: 17,
    hero: 9,
    fen: 'r3k2r/pp1qn1pp/2p2p2/8/3P4/5N2/PP2QPPP/2R1R1K1 w kq - 0 17',
    next: 'd4d5 c6d5 f3d4 e8f7 d4e6 h8c8 e2g4 g7g6 e6g5 f7e8 e1e7 e8f8 e7f7 f8g8 f7g7 g8h8 g7h7',
  },
  opera: {
    level: 3,
    move: 9,
    hero: 15,
    fen: 'rn2kb1r/pp2qppp/2p2n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R w KQkq - 0 9',
    next: 'c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8',
  },
  deepblue: {
    level: 3,
    move: 10,
    hero: 8,
    fen: 'r1b1kb1r/pp1nq1p1/2p1pn1p/8/3P4/3B1N2/PPP2PPP/R1BQ1RK1 w kq - 0 10',
    next: 'd3g6 e8d8 c1f4 b7b5 a2a4 c8b7 f1e1 f6d5 f4g3 d8c8 a4b5 c6b5 d1d3 b7c6 g6f5 e6f5 e1e7 f8e7 c2c4',
  },
  vienna10: {
    level: 3,
    move: 8,
    hero: 15,
    fen: 'rnb1kb1r/pp3ppp/2p2n2/4q3/4N3/3Q4/PPPB1PPP/R3KBNR w KQkq - 0 8',
    next: 'e1c1 f6e4 d3d8 e8d8 d2g5 d8c7 g5d8',
  },
  london12: {
    level: 3,
    move: 10,
    hero: 14,
    fen: 'rn1q1rk1/pbpp2pp/1p2pb2/4N3/3PN3/3B4/PPP2PPP/R2QK2R w KQ - 4 10',
    next: 'd1h5 d8e7 h5h7 g8h7 e4f6 h7h6 e5g4 h6g5 h2h4 g5f4 g2g3 f4f3 d3e2 f3g2 h1h2 g2g1 e1d2',
  },
};
const WHO = {
  // [name of the game or '', who against whom, where and when, opening, the two names on the score sheet]
  opera: [
    'The Opera Game',
    'Morphy – the Duke of Brunswick and Count Isouard',
    'Paris, 1858',
    'Philidor Defence',
    'Morphy',
    'Duke & Count',
  ],
  immortal: ['The Immortal Game', 'Anderssen – Kieseritzky', 'London, 1851', 'King’s Gambit Accepted'],
  evergreen: ['The Evergreen Game', 'Anderssen – Dufresne', 'Berlin, 1852', 'Italian Game: Evans Gambit'],
  century: ['The Game of the Century', 'Donald Byrne – Fischer', 'New York, 1956', 'Grünfeld Defence', 'D. Byrne', 'Fischer'],
  wijk99: ['Kasparov’s Immortal', 'Kasparov – Topalov', 'Wijk aan Zee, 1999', 'Pirc Defence'],
  deepblue: ['', 'Deep Blue – Kasparov, game six', 'New York, 1997', 'Caro-Kann Defence', 'Deep Blue', 'Kasparov'],
  reykjavik72: ['', 'Fischer – Spassky, game six', 'Reykjavik, 1972', 'Queen’s Gambit Declined: Tartakower Defence', 'Fischer', 'Spassky'],
  newyork24: ['', 'Capablanca – Tartakower', 'New York, 1924', 'Dutch Defence'],
  avro38: ['', 'Botvinnik – Capablanca', 'The Netherlands, 1938', 'Nimzo-Indian Defence'],
  tilburg91: ['', 'Short – Timman', 'Tilburg, 1991', 'Alekhine Defence'],
  sanremo30: ['', 'Alekhine – Nimzowitsch', 'San Remo, 1930', 'French Defence: Winawer Variation'],
  amsterdam89: ['', 'Lasker – Bauer', 'Amsterdam, 1889', 'Bird Opening'],
  hastings95: ['', 'Steinitz – von Bardeleben', 'Hastings, 1895', 'Giuoco Piano'],
  vienna10: ['', 'Réti – Tartakower', 'Vienna, 1910', 'Caro-Kann Defence'],
  london12: ['', 'Edward Lasker – Thomas', 'London, 1912', 'Dutch Defence', 'Ed. Lasker', 'Thomas'],
};
/** id -> {id, level, move, hero 0..63, fen, next: [uci], name (or ''), who, where, opening, sheet: [white, black]} */
export const GREATS = Object.fromEntries(
  Object.entries(DATA).map(([id, d]) => {
    const [name, who, where, opening, w, b] = WHO[id];
    return [id, { id, ...d, next: d.next.split(' '), name, who, where, opening, sheet: w ? [w, b] : who.split(' – ') }];
  }),
);

/** those of level n that you haven't been in yet */
export const unseen = (n, seen = []) => Object.values(GREATS).filter((g) => g.level === n && !seen.includes(g.id));
/** one for level n, rather one you haven't been in. want: a kind of piece that must be there */
export function pickGreat(n, rng, seen = [], want = null) {
  const ok = (g) => !want || g.fen.split(' ')[0].includes(want),
    fresh = unseen(n, seen).filter(ok),
    L = fresh.length ? fresh : Object.values(GREATS).filter((g) => g.level === n && ok(g));
  return L.length ? L[Math.floor(rng() * L.length)] : null;
}
