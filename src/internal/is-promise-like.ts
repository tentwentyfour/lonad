import { isObjectLike } from './is-object-like.ts';

/**
 * Checks whether a value is a thenable that can be awaited like a promise.
 *
 * @param value - The value to check.
 * @returns `true` when the value is an object or function with a callable `then` method.
 * @note Checks for a callable `then` instead of using `instanceof Promise`, so that thenables from other realms and libraries are recognised too.
 * @internal
 */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  if (!isObjectLike(value)) {
    return false;
  }

  return 'then' in value && typeof value.then === 'function';
}
