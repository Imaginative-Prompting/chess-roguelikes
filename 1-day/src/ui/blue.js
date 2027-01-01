// His colour is blue. For whoever sees red and gold as one colour (one man in twelve), everything that is his turns from crimson to blue: in the 3D picture the
// last pass does it (render/view.js uBlue), here the style sheet does: every red that is written in ui.css, whether as a variable, in a gradient or in an animation, becomes the
// blue of the same depth. The sheet itself stays as it is, so nothing has to be kept twice, and going back to red gives back exactly what was there.
// What is red and belongs to nobody (the wax seal on a card) stays red.
const NOBODY = /\.seal|shield|\.pc\.form|\.fresh/;
const hsl = (r, g, b) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const a = Math.max(r, g, b),
    i = Math.min(r, g, b),
    l = (a + i) / 2,
    d = a - i;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  return [60 * (a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4), s, l];
};
const rgb = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2,
    i = Math.floor(h / 60) % 6,
    t = [
      [c, x, 0],
      [x, c, 0],
      [0, c, x],
      [0, x, c],
      [x, 0, c],
      [c, 0, x],
    ][i];
  return t.map((v) => Math.round((v + m) * 255));
};
const blueOf = (r, g, b) => {
  const [h, s, l] = hsl(r, g, b);
  return (h < 24 || h > 340) && s > 0.3 && l > 0.1 ? rgb(224, Math.min(1, s * 1.05), l + 0.5 * l * (1 - l)) : null;
};
const swap = (t) =>
  t
    .replace(/#([0-9a-f]{6})\b/gi, (a, x) => {
      const c = blueOf(...[0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)));
      return c ? '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('') : a;
    })
    .replace(/(rgba?\(\s*)(\d+)([,\s]+)(\d+)([,\s]+)(\d+)/g, (a, o, r, p, g, q, b) => {
      const c = blueOf(+r, +g, +b);
      return c ? o + c[0] + p + c[1] + q + c[2] : a;
    });

export function createBlue(G) {
  const kept = new Map(),
    walk = (rules) => {
      for (const r of rules) {
        if (r.style && !NOBODY.test(r.selectorText || r.parentRule?.name || '')) {
          const a = r.style.cssText,
            b = swap(a);
          if (a !== b) {
            kept.set(r, a);
            r.style.cssText = b;
          }
        }
        if (r.cssRules) walk(r.cssRules);
      }
    };
  const set = (v) => {
    const on = (G.query?.get?.('danger') || v) === 'blue';
    if (on === kept.size > 0) return;
    if (on) {
      for (const s of document.styleSheets)
        try {
          if (/ui\.css/.test(s.href || '')) walk(s.cssRules);
        } catch {
          /* not ours */
        }
    } else {
      for (const [r, t] of kept) r.style.cssText = t;
      kept.clear();
    }
    // his portraits: painted in crimson. Grey stays grey, red becomes blue
    if (on && !document.getElementById('hisblue'))
      document.body.insertAdjacentHTML(
        'beforeend',
        '<svg width="0" height="0" style="position:absolute"><filter id="hisblue" color-interpolation-filters="sRGB"><feColorMatrix values="0 1 0 0 0  .22 .56 .22 0 0  .95 0 .05 0 0  0 0 0 1 0"/></filter></svg>',
      );
    document.documentElement.classList.toggle('hisblue', on);
  };
  G.settings.on('danger', set, true);
  return set;
}
