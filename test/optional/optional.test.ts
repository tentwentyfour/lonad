import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';
import {
  all,
  first,
  fromJSON,
  fromResult,
  isOptional,
  values,
  when,
} from '#lonad/optional/optional';
import * as Optional from '#lonad/optional/optional';
import {
  from,
  none,
  some,
  Some,
} from '#lonad/optional/optional-core';
import {
  defect,
  err,
  ok,
} from '#lonad/result/result-core';

const PROMISE_IN_OPTIONAL = new TypeError('An Optional cannot hold a promise: await it first, or use a Result');

function callStatic(name: string, parameter: unknown): unknown {
  const method: unknown = Reflect.get(Optional, name);

  if (!isFunction(method)) {
    throw new TypeError(`${name} is not a function`);
  }

  return Reflect.apply(method, Optional, [parameter]);
}

describe('Optional', () => {
  it('exposes every static', () => {
    expect(Optional.some).toBe(some);
    expect(Optional.none).toBe(none);
    expect(Optional.from).toBe(from);
    expect(Optional.fromResult).toBe(fromResult);
    expect(Optional.when).toBe(when);
    expect(Optional.all).toBe(all);
    expect(Optional.first).toBe(first);
    expect(Optional.values).toBe(values);
    expect(Optional.fromJSON).toBe(fromJSON);
    expect(Optional.isOptional).toBe(isOptional);
  });

  it('has no other members', () => {
    expect(Object.keys(Optional).toSorted()).toEqual([
      'all',
      'first',
      'from',
      'fromJSON',
      'fromResult',
      'isOptional',
      'none',
      'some',
      'values',
      'when',
    ]);
  });
});

describe('fromResult', () => {
  it('returns a Some of the value of an Ok', () => {
    expect(fromResult(ok(1))).toEqual(some(1));
  });

  it('keeps a null value of an Ok', () => {
    expect(fromResult(ok(null))).toEqual(some(null));
  });

  it('returns a Some of undefined for an Ok of undefined', () => {
    expect(fromResult(ok(undefined))).toEqual(some(undefined));
  });

  it('returns None for an Err', () => {
    expect(fromResult(err('failure'))).toBe(none);
  });

  it('throws the cause of a Defect', () => {
    const cause = new Error('boom');
    const failed = ok(1).map(() => {
      throw cause;
    });

    expect(failed.isDefect()).toBe(true);
    expect(() => fromResult(failed)).toThrow(cause);
  });
});

