import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';
import { UnwrapError } from '#lonad/internal/unwrap-error';
import {
  from,
  isOptional,
  none,
  None,
  type Optional,
  some,
  Some,
} from '#lonad/optional/optional-core';
import { PendingResult } from '#lonad/result/async-result';
import {
  defect,
  err,
  isResult,
  ok,
} from '#lonad/result/result-core';
import {
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from '#test/support/arbitrary';

const cause = new Error('boom');

const PROMISE_IN_OPTIONAL = new TypeError('An Optional cannot hold a promise: await it first, or use a Result');

function identity<T>(value: T): T {
  return value;
}

const returnNothing = vi.fn<() => Optional<number>>();

const TRANSFORMS: readonly ((value: unknown) => unknown)[] = [
  wrap,
  describeValue,
  (value) => some(value),
  () => none,
  (value) => ok(value),
  (value) => err(value),
  () => undefined,
  () => null,
];
const OTHERS: readonly Optional<unknown>[] = [
  some('first'),
  some('second'),
  some(undefined),
  none,
];

function callMethod(receiver: object, name: string, parameters: readonly unknown[]): unknown {
  const method: unknown = Reflect.get(receiver, name);

  if (!isFunction(method)) {
    throw new TypeError(`${name} is not a function`);
  }

  return Reflect.apply(method, receiver, parameters);
}

function throwCause(): never {
  throw cause;
}

async function rejectCause(): Promise<never> {
  return Promise.reject(cause);
}

describe('some', () => {
  it('creates a frozen Some', () => {
    const optional = some(1);

    expect(optional).toBeInstanceOf(Some);
    expect(Object.isFrozen(optional)).toBe(true);
  });

  it('keeps undefined as the value', () => {
    expect(some(undefined).isSome()).toBe(true);
    expect(some(undefined).unwrap()).toBeUndefined();
  });

  it.each([
    0,
    '',
    false,
    Number.NaN,
  ])('keeps the falsy value %s', (value) => {
    expect(some(value).isSome()).toBe(true);
  });

  it('keeps null', () => {
    const optional = some(null);

    expect(optional.isSome()).toBe(true);
    expect(optional.unwrap()).toBeNull();
  });
});

describe('none', () => {
  it('is a frozen None', () => {
    expect(none).toBeInstanceOf(None);
    expect(Object.isFrozen(none)).toBe(true);
  });
});

describe('from', () => {
  it('returns a Some for a value', () => {
    expect(from(1)).toEqual(some(1));
  });

  it('returns a Some of null', () => {
    expect(from(null)).toEqual(some(null));
  });

  it('returns None for undefined', () => {
    expect(from(undefined)).toBe(none);
  });

  it.each([
    0,
    '',
    false,
    Number.NaN,
  ])('keeps the falsy value %s', (value) => {
    expect(from(value).isSome()).toBe(true);
  });

  it('returns an Optional as it is', () => {
    const optional = some(1);

    expect(from(optional)).toBe(optional);
    expect(from(none)).toBe(none);
    expect(from(some(null))).toEqual(some(null));
  });

  it('keeps a Result as a value', () => {
    expect(from(err('failed'))).toEqual(some(err('failed')));
  });
});

describe('isOptional', () => {
  it('accepts a Some and None', () => {
    expect(isOptional(some(1))).toBe(true);
    expect(isOptional(none)).toBe(true);
  });

  it('rejects a Result', () => {
    expect(isOptional(ok(1))).toBe(false);
  });

  it.each([
    null,
    undefined,
    1,
    {},
  ])('rejects the value %s', (value) => {
    expect(isOptional(value)).toBe(false);
  });
});

describe('isSome, isNone and isSomeAnd', () => {
  it('identifies a Some', () => {
    expect(some(1).isSome()).toBe(true);
    expect(some(1).isNone()).toBe(false);
  });

  it('identifies None', () => {
    expect(none.isSome()).toBe(false);
    expect(none.isNone()).toBe(true);
  });

  it('checks the predicate on a Some', () => {
    expect(some(2).isSomeAnd((value) => value > 1)).toBe(true);
    expect(some(1).isSomeAnd((value) => value > 1)).toBe(false);
  });

  it('skips the predicate on None', () => {
    const predicate = vi.fn<(value: number) => boolean>(() => true);

    expect(none.isSomeAnd(predicate)).toBe(false);
    expect(predicate).not.toHaveBeenCalled();
  });
});

describe('map', () => {
  it('transforms the value with a sync callback', () => {
    expect(some(2).map((value) => value * 2)).toEqual(some(4));
  });

  it('propagates a throwing callback synchronously', () => {
    expect(() => some(1).map(throwCause)).toThrow(cause);
  });

  it('keeps null', () => {
    expect(some(1).map(() => null)).toEqual(some(null));
  });

  it('keeps undefined and the result of a callback that returns nothing as the value', () => {
    expect(some(1).map(() => undefined)).toEqual(some(undefined));
    expect(some(1).map(() => {})).toEqual(some(undefined));
  });

  it.each([
    0,
    '',
    false,
    Number.NaN,
  ])('keeps the falsy value %s', (value) => {
    expect(some(1).map(() => value).isSome()).toBe(true);
  });

  it('skips the callback on None', () => {
    const transform = vi.fn<(value: number) => number>(identity);

    expect(none.map(transform)).toBe(none);
    expect(transform).not.toHaveBeenCalled();
  });
});

describe('map with a callback that returns an Optional', () => {
  it('keeps the Optional as the value', () => {
    expect(some(1).map(() => some(2))).toEqual(some(some(2)));
    expect(some(1).map(() => none)).toEqual(some(none));
  });

  it('keeps a Result as the value', () => {
    expect(some(1).map(() => ok(2)).unwrap()).toEqual(ok(2));
  });
});

describe('flatMap', () => {
  it('returns the Optional of a sync callback', () => {
    expect(some(1).flatMap((value) => some(value + 1))).toEqual(some(2));
    expect(some(1).flatMap(() => none)).toBe(none);
  });

  it('propagates a throwing callback synchronously', () => {
    expect(() => some(1).flatMap(throwCause)).toThrow(cause);
  });

  it('throws a TypeError for a non-Optional return', () => {
    expect(() => some(1).flatMap(returnNothing)).toThrow(TypeError);
  });

  it('skips the callback on None', () => {
    const transform = vi.fn<(value: number) => Optional<number>>(() => some(1));

    expect(none.flatMap(transform)).toBe(none);
    expect(transform).not.toHaveBeenCalled();
  });
});

describe('reject', () => {
  it('keeps a Some that does not satisfy a sync predicate', () => {
    expect(some(1).reject((value) => value > 1)).toEqual(some(1));
  });

  it('turns a Some into None for a satisfied sync predicate', () => {
    expect(some(2).reject((value) => value > 1)).toBe(none);
  });

  it('removes the type of a type guard', () => {
    const optional: Optional<number | null> = some(1);
    const narrowed = optional.reject((value): value is null => value === null);

    expect(narrowed).toEqual(some(1));
  });

  it('propagates a throwing predicate synchronously', () => {
    expect(() => some(1).reject(throwCause)).toThrow(cause);
  });

  it('skips the predicate on None', () => {
    const predicate = vi.fn<(value: number) => boolean>(() => true);

    expect(none.reject(predicate)).toBe(none);
    expect(predicate).not.toHaveBeenCalled();
  });
});

describe('filter', () => {
  it('keeps a Some that satisfies a sync predicate', () => {
    expect(some(2).filter((value) => value > 1)).toEqual(some(2));
  });

  it('turns a Some into None for a failing sync predicate', () => {
    expect(some(1).filter((value) => value > 1)).toBe(none);
  });

  it('narrows with a type guard', () => {
    const optional: Optional<number | string> = some(1);
    const narrowed = optional.filter((value): value is number => typeof value === 'number');

    expect(narrowed).toEqual(some(1));
  });

  it('propagates a throwing predicate synchronously', () => {
    expect(() => some(1).filter(throwCause)).toThrow(cause);
  });

  it('skips the predicate on None', () => {
    const predicate = vi.fn<(value: number) => boolean>(() => true);

    expect(none.filter(predicate)).toBe(none);
    expect(predicate).not.toHaveBeenCalled();
  });
});

describe('flatten', () => {
  it('continues with the Optional a Some holds', () => {
    expect(some(some(1)).flatten()).toEqual(some(1));
    expect(some(none).flatten()).toBe(none);
    expect(some(some(undefined)).flatten()).toEqual(some(undefined));
  });

  it('converts a Result', () => {
    expect(some(ok(1)).flatten()).toEqual(some(1));
    expect(some(err('failed')).flatten()).toBe(none);
    expect(() => some(defect(cause)).flatten()).toThrow(cause);
  });

  it('returns None as it is', () => {
    expect(none.flatten()).toBe(none);
  });

  it('throws a TypeError when the value is neither an Optional nor a Result', () => {
    expect(() => callMethod(some(1), 'flatten', [])).toThrow(TypeError);
  });
});

describe('tap', () => {
  it('runs the effect and returns the same value', () => {
    const effect = vi.fn<(value: number) => void>();

    expect(some(1).tap(effect)).toEqual(some(1));
    expect(effect).toHaveBeenCalledWith(1);
  });

  it('propagates a throwing effect synchronously', () => {
    expect(() => some(1).tap(throwCause)).toThrow(cause);
  });

  it('skips the effect on None', () => {
    const effect = vi.fn<(value: number) => void>();

    expect(none.tap(effect)).toBe(none);
    expect(effect).not.toHaveBeenCalled();
  });
});

describe('or', () => {
  it('returns a Some as it is', () => {
    const optional = some(1);

    expect(optional.or(some(2))).toBe(optional);
  });

  it('returns an Optional alternative for None', () => {
    expect(none.or(some(2))).toEqual(some(2));
    expect(none.or(none)).toBe(none);
  });

  it('throws a TypeError for a function, which belongs to orElse', () => {
    expect(() => callMethod(none, 'or', [() => some(2)])).toThrow(TypeError);
  });

  it('throws a TypeError for a non-Optional alternative', () => {
    expect(() => callMethod(none, 'or', [1])).toThrow(TypeError);
  });
});

describe('orElse', () => {
  it('returns a Some as it is and skips the callback', () => {
    const alternative = vi.fn<() => Optional<number>>(() => some(2));
    const optional = some(1);

    expect(optional.orElse(alternative)).toBe(optional);
    expect(alternative).not.toHaveBeenCalled();
  });

  it('calls the callback for None', () => {
    expect(none.orElse(() => some(2))).toEqual(some(2));
  });

  it('propagates a throwing callback synchronously', () => {
    expect(() => none.orElse(throwCause)).toThrow(cause);
  });

  it('throws a TypeError for a non-Optional return', () => {
    expect(() => none.orElse(returnNothing)).toThrow(TypeError);
  });
});

describe('and', () => {
  it('returns the other Optional for a Some', () => {
    expect(some(1).and(some('a'))).toEqual(some('a'));
    expect(some(1).and(none)).toBe(none);
  });

  it('returns None as it is', () => {
    expect(none.and(some('a'))).toBe(none);
  });

  it('throws a TypeError for a non-Optional other', () => {
    expect(() => callMethod(some(1), 'and', [1])).toThrow(TypeError);
  });
});

describe('prop', () => {
  it('reads a property of a Some', () => {
    expect(some({ name: 'Ada' }).prop('name')).toEqual(some('Ada'));
  });

  it('keeps a null property', () => {
    expect(some({ name: null }).prop('name')).toEqual(some(null));
  });

  it('gives None for an undefined property', () => {
    expect(some({ name: undefined }).prop('name')).toBe(none);
  });

  it.each([
    0,
    '',
    false,
    Number.NaN,
  ])('keeps the falsy property %s', (value) => {
    expect(some({ value }).prop('value').isSome()).toBe(true);
  });

  it('flattens an Optional property', () => {
    expect(some({ inner: none }).prop('inner')).toBe(none);
    expect(some({ inner: some(2) }).prop('inner')).toEqual(some(2));
  });

  it('returns None for None', () => {
    const optional: Optional<{ name: string }> = none;

    expect(optional.prop('name')).toBe(none);
  });
});

describe('unwrap', () => {
  it('returns the value of a Some', () => {
    expect(some(1).unwrap()).toBe(1);
  });

  it('throws an UnwrapError with the default message for None', () => {
    expect(() => none.unwrap()).toThrow(UnwrapError);
    expect(() => none.unwrap()).toThrow('Called unwrap on a None');
  });

  it('throws an UnwrapError with a custom message for None', () => {
    expect(() => none.unwrap('missing')).toThrow(new UnwrapError('missing'));
  });
});

describe('unwrapOr, unwrapOrElse, toNullable and toUndefined', () => {
  it('returns the value of a Some', () => {
    const computeFallback = vi.fn<() => number>(() => 0);

    expect(some(1).unwrapOr(0)).toBe(1);
    expect(some(1).unwrapOrElse(computeFallback)).toBe(1);
    expect(computeFallback).not.toHaveBeenCalled();
  });

  it('returns the fallback for None', () => {
    expect(none.unwrapOr(0)).toBe(0);
    expect(none.unwrapOrElse(() => 0)).toBe(0);
  });

  it('converts to null and undefined', () => {
    expect(some(1).toNullable()).toBe(1);
    expect(none.toNullable()).toBeNull();
    expect(some(1).toUndefined()).toBe(1);
    expect(none.toUndefined()).toBeUndefined();
  });

  it('keeps null as the value of a Some', () => {
    expect(some(null).toNullable()).toBeNull();
    expect(some(null).toUndefined()).toBeNull();
  });

  it('gives undefined for a Some of undefined', () => {
    expect(some(undefined).toNullable()).toBeUndefined();
    expect(some(undefined).unwrapOr(1)).toBeUndefined();
  });
});

describe('match', () => {
  it('calls the some handler with the value', () => {
    const result = some(1).match({
      some: (value) => value + 1,
      none: () => 0,
    });

    expect(result).toBe(2);
  });

  it('calls the none handler for None', () => {
    const result = none.match({
      some: () => 'some',
      none: () => 'none',
    });

    expect(result).toBe('none');
  });
});

describe('okOr and okOrElse', () => {
  it('converts a Some to an Ok', () => {
    expect(some(1).okOr('missing')).toEqual(ok(1));
    expect(some(1).okOrElse(() => 'missing')).toEqual(ok(1));
  });

  it('converts None to an Err', () => {
    expect(none.okOr('missing')).toEqual(err('missing'));
    expect(none.okOrElse(() => 'missing')).toEqual(err('missing'));
  });

  it('skips the callback for a Some', () => {
    const computeError = vi.fn<() => string>(() => 'missing');

    some(1).okOrElse(computeError);

    expect(computeError).not.toHaveBeenCalled();
  });

  it('lifts an async error to an AsyncResult', async () => {
    expect(await none.okOrElse(() => Promise.resolve('missing'))).toEqual(err('missing'));
  });

  it('gives a Defect for a throwing callback', () => {
    const result = none.okOrElse(throwCause);

    expect(result.isDefect()).toBe(true);
    expect(result.match({
      ok: () => undefined,
      err: () => undefined,
      defect: (reason) => reason,
    })).toBe(cause);
  });

  it('returns a pending Ok for an async callback on a Some', async () => {
    const result = some(1).okOrElse(async () => Promise.resolve('missing'));

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok(1));
  });

  it('gives a Defect for a rejecting callback', async () => {
    const result = await none.okOrElse(rejectCause);

    expect(result.isDefect()).toBe(true);
  });
});

