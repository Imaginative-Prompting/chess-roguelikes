// Silhouettes for the light that falls through a window (play.js). Every one is drawn once, black on white, soft at its edge, in centimetres: x to the right, y DOWN from its own zero
// (the zero is where it stands, or the joint it turns around).   name: { box: [x0, y0, x1, y1], draw(x) }, x = the 2D context
const P = (d) => new Path2D(d),
  fill =
    (...l) =>
    (x) => {
      for (const d of l) x.fill(P(d));
    };
const line = (x, w, d) => {
  x.lineWidth = w;
  x.lineCap = x.lineJoin = 'round';
  x.stroke(P(d));
};
/** half of something turned on a lathe: [[radius, height] ...] */
const lathe = (x, l) => {
  x.beginPath();
  l.forEach(([r, y], i) => (i ? x.lineTo(r, -y) : x.moveTo(r, -y)));
  for (let i = l.length - 1; i >= 0; i--) x.lineTo(-l[i][0], -l[i][1]);
  x.closePath();
  x.fill();
};
const ball = (x, cx, cy, rx, ry = rx) => {
  x.beginPath();
  x.ellipse(cx, cy, rx, ry, 0, 0, 7);
  x.fill();
};
/** shoulders and neck of somebody who sits (below the edge there is more of him: he may get up) */
const bust = (x, w) => {
  x.beginPath();
  x.moveTo(-w, 2);
  x.bezierCurveTo(-w - 1, -21, -w * 0.72, -31, -9, -35);
  x.lineTo(-7.5, -46);
  x.lineTo(7.5, -46);
  x.lineTo(9, -35);
  x.bezierCurveTo(w * 0.72, -31, w + 1, -21, w, 2);
  x.lineTo(w * 0.86, 66);
  x.lineTo(-w * 0.86, 66);
  x.closePath();
  x.fill();
};
const bowler = [
  'M-14.5 0C-16.5 -13 -12.5 -19.5 0 -19.5C12.5 -19.5 16.5 -13 14.5 0Z',
  'M-21 -4.5C-15 -0.5 -8 0 0 0C8 0 15 -0.5 21 -4.5C22.5 -1 17 4 0 4C-17 4 -22.5 -1 -21 -4.5Z',
];

