import type { Optional } from '#lonad/index';
import { brandOptional } from '#lonad/internal/optional-brand';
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

/**
 * A value that might be missing: a `Some` holding a value of type `T`, or `None`.
 *
 * @note `Some` can hold any value except `undefined`, which is missing everywhere and gives `None`. `null` is a value like any other.
 * @example
 * const nickname: SyncOptional<string> = from(user.nickname);
 */
export type SyncOptional<T> = Some<T> | None;

export type { Optional };

export type UnknownOptional = SyncOptional<unknown>;

export type ReturnedOptional = UnknownOptional | PromiseLike<Optional<unknown>>;

/**
 * What the methods and statics that take another Optional accept: an Optional, a Result, or a promise of either.
 *
 * @note A Result counts as a `Some` for an `Ok` and as `None` for an `Err`. A `Defect` throws its cause, since an Optional does not catch.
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
 * `T` without `undefined`: the value type a `Some` holds. `undefined`, and the `void` of a callback that returns nothing, are missing and give `None`. `null` is a value like any other.
 *
 * @example
 * type Name = Defined<string | null | undefined>; // string | null
 */
export type Defined<T> = Exclude<T, undefined | void>;

/**
 * `T` without `undefined`, with an Optional unwrapped: the value type that `from`, `Optional.when` and `prop` keep.
 *
 * @example
 * type Name = PresentValue<string | null | undefined>; // string | null
 */
export type PresentValue<T> = AnyToUnknown<PresentMember<T>>;

