import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { AsyncOptional } from '#lonad/optional/async-optional';
import type {
  SyncOptional,
  ValueOf,
} from '#lonad/optional/optional-core';
import { some } from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';

interface Profile {
  name: string;
  nickname?: string;
  address: string | null;
}

declare const asyncNumber: AsyncOptional<number>;
declare const asyncProfile: AsyncOptional<Profile>;
declare const asyncMixed: AsyncOptional<string | number>;
declare const loadSync: (value: number) => SyncOptional<string>;
declare const loadAsync: (value: number) => AsyncOptional<string>;
declare const loadPromise: (value: number) => Promise<SyncOptional<string>>;
declare const loadMissing: (value: number) => Promise<number | undefined>;

function returnedAsPromise(value: number): Promise<SyncOptional<string>> {
  return loadAsync(value);
}

function isString(value: string | number): value is string {
  return typeof value === 'string';
}

describe('awaiting', () => {
  it('gives an Optional of the value', async () => {
    expectTypeOf(await asyncNumber).toEqualTypeOf<SyncOptional<number>>();
  });

  it('is a Promise of an Optional', () => {
    expectTypeOf(asyncNumber).toExtend<Promise<SyncOptional<number>>>();
  });

  it('can be returned where a Promise of an Optional is declared', () => {
    expectTypeOf(returnedAsPromise(1)).toEqualTypeOf<Promise<SyncOptional<string>>>();
  });

  it('passes an Optional to then', () => {
    expectTypeOf(asyncNumber.then((settled) => settled.unwrapOr(0))).toEqualTypeOf<Promise<number>>();
  });
});

