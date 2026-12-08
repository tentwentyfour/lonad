import {
  type ErrorJSON,
  needsSerializing,
  serializeError,
} from '#lonad/internal/error-json';
import { NoneError } from '#lonad/internal/none-error';
import { isBrandedOptional } from '#lonad/internal/optional-brand';
import {
  isPending,
  makeSettledAwaitable,
} from '#lonad/internal/settled';
import { skip } from '#lonad/internal/skip';
import type {
  AnyGuardOnly,
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  ErrorLiteral,
  Guarded,
  LiftMode,
  LiteralReturn,
  Matched,
  ModeValue,
} from '#lonad/internal/type-utils';
import { describeValue } from '#lonad/internal/describe-value';
import { UnwrapError } from '#lonad/internal/unwrap-error';
import type { Result } from '#lonad/index';
import type {
  Optional,
  UnknownOptional,
} from '#lonad/optional/optional-core';
import {
  type AsyncResult,
  delegateResultMethods,
  PendingResult,
} from '#lonad/result/async-result';

/**
 * The outcome of an operation: an `Ok` holding a value of type `T`, an `Err` holding an error of type `E`, or a `Defect` holding the cause of a throw or a rejection.
 *
 * @note A `Defect` is not part of `E`: the error-side methods skip it, and `tapDefect`, `recoverDefect` and `catchDefect` handle it.
 * @example
 * const parsed: SyncResult<number, InvalidAge> = parseAge(input);
 */
export type SyncResult<T, E = unknown> = Ok<T> | Err<never, E> | Defect;

export type { Result };

export type UnknownResult = SyncResult<unknown>;

export type ReturnedResult = UnknownResult | PromiseLike<Result<unknown>>;

/**
 * What the methods and statics that take another Result accept: a Result, an Optional, or a promise of either.
 *
 * @note An Optional counts as an `Ok` for a `Some`, and as an `Err` of a `NoneError` for `None`.
 */
export type ResultLike = UnknownResult | UnknownOptional | PromiseLike<Result<unknown> | Optional<unknown>>;

/**
 * The value type of a Result, an AsyncResult, an Optional, or a promise of one.
 *
 * @example
 * type User = OkOf<ReturnType<typeof fetchUser>>;
 */
export type OkOf<R> = ExtractOk<Awaited<R>>;

/**
 * The error type of a Result, an AsyncResult, or a promise of one.
 *
 * @example
 * type FetchError = ErrOf<ReturnType<typeof fetchUser>>;
 */
export type ErrOf<R> = ExtractErr<Awaited<R>>;

/**
 * `unknown` when an error function can take the error of `R`, else `never`: the parameter of the `flatMap` overload for an error function passed by name. While `R` is still being inferred, its error is `unknown`, and any function passes.
 */
export type MapsErrorOf<M extends (error: never) => unknown, R> = unknown extends ErrOf<R>
  ? unknown
  : [ErrOf<R>] extends [Parameters<M>[0]]
    ? unknown
    : never;

/**
 * The Result a method returns on `This`: a `SyncResult<T, E>` on a `SyncResult`, an `AsyncResult<T, E>` on an `AsyncResult`, and either on a `Result`.
 */
export type ModeResult<T, E, This> = [Extract<This, PromiseLike<unknown>>] extends [never]
  ? SyncResult<T, E>
  : [Exclude<This, PromiseLike<unknown>>] extends [never]
    ? AsyncResult<T, E>
    : Result<T, E>;

/**
 * The Result a method returns: async when the chain already is, or when what the callback returned is a promise. When the callback only sometimes returns a promise, it is either one, a `Result`.
 */
export type LiftResult<Returned, T, E, This = undefined> = ModeResult<T, E, LiftMode<Returned, This>>;

export type ResultVariant<T, E> =
  | {
    kind: 'ok';
    value: T;
  }
  | {
    kind: 'err';
    error: E;
  }
  | {
    kind: 'defect';
    cause: unknown;
  };

/**
 * What `toJSON` gives for a Result, and what `Result.fromJSON` reads.
 *
 * @note The error of an `Err` and the cause of a `Defect` are kept as they are, unless they are an `Error` without a `toJSON` method: then they become an `ErrorJSON`, and `errorIsError` or `causeIsError` is `true`.
 */
export type ResultJSON<T, E> =
  | {
    kind: 'ok';
    value: T;
  }
  | {
    kind: 'err';
    error: E;
    errorIsError: false;
  }
  | {
    kind: 'err';
    error: ErrorJSON;
    errorIsError: true;
  }
  | {
    kind: 'defect';
    cause: unknown;
    causeIsError: false;
  }
  | {
    kind: 'defect';
    cause: ErrorJSON;
    causeIsError: true;
  };

/**
 * The handlers of `match`, one per variant, all required.
 */
export interface ResultMatcher<T, E, OkReturn, ErrReturn, DefectReturn> {
  ok: (value: T) => OkReturn;
  err: (error: E) => ErrReturn;
  defect: (cause: unknown) => DefectReturn;
}

type ExtractOk<R> = R extends {
  readonly kind: 'ok' | 'some';
  readonly value: infer T;
}
  ? T
  : never;

type ExtractErr<R> = R extends {
  readonly kind: 'err';
  readonly error: infer E;
}
  ? E
  : ExtractNone<R>;

type ExtractNone<R> = R extends {
  readonly kind: 'none';
}
  ? NoneError
  : never;

/**
 * `unknown` when `T` holds a Result, else `never`: the parameter of an overload that only matches a callback returning a Result for some of its values.
 */
export type ResultOnly<T> = [Extract<T, UnknownResult>] extends [never]
  ? never
  : unknown;

/**
 * The value a flattened `T` gives: the value of each Result in `T`, and every other member as it is.
 *
 * @example
 * type Value = FlatOk<User | SyncResult<never, 'inactive'>>; // User
 */