describe('zip', () => {
  it('pairs the values of two Somes', () => {
    expect(some(1).zip(some('a'))).toEqual(some([
      1,
      'a',
    ]));
  });

  it('keeps null values', () => {
    expect(some(null).zip(some(null))).toEqual(some([
      null,
      null,
    ]));
  });

  it('pairs a Some of undefined like any other value', () => {
    expect(some(undefined).zip(some(1))).toEqual(some([
      undefined,
      1,
    ]));
    expect(some(1).zip(some(undefined))).toEqual(some([
      1,
      undefined,
    ]));
  });

  it('returns None when the other is None', () => {
    expect(some(1).zip(none)).toBe(none);
  });

  it('returns None for None without inspecting the other', () => {
    expect(none.zip(some(1))).toBe(none);
    expect(none.zip(none)).toBe(none);
    expect(callMethod(none, 'zip', [1])).toBe(none);
  });

  it('throws a TypeError when the other is not an Optional', () => {
    expect(() => callMethod(some(1), 'zip', [1])).toThrow(TypeError);
  });
});

describe('xor', () => {
  it('returns the Some when only this is a Some', () => {
    const optional = some(1);

    expect(optional.xor(none)).toBe(optional);
  });

  it('returns the other when only the other is a Some', () => {
    const other = some(2);

    expect(none.xor(other)).toBe(other);
  });

  it('returns None when both are Somes', () => {
    expect(some(1).xor(some(2))).toBe(none);
  });

  it('returns None when both are None', () => {
    expect(none.xor(none)).toBe(none);
  });

  it('treats Some(null) as a Some', () => {
    expect(some(null).xor(none).isSome()).toBe(true);
    expect(none.xor(some(null)).isSome()).toBe(true);
  });

  it('treats a Some of undefined as a Some', () => {
    expect(some(undefined).xor(none)).toEqual(some(undefined));
    expect(none.xor(some(undefined))).toEqual(some(undefined));
  });

  it('throws a TypeError for a non-Optional other, also on None', () => {
    expect(() => callMethod(some(1), 'xor', [1])).toThrow(TypeError);
    expect(() => callMethod(none, 'xor', [1])).toThrow(TypeError);
  });
});

