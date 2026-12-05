// Input: keyboard and mouse, polled each frame and exposed as a small state object.
// Mouse position is in screen space; the game converts it to world aim.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false, rightDown: false };
  const pressedListeners = [];

  const onKeyDown = (e) => {
    const code = e.code;
    if (isGameKey(code)) e.preventDefault();
    if (!keys.has(code)) {
      for (const fn of pressedListeners) fn(code, e);
    }
    keys.add(code);
  };
  const onKeyUp = (e) => {
    keys.delete(e.code);
  };
  const onMouseMove = (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  };
  const onMouseDown = (e) => {
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) mouse.rightDown = true;
  };
  const onMouseUp = (e) => {
    if (e.button === 0) mouse.down = false;
    if (e.button === 2) mouse.rightDown = false;
  };
  const onBlur = () => {
    keys.clear();
    mouse.down = false;
    mouse.rightDown = false;
  };
  const onContext = (e) => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('contextmenu', onContext);

  return {
    mouse,
    isDown: (code) => keys.has(code),
    anyDown: (...codes) => codes.some((c) => keys.has(c)),
    onPressed(fn) { pressedListeners.push(fn); },
    /** Consume per-frame flight intent. */
    flight() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      const thrust = keys.has('KeyW') || keys.has('ArrowUp');
      const brake = keys.has('KeyS') || keys.has('ArrowDown');
      return {
        thrust,
        brake,
        turn: (right ? 1 : 0) - (left ? 1 : 0),
        scan: keys.has('Space') || mouse.down,
      };
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('contextmenu', onContext);
    },
  };
}

function isGameKey(code) {
  return code === 'Space' || code.startsWith('Arrow') || code === 'Tab';
}
