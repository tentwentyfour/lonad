import type { Optional } from '#lonad/index';
import { isAsyncFunction } from '#lonad/internal/is-async-function';
import { brandOptional } from '#lonad/internal/optional-brand';
import { isPending } from '#lonad/internal/settled';
import { skip } from '#lonad/internal/skip';
import type {
  AnyGuardOnly,
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  ErrorLiteral,
  Guarded,
  LiteralReturn,
  Matched,
} from '#lonad/internal/type-utils';
import { UnwrapError } from '#lonad/internal/unwrap-error';
import {
  attempt,
  err,
  isResult,
  type LiftResult,
  ok,
  type ResultInTap,
  type ResultOnly,
  settlePending,
  type SyncResult,
  type UnknownResult,
} from '#lonad/result/result-core';

export type { Optional };

export type UnknownOptional = Optional<unknown>;

/**
 * What the methods and statics that take another Optional accept: an Optional or a Result.
 *
 * @note A Result counts as a `Some` for an `Ok` and as `None` for an `Err`. A `Defect` throws its cause, since an Optional does not catch.
 */
export type OptionalLike = UnknownOptional | UnknownResult;

/**
 * The value type of an Optional or a Result.
 *
 * @note The `Awaited` inside keeps TypeScript from inferring the receiver of a method through `ValueOf<This>`, which generic code relies on.
 * @example
 * type City = ValueOf<ReturnType<typeof findCity>>;
 */
export type ValueOf<O> = ExtractSome<Awaited<O>>;

/**
 * `T` without `undefined`: the value type that `from`, `Optional.when` and `prop` keep. For them, `undefined`, and the `void` of a function that returns nothing, are missing and give `None`. `null` is a value like any other.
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
 * The type returned by `map`, `tap`, `prop`, `from` and `Optional.when` when they receive a promise. It has no methods, so any use of it is a type error.
 *
 * @note At runtime, the call throws a `TypeError`. Await the promise first, or convert the Optional to a Result using `okOr`.
 */
export interface PromiseInOptional {
  readonly 'An Optional cannot hold a promise: await it first, or use a Result': never;
}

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

