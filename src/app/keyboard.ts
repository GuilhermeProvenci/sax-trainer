// Tecla física do computador -> tecla do sax.

// Tecla física do computador -> tecla do sax
export const KEYBOARD = {
  KeyW: 'OCT',
  KeyS: 'L1', KeyD: 'L2', KeyF: 'L3', KeyA: 'BIS', KeyT: 'FRONT_F',
  KeyX: 'G#', KeyC: 'LPC', KeyV: 'LPB', KeyB: 'LPBb',
  Digit1: 'PALM_D', Digit2: 'PALM_Eb', Digit3: 'PALM_F',
  KeyQ: 'SIDE_Bb', KeyE: 'SIDE_C', KeyR: 'SIDE_E',
  KeyJ: 'R1', KeyK: 'R2', KeyL: 'R3',
  KeyN: 'RPEb', KeyM: 'RPC', KeyY: 'ALT_F#', KeyU: 'HIGH_F#',
};
export const LETTERS = Object.fromEntries(Object.entries(KEYBOARD).map(([code, key]) => [key, code.replace(/Key|Digit/, '')]));