export const SHAPES = {
  // ---- a cat, sitting with its back to us; head and tail live by themselves
  catBody: {
    box: [-70, -176, 70, 8],
    draw: fill(
      'M0 -160C-17 -160 -26 -148 -30 -132C-42 -112 -58 -84 -62 -52C-66 -22 -56 0 -34 2L34 2C56 0 66 -22 62 -52C58 -84 42 -112 30 -132C26 -148 17 -160 0 -160Z',
    ),
  },
  catHead: {
    box: [-48, -84, 48, 20],
    draw: fill(
      'M-36 -14C-40 -28 -38 -40 -32 -48L-35 -75C-25 -71 -15 -64 -9 -57C-3 -59 3 -59 9 -57C15 -64 25 -71 35 -75L32 -48C38 -40 40 -28 36 -14C29 4 15 11 0 11C-15 11 -29 4 -36 -14Z',
    ),
  },
  catTail: {
    box: [-14, -40, 76, 24],
    draw(x) {
      line(x, 17, 'M0 0C22 9 44 6 58 -10');
    },
  },
  catTip: {
    box: [-14, -76, 40, 16],
    draw(x) {
      line(x, 15.5, 'M0 0C10 -12 13 -30 6 -46');
      line(x, 11, 'M6 -46C3 -54 -2 -58 -5 -60');
    },
  },
  // the same cat on its way, and the four times one leg
  catWalk: {
    box: [-120, -150, 122, 6],
    draw(x) {
      x.fill(
        P(
          'M-84 -86C-54 -100 -8 -94 32 -96C48 -98 58 -106 64 -116L62 -142L76 -130L90 -142C95 -130 98 -118 107 -108C110 -99 100 -92 88 -90C82 -80 74 -72 66 -66C62 -52 50 -50 40 -54C4 -46 -36 -50 -60 -48C-78 -46 -92 -62 -84 -86Z',
        ),
      );
      line(x, 12, 'M-82 -80C-104 -94 -110 -124 -98 -146');
    },
  },
  catLeg: {
    box: [-12, -10, 20, 62],
    draw(x) {
      line(x, 13, 'M0 0C2 16 -3 30 0 50');
      line(x, 10, 'M0 51L7 52');
    },
  },
  // ---- what stands on a sill
  pawn: {
    box: [-32, -108, 32, 4],
    draw(x) {
      lathe(x, [
        [24, 0],
        [24, 6],
        [21, 10],
        [21, 13],
        [16, 18],
        [11, 28],
        [8.5, 40],
        [7.5, 54],
        [8, 58],
        [14.5, 61],
        [14.5, 65],
        [8, 68],
      ]);
      ball(x, 0, -82, 15);
    },
  },
  rook: {
    box: [-34, -108, 34, 4],
    draw(x) {
      lathe(x, [
        [27, 0],
        [27, 7],
        [24, 11],
        [24, 14],
        [18, 20],
        [14.5, 32],
        [13, 50],
        [13, 64],
        [19, 68],
        [19, 72],
        [21, 76],
        [21, 88],
      ]);
      for (const u of [-21, -5.5, 10]) x.fillRect(u, -99, 11, 13);
    },
  },
  bishop: {
    box: [-32, -128, 32, 4],
    draw(x) {
      lathe(x, [
        [26, 0],
        [26, 7],
        [22, 11],
        [22, 14],
        [16, 20],
        [11, 34],
        [8.5, 52],
        [8, 64],
        [15, 67],
        [15, 71],
        [9, 73],
        [12.5, 81],
        [13.5, 89],
        [10.5, 100],
        [5, 109],
        [0, 112],
      ]);
      ball(x, 0, -116, 4.6);
      x.save();
      x.globalCompositeOperation = 'source-over';
      x.strokeStyle = '#fff';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(1, -91);
      x.lineTo(11, -105);
      x.stroke();
      x.restore();
    },
  },
  knight: {
    box: [-48, -136, 48, 4],
    draw: fill(
      'M-34 0L-34 -9L-28 -13C-30 -30 -22 -48 -8 -62C-18 -60 -27 -55 -33 -48C-41 -43 -48 -48 -47 -57C-40 -70 -32 -84 -20 -94C-18 -104 -13 -112 -6 -118L-8 -131L5 -120C26 -110 39 -84 36 -46C35 -30 32 -20 30 -13L36 -9L36 0Z',
    ),
  },
  herbs: {
    box: [-44, -112, 44, 4],
    draw(x) {
      x.fill(P('M-20 0L-26 -38L-30 -38L-30 -46L30 -46L30 -38L26 -38L20 0Z'));
      for (const [a, b, r] of [
        [-20, -62, 15],
        [0, -72, 18],
        [19, -60, 15],
        [-8, -88, 13],
        [12, -88, 12],
        [-30, -72, 9],
        [30, -74, 9],
        [2, -102, 8],
      ])
        ball(x, a, b, r, r * 0.8);
    },
  },
  // ---- people in the street, walking to the right. Coat, hat and legs move by themselves
  man: {
    box: [-44, -186, 50, -34],
    draw(x) {
      x.fill(P('M-14 -150C-27 -144 -30 -112 -26 -84C-28 -70 -33 -58 -35 -46L23 -44C21 -62 19 -84 22 -106C23 -126 20 -142 9 -150Z'));
      ball(x, 1, -163, 10, 12.5);
      x.fill(P('M9 -168L15.5 -161L10 -158.5C12 -155 9 -150 3 -150Z'));
      line(x, 11, 'M-6 -138C-6 -122 4 -112 20 -104');
    },
  },
  hat: { box: [-28, -28, 28, 10], draw: fill(...bowler) }, // zero = the middle of its brim
  cane: {
    box: [-8, -10, 18, 108],
    draw(x) {
      line(x, 3.6, 'M0 0L9 102');
      line(x, 3.6, 'M0 0C-1 -6 -6 -6 -6 -1');
    },
  },
  leg: { box: [-14, -10, 26, 70], draw: fill('M-9 -6L9 -6C9 16 6 34 5 53C8 56 17 57 18 61L18 64L-7 64C-8 52 -9 20 -9 -6Z') },
  lady: {
    box: [-54, -182, 48, 4],
    draw(x) {
      x.fill(P('M-7 -142C-15 -134 -12 -114 -11 -106C-24 -84 -40 -44 -46 -2L30 -2C26 -40 16 -84 6 -106C10 -118 13 -132 6 -142Z'));
      ball(x, 0, -152, 9, 11);
      x.fill(P('M-30 -160C-22 -166 -12 -166 -10 -167C-8 -176 8 -177 11 -167C16 -166 24 -164 28 -159C20 -157 -20 -156 -30 -160Z'));
      line(x, 4, 'M-8 -168C-18 -180 -30 -178 -34 -168');
      line(x, 9, 'M-2 -132C4 -118 12 -114 20 -122');
    },
  },
  parasol: {
    box: [-52, -104, 52, 6],
    draw(x) {
      line(x, 3, 'M0 0L0 -92');
      x.fill(
        P(
          'M-46 -62C-40 -90 -20 -99 0 -99C20 -99 40 -90 46 -62C40 -67 32 -67 23 -61C16 -67 7 -67 0 -61C-7 -67 -16 -67 -23 -61C-32 -67 -40 -67 -46 -62Z',
        ),
      );
    },
  },
  dog: {
    box: [-46, -64, 48, 4],
    draw(x) {
      x.fill(
        P(
          'M-32 -42C-10 -47 6 -44 16 -46C20 -56 26 -60 34 -57L46 -50C45 -45 38 -43 34 -42C32 -34 28 -28 22 -25L-22 -25C-33 -25 -37 -34 -32 -42Z',
        ),
      );
      line(x, 5, 'M-33 -40C-41 -44 -43 -52 -41 -58');
      for (const [a, b] of [
        [-26, -33],
        [-17, -13],
        [13, 7],
        [21, 27],
      ])
        line(x, 6.5, `M${a} -28L${b} 0`);
    },
  },
  // somebody with a board under his arm and a king in his hand
  player: {
    box: [-54, -206, 58, -40],
    draw(x) {
      x.fill(P('M-13 -150C-26 -145 -29 -112 -26 -84L-30 -44L22 -44C20 -70 21 -104 21 -118C21 -136 18 -146 9 -150Z'));
      ball(x, 1, -163, 10, 12.5);
      x.fill(P('M9 -167L15 -160L9 -157Z'));
      x.fill(P('M-14 -170C-12 -184 16 -184 16 -171L25 -167L-13 -167Z'));
      x.save();
      x.translate(-12, -98);
      x.rotate(-0.16);
      x.fillRect(-32, -27, 62, 54);
      x.restore();
      line(x, 11, 'M8 -138C16 -126 24 -124 34 -134');
      x.save();
      x.translate(37, -134);
      x.scale(0.36, 0.36);
      lathe(x, [
        [24, -8],
        [24, 6],
        [15, 16],
        [9, 40],
        [9, 72],
        [17, 76],
        [12, 82],
        [18, 104],
        [6, 110],
        [6, 116],
        [0, 117],
      ]);
      x.fillRect(-3, -138, 6, 26);
      x.fillRect(-10, -130, 20, 6);
      x.restore();
    },
  },
  // who has stopped and looks in, his hands against the glass; and how he lifts his hat
  peer: {
    box: [-56, -182, 56, 4],
    draw(x) {
      x.fill(P('M-24 -143C-36 -136 -36 -108 -34 -84L-37 -42L37 -42L34 -84C36 -108 36 -136 24 -143C14 -150 -14 -150 -24 -143Z'));
      ball(x, 0, -164, 11.5, 14);
      for (const s of [-1, 1]) {
        x.save();
        x.scale(s, 1);
        line(x, 12, 'M27 -134C46 -138 44 -152 17 -164');
        x.fill(P('M4 -48L31 -48L28 -4C34 -3 38 -1 38 2L10 2C8 -10 5 -30 4 -48Z'));
        x.restore();
      }
    },
  },
  stand: {
    box: [-56, -182, 56, 4],
    draw(x) {
      x.fill(P('M-24 -143C-36 -136 -36 -108 -34 -84L-37 -42L37 -42L34 -84C36 -108 36 -136 24 -143C14 -150 -14 -150 -24 -143Z'));
      ball(x, 0, -164, 11.5, 14);
      line(x, 12, 'M-29 -134C-38 -118 -39 -100 -36 -82');
      for (const s of [-1, 1]) {
        x.save();
        x.scale(s, 1);
        x.fill(P('M4 -48L31 -48L28 -4C34 -3 38 -1 38 2L10 2C8 -10 5 -30 4 -48Z'));
        x.restore();
      }
    },
  },
  arm: {
    box: [-10, -66, 12, 10],
    draw(x) {
      line(x, 12, 'M0 0L0 -34');
      line(x, 9, 'M0 -34L1 -58');
    },
  },
  // the guard: he is a tower himself
  guard: {
    box: [-54, -246, 76, -34],
    draw(x) {
      x.fill(P('M-30 -150C-40 -140 -40 -100 -36 -80L-42 -42L38 -42L34 -80C38 -104 38 -140 28 -150Z'));
      x.fillRect(-19, -178, 38, 32);
      x.fill(P('M-24 -178L-24 -198L-14 -198L-14 -189L-5 -189L-5 -198L5 -198L5 -189L14 -189L14 -198L24 -198L24 -178Z'));
      line(x, 13, 'M20 -138C30 -124 38 -118 46 -118');
      line(x, 5, 'M47 -40L47 -214');
      x.fill(P('M47 -236L53 -212L41 -212ZM49 -210C64 -212 66 -192 58 -180L49 -190Z'));
    },
  },
  boot: { box: [-20, -10, 34, 70], draw: fill('M-13 -6L13 -6C13 16 10 34 9 50C14 54 26 55 27 60L27 64L-12 64C-13 50 -13 20 -13 -6Z') },
  // ---- an owl, and a small bird by day
  owl: {
    box: [-40, -72, 40, 44],
    draw(x) {
      x.fill(P('M0 -62C-20 -64 -30 -46 -29 -26C-28 -8 -19 1 -12 5L-9 36L9 36L12 5C19 1 28 -8 29 -26C30 -46 20 -64 0 -62Z'));
      for (const s of [-1, 1]) line(x, 7, `M${s * 9} 0L${s * 10} 8`);
    },
  },
  owlHead: {
    box: [-46, -62, 46, 22],
    draw: fill(
      'M-27 -4C-33 -16 -32 -26 -27 -32L-38 -54C-26 -48 -15 -40 -9 -36.5C-3 -35 3 -35 9 -36.5C15 -40 26 -48 38 -54L27 -32C32 -26 33 -16 27 -4C22 8 10 13 0 13C-10 13 -22 8 -27 -4Z',
    ),
  },
  bird: {
    box: [-46, -46, 34, 12],
    draw(x) {
      x.fill(P('M-10 -4C-22 -8 -34 -8 -44 -4L-40 -12C-30 -18 -18 -26 -4 -30C0 -40 14 -42 20 -34L30 -31L20 -27C18 -14 6 -2 -10 -4Z'));
      line(x, 2.4, 'M-4 -4L-3 6');
      line(x, 2.4, 'M4 -6L5 6');
    },
  },
  flying: { box: [-34, -16, 38, 18], draw: fill('M-32 2L-28 -8C-14 -10 0 -10 10 -9C18 -12 26 -8 27 -4L36 -1L26 3C14 9 -6 10 -18 6Z') },
  wing: { box: [-26, -58, 26, 10], draw: fill('M-12 4C-22 -14 -20 -40 -8 -56C4 -46 12 -24 14 4Z') },
  // ---- the hands of a tower clock; zero = the axle, pointing up
  minute: {
    box: [-44, -470, 44, 150],
    draw(x) {
      x.fill(P('M-17 118L-11 -250C-34 -286 -30 -338 0 -462C30 -338 34 -286 11 -250L17 118Z'));
      ball(x, 0, 106, 33);
      ball(x, 0, 0, 34);
    },
  },
  hour: {
    box: [-62, -300, 62, 100],
    draw(x) {
      x.fill(P('M-18 84L-13 -150C-56 -162 -56 -212 0 -292C56 -212 56 -162 13 -150L18 84Z'));
      ball(x, 0, 0, 34);
      ball(x, 0, 78, 24);
    },
  },
  // an iron wheel that turns between the light and the glass
  wheel: {
    box: [-128, -128, 128, 128],
    draw(x) {
      x.beginPath();
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * 6.28318,
          r = i % 4 < 2 ? 122 : 106;
        x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      x.closePath();
      x.fill();
      x.save();
      x.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.28318;
        x.beginPath();
        x.arc(0, 0, 88, a + 0.13, a + 0.917);
        x.arc(0, 0, 34, a + 0.8, a + 0.25, true);
        x.closePath();
        x.fill();
      }
      ball(x, 0, 0, 10);
      x.restore();
    },
  },
  // ---- the pieces that are still missing for the turner's lathe, his block, his tools and himself
  queen: {
    box: [-32, -132, 32, 4],
    draw(x) {
      lathe(x, [
        [27, 0],
        [27, 7],
        [23, 11],
        [23, 15],
        [17, 22],
        [11.5, 38],
        [9, 62],
        [8.5, 80],
        [16.5, 83],
        [16.5, 87],
        [9.5, 90],
        [11, 100],
        [18, 117],
        [14, 112],
        [9, 117],
        [5, 113],
        [0, 118],
      ]);
      ball(x, 0, -122, 4.6);
      for (const u of [-17.5, 17.5]) ball(x, u, -118, 2.8);
    },
  },
  king: {
    box: [-32, -152, 32, 4],
    draw(x) {
      lathe(x, [
        [28, 0],
        [28, 7],
        [24, 11],
        [24, 15],
        [18, 22],
        [12.5, 38],
        [10, 64],
        [9.5, 84],
        [17.5, 87],
        [17.5, 91],
        [10.5, 94],
        [12, 104],
        [18, 120],
        [7, 126],
        [6, 129],
        [0, 129],
      ]);
      x.fillRect(-2.8, -148, 5.6, 22);
      x.fillRect(-9, -142.5, 18, 5.4);
    },
  },
  block: {
    box: [-6, -36, 106, 36],
    draw(x) {
      x.fillRect(0, -28, 100, 56);
    },
  },
  lathe: {
    box: [-176, -76, 178, 104],
    draw(x) {
      // zero = the axle, in the middle between the two centres; the bed below it
      x.fillRect(-160, 38, 322, 13);
      for (const u of [-132, 128]) {
        x.fill(P(`M${u - 8} 50L${u + 8} 50L${u + 20} 102L${u + 8} 102L${u} 66L${u - 8} 102L${u - 20} 102Z`));
      }
      x.fill(P('M-158 40L-158 -26C-158 -34 -122 -34 -118 -24L-118 40Z'));
      x.fillRect(-120, -9, 14, 18);
    },
  },
  tail: {
    box: [-4, -34, 78, 44],
    draw(x) {
      x.fill(P('M14 40L20 -20C22 -26 48 -26 50 -20L56 40Z'));
      x.fill(P('M22 -8L0 -1.5L0 1.5L22 8Z'));
      line(x, 7, 'M52 -2L68 -2M64 -12L70 8');
    },
  }, // it slides on the bed; zero = its point
  turner: {
    box: [-44, -196, 50, 4],
    draw(x) {
      x.fill(P('M-8 -146C-23 -142 -28 -118 -24 -92L-23 -40L-19 -2L-3 -2L0 -42L5 -2L21 -2L18 -44L19 -92C20 -112 19 -134 9 -145Z'));
      line(x, 3, 'M-24 -94C-32 -88 -34 -78 -33 -70');
      ball(x, 4, -163, 12, 14);
      x.fill(P('M14 -169L24 -160L15 -157C17 -146 13 -137 2 -140Z'));
      x.fill(P('M-12 -170C-14 -188 12 -191 18 -175L31 -170L30 -167L15 -167L-11 -165Z'));
    },
  },
  limb: {
    box: [-9, -46, 9, 6],
    draw(x) {
      line(x, 10.5, 'M0 0L0 -40');
    },
  },
  chisel: {
    box: [-8, -66, 8, 8],
    draw(x) {
      line(x, 7.5, 'M0 0L0 -24');
      line(x, 3.8, 'M0 -24L0 -60');
    },
  },
  chip: {
    box: [-9, -9, 9, 9],
    draw(x) {
      x.lineWidth = 3.4;
      x.beginPath();
      x.arc(0, 0, 4.6, 0.4, 5.2);
      x.stroke();
    },
  },
  // ---- those who look on, from the chest up. Zero = the middle of the lower edge
  manA: {
    box: [-36, -84, 36, 70],
    draw(x) {
      bust(x, 31);
      ball(x, 0, -57, 11.5, 14);
      for (const s of [-1, 1]) ball(x, s * 12.4, -56, 2.8, 4.4);
    },
  },
  manB: {
    box: [-36, -98, 36, 70],
    draw(x) {
      bust(x, 30);
      ball(x, 0, -56, 11, 13.5);
      x.save();
      x.translate(0, -66);
      for (const d of bowler) x.fill(P(d));
      x.restore();
    },
  },
  manC: {
    box: [-36, -88, 38, 70],
    draw(x) {
      bust(x, 29);
      ball(x, 0, -56, 11, 13.5);
      x.fill(P('M-14 -62C-14 -76 13 -78 16 -66L25 -62L-13 -59Z'));
      line(x, 2.8, 'M9 -49L22 -46');
      x.fillRect(20, -54, 7, 9);
    },
  },
  manD: {
    box: [-36, -112, 36, 70],
    draw(x) {
      bust(x, 31);
      ball(x, 0, -56, 11, 13.5);
      x.fill(P('M-12 -66L-13.5 -98L13.5 -98L12 -66Z'));
      x.fill(P('M-20 -68.5L20 -68.5L20 -65C10 -62.5 -10 -62.5 -20 -65Z'));
    },
  },
  ladyA: {
    box: [-34, -104, 38, 70],
    draw(x) {
      bust(x, 25);
      ball(x, 0, -54, 9.6, 12);
      x.fill(P('M-28 -63C-14 -58 14 -58 28 -63C22 -68 13 -69 11 -71C9 -80 -9 -80 -11 -71C-13 -69 -22 -68 -28 -63Z'));
      line(x, 4.5, 'M8 -73C14 -80 18 -92 30 -96');
    },
  },
  ladyB: {
    box: [-32, -86, 32, 70],
    draw(x) {
      bust(x, 25);
      ball(x, 0, -54, 10.5, 13);
      ball(x, 0, -71, 7.5, 6.5);
    },
  },
  ladyC: {
    box: [-32, -84, 32, 70],
    draw(x) {
      bust(x, 25);
      ball(x, 0, -56, 17.5, 18);
      ball(x, -10, -44, 9);
      ball(x, 10, -44, 9);
    },
  },
  // ---- his banner on its rope
  pole: {
    box: [-10, -4, 10, 104],
    draw(x) {
      line(x, 4.5, 'M0 0L0 100');
      ball(x, 0, 0, 5.5);
    },
  },
  crest: {
    box: [-34, -34, 34, 34],
    draw(x) {
      x.lineWidth = 5;
      x.beginPath();
      x.moveTo(0, -28);
      x.lineTo(28, 0);
      x.lineTo(0, 28);
      x.lineTo(-28, 0);
      x.closePath();
      x.stroke();
      ball(x, 0, 0, 9);
    },
  },
};