export type FlatOk<T> = T extends UnknownResult
  ? ExtractOk<T>
  : T;

/**
 * The error a flattened `T` gives: the error of each Result in `T`.
 *
 * @example
 * type Error = FlatErr<User | SyncResult<never, 'inactive'>>; // 'inactive'
 */
export type FlatErr<T> = T extends UnknownResult
  ? ExtractErr<T>
  : never;

type Settle = (produced: unknown) => UnknownResult | AsyncResult<unknown>;

export abstract class ResultCore<T, E> {
  abstract readonly kind: ResultVariant<T, E>['kind'];

  /**
   * Checks whether this Result is an `Ok`.
   *
   * @returns `true` for an `Ok`, and narrows the Result to it.
   */
  isOk(): this is Ok<unknown, unknown> {
    return this.kind === 'ok';
  }

  /**
   * Checks whether this Result is an `Err`.
   *
   * @returns `true` for an `Err`, and narrows the Result to it.
   */
  isErr(): this is Err<unknown> {
    return this.kind === 'err';
  }

  /**
   * Checks whether this Result is a `Defect`: a callback threw, or a promise it returned rejected.
   *
   * @returns `true` for a `Defect`, and narrows the Result to it.
   */
  isDefect(): this is Defect<unknown, unknown> {
    return this.kind === 'defect';
  }

  /**
   * Checks whether this Result is an `Ok` whose value satisfies a predicate.
   *
   * @param predicate - Called with the value of an `Ok`.
   * @returns `true` for an `Ok` whose value satisfies the predicate. On a `SyncResult`, it narrows the Result to an `Ok`.
   */
  isOkAnd<This extends SyncResult<unknown>>(this: This, predicate: (value: OkOf<This>) => boolean): this is Extract<This, Ok<unknown, unknown>> & Matched;
  isOkAnd<This>(this: This, predicate: (value: OkOf<This>) => boolean): ModeValue<boolean, This>;
  isOkAnd(predicate: (value: unknown) => boolean): unknown {
    return this.isOk() && predicate(this.value);
  }

  /**
   * Checks whether this Result is an `Err` whose error satisfies a predicate.
   *
   * @param predicate - Called with the error of an `Err`.
   * @returns `true` for an `Err` whose error satisfies the predicate. On a `SyncResult`, it narrows the Result to an `Err`.
   */
  isErrAnd<This extends SyncResult<unknown>>(this: This, predicate: (error: ErrOf<This>) => boolean): this is Extract<This, Err<unknown>> & Matched;
  isErrAnd<This>(this: This, predicate: (error: ErrOf<This>) => boolean): ModeValue<boolean, This>;
  isErrAnd(predicate: (error: unknown) => boolean): unknown {
    return this.isErr() && predicate(this.error);
  }

