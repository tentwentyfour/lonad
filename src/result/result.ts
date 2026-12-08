import {
  type Collection,
  type EveryMember,
  combineMembers,
  listMembers,
  type MemberOf,
  reshape,
  reshapeKept,
} from '#lonad/internal/collection';
import { deserializeError } from '#lonad/internal/error-json';
import { isNullish } from '#lonad/internal/is-nullish';
import { isObjectLike } from '#lonad/internal/is-object-like';
import { isBrandedOptional } from '#lonad/internal/optional-brand';
import { isPending } from '#lonad/internal/settled';
import { skip } from '#lonad/internal/skip';
import type {
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  CollectionMode,
  ErrorLiteral,
  IfAny,
  ModeValue,
  PlainCollectionMode,
} from '#lonad/internal/type-utils';
import type {
  None,
  OptionalOnly,
  Some,
} from '#lonad/optional/optional-core';
import {
  type AsyncResult,
  PendingResult,
} from '#lonad/result/async-result';
import {
  attempt,
  defect,
  err,
  type ErrOf,
  expectResult,
  type FlatErr,
  type FlatOk,
  isResult as isSettledResult,
  type LiftResult,
  type ModeResult,
  ok,
  type OkOf,
  okOrResult,
  type ResultJSON,
  type Result,
  type ResultLike,
  type ResultOnly,
  type ReturnedResult,
  settlePending,
  type SyncResult,
  type UnknownResult,
} from '#lonad/result/result-core';

/**
 * `T` without `null` and `undefined`, with an Optional unwrapped: the value type that `Result.fromNullable` keeps.
 *
 * @internal
 */
export type NullishFree<T> = AnyToUnknown<T extends Some<infer V>
  ? V
  : T extends None<unknown>
    ? never
    : NonNullable<T>>;

/**
 * What `Result.all`, `Result.any` and `Result.validate` take: a tuple, an array or a record of `ResultLike` members.
 */
export type ResultCollection = Collection<ResultLike>;

/**
 * The values of a collection of Results, in the shape of the collection: what `Result.all` gives.
 */
export type AllOk<Results> = Results extends readonly unknown[]
  ? { -readonly [Key in keyof Results]: OkOf<Results[Key]> }
  : { -readonly [Key in keyof Results]: OkOf<Results[Key]> };

/**
 * The errors of a collection of Results, in the shape of the collection: what `Result.any` gives when every member fails.
 */
export type AllErr<Results> = Results extends readonly unknown[]
  ? { -readonly [Key in keyof Results]: ErrOf<Results[Key]> }
  : { -readonly [Key in keyof Results]: ErrOf<Results[Key]> };

/**
 * The errors of a collection of Results that failed, in the shape of the collection: what `Result.validate` gives. An array of the errors in member order for a tuple or an array, and a record with the keys of the failed members for a record. `never` when no member can fail.
 */
export type ValidateErr<Results> = [ErrOf<MemberOf<Results>>] extends [never]
  ? never
  : Results extends readonly unknown[]
    ? ErrOf<Results[number]>[]
    : { -readonly [Key in keyof Results as [ErrOf<Results[Key]>] extends [never] ? never : Key]?: ErrOf<Results[Key]> };

/**
 * What `Result.partition` gives: the values, errors and defect causes, each in member order.
 */
export interface ResultPartition<T, E> {
  ok: T[];
  err: E[];
  defect: unknown[];
}

export {
  err,
  ok,
  tryResult as try,
};

/**
 * Runs a function and captures its outcome as a Result. A promise makes the Result async.
 *
 * @param run - The function to run. A returned Result is flattened, an Optional is kept as the value.
 * @param onThrow - Optional: turns a throw or a rejection into a typed error. Without it, a throw or a rejection becomes a `Defect`. A `Defect` that `run` returns is kept.
 * @returns An `Ok` of what the function returned, the Result it returned, or an `Err` or `Defect` of what it threw.
 * @example
 * Result.try(() => JSON.parse(text)); // SyncResult<unknown, never>, a throw becomes a Defect
 * Result.try(() => JSON.parse(text), (cause) => new MalformedJson(cause)); // SyncResult<unknown, MalformedJson>
 * Result.try(() => readFile(path)); // AsyncResult<Buffer, never>
 */
