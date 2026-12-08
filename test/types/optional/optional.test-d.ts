import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { AsyncOptional } from '#lonad/optional/async-optional';
import type {
  AllValues,
  OptionalCollection,
} from '#lonad/optional/optional';
import * as Optional from '#lonad/optional/optional';
import {
  from,
  none,
  type Optional as OptionalEither,
  type SyncOptional,
  type OptionalJSON,
  type OptionalLike,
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
declare const asyncNumber: AsyncOptional<number>;
declare const pendingText: Promise<SyncOptional<string>>;
declare const optionalNumber: SyncOptional<number>;
declare const optionalText: SyncOptional<string>;
declare const optionalRecord: Record<string, SyncOptional<number>>;
declare const optionalJSON: OptionalJSON<number>;
declare const anything: unknown;
declare const optionalOrText: SyncOptional<number> | string;
declare const eitherNumbers: readonly OptionalEither<number>[];
declare const asyncNumbers: readonly AsyncOptional<number>[];

declare function fetchHours(): Promise<number>;

describe('Optional statics', () => {
  it('exposes the same constructors as the core', () => {
    expectTypeOf(Optional.some).toEqualTypeOf(some);
    expectTypeOf(Optional.none).toEqualTypeOf(none);
    expectTypeOf(Optional.from).toEqualTypeOf(from);
  });

  it('from strips undefined and keeps null', () => {
    expectTypeOf(Optional.from(maybeText)).toEqualTypeOf<SyncOptional<string>>();
    expectTypeOf(Optional.from(maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
  });

  it('fromResult gives an Optional of the value', () => {
    expectTypeOf(Optional.fromResult(result)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('fromResult strips undefined from the value and keeps null', () => {
    expectTypeOf(Optional.fromResult(ok<number | null | undefined>(1))).toEqualTypeOf<SyncOptional<number | null>>();
  });

  it('fromResult on an AsyncResult gives an AsyncOptional of the value', () => {
    expectTypeOf(Optional.fromResult(asyncResult)).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('fromResult on a Result does not give an AsyncOptional', () => {
    expectTypeOf(Optional.fromResult(result)).not.toEqualTypeOf<AsyncOptional<number>>();
  });

  it('awaiting fromResult on an AsyncResult gives an Optional', async () => {
    expectTypeOf(await Optional.fromResult(asyncResult)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('fromResult rejects something else than a Result', () => {
    expectTypeOf(Optional.fromResult).toBeCallableWith(result);

    // @ts-expect-error a plain value is not a Result
    Optional.fromResult(1);
  });
});

describe('Optional.when', () => {
  it('gives an Optional of the value', () => {
    expectTypeOf(Optional.when(true, 'a')).toEqualTypeOf<SyncOptional<string>>();
  });

  it('gives an Optional of what a sync function returns', () => {
    expectTypeOf(Optional.when(true, () => 1)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('gives an AsyncOptional of what an async function resolves to', () => {
    expectTypeOf(Optional.when(true, async () => Promise.resolve(1))).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('gives an AsyncOptional for a function that returns a promise', () => {
    expectTypeOf(Optional.when(true, () => Promise.resolve('a'))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('treats undefined and None as missing and keeps null, like from', () => {
    expectTypeOf(Optional.when(true, maybeText)).toEqualTypeOf<SyncOptional<string>>();
    expectTypeOf(Optional.when(true, () => maybeText)).toEqualTypeOf<SyncOptional<string>>();
    expectTypeOf(Optional.when(true, maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
    expectTypeOf(Optional.when(true, () => maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
    expectTypeOf(Optional.when(true, optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(Optional.when(true, () => optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('gives an AsyncOptional for a promise value', () => {
    expectTypeOf(Optional.when(true, pendingText)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('requires a boolean condition', () => {
    expectTypeOf(Optional.when(true, 1)).toEqualTypeOf<SyncOptional<number>>();

    // @ts-expect-error the condition is a boolean
    Optional.when('yes', 1);
  });
});

describe('Optional.all', () => {
  it('gives an Optional of a tuple of the values', () => {
    expectTypeOf(Optional.all([
      optionalNumber,
      optionalText,
    ])).toEqualTypeOf<SyncOptional<[number, string]>>();
  });

  it('gives an Optional of a record of the values', () => {
    expectTypeOf(Optional.all({
      count: optionalNumber,
      label: optionalText,
    })).toEqualTypeOf<SyncOptional<{
      count: number;
      label: string;
    }>>();
  });

  it('gives an Optional of an empty tuple for an empty tuple', () => {
    expectTypeOf(Optional.all([])).toEqualTypeOf<SyncOptional<[]>>();
  });

  it('gives an AsyncOptional for a pending tuple member', () => {
    expectTypeOf(Optional.all([
      optionalNumber,
      asyncNumber,
    ])).toEqualTypeOf<AsyncOptional<[number, number]>>();
  });

  it('gives an AsyncOptional for a promise member of a record', () => {
    expectTypeOf(Optional.all({
      count: optionalNumber,
      label: pendingText,
    })).toEqualTypeOf<AsyncOptional<{
      count: number;
      label: string;
    }>>();
  });

  it('rejects a member that is not an Optional', () => {
    expectTypeOf(Optional.all([optionalNumber])).toEqualTypeOf<SyncOptional<[number]>>();

    // @ts-expect-error a number is not an Optional
    void Optional.all([1]);
  });
});

describe('keeping the types of a then written inside the collection', () => {
  it('works for all, first and values', () => {
    expectTypeOf(Optional.all([fetchHours().then((hours) => some(hours))])).toEqualTypeOf<AsyncOptional<[number]>>();
    expectTypeOf(Optional.first([fetchHours().then((hours) => some(hours))])).toEqualTypeOf<AsyncOptional<number>>();
    expectTypeOf(Optional.values([fetchHours().then((hours) => some(hours))])).toEqualTypeOf<Promise<number[]>>();
  });
});

describe('Optional.first', () => {
  it('gives an Optional of the union of the values', () => {
    expectTypeOf(Optional.first([
      optionalNumber,
      optionalText,
    ])).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('gives an AsyncOptional for a pending member', () => {
    expectTypeOf(Optional.first([
      optionalNumber,
      asyncNumber,
    ])).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('rejects a record', () => {
    expectTypeOf(Optional.first([optionalNumber])).toEqualTypeOf<SyncOptional<number>>();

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

  it('gives a promise of an array for a pending member', () => {
    expectTypeOf(Optional.values([
      optionalNumber,
      asyncNumber,
    ])).toEqualTypeOf<Promise<number[]>>();
  });

  it('gives an array or a promise of one for an array that might hold pending members', () => {
    expectTypeOf(Optional.values(eitherNumbers)).toEqualTypeOf<number[] | Promise<number[]>>();
    expectTypeOf(Optional.values(asyncNumbers)).toEqualTypeOf<number[] | Promise<number[]>>();
  });
});

describe('Optional.fromJSON', () => {
  it('gives an Optional of the value', () => {
    expectTypeOf(Optional.fromJSON(optionalJSON)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('accepts what toJSON returns', () => {
    expectTypeOf(Optional.fromJSON(optionalNumber.toJSON())).toEqualTypeOf<SyncOptional<number>>();
  });
});

describe('OptionalCollection and AllValues', () => {
  it('collects Optionals, AsyncOptionals and promises of an Optional', () => {
    expectTypeOf<OptionalCollection>().toEqualTypeOf<readonly OptionalLike[] | Readonly<Record<PropertyKey, OptionalLike>>>();
  });

  it('maps a tuple to the tuple of its values', () => {
    expectTypeOf<AllValues<readonly [SyncOptional<number>, AsyncOptional<string>]>>().toEqualTypeOf<[number, string]>();
  });

  it('maps a record to the record of its values', () => {
    expectTypeOf<AllValues<{
      readonly count: SyncOptional<number>;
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
    ])).toEqualTypeOf<SyncOptional<[number, string]>>();
  });

  it('first and values take the value types of Ok members', () => {
    expectTypeOf(Optional.first([
      ok(1),
      some('a'),
    ])).toEqualTypeOf<SyncOptional<number | string>>();
    expectTypeOf(Optional.values([
      ok(1),
      some('a'),
    ])).toEqualTypeOf<(number | string)[]>();
  });
});

describe('any becomes unknown', () => {
  it('turns any into unknown for the statics', () => {
    expectTypeOf(Optional.when(true, anyValue)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(Optional.when(true, returnAny)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(Optional.fromJSON(anyJSON)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(Optional.fromResult(ok(anyValue))).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(Optional.values([some(1), anyValue])).toEqualTypeOf<unknown[]>();
  });
});

describe('Optional.isOptional', () => {
  it('narrows unknown to a settled or async Optional', () => {
    if (Optional.isOptional(anything)) {
      expectTypeOf(anything).toEqualTypeOf<SyncOptional<unknown> | AsyncOptional<unknown>>();
    }
  });

  it('keeps the Optional member of a union', () => {
    if (Optional.isOptional(optionalOrText)) {
      expectTypeOf(optionalOrText).toEqualTypeOf<SyncOptional<number>>();
    } else {
      expectTypeOf(optionalOrText).toEqualTypeOf<string>();
    }
  });
});

function converted<T>(source: SyncResult<T>): SyncOptional<T> {
  return Optional.fromResult(source);
}

function held<T>(condition: boolean, value: T): SyncOptional<T> {
  return Optional.when(condition, value);
}

function computed<T>(condition: boolean, compute: () => T): SyncOptional<T> {
  return Optional.when(condition, compute);
}

function restored<T>(json: OptionalJSON<T>): SyncOptional<T> {
  return Optional.fromJSON(json);
}

function combined<T>(optionals: readonly SyncOptional<T>[]): SyncOptional<T[]> {
  return Optional.all(optionals);
}

describe('generic code', () => {
  it('keeps a type parameter through the statics', () => {
    expectTypeOf(converted(result)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(held(true, 1)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(computed(true, () => 1)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(restored(optionalJSON)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(combined([optionalNumber])).toEqualTypeOf<SyncOptional<number[]>>();
  });
});