  /**
   * Transforms the value of an `Ok`. An `Err` or a `Defect` is returned as it is.
   *
   * @param transform - Called with the value of an `Ok`. A promise makes the chain async. A returned Result is flattened, an Optional is kept as the value.
   * @returns An `Ok` of the transformed value, or the Result the callback returned; a `Defect` when the callback throws or its promise rejects.
   * @example
   * ok(2).map((value) => value * 2); // SyncResult<number, never>
   * ok(2).map(async (value) => value * 2); // AsyncResult<number, never>
   * ok(user).map(save); // AsyncResult<User, NotSaved>, not an Ok holding a Result
   */
  map<This, U>(this: This, transform: (value: OkOf<This>) => U & AnyOnly<Awaited<U>>): LiftResult<U, AnyToUnknown<Awaited<U>>, ErrOf<This>, This>;
  map<This, R extends ReturnedResult>(this: This, transform: (value: OkOf<This>) => R): LiftResult<R, OkOf<R>, ErrOf<This> | ErrOf<R>, This>;
  map<This, U>(this: This, transform: (value: OkOf<This>) => U & ResultOnly<Awaited<U>>): LiftResult<U, FlatOk<Awaited<U>>, ErrOf<This> | FlatErr<Awaited<U>>, This>;
  map<This, U>(this: This, transform: (value: OkOf<This>) => U & AsyncOnly<U>): LiftResult<U, Awaited<U>, ErrOf<This>, This>;
  map<This, U>(this: This, transform: (value: OkOf<This>) => U): ModeResult<U, ErrOf<This>, This>;
  map(transform: (value: unknown) => unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [transform], settlePending);
    }

    const { value } = this;

    return attempt(() => transform(value), okOrResult);
  }

  /**
   * Transforms the error of an `Err`. An `Ok` or a `Defect` is returned as it is.
   *
   * @param transform - Called with the error of an `Err`. A promise makes the chain async.
   * @returns An `Err` of the transformed error; a `Defect` when the callback throws or its promise rejects.
   */
  mapErr<This, const F extends ErrorLiteral>(this: This, transform: (error: ErrOf<This>) => F & AnyOnly<Awaited<F>>): LiftResult<F, OkOf<This>, AnyToUnknown<Awaited<F>>, This>;
  mapErr<This, const F extends ErrorLiteral>(this: This, transform: (error: ErrOf<This>) => F & AsyncOnly<F>): LiftResult<F, OkOf<This>, Awaited<F>, This>;
  mapErr<This, const F extends ErrorLiteral>(this: This, transform: (error: ErrOf<This>) => F): ModeResult<OkOf<This>, F, This>;
  mapErr(transform: (error: unknown) => unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [transform], settlePending);
    }

    const { error } = this;

    return attempt(() => transform(error), err);
  }

  /**
   * Chains a computation that returns a Result. The error types of both Results accumulate.
   *
   * @param transform - Called with the value of an `Ok`. Returns a `Result`, an `AsyncResult`, a promise of a `Result`, or an Optional: a `Some` becomes an `Ok`, `None` an `Err` of a `NoneError`.
   * @param mapError - Optional: called with the error of an `Err` that the callback returned, returns the error that replaces it. An `Err` from before this step and a `Defect` never reach it.
   * @returns The Result returned by the callback, with its error mapped; a `Defect` when a callback throws, its promise rejects or `transform` returns something else than a Result or an Optional.
   * @example
   * ok('42').flatMap(parseNumber); // SyncResult<number, ParseError>
   * ok('42').flatMap(fetchUser); // AsyncResult<User, NotFound>
   * ok(id).flatMap(fetchUser, () => Response.notFound()); // AsyncResult<User, Response>
   */
  flatMap<This, R extends ResultLike>(this: This, transform: (value: OkOf<This>) => R): LiftResult<R, OkOf<R>, ErrOf<This> | ErrOf<R>, This>;
  flatMap<This, R extends ResultLike, const F extends ErrorLiteral>(this: This, transform: (value: OkOf<This>) => R, mapError: (error: ErrOf<R>) => F & AnyOnly<Awaited<F>>): LiftResult<R | F, OkOf<R>, ErrOf<This> | AnyToUnknown<Awaited<F>>, This>;
  flatMap<This, R extends ResultLike, const F extends ErrorLiteral>(this: This, transform: (value: OkOf<This>) => R, mapError: (error: ErrOf<R>) => F & AsyncOnly<F>): LiftResult<R | F, OkOf<R>, ErrOf<This> | Awaited<F>, This>;
  flatMap<This, R extends ResultLike, const F extends ErrorLiteral>(this: This, transform: (value: OkOf<This>) => R, mapError: (error: ErrOf<R>) => F): LiftResult<R, OkOf<R>, ErrOf<This> | F, This>;
  flatMap<This, R extends ResultLike, M extends (error: never) => unknown>(this: This, transform: (value: OkOf<This>) => R, mapError: M & MapsErrorOf<M, R>): LiftResult<R, OkOf<R>, ErrOf<This> | AnyToUnknown<Awaited<ReturnType<M>>>, LiftMode<R | ReturnType<M>, This>>;
  flatMap(transform: (value: unknown) => unknown, mapError?: (error: unknown) => unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [
        transform,
        mapError,
      ], settlePending);
    }

    const { value } = this;
    const produced = attempt(() => transform(value), expectResult);

    return mapError === undefined
      ? produced
      : produced.mapErr(mapError);
  }

  /**
   * Keeps an `Ok` whose value satisfies a predicate, and turns any other `Ok` into an `Err`.
   *
   * @param predicate - Called with the value of an `Ok`. A type guard narrows the value; a promise makes the chain async.
   * @param onReject - Called with the rejected value, returns the error of the `Err`. A promise makes the chain async.
   * @returns The same `Ok`, or an `Err` of the rejection error.
   * @example
   * ok(age).filter((value) => value >= ADULT_AGE, () => new TooYoung());
   */
  filter<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S & AnyGuardOnly<S>, onReject: (value: OkOf<This>) => F): ModeResult<Guarded<OkOf<This>, S>, ErrOf<This> | AnyToUnknown<F>, This>;
  filter<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: OkOf<This>) => F & AnyOnly<F>): ModeResult<S, ErrOf<This> | AnyToUnknown<F>, This>;
  filter<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: OkOf<This>) => F & AsyncOnly<F>): LiftResult<F | boolean, S, ErrOf<This> | Awaited<F>, This>;
  filter<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: OkOf<This>) => F): ModeResult<S, ErrOf<This> | F, This>;
  filter<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F & AnyOnly<F>): LiftResult<P, OkOf<This>, ErrOf<This> | AnyToUnknown<F>, This>;
  filter<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F & AsyncOnly<F>): LiftResult<P, OkOf<This>, ErrOf<This> | Awaited<F>, LiftMode<P | F, This>>;
  filter<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F): LiftResult<P, OkOf<This>, ErrOf<This> | F, This>;
  filter<F>(predicate: (value: unknown) => unknown, onReject: (value: unknown) => F): unknown {
    if (!this.isOk()) {
      return skip(this, [predicate], settlePending);
    }

    const { value } = this;

    return attempt(() => predicate(value), (isKept) => isKept
      ? ok(value)
      : attempt(() => onReject(value), err));
  }

  /**
   * Turns an `Ok` whose value satisfies a predicate into an `Err`, and keeps any other `Ok`. The opposite of `filter`.
   *
   * @param predicate - Called with the value of an `Ok`. A type guard removes its type from the value; a promise makes the chain async.
   * @param onReject - Called with the rejected value, returns the error of the `Err`. A promise makes the chain async.
   * @returns The same `Ok`, or an `Err` of the rejection error.
   * @example
   * ok(timetable).reject((found) => found.locked, () => new Locked()); // SyncResult<Timetable, Locked>
   * ok(input).reject(isNull, () => new Missing()); // SyncResult<Exclude<typeof input, null>, Missing>
   */
  reject<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: S) => F & AnyOnly<F>): ModeResult<Exclude<OkOf<This>, S>, ErrOf<This> | AnyToUnknown<F>, This>;
  reject<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: S) => F & AsyncOnly<F>): LiftResult<F | boolean, Exclude<OkOf<This>, S>, ErrOf<This> | Awaited<F>, This>;
  reject<This, S extends OkOf<This>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => value is S, onReject: (value: S) => F): ModeResult<Exclude<OkOf<This>, S>, ErrOf<This> | F, This>;
  reject<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F & AnyOnly<F>): LiftResult<P, OkOf<This>, ErrOf<This> | AnyToUnknown<F>, This>;
  reject<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F & AsyncOnly<F>): LiftResult<P, OkOf<This>, ErrOf<This> | Awaited<F>, LiftMode<P | F, This>>;
  reject<This, P extends boolean | PromiseLike<boolean>, const F extends ErrorLiteral>(this: This, predicate: (value: OkOf<This>) => P, onReject: (value: OkOf<This>) => F): LiftResult<P, OkOf<This>, ErrOf<This> | F, This>;
  reject(predicate: (value: unknown) => unknown, onReject: (value: unknown) => unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [predicate], settlePending);
    }

    const { value } = this;

    return attempt(() => predicate(value), (isRejected) => isRejected
      ? attempt(() => onReject(value), err)
      : ok(value));
  }

  /**
   * Runs a side effect with the value of an `Ok`, and returns the Result unchanged, unless the effect fails.
   *
   * @param effect - Called with the value of an `Ok`. A promise makes the chain async, and is awaited before the chain continues. When it returns a Result, an `Err` or a `Defect` replaces the Result, and an `Ok` keeps it.
   * @returns The same Result; the `Err` or `Defect` the effect returned; a `Defect` when the callback throws or its promise rejects.
   * @example
   * ok(user).tap(save); // AsyncResult<User, NotSaved>: a failed save is not lost
   */
  tap<This, U>(this: This, effect: (value: OkOf<This>) => U & AnyOnly<U>): ModeResult<OkOf<This>, ErrOf<This>, This>;
  tap<This, R extends ReturnedResult>(this: This, effect: (value: OkOf<This>) => R): LiftResult<R, OkOf<This>, ErrOf<This> | ErrOf<R>, This>;
  tap<This, U>(this: This, effect: (value: OkOf<This>) => U & ResultOnly<Awaited<U>>): LiftResult<U, OkOf<This>, ErrOf<This> | FlatErr<Awaited<U>>, This>;
  tap<This, U>(this: This, effect: (value: OkOf<This>) => U & AsyncOnly<U>): LiftResult<U, OkOf<This>, ErrOf<This>, This>;
  tap<This>(this: This, effect: (value: OkOf<This>) => unknown): ModeResult<OkOf<This>, ErrOf<This>, This>;
  tap(effect: (value: unknown) => unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [effect], settlePending);
    }

    const { value } = this;

    return attempt(() => effect(value), (produced) => isResult(produced) && !produced.isOk()
      ? produced
      : ok(value));
  }

  /**
   * Runs a side effect with the error of an `Err`, and returns the Result unchanged.
   *
   * @param effect - Called with the error of an `Err`. A promise makes the chain async, and is awaited before the chain continues.
   * @returns The same Result; a `Defect` when the callback throws or its promise rejects.
   */
  tapErr<This, U>(this: This, effect: (error: ErrOf<This>) => U & AsyncOnly<U>): LiftResult<U, OkOf<This>, ErrOf<This>, This>;
  tapErr<This>(this: This, effect: (error: ErrOf<This>) => unknown): ModeResult<OkOf<This>, ErrOf<This>, This>;
  tapErr(effect: (error: unknown) => unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [effect], settlePending);
    }

    const { error } = this;

    return attempt(() => effect(error), () => err(error));
  }

  /**
   * Runs a side effect with the cause of a `Defect`, for example to log it, and returns the Result unchanged.
   *
   * @param effect - Called with the cause of a `Defect`. A promise makes the chain async, and is awaited before the chain continues.
   * @returns The same Result; a `Defect` of the new cause when the callback throws or its promise rejects.
   */
  tapDefect<This, U>(this: This, effect: (cause: unknown) => U & AsyncOnly<U>): LiftResult<U, OkOf<This>, ErrOf<This>, This>;
  tapDefect<This>(this: This, effect: (cause: unknown) => unknown): ModeResult<OkOf<This>, ErrOf<This>, This>;
  tapDefect(effect: (cause: unknown) => unknown): unknown {
    if (!this.isDefect()) {
      return skip(this, [effect], settlePending);
    }

    const { cause } = this;

    return attempt(() => effect(cause), () => defect(cause));
  }

  /**
   * Turns an `Err` into an `Ok`. A `Defect` is not recovered: use `recoverDefect` for it.
   *
   * @param handler - Called with the error of an `Err`, returns the recovered value. A promise makes the chain async. A returned Result is flattened.
   * @returns An `Ok` of the recovered value, or the Result the callback returned; a `Defect` when the callback throws or its promise rejects.
   */
  recover<This, U>(this: This, handler: (error: ErrOf<This>) => U & AnyOnly<Awaited<U>>): LiftResult<U, OkOf<This> | AnyToUnknown<Awaited<U>>, never, This>;
  recover<This, R extends ReturnedResult>(this: This, handler: (error: ErrOf<This>) => R): LiftResult<R, OkOf<This> | OkOf<R>, ErrOf<R>, This>;
  recover<This, U>(this: This, handler: (error: ErrOf<This>) => U & ResultOnly<Awaited<U>>): LiftResult<U, OkOf<This> | FlatOk<Awaited<U>>, FlatErr<Awaited<U>>, This>;
  recover<This, U>(this: This, handler: (error: ErrOf<This>) => U & AsyncOnly<U>): LiftResult<U, OkOf<This> | Awaited<U>, never, This>;
  recover<This, U>(this: This, handler: (error: ErrOf<This>) => U): ModeResult<OkOf<This> | U, never, This>;
  recover(handler: (error: unknown) => unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [handler], settlePending);
    }

    const { error } = this;

    return attempt(() => handler(error), okOrResult);
  }

  /**
   * Turns an `Err` into an `Ok` when its error satisfies a predicate. A type guard removes the recovered errors from the error type.
   *
   * @param predicate - Called with the error of an `Err`. A type guard removes the recovered errors from the error type; a promise makes the chain async.
   * @param handler - Called with a matching error, returns the recovered value. A promise makes the chain async. A returned Result is flattened.
   * @returns An `Ok` of the recovered value, the Result the handler returned, or the same Result when the error does not match; a `Defect` when a callback throws.
   * @example
   * fetchUser(id).recoverIf(isNotFound, () => GUEST); // AsyncResult<User, Timeout>
   */
  recoverIf<This, F extends ErrOf<This>, U>(this: This, predicate: (error: ErrOf<This>) => error is F, handler: (error: F) => U & AnyOnly<Awaited<U>>): LiftResult<U, OkOf<This> | AnyToUnknown<Awaited<U>>, Exclude<ErrOf<This>, F>, This>;
  recoverIf<This, F extends ErrOf<This>, R extends ReturnedResult>(this: This, predicate: (error: ErrOf<This>) => error is F, handler: (error: F) => R): LiftResult<R, OkOf<This> | OkOf<R>, Exclude<ErrOf<This>, F> | ErrOf<R>, This>;
  recoverIf<This, F extends ErrOf<This>, U>(this: This, predicate: (error: ErrOf<This>) => error is F, handler: (error: F) => U & ResultOnly<Awaited<U>>): LiftResult<U, OkOf<This> | FlatOk<Awaited<U>>, Exclude<ErrOf<This>, F> | FlatErr<Awaited<U>>, This>;
  recoverIf<This, F extends ErrOf<This>, U>(this: This, predicate: (error: ErrOf<This>) => error is F, handler: (error: F) => U & AsyncOnly<U>): LiftResult<U, OkOf<This> | Awaited<U>, Exclude<ErrOf<This>, F>, This>;
  recoverIf<This, F extends ErrOf<This>, U>(this: This, predicate: (error: ErrOf<This>) => error is F, handler: (error: F) => U): ModeResult<OkOf<This> | U, Exclude<ErrOf<This>, F>, This>;
  recoverIf<This, P extends boolean | PromiseLike<boolean>, U>(this: This, predicate: (error: ErrOf<This>) => P, handler: (error: ErrOf<This>) => U & AnyOnly<Awaited<U>>): LiftResult<P | U, OkOf<This> | AnyToUnknown<Awaited<U>>, ErrOf<This>, This>;
  recoverIf<This, P extends boolean | PromiseLike<boolean>, R extends ReturnedResult>(this: This, predicate: (error: ErrOf<This>) => P, handler: (error: ErrOf<This>) => R): LiftResult<P | R, OkOf<This> | OkOf<R>, ErrOf<This> | ErrOf<R>, This>;
  recoverIf<This, P extends boolean | PromiseLike<boolean>, U>(this: This, predicate: (error: ErrOf<This>) => P, handler: (error: ErrOf<This>) => U & ResultOnly<Awaited<U>>): LiftResult<P | U, OkOf<This> | FlatOk<Awaited<U>>, ErrOf<This> | FlatErr<Awaited<U>>, This>;
  recoverIf<This, U>(this: This, predicate: (error: ErrOf<This>) => boolean | PromiseLike<boolean>, handler: (error: ErrOf<This>) => U & AsyncOnly<U>): LiftResult<U, OkOf<This> | Awaited<U>, ErrOf<This>, This>;
  recoverIf<This, P extends boolean | PromiseLike<boolean>, U>(this: This, predicate: (error: ErrOf<This>) => P, handler: (error: ErrOf<This>) => U): LiftResult<P, OkOf<This> | U, ErrOf<This>, This>;
  recoverIf(predicate: (error: unknown) => boolean, handler: (error: unknown) => unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [predicate, handler], settlePending);
    }

    const { error } = this;

    return attempt(() => predicate(error), (isMatching) => isMatching
      ? attempt(() => handler(error), okOrResult)
      : err(error));
  }

  /**
   * Replaces an `Err` with the Result of a fallback computation. A `Defect` is returned as it is.
   *
   * @param handler - Called with the error of an `Err`. Returns a `Result`, an `AsyncResult`, a promise of a `Result`, or an Optional: a `Some` becomes an `Ok`, `None` an `Err` of a `NoneError`.
   * @returns The Result returned by the callback; a `Defect` when the callback throws, its promise rejects or it returns something else than a Result or an Optional.
   */
  orElse<This, R extends ResultLike>(this: This, handler: (error: ErrOf<This>) => R): LiftResult<R, OkOf<This> | OkOf<R>, ErrOf<R>, This>;
  orElse(handler: (error: unknown) => unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [handler], settlePending);
    }

    const { error } = this;

    return attempt(() => handler(error), expectResult);
  }

  /**
   * Replaces an `Err` with another Result. A `Defect` is returned as it is.
   *
   * @param other - A `Result`, an `AsyncResult`, a promise of a `Result`, or an Optional (a `Some` becomes an `Ok`, `None` an `Err` of a `NoneError`). A promise makes the chain async.
   * @returns The same `Ok` or `Defect`, or the other Result for an `Err`; a `Defect` when the promise rejects or it is something else than a Result or an Optional.
   * @example
   * err('not found').or(ok(GUEST)); // SyncResult<User, never>
   */
  or<This, R extends ResultLike>(this: This, other: R): LiftResult<R, OkOf<This> | OkOf<R>, ErrOf<R>, This>;
  or(other: unknown): unknown {
    if (!this.isErr()) {
      return skip(this, [other], settlePending);
    }

    return attempt(() => other, expectResult);
  }

  /**
   * Turns a `Defect` into an `Ok`.
   *
   * @param handler - Called with the cause of a `Defect`, returns the recovered value. A promise makes the chain async. A returned Result is flattened.
   * @returns An `Ok` of the recovered value, or the Result the handler returned; a `Defect` of the new cause when the callback throws or its promise rejects.
   */
  recoverDefect<This, U>(this: This, handler: (cause: unknown) => U & AnyOnly<Awaited<U>>): LiftResult<U, AnyToUnknown<Awaited<U>>, ErrOf<This>, This>;
  recoverDefect<This, R extends ReturnedResult>(this: This, handler: (cause: unknown) => R): LiftResult<R, OkOf<This> | OkOf<R>, ErrOf<This> | ErrOf<R>, This>;
  recoverDefect<This, U>(this: This, handler: (cause: unknown) => U & ResultOnly<Awaited<U>>): LiftResult<U, OkOf<This> | FlatOk<Awaited<U>>, ErrOf<This> | FlatErr<Awaited<U>>, This>;
  recoverDefect<This, U>(this: This, handler: (cause: unknown) => U & AsyncOnly<U>): LiftResult<U, OkOf<This> | Awaited<U>, ErrOf<This>, This>;
  recoverDefect<This, U>(this: This, handler: (cause: unknown) => U): ModeResult<OkOf<This> | U, ErrOf<This>, This>;
  recoverDefect(handler: (cause: unknown) => unknown): unknown {
    if (!this.isDefect()) {
      return skip(this, [handler], settlePending);
    }

    const { cause } = this;

    return attempt(() => handler(cause), okOrResult);
  }

  /**
   * Turns a `Defect` into a typed `Err`, which adds the new error type to the Result.
   *
   * @param handler - Called with the cause of a `Defect`, returns the error. A promise makes the chain async.
   * @returns An `Err` of the returned error; a `Defect` of the new cause when the callback throws or its promise rejects.
   * @example
   * Result.try(() => JSON.parse(text)).catchDefect((cause) => new MalformedJson(cause));
   */
  catchDefect<This, const F extends ErrorLiteral>(this: This, handler: (cause: unknown) => F & AnyOnly<Awaited<F>>): LiftResult<F, OkOf<This>, ErrOf<This> | AnyToUnknown<Awaited<F>>, This>;
  catchDefect<This, const F extends ErrorLiteral>(this: This, handler: (cause: unknown) => F & AsyncOnly<F>): LiftResult<F, OkOf<This>, ErrOf<This> | Awaited<F>, This>;
  catchDefect<This, const F extends ErrorLiteral>(this: This, handler: (cause: unknown) => F): ModeResult<OkOf<This>, ErrOf<This> | F, This>;
  catchDefect(handler: (cause: unknown) => unknown): unknown {
    if (!this.isDefect()) {
      return skip(this, [handler], settlePending);
    }

    const { cause } = this;

    return attempt(() => handler(cause), err);
  }

  /**
   * Replaces the value of an `Ok` with another Result. The error types of both Results accumulate.
   *
   * @param other - A `Result`, an `AsyncResult`, a promise of a `Result`, or an Optional (a `Some` becomes an `Ok`, `None` an `Err` of a `NoneError`). A promise makes the chain async.
   * @returns The other Result for an `Ok`, or the same `Err` or `Defect`; a `Defect` when the promise rejects or it is something else than a Result or an Optional.
   * @example
   * ok(1).and(ok('next')); // SyncResult<string, never>
   */
  and<This, R extends ResultLike>(this: This, other: R): LiftResult<R, OkOf<R>, ErrOf<This> | ErrOf<R>, This>;
  and(other: unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [other], settlePending);
    }

    return attempt(() => other, expectResult);
  }

  /**
   * Pairs the value of an `Ok` with the value of another Result. The error types of both Results accumulate.
   *
   * @param other - A `Result`, an `AsyncResult`, a promise of a `Result`, or an Optional (a `Some` becomes an `Ok`, `None` an `Err` of a `NoneError`). A promise makes the chain async.
   * @returns An `Ok` of both values, or the first `Err` or `Defect`; a `Defect` when the promise rejects or it is something else than a Result or an Optional.
   * @example
   * ok(user).zip(fetchSettings(user.id)); // AsyncResult<[User, Settings], NotFound>
   */
  zip<This, R extends ResultLike>(this: This, other: R): LiftResult<R, [OkOf<This>, OkOf<R>], ErrOf<This> | ErrOf<R>, This>;
  zip(other: unknown): unknown {
    if (!this.isOk()) {
      return skip(this, [other], settlePending);
    }

    const { value } = this;

    return attempt(() => other, (produced) => expectResult(produced).map((otherValue) => [
      value,
      otherValue,
    ]));
  }

  /**
   * Returns the value of an `Ok`.
   *
   * @param message - Optional: the message of the error thrown for an `Err`. By default, it describes the error.
   * @returns The value of an `Ok`.
   * @throws {UnwrapError} For an `Err`, with the error as `cause`.
   * @throws The original cause for a `Defect`.
   * @example
   * err({ status: 404 }).unwrap(); // throws UnwrapError: Called unwrap on an Err: {"status":404}
   * err({ status: 404 }).unwrap('User not found'); // throws UnwrapError: User not found
   */
  unwrap<This>(this: This, message?: string): ModeValue<OkOf<This>, This>;
  unwrap(message?: string): unknown {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      return variant.value;
    }

    if (variant.kind === 'err') {
      throw new UnwrapError(message ?? `Called unwrap on an Err: ${describeValue(variant.error)}`, {
        cause: variant.error,
      });
    }

    throw variant.cause;
  }

  /**
   * Returns the error of an `Err`.
   *
   * @returns The error of an `Err`.
   * @throws {UnwrapError} For an `Ok`, with the value as `cause`.
   * @throws The original cause for a `Defect`.
   */
  unwrapErr<This>(this: This): ModeValue<ErrOf<This>, This>;
  unwrapErr(): unknown {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      throw new UnwrapError(`Called unwrapErr on an Ok: ${describeValue(variant.value)}`, {
        cause: variant.value,
      });
    }

    if (variant.kind === 'err') {
      return variant.error;
    }

    throw variant.cause;
  }

  /**
   * Returns the value of an `Ok`, or a fallback for an `Err` or a `Defect`.
   *
   * @param fallback - Returned for an `Err` or a `Defect`.
   * @returns The value of an `Ok`, or the fallback.
   */
  unwrapOr<This, U>(this: This, fallback: U): ModeValue<OkOf<This> | U, This>;
  unwrapOr(fallback: unknown): unknown {
    return this.isOk()
      ? this.value
      : fallback;
  }

  /**
   * Returns the value of an `Ok`, or computes a fallback for an `Err` or a `Defect`.
   *
   * @param computeFallback - Called for an `Err` or a `Defect`, returns the fallback.
   * @returns The value of an `Ok`, or the computed fallback.
   */
  unwrapOrElse<This, U>(this: This, computeFallback: () => U): ModeValue<OkOf<This> | U, This>;
  unwrapOrElse(computeFallback: () => unknown): unknown {
    return this.isOk()
      ? this.value
      : computeFallback();
  }

  /**
   * Returns the value of an `Ok` or the error of an `Err`.
   *
   * @returns The value or the error.
   * @throws The original cause for a `Defect`.
   */
  merge<This>(this: This): ModeValue<OkOf<This> | ErrOf<This>, This>;
  merge(): unknown {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      return variant.value;
    }

    if (variant.kind === 'err') {
      return variant.error;
    }

    throw variant.cause;
  }

  /**
   * Handles every variant of the Result. All three handlers are required.
   *
   * @param handlers - One handler for `ok`, `err` and `defect` each.
   * @returns What the handler of the variant returns.
   * @example
   * result.match({
   *   ok: (user) => user.name,
   *   err: (error) => error.message,
   *   defect: () => 'internal error',
   * });
   */
  match<This, OkReturn extends LiteralReturn, ErrReturn extends LiteralReturn, DefectReturn extends LiteralReturn>(this: This, handlers: ResultMatcher<OkOf<This>, ErrOf<This>, OkReturn, ErrReturn, DefectReturn>): ModeValue<OkReturn | ErrReturn | DefectReturn, This>;
  match(handlers: ResultMatcher<T, E, unknown, unknown, unknown>): unknown {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      return handlers.ok(variant.value);
    }

    if (variant.kind === 'err') {
      return handlers.err(variant.error);
    }

    return handlers.defect(variant.cause);
  }

  /**
   * Converts the Result to a plain object that survives `JSON.stringify`. `Result.fromJSON` converts it back.
   *
   * @returns The kind and the payload. An `Error` as the error of an `Err` or the cause of a `Defect` is kept as its name, message and stack, unless it has a `toJSON` method: then `JSON.stringify` calls that one.
   * @example
   * JSON.stringify(ok(1)); // '{"kind":"ok","value":1}'
   * JSON.stringify(err(new Error('down'))); // '{"kind":"err","error":{"name":"Error","message":"down","stack":"…"},"errorIsError":true}'
   */
  toJSON<This>(this: This): ResultJSON<OkOf<This>, ErrOf<This>>;
  toJSON(): ResultJSON<T, E> {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      return variant;
    }

    if (variant.kind === 'err') {
      return needsSerializing(variant.error)
        ? {
          kind: variant.kind,
          error: serializeError(variant.error),
          errorIsError: true,
        }
        : {
          kind: variant.kind,
          error: variant.error,
          errorIsError: false,
        };
    }

    if (needsSerializing(variant.cause)) {
      return {
        kind: variant.kind,
        cause: serializeError(variant.cause),
        causeIsError: true,
      };
    }

    return {
      kind: variant.kind,
      cause: variant.cause,
      causeIsError: false,
    };
  }

  /**
   * Iterates over the value of an `Ok`: once for an `Ok`, never for an `Err` or a `Defect`.
   *
   * @yields The value of an `Ok`.
   * @returns An iterator of the value.
   * @example
   * [...ok(1)]; // [1]
   * [...err('failed')]; // []
   */
  *[Symbol.iterator](): Generator<T, void, undefined> {
    const variant = this.describe();

    if (variant.kind === 'ok') {
      yield variant.value;
    }
  }

  /**
   * Continues the chain as an AsyncResult, without changing the outcome.
   *
   * @returns An AsyncResult of the same Result.
   */
  toAsync<This>(this: This): AsyncResult<OkOf<This>, ErrOf<This>>;
  toAsync(): unknown {
    return settlePending(Promise.resolve(this));
  }

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and payload of the variant.
   */
  protected abstract describe(): ResultVariant<T, E>;
}