function tryResult<U>(run: () => U & AnyOnly<Awaited<U>>): LiftResult<U, AnyToUnknown<Awaited<U>>, never>;
function tryResult<R extends ReturnedResult>(run: () => R): LiftResult<R, OkOf<R>, ErrOf<R>>;
function tryResult<U>(run: () => U & ResultOnly<Awaited<U>>): LiftResult<U, FlatOk<Awaited<U>>, FlatErr<Awaited<U>>>;
function tryResult<U>(run: () => U & AsyncOnly<U>): LiftResult<U, Awaited<U>, never>;
function tryResult<U>(run: () => U): SyncResult<U, never>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U & AnyOnly<Awaited<U>>, onThrow: (cause: unknown) => F): LiftResult<U | F, AnyToUnknown<Awaited<U>>, AnyToUnknown<Awaited<F>>>;
function tryResult<R extends ReturnedResult, const F extends ErrorLiteral>(run: () => R, onThrow: (cause: unknown) => F & AsyncOnly<F>): LiftResult<R | F, OkOf<R>, ErrOf<R> | Awaited<F>>;
function tryResult<R extends ReturnedResult, const F extends ErrorLiteral>(run: () => R, onThrow: (cause: unknown) => F): LiftResult<R, OkOf<R>, ErrOf<R> | AnyToUnknown<F>>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U & ResultOnly<Awaited<U>>, onThrow: (cause: unknown) => F): LiftResult<U | F, FlatOk<Awaited<U>>, FlatErr<Awaited<U>> | AnyToUnknown<Awaited<F>>>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U, onThrow: (cause: unknown) => F & AnyOnly<Awaited<F>>): LiftResult<U | F, AnyToUnknown<Awaited<U>>, AnyToUnknown<Awaited<F>>>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U, onThrow: (cause: unknown) => F & AsyncOnly<F>): LiftResult<U | F, Awaited<U>, Awaited<F>>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U & AsyncOnly<U>, onThrow: (cause: unknown) => F): LiftResult<U, Awaited<U>, F>;
function tryResult<U, const F extends ErrorLiteral>(run: () => U, onThrow: (cause: unknown) => F): SyncResult<U, F>;
function tryResult(run: () => unknown, onThrow?: (cause: unknown) => unknown): unknown {
  return capture(run, onThrow);
}

/**
 * Captures the outcome of a promise as an AsyncResult, which never rejects.
 *
 * @param promise - The promise, or any promise-like. A Result it resolves to is flattened.
 * @param onReject - Optional: turns the rejection reason into a typed error. Without it, a rejection becomes a `Defect`. A `Defect` the promise resolves to is kept.
 * @returns An AsyncResult of an `Ok` of the resolved value, of the Result it resolved to, or of an `Err` or `Defect` of the rejection reason.
 * @example
 * Result.fromPromise(fetch(url)); // AsyncResult<Response, never>, a rejection becomes a Defect
 * Result.fromPromise(fetch(url), (cause) => new NetworkError(cause)); // AsyncResult<Response, NetworkError>
 */
export function fromPromise<T>(promise: PromiseLike<T> & AnyOnly<T>): AsyncResult<AnyToUnknown<T>, never>;
export function fromPromise<R extends Result<unknown>>(promise: PromiseLike<R>): AsyncResult<OkOf<R>, ErrOf<R>>;
export function fromPromise<T>(promise: PromiseLike<T> & ResultOnly<T>): AsyncResult<FlatOk<T>, FlatErr<T>>;
export function fromPromise<T>(promise: PromiseLike<T>): AsyncResult<T, never>;
export function fromPromise<T, const F extends ErrorLiteral>(promise: PromiseLike<T> & AnyOnly<T>, onReject: (cause: unknown) => F): AsyncResult<AnyToUnknown<T>, AnyToUnknown<Awaited<F>>>;
export function fromPromise<R extends Result<unknown>, const F extends ErrorLiteral>(promise: PromiseLike<R>, onReject: (cause: unknown) => F): AsyncResult<OkOf<R>, ErrOf<R> | AnyToUnknown<Awaited<F>>>;
export function fromPromise<T, const F extends ErrorLiteral>(promise: PromiseLike<T> & ResultOnly<T>, onReject: (cause: unknown) => F): AsyncResult<FlatOk<T>, FlatErr<T> | AnyToUnknown<Awaited<F>>>;
export function fromPromise<T, const F extends ErrorLiteral>(promise: PromiseLike<T>, onReject: (cause: unknown) => F & AnyOnly<Awaited<F>>): AsyncResult<T, AnyToUnknown<Awaited<F>>>;
export function fromPromise<T, const F extends ErrorLiteral>(promise: PromiseLike<T>, onReject: (cause: unknown) => F & AsyncOnly<F>): AsyncResult<T, Awaited<F>>;
export function fromPromise<T, const F extends ErrorLiteral>(promise: PromiseLike<T>, onReject: (cause: unknown) => F): AsyncResult<T, F>;
export function fromPromise(promise: PromiseLike<unknown>, onReject?: (cause: unknown) => unknown): unknown {
  return capture(() => Promise.resolve(promise), onReject);
}