describe('toJSON', () => {
  it('describes a Some', () => {
    expect(some(1).toJSON()).toEqual({
      kind: 'some',
      value: 1,
    });
  });

  it('describes None', () => {
    expect(none.toJSON()).toEqual({
      kind: 'none',
    });
  });

  it('keeps a null value of a Some', () => {
    expect(some(null).toJSON()).toEqual({
      kind: 'some',
      value: null,
    });
  });

  it('describes a Some of undefined as a Some', () => {
    expect(some(undefined).toJSON()).toStrictEqual({
      kind: 'some',
      value: undefined,
    });
  });

  it('is used by JSON.stringify', () => {
    expect(JSON.stringify(some({ count: 1 }))).toBe('{"kind":"some","value":{"count":1}}');
    expect(JSON.stringify(none)).toBe('{"kind":"none"}');
    expect(JSON.stringify(some(null))).toBe('{"kind":"some","value":null}');
    expect(JSON.stringify(some(undefined))).toBe('{"kind":"some"}');
  });
});

describe('iterator', () => {
  it('yields the value of a Some once', () => {
    expect([...some(1)]).toEqual([1]);
  });

  it('yields a null value of a Some', () => {
    expect([...some(null)]).toEqual([null]);
  });

  it('yields undefined for a Some of undefined', () => {
    expect([...some(undefined)]).toEqual([undefined]);
  });

  it('yields nothing for None', () => {
    expect([...none]).toEqual([]);
  });

  it('is usable with for...of', () => {
    const seen: number[] = [];

    for (const value of some(3)) {
      seen.push(value);
    }

    expect(seen).toEqual([3]);
  });
});

