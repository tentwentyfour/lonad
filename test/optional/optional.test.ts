import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';
import { PendingOptional } from '#lonad/optional/async-optional';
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

function pendingForever(): Promise<Some<number>> {
  return new Promise(() => undefined);
}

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

  it('returns None for an Ok of undefined', () => {
    expect(fromResult(ok(undefined))).toBe(none);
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

describe('fromResult with an AsyncResult', () => {
  const cause = new Error('boom');

  it('returns a PendingOptional', async () => {
    const optional = fromResult(ok(1).map((value) => Promise.resolve(value)));

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some(1));
  });

  it('resolves to a Some of the value of an Ok', async () => {
    expect(await fromResult(ok(1).map((value) => Promise.resolve(value)))).toEqual(some(1));
  });

  it('keeps a null value of an Ok', async () => {
    const optional = await fromResult(ok(null).map((value) => Promise.resolve(value)));

    expect(optional.isSome()).toBe(true);
    expect(optional.unwrap()).toBeNull();
  });

  it('resolves to None for an Ok of undefined', async () => {
    expect(await fromResult(ok(undefined).map((value) => Promise.resolve(value)))).toEqual(none);
  });

  it('resolves to None for an Err', async () => {
    expect(await fromResult(ok(1).flatMap(() => Promise.resolve(err('failure'))))).toEqual(none);
  });

  it('rejects with the cause of a Defect', async () => {
    await expect(fromResult(ok(1).flatMap(() => Promise.resolve(defect(cause))))).rejects.toBe(cause);
  });

  it('rejects with the cause of a chain that became a Defect', async () => {
    const result = ok(1).map(() => Promise.reject(cause));

    await expect(fromResult(result)).rejects.toBe(cause);
  });

  it('keeps chaining on the PendingOptional', async () => {
    const optional = fromResult(ok(2).map((value) => Promise.resolve(value))).map((value) => value * 2);

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some(4));
  });

  it('stays settled for a settled Result', () => {
    expect(fromResult(ok(1))).not.toBeInstanceOf(PendingOptional);
    expect(fromResult(err('failure'))).not.toBeInstanceOf(PendingOptional);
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

  it('keeps null, like from', async () => {
    expect(when(true, null)).toEqual(some(null));
    expect(when(true, () => null)).toEqual(some(null));
    expect(await when(true, async () => Promise.resolve(null))).toEqual(some(null));
  });

  it('returns None when the function returns a missing value', async () => {
    expect(when(true, () => undefined)).toBe(none);
    expect(when(true, () => none)).toBe(none);
    expect(await when(true, async () => Promise.resolve(undefined))).toEqual(none);
  });

  it('waits for a promise value, like from', async () => {
    const optional = when(true, Promise.resolve('a'));

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some('a'));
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

  it('returns a PendingOptional for an async function when the condition holds', async () => {
    const optional = when(true, async () => Promise.resolve(1));

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some(1));
  });

  it('returns a PendingOptional for a function that returns a promise', async () => {
    const optional = when(true, () => Promise.resolve(1));

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some(1));
  });

  it('returns a pending None for an async function when the condition does not hold', async () => {
    const compute = vi.fn<() => Promise<number>>();
    const optional = when(false, async () => compute());

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(none);
    expect(compute).not.toHaveBeenCalled();
  });

  it('returns a settled None for a plain function that returns a promise when the condition does not hold', () => {
    expect(when(false, () => Promise.resolve(1))).toBe(none);
  });

  it('rejects when an async function rejects', async () => {
    await expect(when(true, async () => Promise.reject(cause))).rejects.toBe(cause);
  });

  it('throws what a function throws', () => {
    expect(() => when(true, () => {
      throw cause;
    })).toThrow(cause);
  });
});

describe('all', () => {
  const cause = new Error('boom');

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

  it('returns None for a Some of undefined', () => {
    expect(all([some(undefined)])).toBe(none);
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('all', [
      some(1),
      1,
    ])).toThrow(TypeError);
  });

  it('returns a PendingOptional when a member is pending', async () => {
    const combined = all([
      some(1),
      some('a').toAsync(),
    ]);

    expect(combined).toBeInstanceOf(PendingOptional);
    expect(await combined).toEqual(some([
      1,
      'a',
    ]));
  });

  it('accepts promises of an Optional and keeps the record keys', async () => {
    expect(await all({
      first: Promise.resolve(some(1)),
      second: some(2),
    })).toEqual(some({
      first: 1,
      second: 2,
    }));
  });

  it('resolves to None when a pending member is None', async () => {
    expect(await all([
      some(1),
      none.toAsync(),
    ])).toEqual(none);
  });

  it('rejects with a TypeError for a pending non-Optional member', async () => {
    await expect(callStatic('all', [
      some(1),
      Promise.resolve(1),
    ])).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects when a member rejects', async () => {
    await expect(all([
      some(1),
      Promise.reject(cause),
    ])).rejects.toBe(cause);
  });

  it('checks the symbol keys of a record', () => {
    const key = Symbol('key');

    expect(all({
      first: some(1),
      [key]: none,
    })).toBe(none);
  });

  it('does not wait for the members after the first None', async () => {
    expect(await all([
      none.toAsync(),
      pendingForever(),
    ])).toEqual(none);
  });
});

