import { isNullish } from '#lonad/internal/is-nullish';
import { brandOptional } from '#lonad/internal/optional-brand';
import {
  isPending,
  makeSettledAwaitable,
} from '#lonad/internal/settled';
import { skip } from '#lonad/internal/skip';
import type {
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  LiftMode,
  ModeValue,
} from '#lonad/internal/type-utils';
import { UnwrapError } from '#lonad/internal/unwrap-error';
import {
  type AsyncOptional,
  delegateOptionalMethods,
  PendingOptional,
} from '#lonad/optional/async-optional';
import {
  attempt,
  err,
  isResult,
  type LiftResult,
  type ModeResult,
  ok,
  type Result,
  settlePending,
  type UnknownResult,
} from '#lonad/result/result-core';

export type SyncOptional<T> = Some<T> | None<T>;

export type Optional<T> = SyncOptional<T> | AsyncOptional<T>;

export type UnknownOptional = SyncOptional<unknown>;

/**
 * What the methods and statics that take another Optional accept: an Optional, a Result, or a promise of either.
 *
 * @note A Result counts as a `Some` for an `Ok`, and as `None` for an `Err` or a `Defect`.
 */
export type OptionalLike = UnknownOptional | UnknownResult | PromiseLike<Optional<unknown> | Result<unknown>>;

/**
 * The value type of an Optional, an AsyncOptional, a Result, or a promise of one.
 *
 * @example
 * type City = ValueOf<ReturnType<typeof findCity>>;
 */
export type ValueOf<O> = ExtractSome<Awaited<O>>;

/**
 * `T` without `null` and `undefined`, with an Optional unwrapped: the value type that `from`, `mapNullable` and `prop` keep.
 *
 * @example
 * type Name = PresentValue<string | null | undefined>; // string
 */
export type PresentValue<T> = AnyToUnknown<PresentMember<T>>;

type PresentMember<T> = T extends Some<infer V>
  ? V
  : T extends None<unknown>
    ? never
    : NonNullable<T>;

/**
 * `unknown` when `T` holds an Optional, else `never`: the parameter of an overload that only matches an Optional.
 *
 * @internal
 */
export type OptionalOnly<T> = [Extract<T, UnknownOptional>] extends [never]
  ? never
  : unknown;

/**
 * The Optional a method returns on `This`: a `SyncOptional<T>` on a `SyncOptional`, an `AsyncOptional<T>` on an `AsyncOptional`, and either on an `Optional`.
 */
export type ModeOptional<T, This> = This extends PromiseLike<unknown>
  ? AsyncOptional<T>
  : SyncOptional<T>;

/**
 * The Optional a method returns: async when the chain already is, or when what the callback returned is a promise. When the callback only sometimes returns a promise, it is either one, an `Optional`.
 */
export type LiftOptional<Returned, T, This = undefined> = ModeOptional<T, LiftMode<Returned, This>>;

export type OptionalVariant<T> =
  | {
    kind: 'some';
    value: T;
  }
  | {
    kind: 'none';
  };

/**
 * What `toJSON` gives for an Optional, and what `Optional.fromJSON` reads.
 */
export type OptionalJSON<T> =
  | {
    kind: 'some';
    value: T;
  }
  | {
    kind: 'none';
  };

/**
 * The handlers of `match`, one per variant, both required.
 */
export interface OptionalMatcher<T, SomeReturn, NoneReturn> {
  some: (value: T) => SomeReturn;
  none: () => NoneReturn;
}

type ExtractSome<O> = O extends {
  readonly kind: 'some' | 'ok';
  readonly value: infer T;
}
  ? T
  : never;

type Settle = (produced: unknown) => UnknownOptional | AsyncOptional<unknown>;

export abstract class OptionalCore<T> {
  abstract readonly kind: OptionalVariant<T>['kind'];

  /**
   * Checks whether this Optional holds a value.
   *
   * @returns `true` for a `Some`, and narrows the Optional to it.
   */
  isSome(): this is Some<T> {
    return this.kind === 'some';
  }

