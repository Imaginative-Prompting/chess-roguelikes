// The sealed move: an envelope with a red wax seal. The arbiter lays it beside the board, the seal breaks, the sheet comes out.
import * as THREE from 'three';
import { box, mesh, rbox } from './geo.js';

const W = 104,
  H = 73,
  CUT = 31; // metres on the board's scale; CUT = how deep the flap reaches
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v),
  io = (t) => t * t * (3 - 2 * t),
  out = (t) => 1 - Math.pow(1 - t, 3),
  seg = (t, a, b) => clamp((t - a) / (b - a));
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const texture = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
function paper(x, w, h, a = '#ece1c8', b = '#dccba6') {
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.globalAlpha = 0.06;
  for (let i = 0; i < 900; i++) {
    x.fillStyle = i % 2 ? '#6b4d26' : '#fff';
    x.fillRect((i * 733) % w, (i * 947) % h, 2 + (i % 11), 1 + (i % 2));
  }
  x.globalAlpha = 1;
}
function lining(x, w, h) {
  x.fillStyle = '#26364f';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#33476a';
  const s = 16;
  for (let i = 0; i * s < w; i++) for (let j = 0; j * s < h; j++) if ((i + j) % 2) x.fillRect(i * s, j * s, s, s);
}

/** a blob of wax with a pawn pressed into it. half: 1 = the side of the flap, -1 = the other one. They break along a crooked line and fit together */
function wax(half) {
  const R = 9.4,
    nr = 13,
    na = 44,
    pos = [],
    idx = [];
  const rim = (a) => R * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2.2) + 0.03 * Math.sin(a * 11));
  const jag = (x) => 1.0 * Math.sin(x * 0.9 + 0.6) + 0.55 * Math.sin(x * 2.3 + 1.1) + 0.3 * Math.sin(x * 5.1);
  const pawn = (x, z) => {
    const y = -z;
    let d = Math.hypot(x, y - 2.3) - 1.75;
    const w = y < 1.2 && y > -2.7 ? 0.75 + Math.pow((1.2 - y) / 3.9, 1.8) * 1.3 : -1;
    if (w > 0) d = Math.min(d, Math.abs(x) - w);
    if (Math.abs(y - 0.7) < 0.34) d = Math.min(d, Math.abs(x) - 1.5);
    if (y <= -2.6 && y > -3.7) d = Math.min(d, Math.abs(x) - 2.7);
    return d;
  };
  const hgt = (x, z, k) => {
    const r = k * R;
    let h = 1.55;
    if (r > 6.3) h += 1.25 * Math.sin(clamp((r - 6.3) / 3.1) * Math.PI * 0.62);
    if (k > 0.93) h *= Math.sqrt(clamp((1 - k) / 0.07)) * 0.9 + 0.1;
    h += 0.75 * clamp(0.5 - pawn(x, z) / 0.35) - 0.35 * clamp(1 - Math.abs(r - 5.9) / 0.35);
    return h;
  };
  for (let i = 0; i <= nr; i++)
    for (let j = 0; j <= na; j++) {
      const k = i / nr,
        a = (j / na) * Math.PI * half,
        rr = rim(a) * k;
      let x = Math.cos(a) * rr,
        z = -Math.sin(a) * rr;
      const e = Math.max(0, 1 - Math.abs(z) / 2.4);
      const zz = z + jag(x) * e * (1 - Math.pow(k, 6));
      pos.push(x, hgt(x, zz, k), zz);
    }
  const at2 = (i, j) => i * (na + 1) + j;
  for (let i = 0; i < nr; i++)
    for (let j = 0; j < na; j++) {
      const a = at2(i, j),
        b = at2(i + 1, j),
        c = at2(i + 1, j + 1),
        d = at2(i, j + 1);
      if (half > 0) idx.push(a, b, c, a, c, d);
      else idx.push(a, c, b, a, d, c);
    }
  // the broken edge: down to the paper
  const edge = [];
  for (let i = nr; i >= 0; i--) edge.push(at2(i, na));
  for (let i = 1; i <= nr; i++) edge.push(at2(i, 0));
  const n0 = pos.length / 3;
  edge.forEach((v) => pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]));
  edge.forEach((v) => pos.push(pos[v * 3], 0, pos[v * 3 + 2]));
  for (let i = 0; i < edge.length - 1; i++) {
    const a = n0 + i,
      b = a + 1,
      c = a + edge.length,
      d = c + 1;
    if (half > 0) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createEnvelope(G) {
  const root = new THREE.Group();
  root.name = 'envelope';
  root.visible = false;
  // the back of the envelope with its three glued flaps; above, where the fourth one will open, its lining
  const [c, x] = canvas(1024, 720),
    sy = 720 / H;
  paper(x, 1024, 720);
  {
    const top = [
      [0, 0],
      [1024, 0],
      [512 + 60, CUT * sy + 26],
      [512, CUT * sy + 44],
      [512 - 60, CUT * sy + 26],
    ];
    x.save();
    x.beginPath();
    top.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
    x.save();
    x.clip();
    lining(x, 1024, 420);
    x.restore();
    x.shadowColor = 'rgba(40,24,8,.8)';
    x.shadowBlur = 26;
    x.lineWidth = 5;
    x.strokeStyle = '#cdb88c';
    x.stroke();
    x.restore();
    const fold = (pts) => {
      x.save();
      x.shadowColor = 'rgba(60,38,12,.55)';
      x.shadowBlur = 14;
      x.shadowOffsetY = 4;
      x.strokeStyle = 'rgba(150,120,72,.9)';
      x.lineWidth = 3;
      x.beginPath();
      pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
      x.stroke();
      x.restore();
    };
    fold([
      [0, 720],
      [430, 330],
      [512, 296],
      [594, 330],
      [1024, 720],
    ]);
  }
  const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0, ...o });
  const uvTop = (g, w, h) => {
    const p = g.attributes.position,
      uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[2 * i] = p.getX(i) / w + 0.5;
      uv[2 * i + 1] = 0.5 - p.getZ(i) / h;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  };
  const body = mesh(uvTop(rbox(W, 1.5, H, 0.5, 2), W, H), M({ map: texture(c) }));
  body.position.y = 0.95;
  root.add(body);
  // the flap: turns around the upper edge
  const [f, y] = canvas(512, 256);
  paper(y, 256, 256);
  y.save();
  y.beginPath();
  y.rect(256, 0, 256, 256);
  y.clip();
  y.translate(256, 0);
  lining(y, 256, 256);
  y.restore();
  const flapTex = texture(f),
    sh = new THREE.Shape();
  sh.moveTo(-W / 2 + 0.6, 0);
  sh.lineTo(W / 2 - 0.6, 0);
  sh.quadraticCurveTo(W / 2 - 4, -5, W / 2 - 12, -9);
  sh.lineTo(8, -CUT - 5);
  sh.quadraticCurveTo(0, -CUT - 11, -8, -CUT - 5);
  sh.lineTo(-W / 2 + 12, -9);
  sh.quadraticCurveTo(-W / 2 + 4, -5, -W / 2 + 0.6, 0);
  const side = (up) => {
    const g = new THREE.ShapeGeometry(sh, 10).rotateX(-Math.PI / 2),
      p = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getX(i) / W + 0.5) * 0.48 + (up ? 0.01 : 0.51), 1 - p.getZ(i) / 45);
    }
    if (!up) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const t = ix[i];
        ix[i] = ix[i + 1];
        ix[i + 1] = t;
      }
      g.computeVertexNormals();
    }
    return g;
  };
  const flapMat = M({ map: flapTex }),
    flap = new THREE.Group();
  flap.position.set(0, 1.9, -H / 2 + 0.4);
  const fTop = mesh(side(true), flapMat),
    fIn = mesh(side(false), flapMat);
  fTop.position.y = 0.35;
  flap.add(fTop, fIn);
  root.add(flap);
  // the seal
  const red = new THREE.MeshStandardMaterial({ color: 0x9c1016, roughness: 0.3 }),
    sealA = mesh(wax(1), red),
    sealB = mesh(wax(-1), red);
  sealA.position.set(0, 0.3, CUT + 5);
  flap.add(sealA);
  sealB.position.set(0, 2.2, -H / 2 + 0.4 + CUT + 5);
  root.add(sealB);
  const bits = Array.from({ length: 9 }, (_, i) => {
    const m = mesh(box(0.5 + (i % 3) * 0.35, 0.5, 0.4 + (i % 4) * 0.3), red);
    m.visible = false;
    root.add(m);
    return { m, a: i * 2.4, v: 9 + ((i * 5) % 11), u: 13 + ((i * 7) % 9) };
  });
  // the sheet inside, folded once
  const [s, z] = canvas(1024, 640);
  const letter = mesh(uvTop(rbox(W - 9, 0.7, H - 11, 0.3, 1), W - 9, H - 11), M({ map: texture(s) }));
  letter.position.set(0, 1.15, 1);
  letter.visible = false;
  root.add(letter);
  let text = ['', ''];
  const write = () => {
    z.setTransform(1, 0, 0, 1, 0, 0);
    paper(z, 1024, 640, '#f5efdf', '#e9dfc6');
    z.strokeStyle = 'rgba(120,96,60,.35)';
    z.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      z.beginPath();
      z.moveTo(70, 150 + i * 84);
      z.lineTo(954, 150 + i * 84);
      z.stroke();
    }
    z.fillStyle = '#1c2850';
    z.textAlign = 'center';
    z.font = '88px "La Belle Aurore", cursive';
    z.save();
    z.translate(512, 215);
    z.rotate(-0.02);
    z.fillText(text[0], 0, 0);
    z.fillText(text[1], 0, 126);
    z.restore();
    letter.material.map.needsUpdate = true;
  };
  let k = 0,
    goal = 0,
    t = 0; // t runs 0..1.7 s when it opens, k = how far it is on the table
  const api = {
    group: root,
    at: new THREE.Vector3(),
    /** what the player wrote down last night (two lines) */
    write(a = '', b = '') {
      text = [a, b];
      write();
    },
    /** 1 = the arbiter brings it and opens it, 0 = he takes it away */
    set(v) {
      goal = v > 0.5 ? 1 : 0;
      if (goal && k <= 0) {
        t = 0;
        write();
      }
    },
    update(dt) {
      if (!goal && k <= 0) {
        root.visible = false;
        return;
      }
      k = clamp(k + (goal ? dt / 0.55 : -dt / 0.5));
      if (goal) t = Math.min(2.4, t + dt);
      root.visible = k > 0;
      const p = goal ? out(k) : io(k);
      root.position.set(api.at.x + (1 - p) * 210, api.at.y, api.at.z + (1 - p) * 60);
      root.rotation.y = -0.13 + (1 - p) * -0.7;
      const br = seg(t, 0.62, 0.74),
        op = io(seg(t, 0.74, 1.12)),
        pull = out(seg(t, 1.0, 1.5));
      flap.rotation.x = -op * 3.11;
      flap.position.y = 1.9 - op * 1.15;
      sealA.position.z = CUT + 5 - br * 0.4;
      sealB.rotation.y = br * 0.05;
      sealB.position.z = -H / 2 + 0.4 + CUT + 5 + br * 0.5;
      letter.visible = op > 0.2;
      letter.position.set(0, 1.15 + 1.1 * op + pull * 0.5, 1 - pull * 45);
      letter.rotation.set(pull * 0.03, pull * 0.035, 0);
      const bt = t - 0.66;
      for (const b of bits) {
        b.m.visible = bt > 0;
        if (bt <= 0) continue;
        const land = b.u / 30,
          q = Math.min(bt, land);
        b.m.position.set(
          Math.cos(b.a) * b.v * q * 1.6 + Math.cos(b.a) * 3,
          Math.max(0.3, 4 + b.u * q * 2 - 60 * q * q),
          sealB.position.z + Math.sin(b.a) * b.v * q * 1.6,
        );
        b.m.rotation.set(q * 20 + b.a, q * 14, b.a);
      }
    },
  };
  return api;
}
