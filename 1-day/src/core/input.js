// Keyboard, mouse and controller -> named actions. Everything in the game asks for actions, never for keys.
//   input.pressed('strike')  true in the frame it went down        input.down('strike')  held      input.released('strike')
//   input.move {x,y}   -1..1, y up = away from the camera          input.mouse {x,y} in pixels, .nx .ny in NDC
//   input.aimStick {x,y,active}                                    input.device 'kbm' | 'pad'  (bus: 'input:device')
//   input.nav  {x,y}   one-shot steps for menus (with repeat)      input.glyph('strike') -> {type:'key'|'mouse'|'pad', label}
export const BINDINGS = {
  // fight
  strike: { keys: ['KeyJ'], mouse: 0, pad: ['X'], name: 'Strike' },
  special: { keys: ['KeyK'], mouse: 2, pad: ['Y'], name: 'Special' },
  dash: { keys: ['Space', 'ShiftLeft'], pad: ['A', 'B'], name: 'Dash' },
  army: { keys: ['KeyQ'], pad: ['RB', 'LB'], name: 'Army' },
  brilliant: { keys: ['KeyF'], pad: ['RT'], name: 'Brilliant move' },
  listen: { keys: ['KeyE'], pad: ['LT'], name: 'Listen' },
  // board + menus
  confirm: { keys: ['Enter', 'Space', 'NumpadEnter'], mouse: 0, pad: ['A'], name: 'Choose' },
  back: { keys: ['Escape', 'Backspace'], pad: ['B'], name: 'Back' },
  threats: { keys: ['Tab', 'KeyE'], pad: ['LT', 'X'], name: 'Show cover' },
  pause: { keys: ['Escape', 'KeyP'], pad: ['START'], name: 'Pause' },
  tabLeft: { keys: ['KeyQ'], pad: ['LB'], name: 'Previous' },
  tabRight: { keys: ['KeyE'], pad: ['RB'], name: 'Next' },
};
const PAD_IDX = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};
const KEY_LABEL = { Space: 'Space', ShiftLeft: 'Shift', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫' };
const DEAD = 0.18;

export function createInput(bus, el) {
  const keys = new Set(),
    keysHit = new Set(),
    keysUp = new Set();
  const mb = new Set(),
    mbHit = new Set(),
    mbUp = new Set();
  const padNow = new Set(),
    padHit = new Set(),
    padUp = new Set();
  const swallowed = new Set();
  let navT = 0,
    navX = 0,
    navY = 0;
  let anyHit = false;
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, moved: false, wheel: 0, inside: true };
  let mouseDX = 0,
    mouseT = 0; // how much the mouse has moved lately: a table that trembles is nobody's hand

  const setDevice = (d) => {
    if (input.device !== d) {
      input.device = d;
      document.documentElement.dataset.device = d;
      bus.emit('input:device', { device: d });
    }
  };

  addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    }
    if (e.repeat || (e.metaKey && e.key !== 'Meta')) return; // a Mac never tells you that a key was let go while the command key was down: he would run on by himself
    keys.add(e.code);
    keysHit.add(e.code);
    if (!e.metaKey && !e.ctrlKey && !e.altKey) anyHit = true;
    setDevice('kbm');
  });
  addEventListener('keyup', (e) => {
    if (e.key === 'Meta') {
      for (const k of keys) keysUp.add(k);
      keys.clear();
    }
    keys.delete(e.code);
    keysUp.add(e.code);
  });
  addEventListener('blur', () => {
    keys.clear();
    mb.clear();
    bus.emit('input:away', { why: 'blur' });
  });
  addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      mb.clear();
      bus.emit('input:away', { why: 'hidden' });
    }
  });
  addEventListener('gamepaddisconnected', () => {
    if (input.device === 'pad') bus.emit('input:away', { why: 'pad' });
  });
  const press = (e) => {
    mb.add(e.button);
    mbHit.add(e.button);
    anyHit = true;
    track(e);
    setDevice('kbm');
  };
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.isPrimary) press(e);
  });
  addEventListener('pointerup', (e) => {
    mb.delete(e.button);
    mbUp.add(e.button);
    if (!e.buttons) {
      for (const i of mb) mbUp.add(i);
      mb.clear();
    }
  }); // (the last one: nothing is held any more)
  const track = (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    const w = innerWidth,
      h = innerHeight;
    mouse.nx = (e.clientX / w) * 2 - 1;
    mouse.ny = 1 - (e.clientY / h) * 2;
  };
  addEventListener('pointermove', (e) => {
    if (e.button >= 0) {
      if (e.buttons & [1, 4, 2, 8, 16][e.button]) press(e);
      else {
        mb.delete(e.button);
        mbUp.add(e.button);
      }
    } // two buttons at once: a browser tells the second one, and the first of them let go, only as a "move" with a button in it (notes/tests/chord.mjs)
    const t = performance.now();
    mouseDX = mouseDX * Math.exp((mouseT - t) / 250) + Math.abs(e.movementX) + Math.abs(e.movementY);
    mouseT = t;
    track(e);
    mouse.moved = true;
    if (mouseDX > 6) {
      setDevice('kbm');
      mouseDX = 0;
    }
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) e.preventDefault();
      else mouse.wheel += Math.sign(e.deltaY);
    },
    { passive: false },
  );
  addEventListener('gesturestart', (e) => e.preventDefault()); // two fingers on a trackpad don't zoom the page

  // The whole screen for the game (settings). While it lasts Esc stays ours where a browser allows it; elsewhere Esc leaves the full screen, and whoever does that in the middle of a fight means: stop
  const D = document,
    E = D.documentElement;
  let mine = false;
  const at = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
  const turned = () => {
    const on = at();
    keys.clear();
    if (on) navigator.keyboard?.lock?.(['Escape'])?.catch?.(() => {});
    else {
      navigator.keyboard?.unlock?.();
      if (!mine) bus.emit('input:away', { why: 'full' });
    }
    mine = false;
    bus.emit('input:full', { on });
  };
  D.addEventListener('fullscreenchange', turned);
  D.addEventListener('webkitfullscreenchange', turned);
  const full = {
    get can() {
      return !!(D.fullscreenEnabled || D.webkitFullscreenEnabled);
    },
    get on() {
      return at();
    },
    set(v) {
      if (v === at()) return;
      try {
        if (v) (E.requestFullscreen || E.webkitRequestFullscreen).call(E, { navigationUI: 'hide' })?.catch?.(() => {});
        else {
          mine = true;
          (D.exitFullscreen || D.webkitExitFullscreen).call(D)?.catch?.(() => {});
        }
      } catch {
        /* then it stays a window */
      }
    },
  };

  const has = (set, names) => {
    for (const n of names) if (set.has(n)) return true;
    return false;
  };

  const input = {
    device: 'kbm',
    move: { x: 0, y: 0 },
    aimStick: { x: 0, y: 0, active: false },
    mouse,
    nav: { x: 0, y: 0 },
    any: false,
    pad: null,
    enabled: true,
    full,
    bindings: BINDINGS,
    // virtual input (demo, tests): input.fake = {down:Set, hit:Set, move:{x,y}, aim:{x,y}}
    pressed(a) {
      const b = BINDINGS[a];
      return !!b && !swallowed.has(a) && (has(keysHit, b.keys) || (b.mouse !== undefined && mbHit.has(b.mouse)) || has(padHit, b.pad));
    },
    down(a) {
      const b = BINDINGS[a];
      return !!b && !swallowed.has(a) && (has(keys, b.keys) || (b.mouse !== undefined && mb.has(b.mouse)) || has(padNow, b.pad));
    },
    released(a) {
      const b = BINDINGS[a];
      return !!b && (has(keysUp, b.keys) || (b.mouse !== undefined && mbUp.has(b.mouse)) || has(padUp, b.pad));
    },
    // after a menu took the click, the thing below shall not take it too
    swallow() {
      keysHit.clear();
      mbHit.clear();
      padHit.clear();
      anyHit = false;
      for (const a in BINDINGS) if (this.down(a)) swallowed.add(a);
    },
    key: (code) => keys.has(code),
    keyHit: (code) => keysHit.has(code),
    button: (i) => mb.has(i),
    buttonHit: (i) => mbHit.has(i), // 0 left, 2 right (board/carry.js, chalk.js)
    // mouse only used as pointer over UI: UI calls this from pointerdown on its own elements
    eatMouse() {
      mbHit.clear();
      mb.clear();
    },
    glyph(a, device = this.device) {
      const b = BINDINGS[a];
      if (!b) return { type: 'key', label: '?' };
      if (device === 'pad') return { type: 'pad', label: b.pad[0] };
      if (b.mouse !== undefined && a !== 'confirm') return { type: 'mouse', label: ['LMB', 'MMB', 'RMB'][b.mouse] };
      if (b.mouse !== undefined) return { type: 'mouse', label: 'LMB' };
      const k = b.keys[0];
      return { type: 'key', label: KEY_LABEL[k] || k.replace(/^Key|^Digit/, '') };
    },
    rumble(strong = 0.5, weak = 0.5, ms = 120) {
      const act = input.pad?.vibrationActuator;
      if (act && input.vibration !== false)
        act
          .playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })
          .catch?.(() => {});
    },
    // call once at the start of a frame
    update(rdt) {
      // controller
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let pad = null;
      for (const p of pads) if (p && p.connected && (!pad || p.timestamp > pad.timestamp)) pad = p;
      input.pad = pad;
      let lx = 0,
        ly = 0,
        rx = 0,
        ry = 0;
      if (pad) {
        for (const n in PAD_IDX) {
          const b = pad.buttons[PAD_IDX[n]];
          const on = !!b && (b.pressed || b.value > 0.4);
          if (on && !padNow.has(n)) {
            padNow.add(n);
            padHit.add(n);
            anyHit = true;
            setDevice('pad');
          } else if (!on && padNow.has(n)) {
            padNow.delete(n);
            padUp.add(n);
          }
        }
        lx = pad.axes[0] || 0;
        ly = -(pad.axes[1] || 0);
        rx = pad.axes[2] || 0;
        ry = -(pad.axes[3] || 0);
        const lm = Math.hypot(lx, ly),
          rm = Math.hypot(rx, ry);
        if (lm < DEAD) lx = ly = 0;
        else {
          const k = Math.min(1, (lm - DEAD) / (0.95 - DEAD)) / lm;
          lx *= k;
          ly *= k;
          if (lm > 0.4) setDevice('pad');
        }
        if (rm < 0.28) rx = ry = 0;
        else {
          rx /= rm;
          ry /= rm;
          setDevice('pad');
        }
      } else if (padNow.size) padNow.clear();
      // movement
      let x = 0,
        y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
      if (x && y) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      if (Math.abs(lx) + Math.abs(ly) > 0) {
        x = lx;
        y = ly;
      }
      input.move.x = x;
      input.move.y = y;
      input.aimStick.x = rx;
      input.aimStick.y = ry;
      input.aimStick.active = !!(rx || ry);
      // menu steps
      let nx = 0,
        ny = 0;
      const tap = (a, b) => (keysHit.has(a) || keysHit.has(b) ? 1 : 0); // a quick tap between two frames counts too
      const dx =
        (padNow.has('RIGHT') ? 1 : 0) - (padNow.has('LEFT') ? 1 : 0) ||
        (Math.abs(x) > 0.55 ? Math.sign(x) : 0) ||
        tap('KeyD', 'ArrowRight') - tap('KeyA', 'ArrowLeft');
      const dy =
        (padNow.has('UP') ? 1 : 0) - (padNow.has('DOWN') ? 1 : 0) ||
        (Math.abs(y) > 0.55 ? Math.sign(y) : 0) ||
        tap('KeyW', 'ArrowUp') - tap('KeyS', 'ArrowDown');
      if (dx !== navX || dy !== navY) {
        nx = dx !== navX ? dx : 0;
        ny = dy !== navY ? dy : 0;
        navT = 0.38;
      } else if (dx || dy) {
        navT -= rdt;
        if (navT <= 0) {
          nx = dx;
          ny = dy;
          navT = 0.13;
        }
      }
      navX = dx;
      navY = dy;
      input.nav.x = nx;
      input.nav.y = ny;
      input.any = anyHit;
      for (const a of [...swallowed]) {
        const b = BINDINGS[a];
        if (!(has(keys, b.keys) || (b.mouse !== undefined && mb.has(b.mouse)) || has(padNow, b.pad))) swallowed.delete(a);
      }
    },
    // call once at the end of a frame
    endFrame() {
      keysHit.clear();
      keysUp.clear();
      mbHit.clear();
      mbUp.clear();
      padHit.clear();
      padUp.clear();
      mouse.moved = false;
      mouse.wheel = 0;
      anyHit = false;
    },
  };
  document.documentElement.dataset.device = 'kbm';
  return input;
}
