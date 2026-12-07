/**
 * Checks whether a value is an object or a function, the only kinds of values that can carry properties.
 *
 * @param value - The value to check.
 * @returns `true` when the value is a non-null object or a function.
 * @internal
 */
export function isObjectLike(value: unknown): value is object {
  if (value === null) {
    return false;
  }

  return typeof value === 'object' || typeof value === 'function';
}