  /**
   * Checks whether this Optional is empty.
   *
   * @returns `true` for `None`, and narrows the Optional to it.
   */
  isNone(): this is None<T> {
    return this.kind === 'none';
  }

  /**
   * Checks whether this Optional holds a value that satisfies a predicate.
   *
   * @param predicate - Called with the value of a `Some`.
   * @returns `true` for a `Some` whose value satisfies the predicate.
   */
  isSomeAnd<This>(this: This, predicate: (value: ValueOf<This>) => boolean): ModeValue<boolean, This>;
  isSomeAnd(predicate: (value: T) => boolean): unknown {
    return this.isSome() && predicate(this.value);
  }

  /**
   * Transforms the value of a `Some`. Whatever the callback returns is kept, `undefined` and `null` included.
   *
   * @param transform - Called with the value of a `Some`. A promise makes the chain async.
   * @returns A `Some` of the transformed value, or `None`.
   * @example
   * some(2).map((value) => value * 2); // SyncOptional<number>
   * some(2).map(() => undefined); // Some(undefined), use mapNullable to collapse
   */
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AnyOnly<Awaited<U>>): LiftOptional<U, AnyToUnknown<Awaited<U>>, This>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AsyncOnly<U>): LiftOptional<U, Awaited<U>, This>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U): ModeOptional<U, This>;
  map(transform: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [transform], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => transform(value), some);
  }

  /**
   * Transforms the value of a `Some`, and collapses a missing result to `None`: `null`, `undefined` or `None`.
   *
   * @param transform - Called with the value of a `Some`. A promise makes the chain async.
   * @returns A `Some` of the transformed value, the Optional it returned, or `None` when it is nullish.
   * @example
   * some(user).mapNullable((found) => found.address); // SyncOptional<Address>
   */
  mapNullable<This, U>(this: This, transform: (value: ValueOf<This>) => U & AnyOnly<Awaited<U>>): LiftOptional<U, PresentValue<Awaited<U>>, This>;
  mapNullable<This, U>(this: This, transform: (value: ValueOf<This>) => U & OptionalOnly<Awaited<U>>): LiftOptional<U, PresentValue<Awaited<U>>, This>;
  mapNullable<This, U>(this: This, transform: (value: ValueOf<This>) => U & AsyncOnly<U>): LiftOptional<U, NonNullable<Awaited<U>>, This>;
  mapNullable<This, U>(this: This, transform: (value: ValueOf<This>) => U): ModeOptional<NonNullable<U>, This>;
  mapNullable(transform: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [transform], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => transform(value), collapse);
  }

  /**
   * Chains a computation that returns an Optional.
   *
   * @param transform - Called with the value of a `Some`. Returns an `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result: an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`.
   * @returns The Optional returned by the callback, or `None`.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result.
   */
  flatMap<This, R extends OptionalLike>(this: This, transform: (value: ValueOf<This>) => R): LiftOptional<R, ValueOf<R>, This>;
  flatMap(transform: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [transform], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => transform(value), expectOptional);
  }

  /**
   * Keeps a `Some` whose value satisfies a predicate, and turns any other `Some` into `None`.
   *
   * @param predicate - Called with the value of a `Some`. A type guard narrows the value; a promise makes the chain async.
   * @returns The same `Some`, or `None`.
   */
  filter<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S): ModeOptional<S, This>;
  filter<This, P extends boolean | PromiseLike<boolean>>(this: This, predicate: (value: ValueOf<This>) => P): LiftOptional<P, ValueOf<This>, This>;
  filter(predicate: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [predicate], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => predicate(value), (isKept) => isKept
      ? some(value)
      : none);
  }

  /**
   * Turns a `Some` whose value satisfies a predicate into `None`, and keeps any other `Some`. The opposite of `filter`.
   *
   * @param predicate - Called with the value of a `Some`. A type guard removes its type from the value; a promise makes the chain async.
   * @returns The same `Some`, or `None`.
   * @example
   * from(name).reject(isEmpty); // SyncOptional<string>
   * some(value).reject(isNull); // SyncOptional<Exclude<typeof value, null>>
   */
  reject<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S): ModeOptional<Exclude<ValueOf<This>, S>, This>;
  reject<This, P extends boolean | PromiseLike<boolean>>(this: This, predicate: (value: ValueOf<This>) => P): LiftOptional<P, ValueOf<This>, This>;
  reject(predicate: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [predicate], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => predicate(value), (isRejected) => isRejected
      ? none
      : some(value));
  }

  /**
   * Runs a side effect with the value of a `Some`, and returns the Optional unchanged.
   *
   * @param effect - Called with the value of a `Some`. A promise makes the chain async, and is awaited before the chain continues.
   * @returns The same Optional.
   */
  tap<This, U>(this: This, effect: (value: ValueOf<This>) => U & AsyncOnly<U>): LiftOptional<U, ValueOf<This>, This>;
  tap<This>(this: This, effect: (value: ValueOf<This>) => unknown): ModeOptional<ValueOf<This>, This>;
  tap(effect: (value: T) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [effect], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => effect(value), () => some(value));
  }

  /**
   * Replaces `None` with an alternative Optional. A `Some` is returned as it is.
   *
   * @param alternative - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`). A promise makes the chain async.
   * @returns The same `Some`, or the alternative.
   * @throws {TypeError} When the alternative is neither an Optional nor a Result.
   * @example
   * from(query.lang).or(some(DEFAULT_LANG));
   */
  or<This, R extends OptionalLike>(this: This, alternative: R): LiftOptional<R, ValueOf<This> | ValueOf<R>, This>;
  or(alternative: unknown): unknown {
    if (this.isSome()) {
      return skip(this, [alternative], settlePendingOptional);
    }

    return proceed(() => alternative, expectOptional);
  }

  /**
   * Replaces `None` with the Optional of a fallback computation. A `Some` is returned as it is.
   *
   * @param computeAlternative - Called for `None`. Returns an `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`). A promise makes the chain async.
   * @returns The same `Some`, or the computed alternative.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result.
   * @example
   * fromCache(key).orElse(() => fromDatabase(key));
   */
  orElse<This, R extends OptionalLike>(this: This, computeAlternative: () => R): LiftOptional<R, ValueOf<This> | ValueOf<R>, This>;
  orElse(computeAlternative: () => unknown): unknown {
    if (this.isSome()) {
      return skip(this, [computeAlternative], settlePendingOptional);
    }

    return proceed(computeAlternative, expectOptional);
  }

  /**
   * Replaces a `Some` with another Optional. `None` is returned as it is.
   *
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`). A promise makes the chain async.
   * @returns The other Optional for a `Some`, or `None`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   * @example
   * from(user.isAdmin ? user : undefined).and(from(auditLog)); // SyncOptional<AuditLog>
   */
  and<This, R extends OptionalLike>(this: This, other: R): LiftOptional<R, ValueOf<R>, This>;
  and(other: unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [other], settlePendingOptional);
    }

    return proceed(() => other, expectOptional);
  }

  /**
   * Pairs the value of a `Some` with the value of another Optional.
   *
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`). A promise makes the chain async.
   * @returns A `Some` of both values, or `None` when either is `None`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   * @example
   * from(user.firstName).zip(from(user.lastName)); // SyncOptional<[string, string]>
   */
  zip<This, R extends OptionalLike>(this: This, other: R): LiftOptional<R, [ValueOf<This>, ValueOf<R>], This>;
  zip(other: unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [other], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => other, (produced) => expectOptional(produced).map((otherValue) => [
      value,
      otherValue,
    ]));
  }

  /**
   * Keeps the value when exactly one of two Optionals holds one.
   *
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` or a `Defect` becomes `None`). A promise makes the chain async.
   * @returns The `Some` of the two, or `None` when both or neither are `Some`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   */
  xor<This, R extends OptionalLike>(this: This, other: R): LiftOptional<R, ValueOf<This> | ValueOf<R>, This>;
  xor(other: unknown): unknown {
    return proceed(() => other, (produced) => {
      const otherOptional = expectOptional(produced);

      if (this.isSome() === otherOptional.isSome()) {
        return none;
      }

      return this.isSome()
        ? this
        : otherOptional;
    });
  }

  /**
   * Reads a property of the value, and collapses a missing property to `None`: `null`, `undefined` or `None`.
   *
   * @param key - The property to read.
   * @returns A `Some` of the property, the Optional it holds, or `None` when it is nullish.
   * @example
   * from(user).prop('address').prop('zip'); // SyncOptional<string>
   */
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & AnyOnly<V>): ModeOptional<PresentValue<V>, This>;
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & OptionalOnly<V>): ModeOptional<PresentValue<V>, This>;
  prop<This, K extends keyof ValueOf<This>>(this: This, key: K): ModeOptional<NonNullable<ValueOf<This>[K]>, This>;
  prop(key: keyof T): unknown {
    if (!this.isSome()) {
      return none;
    }

    return collapse(this.value[key]);
  }

  /**
   * Returns the value of a `Some`.
   *
   * @param message - Optional: the message of the error thrown for `None`.
   * @returns The value of a `Some`.
   * @throws {UnwrapError} For `None`.
   */
  unwrap<This>(this: This, message?: string): ModeValue<ValueOf<This>, This>;
  unwrap(message = 'Called unwrap on a None'): unknown {
    if (!this.isSome()) {
      throw new UnwrapError(message);
    }

    return this.value;
  }

  /**
   * Returns the value of a `Some`, or a fallback for `None`.
   *
   * @param fallback - Returned for `None`.
   * @returns The value of a `Some`, or the fallback.
   */
  unwrapOr<This, U>(this: This, fallback: U): ModeValue<ValueOf<This> | U, This>;
  unwrapOr(fallback: unknown): unknown {
    return this.isSome()
      ? this.value
      : fallback;
  }

  /**
   * Returns the value of a `Some`, or computes a fallback for `None`.
   *
   * @param computeFallback - Called for `None`, returns the fallback.
   * @returns The value of a `Some`, or the computed fallback.
   */
  unwrapOrElse<This, U>(this: This, computeFallback: () => U): ModeValue<ValueOf<This> | U, This>;
  unwrapOrElse(computeFallback: () => unknown): unknown {
    return this.isSome()
      ? this.value
      : computeFallback();
  }

  /**
   * Returns the value of a `Some`, or `null` for `None`.
   *
   * @returns The value, or `null`.
   */
  toNullable<This>(this: This): ModeValue<ValueOf<This> | null, This>;
  toNullable(): unknown {
    return this.unwrapOr(null);
  }

  /**
   * Returns the value of a `Some`, or `undefined` for `None`.
   *
   * @returns The value, or `undefined`.
   */
  toUndefined<This>(this: This): ModeValue<ValueOf<This> | undefined, This>;
  toUndefined(): unknown {
    return this.unwrapOr(undefined);
  }

  /**
   * Handles both variants of the Optional. Both handlers are required.
   *
   * @param handlers - One handler for `some` and `none` each.
   * @returns What the handler of the variant returns.
   * @example
   * user.match({
   *   some: (found) => found.name,
   *   none: () => 'anonymous',
   * });
   */
  match<This, SomeReturn, NoneReturn>(this: This, handlers: OptionalMatcher<ValueOf<This>, SomeReturn, NoneReturn>): ModeValue<SomeReturn | NoneReturn, This>;
  match(handlers: OptionalMatcher<T, unknown, unknown>): unknown {
    return this.isSome()
      ? handlers.some(this.value)
      : handlers.none();
  }

  /**
   * Converts the Optional to a Result, with an error for `None`.
   *
   * @param error - The error of the `Err` for `None`.
   * @returns An `Ok` of the value, or an `Err` of the error.
   */
  okOr<This, const F>(this: This, error: F & AnyOnly<F>): ModeResult<ValueOf<This>, AnyToUnknown<F>, This>;
  okOr<This, const F>(this: This, error: F): ModeResult<ValueOf<This>, F, This>;
  okOr(error: unknown): unknown {
    return this.isSome()
      ? ok(this.value)
      : err(error);
  }

  /**
   * Converts the Optional to a Result, with a computed error for `None`.
   *
   * @param computeError - Called for `None`, returns the error. A promise makes the Result async.
   * @returns An `Ok` of the value, or an `Err` of the error; a `Defect` when the callback throws or its promise rejects.
   */
  okOrElse<This, const F>(this: This, computeError: () => F & AnyOnly<Awaited<F>>): LiftResult<F, ValueOf<This>, AnyToUnknown<Awaited<F>>, This>;
  okOrElse<This, const F>(this: This, computeError: () => F & AsyncOnly<F>): LiftResult<F, ValueOf<This>, Awaited<F>, This>;
  okOrElse<This, const F>(this: This, computeError: () => F): ModeResult<ValueOf<This>, F, This>;
  okOrElse(computeError: () => unknown): unknown {
    if (this.isSome()) {
      return skip(ok(this.value), [computeError], settlePending);
    }

    return attempt(computeError, err);
  }

  /**
   * Converts the Optional to a plain object that survives `JSON.stringify`. `Optional.fromJSON` converts it back.
   *
   * @returns The kind, and the value of a `Some`.
   * @note `JSON.stringify` drops a value of `undefined`, and `Optional.fromJSON` reads the missing value back as `undefined`, so `Some(undefined)` survives the round-trip.
   * @example
   * JSON.stringify(some(1)); // '{"kind":"some","value":1}'
   * JSON.stringify(none); // '{"kind":"none"}'
   */
  toJSON(): OptionalJSON<T> {
    if (!this.isSome()) {
      return {
        kind: 'none',
      };
    }

    return {
      kind: 'some',
      value: this.value,
    };
  }

  /**
   * Iterates over the value of a `Some`: once for a `Some`, never for `None`.
   *
   * @yields The value of a `Some`.
   * @returns An iterator of the value.
   * @example
   * [...some(1)]; // [1]
   * [...none]; // []
   */
  *[Symbol.iterator](): Generator<T, void, undefined> {
    if (this.isSome()) {
      yield this.value;
    }
  }

  /**
   * Continues the chain as an AsyncOptional, without changing the outcome.
   *
   * @returns An AsyncOptional of the same Optional.
   */
  toAsync<This>(this: This): AsyncOptional<ValueOf<This>>;
  toAsync(): unknown {
    return settlePendingOptional(Promise.resolve(this));
  }
}

