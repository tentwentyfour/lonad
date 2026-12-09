import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import {
  type Defined,
  from,
  type OptionalJSON,
  type Optional,
  type OptionalOnly,
  none,
  type PresentValue,
  type PromiseInOptional,
  some,
  type Some,
  type ValueOf,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import {
  err,
  ok,
  type ResultInTap,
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
declare const profile: Optional<Profile>;
declare const optionalNumber: Optional<number>;
declare const optionalText: Optional<string>;
declare const branches: Optional<number> | Optional<string>;
declare const promiseText: Promise<Optional<string>>;

function isString(value: string | number): value is string {
  return typeof value === 'string';
}

describe('constructors', () => {
  it('some of undefined is an Optional of undefined', () => {
    expectTypeOf(some(undefined)).toEqualTypeOf<Optional<undefined>>();
  });

  it('some keeps undefined and null', () => {
    expectTypeOf(some(maybeText)).toEqualTypeOf<Optional<string | undefined>>();
    expectTypeOf(some(null)).toEqualTypeOf<Optional<null>>();
    expectTypeOf(some(maybeNullText)).toEqualTypeOf<Optional<string | null | undefined>>();
  });

  it('map to undefined gives an Optional of undefined', () => {
    expectTypeOf(some(1).map(() => undefined)).toEqualTypeOf<Optional<undefined>>();
    expectTypeOf(some(1).map(() => {})).toEqualTypeOf<Optional<void>>();
  });

  it('map keeps undefined and null', () => {
    expectTypeOf(some(1).map((): string | null | undefined => maybeNullText)).toEqualTypeOf<Optional<string | null | undefined>>();
    expectTypeOf(some(1).map(() => null)).toEqualTypeOf<Optional<null>>();
  });

  it('flatMap with from strips undefined and keeps null', () => {
    expectTypeOf(some(1).flatMap((): Optional<string | null> => from(maybeNullText))).toEqualTypeOf<Optional<string | null>>();
    expectTypeOf(some(1).flatMap(() => from(maybeNullText))).toEqualTypeOf<Optional<string | null>>();
  });

  it('from strips undefined', () => {
    expectTypeOf(from(maybeText)).toEqualTypeOf<Optional<string>>();
  });

  it('from keeps null', () => {
    expectTypeOf(from(null)).toEqualTypeOf<Optional<null>>();
    expectTypeOf(from(maybeNullText)).toEqualTypeOf<Optional<string | null>>();
  });

  it('none is assignable to an Optional of number', () => {
    expectTypeOf(none).toExtend<Optional<number>>();
  });

  it('none is an Optional of never', () => {
    expectTypeOf(none).toEqualTypeOf<Optional<never>>();
  });
});

describe('a promise', () => {
  it('map and tap give a PromiseInOptional for a callback that returns a promise', () => {
    expectTypeOf(optionalNumber.map((value) => Promise.resolve(String(value)))).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(optionalNumber.map(async (value) => Promise.resolve(String(value)))).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(optionalNumber.map((value) => value > 0
      ? value
      : Promise.resolve(value))).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(optionalNumber.tap(() => Promise.resolve(undefined))).toEqualTypeOf<PromiseInOptional>();
  });

  it('from and prop give a PromiseInOptional', () => {
    expectTypeOf(from(Promise.resolve(maybeText))).toEqualTypeOf<PromiseInOptional>();
    expectTypeOf(some({ pending: promiseText }).prop('pending')).toEqualTypeOf<PromiseInOptional>();
  });

  it('a PromiseInOptional is not an Optional and has none of its methods', () => {
    expectTypeOf<PromiseInOptional>().not.toExtend<Optional<unknown>>();
    expectTypeOf<PromiseInOptional>().not.toHaveProperty('unwrap');
    expectTypeOf<PromiseInOptional>().not.toHaveProperty('map');
  });

  it('flatMap, filter and reject reject a callback that returns a promise', () => {
    expectTypeOf(optionalNumber.flatMap(() => optionalText)).toEqualTypeOf<Optional<string>>();

    // @ts-expect-error the callback must return an Optional
    void optionalNumber.flatMap(() => promiseText);
    // @ts-expect-error an AsyncResult is not an Optional
    void optionalNumber.flatMap(() => ok(1).toAsync());
    // @ts-expect-error the predicate must return a boolean
    void optionalNumber.filter((value) => Promise.resolve(value > 0));
    // @ts-expect-error the predicate must return a boolean
    void optionalNumber.reject((value) => Promise.resolve(value > 0));
  });

  it('or, orElse, and, zip and xor reject a promise of an Optional', () => {
    expectTypeOf(optionalNumber.or(optionalText)).toEqualTypeOf<Optional<number | string>>();

    // @ts-expect-error the alternative must be an Optional
    void optionalNumber.or(promiseText);
    // @ts-expect-error the callback must return an Optional
    void optionalNumber.orElse(() => promiseText);
    // @ts-expect-error the other must be an Optional
    void optionalNumber.and(promiseText);
    // @ts-expect-error the other must be an Optional
    void optionalNumber.zip(promiseText);
    // @ts-expect-error the other must be an Optional
    void optionalNumber.xor(promiseText);
  });

  it('some keeps a promise as the value', () => {
    expectTypeOf(some(promiseText)).toEqualTypeOf<Optional<Promise<Optional<string>>>>();
  });
});

describe('map with a callback that returns an Optional', () => {
  it('keeps the Optional as the value', () => {
    expectTypeOf(optionalNumber.map(() => optionalText)).toEqualTypeOf<Optional<Optional<string>>>();
  });

  it('keeps a Result as the value', () => {
    expectTypeOf(optionalNumber.map(() => ok(1))).toEqualTypeOf<Optional<SyncResult<number, never>>>();
  });

  it('keeps an Optional returned for some values as the value', () => {
    expectTypeOf(optionalNumber.map((value) => value > 0
      ? optionalText
      : value)).toEqualTypeOf<Optional<Optional<string> | number>>();
  });
});

describe('map with a nullable callback', () => {
  it('keeps undefined and null', () => {
    expectTypeOf(profile.map((value) => value.address)).toEqualTypeOf<Optional<string | null>>();
    expectTypeOf(profile.map((value) => value.nickname)).toEqualTypeOf<Optional<string | undefined>>();
  });
});

describe('tap', () => {
  it('gives a ResultInTap for an effect that returns a Result', () => {
    expectTypeOf(optionalNumber.tap(() => ok('saved'))).toEqualTypeOf<ResultInTap>();
    expectTypeOf(optionalNumber.tap((value) => value > 0
      ? undefined
      : err('negative'))).toEqualTypeOf<ResultInTap>();
  });

  it('keeps the Optional for an effect that returns an Optional, any or nothing', () => {
    expectTypeOf(optionalNumber.tap(() => none)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(optionalNumber.tap(returnAny)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(optionalNumber.tap(() => undefined)).toEqualTypeOf<Optional<number>>();
  });
});

describe('flatten', () => {
  it('continues with the Optional a Some holds', () => {
    expectTypeOf(some(some(1)).flatten()).toEqualTypeOf<Optional<number>>();
    expectTypeOf(optionalNumber.map(() => optionalText).flatten()).toEqualTypeOf<Optional<string>>();
    expectTypeOf(some(ok(1)).flatten()).toEqualTypeOf<Optional<number>>();
  });

  it('rejects an Optional whose value is not an Optional', () => {
    expectTypeOf(some(some('text')).flatten()).toEqualTypeOf<Optional<string>>();

    // @ts-expect-error the value is not an Optional
    optionalNumber.flatten();
  });
});

describe('flatTap', () => {
  it('keeps the value type and rejects a plain value', () => {
    expectTypeOf(profile.flatTap((value) => from(value.nickname))).toEqualTypeOf<Optional<Profile>>();
    expectTypeOf(optionalNumber.flatTap(() => ok('saved'))).toEqualTypeOf<Optional<number>>();

    // @ts-expect-error a plain value is neither an Optional nor a Result
    optionalNumber.flatTap(() => 1);
  });
});

describe('prop', () => {
  it('on a required key gives an Optional of the property', () => {
    expectTypeOf(profile.prop('name')).toEqualTypeOf<Optional<string>>();
  });

  it('on an optional key strips undefined', () => {
    expectTypeOf(profile.prop('nickname')).toEqualTypeOf<Optional<string>>();
  });

  it('on a nullable key keeps null', () => {
    expectTypeOf(profile.prop('address')).toEqualTypeOf<Optional<string | null>>();
  });

  it('flattens an Optional property', () => {
    expectTypeOf(some({
      inner: optionalText,
    }).prop('inner')).toEqualTypeOf<Optional<string>>();
  });

  it('turns a property typed any into unknown', () => {
    expectTypeOf(some(anyRecord).prop('data')).toEqualTypeOf<Optional<unknown>>();
  });

  it('rejects an unknown key', () => {
    expectTypeOf<Optional<Profile>['prop']>().toBeFunction();

    // @ts-expect-error the key is not a property of Profile
    profile.prop('missing');
  });
});

describe('flatMap', () => {
  it('with an Optional gives an Optional', () => {
    expectTypeOf(optionalNumber.flatMap((value) => some(String(value)))).toEqualTypeOf<Optional<string>>();
  });

  it('rejects a callback that does not return an Optional', () => {
    expectTypeOf<Optional<number>['flatMap']>().toBeFunction();

    // @ts-expect-error the callback must return an Optional
    void optionalNumber.flatMap((value) => value);
  });
});

describe('filter', () => {
  it('with a type guard narrows the value', () => {
    const mixed = some<string | number>('text');

    expectTypeOf(mixed.filter(isString)).toEqualTypeOf<Optional<string>>();
  });

  it('with a boolean predicate keeps the value', () => {
    expectTypeOf(optionalNumber.filter((value) => value > 0)).toEqualTypeOf<Optional<number>>();
  });

  it('does not let any in through a type guard to any[]', () => {
    expectTypeOf(some<unknown>([1]).filter(Array.isArray)).toEqualTypeOf<Optional<unknown[]>>();
    expectTypeOf(some<string | string[]>('a').filter(Array.isArray)).toEqualTypeOf<Optional<string[]>>();
  });
});

describe('reject', () => {
  it('with a type guard removes its type from the value', () => {
    const mixed = some<string | number>('text');

    expectTypeOf(mixed.reject(isString)).toEqualTypeOf<Optional<number>>();
  });

  it('with a boolean predicate keeps the value', () => {
    expectTypeOf(optionalNumber.reject((value) => value > 0)).toEqualTypeOf<Optional<number>>();
  });
});

describe('or', () => {
  it('widens the value with an Optional', () => {
    expectTypeOf(optionalNumber.or(some('fallback'))).toEqualTypeOf<Optional<number | string>>();
  });

  it('does not take a function', () => {
    expectTypeOf(optionalNumber.or(some('fallback'))).toEqualTypeOf<Optional<number | string>>();

    // @ts-expect-error a function alternative belongs to orElse
    void optionalNumber.or(() => some('fallback'));
  });
});

describe('orElse', () => {
  it('widens the value with a function', () => {
    expectTypeOf(optionalNumber.orElse(() => some('fallback'))).toEqualTypeOf<Optional<number | string>>();
  });
});

describe('and', () => {
  it('takes the value type of the other Optional', () => {
    expectTypeOf(optionalNumber.and(some('other'))).toEqualTypeOf<Optional<string>>();
  });

  it('takes the value type of an Ok', () => {
    expectTypeOf(optionalNumber.and(ok(true))).toEqualTypeOf<Optional<boolean>>();
  });
});

describe('missing values collapse to None', () => {
  it('from unwraps an Optional', () => {
    expectTypeOf(from(optionalNumber)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(from(none)).toEqualTypeOf<Optional<never>>();
  });

  it('from keeps a Result as a value', () => {
    expectTypeOf(from(ok(1))).toEqualTypeOf<Optional<SyncResult<number, never>>>();
  });

  it('PresentValue strips undefined, keeps null and unwraps Optionals', () => {
    expectTypeOf<PresentValue<string | null>>().toEqualTypeOf<string | null>();
    expectTypeOf<PresentValue<string | undefined>>().toEqualTypeOf<string>();
    expectTypeOf<PresentValue<Optional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<PresentValue<Optional<number> | undefined>>().toEqualTypeOf<number>();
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
    expectTypeOf<Optional<number>['match']>().parameter(0).toHaveProperty('none');

    // @ts-expect-error the none handler is required
    optionalNumber.match({ some: (value) => value });
  });

  it('requires the some handler', () => {
    expectTypeOf<Optional<number>['match']>().parameter(0).toHaveProperty('some');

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
      expectTypeOf(optionalNumber).toExtend<Optional<string>>();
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
      expectTypeOf(optionalNumber).toEqualTypeOf<Optional<number>>();
    }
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
  it('extracts from an Optional', () => {
    expectTypeOf<ValueOf<Optional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<ValueOf<Some<number>>>().toEqualTypeOf<number>();
  });
});

describe('zip', () => {
  it('pairs the values of two Optionals', () => {
    expectTypeOf(optionalNumber.zip(optionalText)).toEqualTypeOf<Optional<[number, string]>>();
  });

  it('rejects something else than an Optional', () => {
    expectTypeOf(optionalNumber.zip(optionalText)).toEqualTypeOf<Optional<[number, string]>>();

    // @ts-expect-error a number is not an Optional
    void optionalNumber.zip(1);
  });
});

describe('xor', () => {
  it('keeps the union of the values', () => {
    expectTypeOf(optionalNumber.xor(optionalText)).toEqualTypeOf<Optional<number | string>>();
  });

  it('keeps the value type of the same type', () => {
    expectTypeOf(optionalNumber.xor(optionalNumber)).toEqualTypeOf<Optional<number>>();
  });

  it('rejects something else than an Optional', () => {
    expectTypeOf(optionalNumber.xor(optionalText)).toEqualTypeOf<Optional<number | string>>();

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
    expectTypeOf(some(1).flatMap(() => ok('a'))).toEqualTypeOf<Optional<string>>();
  });

  it('flatMap of an Err gives Optional<never>', () => {
    expectTypeOf(some(1).flatMap(() => err('failed'))).toEqualTypeOf<Optional<never>>();
  });

  it('or, zip and xor take a Result', () => {
    expectTypeOf(from(1).or(ok(2))).toEqualTypeOf<Optional<number>>();
    expectTypeOf(some(1).zip(ok('a'))).toEqualTypeOf<Optional<[number, string]>>();
    expectTypeOf(some(1).xor(ok('a'))).toEqualTypeOf<Optional<number | string>>();
  });

  it('ValueOf reads the value type of a Result', () => {
    expectTypeOf<ValueOf<SyncResult<number, string>>>().toEqualTypeOf<number>();
  });
});

describe('any becomes unknown', () => {
  it('turns any into unknown for some and from', () => {
    expectTypeOf(some(anyValue)).toEqualTypeOf<Optional<unknown>>();
    expectTypeOf(from(anyValue)).toEqualTypeOf<Optional<unknown>>();
    expectTypeOf<PresentValue<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
    expectTypeOf<ValueOf<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
  });

  it('turns any returned by a callback into unknown', () => {
    expectTypeOf(optionalNumber.map(returnAny)).toEqualTypeOf<Optional<unknown>>();
    expectTypeOf(optionalNumber.flatMap(returnAny)).toEqualTypeOf<Optional<unknown>>();
    expectTypeOf(optionalNumber.or(anyValue)).toEqualTypeOf<Optional<unknown>>();
    expectTypeOf(optionalNumber.okOr(anyValue)).toEqualTypeOf<SyncResult<number>>();
    expectTypeOf(optionalNumber.okOrElse(returnAny)).toEqualTypeOf<SyncResult<number>>();
  });

  it('turns a property typed any into unknown', () => {
    expectTypeOf(some(anyRecord).prop('data')).toEqualTypeOf<Optional<unknown>>();
  });

  it('keeps the type of a property that is not any', () => {
    expectTypeOf(profile.prop('nickname')).toEqualTypeOf<Optional<string>>();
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
    expectTypeOf<OptionalOnly<Optional<number>>>().toEqualTypeOf<unknown>();
    expectTypeOf<OptionalOnly<Optional<number> | null>>().toEqualTypeOf<unknown>();
  });

  it('is never for every other type', () => {
    expectTypeOf<OptionalOnly<string | null>>().toEqualTypeOf<never>();
    expectTypeOf<OptionalOnly<SyncResult<number, string>>>().toEqualTypeOf<never>();
  });
});

function passed<T>(source: Optional<T>): Optional<T> {
  return source
    .map((value) => value)
    .tap((value) => value)
    .filter(() => true);
}

function definedOf<T>(source: Optional<T | undefined>): Optional<Defined<T>> {
  return source.flatMap((value) => from(value));
}

function flattenedOptional<T>(source: Optional<Optional<T>>): Optional<T> {
  return source.flatten();
}

function chained<T>(source: Optional<T>): Optional<T> {
  return source.flatMap((value) => some(value));
}

function either<T>(source: Optional<T>, other: Optional<T>): Optional<T> {
  return source.or(other).orElse(() => other);
}

function paired<T, U>(source: Optional<T>, other: Optional<U>): Optional<[T, U]> {
  return source.zip(other);
}

function required<T, E>(source: Optional<T>, error: E): SyncResult<T, E> {
  return source.okOrElse(() => error);
}

function requiredWith<T, E>(source: Optional<T>, error: E): SyncResult<T, E> {
  return source.okOr(error);
}

function plainIdOf<T extends { id: string }>(source: Optional<T>): Optional<T['id']> {
  return source.prop('id');
}

function wrapped<T>(value: T): Optional<T> {
  return some(value);
}

function present<T>(value: T | undefined): Optional<T> {
  return from(value);
}

describe('a union of Optionals from several branches', () => {
  it('map and filter combine the branches', () => {
    expectTypeOf(branches.map((value) => value)).toEqualTypeOf<Optional<number | string>>();
    expectTypeOf(branches.filter((value) => value !== 0)).toEqualTypeOf<Optional<number | string>>();
  });

  it('terminal methods combine the branches', () => {
    expectTypeOf(branches.toUndefined()).toEqualTypeOf<number | string | undefined>();
  });
});

describe('generic code', () => {
  it('keeps a type parameter through the methods', () => {
    expectTypeOf(passed(optionalNumber)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(definedOf(some<number | undefined>(1))).toEqualTypeOf<Optional<number>>();
    expectTypeOf(chained(optionalNumber)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(flattenedOptional(some(optionalNumber))).toEqualTypeOf<Optional<number>>();
    expectTypeOf(either(optionalNumber, optionalNumber)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(paired(optionalNumber, optionalText)).toEqualTypeOf<Optional<[number, string]>>();
    expectTypeOf(required(optionalNumber, 'missing')).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(requiredWith(optionalNumber, 'missing')).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps a type parameter through prop', () => {
    expectTypeOf(plainIdOf(some({ id: 'a' }))).toEqualTypeOf<Optional<string>>();
  });

  it('keeps a type parameter through some and from', () => {
    expectTypeOf(wrapped(1)).toEqualTypeOf<Optional<number>>();
    expectTypeOf(present(maybeText)).toEqualTypeOf<Optional<string>>();
  });
});
