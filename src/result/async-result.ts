import {
  installDelegates,
  toPromise,
} from '#lonad/internal/delegate';
import type {
  ResultCore,
  SyncResult,
  UnknownResult,
} from './result-core.ts';

type FulfilledHandler<A> = ((result: UnknownResult) => A | PromiseLike<A>) | null | undefined;
type RejectedHandler<B> = ((reason: unknown) => B | PromiseLike<B>) | null | undefined;
type Settle = (produced: PromiseLike<unknown>) => unknown;

const RESULT_CHAIN_METHODS = [
  'map',
  'mapErr',
  'flatMap',
  'filter',
  'reject',
  'tap',
  'tapErr',
  'tapDefect',
  'recover',
  'recoverIf',
  'orElse',
  'recoverDefect',
  'catchDefect',
  'and',
  'zip',
  'toAsync',
] as const;

const RESULT_TERMINAL_METHODS = [
  'isOkAnd',
  'isErrAnd',
  'unwrap',
  'unwrapErr',
  'unwrapOr',
  'unwrapOrElse',
  'merge',
  'match',
] as const;

export type ResultChainMethod = typeof RESULT_CHAIN_METHODS[number];

export type ResultTerminalMethod = typeof RESULT_TERMINAL_METHODS[number];

/**
 * A Result that is still being computed. Await it to get the `Result`: it never rejects.
 *
 * @note It has the methods of `Result`, with the same signatures: chaining methods return an `AsyncResult` again, terminal methods (`unwrap`, `match`, ...) return a promise of what they return on a `Result`. Only the type guards (`isOk`, `isErr`, `isDefect`) are missing, since they cannot narrow a pending value: `await` it first.
 * @example
 * const result = await fetchUser(id).map((found) => found.name); // Result<string, NotFound>
 * const name = await fetchUser(id).map((found) => found.name).unwrapOr('anonymous'); // string
 */
export interface AsyncResult<T, E = unknown> extends Pick<ResultCore<T, E>, ResultChainMethod | ResultTerminalMethod>, PromiseLike<SyncResult<T, E>> {}

export class PendingResult implements PromiseLike<UnknownResult> {
  readonly #settled: PromiseLike<UnknownResult>;

  /**
   * Wraps a promise of a Result. Its chaining methods are installed by `delegateResultMethods`.
   *
   * @param settled - A promise that resolves to a Result and never rejects.
   * @internal
   */
  constructor(settled: PromiseLike<UnknownResult>) {
    this.#settled = settled;
  }

  /**
   * Resolves to the settled Result, so that an AsyncResult can be awaited.
   *
   * @param onFulfilled - Called with the settled Result.
   * @param onRejected - Never called: an AsyncResult never rejects.
   * @returns A promise of whatever the handlers return.
   */
  then<A = UnknownResult, B = never>(onFulfilled?: FulfilledHandler<A>, onRejected?: RejectedHandler<B>): PromiseLike<A | B> {
    return this.#settled.then(onFulfilled, onRejected);
  }
}

/**
 * Installs the methods of `AsyncResult`: each one waits for the settled Result and calls the same method on it.
 *
 * @param settle - Settles what a chaining method of the settled Result returned into a Result again.
 * @note Terminal methods resolve to what the method of the settled Result returns, and reject with what it throws.
 * @internal
 */
export function delegateResultMethods(settle: Settle): void {
  installDelegates(PendingResult.prototype, RESULT_CHAIN_METHODS, settle);
  installDelegates(PendingResult.prototype, RESULT_TERMINAL_METHODS, toPromise);
}

