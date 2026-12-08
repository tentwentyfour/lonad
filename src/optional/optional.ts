import {
  type Collection,
  type EveryMember,
  listMembers,
  reshape,
} from '#lonad/internal/collection';
import { isFunction } from '#lonad/internal/is-function';
import { isObjectLike } from '#lonad/internal/is-object-like';
import type {
  AnyOnly,
  AsyncOnly,
  IfAny,
} from '#lonad/internal/type-utils';
import {
  type Defined,
  expectOptional,
  expectSettled,
  from,
  isOptional,
  none,
  type Optional,
  type OptionalJSON,
  type OptionalLike,
  type OptionalOnly,
  type PresentValue,
  type PromiseInOptional,
  rejectAsync,
  some,
  type UnknownOptional,
  type ValueOf,
} from '#lonad/optional/optional-core';
import type { SyncResult } from '#lonad/result/result-core';

/**
 * What `Optional.all` takes: a tuple, an array or a record of `OptionalLike` members.
 */
export type OptionalCollection = Collection<OptionalLike>;

/**
 * The values of a collection of Optionals, in the shape of the collection: what `Optional.all` gives.
 */
export type AllValues<Optionals> = Optionals extends readonly unknown[]
  ? { -readonly [Key in keyof Optionals]: ValueOf<Optionals[Key]> }
  : { -readonly [Key in keyof Optionals]: ValueOf<Optionals[Key]> };

export {
  from,
  isOptional,
  none,
  some,
};

/**
 * Creates an Optional from the value of a Result.
 *
 * @param result - The Result. Await an `AsyncResult` first.
 * @returns A `Some` of the value of an `Ok`, or `None` for an `Err` and for an `Ok` of `undefined`.
 * @throws The cause of a `Defect`.
 * @throws {TypeError} When the Result is an `AsyncResult`.
 * @example
 * Optional.fromResult(parse(text)); // Optional<Config>
 * Optional.fromResult(await fetchUser(id)); // Optional<User>
 */
export function fromResult<T>(result: SyncResult<T>): Optional<Defined<T>>;
export function fromResult(result: SyncResult<unknown>): UnknownOptional {
  return expectOptional(result);
}

/**
 * Creates an Optional that holds a value only when a condition holds. The value is read like `from` reads it: `undefined` and `None` are missing.
 *
 * @param condition - Whether the Optional holds the value.
 * @param value - The value, or a function that computes it, called only when the condition holds.
 * @returns A `Some` of the value when the condition holds and the value is present, else `None`.
 * @throws {TypeError} When the value is a promise, or the function is an `async` function or returns a promise.
 * @note A function is always treated as the computation of the value: to hold a function, use `Optional.some`.
 * @example
 * Optional.when(user.isAdmin, () => loadAuditLog()); // Optional<AuditLog>
 * Optional.when(ids.length > 0, () => ids[0]); // Optional<string>, None for a missing element
 */
export function when<U>(condition: boolean, compute: () => U & AnyOnly<U>): Optional<unknown>;
export function when<U>(condition: boolean, compute: () => U & AsyncOnly<U>): PromiseInOptional;
export function when<U>(condition: boolean, compute: () => U & OptionalOnly<U>): Optional<PresentValue<U>>;
export function when<U>(condition: boolean, compute: () => U): Optional<Defined<U>>;
export function when<T>(condition: boolean, value: T & AnyOnly<T>): Optional<unknown>;
export function when<T>(condition: boolean, value: T & AsyncOnly<T>): PromiseInOptional;
export function when<T>(condition: boolean, value: T & OptionalOnly<T>): Optional<PresentValue<T>>;
export function when<T>(condition: boolean, value: T): Optional<Defined<T>>;
export function when(condition: boolean, value: unknown): unknown {
  rejectAsync(value);
  expectSettled(value);

  if (!condition) {
    return none;
  }

  return isFunction(value)
    ? from(value())
    : from(value);
}

/**
 * Combines a tuple or a record of Optionals into one Optional of all their values.
 *
 * @param optionals - A tuple, an array or a record of Optionals. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns A `Some` of the values, in the same shape, or `None` when a member is `None`.
 * @throws {TypeError} When a member is a promise, or neither an Optional nor a Result. The members after the first `None` are not checked.
 * @example
 * Optional.all([from(user.firstName), from(user.lastName)]); // Optional<[string, string]>
 */
export function all<const Optionals extends Collection<unknown>>(optionals: Optionals & EveryMember<Optionals, OptionalLike>): Optional<AllValues<Optionals>>;
export function all(optionals: OptionalCollection): UnknownOptional {
  const found: unknown[] = [];

  for (const member of listMembers(optionals)) {
    const optional = expectOptional(member);

    if (!optional.isSome()) {
      return none;
    }

    found.push(optional.value);
  }

  return some(reshape(optionals, found));
}

/**
 * Takes the first `Some` of a list of Optionals.
 *
 * @param optionals - A tuple or an array of Optionals. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns The first `Some` in member order, or `None` when there is none.
 * @throws {TypeError} When a member is a promise, or neither an Optional nor a Result. The members after the first `Some` are not checked.
 * @example
 * Optional.first([from(query.lang), from(user.lang), some(DEFAULT_LANG)]); // Optional<string>
 */
export function first<const Optionals extends readonly unknown[]>(optionals: Optionals & EveryMember<Optionals, OptionalLike>): Optional<ValueOf<Optionals[number]>>;
export function first(optionals: readonly OptionalLike[]): UnknownOptional {
  for (const member of listMembers(optionals)) {
    const optional = expectOptional(member);

    if (optional.isSome()) {
      return optional;
    }
  }

  return none;
}

/**
 * Collects the values of the `Some`s of a list of Optionals, and drops the `None`s.
 *
 * @param optionals - A tuple or an array of Optionals. A Result counts as a `Some` for an `Ok`, as `None` otherwise.
 * @returns The values, in member order.
 * @throws {TypeError} When a member is a promise, or neither an Optional nor a Result.
 * @example
 * Optional.values(ids.map((id) => from(cache.get(id)))); // Value[]
 */
export function values<const Optionals extends readonly unknown[]>(optionals: Optionals & EveryMember<Optionals, OptionalLike>): ValueOf<Optionals[number]>[];
export function values(optionals: readonly OptionalLike[]): unknown[] {
  return listMembers(optionals).flatMap((member) => [...expectOptional(member)]);
}

/**
 * Converts what `Optional#toJSON` returned, for example after `JSON.parse`, back into an Optional.
 *
 * @param json - The kind, and the value of a `Some`.
 * @returns The Optional. A `Some` without a value comes back as `None`: `JSON.stringify` drops a value it cannot write, like a function or a symbol.
 * @throws {TypeError} When the value is not a serialized Optional.
 * @example
 * Optional.fromJSON<User>(JSON.parse(text)); // Optional<User>
 */
export function fromJSON<J>(json: J & AnyOnly<J>): Optional<unknown>;
export function fromJSON<T>(json: IfAny<T, OptionalJSON<T>>): Optional<unknown>;
export function fromJSON<T>(json: OptionalJSON<T>): Optional<T>;
export function fromJSON(json: unknown): UnknownOptional {
  if (isObjectLike(json) && Object.hasOwn(json, 'kind')) {
    const kind: unknown = Reflect.get(json, 'kind');

    if (kind === 'none') {
      return none;
    }

    if (kind === 'some') {
      return some(Object.hasOwn(json, 'value')
        ? Reflect.get(json, 'value')
        : undefined);
    }
  }

  throw new TypeError('Expected a serialized Optional');
}