/**
 * The variant of a Result that holds a value. Create one with `ok(value)`; the class is exported for `instanceof` and types.
 */
export class Ok<T, E = never> extends ResultCore<T, E> {
  readonly kind = 'ok' as const;

  /**
   * The value.
   */
  readonly value: T;

  /**
   * Creates an `Ok`. Use `ok(value)` instead.
   *
   * @param value - The value.
   * @internal
   */
  constructor(value: T) {
    super();
    this.value = value;
  }

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and the value.
   */
  protected describe(): ResultVariant<T, E> {
    return {
      kind: this.kind,
      value: this.value,
    };
  }
}

/**
 * The variant of a Result that holds an expected error, one of the type `E`. Create one with `err(error)`; the class is exported for `instanceof` and types.
 */
export class Err<T = never, E = unknown> extends ResultCore<T, E> {
  readonly kind = 'err' as const;

  /**
   * The error.
   */
  readonly error: E;

  /**
   * Creates an `Err`. Use `err(error)` instead.
   *
   * @param error - The error.
   * @internal
   */
  constructor(error: E) {
    super();
    this.error = error;
  }

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and the error.
   */
  protected describe(): ResultVariant<T, E> {
    return {
      kind: this.kind,
      error: this.error,
    };
  }
}

/**
 * The variant of a Result that holds an unexpected failure: what a callback threw, or why a promise rejected. A chain creates it; the class is exported for `instanceof` and types.
 *
 * @note A Defect is not part of `E`: the error-side methods skip it, and `tapDefect`, `recoverDefect` and `catchDefect` handle it.
 */