/**
 * Creates a Result from a value that can be missing: `null`, `undefined` or an Optional. A promise makes the Result async.
 *
 * @param value - The value, an Optional of it, or a promise of either.
 * @param onNullish - Called when the value is `null`, `undefined` or `None`, returns the error.
 * @returns An `Ok` of the value (of the value of a `Some`, kept as it is), or an `Err` of the error; a `Defect` when `onNullish` throws or the promise rejects.
 * @note A Result is a value like any other here: an `Err` is not missing.
 * @example
 * Result.fromNullable(request.params.id, () => new MissingId()); // SyncResult<string, MissingId>
 * Result.fromNullable(Optional.from(user.email), () => new MissingEmail()); // SyncResult<string, MissingEmail>
 */
export function fromNullable<T, const F extends ErrorLiteral>(value: T & AnyOnly<Awaited<T>>, onNullish: () => F): LiftResult<T | F, NullishFree<Awaited<T>>, AnyToUnknown<Awaited<F>>>;
export function fromNullable<T, const F extends ErrorLiteral>(value: T, onNullish: () => F & AnyOnly<Awaited<F>>): LiftResult<T | F, NullishFree<Awaited<T>>, AnyToUnknown<Awaited<F>>>;
export function fromNullable<T, const F extends ErrorLiteral>(value: T, onNullish: () => F & AsyncOnly<F>): LiftResult<T | F, NullishFree<Awaited<T>>, Awaited<F>>;
export function fromNullable<T, const F extends ErrorLiteral>(value: T & OptionalOnly<Awaited<T>>, onNullish: () => F): LiftResult<T, NullishFree<Awaited<T>>, F>;
export function fromNullable<T, const F extends ErrorLiteral>(value: T & AsyncOnly<T>, onNullish: () => F): LiftResult<T, NonNullable<Awaited<T>>, F>;
export function fromNullable<T, const F extends ErrorLiteral>(value: T, onNullish: () => F): SyncResult<NonNullable<T>, F>;
export function fromNullable(value: unknown, onNullish: () => unknown): unknown {
  if (isPending(value)) {
    return settlePending(Promise.resolve(value).then((resolved) => fromNullable(resolved, onNullish)));
  }

  const optional = isBrandedOptional(value)
    ? value.toJSON()
    : undefined;

  if (optional?.kind === 'none' || (optional === undefined && isNullish(value))) {
    return attempt(onNullish, err);
  }

  const present = optional?.kind === 'some'
    ? optional.value
    : value;

  return skip(ok(present), [onNullish], settlePending);
}

/**
 * Combines a tuple or a record of Results into one Result of all their values. A pending member makes the Result async.
 *
 * @param results - A tuple, an array or a record of `Result`, `AsyncResult` or promises of a `Result`. An Optional counts as an `Ok` for a `Some`, as an `Err` of a `NoneError` for `None`.
 * @returns An `Ok` of the values, in the same shape, or the first `Err` or `Defect` in member order; a `Defect` when a promise rejects or a member is neither a Result nor an Optional.
 * @example
 * Result.all([parseName(input), parseAge(input)]); // SyncResult<[string, number], NameError | AgeError>
 * Result.all({
 *   user: fetchUser(id),
 *   settings: fetchSettings(id),
 * }); // AsyncResult<{ user: User; settings: Settings }, NotFound>
 */
export function all<const Results extends Collection<unknown>>(results: Results & EveryMember<Results, ResultLike>): ModeResult<AllOk<Results>, ErrOf<MemberOf<Results>>, CollectionMode<MemberOf<Results>>>;
export function all(results: ResultCollection): unknown {
  return attempt(() => combineMembers(settleMembers(results), expectResult, (result) => !result.isOk(), (settled) => {
    const values: unknown[] = [];

    for (const result of settled) {
      if (!result.isOk()) {
        return result;
      }

      values.push(result.value);
    }

    return ok(reshape(results, values));
  }), expectResult);
}

