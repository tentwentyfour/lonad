import { isObjectLike } from './is-object-like.ts';
import { isPromiseLike } from './is-promise-like.ts';

type FulfilledHandler = ((value: unknown) => unknown) | null | undefined;
type RejectedHandler = ((reason: unknown) => unknown) | null | undefined;

export const SETTLED_BRAND: unique symbol = Symbol.for('lonad.settled');

/**
 * Makes every instance of a class awaitable: awaiting an instance resolves to a non-awaitable copy of it.
 *
 * @param prototype - The prototype of the settled class (a Result or Optional variant).
 * @note A settled value has to behave like its async counterpart whenever the types say so: `Err#map` skips its callback, so it cannot know whether the callback was async, and returns the same `Err` for both cases. The copy has its own `then` set to `undefined`, so promise resolution stops at it instead of looping.
 * @internal
 */
export function makeSettledAwaitable(prototype: object): void {
  Object.defineProperty(prototype, SETTLED_BRAND, {
    value: true,
  });
  Object.defineProperty(prototype, 'then', {
    value: resolveSettled,
  });
}

/**
 * Checks whether a value is a settled lonad value (a Result or Optional variant), as opposed to a pending promise-like.
 *
 * @param value - The value to check.
 * @returns `true` when the value carries the settled brand.
 * @internal
 */
export function isSettled(value: unknown): boolean {
  return isObjectLike(value) && SETTLED_BRAND in value;
}

/**
 * Checks whether a value is still pending: a promise-like that is not a settled lonad value.
 *
 * @param value - The value to check.
 * @returns `true` when the value has to be awaited before its outcome is known.
 * @internal
 */
export function isPending(value: unknown): value is PromiseLike<unknown> {
  return isPromiseLike(value) && !isSettled(value);
}

/**
 * Builds a frozen copy of a settled value that is not awaitable itself.
 *
 * @param settled - The settled value to copy.
 * @returns A copy with the same prototype and fields, and an own `then` set to `undefined`.
 */
function buildPlainCopy(settled: object): object {
  const copy = {};

  Object.setPrototypeOf(copy, Reflect.getPrototypeOf(settled));
  Object.defineProperties(copy, Object.getOwnPropertyDescriptors(settled));
  Object.defineProperty(copy, 'then', {
    value: undefined,
  });

  return Object.freeze(copy);
}

/**
 * Resolves a settled value to its plain copy, following the `PromiseLike#then` contract.
 *
 * @param this - The settled value being awaited.
 * @param onFulfilled - Called with the plain copy.
 * @param onRejected - Never called: a settled value never rejects.
 * @returns A promise of whatever the handlers return.
 */
function resolveSettled(this: object, onFulfilled?: FulfilledHandler, onRejected?: RejectedHandler): Promise<unknown> {
  return Promise.resolve(buildPlainCopy(this)).then(onFulfilled, onRejected);
}
