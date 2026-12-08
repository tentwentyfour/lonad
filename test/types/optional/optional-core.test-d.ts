import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { AsyncOptional } from '#lonad/optional/async-optional';
import {
  type Defined,
  from,
  type LiftOptional,
  type ModeOptional,
  type OptionalJSON,
  type Optional,
  type OptionalOnly,
  none,
  type PresentValue,
  type SyncOptional,
  some,
  type Some,
  type ValueOf,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import {
  err,
  ok,
  type SyncResult,
} from '#lonad/result/result-core';

interface Profile {
  name: string;
  nickname?: string;
  address: string | null;
}

declare const maybeText: string | undefined;
declare const maybeNullText: string | null | undefined;
declare const anyValue: ReturnType<typeof JSON.parse>;
declare const anyRecord: {
  data: ReturnType<typeof JSON.parse>;
};
declare const returnAny: () => ReturnType<typeof JSON.parse>;
declare const profile: SyncOptional<Profile>;
declare const optionalNumber: SyncOptional<number>;
declare const asyncNumber: AsyncOptional<number>;
declare const eitherNumber: Optional<number>;
declare const optionalText: SyncOptional<string>;
declare const branches: SyncOptional<number> | SyncOptional<string>;
declare const asyncText: AsyncOptional<string>;
declare const promiseText: Promise<SyncOptional<string>>;
declare const loadAsync: (value: number) => AsyncOptional<string>;
declare const loadPromise: (value: number) => Promise<SyncOptional<string>>;

function isString(value: string | number): value is string {
  return typeof value === 'string';
}

describe('constructors', () => {
  it('some of undefined is an Optional of never', () => {
    expectTypeOf(some(undefined)).toEqualTypeOf<SyncOptional<never>>();
  });

  it('some strips undefined and keeps null', () => {
    expectTypeOf(some(maybeText)).toEqualTypeOf<SyncOptional<string>>();
    expectTypeOf(some(null)).toEqualTypeOf<SyncOptional<null>>();
    expectTypeOf(some(maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
  });

  it('map to undefined gives an Optional of never', () => {
    expectTypeOf(some(1).map(() => undefined)).toEqualTypeOf<SyncOptional<never>>();
    expectTypeOf(some(1).map(() => {})).toEqualTypeOf<SyncOptional<never>>();
  });

  it('map strips undefined and keeps null', () => {
    expectTypeOf(some(1).map((): string | null | undefined => maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
    expectTypeOf(some(1).map(() => null)).toEqualTypeOf<SyncOptional<null>>();
  });

  it('from strips undefined', () => {
    expectTypeOf(from(maybeText)).toEqualTypeOf<SyncOptional<string>>();
  });

  it('from keeps null', () => {
    expectTypeOf(from(null)).toEqualTypeOf<SyncOptional<null>>();
    expectTypeOf(from(maybeNullText)).toEqualTypeOf<SyncOptional<string | null>>();
  });

  it('none is assignable to an Optional of number', () => {
    expectTypeOf(none).toExtend<SyncOptional<number>>();
  });

  it('none is an Optional of never', () => {
    expectTypeOf(none).toEqualTypeOf<SyncOptional<never>>();
  });
});

describe('sync stays sync', () => {
  it('map with a sync callback gives an Optional', () => {
    expectTypeOf(optionalNumber.map((value) => String(value))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('map with an async callback gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.map((value) => Promise.resolve(String(value)))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('awaiting an AsyncOptional gives an Optional', async () => {
    expectTypeOf(await optionalNumber.map((value) => Promise.resolve(String(value)))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('tap keeps the Optional and lifts with an async callback', () => {
    expectTypeOf(optionalNumber.tap(() => undefined)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(optionalNumber.tap(() => Promise.resolve(undefined))).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('toAsync gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.toAsync()).toEqualTypeOf<AsyncOptional<number>>();
  });
});

describe('map with a callback that returns an Optional', () => {
  it('flattens the Optional', () => {
    expectTypeOf(optionalNumber.map(() => optionalText)).toEqualTypeOf<SyncOptional<string>>();
    expectTypeOf(optionalNumber.map(loadAsync)).toEqualTypeOf<AsyncOptional<string>>();
    expectTypeOf(optionalNumber.map(loadPromise)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('keeps a Result as the value', () => {
    expectTypeOf(optionalNumber.map(() => ok(1))).toEqualTypeOf<SyncOptional<SyncResult<number, never>>>();
  });

  it('flattens an Optional returned for some values and keeps the others', () => {
    expectTypeOf(optionalNumber.map((value) => value > 0
      ? optionalText
      : value)).toEqualTypeOf<SyncOptional<string | number>>();
    expectTypeOf(optionalNumber.map((value) => value > 0
      ? some(value)
      : undefined)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(optionalNumber.map((value) => Promise.resolve(value > 0
      ? optionalText
      : null))).toEqualTypeOf<AsyncOptional<string | null>>();
  });
});

describe('map with a nullable callback', () => {
  it('strips undefined and keeps null', () => {
    expectTypeOf(profile.map((value) => value.address)).toEqualTypeOf<SyncOptional<string | null>>();
    expectTypeOf(profile.map((value) => value.nickname)).toEqualTypeOf<SyncOptional<string>>();
  });

  it('strips undefined and keeps null through a Promise', async () => {
    const mapped = profile.map((value) => Promise.resolve(value.address));

    expectTypeOf(mapped).toEqualTypeOf<AsyncOptional<string | null>>();
    expectTypeOf(await mapped).toEqualTypeOf<SyncOptional<string | null>>();
  });

  it('strips undefined through a Promise', () => {
    expectTypeOf(profile.map((value) => Promise.resolve(value.nickname))).toEqualTypeOf<AsyncOptional<string>>();
  });
});

describe('prop', () => {
  it('on a required key gives an Optional of the property', () => {
    expectTypeOf(profile.prop('name')).toEqualTypeOf<SyncOptional<string>>();
  });

  it('on an optional key strips undefined', () => {
    expectTypeOf(profile.prop('nickname')).toEqualTypeOf<SyncOptional<string>>();
  });

  it('on a nullable key keeps null', () => {
    expectTypeOf(profile.prop('address')).toEqualTypeOf<SyncOptional<string | null>>();
  });

  it('flattens an Optional property', () => {
    expectTypeOf(some({
      inner: optionalText,
    }).prop('inner')).toEqualTypeOf<SyncOptional<string>>();
  });

  it('turns a property typed any into unknown', () => {
    expectTypeOf(some(anyRecord).prop('data')).toEqualTypeOf<SyncOptional<unknown>>();
  });

  it('rejects an unknown key', () => {
    expectTypeOf<SyncOptional<Profile>['prop']>().toBeFunction();

    // @ts-expect-error the key is not a property of Profile
    profile.prop('missing');
  });
});

describe('flatMap', () => {
  it('with an Optional gives an Optional', () => {
    expectTypeOf(optionalNumber.flatMap((value) => some(String(value)))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('with an AsyncOptional gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.flatMap(loadAsync)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('with a Promise of an Optional gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.flatMap(loadPromise)).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('rejects a callback that does not return an Optional', () => {
    expectTypeOf<SyncOptional<number>['flatMap']>().toBeFunction();

    // @ts-expect-error the callback must return an Optional
    void optionalNumber.flatMap((value) => value);
  });
});

describe('filter', () => {
  it('with a type guard narrows the value', () => {
    const mixed = some<string | number>('text');

    expectTypeOf(mixed.filter(isString)).toEqualTypeOf<SyncOptional<string>>();
  });

  it('with a boolean predicate keeps the value', () => {
    expectTypeOf(optionalNumber.filter((value) => value > 0)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('with an async predicate gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.filter((value) => Promise.resolve(value > 0))).toEqualTypeOf<AsyncOptional<number>>();
  });

  it('does not let any in through a type guard to any[]', () => {
    expectTypeOf(some<unknown>([1]).filter(Array.isArray)).toEqualTypeOf<SyncOptional<unknown[]>>();
    expectTypeOf(some<string | string[]>('a').filter(Array.isArray)).toEqualTypeOf<SyncOptional<string[]>>();
  });
});

describe('reject', () => {
  it('with a type guard removes its type from the value', () => {
    const mixed = some<string | number>('text');

    expectTypeOf(mixed.reject(isString)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('with a boolean predicate keeps the value', () => {
    expectTypeOf(optionalNumber.reject((value) => value > 0)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('with an async predicate gives an AsyncOptional', () => {
    expectTypeOf(optionalNumber.reject((value) => Promise.resolve(value > 0))).toEqualTypeOf<AsyncOptional<number>>();
  });
});

describe('or', () => {
  it('widens the value with an Optional', () => {
    expectTypeOf(optionalNumber.or(some('fallback'))).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('gives an AsyncOptional with a pending alternative', () => {
    expectTypeOf(optionalNumber.or(loadAsync(1))).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('does not take a function', () => {
    expectTypeOf(optionalNumber.or(some('fallback'))).toEqualTypeOf<SyncOptional<number | string>>();

    // @ts-expect-error a function alternative belongs to orElse
    void optionalNumber.or(() => some('fallback'));
  });
});

describe('orElse', () => {
  it('widens the value with a function', () => {
    expectTypeOf(optionalNumber.orElse(() => some('fallback'))).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('gives an AsyncOptional with an async alternative', () => {
    expectTypeOf(optionalNumber.orElse(() => loadAsync(1))).toEqualTypeOf<AsyncOptional<number | string>>();
  });
});

describe('and', () => {
  it('takes the value type of the other Optional', () => {
    expectTypeOf(optionalNumber.and(some('other'))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('gives an AsyncOptional with a pending other', () => {
    expectTypeOf(optionalNumber.and(loadAsync(1))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('takes the value type of an Ok', () => {
    expectTypeOf(optionalNumber.and(ok(true))).toEqualTypeOf<SyncOptional<boolean>>();
  });
});

describe('missing values collapse to None', () => {
  it('from unwraps an Optional', () => {
    expectTypeOf(from(optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(from(none)).toEqualTypeOf<SyncOptional<never>>();
  });

  it('from of a promise gives an AsyncOptional', () => {
    expectTypeOf(from(Promise.resolve(maybeText))).toEqualTypeOf<AsyncOptional<string>>();
    expectTypeOf(from(loadAsync(1))).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('from keeps a Result as a value', () => {
    expectTypeOf(from(ok(1))).toEqualTypeOf<SyncOptional<SyncResult<number, never>>>();
  });

  it('PresentValue strips undefined, keeps null and unwraps Optionals', () => {
    expectTypeOf<PresentValue<string | null>>().toEqualTypeOf<string | null>();
    expectTypeOf<PresentValue<string | undefined>>().toEqualTypeOf<string>();
    expectTypeOf<PresentValue<SyncOptional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<PresentValue<SyncOptional<number> | undefined>>().toEqualTypeOf<number>();
  });
});

describe('match', () => {
  it('gives the union of both handler returns', () => {
    const matched = optionalNumber.match({
      some: (value) => value,
      none: () => 'empty',
    });

    expectTypeOf(matched).toEqualTypeOf<number | 'empty'>();
  });

  it('does not make returned objects readonly', () => {
    const matched = optionalNumber.match({
      some: (value) => ({ items: [value] }),
      none: () => null,
    });

    expectTypeOf(matched).toEqualTypeOf<{ items: number[] } | null>();
  });

  it('requires the none handler', () => {
    expectTypeOf<SyncOptional<number>['match']>().parameter(0).toHaveProperty('none');

    // @ts-expect-error the none handler is required
    optionalNumber.match({ some: (value) => value });
  });

  it('requires the some handler', () => {
    expectTypeOf<SyncOptional<number>['match']>().parameter(0).toHaveProperty('some');

    // @ts-expect-error the some handler is required
    optionalNumber.match({ none: () => 0 });
  });
});

describe('conversion to Result', () => {
  it('okOr gives a Result with the given error', () => {
    expectTypeOf(optionalNumber.okOr(new Error())).toEqualTypeOf<SyncResult<number, Error>>();
  });

  it('okOrElse with a sync callback gives a Result', () => {
    expectTypeOf(optionalNumber.okOrElse(() => new Error())).toEqualTypeOf<SyncResult<number, Error>>();
  });

  it('okOrElse with an async callback gives an AsyncResult', () => {
    expectTypeOf(optionalNumber.okOrElse(() => Promise.resolve(new Error()))).toEqualTypeOf<AsyncResult<number, Error>>();
  });

  it('okOr and okOrElse keep the literals of an array error, but not readonly', () => {
    expectTypeOf(optionalNumber.okOr(['missing'])).toEqualTypeOf<SyncResult<number, ['missing']>>();
    expectTypeOf(optionalNumber.okOrElse(() => ['missing'])).toEqualTypeOf<SyncResult<number, ['missing']>>();
  });
});

describe('terminal methods', () => {
  it('unwrap gives the value', () => {
    expectTypeOf(optionalNumber.unwrap()).toEqualTypeOf<number>();
  });

  it('unwrapOr and unwrapOrElse widen the value', () => {
    expectTypeOf(optionalNumber.unwrapOr('fallback')).toEqualTypeOf<number | string>();
    expectTypeOf(optionalNumber.unwrapOrElse(() => null)).toEqualTypeOf<number | null>();
  });

  it('toNullable and toUndefined add the empty value', () => {
    expectTypeOf(optionalNumber.toNullable()).toEqualTypeOf<number | null>();
    expectTypeOf(optionalNumber.toUndefined()).toEqualTypeOf<number | undefined>();
  });

  it('isSomeAnd gives a boolean', () => {
    expectTypeOf(optionalNumber.isSomeAnd((value) => value > 0)).toEqualTypeOf<boolean>();
  });
});

describe('narrowing', () => {
  it('a narrowed None fits an Optional of another type', () => {
    if (optionalNumber.isNone()) {
      expectTypeOf(optionalNumber).toExtend<SyncOptional<string>>();
    }
  });

  it('isSome narrows to Some and exposes the value', () => {
    if (optionalNumber.isSome()) {
      expectTypeOf(optionalNumber).toEqualTypeOf<Some<number>>();
      expectTypeOf(optionalNumber.value).toEqualTypeOf<number>();
    }
  });

  it('isSomeAnd narrows to Some and exposes the value', () => {
    if (optionalNumber.isSomeAnd((value) => value > 0)) {
      expectTypeOf(optionalNumber).toExtend<Some<number>>();
      expectTypeOf(optionalNumber.value).toEqualTypeOf<number>();
    }
  });

  it('isSomeAnd does not narrow when it returns false', () => {
    if (!optionalNumber.isSomeAnd((value) => value > 0)) {
      expectTypeOf(optionalNumber).toEqualTypeOf<SyncOptional<number>>();
    }
  });

  it('isSomeAnd gives a boolean or a promise of one on an Optional that can be async', () => {
    expectTypeOf(eitherNumber.isSomeAnd((value) => value > 0)).toEqualTypeOf<boolean | Promise<boolean>>();
  });

  it('does not expose the value without narrowing', () => {
    // @ts-expect-error value only exists on Some
    expectTypeOf(optionalNumber.value).toEqualTypeOf<number>();
  });

  it('discriminates on kind', () => {
    if (optionalNumber.kind === 'some') {
      expectTypeOf(optionalNumber.value).toEqualTypeOf<number>();
    }
  });
});

describe('ValueOf', () => {
  it('extracts from an Optional, an AsyncOptional and a Promise of an Optional', () => {
    expectTypeOf<ValueOf<SyncOptional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<ValueOf<AsyncOptional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<ValueOf<Promise<SyncOptional<number>>>>().toEqualTypeOf<number>();
  });
});

describe('ModeOptional', () => {
  it('gives a SyncOptional on a SyncOptional', () => {
    expectTypeOf<ModeOptional<number, SyncOptional<number>>>().toEqualTypeOf<SyncOptional<number>>();
  });

  it('gives an AsyncOptional on an AsyncOptional', () => {
    expectTypeOf<ModeOptional<number, AsyncOptional<number>>>().toEqualTypeOf<AsyncOptional<number>>();
  });

  it('gives either on an Optional', () => {
    expectTypeOf<ModeOptional<number, Optional<number>>>().toEqualTypeOf<SyncOptional<number> | AsyncOptional<number>>();
  });
});

describe('LiftOptional', () => {
  it('is sync without a receiver', () => {
    expectTypeOf<LiftOptional<string, number>>().toEqualTypeOf<SyncOptional<number>>();
  });

  it('stays sync for a sync return on a SyncOptional', () => {
    expectTypeOf<LiftOptional<string, number>>().toEqualTypeOf<SyncOptional<number>>();
  });

  it('lifts a promise return on a SyncOptional', () => {
    expectTypeOf<LiftOptional<Promise<string>, number>>().toEqualTypeOf<AsyncOptional<number>>();
  });

  it('lifts an AsyncOptional return on a SyncOptional', () => {
    expectTypeOf<LiftOptional<AsyncOptional<string>, number>>().toEqualTypeOf<AsyncOptional<number>>();
  });

  it('stays async for a sync return on an AsyncOptional', () => {
    expectTypeOf<LiftOptional<string, number, AsyncOptional<number>>>().toEqualTypeOf<AsyncOptional<number>>();
  });

  it('stays async for a promise return on an AsyncOptional', () => {
    expectTypeOf<LiftOptional<Promise<string>, number, AsyncOptional<number>>>().toEqualTypeOf<AsyncOptional<number>>();
  });
});

describe('zip', () => {
  it('pairs the values of two Optionals', () => {
    expectTypeOf(optionalNumber.zip(optionalText)).toEqualTypeOf<SyncOptional<[number, string]>>();
  });

  it('lifts an AsyncOptional other', () => {
    expectTypeOf(optionalNumber.zip(asyncText)).toEqualTypeOf<AsyncOptional<[number, string]>>();
  });

  it('lifts a promise of an Optional', () => {
    expectTypeOf(optionalNumber.zip(promiseText)).toEqualTypeOf<AsyncOptional<[number, string]>>();
  });

  it('stays async on an AsyncOptional', () => {
    expectTypeOf(asyncText.zip(optionalNumber)).toEqualTypeOf<AsyncOptional<[string, number]>>();
  });

  it('rejects something else than an Optional', () => {
    expectTypeOf(optionalNumber.zip(optionalText)).toEqualTypeOf<SyncOptional<[number, string]>>();

    // @ts-expect-error a number is not an Optional
    void optionalNumber.zip(1);
  });
});

describe('xor', () => {
  it('keeps the union of the values', () => {
    expectTypeOf(optionalNumber.xor(optionalText)).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('keeps the value type of the same type', () => {
    expectTypeOf(optionalNumber.xor(optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
  });

  it('lifts an AsyncOptional other', () => {
    expectTypeOf(optionalNumber.xor(asyncText)).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('lifts a promise of an Optional', () => {
    expectTypeOf(optionalNumber.xor(promiseText)).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('stays async on an AsyncOptional', () => {
    expectTypeOf(asyncText.xor(optionalNumber)).toEqualTypeOf<AsyncOptional<string | number>>();
  });

  it('rejects something else than an Optional', () => {
    expectTypeOf(optionalNumber.xor(optionalText)).toEqualTypeOf<SyncOptional<number | string>>();

    // @ts-expect-error a number is not an Optional
    void optionalNumber.xor(1);
  });
});

describe('toJSON', () => {
  it('returns an OptionalJSON of the value', () => {
    expectTypeOf(optionalNumber.toJSON()).toEqualTypeOf<OptionalJSON<number>>();
  });

  it('is a some or none description', () => {
    expectTypeOf<OptionalJSON<number>>().toEqualTypeOf<
      | {
        kind: 'some';
        value: number;
      }
      | {
        kind: 'none';
      }
    >();
  });

  it('is available on a Some and on None', () => {
    expectTypeOf(some(1).toJSON()).toEqualTypeOf<OptionalJSON<number>>();
    expectTypeOf(none.toJSON()).toEqualTypeOf<OptionalJSON<never>>();
  });
});

describe('iterator', () => {
  it('spreads into an array of the value', () => {
    expectTypeOf([...optionalNumber]).toEqualTypeOf<number[]>();
  });

  it('spreads None into an empty array of never', () => {
    expectTypeOf([...none]).toEqualTypeOf<never[]>();
  });

  it('iterates with the type of the value', () => {
    for (const value of optionalText) {
      expectTypeOf(value).toEqualTypeOf<string>();
    }
  });
});

describe('accepting a Result', () => {
  it('flatMap takes the value type of an Ok', () => {
    expectTypeOf(some(1).flatMap(() => ok('a'))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('flatMap of an Err gives SyncOptional<never>', () => {
    expectTypeOf(some(1).flatMap(() => err('failed'))).toEqualTypeOf<SyncOptional<never>>();
  });

  it('flatMap of an AsyncResult gives an AsyncOptional', () => {
    expectTypeOf(some(1).flatMap(() => ok('a').toAsync())).toEqualTypeOf<AsyncOptional<string>>();
  });

  it('or, zip and xor take a Result', () => {
    expectTypeOf(from(1).or(ok(2))).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(some(1).zip(ok('a'))).toEqualTypeOf<SyncOptional<[number, string]>>();
    expectTypeOf(some(1).xor(ok('a'))).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('ValueOf reads the value type of a Result', () => {
    expectTypeOf<ValueOf<SyncResult<number, string>>>().toEqualTypeOf<number>();
    expectTypeOf<ValueOf<AsyncResult<number, string>>>().toEqualTypeOf<number>();
  });
});

describe('any becomes unknown', () => {
  it('turns any into unknown for some and from', () => {
    expectTypeOf(some(anyValue)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(from(anyValue)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf<PresentValue<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
    expectTypeOf<ValueOf<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
  });

  it('turns any returned by a callback into unknown', () => {
    expectTypeOf(optionalNumber.map(returnAny)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(optionalNumber.flatMap(returnAny)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(optionalNumber.or(anyValue)).toEqualTypeOf<SyncOptional<unknown>>();
    expectTypeOf(optionalNumber.okOr(anyValue)).toEqualTypeOf<SyncResult<number>>();
    expectTypeOf(optionalNumber.okOrElse(returnAny)).toEqualTypeOf<SyncResult<number>>();
  });

  it('turns a property typed any into unknown', () => {
    expectTypeOf(some(anyRecord).prop('data')).toEqualTypeOf<SyncOptional<unknown>>();
  });

  it('keeps the type of a property that is not any', () => {
    expectTypeOf(profile.prop('nickname')).toEqualTypeOf<SyncOptional<string>>();
  });
});

describe('literal errors', () => {
  it('keeps a literal error of okOr and okOrElse', () => {
    expectTypeOf(optionalNumber.okOr('missing')).toEqualTypeOf<SyncResult<number, 'missing'>>();
    expectTypeOf(optionalNumber.okOrElse(() => 'missing')).toEqualTypeOf<SyncResult<number, 'missing'>>();
  });
});

describe('Defined', () => {
  it('strips undefined', () => {
    expectTypeOf<Defined<string | undefined>>().toEqualTypeOf<string>();
  });

  it('strips void', () => {
    expectTypeOf<Defined<number | void>>().toEqualTypeOf<number>();
  });

  it('keeps null', () => {
    expectTypeOf<Defined<string | null | undefined>>().toEqualTypeOf<string | null>();
  });

  it('is never for undefined alone', () => {
    expectTypeOf<Defined<undefined>>().toEqualTypeOf<never>();
  });

  it('keeps a type that holds no undefined', () => {
    expectTypeOf<Defined<number>>().toEqualTypeOf<number>();
    expectTypeOf<Defined<null>>().toEqualTypeOf<null>();
  });
});

describe('OptionalOnly', () => {
  it('is unknown for an Optional, or a union with one', () => {
    expectTypeOf<OptionalOnly<SyncOptional<number>>>().toEqualTypeOf<unknown>();
    expectTypeOf<OptionalOnly<SyncOptional<number> | null>>().toEqualTypeOf<unknown>();
  });

  it('is never for every other type', () => {
    expectTypeOf<OptionalOnly<string | null>>().toEqualTypeOf<never>();
    expectTypeOf<OptionalOnly<SyncResult<number, string>>>().toEqualTypeOf<never>();
  });
});

function passed<T>(source: SyncOptional<T>): SyncOptional<T> {
  return source
    .map((value) => value)
    .tap((value) => value)
    .filter(() => true);
}

function definedOf<T>(source: SyncOptional<T | undefined>): SyncOptional<T> {
  return source.map((value) => value);
}

function chained<T>(source: SyncOptional<T>): SyncOptional<T> {
  return source.flatMap((value) => some(value));
}

function either<T>(source: SyncOptional<T>, other: SyncOptional<T>): SyncOptional<T> {
  return source.or(other).orElse(() => other);
}

function paired<T, U>(source: SyncOptional<T>, other: SyncOptional<U>): SyncOptional<[T, U]> {
  return source.zip(other);
}

function required<T, E>(source: SyncOptional<T>, error: E): SyncResult<T, E> {
  return source.okOrElse(() => error);
}

function requiredWith<T, E>(source: SyncOptional<T>, error: E): SyncResult<T, E> {
  return source.okOr(error);
}

function plainIdOf<T extends { id: string }>(source: SyncOptional<T>): SyncOptional<T['id']> {
  return source.prop('id');
}

function wrapped<T>(value: T): SyncOptional<T> {
  return some(value);
}

function present<T>(value: T | undefined): SyncOptional<T> {
  return from(value);
}

describe('a union of Optionals from several branches', () => {
  it('map and filter combine the branches', () => {
    expectTypeOf(branches.map((value) => value)).toEqualTypeOf<SyncOptional<number | string>>();
    expectTypeOf(branches.filter((value) => value !== 0)).toEqualTypeOf<SyncOptional<number | string>>();
  });

  it('toAsync combines the branches', () => {
    expectTypeOf(branches.toAsync()).toEqualTypeOf<AsyncOptional<number | string>>();
  });

  it('terminal methods combine the branches', () => {
    expectTypeOf(branches.toUndefined()).toEqualTypeOf<number | string | undefined>();
  });
});

describe('generic code', () => {
  it('keeps a type parameter through the methods', () => {
    expectTypeOf(passed(optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(definedOf(some<number | undefined>(1))).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(chained(optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(either(optionalNumber, optionalNumber)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(paired(optionalNumber, optionalText)).toEqualTypeOf<SyncOptional<[number, string]>>();
    expectTypeOf(required(optionalNumber, 'missing')).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(requiredWith(optionalNumber, 'missing')).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps a type parameter through prop', () => {
    expectTypeOf(plainIdOf(some({ id: 'a' }))).toEqualTypeOf<SyncOptional<string>>();
  });

  it('keeps a type parameter through some and from', () => {
    expectTypeOf(wrapped(1)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(present(maybeText)).toEqualTypeOf<SyncOptional<string>>();
  });
});

function eitherOptional<T>(source: Optional<T>): Optional<T> {
  return source.map((value) => value).filter(() => true);
}

describe('Optional, sync or async', () => {
  it('takes a SyncOptional and an AsyncOptional', () => {
    expectTypeOf(eitherOptional(optionalNumber)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(eitherOptional(asyncNumber)).toEqualTypeOf<Optional<number>>();
  });

  it('gives back the same kind it was called on', () => {
    expectTypeOf(optionalNumber.map((value) => value + 1)).toEqualTypeOf<SyncOptional<number>>();
    expectTypeOf(asyncNumber.map((value) => value + 1)).toEqualTypeOf<AsyncOptional<number>>();
    expectTypeOf(eitherNumber.map((value) => value + 1)).toEqualTypeOf<Optional<number>>();
  });

  it('gives a SyncOptional when awaited', async () => {
    expectTypeOf(await eitherNumber).toEqualTypeOf<SyncOptional<number>>();
  });
});
