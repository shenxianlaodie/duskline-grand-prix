// Keyboard input: a small state object the game loop reads each frame.
// Arrow keys / WASD drive, Space is the handbrake (drift), P pauses,
// Enter confirms on the title and results screens, R restarts a race.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'brake',
};

export function createInput() {
  const held = { up: false, down: false, left: false, right: false, brake: false };
  const pressed = new Set();
  const state = { held, pressed };

  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (action) {
      held[action] = true;
      pressed.add(action);
      e.preventDefault();
    }
    if (e.code === 'KeyP') pressed.add('pause');
    if (e.code === 'Enter') pressed.add('enter');
    if (e.code === 'KeyR') pressed.add('restart');
    if (e.code === 'Digit1') pressed.add('car1');
    if (e.code === 'Digit2') pressed.add('car2');
    if (e.code === 'Digit3') pressed.add('car3');
    if (e.code === 'Digit4') pressed.add('car4');
    if (e.code === 'KeyT') pressed.add('track');
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) held[action] = false;
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.brake = false;
  });
  return state;
}

// Call once per frame after the game has read the presses.
export function clearPressed(state) {
  state.pressed.clear();
}
