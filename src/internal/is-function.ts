/**
 * Checks whether a value is a function.
 *
 * @param value - The value to check.
 * @returns `true` for functions, classes and bound functions.
 * @internal
 */
export function isFunction(value: unknown): value is (...parameters: never[]) => unknown {
  return typeof value === 'function';
}