/**
 * The variant of an Optional that holds a value, `undefined` and `null` included. Create one with `some(value)`; the class is exported for `instanceof` and types.
 */
export class Some<T> extends OptionalCore<T> {
  readonly kind = 'some' as const;

  /**
   * The value.
   */
  readonly value: T;

  /**
   * Creates a `Some`. Use `some(value)` instead.
   *
   * @param value - The value, `undefined` and `null` included.
   * @internal
   */
  constructor(value: T) {
    super();
    this.value = value;
  }
}

/**
 * The variant of an Optional that holds no value. Use the `none` constant; the class is exported for `instanceof` and types.
 */
export class None<T = never> extends OptionalCore<T> {
  readonly kind = 'none' as const;
}

makeSettledAwaitable(OptionalCore.prototype);
brandOptional(OptionalCore.prototype);
delegateOptionalMethods(settlePendingOptional, settlePending);

/**
 * The Optional that holds no value. It fits every `SyncOptional<T>`.
 *
 * @note Check for it with `isNone()`, not `===`: awaiting it gives a copy.
 * @example
 * const nickname: SyncOptional<string> = user.nickname === '' ? none : some(user.nickname);
 */
export const none: SyncOptional<never> = createNone();

/**
 * Creates an Optional that holds a value. The value is kept as it is, `undefined` and `null` included.
 *
 * @param value - The value.
 * @returns A `Some` of the value.
 * @note A value typed `any` gives a `SyncOptional<unknown>`, so that reading it needs narrowing.
 */