export class Defect<T = never, E = never> extends ResultCore<T, E> {
  readonly kind = 'defect' as const;

  /**
   * What was thrown, or the rejection reason.
   */
  readonly cause: unknown;

  /**
   * Creates a `Defect`. Defects come from callbacks that throw or reject.
   *
   * @param cause - What was thrown, or the rejection reason.
   * @internal
   */
  constructor(cause: unknown) {
    super();
    this.cause = cause;
  }

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and the cause.
   */
  protected describe(): ResultVariant<T, E> {
    return {
      kind: this.kind,
      cause: this.cause,
    };
  }
}

makeSettledAwaitable(ResultCore.prototype);
delegateResultMethods(settlePending);

/**
 * Creates a successful Result.
 *
 * @param value - The value. Without a value, the Result holds `undefined` and its value type is `void`.
 * @returns An `Ok` of the value. Its error type is `never`, unless you pass one as the second type argument.
 * @note A value typed `any` gives a `SyncResult<unknown, never>`, so that reading it needs narrowing.
 * @example
 * ```ts
 * ok(1); // SyncResult<number, never>
 * ok<number, 'not found'>(1); // SyncResult<number, 'not found'>
 * ok(); // SyncResult<void, never>
 * ```
 */
export function ok<T extends void = void, E = never>(): SyncResult<T, E>;
export function ok<T, E = never>(value: T & AnyOnly<T>): SyncResult<AnyToUnknown<T>, E>;
export function ok<T, E = never>(value: T): SyncResult<T, E>;
export function ok(value?: unknown): UnknownResult {
  const result = new Ok(value);

  Object.freeze(result);

  return result;
}

