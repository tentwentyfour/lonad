/**
 * Checks whether a value is `null` or `undefined`.
 *
 * @param value - The value to check.
 * @returns `true` for `null` and `undefined`, `false` for every other value, falsy ones included.
 * @internal
 */
export function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}
