// Keyboard and mouse: pointer lock mouse look, held movement keys, one shot clicks that also
// repeat while held, hotbar keys and wheel, and the confirm and pause actions.
// Final verified build: input only feeds game.step(); it never touches world or run state itself.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const keys = new Set();
  const state = { yaw: 0, pitch: 0 };
  const buttons = { left: false, right: false };
  const pending = { left: false, right: false };
  let actions = 0;
  let selected = -1;
  let locked = false;

  function lock() {
    if (locked) return;
    const request = canvas.requestPointerLock?.();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  canvas.addEventListener('click', () => lock());
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
  });
  document.addEventListener('mousemove', (event) => {
    if (!locked) return;
    state.yaw -= event.movementX * 0.0022;
    state.pitch -= event.movementY * 0.0022;
    state.pitch = Math.max(-1.38, Math.min(1.38, state.pitch));
  });
  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (/^Digit[1-5]$/.test(event.code)) selected = Number(event.code.slice(5)) - 1;
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    buttons.left = false;
    buttons.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      buttons.left = true;
      pending.left = true;
    } else if (event.button === 2) {
      buttons.right = true;
      pending.right = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) buttons.left = false;
    if (event.button === 2) buttons.right = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const step = event.deltaY > 0 ? 1 : -1;
    selected = ((selected < 0 ? 0 : selected) + step + 5) % 5;
  }, { passive: false });

  return {
    state,
    lock,
    isLocked: () => locked,
    yaw: () => state.yaw,
    pitch: () => state.pitch,
    forward: () => keys.has('KeyW') || keys.has('ArrowUp'),
    backward: () => keys.has('KeyS') || keys.has('ArrowDown'),
    left: () => keys.has('KeyA') || keys.has('ArrowLeft'),
    right: () => keys.has('KeyD') || keys.has('ArrowRight'),
    jump: () => keys.has('Space'),
    dive: () => keys.has('ShiftLeft') || keys.has('ShiftRight'),
    digging: () => buttons.left,
    placing: () => buttons.right,
    takeClicks() {
      const clicks = { dig: pending.left, place: pending.right };
      pending.left = false;
      pending.right = false;
      return clicks;
    },
    takeSelected() {
      const value = selected;
      selected = -1;
      return value;
    },
    takeActions() {
      const value = actions;
      actions = 0;
      return value;
    },
  };
}
