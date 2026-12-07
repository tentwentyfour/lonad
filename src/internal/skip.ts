import { isAsyncFunction } from './is-async-function.ts';
import { isPending } from './settled.ts';

type Settle = (produced: PromiseLike<unknown>) => unknown;

/**
 * Returns a settled value whose callbacks were skipped, as a pending value when one of them is known to be async.
 *
 * @param settled - The settled value to return.
 * @param inputs - The skipped callbacks or alternatives.
 * @param settle - Wraps a promise of the settled value into its pending class.
 * @returns The settled value, or its pending form when an input is an `async` function or a promise.
 * @note The types make a chain async when a callback returns a promise, even when the callback is skipped. An `async` function is recognisable without calling it, so its chain is made pending, and terminal methods like `unwrap` then return a promise as the types say.
 * @internal
 */
export function skip(settled: object, inputs: readonly unknown[], settle: Settle): unknown {
  const isAsync = inputs.some((input) => isAsyncFunction(input) || isPending(input));

  return isAsync
    ? settle(Promise.resolve(settled))
    : settled;
}