/**
 * Creates a failed Result.
 *
 * @param error - The error.
 * @returns An `Err` of the error.
 * @note An error typed `any` gives a `SyncResult<never, unknown>`, so that reading it needs narrowing.
 */
export function err<const E extends ErrorLiteral>(error: E & AnyOnly<E>): SyncResult<never, AnyToUnknown<E>>;
export function err<const E extends ErrorLiteral>(error: E): SyncResult<never, E>;
export function err(error: unknown): UnknownResult {
  const result = new Err(error);

  Object.freeze(result);

  return result;
}

/**
 * Creates a Result for an unexpected failure.
 *
 * @param cause - What was thrown, or the rejection reason.
 * @returns A `Defect` of the cause.
 * @internal
 */
export function defect(cause: unknown): SyncResult<never, never> {
  const result = new Defect(cause);

  Object.freeze(result);

  return result;
}

/**
 * Checks whether a value is a settled Result.
 *
 * @param value - The value to check.
 * @returns `true` for an `Ok`, an `Err` or a `Defect`.
 * @internal
 */
export function isResult(value: unknown): value is UnknownResult {
  return value instanceof ResultCore;
}

/**
 * Settles what a value callback produced: a Result is kept as it is, anything else becomes an `Ok`.
 *
 * @param produced - The settled value the callback returned.
 * @returns The Result itself, or an `Ok` of the value.
 * @internal
 */
