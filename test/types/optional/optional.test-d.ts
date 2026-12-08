import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type {
  AllValues,
  OptionalCollection,
} from '#lonad/optional/optional';
import * as Optional from '#lonad/optional/optional';
import {
  from,
  none,
  type Optional as OptionalType,
  type OptionalJSON,
  type OptionalLike,
  type PromiseInOptional,
  some,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import {
  ok,
  type SyncResult,
} from '#lonad/result/result-core';

declare const maybeText: string | undefined;
declare const maybeNullText: string | null | undefined;
declare const anyValue: ReturnType<typeof JSON.parse>;
declare const anyJSON: OptionalJSON<ReturnType<typeof JSON.parse>>;
declare const returnAny: () => ReturnType<typeof JSON.parse>;
declare const result: SyncResult<number>;
declare const asyncResult: AsyncResult<number, Error>;
declare const pendingText: Promise<OptionalType<string>>;
declare const optionalNumber: OptionalType<number>;
declare const optionalText: OptionalType<string>;
declare const optionalRecord: Record<string, OptionalType<number>>;
declare const optionalJSON: OptionalJSON<number>;
declare const anything: unknown;
declare const optionalOrText: OptionalType<number> | string;

describe('Optional statics', () => {
  it('exposes the same constructors as the core', () => {
    expectTypeOf(Optional.some).toEqualTypeOf(some);
    expectTypeOf(Optional.none).toEqualTypeOf(none);
    expectTypeOf(Optional.from).toEqualTypeOf(from);
  });

  it('from strips undefined and keeps null', () => {
    expectTypeOf(Optional.from(maybeText)).toEqualTypeOf<OptionalType<string>>();
    expectTypeOf(Optional.from(maybeNullText)).toEqualTypeOf<OptionalType<string | null>>();
  });

  it('fromResult gives an Optional of the value', () => {
    expectTypeOf(Optional.fromResult(result)).toEqualTypeOf<OptionalType<number>>();
  });

  it('fromResult strips undefined from the value and keeps null', () => {
    expectTypeOf(Optional.fromResult(ok<number | null | undefined>(1))).toEqualTypeOf<OptionalType<number | null>>();
  });

  it('fromResult rejects an AsyncResult', () => {
    expectTypeOf(Optional.fromResult).toBeCallableWith(result);

    // @ts-expect-error await the AsyncResult first
    void Optional.fromResult(asyncResult);
  });

  it('fromResult rejects something else than a Result', () => {
    expectTypeOf(Optional.fromResult).toBeCallableWith(result);

    // @ts-expect-error a plain value is not a Result
    Optional.fromResult(1);
  });
});

describe('Optional.when', () => {
  it('gives an Optional of the value', () => {
    expectTypeOf(Optional.when(true, 'a')).toEqualTypeOf<OptionalType<string>>();
  });

  it('gives an Optional of what a sync function returns', () => {
    expectTypeOf(Optional.when(true, () => 1)).toEqualTypeOf<OptionalType<number>>();
  });

  it('treats undefined and None as missing and keeps null, like from', () => {
    expectTypeOf(Optional.when(true, maybeText)).toEqualTypeOf<OptionalType<string>>();
    expectTypeOf(Optional.when(true, () => maybeText)).toEqualTypeOf<OptionalType<string>>();
    expectTypeOf(Optional.when(true, maybeNullText)).toEqualTypeOf<OptionalType<string | null>>();
    expectTypeOf(Optional.when(true, () => maybeNullText)).toEqualTypeOf<OptionalType<string | null>>();
    expectTypeOf(Optional.when(true, optionalNumber)).toEqualTypeOf<OptionalType<number>>();
    expectTypeOf(Optional.when(true, () => optionalNumber)).toEqualTypeOf<OptionalType<number>>();
  });

  it('gives a PromiseInOptional for a promise, an async function or a function that returns a promise', () => {
    expectTypeOf(Optional.when(true, pendingText)).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(Optional.when(true, async () => Promise.resolve(1))).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(Optional.when(true, () => Promise.resolve('a'))).toEqualTypeOf<PromiseInOptional>();
  });

  it('requires a boolean condition', () => {
    expectTypeOf(Optional.when(true, 1)).toEqualTypeOf<OptionalType<number>>();

    // @ts-expect-error the condition is a boolean
    Optional.when('yes', 1);
  });
});

describe('Optional.all', () => {
  it('gives an Optional of a tuple of the values', () => {
    expectTypeOf(Optional.all([
      optionalNumber,
      optionalText,
    ])).toEqualTypeOf<OptionalType<[number, string]>>();
  });

  it('gives an Optional of a record of the values', () => {
    expectTypeOf(Optional.all({
      count: optionalNumber,
      label: optionalText,
    })).toEqualTypeOf<OptionalType<{
      count: number;
      label: string;
    }>>();
  });

  it('gives an Optional of an empty tuple for an empty tuple', () => {
    expectTypeOf(Optional.all([])).toEqualTypeOf<OptionalType<[]>>();
  });

  it('rejects a member that is not an Optional', () => {
    expectTypeOf(Optional.all([optionalNumber])).toEqualTypeOf<OptionalType<[number]>>();

    // @ts-expect-error a number is not an Optional
    void Optional.all([1]);
  });

  it('rejects a promise member, in all, first and values', () => {
    expectTypeOf(Optional.all([optionalNumber])).toEqualTypeOf<OptionalType<[number]>>();

    // @ts-expect-error a promise is not an Optional
    void Optional.all([pendingText]);
    // @ts-expect-error a promise is not an Optional
    void Optional.all({ label: pendingText });
    // @ts-expect-error a promise is not an Optional
    void Optional.first([pendingText]);
    // @ts-expect-error a promise is not an Optional
    void Optional.values([pendingText]);
  });
});

describe('Optional.first', () => {
  it('gives an Optional of the union of the values', () => {
    expectTypeOf(Optional.first([
      optionalNumber,
      optionalText,
    ])).toEqualTypeOf<OptionalType<number | string>>();
  });

  it('rejects a record', () => {
    expectTypeOf(Optional.first([optionalNumber])).toEqualTypeOf<OptionalType<number>>();

    // @ts-expect-error first takes a list, not a record
    void Optional.first(optionalRecord);
  });
});

describe('Optional.values', () => {
  it('gives an array of the values', () => {
    expectTypeOf(Optional.values([
      optionalNumber,
      optionalNumber,
    ])).toEqualTypeOf<number[]>();
  });

  it('gives an array of the union of the values', () => {
    expectTypeOf(Optional.values([
      optionalNumber,
      optionalText,
    ])).toEqualTypeOf<(number | string)[]>();
  });
});

describe('Optional.fromJSON', () => {
  it('gives an Optional of the value', () => {
    expectTypeOf(Optional.fromJSON(optionalJSON)).toEqualTypeOf<OptionalType<number>>();
  });

  it('accepts what toJSON returns', () => {
    expectTypeOf(Optional.fromJSON(optionalNumber.toJSON())).toEqualTypeOf<OptionalType<number>>();
  });
});

describe('OptionalCollection and AllValues', () => {
  it('collects Optionals and Results', () => {
    expectTypeOf<OptionalCollection>().toEqualTypeOf<readonly OptionalLike[] | Readonly<Record<PropertyKey, OptionalLike>>>();
  });

  it('maps a tuple to the tuple of its values', () => {
    expectTypeOf<AllValues<readonly [OptionalType<number>, OptionalType<string>]>>().toEqualTypeOf<[number, string]>();
  });

  it('maps a record to the record of its values', () => {
    expectTypeOf<AllValues<{
      readonly count: OptionalType<number>;
    }>>().toEqualTypeOf<{
      count: number;
    }>();
  });
});

describe('Results as members', () => {
  it('all takes the value types of Ok members', () => {
    expectTypeOf(Optional.all([
      some(1),
      ok('a'),
    ])).toEqualTypeOf<OptionalType<[number, string]>>();
  });

  it('first and values take the value types of Ok members', () => {
    expectTypeOf(Optional.first([
      ok(1),
      some('a'),
    ])).toEqualTypeOf<OptionalType<number | string>>();
    expectTypeOf(Optional.values([
      ok(1),
      some('a'),
    ])).toEqualTypeOf<(number | string)[]>();
  });
});

describe('any becomes unknown', () => {
  it('turns any into unknown for the statics', () => {
    expectTypeOf(Optional.when(true, anyValue)).toEqualTypeOf<OptionalType<unknown>>();
    expectTypeOf(Optional.when(true, returnAny)).toEqualTypeOf<OptionalType<unknown>>();
    expectTypeOf(Optional.fromJSON(anyJSON)).toEqualTypeOf<OptionalType<unknown>>();
    expectTypeOf(Optional.fromResult(ok(anyValue))).toEqualTypeOf<OptionalType<unknown>>();
    expectTypeOf(Optional.values([some(1), anyValue])).toEqualTypeOf<unknown[]>();
  });
});

describe('Optional.isOptional', () => {
  it('narrows unknown to an Optional', () => {
    if (Optional.isOptional(anything)) {
      expectTypeOf(anything).toEqualTypeOf<OptionalType<unknown>>();
    }
  });

  it('keeps the Optional member of a union', () => {
    if (Optional.isOptional(optionalOrText)) {
      expectTypeOf(optionalOrText).toEqualTypeOf<OptionalType<number>>();
    } else {
      expectTypeOf(optionalOrText).toEqualTypeOf<string>();
    }
  });
});

function converted<T>(source: SyncResult<T>): OptionalType<T> {
  return Optional.fromResult(source);
}

function held<T>(condition: boolean, value: T): OptionalType<T> {
  return Optional.when(condition, value);
}

function computed<T>(condition: boolean, compute: () => T): OptionalType<T> {
  return Optional.when(condition, compute);
}

function restored<T>(json: OptionalJSON<T>): OptionalType<T> {
  return Optional.fromJSON(json);
}

function combined<T>(optionals: readonly OptionalType<T>[]): OptionalType<T[]> {
  return Optional.all(optionals);
}

describe('generic code', () => {
  it('keeps a type parameter through the statics', () => {
    expectTypeOf(converted(result)).toEqualTypeOf<OptionalType<number>>();
    expectTypeOf(held(true, 1)).toEqualTypeOf<OptionalType<number>>();
    expectTypeOf(computed(true, () => 1)).toEqualTypeOf<OptionalType<number>>();
    expectTypeOf(restored(optionalJSON)).toEqualTypeOf<OptionalType<number>>();
    expectTypeOf(combined([optionalNumber])).toEqualTypeOf<OptionalType<number[]>>();
  });
});