export function some<T>(value: T & AnyOnly<T>): SyncOptional<AnyToUnknown<T>>;
export function some<T>(value: T): SyncOptional<T>;
export function some(value: unknown): UnknownOptional {
  const optional = new Some(value);

  Object.freeze(optional);

  return optional;
}

/**
 * Creates an Optional from a value that can be missing: `null`, `undefined` or an Optional. A promise makes the Optional async.
 *
 * @param value - The value, an Optional of it, or a promise of either.
 * @returns A `Some` of the value, the Optional itself, or `None` when the value is `null` or `undefined`.
 * @note A Result is a value like any other here: an `Err` is not missing. Use `Optional.fromResult` to convert one.
 * @example
 * from(map.get(key)); // SyncOptional<Value>
 * from(fetchProfile(id)); // AsyncOptional<Profile>, for a Promise<Profile | undefined>
 */
export function from<T>(value: T & AnyOnly<Awaited<T>>): LiftOptional<T, PresentValue<Awaited<T>>>;
export function from<T>(value: T & OptionalOnly<Awaited<T>>): LiftOptional<T, PresentValue<Awaited<T>>>;
export function from<T>(value: T & AsyncOnly<T>): LiftOptional<T, NonNullable<Awaited<T>>>;
export function from<T>(value: T): SyncOptional<NonNullable<T>>;
export function from(value: unknown): unknown {
  return proceed(() => value, collapse);
}