const PROMISE_IN_OPTIONAL = 'An Optional cannot hold a promise: await it first, or use a Result';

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
   * @returns `true` for a `Some` whose value satisfies the predicate, and narrows the Optional to it.
   */
  isSomeAnd<This extends UnknownOptional>(this: This, predicate: (value: ValueOf<This>) => boolean): this is Extract<This, Some<unknown>> & Matched;
  isSomeAnd(predicate: (value: unknown) => boolean): boolean {
    return this.isSome() && predicate(this.value);
  }

  /**
   * Transforms the value of a `Some`. `None` is returned as it is.
   *
   * @param transform - Called with the value of a `Some`. Whatever it returns becomes the value, `undefined` and an Optional included: use `flatMap` for a step that can return nothing.
   * @returns A `Some` of the transformed value, or `None`.
   * @throws {TypeError} When the callback is an `async` function or returns a promise.
   * @example
   * some(2).map((value) => value * 2); // Optional<number>
   * some(user).flatMap((found) => from(found.nickname)); // Optional<string>, None when there is no nickname
   */
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AnyOnly<U>): Optional<unknown>;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U & AsyncOnly<U>): PromiseInOptional;
  map<This, U>(this: This, transform: (value: ValueOf<This>) => U): Optional<U>;
  map(transform: (value: unknown) => unknown): unknown {
    rejectAsync(transform);

    if (!this.isSome()) {
      return this;
    }

    return some(expectSettled(transform(this.value)));
  }

  /**
   * Chains a computation that returns an Optional.
   *
   * @param transform - Called with the value of a `Some`. Returns an `Optional`, or a Result: an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause.
   * @returns The Optional returned by the callback, or `None`.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result, or is an `async` function.
   */
  flatMap<This, R extends OptionalLike>(this: This, transform: (value: ValueOf<This>) => R): Optional<ValueOf<R>>;
  flatMap(transform: (value: unknown) => unknown): unknown {
    rejectAsync(transform);

    if (!this.isSome()) {
      return this;
    }

    return expectOptional(transform(this.value));
  }

  /**
   * Continues with the Optional that a `Some` holds. The same as `flatMap((value) => value)`.
   *
   * @returns The Optional the `Some` holds, or `None`.
   * @throws The cause of a `Defect` held by the `Some`.
   * @note Only an Optional whose value is an Optional or a Result can be flattened: an `Ok` becomes a `Some`, an `Err` becomes `None`.
   * @example
   * some(some(1)).flatten(); // Optional<number>
   * some(1).map((value) => from(cache.get(value))).flatten(); // Optional<Entry>
   */
  flatten<This extends Optional<OptionalLike>>(this: This): Optional<ValueOf<ValueOf<This>>>;
  flatten(): unknown {
    return this.isSome()
      ? expectOptional(this.value)
      : this;
  }

  /**
   * Keeps a `Some` whose value satisfies a predicate, and turns any other `Some` into `None`.
   *
   * @param predicate - Called with the value of a `Some`. A type guard narrows the value.
   * @returns The same `Some`, or `None`.
   * @throws {TypeError} When the predicate is an `async` function or returns a promise.
   */
  filter<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S & AnyGuardOnly<S>): Optional<Guarded<ValueOf<This>, S>>;
  filter<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S): Optional<S>;
  filter<This>(this: This, predicate: (value: ValueOf<This>) => boolean): Optional<ValueOf<This>>;
  filter(predicate: (value: unknown) => unknown): unknown {
    rejectAsync(predicate);

    if (!this.isSome()) {
      return this;
    }

    const isKept = expectSettled(predicate(this.value));

    return isKept
      ? this
      : none;
  }

  /**
   * Turns a `Some` whose value satisfies a predicate into `None`, and keeps any other `Some`. The opposite of `filter`.
   *
   * @param predicate - Called with the value of a `Some`. A type guard removes its type from the value.
   * @returns The same `Some`, or `None`.
   * @throws {TypeError} When the predicate is an `async` function or returns a promise.
   * @example
   * from(name).reject(isEmpty); // Optional<string>
   * some(value).reject(isNull); // Optional<Exclude<typeof value, null>>
   */
  reject<This, S extends ValueOf<This>>(this: This, predicate: (value: ValueOf<This>) => value is S): Optional<Exclude<ValueOf<This>, S>>;
  reject<This>(this: This, predicate: (value: ValueOf<This>) => boolean): Optional<ValueOf<This>>;
  reject(predicate: (value: unknown) => unknown): unknown {
    rejectAsync(predicate);

    if (!this.isSome()) {
      return this;
    }

    const isRejected = expectSettled(predicate(this.value));

    return isRejected
      ? none
      : this;
  }

  /**
   * Runs a side effect with the value of a `Some`, and returns the Optional unchanged.
   *
   * @param effect - Called with the value of a `Some`. What it returns is ignored. A callback that returns a Result is a type error: use `flatTap`, or convert the Optional to a Result using `okOr` first.
   * @returns The same Optional.
   * @throws {TypeError} When the effect is an `async` function or returns a promise.
   */
  tap<This, U>(this: This, effect: (value: ValueOf<This>) => U & AnyOnly<U>): Optional<ValueOf<This>>;
  tap<This, U>(this: This, effect: (value: ValueOf<This>) => U & AsyncOnly<U>): PromiseInOptional;
  tap<This, U>(this: This, effect: (value: ValueOf<This>) => U & ResultOnly<U>): ResultInTap;
  tap<This>(this: This, effect: (value: ValueOf<This>) => unknown): Optional<ValueOf<This>>;
  tap(effect: (value: unknown) => unknown): unknown {
    rejectAsync(effect);

    if (this.isSome()) {
      expectSettled(effect(this.value));
    }

    return this;
  }

  /**
   * Runs a step that returns an Optional with the value of a `Some`, and keeps the value when the step returns a `Some`.
   *
   * @param effect - Called with the value of a `Some`. Returns an `Optional`, or a Result: an `Ok` keeps the value, an `Err` gives `None`, a `Defect` throws its cause.
   * @returns The same `Some` when the step returns a `Some`, else `None`.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result, or is an `async` function.
   * @example
   * some(user).flatTap((found) => from(found.email)); // Optional<User>, None when there is no email
   */
  flatTap<This>(this: This, effect: (value: ValueOf<This>) => OptionalLike): Optional<ValueOf<This>>;
  flatTap(effect: (value: unknown) => unknown): unknown {
    rejectAsync(effect);

    if (!this.isSome()) {
      return this;
    }

    return expectOptional(effect(this.value)).and(this);
  }

  /**
   * Replaces `None` with an alternative Optional. A `Some` is returned as it is.
   *
   * @param alternative - An `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause).
   * @returns The same `Some`, or the alternative.
   * @throws {TypeError} When the alternative is neither an Optional nor a Result.
   * @example
   * from(query.lang).or(some(DEFAULT_LANG));
   */
  or<This, R extends OptionalLike>(this: This, alternative: R): Optional<ValueOf<This> | ValueOf<R>>;
  or(alternative: unknown): unknown {
    expectSettled(alternative);

    return this.isSome()
      ? this
      : expectOptional(alternative);
  }

  /**
   * Replaces `None` with the Optional of a fallback computation. A `Some` is returned as it is.
   *
   * @param computeAlternative - Called for `None`. Returns an `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause).
   * @returns The same `Some`, or the computed alternative.
   * @throws {TypeError} When the callback returns something else than an Optional or a Result, or is an `async` function.
   * @example
   * fromCache(key).orElse(() => fromDatabase(key));
   */
  orElse<This, R extends OptionalLike>(this: This, computeAlternative: () => R): Optional<ValueOf<This> | ValueOf<R>>;
  orElse(computeAlternative: () => unknown): unknown {
    rejectAsync(computeAlternative);

    if (this.isSome()) {
      return this;
    }

    return expectOptional(computeAlternative());
  }

  /**
   * Replaces a `Some` with another Optional. `None` is returned as it is.
   *
   * @param other - An `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause).
   * @returns The other Optional for a `Some`, or `None`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   * @example
   * from(user.isAdmin ? user : undefined).and(from(auditLog)); // Optional<AuditLog>
   */
  and<R extends OptionalLike>(other: R): Optional<ValueOf<R>>;
  and(other: unknown): unknown {
    expectSettled(other);

    return this.isSome()
      ? expectOptional(other)
      : this;
  }

  /**
   * Pairs the value of a `Some` with the value of another Optional.
   *
   * @param other - An `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause).
   * @returns A `Some` of both values, or `None` when either is `None`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   * @example
   * from(user.firstName).zip(from(user.lastName)); // Optional<[string, string]>
   */
  zip<This, R extends OptionalLike>(this: This, other: R): Optional<[ValueOf<This>, ValueOf<R>]>;
  zip(other: unknown): unknown {
    expectSettled(other);

    if (!this.isSome()) {
      return this;
    }

    const { value } = this;

    return expectOptional(other).map((otherValue) => [
      value,
      otherValue,
    ]);
  }

  /**
   * Keeps the value when exactly one of two Optionals holds one.
   *
   * @param other - An `Optional`, or a Result (an `Ok` becomes a `Some`, an `Err` becomes `None`, a `Defect` throws its cause).
   * @returns The `Some` of the two, or `None` when both or neither are `Some`.
   * @throws {TypeError} When the other value is neither an Optional nor a Result.
   */
  xor<This, R extends OptionalLike>(this: This, other: R): Optional<ValueOf<This> | ValueOf<R>>;
  xor(other: unknown): unknown {
    const otherOptional = expectOptional(other);

    if (this.isSome() === otherOptional.isSome()) {
      return none;
    }

    return this.isSome()
      ? this
      : otherOptional;
  }

  /**
   * Reads a property of the value. Whatever the property holds is kept, `null` included, except `undefined`, which gives `None`, and an Optional, which is flattened.
   *
   * @param key - The property to read.
   * @returns A `Some` of the property, the Optional it holds, or `None`.
   * @throws {TypeError} When the property holds a promise.
   * @example
   * some(user).prop('name'); // Optional<string>
   * some(user).prop('nickname'); // Optional<string>, None when there is no nickname
   */
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & AnyOnly<V>): Optional<PresentValue<V>>;
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & AsyncOnly<V>): PromiseInOptional;
  prop<This, K extends keyof ValueOf<This>, V extends ValueOf<This>[K] = ValueOf<This>[K]>(this: This, key: K & OptionalOnly<V>): Optional<PresentValue<V>>;
  prop<This, K extends keyof ValueOf<This>>(this: This, key: K): Optional<Defined<ValueOf<This>[K]>>;
  prop(key: keyof T): unknown {
    const variant = this.describe();

    if (variant.kind === 'none') {
      return none;
    }

    return someOrOptional(expectSettled(variant.value[key]));
  }

  /**
   * Returns the value of a `Some`.
   *
   * @param message - Optional: the message of the error thrown for `None`.
   * @returns The value of a `Some`.
   * @throws {UnwrapError} For `None`.
   */
  unwrap<This>(this: This, message?: string): ValueOf<This>;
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
  unwrapOr<This, U>(this: This, fallback: U): ValueOf<This> | U;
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
  unwrapOrElse<This, U>(this: This, computeFallback: () => U): ValueOf<This> | U;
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
  toNullable<This>(this: This): ValueOf<This> | null;
  toNullable(): unknown {
    return this.unwrapOr(null);
  }

  /**
   * Returns the value of a `Some`, or `undefined` for `None`.
   *
   * @returns The value, or `undefined`.
   */
  toUndefined<This>(this: This): ValueOf<This> | undefined;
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
  match<This, SomeReturn extends LiteralReturn, NoneReturn extends LiteralReturn>(this: This, handlers: OptionalMatcher<ValueOf<This>, SomeReturn, NoneReturn>): SomeReturn | NoneReturn;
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
  okOr<This, const F extends ErrorLiteral>(this: This, error: F & AnyOnly<F>): SyncResult<ValueOf<This>>;
  okOr<This, const F extends ErrorLiteral>(this: This, error: F): SyncResult<ValueOf<This>, F>;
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
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F & AnyOnly<Awaited<F>>): LiftResult<F, ValueOf<This>, AnyToUnknown<Awaited<F>>>;
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F & AsyncOnly<F>): LiftResult<F, ValueOf<This>, Awaited<F>>;
  okOrElse<This, const F extends ErrorLiteral>(this: This, computeError: () => F): SyncResult<ValueOf<This>, F>;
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
   * Describes the variant as a plain discriminated union.
   *
   * @returns The kind and payload of the variant.
   */
  protected abstract describe(): OptionalVariant<T>;
}