export function okOrResult(produced: unknown): UnknownResult {
  return isResult(produced)
    ? produced
    : ok(produced);
}

/**
 * Runs a callback and settles its outcome. A promise turns the outcome into an AsyncResult; a throw or a rejection into a `Defect`.
 *
 * @param run - The callback to run.
 * @param settle - Builds the Result from what the callback produced, once it is no longer pending.
 * @returns The settled Result, or an AsyncResult that never rejects.
 * @internal
 */
export function attempt(run: () => unknown, settle: Settle): UnknownResult | AsyncResult<unknown> {
  try {
    const produced = run();

    if (!isPending(produced)) {
      return settle(produced);
    }

    const settled = Promise
      .resolve(produced)
      .then(
        (resolved) => attempt(() => resolved, settle),
        defect,
      );

    return pend(settled);
  } catch (cause) {
    return defect(cause);
  }
}

/**
 * Passes a Result through, converts an Optional, and turns anything else into a `Defect`.
 *
 * @param produced - What a `flatMap` or `orElse` callback returned, or a member of `Result.all`, once settled.
 * @returns The Result; an `Ok` of the value of a `Some`; an `Err` of a `NoneError` for `None`; a `Defect` with a `TypeError` for anything else.
 * @internal
 */
export function expectResult(produced: unknown): UnknownResult {
  if (isResult(produced)) {
    return produced;
  }

  if (!isBrandedOptional(produced)) {
    return defect(new TypeError('Expected a Result or an Optional'));
  }

  const optional = produced.toJSON();

  return optional.kind === 'some'
    ? ok(optional.value)
    : err(new NoneError());
}

/**
 * Wraps a promise of a Result into an AsyncResult.
 *
 * @param settled - A promise that resolves to a Result and never rejects.
 * @returns The AsyncResult.
 */
function pend(settled: PromiseLike<UnknownResult>): AsyncResult<unknown>;
function pend(settled: PromiseLike<UnknownResult>): unknown {
  return new PendingResult(settled);
}

/**
 * Settles a promise of what a Result method returned into an AsyncResult.
 *
 * @param produced - A promise of a Result, an AsyncResult or anything else.
 * @returns An AsyncResult that never rejects: a rejection or a non-Result becomes a `Defect`.
 * @internal
 */
export function settlePending(produced: PromiseLike<unknown>): UnknownResult | AsyncResult<unknown> {
  return attempt(() => produced, expectResult);
}