describe('accepting a Result', () => {
  it('flatMap turns an Ok into a Some and an Err into None', () => {
    expect(some(1).flatMap((value) => ok(value + 1))).toEqual(some(2));
    expect(some(1).flatMap(() => err('failed'))).toBe(none);
  });

  it('flatMap throws the cause of a Defect', () => {
    expect(() => some(1).flatMap(() => defect(cause))).toThrow(cause);
  });

  it('flatMap keeps an Ok of null as a Some', () => {
    expect(some(1).flatMap(() => ok(null))).toEqual(some(null));
  });

  it('flatMap turns an Ok of undefined into a Some of undefined', () => {
    expect(some(1).flatMap(() => ok(undefined))).toEqual(some(undefined));
  });

  it('or and orElse take an Ok as the alternative, and turn an Err into None', () => {
    expect(none.or(ok(3))).toEqual(some(3));
    expect(none.orElse(() => ok(3))).toEqual(some(3));
    expect(none.or(err('failed'))).toBe(none);
  });

  it('zip pairs with the value of an Ok, and gives None for an Err', () => {
    expect(some(1).zip(ok('a'))).toEqual(some([
      1,
      'a',
    ]));
    expect(some(1).zip(err('failed'))).toBe(none);
  });

  it('xor counts an Ok as a Some and an Err as None', () => {
    expect(none.xor(ok(2))).toEqual(some(2));
    expect(some(1).xor(err('failed'))).toEqual(some(1));
    expect(some(1).xor(ok(2))).toBe(none);
  });
});

