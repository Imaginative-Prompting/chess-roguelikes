// The one event bus. Everybody listens, nobody calls across.
export function createBus() {
  const map = new Map();
  const any = new Set();
  return {
    on(type, fn) {
      if (type === '*') {
        any.add(fn);
        return () => any.delete(fn);
      }
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => map.get(type)?.delete(fn);
    },
    once(type, fn) {
      const off = this.on(type, (p) => {
        off();
        fn(p);
      });
      return off;
    },
    // resolves with the payload of the next event of that type
    next(type) {
      return new Promise((res) => this.once(type, res));
    },
    emit(type, payload = {}) {
      const set = map.get(type);
      if (set)
        for (const fn of [...set]) {
          try {
            fn(payload);
          } catch (e) {
            console.error(`[bus] ${type}:`, e);
          }
        }
      for (const fn of any) {
        try {
          fn(type, payload);
        } catch (e) {
          console.error(`[bus *] ${type}:`, e);
        }
      }
    },
  };
}
