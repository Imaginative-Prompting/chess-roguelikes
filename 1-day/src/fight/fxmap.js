// Fight events -> the effects of src/fx: event, tele, proj, ring, zone, update, dispose. If they could not be built, the fight goes on without them
const hush = { update() {}, end() {} },
  none = () => hush,
  QUIET = { event() {}, update() {}, dispose() {}, tele: none, proj: none, ring: none, zone: none };
export function bindFX(G, root, o) {
  return G.fx?.bindFight?.(root, o) || QUIET;
}