/**
 * The variant of an Optional that holds a value, any value. Create one with `some(value)`; the class is exported for `instanceof` and types.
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

brandOptional(OptionalCore.prototype);

/**
 * The Optional that holds no value. It fits every `Optional<T>`.
 *
 * @example
 * const nickname: Optional<string> = user.nickname === '' ? none : some(user.nickname);
 */
export const none: Optional<never> = createNone();

/**
 * Creates an Optional that holds a value. The value is kept as it is, `null` and `undefined` included: use `from` for a value that can be missing.
 *
 * @param value - The value.
 * @returns A `Some` of the value.
 * @note A value typed `any` gives an `Optional<unknown>`, so that reading it needs narrowing. A promise is kept as the value, like any other value.
 */
export function some<T>(value: T & AnyOnly<T>): Optional<AnyToUnknown<T>>;
export function some<T>(value: T): Optional<T>;
export function some(value: unknown): UnknownOptional {
  const optional = new Some(value);

  Object.freeze(optional);

  return optional;
}

/**
 * Creates an Optional from a value that can be missing: `undefined` or an Optional.
 *
 * @param value - The value, or an Optional of it.
 * @returns A `Some` of the value, the Optional itself, or `None` when the value is `undefined`. `null` is a value like any other.
 * @throws {TypeError} When the value is a promise: await it first.
 * @note A Result is a value like any other here: an `Err` is not missing. Use `Optional.fromResult` to convert one.
 * @example
 * from(map.get(key)); // Optional<Value>
 * from(await fetchProfile(id)); // Optional<Profile>, for a Promise<Profile | undefined>
 */