type PresentMember<T> = T extends Some<infer V>
  ? V
  : T extends None<unknown>
    ? never
    : Defined<T>;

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
export type ModeOptional<T, This> = [Extract<This, PromiseLike<unknown>>] extends [never]
  ? SyncOptional<T>
  : [Exclude<This, PromiseLike<unknown>>] extends [never]
    ? AsyncOptional<T>
    : Optional<T>;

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
  isSome(): this is Some<unknown> {
    return this.kind === 'some';
  }

  /**
   * Checks whether this Optional is empty.
   *
   * @returns `true` for `None`, and narrows the Optional to it.
   */
  isNone(): this is None<unknown> {
    return this.kind === 'none';
  }

  /**
   * Checks whether this Optional holds a value that satisfies a predicate.
   *
   * @param predicate - Called with the value of a `Some`.
   * @returns `true` for a `Some` whose value satisfies the predicate. On a `SyncOptional`, it narrows the Optional to a `Some`.
   */
  isSomeAnd<This extends SyncOptional<unknown>>(this: This, predicate: (value: ValueOf<This>) => boolean): this is Extract<This, Some<unknown>> & Matched;
  isSomeAnd<This>(this: This, predicate: (value: ValueOf<This>) => boolean): ModeValue<boolean, This>;
  isSomeAnd(predicate: (value: unknown) => boolean): unknown {
    return this.isSome() && predicate(this.value);
  }

  /**
   * Transforms the value of a `Some`. Whatever the callback returns is kept, `null` included, except `undefined`, which gives `None`, and an Optional, which is flattened.
   *
   * @param transform - Called with the value of a `Some`. A promise makes the chain async. A returned Optional is flattened, a Result is kept as the value.
   * @returns A `Some` of the transformed value, the Optional the callback returned, or `None`.
   * @example
   * some(2).map((value) => value * 2); // SyncOptional<number>
   * some(user).map((found) => found.nickname); // SyncOptional<string>, None when there is no nickname
   */
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AnyOnly<Awaited<U>>): LiftOptional<U, AnyToUnknown<Awaited<U>>, This>;
  map<This, O extends ReturnedOptional>(this: This, transform: (value: ValueOf<This>) => O): LiftOptional<O, ValueOf<O>, This>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & OptionalOnly<Awaited<U>>): LiftOptional<U, PresentValue<Awaited<U>>, This>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AsyncOnly<U>): LiftOptional<U, Defined<Awaited<U>>, This>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U): ModeOptional<Defined<U>, This>;
  map(transform: (value: unknown) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [transform], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => transform(value), someOrOptional);
  }

  /**
   * Chains a computation that returns an Optional.
   *
   * @param transform - Called with the value of a `Some`. Returns an `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result: an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause.
   * @returns The Optional returned by the callback, or `None`.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result.
   */
  flatMap<This, R extends OptionalLike>(this: This, transform: (value: ValueOf<This>) => R): LiftOptional<R, ValueOf<R>, This>;
  flatMap(transform: (value: unknown) => unknown): unknown {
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
  filter<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S & AnyGuardOnly<S>): ModeOptional<Guarded<ValueOf<This>, S>, This>;
  filter<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S): ModeOptional<S, This>;
  filter<This, P extends boolean | PromiseLike<boolean>>(this: This, predicate: (value: ValueOf<This>) => P): LiftOptional<P, ValueOf<This>, This>;
  filter(predicate: (value: unknown) => unknown): unknown {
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
  reject(predicate: (value: unknown) => unknown): unknown {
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
  tap(effect: (value: unknown) => unknown): unknown {
    if (!this.isSome()) {
      return skip(this, [effect], settlePendingOptional);
    }

    const { value } = this;

    return proceed(() => effect(value), () => some(value));
  }

  /**
   * Replaces `None` with an alternative Optional. A `Some` is returned as it is.
   *
   * @param alternative - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause). A promise makes the chain async.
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
   * @param computeAlternative - Called for `None`. Returns an `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause). A promise makes the chain async.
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
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause). A promise makes the chain async.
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
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause). A promise makes the chain async.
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
   * @param other - An `Optional`, an `AsyncOptional`, a promise of an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause). A promise makes the chain async.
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
   * Reads a property of the value. Whatever the property holds is kept, `null` included, except `undefined`, which gives `None`, and an Optional, which is flattened.
   *
   * @param key - The property to read.
   * @returns A `Some` of the property, the Optional it holds, or `None`.
   * @example
   * some(user).prop('name'); // SyncOptional<string>
   * some(user).prop('nickname'); // SyncOptional<string>, None when there is no nickname
   */
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & AnyOnly<V>): ModeOptional<PresentValue<V>, This>;
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & OptionalOnly<V>): ModeOptional<PresentValue<V>, This>;
  prop<This, K extends keyof ValueOf<This>>(this: This, key: K): ModeOptional<Defined<ValueOf<This>[K]>, This>;
  prop(key: keyof T): unknown {
    const variant = this.describe();

    if (variant.kind === 'none') {
      return none;
    }

    return someOrOptional(variant.value[key]);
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
   * @note `Some(null)` gives `null` too: use `toUndefined` or `match` to tell it apart from `None`.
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
  match<This, SomeReturn extends LiteralReturn, NoneReturn extends LiteralReturn>(this: This, handlers: OptionalMatcher<ValueOf<This>, SomeReturn, NoneReturn>): ModeValue<SomeReturn | NoneReturn, This>;
  match(handlers: OptionalMatcher<unknown, unknown, unknown>): unknown {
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
  okOr<This, const F extends ErrorLiteral>(this: This, error: F & AnyOnly<F>): ModeResult<ValueOf<This>, AnyToUnknown<F>, This>;
  okOr<This, const F extends ErrorLiteral>(this: This, error: F): ModeResult<ValueOf<This>, F, This>;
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
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F & AnyOnly<Awaited<F>>): LiftResult<F, ValueOf<This>, AnyToUnknown<Awaited<F>>, This>;
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F & AsyncOnly<F>): LiftResult<F, ValueOf<This>, Awaited<F>, This>;
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F): ModeResult<ValueOf<This>, F, This>;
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
   * @example
   * JSON.stringify(some(1)); // '{"kind":"some","value":1}'
   * JSON.stringify(none); // '{"kind":"none"}'
   */
  toJSON<This>(this: This): OptionalJSON<ValueOf<This>>;
  toJSON(): OptionalJSON<T> {
    return this.describe();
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
    const variant = this.describe();

    if (variant.kind === 'some') {
      yield variant.value;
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

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and payload of the variant.
   */
  protected abstract describe(): OptionalVariant<T>;
}

/**
 * The variant of an Optional that holds a value, `null` included, but never `undefined`. Create one with `some(value)`; the class is exported for `instanceof` and types.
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
   * @param value - The value, `null` included. `some` never passes `undefined`.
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
  protected describe(): OptionalVariant<T> {
    return {
      kind: this.kind,
      value: this.value,
    };
  }
}

/**
 * The variant of an Optional that holds no value. Use the `none` constant; the class is exported for `instanceof` and types.
 */
export class None<T = never> extends OptionalCore<T> {
  readonly kind = 'none' as const;

  /**
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind.
   */
  protected describe(): OptionalVariant<T> {
    return {
      kind: this.kind,
    };
  }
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
 * Creates an Optional that holds a value. The value is kept as it is, `null` included, but `undefined` is missing and gives `None`.
 *
 * @param value - The value.
 * @returns A `Some` of the value, or `None` for `undefined`.
 * @note A value typed `any` gives a `SyncOptional<unknown>`, so that reading it needs narrowing.
 */
export function some<T>(value: T & AnyOnly<T>): SyncOptional<AnyToUnknown<T>>;
export function some<T>(value: T): SyncOptional<Defined<T>>;
export function some(value: unknown): UnknownOptional {
  if (value === undefined) {
    return none;
  }

  const optional = new Some(value);

  Object.freeze(optional);

  return optional;
}

/**
 * Creates an Optional from a value that can be missing: `undefined` or an Optional. A promise makes the Optional async.
 *
 * @param value - The value, an Optional of it, or a promise of either.
 * @returns A `Some` of the value, the Optional itself, or `None` when the value is `undefined`. `null` is a value like any other.
 * @note A Result is a value like any other here: an `Err` is not missing. Use `Optional.fromResult` to convert one.
 * @example
 * from(map.get(key)); // SyncOptional<Value>
 * from(fetchProfile(id)); // AsyncOptional<Profile>, for a Promise<Profile | undefined>
 */
export function from<T>(value: T & AnyOnly<Awaited<T>>): LiftOptional<T, PresentValue<Awaited<T>>>;
export function from<T>(value: T & OptionalOnly<Awaited<T>>): LiftOptional<T, PresentValue<Awaited<T>>>;
export function from<T>(value: T & AsyncOnly<T>): LiftOptional<T, Defined<Awaited<T>>>;
export function from<T>(value: T): SyncOptional<Defined<T>>;
export function from(value: unknown): unknown {
  return proceed(() => value, someOrOptional);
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
 * Settles what a value callback produced: an Optional is kept as it is, `undefined` becomes `None`, anything else a `Some`.
 *
 * @param produced - The settled value the callback returned.
 * @returns The Optional itself, `None` for `undefined`, or a `Some` of the value.
 * @internal
 */
export function someOrOptional(produced: unknown): UnknownOptional {
  return isOptional(produced)
    ? produced
    : some(produced);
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
 * @returns The Optional; a `Some` of the value of an `Ok`; `None` for an `Err`.
 * @throws {TypeError} When the value is neither an Optional nor a Result.
 * @throws The cause of a `Defect`: an Optional does not catch, so a bug stays a crash.
 * @internal
 */
export function expectOptional(produced: unknown): UnknownOptional {
  if (isOptional(produced)) {
    return produced;
  }

  if (!isResult(produced)) {
    throw new TypeError('Expected an Optional or a Result');
  }

  if (produced.isDefect()) {
    throw produced.cause;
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
