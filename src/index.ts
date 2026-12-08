import * as optionalStatics from '#lonad/optional/optional';
import type { AsyncOptional } from '#lonad/optional/async-optional';
import type { SyncOptional } from '#lonad/optional/optional-core';
import * as resultStatics from '#lonad/result/result';
import type { AsyncResult } from '#lonad/result/async-result';
import type { SyncResult } from '#lonad/result/result-core';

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
  type Defined,
  type LiftOptional,
  type ModeOptional,
  type OptionalLike,
  type OptionalJSON,
  type OptionalMatcher,
  type PresentValue,
  type SyncOptional,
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
  type ResultMatcher,
  type SyncResult,
} from '#lonad/result/result-core';

/**
 * Any Optional: a `SyncOptional` or an `AsyncOptional`. Every method works on it, and gives you back a `SyncOptional` or an `AsyncOptional` like the one it was called on.
 *
 * @note Use it for a function that takes an Optional and does not care whether it is async. To read the value, `await` it first.
 * @example
 * function nameOf(user: Optional<User>): Optional<string> {
 *   return user.map((found) => found.name);
 * }
 */
export type Optional<T> = SyncOptional<T> | AsyncOptional<T>;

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