export function from<T>(value: T & AnyOnly<T>): Optional<unknown>;
export function from<T>(value: T & AsyncOnly<T>): PromiseInOptional;
export function from<T>(value: T & OptionalOnly<T>): Optional<PresentValue<T>>;
export function from<T>(value: T): Optional<Defined<T>>;
export function from(value: unknown): unknown {
  return someOrOptional(expectSettled(value));
}

/**
 * Checks whether a value is an Optional.
 *
 * @param value - The value to check.
 * @returns `true` for a `Some` and `None`; `false` for anything else, a Result included.
 * @example
 * Optional.isOptional(some(1)); // true
 * Optional.isOptional(ok(1)); // false
 */
export function isOptional(value: unknown): value is UnknownOptional {
  return value instanceof OptionalCore;
}

/**
 * Reads a value that can be missing: an Optional is kept as it is, `undefined` becomes `None`, anything else a `Some`.
 *
 * @param produced - The settled value that `from`, `Optional.when` or `prop` received.
 * @returns The Optional itself, `None` for `undefined`, or a `Some` of the value.
 * @internal
 */
export function someOrOptional(produced: unknown): UnknownOptional {
  if (isOptional(produced)) {
    return produced;
  }

  return produced === undefined
    ? none
    : some(produced);
}

/**
 * Creates the frozen `None` singleton.
 *
 * @returns The `None` instance.
 */
