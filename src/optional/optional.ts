import {
  type Collection,
  combineMembers,
  listMembers,
  type MemberOf,
  reshape,
} from '#lonad/internal/collection';
import { isFunction } from '#lonad/internal/is-function';
import { isObjectLike } from '#lonad/internal/is-object-like';
import { skip } from '#lonad/internal/skip';
import type {
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  CollectionMode,
  IfAny,
  ModeValue,
  PlainCollectionMode,
} from '#lonad/internal/type-utils';
import {
  type AsyncOptional,
  PendingOptional,
} from '#lonad/optional/async-optional';
import {
  expectOptional,
  from,
  isOptional as isSettledOptional,
  type LiftOptional,
  type ModeOptional,
  none,
  type Optional,
  type OptionalJSON,
  type OptionalLike,
  proceed,
  some,
  type SyncOptional,
  type UnknownOptional,
  type ValueOf,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import type {
  Result,
  SyncResult,
} from '#lonad/result/result-core';

/**
 * What `Optional.all` takes: a tuple, an array or a record of `OptionalLike` members.
 */
export type OptionalCollection = Collection<OptionalLike>;

/**
 * The values of a collection of Optionals, in the shape of the collection: what `Optional.all` gives.
 */
export type AllValues<Optionals> = {
  -readonly [Key in keyof Optionals]: ValueOf<Optionals[Key]>;
};

export {
  from,
  none,
  some,
};

/**
 * Creates an Optional from the value of a Result. An AsyncResult gives an AsyncOptional.
 *
 * @param result - The Result or AsyncResult.
 * @returns A `Some` of the value of an `Ok`, or `None` for an `Err` or a `Defect`.
 * @example
 * Optional.fromResult(parse(text)); // SyncOptional<Config>
 * Optional.fromResult(fetchUser(id)); // AsyncOptional<User>
 */
export function fromResult<T>(result: SyncResult<T>): SyncOptional<T>;
export function fromResult<T>(result: AsyncResult<T>): AsyncOptional<T>;
export function fromResult<T>(result: Result<T>): Optional<T>;
export function fromResult(result: Result<unknown>): unknown {
  return proceed(() => result, expectOptional);
}

/**
 * Creates an Optional that holds a value only when a condition holds.
 *
 * @param condition - Whether the Optional holds the value.
 * @param value - The value, or a function that computes it, called only when the condition holds. A promise it returns makes the Optional async.
 * @returns A `Some` of the value when the condition holds, else `None`.
 * @note A function is always treated as the computation of the value: to hold a function, use `Optional.some`.
 * @example
 * Optional.when(user.isAdmin, () => loadAuditLog()); // SyncOptional<AuditLog>
 */
export function when<U>(condition: boolean, compute: () => U & AnyOnly<Awaited<U>>): LiftOptional<U, AnyToUnknown<Awaited<U>>>;
export function when<U>(condition: boolean, compute: () => U & AsyncOnly<U>): LiftOptional<U, Awaited<U>>;
export function when<U>(condition: boolean, compute: () => U): SyncOptional<U>;
export function when<T>(condition: boolean, value: T & AnyOnly<T>): SyncOptional<AnyToUnknown<T>>;
export function when<T>(condition: boolean, value: T): SyncOptional<T>;
export function when(condition: boolean, value: unknown): unknown {
  if (!condition) {
    return skip(none, [value], settleOptional);
  }

  return isFunction(value)
    ? proceed(value, some)
    : some(value);
}

/**
 * Combines a tuple or a record of Optionals into one Optional of all their values. A pending member makes the Optional async.
 *
 * @param optionals - A tuple, an array or a record of `Optional`, `AsyncOptional` or promises of an `Optional`. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns A `Some` of the values, in the same shape, or `None` when a member is `None`.
 * @throws {TypeError} When a member is neither an Optional nor a Result; the AsyncOptional rejects instead when a member is pending.
 * @example
 * Optional.all([from(user.firstName), from(user.lastName)]); // SyncOptional<[string, string]>
 */
export function all<const Optionals extends OptionalCollection>(optionals: Optionals): ModeOptional<AllValues<Optionals>, CollectionMode<MemberOf<Optionals>>>;
export function all(optionals: OptionalCollection): unknown {
  return proceed(() => combineMembers(listMembers(optionals), expectOptional, (settled) => {
    const found: unknown[] = [];

    for (const optional of settled) {
      if (!optional.isSome()) {
        return none;
      }

      found.push(optional.value);
    }

    return some(reshape(optionals, found));
  }), expectOptional);
}

/**
 * Takes the first `Some` of a list of Optionals. A pending member makes the Optional async.
 *
 * @param optionals - A tuple or an array of `Optional`, `AsyncOptional` or promises of an `Optional`. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns The first `Some` in member order, or `None` when there is none.
 * @throws {TypeError} When a member is neither an Optional nor a Result; the AsyncOptional rejects instead when a member is pending.
 * @example
 * Optional.first([from(query.lang), from(user.lang), some(DEFAULT_LANG)]); // SyncOptional<string>
 */
export function first<const Optionals extends readonly OptionalLike[]>(optionals: Optionals): ModeOptional<ValueOf<Optionals[number]>, CollectionMode<Optionals[number]>>;
export function first(optionals: readonly OptionalLike[]): unknown {
  return proceed(() => combineMembers(optionals, expectOptional, (settled) => settled.find((optional) => optional.isSome()) ?? none), expectOptional);
}

/**
 * Collects the values of the `Some`s of a list of Optionals, and drops the `None`s. A pending member makes the outcome a promise.
 *
 * @param optionals - A tuple or an array of `Optional`, `AsyncOptional` or promises of an `Optional`. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns The values, in member order.
 * @throws {TypeError} When a member is neither an Optional nor a Result; the promise rejects instead when a member is pending.
 * @example
 * Optional.values(ids.map((id) => from(cache.get(id)))); // Value[]
 */
export function values<const Optionals extends readonly OptionalLike[]>(optionals: Optionals): ModeValue<ValueOf<Optionals[number]>[], PlainCollectionMode<Optionals>>;
export function values(optionals: readonly OptionalLike[]): unknown {
  return combineMembers(optionals, expectOptional, (settled) => settled.flatMap((optional) => [...optional]));
}

/**
 * Converts what `Optional#toJSON` returned, for example after `JSON.parse`, back into an Optional.
 *
 * @param json - The kind, and the value of a `Some`.
 * @returns The Optional. A `Some` without a value, which is how `JSON.stringify` writes `Some(undefined)`, comes back as `Some(undefined)`.
 * @throws {TypeError} When the value is not a serialized Optional.
 * @example
 * Optional.fromJSON<User>(JSON.parse(text)); // SyncOptional<User>
 */
export function fromJSON<J>(json: J & AnyOnly<J>): SyncOptional<unknown>;
export function fromJSON<T>(json: IfAny<T, OptionalJSON<T>>): SyncOptional<unknown>;
export function fromJSON<T>(json: OptionalJSON<T>): SyncOptional<T>;
export function fromJSON(json: unknown): UnknownOptional {
  if (isObjectLike(json) && 'kind' in json) {
    if (json.kind === 'none') {
      return none;
    }

    if (json.kind === 'some') {
      return some(Object.hasOwn(json, 'value')
        ? Reflect.get(json, 'value')
        : undefined);
    }
  }

  throw new TypeError('Expected a serialized Optional');
}

/**
 * Wraps a promise of an Optional into an AsyncOptional.
 *
 * @param produced - A promise of an Optional.
 * @returns The AsyncOptional.
 */
function settleOptional(produced: PromiseLike<unknown>): UnknownOptional | AsyncOptional<unknown> {
  return proceed(() => produced, expectOptional);
}

/**
 * Checks whether a value is an Optional, settled or async.
 *
 * @param value - The value to check.
 * @returns `true` for a `Some`, `None` and an `AsyncOptional`; `false` for anything else, a Result or a plain promise included.
 * @note An `AsyncOptional` is not an instance of `Some` or `None`, so `instanceof` misses it.
 * @example
 * Optional.isOptional(some(1)); // true
 * Optional.isOptional(from(Promise.resolve(1))); // true
 * Optional.isOptional(ok(1)); // false
 */
export function isOptional(value: unknown): value is SyncOptional<unknown> | AsyncOptional<unknown> {
  return isSettledOptional(value) || value instanceof PendingOptional;
}
