import {
  installDelegates,
  toPromise,
} from '#lonad/internal/delegate';
import type {
  OptionalCore,
  SyncOptional,
  UnknownOptional,
} from './optional-core.ts';

type FulfilledHandler<A> = ((optional: UnknownOptional) => A | PromiseLike<A>) | null | undefined;
type RejectedHandler<B> = ((reason: unknown) => B | PromiseLike<B>) | null | undefined;
type Settle = (produced: PromiseLike<unknown>) => unknown;

const OPTIONAL_CHAIN_METHODS = [
  'map',
  'mapNullable',
  'flatMap',
  'filter',
  'reject',
  'tap',
  'or',
  'orElse',
  'and',
  'zip',
  'xor',
  'prop',
  'toAsync',
] as const;

const OPTIONAL_RESULT_METHODS = [
  'okOr',
  'okOrElse',
] as const;

const OPTIONAL_TERMINAL_METHODS = [
  'isSomeAnd',
  'unwrap',
  'unwrapOr',
  'unwrapOrElse',
  'toNullable',
  'toUndefined',
  'match',
] as const;

export type OptionalChainMethod = typeof OPTIONAL_CHAIN_METHODS[number] | typeof OPTIONAL_RESULT_METHODS[number];

export type OptionalTerminalMethod = typeof OPTIONAL_TERMINAL_METHODS[number];

/**
 * An Optional that is still being computed. Await it to get the `Optional`.
 *
 * @note It has the methods of `Optional`, with the same signatures: chaining methods return an `AsyncOptional` again (`okOr` and `okOrElse` return an `AsyncResult`), terminal methods (`unwrap`, `match`, ...) return a promise of what they return on an `Optional`. Only the type guards (`isSome`, `isNone`) are missing, since they cannot narrow a pending value: `await` it first. It rejects when a callback of the chain threw or rejected; `okOr` and `okOrElse` turn that into a `Defect`.
 * @example
 * const city = await from(user.address).mapNullable(lookupCity).prop('name'); // Optional<string>
 * const name = await from(user.address).mapNullable(lookupCity).prop('name').unwrapOr('unknown'); // string
 */
export interface AsyncOptional<T> extends Pick<OptionalCore<T>, OptionalChainMethod | OptionalTerminalMethod>, PromiseLike<SyncOptional<T>> {}

export class PendingOptional implements PromiseLike<UnknownOptional> {
  readonly #settled: PromiseLike<UnknownOptional>;

  /**
   * Wraps a promise of an Optional. Its chaining methods are installed by `delegateOptionalMethods`.
   *
   * @param settled - A promise that resolves to an Optional. It rejects when a callback of the chain threw or rejected.
   * @internal
   */
  constructor(settled: PromiseLike<UnknownOptional>) {
    this.#settled = settled;
  }

  /**
   * Resolves to the settled Optional, so that an AsyncOptional can be awaited.
   *
   * @param onFulfilled - Called with the settled Optional.
   * @param onRejected - Called when a callback of the chain threw or rejected.
   * @returns A promise of whatever the handlers return.
   */
  then<A = UnknownOptional, B = never>(onFulfilled?: FulfilledHandler<A>, onRejected?: RejectedHandler<B>): PromiseLike<A | B> {
    return this.#settled.then(onFulfilled, onRejected);
  }
}

/**
 * Installs the chaining methods of `AsyncOptional`: each one waits for the settled Optional and calls the same method on it.
 *
 * @param settleOptional - Settles what an Optional-returning method returned into an Optional again.
 * @param settleResult - Settles what `okOr` and `okOrElse` returned into a Result, turning a rejection into a `Defect`.
 * @note Terminal methods resolve to what the method of the settled Optional returns, and reject with what it throws.
 * @internal
 */
export function delegateOptionalMethods(settleOptional: Settle, settleResult: Settle): void {
  installDelegates(PendingOptional.prototype, OPTIONAL_CHAIN_METHODS, settleOptional);
  installDelegates(PendingOptional.prototype, OPTIONAL_RESULT_METHODS, settleResult);
  installDelegates(PendingOptional.prototype, OPTIONAL_TERMINAL_METHODS, toPromise);
}