/**
 * Takes the first `Ok` of a tuple or a record of Results, or all their errors. A pending member makes the Result async.
 *
 * @param results - A tuple, an array or a record of `Result`, `AsyncResult` or promises of a `Result`. An Optional counts as an `Ok` for a `Some`, as an `Err` of a `NoneError` for `None`.
 * @returns The first `Ok` in member order; else the first `Defect`; else an `Err` of all the errors, in the same shape.
 * @example
 * Result.any([fromCache(key), fromDatabase(key)]); // AsyncResult<Value, [CacheMiss, NotFound]>
 */
export function any<const Results extends Collection<unknown>>(results: Results & EveryMember<Results, ResultLike>): ModeResult<OkOf<MemberOf<Results>>, AllErr<Results>, CollectionMode<MemberOf<Results>>>;
export function any(results: ResultCollection): unknown {
  return attempt(() => combineMembers(settleMembers(results), expectResult, (result) => result.isOk(), (settled) => {
    const errors: unknown[] = [];
    let firstDefect: UnknownResult | undefined;

    for (const result of settled) {
      if (result.isOk()) {
        return result;
      }

      if (result.isErr()) {
        errors.push(result.error);
      } else {
        firstDefect ??= result;
      }
    }

    return firstDefect ?? err(reshape(results, errors));
  }), expectResult);
}

/**
 * Combines a tuple or a record of Results into one Result of all their values, or of all their errors. Unlike `all`, it does not stop at the first `Err`. A pending member makes the Result async.
 *
 * @param results - A tuple, an array or a record of `Result`, `AsyncResult` or promises of a `Result`. An Optional counts as an `Ok` for a `Some`, as an `Err` of a `NoneError` for `None`.
 * @returns An `Ok` of the values, in the same shape, when every member is an `Ok`; else the first `Defect` in member order; else an `Err` of the errors of the members that failed: an array in member order for a tuple or an array, a record with their keys for a record.
 * @example
 * Result.validate({
 *   name: parseName(body),
 *   email: parseEmail(body),
 * }); // SyncResult<{ name: string; email: string }, { name?: NameError; email?: EmailError }>
 * Result.validate([parseName(body), parseEmail(body)]); // SyncResult<[string, string], (NameError | EmailError)[]>
 */
export function validate<const Results extends Collection<unknown>>(results: Results & EveryMember<Results, ResultLike>): ModeResult<AllOk<Results>, ValidateErr<Results>, CollectionMode<MemberOf<Results>>>;
export function validate(results: ResultCollection): unknown {
  return attempt(() => combineMembers(settleMembers(results), expectResult, (result) => result.isDefect(), (settled) => {
    const values: unknown[] = [];
    const errors: unknown[] = [];
    const failed: boolean[] = [];

    for (const result of settled) {
      if (result.isDefect()) {
        return result;
      }

      values.push(result.isOk()
        ? result.value
        : undefined);
      errors.push(result.isErr()
        ? result.error
        : undefined);
      failed.push(result.isErr());
    }

    return failed.includes(true)
      ? err(reshapeKept(results, errors, failed))
      : ok(reshape(results, values));
  }), expectResult);
}

/**
 * Sorts the values, errors and defect causes of a list of Results into three lists. A pending member makes the outcome a promise.
 *
 * @param results - A tuple or an array of `Result`, `AsyncResult` or promises of a `Result`. An Optional counts as an `Ok` for a `Some`, as an `Err` of a `NoneError` for `None`.
 * @returns The values of the `Ok`s, the errors of the `Err`s and the causes of the `Defect`s, each in member order. It never rejects: a promise that rejects counts as a `Defect`.
 * @example
 * const { ok: users, err: failures } = await Result.partition(ids.map(fetchUser));
 */
export function partition<const Results extends readonly unknown[]>(results: Results & EveryMember<Results, ResultLike>): ModeValue<ResultPartition<OkOf<Results[number]>, ErrOf<Results[number]>>, PlainCollectionMode<Results>>;
export function partition(results: readonly ResultLike[]): unknown {
  return combineMembers(settleMembers(results), expectResult, () => false, (settled) => {
    const buckets: ResultPartition<unknown, unknown> = {
      ok: [],
      err: [],
      defect: [],
    };

    for (const result of settled) {
      if (result.isOk()) {
        buckets.ok.push(result.value);
      } else if (result.isErr()) {
        buckets.err.push(result.error);
      } else {
        buckets.defect.push(result.cause);
      }
    }

    return buckets;
  });
}

