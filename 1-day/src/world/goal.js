// What a pawn walks towards. Straight ahead of him, on the last row, a crown of gold lies in the marble: rubbed and faint while he is far away, brighter with every step.
// Whoever stands one step before it sees her already: a queen of light on the square, and she waits. Nobody has to know the rules of chess for that.
import * as THREE from 'three';
import { sqX, sqZ, damp } from '../core/math.js';

const OFF = new Set(['boot', 'title', 'menu', 'box', 'gameover', 'victory', 'rewind']),
  ROOM = new Set(['pushin', 'fight', 'reward', 'pushout']),
  N = 3;
export function createGoal(G) {
  const u = { value: Array.from({ length: N }, () => new THREE.Vector4(-9, 0, 0, 0)) },
    slot = u.value.map(() => ({ c: -1, k: 0, to: 0, w: 0 }));
  let t = 0,
    her = null,
    col = -1,
    flare = 0;
  G.bus?.on?.('form:changed', (e) => {
    if (e.why === 'promotion') flare = 1;
  });
  return {
    u,
    update(dt) {
      t += dt;
      const h = G.pieces?.hero,
        on = !!h && h.sq != null && !!G.run && !OFF.has(G.flow?.name),
        pawn = on && h.kind === 'p',
        r = pawn ? h.sq >> 3 : 0,
        f = pawn ? h.sq & 7 : 0,
        left = 7 - r;
      flare = Math.max(0, flare - dt * 0.9);
      // which squares: straight ahead; and in the end also those he can reach by taking somebody
      const want = new Map();
      if (pawn && left > 0) {
        want.set(f, left);
        if (left === 1) for (const m of G.board?.moves || []) if (m.promo) want.set(m.to & 7, 1);
      }
      for (const s of slot) s.to = want.has(s.c) ? 1 : 0;
      for (const [c, w] of want) {
        let s = slot.find((q) => q.c === c);
        if (!s) {
          s = slot.find((q) => q.k < 0.01 && !q.to);
          if (!s) continue;
          s.c = c;
          s.k = 0;
        }
        s.to = 1;
        s.w = w;
      }
      const ex = G.view.look?.exposure || 1;
      slot.forEach((s, i) => {
        s.k = s.to ? Math.min(1, s.k + dt / 1.6) : Math.max(0, s.k - dt / (flare > 0 ? 1.1 : 0.5));
        const near = 1 - (Math.max(1, s.w) - 1) / 5,
          breath = 0.8 + 0.2 * Math.sin(t * (1.1 + 1.5 * near) + i);
        u.value[i].set(s.c, s.k * (0.45 + 0.55 * near), ((0.05 + 0.62 * near * near * near) * breath * (1 + 5 * flare)) / ex, 0);
      });
      // she: only where nobody stands. She stays until he has become her
      const up =
          pawn &&
          !ROOM.has(G.flow?.name) /* she is forty metres tall: nobody fights inside her foot */ &&
          !(G.view.modeT > 0.01) &&
          ((left === 1 && !G.pieces.at(h.sq + 8)) || (left === 0 && col === f)),
        blind = G.run?.blindfold;
      if (up && !her && G.fx?.H) {
        col = f;
        let gone = false;
        her = G.fx.H.add('q', {
          x: sqX(h.sq | 56),
          y: 0.1,
          z: sqZ(h.sq | 56),
          h: 44,
          col: [2.1, 1.16, 0.33],
          a: 0,
          cut: 0,
          step: (g, T, d) => {
            if (g.leave) {
              g.out = Math.min(1, g.out + d / 0.8);
              g.a = Math.max(0, g.a - d * 0.8);
              return g.out < 1;
            }
            g.cut = Math.min(1, g.cut + d / 1.5);
            g.a = damp(g.a, ((blind ? 0.34 : 0.62) * (0.85 + 0.15 * Math.sin(T * 2.1))) / Math.max(0.6, ex), 4, d);
            g.ry = Math.sin(T * 0.4) * 0.12;
            return !gone;
          },
        });
      } else if (!up && her) {
        her.leave = true;
        her = null;
        if (!pawn || left > 1) col = -1;
      }
    },
  };
}

/** in the floor of the board, after the brass and before the light. cell, f (place within the square 0..1), px (metres per pixel), wipe (where hands and cloths have been), inlay */
export const CROWN = /* glsl */ `
  for ( int i = 0; i < ${N}; i ++ ) { vec4 cr = uCrown[ i ]; if ( cr.y < 0.004 || abs( cr.x - cell.x ) > 0.5 || cell.y > 0.5 ) continue;
    vec2 p = vec2( f.x - 0.5, 0.5 - f.y ) * vec2( 30.0 ) / 8.6; float ax = abs( p.x ), aw = max( px / 8.6, 0.004 );                                        // one unit = half the width of the crown
    float top = ax < 0.42 ? 0.60 - ax * 1.48 : ( ax - 0.42 ) * 0.72 - 0.022, body = max( max( - 0.30 - p.y, ( ax - 0.70 - ( p.y + 0.30 ) * 0.36 ) * 0.94 ), ( p.y - top ) * ( ax < 0.42 ? 0.56 : 0.81 ) );
    float band = max( ax - 0.72, abs( p.y + 0.50 ) - 0.085 ), ball = min( length( p - vec2( 0.0, 0.74 ) ) - 0.115, length( vec2( ax, p.y ) - vec2( 1.0, 0.52 ) ) - 0.10 ), d = min( min( body, band ), ball );
    float old = uAge * smoothstep( 0.42, 0.80, wipe + 0.25 * rnd.y ) * 0.75, in1 = ( 1.0 - smoothstep( - aw * 0.6, aw * 0.6, d ) ) * ( 1.0 - inlay ), cut = 1.0 - smoothstep( 0.0, 0.018 + aw, abs( d - 0.012 ) ), line = ( 1.0 - smoothstep( 0.006, 0.016 + aw * 0.7, abs( body + 0.085 ) ) ) * step( body, 0.0 ) * ( 1.0 - smoothstep( 0.02, 0.12, aw ) );
    float seep = smoothstep( 0.0, 0.25, cr.y * 1.25 - ( wipe - 0.30 ) * 0.8 ), g = in1 * seep * ( 1.0 - old ) * ( 1.0 - 0.75 * line );
    // on white marble gold is lost: there it lies in a bed of dark stone that shows as a line around it, and is redder
    float bed = light ? ( 1.0 - smoothstep( 0.050, 0.064 + aw, d ) ) * ( 1.0 - in1 ) * seep * ( 1.0 - inlay ) * min( 1.0, cr.y * 1.15 ) : 0.0; s.col = mix( s.col, vec3( 0.030, 0.034, 0.028 ), bed * 0.90 ); s.rough = mix( s.rough, 0.22, bed );
    s.col *= 1.0 - 0.60 * max( cut * ( 1.0 - in1 ), in1 * 0.5 ) * seep; s.col = mix( s.col, light ? vec3( 0.86, 0.50, 0.13 ) : vec3( 0.96, 0.66, 0.26 ), g ); s.rough = mix( s.rough, 0.24, g ); sMetal = max( sMetal, g * ( light ? 0.60 : 1.0 ) ); nn = mix( nn, vec2( 0.0 ), g );
    sEmi += vec3( 1.0, 0.60, 0.20 ) * cr.z * ( g * 0.9 + 0.22 * exp( - max( d, 0.0 ) * 5.0 ) * seep );
  }`;
