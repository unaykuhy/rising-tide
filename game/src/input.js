// Keyboard and mouse state, plus the pointer-lock handshake. Nothing here
// knows about the game rules; it only reports what the player is doing.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { dx: 0, dy: 0 };
    this.buttons = new Set();
    this.buttonsPressed = new Set();
    this.wheel = 0;
    this.locked = false;
    this.onLockChange = null;
    this.onKey = null;
    this.sensitivity = 0.0022;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Tab') event.preventDefault();
      if (!this.keys.has(event.code)) this.pressed.add(event.code);
      this.keys.add(event.code);
      if (this.onKey) this.onKey(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.buttons.clear();
    });
    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.locked) return;
      this.buttons.add(event.button);
      this.buttonsPressed.add(event.button);
      event.preventDefault();
    });
    window.addEventListener('mouseup', (event) => {
      this.buttons.delete(event.button);
    });
    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.mouse.dx += event.movementX || 0;
      this.mouse.dy += event.movementY || 0;
    });
    window.addEventListener('wheel', (event) => {
      this.wheel += Math.sign(event.deltaY);
      event.preventDefault();
    }, { passive: false });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        // Losing the pointer (Esc, alt-tab) must not leave a key held down.
        this.keys.clear();
        this.buttons.clear();
        this.mouse.dx = 0;
        this.mouse.dy = 0;
      }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (this.canvas.requestPointerLock) {
      const result = this.canvas.requestPointerLock();
      if (result && result.catch) result.catch(() => {});
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  down(code) {
    return this.keys.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  movement() {
    return {
      forward: this.down('KeyW') || this.down('ArrowUp'),
      back: this.down('KeyS') || this.down('ArrowDown'),
      left: this.down('KeyA') || this.down('ArrowLeft'),
      right: this.down('KeyD') || this.down('ArrowRight'),
      up: this.down('Space'),
      down: this.down('ShiftLeft') || this.down('ShiftRight'),
    };
  }

  takeLook() {
    const dx = this.mouse.dx;
    const dy = this.mouse.dy;
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    return { dx, dy };
  }

  takeButtons() {
    const left = this.buttonsPressed.has(0);
    const right = this.buttonsPressed.has(2);
    this.buttonsPressed.clear();
    return { left, right, heldLeft: this.buttons.has(0) };
  }

  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  endFrame() {
    this.pressed.clear();
  }
}
