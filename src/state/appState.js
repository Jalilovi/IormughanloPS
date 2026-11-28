// Tiny shared state. Views never change it directly: use setState().
const state = { lang: 'en', route: 'home' };
const listeners = new Set();

export const getState = () => state;

export function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
}
