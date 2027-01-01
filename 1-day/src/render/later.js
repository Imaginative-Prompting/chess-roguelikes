// A picture the graphics card makes once and for all while the game starts (the grain of the wood, the cracks). Nobody waits for its program: the driver links it while the table is laid,
// then it is painted, and view.compile() waits for all of them (renderer.waits) before the first picture. What it returns can be used at once, it is only empty until then.
import * as THREE from 'three';

export function paintLater(renderer, mesh, rt) {
  const cam = new THREE.Camera(),
    old = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  const linked = renderer.compileAsync(mesh, cam);
  renderer.setRenderTarget(old);
  const paint = () => {
    const now = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(mesh, cam);
    renderer.setRenderTarget(now);
    mesh.material.dispose();
    mesh.geometry.dispose();
  };
  (renderer.waits ||= []).push(linked.then(paint, paint));
  return rt.texture;
}

/** make() makes things that are in the picture at once. Drawn before the driver has their programs they would make the whole game wait (1.5 s on a cold browser): so they stay out of the picture until all of them are linked.
 *  busy(): not even that now (the lid of the box) */
export function shyly(view, make, busy) {
  const scenes = [view.scene, view.fxScene].filter(Boolean),
    old = new Set(),
    l = [];
  for (const s of scenes) s.traverse((o) => old.add(o));
  const r = make();
  if (!view.link) return r;
  for (const s of scenes)
    s.traverse((o) => {
      if (o.material && !old.has(o)) l.push([o, o.layers.mask]);
    });
  for (const [o] of l) o.layers.mask = 0;
  (async () => {
    while (busy?.()) await new Promise((r) => setTimeout(r, 50));
    await Promise.allSettled(l.map(([o]) => view.link(o)));
    for (const [o, m] of l) o.layers.mask = m;
  })();
  return r;
}
