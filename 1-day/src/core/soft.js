// Safari's canvas has no `filter`: whatever is drawn with x.filter = 'blur(6px)' would stay sharp there (the light that falls through a window, letters set in brass).
// Where it is missing, the picture is softened as soon as its drawing is done, which is before it becomes a texture.

/** three boxes one after the other are nearly a bell curve; a wide one is made on a smaller copy */
function soften(x, px) {
  const C = x.canvas,
    k = px >= 8 ? 4 : px >= 3 ? 2 : 1,
    w = Math.ceil(C.width / k),
    h = Math.ceil(C.height / k);
  let y = x;
  if (k > 1) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    y = c.getContext('2d', { willReadFrequently: true });
    y.imageSmoothingQuality = 'high';
    y.drawImage(C, 0, 0, w, h);
  }
  const im = y.getImageData(0, 0, w, h),
    D = im.data,
    r = Math.max(1, Math.round((Math.sqrt(4 * (px / k) ** 2 + 1) - 1) / 2)),
    line = new Float32Array(Math.max(w, h));
  const box = (from, n, step) => {
    const at = (i) => D[from + (i < 0 ? 0 : i >= n ? n - 1 : i) * step];
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < n; i++) {
      line[i] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
    for (let i = 0; i < n; i++) D[from + i * step] = line[i];
  };
  for (let pass = 0; pass < 3; pass++)
    for (let c = 0; c < 4; c++) {
      for (let j = 0; j < h; j++) box(j * w * 4 + c, w, 4);
      for (let i = 0; i < w; i++) box(i * 4 + c, h, w * 4);
    }
  y.putImageData(im, 0, 0);
  if (y === x) return;
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'copy';
  x.imageSmoothingQuality = 'high';
  x.drawImage(y.canvas, 0, 0, C.width, C.height);
  x.restore();
}

const P = globalThis.CanvasRenderingContext2D?.prototype;
if (P && !('filter' in P)) {
  const asked = new WeakMap();
  Object.defineProperty(P, 'filter', {
    configurable: true,
    get() {
      return 'none';
    },
    set(v) {
      const px = +(/blur\(([\d.]+)px\)/.exec(v)?.[1] || 0);
      if (!px) return;
      if (!asked.has(this))
        queueMicrotask(() => {
          const most = asked.get(this);
          asked.delete(this);
          try {
            soften(this, most);
          } catch {
            /* it stays sharp */
          }
        });
      asked.set(this, Math.max(px, asked.get(this) || 0));
    },
  });
}