function createNone(): Optional<never> {
  const empty = new None();

  Object.freeze(empty);

  return empty;
}

/**
 * Passes an Optional through, converts a Result, and throws for anything else.
 *
 * @param produced - What a `flatMap` or `or` callback returned, or a member of `Optional.all`.
 * @returns The Optional; a `Some` of the value of an `Ok`; `None` for an `Err`.
 * @throws {TypeError} When the value is a promise, or neither an Optional nor a Result.
 * @throws The cause of a `Defect`: an Optional does not catch, so a bug stays a crash.
 * @internal
 */
export function expectOptional(produced: unknown): UnknownOptional {
  expectSettled(produced);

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
 * Throws for a promise, which an Optional cannot hold.
 *
 * @param produced - A value an Optional is about to hold or decide on.
 * @returns The same value.
 * @throws {TypeError} When the value is a promise.
 * @note The rejection of the promise is marked as handled, so that the mistake is reported once, by the `TypeError`, and not again as an unhandled rejection.
 * @internal
 */
export function expectSettled(produced: unknown): unknown {
  if (isPending(produced)) {
    Promise.resolve(produced).catch(() => undefined);

    throw new TypeError(PROMISE_IN_OPTIONAL);
  }

  return produced;
}

/**
 * Throws for an `async` callback, even when it would be skipped, so that it fails the same way for `Some` and `None`.
 *
 * @param callback - The callback passed to an Optional method.
 * @throws {TypeError} When the callback is an `async` function.
 * @internal
 */
export function rejectAsync(callback: unknown): void {
  if (isAsyncFunction(callback)) {
    throw new TypeError(PROMISE_IN_OPTIONAL);
  }
}
