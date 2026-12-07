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

  it('keeps an undefined value of an Ok', () => {
    const optional = fromResult(ok(undefined));

    expect(optional.isSome()).toBe(true);
  });

  it('returns None for an Err', () => {
    expect(fromResult(err('failure'))).toBe(none);
  });

  it('returns None for a Defect', () => {
    const failed = ok(1).map(() => {
      throw new Error('boom');
    });

    expect(failed.isDefect()).toBe(true);
    expect(fromResult(failed)).toBe(none);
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

  it('keeps an undefined value of an Ok', async () => {
    const optional = await fromResult(ok(undefined).map((value) => Promise.resolve(value)));

    expect(optional.isSome()).toBe(true);
    expect(optional.unwrap()).toBeUndefined();
  });

  it('resolves to None for an Err', async () => {
    expect(await fromResult(ok(1).flatMap(() => Promise.resolve(err('failure'))))).toEqual(none);
  });

  it('resolves to None for a Defect', async () => {
    expect(await fromResult(ok(1).flatMap(() => Promise.resolve(defect(cause))))).toEqual(none);
  });

  it('resolves to None for a chain that became a Defect', async () => {
    const result = ok(1).map(() => Promise.reject(cause));

    expect(await fromResult(result)).toEqual(none);
  });

  it('keeps chaining on the PendingOptional', async () => {
    const optional = fromResult(ok(2).map((value) => Promise.resolve(value))).map((value) => value * 2);

    expect(optional).toBeInstanceOf(PendingOptional);
    expect(await optional).toEqual(some(4));
  });

  it('stays settled for a settled Result', () => {
    expect(fromResult(ok(1))).not.toBeInstanceOf(PendingOptional);
    expect(fromResult(err('failure'))).not.toBeInstanceOf(PendingOptional);
    expect(fromResult(defect(cause))).not.toBeInstanceOf(PendingOptional);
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

  it('keeps an undefined value', () => {
    expect(when(true, undefined).isSome()).toBe(true);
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

  it('keeps undefined values', () => {
    expect(all([some(undefined)])).toEqual(some([undefined]));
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

  it('returns a Some of undefined', () => {
    expect(first([
      none,
      some(undefined),
    ]).isSome()).toBe(true);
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

  it('includes undefined values', () => {
    expect(values([
      some(undefined),
      none,
    ])).toEqual([undefined]);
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

  it('reads a missing value as undefined', () => {
    const optional = callStatic('fromJSON', JSON.parse(JSON.stringify(some(undefined))));

    expect(optional).toBeInstanceOf(Some);
    expect(optional).toEqual(some(undefined));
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
});

describe('Results as members', () => {
  const cause = new Error('boom');

  it('all counts an Ok as a Some and an Err or a Defect as None', () => {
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
    expect(all({
      first: some(1),
      second: defect(cause),
    })).toBe(none);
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
      defect(cause),
      some(3),
    ])).toEqual([
      1,
      3,
    ]);
  });

  it('fromResult still converts an Ok, an Err and a Defect', () => {
    expect(fromResult(ok(1))).toEqual(some(1));
    expect(fromResult(err('failed'))).toBe(none);
    expect(fromResult(defect(cause))).toBe(none);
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