describe('chain methods stay async', () => {
  it('map with a sync callback gives an AsyncOptional', () => {
    expectTypeOf(asyncNumber.map((value) => String(value))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('map with an async callback gives an AsyncOptional of the awaited value', () => {
    expectTypeOf(asyncNumber.map((value) => Promise.resolve(String(value)))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('map strips undefined and keeps null', () => {
    expectTypeOf(asyncProfile.map((value) => value.address)).toEqualTypeOf<AsyncOptional<string | null>>();
    expectTypeOf(asyncProfile.map((value) => value.nickname)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('map strips undefined and keeps null through a Promise', () => {
    expectTypeOf(asyncProfile.map((value) => Promise.resolve(value.address))).toEqualTypeOf<AsyncOptional<string | null>>();
    expectTypeOf(asyncProfile.map((value) => Promise.resolve(value.nickname))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('flatMap with an Optional gives an AsyncOptional', () => {
    expectTypeOf(asyncNumber.flatMap(loadSync)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('flatMap with an AsyncOptional gives an AsyncOptional', () => {
    expectTypeOf(asyncNumber.flatMap(loadAsync)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('flatMap with a Promise of an Optional gives an AsyncOptional', () => {
    expectTypeOf(asyncNumber.flatMap(loadPromise)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('flatMap rejects a callback that does not return an Optional', () => {
    expectTypeOf<AsyncOptional<number>['flatMap']>().toBeFunction();

    // @ts-expect-error the callback must return an Optional
    void asyncNumber.flatMap((value) => value);
  });

  it('filter with a boolean predicate keeps the value', () => {
    expectTypeOf(asyncNumber.filter((value) => value > 0)).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('filter with an async predicate keeps the value', () => {
    expectTypeOf(asyncNumber.filter((value) => Promise.resolve(value > 0))).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('filter with a type guard narrows the value', () => {
    expectTypeOf(asyncMixed.filter(isString)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('reject with a boolean predicate keeps the value', () => {
    expectTypeOf(asyncNumber.reject((value) => value > 0)).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('reject with a type guard removes its type from the value', () => {
    expectTypeOf(asyncMixed.reject(isString)).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('tap keeps the value', () => {
    expectTypeOf(asyncNumber.tap(() => undefined)).toEqualTypeOf<AsyncOptional<number>>();
    expectTypeOf(asyncNumber.tap(() => Promise.resolve(undefined))).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('or widens the value with an Optional', () => {
    expectTypeOf(asyncNumber.or(some('fallback'))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('orElse widens the value with a function', () => {
    expectTypeOf(asyncNumber.orElse(() => some('fallback'))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('orElse widens the value with an async function', () => {
    expectTypeOf(asyncNumber.orElse(() => loadAsync(1))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('toAsync keeps the AsyncOptional', () => {
    expectTypeOf(asyncNumber.toAsync()).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('keeps chaining through several methods', async () => {
    const chained = asyncNumber
      .map((value) => String(value))
      .filter((value) => value.length > 0)
      .flatMap((value) => some(value.length));

    expectTypeOf(chained).toEqualTypeOf<AsyncOptional<number>>();
    expectTypeOf(await chained).toEqualTypeOf<SyncOptional<number>>();
  });
});

describe('prop', () => {
  it('strips undefined and keeps null', () => {
    expectTypeOf(asyncProfile.prop('nickname')).toEqualTypeOf<AsyncOptional<string>>();
    expectTypeOf(asyncProfile.prop('address')).toEqualTypeOf<AsyncOptional<string | null>>();
  });

  it('on a required key gives an AsyncOptional of the property', () => {
    expectTypeOf(asyncProfile.prop('name')).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('rejects an unknown key', () => {
    expectTypeOf<AsyncOptional<Profile>['prop']>().toBeFunction();

    // @ts-expect-error the key is not a property of Profile
    void asyncProfile.prop('missing');
  });
});


describe('conversion to AsyncResult', () => {
  it('okOr gives an AsyncResult with the given error', () => {
    expectTypeOf(asyncNumber.okOr(new Error())).toEqualTypeOf<AsyncResult<number, Error>>();
  });

  it('okOrElse with a sync callback gives an AsyncResult', () => {
    expectTypeOf(asyncNumber.okOrElse(() => new Error())).toEqualTypeOf<AsyncResult<number, Error>>();
  });

  it('okOrElse with an async callback gives an AsyncResult of the awaited error', () => {
    expectTypeOf(asyncNumber.okOrElse(() => Promise.resolve(new Error()))).toEqualTypeOf<AsyncResult<number, Error>>();
  });
});

describe('terminal methods', () => {
  it('unwrap gives a promise of the value', () => {
    expectTypeOf(asyncNumber.unwrap()).toEqualTypeOf<Promise<number>>();
    expectTypeOf(asyncNumber.unwrap('missing')).toEqualTypeOf<Promise<number>>();
  });

  it('unwrapOr and unwrapOrElse give a promise of the value or the fallback', () => {
    expectTypeOf(asyncNumber.unwrapOr('fallback')).toEqualTypeOf<Promise<number | 'fallback'>>();
    expectTypeOf(asyncNumber.unwrapOrElse(() => true)).toEqualTypeOf<Promise<number | boolean>>();
  });

  it('toNullable and toUndefined give a promise of the value or the empty value', () => {
    expectTypeOf(asyncNumber.toNullable()).toEqualTypeOf<Promise<number | null>>();
    expectTypeOf(asyncNumber.toUndefined()).toEqualTypeOf<Promise<number | undefined>>();
  });

  it('match gives a promise of what the handlers return, awaited', () => {
    const matched = asyncNumber.match({
      some: async (value) => Promise.resolve(value > 0),
      none: () => 'none' as const,
    });

    expectTypeOf(matched).toEqualTypeOf<Promise<boolean | 'none'>>();
  });

  it('isSomeAnd gives a promise of a boolean', () => {
    expectTypeOf(asyncNumber.isSomeAnd((value) => value > 0)).toEqualTypeOf<Promise<boolean>>();
  });

  it('has no type guards', () => {
    expectTypeOf(asyncNumber).not.toHaveProperty('isSome');
    expectTypeOf(asyncNumber).not.toHaveProperty('isNone');

    // @ts-expect-error a pending value cannot be narrowed, await it first
    expectTypeOf(asyncNumber.isSome).toBeFunction();
  });
});


describe('ValueOf', () => {
  it('extracts the value of an AsyncOptional', () => {
    expectTypeOf<ValueOf<AsyncOptional<number>>>().toEqualTypeOf<number>();
  });
});

describe('zip and xor', () => {
  it('zip pairs with an Optional and stays async', () => {
    expectTypeOf(asyncNumber.zip(some('a'))).toEqualTypeOf<AsyncOptional<[number, string]>>();
  });

  it('zip pairs with an AsyncOptional', () => {
    expectTypeOf(asyncNumber.zip(asyncMixed)).toEqualTypeOf<AsyncOptional<[number, string | number]>>();
  });

  it('xor keeps the union of the values and stays async', () => {
    expectTypeOf(asyncNumber.xor(some('a'))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('xor takes a promise of an Optional', () => {
    expectTypeOf(asyncNumber.xor(loadPromise(1))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('has no toJSON and no iterator', () => {
    expectTypeOf(asyncNumber).not.toHaveProperty('toJSON');
    expectTypeOf(asyncNumber).not.toExtend<Iterable<number>>();
  });
});


function passed<T>(source: AsyncOptional<T>): AsyncOptional<T> {
  return source
    .map((value) => value)
    .tap((value) => value)
    .filter(() => true);
}

function loaded<T>(source: AsyncOptional<T>, load: (value: T) => Promise<T | undefined>): AsyncOptional<T> {
  return source.map(load);
}

describe('generic code', () => {
  it('keeps a type parameter through an async chain', () => {
    expectTypeOf(passed(asyncNumber)).toEqualTypeOf<AsyncOptional<number>>();
    expectTypeOf(loaded(asyncNumber, loadMissing)).toEqualTypeOf<AsyncOptional<number>>();
  });
});
