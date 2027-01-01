// The Staunton set on the board: twelve kinds of statues, one InstancedMesh per kind (both sides share it).
import * as THREE from 'three';
import { loadModel } from './format.js';
import { createActorMaterial, lacquer } from './material.js';
import { Worn, THIEF, FAVOUR } from './worn.js';
import { lightShadow } from './outline.js';
import { everyPicture, went } from './motion.js';

export const KINDS = { p: 'st_pawn', n: 'st_knight', b: 'st_bishop', r: 'st_rook', q: 'st_queen', k: 'st_king' };
const WAS = ['iWa', 'iWb', 'iWc']; // where each of them stood in the last picture (motion.js)
const GLOW = { neutral: 0, ours: 1, theirs: 2, brilliant: 3 };
const MAX = 20;
const UP = new THREE.Vector3(0, 1, 0),
  AX = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  MX = new THREE.Matrix4();

export async function createStatueSet(G) {
  const group = new THREE.Group();
  group.name = 'statues';
  const handles = [],
    mesh = {},
    heights = {},
    girths = {};
  const mat = createActorMaterial(G, { instanced: true, scale: 1.05 });
  mat.userData.u.uWK.value.y = 0.02;
  await Promise.all(
    Object.entries(KINDS).map(async ([k, name]) => {
      const m = await loadModel(name);
      heights[k] = m.size;
      const g = m.geometry;
      const im = new THREE.InstancedMesh(g, mat, MAX);
      im.count = 0;
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('iSide', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage));
      for (const n of WAS)
        g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
      mesh[k] = im;
      group.add(im);
      lightShadow(im);
    }),
  );
  const FIELDS = [
    'kind',
    'x',
    'y',
    'z',
    'ry',
    'tiltX',
    'tiltZ',
    's',
    'sy',
    'visible',
    'dissolve',
    'glow',
    'glowColor',
    'wear',
    'side',
    'kin',
  ];
  const NF = FIELDS.length;
  let structure = true,
    last = 0;
  const worn = new Worn(G, heights),
    his = new Worn(G, heights, THIEF, { trophy: true }, () => G.run?.thief?.loot);
  group.add(worn.group, his.group);
  G.bus?.on?.('run:style', (e) => worn.feast(e));
  // whoever wears your colour (h.favour 0..1): one strip each, taken from a small store, and when it is over it falls to dust
  const strips = new Map(),
    store = [],
    spot = { x: 0, y: 0, z: 0, s: 1, kind: 'p', low: 2.4 },
    strip = (dt) => {
      for (const h of handles)
        if (h.favour > 0 && !strips.has(h)) {
          const w = store.pop() || new Worn(G, heights, FAVOUR, { rows: 7, knot: -24 }, () => null);
          if (!w.group.parent) group.add(w.group);
          w.fresh();
          w.fall = null;
          strips.set(h, w);
        }
      if (strips.size)
        for (const [h, w] of strips) {
          if (!w.fall && h.favour > 0 && handles.includes(h)) {
            const f = h.favourFrom;
            if (f) {
              spot.x = f.x;
              spot.z = f.z;
              if (h.favour < 0.002) {
                w.update(null, dt);
                continue;
              }
              for (const o of strips.values())
                if (o.fall && Math.abs(o.fall.x - f.x) + Math.abs(o.fall.z - f.z) < 8) o.fall.t = Math.max(o.fall.t, 1.6);
            } // he picks up what the fallen one wore: that strip leaves the ground
            w.update(h, dt, h.favour, f ? spot : G.pieces?.hero || null);
            continue;
          }
          if (!w.fall) {
            w.fall = { ...h, y: Math.max(0, h.y), dissolve: 0, visible: true, tiltX: 0, tiltZ: 0, t: 0 };
            w.h = w.fall;
            w.w?.s.release(0.5, 0.3, 0.14);
          } // even, or he has fallen: it flutters down and is gone
          const L = w.fall;
          L.t += dt;
          L.dissolve = Math.min(1, Math.max(0, (L.t - 1.1) / 0.8));
          w.update(L.t > 1.9 ? null : L, dt);
          if (L.t > 1.9) {
            strips.delete(h);
            store.push(w);
          }
        }
    };
  const set = {
    group,
    handles,
    heights,
    material: mat,
    worn,
    strips,
    wearer: undefined, // wearer: whose neck the scarf is on (undefined: the hero of the board, null: nobody's)
    thief: null, // handle of the enemy who took it from you last time and wears it now
    add(kind, side) {
      const h = {
        kind,
        side,
        x: 0,
        y: 0,
        z: 0,
        ry: 0,
        tiltX: 0,
        tiltZ: 0,
        s: 1,
        sy: 1,
        visible: true,
        dissolve: 0,
        glow: 0,
        glowColor: 'neutral',
        wear: 0,
        kin: 0,
        _c: new Array(NF).fill(undefined),
        _i: -1,
      };
      handles.push(h);
      structure = true;
      return h;
    },
    remove(h) {
      const i = handles.indexOf(h);
      if (i >= 0) handles.splice(i, 1);
      structure = true;
    },
    become(h, kind) {
      h.kind = kind;
      structure = true;
    },
    /** the scarf goes over to him: it flies from whoever has it (and from where it is, if it is on its way already) */
    passTo(h) {
      worn.pass(h);
      this.wearer = h;
    },
    /** how thick is he, `u` metres above his foot? (somebody wants to stand on one who lies there) */
    girth(kind, u) {
      let L = girths[kind];
      if (!L) {
        const p = mesh[kind].geometry.attributes.position.array,
          n = Math.ceil(heights[kind]) + 1;
        L = girths[kind] = new Float32Array(n);
        for (let i = 0; i < p.length; i += 3) {
          const j = Math.round(p[i + 1]),
            r = Math.hypot(p[i], p[i + 2]);
          if (j >= 0 && j < n && r > L[j]) L[j] = r;
        }
      }
      if (u < 0 || u > L.length - 1) return 0;
      const i = Math.floor(u);
      return L[i] + ((L[i + 1] ?? L[i]) - L[i]) * (u - i);
    },
    sync() {
      if (!structure)
        for (const h of handles)
          if (h._c[0] !== h.kind || h._c[9] !== (h.visible && !h.out && h.dissolve < 0.995)) {
            structure = true;
            break;
          }
      const cnt = {};
      for (const k in mesh) cnt[k] = 0;
      for (const h of handles) {
        const vis = h.visible && !h.out && h.dissolve < 0.995; /* out: not in this picture (world/sight.js) */
        if (!vis) {
          h._c[9] = false;
          h._i = -1;
          h._l = null;
          continue;
        }
        const i = cnt[h.kind]++;
        if (i >= MAX) continue;
        const im = mesh[h.kind],
          c = h._c;
        let dirty = structure || h._i !== i;
        if (!dirty)
          for (let f = 1; f < NF; f++)
            if (f !== 9 && c[f] !== h[FIELDS[f]]) {
              dirty = true;
              break;
            }
        if (!dirty) continue;
        for (let f = 0; f < NF; f++) c[f] = h[FIELDS[f]];
        c[9] = true;
        h._i = i;
        const a = Math.hypot(h.tiltX, h.tiltZ);
        Q.setFromAxisAngle(UP, h.ry);
        if (a > 1e-5) Q.premultiply(Q2.setFromAxisAngle(AX.set(h.tiltX / a, 0, h.tiltZ / a), a));
        const sq = 1 / Math.sqrt(Math.max(0.05, h.sy));
        MX.compose(P.set(h.x, h.y, h.z), Q, S.set(h.s * sq, h.s * h.sy, h.s * sq));
        im.setMatrixAt(i, MX);
        im.instanceMatrix.needsUpdate = true;
        {
          const e = MX.elements,
            m = (h._m ||= new Float32Array(12));
          for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) m[r * 4 + q] = e[q * 4 + r];
          h._q = 0;
        }
        const fx = im.geometry.attributes.iFx,
          sd = im.geometry.attributes.iSide;
        fx.setXYZW(i, h.dissolve, h.glow, h.wear, h.kin || 0);
        sd.setXY(i, h.side === 'b' ? 1 : 0, GLOW[h.glowColor] ?? 0);
        fx.needsUpdate = sd.needsUpdate = true;
      }
      for (const k in mesh) {
        mesh[k].count = Math.min(MAX, cnt[k]);
        mesh[k].visible = cnt[k] > 0;
      }
      structure = false;
      lacquer(G, mat.userData.u);
      const t = G.time.t;
      worn.update(this.wearer === undefined ? G.pieces?.hero : this.wearer, Math.max(0, t - last));
      his.update(this.thief && handles.includes(this.thief) ? this.thief : null, Math.max(0, t - last));
      strip(Math.max(0, t - last));
      last = t;
    },
  };
  everyPicture(G, () => {
    // _m: where he stands in this picture, _l: in the last one. Whoever has stood still for two pictures costs nothing
    for (const h of handles)
      if (h._i >= 0 && h._i < MAX && h._q < 2) {
        const at = mesh[h.kind].geometry.attributes;
        if (!h._l) h._l = h._m.slice();
        for (let r = 0; r < 3; r++) {
          const b = at[WAS[r]];
          b.array.set(r ? h._l.subarray(r * 4, r * 4 + 4) : h._l.subarray(0, 4), h._i * 4);
          b.needsUpdate = true;
        }
        {
          const a = h._l,
            b = h._m;
          went(a[3], a[7], a[11], b[3] - a[3], b[7] - a[7], b[11] - a[11], 14);
        }
        h._l.set(h._m);
        h._q++;
      }
  });
  return set;
}
