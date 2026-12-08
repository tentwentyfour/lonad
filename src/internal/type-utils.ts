export type IsAny<T> = 0 extends 1 & T
  ? true
  : false;

export type AnyToUnknown<T> = IsAny<T> extends true
  ? unknown
  : T;

export type HasPromiseLike<T> = [Extract<T, PromiseLike<unknown>>] extends [never]
  ? false
  : true;

export type IsAsync<T> = IsAny<T> extends true
  ? false
  : HasPromiseLike<T>;

export type IfAny<T, Then> = IsAny<T> extends true
  ? Then
  : never;

export type AnyOnly<T> = IfAny<T, unknown>;

export type AsyncOnly<T> = IsAsync<T> extends true
  ? unknown
  : never;

export type LiftMode<Returned, This = undefined> = IsAny<Returned> extends true
  ? This
  : [Returned] extends [never]
    ? This
    : ReturnedMode<Returned, This>;

type ReturnedMode<Returned, This> = Returned extends PromiseLike<unknown>
  ? PromiseLike<unknown>
  : This;

export type CollectionMode<Members> = IsAsync<Members> extends true
  ? PromiseLike<unknown>
  : undefined;

export type PlainCollectionMode<Members extends readonly unknown[]> = IsAsync<Members[number]> extends false
  ? undefined
  : number extends Members['length']
    ? undefined | PromiseLike<unknown>
    : true extends HasAsyncMember<Members>
      ? PromiseLike<unknown>
      : undefined | PromiseLike<unknown>;

type HasAsyncMember<Members extends readonly unknown[]> = {
  [Index in keyof Members]: IsDefinitelyAsync<Members[Index]>;
}[number];

type IsDefinitelyAsync<T> = IsAsync<T> extends true
  ? [Exclude<T, PromiseLike<unknown>>] extends [never]
    ? true
    : false
  : false;

export type AnyGuardOnly<S> = IsAny<S> extends true
  ? unknown
  : S extends readonly (infer Item)[]
    ? IfAny<Item, unknown>
    : never;

export type Guarded<T, S> = IsAny<S> extends true
  ? T
  : S extends readonly (infer Item)[]
    ? IsAny<Item> extends true
      ? GuardedArray<T, S>
      : S
    : S;

type GuardedArray<T, S> = [Extract<T, readonly unknown[]>] extends [never]
  ? S extends unknown[]
    ? unknown[]
    : readonly unknown[]
  : Extract<T, readonly unknown[]>;

export type LiteralReturn = string | number | boolean | bigint | symbol | {} | null | undefined | void;

export type ErrorLiteral = LiteralReturn | unknown[];

declare const matched: unique symbol;

/**
 * Marks a variant narrowed by `isOkAnd`, `isErrAnd` or `isSomeAnd`, so that a `false` result does not rule the variant out: its predicate might have failed.
 */
export interface Matched {
  readonly [matched]: true;
}

export type ModeValue<V, This> = This extends PromiseLike<unknown>
  ? Promise<Awaited<V>>
  : V;