/**
 * Converts what `Result#toJSON` returned, for example after `JSON.parse`, back into a Result.
 *
 * @param json - The kind and the payload of a Result.
 * @returns The Result; a `Defect` with a `TypeError` when the value is not a serialized Result.
 * @note An `Error` as the error of an `Err` or the cause of a `Defect` comes back as an `Error` with the same name, message and stack, not as an instance of its original class. An `Error` with a `toJSON` method comes back as the object that method returned.
 * @example
 * Result.fromJSON(JSON.parse(text)); // SyncResult<unknown, unknown>
 * Result.fromJSON<User, NotFound>(JSON.parse(text)); // SyncResult<User, NotFound>
 */
export function fromJSON<J>(json: J & AnyOnly<J>): SyncResult<unknown>;
export function fromJSON<T, E>(json: IfAny<T, ResultJSON<T, E>>): SyncResult<unknown, AnyToUnknown<E>>;
export function fromJSON<T, E>(json: IfAny<E, ResultJSON<T, E>>): SyncResult<T>;
export function fromJSON<T, E>(json: ResultJSON<T, E>): SyncResult<T, E>;
export function fromJSON(json: unknown): UnknownResult {
  if (!isObjectLike(json)) {
    return defect(new TypeError('Expected a serialized Result'));
  }

  const kind = readField(json, 'kind');

  if (kind === 'ok') {
    return ok(readField(json, 'value'));
  }

  if (kind === 'err') {
    const error = readField(json, 'error');

    return readField(json, 'errorIsError') === true
      ? err(deserializeError(error))
      : err(error);
  }

  if (kind !== 'defect') {
    return defect(new TypeError('Expected a serialized Result'));
  }

  const cause = readField(json, 'cause');

  return readField(json, 'causeIsError') === true
    ? defect(deserializeError(cause))
    : defect(cause);
}

/**
 * Reads a field of a parsed object. `JSON.stringify` drops a field of `undefined`, so a missing field reads as `undefined`.
 *
 * @param json - The parsed object.
 * @param key - The field to read.
 * @returns The value of the field, or `undefined` when it is missing.
 */
function readField(json: object, key: string): unknown {
  return Object.hasOwn(json, key)
    ? Reflect.get(json, key)
    : undefined;
}

/**
 * Settles every member of a collection of Results, so that none of them can reject.
 *
 * @param results - A tuple, an array or a record of Results, AsyncResults or promises of a Result.
 * @returns One Result or AsyncResult per member, in member order.
 */
function settleMembers(results: ResultCollection): readonly (UnknownResult | AsyncResult<unknown>)[] {
  return listMembers(results).map((member) => attempt(() => member, expectResult));
}

/**
 * Runs a function and captures its outcome, with an optional mapper for a throw or a rejection.
 *
 * @param run - The function to run.
 * @param onThrow - Optional: turns a throw or a rejection into the error of an `Err`.
 * @returns An `Ok` of what the function returned, or an `Err` or `Defect` of what it threw; an AsyncResult for a promise.
 */
function capture(run: () => unknown, onThrow: ((cause: unknown) => unknown) | undefined): Result<unknown> {
  const settled = attempt(run, ok);

  const caught = onThrow === undefined
    ? settled
    : settled.catchDefect(onThrow);

  return caught.flatMap(okOrResult);
}

/**
 * Checks whether a value is a Result, settled or async.
 *
 * @param value - The value to check.
 * @returns `true` for an `Ok`, an `Err`, a `Defect` and an `AsyncResult`; `false` for anything else, an Optional or a plain promise included.
 * @note An `AsyncResult` is not an instance of `Ok`, `Err` or `Defect`, so `instanceof` misses it.
 * @example
 * Result.isResult(ok(1)); // true
 * Result.isResult(Result.fromPromise(fetchUser(id))); // true
 * Result.isResult(some(1)); // false
 */
export function isResult(value: unknown): value is SyncResult<unknown> | AsyncResult<unknown> {
  return isSettledResult(value) || value instanceof PendingResult;
}
