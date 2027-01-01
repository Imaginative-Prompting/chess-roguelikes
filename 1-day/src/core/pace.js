// An even beat on fast screens. A screen of 120 pictures a second or more, and a machine that almost keeps up with it: one picture stays for one beat of the screen, the next one
// for two, and the eye sees a stutter although a counter would say 90. One picture on every second beat (third, fourth), but evenly, looks smoother, and leaves the machine some air.
// Screens of 60 to 100 are left alone (half of that would be too little), and so is every machine that keeps up. Tested by itself: notes/tests/pace.mjs
const LONGEST = 17.6,
  WINDOW = 1500,
  ROUGH = 0.08,
  LATE = 0.1; // no picture stays longer than this on purpose (ms) | judged in pieces of (ms) | this uneven, or so many late ones, is a stutter

export function createPace() {
  let known = {}; // what each part of the game (board, fight ...) has turned out to need: { every, at, wait }
  let every = 1,
    beat = 0,
    name = '',
    prev = 0,
    drawn = 0,
    skipped = false,
    from = 0,
    bad = 0,
    probe = 0,
    d = [],
    g = []; // d: how long each picture stood; g: beats of the screen, seen after one that was left out
  const middle = (list, at) => list.sort((a, b) => a - b)[Math.floor(list.length * at)];
  const fresh = (now) => {
    from = now;
    d = [];
    g = [];
  };
  const settle = (n, now, wait) => {
    every = n;
    bad = 0;
    known[name] = { every, at: now, wait };
  };

  /** The beat of the screen has been measured: on every how many beats does this machine manage a picture? */
  function decide(now) {
    beat = middle(g, 0.2);
    const most = Math.floor(LONGEST / beat);
    settle(Math.max(1, Math.min(most, Math.ceil(middle(d, 0.85) / beat - 0.3))), now, most > 1 ? known[name]?.wait || 60e3 : 600e3);
    fresh(now);
  }

  function judge(now) {
    const n = d.length,
      mean = d.reduce((a, b) => a + b, 0) / n,
      k = known[name],
      wait = k?.wait || 60e3,
      old = now - (k?.at ?? -1e9) > wait;
    let rough = 0,
      late = 0;
    for (let i = 0; i < n; i++) {
      if (i) rough += Math.abs(d[i] - d[i - 1]) / n / mean;
      if (d[i] > (every + 0.5) * beat) late += 1 / n;
    }
    if (every > 1 && g.length > 9 && Math.abs(middle(g, 0.5) / beat - 1) > 0.15) {
      known = {};
      every = 1;
      bad = 0;
    } // the window is on another screen now
    else if (n < 20) {
      /* nothing to go by */
    } else {
      bad = (every > 1 ? late > LATE : rough > ROUGH && mean < 17) ? bad + 1 : 0;
      if (!bad && k && k.every > every)
        k.every = every; // the try went well
      else if (every === 1) {
        if (bad >= 2 && (old || k.every > 1)) {
          bad = 0;
          probe = 1;
          g = [];
          return;
        }
      } // uneven, and not known to be hopeless: measure the screen
      else if (bad >= 2 && (every + 1) * beat <= LONGEST) settle(every + 1, now, wait);
      else if (!bad && old) {
        settle(every - 1, now, Math.min(600e3, wait * 2));
        known[name].every = every + 1;
        bad = 1;
      } // perhaps it was only busy with something else: try again, for one piece
    }
    fresh(now);
  }

  return {
    get every() {
      return every;
    },
    get beat() {
      return beat;
    },
    /** The screen asks for a picture: is one due? */
    due(now, where = '') {
      const gap = now - prev;
      prev = now;
      if (gap > 250 || gap < 0) {
        drawn = now;
        skipped = false;
        probe = 0;
        fresh(now);
        return true;
      } // another tab, a long load: no sign of anything
      if (skipped && gap > 2) g.push(gap);
      skipped = false;
      if (where !== name) {
        name = where;
        every = known[name]?.every ?? every;
        bad = probe = 0;
        fresh(now);
      }
      if (probe && (g.length >= 6 || probe > 80)) {
        probe = 0;
        if (g.length >= 6) decide(now);
        else fresh(now);
      }
      if (probe ? ++probe % 4 === 0 : every > 1 && now - drawn < (every - 0.35) * beat) {
        skipped = true;
        return false;
      }
      d.push(now - drawn);
      drawn = now;
      if (!probe && now - from > WINDOW) judge(now);
      return true;
    },
  };
}