describe('a promise', () => {
  it.each([
    [
      'map',
      [() => Promise.resolve(1)],
    ],
    [
      'flatMap',
      [() => Promise.resolve(some(1))],
    ],
    [
      'filter',
      [() => Promise.resolve(true)],
    ],
    [
      'reject',
      [() => Promise.resolve(true)],
    ],
    [
      'tap',
      [() => Promise.resolve()],
    ],
    [
      'and',
      [Promise.resolve(some(1))],
    ],
    [
      'zip',
      [Promise.resolve(some(1))],
    ],
    [
      'xor',
      [Promise.resolve(some(1))],
    ],
    [
      'or',
      [Promise.resolve(some(1))],
    ],
  ])('%s throws a TypeError on a Some', (name, parameters) => {
    expect(() => callMethod(some(1), name, parameters)).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('orElse throws a TypeError for a promise returned on None', () => {
    expect(() => callMethod(none, 'orElse', [() => Promise.resolve(some(1))])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it.each([
    'map',
    'flatMap',
    'filter',
    'reject',
    'tap',
    'orElse',
  ])('%s throws a TypeError for an async callback, on a Some and on None', (name) => {
    const callback = vi.fn<() => Promise<unknown>>();

    expect(() => callMethod(some(1), name, [async () => callback()])).toThrow(PROMISE_IN_OPTIONAL);
    expect(() => callMethod(none, name, [async () => callback()])).toThrow(PROMISE_IN_OPTIONAL);
    expect(callback).not.toHaveBeenCalled();
  });

  it.each([
    'or',
    'and',
    'zip',
    'xor',
  ])('%s throws a TypeError for a promise, on a Some and on None', (name) => {
    expect(() => callMethod(some(1), name, [Promise.resolve(none)])).toThrow(PROMISE_IN_OPTIONAL);
    expect(() => callMethod(none, name, [Promise.resolve(none)])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('throws a TypeError for an AsyncResult', () => {
    expect(() => callMethod(some(1), 'flatMap', [() => ok(1).toAsync()])).toThrow(PROMISE_IN_OPTIONAL);
    expect(() => callMethod(none, 'or', [ok(1).toAsync()])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('prop throws a TypeError for a property that holds a promise', () => {
    expect(() => callMethod(some({ pending: Promise.resolve(1) }), 'prop', ['pending'])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('from throws a TypeError', () => {
    expect(() => from(Promise.resolve(1))).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('marks the rejection of the promise as handled', async () => {
    const rejection = Promise.reject(cause);
    const onUnhandled = vi.fn<() => void>();

    process.on('unhandledRejection', onUnhandled);

    expect(() => callMethod(some(1), 'map', [() => rejection])).toThrow(PROMISE_IN_OPTIONAL);

    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    process.off('unhandledRejection', onUnhandled);

    expect(onUnhandled).not.toHaveBeenCalled();
  });

  it('is kept by some, which wraps any value', () => {
    const pending = Promise.resolve(1);

    expect(some(pending).unwrap()).toBe(pending);
  });

  it('is skipped by a plain function that returns a promise on None, which cannot be detected', () => {
    expect(none.map(() => Promise.resolve(1))).toBe(none);
  });

  it('does not make a Some or None awaitable', () => {
    expect(Reflect.get(some(1), 'then')).toBeUndefined();
    expect(Reflect.get(none, 'then')).toBeUndefined();
  });
});

function wrap(value: unknown): unknown[] {
  return [value];
}

function describeValue(value: unknown): object {
  return {
    described: value,
  };
}

function lift(value: unknown): Optional<unknown[]> {
  return value === null || value === undefined
    ? none
    : some(wrap(value));
}

function liftDescribed(value: unknown[]): Optional<object> {
  return value.length === 0
    ? none
    : some(describeValue(value[0]));
}

function describeKind(value: unknown): string {
  if (isOptional(value) || isResult(value)) {
    return value.kind;
  }

  return typeof value;
}

function buildReceivers(value: unknown): Optional<unknown>[] {
  return [
    some(value),
    none,
  ];
}

describe('laws', () => {
  const values = getSamples(buildValueArbitrary(), {
    count: DEFAULT_SAMPLE_COUNT,
    seed: DEFAULT_SEED,
  });

  it('preserves identity for map', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        expect(receiver.map(identity)).toEqual(receiver);
      }
    }
  });

  it('composes for map', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        const chained = receiver.map(wrap).map(describeValue);
        const composed = receiver.map((inner) => describeValue(wrap(inner)));

        expect(chained).toEqual(composed);
      }
    }
  });

  it('has some as left identity for flatMap', () => {
    for (const value of values) {
      expect(some(value).flatMap(lift)).toEqual(lift(value));
    }
  });

  it('has some as right identity for flatMap', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        expect(receiver.flatMap(some)).toEqual(receiver);
      }
    }
  });

  it('is associative for flatMap', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        const chained = receiver.flatMap(lift).flatMap(liftDescribed);
        const nested = receiver.flatMap((inner) => lift(inner).flatMap(liftDescribed));

        expect(chained).toEqual(nested);
      }
    }
  });

  it('preserves identity for map on an Optional that holds an Optional or a Result', () => {
    for (const value of values) {
      for (const receiver of [
        some(some(value)),
        some(none),
        some(ok(value)),
        some(err(value)),
      ]) {
        expect(receiver.map(identity)).toEqual(receiver);
      }
    }
  });

  it('composes for map with any callback', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        for (const transform of TRANSFORMS) {
          expect(receiver.map(transform).map(describeKind)).toEqual(receiver.map((inner) => describeKind(transform(inner))));
        }
      }
    }
  });

  it('agrees map with flatMap and some for any callback', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        for (const transform of TRANSFORMS) {
          expect(receiver.map(transform)).toEqual(receiver.flatMap((inner) => some(transform(inner))));
        }
      }
    }
  });

  it('has None as left and right zero for flatMap', () => {
    for (const value of values) {
      expect(none.flatMap(lift)).toBe(none);
      expect(some(value).flatMap(() => none)).toBe(none);
    }
  });

  it('keeps the Optional for tap with any effect', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        for (const transform of TRANSFORMS) {
          expect(receiver.tap(transform)).toEqual(receiver);
        }
      }
    }
  });

  it('agrees flatTap with flatMap that keeps the value', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        expect(receiver.flatTap(lift)).toEqual(receiver.flatMap((inner) => lift(inner).map(() => inner)));
      }
    }
  });

  it('satisfies the filter laws', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        const fused = receiver.filter((inner) => inner !== null && typeof inner !== 'string');

        expect(receiver.filter(() => true)).toEqual(receiver);
        expect(receiver.filter(() => false)).toBe(none);
        expect(receiver.filter((inner) => inner !== null).filter((inner) => typeof inner !== 'string')).toEqual(fused);
      }
    }
  });

  it('has None as identity for or, and or is associative', () => {
    for (const first of OTHERS) {
      expect(none.or(first)).toEqual(first);
      expect(first.or(none)).toEqual(first);

      for (const second of OTHERS) {
        for (const third of OTHERS) {
          expect(first.or(second).or(third)).toEqual(first.or(second.or(third)));
        }
      }
    }
  });

  it('agrees map and flatten with flatMap', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        expect(receiver.map(lift).flatten()).toEqual(receiver.flatMap(lift));
      }
    }
  });

  it('agrees zip with flatMap and map', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        for (const other of OTHERS) {
          expect(receiver.zip(other)).toEqual(receiver.flatMap((inner) => other.map((otherValue) => [
            inner,
            otherValue,
          ])));
        }
      }
    }
  });

  it('commutes okOr with map', () => {
    for (const value of values) {
      for (const receiver of buildReceivers(value)) {
        for (const transform of TRANSFORMS) {
          expect(receiver.map(transform).okOr('missing')).toEqual(receiver.okOr('missing').map(transform));
        }
      }
    }
  });
});