/**
 * Collapses a missing value to `None`: `null`, `undefined`, or an Optional that is `None`.
 *
 * @param value - The settled value.
 * @returns The Optional itself, `None` for a nullish value, or a `Some` of the value.
 * @internal
 */
export function collapse(value: unknown): UnknownOptional {
  if (isOptional(value)) {
    return value;
  }

  return isNullish(value)
    ? none
    : some(value);
}

/**
 * Checks whether a value is a settled Optional.
 *
 * @param value - The value to check.
 * @returns `true` for a `Some` or `None`.
 * @internal
 */
export function isOptional(value: unknown): value is UnknownOptional {
  return value instanceof OptionalCore;
}

/**
 * Runs a callback and settles its outcome. A promise turns the outcome into an AsyncOptional. A throw propagates, and a rejection rejects the AsyncOptional.
 *
 * @param run - The callback to run.
 * @param settle - Builds the Optional from what the callback produced, once it is no longer pending.
 * @returns The settled Optional, or an AsyncOptional.
 * @internal
 */
export function proceed(run: () => unknown, settle: Settle): UnknownOptional | AsyncOptional<unknown> {
  const produced = run();

  if (!isPending(produced)) {
    return settle(produced);
  }

  return pend(Promise.resolve(produced).then(settle));
}

