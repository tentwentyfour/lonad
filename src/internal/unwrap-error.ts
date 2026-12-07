/**
 * What `unwrap` and `unwrapErr` throw when the variant holds no value or no error. The error of an `Err` is its `cause`.
 *
 * @note `unwrap` on a `Defect` throws the original cause, not an `UnwrapError`.
 */
export class UnwrapError extends Error {
  override readonly name: string = 'UnwrapError';
}
