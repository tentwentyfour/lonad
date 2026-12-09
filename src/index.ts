import * as optionalStatics from '#lonad/optional/optional';
import type {
  None,
  Some,
} from '#lonad/optional/optional-core';
import * as resultStatics from '#lonad/result/result';
import type { AsyncResult } from '#lonad/result/async-result';
import type { SyncResult } from '#lonad/result/result-core';

export type { ErrorJSON } from '#lonad/internal/error-json';
export {
  isNoneError,
  NoneError,
} from '#lonad/internal/none-error';
export { UnwrapError } from '#lonad/internal/unwrap-error';
export type {
  AllValues,
  OptionalCollection,
} from '#lonad/optional/optional';
export {
  from,
  none,
  None,
  some,
  Some,
  type Defined,
  type OptionalLike,
  type OptionalJSON,
  type OptionalMatcher,
  type PresentValue,
  type PromiseInOptional,
  type ValueOf,
} from '#lonad/optional/optional-core';
export type { AsyncResult } from '#lonad/result/async-result';
export type {
  AllErr,
  AllOk,
  ResultCollection,
  ResultPartition,
  ValidateErr,
} from '#lonad/result/result';
export {
  Defect,
  err,
  Err,
  ok,
  Ok,
  type ErrOf,
  type LiftResult,
  type ModeResult,
  type OkOf,
  type ResultJSON,
  type ResultLike,
  type ResultInTap,
  type ResultMatcher,
  type SyncResult,
} from '#lonad/result/result-core';

/**
 * A value that might be missing: a `Some` holding a value of type `T`, or `None`.
 *
 * @note `Some` can hold any value, `null` and `undefined` included. `from`, `Optional.when` and `prop` treat `undefined` as missing and give `None`. An Optional is always synchronous: for async work, await first or use a Result.
 * @example
 * function nameOf(user: Optional<User>): Optional<string> {
 *   return user.map((found) => found.name);
 * }
 */
export type Optional<T> = Some<T> | None;

/**
 * Any Result: a `SyncResult` or an `AsyncResult`. Every method works on it, and gives you back a `SyncResult` or an `AsyncResult` like the one it was called on.
 *
 * @note Use it for a function that takes a Result and does not care whether it is async. To read the value or the error, `await` it first.
 * @example
 * function nameOf<E>(user: Result<User, E>): Result<string, E> {
 *   return user.map((found) => found.name);
 * }
 */
export type Result<T, E = unknown> = SyncResult<T, E> | AsyncResult<T, E>;

/**
 * The functions that create, combine and check Optionals: `some`, `none`, `from`, `fromResult`, `when`, `all`, `first`, `values`, `fromJSON` and `isOptional`.
 *
 * @note The module namespace behind it cannot be changed: assigning to a member fails.
 * @example
 * Optional.from(user.nickname); // Optional<string>
 * Optional.all([from(a), from(b)]); // Optional<[A, B]>
 */
export const Optional: typeof optionalStatics = optionalStatics;

/**
 * The functions that create, combine and check Results: `ok`, `err`, `try`, `fromPromise`, `fromNullable`, `all`, `any`, `validate`, `partition`, `fromJSON` and `isResult`.
 *
 * @note The module namespace behind it cannot be changed: assigning to a member fails.
 * @example
 * Result.fromNullable(input, () => new InvalidArgument('input is missing')); // Result<string, InvalidArgument>
 * Result.try(() => JSON.parse(text)); // Result<unknown, never>
 */
export const Result: typeof resultStatics = resultStatics;
