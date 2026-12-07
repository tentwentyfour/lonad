/**
 * The error of the `Err` that a `None` becomes when a Result method or static receives it. Check for it with `isNoneError`.
 */
export class NoneError extends Error {
  override readonly name: string = 'NoneError';

  /**
   * Creates the error of the `Err` that a `None` becomes when a Result method receives it.
   *
   * @param message - Optional: the message.
   */
  constructor(message = 'Expected a Some, got None') {
    super(message);
  }
}

/**
 * Checks whether a value is a `NoneError`, for example to recover from it with `recoverIf`.
 *
 * @param value - The value to check.
 * @returns `true` for a `NoneError`.
 * @example
 * ok(id).flatMap((found) => from(cache.get(found))).recoverIf(isNoneError, () => DEFAULT);
 */
export function isNoneError(value: unknown): value is NoneError {
  return value instanceof NoneError;
}
