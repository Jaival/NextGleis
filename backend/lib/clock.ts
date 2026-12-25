export type ClockFn = () => number;

let customNow: ClockFn | null = null;

// Resolves `Date.now()` dynamically when no override is installed so test timer
// mocks (e.g. `mock.timers.enable({ apis: ['Date'] })`) keep working.
export function now(): number {
  return customNow ? customNow() : Date.now();
}

export function setClock(fn: ClockFn | null): void {
  customNow = fn;
}
