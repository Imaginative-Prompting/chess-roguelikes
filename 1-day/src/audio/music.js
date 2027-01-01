// Music that follows the game: tracks that never end, joined to the sample, started on the beat.
//   A track is one mp3 of equal frames that stand alone (notes/audio/music.py), so any piece of it can be decoded by itself: a few seconds at a time,
//   scheduled ahead one after the other. No gap, no whole track in memory, and the place where a loop jumps back is already mixed into the file.
//   play(name, {cue, pos, fade}) prepare(name, cue).start(t) fall() rewind(sec) jump(cue) level(v, sec)
const SR = 48000,
  FRAME = 1152,
  BYTES = 384,
  PRE = 3,
  WIN = 260,
  DELAY = 1105,
  X = 0.005;

export function createMusic(A) {
  const { ctx } = A,
    base = new URL('../../assets/audio/', import.meta.url),
    files = new Map(),
    out = A.gain(1, A.bus.music),
    decks = new Set(),
    places = {};
  let info = null,
    cur = null,
    want = null,
    back = null;
  const infoP = fetch(new URL('music.json', base))
    .then((r) => r.json())
    .then((j) => {
      info = j;
    })
    .catch(() => {
      info = {};
    });
  const load = (n) => {
    if (!files.has(n))
      files.set(
        n,
        fetch(new URL(`mus-${n}.mp3`, base))
          .then((r) => {
            if (!r.ok) throw Error(n);
            return r.arrayBuffer();
          })
          .catch((e) => {
            files.delete(n);
            throw e;
          }),
      );
    return files.get(n);
  };

  class Deck {
    constructor(name, pos) {
      Object.assign(this, {
        name,
        i: info[name],
        p: Math.round(pos * SR),
        until: 0,
        plan: [],
        win: null,
        busy: false,
        dead: false,
        rate: 1,
      });
      this.end = Math.round(this.i.len * SR);
      this.loop = this.i.loop == null ? null : Math.round(this.i.loop * SR);
      this.lp = ctx.createBiquadFilter();
      this.lp.type = 'lowpass';
      this.lp.frequency.value = 20000;
      this.lp.Q.value = 0.5;
      this.g = A.gain(0, out);
      this.lp.connect(this.g);
      decks.add(this);
    }
    async decode(p) {
      // the piece of the track that begins at sample p
      const file = await load(this.name),
        f = Math.floor(p / FRAME),
        s = Math.max(0, f - PRE),
        e = Math.min(file.byteLength / BYTES, f + WIN + 3);
      const b = await ctx.decodeAudioData(file.slice(s * BYTES, e * BYTES));
      const stop = Math.min(this.end, (f + WIN) * FRAME);
      return { b, off: (p - s * FRAME + DELAY) / SR, p, n: stop - p };
    }
    ready() {
      return (this.first ||= (async () => {
        this.busy = true;
        try {
          this.win = await this.decode(this.p);
        } finally {
          this.busy = false;
        }
        return this;
      })());
    }
    put(w, t) {
      // plays piece w from time t on; neighbours overlap by a few ms and are the same there, so no seam can be heard
      const s = ctx.createBufferSource(),
        g = A.gain(0, this.lp),
        d = w.n / SR,
        a = Math.min(X, w.off, Math.max(0, t - ctx.currentTime));
      s.buffer = w.b;
      s.connect(g);
      g.gain.setValueAtTime(0, Math.max(0, t - a));
      g.gain.linearRampToValueAtTime(1, t + X);
      g.gain.setValueAtTime(1, t + d - X);
      g.gain.linearRampToValueAtTime(0, t + d + X);
      s.start(t - a, w.off - a, d + X + a);
      s.onended = () => {
        g.disconnect();
        const i = this.plan.findIndex((q) => q.s === s);
        if (i >= 0) this.plan.splice(i, 1);
      };
      this.plan.push({ s, t, p: w.p, d, b: w.b, off: w.off });
      this.until = t + d;
      let n = w.p + w.n;
      if (n >= this.end) n = this.loop;
      this.p = n;
      this.win = null;
      this.last = n === null;
    }
    start(t = 0, fade = 0.02, vol = 1) {
      if (this.dead) return this;
      const go = () => {
        if (this.dead) return;
        const at = Math.max(t, ctx.currentTime + 0.02);
        this.put(this.win, at);
        this.on = true;
        this.g.gain.cancelScheduledValues(0);
        this.g.gain.setValueAtTime(0, at);
        this.g.gain.linearRampToValueAtTime(vol * this.i.gain, at + fade);
        this.pump();
      };
      if (this.win) go();
      else
        this.ready()
          .then(go)
          .catch(() => {});
      return this;
    }
    pump() {
      if (this.dead || !this.on || this.busy || this.last || this.until > ctx.currentTime + 4) return;
      this.busy = true;
      this.decode(this.p)
        .then((w) => {
          this.busy = false;
          if (!this.dead) this.put(w, Math.max(this.until, ctx.currentTime + 0.02));
        })
        .catch(() => {
          this.busy = false;
        });
    }
    where(t = ctx.currentTime) {
      const q = this.plan.find((o) => t >= o.t && t < o.t + o.d) || this.plan.at(-1);
      return q ? q.p / SR + Math.max(0, Math.min(q.d, t - q.t)) : this.p / SR;
    }
    nextBeat(every = 1) {
      const b = (60 / this.i.bpm) * every,
        w = this.where();
      return ctx.currentTime + (Math.ceil(w / b + 0.05) * b - w);
    }
    vol(v, s = 0.6) {
      const g = this.g.gain,
        t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(v * this.i.gain, t, s / 3);
    }
    dark(f, s = 0.4) {
      this.lp.frequency.setTargetAtTime(f, ctx.currentTime, s / 3);
    }
    stop(fade = 1) {
      if (this.dead) return;
      if (this.on) places[this.name] = this.where();
      this.dead = true;
      decks.delete(this);
      const t = ctx.currentTime,
        g = this.g.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0, t, fade / 4);
      for (const q of this.plan)
        try {
          q.s.stop(t + fade * 1.3);
        } catch {
          /* over */
        }
      setTimeout(
        () => {
          this.lp.disconnect();
          this.g.disconnect();
        },
        fade * 1300 + 300,
      );
    }
    /** as if somebody laid a hand on the record */
    fall(sec = 0.9) {
      if (this.dead) return;
      const t = ctx.currentTime;
      for (const q of this.plan) {
        q.s.playbackRate.setValueAtTime(1, t);
        q.s.playbackRate.exponentialRampToValueAtTime(0.25, t + sec);
      }
      this.lp.frequency.setTargetAtTime(300, t, sec / 3);
      this.stop(sec);
    }
  }

  const M = {
    get cur() {
      return cur;
    },
    places,
    load: (n) => load(n).catch(() => {}),
    cue(n, k = 0) {
      const i = info?.[n],
        c = i?.cues || [0];
      return k === 'turn' ? (i?.turn ?? c.at(-1)) : (c[k % c.length] ?? 0);
    },
    async prepare(name, pos = 0) {
      await infoP;
      if (!info[name]) return null;
      const d = new Deck(name, Math.min(pos, info[name].len - 12 > 0 ? info[name].len - 12 : 0));
      d.ready().catch(() => {});
      return d;
    },
    async play(name, { pos, fade = 1.2, vol = 1, out: fo, dark } = {}) {
      if (want === name && cur && !cur.dead) {
        cur.vol(vol, fade);
        return cur;
      }
      want = name;
      await infoP;
      if (want !== name) return cur;
      const old = cur;
      if (!info[name]) {
        old?.stop(fade);
        cur = null;
        return null;
      }
      if (typeof pos !== 'number') pos = pos === 'on' ? Math.floor(places[name] || 0) : 0;
      const d = await M.prepare(name, pos);
      if (want !== name) {
        d?.stop(0.01);
        return cur;
      }
      if (dark) d.lp.frequency.value = dark;
      if (old && !old.dead) old.stop(fo ?? fade);
      cur = d;
      d.start(0, fade, vol);
      return d;
    },
    /** a deck made with prepare() takes over, exactly at t */
    take(d, t, { fade = 0.01, vol = 1, out: fo = 0.25 } = {}) {
      if (!d) return;
      want = d.name;
      if (cur && cur !== d) cur.stop(fo);
      cur = d;
      d.start(t, fade, vol);
    },
    stop(fade = 1) {
      want = null;
      cur?.stop(fade);
      cur = null;
    },
    fall(sec) {
      want = null;
      cur?.fall(sec);
      cur = null;
    },
    /** the hours run backwards: what was just heard, reversed */
    rewind(sec = 4.4, vol = 0.8) {
      const q = cur?.plan.at(-1),
        t = ctx.currentTime;
      if (!q || !A.live()) {
        M.stop(0.4);
        return;
      }
      const n = Math.min(q.b.length, Math.floor(SR * (sec + 1.5) * 1.7)),
        r = ctx.createBuffer(q.b.numberOfChannels, n, q.b.sampleRate);
      for (let c = 0; c < r.numberOfChannels; c++) {
        const a = q.b.getChannelData(c),
          z = r.getChannelData(c);
        for (let i = 0; i < n; i++) z[i] = a[n - 1 - i];
      }
      const s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = A.gain(0, out);
      s.buffer = r;
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 0.35;
      s.connect(f);
      f.connect(g);
      s.playbackRate.setValueAtTime(0.5, t);
      s.playbackRate.exponentialRampToValueAtTime(2.1, t + sec * 0.55);
      s.playbackRate.exponentialRampToValueAtTime(0.7, t + sec);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.25);
      g.gain.setValueAtTime(vol, t + sec - 0.8);
      g.gain.linearRampToValueAtTime(0, t + sec);
      s.start(t);
      s.stop(t + sec + 0.05);
      const w = (back = { s, g });
      s.onended = () => {
        g.disconnect();
        if (back === w) back = null;
      };
      cur.fall(0.5);
      cur = null;
      want = null;
    },
    /** somebody has hurried the hours: they stop where they are */
    unwind(fade = 0.4) {
      if (!back) return;
      const t = ctx.currentTime,
        { s, g } = back;
      back = null;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, fade / 4);
      try {
        s.stop(t + fade * 1.3);
      } catch {
        /* over */
      }
    },
    /** another part of the same track, after a breath of silence, on the beat */
    async jump(k, { quiet = 1.4 } = {}) {
      const d = cur;
      if (!d || d.dead) return;
      const n = d.name;
      d.fall(0.7);
      const e = await M.prepare(n, M.cue(n, k));
      if (want !== null && want !== n) {
        e?.stop(0.01);
        return;
      }
      want = n;
      cur = e;
      e?.start(ctx.currentTime + quiet, 0.01);
    },
    level(v, s) {
      out.gain.setTargetAtTime(v, ctx.currentTime, (s ?? 0.6) / 3);
    },
    update() {
      for (const d of decks) d.pump();
    },
    Deck,
    decks,
    info: () => info,
  };
  setInterval(() => {
    if (document.hidden) return;
    M.update();
  }, 500);
  return M;
}