describe('first', () => {
  const cause = new Error('boom');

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

  it('skips a Some of undefined', () => {
    expect(first([
      some(undefined),
      some(1),
    ])).toEqual(some(1));
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('first', [
      none,
      1,
    ])).toThrow(TypeError);
  });

  it('returns a PendingOptional when a member is pending', async () => {
    const found = first([
      none.toAsync(),
      Promise.resolve(some(2)),
      some(3),
    ]);

    expect(found).toBeInstanceOf(PendingOptional);
    expect(await found).toEqual(some(2));
  });

  it('resolves to None when no pending member is a Some', async () => {
    expect(await first([
      none,
      none.toAsync(),
    ])).toEqual(none);
  });

  it('rejects with a TypeError for a pending non-Optional member', async () => {
    await expect(callStatic('first', [Promise.resolve(1)])).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects when a member rejects', async () => {
    await expect(first([Promise.reject(cause)])).rejects.toBe(cause);
  });

  it('does not wait for the members after the first Some', async () => {
    expect(await first([
      some(1).toAsync(),
      pendingForever(),
    ])).toEqual(some(1));
  });

  it('ignores a member that rejects after the first Some', async () => {
    expect(await first([
      some(1),
      Promise.reject(cause),
    ])).toEqual(some(1));
  });
});

describe('values', () => {
  const cause = new Error('boom');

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

  it('skips a Some of undefined', () => {
    expect(values([
      some(undefined),
      some(1),
    ])).toEqual([1]);
  });

  it('returns an empty array for an empty array', () => {
    expect(values([])).toEqual([]);
  });

  it('throws a TypeError for a non-Optional member', () => {
    expect(() => callStatic('values', [1])).toThrow(TypeError);
  });

  it('returns a promise when a member is pending', async () => {
    const collected = values([
      some(1),
      Promise.resolve(some(2)),
      none.toAsync(),
      some(4).toAsync(),
    ]);

    expect(collected).toBeInstanceOf(Promise);
    expect(await collected).toEqual([
      1,
      2,
      4,
    ]);
  });

  it('rejects with a TypeError for a pending non-Optional member', async () => {
    await expect(callStatic('values', [Promise.resolve(1)])).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects when a member rejects', async () => {
    await expect(values([Promise.reject(cause)])).rejects.toBe(cause);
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

  it('reads a missing value as None', () => {
    expect(callStatic('fromJSON', {
      kind: 'some',
    })).toBe(none);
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

  it('reads a Some whose value JSON drops as None', () => {
    expect(fromJSON(JSON.parse(JSON.stringify(some(() => 1))))).toBe(none);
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

  it('all waits for an AsyncResult member', async () => {
    expect(await all([
      some(1),
      ok(2).toAsync(),
    ])).toEqual(some([
      1,
      2,
    ]));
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
});

describe('isOptional', () => {
  it('accepts Some and None', () => {
    expect(Optional.isOptional(some(1))).toBe(true);
    expect(Optional.isOptional(none)).toBe(true);
  });

  it('accepts an AsyncOptional', () => {
    expect(Optional.isOptional(from(Promise.resolve(1)))).toBe(true);
    expect(Optional.isOptional(some(1).map((value) => Promise.resolve(value)))).toBe(true);
  });

  it('accepts what awaiting an Optional gives', async () => {
    expect(Optional.isOptional(await from(Promise.resolve(1)))).toBe(true);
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