/**
 * Creates the frozen `None` singleton.
 *
 * @returns The `None` instance.
 */
function createNone(): SyncOptional<never> {
  const empty = new None();

  Object.freeze(empty);

  return empty;
}

/**
 * Passes an Optional through, converts a Result, and throws for anything else.
 *
 * @param produced - What a `flatMap` or `or` callback returned, or a member of `Optional.all`, once settled.
 * @returns The Optional; a `Some` of the value of an `Ok`; `None` for an `Err` or a `Defect`.
 * @throws {TypeError} When the value is neither an Optional nor a Result.
 * @internal
 */
export function expectOptional(produced: unknown): UnknownOptional {
  if (isOptional(produced)) {
    return produced;
  }

  if (!isResult(produced)) {
    throw new TypeError('Expected an Optional or a Result');
  }

  return produced.isOk()
    ? some(produced.value)
    : none;
}

/**
 * Wraps a promise of an Optional into an AsyncOptional.
 *
 * @param settled - A promise that resolves to an Optional.
 * @returns The AsyncOptional.
 */
function pend(settled: PromiseLike<UnknownOptional>): AsyncOptional<unknown>;
function pend(settled: PromiseLike<UnknownOptional>): unknown {
  return new PendingOptional(settled);
}

/**
 * Settles a promise of what an Optional method returned into an AsyncOptional.
 *
 * @param produced - A promise of an Optional, an AsyncOptional or anything else.
 * @returns An AsyncOptional, which rejects with a `TypeError` for a non-Optional.
 */
function settlePendingOptional(produced: PromiseLike<unknown>): UnknownOptional | AsyncOptional<unknown> {
  return proceed(() => produced, expectOptional);
}
