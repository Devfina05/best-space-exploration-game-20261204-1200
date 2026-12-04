// Keyboard and mouse input. The game reads this one object every frame;
// nothing else touches the DOM events directly.

export function createInput(canvas) {
  const input = {
    keys: new Set(), // currently held key codes
    pressed: new Set(), // keys pressed since the last frame was read
    mouse: { x: 0, y: 0, clicked: false, clickedX: 0, clickedY: 0 },
    anyKey: false, // any key pressed since the last frame was read
  };

  const codeOf = (event) => event.code;

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.add(codeOf(event));
      input.anyKey = true;
    }
    input.keys.add(codeOf(event));
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.clicked = true;
    input.mouse.clickedX = input.mouse.x;
    input.mouse.clickedY = input.mouse.y;
  });

  return input;
}

// Read the thrust the player is asking for this frame:
// forward thrust, turning, and braking. Consumes nothing.
export function readFlightControls(input) {
  const keys = input.keys;
  return {
    thrust: keys.has('KeyW') || keys.has('ArrowUp'),
    turnLeft: keys.has('KeyA') || keys.has('ArrowLeft'),
    turnRight: keys.has('KeyD') || keys.has('ArrowRight'),
    brake: keys.has('Space'),
    scan: input.pressed.has('KeyE'),
    mute: input.pressed.has('KeyM'),
    restart: input.pressed.has('KeyR'),
    confirm: input.pressed.has('Enter') || input.pressed.has('Space'),
  };
}

// Clear the edge-triggered presses after a frame has consumed them.
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
  input.anyKey = false;
}

// True while the pointer hovers the rectangle (canvas coordinates).
export function hovering(input, x, y, w, h) {
  return input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
}
