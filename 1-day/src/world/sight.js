// In a room thirty giants stand out there behind the walls, and nobody sees them. Whoever is neither in the picture nor throws his shadow into it is left out of it
// (they were a third of all triangles). Called by the renderer when the camera has its place for this picture: view.before.
import * as THREE from 'three';

export function sight(G) {
  const F = new THREE.Frustum(),
    S = new THREE.Sphere();
  return ({ VP, t, focus, sun, half }) => {
    const P = G.pieces,
      H = P?.set?.heights;
    if (!H || !P.sync) return;
    const room = t > 0.6,
      k = 1 / Math.max(0.08, sun.y),
      sx = -sun.x * k,
      sz = -sun.z * k;
    let turn = false;
    if (room) F.setFromProjectionMatrix(VP);
    for (const h of P.set.handles) {
      let out = false;
      if (room && h.visible) {
        const L = (H[h.kind] || 30) * h.s;
        S.center.set(h.x, h.y + L * 0.5, h.z);
        S.radius = L * 0.62 + 2;
        // the shadow lies on the floor from his foot to where the light goes past the top of his head
        if (!F.intersectsSphere(S)) {
          const x = h.x - focus.x,
            z = h.z - focus.z,
            a = sx * (L + h.y),
            b = sz * (L + h.y),
            q = Math.min(1, Math.max(0, -(x * a + z * b) / (a * a + b * b + 1e-6)));
          out = Math.hypot(x + a * q, z + b * q) > 6 + half * 1.2;
        }
      }
      if (out !== !!h.out) {
        h.out = out;
        turn = true;
      }
    }
    if (turn) P.sync();
  };
}
