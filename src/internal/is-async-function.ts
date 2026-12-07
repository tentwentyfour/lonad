const ASYNC_FUNCTION_TAG = '[object AsyncFunction]';

/**
 * Checks whether a value is an `async` function, without calling it.
 *
 * @param value - The value to check.
 * @returns `true` for an `async` function or arrow function, and for a bound one.
 * @note A skipped callback is never called, so this is the only way to know that its chain is async. A plain function that returns a promise cannot be detected.
 * @internal
 */
export function isAsyncFunction(value: unknown): boolean {
  return Object.prototype.toString.call(value) === ASYNC_FUNCTION_TAG;
}