describe('when', () => {
  const cause = new Error('boom');

  it('returns a Some of the value when the condition holds', () => {
    expect(when(true, 'a')).toEqual(some('a'));
  });

  it('returns None when the condition does not hold', () => {
    expect(when(false, 'a')).toBe(none);
  });

  it('returns None for a missing value, like from', () => {
    expect(when(true, undefined)).toBe(none);
    expect(when(true, none)).toBe(none);
    expect(when(true, some('a'))).toEqual(some('a'));
  });

  it('keeps null, like from', () => {
    expect(when(true, null)).toEqual(some(null));
    expect(when(true, () => null)).toEqual(some(null));
  });

  it('returns None when the function returns a missing value', () => {
    expect(when(true, () => undefined)).toBe(none);
    expect(when(true, () => none)).toBe(none);
  });

  it('throws a TypeError for a promise, whether the condition holds or not', () => {
    expect(() => when(true, Promise.resolve('a'))).toThrow(PROMISE_IN_OPTIONAL);
    expect(() => when(false, Promise.resolve('a'))).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('throws a TypeError for an async function, whether the condition holds or not', () => {
    const compute = vi.fn<() => Promise<number>>();

    expect(() => when(true, async () => compute())).toThrow(PROMISE_IN_OPTIONAL);
    expect(() => when(false, async () => compute())).toThrow(PROMISE_IN_OPTIONAL);
    expect(compute).not.toHaveBeenCalled();
  });

  it('throws a TypeError for a function that returns a promise', () => {
    expect(() => when(true, () => Promise.resolve(1))).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('calls a function when the condition holds', () => {
    const compute = vi.fn<() => number>(() => 1);

    expect(when(true, compute)).toEqual(some(1));
    expect(compute).toHaveBeenCalledOnce();
  });

  it('does not call a function when the condition does not hold', () => {
    const compute = vi.fn<() => number>(() => 1);

    expect(when(false, compute)).toBe(none);
    expect(compute).not.toHaveBeenCalled();
  });

  it('returns None for a plain function that returns a promise when the condition does not hold, which cannot be detected', () => {
    expect(when(false, () => Promise.resolve(1))).toBe(none);
  });

  it('throws what a function throws', () => {
    expect(() => when(true, () => {
      throw cause;
    })).toThrow(cause);
  });
});

describe('all', () => {
  it('returns a Some of the values of a tuple', () => {
    expect(all([
      some(1),
      some('a'),
    ])).toEqual(some([
      1,
      'a',
    ]));
  });

  it('returns a Some of the values of a record with the same keys', () => {
    const combined = all({
      first: some(1),
      second: some('a'),
    });

    expect(combined).toEqual(some({
      first: 1,
      second: 'a',
    }));
    expect(Object.keys(combined.unwrap())).toEqual([
      'first',
      'second',
    ]);
  });

  it('returns None when a member is None', () => {
    expect(all([
      some(1),
      none,
    ])).toBe(none);
    expect(all({
      first: none,
      second: some(1),
    })).toBe(none);
  });

  it('returns a Some of an empty array for an empty tuple', () => {
    expect(all([])).toEqual(some([]));
  });

  it('returns a Some of an empty object for an empty record', () => {
    expect(all({})).toEqual(some({}));
  });

  it('keeps null values', () => {
    expect(all([some(null)])).toEqual(some([null]));
  });

  it('keeps the value of a Some of undefined', () => {
    expect(all([some(undefined)])).toEqual(some([undefined]));
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('all', [
      some(1),
      1,
    ])).toThrow(TypeError);
  });

  it('throws a TypeError for a promise member', () => {
    expect(() => callStatic('all', [
      some(1),
      Promise.resolve(some(2)),
    ])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('does not check the members after the first None', () => {
    expect(callStatic('all', [
      none,
      Promise.resolve(some(2)),
    ])).toBe(none);
  });

  it('checks the symbol keys of a record', () => {
    const key = Symbol('key');

    expect(all({
      first: some(1),
      [key]: none,
    })).toBe(none);
  });
});

describe('first', () => {
  it('returns the first Some in member order', () => {
    const second = some(2);

    expect(first([
      none,
      second,
      some(3),
    ])).toBe(second);
  });

  it('returns None when there is no Some', () => {
    expect(first([
      none,
      none,
    ])).toBe(none);
  });

  it('returns None for an empty array', () => {
    expect(first([])).toBe(none);
  });

  it('returns a Some of null', () => {
    expect(first([
      none,
      some(null),
    ])).toEqual(some(null));
  });

  it('returns a Some of undefined like any other Some', () => {
    expect(first([
      some(undefined),
      some(1),
    ])).toEqual(some(undefined));
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('first', [
      none,
      1,
    ])).toThrow(TypeError);
  });

  it('throws a TypeError for a promise member', () => {
    expect(() => callStatic('first', [
      none,
      Promise.resolve(some(2)),
    ])).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('does not check the members after the first Some', () => {
    expect(callStatic('first', [
      some(1),
      Promise.resolve(some(2)),
    ])).toEqual(some(1));
  });
});

describe('values', () => {
  it('returns the values of the Somes in order', () => {
    expect(values([
      some(1),
      none,
      some(3),
    ])).toEqual([
      1,
      3,
    ]);
  });

  it('includes null values', () => {
    expect(values([
      some(null),
      none,
    ])).toEqual([null]);
  });

  it('keeps the value of a Some of undefined', () => {
    expect(values([
      some(undefined),
      some(1),
    ])).toEqual([
      undefined,
      1,
    ]);
  });

  it('returns an empty array for an empty array', () => {
    expect(values([])).toEqual([]);
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('values', [1])).toThrow(TypeError);
  });

  it('throws a TypeError for a promise member', () => {
    expect(() => callStatic('values', [
      some(1),
      Promise.resolve(some(2)),
    ])).toThrow(PROMISE_IN_OPTIONAL);
  });
});

describe('fromJSON', () => {
  it('returns a Some of the value', () => {
    expect(fromJSON({
      kind: 'some',
      value: 1,
    })).toEqual(some(1));
  });

  it('returns None', () => {
    expect(fromJSON({
      kind: 'none',
    })).toBe(none);
  });

  it('reads a missing value as a Some of undefined', () => {
    expect(callStatic('fromJSON', {
      kind: 'some',
    })).toEqual(some(undefined));
  });

  it('reads a null value as a Some of null', () => {
    const optional = callStatic('fromJSON', JSON.parse(JSON.stringify(some(null))));

    expect(optional).toBeInstanceOf(Some);
    expect(optional).toEqual(some(null));
  });

  it('round-trips through JSON', () => {
    for (const optional of [
      some({ count: 1 }),
      some('text'),
      some(null),
      none,
    ]) {
      expect(callStatic('fromJSON', JSON.parse(JSON.stringify(optional)))).toEqual(optional);
    }
  });

  it.each([
    null,
    undefined,
    1,
    'some',
    {},
    {
      kind: 'other',
    },
    {
      kind: 1,
    },
  ])('throws a TypeError for %j', (json) => {
    expect(() => callStatic('fromJSON', json)).toThrow(TypeError);
  });

  it('throws a TypeError for a kind that is inherited', () => {
    expect(() => callStatic('fromJSON', Object.create({ kind: 'none' }))).toThrow(TypeError);
  });

  it('reads a Some whose value JSON drops as a Some of undefined', () => {
    expect(fromJSON(JSON.parse(JSON.stringify(some(() => 1))))).toEqual(some(undefined));
  });

  it('round-trips a Some of undefined', () => {
    expect(fromJSON(JSON.parse(JSON.stringify(some(undefined))))).toEqual(some(undefined));
  });
});

describe('Results as members', () => {
  const cause = new Error('boom');

  it('all counts an Ok as a Some and an Err as None, and throws the cause of a Defect', () => {
    expect(all([
      some(1),
      ok('a'),
    ])).toEqual(some([
      1,
      'a',
    ]));
    expect(all([
      some(1),
      err('failed'),
    ])).toBe(none);
    expect(() => all({
      first: some(1),
      second: defect(cause),
    })).toThrow(cause);
  });

  it('first takes the first Ok or Some', () => {
    expect(first([
      err('failed'),
      ok(2),
      some(3),
    ])).toEqual(some(2));
  });

  it('values keeps the values of the Oks and Somes', () => {
    expect(values([
      ok(1),
      err('failed'),
      some(3),
    ])).toEqual([
      1,
      3,
    ]);
  });

  it('values throws the cause of a Defect', () => {
    expect(() => values([
      ok(1),
      defect(cause),
    ])).toThrow(cause);
  });

  it('fromResult still converts an Ok and an Err, and throws the cause of a Defect', () => {
    expect(fromResult(ok(1))).toEqual(some(1));
    expect(fromResult(err('failed'))).toBe(none);
    expect(() => fromResult(defect(cause))).toThrow(cause);
  });

  it('fromResult throws a TypeError for an AsyncResult', () => {
    expect(() => callStatic('fromResult', ok(1).toAsync())).toThrow(PROMISE_IN_OPTIONAL);
  });

  it('all throws a TypeError for an AsyncResult member', () => {
    expect(() => callStatic('all', [ok(1).toAsync()])).toThrow(PROMISE_IN_OPTIONAL);
  });
});

describe('isOptional', () => {
  it('accepts Some and None', () => {
    expect(Optional.isOptional(some(1))).toBe(true);
    expect(Optional.isOptional(none)).toBe(true);
  });

  it('rejects Results, promises and plain values', () => {
    const rejected: readonly unknown[] = [
      ok(1),
      err('failed'),
      defect(new Error('boom')),
      Promise.resolve(some(1)),
      {
        kind: 'some',
        value: 1,
      },
      null,
      undefined,
      1,
    ];

    for (const value of rejected) {
      expect(Optional.isOptional(value)).toBe(false);
    }
  });
});

describe('laws for fromResult', () => {
  const samples = [
    1,
    'text',
    null,
    undefined,
    [undefined],
  ];
  const transforms: readonly ((value: unknown) => unknown)[] = [
    (value) => [value],
    (value) => some(value),
    () => none,
    (value) => ok(value),
    () => undefined,
  ];

  it('commutes fromResult with map', () => {
    for (const sample of samples) {
      for (const result of [
        ok(sample),
        err(sample),
      ]) {
        for (const transform of transforms) {
          expect(fromResult(result.map(transform))).toEqual(fromResult(result).map(transform));
        }
      }
    }
  });

  it('round-trips an Optional through okOr and fromResult', () => {
    for (const sample of samples) {
      for (const optional of [
        some(sample),
        none,
      ]) {
        expect(fromResult(optional.okOr('missing'))).toEqual(optional);
      }
    }
  });

  it('round-trips an Ok through fromResult and okOr', () => {
    for (const sample of samples) {
      expect(fromResult(ok(sample)).okOr('missing')).toEqual(ok(sample));
    }
  });
});
