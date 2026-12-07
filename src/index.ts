import * as optionalStatics from '#lonad/optional/optional';
import type {
  Optional as OptionalUnion,
  SyncOptional as SyncOptionalUnion,
} from '#lonad/optional/optional-core';
import * as resultStatics from '#lonad/result/result';
import type {
  Result as ResultUnion,
  SyncResult as SyncResultUnion,
} from '#lonad/result/result-core';

export type { ErrorJSON } from '#lonad/internal/error-json';
export {
  isNoneError,
  NoneError,
} from '#lonad/internal/none-error';
export { UnwrapError } from '#lonad/internal/unwrap-error';
export type { AsyncOptional } from '#lonad/optional/async-optional';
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
  type LiftOptional,
  type ModeOptional,
  type OptionalLike,
  type OptionalJSON,
  type OptionalMatcher,
  type PresentValue,
  type ValueOf,
} from '#lonad/optional/optional-core';
export type { AsyncResult } from '#lonad/result/async-result';
export type {
  AllErr,
  AllOk,
  ResultCollection,
  ResultPartition,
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
  type ResultMatcher,
} from '#lonad/result/result-core';

/**
 * A value that might be missing: a `Some` holding a value of type `T`, or `None`.
 *
 * @note `Some` can hold any value, `undefined` included. Only `from`, `mapNullable` and `prop` treat `null` and `undefined` as missing.
 * @example
 * const nickname: SyncOptional<string> = from(user.nickname);
 */
export type SyncOptional<T> = SyncOptionalUnion<T>;

/**
 * Any Optional: a `SyncOptional` or an `AsyncOptional`. Every method works on it, and gives you back a `SyncOptional` or an `AsyncOptional` like the one it was called on.
 *
 * @note Use it for a function that takes an Optional and does not care whether it is async. To read the value, `await` it first.
 * @example
 * function nameOf(user: Optional<User>): Optional<string> {
 *   return user.map((found) => found.name);
 * }
 */
export type Optional<T> = OptionalUnion<T>;

/**
 * The outcome of an operation: an `Ok` holding a value of type `T`, an `Err` holding an error of type `E`, or a `Defect` holding the cause of a throw or a rejection.
 *
 * @note A `Defect` is not part of `E`: the error-side methods skip it, and `tapDefect`, `recoverDefect` and `catchDefect` handle it.
 * @example
 * const parsed: SyncResult<number, InvalidAge> = parseAge(input);
 */
export type SyncResult<T, E = unknown> = SyncResultUnion<T, E>;

/**
 * Any Result: a `SyncResult` or an `AsyncResult`. Every method works on it, and gives you back a `SyncResult` or an `AsyncResult` like the one it was called on.
 *
 * @note Use it for a function that takes a Result and does not care whether it is async. To read the value or the error, `await` it first.
 * @example
 * function nameOf<E>(user: Result<User, E>): Result<string, E> {
 *   return user.map((found) => found.name);
 * }
 */
export type Result<T, E = unknown> = ResultUnion<T, E>;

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
 * The functions that create, combine and check Results: `ok`, `err`, `try`, `fromPromise`, `fromNullable`, `all`, `any`, `partition`, `fromJSON` and `isResult`.
 *
 * @note The module namespace behind it cannot be changed: assigning to a member fails.
 * @example
 * Result.fromNullable(input, () => new InvalidArgument('input is missing')); // Result<string, InvalidArgument>
 * Result.try(() => JSON.parse(text)); // Result<unknown, never>
 */
export const Result: typeof resultStatics = resultStatics;
